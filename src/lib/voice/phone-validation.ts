export type PhoneType = 'mobile' | 'fixed' | 'unknown';
export type PhoneValidationStatus = 'valid' | 'invalid';

export interface PhoneValidationResult {
  status: PhoneValidationStatus;
  e164: string | null;
  phoneType: PhoneType;
  reason?: string;
}

/** Normalize Brazilian numbers without accepting ambiguous international formats. */
export function normalizeBrazilianPhone(input: string, countryCode = '55'): PhoneValidationResult {
  const raw = String(input || '').trim();
  let digits = raw.replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (!digits.startsWith(countryCode)) digits = `${countryCode}${digits}`;
  if (!/^55\d{10,11}$/.test(digits)) return { status: 'invalid', e164: null, phoneType: 'unknown', reason: 'Quantidade de dígitos inválida.' };
  const national = digits.slice(2);
  const ddd = Number(national.slice(0, 2));
  const subscriber = national.slice(2);
  if (ddd < 11 || ddd > 99 || subscriber.startsWith('0')) return { status: 'invalid', e164: null, phoneType: 'unknown', reason: 'DDD ou assinante inválido.' };
  const phoneType: PhoneType = subscriber.length === 9 && subscriber.startsWith('9') ? 'mobile' : subscriber.length === 8 ? 'fixed' : 'unknown';
  return { status: 'valid', e164: `+${digits}`, phoneType };
}
