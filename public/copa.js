/*
 * Conteudinho — Copa do Chat: campeonato de futebol de 5 com os viewers.
 * 1) inscrição: quem mandar qualquer mensagem no período entra (com a foto da conta da Kick, se der);
 * 2) times de 5 (1 goleiro + 4 na linha) com atributos sorteados; quem sobra fica de reserva;
 * 3) fase de grupos (todos contra todos) e mata-mata (pênaltis se empatar);
 * 4) cada jogo é simulado lance a lance e animado no campinho;
 * 5) estatísticas: artilheiro, garçom, luva de ouro e craque (a Copa não dá pontos no placar da live).
 *
 * Multi-chat: numa sala (lib/copa-chat.js), vários streamers juntam os chats na mesma Copa. Cada um
 * manda quem se inscreveu no próprio chat; o dono sorteia e simula tudo e manda o campeonato para a
 * sala. Os outros mostram o mesmo jogo, no mesmo ponto da animação (seguem o relógio do dono).
 */
window.Copa = (function () {
  const { $, el, shuffle, liveBar, setting, seg, load, save } = Kit;
  // clubes europeus de verdade: nome, escudo (public/escudos) e cor da camisa
  const CLUBES = [
    ['Real Madrid', 'real-madrid', '#f2f2f2'], ['Barcelona', 'barcelona', '#a50044'], ['Manchester United', 'manchester-united', '#da291c'],
    ['Liverpool', 'liverpool', '#c8102e'], ['Manchester City', 'manchester-city', '#6cabdd'], ['Chelsea', 'chelsea', '#034694'],
    ['Arsenal', 'arsenal', '#ef0107'], ['Bayern de Munique', 'bayern-de-munique', '#dc052d'], ['Juventus', 'juventus', '#1c1c1c'],
    ['Milan', 'milan', '#c8102e'], ['Inter de Milão', 'inter-de-milao', '#0068a8'], ['Paris Saint-Germain', 'paris-saint-germain', '#004170'],
    ['Benfica', 'benfica', '#e83030'], ['Porto', 'porto', '#00428c'], ['Ajax', 'ajax', '#d2122e'], ['Atlético de Madrid', 'atletico-de-madrid', '#cb3524'],
    ['Sevilla', 'sevilla', '#f4f4f4'], ['Borussia Dortmund', 'borussia-dortmund', '#fde100'], ['Tottenham', 'tottenham', '#f4f4f4'],
    ['Napoli', 'napoli', '#12a0d7'], ['Roma', 'roma', '#8e1f2f'], ['Olympique de Marseille', 'olympique-de-marseille', '#2faee0'],
    ['PSV', 'psv', '#ed1c24'], ['Celtic', 'celtic', '#018749'], ['Galatasaray', 'galatasaray', '#fdb912'], ['Sporting', 'sporting', '#008057'],
    ['Leicester City', 'leicester-city', '#003090'], ['Nottingham Forest', 'nottingham-forest', '#dd0000'], ['Aston Villa', 'aston-villa', '#670e36'],
    ['Steaua Bucareste', 'steaua-bucareste', '#e30613'], ['Estrela Vermelha', 'estrela-vermelha', '#e2001a'],
    ['Newcastle', 'eu-newcastle', '#1c1c1c'], ['West Ham', 'eu-west-ham', '#7a263a'], ['Everton', 'eu-everton', '#003399'],
    ['Bayer Leverkusen', 'eu-bayer-leverkusen', '#e32221'], ['RB Leipzig', 'eu-rb-leipzig', '#f4f4f4'], ['Schalke 04', 'eu-schalke-04', '#004d9d'],
    ['Lazio', 'eu-lazio', '#87d8f7'], ['Atalanta', 'eu-atalanta', '#1e71b8'], ['Fiorentina', 'eu-fiorentina', '#482e92'],
    ['Valencia', 'eu-valencia', '#f4f4f4'], ['Villarreal', 'eu-villarreal', '#ffe667'], ['Athletic Bilbao', 'eu-athletic-bilbao', '#ee2523'],
    ['Real Betis', 'eu-real-betis', '#0bb363'], ['Lyon', 'eu-lyon', '#f4f4f4'], ['Monaco', 'eu-monaco', '#e7172b'], ['Feyenoord', 'eu-feyenoord', '#e2001a'],
    ['Fenerbahçe', 'eu-fenerbahce', '#163962'], ['Rangers', 'eu-rangers', '#1b458f'], ['Club Brugge', 'eu-club-brugge', '#005ba9'],
    ['Shakhtar Donetsk', 'eu-shakhtar-donetsk', '#f26522']
  ].map(([name, file, color]) => ({ name, crest: '/escudos/' + file + '.png', color, eu: true }));
  // clubes brasileiros (escudos em public/escudos) e a cor da camisa
  const BRASIL = [
    ['Flamengo', 'flamengo', '#c8102e'], ['Corinthians', 'corinthians', '#f4f4f4'], ['Palmeiras', 'palmeiras', '#006437'], ['São Paulo', 'sao-paulo', '#f4f4f4'],
    ['Santos', 'santos', '#f4f4f4'], ['Vasco', 'vasco', '#1c1c1c'], ['Fluminense', 'fluminense', '#7a1f3d'], ['Botafogo', 'botafogo', '#1c1c1c'],
    ['Grêmio', 'gremio', '#0d80bf'], ['Internacional', 'internacional', '#e30613'], ['Cruzeiro', 'cruzeiro', '#003da5'], ['Atlético Mineiro', 'atletico-mineiro', '#1c1c1c'],
    ['Bahia', 'bahia', '#0057a8'], ['Athletico Paranaense', 'athletico-paranaense', '#c8102e'], ['Fortaleza', 'fortaleza', '#1e3f94'], ['Ceará', 'ceara', '#1c1c1c'],
    ['Sport', 'sport', '#c8102e'], ['Vitória', 'vitoria', '#e30613'], ['Red Bull Bragantino', 'red-bull-bragantino', '#f4f4f4'], ['Coritiba', 'coritiba', '#00693e'],
    ['Goiás', 'goias', '#00693e'], ['Juventude', 'juventude', '#007a3d'], ['Chapecoense', 'chapecoense', '#00a650'], ['América Mineiro', 'america-mineiro', '#00843d'],
    ['Ponte Preta', 'ponte-preta', '#1c1c1c'], ['Guarani', 'guarani', '#00843d'], ['Criciúma', 'criciuma', '#ffd200'], ['Avaí', 'avai', '#005bac'],
    ['Paysandu', 'paysandu', '#6cb4e4'], ['Remo', 'remo', '#002d72'], ['Santa Cruz', 'santa-cruz', '#c8102e'], ['Náutico', 'nautico', '#e30613'],
    ['Portuguesa', 'portuguesa', '#d71920'], ['Bangu', 'bangu', '#f4f4f4'], ['Figueirense', 'figueirense', '#1c1c1c'], ['Mirassol', 'br-mirassol', '#ffd200'],
    ['Atlético Goianiense', 'br-atletico-goianiense', '#c8102e'], ['CRB', 'br-crb', '#c8102e'], ['Vila Nova', 'br-vila-nova', '#c8102e']
  ].map(([name, file, color]) => ({ name, crest: '/escudos/' + file + '.png', color, br: true }));
  // os clubes da Copa: brasileiros e europeus, sempre misturados
  const clubesDaCopa = () => CLUBES.concat(BRASIL);
  const GERAL = 75; // todo time tem o mesmo geral; só os jogadores variam
  const crests = new Map();
  function crestImg(t) {
    if (!crests.has(t.crest)) { const im = new Image(); im.src = t.crest; crests.set(t.crest, im); }
    const im = crests.get(t.crest);
    return im.complete && im.naturalWidth ? im : null;
  }
  // cores de um jogo: se as camisas parecem, o visitante joga de branco (ou de preto)
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const dist = (a, b) => { const x = rgb(a), y = rgb(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); };
  const matchColors = (m) => [m.a.color, [m.b.color, '#f4f4f4', '#1c1c1c', '#fde100'].find((c) => dist(c, m.a.color) > 150) || '#1c1c1c'];
  const isLight = (h) => { const [r, g, b] = rgb(h); return r * 0.3 + g * 0.59 + b * 0.11 > 170; };
  const AV_KEY = 'conteudinho:avatares';
  let phase = 'none', inscritos = new Map(), regTimer = null, regEnds = 0, regTotal = 60000, teams = [], reserves = [], groups = [], bracket = [], stats = {}, queue = [], current = null, anim = null, speed = Number(localStorage.getItem('conteudinho:cp-speed')) || 2;
  let nextId = 1, fimMostrado = 0, tabelaOn = false;
  const avatars = (() => { try { return new Map(Object.entries(JSON.parse(localStorage.getItem(AV_KEY) || '{}'))); } catch { return new Map(); } })();
  const images = new Map();

  // ---------- sala (multi-chat) ----------
  const API = '/api/copa-chat';
  const KEY_SALA = 'conteudinho:copa-chat-sala'; // a sala que eu criei: { sala, dono, convite }
  const KEY_EU = 'conteudinho:copa-chat-eu'; // por sala: { sid, chave, convite }
  let sala = '', souDono = false, minha = null, eu = null, es = null, snap = null, offset = -Infinity, restaurar = false, copaN = 0;
  const multi = () => !!sala;
  const convidado = () => !!sala && !souDono;
  const comando = () => !convidado(); // quem comanda: no modo solo, o próprio streamer; na sala, o dono
  const agoraServ = () => Date.now() + (Number.isFinite(offset) ? offset : 0);

  // cor de cada chat (na ordem em que os streamers entraram na sala: a mesma para todo mundo)
  const CORES = ['#ffd23f', '#3ee6ff', '#ff5ca8', '#7cff6b', '#b38cff', '#ff8f4a', '#4dd4a8', '#ff6b6b', '#6b9bff', '#f5f5f5', '#c6ff3e', '#ffb3e6'];
  const coresCanal = new Map();
  function corCanal(c) {
    if (!multi() || !c) return '';
    c = String(c).toLowerCase();
    if (!coresCanal.has(c)) coresCanal.set(c, CORES[coresCanal.size % CORES.length]);
    return coresCanal.get(c);
  }
  // sorteio repetível (a mesma animação no dono e nos outros)
  function seeded(a) { return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function note(t, erro) { const n = $('cc-note'); n.textContent = t || ''; n.classList.toggle('aa-warn', !!erro); }

  const VIEWS = ['setup', 'espera', 'inscricao', 'times', 'jogo', 'campeao'];
  function view(name) {
    VIEWS.forEach((v) => { $(v).hidden = v !== name; });
    const palco = VIEWS.includes(name) && name !== 'setup';
    $('palco').hidden = !palco;
    document.body.classList.toggle('cc-jogando', palco);
    $('cc-screen').dataset.v = name;
    $('cc-chat-canal').textContent = Live.saved().channel || '';
    document.querySelectorAll('.cc-blk[data-v]').forEach((b) => { b.hidden = !b.dataset.v.split(' ').includes(name); });
    if (name !== 'jogo') { mostrarTabela(false); fecharMapa(true); }
    renderTopo();
    renderDock();
    renderChats();
  }
  function onLiveChange(on) {
    if (multi()) { if (on && !eu) entrar(); return; }
    if (!on && phase !== 'none' && phase !== 'setup') return;
    if (on) { if (phase === 'none') { phase = 'setup'; view('setup'); } } else { phase = 'none'; view('none'); }
  }

  // ---------- fotos dos viewers (canal da conta na Kick) ----------
  // a foto guardada aparece na hora, mas cada pessoa é conferida de novo na Kick uma vez por abertura
  // da página: quem trocou a foto aparece com a nova (e quem ficou sem foto numa falha ganha outra chance)
  let fetching = false;
  const pending = [], checked = new Set();
  function wantAvatar(slug) { if (slug && !checked.has(slug) && !pending.includes(slug)) { pending.push(slug); pump(); } }
  async function pump() {
    if (fetching) return;
    fetching = true;
    while (pending.length) {
      const slug = pending.shift();
      const before = avatars.get(slug);
      try {
        const r = await fetch('https://kick.com/api/v2/channels/' + encodeURIComponent(slug), { headers: { Accept: 'application/json' }, cache: 'no-store' });
        if (r.ok) {
          const j = await r.json();
          const pic = j && j.user && j.user.profile_pic;
          avatars.set(slug, typeof pic === 'string' && pic.startsWith('https://') ? pic : '');
          checked.add(slug);
        } else if (r.status === 404) { avatars.set(slug, ''); checked.add(slug); }
        else if (before === undefined) avatars.set(slug, ''); // a Kick não respondeu: tenta de novo quando a pessoa falar
      } catch { if (before === undefined) avatars.set(slug, ''); }
      // a mais recente fica no fim, para não ser a primeira a sair quando passar de 500
      const now = avatars.get(slug);
      avatars.delete(slug);
      avatars.set(slug, now);
      try { localStorage.setItem(AV_KEY, JSON.stringify(Object.fromEntries([...avatars].slice(-500)))); } catch { /* cheio */ }
      if (now !== before) refreshChip(slug);
      await new Promise((r) => setTimeout(r, 350)); // devagar, para a Kick não bloquear
    }
    fetching = false;
  }
  function imgFor(p) {
    const url = p.slug && avatars.get(p.slug);
    if (!url) return null;
    if (!images.has(url)) { const im = new Image(); im.referrerPolicy = 'no-referrer'; im.src = url; images.set(url, im); }
    const im = images.get(url);
    return im.complete && im.naturalWidth ? im : null;
  }
  const initials = (n) => String(n).replace(/[^\p{L}\p{N}]/gu, '').slice(0, 2).toUpperCase() || '?';
  function avatarEl(p, color) {
    const url = p.slug && avatars.get(p.slug);
    const box = el('span', { class: 'cp-av', style: 'border-color:' + (color || 'var(--line)') });
    if (url) box.append(el('img', { src: url, alt: '', referrerpolicy: 'no-referrer', loading: 'lazy' }));
    else box.textContent = initials(p.name);
    return box;
  }
  function refreshChip(slug) {
    document.querySelectorAll('[data-slug="' + CSS.escape(slug) + '"]').forEach((chip) => {
      const p = [...inscritos.values()].find((x) => x.slug === slug);
      if (p) chip.querySelector('.cp-av').replaceWith(avatarEl(p));
    });
  }

  // ---------- inscrição ----------
  // canal "teste" (chat de mentira): as contas de mentira ganham um prefixo por página, para dois testes não se misturarem na sala
  const TAG_TESTE = Math.random().toString(36).slice(2, 6);
  let paraMandar = [], mandando = false, ultimoOi = 0, fechando = false;
  function openRegistration() {
    inscritos = new Map();
    phase = 'inscricao';
    $('cp-inscritos').replaceChildren();
    $('cp-insc-msg').textContent = '';
    note('');
    const secs = Number(setting('cp-insc', 60));
    regEnds = Date.now() + secs * 1000;
    regTotal = secs * 1000;
    view('inscricao');
    if (multi()) {
      paraMandar = [];
      api('/' + sala + '/inscricao', { headers: donoHdr(), json: { aberta: true, dur: secs, limpar: true } }).catch(() => note('Não deu para abrir a inscrição na sala. Tente de novo.', true));
      publicar();
    }
    clearInterval(regTimer);
    regTimer = setInterval(regTick, 250);
    regTick();
  }
  function regTick() {
    let fim = regEnds;
    if (multi() && snap && snap.insc) {
      if (snap.insc.aberta) { fim = snap.insc.fim - (agoraServ() - Date.now()); regTotal = (snap.insc.dur || 60) * 1000; }
      else if (convidado()) fim = 0;
    }
    const ms = Math.max(0, fim - Date.now());
    const left = Math.ceil(ms / 1000);
    $('cp-insc-timer').textContent = fechando ? '…' : String(left);
    $('cc-timer-arc').style.strokeDashoffset = String(100 - Math.min(1, ms / regTotal) * 100);
    $('cc-timer').classList.toggle('pouco', left <= 10);
    const n = inscritos.size, t = Math.floor(n / 5);
    $('cc-count-n').textContent = String(n);
    $('cp-insc-count').textContent = (n === 1 ? 'inscrito' : 'inscritos') + ' · ' + t + (t === 1 ? ' time' : ' times');
    $('cp-insc-close').disabled = n < 10 || fechando;
    if (left <= 0 && comando() && !fechando && phase === 'inscricao') closeRegistration();
  }
  // chat ao vivo embaixo da câmera (o da live de quem está nesta página), com os emotes da Kick
  const feed = [];
  let feedPend = false;
  const nameColor = (n) => { let h = 0; for (const c of String(n)) h = (h * 31 + c.charCodeAt(0)) % 360; return 'hsl(' + h + ' 75% 68%)'; };
  function msgNodes(text) {
    const out = [], re = /\[emote:(\d+):([^\]]*)\]/g;
    let last = 0, m;
    while ((m = re.exec(text))) {
      if (m.index > last) out.push(document.createTextNode(text.slice(last, m.index)));
      out.push(el('img', { class: 'aa-emote', src: 'https://files.kick.com/emotes/' + m[1] + '/fullsize', alt: m[2], title: m[2] }));
      last = re.lastIndex;
    }
    if (last < text.length) out.push(document.createTextNode(text.slice(last)));
    return out;
  }
  // só as mensagens novas entram (e só elas animam); as mais velhas saem por cima
  function noFeed(msg) {
    feed.push({ name: String(msg.name || 'alguém'), text: String(msg.text || '').slice(0, 300) });
    if (feed.length > 24) feed.splice(0, feed.length - 24);
    if (feedPend) return;
    feedPend = true;
    requestAnimationFrame(() => {
      feedPend = false;
      const box = $('cc-feed');
      box.append(...feed.splice(0).map((m) => el('li', {}, [el('strong', { style: 'color:' + nameColor(m.name), text: m.name }), el('span', {}, msgNodes(m.text))])));
      while (box.children.length > 24) box.firstElementChild.remove();
    });
  }
  function onChat(msg) {
    noFeed(msg);
    torcedor(msg);
    if (phase !== 'inscricao' || !msg.user) return;
    const teste = Live.saved().channel === 'teste';
    const p = { user: teste && multi() ? 't' + TAG_TESTE + '-' + msg.user : msg.user, name: msg.name, slug: msg.slug || (teste ? '' : String(msg.name).toLowerCase().replace(/_/g, '-')) };
    if (multi()) {
      // na sala, a inscrição vale pelo servidor (quem está em dois chats entra uma vez só)
      if (!eu || inscritos.has(p.user) || paraMandar.some((x) => x.user === p.user)) return;
      paraMandar.push(p);
      return;
    }
    if (inscritos.has(p.user) || inscritos.size >= 160) return;
    addInscrito(p);
  }
  function addInscrito(p) {
    inscritos.set(p.user, p);
    const cor = corCanal(p.canal);
    $('cp-inscritos').prepend(el('span', { class: 'cp-chip' + (cor ? ' tem-canal' : ''), 'data-slug': p.slug || '', style: cor ? '--cc:' + cor : '' }, [avatarEl(p), el('span', { text: p.name })]));
    $('cp-inscritos').classList.toggle('muitos', inscritos.size > 70);
    wantAvatar(p.slug);
    if (!multi()) renderChats();
  }
  // manda para a sala quem falou no meu chat (e, de tempos em tempos, um "estou aqui")
  async function mandarInscritos() {
    if (!multi() || !eu || mandando) return;
    const oi = Date.now() - ultimoOi > 10000;
    if (!paraMandar.length && !oi) return;
    const lista = paraMandar.splice(0, 60);
    mandando = true;
    ultimoOi = Date.now();
    try {
      const r = await fetch(API + '/' + sala + '/inscrever', { method: 'POST', headers: { 'X-Streamer': eu.sid + ':' + eu.chave, 'Content-Type': 'text/plain' }, body: JSON.stringify({ lista }) });
      if (r.status === 403 || r.status === 404) { paraMandar.unshift(...lista); entrarDeNovo(); }
      else if (!r.ok) throw new Error();
    } catch { paraMandar.unshift(...lista); }
    mandando = false;
  }
  function syncInscritos(list) {
    if (phase !== 'inscricao') return;
    list.forEach((p) => { if (!inscritos.has(p.user)) addInscrito(p); });
  }
  async function closeRegistration() {
    if (fechando || !comando()) return;
    if (multi()) {
      // fecha na sala e espera uns segundos pelo chat atrasado; aí vale a lista da sala
      fechando = true;
      regTick();
      renderDock();
      note('Fechando a inscrição: esperando as últimas mensagens do chat…');
      try {
        await api('/' + sala + '/inscricao', { headers: donoHdr(), json: { aberta: false } });
        await new Promise((r) => setTimeout(r, 3500));
        await mandarInscritos();
        const j = await api('/' + sala + '/inscricao', { headers: donoHdr(), json: { aberta: false } });
        (j.inscritos || []).forEach((p) => { if (!inscritos.has(p.user)) addInscrito(p); });
      } catch { /* fica com o que já chegou pela sala */ }
      fechando = false;
      note('');
    }
    clearInterval(regTimer);
    if (inscritos.size < 10) {
      $('cp-insc-msg').textContent = 'Precisa de pelo menos 10 pessoas (2 times). Abra a inscrição de novo.';
      voltarAoComeco();
      note('Precisa de pelo menos 10 pessoas (2 times). Abra a inscrição de novo.', true);
      return;
    }
    makeTeams();
    phase = 'times';
    renderTeams();
    view('times');
    publicar();
  }
  // volta para antes da inscrição (na sala, a espera; sozinho, a tela inicial)
  function voltarAoComeco() {
    clearInterval(regTimer);
    stopAnimation();
    current = null;
    phase = multi() ? 'espera' : 'setup';
    if (multi() && souDono) api('/' + sala + '/inscricao', { headers: donoHdr(), json: { aberta: false } }).catch(() => {});
    view(phase);
    publicar();
  }

  // ---------- times e cartinhas ----------
  const rnd = (a, b) => Math.round(a + Math.random() * (b - a));
  // atributos perto do geral dos times: cada jogador ainda tem o seu ponto forte, mas sem 45 nem 98
const attr = () => Math.max(55, Math.min(95, Math.round(GERAL + (Math.random() + Math.random() + Math.random() - 1.5) * 12)));
  const SPREAD = 5; // o geral de cada jogador fica entre GERAL - 5 e GERAL + 5…
  const CRAQUE = 9, CRAQUE_CHANCE = 0.3; // …e em ~30% dos times um craque fica um pouco acima (até GERAL + 9)
  function makeTeams() {
    const players = shuffle([...inscritos.values()]).map((p) => ({ ...p, fin: attr(), pas: attr(), def: attr(), vel: attr(), gk: attr() }));
    const nTeams = Math.min(32, Math.floor(players.length / 5));
    const clubs = shuffle(clubesDaCopa().slice());
    const KEYS = { GOL: ['gk', 'def'], ZAG: ['def', 'pas', 'vel'], ATA: ['fin', 'pas', 'vel'] };
    const ovrOf = (p) => Math.round(p.pos === 'GOL' ? (p.gk * 3 + p.def) / 4 : p.pos === 'ZAG' ? (p.def * 2 + p.pas + p.vel) / 4 : (p.fin * 2 + p.pas + p.vel) / 4);
    teams = [];
    for (let i = 0; i < nTeams; i++) {
      const five = players.slice(i * 5, i * 5 + 5);
      // goleiro: quem tem o melhor atributo de goleiro; zagueiros: melhor defesa; atacantes: o resto
      five.sort((a, b) => b.gk - a.gk);
      const gk = five[0];
      const line = five.slice(1).sort((a, b) => b.def - a.def);
      const squad = [gk, line[0], line[1], line[2], line[3]];
      squad.forEach((p, k) => { p.pos = k === 0 ? 'GOL' : k < 3 ? 'ZAG' : 'ATA'; p.team = i; p.ovr = ovrOf(p); });
      // equilibra: cada jogador ganha um geral perto do GERAL e os 5 somam GERAL x 5 (o time fica com o GERAL)
      const target = squad.map(() => GERAL + rnd(-SPREAD, SPREAD));
      const craque = Math.random() < CRAQUE_CHANCE ? Math.floor(Math.random() * 5) : -1;
      if (craque >= 0) target[craque] = GERAL + rnd(SPREAD + 1, CRAQUE);
      for (let guard = 0; guard < 100; guard++) {
        const diff = GERAL * 5 - target.reduce((a, b) => a + b, 0);
        if (!diff) break;
        // o craque fica como está: os outros compensam
        const d = Math.sign(diff), can = target.map((t, k) => k).filter((k) => k !== craque && Math.abs(target[k] + d - GERAL) <= SPREAD);
        target[can[Math.floor(Math.random() * can.length)]] += d;
      }
      // chega no geral de cada um subindo/descendo 1 ponto em todos os atributos da posição
      squad.forEach((p, k) => {
        for (let guard = 0; guard < 200 && p.ovr !== target[k]; guard++) {
          const d = Math.sign(target[k] - p.ovr);
          KEYS[p.pos].forEach((key) => { p[key] = Math.max(40, Math.min(99, p[key] + d)); });
          p.ovr = ovrOf(p);
        }
      });
      const club = clubs[i % clubs.length];
      teams.push({ id: i, name: club.name, crest: club.crest, color: club.color, players: squad, ovr: Math.round(squad.reduce((s, p) => s + p.ovr, 0) / 5) });
    }
    reserves = players.slice(nTeams * 5);
    stats = {};
    players.forEach((p) => { stats[p.user] = { p, gols: 0, assist: 0, defesas: 0, sofridos: 0, jogos: 0, semSofrer: 0, notaSum: 0, mvps: 0 }; });
    buildTournament();
  }
  // os times na tela: cartões que cabem todos no palco (mais times, mais colunas)
  function renderTeams() {
    const n = teams.length;
    $('cp-times-info').textContent = n + ' times de 5 · ' + groups.length + (groups.length === 1 ? ' grupo' : ' grupos') + (reserves.length ? ' · ' + reserves.length + ' na reserva' : '');
    const cols = n <= 2 ? 2 : n <= 6 ? 3 : n <= 12 ? 4 : n <= 20 ? 5 : 6;
    const box = $('cp-times');
    box.style.setProperty('--cols', cols);
    box.style.setProperty('--rows', Math.ceil(n / cols));
    box.classList.toggle('denso', Math.ceil(n / cols) > 3);
    // sorteio como abrir pacote: os times viram um atrás do outro, mas tudo acaba em uns 6 s (com 2 ou com 32 times)
    const passo = Math.round(Math.max(110, Math.min(700, 5500 / n)));
    box.replaceChildren(...teams.map((t, i) => el('div', { class: 'cp-team', style: '--tc:' + t.color + ';--d:' + i * passo + 'ms' }, [
      el('div', { class: 'cp-team-head' }, [el('img', { class: 'cp-crest-lg', src: t.crest, alt: '' }), el('strong', { text: t.name }), el('span', { class: 'cp-ovr', text: String(t.ovr) })]),
      el('ol', { class: 'cp-cards' }, t.players.map((p, k) => {
        const cor = corCanal(p.canal);
        return el('li', { class: 'cp-card' + (cor ? ' tem-canal' : '') + (p.ovr >= GERAL + 6 ? ' craque' : ''), style: '--k:' + k + (cor ? ';--cc:' + cor : '') }, [
          avatarEl(p, t.color),
          el('span', { class: 'cp-card-name' }, [el('strong', { text: p.name }), el('small', { text: p.pos === 'GOL' ? 'GOL ' + p.gk + ' · DEF ' + p.def : 'FIN ' + p.fin + ' · PAS ' + p.pas + ' · VEL ' + p.vel })]),
          el('span', { class: 'cp-pos', text: p.pos + ' ' + p.ovr })
        ]);
      }))
    ])));
    $('cc-gmini').replaceChildren(...groups.map((gr) => el('div', { class: 'cc-gm' }, [el('strong', { text: 'Grupo ' + gr.name }), el('ul', {}, gr.teams.map((t) => el('li', {}, [teamTag(t)])))])));
  }

  // ---------- campeonato ----------
  function buildTournament() {
    const T = teams.length;
    // grupos de 3 a 5 times; número de grupos é potência de 2 (para o mata-mata fechar certinho)
    let g = 1;
    while (g * 2 * 3 <= T && g < 8) g *= 2;
    const order = shuffle(teams.slice());
    groups = Array.from({ length: g }, (_, i) => ({ name: String.fromCharCode(65 + i), teams: [], table: {} }));
    order.forEach((t, i) => groups[i % g].teams.push(t));
    groups.forEach((gr) => gr.teams.forEach((t) => { gr.table[t.id] = { t, j: 0, v: 0, e: 0, d: 0, gp: 0, gc: 0, pts: 0 }; }));
    queue = [];
    nextId = 1;
    // rodadas dos grupos (todos contra todos), intercalando os grupos
    const rounds = groups.map((gr) => roundRobin(gr.teams).map((r) => r.map(([a, b]) => ({ a, b, fase: 'Grupo ' + gr.name, group: gr }))));
    const maxR = Math.max(...rounds.map((r) => r.length));
    for (let r = 0; r < maxR; r++) rounds.forEach((gr) => (gr[r] || []).forEach((m) => { m.id = nextId++; queue.push(m); }));
    bracket = [];
  }
  function roundRobin(list) {
    const t = list.slice();
    if (t.length % 2) t.push(null);
    const n = t.length, out = [];
    for (let r = 0; r < n - 1; r++) {
      const games = [];
      for (let i = 0; i < n / 2; i++) { const a = t[i], b = t[n - 1 - i]; if (a && b) games.push(r % 2 ? [b, a] : [a, b]); }
      out.push(games);
      t.splice(1, 0, t.pop());
    }
    return out;
  }
  // quantos times passam para o mata-mata: 2 por grupo; com 1 grupo só de 5 ou mais times, passam 4 (semifinal e final)
  const semiDoGrupo = () => groups.length === 1 && groups[0].teams.length >= 5;
  const vagasPorGrupo = () => (semiDoGrupo() ? 4 : 2);
  const sorted = (gr) => Object.values(gr.table).sort((x, y) => y.pts - x.pts || (y.gp - y.gc) - (x.gp - x.gc) || y.gp - x.gp || x.t.id - y.t.id); // empate em tudo: ordem fixa (a mesma em todas as telas da sala)
  function nextKnockoutRound() {
    if (!bracket.length) {
      // classificados: 2 por grupo (1 grupo só: final entre os 2 primeiros; 1 grupo de 5: semifinal 1º x 4º e 2º x 3º)
      const firsts = groups.map((gr) => sorted(gr)[0].t), seconds = groups.map((gr) => sorted(gr)[1] ? sorted(gr)[1].t : null);
      const pairs = [];
      if (semiDoGrupo()) { const s = sorted(groups[0]).map((r) => r.t); pairs.push([s[0], s[3]], [s[1], s[2]]); }
      else if (groups.length === 1) pairs.push([firsts[0], seconds[0]]);
      else for (let i = 0; i < groups.length; i += 2) { pairs.push([firsts[i], seconds[i + 1]]); pairs.push([firsts[i + 1], seconds[i]]); }
      bracket.push(pairs.filter(([a, b]) => a && b).map(([a, b]) => ({ a, b })));
    } else {
      const last = bracket[bracket.length - 1];
      if (last.length === 1) return false;
      const winners = last.map((m) => m.winner);
      const next = [];
      for (let i = 0; i < winners.length; i += 2) next.push({ a: winners[i], b: winners[i + 1] });
      bracket.push(next);
    }
    const round = bracket[bracket.length - 1];
    const fase = round.length === 1 ? 'Final' : round.length === 2 ? 'Semifinal' : round.length === 4 ? 'Quartas de final' : 'Oitavas de final';
    round.forEach((m) => { m.fase = fase; m.ko = true; m.id = nextId++; queue.push(m); });
    return true;
  }

  // ---------- motor da partida (gera o lance a lance) ----------
  function simulate(m) {
    const T = [m.a, m.b];
    const ev = [];
    const score = [0, 0];
    const tally = { posse: [0, 0], chutes: [0, 0], noGol: [0, 0], faltas: [0, 0], escanteios: [0, 0] };
    const nota = {};
    // estatísticas deste jogo: só entram na Copa no fim do jogo (applyResult)
    const D = {};
    const st = (pl) => D[pl.user] || (D[pl.user] = { gols: 0, assist: 0, defesas: 0, sofridos: 0, jogos: 0, semSofrer: 0, notaSum: 0, mvps: 0 });
    T.forEach((t) => t.players.forEach((pl) => { nota[pl.user] = 6; }));
    const bump = (pl, v) => { nota[pl.user] += v; };
    let pos = Math.random() < 0.5 ? 0 : 1, holder = 3 + rnd(0, 1), p = 0.5, lastPasser = null, s = 0, chain = 0, forcePass = false;
    const field = (team) => [1, 2, 3, 4].map((k) => T[team].players[k]);
    const avg = (arr, k) => arr.reduce((sum, x) => sum + x[k], 0) / arr.length;
    const lim = (v, a, b) => Math.max(a, Math.min(b, v));
    const bestOf = (team, k, not) => [1, 2, 3, 4].filter((i) => i !== not).sort((x, y) => T[team].players[y][k] - T[team].players[x][k])[0];
    // kind: null (chute normal), 'pen', 'falta' (cobrança direta) ou 'cabeca' (escanteio)
    function shot(att, gk, minute, kind) {
      const pen = kind === 'pen';
      tally.chutes[pos]++;
      const pOn = pen ? 0.9 : kind === 'falta' ? 0.48 + (att.fin - 60) / 200 : kind === 'cabeca' ? 0.52 + (att.fin - 60) / 220 : 0.6 + (att.fin - 60) / 160;
      if (Math.random() >= pOn) {
        const trave = Math.random() < 0.22;
        ev.push({ t: trave ? 'trave' : 'fora', team: pos, from: holder, p, minute, who: att, pen, kind });
        bump(att, trave ? 0 : -0.1);
        pos = 1 - pos; lastPasser = null;
        if (trave) { holder = rnd(1, 2); p = 0.16; } else { holder = 0; p = 0.06; }
        return;
      }
      tally.noGol[pos]++;
      const d = att.fin - gk.gk;
      const chance = pen ? lim(0.78 + d / 200, 0.6, 0.9) : kind === 'falta' ? lim(0.3 + d / 150, 0.15, 0.5) : kind === 'cabeca' ? lim(0.42 + d / 150, 0.2, 0.62) : lim(0.52 + d / 120, 0.25, 0.8);
      if (Math.random() < chance) {
        score[pos]++;
        const assist = !pen && kind !== 'falta' && lastPasser != null ? T[pos].players[lastPasser] : null;
        ev.push({ t: 'gol', team: pos, from: holder, p, minute, who: att, assist, pen, kind, score: score.slice() });
        st(att).gols++; bump(att, kind === 'falta' ? 1.6 : 1.3);
        if (assist) { st(assist).assist++; bump(assist, 0.8); }
        st(gk).sofridos++; bump(gk, -0.35);
        pos = 1 - pos; holder = 3 + rnd(0, 1); p = 0.5; lastPasser = null;
        return;
      }
      st(gk).defesas++; bump(gk, pen ? 1 : 0.45);
      // o goleiro espalma para escanteio (não em pênalti nem em sequência infinita de escanteios)
      const toCorner = !pen && chain < 2 && Math.random() < 0.32;
      ev.push({ t: 'defesa', team: pos, from: holder, p, minute, who: att, gk, pen, kind, corner: toCorner });
      lastPasser = null;
      if (toCorner) return corner(minute);
      pos = 1 - pos; holder = 0; p = 0.06;
    }
    // escanteio para o time "pos": cruzamento na área → cabeçada ou o zagueiro afasta
    function corner(minute) {
      chain++; s++;
      tally.escanteios[pos]++;
      const kicker = bestOf(pos, 'pas'), side = Math.random() < 0.5 ? 0 : 1;
      ev.push({ t: 'escanteio', team: pos, from: kicker, p: 0.99, side, minute });
      holder = kicker; p = 0.99;
      const def = field(1 - pos), to = [1, 2, 3, 4].filter((k) => k !== kicker)[rnd(0, 2)], tgt = T[pos].players[to];
      if (Math.random() < lim(0.45 + (tgt.fin + T[pos].players[kicker].pas - 2 * avg(def, 'def')) / 300, 0.3, 0.6)) {
        ev.push({ t: 'cruzamento', team: pos, from: kicker, to, p: 0.9, minute, side });
        bump(T[pos].players[kicker], 0.05);
        lastPasser = kicker; holder = to; p = 0.9;
        shot(tgt, T[1 - pos].players[0], minute, 'cabeca');
      } else {
        const thief = rnd(1, 4);
        ev.push({ t: 'corte', team: pos, from: kicker, thiefTeam: 1 - pos, thief, p: 0.12, minute, who: T[1 - pos].players[thief], cross: true });
        bump(T[1 - pos].players[thief], 0.2);
        pos = 1 - pos; holder = thief; p = 0.12; lastPasser = null;
      }
    }
    const STEPS = 46;
    for (s = 0; s < STEPS; s++) {
      chain = 0;
      tally.posse[pos]++;
      const att = T[pos].players[holder], def = field(1 - pos), gk = T[1 - pos].players[0];
      const minute = Math.max(1, Math.round((s / STEPS) * 40));
      const r = Math.random();
      if (!forcePass && p >= 0.64 && r < 0.7) { shot(att, gk, minute, null); continue; }
      if (forcePass || r < (holder === 0 ? 1 : 0.62)) {
        // passe
        forcePass = false;
        const mates = [1, 2, 3, 4].filter((k) => k !== holder);
        const to = holder === 0 ? (Math.random() < 0.6 ? rnd(1, 2) : rnd(3, 4)) : mates[Math.floor(Math.random() * mates.length)];
        const ok = Math.random() < lim(0.76 + (att.pas - avg(def, 'def')) / 220, 0.55, 0.92);
        if (ok) {
          const np = Math.min(0.95, p + (to >= 3 ? 0.12 + Math.random() * 0.16 : 0.03 + Math.random() * 0.08));
          ev.push({ t: 'passe', team: pos, from: holder, to, p: np, minute });
          bump(att, 0.04);
          lastPasser = holder; holder = to; p = np;
        } else {
          const thief = rnd(1, 4);
          // perto do gol, o zagueiro às vezes corta para escanteio
          const toCorner = p >= 0.7 && Math.random() < 0.3;
          ev.push({ t: 'corte', team: pos, from: holder, thiefTeam: 1 - pos, thief, p: 1 - p, minute, who: T[1 - pos].players[thief], corner: toCorner });
          bump(att, -0.08); bump(T[1 - pos].players[thief], 0.2);
          if (toCorner) { lastPasser = null; corner(minute); continue; }
          pos = 1 - pos; holder = thief; p = Math.max(0.1, 1 - p); lastPasser = null;
        }
      } else {
        // drible / avanço com a bola
        const marker = def[rnd(0, 3)];
        const ok = Math.random() < lim(0.6 + (att.vel - marker.def) / 180, 0.35, 0.85);
        if (ok) { const np = Math.min(0.95, p + 0.1 + Math.random() * 0.12); ev.push({ t: 'conduz', team: pos, from: holder, p: np, minute }); bump(att, 0.12); p = np; }
        else if (Math.random() < 0.34) {
          // falta: na área vira pênalti; perto da área, cobrança direta (com barreira); longe, cobrança rápida
          tally.faltas[1 - pos]++;
          const pen = p >= 0.82;
          bump(marker, -0.15);
          if (pen) p = 0.88;
          ev.push({ t: 'falta', team: pos, from: holder, p, minute, who: marker, victim: att, pen, defTeam: 1 - pos, defIdx: T[1 - pos].players.indexOf(marker) });
          s++;
          if (pen) shot(att, gk, Math.min(40, minute + 1), 'pen');
          else if (p >= 0.64) {
            const kicker = bestOf(pos, 'fin');
            ev.push({ t: 'cobranca', team: pos, from: kicker, p, minute, direct: true });
            holder = kicker; lastPasser = null;
            shot(T[pos].players[kicker], gk, minute, 'falta');
          } else {
            ev.push({ t: 'cobranca', team: pos, from: holder, p, minute, direct: false });
            forcePass = true;
          }
        } else {
          const thief = T[1 - pos].players.indexOf(marker);
          ev.push({ t: 'desarme', team: pos, from: holder, thiefTeam: 1 - pos, thief, p: 1 - p, minute, who: marker });
          bump(marker, 0.25); bump(att, -0.1);
          pos = 1 - pos; holder = thief; p = Math.max(0.1, 1 - p); lastPasser = null;
        }
      }
    }
    m.score = score;
    m.tally = tally;
    // estatísticas de jogo
    [0, 1].forEach((k) => T[k].players.forEach((pl) => { st(pl).jogos++; }));
    [0, 1].forEach((k) => { if (score[1 - k] === 0) { st(T[k].players[0]).semSofrer++; bump(T[k].players[0], 0.5); } });
    // mata-mata empatado: pênaltis
    if (m.ko && score[0] === score[1]) {
      // 5 cobranças para cada lado (acaba antes se um não alcança mais o outro); depois, alternadas até alguém errar
      const pen = [0, 0], kicks = [];
      for (let r = 0; r < 20; r++) {
        [0, 1].forEach((k) => {
          const shooter = T[k].players[1 + (r % 4)], g = T[1 - k].players[0];
          const goal = Math.random() < Math.max(0.55, Math.min(0.9, 0.75 + (shooter.fin - g.gk) / 200));
          if (goal) pen[k]++;
          kicks.push({ k, who: shooter, gk: g, goal, saved: !goal && Math.random() < 0.65 });
        });
        const left = Math.max(0, 4 - r);
        if (r < 4 ? (pen[0] > pen[1] + left || pen[1] > pen[0] + left) : pen[0] !== pen[1]) break;
      }
      if (pen[0] === pen[1]) pen[Math.random() < 0.5 ? 0 : 1]++;
      m.pens = pen; m.kicks = kicks;
    }
    m.winner = score[0] > score[1] ? m.a : score[1] > score[0] ? m.b : m.pens ? (m.pens[0] > m.pens[1] ? m.a : m.b) : null;
    if (m.winner) m.winner.players.forEach((pl) => bump(pl, 0.3));
    // notas de 3 a 10 e o craque do jogo
    const all = T[0].players.concat(T[1].players);
    all.forEach((pl) => { nota[pl.user] = Math.round(Math.max(3, Math.min(10, nota[pl.user])) * 10) / 10; st(pl).notaSum += nota[pl.user]; });
    m.notas = nota;
    m.mvp = all.slice().sort((x, y) => nota[y.user] - nota[x.user])[0];
    st(m.mvp).mvps++;
    m.events = ev;
    m.delta = D;
    return m;
  }
  // o resultado só entra na tabela e nas estatísticas no fim do jogo (durante o jogo, nada de spoiler)
  function applyResult(m) {
    if (m.done) return;
    m.done = true;
    Object.entries(m.delta || {}).forEach(([u, d]) => { const s = stats[u]; if (s) Object.keys(d).forEach((k) => { s[k] += d[k]; }); });
    if (m.group) {
      const A = m.group.table[m.a.id], B = m.group.table[m.b.id];
      A.j++; B.j++; A.gp += m.score[0]; A.gc += m.score[1]; B.gp += m.score[1]; B.gc += m.score[0];
      if (m.score[0] > m.score[1]) { A.v++; B.d++; A.pts += 3; } else if (m.score[1] > m.score[0]) { B.v++; A.d++; B.pts += 3; } else { A.e++; B.e++; A.pts++; B.pts++; }
    }
  }

  // ---------- jogo na tela ----------
  function playNext() {
    if (!comando()) return;
    if (!queue.length && !nextKnockoutRound()) return finishCup();
    const m = queue.shift();
    simulate(m);
    m.seed = 1 + Math.floor(Math.random() * 2147483646);
    m.animado = !m.group || setting('cp-grupos', 'animado') === 'animado';
    mostrarJogo(m);
    publicar();
  }
  // semAnimar: o dono voltou para a sala no meio de um jogo (aí mostra direto o resultado)
  function mostrarJogo(m, semAnimar) {
    current = m;
    phase = 'jogo';
    fimMostrado = 0;
    view('jogo');
    const COL = matchColors(m);
    $('cp-fase').textContent = m.fase;
    $('cc-ta').style.setProperty('--tc', COL[0]);
    $('cc-tb').style.setProperty('--tc', COL[1]);
    $('cc-ta').replaceChildren(el('img', { class: 'cc-team-crest', src: m.a.crest, alt: '' }), el('span', { class: 'cc-team-n', text: m.a.name }));
    $('cc-tb').replaceChildren(el('span', { class: 'cc-team-n', text: m.b.name }), el('img', { class: 'cc-team-crest', src: m.b.crest, alt: '' }));
    $('cp-gols').textContent = '0 x 0';
    $('cc-pen').textContent = '';
    $('cp-relogio').textContent = "0'";
    $('cp-lances').replaceChildren();
    renderStrip(m);
    renderSide();
    clima = climaDe(m);
    $('cc-clima').textContent = clima.nome;
    montarTorcida(m);
    if (m.animado && !m.done && !semAnimar) {
      // primeiro jogo de uma fase do mata-mata: antes, o mapa até a taça
      if (primeiroDaFase(m)) {
        stopAnimation();
        desenharTorcida(performance.now(), true);
        mostrarMapa(m, () => { if (current === m && phase === 'jogo' && fimMostrado !== m.id && !anim) startAnimation(m); renderDock(); });
      } else startAnimation(m);
    } else endMatch(true);
    renderDock();
  }
  const teamTag = (t) => el('span', { class: 'cp-tag' }, [el('img', { class: 'cp-crest', src: t.crest, alt: '' }), el('span', { text: t.name })]);
  function lance(text, cls) { $('cp-lances').prepend(el('li', { class: cls || '', text })); }
  const goalTitle = (e) => (e.pen ? 'GOL de pênalti!' : e.kind === 'falta' ? 'GOL de falta!' : e.kind === 'cabeca' ? 'GOL de cabeça!' : 'GOL!');
  // faixa embaixo do campo: durante o jogo, a tabela do grupo (ou a rodada do mata-mata); no fim, o resumo
  function renderStrip(m) {
    const box = $('cc-strip');
    box.className = 'cc-strip';
    if (m.group) box.replaceChildren(el('p', { class: 'cc-strip-h', text: 'Grupo ' + m.group.name }), groupTable(m.group, [m.a.id, m.b.id]));
    else {
      const round = bracket.find((r) => r.some((x) => x.id === m.id)) || [m];
      box.replaceChildren(el('p', { class: 'cc-strip-h', text: m.fase }), el('div', { class: 'cc-strip-ko' }, round.map((x) => koItem(x))));
    }
  }
  function koItem(x) {
    return el('p', { class: 'cp-ko' + (current && x.id === current.id ? ' now' : '') + (x.done ? ' done' : '') }, [
      teamTag(x.a), el('b', { text: x.done ? x.score[0] + ' x ' + x.score[1] + (x.pens ? ' (' + x.pens[0] + 'x' + x.pens[1] + ')' : '') : 'x' }), teamTag(x.b)
    ]);
  }

  // posições base (fração do campo) do time que ataca para a direita: GOL, ZAG, ZAG, ATA, ATA
  const BASE = [[0.05, 0.5], [0.22, 0.3], [0.22, 0.68], [0.4, 0.4], [0.4, 0.76]];
  // duração de cada lance em ms (na velocidade 1x)
  const DUR = { passe: 640, conduz: 640, corte: 560, desarme: 560, fora: 900, trave: 1050, defesa: 950, gol: 2300, falta: 950, cobranca: 1400, escanteio: 1800, cruzamento: 820 };
  // pênaltis: cada cobrança tem a chamada (quem vai bater) e o resultado; não acelera tanto quanto o jogo
  const PEN_DUR = 3800, PEN_CALL = 0.5, PEN_END = 3200, INTRO = 1800;
  const penSpeed = () => Math.sqrt(speed); // 1x: 3,8 s por cobrança · 2x: 2,7 s · 4x: 1,9 s
  const SHOTS = ['gol', 'defesa', 'fora', 'trave'], SET = ['falta', 'cobranca', 'escanteio', 'cruzamento'];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, q) => ({ x: a.x + (b.x - a.x) * q, y: a.y + (b.y - a.y) * q });
  const easeIO = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);
  const arc = (t) => 4 * t * (1 - t); // altura da bola no ar (0 → 1 → 0)
  const homeOf = (k, idx) => ({ x: k === 0 ? BASE[idx][0] : 1 - BASE[idx][0], y: k === 0 ? BASE[idx][1] : 1 - BASE[idx][1] });
  // linhas do campo em fração do canvas (1000 x 560, margem de 26 px)
  const LX = 26 / 1000, LY = 26 / 560;
  const goalLineX = (team) => (team === 0 ? 1 - LX : LX); // linha de fundo do gol que o time ataca
  const penSpot = (team) => ({ x: team === 0 ? 1 - LX - 0.0936 : LX + 0.0936, y: 0.5 });
  const flagSpot = (team, side) => ({ x: goalLineX(team), y: side ? 1 - LY : LY });
  const SIGLAS = { 'Paris Saint-Germain': 'PSG', 'Atlético de Madrid': 'ATM', 'Borussia Dortmund': 'BVB', 'Inter de Milão': 'INT', 'Olympique de Marseille': 'OM', 'Steaua Bucareste': 'FCSB', 'Estrela Vermelha': 'EST', 'Manchester United': 'MUN', 'Bayer Leverkusen': 'B04', 'RB Leipzig': 'RBL', 'Schalke 04': 'S04', 'Shakhtar Donetsk': 'SHA', 'Club Brugge': 'BRU', 'Real Betis': 'BET', 'Athletic Bilbao': 'ATH', 'Nottingham Forest': 'NFO', 'Aston Villa': 'AVL', 'West Ham': 'WHU', 'Leicester City': 'LEI', 'Real Madrid': 'RMA', 'Manchester City': 'MCI', 'Bayern de Munique': 'FCB',
    'São Paulo': 'SPFC', 'Internacional': 'SCI', 'Atlético Mineiro': 'CAM', 'Athletico Paranaense': 'CAP', 'Red Bull Bragantino': 'RBB', 'Juventude': 'JTD', 'Portuguesa': 'LUS', 'Atlético Goianiense': 'ACG', 'Santa Cruz': 'STC', 'Ceará': 'CEA', 'Sport': 'SPT', 'Coritiba': 'CFC', 'Paysandu': 'PAY', 'Vila Nova': 'VNO', 'América Mineiro': 'AME' };
  const sigla = (t) => SIGLAS[t.name] || t.name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase();

  function startAnimation(m) {
    stopAnimation();
    const rand = seeded(m.seed || 1); // o mesmo sorteio no dono e nos outros (para onde vai o chute, o pulo do goleiro)
    let prog = 0, ffwd = false, lastSync = 0; // prog: quanto da animação já passou (é o que a sala sincroniza)
    const sfx = (k) => { if (!ffwd) Kit.sfx(k); }; // calado quando a animação corre para alcançar o dono
    const cv = $('cp-campo');
    const ctx = cv.getContext('2d');
    const W = cv.width, H = cv.height;
    const T = [m.a, m.b], COL = matchColors(m);
    const pl = [0, 1].map((k) => BASE.map((_, idx) => ({ ...homeOf(k, idx), vx: 0, vy: 0 })));
    let ball = { x: 0.5, y: 0.5, z: 0 }, from = { x: 0.5, y: 0.5 }, holder = null, shotTo = null, i = -1, dive = 0.5;
    // evLen: quanto o lance dura na tela; evDur: até o próximo lance (no gol, mais a pausa da cartinha)
    let clock = 0, evStart = 0, evDur = 0, evLen = 0, lastReal = null, shown = [0, 0], minute = 0, returning = false;
    // resultado do chute (placar, cartaz de GOL e a linha embaixo do campo) só quando a bola chega: sem spoiler
    let impact = null;
    const GOAL_AT = 0.3, SHOT_AT = 0.38;
    const runImpact = () => { if (impact) { const f = impact; impact = null; f(); } };
    let setp = null, banner = null, foul = null, net = null, penIdx = -1, penStart = 0, penClock = 0, penShown = 0;
    const trail = [], confetti = [];
    // câmera de TV: zoom suave que acompanha a bola; treme no gol
    const cam = { z: 1, x: 0.5, y: 0.5 };
    let camT = null, tremeAte = 0;
    const fieldX = (team, p) => (team === 0 ? p : 1 - p);
    const ev = () => (i < 0 ? {} : m.events[i] || {});
    const isHolder = (k, idx) => holder && holder[0] === k && holder[1] === idx;
    // saída de bola: quem começa com a bola já está no meio
    const e0 = m.events[0];
    if (e0) { holder = [e0.team, e0.from]; Object.assign(pl[e0.team][e0.from], { x: e0.team === 0 ? 0.48 : 0.52, y: 0.5 }); }
    // barreira: 2 defensores entre a bola e o gol, a uns 8 metros da bola
    function wallSpots(sp) {
      const G = { x: goalLineX(sp.team), y: 0.5 };
      const dx = (G.x - sp.spot.x) * W, dy = (G.y - sp.spot.y) * H, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d;
      const cx = sp.spot.x * W + ux * 78, cy = sp.spot.y * H + uy * 78;
      return [-1, 1].map((sg) => ({ x: (cx - uy * 20 * sg) / W, y: (cy + ux * 20 * sg) / H }));
    }
    // posições na jogada ensaiada (escanteio ou falta direta); null = regra normal
    function setTarget(k, idx) {
      const sp = setp, att = sp.team, dir = att === 0 ? 1 : -1, gx = goalLineX(att);
      if (idx === 0 || (k === att && idx === sp.kicker)) return null;
      const others = [1, 2, 3, 4].filter((n) => n !== sp.kicker);
      if (sp.kind === 'escanteio') {
        const near = sp.side ? 0.6 : 0.4, far = sp.side ? 0.4 : 0.6;
        if (k === att) return [{ x: gx - dir * 0.065, y: near }, { x: gx - dir * 0.08, y: far }, { x: gx - dir * 0.16, y: 0.5 }][others.indexOf(idx)];
        return [{ x: gx - dir * 0.03, y: near + (sp.side ? 0.05 : -0.05) }, { x: gx - dir * 0.085, y: 0.47 }, { x: gx - dir * 0.09, y: far }, { x: gx - dir * 0.2, y: 0.5 }][idx - 1];
      }
      if (sp.direct) {
        if (k !== att) return idx <= 2 ? sp.wall[idx - 1] : { x: gx - dir * 0.07, y: idx === 3 ? 0.42 : 0.58 };
        const j = others.indexOf(idx);
        return j === 0 ? { x: gx - dir * 0.15, y: 0.34 } : j === 1 ? { x: gx - dir * 0.14, y: 0.66 } : null;
      }
      return null;
    }
    // onde cada um quer estar: o bloco acompanha a bola; quem está com ela vai até o ponto do lance
    function target(k, idx, e) {
      const here = pl[k][idx], h = homeOf(k, idx);
      // depois do gol: cada um volta correndo para o seu lado; quem dá a saída vai para o meio
      if (returning) return isHolder(k, idx) ? { x: k === 0 ? 0.48 : 0.52, y: 0.5 } : { x: k === 0 ? Math.min(h.x, 0.44) : Math.max(h.x, 0.56), y: h.y };
      // goleiro no chute: pula na direção da bola (ou erra o canto)
      if (idx === 0 && shotTo && SHOTS.includes(e.t) && k === 1 - e.team) return { x: k === 0 ? 0.032 : 0.968, y: dive };
      // apito de falta: todo mundo para
      if (e.t === 'falta') return { x: here.x, y: here.y };
      const bx = e.p != null ? fieldX(e.thiefTeam != null ? e.thiefTeam : e.team, e.p) : 0.5;
      const poss = e.thiefTeam != null ? e.thiefTeam : SHOTS.includes(e.t) ? 1 - e.team : e.team;
      if (isHolder(k, idx) && !shotTo) {
        if (setp && (e.t === 'cobranca' || e.t === 'escanteio')) {
          // cobrador: atrás da bola (no escanteio, do lado de fora do campo)
          const sp = setp.spot, dir = k === 0 ? 1 : -1;
          if (setp.kind === 'escanteio') return { x: sp.x + dir * 0.012, y: sp.y + (sp.y > 0.5 ? 0.03 : -0.03) };
          return { x: sp.x - dir * 0.03, y: sp.y + (sp.y - 0.5) * 0.06 };
        }
        return { x: clamp(bx, 0.04, 0.96), y: clamp(e.pen ? 0.5 : here.y + (0.5 - here.y) * 0.3, 0.12, 0.88) };
      }
      if (setp && setp.arrange) { const st = setTarget(k, idx); if (st) return st; }
      if (idx === 0) {
        const yb = clamp(0.5 + (ball.y - 0.5) * 0.35, 0.4, 0.6);
        return { x: k === 0 ? 0.035 + Math.max(0, bx - 0.5) * 0.08 : 0.965 - Math.max(0, 0.5 - bx) * 0.08, y: yb };
      }
      const x = h.x + (bx - 0.5) * 0.45 + (poss === k ? (k === 0 ? 0.07 : -0.07) : 0);
      const y = h.y + (ball.y - h.y) * 0.22 + Math.sin(clock / 900 + idx * 1.7 + k * 3) * 0.02;
      return { x: clamp(x, 0.06, 0.94), y: clamp(y, 0.08, 0.92) };
    }
    function burst(team) {
      // confete na cor de quem fez o gol
      const gx = team === 0 ? 0.97 : 0.03, cols = [COL[team], '#ffffff', '#ffd60a'];
      for (let n = 0; n < 110; n++) {
        const a = (team === 0 ? Math.PI : 0) + (Math.random() - 0.5) * 2.2, v = 0.25 + Math.random() * 0.6;
        confetti.push({ x: gx, y: 0.5 + (Math.random() - 0.5) * 0.1, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.35, c: cols[n % 3], r: Math.random() * 6, vr: (Math.random() - 0.5) * 12, life: 1.6 + Math.random() });
      }
    }
    const show = (text, sub) => { banner = { text, sub, start: clock, dur: evDur }; };
    function nextEvent() {
      const prev = m.events[i];
      runImpact();
      if (i + 1 >= m.events.length) { anim.done = true; return; } // fica no último lance até o apito final
      i++;
      const e = m.events[i];
      evStart = clock; evDur = (DUR[e.t] || 640) + (e.pen && e.t !== 'falta' ? 300 : 0) - (e.t === 'cobranca' && !e.direct ? 600 : 0);
      evLen = evDur;
      if (e.t === 'gol') evDur += GOL_HOLD * speed; // a cartinha de quem marcou fica o mesmo tempo em qualquer velocidade
      returning = false; net = null;
      from = { x: ball.x, y: ball.y }; shotTo = null;
      minute = e.minute;
      $('cp-relogio').textContent = e.minute + "'";
      // a jogada ensaiada vale até o lance que sai dela
      if (!SET.includes(e.t) && !(prev && SET.includes(prev.t))) setp = null;
      if (e.t === 'passe') holder = [e.team, e.to];
      else if (e.t === 'corte' || e.t === 'desarme') holder = [e.thiefTeam, e.thief];
      else if (e.t === 'conduz' || e.t === 'falta') holder = [e.team, e.from];
      else if (e.t === 'cruzamento') holder = [e.team, e.to];
      else if (e.t === 'cobranca') {
        holder = [e.team, e.from];
        // a bola é ajeitada no lugar da falta (perto da área, se for cobrança direta)
        const sp = { x: clamp(fieldX(e.team, e.p), 0.06, 0.94), y: clamp(ball.y, 0.1, 0.9) };
        if (e.direct) sp.x = e.team === 0 ? Math.min(sp.x, 0.82) : Math.max(sp.x, 0.18); // fora da área
        setp = { kind: 'falta', team: e.team, kicker: e.from, spot: sp, direct: e.direct, arrange: e.direct };
        if (e.direct) setp.wall = wallSpots(setp);
      } else if (e.t === 'escanteio') {
        holder = [e.team, e.from];
        setp = { kind: 'escanteio', team: e.team, kicker: e.from, side: e.side, spot: flagSpot(e.team, e.side), arrange: true };
      } else {
        // chute: gol, defesa, fora ou trave
        const gx = e.team === 0 ? 0.985 : 0.015;
        shotTo = e.t === 'fora' ? { x: e.team === 0 ? 1.03 : -0.03, y: rand() < 0.5 ? 0.33 : 0.67 }
          : e.t === 'trave' ? { x: gx, y: rand() < 0.5 ? 0.42 : 0.58 }
            : { x: gx, y: 0.44 + rand() * 0.12 };
        holder = [e.team, e.from];
        dive = e.t === 'defesa' ? clamp(shotTo.y, 0.38, 0.62)
          : e.t === 'gol' ? (rand() < 0.45 ? 1 - shotTo.y : 0.5 + (shotTo.y - 0.5) * 0.45) // canto errado ou atrasado
            : 0.5 + (clamp(shotTo.y, 0.3, 0.7) - 0.5) * 0.4;
      }
      const min = e.minute + "' ";
      if (e.t === 'gol') {
        net = { side: e.team, start: clock + evLen * GOAL_AT };
        impact = () => {
          shown = e.score;
          if (!ffwd) { burst(e.team); tremeAte = performance.now() + 650; festaTorcida(e.team, true); }
          lance('⚽ ' + min + goalTitle(e) + ' ' + e.who.name + ' (' + T[e.team].name + ')' + (e.assist ? ' · assistência de ' + e.assist.name : ''), 'gol');
          sfx('acerto');
        };
        impact.at = clock + evLen * GOAL_AT;
      } else if (e.t === 'defesa' || e.t === 'fora' || e.t === 'trave') {
        impact = () => {
          if (e.t === 'defesa') lance('🧤 ' + min + e.gk.name + (e.pen ? ' defende o pênalti de ' : e.kind === 'falta' ? ' defende a cobrança de falta de ' : e.kind === 'cabeca' ? ' defende a cabeçada de ' : ' defende o chute de ') + e.who.name + (e.corner ? ' e manda para escanteio' : ''), e.pen ? 'gol' : '');
          else if (e.t === 'fora') lance('↗ ' + min + e.who.name + (e.pen ? ' chuta o pênalti para fora' : e.kind === 'falta' ? ' cobra a falta por cima do gol' : e.kind === 'cabeca' ? ' cabeceia para fora' : ' chuta para fora'));
          else lance('💥 ' + min + e.who.name + (e.kind === 'falta' ? ' cobra a falta na trave!' : e.kind === 'cabeca' ? ' cabeceia na trave!' : ' acerta a trave!'));
        };
        impact.at = clock + evDur * SHOT_AT;
      }
      else if (e.t === 'falta') {
        foul = { k: e.team, idx: e.from, until: clock + evDur + 500 };
        show(e.pen ? 'PÊNALTI!' : 'FALTA', e.who.name + ' em ' + e.victim.name);
        lance(e.pen ? '⚠️ ' + min + 'Pênalti! ' + e.who.name + ' derruba ' + e.victim.name : '🚫 ' + min + 'Falta de ' + e.who.name + ' em ' + e.victim.name, e.pen ? 'pen' : '');
        sfx('tick');
      } else if (e.t === 'cobranca' && e.direct) {
        const kk = T[e.team].players[e.from];
        show('COBRANÇA DE FALTA', kk.name + ' vai para a bola');
        lance('🎯 ' + min + kk.name + ' vai cobrar a falta direto no gol');
      } else if (e.t === 'escanteio') {
        show('ESCANTEIO', T[e.team].name);
        lance('🚩 ' + min + 'Escanteio para o ' + T[e.team].name + ', ' + T[e.team].players[e.from].name + ' vai cobrar');
        sfx('tick');
      } else if (e.t === 'corte' && e.cross) lance('🧱 ' + min + e.who.name + ' afasta o cruzamento');
    }
    // um erro num quadro não pode travar o jogo na tela: segue para o próximo quadro
    function frame(now) {
      try { step(now); } catch (err) { console.error(err); if (anim && !anim.stopped) anim.raf = requestAnimationFrame(frame); }
    }
    // avança a animação (realDt: ms de relógio de verdade); true = o jogo acabou
    function advance(realDt) {
      const dt = realDt * speed;
      clock += dt;
      prog += realDt * (penIdx < 0 ? speed : penSpeed());
      const s = dt / 1000;
      if (penIdx < 0) {
          if (clock >= INTRO && (i < 0 || clock - evStart >= evDur)) { if (!anim.done) nextEvent(); }
          if (impact && clock >= impact.at) runImpact();
          const e = ev();
          const t = clamp((clock - evStart) / (evLen || 1), 0, 1);
          if (e.t === 'gol' && t > 0.5 && !returning) {
            // bola para o meio (escondida pelo cartaz do GOL) e todo mundo volta correndo
            returning = true; trail.length = 0;
            const nx = m.events[i + 1];
            holder = nx ? [nx.team, nx.from] : null;
          }
          const shooting = shotTo && SHOTS.includes(e.t);
          // jogadores: correm até o alvo com velocidade máxima (nada de teleporte)
          [0, 1].forEach((k) => pl[k].forEach((p, idx) => {
            const tg = target(k, idx, e);
            const dx = tg.x - p.x, dy = (tg.y - p.y) * 0.56, d = Math.hypot(dx, dy) || 1e-6;
            const gkDive = idx === 0 && shooting && k === 1 - e.team;
            const vmax = gkDive ? 0.6 : e.t === 'cobranca' || e.t === 'escanteio' ? 0.6 : returning ? 0.42 : isHolder(k, idx) ? 0.3 : 0.19;
            const want = Math.min(vmax, d * 2.4);
            const acc = Math.min(1, s * (gkDive ? 12 : 4));
            p.vx += ((dx / d) * want - p.vx) * acc;
            p.vy += ((dy / d) * want - p.vy) * acc;
            p.x += p.vx * s; p.y += (p.vy / 0.56) * s;
          }));
          // bola: no pé de quem está com ela; no passe, viaja até quem recebe; no chute, vai para o gol
          const hp = holder ? pl[holder[0]][holder[1]] : ball;
          const foot = { x: hp.x + (holder && holder[0] === 0 ? 0.012 : -0.012), y: hp.y + 0.02 };
          let z = 0;
          if (e.t === 'gol' && returning) ball = { x: 0.5, y: 0.5 };
          else if (shotTo) {
            const st = clamp(t / 0.35, 0, 1);
            if (t < 0.35) {
              ball = lerp(from, shotTo, easeOut(st));
              if (e.kind === 'falta') z = arc(st) * 0.07; // por cima da barreira
              else if (e.kind === 'cabeca') z = (1 - st) * 0.035;
            } else if (e.t === 'trave') {
              // bate na trave e volta para o campo
              const bt = clamp((t - 0.35) / 0.4, 0, 1), back = { x: shotTo.x + (e.team === 0 ? -0.13 : 0.13), y: clamp(0.5 + (shotTo.y - 0.5) * 3.2, 0.15, 0.85) };
              ball = lerp(shotTo, back, easeOut(bt));
            } else if (e.t === 'defesa' && e.corner) {
              // o goleiro espalma para fora, pela linha de fundo
              const bt = clamp((t - 0.35) / 0.4, 0, 1), out = { x: e.team === 0 ? 1.012 : -0.012, y: clamp(shotTo.y + (shotTo.y < 0.5 ? -0.18 : 0.18), 0.12, 0.88) };
              ball = lerp(shotTo, out, easeOut(bt)); z = arc(bt) * 0.04;
            } else if (e.t !== 'gol' && e.team != null && t > 0.6) {
              // goleiro pega a bola (defesa) ou repõe (fora)
              const g = pl[1 - e.team][0], gt = clamp((t - 0.6) / 0.35, 0, 1);
              ball = lerp(shotTo, g, easeIO(gt));
            }
          } else if (e.t === 'falta') ball = e.pen ? lerp(from, penSpot(e.team), easeIO(clamp(t / 0.6, 0, 1))) : from;
          else if (e.t === 'cobranca') ball = setp ? lerp(from, setp.spot, easeIO(clamp(t / 0.45, 0, 1))) : from;
          else if (e.t === 'escanteio') ball = lerp(from, setp.spot, easeIO(clamp(t / 0.55, 0, 1)));
          else if (e.t === 'conduz') ball = lerp(from, foot, easeIO(clamp(t / 0.15, 0, 1)));
          else {
            const lofted = e.t === 'cruzamento' || e.cross;
            const bt = clamp(t / (e.t === 'passe' || lofted ? 0.6 : 0.35), 0, 1);
            ball = lerp(from, foot, easeOut(bt));
            const len = Math.hypot(foot.x - from.x, (foot.y - from.y) * 0.56);
            if (lofted) z = arc(bt) * 0.11;
            else if (e.t === 'passe' && len > 0.22) z = arc(bt) * Math.min(0.08, len * 0.12); // passe longo vai pelo alto
          }
          ball.z = z;
          trail.push({ x: ball.x, y: ball.y - z });
          if (trail.length > 9) trail.shift();
          $('cp-gols').textContent = shown[0] + ' x ' + shown[1];
          if (anim.done && clock - evStart >= evDur) {
            if (m.pens) { penIdx = 0; penStart = penClock = 0; $('cp-relogio').textContent = 'Pênaltis'; lance('🥅 Disputa de pênaltis!', 'gol'); }
            else return true;
          }
      } else {
          penClock += realDt * penSpeed();
          const el2 = penClock - penStart, kick = m.kicks[penIdx];
          // revela o resultado da cobrança atual
          if (kick && penShown <= penIdx && el2 >= PEN_DUR * PEN_CALL) {
            penShown = penIdx + 1;
            sfx(kick.goal ? 'acerto' : 'tick');
            if (kick.goal && !ffwd) festaTorcida(kick.k);
            const tm = (kick.k === 0 ? m.a : m.b).name;
            lance(kick.goal ? '✅ ' + kick.who.name + ' (' + tm + ') converte o pênalti' : kick.saved ? '🧤 ' + kick.gk.name + ' defende o pênalti de ' + kick.who.name + ' (' + tm + ')' : '❌ ' + kick.who.name + ' (' + tm + ') chuta o pênalti para fora', kick.goal ? 'gol' : '');
          }
          if (kick && el2 >= PEN_DUR) { penIdx++; penStart = penClock; }
          if (!kick && el2 >= PEN_END) return true;
      }
        confetti.forEach((c) => { c.vy += 0.9 * s; c.vx *= 1 - s * 1.2; c.x += c.vx * s * 0.56; c.y += c.vy * s; c.r += c.vr * s; c.life -= s; });
        for (let n = confetti.length - 1; n >= 0; n--) if (confetti[n].life <= 0) confetti.splice(n, 1);
      return false;
    }
    // na sala, quem não é o dono segue o relógio do dono: atrasado, acelera (muito atrasado, pula direto);
    // adiantado, espera
    function seguirDono() {
      const R = snap && snap.relogio;
      if (!R || R.id !== m.id) return 0; // o dono ainda não começou este jogo
      speed = R.vel || speed;
      const alvo = R.t + (R.pausa ? 0 : Math.max(0, agoraServ() - R.em) * (R.r || speed));
      let diff = alvo - prog;
      if (diff > 4000) {
        ffwd = true;
        for (let n = 0; n < 50000 && diff > 600; n++) {
          const antes = prog;
          if (advance(40)) { ffwd = false; return -1; }
          diff -= prog - antes;
        }
        ffwd = false;
      }
      return R.pausa && diff < 150 ? 0 : clamp(1 + diff / 1200, 0, 3);
    }
    function step(now) {
      if (!anim || anim.stopped) return;
      const realDt = lastReal == null ? 16 : Math.min(50, now - lastReal);
      lastReal = now;
      const mult = convidado() ? seguirDono() : 1;
      if (mult < 0) return finish();
      if (!Kit.isPaused() && mult > 0 && advance(realDt * mult)) return finish();
      if (souDono && now - lastSync > 500) { lastSync = now; mandarRelogio(); }
      paint();
      anim.raf = requestAnimationFrame(frame);
    }
    function paint() {
      const e = ev();
      const bEl = banner ? clock - banner.start : 0;
      const nEl = net ? clock - net.start : -1;
      const golAgora = penIdx < 0 && e.t === 'gol' && clock - evStart >= evLen * GOAL_AT && clock - evStart < evDur;
      golCard(golAgora ? m : null, e, i);
      const agora = performance.now(), cdt = camT == null ? 0.016 : Math.min(0.1, (agora - camT) / 1000);
      camT = agora;
      let z = 1, cx = 0.5, cy = 0.5;
      if (!POUCO_MOV && penIdx < 0 && clock >= INTRO && !golAgora && !returning && !(anim.done && clock - evStart >= evLen)) {
        const perto = ball.x < 0.3 || ball.x > 0.7;
        z = setp && setp.arrange ? 1.42 : shotTo ? 1.34 : perto ? 1.24 : 1.1;
        cx = ball.x + (shotTo ? (shotTo.x - ball.x) * 0.3 : 0); cy = ball.y;
      }
      cam.z += (z - cam.z) * (1 - Math.exp(-cdt * 1.6));
      const kc = 1 - Math.exp(-cdt * 2.4), lim = (v) => clamp(v, 0.5 / cam.z, 1 - 0.5 / cam.z);
      cam.x = lim(cam.x + (cx - cam.x) * kc); cam.y = lim(cam.y + (cy - cam.y) * kc);
      const tr = POUCO_MOV ? 0 : Math.max(0, tremeAte - agora) / 650, amp = tr * tr * 11;
      const C = { z: cam.z, x: cam.x, y: cam.y, sx: (Math.random() - 0.5) * 2 * amp, sy: (Math.random() - 0.5) * 2 * amp };
      desenharTorcida(agora);
      moverTorcida(C);
      draw(ctx, W, H, {
        cam: C,
        T, COL, pl, ball, trail, confetti, minute, shown,
        holder: penIdx < 0 && !shotTo && !returning ? holder : null,
        foul: foul && clock < foul.until ? foul : null,
        banner: banner && bEl < banner.dur ? { ...banner, a: clamp(Math.min(bEl / 150, (banner.dur - bEl) / 250), 0, 1) } : null,
        net: nEl > 0 && nEl < 700 ? { side: net.side, amt: Math.sin((nEl / 700) * Math.PI) } : null,
        goal: golAgora ? { ev: e, t: (clock - evStart - evLen * GOAL_AT) / (evDur - evLen * GOAL_AT) } : null,
        pens: penIdx >= 0 ? { m, n: penShown, cur: penIdx, t: (penClock - penStart) / PEN_DUR } : null
      });
      // antes de começar: os dois escudos, e a tela some revelando o campo
      if (clock < INTRO) overlayPre(ctx, W, H, m, clamp((INTRO - clock) / (INTRO * 0.3), 0, 1));
    }
    function finish() { runImpact(); endMatch(false); }
    // o dono terminou o jogo: corre até o fim sem esperar (os lances aparecem todos)
    function terminar() {
      if (!anim || anim.stopped) return;
      ffwd = true;
      for (let n = 0; n < 50000; n++) if (advance(40)) break;
      ffwd = false;
      finish();
    }
    anim = { m, stopped: false, done: false, raf: requestAnimationFrame(frame), terminar, estado: () => ({ id: m.id, t: Math.round(prog), vel: speed, r: penIdx < 0 ? speed : penSpeed(), pausa: Kit.isPaused() }) };
  }
  function stopAnimation() { fecharMapa(true); if (anim) { anim.stopped = true; cancelAnimationFrame(anim.raf); anim = null; } golCard(null); }
  // ---------- mapa até a taça: antes de cada fase do mata-mata, a câmera voa pela estrada até a fase de agora ----------
  const MAPA_D = 400, MAPA_ANG = 62;
  let mapa = null;
  const nomeFase = (k) => (k === 1 ? 'Final' : k === 2 ? 'Semifinal' : k === 4 ? 'Quartas de final' : 'Oitavas de final');
  function primeiroDaFase(m) {
    if (!m || !m.ko) return false;
    const r = bracket.find((x) => x.some((y) => y.id === m.id));
    return !!r && r[0].id === m.id;
  }
  function fecharMapa(rapido) {
    if (!mapa) return;
    mapa.timers.forEach(clearTimeout);
    mapa = null;
    const box = $('cc-mapa');
    box.classList.remove('on');
    const some = () => { if (!mapa) { box.hidden = true; box.replaceChildren(); } };
    if (rapido) some(); else setTimeout(some, 420);
  }
  function mostrarMapa(m, depois) {
    fecharMapa(true);
    const idx = bracket.findIndex((r) => r.some((x) => x.id === m.id));
    if (idx < 0) return depois();
    const n0 = bracket[0].length, total = Math.round(Math.log2(n0)) + 1;
    const venceu = (r, j) => { const x = bracket[r] && bracket[r][j]; return x && x.done ? x.winner : null; };
    // as paradas da estrada: a fase de grupos, cada rodada do mata-mata e, no fim, a taça
    const est = [{ nome: 'Fase de grupos', grupos: true }];
    for (let r = 0; r < total; r++) {
      const k = n0 >> r;
      est.push({ nome: nomeFase(k), jogos: bracket[r] ? bracket[r].map((x) => ({ id: x.id, a: x.a, b: x.b, done: x.done, score: x.score, w: x.winner })) : Array.from({ length: k }, (_, j) => ({ a: venceu(r - 1, 2 * j), b: venceu(r - 1, 2 * j + 1) })) });
    }
    const cur = idx + 1, N = est.length, ini = cur - 1; // a câmera sai da parada anterior e chega na de agora
    const pe = (x, y, filho, cls) => el('div', { class: 'cc-mapa-pe', style: 'left:' + x + 'px;top:' + y + 'px' }, [el('div', { class: 'cc-mapa-up' + (cls ? ' ' + cls : '') }, [filho])]);
    const Y = (i) => -(i - ini) * MAPA_D;
    const mundo = el('div', { class: 'cc-mapa-mundo' });
    const topo = Y(N) - 420, base = 260;
    mundo.append(el('div', { class: 'cc-mapa-chao', style: 'top:' + topo + 'px;height:' + (base - topo + 400) + 'px' }), el('div', { class: 'cc-mapa-estrada', style: 'top:' + topo + 'px;height:' + (base - topo) + 'px' }));
    for (let y = 200; y > topo + 200; y -= 160) [-1, 1].forEach((s) => mundo.append(pe(s * 262, y, el('div', { class: 'cc-mapa-poste' }))));
    const timeEl = (t, j) => (t ? el('span', { class: 'cc-mapa-t' + (j.done ? (j.w === t ? ' ganhou' : ' perdeu') : '') }, [el('img', { src: t.crest, alt: '' })]) : el('span', { class: 'cc-mapa-t vazio', text: '?' }));
    est.forEach((e, i) => {
      if (i < ini) return;
      const estado = i < cur ? 'feita' : i === cur ? 'agora' : 'falta';
      const corpo = e.grupos
        ? el('div', { class: 'cc-mapa-est grupos ' + estado }, [el('p', { class: 'cc-mapa-placa', text: 'Fase de grupos ✓' }), el('p', { class: 'cc-mapa-gr', text: groups.length + (groups.length === 1 ? ' grupo' : ' grupos') + ' · ' + teams.length + ' times' })])
        : el('div', { class: 'cc-mapa-est ' + estado }, [
          el('p', { class: 'cc-mapa-placa', text: e.nome }),
          el('div', { class: 'cc-mapa-jogos' }, e.jogos.map((j) => el('div', { class: 'cc-mapa-j' + (j.id === m.id ? ' now' : '') + (j.done ? ' done' : '') }, [
            timeEl(j.a, j), el('b', { text: j.done ? j.score[0] + '–' + j.score[1] : 'x' }), timeEl(j.b, j)
          ])))
        ]);
      mundo.append(pe(0, Y(i), corpo));
    });
    mundo.append(pe(0, Y(N), el('div', { class: 'cc-mapa-taca' }, [el('span', { class: 'cc-mapa-taca-ic', text: '🏆' }), el('p', { text: 'A taça' })]), 'taca'));
    const faltam = total - idx;
    const box = $('cc-mapa');
    const pular = el('button', { type: 'button', class: 'cc-mapa-pular', text: 'Pular ▸' });
    box.replaceChildren(
      el('div', { class: 'cc-mapa-ceu', 'aria-hidden': 'true' }),
      el('div', { class: 'cc-mapa-cena', 'aria-hidden': 'true' }, [mundo]),
      el('div', { class: 'cc-mapa-hud' }, [
        el('p', { class: 'cc-mapa-k', text: '🗺️ Mapa até a taça' }),
        el('p', { class: 'cc-mapa-fase', text: est[cur].nome }),
        el('p', { class: 'cc-mapa-sub', text: faltam === 1 ? 'Uma vitória separa o campeão da taça' : 'Mais ' + faltam + ' vitórias até a taça' }),
        el('p', { class: 'cc-mapa-agora' }, [el('img', { src: m.a.crest, alt: '' }), el('span', { text: m.a.name + ' x ' + m.b.name }), el('img', { src: m.b.crest, alt: '' })])
      ]),
      pular
    );
    const cam = (y, z) => { mundo.style.transform = 'rotateX(' + MAPA_ANG + 'deg) rotateZ(' + z + 'deg) translateY(' + y + 'px)'; };
    cam(POUCO_MOV ? MAPA_D : -MAPA_D * 0.15, POUCO_MOV ? 0 : 5);
    box.hidden = false;
    // o mapa foi desenhado para uns 1100 x 620: em telas menores (ou maiores), tudo acompanha
    const rb = box.getBoundingClientRect();
    if (rb.width) box.querySelector('.cc-mapa-cena').style.zoom = clamp(Math.min(rb.width / 1100, rb.height / 620), 0.4, 1.8).toFixed(3);
    const fim = () => { const ok = !!mapa; fecharMapa(false); if (ok) depois(); };
    mapa = { m, timers: [] };
    pular.addEventListener('click', fim);
    void box.offsetWidth;
    box.classList.add('on');
    if (!POUCO_MOV) mapa.timers.push(setTimeout(() => { mundo.classList.add('voa'); cam(MAPA_D, 0); }, 420));
    mapa.timers.push(setTimeout(fim, POUCO_MOV ? 3200 : 6000));
    Kit.sfx('revela');
    manterTorcida();
  }


  // ---------- cartinha de quem marcou (por cima do campo, durante a pausa do gol) ----------
  const GOL_HOLD = 2000; // ms de relógio de verdade
  let golVisto = '';
  function golCard(m, e, idx) {
    const box = $('cc-golcard');
    const key = m ? m.id + ':' + idx : '';
    if (key === golVisto) return;
    golVisto = key;
    if (!m) { box.hidden = true; box.replaceChildren(); return; }
    const p = e.who, t = e.team === 0 ? m.a : m.b, col = matchColors(m)[e.team];
    const noJogo = m.events.slice(0, idx + 1).filter((x) => x.t === 'gol' && x.who === p).length;
    const naCopa = ((stats[p.user] && stats[p.user].gols) || 0) + noJogo;
    const url = p.slug && avatars.get(p.slug);
    const cor = corCanal(p.canal);
    const attrs = p.pos === 'GOL' ? [['GOL', p.gk], ['DEF', p.def], ['PAS', p.pas], ['VEL', p.vel]] : [['FIN', p.fin], ['PAS', p.pas], ['VEL', p.vel], ['DEF', p.def]];
    const extra = [noJogo >= 3 ? '🎩 Hat-trick!' : noJogo === 2 ? '2º gol no jogo' : '', naCopa > 1 ? naCopa + 'º gol na Copa' : '1º gol na Copa', e.assist ? 'Assistência de ' + e.assist.name : '', e.minute + "'"].filter(Boolean);
    box.style.setProperty('--tc', col);
    box.replaceChildren(
      el('div', { class: 'cc-gc-rays', 'aria-hidden': 'true' }),
      el('div', { class: 'cc-gc' + (p.ovr >= GERAL + 6 ? ' especial' : '') + (noJogo >= 3 ? ' hat' : ''), style: cor ? '--cc:' + cor : '' }, [
        el('div', { class: 'cc-gc-top' }, [el('b', { class: 'cc-gc-ovr', text: String(p.ovr) }), el('span', { class: 'cc-gc-pos', text: p.pos }), el('img', { class: 'cc-gc-crest', src: t.crest, alt: '' })]),
        el('div', { class: 'cc-gc-foto' }, [url ? el('img', { src: url, alt: '', referrerpolicy: 'no-referrer' }) : el('span', { text: initials(p.name) })]),
        el('p', { class: 'cc-gc-nome', text: p.name }),
        el('div', { class: 'cc-gc-attrs' }, attrs.map(([k, v]) => el('span', {}, [el('b', { text: String(v) }), el('small', { text: k })]))),
        cor ? el('p', { class: 'cc-gc-chat', text: 'chat de ' + p.canal }) : null
      ]),
      el('div', { class: 'cc-gc-txt' }, [
        el('p', { class: 'cc-gc-gol', text: noJogo >= 3 ? 'HAT-TRICK!' : goalTitle(e).toUpperCase() }),
        el('p', { class: 'cc-gc-time' }, [el('img', { src: t.crest, alt: '' }), el('span', { text: t.name + ' ' + e.score[0] + ' x ' + e.score[1] })]),
        el('ul', { class: 'cc-gc-extra' }, extra.map((x) => el('li', { text: x })))
      ])
    );
    box.hidden = false;
  }

  // ---------- estádio: torcida nas cores dos times, placas de LED e refletores (canvas atrás do campo) ----------
  // visível: 1320 x 672 (arquibancadas largas dos lados, onde sobra espaço); o canvas tem 48 a mais de cada lado
  // para a torcida acompanhar a câmera sem mostrar a borda
  const EST = { W: 1416, H: 768, fx: 208, fy: 104, fw: 1000, fh: 560, o: 48 };
  const PELES = ['#f1c9a5', '#e0b088', '#c68e62', '#9a6440', '#6b4429', '#4a3020'];
  const POUCO_MOV = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const tom = (h, f) => 'rgb(' + rgb(h).map((v) => Math.round(f >= 0 ? v + (255 - v) * f : v * (1 + f))).join(',') + ')';
  let torcida = null, clima = null;

  // ---------- clima e horário: cada jogo com a sua cara (o mesmo sorteio em todas as telas da sala) ----------
  const HORAS = { dia: '☀️ Dia', tarde: '🌇 Fim de tarde', noite: '🌙 Noite' };
  const TEMPOS = { limpo: '', chuva: '🌧️ Chuva', neblina: '🌫️ Neblina', papel: '🎊 Chuva de papel' };
  function climaDe(m) {
    const r = seeded(((m.seed || m.id || 7) * 7919) ^ 0x5bd1e995);
    const final = m.fase === 'Final', a = r(), b = r();
    const hora = final ? 'noite' : a < 0.3 ? 'dia' : a < 0.55 ? 'tarde' : 'noite';
    const tempo = final ? 'papel' : b < 0.22 ? 'chuva' : b < 0.36 ? 'neblina' : 'limpo';
    const pocas = tempo === 'chuva' ? Array.from({ length: 7 }, () => ({ x: 0.08 + r() * 0.84, y: 0.12 + r() * 0.76, rx: 34 + r() * 52, ry: 10 + r() * 13, a: (r() - 0.5) * 0.4 })) : [];
    const nome = (tempo === 'chuva' && hora === 'dia' ? '☁️ Dia nublado' : HORAS[hora]) + (TEMPOS[tempo] ? ' · ' + TEMPOS[tempo] : '');
    return { hora, tempo, pocas, nome };
  }
  // chuva, neblina e papel picado por cima de tudo (no campo e na arquibancada); t em segundos
  function climaTela(ctx, W, H, K, COL, t) {
    if (!K) return;
    ctx.save();
    if (K.hora === 'tarde') { const g = ctx.createLinearGradient(W, 0, 0, H); g.addColorStop(0, 'rgba(255,150,60,.28)'); g.addColorStop(0.6, 'rgba(255,120,60,.08)'); g.addColorStop(1, 'rgba(255,120,60,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
    if (K.tempo === 'chuva') {
      ctx.fillStyle = K.hora === 'dia' ? 'rgba(70,80,92,.24)' : 'rgba(16,26,40,.2)'; ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = K.hora === 'noite' ? 'rgba(210,225,255,.42)' : 'rgba(215,225,240,.34)'; ctx.lineWidth = 1.3; ctx.lineCap = 'round'; ctx.beginPath();
      const n = Math.round((W * H) / 4200);
      for (let k = 0; k < n; k++) {
        const d = t * (700 + ((k * 53) % 420));
        const y = (((k * 631) % (H + 40)) + d) % (H + 40) - 20, x = ((((k * 977) % W) - d * 0.22) % W + W) % W;
        ctx.moveTo(x, y); ctx.lineTo(x - 3.5, y + 15);
      }
      ctx.stroke();
    } else if (K.tempo === 'neblina') {
      const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(214,222,228,.44)'); g.addColorStop(0.55, 'rgba(214,222,228,.2)'); g.addColorStop(1, 'rgba(214,222,228,.1)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      for (let k = 0; k < 5; k++) {
        const x = ((((k * 0.31) + t * 0.012 * (1 + (k % 2))) % 1.4) - 0.2) * W, y = H * (0.15 + ((k * 0.19) % 0.8)), r = H * (0.35 + (k % 3) * 0.1);
        const gg = ctx.createRadialGradient(x, y, 0, x, y, r); gg.addColorStop(0, 'rgba(225,232,236,.24)'); gg.addColorStop(1, 'rgba(225,232,236,0)');
        ctx.fillStyle = gg; ctx.fillRect(x - r, y - r, r * 2, r * 2);
      }
    } else if (K.tempo === 'papel') {
      // a final: papel picado caindo devagar, nas cores dos dois times, dourado e branco
      const cols = [COL[0], COL[1], '#ffd23f', '#ffffff'], n = Math.round((W * H) / 3500);
      ctx.globalAlpha = 0.88;
      for (let k = 0; k < n; k++) {
        const y = (((k * 631) % (H + 30)) + t * (26 + (k % 5) * 11)) % (H + 30) - 15;
        const x = ((((k * 977) % W) + Math.sin(t * 0.9 + k) * 18 + t * 6) % W + W) % W;
        const a = t * (0.8 + (k % 3) * 0.5) + k, f = Math.cos(t * 3 + k * 1.3), c = Math.cos(a), s = Math.sin(a);
        ctx.setTransform(c, s, -s * f, c * f, x, y);
        ctx.fillStyle = cols[k % 4]; ctx.fillRect(-4, -2.5, 8, 5);
      }
    }
    ctx.restore();
  }
  // sombra de cada jogador: de dia uma só, no fim de tarde comprida, de noite quatro (uma de cada refletor)
  function sombra(ctx, x, y, R) {
    const h = clima ? clima.hora : 'noite', ny = !!clima && clima.tempo === 'neblina';
    const e = (dx, dy, rx, ry, a, al) => { ctx.fillStyle = 'rgba(0,0,0,' + al + ')'; ctx.beginPath(); ctx.ellipse(x + dx, y + dy, rx, ry, a, 0, 6.2832); ctx.fill(); };
    if (ny) return e(2, R * 0.95, R * 0.85, R * 0.3, 0, 0.16);
    if (h === 'noite') { [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sy]) => e(sx * R * 0.55, R * 0.95 + sy * R * 0.14, R * 0.95, R * 0.22, sx * sy * 0.45, 0.12)); return; }
    if (h === 'tarde') return e(R * 1.25, R * 0.8, R * 1.6, R * 0.3, 0.2, 0.27);
    e(R * 0.45, R * 0.92, R * 0.95, R * 0.32, 0.12, 0.3);
  }
  // poças no gramado (na chuva): refletem quem passa por cima, a bola e a luz; pingos abrem anéis
  function desenharPocas(ctx, W, H, S, R, t) {
    const { pl, T, COL, ball } = S;
    clima.pocas.forEach((q, n) => {
      const x = q.x * W, y = q.y * H;
      ctx.save();
      ctx.beginPath(); ctx.ellipse(x, y, q.rx, q.ry, q.a, 0, 6.2832);
      const fundo = ctx.createRadialGradient(x, y, 0, x, y, q.rx);
      fundo.addColorStop(0, clima.hora === 'noite' ? 'rgba(70,96,120,.55)' : 'rgba(120,140,160,.5)'); fundo.addColorStop(1, 'rgba(18,36,50,.55)');
      ctx.fillStyle = fundo; ctx.fill();
      ctx.strokeStyle = 'rgba(210,230,250,.35)'; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.clip();
      const g = ctx.createLinearGradient(x - q.rx, y - q.ry, x + q.rx, y + q.ry); g.addColorStop(0, 'rgba(190,215,240,0)'); g.addColorStop(0.5, 'rgba(225,238,255,.35)'); g.addColorStop(1, 'rgba(190,215,240,0)');
      ctx.fillStyle = g; ctx.fillRect(x - q.rx, y - q.ry, q.rx * 2, q.ry * 2);
      // o brilho do refletor mais perto, refletido na água
      const lx = x + (q.x < 0.5 ? -1 : 1) * q.rx * 0.35, ly = y - q.ry * 0.2, gl = ctx.createRadialGradient(lx, ly, 0, lx, ly, q.ry * 1.1);
      gl.addColorStop(0, 'rgba(255,250,230,' + (clima.hora === 'noite' ? 0.75 : 0.4) + ')'); gl.addColorStop(1, 'rgba(255,250,230,0)');
      ctx.fillStyle = gl; ctx.fillRect(lx - q.ry * 1.1, ly - q.ry * 1.1, q.ry * 2.2, q.ry * 2.2);
      ctx.globalAlpha = 0.45;
      [0, 1].forEach((k) => pl[k].forEach((pp, idx) => {
        const px = pp.x * W, py = pp.y * H, pe = py + R * 0.95;
        if (Math.abs(px - x) > q.rx + R || Math.abs(pe + R - y) > q.ry + R * 2) return;
        // espelhado na linha do pé
        ctx.save(); ctx.translate(0, 2 * pe); ctx.scale(1, -1); avatarAt(ctx, T[k].players[idx], COL[k], px, py, R); ctx.restore();
      }));
      if (ball) { const bx = ball.x * W, by = ball.y * H + 7; if (Math.abs(bx - x) < q.rx + 8 && Math.abs(by - y) < q.ry + 10) { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(bx, by + 6 + (ball.z || 0) * H, 6, 0, 6.2832); ctx.fill(); } }
      ctx.globalAlpha = 1;
      ctx.strokeStyle = 'rgba(220,235,255,.55)'; ctx.lineWidth = 1;
      for (let k = 0; k < 3; k++) {
        const v = t * 0.9 + k / 3 + n * 0.13, f = v % 1, ci = Math.floor(v);
        const ox = (((ci * 7 + k * 13 + n * 5) % 10) / 10 - 0.5) * q.rx * 1.2, oy = (((ci * 3 + k * 11 + n) % 10) / 10 - 0.5) * q.ry * 1.2, rr2 = 2 + f * 12;
        ctx.globalAlpha = 1 - f; ctx.beginPath(); ctx.ellipse(x + ox, y + oy, rr2, rr2 * 0.35, 0, 0, 6.2832); ctx.stroke();
      }
      ctx.restore();
    });
  }

  // ---------- a torcida é o chat: quem escreve vira torcedor (com o nick) do lado do seu time ----------
  // !ola: a ola dá a volta no estádio · !sinalizador: fumaça na cor do time, no setor de quem pediu
  const fas = new Map(); // user → torcedor { user, name, h (o assento), lado, ultimo }
  const OLA_VOLTA = 4200, OLA_VOLTAS = 2, SIN_VIDA = 7000, FUMACA = 4600, MOS_DUR = 3800;
  const palavras = (s) => ' ' + Kit.norm(s) + ' ';
  function torcedor(msg) {
    if (!msg || !msg.user) return;
    const u = String(msg.user), agora = performance.now();
    let f = fas.get(u);
    if (!f) {
      f = { user: u, name: String(msg.name || 'alguém').slice(0, 24), h: null, lado: 0, ultimo: 0, sinAte: 0, pele: Math.floor(Math.random() * PELES.length) };
      fas.set(u, f);
      if (fas.size > 800) { let velho = null; fas.forEach((x) => { if (!velho || x.ultimo < velho.ultimo) velho = x; }); if (velho.h) velho.h.fan = null; fas.delete(velho.user); }
    }
    f.ultimo = agora;
    if (!torcida || phase !== 'jogo' || !current) return;
    const lado = ladoDoFa(f, current, palavras(msg.text || ''));
    if (!f.h || f.lado !== lado || f.m !== current.id) sentar(f, lado, false);
    if (POUCO_MOV) return;
    const txt = String(msg.text || '');
    if (/^\s*!ol[aá](\s|!|$)/i.test(txt)) ola(f);
    else if (/^\s*!bandeir[aã]o/i.test(txt)) bandeirao(f);
    else if (/^\s*!vaia/i.test(txt)) vaia(f);
    else if (/^\s*!roj[aã]o/i.test(txt)) rojao(f);
    else if (/^\s*!sinalizador/i.test(txt)) sinalizador(f);
  }
  // o time do torcedor: quem joga torce pelo próprio time; quem cita um dos times na mensagem vira torcedor dele;
  // o resto se divide entre os dois lados
  function ladoDoFa(f, m, txt) {
    const u = f.user, ut = 't' + TAG_TESTE + '-' + u;
    for (const k of [0, 1]) if ((k ? m.b : m.a).players.some((p) => p && (p.user === u || p.user === ut))) return k;
    for (const k of [0, 1]) if (txt.includes(palavras((k ? m.b : m.a).name))) { f.escolha = { id: m.id, k }; return k; }
    if (f.escolha && f.escolha.id === m.id) return f.escolha.k;
    let h = 7;
    for (const c of u + ':' + m.id) h = (h * 31 + c.charCodeAt(0)) | 0;
    return Math.abs(h) % 2;
  }
  // assento livre na frente; lotou: quem está quieto há mais tempo dá o lugar
  function sentar(f, lado, semDespejo) {
    const T = torcida;
    if (f.h && f.h.fan === f) f.h.fan = null;
    f.h = null;
    let h = T.vis[lado].find((s) => !s.fan);
    if (!h) {
      if (semDespejo || !T.vis[lado].length) return false;
      h = T.vis[lado].reduce((a, s) => (s.fan.ultimo < a.fan.ultimo ? s : a));
      h.fan.h = null;
    }
    h.fan = f; f.h = h; f.lado = lado; f.m = current ? current.id : 0;
    return true;
  }
  function ola(f) {
    const T = torcida, agora = performance.now();
    if (T.ola && agora - T.ola.ini < OLA_VOLTA * OLA_VOLTAS + 3000) return; // uma de cada vez
    T.ola = { ini: agora, quem: f.name };
    T.led = { txt: '🌊 OLA DO CHAT · PUXADA POR ' + f.name.toUpperCase() + '   ', ate: agora + OLA_VOLTA * OLA_VOLTAS, cor: '#3ee6ff' };
  }
  // bandeirão: uma bandeira gigante do time desce pela arquibancada do setor, balança e depois enrola de volta
  const BAND_DUR = 8000, BAND_W = 124, BAND_H = 360;
  function bandeirao(f) {
    const T = torcida, agora = performance.now();
    if (!f.h || agora < (f.bandAte || 0) || T.band.some((b) => b.lado === f.lado && agora < b.ini + BAND_DUR)) return; // um por lado de cada vez
    f.bandAte = agora + 20000;
    const { W, H, fx, fw, o } = EST, l = f.lado;
    const x = l === 0 ? o + 4 : fx + fw + 34, y = clamp(f.h.y - BAND_H / 2, o + 10, H - o - 10 - BAND_H);
    T.band = T.band.filter((b) => agora < b.ini + BAND_DUR);
    T.band.push({ lado: l, x, y, ini: agora, tex: texturaBandeira(T.times[l], T.COL[l]), s: Math.random() * 10 });
    T.led = { txt: '🚩 BANDEIRÃO DO ' + T.times[l].name.toUpperCase() + ' · PUXADO POR ' + f.name.toUpperCase() + '   ', ate: agora + 5000, cor: T.COL[l] };
  }
  // o pano: a cor do time com faixas diagonais, a sigla em cima e embaixo e o escudo no meio
  function texturaBandeira(t, cor) {
    const c = document.createElement('canvas'); c.width = BAND_W; c.height = BAND_H;
    const g = c.getContext('2d'), outra = isLight(cor) ? tom(cor, -0.62) : '#f4f4f4';
    g.fillStyle = cor; g.fillRect(0, 0, BAND_W, BAND_H);
    g.save(); g.globalAlpha = 0.85; g.strokeStyle = outra; g.lineWidth = 14;
    for (let k = -BAND_H; k < BAND_W + BAND_H; k += 64) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k - BAND_H * 0.55, BAND_H); g.stroke(); }
    g.restore();
    g.fillStyle = isLight(cor) ? '#1c2026' : '#f4f4f4'; g.beginPath(); g.arc(BAND_W / 2, BAND_H / 2, 52, 0, 6.2832); g.fill();
    g.strokeStyle = cor; g.lineWidth = 4; g.stroke();
    crestAt(g, t, BAND_W / 2, BAND_H / 2, 78);
    g.fillStyle = outra; g.font = FONT(900, 30, 'd'); g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 5; g.strokeStyle = cor;
    [44, BAND_H - 44].forEach((y) => { g.strokeText(sigla(t), BAND_W / 2, y); g.fillText(sigla(t), BAND_W / 2, y); });
    g.strokeStyle = outra; g.lineWidth = 6; g.strokeRect(3, 3, BAND_W - 6, BAND_H - 6);
    return c;
  }
  function desenharBandeiras(ctx, T, now, t) {
    T.band = T.band.filter((b) => now < b.ini + BAND_DUR);
    T.band.forEach((b) => {
      const el2 = now - b.ini;
      // desenrola de cima para baixo em 1,3 s; no fim, enrola de volta em 0,9 s
      const abre = Math.min(easeOut(clamp(el2 / 1300, 0, 1)), clamp((BAND_DUR - el2) / 900, 0, 1)), hv = BAND_H * abre;
      if (hv < 2) return;
      ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(b.x + 5, b.y + 6, BAND_W, hv);
      // o pano balança: cada faixa horizontal anda um pouco para o lado e fica mais clara ou mais escura
      for (let sy = 0; sy < hv; sy += 6) {
        const hh = Math.min(6, hv - sy), fase = sy * 0.045 + t * 3.2 + b.s, off = Math.sin(fase) * 3.5 * (0.35 + sy / BAND_H);
        ctx.drawImage(b.tex, 0, sy, BAND_W, hh, b.x + off, b.y + sy, BAND_W, hh);
        const luz = Math.cos(fase);
        ctx.fillStyle = luz > 0 ? 'rgba(255,255,255,' + (0.12 * luz).toFixed(3) + ')' : 'rgba(0,0,0,' + (-0.2 * luz).toFixed(3) + ')';
        ctx.fillRect(b.x + off, b.y + sy, BAND_W, hh);
      }
      // o rolo que ainda não abriu, embaixo
      if (abre < 1) { ctx.fillStyle = tom(T.COL[b.lado], -0.35); rr(ctx, b.x - 3, b.y + hv - 5, BAND_W + 6, 11, 5); ctx.fill(); }
      // as mãos da torcida segurando a borda de cima
      ctx.fillStyle = PELES[1];
      for (let k = 0; k < 6; k++) { ctx.beginPath(); ctx.arc(b.x + 10 + k * ((BAND_W - 20) / 5), b.y - 2 + Math.sin(t * 6 + k) * 1.5, 3.4, 0, 6.2832); ctx.fill(); }
    });
  }
  function sinalizador(f) {
    const T = torcida, agora = performance.now();
    if (!f.h || agora < f.sinAte || T.sin.filter((s) => agora < s.ini + SIN_VIDA).length >= 5) return;
    f.sinAte = agora + 15000;
    T.sin.push({ x: f.h.x, y: f.h.y - f.h.r * 2.4, cor: T.COL[f.lado], ini: agora, s: Math.random() * 100 });
    if (!(T.led && agora < T.led.ate && T.ola && agora - T.ola.ini < OLA_VOLTA * OLA_VOLTAS)) T.led = { txt: '🔥 ' + f.name.toUpperCase() + ' ACENDEU UM SINALIZADOR   ', ate: agora + 4500, cor: T.COL[f.lado] };
  }
  // vaia: o lado de quem mandou faz polegar para baixo e o LED mostra UUUUH
  const VAIA_DUR = 3600;
  function vaia(f) {
    const T = torcida, agora = performance.now();
    if (agora < (f.vaiaAte || 0) || agora - T.vaias[f.lado] < VAIA_DUR + 1500) return;
    f.vaiaAte = agora + 15000;
    T.vaias[f.lado] = agora;
    T.led = { txt: 'UUUUH  👎  ', ate: agora + VAIA_DUR, cor: T.COL[f.lado], vaia: true };
  }
  // rojão: sobe da arquibancada, faz uma curva e estoura em cima do campo, com um clarão
  const ROJ_SOBE = 750, ROJ_ESTOURO = 1500;
  function rojao(f) {
    const T = torcida, agora = performance.now();
    if (!f.h || agora < (f.rojAte || 0) || T.roj.filter((r) => agora < r.ini + ROJ_SOBE + ROJ_ESTOURO).length >= 3) return;
    f.rojAte = agora + 15000;
    const { fx, fy, fw, fh } = EST, l = f.lado;
    T.roj.push({ x0: f.h.x, y0: f.h.y - f.h.r * 2, x1: l === 0 ? fx + fw * (0.12 + Math.random() * 0.22) : fx + fw * (0.66 + Math.random() * 0.22), y1: fy + fh * (0.14 + Math.random() * 0.3), ini: agora, cor: T.COL[l], s: Math.random() * 1000 });
    if (!(T.led && agora < T.led.ate && (T.led.vaia || (T.ola && agora - T.ola.ini < OLA_VOLTA * OLA_VOLTAS)))) T.led = { txt: '🚀 ROJÃO DE ' + f.name.toUpperCase() + '   ', ate: agora + 3000, cor: T.COL[l] };
  }
  // desenha os rojões nos dois canvas (dx, dy: onde fica o canvas do campo dentro do estádio), para o rastro passar de um para o outro
  function desenharRojoes(ctx, now, dx, dy) {
    const T = torcida;
    if (!T || !T.roj.length) return;
    T.roj = T.roj.filter((r) => now < r.ini + ROJ_SOBE + ROJ_ESTOURO);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    T.roj.forEach((r) => {
      const el2 = now - r.ini, x0 = r.x0 + dx, y0 = r.y0 + dy, x1 = r.x1 + dx, y1 = r.y1 + dy;
      const cx = (x0 + x1) / 2, cy = Math.min(y0, y1) - 120; // a curva do voo
      const pt = (q) => ({ x: (1 - q) * (1 - q) * x0 + 2 * (1 - q) * q * cx + q * q * x1, y: (1 - q) * (1 - q) * y0 + 2 * (1 - q) * q * cy + q * q * y1 });
      if (el2 < ROJ_SOBE) {
        const q = easeOut(el2 / ROJ_SOBE);
        // rastro de faísca
        ctx.lineCap = 'round';
        for (let k = 0; k < 12; k++) {
          const a = pt(Math.max(0, q - k * 0.025)), b = pt(Math.max(0, q - (k + 1) * 0.025));
          ctx.strokeStyle = 'rgba(255,' + (210 - k * 12) + ',120,' + (0.9 - k * 0.07).toFixed(2) + ')'; ctx.lineWidth = 3.2 - k * 0.2;
          ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        }
        const p = pt(q), g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 14);
        g.addColorStop(0, 'rgba(255,255,240,1)'); g.addColorStop(1, 'rgba(255,180,90,0)');
        ctx.fillStyle = g; ctx.fillRect(p.x - 14, p.y - 14, 28, 28);
        return;
      }
      // estouro: clarão e fagulhas nas cores do time, dourado e branco, caindo
      const e = el2 - ROJ_SOBE, q = e / ROJ_ESTOURO;
      if (e < 260) {
        const a = 0.75 * (1 - e / 260), R = 90 + e * 1.8, g = ctx.createRadialGradient(x1, y1, 0, x1, y1, R);
        g.addColorStop(0, 'rgba(255,255,255,' + a.toFixed(3) + ')'); g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g; ctx.fillRect(x1 - R, y1 - R, R * 2, R * 2);
      }
      const cols = [r.cor, '#ffd23f', '#ffffff'];
      for (let k = 0; k < 110; k++) {
        const ang = (k / 110) * 6.2832 + Math.sin(r.s + k * 7.3) * 0.12, v = 190 + ((k * 37 + r.s) % 130);
        const t2 = e / 1000, px = x1 + Math.cos(ang) * v * t2 * (1 - q * 0.45), py = y1 + Math.sin(ang) * v * t2 * (1 - q * 0.45) + 70 * t2 * t2;
        ctx.globalAlpha = Math.max(0, 1 - q * q);
        ctx.fillStyle = cols[k % 3]; ctx.beginPath(); ctx.arc(px, py, 3.4 * (1 - q * 0.5), 0, 6.2832); ctx.fill();
      }
      ctx.globalAlpha = 1;
    });
    ctx.restore();
  }
  const fumacas = new Map();
  function fumacaDe(cor) {
    if (!fumacas.has(cor)) {
      const c = document.createElement('canvas'); c.width = c.height = 64;
      const g = c.getContext('2d'), [r, gg, b] = rgb(cor).map((v) => Math.round(v + (255 - v) * 0.12)), cs = r + ',' + gg + ',' + b;
      const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32); grd.addColorStop(0, 'rgba(' + cs + ',.9)'); grd.addColorStop(0.5, 'rgba(' + cs + ',.45)'); grd.addColorStop(1, 'rgba(' + cs + ',0)');
      g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
      fumacas.set(cor, c);
    }
    return fumacas.get(cor);
  }

  function montarTorcida(m) {
    const COL = matchColors(m), rnd = seeded(m.seed || m.id || 7), camisas = new Map(), peles = new Map(), lados = [[], []], vis = [[], []];
    const { W, H, fx, fy, fw, fh, o } = EST, px = 17, py = 19;
    const poe = (mp, cor, h) => { if (!mp.has(cor)) mp.set(cor, []); mp.get(cor).push(h); };
    for (let y = 14, row = 0; y < H + 10; y += py, row++) {
      for (let x = 6 + (row % 2) * 8; x < W; x += px) {
        if (x > fx - 30 && x < fx + fw + 30 && y > fy - 26 && y < fy + fh + 34) continue; // campo e placas
        const lado = x < W / 2 ? 0 : 1, c = COL[lado], r = rnd();
        const camisa = r < 0.5 ? c : r < 0.68 ? tom(c, 0.35) : r < 0.84 ? tom(c, -0.45) : r < 0.93 ? '#e6dfd2' : '#2b3036';
        const h = { x: x + (rnd() - 0.5) * 5, y: y + (rnd() - 0.5) * 4, f: rnd() * 6.283, lado, r: 4.6 + rnd() * 1.2, fan: null };
        h.ang = Math.atan2((h.y - H / 2) / H, (h.x - W / 2) / W);
        poe(camisas, camisa, h); poe(peles, PELES[Math.floor(rnd() * PELES.length)], h);
        lados[lado].push(h);
        // os lugares que aparecem na tela (as arquibancadas dos lados), da frente para trás
        if (h.y > o + 12 && h.y < H - o - 8 && ((h.x > o + 6 && h.x < fx - 34) || (h.x > fx + fw + 34 && h.x < W - o - 6))) {
          h.frente = (lado === 0 ? fx - 30 - h.x : h.x - (fx + fw + 30)) + rnd() * 46;
          vis[lado].push(h);
        }
      }
    }
    vis.forEach((L) => L.sort((a, b) => a.frente - b.frente));
    torcida = { COL, times: [m.a, m.b], camisas: [...camisas], peles: [...peles], lados, vis, festa: -1, ate: 0, ultimo: 0, flashes: [], sin: [], band: [], roj: [], vaias: [-1e9, -1e9], ola: null, led: null, mos: null };
    // quem falou nos últimos 10 minutos já chega sentado (os mais animados na frente)
    const agora = performance.now();
    [...fas.values()].filter((f) => { f.h = null; return agora - f.ultimo < 600000; }).sort((a, b) => b.ultimo - a.ultimo)
      .forEach((f) => sentar(f, ladoDoFa(f, m, ''), true));
  }
  // festa do gol (mos: e o mosaico com o escudo do time na arquibancada)
  function festaTorcida(lado, mos) {
    if (!torcida || POUCO_MOV) return;
    torcida.festa = lado; torcida.ate = performance.now() + 2800;
    if (mos) torcida.mos = { lado, ini: performance.now() };
  }
  // mosaico: cada torcedor levanta uma placa; de baixo para cima, faixas nas cores do time e o escudo no meio
  function mosaico(ctx, T, now) {
    const M = T.mos, el2 = M ? now - M.ini : 0;
    if (!M || el2 > MOS_DUR) { T.mos = null; return; }
    const l = M.lado, cor = T.COL[l], { W, H, fx, fw, o } = EST, cw = 13, chh = 13;
    const x0 = l === 0 ? 0 : fx + fw + 30, x1 = l === 0 ? fx - 30 : W;
    const outra = isLight(cor) ? tom(cor, -0.6) : '#f4f4f4';
    const sobe = (y) => { const k = clamp((el2 - ((H - y) / H) * 650) / 170, 0, 1); return Math.min(k, clamp((MOS_DUR - el2) / 320, 0, 1)); };
    for (let y = 0; y < H; y += chh) {
      const k = sobe(y);
      if (k <= 0) continue;
      ctx.fillStyle = Math.floor((y + 26) / 52) % 2 ? outra : cor;
      const hh = (chh - 2) * k, yy = y + 1 + (chh - 2 - hh) / 2;
      for (let x = x0; x < x1; x += cw) ctx.fillRect(x + 1, yy, cw - 2, hh);
    }
    // o escudo no meio da arquibancada, com as frestas entre as placas
    const S = Math.min(122, (l === 0 ? fx - 30 - o : W - o - (fx + fw + 30)) - 8), cx = l === 0 ? (o + fx - 30) / 2 : (fx + fw + 30 + W - o) / 2, cy = H / 2;
    const k = sobe(cy);
    if (k <= 0) return;
    ctx.save();
    ctx.translate(cx, cy); ctx.scale(1, k);
    ctx.fillStyle = isLight(cor) ? '#1c2026' : '#f4f4f4'; ctx.fillRect(-S / 2 - 4, -S / 2 - 4, S + 8, S + 8);
    crestAt(ctx, T.times[l], 0, 0, S * 0.9);
    ctx.strokeStyle = 'rgba(0,0,0,.3)'; ctx.lineWidth = 1.4; ctx.beginPath();
    for (let v = -S / 2 - 4; v <= S / 2 + 4; v += cw) { ctx.moveTo(v, -S / 2 - 4); ctx.lineTo(v, S / 2 + 4); ctx.moveTo(-S / 2 - 4, v); ctx.lineTo(S / 2 + 4, v); }
    ctx.stroke();
    ctx.restore();
  }
  function desenharTorcida(now, sempre) {
    const cv = $('cc-torcida');
    if (!cv || !torcida) return;
    const T = torcida, festa = now < T.ate ? T.festa : -1, K = clima || {};
    if (!sempre && now - T.ultimo < (festa >= 0 || T.ola || T.sin.length || T.band.length || T.roj.length || now - Math.max(...T.vaias) < VAIA_DUR ? 16 : 40)) return; // parada, a torcida não precisa de 60 quadros por segundo
    T.ultimo = now;
    const ctx = cv.getContext('2d'), { W, H, fx, fy, fw, fh } = EST, t = POUCO_MOV ? 0 : now / 1000;
    // arquibancada com degraus (de dia aparece mais)
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = K.hora === 'dia' ? '#1f2b33' : K.hora === 'tarde' ? '#17141b' : '#0a0f0d'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = K.hora === 'dia' ? 'rgba(255,255,255,.07)' : 'rgba(255,255,255,.04)';
    for (let y = 0; y < H; y += 19) ctx.fillRect(0, y + 16, W, 3);
    // a ola: um ângulo que dá a volta no estádio; quem está nele levanta
    const olaT = T.ola ? now - T.ola.ini : -1, olaOn = olaT >= 0 && olaT < OLA_VOLTA * OLA_VOLTAS + 500;
    if (T.ola && !olaOn && olaT > OLA_VOLTA * OLA_VOLTAS + 3000) T.ola = null;
    const olaA = -Math.PI * 0.6 + (olaT / OLA_VOLTA) * 6.2832;
    const ergue = (h) => {
      if (!olaOn) return 0;
      let d = (olaA - h.ang) % 6.2832; if (d < 0) d += 6.2832; if (d > Math.PI) d -= 6.2832;
      return Math.max(0, 1 - Math.abs(d) / 0.34);
    };
    // a torcida: o tronco na camisa do time e a cabeça; agrupados por cor (um preenchimento por cor)
    const pulo = (h) => (festa === h.lado ? Math.abs(Math.sin(t * 9 + h.f)) * 8 : Math.sin(t * 1.6 + h.f) * 0.9) + ergue(h) * 11;
    T.camisas.forEach(([cor, L]) => {
      ctx.fillStyle = cor; ctx.beginPath();
      L.forEach((h) => { if (h.fan) return; const y = h.y - pulo(h) + h.r * 1.75; ctx.moveTo(h.x + h.r * 1.45, y); ctx.ellipse(h.x, y, h.r * 1.45, h.r * 1.15, 0, Math.PI, 0); });
      ctx.fill();
    });
    T.peles.forEach(([cor, L]) => {
      ctx.fillStyle = cor; ctx.beginPath();
      L.forEach((h) => { if (h.fan) return; const y = h.y - pulo(h); ctx.moveTo(h.x + h.r, y); ctx.arc(h.x, y, h.r, 0, 6.2832); });
      ctx.fill();
    });
    // braços para cima: na festa (do lado de quem marcou) e na ola (quem está de pé)
    ctx.lineWidth = 2.4; ctx.lineCap = 'round';
    [0, 1].forEach((l) => {
      if (festa !== l && !olaOn) return;
      ctx.strokeStyle = tom(T.COL[l], 0.15); ctx.beginPath();
      T.lados[l].forEach((h, k) => {
        const e = ergue(h);
        if (festa === l ? k % 2 : e < 0.45) return;
        const y = h.y - pulo(h), a = Math.sin(t * 9 + h.f) * 2;
        ctx.moveTo(h.x - h.r * 1.1, y + h.r); ctx.lineTo(h.x - h.r * 1.5 - a, y - h.r * 1.8); ctx.moveTo(h.x + h.r * 1.1, y + h.r); ctx.lineTo(h.x + h.r * 1.5 + a, y - h.r * 1.8);
      });
      ctx.stroke();
    });
    // vaia: o lado inteiro com o polegar para baixo, balançando o braço
    [0, 1].forEach((l) => {
      const ve = now - T.vaias[l];
      if (ve < 0 || ve > VAIA_DUR) return;
      const forca = Math.min(1, ve / 250, (VAIA_DUR - ve) / 400);
      ctx.strokeStyle = PELES[1]; ctx.fillStyle = PELES[1]; ctx.lineWidth = 3; ctx.lineCap = 'round';
      ctx.beginPath();
      T.lados[l].forEach((h, k) => {
        if (k % 3 === 2) return;
        const y = h.y - pulo(h), bal = Math.sin(t * 7 + h.f) * 2.5, hx = h.x + h.r * 1.9, hy = y - h.r * 0.6 + bal - forca * h.r;
        ctx.moveTo(h.x + h.r * 1.1, y + h.r * 1.2); ctx.lineTo(hx, hy); // braço
        ctx.moveTo(hx, hy + 2); ctx.lineTo(hx, hy + 2 + 7 * forca); // polegar para baixo
      });
      ctx.stroke();
      ctx.beginPath();
      T.lados[l].forEach((h, k) => { if (k % 3 === 2) return; const y = h.y - pulo(h), hx = h.x + h.r * 1.9, hy = y - h.r * 0.6 + Math.sin(t * 7 + h.f) * 2.5 - forca * h.r; ctx.moveTo(hx + 3.6, hy); ctx.arc(hx, hy, 3.6, 0, 6.2832); });
      ctx.fill();
      // os 👎 subindo do setor
      const { fx, fw, o } = EST, x0 = l === 0 ? o + 10 : fx + fw + 40, larg = l === 0 ? fx - 40 - x0 : EST.W - o - 10 - x0;
      ctx.font = '22px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (let k = 0; k < 14; k++) {
        const v = (ve / 1600 + k / 14) % 1, y = EST.H - o - 20 - v * (EST.H - 2 * o - 40), x = x0 + ((k * 0.618) % 1) * larg + Math.sin(ve / 300 + k) * 6;
        ctx.globalAlpha = forca * Math.min(1, v * 5, (1 - v) * 4);
        ctx.fillText('👎', x, y);
      }
      ctx.globalAlpha = 1;
    });
    // os torcedores do chat: camisa do time com contorno claro; quem acabou de escrever pula e acende
    ctx.lineWidth = 1.5;
    [0, 1].forEach((l) => T.vis[l].forEach((h) => {
      const f = h.fan;
      if (!f) return;
      const dt = now - f.ultimo, pulso = dt < 900 ? Math.sin((dt / 900) * Math.PI) : 0, y = h.y - pulo(h) - pulso * 12, cor = T.COL[l];
      if (pulso > 0.05) {
        ctx.globalCompositeOperation = 'lighter';
        const g = ctx.createRadialGradient(h.x, y, 0, h.x, y, 24); g.addColorStop(0, 'rgba(255,255,255,' + (0.55 * pulso).toFixed(3) + ')'); g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g; ctx.fillRect(h.x - 24, y - 24, 48, 48);
        ctx.globalCompositeOperation = 'source-over';
      }
      ctx.strokeStyle = pulso > 0.05 ? '#fff' : 'rgba(255,255,255,.7)';
      ctx.fillStyle = tom(cor, 0.12); ctx.beginPath(); ctx.ellipse(h.x, y + h.r * 1.75, h.r * 1.5, h.r * 1.2, 0, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = PELES[f.pele]; ctx.beginPath(); ctx.arc(h.x, y, h.r * 1.05, 0, 6.2832); ctx.fill(); ctx.stroke();
      if (pulso > 0.05) { ctx.strokeStyle = '#fff'; ctx.beginPath(); ctx.moveTo(h.x - h.r * 1.2, y + h.r); ctx.lineTo(h.x - h.r * 1.7, y - h.r * 1.9); ctx.moveTo(h.x + h.r * 1.2, y + h.r); ctx.lineTo(h.x + h.r * 1.7, y - h.r * 1.9); ctx.stroke(); }
    }));
    if (T.mos) mosaico(ctx, T, now);
    // flashes de celular (muitos depois do gol, do lado de quem marcou)
    if (!POUCO_MOV) {
      const n = festa >= 0 ? 6 : Math.random() < 0.3 ? 1 : 0;
      for (let k = 0; k < n; k++) { const L = T.lados[festa >= 0 ? festa : Math.random() < 0.5 ? 0 : 1], h = L[Math.floor(Math.random() * L.length)]; if (h) T.flashes.push({ x: h.x, y: h.y, ate: now + 120 + Math.random() * 120 }); }
      T.flashes = T.flashes.filter((q) => q.ate > now);
    }
    ctx.globalCompositeOperation = 'lighter';
    T.flashes.forEach((q) => { const g = ctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, 10); g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = g; ctx.fillRect(q.x - 10, q.y - 10, 20, 20); });
    // refletores nos cantos (de noite, fortes e com o facho de luz; de dia, apagados)
    const o = EST.o, luz = K.hora === 'dia' ? 0 : K.hora === 'tarde' ? 0.55 : 1;
    const torres = [[o + 40, o], [W - o - 40, o], [o + 40, H - o], [W - o - 40, H - o]];
    if (luz) torres.forEach(([x, y]) => {
      const g = ctx.createRadialGradient(x, y, 0, x, y, 230); g.addColorStop(0, 'rgba(255,248,220,' + (0.55 * luz).toFixed(2) + ')'); g.addColorStop(0.2, 'rgba(255,248,220,' + (0.16 * luz).toFixed(2) + ')'); g.addColorStop(1, 'rgba(255,248,220,0)');
      ctx.fillStyle = g; ctx.fillRect(x - 230, y - 230, 460, 460);
      if (K.hora === 'noite') {
        const ang = Math.atan2(H / 2 - y, W / 2 - x), L = 720, sp = 0.17, gf = ctx.createLinearGradient(x, y, x + Math.cos(ang) * L, y + Math.sin(ang) * L);
        gf.addColorStop(0, 'rgba(255,248,220,.2)'); gf.addColorStop(1, 'rgba(255,248,220,0)');
        ctx.fillStyle = gf; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(ang - sp) * L, y + Math.sin(ang - sp) * L); ctx.lineTo(x + Math.cos(ang + sp) * L, y + Math.sin(ang + sp) * L); ctx.closePath(); ctx.fill();
      }
    });
    ctx.globalCompositeOperation = 'source-over';
    // o nick de quem escreveu agora há pouco, numa plaquinha em cima da cabeça (sem uma cobrir a outra)
    ctx.font = FONT(700, 14); ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
    const postas = [];
    [0, 1].forEach((l) => {
      const lo = l === 0 ? o + 2 : fx + fw + 26, hi = l === 0 ? fx - 26 : W - o - 2;
      T.vis[l].filter((h) => h.fan && now - h.fan.ultimo < 9000).sort((a, b) => b.fan.ultimo - a.fan.ultimo).slice(0, 14).forEach((h) => {
        const f = h.fan, dt = now - f.ultimo, nome = f.name.length > 11 ? f.name.slice(0, 10) + '…' : f.name;
        const w = ctx.measureText(nome).width + 12, hh = 19, pulso = dt < 900 ? Math.sin((dt / 900) * Math.PI) : 0;
        const x = clamp(h.x, lo + w / 2, hi - w / 2), y = h.y - pulo(h) - pulso * 12 - h.r - 15;
        if (postas.some((p) => Math.abs(p.x - x) < (p.w + w) / 2 + 2 && Math.abs(p.y - y) < hh + 1)) return;
        postas.push({ x, y, w });
        ctx.globalAlpha = Math.min(1, (9000 - dt) / 1200);
        ctx.fillStyle = 'rgba(8,10,12,.82)'; rr(ctx, x - w / 2, y - hh / 2, w, hh, 9); ctx.fill();
        ctx.strokeStyle = T.COL[l]; ctx.lineWidth = 1.5; ctx.stroke();
        ctx.fillStyle = nameColor(f.name); ctx.fillText(nome, x, y + 0.5);
      });
    });
    ctx.globalAlpha = 1;
    desenharBandeiras(ctx, T, now, t);
    desenharRojoes(ctx, now, 0, 0);
    // sinalizadores (por cima dos nicks: a fumaça cobre a arquibancada): a luz vermelha que acende a arquibancada em volta, a fumaça grossa que sobe e se espalha,
    // a chama e as faíscas
    T.sin = T.sin.filter((s) => now < s.ini + SIN_VIDA + FUMACA);
    T.sin.forEach((s) => {
      const vivo = now < s.ini + SIN_VIDA, liga = clamp((now - s.ini) / 250, 0, 1), pisca = 0.82 + Math.random() * 0.18;
      if (vivo) {
        ctx.globalCompositeOperation = 'lighter';
        const R = 120 * liga, g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, R);
        g.addColorStop(0, 'rgba(255,70,40,' + (0.42 * pisca).toFixed(3) + ')'); g.addColorStop(0.45, 'rgba(255,40,30,' + (0.16 * pisca).toFixed(3) + ')'); g.addColorStop(1, 'rgba(255,30,20,0)');
        ctx.fillStyle = g; ctx.fillRect(s.x - R, s.y - R, R * 2, R * 2);
        ctx.globalCompositeOperation = 'source-over';
      }
      const spr = fumacaDe(s.cor);
      for (let k = 0; k < 200; k++) {
        const nasce = s.ini + k * 50;
        if (nasce > now || nasce > s.ini + SIN_VIDA) break;
        const a = now - nasce;
        if (a > FUMACA) continue;
        const q = a / FUMACA, r = 10 + q * 72, lado = k % 2 ? 1 : -1;
        const x = s.x + Math.sin(k * 1.7 + s.s) * 8 + q * 42 * Math.sin(s.s) + lado * q * 22 + Math.sin(now / 650 + k) * 6 * q, y = s.y - q * 190 - 6;
        ctx.globalAlpha = 0.78 * (1 - q) * Math.min(1, a / 180);
        ctx.drawImage(spr, x - r, y - r, r * 2, r * 2);
      }
      ctx.globalAlpha = 1;
      if (vivo) {
        ctx.globalCompositeOperation = 'lighter';
        // faíscas: saem da chama, sobem um pouco e caem
        ctx.fillStyle = 'rgba(255,200,120,.95)';
        for (let k = 0; k < 16; k++) {
          const ciclo = 520 + (k % 4) * 90, v = (now - s.ini + k * 137) / ciclo, f = v % 1, ci = Math.floor(v);
          const ang = -Math.PI / 2 + Math.sin(ci * 12.9898 + k * 78.233 + s.s) * 1.1, vel = 34 + ((ci * 7 + k * 13) % 10) * 3;
          const px = s.x + Math.cos(ang) * vel * f, py = s.y + Math.sin(ang) * vel * f + 40 * f * f;
          ctx.globalAlpha = 1 - f; ctx.fillRect(px - 1.2, py - 1.2, 2.4, 2.4);
        }
        ctx.globalAlpha = 1;
        const fl = (22 + Math.random() * 14) * liga, gf = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, fl * 2.4);
        gf.addColorStop(0, 'rgba(255,250,235,1)'); gf.addColorStop(0.14, 'rgba(255,120,70,.95)'); gf.addColorStop(0.4, 'rgba(255,50,35,.55)'); gf.addColorStop(1, 'rgba(255,40,30,0)');
        ctx.fillStyle = gf; ctx.fillRect(s.x - fl * 2.4, s.y - fl * 2.4, fl * 4.8, fl * 4.8);
        ctx.globalCompositeOperation = 'source-over';
      }
    });
    // placas de LED em volta do campo: o texto corre; no gol, vira GOOOL na cor de quem marcou; a ola e o sinalizador aparecem aqui
    const bx = fx - 18, by = fy - 18, bw = fw + 36, bh = fh + 36, e = 14;
    ctx.fillStyle = '#040605';
    ctx.fillRect(bx, by, bw, e); ctx.fillRect(bx, by + bh - e, bw, e); ctx.fillRect(bx, by, e, bh); ctx.fillRect(bx + bw - e, by, e, bh);
    const led = festa < 0 && T.led && now < T.led.ate ? T.led : null;
    ctx.font = FONT(800, 10, 'd'); ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    const txt = festa >= 0 ? 'GOOOL  ⚽  ' : led ? led.txt : 'COPA DO CHAT  ⚽  ', passoT = festa >= 0 ? 110 : led ? ctx.measureText(txt).width + 30 : 170, off = (t * 70) % passoT;
    [by + e / 2 + 0.5, by + bh - e / 2 + 0.5].forEach((ly) => {
      ctx.save(); ctx.beginPath(); ctx.rect(bx + e, ly - e / 2, bw - 2 * e, e); ctx.clip();
      for (let x = bx - passoT + off; x < bx + bw; x += passoT) {
        const lado = x + passoT / 2 < W / 2 ? 0 : 1;
        ctx.fillStyle = festa >= 0 ? (Math.floor(t * 6) % 2 ? '#fff' : tom(T.COL[festa], 0.2)) : led ? (Math.floor(t * (led.vaia ? 8 : 3)) % 2 ? '#fff' : tom(led.cor, 0.2)) : tom(T.COL[lado], 0.25);
        ctx.fillText(txt, x, ly);
      }
      ctx.restore();
    });
    climaTela(ctx, W, H, clima, T.COL, t);
  }
  // fora da animação (fim de jogo, mapa), a arquibancada continua viva: o chat pula, a ola passa
  let torcidaRaf = 0;
  function manterTorcida() {
    if (torcidaRaf) return;
    const q = (now) => { torcidaRaf = 0; if (phase !== 'jogo' || anim || !torcida) return; desenharTorcida(now); torcidaRaf = requestAnimationFrame(q); };
    torcidaRaf = requestAnimationFrame(q);
  }
  // a torcida acompanha a câmera de leve (dá a sensação de câmera andando)
  function moverTorcida(C) {
    const cv = $('cc-torcida');
    if (!cv) return;
    if (!C) { cv.style.transform = ''; return; }
    const dx = -(C.x - 0.5) * (C.z - 1) * 6 + (C.sx / EST.W) * 60, dy = -(C.y - 0.5) * (C.z - 1) * 6 + (C.sy / EST.H) * 60;
    cv.style.transform = 'translate(' + dx.toFixed(2) + '%,' + dy.toFixed(2) + '%)';
  }

  // ---------- festa do campeão: fogos de artifício por trás ----------
  let fogosRaf = 0;
  function fogos(cor) {
    cancelAnimationFrame(fogosRaf);
    const cv = $('cc-fogos');
    if (!cv) return;
    const ctx = cv.getContext('2d');
    ctx.clearRect(0, 0, cv.width, cv.height);
    if (POUCO_MOV) return;
    const cols = ['#ffd23f', '#ffffff', cor, '#7cf2a0', '#ff5ca8', '#5cc8ff', '#ffd23f'];
    const foguetes = [], fagulhas = [], clarões = [], t0 = performance.now();
    let ult = t0, prox = t0 + 500;
    function quadro(now) {
      if ($('campeao').hidden || phase !== 'campeao') { ctx.clearRect(0, 0, cv.width, cv.height); return; }
      const r = cv.getBoundingClientRect(), w = Math.round(r.width), h = Math.round(r.height);
      if (w && (cv.width !== w || cv.height !== h)) { cv.width = w; cv.height = h; }
      const W = cv.width, H = cv.height, dt = Math.min(0.05, (now - ult) / 1000), g = H * 0.9;
      ult = now;
      if (now >= prox && W) {
        const ty = H * (0.08 + Math.random() * 0.4);
        foguetes.push({ x: W * (0.08 + Math.random() * 0.84), y: H, vx: (Math.random() - 0.5) * W * 0.06, vy: -Math.sqrt(2 * g * (H - ty)), c: cols[Math.floor(Math.random() * cols.length)] });
        prox = now + (now - t0 < 7000 ? 260 + Math.random() * 380 : 900 + Math.random() * 1500); // a festa começa forte e depois segue de leve
      }
      // rastro: o quadro anterior vai sumindo
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = 'rgba(0,0,0,.15)'; ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'lighter';
      for (let n = foguetes.length - 1; n >= 0; n--) {
        const f = foguetes[n];
        f.vy += g * dt; f.x += f.vx * dt; f.y += f.vy * dt;
        ctx.fillStyle = '#fff6d8'; ctx.beginPath(); ctx.arc(f.x, f.y, 2.2, 0, 6.283); ctx.fill();
        if (f.vy >= 0) {
          foguetes.splice(n, 1);
          const qt = 90 + Math.floor(Math.random() * 50), v0 = H * (0.26 + Math.random() * 0.18), c2 = Math.random() < 0.4 ? '#ffffff' : f.c;
          clarões.push({ x: f.x, y: f.y, t: 0, c: f.c });
          for (let k = 0; k < qt; k++) { const a = (k / qt) * 6.283 + Math.random() * 0.2, v = v0 * (0.55 + Math.random() * 0.45); fagulhas.push({ x: f.x, y: f.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, c: k % 3 ? f.c : c2, vida: 1 + Math.random() * 0.8, t: 0 }); }
        }
      }
      for (let n = fagulhas.length - 1; n >= 0; n--) {
        const p = fagulhas[n];
        p.t += dt; p.vx *= 1 - dt * 1.6; p.vy = p.vy * (1 - dt * 1.6) + g * 0.22 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
        const a = 1 - p.t / p.vida;
        if (a <= 0) { fagulhas.splice(n, 1); continue; }
        ctx.globalAlpha = a; ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(p.x, p.y, 1.8 + a * 2, 0, 6.283); ctx.fill();
      }
      // clarão no instante da explosão
      for (let n = clarões.length - 1; n >= 0; n--) {
        const q = clarões[n]; q.t += dt;
        if (q.t > 0.35) { clarões.splice(n, 1); continue; }
        const rq = H * 0.06 + q.t * H * 0.5, gq = ctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, rq);
        gq.addColorStop(0, 'rgba(255,255,255,' + (0.5 * (1 - q.t / 0.35)).toFixed(3) + ')'); gq.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.globalAlpha = 1; ctx.fillStyle = gq; ctx.fillRect(q.x - rq, q.y - rq, rq * 2, rq * 2);
      }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      fogosRaf = requestAnimationFrame(quadro);
    }
    fogosRaf = requestAnimationFrame(quadro);
  }

  function rr(ctx, x, y, w, h, r) { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); }
  const FONT = (w, px, f) => w + ' ' + Math.round(px) + 'px ' + (f === 'd' ? 'Archivo, ' : 'Inter, ') + 'system-ui, sans-serif';
  function crestAt(ctx, t, cx, cy, size) {
    const im = crestImg(t);
    if (!im) return;
    const r = im.naturalWidth / im.naturalHeight, w = r >= 1 ? size : size * r, h = r >= 1 ? size / r : size;
    ctx.drawImage(im, cx - w / 2, cy - h / 2, w, h);
  }
  function avatarAt(ctx, p, col, x, y, R) {
    ctx.save(); ctx.beginPath(); ctx.arc(x, y, R, 0, Math.PI * 2); ctx.closePath(); ctx.fillStyle = col; ctx.fill(); ctx.clip();
    const im = imgFor(p);
    if (im) ctx.drawImage(im, x - R, y - R, R * 2, R * 2);
    else { ctx.fillStyle = isLight(col) ? '#1c1c1c' : '#fff'; ctx.font = FONT(700, R * 0.72); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(initials(p.name), x, y + 1); }
    ctx.restore();
  }
  function pitch(ctx, W, H, T, net) {
    const M = 26;
    // o gramado muda com a hora e com a chuva (molhado fica mais escuro)
    const K = clima || {}, GR = K.tempo === 'chuva' ? ['#1c763a', '#186b34'] : K.hora === 'dia' ? ['#2b9a4a', '#25903f'] : K.hora === 'tarde' ? ['#2a8a3f', '#257f39'] : ['#22803f', '#1d7339'];
    for (let s = 0; s < 12; s++) { ctx.fillStyle = GR[s % 2 ? 0 : 1]; ctx.fillRect(s * W / 12, 0, W / 12 + 1, H); }
    const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.2, W / 2, H / 2, W * 0.7);
    vg.addColorStop(0, 'rgba(255,255,255,0.06)'); vg.addColorStop(1, 'rgba(0,0,0,' + (K.hora === 'dia' ? 0.22 : K.hora === 'noite' ? 0.5 : 0.36) + ')');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
    // luz dos refletores (os quatro cantos): de noite forte, no fim de tarde fraca, de dia apagada
    const luz = K.hora === 'dia' ? 0 : K.hora === 'tarde' ? 0.08 : K.hora === 'noite' ? 0.2 : 0.13;
    if (luz) [[0, 0], [W, 0], [0, H], [W, H]].forEach(([x, y]) => { const g = ctx.createRadialGradient(x, y, 0, x, y, W * (K.hora === 'noite' ? 0.5 : 0.42)); g.addColorStop(0, 'rgba(255,250,225,' + luz + ')'); g.addColorStop(1, 'rgba(255,250,225,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); });
    ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 2.5;
    ctx.strokeRect(M, M, W - 2 * M, H - 2 * M);
    ctx.beginPath(); ctx.moveTo(W / 2, M); ctx.lineTo(W / 2, H - M); ctx.stroke();
    ctx.beginPath(); ctx.arc(W / 2, H / 2, H * 0.15, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.beginPath(); ctx.arc(W / 2, H / 2, 4, 0, Math.PI * 2); ctx.fill();
    const bw = W * 0.13, bh = H * 0.5, sw = W * 0.05, sh = H * 0.26;
    [[M, 1], [W - M, -1]].forEach(([x0, dir]) => {
      ctx.strokeRect(dir > 0 ? x0 : x0 - bw, (H - bh) / 2, bw, bh);
      ctx.strokeRect(dir > 0 ? x0 : x0 - sw, (H - sh) / 2, sw, sh);
      ctx.beginPath(); ctx.arc(x0 + dir * bw * 0.72, H / 2, 3.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(x0 + dir * bw, H / 2, H * 0.09, dir > 0 ? -Math.PI / 2 : Math.PI / 2, dir > 0 ? Math.PI / 2 : Math.PI * 1.5); ctx.stroke();
      // trave e rede
      const depth = 16 + (net && net.side === (dir > 0 ? 1 : 0) ? net.amt * 11 : 0);
      const gx = dir > 0 ? x0 - depth : x0, gy = H * 0.42, gh = H * 0.16;
      ctx.fillStyle = 'rgba(255,255,255,.14)'; ctx.fillRect(gx, gy, depth, gh);
      ctx.strokeStyle = 'rgba(255,255,255,.25)'; ctx.lineWidth = 1;
      for (let n = 1; n < 6; n++) { ctx.beginPath(); ctx.moveTo(gx, gy + (gh * n) / 6); ctx.lineTo(gx + depth, gy + (gh * n) / 6); ctx.stroke(); }
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.strokeRect(gx, gy, depth, gh);
      ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 2.5; ctx.fillStyle = 'rgba(255,255,255,.8)';
    });
    [[M, M, 0], [W - M, M, Math.PI / 2], [W - M, H - M, Math.PI], [M, H - M, Math.PI * 1.5]].forEach(([x, y, a]) => { ctx.beginPath(); ctx.arc(x, y, 12, a, a + Math.PI / 2); ctx.stroke(); });
    // escudos no gramado, bem apagados
    ctx.globalAlpha = 0.13;
    T.forEach((t, k) => crestAt(ctx, t, k === 0 ? W * 0.25 : W * 0.75, H / 2, H * 0.3));
    ctx.globalAlpha = 1;
    // de dia e no fim de tarde, a sombra da arquibancada entra no campo (no fim de tarde, bem mais)
    if (K.hora === 'dia' || K.hora === 'tarde') {
      const d = K.hora === 'dia' ? [0.1, 0.24] : [0.32, 0.55];
      ctx.fillStyle = K.hora === 'dia' ? 'rgba(0,10,20,.17)' : 'rgba(20,10,50,.22)';
      ctx.beginPath(); ctx.moveTo(-60, -60); ctx.lineTo(W + 60, -60); ctx.lineTo(W + 60, H * d[0]); ctx.lineTo(-60, H * d[1]); ctx.closePath(); ctx.fill();
    }
  }
  function draw(ctx, W, H, S) {
    const { T, COL, pl, ball } = S, C = S.cam;
    if (C) { ctx.save(); ctx.fillStyle = '#123d22'; ctx.fillRect(0, 0, W, H); ctx.translate(W / 2 + C.sx, H / 2 + C.sy); ctx.scale(C.z, C.z); ctx.translate(-C.x * W, -C.y * H); }
    pitch(ctx, W, H, T, S.net);
    const R = Math.max(14, Math.min(24, W / 42)), tt = POUCO_MOV ? 0 : performance.now() / 1000;
    if (clima && clima.pocas.length) desenharPocas(ctx, W, H, S, R, tt);
    // quem está com a bola: anel embaixo
    if (S.holder) {
      const p = pl[S.holder[0]][S.holder[1]];
      ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.ellipse(p.x * W, p.y * H + R * 0.95, R * 1.15, R * 0.42, 0, 0, Math.PI * 2); ctx.stroke();
    }
    // rastro da bola
    (S.trail || []).forEach((b, n, a) => { ctx.fillStyle = 'rgba(255,255,255,' + (0.05 + (n / a.length) * 0.25) + ')'; ctx.beginPath(); ctx.arc(b.x * W, b.y * H, 2 + (n / a.length) * 4, 0, Math.PI * 2); ctx.fill(); });
    // jogadores (com a foto da conta, se tiver), de cima para baixo para sobrepor certo
    const all = [];
    [0, 1].forEach((k) => pl[k].forEach((pp, idx) => all.push([k, idx, pp])));
    all.sort((a, b) => a[2].y - b[2].y).forEach(([k, idx, pp]) => {
      const p = T[k].players[idx], col = COL[k];
      const x = pp.x * W, y = pp.y * H;
      sombra(ctx, x, y, R);
      avatarAt(ctx, p, col, x, y, R);
      ctx.lineWidth = 3.5; ctx.strokeStyle = idx === 0 ? '#ffd60a' : col; ctx.beginPath(); ctx.arc(x, y, R, 0, Math.PI * 2); ctx.stroke();
      if (isLight(col) || idx === 0) { ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.beginPath(); ctx.arc(x, y, R + 2, 0, Math.PI * 2); ctx.stroke(); }
      const name = p.name.length > 12 ? p.name.slice(0, 11) + '…' : p.name;
      ctx.font = FONT(600, R * 0.56); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      // na sala, a bolinha na cor do chat de onde a pessoa veio
      const cc = corCanal(p.canal), dot = cc ? 10 : 0;
      const tw = ctx.measureText(name).width + 12 + dot, ty = y + R + 11;
      ctx.fillStyle = 'rgba(10,14,12,.66)'; rr(ctx, x - tw / 2, ty - 9, tw, 18, 9); ctx.fill();
      if (cc) { ctx.fillStyle = cc; ctx.beginPath(); ctx.arc(x - tw / 2 + 9, ty, 3.5, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = '#fff'; ctx.fillText(name, x + dot / 2, ty + 0.5);
      // quem sofreu a falta: balão com "!"
      if (S.foul && S.foul.k === k && S.foul.idx === idx) {
        const fx = x + R * 0.85, fy = y - R * 1.15;
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(fx, fy, 11, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#e5484d'; ctx.lineWidth = 2.5; ctx.stroke();
        ctx.fillStyle = '#e5484d'; ctx.font = FONT(800, 15, 'd'); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('!', fx, fy + 1);
      }
    });
    // bola
    const bz = ball.z || 0, bx = ball.x * W, by = ball.y * H - bz * H, br = 6.5 * (1 + bz * 5);
    ctx.fillStyle = 'rgba(0,0,0,' + (0.3 - bz * 1.5) + ')'; ctx.beginPath(); ctx.ellipse(ball.x * W + 2 + bz * 40, ball.y * H + 7, 6.5, 2.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.beginPath(); ctx.arc(bx, by, br * 0.36, 0, Math.PI * 2); ctx.fill();
    // confete
    (S.confetti || []).forEach((c) => { ctx.save(); ctx.globalAlpha = Math.min(1, c.life); ctx.translate(c.x * W, c.y * H); ctx.rotate(c.r); ctx.fillStyle = c.c; ctx.fillRect(-4, -2.5, 8, 5); ctx.restore(); });
    if (C) ctx.restore();
    if (!S.pens) { climaTela(ctx, W, H, clima, COL, tt); desenharRojoes(ctx, performance.now(), -EST.fx, -EST.fy); }
    if (S.shown) scorebug(ctx, W, H, T, S.shown, S.minute, S.pens ? 'PÊN' : null);
    if (S.banner && !S.goal) {
      const b = S.banner;
      ctx.globalAlpha = b.a;
      ctx.font = FONT(800, 22, 'd'); const tw = ctx.measureText(b.text).width;
      ctx.font = FONT(600, 13); const sw = b.sub ? ctx.measureText(b.sub).width : 0;
      const w = Math.max(tw, sw) + 48, h = b.sub ? 58 : 40, x = (W - w) / 2, y = 14 - (1 - b.a) * 10;
      ctx.fillStyle = 'rgba(10,12,16,.88)'; rr(ctx, x, y, w, h, 12); ctx.fill();
      ctx.fillStyle = '#ffd60a'; rr(ctx, x, y + h - 4, w, 4, 2); ctx.fill();
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = FONT(800, 22, 'd'); ctx.fillStyle = '#ffd60a'; ctx.fillText(b.text, W / 2, y + (b.sub ? 21 : h / 2));
      if (b.sub) { ctx.font = FONT(600, 13); ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.fillText(b.sub, W / 2, y + 42); }
      ctx.globalAlpha = 1;
    }
    // GOL!
    if (S.goal) {
      const a = Math.min(1, S.goal.t * 6, (1 - S.goal.t) * 6);
      ctx.globalAlpha = a;
      ctx.fillStyle = 'rgba(8,10,9,.55)'; ctx.fillRect(0, 0, W, H); // escurece: a cartinha de quem marcou vem por cima (golCard)
      ctx.globalAlpha = 1;
    }
    if (S.pens) { drawPens(ctx, W, H, S.pens, COL); climaTela(ctx, W, H, clima, COL, tt); }
  }
  // placar de TV no canto
  function scorebug(ctx, W, H, T, shown, minute, extra) {
    const h = 40, x = 16, y = 14;
    ctx.font = FONT(700, 15);
    const sa = sigla(T[0]), sb = sigla(T[1]);
    const wName = Math.max(ctx.measureText(sa).width, ctx.measureText(sb).width) + 8;
    const w = 12 + 26 + 8 + wName + 64 + wName + 8 + 26 + 12 + 58;
    ctx.fillStyle = 'rgba(10,12,16,.86)'; rr(ctx, x, y, w, h, 10); ctx.fill();
    let cx = x + 12;
    crestAt(ctx, T[0], cx + 13, y + h / 2, 24); cx += 34;
    ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(sa, cx, y + h / 2 + 1); cx += wName;
    ctx.fillStyle = '#fff'; rr(ctx, cx, y + 6, 64, h - 12, 7); ctx.fill();
    ctx.fillStyle = '#0f1217'; ctx.textAlign = 'center'; ctx.font = FONT(800, 18, 'd'); ctx.fillText(shown[0] + ' - ' + shown[1], cx + 32, y + h / 2 + 1); cx += 64 + 8;
    ctx.font = FONT(700, 15); ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.fillText(sb, cx, y + h / 2 + 1); cx += wName;
    crestAt(ctx, T[1], cx + 13, y + h / 2, 24); cx += 38;
    ctx.fillStyle = 'rgba(255,255,255,.16)'; ctx.fillRect(cx - 4, y + 9, 1, h - 18);
    ctx.fillStyle = '#ffd60a'; ctx.font = FONT(700, 15); ctx.textAlign = 'center'; ctx.fillText(extra || (minute || 0) + "'", cx + 24, y + h / 2 + 1);
  }
  // disputa de pênaltis em tela dividida: batedor de um lado, goleiro do outro, placar com as bolinhas em cima
  // ---------- pênalti com a câmera atrás do batedor (estilo videogame) ----------
  // o mundo em metros: X para o lado, Y para cima, Z a distância da linha do gol (a marca do pênalti fica em Z = 11)
  const KITS_GOL = ['#ffd60a', '#2fd15f', '#ff7a1a', '#c86bff'];
  const NUMEROS = [1, 3, 4, 10, 9];
  const PEN_CHUTE = 0.34; // quando o pé pega na bola (a bola chega no gol em PEN_CALL)
  // para onde vai a bola e para onde pula o goleiro: o mesmo sorteio em todas as telas da sala
  // o pulo do goleiro: as mãos chegam em (hx, hy); devolve onde fica o quadril e o quanto o corpo deita
  function mergulho(salta, hx, hy) {
    if (!salta) return { salta: 0, a: 0, gkX: hx * 0.7, gkY: Math.max(-0.35, Math.min(0.5, hy - 2.25)) };
    const a = hy < 0.9 ? 1.42 : hy < 1.6 ? 1.12 : 0.8;
    return { salta, a, gkX: hx - salta * Math.sin(a) * 1.3, gkY: hy - Math.cos(a) * 1.3 - 0.95 };
  }
  function penSorteio(m, cur, kick) {
    const r = seeded(((m.seed || 7) * 131 + cur * 7919 + 17) | 0);
    const a = r(), b = r(), c = r(), d = r();
    const canto = a < 0.42 ? -1 : a < 0.84 ? 1 : 0, alto = b < 0.35;
    if (kick.goal) {
      const bx = canto === 0 ? (c - 0.5) * 0.8 : canto * (2.3 + c * 1.0), by = alto ? 1.5 + d * 0.55 : 0.22 + d * 0.3;
      // o goleiro pula no canto errado, ou no certo mas não alcança
      const errou = canto === 0 || c < 0.65, salta = canto === 0 ? (d < 0.5 ? -1 : 1) : errou ? -canto : canto;
      return Object.assign({ bx, by, alto }, mergulho(salta, salta * (errou ? 2.9 : Math.abs(bx) - 0.7), errou ? (alto ? 1.3 : 0.6) : by));
    }
    if (kick.saved) {
      const bx = canto === 0 ? (c - 0.5) * 0.6 : canto * (1.6 + c * 1.3), by = alto ? 1.3 + d * 0.6 : 0.3 + d * 0.4;
      const salta = canto === 0 ? 0 : canto;
      return Object.assign({ bx, by, alto }, mergulho(salta, bx, by));
    }
    // pra fora: do lado da trave ou por cima do travessão
    const cima = canto === 0 || b < 0.4, salta = d < 0.5 ? -1 : 1;
    return Object.assign({ bx: cima ? (c - 0.5) * 3 : canto * (4.1 + c * 0.9), by: cima ? 2.85 + d * 0.6 : 0.5 + d * 1.2, alto: cima, fora: true }, mergulho(salta, salta * 2.7, 1.1));
  }
  // o corpo dos jogadores do pênalti (medidas em metros): cada um tem pele, cabelo e chuteira fixos pelo nome
  const CABELOS = ['#1b120b', '#2e1d12', '#4a2f19', '#0d0d0f', '#7a4f26', '#b88a4a'];
  const CHUTEIRAS = ['#15171b', '#f4f4f4', '#ff3d6e', '#2ad0ff', '#ffd60a', '#ff7a1a'];
  const semNome = (s) => { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h); };
  // joelho ou cotovelo: dois ossos de comprimento L entre a e c; lado diz para onde dobra
  const junta = (a, c, L, lado) => {
    const dx = c[0] - a[0], dy = c[1] - a[1], D = Math.hypot(dx, dy) || 0.001, d = Math.min(D, 2 * L * 0.999);
    const h = Math.sqrt(Math.max(0, L * L - (d * d) / 4));
    return [a[0] + dx / 2 - (dy / D) * h * lado, a[1] + dy / 2 + (dx / D) * h * lado];
  };
  const traco = (ctx, a, b, w, cor) => { ctx.strokeStyle = cor; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); };
  const entre = (a, b, q) => [a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q];
  // membro com músculo: passa pelos pontos afinando ou engrossando (coxa, joelho, panturrilha, tornozelo)
  // pontas: 1 arredonda o começo, 2 arredonda o fim (0 = faixa reta, como punho de manga ou listra de meião)
  function forma(ctx, pts, ws, cor, pontas = 3) {
    ctx.fillStyle = cor;
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], d = Math.hypot(x1 - x0, y1 - y0) || 1e-4, nx = -(y1 - y0) / d, ny = (x1 - x0) / d, r0 = ws[i] / 2, r1 = ws[i + 1] / 2;
      ctx.beginPath(); ctx.moveTo(x0 + nx * r0, y0 + ny * r0); ctx.lineTo(x1 + nx * r1, y1 + ny * r1); ctx.lineTo(x1 - nx * r1, y1 - ny * r1); ctx.lineTo(x0 - nx * r0, y0 - ny * r0); ctx.closePath(); ctx.fill();
    }
    pts.forEach(([x, y], i) => {
      if ((i === 0 && !(pontas & 1)) || (i === pts.length - 1 && !(pontas & 2))) return;
      ctx.beginPath(); ctx.arc(x, y, ws[i] / 2, 0, 6.283); ctx.fill();
    });
  }
  // perna: coxa, joelho, panturrilha e o meião (com a faixa no alto)
  function pernaForma(ctx, q, j, p, pele, meia, friso) {
    forma(ctx, [q, entre(q, j, 0.55), j, entre(j, p, 0.3), entre(j, p, 0.85), p], [0.175, 0.15, 0.115, 0.135, 0.085, 0.08], pele);
    const m0 = entre(j, p, 0.2);
    forma(ctx, [m0, entre(j, p, 0.3), entre(j, p, 0.85), p], [0.132, 0.145, 0.094, 0.09], meia, 2);
    forma(ctx, [entre(j, p, 0.23), entre(j, p, 0.28)], [0.137, 0.141], friso, 0);
    forma(ctx, [entre(j, p, 0.35), entre(j, p, 0.7)], [0.04, 0.03], 'rgba(255,255,255,.12)');
  }
  // luva de goleiro: punho escuro com a tira do uniforme, palma, quatro dedos e o polegar
  function luva(ctx, h, u, lado, kit) {
    const v = [-u[1], u[0]], P = (a, b) => [h[0] + u[0] * a + v[0] * b, h[1] + u[1] * a + v[1] * b], B = '#f4f6f8';
    forma(ctx, [P(-0.14, 0), P(-0.06, 0)], [0.1, 0.112], '#1c2026');
    forma(ctx, [P(-0.115, 0), P(-0.085, 0)], [0.106, 0.11], kit);
    [-0.045, -0.015, 0.015, 0.045].forEach((b, i) => forma(ctx, [P(0.02, b), P(0.105 + (i === 1 || i === 2 ? 0.015 : 0), b * 1.18)], [0.036, 0.03], B));
    forma(ctx, [P(-0.04, lado * 0.05), P(0.025, lado * 0.088)], [0.04, 0.032], B);
    forma(ctx, [P(-0.06, 0), P(0.035, 0)], [0.118, 0.122], B);
    forma(ctx, [P(-0.035, 0), P(0.02, 0)], [0.06, 0.062], 'rgba(0,0,0,.08)');
    ctx.strokeStyle = 'rgba(0,0,0,.22)'; ctx.lineWidth = 0.008;
    [-0.03, 0, 0.03].forEach((b) => { const a = P(0.04, b), z = P(0.1, b * 1.18); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(z[0], z[1]); ctx.stroke(); });
  }
  // desenha numa tela de rascunho e cola com contorno escuro e a luz do estádio (clara em cima, sombra nos pés)
  let penOff = null;
  function comContorno(ctx, x0, y0, w, h, desenha) {
    const M = ctx.getTransform ? ctx.getTransform() : null;
    const W = Math.ceil(w) + 8, H = Math.ceil(h) + 8;
    if (!M || !M.isIdentity || W < 10 || H < 10 || W > 2400 || H > 2400) { desenha(ctx); return; }
    x0 = Math.floor(x0) - 4; y0 = Math.floor(y0) - 4;
    if (!penOff) penOff = { a: document.createElement('canvas'), b: document.createElement('canvas') };
    const { a, b } = penOff;
    if (a.width < W || a.height < H) { a.width = b.width = Math.max(a.width, W); a.height = b.height = Math.max(a.height, H); }
    const ca = a.getContext('2d'), cb = b.getContext('2d');
    ca.setTransform(1, 0, 0, 1, 0, 0); ca.globalCompositeOperation = 'source-over'; ca.globalAlpha = 1; ca.clearRect(0, 0, W, H);
    ca.translate(-x0, -y0); desenha(ca); ca.setTransform(1, 0, 0, 1, 0, 0);
    ca.globalCompositeOperation = 'source-atop';
    const lg = ca.createLinearGradient(0, 0, 0, H); lg.addColorStop(0, 'rgba(255,255,255,.1)'); lg.addColorStop(0.45, 'rgba(255,255,255,0)'); lg.addColorStop(1, 'rgba(0,0,0,.24)');
    ca.fillStyle = lg; ca.fillRect(0, 0, W, H);
    ca.globalCompositeOperation = 'source-over';
    cb.setTransform(1, 0, 0, 1, 0, 0); cb.globalCompositeOperation = 'source-over'; cb.clearRect(0, 0, W, H); cb.drawImage(a, 0, 0, W, H, 0, 0, W, H);
    cb.globalCompositeOperation = 'source-in'; cb.fillStyle = 'rgba(8,10,14,.9)'; cb.fillRect(0, 0, W, H); cb.globalCompositeOperation = 'source-over';
    const o = Math.max(1, Math.min(2.6, w / 110)), d = o * 0.7;
    [[o, 0], [-o, 0], [0, o], [0, -o], [d, d], [-d, d], [d, -d], [-d, -d]].forEach(([dx, dy]) => ctx.drawImage(b, 0, 0, W, H, x0 + dx, y0 + dy, W, H));
    ctx.drawImage(a, 0, 0, W, H, x0, y0, W, H);
  }
  let penTorcidaCache = null;
  function penCena(ctx, W, H, P, COL, kick) {
    const { m, cur } = P, t = clamp(P.t, 0, 1), T = [m.a, m.b], ka = kick.k, kb = 1 - ka;
    const S = penSorteio(m, cur, kick), K = clima || {};
    // câmera: chega perto durante a corrida e depois acompanha um pouco a bola
    const aprox = easeIO(clamp(t / PEN_CHUTE, 0, 1)), segue = easeOut(clamp((t - PEN_CHUTE) / 0.3, 0, 1));
    const cam = { z: 23.6 - aprox * 1.3, x: S.bx * 0.12 * segue, h: 3.6 - 0.15 * aprox }, f = 1634, hz = 25;
    let sx = 0, sy = 0;
    if (kick.goal && t > PEN_CALL && t < PEN_CALL + 0.12 && !POUCO_MOV) { const a = (1 - (t - PEN_CALL) / 0.12) * 7; sx = (Math.random() - 0.5) * a; sy = (Math.random() - 0.5) * a; }
    const pj = (X, Y, Z) => { const d = Math.max(0.5, cam.z - Z); return { x: W / 2 + sx + (f * (X - cam.x)) / d, y: hz + sy + (f * (cam.h - Y)) / d, s: f / d }; };
    const kit = KITS_GOL.find((c) => dist(c, COL[0]) > 160 && dist(c, COL[1]) > 160) || '#ffd60a';
    const gol = kick.goal && t >= PEN_CALL, depois = t - PEN_CALL;

    // arquibancada atrás do gol (a torcida de quem bate pula no gol)
    const yArq = pj(0, 0, -8).y;
    ctx.fillStyle = K.hora === 'dia' ? '#26323b' : K.hora === 'tarde' ? '#1d1820' : '#0b0f12'; ctx.fillRect(0, 0, W, yArq + 2);
    const chave = m.id + ':' + COL.join();
    if (!penTorcidaCache || penTorcidaCache.chave !== chave) {
      const rnd = seeded((m.seed || 3) + 99), dots = [];
      for (let r = 0; r < 26; r++) for (let c = -2; c < W / 12 + 3; c++) {
        const lado = rnd() < 0.5 ? 0 : 1, q = rnd();
        dots.push({ x: c * 12 + (r % 2) * 6, y: 6 + r * 10, lado, cor: q < 0.55 ? COL[lado] : q < 0.75 ? tom(COL[lado], 0.3) : q < 0.9 ? '#e6dfd2' : '#2b3036', f: rnd() * 6.28, pele: PELES[Math.floor(rnd() * PELES.length)] });
      }
      penTorcidaCache = { chave, dots };
    }
    const tt = POUCO_MOV ? 0 : performance.now() / 1000, px = -cam.x * 14;
    penTorcidaCache.dots.forEach((d) => {
      if (d.y > yArq - 4) return;
      const pula = gol && d.lado === ka && depois < 0.45 ? Math.abs(Math.sin(tt * 10 + d.f)) * 5 : Math.sin(tt * 1.5 + d.f) * 0.6;
      const x = d.x + px, y = d.y - pula;
      ctx.fillStyle = d.cor; ctx.fillRect(x - 3.5, y + 1, 7, 5);
      ctx.fillStyle = d.pele; ctx.beginPath(); ctx.arc(x, y - 1, 2.8, 0, 6.283); ctx.fill();
    });
    if (!POUCO_MOV) for (let k = 0; k < (gol ? 8 : 2); k++) { if (Math.random() < 0.5) continue; const x = Math.random() * W, y = Math.random() * (yArq - 10); ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.beginPath(); ctx.arc(x, y, 2.2, 0, 6.283); ctx.fill(); }
    // placas de LED atrás do gol
    const pl0 = pj(-40, 0.9, -5), pl1 = pj(40, 0, -5);
    ctx.fillStyle = '#05070a'; ctx.fillRect(0, pl0.y, W, pl1.y - pl0.y);
    ctx.save(); ctx.beginPath(); ctx.rect(0, pl0.y, W, pl1.y - pl0.y); ctx.clip();
    ctx.font = FONT(900, (pl1.y - pl0.y) * 0.62, 'd'); ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    const txt = gol ? 'GOOOL  ⚽  ' : 'COPA DO CHAT  ⚽  ', passoL = ctx.measureText(txt).width + 20, off = (tt * 60) % passoL;
    for (let x = -passoL + off + px; x < W; x += passoL) { ctx.fillStyle = gol ? (Math.floor(tt * 6) % 2 ? '#fff' : tom(COL[ka], 0.2)) : tom(COL[Math.floor(x / passoL + 9) % 2], 0.25); ctx.fillText(txt, x, (pl0.y + pl1.y) / 2 + 1); }
    ctx.restore();
    // gramado: faixas de corte (Z constante é uma linha reta na tela)
    const GR = K.tempo === 'chuva' ? ['#1c763a', '#186b34'] : K.hora === 'dia' ? ['#2b9a4a', '#25903f'] : ['#22803f', '#1d7339'];
    for (let z = -8, k = 0; z < cam.z - 0.5; z += 2, k++) {
      const y0 = pj(0, 0, z).y, y1 = Math.min(H, pj(0, 0, Math.min(z + 2, cam.z - 0.5)).y);
      ctx.fillStyle = GR[k % 2]; ctx.fillRect(0, y0, W, y1 - y0 + 1);
    }
    const vg = ctx.createLinearGradient(0, yArq, 0, H); vg.addColorStop(0, 'rgba(0,0,0,.25)'); vg.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = vg; ctx.fillRect(0, yArq, W, H - yArq);
    // linhas: linha do gol, pequena área, grande área e a marca do pênalti
    ctx.strokeStyle = 'rgba(255,255,255,.82)'; ctx.lineCap = 'round';
    const linha = (pts) => { ctx.beginPath(); pts.forEach(([X, Z], i) => { const p = pj(X, 0, Z); if (i) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y); }); ctx.stroke(); };
    ctx.lineWidth = 2.5; linha([[-40, 0], [40, 0]]);
    ctx.lineWidth = 3; linha([[-9.16, 0], [-9.16, 5.5], [9.16, 5.5], [9.16, 0]]);
    ctx.lineWidth = 3.5; linha([[-20.16, 0], [-20.16, 16.5], [20.16, 16.5], [20.16, 0]]);
    const ms = pj(0, 0, 11); ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.beginPath(); ctx.ellipse(ms.x, ms.y, 0.16 * ms.s, 0.06 * ms.s, 0, 0, 6.283); ctx.fill();

    // a bola: parada na marca, voando para o gol e depois (rede, rebote ou para fora)
    const bolaEm = (tq) => {
      if (tq < PEN_CHUTE) return { X: 0, Y: 0.11, Z: 11 };
      if (tq < PEN_CALL) { const q = (tq - PEN_CHUTE) / (PEN_CALL - PEN_CHUTE); return { X: S.bx * q, Y: 0.11 + (S.by - 0.11) * q + Math.sin(q * Math.PI) * (S.alto ? 0.55 : 0.2), Z: 11 * (1 - q) }; }
      const q = clamp((tq - PEN_CALL) / 0.3, 0, 1);
      if (kick.goal) { const e = easeOut(clamp((tq - PEN_CALL) / 0.1, 0, 1)); return { X: S.bx, Y: Math.max(0.11, S.by * (1 - q * 1.2)), Z: -1.55 * e }; }
      if (kick.saved) { const dir = S.salta || (S.bx >= 0 ? 1 : -1); return { X: S.bx + dir * 4 * q, Y: Math.max(0.11, S.by + Math.sin(q * Math.PI) * 1.1 - q * S.by), Z: 0.3 + 3 * q }; }
      return { X: S.bx * (1 + q * 0.6), Y: S.by + q * 1.4, Z: -10 * q };
    };
    const B = bolaEm(t);
    // a rede estufa onde a bola bate
    const estufa = gol ? Math.sin(clamp(depois / 0.32, 0, 1) * Math.PI) : 0;
    const redeZ = (X, Y) => -2 + (Y / 2.44) * 1 - estufa * 0.9 * Math.exp(-((X - S.bx) ** 2 + (Y - S.by) ** 2) / 0.9);
    ctx.strokeStyle = 'rgba(255,255,255,.34)'; ctx.lineWidth = 1;
    for (let i = 0; i <= 18; i++) { const X = -3.66 + (7.32 * i) / 18; ctx.beginPath(); for (let j = 0; j <= 10; j++) { const Y = (2.44 * j) / 10, p = pj(X, Y, redeZ(X, Y)); if (j) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y); } ctx.stroke(); }
    for (let j = 0; j <= 10; j++) { const Y = (2.44 * j) / 10; ctx.beginPath(); for (let i = 0; i <= 18; i++) { const X = -3.66 + (7.32 * i) / 18, p = pj(X, Y, redeZ(X, Y)); if (i) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y); } ctx.stroke(); }
    [-3.66, 3.66].forEach((X) => { for (let j = 0; j <= 6; j++) { const Y = (2.44 * j) / 6, a = pj(X, Y, 0), b = pj(X, Y, redeZ(X, Y)); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); } });
    for (let i = 0; i <= 18; i += 2) { const X = -3.66 + (7.32 * i) / 18, a = pj(X, 2.44, 0), b = pj(X, 2.44, redeZ(X, 2.44)); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
    // sombra da bola no chão
    const sb = pj(B.X, 0, B.Z); ctx.fillStyle = 'rgba(0,0,0,' + Math.max(0.05, 0.35 - B.Y * 0.1).toFixed(2) + ')'; ctx.beginPath(); ctx.ellipse(sb.x, sb.y, 0.15 * sb.s, 0.05 * sb.s, 0, 0, 6.283); ctx.fill();
    const bola = () => {
      // rastro no voo
      if (t > PEN_CHUTE && t < PEN_CALL + 0.1) for (let k = 6; k >= 1; k--) { const q = bolaEm(Math.max(PEN_CHUTE, t - k * 0.012)), p = pj(q.X, q.Y, q.Z); ctx.fillStyle = 'rgba(255,255,255,' + (0.06 + (6 - k) * 0.04).toFixed(2) + ')'; ctx.beginPath(); ctx.arc(p.x, p.y, 0.11 * p.s * (1 - k * 0.08), 0, 6.283); ctx.fill(); }
      const p = pj(B.X, B.Y, B.Z), r = Math.max(2.5, 0.11 * p.s);
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 6.283); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,.5)'; ctx.lineWidth = Math.max(1, r * 0.12); ctx.stroke();
      ctx.fillStyle = 'rgba(0,0,0,.65)'; const gira = t * 40; for (let k = 0; k < 3; k++) { const a = gira + k * 2.09; ctx.beginPath(); ctx.arc(p.x + Math.cos(a) * r * 0.5, p.y + Math.sin(a) * r * 0.5, r * 0.22, 0, 6.283); ctx.fill(); }
    };
    if (B.Z < 0.3) bola();
    // traves e travessão
    const tr = (X0, Y0, X1, Y1) => { const a = pj(X0, Y0, 0), b = pj(X1, Y1, 0); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); };
    ctx.strokeStyle = '#f6f7f8'; ctx.lineWidth = Math.max(3, 0.12 * pj(0, 0, 0).s); ctx.lineCap = 'round';
    tr(-3.66, 0, -3.66, 2.44); tr(3.66, 0, 3.66, 2.44); tr(-3.66, 2.44, 3.66, 2.44);

    // o goleiro: balança na linha, pula no chute e cai
    const dv = clamp((t - (PEN_CHUTE + 0.02)) / (PEN_CALL - PEN_CHUTE - 0.02), 0, 1), dq = easeOut(dv), cai = clamp((t - PEN_CALL - 0.05) / 0.2, 0, 1);
    // depois do pulo, quem pulou de lado cai deitado na grama; quem ficou no meio volta a ficar de pé
    const gx = dv > 0 ? S.gkX * dq : Math.sin(t * 22) * 0.22;
    const gy = dv > 0 ? (S.salta ? S.gkY * dq + (-0.68 - S.gkY) * cai : S.gkY * dq * (1 - cai)) : Math.abs(Math.sin(t * 22)) * 0.04;
    const ang = S.salta * (S.a * dq + (1.5 - S.a) * cai);
    const hip = pj(gx, 0.95 + gy, 0.4), s = hip.s;
    const so = pj(gx, 0, 0.4); ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath(); ctx.ellipse(so.x, so.y, 0.5 * s, 0.1 * s, 0, 0, 6.283); ctx.fill();
    // de frente para a câmera: agachado com as luvas prontas; no pulo, braços esticados por cima da cabeça
    const abre = dv > 0 ? dq : 0, pronto = 1 - abre, hg = semNome(kick.gk.name);
    const peleG = PELES[hg % PELES.length], chutG = CHUTEIRAS[(hg >> 4) % CHUTEIRAS.length], kitE = tom(kit, -0.3), kitP = tom(kit, -0.42), tintaG = isLight(kit) ? '#15181d' : '#ffffff';
    const RG = 1.8 * s;
    comContorno(ctx, hip.x - RG, hip.y - RG, 2 * RG, 2 * RG, (ctx) => {
      ctx.save(); ctx.translate(hip.x, hip.y); ctx.rotate(ang); ctx.scale(s, s); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      // pernas com coxa, joelho e panturrilha; meião com faixa e chuteira vista de frente
      [-1, 1].forEach((lado) => {
        const q = [lado * 0.1, 0.05], p = [lado * (0.17 + 0.13 * pronto + abre * 0.1), 0.9 - 0.13 * pronto], j = junta(q, p, 0.45, -lado);
        pernaForma(ctx, q, j, p, peleG, kitE, '#1c2026');
        const bx = p[0] + lado * 0.03, by = p[1] + 0.025;
        ctx.fillStyle = chutG; ctx.beginPath(); ctx.ellipse(bx, by, 0.1, 0.056, 0, 0, 6.283); ctx.fill();
        ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.beginPath(); ctx.ellipse(bx, by + 0.012, 0.098, 0.044, 0, 0, Math.PI); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.beginPath(); ctx.ellipse(bx - lado * 0.025, by - 0.022, 0.035, 0.014, 0, 0, 6.283); ctx.fill();
      });
      // calção acolchoado com listra da cor da camisa
      const calG = () => { ctx.beginPath(); ctx.moveTo(-0.24, -0.04); ctx.lineTo(0.24, -0.04); ctx.lineTo(0.275, 0.24); ctx.quadraticCurveTo(0.15, 0.27, 0.03, 0.25); ctx.lineTo(0, 0.17); ctx.lineTo(-0.03, 0.25); ctx.quadraticCurveTo(-0.15, 0.27, -0.275, 0.24); ctx.closePath(); };
      calG(); ctx.fillStyle = '#1c2026'; ctx.fill();
      ctx.save(); calG(); ctx.clip(); ctx.fillStyle = 'rgba(255,255,255,.06)'; ctx.fillRect(-0.24, -0.04, 0.48, 0.05); ctx.restore();
      ctx.lineCap = 'butt'; traco(ctx, [-0.245, -0.02], [-0.268, 0.235], 0.03, kit); traco(ctx, [0.245, -0.02], [0.268, 0.235], 0.03, kit); ctx.lineCap = 'round';
      // pescoço e camisa: ombros e laterais em outro tom, listras finas na diagonal, gola em V e o número 1
      ctx.fillStyle = peleG; rr(ctx, -0.06, -0.78, 0.12, 0.14, 0.03); ctx.fill();
      const tronco = () => { ctx.beginPath(); ctx.moveTo(-0.215, 0.04); ctx.lineTo(0.215, 0.04); ctx.quadraticCurveTo(0.245, -0.3, 0.29, -0.55); ctx.quadraticCurveTo(0.28, -0.66, 0.1, -0.68); ctx.quadraticCurveTo(0, -0.63, -0.1, -0.68); ctx.quadraticCurveTo(-0.28, -0.66, -0.29, -0.55); ctx.quadraticCurveTo(-0.245, -0.3, -0.215, 0.04); ctx.closePath(); };
      const gk = ctx.createLinearGradient(-0.3, 0, 0.3, 0); gk.addColorStop(0, tom(kit, 0.12)); gk.addColorStop(0.45, kit); gk.addColorStop(1, tom(kit, -0.32));
      tronco(); ctx.fillStyle = gk; ctx.fill();
      ctx.save(); tronco(); ctx.clip(); ctx.lineCap = 'butt';
      for (let k = -5; k <= 5; k++) traco(ctx, [k * 0.11 - 0.35, 0.1], [k * 0.11 + 0.35, -0.75], 0.03, 'rgba(0,0,0,.07)');
      ctx.fillStyle = kitP; ctx.beginPath(); ctx.moveTo(-0.4, -0.75); ctx.lineTo(0.4, -0.75); ctx.lineTo(0.4, -0.47); ctx.quadraticCurveTo(0.2, -0.44, 0.12, -0.6); ctx.lineTo(-0.12, -0.6); ctx.quadraticCurveTo(-0.2, -0.44, -0.4, -0.47); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,.16)'; ctx.fillRect(0.16, -0.5, 0.2, 0.6); ctx.fillRect(-0.36, -0.5, 0.2, 0.6);
      ctx.fillStyle = 'rgba(0,0,0,.14)'; ctx.fillRect(-0.3, -0.02, 0.6, 0.06);
      ctx.restore(); ctx.lineCap = 'round';
      ctx.strokeStyle = tom(kit, -0.55); ctx.lineWidth = 0.04; ctx.beginPath(); ctx.moveTo(-0.1, -0.67); ctx.lineTo(0, -0.55); ctx.lineTo(0.1, -0.67); ctx.stroke();
      ctx.save(); ctx.scale(1 / s, 1 / s); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'; ctx.font = FONT(900, 0.25 * s, 'd');
      ctx.strokeStyle = isLight(kit) ? 'rgba(255,255,255,.55)' : 'rgba(0,0,0,.4)'; ctx.lineWidth = 0.025 * s; ctx.strokeText('1', 0.1 * s, -0.33 * s);
      ctx.fillStyle = tintaG; ctx.fillText('1', 0.1 * s, -0.33 * s); ctx.restore();
      // braços de manga comprida
      const luvas = [];
      [-1, 1].forEach((lado) => {
        const sh = [lado * 0.25, -0.56], h = [lado * (0.5 - 0.32 * abre), -0.1 - 1.2 * abre], cot = junta(sh, h, 0.36, h[1] < sh[1] ? lado : -lado);
        const pulso = entre(cot, h, 0.72);
        forma(ctx, [sh, entre(sh, cot, 0.45), cot, pulso], [0.155, 0.135, 0.115, 0.1], kit);
        forma(ctx, [entre(sh, cot, 0.1), entre(sh, cot, 0.6)], [0.05, 0.04], 'rgba(255,255,255,.12)');
        // os dedos apontam para cima na espera e para a bola no pulo
        const dx = h[0] - cot[0], dy = h[1] - cot[1], dd = Math.hypot(dx, dy) || 1;
        const ux = lado * 0.35 * pronto + (dx / dd) * abre, uy = -1 * pronto + (dy / dd) * abre, uu = Math.hypot(ux, uy) || 1;
        luvas.push([h, [ux / uu, uy / uu], lado]);
      });
      // a cabeça é a foto de quem defende
      ctx.save(); ctx.scale(1 / s, 1 / s);
      const rc = 0.17 * s; avatarAt(ctx, kick.gk, kit, 0, -0.86 * s, rc);
      ctx.strokeStyle = kit; ctx.lineWidth = Math.max(2, rc * 0.18); ctx.beginPath(); ctx.arc(0, -0.86 * s, rc, 0, 6.283); ctx.stroke();
      ctx.restore();
      luvas.forEach(([h, u, lado]) => luva(ctx, h, u, -lado, kit));
      ctx.restore();
    });
    if (B.Z >= 0.3) bola();

    // o batedor, de costas: corre, chuta e depois comemora (ou põe a mão na cabeça)
    const corre = clamp((t - 0.08) / (PEN_CHUTE - 0.08), 0, 1), ce = easeIO(corre);
    let kx = -2.1 + 1.4 * ce, kz = 14.4 - 2.9 * ce;
    if (t > PEN_CHUTE) { const q = clamp((t - PEN_CHUTE) / 0.2, 0, 1); kz -= 0.35 * easeOut(q); kx += 0.1 * q; }
    const pe = pj(kx, 0, kz), k2 = pe.s, cor = COL[ka], calcao = isLight(cor) ? '#1c2026' : '#f4f4f4';
    const passo = corre < 1 ? Math.sin(corre * Math.PI * 5) : 0, pulo = gol && depois > 0.05 ? Math.abs(Math.sin(depois * 14)) * 0.28 : passo ? Math.abs(passo) * 0.05 : 0;
    const chute = clamp((t - (PEN_CHUTE - 0.06)) / 0.12, 0, 1), recolhe = clamp((t - PEN_CHUTE - 0.06) / 0.14, 0, 1);
    const hk = semNome(kick.who.name), pele = PELES[hk % PELES.length], cabelo = CABELOS[(hk >> 3) % CABELOS.length], estilo = (hk >> 6) % 4;
    const chuteira = CHUTEIRAS[(hk >> 9) % CHUTEIRAS.length], meia = tom(cor, -0.12), friso = isLight(cor) ? tom(cor, -0.55) : '#f2f2f2';
    const risca = isLight(chuteira) ? '#15171b' : '#f4f4f4';
    // perna do chute (a direita): puxa para trás (a sola aparece), vai para a frente, para dentro da tela, e volta
    let levR = corre < 1 && !chute ? Math.max(0, passo) * 0.3 : 0, frente = 0;
    if (chute > 0) { const pm = chute < 0.4 ? -(chute / 0.4) * 0.9 : -0.9 + 1.9 * easeOut((chute - 0.4) / 0.6); if (pm < 0) levR = -pm * 0.55; else frente = Math.min(1, pm) * (1 - recolhe); }
    const levL = corre < 1 ? Math.max(0, -passo) * 0.3 : 0;
    const fim = t > PEN_CALL + 0.05, baseY = pe.y - pulo * k2;
    ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(pe.x, pe.y, 0.45 * k2, 0.09 * k2, 0, 0, 6.283); ctx.fill();
    comContorno(ctx, pe.x - 0.85 * k2, baseY - 2.45 * k2, 1.7 * k2, 2.65 * k2, (ctx) => {
      ctx.save(); ctx.translate(pe.x, baseY); ctx.scale(k2, k2); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      const pernaDe = (lado, lev, fr) => {
        const q = [lado * 0.1, -0.93], j = [lado * 0.11, -0.47 - fr * 0.16 + lev * 0.06];
        const p = fr > 0 ? [lado * 0.07, j[1] + 0.44 - fr * 0.6] : [lado * 0.13, -lev];
        pernaForma(ctx, q, j, p, pele, meia, friso);
        if (lev > 0.1 && !fr) {
          // pé para trás: a sola com as travas virada para a câmera
          const alt = 0.05 + Math.min(1, lev * 2.5) * 0.065, cy = p[1] + 0.03;
          ctx.fillStyle = chuteira; ctx.beginPath(); ctx.ellipse(p[0], cy, 0.07, alt + 0.01, 0, 0, 6.283); ctx.fill();
          ctx.fillStyle = '#121418'; ctx.beginPath(); ctx.ellipse(p[0], cy, 0.058, alt, 0, 0, 6.283); ctx.fill();
          ctx.fillStyle = '#b8bec6';
          [[-0.025, -0.7], [0.025, -0.7], [-0.03, -0.2], [0.03, -0.2], [-0.022, 0.6], [0.022, 0.6]].forEach(([a, b]) => { ctx.beginPath(); ctx.arc(p[0] + a, cy + b * alt, 0.011, 0, 6.283); ctx.fill(); });
        } else {
          // chuteira vista de trás: calcanhar, a risca do lado e a sola
          ctx.fillStyle = chuteira; rr(ctx, p[0] - 0.07, p[1] - 0.055, 0.14, 0.09, 0.04); ctx.fill();
          ctx.fillStyle = risca; ctx.fillRect(p[0] - 0.07, p[1] - 0.025, 0.14, 0.018);
          ctx.fillStyle = 'rgba(0,0,0,.45)'; rr(ctx, p[0] - 0.07, p[1] + 0.014, 0.14, 0.022, 0.011); ctx.fill();
          ctx.fillStyle = tom(chuteira, -0.3); rr(ctx, p[0] - 0.02, p[1] - 0.07, 0.04, 0.04, 0.012); ctx.fill();
        }
      };
      if (frente > 0) pernaDe(1, 0, frente);
      pernaDe(-1, levL, 0);
      if (!(frente > 0)) pernaDe(1, levR, 0);
      // calção: dobras, a sombra entre as pernas e a listra da cor do time
      const calB = () => { ctx.beginPath(); ctx.moveTo(-0.235, -1.02); ctx.lineTo(0.235, -1.02); ctx.lineTo(0.278, -0.73); ctx.quadraticCurveTo(0.14, -0.69, 0.025, -0.75); ctx.lineTo(0, -0.81); ctx.lineTo(-0.025, -0.75); ctx.quadraticCurveTo(-0.14, -0.69, -0.278, -0.73); ctx.closePath(); };
      const gc = ctx.createLinearGradient(-0.28, 0, 0.28, 0); gc.addColorStop(0, tom(calcao, -0.12)); gc.addColorStop(0.45, calcao); gc.addColorStop(1, tom(calcao, -0.22));
      calB(); ctx.fillStyle = gc; ctx.fill();
      ctx.save(); calB(); ctx.clip();
      traco(ctx, [0, -0.98], [0, -0.8], 0.03, 'rgba(0,0,0,.12)');
      traco(ctx, [-0.14, -0.9], [-0.1, -0.76], 0.015, 'rgba(0,0,0,.08)'); traco(ctx, [0.16, -0.92], [0.12, -0.76], 0.015, 'rgba(0,0,0,.08)');
      ctx.restore();
      ctx.lineCap = 'butt'; traco(ctx, [-0.242, -1.0], [-0.27, -0.74], 0.032, cor); traco(ctx, [0.242, -1.0], [0.27, -0.74], 0.032, cor); ctx.lineCap = 'round';
      // pescoço e camisa: ombros largos, omoplatas, costuras, barra e a gola
      ctx.fillStyle = pele; rr(ctx, -0.056, -1.69, 0.112, 0.17, 0.03); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,.16)'; rr(ctx, -0.056, -1.66, 0.112, 0.05, 0.02); ctx.fill();
      const costas = () => { ctx.beginPath(); ctx.moveTo(-0.205, -0.95); ctx.quadraticCurveTo(0, -0.92, 0.205, -0.95); ctx.quadraticCurveTo(0.235, -1.2, 0.3, -1.41); ctx.quadraticCurveTo(0.29, -1.54, 0.1, -1.565); ctx.quadraticCurveTo(0, -1.545, -0.1, -1.565); ctx.quadraticCurveTo(-0.29, -1.54, -0.3, -1.41); ctx.quadraticCurveTo(-0.235, -1.2, -0.205, -0.95); ctx.closePath(); };
      const g = ctx.createLinearGradient(-0.3, 0, 0.3, 0); g.addColorStop(0, tom(cor, -0.25)); g.addColorStop(0.45, cor); g.addColorStop(1, tom(cor, -0.35));
      costas(); ctx.fillStyle = g; ctx.fill();
      ctx.save(); costas(); ctx.clip();
      ctx.fillStyle = 'rgba(0,0,0,.08)'; [-1, 1].forEach((lado) => { ctx.beginPath(); ctx.ellipse(lado * 0.13, -1.3, 0.085, 0.13, lado * 0.25, 0, 6.283); ctx.fill(); });
      ctx.fillStyle = 'rgba(255,255,255,.08)'; ctx.beginPath(); ctx.ellipse(-0.06, -1.47, 0.18, 0.06, 0, 0, 6.283); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,.14)'; ctx.fillRect(-0.32, -1.0, 0.64, 0.06);
      traco(ctx, [0, -1.52], [0, -0.99], 0.012, 'rgba(0,0,0,.1)');
      [-1, 1].forEach((lado) => traco(ctx, [lado * 0.1, -1.555], [lado * 0.29, -1.46], 0.012, 'rgba(0,0,0,.18)'));
      ctx.restore();
      ctx.strokeStyle = friso; ctx.lineWidth = 0.036; ctx.beginPath(); ctx.moveTo(-0.1, -1.552); ctx.quadraticCurveTo(0, -1.515, 0.1, -1.552); ctx.stroke();
      // nome e número nas costas (com contorno para ler em qualquer cor)
      ctx.save(); ctx.scale(1 / k2, 1 / k2);
      const tinta = isLight(cor) ? '#15181d' : '#ffffff', nome = kick.who.name.toUpperCase();
      ctx.fillStyle = tinta; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      // o nome cabe entre as mangas: diminui a letra até caber
      const nm = nome.length > 14 ? nome.slice(0, 13) + '…' : nome;
      let fn = 0.08 * k2; ctx.font = FONT(800, fn, 'd');
      const larg = ctx.measureText(nm).width; if (larg > 0.36 * k2) { fn *= (0.36 * k2) / larg; ctx.font = FONT(800, fn, 'd'); }
      ctx.fillText(nm, 0, -1.42 * k2);
      const idx = Math.max(0, T[ka].players.indexOf(kick.who));
      ctx.font = FONT(900, 0.27 * k2, 'd'); ctx.strokeStyle = isLight(cor) ? 'rgba(255,255,255,.5)' : 'rgba(0,0,0,.35)'; ctx.lineWidth = 0.022 * k2;
      ctx.strokeText(String(NUMEROS[idx] || 7), 0, -1.2 * k2); ctx.fillText(String(NUMEROS[idx] || 7), 0, -1.2 * k2);
      ctx.restore();
      // braços (manga curta com punho e cotovelo): balançam na corrida; no gol, para cima; no erro, mãos na cabeça
      const maos = [];
      [-1, 1].forEach((lado) => {
        let hx = lado * 0.36, hy = -1.05 + lado * passo * 0.12;
        if (chute > 0 && !fim) { hx = lado * 0.55; hy = -1.35; }
        if (fim && gol) { hx = lado * 0.42; hy = -2.05; }
        if (fim && !kick.goal) { hx = lado * 0.16; hy = -1.84; }
        const sh = [lado * 0.25, -1.44], h = [hx, hy], cot = junta(sh, h, 0.31, hy < sh[1] ? lado : -lado);
        forma(ctx, [sh, entre(sh, cot, 0.5), cot], [0.12, 0.105, 0.085], pele);
        forma(ctx, [cot, entre(cot, h, 0.4), h], [0.088, 0.09, 0.064], pele);
        forma(ctx, [[sh[0], sh[1] - 0.02], entre(sh, cot, 0.55)], [0.17, 0.135], tom(cor, -0.06), 1);
        forma(ctx, [entre(sh, cot, 0.49), entre(sh, cot, 0.55)], [0.139, 0.135], friso, 0);
        maos.push([h, cot, lado]);
      });
      // cabeça de costas: orelhas, nuca e o cabelo (curto, raspado, black power ou rabo de cavalo)
      [-1, 1].forEach((lado) => { ctx.fillStyle = pele; ctx.beginPath(); ctx.ellipse(lado * 0.118, -1.745, 0.028, 0.036, 0, 0, 6.283); ctx.fill(); ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.beginPath(); ctx.ellipse(lado * 0.122, -1.745, 0.012, 0.02, 0, 0, 6.283); ctx.fill(); });
      ctx.fillStyle = pele; ctx.beginPath(); ctx.arc(0, -1.76, 0.12, 0, 6.283); ctx.fill();
      const fio = tom(cabelo, 0.22), rh = seeded(hk);
      ctx.fillStyle = cabelo;
      if (estilo === 2) {
        ctx.beginPath(); ctx.arc(0, -1.79, 0.155, 0, 6.283); ctx.fill();
        for (let k = 0; k < 14; k++) { const a = (k / 14) * 6.283; ctx.beginPath(); ctx.arc(Math.cos(a) * 0.152, -1.79 + Math.sin(a) * 0.152, 0.034, 0, 6.283); ctx.fill(); }
        ctx.fillStyle = fio; for (let k = 0; k < 26; k++) { const a = rh() * 6.283, r = Math.sqrt(rh()) * 0.15; ctx.beginPath(); ctx.arc(Math.cos(a) * r, -1.79 + Math.sin(a) * r, 0.01, 0, 6.283); ctx.fill(); }
      } else {
        const cab = () => { ctx.beginPath(); ctx.arc(0, -1.765, 0.127, Math.PI * 0.78, Math.PI * 2.22); ctx.quadraticCurveTo(0, -1.71, -0.098, -1.685); ctx.closePath(); };
        ctx.globalAlpha = estilo === 1 ? 0.62 : 1; cab(); ctx.fill(); ctx.globalAlpha = 1;
        ctx.save(); cab(); ctx.clip();
        if (estilo === 1) { ctx.fillStyle = 'rgba(0,0,0,.25)'; for (let k = 0; k < 40; k++) { ctx.beginPath(); ctx.arc((rh() - 0.5) * 0.25, -1.765 + (rh() - 0.5) * 0.25, 0.006, 0, 6.283); ctx.fill(); } }
        else { ctx.strokeStyle = fio; ctx.lineWidth = 0.011; for (let k = 0; k < 9; k++) { const x = -0.1 + k * 0.025; ctx.beginPath(); ctx.moveTo(x * 0.3, -1.88); ctx.quadraticCurveTo(x * 1.1, -1.8, x * 1.05, -1.69); ctx.stroke(); } }
        ctx.restore();
        if (estilo === 3) {
          forma(ctx, [[0, -1.72], [0.012, -1.62], [0.02, -1.52]], [0.065, 0.075, 0.035], cabelo);
          ctx.strokeStyle = fio; ctx.lineWidth = 0.009; traco(ctx, [0.005, -1.69], [0.018, -1.55], 0.009, fio);
          ctx.fillStyle = tom(cor, -0.1); ctx.beginPath(); ctx.ellipse(0, -1.705, 0.03, 0.018, 0, 0, 6.283); ctx.fill();
        }
      }
      ctx.strokeStyle = 'rgba(255,255,255,.14)'; ctx.lineWidth = 0.02; ctx.beginPath(); ctx.arc(0, -1.78, estilo === 2 ? 0.12 : 0.09, Math.PI * 1.2, Math.PI * 1.6); ctx.stroke();
      // mãos com o polegar
      maos.forEach(([h, cot, lado]) => {
        const dx = h[0] - cot[0], dy = h[1] - cot[1], dd = Math.hypot(dx, dy) || 1;
        ctx.fillStyle = pele; ctx.beginPath(); ctx.ellipse(h[0] + (dx / dd) * 0.02, h[1] + (dy / dd) * 0.02, 0.05, 0.042, Math.atan2(dy, dx), 0, 6.283); ctx.fill();
        ctx.beginPath(); ctx.arc(h[0] - lado * 0.035, h[1] - 0.01, 0.02, 0, 6.283); ctx.fill();
      });
      ctx.restore();
    });
    // um pouco de escuro nas bordas (foco no gol)
    const vin = ctx.createRadialGradient(W / 2, H * 0.45, H * 0.3, W / 2, H * 0.45, W * 0.7); vin.addColorStop(0, 'rgba(0,0,0,0)'); vin.addColorStop(1, 'rgba(0,0,0,.42)');
    ctx.fillStyle = vin; ctx.fillRect(0, 0, W, H);
  }
  // cartão com a foto de quem bate e de quem defende
  function penCartao(ctx, p, col, tm, papel, x, y, w, alpha, direita) {
    ctx.save(); ctx.globalAlpha = alpha;
    ctx.fillStyle = 'rgba(6,8,10,.86)'; rr(ctx, x, y, w, 62, 14); ctx.fill();
    ctx.fillStyle = col; rr(ctx, direita ? x + w - 6 : x, y, 6, 62, 3); ctx.fill();
    const ax = direita ? x + w - 40 : x + 40;
    avatarAt(ctx, p, col, ax, y + 31, 22);
    ctx.lineWidth = 3; ctx.strokeStyle = col; ctx.beginPath(); ctx.arc(ax, y + 31, 22, 0, 6.283); ctx.stroke();
    ctx.textAlign = direita ? 'right' : 'left'; ctx.textBaseline = 'middle';
    const tx = direita ? x + w - 74 : x + 74;
    ctx.fillStyle = '#fff'; ctx.font = FONT(800, 19, 'd'); ctx.fillText(p.name.length > 16 ? p.name.slice(0, 15) + '…' : p.name, tx, y + 24);
    ctx.fillStyle = 'rgba(255,255,255,.65)'; ctx.font = FONT(700, 12); ctx.fillText(papel + ' · ' + (tm.name.length > 18 ? sigla(tm) : tm.name).toUpperCase(), tx, y + 45);
    ctx.restore();
  }
  function drawPens(ctx, W, H, P, COL) {
    const { m, n, cur } = P, T = [m.a, m.b];
    const done = m.kicks.slice(0, n), sc = [0, 1].map((k) => done.filter((x) => x.k === k && x.goal).length);
    const kick = m.kicks[cur];
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#06080a'; ctx.fillRect(0, 0, W, H);
    if (!kick) {
      // acabou: quem venceu, com o escudo num medalhão e raios girando
      const wk = m.winner === m.a ? 0 : 1, cy = H * 0.45;
      const g = ctx.createRadialGradient(W / 2, cy, 20, W / 2, cy, W * 0.62);
      g.addColorStop(0, tom(COL[wk], -0.15)); g.addColorStop(1, '#050708');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      ctx.save(); ctx.translate(W / 2, cy); ctx.rotate(P.t * 0.9);
      ctx.fillStyle = 'rgba(255,226,122,.12)';
      for (let k = 0; k < 18; k++) { ctx.rotate(Math.PI / 9); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(W, -46); ctx.lineTo(W, 46); ctx.closePath(); ctx.fill(); }
      ctx.restore();
      const pop = easeOut(clamp(P.t / 0.2, 0, 1));
      ctx.save(); ctx.translate(W / 2, cy); ctx.scale(0.6 + pop * 0.4, 0.6 + pop * 0.4);
      ctx.shadowColor = 'rgba(255,210,63,.8)'; ctx.shadowBlur = 50;
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, 0, 96, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0; ctx.lineWidth = 6; ctx.strokeStyle = '#ffd23f'; ctx.stroke();
      crestAt(ctx, T[wk], 0, 0, 130);
      ctx.restore();
      ctx.globalAlpha = pop;
      ctx.fillStyle = '#fff'; ctx.font = 'italic ' + FONT(900, 42, 'd'); ctx.fillText(T[wk].name.toUpperCase(), W / 2, cy + 142);
      ctx.fillStyle = '#ffd23f'; ctx.font = FONT(800, 17); ctx.fillText('VENCE NOS PÊNALTIS · ' + sc[0] + ' x ' + sc[1], W / 2, cy + 182);
      ctx.restore();
      return;
    }
    const ka = kick.k, kb = 1 - kick.k, shown = cur < n;
    const ent = easeOut(clamp(P.t / 0.12, 0, 1)); // os cartões entram pelos lados
    const rv = shown ? clamp((P.t - PEN_CALL) / 0.1, 0, 1) : 0; // o resultado aparece
    // a cobrança com a câmera atrás do batedor
    penCena(ctx, W, H, P, COL, kick);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    // placar em cima: escudos, bolinhas de cada time e o placar no meio
    const pw = 640, ph = 58, px = (W - pw) / 2, py = 16;
    ctx.fillStyle = 'rgba(4,6,8,.84)'; rr(ctx, px, py, pw, ph, 16); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.14)'; ctx.lineWidth = 1; ctx.stroke();
    crestAt(ctx, T[0], px + 32, py + ph / 2, 36); crestAt(ctx, T[1], px + pw - 32, py + ph / 2, 36);
    ctx.fillStyle = '#fff'; ctx.font = FONT(900, 30, 'd'); ctx.fillText(sc[0] + ' x ' + sc[1], W / 2, py + ph / 2 + 1);
    // 5 bolinhas; nas alternadas, aparecem só as que já começaram (o total entregaria o resultado)
    const per = Math.max(5, Math.ceil((Math.min(cur, m.kicks.length - 1) + 1) / 2)), ini = Math.max(0, per - 8);
    [0, 1].forEach((k) => {
      const mine = m.kicks.map((x, j) => [x, j]).filter(([x]) => x.k === k);
      for (let j = ini; j < per; j++) {
        const dx = k === 0 ? W / 2 - 64 - (per - 1 - j) * 27 : W / 2 + 64 + (j - ini) * 27, dy = py + ph / 2, kk = mine[j];
        const feito = kk && kk[1] < n, agora = kk && kk[1] === cur;
        ctx.beginPath(); ctx.arc(dx, dy, 10, 0, Math.PI * 2);
        if (feito) { ctx.fillStyle = kk[0].goal ? '#2fd15f' : '#ff4f55'; ctx.fill(); ctx.fillStyle = '#fff'; ctx.font = FONT(800, 12); ctx.fillText(kk[0].goal ? '✓' : '✗', dx, dy + 1); }
        else { ctx.strokeStyle = agora ? '#ffd23f' : 'rgba(255,255,255,.3)'; ctx.lineWidth = agora ? 3 : 2; ctx.stroke(); }
      }
    });
    ctx.font = FONT(700, 12); ctx.fillStyle = 'rgba(255,255,255,.6)';
    ctx.fillText('COBRANÇA ' + (cur + 1) + (cur >= 10 ? ' · ALTERNADAS' : ''), W / 2, py + ph + 17);
    // quem bate (embaixo, à esquerda) e quem defende (em cima, à direita)
    penCartao(ctx, kick.who, COL[ka], T[ka], 'BATEDOR', 16 - (1 - ent) * 360, H - 78, 330, ent, false);
    penCartao(ctx, kick.gk, COL[kb], T[kb], 'GOLEIRO', W - 346 + (1 - ent) * 360, H - 78, 330, ent, true);
    const cy = H * 0.4;
    if (rv > 0) {
      const txt = kick.goal ? 'GOL!' : kick.saved ? 'DEFENDEU!' : 'PRA FORA!';
      const cor = kick.goal ? '#3ee06f' : kick.saved ? '#ffd23f' : '#ff5c5c';
      const z = 1 + (1 - easeOut(rv)) * 1.8;
      ctx.save(); ctx.translate(W / 2, cy); ctx.rotate(-0.07); ctx.scale(z, z); ctx.globalAlpha = rv;
      ctx.font = 'italic ' + FONT(900, 66, 'd'); ctx.lineJoin = 'round';
      ctx.lineWidth = 12; ctx.strokeStyle = 'rgba(0,0,0,.7)'; ctx.strokeText(txt, 0, 0);
      ctx.shadowColor = cor; ctx.shadowBlur = 30; ctx.fillStyle = cor; ctx.fillText(txt, 0, 0);
      ctx.restore();
    }
    ctx.restore();
  }
  // antes do jogo: times lado a lado (some aos poucos, revelando o campo)
  function overlayPre(ctx, W, H, m, alpha) {
    const T = [m.a, m.b];
    ctx.save(); ctx.globalAlpha = alpha;
    ctx.fillStyle = 'rgba(8,10,9,.72)'; ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    [0, 1].forEach((k) => {
      const x = k === 0 ? W * 0.28 : W * 0.72;
      ctx.fillStyle = 'rgba(255,255,255,.96)'; rr(ctx, x - 110, H / 2 - 120, 220, 220, 26); ctx.fill();
      crestAt(ctx, T[k], x, H / 2 - 30, 120);
      ctx.fillStyle = '#111'; ctx.font = FONT(800, 20, 'd'); ctx.fillText(T[k].name.length > 18 ? sigla(T[k]) : T[k].name, x, H / 2 + 62);
    });
    ctx.fillStyle = '#fff'; ctx.font = FONT(800, 46, 'd'); ctx.fillText('x', W / 2, H / 2 - 10);
    ctx.font = FONT(700, 16); ctx.fillStyle = '#ffd60a'; ctx.fillText(m.fase.toUpperCase(), W / 2, H / 2 + 150);
    if (clima) { ctx.font = FONT(600, 15); ctx.fillStyle = 'rgba(255,255,255,.88)'; ctx.fillText(clima.nome, W / 2, H / 2 + 178); }
    ctx.restore();
  }
  // fim de jogo: placar e craque do jogo
  function drawEnd(m) {
    const cv = $('cp-campo'), ctx = cv.getContext('2d'), W = cv.width, H = cv.height, T = [m.a, m.b], COL = matchColors(m);
    const pl = [0, 1].map((k) => BASE.map((_, idx) => homeOf(k, idx)));
    moverTorcida(null);
    desenharTorcida(performance.now(), true);
    manterTorcida();
    draw(ctx, W, H, { T, COL, pl, ball: { x: 0.5, y: 0.5 } });
    ctx.fillStyle = 'rgba(8,10,9,.6)'; ctx.fillRect(0, 0, W, H);
    const cw = W * 0.6, ch = H * 0.66, cx = (W - cw) / 2, cy = (H - ch) / 2;
    ctx.fillStyle = 'rgba(255,255,255,.97)'; rr(ctx, cx, cy, cw, ch, 24); ctx.fill();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = FONT(700, 14); ctx.fillStyle = '#6a7180'; ctx.fillText('FIM DE JOGO · ' + m.fase.toUpperCase(), W / 2, cy + 30);
    crestAt(ctx, T[0], W / 2 - 150, cy + 100, 74); crestAt(ctx, T[1], W / 2 + 150, cy + 100, 74);
    ctx.fillStyle = '#111'; ctx.font = FONT(800, 60, 'd'); ctx.fillText(m.score[0] + ' x ' + m.score[1], W / 2, cy + 100);
    if (m.pens) { ctx.font = FONT(600, 15); ctx.fillStyle = '#6a7180'; ctx.fillText('pênaltis ' + m.pens[0] + ' x ' + m.pens[1], W / 2, cy + 146); }
    ctx.fillStyle = '#eef0f3'; ctx.fillRect(cx + 30, cy + 168, cw - 60, 1);
    const p = m.mvp, k = m.a.players.includes(p) ? 0 : 1;
    ctx.font = FONT(700, 13); ctx.fillStyle = '#b07d00'; ctx.fillText('⭐ CRAQUE DO JOGO', W / 2, cy + 196);
    avatarAt(ctx, p, COL[k], W / 2 - 110, cy + 250, 30);
    ctx.lineWidth = 3; ctx.strokeStyle = COL[k]; ctx.beginPath(); ctx.arc(W / 2 - 110, cy + 250, 30, 0, Math.PI * 2); ctx.stroke();
    ctx.textAlign = 'left'; ctx.fillStyle = '#111'; ctx.font = FONT(800, 22, 'd'); ctx.fillText(p.name.length > 16 ? p.name.slice(0, 15) + '…' : p.name, W / 2 - 66, cy + 240);
    ctx.font = FONT(500, 14); ctx.fillStyle = '#6a7180'; ctx.fillText(T[k].name + ' · ' + p.pos, W / 2 - 66, cy + 264);
    ctx.textAlign = 'center'; ctx.fillStyle = '#22b14c'; rr(ctx, W / 2 + 120, cy + 230, 64, 40, 10); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = FONT(800, 20, 'd'); ctx.fillText(m.notas[p.user].toFixed(1).replace('.', ','), W / 2 + 152, cy + 251);
  }

  function endMatch(quick) {
    stopAnimation();
    const m = current;
    if (!m) return;
    if (comando()) applyResult(m); // na sala, os outros recebem a tabela pronta do dono
    fimMostrado = m.id;
    Kit.sfx('revela');
    $('cp-gols').textContent = m.score[0] + ' x ' + m.score[1];
    $('cc-pen').textContent = m.pens ? 'pênaltis ' + m.pens[0] + ' x ' + m.pens[1] : '';
    $('cp-relogio').textContent = 'Fim';
    if (quick) m.events.filter((e) => e.t === 'gol').forEach((e) => lance('⚽ ' + e.minute + "' " + goalTitle(e) + ' ' + e.who.name + (e.assist ? ' · assistência de ' + e.assist.name : ''), 'gol'));
    if (m.pens && quick) lance('🥅 Pênaltis: ' + m.kicks.map((k) => (k.goal ? '✓ ' : '✗ ') + k.who.name).join(' · '), 'gol');
    lance('🏁 Fim de jogo: ' + m.a.name + ' ' + m.score[0] + ' x ' + m.score[1] + ' ' + m.b.name + (m.pens ? ' (pênaltis ' + m.pens[0] + ' x ' + m.pens[1] + ')' : '') + (m.winner && m.ko ? ' · ' + m.winner.name + ' avança' : ''), 'fim');
    drawEnd(m);
    renderResumo(m);
    renderSide();
    renderDock();
    publicar();
  }
  // no fim do jogo, a faixa embaixo do campo vira o resumo: notas de um time, estatísticas, notas do outro
  function renderResumo(m) {
    const t = m.tally, tot = t.posse[0] + t.posse[1] || 1;
    const rows = [['Posse de bola', Math.round((t.posse[0] / tot) * 100) + '%', Math.round((t.posse[1] / tot) * 100) + '%', t.posse], ['Finalizações', t.chutes[0], t.chutes[1], t.chutes], ['No gol', t.noGol[0], t.noGol[1], t.noGol], ['Faltas', t.faltas[0], t.faltas[1], t.faltas], ['Escanteios', t.escanteios[0], t.escanteios[1], t.escanteios]];
    const notas = (team) => el('ol', { class: 'cp-notas' }, team.players.slice().sort((x, y) => m.notas[y.user] - m.notas[x.user]).map((p) => el('li', { class: p === m.mvp ? 'mvp' : '' }, [avatarEl(p, team.color), el('span', { text: p.name }), el('b', { text: m.notas[p.user].toFixed(1).replace('.', ',') })])));
    const box = $('cc-strip');
    box.className = 'cc-strip resumo';
    box.replaceChildren(
      el('div', { class: 'cc-strip-notas' }, [notas(m.a)]),
      el('div', { class: 'cp-resumo-stats' }, rows.map(([label, a, b, raw]) => {
        const s = raw[0] + raw[1] || 1;
        return el('div', { class: 'cp-rs' }, [el('b', { text: String(a) }), el('span', { text: label }), el('b', { text: String(b) }),
          el('span', { class: 'cp-rs-bar' }, [el('i', { style: 'width:' + (raw[0] / s) * 100 + '%' }), el('i', { style: 'width:' + (raw[1] / s) * 100 + '%' })])]);
      })),
      el('div', { class: 'cc-strip-notas' }, [notas(m.b)])
    );
  }
  function skip() {
    if ((!anim && !mapa) || !current || !comando()) return;
    stopAnimation();
    $('cp-lances').replaceChildren();
    endMatch(true);
  }

  // ---------- tabela e estatísticas ----------
  function groupTable(gr, destaque) {
    return el('table', { class: 'cp-table' }, [
      el('thead', {}, [el('tr', {}, ['Time', 'P', 'J', 'V', 'E', 'D', 'SG'].map((h) => el('th', { text: h })))]),
      el('tbody', {}, sorted(gr).map((r, i) => el('tr', { class: (i < vagasPorGrupo() ? 'cl' : '') + (destaque && destaque.includes(r.t.id) ? ' agora' : '') }, [
        el('td', {}, [teamTag(r.t)]), el('td', { text: String(r.pts) }), el('td', { text: String(r.j) }), el('td', { text: String(r.v) }), el('td', { text: String(r.e) }), el('td', { text: String(r.d) }), el('td', { text: String(r.gp - r.gc) })
      ])))
    ]);
  }
  function renderGroups(box) {
    box.replaceChildren(...groups.map((gr) => el('div', { class: 'cp-group' }, [el('strong', { text: 'Grupo ' + gr.name }), groupTable(gr)])));
  }
  const top = (key, n) => Object.values(stats).filter((s) => s[key] > 0).sort((a, b) => b[key] - a[key] || b.jogos - a.jogos).slice(0, n || 5);
  const luvas = (n) => Object.values(stats).filter((s) => s.p.pos === 'GOL' && s.jogos).sort((a, b) => (b.semSofrer * 3 + b.defesas) - (a.semSofrer * 3 + a.defesas) || a.sofridos - b.sofridos).slice(0, n || 5);
  const media = (s) => s.notaSum / s.jogos;
  const notaFmt = (v) => v.toFixed(1).replace('.', ',');
  const ranqueNotas = () => { const L = Object.values(stats).filter((x) => x.jogos); const maxJ = Math.max(0, ...L.map((x) => x.jogos)); return L.filter((x) => x.jogos >= Math.ceil(maxJ / 2)).sort((a, b) => media(b) - media(a) || b.mvps - a.mvps); };
  const craque = () => ranqueNotas()[0];
  function statList(title, rows, fmt) {
    return el('div', { class: 'cp-stat' }, [el('strong', { text: title }), rows.length ? el('ol', {}, rows.map((s) => el('li', {}, [avatarEl(s.p, teams[s.p.team] && teams[s.p.team].color), el('span', { text: s.p.name }), el('b', { text: fmt(s) })]))) : el('p', { class: 'note', text: 'Ninguém ainda.' })]);
  }
  function renderSide() {
    if (!tabelaOn) return;
    renderGroups($('cp-grupos'));
    $('cp-chave').replaceChildren(...(bracket.length ? bracket.map((round) => el('div', { class: 'cp-round' }, [el('strong', { text: round[0].fase }), ...round.map(koItem)])) : [el('p', { class: 'note', text: 'Começa depois dos grupos.' })]));
    $('cp-stats').replaceChildren(
      statList('⚽ Artilharia', top('gols'), (s) => s.gols + (s.gols === 1 ? ' gol' : ' gols')),
      statList('🎯 Assistências', top('assist'), (s) => String(s.assist)),
      statList('🧤 Goleiros', luvas(), (s) => s.defesas + ' def. · ' + s.sofridos + ' sofr.'),
      statList('⭐ Melhores notas', ranqueNotas().slice(0, 5), (s) => notaFmt(media(s)) + (s.mvps ? ' · ' + s.mvps + '★' : ''))
    );
  }
  function mostrarTabela(on) {
    tabelaOn = !!on;
    $('cc-tabela').hidden = !tabelaOn;
    $('cc-tab-btn').setAttribute('aria-pressed', String(tabelaOn));
    if (tabelaOn) renderSide();
  }

  // ---------- campeão ----------
  function finishCup() {
    stopAnimation();
    if (!bracket.length) return;
    phase = 'campeao';
    const final = bracket[bracket.length - 1][0];
    const champ = final.winner, vice = champ === final.a ? final.b : final.a;
    const art = top('gols', 1)[0], gar = top('assist', 1)[0], luva = luvas(1)[0], mvp = craque();
    $('cc-screen').style.setProperty('--champ', champ.color);
    $('cc-champ-crest').replaceChildren(el('img', { src: champ.crest, alt: '' }));
    $('cp-campeao-nome').textContent = champ.name;
    // o elenco campeão em cartas douradas, entrando uma por uma
    $('cp-campeao-elenco').replaceChildren(...champ.players.map((p, k) => {
      const cor = corCanal(p.canal), url = p.slug && avatars.get(p.slug);
      return el('div', { class: 'cc-mc' + (p.ovr >= GERAL + 6 ? ' especial' : ''), style: '--k:' + k + ';--tc:' + champ.color + (cor ? ';--cc:' + cor : '') }, [
        el('div', { class: 'cc-mc-top' }, [el('b', { text: String(p.ovr) }), el('span', { text: p.pos })]),
        el('div', { class: 'cc-mc-foto' }, [url ? el('img', { src: url, alt: '', referrerpolicy: 'no-referrer' }) : el('span', { text: initials(p.name) })]),
        el('p', { class: 'cc-mc-nome', text: p.name }),
        cor ? el('p', { class: 'cc-mc-chat', text: p.canal }) : null
      ]);
    }));
    $('cp-premios').replaceChildren(
      ...[['⚽ Artilheiro', art, art && art.gols + (art.gols === 1 ? ' gol' : ' gols')], ['🎯 Garçom', gar, gar && gar.assist + (gar.assist === 1 ? ' assistência' : ' assistências')], ['🧤 Luva de ouro', luva, luva && luva.defesas + ' defesas'], ['⭐ Craque da Copa', mvp, mvp && 'nota média ' + notaFmt(media(mvp)) + ' · ' + (mvp.p.pos === 'GOL' ? mvp.defesas + ' defesas' : mvp.gols + ' gols · ' + mvp.assist + ' assist.')]]
        .filter(([, s]) => s).map(([t, s, info], i) => el('div', { class: 'cp-premio', style: '--i:' + i }, [el('small', { text: t }), avatarEl(s.p, teams[s.p.team].color), el('strong', { text: s.p.name }), el('span', { text: info })]))
    );
    $('cp-campeao-info').textContent = 'Final: ' + final.a.name + ' ' + final.score[0] + ' x ' + final.score[1] + ' ' + final.b.name + (final.pens ? ' (pênaltis ' + final.pens[0] + ' x ' + final.pens[1] + ')' : '') + ' · Vice: ' + vice.name;
    renderRank(champ);
    Kit.sfx('revela');
    view('campeao');
    fogos(champ.color);
    publicar();
  }
  // ao lado do campeão: na sala, qual chat foi melhor; sozinho, as melhores notas da Copa
  function renderRank(champ) {
    const box = $('cc-rank');
    if (!multi()) {
      $('cc-rank-h').textContent = 'Melhores notas';
      box.replaceChildren(...ranqueNotas().slice(0, 8).map((s) => el('li', {}, [avatarEl(s.p, teams[s.p.team] && teams[s.p.team].color), el('span', { text: s.p.name }), el('b', { text: notaFmt(media(s)) })])));
      return;
    }
    $('cc-rank-h').textContent = 'O melhor chat';
    const C = {};
    Object.values(stats).forEach((s) => {
      const c = s.p.canal;
      if (!c) return;
      const r = C[c] || (C[c] = { canal: c, gols: 0, jog: 0, camp: 0 });
      r.gols += s.gols; r.jog++;
      if (champ.players.includes(s.p)) r.camp++;
    });
    const L = Object.values(C).sort((a, b) => b.camp - a.camp || b.gols - a.gols || b.jog - a.jog);
    box.replaceChildren(...L.map((r, i) => el('li', { class: 'cc-rk' + (i === 0 ? ' top' : ''), style: '--cc:' + corCanal(r.canal) }, [
      el('b', { class: 'cc-rk-pos', text: String(i + 1) }),
      el('span', { class: 'cc-rk-n' }, [el('strong', { text: r.canal }), el('small', { text: r.jog + (r.jog === 1 ? ' jogador' : ' jogadores') + ' · ' + r.gols + (r.gols === 1 ? ' gol' : ' gols') })]),
      r.camp ? el('span', { class: 'cc-rk-camp', text: '🏆 ' + r.camp }) : null
    ])));
  }

  // ---------- topo do palco, chats e controles ----------
  function etapas() {
    const v = semiDoGrupo() ? 4 : groups.length * 2; // times no mata-mata
    const ko = v >= 16 ? ['Oitavas', 'Quartas', 'Semi', 'Final'] : v >= 8 ? ['Quartas', 'Semi', 'Final'] : v >= 4 ? ['Semi', 'Final'] : ['Final'];
    return ['Inscrição', 'Times', 'Grupos'].concat(ko);
  }
  function renderTopo() {
    const E = etapas();
    let now = -1, f = 0;
    if (phase === 'inscricao') now = 0;
    else if (phase === 'times') now = 1;
    else if (phase === 'campeao') now = E.length;
    else if (phase === 'jogo' && current) {
      if (current.group) {
        now = 2;
        const total = groups.reduce((s, gr) => s + (gr.teams.length * (gr.teams.length - 1)) / 2, 0) || 1;
        const feitos = groups.reduce((s, gr) => s + Object.values(gr.table).reduce((a, r) => a + r.j, 0) / 2, 0);
        f = feitos / total;
      } else {
        const nome = { 'Oitavas de final': 'Oitavas', 'Quartas de final': 'Quartas', Semifinal: 'Semi', Final: 'Final' }[current.fase];
        now = E.indexOf(nome);
        const round = bracket.find((r) => r.some((x) => x.id === current.id)) || [];
        f = round.length ? round.filter((x) => x.done).length / round.length : 0;
      }
    }
    $('cc-segs').replaceChildren(...E.map((t, i) => el('li', { class: i < now ? 'feito' : i === now ? 'now' : '', style: i === now ? '--f:' + f : '', text: t })));
    $('cc-modo').textContent = multi() ? 'multi-chat' : '';
    $('cc-modo').hidden = !multi();
    $('cc-salatag').textContent = multi() ? 'Sala ' + sala : '';
    $('cc-codigo').textContent = sala;
  }
  function renderChats() {
    const box = $('cc-chats');
    if (!multi()) {
      const ch = Live.saved().channel || 'seu chat';
      box.replaceChildren(el('li', { class: 'cc-chat', style: '--cc:var(--st-acc)' }, [el('i', { class: 'cc-chat-dot' }), el('span', { class: 'cc-chat-n', text: ch }), el('b', { text: String(inscritos.size) }), el('span', { class: 'cc-chat-bar' }, [el('i', { style: 'width:' + Math.min(100, (inscritos.size / 160) * 100) + '%' })])]));
      $('cc-chats-n').textContent = '';
      return;
    }
    const L = (snap && snap.streamers) || [];
    L.forEach((s) => corCanal(s.canal));
    const max = Math.max(1, ...L.map((s) => s.n));
    box.replaceChildren(...L.map((s) => el('li', { class: 'cc-chat' + (s.on ? '' : ' off'), style: '--cc:' + corCanal(s.canal) }, [
      el('i', { class: 'cc-chat-dot' }),
      el('span', { class: 'cc-chat-n', text: s.canal + (s.dono ? ' · dono' : '') }),
      el('b', { text: String(s.n) }),
      el('span', { class: 'cc-chat-bar' }, [el('i', { style: 'width:' + (s.n / max) * 100 + '%' })]),
      souDono && !s.dono ? tirarBtn(s) : null
    ])));
    $('cc-chats-n').textContent = L.length + (L.length === 1 ? ' live' : ' lives');
    const st = $('cc-espera-st');
    if (st) st.textContent = souDono ? (L.length > 1 ? 'Tudo pronto? Abra a inscrição na barra de baixo.' : 'Copie o convite na barra de baixo e mande para os outros streamers.') : 'Esperando o dono da sala abrir a inscrição…';
  }
  function tirarBtn(s) {
    const b = el('button', { type: 'button', class: 'cc-chat-x', title: 'Tirar da sala', 'aria-label': 'Tirar ' + s.canal + ' da sala', text: '×' });
    b.addEventListener('click', () => { if (confirm('Tirar ' + s.canal + ' da sala?')) api('/' + sala + '/remover', { headers: donoHdr(), json: { sid: s.sid } }).catch(() => {}); });
    return b;
  }
  function renderDock() {
    const v = phase, cmd = comando();
    const show = (id, on) => { $(id).hidden = !on; };
    show('cc-abrir', cmd && v === 'espera');
    show('cp-insc-close', cmd && v === 'inscricao');
    $('cp-insc-close').disabled = inscritos.size < 10 || fechando;
    show('cp-insc-cancel', cmd && v === 'inscricao' && !fechando);
    show('cp-comecar', cmd && v === 'times');
    show('cp-sortear', cmd && v === 'times');
    const rodando = v === 'jogo' && (!!anim || !!mapa);
    const acabou = v === 'jogo' && !!current && fimMostrado === current.id && !anim;
    show('cp-skip', cmd && rodando);
    show('cp-next', cmd && acabou);
    if (acabou) {
      const nx = queue[0], last = bracket[bracket.length - 1];
      const rotulo = nx ? 'Próximo: ' + nx.a.name + ' x ' + nx.b.name + ' →' : last && last.length === 1 && last[0].id === current.id ? 'Ver o campeão 🏆' : 'Próxima fase →';
      $('cp-next').replaceChildren(rotulo, el('kbd', { class: 'cc-tecla', title: 'Atalho: barra de espaço ou N', text: 'Espaço' }));
    }
    show('cp-nova', cmd && v === 'campeao');
    show('cc-seguindo', !cmd);
    show('cc-dock-speed', cmd && rodando);
    show('cc-dock-tab', v === 'jogo');
    show('cc-dock-sala', souDono);
    $('cc-dock-sala-cod').textContent = sala;
    $('cc-dock-t').textContent = { espera: 'Sala', inscricao: 'Inscrição', times: 'Times', jogo: current ? current.fase : 'Jogo', campeao: 'Fim da Copa' }[v] || 'Copa';
  }

  // ---------- conversa com a sala ----------
  async function api(path, opts) {
    const o = Object.assign({ method: 'POST', headers: {} }, opts);
    if (o.json !== undefined) { o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(o.json); delete o.json; }
    const r = await fetch(API + path, o);
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(j.error || 'erro ' + r.status), { status: r.status, code: j.error });
    return j;
  }
  const donoHdr = () => (souDono && minha ? { 'X-Dono': minha.dono } : {});

  // o campeonato inteiro, como está na tela do dono (os jogadores vão por id nos lances)
  const ref = (m) => ({ id: m.id, a: m.a.id, b: m.b.id, fase: m.fase, ko: !!m.ko, g: m.group ? m.group.name : '', done: !!m.done, score: m.done ? m.score : null, pens: m.done ? m.pens || null : null, w: m.done && m.winner ? m.winner.id : null });
  function serial() {
    const E = { v: 1, n: ++copaN, fase: phase, nextId };
    if (!['times', 'jogo', 'campeao'].includes(phase)) { E.fase = phase === 'inscricao' ? 'inscricao' : 'espera'; return E; }
    const u = (p) => (p ? p.user : null);
    E.jogadores = teams.flatMap((t) => t.players).concat(reserves).map((p) => ({ user: p.user, name: p.name, slug: p.slug || '', canal: p.canal || '', fin: p.fin, pas: p.pas, def: p.def, vel: p.vel, gk: p.gk, pos: p.pos || '', team: p.team == null ? -1 : p.team, ovr: p.ovr || 0 }));
    E.times = teams.map((t) => ({ id: t.id, name: t.name, crest: t.crest, color: t.color, ovr: t.ovr, p: t.players.map(u) }));
    E.reservas = reserves.map(u);
    E.grupos = groups.map((g) => ({ name: g.name, times: g.teams.map((t) => t.id), tab: Object.values(g.table).map((r) => [r.t.id, r.j, r.v, r.e, r.d, r.gp, r.gc, r.pts]) }));
    E.chave = bracket.map((r) => r.map(ref));
    E.fila = queue.map(ref);
    E.stats = Object.values(stats).map((s) => [s.p.user, s.gols, s.assist, s.defesas, s.sofridos, s.jogos, s.semSofrer, Math.round(s.notaSum * 10) / 10, s.mvps]);
    if (current && (phase === 'jogo' || phase === 'campeao')) {
      const m = current;
      E.jogo = Object.assign(ref(m), {
        score: m.score, pens: m.pens || null, w: m.winner ? m.winner.id : null, tally: m.tally, notas: m.notas, mvp: u(m.mvp), seed: m.seed || 1, animado: !!m.animado,
        delta: m.done ? null : m.delta,
        kicks: (m.kicks || []).map((k) => ({ k: k.k, who: u(k.who), gk: u(k.gk), goal: k.goal, saved: k.saved })),
        events: m.events.map((e) => { const o = Object.assign({}, e); ['who', 'assist', 'gk', 'victim'].forEach((f) => { if (o[f]) o[f] = o[f].user; }); return o; })
      });
    }
    return E;
  }
  let envio = null;
  function publicar() {
    if (!souDono || !sala) return;
    clearTimeout(envio);
    envio = setTimeout(async () => {
      try {
        const r = await fetch(API + '/' + sala + '/copa', { method: 'POST', headers: { 'X-Dono': minha.dono, 'Content-Type': 'text/plain' }, body: JSON.stringify(serial()) });
        if (r.status === 404) recriar(); else if (!r.ok) throw new Error();
      } catch { setTimeout(publicar, 3000); }
    }, 40);
  }
  function mandarRelogio() {
    if (!souDono || !sala || !anim || !anim.estado) return;
    api('/' + sala + '/relogio', { headers: donoHdr(), json: anim.estado() }).catch(() => {});
  }
  // o campeonato que chegou da sala; comoDono: o dono voltou (recarregou a página) e continua daqui
  function aplicar(E, comoDono) {
    if (!E || E.v !== 1) return;
    if (E.fase === 'espera') { if (phase !== 'espera') { clearInterval(regTimer); stopAnimation(); current = null; phase = 'espera'; view('espera'); } return; }
    if (E.fase === 'inscricao') {
      if (phase !== 'inscricao') {
        stopAnimation(); current = null;
        inscritos = new Map();
        $('cp-inscritos').replaceChildren();
        phase = 'inscricao';
        regTotal = ((snap && snap.insc && snap.insc.dur) || 60) * 1000;
        view('inscricao');
        clearInterval(regTimer);
        regTimer = setInterval(regTick, 250);
      }
      if (snap) syncInscritos(snap.inscritos || []);
      return;
    }
    clearInterval(regTimer);
    const P = new Map(E.jogadores.map((o) => [o.user, Object.assign({}, o, { canal: o.canal || undefined })]));
    P.forEach((p) => wantAvatar(p.slug));
    teams = E.times.map((t) => ({ id: t.id, name: t.name, crest: t.crest, color: t.color, ovr: t.ovr, players: t.p.map((x) => P.get(x)) }));
    reserves = E.reservas.map((x) => P.get(x));
    stats = {};
    E.stats.forEach((r) => { if (P.has(r[0])) stats[r[0]] = { p: P.get(r[0]), gols: r[1], assist: r[2], defesas: r[3], sofridos: r[4], jogos: r[5], semSofrer: r[6], notaSum: r[7], mvps: r[8] }; });
    groups = E.grupos.map((g) => { const gr = { name: g.name, teams: g.times.map((id) => teams[id]), table: {} }; g.tab.forEach((r) => { gr.table[r[0]] = { t: teams[r[0]], j: r[1], v: r[2], e: r[3], d: r[4], gp: r[5], gc: r[6], pts: r[7] }; }); return gr; });
    const M = new Map();
    const mk = (o) => {
      const m = M.get(o.id) || { id: o.id };
      M.set(o.id, m);
      return Object.assign(m, { a: teams[o.a], b: teams[o.b], fase: o.fase, ko: o.ko, group: o.g ? groups.find((x) => x.name === o.g) : null, done: o.done, score: o.score, pens: o.pens || null, winner: o.w != null ? teams[o.w] : null });
    };
    bracket = E.chave.map((r) => r.map(mk));
    queue = E.fila.map(mk);
    nextId = E.nextId || nextId;
    let jogo = null;
    if (E.jogo) {
      const J = E.jogo;
      jogo = mk(J);
      Object.assign(jogo, {
        tally: J.tally, notas: J.notas, mvp: P.get(J.mvp), seed: J.seed, animado: J.animado, delta: J.delta || null,
        kicks: J.kicks.map((k) => ({ k: k.k, who: P.get(k.who), gk: P.get(k.gk), goal: k.goal, saved: k.saved })),
        events: J.events.map((e) => { const o = Object.assign({}, e); ['who', 'assist', 'gk', 'victim'].forEach((f) => { if (o[f]) o[f] = P.get(o[f]); }); return o; })
      });
      if (!jogo.pens) delete jogo.pens;
    }
    if (E.fase === 'times') { stopAnimation(); current = null; phase = 'times'; renderTeams(); view('times'); return; }
    if (E.fase === 'campeao') { current = jogo; if (phase !== 'campeao') finishCup(); return; }
    if (E.fase !== 'jogo' || !jogo) return;
    if (!(current && current.id === jogo.id && phase === 'jogo')) { mostrarJogo(jogo, comoDono); return; }
    // o mesmo jogo de antes: chegou o fim (a tabela já vem com o resultado)
    current = jogo;
    if (jogo.done && anim && anim.m.id === jogo.id) anim.terminar();
    else if (jogo.done && fimMostrado !== jogo.id) endMatch(true);
    else if (fimMostrado === jogo.id) renderResumo(jogo);
    renderSide();
    renderTopo();
    renderDock();
  }
  // o servidor reiniciou (deploy): o dono recria a sala com o mesmo código e manda tudo de novo
  let recriando = false;
  async function recriar() {
    if (!souDono || recriando) return;
    recriando = true;
    try { await api('/sala', { json: minha }); eu = null; await entrar(); publicar(); }
    catch { setTimeout(() => { recriando = false; recriar(); }, 3000); return; }
    recriando = false;
  }
  async function entrar() {
    const canal = (Live.saved().channel || '').trim();
    if (!canal) { note('Conecte o chat da sua live para entrar na sala (no alto da página, antes de começar).', true); return false; }
    const meus = load(KEY_EU, {});
    const m = meus[sala] || {};
    try {
      const j = await api('/' + sala + '/entrar', { headers: Object.assign({ 'X-Convite': m.convite || '' }, donoHdr()), json: { canal, sid: m.sid, chave: m.chave } });
      eu = { sid: j.sid, chave: j.chave, convite: m.convite || '' };
      meus[sala] = eu;
      save(KEY_EU, meus);
      note('');
      return true;
    } catch (e) {
      if (e.code === 'sem-convite') note('Esse convite não vale mais: peça o link de novo para o dono da sala.', true);
      else if (e.code === 'sala-cheia') note('A sala está cheia.', true);
      else if (e.code === 'sid-em-uso') { delete meus[sala].sid; save(KEY_EU, meus); return entrar(); }
      else if (e.status === 404 && !souDono) note('Esperando a sala… (o dono precisa estar com a página aberta)');
      else setTimeout(entrar, 3000);
      return false;
    }
  }
  let reentrando = 0;
  function entrarDeNovo() { if (Date.now() - reentrando < 5000) return; reentrando = Date.now(); eu = null; entrar(); }
  function ouvir() {
    if (es) es.close();
    es = new EventSource(API + '/' + sala + '/ao-vivo');
    es.addEventListener('copa', (ev) => {
      let j; try { j = JSON.parse(ev.data); } catch { return; }
      if (!souDono) aplicar(j);
      else if (restaurar) { restaurar = false; aplicar(j, true); publicar(); }
    });
    es.onmessage = (ev) => {
      let j; try { j = JSON.parse(ev.data); } catch { return; }
      offset = Math.max(offset, j.agora - Date.now()); // atraso da rede só diminui: o maior visto é o mais certo
      snap = j;
      (j.streamers || []).forEach((s) => corCanal(s.canal));
      if (souDono && restaurar && !j.copaVer) { restaurar = false; publicar(); } // a sala estava vazia (reiniciou)
      if (eu && !(j.streamers || []).some((s) => s.sid === eu.sid)) entrarDeNovo();
      if (phase === 'inscricao') syncInscritos(j.inscritos || []);
      renderChats();
      if (phase === 'espera' || phase === 'inscricao') renderDock();
      if (!souDono && $('cc-note').textContent.startsWith('Esperando a sala')) note('');
    };
    es.onerror = () => {
      if (souDono) recriar();
      else note('Esperando a sala… (o dono precisa estar com a página aberta)');
    };
  }
  function marcarSala() { const u = new URL(location.href); u.searchParams.set('sala', sala); history.replaceState(history.state, '', u.pathname + u.search); }
  async function criarSala() {
    $('cp-insc-msg').textContent = '';
    if (!(Live.saved().channel || '')) { $('cp-insc-msg').textContent = 'Conecte o chat da sua live primeiro (no alto da página).'; return; }
    $('cc-criar').disabled = true;
    try {
      const j = await api('/sala', { json: {} });
      minha = { sala: j.sala, dono: j.dono, convite: j.convite };
      save(KEY_SALA, minha);
      const meus = load(KEY_EU, {});
      meus[j.sala] = { convite: j.convite };
      save(KEY_EU, meus);
      await abrirComoDono(true);
    } catch { $('cp-insc-msg').textContent = 'Não deu para criar a sala agora. Tente de novo.'; }
    $('cc-criar').disabled = false;
  }
  async function abrirComoDono(nova) {
    souDono = true;
    sala = minha.sala;
    eu = null;
    try { await api('/sala', { json: minha }); }
    catch (e) {
      if (e.code === 'codigo-em-uso') { $('cp-insc-msg').textContent = 'Esse código de sala está em uso por outra pessoa. Crie outra sala.'; souDono = false; sala = ''; save(KEY_SALA, null); renderRetomar(); return; }
    }
    restaurar = !nova;
    phase = 'espera';
    view('espera');
    if (nova) publicar();
    await entrar();
    ouvir();
    marcarSala();
  }
  async function abrirComoConvidado(cod, convite) {
    souDono = false;
    sala = cod;
    minha = null;
    const meus = load(KEY_EU, {});
    meus[sala] = Object.assign({}, meus[sala], { convite });
    save(KEY_EU, meus);
    eu = null;
    phase = 'espera';
    view('espera');
    await entrar();
    ouvir();
    marcarSala();
  }
  function sairDaSala() {
    stopAnimation();
    clearInterval(regTimer);
    if (es) { es.close(); es = null; }
    sala = ''; souDono = false; eu = null; snap = null; current = null; minha = null; restaurar = false;
    coresCanal.clear();
    history.replaceState(history.state, '', location.pathname);
  }
  function renderRetomar() {
    const salva = load(KEY_SALA, null), box = $('cc-retomar');
    box.hidden = !(salva && salva.sala);
    if (box.hidden) return;
    const b = el('button', { type: 'button', class: 'btn btn-ghost', text: 'Voltar para a sala ' + salva.sala });
    b.addEventListener('click', () => {
      if (!(Live.saved().channel || '')) { $('cp-insc-msg').textContent = 'Conecte o chat da sua live primeiro (no alto da página).'; return; }
      minha = salva; abrirComoDono(false);
    });
    box.replaceChildren(el('small', { text: 'Sua sala de antes continua aberta enquanto o site não reiniciar.' }), b);
  }

  function start() {
    seg('opt-insc', [30, 60, 90, 120].map((n) => [n, n + ' s']), 'cp-insc', 60);
    seg('opt-grupos', [['animado', 'Todos animados'], ['rapido', 'Grupos só resultado']], 'cp-grupos', 'animado');
    // convite (?sala=…&convite=…): a chave sai do endereço (para não aparecer na live); a sala fica, para recarregar
    const u = new URL(location.href);
    const salaUrl = String(u.searchParams.get('sala') || '').toUpperCase(), conviteUrl = u.searchParams.get('convite') || '';
    if (conviteUrl) { u.searchParams.delete('convite'); history.replaceState(history.state, '', u.pathname + u.search); }
    const conviteSalvo = /^[A-Z0-9]{6}$/.test(salaUrl) ? (load(KEY_EU, {})[salaUrl] || {}).convite : '';
    const convite = conviteUrl || conviteSalvo || '';
    const salva = load(KEY_SALA, null);
    const souEuODono = salva && salva.sala === salaUrl;
    if (/^[A-Z0-9]{6}$/.test(salaUrl) && convite && !souEuODono) {
      $('cc-convite-info').textContent = 'Você recebeu um convite para a sala ' + salaUrl + '.';
      $('cc-entrar').hidden = false;
      $('cc-entrar').addEventListener('click', () => {
        if (!(Live.saved().channel || '')) { $('cp-insc-msg').textContent = 'Conecte o chat da sua live primeiro (no alto da página).'; return; }
        abrirComoConvidado(salaUrl, convite);
      });
    }
    renderRetomar();

    $('start').addEventListener('click', () => { if (multi()) sairDaSala(); openRegistration(); });
    $('cc-criar').addEventListener('click', criarSala);
    $('cc-abrir').addEventListener('click', openRegistration);
    $('cp-insc-close').addEventListener('click', closeRegistration);
    $('cp-insc-cancel').addEventListener('click', voltarAoComeco);
    $('cp-comecar').addEventListener('click', playNext);
    $('cp-sortear').addEventListener('click', () => { makeTeams(); renderTeams(); renderTopo(); publicar(); });
    $('cp-next').addEventListener('click', playNext);
    $('cp-skip').addEventListener('click', skip);
    // atalho: barra de espaço (ou N) aperta o botão do próximo jogo, quando ele está na tela
    Kit.secretKeys((k) => {
      if ((k !== ' ' && k !== 'n') || $('cp-next').hidden) return;
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
      $('cp-next').click();
      return true;
    });
    $('cc-tab-btn').addEventListener('click', () => mostrarTabela(!tabelaOn));
    $('cp-speed').replaceChildren(...[1, 2, 4].map((n) => {
      const b = el('button', { type: 'button', class: 'seg-btn', 'aria-pressed': String(n === speed), text: n + 'x' });
      b.addEventListener('click', () => { speed = n; try { localStorage.setItem('conteudinho:cp-speed', String(n)); } catch { /* */ } $('cp-speed').querySelectorAll('.seg-btn').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); mandarRelogio(); });
      return b;
    }));
    $('cp-nova').addEventListener('click', voltarAoComeco);
    $('cc-convidar').addEventListener('click', async () => {
      const link = location.origin + '/copa-do-chat?sala=' + sala + '&convite=' + encodeURIComponent(minha.convite);
      try { await navigator.clipboard.writeText(link); note('Convite copiado. Mande só para os streamers: quem tem o link entra na sala com o chat dele.'); }
      catch { prompt('Copie o convite:', link); }
    });
    $('cc-home').addEventListener('click', () => {
      const meio = ['inscricao', 'times', 'jogo'].includes(phase);
      if (!confirm(multi() ? (souDono ? 'Sair da sala? Ela continua aberta e dá para voltar pela tela inicial.' : 'Sair da sala?') : meio ? 'Voltar ao início? A Copa em andamento acaba.' : 'Voltar ao início?')) return;
      if (multi()) sairDaSala();
      stopAnimation();
      clearInterval(regTimer);
      phase = 'setup';
      renderRetomar();
      view('setup');
    });
    setInterval(mandarInscritos, 800);
    // canal "teste": todo mundo do chat de mentira se inscreve; no jogo, vira torcida (e de vez em quando pede ola e sinalizador)
    const GRITOS = ['VAAAMO', 'que jogo!', 'GOOOL', 'bora time', 'kkkkk', 'chuta!', 'juiz ladrão', 'uhhhh', 'pressão!'];
    Live.simulator(() => {
      if (phase !== 'jogo' || !current) return 'eu quero jogar';
      const r = Math.random();
      return r < 0.01 ? '!ola' : r < 0.016 ? '!bandeirao' : r < 0.021 ? '!vaia' : r < 0.027 ? '!rojão' : r < 0.04 ? '!sinalizador' : r < 0.12 ? 'vai ' + (Math.random() < 0.5 ? current.a : current.b).name : GRITOS[Math.floor(Math.random() * GRITOS.length)];
    });
    view('none');
    liveBar($('livebar'), onChat, onLiveChange, { semAtraso: true }); // sem palpite, o atraso não muda nada aqui
    // o dono recarregou a página: volta direto para a sala; o convidado, se já tinha entrado
    if (souEuODono) { minha = salva; abrirComoDono(false); }
    else if (/^[A-Z0-9]{6}$/.test(salaUrl) && conviteSalvo && (Live.saved().channel || '')) abrirComoConvidado(salaUrl, convite);
    window.__cp = {
      torcida: () => torcida, clima: () => clima, mapa: () => mapa, fas: () => fas, mostrarMapa: (m) => mostrarMapa(m || current, () => {}),
      state: () => ({ phase, teams, groups, bracket, queue, current, stats, inscritos, sala, souDono, eu, snap, fimMostrado, anim: anim ? anim.estado() : null }),
      chat: (m) => onChat(m), close: closeRegistration, skip, sim: (a, b, ko) => simulate({ a, b, ko }), serial,
      // só para teste: desenha a tela dos pênaltis com cobranças inventadas
      pens: (t, cur, n, tipo, semente) => { const m = current; const fake = { seed: semente || 7, id: 'teste', a: m.a, b: m.b, winner: m.a, kicks: Array.from({ length: 10 }, (_, j) => ({ k: j % 2, who: (j % 2 ? m.b : m.a).players[1 + ((j >> 1) % 4)], gk: (j % 2 ? m.a : m.b).players[0], goal: tipo ? tipo === 'gol' : j % 3 !== 2, saved: tipo ? tipo === 'defesa' : j % 3 === 2 })) }; stopAnimation(); const cv = $('cp-campo'); drawPens(cv.getContext('2d'), cv.width, cv.height, { m: fake, t, cur, n }, matchColors(m)); }
    };
  }
  return { start };
})();
