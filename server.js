const path = require('path');
const fs = require('fs');
const express = require('express');
const Game = require('./shared/game');

// .env local (no Railway as variáveis vêm do painel)
try { process.loadEnvFile(path.join(__dirname, '.env')); } catch { /* sem .env */ }

const PORT = process.env.PORT || 3000;
const app = express();
app.set('trust proxy', 1); // Railway fica atrás de um proxy
app.use(express.json({ limit: '2kb' }));

// ---------------------------------------------------------------------------
// Armazenamento: Postgres quando DATABASE_URL existe (Railway), senão arquivo JSON.
// Cada pessoa tem 1 voto por rodada; votar de novo troca o voto.
// ---------------------------------------------------------------------------
function createPgStore(url) {
  const { Pool } = require('pg');
  const ssl = /localhost|127\.0\.0\.1|\.railway\.internal/.test(url) ? false : { rejectUnauthorized: false };
  const pool = new Pool({ connectionString: url, ssl });
  return {
    kind: 'postgres',
    async init() {
      await pool.query(`CREATE TABLE IF NOT EXISTS votes (
        voter_id   TEXT NOT NULL,
        round_id   TEXT NOT NULL,
        song_id    TEXT NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        PRIMARY KEY (voter_id, round_id)
      )`);
      await pool.query('CREATE INDEX IF NOT EXISTS votes_round_idx ON votes (round_id)');
      // Desafio do dia: um resultado por canal por dia (o primeiro que chega)
      await pool.query(`CREATE TABLE IF NOT EXISTS diario (
        dia         TEXT NOT NULL,
        canal       TEXT NOT NULL,
        pontos      INT NOT NULL,
        acertos     INT NOT NULL,
        chat_acertos INT NOT NULL,
        melhor_nome TEXT,
        melhor_pts  INT,
        criado      TIMESTAMPTZ NOT NULL DEFAULT now(),
        PRIMARY KEY (dia, canal)
      )`);
    },
    async salvarDiario(r) {
      const { rowCount } = await pool.query(
        `INSERT INTO diario (dia, canal, pontos, acertos, chat_acertos, melhor_nome, melhor_pts)
         VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (dia, canal) DO NOTHING`,
        [r.dia, r.canal, r.pontos, r.acertos, r.chatAcertos, r.melhorNome, r.melhorPts]
      );
      return rowCount === 1;
    },
    async rankingDiario(dia) {
      const { rows } = await pool.query(
        'SELECT canal, pontos, acertos, chat_acertos AS "chatAcertos", melhor_nome AS "melhorNome", melhor_pts AS "melhorPts" FROM diario WHERE dia = $1 ORDER BY pontos DESC, acertos DESC, criado ASC LIMIT 100',
        [dia]
      );
      return rows;
    },
    async vote(voterId, roundId, songId) {
      await pool.query(
        `INSERT INTO votes (voter_id, round_id, song_id) VALUES ($1, $2, $3)
         ON CONFLICT (voter_id, round_id) DO UPDATE SET song_id = EXCLUDED.song_id, updated_at = now()`,
        [voterId, roundId, songId]
      );
    },
    async counts(roundPrefix) {
      const { rows } = await pool.query(
        'SELECT round_id, song_id, COUNT(*)::int AS n FROM votes WHERE round_id LIKE $1 GROUP BY round_id, song_id',
        [roundPrefix + '%']
      );
      return rows;
    }
  };
}

function createFileStore(file) {
  let votes = {}; // { voterId: { roundId: songId } }
  let saving = Promise.resolve();
  const diarioFile = path.join(path.dirname(file), 'diario.json');
  let diario = {}; // { dia: { canal: resultado } }
  return {
    kind: 'arquivo ' + path.relative(process.cwd(), file),
    async init() {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      if (fs.existsSync(file)) votes = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (fs.existsSync(diarioFile)) diario = JSON.parse(fs.readFileSync(diarioFile, 'utf8'));
    },
    async salvarDiario(r) {
      const dia = diario[r.dia] || (diario[r.dia] = {});
      if (dia[r.canal]) return false;
      dia[r.canal] = { canal: r.canal, pontos: r.pontos, acertos: r.acertos, chatAcertos: r.chatAcertos, melhorNome: r.melhorNome, melhorPts: r.melhorPts, criado: Date.now() };
      await fs.promises.writeFile(diarioFile, JSON.stringify(diario));
      return true;
    },
    async rankingDiario(dia) {
      return Object.values(diario[dia] || {}).sort((a, b) => b.pontos - a.pontos || b.acertos - a.acertos || a.criado - b.criado).slice(0, 100)
        .map(({ criado, ...r }) => r);
    },
    async vote(voterId, roundId, songId) {
      (votes[voterId] = votes[voterId] || {})[roundId] = songId;
      const snapshot = JSON.stringify(votes);
      saving = saving.then(() => fs.promises.writeFile(file, snapshot));
      await saving;
    },
    async counts(roundPrefix) {
      const map = {};
      for (const picks of Object.values(votes)) {
        for (const [roundId, songId] of Object.entries(picks)) {
          if (!roundId.startsWith(roundPrefix)) continue;
          const k = roundId + '|' + songId;
          map[k] = (map[k] || 0) + 1;
        }
      }
      return Object.entries(map).map(([k, n]) => {
        const [round_id, song_id] = k.split('|');
        return { round_id, song_id, n };
      });
    }
  };
}

const store = process.env.DATABASE_URL
  ? createPgStore(process.env.DATABASE_URL)
  : createFileStore(path.join(__dirname, 'data', 'votes.json'));

// ---------------------------------------------------------------------------
// Limite simples de votos por IP (evita spam óbvio)
// ---------------------------------------------------------------------------
const hits = new Map();
function rateLimit(req, res, next) {
  const now = Date.now();
  const key = req.ip;
  const entry = hits.get(key);
  if (!entry || now - entry.start > 60_000) hits.set(key, { start: now, n: 1 });
  else if (++entry.n > 90) return res.status(429).json({ error: 'Muitos votos em pouco tempo. Espere um minuto.' });
  next();
}
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of hits) if (now - v.start > 60_000) hits.delete(k);
}, 60_000).unref();

function toResults(rows) {
  const out = {};
  for (const r of rows) {
    const round = Game.ROUNDS[r.round_id];
    // ignora votos em músicas que saíram da lista
    if (!round || !round.options.some((s) => s.id === r.song_id)) continue;
    (out[r.round_id] = out[r.round_id] || {})[r.song_id] = r.n;
  }
  return out;
}

// ---------------------------------------------------------------------------
// API
// ---------------------------------------------------------------------------
const VOTER_RE = /^[a-zA-Z0-9-]{16,64}$/;

app.get('/api/results', async (req, res, next) => {
  try {
    const cat = String(req.query.cat || '');
    if (!Game.CATEGORIES.some((c) => c.key === cat)) return res.status(400).json({ error: 'Categoria inválida.' });
    res.json({ results: toResults(await store.counts(cat + ':')) });
  } catch (e) { next(e); }
});

app.post('/api/vote', rateLimit, async (req, res, next) => {
  try {
    const { voterId, roundId, songId } = req.body || {};
    if (typeof voterId !== 'string' || !VOTER_RE.test(voterId)) return res.status(400).json({ error: 'Identificador de jogador inválido.' });
    const round = Game.ROUNDS[roundId];
    if (!round) return res.status(400).json({ error: 'Rodada inválida.' });
    if (!round.options.some((s) => s.id === songId)) return res.status(400).json({ error: 'Essa música não está nesta rodada.' });
    await store.vote(voterId, roundId, songId);
    const results = toResults(await store.counts(roundId));
    res.json({ ok: true, counts: results[roundId] || {} });
  } catch (e) { next(e); }
});

// Ranking das músicas mais salvas (geral ou por categoria)
app.get('/api/top', async (req, res, next) => {
  try {
    const cat = String(req.query.cat || '');
    if (cat && !Game.CATEGORIES.some((c) => c.key === cat)) return res.status(400).json({ error: 'Categoria inválida.' });
    const results = toResults(await store.counts(cat ? cat + ':' : ''));
    const totals = {};
    for (const counts of Object.values(results)) for (const [id, n] of Object.entries(counts)) totals[id] = (totals[id] || 0) + n;
    const top = Object.entries(totals).sort((a, b) => b[1] - a[1]).slice(0, 10)
      .map(([id, votes]) => ({ ...Game.SONG_BY_ID[id], votes }));
    res.json({ top });
  } catch (e) { next(e); }
});

// ---------------------------------------------------------------------------
// Trechos de 30 s do Deezer. O link do trecho expira depois de algumas horas,
// então o servidor pega um link novo pelo id da faixa (salvo em public/covers.js)
// e guarda em cache até perto de expirar.
// ---------------------------------------------------------------------------
const COVERS_FILE = path.join(__dirname, 'public', 'covers.js');
let covers = {};
let coversMtime = 0;
function trackIdFor(songId) {
  try {
    const mtime = fs.statSync(COVERS_FILE).mtimeMs;
    if (mtime !== coversMtime) {
      const m = fs.readFileSync(COVERS_FILE, 'utf8').match(/=\s*(\{[\s\S]*\});?\s*$/);
      covers = m ? JSON.parse(m[1]) : {};
      coversMtime = mtime;
    }
  } catch { /* sem arquivo de capas: sem trechos */ }
  const c = covers[songId];
  return Array.isArray(c) ? c[1] : null;
}

// O Deezer limita ~50 requisições a cada 5 s por IP. Esta fila segura no máximo
// 4 ao mesmo tempo, e um erro de limite espera e tenta de novo (sem guardar "sem trecho").
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let deezerBusy = 0;
const deezerQueue = [];
async function deezerTrack(trackId) {
  if (deezerBusy >= 4) await new Promise((r) => deezerQueue.push(r));
  deezerBusy++;
  try {
    for (let attempt = 0; attempt < 3; attempt++) {
      const res = await fetch('https://api.deezer.com/track/' + trackId, { signal: AbortSignal.timeout(5000) });
      const body = await res.json();
      if (!body.error) return body;
      await sleep(1200 * (attempt + 1));
    }
    throw new Error('Deezer ocupado');
  } finally {
    deezerBusy--;
    const next = deezerQueue.shift();
    if (next) next();
  }
}

const previewCache = new Map(); // songId -> { url, until }
async function previewFor(songId) {
  const hit = previewCache.get(songId);
  if (hit && hit.until > Date.now()) return hit.url;
  const trackId = trackIdFor(songId);
  if (!trackId) return null;
  const body = await deezerTrack(trackId); // erro aqui não entra no cache: tenta de novo na próxima vez
  const url = (body && body.preview) || null;
  const exp = url && Number((url.match(/exp=(\d+)/) || [])[1]);
  // guarda até 10 min antes de expirar (ou 1 h se o link não disser quando expira)
  const until = exp ? exp * 1000 - 10 * 60_000 : Date.now() + 60 * 60_000;
  previewCache.set(songId, { url, until: url ? until : Date.now() + 10 * 60_000 });
  return url;
}

app.get('/api/preview', async (req, res, next) => {
  try {
    const ids = String(req.query.ids || '').split(',').filter((id) => Game.SONG_BY_ID[id]).slice(0, 10);
    const out = {};
    await Promise.all(ids.map(async (id) => {
      try { out[id] = await previewFor(id); } catch { out[id] = null; }
    }));
    res.json({ previews: out });
  } catch (e) { next(e); }
});

// Avaliar álbum: lista de faixas de um álbum do Spotify (com o ID de cada faixa), para o player do
// site mandar o player do Spotify tocar a faixa certa. Vem da página pública do player embutido do
// Spotify (o navegador não pode ler essa página direto). Guarda 12 h por álbum.
const SPOTIFY_ID = /^[A-Za-z0-9]{22}$/;
const spotifyAlbums = new Map(); // id -> { body, until }
app.get('/api/spotify-album', async (req, res) => {
  const id = String(req.query.id || '');
  if (!SPOTIFY_ID.test(id)) return res.status(400).json({ error: 'id inválido' });
  const hit = spotifyAlbums.get(id);
  if (hit && hit.until > Date.now()) return res.json(hit.body);
  try {
    const r = await fetch('https://open.spotify.com/embed/album/' + id, { headers: { 'User-Agent': 'Mozilla/5.0', 'Accept-Language': 'pt-BR' }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) return res.status(502).json({ error: 'spotify ' + r.status });
    const m = (await r.text()).match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
    const entity = m && JSON.parse(m[1]).props.pageProps.state.data.entity;
    if (!entity || !Array.isArray(entity.trackList)) return res.status(502).json({ error: 'formato' });
    const body = {
      name: String(entity.name || entity.title || ''),
      tracks: entity.trackList.map((t) => ({ uri: String(t.uri || ''), title: String(t.title || ''), duration: Number(t.duration) || 0, playable: t.isPlayable !== false }))
        .filter((t) => /^spotify:track:[A-Za-z0-9]{22}$/.test(t.uri))
    };
    if (spotifyAlbums.size > 2000) spotifyAlbums.clear();
    spotifyAlbums.set(id, { body, until: Date.now() + 12 * 3600_000 });
    res.set('Cache-Control', 'public, max-age=3600');
    res.json(body);
  } catch {
    res.status(502).json({ error: 'sem resposta do spotify' });
  }
});

// Avaliar álbum: acha o álbum no Spotify sozinho (busca oficial do Spotify, sem login de usuário).
// Precisa de SPOTIFY_CLIENT_ID e SPOTIFY_CLIENT_SECRET (app em developer.spotify.com; no Railway, no
// painel). Procura pelo código de barras (UPC) que o Deezer dá, que acha exatamente o mesmo álbum;
// se não achar, procura pelo nome do álbum e do artista. Sem as chaves, o streamer cola o link.
let spotifyAuth = null; // { token, until }
async function spotifyToken() {
  const id = process.env.SPOTIFY_CLIENT_ID, secret = process.env.SPOTIFY_CLIENT_SECRET;
  if (!id || !secret) return null;
  if (spotifyAuth && spotifyAuth.until > Date.now()) return spotifyAuth.token;
  const r = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { Authorization: 'Basic ' + Buffer.from(id + ':' + secret).toString('base64'), 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=client_credentials',
    signal: AbortSignal.timeout(8000)
  });
  if (!r.ok) throw new Error('spotify token ' + r.status);
  const j = await r.json();
  spotifyAuth = { token: j.access_token, until: Date.now() + (Number(j.expires_in || 3600) - 120) * 1000 };
  return spotifyAuth.token;
}
const plain = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\(.*?\)|\[.*?\]/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
const spotifyFinds = new Map(); // chave -> { body, until }
app.get('/api/spotify-find', rateLimit, async (req, res) => {
  const upc = String(req.query.upc || '').replace(/\D/g, '').slice(0, 14);
  const title = String(req.query.title || '').slice(0, 200), artist = String(req.query.artist || '').slice(0, 200);
  if (!upc && !(title && artist)) return res.status(400).json({ error: 'faltam dados' });
  const key = upc + '|' + plain(title) + '|' + plain(artist);
  const hit = spotifyFinds.get(key);
  if (hit && hit.until > Date.now()) return res.json(hit.body);
  try {
    let token = await spotifyToken();
    if (!token) return res.json({ id: null, reason: 'sem-chave' });
    const search = async (q) => {
      for (let attempt = 0; attempt < 2; attempt++) {
        const r = await fetch('https://api.spotify.com/v1/search?type=album&limit=10&market=BR&q=' + encodeURIComponent(q), { headers: { Authorization: 'Bearer ' + token }, signal: AbortSignal.timeout(8000) });
        if (r.status === 401 && !attempt) { spotifyAuth = null; token = await spotifyToken(); continue; }
        if (!r.ok) throw new Error('spotify search ' + r.status);
        return ((await r.json()).albums || {}).items || [];
      }
      return [];
    };
    let found = null, how = null;
    if (upc) { const items = await search('upc:' + upc); if (items[0]) { found = items[0]; how = 'upc'; } }
    if (!found && title && artist) {
      // pelo nome: só aceita se o nome do álbum e o artista baterem
      const t = plain(title), a = plain(artist);
      const items = await search('album:' + title + ' artist:' + artist);
      found = items.find((x) => plain(x.name) === t && (x.artists || []).some((y) => plain(y.name) === a))
        || items.find((x) => (plain(x.name).includes(t) || t.includes(plain(x.name))) && (x.artists || []).some((y) => plain(y.name).includes(a) || a.includes(plain(y.name))));
      if (found) how = 'nome';
    }
    const body = found ? { id: found.id, name: found.name, artist: (found.artists || []).map((x) => x.name).join(', '), how } : { id: null, reason: 'nao-achou' };
    if (spotifyFinds.size > 5000) spotifyFinds.clear();
    spotifyFinds.set(key, { body, until: Date.now() + 24 * 3600_000 });
    res.json(body);
  } catch (e) {
    res.status(502).json({ id: null, reason: 'erro', error: String(e.message || e) });
  }
});

// Modo live: chave atual do chat da Kick (Pusher). A Kick troca essa chave sem aviso, então
// ela é pedida para a própria Kick. O navegador tenta pedir direto; esta rota é o plano B
// caso a Kick não deixe o navegador fazer o pedido. Guarda a resposta por 10 min.
const SAFE_KEY = /^[A-Za-z0-9_-]{2,64}$/;
let kickCache = null; // { creds, until }
app.get('/api/kick/connection', async (req, res) => {
  if (kickCache && kickCache.until > Date.now()) return res.json(kickCache.creds);
  try {
    const r = await fetch('https://web.kick.com/api/v1/realtime/connection', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ client: { id: 'salve-uma', type: 'web' }, capabilities: { accepted_providers: [{ provider: 'pusher' }] } }),
      signal: AbortSignal.timeout(6000)
    });
    if (!r.ok) throw new Error('Kick respondeu ' + r.status);
    const body = await r.json();
    const conns = (body && body.data && body.data.connections) || body.connections || [];
    const c = conns.find((x) => x.provider === 'pusher');
    const creds = c && c.credentials && { app_key: c.credentials.app_key, cluster: c.credentials.cluster };
    if (!creds || !SAFE_KEY.test(creds.app_key || '') || !SAFE_KEY.test(creds.cluster || '')) throw new Error('resposta inesperada da Kick');
    kickCache = { creds, until: Date.now() + 10 * 60_000 };
    res.json(creds);
  } catch (e) {
    res.status(502).json({ error: 'Não deu para pegar a chave do chat da Kick: ' + e.message });
  }
});

// Chave pública (client token) do Mapillary para o visualizador de ruas do "Onde é isso?"
app.get('/api/config', (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json({ mapillaryToken: process.env.MAPILLARY_TOKEN || null });
});

// Avisos de erro dos jogos: o navegador manda página, mensagem e navegador (nada do chat).
// Ficam no log do Railway e os últimos 300 em memória; para ver: /api/erros?chave=<ERROS_KEY>.
const erros = [];
const errosPorIp = new Map();
app.post('/api/erro', (req, res) => {
  const ip = req.ip || '';
  const minuto = Math.floor(Date.now() / 60000);
  const c = errosPorIp.get(ip);
  if (c && c.minuto === minuto && c.n >= 20) return res.status(429).end();
  errosPorIp.set(ip, c && c.minuto === minuto ? { minuto, n: c.n + 1 } : { minuto, n: 1 });
  if (errosPorIp.size > 5000) errosPorIp.clear();
  const b = req.body || {};
  const txt = (v, n) => String(v == null ? '' : v).slice(0, n);
  const e = { quando: new Date().toISOString(), page: txt(b.page, 120), msg: txt(b.msg, 300), stack: txt(b.stack, 800), ua: txt(b.ua, 200) };
  if (!e.msg) return res.status(400).end();
  erros.push(e);
  if (erros.length > 300) erros.shift();
  console.error('[erro no jogo]', e.page, '·', e.msg);
  res.status(204).end();
});
app.get('/api/erros', (req, res) => {
  const key = process.env.ERROS_KEY;
  if (!key || req.query.chave !== key) return res.status(404).end();
  res.set('Cache-Control', 'no-store');
  res.json({ total: erros.length, erros: erros.slice().reverse() });
});

// ---------------------------------------------------------------------------
// Desafio do dia: cada canal tem o seu desafio (gerado no navegador pelo nome do canal + data);
// o primeiro resultado do dia de cada canal vai para o ranking. Dia no horário de Brasília.
const hojeBR = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
const CANAL = /^[a-z0-9_-]{2,30}$/;
const diarioPorIp = new Map();
app.get('/api/diario', async (req, res, next) => {
  try {
    const dia = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.dia || '')) ? req.query.dia : hojeBR();
    res.set('Cache-Control', 'no-store');
    res.json({ dia, hoje: hojeBR(), ranking: await store.rankingDiario(dia) });
  } catch (e) { next(e); }
});
app.post('/api/diario', async (req, res, next) => {
  try {
    const ip = req.ip || '';
    const minuto = Math.floor(Date.now() / 60000);
    const c = diarioPorIp.get(ip);
    if (c && c.minuto === minuto && c.n >= 5) return res.status(429).json({ erro: 'muitas tentativas' });
    diarioPorIp.set(ip, c && c.minuto === minuto ? { minuto, n: c.n + 1 } : { minuto, n: 1 });
    const b = req.body || {};
    const canal = String(b.canal || '').toLowerCase();
    const int = (v, max) => Math.max(0, Math.min(max, Math.round(Number(v) || 0)));
    if (!CANAL.test(canal) || canal === 'teste') return res.status(400).json({ erro: 'canal inválido' });
    if (b.dia !== hojeBR()) return res.status(400).json({ erro: 'o desafio é de outro dia' });
    const r = {
      dia: b.dia, canal, pontos: int(b.pontos, 150), acertos: int(b.acertos, 10), chatAcertos: int(b.chatAcertos, 10),
      melhorNome: b.melhorNome ? String(b.melhorNome).slice(0, 40) : null, melhorPts: b.melhorNome ? int(b.melhorPts, 150) : null
    };
    const novo = await store.salvarDiario(r);
    res.json({ ok: true, contou: novo });
  } catch (e) { next(e); }
});

app.get('/health', (req, res) => res.json({ ok: true, store: store.kind }));

// ---------------------------------------------------------------------------
// Arquivos do site
// ---------------------------------------------------------------------------
// Sem cache longo: o navegador confere (ETag) a cada carregamento, então uma versão nova
// do jogo aparece no próximo F5 em vez de ficar até 1 h presa no cache.
app.get('/game.js', (req, res) => res.sendFile(path.join(__dirname, 'shared', 'game.js'), { maxAge: 0 }));
// extensions: /salve-uma serve public/salve-uma.html (cada jogo do Conteudinho é uma página)
app.use(express.static(path.join(__dirname, 'public'), { maxAge: 0, extensions: ['html'] }));

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Erro no servidor. Tente de novo.' });
});

store.init()
  .then(() => app.listen(PORT, () => console.log(`Salve Uma rodando em http://localhost:${PORT} (votos: ${store.kind})`)))
  .catch((e) => { console.error('Falha ao iniciar o banco:', e); process.exit(1); });
