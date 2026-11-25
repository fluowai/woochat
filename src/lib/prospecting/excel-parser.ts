import * as XLSX from 'xlsx';
import { normalizePhone } from '@/lib/whatsapp/phone-utils';

export interface ParsedLeadRow {
  name: string;
  tradeName?: string;
  legalName?: string;
  phone?: string;
  phoneNormalized?: string;
  email?: string;
  cnpj?: string;
  city?: string;
  state?: string;
  website?: string;
  tags: string[];
  rawRow: Record<string, unknown>;
}

export interface ParseResult {
  rows: ParsedLeadRow[];
  totalRows: number;
  validRows: number;
  invalidRows: number;
  detectedColumns: string[];
}

const MAX_ROWS = 5000;
const MAX_COLUMNS = 100;
const MAX_CELLS = MAX_ROWS * MAX_COLUMNS;
const MAX_TEXT_LENGTH = 2000;
const BLOCKED_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const SAFE_KEY = /^[\p{L}\p{N} _.,/@()'-]{1,200}$/u;

function normalizeHeader(h: string): string {
  return (h || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '')
    .trim();
}

function safePrimitive(value: unknown): string | number | boolean | null {
  if (typeof value === 'string') return value.slice(0, MAX_TEXT_LENGTH);
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'boolean') return value;
  return null;
}

function primitiveText(value: unknown): string {
  const safe = safePrimitive(value);
  return safe === null ? '' : String(safe);
}

function copyPrimitiveRecord(record: Record<string, unknown>): Record<string, unknown> {
  const copy: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(record)) {
    if (BLOCKED_KEYS.has(key) || !SAFE_KEY.test(key)) continue;
    copy[key] = safePrimitive(value);
  }
  return copy;
}

export function parseSpreadsheetBuffer(buffer: Buffer | ArrayBuffer): ParseResult {
  const workbook = XLSX.read(buffer, {
    type: 'buffer',
    sheetRows: MAX_ROWS + 2,
    cellDates: false,
    cellFormula: false,
    cellHTML: false,
    cellStyles: false,
  });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error('A planilha está vazia ou não contém abas.');
  }

  const sheet = workbook.Sheets[firstSheetName];
  if (sheet['!ref']) {
    const range = XLSX.utils.decode_range(sheet['!ref']);
    if (range.e.r + 1 > MAX_ROWS + 1) {
      throw new Error(`A planilha excede o limite de ${MAX_ROWS} linhas.`);
    }
    if (range.e.c + 1 > MAX_COLUMNS) {
      throw new Error(`A planilha excede o limite de ${MAX_COLUMNS} colunas.`);
    }
  }

  const rawJson = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: '',
    raw: true,
  });

  if (rawJson.length > MAX_ROWS) {
    throw new Error(`A planilha excede o limite de ${MAX_ROWS} linhas.`);
  }
  if (rawJson.length === 0) {
    return { rows: [], totalRows: 0, validRows: 0, invalidRows: 0, detectedColumns: [] };
  }

  const safeRows = rawJson.map(copyPrimitiveRecord);
  const cellCount = safeRows.reduce((total, row) => total + Object.keys(row).length, 0);
  if (cellCount > MAX_CELLS) {
    throw new Error(`A planilha excede o limite de ${MAX_CELLS} células.`);
  }

  const detectedColumns = Object.keys(safeRows[0]);

  // Column mapping heuristics
  const colMap: Record<string, string> = {};
  for (const rawCol of detectedColumns) {
    const norm = normalizeHeader(rawCol);
    if (/^(nome|name|contato|responsavel|cliente|lead|titular)/.test(norm)) {
      colMap['name'] = rawCol;
    } else if (/^(empresa|razaosocial|nomefantasia|estabelecimento|company)/.test(norm)) {
      colMap['company'] = rawCol;
    } else if (/^(telefone|phone|celular|whatsapp|fone|tel|cel)/.test(norm)) {
      colMap['phone'] = rawCol;
    } else if (/^(email|mail|correio)/.test(norm)) {
      colMap['email'] = rawCol;
    } else if (/^(cnpj|cpfcnpj|documento)/.test(norm)) {
      colMap['cnpj'] = rawCol;
    } else if (/^(cidade|municipio|city)/.test(norm)) {
      colMap['city'] = rawCol;
    } else if (/^(estado|uf|state)/.test(norm)) {
      colMap['state'] = rawCol;
    } else if (/^(site|website|url|homepage)/.test(norm)) {
      colMap['website'] = rawCol;
    } else if (/^(tag|tags|etiquetas|segmento|categoria)/.test(norm)) {
      colMap['tags'] = rawCol;
    }
  }

  const rows: ParsedLeadRow[] = [];
  let validCount = 0;
  let invalidCount = 0;

  for (const item of safeRows) {
    const rawName = primitiveText(item[colMap['name']] ?? item[colMap['company']]).trim();
    const rawPhone = primitiveText(item[colMap['phone']]).trim();
    const rawEmail = primitiveText(item[colMap['email']]).trim();
    const rawCompany = primitiveText(item[colMap['company']]).trim();
    const rawCnpj = primitiveText(item[colMap['cnpj']]).trim();
    const rawCity = primitiveText(item[colMap['city']]).trim();
    const rawState = primitiveText(item[colMap['state']]).trim();
    const rawWebsite = primitiveText(item[colMap['website']]).trim();
    const rawTags = primitiveText(item[colMap['tags']]).trim();

    // Must have at least a name or company, and at least one contact channel (phone or email)
    if (!rawName && !rawCompany) {
      invalidCount++;
      continue;
    }

    let phoneNormalized: string | undefined;
    if (rawPhone) {
      try {
        const cleanDigits = rawPhone.replace(/\D/g, '');
        if (cleanDigits.length >= 8) {
          phoneNormalized = normalizePhone(cleanDigits);
        }
      } catch {
        phoneNormalized = undefined;
      }
    }

    const tagsArray = rawTags
      ? rawTags.split(/[,;|]/).map((t) => t.trim()).filter(Boolean).slice(0, 20)
      : [];

    rows.push({
      name: rawName || rawCompany,
      tradeName: rawCompany || rawName,
      legalName: rawCompany || undefined,
      phone: rawPhone || undefined,
      phoneNormalized,
      email: rawEmail || undefined,
      cnpj: rawCnpj.replace(/[^0-9A-Za-z]/g, '').toUpperCase() || undefined,
      city: rawCity || undefined,
      state: rawState || undefined,
      website: rawWebsite || undefined,
      tags: tagsArray,
      rawRow: item,
    });

    validCount++;
  }

  return {
    rows,
    totalRows: safeRows.length,
    validRows: validCount,
    invalidRows: invalidCount,
    detectedColumns,
  };
}
