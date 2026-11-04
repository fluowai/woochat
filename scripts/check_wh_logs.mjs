import pg from 'pg';

const pool = new pg.Pool({
  connectionString: 'postgresql://postgres.tmcwacoaxkjfmlilmolz:VrtYoeNB5apKoaQV@aws-1-sa-east-1.pooler.supabase.com:6543/postgres',
  ssl: { rejectUnauthorized: false }
});

async function checkWebhookLogs() {
  const cols = await pool.query(`
    SELECT column_name, data_type 
    FROM information_schema.columns 
    WHERE table_schema = 'woohub' AND table_name = 'WebhookLog'
  `);
  console.log('WebhookLog columns:', cols.rows);

  const logs = await pool.query(`
    SELECT * 
    FROM woohub."WebhookLog" 
    ORDER BY "createdAt" DESC 
    LIMIT 15
  `);
  console.log('Recent 15 logs:');
  for (const l of logs.rows) {
    console.log(`[${l.createdAt?.toISOString()}] event=${l.event} status=${l.status} attempts=${l.attempts} url=${l.url}`);
    if (l.error) console.log(`   ERROR: ${l.error}`);
    if (l.payload) console.log(`   PAYLOAD: ${JSON.stringify(l.payload).slice(0, 120)}`);
  }

  await pool.end();
}

checkWebhookLogs().catch(console.error);
