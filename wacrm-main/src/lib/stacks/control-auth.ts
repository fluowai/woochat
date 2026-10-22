import { createHash, timingSafeEqual } from 'node:crypto';

import { resellerAdminClient } from '@/lib/resellers/admin-client';
import { verifyStackPassword } from '@/lib/stacks/password';

/**
 * Autorização dos endpoints de controlo de uma stack
 * (`/api/stacks/control`).
 *
 * A senha de controlo vem no header `x-stack-password` (ou no corpo
 * `password`). A verificação corre por dois caminhos:
 *
 *   1. contra a senha do próprio processo (`STACK_ACCESS_PASSWORD` no
 *      `.env` da stack) — é o caminho normal de uma stack a falar de si
 *      própria;
 *   2. contra o hash guardado no control plane
 *      (`stack_access_credentials`) — para quando o control plane valida
 *      uma stack remotamente.
 *
 * A comparação é sempre em tempo constante.
 */

export const STACK_PASSWORD_HEADER = 'x-stack-password';

export type StackControlDenyCode =
  | 'MISSING_PASSWORD'
  | 'INVALID_PASSWORD'
  | 'NOT_A_STACK';

export interface StackControlAuthResult {
  ok: boolean;
  code?: StackControlDenyCode;
  installationId?: string;
  /** 'env' = senha do processo; 'hash' = hash no control plane. */
  source?: 'env' | 'hash';
}

function safeEqual(a: string, b: string): boolean {
  const left = createHash('sha256').update(a).digest();
  const right = createHash('sha256').update(b).digest();
  return timingSafeEqual(left, right);
}

export function readStackPassword(
  request: Request,
  bodyPassword?: unknown,
): string {
  const fromHeader = (request.headers.get(STACK_PASSWORD_HEADER) ?? '').trim();
  if (fromHeader) return fromHeader;
  if (typeof bodyPassword === 'string') return bodyPassword.trim();
  return '';
}

export async function authorizeStackControl(
  request: Request,
  bodyPassword?: unknown,
): Promise<StackControlAuthResult> {
  const password = readStackPassword(request, bodyPassword);
  if (!password) {
    return { ok: false, code: 'MISSING_PASSWORD' };
  }

  const installationId = process.env.INSTALLATION_ID ?? null;
  const envPassword = process.env.STACK_ACCESS_PASSWORD;

  if (envPassword) {
    if (safeEqual(envPassword, password)) {
      return { ok: true, installationId: installationId ?? undefined, source: 'env' };
    }
    return { ok: false, code: 'INVALID_PASSWORD' };
  }

  // Sem senha no processo: só faz sentido se esta instância for o
  // control plane a validar uma stack à distância.
  if (!installationId) {
    return { ok: false, code: 'NOT_A_STACK' };
  }

  const { data, error } = await resellerAdminClient()
    .from('stack_access_credentials')
    .select('password_hash')
    .eq('installation_id', installationId)
    .maybeSingle();

  if (error || !data) {
    return { ok: false, code: 'INVALID_PASSWORD' };
  }

  const stored = (data as { password_hash: string }).password_hash;
  if (!verifyStackPassword(password, stored)) {
    return { ok: false, code: 'INVALID_PASSWORD' };
  }

  return { ok: true, installationId, source: 'hash' };
}
