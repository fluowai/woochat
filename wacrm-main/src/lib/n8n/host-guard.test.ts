import { describe, expect, it, afterEach } from 'vitest';

import {
  allowedPrivateHosts,
  allowsAllPrivateHosts,
  checkN8nUrl,
  isMetadataAddress,
} from './host-guard';

const ALLOWLIST_ENV = 'N8N_ALLOWED_PRIVATE_HOSTS';
const ALLOW_ALL_ENV = 'N8N_ALLOW_PRIVATE_HOSTS';

/**
 * Run `fn` with the given env vars set, restoring them afterwards.
 *
 * The callback is awaited: `checkN8nUrl` is async, and a non-awaited
 * promise would restore the env BEFORE the assertion ran — the test
 * would pass whatever the code did, and a failure would surface as an
 * unhandled rejection instead of a failed test.
 */
async function withEnv(
  values: Record<string, string | undefined>,
  fn: () => void | Promise<void>
) {
  const previous: Record<string, string | undefined> = {};
  for (const [key, value] of Object.entries(values)) {
    previous[key] = process.env[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  try {
    await fn();
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

afterEach(() => {
  delete process.env[ALLOWLIST_ENV];
  delete process.env[ALLOW_ALL_ENV];
});

describe('allowedPrivateHosts', () => {
  it('reads the operator allow-list and normalizes it', async () => {
    await withEnv({ [ALLOWLIST_ENV]: 'N8N.Local, 10.0.0.5 ' }, () => {
      expect([...allowedPrivateHosts()]).toEqual(['n8n.local', '10.0.0.5']);
    });
  });

  it('is empty when the env var is unset', async () => {
    await withEnv({ [ALLOWLIST_ENV]: undefined }, () => {
      expect(allowedPrivateHosts().size).toBe(0);
    });
  });
});

describe('allowsAllPrivateHosts', () => {
  it('is off by default', () => {
    expect(allowsAllPrivateHosts()).toBe(false);
  });

  it('accepts true / 1 / yes', async () => {
    for (const value of ['true', '1', 'yes', 'TRUE']) {
      await withEnv({ [ALLOW_ALL_ENV]: value }, () => {
        expect(allowsAllPrivateHosts()).toBe(true);
      });
    }
  });

  it('treats anything else as off', async () => {
    await withEnv({ [ALLOW_ALL_ENV]: 'maybe' }, () => {
      expect(allowsAllPrivateHosts()).toBe(false);
    });
  });
});

describe('isMetadataAddress', () => {
  it('recognises the cloud metadata addresses', () => {
    expect(isMetadataAddress('169.254.169.254')).toBe(true);
    expect(isMetadataAddress('169.254.169.253')).toBe(true);
    expect(isMetadataAddress('fd00:ec2::254')).toBe(true);
  });

  it('does not flag ordinary private addresses', () => {
    expect(isMetadataAddress('10.0.0.5')).toBe(false);
    expect(isMetadataAddress('192.168.1.10')).toBe(false);
    expect(isMetadataAddress('127.0.0.1')).toBe(false);
  });
});

describe('checkN8nUrl', () => {
  it('rejects a URL that is not http(s)', async () => {
    await expect(checkN8nUrl('ftp://n8n.example.com')).resolves.toEqual({
      allowed: false,
      reason: 'invalid_url',
    });
    await expect(checkN8nUrl('not a url')).resolves.toEqual({
      allowed: false,
      reason: 'invalid_url',
    });
  });

  it('blocks the metadata address even in blanket mode', async () => {
    await withEnv({ [ALLOW_ALL_ENV]: 'true' }, async () => {
      await expect(checkN8nUrl('http://169.254.169.254')).resolves.toEqual({
        allowed: false,
        reason: 'blocked_host',
      });
    });
  });

  it('allows a host the operator named explicitly', async () => {
    await withEnv({ [ALLOWLIST_ENV]: '10.0.0.5' }, async () => {
      await expect(checkN8nUrl('http://10.0.0.5:5678')).resolves.toEqual({
        allowed: true,
      });
    });
  });

  it('allows a private host in blanket mode', async () => {
    await withEnv({ [ALLOW_ALL_ENV]: 'true' }, async () => {
      await expect(checkN8nUrl('http://10.0.0.5:5678')).resolves.toEqual({
        allowed: true,
      });
    });
  });

  it('blocks a private host by default', async () => {
    await expect(checkN8nUrl('http://127.0.0.1:5678')).resolves.toEqual({
      allowed: false,
      reason: 'blocked_host',
    });
    await expect(checkN8nUrl('http://192.168.1.10:5678')).resolves.toEqual({
      allowed: false,
      reason: 'blocked_host',
    });
  });
});
