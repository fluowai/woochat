import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

/**
 * Password de controlo de uma stack (instância self-hosted de um super
 * admin).
 *
 * A senha é gerada uma única vez no momento em que a stack é criada e
 * viaja no `.env` da própria stack — o control plane só guarda o hash
 * (scrypt), nunca o valor. A app exige-a no arranque (ver
 * `src/lib/licensing/boot-gate.ts`) e nos endpoints de controlo da stack
 * (`/api/stacks/control`).
 *
 * O formato guardado é `scrypt$<salt-base64>$<hash-base64>`: o prefixo
 * identifica o algoritmo, para que a rotação do custo do scrypt não
 * invalide senhas já gravadas.
 */

export const MIN_STACK_PASSWORD_LENGTH = 16;
export const DEFAULT_STACK_PASSWORD_BYTES = 24;

const SCRYPT_KEY_LENGTH = 64;
const SCRYPT_SALT_BYTES = 16;
const SCRYPT_PREFIX = 'scrypt';

function base64Url(bytes: Buffer): string {
  return bytes.toString('base64url');
}

/**
 * Gera uma senha de stack: 24 bytes aleatórios em base64url (~32 chars).
 * Devolve 43 caracteres com 24 bytes por omissão — entropy suficiente
 * para não ser adivinhável e curta o suficiente para colar num `.env`.
 */
export function generateStackPassword(
  bytes: number = DEFAULT_STACK_PASSWORD_BYTES
): string {
  if (!Number.isInteger(bytes) || bytes < 16) {
    throw new Error('stack password must use at least 16 random bytes');
  }
  const alphabet =
    'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_';
  const required = ['a', 'A', '0'];
  const values = [
    ...required,
    ...base64Url(randomBytes(bytes)).slice(0, bytes - required.length),
  ];
  for (let index = values.length - 1; index > 0; index -= 1) {
    const swap = randomBytes(1)[0] % (index + 1);
    [values[index], values[swap]] = [values[swap], values[index]];
  }
  return values.join('').replace(/[^A-Za-z0-9_-]/g, alphabet[0]);
}

/**
 * Formato mínimo aceite como senha de stack. A validação real é a do
 * hash; isto é só o "porte" do valor, para rejeitar senhas óbvias
 * (ex.: "1234567890123456") antes de as gravar.
 */
export function isValidStackPasswordFormat(password: string): boolean {
  if (typeof password !== 'string') return false;
  if (password.length < MIN_STACK_PASSWORD_LENGTH) return false;
  if (password.length > 256) return false;
  // Uma senha com menos de 3 classes de caracteres distintos é trivial.
  const classes = [
    /[a-z]/.test(password),
    /[A-Z]/.test(password),
    /[0-9]/.test(password),
    /[^A-Za-z0-9]/.test(password),
  ].filter(Boolean).length;
  return classes >= 3;
}

export function hashStackPassword(password: string): string {
  if (!isValidStackPasswordFormat(password)) {
    throw new Error(
      `stack password must be at least ${MIN_STACK_PASSWORD_LENGTH} characters and mix character classes`
    );
  }
  const salt = randomBytes(SCRYPT_SALT_BYTES);
  const derived = scryptSync(password, salt, SCRYPT_KEY_LENGTH);
  return `${SCRYPT_PREFIX}$${base64Url(salt)}$${base64Url(derived)}`;
}

/**
 * Verifica a senha contra o hash guardado. Comparação em tempo
 * constante; um hash malformado é simply "não corresponde" (e não uma
 * excepção) — o chamador não deve poder distinguir os dois casos.
 */
export function verifyStackPassword(password: string, stored: string): boolean {
  if (typeof password !== 'string' || typeof stored !== 'string') return false;
  const parts = stored.split('$');
  if (parts.length !== 3 || parts[0] !== SCRYPT_PREFIX) return false;

  const salt = Buffer.from(parts[1], 'base64url');
  const expected = Buffer.from(parts[2], 'base64url');
  if (salt.length === 0 || expected.length === 0) return false;

  let derived: Buffer;
  try {
    derived = scryptSync(password, salt, expected.length);
  } catch {
    return false;
  }
  if (derived.length !== expected.length) return false;
  return timingSafeEqual(derived, expected);
}
