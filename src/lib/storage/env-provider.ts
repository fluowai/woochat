import { createMinioStorage, type MinioStorageConfig } from './minio-storage';
import { createSupabaseStorage } from './supabase-storage';
import type { StorageProvider } from './types';
import { headers } from 'next/headers';
import { resolveTenantByHost } from '@/lib/tenancy/tenant-resolver';

/**
 * Armazenamento da instância.
 *
 * Uma stack de super admin corre com o SEU Supabase e o SEU MinIO: o
 * `.env` da stack traz `STORAGE_PROVIDER` e as chaves `MINIO_*`. Quando
 * o provedor é `minio`, os uploads vão para o MinIO do super admin; caso
 * contrário, para o Supabase Storage do próprio tenant.
 *
 * (O `env_file` é lido pelo compose; no Portainer estas variáveis são as
 * do stack — é o mesmo ficheiro, só muda quem o resolve.)
 */

export type EnvStorageProviderKind = 'supabase' | 'minio';

export interface EnvStorageConfig {
  provider: EnvStorageProviderKind;
  minio: MinioStorageConfig | null;
}

function readEnvStorageConfig(): EnvStorageConfig {
  const provider =
    (process.env.STORAGE_PROVIDER ?? '').trim().toLowerCase() === 'minio'
      ? 'minio'
      : 'supabase';

  const endpoint = (process.env.MINIO_ENDPOINT ?? '').trim();
  const bucket = (process.env.MINIO_BUCKET ?? '').trim();
  const accessKeyId = (process.env.MINIO_ACCESS_KEY ?? '').trim();
  const secretAccessKey = (process.env.MINIO_SECRET_KEY ?? '').trim();

  if (provider === 'minio' && endpoint && bucket && accessKeyId && secretAccessKey) {
    return {
      provider: 'minio',
      minio: {
        endpoint,
        region: (process.env.MINIO_REGION ?? '').trim() || null,
        bucket,
        accessKeyId,
        secretAccessKey,
        publicBaseUrl: (process.env.MINIO_PUBLIC_BASE_URL ?? '').trim() || null,
      },
    };
  }

  return { provider: 'supabase', minio: null };
}

export function getEnvStorageConfig(): EnvStorageConfig {
  return readEnvStorageConfig();
}

export function getEnvStorageProviderKind(): EnvStorageProviderKind {
  return readEnvStorageConfig().provider;
}

/** Resolves storage from the current hosted tenant, with platform fallback. */
export async function getRequestStorageConfig(): Promise<EnvStorageConfig> {
  const host = (await headers()).get('host') ?? '';
  const tenant = await resolveTenantByHost(host);
  if (tenant?.storageProvider === 'minio' && tenant.minio) {
    return {
      provider: 'minio',
      minio: {
        endpoint: tenant.minio.endpoint,
        region: tenant.minio.region,
        bucket: tenant.minio.bucket,
        accessKeyId: tenant.minio.accessKeyId.reveal(),
        secretAccessKey: tenant.minio.secretAccessKey.reveal(),
        publicBaseUrl: tenant.minio.endpoint,
      },
    };
  }
  return readEnvStorageConfig();
}

/**
 * Provider de armazenamento da instância (server-side). Com MinIO
 * configurado, devolve o provider S3; caso contrário, o Supabase
 * Storage.
 */
export async function getEnvStorageProvider(): Promise<StorageProvider> {
  const config = readEnvStorageConfig();
  if (config.provider === 'minio' && config.minio) {
    return createMinioStorage(config.minio);
  }
  return createSupabaseStorage();
}
