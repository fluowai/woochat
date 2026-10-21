import { NextResponse } from 'next/server'
import { BRAND } from '@/lib/brand'
import { getLicenseGateState } from '@/lib/licensing/license-gate'
import { checkSchemaDrift } from '@/lib/saas/schema-drift'

export const dynamic = 'force-dynamic'

export async function GET() {
  const gate = await getLicenseGateState()
  const schemaDrift = await checkSchemaDrift(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
  )

  return NextResponse.json({
    status: 'ok',
    brand: BRAND.name,
    org: BRAND.org,
    version: '0.8.0',
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.floor(process.uptime()),
    license: {
      status: gate.status,
      mode: gate.mode,
    },
    tenant: process.env.INSTALLATION_ID ? 'self' : 'platform',
    schema_drift: schemaDrift,
  })
}
