import { describe, it, expect } from 'vitest';
import { computeBantScore, parseSdrOutput } from './sdr-agent';

describe('SDR Agent & BANT Scoring', () => {
  it('computes 100 BANT score when all 4 pillars are strongly positive', () => {
    const score = computeBantScore({
      budget: 'approved',
      authority: 'decision_maker',
      hasNeed: true,
      timeline: 'immediate',
    });
    expect(score).toBe(100);
  });

  it('computes partial score when only Authority and Need are present', () => {
    const score = computeBantScore({
      budget: 'unknown',
      authority: 'influencer',
      hasNeed: true,
      timeline: 'long_term',
    });
    // 0 + 15 + 25 + 8 = 48
    expect(score).toBe(48);
  });

  it('parses LLM JSON output and triggers handoff when threshold reached', () => {
    const mockRaw = `\`\`\`json
    {
      "budget_status": "approved",
      "authority_status": "decision_maker",
      "need_summary": "Precisa automatizar prospecção de 200 leads/dia",
      "timeline_status": "immediate",
      "bant_score": 95,
      "stage": "scheduling",
      "reply_text": "Excelente! Como você já é o diretor e têm orçamento aprovado para este mês, vou enviar o link da nossa agenda.",
      "should_handoff": true
    }
    \`\`\``;

    const parsed = parseSdrOutput(mockRaw, 70);
    expect(parsed.bant_score).toBeGreaterThanOrEqual(95);
    expect(parsed.should_handoff).toBe(true);
    expect(parsed.stage).toBe('scheduling');
    expect(parsed.budget_status).toBe('approved');
  });
});
