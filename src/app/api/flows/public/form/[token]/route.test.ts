import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GET, POST } from './route';
import { NextRequest } from 'next/server';
import * as formSessionsModule from '@/lib/flows/form-sessions';
import * as engineModule from '@/lib/flows/engine';
import * as adminClientModule from '@/lib/flows/admin-client';

describe('Public Form API /api/flows/public/form/[token]', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(adminClientModule, 'supabaseAdmin').mockReturnValue({} as any);
  });

  describe('GET', () => {
    it('retorna 404 se sessão não for encontrada', async () => {
      vi.spyOn(formSessionsModule, 'getFormSessionByToken').mockResolvedValue(null);

      const req = new NextRequest('http://localhost:3000/api/flows/public/form/sec_123');
      const res = await GET(req, { params: Promise.resolve({ token: 'sec_123' }) });

      expect(res.status).toBe(404);
      const json = await res.json();
      expect(json.error).toBe('Formulário não encontrado');
    });

    it('retorna 410 se sessão estiver expirada', async () => {
      vi.spyOn(formSessionsModule, 'getFormSessionByToken').mockResolvedValue({
        token: 'sec_exp',
        title: 'Form',
        submit_label: 'Enviar',
        schema: [],
        status: 'expired',
        expires_at: '2026-01-01',
        brand: { name: 'Woodesk', primaryColor: '#FF6A00' },
      });

      const req = new NextRequest('http://localhost:3000/api/flows/public/form/sec_exp');
      const res = await GET(req, { params: Promise.resolve({ token: 'sec_exp' }) });

      expect(res.status).toBe(410);
      const json = await res.json();
      expect(json.status).toBe('expired');
    });

    it('retorna os dados públicos da sessão com status 200', async () => {
      vi.spyOn(formSessionsModule, 'getFormSessionByToken').mockResolvedValue({
        token: 'sec_valid',
        title: 'Formulário de Cadastro',
        description: 'Preencha seus dados',
        submit_label: 'Finalizar',
        schema: [{ id: 'nome', label: 'Nome', type: 'text', required: true }],
        status: 'pending',
        expires_at: '2026-12-31',
        brand: { name: 'Woodesk', primaryColor: '#FF6A00' },
      });

      const req = new NextRequest('http://localhost:3000/api/flows/public/form/sec_valid');
      const res = await GET(req, { params: Promise.resolve({ token: 'sec_valid' }) });

      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.success).toBe(true);
      expect(json.data.title).toBe('Formulário de Cadastro');
    });
  });

  describe('POST', () => {
    it('retorna 400 se body for inválido', async () => {
      const req = new NextRequest('http://localhost:3000/api/flows/public/form/sec_123', {
        method: 'POST',
        body: JSON.stringify({ invalid: true }),
      });
      const res = await POST(req, { params: Promise.resolve({ token: 'sec_123' }) });

      expect(res.status).toBe(400);
    });

    it('submete formulário e dispara retomada do fluxo', async () => {
      const mockSession = {
        id: 'sess_1',
        token: 'sec_123',
        account_id: 'acc_1',
        node_key: 'node_1',
        flow_run_id: 'run_1',
        title: 'Formulário',
        submit_label: 'Enviar',
        schema: [],
        status: 'submitted' as const,
        expires_at: '2026-12-31',
        created_at: '2026-01-01',
      };

      vi.spyOn(formSessionsModule, 'submitFormSession').mockResolvedValue({
        session: mockSession,
        answers: { nome: 'Maria' },
      });

      const resumeSpy = vi
        .spyOn(engineModule, 'resumeFlowRunAfterFormSubmit')
        .mockResolvedValue({ resumed: true });

      const req = new NextRequest('http://localhost:3000/api/flows/public/form/sec_123', {
        method: 'POST',
        body: JSON.stringify({ answers: { nome: 'Maria' } }),
      });
      const res = await POST(req, { params: Promise.resolve({ token: 'sec_123' }) });

      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.success).toBe(true);
      expect(resumeSpy).toHaveBeenCalled();
    });
  });
});
