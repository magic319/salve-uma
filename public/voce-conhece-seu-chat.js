/*
 * Você conhece seu chat? — dilemas de "você prefere".
 * 1) o streamer trava em segredo o palpite de qual opção o chat vai escolher;
 * 2) o chat vota 1 ou 2 (vale o último voto de cada pessoa) até o tempo acabar;
 * 3) aparecem as porcentagens; empate conta como acerto do streamer.
 * Quem do chat votou com a maioria ganha 2 pontos no placar da live.
 */
(function () {
  const { $, el, shuffle, liveBar, Placar, placarPanel, seg, setting, countdown } = Kit;
  const TEMAS = window.DILEMA_TEMAS;
  const LEVELS = [[0.86, 'Lê mentes 🔮'], [0.61, 'Melhores amigos 🤝'], [0.31, 'Conhece de vista 👀'], [0, 'Quem é esse chat? 🤔']];
  let cfg, list = [], idx = 0, round = null, clock = null, hits = 0, history = [];

  const view = (name) => ['setup', 'play', 'final'].forEach((v) => { $(v).hidden = v !== name; });
  function onLiveChange(on) {
    if (!$('play').hidden) return;
    if (on) { if ($('final').hidden) view('setup'); } else view('none');
  }

  function startGame() {
    cfg = { tema: setting('cc-tema', 'all'), rounds: Number(setting('cc-rounds', 10)), time: Number(setting('cc-time', 20)) };
    const pool = DILEMAS.filter((d) => cfg.tema === 'all' || d[0] === cfg.tema);
    // não repete o que já saiu nesta sessão
    list = Kit.fresh('cc', pool, cfg.rounds, (d) => d[1] + '|' + d[2]);
    idx = 0; hits = 0; history = [];
    view('play');
    startRound();
  }

  function startRound() {
    const [tema, a, b] = list[idx];
    round = { a, b, tema, guess: null, votes: new Map(), phase: 'guess' };
    $('c-progress').textContent = 'Rodada ' + (idx + 1) + ' de ' + list.length;
    $('c-fill').style.width = (idx / list.length * 100) + '%';
    $('c-tema').textContent = TEMAS[tema] || '';
    $('c-timer').textContent = '';
    $('c-duel').replaceChildren(card(1, a), el('span', { class: 'duel-vs', text: 'ou', 'aria-hidden': 'true' }), card(2, b));
    // palpite secreto: pelo teclado (1 ou 2) a live não vê a escolha; os botões não dizem qual foi depois de travar
    const g1 = el('button', { type: 'button', class: 'btn btn-ghost', text: 'O chat vai escolher 1' });
    const g2 = el('button', { type: 'button', class: 'btn btn-ghost', text: 'O chat vai escolher 2' });
    g1.addEventListener('click', () => lockGuess(1));
    g2.addEventListener('click', () => lockGuess(2));
    $('c-guess').replaceChildren(
      el('p', { class: 'c-keys' }, [document.createTextNode('Seu palpite secreto: aperte '), el('kbd', { text: '1' }), document.createTextNode(' ou '), el('kbd', { text: '2' }), document.createTextNode(' no teclado.')]),
      el('p', { class: 'note', text: 'O chat não vê qual tecla você apertou. Se preferir clicar, o chat vê o mouse indo até o botão.' }),
      el('div', { class: 'sum-actions' }, [g1, g2]));
    $('c-info').textContent = 'Trave seu palpite para abrir a votação do chat.';
    $('c-next').hidden = true;
    // chat de teste: cada dilema tem uma "preferência" diferente
    const lean = 0.15 + Math.random() * 0.7;
    Live.simulator(() => (Math.random() < 0.12 ? 'kkkkk' : Math.random() < lean ? '1' : '2'));
  }
  function card(n, text) {
    return el('div', { class: 'c-card', 'data-n': String(n) }, [
      el('span', { class: 'q-num', text: String(n) }),
      el('span', { class: 'c-text', text }),
      el('span', { class: 'q-bar' }, [el('span')]),
      el('span', { class: 'q-pct' })
    ]);
  }

  function lockGuess(n) {
    if (round.phase !== 'guess') return;
    round.guess = n;
    round.phase = 'vote';
    $('c-guess').replaceChildren(el('p', { class: 'c-locked', text: '🔒 Palpite travado' }));
    $('c-info').textContent = 'Chat, vote 1 ou 2! (vale o último voto)';
    clock = countdown(cfg.time, (s, w) => { $('c-timer').textContent = Kit.timerText(s, w); }, reveal);
    const btn = $('c-next');
    btn.hidden = false;
    btn.textContent = 'Encerrar votação';
  }

  function onChat(msg) {
    if (!round || round.phase !== 'vote' || !msg.user) return;
    const m = String(msg.text).trim().match(/^#?([12])$/);
    if (!m) return;
    round.votes.set(msg.user, { name: msg.name, v: Number(m[1]) });
    const n = round.votes.size;
    $('c-info').textContent = n + (n === 1 ? ' voto' : ' votos') + ' até agora';
  }

  function reveal() {
    if (round.phase !== 'vote') return;
    Kit.sfx('revela');
    round.phase = 'done';
    if (clock) clock.stop();
    $('c-timer').textContent = '';
    const c = [0, 0, 0];
    round.votes.forEach((x) => c[x.v]++);
    const total = c[1] + c[2];
    const win = c[1] === c[2] ? 0 : c[1] > c[2] ? 1 : 2; // 0 = empate
    const hit = total > 0 && (win === 0 || win === round.guess);
    if (hit) hits++;
    [1, 2].forEach((n) => {
      const pct = total ? Math.round(c[n] / total * 100) : 0;
      const k = $('c-duel').querySelector('[data-n="' + n + '"]');
      k.classList.add('done');
      k.classList.toggle('right', win === n || (win === 0 && total > 0));
      k.classList.toggle('mine', round.guess === n);
      k.querySelector('.q-bar span').style.width = pct + '%';
      k.querySelector('.q-pct').textContent = pct + '%';
    });
    // quem votou com a maioria ganha 2 pontos
    if (win) round.votes.forEach((x, user) => { if (x.v === win) Placar.add(user, x.name, 2); });
    const guessTxt = 'Seu palpite era ' + round.guess + '. ';
    $('c-guess').replaceChildren(el('p', { class: 'c-locked ' + (hit ? 'ok' : 'nok'), text: !total ? 'Ninguém votou nessa.' : hit ? '✓ ' + guessTxt + (win ? 'Você acertou!' : 'Deu empate, conta como acerto.') : '✗ ' + guessTxt + 'O chat foi de ' + win + '.' }));
    $('c-info').textContent = total ? total + (total === 1 ? ' voto' : ' votos') + (win ? ' · quem votou ' + win + ' ganhou 2 pontos' : '') : '';
    history.push({ a: round.a, b: round.b, p1: total ? Math.round(c[1] / total * 100) : null, hit, total });
    const btn = $('c-next');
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
    const played = history.filter((h) => h.total).length || history.length;
    const ratio = played ? hits / played : 0;
    const level = LEVELS.find(([min]) => ratio >= min)[1];
    $('f-title').textContent = level;
    $('f-lede').textContent = 'Você acertou o que o chat ia escolher em ' + hits + ' de ' + played + ' dilemas (' + Math.round(ratio * 100) + '%).';
    $('f-list').replaceChildren(...history.map((h) => el('li', { class: 'c-hist' }, [
      el('span', { class: 'sum-year', text: h.hit ? '✓' : '✗' }),
      el('span', { class: 'sum-song' }, [document.createTextNode(h.a + ' ou ' + h.b), el('small', { text: h.p1 == null ? 'ninguém votou' : '1: ' + h.p1 + '% · 2: ' + (100 - h.p1) + '%' })])
    ])));
    view('final');
    window.scrollTo(0, 0);
  }

  seg('opt-tema', [['all', 'Tudo']].concat(Object.entries(TEMAS)), 'cc-tema', 'all');
  seg('opt-rounds', [10, 15, 20].map((n) => [n, String(n)]), 'cc-rounds', 10);
  seg('opt-time', [15, 20, 30].map((n) => [n, n + ' s']), 'cc-time', 20);
  Kit.secretKeys((k) => {
    if (!round || round.phase !== 'guess' || $('play').hidden) return false;
    if (k === '1' || k === '2') { lockGuess(Number(k)); return true; }
    return false;
  });
  $('start').addEventListener('click', startGame);
  $('c-next').addEventListener('click', next);
  $('f-again').addEventListener('click', () => view('setup'));
  Kit.replay(startGame);
  placarPanel($('placar'));
  view('none');
  liveBar($('livebar'), onChat, onLiveChange);
})();
