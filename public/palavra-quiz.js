/*
 * Conteudinho — jogos de palavra secreta:
 *   'desenho'  Desenha aí: o streamer desenha a palavra numa tela no próprio site
 *   'mimica'   Mímica: o streamer faz a mímica na câmera
 * A palavra fica escondida (segurar para ver, ou numa janela separada que fica fora da live).
 * O chat chuta digitando (com tolerância a erro); 1º a acertar 15, 2º 12, 3º 10, depois 5.
 * Dicas: os tracinhos da palavra desde o começo, uma letra na metade do tempo e outra em 3/4.
 * "Posicionar palavra": uma caixinha que o streamer arrasta uma vez até ficar embaixo da webcam (o OBS
 * desenha a câmera por cima, então a live não vê); a posição fica salva e a palavra aparece ali sozinha.
 * Opção: a rodada acaba no 1º acerto (padrão, porque na Kick todo mundo vê a resposta no chat)
 * ou vai até o fim do tempo.
 */
window.PalavraQuiz = (function () {
  const { $, el, shuffle, liveBar, Placar, placarPanel, seg, setting, answerVariants, matchAnswer } = Kit;
  const TYPE_PTS = [15, 12, 10];
  let mode, cfg, words = [], idx = 0, round = null, timer = null, scores = {}, history = [], pop = null, board = null;

  const view = (name) => ['setup', 'play', 'final'].forEach((v) => { $(v).hidden = v !== name; });
  function onLiveChange(on) {
    if (!on && !$('play').hidden) return;
    if (on) { if ($('play').hidden && $('final').hidden) view('setup'); } else view('none');
  }
  const LISTS = () => (mode === 'desenho' ? PALAVRAS_DESENHO : PALAVRAS_MIMICA);
  const TEMAS = () => (mode === 'desenho' ? TEMAS_DESENHO : TEMAS_MIMICA);
  const P = (k, d) => setting((mode === 'desenho' ? 'wd-' : 'wm-') + k, d);

  // ---------- palavra escondida ----------
  // tracinhos com as letras já reveladas: "C _ _ _ _ _ _ _" (espaço e hífen aparecem)
  function maskOf(word, shown) {
    return [...word].map((ch, i) => (/[\p{L}\p{N}]/u.test(ch) ? (shown.has(i) ? ch.toUpperCase() : '_') : ch === ' ' ? '  ' : ch)).join(' ');
  }
  function revealLetter() {
    const hidden = [...round.word].map((ch, i) => i).filter((i) => /[\p{L}\p{N}]/u.test(round.word[i]) && !round.shown.has(i));
    if (hidden.length <= 1) return; // nunca entrega a palavra inteira
    round.shown.add(hidden[Math.floor(Math.random() * hidden.length)]);
    $('w-mask').textContent = maskOf(round.word, round.shown);
  }
  function openPopup() {
    pop = window.open('', 'conteudinho-palavra', 'width=440,height=240');
    if (!pop) { $('w-info').textContent = 'O navegador bloqueou a janela. Libere pop-ups para este site.'; return; }
    updatePopup();
  }
  function updatePopup() {
    if (!pop || pop.closed || !round) return;
    const d = pop.document;
    d.title = 'Palavra secreta · Conteudinho';
    d.body.style.cssText = 'margin:0;display:grid;place-items:center;height:100vh;background:#111;color:#fff;font-family:system-ui,sans-serif;text-align:center';
    d.body.innerHTML = '';
    const small = d.createElement('div'); small.textContent = 'Palavra ' + (idx + 1) + ' de ' + words.length + ' · deixe esta janela fora da live'; small.style.cssText = 'opacity:.6;font-size:13px;margin-bottom:8px';
    const big = d.createElement('div'); big.textContent = round.word; big.style.cssText = 'font-size:42px;font-weight:800';
    const box = d.createElement('div'); box.append(small, big); d.body.append(box);
  }

  // ---------- palavra embaixo da webcam ----------
  const CAM_KEY = 'conteudinho:cam-box';
  let cam = null, camEditing = false;
  const camPos = () => Kit.load(CAM_KEY, null);
  function camBox() {
    if (cam) return cam;
    const word = el('span', { class: 'cam-word' });
    const hint = el('span', { class: 'cam-hint', text: 'Arraste até ficar embaixo da sua câmera no OBS. Puxe o canto para mudar o tamanho.' });
    const done = el('button', { type: 'button', class: 'btn cam-done', text: 'Pronto' });
    const off = el('button', { type: 'button', class: 'btn btn-ghost cam-off', text: 'Não usar' });
    cam = el('div', { class: 'cam-box', hidden: '' }, [word, hint, el('span', { class: 'cam-actions' }, [done, off])]);
    document.body.append(cam);
    const place = (p) => {
      const w = Math.min(p.w, innerWidth), h = Math.min(p.h, innerHeight);
      cam.style.width = w + 'px'; cam.style.height = h + 'px';
      cam.style.left = Math.max(0, Math.min(innerWidth - w, p.x)) + 'px';
      cam.style.top = Math.max(0, Math.min(innerHeight - h, p.y)) + 'px';
    };
    const saveNow = () => { const r = cam.getBoundingClientRect(); Kit.save(CAM_KEY, { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) }); };
    place(camPos() || { x: innerWidth - 340, y: innerHeight - 230, w: 300, h: 170 });
    // arrastar (pela caixa toda, menos os botões e o canto de redimensionar)
    let drag = null;
    cam.addEventListener('pointerdown', (e) => {
      if (!camEditing || e.target.closest('button')) return;
      const r = cam.getBoundingClientRect();
      if (e.clientX > r.right - 18 && e.clientY > r.bottom - 18) return; // canto: redimensionar
      drag = { dx: e.clientX - r.left, dy: e.clientY - r.top };
      cam.setPointerCapture(e.pointerId);
      e.preventDefault();
    });
    cam.addEventListener('pointermove', (e) => { if (drag) place({ x: e.clientX - drag.dx, y: e.clientY - drag.dy, w: cam.offsetWidth, h: cam.offsetHeight }); });
    cam.addEventListener('pointerup', () => { if (drag) { drag = null; saveNow(); } });
    new ResizeObserver(() => { if (camEditing) saveNow(); }).observe(cam);
    done.addEventListener('click', () => { saveNow(); camEdit(false); });
    off.addEventListener('click', () => { Kit.save(CAM_KEY, null); camEdit(false); });
    addEventListener('resize', () => { const p = camPos(); if (p) place(p); });
    return cam;
  }
  function camEdit(on) {
    camEditing = on;
    const box = camBox();
    box.classList.toggle('editing', on);
    if (on && !camPos()) { const r = box.getBoundingClientRect(); Kit.save(CAM_KEY, { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) }); }
    updateCam();
    renderCamButtons();
  }
  // mostra a palavra na caixinha durante a rodada (preparar e valendo); some na revelação
  function updateCam() {
    if (!camPos() && !camEditing) { if (cam) cam.hidden = true; return; }
    const box = camBox();
    const live = round && (round.phase === 'ready' || round.phase === 'play') && !$('play').hidden;
    box.querySelector('.cam-word').textContent = camEditing ? (live ? round.word : 'PALAVRA') : live ? round.word : '';
    box.hidden = !(camEditing || live);
  }
  function camButton() {
    const b = el('button', { type: 'button', class: 'btn btn-ghost', text: camPos() ? '📍 Ajustar posição da palavra' : '📍 Posicionar palavra (embaixo da webcam)' });
    b.addEventListener('click', () => camEdit(!camEditing));
    return b;
  }
  function renderCamButtons() {
    if ($('w-cam-setup')) $('w-cam-setup').replaceChildren(camButton(), el('span', { class: 'note', text: camPos() ? ' A palavra aparece sozinha na caixinha posicionada.' : ' Opcional: a palavra aparece num lugar que a câmera cobre na live.' }));
  }

  // ---------- rodadas ----------
  function startGame() {
    cfg = { tema: P('tema', 'all'), rounds: Number(P('rounds', 8)), time: Number(P('time', mode === 'desenho' ? 90 : 60)), first: P('fim', 'primeiro') === 'primeiro' };
    const lists = LISTS();
    const pool = Object.entries(lists).filter(([k]) => cfg.tema === 'all' || k === cfg.tema).flatMap(([, v]) => v);
    // não repete o que já saiu nesta sessão
    words = Kit.fresh('palavra-' + mode, [...new Set(pool)], cfg.rounds);
    words.spare = shuffle(pool.filter((w) => !words.includes(w)));
    idx = 0; scores = {}; history = [];
    view('play');
    prepRound();
  }

  function prepRound() {
    clearInterval(timer);
    const word = words[idx];
    round = { word, phase: 'ready', solved: new Map(), shown: new Set(), variants: answerVariants(word), swaps: 0 };
    $('w-progress').textContent = 'Palavra ' + (idx + 1) + ' de ' + words.length;
    $('w-fill').style.width = (idx / words.length * 100) + '%';
    $('w-timer').textContent = '';
    $('w-mask').textContent = maskOf(word, round.shown);
    $('w-mask').hidden = true;
    $('w-feed').replaceChildren();
    $('w-feed').hidden = Kit.hideHits(); // com a opção "só no fim", a lista aparece na revelação
    $('w-result').replaceChildren();
    if (board) board.clear();
    renderReady();
    $('w-info').textContent = mode === 'desenho' ? 'Veja a palavra e clique em "Começar" quando estiver pronto para desenhar.' : 'Veja a palavra e clique em "Começar" quando estiver pronto para a mímica.';
    updatePopup();
    updateCam();
    Live.simulator(() => {
      if (!round || round.phase !== 'play') return 'kkkk';
      const r = Math.random();
      if (r < 0.3) return ['kkkk', 'que isso', 'desenha direito', 'é um bicho?', 'nossa'][Math.floor(Math.random() * 5)];
      if (r < 0.8) return shuffle(Object.values(LISTS()).flat())[0];
      return round.word.toLowerCase();
    });
  }

  function renderReady() {
    const peek = el('button', { type: 'button', class: 'btn btn-ghost w-peek', text: '👁 Segure para ver a palavra' });
    const show = (on) => { peek.textContent = on ? round.word : '👁 Segure para ver a palavra'; peek.classList.toggle('on', on); };
    peek.addEventListener('pointerdown', (e) => { e.preventDefault(); show(true); });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => peek.addEventListener(ev, () => show(false)));
    peek.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); show(true); } });
    peek.addEventListener('keyup', () => show(false));
    const popBtn = el('button', { type: 'button', class: 'btn btn-ghost', text: '🗗 Abrir em outra janela' });
    popBtn.addEventListener('click', openPopup);
    const swap = el('button', { type: 'button', class: 'btn btn-ghost', text: '🔄 Trocar palavra' });
    swap.addEventListener('click', () => {
      if (round.phase !== 'ready' || !words.spare.length) return;
      words[idx] = words.spare.shift();
      round.word = words[idx]; round.variants = answerVariants(round.word); round.shown = new Set(); round.swaps++;
      $('w-mask').textContent = maskOf(round.word, round.shown);
      updatePopup();
      updateCam();
      $('w-info').textContent = 'Palavra trocada (' + round.swaps + ').';
    });
    // Desenha aí: sem o botão de segurar (a palavra fica na caixinha da webcam ou na janela separada)
    $('w-tools').replaceChildren(...(mode === 'desenho' ? [] : [peek]), popBtn, swap, camButton());
    $('w-next').textContent = 'Começar ▶';
    $('w-skip').hidden = true;
  }

  function startPlay() {
    round.phase = 'play';
    updateCam();
    round.start = Kit.now();
    round.endsAt = round.start + cfg.time * 1000;
    // Desenha aí: os tracinhos só aparecem na metade do tempo (é a dica)
    $('w-mask').hidden = mode === 'desenho';
    // durante a rodada o botão de ver a palavra continua (segurar), mas sem trocar
    const peek = $('w-tools').querySelector('.w-peek');
    $('w-tools').replaceChildren(...(peek ? [peek] : []));
    $('w-next').textContent = 'Revelar';
    $('w-skip').hidden = false;
    $('w-info').textContent = 'Chat, digitem o que acham que é!';
    tick();
    timer = setInterval(tick, 250);
  }

  function tick() {
    if (round.phase !== 'play') return;
    const now = Kit.now();
    const left = Math.max(0, Math.ceil((round.endsAt - now) / 1000));
    Kit.timerSound(left);
    $('w-timer').textContent = Kit.timerText(left, left <= 0 && now < round.endsAt + Kit.delayMs());
    const frac = (now - round.start) / (cfg.time * 1000);
    if (mode === 'desenho') {
      if (frac >= 0.5 && !round.hint1) { round.hint1 = true; $('w-mask').hidden = false; $('w-info').textContent = 'Dica: os tracinhos da palavra!'; }
    } else {
      if (frac >= 0.5 && !round.hint1) { round.hint1 = true; revealLetter(); }
      if (frac >= 0.75 && !round.hint2) { round.hint2 = true; revealLetter(); }
    }
    if (now >= round.endsAt + Kit.delayMs()) reveal(false);
  }

  function onChat(msg) {
    if (!round || round.phase !== 'play' || !msg.user || round.solved.has(msg.user)) return;
    if (!matchAnswer(msg.text, round.variants)) return;
    const n = round.solved.size;
    const pts = TYPE_PTS[n] || 5;
    round.solved.set(msg.user, { name: msg.name, pts });
    const s = scores[msg.user] || (scores[msg.user] = { name: msg.name, pts: 0, hits: 0 });
    s.pts += pts; s.hits += 1; s.name = msg.name;
    Placar.add(msg.user, msg.name, pts);
    if (!Kit.hideHits()) Kit.sfx('acerto');
    if (n < 10) $('w-feed').append(el('li', { 'data-nome': (n === 0 ? '🥇 ' : n === 1 ? '🥈 ' : n === 2 ? '🥉 ' : (n + 1) + 'º ') + msg.name }, [el('span', { text: (n === 0 ? '🥇 ' : n === 1 ? '🥈 ' : n === 2 ? '🥉 ' : (n + 1) + 'º ') + Kit.HIDDEN }), el('span', { class: 'q-close-v', text: '+' + pts })]));
    if (!Kit.hideHits()) $('w-info').textContent = (n + 1) + ((n + 1) === 1 ? ' pessoa acertou' : ' pessoas acertaram');
    if (cfg.first) reveal(false);
  }

  function reveal(skipped) {
    if (round.phase !== 'play') return;
    Kit.sfx('revela');
    Kit.revealNames();
    round.phase = 'done';
    updateCam();
    clearInterval(timer);
    $('w-timer').textContent = '';
    $('w-skip').hidden = true;
    $('w-mask').textContent = round.word.toUpperCase();
    $('w-tools').replaceChildren();
    const n = round.solved.size;
    const first = [...round.solved.values()][0];
    $('w-result').replaceChildren(el('p', { class: 'c-locked ' + (n ? 'ok' : 'nok'), text: skipped ? 'Palavra pulada.' : n ? '✓ ' + first.name + ' acertou primeiro!' : '✗ Ninguém acertou.' }));
    $('w-info').textContent = n ? n + (n === 1 ? ' pessoa acertou.' : ' pessoas acertaram.') : '';
    history.push({ word: round.word, n, first: first ? first.name : null, skipped });
    $('w-next').textContent = idx === words.length - 1 ? 'Ver resultado →' : 'Próxima palavra →';
  }

  function next() {
    if (!round) return;
    if (round.phase === 'ready') return startPlay();
    if (round.phase === 'play') return reveal(false);
    if (idx < words.length - 1) { idx++; prepRound(); window.scrollTo(0, 0); } else finish();
  }

  function finish() {
    clearInterval(timer);
    Live.simulator(null);
    if (pop && !pop.closed) pop.close();
    if (cam) cam.hidden = true;
    const got = history.filter((h) => h.n).length;
    const ratio = history.length ? got / history.length : 0;
    $('f-title').textContent = (mode === 'desenho' ? '🎨 ' : '🎭 ') + 'O chat adivinhou ' + got + ' de ' + history.length;
    $('f-lede').textContent = ratio >= 0.8 ? (mode === 'desenho' ? 'Artista de verdade!' : 'Mímica de profissional!') : ratio >= 0.5 ? 'Mandou bem!' : ratio > 0 ? 'O chat sofreu um pouquinho.' : 'Ninguém entendeu nada. 😅';
    const list = Object.values(scores).sort((a, b) => b.pts - a.pts || b.hits - a.hits).slice(0, 10);
    $('f-list').replaceChildren(
      ...history.map((h) => el('li', { class: 'c-hist' }, [el('span', { class: 'sum-year', text: h.n ? '✓' : '✗' }), el('span', { class: 'sum-song' }, [document.createTextNode(h.word), el('small', { text: h.skipped ? 'pulada' : h.n ? 'primeiro: ' + h.first + ' · ' + h.n + (h.n === 1 ? ' acerto' : ' acertos') : 'ninguém acertou' })])])),
      ...(list.length ? [el('li', { class: 'w-rank-title' }, [el('span', { text: '' }), el('strong', { text: 'Quem mais acertou' })])] : []),
      ...list.map((p, i) => el('li', {}, [el('span', { class: 'sum-year', text: i === 0 ? '👑' : String(i + 1) }), el('span', { class: 'sum-song', text: p.name }), el('span', { class: 'sum-tag', text: p.pts + ' pts · ' + p.hits + (p.hits === 1 ? ' acerto' : ' acertos') })]))
    );
    view('final');
    window.scrollTo(0, 0);
  }

  // ---------- tela de desenho ----------
  function makeBoard(canvas, toolsBox) {
    const ctx = canvas.getContext('2d');
    const W = canvas.width, H = canvas.height;
    const COLORS = ['#111111', '#ffffff', '#e53935', '#fb8c00', '#fdd835', '#43a047', '#1e88e5', '#8e24aa', '#6d4c41', '#f48fb1', '#9e9e9e', '#00acc1'];
    const SIZES = [4, 10, 22];
    let color = COLORS[0], size = SIZES[1], eraser = false, strokes = [], cur = null;
    const bg = () => { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H); };
    function drawStroke(s) {
      ctx.strokeStyle = s.color; ctx.fillStyle = s.color; ctx.lineWidth = s.size; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      if (s.pts.length === 1) { ctx.beginPath(); ctx.arc(s.pts[0][0], s.pts[0][1], s.size / 2, 0, Math.PI * 2); ctx.fill(); return; }
      ctx.beginPath(); ctx.moveTo(s.pts[0][0], s.pts[0][1]);
      for (let i = 1; i < s.pts.length; i++) ctx.lineTo(s.pts[i][0], s.pts[i][1]);
      ctx.stroke();
    }
    const redraw = () => { bg(); strokes.forEach(drawStroke); };
    const pos = (e) => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) * W / r.width, (e.clientY - r.top) * H / r.height]; };
    canvas.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      canvas.setPointerCapture(e.pointerId);
      cur = { color: eraser ? '#ffffff' : color, size: eraser ? size * 2 : size, pts: [pos(e)] };
      strokes.push(cur);
      drawStroke(cur);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!cur) return;
      const p = pos(e);
      const last = cur.pts[cur.pts.length - 1];
      cur.pts.push(p);
      ctx.strokeStyle = cur.color; ctx.lineWidth = cur.size; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(last[0], last[1]); ctx.lineTo(p[0], p[1]); ctx.stroke();
    });
    ['pointerup', 'pointercancel'].forEach((ev) => canvas.addEventListener(ev, () => { cur = null; }));
    // ferramentas
    const sw = COLORS.map((c) => {
      const b = el('button', { type: 'button', class: 'w-color', 'aria-label': 'Cor ' + c, style: 'background:' + c });
      b.addEventListener('click', () => { color = c; eraser = false; mark(); });
      return b;
    });
    const sz = SIZES.map((n, i) => {
      const b = el('button', { type: 'button', class: 'w-size', 'aria-label': ['Fino', 'Médio', 'Grosso'][i] }, [el('span', { style: 'width:' + (n / 2 + 4) + 'px;height:' + (n / 2 + 4) + 'px' })]);
      b.addEventListener('click', () => { size = n; mark(); });
      return b;
    });
    const er = el('button', { type: 'button', class: 'btn btn-ghost w-tool', text: '🧽 Borracha' });
    er.addEventListener('click', () => { eraser = !eraser; mark(); });
    const undo = el('button', { type: 'button', class: 'btn btn-ghost w-tool', text: '↶ Desfazer' });
    undo.addEventListener('click', () => { strokes.pop(); redraw(); });
    const clr = el('button', { type: 'button', class: 'btn btn-ghost w-tool', text: '🗑 Limpar' });
    clr.addEventListener('click', () => { strokes = []; redraw(); });
    function mark() {
      sw.forEach((b, i) => b.classList.toggle('on', !eraser && COLORS[i] === color));
      sz.forEach((b, i) => b.classList.toggle('on', SIZES[i] === size));
      er.classList.toggle('on', eraser);
    }
    toolsBox.replaceChildren(el('div', { class: 'w-colors' }, sw), el('div', { class: 'w-sizes' }, sz), er, undo, clr);
    // atalho: Ctrl+Z desfaz
    document.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !$('play').hidden) { e.preventDefault(); strokes.pop(); redraw(); } });
    mark();
    redraw();
    return { clear() { strokes = []; redraw(); } };
  }

  function start(m) {
    mode = m;
    seg('opt-tema', [['all', 'Tudo']].concat(Object.entries(TEMAS())), (mode === 'desenho' ? 'wd-' : 'wm-') + 'tema', 'all');
    seg('opt-rounds', [5, 8, 12].map((n) => [n, String(n)]), (mode === 'desenho' ? 'wd-' : 'wm-') + 'rounds', 8);
    seg('opt-time', (mode === 'desenho' ? [60, 90, 120] : [45, 60, 90]).map((n) => [n, n + ' s']), (mode === 'desenho' ? 'wd-' : 'wm-') + 'time', mode === 'desenho' ? 90 : 60);
    renderCamButtons();
    seg('opt-fim', [['primeiro', 'No 1º acerto'], ['tempo', 'No fim do tempo']], (mode === 'desenho' ? 'wd-' : 'wm-') + 'fim', 'primeiro');
    if (mode === 'desenho') board = makeBoard($('w-canvas'), $('w-draw-tools'));
    Kit.hitsOption();
    $('start').addEventListener('click', startGame);
    $('w-next').addEventListener('click', next);
    $('w-skip').addEventListener('click', () => reveal(true));
    $('f-again').addEventListener('click', () => view('setup'));
    Kit.replay(startGame);
    placarPanel($('placar'));
    view('none');
    liveBar($('livebar'), onChat, onLiveChange);
    window.__pq = { word: () => round && round.word, phase: () => round && round.phase };
  }

  return { start };
})();
