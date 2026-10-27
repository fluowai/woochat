import { describe, expect, it } from 'vitest';
import {
  getProviderCapabilities,
  listProviders,
  resolveProvider,
} from './registry';
import { isProviderId, ProviderUnavailableError } from './types';

describe('provider registry', () => {
  it('resolves meta as available', () => {
    const p = resolveProvider('meta');
    expect(p.id).toBe('meta');
    expect(p.available).toBe(true);
  });

  it('falls back to meta for null/undefined/unknown ids', () => {
    expect(resolveProvider(undefined).id).toBe('meta');
    expect(resolveProvider(null).id).toBe('meta');
  });

  it('declares wuzapi as unavailable, while wa-akg and meta are available', () => {
    const byId = Object.fromEntries(listProviders().map((p) => [p.id, p]));
    expect(byId.meta.available).toBe(true);
    expect(byId['wa-akg'].available).toBe(true);
    expect(byId.wuzapi.available).toBe(false);
  });

  it('does not treat QR connectors as having Meta-approved templates', () => {
    const wuzapi = getProviderCapabilities('wuzapi');
    expect(wuzapi.qrConnect).toBe(true);
    expect(wuzapi.templates).toBe(false);
    expect(wuzapi.requiresApprovedTemplates).toBe(false);

    const akg = getProviderCapabilities('wa-akg');
    expect(akg.qrConnect).toBe(true);
    expect(akg.requiresApprovedTemplates).toBe(false);

    const meta = getProviderCapabilities('meta');
    expect(meta.qrConnect).toBe(false);
    expect(meta.templates).toBe(true);
    expect(meta.requiresApprovedTemplates).toBe(true);
  });

  it('throws ProviderUnavailableError when sending through a stub', async () => {
    const wuzapi = resolveProvider('wuzapi');
    await expect(
      wuzapi.sendText({
        phoneNumberId: 'x',
        accessToken: 'x',
        to: '5511999999999',
        text: 'hi',
      }),
    ).rejects.toBeInstanceOf(ProviderUnavailableError);
  });

  it('validates provider ids', () => {
    expect(isProviderId('meta')).toBe(true);
    expect(isProviderId('whatsmeow')).toBe(true);
    expect(isProviderId('wa-akg')).toBe(true);
    expect(isProviderId('woohub')).toBe(true);
    expect(isProviderId('wuzapi')).toBe(true);
    expect(isProviderId('woocalls')).toBe(true);
    expect(isProviderId('evolution')).toBe(false);
    expect(isProviderId('twilio')).toBe(false);
    expect(isProviderId(undefined)).toBe(false);
  });
});

describe('meta provider error normalization', () => {
  const meta = resolveProvider('meta');

  it('classifies an expired-token failure as auth (not retryable)', () => {
    const err = Object.assign(new Error('Access token has expired'), { code: 190 });
    const out = meta.normalizeError(err);
    expect(out.provider).toBe('meta');
    expect(out.category).toBe('auth');
    expect(out.retryable).toBe(false);
    expect(out.code).toBe(190);
  });

  it('classifies a rate-limit failure as retryable', () => {
    const out = meta.normalizeError(new Error('Too many requests — rate limit reached'));
    expect(out.category).toBe('rate_limit');
    expect(out.retryable).toBe(true);
  });

  it('classifies a recipient rejection', () => {
    const out = meta.normalizeError(
      new Error('Recipient phone number not in allowed list'),
    );
    expect(out.category).toBe('recipient');
    expect(out.retryable).toBe(false);
  });

  it('never throws on exotic inputs', () => {
    expect(meta.normalizeError('boom').category).toBe('unknown');
    expect(meta.normalizeError(undefined).message).toBeTypeOf('string');
  });
});
