import { beforeEach, describe, expect, it, vi } from 'vitest';

import { encryptSecret, Secret } from '@/lib/crypto/secrets';
import {
  getDataSource,
  getMaskedDataSource,
  setDataSourceStatus,
  upsertDataSource,
  type DataSourceInput,
} from './data-source';

const db = vi.hoisted(() => {
  const state: {
    row: Record<string, unknown> | null;
    failUpdate: boolean;
  } = { row: null, failUpdate: false };
  const audits: Array<Record<string, unknown>> = [];

  const now = () => new Date().toISOString();

  const from = (table: string): unknown => {
    if (table === 'audit_log') {
      return {
        insert: (payload: Record<string, unknown>) => {
          audits.push(payload);
          return Promise.resolve({ error: null });
        },
      };
    }

    let mode: 'read' | 'update' = 'read';
    let pending: Record<string, unknown> | null = null;

    const commit = () => {
      if (state.failUpdate) {
        return Promise.resolve({ error: { message: 'update failed' } });
      }
      if (mode === 'update' && pending) {
        state.row = { ...(state.row ?? {}), ...pending, updated_at: now() };
      }
      return Promise.resolve({ error: null });
    };

    const builder: Record<string, unknown> = {
      select: () => builder,
      order: () => builder,
      limit: () => builder,
      eq: () => (mode === 'update' ? commit() : builder),
      maybeSingle: async () => ({
        data: state.row ? { ...state.row } : null,
        error: null,
      }),
      upsert: (payload: Record<string, unknown>) => {
        state.row = { ...payload, updated_at: now(), created_at: now() };
        return Promise.resolve({ error: null });
      },
      update: (payload: Record<string, unknown>) => {
        mode = 'update';
        pending = payload;
        return builder;
      },
    };

    return builder;
  };

  return { state, audits, from };
});

vi.mock('./admin-client', () => ({
  resellerAdminClient: () => ({ from: db.from }),
}));

process.env.CREDENTIALS_MASTER_KEY = Buffer.from(
  new Uint8Array(32).fill(7),
).toString('base64');

const RESELLER = 'res-1111111-2222-3333-4444-555555555555';
const USER = 'usr-1111111-2222-3333-4444-555555555555';

const minioInput: NonNullable<DataSourceInput['minio']> = {
  endpoint: 'http://93.184.216.34:9000',
  region: 'us-east-1',
  bucket: 'media',
  accessKeyId: 'minio-access-key',
  secretAccessKey: 'minio-secret-key',
};

function baseInput(overrides: Partial<DataSourceInput> = {}): DataSourceInput {
  return {
    supabaseUrl: 'https://93.184.216.34',
    supabaseAnonKey: 'anon-key-value',
    supabaseServiceRoleKey: 'service-role-value',
    storageProvider: 'minio',
    minio: { ...minioInput },
    ...overrides,
  };
}

beforeEach(() => {
  db.state.row = null;
  db.audits.length = 0;
});

describe('upsertDataSource / getDataSource', () => {
  it('roundtrips stored ciphertext back to the original plaintext', async () => {
    const saved = await upsertDataSource(RESELLER, baseInput(), USER);

    expect(saved.resellerId).toBe(RESELLER);
    expect(saved.supabaseUrl).toBe('https://93.184.216.34');
    expect(saved.supabaseAnonKey).toBeInstanceOf(Secret);
    expect(saved.supabaseAnonKey.reveal()).toBe('anon-key-value');
    expect(saved.supabaseServiceRoleKey.reveal()).toBe('service-role-value');
    expect(saved.storageProvider).toBe('minio');
    expect(saved.minio?.endpoint).toBe('http://93.184.216.34:9000');
    expect(saved.minio?.bucket).toBe('media');
    expect(saved.minio?.accessKeyId.reveal()).toBe('minio-access-key');
    expect(saved.minio?.secretAccessKey.reveal()).toBe('minio-secret-key');
    expect(saved.status).toBe('untested');

    const loaded = await getDataSource(RESELLER);
    expect(loaded?.supabaseAnonKey.reveal()).toBe('anon-key-value');
    expect(loaded?.supabaseServiceRoleKey.reveal()).toBe('service-role-value');
    expect(loaded?.minio?.secretAccessKey.reveal()).toBe('minio-secret-key');
  });

  it('persists ciphertext and a wrapped DEK, never plaintext', async () => {
    await upsertDataSource(RESELLER, baseInput(), USER);

    const row = db.state.row!;
    expect(String(row.supabase_anon_key_enc)).toMatch(/^v1\./);
    expect(String(row.dek_wrapped)).toMatch(/^v1\./);
    expect(String(row.supabase_anon_key_enc)).not.toContain('anon-key-value');
    expect(String(row.supabase_service_role_key_enc)).not.toContain(
      'service-role-value',
    );
    expect(String(row.minio_secret_key_enc)).not.toContain('minio-secret-key');
    expect(row.updated_by).toBe(USER);
    expect(row.status).toBe('untested');

    expect(
      db.audits.some(
        (audit) => audit.action === 'reseller.data_source.upsert',
      ),
    ).toBe(true);
  });

  it('accepts the supabase provider without any minio fields', async () => {
    const saved = await upsertDataSource(
      RESELLER,
      baseInput({ storageProvider: 'supabase', minio: null }),
      USER,
    );

    expect(saved.storageProvider).toBe('supabase');
    expect(saved.minio).toBeNull();
    expect(db.state.row?.minio_endpoint).toBeNull();
    expect(db.state.row?.minio_access_key_enc).toBeNull();
  });

  it('requires minio credentials when the provider is minio', async () => {
    await expect(
      upsertDataSource(
        RESELLER,
        baseInput({ minio: null }),
        USER,
      ),
    ).rejects.toMatchObject({ code: 'VALIDATION', status: 400 });

    await expect(
      upsertDataSource(
        RESELLER,
        baseInput({ minio: { ...minioInput, bucket: '   ' } }),
        USER,
      ),
    ).rejects.toMatchObject({ code: 'VALIDATION' });

    expect(db.state.row).toBeNull();
  });

  it('blocks private and disallowed targets with SSRF_BLOCKED', async () => {
    await expect(
      upsertDataSource(
        RESELLER,
        baseInput({ supabaseUrl: 'https://169.254.169.254' }),
        USER,
      ),
    ).rejects.toMatchObject({ code: 'SSRF_BLOCKED', status: 422 });

    await expect(
      upsertDataSource(
        RESELLER,
        baseInput({ supabaseUrl: 'ftp://93.184.216.34' }),
        USER,
      ),
    ).rejects.toMatchObject({ code: 'SSRF_BLOCKED' });

    await expect(
      upsertDataSource(
        RESELLER,
        baseInput({
          minio: { ...minioInput, endpoint: 'http://127.0.0.1:9000' },
        }),
        USER,
      ),
    ).rejects.toMatchObject({ code: 'SSRF_BLOCKED', status: 422 });

    expect(db.state.row).toBeNull();
  });

  it('throws when the master key env var is missing', async () => {
    const savedKey = process.env.CREDENTIALS_MASTER_KEY;
    delete process.env.CREDENTIALS_MASTER_KEY;
    try {
      await expect(
        upsertDataSource(RESELLER, baseInput(), USER),
      ).rejects.toThrow(/CREDENTIALS_MASTER_KEY is not set/);
    } finally {
      process.env.CREDENTIALS_MASTER_KEY = savedKey;
    }
  });

  it('returns null when the reseller has no data source', async () => {
    expect(await getDataSource(RESELLER)).toBeNull();
    expect(await getMaskedDataSource(RESELLER)).toBeNull();
  });
});

describe('AAD binding', () => {
  it('fails to decrypt when the stored AAD does not match', async () => {
    await upsertDataSource(RESELLER, baseInput(), USER);

    const row = db.state.row!;
    row.supabase_anon_key_enc = await encryptSecret(
      'swapped-ciphertext',
      'reseller_data_sources:another-reseller:supabase_anon_key_enc',
    );

    await expect(getDataSource(RESELLER)).rejects.toMatchObject({
      code: 'DECRYPT_FAILED',
    });
  });

  it('fails to unwrap the DEK when its AAD does not match', async () => {
    await upsertDataSource(RESELLER, baseInput(), USER);

    const row = db.state.row!;
    row.dek_wrapped = await encryptSecret(
      'not-a-dek',
      'reseller_data_sources:another-reseller:dek',
    );

    await expect(getDataSource(RESELLER)).rejects.toMatchObject({
      code: 'DECRYPT_FAILED',
    });
  });
});

describe('getMaskedDataSource', () => {
  it('returns the URL with masked secrets only', async () => {
    await upsertDataSource(RESELLER, baseInput(), USER);

    const masked = await getMaskedDataSource(RESELLER);
    expect(masked).not.toBeNull();
    expect(masked!.supabaseUrl).toBe('https://93.184.216.34');
    expect(masked!.storageProvider).toBe('minio');
    expect(masked!.minio!.bucket).toBe('media');

    const serialized = JSON.stringify(masked);
    expect(serialized).not.toContain('anon-key-value');
    expect(serialized).not.toContain('service-role-value');
    expect(serialized).not.toContain('minio-secret-key');
    expect(serialized).not.toContain('minio-access-key');
    expect(masked!.supabaseAnonKey).toContain('…');
    expect(masked!.supabaseServiceRoleKey).toContain('…');
    expect(masked!.minio!.accessKeyId).toContain('…');
    expect(masked!.minio!.secretAccessKey).toContain('…');
  });
});

describe('setDataSourceStatus', () => {
  it('writes status, result and timestamp and records an audit entry', async () => {
    await upsertDataSource(RESELLER, baseInput(), USER);

    await setDataSourceStatus(
      RESELLER,
      'ok',
      { supabase: 'ok', minio: 'skipped' },
      USER,
    );

    expect(db.state.row?.status).toBe('ok');
    expect(db.state.row?.last_tested_at).toEqual(expect.any(String));
    expect(db.state.row?.last_test_result).toEqual({
      supabase: 'ok',
      minio: 'skipped',
    });
    expect(db.state.row?.updated_by).toBe(USER);
    expect(
      db.audits.some((audit) => audit.action === 'reseller.data_source.test'),
    ).toBe(true);
  });

  it('rejects when the update fails', async () => {
    await upsertDataSource(RESELLER, baseInput(), USER);

    db.state.failUpdate = true;
    try {
      await expect(
        setDataSourceStatus(RESELLER, 'error', { supabase: 'error' }, USER),
      ).rejects.toMatchObject({
        name: 'DataSourceError',
        code: 'STORE_FAILED',
        status: 500,
      });
    } finally {
      db.state.failUpdate = false;
    }
  });
});
