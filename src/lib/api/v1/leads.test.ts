import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';

const mockFindOrCreateContact = vi.fn();
const mockResolveAuditUserId = vi.fn();
const mockSetContactTags = vi.fn();

vi.mock('./contacts', () => ({
  findOrCreateContact: (...args: unknown[]) => mockFindOrCreateContact(...args),
  resolveAuditUserId: (...args: unknown[]) => mockResolveAuditUserId(...args),
  setContactTags: (...args: unknown[]) => mockSetContactTags(...args),
  ContactError: class ContactError extends Error {
    readonly status: number;
    constructor(message: string, status: number) {
      super(message);
      this.name = 'ContactError';
      this.status = status;
    }
  },
}));

import { ingestFunnelLead } from './leads';

describe('ingestFunnelLead', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockResolveAuditUserId.mockResolvedValue('user-audit-123');
    mockFindOrCreateContact.mockResolvedValue({ id: 'contact-456', created: true });
    mockSetContactTags.mockResolvedValue(undefined);
  });

  it('rejects missing phone with 400', async () => {
    const noopDb = {} as SupabaseClient;
    await expect(
      ingestFunnelLead(noopDb, 'acc-1', { phone: '' })
    ).rejects.toMatchObject({ status: 400 });
  });

  it('rejects invalid non-E.164 phone with 400', async () => {
    const noopDb = {} as SupabaseClient;
    await expect(
      ingestFunnelLead(noopDb, 'acc-1', { phone: 'invalid-phone' })
    ).rejects.toMatchObject({ status: 400 });
  });

  it('successfully ingests lead with default pipeline and stage', async () => {
    const mockDb = {
      from: vi.fn((table: string) => {
        if (table === 'pipelines') {
          return {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            order: vi.fn().mockReturnThis(),
            limit: vi.fn().mockReturnThis(),
            maybeSingle: vi.fn().mockResolvedValue({
              data: { id: 'pipe-default-1' },
              error: null,
            }),
          };
        }
        if (table === 'pipeline_stages') {
          return {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            order: vi.fn().mockReturnThis(),
            limit: vi.fn().mockReturnThis(),
            maybeSingle: vi.fn().mockResolvedValue({
              data: { id: 'stage-initial-1' },
              error: null,
            }),
          };
        }
        if (table === 'deals') {
          return {
            insert: vi.fn().mockReturnValue({
              select: vi.fn().mockReturnValue({
                single: vi.fn().mockResolvedValue({
                  data: {
                    id: 'deal-789',
                    title: 'Lead: Carlos Silva',
                    pipeline_id: 'pipe-default-1',
                    stage_id: 'stage-initial-1',
                    value: 250000,
                    currency: 'BRL',
                    status: 'open',
                    origin: 'Funil Typebot / Bot',
                    created_at: '2026-10-22T10:00:00Z',
                  },
                  error: null,
                }),
              }),
            }),
          };
        }
        throw new Error(`Unexpected table: ${table}`);
      }),
    } as unknown as SupabaseClient;

    const result = await ingestFunnelLead(mockDb, 'acc-1', {
      phone: '+5511988887777',
      name: 'Carlos Silva',
      email: 'carlos@example.com',
      value: 250000,
      tags: ['Typebot', 'Imóvel'],
      notes: 'Interesse em 3 quartos',
    });

    expect(mockFindOrCreateContact).toHaveBeenCalledWith(
      mockDb,
      'acc-1',
      'user-audit-123',
      expect.objectContaining({
        phone: '+5511988887777',
        name: 'Carlos Silva',
        email: 'carlos@example.com',
      })
    );
    expect(mockSetContactTags).toHaveBeenCalledWith(
      mockDb,
      'acc-1',
      'user-audit-123',
      'contact-456',
      ['Typebot', 'Imóvel']
    );
    expect(result.deal.id).toBe('deal-789');
    expect(result.deal.value).toBe(250000);
    expect(result.contact.id).toBe('contact-456');
  });
});
