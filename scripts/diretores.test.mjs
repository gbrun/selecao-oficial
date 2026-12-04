import test from 'node:test';
import assert from 'node:assert/strict';
import {isAuthorAward, periodOf, topByPeriod} from './diretores.mjs';

test('conta só direção e filme', () => {
  for (const a of ['Oscar de melhor diretor', 'prêmio de melhor diretor', 'Golden Globe Award de melhor direção', 'Palma de Ouro', 'Leão de Ouro', 'Urso de Ouro', 'Grand Prix do Júri', 'Oscar de melhor filme estrangeiro', "Toronto International Film Festival People's Choice Award"]) assert.ok(isAuthorAward(a), a);
  for (const a of ['Oscar de melhor direção de arte', 'Oscar de Melhor Diretor Assistente', 'Oscar de melhor figurino', 'Óscar de melhor ator', 'Golden Globe Award de melhor atriz em comédia ou musical', 'Oscar de melhor curta-metragem de animação', 'Short Film Golden Bear', 'Globo de Ouro de Melhor Filme Promovendo Entendimento Internacional']) assert.ok(!isAuthorAward(a), a);
});

test('períodos', () => {
  assert.deepEqual([1927, 1949, 1950, 1969, 1970, 1990, 2009, 2010, 2031].map(periodOf), [0, 0, 1950, 1950, 1970, 1990, 1990, 2010, 2010]);
});

test('primeiros de cada período, sem repetir', () => {
  const d = (n, per) => ({n, per});
  const list = [d('a', {1990: [3, 0], 2010: [3, 0]}), d('b', {1990: [1, 5]}), d('c', {1990: [1, 1]}), d('e', {2010: [0, 1]})];
  assert.deepEqual(topByPeriod(list, 2).map(x => x.n).sort(), ['a', 'b', 'e']);
});
