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
  // atributos perto do geral dos times: cada jogador ainda tem o seu ponto forte, mas sem 45 nem 98
const attr = () => Math.max(55, Math.min(95, Math.round(GERAL + (Math.random() + Math.random() + Math.random() - 1.5) * 12)));
  const SPREAD = 5; // o geral de cada jogador fica entre GERAL - 5 e GERAL + 5…
  const CRAQUE = 9, CRAQUE_CHANCE = 0.3; // …e em ~30% dos times um craque fica um pouco acima (até GERAL + 9)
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
    const tally = { posse: [0, 0], chutes: [0, 0], noGol: [0, 0], faltas: [0, 0], escanteios: [0, 0] };
    const nota = {};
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
        stats[att.user].gols++; bump(att, kind === 'falta' ? 1.6 : 1.3);
        if (assist) { stats[assist.user].assist++; bump(assist, 0.8); }
        stats[gk.user].sofridos++; bump(gk, -0.35);
        pos = 1 - pos; holder = 3 + rnd(0, 1); p = 0.5; lastPasser = null;
        return;
      }
      stats[gk.user].defesas++; bump(gk, pen ? 1 : 0.45);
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
    [0, 1].forEach((k) => T[k].players.forEach((pl) => { stats[pl.user].jogos++; }));
    [0, 1].forEach((k) => { if (score[1 - k] === 0) { stats[T[k].players[0].user].semSofrer++; bump(T[k].players[0], 0.5); } });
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
    all.forEach((pl) => { nota[pl.user] = Math.round(Math.max(3, Math.min(10, nota[pl.user])) * 10) / 10; stats[pl.user].notaSum += nota[pl.user]; });
    m.notas = nota;
    m.mvp = all.slice().sort((x, y) => nota[y.user] - nota[x.user])[0];
    stats[m.mvp.user].mvps++;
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
    $('cp-resumo').hidden = true;
    $('cp-next').hidden = true;
    $('cp-skip').hidden = !animado;
    $('cp-speed').hidden = !animado;
    renderSide();
    if (animado) startAnimation(m); else endMatch(true);
  }
  const teamTag = (t) => el('span', { class: 'cp-tag' }, [el('img', { class: 'cp-crest', src: t.crest, alt: '' }), el('span', { text: t.name })]);
  function lance(text, cls) { $('cp-lances').prepend(el('li', { class: cls || '', text })); }
  const goalTitle = (e) => (e.pen ? 'GOL de pênalti!' : e.kind === 'falta' ? 'GOL de falta!' : e.kind === 'cabeca' ? 'GOL de cabeça!' : 'GOL!');

  // posições base (fração do campo) do time que ataca para a direita: GOL, ZAG, ZAG, ATA, ATA
  const BASE = [[0.05, 0.5], [0.22, 0.3], [0.22, 0.68], [0.4, 0.4], [0.4, 0.76]];
  // duração de cada lance em ms (na velocidade 1x)
  const DUR = { passe: 640, conduz: 640, corte: 560, desarme: 560, fora: 900, trave: 1050, defesa: 950, gol: 2300, falta: 950, cobranca: 1400, escanteio: 1800, cruzamento: 820 };
  // pênaltis: cada cobrança tem a chamada (quem vai bater) e o resultado; não acelera tanto quanto o jogo
  const PEN_DUR = 3400, PEN_CALL = 0.5, PEN_END = 3200, INTRO = 1800;
  const penSpeed = () => Math.sqrt(speed); // 1x: 3,4 s por cobrança · 2x: 2,4 s · 4x: 1,7 s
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
  const SIGLAS = { 'Paris Saint-Germain': 'PSG', 'Atlético de Madrid': 'ATM', 'Borussia Dortmund': 'BVB', 'Inter de Milão': 'INT', 'Olympique de Marseille': 'OM', 'Steaua Bucareste': 'FCSB', 'Estrela Vermelha': 'EST', 'Manchester United': 'MUN', 'Bayer Leverkusen': 'B04', 'RB Leipzig': 'RBL', 'Schalke 04': 'S04', 'Shakhtar Donetsk': 'SHA', 'Club Brugge': 'BRU', 'Real Betis': 'BET', 'Athletic Bilbao': 'ATH', 'Nottingham Forest': 'NFO', 'Aston Villa': 'AVL', 'West Ham': 'WHU', 'Leicester City': 'LEI', 'Real Madrid': 'RMA', 'Manchester City': 'MCI', 'Bayern de Munique': 'FCB' };
  const sigla = (t) => SIGLAS[t.name] || t.name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase();

  function startAnimation(m) {
    stopAnimation();
    const cv = $('cp-campo');
    const ctx = cv.getContext('2d');
    const W = cv.width, H = cv.height;
    const T = [m.a, m.b], COL = matchColors(m);
    const pl = [0, 1].map((k) => BASE.map((_, idx) => ({ ...homeOf(k, idx), vx: 0, vy: 0 })));
    let ball = { x: 0.5, y: 0.5, z: 0 }, from = { x: 0.5, y: 0.5 }, holder = null, shotTo = null, i = -1, dive = 0.5;
    let clock = 0, evStart = 0, evDur = 0, lastReal = null, shown = [0, 0], minute = 0, returning = false;
    // resultado do chute (placar, cartaz de GOL e a linha embaixo do campo) só quando a bola chega: sem spoiler
    let impact = null;
    const GOAL_AT = 0.3, SHOT_AT = 0.38;
    const runImpact = () => { if (impact) { const f = impact; impact = null; f(); } };
    let setp = null, banner = null, foul = null, net = null, penIdx = -1, penStart = 0, penClock = 0, penShown = 0;
    const trail = [], confetti = [];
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
        shotTo = e.t === 'fora' ? { x: e.team === 0 ? 1.03 : -0.03, y: Math.random() < 0.5 ? 0.33 : 0.67 }
          : e.t === 'trave' ? { x: gx, y: Math.random() < 0.5 ? 0.42 : 0.58 }
            : { x: gx, y: 0.44 + Math.random() * 0.12 };
        holder = [e.team, e.from];
        dive = e.t === 'defesa' ? clamp(shotTo.y, 0.38, 0.62)
          : e.t === 'gol' ? (Math.random() < 0.45 ? 1 - shotTo.y : 0.5 + (shotTo.y - 0.5) * 0.45) // canto errado ou atrasado
            : 0.5 + (clamp(shotTo.y, 0.3, 0.7) - 0.5) * 0.4;
      }
      const min = e.minute + "' ";
      if (e.t === 'gol') {
        net = { side: e.team, start: clock + evDur * GOAL_AT };
        impact = () => {
          shown = e.score;
          burst(e.team);
          lance('⚽ ' + min + goalTitle(e) + ' ' + e.who.name + ' (' + T[e.team].name + ')' + (e.assist ? ' · assistência de ' + e.assist.name : ''), 'gol');
          Kit.sfx('acerto');
        };
        impact.at = clock + evDur * GOAL_AT;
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
        Kit.sfx('tick');
      } else if (e.t === 'cobranca' && e.direct) {
        const kk = T[e.team].players[e.from];
        show('COBRANÇA DE FALTA', kk.name + ' vai para a bola');
        lance('🎯 ' + min + kk.name + ' vai cobrar a falta direto no gol');
      } else if (e.t === 'escanteio') {
        show('ESCANTEIO', T[e.team].name);
        lance('🚩 ' + min + 'Escanteio para o ' + T[e.team].name + ', ' + T[e.team].players[e.from].name + ' vai cobrar');
        Kit.sfx('tick');
      } else if (e.t === 'corte' && e.cross) lance('🧱 ' + min + e.who.name + ' afasta o cruzamento');
    }
    // um erro num quadro não pode travar o jogo na tela: segue para o próximo quadro
    function frame(now) {
      try { step(now); } catch (err) { console.error(err); if (anim && !anim.stopped) anim.raf = requestAnimationFrame(frame); }
    }
    function step(now) {
      if (!anim || anim.stopped) return;
      const realDt = lastReal == null ? 16 : Math.min(50, now - lastReal);
      lastReal = now;
      if (!Kit.isPaused()) {
        const dt = realDt * speed;
        clock += dt;
        const s = dt / 1000;
        if (penIdx < 0) {
          if (clock >= INTRO && (i < 0 || clock - evStart >= evDur)) { if (!anim.done) nextEvent(); }
          if (impact && clock >= impact.at) runImpact();
          const e = ev();
          const t = clamp((clock - evStart) / (evDur || 1), 0, 1);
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
            else return finish();
          }
        } else {
          penClock += realDt * penSpeed();
          const el2 = penClock - penStart, kick = m.kicks[penIdx];
          // revela o resultado da cobrança atual
          if (kick && penShown <= penIdx && el2 >= PEN_DUR * PEN_CALL) {
            penShown = penIdx + 1;
            Kit.sfx(kick.goal ? 'acerto' : 'tick');
            const tm = (kick.k === 0 ? m.a : m.b).name;
            lance(kick.goal ? '✅ ' + kick.who.name + ' (' + tm + ') converte o pênalti' : kick.saved ? '🧤 ' + kick.gk.name + ' defende o pênalti de ' + kick.who.name + ' (' + tm + ')' : '❌ ' + kick.who.name + ' (' + tm + ') chuta o pênalti para fora', kick.goal ? 'gol' : '');
          }
          if (kick && el2 >= PEN_DUR) { penIdx++; penStart = penClock; }
          if (!kick && el2 >= PEN_END) return finish();
        }
        confetti.forEach((c) => { c.vy += 0.9 * s; c.vx *= 1 - s * 1.2; c.x += c.vx * s * 0.56; c.y += c.vy * s; c.r += c.vr * s; c.life -= s; });
        for (let n = confetti.length - 1; n >= 0; n--) if (confetti[n].life <= 0) confetti.splice(n, 1);
      }
      const e = ev();
      const bEl = banner ? clock - banner.start : 0;
      const nEl = net ? clock - net.start : -1;
      draw(ctx, W, H, {
        T, COL, pl, ball, trail, confetti, minute, shown,
        holder: penIdx < 0 && !shotTo && !returning ? holder : null,
        foul: foul && clock < foul.until ? foul : null,
        banner: banner && bEl < banner.dur ? { ...banner, a: clamp(Math.min(bEl / 150, (banner.dur - bEl) / 250), 0, 1) } : null,
        net: nEl > 0 && nEl < 700 ? { side: net.side, amt: Math.sin((nEl / 700) * Math.PI) } : null,
        goal: penIdx < 0 && e.t === 'gol' && clock - evStart >= evDur * GOAL_AT && clock - evStart < evDur ? { ev: e, t: (clock - evStart - evDur * GOAL_AT) / (evDur * (1 - GOAL_AT)) } : null,
        pens: penIdx >= 0 ? { m, n: penShown, cur: penIdx, t: (penClock - penStart) / PEN_DUR } : null
      });
      // antes de começar: os dois escudos, e a tela some revelando o campo
      if (clock < INTRO) overlayPre(ctx, W, H, m, clamp((INTRO - clock) / (INTRO * 0.3), 0, 1));
      anim.raf = requestAnimationFrame(frame);
    }
    function finish() { runImpact(); endMatch(false); }
    anim = { stopped: false, done: false, raf: requestAnimationFrame(frame) };
  }
  function stopAnimation() { if (anim) { anim.stopped = true; cancelAnimationFrame(anim.raf); anim = null; } }

  function rr(ctx, x, y, w, h, r) { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); }
  const FONT = (w, px, f) => w + ' ' + Math.round(px) + 'px ' + (f === 'd' ? '"Inter Tight", ' : 'Inter, ') + 'system-ui, sans-serif';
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
  }
  function draw(ctx, W, H, S) {
    const { T, COL, pl, ball } = S;
    pitch(ctx, W, H, T, S.net);
    const R = Math.max(14, Math.min(24, W / 42));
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
      ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath(); ctx.ellipse(x + 2, y + R * 0.95, R * 0.85, R * 0.3, 0, 0, Math.PI * 2); ctx.fill();
      avatarAt(ctx, p, col, x, y, R);
      ctx.lineWidth = 3.5; ctx.strokeStyle = idx === 0 ? '#ffd60a' : col; ctx.beginPath(); ctx.arc(x, y, R, 0, Math.PI * 2); ctx.stroke();
      if (isLight(col) || idx === 0) { ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.beginPath(); ctx.arc(x, y, R + 2, 0, Math.PI * 2); ctx.stroke(); }
      const name = p.name.length > 12 ? p.name.slice(0, 11) + '…' : p.name;
      ctx.font = FONT(600, R * 0.56); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const tw = ctx.measureText(name).width + 12, ty = y + R + 11;
      ctx.fillStyle = 'rgba(10,14,12,.6)'; rr(ctx, x - tw / 2, ty - 9, tw, 18, 9); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.fillText(name, x, ty + 0.5);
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
      ctx.fillStyle = 'rgba(8,10,9,.5)'; ctx.fillRect(0, 0, W, H);
      const cw = W * 0.42, ch = H * 0.36, cx = (W - cw) / 2, cy = (H - ch) / 2;
      ctx.fillStyle = 'rgba(255,255,255,.97)'; rr(ctx, cx, cy, cw, ch, 22); ctx.fill();
      crestAt(ctx, T[S.goal.ev.team], W / 2, cy + ch * 0.27, ch * 0.36);
      ctx.fillStyle = '#111'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = FONT(800, ch * 0.2, 'd'); ctx.fillText(goalTitle(S.goal.ev).toUpperCase(), W / 2, cy + ch * 0.63);
      ctx.fillStyle = '#555'; ctx.font = FONT(600, ch * 0.095); ctx.fillText(S.goal.ev.who.name + (S.goal.ev.assist ? ' · assist. ' + S.goal.ev.assist.name : ''), W / 2, cy + ch * 0.83);
      ctx.globalAlpha = 1;
    }
    if (S.pens) drawPens(ctx, W, H, S.pens, COL);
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
  // disputa de pênaltis: placar com as bolinhas e, embaixo, quem está batendo e o que aconteceu
  function drawPens(ctx, W, H, P, COL) {
    const { m, n, cur } = P, T = [m.a, m.b];
    ctx.fillStyle = 'rgba(8,10,9,.62)'; ctx.fillRect(0, 0, W, H);
    const cw = W * 0.66, ch = H * 0.8, cx = (W - cw) / 2, cy = (H - ch) / 2;
    ctx.fillStyle = 'rgba(255,255,255,.97)'; rr(ctx, cx, cy, cw, ch, 22); ctx.fill();
    const done = m.kicks.slice(0, n), sc = [0, 1].map((k) => done.filter((x) => x.k === k && x.goal).length);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = FONT(700, 15); ctx.fillStyle = '#6a7180'; ctx.fillText('DISPUTA DE PÊNALTIS', W / 2, cy + 28);
    ctx.font = FONT(800, 44, 'd'); ctx.fillStyle = '#111'; ctx.fillText(sc[0] + ' x ' + sc[1], W / 2, cy + 72);
    // 5 bolinhas; nas alternadas, aparecem só as que já começaram (o total entregaria o resultado)
    const per = Math.max(5, Math.ceil((Math.min(cur, m.kicks.length - 1) + 1) / 2));
    [0, 1].forEach((k) => {
      const ry = cy + 124 + k * 56;
      crestAt(ctx, T[k], cx + 44, ry, 34);
      ctx.font = FONT(700, 15); ctx.textAlign = 'left'; ctx.fillStyle = '#111'; ctx.fillText(T[k].name.length > 18 ? sigla(T[k]) : T[k].name, cx + 70, ry);
      const mine = m.kicks.map((x, j) => [x, j]).filter(([x]) => x.k === k);
      for (let j = 0; j < per; j++) {
        const dx = cx + cw - 40 - (per - 1 - j) * 34, kick = mine[j];
        const shownK = kick && kick[1] < n;
        ctx.beginPath(); ctx.arc(dx, ry, 12, 0, Math.PI * 2);
        if (shownK) { ctx.fillStyle = kick[0].goal ? '#22b14c' : '#e5484d'; ctx.fill(); ctx.fillStyle = '#fff'; ctx.font = FONT(800, 13); ctx.textAlign = 'center'; ctx.fillText(kick[0].goal ? '✓' : '✗', dx, ry + 1); }
        else { ctx.strokeStyle = kick && kick[1] === cur ? '#ffb400' : '#d5d9e0'; ctx.lineWidth = kick && kick[1] === cur ? 3 : 2; ctx.stroke(); }
      }
    });
    // embaixo: a cobrança da vez
    const by = cy + 218, bh = cy + ch - 18 - by;
    ctx.fillStyle = '#f2f4f7'; rr(ctx, cx + 24, by, cw - 48, bh, 16); ctx.fill();
    const mid = by + bh / 2, kick = m.kicks[cur];
    ctx.textAlign = 'center';
    if (!kick) {
      // acabou: quem venceu
      const wk = m.winner === m.a ? 0 : 1;
      crestAt(ctx, T[wk], W / 2, mid - 34, 56);
      ctx.font = FONT(800, 30, 'd'); ctx.fillStyle = '#111'; ctx.fillText(T[wk].name + ' vence nos pênaltis!', W / 2, mid + 26);
      return;
    }
    const tm = T[kick.k], shown = cur < n;
    avatarAt(ctx, kick.who, COL[kick.k], cx + 86, mid, 32);
    ctx.textAlign = 'left';
    ctx.font = FONT(600, 14); ctx.fillStyle = '#6a7180'; ctx.fillText((shown ? 'Cobrou' : 'Na cobrança') + ' · ' + (tm.name.length > 22 ? sigla(tm) : tm.name), cx + 132, mid - 20);
    ctx.font = FONT(800, 26, 'd'); ctx.fillStyle = '#111'; ctx.fillText(kick.who.name, cx + 132, mid + 12);
    ctx.textAlign = 'right';
    if (!shown) {
      // suspense: goleiro do outro lado e reticências piscando
      ctx.font = FONT(600, 14); ctx.fillStyle = '#6a7180'; ctx.fillText('no gol: ' + kick.gk.name, cx + cw - 48, mid - 20);
      for (let d = 0; d < 3; d++) {
        ctx.globalAlpha = 0.25 + 0.75 * Math.max(0, Math.sin(P.t * 9 - d * 0.9));
        ctx.fillStyle = '#9aa1ad'; ctx.beginPath(); ctx.arc(cx + cw - 48 - (2 - d) * 22 - 7, mid + 14, 7, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
    } else {
      const txt = kick.goal ? 'GOL!' : kick.saved ? 'DEFENDEU!' : 'PRA FORA!';
      ctx.font = FONT(800, 34, 'd'); ctx.fillStyle = kick.goal ? '#1f9d45' : '#d93a3f'; ctx.fillText(txt, cx + cw - 48, mid - 6);
      ctx.font = FONT(600, 14); ctx.fillStyle = '#6a7180'; ctx.fillText(kick.goal ? 'converteu' : kick.saved ? kick.gk.name + ' pegou' : 'perdeu o pênalti', cx + cw - 48, mid + 24);
    }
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
    ctx.restore();
  }
  // fim de jogo: placar e craque do jogo
  function drawEnd(m) {
    const cv = $('cp-campo'), ctx = cv.getContext('2d'), W = cv.width, H = cv.height, T = [m.a, m.b], COL = matchColors(m);
    const pl = [0, 1].map((k) => BASE.map((_, idx) => homeOf(k, idx)));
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
    applyResult(m);
    Kit.sfx('revela');
    $('cp-gols').textContent = m.score[0] + ' x ' + m.score[1] + (m.pens ? ' (pên. ' + m.pens[0] + ' x ' + m.pens[1] + ')' : '');
    $('cp-relogio').textContent = 'Fim';
    if (quick) m.events.filter((e) => e.t === 'gol').forEach((e) => lance('⚽ ' + e.minute + "' " + goalTitle(e) + ' ' + e.who.name + (e.assist ? ' · assistência de ' + e.assist.name : '')));
    if (m.pens && quick) lance('🥅 Pênaltis: ' + m.kicks.map((k) => (k.goal ? '✓ ' : '✗ ') + k.who.name).join(' · '), 'gol');
    lance('🏁 Fim de jogo: ' + m.a.name + ' ' + m.score[0] + ' x ' + m.score[1] + ' ' + m.b.name + (m.pens ? ' (pênaltis ' + m.pens[0] + ' x ' + m.pens[1] + ')' : '') + (m.winner && m.ko ? ' · ' + m.winner.name + ' avança' : ''), 'fim');
    drawEnd(m);
    renderResumo(m);
    $('cp-skip').hidden = true;
    $('cp-speed').hidden = true;
    $('cp-next').hidden = false;
    const nx = queue[0];
    $('cp-next').textContent = nx ? 'Próximo: ' + nx.a.name + ' x ' + nx.b.name + ' →' : bracket.length && bracket[bracket.length - 1].length === 1 && bracket[bracket.length - 1][0] === m ? 'Ver o campeão 🏆' : 'Próxima fase →';
    renderSide();
  }
  // estatísticas do jogo embaixo do campo
  function renderResumo(m) {
    const t = m.tally, tot = t.posse[0] + t.posse[1] || 1;
    const rows = [['Posse de bola', Math.round((t.posse[0] / tot) * 100) + '%', Math.round((t.posse[1] / tot) * 100) + '%', t.posse], ['Finalizações', t.chutes[0], t.chutes[1], t.chutes], ['No gol', t.noGol[0], t.noGol[1], t.noGol], ['Faltas', t.faltas[0], t.faltas[1], t.faltas], ['Escanteios', t.escanteios[0], t.escanteios[1], t.escanteios]];
    const notas = (team) => el('ol', { class: 'cp-notas' }, team.players.slice().sort((x, y) => m.notas[y.user] - m.notas[x.user]).map((p) => el('li', { class: p === m.mvp ? 'mvp' : '' }, [avatarEl(p, team.color), el('span', { text: p.name }), el('b', { text: m.notas[p.user].toFixed(1).replace('.', ',') })])));
    $('cp-resumo').replaceChildren(
      el('div', { class: 'cp-resumo-stats' }, rows.map(([label, a, b, raw]) => {
        const s = raw[0] + raw[1] || 1;
        return el('div', { class: 'cp-rs' }, [el('b', { text: String(a) }), el('span', { text: label }), el('b', { text: String(b) }),
          el('span', { class: 'cp-rs-bar' }, [el('i', { style: 'width:' + (raw[0] / s) * 100 + '%' }), el('i', { style: 'width:' + (raw[1] / s) * 100 + '%' })])]);
      })),
      el('div', { class: 'cp-resumo-notas' }, [el('div', {}, [teamTag(m.a), notas(m.a)]), el('div', {}, [teamTag(m.b), notas(m.b)])])
    );
    $('cp-resumo').hidden = false;
  }
  function drawStatic(m) { drawEnd(m); }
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
  const media = (s) => s.notaSum / s.jogos;
  const notaFmt = (v) => v.toFixed(1).replace('.', ',');
  const ranqueNotas = () => { const L = Object.values(stats).filter((x) => x.jogos); const maxJ = Math.max(0, ...L.map((x) => x.jogos)); return L.filter((x) => x.jogos >= Math.ceil(maxJ / 2)).sort((a, b) => media(b) - media(a) || b.mvps - a.mvps); };
  const craque = () => ranqueNotas()[0];
  function statList(title, rows, fmt) {
    return el('div', { class: 'cp-stat' }, [el('strong', { text: title }), rows.length ? el('ol', {}, rows.map((s) => el('li', {}, [avatarEl(s.p, teams[s.p.team] && teams[s.p.team].color), el('span', { text: s.p.name }), el('b', { text: fmt(s) })]))) : el('p', { class: 'note', text: 'Ninguém ainda.' })]);
  }
  function renderSide() {
    renderGroups($('cp-grupos'));
    $('cp-chave').replaceChildren(...bracket.map((round) => el('div', { class: 'cp-round' }, [el('strong', { text: round[0].fase }), ...round.map((m) => el('p', { class: 'cp-ko' + (m === current ? ' now' : '') }, [teamTag(m.a), el('b', { text: m.score ? m.score[0] + ' x ' + m.score[1] + (m.pens ? ' (' + m.pens[0] + 'x' + m.pens[1] + ')' : '') : 'x' }), teamTag(m.b)]))])));
    $('cp-stats').replaceChildren(
      statList('⚽ Artilharia', top('gols'), (s) => s.gols + (s.gols === 1 ? ' gol' : ' gols')),
      statList('🎯 Assistências', top('assist'), (s) => String(s.assist)),
      statList('🧤 Goleiros', luvas(), (s) => s.defesas + ' def. · ' + s.sofridos + ' sofr.'),
      statList('⭐ Melhores notas', ranqueNotas().slice(0, 5), (s) => notaFmt(media(s)) + (s.mvps ? ' · ' + s.mvps + '★' : ''))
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
      ...[['⚽ Artilheiro', art, art && art.gols + (art.gols === 1 ? ' gol' : ' gols')], ['🎯 Garçom', gar, gar && gar.assist + (gar.assist === 1 ? ' assistência' : ' assistências')], ['🧤 Luva de ouro', luva, luva && luva.defesas + ' defesas'], ['⭐ Craque da Copa', mvp, mvp && 'nota média ' + notaFmt(media(mvp)) + ' · ' + (mvp.p.pos === 'GOL' ? mvp.defesas + ' defesas' : mvp.gols + ' gols · ' + mvp.assist + ' assist.')]]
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
    liveBar($('livebar'), onChat, onLiveChange, { semAtraso: true }); // sem palpite, o atraso não muda nada aqui
    window.__cp = { state: () => ({ phase, teams, groups, bracket, queue, current, stats, inscritos }), chat: (m) => onChat(m), close: closeRegistration, skip, sim: (a, b, ko) => simulate({ a, b, ko }) };
  }
  return { start };
})();
