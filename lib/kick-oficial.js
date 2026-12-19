/*
 * Chat da Kick pela API oficial (https://docs.kick.com).
 *
 * O streamer entra com a conta da Kick (OAuth 2.1 com PKCE). O site só pede para ver quem ele é e o canal
 * dele: nunca vê a senha e não pode escrever nada no chat. Depois disso, a própria Kick manda cada mensagem
 * do chat para cá (webhook "chat.message.sent", assinada pela Kick), e daqui ela vai para a página do jogo
 * por SSE. É o mesmo chat que o site lê pelo nome do canal, mas pelo caminho oficial: não quebra quando a
 * Kick muda o site.
 *
 * Precisa de um app em https://kick.com/settings/developer com:
 *   Redirect URL: <KICK_SITE>/api/kick/callback
 *   Webhook URL:  <KICK_SITE>/api/kick/webhook   (com "Enable Webhooks" ligado)
 * e das variáveis KICK_CLIENT_ID e KICK_CLIENT_SECRET (KICK_SITE é https://conteudinho.online se faltar).
 * Sem elas, o botão "Entrar com a Kick" não aparece e tudo continua pelo nome do canal.
 *
 * Quem entrou recebe um "passe" assinado aqui (o id do canal + uma assinatura): não guarda nada no servidor,
 * então reiniciar o servidor não desconecta ninguém. As inscrições na Kick são feitas com o token do app e
 * canceladas quando ninguém escuta aquele canal por umas horas (para a Kick não mandar o chat à toa).
 *
 *   GET  /api/kick/oficial                 { on }   o login está configurado?
 *   GET  /api/kick/login?volta=/pagina     manda para a Kick; volta para a página com #kick=<passe>&canal=<slug>
 *   GET  /api/kick/callback                a Kick volta aqui
 *   POST /api/kick/webhook                 a Kick manda as mensagens
 *   GET  /api/kick/oficial/chat?t=<passe>  SSE com as mensagens do chat desse canal
 */
const crypto = require('crypto');

const ID = 'https://id.kick.com', API = 'https://api.kick.com';
const cfg = () => ({ id: process.env.KICK_CLIENT_ID || '', segredo: process.env.KICK_CLIENT_SECRET || '', site: (process.env.KICK_SITE || 'https://conteudinho.online').replace(/\/+$/, '') });
const ligado = () => { const c = cfg(); return !!(c.id && c.segredo); };
const b64u = (b) => Buffer.from(b).toString('base64url');

// ---------- passe ----------
function assinar(txt) { return crypto.createHmac('sha256', cfg().segredo + ':passe-kick').update(txt).digest('base64url'); }
function novoPasse(uid, slug) { const corpo = b64u(JSON.stringify({ u: uid, s: slug, t: Date.now() })); return corpo + '.' + assinar(corpo); }
function lerPasse(p) {
  const [corpo, sig] = String(p || '').split('.');
  if (!corpo || !sig) return null;
  const certo = assinar(corpo);
  if (sig.length !== certo.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(certo))) return null;
  try { const j = JSON.parse(Buffer.from(corpo, 'base64url').toString()); return Number.isInteger(j.u) && j.u > 0 ? j : null; } catch { return null; }
}

// ---------- token do app (para as inscrições) ----------
let appTok = null; // { tok, ate }
async function tokenApp() {
  if (appTok && appTok.ate > Date.now()) return appTok.tok;
  const c = cfg();
  const r = await fetch(ID + '/oauth/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'client_credentials', client_id: c.id, client_secret: c.segredo }), signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error('token do app: ' + r.status);
  const j = await r.json();
  appTok = { tok: j.access_token, ate: Date.now() + Math.max(60, Number(j.expires_in) || 3600) * 1000 - 120000 };
  return appTok.tok;
}
async function kickApi(metodo, caminho, { tok, json } = {}) {
  const r = await fetch(API + caminho, { method: metodo, headers: Object.assign({ Authorization: 'Bearer ' + (tok || await tokenApp()), Accept: 'application/json' }, json ? { 'Content-Type': 'application/json' } : {}), body: json ? JSON.stringify(json) : undefined, signal: AbortSignal.timeout(10000) });
  if (r.status === 401 && !tok) appTok = null;
  if (!r.ok) throw new Error(metodo + ' ' + caminho.split('?')[0] + ': ' + r.status);
  return r.status === 204 ? null : r.json().catch(() => null);
}

// ---------- inscrições ----------
// por canal: { sub (id na Kick), ouvintes (Set de res), visto (última vez com alguém ouvindo), pedindo }
const canais = new Map();
const canal = (uid) => { let c = canais.get(uid); if (!c) canais.set(uid, c = { sub: null, ouvintes: new Set(), visto: Date.now(), pedindo: null }); return c; };
async function garantirInscricao(uid) {
  const c = canal(uid);
  if (c.sub) return;
  if (c.pedindo) return c.pedindo;
  c.pedindo = (async () => {
    const lista = await kickApi('GET', '/public/v1/events/subscriptions?broadcaster_user_id=' + uid);
    const ja = ((lista && lista.data) || []).find((s) => s.event === 'chat.message.sent' && Number(s.broadcaster_user_id) === uid);
    if (ja) { c.sub = ja.id; return; }
    const j = await kickApi('POST', '/public/v1/events/subscriptions', { json: { events: [{ name: 'chat.message.sent', version: 1 }], method: 'webhook', broadcaster_user_id: uid } });
    const d = ((j && j.data) || [])[0] || {};
    if (d.error || !d.subscription_id) throw new Error('inscrição: ' + (d.error || 'sem id'));
    c.sub = d.subscription_id;
  })().finally(() => { c.pedindo = null; });
  return c.pedindo;
}
// ninguém ouvindo o canal por 3 h: cancela a inscrição (volta sozinha quando o streamer abrir o jogo de novo)
const OCIOSO = 3 * 3600_000;
async function faxina() {
  if (!ligado()) return;
  const agora = Date.now();
  try {
    const lista = await kickApi('GET', '/public/v1/events/subscriptions');
    const velhas = ((lista && lista.data) || []).filter((s) => {
      const c = canais.get(Number(s.broadcaster_user_id));
      return c ? !c.ouvintes.size && agora - c.visto > OCIOSO : agora - inicio > OCIOSO; // sem registro: o servidor reiniciou há mais de 3 h e ninguém voltou
    });
    for (let i = 0; i < velhas.length; i += 20) {
      const ids = velhas.slice(i, i + 20);
      await kickApi('DELETE', '/public/v1/events/subscriptions?' + ids.map((s) => 'id=' + encodeURIComponent(s.id)).join('&'));
      for (const s of ids) { const c = canais.get(Number(s.broadcaster_user_id)); if (c && !c.ouvintes.size) canais.delete(Number(s.broadcaster_user_id)); }
    }
  } catch (e) { console.warn('[kick] faxina:', e.message); }
}
const inicio = Date.now();
setInterval(faxina, 30 * 60_000).unref();

// ---------- assinatura do webhook ----------
let chave = null; // { pem, em }
async function chavePublica(nova) {
  if (chave && !nova && Date.now() - chave.em < 24 * 3600_000) return chave.pem;
  const r = await fetch(API + '/public/v1/public-key', { signal: AbortSignal.timeout(10000) });
  const t = await r.text();
  let pem = t;
  try { const j = JSON.parse(t); pem = (j.data && (j.data.public_key || j.data)) || j.public_key || t; } catch { /* veio o PEM puro */ }
  if (typeof pem !== 'string' || !pem.includes('PUBLIC KEY')) throw new Error('chave pública inesperada');
  chave = { pem, em: Date.now() };
  return pem;
}
async function assinaturaOk(req, corpo) {
  const id = req.get('kick-event-message-id') || '', ts = req.get('kick-event-message-timestamp') || '', sig = req.get('kick-event-signature') || '';
  if (!id || !ts || !sig) return false;
  const msg = id + '.' + ts + '.' + corpo;
  const confere = (pem) => { try { return crypto.createVerify('RSA-SHA256').update(msg).verify(pem, sig, 'base64'); } catch { return false; } };
  if (confere(await chavePublica())) return true;
  return confere(await chavePublica(true)); // a Kick pode ter trocado a chave
}

module.exports = function kickOficial(app, express) {
  const estados = new Map(); // state -> { verif, volta, ate }
  const vistos = new Set(); // ids de mensagem já repassados (a Kick pode mandar a mesma duas vezes)

  app.get('/api/kick/oficial', (req, res) => res.json({ on: ligado() }));

  app.get('/api/kick/login', (req, res) => {
    if (!ligado()) return res.status(503).send('Login com a Kick ainda não está configurado.');
    let volta = String(req.query.volta || '/');
    if (!/^\/[A-Za-z0-9/_-]*$/.test(volta)) volta = '/';
    const state = crypto.randomBytes(16).toString('base64url'), verif = crypto.randomBytes(32).toString('base64url');
    const agora = Date.now();
    for (const [k, v] of estados) if (v.ate < agora) estados.delete(k);
    if (estados.size > 5000) return res.status(503).send('Muita gente entrando agora. Tente de novo em um minuto.');
    estados.set(state, { verif, volta, ate: agora + 10 * 60_000 });
    const c = cfg();
    const q = new URLSearchParams({ response_type: 'code', client_id: c.id, redirect_uri: c.site + '/api/kick/callback', scope: 'user:read channel:read events:subscribe', state, code_challenge: crypto.createHash('sha256').update(verif).digest('base64url'), code_challenge_method: 'S256' });
    res.redirect(ID + '/oauth/authorize?' + q);
  });

  app.get('/api/kick/callback', async (req, res) => {
    const st = estados.get(String(req.query.state || ''));
    estados.delete(String(req.query.state || ''));
    const volta = (st && st.volta) || '/';
    const erro = (motivo) => res.redirect(volta + '#kick-erro=' + encodeURIComponent(motivo));
    if (!st || st.ate < Date.now()) return erro('O login demorou demais. Tente de novo.');
    if (!req.query.code) return erro(req.query.error === 'access_denied' ? 'Você cancelou o login na Kick.' : 'A Kick não autorizou o login.');
    try {
      const c = cfg();
      const r = await fetch(ID + '/oauth/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'authorization_code', code: String(req.query.code), client_id: c.id, client_secret: c.segredo, redirect_uri: c.site + '/api/kick/callback', code_verifier: st.verif }), signal: AbortSignal.timeout(10000) });
      if (!r.ok) throw new Error('token: ' + r.status);
      const tok = (await r.json()).access_token;
      const ch = (((await kickApi('GET', '/public/v1/channels', { tok })) || {}).data || [])[0];
      if (!ch || !ch.broadcaster_user_id) throw new Error('sem canal');
      // o site não precisa mais do token da pessoa: joga fora (a Kick deixa revogar)
      fetch(ID + '/oauth/revoke', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Authorization: 'Basic ' + Buffer.from(c.id + ':' + c.segredo).toString('base64') }, body: new URLSearchParams({ token: tok, token_type_hint: 'access_token' }) }).catch(() => {});
      const uid = Number(ch.broadcaster_user_id), slug = String(ch.slug || '');
      garantirInscricao(uid).catch((e) => console.warn('[kick] inscrição:', e.message));
      res.redirect(volta + '#kick=' + encodeURIComponent(novoPasse(uid, slug)) + '&canal=' + encodeURIComponent(slug));
    } catch (e) {
      console.warn('[kick] login:', e.message);
      erro('Não deu para entrar com a Kick. Tente de novo ou conecte pelo nome do canal.');
    }
  });

  // a Kick manda o corpo assinado: precisa do texto exato (por isso o express.raw, antes do express.json do site)
  app.post('/api/kick/webhook', express.raw({ type: '*/*', limit: '64kb' }), async (req, res) => {
    const corpo = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : '';
    try { if (!(await assinaturaOk(req, corpo))) return res.status(401).end(); } catch (e) { console.warn('[kick] assinatura:', e.message); return res.status(500).end(); }
    res.status(200).end();
    if (req.get('kick-event-type') !== 'chat.message.sent') return;
    const mid = req.get('kick-event-message-id');
    if (vistos.has(mid)) return;
    vistos.add(mid);
    if (vistos.size > 20000) { const it = vistos.values(); for (let i = 0; i < 10000; i++) vistos.delete(it.next().value); }
    let d; try { d = JSON.parse(corpo); } catch { return; }
    const uid = Number(d.broadcaster && d.broadcaster.user_id);
    const c = canais.get(uid);
    if (!c || !c.ouvintes.size) return;
    const s = d.sender || {};
    const linha = 'data: ' + JSON.stringify({ user: String(s.user_id || s.username || ''), name: String(s.username || 'alguém'), slug: String(s.channel_slug || ''), text: String(d.content || '').slice(0, 500) }) + '\n\n';
    for (const r of c.ouvintes) r.write(linha);
  });

  app.get('/api/kick/oficial/chat', async (req, res) => {
    const p = lerPasse(req.query.t);
    if (!p || !ligado()) return res.status(401).json({ error: 'passe-invalido' });
    res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    res.flushHeaders();
    res.write('retry: 3000\n\n');
    const c = canal(p.u);
    c.ouvintes.add(res);
    c.visto = Date.now();
    const oi = setInterval(() => { res.write(': oi\n\n'); c.visto = Date.now(); }, 20000);
    req.on('close', () => { clearInterval(oi); c.ouvintes.delete(res); c.visto = Date.now(); });
    try { await garantirInscricao(p.u); res.write('event: pronto\ndata: {}\n\n'); }
    catch (e) { console.warn('[kick] inscrição:', e.message); res.write('event: falhou\ndata: {}\n\n'); }
  });
};
