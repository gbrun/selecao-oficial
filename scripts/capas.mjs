// Capa com o título original: o cartaz do TMDB no idioma original da obra.

// Melhor cartaz no idioma original; sem ele, em inglês. null: fica a capa localizada.
export function capaOriginal(posters, ol) {
  const idiomas = [ol, ol === 'cn' ? 'zh' : null, 'en'].filter(Boolean);   // 'cn' é o código do TMDB para cantonês
  for (const l of idiomas) {
    const [melhor] = (posters || []).filter(p => p.iso_639_1 === l)
      .sort((a, b) => (b.vote_average || 0) - (a.vote_average || 0) || (b.vote_count || 0) - (a.vote_count || 0));
    if (melhor) return melhor.file_path;
  }
  return null;
}
