/*
 * Copa do Chat multi-chat: vários streamers numa sala, os chats de todos viram jogadores da mesma Copa.
 *
 * Quem cria a sala (o dono) comanda: abre e fecha a inscrição, sorteia os times e roda os jogos.
 * O campeonato inteiro (times, tabela, o jogo da vez com o lance a lance) é simulado no navegador do
 * dono e mandado para cá; os outros só mostram. O servidor guarda só a sala ao vivo, em memória: se
 * reiniciar (um deploy), a página do dono recria a sala e manda tudo de novo.
 *
 * Inscrição: cada streamer lê o chat da própria live no navegador e manda quem falou. Quem está em
 * dois chats entra uma vez só (a conta da Kick é a mesma), pelo primeiro chat em que falou.
 *
 *   POST /api/copa-chat/sala                 { sala?, dono?, convite? } -> { sala, dono, convite }   cria (ou recria)
 *   POST /api/copa-chat/:sala/entrar         X-Convite (ou X-Dono); { canal, sid?, chave? } -> { sid, chave }
 *   POST /api/copa-chat/:sala/remover        X-Dono; { sid }
 *   POST /api/copa-chat/:sala/inscricao      X-Dono; { aberta, fim?, limpar? }   abre ou fecha a inscrição
 *   POST /api/copa-chat/:sala/inscrever      X-Streamer "sid:chave"; texto JSON { lista: [{ user, name, slug }] }  (vazia = só "estou aqui")
 *   POST /api/copa-chat/:sala/copa           X-Dono; texto JSON   o campeonato inteiro (o que aparece na tela)
 *   POST /api/copa-chat/:sala/relogio        X-Dono; { id, t, vel, pausa }   onde a animação do jogo está
 *   GET  /api/copa-chat/:sala/ao-vivo        eventos (SSE): a sala (data) e o campeonato (event: copa)
 */
const crypto = require('crypto');

const MAX_SALAS = 200;
const MAX_STREAMERS = 12;
const MAX_INSCRITOS = 160;
const SALA_RE = /^[A-Z0-9]{6}$/;
const SEGREDO_RE = /^[A-Za-z0-9_-]{20,64}$/;
const CANAL_RE = /^[A-Za-z0-9_.-]{1,40}$/;
const SLUG_RE = /^[A-Za-z0-9_.-]{0,40}$/;
const OCIOSA = 24 * 3600_000;
const ONLINE = 25_000;
const TOLERANCIA = 3000; // inscrição que chega até 3 s depois de fechar ainda vale (o chat chega atrasado; o dono lê a lista depois de 3,5 s)

const salas = new Map();
const novoSegredo = () => crypto.randomBytes(18).toString('base64url');
const novoCodigo = () => {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (;;) {
    let s = '';
    for (const b of crypto.randomBytes(6)) s += A[b % A.length];
    if (!salas.has(s)) return s;
  }
};
const igual = (a, b) => typeof a === 'string' && typeof b === 'string' && a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
const num = (v, min, max) => { const n = Number(v); return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : min; };
const texto = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, '').trim().slice(0, max);

function novaSala(codigo, dono, convite) {
  const s = {
    codigo, dono, convite, ativa: Date.now(), ver: 0,
    streamers: new Map(), clientes: new Set(), timer: null, timerCopa: null,
    insc: { aberta: false, fim: 0, fechouEm: 0 }, inscritos: new Map(),
    copa: '', copaVer: 0, relogio: null
  };
  salas.set(codigo, s);
  return s;
}

function snapshot(s) {
  const agora = Date.now();
  const porCanal = {};
  for (const p of s.inscritos.values()) porCanal[p.canal] = (porCanal[p.canal] || 0) + 1;
  return JSON.stringify({
    agora, ver: s.ver, copaVer: s.copaVer,
    insc: s.insc,
    inscritos: [...s.inscritos.values()],
    streamers: [...s.streamers].map(([sid, st]) => ({ sid, canal: st.canal, dono: !!st.dono, on: agora - st.visto < ONLINE, n: porCanal[st.canal.toLowerCase()] || 0 })),
    relogio: s.relogio
  });
}

// a sala para todo mundo (no máximo 4 vezes por segundo)
function avisar(s) {
  s.ativa = Date.now();
  s.ver++;
  if (s.timer) return;
  s.timer = setTimeout(() => {
    s.timer = null;
    const msg = 'data: ' + snapshot(s) + '\n\n';
    for (const res of s.clientes) res.write(msg);
  }, 250);
}
// o campeonato só vai quando muda (é o pedaço grande)
function avisarCopa(s) {
  s.ativa = Date.now();
  if (s.timerCopa) return;
  s.timerCopa = setTimeout(() => {
    s.timerCopa = null;
    const msg = 'event: copa\ndata: ' + s.copa + '\n\n';
    for (const res of s.clientes) res.write(msg);
  }, 60);
}

function limpar() {
  const agora = Date.now();
  for (const [k, s] of salas) if (!s.clientes.size && agora - s.ativa > OCIOSA) salas.delete(k);
}
setInterval(limpar, 10 * 60_000).unref();

module.exports = function copaChat(app, express) {
  const base = '/api/copa-chat';
  const sala = (req, res) => {
    const s = salas.get(String(req.params.sala || '').toUpperCase());
    if (!s) { res.status(404).json({ error: 'sala-nao-existe' }); return null; }
    return s;
  };
  const doDono = (req, res) => {
    const s = sala(req, res);
    if (!s) return null;
    if (!igual(String(req.get('x-dono') || ''), s.dono)) { res.status(403).json({ error: 'so-o-dono' }); return null; }
    return s;
  };
  const doStreamer = (req, res) => {
    const s = sala(req, res);
    if (!s) return [];
    const [sid, chave] = String(req.get('x-streamer') || '').split(':');
    const st = s.streamers.get(sid);
    if (!st || !igual(chave || '', st.chave)) { res.status(403).json({ error: 'entre-de-novo' }); return []; }
    st.visto = Date.now();
    return [s, st];
  };

  app.post(base + '/sala', (req, res) => {
    const b = req.body || {};
    const cod = String(b.sala || '').toUpperCase(), dono = String(b.dono || ''), convite = String(b.convite || '');
    if (salas.size >= MAX_SALAS) limpar();
    if (cod && SALA_RE.test(cod) && SEGREDO_RE.test(dono) && SEGREDO_RE.test(convite)) {
      const s = salas.get(cod);
      if (s) return igual(dono, s.dono) ? res.json({ sala: cod, dono, convite: s.convite }) : res.status(409).json({ error: 'codigo-em-uso' });
      if (salas.size >= MAX_SALAS) return res.status(503).json({ error: 'muitas-salas' });
      novaSala(cod, dono, convite);
      return res.json({ sala: cod, dono, convite });
    }
    if (salas.size >= MAX_SALAS) return res.status(503).json({ error: 'muitas-salas' });
    const s = novaSala(novoCodigo(), novoSegredo(), novoSegredo());
    res.json({ sala: s.codigo, dono: s.dono, convite: s.convite });
  });

  app.post(base + '/:sala/entrar', (req, res) => {
    const s = sala(req, res);
    if (!s) return;
    const ehDono = igual(String(req.get('x-dono') || ''), s.dono);
    if (!ehDono && !igual(String(req.get('x-convite') || ''), s.convite)) return res.status(403).json({ error: 'sem-convite' });
    const b = req.body || {};
    const canal = String(b.canal || '').trim();
    if (!CANAL_RE.test(canal)) return res.status(400).json({ error: 'canal-invalido' });
    let sid = String(b.sid || ''), chave = String(b.chave || '');
    const velho = s.streamers.get(sid);
    if (velho && !igual(chave, velho.chave)) return res.status(403).json({ error: 'sid-em-uso' });
    if (!velho) {
      for (const [k, st] of s.streamers) if (st.dono === ehDono && st.canal.toLowerCase() === canal.toLowerCase()) s.streamers.delete(k);
      if (s.streamers.size >= MAX_STREAMERS) return res.status(403).json({ error: 'sala-cheia' });
      if (!/^[A-Za-z0-9_-]{8,32}$/.test(sid) || !SEGREDO_RE.test(chave)) { sid = crypto.randomBytes(8).toString('hex'); chave = novoSegredo(); }
      s.streamers.set(sid, { canal, chave, dono: ehDono, visto: Date.now() });
    } else {
      velho.canal = canal;
      velho.visto = Date.now();
    }
    avisar(s);
    res.json({ sid, chave });
  });

  app.post(base + '/:sala/remover', (req, res) => {
    const s = doDono(req, res);
    if (!s) return;
    s.streamers.delete(String((req.body || {}).sid || ''));
    avisar(s);
    res.json({ ok: true });
  });

  // o dono abre (limpando a lista, se for uma inscrição nova) ou fecha a inscrição
  app.post(base + '/:sala/inscricao', (req, res) => {
    const s = doDono(req, res);
    if (!s) return;
    const b = req.body || {};
    const aberta = !!b.aberta;
    if (b.limpar) s.inscritos = new Map();
    if (!aberta && s.insc.aberta) s.insc.fechouEm = Date.now();
    const dur = num(b.dur, 5, 600);
    s.insc = { aberta, dur, fim: aberta ? Date.now() + dur * 1000 : 0, fechouEm: aberta ? 0 : s.insc.fechouEm };
    avisar(s);
    res.json({ ok: true, inscritos: [...s.inscritos.values()] });
  });

  // quem falou no chat de um streamer (e, vazio, só "estou aqui")
  // (vai como texto: a lista passa do limite de 2 kb do JSON do resto do site)
  app.post(base + '/:sala/inscrever', express.text({ limit: '16kb', type: '*/*' }), (req, res) => {
    const [s, st] = doStreamer(req, res);
    if (!s) return;
    let corpo = {};
    try { corpo = JSON.parse(String(req.body || '{}')) || {}; } catch { return res.status(400).json({ error: 'lista-invalida' }); }
    const lista = Array.isArray(corpo.lista) ? corpo.lista.slice(0, 60) : [];
    const vale = s.insc.aberta || (s.insc.fechouEm && Date.now() - s.insc.fechouEm < TOLERANCIA);
    let novos = 0;
    if (vale) {
      for (const p of lista) {
        if (s.inscritos.size >= MAX_INSCRITOS) break;
        const user = texto(p && p.user, 48), name = texto(p && p.name, 40), slug = texto(p && p.slug, 40);
        if (!user || !name || !SLUG_RE.test(slug) || s.inscritos.has(user)) continue;
        s.inscritos.set(user, { user, name, slug, canal: st.canal.toLowerCase() });
        novos++;
      }
    }
    if (novos || lista.length === 0) avisar(s);
    res.json({ ok: true, aceitos: novos, total: s.inscritos.size });
  });

  // o campeonato inteiro, como o dono mostra
  app.post(base + '/:sala/copa', express.text({ limit: '700kb', type: '*/*' }), (req, res) => {
    const s = doDono(req, res);
    if (!s) return;
    const body = String(req.body || '');
    try { const j = JSON.parse(body); if (!j || typeof j !== 'object') throw new Error(); } catch { return res.status(400).json({ error: 'copa-invalida' }); }
    s.copa = body;
    s.copaVer++;
    avisarCopa(s);
    avisar(s);
    res.json({ ok: true, ver: s.copaVer });
  });

  // a animação do jogo: em que ponto está, em que velocidade e se está pausada
  app.post(base + '/:sala/relogio', (req, res) => {
    const s = doDono(req, res);
    if (!s) return;
    const b = req.body || {};
    s.relogio = { id: num(b.id, 0, 1e6), t: num(b.t, 0, 3600_000), vel: num(b.vel, 0, 8), pausa: !!b.pausa, em: Date.now() };
    avisar(s);
    res.json({ ok: true, agora: Date.now() });
  });

  app.get(base + '/:sala/ao-vivo', (req, res) => {
    const s = sala(req, res);
    if (!s) return;
    if (s.clientes.size >= 100) return res.status(503).json({ error: 'cheia' });
    res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    res.flushHeaders();
    res.write('retry: 2000\n\n' + (s.copa ? 'event: copa\ndata: ' + s.copa + '\n\n' : '') + 'data: ' + snapshot(s) + '\n\n');
    s.clientes.add(res);
    const oi = setInterval(() => res.write(': oi\n\n'), 20_000);
    req.on('close', () => { clearInterval(oi); s.clientes.delete(res); s.ativa = Date.now(); });
  });
};
