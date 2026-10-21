import {
  Secret,
  decryptSecret,
  encryptSecret,
  generateDek,
  maskSecret,
  unwrapDek,
  wrapDek,
} from '@/lib/crypto/secrets';
import {
  assertSafeHttpUrl,
  type SsrfErrorCode,
} from '@/lib/net/ssrf-guard';
import { recordAuditLog } from '@/lib/saas/audit';
import { resellerAdminClient } from './admin-client';

export type DataSourceStatus = 'untested' | 'ok' | 'error';

export type DataSourceStorageProvider = 'supabase' | 'minio';

export type DataSourceErrorCode =
  | 'SSRF_BLOCKED'
  | 'VALIDATION'
  | 'NOT_FOUND'
  | 'STORE_FAILED'
  | 'LOAD_FAILED'
  | 'DECRYPT_FAILED';

export class DataSourceError extends Error {
  readonly code: DataSourceErrorCode;
  readonly status: number;
  readonly ssrfCode?: SsrfErrorCode;

  constructor(
    code: DataSourceErrorCode,
    message: string,
    status: number,
    ssrfCode?: SsrfErrorCode,
  ) {
    super(message);
    this.name = 'DataSourceError';
    this.code = code;
    this.status = status;
    this.ssrfCode = ssrfCode;
  }
}

export interface DataSourceMinioInput {
  endpoint: string;
  region?: string | null;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
}

export interface DataSourceInput {
  supabaseUrl: string;
  supabaseAnonKey: string;
  supabaseServiceRoleKey: string;
  storageProvider: DataSourceStorageProvider;
  minio?: DataSourceMinioInput | null;
}

export interface DataSourceMinio {
  endpoint: string;
  region: string | null;
  bucket: string;
  accessKeyId: Secret<string>;
  secretAccessKey: Secret<string>;
}

export interface DataSource {
  resellerId: string;
  supabaseUrl: string;
  supabaseAnonKey: Secret<string>;
  supabaseServiceRoleKey: Secret<string>;
  storageProvider: DataSourceStorageProvider;
  minio: DataSourceMinio | null;
  status: DataSourceStatus;
  lastTestedAt: string | null;
  updatedAt: string;
}

export interface MaskedDataSourceMinio {
  endpoint: string;
  region: string | null;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
}

export interface MaskedDataSource {
  resellerId: string;
  supabaseUrl: string;
  supabaseAnonKey: string;
  supabaseServiceRoleKey: string;
  storageProvider: DataSourceStorageProvider;
  minio: MaskedDataSourceMinio | null;
  status: DataSourceStatus;
  lastTestedAt: string | null;
  updatedAt: string;
}

export interface DataSourceTestResult {
  supabase: 'ok' | 'error';
  minio?: 'ok' | 'error' | 'skipped';
  details?: Record<string, unknown>;
}

interface DataSourceRow {
  reseller_id: string;
  supabase_url: string;
  supabase_anon_key_enc: string;
  supabase_service_role_key_enc: string;
  dek_wrapped: string;
  storage_provider: DataSourceStorageProvider;
  minio_endpoint: string | null;
  minio_region: string | null;
  minio_bucket: string | null;
  minio_access_key_enc: string | null;
  minio_secret_key_enc: string | null;
  status: DataSourceStatus;
  last_tested_at: string | null;
  last_test_result: unknown;
  updated_by: string | null;
  updated_at: string;
  created_at: string;
}

const AAD_ROOT = 'reseller_data_sources';

function secretAad(resellerId: string, column: string): string {
  return `${AAD_ROOT}:${resellerId}:${column}`;
}

function dekAad(resellerId: string): string {
  return `${AAD_ROOT}:${resellerId}:dek`;
}

function ssrfError(code: SsrfErrorCode): DataSourceError {
  return new DataSourceError(
    'SSRF_BLOCKED',
    `URL blocked by SSRF guard (${code})`,
    422,
    code,
  );
}

function validationError(message: string): DataSourceError {
  return new DataSourceError('VALIDATION', message, 400);
}

function isStorageProvider(value: unknown): value is DataSourceStorageProvider {
  return value === 'supabase' || value === 'minio';
}

function requireTrimmed(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw validationError(`${field} is required`);
  }
  return value.trim();
}

async function loadRow(resellerId: string): Promise<DataSourceRow | null> {
  const { data, error } = await resellerAdminClient()
    .from('reseller_data_sources')
    .select('*')
    .eq('reseller_id', resellerId)
    .maybeSingle();

  if (error) {
    throw new DataSourceError('LOAD_FAILED', error.message, 500);
  }
  return (data as DataSourceRow | null) ?? null;
}

async function decryptOrFail(
  resellerId: string,
  ciphertext: string,
  column: string,
): Promise<string> {
  try {
    return await decryptSecret(ciphertext, secretAad(resellerId, column));
  } catch (err) {
    if (err instanceof DataSourceError) throw err;
    throw new DataSourceError(
      'DECRYPT_FAILED',
      `Failed to decrypt ${column}`,
      500,
    );
  }
}

export async function getDataSource(
  resellerId: string,
): Promise<DataSource | null> {
  const row = await loadRow(resellerId);
  if (!row) return null;

  try {
    await unwrapDek(row.dek_wrapped, dekAad(resellerId));
  } catch {
    throw new DataSourceError(
      'DECRYPT_FAILED',
      'Failed to unwrap data source DEK',
      500,
    );
  }

  const supabaseAnonKey = await decryptOrFail(
    resellerId,
    row.supabase_anon_key_enc,
    'supabase_anon_key_enc',
  );
  const supabaseServiceRoleKey = await decryptOrFail(
    resellerId,
    row.supabase_service_role_key_enc,
    'supabase_service_role_key_enc',
  );

  let minio: DataSourceMinio | null = null;
  if (row.storage_provider === 'minio') {
    if (
      !row.minio_endpoint ||
      !row.minio_bucket ||
      !row.minio_access_key_enc ||
      !row.minio_secret_key_enc
    ) {
      throw new DataSourceError(
        'DECRYPT_FAILED',
        'Stored minio configuration is incomplete',
        500,
      );
    }
    minio = {
      endpoint: row.minio_endpoint,
      region: row.minio_region,
      bucket: row.minio_bucket,
      accessKeyId: new Secret(
        await decryptOrFail(
          resellerId,
          row.minio_access_key_enc,
          'minio_access_key_enc',
        ),
      ),
      secretAccessKey: new Secret(
        await decryptOrFail(
          resellerId,
          row.minio_secret_key_enc,
          'minio_secret_key_enc',
        ),
      ),
    };
  }

  return {
    resellerId: row.reseller_id,
    supabaseUrl: row.supabase_url,
    supabaseAnonKey: new Secret(supabaseAnonKey),
    supabaseServiceRoleKey: new Secret(supabaseServiceRoleKey),
    storageProvider: row.storage_provider,
    minio,
    status: row.status,
    lastTestedAt: row.last_tested_at,
    updatedAt: row.updated_at,
  };
}

export function maskDataSource(dataSource: DataSource): MaskedDataSource {
  return {
    resellerId: dataSource.resellerId,
    supabaseUrl: dataSource.supabaseUrl,
    supabaseAnonKey: maskSecret(dataSource.supabaseAnonKey.reveal()),
    supabaseServiceRoleKey: maskSecret(dataSource.supabaseServiceRoleKey.reveal()),
    storageProvider: dataSource.storageProvider,
    minio: dataSource.minio
      ? {
          endpoint: dataSource.minio.endpoint,
          region: dataSource.minio.region,
          bucket: dataSource.minio.bucket,
          accessKeyId: maskSecret(dataSource.minio.accessKeyId.reveal()),
          secretAccessKey: maskSecret(dataSource.minio.secretAccessKey.reveal()),
        }
      : null,
    status: dataSource.status,
    lastTestedAt: dataSource.lastTestedAt,
    updatedAt: dataSource.updatedAt,
  };
}

export async function getMaskedDataSource(
  resellerId: string,
): Promise<MaskedDataSource | null> {
  const dataSource = await getDataSource(resellerId);
  if (!dataSource) return null;
  return maskDataSource(dataSource);
}

export async function upsertDataSource(
  resellerId: string,
  input: DataSourceInput,
  updatedBy: string,
): Promise<DataSource> {
  const supabaseUrl = requireTrimmed(input.supabaseUrl, 'supabaseUrl');
  const supabaseAnonKey = requireTrimmed(
    input.supabaseAnonKey,
    'supabaseAnonKey',
  );
  const supabaseServiceRoleKey = requireTrimmed(
    input.supabaseServiceRoleKey,
    'supabaseServiceRoleKey',
  );
  if (!isStorageProvider(input.storageProvider)) {
    throw validationError('storageProvider must be "supabase" or "minio"');
  }

  const supabaseUrlCheck = await assertSafeHttpUrl(supabaseUrl);
  if (!supabaseUrlCheck.ok) {
    throw ssrfError(supabaseUrlCheck.code);
  }

  let minioEndpoint: string | null = null;
  let minioRegion: string | null = null;
  let minioBucket: string | null = null;
  let minioAccessKeyEnc: string | null = null;
  let minioSecretKeyEnc: string | null = null;

  if (input.storageProvider === 'minio') {
    const minio = input.minio;
    if (!minio) {
      throw validationError('minio configuration is required');
    }
    const endpoint = requireTrimmed(minio.endpoint, 'minio.endpoint');
    const bucket = requireTrimmed(minio.bucket, 'minio.bucket');
    const accessKeyId = requireTrimmed(minio.accessKeyId, 'minio.accessKeyId');
    const secretAccessKey = requireTrimmed(
      minio.secretAccessKey,
      'minio.secretAccessKey',
    );

    const endpointCheck = await assertSafeHttpUrl(endpoint);
    if (!endpointCheck.ok) {
      throw ssrfError(endpointCheck.code);
    }

    minioEndpoint = endpoint;
    minioRegion = typeof minio.region === 'string' ? minio.region.trim() || null : null;
    minioBucket = bucket;
    minioAccessKeyEnc = await encryptSecret(
      accessKeyId,
      secretAad(resellerId, 'minio_access_key_enc'),
    );
    minioSecretKeyEnc = await encryptSecret(
      secretAccessKey,
      secretAad(resellerId, 'minio_secret_key_enc'),
    );
  }

  const dek = generateDek();

  const row = {
    reseller_id: resellerId,
    supabase_url: supabaseUrl,
    supabase_anon_key_enc: await encryptSecret(
      supabaseAnonKey,
      secretAad(resellerId, 'supabase_anon_key_enc'),
    ),
    supabase_service_role_key_enc: await encryptSecret(
      supabaseServiceRoleKey,
      secretAad(resellerId, 'supabase_service_role_key_enc'),
    ),
    dek_wrapped: await wrapDek(dek, dekAad(resellerId)),
    storage_provider: input.storageProvider,
    minio_endpoint: minioEndpoint,
    minio_region: minioRegion,
    minio_bucket: minioBucket,
    minio_access_key_enc: minioAccessKeyEnc,
    minio_secret_key_enc: minioSecretKeyEnc,
    status: 'untested' as DataSourceStatus,
    last_tested_at: null,
    last_test_result: null,
    updated_by: updatedBy,
  };

  const { error } = await resellerAdminClient()
    .from('reseller_data_sources')
    .upsert(row, { onConflict: 'reseller_id' });

  if (error) {
    throw new DataSourceError('STORE_FAILED', error.message, 500);
  }

  await recordAuditLog(resellerAdminClient(), {
    actorId: updatedBy,
    action: 'reseller.data_source.upsert',
    targetType: 'reseller_data_source',
    targetId: resellerId,
    details: {
      storageProvider: input.storageProvider,
      supabaseUrl,
    },
  });

  const saved = await getDataSource(resellerId);
  if (!saved) {
    throw new DataSourceError(
      'LOAD_FAILED',
      'Data source disappeared after upsert',
      500,
    );
  }
  return saved;
}

export async function setDataSourceStatus(
  resellerId: string,
  status: DataSourceStatus,
  result: DataSourceTestResult | null,
  updatedBy?: string | null,
): Promise<void> {
  const { error } = await resellerAdminClient()
    .from('reseller_data_sources')
    .update({
      status,
      last_test_result: result ?? null,
      last_tested_at: new Date().toISOString(),
      updated_by: updatedBy ?? null,
    })
    .eq('reseller_id', resellerId);

  if (error) {
    throw new DataSourceError('STORE_FAILED', error.message, 500);
  }

  await recordAuditLog(resellerAdminClient(), {
    actorId: updatedBy ?? null,
    action: 'reseller.data_source.test',
    targetType: 'reseller_data_source',
    targetId: resellerId,
    details: {
      status,
      supabase: result?.supabase ?? null,
      minio: result?.minio ?? null,
    },
  });
}
