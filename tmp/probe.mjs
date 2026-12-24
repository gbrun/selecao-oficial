const Q='https://qlever.dev/api/wikidata';
const P='PREFIX wd: <http://www.wikidata.org/entity/> PREFIX wdt: <http://www.wikidata.org/prop/direct/> PREFIX p: <http://www.wikidata.org/prop/> PREFIX ps: <http://www.wikidata.org/prop/statement/> PREFIX pq: <http://www.wikidata.org/prop/qualifier/> PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>\n';
async function s(q){const t=Date.now();const r=await fetch(Q,{method:'POST',headers:{'User-Agent':'SelecaoOficial/1.0','Content-Type':'application/x-www-form-urlencoded',Accept:'application/sparql-results+json'},body:new URLSearchParams({query:P+q})});const x=await r.text();try{const b=JSON.parse(x).results.bindings;console.log('ok',b.length,'rows',Date.now()-t,'ms');return b}catch{console.log(r.status,x.slice(0,600));return []}}
const a=await s(`SELECT ?award ?l (COUNT(DISTINCT ?w) AS ?n) WHERE {
 { ?w p:P166 ?st } UNION { ?x p:P166 ?st . ?st pq:P1686 ?w }
 ?w wdt:P4983 ?id . ?st ps:P166 ?award . ?award rdfs:label ?l FILTER(LANG(?l)="en") FILTER(REGEX(?l,"Emmy|Golden Globe")) }
 GROUP BY ?award ?l ORDER BY DESC(?n)`);
for(const r of a) console.log(r.award.value.split('/').pop(), r.n.value, r.l.value);
const b=await s(`SELECT (COUNT(DISTINCT ?season) AS ?n) WHERE { { ?season p:P166 ?st } UNION { ?x p:P166 ?st . ?st pq:P1686 ?season } ?st ps:P166 ?award . ?award rdfs:label ?l FILTER(LANG(?l)="en") FILTER(REGEX(?l,"Emmy|Golden Globe")) ?season wdt:P179 ?w . ?w wdt:P4983 ?id . FILTER NOT EXISTS { ?season wdt:P4983 ?o } }`);
console.log('seasons', b[0]?.n?.value);
