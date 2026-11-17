import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

async function authenticated() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  return Boolean(user);
}

export async function GET(_request: Request) {
  if (!(await authenticated())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  return NextResponse.json(
    {
      success: false,
      code: 'whatsapp_provider_removed',
      error: 'A integração de instâncias foi removida durante a transição para o WAHA.',
    },
    { status: 410 },
  );
}

export async function POST(_request: Request) {
  if (!(await authenticated())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  return NextResponse.json(
    { success: false, code: 'whatsapp_provider_removed', error: 'A integração de instâncias foi removida durante a transição para o WAHA.' },
    { status: 410 },
  );
}
