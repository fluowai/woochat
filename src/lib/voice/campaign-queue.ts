import { normalizeBrazilianPhone } from './phone-validation';

export interface MailingRow { name?: string; phone: string; email?: string; externalId?: string; metadata?: Record<string, unknown> }
export interface PreparedMailingRow extends MailingRow { phoneE164: string | null; phoneType: string; validationStatus: 'ready' | 'invalid'; reason?: string }

export function prepareMailing(rows: MailingRow[], blockedPhones = new Set<string>()): PreparedMailingRow[] {
  const seen = new Set<string>();
  return rows.map((row) => {
    const result = normalizeBrazilianPhone(row.phone);
    if (result.status === 'invalid') return { ...row, phoneE164: null, phoneType: result.phoneType, validationStatus: 'invalid', reason: result.reason };
    if (seen.has(result.e164!) || blockedPhones.has(result.e164!)) return { ...row, phoneE164: result.e164, phoneType: result.phoneType, validationStatus: 'invalid', reason: seen.has(result.e164!) ? 'Número duplicado.' : 'Número na lista de não contato.' };
    seen.add(result.e164!);
    return { ...row, phoneE164: result.e164, phoneType: result.phoneType, validationStatus: 'ready' };
  });
}
