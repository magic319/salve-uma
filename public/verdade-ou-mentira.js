/*
 * Verdade ou mentira — streamer x chat.
 * 1) aparece um fato; o streamer trava em segredo se acha verdade ou mentira;
 * 2) o chat vota (v/m, verdade/mentira ou 1/2; vale o último voto) até o tempo acabar;
 * 3) revela a resposta com a explicação. A "resposta do chat" é a da maioria.
 * Quem do chat acertou ganha 3 pontos no placar da live. No fim: streamer x chat.
 */
(function () {
  const { $, el, shuffle, liveBar, Placar, placarPanel, seg, setting, countdown, norm } = Kit;
  const TEMAS = window.FATO_TEMAS;
  const LABEL = { 1: 'Verdade', 2: 'Mentira' };
  let cfg, list = [], idx = 0, round = null, clock = null, me = 0, chat = 0, history = [];

  const view = (name) => ['setup', 'play', 'final'].forEach((v) => { $(v).hidden = v !== name; });
  function onLiveChange(on) {
    if (!$('play').hidden) return;
    if (on) { if ($('final').hidden) view('setup'); } else view('none');
  }

  function startGame() {
    cfg = { tema: setting('vm-tema', 'all'), rounds: Number(setting('vm-rounds', 10)), time: Number(setting('vm-time', 20)) };
    const pool = FATOS.filter((f) => cfg.tema === 'all' || f[0] === cfg.tema);
    list = shuffle(pool.slice()).slice(0, cfg.rounds);
    idx = 0; me = 0; chat = 0; history = [];
    view('play');
    startRound();
  }

  function startRound() {
    const [tema, text, truth, why] = list[idx];
    round = { text, answer: truth ? 1 : 2, why, guess: null, votes: new Map(), phase: 'guess' };
    $('v-progress').textContent = 'Rodada ' + (idx + 1) + ' de ' + list.length;
    $('v-fill').style.width = (idx / list.length * 100) + '%';
    $('v-tema').textContent = TEMAS[tema] || '';
    $('v-timer').textContent = '';
    $('v-ask').textContent = text;
    $('v-why').hidden = true;
    $('v-duel').replaceChildren(card(1), el('span', { class: 'duel-vs', text: 'ou', 'aria-hidden': 'true' }), card(2));
    const g1 = el('button', { type: 'button', class: 'btn btn-ghost', text: 'Acho que é verdade' });
    const g2 = el('button', { type: 'button', class: 'btn btn-ghost', text: 'Acho que é mentira' });
    g1.addEventListener('click', () => lockGuess(1));
    g2.addEventListener('click', () => lockGuess(2));
    $('v-guess').replaceChildren(el('p', { class: 'note', text: 'Seu palpite secreto (o chat não vê qual foi):' }), el('div', { class: 'sum-actions' }, [g1, g2]));
    $('v-info').textContent = 'Trave seu palpite para abrir a votação do chat.';
    $('v-next').hidden = true;
    // chat de teste: acerta mais ou menos, dependendo do fato
    const smart = 0.3 + Math.random() * 0.55;
    const right = round.answer;
    Live.simulator(() => {
      if (Math.random() < 0.1) return 'kkkkk';
      const pick = Math.random() < smart ? right : 3 - right;
      return [[0, 'v', 'verdade', '1', 'V'], [0, 'm', 'mentira', '2', 'M']][pick - 1][1 + Math.floor(Math.random() * 4)];
    });
  }
  function card(n) {
    return el('div', { class: 'c-card v-card', 'data-n': String(n) }, [
      el('span', { class: 'q-num', text: n === 1 ? 'V' : 'M' }),
      el('span', { class: 'c-text', text: LABEL[n] }),
      el('span', { class: 'q-bar' }, [el('span')]),
      el('span', { class: 'q-pct' })
    ]);
  }

  function lockGuess(n) {
    if (round.phase !== 'guess') return;
    round.guess = n;
    round.phase = 'vote';
    $('v-guess').replaceChildren(el('p', { class: 'c-locked', text: '🔒 Palpite travado' }));
    $('v-info').textContent = 'Chat, mande V (verdade) ou M (mentira)! Vale o último voto.';
    clock = countdown(cfg.time, (s) => { $('v-timer').textContent = s + ' s'; }, reveal);
    const btn = $('v-next');
    btn.hidden = false;
    btn.textContent = 'Encerrar votação';
  }

  const VOTE = { v: 1, verdade: 1, '1': 1, m: 2, mentira: 2, '2': 2 };
  function onChat(msg) {
    if (!round || round.phase !== 'vote' || !msg.user) return;
    const v = VOTE[norm(msg.text).replace(/^#/, '')];
    if (!v) return;
    round.votes.set(msg.user, { name: msg.name, v });
    const n = round.votes.size;
    $('v-info').textContent = n + (n === 1 ? ' voto' : ' votos') + ' até agora';
  }

  function reveal() {
    if (round.phase !== 'vote') return;
    round.phase = 'done';
    if (clock) clock.stop();
    $('v-timer').textContent = '';
    const c = [0, 0, 0];
    round.votes.forEach((x) => c[x.v]++);
    const total = c[1] + c[2];
    const majority = c[1] === c[2] ? 0 : c[1] > c[2] ? 1 : 2; // 0 = empate
    const meHit = round.guess === round.answer;
    const chatHit = majority === round.answer;
    if (meHit) me++;
    if (chatHit) chat++;
    [1, 2].forEach((n) => {
      const pct = total ? Math.round(c[n] / total * 100) : 0;
      const k = $('v-duel').querySelector('[data-n="' + n + '"]');
      k.classList.add('done');
      k.classList.toggle('right', round.answer === n);
      k.classList.toggle('mine', round.guess === n);
      k.querySelector('.q-bar span').style.width = pct + '%';
      k.querySelector('.q-pct').textContent = pct + '%';
    });
    let hitters = 0;
    round.votes.forEach((x, user) => { if (x.v === round.answer) { hitters++; Placar.add(user, x.name, 3); } });
    $('v-guess').replaceChildren(el('p', { class: 'c-locked ' + (meHit ? 'ok' : 'nok'), text: (meHit ? '✓ Você acertou! ' : '✗ Você errou. ') + 'É ' + LABEL[round.answer].toLowerCase() + '.' }));
    $('v-why').textContent = round.why;
    $('v-why').hidden = false;
    const chatTxt = !total ? 'Ninguém do chat votou.'
      : majority === 0 ? 'O chat ficou dividido.'
      : chatHit ? 'A maioria do chat acertou.' : 'A maioria do chat errou.';
    $('v-info').textContent = chatTxt + (total ? ' ' + hitters + ' de ' + total + ' acertaram (+3 no placar).' : '');
    history.push({ text: round.text, answer: round.answer, meHit, chatHit, total });
    $('v-score').textContent = 'Você ' + me + ' x ' + chat + ' Chat';
    const btn = $('v-next');
    btn.hidden = false;
    btn.textContent = idx === list.length - 1 ? 'Ver resultado →' : 'Próximo →';
  }

  function next() {
    if (round.phase === 'vote') return reveal();
    if (round.phase !== 'done') return;
    if (idx < list.length - 1) { idx++; startRound(); window.scrollTo(0, 0); } else finish();
  }

  function finish() {
    Live.simulator(null);
    $('f-title').textContent = me > chat ? 'Você ganhou do chat! 🏆' : me < chat ? 'O chat ganhou de você! 💬' : 'Empate! 🤝';
    $('f-lede').textContent = 'Você acertou ' + me + ' de ' + list.length + '. A maioria do chat acertou ' + chat + ' de ' + list.length + '.';
    $('f-list').replaceChildren(...history.map((h) => el('li', { class: 'c-hist' }, [
      el('span', { class: 'sum-year', text: h.meHit ? '✓' : '✗' }),
      el('span', { class: 'sum-song' }, [document.createTextNode(h.text), el('small', { text: LABEL[h.answer] + ' · chat: ' + (!h.total ? 'ninguém votou' : h.chatHit ? 'acertou' : 'errou') })])
    ])));
    view('final');
    window.scrollTo(0, 0);
  }

  seg('opt-tema', [['all', 'Tudo']].concat(Object.entries(TEMAS)), 'vm-tema', 'all');
  seg('opt-rounds', [10, 15, 20].map((n) => [n, String(n)]), 'vm-rounds', 10);
  seg('opt-time', [15, 20, 30].map((n) => [n, n + ' s']), 'vm-time', 20);
  $('start').addEventListener('click', startGame);
  $('v-next').addEventListener('click', next);
  $('f-again').addEventListener('click', () => view('setup'));
  placarPanel($('placar'));
  view('none');
  liveBar($('livebar'), onChat, onLiveChange);
})();
