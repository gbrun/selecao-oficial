#!/usr/bin/env node
// Seleção Oficial — robô diário.
// Coleta prêmios (Wikidata), disponibilidade no Brasil (TMDB) e notas (OMDb)
// e grava public/data/filmes.json e public/data/diretores.json.
// Uso: TMDB_KEY=... OMDB_KEY=... node scripts/build.mjs
import fs from 'node:fs/promises';
import path from 'node:path';
import {diff, merge, acompanhados} from './mudancas.mjs';
import {isAuthorAward, periodOf, topByPeriod} from './diretores.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT = path.join(ROOT, 'public/data');
const CACHE = path.join(ROOT, 'data');
const TMDB_KEY = (process.env.TMDB_KEY || '').trim();
const OMDB_KEY = (process.env.OMDB_KEY || '').trim();
const OMDB_BUDGET = +(process.env.OMDB_BUDGET || 950);   // plano grátis: 1.000/dia
const TOP_PER_PERIOD = +(process.env.TOP_PER_PERIOD || 60);   // diretores por período de 20 anos
const WD_VERSION = 2;   // mude quando a consulta de prêmios mudar: força refazer a cópia do Wikidata
const UA = 'SelecaoOficial/1.0 (catalogo pessoal de filmes de festival; GitHub Actions)';
const RISING_SINCE = +(process.env.RISING_SINCE || 2015);   // "em ascensão": primeiro longa a partir deste ano
const DAY = 864e5;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

if (!TMDB_KEY) { console.error('Falta o segredo TMDB_KEY.'); process.exit(1); }

const FESTS = {
  cannes:   ['Cannes Film Festival', 'Festival de Cannes'],
  veneza:   ['Venice Film Festival', 'Venice International Film Festival'],
  berlim:   ['Berlin International Film Festival', 'Berlinale'],
  oscar:    ['Academy Awards', 'Academy Award'],
  globo:    ['Golden Globes', 'Golden Globe Awards', 'Golden Globe Award'],
  sundance: ['Sundance Film Festival'],
  toronto:  ['Toronto International Film Festival']
};
const SVC = {
  netflix: {ids: [8, 1796], re: /netflix/i},
  prime:   {ids: [119, 10], re: /prime video|amazon video/i},
  disney:  {ids: [337], re: /disney/i},
  hbo:     {ids: [1899, 384], re: /hbo|^max$/i},
  apple:   {ids: [350, 2], re: /apple/i},
  google:  {ids: [3], re: /google/i}
};

async function readJSON(p, d) { try { return JSON.parse(await fs.readFile(p, 'utf8')); } catch { return d; } }
async function writeJSON(p, v) { await fs.mkdir(path.dirname(p), {recursive: true}); await fs.writeFile(p, JSON.stringify(v)); }
let fatal = null;
async function pool(items, n, fn) {
  let i = 0;
  await Promise.all(Array.from({length: n}, async () => {
    while (i < items.length && !fatal) {
      const it = items[i++];
      try { await fn(it); } catch (e) { if (e.fatal) fatal = e; else console.warn('  aviso:', e.message); }
    }
  }));
  if (fatal) throw fatal;
}

/* ---------------- Wikidata ---------------- */
const qid = uri => uri.slice(uri.lastIndexOf('/') + 1);
async function sparql(query) {
  for (let a = 0; a < 4; a++) {
    const r = await fetch('https://query.wikidata.org/sparql', {
      method: 'POST',
      headers: {'User-Agent': UA, 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/sparql-results+json'},
      body: new URLSearchParams({query})
    }).catch(() => null);
    if (r?.ok) return (await r.json()).results.bindings;
    if (r?.status === 429) { await sleep(1000 * Math.max(65, +r.headers.get('retry-after') || 0)); continue; }
    if (r && [500, 502, 504].includes(r.status) && a >= 1) throw new Error('timeout');
    await sleep(4000 * (a + 1));
  }
  throw new Error('Wikidata indisponível');
}
async function festAwards(labels) {
  const rows = await sparql(`SELECT DISTINCT ?award ?awardLabel WHERE {
    VALUES ?fname { ${labels.map(l => `"${l}"@en`).join(' ')} }
    ?fest rdfs:label ?fname .
    { ?award (wdt:P31|wdt:P279|wdt:P361|wdt:P1027)? ?fest . }
    # Os prêmios de Cannes (Palma de Ouro etc.) são de uma categoria, e só ela aponta para o festival.
    UNION { ?cat wdt:P1027 ?fest . ?award wdt:P31 ?cat . }
    SERVICE wikibase:label { bd:serviceParam wikibase:language "pt-br,pt,en,mul". }
  }`);
  return rows.map(r => ({q: qid(r.award.value), l: r.awardLabel?.value || ''})).filter(a => a.l && !/^Q\d+$/.test(a.l));
}
async function statements(ids) {
  const q = `SELECT ?film ?tmdb ?award ?k ?t WHERE {
    VALUES ?award { ${ids.map(i => 'wd:' + i).join(' ')} }
    { ?film p:P166 ?st . ?st ps:P166 ?award . BIND("w" AS ?k) }
    UNION { ?film p:P1411 ?st . ?st ps:P1411 ?award . BIND("n" AS ?k) }
    UNION { ?x p:P166 ?st . ?st ps:P166 ?award ; pq:P1686 ?film . BIND("w" AS ?k) }
    UNION { ?x p:P1411 ?st . ?st ps:P1411 ?award ; pq:P1686 ?film . BIND("n" AS ?k) }
    ?film wdt:P4947 ?tmdb .
    OPTIONAL { ?st pq:P585 ?t }
  }`;
  try { return await sparql(q); }
  catch (e) {
    if (ids.length > 1) { const h = ids.length >> 1; return [...await statements(ids.slice(0, h)), ...await statements(ids.slice(h))]; }
    console.warn('  prêmio ignorado (consulta falhou):', ids[0]); return [];
  }
}
// Título em inglês, diretores e IDs nos serviços (consulta leve, por lotes).
async function enrichFilms(list) {
  const films = new Map(list.map(f => [f.q, f])), batches = [];
  const ids = [...films.keys()];
  for (let i = 0; i < ids.length; i += 250) batches.push(ids.slice(i, i + 250));
  await pool(batches, 2, async b => {
    const rows = await sparql(`SELECT ?film ?en ?nf ?pv ?ap ?dp ?hb ?dir ?dirLabel ?dt WHERE {
      VALUES ?film { ${b.map(i => 'wd:' + i).join(' ')} }
      OPTIONAL { ?film rdfs:label ?en FILTER(LANG(?en) = "en") }
      OPTIONAL { ?film wdt:P1874 ?nf }
      OPTIONAL { ?film wdt:P8055 ?pv }
      OPTIONAL { ?film wdt:P9586 ?ap }
      OPTIONAL { ?film wdt:P7595 ?dp }
      OPTIONAL { ?film wdt:P8298 ?hb }
      OPTIONAL { ?film wdt:P57 ?dir . OPTIONAL { ?dir wdt:P4985 ?dt } }
      SERVICE wikibase:label { bd:serviceParam wikibase:language "pt-br,pt,en,mul". }
    }`);
    for (const r of rows) {
      const f = films.get(qid(r.film.value)); if (!f) continue;
      f.lk = f.lk || {};
      if (r.en && !f.en) f.en = r.en.value;
      if (r.nf && !f.nf) f.nf = r.nf.value;
      for (const [k, v] of [['prime', r.pv], ['apple', r.ap], ['disney', r.dp], ['hbo', r.hb]]) if (v && !f.lk[k]) f.lk[k] = v.value;
      if (r.dir) { const dq = qid(r.dir.value); if (!f.dirs.some(d => d.q === dq)) f.dirs.push({q: dq, n: r.dirLabel?.value || '', t: r.dt ? +r.dt.value : null}); }
    }
  });
}
async function loadWikidata() {
  const films = new Map();
  for (const [key, labels] of Object.entries(FESTS)) {
    const awards = await festAwards(labels);
    const label = new Map(awards.map(a => [a.q, a.l]));
    const chunks = [];
    for (let i = 0; i < awards.length; i += 25) chunks.push(awards.slice(i, i + 25).map(a => a.q));
    let rows = 0;
    await pool(chunks, 2, async ids => {
      for (const r of await statements(ids)) {
        rows++;
        const id = qid(r.film.value), a = label.get(qid(r.award.value)); if (!a) continue;
        let f = films.get(id);
        if (!f) { f = {q: id, tmdb: +r.tmdb.value, aw: [], en: null, nf: null, dirs: []}; films.set(id, f); }
        const y = r.t ? +r.t.value.slice(0, 4) : null, w = r.k.value === 'w' ? 1 : 0;
        const prev = f.aw.find(x => x.f === key && x.a === a && x.y === y);
        if (prev) prev.w = prev.w || w; else f.aw.push({f: key, a, y, w});
      }
    });
    log(`Wikidata ${key}: ${awards.length} prêmios, ${rows} registros`);
  }
  await enrichFilms([...films.values()]);
  log(`Wikidata: ${films.size} filmes com ID do TMDB`);
  return [...films.values()];
}

/* ---------------- TMDB ---------------- */
async function tmdb(p, params = {}) {
  const u = new URL('https://api.themoviedb.org/3' + p);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  const headers = {};
  if (TMDB_KEY.startsWith('eyJ')) headers.Authorization = 'Bearer ' + TMDB_KEY; else u.searchParams.set('api_key', TMDB_KEY);
  for (let a = 0; a < 5; a++) {
    const r = await fetch(u, {headers}).catch(() => null);
    if (!r) { await sleep(1000 * (a + 1)); continue; }
    if (r.status === 401) { const e = new Error('O TMDB recusou a chave (TMDB_KEY).'); e.fatal = true; throw e; }
    if (r.status === 404) return null;
    if (r.status === 429 || r.status >= 500) { await sleep(1000 * (a + 1)); continue; }
    if (!r.ok) return undefined;
    return r.json();
  }
  return undefined;   // falhou (diferente de 404, que é null)
}
// Melhor trailer do YouTube: oficial, em português primeiro, depois inglês, depois o resto.
function pickTrailer(d) {
  const vs = (d.videos?.results || []).filter(v => v.site === 'YouTube' && v.key && /^(Trailer|Teaser)$/.test(v.type));
  const score = v => (v.type === 'Trailer' ? 8 : 0) + (v.official ? 4 : 0) + (v.iso_639_1 === 'pt' ? 2 : v.iso_639_1 === 'en' ? 1 : 0);
  return vs.sort((a, b) => score(b) - score(a) || (b.published_at || '').localeCompare(a.published_at || ''))[0]?.key || null;
}
function svcOf(p) {
  if (/channel/i.test(p.provider_name)) return null;
  for (const [k, s] of Object.entries(SVC)) if (s.ids.includes(p.provider_id)) return k;
  for (const [k, s] of Object.entries(SVC)) if (s.re.test(p.provider_name)) return k;
  return null;
}
const castOf = d => [...(d.credits?.cast || [])].sort((a, b) => a.order - b.order).slice(0, 6).map(c => c.name);
// Classificação indicativa no Brasil. O TMDB traz texto livre ("14 anos", "Livre", "PG"):
// fica só o que for da escala brasileira (L, 10, 12, 14, 16, 18).
const rating = c => /\b(1[02468])\b/.exec(c)?.[1] || (/\b(l|livre)\b/i.test(c) ? 'L' : null);
const certOf = d => (d.release_dates?.results || []).find(r => r.iso_3166_1 === 'BR')?.release_dates.map(r => rating(r.certification || '')).find(Boolean) || null;
const movies = new Map();
function movie(id) { if (!movies.has(id)) movies.set(id, fetchMovie(id)); return movies.get(id); }
async function fetchMovie(id) {
  const d = await tmdb(`/movie/${id}`, {language: 'pt-BR', append_to_response: 'watch/providers,videos,credits,release_dates', include_video_language: 'pt,en,null'});
  if (!d) return d;
  const br = d['watch/providers']?.results?.BR, prov = {};
  if (br) for (const [list, kind] of [['flatrate', 'sub'], ['ads', 'sub'], ['free', 'sub'], ['rent', 'rent'], ['buy', 'rent']])
    for (const p of br[list] || []) { const s = svcOf(p); if (s) prov[s] = (kind === 'sub' || prov[s] === 'sub') ? 'sub' : 'rent'; }
  const ok = Object.keys(prov).length > 0;
  let ov = d.overview || '';
  if (ok && !ov) ov = (await tmdb(`/movie/${id}`, {language: 'en-US'}))?.overview || '';
  return {id, ok: ok ? 1 : 0, t: d.title, ot: d.original_title, ol: d.original_language,
    y: d.release_date ? +d.release_date.slice(0, 4) : null, rt: d.runtime || null, p: d.poster_path || null,
    ov: ok ? ov : (d.overview || ''), g: (d.genres || []).map(g => g.name), imdb: d.imdb_id || null,
    va: d.vote_average ? +d.vote_average.toFixed(1) : null, vc: d.vote_count || 0, tr: pickTrailer(d), cast: castOf(d), cert: certOf(d), prov};
}

/* ---------------- OMDb (incremental) ---------------- */
async function refreshRatings(cache, ids) {
  if (!OMDB_KEY) { log('OMDb: sem chave, pulando'); return; }
  const now = Date.now();
  const missing = ids.filter(i => !cache[i]);
  const stale = ids.filter(i => cache[i] && now - cache[i].ts > 30 * DAY).sort((a, b) => cache[a].ts - cache[b].ts);
  const todo = [...missing, ...stale].slice(0, OMDB_BUDGET);
  let done = 0, stop = false;
  await pool(todo, 4, async id => {
    if (stop) return;
    const r = await fetch(`https://www.omdbapi.com/?i=${id}&apikey=${encodeURIComponent(OMDB_KEY)}`).catch(() => null);
    const j = await r?.json().catch(() => null);
    if (!j) return;
    if (j.Response === 'False') {
      if (/limit|invalid api key/i.test(j.Error || '')) { stop = true; console.warn('  OMDb:', j.Error); }
      else cache[id] = {ts: now, i: null, r: null};
      return;
    }
    const rt = (j.Ratings || []).find(x => x.Source === 'Rotten Tomatoes')?.Value || null;
    cache[id] = {ts: now, i: j.imdbRating && j.imdbRating !== 'N/A' ? j.imdbRating : null, r: rt};
    done++;
  });
  log(`OMDb: ${done} notas atualizadas, ${missing.length - Math.min(missing.length, done)} ainda sem nota`);
}

/* ---------------- principal ---------------- */
async function main() {
  const t0 = Date.now();
  // 1. prêmios — se o Wikidata falhar ou vier incompleto, usa a cópia anterior
  const snapPath = path.join(CACHE, 'wikidata.json');
  const snap = await readJSON(snapPath, null);
  let wd = null;
  // Prêmios mudam pouco e o Wikidata é lento (mais de 1h na primeira coleta):
  // só reconsulta se a cópia tiver mais de WD_MAX_AGE_DAYS (padrão 7).
  const maxAge = +(process.env.WD_MAX_AGE_DAYS || 7) * DAY;
  if (snap?.v === WD_VERSION && Date.now() - snap.ts < maxAge) { log(`Wikidata: cópia de ${new Date(snap.ts).toISOString().slice(0, 10)} ainda vale, pulando`); wd = snap.films; }
  else { try { wd = await loadWikidata(); } catch (e) { console.warn('Wikidata falhou:', e.message); wd = null; }
    if (wd && snap && wd.length < snap.films.length * 0.8) { console.warn(`Wikidata veio incompleto (${wd.length} vs ${snap.films.length}); usando a cópia anterior`); wd = null; }
    if (wd) await writeJSON(snapPath, {ts: Date.now(), v: WD_VERSION, films: wd}); }
  if (!wd && snap) wd = snap.films;
  if (wd && wd.some(f => !f.lk)) {   // cópia antiga, sem os IDs dos serviços: completa sem refazer os prêmios
    try { await enrichFilms(wd); await writeJSON(snapPath, {ts: snap?.ts ?? Date.now(), v: snap?.v, films: wd}); log('Wikidata: IDs dos serviços adicionados à cópia'); }
    catch (e) { console.warn('IDs dos serviços indisponíveis:', e.message); }
  }
  if (!wd) throw new Error('Sem dados de prêmios: o Wikidata falhou e não há cópia anterior.');
  const byTmdb = new Map(wd.map(f => [f.tmdb, f]));

  // 2. streaming no Brasil para todos os filmes premiados/indicados
  // Se a consulta de um filme falhar, mantém o registro anterior: falha não é saída do catálogo.
  const prev = await readJSON(path.join(OUT, 'filmes.json'), null);
  const before = new Map((prev?.films || []).map(f => [f.id, f]));
  let n = 0, failed = 0;
  const unknown = [];
  await pool(wd, 20, async f => {
    try { f.rec = await movie(f.tmdb); }
    catch (e) { if (e.fatal) throw e; console.warn('  aviso:', e.message); }
    if (f.rec === undefined) { failed++; f.rec = before.get(f.tmdb); if (!f.rec) unknown.push(f.tmdb); }
    if (++n % 1000 === 0) log(`TMDB: ${n}/${wd.length}`);
  });
  if (failed) log(`TMDB: ${failed} consultas falharam; mantidos os dados anteriores desses filmes`);
  if (failed > wd.length * 0.2) throw new Error('O TMDB falhou em mais de 20% dos filmes; mantendo os dados anteriores.');
  const films = wd.filter(f => f.rec?.ok).map(f => ({...f.rec, en: f.en, nf: f.nf, lk: f.lk, aw: f.aw,
    d: f.dirs.map(d => d.n).filter(Boolean), dk: f.dirs.map(d => d.t ? 't' + d.t : 'q' + d.q)}));
  log(`TMDB: ${films.length} de ${wd.length} disponíveis no Brasil`);

  // 3. diretores de destaque em cada período, os em ascensão, e a filmografia de cada um
  const thisYear = new Date().getFullYear(), recentFrom = thisYear - 4;
  const idx = new Map();
  for (const f of wd) for (const d of f.dirs) {
    if (!d.n) continue;
    const k = d.t ? 't' + d.t : 'q' + d.q;
    let e = idx.get(k); if (!e) { e = {k, n: d.n, t: d.t, wins: 0, noms: 0, ff: 0, fa: 0, recent: 0, last: 0, first: 9999, per: {}}; idx.set(k, e); }
    e.ff++; if (f.rec?.ok) e.fa++;
    for (const a of f.aw.filter(a => isAuthorAward(a.a))) {
      const i = a.w ? 0 : 1, fy_ = f.rec?.y || a.y;
      if (a.w) e.wins++; else e.noms++;
      if (fy_) (e.per[periodOf(fy_)] ??= [0, 0])[i]++;   // o período é o do filme
      const y = a.y || f.rec?.y;   // parte dos prêmios vem sem data: vale o ano do filme
      if (a.w && y) { e.last = Math.max(e.last, y); if (y >= recentFrom) e.recent++; }
    }
    const fy = f.rec?.y || Math.min(...f.aw.map(a => a.y || 9999));
    if (fy) e.first = Math.min(e.first, fy);
  }
  const top = topByPeriod([...idx.values()], TOP_PER_PERIOD);
  const topKeys = new Set(top.map(d => d.k));
  // Candidatos a "em ascensão": ao menos um prêmio e nenhum filme premiado anterior a RISING_SINCE.
  // Isso é só uma peneira; quem decide é a data do primeiro longa na filmografia do TMDB.
  const pick = [...top, ...[...idx.values()].filter(d => !topKeys.has(d.k) && d.wins && d.first >= RISING_SINCE)];
  const extras = {}, festIds = new Set(films.map(f => f.id)), chosen = [];
  await pool(pick, 4, async d => {
    let id = d.t;
    if (!id) {
      const s = await tmdb('/search/person', {query: d.n});
      id = (s?.results?.find(p => p.known_for_department === 'Directing') || s?.results?.[0])?.id;
    }
    if (!id) return;
    const [p, cr] = await Promise.all([tmdb(`/person/${id}`, {language: 'pt-BR'}), tmdb(`/person/${id}/movie_credits`, {language: 'pt-BR'})]);
    let bio = p?.biography || (await tmdb(`/person/${id}`))?.biography || '';
    if (bio.length > 600) bio = bio.slice(0, 600).replace(/\s\S*$/, '') + '…';
    const seen = new Set();
    const list = (cr?.crew || []).filter(m => m.job === 'Director' && !seen.has(m.id) && seen.add(m.id))
      .sort((a, b) => (b.release_date || '0').localeCompare(a.release_date || '0'));
    // Primeiro longa (60 min ou mais), do mais antigo para o mais novo; curtas não contam como estreia.
    // Se uma consulta falhar, a estreia fica desconhecida e o diretor não entra como "em ascensão".
    let debut = null;
    if (d.first >= RISING_SINCE) for (const m of [...list].reverse()) {
      if (!m.release_date || Date.parse(m.release_date) > Date.now()) continue;
      const rec = await movie(m.id);
      if (rec === undefined) break;
      if (rec?.rt >= 60) { debut = +m.release_date.slice(0, 4); break; }
    }
    d.rising = d.wins > 0 && debut >= RISING_SINCE; d.debut = d.rising ? debut : null;
    if (!topKeys.has(d.k) && !d.rising) return;
    chosen.push(d);
    d.id = id; d.ph = p?.profile_path || null; d.bio = bio; d.films = list.map(m => m.id);
    for (const m of list) {
      if (festIds.has(m.id) || extras[m.id]) continue;
      const rec = await movie(m.id), wf = byTmdb.get(m.id);
      extras[m.id] = rec
        ? {...rec, en: wf?.en || null, nf: wf?.nf || null, lk: wf?.lk, aw: wf?.aw || [], d: [d.n]}
        : {id: m.id, ok: 0, t: m.title, ot: m.original_title, y: m.release_date ? +m.release_date.slice(0, 4) : null, p: m.poster_path || null, ov: m.overview || '', aw: wf?.aw || [], d: [d.n], prov: {}};
    }
  });
  const directors = chosen.sort((a, b) => b.wins - a.wins || b.noms - a.noms || a.n.localeCompare(b.n)).map(({t, first, ...d}) => d);
  log(`Diretores: ${directors.length} (${directors.filter(d => d.rising).length} em ascensão), ${Object.keys(extras).length} filmes extras`);

  // 4. notas IMDb / Rotten Tomatoes, aos poucos, dentro da cota diária
  const omdbPath = path.join(CACHE, 'omdb.json');
  const omdb = await readJSON(omdbPath, {});
  const order = [...films].sort((a, b) => (b.y || 0) - (a.y || 0)).map(f => f.imdb)
    .concat(Object.values(extras).filter(f => f.ok).map(f => f.imdb)).filter(Boolean);
  await refreshRatings(omdb, [...new Set(order)]);
  await writeJSON(omdbPath, omdb);
  const rate = f => { const o = f.imdb && omdb[f.imdb]; if (o) { f.im = o.i; f.rot = o.r; } return f; };
  films.forEach(rate); Object.values(extras).forEach(rate);

  // 5. trava de segurança: não sobrescreve um catálogo bom com um quebrado
  if (prev && films.length < prev.films.length * 0.5) throw new Error(`Só ${films.length} filmes (antes ${prev.films.length}); mantendo os dados anteriores.`);
  const updated = new Date().toISOString();
  await writeJSON(path.join(OUT, 'filmes.json'), {updated, films});
  await writeJSON(path.join(OUT, 'diretores.json'), {updated, directors, extras});

  // 6. o que entrou e saiu do streaming desde a rodada anterior
  const histPath = path.join(OUT, 'mudancas.json');
  const hist = await readJSON(histPath, null);
  const {tracked, pending} = acompanhados(new Set((snap?.films || []).map(f => f.tmdb)), hist?.pending || [], unknown);
  const changes = prev ? diff(prev.films, films, tracked, new Set(wd.map(f => f.tmdb))) : [];
  await writeJSON(histPath, {...merge(hist, changes, updated), pending});
  log(`Novidades: ${changes.length} mudanças de streaming`);
  log(`Pronto em ${Math.round((Date.now() - t0) / 1000)}s`);
}
main().catch(e => { console.error('ERRO:', e.message); process.exit(1); });
