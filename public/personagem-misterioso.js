/*
 * Conteudinho — Personagem misterioso: a IA (Claude) vira um personagem secreto.
 * O chat manda perguntas com "?" no chat; elas entram numa fila e o streamer clica em quais mandar
 * (ou escreve a dele). A IA responde no papel, sem dizer o nome (POST /api/personagem/pergunta).
 * O chat chuta o nome digitando: 1º 15, 2º 12, 3º 10, depois 5. Perto do fim aparecem os tracinhos.
 */
(function () {
  const { $, el, shuffle, liveBar, Placar, placarPanel, seg, setting, norm, lev, answerVariants } = Kit;
  const ME = '__streamer__';
  const PTS = [15, 12, 10];
  const ICONE = { futebol: '⚽', musica: '🎤', tv: '📺', ficcao: '🎬', esporte: '🏅', historia: '📜' };
  const mask = (t) => t.replace(/[\p{L}\p{N}]/gu, '_');
  let dados = { tipos: {}, lista: [] }, all = [], ownersOf = new Map();
  let cfg, items = [], idx = 0, round = null, timer = null, scores = {}, me = { pts: 0, hits: 0 };

  const view = (name) => ['setup', 'play', 'final'].forEach((v) => { $(v).hidden = v !== name; });
  function onLiveChange(on) {
    if (!on && !$('play').hidden) return;
    if (on) { if ($('play').hidden && $('final').hidden) view('setup'); } else view('none');
  }

  // ---------- conferir chutes (como em nome-quiz.js) ----------
  const variantsOf = (it) => answerVariants(it.nome, it.alt);
  function buildOwners() {
    ownersOf = new Map();
    all.forEach((it) => variantsOf(it).forEach((v) => { if (!ownersOf.has(v)) ownersOf.set(v, new Set()); ownersOf.get(v).add(it.id); }));
  }
  // "você é o Goku?" também é chute (e não entra na fila de perguntas)
  const FILL = /^(acho que (e |eh )?|eu acho que (e )?|voce e (o |a )?|voce eh (o |a )?|vc e (o |a )?|vc eh (o |a )?|tu e (o |a )?|e (o |a )?|eh (o |a )?|sera (que e )?|sera que voce e (o |a )?|foi (o |a )?)/;
  const limpo = (text) => { let g = norm(text); for (let i = 0; i < 2; i++) g = g.replace(FILL, ''); return g; };
  function isNameGuess(text) {
    const g = limpo(text);
    return !!g && (ownersOf.has(g) || ownersOf.has(g.replace(/^(o|a|os|as)\s+/, '')));
  }
  function isRight(text, it, variants) {
    const g = limpo(text);
    if (!g) return false;
    const owners = ownersOf.get(g) || ownersOf.get(g.replace(/^(o|a|os|as)\s+/, ''));
    if (owners) return owners.has(it.id);
    return variants.some((v) => {
      const tol = v.length <= 6 ? 0 : v.length <= 12 ? 1 : 2;
      return tol && Math.abs(g.length - v.length) <= tol && lev(g, v) <= tol;
    });
  }

  // ---------- rodadas ----------
  const novaSessao = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => (b % 36).toString(36)).join('') + Date.now().toString(36);
  function startGame() {
    cfg = { tipo: setting('pm-tipo', 'all'), rounds: Number(setting('pm-rounds', 5)), time: Number(setting('pm-time', 150)) };
    let pool = all.filter((x) => cfg.tipo === 'all' || x.tipo === cfg.tipo);
    if (pool.length < 3) pool = all;
    items = Kit.fresh('personagem', pool, cfg.rounds, (x) => x.id);
    idx = 0; scores = {}; me = { pts: 0, hits: 0 };
    view('play');
    startRound();
  }

  function startRound() {
    clearInterval(timer);
    const it = items[idx];
    round = { it, open: true, start: Kit.now(), endsAt: Kit.now() + cfg.time * 1000, solved: new Map(), variants: variantsOf(it), tries: 0, sessao: novaSessao(), fila: [], ja: new Set(), perguntou: new Set(), feitas: 0, max: 15, pendente: false };
    round.hintAt = round.start + cfg.time * 600;
    $('pm-progress').textContent = 'Rodada ' + (idx + 1) + ' de ' + items.length;
    $('pm-fill').style.width = (idx / items.length * 100) + '%';
    $('pm-avatar').className = 'pm-avatar';
    $('pm-avatar').replaceChildren(el('span', { class: 'pm-avatar-q', text: '?' }), el('span', { class: 'pm-avatar-tipo', text: ICONE[it.tipo] || '❔', 'aria-hidden': 'true' }));
    $('pm-tipo').textContent = dados.tipos[it.tipo] || '';
    $('pm-conversa').replaceChildren(el('li', { class: 'pm-bolha pm-r pm-intro' }, [el('span', { class: 'pm-mini', text: '?', 'aria-hidden': 'true' }), el('span', { class: 'pm-txt', text: 'Oi, live! Eu sou um personagem secreto. Façam perguntas de sim ou não e tentem descobrir quem eu sou.' })]));
    const m = el('span', { class: 'q-mask', text: mask(it.nome) }); m.hidden = true;
    $('pm-ask').replaceChildren(document.createTextNode('Quem sou eu?'), m, el('small', { class: 'q-hint', text: 'Perto do fim aparecem os tracinhos do nome' }));
    $('pm-q').disabled = false; $('pm-q-go').disabled = false; $('pm-q').value = '';
    renderContador();
    renderFila();
    renderPalpite();
    $('pm-info').textContent = Kit.hideHits() ? 'Quem acertou aparece só no fim da rodada.' : 'Ninguém acertou ainda.';
    $('pm-next').textContent = 'Revelar agora';
    $('pm-erro').textContent = '';
    // chat de teste: perguntas, chutes errados e, às vezes, o nome certo
    const PERG = ['você é homem?', 'você é mulher?', 'você é de verdade?', 'você é brasileiro?', 'você canta?', 'você é de desenho?', 'você joga futebol?', 'você ainda está vivo?', 'você é famoso na internet?', 'você tem superpoderes?', 'você tem mais de 50 anos?', 'você aparece na TV?', 'você é de algum filme?', 'você é de game?', 'você é europeu?', 'você é americano?', 'você já ganhou uma Copa?', 'você é animal?', 'você usa capa?', 'você é rico?', 'você nasceu antes de 1950?', 'você é atleta?', 'você é youtuber?', 'você tem bigode?', 'você é vilão?', 'você é criança?', 'você é de anime?', 'você toca algum instrumento?', 'você é da Disney?', 'você é cientista?'];
    Live.simulator(() => {
      const r = Math.random();
      if (r < 0.1) return PERG[Math.floor(Math.random() * PERG.length)];
      if (r < 0.55) return shuffle(all.slice())[0].nome;
      if (r < 0.62) return 'você é o ' + it.nome.toLowerCase() + '?';
      return ['kkkk', 'sei la', 'pergunta se é homem', 'muito difícil', 'é o meu pai'][Math.floor(Math.random() * 5)];
    });
    tick();
    timer = setInterval(tick, 200);
    setTimeout(() => $('pm-q').focus({ preventScroll: true }), 50);
  }

  function tick() {
    const t = Kit.now();
    const left = Math.max(0, Math.ceil((round.endsAt - t) / 1000));
    if (round.open) Kit.timerSound(left);
    const waiting = left <= 0 && t < round.endsAt + Kit.delayMs();
    $('pm-timer').textContent = round.open ? Kit.timerText(left, waiting) : '';
    if (round.open && round.hintAt && t >= round.hintAt) {
      round.hintAt = 0;
      const m = $('pm-ask').querySelector('.q-mask'); if (m) m.hidden = false;
      const h = $('pm-ask').querySelector('.q-hint'); if (h) { h.textContent = 'Dica: os tracinhos do nome'; h.classList.add('on'); }
    }
    if (round.open && t >= round.endsAt + Kit.delayMs()) reveal();
  }

  // ---------- perguntas ----------
  function renderContador() {
    $('pm-cont').textContent = round.feitas + ' de ' + round.max + ' perguntas';
  }
  // fila parada: pergunta nova entra no fim e a lista não pula (dá tempo de ler); aparecem 6 por vez
  const VISIVEIS = 6;
  const tirar = (q) => { round.fila = round.fila.filter((x) => x !== q); };
  function itemFila(q) {
    const b = el('button', { type: 'button', class: 'pm-fila-item', title: 'Mandar esta pergunta' }, [
      el('span', { class: 'pm-fila-nick', text: q.name }),
      el('span', { class: 'pm-fila-txt', text: q.text }),
      el('span', { class: 'pm-fila-ir', text: 'Perguntar →', 'aria-hidden': 'true' })
    ]);
    b.addEventListener('click', () => { tirar(q); perguntar(q.text, q.name); });
    const x = el('button', { type: 'button', class: 'pm-fila-x', title: 'Descartar', 'aria-label': 'Descartar a pergunta de ' + q.name, text: '✕' });
    x.addEventListener('click', () => { tirar(q); renderFila(); });
    const li = el('li', { class: 'pm-fila-li' }, [b, x]);
    li._q = q;
    return li;
  }
  function renderFila() {
    const box = $('pm-fila');
    const vis = round.fila.slice(0, VISIVEIS);
    const bloqueado = !round.open || round.pendente || round.feitas >= round.max;
    if (!vis.length) box.replaceChildren(el('li', { class: 'pm-fila-vazia', text: round.open ? 'Quando alguém do chat mandar uma pergunta terminando com "?", ela aparece aqui.' : 'Rodada encerrada.' }));
    else {
      // só mexe no que mudou: o que já estava na tela fica parado
      box.querySelectorAll('.pm-fila-vazia').forEach((x) => x.remove());
      const naTela = new Map([...box.children].map((li) => [li._q, li]));
      naTela.forEach((li, q) => { if (!vis.includes(q)) li.remove(); });
      vis.forEach((q, i) => {
        const li = naTela.get(q) || itemFila(q);
        li.querySelector('.pm-fila-item').disabled = bloqueado;
        if (box.children[i] !== li) box.insertBefore(li, box.children[i] || null);
      });
    }
    const resto = round.fila.length - vis.length;
    $('pm-fila-mais').textContent = resto > 0 ? '+' + resto + (resto === 1 ? ' pergunta esperando' : ' perguntas esperando') : '';
    $('pm-fila-n').textContent = round.fila.length ? String(round.fila.length) : '';
    $('pm-fila-limpar').hidden = !round.fila.length || !round.open;
  }
  function bolha(cls, autor, texto) {
    const li = el('li', { class: 'pm-bolha ' + cls }, [autor ? el('span', { class: 'pm-autor', text: autor }) : null, el('span', { class: 'pm-txt', text: texto })]);
    if (/pm-r/.test(cls)) li.prepend(el('span', { class: 'pm-mini', text: '?', 'aria-hidden': 'true' }));
    $('pm-conversa').append(li);
    li.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    return li;
  }
  const SELO = { sim: ['Sim', 'pm-sim'], nao: ['Não', 'pm-nao'], talvez: ['Mais ou menos', 'pm-talvez'] };
  async function perguntar(texto, autor) {
    texto = String(texto || '').replace(/\s+/g, ' ').trim().slice(0, 200);
    if (!round || !round.open || round.pendente || texto.length < 3) return;
    if (round.feitas >= round.max) { $('pm-erro').textContent = 'Acabaram as perguntas desta rodada: hora de chutar!'; return; }
    const r = round;
    r.pendente = true;
    $('pm-erro').textContent = '';
    $('pm-q-go').disabled = true;
    r.ja.add(norm(texto));
    r.fila = []; // pergunta feita: a fila começa do zero
    renderFila();
    bolha('pm-p', autor ? autor + ' perguntou' : 'Você perguntou', texto);
    const pensando = bolha('pm-r pm-pensando', '', 'pensando…');
    let j = {};
    try {
      const res = await fetch('/api/personagem/pergunta', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: r.it.id, pergunta: texto, sessao: r.sessao }) });
      j = await res.json().catch(() => ({}));
      if (!res.ok && !j.error) j.error = 'O personagem não conseguiu responder. Tenta de novo.';
    } catch { j = { error: 'Sem conexão com o site. Tenta de novo.' }; }
    r.pendente = false;
    if (round !== r) return; // a rodada já mudou
    $('pm-q-go').disabled = !r.open;
    if (j.off) j.error = 'O personagem está dormindo: a IA não está ligada neste site agora.';
    if (j.error) {
      pensando.remove();
      $('pm-erro').textContent = j.error;
    } else {
      r.feitas = j.n || r.feitas + 1;
      if (j.max) r.max = j.max;
      pensando.className = 'pm-bolha pm-r';
      const selo = SELO[j.tipo];
      // o selo já diz Sim/Não/Mais ou menos: a mesma palavra no começo do texto sai ("Sim! Com certeza" -> "Com certeza")
      const resto = selo ? String(j.resposta).replace(/^\s*(sim|n[ãa]o|mais ou menos|hmm+,?\s*mais ou menos)[\s!.,…-]*/i, '').trim() : j.resposta;
      pensando.replaceChildren(...[el('span', { class: 'pm-mini', text: '?', 'aria-hidden': 'true' }), selo ? el('span', { class: 'pm-selo ' + selo[1], text: selo[0] }) : null, resto ? el('span', { class: 'pm-txt', text: resto.charAt(0).toUpperCase() + resto.slice(1) }) : null].filter(Boolean));
      pensando.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      Kit.sfx('revela');
      renderContador();
    }
    renderFila();
  }

  // ---------- palpite do streamer ----------
  function renderPalpite() {
    const input = el('input', { type: 'text', placeholder: 'Seu chute: quem é', class: 'live-input secret', id: 'pm-mine', autocomplete: 'off', 'aria-label': 'Seu chute' });
    const go = el('button', { type: 'button', class: 'btn btn-ghost', text: 'Chutar' });
    const doGuess = () => {
      const v = input.value.trim();
      if (!round.open || round.meCommit || !v) { input.focus(); return; }
      round.tries++;
      input.value = '';
      if (!isRight(v, round.it, round.variants)) { $('pm-me').textContent = '✗ Errou (chute ' + round.tries + '). Chuta de novo!'; input.focus(); return; }
      input.disabled = true; go.disabled = true;
      const r = round;
      r.meCommit = () => {
        if (r.meDone) return;
        r.meDone = true; clearTimeout(r.meTimer);
        const pos = r.solved.size;
        const pts = PTS[pos] || 5;
        r.solved.set(ME, { name: 'Você', pts });
        award(ME, 'Você', pts);
        if (round === r) { $('pm-me').textContent = Kit.hideHits() ? '✓ Você acertou! A posição aparece no fim da rodada.' : '✓ Você acertou em ' + (pos + 1) + 'º! +' + pts; addFeed('Você', pts, pos + 1, true); }
      };
      if (Kit.delayMs()) { $('pm-me').textContent = '✓ Acertou! Sua posição entra daqui a ' + Kit.delaySec().toLocaleString('pt-BR') + ' s (atraso da live).'; r.meTimer = setTimeout(r.meCommit, Kit.delayMs()); } else r.meCommit();
    };
    go.addEventListener('click', doGuess);
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') doGuess(); });
    $('pm-palpite').replaceChildren(el('div', { class: 'q-year-form' }, [input, go]));
    $('pm-feed').replaceChildren();
    $('pm-feed').hidden = Kit.hideHits();
    $('pm-me').textContent = 'Você joga junto: chute quantas vezes quiser.';
  }

  // ---------- chat ----------
  function addFeed(name, pts, n, mine) {
    if (n > 10 && !mine) return;
    const pos = n === 1 ? '🥇 ' : n === 2 ? '🥈 ' : n === 3 ? '🥉 ' : n + 'º ';
    $('pm-feed').append(el('li', { class: mine ? 'me' : '', ...(mine ? {} : { 'data-nome': pos + name }) }, [el('span', { text: pos + (mine ? name : Kit.HIDDEN) }), el('span', { class: 'q-close-v', text: '+' + pts })]));
  }
  function award(user, name, pts) {
    if (user === ME) { me.pts += pts; me.hits += 1; return; }
    const s = scores[user] || (scores[user] = { name, pts: 0, hits: 0 });
    s.pts += pts; s.hits += 1; s.name = name;
    Placar.add(user, name, pts);
  }
  function onChat(msg) {
    if (!round || !round.open || !msg.user) return;
    const text = String(msg.text || '');
    if (!round.solved.has(msg.user) && isRight(text, round.it, round.variants)) {
      const pts = PTS[round.solved.size] || 5;
      round.solved.set(msg.user, { name: msg.name, pts });
      award(msg.user, msg.name, pts);
      if (!Kit.hideHits()) Kit.sfx('acerto');
      const n = round.solved.size, chatN = n - (round.solved.has(ME) ? 1 : 0);
      if (!Kit.hideHits()) $('pm-info').textContent = chatN + (chatN === 1 ? ' pessoa do chat acertou' : ' pessoas do chat acertaram');
      addFeed(msg.name, pts, n, false);
      return;
    }
    // pergunta para a fila: só mensagem que termina com "?" (e não é chute de nome);
    // repetida ou já perguntada não entra
    const q = text.replace(/\s+/g, ' ').trim();
    if (!/\?[\s?!.]*$/.test(q) || isNameGuess(q)) return;
    // pelo menos 2 palavras de verdade ("kkkk ?" e "???" não são pergunta)
    const palavras = (q.match(/[\p{L}]{2,}/gu) || []).filter((w) => !/^(k+|(ha)+h?|(he)+h?|(hu)+|rs+|aff|oxe)$/i.test(w));
    if (q.length < 6 || q.length > 160 || palavras.length < 2) return;
    const k = norm(q);
    // 1 pergunta por pessoa por rodada (mesmo que a fila tenha sido limpa)
    if (round.perguntou.has(msg.user) || round.ja.has(k) || round.fila.length >= 40 || round.fila.some((x) => norm(x.text) === k)) return;
    round.perguntou.add(msg.user);
    round.fila.push({ user: msg.user, name: msg.name, text: q });
    clearTimeout(round.filaT);
    round.filaT = setTimeout(renderFila, 200); // o chat rápido não redesenha a cada mensagem
  }

  function reveal() {
    if (!round.open) return;
    if (round.meCommit) round.meCommit();
    Kit.sfx('revela');
    Kit.revealNames();
    round.open = false;
    clearInterval(timer);
    $('pm-timer').textContent = '';
    const it = round.it;
    const mine = round.solved.get(ME);
    const chatN = round.solved.size - (mine ? 1 : 0);
    $('pm-info').textContent = chatN ? chatN + (chatN === 1 ? ' pessoa do chat acertou.' : ' pessoas do chat acertaram.') : 'Ninguém do chat acertou.';
    if (!mine) $('pm-me').textContent = round.tries ? '✗ Você não acertou essa.' : 'Você não chutou.';
    const inp = $('pm-mine'); if (inp) inp.disabled = true;
    $('pm-q').disabled = true; $('pm-q-go').disabled = true;
    $('pm-avatar').className = 'pm-avatar pm-revelado';
    $('pm-avatar').replaceChildren(el('span', { class: 'pm-avatar-tipo pm-grande', text: ICONE[it.tipo] || '❔', 'aria-hidden': 'true' }));
    $('pm-ask').replaceChildren(el('span', { class: 'q-song', text: it.nome }), el('small', { text: it.dica }));
    renderFila();
    $('pm-next').textContent = idx === items.length - 1 ? 'Ver resultado →' : 'Próxima →';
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

  async function start() {
    placarPanel($('placar'));
    view('none');
    try { dados = await (await fetch('/data/personagens.json')).json(); } catch { $('pm-carregando').textContent = 'Não deu para carregar os personagens. Recarregue a página.'; return; }
    $('pm-carregando').hidden = true;
    all = dados.lista;
    buildOwners();
    seg('opt-tipo', [['all', 'Tudo']].concat(Object.entries(dados.tipos)), 'pm-tipo', 'all');
    seg('opt-rounds', [3, 5, 8].map((n) => [n, String(n)]), 'pm-rounds', 5);
    seg('opt-time', [[90, '1min30'], [150, '2min30'], [240, '4 min']], 'pm-time', 150);
    Kit.hitsOption();
    $('start').addEventListener('click', startGame);
    $('pm-next').addEventListener('click', next);
    $('f-again').addEventListener('click', () => view('setup'));
    const enviar = () => { const v = $('pm-q').value; if (v.trim().length >= 3 && round && round.open && !round.pendente) { $('pm-q').value = ''; perguntar(v, ''); } };
    $('pm-q-go').addEventListener('click', enviar);
    $('pm-fila-limpar').addEventListener('click', () => { if (round) { round.fila = []; renderFila(); } });
    $('pm-q').addEventListener('keydown', (e) => { if (e.key === 'Enter') enviar(); });
    Kit.replay(startGame);
    liveBar($('livebar'), onChat, onLiveChange);
    window.__pm = { chat: (m) => onChat(m), item: () => round && round.it, perguntar, isRight: (t, id) => { const it = all.find((x) => x.id === id); return isRight(t, it, variantsOf(it)); }, all: () => all, round: () => round };
  }

  start();
})();
