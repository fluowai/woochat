import { describe, expect, it } from 'vitest';
import { normalizeBrazilianPhone } from './phone-validation';
import { prepareMailing } from './campaign-queue';

describe('voice phone validation', () => {
  it('normalizes mobile and fixed Brazilian numbers', () => {
    expect(normalizeBrazilianPhone('(11) 99999-9999')).toMatchObject({ status: 'valid', e164: '+5511999999999', phoneType: 'mobile' });
    expect(normalizeBrazilianPhone('1133334444')).toMatchObject({ status: 'valid', e164: '+551133334444', phoneType: 'fixed' });
  });
  it('rejects malformed and duplicate numbers', () => {
    const rows = prepareMailing([{ phone: '123' }, { phone: '11999999999' }, { phone: '11999999999' }]);
    expect(rows[0].validationStatus).toBe('invalid');
    expect(rows[1].validationStatus).toBe('ready');
    expect(rows[2].reason).toContain('duplicado');
  });
});
