import test from 'node:test';
import assert from 'node:assert/strict';
import {diff, merge, acompanhados} from './mudancas.mjs';

const f = (id, prov) => ({id, prov});
const all = new Set([1, 2, 3]);
const short = c => c.map(({id, s, from, to}) => [id, s, from, to]);

test('entrou, saiu e mudou de modalidade', () => {
  const c = diff([f(1, {netflix: 'sub'}), f(2, {prime: 'rent'})], [f(2, {prime: 'sub'}), f(3, {hbo: 'sub'})], all, all);
  assert.deepEqual(short(c).sort(), [[1, 'netflix', 'sub', null], [2, 'prime', 'rent', 'sub'], [3, 'hbo', null, 'sub']]);
});
test('ignora filme recém-descoberto e filme fora da lista de prêmios', () => {
  assert.deepEqual(diff([f(1, {netflix: 'sub'})], [f(3, {hbo: 'sub'})], new Set([1]), new Set([3])), []);
});
test('mesmo dia: ida e volta se anulam', () => {
  const now = '2026-12-03T12:00:00Z', film = f(1, {});
  const a = merge(null, [{id: 1, s: 'netflix', from: 'sub', to: null, film}], now);
  assert.equal(a.days[0].ch.length, 1);
  const b = merge(a, [{id: 1, s: 'netflix', from: null, to: 'sub', film}], now);
  assert.deepEqual([b.days, b.films], [[], {}]);
});
test('guarda 30 dias, contando hoje, no fuso de Brasília', () => {
  const h = {days: [{d: '2026-11-04', ch: [[1, 'netflix', null, 'sub']]}, {d: '2026-11-03', ch: [[2, 'netflix', null, 'sub']]}], films: {1: f(1), 2: f(2)}};
  const r = merge(h, [], '2026-12-04T02:00:00Z');   // ainda é 03/12 em Brasília
  assert.deepEqual([r.days.map(d => d.d), Object.keys(r.films)], [['2026-11-04'], ['1']]);
});
test('filme novo cuja consulta falhou não "entra" quando a consulta voltar a funcionar', () => {
  const r1 = acompanhados(new Set([1]), [], [9]);             // 9 recém-descoberto, falhou
  const r2 = acompanhados(new Set([1, 9]), r1.pending, [9]);  // falhou de novo
  const r3 = acompanhados(new Set([1, 9]), r2.pending, []);   // respondeu
  assert.deepEqual([r2.pending, r3.tracked.has(9), r3.pending], [[9], false, []]);
  assert.equal(acompanhados(new Set([1, 9]), r3.pending, []).tracked.has(9), true);
});
test('falha em filme já conhecido (fora do streaming) não o tira do acompanhamento', () => {
  assert.deepEqual(acompanhados(new Set([1]), [], [1]).pending, []);
});
