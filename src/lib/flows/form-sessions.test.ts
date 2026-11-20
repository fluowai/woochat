import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  generateSessionToken,
  createFormSession,
  getFormSessionByToken,
  submitFormSession,
} from './form-sessions';
import * as adminClientModule from './admin-client';

describe('form-sessions', () => {
  const mockDb = {
    from: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(adminClientModule, 'supabaseAdmin').mockReturnValue(mockDb as any);
  });

  describe('generateSessionToken', () => {
    it('gera tokens com prefixo sec_ e tamanho adequado', () => {
      const token = generateSessionToken();
      expect(token).toMatch(/^sec_[0-9a-f]{32}$/);
    });

    it('gera tokens únicos em chamadas consecutivas', () => {
      const token1 = generateSessionToken();
      const token2 = generateSessionToken();
      expect(token1).not.toBe(token2);
    });
  });

  describe('createFormSession', () => {
    it('insere uma nova sessão de formulário no banco', async () => {
      const mockInsert = vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          single: vi.fn().mockResolvedValue({
            data: {
              id: 'sess_123',
              token: 'sec_test_token',
              account_id: 'acc_1',
              title: 'Qualificação',
              status: 'pending',
              schema: [{ id: 'nome', label: 'Nome', type: 'text', required: true }],
            },
            error: null,
          }),
        }),
      });

      mockDb.from.mockReturnValue({ insert: mockInsert });

      const res = await createFormSession({
        accountId: 'acc_1',
        nodeKey: 'flow_node_1',
        title: 'Qualificação',
        schema: [{ id: 'nome', label: 'Nome', type: 'text', required: true }],
      });

      expect(res.id).toBe('sess_123');
      expect(res.status).toBe('pending');
      expect(mockDb.from).toHaveBeenCalledWith('flow_form_sessions');
      expect(mockInsert).toHaveBeenCalledWith(
        expect.objectContaining({
          account_id: 'acc_1',
          node_key: 'flow_node_1',
          title: 'Qualificação',
        })
      );
    });
  });

  describe('getFormSessionByToken', () => {
    it('retorna os dados públicos da sessão válida com branding', async () => {
      const futureDate = new Date(Date.now() + 3600000).toISOString();
      const mockSingleSession = vi.fn().mockResolvedValue({
        data: {
          id: 'sess_1',
          token: 'sec_valid',
          account_id: 'acc_1',
          title: 'Cadastro Lead',
          submit_label: 'Continuar',
          schema: [{ id: 'email', label: 'E-mail', type: 'email', required: true }],
          status: 'pending',
          expires_at: futureDate,
        },
        error: null,
      });

      const mockBrandSingle = vi.fn().mockResolvedValue({
        data: {
          brand_name: 'Minha Empresa',
          primary_color: '#FF6A00',
          logo_url: 'https://cdn.example.com/logo.png',
        },
        error: null,
      });

      mockDb.from.mockImplementation((table: string) => {
        if (table === 'flow_form_sessions') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                maybeSingle: mockSingleSession,
              }),
            }),
          };
        }
        if (table === 'brand_settings') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                maybeSingle: mockBrandSingle,
              }),
            }),
          };
        }
        return {};
      });

      const res = await getFormSessionByToken('sec_valid');
      expect(res).not.toBeNull();
      expect(res?.title).toBe('Cadastro Lead');
      expect(res?.brand.name).toBe('Minha Empresa');
      expect(res?.brand.primaryColor).toBe('#FF6A00');
    });

    it('marca como expirado quando a data de expiração passou', async () => {
      const pastDate = new Date(Date.now() - 3600000).toISOString();
      const mockUpdate = vi.fn().mockReturnValue({
        eq: vi.fn().mockResolvedValue({ error: null }),
      });

      mockDb.from.mockImplementation((table: string) => {
        if (table === 'flow_form_sessions') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({
                  data: {
                    id: 'sess_exp',
                    token: 'sec_exp',
                    account_id: 'acc_1',
                    status: 'pending',
                    expires_at: pastDate,
                    schema: [],
                  },
                  error: null,
                }),
              }),
            }),
            update: mockUpdate,
          };
        }
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
            }),
          }),
        };
      });

      const res = await getFormSessionByToken('sec_exp');
      expect(res?.status).toBe('expired');
      expect(mockUpdate).toHaveBeenCalledWith({ status: 'expired' });
    });
  });

  describe('submitFormSession', () => {
    it('valida campos obrigatórios e atualiza para submitted', async () => {
      const futureDate = new Date(Date.now() + 3600000).toISOString();
      const mockUpdate = vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          select: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({
              data: {
                id: 'sess_1',
                token: 'sec_sub',
                status: 'submitted',
                answers: { nome: 'João da Silva' },
              },
              error: null,
            }),
          }),
        }),
      });

      mockDb.from.mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockResolvedValue({
              data: {
                id: 'sess_1',
                token: 'sec_sub',
                status: 'pending',
                expires_at: futureDate,
                schema: [{ id: 'nome', label: 'Nome Completo', type: 'text', required: true }],
              },
              error: null,
            }),
          }),
        }),
        update: mockUpdate,
      });

      const res = await submitFormSession('sec_sub', { nome: 'João da Silva' });
      expect(res.session.status).toBe('submitted');
      expect(mockUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'submitted',
          answers: { nome: 'João da Silva' },
        })
      );
    });

    it('rejeita submissão quando campo obrigatório está ausente', async () => {
      const futureDate = new Date(Date.now() + 3600000).toISOString();
      mockDb.from.mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockResolvedValue({
              data: {
                id: 'sess_1',
                token: 'sec_sub',
                status: 'pending',
                expires_at: futureDate,
                schema: [{ id: 'email', label: 'Seu E-mail', type: 'email', required: true }],
              },
              error: null,
            }),
          }),
        }),
      });

      await expect(submitFormSession('sec_sub', {})).rejects.toThrow(
        'O campo "Seu E-mail" é obrigatório.'
      );
    });
  });
});
