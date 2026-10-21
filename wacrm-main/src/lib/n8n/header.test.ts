import { describe, expect, it } from 'vitest';

import {
  isValidHeaderName,
  isValidHeaderValue,
  MAX_HEADER_NAME_LEN,
  MAX_HEADER_VALUE_LEN,
} from './header';

describe('isValidHeaderName', () => {
  it('accepts the usual authentication header names', () => {
    expect(isValidHeaderName('X-Webhook-Token')).toBe(true);
    expect(isValidHeaderName('Authorization')).toBe(true);
    expect(isValidHeaderName('x_token')).toBe(true);
  });

  it('rejects an empty name', () => {
    expect(isValidHeaderName('')).toBe(false);
  });

  it('rejects a name with a space or a colon', () => {
    // A colon would let the customer forge a second header line.
    expect(isValidHeaderName('X Token')).toBe(false);
    expect(isValidHeaderName('X-Token: secret')).toBe(false);
  });

  it('rejects control characters', () => {
    expect(isValidHeaderName('X-Token\r\nHost: evil')).toBe(false);
    expect(isValidHeaderName('X-Token\n')).toBe(false);
  });

  it('rejects a name that is too long', () => {
    expect(isValidHeaderName('a'.repeat(MAX_HEADER_NAME_LEN))).toBe(true);
    expect(isValidHeaderName('a'.repeat(MAX_HEADER_NAME_LEN + 1))).toBe(false);
  });
});

describe('isValidHeaderValue', () => {
  it('accepts an opaque secret', () => {
    expect(isValidHeaderValue('abc123')).toBe(true);
    expect(isValidHeaderValue('')).toBe(true);
  });

  it('rejects a value with a line break', () => {
    // A CR/LF would end the header early and let the caller inject
    // headers of their own.
    expect(isValidHeaderValue('abc\r\nX-Evil: 1')).toBe(false);
    expect(isValidHeaderValue('abc\n')).toBe(false);
    expect(isValidHeaderValue('abc\r')).toBe(false);
  });

  it('rejects a value that is too long', () => {
    expect(isValidHeaderValue('a'.repeat(MAX_HEADER_VALUE_LEN))).toBe(true);
    expect(isValidHeaderValue('a'.repeat(MAX_HEADER_VALUE_LEN + 1))).toBe(
      false
    );
  });
});
