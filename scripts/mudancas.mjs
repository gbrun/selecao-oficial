// Compara dois catálogos e mantém o histórico de entradas e saídas do streaming.
export const DIAS = 30;
export const diaBR = d => new Date(d).toLocaleDateString('en-CA', {timeZone: 'America/Sao_Paulo'});

// tracked: IDs do TMDB que o robô já acompanhava na rodada anterior. current: os desta rodada.
// Filme recém-descoberto não "entrou" no streaming, e filme que saiu da lista de prêmios não "saiu".
export function diff(prevFilms, films, tracked, current) {
  const before = new Map(prevFilms.map(f => [f.id, f])), after = new Map(films.map(f => [f.id, f])), out = [];
  for (const id of new Set([...before.keys(), ...after.keys()])) {
    if (!tracked.has(id) || !current.has(id)) continue;
    const a = before.get(id)?.prov || {}, b = after.get(id)?.prov || {};
    for (const s of new Set([...Object.keys(a), ...Object.keys(b)]))
      if (a[s] !== b[s]) out.push({id, s, from: a[s] || null, to: b[s] || null, film: after.get(id) || before.get(id)});
  }
  return out;
}

// Filmes novos cuja consulta nunca deu certo: ainda não se sabe onde estavam, então a primeira
// resposta não conta como "entrou". known: IDs da rodada anterior; failed: sem resposta e sem registro anterior.
export function acompanhados(known, pending, failed) {
  const old = new Set(pending), tracked = new Set([...known].filter(id => !old.has(id)));
  return {tracked, pending: failed.filter(id => !tracked.has(id))};
}

// Junta as mudanças ao dia (várias rodadas no mesmo dia se somam) e descarta o que passou de DIAS dias.
export function merge(hist, changes, now) {
  const today = diaBR(now), min = diaBR(new Date(now).getTime() - (DIAS - 1) * 864e5);
  const days = new Map((hist?.days || []).map(d => [d.d, d.ch]));
  const films = {...hist?.films};
  const day = new Map((days.get(today) || []).map(c => [c[0] + ':' + c[1], c]));
  for (const {id, s, from, to, film} of changes) {
    const k = id + ':' + s, first = day.has(k) ? day.get(k)[2] : from;
    if (first === to) day.delete(k); else day.set(k, [id, s, first, to]);
    films[id] = film;
  }
  if (day.size) days.set(today, [...day.values()]); else days.delete(today);
  const kept = [...days].filter(([d]) => d >= min).sort((a, b) => b[0].localeCompare(a[0])).map(([d, ch]) => ({d, ch}));
  const used = new Set(kept.flatMap(d => d.ch.map(c => c[0])));
  return {updated: new Date(now).toISOString(), days: kept, films: Object.fromEntries(Object.entries(films).filter(([id]) => used.has(+id)))};
}
