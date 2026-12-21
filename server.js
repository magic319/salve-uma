const path = require('path');
const fs = require('fs');
const express = require('express');
const Game = require('./shared/game');

// .env local (no Railway as variáveis vêm do painel)
try { process.loadEnvFile(path.join(__dirname, '.env')); } catch { /* sem .env */ }

const PORT = process.env.PORT || 3000;
const app = express();
app.set('trust proxy', 1); // Railway fica atrás de um proxy
require('./lib/kick-oficial')(app, express); // antes do express.json: o webhook da Kick precisa do corpo exato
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
    const entity = await spotifyEmbed('album', id);
    const body = {
      name: String(entity.name || entity.title || ''),
      tracks: entity.trackList.map((t) => ({ uri: String(t.uri || ''), title: String(t.title || ''), duration: Number(t.duration) || 0, playable: t.isPlayable !== false }))
        .filter((t) => /^spotify:track:[A-Za-z0-9]{22}$/.test(t.uri))
    };
    if (spotifyAlbums.size > 2000) spotifyAlbums.clear();
    spotifyAlbums.set(id, { body, until: Date.now() + 12 * 3600_000 });
    res.set('Cache-Control', 'public, max-age=3600');
    res.json(body);
  } catch (e) {
    res.status(502).json({ error: e.status ? 'spotify ' + e.status : e.formato ? 'formato' : 'sem resposta do spotify' });
  }
});
// os dados da página do player embutido do Spotify (álbum ou playlist), sem login
async function spotifyEmbed(tipo, id) {
  const r = await fetch('https://open.spotify.com/embed/' + tipo + '/' + id, { headers: { 'User-Agent': 'Mozilla/5.0', 'Accept-Language': 'pt-BR' }, signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw Object.assign(new Error('spotify ' + r.status), { status: r.status });
  const m = (await r.text()).match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  const entity = m && JSON.parse(m[1]).props.pageProps.state.data.entity;
  if (!entity || !Array.isArray(entity.trackList)) throw Object.assign(new Error('formato'), { formato: true });
  return entity;
}

// Avaliar álbum com uma playlist do Spotify no lugar do álbum: nome, dono, capa e as faixas (cada uma
// com o artista dela). O player embutido mostra no máximo as 100 primeiras faixas. Guarda 30 min
// (a pessoa pode estar mexendo na playlist).
const spotifyPlaylists = new Map(); // id -> { body, until }
app.get('/api/spotify-playlist', rateLimit, async (req, res) => {
  const id = String(req.query.id || '');
  if (!SPOTIFY_ID.test(id)) return res.status(400).json({ error: 'id inválido' });
  const hit = spotifyPlaylists.get(id);
  if (hit && hit.until > Date.now()) return res.json(hit.body);
  try {
    const e = await spotifyEmbed('playlist', id);
    const capas = ((e.coverArt && e.coverArt.sources) || []).filter((s) => s && /^https:\/\/[a-z0-9.-]+\.(scdn\.co|spotifycdn\.com)\//.test(String(s.url)));
    capas.sort((a, b) => (b.width || 0) - (a.width || 0));
    const body = {
      name: String(e.name || e.title || 'Playlist').slice(0, 200),
      owner: String(e.subtitle || '').slice(0, 100),
      cover: capas[0] ? String(capas[0].url) : '',
      tracks: e.trackList
        .filter((t) => /^spotify:track:[A-Za-z0-9]{22}$/.test(String(t.uri || '')) && t.isPlayable !== false)
        .map((t) => ({
          uri: String(t.uri), title: String(t.title || '').slice(0, 300), artist: String(t.subtitle || '').slice(0, 300), duration: Number(t.duration) || 0,
          preview: t.audioPreview && /^https:\/\/p\.scdn\.co\//.test(String(t.audioPreview.url)) ? String(t.audioPreview.url) : ''
        })),
      cheia: e.trackList.length >= 100 // o player embutido corta em 100: a playlist pode ter mais
    };
    if (spotifyPlaylists.size > 2000) spotifyPlaylists.clear();
    spotifyPlaylists.set(id, { body, until: Date.now() + 30 * 60_000 });
    res.json(body);
  } catch (e) {
    // 404: link errado ou playlist privada (o player embutido só abre playlist pública)
    res.status(e.status === 404 ? 404 : 502).json({ error: e.status === 404 ? 'nao-achou' : 'sem resposta do spotify' });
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
  const nTr = Math.max(0, Math.min(500, Number(req.query.n) || 0)); // número de faixas no Deezer
  const key = upc + '|' + plain(title) + '|' + plain(artist) + '|' + nTr;
  const hit = spotifyFinds.get(key);
  if (hit && hit.until > Date.now()) return res.json(hit.body);
  try {
    let token = await spotifyToken();
    if (!token) return res.json({ id: null, reason: 'sem-chave' });
    const api = async (url) => {
      for (let attempt = 0; attempt < 2; attempt++) {
        const r = await fetch('https://api.spotify.com/v1/' + url, { headers: { Authorization: 'Bearer ' + token }, signal: AbortSignal.timeout(8000) });
        if (r.status === 401 && !attempt) { spotifyAuth = null; token = await spotifyToken(); continue; }
        if (!r.ok) throw new Error('spotify ' + r.status);
        return r.json();
      }
      return {};
    };
    const search = async (q) => ((await api('search?type=album&limit=10&market=BR&q=' + encodeURIComponent(q))).albums || {}).items || [];
    // o código de barras de um álbum (a busca por "upc:" do Spotify às vezes põe na frente um disco
    // nada a ver; a lista de vários álbuns de uma vez é bloqueada para o app, então é um por um)
    const noZeros = (s) => String(s || '').replace(/^0+/, '');
    const upcOf = async (id) => { try { return noZeros(((await api('albums/' + id + '?market=BR')).external_ids || {}).upc); } catch { return ''; } };
    // quanto um resultado parece o álbum do Deezer: nome, artista, número de faixas e tipo
    const t = plain(title), a = plain(artist);
    const sameName = (x) => {
      const n = plain(x.name);
      if (!t) return String(x.name || '').trim().toLowerCase() === title.trim().toLowerCase() ? 2 : 0; // nome só de símbolos ("÷", "+")
      return n === t ? 2 : n && (n.includes(t) || t.includes(n)) ? 1 : 0;
    };
    const sameArtist = (x) => {
      const ns = (x.artists || []).map((y) => plain(y.name));
      return ns.includes(a) ? 2 : ns.some((n) => n && a && (n.includes(a) || a.includes(n))) ? 1 : 0;
    };
    const score = (x) => sameName(x) * 4 + sameArtist(x) * 3 + (nTr && x.total_tracks === nTr ? 2 : nTr && Math.abs(x.total_tracks - nTr) <= 2 ? 1 : 0) + (x.album_type === 'album' ? 1 : 0);
    const best = (items) => items.filter((x) => sameName(x) && sameArtist(x)).sort((p, q) => score(q) - score(p))[0] || null;
    let found = null, how = null;
    if (upc) {
      const items = await search('upc:' + upc);
      // confere o código de barras dos mais parecidos primeiro (quase sempre o primeiro já é)
      for (const x of items.slice().sort((p, q) => score(q) - score(p)).slice(0, 4)) {
        if ((await upcOf(x.id)) === noZeros(upc)) { found = x; how = 'upc'; break; }
      }
      if (!found && title && artist) { found = best(items); if (found) how = 'upc-nome'; }
    }
    if (!found && title && artist) {
      // pelo nome: só aceita se o nome do álbum e o artista baterem; tenta a busca por campo e depois a livre
      found = best(await search('album:' + title + ' artist:' + artist)) || best(await search(artist + ' ' + title));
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

// Avaliar álbum: tradução da letra para o português, verso a verso, feita pelo Claude (API da
// Anthropic). Precisa de ANTHROPIC_API_KEY (no Railway, no painel). O navegador manda só o número
// da letra no LRCLIB: o servidor busca a letra lá, então ninguém usa a rota para traduzir outro texto.
// Cada letra é traduzida uma vez só e fica guardada (na memória e em data/traducoes.json).
const { traduzir, Anthropic } = require('./lib/traducao');
const TRAD_MODEL = process.env.TRADUCAO_MODELO || 'claude-haiku-5-5';
// traduções novas por dia (custo): o álbum inteiro é traduzido quando abre, então no Haiku (barato) cabe bem mais
const TRAD_POR_DIA = Number(process.env.TRADUCAO_LIMITE_DIA) || (/haiku/.test(TRAD_MODEL) ? 1500 : 300);
const TRAD_POR_IP = 120; // traduções novas por pessoa por hora (cabe mais de um álbum inteiro)
const tradFile = process.env.TRADUCAO_ARQUIVO || path.join(__dirname, 'data', 'traducoes.json');
const traducoes = new Map(); // "g3:" + id do LRCLIB -> { lang, lines }
// a versão do prompt no começo da chave: quando o glossário melhora, as letras são traduzidas de novo (na próxima vez que abrirem)
const TRAD_V = 'g3:';
try { for (const [k, v] of Object.entries(JSON.parse(fs.readFileSync(tradFile, 'utf8')))) if (k.startsWith(TRAD_V)) traducoes.set(k, v); } catch { /* ainda não tem */ }
// as letras da Copa das Músicas 2026 já vêm traduzidas no repositório (data/ não vai para o deploy e pode
// se apagar a cada deploy): carregam por cima, e nenhuma delas gasta tradução nova
try { for (const [k, v] of Object.entries(require('./lib/traducoes-copa.json'))) if (k.startsWith(TRAD_V)) traducoes.set(k, v); } catch { /* sem o arquivo */ }
let tradSaveTimer = null;
function saveTraducoes() {
  clearTimeout(tradSaveTimer);
  tradSaveTimer = setTimeout(() => {
    fs.mkdir(path.dirname(tradFile), { recursive: true }, () => fs.writeFile(tradFile, JSON.stringify(Object.fromEntries(traducoes)), () => {}));
  }, 2000);
}
const tradIndo = new Map(); // id -> Promise (duas pessoas pedindo a mesma letra ao mesmo tempo)
const tradPorIp = new Map(); // ip -> { start, n }
let tradHoje = { dia: '', n: 0 };
const tradOn = () => !!(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);

// palavras muito comuns em português: letra que já é em português não vai para a tradução
const PT_WORDS = new Set('que não nao você voce eu meu minha pra para com uma um é é sou tá ta mais quando tudo nada amor vida coração coracao nós nos ela ele isso essa esse vai vou quero sem também tambem agora então entao aqui só so mim te teu tua seu sua'.split(' '));
const EN_WORDS = new Set('the you i me my and to it in on is that this your we be all for with know love baby don\'t i\'m oh what just like got can when so na yeah'.split(' '));
function looksPortuguese(lines) {
  let pt = 0, en = 0;
  for (const l of lines) for (const w of l.toLowerCase().split(/[^a-zà-ú']+/)) { if (PT_WORDS.has(w)) pt++; else if (EN_WORDS.has(w)) en++; }
  return pt >= 8 && pt > en * 2;
}

async function traduzirLetra(id, ctx) {
  const r = await fetch('https://lrclib.net/api/get/' + id, { headers: { 'User-Agent': 'Conteudinho (https://conteudinho.online)' }, signal: AbortSignal.timeout(8000) });
  if (r.status === 404) return { lang: '', lines: [] };
  if (!r.ok) throw new Error('lrclib ' + r.status);
  const rec = await r.json();
  // os mesmos versos, na mesma ordem, que o navegador mostra
  const verses = [];
  String(rec.syncedLyrics || '').split(/\r?\n/).forEach((row) => {
    row = row.replace(/^\[(\d+):(\d+):(\d+)\]/, '[$1:$2.$3]'); // algumas letras do LRCLIB vêm com [mm:ss:cc]
    const m = row.match(/^\[(\d+):(\d+(?:\.\d+)?)\](.*)$/);
    if (m) verses.push(m[3].trim());
  });
  const filled = verses.map((text, i) => ({ i, text })).filter((x) => x.text);
  if (!filled.length) return { lang: '', lines: [] };
  if (looksPortuguese(filled.map((x) => x.text))) return { lang: 'pt', lines: [] };

  const out = await traduzir({ ...ctx, texts: filled.map((x) => x.text), track: String(rec.trackName || ''), artist: String(rec.artistName || ''), model: TRAD_MODEL });
  const lang = out.lang;
  if (lang === 'pt') return { lang, lines: [] };
  const lines = verses.map(() => '');
  filled.forEach((f, k) => { lines[f.i] = out.t[k]; });
  return { lang, lines };
}

app.get('/api/traduzir-letra', async (req, res) => {
  const id = String(req.query.id || '');
  if (!/^\d{1,12}$/.test(id)) return res.status(400).json({ error: 'id inválido' });
  const hit = traducoes.get(TRAD_V + id);
  if (hit) { res.set('Cache-Control', 'public, max-age=86400'); return res.json(hit); }
  if (!tradOn()) return res.json({ off: true });
  if (!tradIndo.has(id)) {
    // limites só para tradução nova (a que custa)
    const now = Date.now(), dia = new Date().toISOString().slice(0, 10);
    if (tradHoje.dia !== dia) tradHoje = { dia, n: 0 };
    if (tradHoje.n >= TRAD_POR_DIA) return res.status(429).json({ error: 'Limite de traduções de hoje atingido.' });
    const e = tradPorIp.get(req.ip);
    if (!e || now - e.start > 3600_000) tradPorIp.set(req.ip, { start: now, n: 1 });
    else if (++e.n > TRAD_POR_IP) return res.status(429).json({ error: 'Muitas traduções em pouco tempo.' });
    if (tradPorIp.size > 5000) tradPorIp.clear();
    tradHoje.n++;
    // contexto opcional do álbum (ajuda a entender gíria e época); só texto curto
    const ctx = {};
    for (const [q, k] of [['album', 'album'], ['ano', 'year'], ['genero', 'genre']]) {
      const v = String(req.query[q] || '').replace(/\s+/g, ' ').trim().slice(0, 80);
      if (v) ctx[k] = v;
    }
    tradIndo.set(id, traduzirLetra(id, ctx).finally(() => tradIndo.delete(id)));
  }
  try {
    const body = await tradIndo.get(id);
    if (traducoes.size > 20000) traducoes.clear();
    traducoes.set(TRAD_V + id, body);
    saveTraducoes();
    res.set('Cache-Control', 'public, max-age=86400');
    res.json(body);
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) console.error('[traduzir-letra] ANTHROPIC_API_KEY inválida');
    else if (e instanceof Anthropic.RateLimitError) console.error('[traduzir-letra] limite da API da Anthropic');
    else if (e instanceof Anthropic.APIError) console.error('[traduzir-letra] API', e.status, e.message);
    else console.error('[traduzir-letra]', e.message || e);
    res.status(502).json({ error: 'não deu para traduzir' });
  }
});

// Avaliar álbum: clipe oficial da faixa no YouTube (API de dados do YouTube; precisa de YOUTUBE_API_KEY).
// A cota grátis é de 10.000 unidades por dia: pesquisar custa 100, listar vídeos de um canal custa 1 (a cada 50).
// Então, por artista, uma pesquisa acha o canal oficial dele (e o VEVO); as faixas são procuradas na lista de
// vídeos desses canais, quase de graça. Sem canal oficial reconhecível, volta a pesquisar faixa por faixa.
// Tudo fica guardado (na memória e em data/clipes.json). Sem a chave, o streamer ainda pode colar o link.
const CLIP_UNID_DIA = Number(process.env.YOUTUBE_UNIDADES_DIA) || 9500; // um pouco abaixo dos 10.000 do Google
const CLIP_POR_IP = 60; // faixas novas por pessoa por hora
const CLIP_TTL = 7 * 86400_000; // lista do canal e "não achei clipe": olha de novo depois de 7 dias (clipe novo)
const clipFile = process.env.CLIPES_ARQUIVO || path.join(__dirname, 'data', 'clipes.json');
// "v4|artista|faixa" -> { id, title } ou { none: true, at }; "v4|@artista" -> { at, canais, videos }
const clipes = new Map();
// a versão no começo da chave: quando a busca muda, as respostas antigas (feitas com a regra velha) são descartadas
const CLIP_V = 'v4|';
try { for (const [k, v] of Object.entries(JSON.parse(fs.readFileSync(clipFile, 'utf8')))) if (k.startsWith(CLIP_V)) clipes.set(k, v); } catch { /* ainda não tem */ }
let clipSaveTimer = null;
function saveClipes() {
  clearTimeout(clipSaveTimer);
  clipSaveTimer = setTimeout(() => {
    fs.mkdir(path.dirname(clipFile), { recursive: true }, () => fs.writeFile(clipFile, JSON.stringify(Object.fromEntries(clipes)), () => {}));
  }, 2000);
}
const clipIndo = new Map();
const artIndo = new Map();
const clipPorIp = new Map();
let unidHoje = { dia: '', n: 0 };
const clipNorm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const semVersao = (t) => String(t || '').replace(/\s*[([][^)\]]*[)\]]/g, '').replace(/\s+-\s+.*$/, '').trim() || String(t || '');
const htmlTxt = (s) => String(s || '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
const isoSeg = (s) => { const m = /PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/.exec(s || ''); return m ? (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0) : 0; };
const NAO_CLIPE = /\b(lyrics?|letra|legendad[oa]|traduc|audio|visualizer|visualiser|live|ao vivo|en vivo|reaction|react|cover|karaoke|8d|slowed|sped up|nightcore|remix|instrumental|tutorial|fan made|fanmade)\b/;
// canal oficial do artista: o nome dele, ou o VEVO dele
function canalOficial(channelTitle, artist) {
  const ch = clipNorm(channelTitle), artN = clipNorm(artist), junto = artN.replace(/ /g, '');
  return !!artN && (ch === artN || ch === junto || ch === junto + 'vevo' || ch === artN + ' vevo' || ch === artN + ' official' || ch === 'official ' + artN);
}
// a cota do Google zera à meia-noite do Pacífico
function gastarCota(n) {
  const dia = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' });
  if (unidHoje.dia !== dia) unidHoje = { dia, n: 0 };
  if (unidHoje.n + n > CLIP_UNID_DIA) throw Object.assign(new Error('cota do YouTube de hoje acabou'), { cota: true });
  unidHoje.n += n;
}
async function ytGet(rota, params, custo) {
  gastarCota(custo);
  if (process.env.CLIPES_LOG) console.log('[youtube]', rota, '+' + custo, '=', unidHoje.n);
  const r = await fetch('https://www.googleapis.com/youtube/v3/' + rota + '?' + new URLSearchParams({ ...params, key: process.env.YOUTUBE_API_KEY }), { signal: AbortSignal.timeout(8000) });
  if (r.status === 403) throw Object.assign(new Error('youtube 403'), { cota: true }); // cota do Google acabou (ou chave bloqueada)
  if (!r.ok) throw new Error('youtube ' + r.status);
  return r.json();
}

// escolhe o clipe entre os candidatos ({ id, title, ch }), com os detalhes do vídeo (duração, descrição, embed)
async function escolherClipe(cands, artist, track, dur) {
  if (!cands.length) return { none: true, at: Date.now() };
  const det = new Map(((await ytGet('videos', { part: 'snippet,contentDetails,status', id: cands.slice(0, 50).map((c) => c.id).join(',') }, 1)).items || []).map((v) => [v.id, v]));
  const nNome = clipNorm(semVersao(track)), nArt = clipNorm(artist).split(' ')[0];
  let best = null;
  for (const c of cands) {
    const v = det.get(c.id);
    if (!v || (v.status && (v.status.embeddable === false || v.status.privacyStatus === 'private'))) continue;
    const title = clipNorm(htmlTxt(c.title)), ch = clipNorm(c.ch);
    const desc = String((v.snippet && v.snippet.description) || '').toLowerCase();
    // faixa automática do YouTube (canal "Artista - Topic"): só a capa do álbum parada com a música
    if (/ - topic$/i.test(c.ch || '') || /provided to youtube by|auto-generated by youtube/.test(desc)) continue;
    // tem que ter cara de clipe: o título diz que é vídeo, a descrição fala do clipe/diretor, ou foi postado
    // no canal oficial do próprio artista (nome do artista ou VEVO) sem ser áudio/visualizer/letra.
    // Upload só de áudio de terceiros ("Artista - Música" com a capa) não tem nada disso.
    const ruim = title.match(NAO_CLIPE);
    const temVideo = /\b(official (music )?video|music video|video oficial|videoclipe|clipe( oficial)?|mv)\b/.test(title)
      || /music video|official video|directed by|director|\bdir\.|v[ií]deo oficial|videoclipe|clipe oficial|dirigido por|dire[cç][aã]o/.test(desc)
      || (canalOficial(c.ch, artist) && !ruim);
    if (!temVideo) continue;
    let score = 0;
    score += (' ' + title + ' ').includes(' ' + nNome + ' ') ? 4 : -8; // o nome da música tem que estar no título
    if (/\bofficial (music )?video\b|\bvideo oficial\b|\bclipe oficial\b|\bofficial video\b/.test(title)) score += 4;
    else if (/\bofficial\b|\boficial\b/.test(title)) score += 1;
    if ((nArt && ch.includes(nArt)) || /vevo/.test(ch)) score += 3;
    if (ruim && !nNome.includes(ruim[1])) score -= 6;
    const seg = isoSeg(v.contentDetails && v.contentDetails.duration);
    // teaser/trecho (os artistas postam prévias de 1 minuto): bem mais curto que a música não é o clipe
    if (seg && (seg < 90 || (dur && seg < dur * 0.6))) score -= 10;
    if (seg && dur) score -= Math.min(4, Math.abs(seg - dur) / 45);
    if (!best || score > best.score) best = { score, id: c.id, title: htmlTxt(c.title) };
  }
  return best && best.score >= 4 ? { id: best.id, title: best.title.slice(0, 200) } : { none: true, at: Date.now() };
}

// os canais oficiais do artista e a lista de vídeos deles (guardada por 7 dias)
function canalDoArtista(artist) {
  const k = CLIP_V + '@' + clipNorm(artist);
  const hit = clipes.get(k);
  if (hit && Date.now() - hit.at < CLIP_TTL) return Promise.resolve(hit);
  if (artIndo.has(k)) return artIndo.get(k);
  const p = (async () => {
    let canais = hit && hit.canais;
    if (!canais) {
      // uma pesquisa só: os canais oficiais aparecem entre os resultados
      const j = await ytGet('search', { part: 'snippet', type: 'video', maxResults: '25', q: artist + ' official music video' }, 100);
      const achados = new Map();
      for (const it of j.items || []) { const s = it.snippet; if (s && s.channelId && canalOficial(s.channelTitle, artist)) achados.set(s.channelId, s.channelTitle); }
      canais = [...achados].map(([id, title]) => ({ id, title }));
    }
    const videos = [];
    for (const c of canais) {
      // a playlist de envios do canal: "UU" no lugar do "UC" do id (até 1.000 vídeos mais novos)
      let page = '';
      for (let n = 0; n < 20; n++) {
        const j = await ytGet('playlistItems', { part: 'snippet', maxResults: '50', playlistId: 'UU' + c.id.slice(2), ...(page ? { pageToken: page } : {}) }, 1);
        for (const it of j.items || []) {
          const s = it.snippet, id = s && s.resourceId && s.resourceId.videoId;
          if (id && !/^(private|deleted) video$/i.test(s.title || '')) videos.push({ id, t: htmlTxt(s.title).slice(0, 150), c: c.title });
        }
        page = j.nextPageToken;
        if (!page) break;
      }
    }
    const a = { at: Date.now(), canais, videos };
    clipes.set(k, a);
    saveClipes();
    return a;
  })().finally(() => artIndo.delete(k));
  artIndo.set(k, p);
  return p;
}

async function buscarClipe(artist, track, dur) {
  const A = await canalDoArtista(artist);
  if (A.canais.length) {
    // procura a faixa na lista de vídeos dos canais oficiais (sem pesquisar)
    const nNome = clipNorm(semVersao(track));
    const cands = A.videos.filter((v) => (' ' + clipNorm(v.t) + ' ').includes(' ' + nNome + ' ')).map((v) => ({ id: v.id, title: v.t, ch: v.c }));
    const achou = await escolherClipe(cands, artist, track, dur);
    // parceria (feat./with/&) costuma ter o clipe no canal do convidado ou de uma produtora: aí vale pesquisar
    if (achou.id || !/\b(feat|ft|with|com)\b\.?|&/i.test(track)) return achou;
  }
  return pesquisarFaixa(artist, track, dur);
}
// pesquisa a faixa no YouTube (100 de cota)
async function pesquisarFaixa(artist, track, dur) {
  const j = await ytGet('search', { part: 'snippet', type: 'video', maxResults: '8', videoEmbeddable: 'true', q: artist + ' ' + semVersao(track) + ' official video' }, 100);
  const cands = (j.items || []).filter((x) => x.id && x.id.videoId).map((x) => ({ id: x.id.videoId, title: x.snippet.title, ch: x.snippet.channelTitle }));
  return escolherClipe(cands, artist, track, dur);
}

// Desligado por padrão: a busca gasta a cota da API do YouTube. Liga para todos com CLIPES_LIGADO=1, ou só para
// quem abriu o link especial (/avaliar-album?clipe=<CLIPES_CHAVE>): a página guarda a chave e manda em cada pedido.
// Desligado, nem o que já está guardado é entregue, e a página esconde a opção do clipe.
// Trocar CLIPES_CHAVE no ambiente invalida o link antigo (a página apaga a chave velha sozinha).
const CLIPES_LIGADO = process.env.CLIPES_LIGADO === '1';
const CLIPES_CHAVE = String(process.env.CLIPES_CHAVE || '');
function clipeLiberado(req) {
  if (CLIPES_LIGADO) return true;
  const k = String(req.get('x-clipe-chave') || '');
  if (CLIPES_CHAVE.length < 16 || k.length !== CLIPES_CHAVE.length) return false;
  return require('crypto').timingSafeEqual(Buffer.from(k), Buffer.from(CLIPES_CHAVE));
}
app.get('/api/clipe/status', (req, res) => { res.set('Cache-Control', 'no-store'); res.json({ on: clipeLiberado(req) }); });
app.get('/api/clipe', async (req, res) => {
  if (!clipeLiberado(req)) return res.json({ off: true, desligado: true });
  const artist = String(req.query.artista || '').trim().slice(0, 200), track = String(req.query.faixa || '').trim().slice(0, 200);
  const dur = Math.max(0, Math.min(7200, Number(req.query.dur) || 0));
  if (!artist || !track) return res.status(400).json({ error: 'faltou artista ou faixa' });
  const k = CLIP_V + clipNorm(artist) + '|' + clipNorm(semVersao(track));
  const hit = clipes.get(k);
  // private: a resposta depende da chave; só o navegador de quem pediu guarda
  if (hit && !(hit.none && Date.now() - (hit.at || 0) > CLIP_TTL)) { res.set('Cache-Control', 'private, max-age=86400'); return res.json(hit); }
  if (!process.env.YOUTUBE_API_KEY) return res.json({ off: true });
  if (!clipIndo.has(k)) {
    const now = Date.now();
    const e = clipPorIp.get(req.ip);
    if (!e || now - e.start > 3600_000) clipPorIp.set(req.ip, { start: now, n: 1 });
    else if (++e.n > CLIP_POR_IP) return res.status(429).json({ error: 'Muitas buscas em pouco tempo.' });
    if (clipPorIp.size > 5000) clipPorIp.clear();
    clipIndo.set(k, buscarClipe(artist, track, dur).finally(() => clipIndo.delete(k)));
  }
  try {
    const body = await clipIndo.get(k);
    if (clipes.size > 50000) clipes.clear();
    clipes.set(k, body);
    saveClipes();
    res.set('Cache-Control', 'private, max-age=86400');
    res.json(body);
  } catch (e) {
    if (e.cota) return res.status(429).json({ error: 'A cota do YouTube de hoje acabou: cole o link do clipe.' });
    console.error('[clipe]', e.message || e);
    res.status(502).json({ error: 'não deu para buscar o clipe' });
  }
});

// Copa das Músicas: salas com vários streamers votando juntos (lib/copa-musicas.js)
require('./lib/copa-musicas')(app, express);
// Copa do Chat multi-chat: vários streamers, os chats de todos na mesma Copa (lib/copa-chat.js)
require('./lib/copa-chat')(app, express);

// Impostor: salas por link ou código, cada um no seu celular (lib/impostor.js)
require('./lib/impostor')(app, express);

// Cidade Dorme: papéis secretos no celular, a discussão no chat da live (lib/cidade.js)
require('./lib/cidade')(app);

// Personagem misterioso: o Claude responde no papel de um personagem secreto (lib/personagem.js)
require('./lib/personagem')(app);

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
// Jogos feitos no Godot (public/godot/<jogo>/): o motor (index.wasm) tem ~32 MB e cai para ~8 MB
// compactado. Compacta na primeira vez que alguém pede (fora da linha principal, para não travar
// o resto do site) e guarda na memória até o arquivo mudar.
const zlib = require('zlib');
const GODOT_DIR = path.join(__dirname, 'public', 'godot');
const GODOT_TIPOS = { '.wasm': 'application/wasm', '.pck': 'application/octet-stream', '.js': 'application/javascript; charset=utf-8', '.html': 'text/html; charset=utf-8' };
const godotGz = new Map(); // arquivo -> { chave, promessa de { buf, etag } }
app.use('/godot', (req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return next();
  let rel;
  try { rel = decodeURIComponent(req.path); } catch { return next(); }
  if (rel.endsWith('/')) rel += 'index.html';
  const ext = path.extname(rel).toLowerCase();
  if (!GODOT_TIPOS[ext] || !/\bgzip\b/.test(String(req.headers['accept-encoding'] || ''))) return next();
  const file = path.normalize(path.join(GODOT_DIR, rel));
  if (!file.startsWith(GODOT_DIR + path.sep)) return next();
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) return next();
    const chave = st.size + '-' + Math.floor(st.mtimeMs);
    let item = godotGz.get(file);
    if (!item || item.chave !== chave) {
      item = { chave, p: fs.promises.readFile(file).then((b) => new Promise((ok, ruim) => zlib.gzip(b, { level: 9 }, (e, buf) => (e ? ruim(e) : ok({ buf, etag: '"gz-' + chave + '"' }))))) };
      godotGz.set(file, item);
      item.p.catch(() => godotGz.delete(file));
    }
    item.p.then(({ buf, etag }) => {
      res.set({ 'Content-Type': GODOT_TIPOS[ext], 'Content-Encoding': 'gzip', Vary: 'Accept-Encoding', ETag: etag, 'Cache-Control': 'no-cache' });
      if (req.headers['if-none-match'] === etag) return res.status(304).end();
      res.set('Content-Length', buf.length);
      res.end(req.method === 'HEAD' ? undefined : buf);
    }, next);
  });
});

// extensions: /salve-uma serve public/salve-uma.html (cada jogo do Conteudinho é uma página)
app.use(express.static(path.join(__dirname, 'public'), { maxAge: 0, extensions: ['html'] }));

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Erro no servidor. Tente de novo.' });
});

store.init()
  .then(() => {
    const server = app.listen(PORT, () => console.log(`Salve Uma rodando em http://localhost:${PORT} (votos: ${store.kind})`));
    // modo online do Idiotas Fight: o jogo procura o servidor de salas em /ws no mesmo site
    require('./lib/idiotas-fight-relay').attachRelay(server, '/ws');
    // WebSocket em qualquer outro caminho: fecha. Sem isso a conexão fica solta e, quando o outro
    // lado cai (ECONNRESET), o erro sem tratamento derruba o site inteiro.
    server.on('upgrade', (req, sock) => {
      sock.on('error', () => {});
      if (String(req.url || '/').split('?')[0] !== '/ws') sock.destroy();
    });
  })
  .catch((e) => { console.error('Falha ao iniciar o banco:', e); process.exit(1); });
