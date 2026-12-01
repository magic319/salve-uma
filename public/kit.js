/*
 * Conteudinho — peças compartilhadas pelos jogos com o chat:
 *   Kit.el / Kit.$            criar e achar elementos
 *   Kit.coverUrl(song, size)  capa do Deezer
 *   Kit.player                trecho de 30 s do Deezer (play/stop/volume)
 *   Kit.liveBar(box, onMsg)   barra do chat da Kick (liga sozinha se já estiver conectado)
 *   Kit.Placar                placar da live: pontos dos viewers somados em todos os jogos
 *   Kit.placarPanel(box)      painel com o top 5 do placar
 *   Kit.norm(texto)           texto sem acento/maiúscula/pontuação, para comparar respostas
 * Precisa de live.js antes; para as músicas, de /game.js e /covers.js.
 */
(function () {
  const $ = (id) => document.getElementById(id);
  function el(tag, attrs, children) {
    const n = document.createElement(tag);
    Object.entries(attrs || {}).forEach(([k, v]) => {
      if (v === false || v == null) return;
      if (k === 'class') n.className = v; else if (k === 'text') n.textContent = v; else n.setAttribute(k, v === true ? '' : v);
    });
    (children || []).forEach((c) => c != null && c !== false && n.append(c));
    return n;
  }
  function load(key, fallback) { try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch { return fallback; } }
  function save(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* sem armazenamento */ } }
  const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  // ---------- capas e trechos do Deezer ----------
  const COVERS = window.COVERS || {};
  function coverUrl(song, size) {
    const c = COVERS[song.id];
    const md5 = Array.isArray(c) ? c[0] : null;
    return md5 ? 'https://cdn-images.dzcdn.net/images/cover/' + md5 + '/' + (size || 500) + 'x' + (size || 500) + '-000000-80-0-0.jpg' : null;
  }
  // O navegador pede o trecho direto ao Deezer (vale o país de quem joga); se falhar, o servidor tenta.
  let seq = 0;
  function jsonp(trackId, ms) {
    return new Promise((resolve, reject) => {
      const cb = '__kitdz' + (++seq) + '_' + Date.now();
      const s = document.createElement('script');
      const done = () => { clearTimeout(t); delete window[cb]; s.remove(); };
      const t = setTimeout(() => { done(); window[cb] = () => delete window[cb]; reject(new Error('tempo')); }, ms);
      window[cb] = (b) => { done(); b && !b.error ? resolve(b) : reject(new Error('deezer')); };
      s.onerror = () => { done(); reject(new Error('rede')); };
      s.src = 'https://api.deezer.com/track/' + encodeURIComponent(trackId) + '?output=jsonp&callback=' + cb;
      document.head.append(s);
    });
  }
  const previews = {};
  const expired = (u) => { const e = Number((String(u).match(/exp=(\d+)/) || [])[1]); return e ? e * 1000 - 60000 < Date.now() : false; };
  async function previewUrl(songId) {
    if (previews[songId] && !expired(previews[songId])) return previews[songId];
    const c = COVERS[songId];
    let url = null;
    if (Array.isArray(c)) { try { url = (await jsonp(c[1], 4000)).preview || null; } catch { /* servidor */ } }
    if (!url) {
      try { const r = await fetch('/api/preview?ids=' + encodeURIComponent(songId)); url = ((await r.json()).previews || {})[songId] || null; } catch { /* sem trecho */ }
    }
    if (url) previews[songId] = url;
    return url;
  }

  const audio = new Audio();
  audio.preload = 'auto';
  const player = {
    volume: Math.min(1, Math.max(0, Number(load('conteudinho:volume', load('salvauma:volume', 0.8))) || 0)),
    current: null,
    preload(songId) { previewUrl(songId); },
    async play(songId) {
      const url = await previewUrl(songId);
      if (!url) return false;
      if (player.current !== songId) { audio.src = url; player.current = songId; }
      audio.currentTime = 0;
      audio.volume = player.volume;
      try { await audio.play(); return true; } catch { return false; }
    },
    stop() { audio.pause(); },
    setVolume(v) { player.volume = v; audio.volume = v; save('conteudinho:volume', v); },
    audio
  };
  // controle de volume pronto: <label class="tool volume">
  function volumeControl() {
    const input = el('input', { type: 'range', min: '0', max: '1', step: '0.05', 'aria-label': 'Volume' });
    input.value = String(player.volume);
    const paint = () => input.style.setProperty('--fill', (player.volume * 100) + '%');
    input.addEventListener('input', () => { player.setVolume(Number(input.value)); paint(); });
    paint();
    return el('label', { class: 'tool volume' }, [el('span', { text: 'Volume' }), input]);
  }

  // ---------- atraso da live ----------
  // O chat vê tudo alguns segundos depois do streamer. O atraso medido (em segundos) fica salvo e os
  // jogos usam para: contar o acerto do streamer só depois desse tempo, contar as dicas no tempo do
  // chat e esperar o chat por esse tempo quando o cronômetro zera.
  const delaySec = () => Math.max(0, Math.min(30, Number(load('conteudinho:delay', 0)) || 0));
  const delayMs = () => delaySec() * 1000;

  // Mostra um código; o chat digita; o atraso é o tempo até as primeiras respostas, menos o tempo de digitar.
  function measureDelay(state, onDone) {
    const code = String(1000 + Math.floor(Math.random() * 9000));
    const seen = new Map();
    const status = el('p', { class: 'delay-status', text: 'Esperando o chat…' });
    const big = el('p', { class: 'delay-code', text: code });
    const cancel = el('button', { type: 'button', class: 'btn btn-ghost', text: 'Cancelar' });
    const modal = el('div', { class: 'delay-modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Medir atraso da live' }, [
      el('div', { class: 'delay-box' }, [el('p', { class: 'delay-title', text: 'Chat, digitem este número:' }), big, status, el('p', { class: 'note', text: 'Leva uns 15 segundos. Quanto mais gente digitar, melhor a medida.' }), cancel])
    ]);
    document.body.append(modal);
    let shownAt = 0, timer = null, idle = null, fakes = [];
    requestAnimationFrame(() => requestAnimationFrame(() => { shownAt = performance.now(); }));
    function finish(cancelled) {
      clearTimeout(timer); clearTimeout(idle); fakes.forEach(clearTimeout);
      state.calib = null;
      if (cancelled) { modal.remove(); return; }
      const times = [...seen.values()].sort((a, b) => a - b);
      cancel.textContent = 'Fechar';
      cancel.onclick = () => modal.remove();
      if (!times.length) { status.textContent = 'Ninguém digitou o código. Tente de novo quando o chat estiver ativo.'; return; }
      // mediana das primeiras respostas (até 5), menos ~1,5 s de quem leu e digitou rápido
      const first = times.slice(0, 5);
      const med = first[Math.floor((first.length - 1) / 2)];
      const sec = Math.max(0, Math.min(30, Math.round((med - 1.5) * 2) / 2));
      save('conteudinho:delay', sec);
      big.textContent = sec.toLocaleString('pt-BR') + ' s';
      status.textContent = 'Atraso medido com ' + times.length + (times.length === 1 ? ' resposta' : ' respostas') + '. Todos os jogos já usam esse valor.';
      cancel.textContent = 'Pronto';
      if (onDone) onDone(sec);
    }
    state.calib = (m) => {
      if (!m.user || seen.has(m.user) || !String(m.text).includes(code) || !shownAt) return false;
      seen.set(m.user, (performance.now() - shownAt) / 1000);
      status.textContent = seen.size + (seen.size === 1 ? ' pessoa digitou' : ' pessoas digitaram') + '…';
      if (seen.size >= 8) finish(false);
      // com poucas pessoas: termina 4 s depois da última resposta, se já tiver 3 ou mais
      else if (seen.size >= 3) { clearTimeout(idle); idle = setTimeout(() => finish(false), 4000); }
      return true;
    };
    cancel.onclick = () => finish(true);
    timer = setTimeout(() => finish(false), 15000);
    // chat de teste: algumas respostas chegando com uns 5 s de atraso
    if (state.channel === 'teste') fakes = [5.2, 5.9, 6.4, 7.1, 8].map((t, i) => setTimeout(() => { if (state.calib) state.calib({ user: 'teste' + i, name: 'teste' + i, text: code }); }, t * 1000));
  }

  // ---------- barra do chat ----------
  // Os jogos novos só funcionam com o chat conectado: sem chat, mostra o campo para conectar.
  function liveBar(box, onMsg, onChange) {
    const state = { on: false, channel: '', conn: null };
    const dot = el('span', { class: 'live-dot', 'aria-hidden': 'true' });
    const info = el('span', { class: 'live-info', role: 'status' });
    const input = el('input', { class: 'live-input', placeholder: 'nome do canal na Kick', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': 'Nome do canal na Kick' });
    const btn = el('button', { type: 'submit', class: 'btn' });
    const form = el('form', { class: 'live-form' }, [input, btn]);
    const delayBtn = el('button', { type: 'button', class: 'btn btn-ghost delay-btn' });
    const showDelay = () => { delayBtn.textContent = '⏱ ' + (delaySec() ? 'Atraso: ' + delaySec().toLocaleString('pt-BR') + ' s' : 'Medir atraso'); };
    delayBtn.title = 'Mede o atraso da live para o chat não ficar em desvantagem';
    delayBtn.addEventListener('click', () => measureDelay(state, showDelay));
    showDelay();
    // "?" com um balãozinho explicando para que serve
    const helpBtn = el('button', { type: 'button', class: 'delay-help-btn', 'aria-label': 'Para que serve medir o atraso?', 'aria-expanded': 'false', text: '?' });
    const bubble = el('span', { class: 'delay-bubble', role: 'tooltip', id: 'delay-bubble', text: 'O chat vê a sua live alguns segundos depois de você, e isso te dá vantagem. Clique em "Medir atraso" (caso você queira disputar com o chat) e peça para o chat digitar o número que aparecer: o site mede esse atraso e ajusta os jogos sozinho. Seu acerto só conta depois desse tempo, as dicas valem no tempo do chat e o cronômetro espera o chat antes de revelar.' });
    helpBtn.setAttribute('aria-describedby', 'delay-bubble');
    const help = el('span', { class: 'delay-help' }, [helpBtn, bubble]);
    helpBtn.addEventListener('click', () => { const on = !help.classList.contains('open'); help.classList.toggle('open', on); helpBtn.setAttribute('aria-expanded', String(on)); });
    document.addEventListener('click', (e) => { if (!help.contains(e.target)) { help.classList.remove('open'); helpBtn.setAttribute('aria-expanded', 'false'); } });
    helpBtn.addEventListener('keydown', (e) => { if (e.key === 'Escape') { help.classList.remove('open'); helpBtn.setAttribute('aria-expanded', 'false'); } });
    box.replaceChildren(el('div', { class: 'live-panel livebar' }, [dot, info, delayBtn, help, form]));
    function set(status, msg) {
      dot.dataset.status = status;
      const wasOn = state.on;
      state.on = status === 'on';
      info.textContent = msg || ({ connecting: 'Conectando ao chat…', on: 'Chat conectado: ' + state.channel, reconnecting: 'Reconectando ao chat…', off: 'Conecte o chat da sua live para jogar.' })[status] || '';
      info.classList.toggle('error', status === 'error');
      btn.textContent = state.conn ? 'Desconectar' : 'Conectar';
      input.hidden = !!state.conn;
      delayBtn.hidden = !state.on;
      help.hidden = !state.on;
      // ao abrir o jogo (chat conectado), o balão pisca rápido e some sozinho
      if (state.on && !state.helpShown) {
        state.helpShown = true;
        help.classList.add('flash');
        setTimeout(() => help.classList.remove('flash'), 3500);
      }
      if (wasOn !== state.on && onChange) onChange(state.on);
    }
    function start(channel) {
      state.channel = channel;
      Live.remember(channel);
      state.conn = Live.connect(channel, (m) => { if (state.calib && state.calib(m)) return; if (onMsg) onMsg(m); }, (s, msg) => {
        if (s === 'error') { stop(); Live.forget(); set('error', msg); return; }
        set(s, msg);
      });
      set('connecting');
    }
    function stop() { if (state.conn) state.conn.stop(); state.conn = null; set('off'); }
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (state.conn) { stop(); Live.forget(); return; }
      const ch = Live.cleanChannel(input.value);
      if (!ch) { input.focus(); return; }
      input.value = ch;
      start(ch);
    });
    const saved = Live.saved();
    input.value = saved.channel;
    set('off');
    if (saved.on && saved.channel) start(saved.channel);
    return state;
  }

  // ---------- placar da live ----------
  // Fica no navegador do streamer; soma os pontos de todos os jogos até ele zerar.
  const PKEY = 'conteudinho:placar';
  const Placar = {
    data() { return load(PKEY, { players: {} }); },
    add(user, name, pts) {
      if (!user || !pts) return;
      const d = Placar.data();
      const p = d.players[user] || (d.players[user] = { name, pts: 0, hits: 0 });
      p.name = name || p.name; p.pts += pts; p.hits += 1;
      save(PKEY, d);
      Placar.listeners.forEach((f) => f());
    },
    top(n) { return Object.values(Placar.data().players).sort((a, b) => b.pts - a.pts || b.hits - a.hits).slice(0, n || 5); },
    count() { return Object.keys(Placar.data().players).length; },
    reset() { save(PKEY, { players: {} }); Placar.listeners.forEach((f) => f()); },
    listeners: []
  };
  function placarPanel(box) {
    const list = el('ol', { class: 'placar-list' });
    const meta = el('p', { class: 'note placar-meta' });
    const reset = el('button', { type: 'button', class: 'tool', text: 'Zerar placar' });
    reset.addEventListener('click', () => { if (confirm('Zerar o placar da live? Os pontos de todos os viewers voltam a zero.')) Placar.reset(); });
    box.replaceChildren(el('section', { class: 'placar' }, [
      el('div', { class: 'placar-head' }, [el('h2', { text: 'Placar da live' }), reset]), list, meta
    ]));
    function paint() {
      const top = Placar.top(5);
      list.replaceChildren(...(top.length ? top.map((p, i) => el('li', {}, [
        el('span', { class: 'placar-pos', text: i === 0 ? '👑' : String(i + 1) }),
        el('span', { class: 'placar-name', text: p.name }),
        el('span', { class: 'placar-pts', text: p.pts + ' pts' })
      ])) : [el('li', { class: 'placar-empty', text: 'Ninguém pontuou ainda. Os pontos somam em todos os jogos da live.' })]));
      const n = Placar.count();
      meta.textContent = n ? n + (n === 1 ? ' pessoa pontuou' : ' pessoas pontuaram') + ' nesta live.' : '';
    }
    Placar.listeners.push(paint);
    paint();
  }

  // ---------- respostas digitadas, com tolerância ----------
  // Aceita sem acento/maiúscula/pontuação, sem o que está entre parênteses ou depois de
  // "feat.", sem artigo no começo, com erro pequeno de digitação (1 letra até 8, 2 até 15,
  // 3 acima) e com a resposta dentro de uma frase ("acho que é bad guy").
  function lev(a, b) {
    const m = a.length, n = b.length;
    let prev = Array.from({ length: n + 1 }, (_, j) => j);
    for (let i = 1; i <= m; i++) {
      const cur = [i];
      for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
    return prev[n];
  }
  const ARTICLE = /^(the|a|an|o|os|as|el|la|los|las|le|les)\s+/;
  function answerVariants(...names) {
    const out = new Set();
    names.flat().filter(Boolean).forEach((name) => {
      [name, name.replace(/\(.*?\)|\[.*?\]/g, ' '), name.split(/\s+-\s+/)[0], name.replace(/\s*\b(feat|ft|part)\b\.?\s.*$/i, '')].forEach((r) => {
        const n = norm(r);
        if (n) { out.add(n); out.add(n.replace(ARTICLE, '')); }
      });
    });
    return [...out].filter((v) => v.length >= 1);
  }
  function matchAnswer(guess, variants) {
    const g = norm(guess);
    if (!g) return false;
    for (const v of variants) {
      if (g === v) return true;
      const tol = v.length <= 4 ? 0 : v.length <= 8 ? 1 : v.length <= 15 ? 2 : 3;
      if (tol && Math.abs(g.length - v.length) <= tol && lev(g, v) <= tol) return true;
      if (v.length >= 5 && (' ' + g + ' ').includes(' ' + v + ' ')) return true;
    }
    return false;
  }

  // ---------- configuração dos jogos (botões que lembram a última escolha) ----------
  const setting = (key, def) => load('conteudinho:' + key, def);
  function seg(boxId, items, key, def, onPick) {
    const box = $(boxId);
    const cur = setting(key, def);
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
  // contagem regressiva: chama onTick(segundos) e onEnd() uma vez
  // depois do zero, espera o atraso da live (o chat vê o zero depois); onTick(segundos, esperandoChat)
  function countdown(seconds, onTick, onEnd) {
    const endsAt = Date.now() + seconds * 1000;
    const closeAt = endsAt + delayMs();
    let done = false;
    const step = () => {
      const now = Date.now();
      const left = Math.max(0, Math.ceil((endsAt - now) / 1000));
      onTick(left, left <= 0 && now < closeAt);
      if (now >= closeAt && !done) { done = true; clearInterval(t); onEnd(); }
    };
    const t = setInterval(step, 250);
    step();
    return { stop() { done = true; clearInterval(t); } };
  }

  // ranking final de uma partida: o chat (scores = {user: {name, pts, hits}}) com o streamer (me = {pts, hits})
  // no meio. Em empate de pontos o streamer fica na frente.
  function rankingFinal(titleEl, ledeEl, listEl, scores, me, rounds, extra) {
    const chat = Object.values(scores).sort((a, b) => b.pts - a.pts || b.hits - a.hits);
    const best = chat[0];
    const list = chat.concat([{ name: 'Você', pts: me.pts, hits: me.hits, me: true }])
      .sort((a, b) => b.pts - a.pts || (b.me ? 1 : 0) - (a.me ? 1 : 0) || b.hits - a.hits);
    const pos = list.findIndex((p) => p.me) + 1;
    titleEl.textContent = pos === 1 ? '🏆 Você ganhou do chat!' : '🏆 ' + list[0].name + ' ganhou';
    ledeEl.textContent = 'Você fez ' + me.pts + (me.pts === 1 ? ' ponto' : ' pontos') + ' em ' + rounds + ' rodadas e ficou em ' + pos + 'º lugar' +
      (best && pos === 1 ? (me.pts === best.pts ? ', empatado com ' + best.name + '.' : '. O melhor do chat fez ' + best.pts + '.') : '.') + (extra ? ' ' + extra : '');
    const shown = list.slice(0, 10);
    if (pos > 10) shown.push(list[pos - 1]);
    listEl.replaceChildren(...shown.map((p) => el('li', { class: p.me ? 'me' : '' }, [
      el('span', { class: 'sum-year', text: list.indexOf(p) === 0 ? '👑' : String(list.indexOf(p) + 1) }),
      el('span', { class: 'sum-song', text: p.me ? 'Você (streamer)' : p.name }),
      el('span', { class: 'sum-tag', text: p.pts + ' pts · ' + p.hits + (p.hits === 1 ? ' acerto' : ' acertos') })
    ])));
    return pos;
  }

  // texto do cronômetro: segundos, ou a espera pelo chat depois do zero
  const timerText = (left, waiting) => (waiting ? '⏳ chat…' : left + ' s');

  // palpite secreto pelo teclado: a live vê o mouse indo até um botão, mas não vê qual tecla foi apertada.
  // Ignora teclas digitadas em campos de texto. onKey(tecla) devolve true quando usou a tecla.
  function secretKeys(onKey) {
    document.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      const t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if (onKey(String(e.key).toLowerCase()) === true) e.preventDefault();
    });
  }

  window.Kit = { $, el, load, save, norm, shuffle, coverUrl, player, volumeControl, liveBar, Placar, placarPanel, answerVariants, matchAnswer, lev, setting, seg, countdown, rankingFinal, secretKeys, delayMs, delaySec, timerText };
})();
