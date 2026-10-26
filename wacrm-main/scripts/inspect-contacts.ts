import { Client } from 'pg';
import * as dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });

const dbUrl = (process.env.DATABASE_URL || '').replace(':6543/', ':5432/');
const client = new Client({ connectionString: dbUrl, ssl: { rejectUnauthorized: false } });

async function run() {
  await client.connect();
  console.log('Connected to PG');

  // Check columns of public.contacts
  const cols = await client.query(`
    SELECT column_name, data_type 
    FROM information_schema.columns 
    WHERE table_schema = 'public' AND table_name = 'contacts'
  `);
  console.log('public.contacts columns:', cols.rows.map(r => r.column_name));

  // Check sample contacts in public.contacts
  const contacts = await client.query(`
    SELECT id, name, phone, avatar_url, company 
    FROM public.contacts 
    ORDER BY updated_at DESC LIMIT 20
  `);
  console.log('Recent public.contacts:', contacts.rows);

  // Check woohub."Contact" columns and sample
  const contactCols = await client.query(`
    SELECT column_name, data_type 
    FROM information_schema.columns 
    WHERE table_schema = 'woohub' AND table_name = 'Contact'
  `);
  console.log('woohub.Contact columns:', contactCols.rows.map(r => r.column_name));

  const woohubContacts = await client.query(`
    SELECT * FROM woohub."Contact" LIMIT 10
  `);
  console.log('Sample woohub.Contact:', woohubContacts.rows);

  // Check woohub."Message" pushNames
  const pushNames = await client.query(`
    SELECT "remoteJid", "fromMe", "pushName", "timestamp"
    FROM woohub."Message"
    WHERE "pushName" IS NOT NULL
    ORDER BY "timestamp" DESC LIMIT 20
  `);
  console.log('Sample woohub.Message pushNames:', pushNames.rows);

  // Check Webhook table
  const webhooks = await client.query(`
    SELECT * FROM woohub."Webhook"
  `);
  console.log('woohub.Webhook rows:', webhooks.rows);

  await client.end();
}

run().catch(console.error);
