import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

import { checkLicenseForRequest } from '@/lib/licensing/reseller-license';
import {
  TENANT_COOKIE_MAX_AGE_S,
  TENANT_COOKIE_NAME,
  TENANT_HEADER_ANON_KEY,
  TENANT_HEADER_SUPABASE_URL,
  encodeTenantCookie,
} from '@/lib/tenancy/tenant-propagation';
import { resolveTenantByHost } from '@/lib/tenancy/tenant-resolver';

const LICENSE_EXEMPT_PATHS = [
  '/login',
  '/signup',
  '/forgot-password',
  '/api/health',
];

const PROTECTED_PATHS = [
  '/dashboard',
  '/admin',
  '/inbox',
  '/contacts',
  '/tasks',
  '/pipelines',
  '/prospecting',
  '/cadences',
  '/broadcasts',
  '/automations',
  '/flows',
  '/agents',
  '/ai',
  '/notifications',
  '/settings',
  '/platform',
  '/reseller',
  '/calls',
  '/channels',
  '/modules',
];

function isLicenseExempt(pathname: string): boolean {
  return (
    LICENSE_EXEMPT_PATHS.includes(pathname) ||
    pathname.startsWith('/bot') ||
    pathname.startsWith('/api/bot')
  );
}

export async function proxy(request: NextRequest) {
  const tenant = await resolveTenantByHost(request.headers.get('host') ?? '');
  const tenantConfig =
    tenant && tenant.kind === 'reseller' && tenant.resellerId
      ? { resellerId: tenant.resellerId, url: tenant.supabaseUrl, anonKey: tenant.anonKey.reveal() }
      : null;

  if (tenantConfig && !isLicenseExempt(request.nextUrl.pathname)) {
    const license = await checkLicenseForRequest(tenantConfig.resellerId);
    if (!license.ok) {
      return NextResponse.json({ error: license.code }, { status: 403 });
    }
  }

  const requestHeaders = new Headers(request.headers);
  requestHeaders.delete(TENANT_HEADER_SUPABASE_URL);
  requestHeaders.delete(TENANT_HEADER_ANON_KEY);

  let supabaseResponse = NextResponse.next({
    request: { headers: requestHeaders },
  });

  const supabase = createServerClient(
    tenantConfig?.url ?? process.env.NEXT_PUBLIC_SUPABASE_URL!,
    tenantConfig?.anonKey ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          supabaseResponse = NextResponse.next({
            request: { headers: requestHeaders },
          });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  const { data: { user } } = await supabase.auth.getUser();

  if (tenantConfig) {
    supabaseResponse.cookies.set(
      TENANT_COOKIE_NAME,
      encodeTenantCookie({ u: tenantConfig.url, a: tenantConfig.anonKey }),
      {
        maxAge: TENANT_COOKIE_MAX_AGE_S,
        sameSite: 'lax',
        path: '/',
        httpOnly: false,
      },
    );
  } else if (request.cookies.has(TENANT_COOKIE_NAME)) {
    supabaseResponse.cookies.delete(TENANT_COOKIE_NAME);
  }

  const withRefreshedCookies = <T extends NextResponse>(response: T): T => {
    supabaseResponse.cookies.getAll().forEach((cookie) => {
      response.cookies.set(cookie);
    });
    return response;
  }

  const mockAuthCookie =
    process.env.NODE_ENV !== 'production'
      ? request.cookies.get('woodesk-mock-auth')?.value
      : undefined;
  const hasUser = !!user || !!mockAuthCookie;

  if (hasUser && (
    request.nextUrl.pathname === '/login' ||
    request.nextUrl.pathname === '/signup' ||
    request.nextUrl.pathname === '/forgot-password'
  )) {
    const url = request.nextUrl.clone();
    const inviteToken = request.nextUrl.searchParams.get('invite');
    if (
      inviteToken &&
      (request.nextUrl.pathname === '/login' ||
        request.nextUrl.pathname === '/signup')
    ) {
      url.pathname = `/join/${encodeURIComponent(inviteToken)}`;
      url.search = '';
    } else {
      url.pathname = '/dashboard';
      url.search = '';
    }
    return withRefreshedCookies(NextResponse.redirect(url));
  }

  const isWhitelabelStack =
    process.env.NEXT_PUBLIC_APP_MODE === 'whitelabel' ||
    Boolean(process.env.RESELLER_ID);

  if (isWhitelabelStack && request.nextUrl.pathname.startsWith('/platform')) {
    const url = request.nextUrl.clone();
    url.pathname = '/reseller';
    return withRefreshedCookies(NextResponse.redirect(url));
  }

  if (!hasUser && PROTECTED_PATHS.some(path => request.nextUrl.pathname.startsWith(path))) {
    const url = request.nextUrl.clone();
    url.pathname = '/login';
    return withRefreshedCookies(NextResponse.redirect(url));
  }

  if (!hasUser && request.nextUrl.pathname.startsWith('/api/whatsapp/') &&
      !request.nextUrl.pathname.includes('/webhook')) {
    return withRefreshedCookies(
      NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    );
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
