# Conteudinho

Site de jogos para o streamer jogar com o chat da live (Kick). A página inicial (`/`) mostra as categorias — Música, Geral, Geografia e Futebol — e cada jogo é uma página própria. O streamer conecta o chat uma vez na página inicial (ou dentro de um jogo) e todas as páginas já abrem ligadas no mesmo canal; a conexão fica em `public/live.js`.

| Página | Jogo |
|---|---|
| `/desafio-do-dia` | Desafio do dia — 10 rodadas variadas sorteadas pelo nome do canal + data (cada canal tem o seu); o primeiro resultado do dia vai para o ranking do dia (`/api/diario`, tabela `diario`) |
| `/salve-uma` | Salve Uma (abaixo) |
| `/qual-e-a-musica` | Qual é a música? — trecho com a capa escondida; o chat digita o nome (com tolerância a erro) ou, no modo fácil, responde de 1 a 4 |
| `/que-ano-e` | Que ano é? — o chat digita o ano da música; pontua quem chegar mais perto |
| `/voce-conhece-seu-chat` | Você conhece seu chat? — dilemas de "você prefere"; o streamer trava em segredo o que acha que o chat vai escolher (`public/data/dilemas.js`) |
| `/pesquisa-do-chat` | Pesquisa do chat — pergunta aberta, o chat responde e sai o top 5; o streamer palpita antes (`public/data/pesquisas.js`) |
| `/desenha-ai` | Desenha aí — o streamer recebe uma palavra secreta e desenha na tela do site; o chat adivinha (`public/data/palavras.js`) |
| `/mimica` | Mímica — palavra secreta, o streamer faz a mímica na câmera; o chat adivinha (`public/data/palavras.js`) |
| `/quem-disse-isso` | Quem disse isso? — frase famosa, o chat digita quem disse (`public/data/frases.js`) |
| `/verdade-ou-mentira` | Verdade ou mentira — fatos curiosos, streamer x maioria do chat (`public/data/fatos.js`) |
| `/onde-e-isso` | Onde é isso? — imagem de rua do Mapillary (dá para girar e andar), o chat digita o país (`public/data/ruas.js`, gerado por `scripts/fetch-ruas.js`; precisa de `MAPILLARY_TOKEN` no servidor) |
| `/bandeiras` | Bandeiras — o chat digita o país da bandeira (`public/flags/`, baixadas por `scripts/fetch-flags.js`) |
| `/capitais` | Capitais — o chat digita a capital (`public/data/paises.js`) |
| `/copa-do-chat` | Copa do Chat — inscrição pelo chat, times de 5 com escudo de clube europeu e geral igual (os jogadores variam), grupos + mata-mata simulados e animados no campinho (foto da conta da Kick), estatísticas e premiação (`public/copa.js`) |
| `/quem-e-o-jogador` | Quem é o jogador? — 5 dicas, uma de cada vez; menos dicas, mais pontos (`public/data/futebol.js`; fotos na revelação em `public/data/fotos-jogadores.js`, geradas por `scripts/fetch-fotos-jogadores.js`) |
| `/qual-e-o-time` | Qual é o time? — mesma ideia, com clubes (`public/data/futebol.js`) |
| `/escudo-do-time` | Escudo do time — o escudo começa embaçado e fica nítido (`public/escudos/` e `public/data/escudos.js`, baixados por `scripts/fetch-escudos.js`; clubes brasileiros também de `public/data/brasileirao.js`) |
| `/jogador-do-brasileirao` | Quem é esse jogador? (Brasileirão) — foto do elenco atual, embaçada no começo (`public/data/brasileirao.js` e `public/jogadores/`, gerados por `scripts/fetch-brasileirao.js` com a API-Football; precisa de `APIFOOTBALL_KEY` no `.env`, plano grátis de 100 consultas/dia, usa ~42) |
| `/que-estadio-e-esse` | Que estádio é esse? — foto do estádio embaçada no começo; vale o nome popular ou o oficial (`public/estadios/` e `estadios` em `public/data/brasileirao.js`, do mesmo script) |
| `/que-ano-foi` | Que ano foi? — fato do futebol, todo mundo chuta o ano (`public/data/futebol.js`) |
| `/quanto-custa` | Quanto custa? — chutes de preço com ano de referência, streamer x mediana do chat (`public/data/precos.js`) |

Os jogos com o chat só abrem com o chat conectado; os que ainda não existem aparecem como "Em breve". Os pontos dos viewers somam no **placar da live** (`public/kit.js`), guardado no navegador do streamer até ele zerar. Peças compartilhadas pelos jogos (barra do chat, trechos do Deezer, placar) ficam em `public/kit.js`.

# Salve Uma

Jogo de música: a cada rodada aparece um ano e 10 músicas que fizeram sucesso nele, uma por vez, cada uma com a capa do álbum e tocando um trechinho. Um botão de play na capa continua a música ou pausa. Você salva uma e vê quantos por cento das pessoas salvaram cada música.

São duas categorias:

- **Todo o Brasil**: as 10 músicas brasileiras escolhidas para o ano
- **Brasil x Gringa**: 5 dessas 10 contra 5 músicas gringas do mesmo ano
- **Gringa**: 10 músicas gringas por ano, escolhidas a dedo, de 1970 a 1999 (os anos seguintes ainda não foram revisados e ficam de fora pelo `maxYear` da categoria)
- **K-pop**: 10 músicas de K-pop por ano, a partir de 2010 (não entram no Brasil x Gringa)

## Mata-mata

No fim de cada partida, as músicas que a pessoa salvou podem disputar um mata-mata: duas por vez, a pessoa escolhe qual segue, até sobrar a campeã. A ordem dos duelos é sorteada e, com número ímpar, uma música passa direto para a fase seguinte. No modo live, os anos em que o streamer não votou entram com a escolha do chat, e o chat também pode votar em cada duelo (1 ou 2).

## Modo live (Kick)

Na página inicial, o streamer digita o nome do canal na Kick e conecta o chat. Em cada rodada aparece um número de 1 a 10 em cada capa e o botão "Abrir votação do chat", com tempo de 15 a 90 s. Durante esse tempo, mensagens que sejam só um número contam como voto; cada pessoa do chat tem um voto por votação e vale o último número que mandou. No fim aparece a música que o chat salvou.

- Os votos do chat ficam só no navegador do streamer: não vão para o servidor nem entram nas porcentagens do site.
- O chat é lido direto pelo navegador, pela mesma conexão que o site da Kick usa (Pusher). Não é a API oficial da Kick, então pode parar de funcionar se a Kick mudar algo. Se isso acontecer, o caminho estável é a API oficial (`chat.message.sent` por webhook), que exige criar um app no portal de desenvolvedor da Kick.
- O canal `teste` simula um chat votando, para experimentar sem live.
- Se a Kick não deixar o navegador buscar o canal pelo nome, dá para digitar o id numérico do chat no lugar.

## Rodar localmente

```bash
npm install
npm start
# abra http://localhost:3000
```

Sem `DATABASE_URL`, os votos ficam em `data/votes.json`.

## Deploy no Railway

1. Suba esta pasta para um repositório no GitHub.
2. No Railway: **New Project → Deploy from GitHub repo** e escolha o repositório.
3. No mesmo projeto: **New → Database → Add PostgreSQL**.
4. No serviço do app, abra **Variables** e adicione `DATABASE_URL` como referência à variável do Postgres: `${{Postgres.DATABASE_URL}}`.
5. Em **Settings → Networking**, clique em **Generate Domain** para ter o link público.

O Railway detecta o Node sozinho e roda `npm start`. A tabela `votes` é criada automaticamente na primeira inicialização. Para conferir se o app está usando o Postgres, abra `/health`.

## Editar as músicas

Tudo fica em `shared/game.js`, uma música por linha:

```
ano|origem|gênero|artista|título
2011|b|sert|Michel Teló|Ai Se Eu Te Pego
```

- `origem`: `b` = Brasil, `g` = gringa
- gêneros BR: `sert`, `funk`, `pag`, `mpb`, `rocknac`, `rapnac`, `popbr`
- gêneros gringos: `pop`, `rock`, `hip`, `ele`, `lat`
- K-pop: origem `k`, gênero `kpop`

O jogo vai de 1980 em diante. Cada ano tem 10 músicas brasileiras escolhidas a dedo, todas aparecem em "Todo o Brasil". O ano de cada música é o ano em que ela fez sucesso. No "Brasil x Gringa", 5 das 10 brasileiras e 5 gringas do mesmo ano são sorteadas de forma fixa, então todo mundo vê as mesmas e as porcentagens são comparáveis. O gênero de cada música não muda as rodadas, só organiza a lista.

Atenção: incluir ou remover músicas de um ano pode mudar as opções daquela rodada. Votos em músicas que saíram da rodada deixam de contar.

## Capas e trechos

As capas e os trechos de 30 s vêm da API pública do Deezer. O arquivo `public/covers.js` guarda, para cada música, o hash da capa e o id da faixa no Deezer. O link do trecho expira depois de algumas horas, então ele é pedido na hora. Quem pede é o próprio navegador de quem joga (JSONP direto no Deezer), porque o Deezer libera cada faixa por país: o servidor no Railway fica nos EUA, onde muita música brasileira não está liberada. Se o Deezer não responder, o navegador usa a rota `/api/preview` do servidor.

A busca do script prefere a gravação que fez sucesso: descarta remix, mix, medley, karaokê, cover e artistas "imitadores", aceita "Radio Edit"/"Single Version", e no sertanejo e no pagode aceita a versão ao vivo quando ela é a mais ouvida. Depois de incluir músicas, rode:

```bash
node scripts/fetch-covers.js        # busca só as músicas sem capa
node scripts/fetch-covers.js --all  # busca tudo de novo
```

O script lista no final as músicas que não encontrou; elas aparecem com as iniciais do artista no lugar da capa.

## API

| Rota | O que faz |
|---|---|
| `GET /api/results?cat=sertanejo` | votos por rodada e por música da categoria |
| `POST /api/vote` `{voterId, roundId, songId}` | registra ou troca o voto e devolve a contagem da rodada |
| `GET /api/top[?cat=...]` | 10 músicas mais salvas |
| `GET /api/preview?ids=a,b,...` | link do trecho de 30 s de até 10 músicas (`null` quando não tem) |
| `GET /health` | status e tipo de armazenamento |

Cada navegador recebe um id anônimo guardado no `localStorage`, com 1 voto por rodada. Há um limite de 90 votos por minuto por IP. Isso segura spam simples, mas não impede alguém determinado de votar várias vezes limpando o navegador. Se precisar de mais segurança, adicione login ou captcha.

## Avisos de erro

Erros de JavaScript nos jogos são enviados para `POST /api/erro` (página, mensagem e navegador, nada do chat), aparecem no log do servidor e os últimos 300 ficam em memória. Para ver: defina a variável `ERROS_KEY` no Railway e abra `/api/erros?chave=<ERROS_KEY>`.
