import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  generateSessionToken,
  createFormSession,
  getFormSessionByToken,
  processFormResume,
  submitFormSession,
  type FormSessionRow,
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

    it('exibe a expiração sem alterar o banco durante o GET', async () => {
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
      expect(mockUpdate).not.toHaveBeenCalled();
    });
  });

  describe('submitFormSession', () => {
    it('valida campos obrigatórios e atualiza para submitted', async () => {
      const futureDate = new Date(Date.now() + 3600000).toISOString();
      const updateQuery = {
        eq: vi.fn().mockReturnThis(),
        gt: vi.fn().mockReturnThis(),
        select: vi.fn().mockReturnThis(),
        maybeSingle: vi.fn().mockResolvedValue({
              data: {
                id: 'sess_1',
                token: 'sec_sub',
                status: 'submitted',
                answers: { nome: 'João da Silva' },
              },
              error: null,
        }),
      };
      const mockUpdate = vi.fn().mockReturnValue(updateQuery);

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
      expect(updateQuery.eq).toHaveBeenCalledWith('status', 'pending');
      expect(updateQuery.gt).toHaveBeenCalledWith('expires_at', expect.any(String));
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

describe('guardas da sessão e retomada', () => {
  const pending = (): FormSessionRow => ({
    id: 'form-1',
    token: 'sec_test',
    account_id: 'account-1',
    flow_run_id: 'run-1',
    node_key: 'form',
    title: 'Cadastro',
    submit_label: 'Enviar',
    schema: [{ id: 'email', label: 'E-mail', type: 'email', required: true }],
    status: 'pending',
    expires_at: '2099-01-01T00:00:00.000Z',
    created_at: '2026-01-01T00:00:00.000Z',
  });

  function fakeDatabase(session = pending()) {
    let row = { ...session };
    const updateRecords: Partial<FormSessionRow>[] = [];
    const db = {
      from() {
        let patch: Partial<FormSessionRow> | undefined;
        const filters: Array<() => boolean> = [];
        const query = {
          eq(key: keyof FormSessionRow, value: unknown) {
            filters.push(() => row[key] === value);
            return query;
          },
          gt(key: keyof FormSessionRow, value: string) {
            filters.push(() => String(row[key]) > value);
            return query;
          },
          lt(key: keyof FormSessionRow, value: string) {
            filters.push(() => Boolean(row[key]) && String(row[key]) < value);
            return query;
          },
          select: () => query,
          update(value: Partial<FormSessionRow>) {
            patch = value;
            return query;
          },
          async maybeSingle() {
            if (!filters.every((filter) => filter())) return { data: null, error: null };
            if (patch) {
              row = { ...row, ...patch };
              updateRecords.push(patch);
            }
            return { data: { ...row }, error: null };
          },
        };
        return query;
      },
    } as unknown as ReturnType<typeof adminClientModule.supabaseAdmin>;
    vi.spyOn(adminClientModule, 'supabaseAdmin').mockReturnValue(db);
    return { db, updateRecords, expire: () => { row.expires_at = '2020-01-01T00:00:00Z'; } };
  }

  it('persiste apenas uma resposta quando dois envios concorrem', async () => {
    const { updateRecords } = fakeDatabase();
    const [first, second] = await Promise.all([
      submitFormSession('sec_test', { email: 'a@example.com' }),
      submitFormSession('sec_test', { email: 'b@example.com' }),
    ]);
    expect(first.answers).toEqual(second.answers);
    expect(updateRecords.filter((record) => record.status === 'submitted')).toHaveLength(1);
  });

  it('rejeita a submissão quando a sessão expira entre leitura e gravação', async () => {
    const { expire, updateRecords } = fakeDatabase();
    const submission = submitFormSession('sec_test', { email: 'a@example.com' });
    expire();
    await expect(submission).rejects.toMatchObject({ status: 410 });
    expect(updateRecords).toHaveLength(0);
  });

  it.each([{ email: 'inválido' }, { email: ['a@example.com'] }, { email: 'a@example.com', extra: true }])(
    'rejeita valores fora do schema (%j)',
    async (answers) => {
      const { updateRecords } = fakeDatabase();
      await expect(submitFormSession('sec_test', answers)).rejects.toMatchObject({ status: 422 });
      expect(updateRecords).toHaveLength(0);
    },
  );

  it('reserva a retomada uma única vez mesmo com dois pedidos simultâneos', async () => {
    const session = { ...pending(), status: 'submitted', resume_state: 'queued' } as const;
    const { db, updateRecords } = fakeDatabase(session);
    const resume = vi.fn(async (begin: () => Promise<void>) => {
      await begin();
      return { resumed: true };
    });
    const attempts = await Promise.allSettled([
      processFormResume(db, session, resume),
      processFormResume(db, session, resume),
    ]);
    expect(attempts.map((item) => item.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(resume).toHaveBeenCalledOnce();
    expect(updateRecords.at(-1)?.resume_state).toBe('completed');
  });

  it('volta à fila em falha anterior ao avanço e tenta novamente com as respostas salvas', async () => {
    const session = { ...pending(), status: 'submitted', resume_state: 'queued', answers: { email: 'saved@example.com' } } as const;
    const { db, updateRecords } = fakeDatabase(session);
    await expect(processFormResume(db, session, async () => ({ resumed: false }))).rejects.toMatchObject({ status: 503 });
    expect(updateRecords.at(-1)?.resume_state).toBe('queued');
    const retry = await submitFormSession(session.token, { email: 'discarded@example.com' });
    expect(retry.answers).toEqual(session.answers);
    await processFormResume(db, retry.session, async (begin) => {
      await begin();
      return { resumed: true };
    });
    expect(updateRecords.at(-1)?.resume_state).toBe('completed');
  });

  it('impede repetição automática quando o avanço pode ter produzido efeitos', async () => {
    const session = { ...pending(), status: 'submitted', resume_state: 'queued' } as const;
    const { db, updateRecords } = fakeDatabase(session);
    await expect(processFormResume(db, session, async (begin) => {
      await begin();
      throw new Error('falha depois do avanço');
    })).rejects.toMatchObject({ status: 503 });
    expect(updateRecords.at(-1)?.resume_state).toBe('review');
    await expect(submitFormSession(session.token, {})).rejects.toMatchObject({ status: 503 });
  });
});
