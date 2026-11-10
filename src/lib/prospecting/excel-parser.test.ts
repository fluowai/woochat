import { describe, it, expect } from 'vitest';
import * as XLSX from 'xlsx';
import { parseSpreadsheetBuffer } from './excel-parser';

describe('Excel and Spreadsheet Parser Service', () => {
  it('parses valid XLSX buffer and maps Portuguese column headers', () => {
    // Generate an in-memory XLSX workbook
    const wsData = [
      ['Nome do Contato', 'Empresa', 'Telefone', 'E-mail', 'Cidade', 'UF', 'Tags'],
      ['João Silva', 'Silva Advogados', '11988887777', 'joao@silva.adv.br', 'São Paulo', 'SP', 'Jurídico, Tier A'],
      ['Maria Souza', 'Clínica Sorriso', '21977776666', 'maria@sorriso.com', 'Rio de Janeiro', 'RJ', 'Saúde'],
    ];

    const ws = XLSX.utils.aoa_to_sheet(wsData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Leads');
    const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

    const result = parseSpreadsheetBuffer(buffer);

    expect(result.totalRows).toBe(2);
    expect(result.validRows).toBe(2);
    expect(result.rows[0].name).toBe('João Silva');
    expect(result.rows[0].tradeName).toBe('Silva Advogados');
    expect(result.rows[0].phoneNormalized).toBe('11988887777');
    expect(result.rows[0].tags).toEqual(['Jurídico', 'Tier A']);
    expect(result.rows[1].name).toBe('Maria Souza');
    expect(result.rows[1].city).toBe('Rio de Janeiro');
  });

  it('handles empty sheets gracefully', () => {
    const ws = XLSX.utils.aoa_to_sheet([]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Vazia');
    const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

    const result = parseSpreadsheetBuffer(buffer);
    expect(result.totalRows).toBe(0);
    expect(result.rows).toHaveLength(0);
  });
});
