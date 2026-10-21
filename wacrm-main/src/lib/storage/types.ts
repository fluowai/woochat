export interface StorageUploadParams {
  bucket?: string;
  path: string;
  file: File;
  contentType?: string;
  cacheControl?: string;
  upsert?: boolean;
}

export interface StorageUploadResult {
  path: string;
  publicUrl: string;
}

export interface StorageRemoveParams {
  bucket?: string;
  path: string;
}

export interface StorageProvider {
  upload(params: StorageUploadParams): Promise<StorageUploadResult>;
  remove(params: StorageRemoveParams): Promise<void>;
}
