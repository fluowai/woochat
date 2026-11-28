import { NextResponse } from 'next/server';
import { requireRole, toErrorResponse } from '@/lib/auth/account';
import { loadAiConfig } from '@/lib/ai/config';
import { generateReply } from '@/lib/ai/generate';
import { getTenantIntegrationCredentials } from '@/lib/integrations/tenant-integrations';

interface AiCopyRequest {
  objective?: string;
  niche?: string;
  offer?: string;
  tone?: string;
  product?: string;
  productType?: string;
}

function buildFallbackVariations(input: AiCopyRequest): {
  primary: string;
  variations: string[];
  usedAi: boolean;
} {
  const niche = (input.niche || 'empresas locais').trim();
  const offer = (
    input.offer ||
    input.objective ||
    'apresentar uma solução para acelerar seus resultados comerciais'
  ).trim();
  const tone = (input.tone || 'consultivo').toLowerCase();

  if (tone.includes('direto')) {
    const primary = `Olá {{nome}}, tudo bem? Falo aqui com o pessoal da {{empresa}}?\n\nTrabalhamos ajudando ${niche} a ${offer}.\n\nPosso te enviar um resumo rápido de como funciona para a realidade de {{cidade}}?`;
    const var2 = `Oi {{nome}}, tudo certo por aí na {{empresa}}?\n\nEstou entrando em contato porque ajudamos negócios de ${niche} a ${offer}. Faz sentido conversarmos 5 minutos esta semana?`;
    return { primary, variations: [primary, var2], usedAi: false };
  }

  if (tone.includes('amig')) {
    const primary = `Oi {{nome}}, tudo ótimo por aí? 😊\n\nVi a {{empresa}} em {{cidade}} e quis me conectar! Temos ajudado negócios de ${niche} a ${offer}.\n\nSe fizer sentido pra vocês, posso te mostrar sem compromisso como funciona?`;
    const var2 = `Olá {{nome}}! Tudo bem?\n\nNotei o trabalho de vocês na {{empresa}} e achei que vale compartilhar uma novidade que já ajuda outros negócios de ${niche} a ${offer}. Posso te mandar por aqui mesmo?`;
    return { primary, variations: [primary, var2], usedAi: false };
  }

  const primary = `Olá {{nome}}, tudo bem?\n\nNotei a atuação da {{empresa}} em {{cidade}} e gostaria de saber se faz sentido conversarmos rapidamente.\n\nAjudamos negócios do segmento de ${niche} a ${offer}, com atendimento estruturado no WhatsApp.\n\nPosso te enviar um exemplo prático?`;
  const var2 = `Oi {{nome}}, como vai?\n\nAqui é da equipe comercial. Estamos apoiando empresas de ${niche} a ${offer}.\n\nVocê é a pessoa responsável por essa área na {{empresa}} ou prefere que eu fale com outro contato?`;

  return { primary, variations: [primary, var2], usedAi: false };
}

export async function POST(request: Request) {
  try {
    const { supabase, accountId } = await requireRole('agent');
    const body = (await request.json().catch(() => ({}))) as AiCopyRequest;

    const objective = String(body.objective || '').trim();
    const niche = String(body.niche || '').trim();
    const offer = String(body.offer || '').trim();
    const tone = String(body.tone || 'consultivo e humano').trim();
    const product = String(body.product || '').trim();
    const productType = String(body.productType || '').trim();

    if (!objective && !offer && !niche) {
      return NextResponse.json(
        { error: 'Informe ao menos o objetivo, nicho ou oferta da campanha.' },
        { status: 400 }
      );
    }

    const aiConfig = await loadAiConfig(supabase, accountId).catch(() => null);
    if (aiConfig) {
      try {
        const prompt = [
          'Crie 2 variações curtas e naturais de mensagem inicial de prospecção no WhatsApp em Português (Brasil).',
          `Objetivo da campanha: ${objective || 'Gerar resposta e interesse comercial'}`,
          `Nicho / Público-alvo: ${niche || 'Empresas locais'}`,
          `Oferta / Diferencial: ${offer || objective}`,
          `Produto/oferta: ${product || objective} (${productType || 'oferta comercial'})`,
          `Tom de voz: ${tone}`,
          'Regras obrigatórias:',
          '- Use as variáveis exatas {{nome}}, {{empresa}} e {{cidade}} quando fizer sentido.',
          '- Seja humano, sem parecer spam, sem excesso de emojis e termine com uma pergunta leve (CTA).',
          '- Retorne APENAS um JSON válido no formato {"variations": ["texto 1", "texto 2"]}.',
        ].join('\n');

        const { text } = await generateReply({
          config: aiConfig,
          systemPrompt: 'Você é um especialista em copywriting B2B para WhatsApp.',
          messages: [{ role: 'user', content: prompt }],
        });

        const cleaned = text.replace(/```json/gi, '').replace(/```/g, '').trim();
        const parsed = JSON.parse(cleaned) as { variations?: string[] };
        if (Array.isArray(parsed.variations) && parsed.variations.length > 0) {
          const valid = parsed.variations.map((v) => String(v).trim()).filter(Boolean);
          if (valid.length > 0) {
            return NextResponse.json({
              primary: valid[0],
              variations: valid,
              usedAi: true,
            });
          }
        }
      } catch {
        // Fall through to tenant_integrations or deterministic fallback
      }
    }

    // Try tenant_integrations ai_provider if configured
    const tenantAi = await getTenantIntegrationCredentials(accountId, 'ai_provider').catch(() => null);
    const apiKey = String(tenantAi?.credentials?.apiKey || '').trim();
    const provider = String(tenantAi?.config?.provider || '').toLowerCase();

    if ((apiKey || provider === 'freellm') && (provider === 'openai' || provider === 'groq' || provider === 'freellm')) {
      try {
        const endpoint =
          provider === 'freellm'
            ? `${(String(tenantAi?.config?.baseUrl || 'https://free.wootech.com.br/v1')).replace(/\/+$/, '')}/chat/completions`
            : provider === 'groq'
              ? 'https://api.groq.com/openai/v1/chat/completions'
              : 'https://api.openai.com/v1/chat/completions';
        const model =
          String(tenantAi?.config?.model || '').trim() ||
          (provider === 'freellm' ? 'auto' : provider === 'groq' ? 'llama-3.3-70b-versatile' : 'gpt-4o-mini');

        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
        };
        if (apiKey && apiKey !== '__PLATFORM_CREDITS__') {
          headers['Authorization'] = `Bearer ${apiKey}`;
        }

        const res = await fetch(endpoint, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            model,
            temperature: 0.7,
            messages: [
              {
                role: 'system',
                content:
                  'Você é um especialista em copywriting B2B para WhatsApp. Responda APENAS com JSON {"variations": ["...", "..."]}.',
              },
              {
                role: 'user',
                content: `Crie 2 variações curtas em PT-BR usando {{nome}}, {{empresa}}, {{cidade}}. Objetivo: ${objective}. Nicho: ${niche}. Oferta: ${offer}. Tom: ${tone}.`,
              },
            ],
          }),
          signal: AbortSignal.timeout(12000),
        });

        if (res.ok) {
          const data = (await res.json()) as {
            choices?: Array<{ message?: { content?: string } }>;
          };
          const raw = data.choices?.[0]?.message?.content || '';
          const parsed = JSON.parse(raw.replace(/```json/gi, '').replace(/```/g, '').trim()) as {
            variations?: string[];
          };
          const valid = (parsed.variations || []).map((v) => String(v).trim()).filter(Boolean);
          if (valid.length > 0) {
            return NextResponse.json({
              primary: valid[0],
              variations: valid,
              usedAi: true,
            });
          }
        }
      } catch {
        // Fallback below
      }
    }

    return NextResponse.json(buildFallbackVariations(body));
  } catch (err) {
    return toErrorResponse(err);
  }
}
