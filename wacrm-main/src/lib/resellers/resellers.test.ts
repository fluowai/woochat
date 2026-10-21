import { describe, it, expect, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'

const mocks = vi.hoisted(() => ({
  enforceProvisioning: vi.fn(async () => undefined),
}))

vi.mock('@/lib/saas/enforce', () => ({
  enforceProvisioning: mocks.enforceProvisioning,
}))

import { getUserReseller, listResellerCompanies } from './resellers'
import { bindAccountToReseller } from './server'

describe('Reseller service', () => {
  it('resolves user reseller membership and details', async () => {
    const fakeClient = {
      from: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockResolvedValue({
              data: {
                id: 'rm-1',
                reseller_id: 'res-1',
                user_id: 'usr-1',
                role: 'super_admin',
                created_at: '2026-10-12T00:00:00Z',
                resellers: {
                  id: 'res-1',
                  name: 'Parceiro Alpha',
                  slug: 'alpha',
                  document: '00.000.000/0001-00',
                  contact_email: 'contato@alpha.test',
                  status: 'active',
                  created_at: '2026-10-12T00:00:00Z',
                },
              },
              error: null,
            }),
          }),
        }),
      }),
    } as unknown as SupabaseClient

    const result = await getUserReseller(fakeClient, 'usr-1')
    expect(result).not.toBeNull()
    expect(result?.reseller.name).toBe('Parceiro Alpha')
    expect(result?.membership.role).toBe('super_admin')
  })

  it('lists reseller managed companies correctly', async () => {
    const fakeClient = {
      from: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            order: vi.fn().mockResolvedValue({
              data: [
                {
                  id: 'acc-1',
                  name: 'Imobiliária Prime',
                  segment: 'imobiliarias',
                  created_at: '2026-10-12T00:00:00Z',
                  subscriptions: [{ status: 'active' }],
                },
              ],
              error: null,
            }),
          }),
        }),
      }),
    } as unknown as SupabaseClient

    const companies = await listResellerCompanies(fakeClient, 'res-1')
    expect(companies).toHaveLength(1)
    expect(companies[0].name).toBe('Imobiliária Prime')
    expect(companies[0].segment).toBe('imobiliarias')
    expect(companies[0].subscriptionStatus).toBe('active')
  })

  it('binds an account to a reseller partner successfully', async () => {
    const fakeClient = {
      from: vi.fn().mockReturnValue({
        update: vi.fn().mockReturnValue({
          eq: vi.fn().mockResolvedValue({ error: null }),
        }),
      }),
    } as unknown as SupabaseClient

    mocks.enforceProvisioning.mockClear()

    const success = await bindAccountToReseller(fakeClient, 'acc-1', 'res-1')
    expect(success).toBe(true)
    expect(mocks.enforceProvisioning).toHaveBeenCalledWith('res-1')
  })

  it('gates the binding behind the provisioning license check', async () => {
    const fakeClient = {
      from: vi.fn().mockReturnValue({
        update: vi.fn().mockReturnValue({
          eq: vi.fn().mockResolvedValue({ error: null }),
        }),
      }),
    } as unknown as SupabaseClient

    mocks.enforceProvisioning.mockClear()
    mocks.enforceProvisioning.mockRejectedValueOnce(
      Object.assign(new Error('Este reseller não possui licença de stack ativa.'), {
        name: 'ProvisioningError',
        code: 'LICENSE_REQUIRED',
        status: 403,
      }),
    )

    await expect(bindAccountToReseller(fakeClient, 'acc-1', 'res-1')).rejects.toMatchObject({
      code: 'LICENSE_REQUIRED',
    })
    expect(fakeClient.from).not.toHaveBeenCalled()
  })
})
