/*
 * Conteudinho — Copa do Mundo das Músicas: mata-mata (2026 com 256 músicas, 2016 com 128), vários streamers na mesma sala.
 *
 * O dono da sala comanda (toca a música, abre e fecha a votação, passa de confronto); a chave e os
 * resultados ficam guardados no navegador dele. O servidor junta os votos de todos e manda a sala ao
 * vivo para todas as páginas (lib/copa-musicas.js). Cada página lê o chat da própria live e toca a
 * mesma música, acompanhando o dono (Spotify ou o clipe do YouTube), com a letra e a tradução.
 *
 * Voto: o chat de todos somado vale 1 voto ("1" ou "2"; vale a última mensagem de cada pessoa) e
 * cada streamer vale 1 voto. Empate: o dono escolhe (regra provisória).
 */
(function () {
  const { $, el, load, save, shuffle, liveBar, setting } = Kit;
  const API = '/api/copa-musicas';
  const KEY = 'conteudinho:copa-musicas'; // a Copa do dono: { sala, dono, convite, ordem, venc, res, jogo }
  const KEY_EU = 'conteudinho:copa-musicas-eu'; // por sala: { sid, chave, convite }
  const CLIP_CHAVE = 'conteudinho:aa-clipe-chave'; // a mesma chave do link especial do Avaliar álbum
  // as edições: cada uma com a sua lista (256 músicas = 8 fases e 255 jogos; 128 = 7 fases e 127 jogos)
  const EDICOES = {
    2026: { ano: '2026', n: 256, arquivo: '/copa-musicas-2026.json', lista: 'as 256 maiores músicas de 2026' },
    2016: { ano: '2016', n: 128, arquivo: '/copa-musicas-2016.json', lista: 'as 128 músicas mais hypadas de 2016' }
  };
  const edDe = (x) => (EDICOES[x] ? String(x) : '2026'); // Copa salva antes de existir a escolha: 2026
  // as fases de um mata-mata com n músicas: jogos por fase, nomes e o primeiro jogo de cada fase
  function estrutura(n) {
    const jogos = [];
    for (let k = n / 2; k >= 1; k /= 2) jogos.push(k);
    const nome = (j) => (j === 8 ? 'Oitavas de final' : j === 4 ? 'Quartas de final' : j === 2 ? 'Semifinal' : j === 1 ? 'Final' : 'Fase de ' + 2 * j);
    const curto = (j) => (j === 8 ? 'Oitavas' : j === 4 ? 'Quartas' : j === 2 ? 'Semi' : j === 1 ? 'Final' : String(2 * j));
    return { JOGOS: jogos, FASES: jogos.map(nome), FASE_CURTA: jogos.map(curto), INICIO: jogos.map((_, r) => jogos.slice(0, r).reduce((a, b) => a + b, 0)) };
  }
  let ed = '2026', N = 256, TOTAL = 255; // a edição aberta: músicas e jogos (o jogo TOTAL é o fim)
  let FASES = [], JOGOS = [], INICIO = [], FASE_CURTA = [];
  function montarEdicao(e) { ed = edDe(e); N = EDICOES[ed].n; TOTAL = N - 1; ({ FASES, JOGOS, INICIO, FASE_CURTA } = estrutura(N)); }
  montarEdicao('2026');
  const mmss = (ms) => { const s = Math.max(0, Math.round(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const pct = (a, b) => (a + b ? Math.round((a / (a + b)) * 100) : 0);

  let musicas = [];
  let souDono = false;
  let copa = null; // só no dono: { sala, dono, convite, ordem, venc: [0|1|2 x255], res: { jogo: {...} }, jogo }
  let sala = '', eu = null; // eu: { sid, chave, convite } nesta sala
  let snap = null; // a última foto da sala que chegou do servidor
  let es = null, relogio = -Infinity; // relogio: diferença servidor - este computador (ms)
  let pub = { jogo: -1, votacao: 'antes', escolha: 0, clipes: false, tocando: null }; // o que o dono mostra (no dono, é ele quem escreve)

  // ---------- a chave ----------
  const faseDe = (g, ini = INICIO) => { let r = 0; while (r < ini.length - 1 && g >= ini[r + 1]) r++; return r; };
  // a música do lado (1 ou 2) do jogo g: na 1ª fase vem do sorteio; depois, de quem venceu os dois jogos de baixo
  function musicaDe(g, lado, ordem, venc) {
    const r = faseDe(g), k = g - INICIO[r];
    if (r === 0) return ordem[2 * k + (lado - 1)];
    const filho = INICIO[r - 1] + 2 * k + (lado - 1);
    const v = venc[filho];
    return v ? musicaDe(filho, v, ordem, venc) : -1;
  }
  const chaveAtual = () => (souDono ? { ordem: copa.ordem, venc: copa.venc } : snap && snap.chave && edDe(snap.chave.ed) === ed ? { ordem: snap.chave.ordem, venc: [...snap.chave.venc].map((c) => (c === '-' ? 0 : Number(c))) } : null);

  // ---------- conversa com o servidor ----------
  async function api(path, opts) {
    const o = Object.assign({ method: 'POST', headers: {} }, opts);
    if (o.json !== undefined) { o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(o.json); delete o.json; }
    const r = await fetch(API + path, o);
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(j.error || 'erro ' + r.status), { status: r.status, code: j.error });
    return j;
  }
  const donoHdr = () => (souDono ? { 'X-Dono': copa.dono } : {});

  // o dono manda a chave e o que está na tela (de novo a cada mudança; se a sala sumiu, recria)
  let envioChave = null, envioEstado = null;
  function enviarChave() {
    if (!souDono) return;
    clearTimeout(envioChave);
    envioChave = setTimeout(() => {
      const body = JSON.stringify({ ed, ordem: copa.ordem, venc: copa.venc.map((v) => (v ? String(v) : '-')).join('') });
      fetch(API + '/' + sala + '/chave', { method: 'POST', headers: { 'X-Dono': copa.dono, 'Content-Type': 'text/plain' }, body })
        .then((r) => { if (r.status === 404) recriar(); })
        .catch(() => setTimeout(enviarChave, 3000));
    }, 50);
  }
  function enviarEstado() {
    if (!souDono) return;
    clearTimeout(envioEstado);
    envioEstado = setTimeout(() => {
      api('/' + sala + '/estado', { headers: { 'X-Dono': copa.dono }, json: Object.assign({}, pub, { jogo: copa.jogo, restaChat: pub.votacao === 'aberta' && fimChatEm ? Math.max(1, fimChatEm - Date.now()) : 0 }) })
        .catch((e) => { if (e.status === 404) recriar(); else setTimeout(enviarEstado, 3000); });
    }, 30);
  }
  // o servidor reiniciou (deploy): a sala some de lá; o dono recria com o mesmo código e manda tudo de novo
  let recriando = false;
  async function recriar() {
    if (!souDono || recriando) return;
    recriando = true;
    try {
      await api('/sala', { json: { sala: copa.sala, dono: copa.dono, convite: copa.convite } });
      enviarChave(); enviarEstado(); entrar(); garantirPessoas();
    } catch { setTimeout(() => { recriando = false; recriar(); }, 3000); return; }
    recriando = false;
  }

  // entra na sala como streamer (o dono também: o voto dele e o chat dele contam igual)
  async function entrar() {
    const canal = (Live.saved().channel || '').trim();
    if (!canal) { note('Conecte o chat da sua live (no alto da página) para votar e contar o seu chat.'); return false; }
    const meus = load(KEY_EU, {});
    const m = meus[sala] || {};
    try {
      const j = await api('/' + sala + '/entrar', { headers: Object.assign({ 'X-Convite': (eu && eu.convite) || m.convite || '' }, donoHdr()), json: { canal, sid: m.sid, chave: m.chave } });
      eu = { sid: j.sid, chave: j.chave, convite: (eu && eu.convite) || m.convite || '' };
      meus[sala] = eu;
      save(KEY_EU, meus);
      sincronizar = true; // pega o meu voto guardado no servidor
      return true;
    } catch (e) {
      if (e.code === 'sem-convite') note('Esse convite não vale mais: peça o link de novo para o dono da sala.', true);
      else if (e.code === 'sala-cheia') note('A sala está cheia.', true);
      else if (e.code === 'sid-em-uso') { delete meus[sala].sid; save(KEY_EU, meus); return entrar(); }
      else setTimeout(entrar, 3000);
      return false;
    }
  }

  // a sala ao vivo (o navegador reconecta sozinho se cair)
  function ouvir() {
    if (es) es.close();
    es = new EventSource(API + '/' + sala + '/ao-vivo');
    es.onmessage = (ev) => {
      let j; try { j = JSON.parse(ev.data); } catch { return; }
      relogio = Math.max(relogio, j.agora - Date.now()); // atraso da rede só diminui: o maior visto é o mais certo
      snap = j;
      if (!souDono) pub = j.pub || pub;
      if (!souDono && j.chave && edDe(j.chave.ed) !== ed) usarEdicao(j.chave.ed).then(() => { prepararLetras(); aoMudarSala(); }).catch(() => {});
      // a sala reiniciou do zero (deploy): entra de novo
      if (eu && !(j.placar.streamers || []).some((s) => s.sid === eu.sid)) entrarDeNovo();
      if (souDono && (copa.pessoas || []).length && Date.now() - garantiuEm > 5000) {
        const ali = new Set((j.placar.streamers || []).filter((s) => s.pessoa).map((s) => s.canal.toLowerCase()));
        if (copa.pessoas.some((n) => !ali.has(n.toLowerCase()))) garantirPessoas();
      }
      somMudou();
      aoMudarSala();
    };
    es.onerror = () => {
      // sala que não existe (ainda): o dono recria; os outros esperam
      if (souDono) recriar();
      else note('Esperando a sala… (o dono precisa estar com a página aberta)');
    };
  }
  let reentrando = 0;
  function entrarDeNovo() { if (Date.now() - reentrando < 5000) return; reentrando = Date.now(); entrar(); }

  // ---------- chat e votos ----------
  // chatSujo: a contagem do chat mudou; meuSujo: o meu voto mudou; sincronizar: pergunta ao servidor o
  // meu voto guardado (recarregou a página). Cada parte só vai quando muda, para não apagar o que já está lá.
  let contJogo = -1, cont = new Map(), meuVoto = 0, chatSujo = false, meuSujo = false, sincronizar = false, fechouVi = 0;
  function zerarVotos(jogo) { contJogo = jogo; cont = new Map(); meuVoto = 0; chatSujo = false; meuSujo = false; sincronizar = true; }
  // "1" ou "2" (com ou sem algo depois: "1!!", "2 essa"), mas não "10", "1,5" ou "12"
  function lerVoto(text) {
    const t = String(text || '').replace(/\[emote:\d+:[^\]]*\]/g, ' ').trim();
    const m = t.match(/^([12])(?![\d.,])/);
    return m ? Number(m[1]) : 0;
  }
  // o chat só vota na janela que o dono abre (e uns segundos depois de fechar, porque o chat chega atrasado)
  const chatAberto = () => pub.votacao === 'aberta' || (pub.votacao === 'fechada' && Date.now() - fechouVi < 3500);
  // os streamers votam (e trocam o voto) a qualquer hora do confronto, até o dono revelar o resultado
  const podeVotar = () => ['antes', 'aberta', 'fechada'].includes(pub.votacao) && jogoAtual() >= 0;
  function onChat(msg) {
    if (!sala || !chatAberto()) return;
    const v = lerVoto(msg.text);
    if (!v) return;
    const jogo = souDono ? copa.jogo : pub.jogo;
    if (contJogo !== jogo) zerarVotos(jogo);
    if (cont.get(msg.user) === v) return;
    cont.set(msg.user, v);
    chatSujo = true;
  }
  function votar(v) {
    if (!podeVotar()) return;
    const jogo = souDono ? copa.jogo : pub.jogo;
    if (contJogo !== jogo) zerarVotos(jogo);
    meuVoto = meuVoto === v ? 0 : v;
    meuSujo = true;
    renderVotoBtns();
    mandarVotos();
  }
  // manda a contagem do meu chat e o meu voto (no máximo 1 vez por segundo)
  let mandando = false;
  async function mandarVotos() {
    if (mandando || !eu || !sala) return;
    const jogo = souDono ? copa.jogo : pub.jogo;
    if (jogo < 0) return;
    if (contJogo !== jogo) zerarVotos(jogo);
    if (!chatSujo && !meuSujo && !sincronizar) return;
    const body = { jogo };
    const iaChat = chatSujo, iaMeu = meuSujo;
    if (iaChat) { let c1 = 0, c2 = 0; for (const v of cont.values()) if (v === 1) c1++; else c2++; body.c1 = c1; body.c2 = c2; }
    if (iaMeu) body.meu = meuVoto;
    chatSujo = false; meuSujo = false; sincronizar = false;
    mandando = true;
    try {
      const j = await api('/' + sala + '/voto', { headers: { 'X-Streamer': eu.sid + ':' + eu.chave }, json: body });
      // o servidor diz qual é o meu voto guardado (vale depois de recarregar a página)
      if (!meuSujo && contJogo === jogo && j && [0, 1, 2].includes(j.meu) && j.meu !== meuVoto) { meuVoto = j.meu; renderVotoBtns(); }
    } catch (e) {
      chatSujo = chatSujo || iaChat; meuSujo = meuSujo || iaMeu;
      if (e.status === 403) entrarDeNovo();
    }
    mandando = false;
  }

  // ---------- quem vota sem live (na casa do dono) ----------
  // O dono põe o nome; a pessoa entra na sala e vale 1 voto, igual a um streamer. O dono marca o voto dela
  // nos controles (fora do palco). Os nomes ficam na Copa do dono e voltam sozinhos depois de um deploy.
  const pessoas = new Map(); // nome em minúsculas -> { sid, jogo, meu }
  let garantindo = false, garantiuEm = 0;
  async function garantirPessoas() {
    if (!souDono || !sala || garantindo || !(copa.pessoas || []).length) return;
    garantindo = true; garantiuEm = Date.now();
    for (const nome of copa.pessoas.slice()) {
      try {
        const j = await api('/' + sala + '/pessoa', { headers: { 'X-Dono': copa.dono }, json: { nome } });
        const p = pessoas.get(nome.toLowerCase()) || { jogo: -1, meu: 0 };
        p.sid = j.sid;
        pessoas.set(nome.toLowerCase(), p);
        // pega o voto guardado (a página recarregou)
        const v = await api('/' + sala + '/voto-pessoa', { headers: { 'X-Dono': copa.dono }, json: { sid: j.sid, jogo: copa.jogo } });
        if (p.jogo !== copa.jogo || p.meu !== v.meu) { p.jogo = copa.jogo; p.meu = v.meu || 0; }
      } catch (e) { if (e.code === 'sala-cheia') note('A sala está cheia: não coube ' + nome + '.', true); }
    }
    garantindo = false;
    renderPessoas();
  }
  function adicionarPessoa() {
    if (!souDono) return;
    const nome = String(prompt('Nome de quem vai votar sem live (está jogando junto com você):') || '').replace(/\s+/g, ' ').trim().slice(0, 24);
    if (!nome) return;
    if (!/^[\p{L}\p{N} _.'-]+$/u.test(nome)) { note('Use só letras, números e espaço no nome.', true); return; }
    copa.pessoas = copa.pessoas || [];
    if (copa.pessoas.some((n) => n.toLowerCase() === nome.toLowerCase())) { note(nome + ' já está na sala.'); return; }
    copa.pessoas.push(nome);
    salvarCopa();
    garantirPessoas();
    renderPessoas();
  }
  function removerPessoa(nome) {
    if (!confirm('Tirar ' + nome + ' da sala?')) return;
    copa.pessoas = (copa.pessoas || []).filter((n) => n.toLowerCase() !== nome.toLowerCase());
    salvarCopa();
    const p = pessoas.get(nome.toLowerCase());
    pessoas.delete(nome.toLowerCase());
    if (p && p.sid) api('/' + sala + '/remover', { headers: { 'X-Dono': copa.dono }, json: { sid: p.sid } }).catch(() => {});
    renderPessoas();
  }
  async function votarPessoa(nome, v) {
    const p = pessoas.get(nome.toLowerCase());
    if (!p || !p.sid || !podeVotar()) return;
    if (p.jogo !== copa.jogo) { p.jogo = copa.jogo; p.meu = 0; }
    p.meu = p.meu === v ? 0 : v;
    renderPessoas();
    try {
      const j = await api('/' + sala + '/voto-pessoa', { headers: { 'X-Dono': copa.dono }, json: { sid: p.sid, jogo: copa.jogo, meu: p.meu } });
      if (p.jogo === copa.jogo && [0, 1, 2].includes(j.meu)) p.meu = j.meu;
    } catch (e) { if (e.status === 404) { p.sid = ''; garantirPessoas(); } }
    renderPessoas();
  }
  function renderPessoas() {
    const box = $('cm-pessoas');
    const nomes = souDono ? copa.pessoas || [] : [];
    box.hidden = !nomes.length;
    const pode = podeVotar();
    box.replaceChildren(...nomes.map((nome) => {
      const p = pessoas.get(nome.toLowerCase()) || {};
      const meu = p.jogo === copa.jogo ? p.meu : 0;
      return el('div', { class: 'cm-pessoa' }, [
        el('span', { class: 'cm-pessoa-n', text: '🏠 ' + nome }),
        ...[1, 2].map((v) => btn(String(v), 'cm-voto mini' + (meu === v ? ' on v' + v : ''), () => votarPessoa(nome, v), { disabled: !pode || !p.sid, 'aria-pressed': String(meu === v), 'aria-label': 'Voto de ' + nome + ': ' + v })),
        btn('×', 'cm-st-x', () => removerPessoa(nome), { title: 'Tirar da sala', 'aria-label': 'Tirar ' + nome + ' da sala' })
      ]);
    }));
  }

  // ---------- o dono comanda ----------
  const jogoAtual = () => (souDono ? copa.jogo : pub.jogo);
  // a música de cada lado do confronto (-1 se ainda não dá para saber, ou se a lista ainda não carregou)
  const listas = {};
  function carregarLista(e) {
    e = edDe(e);
    if (!listas[e]) listas[e] = fetch(EDICOES[e].arquivo).then((r) => { if (!r.ok) throw new Error('lista ' + r.status); return r.json(); }).catch((err) => { delete listas[e]; throw err; });
    return listas[e];
  }
  async function usarEdicao(e) {
    const j = await carregarLista(e);
    musicas = j.musicas;
    montarEdicao(e);
    $('cm-ano').textContent = EDICOES[ed].ano;
    $('cm-segs').replaceChildren(); // as fases mudam (8 ou 7)
    return j;
  }
  const ladoMusica = (lado) => { const c = chaveAtual(), g = jogoAtual(); const i = c && g >= 0 ? musicaDe(g, lado, c.ordem, c.venc) : -1; return musicas[i] ? i : -1; };
  function salvarCopa() { if (souDono) save(KEY, copa); }

  async function criar() {
    $('cm-erro').textContent = '';
    if (!(Live.saved().channel || '')) { $('cm-erro').textContent = 'Conecte o chat da sua live primeiro (no alto da página).'; return; }
    $('cm-criar').disabled = true;
    try {
      await usarEdicao(setting('cm-edicao', '2026')); // a lista antes de criar a sala
      const j = await api('/sala', { json: {} });
      copa = { sala: j.sala, dono: j.dono, convite: j.convite, ed, ordem: shuffle([...Array(N).keys()]), venc: Array(TOTAL).fill(0), res: {}, jogo: 0, criada: Date.now() };
      save(KEY, copa); // salva já (o salvarCopa só salva depois de abrir como dono: recarregar logo depois de criar perdia a Copa)
      await abrirComoDono();
    } catch { $('cm-erro').textContent = 'Não deu para criar a sala agora. Tente de novo.'; }
    $('cm-criar').disabled = false;
  }
  async function abrirComoDono() {
    try { await usarEdicao(copa.ed); } catch { $('cm-erro').textContent = 'Não deu para carregar a lista de músicas. Tente de novo.'; return; }
    souDono = true;
    sala = copa.sala;
    eu = Object.assign({}, load(KEY_EU, {})[sala] || {}, { convite: copa.convite });
    pub = { jogo: copa.jogo, votacao: copa.jogo >= TOTAL ? 'fim' : 'antes', escolha: 0, clipes: pub.clipes, tocando: null };
    const r = copa.res[copa.jogo];
    if (r && copa.jogo < TOTAL) { pub.votacao = 'revelado'; pub.escolha = r.escolha || 0; } // parou depois de revelar o resultado
    try { await api('/sala', { json: { sala: copa.sala, dono: copa.dono, convite: copa.convite } }); }
    catch (e) { if (e.code === 'codigo-em-uso') { $('cm-erro').textContent = 'Esse código de sala está em uso por outra pessoa. Descarte e crie outra.'; souDono = false; return; } }
    enviarChave(); enviarEstado();
    await entrar();
    garantirPessoas();
    ouvir();
    marcarSala();
    view('play');
  }
  // a sala no endereço: recarregar a página volta direto para ela
  function marcarSala() { const u = new URL(location.href); u.searchParams.set('sala', sala); history.replaceState(history.state, '', u.pathname + u.search); }
  async function abrirComoConvidado(codigo, convite) {
    souDono = false;
    sala = codigo;
    const meus = load(KEY_EU, {});
    meus[sala] = Object.assign({}, meus[sala], { convite });
    save(KEY_EU, meus);
    eu = meus[sala];
    if (!(await entrar())) return;
    ouvir();
    marcarSala();
    view('play');
  }

  // janela do chat: abre (ou reabre) e fecha; os streamers votam por fora dela, até revelar
  // a votação do chat dura 30, 60 ou 90 s (o dono escolhe; fica guardado) e fecha sozinha no zero
  const TEMPOS_CHAT = [30, 60, 90];
  const tempoChat = () => { const t = Number(setting('cm-tempo-chat', 60)); return TEMPOS_CHAT.includes(t) ? t : 60; };
  let fimChatEm = 0; // no dono: quando o chat fecha (relógio deste computador)
  function abrirVotacao() {
    if (!['antes', 'fechada'].includes(pub.votacao)) return;
    pub.votacao = 'aberta'; pub.escolha = 0;
    fimChatEm = Date.now() + tempoChat() * 1000;
    salvarCopa(); enviarEstado(); render();
  }
  setInterval(() => { if (souDono && pub.votacao === 'aberta' && fimChatEm && Date.now() >= fimChatEm) encerrarVotacao(); }, 250);
  // quanto falta para o chat fechar, em segundos (no dono pelo relógio daqui; em quem acompanha, pelo do servidor)
  function faltaChat() {
    if (pub.votacao !== 'aberta') return 0;
    const fim = souDono ? fimChatEm : pub.fimChat ? pub.fimChat - (Number.isFinite(relogio) ? relogio : 0) : 0;
    return fim ? Math.max(0, Math.ceil((fim - Date.now()) / 1000)) : 0;
  }
  function seletorTempo() {
    const atual = tempoChat();
    const box = el('div', { class: 'cm-tempo', role: 'group', 'aria-label': 'Tempo da votação do chat' });
    box.append(...TEMPOS_CHAT.map((t) => {
      const b = el('button', { type: 'button', class: 'seg-btn', 'aria-pressed': String(t === atual), text: t + ' s' });
      b.addEventListener('click', () => { save('conteudinho:cm-tempo-chat', t); box.querySelectorAll('.seg-btn').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); });
      return b;
    }));
    return box;
  }
  // fecha o chat e espera uns segundos pelos votos que ainda estão chegando (o chat chega atrasado)
  let apurando = null;
  function encerrarVotacao() {
    if (pub.votacao !== 'aberta') return;
    pub.votacao = 'fechada';
    fimChatEm = 0;
    enviarEstado();
    apurando = Date.now();
    render();
    setTimeout(() => { apurando = null; render(); }, 4500);
  }
  // revela: trava os votos dos streamers, mostra todos e diz quem passou
  function revelar() {
    if (!['antes', 'fechada'].includes(pub.votacao) || apurando) return;
    const verAntes = snap ? snap.ver : -1;
    pub.votacao = 'revelado'; pub.escolha = 0;
    enviarEstado();
    apurando = Date.now();
    render();
    const t0 = Date.now();
    (function esperar() {
      // espera a sala voltar já revelada (aí os votos dos streamers vêm junto)
      const ok = snap && snap.ver > verAntes && snap.pub && snap.pub.jogo === copa.jogo && snap.pub.votacao === 'revelado' && snap.placar.revelado;
      if (!ok && Date.now() - t0 < 8000) { setTimeout(esperar, 150); return; }
      apurando = null;
      if (pub.votacao !== 'revelado') { render(); return; }
      if (!ok) { pub.votacao = 'fechada'; enviarEstado(); note('A sala não respondeu: tente revelar de novo.', true); render(); return; }
      const p = snap.placar;
      copa.res[copa.jogo] = { c1: p.c1, c2: p.c2, chat: p.chat, v1: p.v1, v2: p.v2, vence: p.vence, votos: p.streamers.filter((s) => s.meu).map((s) => ({ canal: s.canal, meu: s.meu })), escolha: p.vence };
      pub.escolha = p.vence;
      salvarCopa(); enviarEstado(); render();
    })();
  }
  // desfaz a revelação: os streamers podem votar de novo (e o chat pode reabrir)
  function refazer() {
    if (pub.votacao !== 'revelado') return;
    delete copa.res[copa.jogo];
    pub.votacao = 'fechada'; pub.escolha = 0;
    salvarCopa(); enviarEstado(); render();
  }
  function escolher(lado) { // empate: o dono decide (provisório)
    const r = copa.res[copa.jogo];
    if (!r || pub.votacao !== 'revelado') return;
    r.escolha = lado; r.desempate = true;
    pub.escolha = lado;
    salvarCopa(); enviarEstado(); render();
  }
  function proximo() {
    const r = copa.res[copa.jogo];
    if (!r || !r.escolha) return;
    copa.venc[copa.jogo] = r.escolha;
    copa.jogo++;
    pararTudo();
    pub = { jogo: copa.jogo, votacao: copa.jogo >= TOTAL ? 'fim' : 'antes', escolha: 0, clipes: pub.clipes, tocando: null };
    salvarCopa(); enviarChave(); enviarEstado(); prepararLetras(); render();
  }
  function voltarUm() {
    if (copa.jogo <= 0 || !confirm('Voltar para o confronto anterior? O resultado dele fica guardado e dá para confirmar de novo.')) return;
    pararTudo();
    copa.jogo--;
    copa.venc[copa.jogo] = 0;
    const r = copa.res[copa.jogo];
    pub = { jogo: copa.jogo, votacao: r ? 'revelado' : 'antes', escolha: r ? r.escolha || 0 : 0, clipes: pub.clipes, tocando: null };
    salvarCopa(); enviarChave(); enviarEstado(); prepararLetras(); render();
  }

  // ---------- tocar junto ----------
  // alvo: o que deve estar tocando, com a posição num instante (no relógio deste computador)
  let alvo = null, somLiberado = false;
  const esperado = (a) => Math.max(0, a.pos + (a.tocando ? Date.now() - a.em : 0));
  function alvoDoPub(t) {
    if (!t) return null;
    return { lado: t.lado, src: t.src, yt: t.yt, tocando: t.tocando, pos: t.pos, em: t.em - (Number.isFinite(relogio) ? relogio : 0) };
  }
  // dono: toca o lado escolhido (com o clipe, se ligado e se a música tiver)
  async function tocar(lado) {
    somLiberado = true;
    const i = ladoMusica(lado);
    if (i < 0) return;
    let src = 'sp', yt = '';
    if (pub.clipes) { const id = await clipeDe(i); if (id) { src = 'yt'; yt = id; } }
    pub.tocando = { lado, src, yt, id: musicas[i].id, tocando: true, pos: 0 };
    alvo = { lado, src, yt, tocando: true, pos: 0, em: Date.now() };
    seguir();
    enviarEstado(); render();
  }
  function pausarOuTocar() {
    somLiberado = true;
    if (!souDono) return liberarSom();
    if (!alvo) return tocar(1);
    const pos = posAgora();
    alvo = Object.assign({}, alvo, { tocando: !alvo.tocando, pos, em: Date.now() });
    pub.tocando = Object.assign({}, pub.tocando, { tocando: alvo.tocando, pos });
    seguir(); enviarEstado(); render();
  }
  function irPara(ms) {
    if (!souDono || !alvo) return;
    alvo = Object.assign({}, alvo, { pos: ms, em: Date.now() });
    pub.tocando = Object.assign({}, pub.tocando, { pos: ms });
    seguir(true); enviarEstado();
  }
  function pararTudo() {
    alvo = null;
    if (souDono) pub.tocando = null;
    spPausar(); ytPausar();
  }
  // a posição de verdade (a do player que está tocando)
  function posAgora() {
    if (alvo && alvo.src === 'yt' && !ytRuim.has(alvo.yt) && yt && ytPronto && ytVid === alvo.yt) return (yt.getCurrentTime() || 0) * 1000;
    if (alvo && souDono && somFora()) return Math.min(esperado(alvo), durDe(alvo)); // o som sai da janela do som: a posição anda pelo relógio
    if (alvo && ouvindoDono()) return Math.max(0, esperado(alvo) - 700);
    return SP.pos + (SP.tocando && SP.andando ? performance.now() - SP.at : 0);
  }
  const durDe = (a) => { const i = a ? ladoMusica(a.lado) : -1; return i >= 0 && musicas[i].d ? musicas[i].d * 1000 : Infinity; };
  // o dono conta onde está (de 5 em 5 s, para quem acompanha não sair do tempo)
  setInterval(() => {
    if (!souDono || !alvo || !alvo.tocando || !pub.tocando) return;
    const pos = posAgora();
    // com a janela do som, a música acaba pelo relógio
    const acabou = somFora() && alvo.src !== 'yt' && pos >= durDe(alvo);
    alvo = Object.assign({}, alvo, { pos, em: Date.now(), tocando: !acabou });
    pub.tocando = Object.assign({}, pub.tocando, { pos, tocando: !acabou });
    enviarEstado();
    if (acabou) { seguir(); render(); }
  }, 5000);

  // ---------- o som do dono para a sala ----------
  // O som sai da janela do som (copa-som.html), que o dono abre por um link, de preferência em outro navegador:
  // o navegador que compartilha o som mostra a faixa "compartilhando" em todas as abas dele, e assim ela fica
  // fora da janela da Copa que vai para a live. A janela do som segue o que a sala manda tocar (pelo servidor),
  // toca no Spotify do dono e manda o som dela em pacotes Opus de 20 ms pelo servidor (ninguém vê o IP de
  // ninguém). Enquanto ela manda, o Spotify desta página fica parado e só comanda (a posição anda pelo relógio).
  // Os clipes do YouTube não vão junto: cada um toca o clipe com o som do próprio navegador.
  const MEU_SP = 'conteudinho:cm-meu-spotify'; // quem acompanha prefere ouvir pelo próprio Spotify
  const podeMandarSom = () => !!(window.crypto && crypto.subtle);
  const somVivo = () => !!(snap && snap.somVivo); // alguém está mandando o som para a sala
  const somAba = () => somVivo() && !!snap.somAba; // pela extensão: o som sai desta aba, e o Spotify daqui continua tocando
  const somFora = () => somVivo() && !snap.somAba; // pela janela do som (outro navegador): o Spotify daqui fica parado
  let linkSomCache = '', linkSomDe = '';
  async function linkSom() {
    if (!linkSomCache || linkSomDe !== sala + copa.dono) {
      const de = sala + copa.dono;
      const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(copa.dono + ':som'));
      const k = [...new Uint8Array(h)].slice(0, 16).map((x) => x.toString(16).padStart(2, '0')).join('');
      linkSomCache = location.origin + '/copa-som#sala=' + sala + '&k=' + k; linkSomDe = de;
    }
    return linkSomCache;
  }
  // a extensão "Conteudinho: som da sala" lê o link daqui (só o dono tem): sala e chave para mandar o som desta aba
  function marcarLinkSom() {
    const r = document.documentElement;
    if (!souDono || !sala || !copa || !podeMandarSom()) { delete r.dataset.cmSom; return; }
    linkSom().then((l) => { if (souDono && sala) r.dataset.cmSom = l; }).catch(() => {});
  }
  function ligarSom() {
    if (!souDono || !sala) return;
    if (!podeMandarSom()) { note('Este navegador não consegue abrir a janela do som.', true); return; }
    const d = $('cm-somdlg'), on = somVivo(), n = (snap && snap.ouvintes) || 0;
    $('cm-somdlg-on').hidden = !on; $('cm-somdlg-off').hidden = on;
    $('cm-somdlg-copiar').hidden = on; $('cm-somdlg-aqui').hidden = on; $('cm-somdlg-parar').hidden = !on;
    $('cm-somdlg-de').textContent = somAba() ? 'a extensão está mandando o som desta aba' : 'a janela do som está tocando as músicas da Copa';
    $('cm-somdlg-n').textContent = n ? ' (' + n + ' ouvindo)' : '';
    $('cm-somdlg-msg').textContent = '';
    d.showModal();
  }
  async function copiarLinkSom() {
    const link = await linkSom();
    try { await navigator.clipboard.writeText(link); $('cm-somdlg-msg').textContent = 'Link copiado. Cole no outro navegador.'; }
    catch { $('cm-somdlg-msg').textContent = link; } // sem acesso à área de transferência: mostra o link para copiar
  }
  async function abrirSomAqui() {
    const link = await linkSom();
    const w = window.open(link, 'cm-som', 'popup=yes,width=480,height=460');
    if (!w) { $('cm-somdlg-msg').textContent = 'O navegador bloqueou a janela: libere as janelas pop-up deste site.'; return; }
    $('cm-somdlg').close();
  }
  // o dono para o som pela Copa: a janela do som vê o número mudar e para
  function desligarSom() {
    if (!souDono) return;
    pub.somFim = ((pub.somFim || 0) + 1) % 1e9;
    enviarEstado();
  }
  // a janela do som ligou ou desligou: o Spotify daqui para ou volta (do mesmo ponto)
  let somAntes = '';
  function somMudou() {
    const v = somAba() ? 'aba' : somFora() ? 'fora' : '';
    if (v === somAntes) return;
    const antes = somAntes;
    somAntes = v;
    if (souDono) {
      if (v === 'aba') note('A extensão está mandando o som desta aba para a sala.');
      else if (v === 'fora') note('A janela do som está mandando o som para a sala. O Spotify desta página fica parado enquanto isso.');
      else if (antes === 'fora') note('A janela do som parou: o Spotify voltou a tocar nesta página.');
      else note('O som parou de ir para a sala: cada um ouve pelo próprio Spotify.');
    }
    seguir(true); render();
  }

  // quem acompanha: recebe os pacotes, decodifica e toca com uma folga de meio segundo (para não picotar)
  const RX = { ctrl: null, ctx: null, ganho: null, dec: null, ts: 0, prox: 0, ultimo: 0, quadros: 0, folga: 0.6, desde: 0 };
  const podeOuvirDono = () => !!(window.AudioDecoder && window.EncodedAudioChunk && window.AudioContext && window.ReadableStream);
  let meuSp = !!load(MEU_SP, false);
  const ouvindoDono = () => !souDono && somVivo() && !!sala && !!(eu && eu.sid) && podeOuvirDono() && !meuSp;
  function somDono() {
    if (ouvindoDono()) { if (!RX.ctrl) receberSom(); }
    else if (RX.ctrl) { RX.ctrl.abort(); RX.ctrl = null; }
  }
  function rxContexto() {
    if (!RX.ctx) {
      try { RX.ctx = new AudioContext({ latencyHint: 'playback', sampleRate: 48000 }); } catch { RX.ctx = new AudioContext(); }
      RX.ganho = RX.ctx.createGain();
      RX.ganho.connect(RX.ctx.destination);
    }
    if (RX.ctx.state === 'suspended' && somLiberado) RX.ctx.resume().catch(() => {});
    return RX.ctx;
  }
  async function receberSom() {
    const ctrl = new AbortController();
    RX.ctrl = ctrl; RX.desde = performance.now();
    rxContexto();
    try {
      const r = await fetch(API + '/' + sala + '/som', { headers: { 'X-Streamer': eu.sid + ':' + eu.chave }, signal: ctrl.signal, cache: 'no-store' });
      if (!r.ok || !r.body) throw new Error('som ' + r.status);
      const leitor = r.body.getReader();
      let resto = new Uint8Array(0);
      for (;;) {
        const { value, done } = await leitor.read();
        if (done) break;
        let b = value;
        if (resto.length) { const j = new Uint8Array(resto.length + b.length); j.set(resto); j.set(b, resto.length); b = j; }
        let i = 0;
        while (i + 2 <= b.length) {
          const n = (b[i] << 8) | b[i + 1];
          if (i + 2 + n > b.length) break;
          if (n) tocarPacote(b.subarray(i + 2, i + 2 + n)); // tamanho 0: só mantém a conexão
          i += 2 + n;
        }
        resto = b.slice(i);
      }
    } catch {}
    if (RX.ctrl === ctrl) { RX.ctrl = null; setTimeout(somDono, 2000); } // a conexão caiu: tenta de novo
  }
  setInterval(() => {
    if (!RX.ctrl || !ouvindoDono() || !alvo || !alvo.tocando || (alvo.src === 'yt' && !ytRuim.has(alvo.yt))) return;
    const agora = performance.now();
    if (agora - RX.desde > 6000 && agora - Math.max(RX.ultimo, RX.desde) > 6000) { const c = RX.ctrl; RX.ctrl = null; c.abort(); somDono(); }
  }, 2000);
  function tocarPacote(p) {
    RX.ultimo = performance.now();
    if (!RX.ctx || RX.ctx.state !== 'running') { // som ainda não liberado (ou o navegador suspendeu): descarta e começa ao vivo
      if (RX.ctx && somLiberado && RX.ctx.state === 'suspended') RX.ctx.resume().catch(() => {});
      return;
    }
    if (!RX.dec || RX.dec.state === 'closed') {
      RX.dec = new AudioDecoder({ output: tocarAudio, error: () => { RX.dec = null; } });
      RX.dec.configure({ codec: 'opus', sampleRate: 48000, numberOfChannels: 2 });
      RX.ts = 0;
    }
    try { RX.dec.decode(new EncodedAudioChunk({ type: 'key', timestamp: RX.ts, data: p })); RX.ts += 20000; } catch {}
  }
  function tocarAudio(a) {
    try {
      const ctx = RX.ctx, agora = ctx.currentTime;
      if (RX.prox > agora + RX.folga + 1.5) return; // ficou muito atrás do ao vivo: pula este pedaço
      if (RX.prox < agora + 0.03) {
        // faltou som no meio da música (a internet deu uma travada): passa a guardar mais som, até 2 s
        if (RX.prox > 0 && agora - RX.prox < 2) RX.folga = Math.min(2, RX.folga + 0.25);
        RX.prox = agora + RX.folga; // uma folga para não picotar
      }
      const n = a.numberOfFrames, ch = a.numberOfChannels;
      const buf = ctx.createBuffer(ch, n, a.sampleRate);
      for (let c = 0; c < ch; c++) { const arr = new Float32Array(n); a.copyTo(arr, { planeIndex: c, format: 'f32-planar' }); buf.copyToChannel(arr, c); }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(RX.ganho);
      src.start(RX.prox);
      RX.prox += buf.duration;
      RX.quadros++;
    } catch {} finally { a.close(); }
  }
  function ytMudo(m) { if (yt && ytPronto) { try { if (m) yt.mute(); else if (yt.isMuted()) yt.unMute(); } catch {} } }

  // faz os players daqui ficarem iguais ao alvo (ouvindo o som do dono, o Spotify daqui fica parado)
  function seguir(forcarPos) {
    somDono();
    // clipe do YouTube: cada um ouve o clipe no próprio navegador (o som que vem do dono fica mudo, senão sai em dobro)
    if (RX.ganho) RX.ganho.gain.value = alvo && alvo.src === 'yt' && !ytRuim.has(alvo.yt) ? 0 : 1;
    if (!alvo) { spPausar(); ytPausar(); return; }
    const i = ladoMusica(alvo.lado);
    if (i < 0) return;
    const doDono = ouvindoDono() || (souDono && somFora());
    if (alvo.src === 'yt' && !ytRuim.has(alvo.yt)) { spPausar(); ytSeguir(alvo, forcarPos); ytMudo(false); }
    else if (doDono) { ytPausar(); spPausar(); }
    else { ytPausar(); spSeguir('spotify:track:' + musicas[i].id, alvo, forcarPos); }
    renderPlayer();
  }

  // Spotify (o player pequeno no rodapé é quem toca; o site comanda)
  const SP = { ctrl: null, uri: '', pos: 0, dur: 0, tocando: false, andando: false, at: 0, novo: true, trocouEm: 0, seekEm: 0, vigia: null };
  let spApi = null;
  const spEspera = [];
  window.onSpotifyIframeApiReady = (a) => { spApi = a; spEspera.splice(0).forEach((f) => f(a)); };
  function spotifyApi() {
    return new Promise((resolve) => {
      if (spApi) return resolve(spApi);
      spEspera.push(resolve);
      if (!document.querySelector('script[data-spotify]')) document.head.append(el('script', { src: 'https://open.spotify.com/embed/iframe-api/v1', async: true, 'data-spotify': '1' }));
    });
  }
  function spCriar() {
    if (SP.criando) return;
    SP.criando = true;
    const primeira = ladoMusica(1) >= 0 ? ladoMusica(1) : 0;
    const uri = 'spotify:track:' + musicas[primeira].id;
    const pronto = (ctrl) => {
      SP.ctrl = ctrl;
      SP.uri = uri;
      ctrl.addListener('ready', () => { SP.pronto = true; seguir(true); });
      ctrl.addListener('playback_update', (e) => spAviso(e && e.data));
    };
    const holder = el('div');
    $('cm-sp').replaceChildren(holder);
    spotifyApi().then((a) => a.createController(holder, { uri, width: '100%', height: 80 }, pronto));
  }
  function spSeguir(uri, a, forcarPos) {
    if (!SP.ctrl) return spCriar();
    if (SP.uri !== uri) {
      SP.uri = uri; SP.novo = false; SP.trocouEm = performance.now();
      SP.pos = 0; SP.andando = false;
      SP.ctrl.loadUri(uri);
      if (a.tocando && somLiberado) { SP.ctrl.play(); if (forcarPos && esperado(a) > 3000) SP.retomar = esperado(a); spVigiar(); }
      return;
    }
    if (a.tocando && somLiberado) {
      if (!SP.tocando || !SP.andando) { (SP.pos > 1500 ? (SP.ctrl.resume || SP.ctrl.togglePlay) : SP.ctrl.play).call(SP.ctrl); spVigiar(); }
      if (forcarPos) { SP.ctrl.seek(esperado(a) / 1000); SP.seekEm = performance.now(); }
    } else if (SP.tocando) SP.ctrl.pause();
  }
  // se em 4 s não começar a andar, manda tocar de novo
  function spVigiar() {
    clearTimeout(SP.vigia);
    const deveTocar = () => alvo && alvo.tocando && alvo.src !== 'yt' && !SP.andando && SP.ctrl && somLiberado && !ouvindoDono();
    SP.vigia = setTimeout(() => {
      if (!deveTocar()) return;
      SP.ctrl.play();
      // continuou parado: o navegador barrou o som (quem acompanha precisa clicar de novo)
      SP.vigia = setTimeout(() => { if (deveTocar() && !souDono) { SP.parado = true; renderPlayer(); } }, 4000);
    }, 4000);
  }
  function spPausar() { if (SP.ctrl && SP.tocando) SP.ctrl.pause(); }
  function spAviso(d) {
    if (!d) return;
    const pos = d.position || 0;
    if (!SP.novo) { if (pos < 3000) SP.novo = true; else return; } // ainda é a música anterior
    if (SP.retomar && !d.isPaused && pos > 0) { const r = SP.retomar; SP.retomar = 0; if (r < (d.duration || Infinity) - 1500) { SP.ctrl.seek(r / 1000); SP.seekEm = performance.now(); return; } }
    const andando = !d.isPaused && pos > 0 && pos !== SP.pos;
    Object.assign(SP, { tocando: !d.isPaused, andando, pos, dur: d.duration || SP.dur, at: performance.now() });
    if (andando && SP.parado) { SP.parado = false; renderPlayer(); }
    // prévia de 30 s: o player não achou o login do Spotify neste navegador
    const i = alvo ? ladoMusica(alvo.lado) : -1;
    const previa = i >= 0 && d.duration && d.duration <= 31500 && musicas[i].d > 40;
    if (previa) avisoPrevia();
    // quem acompanha: saiu mais de 2,5 s do dono, pula para o lugar certo
    if (!souDono && !previa && alvo && alvo.tocando && alvo.src !== 'yt' && andando && performance.now() - SP.seekEm > 4000 && performance.now() - SP.trocouEm > 2500) {
      const quer = esperado(alvo);
      if (Math.abs(quer - pos) > 2500 && quer < (d.duration || Infinity) - 1000) { SP.ctrl.seek(quer / 1000); SP.seekEm = performance.now(); }
    }
    // pediram para parar, mas o Spotify continuou (ele segue tocando ao trocar de música)
    if (alvo && !alvo.tocando && !d.isPaused && SP.ctrl) SP.ctrl.pause();
    if (souDono && alvo && alvo.src !== 'yt' && andando) { alvo.pos = pos; alvo.em = Date.now(); }
  }

  // YouTube (clipe): o vídeo aparece em cima da capa de quem está tocando
  let yt = null, ytPronto = false, ytVid = '', ytCarga = null, ytEstado = -1, ytSeekEm = 0;
  const ytRuim = new Set(); // clipes que não tocam fora do YouTube: toca pelo Spotify
  function ytApi() {
    if (ytCarga) return ytCarga;
    ytCarga = new Promise((resolve) => {
      if (window.YT && window.YT.Player) return resolve(window.YT);
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => { if (prev) prev(); resolve(window.YT); };
      document.head.append(el('script', { src: 'https://www.youtube.com/iframe_api' }));
    });
    return ytCarga;
  }
  function ytSeguir(a, forcarPos) {
    $('cm-video').hidden = false;
    $('cm-video').dataset.lado = String(a.lado);
    encaixarClipe();
    if (!yt) {
      ytApi().then((Y) => {
        if (yt) return;
        yt = new Y.Player('cm-yt', {
          width: 1280, height: 720,
          playerVars: { autoplay: 0, controls: 0, rel: 0, playsinline: 1, modestbranding: 1, iv_load_policy: 3, disablekb: 1 },
          events: {
            onReady: () => { ytPronto = true; seguir(); },
            onStateChange: (e) => { ytEstado = e.data; },
            onError: () => { if (ytVid) ytRuim.add(ytVid); ytVid = ''; seguir(); if (souDono && pub.tocando && pub.tocando.src === 'yt') { pub.tocando = Object.assign({}, pub.tocando, { src: 'sp', yt: '' }); alvo.src = 'sp'; enviarEstado(); } }
          }
        });
      });
      return;
    }
    if (!ytPronto) return;
    const quer = esperado(a) / 1000;
    if (ytVid !== a.yt) {
      ytVid = a.yt;
      if (a.tocando && somLiberado) yt.loadVideoById({ videoId: a.yt, startSeconds: quer }); else yt.cueVideoById({ videoId: a.yt, startSeconds: quer });
      return;
    }
    if (a.tocando && somLiberado) {
      if (ytEstado !== 1 && ytEstado !== 3) yt.playVideo();
      if (forcarPos) { yt.seekTo(quer, true); ytSeekEm = performance.now(); }
    } else if (ytEstado === 1) yt.pauseVideo();
  }
  function ytPausar() {
    $('cm-video').hidden = true;
    encaixarClipe();
    if (yt && ytPronto && (ytEstado === 1 || ytEstado === 3)) yt.pauseVideo();
  }
  // quem acompanha: confere o tempo do clipe a cada segundo
  setInterval(() => {
    if (souDono || !alvo || alvo.src !== 'yt' || !alvo.tocando || !yt || !ytPronto || ytVid !== alvo.yt || ytEstado !== 1) return;
    if (performance.now() - ytSeekEm < 4000) return;
    const quer = esperado(alvo) / 1000, tem = yt.getCurrentTime();
    if (Math.abs(quer - tem) > 2.5) { yt.seekTo(quer, true); ytSeekEm = performance.now(); }
  }, 1000);

  // clipe da música (só o dono procura: a busca gasta a cota do YouTube; quem acompanha recebe o id)
  let clipLiberado = false;
  const clipHdr = () => { try { const k = localStorage.getItem(CLIP_CHAVE); return k ? { 'X-Clipe-Chave': k } : {}; } catch { return {}; } };
  const clipes = new Map();
  async function clipeDe(i) {
    if (clipes.has(i)) return clipes.get(i);
    const m = musicas[i];
    if (typeof m.y === 'string') { clipes.set(i, m.y); return m.y; } // já veio na lista (pré-carregado): não gasta busca
    try {
      const r = await fetch('/api/clipe?' + new URLSearchParams({ artista: m.a.split(',')[0], faixa: m.t, dur: String(m.d), v: '4' }), { headers: clipHdr() });
      const j = r.ok ? await r.json() : {};
      clipes.set(i, j.id || '');
    } catch { return ''; }
    return clipes.get(i);
  }

  // ---------- letra e tradução (LRCLIB e o tradutor do site) ----------
  const letras = new Map(); // música -> { lines, id, tr }
  const trOn = () => setting('cm-traduzir', true);
  async function letraDe(i) {
    if (letras.has(i)) return letras.get(i);
    const L = { lines: [], id: null, tr: undefined };
    letras.set(i, L);
    const m = musicas[i], artista = m.a.split(',')[0].trim();
    const get = async (path) => { try { const r = await fetch('https://lrclib.net/api/' + path); return r.ok ? r.json() : null; } catch { return null; } };
    let r = await get('get?' + new URLSearchParams({ artist_name: artista, track_name: m.t, duration: String(m.d) }));
    if (!r || !r.syncedLyrics) {
      const limpo = m.t.replace(/\s*[([][^)\]]*[)\]]/g, '').replace(/\s+-\s+.*$/, '').trim() || m.t;
      const lista = await get('search?' + new URLSearchParams({ track_name: limpo, artist_name: artista }));
      if (Array.isArray(lista)) r = lista.filter((x) => x.syncedLyrics && Math.abs((x.duration || 0) - m.d) <= 6).sort((x, y) => Math.abs(x.duration - m.d) - Math.abs(y.duration - m.d))[0] || r;
    }
    String((r && r.syncedLyrics) || '').split(/\r?\n/).forEach((row) => {
      row = row.replace(/^\[(\d+):(\d+):(\d+)\]/, '[$1:$2.$3]'); // algumas letras do LRCLIB vêm com [mm:ss:cc]
      const x = row.match(/^\[(\d+):(\d+(?:\.\d+)?)\](.*)$/);
      if (x) L.lines.push({ t: (Number(x[1]) * 60 + Number(x[2])) * 1000, text: x[3].trim() });
    });
    L.id = r && r.syncedLyrics ? r.id : null;
    if (L.id && trOn()) traduzir(L);
    return L;
  }
  async function traduzir(L) {
    if (L.tr !== undefined || !L.id || !L.lines.length) return;
    L.tr = null;
    try {
      const r = await fetch('/api/traduzir-letra?' + new URLSearchParams({ id: L.id, album: '', ano: EDICOES[ed].ano, genero: '', v: 'g3' }));
      const j = r.ok ? await r.json() : {};
      L.tr = Array.isArray(j.lines) && j.lines.length === L.lines.length && j.lines.some((x) => x) ? j.lines : false;
    } catch { L.tr = undefined; }
    letraKey = '';
  }
  // as duas músicas do confronto (e as do próximo) já vão sendo preparadas
  function prepararLetras() {
    for (const lado of [1, 2]) { const i = ladoMusica(lado); if (i >= 0) letraDe(i); }
  }
  let letraKey = '';
  function renderLetra() {
    const box = $('cm-letra');
    const i = alvo ? ladoMusica(alvo.lado) : -1;
    const L = i >= 0 ? letras.get(i) : null;
    // com o clipe, a letra só aparece se o vídeo tiver a mesma duração da música (senão sai fora do tempo)
    const offClip = alvo && alvo.src === 'yt' && !ytRuim.has(alvo.yt) && yt && ytPronto && Math.abs((yt.getDuration() || 0) - musicas[i].d) > 3;
    if (!L || !L.lines.length || offClip || !alvo) { if (!box.hidden) { box.hidden = true; letraKey = ''; } return; }
    box.hidden = false;
    box.dataset.lado = String(alvo.lado);
    const pos = posAgora() + 250;
    let k = -1;
    for (let j = 0; j < L.lines.length && L.lines[j].t <= pos; j++) k = j;
    const tr = trOn() && Array.isArray(L.tr) ? L.tr : null;
    const key = i + ':' + k + (tr ? ':t' : '');
    if (key === letraKey) return;
    letraKey = key;
    const linha = (j, cls) => { const x = j >= 0 && L.lines[j]; return el('p', { class: 'aa-ly ' + cls + (x && !x.text ? ' wait' : ''), text: !x ? '' : x.text || '♪ ♪ ♪' }); };
    if (k < 0) return box.replaceChildren(el('p', { class: 'aa-ly cur wait', text: '♪ ♪ ♪' }), linha(0, 'next'));
    const t = tr && L.lines[k].text && tr[k] && Kit.norm(tr[k]) !== Kit.norm(L.lines[k].text) ? tr[k] : '';
    if (!t) return box.replaceChildren(linha(k, 'cur'), linha(k + 1, 'next'));
    box.replaceChildren(el('p', { class: 'aa-ly tr', text: t }), el('p', { class: 'aa-ly orig', text: L.lines[k].text }));
  }

  // ---------- tela ----------
  function view(name) {
    $('setup').hidden = name !== 'setup';
    $('play').hidden = name !== 'play';
    document.body.classList.toggle('cm-jogando', name === 'play'); // jogando: tela cheia, sem o topo do site
    if (name === 'play') { spCriar(); prepararLetras(); render(); }
    if (name === 'setup') { if (souDono && somVivo()) desligarSom(); renderSetup(); }
  }
  function note(text, warn) {
    const n = $('cm-note');
    if (!n) return;
    delete n.dataset.previa;
    n.textContent = text || '';
    n.classList.toggle('error', !!warn);
  }
  // ---------- cookies (o Spotify só toca a prévia sem ver o login) ----------
  const COOKIE_KEY = Kit.COOKIES_OK; // o mesmo do Avaliar álbum: liberou lá, não pergunta aqui
  // antes de criar, entrar ou continuar: o aviso (o Spotify só mostra que é prévia depois de tocar)
  function antesDeComecar(seguir) { if (load(COOKIE_KEY, false)) seguir(); else pedirCookies(seguir); }
  function pedirCookies(seguir) {
    const d = $('cm-cookies');
    $('cm-cookies-steps').replaceChildren(Kit.cookieSteps());
    d.querySelectorAll('.aa-dlg-btns [value="ok"], .aa-dlg-btns [value="mesmo"]').forEach((b) => { b.hidden = !seguir; });
    d.querySelector('.aa-dlg-btns [value=""]').textContent = seguir ? 'Cancelar' : 'Fechar';
    d.onclose = () => {
      if (!seguir) return;
      if (d.returnValue === 'ok') save(COOKIE_KEY, true);
      if (d.returnValue === 'ok' || d.returnValue === 'mesmo') seguir();
    };
    d.returnValue = '';
    d.showModal();
  }
  // tocando a prévia: avisa com o botão do passo a passo (uma vez; na próxima vez pergunta de novo antes de começar)
  function avisoPrevia() {
    const n = $('cm-note');
    if (!n || n.dataset.previa) return;
    save(COOKIE_KEY, false);
    n.dataset.previa = '1';
    n.classList.add('error');
    n.replaceChildren(el('strong', { text: '⚠ O Spotify está tocando só a prévia de 30 s (o navegador escondeu o seu login). ' }), btn('Ver como liberar', 'link-btn', () => pedirCookies(null)));
  }

  const btn = (text, cls, fn, extra) => { const b = el('button', Object.assign({ type: 'button', class: cls, text }, extra)); b.addEventListener('click', fn); return b; };

  // chamado a cada foto nova da sala
  let ultimoTocando = '', ultimoJogo = -2, ultimaVotacao = '', ultimoSom = null, perguntouCookies = false;
  function aoMudarSala() {
    if (!souDono) {
      const s = ouvindoDono();
      if (s !== ultimoSom) { ultimoSom = s; if (s && $('cm-note').dataset.previa) note(''); seguir(true); } // ouvindo o dono, a prévia daqui não importa
      // ouvindo pelo próprio Spotify: o aviso dos cookies (uma vez; com o som do dono não precisa)
      if (!perguntouCookies && snap) { perguntouCookies = true; if (!s && !load(COOKIE_KEY, false)) pedirCookies(() => {}); }
    }
    const jogo = jogoAtual();
    if (jogo !== ultimoJogo) { ultimoJogo = jogo; if (!souDono) { alvo = null; spPausar(); ytPausar(); } prepararLetras(); }
    if (pub.votacao !== ultimaVotacao) {
      if (pub.votacao === 'fechada') fechouVi = Date.now();
      // o dono recarregou no meio da votação do chat: a contagem do chat deste confronto recomeça (igual no servidor)
      if (pub.votacao === 'antes' && (ultimaVotacao === 'aberta' || ultimaVotacao === 'fechada') && contJogo === jogoAtual()) { cont = new Map(); chatSujo = false; }
      ultimaVotacao = pub.votacao;
    }
    if (!souDono) {
      const t = pub.tocando;
      const chave = t ? [t.lado, t.src, t.yt, t.tocando, t.pos, t.em].join('|') : '';
      if (chave !== ultimoTocando) {
        const mudouMusica = !alvo || !t || alvo.lado !== t.lado || alvo.src !== t.src || alvo.yt !== t.yt;
        const pulou = alvo && t && Math.abs(esperado(alvoDoPub(t)) - esperado(alvo)) > 2500;
        ultimoTocando = chave;
        alvo = alvoDoPub(t);
        seguir(!mudouMusica && pulou);
      }
    }
    render();
  }

  function cardMusica(box, lado) {
    const i = ladoMusica(lado);
    const m = i >= 0 ? musicas[i] : null;
    const tocandoAqui = alvo && alvo.lado === lado && alvo.tocando;
    const p = snap && snap.placar && snap.pub && snap.pub.jogo === jogoAtual() ? snap.placar : null;
    const revelado = pub.votacao === 'revelado';
    const venceu = revelado && pub.escolha === lado, perdeu = revelado && pub.escolha && pub.escolha !== lado;
    box.classList.toggle('tocando', !!tocandoAqui);
    box.classList.toggle('venceu', !!venceu);
    box.classList.toggle('perdeu', !!perdeu);
    const k = [i, venceu].join('|');
    if (box.dataset.k !== k) {
      box.dataset.k = k;
      const fundo = m && m.c ? 'background-image:url("' + m.c.replace(/["\\]/g, '') + '")' : null;
      box.replaceChildren(
        el('header', { class: 'cm-head' }, [
          el('span', { class: 'cm-num', 'aria-hidden': 'true', text: String(lado) }),
          el('div', { class: 'cm-head-t' }, [
            el('h2', { class: 'cm-titulo', text: m ? m.t : '—' }),
            el('p', { class: 'cm-artista', text: m ? m.a : '' })
          ]),
          el('span', { class: 'cm-eq', 'aria-hidden': 'true' }, [el('i'), el('i'), el('i'), el('i')])
        ]),
        el('div', { class: 'cm-media' }, [
          // capa = encarte; o disco sai de trás dela (para o meio) e gira enquanto a música toca
          el('div', { class: 'cm-art' }, [
            el('i', { class: 'cm-halo', 'aria-hidden': 'true', style: fundo }),
            el('div', { class: 'cm-disc', 'aria-hidden': 'true' }, [el('i', { style: fundo })]),
            m ? el('img', { class: 'cm-capa', src: m.c, alt: '' }) : el('div', { class: 'cm-capa vazia' }),
            venceu ? el('span', { class: 'cm-selo', text: '✓ Passou' }) : null
          ])
        ]),
        el('div', { class: 'cm-meter' }, [el('span', { class: 'cm-lab', text: 'Chat de todos' }), el('b', { text: '–' }), el('small'), el('i', {}, [el('u')])])
      );
    }
    // porcentagem do chat de todos (ao vivo)
    const c = p ? (lado === 1 ? p.c1 : p.c2) : 0, tot = p ? p.c1 + p.c2 : 0;
    const v = tot ? Math.round((c / tot) * 100) : 0;
    const meter = box.querySelector('.cm-meter');
    meter.classList.toggle('tem', !!tot);
    meter.querySelector('u').style.transform = 'scaleX(' + (v / 100) + ')';
    meter.querySelector('b').textContent = tot ? v + '%' : '–';
    meter.querySelector('small').textContent = tot ? c + (c === 1 ? ' voto' : ' votos') : 'manda ' + lado + ' no chat';
  }

  // clipe: o vídeo fica por cima da área da capa de quem está tocando, no tamanho 16:9 que cabe dentro dela
  // (medido aqui, porque o vídeo não pode mudar de lugar no HTML sem recarregar)
  function encaixarClipe() {
    const v = $('cm-video'), arena = $('cm-arena');
    const lado = v.hidden ? 0 : Number(v.dataset.lado);
    // a música do clipe fica com quase todo o espaço; a outra vira uma coluna estreita
    if (lado) { if (arena.dataset.clip !== String(lado)) arena.dataset.clip = String(lado); } else if (arena.dataset.clip) delete arena.dataset.clip;
    for (const l of [1, 2]) {
      $('cm-c' + l).classList.toggle('clip', l === lado);
      $('cm-c' + l).classList.toggle('mini', !!lado && l !== lado);
    }
    if (!lado) return;
    const media = $('cm-c' + lado).querySelector('.cm-media');
    if (!media) return;
    const a = $('cm-arena').getBoundingClientRect(), r = media.getBoundingClientRect();
    let w = r.width, h = (w * 9) / 16;
    if (h > r.height) { h = r.height; w = (h * 16) / 9; }
    v.style.left = (r.left - a.left + (r.width - w) / 2).toFixed(1) + 'px';
    v.style.top = (r.top - a.top + (r.height - h) / 2).toFixed(1) + 'px';
    v.style.width = w.toFixed(1) + 'px';
    v.style.height = h.toFixed(1) + 'px';
  }
  if (window.ResizeObserver) {
    const ro = new ResizeObserver(() => encaixarClipe());
    for (const id of ['cm-arena', 'cm-c1', 'cm-c2']) ro.observe(document.getElementById(id));
  }

  // topo: as fases (8 ou 7, conforme a edição), a da vez com o andamento dela
  function renderSegs(g, fim) {
    const ol = $('cm-segs');
    if (ol.children.length !== FASE_CURTA.length) ol.replaceChildren(...FASE_CURTA.map((t) => el('li', { text: t })));
    const r = fim ? FASE_CURTA.length : faseDe(Math.max(0, g));
    [...ol.children].forEach((li, j) => {
      li.className = j < r ? 'feito' : j === r ? 'now' : '';
      li.style.setProperty('--f', j === r ? String((g - INICIO[r]) / JOGOS[r]) : '');
    });
  }
  // fundo: as duas capas bem desfocadas, uma de cada lado
  let fundoK = '';
  function renderFundo() {
    const a = ladoMusica(1), b = ladoMusica(2);
    const k = a + '|' + b;
    if (k === fundoK) return;
    fundoK = k;
    const url = (i) => (i >= 0 && musicas[i].c ? 'url("' + musicas[i].c.replace(/["\\]/g, '') + '")' : 'none');
    $('cm-bg1').style.backgroundImage = url(a);
    $('cm-bg2').style.backgroundImage = url(b);
  }

  function render() {
    if ($('play').hidden) return;
    const g = jogoAtual();
    const fim = pub.votacao === 'fim' || g >= TOTAL;
    const r = g >= 0 && g < TOTAL ? faseDe(g) : JOGOS.length - 1;
    $('cm-fase').textContent = fim ? 'Fim da Copa' : FASES[r];
    $('cm-jogo').textContent = fim || g < 0 ? '' : JOGOS[r] > 1 ? 'Confronto ' + (g - INICIO[r] + 1) + ' de ' + JOGOS[r] : 'Valendo a taça';
    $('cm-salatag').textContent = [fim || g < 0 ? '' : 'Jogo ' + (g + 1) + ' de ' + TOTAL, sala ? 'Sala ' + sala : ''].filter(Boolean).join(' · ');
    $('cm-screen').classList.toggle('fim', fim);
    renderSegs(g, fim);
    if (fim) { renderFinal(); renderStatus(); renderStreamers(); renderAcoes(); return; }
    $('cm-final').hidden = true;
    renderFundo();
    cardMusica($('cm-c1'), 1);
    cardMusica($('cm-c2'), 2);
    encaixarClipe();
    renderStatus();
    renderStreamers();
    renderAcoes();
    renderVotoBtns();
    renderPessoas();
    renderPlayer();
  }

  function renderStatus() {
    const p = snap && snap.placar && snap.pub && snap.pub.jogo === jogoAtual() ? snap.placar : null;
    const s = $('cm-status');
    let t = '';
    const chatTxt = (q) => (q.chat ? 'o chat foi na ' + q.chat + ' (' + pct(q.chat === 1 ? q.c1 : q.c2, q.chat === 1 ? q.c2 : q.c1) + '%)' : q.c1 + q.c2 ? 'o chat empatou' : 'o chat não votou');
    // quantos streamers já votaram (o voto em si só aparece na revelação)
    const sts = p ? p.streamers : [];
    const votaram = sts.length ? ' ' + sts.filter((x) => x.votou).length + ' de ' + sts.length + (sts.some((x) => x.pessoa) ? '' : ' streamers') + ' já votaram.' : '';
    if (pub.votacao === 'antes') t = 'Ouçam as duas: a votação do chat abre já, já.' + votaram;
    else if (pub.votacao === 'aberta') { const f = faltaChat(); t = 'Chat, mande 1 ou 2!' + (f ? ' Fecha em ' + f + ' s.' : ''); }
    else if (pub.votacao === 'fechada') t = apurando ? 'Fechando a votação do chat…' : p ? chatTxt(p).replace(/^o/, 'O') + '. Agora é com os streamers.' : 'Chat fechado.';
    else if (pub.votacao === 'revelado') {
      if (apurando || !p || !p.revelado) t = 'Revelando os votos…';
      else {
        const placar = p.v1 + ' × ' + p.v2;
        t = pub.escolha ? 'Passou a ' + pub.escolha + ' (' + placar + '), ' + chatTxt(p) + '.' : 'Empate (' + placar + '), ' + chatTxt(p) + '. ' + (souDono ? 'Escolha quem passa.' : 'O dono da sala escolhe quem passa.');
        const res = souDono && copa.res[copa.jogo];
        if (res && res.desempate) t += ' Desempate do dono.';
      }
    } else if (pub.votacao === 'fim') t = 'Fim da Copa!';
    if (s.textContent !== t) s.textContent = t;
    s.dataset.votacao = pub.votacao;
    const vst = $('cm-vst');
    const falta = faltaChat();
    const selo = pub.votacao === 'aberta' && falta ? 'Chat aberto · ' + mmss(falta * 1000) : { antes: 'Esperando', aberta: 'Chat aberto', fechada: 'Chat fechado', revelado: 'Resultado', fim: 'Fim' }[pub.votacao] || '';
    vst.classList.toggle('acabando', pub.votacao === 'aberta' && falta > 0 && falta <= 10);
    if (vst.textContent !== selo) vst.textContent = selo;
    vst.dataset.v = pub.votacao;
  }

  function renderStreamers() {
    const ul = $('cm-streamers');
    const p = snap && snap.placar;
    if (!p) { ul.replaceChildren(); return; }
    const chatFechou = pub.votacao === 'fechada' || pub.votacao === 'revelado';
    const revelado = pub.votacao === 'revelado' && p.revelado;
    const chatTot = p.c1 + p.c2;
    const itens = [el('li', { class: 'cm-st chat' + (p.chat && chatFechou ? ' v' + p.chat : '') }, [
      el('span', { class: 'cm-st-n', text: 'Chat de todos' }),
      el('span', { class: 'cm-st-v', text: chatFechou ? (p.chat ? '→ ' + p.chat : '—') : chatTot ? chatTot + ' votos' : '' })
    ])];
    for (const s of p.streamers) {
      // os votos dos streamers só aparecem na revelação (para um não ir atrás do outro)
      const txt = revelado ? (s.meu ? '→ ' + s.meu : '—') : s.votou ? '✓ votou' : '…';
      const li = el('li', { class: 'cm-st' + (s.on ? '' : ' off') + (s.dono ? ' dono' : '') + (revelado && s.meu ? ' v' + s.meu : '') + (!revelado && s.votou ? ' votou' : '') }, [
        el('span', { class: 'cm-st-n', text: (s.pessoa ? '🏠 ' : '') + s.canal + (s.dono ? ' ★' : '') }),
        el('span', { class: 'cm-st-v', text: txt })
      ]);
      if (souDono && s.pessoa) li.append(btn('×', 'cm-st-x', () => removerPessoa(s.canal), { title: 'Tirar da sala', 'aria-label': 'Tirar ' + s.canal + ' da sala' }));
      else if (souDono && !s.dono) li.append(btn('×', 'cm-st-x', () => { if (confirm('Tirar ' + s.canal + ' da sala?')) api('/' + sala + '/remover', { headers: { 'X-Dono': copa.dono }, json: { sid: s.sid } }).catch(() => {}); }, { title: 'Tirar da sala', 'aria-label': 'Tirar ' + s.canal + ' da sala' }));
      itens.push(li);
    }
    ul.replaceChildren(...itens);
  }

  function renderVotoBtns() {
    const pode = podeVotar() && !!eu;
    for (const v of [1, 2]) {
      const b = $('cm-voto' + v);
      b.disabled = !pode;
      b.classList.toggle('on', meuVoto === v && contJogo === jogoAtual());
      b.setAttribute('aria-pressed', String(meuVoto === v && contJogo === jogoAtual()));
    }
  }

  function renderAcoes() {
    const box = $('cm-acoes');
    const k = [souDono, pub.votacao, pub.escolha, !!apurando, jogoAtual()].join('|');
    if (box.dataset.k === k) return;
    box.dataset.k = k;
    if (!souDono) { box.replaceChildren(el('small', { class: 'cm-seguindo', text: 'O dono da sala abre o chat e revela o resultado. Seu voto pode mudar até a revelação.' })); return; }
    const a = [];
    const v = pub.votacao;
    if (v === 'antes') a.push(btn('Abrir votação do chat', 'btn', abrirVotacao), seletorTempo(), btn('Revelar sem o chat', 'btn btn-ghost', revelar, { title: 'Decide só com o voto dos streamers: o chat não vota neste confronto' }));
    if (v === 'aberta') a.push(btn('✓ Fechar agora', 'btn', encerrarVotacao, { title: 'O chat fecha sozinho quando o tempo acabar' }));
    if (v === 'fechada') {
      a.push(btn(apurando ? 'Fechando o chat…' : 'Revelar resultado', 'btn btn-live', revelar, { disabled: !!apurando }));
      if (!apurando) a.push(btn('Reabrir o chat', 'btn btn-ghost', abrirVotacao), seletorTempo());
    }
    if (v === 'revelado' && apurando) a.push(btn('Revelando…', 'btn', () => {}, { disabled: true }));
    if (v === 'revelado' && !apurando) {
      if (!pub.escolha) { a.push(btn('Passa a 1', 'btn', () => escolher(1)), btn('Passa a 2', 'btn', () => escolher(2))); }
      else a.push(btn(copa.jogo >= TOTAL - 1 ? 'Ver a campeã →' : 'Próximo confronto →', 'btn btn-live', proximo));
      a.push(btn('Desfazer', 'btn btn-ghost', refazer, { title: 'Volta antes da revelação: os streamers podem mudar o voto' }));
    }
    if (copa.jogo > 0 && pub.votacao !== 'aberta') a.push(btn('↶ Voltar um', 'btn btn-ghost', voltarUm));
    box.replaceChildren(...a);
  }

  function renderPlayer() {
    const box = $('cm-player');
    if (!box) return;
    if (!box.firstChild) {
      box.append(
        el('div', { class: 'cm-lados', id: 'cm-lados' }, [btn('▶ 1', 'cm-lado', () => tocarLado(1), { id: 'cm-t1', title: 'Tocar a música 1 do começo' }), btn('▶ 2', 'cm-lado', () => tocarLado(2), { id: 'cm-t2', title: 'Tocar a música 2 do começo' })]),
        btn('▶', 'aa-pl-btn aa-pl-play cm-play', pausarOuTocar, { id: 'cm-play', 'aria-label': 'Tocar' }),
        el('div', { class: 'cm-pl-info' }, [el('small', { id: 'cm-pl-src' }), el('strong', { id: 'cm-pl-t' })]),
        el('div', { class: 'aa-pl-time' }, [el('span', { id: 'cm-pl-pos', text: '0:00' }), el('div', { class: 'aa-pl-seek', id: 'cm-seek', role: 'slider', 'aria-label': 'Posição na música', tabindex: '0' }, [el('i'), el('b')]), el('span', { id: 'cm-pl-dur', text: '0:00' })])
      );
      $('cm-seek').addEventListener('click', (e) => { if (!souDono || !alvo) return; const r = $('cm-seek').getBoundingClientRect(); const i = ladoMusica(alvo.lado); irPara(((e.clientX - r.left) / r.width) * musicas[i].d * 1000); });
    }
    $('cm-lados').hidden = !souDono || pub.votacao === 'fim';
    for (const l of [1, 2]) $('cm-t' + l).classList.toggle('on', !!(alvo && alvo.lado === l));
    const i = alvo ? ladoMusica(alvo.lado) : -1;
    const dur = i >= 0 ? musicas[i].d * 1000 : 0, pos = alvo ? Math.min(dur, posAgora()) : 0;
    const on = !!(alvo && alvo.tocando);
    const play = $('cm-play');
    // quem acompanha: o botão só serve para liberar o som (o navegador pede um clique)
    play.textContent = !souDono ? (somLiberado ? '🔊' : '🔈') : on ? '⏸' : '▶';
    play.setAttribute('aria-label', !souDono ? 'Ouvir junto' : on ? 'Pausar' : 'Tocar');
    const doDono = ouvindoDono();
    const pedeClique = !souDono && !!alvo && alvo.tocando && (!somLiberado || (doDono ? !RX.ctx || RX.ctx.state !== 'running' : !!SP.parado));
    play.classList.toggle('call', pedeClique);
    $('cm-ouvir').hidden = !pedeClique;
    $('cm-pl-src').textContent = !souDono && !somLiberado ? 'Clique no 🔈 para ouvir junto' : pedeClique ? 'O navegador barrou o som: clique para ouvir' : doDono && alvo && !(alvo.src === 'yt' && !ytRuim.has(alvo.yt)) ? (performance.now() - RX.ultimo < 3000 ? 'Som do dono · música ' + alvo.lado : 'Esperando o som do dono… · música ' + alvo.lado) : !alvo ? 'Nada tocando' : alvo.src === 'yt' && !ytRuim.has(alvo.yt) ? 'Clipe do YouTube · música ' + alvo.lado : 'Spotify · música ' + alvo.lado;
    $('cm-pl-t').textContent = i >= 0 ? musicas[i].t : '';
    $('cm-pl-pos').textContent = mmss(pos);
    $('cm-pl-dur').textContent = mmss(dur);
    const f = dur ? Math.min(100, (pos / dur) * 100) : 0;
    $('cm-seek').firstChild.style.width = f + '%';
    $('cm-seek').lastChild.style.left = f + '%';
    $('cm-seek').classList.toggle('travado', !souDono);
  }
  // dono: a música que já está tocando pausa/continua; a outra começa do início
  function tocarLado(lado) { if (alvo && alvo.lado === lado) pausarOuTocar(); else tocar(lado); }
  function liberarSom() { somLiberado = true; SP.parado = false; if (RX.ctx) RX.ctx.resume().catch(() => {}); seguir(); renderPlayer(); }
  // o navegador só deixa tocar som depois de um clique na página: qualquer clique serve (o de Entrar, o de votar...),
  // para quem acompanha não ficar sem som só porque não achou o 🔈
  function cliqueLibera(e) {
    if (RX.ctx && RX.ctx.state === 'suspended') RX.ctx.resume().catch(() => {});
    if (somLiberado || (e.target && e.target.closest && e.target.closest('#cm-play, #cm-ouvir'))) return;
    somLiberado = true;
    if (alvo) seguir(); else renderPlayer();
  }
  document.addEventListener('pointerdown', cliqueLibera, true);
  document.addEventListener('keydown', cliqueLibera, true);

  function renderFinal() {
    const box = $('cm-final');
    box.hidden = false;
    const c = chaveAtual();
    if (!c) return;
    const F = TOTAL - 1; // a final
    const campea = musicaDe(F, c.venc[F] || 1, c.ordem, c.venc);
    const vice = musicaDe(F, c.venc[F] === 1 ? 2 : 1, c.ordem, c.venc);
    const semis = [F - 2, F - 1].map((g) => musicaDe(g, c.venc[g] === 1 ? 2 : 1, c.ordem, c.venc));
    const m = (i) => musicas[i] || { t: '—', a: '', c: '' };
    const k = 'fim|' + campea;
    if (box.dataset.k === k) return;
    box.dataset.k = k;
    box.replaceChildren(
      el('div', { class: 'cm-campea' }, [
        el('div', { class: 'cm-campea-art' }, [
          el('i', { class: 'cm-halo', 'aria-hidden': 'true', style: m(campea).c ? 'background-image:url("' + m(campea).c.replace(/["\\]/g, '') + '")' : null }),
          el('img', { src: m(campea).c, alt: '' })
        ]),
        el('div', {}, [el('small', { text: '🏆 Campeã da Copa do Mundo das Músicas ' + EDICOES[ed].ano }), el('strong', { text: m(campea).t }), el('span', { text: m(campea).a })])
      ]),
      el('ol', { class: 'cm-podio' }, [
        el('li', {}, [el('small', { text: 'Vice' }), el('strong', { text: m(vice).t }), el('span', { text: m(vice).a })]),
        ...semis.map((s) => el('li', {}, [el('small', { text: 'Semifinal' }), el('strong', { text: m(s).t }), el('span', { text: m(s).a })]))
      ])
    );
  }

  // a chave inteira, fase por fase
  let faseVista = -1;
  function renderChave() {
    const c = chaveAtual();
    if (!c) return;
    const g = Math.min(TOTAL - 1, Math.max(0, jogoAtual()));
    if (faseVista >= FASES.length) faseVista = -1;
    if (faseVista < 0) faseVista = faseDe(g);
    $('cm-chave-tabs').replaceChildren(...FASES.map((f, r) => btn(f, 'cm-tab' + (r === faseVista ? ' on' : ''), () => { faseVista = r; renderChave(); }, { role: 'tab', 'aria-selected': String(r === faseVista) })));
    const res = souDono ? copa.res : {};
    const itens = [];
    for (let k = 0; k < JOGOS[faseVista]; k++) {
      const j = INICIO[faseVista] + k;
      const a = musicaDe(j, 1, c.ordem, c.venc), b = musicaDe(j, 2, c.ordem, c.venc), v = c.venc[j];
      const lado = (i, n) => el('span', { class: 'cm-ch-m' + (v === n ? ' v' : v ? ' x' : '') }, [i >= 0 ? el('img', { src: musicas[i].c, alt: '', loading: 'lazy' }) : null, el('span', { text: i >= 0 ? musicas[i].t + ' · ' + musicas[i].a : 'a definir' })]);
      const r = res[j];
      itens.push(el('li', { class: 'cm-ch-jogo' + (j === jogoAtual() ? ' atual' : '') }, [
        el('small', { text: '#' + (k + 1) + (r && r.c1 + r.c2 ? ' · chat ' + pct(r.c1, r.c2) + '% × ' + pct(r.c2, r.c1) + '%' : '') }),
        lado(a, 1), lado(b, 2)
      ]));
    }
    $('cm-chave-lista').replaceChildren(...itens);
  }

  // ---------- tela inicial ----------
  function renderSetup() {
    const salvo = load(KEY, null);
    const box = $('cm-retomar');
    if (salvo && salvo.sala && Array.isArray(salvo.ordem)) {
      const E = EDICOES[edDe(salvo.ed)], es = estrutura(E.n), tot = E.n - 1;
      const g = Math.min(tot, salvo.jogo || 0);
      box.hidden = false;
      box.replaceChildren(
        el('h2', { class: 'cm-h', text: 'Sua Copa ' + E.ano + ' em andamento' }),
        el('p', { class: 'note', text: 'Sala ' + salvo.sala + ' · ' + (g >= tot ? 'terminou' : es.FASES[faseDe(g, es.INICIO)] + ', confronto ' + (g + 1) + ' de ' + tot) }),
        el('div', { class: 'cm-retomar-btns' }, [
          btn('Continuar a Copa', 'btn', () => antesDeComecar(() => { copa = salvo; abrirComoDono(); })),
          btn('Descartar', 'btn btn-ghost', () => { if (confirm('Descartar essa Copa? A chave e os resultados somem.')) { localStorage.removeItem(KEY); renderSetup(); } })
        ])
      );
    } else box.hidden = true;
    $('cm-criar').textContent = salvo ? 'Criar outra sala (a de cima é descartada)' : 'Criar sala e sortear a chave';
  }
  // a edição escolhida para a sala nova: a lista aparece embaixo
  function mostrarEdicao(e) {
    const E = EDICOES[edDe(e)];
    $('cm-lede-lista').textContent = E.lista[0].toUpperCase() + E.lista.slice(1);
    $('cm-lista-t').textContent = 'Ver as ' + E.n + ' músicas de ' + E.ano;
    carregarLista(e).then((j) => {
      if (edDe(setting('cm-edicao', '2026')) !== edDe(e)) return;
      $('cm-lista-fonte').textContent = 'Fonte: ' + j.fonte + '. Atualizada em ' + j.geradoEm.split('-').reverse().join('/') + '.';
      renderLista(j.musicas);
    }).catch(() => { $('cm-lista-fonte').textContent = 'Não deu para carregar a lista.'; });
  }
  function renderLista(lista) {
    $('cm-lista').replaceChildren(...(lista || musicas).map((m) => el('li', {}, [el('img', { src: m.c, alt: '', loading: 'lazy' }), el('span', {}, [el('strong', { text: m.t }), el('small', { text: m.a + (m.br ? ' · 🇧🇷' : '') })])])));
  }

  function init() {
    // link especial do clipe (?clipe=chave), como no Avaliar álbum; e o convite (?sala=…&convite=…)
    const u = new URL(location.href);
    const ch = u.searchParams.get('clipe');
    if (ch) { try { localStorage.setItem(CLIP_CHAVE, ch); } catch { /* nada */ } }
    const salaUrl = String(u.searchParams.get('sala') || '').toUpperCase(), conviteUrl = u.searchParams.get('convite') || '';
    if (ch || conviteUrl) {
      // tira as chaves do endereço (para não aparecerem na live); a sala fica, para recarregar a página
      u.searchParams.delete('clipe'); u.searchParams.delete('convite');
      history.replaceState(history.state, '', u.pathname + u.search + u.hash);
    }
    fetch('/api/clipe/status', { headers: clipHdr() }).then((r) => r.json()).then((j) => { clipLiberado = !!(j && j.on); $('cm-clipes-opt').hidden = !clipLiberado; }).catch(() => {});

    $('cm-criar').addEventListener('click', () => {
      if (load(KEY, null) && !confirm('Criar uma sala nova descarta a Copa que está em andamento. Continuar?')) return;
      antesDeComecar(criar);
    });
    // convite: pelo link (ou guardado de antes, ao recarregar a página)
    const conviteSalvo = salaUrl && (load(KEY_EU, {})[salaUrl] || {}).convite;
    const convite = conviteUrl || conviteSalvo || '';
    if (/^[A-Z0-9]{6}$/.test(salaUrl) && convite) {
      $('cm-convite-info').textContent = 'Convite para a sala ' + salaUrl + '.';
      $('cm-entrar').hidden = false;
      $('cm-entrar').addEventListener('click', () => {
        if (!(Live.saved().channel || '')) { $('cm-erro').textContent = 'Conecte o chat da sua live primeiro (no alto da página).'; return; }
        $('cm-erro').textContent = '';
        abrirComoConvidado(salaUrl, convite);
      });
    } else $('cm-convite-info').textContent = 'Nenhum convite aberto.';

    $('cm-voto1').addEventListener('click', () => votar(1));
    $('cm-voto2').addEventListener('click', () => votar(2));
    $('cm-pessoa-add').addEventListener('click', adicionarPessoa);
    $('cm-cookies-how').addEventListener('click', () => pedirCookies(null));
    $('cm-cookies-how2').addEventListener('click', () => pedirCookies(null));
    $('cm-ouvir').addEventListener('click', liberarSom);
    $('cm-som').addEventListener('click', ligarSom);
    $('cm-somdlg-copiar').addEventListener('click', copiarLinkSom);
    $('cm-somdlg-aqui').addEventListener('click', abrirSomAqui);
    $('cm-somdlg-parar').addEventListener('click', () => { desligarSom(); $('cm-somdlg').close(); note('Pedi para a janela do som parar.'); });
    $('cm-meusp').checked = meuSp;
    $('cm-meusp').addEventListener('change', () => { meuSp = $('cm-meusp').checked; save(MEU_SP, meuSp); ultimoSom = null; aoMudarSala(); });
    $('cm-traduzir').checked = trOn();
    $('cm-traduzir').addEventListener('change', () => { save('conteudinho:cm-traduzir', $('cm-traduzir').checked); if ($('cm-traduzir').checked) letras.forEach((L) => traduzir(L)); letraKey = ''; });
    $('cm-clipes').addEventListener('change', () => { pub.clipes = $('cm-clipes').checked; enviarEstado(); });
    $('cm-ver-chave').addEventListener('click', () => { faseVista = -1; renderChave(); $('cm-chave-dlg').showModal(); });
    $('cm-convidar').addEventListener('click', async () => {
      const link = location.origin + '/copa-das-musicas?sala=' + sala + '&convite=' + encodeURIComponent(copa.convite);
      try { await navigator.clipboard.writeText(link); note('Link de convite copiado. Mande só para os streamers (quem tiver o link entra e vota como streamer).'); }
      catch { prompt('Copie o link de convite:', link); }
    });
    $('cm-home').addEventListener('click', () => {
      if (!confirm('Voltar à tela inicial?' + (souDono ? ' A Copa fica salva: dá para continuar depois.' : ''))) return;
      pararTudo();
      if (es) { es.close(); es = null; }
      sala = ''; snap = null; souDono = false;
      history.replaceState(history.state, '', location.pathname);
      view('setup');
    });
    // teclas: 1 e 2 votam (fora de campos de texto)
    document.addEventListener('keydown', (e) => {
      if ($('play').hidden || e.ctrlKey || e.metaKey || e.altKey || /input|textarea|select/i.test(e.target.tagName)) return;
      if (e.key === '1' || e.key === '2') votar(Number(e.key));
    });
    setInterval(mandarVotos, 1000);
    setInterval(() => { if (!$('play').hidden) { renderPlayer(); renderLetra(); renderVotoBtns(); renderStatus(); } }, 250);
    window.addEventListener('beforeunload', (e) => { if (souDono && pub.votacao === 'aberta') { e.preventDefault(); e.returnValue = ''; } });

    liveBar($('livebar'), onChat, null, { semAtraso: true });
    // canal "teste": chat de mentira votando 1 ou 2
    Live.simulator(() => (Math.random() < 0.15 ? ['kkkk', 'que confronto', 'essa é fácil', '10/10'][Math.floor(Math.random() * 4)] : Math.random() < 0.58 ? '1' : '2'));

    Kit.seg('cm-edicao', [['2026', '2026 · 256 músicas'], ['2016', '2016 · 128 músicas']], 'cm-edicao', '2026', mostrarEdicao);
    mostrarEdicao(setting('cm-edicao', '2026'));
    usarEdicao('2026').then(() => {
      renderSetup();
      // o dono recarregou a página no meio da Copa: volta direto
      const salvo = load(KEY, null);
      if (salvo && salaUrl && salvo.sala === salaUrl) { copa = salvo; abrirComoDono(); }
      else if (/^[A-Z0-9]{6}$/.test(salaUrl) && convite && (Live.saved().channel || '') && conviteSalvo) abrirComoConvidado(salaUrl, convite);
    });
    // a convite fica visível para o dono
    const mostrarConvite = () => {
      $('cm-convidar').hidden = !souDono; $('cm-pessoa-add').hidden = !souDono; $('cm-clipes').checked = !!pub.clipes;
      const b = $('cm-som');
      b.hidden = !souDono;
      const n = (snap && snap.ouvintes) || 0;
      b.textContent = somVivo() ? '📡 Som da sala ligado' + (n ? ' (' + n + ' ouvindo)' : '') : '📡 Mandar o som para a sala';
      b.classList.toggle('on', somVivo());
      marcarLinkSom();
      $('cm-meusp-opt').hidden = souDono || !somVivo() || !podeOuvirDono();
    };
    setInterval(mostrarConvite, 1000);
    window.__cm = { estado: () => ({ souDono, sala, eu, pub, snap, copa, alvo, SP: Object.assign({}, SP, { ctrl: !!SP.ctrl }), contJogo, cont: [...cont], meuVoto, pessoas: [...pessoas] }), chat: onChat, aviso: spAviso, som: () => ({ tx: somVivo(), aba: somAba(), rx: { ligado: !!RX.ctrl, ctx: RX.ctx && RX.ctx.state, quadros: RX.quadros, prox: RX.ctx ? +(RX.prox - RX.ctx.currentTime).toFixed(2) : null }, ouvindo: ouvindoDono() }), rxGanho: () => RX.ganho, rxCtx: () => RX.ctx, musicaDe, lerVoto, encaixarClipe };
  }
  init();
})();
