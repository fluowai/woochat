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

function normalizeHeader(h: string): string {
  return (h || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '')
    .trim();
}

export function parseSpreadsheetBuffer(buffer: Buffer | ArrayBuffer): ParseResult {
  const workbook = XLSX.read(buffer, { type: 'buffer' });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error('A planilha está vazia ou não contém abas.');
  }

  const sheet = workbook.Sheets[firstSheetName];
  const rawJson = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });

  if (rawJson.length === 0) {
    return { rows: [], totalRows: 0, validRows: 0, invalidRows: 0, detectedColumns: [] };
  }

  const detectedColumns = Object.keys(rawJson[0]);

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

  for (const item of rawJson) {
    const rawName = String(item[colMap['name']] || item[colMap['company']] || '').trim();
    const rawPhone = String(item[colMap['phone']] || '').trim();
    const rawEmail = String(item[colMap['email']] || '').trim();
    const rawCompany = String(item[colMap['company']] || '').trim();
    const rawCnpj = String(item[colMap['cnpj']] || '').trim();
    const rawCity = String(item[colMap['city']] || '').trim();
    const rawState = String(item[colMap['state']] || '').trim();
    const rawWebsite = String(item[colMap['website']] || '').trim();
    const rawTags = String(item[colMap['tags']] || '').trim();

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
      ? rawTags.split(/[,;|]/).map((t) => t.trim()).filter(Boolean)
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
    totalRows: rawJson.length,
    validRows: validCount,
    invalidRows: invalidCount,
    detectedColumns,
  };
}
