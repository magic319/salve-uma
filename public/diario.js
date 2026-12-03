/*
 * Conteudinho — Desafio do dia.
 * Cada canal tem o seu desafio por dia (sorteado a partir do nome do canal + data de Brasília), para
 * quem assiste a mais de um streamer não levar as respostas de uma live para a outra.
 * 10 rodadas variadas: bandeira, capital, escudo, estádio, frase, jogador do Brasileirão (foto),
 * preço e ano do futebol. Nas rodadas de nome cada pessoa tem 2 chutes (1º 15, 2º 12, 3º 10, depois 5);
 * nas de número vale o primeiro chute e pontua quem chega mais perto. O streamer joga junto.
 * O primeiro resultado do dia de cada canal vai para o ranking do dia (servidor).
 */
window.Diario = (function () {
  const { $, el, liveBar, Placar, placarPanel, norm, lev, answerVariants } = Kit;
  const ME = '__streamer__';
  const TYPE_PTS = [15, 12, 10];
  const MAX_TRIES = 2;
  const TIPOS = ['bandeira', 'escudo', 'frase', 'craque', 'preco', 'capital', 'estadio', 'bandeira', 'ano', 'craque'];
  const NOME_TIPO = { bandeira: 'Bandeira', capital: 'Capital', escudo: 'Escudo', estadio: 'Estádio', frase: 'Quem disse isso?', craque: 'Jogador do Brasileirão', preco: 'Quanto custa?', ano: 'Que ano foi?' };
  const BLUR = { escudo: 45, craque: 45, estadio: 8 };
  const STEPS = [[0.02, 10], [0.1, 8], [0.25, 5], [0.5, 3], [1, 1]];
  const SCALE = { '': 1, 'milhões': 1e6, 'bilhões': 1e9 };
  const CUR_NAME = { 'R$': 'reais', 'US$': 'dólares', '€': 'euros', '£': 'libras', BTC: 'bitcoins' };
  const yearPts = (d) => (d === 0 ? 10 : d === 1 ? 7 : d === 2 ? 5 : d === 3 ? 3 : d <= 5 ? 1 : 0);
  const mask = (t) => t.replace(/[\p{L}\p{N}]/gu, '_');
  const hoje = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
  const canal = () => ((window.Live && Live.saved().channel) || '').toLowerCase();

  let rounds = [], idx = 0, round = null, timer = null, scores = {}, me = { pts: 0, hits: 0 }, chatRounds = 0, dia = '', valeRanking = true, owners = {};

  const view = (name) => ['setup', 'play', 'final'].forEach((v) => { $(v).hidden = v !== name; });
  function onLiveChange(on) {
    if (!on && !$('play').hidden) return;
    if (on) { if ($('play').hidden && $('final').hidden) { view('setup'); renderSetup(); } } else view('none');
  }

  // ---------- sorteio do dia (o mesmo para o mesmo canal no mesmo dia) ----------
  function seedFrom(str) {
    let h = 1779033703 ^ str.length;
    for (let i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
    h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909);
    return (h ^ (h >>> 16)) >>> 0;
  }
  function rngFor(seed) {
    let a = seed;
    return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const CLUBE = { 'Atletico-MG': 'Atlético Mineiro', 'Atletico Paranaense': 'Athletico Paranaense', 'RB Bragantino': 'Red Bull Bragantino', 'Fortaleza EC': 'Fortaleza', 'Sport Recife': 'Sport', 'Vasco DA Gama': 'Vasco', 'Sao Paulo': 'São Paulo', 'Gremio': 'Grêmio', 'Vitoria': 'Vitória', 'Ceara': 'Ceará', 'Goias': 'Goiás' };
  const GRANDES = new Set(['Flamengo', 'Palmeiras', 'Corinthians', 'São Paulo', 'Santos', 'Vasco', 'Fluminense', 'Botafogo', 'Grêmio', 'Internacional', 'Cruzeiro', 'Atlético Mineiro']);
  const POS = { Goalkeeper: 'Goleiro', Defender: 'Defensor', Midfielder: 'Meio-campista', Attacker: 'Atacante' };

  // todos os itens possíveis de cada tipo (os de nome guardam o grupo para a checagem rigorosa)
  function pools() {
    const B = window.BRASILEIRAO || { jogadores: [], estadios: [] };
    const fam = PAISES.filter((p) => p.famous);
    const T = TIMES.concat(window.TIMES_DIFICEIS || []).filter((t) => window.ESCUDOS && ESCUDOS[t[0]]);
    const last = (n) => norm(n.replace(/^[A-ZÀ-Ý]\.\s+/, '')).split(' ').pop();
    const conta = {}; B.jogadores.forEach((p) => { const l = last(p.nome); conta[l] = (conta[l] || 0) + 1; });
    return {
      bandeira: fam.map((p) => ({ name: p.name, alt: p.alt.concat(p.en.replace(/^the /, '')), img: '/flags/' + p.code + '.png', ask: 'De que país é essa bandeira?', ctx: CONTINENTES[p.cont] })),
      capital: fam.filter((p) => p.capital).map((p) => ({ name: p.capital, alt: p.capAlt, img: '/flags/' + p.code + '.png', small: true, ask: p.name + ': qual é a capital?', ctx: 'Capital: ' + p.name })),
      escudo: T.map((t) => ({ name: t[0], alt: t[1] || [], img: ESCUDOS[t[0]].img, ask: 'De que time é esse escudo?', ctx: ESCUDOS[t[0]].br ? 'Futebol brasileiro' : 'Futebol internacional' })),
      estadio: (B.estadios || []).map((e) => ({ name: e.nome, alt: e.alt || [], img: e.foto, wide: true, ask: 'Que estádio é esse?', ctx: e.times.map((t) => CLUBE[t] || t).join(' e ') + ' · ' + String(e.cidade).split(',')[0] })),
      frase: FRASES.map((f) => ({ name: f[2], alt: f[3] || [], quote: f[1], ask: 'Quem disse isso?', ctx: f[4] })),
      craque: B.jogadores.filter((p) => GRANDES.has(CLUBE[p.time] || p.time)).map((p) => {
        const alt = []; const sem = p.nome.replace(/^[A-ZÀ-Ý]\.\s+/, '');
        if (sem !== p.nome) alt.push(sem);
        const ult = sem.split(' ').pop();
        if (ult !== sem && ult.length >= 4 && conta[last(p.nome)] === 1) alt.push(ult);
        const time = CLUBE[p.time] || p.time;
        return { name: p.nome, alt, img: p.foto, ask: 'Quem é esse jogador?', ctx: time + ' · ' + (POS[p.posicao] || p.posicao) + (p.numero ? ' · camisa ' + p.numero : '') };
      }),
      preco: PRECOS.slice(),
      ano: FATOS_FUTEBOL.concat(window.FATOS_FUTEBOL_DIFICEIS || [])
    };
  }
  function buildRounds() {
    const P = pools();
    // grupos para a checagem rigorosa (nome exato de outro item do mesmo tipo não vale)
    owners = {};
    Object.entries(P).forEach(([tipo, list]) => {
      if (tipo === 'preco' || tipo === 'ano') return;
      const m = owners[tipo] = new Map();
      list.forEach((it) => answerVariants(it.name, it.alt).forEach((v) => { if (!m.has(v)) m.set(v, new Set()); m.get(v).add(it.name); }));
    });
    const rng = rngFor(seedFrom(canal() + '|' + dia));
    const order = TIPOS.slice();
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    const used = {};
    return order.map((tipo) => {
      const list = P[tipo];
      let it, tries = 0;
      do { it = list[Math.floor(rng() * list.length)]; tries++; } while (used[tipo + JSON.stringify(it)] && tries < 50);
      used[tipo + JSON.stringify(it)] = true;
      return { tipo, it };
    });
  }

  // ---------- respostas ----------
  const FILL = /^(acho que (e |eh )?|eu acho que (e )?|e (o |a )?|eh (o |a )?|sera (que e )?|foi (o |a )?)/;
  const clean = (text) => { let g = norm(text); for (let i = 0; i < 2; i++) g = g.replace(FILL, ''); return g; };
  function isRight(text, r) {
    const g = clean(text);
    if (!g) return false;
    const m = owners[r.tipo];
    const o = m.get(g) || m.get(g.replace(/^(o|a|os|as)\s+/, ''));
    if (o) return o.has(r.it.name);
    return answerVariants(r.it.name, r.it.alt).some((v) => {
      const tol = v.length <= 6 ? 0 : v.length <= 12 ? 1 : 2;
      return tol && Math.abs(g.length - v.length) <= tol && lev(g, v) <= tol;
    });
  }
  // só conta como chute o nome de algo do mesmo tipo (conversa não gasta chute)
  const isGuess = (text, r) => { const g = clean(text); const m = owners[r.tipo]; return !!g && (m.has(g) || m.has(g.replace(/^(o|a|os|as)\s+/, ''))); };
  function parseValue(text, scale) {
    let t = String(text).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    t = t.replace(/r\$|us\$|u\$s|\$|€|£|reais|real|dolares|dolar|euros|euro|libras|libra|bitcoins|bitcoin|btc/g, '').replace(/\s+/g, '');
    const m = t.match(/^(\d[\d.,]*)(k|milhoes|milhao|mil|mi|mm|bilhoes|bilhao|bi)?$/);
    if (!m) return null;
    let s = m[1];
    const dots = (s.match(/\./g) || []).length, commas = (s.match(/,/g) || []).length;
    if (dots && commas) s = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
    else if (commas) s = commas > 1 ? s.replace(/,/g, '') : s.replace(',', '.');
    else if (dots) s = /^\d{1,3}(\.\d{3})+$/.test(s) ? s.replace(/\./g, '') : (dots > 1 ? null : s);
    if (s == null) return null;
    let n = parseFloat(s);
    if (!isFinite(n) || n <= 0) return null;
    const unit = SCALE[scale || ''];
    const suf = m[2] || '';
    const mult = /^(k|mil)$/.test(suf) ? 1e3 : /^(mi|mm|milh)/.test(suf) ? 1e6 : /^bi/.test(suf) ? 1e9 : 0;
    if (mult) n = n * mult / unit;
    else if (unit > 1 && n >= unit / 10) n = n / unit;
    return n;
  }
  function parseYear(text) {
    const t = String(text).trim();
    let m = t.match(/^(18[5-9]\d|19\d\d|20[0-3]\d)$/);
    if (m) return Number(m[1]);
    m = t.match(/^'?(\d{2})$/);
    if (m) { const n = Number(m[1]); return n <= 30 ? 2000 + n : 1900 + n; }
    return null;
  }
  const num = (n) => n.toLocaleString('pt-BR', { maximumFractionDigits: n < 10 ? 2 : n < 1000 ? 1 : 0 });
  function money(n, p) {
    const s = num(n) + (p.scale ? ' ' + (n < 2 && p.scale === 'milhões' ? 'milhão' : n < 2 && p.scale === 'bilhões' ? 'bilhão' : p.scale) : '');
    if (p.cur === 'BTC') return s + ' BTC';
    if (!p.scale && p.v % 1) return p.cur + ' ' + n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return p.cur + ' ' + s;
  }
  const numPts = (r, g) => {
    if (r.tipo === 'ano') return yearPts(Math.abs(g - r.it[0]));
    const e = Math.abs(g - r.it.v) / r.it.v; const s = STEPS.find(([max]) => e <= max + 1e-9); return s ? s[1] : 0;
  };
  const numText = (r, g) => (r.tipo === 'ano' ? String(g) : money(g, r.it));

  // ---------- tela inicial ----------
  async function renderSetup() {
    dia = hoje();
    const [y, m, d] = dia.split('-');
    $('d-hoje').textContent = 'Desafio de ' + d + '/' + m + ' · canal ' + (canal() || '—');
    $('d-status').textContent = 'Carregando o ranking de hoje…';
    const r = await loadRanking();
    const mine = r && r.ranking.find((x) => x.canal === canal());
    valeRanking = !mine && canal() !== 'teste';
    $('start').textContent = mine ? 'Jogar de novo (não vale para o ranking)' : 'Começar o desafio de hoje';
    $('d-status').textContent = mine ? 'Você já jogou hoje: ' + mine.pontos + ' pontos, ' + (r.ranking.indexOf(mine) + 1) + 'º lugar.' : canal() === 'teste' ? 'Com o chat de teste o resultado não vai para o ranking.' : 'Valem só os pontos da primeira vez que você jogar hoje.';
  }
  async function loadRanking(highlight) {
    try {
      const r = await (await fetch('/api/diario', { cache: 'no-store' })).json();
      renderRanking(r.ranking, highlight);
      return r;
    } catch { $('d-ranking').replaceChildren(el('li', { class: 'placar-empty', text: 'Não deu para carregar o ranking agora.' })); return null; }
  }
  function renderRanking(list, highlight) {
    const box = $('d-ranking');
    box.replaceChildren(...(list.length ? list.slice(0, 20).map((x, i) => el('li', { class: x.canal === (highlight || canal()) ? 'me' : '' }, [
      el('span', { class: 'placar-pos', text: i === 0 ? '👑' : String(i + 1) }),
      el('span', { class: 'placar-name', text: x.canal + (x.melhorNome ? ' · melhor do chat: ' + x.melhorNome : '') }),
      el('span', { class: 'placar-pts', text: x.pontos + ' pts' })
    ])) : [el('li', { class: 'placar-empty', text: 'Ninguém jogou o desafio de hoje ainda. Seja o primeiro!' })]));
  }

  // ---------- rodadas ----------
  function startGame() {
    dia = hoje();
    rounds = buildRounds();
    idx = 0; scores = {}; me = { pts: 0, hits: 0 }; chatRounds = 0;
    view('play');
    startRound();
  }
  function startRound() {
    clearInterval(timer);
    const r = rounds[idx];
    const nome = r.tipo !== 'preco' && r.tipo !== 'ano';
    const time = nome ? 25 : 20;
    round = Object.assign(r, { open: true, start: Kit.now(), endsAt: Kit.now() + time * 1000, time, nome, solved: new Map(), tries: new Map(), answers: new Map(), myTries: 0, mine: null, meCommit: null, meDone: false, hintAt: 0 });
    if (nome) round.hintAt = round.start + time * 500;
    $('d-progress').textContent = 'Rodada ' + (idx + 1) + ' de ' + rounds.length;
    $('d-fill').style.width = (idx / rounds.length * 100) + '%';
    $('d-tipo').textContent = NOME_TIPO[r.tipo];
    $('d-feed').replaceChildren();
    $('d-feed').hidden = Kit.hideHits();
    $('d-result').replaceChildren();
    const st = $('d-stage');
    if (r.tipo === 'frase') { st.className = 'n-stage n-frase'; st.replaceChildren(el('blockquote', { class: 'n-quote', text: '“' + r.it.quote + '”' })); }
    else if (r.tipo === 'preco') { st.className = 'n-stage n-frase'; st.replaceChildren(el('p', { class: 'n-quote', text: (r.it.emoji || '💰') + ' ' + r.it.q })); }
    else if (r.tipo === 'ano') { st.className = 'n-stage n-frase'; st.replaceChildren(el('p', { class: 'n-quote', text: r.it[1] })); }
    else if (r.tipo === 'bandeira' || r.tipo === 'capital') { st.className = 'g-stage g-' + (r.tipo === 'capital' ? 'capital' : 'bandeira'); st.replaceChildren(el('img', { src: r.it.img, alt: r.tipo === 'capital' ? 'Bandeira' : 'Bandeira de um país', class: 'g-flag' })); }
    else { st.className = 'n-stage n-escudo' + (r.tipo === 'craque' ? ' n-foto' : r.tipo === 'estadio' ? ' n-estadio' : ''); st.replaceChildren(el('img', { src: r.it.img, alt: 'Imagem da rodada', class: 'n-crest', id: 'd-img', style: 'filter: blur(' + BLUR[r.tipo] + 'px)' })); }
    // pergunta
    if (nome) {
      const mk = el('span', { class: 'q-mask', text: mask(r.it.name) }); mk.hidden = true;
      $('d-ask').replaceChildren(document.createTextNode(r.it.ask), mk, el('small', { class: 'q-hint', text: 'Cada pessoa tem 2 chutes · na metade do tempo aparecem os tracinhos' }));
    } else if (r.tipo === 'preco') {
      const unit = r.it.scale ? 'Responda em ' + r.it.scale + ' de ' + (CUR_NAME[r.it.cur] || r.it.cur) : 'Responda em ' + (CUR_NAME[r.it.cur] || r.it.cur);
      $('d-ask').replaceChildren(document.createTextNode('Quanto custa?'), el('small', { text: r.it.ref + ' · ' + unit + ' · vale o primeiro chute' }));
    } else $('d-ask').replaceChildren(document.createTextNode('Em que ano foi isso?'), el('small', { text: 'Vale o primeiro chute de cada um (ex.: 2002 ou só 02)' }));
    $('d-info').textContent = nome ? (Kit.hideHits() ? 'Quem acertou aparece só no fim da rodada.' : 'Ninguém acertou ainda.') : 'Chat: 0 respostas';
    renderForm();
    $('d-next').textContent = 'Revelar agora';
    Live.simulator(() => {
      if (!round || !round.open) return 'kkkk';
      if (Math.random() < 0.2) return ['kkkk', 'sei la', 'essa é difícil'][Math.floor(Math.random() * 3)];
      if (round.tipo === 'ano') return String(round.it[0] + Math.round((Math.random() - 0.5) * 6));
      if (round.tipo === 'preco') return num(round.it.v * Math.exp((Math.random() - 0.5) * 1.2));
      const names = [...owners[round.tipo].keys()];
      return Math.random() < 0.5 ? names[Math.floor(Math.random() * names.length)] : round.it.name.toLowerCase();
    });
    tick();
    timer = setInterval(tick, 200);
  }
  function renderForm() {
    const input = el('input', { type: 'text', class: 'live-input secret', id: 'd-mine', autocomplete: 'off', inputmode: round.nome ? 'text' : 'decimal', placeholder: round.nome ? 'Seu chute (2 chances)' : 'Seu chute', 'aria-label': 'Seu chute' });
    const go = el('button', { type: 'button', class: 'btn', text: 'Chutar' });
    const submit = () => {
      const v = input.value.trim();
      if (!round.open || !v) { input.focus(); return; }
      if (!round.nome) {
        const g = round.tipo === 'ano' ? parseYear(v) : parseValue(v, round.it.scale);
        if (g == null) { $('d-me').textContent = round.tipo === 'ano' ? 'Digite um ano, por exemplo 2002.' : 'Digite só o número, por exemplo 4500 ou 4,5 mil.'; return; }
        round.answers.set(ME, { name: 'Você', g });
        input.disabled = true; go.disabled = true;
        $('d-me').textContent = '🔒 Você chutou. Aparece na revelação.';
        return;
      }
      if (round.meCommit) return;
      round.myTries++;
      input.value = '';
      if (!isRight(v, round)) {
        if (round.myTries >= MAX_TRIES) { input.disabled = true; go.disabled = true; $('d-me').textContent = '✗ Errou os 2 chutes desta rodada.'; return; }
        $('d-me').textContent = '✗ Errou (chute ' + round.myTries + ' de 2). Chuta de novo!';
        input.focus();
        return;
      }
      input.disabled = true; go.disabled = true;
      const r = round;
      r.meCommit = () => {
        if (r.meDone) return;
        r.meDone = true; clearTimeout(r.meTimer);
        const pos = r.solved.size, pts = TYPE_PTS[pos] || 5;
        r.solved.set(ME, { name: 'Você', pts });
        me.pts += pts; me.hits++;
        if (round === r) { $('d-me').textContent = Kit.hideHits() ? '✓ Você acertou! A posição aparece no fim da rodada.' : '✓ Você acertou em ' + (pos + 1) + 'º! +' + pts; addFeed('Você', pts, pos + 1, true); }
      };
      if (Kit.delayMs()) { $('d-me').textContent = '✓ Acertou! Sua posição entra daqui a ' + Kit.delaySec().toLocaleString('pt-BR') + ' s (atraso da live).'; r.meTimer = setTimeout(r.meCommit, Kit.delayMs()); } else r.meCommit();
    };
    go.addEventListener('click', submit);
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
    $('d-form').replaceChildren(input, go);
    $('d-me').textContent = round.nome ? 'Você joga junto: 2 chutes, como o chat.' : 'Você joga junto: vale o primeiro chute, como no chat.';
  }
  function tick() {
    const t = Kit.now();
    const left = Math.max(0, Math.ceil((round.endsAt - t) / 1000));
    if (round.open) Kit.timerSound(left);
    $('d-timer').textContent = round.open ? Kit.timerText(left, left <= 0 && t < round.endsAt + Kit.delayMs()) : '';
    if (round.open && BLUR[round.tipo]) {
      const frac = Math.min(1, (t - round.start) / (round.time * 1000 * (round.tipo === 'estadio' ? 0.6 : 0.9)));
      const im = $('d-img'); if (im) im.style.filter = 'blur(' + (BLUR[round.tipo] * (1 - frac)).toFixed(1) + 'px)';
    }
    if (round.open && round.hintAt && t >= round.hintAt) {
      round.hintAt = 0;
      const mk = $('d-ask').querySelector('.q-mask'); if (mk) mk.hidden = false;
      const h = $('d-ask').querySelector('.q-hint'); if (h) { h.textContent = 'Dica: os tracinhos do nome'; h.classList.add('on'); }
    }
    if (round.open && t >= round.endsAt + Kit.delayMs()) reveal();
  }

  // ---------- chat ----------
  function addFeed(name, pts, n, mine) {
    if (n > 10 && !mine) return;
    const medal = n === 1 ? '🥇 ' : n === 2 ? '🥈 ' : n === 3 ? '🥉 ' : n + 'º ';
    $('d-feed').append(el('li', { class: mine ? 'me' : '', ...(mine ? {} : { 'data-nome': medal + name }) }, [el('span', { text: medal + (mine ? name : Kit.HIDDEN) }), el('span', { class: 'q-close-v', text: '+' + pts })]));
  }
  function award(user, name, pts) {
    if (!pts) return;
    if (user === ME) { me.pts += pts; me.hits++; return; }
    const s = scores[user] || (scores[user] = { name, pts: 0, hits: 0 });
    s.pts += pts; s.hits++; s.name = name;
    Placar.add(user, name, pts);
  }
  function onChat(msg) {
    if (!round || !round.open || !msg.user) return;
    if (!round.nome) {
      if (round.answers.has(msg.user)) return;
      const g = round.tipo === 'ano' ? parseYear(msg.text) : parseValue(msg.text, round.it.scale);
      if (g == null) return;
      round.answers.set(msg.user, { name: msg.name, g });
      const n = round.answers.size - (round.answers.has(ME) ? 1 : 0);
      $('d-info').textContent = 'Chat: ' + n + (n === 1 ? ' resposta' : ' respostas');
      return;
    }
    if (round.solved.has(msg.user)) return;
    const used = round.tries.get(msg.user) || 0;
    if (used >= MAX_TRIES) return;
    if (!isRight(msg.text, round)) { if (isGuess(msg.text, round)) round.tries.set(msg.user, used + 1); return; }
    const n = round.solved.size, pts = TYPE_PTS[n] || 5;
    round.solved.set(msg.user, { name: msg.name, pts });
    award(msg.user, msg.name, pts);
    if (!Kit.hideHits()) { Kit.sfx('acerto'); const c = round.solved.size - (round.solved.has(ME) ? 1 : 0); $('d-info').textContent = c + (c === 1 ? ' pessoa do chat acertou' : ' pessoas do chat acertaram'); }
    addFeed(msg.name, pts, n + 1, false);
  }

  function reveal() {
    if (!round.open) return;
    if (round.meCommit) round.meCommit();
    Kit.sfx('revela');
    Kit.revealNames();
    round.open = false;
    clearInterval(timer);
    $('d-timer').textContent = '';
    const im = $('d-img'); if (im) im.style.filter = 'none';
    const inp = $('d-mine'); if (inp) inp.disabled = true;
    if (round.nome) {
      const mine = round.solved.get(ME);
      const chatN = round.solved.size - (mine ? 1 : 0);
      if (chatN) chatRounds++;
      if (!mine) $('d-me').textContent = round.myTries ? '✗ Você não acertou essa.' : 'Você não chutou.';
      $('d-info').textContent = chatN ? chatN + (chatN === 1 ? ' pessoa do chat acertou.' : ' pessoas do chat acertaram.') : 'Ninguém do chat acertou.';
      $('d-ask').replaceChildren(el('span', { class: 'q-song', text: round.it.name }), el('small', { text: round.it.ctx || '' }));
    } else {
      // quem chegou mais perto; empate na distância: quem chutou antes
      const all = [...round.answers.entries()].map(([u, a]) => ({ u, name: a.name, g: a.g, pts: numPts(round, a.g), me: u === ME }));
      const dist = (a) => (round.tipo === 'ano' ? Math.abs(a.g - round.it[0]) : Math.abs(a.g - round.it.v) / round.it.v);
      all.sort((a, b) => dist(a) - dist(b));
      all.forEach((a) => award(a.u, a.name, a.pts));
      if (all.some((a) => !a.me && a.pts >= 7)) chatRounds++;
      const mine = all.find((a) => a.me);
      $('d-me').textContent = !mine ? 'Você não chutou.' : 'Você chutou ' + numText(round, mine.g) + (mine.pts ? ' · +' + mine.pts : ' · sem pontos');
      const top = all.slice(0, 10);
      if (mine && !top.includes(mine)) top.push(mine);
      const certo = round.tipo === 'ano' ? String(round.it[0]) : money(round.it.v, round.it);
      $('d-result').replaceChildren(
        el('div', { class: 'q-year-big', text: certo }),
        top.length ? el('ol', { class: 'q-close q-anos' }, top.map((a) => el('li', { class: a.me ? 'me' : '' }, [el('span', { text: (all.indexOf(a) + 1) + 'º ' + a.name }), el('span', { class: 'q-close-v', text: numText(round, a.g) + (a.pts ? ' · +' + a.pts : '') })]))) : null
      );
      $('d-info').textContent = all.length ? '' : 'Ninguém do chat respondeu.';
      $('d-ask').replaceChildren(document.createTextNode(round.tipo === 'ano' ? 'Foi em ' + round.it[0] : 'Custava ' + certo), el('small', { text: round.tipo === 'preco' ? round.it.ref : '' }));
    }
    $('d-next').textContent = idx === rounds.length - 1 ? 'Ver resultado →' : 'Próxima →';
  }
  function next() {
    if (round && round.open) return reveal();
    if (idx < rounds.length - 1) { idx++; startRound(); window.scrollTo(0, 0); } else finish();
  }

  async function finish() {
    clearInterval(timer);
    Live.simulator(null);
    Kit.rankingFinal($('f-title'), $('f-lede'), $('f-list'), scores, me, rounds.length, 'O chat acertou ' + chatRounds + ' de ' + rounds.length + ' rodadas.');
    view('final');
    window.scrollTo(0, 0);
    const best = Object.values(scores).sort((a, b) => b.pts - a.pts)[0];
    $('d-envio').textContent = valeRanking ? 'Enviando para o ranking de hoje…' : canal() === 'teste' ? 'Chat de teste: este resultado não vai para o ranking.' : 'Você já tinha jogado hoje: este resultado não vale para o ranking.';
    if (valeRanking) {
      try {
        const r = await (await fetch('/api/diario', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ canal: canal(), dia, pontos: me.pts, acertos: me.hits, chatAcertos: chatRounds, melhorNome: best ? best.name : null, melhorPts: best ? best.pts : null }) })).json();
        $('d-envio').textContent = r.contou ? '✓ Seu resultado entrou no ranking de hoje.' : r.erro ? 'Não entrou no ranking: ' + r.erro + '.' : 'Você já tinha um resultado hoje; vale o primeiro.';
        valeRanking = false;
      } catch { $('d-envio').textContent = 'Não deu para enviar ao ranking agora.'; }
    }
    const r = await loadRanking();
    if (r) $('d-ranking-final').replaceChildren(...[...$('d-ranking').children].map((li) => li.cloneNode(true)));
  }

  function start() {
    Kit.hitsOption();
    $('start').addEventListener('click', startGame);
    $('d-next').addEventListener('click', next);
    $('f-again').addEventListener('click', () => { view('setup'); renderSetup(); });
    placarPanel($('placar'));
    view('none');
    liveBar($('livebar'), onChat, onLiveChange);
    window.__dd = { rounds: () => rounds, round: () => round, chat: (m) => onChat(m), build: (c, d) => { const sv = dia; dia = d; const save = window.Live.saved; window.Live.saved = () => ({ channel: c }); const r = buildRounds(); window.Live.saved = save; dia = sv; return r; } };
  }
  return { start };
})();
