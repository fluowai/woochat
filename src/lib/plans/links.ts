export function buildPlanSignupLink(planCode: string, origin: string, customDomain?: string | null): string {
  const base = customDomain?.trim()
    ? `https://${customDomain.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/+$/, '')}`
    : origin.replace(/\/+$/, '');
  const url = new URL('/signup', base);
  url.searchParams.set('plan', planCode);
  return url.toString();
}
