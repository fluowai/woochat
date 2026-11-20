import { describe, it, expect } from 'vitest';
import {
  encryptIntegrationCredentials,
  decryptIntegrationCredentials,
  maskCredential,
  sanitizeCredentials,
} from './crypto';

describe('Tenant Integrations Cryptographic Engine', () => {
  const accountIdA = 'a0000000-0000-0000-0000-000000000001';
  const accountIdB = 'b0000000-0000-0000-0000-000000000002';

  it('encrypts and decrypts credentials successfully for the correct tenant', () => {
    const creds = { apiKey: 'sk-proj-super-secret-key-12345', model: 'gpt-4o' };
    const encrypted = encryptIntegrationCredentials(creds, accountIdA);

    expect(encrypted).toMatch(/^v1\.[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+$/);

    const decrypted = decryptIntegrationCredentials(encrypted, accountIdA);
    expect(decrypted).toEqual(creds);
  });

  it('fails decryption when attempted with a different account_id (cross-tenant tampering)', () => {
    const creds = { apiKey: 'sk-proj-tenant-a-secret' };
    const encrypted = encryptIntegrationCredentials(creds, accountIdA);

    expect(() => decryptIntegrationCredentials(encrypted, accountIdB)).toThrow(
      /Decryption failed: invalid key, wrong account_id or corrupted payload/
    );
  });

  it('fails decryption if ciphertext payload is tampered with', () => {
    const creds = { apiKey: 'secret' };
    const encrypted = encryptIntegrationCredentials(creds, accountIdA);
    const parts = encrypted.split('.');
    // Flip the first character deterministically to guarantee tampering
    const firstChar = parts[2][0];
    parts[2] = (firstChar === 'a' ? 'b' : 'a') + parts[2].slice(1);
    const tampered = parts.join('.');

    expect(() => decryptIntegrationCredentials(tampered, accountIdA)).toThrow();
  });

  it('correctly masks sensitive credentials and preserves public configuration', () => {
    expect(maskCredential('12345')).toBe('****');
    expect(maskCredential('sk-proj-abcdef12345678')).toBe('sk-p…5678');

    const sanitized = sanitizeCredentials({
      apiKey: 'sk-proj-abcdef12345678',
      host: 'smtp.gmail.com',
      port: 587,
      password: 'my-app-password-1234',
    });

    expect(sanitized.host).toBe('smtp.gmail.com');
    expect(sanitized.port).toBe(587);
    expect(sanitized.apiKey).toBe('sk-p…5678');
    expect(sanitized.password).toBe('my-a…1234');
  });
});
