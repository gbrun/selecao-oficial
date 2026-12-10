// TEMPORÁRIO (só no branch de teste): mede a mesma consulta com e sem a dica de ordem.
const UA = 'SelecaoOficial/1.0 (catalogo pessoal de filmes de festival; GitHub Actions)';
const qid = u => u.slice(u.lastIndexOf('/') + 1);
async function sparql(query) {
  const t = Date.now();
  try {
  const r = await fetch('https://query.wikidata.org/sparql', {method: 'POST', headers: {'User-Agent': UA, 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/sparql-results+json'}, body: new URLSearchParams({query})});
  const s = ((Date.now() - t) / 1000).toFixed(1);
  if (!r.ok) return {s, err: r.status};
  return {s, n: (await r.json()).results.bindings.length};
  } catch (e) { return {s: ((Date.now() - t) / 1000).toFixed(1), err: e.cause?.code || e.message}; }
}
const awardsQ = labels => `SELECT DISTINCT ?award WHERE { VALUES ?fname { ${labels.map(l => `"${l}"@en`).join(' ')} } ?fest rdfs:label ?fname .
  { ?award (wdt:P31|wdt:P279|wdt:P361|wdt:P1027)? ?fest . } UNION { ?cat wdt:P1027 ?fest . ?award wdt:P31 ?cat . } }`;
const stQ = (ids, hint, since) => `SELECT ?film ?tmdb ?award ?k ?t WHERE {
  ${hint ? 'hint:Query hint:optimizer "None" .' : ''}
  VALUES ?award { ${ids.map(i => 'wd:' + i).join(' ')} }
  { ?film p:P166 ?st . ?st ps:P166 ?award . BIND("w" AS ?k) }
  UNION { ?film p:P1411 ?st . ?st ps:P1411 ?award . BIND("n" AS ?k) }
  UNION { ?x p:P166 ?st . ?st ps:P166 ?award ; pq:P1686 ?film . BIND("w" AS ?k) }
  UNION { ?x p:P1411 ?st . ?st ps:P1411 ?award ; pq:P1686 ?film . BIND("n" AS ?k) }
  ?film wdt:P4947 ?tmdb .
  OPTIONAL { ?st pq:P585 ?t }
  ${since ? `OPTIONAL { ?film wdt:P577 ?pd } FILTER(YEAR(COALESCE(?t, ?pd)) >= ${since})` : ''}
}`;
const F = {veneza: ['Venice Film Festival', 'Venice International Film Festival'], globo: ['Golden Globes', 'Golden Globe Awards', 'Golden Globe Award'], cannes: ['Cannes Film Festival', 'Festival de Cannes']};
for (const [k, labels] of Object.entries(F)) {
  let ids = [];
  for (let a = 0; a < 3 && !ids.length; a++) try {
    const r = await fetch('https://query.wikidata.org/sparql', {method: 'POST', headers: {'User-Agent': UA, 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/sparql-results+json'}, body: new URLSearchParams({query: awardsQ(labels)})});
    ids = (await r.json()).results.bindings.map(b => qid(b.award.value)).slice(0, 25);
  } catch (e) { console.log(k, 'lista de prêmios falhou:', e.cause?.code || e.message); }
  if (!ids.length) continue;
  for (const [hint, since] of [[false, null], [true, null], [false, 2025], [true, 2025]])
    console.log(k.padEnd(7), `${ids.length} prêmios`, hint ? 'com dica' : 'sem dica', since ? 'recentes' : 'todos   ', JSON.stringify(await sparql(stQ(ids, hint, since))));
}
