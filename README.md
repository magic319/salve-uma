# Conteudinho

Site de jogos para o streamer jogar com o chat da live (Kick). A página inicial (`/`) mostra as categorias — Música, Geral, Geografia e Futebol — e cada jogo é uma página própria. O streamer conecta o chat uma vez na página inicial (ou dentro de um jogo) e todas as páginas já abrem ligadas no mesmo canal; a conexão fica em `public/live.js`.

| Página | Jogo |
|---|---|
| `/salve-uma` | Salve Uma (abaixo) |

Os outros jogos aparecem na página inicial como "Em breve" e são liberados só com o chat conectado.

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
