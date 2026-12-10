// O que o robô precisa atualizar hoje. Funções puras, testadas em agenda.test.mjs.
export const DAY = 864e5;
export const diaBR = t => new Date(t).toLocaleDateString('en-CA', {timeZone: 'America/Sao_Paulo'});   // YYYY-MM-DD
export const idade = (dia, hoje) => dia ? Math.round((Date.parse(hoje) - Date.parse(dia)) / DAY) : Infinity;

// Festivais com janela aberta hoje. Janelas são MM-DD recorrentes e podem virar o ano (12-05 → 02-10).
export function festivaisQuentes(janelas, hoje) {
  const md = hoje.slice(5);
  return [...new Set(janelas.filter(j => j.de <= j.ate ? (md >= j.de && md <= j.ate) : (md >= j.de || md <= j.ate)).map(j => j.f))];
}

// Junta à cópia do Wikidata os prêmios recentes de um festival. Nunca apaga nada
// (correções e remoções ficam para a reconstrução completa). Devolve os filmes novos e quantos prêmios entraram.
export function juntarPremios(films, key, rows) {
  const byQ = new Map(films.map(f => [f.q, f])), novos = [];
  let entraram = 0;
  for (const r of rows) {
    let f = byQ.get(r.q);
    if (!f) { f = {q: r.q, tmdb: r.tmdb, aw: [], en: null, nf: null, dirs: [], lk: {}}; byQ.set(r.q, f); films.push(f); novos.push(f); }
    const prev = f.aw.find(x => x.f === key && x.a === r.a && x.y === r.y);
    if (!prev) { f.aw.push({f: key, a: r.a, y: r.y, w: r.w}); entraram++; }
    else if (r.w && !prev.w) { prev.w = 1; entraram++; }
  }
  return {novos, entraram};
}

// Quais itens de uma lista rotativa (filmes extras dos diretores) consultar hoje: 1 de cada `n` dias.
export const daVez = (id, hoje, n) => Math.floor(Date.parse(hoje) / DAY) % n === id % n;

// Idade dos detalhes de um filme. Registros antigos, sem data, recebem uma idade espalhada
// pelo id, para não refazer todos no mesmo dia.
export const idadeDetalhes = (f, hoje, ciclo) => f.dt ? idade(f.dt, hoje) : ciclo - 1 - (f.id % ciclo);
