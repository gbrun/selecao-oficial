# Seleção Oficial

Filmes premiados e indicados em Cannes, Veneza, Berlim, Oscar, Globo de Ouro, Sundance e Toronto que estão disponíveis na Netflix, Prime Video, Disney+, HBO Max, Apple TV e Google TV no **Brasil** (outros países e idiomas estão [desativados](#países-e-idiomas)).

Um robô roda todo dia às **05:47 (Brasília)** no GitHub Actions. Ele consulta Wikidata, TMDB e OMDb com as suas chaves, que ficam guardadas em Secrets, e publica uma página estática no GitHub Pages. O site é público, mas as chaves não aparecem em lugar nenhum.

## Instalação (uns 10 minutos)

1. **Crie um repositório público** no GitHub, por exemplo `selecao-oficial`, e suba estes arquivos:
   ```bash
   cd selecao-oficial
   git init -b main && git add . && git commit -m "Seleção Oficial"
   git remote add origin git@github.com:SEU-USUARIO/selecao-oficial.git
   git push -u origin main
   ```
2. **Cadastre as chaves**: Settings → Secrets and variables → Actions → *New repository secret*.
   - `TMDB_KEY`: chave v3 ou token de leitura v4 de https://www.themoviedb.org/settings/api
   - `OMDB_KEY`: chave de https://www.omdbapi.com/apikey.aspx (opcional; sem ela, aparece a nota do TMDB)
3. **Ative o Pages**: Settings → Pages → *Build and deployment* → Source: **GitHub Actions**.
4. **Permita que o robô faça commit**: Settings → Actions → General → *Workflow permissions* → **Read and write permissions**.
5. **Rode a primeira vez**: aba Actions → *Atualizar catálogo* → **Run workflow**. A primeira coleta leva de 10 a 20 minutos.
6. O site fica em `https://SEU-USUARIO.github.io/selecao-oficial/`.

## Como funciona

O robô roda todo dia, mas só refaz o que pode ter mudado:

| O quê | Fonte | Com que frequência |
|---|---|---|
| Streaming no Brasil dos filmes premiados (o que alimenta **Novidades**) | TMDB | Todo dia, todos os filmes (consulta leve, só a disponibilidade). |
| Capa (no idioma original, com o título original), sinopse, elenco, trailer, classificação, país de origem | TMDB | Quando o filme entra no streaming, e depois a cada 30 dias. |
| Prêmios e indicações, título em inglês, diretores, IDs nos serviços | Wikidata | **Nas janelas dos festivais** (`data/calendario.json`): todo dia, aquele festival de novo. **Reconstrução completa** a cada 30 dias. Os prêmios vêm do [QLever](https://qlever.dev), espelho rápido do Wikidata (segundos por festival, com alguns dias de atraso); se ele falhar, do Wikidata direto, prêmio a prêmio. Fora disso, nenhuma consulta. Se falhar, usa a cópia anterior (`data/wikidata.json`). |
| Filmografia dos 60 diretores de destaque em cada período de 20 anos e dos em ascensão (primeiro longa a partir de 2015). Contam só prêmios de direção e de filme | TMDB | A cada 7 dias, ou no dia em que entram prêmios novos. Nos outros dias, o streaming dos filmes da filmografia é revisto em rodízio: um terço por dia. |
| Aba **Séries**: só premiadas (Emmy, Globo de Ouro, BAFTA, SAG, Critics' Choice e Peabody), da estreia mais recente para a mais antiga, com o total de temporadas. Ficam fora noticiário, talk show, reality e os prêmios de ator ou atriz convidados, técnicos, de música, voz, narração e apresentação | Wikidata e TMDB | Prêmios a cada 7 dias (`data/series.json`); streaming e temporadas todo dia. |
| IMDb e Rotten Tomatoes | OMDb | Até 950 consultas por dia: primeiro os filmes sem nota, depois as notas com mais de 30 dias. |

Os registros de quando cada parte foi refeita ficam em `data/estado.json`; ano e duração de todos os filmes já vistos, em `data/tmdb.json`.

**Calendário dos festivais**: `data/calendario.json` tem uma janela por festival (datas `MM-DD`, valem todo ano), do anúncio até umas semanas depois, que é o tempo que os voluntários do Wikidata levam para registrar os resultados. Se um festival mudar de data, ajuste a janela.

**Refazer na hora**: Actions → *Atualizar catálogo* → **Run workflow**, e escolha em *forcar*: `diretores`, `detalhes`, `premios` (reconstrução completa do Wikidata) ou tudo.

Travas de segurança: se a coleta trouxer menos da metade dos filmes do dia anterior, o robô para e mantém o site como estava.

## Países e idiomas

**Desativado por enquanto:** o site e o robô usam só Brasil e pt-BR. Para reativar, mude `INTERNACIONAL` para `true` em `public/i18n.js` e em `scripts/build.mjs`. O que segue descreve o modo ativado. Os arquivos antigos em `public/data/textos/` e `mudancas-<PAÍS>.json` ficam parados, sem uso.

- **Países:** Brasil, Estados Unidos, Espanha, México e Argentina. A consulta diária de streaming do TMDB já traz todos os países; o robô guarda esses cinco (`PAISES` em `scripts/build.mjs`).
- **Idiomas:** português, inglês e espanhol. Os textos em português ficam em `filmes.json`; os outros, em `public/data/textos/<idioma>.json` (título local, sinopse, gêneros, nomes dos prêmios e biografias dos diretores). O espanhol tem duas versões (`es-ES` e `es-MX`), porque os títulos mudam entre a Espanha e a América Latina; a Argentina usa a latino-americana.
- **Detecção:** o idioma vem da TV ou do navegador; o país, do fuso horário do aparelho (o idioma não diz onde a pessoa está) e, se não der, da região do idioma. Os seletores no topo da página trocam os dois e ficam guardados no aparelho.
- **Na TV:** o app passa ao site o idioma e a região da TV. Para isso, reinstale o app uma vez com `./tv/build.sh`; sem reinstalar, vale o idioma do navegador da TV e o fuso horário.
- **Novidades:** cada país tem a sua (`mudancas.json` é o Brasil; os outros, `mudancas-<PAÍS>.json`). Um país novo começa a contar no dia seguinte ao primeiro em que foi guardado.
- **Custo:** o streaming continua numa consulta por filme por dia. Os textos nos outros idiomas são baixados quando o filme entra no catálogo de algum dos países e depois a cada 30 dias, junto com os outros detalhes.

## Ajustes

- **Horário**: altere o `cron` em `.github/workflows/atualizar.yml` (o horário é em UTC; Brasília = UTC−3).
- **Quantidade de diretores**: variáveis `TOP_PER_PERIOD` e `RISING_SINCE` no passo "Coletar" do workflow.
- **Frequências**: variáveis `WD_MAX_AGE_DAYS` (reconstrução completa, 30), `DIAS_DETALHES` (30), `DIAS_DIRETORES` (7) e `RODIZIO_EXTRAS` (3).
- **Rodar localmente**: `TMDB_KEY=... OMDB_KEY=... node scripts/build.mjs`, depois sirva a pasta `public/` (por exemplo, `npx serve public`).

## Limitações

- Só a Netflix abre o filme direto, quando o Wikidata tem o ID dele. Os outros serviços abrem a busca já com o título brasileiro.
- A cobertura de prêmios depende do Wikidata: Oscar e Cannes são bem documentados, as seleções sem prêmio nem sempre.
- Em repositório público, o GitHub desativa agendamentos depois de 60 dias sem atividade. O commit diário dos dados conta como atividade. Se o site parar de atualizar, confira a aba Actions.

## Trailers e links diretos

- O robô guarda, para cada filme, a chave de um trailer do YouTube (TMDB, oficial e em português quando existe). O botão **▶ Trailer** do cartão abre o player.
- Os links de Netflix, Prime Video, Disney+, HBO Max e Apple TV levam direto ao filme quando o Wikidata tem o ID dele naquele serviço; senão caem na busca do serviço com o título.
- Depois de subir estas mudanças, rode **Actions → Atualizar catálogo → Run workflow** uma vez para gerar trailers e IDs. A primeira rodada baixa os IDs dos serviços para a cópia do Wikidata, sem refazer os prêmios.

## App na TV Samsung (Tizen)

A mesma página, em modo TV: setas navegam, OK abre, Voltar sai. Clicar num serviço abre o app dele na TV (e tenta cair no filme; se o app ignorar, mostra o título para buscar). O catálogo é lido do seu GitHub Pages, então não precisa reinstalar a cada atualização.

1. Instale o Tizen SDK e a extensão **Tizen** do VS Code (a principal, não só a "Tizen TV"), e no Package Manager do SDK a **Samsung Certificate Extension**.
2. Na TV: Apps → digite `12345` → Developer mode **On** e o IP do seu computador. Reinicie a TV.
3. `sdb connect IP_DA_TV`, depois crie o perfil de certificado **SelecaoOficial** (tipo Samsung) pela extensão do VS Code, com a TV conectada e sua conta Samsung.
4. `./tv/build.sh https://SEU-USUARIO.github.io/selecao-oficial/ SelecaoOficial IP_DA_TV:26101` (se o `tizen` não estiver no PATH: `TIZEN=/caminho/tizen ./tv/build.sh ...`).
5. Para ver o modo TV no navegador: abra o site com `?tv=1`.

**Trailer na TV**: abre em tela cheia e é comandado pelo controle remoto. **OK** pausa e retoma, **◀ ▶** voltam ou avançam 10 s, **Voltar** fecha e para o vídeo. Os anúncios do player incorporado não podem ser pulados pelo controle; **▲** abre o trailer no app do YouTube da TV, onde dá para pular (experimental: usa o servidor DIAL da própria TV, que pode pedir uma vez para permitir; requer reinstalar o app com `./tv/build.sh`).
