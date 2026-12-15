/*
 * Copa das Músicas: salas com vários streamers votando juntos no mata-mata.
 *
 * Quem cria a sala (o dono) comanda: escolhe a música que toca, abre e fecha a votação e confirma
 * quem passa. A chave e os resultados ficam guardados no navegador do dono; o servidor só guarda a
 * sala ao vivo, em memória. Se o servidor reiniciar (um deploy, por exemplo), a página do dono manda
 * tudo de novo sozinha e os outros reconectam.
 *
 * Cada streamer lê o chat da própria live no navegador (como nos outros jogos) e manda a contagem de
 * "1" e "2" para cá. O chat de todos somado vale 1 voto; cada streamer vale 1 voto.
 *
 * Votação (pub.votacao): o chat só vota na janela que o dono abre e fecha; os streamers votam (e trocam
 * o voto) a qualquer hora do confronto, até o dono revelar o resultado.
 *   antes -> aberta (janela do chat) -> fechada (chat fechado; streamers ainda votam) -> revelado -> próximo
 * Até revelar, o voto de cada streamer fica em segredo (só sai "votou"), nem no que este servidor manda.
 *
 *   POST /api/copa-musicas/sala                 { sala?, dono?, convite? } -> { sala, dono, convite }   cria (ou recria depois de reiniciar)
 *   POST /api/copa-musicas/:sala/chave          X-Dono; texto JSON { ordem, venc }   a chave inteira (sorteio e vencedores)
 *   POST /api/copa-musicas/:sala/estado         X-Dono; { jogo, a, b, votacao, tocando, ... }   o que está na tela
 *   POST /api/copa-musicas/:sala/entrar         X-Convite (ou X-Dono); { canal, sid?, chave? } -> { sid, chave }
 *   POST /api/copa-musicas/:sala/remover        X-Dono; { sid }   tira um streamer da sala
 *   POST /api/copa-musicas/:sala/voto           X-Streamer "sid:chave"; { jogo, c1, c2, meu }
 *   POST /api/copa-musicas/:sala/pessoa         X-Dono; { nome } -> { sid }   alguém sem live (na casa do dono) que também vota
 *   POST /api/copa-musicas/:sala/voto-pessoa    X-Dono; { sid, jogo, meu? }   o dono marca o voto dessa pessoa
 *   GET  /api/copa-musicas/:sala/ao-vivo        eventos (SSE) com a sala inteira a cada mudança
 *   POST /api/copa-musicas/:sala/som            X-Som (ou X-Dono), X-Som-Aba: 1 se vier da extensão; binário [2 bytes: tamanho][pacote Opus]...
 *   GET  /api/copa-musicas/:sala/som            X-Streamer "sid:chave"; o mesmo binário, sem parar (tamanho 0 = só mantém a conexão)
 *   POST /api/copa-musicas/:sala/som-fim        X-Som; a janela do som parou (o Spotify do dono volta na hora)
 *
 * Som do dono (opcional): a janela do som (copa-som.html, aberta pelo dono, de preferência em outro navegador,
 * para a faixa "compartilhando" do navegador não aparecer na live) segue o que a sala manda tocar, toca no
 * Spotify do dono e manda o som dela para cá; quem está na sala ouve por aqui, sem precisar do próprio Spotify.
 * A chave dela (X-Som) sai da chave do dono, mas não a revela. Passa pelo servidor (e não direto de navegador
 * para navegador) para ninguém ver o IP de ninguém. Nada é guardado: só repassa.
 */
const crypto = require('crypto');

const MAX_SALAS = 300;
const MAX_STREAMERS = 16;
const SALA_RE = /^[A-Z0-9]{6}$/;
const SEGREDO_RE = /^[A-Za-z0-9_-]{20,64}$/;
const CANAL_RE = /^[A-Za-z0-9_.-]{1,40}$/;
const NOME_RE = /^[\p{L}\p{N} _.'-]{1,24}$/u; // nome de quem vota sem live (o dono digita)
const OCIOSA = 24 * 3600_000; // sala sem ninguém por 24 h some
const ONLINE = 25_000; // streamer sem mandar nada por 25 s aparece como fora
const TOLERANCIA = 4000; // votos que chegam até 4 s depois de fechar ainda contam (o chat chega atrasado)
const SOM_FILA = 256 * 1024; // quem ouve com a internet lenta perde um pedaço do som (não acumula na memória)

const salas = new Map();
const novoSegredo = () => crypto.randomBytes(18).toString('base64url');
const novoCodigo = () => {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // sem 0/O e 1/I, para ditar na live
  for (;;) {
    let s = '';
    for (const b of crypto.randomBytes(6)) s += A[b % A.length];
    if (!salas.has(s)) return s;
  }
};
// a chave da janela do som: tirada da chave do dono (vale de novo quando o dono recria a sala depois de um deploy)
const chaveSom = (dono) => crypto.createHash('sha256').update(dono + ':som').digest('hex').slice(0, 32);
const igual = (a, b) => typeof a === 'string' && typeof b === 'string' && a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
const int = (v, min, max) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : min; };

function novaSala(codigo, dono, convite) {
  const s = { codigo, dono, convite, criada: Date.now(), ativa: Date.now(), pub: { jogo: -1, votacao: 'antes' }, chave: null, streamers: new Map(), clientes: new Set(), ouvintes: new Set(), timer: null, fechouEm: 0, ver: 0 };
  salas.set(codigo, s);
  return s;
}

// placar do confronto atual: o chat de todos somado vale 1 voto, cada streamer vale 1.
// Antes de revelar, o voto dos streamers (e o placar que depende dele) não sai daqui.
function placar(s) {
  const jogo = s.pub.jogo;
  const revelar = s.pub.votacao === 'revelado' || s.pub.votacao === 'fim';
  let c1 = 0, c2 = 0, s1 = 0, s2 = 0;
  const lista = [];
  const agora = Date.now();
  for (const [sid, st] of s.streamers) {
    const v = st.votos.jogo === jogo ? st.votos : { c1: 0, c2: 0, meu: 0 };
    c1 += v.c1; c2 += v.c2;
    if (v.meu === 1) s1++; else if (v.meu === 2) s2++;
    lista.push({ sid, canal: st.canal, dono: !!st.dono, pessoa: !!st.pessoa, on: !!st.pessoa || agora - st.visto < ONLINE, c1: v.c1, c2: v.c2, votou: !!v.meu, meu: revelar ? v.meu || 0 : 0 });
  }
  const chat = c1 > c2 ? 1 : c2 > c1 ? 2 : 0; // empate (ou ninguém votou): o chat não vota
  if (!revelar) return { streamers: lista, c1, c2, chat, v1: 0, v2: 0, vence: 0, revelado: false };
  const v1 = s1 + (chat === 1 ? 1 : 0), v2 = s2 + (chat === 2 ? 1 : 0);
  return { streamers: lista, c1, c2, chat, v1, v2, vence: v1 > v2 ? 1 : v2 > v1 ? 2 : 0, revelado: true };
}

function snapshot(s) {
  return JSON.stringify({ agora: Date.now(), ver: s.ver, pub: s.pub, chave: s.chave, placar: placar(s), ouvintes: s.ouvintes.size, somVivo: !!s.somVivo, somAba: !!(s.somVivo && s.somAba) });
}

// manda a sala para todo mundo (no máximo 4 vezes por segundo)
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

function limpar() {
  const agora = Date.now();
  for (const [k, s] of salas) if (!s.clientes.size && agora - s.ativa > OCIOSA) salas.delete(k);
}
setInterval(limpar, 10 * 60_000).unref();
// a janela do som parou de mandar (fechou, caiu a internet): avisa a sala, e cada um volta para o próprio Spotify
setInterval(() => {
  const agora = Date.now();
  for (const s of salas.values()) if (s.somVivo && agora - s.somEm > 5000) { s.somVivo = false; s.somAba = false; avisar(s); }
}, 2000).unref();

module.exports = function copaMusicas(app, express) {
  const base = '/api/copa-musicas';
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

  // cria a sala; com sala+dono de antes (o servidor reiniciou), recria com o mesmo código
  app.post(base + '/sala', (req, res) => {
    const b = req.body || {};
    const cod = String(b.sala || '').toUpperCase(), dono = String(b.dono || ''), convite = String(b.convite || '');
    if (cod && SALA_RE.test(cod) && SEGREDO_RE.test(dono) && SEGREDO_RE.test(convite)) {
      const s = salas.get(cod);
      if (s) return igual(dono, s.dono) ? res.json({ sala: cod, dono, convite: s.convite }) : res.status(409).json({ error: 'codigo-em-uso' });
      if (salas.size >= MAX_SALAS) limpar();
      if (salas.size >= MAX_SALAS) return res.status(503).json({ error: 'muitas-salas' });
      novaSala(cod, dono, convite);
      return res.json({ sala: cod, dono, convite });
    }
    if (salas.size >= MAX_SALAS) limpar();
    if (salas.size >= MAX_SALAS) return res.status(503).json({ error: 'muitas-salas' });
    const s = novaSala(novoCodigo(), novoSegredo(), novoSegredo());
    res.json({ sala: s.codigo, dono: s.dono, convite: s.convite });
  });

  // a chave inteira: a edição, a ordem do sorteio (256 posições em 2026, 128 em 2016) e quem venceu cada jogo ("1", "2" ou "-")
  app.post(base + '/:sala/chave', express.text({ limit: '8kb', type: '*/*' }), (req, res) => {
    const s = doDono(req, res);
    if (!s) return;
    let c;
    try { c = JSON.parse(req.body); } catch { return res.status(400).json({ error: 'chave-invalida' }); }
    const ed = c && c.ed === '2016' ? '2016' : '2026', n = ed === '2016' ? 128 : 256;
    if (!c || !Array.isArray(c.ordem) || c.ordem.length !== n || typeof c.venc !== 'string' || c.venc.length !== n - 1 || !/^[12-]+$/.test(c.venc)) return res.status(400).json({ error: 'chave-invalida' });
    if (!c.ordem.every((x) => Number.isInteger(x) && x >= 0 && x < n) || new Set(c.ordem).size !== n) return res.status(400).json({ error: 'chave-invalida' });
    s.chave = { ed, ordem: c.ordem, venc: c.venc };
    avisar(s);
    res.json({ ok: true });
  });

  // o que está na tela: o confronto, se a votação está aberta, o que está tocando e onde
  app.post(base + '/:sala/estado', (req, res) => {
    const s = doDono(req, res);
    if (!s) return;
    const b = req.body || {};
    const votacao = ['antes', 'aberta', 'fechada', 'revelado', 'fim'].includes(b.votacao) ? b.votacao : 'antes';
    if (votacao === 'fechada' && s.pub.votacao === 'aberta') s.fechouEm = Date.now();
    const t = b.tocando && typeof b.tocando === 'object' ? b.tocando : null;
    // o dono recarregou a página no meio da votação do chat: o confronto volta para antes de abrir o chat,
    // e a contagem do chat dele começa de novo (senão "Revelar sem o chat" contaria o chat de antes)
    const jogoNovo = int(b.jogo, -1, 254);
    if (votacao === 'antes' && jogoNovo === s.pub.jogo && (s.pub.votacao === 'aberta' || s.pub.votacao === 'fechada'))
      for (const st of s.streamers.values()) if (st.votos.jogo === jogoNovo) { st.votos.c1 = 0; st.votos.c2 = 0; }
    s.pub = {
      jogo: int(b.jogo, -1, 254),
      a: int(b.a, 0, 255), b: int(b.b, 0, 255),
      votacao,
      // o vencedor que o dono confirmou (empate: o dono escolhe)
      escolha: [1, 2].includes(b.escolha) ? b.escolha : 0,
      clipes: !!b.clipes,
      somFim: int(b.somFim, 0, 1e9), // o dono mandou parar o som da sala (a janela do som para quando o número muda)
      // a votação do chat fecha sozinha: quanto falta (o dono manda a cada mudança; aqui vira a hora no relógio do servidor)
      fimChat: votacao === 'aberta' && Number(b.restaChat) > 0 ? Date.now() + int(b.restaChat, 0, 600_000) : 0,
      tocando: t && [1, 2].includes(t.lado) ? {
        lado: t.lado,
        src: t.src === 'yt' ? 'yt' : 'sp',
        yt: t.src === 'yt' && /^[A-Za-z0-9_-]{11}$/.test(String(t.yt || '')) ? String(t.yt) : '',
        id: /^[A-Za-z0-9]{22}$/.test(String(t.id || '')) ? String(t.id) : '', // a música no Spotify (para a janela do som)
        tocando: !!t.tocando,
        pos: int(t.pos, 0, 3600_000),
        em: Date.now() // a posição vale para este instante (no relógio do servidor)
      } : null
    };
    avisar(s);
    res.json({ ok: true, agora: Date.now() });
  });

  // um streamer entra (ou volta, com o mesmo sid e chave de antes)
  app.post(base + '/:sala/entrar', (req, res) => {
    const s = sala(req, res);
    if (!s) return;
    // só entra quem tem o convite (o link que o dono manda), para ninguém da live entrar como streamer
    const ehDono = igual(String(req.get('x-dono') || ''), s.dono);
    if (!ehDono && !igual(String(req.get('x-convite') || ''), s.convite)) return res.status(403).json({ error: 'sem-convite' });
    const b = req.body || {};
    const canal = String(b.canal || '').trim();
    if (!CANAL_RE.test(canal)) return res.status(400).json({ error: 'canal-invalido' });
    let sid = String(b.sid || ''), chave = String(b.chave || '');
    const velho = s.streamers.get(sid);
    if (velho && !igual(chave, velho.chave)) return res.status(403).json({ error: 'sid-em-uso' });
    if (!velho) {
      // o mesmo canal entrando de novo (outra aba, outro computador): fica com o lugar dele
      for (const [k, st] of s.streamers) if (!st.pessoa && st.dono === ehDono && st.canal.toLowerCase() === canal.toLowerCase()) s.streamers.delete(k);
      if (s.streamers.size >= MAX_STREAMERS) return res.status(403).json({ error: 'sala-cheia' });
      if (!/^[A-Za-z0-9_-]{8,32}$/.test(sid) || !SEGREDO_RE.test(chave)) { sid = crypto.randomBytes(8).toString('hex'); chave = novoSegredo(); }
      s.streamers.set(sid, { canal, chave, dono: ehDono, visto: Date.now(), votos: { jogo: -1, c1: 0, c2: 0, meu: 0 } });
    } else {
      velho.canal = canal;
      velho.visto = Date.now();
    }
    avisar(s);
    res.json({ sid, chave });
  });

  // o dono tira alguém da sala (o mesmo canal pode entrar de novo só com o convite)
  app.post(base + '/:sala/remover', (req, res) => {
    const s = doDono(req, res);
    if (!s) return;
    s.streamers.delete(String((req.body || {}).sid || ''));
    avisar(s);
    res.json({ ok: true });
  });

  // votos de um streamer: a contagem do chat dele (só na janela do chat) e o voto dele (até revelar).
  // Cada parte só vem quando muda; sem nenhuma, só responde o voto guardado (a página recarregou).
  app.post(base + '/:sala/voto', (req, res) => {
    const s = sala(req, res);
    if (!s) return;
    const [sid, chave] = String(req.get('x-streamer') || '').split(':');
    const st = s.streamers.get(sid);
    if (!st || !igual(chave || '', st.chave)) return res.status(403).json({ error: 'entre-de-novo' });
    st.visto = Date.now();
    const b = req.body || {};
    const jogo = int(b.jogo, -1, 254);
    if (jogo !== s.pub.jogo || jogo < 0) return res.json({ ok: true, meu: 0 });
    if (st.votos.jogo !== jogo) st.votos = { jogo, c1: 0, c2: 0, meu: 0 };
    const v = s.pub.votacao;
    const chatAberto = v === 'aberta' || (v === 'fechada' && Date.now() - s.fechouEm < TOLERANCIA);
    const meuAberto = v === 'antes' || v === 'aberta' || v === 'fechada';
    let mudou = false;
    if (chatAberto && b.c1 != null) { st.votos.c1 = int(b.c1, 0, 1e7); st.votos.c2 = int(b.c2, 0, 1e7); mudou = true; }
    if (meuAberto && [0, 1, 2].includes(b.meu)) { st.votos.meu = b.meu; mudou = true; }
    if (mudou) avisar(s);
    res.json({ ok: true, meu: st.votos.meu, meuAberto });
  });

  // alguém sem live que também vota (está jogando junto, na casa do dono): o dono põe na sala e marca o voto.
  // Vale 1 voto, igual a um streamer. O mesmo nome de novo devolve a mesma pessoa (o dono recria depois de um deploy).
  app.post(base + '/:sala/pessoa', (req, res) => {
    const s = doDono(req, res);
    if (!s) return;
    const nome = String((req.body || {}).nome || '').replace(/\s+/g, ' ').trim();
    if (!NOME_RE.test(nome)) return res.status(400).json({ error: 'nome-invalido' });
    for (const [sid, st] of s.streamers) if (st.pessoa && st.canal.toLowerCase() === nome.toLowerCase()) return res.json({ sid });
    if (s.streamers.size >= MAX_STREAMERS) return res.status(403).json({ error: 'sala-cheia' });
    const sid = crypto.randomBytes(8).toString('hex');
    s.streamers.set(sid, { canal: nome, chave: novoSegredo(), dono: false, pessoa: true, visto: Date.now(), votos: { jogo: -1, c1: 0, c2: 0, meu: 0 } });
    avisar(s);
    res.json({ sid });
  });
  // o voto dessa pessoa (as mesmas regras do voto de um streamer: até revelar). Sem "meu", só responde o guardado.
  app.post(base + '/:sala/voto-pessoa', (req, res) => {
    const s = doDono(req, res);
    if (!s) return;
    const b = req.body || {};
    const st = s.streamers.get(String(b.sid || ''));
    if (!st || !st.pessoa) return res.status(404).json({ error: 'pessoa-nao-esta' });
    const jogo = int(b.jogo, -1, 254);
    if (jogo !== s.pub.jogo || jogo < 0) return res.json({ ok: true, meu: 0 });
    if (st.votos.jogo !== jogo) st.votos = { jogo, c1: 0, c2: 0, meu: 0 };
    const meuAberto = ['antes', 'aberta', 'fechada'].includes(s.pub.votacao);
    if (meuAberto && [0, 1, 2].includes(b.meu)) { st.votos.meu = b.meu; avisar(s); }
    res.json({ ok: true, meu: st.votos.meu, meuAberto });
  });

  // o som da aba do dono, em pacotes Opus de 20 ms: confere o formato e repassa para quem está ouvindo
  app.post(base + '/:sala/som', express.raw({ type: 'application/octet-stream', limit: '96kb' }), (req, res) => {
    const s = sala(req, res);
    if (!s) return;
    if (!igual(String(req.get('x-som') || ''), chaveSom(s.dono)) && !igual(String(req.get('x-dono') || ''), s.dono)) return res.status(403).json({ error: 'so-o-dono' });
    const b = req.body;
    if (!Buffer.isBuffer(b) || !b.length) return res.status(400).json({ error: 'som-invalido' });
    for (let i = 0; i < b.length;) {
      const n = i + 2 <= b.length ? b.readUInt16BE(i) : 0;
      if (!n || n > 1500 || i + 2 + n > b.length) return res.status(400).json({ error: 'som-invalido' });
      i += 2 + n;
    }
    s.ativa = Date.now(); s.somEm = Date.now();
    // X-Som-Aba: o som sai da própria aba da Copa (extensão), e o Spotify do dono continua tocando nela
    const aba = req.get('x-som-aba') === '1';
    if (!s.somVivo || !!s.somAba !== aba) { s.somVivo = true; s.somAba = aba; avisar(s); }
    for (const o of s.ouvintes) if (o.writableLength < SOM_FILA) o.write(b);
    res.json({ ok: true, ouvintes: s.ouvintes.size, fim: (s.pub && s.pub.somFim) || 0 }); // fim: o dono mandou parar pela Copa
  });
  // a janela do som parou (ou foi fechada): o Spotify do dono volta na hora, sem esperar o som sumir
  app.post(base + '/:sala/som-fim', (req, res) => {
    const s = sala(req, res);
    if (!s) return;
    if (!igual(String(req.get('x-som') || ''), chaveSom(s.dono))) return res.status(403).json({ error: 'so-o-dono' });
    if (s.somVivo) { s.somVivo = false; s.somAba = false; avisar(s); }
    res.json({ ok: true });
  });
  // quem está na sala ouve o som do dono (só streamers da sala, com a chave de quem entrou)
  app.get(base + '/:sala/som', (req, res) => {
    const s = sala(req, res);
    if (!s) return;
    const [sid, chave] = String(req.get('x-streamer') || '').split(':');
    const st = s.streamers.get(sid);
    if (!st || st.pessoa || !igual(chave || '', st.chave)) return res.status(403).json({ error: 'entre-de-novo' });
    if (s.ouvintes.size >= MAX_STREAMERS * 2) return res.status(503).json({ error: 'cheia' });
    res.set({ 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store, no-transform', 'X-Accel-Buffering': 'no' });
    res.flushHeaders();
    s.ouvintes.add(res);
    avisar(s);
    const oi = setInterval(() => res.write(Buffer.alloc(2)), 15_000);
    req.on('close', () => { clearInterval(oi); s.ouvintes.delete(res); avisar(s); });
  });

  // a sala ao vivo: manda tudo de novo a cada mudança (e um "oi" a cada 20 s para a conexão não cair)
  app.get(base + '/:sala/ao-vivo', (req, res) => {
    const s = sala(req, res);
    if (!s) return;
    if (s.clientes.size >= 200) return res.status(503).json({ error: 'cheia' });
    res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    res.flushHeaders();
    res.write('retry: 2000\n\ndata: ' + snapshot(s) + '\n\n');
    s.clientes.add(res);
    const oi = setInterval(() => res.write(': oi\n\n'), 20_000);
    req.on('close', () => { clearInterval(oi); s.clientes.delete(res); s.ativa = Date.now(); });
  });
};
