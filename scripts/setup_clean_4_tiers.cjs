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

const pgClient = new pg.Client({
  connectionString: requiredEnv('DATABASE_URL'),
  ssl: { rejectUnauthorized: false }
});

const DEFAULT_PASSWORD = requiredEnv('TEST_USER_PASSWORD', 12);

const TIER_USERS = [
  {
    key: 'mega',
    tier: '1. Mega Admin (Proprietário Global da Plataforma)',
    email: 'megaadmin@wootech.com.br',
    password: DEFAULT_PASSWORD,
    fullName: 'Mega Admin Global',
    targetLanding: '/platform',
    isMegaAdmin: true,
    isSuperAdmin: false,
    accountRole: 'owner',
    tenantAccount: 'matriz',
  },
  {
    key: 'super',
    tier: '2. Super Admin (Revendedor Parceiro)',
    email: 'superadmin@wootech.com.br',
    password: DEFAULT_PASSWORD,
    fullName: 'Super Admin Revenda',
    targetLanding: '/reseller',
    isMegaAdmin: false,
    isSuperAdmin: true,
    accountRole: 'owner',
    tenantAccount: 'matriz',
  },
  {
    key: 'admin',
    tier: '3. Admin da Empresa (Administrador Local / Tenant)',
    email: 'admin.empresa@wootech.com.br',
    password: DEFAULT_PASSWORD,
    fullName: 'Carlos Administrador Empresa',
    targetLanding: '/admin',
    isMegaAdmin: false,
    isSuperAdmin: false,
    accountRole: 'owner',
    tenantAccount: 'cliente',
  },
  {
    key: 'agent',
    tier: '4. Usuário Operacional (Agente de Atendimento)',
    email: 'agente@wootech.com.br',
    password: DEFAULT_PASSWORD,
    fullName: 'Mariana Agente Comercial',
    targetLanding: '/inbox',
    isMegaAdmin: false,
    isSuperAdmin: false,
    accountRole: 'agent',
    tenantAccount: 'cliente',
  },
];

async function getOrCreateAuthUser(email, password, fullName) {
  const { data: usersList, error: listErr } = await supabaseAdmin.auth.admin.listUsers();
  if (listErr) throw listErr;

  const existing = usersList.users.find(u => u.email.toLowerCase() === email.toLowerCase());
  if (existing) {
    const { data: updated, error: updErr } = await supabaseAdmin.auth.admin.updateUserById(existing.id, {
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName }
    });
    if (updErr) throw updErr;
    return updated.user;
  } else {
    const { data: created, error: createErr } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName }
    });
    if (createErr) throw createErr;
    return created.user;
  }
}

async function run() {
  await pgClient.connect();
  console.log('✅ Conectado ao banco de dados Supabase');

  // 1. Criar/atualizar todos os 4 usuários no Supabase Auth primeiro
  const userMap = {};
  for (const config of TIER_USERS) {
    const user = await getOrCreateAuthUser(config.email, config.password, config.fullName);
    userMap[config.key] = user;
    console.log(`👤 Auth user [${config.key}]: ${config.email} -> ${user.id}`);
  }

  // 2. Garantir existência da revenda parceira
  const resellerRes = await pgClient.query("SELECT id FROM public.resellers WHERE slug = 'wootech-parceiro' LIMIT 1");
  let resellerId;
  if (resellerRes.rows.length === 0) {
    const ins = await pgClient.query(`
      INSERT INTO public.resellers (name, slug, document, contact_email, status)
      VALUES ('Wootech Parceiro Alpha', 'wootech-parceiro', '12.345.678/0001-90', 'superadmin@wootech.com.br', 'active')
      RETURNING id;
    `);
    resellerId = ins.rows[0].id;
  } else {
    resellerId = resellerRes.rows[0].id;
  }
  console.log('🏢 Revenda Parceira ID:', resellerId);

  // 3. Obter ou atualizar a Conta Matriz (Super Admin)
  const matrizRes = await pgClient.query("SELECT id FROM public.accounts WHERE owner_user_id = $1 LIMIT 1", [userMap.super.id]);
  let matrizAccountId;
  if (matrizRes.rows.length > 0) {
    matrizAccountId = matrizRes.rows[0].id;
    await pgClient.query("UPDATE public.accounts SET name = 'Wootech Operações Matriz', reseller_id = $1, segment = 'generico' WHERE id = $2", [resellerId, matrizAccountId]);
  } else {
    const ins = await pgClient.query(`
      INSERT INTO public.accounts (name, owner_user_id, segment, default_currency, reseller_id)
      VALUES ('Wootech Operações Matriz', $1, 'generico', 'BRL', $2)
      RETURNING id;
    `, [userMap.super.id, resellerId]);
    matrizAccountId = ins.rows[0].id;
  }

  // 4. Obter ou atualizar a Conta Cliente (Admin da Empresa)
  const clienteRes = await pgClient.query("SELECT id FROM public.accounts WHERE owner_user_id = $1 LIMIT 1", [userMap.admin.id]);
  let clienteAccountId;
  if (clienteRes.rows.length > 0) {
    clienteAccountId = clienteRes.rows[0].id;
    await pgClient.query("UPDATE public.accounts SET name = 'Empresa Prime Soluções', reseller_id = $1, segment = 'imobiliarias' WHERE id = $2", [resellerId, clienteAccountId]);
  } else {
    const ins = await pgClient.query(`
      INSERT INTO public.accounts (name, owner_user_id, segment, default_currency, reseller_id)
      VALUES ('Empresa Prime Soluções', $1, 'imobiliarias', 'BRL', $2)
      RETURNING id;
    `, [userMap.admin.id, resellerId]);
    clienteAccountId = ins.rows[0].id;
  }

  console.log('🏢 Conta Matriz ID:', matrizAccountId);
  console.log('🏢 Conta Cliente ID:', clienteAccountId);

  // 5. Configurar perfis e permissões estritas para cada usuário
  const results = [];

  for (const config of TIER_USERS) {
    const authUser = userMap[config.key];
    const targetAccountId = config.tenantAccount === 'matriz' ? matrizAccountId : clienteAccountId;

    // Atualizar / Criar Profile
    await pgClient.query(`
      INSERT INTO public.profiles (user_id, full_name, email, role, account_id, account_role)
      VALUES ($1, $2, $3, $4, $5, $6)
      ON CONFLICT (user_id) DO UPDATE SET
        full_name = EXCLUDED.full_name,
        email = EXCLUDED.email,
        role = EXCLUDED.role,
        account_id = EXCLUDED.account_id,
        account_role = EXCLUDED.account_role;
    `, [
      authUser.id,
      config.fullName,
      config.email,
      config.accountRole === 'agent' ? 'user' : 'owner',
      targetAccountId,
      config.accountRole,
    ]);

    // Tratar Mega Admin (APENAS megaadmin possui acesso a platform_members)
    if (config.isMegaAdmin) {
      await pgClient.query(`
        INSERT INTO public.platform_members (user_id, role)
        VALUES ($1, 'mega_admin')
        ON CONFLICT (user_id) DO UPDATE SET role = 'mega_admin';
      `, [authUser.id]);
    } else {
      await pgClient.query('DELETE FROM public.platform_members WHERE user_id = $1', [authUser.id]);
    }

    // Tratar Super Admin (APENAS superadmin possui acesso a reseller_members)
    if (config.isSuperAdmin) {
      await pgClient.query(`
        INSERT INTO public.reseller_members (reseller_id, user_id, role)
        VALUES ($1, $2, 'super_admin')
        ON CONFLICT (reseller_id, user_id) DO UPDATE SET role = 'super_admin';
      `, [resellerId, authUser.id]);
    } else {
      await pgClient.query('DELETE FROM public.reseller_members WHERE user_id = $1', [authUser.id]);
    }

    results.push({
      Nível: config.tier.split(' ')[1] + ' ' + config.tier.split(' ')[2],
      Email: config.email,
      Senha: 'definida via TEST_USER_PASSWORD',
      Rota_Inicial: config.targetLanding,
      Empresa: config.tenantAccount === 'matriz' ? 'Wootech Operações Matriz' : 'Empresa Prime Soluções',
    });
  }

  // Também manter fluowai@gmail.com como Mega Admin adicional para segurança de acesso
  const fluoUser = (await supabaseAdmin.auth.admin.listUsers()).data.users.find(u => u.email === 'fluowai@gmail.com');
  if (fluoUser) {
    await pgClient.query(`
      INSERT INTO public.platform_members (user_id, role)
      VALUES ($1, 'mega_admin')
      ON CONFLICT (user_id) DO UPDATE SET role = 'mega_admin';
    `, [fluoUser.id]);
    await pgClient.query('DELETE FROM public.reseller_members WHERE user_id = $1', [fluoUser.id]);
  }

  // Remover admin@wootech.com.br de platform_members e reseller_members para evitar confusão com os usuários limpos
  const oldAdminUser = (await supabaseAdmin.auth.admin.listUsers()).data.users.find(u => u.email === 'admin@wootech.com.br');
  if (oldAdminUser) {
    await pgClient.query('DELETE FROM public.platform_members WHERE user_id = $1', [oldAdminUser.id]);
    await pgClient.query('DELETE FROM public.reseller_members WHERE user_id = $1', [oldAdminUser.id]);
  }

  await pgClient.end();

  console.log('\n=============================================================');
  console.log('🎉 4 NÍVEIS HIERÁRQUICOS CONFIGURADOS COM SUCESSO E ISOLADOS:');
  console.log('=============================================================\n');
  console.table(results);
}

run().catch((err) => {
  console.error('❌ ERRO:', err);
  process.exit(1);
});
