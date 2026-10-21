import type { MinioStorageConfig } from './minio-storage';
import { createSupabaseStorage } from './supabase-storage';
import type { StorageProvider } from './types';

export type StorageProviderKind = 'supabase' | 'minio';

export type { MinioStorageConfig };

export async function getStorageProvider(
  provider: StorageProviderKind,
  minioConfig?: MinioStorageConfig,
): Promise<StorageProvider> {
  if (provider === 'minio') {
    if (!minioConfig) {
      throw new Error('minioConfig is required for the "minio" storage provider');
    }
    const { createMinioStorage } = await import('./minio-storage');
    return createMinioStorage(minioConfig);
  }

  return createSupabaseStorage();
}
