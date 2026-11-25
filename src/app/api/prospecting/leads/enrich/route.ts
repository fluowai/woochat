import { NextResponse } from 'next/server';
import { getCurrentAccount, toErrorResponse } from '@/lib/auth/account';
import { getTenantIntegrationCredentials } from '@/lib/integrations/tenant-integrations';
import { cleanCnpj, getOrEnrichCompany } from '@/lib/prospecting/cnpj-service';
import { ProspectingError } from '@/lib/prospecting/errors';
import { parseReceitaPhone } from '@/lib/prospecting/radar-presets';
import { normalizePhone } from '@/lib/whatsapp/phone-utils';

export async function POST(request: Request) {
  try {
    const ctx = await getCurrentAccount();
    const body = await request.json().catch(() => null);
    const leadIds = Array.isArray(body?.leadIds)
      ? body.leadIds.filter((id: unknown): id is string => typeof id === 'string' && id.trim().length > 0)
      : [];

    if (leadIds.length === 0) {
      return NextResponse.json({ error: 'Selecione ao menos um lead para enriquecer.' }, { status: 400 });
    }

    const limitedIds = leadIds.slice(0, 20);
    const { data: leads, error: fetchErr } = await ctx.supabase
      .from('prospecting_leads')
      .select('id, cnpj, phone, email, address, city, state, status')
      .eq('account_id', ctx.accountId)
      .in('id', limitedIds);

    if (fetchErr) {
      return NextResponse.json({ error: fetchErr.message }, { status: 400 });
    }

    const integration = await getTenantIntegrationCredentials(ctx.accountId, 'cnpj_provider').catch(() => null);
    const cfg = (integration?.config || {}) as Record<string, unknown>;
    const creds = (integration?.credentials || {}) as Record<string, unknown>;

    let enrichedCount = 0;
    let failedCount = 0;
    const errors: Array<{ leadId: string; error: string }> = [];

    for (const lead of leads || []) {
      const cleaned = cleanCnpj(lead.cnpj || '');
      if (cleaned.length !== 14) {
        failedCount++;
        errors.push({ leadId: lead.id, error: 'Lead sem CNPJ válido (14 dígitos).' });
        continue;
      }

      try {
        const company = await getOrEnrichCompany(ctx.accountId, cleaned, {
          provider: cfg.provider ? String(cfg.provider) : 'auto',
          apiKey: creds.apiKey ? String(creds.apiKey).trim() : undefined,
          baseUrl: cfg.baseUrl ? String(cfg.baseUrl).trim() : undefined,
        });

        const { data: companyRow } = await ctx.supabase
          .from('companies')
          .select('id')
          .eq('account_id', ctx.accountId)
          .eq('cnpj', cleaned)
          .maybeSingle();

        const decisor = company.qsa.find((s) => s.is_decisor) || company.qsa[0];
        const parsedPhone = parseReceitaPhone(company.telefone);
        const rawPhone = parsedPhone.whatsapp || parsedPhone.display || company.telefone;
        const normalizedPhone = rawPhone ? normalizePhone(rawPhone) || undefined : undefined;

        const addressStr = [
          company.logradouro,
          company.numero,
          company.bairro,
          company.municipio ? `${company.municipio} - ${company.uf || ''}` : company.uf,
        ]
          .filter(Boolean)
          .join(', ');

        const updates: Record<string, unknown> = {
          company_id: companyRow?.id ?? undefined,
          legal_name: company.razaoSocial || undefined,
          trade_name: company.nomeFantasia || company.razaoSocial || undefined,
          cnae_principal: company.cnaePrincipal || undefined,
          cnaes_secundarios: company.cnaesSecundarios || [],
          registration_status: company.situacaoCadastral || undefined,
          decision_maker_name: decisor?.nome || undefined,
          decision_maker_title: decisor?.qualificacao || undefined,
          address: lead.address || addressStr || undefined,
          city: lead.city || company.municipio || undefined,
          state: lead.state || company.uf || undefined,
          phone: lead.phone || parsedPhone.display || company.telefone || undefined,
          phone_normalized: lead.phone ? undefined : normalizedPhone,
          email: lead.email || company.email || undefined,
          status: lead.status === 'new' ? 'enriched' : lead.status,
        };

        Object.keys(updates).forEach((k) => {
          if (updates[k] === undefined) delete updates[k];
        });

        await ctx.supabase
          .from('prospecting_leads')
          .update(updates)
          .eq('id', lead.id)
          .eq('account_id', ctx.accountId);

        enrichedCount++;
      } catch (err) {
        failedCount++;
        const msg =
          err instanceof ProspectingError
            ? err.message
            : err instanceof Error
              ? err.message
              : 'Falha ao consultar CNPJ.';
        errors.push({ leadId: lead.id, error: msg });
      }
    }

    return NextResponse.json({
      success: enrichedCount > 0,
      enrichedCount,
      failedCount,
      errors,
      message:
        enrichedCount > 0
          ? `${enrichedCount} lead(s) enriquecidos com dados reais da Receita Federal!`
          : errors[0]?.error || 'Nenhum lead pôde ser enriquecido (verifique se possuem CNPJ válido).',
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
