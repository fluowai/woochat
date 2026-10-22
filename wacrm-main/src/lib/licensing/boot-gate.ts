import { getLicenseGateState, type LicenseGateState } from './license-gate';
import { normalizeDomain } from './stack-license';
import { isValidStackPasswordFormat } from '@/lib/stacks/password';

/**
 * Controlo de arranque de uma stack (instância self-hosted).
 *
 * Uma stack gerada para um super admin é uma instalação *gerida*: tem de
 * subir com uma licença válida (assinada pelo control plane) e com a
 * senha de controlo da própria stack. Se qualquer um dos dois faltar,
 * o container não deve arrancar — de nada serve uma instância que serve
 * tráfego sem estar licenciada.
 *
 * A instância da plataforma (o control plane em si) não tem
 * `INSTALLATION_ID` e por isso não é sujeita a este gate: é ela que emite
 * as licenças.
 */

export type BootControlReason =
  | 'missing_license_key'
  | 'missing_public_key'
  | 'invalid_license'
  | 'domain_mismatch'
  | 'missing_stack_password'
  | 'invalid_stack_password';

export interface BootControlResult {
  /** false = o container não deve arrancar. */
  ok: boolean;
  /** true = é uma stack gerida (tem INSTALLATION_ID). */
  managed: boolean;
  reason?: BootControlReason;
  /** Detalhe da licença (quando a stack é gerida). */
  license?: LicenseGateState;
}

export class BootControlError extends Error {
  readonly reason: BootControlReason;
  readonly license?: LicenseGateState;

  constructor(reason: BootControlReason, license?: LicenseGateState) {
    super(`boot control failed: ${reason}`);
    this.name = 'BootControlError';
    this.reason = reason;
    this.license = license;
  }
}

export interface BootControlEnv {
  installationId?: string | undefined;
  licenseKey?: string | undefined;
  licensePublicKey?: string | undefined;
  stackPassword?: string | undefined;
  siteUrl?: string | undefined;
}

interface ResolvedBootControlEnv {
  installationId: string | undefined;
  licenseKey: string | undefined;
  licensePublicKey: string | undefined;
  stackPassword: string | undefined;
  siteUrl: string | undefined;
}

export interface BootControlOptions {
  env?: BootControlEnv;
  now?: Date;
}

function readEnv(overrides?: BootControlEnv): ResolvedBootControlEnv {
  return {
    installationId: overrides?.installationId ?? process.env.INSTALLATION_ID,
    licenseKey: overrides?.licenseKey ?? process.env.LICENSE_KEY,
    licensePublicKey: overrides?.licensePublicKey ?? process.env.LICENSE_PUBLIC_KEY,
    stackPassword: overrides?.stackPassword ?? process.env.STACK_ACCESS_PASSWORD,
    siteUrl: overrides?.siteUrl ?? process.env.NEXT_PUBLIC_SITE_URL ?? process.env.SITE_URL,
  };
}

/**
 * Avalia o gate sem rebentar o processo — é isto que o `/api/health`
 * usa para responder 503 (container unhealthy) em vez de 200.
 */
export async function evaluateBootControl(
  options: BootControlOptions = {},
): Promise<BootControlResult> {
  const env = readEnv(options.env);

  // Instância da plataforma (ou dev local): não é uma stack gerida.
  if (!env.installationId) {
    return { ok: true, managed: false };
  }

  if (!env.licenseKey) {
    return { ok: false, managed: true, reason: 'missing_license_key' };
  }
  if (!env.licensePublicKey) {
    return { ok: false, managed: true, reason: 'missing_public_key' };
  }

  const license = await getLicenseGateState({
    ...(options.now ? { now: options.now } : {}),
    env: {
      licenseKey: env.licenseKey,
      publicKeyB64: env.licensePublicKey,
      installationId: env.installationId,
    },
  });
  if (license.status === 'unconfigured' || license.status === 'invalid') {
    const reason: BootControlReason =
      license.reason === 'missing_public_key'
        ? 'missing_public_key'
        : license.reason === 'missing_license_key'
          ? 'missing_license_key'
          : 'invalid_license';
    return { ok: false, managed: true, reason, license };
  }

  // Trava de Domínio Estrito: Se a licença emitida amarra um domínio, o site tem de bater
  if (license.claims?.domain) {
    const currentHost = env.siteUrl ? normalizeDomain(env.siteUrl) : null;
    if (!currentHost || currentHost !== license.claims.domain) {
      return { ok: false, managed: true, reason: 'domain_mismatch', license };
    }
  }

  if (!env.stackPassword) {
    return { ok: false, managed: true, reason: 'missing_stack_password', license };
  }
  if (!isValidStackPasswordFormat(env.stackPassword)) {
    return { ok: false, managed: true, reason: 'invalid_stack_password', license };
  }

  return { ok: true, managed: true, license };
}

/**
 * Igual a `evaluateBootControl`, mas rebenta se o gate falhar. É o que o
 * `instrumentation.ts` chama no arranque: sem licença válida, o processo
 * morre e o orquestrador volta a tentar — a stack nunca fica a servir.
 */
export async function assertBootControl(
  options: BootControlOptions = {},
): Promise<BootControlResult> {
  const result = await evaluateBootControl(options);
  if (!result.ok) {
    throw new BootControlError(result.reason ?? 'invalid_license', result.license);
  }
  return result;
}
