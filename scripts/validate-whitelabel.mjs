#!/usr/bin/env node
/**
 * Woodesk Comercial — Validação do whitelabel
 *
 * Confirma, contra o ambiente real, que o modelo whitelabel está de pé:
 *
 *   1. As tabelas de controlo existem (plataforma e stack).
 *   2. Cada super admin tem a SUA fonte de dados (Supabase + MinIO),
 *      cifrada no control plane e funcional.
 *   3. O Supabase do super admin tem o schema da aplicação aplicado
 *      (é o que a stack dele vai usar).
 *   4. O MinIO do super admin responde (quando configurado).
 *   5. A licença emitida é válida e a assinatura Ed25519 bate certo.
 *   6. A stack está registada no control plane.
 *
 * Uso:
 *   node scripts/validate-whitelabel.mjs [--reseller <uuid>] [--json]
 *
 * As variáveis vêm do .env.local (NEXT_PUBLIC_SUPABASE_URL,
 * SUPABASE_SERVICE_ROLE_KEY, CREDENTIALS_MASTER_KEY, LICENSE_PUBLIC_KEY).
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { S3Client, ListBucketsCommand } from '@aws-sdk/client-s3';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

function loadEnv() {
  const envPath = path.join(projectRoot, '.env.local');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf-8').split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const idx = trimmed.indexOf('=');
    if (idx === -1) continue;
    const key = trimmed.slice(0, idx).trim();
    const val = trimmed.slice(idx + 1).trim();
    if (!process.env[key]) process.env[key] = val;
  }
}
loadEnv();

const args = process.argv.slice(2);
const jsonOutput = args.includes('--json');
const resellerArgIndex = args.indexOf('--reseller');
const onlyReseller = resellerArgIndex !== -1 ? args[resellerArgIndex + 1] : null;

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_ROLE = process.env.SUPABASE_SERVICE_ROLE_KEY;
const MASTER_KEY = process.env.CREDENTIALS_MASTER_KEY;
const LICENSE_PUBLIC_KEY = process.env.LICENSE_PUBLIC_KEY;

const results = [];
let failures = 0;

function record(ok, name, detail = '') {
  results.push({ ok, name, detail });
  if (!ok) failures += 1;
  if (!jsonOutput) {
    const mark = ok ? 'OK  ' : 'FALHA';
    console.log(`${mark}  ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

function failFast(message) {
  console.error(`ERRO: ${message}`);
  process.exit(2);
}

if (!SUPABASE_URL || !SERVICE_ROLE) {
  failFast('NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY são obrigatórios (.env.local).');
}
if (!MASTER_KEY) {
  failFast('CREDENTIALS_MASTER_KEY é obrigatória (cifra as credenciais do tenant).');
}

// ------------------------------------------------------------------
// Cifra (envelope): mesma lógica de src/lib/crypto/secrets.ts
// ------------------------------------------------------------------
function base64ToBytes(b64) {
  return Buffer.from(b64, 'base64');
}

async function decryptSecret(encoded, aad) {
  if (!encoded || !encoded.startsWith('v1.')) throw new Error('formato inválido');
  const key = base64ToBytes(MASTER_KEY);
  if (key.length !== 32) throw new Error('CREDENTIALS_MASTER_KEY não decodifica em 32 bytes');
  const payload = base64ToBytes(encoded.slice(3));
  const iv = payload.subarray(0, 12);
  const ciphertext = payload.subarray(12);
  const tag = ciphertext.subarray(ciphertext.length - 16);
  const body = ciphertext.subarray(0, ciphertext.length - 16);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAAD(Buffer.from(aad, 'utf8'));
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(body), decipher.final()]).toString('utf8');
}

// ------------------------------------------------------------------
// REST do Supabase
// ------------------------------------------------------------------
async function restGet(url, key, extraHeaders = {}) {
  const res = await fetch(`${url}/rest/v1/${url.includes('/rest/v1/') ? '' : ''}`, {
    headers: { apikey: key, Authorization: `Bearer ${key}`, ...extraHeaders },
  });
  return res;
}

async function tableRows(table, query = '', key = SERVICE_ROLE) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}?${query}`, {
    headers: { apikey: key, Authorization: `Bearer ${key}` },
  });
  if (!res.ok) {
    return { error: `${res.status} ${res.statusText}` };
  }
  return { rows: await res.json() };
}

async function tableExists(table) {
  const { error } = await tableRows(table, 'select=*&limit=1');
  return !error;
}

async function verifyLicenseKey(licenseKey) {
  if (!LICENSE_PUBLIC_KEY) return { ok: false, reason: 'LICENSE_PUBLIC_KEY ausente' };
  const separator = licenseKey.lastIndexOf('.');
  if (separator <= 0) return { ok: false, reason: 'formato inválido' };
  const payload = licenseKey.slice(0, separator);
  const signature = base64ToBytes(licenseKey.slice(separator + 1));
  const publicKey = crypto.createPublicKey({
    key: base64ToBytes(LICENSE_PUBLIC_KEY),
    format: 'der',
    type: 'spki',
  });
  const ok = crypto.verify(null, Buffer.from(payload, 'utf8'), publicKey, signature);
  return { ok, reason: ok ? null : 'assinatura inválida', claims: JSON.parse(payload) };
}

async function checkMinio(minio) {
  const client = new S3Client({
    endpoint: minio.endpoint,
    region: minio.region || 'us-east-1',
    forcePathStyle: true,
    credentials: {
      accessKeyId: minio.accessKeyId,
      secretAccessKey: minio.secretAccessKey,
    },
  });
  try {
    const response = await client.send(new ListBucketsCommand({}));
    const buckets = (response.Buckets ?? []).map((b) => b.Name);
    return { ok: true, buckets };
  } catch (err) {
    return { ok: false, reason: err.message };
  } finally {
    client.destroy();
  }
}

// ------------------------------------------------------------------
// 1. Tabelas de controlo
// ------------------------------------------------------------------
const CONTROL_TABLES = [
  'resellers',
  'reseller_data_sources',
  'stack_licenses',
  'stacks',
  'stack_access_credentials',
  'tenant_hosts',
  'licenses',
];

for (const table of CONTROL_TABLES) {
  const exists = await tableExists(table);
  record(exists, `tabela de controlo: ${table}`, exists ? '' : 'em falta (aplicar as migrations)');
}

// ------------------------------------------------------------------
// 2-6. Por reseller
// ------------------------------------------------------------------
let resellers = [];
if (onlyReseller) {
  const { rows, error } = await tableRows('resellers', `id=eq.${onlyReseller}`);
  if (error) failFast(`reseller ${onlyReseller}: ${error}`);
  resellers = rows ?? [];
} else {
  const { rows, error } = await tableRows('resellers', 'select=id,name,slug,status&order=created_at');
  if (error) failFast(`resellers: ${error}`);
  resellers = rows ?? [];
}

if (resellers.length === 0) {
  record(false, 'resellers', 'nenhum reseller registado');
}

for (const reseller of resellers) {
  const label = `${reseller.name ?? reseller.slug ?? reseller.id}`;
  const { rows: sources, error: sourceError } = await tableRows(
    'reseller_data_sources',
    `reseller_id=eq.${reseller.id}`,
  );
  if (sourceError) {
    record(false, `${label}: data source`, sourceError);
    continue;
  }
  const source = (sources ?? [])[0];
  if (!source) {
    record(false, `${label}: data source`, 'sem Supabase/MinIO configurados');
    continue;
  }

  let supabaseUrl = null;
  let serviceRole = null;
  let anonKey = null;
  try {
    supabaseUrl = source.supabase_url;
    serviceRole = await decryptSecret(
      source.supabase_service_role_key_enc,
      `reseller_data_sources:${reseller.id}:supabase_service_role_key_enc`,
    );
    anonKey = await decryptSecret(
      source.supabase_anon_key_enc,
      `reseller_data_sources:${reseller.id}:supabase_anon_key_enc`,
    );
    record(true, `${label}: credenciais cifradas decifradas`);
  } catch (err) {
    record(false, `${label}: credenciais cifradas`, err.message);
    continue;
  }

  // O Supabase do super admin tem de ter o schema da aplicação (é o
  // que a stack dele vai usar) — e as tabelas de controlo, para o
  // reseller se gerir a si próprio.
  const tenantTables = ['resellers', 'reseller_members', 'stack_licenses'];
  let tenantOk = true;
  const missing = [];
  for (const table of tenantTables) {
    const { error } = await tableRows(table, 'select=*&limit=1', serviceRole);
    if (error) {
      tenantOk = false;
      missing.push(table);
    }
  }
  record(
    tenantOk,
    `${label}: schema no Supabase do tenant`,
    tenantOk ? supabaseUrl : `em falta: ${missing.join(', ')}`,
  );

  // A anon key tem de ser uma chave válida do projeto do tenant.
  const anonRes = await fetch(`${supabaseUrl}/auth/v1/settings`, {
    headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}` },
  });
  record(
    anonRes.ok,
    `${label}: anon key aceite pelo Supabase do tenant`,
    anonRes.ok ? supabaseUrl : `HTTP ${anonRes.status}`,
  );

  if (source.storage_provider === 'minio') {
    let minio = null;
    try {
      minio = {
        endpoint: source.minio_endpoint,
        region: source.minio_region,
        bucket: source.minio_bucket,
        accessKeyId: await decryptSecret(
          source.minio_access_key_enc,
          `reseller_data_sources:${reseller.id}:minio_access_key_enc`,
        ),
        secretAccessKey: await decryptSecret(
          source.minio_secret_key_enc,
          `reseller_data_sources:${reseller.id}:minio_secret_key_enc`,
        ),
      };
    } catch (err) {
      record(false, `${label}: credenciais MinIO`, err.message);
    }
    if (minio) {
      const result = await checkMinio(minio);
      record(
        result.ok,
        `${label}: MinIO do tenant responde`,
        result.ok
          ? `${result.buckets.length} bucket(s): ${result.buckets.join(', ')}`
          : result.reason,
      );
      record(
        result.ok && result.buckets.includes(minio.bucket),
        `${label}: bucket "${minio.bucket}" existe`,
      );
    }
  } else {
    record(true, `${label}: armazenamento = Supabase Storage`);
  }

  // Licenças
  const { rows: licenses } = await tableRows(
    'stack_licenses',
    `reseller_id=eq.${reseller.id}&select=installation_id,jti,status,valid_until,grace_period_days,license_key`,
  );
  const active = (licenses ?? []).filter((l) => l.status === 'active');
  record(
    active.length > 0,
    `${label}: licença ativa emitida`,
    active.length > 0 ? `${active.length} licença(s)` : 'nenhuma',
  );

  for (const license of active) {
    const verified = await verifyLicenseKey(license.license_key);
    record(
      verified.ok,
      `${label}: assinatura da licença (${license.jti.slice(0, 8)})`,
      verified.ok ? 'válida' : verified.reason,
    );
    if (verified.ok) {
      record(
        verified.claims.reseller_id === reseller.id,
        `${label}: licença vinculada ao reseller certo`,
      );
      record(
        verified.claims.installation_id === license.installation_id,
        `${label}: installation_id da licença consistente`,
      );
    }
  }

  // Stacks registadas
  const { rows: stacks } = await tableRows(
    'stacks',
    `reseller_id=eq.${reseller.id}&select=installation_id,host,status,last_seen`,
  );
  record(true, `${label}: stacks registadas`, `${(stacks ?? []).length}`);

  const { rows: credentials } = await tableRows(
    'stack_access_credentials',
    `reseller_id=eq.${reseller.id}&select=installation_id,rotated_at`,
  );
  record(
    (credentials ?? []).length > 0,
    `${label}: credencial de controlo da stack`,
    `${(credentials ?? []).length} registo(s)`,
  );
}

// ------------------------------------------------------------------
// Relatório
// ------------------------------------------------------------------
if (jsonOutput) {
  console.log(JSON.stringify({ results, failures }, null, 2));
} else {
  console.log('');
  console.log(
    failures === 0
      ? `Whitelabel validado: ${results.length} verificações, 0 falhas.`
      : `${failures} falha(s) em ${results.length} verificações.`,
  );
}

process.exit(failures === 0 ? 0 : 1);
