/*
 * Pesquisa do chat — pergunta aberta, o chat responde (uma resposta por pessoa) e sai o top 5.
 * O streamer escreve os 5 palpites ANTES de o chat responder (senão é só ler o chat).
 * Respostas parecidas viram um grupo só: sem acento/maiúscula, sem artigo ("uma cerveja"),
 * plural simples ("cervejas") e erro pequeno de digitação.
 * Pontos: 1º lugar vale 5, 2º vale 4 ... 5º vale 1 — para o streamer (por palpite certo) e
 * para quem do chat respondeu algo do top 5 (vai para o placar da live).
 */
(function () {
  const { $, el, shuffle, liveBar, Placar, placarPanel, seg, setting, countdown, norm, lev } = Kit;
  const RANK_PTS = [5, 4, 3, 2, 1];
  let cfg, list = [], idx = 0, round = null, clock = null, total = 0, history = [];

  const view = (name) => ['setup', 'play', 'final'].forEach((v) => { $(v).hidden = v !== name; });
  function onLiveChange(on) {
    if (!$('play').hidden) return;
    if (on) { if ($('final').hidden) view('setup'); } else view('none');
  }

  // ---------- agrupar respostas ----------
  const FILLER = /^(eu levo|eu levaria|levo|acho que e|acho que|e|um|uma|uns|umas|o|a|os|as|meu|minha|meus|minhas|de|do|da)\s+/;
  function key(text) {
    let k = norm(text);
    for (let i = 0; i < 3; i++) k = k.replace(FILLER, '');
    // plural simples: "cervejas" -> "cerveja", "toalhas" -> "toalha" (palavras com mais de 3 letras)
    k = k.split(' ').map((w) => (w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w)).join(' ');
    return k;
  }
  const close = (a, b) => {
    if (a === b) return true;
    const tol = Math.min(a.length, b.length) <= 4 ? 0 : Math.min(a.length, b.length) <= 8 ? 1 : 2;
    return tol > 0 && Math.abs(a.length - b.length) <= tol && lev(a, b) <= tol;
  };
  function group(answers) {
    const groups = [];
    answers.forEach((ans) => {
      const k = key(ans.text);
      if (!k) return;
      let g = groups.find((x) => close(x.key, k));
      if (!g) { g = { key: k, people: [], forms: {} }; groups.push(g); }
      g.people.push(ans);
      const f = ans.text.trim().toLowerCase();
      g.forms[f] = (g.forms[f] || 0) + 1;
    });
    groups.forEach((g) => {
      // nome mostrado: a forma mais escrita, sem artigo/enchimento no começo ("uma chave" -> "Chave")
      const best = Object.entries(g.forms).sort((a, b) => b[1] - a[1])[0][0]
        .replace(/^((eu levo|eu levaria|levo|acho que é|acho que|é|um|uma|uns|umas|o|a|os|as|meu|minha|meus|minhas|de|do|da)\s+)+/i, '') || g.key;
      g.label = best.charAt(0).toUpperCase() + best.slice(1);
    });
    return groups.sort((a, b) => b.people.length - a.people.length);
  }

  // ---------- rodadas ----------
  function startGame() {
    cfg = { rounds: Number(setting('pc-rounds', 5)), time: Number(setting('pc-time', 30)) };
    // não repete o que já saiu nesta sessão
    list = Kit.fresh('pc', PESQUISAS, cfg.rounds, (p) => p[0]);
    idx = 0; total = 0; history = [];
    view('play');
    startRound();
  }

  function startRound() {
    const [q, ex] = list[idx];
    round = { q, ex, answers: new Map(), phase: 'guess', guesses: [] };
    $('p-progress').textContent = 'Pergunta ' + (idx + 1) + ' de ' + list.length;
    $('p-fill').style.width = (idx / list.length * 100) + '%';
    $('p-timer').textContent = '';
    $('p-ask').textContent = q;
    const inputs = [0, 1, 2, 3, 4].map((i) => el('input', { class: 'live-input secret', placeholder: 'Palpite ' + (i + 1), autocomplete: 'off', 'aria-label': 'Palpite ' + (i + 1) }));
    inputs.forEach((inp, i) => inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); (inputs[i + 1] || $('p-next')).focus(); } }));
    $('p-body').replaceChildren(el('p', { class: 'note', text: 'Seus palpites para o top 5 (antes de o chat responder). Ficam embaçados na tela para o chat não copiar:' }), el('div', { class: 'p-guesses' }, inputs));
    round.inputs = inputs;
    $('p-info').textContent = '';
    $('p-next').textContent = 'Abrir respostas do chat';
    inputs[0].focus();
    // chat de teste: respostas comuns da pergunta, às vezes com plural, artigo ou erro
    Live.simulator(() => {
      if (Math.random() < 0.12) return ['kkkk', 'sei la', 'essa é difícil'][Math.floor(Math.random() * 3)];
      const i = Math.min(ex.length - 1, Math.floor(Math.random() ** 1.8 * ex.length));
      let t = ex[i];
      const r = Math.random();
      if (r < 0.2) t = 'uma ' + t; else if (r < 0.35) t = t + 's'; else if (r < 0.45) t = t.toUpperCase();
      return t;
    });
  }

  function openAnswers() {
    round.guesses = round.inputs.map((i) => i.value.trim()).filter(Boolean);
    round.phase = 'collect';
    $('p-body').replaceChildren(
      // os palpites só aparecem na revelação (o chat vê a tela)
      el('p', { class: 'c-locked', text: round.guesses.length ? '🔒 Seus ' + round.guesses.length + (round.guesses.length === 1 ? ' palpite está travado' : ' palpites estão travados') : 'Você não deu palpite nesta.' }),
      el('p', { class: 'p-call', text: 'Chat, respondam agora! Uma resposta por pessoa.' })
    );
    $('p-info').textContent = '0 respostas';
    $('p-next').textContent = 'Encerrar e ver o top 5';
    clock = countdown(cfg.time, (s, w) => { $('p-timer').textContent = Kit.timerText(s, w); }, reveal);
  }

  function onChat(msg) {
    if (!round || round.phase !== 'collect' || !msg.user || round.answers.has(msg.user)) return;
    const t = String(msg.text).trim();
    if (!t || t.startsWith('!') || norm(t).length < 2 || t.length > 60) return;
    round.answers.set(msg.user, { user: msg.user, name: msg.name, text: t });
    const n = round.answers.size;
    $('p-info').textContent = n + (n === 1 ? ' resposta' : ' respostas');
  }

  function reveal() {
    if (round.phase !== 'collect') return;
    Kit.sfx('revela');
    round.phase = 'done';
    if (clock) clock.stop();
    $('p-timer').textContent = '';
    const groups = group([...round.answers.values()]);
    const top = groups.slice(0, 5);
    const n = round.answers.size;
    // streamer: cada palpite vale os pontos do lugar em que entrou (um palpite por lugar)
    const used = new Set();
    let mine = 0;
    const guessHits = round.guesses.map((g) => {
      const k = key(g);
      const pos = top.findIndex((t, i) => !used.has(i) && close(t.key, k));
      if (pos >= 0) { used.add(pos); mine += RANK_PTS[pos]; }
      return pos;
    });
    total += mine;
    top.forEach((t, i) => t.people.forEach((p) => Placar.add(p.user, p.name, RANK_PTS[i])));
    const rows = top.map((t, i) => el('li', { class: 'p-row' + (used.has(i) ? ' hit' : ''), style: '--d:' + ((4 - i) * 0.35) + 's' }, [
      el('span', { class: 'p-pos', text: (i + 1) + 'º' }),
      el('span', { class: 'p-label', text: t.label }),
      el('span', { class: 'p-count', text: t.people.length + (t.people.length === 1 ? ' pessoa' : ' pessoas') + (n ? ' · ' + Math.round(t.people.length / n * 100) + '%' : '') }),
      el('span', { class: 'p-mark', text: used.has(i) ? '✓ +' + RANK_PTS[i] : '' })
    ]));
    $('p-body').replaceChildren(
      top.length ? el('ol', { class: 'p-top' }, rows) : el('p', { class: 'note', text: 'Ninguém do chat respondeu.' }),
      round.guesses.length ? el('p', { class: 'note', text: 'Seus palpites: ' + round.guesses.map((g, i) => g + (guessHits[i] >= 0 ? ' ✓' : ' ✗')).join(' · ') }) : null
    );
    $('p-info').textContent = n ? n + ' respostas · você fez ' + mine + (mine === 1 ? ' ponto' : ' pontos') + ' nesta' : '';
    history.push({ q: round.q, top: top[0] ? top[0].label : '—', mine, n });
    $('p-next').textContent = idx === list.length - 1 ? 'Ver resultado →' : 'Próxima pergunta →';
  }

  function next() {
    if (round.phase === 'guess') return openAnswers();
    if (round.phase === 'collect') return reveal();
    if (idx < list.length - 1) { idx++; startRound(); window.scrollTo(0, 0); } else finish();
  }

  function finish() {
    Live.simulator(null);
    const max = list.length * 15;
    $('f-title').textContent = 'Você fez ' + total + ' de ' + max + ' pontos';
    $('f-lede').textContent = total >= max * 0.6 ? 'Você conhece muito bem o seu chat!' : total >= max * 0.3 ? 'Mandou bem, mas o chat ainda te surpreende.' : 'O chat pensa bem diferente de você.';
    $('f-list').replaceChildren(...history.map((h) => el('li', { class: 'c-hist' }, [
      el('span', { class: 'sum-year', text: '+' + h.mine }),
      el('span', { class: 'sum-song' }, [document.createTextNode(h.q), el('small', { text: h.n ? 'Mais respondida: ' + h.top : 'ninguém respondeu' })])
    ])));
    view('final');
    window.scrollTo(0, 0);
  }

  seg('opt-rounds', [5, 8, 10].map((n) => [n, String(n)]), 'pc-rounds', 5);
  seg('opt-time', [20, 30, 45].map((n) => [n, n + ' s']), 'pc-time', 30);
  $('start').addEventListener('click', startGame);
  $('p-next').addEventListener('click', next);
  $('f-again').addEventListener('click', () => view('setup'));
  Kit.replay(startGame);
  placarPanel($('placar'));
  view('none');
  liveBar($('livebar'), onChat, onLiveChange);
})();
