import { expect, it, vi } from 'vitest';
import { POST } from './route';
import { applyApprovedCheckout, BillingInputError } from '@/lib/platform/billing';

vi.mock('@/lib/platform/billing', () => ({ BillingInputError: class extends Error {}, applyApprovedCheckout: vi.fn() }));

const checkout = '12345678-1234-1234-1234-123456789abc';
function post(provider: string, body: unknown) {
  return POST(new Request(`https://crm.example/api/webhooks/payments/${provider}?checkout=${checkout}`, {
    method: 'POST', body: JSON.stringify(body),
  }), { params: Promise.resolve({ provider }) });
}
it('uses the payment resource ID and ignores notification claims about status, price and tenant', async () => {
  vi.mocked(applyApprovedCheckout).mockResolvedValueOnce({ applied: false });
  const response = await post('mercadopago', {
    id: 44, data: { id: '99' }, status: 'approved', amountCents: 1, accountId: 'other',
  });
  expect(await response.json()).toEqual({ received: true, applied: false });
  expect(applyApprovedCheckout).toHaveBeenCalledWith('mercadopago', checkout, '99');
});
it('allows a failed delivery to retry and acknowledges a settled duplicate', async () => {
  const errorLog = vi.spyOn(console, 'error').mockImplementation(() => {});
  try {
    vi.mocked(applyApprovedCheckout).mockRejectedValueOnce(new Error('temporary'))
      .mockResolvedValueOnce({ applied: true }).mockResolvedValueOnce({ applied: false, duplicate: true });
    const send = () => post('pagbank', { id: 'ORDE_1', reference_id: checkout });
    expect((await send()).status).toBe(503);
    expect(await (await send()).json()).toEqual({ received: true, applied: true });
    expect(await (await send()).json()).toEqual({ received: true, applied: false, duplicate: true });
    expect(applyApprovedCheckout).toHaveBeenCalledWith('pagbank', checkout, 'ORDE_1');
  } finally { errorLog.mockRestore(); }
});
it('rejects mismatched payments', async () => {
  vi.mocked(applyApprovedCheckout).mockRejectedValueOnce(new BillingInputError('Pagamento divergente.'));
  expect((await post('mercadopago', { data: { id: 7 } })).status).toBe(422);
});
it.each([
  ['unknown', {}, 422], ['pagbank', null, 400], ['mercadopago', { id: 5 }, 422],
  ['mercadopago', { type: 'merchant_order' }, 200],
])('handles unsupported or malformed notifications', async (provider, body, status) => {
  expect((await post(String(provider), body)).status).toBe(status);
  expect(applyApprovedCheckout).not.toHaveBeenCalled();
});
