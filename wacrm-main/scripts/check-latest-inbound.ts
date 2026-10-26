import { Pool } from 'pg';
import dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});

async function main() {
  console.log('--- LATEST 10 INBOUND MESSAGES IN public.messages ---');
  const msgs = await pool.query(`
    SELECT m.id, m.conversation_id, m.sender_type, m.content_text, m.created_at, ct.name as contact_name, ct.phone
    FROM public.messages m
    JOIN public.conversations c ON m.conversation_id = c.id
    JOIN public.contacts ct ON c.contact_id = ct.id
    ORDER BY m.created_at DESC
    LIMIT 10
  `);
  console.table(msgs.rows);

  console.log('--- LATEST 10 INBOUND MESSAGES IN woohub."Message" ---');
  const wMsgs = await pool.query(`
    SELECT id, "remoteJid", "pushName", "fromMe", content, "timestamp"
    FROM woohub."Message"
    ORDER BY "timestamp" DESC
    LIMIT 10
  `);
  console.table(wMsgs.rows);

  console.log('--- WEBHOOK STATUS IN woohub."Webhook" ---');
  const whs = await pool.query(`
    SELECT id, "sessionId", name, url, "isActive", "createdAt", "updatedAt"
    FROM woohub."Webhook"
  `);
  console.table(whs.rows);

  await pool.end();
}

main().catch(console.error);
