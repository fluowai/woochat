/**
 * Woodesk Automation Engine - Single Sign-On (SSO) & Launch Bridge
 * Permite que usuários do WACRM acessem o Canvas Visual do Woodesk Engine sem login secundário.
 */

import { createHmac } from 'crypto';

export interface SSOUserPayload {
  userId: string;
  email: string;
  name?: string;
  accountId: string;
  role?: string;
}

/**
 * Assina um token HMAC-SHA256 para autenticação entre WACRM e Woodesk Engine
 */
export function signSSOToken(payload: SSOUserPayload, secret: string, expiresInSec: number = 3600): string {
  const header = { alg: 'HS256', typ: 'JWT' };
  const now = Math.floor(Date.now() / 1000);
  const claims = {
    ...payload,
    iat: now,
    exp: now + expiresInSec,
    iss: 'wacrm-woodesk-bridge',
  };

  const encodedHeader = Buffer.from(JSON.stringify(header)).toString('base64url');
  const encodedPayload = Buffer.from(JSON.stringify(claims)).toString('base64url');
  const data = `${encodedHeader}.${encodedPayload}`;

  const signature = createHmac('sha256', secret).update(data).digest('base64url');
  return `${data}.${signature}`;
}

/**
 * Valida e decodifica um token SSO
 */
export function verifySSOToken(token: string, secret: string): (SSOUserPayload & { exp: number }) | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;

    const [encodedHeader, encodedPayload, signature] = parts;
    const data = `${encodedHeader}.${encodedPayload}`;
    const expectedSignature = createHmac('sha256', secret).update(data).digest('base64url');

    if (signature !== expectedSignature) return null;

    const claims = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8'));
    const now = Math.floor(Date.now() / 1000);

    if (claims.exp && claims.exp < now) {
      return null;
    }

    return claims;
  } catch {
    return null;
  }
}

/**
 * Gera a URL completa para abrir o Visual Flow Builder diretamente no navegador
 */
export function getEngineLaunchUrl(options: {
  engineUrl: string;
  user: SSOUserPayload;
  ssoSecret?: string | null;
  flowId?: string | null;
}): string {
  const baseUrl = options.engineUrl.replace(/\/+$/, '');
  const secret = options.ssoSecret || process.env.BETTER_AUTH_SECRET || 'woodesk-default-sso-secret';

  const token = signSSOToken(options.user, secret);
  const targetPath = options.flowId ? `/flows/${encodeURIComponent(options.flowId)}` : '/flows';

  const params = new URLSearchParams({
    token,
    redirect: targetPath,
  });

  return `${baseUrl}/api/auth/sso?${params.toString()}`;
}
