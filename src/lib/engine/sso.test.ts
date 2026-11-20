import { describe, expect, it } from 'vitest';
import { getEngineLaunchUrl, signSSOToken, verifySSOToken } from './sso';

describe('Woodesk Engine SSO Bridge', () => {
  const secret = 'super-secret-test-key-32-chars-long';
  const user = {
    userId: 'usr_123',
    email: 'admin@wootech.com.br',
    name: 'Admin Wootech',
    accountId: 'acc_456',
    role: 'admin',
  };

  it('signs and verifies an SSO token correctly', () => {
    const token = signSSOToken(user, secret, 3600);
    expect(typeof token).toBe('string');
    expect(token.split('.').length).toBe(3);

    const verified = verifySSOToken(token, secret);
    expect(verified).not.toBeNull();
    expect(verified?.userId).toBe('usr_123');
    expect(verified?.email).toBe('admin@wootech.com.br');
    expect(verified?.accountId).toBe('acc_456');
    expect(verified?.role).toBe('admin');
  });

  it('rejects a token signed with a different secret', () => {
    const token = signSSOToken(user, secret, 3600);
    const verified = verifySSOToken(token, 'wrong-secret-key-1234567890123');
    expect(verified).toBeNull();
  });

  it('rejects an expired token', () => {
    // Expires 10 seconds ago
    const token = signSSOToken(user, secret, -10);
    const verified = verifySSOToken(token, secret);
    expect(verified).toBeNull();
  });

  it('generates a valid launch url with redirect query', () => {
    const url = getEngineLaunchUrl({
      engineUrl: 'http://localhost:3123/',
      user,
      ssoSecret: secret,
      flowId: 'flow_xyz789',
    });

    expect(url.startsWith('http://localhost:3123/api/auth/sso?')).toBe(true);
    const parsed = new URL(url);
    expect(parsed.searchParams.get('redirect')).toBe('/flows/flow_xyz789');
    expect(parsed.searchParams.get('token')).toBeTruthy();
  });
});
