async function testEndpoints() {
  const apiKey = process.env.WA_AKG_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    console.error('❌ Variável obrigatória ausente: WA_AKG_API_KEY');
    process.exit(1);
  }

  const urls = [
    'https://wa.wootech.com.br',
    'http://core.wootech.com.br:3001'
  ];

  for (const base of urls) {
    console.log(`\n--- Testing ${base} ---`);
    for (const path of ['/api/sessions', '/api/docs', '/api/swagger.json', '/health', '/api/chats', '/api/contacts']) {
      try {
        const res = await fetch(`${base}${path}`, {
          headers: { 'X-API-Key': apiKey },
          signal: AbortSignal.timeout(5000)
        });
        console.log(`GET ${path}: ${res.status} ${res.statusText}`);
        if (res.ok) {
          const text = await res.text();
          console.log(`  Preview: ${text.slice(0, 120)}`);
        }
      } catch (err) {
        console.log(`GET ${path} failed:`, err.message);
      }
    }
  }
}

testEndpoints();
