#!/usr/bin/env node
/**
 * Woodesk Comercial — Database Migration Runner
 * 
 * Executa todas as migrações (001 a 050) no banco de dados PostgreSQL do Supabase
 * e roda as verificações de integridade de esquema em `supabase/ci/verify-schema.sql`.
 * 
 * Uso:
 *   node scripts/migrate.mjs
 *   ou
 *   npm run db:migrate
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

// 1. Carregar variáveis de ambiente de .env.local se existirem
function loadEnv() {
  const envPath = path.join(projectRoot, '.env.local');
  if (fs.existsSync(envPath)) {
    const lines = fs.readFileSync(envPath, 'utf-8').split('\n');
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const idx = trimmed.indexOf('=');
      if (idx !== -1) {
        const key = trimmed.slice(0, idx).trim();
        const val = trimmed.slice(idx + 1).trim();
        if (!process.env[key]) {
          process.env[key] = val;
        }
      }
    }
  }
}

loadEnv();

const cliArgs = process.argv.slice(2);

function printHelp() {
  console.log(`Woodesk Comercial — Database Migration Runner

Uso:
  node scripts/migrate.mjs [--url <postgres_url>]
  npm run db:migrate -- [--url <postgres_url>]

Opções:
  --url <postgres_url>  Connection string PostgreSQL a utilizar
                         (tem prioridade sobre DATABASE_URL)
  -h, --help            Mostra esta ajuda

TLS: verificação do certificado é obrigatória por padrão. Para desenvolvimento
local com um certificado autoassinado, defina MIGRATIONS_ALLOW_INSECURE_TLS=true.
`);
}

if (cliArgs.includes('-h') || cliArgs.includes('--help')) {
  printHelp();
  process.exit(0);
}

function readUrlFlag(args) {
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--url') {
      const value = args[i + 1];
      if (!value || value.startsWith('--')) {
        console.error('❌ A flag --url exige um valor: --url <postgres_url>');
        process.exit(1);
      }
      return value;
    }
    if (arg.startsWith('--url=')) {
      const value = arg.slice('--url='.length);
      if (!value) {
        console.error('❌ A flag --url exige um valor: --url <postgres_url>');
        process.exit(1);
      }
      return value;
    }
  }
  return null;
}

const urlFromFlag = readUrlFlag(cliArgs);

// 2. Gerar arquivo consolidado 000_FULL_DATABASE_SETUP.sql
function generateCombinedSql() {
  const migrationsDir = path.join(projectRoot, 'supabase', 'migrations');
  const outputFile = path.join(projectRoot, 'supabase', '000_FULL_DATABASE_SETUP.sql');
  const verifyFile = path.join(projectRoot, 'supabase', 'ci', 'verify-schema.sql');

  const files = fs.readdirSync(migrationsDir)
    .filter(f => f.endsWith('.sql') && !f.startsWith('000_'))
    .sort();

  let combined = `-- ============================================================\n`;
  combined += `-- WOODESK COMERCIAL (WOOTECH) — SETUP COMPLETO DE BANCO DE DADOS\n`;
  combined += `-- Gerado a partir das migrações 001 a 069+\n`;
  combined += `-- Pode ser colado e executado diretamente no SQL Editor do Supabase\n`;
  combined += `-- ============================================================\n\n`;

  for (const file of files) {
    combined += `-- ------------------------------------------------------------\n`;
    combined += `-- MIGRATION: ${file}\n`;
    combined += `-- ------------------------------------------------------------\n`;
    combined += fs.readFileSync(path.join(migrationsDir, file), 'utf-8') + '\n\n';
  }

  if (fs.existsSync(verifyFile)) {
    combined += `-- ------------------------------------------------------------\n`;
    combined += `-- VERIFICAÇÃO FINAL DE ESQUEMA (CI ASSERTIONS)\n`;
    combined += `-- ------------------------------------------------------------\n`;
    combined += fs.readFileSync(verifyFile, 'utf-8') + '\n';
  }

  fs.writeFileSync(outputFile, combined, 'utf-8');
  console.log(`📦 Arquivo SQL unificado gerado em:\n   ${outputFile}\n`);
  return files;
}

const dbUrl = urlFromFlag || process.env.DATABASE_URL;

if (!dbUrl) {
  console.error('❌ DATABASE_URL não definida. Configure DATABASE_URL no .env.local ou use a flag --url <postgres_url>.');
  process.exit(1);
}

console.log('='.repeat(65));
console.log('🚀 Woodesk Comercial — Executando Migrações do Banco de Dados');
console.log('='.repeat(65));

const files = generateCombinedSql();

// 3. Carregar 'pg' (nunca instalar dependências em runtime)
async function getPgClient() {
  try {
    const pg = await import('pg');
    return pg.default || pg;
  } catch {
    throw new Error('Dependência "pg" ausente. Instale manualmente com: npm install --save-dev pg');
  }
}

const allowInsecureTls = process.env.MIGRATIONS_ALLOW_INSECURE_TLS === 'true';
if (allowInsecureTls) {
  console.warn('⚠️ MIGRATIONS_ALLOW_INSECURE_TLS=true — a verificação do certificado TLS está DESATIVADA (uso exclusivo em dev).');
}

async function run() {
  let pg;
  try {
    pg = await getPgClient();
  } catch (err) {
    console.error(`\n❌ ${err.message}`);
    process.exit(1);
  }
  const { Client } = pg;

  // Lista de URLs para tentar (pooler porta 6543 -> pooler porta 5432 sessão)
  const candidateUrls = [
    dbUrl,
    dbUrl.includes(':6543/') ? dbUrl.replace(':6543/', ':5432/') : dbUrl
  ].filter((v, idx, arr) => arr.indexOf(v) === idx);

  let client = null;
  let connected = false;
  let lastError = null;

  for (const url of candidateUrls) {
    console.log(`📌 Tentando conectar a: ${url.replace(/:[^:@]+@/, ':****@')}...`);
    try {
      client = new Client({
        connectionString: url,
        ssl: { rejectUnauthorized: !allowInsecureTls },
        connectionTimeoutMillis: 10000
      });
      await client.connect();
      console.log('✅ Conexão estabelecida com sucesso com o PostgreSQL (Supabase)!\n');
      connected = true;
      break;
    } catch (connErr) {
      lastError = connErr;
      console.log(`⚠️ Falha ao conectar nesta porta (${connErr.message}). Tentando alternativa...`);
      if (client) {
        try { await client.end(); } catch {}
      }
    }
  }

  if (!connected) {
    console.error('\n❌ Não foi possível conectar diretamente ao PostgreSQL.');
    console.error(`Erro detalhado: ${lastError?.message}`);
    console.log('\n💡 DICA DE SUPORTE:');
    console.log('Você pode rodar as migrações instantaneamente pelo painel do Supabase:');
    console.log('1. Abra: https://supabase.com/dashboard/project/tmcwacoaxkjfmlilmolz/sql/new');
    console.log('2. Abra o arquivo gerado: supabase/migrations/000_FULL_DATABASE_SETUP.sql');
    console.log('3. Cole o conteúdo no SQL Editor e clique em "Run".');
    process.exit(1);
  }

  try {
    // Cria tabela de rastreamento de migrações se não existir
    await client.query(`
      CREATE TABLE IF NOT EXISTS public._woodesk_migrations (
        id SERIAL PRIMARY KEY,
        filename TEXT NOT NULL UNIQUE,
        applied_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    // Busca migrações já executadas
    const res = await client.query('SELECT filename FROM public._woodesk_migrations');
    const appliedSet = new Set(res.rows.map(r => r.filename));

    const migrationsDir = path.join(projectRoot, 'supabase', 'migrations');
    console.log(`Encontrados ${files.length} arquivos de migração.\n`);

    let appliedCount = 0;
    for (const file of files) {
      if (appliedSet.has(file)) {
        console.log(`⏩ [Já aplicada] ${file}`);
        continue;
      }

      console.log(`⏳ [Aplicando]   ${file}...`);
      const rawSql = fs.readFileSync(path.join(migrationsDir, file), 'utf-8');
      const sql = rawSql.replace(/^\uFEFF/, '');

      try {
        // O arquivo e o seu registro são atômicos: se qualquer declaração
        // falhar, o ROLLBACK desfaz tudo e a migração não fica marcada.
        await client.query('BEGIN');
        await client.query(sql);
        await client.query(
          'INSERT INTO public._woodesk_migrations (filename) VALUES ($1)',
          [file]
        );
        await client.query('COMMIT');
        console.log(`✅ [Sucesso]     ${file}`);
        appliedCount++;
      } catch (sqlErr) {
        try {
          await client.query('ROLLBACK');
        } catch (rollbackErr) {
          console.error(`⚠️ Falha ao reverter a transação de ${file}: ${rollbackErr.message}`);
        }
        console.error(`\n❌ Falha na migração ${file}:`);
        console.error(sqlErr.message);
        throw sqlErr;
      }
    }

    console.log(`\n🎉 Migrações concluídas! (${appliedCount} novas migrações aplicadas)`);

    // Executa verificação de integridade do esquema
    const verifyFile = path.join(projectRoot, 'supabase', 'ci', 'verify-schema.sql');
    if (fs.existsSync(verifyFile)) {
      console.log('\n🔍 Validando integridade do esquema (verify-schema.sql)...');
      const verifySql = fs.readFileSync(verifyFile, 'utf-8');
      await client.query(verifySql);
      console.log('✅ Validação do esquema passou com 100% de sucesso!');
    }

    console.log('\n' + '='.repeat(65));
    console.log('✨ O banco de dados Woodesk Comercial está pronto para uso!');
    console.log('='.repeat(65));
  } catch (err) {
    console.error('\n❌ Erro durante a execução das migrações:', err.message);
    process.exit(1);
  } finally {
    if (client) {
      await client.end();
    }
  }
}

run();
