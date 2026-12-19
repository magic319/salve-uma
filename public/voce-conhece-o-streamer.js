/*
 * Você conhece o streamer? — o "Você conhece seu chat?" ao contrário, com dilemas próprios (gostos e manias do streamer).
 * 1) o streamer trava em segredo o que ELE prefere (tecla 1 ou 2: a live não vê);
 * 2) o chat tenta adivinhar votando 1 ou 2 (vale o último voto de cada pessoa) até o tempo acabar;
 * 3) aparece a escolha do streamer e quanto do chat acertou. Quem acertou ganha 2 pontos no placar da live.
 * No fim: a porcentagem de acerto do chat no jogo todo e os maiores fãs (quem mais acertou).
 */
(function () {
  const { $, el, liveBar, Placar, placarPanel, seg, setting, countdown } = Kit;
  const TEMAS = window.DILEMA_STREAMER_TEMAS, DILEMAS = window.DILEMAS_STREAMER; // dilemas próprios (data/dilemas-streamer.js)
  // quanto o chat, no total, acertou da escolha do streamer
  const LEVELS = [[0.8, 'O chat te conhece como ninguém 🔮'], [0.6, 'O chat é seu melhor amigo 🤝'], [0.4, 'O chat te conhece de vista 👀'], [0, 'Quem é esse streamer? 🤔']];
  let cfg, list = [], idx = 0, round = null, clock = null, history = [];
  const fas = new Map(); // quem acertou quantas: user -> { name, n }

  const view = (name) => ['setup', 'play', 'final'].forEach((v) => { $(v).hidden = v !== name; });
  function onLiveChange(on) {
    if (!$('play').hidden) return;
    if (on) { if ($('final').hidden) view('setup'); } else view('none');
  }

  function startGame() {
    cfg = { tema: setting('cs-tema', 'all'), rounds: Number(setting('cs-rounds', 10)), time: Number(setting('cs-time', 20)) };
    const pool = DILEMAS.filter((d) => cfg.tema === 'all' || d[0] === cfg.tema);
    list = Kit.fresh('cs', pool, cfg.rounds, (d) => d[1] + '|' + d[2]); // não repete o que já saiu nesta sessão
    idx = 0; history = []; fas.clear();
    view('play');
    startRound();
  }

  function startRound() {
    const [tema, a, b] = list[idx];
    round = { a, b, tema, pick: null, votes: new Map(), phase: 'pick' };
    $('c-progress').textContent = 'Rodada ' + (idx + 1) + ' de ' + list.length;
    $('c-fill').style.width = (idx / list.length * 100) + '%';
    $('c-tema').textContent = TEMAS[tema] || '';
    $('c-timer').textContent = '';
    $('c-duel').replaceChildren(card(1, a), el('span', { class: 'duel-vs', text: 'ou', 'aria-hidden': 'true' }), card(2, b));
    // escolha secreta: pelo teclado (1 ou 2) a live não vê; os botões não dizem qual foi depois de travar
    const g1 = el('button', { type: 'button', class: 'btn btn-ghost', text: 'Eu prefiro a 1' });
    const g2 = el('button', { type: 'button', class: 'btn btn-ghost', text: 'Eu prefiro a 2' });
    g1.addEventListener('click', () => lockPick(1));
    g2.addEventListener('click', () => lockPick(2));
    $('c-guess').replaceChildren(
      el('p', { class: 'c-keys' }, [document.createTextNode('A sua escolha, em segredo: aperte '), el('kbd', { text: '1' }), document.createTextNode(' ou '), el('kbd', { text: '2' }), document.createTextNode(' no teclado.')]),
      el('p', { class: 'note', text: 'O chat não vê qual tecla você apertou. Se preferir clicar, o chat vê o mouse indo até o botão.' }),
      el('div', { class: 'sum-actions' }, [g1, g2]));
    $('c-info').textContent = 'Trave a sua escolha para abrir a votação do chat.';
    $('c-next').hidden = true;
    // chat de teste: cada dilema puxa mais para um lado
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

  function lockPick(n) {
    if (round.phase !== 'pick') return;
    round.pick = n;
    round.phase = 'vote';
    $('c-guess').replaceChildren(el('p', { class: 'c-locked', text: '🔒 Escolha travada' }));
    $('c-info').textContent = 'Chat, o que o streamer prefere? Vote 1 ou 2! (vale o último voto)';
    clock = countdown(cfg.time, (s, w) => { $('c-timer').textContent = Kit.timerText(s, w); }, reveal);
    const btn = $('c-next');
    btn.hidden = false;
    btn.textContent = 'Encerrar votação';
  }

  function onChat(msg) {
    if (!round || round.phase !== 'vote' || !msg.user) return;
    const m = String(msg.text).replace(/\[emote:\d+:[^\]]*\]/g, ' ').trim().match(/^#?([12])(?:\s*\1)*$/);
    if (!m) return;
    round.votes.set(msg.user, { name: msg.name, v: Number(m[1]) });
    const n = round.votes.size;
    $('c-info').textContent = n + (n === 1 ? ' palpite' : ' palpites') + ' até agora';
  }

  function reveal() {
    if (round.phase !== 'vote') return;
    Kit.sfx('revela');
    round.phase = 'done';
    if (clock) clock.stop();
    $('c-timer').textContent = '';
    const c = [0, 0, 0];
    round.votes.forEach((x) => c[x.v]++);
    const total = c[1] + c[2], certos = c[round.pick];
    const pctCerto = total ? Math.round(certos / total * 100) : 0;
    [1, 2].forEach((n) => {
      const pct = total ? Math.round(c[n] / total * 100) : 0;
      const k = $('c-duel').querySelector('[data-n="' + n + '"]');
      k.classList.add('done');
      k.classList.toggle('right', round.pick === n); // a escolha do streamer
      k.classList.toggle('mine', round.pick === n);
      k.querySelector('.q-bar span').style.width = pct + '%';
      k.querySelector('.q-pct').textContent = pct + '%';
    });
    // quem acertou a escolha do streamer ganha 2 pontos
    round.votes.forEach((x, user) => {
      if (x.v !== round.pick) return;
      Placar.add(user, x.name, 2);
      const f = fas.get(user) || { name: x.name, n: 0 };
      f.n++; f.name = x.name;
      fas.set(user, f);
    });
    const escolha = 'O streamer prefere a ' + round.pick + '. ';
    $('c-guess').replaceChildren(el('p', { class: 'c-locked ' + (pctCerto >= 50 ? 'ok' : 'nok'), text: !total ? escolha + 'Ninguém do chat arriscou.' : escolha + pctCerto + '% do chat acertou' + (pctCerto >= 50 ? '!' : '.') }));
    $('c-info').textContent = total ? total + (total === 1 ? ' palpite' : ' palpites') + (certos ? ' · ' + certos + (certos === 1 ? ' pessoa ganhou' : ' pessoas ganharam') + ' 2 pontos' : '') : '';
    history.push({ a: round.a, b: round.b, pick: round.pick, pct: total ? pctCerto : null, certos, total });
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
    const jogadas = history.filter((h) => h.total);
    const palpites = jogadas.reduce((s, h) => s + h.total, 0), acertos = jogadas.reduce((s, h) => s + h.certos, 0);
    const ratio = palpites ? acertos / palpites : 0;
    $('f-title').textContent = LEVELS.find(([min]) => ratio >= min)[1];
    // os maiores fãs: quem mais acertou (empate: todos com o mesmo número)
    const top = [...fas.values()].sort((x, y) => y.n - x.n);
    const melhor = top.length ? top[0].n : 0;
    const fasTop = top.filter((f) => f.n === melhor).slice(0, 5).map((f) => f.name);
    $('f-lede').textContent = (palpites ? 'O chat acertou a sua escolha em ' + Math.round(ratio * 100) + '% dos palpites, em ' + jogadas.length + (jogadas.length === 1 ? ' dilema' : ' dilemas') + '.' : 'Ninguém do chat arriscou.') +
      (fasTop.length ? ' Maior fã: ' + fasTop.join(', ') + ' (acertou ' + melhor + ' de ' + history.length + ').' : '');
    $('f-list').replaceChildren(...history.map((h) => el('li', { class: 'c-hist' }, [
      el('span', { class: 'sum-year', text: h.pct == null ? '–' : h.pct + '%' }),
      el('span', { class: 'sum-song' }, [document.createTextNode(h.a + ' ou ' + h.b), el('small', { text: 'Você prefere a ' + h.pick + ' (' + (h.pick === 1 ? h.a : h.b) + ')' + (h.pct == null ? ' · ninguém arriscou' : ' · ' + h.certos + ' de ' + h.total + ' acertaram') })])
    ])));
    view('final');
    window.scrollTo(0, 0);
  }

  seg('opt-tema', [['all', 'Tudo']].concat(Object.entries(TEMAS)), 'cs-tema', 'all');
  seg('opt-rounds', [10, 15, 20].map((n) => [n, String(n)]), 'cs-rounds', 10);
  seg('opt-time', [15, 20, 30].map((n) => [n, n + ' s']), 'cs-time', 20);
  Kit.secretKeys((k) => {
    if (!round || round.phase !== 'pick' || $('play').hidden) return false;
    if (k === '1' || k === '2') { lockPick(Number(k)); return true; }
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
