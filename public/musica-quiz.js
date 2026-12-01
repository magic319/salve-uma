/*
 * Conteudinho — jogos de música com o chat:
 *   'qual'  Qual é a música?  trecho com a capa escondida. Modo "digitando" (padrão): o chat
 *           digita o nome, pode tentar várias vezes, com tolerância a erro (Kit.matchAnswer);
 *           os pontos caem conforme a ordem de quem acerta (15, 12, 10, depois 5), porque no
 *           chat todo mundo vê a resposta de quem acertou. Modo "4 opções": chat responde 1 a 4.
 *   'ano'   Que ano é?        toca a música, chat digita o ano; pontua quem chegar mais perto
 * Nas respostas por número/ano vale a primeira de cada pessoa do chat.
 */
window.MusicaQuiz = (function () {
  const { $, el, shuffle, coverUrl, player, volumeControl, liveBar, Placar, placarPanel, load, save } = Kit;
  const ORIGIN = { br: 'Brasil', gr: 'Gringa', kpop: 'K-pop' };
  const POOLS = [['all', 'Tudo'], ['br', 'Brasil'], ['gr', 'Gringa'], ['kpop', 'K-pop']];
  const ROUNDS = [10, 15, 20];
  const TIMES = [15, 20, 30];
  const BONUS = [5, 3, 2]; // 'qual' com 4 opções: bônus para os três primeiros que acertam
  const TYPE_PTS = [15, 12, 10]; // 'qual' digitando: 1º, 2º, 3º; depois 5
  const typing = () => mode === 'qual' && cfg && cfg.style === 'digitar';
  // "Garota Nacional" -> "______ ________" (tamanho das palavras, como dica)
  const mask = (t) => t.replace(/[\p{L}\p{N}]/gu, '_');
  const yearPts = (d) => (d === 0 ? 10 : d === 1 ? 7 : d === 2 ? 5 : d === 3 ? 3 : d <= 5 ? 1 : 0);

  let mode, cfg, songs = [], idx = 0, round = null, timer = null, scores = {}, me = { pts: 0, hits: 0 }, live;

  function seg(boxId, items, key, def, onPick) {
    const box = $(boxId);
    const cur = load('conteudinho:' + key, def);
    box.replaceChildren(...items.map(([v, t, off]) => {
      const b = el('button', { type: 'button', class: 'seg-btn', 'aria-pressed': String(String(v) === String(cur)), disabled: !!off, text: t });
      b.addEventListener('click', () => {
        save('conteudinho:' + key, v);
        box.querySelectorAll('.seg-btn').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
        if (onPick) onPick(v);
      });
      return b;
    }));
  }
  const segValue = (key, def) => load('conteudinho:' + key, def);

  function view(name) {
    ['setup', 'play', 'final'].forEach((v) => { $(v).hidden = v !== name; });
  }
  function onLiveChange(on) {
    if (!on && !$('play').hidden) return; // jogo em andamento: segue (o chat volta quando reconectar)
    if (on) { if ($('play').hidden && $('final').hidden) view('setup'); }
    else view('none');
  }

  // ---------- rodadas ----------
  function poolFor(p, decade) {
    const all = Game.SONGS.filter((s) => (window.COVERS || {})[s.id]);
    const byOrigin = p === 'all' ? all : all.filter((s) => s.origin === p);
    const d = Number(decade);
    return decade === 'all' || !d ? byOrigin : byOrigin.filter((s) => s.year >= d && s.year <= d + 9);
  }
  const DECADES = [1970, 1980, 1990, 2000, 2010, 2020];
  const decadeLabel = (d) => (d >= 2000 ? 'Anos ' + d : 'Anos ' + String(d).slice(2));
  // Décadas da lista escolhida; as que não têm música ficam desativadas
  function renderDecades(pool) {
    if (!$('opt-decade')) return; // 'Que ano é?' não tem escolha de década
    const cur = segValue('mq-decade', 'all');
    const items = [['all', 'Todas']].concat(DECADES.map((d) => [d, decadeLabel(d), !poolFor(pool, d).length]));
    if (cur !== 'all' && !poolFor(pool, cur).length) save('conteudinho:mq-decade', 'all');
    seg('opt-decade', items, 'mq-decade', 'all');
  }
  function distractors(ans) {
    const base = Game.SONGS.filter((s) => s.id !== ans.id && s.origin === ans.origin && s.artist !== ans.artist && (window.COVERS || {})[s.id]);
    // com uma década escolhida, as opções erradas também são dela (senão ficaria fácil pelo estilo)
    const d = Number(cfg.decade);
    if (d) { const same = base.filter((s) => s.year >= d && s.year <= d + 9); if (same.length >= 3) { const r = pickDistinct(shuffle(same), ans); if (r.length === 3) return r; } }
    for (const w of [3, 6, 12, 100]) {
      const near = shuffle(base.filter((s) => Math.abs(s.year - ans.year) <= w));
      const picked = [];
      for (const s of near) { if (!picked.some((p) => p.artist === s.artist || p.title === s.title)) picked.push(s); if (picked.length === 3) return picked; }
    }
    return shuffle(base).slice(0, 3);
  }
  function pickDistinct(list, ans) {
    const picked = [];
    for (const s of list) { if (!picked.some((p) => p.artist === s.artist || p.title === s.title)) picked.push(s); if (picked.length === 3) break; }
    return picked;
  }

  function startGame() {
    cfg = { style: mode === 'qual' ? segValue('mq-style', 'digitar') : null, pool: segValue('mq-pool', 'all'), decade: mode === 'ano' ? 'all' : segValue('mq-decade', 'all'), rounds: Number(segValue('mq-rounds', 10)), time: Number(segValue('mq-time', 20)) };
    songs = shuffle(poolFor(cfg.pool, cfg.decade).slice()).slice(0, cfg.rounds);
    if (!songs.length) return;
    idx = 0; scores = {}; me = { pts: 0, hits: 0 };
    view('play');
    startRound();
  }

  function startRound() {
    clearInterval(timer);
    const song = songs[idx];
    round = { song, answers: new Map(), order: [], open: true, endsAt: Date.now() + cfg.time * 1000, mine: null };
    if (typing()) {
      round.variants = Kit.answerVariants(song.title);
      round.solved = new Map();
      round.hintAt = Date.now() + cfg.time * 500; // na metade do tempo aparece o artista
    } else if (mode === 'qual') {
      round.options = shuffle([song, ...distractors(song)]);
      round.correct = round.options.indexOf(song);
    }
    const total = songs.length;
    $('q-progress').textContent = 'Rodada ' + (idx + 1) + ' de ' + total;
    $('q-fill').style.width = (idx / total * 100) + '%';
    // capa escondida no 'qual'; no 'ano' a música aparece (o desafio é o ano)
    const cov = $('q-cover');
    cov.replaceChildren(el('span', { class: 'q-mystery', 'aria-hidden': 'true', text: '?' }));
    cov.classList.remove('revealed');
    if (mode === 'ano') showCover(song);
    $('q-ask').replaceChildren(...(typing()
      ? [document.createTextNode('Qual é a música?'), el('span', { class: 'q-mask', text: mask(song.title) }), el('small', { class: 'q-hint', text: 'Dica do artista na metade do tempo' })]
      : mode === 'qual'
      ? [document.createTextNode('Qual é a música?')]
      : [el('span', { class: 'q-song', text: song.title }), el('small', { text: song.artist + ' · ' + ORIGIN[song.origin] })]));
    renderAnswers();
    $('q-me').textContent = typing() ? 'Seu palpite: digite o nome e trave.' : mode === 'qual' ? 'Seu palpite: clique numa opção.' : '';
    $('q-next').textContent = 'Revelar agora';
    $('q-info').textContent = typing() ? 'Ninguém acertou ainda.' : 'Chat: 0 respostas';
    // chat de teste responde de um jeito parecido com um chat de verdade
    Live.simulator(typing()
      ? () => {
        const r = Math.random();
        if (r < 0.25) return ['kkkk', 'conheço essa', 'que música é essa', 'sei não'][Math.floor(Math.random() * 4)];
        if (r < 0.55) return shuffle(Game.SONGS.slice(0, 400))[0].title;
        const t = round.song.title.toLowerCase();
        return Math.random() < 0.5 ? t : t.slice(0, -1); // às vezes com erro de digitação
      }
      : mode === 'qual'
      ? () => (Math.random() < 0.15 ? 'kkkk' : String(Math.random() < 0.5 ? round.correct + 1 : 1 + Math.floor(Math.random() * 4)))
      : () => (Math.random() < 0.15 ? 'sei não' : String(round.song.year + Math.round((Math.random() - 0.5) * 8))));
    player.play(song.id).then((ok) => { if (!ok) $('q-info').textContent = 'Não deu para tocar o trecho dessa música.'; });
    if (songs[idx + 1]) player.preload(songs[idx + 1].id);
    tick();
    timer = setInterval(tick, 250);
  }
  function showCover(song) {
    const url = coverUrl(song, 500);
    const cov = $('q-cover');
    if (url) cov.replaceChildren(el('img', { src: url, alt: '' }));
    cov.classList.add('revealed');
  }
  function tick() {
    const left = Math.max(0, Math.ceil((round.endsAt - Date.now()) / 1000));
    $('q-timer').textContent = round.open ? left + ' s' : '';
    if (round.open && typing() && round.hintAt && Date.now() >= round.hintAt) {
      round.hintAt = 0;
      const h = $('q-ask').querySelector('.q-hint');
      if (h) { h.textContent = 'Dica: ' + round.song.artist; h.classList.add('on'); }
    }
    if (round.open && left <= 0) reveal();
  }

  function renderAnswers() {
    const box = $('q-options');
    if (typing()) {
      box.className = 'q-year';
      const input = el('input', { type: 'text', placeholder: 'Seu palpite: nome da música', class: 'live-input', id: 'q-myyear', autocomplete: 'off', 'aria-label': 'Seu palpite' });
      const lock = el('button', { type: 'button', class: 'btn', text: 'Travar palpite' });
      const doLock = () => {
        const v = input.value.trim();
        if (!round.open || round.mine != null || !v) { input.focus(); return; }
        round.mine = v; input.disabled = true; lock.disabled = true;
        $('q-me').textContent = 'Seu palpite: ' + v;
      };
      lock.addEventListener('click', doLock);
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') doLock(); });
      box.replaceChildren(el('div', { class: 'q-year-form' }, [input, lock]), el('ol', { class: 'q-close q-feed', id: 'q-feed' }), el('div', { class: 'q-year-result', id: 'q-yres' }));
    } else if (mode === 'qual') {
      box.className = 'q-options';
      box.replaceChildren(...round.options.map((s, i) => {
        const b = el('button', { type: 'button', class: 'q-opt', 'data-i': String(i) }, [
          el('span', { class: 'q-num', text: String(i + 1) }),
          el('span', { class: 'q-txt' }, [el('strong', { text: s.title }), el('small', { text: s.artist })]),
          el('span', { class: 'q-bar' }, [el('span')]),
          el('span', { class: 'q-pct' })
        ]);
        b.addEventListener('click', () => {
          if (!round.open || round.mine != null) return;
          round.mine = i;
          b.classList.add('mine');
          $('q-me').textContent = 'Seu palpite: ' + (i + 1) + '. ' + s.title;
        });
        return b;
      }));
    } else {
      box.className = 'q-year';
      const input = el('input', { type: 'number', min: '1950', max: '2030', placeholder: 'Seu palpite (ex.: 1997)', class: 'live-input', id: 'q-myyear', 'aria-label': 'Seu palpite de ano' });
      const lock = el('button', { type: 'button', class: 'btn', text: 'Travar palpite' });
      const doLock = () => {
        const y = Number(input.value);
        if (!round.open || round.mine != null || !(y >= 1950 && y <= 2030)) { input.focus(); return; }
        round.mine = y; input.disabled = true; lock.disabled = true;
        $('q-me').textContent = 'Seu palpite: ' + y;
      };
      lock.addEventListener('click', doLock);
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') doLock(); });
      box.replaceChildren(el('div', { class: 'q-year-form' }, [input, lock]), el('div', { class: 'q-year-result', id: 'q-yres' }));
    }
  }

  // ---------- respostas do chat ----------
  function parse(text) {
    const t = String(text).trim();
    if (mode === 'qual') { const m = t.match(/^#?([1-4])$/); return m ? Number(m[1]) - 1 : null; }
    let m = t.match(/^(19[5-9]\d|20[0-3]\d)$/);
    if (m) return Number(m[1]);
    m = t.match(/^'?(\d{2})$/); // "97" = 1997, "05" = 2005
    if (m) { const n = Number(m[1]); return n <= 30 ? 2000 + n : 1900 + n; }
    return null;
  }
  function onChat(msg) {
    if (!round || !round.open || !msg.user) return;
    if (typing()) {
      // várias tentativas até acertar; cada pessoa pontua uma vez por rodada
      if (round.solved.has(msg.user) || !Kit.matchAnswer(msg.text, round.variants)) return;
      const pts = TYPE_PTS[round.solved.size] || 5;
      round.solved.set(msg.user, { name: msg.name, pts });
      award(msg.user, msg.name, pts);
      const n = round.solved.size;
      $('q-info').textContent = n + (n === 1 ? ' pessoa acertou' : ' pessoas acertaram');
      if (n <= 8) $('q-feed').append(el('li', {}, [el('span', { text: (n === 1 ? '🥇 ' : n === 2 ? '🥈 ' : n === 3 ? '🥉 ' : '✓ ') + msg.name }), el('span', { class: 'q-close-v', text: '+' + pts })]));
      return;
    }
    if (round.answers.has(msg.user)) return;
    const v = parse(msg.text);
    if (v == null) return;
    round.answers.set(msg.user, { name: msg.name, v, at: Date.now() });
    round.order.push(msg.user);
    const n = round.answers.size;
    $('q-info').textContent = 'Chat: ' + n + (n === 1 ? ' resposta' : ' respostas');
  }

  function award(user, name, pts) {
    if (!pts) return;
    const s = scores[user] || (scores[user] = { name, pts: 0, hits: 0 });
    s.pts += pts; s.hits += 1; s.name = name;
    Placar.add(user, name, pts);
  }

  function reveal() {
    if (!round.open) return;
    round.open = false;
    clearInterval(timer);
    $('q-timer').textContent = '';
    showCover(round.song);
    const total = round.answers.size;
    if (typing()) {
      $('q-ask').replaceChildren(el('span', { class: 'q-song', text: round.song.title }), el('small', { text: round.song.artist + ' · ' + round.song.year }));
      const n = round.solved.size;
      const hit = round.mine != null && Kit.matchAnswer(round.mine, round.variants);
      if (hit) { me.pts += 10; me.hits += 1; }
      $('q-me').textContent = round.mine == null ? 'Você não chutou.' : hit ? 'Você acertou! +10' : 'Você errou (' + round.mine + ').';
      $('q-info').textContent = n ? n + (n === 1 ? ' pessoa acertou.' : ' pessoas acertaram.') : 'Ninguém do chat acertou.';
      const inp = $('q-myyear'); if (inp) inp.disabled = true;
    } else if (mode === 'qual') {
      const counts = [0, 0, 0, 0];
      round.answers.forEach((a) => counts[a.v]++);
      let rank = 0;
      const firsts = [];
      round.order.forEach((u) => {
        const a = round.answers.get(u);
        if (a.v === round.correct) { award(u, a.name, 10 + (BONUS[rank] || 0)); if (rank < 3) firsts.push(a.name); rank++; }
      });
      $('q-options').querySelectorAll('.q-opt').forEach((b, i) => {
        const pct = total ? Math.round(counts[i] / total * 100) : 0;
        b.classList.add('done');
        b.classList.toggle('right', i === round.correct);
        b.querySelector('.q-bar span').style.width = pct + '%';
        b.querySelector('.q-pct').textContent = pct + '%';
      });
      const hit = round.mine === round.correct;
      if (hit) { me.pts += 10; me.hits += 1; }
      $('q-me').textContent = round.mine == null ? 'Você não chutou.' : hit ? 'Você acertou! +10' : 'Você errou.';
      $('q-info').textContent = total
        ? counts[round.correct] + ' de ' + total + ' acertaram' + (firsts.length ? '. Primeiros: ' + firsts.join(', ') : '') + '.'
        : 'Ninguém do chat respondeu.';
    } else {
      const y = round.song.year;
      let sum = 0;
      const close = [];
      round.order.forEach((u) => {
        const a = round.answers.get(u);
        sum += a.v;
        const d = Math.abs(a.v - y);
        award(u, a.name, yearPts(d));
        close.push({ name: a.name, v: a.v, d });
      });
      close.sort((a, b) => a.d - b.d);
      const myPts = round.mine == null ? 0 : yearPts(Math.abs(round.mine - y));
      if (myPts) { me.pts += myPts; me.hits += 1; }
      $('q-me').textContent = round.mine == null ? 'Você não chutou.' : 'Você chutou ' + round.mine + (round.mine === y ? ': na mosca! +10' : ' (' + Math.abs(round.mine - y) + ' de diferença) +' + myPts);
      const avg = total ? Math.round(sum / total) : null;
      $('q-yres').replaceChildren(
        el('div', { class: 'q-year-big', text: String(y) }),
        el('p', { class: 'note', text: total ? 'Média do chat: ' + avg + ' · ' + total + (total === 1 ? ' resposta' : ' respostas') : 'Ninguém do chat respondeu.' }),
        close.length ? el('ol', { class: 'q-close' }, close.slice(0, 5).map((c) => el('li', {}, [el('span', { text: c.name }), el('span', { class: 'q-close-v', text: c.v + (c.d ? ' (' + c.d + ')' : ' ✓') })]))) : null
      );
      const inp = $('q-myyear'); if (inp) inp.disabled = true;
      $('q-info').textContent = total ? 'Chegou mais perto: ' + close[0].name + ' (' + close[0].v + ').' : '';
    }
    $('q-next').textContent = idx === songs.length - 1 ? 'Ver resultado →' : 'Próxima →';
  }

  function next() {
    if (round && round.open) return reveal();
    if (idx < songs.length - 1) { idx++; startRound(); window.scrollTo(0, 0); }
    else finish();
  }

  function finish() {
    clearInterval(timer);
    player.stop();
    Live.simulator(null);
    const list = Object.values(scores).sort((a, b) => b.pts - a.pts || b.hits - a.hits);
    const best = list[0];
    $('f-title').textContent = best ? '🏆 ' + best.name + ' mandou melhor' : 'Fim de jogo';
    $('f-lede').textContent = 'Você fez ' + me.pts + ' pontos em ' + songs.length + ' rodadas' +
      (best ? '. ' + (me.pts > best.pts ? 'Ganhou do chat inteiro!' : me.pts === best.pts ? 'Empatou com o melhor do chat.' : 'O melhor do chat fez ' + best.pts + '.') : '.');
    $('f-list').replaceChildren(...list.slice(0, 10).map((p, i) => el('li', {}, [
      el('span', { class: 'sum-year', text: i === 0 ? '👑' : String(i + 1) }),
      el('span', { class: 'sum-song', text: p.name }),
      el('span', { class: 'sum-tag', text: p.pts + ' pts · ' + p.hits + (p.hits === 1 ? ' acerto' : ' acertos') })
    ])));
    view('final');
    window.scrollTo(0, 0);
  }

  function start(m) {
    mode = m;
    if ($('opt-style')) seg('opt-style', [['digitar', 'Digitando'], ['opcoes', '4 opções (fácil)']], 'mq-style', 'digitar');
    seg('opt-pool', POOLS, 'mq-pool', 'all', renderDecades);
    renderDecades(segValue('mq-pool', 'all'));
    seg('opt-rounds', ROUNDS.map((n) => [n, String(n)]), 'mq-rounds', 10);
    seg('opt-time', TIMES.map((n) => [n, n + ' s']), 'mq-time', 20);
    $('q-tools').replaceChildren(volumeControl(), (() => {
      const b = el('button', { type: 'button', class: 'tool', text: 'Tocar de novo' });
      b.addEventListener('click', () => round && player.play(round.song.id));
      return b;
    })());
    $('start').addEventListener('click', startGame);
    $('q-next').addEventListener('click', next);
    $('f-again').addEventListener('click', () => view('setup'));
    placarPanel($('placar'));
    view('none');
    live = liveBar($('livebar'), onChat, onLiveChange);
  }

  return { start };
})();
