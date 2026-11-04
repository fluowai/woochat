async function getOpenApi() {
  const res = await fetch('http://core.wootech.com.br:3001/api/docs', {
    headers: { 'X-API-Key': 'wootech-akg-secret-key-123' }
  });
  const data = await res.json();
  const paths = Object.keys(data.paths || {});
  console.log('All paths in WA-AKG:', paths);

  // Search for profile or picture or contact or avatar in paths
  const relevant = paths.filter(p => /profile|picture|photo|avatar|contact|user|chat/i.test(p));
  console.log('\nRelevant paths:', relevant);

  for (const p of relevant) {
    console.log(`\nPath ${p}:`, JSON.stringify(data.paths[p], null, 2));
  }
}

getOpenApi().catch(console.error);
