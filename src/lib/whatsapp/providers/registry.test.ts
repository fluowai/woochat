import { describe, expect, it } from 'vitest';
import { getProviderCapabilities, listProviders, resolveProvider } from './registry';
import { isProviderId } from './types';

describe('provider registry', () => {
  it('exposes only the active Meta provider', () => {
    expect(listProviders().map((provider) => provider.id)).toEqual(['meta', 'waha']);
    expect(resolveProvider('meta').available).toBe(true);
    expect(resolveProvider('waha').available).toBe(true);
  });

  it('falls back to Meta for missing provider ids', () => {
    expect(resolveProvider(undefined).id).toBe('meta');
    expect(resolveProvider(null).id).toBe('meta');
  });

  it('keeps Meta capabilities explicit', () => {
    const capabilities = getProviderCapabilities('meta');
    expect(capabilities.qrConnect).toBe(false);
    expect(capabilities.templates).toBe(true);
  });

  it('validates only supported provider ids', () => {
    expect(isProviderId('meta')).toBe(true);
    expect(isProviderId('waha')).toBe(true);
  });
});
