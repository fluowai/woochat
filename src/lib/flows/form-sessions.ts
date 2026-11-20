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
}

export interface FormSessionPublicData {
  token: string;
  title: string;
  description?: string | null;
  submit_label: string;
  schema: FormFieldDefinition[];
  status: 'pending' | 'submitted' | 'expired';
  expires_at: string;
  brand: {
    name: string;
    primaryColor: string;
    logoUrl?: string | null;
  };
}

export function generateSessionToken(): string {
  return `sec_${crypto.randomBytes(16).toString('hex')}`;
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

  if (error || !session) {
    return null;
  }

  const typedSession = session as FormSessionRow;

  // Verifica expiração
  const isExpired = new Date(typedSession.expires_at).getTime() < Date.now();
  if (isExpired && typedSession.status === 'pending') {
    await db
      .from('flow_form_sessions')
      .update({ status: 'expired' })
      .eq('id', typedSession.id);
    typedSession.status = 'expired';
  }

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
    status: typedSession.status,
    expires_at: typedSession.expires_at,
    brand: {
      name: brand.name,
      primaryColor: brand.primaryColor,
      logoUrl: brandSettings.logoUrl || null,
    },
  };
}

export async function submitFormSession(
  token: string,
  answers: Record<string, unknown>
): Promise<{ session: FormSessionRow; answers: Record<string, unknown> }> {
  const db = supabaseAdmin();

  const { data: session, error } = await db
    .from('flow_form_sessions')
    .select('*')
    .eq('token', token)
    .maybeSingle();

  if (error || !session) {
    throw new Error('Sessão de formulário não encontrada.');
  }

  const typedSession = session as FormSessionRow;

  if (typedSession.status === 'submitted') {
    throw new Error('Este formulário já foi enviado anteriormente.');
  }

  if (typedSession.status === 'expired' || new Date(typedSession.expires_at).getTime() < Date.now()) {
    if (typedSession.status !== 'expired') {
      await db.from('flow_form_sessions').update({ status: 'expired' }).eq('id', typedSession.id);
    }
    throw new Error('Este formulário expirou. Solicite um novo link pelo WhatsApp.');
  }

  // Validação simples de campos obrigatórios
  const schema = Array.isArray(typedSession.schema) ? typedSession.schema : [];
  for (const field of schema) {
    if (field.required) {
      const val = answers[field.id];
      if (val === undefined || val === null || String(val).trim() === '') {
        throw new Error(`O campo "${field.label}" é obrigatório.`);
      }
    }
  }

  const now = new Date().toISOString();
  const { data: updated, error: updateErr } = await db
    .from('flow_form_sessions')
    .update({
      answers,
      status: 'submitted',
      submitted_at: now,
    })
    .eq('id', typedSession.id)
    .select('*')
    .single();

  if (updateErr || !updated) {
    throw new Error(`Erro ao salvar respostas: ${updateErr?.message}`);
  }

  return {
    session: updated as FormSessionRow,
    answers,
  };
}
