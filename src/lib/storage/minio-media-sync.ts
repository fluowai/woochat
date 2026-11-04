import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';

// Singleton S3 client for MinIO
let _s3Client: S3Client | null = null;

function getS3Client(): S3Client {
  if (!_s3Client) {
    const endpoint = process.env.MINIO_ENDPOINT || 'https://storage.wootech.com.br';
    const region = process.env.MINIO_REGION || 'us-east-1';
    const accessKeyId = process.env.MINIO_ACCESS_KEY || 'VLL4JDNIPJKPPF30PXA4';
    const secretAccessKey = process.env.MINIO_SECRET_KEY || 'M7si1sb+Yb9w+g+mVCvNtX+IrTI3EsV+9YPyvfmL';

    _s3Client = new S3Client({
      endpoint,
      region,
      forcePathStyle: true,
      credentials: {
        accessKeyId,
        secretAccessKey,
      },
    });
  }
  return _s3Client;
}

function getMimeType(filename: string): string {
  const ext = filename.split('.').pop()?.toLowerCase();
  switch (ext) {
    case 'webp':
      return 'image/webp';
    case 'jpg':
    case 'jpeg':
      return 'image/jpeg';
    case 'png':
      return 'image/png';
    case 'gif':
      return 'image/gif';
    case 'ogg':
    case 'oga':
    case 'opus':
      return 'audio/ogg';
    case 'mp3':
      return 'audio/mpeg';
    case 'm4a':
      return 'audio/mp4';
    case 'mp4':
      return 'video/mp4';
    case 'pdf':
      return 'application/pdf';
    case 'doc':
      return 'application/msword';
    case 'docx':
      return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    default:
      return 'application/octet-stream';
  }
}

/**
 * Downloads media from WA-AKG and uploads it to the MinIO woochat bucket.
 * Returns the permanent public URL in MinIO:
 * https://storage.wootech.com.br/woochat/media/<filename>
 */
export async function syncMediaToMinio(
  rawMediaUrl: string | null | undefined
): Promise<string | null> {
  if (!rawMediaUrl || typeof rawMediaUrl !== 'string') return null;

  const trimmed = rawMediaUrl.trim();
  if (!trimmed) return null;

  const bucket = process.env.MINIO_BUCKET || 'woochat';
  const publicBase = (
    process.env.MINIO_PUBLIC_BASE_URL ||
    process.env.MINIO_ENDPOINT ||
    'https://storage.wootech.com.br'
  ).replace(/\/+$/, '');

  // If already hosted on our MinIO bucket, return immediately
  if (trimmed.includes(bucket) && (trimmed.startsWith('http://') || trimmed.startsWith('https://'))) {
    return trimmed;
  }

  // Extract file basename
  const filename = trimmed.split('?')[0].split('/').pop();
  if (!filename) return trimmed;

  const s3Key = `media/${filename}`;
  const finalPublicUrl = `${publicBase}/${bucket}/${s3Key}`;

  // Candidate base URLs to fetch media from WA-AKG
  const candidates: string[] = [];

  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    candidates.push(trimmed);
  } else {
    const relPath = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
    if (process.env.WA_AKG_BASE_URL) {
      candidates.push(`${process.env.WA_AKG_BASE_URL.replace(/\/+$/, '')}${relPath}`);
    }
    // Docker Swarm internal hostname
    candidates.push(`http://woocrm-wa-akg:3001${relPath}`);
    // Remote host fallback
    candidates.push(`http://core.wootech.com.br:3001${relPath}`);
    // Public proxy fallback
    candidates.push(`https://woochat.wootech.com.br/wa-api${relPath}`);
  }

  const apiKey = process.env.WA_AKG_API_KEY || 'wootech-akg-secret-key-123';

  let downloadedBuffer: Buffer | null = null;
  let detectedContentType: string | null = null;

  for (const url of candidates) {
    try {
      const res = await fetch(url, {
        headers: {
          'X-API-Key': apiKey,
          Authorization: `Bearer ${apiKey}`,
        },
        signal: AbortSignal.timeout(10000),
      });

      if (res.ok) {
        const ct = res.headers.get('content-type');
        if (ct && !ct.includes('text/html')) {
          detectedContentType = ct;
        }
        const ab = await res.arrayBuffer();
        if (ab.byteLength > 0) {
          downloadedBuffer = Buffer.from(ab);
          break;
        }
      }
    } catch {
      // Continue to next candidate
    }
  }

  if (!downloadedBuffer) {
    console.warn(`[syncMediaToMinio] Could not download media from any source: ${trimmed}`);
    return trimmed;
  }

  const contentType = detectedContentType || getMimeType(filename);

  try {
    const s3 = getS3Client();
    await s3.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: s3Key,
        Body: downloadedBuffer,
        ContentType: contentType,
      })
    );

    return finalPublicUrl;
  } catch (err) {
    console.error(`[syncMediaToMinio] MinIO upload error for ${s3Key}:`, err);
    return trimmed;
  }
}
