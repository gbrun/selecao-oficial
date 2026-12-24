// Séries premiadas no Emmy (horário nobre e Internacional) e no Globo de Ouro que estão no streaming.
// Só vencedoras: prêmios da própria série, de uma temporada ou de quem trabalhou nela.
import {diaBR, idade, idadeDetalhes, festivaisQuentes} from './agenda.mjs';

export const PREMIO_TV = /^(Primetime (Creative Arts )?Emmy|International Emmy|Emmy Award$|Golden Globes?\b)/;
export const premioValido = l => PREMIO_TV.test(l) && !/Motion Picture|Best Director$|Podcast|^\d/.test(l);
export const festDe = l => /Emmy/.test(l) ? 'emmy' : 'globo';

// Linhas do Wikidata → uma entrada por série, sem prêmios repetidos.
export function juntarSeries(rows) {
  const out = new Map();
  for (const r of rows) {
    if (!premioValido(r.a)) continue;
    let s = out.get(r.tmdb);
    if (!s) out.set(r.tmdb, s = {q: r.q, tmdb: r.tmdb, aw: []});
    if (!s.aw.some(x => x.a === r.a && x.y === r.y)) s.aw.push({f: festDe(r.a), a: r.a, y: r.y, w: 1});
  }
  return [...out.values()];
}

const qid = u => u.slice(u.lastIndexOf('/') + 1);
async function lerWikidata(sparql, url) {
  const rows = await sparql(`SELECT DISTINCT ?series ?tmdb ?award ?l ?t WHERE {
    { ?w p:P166 ?st } UNION { ?x p:P166 ?st . ?st pq:P1686 ?w }
    ?st ps:P166 ?award . ?award rdfs:label ?l FILTER(LANG(?l) = "en") FILTER(REGEX(?l, "Emmy|Golden Globe"))
    { ?w wdt:P4983 ?tmdb . BIND(?w AS ?series) }
    UNION { ?w wdt:P179 ?series . ?series wdt:P4983 ?tmdb . FILTER NOT EXISTS { ?w wdt:P4983 ?proprio } }
    OPTIONAL { ?st pq:P585 ?t }
  }`, url);
  const series = juntarSeries(rows.map(r => ({q: qid(r.series.value), tmdb: +r.tmdb.value, a: r.l.value, y: r.t ? +r.t.value.slice(0, 4) : null}))
    .filter(r => r.tmdb));
  const nomes = {pt: {}, es: {}}, ids = [...new Set(rows.filter(r => premioValido(r.l.value)).map(r => qid(r.award.value)))];
  const labels = await sparql(`SELECT ?award ?le ?pt ?ptbr ?es WHERE {
    VALUES ?award { ${ids.map(i => 'wd:' + i).join(' ')} }
    ?award rdfs:label ?le FILTER(LANG(?le) = "en")
    OPTIONAL { ?award rdfs:label ?pt FILTER(LANG(?pt) = "pt") }
    OPTIONAL { ?award rdfs:label ?ptbr FILTER(LANG(?ptbr) = "pt-br") }
    OPTIONAL { ?award rdfs:label ?es FILTER(LANG(?es) = "es") }
  }`, url);
  for (const r of labels) {
    const pt = r.ptbr?.value || r.pt?.value;
    if (pt) nomes.pt[r.le.value] = pt;
    if (r.es) nomes.es[r.le.value] = r.es.value;
  }
  // IDs da série em cada serviço, para abrir direto nela.
  const byQ = new Map(series.map(s => [s.q, s]));
  for (let i = 0; i < series.length; i += 300) {
    const lk = await sparql(`SELECT ?s ?nf ?pv ?ap ?dp ?hb WHERE {
      VALUES ?s { ${series.slice(i, i + 300).map(s => 'wd:' + s.q).join(' ')} }
      OPTIONAL { ?s wdt:P1874 ?nf } OPTIONAL { ?s wdt:P8055 ?pv } OPTIONAL { ?s wdt:P9751 ?ap }
      OPTIONAL { ?s wdt:P7596 ?dp } OPTIONAL { ?s wdt:P8298 ?hb }
    }`, url);
    for (const r of lk) {
      const s = byQ.get(qid(r.s.value)); if (!s) continue;
      s.nf ||= r.nf?.value || null; s.lk ||= {};
      for (const [k, v] of [['prime', r.pv], ['apple', r.ap], ['disney', r.dp], ['hbo', r.hb]]) if (v) s.lk[k] ||= v.value;
    }
  }
  return {series, nomes};
}

// ctx: o que o build.mjs já tem (consultas, pastas, países e idiomas).
export async function atualizarSeries(ctx) {
  const {sparql, QLEVER, WDQS, tmdb, pool, provOf, pickTrailer, readJSON, writeJSON, log, snapPath, outPath, calendario, hoje, forcar,
    PAISES, IDIOMAS, DIAS_DETALHES} = ctx;
  // 1. Wikidata: a cada 30 dias, e todo dia nas janelas do Emmy e do Globo de Ouro.
  let snap = await readJSON(snapPath, null);
  const quente = festivaisQuentes(calendario.janelas, hoje).some(f => f === 'emmy' || f === 'globo');
  if (!snap || forcar.has('premios') || quente || idade(diaBR(snap.ts), hoje) >= 30) {
    try {
      let novo;
      try { novo = await lerWikidata(sparql, QLEVER); }
      catch (e) { if (snap) throw e; console.warn(`  séries: QLever falhou (${e.message}); tentando o WDQS`); novo = await lerWikidata(sparql, WDQS); }
      if (snap && novo.series.length < snap.series.length * 0.8) throw new Error(`veio incompleto (${novo.series.length} vs ${snap.series.length})`);
      snap = {ts: Date.now(), ...novo};
      await writeJSON(snapPath, snap);
      log(`Séries: ${snap.series.length} premiadas no Wikidata`);
    } catch (e) { console.warn(`Séries: Wikidata falhou (${e.message})`); }
  }
  if (!snap) return null;

  // 2. TMDB: streaming todo dia; detalhes quando a série aparece e a cada DIAS_DETALHES.
  const prev = await readJSON(outPath, null);
  const antes = new Map((prev?.series || []).map(s => [s.id, s]));
  let falhas = 0;
  const out = [];
  await pool(snap.series, 12, async s => {
    const w = await tmdb(`/tv/${s.tmdb}/watch/providers`);
    const old = antes.get(s.tmdb);
    if (w === null) return;   // o TMDB não conhece
    if (!w) { falhas++; if (old) out.push(old); return; }
    const pv = {};
    for (const c of PAISES) { const prov = provOf(w.results?.[c]); if (Object.keys(prov).length) pv[c] = prov; }
    if (!Object.keys(pv).length) return;
    let det = old;
    if (!det || forcar.has('detalhes') || idadeDetalhes({id: s.tmdb, dt: det.dt}, hoje, DIAS_DETALHES) >= DIAS_DETALHES) {
      const d = await tmdb(`/tv/${s.tmdb}`, {language: 'pt-BR', append_to_response: 'videos,credits,external_ids,content_ratings', include_video_language: 'pt,en,null'});
      if (d) {
        const tx = {};
        await Promise.all(IDIOMAS.slice(1).map(async L => {
          const e = await tmdb(`/tv/${s.tmdb}`, {language: L});
          if (e) tx[L] = [e.name || d.name, e.overview || '', (e.genres || []).map(g => g.name)];
        }));
        const enOv = tx['en-US']?.[1] || '';
        for (const L in tx) tx[L][1] ||= enOv || d.overview || '';
        det = {t: d.name, ot: d.original_name, ol: d.original_language,
          y: d.first_air_date ? +d.first_air_date.slice(0, 4) : null, ns: d.number_of_seasons || null,
          p: d.poster_path || null, ov: d.overview || enOv, g: (d.genres || []).map(g => g.name),
          imdb: d.external_ids?.imdb_id || null, va: d.vote_average ? +d.vote_average.toFixed(1) : null, vc: d.vote_count || 0,
          tr: pickTrailer(d), cr: (d.created_by || []).map(c => c.name), cast: (d.credits?.cast || []).slice(0, 6).map(c => c.name),
          ct: Object.fromEntries((d.content_ratings?.results || []).filter(r => PAISES.includes(r.iso_3166_1) && r.rating).map(r => [r.iso_3166_1, r.rating])),
          tx, dt: hoje};
      }
    }
    if (!det) { falhas++; return; }
    out.push({...det, id: s.tmdb, en: det.tx?.['en-US']?.[0] || null, nf: s.nf || null, lk: s.lk || {}, aw: s.aw, pv});
  });
  if (falhas > snap.series.length * 0.2 || (prev && out.length < prev.series.length * 0.5)) { console.warn('Séries: muitas falhas; mantendo os dados anteriores'); return prev; }
  out.sort((a, b) => a.id - b.id);
  log(`Séries: ${out.length} de ${snap.series.length} no streaming (${PAISES.map(c => c + ' ' + out.filter(f => f.pv[c]).length).join(', ')})${falhas ? `; ${falhas} consultas falharam` : ''}`);
  return {updated: new Date().toISOString(), nomes: snap.nomes, series: out};
}
