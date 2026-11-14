import { NextResponse } from 'next/server';

import { getCurrentAccount, toErrorResponse } from '@/lib/auth/account';
import { getRequestStorageConfig } from '@/lib/storage/env-provider';
import { createPresignedUpload } from '@/lib/storage/minio-storage';

export const runtime = 'nodejs';

interface PresignBody {
  bucket?: unknown;
  path?: unknown;
  contentType?: unknown;
}

const ACCOUNT_PATH_PATTERN = /^account-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\//i;

/**
 * Destino de upload da instância.
 *
 * Quando a stack corre com MinIO (o armazenamento do super admin), o
 * browser não pode falar com o S3 usando credenciais — recebe uma URL
 * pré-assinada e faz o PUT diretamente. Quando a stack usa Supabase
 * Storage, a resposta diz apenas `supabase` e o cliente continua a usar
 * o SDK do Supabase (mesmo caminho de sempre).
 *
 * O caminho do objecto tem de ser account-scoped
 * (`account-<uuid>/...`) — é o que a RLS do Storage valida no lado do
 * Supabase e o que impede um utilizador de escrever fora da sua conta.
 */
export async function POST(request: Request) {
  try {
    const ctx = await getCurrentAccount();

    const body = (await request.json().catch(() => null)) as PresignBody | null;
    const path = typeof body?.path === 'string' ? body.path.trim() : '';
    if (!path) {
      return NextResponse.json({ error: 'path is required' }, { status: 400 });
    }
    if (path.includes('..') || path.startsWith('/')) {
      return NextResponse.json({ error: 'invalid path' }, { status: 400 });
    }
    if (!ACCOUNT_PATH_PATTERN.test(path)) {
      return NextResponse.json(
        { error: 'path must be account-scoped' },
        { status: 400 },
      );
    }
    if (!path.startsWith(`account-${ctx.accountId}/`)) {
      return NextResponse.json(
        { error: 'path does not belong to the caller account' },
        { status: 403 },
      );
    }

    const contentType =
      typeof body?.contentType === 'string' ? body.contentType : undefined;

    const storage = await getRequestStorageConfig();
    if (storage.provider !== 'minio' || !storage.minio) {
      return NextResponse.json({ provider: 'supabase' });
    }

    const presigned = await createPresignedUpload(storage.minio, {
      path,
      contentType,
    });

    return NextResponse.json({
      provider: 'minio',
      url: presigned.url,
      method: presigned.method,
      headers: presigned.headers,
      publicUrl: presigned.publicUrl,
      expiresInSeconds: presigned.expiresInSeconds,
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}

/**
 * Apaga um objecto quando o armazenamento é MinIO (o browser não tem
 * credenciais para o DELETE). Com Supabase Storage o browser usa o
 * SDK e não passa por aqui.
 */
export async function DELETE(request: Request) {
  try {
    const ctx = await getCurrentAccount();

    const body = (await request.json().catch(() => null)) as PresignBody | null;
    const path = typeof body?.path === 'string' ? body.path.trim() : '';
    if (!path) {
      return NextResponse.json({ error: 'path is required' }, { status: 400 });
    }
    if (path.includes('..') || path.startsWith('/')) {
      return NextResponse.json({ error: 'invalid path' }, { status: 400 });
    }
    if (!path.startsWith(`account-${ctx.accountId}/`)) {
      return NextResponse.json(
        { error: 'path does not belong to the caller account' },
        { status: 403 },
      );
    }

    const storage = await getRequestStorageConfig();
    if (storage.provider !== 'minio' || !storage.minio) {
      return NextResponse.json({ provider: 'supabase' });
    }

    const { DeleteObjectCommand } = await import('@aws-sdk/client-s3');
    const { createS3Client } = await import('@/lib/storage/minio-storage');
    const client = createS3Client(storage.minio);
    try {
      await client.send(
        new DeleteObjectCommand({ Bucket: storage.minio.bucket, Key: path }),
      );
    } finally {
      client.destroy();
    }

    return NextResponse.json({ provider: 'minio', deleted: true });
  } catch (err) {
    return toErrorResponse(err);
  }
}
