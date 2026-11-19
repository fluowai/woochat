import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/flows/admin-client';
import { ingestFunnelLead } from '@/lib/api/v1/leads';
import { loadAiConfig } from '@/lib/ai/config';
import { generateReply } from '@/lib/ai/generate';
import { logAiUsage } from '@/lib/ai/usage';

export const runtime = 'nodejs';

/**
 * GET /api/bot/[id]
 * Public endpoint to load a bot/flow definition for web conversational preview.
 * Open to public visitors without requiring authentication.
 */
export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    if (!id) {
      return NextResponse.json({ error: 'ID do funil não informado' }, { status: 400 });
    }

    const admin = supabaseAdmin();
    const [{ data: flow, error: flowErr }, { data: nodes, error: nodesErr }] = await Promise.all([
      admin
        .from('flows')
        .select('id, account_id, name, description, status, entry_node_id, trigger_type, trigger_config, created_at')
        .eq('id', id)
        .maybeSingle(),
      admin
        .from('flow_nodes')
        .select('*')
        .eq('flow_id', id)
        .order('created_at', { ascending: true }),
    ]);

    if (flowErr || !flow) {
      return NextResponse.json(
        { error: 'Funil não encontrado ou indisponível' },
        { status: 404 }
      );
    }

    if (nodesErr) {
      return NextResponse.json(
        { error: 'Falha ao carregar nós do funil' },
        { status: 500 }
      );
    }

    return NextResponse.json({
      ok: true,
      flow,
      nodes: nodes || [],
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Erro interno ao carregar funil';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

/**
 * POST /api/bot/[id]
 * Public endpoint for web funnel chat to ingest leads directly into the CRM pipeline.
 * Creates/updates contact and creates a deal in the linked pipeline.
 */
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    if (!id) {
      return NextResponse.json({ error: 'ID do funil não informado' }, { status: 400 });
    }

    const body = await request.json().catch(() => ({}));
    const admin = supabaseAdmin();

    // 1. Fetch flow definition to resolve account and target pipeline
    const { data: flow, error: flowErr } = await admin
      .from('flows')
      .select('id, account_id, name, trigger_config')
      .eq('id', id)
      .maybeSingle();

    if (flowErr || !flow) {
      return NextResponse.json({ error: 'Funil não encontrado' }, { status: 404 });
    }

    const accountId = flow.account_id;
    if (!accountId) {
      return NextResponse.json({ error: 'Funil sem conta vinculada' }, { status: 400 });
    }

    // A. AI Chat interaction for web bot visitors (public or preview)
    if (body.action === 'ai_chat' || Array.isArray(body.messages)) {
      const rawMessages = Array.isArray(body.messages) ? body.messages : [];
      const messages = rawMessages.map((m: any) => ({
        role: (m.role === 'user' || m.sender === 'user') ? ('user' as const) : ('assistant' as const),
        content: String(m.content || m.text || ''),
      }));

      const systemPrompt = typeof body.system_prompt === 'string' && body.system_prompt.trim()
        ? body.system_prompt.trim()
        : 'Você é um assistente comercial consultivo e atencioso.';

      const requestedModel = typeof body.model === 'string' && body.model.trim() ? body.model.trim() : 'freellm';

      try {
        const aiConfig = await loadAiConfig(admin, accountId);
        if (!aiConfig) {
          return NextResponse.json({
            ok: true,
            text: 'Olá! Sou o assistente virtual da equipe e estou à sua disposição. Como posso ajudar você hoje?',
          });
        }

        const isFreeLlm =
          requestedModel.startsWith('freellm') ||
          aiConfig.usePlatformCredits ||
          aiConfig.provider === 'freellm';

        const provider = isFreeLlm ? 'freellm' : aiConfig.provider;
        const endpointType = requestedModel === 'freellm:responses'
          ? 'responses'
          : requestedModel === 'freellm:messages'
            ? 'messages'
            : (aiConfig.freellmEndpointType || 'chat_completions');

        const effectiveModel = isFreeLlm ? 'auto' : (requestedModel || aiConfig.model || 'gpt-4o');

        const activeConfig = {
          ...aiConfig,
          provider,
          model: effectiveModel,
          freellmEndpointType: endpointType,
        };

        const reply = await generateReply({
          config: activeConfig,
          systemPrompt,
          messages,
          toolContext: {
            accountId,
          },
        });

        if (reply?.usage) {
          await logAiUsage(admin, {
            accountId,
            conversationId: null,
            mode: 'auto_reply',
            provider,
            model: effectiveModel,
            usage: reply.usage,
          });
        }

        return NextResponse.json({
          ok: true,
          text: reply?.text || 'Entendido perfeitamente! Como posso te ajudar a prosseguir?',
        });
      } catch (aiErr: any) {
        console.error('[POST /api/bot/[id] AI error]:', aiErr);
        return NextResponse.json({
          ok: true,
          text: 'Recebi sua mensagem! Como posso te ajudar com mais detalhes?',
        });
      }
    }

    // B. Lead ingestion — only proceed if real lead details (name, email, or phone) exist
    const rawVars = (body.variables && typeof body.variables === 'object') ? body.variables : {};
    const name = body.name || rawVars.name || rawVars.nome || rawVars.lead_name || undefined;
    const email = body.email || rawVars.email || rawVars['e-mail'] || rawVars.lead_email || undefined;
    const company = body.company || rawVars.company || rawVars.empresa || rawVars.organization || undefined;
    let rawPhone = body.phone || rawVars.phone || rawVars.telefone || rawVars.whatsapp || '';

    const digitsOnly = String(rawPhone).replace(/\D/g, '');
    const hasLeadData = Boolean(name || email || company || digitsOnly.length >= 8);
    if (!hasLeadData) {
      // Nothing to ingest yet — user is just chatting or beginning flow
      return NextResponse.json({ ok: true, skipped: true });
    }

    let sanitizedPhone = '';
    if (digitsOnly.length >= 8) {
      if (String(rawPhone).trim().startsWith('+')) {
        sanitizedPhone = `+${digitsOnly}`;
      } else if (digitsOnly.length === 10 || digitsOnly.length === 11) {
        // Brazilian standard mobile/landline without country code
        sanitizedPhone = `+55${digitsOnly}`;
      } else {
        sanitizedPhone = `+${digitsOnly}`;
      }
    } else {
      // Synthesize synthetic phone for web lead based on email hash or random
      const hashSeed = Math.abs(
        (Array.from(email || name || String(Date.now())) as string[]).reduce((acc: number, c: string) => acc + c.charCodeAt(0), 10000000)
      ) % 90000000 + 10000000;
      sanitizedPhone = `+5599${hashSeed}`;
    }

    // 3. Resolve destination pipeline from trigger_config or request body
    const triggerCfg = (flow.trigger_config as Record<string, any>) || {};
    const targetPipelineId = body.pipeline_id || triggerCfg.pipeline_id || undefined;
    const targetStageId = body.stage_id || triggerCfg.stage_id || undefined;

    // 4. Build clear notes summarizing collected answers
    const notesParts: string[] = [];
    if (name) notesParts.push(`Nome: ${name}`);
    if (email) notesParts.push(`E-mail: ${email}`);
    if (company) notesParts.push(`Empresa: ${company}`);
    if (rawPhone && rawPhone !== sanitizedPhone) notesParts.push(`Telefone informado: ${rawPhone}`);

    for (const [k, v] of Object.entries(rawVars)) {
      const lower = k.toLowerCase();
      if (!['name', 'nome', 'email', 'e-mail', 'company', 'empresa', 'phone', 'telefone', 'whatsapp'].includes(lower) && v) {
        notesParts.push(`${k}: ${v}`);
      }
    }

    const notes = notesParts.length > 0
      ? `Leads capturado pelo Funil "${flow.name}":\n` + notesParts.join('\n')
      : `Lead capturado pelo funil ${flow.name}`;

    // 5. Ingest lead into CRM (creates/dedupes contact and adds deal in pipeline)
    const result = await ingestFunnelLead(admin, accountId, {
      phone: sanitizedPhone,
      name: name || undefined,
      email: email || undefined,
      company: company || undefined,
      pipeline_id: targetPipelineId,
      stage_id: targetStageId,
      deal_title: name ? `Lead: ${name}` : `Lead Funil: ${flow.name}`,
      origin: `Funil: ${flow.name}`,
      notes,
      tags: ['Funil Web', flow.name],
      custom_fields: rawVars,
    });

    return NextResponse.json({
      ok: true,
      lead: result,
    });
  } catch (err: any) {
    console.error('[POST /api/bot/[id]] Error ingesting lead:', err);
    return NextResponse.json(
      { error: err?.message || 'Erro ao processar lead do funil' },
      { status: err?.status || 500 }
    );
  }
}
