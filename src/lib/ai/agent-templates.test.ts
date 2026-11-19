import { describe, it, expect } from 'vitest';
import {
  AGENT_TEMPLATES,
  getAgentTemplates,
  getTemplateById,
} from './agent-templates';

describe('Agent Templates & Niches Library', () => {
  it('contains at least 10 local business templates', () => {
    const locals = AGENT_TEMPLATES.filter((t) => t.category === 'local_business');
    expect(locals.length).toBeGreaterThanOrEqual(10);
  });

  it('contains at least 10 infoproduct templates', () => {
    const infos = AGENT_TEMPLATES.filter((t) => t.category === 'infoproduct');
    expect(infos.length).toBeGreaterThanOrEqual(10);
  });

  it('every template has non-empty prompts, pitches and objection playbooks', () => {
    for (const tpl of AGENT_TEMPLATES) {
      expect(tpl.id).toBeTruthy();
      expect(tpl.name).toBeTruthy();
      expect(tpl.niche).toBeTruthy();
      expect(tpl.systemPrompt.trim().length).toBeGreaterThan(100);
      expect(tpl.companyPitch.trim().length).toBeGreaterThan(20);
      expect(tpl.objectionPlaybook.length).toBeGreaterThanOrEqual(3);
      for (const obj of tpl.objectionPlaybook) {
        expect(obj.objection.trim().length).toBeGreaterThan(5);
        expect(obj.response.trim().length).toBeGreaterThan(10);
      }
      expect(tpl.suggestedQuestions.length).toBeGreaterThanOrEqual(2);
    }
  });

  it('filters by category and search term correctly', () => {
    const odontoList = getAgentTemplates({ search: 'odonto' });
    expect(odontoList.length).toBeGreaterThanOrEqual(1);
    expect(odontoList[0].niche.toLowerCase()).toContain('odont');

    const infoproducts = getAgentTemplates({ category: 'infoproduct' });
    expect(infoproducts.every((t) => t.category === 'infoproduct')).toBe(true);

    const locals = getAgentTemplates({ category: 'local_business' });
    expect(locals.every((t) => t.category === 'local_business')).toBe(true);
  });

  it('retrieves template by ID', () => {
    const dental = getTemplateById('local_dental_clinic');
    expect(dental).toBeDefined();
    expect(dental?.name).toContain('Camila');

    const traffic = getTemplateById('info_traffic_marketing');
    expect(traffic).toBeDefined();
    expect(traffic?.name).toContain('Alex');
  });
});
