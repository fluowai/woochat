import { NextResponse } from 'next/server'
import { BRAND } from '@/lib/brand'
import { evaluateBootControl } from '@/lib/licensing/boot-gate'
import { getLicenseGateState } from '@/lib/licensing/license-gate'
import { checkSchemaDrift } from '@/lib/saas/schema-drift'

export const dynamic = 'force-dynamic'

export async function GET() {
  const gate = await getLicenseGateState()
  const schemaDrift = await checkSchemaDrift(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
  )

  // Numa stack gerida, uma licença inválida (ou em falta) tem de
  // devolver 503: o healthcheck do Docker/Swarm marca o container como
  // unhealthy e o balanceador deixa de lhe enviar tráfego.
  const boot = await evaluateBootControl()

  const body = {
    status: boot.ok ? ('ok' as const) : ('unhealthy' as const),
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
    ...(boot.ok ? {} : { boot_control: { ok: false, reason: boot.reason } }),
  }

  return NextResponse.json(body, { status: boot.ok ? 200 : 503 })
}
