import { describe, it, expect } from 'vitest';
import {
  interpolateVariables,
  isWithinBusinessHours,
  calculateNextStepTime,
  LeadContext,
} from './engine';

describe('Cadence Engine', () => {
  const mockLead: LeadContext = {
    id: 'lead-1',
    name: 'Carlos Alberto Silva',
    tradeName: 'Tech Solutions LTDA',
    companyName: 'Tech Solutions LTDA',
    city: 'São Paulo',
    state: 'SP',
    phone: '11988887777',
    email: 'carlos@techsolutions.com',
  };

  it('correctly interpolates dynamic variables in template', () => {
    const template = 'Olá {{first_name}}! Tudo bem na {{company}} em {{city}}? Meu contato é {{phone}}.';
    const rendered = interpolateVariables(template, mockLead);
    expect(rendered).toBe('Olá Carlos! Tudo bem na Tech Solutions LTDA em São Paulo? Meu contato é 11988887777.');
  });

  it('correctly checks business hours and skips weekends', () => {
    // Wednesday 14:00 (inside business hours)
    const wednesday2pm = new Date('2026-11-11T14:00:00');
    expect(
      isWithinBusinessHours(wednesday2pm, {
        business_hours_start: '08:00',
        business_hours_end: '18:00',
        send_weekends: false,
      })
    ).toBe(true);

    // Wednesday 22:00 (outside business hours)
    const wednesday10pm = new Date('2026-11-11T22:00:00');
    expect(
      isWithinBusinessHours(wednesday10pm, {
        business_hours_start: '08:00',
        business_hours_end: '18:00',
        send_weekends: false,
      })
    ).toBe(false);

    // Sunday (weekend when send_weekends is false)
    const sunday = new Date('2026-11-15T14:00:00');
    expect(
      isWithinBusinessHours(sunday, {
        business_hours_start: '08:00',
        business_hours_end: '18:00',
        send_weekends: false,
      })
    ).toBe(false);
  });

  it('calculates next step time and rolls over to next business day if past business hours', () => {
    const fridayLate = new Date('2026-11-13T20:00:00'); // Friday night
    const nextTime = calculateNextStepTime(fridayLate, 0, 0, {
      business_hours_start: '09:00',
      business_hours_end: '18:00',
      send_weekends: false,
    });

    // Should roll over to Monday 09:00
    expect(nextTime.getDay()).toBe(1); // Monday
    expect(nextTime.getHours()).toBe(9);
  });
});
