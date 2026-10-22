import {
  DeleteObjectCommand,
  ListBucketsCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

import type {
  StorageProvider,
  StorageRemoveParams,
  StorageUploadParams,
  StorageUploadResult,
} from './types';

export interface MinioStorageConfig {
  endpoint: string;
  region?: string | null;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  publicBaseUrl?: string | null;
}

export function createS3Client(config: MinioStorageConfig): S3Client {
  return new S3Client({
    endpoint: config.endpoint,
    region: config.region || 'us-east-1',
    forcePathStyle: true,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
  });
}

function normalizeBase(value: string): string {
  return value.replace(/\/+$/, '');
}

function resolveBucket(config: MinioStorageConfig, bucket?: string): string {
  const resolved = bucket ?? config.bucket;
  if (!resolved) {
    throw new Error('bucket is required');
  }
  return resolved;
}

export function createMinioStorage(config: MinioStorageConfig): StorageProvider {
  const client = createS3Client(config);
  const publicBase = normalizeBase(config.publicBaseUrl?.trim() || config.endpoint);

  return {
    async upload(params: StorageUploadParams): Promise<StorageUploadResult> {
      const bucket = resolveBucket(config, params.bucket);
      const contentType = params.contentType ?? (params.file.type || undefined);
      const body = new Uint8Array(await params.file.arrayBuffer());

      await client.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: params.path,
          Body: body,
          ContentType: contentType,
        }),
      );

      return {
        path: params.path,
        publicUrl: `${publicBase}/${bucket}/${params.path}`,
      };
    },

    async remove(params: StorageRemoveParams): Promise<void> {
      const bucket = resolveBucket(config, params.bucket);
      await client.send(
        new DeleteObjectCommand({
          Bucket: bucket,
          Key: params.path,
        }),
      );
    },
  };
}

export async function listMinioBuckets(
  config: MinioStorageConfig,
): Promise<string[]> {
  const client = createS3Client(config);
  try {
    const response = await client.send(new ListBucketsCommand({}));
    return (response.Buckets ?? [])
      .map((entry) => entry.Name ?? '')
      .filter((name) => name.length > 0);
  } finally {
    client.destroy();
  }
}

export interface PresignedUpload {
  url: string;
  method: 'PUT';
  headers: Record<string, string>;
  publicUrl: string;
  expiresInSeconds: number;
}

/**
 * URL pré-assinada para o browser enviar o ficheiro directamente para
 * o MinIO do tenant — o browser nunca vê as credenciais da AWS.
 */
export async function createPresignedUpload(
  config: MinioStorageConfig,
  params: { path: string; contentType?: string; bucket?: string; expiresInSeconds?: number },
): Promise<PresignedUpload> {
  const bucket = resolveBucket(config, params.bucket);
  const expiresInSeconds = Math.min(
    Math.max(params.expiresInSeconds ?? 300, 30),
    900,
  );
  const client = createS3Client(config);
  try {
    const command = new PutObjectCommand({
      Bucket: bucket,
      Key: params.path,
      ContentType: params.contentType,
    });
    const url = await getSignedUrl(client, command, { expiresIn: expiresInSeconds });
    const publicBase = normalizeBase(config.publicBaseUrl?.trim() || config.endpoint);
    return {
      url,
      method: 'PUT',
      headers: params.contentType ? { 'Content-Type': params.contentType } : {},
      publicUrl: `${publicBase}/${bucket}/${params.path}`,
      expiresInSeconds,
    };
  } finally {
    client.destroy();
  }
}
