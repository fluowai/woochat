#!/usr/bin/env node
/**
 * Woodesk Comercial — Bundle All Migrations into One SQL Script
 * 
 * Concatena todas as 50 migrações (001 a 050) em um único arquivo SQL
 * autossuficiente e idempotente, pronto para ser colado e executado
 * no SQL Editor do painel do Supabase ou via CLI/psql.
 * 
 * Uso:
 *   node scripts/bundle-migrations.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

const migrationsDir = path.join(projectRoot, 'supabase', 'migrations');
const outputFile = path.join(projectRoot, 'supabase', '000_FULL_DATABASE_SETUP.sql');
const verifyFile = path.join(projectRoot, 'supabase', 'ci', 'verify-schema.sql');

const files = fs.readdirSync(migrationsDir)
  .filter(f => f.endsWith('.sql') && !f.startsWith('000_'))
  .sort();

console.log(`Empacotando ${files.length} migrações...`);

let combinedSql = `-- ============================================================\n`;
combinedSql += `-- WOODESK COMERCIAL (WOOTECH) — SETUP COMPLETO DE BANCO DE DADOS\n`;
combinedSql += `-- Gerado a partir das migrações 001 a 050\n`;
combinedSql += `-- Pode ser executado diretamente no SQL Editor do Supabase\n`;
combinedSql += `-- ============================================================\n\n`;

for (const file of files) {
  combinedSql += `-- ------------------------------------------------------------\n`;
  combinedSql += `-- MIGRATION: ${file}\n`;
  combinedSql += `-- ------------------------------------------------------------\n`;
  const content = fs.readFileSync(path.join(migrationsDir, file), 'utf-8');
  combinedSql += content + '\n\n';
}

if (fs.existsSync(verifyFile)) {
  combinedSql += `-- ------------------------------------------------------------\n`;
  combinedSql += `-- VERIFICAÇÃO FINAL DE ESQUEMA (CI ASSERTIONS)\n`;
  combinedSql += `-- ------------------------------------------------------------\n`;
  const verifyContent = fs.readFileSync(verifyFile, 'utf-8');
  combinedSql += verifyContent + '\n';
}

fs.writeFileSync(outputFile, combinedSql, 'utf-8');
console.log(`✅ Arquivo único gerado com sucesso em:\n   ${outputFile}`);
