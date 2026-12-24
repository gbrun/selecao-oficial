import test from 'node:test';
import assert from 'node:assert/strict';
import {premiacao, juntar, temporadas, registro} from './series.mjs';

test('premiação pelo nome; diurno e homônimos ficam fora', () => {
  assert.equal(premiacao('Primetime Emmy Award for Outstanding Drama Series'), 'emmy');
  assert.equal(premiacao('Golden Globe Award for Best Television Series – Drama'), 'globo');
  assert.equal(premiacao('British Academy Television Award for Best Drama Series'), 'bafta');
  assert.equal(premiacao('Daytime Emmy Award for Outstanding Drama Series'), null);
  assert.equal(premiacao('Primetime Emmy Award for Outstanding Guest Actor in a Drama Series'), null);
  assert.equal(premiacao('Genesis Award'), null);
});

test('técnicos, música e voz ficam fora; categorias com "music" no nome da série ficam', () => {
  for (const n of ['Primetime Emmy Award for Outstanding Cinematography for a Single-Camera Series', 'Primetime Emmy Award for Outstanding Music Composition for a Series (Original Dramatic Score)',
    'Primetime Emmy Award for Outstanding Voice-Over Performance', 'Primetime Emmy Award for Outstanding Narrator']) assert.equal(premiacao(n), null, n);
  for (const n of ['Primetime Emmy Award for Outstanding Variety, Music or Comedy Series', 'Golden Globe Award for Best Television Series – Musical or Comedy',
    'Primetime Emmy Award for Outstanding Directing for a Drama Series', 'Screen Actors Guild Award for Outstanding Performance by an Ensemble in a Drama Series']) assert.ok(premiacao(n), n);
});

test('junta prêmios por série, sem repetir o mesmo com e sem data', () => {
  const row = (le, t) => ({s: {value: 'http://x/Q1'}, tmdb: {value: '7'}, le: {value: le}, ...(t ? {t: {value: t}} : {})});
  const [s] = juntar([row('Peabody Awards', '2020-01-01'), row('Peabody Awards', '2020-05-01'), row('Peabody Awards'), row('Genesis Award')]);
  assert.equal(s.tmdb, 7);
  assert.deepEqual(s.aw.map(a => [a.f, a.y]), [['peabody', 2020]]);
});

test('conta só temporadas já estreadas, sem especiais', () => {
  const seasons = [[0, '2019-01-01'], [1, '2019-02-01'], [2, '2020-02-01'], [3, '2099-01-01'], [4, null]].map(([season_number, air_date]) => ({season_number, air_date}));
  assert.equal(temporadas({seasons, number_of_seasons: 4}, '2026-01-01'), 2);
});

test('só entra quem está no streaming e não é reality', () => {
  const opts = {hoje: '2026-01-01', paises: ['BR'], idiomas: ['en-US'], generos: {}, trailer: () => null, classificacao: () => null, provedores: x => x || {}};
  const base = {aw: [], lk: {}};
  const d = {id: 1, name: 'A', original_name: 'A', type: 'Miniseries', 'watch/providers': {BR: {netflix: 'sub'}}};
  assert.equal(registro(d, base, opts).fm, 'mini');
  assert.equal(registro({...d, 'watch/providers': {}}, base, opts), null);
  assert.equal(registro({...d, type: 'Reality'}, base, opts), null);
});
