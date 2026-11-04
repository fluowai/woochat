/**
 * Idempotently associates the existing master account with the platform role.
 * This never creates a user and never changes a password.
 *
 * Usage:
 *   node scripts/promote-master-admin.mjs [email]
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const envPath = path.join(root, ".env.local");

if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const separator = trimmed.indexOf("=");
    if (separator > 0) {
      const key = trimmed.slice(0, separator).trim();
      const value = trimmed.slice(separator + 1).trim();
      if (!process.env[key]) process.env[key] = value;
    }
  }
}

const email = (process.argv[2] || "opauloargolo@gmail.com").trim().toLowerCase();
const dbUrl = process.env.DATABASE_URL;
if (!dbUrl) throw new Error("DATABASE_URL ausente no .env.local");

const client = new pg.Client({ connectionString: dbUrl, ssl: { rejectUnauthorized: false } });
await client.connect();
try {
  await client.query("BEGIN");

  const user = await client.query(
    "SELECT id, email FROM auth.users WHERE lower(email) = $1 LIMIT 1",
    [email],
  );
  if (user.rows.length === 0) {
    throw new Error(`Usuário não encontrado no Auth: ${email}`);
  }

  const userId = user.rows[0].id;
  const account = await client.query(
    "SELECT id FROM public.accounts WHERE owner_user_id = $1 LIMIT 1",
    [userId],
  );
  if (account.rows.length === 0) {
    throw new Error(`O usuário ${email} não possui uma conta proprietária.`);
  }

  await client.query(
    `UPDATE public.profiles
     SET email = $1, account_id = $2, account_role = 'owner'
     WHERE user_id = $3`,
    [email, account.rows[0].id, userId],
  );
  await client.query(
    `INSERT INTO public.platform_members (user_id, role)
     VALUES ($1, 'mega_admin')
     ON CONFLICT (user_id) DO UPDATE SET role = 'mega_admin'`,
    [userId],
  );

  await client.query("COMMIT");
  console.log(`OK: ${email} associado como owner + mega_admin (${userId})`);
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  await client.end();
}
