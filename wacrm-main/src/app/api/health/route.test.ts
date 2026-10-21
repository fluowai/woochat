import { describe, it, expect } from 'vitest'
import { GET } from './route'

describe('GET /api/health', () => {
  it('returns ok status with brand metadata and timestamp', async () => {
    const res = await GET()
    expect(res.status).toBe(200)

    const data = await res.json()
    expect(data.status).toBe('ok')
    expect(data.brand).toBe('Woodesk Comercial')
    expect(data.org).toBe('Wootech')
    expect(typeof data.timestamp).toBe('string')
    expect(typeof data.uptimeSeconds).toBe('number')
  })

  it('exposes additive license, tenant and schema drift fields', async () => {
    const res = await GET()
    const data = await res.json()

    expect(data.license).toEqual({ status: 'unconfigured', mode: 'hosted' })
    expect(data.tenant).toBe('platform')
    expect(['ok', 'behind', 'unknown']).toContain(data.schema_drift)
  })
})
