import { describe, expect, it } from 'vitest';

import {
  MIN_STACK_PASSWORD_LENGTH,
  generateStackPassword,
  hashStackPassword,
  isValidStackPasswordFormat,
  verifyStackPassword,
} from './password';

describe('generateStackPassword', () => {
  it('returns a fresh password every time', () => {
    const first = generateStackPassword();
    const second = generateStackPassword();
    expect(first).not.toBe(second);
  });

  it('produces a password that passes the format check', () => {
    const password = generateStackPassword();
    expect(password.length).toBeGreaterThanOrEqual(MIN_STACK_PASSWORD_LENGTH);
    expect(isValidStackPasswordFormat(password)).toBe(true);
  });

  it('refuses a byte length that would be guessable', () => {
    expect(() => generateStackPassword(8)).toThrow(/at least 16/);
  });
});

describe('isValidStackPasswordFormat', () => {
  it('rejects short passwords', () => {
    expect(isValidStackPasswordFormat('Abcdef12')).toBe(false);
  });

  it('rejects a long password with a single character class', () => {
    expect(isValidStackPasswordFormat('a'.repeat(40))).toBe(false);
  });

  it('accepts a mixed password', () => {
    expect(isValidStackPasswordFormat('Woodesk-Stack-2026!')).toBe(true);
  });
});

describe('hashStackPassword', () => {
  it('never stores the password in clear', () => {
    const password = 'Woodesk-Stack-2026!';
    const stored = hashStackPassword(password);
    expect(stored).not.toContain(password);
    expect(stored.startsWith('scrypt$')).toBe(true);
  });

  it('salts each hash so two identical passwords differ', () => {
    const password = 'Woodesk-Stack-2026!';
    expect(hashStackPassword(password)).not.toBe(hashStackPassword(password));
  });

  it('refuses to hash a password below the minimum', () => {
    expect(() => hashStackPassword('short')).toThrow(/at least/);
  });
});

describe('verifyStackPassword', () => {
  it('accepts the correct password', () => {
    const password = 'Woodesk-Stack-2026!';
    expect(verifyStackPassword(password, hashStackPassword(password))).toBe(true);
  });

  it('rejects a wrong password', () => {
    const stored = hashStackPassword('Woodesk-Stack-2026!');
    expect(verifyStackPassword('Woodesk-Stack-2026?', stored)).toBe(false);
  });

  it('rejects a malformed stored hash instead of throwing', () => {
    expect(verifyStackPassword('whatever', 'not-a-hash')).toBe(false);
    expect(verifyStackPassword('whatever', 'scrypt$only$parts')).toBe(false);
    expect(verifyStackPassword('whatever', '')).toBe(false);
  });
});
