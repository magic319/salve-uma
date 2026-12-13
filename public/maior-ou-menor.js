/*
 * Maior ou menor — aparecem duas coisas e o chat vota (1 ou 2) em qual é maior:
 *   jogadores  valor de mercado (Transfermarkt)        precos   o que custou mais (Quanto custa?)
 *   paises     população                                estadios capacidade (estádios do Brasileirão)
 *   musicas    qual música é mais antiga (lista do Que ano é?)
 * O streamer trava o palpite em segredo (teclas 1 e 2) e abre a votação; vale o último voto de cada um.
 * Quem acerta ganha 3 pontos (o streamer também). A "resposta do chat" é a da maioria: cada acerto da
 * maioria aumenta a sequência do chat (com recorde guardado neste navegador). No modo "Até o chat errar",
 * o jogo acaba quando a maioria erra (empate ou ninguém votando também contam como erro).
 */
(function () {
  const { $, el, shuffle, liveBar, Placar, placarPanel, seg, setting, countdown, norm, load, save, coverUrl } = Kit;
  const CATS = { jogadores: 'Valor de jogadores', precos: 'Preços', paises: 'População', estadios: 'Estádios', musicas: 'Músicas' };
  const fmt = (n) => n.toLocaleString('pt-BR');
  const sorteio = (a) => a[Math.floor(Math.random() * a.length)];

  // ---------- as categorias: cada uma devolve a lista de coisas com um valor para comparar ----------
  const ESCALA = { '': 1, milhões: 1e6, bilhões: 1e9 };
  const precoTxt = (p) => p.cur + ' ' + fmt(p.v) + (p.scale ? ' ' + p.scale : '');
  // o escudo do clube do jogador (as listas de escudos usam às vezes o nome completo)
  const NOME_CLUBE = { 'Athletico': 'Athletico Paranaense' };
  const escudoClube = (c) => (window.ESCUDOS_CARREIRA && (ESCUDOS_CARREIRA[c] || ESCUDOS_CARREIRA[NOME_CLUBE[c]])) || (window.ESCUDOS && (ESCUDOS[c] || ESCUDOS[NOME_CLUBE[c]] || {}).img) || '';
  function itens(cat) {
    if (cat === 'jogadores') return (window.VALOR_JOGADORES || []).map(([nome, clube, v, ref]) => ({ key: 'j:' + nome, title: nome, sub: clube, img: escudoClube(clube), escudo: true, v, valor: '€ ' + fmt(v) + ' milhões', ref: 'Valor de mercado no Transfermarkt (' + ref + ')', emoji: '⚽' }));
    if (cat === 'precos') return (window.PRECOS || []).filter((p) => ['R$', 'US$', '€'].includes(p.cur)).map((p) => ({ key: 'p:' + p.q, title: p.q, sub: p.ref, v: p.v * (ESCALA[p.scale || ''] || 1), grupo: p.cur, valor: precoTxt(p), emoji: p.emoji || '💰' }));
    if (cat === 'paises') return (window.POPULACAO || []).map(([cod, nome, mi]) => ({ key: 'c:' + cod, title: nome, img: '/flags/' + cod + '.png', flag: true, v: mi, valor: (mi >= 1 ? fmt(mi) + ' milhões' : fmt(Math.round(mi * 1000)) + ' mil') + ' de habitantes', ref: 'Estimativa da ONU para 2024' }));
    if (cat === 'estadios') return ((window.BRASILEIRAO && BRASILEIRAO.estadios) || []).filter((e) => e.capacidade).map((e) => ({ key: 's:' + e.id, title: e.nome, sub: e.times.join(' e ') + ' · ' + e.cidade.split(',')[0], img: e.foto, v: e.capacidade, valor: fmt(e.capacidade) + ' lugares' }));
    if (cat === 'musicas') return ((window.Game && Game.SONGS) || []).filter((s) => coverUrl(s, 250)).map((s) => ({ key: 'm:' + s.id, title: s.title, sub: s.artist, img: coverUrl(s, 250), v: s.year, valor: String(s.year) }));
    return [];
  }
  const PERGUNTA = { jogadores: 'Quem vale mais?', precos: 'O que custou mais?', paises: 'Qual tem mais habitantes?', estadios: 'Em qual estádio cabe mais gente?', musicas: 'Qual música é mais antiga?' };
  // pares justos: nem empate nem diferença absurda (Yamal x jogador de 10 milhões não tem graça)
  function parOk(cat, a, b) {
    if (a.grupo !== b.grupo) return false;
    if (cat === 'musicas') { const d = Math.abs(a.v - b.v); return d >= 3 && d <= 25; }
    const r = Math.max(a.v, b.v) / Math.min(a.v, b.v);
    const min = cat === 'estadios' ? 1.08 : cat === 'jogadores' ? 1.06 : 1.15;
    const max = cat === 'jogadores' ? 3 : cat === 'estadios' ? 4 : 5;
    return r >= min && r <= max;
  }

  let cfg, round = null, clock = null, idx = 0, total = 0, scores = {}, mePts = { pts: 0, hits: 0 }, me = 0, chat = 0;
  let streak = 0, best = 0, usados = new Set(), ultimos = [], cache = {};

  const view = (name) => ['setup', 'play', 'final'].forEach((v) => { $(v).hidden = v !== name; });
  function onLiveChange(on) {
    if (!$('play').hidden) return;
    if (on) { if ($('final').hidden) view('setup'); } else view('none');
  }
  const recordeKey = () => 'conteudinho:mm-recorde-' + cfg.cat + (cfg.modo === 'sobrevivencia' ? '-s' : '');

  function novoPar() {
    const cats = cfg.cat === 'tudo' ? Object.keys(CATS).filter((c) => itens(c).length >= 4) : [cfg.cat];
    for (let tent = 0; tent < 400; tent++) {
      const cat = sorteio(cats);
      const lista = cache[cat] || (cache[cat] = itens(cat));
      const a = sorteio(lista), b = sorteio(lista);
      if (a === b || !parOk(cat, a, b)) continue;
      const k = [a.key, b.key].sort().join('|');
      // não repete par nem coisa das últimas rodadas (depois de muitas tentativas, aceita)
      if (tent < 300 && (usados.has(k) || ultimos.includes(a.key) || ultimos.includes(b.key))) continue;
      usados.add(k);
      ultimos = [a.key, b.key, ...ultimos].slice(0, 6);
      const maior = cat === 'musicas' ? (a.v < b.v ? 1 : 2) : (a.v > b.v ? 1 : 2);
      return { cat, a, b, answer: maior };
    }
    return null;
  }

  function startGame() {
    cfg = { cat: setting('mm-cat', 'tudo'), modo: setting('mm-modo', 'rodadas'), rounds: Number(setting('mm-rounds', 10)), time: Number(setting('mm-time', 20)) };
    cache = {}; usados = new Set(); ultimos = [];
    if (cfg.cat !== 'tudo' && itens(cfg.cat).length < 4) { $('mm-erro').textContent = 'Essa categoria não tem itens suficientes.'; return; }
    $('mm-erro').textContent = '';
    total = cfg.modo === 'sobrevivencia' ? Infinity : cfg.rounds;
    idx = 0; scores = {}; mePts = { pts: 0, hits: 0 }; me = 0; chat = 0; streak = 0;
    best = Number(load(recordeKey(), 0)) || 0;
    view('play');
    startRound();
  }

  function cartao(n, it) {
    const midia = it.img ? el('img', { class: 'mm-img' + (it.flag ? ' mm-flag' : '') + (it.escudo ? ' mm-escudo' : ''), src: it.img, alt: '', loading: 'eager', referrerpolicy: 'no-referrer' }) : el('span', { class: 'mm-emoji', text: it.emoji || '❓', 'aria-hidden': 'true' });
    return el('div', { class: 'c-card mm-card', 'data-n': String(n) }, [
      el('span', { class: 'q-num', text: String(n) }),
      el('div', { class: 'mm-corpo' }, [
        midia,
        el('div', { class: 'mm-txt' }, [el('strong', { class: 'mm-tit', text: it.title }), it.sub ? el('span', { class: 'mm-sub', text: it.sub }) : null]),
        el('span', { class: 'mm-valor' }) // o valor só entra na revelação
      ]),
      el('span', { class: 'q-bar' }, [el('span')]),
      el('span', { class: 'q-pct' })
    ]);
  }

  function startRound() {
    round = novoPar();
    if (!round) return finish();
    Object.assign(round, { guess: null, votes: new Map(), phase: 'guess' });
    $('mm-progress').textContent = cfg.modo === 'sobrevivencia' ? 'Rodada ' + (idx + 1) : 'Rodada ' + (idx + 1) + ' de ' + total;
    $('mm-fill').style.width = cfg.modo === 'sobrevivencia' ? '0%' : (idx / total * 100) + '%';
    $('mm-cat').textContent = CATS[round.cat];
    $('mm-timer').textContent = '';
    $('mm-ask').textContent = PERGUNTA[round.cat];
    $('mm-duel').replaceChildren(cartao(1, round.a), el('span', { class: 'duel-vs', text: 'ou', 'aria-hidden': 'true' }), cartao(2, round.b));
    $('mm-ref').hidden = true;
    const g1 = el('button', { type: 'button', class: 'btn btn-ghost', text: 'Acho que é o 1' });
    const g2 = el('button', { type: 'button', class: 'btn btn-ghost', text: 'Acho que é o 2' });
    g1.addEventListener('click', () => lockGuess(1));
    g2.addEventListener('click', () => lockGuess(2));
    $('mm-guess').replaceChildren(
      el('p', { class: 'c-keys' }, [document.createTextNode('Seu palpite secreto: aperte '), el('kbd', { text: '1' }), document.createTextNode(' ou '), el('kbd', { text: '2' }), document.createTextNode(' no teclado.')]),
      el('p', { class: 'note', text: 'O chat não vê qual tecla você apertou. Se preferir clicar, o chat vê o mouse indo até o botão.' }),
      el('div', { class: 'sum-actions' }, [g1, g2]));
    $('mm-info').textContent = 'Trave seu palpite para abrir a votação do chat.';
    $('mm-next').hidden = true;
    renderSequencia();
    // chat de teste: acerta mais ou menos
    const smart = 0.35 + Math.random() * 0.5, right = round.answer;
    Live.simulator(() => (Math.random() < 0.1 ? 'kkkk' : String(Math.random() < smart ? right : 3 - right)));
  }

  function renderSequencia() {
    $('mm-seq').replaceChildren(el('span', { class: 'mm-fogo', text: '🔥 ' + streak }), el('span', { class: 'mm-seq-txt', text: 'acertos seguidos do chat · recorde ' + best }));
    $('mm-seq').classList.toggle('mm-seq-quente', streak >= 3);
  }

  function lockGuess(n) {
    if (!round || round.phase !== 'guess') return;
    round.guess = n;
    round.phase = 'vote';
    $('mm-guess').replaceChildren(el('p', { class: 'c-locked', text: '🔒 Palpite travado' }));
    $('mm-info').textContent = 'Chat, mande 1 ou 2! Vale o último voto.';
    clock = countdown(cfg.time, (s, w) => { $('mm-timer').textContent = Kit.timerText(s, w); }, reveal);
    $('mm-next').hidden = false;
    $('mm-next').textContent = 'Encerrar votação';
  }

  function onChat(msg) {
    if (!round || round.phase !== 'vote' || !msg.user) return;
    const t = norm(msg.text).replace(/^#/, '');
    const v = t === '1' ? 1 : t === '2' ? 2 : 0;
    if (!v) return;
    round.votes.set(msg.user, { name: msg.name, v });
    const n = round.votes.size;
    $('mm-info').textContent = n + (n === 1 ? ' voto' : ' votos') + ' até agora';
  }

  function reveal() {
    if (round.phase !== 'vote') return;
    Kit.sfx('revela');
    round.phase = 'done';
    if (clock) clock.stop();
    $('mm-timer').textContent = '';
    const c = [0, 0, 0];
    round.votes.forEach((x) => c[x.v]++);
    const tot = c[1] + c[2];
    const maioria = c[1] === c[2] ? 0 : c[1] > c[2] ? 1 : 2;
    const meHit = round.guess === round.answer, chatHit = maioria === round.answer;
    if (meHit) { me++; mePts.pts += 3; mePts.hits++; }
    if (chatHit) { chat++; streak++; if (streak > best) { best = streak; save(recordeKey(), best); } } else streak = 0;
    [1, 2].forEach((n) => {
      const pct = tot ? Math.round(c[n] / tot * 100) : 0;
      const k = $('mm-duel').querySelector('[data-n="' + n + '"]');
      k.classList.add('done');
      k.querySelector('.mm-valor').textContent = (n === 1 ? round.a : round.b).valor;
      k.classList.toggle('right', round.answer === n);
      k.classList.toggle('mine', round.guess === n);
      k.querySelector('.q-bar span').style.width = pct + '%';
      k.querySelector('.q-pct').textContent = pct + '%';
    });
    let acertaram = 0;
    round.votes.forEach((x, user) => {
      if (x.v !== round.answer) return;
      acertaram++;
      Placar.add(user, x.name, 3);
      const s = scores[user] || (scores[user] = { name: x.name, pts: 0, hits: 0 });
      s.pts += 3; s.hits++; s.name = x.name;
    });
    $('mm-guess').replaceChildren(el('p', { class: 'c-locked ' + (meHit ? 'ok' : 'nok'), text: meHit ? '✓ Você acertou! +3' : '✗ Você errou.' }));
    const ref = round.a.ref || round.b.ref;
    $('mm-ref').textContent = ref || '';
    $('mm-ref').hidden = !ref;
    const chatTxt = !tot ? 'Ninguém do chat votou.' : maioria === 0 ? 'O chat ficou dividido.' : chatHit ? 'A maioria do chat acertou!' : 'A maioria do chat errou.';
    $('mm-info').textContent = chatTxt + (tot ? ' ' + acertaram + ' de ' + tot + ' acertaram (+3 no placar).' : '');
    $('mm-score').textContent = 'Você ' + me + ' x ' + chat + ' Chat';
    renderSequencia();
    idx++;
    const acabou = cfg.modo === 'sobrevivencia' ? !chatHit : idx >= total;
    round.acabou = acabou;
    $('mm-next').hidden = false;
    $('mm-next').textContent = acabou ? 'Ver resultado →' : 'Próximo →';
  }

  function next() {
    if (round.phase === 'vote') return reveal();
    if (round.phase !== 'done') return;
    if (round.acabou) finish(); else { startRound(); window.scrollTo(0, 0); }
  }

  function finish() {
    Live.simulator(null);
    const extra = cfg.modo === 'sobrevivencia'
      ? 'O chat acertou ' + chat + (chat === 1 ? ' seguida' : ' seguidas') + ' antes de errar. Recorde: ' + best + '.'
      : 'Você contra a maioria do chat: ' + me + ' x ' + chat + (me > chat ? ', ganhou!' : me < chat ? ', o chat ganhou.' : ', empate.') + ' Maior sequência do chat (recorde): ' + best + '.';
    Kit.rankingFinal($('f-title'), $('f-lede'), $('f-list'), scores, mePts, idx, extra);
    view('final');
    window.scrollTo(0, 0);
  }

  seg('opt-cat', [['tudo', 'Tudo misturado']].concat(Object.entries(CATS)), 'mm-cat', 'tudo');
  seg('opt-modo', [['rodadas', 'Rodadas'], ['sobrevivencia', 'Até o chat errar']], 'mm-modo', 'rodadas');
  seg('opt-rounds', [10, 15, 20].map((n) => [n, String(n)]), 'mm-rounds', 10);
  seg('opt-time', [15, 20, 30].map((n) => [n, n + ' s']), 'mm-time', 20);
  Kit.secretKeys((k) => {
    if (!round || round.phase !== 'guess' || $('play').hidden) return false;
    if (k === '1' || k === '2') { lockGuess(Number(k)); return true; }
    return false;
  });
  $('start').addEventListener('click', startGame);
  $('mm-next').addEventListener('click', next);
  $('f-again').addEventListener('click', () => view('setup'));
  Kit.replay(startGame);
  placarPanel($('placar'));
  view('none');
  liveBar($('livebar'), onChat, onLiveChange);
  window.__mm = { chat: (m) => onChat(m), round: () => round, lock: lockGuess, reveal: () => reveal(), next: () => next(), itens, parOk, CATS };
})();
