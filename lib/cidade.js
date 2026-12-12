/*
 * Cidade Dorme: cada um recebe um papel secreto no celular (assassino, médico, detetive ou cidadão).
 * À noite, os assassinos escolhem quem morre, o médico protege alguém e o detetive investiga alguém.
 * De dia, todo mundo discute no chat da live e vota em quem sai da cidade. A cidade ganha quando
 * todos os assassinos saem; os assassinos ganham quando ficam em número igual ao resto.
 *
 * O servidor narra e manda em tudo, em memória (um deploy derruba as salas abertas).
 * O que é secreto (o papel, as escolhas da noite, o que o detetive descobriu)
 * vai só para o próprio jogador, pela conexão ao vivo dele (event: eu). O resto vai para todo mundo.
 *
 *   POST /api/cidade/sala                    -> { sala, dono }
 *   POST /api/cidade/:sala/entrar            { nome, id?, chave? } (X-Dono: o host entra como jogador) -> { id, chave }
 *   POST /api/cidade/:sala/sair              X-Jogador "id:chave"
 *   POST /api/cidade/:sala/config            X-Dono; { assassinos, medico, detetive, tempoNoite, tempoDia, tempoVoto, revelar }
 *   POST /api/cidade/:sala/remover           X-Dono; { id }
 *   POST /api/cidade/:sala/robos             X-Dono; { n } ou { tirar }   robôs de teste (a página só mostra com ?teste=1)
 *   POST /api/cidade/:sala/comecar           X-Dono
 *   POST /api/cidade/:sala/avancar           X-Dono   pula o tempo da parte atual
 *   POST /api/cidade/:sala/lobby             X-Dono; { zerar? }   volta para a sala de espera (cancela a partida)
 *   POST /api/cidade/:sala/noite             X-Jogador; { alvo }   a escolha da noite (assassino mata, médico protege, detetive investiga, cidadão desconfia)
 *   POST /api/cidade/:sala/voto              X-Jogador; { alvo }   id de alguém vivo, ou "pular"
 *   GET  /api/cidade/:sala/ao-vivo?j=&k=     eventos (SSE): a sala (data) e, para quem joga, o que é só dele (event: eu)
 */
const crypto = require('crypto');

const MAX_SALAS = 300;
const MAX_JOGADORES = 20; // por sala, contando o host e os robôs; todo mundo que está on joga
const MAX_CLIENTES = 120;
const OCIOSA = 12 * 3600_000;
const VOLTOU = 8000;
const T_PAPEIS = 12_000, T_ANUNCIO = 7000;
const CORES = ['#ffd23f', '#53fc18', '#ff5d8f', '#4cc9f0', '#ff9f1c', '#b388ff', '#2ee6a8', '#ff6b6b', '#f4f1de', '#7aa2ff', '#e9ff70', '#ff8fd8'];
const AGEM = ['assassino', 'medico', 'detetive'];
const ATIVAS = ['papeis', 'noite', 'amanhecer', 'dia', 'votacao', 'eliminado'];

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
const online = (p, agora = Date.now()) => p.robo || p.conexoes > 0 || agora - p.visto < VOLTOU;
const minimo = c => c.assassinos * 2 + 2;

function novaSala() {
  const s = {
    codigo: novoCodigo(), dono: novoSegredo(), ativa: Date.now(), ver: 0,
    jogadores: new Map(), entrou: 0, clientes: new Set(), timer: null, expulsos: new Set(), temRobo: false,
    config: { assassinos: 1, medico: true, detetive: true, tempoNoite: 30, tempoDia: 90, tempoVoto: 45, revelar: true },
    fase: 'lobby', j: null, n: 0
  };
  salas.set(s.codigo, s);
  return s;
}

// ---------- o que cada um vê ----------
function revelado(s, id) {
  const j = s.j;
  if (!j || !j.papeis.has(id)) return null;
  if (s.fase === 'fim') return j.papeis.get(id);
  return !j.vivos.has(id) && s.config.revelar ? j.papeis.get(id) : null;
}

function publico(s) {
  const agora = Date.now(), j = s.j, c = s.config;
  return JSON.stringify({
    agora, ver: s.ver, fase: s.fase, codigo: s.codigo,
    config: c, minimo: minimo(c),
    jogadores: [...s.jogadores.values()].map(p => ({
      id: p.id, nome: p.nome, cor: p.cor, pts: p.pts, on: online(p, agora), dono: p.dono, robo: !!p.robo,
      joga: !!(j && j.ordem.includes(p.id)), vivo: !j || !j.ordem.includes(p.id) || j.vivos.has(p.id),
      papel: revelado(s, p.id), votou: !!(j && s.fase === 'votacao' && j.votos.has(p.id))
    })),
    j: j && {
      n: j.n, dia: j.dia, fim: j.fim, ordem: j.ordem, eventos: j.eventos, anuncio: j.anuncio,
      votaram: j.votos.size, vivos: j.vivos.size,
      contagem: { assassinos: j.nAssassinos, medico: j.temMedico, detetive: j.temDetetive },
      vencedor: s.fase === 'fim' ? j.vencedor : null, pontos: s.fase === 'fim' ? j.pontos : null
    }
  });
}

function privado(s, p) {
  const j = s.j;
  if (!j || !j.papeis.has(p.id)) return JSON.stringify({ papel: null, n: j ? j.n : 0 });
  const papel = j.papeis.get(p.id), vivo = j.vivos.has(p.id);
  const eu = { n: j.n, papel, vivo, voto: j.votos.get(p.id) || null };
  if (papel === 'assassino') {
    eu.parceiros = j.ordem.filter(id => id !== p.id && j.papeis.get(id) === 'assassino');
    eu.alvo = j.noite.alvos.get(p.id) || null; // só a própria escolha: a dos parceiros não aparece
  }
  if (papel === 'medico') { eu.protegido = j.noite.protegido; eu.ultimoProtegido = j.ultimoProtegido; }
  if (papel === 'detetive') { eu.investigado = j.noite.investigado; eu.investigacoes = j.investigacoes; }
  if (papel === 'cidadao') eu.suspeita = j.noite.suspeitas.get(p.id) || null;
  return JSON.stringify(eu);
}

// a sala para todo mundo, e para cada jogador o que é só dele (no máximo 4 vezes por segundo)
function avisar(s) {
  s.ativa = Date.now();
  s.ver++;
  if (s.timer) return;
  s.timer = setTimeout(() => {
    s.timer = null;
    const msg = 'data: ' + publico(s) + '\n\n';
    for (const res of s.clientes) {
      res.write(msg);
      const p = res.jid && s.jogadores.get(res.jid);
      if (p) res.write('event: eu\ndata: ' + privado(s, p) + '\n\n');
    }
  }, 250);
}

// ---------- a partida ----------
function comecar(s) {
  const c = s.config, agora = Date.now();
  let todos = [...s.jogadores.values()].filter(p => online(p, agora));
  const min = minimo(c);
  if (todos.length < min) return { error: 'poucos-jogadores', minimo: min, tem: todos.length };
  const quem = todos; // todo mundo que está on joga (a sala tem no máximo 20)
  const ids = embaralhar(quem.map(p => p.id));
  const papeis = new Map();
  let i = 0;
  for (; i < c.assassinos; i++) papeis.set(ids[i], 'assassino');
  const temMedico = c.medico && ids.length - i >= 2, temDetetive = c.detetive && ids.length - i - (temMedico ? 1 : 0) >= 2;
  if (temMedico) papeis.set(ids[i++], 'medico');
  if (temDetetive) papeis.set(ids[i++], 'detetive');
  for (; i < ids.length; i++) papeis.set(ids[i], 'cidadao');
  s.n++;
  s.j = {
    n: s.n, dia: 1, ordem: quem.map(p => p.id), papeis, vivos: new Set(ids),
    nAssassinos: c.assassinos, temMedico, temDetetive,
    inicio: agora, fim: agora + T_PAPEIS,
    noite: { alvos: new Map(), protegido: null, investigado: null, suspeitas: new Map() }, ultimoProtegido: null,
    investigacoes: [], votos: new Map(), eventos: [], anuncio: { tipo: 'papeis' },
    vencedor: null, pontos: null
  };
  s.fase = 'papeis';
  return { ok: true };
}

function fase(s, nome, dur) {
  const j = s.j, agora = Date.now();
  s.fase = nome;
  j.inicio = agora;
  j.fim = dur ? agora + dur : 0;
  avisar(s);
}

function irNoite(s) {
  const j = s.j;
  j.noite = { alvos: new Map(), protegido: null, investigado: null, suspeitas: new Map() };
  j.anuncio = { tipo: 'noite', dia: j.dia };
  fase(s, 'noite', s.config.tempoNoite * 1000);
}

const vivosCom = (j, papel) => [...j.vivos].filter(id => j.papeis.get(id) === papel);

function amanhecer(s) {
  const j = s.j;
  // a vítima: a mais escolhida pelos assassinos vivos (empate: sorteio entre as empatadas)
  const conta = new Map();
  for (const [a, alvo] of j.noite.alvos) if (j.vivos.has(a) && j.vivos.has(alvo)) conta.set(alvo, (conta.get(alvo) || 0) + 1);
  let alvo = null;
  if (conta.size) {
    const max = Math.max(...conta.values());
    const top = [...conta].filter(([, v]) => v === max).map(([id]) => id);
    alvo = top[sorteio(top.length)];
  }
  const morto = alvo && alvo !== j.noite.protegido ? alvo : null;
  if (morto) j.vivos.delete(morto);
  j.ultimoProtegido = j.noite.protegido;
  // o palpite dos cidadãos (só sai o mais desconfiado, e só se não empatou)
  const susp = new Map();
  for (const [c, alvo] of j.noite.suspeitas) if (j.vivos.has(c) && j.vivos.has(alvo)) susp.set(alvo, (susp.get(alvo) || 0) + 1);
  let suspeito = null;
  if (susp.size) {
    const max = Math.max(...susp.values());
    const top = [...susp].filter(([, v]) => v === max);
    if (top.length === 1) suspeito = top[0][0];
  }
  const ev = { dia: j.dia, tipo: 'noite', morto, papel: morto && s.config.revelar ? j.papeis.get(morto) : null, suspeito };
  j.eventos.push(ev);
  j.anuncio = { ...ev, tipo: 'amanhecer' };
  fase(s, 'amanhecer', T_ANUNCIO);
}

function vencedor(j) {
  const a = vivosCom(j, 'assassino').length;
  if (a === 0) return 'cidade';
  if (a >= j.vivos.size - a) return 'assassinos';
  return null;
}

function terminar(s, quem) {
  const j = s.j;
  j.vencedor = quem;
  j.pontos = {};
  // quem é do time que ganhou: +1, e +1 se terminou vivo
  for (const id of j.ordem) {
    const time = j.papeis.get(id) === 'assassino' ? 'assassinos' : 'cidade';
    if (time !== quem) continue;
    const n = 1 + (j.vivos.has(id) ? 1 : 0);
    j.pontos[id] = n;
    const p = s.jogadores.get(id);
    if (p) p.pts += n;
  }
  j.anuncio = { tipo: 'fim', vencedor: quem };
  fase(s, 'fim', 0);
}

function apurar(s) {
  const j = s.j;
  const conta = new Map();
  let pular = 0;
  for (const [quem, alvo] of j.votos) {
    if (!j.vivos.has(quem)) continue;
    if (alvo === 'pular') pular++;
    else if (j.vivos.has(alvo)) conta.set(alvo, (conta.get(alvo) || 0) + 1);
  }
  let morto = null, empate = false;
  if (conta.size) {
    const max = Math.max(...conta.values());
    const top = [...conta].filter(([, v]) => v === max).map(([id]) => id);
    if (top.length === 1 && max > pular) morto = top[0];
    else empate = top.length > 1 || max === pular;
  }
  if (morto) j.vivos.delete(morto);
  const ev = { dia: j.dia, tipo: 'voto', morto, empate, papel: morto && s.config.revelar ? j.papeis.get(morto) : null, votos: Object.fromEntries(j.votos), pular };
  j.eventos.push(ev);
  j.votos = new Map();
  j.anuncio = { ...ev, tipo: 'eliminado' };
  fase(s, 'eliminado', T_ANUNCIO);
}

// o que vem depois de cada parte
function avancar(s) {
  const j = s.j;
  if (s.fase === 'papeis') irNoite(s);
  else if (s.fase === 'noite') amanhecer(s);
  else if (s.fase === 'amanhecer') {
    const v = vencedor(j);
    if (v) return terminar(s, v);
    j.anuncio = { tipo: 'dia', dia: j.dia };
    fase(s, 'dia', s.config.tempoDia * 1000);
  } else if (s.fase === 'dia') {
    j.votos = new Map();
    j.anuncio = { tipo: 'votacao', dia: j.dia };
    fase(s, 'votacao', s.config.tempoVoto * 1000);
  } else if (s.fase === 'votacao') apurar(s);
  else if (s.fase === 'eliminado') {
    const v = vencedor(j);
    if (v) return terminar(s, v);
    j.dia++;
    irNoite(s);
  }
}

// robôs de teste: escolhem e votam sozinhos, uns segundos depois de cada parte começar
function robos(s, agora) {
  const j = s.j;
  if (agora - j.inicio < 3000) return;
  let mudou = false;
  for (const id of j.vivos) {
    const p = s.jogadores.get(id);
    if (!p || !p.robo) continue;
    const papel = j.papeis.get(id);
    const outros = [...j.vivos].filter(x => x !== id);
    if (s.fase === 'noite') {
      if (papel === 'assassino' && !j.noite.alvos.has(id)) {
        const parceiro = [...j.noite.alvos.values()][0];
        const alvos = outros.filter(x => j.papeis.get(x) !== 'assassino');
        if (alvos.length) { j.noite.alvos.set(id, parceiro || alvos[sorteio(alvos.length)]); mudou = true; }
      } else if (papel === 'medico' && j.noite.protegido == null) {
        const alvos = [...j.vivos].filter(x => x !== j.ultimoProtegido);
        if (alvos.length) { j.noite.protegido = alvos[sorteio(alvos.length)]; mudou = true; }
      } else if (papel === 'cidadao' && !j.noite.suspeitas.has(id)) {
        if (outros.length) { j.noite.suspeitas.set(id, outros[sorteio(outros.length)]); mudou = true; }
      } else if (papel === 'detetive' && j.noite.investigado == null) {
        const ja = new Set(j.investigacoes.map(i => i.id));
        const alvos = outros.filter(x => !ja.has(x));
        const alvo = (alvos.length ? alvos : outros)[sorteio((alvos.length ? alvos : outros).length)];
        if (alvo) { investigar(j, alvo); mudou = true; }
      }
    } else if (s.fase === 'votacao' && !j.votos.has(id) && outros.length) {
      j.votos.set(id, sorteio(5) === 0 ? 'pular' : outros[sorteio(outros.length)]);
      mudou = true;
    }
  }
  if (mudou) avisar(s);
}

function investigar(j, alvo) {
  j.noite.investigado = alvo;
  j.investigacoes.push({ id: alvo, assassino: j.papeis.get(alvo) === 'assassino', dia: j.dia });
}

// o relógio de todas as salas
setInterval(() => {
  const agora = Date.now();
  for (const s of salas.values()) {
    if (!s.j || !ATIVAS.includes(s.fase)) continue;
    const j = s.j;
    if (s.temRobo) robos(s, agora);
    let acabou = agora >= j.fim;
    // a noite dura sempre o tempo inteiro: acabar antes daria pista de quantos têm ação
    if (s.fase === 'votacao') {
      const faltam = [...j.vivos].filter(id => { const p = s.jogadores.get(id); return p && online(p, agora) && !j.votos.has(id); });
      if (!faltam.length && j.votos.size && agora - j.inicio > 2000) j.fim = Math.min(j.fim, agora + 3000);
    }
    if (acabou) avancar(s);
  }
}, 500).unref();

function limpar() {
  const agora = Date.now();
  for (const [k, s] of salas) if (!s.clientes.size && agora - s.ativa > OCIOSA) salas.delete(k);
}
setInterval(limpar, 10 * 60_000).unref();

module.exports = function cidade(app) {
  const base = '/api/cidade';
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
  // quem está vivo na partida, com o papel
  const vivoNaPartida = (s, p) => s.j && ATIVAS.includes(s.fase) && s.j.vivos.has(p.id);

  app.post(base + '/sala', (req, res) => {
    if (salas.size >= MAX_SALAS) limpar();
    if (salas.size >= MAX_SALAS) return res.status(503).json({ error: 'muitas-salas' });
    const s = novaSala();
    res.json({ sala: s.codigo, dono: s.dono });
  });

  app.get(base + '/:sala', (req, res) => {
    const s = sala(req, res);
    if (s) res.json({ ok: true, fase: s.fase, jogadores: s.jogadores.size });
  });

  app.post(base + '/:sala/entrar', (req, res) => {
    const s = sala(req, res);
    if (!s) return;
    const b = req.body || {};
    const nome = texto(b.nome, 25);
    if (nome.length < 2 || !norm(nome)) return res.status(400).json({ error: 'nome-invalido' });
    let id = String(b.id || ''), chave = String(b.chave || '');
    let p = s.jogadores.get(id);
    if (p && !igual(chave, p.chave)) p = null;
    if (!p && s.expulsos.has(id)) return res.status(403).json({ error: 'expulso' });
    const n = norm(nome);
    for (const o of s.jogadores.values()) if (o !== p && norm(o.nome) === n) return res.status(409).json({ error: 'nome-em-uso' });
    const dono = ehDono(req, s);
    if (p) {
      // no meio da partida, o nome não muda (todo mundo já conhece a pessoa pelo nome)
      if (!s.j || !s.j.ordem.includes(p.id) || !ATIVAS.includes(s.fase)) p.nome = nome;
      p.visto = Date.now();
      if (dono) p.dono = true;
    } else {
      if (s.jogadores.size >= MAX_JOGADORES) return res.status(403).json({ error: 'sala-cheia' });
      if (dono) for (const o of s.jogadores.values()) if (o.dono) s.jogadores.delete(o.id);
      id = crypto.randomBytes(6).toString('hex');
      chave = novoSegredo();
      p = { id, chave, nome, cor: CORES[s.entrou++ % CORES.length], pts: 0, dono, visto: Date.now(), conexoes: 0 };
      s.jogadores.set(id, p);
    }
    avisar(s);
    res.json({ id: p.id, chave: p.chave, nome: p.nome });
  });

  function tirar(s, id) {
    s.jogadores.delete(id);
    const j = s.j;
    if (j && ATIVAS.includes(s.fase) && j.vivos.has(id)) {
      // quem sai no meio da partida sai da cidade (como se tivesse morrido, sem anúncio)
      j.vivos.delete(id);
      j.votos.delete(id);
      j.noite.alvos.delete(id);
      j.noite.suspeitas.delete(id);
      const v = vencedor(j);
      if (v) { terminar(s, v); return; }
    }
    avisar(s);
  }

  app.post(base + '/:sala/sair', (req, res) => {
    const [s, p] = doJogador(req, res);
    if (!s) return;
    tirar(s, p.id);
    res.json({ ok: true });
  });

  app.post(base + '/:sala/remover', (req, res) => {
    const s = doDono(req, res);
    if (!s) return;
    const id = String((req.body || {}).id || '');
    if (!s.jogadores.has(id)) return res.json({ ok: true });
    s.expulsos.add(id);
    tirar(s, id);
    res.json({ ok: true });
  });

  app.post(base + '/:sala/robos', (req, res) => {
    const s = doDono(req, res);
    if (!s) return;
    const b = req.body || {};
    if (b.tirar) {
      for (const p of [...s.jogadores.values()]) if (p.robo) tirar(s, p.id);
      s.temRobo = false;
      return res.json({ ok: true });
    }
    const n = num(b.n, 1, 10, 1);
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

  app.post(base + '/:sala/config', (req, res) => {
    const s = doDono(req, res);
    if (!s) return;
    const b = req.body || {}, c = s.config;
    if (b.assassinos !== undefined) c.assassinos = num(b.assassinos, 1, 3, 1);
    if (b.medico !== undefined) c.medico = !!b.medico;
    if (b.detetive !== undefined) c.detetive = !!b.detetive;
    if (b.tempoNoite !== undefined) c.tempoNoite = num(b.tempoNoite, 15, 120, 30);
    if (b.tempoDia !== undefined) c.tempoDia = num(b.tempoDia, 20, 600, 90);
    if (b.tempoVoto !== undefined) c.tempoVoto = num(b.tempoVoto, 15, 180, 45);
    if (b.revelar !== undefined) c.revelar = !!b.revelar;
    avisar(s);
    res.json({ ok: true, config: c });
  });

  app.post(base + '/:sala/comecar', (req, res) => {
    const s = doDono(req, res);
    if (!s) return;
    if (ATIVAS.includes(s.fase)) return res.status(409).json({ error: 'partida-em-andamento' });
    const r = comecar(s);
    if (r.error) return res.status(409).json(r);
    avisar(s);
    res.json({ ok: true });
  });

  app.post(base + '/:sala/avancar', (req, res) => {
    const s = doDono(req, res);
    if (!s) return;
    if (!ATIVAS.includes(s.fase)) return res.status(409).json({ error: 'fora-de-hora' });
    avancar(s);
    res.json({ ok: true });
  });

  app.post(base + '/:sala/lobby', (req, res) => {
    const s = doDono(req, res);
    if (!s) return;
    if ((req.body || {}).zerar) for (const p of s.jogadores.values()) { p.pts = 0; }
    s.fase = 'lobby';
    s.j = null;
    avisar(s);
    res.json({ ok: true });
  });

  app.post(base + '/:sala/noite', (req, res) => {
    const [s, p] = doJogador(req, res);
    if (!s) return;
    const j = s.j;
    if (s.fase !== 'noite' || !vivoNaPartida(s, p)) return res.status(409).json({ error: 'fora-de-hora' });
    const papel = j.papeis.get(p.id), alvo = String((req.body || {}).alvo || '');
    if (!j.vivos.has(alvo)) return res.status(400).json({ error: 'alvo-invalido' });
    if (papel === 'assassino') {
      if (j.papeis.get(alvo) === 'assassino') return res.status(400).json({ error: 'alvo-invalido' });
      j.noite.alvos.set(p.id, alvo);
    } else if (papel === 'medico') {
      if (alvo === j.ultimoProtegido) return res.status(400).json({ error: 'protegeu-ontem' });
      j.noite.protegido = alvo;
    } else if (papel === 'detetive') {
      // a investigação não muda depois de feita (a resposta já apareceu)
      if (j.noite.investigado != null) return res.status(409).json({ error: 'ja-investigou' });
      if (alvo === p.id) return res.status(400).json({ error: 'alvo-invalido' });
      investigar(j, alvo);
    } else {
      // o cidadão também escolhe alguém à noite (em quem desconfia): assim todo mundo faz a mesma coisa no celular
      if (alvo === p.id) return res.status(400).json({ error: 'alvo-invalido' });
      j.noite.suspeitas.set(p.id, alvo);
    }
    avisar(s);
    res.json({ ok: true });
  });

  app.post(base + '/:sala/voto', (req, res) => {
    const [s, p] = doJogador(req, res);
    if (!s) return;
    const j = s.j;
    if (s.fase !== 'votacao' || !vivoNaPartida(s, p)) return res.status(409).json({ error: 'fora-de-hora' });
    const alvo = String((req.body || {}).alvo || '');
    if (alvo !== 'pular' && (!j.vivos.has(alvo) || alvo === p.id)) return res.status(400).json({ error: 'voto-invalido' });
    j.votos.set(p.id, alvo);
    avisar(s);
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
    if (meu) { res.jid = meu.id; meu.conexoes++; meu.visto = Date.now(); avisar(s); }
    res.write('retry: 2000\n\ndata: ' + publico(s) + '\n\n' + (meu ? 'event: eu\ndata: ' + privado(s, meu) + '\n\n' : ''));
    s.clientes.add(res);
    const oi = setInterval(() => res.write(': oi\n\n'), 20_000);
    req.on('close', () => {
      clearInterval(oi);
      s.clientes.delete(res);
      s.ativa = Date.now();
      if (meu) {
        meu.conexoes = Math.max(0, meu.conexoes - 1);
        meu.visto = Date.now();
        setTimeout(() => { if (salas.has(s.codigo)) avisar(s); }, VOLTOU + 300).unref();
      }
    });
  });
};
