import test from 'node:test';
import assert from 'node:assert/strict';
import {capaOriginal} from './capas.mjs';

const p = (iso_639_1, file_path, vote_average = 0) => ({iso_639_1, file_path, vote_average});

test('idioma original, o mais votado; senão inglês; nunca o cartaz sem texto', () => {
  const posters = [p('pt', '/pt', 9), p(null, '/sem', 10), p('en', '/en'), p('ko', '/ko1', 3), p('ko', '/ko2', 5)];
  assert.equal(capaOriginal(posters, 'ko'), '/ko2');
  assert.equal(capaOriginal(posters, 'fr'), '/en');
  assert.equal(capaOriginal([p('pt', '/pt'), p(null, '/sem')], 'fr'), null);
  assert.equal(capaOriginal([p('zh', '/zh'), p('en', '/en')], 'cn'), '/zh');
});
