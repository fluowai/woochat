import type { SupabaseClient } from '@supabase/supabase-js';

import { createClient } from '@/lib/supabase/client';
import type {
  StorageProvider,
  StorageRemoveParams,
  StorageUploadParams,
  StorageUploadResult,
} from './types';

export class SupabaseStorageProvider implements StorageProvider {
  private readonly clientFactory: () => SupabaseClient;

  constructor(clientFactory: () => SupabaseClient = createClient) {
    this.clientFactory = clientFactory;
  }

  async upload(params: StorageUploadParams): Promise<StorageUploadResult> {
    const bucket = params.bucket;
    if (!bucket) {
      throw new Error('bucket is required');
    }

    const supabase = this.clientFactory();
    const { error } = await supabase.storage.from(bucket).upload(params.path, params.file, {
      cacheControl: params.cacheControl ?? '3600',
      upsert: params.upsert ?? false,
      contentType: params.contentType ?? params.file.type,
    });
    if (error) throw new Error(error.message);

    const {
      data: { publicUrl },
    } = supabase.storage.from(bucket).getPublicUrl(params.path);

    return { path: params.path, publicUrl };
  }

  async remove(params: StorageRemoveParams): Promise<void> {
    const bucket = params.bucket;
    if (!bucket) {
      throw new Error('bucket is required');
    }

    const supabase = this.clientFactory();
    const { error } = await supabase.storage.from(bucket).remove([params.path]);
    if (error) throw new Error(error.message);
  }
}

export function createSupabaseStorage(
  clientFactory?: () => SupabaseClient,
): StorageProvider {
  return new SupabaseStorageProvider(clientFactory);
}
