import crypto from 'crypto';
import { supabaseAdmin } from './admin-client';
import { resolveBrandIdentity } from '@/lib/branding/resolver';
import type { FormFieldDefinition } from './types';

export interface CreateFormSessionParams {
  accountId: string;
  flowId?: string;
  flowRunId?: string;
  nodeKey: string;
  contactId?: string;
  conversationId?: string;
  title?: string;
  description?: string;
  submitLabel?: string;
  schema: FormFieldDefinition[];
  expiryHours?: number;
}

export interface FormSessionRow {
  id: string;
  token: string;
  account_id: string;
  flow_id?: string | null;
  flow_run_id?: string | null;
  node_key: string;
  contact_id?: string | null;
  conversation_id?: string | null;
  title: string;
  description?: string | null;
  submit_label: string;
  schema: FormFieldDefinition[];
  answers?: Record<string, unknown> | null;
  status: 'pending' | 'submitted' | 'expired';
  expires_at: string;
  created_at: string;
  submitted_at?: string | null;
  resume_state?: 'queued' | 'processing' | 'advancing' | 'completed' | 'review' | null;
  resume_attempt_id?: string | null;
  resume_started_at?: string | null;
}

export interface FormSessionPublicData {
  token: string;
  title: string;
  description?: string | null;
  submit_label: string;
  schema: FormFieldDefinition[];
  status: 'pending' | 'submitted' | 'expired';
  expires_at: string;
  resume_pending?: boolean;
  resume_needs_review?: boolean;
  brand: {
    name: string;
    primaryColor: string;
    logoUrl?: string | null;
  };
}

export function generateSessionToken(): string {
  return `sec_${crypto.randomBytes(16).toString('hex')}`;
}

export class FormSessionError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

const RESUME_ATTEMPT_MS = 120_000;

function isAdvancing(session: FormSessionRow) {
  return session.resume_state === 'advancing' &&
    Date.parse(session.resume_started_at ?? '') > Date.now() - RESUME_ATTEMPT_MS;
}

export function isAnswerObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function validateAnswers(schema: FormFieldDefinition[], answers: Record<string, unknown>) {
  const allowed = new Set(schema.map((field) => field.id));
  if (Object.keys(answers).some((key) => !allowed.has(key))) {
    throw new FormSessionError(422, 'As respostas contêm campos desconhecidos.');
  }
  const validated: Record<string, string | number> = Object.create(null);
  for (const field of schema) {
    const raw = Object.hasOwn(answers, field.id) ? answers[field.id] : undefined;
    const value = typeof raw === 'string' ? raw.trim() : raw;
    if (value === undefined || value === null || value === '') {
      if (field.required) throw new FormSessionError(422, `O campo "${field.label}" é obrigatório.`);
      continue;
    }
    const digits = typeof value === 'string' ? value.replace(/\D/g, '') : '';
    let valid = typeof value === 'string' && value.length <= 4000;
    switch (field.type) {
      case 'number':
        valid = (typeof value === 'number' || (typeof value === 'string' && /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value))) && Number.isFinite(Number(value));
        break;
      case 'email':
        valid = typeof value === 'string' && value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
        break;
      case 'phone':
        valid = typeof value === 'string' && /^\+?[\d() .-]+$/.test(value) && digits.length >= 10 && digits.length <= 15;
        break;
      case 'cpf_cnpj':
        valid = typeof value === 'string' && /^[\d./-]+$/.test(value) && (digits.length === 11 || digits.length === 14);
        break;
      case 'date': {
        const date = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(value) : null;
        valid = date !== null && Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
        break;
      }
      case 'select':
      case 'radio':
        valid = typeof raw === 'string' && Boolean(field.options?.some((option) => option.value === raw));
        break;
    }
    if (!valid) throw new FormSessionError(422, `O campo "${field.label}" está em formato inválido.`);
    validated[field.id] = (field.type === 'select' || field.type === 'radio' ? raw : value) as string | number;
  }
  return { ...validated };
}

export async function createFormSession(
  params: CreateFormSessionParams
): Promise<FormSessionRow> {
  const db = supabaseAdmin();
  const token = generateSessionToken();
  const expiryHours = params.expiryHours && params.expiryHours > 0 ? params.expiryHours : 24;
  const expiresAt = new Date(Date.now() + expiryHours * 60 * 60 * 1000).toISOString();

  const { data, error } = await db
    .from('flow_form_sessions')
    .insert({
      token,
      account_id: params.accountId,
      flow_id: params.flowId || null,
      flow_run_id: params.flowRunId || null,
      node_key: params.nodeKey,
      contact_id: params.contactId || null,
      conversation_id: params.conversationId || null,
      title: params.title || 'Formulário de Atendimento',
      description: params.description || null,
      submit_label: params.submitLabel || 'Enviar Informações',
      schema: params.schema || [],
      status: 'pending',
      expires_at: expiresAt,
    })
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(`Falha ao criar sessão de formulário: ${error?.message || 'Erro desconhecido'}`);
  }

  return data as FormSessionRow;
}

export async function getFormSessionByToken(
  token: string
): Promise<FormSessionPublicData | null> {
  const db = supabaseAdmin();

  const { data: session, error } = await db
    .from('flow_form_sessions')
    .select('*')
    .eq('token', token)
    .maybeSingle();

  if (error) throw new Error('Falha ao consultar o formulário.', { cause: error });
  if (!session) return null;

  const typedSession = session as FormSessionRow;

  // Verifica expiração
  const isExpired = Date.parse(typedSession.expires_at) <= Date.now();

  // Carrega branding da conta para personalizar o formulário
  let brandSettings: { brandName?: string | null; primaryColor?: string | null; logoUrl?: string | null } = {};
  if (typedSession.account_id) {
    const { data: brandRow } = await db
      .from('brand_settings')
      .select('brand_name, primary_color, logo_url')
      .eq('account_id', typedSession.account_id)
      .maybeSingle();

    if (brandRow) {
      brandSettings = {
        brandName: brandRow.brand_name,
        primaryColor: brandRow.primary_color,
        logoUrl: brandRow.logo_url,
      };
    }
  }

  const brand = resolveBrandIdentity(brandSettings);

  return {
    token: typedSession.token,
    title: typedSession.title,
    description: typedSession.description,
    submit_label: typedSession.submit_label,
    schema: typedSession.schema,
    status: isExpired && typedSession.status === 'pending' ? 'expired' : typedSession.status,
    resume_pending: typedSession.resume_state === 'queued' || typedSession.resume_state === 'processing' || isAdvancing(typedSession),
    resume_needs_review: typedSession.resume_state === 'review' || (typedSession.resume_state === 'advancing' && !isAdvancing(typedSession)),
    expires_at: typedSession.expires_at,
    brand: {
      name: brand.name,
      primaryColor: brand.primaryColor,
      logoUrl: brandSettings.logoUrl || null,
    },
  };
}

async function readSession(db: ReturnType<typeof supabaseAdmin>, token: string): Promise<FormSessionRow> {
  const { data, error } = await db.from('flow_form_sessions').select('*').eq('token', token).maybeSingle();
  if (error) throw new Error('Falha ao consultar a sessão do formulário.', { cause: error });
  if (!data) throw new FormSessionError(404, 'Formulário não encontrado.');
  return data as FormSessionRow;
}

function reusableSubmission(session: FormSessionRow) {
  if (session.resume_state === 'queued' || session.resume_state === 'processing') {
    return { session, answers: session.answers ?? {} };
  }
  if (isAdvancing(session)) {
    throw new FormSessionError(409, 'As respostas já foram recebidas. Aguarde a continuação do atendimento.');
  }
  if (session.resume_state === 'review' || session.resume_state === 'advancing') {
    throw new FormSessionError(503, 'As respostas foram salvas, mas a continuação do atendimento precisa de revisão.');
  }
  throw new FormSessionError(409, 'Este formulário já foi enviado anteriormente.');
}

function checkExpiration(session: FormSessionRow, now: string) {
  if (session.status === 'expired' || Date.parse(session.expires_at) <= Date.parse(now)) {
    throw new FormSessionError(410, 'Este formulário expirou. Solicite um novo link pelo WhatsApp.');
  }
}

export async function submitFormSession(
  token: string,
  answers: Record<string, unknown>,
): Promise<{ session: FormSessionRow; answers: Record<string, unknown> }> {
  if (!isAnswerObject(answers)) throw new FormSessionError(400, 'Respostas em formato inválido.');

  const db = supabaseAdmin();
  const session = await readSession(db, token);
  if (session.status === 'submitted') return reusableSubmission(session);
  checkExpiration(session, new Date().toISOString());

  const validated = validateAnswers(Array.isArray(session.schema) ? session.schema : [], answers);
  const now = new Date().toISOString();
  const { data, error } = await db.from('flow_form_sessions')
    .update({
      answers: validated,
      status: 'submitted',
      submitted_at: now,
      resume_state: session.flow_run_id ? 'queued' : 'completed',
    })
    .eq('id', session.id)
    .eq('status', 'pending')
    .gt('expires_at', now)
    .select('*')
    .maybeSingle();

  if (error) throw new Error('Erro ao salvar respostas.', { cause: error });
  if (data) return { session: data as FormSessionRow, answers: validated };

  const latest = await readSession(db, token);
  if (latest.status === 'submitted') return reusableSubmission(latest);
  checkExpiration(latest, now);
  throw new FormSessionError(409, 'A sessão foi alterada. Abra o formulário novamente.');
}

type ResumeHandler = (beginAdvance: () => Promise<void>) => Promise<{ resumed: boolean; error?: string; stale?: boolean }>;

export async function processFormResume(
  db: ReturnType<typeof supabaseAdmin>,
  session: FormSessionRow,
  resume: ResumeHandler,
): Promise<void> {
  if (!session.flow_run_id) return;
  const attemptId = crypto.randomUUID();
  const now = new Date();
  const staleBefore = new Date(now.getTime() - RESUME_ATTEMPT_MS).toISOString();
  const claim = db.from('flow_form_sessions')
    .update({ resume_state: 'processing', resume_attempt_id: attemptId, resume_started_at: now.toISOString() })
    .eq('id', session.id)
    .eq('status', 'submitted');

  const { data, error } = await (session.resume_state === 'processing'
    ? claim.eq('resume_state', 'processing').lt('resume_started_at', staleBefore)
    : claim.eq('resume_state', 'queued')
  ).select('id').maybeSingle();
  if (error) throw new Error('Falha ao reservar a retomada do fluxo.', { cause: error });
  if (!data) throw new FormSessionError(409, 'As respostas já foram recebidas. Aguarde a continuação do atendimento.');

  let advancing = false;
  async function transition(from: FormSessionRow['resume_state'], to: FormSessionRow['resume_state']) {
    const { data: updated, error: updateError } = await db.from('flow_form_sessions')
      .update({ resume_state: to, ...(to === 'advancing' && { resume_started_at: new Date().toISOString() }) })
      .eq('id', session.id)
      .eq('resume_attempt_id', attemptId)
      .eq('resume_state', from)
      .select('id')
      .maybeSingle();
    if (updateError) throw new Error('Falha ao registrar o estado da retomada.', { cause: updateError });
    if (!updated) throw new FormSessionError(409, 'O processamento deste formulário mudou de estado.');
  }

  try {
    const result = await resume(async () => {
      await transition('processing', 'advancing');
      advancing = true;
    });
    if (result.stale) {
      await transition('processing', 'review');
      throw new FormSessionError(409, 'O atendimento não está mais aguardando este formulário.');
    }
    if (!result.resumed || !advancing) throw new Error(result.error ?? 'A retomada não foi concluída.');
    await transition('advancing', 'completed');
  } catch (cause) {
    if (cause instanceof FormSessionError) throw cause;
    // Retry only before any writes or provider calls from the flow engine.
    try {
      await transition(advancing ? 'advancing' : 'processing', advancing ? 'review' : 'queued');
    } catch (stateError) {
      console.error('[flows] Falha ao registrar tentativa de retomada', session.id, stateError);
    }
    console.error('[flows] Falha ao retomar formulário', session.id, cause);
    throw new FormSessionError(503, advancing
      ? 'As respostas foram salvas, mas a continuação do atendimento precisa de revisão.'
      : 'As respostas foram salvas. Tente continuar o atendimento novamente.');
  }
}
