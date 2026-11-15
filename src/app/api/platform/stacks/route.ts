import { NextResponse } from 'next/server';

import { toErrorResponse } from '@/lib/auth/account';
export const runtime = 'nodejs';

function retiredResponse() {
  return NextResponse.json(
    {
      error: 'Provisionamento por stack foi descontinuado.',
      code: 'STACK_PROVISIONING_REMOVED',
      replacement: '/platform/resellers',
    },
    { status: 410 }
  );
}

/** Lista as stacks registadas. */
export async function GET() {
  return retiredResponse();
}

/**
 * Gera o pacote de instalação de uma stack para um reseller. A senha de
 * controlo e a licença só são mostradas nesta resposta.
 */
export async function POST(request: Request) {
  return retiredResponse();
}
