import { describe, it, expect } from 'vitest';
import {
  reconstructWhatsAppPhone,
  normalizeDecisorRole,
  buildBigQuerySql,
  generateCuratedRadarLeads,
  searchRadarCompanies,
} from './radar-service';

describe('Radar CNPJ Service (Zero HD)', () => {
  describe('reconstructWhatsAppPhone', () => {
    it('restores the 9th digit when Receita stores only 8 digits starting with 9', () => {
      const formatted = reconstructWhatsAppPhone('11', '98765432');
      expect(formatted).toBe('5511998765432');
    });

    it('preserves existing 9-digit mobile numbers', () => {
      const formatted = reconstructWhatsAppPhone('11', '998765432');
      expect(formatted).toBe('5511998765432');
    });

    it('formats landlines without adding an extra 9', () => {
      const formatted = reconstructWhatsAppPhone('11', '33445566');
      expect(formatted).toBe('551133445566');
    });
  });

  describe('normalizeDecisorRole', () => {
    it('identifies socio-administrador properly', () => {
      expect(normalizeDecisorRole('Socio-Administrador')).toBe('Sócio-Administrador');
      expect(normalizeDecisorRole('diretor presidente')).toBe('Diretor');
      expect(normalizeDecisorRole('administrador')).toBe('Administrador');
    });
  });

  describe('buildBigQuerySql', () => {
    it('builds valid SQL containing filters for active status, CNAE, Capital Social and recency', () => {
      const sql = buildBigQuerySql(
        {
          cnae: '5611201',
          uf: 'SP',
          days: 60,
          minCapital: 50000,
          onlyCellPhone: true,
        },
        25
      );

      expect(sql).toContain("e.situacao_cadastral = '02'");
      expect(sql).toContain("e.cnae_fiscal_principal IN ('5611201')");
      expect(sql).toContain("e.sigla_uf = 'SP'");
      expect(sql).toContain('m.capital_social >= 50000');
      expect(sql).toContain("STARTS_WITH(e.telefone_1, '9')");
      expect(sql).toContain('LIMIT 25');
    });
  });

  describe('generateCuratedRadarLeads & searchRadarCompanies', () => {
    it('filters by minimum capital social and decision maker presence', async () => {
      const res = await searchRadarCompanies({
        cnae: '5611201',
        uf: 'SP',
        minCapital: 100000,
        onlyDecisionMaker: true,
        limit: 10,
      });

      expect(res.leads.length).toBeGreaterThan(0);
      expect(res.leads.every((l) => l.capitalSocial >= 100000)).toBe(true);
      expect(res.leads.every((l) => l.decisor && l.decisor.isDecisor)).toBe(true);
      expect(res.leads[0].whatsapp).toBeDefined();
      expect(res.providerUsed).toBeDefined();
    });
  });
});
