import { beforeEach, describe, expect, it, vi } from 'vitest';

const { sendMock, supabaseMocks } = vi.hoisted(() => {
  const sendMock = vi.fn();
  const uploadMock = vi.fn().mockResolvedValue({ error: null });
  const removeMock = vi.fn().mockResolvedValue({ error: null });
  const getPublicUrlMock = vi.fn().mockReturnValue({
    data: {
      publicUrl:
        'https://proj.supabase.co/storage/v1/object/public/chat-media/account-1/a.png',
    },
  });
  const fromMock = vi.fn(() => ({
    upload: uploadMock,
    remove: removeMock,
    getPublicUrl: getPublicUrlMock,
  }));
  return {
    sendMock,
    supabaseMocks: {
      uploadMock,
      removeMock,
      getPublicUrlMock,
      fromMock,
      client: { storage: { from: fromMock } },
    },
  };
});

vi.mock('@aws-sdk/client-s3', () => ({
  S3Client: vi.fn(function () {
    return { send: sendMock, destroy: vi.fn() };
  }),
  PutObjectCommand: vi.fn(function (input: Record<string, unknown>) {
    return { input };
  }),
  DeleteObjectCommand: vi.fn(function (input: Record<string, unknown>) {
    return { input };
  }),
  ListBucketsCommand: vi.fn(function (input: Record<string, unknown>) {
    return { input };
  }),
}));

vi.mock('@/lib/supabase/client', () => ({
  createClient: () => supabaseMocks.client,
}));

import { getStorageProvider } from './provider';
import { SupabaseStorageProvider } from './supabase-storage';
import type { MinioStorageConfig } from './minio-storage';

const ACCOUNT = '11111111-2222-3333-4444-555555555555';
const OBJECT_PATH = `account-${ACCOUNT}/1700000000000-photo.png`;

const minioConfig: MinioStorageConfig = {
  endpoint: 'http://minio.test:9000',
  region: 'us-east-1',
  bucket: 'media',
  accessKeyId: 'access',
  secretAccessKey: 'secret',
};

function photoFile(): File {
  return new File(['binary'], 'photo.png', { type: 'image/png' });
}

beforeEach(() => {
  sendMock.mockReset();
  supabaseMocks.uploadMock.mockResolvedValue({ error: null });
  supabaseMocks.removeMock.mockResolvedValue({ error: null });
});

describe('getStorageProvider', () => {
  it('returns the supabase provider for "supabase"', async () => {
    const provider = await getStorageProvider('supabase');
    expect(provider).toBeInstanceOf(SupabaseStorageProvider);

    const result = await provider.upload({
      bucket: 'chat-media',
      path: OBJECT_PATH,
      file: photoFile(),
    });

    expect(supabaseMocks.fromMock).toHaveBeenCalledWith('chat-media');
    expect(supabaseMocks.uploadMock).toHaveBeenCalledWith(
      OBJECT_PATH,
      expect.any(File),
      { cacheControl: '3600', upsert: false, contentType: 'image/png' },
    );
    expect(result).toEqual({
      path: OBJECT_PATH,
      publicUrl:
        'https://proj.supabase.co/storage/v1/object/public/chat-media/account-1/a.png',
    });
    expect(sendMock).not.toHaveBeenCalled();
  });

  it('returns the minio provider for "minio"', async () => {
    const provider = await getStorageProvider('minio', minioConfig);
    expect(provider).not.toBeInstanceOf(SupabaseStorageProvider);

    const result = await provider.upload({
      path: OBJECT_PATH,
      file: photoFile(),
    });

    expect(supabaseMocks.fromMock).not.toHaveBeenCalled();
    expect(sendMock).toHaveBeenCalledTimes(1);
    const command = sendMock.mock.calls[0][0] as { input: Record<string, unknown> };
    expect(command.input).toMatchObject({
      Bucket: 'media',
      Key: OBJECT_PATH,
      ContentType: 'image/png',
    });
    expect(String(command.input.Key).startsWith(`account-${ACCOUNT}/`)).toBe(true);
    expect(result).toEqual({
      path: OBJECT_PATH,
      publicUrl: `http://minio.test:9000/media/${OBJECT_PATH}`,
    });
  });

  it('rejects the minio provider without a config', async () => {
    await expect(getStorageProvider('minio')).rejects.toThrow(
      /minioConfig is required/,
    );
  });
});

describe('minio provider', () => {
  it('honours a reverse-proxy public base URL', async () => {
    const provider = await getStorageProvider('minio', {
      ...minioConfig,
      publicBaseUrl: 'https://cdn.example.com/media/',
    });

    const result = await provider.upload({
      bucket: 'media',
      path: OBJECT_PATH,
      file: photoFile(),
    });

    expect(result.publicUrl).toBe(
      `https://cdn.example.com/media/media/${OBJECT_PATH}`,
    );
  });

  it('prefers the bucket passed by the caller', async () => {
    const provider = await getStorageProvider('minio', minioConfig);

    await provider.upload({
      bucket: 'flow-media',
      path: OBJECT_PATH,
      file: photoFile(),
    });

    const command = sendMock.mock.calls[0][0] as { input: Record<string, unknown> };
    expect(command.input.Bucket).toBe('flow-media');
  });

  it('deletes objects with DeleteObjectCommand', async () => {
    const provider = await getStorageProvider('minio', minioConfig);

    await provider.remove({ path: OBJECT_PATH });

    expect(sendMock).toHaveBeenCalledTimes(1);
    const command = sendMock.mock.calls[0][0] as { input: Record<string, unknown> };
    expect(command.input).toMatchObject({
      Bucket: 'media',
      Key: OBJECT_PATH,
    });
  });

  it('requires a bucket when neither side provides one', async () => {
    const provider = await getStorageProvider('minio', {
      ...minioConfig,
      bucket: '',
    });

    await expect(
      provider.upload({ path: OBJECT_PATH, file: photoFile() }),
    ).rejects.toThrow(/bucket is required/);
    expect(sendMock).not.toHaveBeenCalled();
  });
});

describe('supabase provider', () => {
  it('removes objects through the storage API', async () => {
    const provider = await getStorageProvider('supabase');

    await provider.remove({ bucket: 'chat-media', path: OBJECT_PATH });

    expect(supabaseMocks.fromMock).toHaveBeenCalledWith('chat-media');
    expect(supabaseMocks.removeMock).toHaveBeenCalledWith([OBJECT_PATH]);
  });

  it('surfaces upload errors from the storage API', async () => {
    supabaseMocks.uploadMock.mockResolvedValue({
      error: { message: 'new row violates policy' },
    });

    const provider = await getStorageProvider('supabase');
    await expect(
      provider.upload({
        bucket: 'chat-media',
        path: OBJECT_PATH,
        file: photoFile(),
      }),
    ).rejects.toThrow(/violates policy/);
  });
});
