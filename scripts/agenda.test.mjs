import test from 'node:test';
import assert from 'node:assert/strict';
import {festivaisQuentes, juntarPremios, daVez, idadeDetalhes, diaBR} from './agenda.mjs';

const janelas = [{f: 'globo', de: '12-05', ate: '02-10'}, {f: 'oscar', de: '01-20', ate: '02-21'}, {f: 'cannes', de: '05-12', ate: '06-30'}];

test('janela que vira o ano e janelas sobrepostas', () => {
  assert.deepEqual(festivaisQuentes(janelas, '2026-12-10'), ['globo']);
  assert.deepEqual(festivaisQuentes(janelas, '2027-01-25'), ['globo', 'oscar']);
  assert.deepEqual(festivaisQuentes(janelas, '2027-02-11'), ['oscar']);
  assert.deepEqual(festivaisQuentes(janelas, '2027-04-01'), []);
  assert.deepEqual(festivaisQuentes(janelas, '2027-05-12'), ['cannes']);
});

test('prêmio novo, filme novo e indicação que vira vitória; nada é apagado', () => {
  const films = [{q: 'Q1', tmdb: 1, aw: [{f: 'globo', a: 'Melhor Filme', y: 2027, w: 0}, {f: 'cannes', a: 'Palma', y: 2026, w: 1}], dirs: []}];
  const r = juntarPremios(films, 'globo', [
    {q: 'Q1', tmdb: 1, a: 'Melhor Filme', y: 2027, w: 1},
    {q: 'Q1', tmdb: 1, a: 'Melhor Filme', y: 2027, w: 0},
    {q: 'Q2', tmdb: 2, a: 'Melhor Roteiro', y: 2027, w: 0}
  ]);
  assert.deepEqual([r.entraram, r.novos.map(f => f.q), films.length], [2, ['Q2'], 2]);
  assert.deepEqual(films[0].aw, [{f: 'globo', a: 'Melhor Filme', y: 2027, w: 1}, {f: 'cannes', a: 'Palma', y: 2026, w: 1}]);
  assert.equal(juntarPremios(films, 'globo', [{q: 'Q2', tmdb: 2, a: 'Melhor Roteiro', y: 2027, w: 0}]).entraram, 0);
});

test('rodízio: cada filme cai em exatamente um de cada 3 dias', () => {
  const dias = ['2026-12-10', '2026-12-11', '2026-12-12'];
  for (const id of [1, 2, 3, 100, 101]) assert.equal(dias.filter(d => daVez(id, d, 3)).length, 1);
});

test('detalhes sem data ganham idade espalhada, menor que o ciclo', () => {
  assert.equal(idadeDetalhes({id: 7, dt: '2026-11-10'}, '2026-12-10', 30), 30);
  const idades = [0, 1, 29, 30, 59].map(id => idadeDetalhes({id}, '2026-12-10', 30));
  assert.ok(idades.every(i => i >= 0 && i < 30));
  assert.equal(new Set(idades).size, 3);
});

test('dia no fuso de Brasília', () => {
  assert.equal(diaBR('2026-12-11T02:00:00Z'), '2026-12-10');
});
