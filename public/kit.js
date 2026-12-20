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

  // ---------- avisos de erro ----------
  // Erro de JavaScript num jogo vai para o servidor (página, mensagem, navegador; nada do chat).
  (function () {
    let sent = 0;
    const seen = new Set();
    function report(msg, stack, src) {
      if (sent >= 5 || !msg) return;
      if (src && !String(src).startsWith(location.origin)) return; // extensão do navegador, não é do site
      const key = String(msg).slice(0, 200);
      if (seen.has(key)) return;
      seen.add(key); sent++;
      const body = JSON.stringify({ page: location.pathname, msg: key, stack: String(stack || '').slice(0, 800), ua: navigator.userAgent.slice(0, 200) });
      try { fetch('/api/erro', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true }).catch(() => {}); } catch { /* sem rede */ }
    }
    addEventListener('error', (e) => report(e.message, e.error && e.error.stack, e.filename));
    addEventListener('unhandledrejection', (e) => { const r = e.reason || {}; report(r.message || String(r), r.stack, location.origin); });
  })();

  // ---------- relógio do jogo (com pausa) ----------
  // Os jogos medem o tempo com Kit.now(): durante a pausa ele para, então o cronômetro congela.
  let pausedAt = 0, pausedTotal = 0;
  const pauseListeners = [];
  const now = () => Date.now() - pausedTotal - (pausedAt ? Date.now() - pausedAt : 0);
  const isPaused = () => !!pausedAt;
  let audioWasPlaying = false;
  function setPaused(on) {
    if (on === isPaused()) return;
    if (on) { pausedAt = Date.now(); audioWasPlaying = !audio.paused; audio.pause(); }
    else { pausedTotal += Date.now() - pausedAt; pausedAt = 0; if (audioWasPlaying) audio.play().catch(() => {}); }
    pauseListeners.forEach((f) => f(on));
  }
  // aviso de pausa por cima da página
  let pauseBox = null;
  pauseListeners.push((on) => {
    if (!pauseBox) {
      const go = el('button', { type: 'button', class: 'btn btn-live', text: '▶ Continuar' });
      go.addEventListener('click', () => setPaused(false));
      pauseBox = el('div', { class: 'pause-box', role: 'status' }, [el('strong', { text: '⏸ Pausado' }), el('span', { text: 'O tempo parou e as respostas do chat não contam até continuar.' }), go]);
      document.body.append(pauseBox);
    }
    pauseBox.hidden = !on;
  });
  // tecla P pausa/continua (fora de campos de texto)
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || String(e.key).toLowerCase() !== 'p') return;
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    if (!document.querySelector('.pause-btn:not([hidden])')) return;
    e.preventDefault();
    setPaused(!isPaused());
  });

  // ---------- sons ----------
  // Sons curtos gerados pelo navegador (sem arquivos). Liga/desliga na barra do chat.
  let actx = null, lastHit = 0, lastLeft = null;
  const soundsOn = () => load('conteudinho:sons', true) !== false;
  function tone(freq, dur, type, vol, at) {
    const o = actx.createOscillator(), g = actx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vol, at + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g).connect(actx.destination);
    o.start(at); o.stop(at + dur + 0.02);
  }
  function sfx(kind) {
    if (!soundsOn() || isPaused()) return;
    try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume(); } catch { return; }
    const t = actx.currentTime;
    if (kind === 'acerto') { if (Date.now() - lastHit < 180) return; lastHit = Date.now(); tone(880, 0.09, 'sine', 0.16, t); tone(1320, 0.14, 'sine', 0.13, t + 0.07); }
    else if (kind === 'tick') tone(1000, 0.05, 'sine', 0.09, t);
    else if (kind === 'fim') { tone(330, 0.18, 'triangle', 0.14, t); tone(220, 0.3, 'triangle', 0.14, t + 0.16); }
    else if (kind === 'revela') [523, 659, 784].forEach((f, i) => tone(f, 0.35, 'sine', 0.1, t + i * 0.06));
  }
  // bipe nos últimos 3 segundos e som de fim; chamar a cada atualização do cronômetro
  function timerSound(left) {
    if (left === lastLeft) return;
    if (left > 0 && left <= 3) sfx('tick');
    else if (left === 0 && lastLeft !== null && lastLeft > 0) sfx('fim');
    lastLeft = left;
  }

  // ---------- atraso da live ----------
  // O chat vê tudo alguns segundos depois do streamer. O atraso medido (em segundos) fica salvo e os
  // jogos usam para: contar o acerto do streamer só depois desse tempo, contar as dicas no tempo do
  // chat e esperar o chat por esse tempo quando o cronômetro zera.
  const delaySec = () => Math.max(0, Math.min(30, Number(load('conteudinho:delay', 0)) || 0));
  const delayMs = () => delaySec() * 1000;

  // Ajuste fino do atraso (−/+ 0,5 s), medir de novo ou zerar. Abre ao clicar no botão do atraso.
  function delayAdjust(state, onDone, msg) {
    const val = el('p', { class: 'delay-code' });
    const show = () => { val.textContent = delaySec().toLocaleString('pt-BR') + ' s'; };
    const set = (v) => { save('conteudinho:delay', Math.max(0, Math.min(30, Math.round(v * 2) / 2))); show(); if (onDone) onDone(delaySec()); };
    const minus = el('button', { type: 'button', class: 'btn btn-ghost', text: '− 0,5 s', 'aria-label': 'Diminuir meio segundo' });
    const plus = el('button', { type: 'button', class: 'btn btn-ghost', text: '+ 0,5 s', 'aria-label': 'Aumentar meio segundo' });
    const again = el('button', { type: 'button', class: 'btn btn-ghost', text: 'Medir de novo' });
    const zero = el('button', { type: 'button', class: 'btn btn-ghost', text: 'Sem atraso' });
    const done = el('button', { type: 'button', class: 'btn btn-live', text: 'Pronto' });
    const modal = el('div', { class: 'delay-modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Atraso da live' }, [
      el('div', { class: 'delay-box' }, [
        el('p', { class: 'delay-title', text: 'Atraso da live' }), val,
        el('div', { class: 'delay-row' }, [minus, plus]),
        el('p', { class: 'delay-status', text: msg || 'O chat vê a live esse tanto de tempo depois de você.' }),
        el('div', { class: 'delay-row' }, [again, zero, done])
      ])
    ]);
    minus.addEventListener('click', () => set(delaySec() - 0.5));
    plus.addEventListener('click', () => set(delaySec() + 0.5));
    zero.addEventListener('click', () => set(0));
    again.addEventListener('click', () => { modal.remove(); measureDelay(state, onDone); });
    done.addEventListener('click', () => modal.remove());
    modal.addEventListener('keydown', (e) => { if (e.key === 'Escape') modal.remove(); });
    show();
    document.body.append(modal);
    done.focus();
  }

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
      // a resposta mais rápida, menos ~2 s de ler o número, digitar e enviar
      // (a mediana puxava para cima com quem digita devagar)
      const sec = Math.max(0, Math.min(30, Math.round((times[0] - 2) * 2) / 2));
      save('conteudinho:delay', sec);
      if (onDone) onDone(sec);
      modal.remove();
      delayAdjust(state, onDone, 'Medido com ' + times.length + (times.length === 1 ? ' resposta' : ' respostas') + '. Se achar que ficou alto ou baixo, ajuste aqui.');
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
  // opts.semAtraso: o modo não depende do atraso da live (some o "Medir atraso")
  function liveBar(box, onMsg, onChange, opts) {
    const state = { on: false, channel: '', conn: null };
    const dot = el('span', { class: 'live-dot', 'aria-hidden': 'true' });
    const info = el('span', { class: 'live-info', role: 'status' });
    const input = el('input', { class: 'live-input', placeholder: 'nome do canal na Kick', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': 'Nome do canal na Kick' });
    const btn = el('button', { type: 'submit', class: 'btn' });
    // entrar com a conta da Kick (API oficial): só aparece se o site tiver o login configurado
    const kickBtn = el('button', { type: 'button', class: 'btn btn-kick', hidden: true, text: 'Entrar com a Kick' });
    kickBtn.title = 'Pela API oficial da Kick: mais estável e com menos atraso no chat e nos votos do que conectar pelo nome';
    kickBtn.addEventListener('click', () => Live.login());
    Live.oficialOn().then((on) => { state.kickOn = on; kickBtn.hidden = !on || !!state.conn; });
    const form = el('form', { class: 'live-form' }, [input, btn, kickBtn]);
    const delayBtn = el('button', { type: 'button', class: 'btn btn-ghost delay-btn' });
    const showDelay = () => { delayBtn.textContent = '⏱ ' + (delaySec() ? 'Atraso: ' + delaySec().toLocaleString('pt-BR') + ' s' : 'Medir atraso'); };
    delayBtn.title = 'Mede o atraso da live para o chat não ficar em desvantagem';
    delayBtn.addEventListener('click', () => (delaySec() ? delayAdjust(state, showDelay) : measureDelay(state, showDelay)));
    showDelay();
    // "?" com um balãozinho explicando para que serve
    const helpBtn = el('button', { type: 'button', class: 'delay-help-btn', 'aria-label': 'Para que serve medir o atraso?', 'aria-expanded': 'false', text: '?' });
    const bubble = el('span', { class: 'delay-bubble', role: 'tooltip', id: 'delay-bubble', text: 'O chat vê a live alguns segundos depois de você. Se quiser disputar com o chat, clique em "Medir atraso" e peça para digitarem o número que aparecer: o site desconta esse atraso nos jogos. Dá para ajustar depois em meio segundo.' });
    helpBtn.setAttribute('aria-describedby', 'delay-bubble');
    const help = el('span', { class: 'delay-help' }, [helpBtn, bubble]);
    helpBtn.addEventListener('click', () => { const on = !help.classList.contains('open'); help.classList.toggle('open', on); helpBtn.setAttribute('aria-expanded', String(on)); });
    document.addEventListener('click', (e) => { if (!help.contains(e.target)) { help.classList.remove('open'); helpBtn.setAttribute('aria-expanded', 'false'); } });
    helpBtn.addEventListener('keydown', (e) => { if (e.key === 'Escape') { help.classList.remove('open'); helpBtn.setAttribute('aria-expanded', 'false'); } });
    const pauseBtn = el('button', { type: 'button', class: 'btn btn-ghost pause-btn', title: 'Pausar a rodada (tecla P)' });
    const showPause = () => { pauseBtn.textContent = isPaused() ? '▶ Continuar' : '⏸ Pausar'; };
    pauseBtn.addEventListener('click', () => setPaused(!isPaused()));
    pauseListeners.push(showPause);
    showPause();
    const soundBtn = el('button', { type: 'button', class: 'btn btn-ghost sound-btn', title: 'Liga e desliga os sons dos jogos' });
    const showSound = () => { soundBtn.textContent = soundsOn() ? '🔊 Sons' : '🔇 Sons'; soundBtn.setAttribute('aria-pressed', String(soundsOn())); };
    soundBtn.addEventListener('click', () => { save('conteudinho:sons', !soundsOn()); showSound(); if (soundsOn()) sfx('acerto'); });
    showSound();
    box.replaceChildren(el('div', { class: 'live-panel livebar' }, [dot, info, pauseBtn, soundBtn].concat(opts && opts.semAtraso ? [] : [delayBtn, help], [form])));
    function set(status, msg) {
      dot.dataset.status = status;
      const wasOn = state.on;
      state.on = status === 'on';
      info.textContent = msg || ({ connecting: 'Conectando ao chat…', on: 'Chat conectado: ' + state.channel + (Live.oficial() && Live.saved().channel === state.channel ? ' ✓ Kick oficial' : ''), reconnecting: 'Reconectando ao chat…', off: 'Conecte o chat da sua live para jogar.' })[status] || '';
      info.classList.toggle('error', status === 'error');
      btn.textContent = state.conn ? 'Desconectar' : 'Conectar';
      input.hidden = !!state.conn;
      kickBtn.hidden = !state.kickOn || !!state.conn;
      delayBtn.hidden = !state.on;
      help.hidden = !state.on;
      pauseBtn.hidden = !state.on;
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
      state.conn = Live.connect(channel, (m) => { if (state.calib && state.calib(m)) return; if (isPaused()) return; if (onMsg) onMsg(m); }, (s, msg) => {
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
    const volta = Live.voltaLogin(); // voltou da Kick agora?
    const saved = Live.saved();
    input.value = saved.channel;
    set('off');
    if (volta && volta.erro) set('error', volta.erro);
    if (saved.on && saved.channel) start(saved.channel);
    return state;
  }

  // ---------- placar da live ----------
  // Fica no navegador do streamer; soma os pontos de todos os jogos até ele zerar.
  // "Esta live" (zera ao começar uma nova live) e "Hall da fama" (soma todas as lives do canal).
  const PKEY = 'conteudinho:placar';
  const hallKey = () => 'conteudinho:hall:' + ((window.Live && Live.saved().channel) || 'sem-canal');
  const bump = (d, user, name, pts) => {
    const p = d.players[user] || (d.players[user] = { name, pts: 0, hits: 0 });
    p.name = name || p.name; p.pts += pts; p.hits += 1;
  };
  const sortTop = (d, n) => Object.values(d.players).sort((a, b) => b.pts - a.pts || b.hits - a.hits).slice(0, n || 5);
  const Placar = {
    data() { return load(PKEY, { players: {} }); },
    hall() { return load(hallKey(), { players: {}, lives: 0 }); },
    add(user, name, pts) {
      if (!user || !pts) return;
      const d = Placar.data(); bump(d, user, name, pts); save(PKEY, d);
      const h = Placar.hall(); bump(h, user, name, pts); if (!h.lives) h.lives = 1; save(hallKey(), h);
      Placar.listeners.forEach((f) => f());
    },
    top(n) { return sortTop(Placar.data(), n); },
    hallTop(n) { return sortTop(Placar.hall(), n); },
    count() { return Object.keys(Placar.data().players).length; },
    reset() {
      save(PKEY, { players: {} });
      const h = Placar.hall(); h.lives = (h.lives || 0) + 1; save(hallKey(), h);
      Placar.listeners.forEach((f) => f());
    },
    resetHall() { save(hallKey(), { players: {}, lives: 0 }); Placar.listeners.forEach((f) => f()); },
    listeners: []
  };
  function placarPanel(box) {
    const list = el('ol', { class: 'placar-list' });
    const meta = el('p', { class: 'note placar-meta' });
    let tab = 'live';
    const tLive = el('button', { type: 'button', class: 'placar-tab', text: 'Esta live' });
    const tHall = el('button', { type: 'button', class: 'placar-tab', text: 'Hall da fama' });
    tLive.addEventListener('click', () => { tab = 'live'; paint(); });
    tHall.addEventListener('click', () => { tab = 'hall'; paint(); });
    const reset = el('button', { type: 'button', class: 'tool' });
    reset.addEventListener('click', () => {
      if (tab === 'live') { if (confirm('Começar uma nova live? O placar desta live volta a zero (o Hall da fama continua).')) Placar.reset(); }
      else if (confirm('Apagar o Hall da fama deste canal? Isso não dá para desfazer.')) Placar.resetHall();
    });
    box.replaceChildren(el('section', { class: 'placar' }, [
      el('div', { class: 'placar-head' }, [el('div', { class: 'placar-tabs', role: 'tablist' }, [tLive, tHall]), reset]), list, meta
    ]));
    function paint() {
      tLive.setAttribute('aria-selected', String(tab === 'live'));
      tHall.setAttribute('aria-selected', String(tab === 'hall'));
      reset.textContent = tab === 'live' ? 'Começar nova live' : 'Apagar hall';
      if (tab === 'hall') {
        const h = Placar.hall(); const top = Placar.hallTop(10);
        list.replaceChildren(...(top.length ? top.map((p, i) => el('li', {}, [
          el('span', { class: 'placar-pos', text: i === 0 ? '🏆' : String(i + 1) }),
          el('span', { class: 'placar-name', text: p.name }),
          el('span', { class: 'placar-pts', text: p.pts + ' pts' })
        ])) : [el('li', { class: 'placar-empty', text: 'O Hall da fama soma os pontos de todas as lives deste canal.' })]));
        meta.textContent = top.length ? Object.keys(h.players).length + ' pessoas já pontuaram em ' + Math.max(1, h.lives || 1) + ((h.lives || 1) === 1 ? ' live' : ' lives') + ' (canal ' + ((window.Live && Live.saved().channel) || '—') + ').' : '';
        return;
      }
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
    const endsAt = now() + seconds * 1000;
    const closeAt = endsAt + delayMs();
    let done = false;
    const step = () => {
      const t0 = now();
      const left = Math.max(0, Math.ceil((endsAt - t0) / 1000));
      timerSound(left);
      onTick(left, left <= 0 && t0 < closeAt);
      if (t0 >= closeAt && !done) { done = true; clearInterval(t); onEnd(); }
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

  // botão "Jogar de novo" no resultado (mesmas opções); o antigo "Jogar de novo" vira "Mudar opções"
  function replay(startFn) {
    const again = document.getElementById('f-again');
    if (!again) return;
    again.textContent = 'Mudar opções';
    again.classList.remove('btn-live'); again.classList.add('btn-ghost');
    const b = el('button', { type: 'button', class: 'btn btn-live', text: '↻ Jogar de novo' });
    b.addEventListener('click', () => { startFn(); window.scrollTo(0, 0); });
    again.before(b);
  }

  // Na lista de quem acertou, o nick fica escondido até a revelação (data-nome guarda o texto real).
  const HIDDEN = '🔒 alguém do chat';
  // Acertos do chat durante a rodada: escondidos até o fim (padrão, evita o chat copiar) ou na hora.
  const hideHits = () => load('conteudinho:acertos', 'fim') !== 'hora';
  function hitsOption() {
    if (!document.getElementById('opt-acertos')) return;
    seg('opt-acertos', [['fim', 'Só no fim da rodada'], ['hora', 'Na hora']], 'acertos', 'fim');
  }
  function revealNames() {
    document.querySelectorAll('.q-feed[hidden]').forEach((f) => { f.hidden = false; });
    document.querySelectorAll('li[data-nome]').forEach((li) => { li.firstChild.textContent = li.dataset.nome; li.removeAttribute('data-nome'); });
  }

  // Sorteia n itens sem repetir o que já saiu nesta sessão (enquanto a aba estiver aberta), mesmo
  // jogando várias partidas seguidas. Quando não sobram itens novos, recomeça a contagem (sem repetir
  // dentro da mesma partida). keyOf(item) dá a identidade do item.
  function fresh(game, pool, n, keyOf) {
    const store = 'conteudinho:vistos:' + game;
    let seen;
    try { seen = new Set(JSON.parse(sessionStorage.getItem(store) || '[]')); } catch { seen = new Set(); }
    const key = (x) => String(keyOf ? keyOf(x) : x);
    let pick = shuffle(pool.filter((x) => !seen.has(key(x)))).slice(0, n);
    if (pick.length < n) {
      pick = pick.concat(shuffle(pool.filter((x) => !pick.includes(x))).slice(0, n - pick.length));
      seen = new Set();
    }
    pick.forEach((x) => seen.add(key(x)));
    try { sessionStorage.setItem(store, JSON.stringify([...seen])); } catch { /* sem armazenamento */ }
    return pick;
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

  // o Spotify toca só a prévia quando o navegador esconde o login do player dentro de outro site
  // (cookies de terceiros bloqueados): passo a passo de cada navegador. Liberou uma vez, vale para todos os jogos.
  const COOKIES_OK = 'conteudinho:aa-cookies-ok';
  function cookieSteps() {
    const host = location.host;
    if (navigator.brave) return el('ol', {}, [
      el('li', { text: 'Clique no leão do Brave, à direita do endereço (' + host + ').' }),
      el('li', { text: 'Nos controles avançados, em Cookies, escolha "Permitir todos os cookies" (ou desligue o Shields só neste site).' }),
      el('li', { text: 'Confira se está logado em open.spotify.com no Brave (fora da janela privada).' })
    ]);
    return el('ol', {}, [
      el('li', { text: 'Clique no ícone de cadeado/configurações à esquerda do endereço (' + host + ') e permita "cookies de terceiros" para este site.' }),
      el('li', { text: 'Ou nas configurações do navegador, em Cookies, adicione [*.]spotify.com aos sites que podem usar cookies de terceiros.' }),
      el('li', { text: 'Confira se está logado em open.spotify.com neste mesmo navegador (fora da aba anônima).' })
    ]);
  }

  // chat reconstruído na tela, feito para live grande (dezenas de mensagens por segundo):
  // - desenha no máximo ~8 vezes por segundo, e só as mensagens novas viram elementos (as velhas saem por cima)
  // - numa rajada, só as últimas "max" chegam a ser desenhadas (as do meio passariam rápido demais para ler)
  // - mensagem cortada em 200 letras e no máximo 6 emotes; emote que não carrega some
  // push(msg, cls): msg { name, text }; cls: classe da linha (ex.: 'vote', 'late')
  function chatFeed(box, max, opts) {
    max = max || 14;
    const o = opts || {}, intervalo = o.intervalo || 125, fila = [];
    let ultimo = 0, marcado = false;
    const nameColor = (n) => { let h = 0; for (const c of String(n)) h = (h * 31 + c.charCodeAt(0)) % 360; return 'hsl(' + h + ' 75% 68%)'; };
    const cores = new Map();
    const cor = (n) => { let c = cores.get(n); if (!c) { c = nameColor(n); if (cores.size > 3000) cores.clear(); cores.set(n, c); } return c; };
    function nodes(text) {
      const out = [], re = /\[emote:(\d+):([^\]]*)\]/g;
      let last = 0, m, n = 0;
      while ((m = re.exec(text))) {
        if (m.index > last) out.push(document.createTextNode(text.slice(last, m.index)));
        if (++n <= 6) {
          const img = el('img', { class: 'aa-emote', src: 'https://files.kick.com/emotes/' + m[1] + '/fullsize', alt: m[2], title: m[2], decoding: 'async', loading: 'lazy' });
          img.addEventListener('error', () => img.remove(), { once: true });
          out.push(img);
        }
        last = re.lastIndex;
      }
      if (last < text.length) out.push(document.createTextNode(text.slice(last)));
      return out;
    }
    function desenhar() {
      marcado = false;
      ultimo = performance.now();
      const novas = fila.splice(0).slice(-max);
      if (!novas.length || !box.isConnected) return;
      const frag = document.createDocumentFragment();
      for (const m of novas) frag.append(el('li', { class: (m.cls ? m.cls + ' ' : '') + 'new' }, [el('strong', { style: 'color:' + cor(m.name), text: m.name }), el('span', {}, nodes(m.text))]));
      box.append(frag);
      while (box.children.length > max) box.firstElementChild.remove(); // a animação de entrada roda uma vez só, em cada linha nova
    }
    return {
      push(msg, cls) {
        const text = String((msg && msg.text) || '');
        fila.push({ name: String((msg && msg.name) || 'alguém').slice(0, 25), text: text.length > 200 ? text.slice(0, 200) + '…' : text, cls: cls || '' });
        if (fila.length > max * 4) fila.splice(0, fila.length - max);
        if (marcado) return;
        marcado = true;
        setTimeout(() => requestAnimationFrame(desenhar), Math.max(0, intervalo - (performance.now() - ultimo)));
      },
      limpar() { fila.length = 0; box.replaceChildren(); }
    };
  }

  window.Kit = { chatFeed, COOKIES_OK, cookieSteps, $, el, load, save, norm, shuffle, coverUrl, player, volumeControl, liveBar, Placar, placarPanel, answerVariants, matchAnswer, lev, setting, seg, countdown, rankingFinal, secretKeys, delayMs, delaySec, timerText, revealNames, HIDDEN, fresh, hideHits, hitsOption, now, isPaused, setPaused, sfx, timerSound, replay };
})();
