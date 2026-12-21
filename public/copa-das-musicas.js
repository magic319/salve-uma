/*
 * Conteudinho — Copa do Mundo das Músicas: mata-mata (as 128 músicas de 2026), vários streamers na mesma sala.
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
  // as edições: cada uma com a sua lista (128 músicas = 7 fases e 127 jogos; 256 = 8 fases e 255 jogos)
  // "2026-256" e "2026-a" são listas antigas de 2026, só para terminar uma Copa que já tinha começado com elas
  const EDICOES = {
    2026: { ano: '2026', n: 128, arquivo: '/copa-musicas-2026.json', lista: 'as 128 maiores músicas de 2026', yt: true }, // yt: toca só pelo YouTube (sem Spotify)
    '2026-64': { ano: '2026', n: 64, arquivo: '/copa-musicas-2026-64.json', lista: 'as 64 maiores músicas de 2026', yt: true }, // a Copa mais curta (6 fases e 63 jogos)
    2016: { ano: '2016', n: 128, arquivo: '/copa-musicas-2016.json', lista: 'as 128 músicas mais hypadas de 2016' }, // saiu do site: só para terminar uma Copa já começada
    '2026-256': { ano: '2026', n: 256, arquivo: '/copa-musicas-2026-256.json', lista: 'as 256 maiores músicas de 2026' },
    '2026-a': { ano: '2026', n: 128, arquivo: '/copa-musicas-2026-a.json', lista: 'as 128 maiores músicas de 2026' }
  };
  const soYT = (e) => !!EDICOES[e === undefined ? ed : edDe(e)].yt; // a edição toca só pelo YouTube: nada de Spotify
  const LISTA_2026 = 2; // a versão da lista de 2026 (a Copa salva sem ela é da lista anterior)
  const edDe = (x) => (EDICOES[x] ? String(x) : '2026'); // Copa salva antes de existir a escolha: 2026
  // a Copa salva no navegador: uma de 2026 com 256 posições, ou de 128 começada antes da lista nova, é de uma lista antiga
  function lerCopaSalva() {
    const c = load(KEY, null);
    if (c && Array.isArray(c.ordem) && c.ordem.length === 256 && edDe(c.ed) !== '2026-256') c.ed = '2026-256';
    else if (c && Array.isArray(c.ordem) && edDe(c.ed) === '2026' && c.lista !== LISTA_2026) c.ed = '2026-a';
    return c;
  }
  // as fases de um mata-mata com n músicas: jogos por fase, nomes e o primeiro jogo de cada fase
  function estrutura(n) {
    const jogos = [];
    for (let k = n / 2; k >= 1; k /= 2) jogos.push(k);
    const nome = (j) => (j === 8 ? 'Oitavas de final' : j === 4 ? 'Quartas de final' : j === 2 ? 'Semifinal' : j === 1 ? 'Final' : 'Fase de ' + 2 * j);
    const curto = (j) => (j === 8 ? 'Oitavas' : j === 4 ? 'Quartas' : j === 2 ? 'Semi' : j === 1 ? 'Final' : String(2 * j));
    return { JOGOS: jogos, FASES: jogos.map(nome), FASE_CURTA: jogos.map(curto), INICIO: jogos.map((_, r) => jogos.slice(0, r).reduce((a, b) => a + b, 0)) };
  }
  let ed = '2026', N = 128, TOTAL = 127; // a edição aberta: músicas e jogos (o jogo TOTAL é o fim)
  let FASES = [], JOGOS = [], INICIO = [], FASE_CURTA = [];
  function montarEdicao(e) { ed = edDe(e); N = EDICOES[ed].n; TOTAL = N - 1; ({ FASES, JOGOS, INICIO, FASE_CURTA } = estrutura(N)); }
  montarEdicao('2026');
  // o tamanho escolhido na tela inicial para a sala nova: 128 (a Copa inteira) ou 64 músicas
  const edEscolhida = () => (String(setting('cm-tamanho', '128')) === '64' ? '2026-64' : '2026');
  const mmss = (ms) => { const s = Math.max(0, Math.round(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const pct = (a, b) => (a + b ? Math.round((a / (a + b)) * 100) : 0);

  let musicas = [];
  let souDono = false;
  let copa = null; // só no dono: { sala, dono, convite, ordem, venc: [0|1|2 x127], res: { jogo: {...} }, jogo }
  let sala = '', eu = null; // eu: { sid, chave, convite } nesta sala
  let snap = null; // a última foto da sala que chegou do servidor
  let es = null, relogio = -Infinity; // relogio: diferença servidor - este computador (ms)
  let pub = { jogo: -1, votacao: 'antes', escolha: 0, clipes: false, tocando: null }; // o que o dono mostra (no dono, é ele quem escreve)

  // ---------- a chave ----------
  const faseDe = (g, ini = INICIO) => { let r = 0; while (r < ini.length - 1 && g >= ini[r + 1]) r++; return r; };
  // sorteio de uma fase: embaralha as n vagas com um gerador que parte da semente da Copa e do número da
  // fase (o dono e quem acompanha chegam no mesmo sorteio sem mandar nada além da semente)
  const sorteios = new Map();
  function sorteioFase(sem, r, n) {
    const chave = sem + ':' + r + ':' + n;
    if (sorteios.has(chave)) return sorteios.get(chave);
    let a = (sem ^ Math.imul(r + 1, 0x9e3779b1)) >>> 0;
    const rnd = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const p = [...Array(n).keys()];
    for (let i = n - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
    sorteios.set(chave, p);
    return p;
  }
  // a fase r já foi sorteada? (com semente, só quando todos os jogos da fase de baixo acabaram)
  const faseSorteada = (r, c) => { if (r === 0 || c.sem == null) return true; for (let x = INICIO[r - 1]; x < INICIO[r]; x++) if (!c.venc[x]) return false; return true; };
  // a música do lado (1 ou 2) do jogo g: na 1ª fase vem do sorteio; depois, de quem venceu os jogos de baixo.
  // Copa com semente (c.sem): a cada fase os vencedores são sorteados de novo nos confrontos.
  // Copa antiga, sem semente: a chave fixa (o jogo k pega os vencedores dos jogos 2k e 2k+1 de baixo).
  function musicaDe(g, lado, c) {
    const r = faseDe(g), k = g - INICIO[r];
    if (r === 0) return c.ordem[2 * k + (lado - 1)];
    if (!faseSorteada(r, c)) return -1;
    const vaga = 2 * k + (lado - 1);
    const filho = INICIO[r - 1] + (c.sem == null ? vaga : sorteioFase(c.sem, r, 2 * JOGOS[r])[vaga]);
    const v = c.venc[filho];
    return v ? musicaDe(filho, v, c) : -1;
  }
  // duração na tela (barra e avanço): a do clipe quando ele é mais longo que a música (dv); d fica sendo a da música (letra)
  const durVideo = (i) => musicas[i].dv || musicas[i].d;
  // o tempo do clipe (ms) no tempo da música, para a letra: o = em que segundo do clipe a música começa;
  // p = pausas no meio do clipe, [[segundo do clipe em que a música para, quantos segundos fica parada], ...]
  function tempoDaMusica(i, ms) {
    const m = musicas[i];
    let t = ms - (m.o || 0) * 1000;
    for (const [em, dur] of m.p || []) if (ms > em * 1000) t -= Math.min(dur * 1000, ms - em * 1000);
    return t;
  }
  const chaveAtual = () => (souDono ? { ordem: copa.ordem, venc: copa.venc, sem: copa.sem } : snap && snap.chave && edDe(snap.chave.ed) === ed ? { ordem: snap.chave.ordem, venc: [...snap.chave.venc].map((c) => (c === '-' ? 0 : Number(c))), sem: snap.chave.sem } : null);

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
      const body = JSON.stringify({ ed, ordem: copa.ordem, venc: copa.venc.map((v) => (v ? String(v) : '-')).join(''), ...(copa.sem != null ? { sem: copa.sem } : {}) });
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
    const canal = meuNome();
    if (!canal) { note('Conecte o chat da sua live (no alto da página) ou escreva o seu nome para votar.'); return false; }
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

  // a sala ao vivo. Se a conexão cai, o navegador reconecta sozinho; mas se o servidor responde "essa sala não
  // existe" (reiniciou num deploy e o dono ainda não recriou), o navegador desiste de vez: aí reabre aqui
  let esReabrir = 0;
  function ouvir() {
    clearTimeout(esReabrir);
    if (es) { es.onerror = es.onmessage = null; es.close(); }
    es = new EventSource(API + '/' + sala + '/ao-vivo');
    es.onmessage = (ev) => {
      let j; try { j = JSON.parse(ev.data); } catch { return; }
      if (/^Esperando a sala/.test($('cm-note').textContent)) note('');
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
      aoMudarSala();
    };
    es.onerror = () => {
      // sala que não existe (ainda): o dono recria; os outros esperam
      if (souDono) recriar();
      else note('Esperando a sala… (o dono precisa estar com a página aberta)');
      if (es && es.readyState === 2) { clearTimeout(esReabrir); esReabrir = setTimeout(() => { if (sala) ouvir(); }, 2500); }
    };
  }
  // garantia: a conexão ao vivo fechou de vez por qualquer motivo, abre de novo
  setInterval(() => { if (sala && es && es.readyState === 2) ouvir(); }, 5000);
  let reentrando = 0;
  // a sala reiniciou do zero (deploy): entra de novo e manda outra vez o meu voto e a contagem do meu chat,
  // que o servidor perdeu (sem isso, quem já tinha votado aparecia como "não votou")
  function entrarDeNovo() {
    if (Date.now() - reentrando < 5000) return;
    reentrando = Date.now();
    entrar().then((ok) => { if (!ok) return; if (meuVoto) meuSujo = true; chatSujo = true; mandarVotos(); });
  }

  // ---------- chat e votos ----------
  // chatSujo: a contagem do chat mudou; meuSujo: o meu voto mudou; sincronizar: pergunta ao servidor o
  // meu voto guardado (recarregou a página). Cada parte só vai quando muda, para não apagar o que já está lá.
  let contJogo = -1, cont = new Map(), meuVoto = 0, chatSujo = false, meuSujo = false, sincronizar = false, fechouVi = 0;
  function zerarVotos(jogo) { contJogo = jogo; cont = new Map(); meuVoto = 0; chatSujo = false; meuSujo = false; sincronizar = true; }
  // "1" ou "2" (com ou sem algo depois: "1!!", "2 essa"), mas não "10", "1,5" ou "12"
  // "1", "2", "1111", "2 2 2", "1️⃣", "1 [emote]"... valem; "12", "1.5", "10" não
  function lerVoto(text) {
    const t = String(text || '').slice(0, 60).replace(/\[emote:\d+:[^\]]*\]/g, ' ').replace(/([12])\uFE0F?\u20E3/g, '$1').trim();
    const m = t.match(/^([12])(?:\s*\1)*(?![\d.,])/);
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
    // chat já fechado (votos atrasados que ainda valem): vai na hora, sem esperar o envio de 1 em 1 s,
    // para chegar ao servidor antes de o dono revelar
    if (pub.votacao === 'fechada') mandarVotos();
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
  let mandando = false, ultimoEnvio = 0;
  async function mandarVotos() {
    if (mandando || !eu || !sala) return;
    const jogo = souDono ? copa.jogo : pub.jogo;
    if (jogo < 0) return;
    if (contJogo !== jogo) zerarVotos(jogo);
    // sem nada novo, manda um "estou aqui" a cada 10 s (sem isso, quem está parado aparecia como fora da sala depois de 25 s)
    const presenca = Date.now() - ultimoEnvio > 10000;
    if (!chatSujo && !meuSujo && !sincronizar && !presenca) return;
    const body = { jogo };
    const iaChat = chatSujo, iaMeu = meuSujo;
    if (iaChat) { let c1 = 0, c2 = 0; for (const v of cont.values()) if (v === 1) c1++; else c2++; body.c1 = c1; body.c2 = c2; }
    if (iaMeu) body.meu = meuVoto;
    chatSujo = false; meuSujo = false; sincronizar = false;
    mandando = true;
    try {
      const j = await api('/' + sala + '/voto', { headers: { 'X-Streamer': eu.sid + ':' + eu.chave }, json: body });
      ultimoEnvio = Date.now();
      // o servidor diz qual é o meu voto guardado (vale depois de recarregar a página)
      if (!meuSujo && contJogo === jogo && j && [0, 1, 2].includes(j.meu) && j.meu !== meuVoto) { meuVoto = j.meu; renderVotoBtns(); }
      // chegaram mais votos atrasados enquanto este ia: manda logo em seguida
      if (chatSujo && pub.votacao === 'fechada') setTimeout(mandarVotos, 0);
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
  const ladoMusica = (lado) => { const c = chaveAtual(), g = jogoAtual(); const i = c && g >= 0 ? musicaDe(g, lado, c) : -1; return musicas[i] ? i : -1; };
  function salvarCopa() { if (souDono) save(KEY, copa); }
  // o que vale para a sala inteira e não muda de um confronto para o outro
  const pubFixo = () => ({ clipes: pub.clipes, modoSom: copa.modoSom === 'transmissao' ? 'transmissao' : 'spotify', amigos: !!copa.amigos, tocando: null });
  const amigos = () => !!pub.amigos; // Copa entre amigos: sem live e sem chat
  // quem joga sem live entra com o nome; com o chat conectado, vale o canal
  const NOME_KEY = 'conteudinho:cm-nome';
  const meuNome = () => { const l = Live.saved(); return (l.on && l.channel) || String(load(NOME_KEY, '') || '').trim(); };

  async function criar() {
    $('cm-erro').textContent = '';
    const comAmigos = setting('cm-modo-voto', 'chat') === 'amigos';
    if (!meuNome()) { $('cm-erro').textContent = comAmigos ? 'Escreva o seu nome para os amigos saberem quem votou.' : 'Conecte o chat da sua live primeiro (no alto da página), ou escreva o seu nome para jogar sem live.'; ($('cm-nome') || {}).focus?.(); return; }
    $('cm-criar').disabled = true;
    try {
      await usarEdicao(edEscolhida()); // a lista antes de criar a sala
      const j = await api('/sala', { json: {} });
      const modoSom = setting('cm-modo-som', 'spotify') === 'transmissao' ? 'transmissao' : 'spotify';
      copa = { sala: j.sala, dono: j.dono, convite: j.convite, ed, ...(ed === '2026' ? { lista: LISTA_2026 } : {}), modoSom, amigos: comAmigos, ordem: shuffle([...Array(N).keys()]), sem: Math.floor(Math.random() * 4294967296), venc: Array(TOTAL).fill(0), res: {}, jogo: 0, criada: Date.now() };
      // link de teste (?primeiras=id,id,...): essas músicas, nessa ordem, abrem a Copa (duas por confronto); o resto segue sorteado
      const primeiras = String(new URL(location.href).searchParams.get('primeiras') || '').split(',').map((id) => musicas.findIndex((m) => m.id === id.trim())).filter((i) => i >= 0);
      if (primeiras.length) copa.ordem = [...new Set(primeiras), ...copa.ordem.filter((i) => !primeiras.includes(i))];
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
    pub = Object.assign({ jogo: copa.jogo, votacao: copa.jogo >= TOTAL ? 'fim' : 'antes', escolha: 0 }, pubFixo());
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
    setTimeout(() => { apurando = null; render(); }, 5000); // cada página ainda aceita o chat por 3,5 s depois de ver o fechamento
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
    pub = Object.assign({ jogo: copa.jogo, votacao: copa.jogo >= TOTAL ? 'fim' : 'antes', escolha: 0 }, pubFixo());
    salvarCopa(); enviarChave(); enviarEstado(); prepararLetras(); render();
  }
  function voltarUm() {
    if (copa.jogo <= 0 || !confirm('Voltar para o confronto anterior? O resultado dele fica guardado e dá para confirmar de novo.')) return;
    pararTudo();
    copa.jogo--;
    copa.venc[copa.jogo] = 0;
    const r = copa.res[copa.jogo];
    pub = Object.assign({ jogo: copa.jogo, votacao: r ? 'revelado' : 'antes', escolha: r ? r.escolha || 0 : 0 }, pubFixo());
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
    // a música com a faixa do YouTube na lista (Copa 2026) toca pelo YouTube: sincroniza melhor e não pede login;
    // se o vídeo não tocar, cai no Spotify. As outras, com "Clipes do YouTube" ligado, procuram o clipe
    const fixo = typeof musicas[i].y === 'string' && musicas[i].y ? musicas[i].y : '';
    if (fixo) { src = 'yt'; yt = fixo; }
    else if (pub.clipes) { const id = await clipeDe(i); if (id) { src = 'yt'; yt = id; } }
    pub.tocando = { lado, src, yt, id: musicas[i].id, tocando: true, pos: 0 };
    alvo = { lado, src, yt, tocando: true, pos: 0, em: Date.now() };
    esperarInicio();
    seguir(true);
    enviarEstado(); render();
  }
  function pausarOuTocar() {
    somLiberado = true;
    if (!souDono) return liberarSom();
    if (!alvo) return tocar(1);
    let pos = alvo.tocando ? posAgora() : esperado(alvo);
    if (!alvo.tocando && acabou(pos)) pos = 0; // acabou: toca de novo do começo
    alvo = Object.assign({}, alvo, { tocando: !alvo.tocando, pos, em: Date.now() });
    pub.tocando = Object.assign({}, pub.tocando, { tocando: alvo.tocando, pos });
    if (alvo.tocando) esperarInicio(); else SP.esperaInicio = 0;
    seguir(true); enviarEstado(); render();
  }
  function irPara(ms) {
    if (!souDono || !alvo) return;
    const i = ladoMusica(alvo.lado);
    ms = Math.max(0, Math.min(ms, (i >= 0 ? durVideo(i) * 1000 : ms) - 1000)) || 0;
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
    // no Spotify vale a posição combinada (o dono vai copiando a do player dele quando ela é confiável): um
    // soluço do player (avisar 0 no meio da música, demorar a obedecer um pulo) não manda a sala de volta para o começo
    if (alvo) return posSala(alvo);
    return SP.pos;
  }
  // o que esta pessoa está ouvindo agora (para a letra): o player daqui, quando ele está andando direitinho
  function posOuvida() {
    const agora = performance.now();
    if (alvo && alvo.tocando && spAtivo() && agora - SP.ultimoAndando < 2500 && agora - SP.seekEm > 2500 && agora - SP.trocouEm > 2500) return SP.pos + (agora - SP.at);
    return posAgora();
  }
  // o dono conta onde está (de 5 em 5 s, para quem acompanha não sair do tempo)
  setInterval(() => {
    if (!souDono || !alvo || !alvo.tocando || !pub.tocando || esperandoInicio()) return;
    const pos = posAgora();
    alvo = Object.assign({}, alvo, { pos, em: Date.now() });
    pub.tocando = Object.assign({}, pub.tocando, { pos });
    enviarEstado();
  }, 5000);

  // ---------- como a sala ouve as músicas (o dono escolhe) ----------
  // spotify: cada um ouve no próprio Spotify, logado neste navegador (o site toca a mesma música para todos).
  // transmissao: o dono transmite o som dele por um serviço de transmissão (Parsec, Discord...); quem acompanha
  // não toca nada aqui (senão sai em dobro). Os clipes aparecem, sem som.
  const MODO_KEY = 'conteudinho:cm-modo-som';
  const pelaTransmissao = () => !souDono && pub.modoSom === 'transmissao';
  function ytMudo(m) { if (yt && ytPronto) { try { if (m) yt.mute(); else if (yt.isMuted()) yt.unMute(); } catch {} } }
  function trocarModoSom() {
    if (!souDono || !copa) return;
    copa.modoSom = copa.modoSom === 'transmissao' ? 'spotify' : 'transmissao';
    pub.modoSom = copa.modoSom;
    save(MODO_KEY, copa.modoSom);
    salvarCopa(); enviarEstado(); render();
    note(copa.modoSom === 'transmissao' ? 'Agora a sala ouve pela sua transmissão (Parsec, Discord...): o som da Copa não toca para quem está na sala.' : ''); // de volta ao normal: sem aviso (a linha some e os controles descem)
  }

  // faz os players daqui ficarem iguais ao alvo
  function seguir(forcarPos) {
    if (!alvo) { spPausar(); ytPausar(); return; }
    const i = ladoMusica(alvo.lado);
    if (i < 0) return;
    const mudo = pelaTransmissao();
    if (alvo.src === 'yt' && !ytRuim.has(alvo.yt)) { spPausar(); ytSeguir(alvo, forcarPos); ytMudo(mudo); }
    else if (mudo) { ytPausar(); spPausar(); }
    else { ytPausar(); spSeguir('spotify:track:' + musicas[i].id, alvo, forcarPos); }
    renderPlayer();
  }

  // Spotify (o player pequeno no rodapé é quem toca; o site comanda)
  // geracao: o número do player que vale agora (cada player criado ganha um); avisos de outro player são ignorados.
  // cmdEm: quando o site mandou o último comando (o Spotify demora um pouco a obedecer e avisar).
  // esperaInicio: o dono mandou tocar e o Spotify dele ainda não começou (o relógio da sala espera por ele).
  const SP = { ctrl: null, caixa: null, uri: '', pos: 0, dur: 0, tocando: false, andando: false, at: 0, ultimoAndando: 0, repulos: 0, novo: true, trocouEm: 0, seekEm: 0, cmdEm: 0, pronto: false, criando: false, criadoEm: 0, prontoEm: 0, geracao: 0, tentativas: 0, recriacoes: 0, parado: false, retomar: 0, fim: false, esperaInicio: 0, querTocar: false };
  // o player reserva: fica carregado, escondido atrás do outro, com a mesma música. Se o player trava,
  // a troca é na hora (criar um player do zero leva alguns segundos)
  const RES = { ctrl: null, caixa: null, uri: '', pronto: false, criando: false, criadoEm: 0, geracao: 0 };
  let spApi = null, spSeq = 0;
  const spEspera = [];
  window.onSpotifyIframeApiReady = (a) => { spApi = a; spEspera.splice(0).forEach((f) => f(a)); };
  // a biblioteca do player do Spotify. Se não chegar em 15 s, este pedido desiste (o vigia pede de novo depois);
  // ela continua carregando e não é pedida duas vezes (só de novo se o carregamento deu erro)
  function spotifyApi() {
    if (spApi) return Promise.resolve(spApi);
    return new Promise((resolve, reject) => {
      spEspera.push(resolve);
      if (!document.querySelector('script[data-spotify]')) {
        const s = el('script', { src: 'https://open.spotify.com/embed/iframe-api/v1', async: true, 'data-spotify': '1' });
        s.onerror = () => s.remove();
        document.head.append(s);
      }
      setTimeout(() => {
        if (spApi) return;
        const k = spEspera.indexOf(resolve);
        if (k >= 0) spEspera.splice(k, 1);
        reject(new Error('spotify-api'));
      }, 15000);
    });
  }
  const spUriDe = (i) => 'spotify:track:' + musicas[i].id;
  // a música que o player deve ter carregada (a que toca agora; antes de tocar, a 1 do confronto)
  function spUriAlvo() {
    let i = -1;
    try { i = alvo && ladoMusica(alvo.lado) >= 0 ? ladoMusica(alvo.lado) : ladoMusica(1); } catch { /* ainda na tela inicial */ }
    if (i < 0) i = 0;
    // música que só existe no YouTube (id "yt-..."): o player do Spotify fica com outra qualquer, parado
    if (musicas[i] && /^yt-/.test(musicas[i].id)) i = musicas.findIndex((m) => !/^yt-/.test(m.id));
    return i >= 0 && musicas[i] ? spUriDe(i) : '';
  }
  // cria um player do Spotify dentro de uma caixa nova em #cm-sp (o Spotify troca o holder pelo iframe dele)
  // vale(): este player ainda é o que se quer? criado(ctrl): o Spotify entregou o controle; pronto(): carregou
  function spNovoPlayer(uri, reserva, meu, vale, criado, pronto) {
    const holder = el('div'), caixa = el('div', { class: 'cm-sp-caixa' + (reserva ? ' reserva' : '') }, [holder]);
    if (reserva) $('cm-sp').append(caixa);
    else { [...$('cm-sp').children].forEach((n) => { if (n !== RES.caixa) n.remove(); }); $('cm-sp').prepend(caixa); }
    return spotifyApi().then((a) => a.createController(holder, { uri, width: '100%', height: 80 }, (ctrl) => {
      if (!vale()) { try { ctrl.destroy(); } catch { /* nada */ } caixa.remove(); return; }
      criado(ctrl);
      ctrl.addListener('ready', () => { if (vale()) pronto(); });
      ctrl.addListener('playback_update', (e) => { if (meu === SP.geracao) spAviso(e && e.data); });
    })).then(() => caixa);
  }
  // edição só no YouTube: o player do Spotify sai da página
  function spDesligar() {
    spSemReserva();
    if (!SP.ctrl && !SP.criando && !SP.caixa && !$('cm-sp').children.length) return;
    SP.geracao = ++spSeq;
    const velho = SP.ctrl;
    Object.assign(SP, { ctrl: null, caixa: null, pronto: false, criando: false, uri: '', tocando: false, andando: false, querTocar: false, esperaInicio: 0, parado: false });
    try { if (velho) velho.destroy(); } catch { /* nada */ }
    $('cm-sp').replaceChildren();
  }
  function spCriar() {
    if (soYT()) return spDesligar();
    if (SP.criando || SP.ctrl) return;
    const uri = spUriAlvo();
    if (!uri) return;
    const meu = SP.geracao = ++spSeq;
    Object.assign(SP, { criando: true, pronto: false, criadoEm: performance.now(), tentativas: 0 });
    const vale = () => meu === SP.geracao;
    spNovoPlayer(uri, false, meu, vale,
      (ctrl) => Object.assign(SP, { ctrl, uri, novo: true, pos: 0, dur: 0, tocando: false, andando: false, fim: false, querTocar: false }),
      () => { Object.assign(SP, { pronto: true, criando: false, prontoEm: performance.now() }); seguir(true); }
    ).catch(() => { if (vale()) SP.criando = false; });
    SP.caixa = $('cm-sp').firstElementChild;
  }
  // joga o player fora e cria outro (sem reserva pronta)
  function spRecriar() {
    spSemReserva();
    SP.geracao = ++spSeq;
    const velho = SP.ctrl;
    Object.assign(SP, { ctrl: null, pronto: false, criando: false, uri: '', tocando: false, andando: false, recriacoes: SP.recriacoes + 1 });
    try { if (velho) velho.destroy(); } catch { /* nada */ }
    spCriar();
  }
  function spCriarReserva() {
    if (RES.criando || RES.ctrl) return;
    const uri = SP.uri || spUriAlvo();
    if (!uri) return;
    const meu = RES.geracao = ++spSeq;
    Object.assign(RES, { criando: true, pronto: false, criadoEm: performance.now(), uri });
    const vale = () => meu === RES.geracao;
    spNovoPlayer(uri, true, meu, vale,
      (ctrl) => { RES.ctrl = ctrl; },
      () => {
        Object.assign(RES, { pronto: true, criando: false });
        // a música mudou enquanto ela carregava: carrega a de agora (parada)
        if (SP.uri && RES.uri !== SP.uri) { try { RES.ctrl.loadUri(SP.uri); RES.uri = SP.uri; } catch { /* nada */ } }
      }
    ).catch(() => { if (vale()) spSemReserva(); });
    RES.caixa = $('cm-sp').lastElementChild;
  }
  function spSemReserva() {
    if (!RES.caixa && !RES.ctrl && !RES.criando) return;
    RES.geracao = ++spSeq;
    const { ctrl, caixa } = RES;
    Object.assign(RES, { ctrl: null, caixa: null, uri: '', pronto: false, criando: false });
    try { if (ctrl) ctrl.destroy(); } catch { /* nada */ }
    if (caixa) caixa.remove();
  }
  // o player travou: a reserva (já carregada) passa a ser o player, e o travado vai embora
  function spUsarReserva() {
    const velho = SP.ctrl, caixaVelha = SP.caixa;
    Object.assign(SP, { ctrl: RES.ctrl, caixa: RES.caixa, geracao: RES.geracao, uri: RES.uri, pronto: true, criando: false, prontoEm: performance.now(), novo: true, pos: 0, dur: 0, tocando: false, andando: false, fim: false, retomar: 0, querTocar: false, trocouEm: performance.now(), recriacoes: SP.recriacoes + 1 });
    RES.caixa.classList.remove('reserva');
    Object.assign(RES, { ctrl: null, caixa: null, uri: '', pronto: false, criando: false });
    try { if (velho) velho.destroy(); } catch { /* nada */ }
    if (caixaVelha) caixaVelha.remove();
    seguir(true);
  }
  function spComando(nome) {
    if (!SP.ctrl || !SP.pronto) return;
    SP.cmdEm = performance.now();
    SP.querTocar = nome !== 'pause';
    if (nome !== 'pause') SP.fim = false;
    try { (SP.ctrl[nome] || SP.ctrl.play).call(SP.ctrl); } catch { /* o vigia tenta de novo */ }
  }
  function spSeek(ms) {
    if (!SP.ctrl || !SP.pronto) return;
    SP.seekEm = SP.cmdEm = performance.now(); SP.fim = false;
    // o Spotify só pula de segundo em segundo e ignora pulo para menos de 1 s: o começo é restart()
    const seg = Math.round(Math.max(0, ms) / 1000);
    try { if (seg < 1) (SP.ctrl.restart || SP.ctrl.play).call(SP.ctrl); else SP.ctrl.seek(seg); } catch { /* nada */ }
  }
  // tocar: no meio da música, resume() (play() volta para o começo); do começo ou depois do fim, play()
  // e, se a sala já está mais adiante, pula para lá assim que começar
  function spTocar(quer) {
    if (SP.pos > 1500 && !SP.fim && SP.ctrl && SP.ctrl.resume) { if (Math.abs(SP.pos - quer) > 1500) spSeek(quer); spComando('resume'); }
    else { spComando('play'); if (quer > 3000) SP.retomar = quer; }
  }
  // carrega a música de novo e toca (o que resolvia na mão: trocar de música e voltar)
  function spRecarregar() { SP.uri = ''; seguir(true); }
  function spSeguir(uri, a, forcarPos) {
    if (!SP.ctrl || !SP.pronto) { if (!SP.ctrl && !SP.criando) spCriar(); return; } // quando ficar pronto, ele segue sozinho
    const quer = posSala(a);
    if (SP.uri !== uri) {
      Object.assign(SP, { uri, novo: false, trocouEm: performance.now(), pos: 0, dur: 0, andando: false, tocando: false, fim: false, retomar: 0, querTocar: false });
      SP.cmdEm = performance.now();
      try { SP.ctrl.loadUri(uri); } catch { /* o vigia tenta de novo */ }
      if (a.tocando && somLiberado) { spComando('play'); if ((forcarPos || !souDono) && quer > 3000) SP.retomar = quer; }
      // a reserva acompanha a música (carregada, parada)
      if (RES.ctrl && RES.pronto && RES.uri !== uri) { try { RES.ctrl.loadUri(uri); RES.uri = uri; } catch { /* nada */ } }
      return;
    }
    if (a.tocando && somLiberado) {
      if (acabou(quer)) return; // a música já acabou
      // já está tocando (ou carregando para tocar): só acerta o lugar. Mandar play() de novo faz o Spotify
      // voltar para o começo, e era isso que desfazia os pulos
      if (SP.tocando) { if (forcarPos) spSeek(quer); return; }
      if (forcarPos || performance.now() - SP.cmdEm > 1500) spTocar(quer);
    } else if (SP.tocando || SP.querTocar) spComando('pause');
  }
  function spPausar() { if (SP.ctrl && SP.pronto && (SP.tocando || SP.querTocar)) spComando('pause'); }
  // dono: começou a tocar depois de esperar; a sala conta a partir de onde o player dele está
  function recomecarRelogio(pos) {
    SP.esperaInicio = 0;
    if (Math.abs(pos - esperado(alvo)) <= 800) return;
    alvo = Object.assign({}, alvo, { pos, em: Date.now() });
    pub.tocando = Object.assign({}, pub.tocando, { pos });
    enviarEstado();
  }
  function spAviso(d) {
    if (!d) return;
    const agora = performance.now(), pos = d.position || 0;
    if (!SP.novo) { if (pos < 3000) SP.novo = true; else return; } // ainda é a música anterior
    if (SP.retomar && !d.isPaused && pos > 0) { const r = SP.retomar; SP.retomar = 0; if (r < (d.duration || Infinity) - 1500) { spSeek(r); return; } }
    const antes = SP.pos, tocavaAntes = SP.andando;
    const andando = !d.isPaused && pos > 0 && pos !== SP.pos;
    // a música acabou: o Spotify para no fim (ou volta para o começo parado)
    const fim = !!d.duration && d.isPaused && (tocavaAntes || agora - SP.cmdEm > 2500) && (pos >= d.duration - 1500 || (pos < 1500 && tocavaAntes && antes >= d.duration - 3000));
    Object.assign(SP, { tocando: !d.isPaused, andando, pos: fim ? d.duration : pos, dur: d.duration || SP.dur, at: agora, fim: SP.fim || fim });
    if (andando) { SP.tentativas = 0; SP.ultimoAndando = agora; if (SP.parado) { SP.parado = false; renderPlayer(); } }
    // prévia de 30 s: o player não achou o login do Spotify neste navegador
    const i = alvo ? ladoMusica(alvo.lado) : -1;
    const previa = i >= 0 && d.duration && d.duration <= 31500 && musicas[i].d > 40;
    if (previa) avisoPrevia();
    if (!alvo || alvo.src === 'yt' && !ytRuim.has(alvo.yt)) return;
    const semComando = agora - SP.cmdEm > 2500 && agora - SP.trocouEm > 3000;
    if (souDono) {
      if (fim && alvo.tocando) return fimDaMusica(d.duration);
      if (andando && alvo.tocando && SP.esperaInicio) {
        if (agora - SP.seekEm < 4000 && Math.abs(pos - alvo.pos) > 2500) return; // o pulo para onde ele mandou ainda vai pegar
        return recomecarRelogio(pos);
      }
      // o dono mexeu no próprio player do Spotify (play/pause lá dentro): vale para a sala toda
      if (semComando && !fim) {
        if (alvo.tocando && d.isPaused && !d.isBuffering && tocavaAntes) return mudarPeloPlayer(false, pos);
        if (!alvo.tocando && andando && !SP.querTocar) return mudarPeloPlayer(true, pos);
      }
      if (andando && alvo.tocando) {
        const diff = pos - esperado(alvo);
        if (Math.abs(diff) <= 3000) { if (agora - SP.seekEm > 1500) { alvo.pos = pos; alvo.em = Date.now(); SP.repulos = 0; } }
        else if (agora - SP.seekEm < 6000 && SP.repulos < 3) { if (agora - SP.seekEm > 2000) { SP.repulos++; spSeek(esperado(alvo)); } } // o pulo ainda não pegou: pede de novo
        else if (semComando) mudarPeloPlayer(true, pos); // o dono pulou no próprio player do Spotify
      }
      // o Spotify começou atrasado um play que já não vale (o dono pausou antes de ele começar): para
      if (!alvo.tocando && !d.isPaused && SP.querTocar && agora - SP.cmdEm > 800) spComando('pause');
      return;
    }
    // quem acompanha: saiu mais de 2,5 s do dono, pula para o lugar certo
    if (!previa && alvo.tocando && andando && agora - SP.seekEm > 4000 && agora - SP.trocouEm > 2500) {
      const quer = esperado(alvo);
      if (Math.abs(quer - pos) > 2500 && quer < (d.duration || Infinity) - 1000) spSeek(quer);
    }
    // o dono pausou e este player continuou (ou a pessoa apertou play no player): para de novo
    if (!alvo.tocando && !d.isPaused && agora - SP.cmdEm > 1500) spComando('pause');
  }
  // dono: a música chegou ao fim; fica parada no fim para todo mundo
  function fimDaMusica(dur) {
    SP.esperaInicio = 0;
    alvo = Object.assign({}, alvo, { tocando: false, pos: dur, em: Date.now() });
    pub.tocando = Object.assign({}, pub.tocando, { tocando: false, pos: dur });
    enviarEstado(); renderPlayer();
  }
  function mudarPeloPlayer(tocando, pos) {
    SP.esperaInicio = 0;
    alvo = Object.assign({}, alvo, { tocando, pos, em: Date.now() });
    pub.tocando = Object.assign({}, pub.tocando, { tocando, pos });
    enviarEstado(); render();
  }
  // a duração de verdade do que está tocando (a prévia do Spotify tem 30 s; o clipe tem a dele)
  function durAgora() {
    if (!alvo) return 0;
    if (alvo.src === 'yt' && !ytRuim.has(alvo.yt) && yt && ytPronto && ytVid === alvo.yt) return (yt.getDuration() || 0) * 1000;
    const i = ladoMusica(alvo.lado);
    if (i < 0) return 0;
    return SP.uri === spUriDe(i) && SP.dur ? SP.dur : musicas[i].d * 1000;
  }
  const acabou = (ms) => { const d = durAgora(); return d > 0 && ms >= d - 1500; };
  const spAtivo = () => !!alvo && !(alvo.src === 'yt' && !ytRuim.has(alvo.yt)) && !pelaTransmissao() && ladoMusica(alvo.lado) >= 0;
  // dono: enquanto o Spotify dele não começa a tocar (carregando, ou travado e sendo consertado), o relógio da
  // sala espera; a música começa de onde ele mandou, não alguns segundos adiante. No máximo 10 s.
  const esperandoInicio = () => souDono && !!alvo && alvo.tocando && SP.esperaInicio > 0 && performance.now() - SP.esperaInicio < 10000 && spAtivo();
  const posSala = (a) => (a === alvo && esperandoInicio() ? a.pos : esperado(a));
  function esperarInicio() { if (souDono) SP.esperaInicio = performance.now(); }

  // conserta o player que não está tocando: troca pela reserva (na hora); sem reserva pronta, carrega a
  // música de novo e já prepara uma reserva; depois disso, alterna entre carregar de novo e criar outro player
  function spConsertar() {
    const agora = performance.now();
    if (RES.pronto && RES.ctrl) { SP.tentativas++; spUsarReserva(); }
    else if (RES.criando && agora - RES.criadoEm < 8000 && SP.tentativas > 0) return; // a reserva já vem
    else {
      SP.tentativas++;
      if (SP.tentativas % 2 || !SP.pronto) spRecarregar(); else spRecriar();
      spCriarReserva();
    }
    // quem acompanha e não sai do lugar: talvez o navegador tenha barrado o som (pede um clique)
    if (!souDono && SP.tentativas >= 3 && !SP.parado) { SP.parado = true; renderPlayer(); }
  }

  // o vigia: a cada meio segundo confere se o Spotify está fazendo o que devia e conserta
  setInterval(() => {
    if (!musicas.length) return;
    $('cm-sp').hidden = soYT();
    if (soYT()) return spDesligar();
    const agora = performance.now();
    // ainda na tela inicial: o player já vai carregando, mas o Spotify só termina de carregar com ele à mostra;
    // o prazo de 15 s para ficar pronto começa a contar quando a Copa aparece
    if ($('play').hidden) { if (SP.criando && !SP.pronto) SP.criadoEm = agora; else if (!SP.ctrl && !SP.criando) spCriar(); return; }
    if (SP.criando && !SP.pronto && agora - SP.criadoEm > 15000 && !RES.criando) { if (SP.ctrl) spRecriar(); else { SP.criando = false; SP.geracao = ++spSeq; } return; }
    if (RES.criando && !RES.pronto && agora - RES.criadoEm > 15000) spSemReserva();
    const ativo = spAtivo();
    if (!SP.pronto) {
      // demorando para carregar: uma reserva carrega junto, e fica o player que ficar pronto primeiro
      if (SP.criando && agora - SP.criadoEm > 5000) { if (RES.pronto && RES.ctrl) spUsarReserva(); else spCriarReserva(); }
      else if (!SP.ctrl && !SP.criando && (ativo || !SP.recriacoes)) spCriar();
      return;
    }
    // o player sumiu da página: a reserva entra (ou cria outro) na hora
    if (!SP.caixa || !SP.caixa.isConnected || !SP.caixa.querySelector('iframe')) { if (RES.pronto && RES.ctrl) spUsarReserva(); else spRecriar(); return; }
    // o dono esperou 10 s e o Spotify dele não começou: o relógio da sala volta a andar de onde parou
    if (SP.esperaInicio && !esperandoInicio()) {
      const venceu = souDono && alvo && alvo.tocando && agora - SP.esperaInicio >= 10000;
      SP.esperaInicio = 0;
      if (venceu) { alvo = Object.assign({}, alvo, { em: Date.now() }); pub.tocando = Object.assign({}, pub.tocando, { pos: alvo.pos }); enviarEstado(); }
    }
    // dono: pela conta a música já acabou, mas o player parou de dar notícia: fecha a música para a sala
    if (souDono && ativo && alvo.tocando && acabou(posSala(alvo)) && agora - SP.at > 4000 && agora - SP.cmdEm > 3000) { SP.tocando = SP.andando = false; return fimDaMusica(durAgora()); }
    // nada deve tocar no Spotify (clipe, transmissão do dono, nada tocando): se tocar, para
    if (!ativo) { if (SP.tocando && agora - SP.cmdEm > 2500) spComando('pause'); spSemReserva(); return; }
    const deve = alvo.tocando && somLiberado && !acabou(posSala(alvo)) && !SP.fim;
    // a reserva fica pronta atrás do player, sem disputar com ele: só depois que ele já carregou e já está
    // tocando (ou parado de propósito); se ele travar antes disso, o conserto cria a reserva na hora
    if (!RES.caixa && agora - SP.prontoEm > 3000 && (!deve || agora - SP.ultimoAndando < 1500)) spCriarReserva();
    if (!deve) { if (SP.tocando && !SP.fim && agora - SP.cmdEm > 2500) spComando('pause'); return; }
    if (agora - SP.ultimoAndando < 2500) { SP.tentativas = 0; return; } // tocando direitinho
    if (!souDono && SP.parado) return; // esperando o clique de quem acompanha
    // espera o Spotify obedecer: tocar costuma levar menos de 1 s e trocar de música uns 1,5 s; se ele diz
    // que está tocando mas o tempo não anda (carregando o som), espera mais um pouco
    const carregando = SP.tocando && agora - SP.at < 2500;
    if (agora - SP.cmdEm < (carregando ? 4000 : 1500) || agora - SP.trocouEm < (carregando ? 4500 : 2500)) return;
    spConsertar();
  }, 500);

  // YouTube (clipe): o vídeo aparece em cima da capa de quem está tocando
  let yt = null, ytPronto = false, ytVid = '', ytCarga = null, ytEstado = -1, ytSeekEm = 0, ytCmdEm = 0, ytCriadoEm = 0, ytTravouEm = 0, ytRecargas = 0;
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
  // o clipe não toca (erro, ou o player do YouTube não carregou): essa música vai pelo Spotify
  // a música é da lista com vídeo fixo (Copa 2026): é só YouTube; tenta de novo em vez de ir para o Spotify
  const ytFixo = (vid) => !!vid && musicas.some((m) => m.y === vid);
  // vídeo da lista que não toca: o YouTube tirou do ar (100), não deixa tocar fora do site ou pede idade (101/150),
  // ou falhou várias vezes seguidas. Continua tentando (pode ser passageiro), mas o dono fica sabendo e pode seguir
  const ytErros = new Map(), ytAvisado = new Set();
  function ytFalhou(vid, codigo) {
    if (ytFixo(vid)) {
      const n = (ytErros.get(vid) || 0) + 1;
      ytErros.set(vid, n);
      if (souDono && !ytAvisado.has(vid) && ([100, 101, 150].includes(codigo) || n >= 3)) {
        ytAvisado.add(vid);
        const m = musicas.find((x) => x.y === vid);
        note('⚠ O YouTube não está deixando tocar "' + (m ? m.t : 'esta música') + '"' + (codigo === 100 ? ' (o vídeo saiu do ar)' : [101, 150].includes(codigo) ? ' (o vídeo não toca fora do YouTube)' : '') + '. Dá para seguir: abra a votação mesmo assim ou use "Revelar sem o chat".', true);
      }
      if (ytVid === vid) ytVid = ''; // força carregar o vídeo de novo
      ytCriadoEm = ytCriadoEm && !ytPronto ? performance.now() : ytCriadoEm; // o player ainda não carregou: espera mais 15 s
      setTimeout(() => seguir(true), n >= 3 ? 6000 : 1500);
      return;
    }
    if (vid) ytRuim.add(vid);
    if (ytVid === vid) ytVid = '';
    if (souDono && alvo && pub.tocando && pub.tocando.src === 'yt' && pub.tocando.yt === vid) {
      alvo = Object.assign({}, alvo, { src: 'sp' });
      pub.tocando = Object.assign({}, pub.tocando, { src: 'sp', yt: '' });
      enviarEstado();
    }
    seguir(true);
  }
  function ytSeguir(a, forcarPos) {
    $('cm-video').hidden = !a.tocando; // pausado: as duas capas voltam ao tamanho normal
    $('cm-video').dataset.lado = String(a.lado);
    encaixarClipe();
    if (!yt) {
      if (!ytCriadoEm) {
        ytCriadoEm = performance.now();
        ytApi().then((Y) => {
          if (yt) return;
          yt = new Y.Player('cm-yt', {
            width: 1280, height: 720,
            playerVars: { autoplay: 0, controls: 0, rel: 0, playsinline: 1, modestbranding: 1, iv_load_policy: 3, disablekb: 1, cc_load_policy: 0 },
            events: {
              onReady: () => { ytPronto = true; ytSemLegenda(); ytVolume(); seguir(true); },
              onStateChange: (e) => {
                const antes = ytEstado;
                ytEstado = e.data;
                if (e.data === 1 || e.data === 3 || e.data === 5) { ytSemLegenda(); ytVolume(); }
                if (e.data === 1 && antes !== 1 && souDono && alvo && alvo.tocando && alvo.src === 'yt' && alvo.yt === ytVid) ytAcertarSala();
                // o clipe acabou: para no fim para todo mundo
                if (e.data === 0 && souDono && alvo && alvo.tocando && alvo.src === 'yt' && alvo.yt === ytVid) fimDaMusica((yt.getDuration() || 0) * 1000);
              },
              onError: (e) => ytFalhou(ytVid, e && e.data)
            }
          });
        });
      }
      return;
    }
    if (!ytPronto) return;
    const quer = esperado(a) / 1000;
    if (ytVid !== a.yt) {
      ytVid = a.yt; ytCmdEm = performance.now(); ytTravouEm = 0; ytRecargas = 0;
      if (a.tocando && somLiberado) yt.loadVideoById({ videoId: a.yt, startSeconds: quer }); else yt.cueVideoById({ videoId: a.yt, startSeconds: quer });
      return;
    }
    if (a.tocando && somLiberado) {
      if (acabou(esperado(a))) return;
      if (ytEstado !== 1 && ytEstado !== 3) { ytCmdEm = performance.now(); yt.playVideo(); }
      if (forcarPos) { yt.seekTo(quer, true); ytSeekEm = performance.now(); }
    } else if (ytEstado === 1 || ytEstado === 3) { ytCmdEm = performance.now(); yt.pauseVideo(); }
  }
  // volume: de cada um, no próprio navegador (não muda nada para a sala)
  const VOL_KEY = 'conteudinho:cm-volume';
  let volume = Number(load(VOL_KEY, 100));
  if (!(volume >= 0 && volume <= 100)) volume = 100;
  let volAntes = volume || 100; // para o 🔇 voltar ao volume de antes
  function ytVolume() { if (yt && ytPronto) { try { if (yt.getVolume() !== volume) yt.setVolume(volume); } catch { /* nada */ } } }
  function pintarVolume() {
    const r = $('cm-volume');
    if (!r) return;
    r.value = String(volume);
    r.style.setProperty('--v', volume + '%');
    r.setAttribute('aria-valuetext', volume + '%');
    $('cm-mudo').textContent = volume === 0 ? '🔇' : volume < 50 ? '🔉' : '🔊';
    $('cm-mudo').setAttribute('aria-label', volume === 0 ? 'Ligar o som' : 'Tirar o som');
  }
  function mudarVolume(v) {
    volume = Math.max(0, Math.min(100, Math.round(v)));
    if (volume) volAntes = volume;
    save(VOL_KEY, volume);
    ytVolume(); pintarVolume();
  }
  // a legenda do próprio YouTube (a automática, ou a que o vídeo liga sozinho) nunca aparece: a legenda é a do site
  function ytSemLegenda() {
    if (!yt) return;
    for (const mod of ['captions', 'cc']) { try { yt.unloadModule(mod); } catch { /* nada */ } }
    try { yt.setOption('captions', 'track', {}); } catch { /* nada */ }
  }
  // dono: a sala segue o tempo do vídeo dele (quando ele começa atrasado, carregando ou depois de um anúncio)
  function ytAcertarSala() {
    let pos = 0;
    try { pos = (yt.getCurrentTime() || 0) * 1000; } catch { return; }
    if (Math.abs(pos - esperado(alvo)) < 300) return;
    alvo = Object.assign({}, alvo, { pos, em: Date.now() });
    pub.tocando = Object.assign({}, pub.tocando, { pos });
    enviarEstado();
  }
  function ytPausar() {
    $('cm-video').hidden = true;
    encaixarClipe();
    if (yt && ytPronto && (ytEstado === 1 || ytEstado === 3)) { ytCmdEm = performance.now(); yt.pauseVideo(); }
  }
  // o vigia do clipe: o player do YouTube não carregou em 15 s, ou o clipe não obedece
  setInterval(() => {
    if (!alvo || alvo.src !== 'yt' || ytRuim.has(alvo.yt)) return;
    const agora = performance.now();
    if (!ytPronto) { if (ytCriadoEm && agora - ytCriadoEm > 15000) ytFalhou(alvo.yt); return; }
    if (ytVid !== alvo.yt) return;
    const deve = alvo.tocando && somLiberado && !acabou(esperado(alvo));
    try {
      if (deve && ytEstado !== 1 && ytEstado !== 3 && ytEstado !== 0 && agora - ytCmdEm > 3000) { ytCmdEm = agora; yt.playVideo(); }
      else if (!deve && ytEstado === 1 && agora - ytCmdEm > 2000) { ytCmdEm = agora; yt.pauseVideo(); }
      // o vídeo ficou carregando mais de 6 s: carrega de novo no mesmo ponto; travou de novo duas vezes, essa música vai pelo Spotify
      if (deve && ytEstado === 3) {
        if (!ytTravouEm) ytTravouEm = agora;
        else if (agora - ytTravouEm > 6000) {
          ytTravouEm = agora;
          if (++ytRecargas > 2 && !ytFixo(alvo.yt)) return ytFalhou(alvo.yt);
          ytCmdEm = agora;
          yt.loadVideoById({ videoId: alvo.yt, startSeconds: souDono ? yt.getCurrentTime() : esperado(alvo) / 1000 });
        }
      } else if (ytEstado === 1) { ytTravouEm = 0; ytRecargas = 0; }
      // dono: o vídeo dele andou diferente do relógio da sala (travou para carregar, anúncio): a sala segue o vídeo
      if (souDono && deve && ytEstado === 1 && agora - ytSeekEm > 1500) {
        const tem = yt.getCurrentTime() * 1000;
        if (Math.abs(tem - esperado(alvo)) > 400) ytAcertarSala();
      }
      // quem acompanha: confere o tempo do vídeo; saiu mais de 0,5 s do dono, pula para o lugar certo
      // (um pouquinho adiante, o tempo que o YouTube leva para pular)
      if (!souDono && deve && ytEstado === 1 && agora - ytSeekEm > 2000) {
        const quer = esperado(alvo) / 1000, tem = yt.getCurrentTime();
        if (Math.abs(quer - tem) > 0.5 && quer < (yt.getDuration() || Infinity) - 1) { yt.seekTo(quer + 0.15, true); ytSeekEm = agora; }
      }
    } catch { /* o player do YouTube ainda não está inteiro */ }
  }, 500);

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
    const L = { lines: [], id: null, tr: undefined, br: !!musicas[i].br };
    letras.set(i, L);
    if (L.br) return L; // música brasileira: sem legenda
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
      L.lang = j.lang || '';
      L.tr = Array.isArray(j.lines) && j.lines.length === L.lines.length && j.lines.some((x) => x) ? j.lines : false;
    } catch { L.tr = undefined; }
    letraKey = '';
  }
  // as duas músicas do confronto (e as do próximo) já vão sendo preparadas
  function prepararLetras() {
    for (const lado of [1, 2]) { const i = ladoMusica(lado); if (i >= 0) letraDe(i); }
  }
  let letraKey = '';
  function dicaTraducao(L) {
    const d = $('cm-tr-dica');
    if (!d) return;
    const t = !L || !trOn() || L.br ? '' : !L.lines.length ? '(esta música não tem letra)' : L.lang === 'pt' ? '(esta música já é em português)' : L.tr === null ? '(traduzindo…)' : L.tr === false ? '(sem tradução para esta música)' : '';
    if (d.textContent !== t) d.textContent = t;
  }
  function renderLetra() {
    const box = $('cm-letra');
    const i = alvo ? ladoMusica(alvo.lado) : -1;
    const L = i >= 0 ? letras.get(i) : null;
    dicaTraducao(L);
    // com o clipe, a letra só aparece se o vídeo tiver a mesma duração da música (senão sai fora do tempo)
    // (o = em que segundo do clipe a música começa: conferido à mão, então a letra vale mesmo com o clipe mais longo)
    const offClip = alvo && alvo.src === 'yt' && !ytRuim.has(alvo.yt) && yt && ytPronto && musicas[i].o == null && Math.abs((yt.getDuration() || 0) - musicas[i].d) > 3;
    if (!trOn() || !L || L.br || !L.lines.length || offClip || !alvo) { if (!box.hidden) { box.hidden = true; letraKey = ''; } return; }
    box.hidden = false;
    box.dataset.lado = String(alvo.lado);
    const pos = tempoDaMusica(i, posOuvida() + 250);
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
    if (name === 'setup') renderSetup();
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
  function antesDeComecar(seguir, e) { if (soYT(e) || load(COOKIE_KEY, false)) seguir(); else pedirCookies(seguir); }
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
    if (!n || n.dataset.previa || pelaTransmissao()) return; // pela transmissão do dono, o Spotify daqui não toca
    save(COOKIE_KEY, false);
    n.dataset.previa = '1';
    n.classList.add('error');
    n.replaceChildren(el('strong', { text: '⚠ O Spotify está tocando só a prévia de 30 s (o navegador escondeu o seu login). ' }), btn('Ver como liberar', 'link-btn', () => pedirCookies(null)));
  }

  const btn = (text, cls, fn, extra) => { const b = el('button', Object.assign({ type: 'button', class: cls, text }, extra)); b.addEventListener('click', fn); return b; };

  // vinheta de fase nova: uns 3,5 s por cima do palco (vai para a live), sem travar nada
  let vinhetaT = 0;
  function vinhetaFase(r) {
    const box = $('cm-vinheta');
    if (!box || r <= 0) return;
    const j = JOGOS[r];
    box.replaceChildren(
      el('small', { text: 'Fim da ' + FASES[r - 1].replace(/^Fase/, 'fase') }),
      el('strong', { text: FASES[r] }),
      el('span', { text: j > 1 ? 2 * j + ' músicas · ' + j + ' confrontos' : 'Valendo a taça' })
    );
    box.hidden = false;
    box.classList.remove('on');
    void box.offsetWidth; // recomeça a animação
    box.classList.add('on');
    clearTimeout(vinhetaT);
    vinhetaT = setTimeout(() => { box.classList.remove('on'); box.hidden = true; }, 3700);
  }

  // chamado a cada foto nova da sala
  let ultimoTocando = '', ultimoJogo = -2, ultimaVotacao = '', ultimoSom = null, perguntouCookies = false;
  function aoMudarSala() {
    if (!souDono) {
      const s = pelaTransmissao();
      if (s !== ultimoSom) {
        const antes = ultimoSom;
        ultimoSom = s;
        if (s) note('Esta sala ouve pela transmissão do dono (Parsec, Discord...): o som da Copa não toca aqui, para não sair em dobro.');
        else if (antes === true) note('');
        seguir(true);
      }
      // ouvindo pelo próprio Spotify: o aviso dos cookies (uma vez; pela transmissão não precisa, mas vale se o dono trocar)
      if (!perguntouCookies && snap && !s && !soYT()) { perguntouCookies = true; if (!load(COOKIE_KEY, false)) pedirCookies(() => {}); }
    }
    const jogo = jogoAtual();
    // a fase acabou e começou a próxima: a vinheta (não na hora de abrir a página no meio da Copa, nem no fim)
    if (jogo !== ultimoJogo && ultimoJogo >= 0 && jogo > ultimoJogo && jogo < TOTAL && faseDe(jogo) > faseDe(ultimoJogo)) vinhetaFase(faseDe(jogo));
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
    meter.hidden = amigos(); // entre amigos não tem chat
    meter.classList.toggle('tem', !!tot);
    meter.querySelector('u').style.transform = 'scaleX(' + (v / 100) + ')';
    meter.querySelector('b').textContent = tot ? v + '%' : '–';
    meter.querySelector('.cm-lab').textContent = 'Chat de todos' + (tot ? ' · ' + c + (c === 1 ? ' voto' : ' votos') : '');
    meter.querySelector('small').textContent = 'digite ' + lado + ' no chat';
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
    // q: o vídeo é a capa quadrada no meio de faixas pretas (a faixa oficial do YouTube Music): mostra só o quadrado
    const im = ladoMusica(lado), quadrado = im >= 0 && !!musicas[im].q;
    v.classList.toggle('quadrado', quadrado);
    let w, h;
    if (quadrado) w = h = Math.min(r.width, r.height);
    else { w = r.width; h = (w * 9) / 16; if (h > r.height) { h = r.height; w = (h * 16) / 9; } }
    v.style.left = (r.left - a.left + (r.width - w) / 2).toFixed(1) + 'px';
    v.style.top = (r.top - a.top + (r.height - h) / 2).toFixed(1) + 'px';
    v.style.width = w.toFixed(1) + 'px';
    v.style.height = h.toFixed(1) + 'px';
    // o player em tamanho cheio (o YouTube manda a resolução pelo tamanho dele), encolhido para a altura da caixa;
    // na capa quadrada, o 16:9 fica mais largo que a caixa e é centralizado (as faixas pretas ficam de fora)
    const PW = matchMedia('(max-width: 640px)').matches ? 1280 : 1920, PH = (PW * 9) / 16, s = h / PH;
    v.style.setProperty('--yw', PW + 'px');
    v.style.setProperty('--yh', PH + 'px');
    v.style.setProperty('--ys', s.toFixed(5));
    v.style.setProperty('--yx', ((w - PW * s) / 2).toFixed(1) + 'px');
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
    const ch = chaveAtual(), novoSorteio = !fim && g >= 0 && r > 0 && g === INICIO[r] && JOGOS[r] > 1 && ch && ch.sem != null; // 1º confronto de uma fase sorteada de novo
    $('cm-jogo').textContent = fim || g < 0 ? '' : JOGOS[r] > 1 ? 'Confronto ' + (g - INICIO[r] + 1) + ' de ' + JOGOS[r] + (novoSorteio ? ' · 🎲 confrontos sorteados de novo' : '') : 'Valendo a taça';
    $('cm-salatag').textContent = fim || g < 0 ? '' : 'Jogo ' + (g + 1) + ' de ' + TOTAL;
    $('cm-screen').classList.toggle('fim', fim);
    $('cm-screen').classList.toggle('amigos', amigos()); // entre amigos: sem o espaço da câmera e sem a coluna do chat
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
    const chatTxt = (q) => (amigos() ? 'só com o voto de cada um' : q.chat ? 'o chat foi na ' + q.chat + ' (' + pct(q.chat === 1 ? q.c1 : q.c2, q.chat === 1 ? q.c2 : q.c1) + '%)' : q.c1 + q.c2 ? 'o chat empatou' : 'o chat não votou');
    // quantos streamers já votaram (o voto em si só aparece na revelação)
    const sts = p ? p.streamers : [];
    const votaram = sts.length ? ' ' + sts.filter((x) => x.votou).length + ' de ' + sts.length + (sts.some((x) => x.pessoa) || amigos() ? '' : ' streamers') + ' já votaram.' : '';
    if (pub.votacao === 'antes') t = (amigos() ? 'Ouçam as duas e votem: 1 ou 2.' : 'Ouçam as duas: a votação do chat abre já, já.') + votaram;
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
    const itens = amigos() ? [] : [el('li', { class: 'cm-st chat' + (p.chat && chatFechou ? ' v' + p.chat : '') }, [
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
    const k = [souDono, pub.votacao, pub.escolha, !!apurando, jogoAtual(), amigos()].join('|');
    if (box.dataset.k === k) return;
    box.dataset.k = k;
    if (!souDono) { box.replaceChildren(el('small', { class: 'cm-seguindo', text: amigos() ? 'O dono da sala revela o resultado. Seu voto pode mudar até lá.' : 'O dono da sala abre o chat e revela o resultado. Seu voto pode mudar até a revelação.' })); return; }
    const a = [];
    const v = pub.votacao;
    if (v === 'antes' && amigos()) a.push(btn('Revelar resultado', 'btn btn-live', revelar, { title: 'Mostra o voto de cada um' }));
    else if (v === 'antes') a.push(btn('Abrir votação do chat', 'btn', abrirVotacao), seletorTempo(), btn('Revelar sem o chat', 'btn btn-ghost', revelar, { title: 'Decide só com o voto dos streamers: o chat não vota neste confronto' }));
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
      ligarBarra($('cm-seek'));
    }
    $('cm-lados').hidden = !souDono || pub.votacao === 'fim';
    for (const l of [1, 2]) $('cm-t' + l).classList.toggle('on', !!(alvo && alvo.lado === l));
    const i = alvo ? ladoMusica(alvo.lado) : -1;
    const dur = i >= 0 ? durVideo(i) * 1000 : 0, pos = alvo ? Math.min(dur, posAgora()) : 0;
    const on = !!(alvo && alvo.tocando);
    const play = $('cm-play');
    // quem acompanha: o botão só serve para liberar o som (o navegador pede um clique)
    const trans = pelaTransmissao();
    play.textContent = !souDono ? (trans ? '📺' : somLiberado ? '🔊' : '🔈') : on ? '⏸' : '▶';
    play.setAttribute('aria-label', !souDono ? (trans ? 'Ouvindo pela transmissão do dono' : 'Ouvir junto') : on ? 'Pausar' : 'Tocar');
    const pedeClique = !souDono && !trans && !!alvo && alvo.tocando && (!somLiberado || !!SP.parado);
    play.classList.toggle('call', pedeClique);
    $('cm-ouvir').hidden = !pedeClique;
    $('cm-pl-src').textContent = trans ? (alvo ? 'Pela transmissão do dono · música ' + alvo.lado : 'Nada tocando') : !souDono && !somLiberado ? 'Clique no 🔈 para ouvir junto' : pedeClique ? 'O navegador barrou o som: clique para ouvir' : !alvo ? 'Nada tocando' : alvo.src === 'yt' && !ytRuim.has(alvo.yt) ? (soYT() ? 'YouTube' : 'Clipe do YouTube') + ' · música ' + alvo.lado : 'Spotify · música ' + alvo.lado;
    $('cm-pl-t').textContent = i >= 0 ? musicas[i].t : '';
    $('cm-pl-pos').textContent = mmss(pos);
    $('cm-pl-dur').textContent = mmss(dur);
    $('cm-seek').classList.toggle('travado', !souDono);
    $('cm-seek').classList.toggle('arrastando', barra.arrasto != null);
    pintarBarra();
  }
  // barra de avançar/voltar: arrasta com o mouse ou o dedo (a música só pula ao soltar), clique pula na hora,
  // setas andam 5 s; logo depois do pulo a barra fica no ponto escolhido até o player chegar lá (sem voltar e pular)
  const barra = { arrasto: null, pulo: null, raf: 0 };
  function barraDur() { const i = alvo ? ladoMusica(alvo.lado) : -1; return i >= 0 ? durVideo(i) * 1000 : 0; }
  function barraPos() {
    const dur = barraDur();
    if (!dur) return 0;
    if (barra.arrasto != null) return barra.arrasto;
    let pos = Math.min(dur, posAgora());
    if (barra.pulo) {
      if (performance.now() > barra.pulo.ate || Math.abs(pos - barra.pulo.ms) < 1200) barra.pulo = null;
      else pos = barra.pulo.ms + (alvo && alvo.tocando ? performance.now() - barra.pulo.em : 0);
    }
    return Math.max(0, Math.min(dur, pos));
  }
  function pintarBarra() {
    const el = $('cm-seek');
    if (!el) return;
    const dur = barraDur(), pos = barraPos();
    const f = dur ? Math.min(100, (pos / dur) * 100) : 0;
    el.firstChild.style.width = f + '%';
    el.lastChild.style.left = f + '%';
    el.setAttribute('aria-valuenow', String(Math.round(pos / 1000)));
    el.setAttribute('aria-valuemax', String(Math.round(dur / 1000)));
    el.setAttribute('aria-valuetext', mmss(pos) + ' de ' + mmss(dur));
    if (barra.arrasto != null || barra.pulo) $('cm-pl-pos').textContent = mmss(pos);
  }
  // a barra anda suave (a cada quadro), não aos saltos de 1/4 de segundo
  function animarBarra() {
    barra.raf = requestAnimationFrame(animarBarra);
    if (!$('play').hidden && alvo && (alvo.tocando || barra.arrasto != null || barra.pulo)) pintarBarra();
  }
  function barraPular(ms) {
    const dur = barraDur();
    ms = Math.max(0, Math.min(ms, dur - 1000));
    barra.pulo = { ms, em: performance.now(), ate: performance.now() + 4000 };
    irPara(ms);
    pintarBarra();
  }
  function ligarBarra(el) {
    const msDe = (e) => { const r = el.getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * barraDur(); };
    el.addEventListener('pointerdown', (e) => {
      if (!souDono || !alvo || !barraDur() || (e.pointerType === 'mouse' && e.button !== 0)) return;
      e.preventDefault();
      try { el.setPointerCapture(e.pointerId); } catch (_) {}
      barra.arrasto = msDe(e);
      el.classList.add('arrastando');
      pintarBarra();
    });
    el.addEventListener('pointermove', (e) => { if (barra.arrasto == null) return; barra.arrasto = msDe(e); pintarBarra(); });
    const soltar = (e, vale) => {
      if (barra.arrasto == null) return;
      const ms = e && e.type !== 'lostpointercapture' && e.clientX != null ? msDe(e) : barra.arrasto;
      barra.arrasto = null;
      el.classList.remove('arrastando');
      if (vale) barraPular(ms); else pintarBarra();
    };
    el.addEventListener('pointerup', (e) => soltar(e, true));
    el.addEventListener('pointercancel', (e) => soltar(e, false));
    el.addEventListener('lostpointercapture', (e) => soltar(e, true));
    el.addEventListener('keydown', (e) => {
      if (!souDono || !alvo || !barraDur()) return;
      const pos = barraPos(), passo = { ArrowLeft: -5000, ArrowDown: -5000, ArrowRight: 5000, ArrowUp: 5000, PageDown: -15000, PageUp: 15000 }[e.key];
      if (passo) { e.preventDefault(); barraPular(pos + passo); }
      else if (e.key === 'Home') { e.preventDefault(); barraPular(0); }
      else if (e.key === 'End') { e.preventDefault(); barraPular(barraDur() - 5000); }
    });
    if (!barra.raf) animarBarra();
  }
  // dono: a música que já está tocando pausa/continua; a outra começa do início
  function tocarLado(lado) { if (alvo && alvo.lado === lado) pausarOuTocar(); else tocar(lado); }
  function liberarSom() { somLiberado = true; SP.parado = false; SP.tentativas = 0; seguir(true); renderPlayer(); }
  // o navegador só deixa tocar som depois de um clique na página: qualquer clique serve (o de Entrar, o de votar...),
  // para quem acompanha não ficar sem som só porque não achou o 🔈
  function cliqueLibera(e) {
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
    const campea = musicaDe(F, c.venc[F] || 1, c);
    const vice = musicaDe(F, c.venc[F] === 1 ? 2 : 1, c);
    const semis = [F - 2, F - 1].map((g) => musicaDe(g, c.venc[g] === 1 ? 2 : 1, c));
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
      const a = musicaDe(j, 1, c), b = musicaDe(j, 2, c), v = c.venc[j];
      const aDefinir = faseSorteada(faseVista, c) ? 'a definir' : 'sorteio quando a fase anterior acabar';
      const lado = (i, n) => el('span', { class: 'cm-ch-m' + (v === n ? ' v' : v ? ' x' : '') }, [i >= 0 ? el('img', { src: musicas[i].c, alt: '', loading: 'lazy' }) : null, el('span', { text: i >= 0 ? musicas[i].t + ' · ' + musicas[i].a : aDefinir })]);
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
    const salvo = lerCopaSalva();
    const box = $('cm-retomar');
    if (salvo && salvo.sala && Array.isArray(salvo.ordem)) {
      const E = EDICOES[edDe(salvo.ed)], es = estrutura(E.n), tot = E.n - 1;
      const g = Math.min(tot, salvo.jogo || 0);
      box.hidden = false;
      box.replaceChildren(
        el('h2', { class: 'cm-h', text: 'Sua Copa ' + E.ano + (E.n === 64 ? ' (64 músicas)' : '') + ' em andamento' }),
        el('p', { class: 'note', text: 'Sala ' + salvo.sala + ' · ' + (g >= tot ? 'terminou' : es.FASES[faseDe(g, es.INICIO)] + ', confronto ' + (g + 1) + ' de ' + tot) }),
        el('div', { class: 'cm-retomar-btns' }, [
          btn('Continuar a Copa', 'btn', () => antesDeComecar(() => { copa = salvo; abrirComoDono(); }, salvo.ed)),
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
      if (edEscolhida() !== edDe(e)) return; // trocou de tamanho enquanto carregava
      $('cm-lista-fonte').textContent = '';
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
      if (lerCopaSalva() && !confirm('Criar uma sala nova descarta a Copa que está em andamento. Continuar?')) return;
      antesDeComecar(criar, edEscolhida());
    });
    // convite: pelo link (ou guardado de antes, ao recarregar a página)
    const conviteSalvo = salaUrl && (load(KEY_EU, {})[salaUrl] || {}).convite;
    const convite = conviteUrl || conviteSalvo || '';
    if (/^[A-Z0-9]{6}$/.test(salaUrl) && convite) {
      $('cm-convite-info').textContent = 'Convite para a sala ' + salaUrl + '.';
      $('cm-entrar').hidden = false;
      $('cm-nome-e-box').hidden = false;
      $('cm-entrar').addEventListener('click', () => {
        if (!meuNome()) { $('cm-erro').textContent = 'Conecte o chat da sua live (no alto da página) ou escreva o seu nome para entrar sem live.'; $('cm-nome-e').focus(); return; }
        $('cm-erro').textContent = '';
        abrirComoConvidado(salaUrl, convite);
      });
    }

    $('cm-voto1').addEventListener('click', () => votar(1));
    $('cm-voto2').addEventListener('click', () => votar(2));
    $('cm-pessoa-add').addEventListener('click', adicionarPessoa);
    $('cm-ouvir').addEventListener('click', liberarSom);
    $('cm-som').addEventListener('click', trocarModoSom);
    $('cm-traduzir').checked = trOn();
    $('cm-traduzir').addEventListener('change', () => { save('conteudinho:cm-traduzir', $('cm-traduzir').checked); if ($('cm-traduzir').checked) letras.forEach((L) => traduzir(L)); letraKey = ''; renderLetra(); });
    $('cm-clipes').addEventListener('change', () => { pub.clipes = $('cm-clipes').checked; enviarEstado(); });
    $('cm-volume').addEventListener('input', () => mudarVolume(Number($('cm-volume').value)));
    $('cm-mudo').addEventListener('click', () => mudarVolume(volume ? 0 : volAntes));
    pintarVolume();
    $('cm-convidar').addEventListener('click', async () => {
      const link = location.origin + '/copa-das-musicas?sala=' + sala + '&convite=' + encodeURIComponent(copa.convite);
      try { await navigator.clipboard.writeText(link); note(amigos() ? 'Link de convite copiado. Mande para os amigos: cada um abre, escreve o nome e vota.' : 'Link de convite copiado. Mande só para os streamers (quem tiver o link entra e vota como streamer).'); }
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
    setInterval(() => {
      // o nome só aparece para quem vai jogar sem live (sem o chat conectado, ou numa Copa entre amigos)
      const semLive = !Live.saved().on;
      $('cm-nome').closest('label').hidden = !semLive && setting('cm-modo-voto', 'chat') !== 'amigos';
      if (!$('cm-entrar').hidden) $('cm-nome-e-box').hidden = !semLive;
      $('livebar').hidden = !$('play').hidden && amigos(); if (!$('play').hidden) { renderPlayer(); renderLetra(); renderVotoBtns(); renderStatus(); } }, 250);
    window.addEventListener('beforeunload', (e) => { if (souDono && pub.votacao === 'aberta') { e.preventDefault(); e.returnValue = ''; } });

    liveBar($('livebar'), onChat, null, { semAtraso: true });
    // convite para entrar com a Kick (API oficial): uma vez por visita, se ainda não entrou assim
    Live.oficialOn().then((on) => {
      if (!on || Live.oficial() || sessionStorage.getItem('cm-kick-visto')) return;
      try { sessionStorage.setItem('cm-kick-visto', '1'); } catch { /* nada */ }
      const d = $('cm-kick');
      d.addEventListener('click', (e) => { if (e.target === d) d.close(''); }); // clicar fora fecha
      d.addEventListener('close', () => { if (d.returnValue === 'kick') Live.login(); });
      d.showModal();
    });
    // canal "teste": chat de mentira votando 1 ou 2
    Live.simulator(() => (Math.random() < 0.15 ? ['kkkk', 'que confronto', 'essa é fácil', '10/10'][Math.floor(Math.random() * 4)] : Math.random() < 0.58 ? '1' : '2'));

    Kit.seg('cm-modo-voto', [['chat', '📺 Com o chat da live'], ['amigos', '👥 Só com os amigos (sem live)']], 'cm-modo-voto', 'chat');
    for (const id of ['cm-nome', 'cm-nome-e']) { const i = $(id); i.value = load(NOME_KEY, '') || ''; i.addEventListener('input', () => { save(NOME_KEY, i.value.trim()); }); }
    Kit.seg('cm-modo', [['spotify', '🎧 Cada um ouve no site'], ['transmissao', '📺 Eu transmito o som']], 'cm-modo-som', 'spotify');
    Kit.seg('cm-tamanho', [['128', '128 músicas'], ['64', '64 músicas']], 'cm-tamanho', '128', () => mostrarEdicao(edEscolhida()));
    mostrarEdicao(edEscolhida());
    ytApi(); // a biblioteca do YouTube já vai carregando (a Copa 2026 toca pelo YouTube)
    usarEdicao('2026').then(() => {
      renderSetup();
      // o dono recarregou a página no meio da Copa: volta direto
      const salvo = lerCopaSalva();
      if (salvo && salaUrl && salvo.sala === salaUrl) { copa = salvo; abrirComoDono(); }
      else if (/^[A-Z0-9]{6}$/.test(salaUrl) && convite && (Live.saved().channel || '') && conviteSalvo) abrirComoConvidado(salaUrl, convite);
    });
    // a convite fica visível para o dono
    const mostrarConvite = () => {
      $('cm-convidar').hidden = !souDono; $('cm-pessoa-add').hidden = !souDono; $('cm-clipes').checked = !!pub.clipes;
      const b = $('cm-som');
      b.hidden = !souDono;
      b.textContent = pub.modoSom === 'transmissao' ? '📺 Som: pela sua transmissão' : soYT() ? '🎧 Som: cada um ouve no site' : '🎧 Som: cada um no Spotify';
      if (soYT()) $('cm-clipes-opt').hidden = true; // na 2026 todas já tocam pelo YouTube
    };
    setInterval(mostrarConvite, 1000);
    window.__cm = { vinheta: (r) => vinhetaFase(r), estado: () => ({ souDono, sala, eu, pub, snap, copa, alvo, SP: Object.assign({}, SP, { ctrl: !!SP.ctrl }), contJogo, cont: [...cont], meuVoto, pessoas: [...pessoas] }), chat: onChat, aviso: spAviso, modo: () => ({ modoSom: pub.modoSom, transmissao: pelaTransmissao() }), musicaDe, lerVoto, encaixarClipe, sp: () => SP, res: () => RES, alvoPos: () => (alvo ? posSala(alvo) : 0), irPara, yt: () => (yt && ytPronto ? { t: yt.getCurrentTime(), e: ytEstado, vid: ytVid, esp: alvo ? esperado(alvo) / 1000 : null } : null) };
  }
  init();
})();
