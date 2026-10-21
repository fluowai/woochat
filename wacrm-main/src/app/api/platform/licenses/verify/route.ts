import { handleLicenseVerify } from '@/lib/licensing/verify-request';

export const runtime = 'nodejs';

export async function POST(request: Request): Promise<Response> {
  return handleLicenseVerify(request);
}
