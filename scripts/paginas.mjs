// Uma página por filme e série (public/f/<id>.html) só para o cartão do link no WhatsApp e afins:
// eles não executam JavaScript nem recebem o trecho depois do "#". Quem abre é levado à ficha no app.
// Geradas na publicação; não ficam no repositório.
import fs from 'node:fs/promises';
import path from 'node:path';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
const corta = (s, n) => s.length > n ? s.slice(0, n).replace(/\s\S*$/, '') + '…' : s;

export function pagina(f, id) {
  const titulo = `${f.t || f.ot}${f.y ? ` (${f.y})` : ''}`;
  const resumo = corta([f.d?.length ? `Direção: ${f.d.join(', ')}.` : '', f.ov || ''].filter(Boolean).join(' '), 200);
  const destino = `../#filme-${id}`;
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${esc(titulo)} · Seleção Oficial</title>
<meta property="og:type" content="website">
<meta property="og:site_name" content="Seleção Oficial">
<meta property="og:title" content="${esc(titulo)}">
<meta property="og:description" content="${esc(resumo)}">
${f.p ? `<meta property="og:image" content="https://image.tmdb.org/t/p/w500${esc(f.p)}">\n` : ''}<script>location.replace('${destino}');</script>
</head>
<body><a href="${destino}">${esc(titulo)}</a></body>
</html>
`;
}

async function gerar() {
  const pub = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../public');
  const ler = async n => { try { return JSON.parse(await fs.readFile(path.join(pub, 'data', n), 'utf8')); } catch { return {}; } };
  const [filmes, diretores, series] = await Promise.all(['filmes.json', 'diretores.json', 'series.json'].map(ler));
  const itens = new Map();
  for (const f of Object.values(diretores.extras || {})) itens.set(String(f.id), f);
  for (const f of filmes.films || []) itens.set(String(f.id), f);
  for (const s of series.series || []) itens.set('s' + s.id, s);
  const dir = path.join(pub, 'f');
  await fs.rm(dir, {recursive: true, force: true});
  await fs.mkdir(dir, {recursive: true});
  for (const [id, f] of itens) await fs.writeFile(path.join(dir, id + '.html'), pagina(f, id));
  console.log(`Páginas de compartilhamento: ${itens.size}`);
}
if (process.argv[1] && path.resolve(process.argv[1]) === new URL(import.meta.url).pathname) await gerar();
