/* eslint-disable @typescript-eslint/no-require-imports */
const { createClient } = require('@supabase/supabase-js');
const pg = require('pg');
require('dotenv').config({ path: '.env.local' });

function requiredEnv(name, minLength = 1) {
  const value = process.env[name];
  if (!value || value.trim().length < minLength) {
    console.error(`❌ Variável obrigatória ausente ou inválida: ${name} (defina no .env.local)`);
    process.exit(1);
  }
  return value;
}

const supabaseAdmin = createClient(
  requiredEnv('NEXT_PUBLIC_SUPABASE_URL'),
  requiredEnv('SUPABASE_SERVICE_ROLE_KEY'),
  { auth: { autoRefreshToken: false, persistSession: false } }
);

const testPassword = requiredEnv('TEST_USER_PASSWORD', 12);

const pgClient = new pg.Client({
  connectionString: requiredEnv('DATABASE_URL'),
  ssl: { rejectUnauthorized: false }
});

async function setup() {
  await pgClient.connect();
  console.log('Connected to PG');

  // 1. Create or update admin user
  let adminUser;
  const { data: usersList, error: listErr } = await supabaseAdmin.auth.admin.listUsers();
  if (listErr) throw listErr;
  
  adminUser = usersList.users.find(u => u.email === 'admin@wootech.com.br');
  if (!adminUser) {
    console.log('Creating admin@wootech.com.br...');
    const { data: created, error: createErr } = await supabaseAdmin.auth.admin.createUser({
      email: 'admin@wootech.com.br',
      password: testPassword,
      email_confirm: true,
      user_metadata: { full_name: 'Paulo Wootech Master' }
    });
    if (createErr) throw createErr;
    adminUser = created.user;
    console.log('Created admin:', adminUser.id);
  } else {
    console.log('Updating password for admin@wootech.com.br...');
    const { data: updated, error: updErr } = await supabaseAdmin.auth.admin.updateUserById(adminUser.id, {
      password: testPassword,
      email_confirm: true,
      user_metadata: { full_name: 'Paulo Wootech Master' }
    });
    if (updErr) throw updErr;
    adminUser = updated.user;
    console.log('Updated admin:', adminUser.id);
  }

  // 2. Create or update agent user
  let agentUser = usersList.users.find(u => u.email === 'agente@wootech.com.br');
  if (!agentUser) {
    console.log('Creating agente@wootech.com.br...');
    const { data: created, error: createErr } = await supabaseAdmin.auth.admin.createUser({
      email: 'agente@wootech.com.br',
      password: testPassword,
      email_confirm: true,
      user_metadata: { full_name: 'Agente Atendimento' }
    });
    if (createErr) throw createErr;
    agentUser = created.user;
    console.log('Created agent:', agentUser.id);
  } else {
    const { data: updated, error: updErr } = await supabaseAdmin.auth.admin.updateUserById(agentUser.id, {
      password: testPassword,
      email_confirm: true,
      user_metadata: { full_name: 'Agente Atendimento' }
    });
    if (updErr) throw updErr;
    agentUser = updated.user;
  }

  // 3. Get or create Account
  const accRes = await pgClient.query("SELECT id FROM public.accounts WHERE name = 'Wootech Comercial' LIMIT 1");
  let accountId;
  if (accRes.rows.length === 0) {
    const existing = await pgClient.query('SELECT id FROM public.accounts LIMIT 1');
    if (existing.rows.length > 0) {
      accountId = existing.rows[0].id;
      await pgClient.query("UPDATE public.accounts SET name = 'Wootech Comercial', segment = 'imobiliarias' WHERE id = $1", [accountId]);
      console.log('Renamed account to Wootech Comercial:', accountId);
    } else {
      const ins = await pgClient.query("INSERT INTO public.accounts (name, segment, default_currency) VALUES ('Wootech Comercial', 'imobiliarias', 'BRL') RETURNING id");
      accountId = ins.rows[0].id;
      console.log('Created account:', accountId);
    }
  } else {
    accountId = accRes.rows[0].id;
  }

  // 4. Setup profiles for admin
  await pgClient.query(`
    INSERT INTO public.profiles (user_id, full_name, email, role, account_id, account_role)
    VALUES ($1, 'Paulo Wootech Master', 'admin@wootech.com.br', 'owner', $2, 'owner')
    ON CONFLICT (user_id) DO UPDATE SET
      full_name = EXCLUDED.full_name,
      role = 'owner',
      account_id = $2,
      account_role = 'owner';
  `, [adminUser.id, accountId]);

  // 5. Setup profiles for agent
  await pgClient.query(`
    INSERT INTO public.profiles (user_id, full_name, email, role, account_id, account_role)
    VALUES ($1, 'Agente Atendimento', 'agente@wootech.com.br', 'user', $2, 'agent')
    ON CONFLICT (user_id) DO UPDATE SET
      full_name = EXCLUDED.full_name,
      role = 'user',
      account_id = $2,
      account_role = 'agent';
  `, [agentUser.id, accountId]);

  // 6. Platform Mega Admin
  await pgClient.query(`
    INSERT INTO public.platform_members (user_id, role)
    VALUES ($1, 'mega_admin')
    ON CONFLICT (user_id) DO UPDATE SET role = 'mega_admin';
  `, [adminUser.id]);
  console.log('Admin added to platform_members as mega_admin');

  // 7. Resellers & Reseller Members
  const resRes = await pgClient.query("SELECT id FROM public.resellers WHERE slug = 'wootech-parceiro' LIMIT 1");
  let resellerId;
  if (resRes.rows.length === 0) {
    const ins = await pgClient.query(`
      INSERT INTO public.resellers (name, slug, document, contact_email, status)
      VALUES ('Wootech Parceiro Alpha', 'wootech-parceiro', '12.345.678/0001-90', 'parceiro@wootech.com.br', 'active')
      RETURNING id;
    `);
    resellerId = ins.rows[0].id;
    console.log('Created reseller:', resellerId);
  } else {
    resellerId = resRes.rows[0].id;
  }

  await pgClient.query(`
    INSERT INTO public.reseller_members (reseller_id, user_id, role)
    VALUES ($1, $2, 'super_admin')
    ON CONFLICT (reseller_id, user_id) DO UPDATE SET role = 'super_admin';
  `, [resellerId, adminUser.id]);
  console.log('Admin added to reseller_members as super_admin');

  // Link account to reseller for multi-company visibility
  await pgClient.query("UPDATE public.accounts SET reseller_id = $1 WHERE id = $2", [resellerId, accountId]);

  await pgClient.end();
  console.log('SUCCESS! ALL TIERS CONFIGURED.');
}

setup().catch(err => {
  console.error('SETUP ERROR:', err);
  process.exit(1);
});
