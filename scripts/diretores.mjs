// Quem entra na aba Diretores. Só contam prêmios de direção e de filme (longas):
// figurino, som, atuação etc. não dizem nada sobre o diretor.
const DIR = /diretor|direção(?! de arte)|directing|director/i;
const FILM = /melhor filme|best (\w+ )?(film|picture|motion picture)|leão de ouro|golden lion|urso de ouro|golden bear|palma de ouro|palme d.or|grand prix|grande prêmio|grand jury|golden globe award de melhor (filme|comédia)|globo de ouro de melhor filme|people.s choice/i;
const NOT = /curta|short|assistente|assistant|promovendo|art direct/i;
export const isAuthorAward = name => !NOT.test(name) && (DIR.test(name) || FILM.test(name));

// Períodos de 20 anos; 0 = antes de 1950; o último vai até hoje.
export const periodOf = y => y < 1950 ? 0 : Math.min(2010, 1950 + Math.floor((y - 1950) / 20) * 20);

// Os `n` primeiros de cada período (prêmios; indicações desempatam), sem repetir.
export function topByPeriod(directors, n) {
  const out = new Set(), periods = new Set(directors.flatMap(d => Object.keys(d.per)));
  for (const p of periods) directors.filter(d => d.per[p])
    .sort((a, b) => b.per[p][0] - a.per[p][0] || b.per[p][1] - a.per[p][1] || a.n.localeCompare(b.n))
    .slice(0, n).forEach(d => out.add(d));
  return [...out];
}
