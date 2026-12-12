/*
 * Impostor: todo mundo da sala recebe a mesma palavra, menos o(s) impostor(es), que recebem só uma dica
 * que serve para a palavra certa e para várias outras. Na sua vez, cada um escreve uma palavra sobre a
 * dele; no fim, todos votam em quem acham que são os impostores.
 *
 * O chat não joga pelo chat da live: cada um entra pelo link ou pelo código da sala, no celular.
 * O servidor manda em tudo (quem é impostor, de quem é a vez, os votos, o placar), em memória: se
 * reiniciar (um deploy), a sala some e o host cria outra.
 *
 *   POST /api/impostor/sala                        -> { sala, dono }
 *   GET  /api/impostor/categorias                  -> [{ id, nome, emoji, n }]
 *   POST /api/impostor/:sala/entrar                { nome, id?, chave? } (X-Dono: o host entra como jogador) -> { id, chave }
 *   POST /api/impostor/:sala/sair                  X-Jogador "id:chave"
 *   POST /api/impostor/:sala/config                X-Dono; texto JSON { impostores, cats, voltas, tempo, tempoVoto, dica, chute, proprias }
 *   POST /api/impostor/:sala/remover               X-Dono; { id }
 *   POST /api/impostor/:sala/robos                 X-Dono; { n } ou { tirar }   robôs de teste (a página só mostra com ?teste=1)
 *   POST /api/impostor/:sala/comecar               X-Dono   (também serve para a próxima rodada)
 *   POST /api/impostor/:sala/pular                 X-Dono   pula a vez de quem está escrevendo
 *   POST /api/impostor/:sala/votacao               X-Dono   vai direto para a votação
 *   POST /api/impostor/:sala/encerrar              X-Dono   encerra a votação (ou o chute) agora
 *   POST /api/impostor/:sala/lobby                 X-Dono; { zerar? }   volta para a sala de espera
 *   GET  /api/impostor/:sala/carta                 X-Jogador   a carta de quem pede (nunca a dos outros)
 *   POST /api/impostor/:sala/dica                  X-Jogador; { txt }   só na sua vez
 *   POST /api/impostor/:sala/voto                  X-Jogador; { ids }   exatamente tantos quantos impostores
 *   POST /api/impostor/:sala/chute                 X-Jogador; { txt }   o impostor pego tenta a palavra
 *   GET  /api/impostor/:sala/ao-vivo?j=&k=         eventos (SSE): a sala, sem nenhum segredo até o resultado
 */
const crypto = require('crypto');
const PALAVRAS = require('./impostor-palavras');

const MAX_SALAS = 300;
const MAX_JOGADORES = 20; // por sala, contando o host e os robôs; todo mundo que está on joga
const MAX_CLIENTES = 120;
const SALA_RE = /^[A-Z0-9]{6}$/;
const OCIOSA = 12 * 3600_000;
const SEM_SINAL = 5000;   // a vez de quem caiu passa depois de 5 s sem conexão
const VOLTOU = 8000;      // quem recarrega a página continua "on" por 8 s
const TEMPO_CHUTE = 30_000;
const CORES = ['#ffd23f', '#53fc18', '#ff5d8f', '#4cc9f0', '#ff9f1c', '#b388ff', '#2ee6a8', '#ff6b6b', '#f4f1de', '#7aa2ff', '#e9ff70', '#ff8fd8'];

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
const num = (v, min, max, padrao) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : padrao; };
const texto = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f​-‏‪-‮⁦-⁩]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const sorteio = n => crypto.randomInt(n);
const embaralhar = a => { for (let i = a.length - 1; i > 0; i--) { const j = sorteio(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
function lev(a, b) {
  if (a === b) return 0;
  let ant = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(ant[j] + 1, cur[j - 1] + 1, ant[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    ant = cur;
  }
  return ant[b.length];
}
// o chute vale com um erro de digitação (dois nas palavras grandes), sem acento e sem artigo na frente
function acertou(chute, palavra) {
  const tira = s => norm(s).replace(/^(o|a|os|as|um|uma) /, '');
  const c = tira(chute), p = tira(palavra);
  if (!c) return false;
  if (c === p || c.replace(/ /g, '') === p.replace(/ /g, '')) return true;
  const tol = p.length >= 9 ? 2 : p.length >= 5 ? 1 : 0;
  return lev(c, p) <= tol;
}
// a dica de quem sabe a palavra não pode ter a palavra (nem um pedaço grande dela, como "queijo" em "Pão de queijo")
function entrega(txt, palavra) {
  const t = ' ' + norm(txt) + ' ', p = norm(palavra);
  if (!p) return false;
  if (t.replace(/ /g, '').includes(p.replace(/ /g, ''))) return true;
  return p.split(' ').some(w => w.length >= 4 && t.includes(w));
}

const CATEGORIAS = Object.entries(PALAVRAS).map(([id, c]) => ({ id, nome: c.nome, emoji: c.emoji, n: c.itens.length }));

function novaSala() {
  const s = {
    codigo: novoCodigo(), dono: novoSegredo(), ativa: Date.now(), ver: 0,
    jogadores: new Map(), entrou: 0, clientes: new Set(), timer: null, expulsos: new Set(),
    config: { impostores: 1, cats: [], voltas: 2, tempo: 30, tempoVoto: 60, dica: true, chute: true, proprias: [] },
    fase: 'lobby', r: null, n: 0, usadas: new Set()
  };
  salas.set(s.codigo, s);
  return s;
}

const online = (p, agora = Date.now()) => p.robo || p.conexoes > 0 || agora - p.visto < VOLTOU;
const daVez = s => s.r && s.fase === 'dicas' ? s.r.ordem[s.r.vez % s.r.ordem.length] : null;

function publico(s) {
  const agora = Date.now(), r = s.r, fim = s.fase === 'resultado';
  const c = s.config;
  return JSON.stringify({
    agora, ver: s.ver, fase: s.fase, codigo: s.codigo,
    config: { impostores: c.impostores, cats: c.cats, voltas: c.voltas, tempo: c.tempo, tempoVoto: c.tempoVoto, dica: c.dica, chute: c.chute, nProprias: c.proprias.length },
    jogadores: [...s.jogadores.values()].map(p => ({
      id: p.id, nome: p.nome, cor: p.cor, pts: p.pts, on: online(p, agora), dono: p.dono, robo: !!p.robo,
      joga: !!(r && r.ordem.includes(p.id)), votou: !!(r && s.fase === 'votacao' && r.votos.has(p.id))
    })),
    r: r && {
      n: r.n, cat: r.catNome, emoji: r.emoji, ordem: r.ordem, vez: r.vez, total: r.ordem.length * r.voltas, voltas: r.voltas,
      fim: r.fim, dicas: r.dicas, nVotos: r.nVotos, votaram: r.votos.size,
      chutando: s.fase === 'chute' || fim ? r.chutadores : [],
      acusados: s.fase === 'chute' && r.apuracao ? r.apuracao.acusados : [],
      chutou: s.fase === 'chute' ? Object.keys(r.chutes) : [],
      // só no resultado: a palavra, a dica, quem era impostor, os votos e os pontos
      res: fim ? r.res : null
    }
  });
}

// a sala para todo mundo (no máximo 4 vezes por segundo)
function avisar(s) {
  s.ativa = Date.now();
  s.ver++;
  if (s.timer) return;
  s.timer = setTimeout(() => {
    s.timer = null;
    const msg = 'data: ' + publico(s) + '\n\n';
    for (const res of s.clientes) res.write(msg);
  }, 250);
}

function escolherPalavra(s) {
  const c = s.config;
  const fontes = [];
  const ids = c.cats.length ? c.cats : (c.proprias.length ? [] : Object.keys(PALAVRAS));
  for (const id of ids) if (PALAVRAS[id]) for (const [palavra, dica] of PALAVRAS[id].itens) fontes.push({ id, palavra, dica, nome: PALAVRAS[id].nome, emoji: PALAVRAS[id].emoji });
  for (const [palavra, dica] of c.proprias) fontes.push({ id: 'proprias', palavra, dica, nome: 'Palavras da sala', emoji: '✍️' });
  if (!fontes.length) for (const id of Object.keys(PALAVRAS)) for (const [palavra, dica] of PALAVRAS[id].itens) fontes.push({ id, palavra, dica, nome: PALAVRAS[id].nome, emoji: PALAVRAS[id].emoji });
  let livres = fontes.filter(f => !s.usadas.has(f.id + '|' + f.palavra));
  if (!livres.length) {
    for (const f of fontes) s.usadas.delete(f.id + '|' + f.palavra);
    livres = fontes;
  }
  const f = livres[sorteio(livres.length)];
  s.usadas.add(f.id + '|' + f.palavra);
  return f;
}

function comecar(s) {
  const c = s.config, agora = Date.now();
  // todo mundo que está on joga (a sala tem no máximo 20)
  let todos = [...s.jogadores.values()].filter(p => online(p, agora));
  const minimo = c.impostores * 2 + 1;
  if (todos.length < minimo) return { error: 'poucos-jogadores', minimo, tem: todos.length };
  const quem = todos;
  const ids = quem.map(p => p.id);
  const impostores = embaralhar(ids.slice()).slice(0, c.impostores);
  const ordem = embaralhar(ids.slice());
  // quem começa nunca é impostor (o impostor ouve pelo menos uma dica antes de falar)
  if (impostores.includes(ordem[0])) {
    const i = ordem.findIndex(id => !impostores.includes(id));
    [ordem[0], ordem[i]] = [ordem[i], ordem[0]];
  }
  const f = escolherPalavra(s);
  s.n++;
  s.r = {
    n: s.n, cat: f.id, catNome: f.nome, emoji: f.emoji, palavra: f.palavra, dica: f.dica,
    impostores, ordem, voltas: c.voltas, vez: 0, comecouVez: agora, fim: agora + c.tempo * 1000 + 4000, // 4 s a mais na primeira vez, para todo mundo olhar a carta
    dicas: [], votos: new Map(), nVotos: c.impostores, chutadores: [], chutes: {}, res: null
  };
  s.fase = 'dicas';
  return { ok: true };
}

function proximaVez(s) {
  const r = s.r;
  r.vez++;
  if (r.vez >= r.ordem.length * r.voltas) return irVotacao(s);
  r.comecouVez = Date.now();
  r.fim = r.comecouVez + s.config.tempo * 1000;
  avisar(s);
}

function irVotacao(s) {
  const r = s.r;
  s.fase = 'votacao';
  r.fim = Date.now() + s.config.tempoVoto * 1000;
  avisar(s);
}

// os mais votados, até o número de impostores; quem empata na linha de corte fica de fora se não couber todo mundo
function acusados(r) {
  const conta = new Map(r.ordem.map(id => [id, 0]));
  for (const ids of r.votos.values()) for (const id of ids) if (conta.has(id)) conta.set(id, conta.get(id) + 1);
  const lista = [...conta].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  const N = r.impostores.length;
  if (lista.length <= N) return { conta, acusados: lista.map(([id]) => id) };
  const corte = lista[N - 1][1];
  const acima = lista.filter(([, v]) => v > corte).map(([id]) => id);
  const naLinha = lista.filter(([, v]) => v === corte).map(([id]) => id);
  return { conta, acusados: acima.length + naLinha.length <= N ? acima.concat(naLinha) : acima, empate: acima.length + naLinha.length > N ? naLinha : [] };
}

function encerrarVotacao(s) {
  const r = s.r;
  const a = acusados(r);
  r.apuracao = a;
  r.chutadores = s.config.chute ? a.acusados.filter(id => r.impostores.includes(id) && s.jogadores.has(id)) : [];
  if (r.chutadores.length) {
    s.fase = 'chute';
    r.fim = Date.now() + TEMPO_CHUTE;
    avisar(s);
  } else resultado(s);
}

function resultado(s) {
  const r = s.r, a = r.apuracao || acusados(r);
  const pontos = {};
  const soma = (id, n) => { pontos[id] = (pontos[id] || 0) + n; };
  for (const [id, ids] of r.votos) if (!r.impostores.includes(id)) for (const alvo of ids) if (r.impostores.includes(alvo)) soma(id, 1);
  const chutes = {};
  for (const id of r.impostores) {
    const pego = a.acusados.includes(id);
    const ch = r.chutes[id];
    if (ch) chutes[id] = ch;
    if (!pego) soma(id, 3);
    else if (ch && ch.certo) soma(id, 2);
  }
  for (const [id, n] of Object.entries(pontos)) { const p = s.jogadores.get(id); if (p) p.pts += n; }
  const pegos = r.impostores.filter(id => a.acusados.includes(id));
  const roubou = pegos.some(id => chutes[id] && chutes[id].certo);
  const quem = pegos.length === r.impostores.length && !roubou ? 'tripulacao' : pegos.length === 0 ? 'impostores' : roubou && pegos.length === r.impostores.length ? 'chute' : 'meio';
  r.res = {
    palavra: r.palavra, dica: s.config.dica ? r.dica : null, impostores: r.impostores,
    votos: Object.fromEntries(r.votos), conta: Object.fromEntries(a.conta), acusados: a.acusados, empate: a.empate || [],
    chutes, pontos, quem
  };
  s.fase = 'resultado';
  r.fim = 0;
  avisar(s);
}

// robôs de teste (o host coloca com ?teste=1): jogam sozinhos, para testar com uma pessoa só
function dicasDaCategoria(s, r) {
  if (r.cat === 'proprias') return s.config.proprias.map(([, d]) => d).filter(Boolean);
  return PALAVRAS[r.cat] ? PALAVRAS[r.cat].itens.map(([, d]) => d) : [];
}
function robos(s, agora) {
  const r = s.r;
  if (s.fase === 'dicas') {
    const p = s.jogadores.get(daVez(s));
    if (!p || !p.robo || agora - r.comecouVez < (r.vez === 0 ? 6000 : 2500)) return;
    // quem sabe a palavra escreve a dica dela; o robô impostor escreve a dica de outra palavra da categoria
    const outras = dicasDaCategoria(s, r).filter(d => d !== r.dica);
    const txt = r.impostores.includes(p.id) ? (outras[sorteio(outras.length || 1)] || 'hmm') : (r.dica || 'sei lá');
    r.dicas.push({ id: p.id, txt, volta: Math.floor(r.vez / r.ordem.length) });
    proximaVez(s);
  } else if (s.fase === 'votacao') {
    let mudou = false;
    for (const id of r.ordem) {
      const p = s.jogadores.get(id);
      if (!p || !p.robo || r.votos.has(id) || agora - (r.fim - s.config.tempoVoto * 1000) < 3000) continue;
      r.votos.set(id, embaralhar(r.ordem.filter(x => x !== id)).slice(0, r.nVotos));
      mudou = true;
    }
    if (mudou) {
      const faltam = r.ordem.filter(id => { const o = s.jogadores.get(id); return o && online(o, agora) && !r.votos.has(id); });
      if (!faltam.length) r.fim = Math.min(r.fim, agora + 3000);
      avisar(s);
    }
  } else if (s.fase === 'chute') {
    for (const id of r.chutadores) {
      const p = s.jogadores.get(id);
      if (!p || !p.robo || r.chutes[id] || r.fim - agora > TEMPO_CHUTE - 3000) continue;
      const palavras = r.cat === 'proprias' ? s.config.proprias.map(([w]) => w) : PALAVRAS[r.cat].itens.map(([w]) => w);
      const txt = palavras[sorteio(palavras.length)];
      r.chutes[id] = { txt, certo: acertou(txt, r.palavra) };
    }
    if (r.chutadores.every(id => r.chutes[id] || !s.jogadores.has(id))) resultado(s);
  }
}

// o relógio de todas as salas: vez que acabou, quem caiu, votação e chute no fim do tempo
setInterval(() => {
  const agora = Date.now();
  for (const s of salas.values()) {
    const r = s.r;
    if (!r || !['dicas', 'votacao', 'chute'].includes(s.fase)) continue;
    if (s.temRobo) robos(s, agora);
    if (!['dicas', 'votacao', 'chute'].includes(s.fase)) continue;
    if (s.fase === 'dicas') {
      const id = daVez(s), p = s.jogadores.get(id);
      const caiu = !p || (!online(p, agora) && agora - r.comecouVez > SEM_SINAL);
      if (caiu || agora >= r.fim) {
        r.dicas.push({ id, txt: '', volta: Math.floor(r.vez / r.ordem.length), pulou: caiu ? 'saiu' : 'tempo' });
        proximaVez(s);
      }
    } else if (s.fase === 'votacao') {
      if (agora >= r.fim) encerrarVotacao(s);
    } else if (s.fase === 'chute') {
      if (agora >= r.fim) resultado(s);
    }
  }
}, 500).unref();

function limpar() {
  const agora = Date.now();
  for (const [k, s] of salas) if (!s.clientes.size && agora - s.ativa > OCIOSA) salas.delete(k);
}
setInterval(limpar, 10 * 60_000).unref();

// palavras da própria sala: uma por linha, "palavra = dica" (a dica é opcional)
function lerProprias(v) {
  const linhas = Array.isArray(v) ? v : String(v || '').split('\n');
  const out = [], vistas = new Set();
  for (const l of linhas.slice(0, 200)) {
    const [p, ...resto] = String(Array.isArray(l) ? l.join('=') : l).split(/=|;|\|/);
    const palavra = texto(p, 30), dica = texto(resto.join(' '), 30);
    if (!palavra || vistas.has(norm(palavra))) continue;
    vistas.add(norm(palavra));
    out.push([palavra, dica]);
    if (out.length >= 100) break;
  }
  return out;
}

module.exports = function impostor(app, express) {
  const base = '/api/impostor';
  const sala = (req, res) => {
    const s = salas.get(String(req.params.sala || '').toUpperCase());
    if (!s) { res.status(404).json({ error: 'sala-nao-existe' }); return null; }
    return s;
  };
  const ehDono = (req, s) => igual(String(req.get('x-dono') || ''), s.dono);
  const doDono = (req, res) => {
    const s = sala(req, res);
    if (!s) return null;
    if (!ehDono(req, s)) { res.status(403).json({ error: 'so-o-host' }); return null; }
    return s;
  };
  const doJogador = (req, res) => {
    const s = sala(req, res);
    if (!s) return [];
    const [id, chave] = String(req.get('x-jogador') || '').split(':');
    const p = s.jogadores.get(id);
    if (!p || !igual(chave || '', p.chave)) { res.status(403).json({ error: 'entre-de-novo' }); return []; }
    p.visto = Date.now();
    return [s, p];
  };

  app.post(base + '/sala', (req, res) => {
    if (salas.size >= MAX_SALAS) limpar();
    if (salas.size >= MAX_SALAS) return res.status(503).json({ error: 'muitas-salas' });
    const s = novaSala();
    res.json({ sala: s.codigo, dono: s.dono });
  });

  app.get(base + '/categorias', (req, res) => res.json(CATEGORIAS));

  app.get(base + '/:sala', (req, res) => {
    const s = sala(req, res);
    if (s) res.json({ ok: true, fase: s.fase, jogadores: s.jogadores.size });
  });

  app.post(base + '/:sala/entrar', (req, res) => {
    const s = sala(req, res);
    if (!s) return;
    const b = req.body || {};
    const nome = texto(b.nome, 18);
    if (nome.length < 2 || !norm(nome)) return res.status(400).json({ error: 'nome-invalido' });
    let id = String(b.id || ''), chave = String(b.chave || '');
    let p = s.jogadores.get(id);
    if (p && !igual(chave, p.chave)) p = null;
    if (!p && s.expulsos.has(id)) return res.status(403).json({ error: 'expulso' });
    const n = norm(nome);
    for (const o of s.jogadores.values()) if (o !== p && norm(o.nome) === n) return res.status(409).json({ error: 'nome-em-uso' });
    const dono = ehDono(req, s);
    if (p) {
      p.nome = nome;
      p.visto = Date.now();
      if (dono) p.dono = true;
    } else {
      if (s.jogadores.size >= MAX_JOGADORES) return res.status(403).json({ error: 'sala-cheia' });
      if (dono) for (const o of s.jogadores.values()) if (o.dono) s.jogadores.delete(o.id); // o host só tem um jogador
      id = crypto.randomBytes(6).toString('hex');
      chave = novoSegredo();
      p = { id, chave, nome, cor: CORES[s.entrou++ % CORES.length], pts: 0, dono, visto: Date.now(), conexoes: 0 };
      s.jogadores.set(id, p);
    }
    avisar(s);
    res.json({ id: p.id, chave: p.chave });
  });

  app.post(base + '/:sala/sair', (req, res) => {
    const [s, p] = doJogador(req, res);
    if (!s) return;
    tirar(s, p.id);
    res.json({ ok: true });
  });

  function tirar(s, id) {
    s.jogadores.delete(id);
    const r = s.r;
    if (r && s.fase !== 'resultado' && s.fase !== 'lobby') {
      // quem sai no meio sai da ordem; se era a vez dele, passa
      const eraVez = daVez(s) === id;
      const i = r.ordem.indexOf(id);
      if (i >= 0 && r.ordem.length > 1 && s.fase === 'dicas') {
        const volta = Math.floor(r.vez / r.ordem.length), pos = r.vez % r.ordem.length;
        r.ordem.splice(i, 1);
        r.vez = volta * r.ordem.length + (i < pos ? pos - 1 : pos);
        if (eraVez) { r.comecouVez = Date.now(); r.fim = r.comecouVez + s.config.tempo * 1000; }
        if (r.vez >= r.ordem.length * r.voltas) { irVotacao(s); return; }
      }
      r.votos.delete(id);
    }
    avisar(s);
  }

  app.post(base + '/:sala/remover', (req, res) => {
    const s = doDono(req, res);
    if (!s) return;
    const id = String((req.body || {}).id || '');
    if (!s.jogadores.has(id)) return res.json({ ok: true });
    s.expulsos.add(id);
    tirar(s, id);
    res.json({ ok: true });
  });

  // robôs de teste: { n } coloca n robôs; { tirar: true } tira todos
  app.post(base + '/:sala/robos', (req, res) => {
    const s = doDono(req, res);
    if (!s) return;
    const b = req.body || {};
    if (b.tirar) {
      for (const p of [...s.jogadores.values()]) if (p.robo) tirar(s, p.id);
      s.temRobo = false;
      return res.json({ ok: true });
    }
    const n = num(b.n, 1, 8, 1);
    for (let i = 0; i < n && s.jogadores.size < MAX_JOGADORES; i++) {
      let k = 1;
      while ([...s.jogadores.values()].some(p => p.nome === 'Robô ' + k)) k++;
      const id = crypto.randomBytes(6).toString('hex');
      s.jogadores.set(id, { id, chave: novoSegredo(), nome: 'Robô ' + k, cor: CORES[s.entrou++ % CORES.length], pts: 0, dono: false, robo: true, visto: Date.now(), conexoes: 0 });
    }
    s.temRobo = true;
    avisar(s);
    res.json({ ok: true });
  });

  // (vai como texto: as palavras da sala passam do limite de 2 kb do JSON do resto do site)
  app.post(base + '/:sala/config', express.text({ limit: '12kb', type: '*/*' }), (req, res) => {
    const s = doDono(req, res);
    if (!s) return;
    let b = {};
    try { b = JSON.parse(String(req.body || '{}')) || {}; } catch { return res.status(400).json({ error: 'config-invalida' }); }
    const c = s.config;
    if (b.impostores !== undefined) c.impostores = num(b.impostores, 1, 3, 1);
    if (b.voltas !== undefined) c.voltas = num(b.voltas, 1, 3, 2);
    if (b.tempo !== undefined) c.tempo = num(b.tempo, 15, 90, 30);
    if (b.tempoVoto !== undefined) c.tempoVoto = num(b.tempoVoto, 20, 180, 60);
    if (b.dica !== undefined) c.dica = !!b.dica;
    if (b.chute !== undefined) c.chute = !!b.chute;
    if (Array.isArray(b.cats)) c.cats = [...new Set(b.cats.map(String).filter(id => PALAVRAS[id] || id === 'proprias'))].filter(id => id !== 'proprias');
    if (b.proprias !== undefined) c.proprias = lerProprias(b.proprias);
    avisar(s);
    res.json({ ok: true, config: c });
  });

  app.post(base + '/:sala/comecar', (req, res) => {
    const s = doDono(req, res);
    if (!s) return;
    if (['dicas', 'votacao', 'chute'].includes(s.fase)) return res.status(409).json({ error: 'rodada-em-andamento' });
    const r = comecar(s);
    if (r.error) return res.status(409).json(r);
    avisar(s);
    res.json({ ok: true });
  });

  app.post(base + '/:sala/pular', (req, res) => {
    const s = doDono(req, res);
    if (!s) return;
    if (s.fase !== 'dicas') return res.status(409).json({ error: 'fora-de-hora' });
    const r = s.r;
    r.dicas.push({ id: daVez(s), txt: '', volta: Math.floor(r.vez / r.ordem.length), pulou: 'host' });
    proximaVez(s);
    res.json({ ok: true });
  });

  app.post(base + '/:sala/votacao', (req, res) => {
    const s = doDono(req, res);
    if (!s) return;
    if (s.fase !== 'dicas') return res.status(409).json({ error: 'fora-de-hora' });
    irVotacao(s);
    res.json({ ok: true });
  });

  app.post(base + '/:sala/encerrar', (req, res) => {
    const s = doDono(req, res);
    if (!s) return;
    if (s.fase === 'votacao') encerrarVotacao(s);
    else if (s.fase === 'chute') resultado(s);
    else return res.status(409).json({ error: 'fora-de-hora' });
    res.json({ ok: true });
  });

  app.post(base + '/:sala/lobby', (req, res) => {
    const s = doDono(req, res);
    if (!s) return;
    if ((req.body || {}).zerar) for (const p of s.jogadores.values()) { p.pts = 0; }
    s.fase = 'lobby';
    s.r = null;
    avisar(s);
    res.json({ ok: true });
  });

  app.get(base + '/:sala/carta', (req, res) => {
    const [s, p] = doJogador(req, res);
    if (!s) return;
    res.set('Cache-Control', 'no-store');
    const r = s.r;
    if (!r || !r.ordem.includes(p.id)) return res.json({ n: r ? r.n : 0, papel: 'fora' });
    const cat = { cat: r.catNome, emoji: r.emoji };
    if (r.impostores.includes(p.id)) return res.json({ n: r.n, papel: 'impostor', ...cat, dica: s.config.dica ? (r.dica || null) : null, outros: r.impostores.length - 1 });
    res.json({ n: r.n, papel: 'tripulante', ...cat, palavra: r.palavra });
  });

  app.post(base + '/:sala/dica', (req, res) => {
    const [s, p] = doJogador(req, res);
    if (!s) return;
    if (daVez(s) !== p.id) return res.status(409).json({ error: 'nao-e-sua-vez' });
    const r = s.r;
    const txt = texto((req.body || {}).txt, 40);
    if (!txt) return res.status(400).json({ error: 'vazia' });
    // quem sabe a palavra não pode escrever a palavra (o impostor pode: barrar o dele entregaria a resposta)
    if (!r.impostores.includes(p.id) && entrega(txt, r.palavra)) return res.status(400).json({ error: 'tem-a-palavra' });
    r.dicas.push({ id: p.id, txt, volta: Math.floor(r.vez / r.ordem.length) });
    proximaVez(s);
    res.json({ ok: true });
  });

  app.post(base + '/:sala/voto', (req, res) => {
    const [s, p] = doJogador(req, res);
    if (!s) return;
    const r = s.r;
    if (s.fase !== 'votacao' || !r.ordem.includes(p.id)) return res.status(409).json({ error: 'fora-de-hora' });
    const ids = Array.isArray((req.body || {}).ids) ? [...new Set(req.body.ids.map(String))] : [];
    if (ids.length !== r.nVotos || ids.some(id => id === p.id || !r.ordem.includes(id))) return res.status(400).json({ error: 'voto-invalido', precisa: r.nVotos });
    r.votos.set(p.id, ids);
    // todo mundo que está on votou: mais 3 s para quem quiser trocar, e acaba
    const agora = Date.now();
    const faltam = r.ordem.filter(id => { const o = s.jogadores.get(id); return o && online(o, agora) && !r.votos.has(id); });
    if (!faltam.length) r.fim = Math.min(r.fim, agora + 3000);
    avisar(s);
    res.json({ ok: true });
  });

  app.post(base + '/:sala/chute', (req, res) => {
    const [s, p] = doJogador(req, res);
    if (!s) return;
    const r = s.r;
    if (s.fase !== 'chute' || !r.chutadores.includes(p.id) || r.chutes[p.id]) return res.status(409).json({ error: 'fora-de-hora' });
    const txt = texto((req.body || {}).txt, 40);
    if (!txt) return res.status(400).json({ error: 'vazia' });
    r.chutes[p.id] = { txt, certo: acertou(txt, r.palavra) };
    if (r.chutadores.every(id => r.chutes[id] || !s.jogadores.has(id))) resultado(s);
    else avisar(s);
    res.json({ ok: true });
  });

  app.get(base + '/:sala/ao-vivo', (req, res) => {
    const s = sala(req, res);
    if (!s) return;
    if (s.clientes.size >= MAX_CLIENTES) return res.status(503).json({ error: 'cheia' });
    const p = s.jogadores.get(String(req.query.j || ''));
    const meu = p && igual(String(req.query.k || ''), p.chave) ? p : null;
    res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    res.flushHeaders();
    if (meu) { meu.conexoes++; meu.visto = Date.now(); avisar(s); }
    res.write('retry: 2000\n\ndata: ' + publico(s) + '\n\n');
    s.clientes.add(res);
    const oi = setInterval(() => res.write(': oi\n\n'), 20_000);
    req.on('close', () => {
      clearInterval(oi);
      s.clientes.delete(res);
      s.ativa = Date.now();
      if (meu) {
        meu.conexoes = Math.max(0, meu.conexoes - 1);
        meu.visto = Date.now();
        // avisa quando passar o tempo de "voltou" (se não voltou, aparece off)
        setTimeout(() => { if (salas.has(s.codigo)) avisar(s); }, VOLTOU + 300).unref();
      }
    });
  });
};
