#!/usr/bin/env node
// Seleção Oficial — robô diário.
// Coleta prêmios (Wikidata), disponibilidade no Brasil (TMDB) e notas (OMDb)
// e grava public/data/filmes.json, diretores.json e series.json.
// Uso: TMDB_KEY=... OMDB_KEY=... node scripts/build.mjs
import fs from 'node:fs/promises';
import path from 'node:path';
import {diff, merge, acompanhados} from './mudancas.mjs';
import {isAuthorAward, periodOf, topByPeriod} from './diretores.mjs';
import {premiadas, coletar, origem} from './series.mjs';
import {capaOriginal} from './capas.mjs';
import {diaBR, idade, festivaisQuentes, juntarPremios, daVez, idadeDetalhes} from './agenda.mjs';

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
// Agenda (ver data/calendario.json e o README). FORCAR=premios,diretores,detalhes refaz o que for pedido.
const FORCAR = new Set((process.env.FORCAR || '').split(',').map(s => s.trim()).filter(Boolean));
const DIAS_DETALHES = +(process.env.DIAS_DETALHES || 30);   // elenco, trailer, sinopse etc. mudam pouco
const DIAS_DIRETORES = +(process.env.DIAS_DIRETORES || 7);  // filmografias dos diretores
const RODIZIO_EXTRAS = +(process.env.RODIZIO_EXTRAS || 3);  // streaming dos filmes extras: 1/3 por dia
const HOJE = diaBR(Date.now());
// Países: a mesma consulta diária de streaming do TMDB já traz todos; aqui só escolhemos quais guardar.
// Idiomas dos textos (título local, sinopse, gêneros, prêmios, biografias). pt-BR vai dentro de filmes.json;
// os outros, em data/textos/<idioma>.json. O espanhol tem duas versões: os títulos mudam entre Espanha e América Latina.
// Desativado: só Brasil e pt-BR. Para voltar, ponha true aqui e em INTERNACIONAL no public/i18n.js.
const INTERNACIONAL = false;
const PAISES = INTERNACIONAL ? ['BR', 'US', 'ES', 'MX', 'AR'] : ['BR'];
const IDIOMAS = INTERNACIONAL ? ['pt-BR', 'en-US', 'es-ES', 'es-MX'] : ['pt-BR'];
const OUTROS_IDIOMAS = IDIOMAS.slice(1);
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
const WDQS = 'https://query.wikidata.org/sparql';
// Espelho do Wikidata da Universidade de Freiburg: muito mais rápido que o WDQS, com alguns dias de atraso,
// o que não importa aqui (as janelas dos festivais duram semanas). Usado para os prêmios.
const QLEVER = 'https://qlever.dev/api/wikidata';
const PREFIXES = `PREFIX wd: <http://www.wikidata.org/entity/> PREFIX wdt: <http://www.wikidata.org/prop/direct/> PREFIX p: <http://www.wikidata.org/prop/> PREFIX ps: <http://www.wikidata.org/prop/statement/> PREFIX pq: <http://www.wikidata.org/prop/qualifier/> PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>\n`;
async function sparql(query, url = WDQS) {
  if (url === QLEVER) query = PREFIXES + query;
  const host = new URL(url).host;
  for (let a = 0; a < 4; a++) {
    const t = Date.now();
    const r = await fetch(url, {
      method: 'POST',
      headers: {'User-Agent': UA, 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/sparql-results+json'},
      body: new URLSearchParams({query}), signal: AbortSignal.timeout(90000)
    }).catch(e => ({status: e.name === 'TimeoutError' ? 'sem resposta em 90 s' : e.cause?.code || e.message}));
    let status = r.status;
    if (r.ok) { try { return (await r.json()).results.bindings; } catch { status = 'resposta cortada'; } }   // JSON cortado = estourou o tempo
    // O QLever limita consultas seguidas (429); nesse caso vale mais ir direto ao WDQS do que esperar.
    if (url === QLEVER && status === 429) throw new Error('limite de consultas do QLever');
    const wait = status === 429 ? Math.min(120, Math.max(65, +r.headers.get('retry-after') || 0)) : 4 * (a + 1);
    console.warn(`  ${host}: tentativa ${a + 1} falhou (${status}) após ${Math.round((Date.now() - t) / 1000)} s; nova tentativa em ${wait} s`);
    if ([500, 502, 504, 'resposta cortada', 'sem resposta em 90 s'].includes(status) && a >= 1) throw new Error('timeout');
    await sleep(1000 * wait);
  }
  throw new Error(`${host} indisponível`);
}
async function festAwards(labels) {
  const rows = await sparql(`SELECT DISTINCT ?award ?awardLabel ?le ?ls WHERE {
    VALUES ?fname { ${labels.map(l => `"${l}"@en`).join(' ')} }
    ?fest rdfs:label ?fname .
    { ?award (wdt:P31|wdt:P279|wdt:P361|wdt:P1027)? ?fest . }
    # Os prêmios de Cannes (Palma de Ouro etc.) são de uma categoria, e só ela aponta para o festival.
    UNION { ?cat wdt:P1027 ?fest . ?award wdt:P31 ?cat . }
    OPTIONAL { ?award rdfs:label ?le FILTER(LANG(?le) = "en") }
    OPTIONAL { ?award rdfs:label ?ls FILTER(LANG(?ls) = "es") }
    SERVICE wikibase:label { bd:serviceParam wikibase:language "pt-br,pt,en,mul". }
  }`);
  // l (português) é a chave usada nos filmes; le e ls são as traduções para os outros idiomas.
  const limpa = v => v ? v.replace(/^(Anexo|Annex|List of):\s*/i, '') : null;   // alguns rótulos são nomes de listas da Wikipédia
  return rows.map(r => ({q: qid(r.award.value), l: r.awardLabel?.value || '', le: limpa(r.le?.value), ls: limpa(r.ls?.value)}))
    .filter(a => a.l && !/^Q\d+$/.test(a.l));
}
async function statements(ids, url) {
  return sparql(`SELECT ?film ?tmdb ?award ?k ?t WHERE {
    VALUES ?award { ${ids.map(i => 'wd:' + i).join(' ')} }
    { ?film p:P166 ?st . ?st ps:P166 ?award . BIND("w" AS ?k) }
    UNION { ?film p:P1411 ?st . ?st ps:P1411 ?award . BIND("n" AS ?k) }
    UNION { ?x p:P166 ?st . ?st ps:P166 ?award ; pq:P1686 ?film . BIND("w" AS ?k) }
    UNION { ?x p:P1411 ?st . ?st ps:P1411 ?award ; pq:P1686 ?film . BIND("n" AS ?k) }
    ?film wdt:P4947 ?tmdb .
    OPTIONAL { ?st pq:P585 ?t }
  }`, url);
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
// Prêmios e indicações de um festival, já com o nome do prêmio: [{q, tmdb, a, y, w}].
// Primeiro o QLever, com o festival inteiro numa consulta (uns 12 s até no Oscar). Se falhar, o WDQS,
// um prêmio por consulta: juntos, um item caro derruba a consulta por tempo; separados, cada um leva segundos.
// reserva = false (janela de festival): se o QLever falhar, o festival fica para o dia seguinte.
async function festivalRows(key, awards, reserva = true) {
  const label = new Map(awards.map(a => [a.q, a.l]));
  let rows;
  try { rows = await statements(awards.map(a => a.q), QLEVER); }
  catch (e) {
    if (!reserva) throw new Error(`QLever falhou (${e.message}); fica para a próxima rodada`);
    console.warn(`  ${key}: QLever falhou (${e.message}); consultando o WDQS prêmio a prêmio`);
    rows = [];
    await pool(awards, 3, async a => {
      try { rows.push(...await statements([a.q], WDQS)); }
      catch { console.warn('  prêmio ignorado (consulta falhou):', a.q); }
    });
  }
  const out = [];
  for (const r of rows) {
    const a = label.get(qid(r.award.value)); if (!a) continue;
    out.push({q: qid(r.film.value), tmdb: +r.tmdb.value, a, y: r.t ? +r.t.value.slice(0, 4) : null, w: r.k.value === 'w' ? 1 : 0});
  }
  return out;
}
// Reconstrução completa (mensal): todos os prêmios de todos os festivais, desde sempre.
async function loadWikidata() {
  const films = [], awardsBy = {};
  for (const [key, labels] of Object.entries(FESTS)) {
    const t = Date.now();
    awardsBy[key] = await festAwards(labels);
    const rows = await festivalRows(key, awardsBy[key]);
    juntarPremios(films, key, rows);
    log(`Wikidata ${key}: ${awardsBy[key].length} prêmios, ${rows.length} registros em ${Math.round((Date.now() - t) / 1000)}s`);
  }
  for (const f of films) f.lk = null;   // enrichFilms preenche
  await enrichFilms(films);
  log(`Wikidata: ${films.length} filmes com ID do TMDB`);
  return {films, awards: awardsBy};
}
// Janela de festival: o festival inteiro de novo (é rápido no QLever), juntado à cópia existente.
async function refreshFestival(snap, key) {
  const t = Date.now();
  const awards = snap.awards?.[key] || await festAwards(FESTS[key]);
  (snap.awards ??= {})[key] = awards;
  const rows = await festivalRows(key, awards, false);
  const {novos, entraram} = juntarPremios(snap.films, key, rows);
  if (novos.length) await enrichFilms(novos);
  log(`Wikidata ${key} (janela do festival): ${rows.length} registros, ${entraram} prêmios novos, ${novos.length} filmes novos, em ${Math.round((Date.now() - t) / 1000)}s`);
  return entraram;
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
// Nos outros países, a classificação vai como vem (PG-13, 16, B15...).
const certOf = (d, c = 'BR') => (d.release_dates?.results || []).find(r => r.iso_3166_1 === c)?.release_dates
  .map(r => c === 'BR' ? rating(r.certification || '') : (r.certification || '').trim() || null).find(Boolean) || null;
const certsOf = d => Object.fromEntries(PAISES.map(c => [c, certOf(d, c)]).filter(([, v]) => v));
// Streaming muda todo dia; o resto (elenco, trailer, sinopse...) quase nunca. Por isso são duas consultas:
// providers() roda todo dia, details() só quando o filme entra no streaming ou os detalhes passam de DIAS_DETALHES.
const detCache = new Map();   // id -> detalhes já publicados (filmes.json e extras), com dt = dia da consulta
let minCache = {};            // id -> [ano, duração, capa original, países de origem]: o mínimo de qualquer filme já visto (data/tmdb.json)
let detalhesBaixados = 0;
async function providers(id) {
  const d = await tmdb(`/movie/${id}/watch/providers`);
  return d && porPais(d);
}
function porPais(d) {
  const pv = {};
  for (const c of PAISES) {
    const r = d.results?.[c], prov = {};
    if (r) for (const [list, kind] of [['flatrate', 'sub'], ['ads', 'sub'], ['free', 'sub'], ['rent', 'rent'], ['buy', 'rent']])
      for (const p of r[list] || []) { const s = svcOf(p); if (s) prov[s] = (kind === 'sub' || prov[s] === 'sub') ? 'sub' : 'rent'; }
    if (Object.keys(prov).length) pv[c] = prov;
  }
  return pv;   // {BR: {netflix: 'sub'}, US: {...}}: só os países onde o filme está em algum dos serviços
}
async function details(id, ok) {
  const d = await tmdb(`/movie/${id}`, {language: 'pt-BR', append_to_response: 'videos,credits,release_dates', include_video_language: 'pt,en,null'});
  if (!d) return d;
  detalhesBaixados++;
  // Textos nos outros idiomas, só para filmes que aparecem no catálogo. Sinopse vazia num idioma: vale a em inglês.
  const tx = {};
  if (ok) await Promise.all(OUTROS_IDIOMAS.map(async L => {
    const e = await tmdb(`/movie/${id}`, {language: L});
    if (e) tx[L] = [e.title || d.title, e.overview || '', (e.genres || []).map(g => g.name)];
  }));
  const enOv = tx['en-US']?.[1] || '';
  let ov = d.overview || '';
  if (ok && !ov) ov = enOv || (await tmdb(`/movie/${id}`, {language: 'en-US'}))?.overview || '';
  // Sinopse vazia: primeiro a outra variante do mesmo idioma (es-MX ↔ es-ES), depois inglês, depois português.
  for (const L of OUTROS_IDIOMAS) if (tx[L] && !tx[L][1]) tx[L][1] = OUTROS_IDIOMAS.filter(o => o !== L && o.slice(0, 2) === L.slice(0, 2)).map(o => tx[o]?.[1]).find(Boolean) || enOv || ov;
  const det = {id, t: d.title, ot: d.original_title, ol: d.original_language,
    y: d.release_date ? +d.release_date.slice(0, 4) : null, rt: d.runtime || null, p: d.poster_path || null,
    ov, g: (d.genres || []).map(g => g.name), imdb: d.imdb_id || null,
    oc: origem(d), va: d.vote_average ? +d.vote_average.toFixed(1) : null, vc: d.vote_count || 0, tr: pickTrailer(d), cast: castOf(d), cert: certOf(d), ct: certsOf(d), tx, dt: HOJE};
  detCache.set(id, det);
  return det;
}
// Capa no idioma original. undefined: a consulta falhou, tenta na próxima rodada.
// Sem language, /images devolve os cartazes de todos os idiomas.
async function capa(tipo, id, ol) {
  const d = await tmdb(`/${tipo}/${id}/images`);
  return d ? capaOriginal(d.posters, ol) : undefined;
}
const movies = new Map();
function movie(id) { if (!movies.has(id)) movies.set(id, fetchMovie(id)); return movies.get(id); }
// undefined: a consulta falhou; null: o TMDB não conhece o filme. Fora do streaming, o registro
// só traz ano e duração (o que os diretores usam); disponível, traz tudo.
// ok: está em algum dos serviços em algum dos PAISES. prov repete o Brasil (compatibilidade).
async function fetchMovie(id) {
  const pv = await providers(id);
  if (!pv) return pv;
  const ok = Object.keys(pv).length > 0;
  let det = detCache.get(id), [, , po, oc] = minCache[id] || [], revisar = po === undefined;
  const vencido = !det || FORCAR.has('detalhes') || idadeDetalhes(det, HOJE, DIAS_DETALHES) >= DIAS_DETALHES
    || (ok && OUTROS_IDIOMAS.some(L => !det.tx?.[L]));
  if ((ok && vencido) || !minCache[id]) {
    const d = await details(id, ok);
    if (d) { det = d; revisar = true; } else if (d === null) return null; else if (ok && !det) return undefined;
  }
  if (det?.oc) oc = det.oc;
  // Registros antigos não têm o país, e os fora do streaming não têm o idioma original: os dois vêm do filme.
  let ol = det?.ol;
  if (oc === undefined || (revisar && !ol)) {
    const d = await tmdb(`/movie/${id}`);
    if (d) { ol ||= d.original_language; oc = origem(d); }
  }
  if (revisar && ol) { const nova = await capa('movie', id, ol); if (nova !== undefined) po = nova; }
  const [y = null, rt = null] = det ? [det.y, det.rt] : minCache[id] || [];
  if (det || minCache[id]) minCache[id] = po === undefined ? [y, rt] : oc === undefined ? [y, rt, po] : [y, rt, po, oc];
  return ok ? {...det, id, ok: 1, po, oc, pv, prov: pv.BR || {}} : {id, ok: 0, y, rt, po, oc, pv: {}, prov: {}};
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

/* ---------------- séries ---------------- */
// Classificação das séries: no TMDB vem em content_ratings, não em release_dates.
function certTV(d, c) {
  const v = (d.content_ratings?.results || []).find(r => r.iso_3166_1 === c)?.rating?.trim();
  return v ? (c === 'BR' ? rating(v) : v) : null;
}
// Uma falha aqui não derruba os filmes: a aba fica com os dados anteriores.
async function loadSeries() {
  const snapPath = path.join(CACHE, 'series.json');
  const prev = await readJSON(path.join(OUT, 'series.json'), null);
  try {
    const snap = await readJSON(snapPath, null);
    const novo = await premiadas({snap, agora: Date.now(), forcar: FORCAR.has('series') || FORCAR.has('premios'), sparql, QLEVER, log});
    if (!novo) return prev?.series || null;
    if (novo !== snap) await writeJSON(snapPath, novo);
    return await coletar({lista: novo.series, anterior: prev?.series, tmdb, pool, log, hoje: HOJE, paises: PAISES, idiomas: OUTROS_IDIOMAS,
      provedores: d => porPais(d || {}), trailer: pickTrailer, classificacao: certTV, capa: (id, ol) => capa('tv', id, ol)});
  } catch (e) {
    if (e.fatal) throw e;
    console.warn(`Séries falharam (${e.message}); mantidos os dados anteriores`);
    return prev?.series || null;
  }
}

/* ---------------- principal ---------------- */
async function main() {
  const t0 = Date.now();
  // 1. prêmios. Reconstrução completa a cada WD_MAX_AGE_DAYS (padrão 30); nas janelas dos festivais
  // (data/calendario.json), o festival de novo, todo dia, pelo QLever; fora delas, nenhuma consulta.
  const snapPath = path.join(CACHE, 'wikidata.json');
  const snap = await readJSON(snapPath, null);
  const estadoPath = path.join(CACHE, 'estado.json');
  const estado = await readJSON(estadoPath, {});
  const cal = await readJSON(path.join(CACHE, 'calendario.json'), {janelas: []});
  let wd = null, premiosMudaram = false, awardsAll = {};
  const maxAge = +(process.env.WD_MAX_AGE_DAYS || 30) * DAY;
  const completa = FORCAR.has('premios') || !snap || snap.v !== WD_VERSION || Date.now() - snap.ts >= maxAge;
  if (completa) {
    log(`Wikidata: reconstrução completa (${snap ? 'cópia de ' + diaBR(snap.ts) : 'sem cópia'})`);
    let full = null;
    try { full = await loadWikidata(); } catch (e) { console.warn('Wikidata falhou:', e.message); }
    if (full && snap && full.films.length < snap.films.length * 0.8) { console.warn(`Wikidata veio incompleto (${full.films.length} vs ${snap.films.length}); usando a cópia anterior`); full = null; }
    if (full) { wd = full.films; premiosMudaram = true; awardsAll = full.awards; await writeJSON(snapPath, {ts: Date.now(), v: WD_VERSION, awards: full.awards, films: wd}); }
  }
  if (!wd && snap) {
    wd = snap.films; awardsAll = snap.awards ??= {};
    const quentes = completa ? [] : festivaisQuentes(cal.janelas, HOJE);
    if (!completa) log(`Wikidata: cópia de ${diaBR(snap.ts)}; ${quentes.length ? 'janela aberta: ' + quentes.join(', ') : 'nenhum festival em janela, sem consultas'}`);
    let sujo = quentes.length > 0;
    for (const key of quentes) {
      try { if (await refreshFestival(snap, key)) premiosMudaram = true; (estado.janelas ??= {})[key] = HOJE; }
      catch (e) { console.warn(`Wikidata ${key} falhou (${e.message}); mantida a cópia`); }
    }
    if (wd.some(f => !f.lk)) {   // cópia antiga, sem os IDs dos serviços: completa sem refazer os prêmios
      try { await enrichFilms(wd.filter(f => !f.lk)); sujo = true; log('Wikidata: IDs dos serviços adicionados à cópia'); }
      catch (e) { console.warn('IDs dos serviços indisponíveis:', e.message); }
    }
    if (sujo) await writeJSON(snapPath, snap);   // mantém ts: a idade é a da última completa
  }
  if (!wd) throw new Error('Sem dados de prêmios: o Wikidata falhou e não há cópia anterior.');
  // Nomes dos prêmios nos outros idiomas: vêm com a lista de prêmios de cada festival (1 consulta rápida por festival).
  const semNomes = Object.keys(FESTS).filter(k => !awardsAll[k]?.some(a => 'le' in a));
  for (const k of semNomes) {
    try { awardsAll[k] = await festAwards(FESTS[k]); } catch (e) { console.warn(`Nomes dos prêmios de ${k} indisponíveis (${e.message})`); }
  }
  if (semNomes.length) {
    log(`Wikidata: nomes dos prêmios em inglês e espanhol para ${semNomes.join(', ')}`);
    if (snap && wd === snap.films) await writeJSON(snapPath, snap); else await writeJSON(snapPath, {ts: Date.now(), v: WD_VERSION, awards: awardsAll, films: wd});
  }
  const nomesPremios = {'en-US': {}, 'es-ES': {}, 'es-MX': {}};
  for (const a of Object.values(awardsAll).flat()) {
    if (a.le) nomesPremios['en-US'][a.l] = a.le;
    if (a.ls || a.le) nomesPremios['es-ES'][a.l] = nomesPremios['es-MX'][a.l] = a.ls || a.le;   // sem nome em espanhol, vale o inglês
  }
  const byTmdb = new Map(wd.map(f => [f.tmdb, f]));

  // 2. streaming no Brasil para todos os filmes premiados/indicados
  // Se a consulta de um filme falhar, mantém o registro anterior: falha não é saída do catálogo.
  const prev = await readJSON(path.join(OUT, 'filmes.json'), null);
  const prevDirs = await readJSON(path.join(OUT, 'diretores.json'), null);
  const before = new Map((prev?.films || []).map(f => [f.id, f]));
  const prevTextos = Object.fromEntries(await Promise.all(OUTROS_IDIOMAS.map(async L => [L, await readJSON(path.join(OUT, 'textos', L + '.json'), {})])));
  const textoAnterior = (L, id) => prevTextos[L].films?.[id];
  const minPath = path.join(CACHE, 'tmdb.json');
  minCache = await readJSON(minPath, {});
  for (const f of [...(prev?.films || []), ...Object.values(prevDirs?.extras || {})]) {
    if (f.ok) detCache.set(f.id, {...f, tx: Object.fromEntries(OUTROS_IDIOMAS.map(L => [L, textoAnterior(L, f.id)]).filter(([, v]) => v))});
    if (!minCache[f.id] && f.y !== undefined && f.rt !== undefined) minCache[f.id] = [f.y ?? null, f.rt ?? null];
  }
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
  log(`TMDB: ${films.length} de ${wd.length} disponíveis em algum país (${PAISES.map(c => c + ' ' + films.filter(f => f.pv?.[c]).length).join(', ')}); ${detalhesBaixados} detalhes baixados`);

  // 3. diretores de destaque em cada período, os em ascensão, e a filmografia de cada um.
  // As filmografias mudam pouco: refeitas a cada DIAS_DIRETORES ou quando entram prêmios novos.
  // Nos outros dias, os diretores se repetem e só o streaming dos filmes extras é revisto, em rodízio.
  const semBios = prevDirs?.directors?.length && !OUTROS_IDIOMAS.every(L => prevTextos[L].bio);
  const refazerDiretores = FORCAR.has('diretores') || premiosMudaram || !prevDirs?.directors?.length || semBios
    || idade(estado.diretores, HOJE) >= DIAS_DIRETORES;
  let directors, extras;
  if (refazerDiretores) {
  log(`Diretores: refazendo (${premiosMudaram ? 'prêmios novos' : estado.diretores ? 'última vez em ' + estado.diretores : 'primeira vez'})`);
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
  extras = {}; const festIds = new Set(films.map(f => f.id)), chosen = [];
  await pool(pick, 4, async d => {
    let id = d.t;
    if (!id) {
      const s = await tmdb('/search/person', {query: d.n});
      id = (s?.results?.find(p => p.known_for_department === 'Directing') || s?.results?.[0])?.id;
    }
    if (!id) return;
    const [p, cr, pe, ps] = await Promise.all([tmdb(`/person/${id}`, {language: 'pt-BR'}), tmdb(`/person/${id}/movie_credits`, {language: 'pt-BR'}),
      tmdb(`/person/${id}`, {language: 'en-US'}), tmdb(`/person/${id}`, {language: 'es-ES'})]);
    const corta = b => b.length > 600 ? b.slice(0, 600).replace(/\s\S*$/, '') + '…' : b;
    const bioEn = pe?.biography || '';   // sem language, o TMDB devolve em inglês
    const bio = corta(p?.biography || bioEn), bioEs = corta(ps?.biography || bioEn);
    d.bios = {'en-US': corta(bioEn), 'es-ES': bioEs, 'es-MX': bioEs};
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
      // Fora do streaming, o cartão (apagado) usa os dados da filmografia, sem consultar os detalhes.
      extras[m.id] = rec?.ok
        ? {...rec, en: wf?.en || null, nf: wf?.nf || null, lk: wf?.lk, aw: wf?.aw || [], d: [d.n]}
        : {id: m.id, ok: 0, t: m.title, ot: m.original_title, y: rec?.y ?? (m.release_date ? +m.release_date.slice(0, 4) : null), rt: rec?.rt ?? null, p: m.poster_path || null, po: rec?.po, oc: rec?.oc, ov: m.overview || '', aw: wf?.aw || [], d: [d.n], pv: {}, prov: {}};
    }
  });
  directors = chosen.sort((a, b) => b.wins - a.wins || b.noms - a.noms || a.n.localeCompare(b.n)).map(({t, first, ...d}) => d);
  log(`Diretores: ${directors.length} (${directors.filter(d => d.rising).length} em ascensão), ${Object.keys(extras).length} filmes extras`);
  estado.diretores = HOJE;
  } else {
    // Mesmos diretores de antes. Filmes premiados já foram consultados hoje; os demais, 1/RODIZIO_EXTRAS por dia.
    directors = prevDirs.directors; extras = {};
    const ids = Object.keys(prevDirs.extras).map(Number);
    const hoje = ids.filter(id => !byTmdb.has(id) && daVez(id, HOJE, RODIZIO_EXTRAS));
    await pool(hoje, 20, async id => { await movie(id); });
    for (const id of ids) {
      const old = prevDirs.extras[id], f = byTmdb.get(id);
      const rec = f ? f.rec : (movies.has(id) ? await movie(id) : undefined);
      if (!rec) { extras[id] = old; continue; }   // não era a vez dele, ou a consulta falhou: fica como estava
      extras[id] = rec.ok ? {...old, ...rec} : {...old, po: rec.po, oc: rec.oc, ok: 0, pv: {}, prov: {}};
    }
    log(`Diretores: mantidos os ${directors.length} de ${estado.diretores}; streaming revisto em ${hoje.length} de ${ids.length} filmes extras (rodízio de ${RODIZIO_EXTRAS} dias)`);
  }

  const series = await loadSeries();

  // 4. notas IMDb / Rotten Tomatoes, aos poucos, dentro da cota diária
  const omdbPath = path.join(CACHE, 'omdb.json');
  const omdb = await readJSON(omdbPath, {});
  const order = [...films].sort((a, b) => (b.y || 0) - (a.y || 0)).map(f => f.imdb)
    .concat((series || []).map(f => f.imdb), Object.values(extras).filter(f => f.ok).map(f => f.imdb)).filter(Boolean);
  await refreshRatings(omdb, [...new Set(order)]);
  await writeJSON(omdbPath, omdb);
  const rate = f => { const o = f.imdb && omdb[f.imdb]; if (o) { f.im = o.i; f.rot = o.r; } return f; };
  films.forEach(rate); Object.values(extras).forEach(rate); series?.forEach(rate);

  // 5. trava de segurança: não sobrescreve um catálogo bom com um quebrado
  const antes = prev?.films.filter(f => !f.pv || PAISES.some(c => f.pv[c])).length || 0;
  if (films.length < antes * 0.5) throw new Error(`Só ${films.length} filmes (antes ${antes}); mantendo os dados anteriores.`);
  const updated = new Date().toISOString();
  // Textos dos outros idiomas saem dos registros para data/textos/<idioma>.json; quem não foi consultado hoje
  // (rodízio, falha) fica com o texto da rodada anterior.
  const textos = Object.fromEntries(OUTROS_IDIOMAS.map(L => [L, {updated, films: {}, bio: {}, aw: nomesPremios[L]}]));
  const separa = r => {
    for (const L of OUTROS_IDIOMAS) { const t = r.tx?.[L] || (r.ok ? textoAnterior(L, r.id) : null); if (t) textos[L].films[r.id] = t; }
    const {tx, ...base} = r; return base;
  };
  const filmsOut = films.map(separa);
  const extrasOut = Object.fromEntries(Object.entries(extras).map(([id, r]) => [id, separa(r)]));
  const directorsOut = directors.map(({bios, ...d}) => {
    for (const L of OUTROS_IDIOMAS) { const b = bios?.[L] ?? prevTextos[L].bio?.[d.k]; if (b) textos[L].bio[d.k] = b; }
    return d;
  });
  await writeJSON(path.join(OUT, 'filmes.json'), {updated, paises: PAISES, films: filmsOut});
  await writeJSON(path.join(OUT, 'diretores.json'), {updated, directors: directorsOut, extras: extrasOut});
  for (const L of OUTROS_IDIOMAS) await writeJSON(path.join(OUT, 'textos', L + '.json'), textos[L]);

  if (series) await writeJSON(path.join(OUT, 'series.json'), {updated, series});

  await writeJSON(minPath, minCache);
  await writeJSON(estadoPath, estado);

  // 6. o que entrou e saiu do streaming desde a rodada anterior, em cada país (mudancas.json é o Brasil;
  // os outros, mudancas-<PAÍS>.json). Um país só começa a contar na rodada seguinte à primeira em que foi guardado.
  const brHist = await readJSON(path.join(OUT, 'mudancas.json'), null);
  const {tracked, pending} = acompanhados(new Set((snap?.films || []).map(f => f.tmdb)), brHist?.pending || [], unknown);
  const current = new Set(wd.map(f => f.tmdb)), contagem = [];
  const noPais = (list, c) => list.map(f => ({...f, prov: f.pv ? f.pv[c] || {} : c === 'BR' ? f.prov || {} : {}}));
  for (const c of PAISES) {
    const histPath = path.join(OUT, c === 'BR' ? 'mudancas.json' : `mudancas-${c}.json`);
    const hist = c === 'BR' ? brHist : await readJSON(histPath, null);
    const conhecido = c === 'BR' || prev?.paises?.includes(c);
    const changes = prev && conhecido ? diff(noPais(prev.films, c), noPais(filmsOut, c), tracked, current) : [];
    await writeJSON(histPath, {...merge(hist, changes, updated), ...(c === 'BR' ? {pending} : {})});
    contagem.push(`${c} ${changes.length}`);
  }
  log(`Novidades: mudanças de streaming por país: ${contagem.join(', ')}`);
  log(`Pronto em ${Math.round((Date.now() - t0) / 1000)}s`);
}
main().catch(e => { console.error('ERRO:', e.message); process.exit(1); });
