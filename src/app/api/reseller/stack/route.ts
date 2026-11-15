import { NextResponse } from 'next/server';

import { toErrorResponse } from '@/lib/auth/account';
export const runtime = 'nodejs';

function retiredResponse() {
  return NextResponse.json(
    {
      error: 'Provisionamento por stack foi descontinuado.',
      code: 'STACK_PROVISIONING_REMOVED',
      replacement: '/reseller/onboarding',
    },
    { status: 410 }
  );
}

/**
 * Estado da stack do super admin: data source (Supabase/MinIO próprios),
 * licenças emitidas e stacks registadas.
 */
export async function GET() {
  return retiredResponse();
}

/**
 * Gera (ou regenera) o pacote de instalação da stack.
 *
 * A resposta traz o compose, o `.env` e a senha de controlo — em claro,
 * uma única vez. Depois disto só existe o hash no control plane.
 */
export async function POST(request: Request) {
  return retiredResponse();
}
