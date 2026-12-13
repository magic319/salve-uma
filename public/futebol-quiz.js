/*
 * Conteudinho — jogos de futebol com o chat:
 *   'jogador'  Quem é o jogador?  5 dicas, uma de cada vez (da mais difícil para a mais fácil)
 *   'time'     Qual é o time?     5 dicas sobre o clube
 *   'ano'      Que ano foi?       um fato do futebol, todo mundo chuta o ano
 *   'carreira' Carreira do jogador  os clubes por onde ele passou vão aparecendo, em 5 etapas, na ordem da carreira
 * Nas dicas: o chat (e o streamer) pode chutar várias vezes; quanto menos dicas na tela, mais pontos
 * (15, 12, 9, 6, 4) e o primeiro a acertar ganha +3. No ano: vale o primeiro chute de cada um;
 * na mosca 10, 1 ano de diferença 7, 2 anos 5, 3 anos 3, até 5 anos 1.
 * O streamer joga junto, com a mesma pontuação, e aparece no ranking final.
 */
window.FutebolQuiz = (function () {
  const { $, el, shuffle, liveBar, Placar, placarPanel, seg, setting, norm, lev, answerVariants } = Kit;
  const ME = '__streamer__';
  const CLUE_PTS = [15, 12, 9, 6, 4];
  const FIRST_BONUS = 3;
  const yearPts = (d) => (d === 0 ? 10 : d === 1 ? 7 : d === 2 ? 5 : d === 3 ? 3 : d <= 5 ? 1 : 0);
  const ASK = { jogador: 'Quem é o jogador?', time: 'Qual é o time?', carreira: 'De quem é essa carreira?' };
  const temNomes = () => mode !== 'ano'; // jogador, time e carreira: o chat digita um nome

  let mode, cfg, items = [], idx = 0, round = null, timer = null, scores = {}, me = { pts: 0, hits: 0 }, ownersOf;

  const view = (name) => ['setup', 'play', 'final'].forEach((v) => { $(v).hidden = v !== name; });
  function onLiveChange(on) {
    if (!on && !$('play').hidden) return;
    if (on) { if ($('play').hidden && $('final').hidden) view('setup'); } else view('none');
  }
  // listas normal e difícil; a checagem de nomes usa as duas juntas (para não confundir nomes parecidos)
  const lists = () => (mode === 'carreira' ? [window.CARREIRAS || [], []] : mode === 'jogador' ? [JOGADORES, window.JOGADORES_DIFICEIS || []] : mode === 'time' ? [TIMES, window.TIMES_DIFICEIS || []] : [FATOS_FUTEBOL, window.FATOS_FUTEBOL_DIFICEIS || []]);
  const all = () => lists()[0].concat(lists()[1]);
  const source = () => { const [n, d] = lists(); const nivel = setting('fq-nivel', 'tudo'); return nivel === 'normal' ? n : nivel === 'dificil' && d.length ? d : n.concat(d); };

  // ---------- respostas por nome (rigoroso: nome exato de outro jogador/time não vale) ----------
  const variantsOf = (it) => answerVariants(it[0], it[1]);
  function buildOwners() {
    ownersOf = new Map();
    all().forEach((it) => variantsOf(it).forEach((v) => { if (!ownersOf.has(v)) ownersOf.set(v, new Set()); ownersOf.get(v).add(it[0]); }));
  }
  const FILL = /^(acho que (e |eh )?|eu acho que (e )?|e (o |a )?|eh (o |a )?|sera (que e )?)/;
  function isRight(text, it, variants) {
    let g = norm(text);
    for (let i = 0; i < 2; i++) g = g.replace(FILL, '');
    if (!g) return false;
    const owners = ownersOf.get(g) || ownersOf.get(g.replace(/^(o|a|os|as)\s+/, ''));
    if (owners) return owners.has(it[0]);
    return variants.some((v) => {
      const tol = v.length <= 6 ? 0 : v.length <= 12 ? 1 : 2;
      return tol && Math.abs(g.length - v.length) <= tol && lev(g, v) <= tol;
    });
  }
  function parseYear(text) {
    const t = String(text).trim();
    let m = t.match(/^(18[5-9]\d|19\d\d|20[0-3]\d)$/);
    if (m) return Number(m[1]);
    m = t.match(/^'?(\d{2})$/);
    if (m) { const n = Number(m[1]); return n <= 30 ? 2000 + n : 1900 + n; }
    return null;
  }

  // ---------- rodadas ----------
  function startGame() {
    cfg = { rounds: Number(setting('fq-rounds', 10)), time: Number(setting(mode === 'ano' ? 'fq-time-ano' : 'fq-time', mode === 'ano' ? 20 : 45)) };
    // não repete o que já saiu nesta sessão
    items = Kit.fresh('fut-' + mode, source(), cfg.rounds, (it) => (mode === 'ano' ? it[1] : it[0]));
    idx = 0; scores = {}; me = { pts: 0, hits: 0 };
    if (temNomes()) buildOwners();
    view('play');
    startRound();
  }

  function startRound() {
    clearInterval(timer);
    const it = items[idx];
    const now = Kit.now();
    round = { it, open: true, start: now, endsAt: now + cfg.time * 1000, solved: new Map(), answers: new Map(), order: [], shown: 0, tries: 0 };
    if (temNomes()) round.variants = variantsOf(it);
    // já deixa a foto do jogador carregando para a revelação
    if ((mode === 'jogador' || mode === 'carreira') && window.FOTOS_JOGADORES && FOTOS_JOGADORES[it[0]]) new Image().src = FOTOS_JOGADORES[it[0]][0];
    $('b-progress').textContent = 'Rodada ' + (idx + 1) + ' de ' + items.length;
    $('b-fill').style.width = (idx / items.length * 100) + '%';
    if ($('b-clues')) $('b-clues').replaceChildren(); // 'Que ano foi?' não tem dicas
    if (mode === 'carreira') { desenharCarreira(0); it[2].forEach((c) => { if (escudoDe(c)) new Image().src = escudoDe(c); }); }
    $('b-feed').replaceChildren();
    $('b-feed').hidden = Kit.hideHits(); // com a opção "só no fim", a lista aparece na revelação
    $('b-result').replaceChildren();
    if (mode === 'ano') {
      $('b-ask').replaceChildren(el('span', { class: 'b-fact', text: it[1] }), el('small', { text: 'Em que ano foi isso?' }));
    } else {
      $('b-ask').replaceChildren(document.createTextNode(ASK[mode]));
    }
    renderForm();
    $('b-info').textContent = mode === 'ano' ? 'Chat: 0 respostas' : Kit.hideHits() ? 'Quem acertou aparece só no fim da rodada.' : 'Ninguém acertou ainda.';
    $('b-me').textContent = mode === 'ano' ? 'Você joga junto: chute o ano (vale o primeiro chute, como no chat).' : 'Você joga junto: chute quantas vezes quiser.';
    $('b-next').textContent = 'Revelar agora';
    // chat de teste
    Live.simulator(mode === 'ano'
      ? () => (Math.random() < 0.15 ? 'sei la' : String(it[0] + Math.round((Math.random() - 0.5) * 8)))
      : () => {
        const r = Math.random();
        if (r < 0.2) return ['kkkk', 'sei la', 'muito fácil', 'qual é a próxima dica?'][Math.floor(Math.random() * 4)];
        if (r < 0.75 - round.shown * 0.1) return shuffle(all().slice())[0][0];
        return Math.random() < 0.7 ? it[0].toLowerCase() : it[0].toLowerCase().slice(0, -1);
      });
    tick();
    timer = setInterval(tick, 250);
  }

  function renderForm() {
    const input = el('input', { type: 'text', class: 'live-input secret', id: 'b-mine', autocomplete: 'off', inputmode: mode === 'ano' ? 'numeric' : 'text', placeholder: mode === 'ano' ? 'Seu chute (ex.: 2002)' : mode === 'time' ? 'Seu chute: o time' : 'Seu chute: o jogador', 'aria-label': 'Seu chute' });
    const go = el('button', { type: 'button', class: 'btn', text: 'Chutar' });
    const submit = () => {
      const v = input.value.trim();
      if (!round.open || !v) { input.focus(); return; }
      if (mode === 'ano') {
        const y = parseYear(v);
        if (y == null) { $('b-me').textContent = 'Digite um ano, por exemplo 2002 ou só 02.'; input.focus(); return; }
        if (round.answers.has(ME)) return;
        round.answers.set(ME, { name: 'Você', v: y });
        round.order.push(ME);
        input.disabled = true; go.disabled = true;
        $('b-me').textContent = '🔒 Você chutou. Aparece na revelação.';
        return;
      }
      if (round.meCommit) return;
      round.tries++;
      input.value = '';
      if (!isRight(v, round.it, round.variants)) { $('b-me').textContent = '✗ Errou (chute ' + round.tries + '). Chuta de novo!'; input.focus(); return; }
      input.disabled = true; go.disabled = true;
      const r = round, shown = round.shown;
      r.meCommit = () => {
        if (r.meDone) return;
        r.meDone = true; clearTimeout(r.meTimer);
        const pts = (CLUE_PTS[shown - 1] || 4) + (r.solved.size === 0 ? FIRST_BONUS : 0);
        r.solved.set(ME, { name: 'Você', pts });
        award(ME, 'Você', pts);
        if (round === r) { $('b-me').textContent = '✓ Você acertou com ' + shown + (shown === 1 ? ' dica' : ' dicas') + '! +' + pts; addFeed('Você', pts, r.solved.size, true); }
      };
      if (Kit.delayMs()) { $('b-me').textContent = '✓ Acertou! Sua posição entra daqui a ' + Kit.delaySec().toLocaleString('pt-BR') + ' s (atraso da live).'; r.meTimer = setTimeout(r.meCommit, Kit.delayMs()); } else r.meCommit();
    };
    go.addEventListener('click', submit);
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
    $('b-form').replaceChildren(input, go);
  }

  // pontos de quem acerta agora: pelas dicas que a pessoa estava vendo, +3 para o primeiro
  const hitPts = (shown) => (CLUE_PTS[shown - 1] || 4) + (round.solved.size === 0 ? FIRST_BONUS : 0);
  // quantas dicas o chat estava vendo (ele vê a tela com o atraso da live)
  const chatClues = () => Math.min(round.shown, Math.max(1, 1 + Math.floor((Kit.now() - Kit.delayMs() - round.start) / (cfg.time * 1000 / 5))));

  // carreira: em 5 etapas, os clubes vão aparecendo da esquerda para a direita (os que faltam ficam como ?)
  const clubesNaEtapa = (n) => Math.min(round.it[2].length, Math.max(1, Math.ceil(n * round.it[2].length / 5)));
  // cada clube aparece pelo escudo (o nome só na revelação); clube sem escudo aparece com o nome
  const escudoDe = (c) => (window.ESCUDOS_CARREIRA && ESCUDOS_CARREIRA[c]) || '';
  function desenharCarreira(n, fim) {
    const clubes = round.it[2], k = n ? clubesNaEtapa(n) : 0, antes = n > 1 ? clubesNaEtapa(n - 1) : 0;
    $('b-clues').className = 'b-clues b-carreira' + (fim ? ' b-carreira-fim' : '');
    $('b-clues').replaceChildren(...clubes.map((c, i) => {
      const aberto = i < k, img = aberto && escudoDe(c);
      const escudo = !aberto ? el('span', { class: 'b-esc-oculto', text: '?' })
        : img ? el('img', { class: 'b-esc-img', src: img, alt: fim ? '' : 'Escudo do ' + (i + 1) + 'º clube', draggable: 'false' })
          : el('span', { class: 'b-esc-nome', text: c });
      const novo = aberto && !fim && i >= antes;
      return el('li', { class: 'b-clube' + (aberto ? '' : ' b-clube-oculto') + (novo ? ' b-clube-novo' : ''), style: novo ? '--i:' + (i - antes) : null }, [
        el('span', { class: 'b-clube-n', text: String(i + 1) }),
        el('span', { class: 'b-esc' }, [escudo]),
        fim && img ? el('span', { class: 'b-clube-nome', text: c }) : null
      ]);
    }));
  }
  function showClue(n) {
    if (mode === 'carreira') { n = Math.min(5, n); if (n > round.shown) { round.shown = n; desenharCarreira(n); } return; }
    const clues = round.it[2];
    while (round.shown < n && round.shown < clues.length) {
      round.shown++;
      $('b-clues').append(el('li', { class: 'b-clue' }, [el('span', { class: 'b-clue-n', text: String(round.shown) }), el('span', { text: clues[round.shown - 1] })]));
    }
  }

  function tick() {
    const elapsed = Kit.now() - round.start;
    const left = Math.max(0, Math.ceil((round.endsAt - Kit.now()) / 1000));
    if (round.open) Kit.timerSound(left);
    const waiting = left <= 0 && Kit.now() < round.endsAt + Kit.delayMs();
    $('b-timer').textContent = round.open ? Kit.timerText(left, waiting) : '';
    if (round.open && mode !== 'ano') {
      const step = cfg.time * 1000 / 5;
      const due = Math.min(5, 1 + Math.floor(elapsed / step));
      if (due > round.shown) showClue(due);
      const nextIn = Math.ceil((round.shown * step - elapsed) / 1000);
      $('b-next-clue').textContent = round.shown < 5 ? (mode === 'carreira' ? 'Mais clubes em ' : 'Próxima dica em ') + nextIn + ' s · agora vale ' + CLUE_PTS[round.shown - 1] + ' pontos' : 'Última dica · vale ' + CLUE_PTS[4] + ' pontos';
    }
    if (round.open && Kit.now() >= round.endsAt + Kit.delayMs()) reveal();
  }

  // ---------- chat ----------
  function addFeed(name, pts, n, mine) {
    if (n > 10 && !mine) return;
    // o nick só aparece na revelação (o "Você" do streamer aparece na hora)
    $('b-feed').append(el('li', { class: mine ? 'me' : '', ...(mine ? {} : { 'data-nome': (n === 1 ? '🥇 ' : n === 2 ? '🥈 ' : n === 3 ? '🥉 ' : n + 'º ') + name }) }, [el('span', { text: (n === 1 ? '🥇 ' : n === 2 ? '🥈 ' : n === 3 ? '🥉 ' : n + 'º ') + (mine ? name : Kit.HIDDEN) }), el('span', { class: 'q-close-v', text: '+' + pts })]));
  }
  function award(user, name, pts) {
    if (!pts) return;
    if (user === ME) { me.pts += pts; me.hits += 1; return; }
    const s = scores[user] || (scores[user] = { name, pts: 0, hits: 0 });
    s.pts += pts; s.hits += 1; s.name = name;
    Placar.add(user, name, pts);
  }
  function onChat(msg) {
    if (!round || !round.open || !msg.user) return;
    if (mode === 'ano') {
      if (round.answers.has(msg.user)) return;
      const y = parseYear(msg.text);
      if (y == null) return;
      round.answers.set(msg.user, { name: msg.name, v: y });
      round.order.push(msg.user);
      const n = round.answers.size - (round.answers.has(ME) ? 1 : 0);
      $('b-info').textContent = 'Chat: ' + n + (n === 1 ? ' resposta' : ' respostas');
      return;
    }
    if (round.solved.has(msg.user) || !isRight(msg.text, round.it, round.variants)) return;
    const pts = hitPts(chatClues());
    round.solved.set(msg.user, { name: msg.name, pts });
    award(msg.user, msg.name, pts);
    if (!Kit.hideHits()) Kit.sfx('acerto');
    const n = round.solved.size;
    const chatN = n - (round.solved.has(ME) ? 1 : 0);
    if (!Kit.hideHits()) $('b-info').textContent = chatN + (chatN === 1 ? ' pessoa do chat acertou' : ' pessoas do chat acertaram');
    addFeed(msg.name, pts, n, false);
  }

  function reveal() {
    if (!round.open) return;
    Kit.sfx('revela');
    Kit.revealNames();
    if (round.meCommit) round.meCommit(); // acerto do streamer que ainda esperava o atraso
    round.open = false;
    clearInterval(timer);
    $('b-timer').textContent = '';
    const inp = $('b-mine'); if (inp) inp.disabled = true;
    const it = round.it;
    if (mode === 'ano') {
      const y = it[0];
      const close = [];
      let sum = 0, n = 0;
      round.order.forEach((u) => {
        const a = round.answers.get(u);
        const d = Math.abs(a.v - y);
        award(u, a.name, yearPts(d));
        close.push({ name: a.name, v: a.v, d, me: u === ME });
        if (u !== ME) { sum += a.v; n++; }
      });
      close.sort((a, b) => a.d - b.d || (a.me ? -1 : 0));
      const mine = round.answers.get(ME);
      $('b-me').textContent = !mine ? 'Você não chutou.' : 'Você chutou ' + mine.v + (mine.v === y ? ': na mosca! +10' : ' (' + Math.abs(mine.v - y) + ' de diferença) +' + yearPts(Math.abs(mine.v - y)));
      const top = close.slice(0, 10);
      const meRow = close.find((c) => c.me);
      if (meRow && !top.includes(meRow)) top.push(meRow);
      $('b-result').replaceChildren(
        el('div', { class: 'q-year-big', text: String(y) }),
        el('p', { class: 'note', text: n ? 'Média do chat: ' + Math.round(sum / n) + ' · ' + n + (n === 1 ? ' resposta' : ' respostas') : 'Ninguém do chat respondeu.' }),
        top.length ? el('ol', { class: 'q-close q-anos' }, top.map((c) => el('li', { class: c.me ? 'me' : '' }, [el('span', { text: (close.indexOf(c) + 1) + 'º ' + c.name }), el('span', { class: 'q-close-v', text: c.v + (c.d ? ' (' + c.d + (c.d === 1 ? ' ano)' : ' anos)') : ' ✓') + (yearPts(c.d) ? ' · +' + yearPts(c.d) : '') })]))) : null
      );
      $('b-info').textContent = close.length ? 'Chegou mais perto: ' + close[0].name + ' (' + close[0].v + ').' : '';
    } else {
      showClue(5);
      if (mode === 'carreira') desenharCarreira(5, true); // agora com o nome de cada clube
      $('b-next-clue').textContent = '';
      const mine = round.solved.get(ME);
      const chatN = round.solved.size - (mine ? 1 : 0);
      if (!mine) $('b-me').textContent = round.tries ? '✗ Você não acertou essa.' : 'Você não chutou.';
      $('b-ask').replaceChildren(el('span', { class: 'q-song', text: it[0] }), el('small', { text: mode === 'time' ? 'Era o time' : mode === 'carreira' ? 'Era a carreira de' : 'Era o jogador' }));
      // foto do jogador (Wikipédia/Wikimedia Commons), com crédito
      const ph = (mode === 'jogador' || mode === 'carreira') && window.FOTOS_JOGADORES && FOTOS_JOGADORES[it[0]];
      if (ph) {
        $('b-result').replaceChildren(el('figure', { class: 'b-photo' }, [
          el('img', { src: ph[0], alt: 'Foto de ' + it[0], loading: 'eager', referrerpolicy: 'no-referrer' }),
          el('figcaption', {}, [document.createTextNode('Foto: ' + ph[1] + (ph[2] ? ' · ' + ph[2] : '') + (ph[3] ? ' · ' : '')), ph[3] ? el('a', { href: ph[3], target: '_blank', rel: 'noopener', text: 'Wikimedia Commons' }) : null])
        ]));
      }
      $('b-info').textContent = chatN ? chatN + (chatN === 1 ? ' pessoa do chat acertou.' : ' pessoas do chat acertaram.') : 'Ninguém do chat acertou.';
    }
    $('b-next').textContent = idx === items.length - 1 ? 'Ver resultado →' : 'Próxima →';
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
    if ($('opt-nivel')) seg('opt-nivel', [['tudo', 'Misturado'], ['normal', 'Normal'], ['dificil', 'Difícil']], 'fq-nivel', 'tudo');
    seg('opt-rounds', [10, 15, 20].map((n) => [n, String(n)]), 'fq-rounds', 10);
    if (mode === 'ano') seg('opt-time', [15, 20, 30].map((n) => [n, n + ' s']), 'fq-time-ano', 20);
    else seg('opt-time', [30, 45, 60].map((n) => [n, n + ' s']), 'fq-time', 45);
    // a foto do jogador aparece logo abaixo do nome, antes das dicas (sem precisar rolar a página)
    if ($('b-clues') && mode !== 'carreira') $('b-clues').before($('b-result')); // na carreira a foto fica embaixo da trilha de escudos
    Kit.hitsOption();
    $('start').addEventListener('click', startGame);
    $('b-next').addEventListener('click', next);
    $('f-again').addEventListener('click', () => view('setup'));
    Kit.replay(startGame);
    placarPanel($('placar'));
    view('none');
    liveBar($('livebar'), onChat, onLiveChange);
    window.__fq = { item: () => round && round.it, isRight: (t, name) => { const it = all().find((x) => x[0] === name); return isRight(t, it, variantsOf(it)); } };
  }

  return { start };
})();
