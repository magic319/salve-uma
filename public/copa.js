/*
 * Conteudinho — Copa do Chat: campeonato de futebol de 5 com os viewers.
 * 1) inscrição: quem mandar qualquer mensagem no período entra (com a foto da conta da Kick, se der);
 * 2) times de 5 (1 goleiro + 4 na linha) com atributos sorteados; quem sobra fica de reserva;
 * 3) fase de grupos (todos contra todos) e mata-mata (pênaltis se empatar);
 * 4) cada jogo é simulado lance a lance e animado no campinho;
 * 5) estatísticas: artilheiro, garçom, luva de ouro e craque; premiados ganham pontos no placar.
 */
window.Copa = (function () {
  const { $, el, shuffle, liveBar, Placar, placarPanel, setting, seg } = Kit;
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
  ].map(([name, file, color]) => ({ name, crest: '/escudos/' + file + '.png', color }));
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
  let phase = 'none', inscritos = new Map(), regTimer = null, regEnds = 0, teams = [], reserves = [], groups = [], bracket = [], stats = {}, queue = [], current = null, anim = null, speed = Number(localStorage.getItem('conteudinho:cp-speed')) || 2;
  const avatars = (() => { try { return new Map(Object.entries(JSON.parse(localStorage.getItem(AV_KEY) || '{}'))); } catch { return new Map(); } })();
  const images = new Map();

  const VIEWS = ['setup', 'inscricao', 'times', 'jogo', 'campeao'];
  const view = (name) => VIEWS.forEach((v) => { $(v).hidden = v !== name; });
  function onLiveChange(on) {
    if (!on && phase !== 'none' && phase !== 'setup') return;
    if (on) { if (phase === 'none') { phase = 'setup'; view('setup'); } } else { phase = 'none'; view('none'); }
  }

  // ---------- fotos dos viewers (canal da conta na Kick) ----------
  let fetching = false;
  const pending = [];
  function wantAvatar(slug) { if (slug && !avatars.has(slug) && !pending.includes(slug)) { pending.push(slug); pump(); } }
  async function pump() {
    if (fetching) return;
    fetching = true;
    while (pending.length) {
      const slug = pending.shift();
      try {
        const r = await fetch('https://kick.com/api/v2/channels/' + encodeURIComponent(slug), { headers: { Accept: 'application/json' } });
        const j = r.ok ? await r.json() : null;
        const pic = j && j.user && j.user.profile_pic;
        avatars.set(slug, typeof pic === 'string' && pic.startsWith('https://') ? pic : '');
      } catch { avatars.set(slug, ''); }
      try { localStorage.setItem(AV_KEY, JSON.stringify(Object.fromEntries([...avatars].slice(-500)))); } catch { /* cheio */ }
      refreshChip(slug);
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
  function openRegistration() {
    inscritos = new Map();
    phase = 'inscricao';
    view('inscricao');
    $('cp-inscritos').replaceChildren();
    const secs = Number(setting('cp-insc', 60));
    regEnds = Date.now() + secs * 1000;
    clearInterval(regTimer);
    regTimer = setInterval(regTick, 250);
    regTick();
    Live.simulator(() => 'eu quero jogar');
  }
  function regTick() {
    const left = Math.max(0, Math.ceil((regEnds - Date.now()) / 1000));
    $('cp-insc-timer').textContent = left + ' s';
    const n = inscritos.size;
    $('cp-insc-count').textContent = n + (n === 1 ? ' inscrito' : ' inscritos') + ' · ' + Math.floor(n / 5) + (Math.floor(n / 5) === 1 ? ' time' : ' times');
    $('cp-insc-close').disabled = n < 10;
    if (left <= 0) closeRegistration();
  }
  function onChat(msg) {
    if (phase !== 'inscricao' || !msg.user || inscritos.has(msg.user) || inscritos.size >= 160) return;
    const p = { user: msg.user, name: msg.name, slug: msg.slug || (Live.saved().channel === 'teste' ? '' : String(msg.name).toLowerCase().replace(/_/g, '-')) };
    inscritos.set(msg.user, p);
    $('cp-inscritos').append(el('span', { class: 'cp-chip', 'data-slug': p.slug || '' }, [avatarEl(p), el('span', { text: p.name })]));
    wantAvatar(p.slug);
  }
  function closeRegistration() {
    clearInterval(regTimer);
    Live.simulator(null);
    if (inscritos.size < 10) { $('cp-insc-msg').textContent = 'Precisa de pelo menos 10 pessoas (2 times). Abra a inscrição de novo.'; phase = 'setup'; view('setup'); return; }
    makeTeams();
    phase = 'times';
    renderTeams();
    view('times');
  }

  // ---------- times e cartinhas ----------
  const rnd = (a, b) => Math.round(a + Math.random() * (b - a));
  const attr = () => Math.max(40, Math.min(99, Math.round(66 + (Math.random() + Math.random() + Math.random() - 1.5) * 26)));
  function makeTeams() {
    const players = shuffle([...inscritos.values()]).map((p) => ({ ...p, fin: attr(), pas: attr(), def: attr(), vel: attr(), gk: attr() }));
    const nTeams = Math.min(32, Math.floor(players.length / 5));
    const clubs = shuffle(CLUBES.slice());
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
      // equilibra: soma dos gerais dos 5 = GERAL x 5 (sobe/desce 1 ponto em todos os atributos de um jogador por vez)
      for (let guard = 0; guard < 2000; guard++) {
        const diff = GERAL * 5 - squad.reduce((s, p) => s + p.ovr, 0);
        if (!diff) break;
        const d = Math.sign(diff);
        const can = squad.filter((p) => KEYS[p.pos].every((k) => (d > 0 ? p[k] < 99 : p[k] > 40)));
        const p = can.length ? can[Math.floor(Math.random() * can.length)] : squad[0];
        KEYS[p.pos].forEach((k) => { p[k] = Math.max(40, Math.min(99, p[k] + d)); });
        p.ovr = ovrOf(p);
      }
      const club = clubs[i % clubs.length];
      teams.push({ id: i, name: club.name, crest: club.crest, color: club.color, players: squad, ovr: Math.round(squad.reduce((s, p) => s + p.ovr, 0) / 5) });
    }
    reserves = players.slice(nTeams * 5);
    stats = {};
    players.forEach((p) => { stats[p.user] = { p, gols: 0, assist: 0, defesas: 0, sofridos: 0, jogos: 0, semSofrer: 0 }; });
    buildTournament();
  }
  function renderTeams() {
    $('cp-times-info').textContent = teams.length + ' times de 5 · ' + groups.length + (groups.length === 1 ? ' grupo' : ' grupos') + (reserves.length ? ' · ' + reserves.length + ' na reserva (' + reserves.map((p) => p.name).join(', ') + ')' : '');
    $('cp-times').replaceChildren(...teams.map((t) => el('div', { class: 'cp-team', style: '--tc:' + t.color }, [
      el('div', { class: 'cp-team-head' }, [el('img', { class: 'cp-crest-lg', src: t.crest, alt: '' }), el('strong', { text: t.name }), el('span', { class: 'cp-ovr', text: 'Geral ' + t.ovr })]),
      el('ol', { class: 'cp-cards' }, t.players.map((p) => el('li', { class: 'cp-card' }, [
        avatarEl(p, t.color),
        el('span', { class: 'cp-card-name' }, [el('strong', { text: p.name }), el('small', { text: p.pos === 'GOL' ? 'GOL ' + p.gk + ' · DEF ' + p.def : 'FIN ' + p.fin + ' · PAS ' + p.pas + ' · DEF ' + p.def + ' · VEL ' + p.vel })]),
        el('span', { class: 'cp-pos', text: p.pos + ' ' + p.ovr })
      ])))
    ])));
    renderGroups($('cp-grupos-pre'));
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
    // rodadas dos grupos (todos contra todos), intercalando os grupos
    const rounds = groups.map((gr) => roundRobin(gr.teams).map((r) => r.map(([a, b]) => ({ a, b, fase: 'Grupo ' + gr.name, group: gr }))));
    const maxR = Math.max(...rounds.map((r) => r.length));
    for (let r = 0; r < maxR; r++) rounds.forEach((gr) => (gr[r] || []).forEach((m) => queue.push(m)));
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
  const sorted = (gr) => Object.values(gr.table).sort((x, y) => y.pts - x.pts || (y.gp - y.gc) - (x.gp - x.gc) || y.gp - x.gp || Math.random() - 0.5);
  function nextKnockoutRound() {
    if (!bracket.length) {
      // classificados: 2 por grupo (1 grupo só: final entre os 2 primeiros)
      const firsts = groups.map((gr) => sorted(gr)[0].t), seconds = groups.map((gr) => sorted(gr)[1] ? sorted(gr)[1].t : null);
      const pairs = [];
      if (groups.length === 1) pairs.push([firsts[0], seconds[0]]);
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
    round.forEach((m) => { m.fase = fase; m.ko = true; queue.push(m); });
    return true;
  }

  // ---------- motor da partida (gera o lance a lance) ----------
  function simulate(m) {
    const T = [m.a, m.b];
    const ev = [];
    const score = [0, 0];
    let pos = Math.random() < 0.5 ? 0 : 1, holder = 3 + rnd(0, 1), p = 0.5, lastPasser = null;
    const field = (team) => [1, 2, 3, 4].map((k) => T[team].players[k]);
    const avg = (arr, k) => arr.reduce((s, x) => s + x[k], 0) / arr.length;
    const STEPS = 46;
    for (let s = 0; s < STEPS; s++) {
      const att = T[pos].players[holder], def = field(1 - pos), gk = T[1 - pos].players[0];
      const minute = Math.max(1, Math.round((s / STEPS) * 40));
      const shootZone = p >= 0.64;
      const r = Math.random();
      if (shootZone && r < 0.7) {
        // chute
        const onTarget = Math.random() < 0.6 + (att.fin - 60) / 160;
        if (!onTarget) { ev.push({ t: 'fora', team: pos, from: holder, p, minute, who: att }); pos = 1 - pos; holder = 0; p = 0.06; lastPasser = null; continue; }
        const goal = Math.random() < Math.max(0.25, Math.min(0.8, 0.52 + (att.fin - gk.gk) / 120));
        if (goal) {
          score[pos]++;
          ev.push({ t: 'gol', team: pos, from: holder, p, minute, who: att, assist: lastPasser != null ? T[pos].players[lastPasser] : null, score: score.slice() });
          stats[att.user].gols++;
          if (lastPasser != null) stats[T[pos].players[lastPasser].user].assist++;
          stats[gk.user].sofridos++;
          pos = 1 - pos; holder = 3 + rnd(0, 1); p = 0.5; lastPasser = null;
        } else {
          stats[gk.user].defesas++;
          ev.push({ t: 'defesa', team: pos, from: holder, p, minute, who: att, gk });
          pos = 1 - pos; holder = 0; p = 0.06; lastPasser = null;
        }
        continue;
      }
      if (r < (holder === 0 ? 1 : 0.62)) {
        // passe
        const mates = [1, 2, 3, 4].filter((k) => k !== holder);
        const to = holder === 0 ? (Math.random() < 0.6 ? rnd(1, 2) : rnd(3, 4)) : mates[Math.floor(Math.random() * mates.length)];
        const ok = Math.random() < Math.max(0.55, Math.min(0.92, 0.76 + (att.pas - avg(def, 'def')) / 220));
        if (ok) {
          const np = Math.min(0.95, p + (to >= 3 ? 0.12 + Math.random() * 0.16 : 0.03 + Math.random() * 0.08));
          ev.push({ t: 'passe', team: pos, from: holder, to, p: np, minute });
          lastPasser = holder; holder = to; p = np;
        } else {
          const thief = rnd(1, 4);
          ev.push({ t: 'corte', team: pos, from: holder, thiefTeam: 1 - pos, thief, p: 1 - p, minute, who: T[1 - pos].players[thief] });
          pos = 1 - pos; holder = thief; p = Math.max(0.1, 1 - p); lastPasser = null;
        }
      } else {
        // drible / avanço com a bola
        const marker = def[rnd(0, 3)];
        const ok = Math.random() < Math.max(0.35, Math.min(0.85, 0.6 + (att.vel - marker.def) / 180));
        if (ok) { const np = Math.min(0.95, p + 0.1 + Math.random() * 0.12); ev.push({ t: 'conduz', team: pos, from: holder, p: np, minute }); p = np; }
        else { const thief = T[1 - pos].players.indexOf(marker); ev.push({ t: 'desarme', team: pos, from: holder, thiefTeam: 1 - pos, thief, p: 1 - p, minute, who: marker }); pos = 1 - pos; holder = thief; p = Math.max(0.1, 1 - p); lastPasser = null; }
      }
    }
    m.score = score;
    // estatísticas de jogo
    [0, 1].forEach((k) => T[k].players.forEach((pl) => { stats[pl.user].jogos++; }));
    [0, 1].forEach((k) => { if (score[1 - k] === 0) stats[T[k].players[0].user].semSofrer++; });
    // mata-mata empatado: pênaltis
    if (m.ko && score[0] === score[1]) {
      // 5 cobranças para cada lado (acaba antes se um não alcança mais o outro); depois, alternadas até alguém errar
      const pen = [0, 0], kicks = [];
      for (let r = 0; r < 20; r++) {
        [0, 1].forEach((k) => {
          const shooter = T[k].players[1 + (r % 4)], g = T[1 - k].players[0];
          const goal = Math.random() < Math.max(0.55, Math.min(0.9, 0.75 + (shooter.fin - g.gk) / 200));
          if (goal) pen[k]++;
          kicks.push({ k, who: shooter, goal });
        });
        const left = Math.max(0, 4 - r);
        if (r < 4 ? (pen[0] > pen[1] + left || pen[1] > pen[0] + left) : pen[0] !== pen[1]) break;
      }
      if (pen[0] === pen[1]) pen[Math.random() < 0.5 ? 0 : 1]++;
      m.pens = pen; m.kicks = kicks;
    }
    m.winner = score[0] > score[1] ? m.a : score[1] > score[0] ? m.b : m.pens ? (m.pens[0] > m.pens[1] ? m.a : m.b) : null;
    m.events = ev;
    return m;
  }
  function applyResult(m) {
    if (m.group) {
      const A = m.group.table[m.a.id], B = m.group.table[m.b.id];
      A.j++; B.j++; A.gp += m.score[0]; A.gc += m.score[1]; B.gp += m.score[1]; B.gc += m.score[0];
      if (m.score[0] > m.score[1]) { A.v++; B.d++; A.pts += 3; } else if (m.score[1] > m.score[0]) { B.v++; A.d++; B.pts += 3; } else { A.e++; B.e++; A.pts++; B.pts++; }
    }
  }

  // ---------- jogo na tela ----------
  function playNext() {
    if (!queue.length && !nextKnockoutRound()) return finishCup();
    const m = queue.shift();
    current = simulate(m);
    phase = 'jogo';
    view('jogo');
    const animado = !m.group || setting('cp-grupos', 'animado') === 'animado';
    $('cp-fase').textContent = m.fase;
    $('cp-placar').replaceChildren(teamTag(m.a), el('b', { class: 'cp-gols', id: 'cp-gols', text: '0 x 0' }), teamTag(m.b));
    $('cp-relogio').textContent = "0'";
    $('cp-lances').replaceChildren();
    $('cp-next').hidden = true;
    $('cp-skip').hidden = !animado;
    $('cp-speed').hidden = !animado;
    renderSide();
    if (animado) startAnimation(m); else endMatch(true);
  }
  const teamTag = (t) => el('span', { class: 'cp-tag' }, [el('img', { class: 'cp-crest', src: t.crest, alt: '' }), el('span', { text: t.name })]);
  function lance(text, cls) { $('cp-lances').prepend(el('li', { class: cls || '', text })); }

  // posições base (fração do campo) do time que ataca para a direita: GOL, ZAG, ZAG, ATA, ATA
  const BASE = [[0.05, 0.5], [0.22, 0.3], [0.22, 0.68], [0.4, 0.4], [0.4, 0.76]];
  // duração de cada lance em ms (na velocidade 1x)
  const DUR = { passe: 640, conduz: 640, corte: 560, desarme: 560, fora: 900, defesa: 950, gol: 2300 };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const homeOf = (k, idx) => ({ x: k === 0 ? BASE[idx][0] : 1 - BASE[idx][0], y: k === 0 ? BASE[idx][1] : 1 - BASE[idx][1] });

  function startAnimation(m) {
    stopAnimation();
    const cv = $('cp-campo');
    const ctx = cv.getContext('2d');
    const W = cv.width, H = cv.height;
    const T = [m.a, m.b], COL = matchColors(m);
    const pl = [0, 1].map((k) => BASE.map((_, idx) => ({ ...homeOf(k, idx), vx: 0, vy: 0 })));
    let ball = { x: 0.5, y: 0.5 }, from = { x: 0.5, y: 0.5 }, holder = null, shotTo = null, i = -1;
    let clock = 0, evStart = 0, evDur = 0, lastReal = null, shown = [0, 0], resetDone = false;
    const fieldX = (team, p) => (team === 0 ? p : 1 - p);
    const ev = () => m.events[Math.max(0, i)] || {};
    // onde cada um quer estar: o bloco acompanha a bola; quem está com ela vai até o ponto do lance
    function target(k, idx, e) {
      const bx = e.p != null ? fieldX(e.thiefTeam != null ? e.thiefTeam : e.team, e.p) : 0.5;
      const poss = e.thiefTeam != null ? e.thiefTeam : (e.t === 'gol' || e.t === 'defesa' || e.t === 'fora') ? 1 - e.team : e.team;
      if (holder && holder[0] === k && holder[1] === idx && !shotTo) return { x: clamp(bx, 0.04, 0.96), y: clamp(pl[k][idx].y + (0.5 - pl[k][idx].y) * 0.3, 0.12, 0.88) };
      const h = homeOf(k, idx);
      if (idx === 0) {
        const yb = clamp(0.5 + (ball.y - 0.5) * 0.35, 0.4, 0.6);
        return { x: k === 0 ? 0.035 + Math.max(0, bx - 0.5) * 0.08 : 0.965 - Math.max(0, 0.5 - bx) * 0.08, y: yb };
      }
      let x = h.x + (bx - 0.5) * 0.45 + (poss === k ? (k === 0 ? 0.07 : -0.07) : 0);
      const y = h.y + (ball.y - h.y) * 0.22 + Math.sin(clock / 900 + idx * 1.7 + k * 3) * 0.02;
      return { x: clamp(x, 0.06, 0.94), y: clamp(y, 0.08, 0.92) };
    }
    function kickoff() {
      // depois do gol: todo mundo volta para o seu lado e a bola vai para o meio
      const nx = m.events[i + 1];
      [0, 1].forEach((k) => pl[k].forEach((p, idx) => { Object.assign(p, homeOf(k, idx), { vx: 0, vy: 0 }); p.x = k === 0 ? Math.min(p.x, 0.44) : Math.max(p.x, 0.56); }));
      if (nx) { const p = pl[nx.team][nx.from]; p.x = nx.team === 0 ? 0.48 : 0.52; p.y = 0.5; holder = [nx.team, nx.from]; }
      ball = { x: 0.5, y: 0.5 }; from = { x: 0.5, y: 0.5 }; shotTo = null;
    }
    function nextEvent() {
      i++;
      if (i >= m.events.length) { anim.done = true; return; }
      const e = m.events[i];
      evStart = clock; evDur = DUR[e.t] || 640; resetDone = false;
      from = { x: ball.x, y: ball.y }; shotTo = null;
      $('cp-relogio').textContent = e.minute + "'";
      if (e.t === 'passe') holder = [e.team, e.to];
      else if (e.t === 'corte' || e.t === 'desarme') holder = [e.thiefTeam, e.thief];
      else if (e.t === 'conduz') holder = [e.team, e.from];
      else {
        shotTo = { x: e.team === 0 ? (e.t === 'fora' ? 1.03 : 0.985) : (e.t === 'fora' ? -0.03 : 0.015), y: e.t === 'fora' ? (Math.random() < 0.5 ? 0.33 : 0.67) : 0.43 + Math.random() * 0.14 };
        holder = [e.team, e.from];
      }
      if (e.t === 'gol') {
        shown = e.score;
        lance("⚽ " + e.minute + "' GOL! " + e.who.name + ' (' + T[e.team].name + ')' + (e.assist ? ' · assistência de ' + e.assist.name : ''), 'gol');
        Kit.sfx('acerto');
      } else if (e.t === 'defesa') lance('🧤 ' + e.minute + "' " + e.gk.name + ' defende o chute de ' + e.who.name);
      else if (e.t === 'fora') lance('↗ ' + e.minute + "' " + e.who.name + ' chuta para fora');
    }
    const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
    function frame(now) {
      if (!anim || anim.stopped) return;
      const realDt = lastReal == null ? 16 : Math.min(50, now - lastReal);
      lastReal = now;
      if (!Kit.isPaused()) {
        const dt = realDt * speed;
        clock += dt;
        if (i < 0 || clock - evStart >= evDur) { if (!anim.done) nextEvent(); }
        const e = ev();
        const t = clamp((clock - evStart) / evDur, 0, 1);
        if (e.t === 'gol' && t > 0.55 && !resetDone) { resetDone = true; kickoff(); }
        // jogadores: correm até o alvo com velocidade máxima (nada de teleporte)
        const s = dt / 1000;
        [0, 1].forEach((k) => pl[k].forEach((p, idx) => {
          const tg = target(k, idx, e);
          const dx = tg.x - p.x, dy = (tg.y - p.y) * 0.56, d = Math.hypot(dx, dy) || 1e-6;
          const vmax = holder && holder[0] === k && holder[1] === idx ? 0.2 : 0.17;
          const want = Math.min(vmax, d * 2.2);
          p.vx += ((dx / d) * want - p.vx) * Math.min(1, s * 4);
          p.vy += ((dy / d) * want - p.vy) * Math.min(1, s * 4);
          p.x += p.vx * s; p.y += (p.vy / 0.56) * s;
        }));
        // bola: no pé de quem está com ela; no passe, viaja até quem recebe; no chute, vai para o gol
        const hp = holder ? pl[holder[0]][holder[1]] : ball;
        const foot = { x: hp.x + (holder && holder[0] === 0 ? 0.012 : -0.012), y: hp.y + 0.02 };
        if (shotTo && !(e.t === 'gol' && resetDone)) {
          const st = clamp(t / 0.35, 0, 1);
          if (t < 0.35) ball = { x: from.x + (shotTo.x - from.x) * ease(st), y: from.y + (shotTo.y - from.y) * ease(st) };
          else if (e.t !== 'gol' && t > 0.6) {
            // goleiro pega a bola (defesa) ou repõe (fora)
            const g = pl[1 - e.team][0], gt = clamp((t - 0.6) / 0.35, 0, 1);
            ball = { x: shotTo.x + (g.x - shotTo.x) * ease(gt), y: shotTo.y + (g.y - shotTo.y) * ease(gt) };
          }
        } else if (e.t === 'gol' && resetDone) ball = { x: 0.5, y: 0.5 };
        else {
          const travel = e.t === 'passe' ? 0.6 : e.t === 'conduz' ? 0.15 : 0.35;
          const bt = clamp(t / travel, 0, 1);
          ball = { x: from.x + (foot.x - from.x) * ease(bt), y: from.y + (foot.y - from.y) * ease(bt) };
        }
        $('cp-gols').textContent = shown[0] + ' x ' + shown[1];
        if (anim.done && clock - evStart >= evDur) { draw(ctx, W, H, T, COL, pl, ball, null); endMatch(false); return; }
      }
      const e = ev();
      draw(ctx, W, H, T, COL, pl, ball, e.t === 'gol' && clock - evStart < evDur ? { ev: e, t: (clock - evStart) / evDur } : null);
      anim.raf = requestAnimationFrame(frame);
    }
    anim = { stopped: false, done: false, raf: requestAnimationFrame(frame) };
  }
  function stopAnimation() { if (anim) { anim.stopped = true; cancelAnimationFrame(anim.raf); anim = null; } }

  function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h); }
  function draw(ctx, W, H, T, COL, pl, ball, goal) {
    // gramado
    const M = 26;
    for (let s = 0; s < 12; s++) { ctx.fillStyle = s % 2 ? '#2e8b47' : '#2a8042'; ctx.fillRect(s * W / 12, 0, W / 12 + 1, H); }
    const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.2, W / 2, H / 2, W * 0.7);
    vg.addColorStop(0, 'rgba(255,255,255,0.04)'); vg.addColorStop(1, 'rgba(0,0,0,0.22)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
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
      // trave
      ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.fillRect(dir > 0 ? x0 - 14 : x0, H * 0.42, 14, H * 0.16);
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.strokeRect(dir > 0 ? x0 - 14 : x0, H * 0.42, 14, H * 0.16);
      ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 2.5; ctx.fillStyle = 'rgba(255,255,255,.8)';
    });
    [[M, M, 0], [W - M, M, Math.PI / 2], [W - M, H - M, Math.PI], [M, H - M, Math.PI * 1.5]].forEach(([x, y, a]) => { ctx.beginPath(); ctx.arc(x, y, 12, a, a + Math.PI / 2); ctx.stroke(); });
    // escudos no gramado, bem apagados
    ctx.globalAlpha = 0.13;
    T.forEach((t, k) => { const im = crestImg(t); if (im) { const s = H * 0.3, r = im.naturalWidth / im.naturalHeight; ctx.drawImage(im, (k === 0 ? W * 0.25 : W * 0.75) - (s * r) / 2, H / 2 - s / 2, s * r, s); } });
    ctx.globalAlpha = 1;
    // jogadores (com a foto da conta, se tiver), de cima para baixo para sobrepor certo
    const R = Math.max(14, Math.min(24, W / 42));
    const all = [];
    [0, 1].forEach((k) => pl[k].forEach((pp, idx) => all.push([k, idx, pp])));
    all.sort((a, b) => a[2].y - b[2].y).forEach(([k, idx, pp]) => {
      const p = T[k].players[idx], col = COL[k];
      const x = pp.x * W, y = pp.y * H;
      ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath(); ctx.ellipse(x + 2, y + R * 0.95, R * 0.85, R * 0.3, 0, 0, Math.PI * 2); ctx.fill();
      ctx.save(); ctx.beginPath(); ctx.arc(x, y, R, 0, Math.PI * 2); ctx.closePath(); ctx.fillStyle = col; ctx.fill(); ctx.clip();
      const im = imgFor(p);
      if (im) ctx.drawImage(im, x - R, y - R, R * 2, R * 2);
      else { ctx.fillStyle = isLight(col) ? '#1c1c1c' : '#fff'; ctx.font = '700 ' + Math.round(R * 0.72) + 'px Inter, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(initials(p.name), x, y + 1); }
      ctx.restore();
      ctx.lineWidth = 3.5; ctx.strokeStyle = idx === 0 ? '#ffd60a' : col; ctx.beginPath(); ctx.arc(x, y, R, 0, Math.PI * 2); ctx.stroke();
      if (isLight(col) || idx === 0) { ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.beginPath(); ctx.arc(x, y, R + 2, 0, Math.PI * 2); ctx.stroke(); }
      const name = p.name.length > 12 ? p.name.slice(0, 11) + '…' : p.name;
      ctx.font = '600 ' + Math.round(R * 0.56) + 'px Inter, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const tw = ctx.measureText(name).width + 12, ty = y + R + 11;
      ctx.fillStyle = 'rgba(10,14,12,.6)'; rr(ctx, x - tw / 2, ty - 9, tw, 18, 9); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.fillText(name, x, ty + 0.5);
    });
    // bola
    const bx = ball.x * W, by = ball.y * H;
    ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(bx + 2, by + 7, 6.5, 2.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(bx, by, 6.5, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.lineWidth = 1.2; ctx.stroke();
    // GOL!
    if (goal) {
      const a = Math.min(1, goal.t * 6, (1 - goal.t) * 6);
      ctx.globalAlpha = a;
      ctx.fillStyle = 'rgba(8,10,9,.55)'; ctx.fillRect(0, 0, W, H);
      const cw = W * 0.46, ch = H * 0.34, cx = (W - cw) / 2, cy = (H - ch) / 2;
      ctx.fillStyle = 'rgba(255,255,255,.97)'; rr(ctx, cx, cy, cw, ch, 22); ctx.fill();
      const im = crestImg(T[goal.ev.team]);
      if (im) { const s = ch * 0.42, r = im.naturalWidth / im.naturalHeight; ctx.drawImage(im, W / 2 - (s * r) / 2, cy + ch * 0.08, s * r, s); }
      ctx.fillStyle = '#111'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '800 ' + Math.round(ch * 0.2) + 'px "Inter Tight", system-ui, sans-serif'; ctx.fillText('GOL!', W / 2, cy + ch * 0.64);
      ctx.fillStyle = '#555'; ctx.font = '600 ' + Math.round(ch * 0.1) + 'px Inter, system-ui, sans-serif'; ctx.fillText(goal.ev.who.name, W / 2, cy + ch * 0.84);
      ctx.globalAlpha = 1;
    }
  }

  function endMatch(quick) {
    stopAnimation();
    const m = current;
    applyResult(m);
    Kit.sfx('revela');
    $('cp-gols').textContent = m.score[0] + ' x ' + m.score[1] + (m.pens ? ' (pên. ' + m.pens[0] + ' x ' + m.pens[1] + ')' : '');
    $('cp-relogio').textContent = 'Fim';
    if (quick) m.events.filter((e) => e.t === 'gol').forEach((e) => lance('⚽ ' + e.minute + "' GOL! " + e.who.name + (e.assist ? ' · assistência de ' + e.assist.name : '')));
    if (m.pens) lance('🥅 Pênaltis: ' + m.kicks.map((k) => (k.goal ? '✓ ' : '✗ ') + k.who.name).join(' · '), 'gol');
    lance('🏁 Fim de jogo: ' + m.a.name + ' ' + m.score[0] + ' x ' + m.score[1] + ' ' + m.b.name + (m.winner && m.ko ? ' · ' + m.winner.name + ' avança' : ''), 'fim');
    if (quick) drawStatic(m);
    $('cp-skip').hidden = true;
    $('cp-speed').hidden = true;
    $('cp-next').hidden = false;
    $('cp-next').textContent = queue.length ? 'Próximo jogo →' : bracket.length && bracket[bracket.length - 1].length === 1 && bracket[bracket.length - 1][0] === m ? 'Ver o campeão 🏆' : 'Próxima fase →';
    renderSide();
  }
  function drawStatic(m) {
    const cv = $('cp-campo');
    const pl = [0, 1].map((k) => BASE.map((_, idx) => homeOf(k, idx)));
    draw(cv.getContext('2d'), cv.width, cv.height, [m.a, m.b], matchColors(m), pl, { x: 0.5, y: 0.5 }, null);
  }
  function skip() {
    if (!anim || !current) return;
    stopAnimation();
    $('cp-lances').replaceChildren();
    endMatch(true);
  }

  // ---------- tabela e estatísticas ----------
  function renderGroups(box) {
    box.replaceChildren(...groups.map((gr) => el('div', { class: 'cp-group' }, [
      el('strong', { text: 'Grupo ' + gr.name }),
      el('table', { class: 'cp-table' }, [
        el('thead', {}, [el('tr', {}, ['Time', 'P', 'J', 'V', 'E', 'D', 'SG'].map((h) => el('th', { text: h })))]),
        el('tbody', {}, sorted(gr).map((r, i) => el('tr', { class: i < 2 ? 'cl' : '' }, [
          el('td', {}, [teamTag(r.t)]), el('td', { text: String(r.pts) }), el('td', { text: String(r.j) }), el('td', { text: String(r.v) }), el('td', { text: String(r.e) }), el('td', { text: String(r.d) }), el('td', { text: String(r.gp - r.gc) })
        ])))
      ])
    ])));
  }
  const top = (key, n) => Object.values(stats).filter((s) => s[key] > 0).sort((a, b) => b[key] - a[key] || b.jogos - a.jogos).slice(0, n || 5);
  const luvas = (n) => Object.values(stats).filter((s) => s.p.pos === 'GOL' && s.jogos).sort((a, b) => (b.semSofrer * 3 + b.defesas) - (a.semSofrer * 3 + a.defesas) || a.sofridos - b.sofridos).slice(0, n || 5);
  const craque = () => Object.values(stats).filter((s) => s.jogos).sort((a, b) => (b.gols * 3 + b.assist * 2 + (b.p.pos === 'GOL' ? b.defesas * 0.6 + b.semSofrer * 2 : 0)) - (a.gols * 3 + a.assist * 2 + (a.p.pos === 'GOL' ? a.defesas * 0.6 + a.semSofrer * 2 : 0)))[0];
  function statList(title, rows, fmt) {
    return el('div', { class: 'cp-stat' }, [el('strong', { text: title }), rows.length ? el('ol', {}, rows.map((s) => el('li', {}, [avatarEl(s.p, teams[s.p.team] && teams[s.p.team].color), el('span', { text: s.p.name }), el('b', { text: fmt(s) })]))) : el('p', { class: 'note', text: 'Ninguém ainda.' })]);
  }
  function renderSide() {
    renderGroups($('cp-grupos'));
    $('cp-chave').replaceChildren(...bracket.map((round) => el('div', { class: 'cp-round' }, [el('strong', { text: round[0].fase }), ...round.map((m) => el('p', { class: 'cp-ko' + (m === current ? ' now' : '') }, [teamTag(m.a), el('b', { text: m.score ? m.score[0] + ' x ' + m.score[1] + (m.pens ? ' (' + m.pens[0] + 'x' + m.pens[1] + ')' : '') : 'x' }), teamTag(m.b)]))])));
    $('cp-stats').replaceChildren(
      statList('⚽ Artilharia', top('gols'), (s) => s.gols + (s.gols === 1 ? ' gol' : ' gols')),
      statList('🎯 Assistências', top('assist'), (s) => String(s.assist)),
      statList('🧤 Goleiros', luvas(), (s) => s.defesas + ' def. · ' + s.sofridos + ' sofr.')
    );
  }

  // ---------- campeão ----------
  function finishCup() {
    stopAnimation();
    phase = 'campeao';
    const final = bracket[bracket.length - 1][0];
    const champ = final.winner, vice = champ === final.a ? final.b : final.a;
    const art = top('gols', 1)[0], gar = top('assist', 1)[0], luva = luvas(1)[0], mvp = craque();
    $('cp-campeao-nome').replaceChildren(teamTag(champ));
    $('cp-campeao-elenco').replaceChildren(...champ.players.map((p) => el('span', { class: 'cp-chip' }, [avatarEl(p, champ.color), el('span', { text: p.name })])));
    $('cp-premios').replaceChildren(
      ...[['⚽ Artilheiro', art, art && art.gols + (art.gols === 1 ? ' gol' : ' gols')], ['🎯 Garçom', gar, gar && gar.assist + (gar.assist === 1 ? ' assistência' : ' assistências')], ['🧤 Luva de ouro', luva, luva && luva.defesas + ' defesas'], ['⭐ Craque da Copa', mvp, mvp && (mvp.p.pos === 'GOL' ? mvp.defesas + ' defesas · ' + mvp.sofridos + ' sofridos' : mvp.gols + ' gols · ' + mvp.assist + ' assist.')]]
        .filter(([, s]) => s).map(([t, s, info]) => el('div', { class: 'cp-premio' }, [el('small', { text: t }), avatarEl(s.p, teams[s.p.team].color), el('strong', { text: s.p.name }), el('span', { text: info })]))
    );
    // pontos no placar da live
    champ.players.forEach((p) => Placar.add(p.user, p.name, 20));
    vice.players.forEach((p) => Placar.add(p.user, p.name, 10));
    [art, gar, luva].forEach((s) => s && Placar.add(s.p.user, s.p.name, 10));
    if (mvp) Placar.add(mvp.p.user, mvp.p.name, 15);
    $('cp-campeao-info').textContent = 'Final: ' + final.a.name + ' ' + final.score[0] + ' x ' + final.score[1] + ' ' + final.b.name + (final.pens ? ' (pênaltis ' + final.pens[0] + ' x ' + final.pens[1] + ')' : '') + '. Vice: ' + vice.name + '. Campeões ganham 20 pontos no placar, vice 10, e os premiados mais 10 (craque 15).';
    Kit.sfx('revela');
    view('campeao');
    window.scrollTo(0, 0);
  }

  function start() {
    seg('opt-insc', [30, 60, 90, 120].map((n) => [n, n + ' s']), 'cp-insc', 60);
    seg('opt-grupos', [['animado', 'Todos animados'], ['rapido', 'Grupos só resultado']], 'cp-grupos', 'animado');
    $('start').addEventListener('click', openRegistration);
    $('cp-insc-close').addEventListener('click', closeRegistration);
    $('cp-insc-cancel').addEventListener('click', () => { clearInterval(regTimer); Live.simulator(null); phase = 'setup'; view('setup'); });
    $('cp-comecar').addEventListener('click', playNext);
    $('cp-sortear').addEventListener('click', () => { makeTeams(); renderTeams(); });
    $('cp-next').addEventListener('click', () => { window.scrollTo(0, 0); playNext(); });
    $('cp-skip').addEventListener('click', skip);
    $('cp-speed').replaceChildren(...[1, 2, 4].map((n) => {
      const b = el('button', { type: 'button', class: 'seg-btn', 'aria-pressed': String(n === speed), text: n + 'x' });
      b.addEventListener('click', () => { speed = n; try { localStorage.setItem('conteudinho:cp-speed', String(n)); } catch { /* */ } $('cp-speed').querySelectorAll('.seg-btn').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); });
      return b;
    }));
    $('cp-nova').addEventListener('click', () => { phase = 'setup'; view('setup'); });
    placarPanel($('placar'));
    view('none');
    liveBar($('livebar'), onChat, onLiveChange);
    window.__cp = { state: () => ({ phase, teams, groups, bracket, queue, current, stats, inscritos }), chat: (m) => onChat(m), close: closeRegistration, skip, sim: (a, b) => simulate({ a, b }).score };
  }
  return { start };
})();
