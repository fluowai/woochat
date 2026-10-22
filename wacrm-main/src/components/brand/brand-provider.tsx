'use client';

import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import type { ResellerBranding } from '@/lib/resellers/types';

interface BrandContextType {
  brandName: string;
  brandShort: string;
  tagline: string;
  logoUrl: string | null;
  logoDarkUrl: string | null;
  faviconUrl: string | null;
  primaryColor: string;
  themePreset: string;
  isWhitelabel: boolean;
  onboardingCompleted: boolean;
  loading: boolean;
  refreshBranding: () => Promise<void>;
}

const defaultBrandContext: BrandContextType = {
  brandName: process.env.NEXT_PUBLIC_BRAND_NAME || 'WooChat',
  brandShort: process.env.NEXT_PUBLIC_BRAND_SHORT || 'WooChat',
  tagline: 'O seu hub completo de conversas, comunicação e automação. Mais eficiência, mais leads, mais resultados.',
  logoUrl: null,
  logoDarkUrl: null,
  faviconUrl: '/brand/woochat-logo.png',
  primaryColor: '#FF6A00',
  themePreset: 'wootech',
  isWhitelabel: process.env.NEXT_PUBLIC_APP_MODE === 'whitelabel',
  onboardingCompleted: true,
  loading: true,
  refreshBranding: async () => {},
};

const BrandContext = createContext<BrandContextType>(defaultBrandContext);

export function useBrand() {
  return useContext(BrandContext);
}

function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const clean = hex.replace(/^#/, '');
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return { r, g, b };
  }
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return { r, g, b };
  }
  return null;
}

function getContrastingTextColor(hex: string): string {
  const rgb = hexToRgb(hex);
  if (!rgb) return '#ffffff';
  // Standard luminance formula
  const yiq = (rgb.r * 299 + rgb.g * 587 + rgb.b * 114) / 1000;
  return yiq >= 150 ? '#09090b' : '#ffffff';
}

export function BrandProvider({ children }: { children: React.ReactNode }) {
  const [brand, setBrand] = useState<BrandContextType>(defaultBrandContext);

  const applyBrandStyles = useCallback((branding: ResellerBranding) => {
    if (typeof document === 'undefined') return;

    const root = document.documentElement;

    // Apply theme preset if specified
    if (branding.theme_preset) {
      root.dataset.theme = branding.theme_preset;
    }

    // Apply custom primary color variables if specified
    if (branding.primary_color) {
      const color = branding.primary_color;
      const textColor = getContrastingTextColor(color);

      root.style.setProperty('--primary', color);
      root.style.setProperty('--primary-foreground', textColor);
      root.style.setProperty('--ring', color);
      root.style.setProperty('--sidebar-primary', color);
      root.style.setProperty('--sidebar-primary-foreground', textColor);
      root.style.setProperty('--sidebar-ring', color);
      root.style.setProperty('--primary-hover', color);
      root.style.setProperty('--primary-soft', `${color}1f`);
      root.style.setProperty('--primary-soft-2', `${color}38`);
    }

    // Update favicon if provided
    if (branding.favicon_url) {
      let link = document.querySelector<HTMLLinkElement>("link[rel*='icon']");
      if (!link) {
        link = document.createElement('link');
        link.rel = 'icon';
        document.head.appendChild(link);
      }
      link.href = branding.favicon_url;
    }
  }, []);

  const loadBranding = useCallback(async () => {
    try {
      const res = await fetch('/api/public/branding', { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as {
          isWhitelabel: boolean;
          brand_name: string;
          brand_short: string;
          tagline: string;
          logo_url: string | null;
          logo_dark_url: string | null;
          favicon_url: string | null;
          primary_color: string;
          theme_preset: string;
          onboarding_completed: boolean;
        };

        const loaded: BrandContextType = {
          brandName: data.brand_name || defaultBrandContext.brandName,
          brandShort: data.brand_short || defaultBrandContext.brandShort,
          tagline: data.tagline || defaultBrandContext.tagline,
          logoUrl: data.logo_url,
          logoDarkUrl: data.logo_dark_url,
          faviconUrl: data.favicon_url,
          primaryColor: data.primary_color || defaultBrandContext.primaryColor,
          themePreset: data.theme_preset || defaultBrandContext.themePreset,
          isWhitelabel: Boolean(data.isWhitelabel),
          onboardingCompleted: Boolean(data.onboarding_completed),
          loading: false,
          refreshBranding: loadBranding,
        };

        setBrand(loaded);
        applyBrandStyles({
          primary_color: loaded.primaryColor,
          theme_preset: loaded.themePreset,
          favicon_url: loaded.faviconUrl,
        });
      }
    } catch (err) {
      console.warn('[BrandProvider] failed to load dynamic branding:', err);
      setBrand((prev) => ({ ...prev, loading: false }));
    }
  }, [applyBrandStyles]);

  useEffect(() => {
    void loadBranding();
  }, [loadBranding]);

  return (
    <BrandContext.Provider value={brand}>
      {children}
    </BrandContext.Provider>
  );
}
