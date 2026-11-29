import { expect, it, vi } from 'vitest';
import { POST } from './route';
import { requireRole } from '@/lib/auth/account';
import { BillingInputError, createBillingCheckout } from '@/lib/platform/billing';

vi.mock('@/lib/auth/account', () => ({ requireRole: vi.fn(async () => ({ accountId: 'tenant' })) }));
vi.mock('@/lib/platform/billing', () => ({ BillingInputError: class extends Error {}, createBillingCheckout: vi.fn() }));

const fields = {
  planId: '12345678-1234-1234-1234-123456789abc', customerEmail: 'a@example.com',
  successUrl: 'https://store.example/s', cancelUrl: 'https://store.example/c',
};
function post(body: unknown) {
  return POST(new Request('https://store.example/api/billing/checkout', { method: 'POST', body: JSON.stringify(body) }));
}

it.each([{}, { amountCents: 1, accountId: 'other' }])('accepts current and legacy request bodies', async extras => {
  vi.mocked(createBillingCheckout).mockResolvedValue({ id: 'session', checkout_url: 'url' });
  const response = await post({ ...fields, ...extras });
  expect(response.status).toBe(201);
  expect(await response.json()).toEqual({ id: 'session', checkout_url: 'url' });
  expect(requireRole).toHaveBeenCalledWith('admin');
  expect(createBillingCheckout).toHaveBeenCalledWith({ ...fields, accountId: 'tenant', customerName: undefined });
});
it('returns 422 for an unpriced plan', async () => {
  vi.mocked(createBillingCheckout).mockRejectedValueOnce(new BillingInputError('Plano indisponível.'));
  expect((await post(fields)).status).toBe(422);
});
it('rejects missing fields before contacting billing', async () => {
  expect((await post({ amountCents: 1 })).status).toBe(422);
  expect(createBillingCheckout).not.toHaveBeenCalled();
});
