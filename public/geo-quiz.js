/*
 * Conteudinho — jogos de geografia com o chat:
 *   'bandeira'  Bandeiras      aparece a bandeira, chat digita o país
 *   'capital'   Capitais       aparece o país, chat digita a capital
 *   'foto'      Onde é isso?   imagem de rua do Mapillary (dá para girar e andar), chat digita o país
 * Modo "digitando" (padrão): várias tentativas, com tolerância a erro de digitação; pontos pela ordem
 * de quem acerta (15, 12, 10, depois 5). Modo "4 opções": chat manda 1 a 4, vale a primeira resposta,
 * 10 pontos + bônus 5/3/2 para os primeiros. O streamer joga junto, com a mesma regra e a mesma
 * pontuação do chat (entra na ordem de quem acertou), e aparece no ranking final como "Você".
 */
window.GeoQuiz = (function () {
  const { $, el, shuffle, liveBar, Placar, placarPanel, seg, setting, norm, lev, answerVariants } = Kit;
  const CONT = window.CONTINENTES;
  const TYPE_PTS = [15, 12, 10];
  const BONUS = [5, 3, 2];
  const TITLES = { bandeira: 'De que país é essa bandeira?', capital: 'Qual é a capital?', foto: 'Em que país é isso?' };
  const ME = '__streamer__'; // o streamer na lista de respostas
  const mask = (t) => t.replace(/[\p{L}\p{N}]/gu, '_');
  const flagUrl = (p) => '/flags/' + p.code + '.png';

  let mode, cfg, items = [], idx = 0, round = null, timer = null, scores = {}, me = { pts: 0, hits: 0 }, history = [], ownersOf, usedPhotos, viewerReady = null, failStreak = 0;

  const view = (name) => ['setup', 'play', 'final'].forEach((v) => { $(v).hidden = v !== name; });
  function onLiveChange(on) {
    if (!on && !$('play').hidden) return;
    if (on) { if ($('play').hidden && $('final').hidden) view('setup'); } else view('none');
  }

  // ---------- respostas ----------
  const field = () => (mode === 'capital' ? 'capital' : 'name');
  const variantsOf = (p) => (mode === 'capital' ? answerVariants(p.capital, p.capAlt) : answerVariants(p.name, p.alt, p.en.replace(/^the /, '')));
  const answerOf = (p) => (mode === 'capital' ? p.capital : p.name);
  // nome exato de qual(is) país(es)? Assim "Austria" não vale para Austrália e "Coreia do Norte" não vale para a do Sul.
  function buildOwners() {
    ownersOf = new Map();
    PAISES.forEach((p) => { if (!p[field()]) return; variantsOf(p).forEach((v) => { if (!ownersOf.has(v)) ownersOf.set(v, new Set()); ownersOf.get(v).add(p.code); }); });
  }
  const FILL = /^(acho que (e |eh )?|eu acho que (e )?|e (o |a )?|eh (o |a )?|sera (que e )?|capital (e |de )?)/;
  // Onde é isso?: cada pessoa tem 2 chutes por rodada. Só conta como chute uma mensagem que é o
  // nome de algum país (conversa no chat não gasta chute).
  const MAX_TRIES = 2;
  const limited = () => mode === 'foto';
  function isCountryGuess(text) {
    let g = norm(text);
    for (let i = 0; i < 2; i++) g = g.replace(FILL, '');
    return !!g && (ownersOf.has(g) || ownersOf.has(g.replace(/^(o|a|os|as)\s+/, '')));
  }
  function isRight(text, p, variants) {
    let g = norm(text);
    for (let i = 0; i < 2; i++) g = g.replace(FILL, '');
    if (!g) return false;
    const owners = ownersOf.get(g) || ownersOf.get(g.replace(/^(o|a|os|as)\s+/, ''));
    if (owners) return owners.has(p.code);
    return variants.some((v) => {
      // tolerância curta: até 6 letras tem que ser exato; 7 a 12, uma letra; 13 ou mais, duas
      const tol = v.length <= 6 ? 0 : v.length <= 12 ? 1 : 2;
      return tol && Math.abs(g.length - v.length) <= tol && lev(g, v) <= tol;
    });
  }

  // ---------- lista de países ----------
  function photosByCountry() {
    const m = {};
    // só panoramas 360°, que giram livremente
    (window.RUAS || []).forEach((f) => { if (f[2]) (m[f[0]] || (m[f[0]] = [])).push(f); });
    return m;
  }
  function poolFor(region, level) {
    const photos = mode === 'foto' ? photosByCountry() : null;
    return PAISES.filter((p) => (region === 'all' || p.cont === region) && (level === 'all' || p.famous) &&
      (mode !== 'capital' || p.capital) && (mode !== 'foto' || photos[p.code]));
  }
  // "Mais conhecidos / Todos" (Bandeiras e Capitais); o "Onde é isso?" usa todos os países com imagem
  function renderLevels() {
    if (!$('opt-level')) return;
    const region = setting('gq-region', 'all');
    const items = [['famous', 'Mais conhecidos', poolFor(region, 'famous').length < 6], ['all', 'Todos os países']];
    if (items[0][2] && setting('gq-level', 'famous') === 'famous') Kit.save('conteudinho:gq-level', 'all');
    seg('opt-level', items.map(([v, t, off]) => [v, t + ' (' + poolFor(region, v).length + ')', off]), 'gq-level', 'famous');
  }

  // região sem países suficientes (no "Onde é isso?", sem imagens) fica desativada
  function renderRegions() {
    const regions = Object.entries(CONT).map(([k, t]) => [k, t, poolFor(k, 'all').length < 4]);
    if (regions.some(([k, , off]) => off && k === setting('gq-region', 'all'))) Kit.save('conteudinho:gq-region', 'all');
    seg('opt-region', [['all', 'Mundo todo']].concat(regions), 'gq-region', 'all', renderLevels);
    renderLevels();
  }

  function startGame() {
    cfg = {
      style: setting('gq-style', 'digitar'), region: setting('gq-region', 'all'), level: $('opt-level') ? setting('gq-level', 'famous') : 'all',
      rounds: Number(setting('gq-rounds', 10)), time: Number(setting(mode === 'foto' ? 'gq-time-foto' : 'gq-time', mode === 'foto' ? 30 : 20))
    };
    let pool = poolFor(cfg.region, cfg.level);
    if (pool.length < 4) pool = poolFor(cfg.region, 'all');
    if (pool.length < 4) pool = poolFor('all', 'all');
    // não repete o que já saiu nesta sessão
    items = Kit.fresh('geo-' + mode, pool, cfg.rounds, (p) => p.code);
    usedPhotos = new Set();
    idx = 0; scores = {}; me = { pts: 0, hits: 0 }; history = [];
    buildOwners();
    view('play');
    startRound();
  }

  function pickPhoto(p) {
    const all = photosByCountry()[p.code] || [];
    const fresh = all.filter((f) => !usedPhotos.has(f[1]));
    const f = shuffle((fresh.length ? fresh : all).slice())[0];
    if (f) usedPhotos.add(f[1]);
    return f;
  }

  function distractors(p) {
    const others = PAISES.filter((x) => x.code !== p.code && x[field()] && !variantsOf(x).some((v) => variantsOf(p).includes(v)));
    const near = shuffle(others.filter((x) => x.cont === p.cont && (!p.famous || x.famous || Math.random() < 0.3)));
    const pick = near.slice(0, 3);
    return pick.length === 3 ? pick : pick.concat(shuffle(others.filter((x) => !pick.includes(x))).slice(0, 3 - pick.length));
  }

  function startRound() {
    clearInterval(timer);
    const p = items[idx];
    const typing = cfg.style === 'digitar';
    round = { chatTries: new Map(), p, open: true, endsAt: Kit.now() + cfg.time * 1000, mine: null, answers: new Map(), order: [], solved: new Map(), variants: variantsOf(p) };
    if (typing) round.hintAt = Kit.now() + cfg.time * 500;
    else { round.options = shuffle([p, ...distractors(p)]); round.correct = round.options.indexOf(p); }
    $('g-progress').textContent = 'Rodada ' + (idx + 1) + ' de ' + items.length;
    $('g-fill').style.width = (idx / items.length * 100) + '%';
    renderStage();
    const ask = [document.createTextNode(TITLES[mode])];
    if (mode === 'capital') ask.splice(0, 1, document.createTextNode(p.name + ': qual é a capital?'));
    // começa sem nada; a dica da metade do tempo é mostrar os tracinhos do nome, como na forca
    if (typing) {
      const m = el('span', { class: 'q-mask', text: mask(answerOf(p)) });
      m.hidden = true;
      ask.push(m, el('small', { class: 'q-hint', text: 'Na metade do tempo aparecem os tracinhos do nome' }));
    }
    $('g-ask').replaceChildren(...ask);
    renderAnswers(typing);
    $('g-me').textContent = typing ? (limited() ? 'Você joga junto: são 2 chutes por rodada, como o chat.' : 'Você joga junto: chute quantas vezes quiser.') : 'Você joga junto: aperte 1, 2, 3 ou 4 no teclado (o chat não vê a tecla; clicando, vê o mouse). Vale a ordem de quem responde.';
    $('g-info').textContent = typing ? ((limited() ? 'Cada pessoa tem 2 chutes. ' : '') + (Kit.hideHits() ? 'Quem acertou aparece só no fim da rodada.' : 'Ninguém acertou ainda.')) : 'Chat: 0 respostas';
    $('g-next').textContent = 'Revelar agora';
    $('g-skip').hidden = mode !== 'foto';
    // chat de teste
    Live.simulator(typing
      ? () => {
        const r = Math.random();
        if (r < 0.2) return ['kkkk', 'sei la', 'essa é fácil', 'nunca vi'][Math.floor(Math.random() * 4)];
        if (r < 0.55) return answerOf(shuffle(PAISES.filter((x) => x[field()] && x.cont === p.cont))[0]);
        const t = answerOf(p).toLowerCase();
        return Math.random() < 0.6 ? t : t.slice(0, -1);
      }
      : () => (Math.random() < 0.15 ? 'kkkk' : String(Math.random() < 0.5 ? round.correct + 1 : 1 + Math.floor(Math.random() * 4))));
    tick();
    timer = setInterval(tick, 250);
    // deixa a próxima imagem carregando
    const nx = items[idx + 1];
    if (nx && mode !== 'foto') new Image().src = flagUrl(nx);
  }

  function renderStage() {
    const p = round.p;
    const st = $('g-stage');
    st.className = 'g-stage g-' + mode;
    $('g-credit').replaceChildren();
    if (mode === 'foto') {
      const f = round.photo = pickPhoto(p);
      st.querySelectorAll('.g-badge').forEach((n) => n.remove());
      $('g-credit').textContent = 'Imagem de rua: Mapillary · arraste para olhar em volta e use as setas para andar';
      streetViewer()
        .then((v) => v.moveTo(f[1]))
        .then(() => { failStreak = 0; })
        .catch((err) => {
          if (round.p !== p || !round.open) return;
          if (err && err.message === 'sem chave') { st.replaceChildren(el('p', { class: 'g-nokey', text: 'O visualizador de ruas não está configurado (falta a chave do Mapillary no servidor).' })); return; }
          // imagem que sumiu do Mapillary: troca de país sozinho (sem entrar em loop)
          if (++failStreak <= 5) skipPhoto();
          else $('g-credit').textContent = 'Não deu para carregar as imagens de rua agora. Tente "Pular" ou recarregue a página.';
        });
    } else {
      st.replaceChildren(el('img', { src: flagUrl(p), alt: mode === 'bandeira' ? 'Bandeira de um país' : 'Bandeira de ' + p.name, class: 'g-flag' }));
    }
  }
  // visualizador do Mapillary: criado uma vez e reaproveitado entre as rodadas
  function streetViewer() {
    if (viewerReady) return viewerReady;
    viewerReady = fetch('/api/config').then((r) => r.json()).then((conf) => {
      if (!conf.mapillaryToken || !window.mapillary) throw new Error('sem chave');
      const box = el('div', { class: 'g-street' });
      $('g-stage').replaceChildren(box);
      return new mapillary.Viewer({ accessToken: conf.mapillaryToken, container: box, component: { cover: false, bearing: false } });
    });
    viewerReady.catch(() => { viewerReady = null; });
    return viewerReady;
  }
  // imagem ruim (ou que não carregou): troca por outra de outro país, sem gastar a rodada
  function skipPhoto() {
    if (!round || !round.open || mode !== 'foto') return;
    const used = new Set(items.map((x) => x.code));
    const pool = poolFor(cfg.region, cfg.level).filter((x) => !used.has(x.code));
    const alt = shuffle((pool.length ? pool : poolFor(cfg.region, cfg.level)).slice())[0];
    items[idx] = alt;
    startRound();
  }

  function tick() {
    const left = Math.max(0, Math.ceil((round.endsAt - Kit.now()) / 1000));
    if (round.open) Kit.timerSound(left);
    const waiting = left <= 0 && Kit.now() < round.endsAt + Kit.delayMs();
    $('g-timer').textContent = round.open ? Kit.timerText(left, waiting) : '';
    if (round.open && round.hintAt && Kit.now() >= round.hintAt) {
      round.hintAt = 0;
      const h = $('g-ask').querySelector('.q-hint');
      const m = $('g-ask').querySelector('.q-mask');
      if (m) m.hidden = false;
      if (h) { h.textContent = 'Dica: os tracinhos do nome'; h.classList.add('on'); }
    }
    if (round.open && Kit.now() >= round.endsAt + Kit.delayMs()) reveal();
  }

  function renderAnswers(typing) {
    const box = $('g-options');
    if (typing) {
      box.className = 'q-year';
      const input = el('input', { type: 'text', placeholder: mode === 'capital' ? 'Seu chute: a capital' : 'Seu chute: o país', class: 'live-input secret', id: 'g-mine', autocomplete: 'off', 'aria-label': 'Seu chute' });
      const lock = el('button', { type: 'button', class: 'btn', text: 'Chutar' });
      const doGuess = () => {
        const v = input.value.trim();
        if (!round.open || round.meCommit || !v) { input.focus(); return; }
        round.tries = (round.tries || 0) + 1;
        input.value = '';
        if (!isRight(v, round.p, round.variants)) {
          if (limited() && round.tries >= MAX_TRIES) { input.disabled = true; lock.disabled = true; $('g-me').textContent = '✗ Errou os ' + MAX_TRIES + ' chutes desta rodada.'; return; }
          $('g-me').textContent = '✗ Errou (chute ' + round.tries + (limited() ? ' de ' + MAX_TRIES : '') + '). Chuta de novo!';
          input.focus();
          return;
        }
        input.disabled = true; lock.disabled = true;
        const r = round;
        r.meCommit = () => {
          if (r.meDone) return;
          r.meDone = true; clearTimeout(r.meTimer);
          const pos = r.solved.size;
          const pts = TYPE_PTS[pos] || 5;
          r.solved.set(ME, { name: 'Você', pts });
          award(ME, 'Você', pts);
          if (round === r) { $('g-me').textContent = Kit.hideHits() ? '✓ Você acertou! A posição aparece no fim da rodada.' : '✓ Você acertou em ' + (pos + 1) + 'º! +' + pts; addFeed('Você', pts, pos + 1, true); }
        };
        if (Kit.delayMs()) { $('g-me').textContent = '✓ Acertou! Sua posição entra daqui a ' + Kit.delaySec().toLocaleString('pt-BR') + ' s (atraso da live).'; r.meTimer = setTimeout(r.meCommit, Kit.delayMs()); } else r.meCommit();
      };
      lock.addEventListener('click', doGuess);
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') doGuess(); });
      box.replaceChildren(el('div', { class: 'q-year-form' }, [input, lock]), el('ol', { class: 'q-close q-feed', id: 'g-feed', ...(Kit.hideHits() ? { hidden: '' } : {}) }));
    } else {
      box.className = 'q-options';
      box.replaceChildren(...round.options.map((x, i) => {
        const b = el('button', { type: 'button', class: 'q-opt', 'data-i': String(i) }, [
          el('span', { class: 'q-num', text: String(i + 1) }),
          el('span', { class: 'q-txt' }, [el('strong', { text: answerOf(x) })]),
          el('span', { class: 'q-bar' }, [el('span')]),
          el('span', { class: 'q-pct' })
        ]);
        b.addEventListener('click', () => {
          if (!round.open || round.mine != null) return;
          round.mine = i;
          round.answers.set(ME, { name: 'Você', v: i, at: Kit.now() + Kit.delayMs() }); // conta com o atraso da live
          round.order.push(ME);
          $('g-me').textContent = '🔒 Você respondeu. Aparece na revelação.';
        });
        return b;
      }));
    }
  }

  // ---------- chat ----------
  function addFeed(name, pts, n, mine) {
    if (n > 10 && !mine) return;
    // o nick só aparece na revelação (o "Você" do streamer aparece na hora)
    $('g-feed').append(el('li', { class: mine ? 'me' : '', ...(mine ? {} : { 'data-nome': (n === 1 ? '🥇 ' : n === 2 ? '🥈 ' : n === 3 ? '🥉 ' : n + 'º ') + name }) }, [el('span', { text: (n === 1 ? '🥇 ' : n === 2 ? '🥈 ' : n === 3 ? '🥉 ' : n + 'º ') + (mine ? name : Kit.HIDDEN) }), el('span', { class: 'q-close-v', text: '+' + pts })]));
  }
  function award(user, name, pts) {
    if (user === ME) { me.pts += pts; me.hits += 1; return; }
    const s = scores[user] || (scores[user] = { name, pts: 0, hits: 0 });
    s.pts += pts; s.hits += 1; s.name = name;
    Placar.add(user, name, pts);
  }
  function onChat(msg) {
    if (!round || !round.open || !msg.user) return;
    if (cfg.style === 'digitar') {
      if (round.solved.has(msg.user)) return;
      if (limited()) {
        const used = round.chatTries.get(msg.user) || 0;
        if (used >= MAX_TRIES) return; // já gastou os 2 chutes
        if (!isRight(msg.text, round.p, round.variants)) { if (isCountryGuess(msg.text)) round.chatTries.set(msg.user, used + 1); return; }
      } else if (!isRight(msg.text, round.p, round.variants)) return;
      const pts = TYPE_PTS[round.solved.size] || 5;
      round.solved.set(msg.user, { name: msg.name, pts });
      award(msg.user, msg.name, pts);
      if (!Kit.hideHits()) Kit.sfx('acerto');
      const n = round.solved.size;
      const chatN = n - (round.solved.has(ME) ? 1 : 0);
      if (!Kit.hideHits()) $('g-info').textContent = chatN + (chatN === 1 ? ' pessoa do chat acertou' : ' pessoas do chat acertaram');
      addFeed(msg.name, pts, n, false);
      return;
    }
    if (round.answers.has(msg.user)) return;
    const m = String(msg.text).trim().match(/^#?([1-4])$/);
    if (!m) return;
    round.answers.set(msg.user, { name: msg.name, v: Number(m[1]) - 1, at: Kit.now() });
    round.order.push(msg.user);
    $('g-info').textContent = 'Chat: ' + round.answers.size + (round.answers.size === 1 ? ' resposta' : ' respostas');
  }

  function reveal() {
    if (!round.open) return;
    Kit.sfx('revela');
    Kit.revealNames();
    if (round.meCommit) round.meCommit(); // acerto do streamer que ainda esperava o atraso
    round.open = false;
    clearInterval(timer);
    $('g-timer').textContent = '';
    $('g-skip').hidden = true;
    const p = round.p;
    let hit, chatN;
    if (cfg.style === 'digitar') {
      const mine = round.solved.get(ME);
      hit = !!mine;
      chatN = round.solved.size - (mine ? 1 : 0);
      $('g-info').textContent = chatN ? chatN + (chatN === 1 ? ' pessoa do chat acertou.' : ' pessoas do chat acertaram.') : 'Ninguém do chat acertou.';
      if (!mine) $('g-me').textContent = round.tries ? '✗ Você não acertou essa.' : 'Você não chutou.';
      const inp = $('g-mine'); if (inp) inp.disabled = true;
    } else {
      const counts = [0, 0, 0, 0];
      round.answers.forEach((a, u) => { if (u !== ME) counts[a.v]++; });
      round.order.sort((a, b) => round.answers.get(a).at - round.answers.get(b).at);
      let rank = 0, myPts = 0, myRank = 0;
      round.order.forEach((u) => {
        const a = round.answers.get(u);
        if (a.v !== round.correct) return;
        const pts = 10 + (BONUS[rank] || 0);
        if (u === ME) { myPts = pts; myRank = rank + 1; }
        award(u, a.name, pts);
        rank++;
      });
      const total = round.answers.size - (round.mine != null ? 1 : 0);
      $('g-me').textContent = round.mine == null ? 'Você não chutou.' : myPts ? '✓ Você acertou (' + myRank + 'º a acertar)! +' + myPts : '✗ Você errou.';
      $('g-options').querySelectorAll('.q-opt').forEach((b, i) => {
        const pct = total ? Math.round(counts[i] / total * 100) : 0;
        b.classList.add('done');
        b.classList.toggle('right', i === round.correct);
        b.classList.toggle('mine', i === round.mine);
        b.querySelector('.q-bar span').style.width = pct + '%';
        b.querySelector('.q-pct').textContent = pct + '%';
      });
      hit = round.mine === round.correct;
      chatN = counts[round.correct];
      $('g-info').textContent = total ? chatN + ' de ' + total + ' do chat acertaram.' : 'Ninguém do chat respondeu.';
    }
    $('g-ask').replaceChildren(
      el('span', { class: 'q-song', text: answerOf(p) }),
      el('small', { text: mode === 'capital' ? 'Capital: ' + p.name : CONT[p.cont] + (mode === 'foto' ? '' : p.capital ? ' · capital: ' + p.capital : '') })
    );
    if (mode === 'foto' && round.photo) {
      const f = round.photo;
      $('g-stage').append(el('img', { src: flagUrl(p), alt: 'Bandeira de ' + p.name, class: 'g-badge' }));
      $('g-credit').replaceChildren(document.createTextNode('Imagem: Mapillary (CC BY-SA 4.0) · '), el('a', { href: 'https://www.mapillary.com/app/?pKey=' + f[1] + '&focus=photo', target: '_blank', rel: 'noopener', text: 'ver no mapa' }));
    }
    history.push({ p, hit, chatN });
    $('g-next').textContent = idx === items.length - 1 ? 'Ver resultado →' : 'Próxima →';
  }

  function next() {
    if (round && round.open) return reveal();
    if (idx < items.length - 1) { idx++; startRound(); window.scrollTo(0, 0); } else finish();
  }

  function finish() {
    clearInterval(timer);
    Live.simulator(null);
    Kit.rankingFinal($('f-title'), $('f-lede'), $('f-list'), scores, me, items.length);
    view('final');
    window.scrollTo(0, 0);
  }

  function start(m) {
    mode = m;
    seg('opt-style', [['digitar', 'Digitando'], ['opcoes', '4 opções (fácil)']], 'gq-style', 'digitar');
    renderRegions();
    seg('opt-rounds', [10, 15, 20].map((n) => [n, String(n)]), 'gq-rounds', 10);
    if (mode === 'foto') seg('opt-time', [20, 30, 45].map((n) => [n, n + ' s']), 'gq-time-foto', 30);
    else seg('opt-time', [15, 20, 30].map((n) => [n, n + ' s']), 'gq-time', 20);
    // 4 opções: o streamer responde pelo teclado sem a live ver
    Kit.secretKeys((k) => {
      if (!cfg || cfg.style === 'digitar' || !round || !round.open || round.mine != null || !/^[1-4]$/.test(k)) return false;
      const b = $('g-options').querySelectorAll('.q-opt')[Number(k) - 1];
      if (b) b.click();
      return !!b;
    });
    Kit.hitsOption();
    $('start').addEventListener('click', startGame);
    $('g-next').addEventListener('click', next);
    $('g-skip').addEventListener('click', skipPhoto);
    $('f-again').addEventListener('click', () => view('setup'));
    Kit.replay(startGame);
    placarPanel($('placar'));
    view('none');
    liveBar($('livebar'), onChat, onLiveChange);
    window.__geo = { chat: (m) => onChat(m), item: () => round && round.p, isRight: (t, code) => { const p = PAISES.find((x) => x.code === code); return isRight(t, p, variantsOf(p)); }, build: buildOwners };
  }

  return { start };
})();
