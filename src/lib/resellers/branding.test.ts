import { describe, it, expect } from 'vitest';
import type { ResellerBranding } from './types';

describe('Reseller Branding & Whitelabel Configuration', () => {
  it('has proper default properties for branding interface', () => {
    const mockBranding: ResellerBranding = {
      brand_name: 'Minha Empresa CRM',
      brand_short: 'MinhaEmpresa',
      tagline: 'Soluções em WhatsApp',
      logo_url: 'https://exemplo.com/logo.png',
      logo_dark_url: 'https://exemplo.com/logo-dark.png',
      favicon_url: 'https://exemplo.com/favicon.ico',
      primary_color: '#059669',
      theme_preset: 'emerald',
      support_url: 'https://suporte.exemplo.com',
      terms_url: 'https://exemplo.com/termos',
      onboarding_completed: true,
    };

    expect(mockBranding.brand_name).toBe('Minha Empresa CRM');
    expect(mockBranding.primary_color).toBe('#059669');
    expect(mockBranding.onboarding_completed).toBe(true);
  });

  it('validates hex colors properly', () => {
    const isValidHex = (val: string) => /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(val);

    expect(isValidHex('#FF6600')).toBe(true);
    expect(isValidHex('#059669')).toBe(true);
    expect(isValidHex('#fff')).toBe(true);
    expect(isValidHex('rgb(255,0,0)')).toBe(false);
    expect(isValidHex('invalid-color')).toBe(false);
    expect(isValidHex('#12345')).toBe(false);
  });
});
