// Aba Séries: só premiadas (Wikidata) e disponíveis no streaming (TMDB).
// Recebe as funções de consulta do build.mjs, para ser testável sem rede nem chave.

export const DIAS_SERIES = 7;   // idade máxima da cópia dos prêmios (uma consulta leve)

// Categorias que não contam: técnicas, música, e voz, narração e apresentação.
// "Music" sozinho não serve: há melhor série "Variety, Music or Comedy" e "Musical or Comedy".
const TECNICO = /craft|creative arts|technical|editing|cinematograph|photography|camera|lighting|sound|mixing|costume|make-?up|hair|prosthetic|art direct|design|visual effects|special effects|casting|stunt|choreograph|title|achievement in animation/i;
const MUSICA = /music (composition|direction|supervision)|music and lyrics|theme|song|score|composer|original( dramatic)? music/i;
const VOZ = /voice|narrat|\bhost\b|individual performance/i;

// De qual premiação é o prêmio, pelo nome em inglês. null: não conta.
export function premiacao(nome) {
  if (TECNICO.test(nome) || MUSICA.test(nome) || VOZ.test(nome)) return null;
  if (/guest|daytime|sports|news (and|&) documentary|technology|engineering|portug|ital/i.test(nome)) return null;
  if (/peabody/i.test(nome)) return 'peabody';
  if (/emmy/i.test(nome)) return 'emmy';
  if (/golden globe/i.test(nome)) return 'globo';
  if (/bafta|british academy/i.test(nome)) return 'bafta';
  if (/screen actors guild|^actor award/i.test(nome)) return 'sag';
  if (/^critics.? choice/i.test(nome)) return 'critics';
  return null;
}

// Prêmios ganhos pela série, ou por alguém por causa dela (qualificador "por qual obra").
export const CONSULTA = `SELECT ?s ?tmdb ?award ?le ?lp ?ls ?t WHERE {
  { ?s p:P166 ?st . ?st ps:P166 ?award . } UNION { ?x p:P166 ?st . ?st ps:P166 ?award ; pq:P1686 ?s . }
  ?s wdt:P4983 ?tmdb .
  ?award rdfs:label ?le FILTER(LANG(?le) = "en")
  FILTER(REGEX(?le, "Emmy|Golden Globe|British Academy|BAFTA|Screen Actors Guild|Actor Award|Critics. Choice|Peabody"))
  OPTIONAL { ?award rdfs:label ?lp FILTER(LANG(?lp) = "pt") }
  OPTIONAL { ?award rdfs:label ?ls FILTER(LANG(?ls) = "es") }
  OPTIONAL { ?st pq:P585 ?t }
}`;

const qid = uri => uri.slice(uri.lastIndexOf('/') + 1);
const limpa = v => v?.replace(/^(Anexo|Annex|List of):\s*/i, '');   // alguns rótulos são nomes de listas da Wikipédia

export function juntar(rows) {
  const out = new Map();
  for (const r of rows) {
    const f = premiacao(r.le.value); if (!f) continue;
    const q = qid(r.s.value), y = r.t ? +r.t.value.slice(0, 4) : null, en = r.le.value;
    let s = out.get(q);
    if (!s) { s = {q, tmdb: +r.tmdb.value, en: null, nf: null, lk: {}, aw: []}; out.set(q, s); }
    const a = limpa(r.lp?.value) || en;
    if (!s.aw.some(x => x.f === f && x.le === en && x.y === y)) s.aw.push({f, a, le: en, ls: limpa(r.ls?.value) || en, y});
  }
  // O mesmo prêmio com e sem data é um só.
  for (const s of out.values()) s.aw = s.aw.filter(a => a.y || !s.aw.some(b => b !== a && b.y && b.f === a.f && b.le === a.le));
  return [...out.values()];
}

// Título em inglês e IDs nos serviços.
async function completar(list, sparql) {
  const byQ = new Map(list.map(s => [s.q, s])), ids = [...byQ.keys()];
  for (let i = 0; i < ids.length; i += 250) {
    const rows = await sparql(`SELECT ?s ?en ?nf ?pv ?ap ?dp ?hb WHERE {
      VALUES ?s { ${ids.slice(i, i + 250).map(q => 'wd:' + q).join(' ')} }
      OPTIONAL { ?s rdfs:label ?en FILTER(LANG(?en) = "en") }
      OPTIONAL { ?s wdt:P1874 ?nf }
      OPTIONAL { ?s wdt:P8055 ?pv }
      OPTIONAL { ?s wdt:P9751 ?ap }
      OPTIONAL { ?s wdt:P7596 ?dp }
      OPTIONAL { ?s wdt:P8298 ?hb }
    }`);
    for (const r of rows) {
      const s = byQ.get(qid(r.s.value)); if (!s) continue;
      s.en ||= r.en?.value || null;
      s.nf ||= r.nf?.value || null;
      for (const [k, v] of [['prime', r.pv], ['apple', r.ap], ['disney', r.dp], ['hbo', r.hb]]) if (v && !s.lk[k]) s.lk[k] = v.value;
    }
  }
}

// Cópia dos prêmios em data/series.json: {ts, series}. Se a consulta falhar ou vier incompleta, vale a anterior.
export async function premiadas({snap, agora, forcar, sparql, QLEVER, log}) {
  if (snap && !forcar && agora - snap.ts < DIAS_SERIES * 864e5) return snap;
  try {
    let rows;
    try { rows = await sparql(CONSULTA, QLEVER); }
    catch (e) { log(`Séries: QLever falhou (${e.message}); consultando o WDQS`); rows = await sparql(CONSULTA); }
    const series = juntar(rows);
    if (!series.length || (snap && series.length < snap.series.length * 0.8)) throw new Error(`resposta incompleta (${series.length} séries)`);
    await completar(series, sparql);
    log(`Séries: ${series.length} premiadas no Wikidata`);
    return {ts: agora, series};
  } catch (e) {
    log(`Séries: prêmios indisponíveis (${e.message})${snap ? '; usando a cópia anterior' : ''}`);
    return snap;
  }
}

// Fora da aba: noticiário, talk show e reality (IDs de gênero e tipos do TMDB).
const FORA_GENERO = new Set([10763, 10764, 10767]), FORA_TIPO = new Set(['News', 'Talk Show', 'Reality', 'Video']);
const SITUACAO = {Ended: 'ended', Canceled: 'canceled'};

// Temporadas que já estrearam (sem contar especiais); o total do TMDB inclui as só anunciadas.
export function temporadas(d, hoje) {
  const n = (d.seasons || []).filter(s => s.season_number > 0 && s.air_date && s.air_date <= hoje).length;
  return n || d.number_of_seasons || null;
}

// Países de origem (códigos ISO); filmes sem o campo usam os países de produção.
export const origem = d => d.origin_country?.length ? d.origin_country : (d.production_countries || []).map(c => c.iso_3166_1);

// Um registro da aba a partir da resposta do TMDB. null: não entra (gênero, ou fora do streaming).
export function registro(d, base, {hoje, paises, idiomas, generos, provedores, trailer, classificacao}) {
  if (FORA_TIPO.has(d.type) || (d.genres || []).some(g => FORA_GENERO.has(g.id))) return null;
  const pv = provedores(d['watch/providers']);
  if (!Object.keys(pv).length) return null;
  const trad = L => (d.translations?.translations || []).find(t => t.iso_639_1 === L.slice(0, 2) && t.iso_3166_1 === L.slice(3))?.data;
  const nomeGeneros = L => (d.genres || []).map(g => generos[L]?.[g.id] || g.name);
  const enNome = trad('en-US')?.name || (d.original_language === 'en' ? d.original_name : base.en) || null;
  const enOv = trad('en-US')?.overview || '';
  const tx = Object.fromEntries(idiomas.map(L => [L, [trad(L)?.name || enNome || d.original_name, trad(L)?.overview || enOv || d.overview || '', nomeGeneros(L)]]));
  const ct = Object.fromEntries(paises.map(c => [c, classificacao(d, c)]).filter(([, v]) => v));
  const ano = v => v ? +v.slice(0, 4) : null;
  return {
    id: d.id, tv: 1, oc: origem(d), t: d.name, ot: d.original_name, ol: d.original_language, en: enNome,
    date: d.first_air_date || null, y: ano(d.first_air_date), ye: ano(d.last_air_date), se: temporadas(d, hoje),
    st: SITUACAO[d.status] || 'on', fm: d.type === 'Miniseries' ? 'mini' : d.type === 'Documentary' || (d.genres || []).some(g => g.id === 99) ? 'doc' : 'series',
    p: d.poster_path || null, ov: d.overview || enOv, g: (d.genres || []).map(g => g.name), imdb: d.external_ids?.imdb_id || null,
    va: d.vote_average ? +d.vote_average.toFixed(1) : null, vc: d.vote_count || 0, tr: trailer(d),
    d: (d.created_by || []).map(c => c.name), cast: (d.aggregate_credits?.cast || []).slice(0, 6).map(c => c.name),
    cert: ct.BR || null, ct, pv, nf: base.nf, lk: base.lk, aw: base.aw, tx
  };
}

export async function coletar({lista, anterior, tmdb, pool, log, capa, ...opts}) {
  const generos = {};
  for (const L of opts.idiomas) generos[L] = Object.fromEntries(((await tmdb('/genre/tv/list', {language: L}))?.genres || []).map(g => [g.id, g.name]));
  const antes = new Map((anterior || []).map(s => [s.id, s])), out = [];
  let falhas = 0;
  await pool(lista, 20, async base => {
    const d = await tmdb(`/tv/${base.tmdb}`, {language: 'pt-BR', include_video_language: 'pt,en,null',
      append_to_response: 'watch/providers,videos,aggregate_credits,content_ratings,external_ids,translations'});
    if (d === undefined) { falhas++; const old = antes.get(base.tmdb); if (old) out.push(old); return; }   // falha não é saída
    const r = d && registro(d, base, {...opts, generos});
    if (!r) return;
    // A capa original quase nunca muda: consultada uma vez só.
    const old = antes.get(r.id);
    r.po = old?.po !== undefined ? old.po : await capa(r.id, r.ol);
    out.push(r);
  });
  if (falhas > lista.length * 0.2) throw new Error('o TMDB falhou em mais de 20% das séries');
  const comparaveis = (anterior || []).filter(s => opts.paises.some(c => s.pv?.[c])).length;
  if (out.length < comparaveis * 0.5) throw new Error(`só ${out.length} séries (antes ${comparaveis})`);
  log(`Séries: ${out.length} de ${lista.length} disponíveis em algum país`);
  return out.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
}
