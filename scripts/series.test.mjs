import test from 'node:test';
import assert from 'node:assert/strict';
import {juntarSeries, premioValido} from './series.mjs';

test('só Emmy do horário nobre/Internacional e Globo de Ouro de TV', () => {
  for (const l of ['Primetime Emmy Award for Outstanding Drama Series', 'International Emmy Award for best drama series', 'Golden Globe Award for Best Television Series – Drama', 'Golden Globes'])
    assert.ok(premioValido(l), l);
  for (const l of ['Daytime Emmy Award for Outstanding Drama Series', 'Sports Emmy Awards', 'Midsouth Emmy Awards', 'Golden Globe Award for Best Director', 'Golden Globe Award for Best Actor – Motion Picture Drama', '50th Golden Globe Awards', 'Golden Globe Award for Best Podcast'])
    assert.ok(!premioValido(l), l);
});

test('uma entrada por série, sem prêmio repetido', () => {
  const r = {q: 'Q1', tmdb: 5, a: 'Golden Globe Award for Best Television Series – Drama', y: 2020};
  const s = juntarSeries([r, r, {...r, y: 2021}, {...r, tmdb: 6, a: 'Daytime Emmy Award'}]);
  assert.equal(s.length, 1);
  assert.equal(s[0].aw.length, 2);
  assert.equal(s[0].aw[0].f, 'globo');
});
