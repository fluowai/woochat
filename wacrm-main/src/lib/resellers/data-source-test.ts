import { assertSafeHttpUrl, safeFetch, SsrfBlockedError } from '@/lib/net/ssrf-guard';
import {
  DataSourceError,
  getDataSource,
  setDataSourceStatus,
  type DataSource,
  type DataSourceTestResult,
} from './data-source';
import { listMinioBuckets } from '@/lib/storage/minio-storage';

function toSsrfError(err: SsrfBlockedError): DataSourceError {
  return new DataSourceError(
    'SSRF_BLOCKED',
    `URL blocked by SSRF guard (${err.code})`,
    422,
    err.code,
  );
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : 'request failed';
}

async function probeSupabase(
  dataSource: DataSource,
  details: Record<string, unknown>,
): Promise<'ok' | 'error'> {
  const base = dataSource.supabaseUrl.replace(/\/+$/, '');
  try {
    const response = await safeFetch(`${base}/rest/v1/`, {
      method: 'GET',
      headers: {
        apikey: dataSource.supabaseAnonKey.reveal(),
        accept: 'application/json',
      },
    });
    const accepted = response.status === 200 || response.status === 401;
    details.supabase = { status: response.status };
    return accepted ? 'ok' : 'error';
  } catch (err) {
    if (err instanceof SsrfBlockedError) throw toSsrfError(err);
    details.supabase = { error: errorMessage(err) };
    return 'error';
  }
}

async function probeMinio(
  dataSource: DataSource,
  details: Record<string, unknown>,
): Promise<'ok' | 'error' | 'skipped'> {
  const minio = dataSource.minio;
  if (dataSource.storageProvider !== 'minio' || !minio) {
    details.minio = { skipped: true };
    return 'skipped';
  }

  const endpointCheck = await assertSafeHttpUrl(minio.endpoint);
  if (!endpointCheck.ok) {
    throw new DataSourceError(
      'SSRF_BLOCKED',
      `URL blocked by SSRF guard (${endpointCheck.code})`,
      422,
      endpointCheck.code,
    );
  }

  try {
    const buckets = await listMinioBuckets({
      endpoint: minio.endpoint,
      region: minio.region,
      bucket: minio.bucket,
      accessKeyId: minio.accessKeyId.reveal(),
      secretAccessKey: minio.secretAccessKey.reveal(),
    });
    details.minio = { ok: true, buckets: buckets.length };
    return 'ok';
  } catch (err) {
    if (err instanceof SsrfBlockedError) throw toSsrfError(err);
    details.minio = { error: errorMessage(err) };
    return 'error';
  }
}

export async function runDataSourceTest(
  resellerId: string,
  updatedBy: string,
): Promise<DataSourceTestResult> {
  const dataSource = await getDataSource(resellerId);
  if (!dataSource) {
    throw new DataSourceError(
      'NOT_FOUND',
      'Data source is not configured',
      404,
    );
  }

  const details: Record<string, unknown> = {};

  const supabase = await probeSupabase(dataSource, details);
  const minio = await probeMinio(dataSource, details);

  const result: DataSourceTestResult = { supabase, minio, details };
  const status = supabase === 'ok' && minio !== 'error' ? 'ok' : 'error';

  await setDataSourceStatus(resellerId, status, result, updatedBy);

  return result;
}
