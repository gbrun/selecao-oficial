import test from 'node:test';
import assert from 'node:assert/strict';
import {pagina} from './paginas.mjs';

test('cartão do link com título, capa e destino na ficha', () => {
  const h = pagina({t: 'A "B" <C>', y: 2020, p: '/x.jpg', ov: 'palavra '.repeat(60), d: ['Ana']}, 's12');
  assert.match(h, /og:title" content="A &quot;B&quot; &lt;C&gt; \(2020\)"/);
  assert.match(h, /og:image" content="https:\/\/image\.tmdb\.org\/t\/p\/w500\/x\.jpg"/);
  assert.match(h, /location\.replace\('\.\.\/#filme-s12'\)/);
  assert.match(h, /Direção: Ana\..*…"/);
});
