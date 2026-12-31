// Textos da interface em português, inglês e espanhol, e a detecção de país e idioma.
// Carregado antes do script principal da página; expõe window.SO_I18N.
(function(){
  // Seleção de país e idioma desativada: o site fica em Brasil e pt-BR. Para voltar, ponha true aqui
  // e em INTERNACIONAL no scripts/build.mjs.
  const INTERNACIONAL = false;
  const PAISES = ['BR', 'US', 'ES', 'MX', 'AR'], LANGS = ['pt', 'en', 'es'];
  const pl = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const T = {
    pt: {
      tabSeries: 'Séries', award: 'Prêmio', format: 'Formato', statusF: 'Situação', seasonsF: 'Temporadas', allAwards: 'Todos os prêmios', allFormats: 'Todos os formatos', fmSeries: 'Séries', fmMini: 'Minisséries', fmDoc: 'Documentais',
      allStatus: 'Qualquer situação', stOn: 'Em andamento', stEnded: 'Encerrada', stCanceled: 'Cancelada', allSeasons: 'Qualquer nº de temporadas', se1: '1 temporada', se23: '2 ou 3 temporadas', se46: '4 a 6 temporadas', se7: '7 ou mais temporadas',
      seasons: n => pl(n, 'temporada', 'temporadas'), seriesCount: n => pl(n, 'série premiada', 'séries premiadas'), noSeries: 'Nenhuma série com esses filtros.', seriesNotYet: 'A lista de séries ainda não foi gerada.', createdBy: 'Criação:',
      onlyBest: 'Só com prêmio de melhor série',
      origin: 'País de origem:',
      langName: 'Português', country: 'País', language: 'Idioma',
      countries: {BR: ['Brasil', 'no Brasil'], US: ['Estados Unidos', 'nos EUA'], ES: ['Espanha', 'na Espanha'], MX: ['México', 'no México'], AR: ['Argentina', 'na Argentina']},
      fests: {cannes: 'Cannes', veneza: 'Veneza', berlim: 'Berlim', oscar: 'Oscar', globo: 'Globo de Ouro', sundance: 'Sundance', toronto: 'Toronto'},
      sub: i => `Premiados e indicados de Cannes, Veneza, Berlim, Oscar, Globo de Ouro, Sundance e Toronto que já estão no streaming ${i}.`,
      tabFilms: 'Filmes', tabDirs: 'Diretores', tabNews: 'Novidades', loading: 'Carregando catálogo…',
      genre: 'Gênero', decade: 'Década', festival: 'Festival', sort: 'Ordenar', allGenres: 'Todos os gêneros', allDecades: 'Todas as décadas', allFests: 'Todos os festivais',
      sNew: 'Mais recentes', sOld: 'Mais antigos', sImdb: 'Nota IMDb', sWins: 'Mais prêmios', onlyWinners: 'Só vencedores', inclRent: 'Incluir aluguel/compra',
      noFilms: 'Nenhum filme com esses filtros.', films: n => pl(n, 'filme', 'filmes'), decadeOpt: d => `Anos ${d}`,
      searchDir: 'Buscar diretor', era: 'Época', allEras: 'Todas as épocas', since2010: '2010 até hoje', before1950: 'Antes de 1950', sortDirs: 'Ordenar diretores',
      sRising: 'Em ascensão', sRecent: 'Prêmios recentes', sAvail: 'Mais filmes nos seus serviços', sName: 'Nome (A–Z)', showOff: 'Mostrar filmes fora dos serviços',
      foot: 'Prêmios: Wikidata. Streaming, capas e sinopses: TMDB (dados JustWatch). Notas: OMDb. Atualizado todo dia de madrugada (horário de Brasília). Estatística de visitas sem cookies (Cloudflare).',
      trailerHint: 'OK pausa · ◀ ▶ 10 s · ▲ abrir no app do YouTube (pular anúncios) · Voltar fecha', ytOpening: 'Abrindo o trailer no app do YouTube…',
      ytOldShell: 'Para abrir no app do YouTube, reinstale o app da TV (./tv/build.sh).',
      share: 'Compartilhar', filmGone: 'Esse título não está mais no catálogo.',
      close: 'Fechar', openYT: 'Abrir no YouTube', trailer: '▶ Trailer',
      rtTitle: 'Rotten Tomatoes (crítica)', tmdbTitle: 'Nota TMDB; IMDb ainda não carregado', certTitle: 'Classificação indicativa',
      nomination: ' (indicação)', more: n => `+ ${n} outros`, noSyn: 'Sinopse indisponível.', inEnglish: 'Em inglês:', inLocal: 'Em português:',
      directed: 'Direção:', cast: 'Elenco:', rentTag: ' · aluguel', notOn: i => `Fora dos seis serviços ${i}`,
      googleRent: t => `Alugue “${t}” pelo Google TV no celular; os filmes comprados aparecem no YouTube da TV.`,
      opening: (n, t) => `Abrindo ${n}. Se não cair no filme, procure por: ${t}`, tvNoReply: 'A TV não respondeu ao abrir o app (a casca do app está atualizada?).',
      notInstalled: n => `O app ${n} não está instalado nesta TV.`, cantOpen: n => `Não consegui abrir o ${n}.`, simulate: (n, t) => `(simulação) abriria o app ${n}: ${t}`,
      wins: n => pl(n, 'prêmio', 'prêmios'), noms: n => pl(n, 'indicação', 'indicações'),
      dirCount: n => `${pl(n, 'diretor', 'diretores')} · contam só prêmios de direção e filme`, debut: (d, l) => `Estreia em ${d} · último prêmio ${l}`,
      recent5: w => `${w} nos últimos 5 anos`, dirOnYours: (a, b) => `${a} de ${b} filmes dirigidos nos seus serviços`, noneOnYours: 'Sem filmes nos seus serviços',
      noDirs: 'Nenhum diretor encontrado.', dirNotFound: 'Diretor não encontrado.', dirAvail: (a, b) => `${a} de ${b} filmes dirigidos estão nos seus serviços`,
      back: '← Todos os diretores', dirAwards: (w, n) => `${w} e ${n} de direção e filme`, noDirFilms: 'Nenhum filme deste diretor nos serviços selecionados.',
      arrived: 'Entraram', changed: 'Mudaram de modalidade', added: (n, rent) => `Entrou: ${n}${rent ? ' (aluguel/compra)' : ' (assinatura)'}`,
      nowSub: n => `${n}: agora na assinatura`, nowRent: n => `${n}: agora só aluguel/compra`, newsCount: n => `${n} mudanças nos últimos 30 dias`,
      noNews: 'Nenhuma novidade nos serviços selecionados.', newsNotYet: 'As novidades ainda não foram geradas.',
      status: (n, i, d, h) => `${n} filmes premiados ou indicados no streaming ${i} · atualizado em ${d} às ${h}`,
      notGenerated: 'O catálogo ainda não foi gerado. Rode o workflow "Atualizar catálogo" na aba Actions do repositório.'
    },
    en: {
      tabSeries: 'Series', award: 'Award', format: 'Format', statusF: 'Status', seasonsF: 'Seasons', allAwards: 'All awards', allFormats: 'All formats', fmSeries: 'Series', fmMini: 'Miniseries', fmDoc: 'Documentary',
      allStatus: 'Any status', stOn: 'Ongoing', stEnded: 'Ended', stCanceled: 'Canceled', allSeasons: 'Any number of seasons', se1: '1 season', se23: '2 or 3 seasons', se46: '4 to 6 seasons', se7: '7 or more seasons',
      seasons: n => pl(n, 'season', 'seasons'), seriesCount: n => pl(n, 'award-winning series', 'award-winning series'), noSeries: 'No series match these filters.', seriesNotYet: "The series list hasn't been generated yet.", createdBy: 'Created by:',
      onlyBest: 'Best series winners only',
      origin: 'Country of origin:',
      langName: 'English', country: 'Country', language: 'Language',
      countries: {BR: ['Brazil', 'in Brazil'], US: ['United States', 'in the US'], ES: ['Spain', 'in Spain'], MX: ['Mexico', 'in Mexico'], AR: ['Argentina', 'in Argentina']},
      fests: {cannes: 'Cannes', veneza: 'Venice', berlim: 'Berlin', oscar: 'Oscars', globo: 'Golden Globes', sundance: 'Sundance', toronto: 'Toronto'},
      sub: i => `Winners and nominees from Cannes, Venice, Berlin, the Oscars, the Golden Globes, Sundance and Toronto that are streaming ${i}.`,
      tabFilms: 'Films', tabDirs: 'Directors', tabNews: "What's new", loading: 'Loading catalog…',
      genre: 'Genre', decade: 'Decade', festival: 'Festival', sort: 'Sort', allGenres: 'All genres', allDecades: 'All decades', allFests: 'All festivals',
      sNew: 'Newest', sOld: 'Oldest', sImdb: 'IMDb rating', sWins: 'Most awards', onlyWinners: 'Winners only', inclRent: 'Include rent/buy',
      noFilms: 'No films match these filters.', films: n => pl(n, 'film', 'films'), decadeOpt: d => `${d}s`,
      searchDir: 'Search directors', era: 'Era', allEras: 'All eras', since2010: '2010 to today', before1950: 'Before 1950', sortDirs: 'Sort directors',
      sRising: 'Rising', sRecent: 'Recent awards', sAvail: 'Most films on your services', sName: 'Name (A–Z)', showOff: 'Show films not on your services',
      foot: 'Awards: Wikidata. Streaming, posters and synopses: TMDB (JustWatch data). Ratings: OMDb. Updated daily overnight (Brasília time). Cookie-free visit statistics (Cloudflare).',
      trailerHint: 'OK pause · ◀ ▶ 10 s · ▲ open in the YouTube app (skip ads) · Back closes', ytOpening: 'Opening the trailer in the YouTube app…',
      ytOldShell: 'To open in the YouTube app, reinstall the TV app (./tv/build.sh).',
      share: 'Share', filmGone: 'That title is no longer in the catalog.',
      close: 'Close', openYT: 'Open on YouTube', trailer: '▶ Trailer',
      rtTitle: 'Rotten Tomatoes (critics)', tmdbTitle: 'TMDB rating; IMDb not loaded yet', certTitle: 'Age rating',
      nomination: ' (nomination)', more: n => `+ ${n} more`, noSyn: 'Synopsis unavailable.', inEnglish: 'In English:', inLocal: 'In English:',
      directed: 'Directed by:', cast: 'Cast:', rentTag: ' · rent', notOn: i => `Not on the six services ${i}`,
      googleRent: t => `Rent “${t}” with Google TV on your phone; purchased films show up in the TV's YouTube app.`,
      opening: (n, t) => `Opening ${n}. If it doesn't land on the film, search for: ${t}`, tvNoReply: "The TV didn't respond when opening the app (is the TV app up to date?).",
      notInstalled: n => `The ${n} app isn't installed on this TV.`, cantOpen: n => `Couldn't open ${n}.`, simulate: (n, t) => `(simulation) would open ${n}: ${t}`,
      wins: n => pl(n, 'award', 'awards'), noms: n => pl(n, 'nomination', 'nominations'),
      dirCount: n => `${pl(n, 'director', 'directors')} · only directing and film awards count`, debut: (d, l) => `Debut ${d} · latest award ${l}`,
      recent5: w => `${w} in the last 5 years`, dirOnYours: (a, b) => `${a} of ${b} directed films on your services`, noneOnYours: 'No films on your services',
      noDirs: 'No directors found.', dirNotFound: 'Director not found.', dirAvail: (a, b) => `${a} of ${b} directed films are on your services`,
      back: '← All directors', dirAwards: (w, n) => `${w} and ${n} for directing and film`, noDirFilms: 'No films by this director on the selected services.',
      arrived: 'Arrived', changed: 'Changed plan', added: (n, rent) => `Added: ${n}${rent ? ' (rent/buy)' : ' (subscription)'}`,
      nowSub: n => `${n}: now on subscription`, nowRent: n => `${n}: now rent/buy only`, newsCount: n => `${n} changes in the last 30 days`,
      noNews: 'Nothing new on the selected services.', newsNotYet: "What's new hasn't been generated yet.",
      status: (n, i, d, h) => `${n} award-winning or nominated films streaming ${i} · updated ${d} at ${h}`,
      notGenerated: 'The catalog has not been generated yet. Run the "Atualizar catálogo" workflow in the repository\'s Actions tab.'
    },
    es: {
      tabSeries: 'Series', award: 'Premio', format: 'Formato', statusF: 'Estado', seasonsF: 'Temporadas', allAwards: 'Todos los premios', allFormats: 'Todos los formatos', fmSeries: 'Series', fmMini: 'Miniseries', fmDoc: 'Documentales',
      allStatus: 'Cualquier estado', stOn: 'En emisión', stEnded: 'Finalizada', stCanceled: 'Cancelada', allSeasons: 'Cualquier nº de temporadas', se1: '1 temporada', se23: '2 o 3 temporadas', se46: '4 a 6 temporadas', se7: '7 o más temporadas',
      seasons: n => pl(n, 'temporada', 'temporadas'), seriesCount: n => pl(n, 'serie premiada', 'series premiadas'), noSeries: 'Ninguna serie con estos filtros.', seriesNotYet: 'La lista de series aún no se generó.', createdBy: 'Creación:',
      onlyBest: 'Solo con premio a mejor serie',
      origin: 'País de origen:',
      langName: 'Español', country: 'País', language: 'Idioma',
      countries: {BR: ['Brasil', 'en Brasil'], US: ['Estados Unidos', 'en EE. UU.'], ES: ['España', 'en España'], MX: ['México', 'en México'], AR: ['Argentina', 'en Argentina']},
      fests: {cannes: 'Cannes', veneza: 'Venecia', berlim: 'Berlín', oscar: 'Óscar', globo: 'Globos de Oro', sundance: 'Sundance', toronto: 'Toronto'},
      sub: i => `Ganadoras y nominadas de Cannes, Venecia, Berlín, los Óscar, los Globos de Oro, Sundance y Toronto que ya están en streaming ${i}.`,
      tabFilms: 'Películas', tabDirs: 'Directores', tabNews: 'Novedades', loading: 'Cargando catálogo…',
      genre: 'Género', decade: 'Década', festival: 'Festival', sort: 'Ordenar', allGenres: 'Todos los géneros', allDecades: 'Todas las décadas', allFests: 'Todos los festivales',
      sNew: 'Más recientes', sOld: 'Más antiguas', sImdb: 'Nota IMDb', sWins: 'Más premios', onlyWinners: 'Solo ganadoras', inclRent: 'Incluir alquiler/compra',
      noFilms: 'Ninguna película con estos filtros.', films: n => pl(n, 'película', 'películas'), decadeOpt: d => `Años ${d}`,
      searchDir: 'Buscar director', era: 'Época', allEras: 'Todas las épocas', since2010: 'De 2010 a hoy', before1950: 'Antes de 1950', sortDirs: 'Ordenar directores',
      sRising: 'En ascenso', sRecent: 'Premios recientes', sAvail: 'Más películas en tus servicios', sName: 'Nombre (A–Z)', showOff: 'Mostrar películas fuera de los servicios',
      foot: 'Premios: Wikidata. Streaming, carteles y sinopsis: TMDB (datos de JustWatch). Notas: OMDb. Actualizado cada madrugada (hora de Brasilia). Estadística de visitas sin cookies (Cloudflare).',
      trailerHint: 'OK pausa · ◀ ▶ 10 s · ▲ abrir en la app de YouTube (saltar anuncios) · Atrás cierra', ytOpening: 'Abriendo el tráiler en la app de YouTube…',
      ytOldShell: 'Para abrir en la app de YouTube, reinstala la app de la TV (./tv/build.sh).',
      share: 'Compartir', filmGone: 'Ese título ya no está en el catálogo.',
      close: 'Cerrar', openYT: 'Abrir en YouTube', trailer: '▶ Tráiler',
      rtTitle: 'Rotten Tomatoes (crítica)', tmdbTitle: 'Nota de TMDB; IMDb aún no cargado', certTitle: 'Clasificación por edad',
      nomination: ' (nominación)', more: n => `+ ${n} más`, noSyn: 'Sinopsis no disponible.', inEnglish: 'En inglés:', inLocal: 'En español:',
      directed: 'Dirección:', cast: 'Reparto:', rentTag: ' · alquiler', notOn: i => `Fuera de los seis servicios ${i}`,
      googleRent: t => `Alquila “${t}” con Google TV en el teléfono; las películas compradas aparecen en YouTube de la TV.`,
      opening: (n, t) => `Abriendo ${n}. Si no abre la película, busca: ${t}`, tvNoReply: 'La TV no respondió al abrir la app (¿está actualizada la app de la TV?).',
      notInstalled: n => `La app ${n} no está instalada en esta TV.`, cantOpen: n => `No pude abrir ${n}.`, simulate: (n, t) => `(simulación) abriría ${n}: ${t}`,
      wins: n => pl(n, 'premio', 'premios'), noms: n => pl(n, 'nominación', 'nominaciones'),
      dirCount: n => `${pl(n, 'director', 'directores')} · solo cuentan premios de dirección y película`, debut: (d, l) => `Debut en ${d} · último premio ${l}`,
      recent5: w => `${w} en los últimos 5 años`, dirOnYours: (a, b) => `${a} de ${b} películas dirigidas en tus servicios`, noneOnYours: 'Sin películas en tus servicios',
      noDirs: 'Ningún director encontrado.', dirNotFound: 'Director no encontrado.', dirAvail: (a, b) => `${a} de ${b} películas dirigidas están en tus servicios`,
      back: '← Todos los directores', dirAwards: (w, n) => `${w} y ${n} de dirección y película`, noDirFilms: 'Ninguna película de este director en los servicios seleccionados.',
      arrived: 'Llegaron', changed: 'Cambiaron de modalidad', added: (n, rent) => `Llegó: ${n}${rent ? ' (alquiler/compra)' : ' (suscripción)'}`,
      nowSub: n => `${n}: ahora en suscripción`, nowRent: n => `${n}: ahora solo alquiler/compra`, newsCount: n => `${n} cambios en los últimos 30 días`,
      noNews: 'Ninguna novedad en los servicios seleccionados.', newsNotYet: 'Las novedades aún no se generaron.',
      status: (n, i, d, h) => `${n} películas premiadas o nominadas en streaming ${i} · actualizado el ${d} a las ${h}`,
      notGenerated: 'El catálogo aún no se generó. Ejecuta el workflow "Atualizar catálogo" en la pestaña Actions del repositorio.'
    }
  };

  // País pelo fuso horário do aparelho (o idioma não diz onde a pessoa está).
  const TZ = [
    ['BR', /^America\/(Sao_Paulo|Fortaleza|Recife|Bahia|Belem|Maceio|Araguaina|Santarem|Manaus|Cuiaba|Campo_Grande|Porto_Velho|Boa_Vista|Rio_Branco|Eirunepe|Noronha)$/],
    ['AR', /^America\/(Argentina\/.+|Buenos_Aires|Cordoba|Mendoza|Catamarca|Jujuy)$/],
    ['ES', /^(Europe\/Madrid|Atlantic\/Canary|Africa\/Ceuta)$/],
    ['MX', /^America\/(Mexico_City|Cancun|Merida|Monterrey|Matamoros|Chihuahua|Ciudad_Juarez|Ojinaga|Mazatlan|Bahia_Banderas|Hermosillo|Tijuana)$/],
    ['US', /^(America\/(New_York|Chicago|Denver|Los_Angeles|Phoenix|Anchorage|Juneau|Sitka|Nome|Adak|Boise|Detroit|Menominee|Metlakatla|Yakutat|Indiana\/.+|Kentucky\/.+|North_Dakota\/.+)|Pacific\/Honolulu)$/]
  ];
  const store = {get(k){ try { return localStorage.getItem(k); } catch { return null; } }, set(k, v){ try { localStorage.setItem(k, v); } catch {} }};
  const params = new URLSearchParams(location.search);   // hl e gl: idioma e região da TV, passados pelo app da TV
  const prefs = [params.get('hl'), ...(navigator.languages || [navigator.language])].filter(Boolean).map(l => l.replace('_', '-'));
  function detectLang(){
    if (!INTERNACIONAL) return 'pt';
    const o = store.get('so.lang'); if (LANGS.includes(o)) return o;
    for (const l of prefs){ const b = l.slice(0, 2).toLowerCase(); if (LANGS.includes(b)) return b; }
    return 'en';
  }
  function detectCountry(lang){
    if (!INTERNACIONAL) return 'BR';
    const o = store.get('so.pais'); if (PAISES.includes(o)) return o;
    const g = (params.get('gl') || '').toUpperCase(); if (PAISES.includes(g)) return g;
    let tz = ''; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch {}
    for (const [c, re] of TZ) if (re.test(tz)) return c;
    for (const l of prefs){ const r = (l.split('-')[1] || '').toUpperCase(); if (PAISES.includes(r)) return r; }
    return {pt: 'BR', en: 'US', es: 'MX'}[lang];
  }
  const lang = detectLang(), pais = detectCountry(lang);
  // Variante dos textos: o espanhol da Espanha tem títulos diferentes dos da América Latina.
  const locale = {pt: 'pt-BR', en: 'en-US', es: pais === 'ES' ? 'es-ES' : 'es-MX'}[lang];
  const t = (k, ...a) => { const v = T[lang][k] ?? T.pt[k]; return typeof v === 'function' ? v(...a) : v; };
  window.SO_I18N = {INTERNACIONAL, PAISES, LANGS, T, lang, pais, locale, t, store, tzCountry: tz => (TZ.find(([, re]) => re.test(tz)) || [])[0] || null};
})();
