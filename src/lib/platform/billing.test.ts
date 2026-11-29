import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { applyApprovedCheckout, BillingInputError, createBillingCheckout } from './billing';
import { getCheckoutCredentials, getPaymentCredentials } from './payment-connections';

vi.mock('./payment-connections', () => ({
  getPaymentCredentials: vi.fn(),
  getCheckoutCredentials: vi.fn(),
}));

const id = 'a4d79630-d08d-4e19-8c5f-d9be8f173e97';
const input = {
  accountId: 'account', planId: 'plan', customerEmail: 'client@example.org',
  successUrl: 'https://store.example/success', cancelUrl: 'https://store.example/cancel',
  amountCents: 1,
};
const session = {
  id, status: 'pending', amount_cents: 3510, provider_session_id: 'preference',
  payment_environment: 'production', payment_connection_id: 'merchant',
};
const payment = {
  id: 222, order: { id: 33 }, status: 'approved', transaction_amount: 35.1,
  currency_id: 'BRL', external_reference: id, live_mode: true,
};
const mockFetch = vi.fn<typeof fetch>();
const json = (value: unknown) => Response.json(value);

// Exercise the actual Supabase REST client. Every DB and provider response is local.
beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://db.example');
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'test');
  vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://store.example');
  mockFetch.mockReset();
  vi.stubGlobal('fetch', mockFetch);
  vi.mocked(getCheckoutCredentials).mockResolvedValue({ accessToken: 'server' });
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe('createBillingCheckout', () => {
  it.each(['pagbank', 'mercadopago'] as const)('quotes and stores the catalog price for %s', async provider => {
    vi.mocked(getPaymentCredentials).mockResolvedValue({
      id: 'merchant', environment: 'production', provider, credentials: { accessToken: 'server' }, config: {},
    });
    mockFetch.mockResolvedValueOnce(json({ price_cents: 3510 }))
      .mockResolvedValueOnce(json({ reseller_id: 'reseller' }))
      .mockResolvedValueOnce(json({ id: 'preference', init_point: 'url', links: [{ rel: 'PAY', href: 'url' }] }))
      .mockResolvedValueOnce(json({ id, checkout_url: 'url' }));
    expect(await createBillingCheckout(input)).toEqual({ id, checkout_url: 'url' });
    const [plan, , create, insert] = mockFetch.mock.calls;
    expect(String(plan[0])).toContain('is_active=eq.true');
    expect(getPaymentCredentials).toHaveBeenCalledWith('reseller', 'reseller');
    const body = JSON.parse(String(create[1]?.body));
    const stored = JSON.parse(String(insert[1]?.body));
    expect(stored).toMatchObject({ amount_cents: 3510, provider_session_id: 'preference', payment_connection_id: 'merchant' });
    if (provider === 'mercadopago') {
      expect(body.items[0].unit_price).toBe(35.1);
      expect(body.external_reference).toBe(stored.id);
      expect(new URL(body.notification_url).searchParams.get('checkout')).toBe(stored.id);
    } else {
      expect(body.items[0].unit_amount).toBe(3510);
      expect(body.reference_id).toBe(stored.id);
      expect(body.payment_notification_urls).toEqual(['https://store.example/api/webhooks/payments/pagbank']);
    }
  });

  it.each([null, { price_cents: null }, { price_cents: 0 }])('rejects an unavailable plan or price', async plan => {
    mockFetch.mockResolvedValueOnce(json(plan));
    await expect(createBillingCheckout(input)).rejects.toThrow(BillingInputError);
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });
});

describe('applyApprovedCheckout', () => {
  it('settles the verified payment against the stored preference and price', async () => {
    mockFetch.mockResolvedValueOnce(json(session)).mockResolvedValueOnce(json(payment))
      .mockResolvedValueOnce(json({ preference_id: 'preference' })).mockResolvedValueOnce(json(true));
    expect(await applyApprovedCheckout('mercadopago', id, '222')).toEqual({ applied: true });
    expect(getCheckoutCredentials).toHaveBeenCalledWith('merchant', 'mercadopago', 'production');
    expect(mockFetch.mock.calls.slice(1, 3).map(call => call[0])).toEqual([
      'https://api.mercadopago.com/v1/payments/222', 'https://api.mercadopago.com/merchant_orders/33',
    ]);
    expect(JSON.parse(String(mockFetch.mock.calls[3][1]?.body))).toEqual({
      p_checkout_id: id, p_provider: 'mercadopago', p_session_id: 'preference', p_amount_cents: 3510, p_payment_id: '222',
    });
  });
  it.each([
    { external_reference: 'other' }, { id: 1 }, { live_mode: false }, { currency_id: 'USD' },
    { transaction_amount: 35.09 }, { transaction_amount: 35.099 }, { transaction_amount_refunded: 1 },
  ])('rejects a mismatched Mercado Pago payment %j', async patch => {
    mockFetch.mockResolvedValueOnce(json(session)).mockResolvedValueOnce(json({ ...payment, ...patch }))
      .mockResolvedValueOnce(json({ preference_id: 'preference' }));
    await expect(applyApprovedCheckout('mercadopago', id, '222')).rejects.toThrow(BillingInputError);
    expect(mockFetch.mock.calls.some(([url]) => String(url).includes('/rpc/'))).toBe(false);
  });
  it('rejects a different preference even when amount and reference match', async () => {
    mockFetch.mockResolvedValueOnce(json(session)).mockResolvedValueOnce(json(payment))
      .mockResolvedValueOnce(json({ preference_id: 'another' }));
    await expect(applyApprovedCheckout('mercadopago', id, '222')).rejects.toThrow(BillingInputError);
  });
  it('leaves pending payments eligible for a later delivery', async () => {
    mockFetch.mockResolvedValueOnce(json(session)).mockResolvedValueOnce(json({ ...payment, status: 'pending' }));
    expect(await applyApprovedCheckout('mercadopago', id, '222')).toEqual({ applied: false });
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });
  it('acknowledges an already settled checkout without repeating the subscription update', async () => {
    mockFetch.mockResolvedValueOnce(json({ ...session, status: 'paid' }));
    expect(await applyApprovedCheckout('pagbank', id, 'ORDE_1')).toEqual({ applied: false, duplicate: true });
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });
  it.each([
    ['ORDE_1', id, 3510, 'BRL', true], ['ORDE_2', id, 3510, 'BRL', false],
    ['ORDE_1', 'other', 3510, 'BRL', false], ['ORDE_1', id, 35, 'BRL', false],
    ['ORDE_1', id, 3510, 'USD', false],
  ] as const)('verifies PagBank order %s, reference %s and amount %s %s', async (orderId, reference, value, currency, valid) => {
    mockFetch.mockResolvedValueOnce(json(session)).mockResolvedValueOnce(json({
      id: orderId, reference_id: reference, charges: [{ status: 'PAID', amount: { currency, value } }],
    })).mockResolvedValueOnce(json(true));
    const result = applyApprovedCheckout('pagbank', id, 'ORDE_1');
    if (valid) await expect(result).resolves.toEqual({ applied: true });
    else await expect(result).rejects.toThrow(BillingInputError);
  });
});
