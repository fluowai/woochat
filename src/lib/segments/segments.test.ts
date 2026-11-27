import { describe, expect, it } from 'vitest';
import { MODULE_CODES } from '@/lib/saas/modules';
import { getVerticalModule } from '@/lib/verticals/catalog';
import {
  buildCustomFieldSeeds,
  buildPipelineStageSeeds,
  findField,
  getDefaultModulesForSegment,
  getSegment,
  listSegments,
  resolveSegment,
} from './index';

describe('segment registry', () => {
  it('lists all 11 supported vertical segments/niches', () => {
    expect(listSegments().map((s) => s.id)).toEqual([
      'imobiliarias',
      'clinicas',
      'advocacia',
      'automotivo',
      'barbearia',
      'home_care',
      'vendas_b2b',
      'servicos',
      'infoprodutos',
      'comercio_local',
      'generico',
    ]);
  });

  it('falls back to generic for unknown / missing ids', () => {
    expect(resolveSegment('nao_existe').id).toBe('generico');
    expect(resolveSegment(null).id).toBe('generico');
    expect(resolveSegment(undefined).id).toBe('generico');
  });

  it('maps every niche defaultModules entry to valid MODULE_CODES and valid verticals', () => {
    const validCodes = new Set<string>(MODULE_CODES);
    for (const segment of listSegments()) {
      expect(segment.defaultModules.length).toBeGreaterThan(0);
      for (const modCode of segment.defaultModules) {
        expect(validCodes.has(modCode), `${segment.id} has invalid module ${modCode}`).toBe(true);
      }
      if (segment.verticalModule) {
        expect(getVerticalModule(segment.verticalModule)).not.toBeNull();
        expect(segment.defaultModules).toContain(segment.verticalModule);
      }
    }
    expect(getDefaultModulesForSegment('vendas_b2b')).toContain('prospecting');
    expect(getDefaultModulesForSegment('imobiliarias')).not.toContain('prospecting');
  });
});

describe('imobiliarias funnel', () => {
  const seg = getSegment('imobiliarias');

  it('has the 8 commercial stages in order', () => {
    expect(seg.stages.map((s) => s.name)).toEqual([
      'Novo lead',
      'Em atendimento',
      'Qualificado',
      'Visita agendada',
      'Proposta',
      'Negociação',
      'Ganho',
      'Perdido',
    ]);
  });

  it('marks exactly one won and one lost stage, both terminal', () => {
    expect(seg.stages.filter((s) => s.isWon).map((s) => s.key)).toEqual(['ganho']);
    expect(seg.stages.filter((s) => s.isLost).map((s) => s.key)).toEqual(['perdido']);
  });

  it('has unique stage keys and unique field keys', () => {
    const stageKeys = seg.stages.map((s) => s.key);
    expect(new Set(stageKeys).size).toBe(stageKeys.length);
    const fieldKeys = seg.fields.map((f) => f.key);
    expect(new Set(fieldKeys).size).toBe(fieldKeys.length);
  });

  it('carries the required commercial fields', () => {
    const required = [
      'compra_ou_locacao',
      'tipo_imovel',
      'regiao_interesse',
      'faixa_investimento',
      'prazo',
      'interesse_financiamento',
      'imovel_interesse',
      'corretor_responsavel',
      'origem',
      'data_visita',
      'proxima_acao',
      'motivo_perda',
    ];
    for (const key of required) {
      expect(findField(seg, key), `missing field ${key}`).not.toBeNull();
    }
  });

  it('has non-empty loss reasons and origins', () => {
    expect(seg.lossReasons.length).toBeGreaterThan(0);
    expect(seg.origins.length).toBeGreaterThan(0);
  });
});

describe('segment seed builders', () => {
  const seg = getSegment('imobiliarias');

  it('builds custom_field rows the current schema accepts (text)', () => {
    const rows = buildCustomFieldSeeds(seg);
    expect(rows).toHaveLength(seg.fields.length);
    for (const row of rows) {
      expect(row.field_type).toBe('text');
      expect(typeof row.field_name).toBe('string');
    }
  });

  it('preserves semantic type and select options in field_options', () => {
    const seeds = buildCustomFieldSeeds(seg);
    const compra = seeds.find((r) => r.field_name === 'Compra ou locação');
    expect(compra?.field_options?.semantic).toBe('select');
    expect(compra?.field_options?.options).toEqual(['Compra', 'Locação']);
  });

  it('builds pipeline stages with 0-based positions', () => {
    const stages = buildPipelineStageSeeds(seg);
    expect(stages.map((s) => s.position)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(stages[0].name).toBe('Novo lead');
  });
});
