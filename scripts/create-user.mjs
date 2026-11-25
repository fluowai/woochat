#!/usr/bin/env node
/**
 * Woodesk Comercial — Criação / Provisionamento de Usuário Administrador
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import pg from 'pg';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

// 1. Carregar .env.local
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

function requiredEnv(name, minLength = 1) {
  const value = process.env[name];
  if (!value || value.trim().length < minLength) {
    console.error(`❌ Variável obrigatória ausente ou inválida: ${name} (defina no .env.local)`);
    process.exit(1);
  }
  return value;
}

const supabaseUrl = requiredEnv('NEXT_PUBLIC_SUPABASE_URL');
const serviceRoleKey = requiredEnv('SUPABASE_SERVICE_ROLE_KEY');
const dbUrl = requiredEnv('DATABASE_URL');

const targetEmail = process.argv[2] || 'opauloargolo@gmail.com';
const targetPassword = requiredEnv('NEW_USER_PASSWORD', 12);
const targetName = process.argv[4] || 'Paulo Argolo';

async function main() {
  console.log('='.repeat(65));
  console.log('🚀 Woodesk Comercial — Provisionamento de Usuário');
  console.log('='.repeat(65));
  console.log(`📧 Email: ${targetEmail}`);
  console.log(`👤 Nome:  ${targetName}`);

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false
    }
  });

  // 1. Verificar se o usuário já existe
  const { data: userList, error: listError } = await supabase.auth.admin.listUsers();
  if (listError) {
    console.error('❌ Erro ao listar usuários no Supabase:', listError.message);
    process.exit(1);
  }

  let user = userList.users.find(u => u.email?.toLowerCase() === targetEmail.toLowerCase());

  if (user) {
    console.log(`ℹ️ Usuário já existente encontrado (ID: ${user.id}). Atualizando senha e confirmação...`);
    const { data: updated, error: updateError } = await supabase.auth.admin.updateUserById(user.id, {
      password: targetPassword,
      email_confirm: true,
      user_metadata: { full_name: targetName }
    });
    if (updateError) {
      console.error('❌ Erro ao atualizar usuário:', updateError.message);
      process.exit(1);
    }
    user = updated.user;
    console.log('✅ Senha e dados de usuário atualizados com sucesso!');
  } else {
    console.log('🆕 Criando novo usuário no Supabase Auth...');
    const { data: created, error: createError } = await supabase.auth.admin.createUser({
      email: targetEmail,
      password: targetPassword,
      email_confirm: true,
      user_metadata: { full_name: targetName }
    });
    if (createError) {
      console.error('❌ Erro ao criar usuário:', createError.message);
      process.exit(1);
    }
    user = created.user;
    console.log(`✅ Usuário criado com sucesso no Auth! (ID: ${user.id})`);
  }

  // 2. Conectar ao banco via pg para garantir registros de profile, account, mega_admin e subscription
  const { Client } = pg;
  const client = new Client({
    connectionString: dbUrl,
    ssl: { rejectUnauthorized: false }
  });

  try {
    await client.connect();
    console.log('🔗 Conectado ao PostgreSQL para configurar permissões de plataforma...');

    // Garantir Account
    const accRes = await client.query(
      `SELECT id FROM public.accounts WHERE owner_user_id = $1 LIMIT 1`,
      [user.id]
    );

    let accountId;
    if (accRes.rows.length > 0) {
      accountId = accRes.rows[0].id;
    } else {
      const newAcc = await client.query(
        `INSERT INTO public.accounts (name, owner_user_id) VALUES ($1, $2) RETURNING id`,
        [`Conta ${targetName}`, user.id]
      );
      accountId = newAcc.rows[0].id;
      console.log(`✅ Nova conta criada: ${accountId}`);
    }

    // Garantir Profile
    await client.query(
      `INSERT INTO public.profiles (user_id, full_name, email, account_id, account_role)
       VALUES ($1, $2, $3, $4, 'owner')
       ON CONFLICT (user_id) DO UPDATE
       SET full_name = EXCLUDED.full_name,
           email = EXCLUDED.email,
           account_id = COALESCE(public.profiles.account_id, EXCLUDED.account_id),
           account_role = 'owner'`,
      [user.id, targetName, targetEmail, accountId]
    );
    console.log('✅ Perfil (profiles) verificado e associado como OWNER.');

    // Garantir Mega Admin em platform_members
    await client.query(
      `INSERT INTO public.platform_members (user_id, role)
       VALUES ($1, 'mega_admin')
       ON CONFLICT (user_id) DO UPDATE SET role = 'mega_admin'`,
      [user.id]
    );
    console.log('👑 Permissão de Super Administrador (platform_members: mega_admin) concedida!');

    // Garantir Assinatura do Plano Enterprise
    const planRes = await client.query(
      `SELECT id FROM public.plans WHERE code = 'enterprise' LIMIT 1`
    );
    if (planRes.rows.length > 0) {
      const enterprisePlanId = planRes.rows[0].id;
      await client.query(
        `INSERT INTO public.subscriptions (account_id, plan_id, status)
         VALUES ($1, $2, 'active')
         ON CONFLICT (account_id) DO UPDATE
         SET plan_id = EXCLUDED.plan_id, status = 'active'`,
        [accountId, enterprisePlanId]
      );
      console.log('💎 Assinatura Plano Enterprise ativada com limites máximos!');
    }

    console.log('='.repeat(65));
    console.log('🎉 USUÁRIO CONFIGURADO E PRONTO PARA LOGIN!');
    console.log('='.repeat(65));
    console.log(`URL de Login: http://localhost:3000/login`);
    console.log(`Email:        ${targetEmail}`);
    console.log('Senha:        definida via NEW_USER_PASSWORD');
    console.log(`Perfil:       Owner + Mega Admin (Super Admin da Plataforma)`);
    console.log('='.repeat(65));
  } catch (dbErr) {
    console.error('⚠️ Aviso ao configurar permissões adicionais no banco:', dbErr.message);
  } finally {
    await client.end();
  }
}

main();
