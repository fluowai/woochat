import pg from 'pg';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';

const { Client } = pg;

const s3 = new S3Client({
  endpoint: 'https://storage.wootech.com.br',
  region: 'us-east-1',
  forcePathStyle: true,
  credentials: {
    accessKeyId: 'VLL4JDNIPJKPPF30PXA4',
    secretAccessKey: 'M7si1sb+Yb9w+g+mVCvNtX+IrTI3EsV+9YPyvfmL',
  },
});

const client = new Client({
  connectionString: 'postgresql://postgres.tmcwacoaxkjfmlilmolz:VrtYoeNB5apKoaQV@aws-1-sa-east-1.pooler.supabase.com:5432/postgres',
  ssl: { rejectUnauthorized: false }
});

function getMimeType(filename) {
  const ext = filename.split('.').pop()?.toLowerCase();
  switch (ext) {
    case 'webp': return 'image/webp';
    case 'jpg':
    case 'jpeg': return 'image/jpeg';
    case 'png': return 'image/png';
    case 'ogg':
    case 'oga':
    case 'opus': return 'audio/ogg';
    case 'mp3': return 'audio/mpeg';
    case 'mp4': return 'video/mp4';
    case 'pdf': return 'application/pdf';
    default: return 'application/octet-stream';
  }
}

async function uploadToMinio(rawMediaUrl) {
  if (!rawMediaUrl) return null;
  const trimmed = rawMediaUrl.trim();
  if (trimmed.startsWith('https://storage.wootech.com.br/woochat/')) {
    return trimmed;
  }

  const filename = trimmed.split('?')[0].split('/').pop();
  if (!filename) return null;

  const relPath = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  const candidates = [
    `http://core.wootech.com.br:3001${relPath}`,
    `https://woochat.wootech.com.br/wa-api${relPath}`,
  ];

  let buffer = null;
  let detectedCt = null;

  for (const url of candidates) {
    try {
      const res = await fetch(url, {
        headers: { 'X-API-Key': 'wootech-akg-secret-key-123' },
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) {
        detectedCt = res.headers.get('content-type');
        buffer = Buffer.from(await res.arrayBuffer());
        if (buffer.length > 0) break;
      }
    } catch {}
  }

  if (!buffer || buffer.length === 0) {
    console.warn('Could not fetch media:', rawMediaUrl);
    return null;
  }

  const s3Key = `media/${filename}`;
  const contentType = detectedCt || getMimeType(filename);

  await s3.send(
    new PutObjectCommand({
      Bucket: 'woochat',
      Key: s3Key,
      Body: buffer,
      ContentType: contentType,
    })
  );

  const publicUrl = `https://storage.wootech.com.br/woochat/${s3Key}`;
  return publicUrl;
}

async function main() {
  await client.connect();
  console.log('Connected to DB. Finding media to sync to MinIO...');

  // 1. Backfill public.messages that have a relative media_url
  const msgsWithRelUrl = await client.query(`
    SELECT id, media_url, content_type
    FROM public.messages
    WHERE media_url IS NOT NULL AND media_url LIKE '/api/media/%'
  `);
  console.log(`Found ${msgsWithRelUrl.rows.length} messages with relative media_url in public.messages`);

  for (const row of msgsWithRelUrl.rows) {
    try {
      const publicUrl = await uploadToMinio(row.media_url);
      if (publicUrl) {
        await client.query('UPDATE public.messages SET media_url = $1 WHERE id = $2', [publicUrl, row.id]);
        console.log(`Updated message ${row.id} -> ${publicUrl}`);
      }
    } catch (e) {
      console.error(`Error syncing message ${row.id}:`, e.message);
    }
  }

  // 2. Also check woohub."Message" for STICKER and media in conversations of the current user
  // Pull any stickers that were previously missed or imported as text
  const stickersInWoohub = await client.query(`
    SELECT wm.id, wm."keyId", wm.type, wm."mediaUrl", wm."remoteJid", wm."timestamp", wm."fromMe"
    FROM woohub."Message" wm
    WHERE wm.type IN ('STICKER', 'IMAGE', 'AUDIO', 'VIDEO', 'DOCUMENT')
      AND wm."mediaUrl" IS NOT NULL
      AND wm."remoteJid" IN (
        SELECT REPLACE(c.phone, '+', '') || '@s.whatsapp.net' FROM public.contacts c
      )
    ORDER BY wm."timestamp" DESC
    LIMIT 100
  `);

  console.log(`Found ${stickersInWoohub.rows.length} media messages in woohub for active contacts`);

  let syncedCount = 0;
  for (const wm of stickersInWoohub.rows) {
    const keyId = wm.keyId || wm.id;
    const typeStr = (wm.type || 'IMAGE').toLowerCase();
    const contentType = typeStr === 'sticker' ? 'sticker' : typeStr;

    // Check if message exists in public.messages
    const existing = await client.query(
      'SELECT id, media_url, content_type FROM public.messages WHERE message_id = $1 LIMIT 1',
      [keyId]
    );

    if (existing.rows.length > 0) {
      const row = existing.rows[0];
      if (!row.media_url || !row.media_url.startsWith('https://storage.wootech.com.br/') || row.content_type !== contentType) {
        const publicUrl = await uploadToMinio(wm.mediaUrl);
        if (publicUrl) {
          await client.query(
            'UPDATE public.messages SET media_url = $1, content_type = $2 WHERE id = $3',
            [publicUrl, contentType, row.id]
          );
          syncedCount++;
          console.log(`Synced existing msg ${keyId} (${contentType}) -> ${publicUrl}`);
        }
      }
    }
  }

  console.log(`Backfill finished! Synced ${syncedCount} media items.`);
  await client.end();
}

main().catch(console.error);
