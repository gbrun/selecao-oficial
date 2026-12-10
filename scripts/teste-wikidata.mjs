// TEMPORÁRIO (só no branch de teste): descobre qual parte da consulta de prêmios é lenta.
const UA = 'SelecaoOficial/1.0 (catalogo pessoal de filmes de festival; GitHub Actions)';
const WDQS = 'https://query.wikidata.org/sparql', QLEVER = 'https://qlever.dev/api/wikidata';
async function run(url, query) {
  const t = Date.now();
  try {
    const r = await fetch(url, {method: 'POST', headers: {'User-Agent': UA, 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/sparql-results+json'}, body: new URLSearchParams({query}), signal: AbortSignal.timeout(75000)});
    const s = ((Date.now() - t) / 1000).toFixed(1), txt = await r.text();
    if (!r.ok) return `${s}s HTTP ${r.status} ${txt.slice(0, 120).replace(/\s+/g, ' ')}`;
    try { return `${s}s ${JSON.parse(txt).results.bindings.length} linhas`; } catch { return `${s}s JSON cortado (${txt.length} bytes)`; }
  } catch (e) { return `${((Date.now() - t) / 1000).toFixed(1)}s erro ${e.cause?.code || e.name}`; }
}
const P = `PREFIX wd: <http://www.wikidata.org/entity/> PREFIX wdt: <http://www.wikidata.org/prop/direct/> PREFIX p: <http://www.wikidata.org/prop/> PREFIX ps: <http://www.wikidata.org/prop/statement/> PREFIX pq: <http://www.wikidata.org/prop/qualifier/> PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>\n`;
const LION = 'wd:Q209459', PALME = 'wd:Q179808';   // Leão de Ouro, Palma de Ouro
const awardsVenice = `SELECT DISTINCT ?award WHERE { VALUES ?fname { "Venice Film Festival"@en "Venice International Film Festival"@en } ?fest rdfs:label ?fname .
  { ?award (wdt:P31|wdt:P279|wdt:P361|wdt:P1027)? ?fest . } UNION { ?cat wdt:P1027 ?fest . ?award wdt:P31 ?cat . } }`;
const casos = {
  'lista de prêmios de Veneza': awardsVenice,
  'Leão de Ouro: só vencedores diretos': `SELECT ?film WHERE { ?film p:P166 ?st . ?st ps:P166 ${LION} . }`,
  'Leão de Ouro: diretos + TMDB': `SELECT ?film ?tmdb WHERE { ?film p:P166 ?st . ?st ps:P166 ${LION} . ?film wdt:P4947 ?tmdb . }`,
  'Leão de Ouro: via pessoa (P1686)': `SELECT ?film WHERE { ?x p:P166 ?st . ?st ps:P166 ${LION} ; pq:P1686 ?film . }`,
  'Palma de Ouro: consulta completa atual': `SELECT ?film ?tmdb ?k ?t WHERE { VALUES ?award { ${PALME} }
    { ?film p:P166 ?st . ?st ps:P166 ?award . BIND("w" AS ?k) } UNION { ?film p:P1411 ?st . ?st ps:P1411 ?award . BIND("n" AS ?k) }
    UNION { ?x p:P166 ?st . ?st ps:P166 ?award ; pq:P1686 ?film . BIND("w" AS ?k) } UNION { ?x p:P1411 ?st . ?st ps:P1411 ?award ; pq:P1686 ?film . BIND("n" AS ?k) }
    ?film wdt:P4947 ?tmdb . OPTIONAL { ?st pq:P585 ?t } }`,
};
for (const [nome, q] of Object.entries(casos)) {
  console.log(`WDQS   | ${nome.padEnd(40)} | ${await run(WDQS, q)}`);
  console.log(`QLever | ${nome.padEnd(40)} | ${await run(QLEVER, P + q)}`);
}
// A lista inteira de Veneza no QLever, em uma consulta só (é o que a reconstrução precisaria).
const full = `SELECT ?film ?tmdb ?award ?k ?t WHERE {
  { SELECT DISTINCT ?award WHERE { VALUES ?fname { "Venice Film Festival"@en "Venice International Film Festival"@en } ?fest rdfs:label ?fname .
    { ?award (wdt:P31|wdt:P279|wdt:P361|wdt:P1027)? ?fest . } UNION { ?cat wdt:P1027 ?fest . ?award wdt:P31 ?cat . } } }
  { ?film p:P166 ?st . ?st ps:P166 ?award . BIND("w" AS ?k) } UNION { ?film p:P1411 ?st . ?st ps:P1411 ?award . BIND("n" AS ?k) }
  UNION { ?x p:P166 ?st . ?st ps:P166 ?award ; pq:P1686 ?film . BIND("w" AS ?k) } UNION { ?x p:P1411 ?st . ?st ps:P1411 ?award ; pq:P1686 ?film . BIND("n" AS ?k) }
  ?film wdt:P4947 ?tmdb . OPTIONAL { ?st pq:P585 ?t } }`;
console.log(`QLever | ${'Veneza inteira numa consulta'.padEnd(40)} | ${await run(QLEVER, P + full)}`);
console.log(`QLever | ${'Oscar inteiro numa consulta'.padEnd(40)} | ${await run(QLEVER, P + full.replace('"Venice Film Festival"@en "Venice International Film Festival"@en', '"Academy Awards"@en "Academy Award"@en'))}`);
