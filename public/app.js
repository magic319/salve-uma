(function () {
  const { CATEGORIES, GENRES, roundsFor, SONG_BY_ID } = window.Game;
  const $ = (id) => document.getElementById(id);
  const TYPE_LABEL = { br: 'Brasil', gr: 'Gringa', mix: 'Brasil x Gringa', kpop: 'K-pop' };

  // ---------- armazenamento local (id do jogador e últimas escolhas) ----------
  function load(key, fallback) {
    try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch { return fallback; }
  }
  function save(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* sem armazenamento: segue o jogo */ }
  }
  function newId() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
  }
  let voterId = load('salvauma:voter', null);
  if (!voterId) { voterId = newId(); save('salvauma:voter', voterId); }
  const myPicks = load('salvauma:picks', {});

  // ---------- estado ----------
  const state = { cat: null, rounds: [], index: 0, results: {}, picks: [], chatPicks: {} };

  // ---------- navegação ----------
  const VIEWS = ['home', 'decade', 'round', 'summary', 'bracket', 'how'];
  function show(view) {
    if (view !== 'round' && typeof endIntro === 'function') { endIntro(); stopAudio(false); cancelVote(); }
    VIEWS.forEach((v) => { $('view-' + v).hidden = v !== view; });
    window.scrollTo(0, 0);
    if (view === 'home') loadTop();
    if (view === 'summary') $('bracket-start').hidden = bracketSongs().length < 2;
  }
  document.addEventListener('click', (e) => {
    const go = e.target.closest('[data-go]');
    if (go) show(go.dataset.go);
  });
  $('logo').addEventListener('click', () => show('home'));
  $('quit').addEventListener('click', () => show('home'));

  // ---------- helpers ----------
  function el(tag, attrs, children) {
    const n = document.createElement(tag);
    Object.entries(attrs || {}).forEach(([k, v]) => {
      if (k === 'class') n.className = v;
      else if (k === 'text') n.textContent = v;
      else n.setAttribute(k, v);
    });
    (children || []).forEach((c) => c && n.append(c));
    return n;
  }
  function originPill(origin) {
    const PILL = { br: ['pill-br', 'BR'], gr: ['pill-gr', 'GRINGA'], kpop: ['pill-kpop', 'K-POP'] }[origin] || ['pill-gr', 'GRINGA'];
    return el('span', { class: 'pill ' + PILL[0], text: PILL[1] });
  }
  function ytLink(song) {
    const q = encodeURIComponent(song.artist + ' ' + song.title);
    return el('a', { class: 'listen', href: 'https://www.youtube.com/results?search_query=' + q, target: '_blank', rel: 'noopener', text: 'Ouvir ↗' });
  }
  // Capa do álbum (Deezer). Sem capa conhecida, mostra as iniciais do artista.
  // window.COVERS[id] = [hash da capa, id da faixa no Deezer]
  const COVERS = window.COVERS || {};
  function coverUrl(song, size) {
    const c = COVERS[song.id];
    const md5 = Array.isArray(c) ? c[0] : c;
    return md5 ? 'https://cdn-images.dzcdn.net/images/cover/' + md5 + '/' + size + 'x' + size + '-000000-80-0-0.jpg' : null;
  }
  function initials(artist) {
    return artist.replace(/\(.*?\)/g, '').split(/[\s&,]+/).filter((w) => /^[\p{L}\d]/u.test(w)).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  }
  function cover(song, cls, size) {
    const box = el('span', { class: 'cover ' + (cls || '') + ' cover-' + song.origin, 'aria-hidden': 'true' }, [
      el('span', { class: 'cover-initials', text: initials(song.artist) })
    ]);
    const url = coverUrl(song, size || 250);
    if (url) {
      const img = el('img', { src: url, alt: '', loading: 'lazy', decoding: 'async' });
      img.addEventListener('error', () => img.remove());
      box.append(img);
    }
    return box;
  }
  function preloadCovers(round) {
    if (round) round.options.forEach((s) => { const u = coverUrl(s, 250); if (u) new Image().src = u; });
  }
  function yearsLabel(rounds) {
    if (!rounds.length) return 'sem anos';
    const a = rounds[0].year, b = rounds[rounds.length - 1].year;
    return rounds.length + (rounds.length === 1 ? ' ano' : ' anos') + ' · ' + (a === b ? a : a + '–' + b);
  }
  async function api(url, opts) {
    const res = await fetch(url, opts);
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error || 'Não foi possível falar com o servidor.');
    return body;
  }

  // ---------- home ----------
  function renderCategories() {
    ['br', 'gr', 'mix', 'kpop'].forEach((type) => {
      const grid = $('cats-' + type);
      grid.replaceChildren();
      CATEGORIES.filter((c) => c.type === type && !c.off).forEach((cat) => {
        const rounds = roundsFor(cat.key);
        if (!rounds.length) return;
        const btn = el('button', { type: 'button', class: 'cat', 'data-type': type }, [
          el('span', { class: 'cat-name', text: cat.name }),
          el('span', { class: 'cat-meta', text: yearsLabel(rounds) })
        ]);
        btn.addEventListener('click', () => openDecades(cat));
        grid.append(btn);
      });
      // seção sem nenhuma categoria ligada não aparece
      grid.closest('.cat-section').hidden = !grid.children.length;
    });
    const mixOn = CATEGORIES.some((c) => c.type === 'mix' && !c.off);
    document.querySelectorAll('.only-mix').forEach((n) => { n.hidden = !mixOn; });
  }

  async function loadTop() {
    const list = $('top-list');
    try {
      const { top } = await api('/api/top');
      list.replaceChildren();
      if (!top.length) {
        list.append(el('li', { class: 'muted', text: 'Ainda não tem votos. Jogue uma categoria e seja a primeira pessoa a salvar uma música.' }));
        return;
      }
      top.forEach((s) => list.append(el('li', {}, [
        cover(s, 'cover-sm', 56),
        el('span', { class: 'top-title' }, [document.createTextNode(s.title), el('small', { text: s.artist + ' · ' + s.year })]),
        el('span', { class: 'top-votes', text: s.votes + (s.votes === 1 ? ' voto' : ' votos') })
      ])));
    } catch (e) {
      list.replaceChildren(el('li', { class: 'muted', text: 'Não deu para carregar o ranking agora.' }));
    }
  }

  // ---------- escolha da década ----------
  function openDecades(cat) {
    state.cat = cat;
    const all = roundsFor(cat.key);
    $('decade-type').textContent = TYPE_LABEL[cat.type];
    $('decade-title').textContent = cat.name;
    const grid = $('decade-grid');
    grid.replaceChildren();

    const addBtn = (label, rounds, cls) => {
      const b = el('button', { type: 'button', class: 'decade' + (cls ? ' ' + cls : '') }, [
        el('strong', { text: label }),
        el('span', { text: rounds.length + (rounds.length === 1 ? ' rodada' : ' rodadas') })
      ]);
      b.addEventListener('click', () => startGame(rounds));
      grid.append(b);
    };
    addBtn('Todos', all, 'all');
    // Atalho para retomar do ano 2000 em diante (ex.: quem já jogou o século 20 e recarregou a página)
    const from2000 = all.filter((r) => r.year >= 2000);
    if (from2000.length && from2000.length < all.length) {
      addBtn('De 2000 a ' + from2000[from2000.length - 1].year, from2000, 'all');
    }
    const decades = {};
    all.forEach((r) => { const d = Math.floor(r.year / 10) * 10; (decades[d] = decades[d] || []).push(r); });
    Object.keys(decades).sort().forEach((d) => {
      const label = d >= 2000 ? 'Anos ' + d : 'Anos ' + String(d).slice(2);
      addBtn(label, decades[d]);
    });
    show('decade');
  }

  // ---------- jogo ----------
  async function startGame(rounds) {
    state.rounds = rounds;
    state.index = 0;
    state.picks = [];
    state.chatPicks = {}; // modo live: roundId -> { ids das mais votadas, pct, total }
    state.results = {};
    show('round');
    renderRound();
    try {
      const { results } = await api('/api/results?cat=' + encodeURIComponent(state.cat.key));
      state.results = results;
    } catch { /* os resultados chegam junto com o voto */ }
  }

  // ---------- áudio: trechos de 30 s do Deezer ----------
  // As músicas aparecem uma por vez e cada uma toca um trechinho (SNIPPET_MS).
  // O botão de play de cada card continua a música de onde parou, ou pausa.
  const SNIPPET_MS = 5000;
  const NO_AUDIO_MS = 900; // sem trecho (ou som desligado): tempo até a próxima aparecer
  const audio = new Audio();
  audio.preload = 'auto';
  const player = {
    id: null,           // música carregada no <audio>
    positions: {},      // onde cada música parou, para o play continuar dali
    previews: {},       // id -> link do trecho (null = sem trecho)
    soundOn: load('salvauma:sound', true),
    volume: Math.min(1, Math.max(0, Number(load('salvauma:volume', 0.8)) || 0))
  };
  const intro = { token: 0, running: false, wake: null };
  let audioGen = 0; // muda a cada play/pausa: fades antigos não mexem no som novo

  // O link do trecho é pedido ao Deezer pelo próprio navegador (JSONP), porque o Deezer
  // libera cada faixa por país: pedindo daqui, vale o país de quem está jogando, e não o
  // do servidor (o Railway fica nos EUA, onde muita música brasileira não está liberada).
  // Se o Deezer não responder, o servidor (/api/preview) tenta no lugar.
  let jsonpSeq = 0;
  function deezerJsonp(trackId, ms) {
    return new Promise((resolve, reject) => {
      const cb = '__dz' + (++jsonpSeq) + '_' + Date.now();
      const s = document.createElement('script');
      const done = () => { clearTimeout(timer); delete window[cb]; s.remove(); };
      const timer = setTimeout(() => { done(); window[cb] = () => delete window[cb]; reject(new Error('tempo')); }, ms);
      window[cb] = (body) => { done(); body && !body.error ? resolve(body) : reject(new Error('deezer')); };
      s.onerror = () => { done(); reject(new Error('rede')); };
      s.src = 'https://api.deezer.com/track/' + encodeURIComponent(trackId) + '?output=jsonp&callback=' + cb;
      document.head.append(s);
    });
  }
  function linkExpired(url) {
    const exp = Number((String(url).match(/exp=(\d+)/) || [])[1]);
    return exp ? exp * 1000 - 60_000 < Date.now() : false;
  }
  function hasPreview(id) {
    return id in player.previews && (player.previews[id] === null || !linkExpired(player.previews[id]));
  }

  async function serverPreview(id) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    try {
      const { previews } = await api('/api/preview?ids=' + encodeURIComponent(id), { signal: ctrl.signal });
      return previews[id] || null;
    } finally { clearTimeout(timer); }
  }
  async function fetchPreview(id) {
    const c = COVERS[id];
    const trackId = Array.isArray(c) ? c[1] : null;
    if (trackId) {
      try {
        const b = await deezerJsonp(trackId, 4000);
        if (b.preview) return b.preview;
      } catch { /* cai para o servidor */ }
    }
    return serverPreview(id);
  }

  const previewLoads = {}; // id -> promessa em andamento (não pede a mesma faixa duas vezes)
  function loadPreviews(round, force) {
    const ids = round.options.map((s) => s.id).filter((id) => force || !hasPreview(id));
    return Promise.all(ids.map((id) => {
      if (!previewLoads[id]) {
        previewLoads[id] = fetchPreview(id)
          .then((url) => { player.previews[id] = url; })
          .catch(() => { delete player.previews[id]; }) // falha de rede: tenta de novo no próximo play
          .finally(() => delete previewLoads[id]);
      }
      return previewLoads[id];
    }));
  }

  function fade(to, ms) {
    const from = audio.volume, start = performance.now(), gen = audioGen;
    return new Promise((done) => {
      function step(now) {
        if (gen !== audioGen) return done();
        const t = Math.min(1, (now - start) / ms);
        audio.volume = Math.min(1, Math.max(0, from + (to - from) * t));
        if (t < 1) requestAnimationFrame(step); else done();
      }
      requestAnimationFrame(step);
    });
  }

  async function playSong(id, fromStart, retried) {
    if (!player.previews[id] || linkExpired(player.previews[id])) {
      // sem link (falhou antes) ou link vencido: pede de novo uma vez
      if (retried) return false;
      if (player.id === id) player.id = null;
      await loadPreviews({ options: [{ id }] }, true);
      retried = true;
    }
    const url = player.previews[id];
    if (!url) return false;
    audioGen++;
    if (player.id !== id) {
      if (player.id) player.positions[player.id] = audio.currentTime;
      audio.src = url;
      player.id = id;
    }
    const pos = fromStart ? 0 : (player.positions[id] || 0);
    if (pos >= 29) player.positions[id] = 0;
    try {
      if (audio.readyState > 0) audio.currentTime = pos >= 29 ? 0 : pos;
      else audio.addEventListener('loadedmetadata', () => { audio.currentTime = pos >= 29 ? 0 : pos; }, { once: true });
      audio.volume = 0;
      await audio.play();
      fade(player.volume, 250);
      return true;
    } catch (e) {
      // NotAllowedError = navegador bloqueou o som; outro erro = link falhou (vencido?): pede um novo
      if (e && e.name === 'NotAllowedError' || retried) return false;
      player.id = null;
      await loadPreviews({ options: [{ id }] }, true);
      return playSong(id, fromStart, true);
    }
  }

  async function stopAudio(smooth) {
    if (audio.paused) return;
    const gen = audioGen;
    if (smooth) {
      await fade(0, 300);
      if (gen !== audioGen) return; // outra música começou durante o fade
    }
    audioGen++;
    if (player.id) player.positions[player.id] = audio.currentTime;
    audio.pause();
  }

  function syncPlayButtons() {
    document.querySelectorAll('.opt').forEach((card) => {
      const on = card.dataset.id === player.id && !audio.paused;
      card.classList.toggle('playing', on);
      const b = card.querySelector('.play');
      if (b) {
        b.setAttribute('aria-label', (on ? 'Pausar ' : 'Tocar ') + b.dataset.title);
        b.dataset.state = on ? 'pause' : 'play';
      }
    });
  }
  ['play', 'pause', 'ended'].forEach((ev) => audio.addEventListener(ev, () => {
    syncPlayButtons();
    document.body.classList.toggle('is-playing', !audio.paused); // o disco do logo gira
  }));
  audio.addEventListener('timeupdate', () => {
    const card = player.id && document.querySelector('.opt[data-id="' + CSS.escape(player.id) + '"] .playbar span');
    if (card && audio.duration) card.style.width = (audio.currentTime / audio.duration * 100) + '%';
  });

  function wait(ms) {
    return new Promise((resolve) => {
      const t = setTimeout(resolve, ms);
      intro.wake = () => { clearTimeout(t); resolve(); };
    });
  }

  // Mostra as músicas uma a uma, tocando um trechinho de cada.
  async function runIntro(round) {
    const token = ++intro.token;
    intro.running = true;
    $('skip').hidden = false;
    await loadPreviews(round);
    const cards = [...$('options').querySelectorAll('.opt')];
    for (const card of cards) {
      if (token !== intro.token) return;
      showCard(card);
      // no celular os cards ficam em coluna: acompanha a música que acabou de entrar
      if (card.getBoundingClientRect().bottom > window.innerHeight) card.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      const id = card.dataset.id;
      // os links acabaram de ser pedidos: na apresentação não insiste (quem quiser, aperta o play)
      const playing = player.soundOn && await playSong(id, true, true);
      if (token !== intro.token) return;
      await wait(playing ? SNIPPET_MS : NO_AUDIO_MS);
      if (token !== intro.token) return;
      if (playing) await stopAudio(true);
    }
    if (token === intro.token) endIntro();
  }

  function showCard(card) {
    card.classList.remove('pending');
    card.querySelector('.opt-pick').disabled = false;
  }

  // Encerra a apresentação: mostra o que faltava e para o trecho automático.
  function endIntro(keepAudio) {
    intro.token++;
    if (intro.wake) intro.wake();
    if (intro.running && !keepAudio) stopAudio(true);
    intro.running = false;
    $('skip').hidden = true;
    $('options').querySelectorAll('.opt.pending').forEach(showCard);
  }

  function togglePlay(song) {
    if (intro.running) endIntro(true);
    if (player.id === song.id && !audio.paused) { stopAudio(false); return; }
    playSong(song.id, false).then((ok) => { if (!ok) setNote('Não deu para tocar o trecho dessa música.', true); });
  }

  function renderSoundToggle() {
    const b = $('sound');
    b.textContent = player.soundOn ? 'Som ligado' : 'Som desligado';
    b.setAttribute('aria-pressed', String(player.soundOn));
  }
  $('sound').addEventListener('click', () => {
    player.soundOn = !player.soundOn;
    save('salvauma:sound', player.soundOn);
    renderSoundToggle();
    if (!player.soundOn) stopAudio(true);
  });
  $('skip').addEventListener('click', () => endIntro());
  renderSoundToggle();

  // Volume: vale na hora para o que está tocando e fica salvo no navegador
  const volumeInput = $('volume');
  volumeInput.value = String(player.volume);
  function paintVolume() { volumeInput.style.setProperty('--fill', (player.volume * 100) + '%'); }
  volumeInput.addEventListener('input', () => {
    player.volume = Number(volumeInput.value);
    audioGen++; // interrompe um fade em andamento para não sobrescrever o volume novo
    if (!audio.paused) audio.volume = player.volume;
    paintVolume();
    save('salvauma:volume', player.volume);
  });
  paintVolume();

  function renderRound() {
    const round = state.rounds[state.index];
    const total = state.rounds.length;
    $('progress').textContent = 'Ano ' + (state.index + 1) + ' de ' + total;
    $('progress-fill').style.width = (state.index / total * 100) + '%';
    $('year').textContent = round.year;
    $('round-cat').textContent = state.cat.name;
    $('round-q').textContent = 'Qual você salva?';
    const prev = myPicks[round.id] && SONG_BY_ID[myPicks[round.id]];
    setNote(prev ? 'Da última vez você salvou "' + prev.title + '". Se votar de novo, o voto novo substitui o antigo.' : '');
    $('next').hidden = true;

    endIntro();
    stopAudio(false);
    const box = $('options');
    box.replaceChildren();
    round.options.forEach((song) => {
      const pickBtn = el('button', { type: 'button', class: 'opt-pick', 'aria-label': 'Salvar ' + song.title + ', de ' + song.artist, disabled: '' });
      pickBtn.addEventListener('click', () => pick(round, song));
      const playBtn = el('button', { type: 'button', class: 'play', 'data-state': 'play', 'data-title': song.title, 'aria-label': 'Tocar ' + song.title });
      playBtn.addEventListener('click', () => togglePlay(song));
      const card = el('div', { class: 'opt pending', 'data-id': song.id }, [
        el('span', { class: 'fill' }),
        pickBtn,
        el('div', { class: 'opt-media' }, [cover(song, 'opt-cover', 250), playBtn, el('span', { class: 'playbar' }, [el('span')])]),
        el('div', { class: 'opt-body' }, [
          el('div', { class: 'opt-tags' }, [originPill(song.origin), el('span', { class: 'opt-genre', text: GENRES[song.genre] })]),
          el('div', { class: 'opt-title', text: song.title }),
          el('div', { class: 'opt-artist', text: song.artist }),
          el('div', { class: 'opt-bottom' }, [ytLink(song), el('span', { class: 'pct' })])
        ])
      ]);
      box.append(card);
    });
    liveDecorate(roundTarget());
    runIntro(round);
    const nextRound = state.rounds[state.index + 1];
    preloadCovers(nextRound);
    if (nextRound) loadPreviews(nextRound);
  }

  function setNote(text, isError) {
    const n = $('round-note');
    n.textContent = text;
    n.classList.toggle('error', !!isError);
  }

  async function pick(round, song) {
    endIntro(!intro.running); // se o trecho automático estava tocando, para; se a pessoa deu play, continua
    const cards = [...$('options').querySelectorAll('.opt')];
    cards.forEach((c) => { c.classList.add('done'); c.querySelector('.opt-pick').disabled = true; });
    $('round-q').textContent = 'Você salvou ' + song.title + '.';
    setNote('Contando os votos…');

    const previous = myPicks[round.id];
    myPicks[round.id] = song.id;
    save('salvauma:picks', myPicks);

    let counts = Object.assign({}, state.results[round.id] || {});
    try {
      const res = await api('/api/vote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ voterId, roundId: round.id, songId: song.id })
      });
      counts = res.counts;
      state.results[round.id] = counts;
      setNote('');
    } catch (e) {
      // sem servidor: mostra o que já sabemos e conta o voto só localmente
      if (previous && counts[previous]) counts[previous]--;
      counts[song.id] = (counts[song.id] || 0) + 1;
      setNote(e.message + ' Seu voto não foi registrado.', true);
    }
    reveal(round, song, counts);
  }

  function reveal(round, song, counts) {
    const total = round.options.reduce((acc, s) => acc + (counts[s.id] || 0), 0) || 1;
    const max = Math.max(...round.options.map((s) => counts[s.id] || 0));
    let topSong = null;
    [...$('options').querySelectorAll('.opt')].forEach((card) => {
      const id = card.dataset.id;
      const n = counts[id] || 0;
      const pct = Math.round(n / total * 100);
      card.classList.toggle('saved', id === song.id);
      card.classList.toggle('gone', id !== song.id);
      const tags = card.querySelector('.opt-tags');
      if (id === song.id) tags.append(el('span', { class: 'badge badge-saved', text: 'Você salvou' }));
      if (n === max && n > 0 && !topSong) { topSong = id; tags.append(el('span', { class: 'badge badge-top', text: 'Mais salva' })); }
      const pctEl = card.querySelector('.pct');
      pctEl.replaceChildren(document.createTextNode(pct + '%'), el('small', { text: n + (n === 1 ? ' voto' : ' votos') }));
      requestAnimationFrame(() => { card.querySelector('.fill').style.width = pct + '%'; });
    });

    state.picks.push({ round, song, matched: topSong === song.id, pct: Math.round((counts[song.id] || 0) / total * 100) });
    const last = state.index === state.rounds.length - 1;
    const next = $('next');
    next.textContent = last ? 'Ver minha lista →' : 'Próximo ano →';
    next.hidden = false;
    next.focus({ preventScroll: true });
  }

  $('next').addEventListener('click', () => {
    if (state.index < state.rounds.length - 1) { state.index++; renderRound(); window.scrollTo(0, 0); }
    else renderSummary();
  });

  // ---------- resumo ----------
  let shareText = '';
  function renderSummary() {
    if (Object.keys(state.chatPicks).length) return renderLiveSummary();
    const picks = state.picks;
    const matched = picks.filter((p) => p.matched).length;
    $('sum-cat').textContent = TYPE_LABEL[state.cat.type] + ' · ' + state.cat.name;
    $('sum-title').textContent = picks.length + (picks.length === 1 ? ' música salva' : ' músicas salvas');
    const pctMatch = picks.length ? Math.round(matched / picks.length * 100) : 0;
    $('sum-lede').textContent = 'Você concordou com a maioria em ' + matched + ' de ' + picks.length + ' anos (' + pctMatch + '%).';
    const list = $('sum-list');
    list.replaceChildren();
    picks.forEach((p) => list.append(el('li', {}, [
      el('span', { class: 'sum-year', text: String(p.round.year) }),
      cover(p.song, 'cover-sm', 56),
      el('span', { class: 'sum-song' }, [document.createTextNode(p.song.title), el('small', { text: p.song.artist })]),
      el('span', { class: 'sum-tag' + (p.matched ? ' match' : ''), text: p.matched ? 'com a maioria · ' + p.pct + '%' : p.pct + '% salvaram' })
    ])));
    const lines = ['Salve Uma: ' + state.cat.name, ''];
    picks.forEach((p) => lines.push(p.round.year + ': ' + p.song.title + ' (' + p.song.artist + ')'));
    lines.push('', 'Concordei com a maioria em ' + matched + ' de ' + picks.length + ' anos.', location.origin);
    shareText = lines.join('\n');
    $('share-fallback').hidden = true;
    $('share').textContent = 'Copiar minha lista';
    show('summary');
  }

  // Modo live: streamer x chat, ano a ano (anos em que um dos dois não votou ficam com "—")
  function renderLiveSummary() {
    const played = state.rounds.slice(0, state.index + 1);
    const mine = {};
    state.picks.forEach((p) => { mine[p.round.id] = p.song; });
    let both = 0, agreed = 0;
    const rows = played.map((round) => {
      const me = mine[round.id] || null;
      const chat = state.chatPicks[round.id] || null;
      const chatSongs = chat ? chat.ids.map((id) => SONG_BY_ID[id]) : [];
      const same = !!(me && chatSongs.some((s) => s.id === me.id));
      if (me && chatSongs.length) { both++; if (same) agreed++; }
      return { round, me, chat, chatSongs, same };
    });
    $('sum-cat').textContent = 'Modo live · ' + state.cat.name;
    $('sum-title').textContent = 'Você x chat';
    $('sum-lede').textContent = both
      ? 'Você e o chat concordaram em ' + agreed + ' de ' + both + (both === 1 ? ' ano' : ' anos') + ' (' + Math.round(agreed / both * 100) + '%).'
      : 'Em nenhum ano vocês dois votaram, então não dá para comparar.';
    const cell = (who, song, extra) => el('span', { class: 'vs-cell' }, song
      ? [cover(song, 'cover-sm', 56), el('span', { class: 'sum-song' }, [el('em', { text: who }), document.createTextNode(song.title), el('small', { text: song.artist + (extra ? ' · ' + extra : '') })])]
      : [el('span', { class: 'sum-song vs-none' }, [el('em', { text: who }), document.createTextNode('—')])]);
    const list = $('sum-list');
    list.replaceChildren();
    rows.forEach((r) => {
      let chatCell;
      if (!r.chat) chatCell = cell('Chat', null);
      else if (r.chatSongs.length > 1) {
        chatCell = el('span', { class: 'vs-cell' }, [el('span', { class: 'sum-song' }, [el('em', { text: 'Chat · empate' }),
          document.createTextNode(r.chatSongs.map((s) => s.title).join(' / ')), el('small', { text: r.chat.pct + '% cada · ' + r.chat.total + ' votos' })])]);
      } else chatCell = cell('Chat', r.chatSongs[0], r.chat.pct + '% de ' + r.chat.total + (r.chat.total === 1 ? ' voto' : ' votos'));
      list.append(el('li', { class: 'vs-row' + (r.same ? ' match' : '') }, [
        el('span', { class: 'sum-year', text: String(r.round.year) }),
        cell('Você', r.me),
        chatCell,
        el('span', { class: 'sum-tag' + (r.same ? ' match' : ''), text: r.same ? 'iguais ✓' : (r.me && r.chat ? 'diferentes' : '') })
      ]));
    });
    const lines = ['Salve Uma (modo live): ' + state.cat.name, ''];
    rows.forEach((r) => {
      const chatTxt = r.chatSongs.length ? r.chatSongs.map((s) => s.title).join(' / ') + ' (' + r.chat.pct + '%)' : '—';
      lines.push(r.round.year + ': eu ' + (r.me ? r.me.title : '—') + ' · chat ' + chatTxt + (r.same ? ' ✓' : ''));
    });
    if (both) lines.push('', 'Eu e o chat concordamos em ' + agreed + ' de ' + both + ' anos.');
    lines.push(location.origin);
    shareText = lines.join('\n');
    $('share-fallback').hidden = true;
    $('share').textContent = 'Copiar resultado';
    show('summary');
  }

  $('share').addEventListener('click', async () => {
    const text = shareText;
    try {
      await navigator.clipboard.writeText(text);
      $('share').textContent = 'Copiado';
    } catch {
      const ta = $('share-fallback');
      ta.value = text;
      ta.hidden = false;
      ta.select();
      $('share').textContent = 'Copie o texto abaixo';
    }
  });

  // ---------- mata-mata com as músicas salvas ----------
  // Duas por vez, a pessoa escolhe qual segue, até sobrar uma. Com número ímpar, uma
  // passa direto para a fase seguinte. No modo live, anos em que o streamer não votou
  // entram com a escolha do chat.
  const bk = { songs: [], round: [], next: [], i: 0, stage: 0, played: 0, history: [] };
  function bracketSongs() {
    const byRound = {};
    state.picks.forEach((p) => { byRound[p.round.id] = p.song; });
    Object.entries(state.chatPicks || {}).forEach(([rid, c]) => { if (!byRound[rid] && c.ids.length) byRound[rid] = SONG_BY_ID[c.ids[0]]; });
    const seen = new Set();
    return Object.values(byRound).filter((x) => x && !seen.has(x.id) && seen.add(x.id));
  }
  function stageName(n) {
    if (n <= 2) return 'Final';
    if (n <= 4) return 'Semifinal';
    if (n <= 8) return 'Quartas de final';
    if (n <= 16) return 'Oitavas de final';
    return 'Primeira fase · ' + n + ' músicas';
  }
  function startBracket() {
    const songs = bracketSongs();
    if (songs.length < 2) return;
    for (let i = songs.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [songs[i], songs[j]] = [songs[j], songs[i]]; }
    Object.assign(bk, { songs, round: songs, next: [], i: 0, stage: songs.length, played: 0, history: [] });
    $('bk-play').hidden = false;
    $('bk-champ').hidden = true;
    show('bracket');
    nextDuel();
  }
  function nextDuel() {
    if (bk.i >= bk.round.length) { bk.round = bk.next; bk.next = []; bk.i = 0; bk.stage = bk.round.length; }
    if (bk.round.length === 1) return showChampion(bk.round[0]);
    if (bk.i === bk.round.length - 1) { bk.next.push(bk.round[bk.i]); bk.i++; return nextDuel(); } // passa direto
    renderDuel(bk.round[bk.i], bk.round[bk.i + 1]);
  }
  function renderDuel(a, b) {
    stopAudio(false);
    const total = bk.songs.length - 1;
    $('bk-progress').textContent = 'Duelo ' + (bk.played + 1) + ' de ' + total;
    $('bk-fill').style.width = (bk.played / total * 100) + '%';
    $('bk-stage').textContent = stageName(bk.stage);
    const box = $('bk-duel');
    box.replaceChildren();
    [a, b].forEach((song, idx) => {
      if (idx === 1) box.append(el('span', { class: 'duel-vs', text: 'x', 'aria-hidden': 'true' }));
      const pickBtn = el('button', { type: 'button', class: 'opt-pick', 'aria-label': 'Escolher ' + song.title + ', de ' + song.artist });
      pickBtn.addEventListener('click', () => choose(song, idx === 0 ? b : a));
      const playBtn = el('button', { type: 'button', class: 'play', 'data-state': 'play', 'data-title': song.title, 'aria-label': 'Tocar ' + song.title });
      playBtn.addEventListener('click', () => togglePlay(song));
      box.append(el('div', { class: 'opt duel-opt', 'data-id': song.id }, [
        el('span', { class: 'fill' }),
        pickBtn,
        el('div', { class: 'opt-media' }, [cover(song, 'opt-cover', 500), playBtn, el('span', { class: 'playbar' }, [el('span')])]),
        el('div', { class: 'opt-body' }, [
          el('div', { class: 'opt-tags' }, [el('span', { class: 'pill pill-year', text: String(song.year) }), originPill(song.origin)]),
          el('div', { class: 'opt-title', text: song.title }),
          el('div', { class: 'opt-artist', text: song.artist })
        ])
      ]));
    });
    loadPreviews({ options: [a, b] });
    liveDecorate(duelTarget());
    window.scrollTo(0, 0);
  }
  function choose(winner, loser) {
    cancelVote();
    bk.history.push({ stage: stageName(bk.stage), winner, loser });
    bk.next.push(winner);
    bk.i += 2;
    bk.played++;
    nextDuel();
  }
  let bkShareText = '';
  function showChampion(song) {
    stopAudio(false);
    cancelVote();
    $('bk-fill').style.width = '100%';
    $('bk-progress').textContent = bk.played + (bk.played === 1 ? ' duelo' : ' duelos');
    $('bk-play').hidden = true;
    $('bk-champ').hidden = false;
    const path = bk.history.filter((h) => h.winner.id === song.id);
    $('bk-champ-card').replaceChildren(
      cover(song, 'champ-cover', 500),
      el('div', { class: 'champ-body' }, [
        el('span', { class: 'badge badge-top', text: 'Campeã' }),
        el('div', { class: 'champ-title', text: song.title }),
        el('div', { class: 'champ-artist', text: song.artist + ' · ' + song.year }),
        el('p', { class: 'note', text: 'Venceu ' + path.length + (path.length === 1 ? ' duelo' : ' duelos') + ' entre ' + bk.songs.length + ' músicas salvas.' })
      ])
    );
    const list = $('bk-path');
    list.replaceChildren();
    path.forEach((h) => list.append(el('li', {}, [
      el('span', { class: 'sum-year bk-stage-tag', text: h.stage.split(' · ')[0] }),
      cover(h.loser, 'cover-sm', 56),
      el('span', { class: 'sum-song' }, [el('em', { class: 'bk-vs', text: 'eliminou' }), document.createTextNode(h.loser.title), el('small', { text: h.loser.artist + ' · ' + h.loser.year })])
    ])));
    const final = path[path.length - 1];
    bkShareText = ['Salve Uma · mata-mata (' + state.cat.name + ')', '',
      'Campeã: ' + song.title + ' (' + song.artist + ', ' + song.year + ')',
      final ? 'Na final, eliminou ' + final.loser.title + ' (' + final.loser.artist + ')' : '',
      'Entre ' + bk.songs.length + ' músicas salvas.', location.origin].filter(Boolean).join('\n');
    $('bk-share').textContent = 'Copiar resultado';
    $('bk-share-fallback').hidden = true;
    window.scrollTo(0, 0);
  }
  $('bracket-start').addEventListener('click', startBracket);
  $('bk-again').addEventListener('click', startBracket);
  $('bk-share').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(bkShareText); $('bk-share').textContent = 'Copiado'; } catch {
      const ta = $('bk-share-fallback'); ta.value = bkShareText; ta.hidden = false; ta.select(); $('bk-share').textContent = 'Copie o texto abaixo';
    }
  });

  // ---------- modo live: o chat da Kick vota digitando o número da música ----------
  // Os votos do chat ficam só na tela do streamer: não vão para o servidor nem para as
  // porcentagens do site. Cada pessoa do chat tem um voto por votação (vale o último número).
  // O chat é lido pela mesma conexão que o site da Kick usa (Pusher). Não é a API oficial,
  // então pode parar de funcionar se a Kick mudar algo. A chave do Pusher muda de tempos em
  // tempos (mudou em out/2026), então é pedida para a Kick a cada conexão; a fixa abaixo só
  // é usada se esse pedido falhar.
  const KICK_FALLBACK = { app_key: '34bf7a0ff419a2a775b9', cluster: 'us2' };
  const SAFE_KEY = /^[A-Za-z0-9_-]{2,64}$/;
  const kickWsUrl = (c) => 'wss://ws-' + c.cluster + '.pusher.com/app/' + c.app_key + '?protocol=7&client=js&version=8.4.0&flash=false';
  function pickCreds(c) { return c && SAFE_KEY.test(c.app_key || '') && SAFE_KEY.test(c.cluster || '') ? { app_key: c.app_key, cluster: c.cluster } : null; }
  async function kickCreds() {
    // 1) direto na Kick, pelo navegador
    try {
      const r = await fetch('https://web.kick.com/api/v1/realtime/connection', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ client: { id: 'salve-uma', type: 'web' }, capabilities: { accepted_providers: [{ provider: 'pusher' }] } })
      });
      if (r.ok) {
        const b = await r.json();
        const conns = (b && b.data && b.data.connections) || b.connections || [];
        const c = pickCreds((conns.find((x) => x.provider === 'pusher') || {}).credentials);
        if (c) return c;
      }
    } catch { /* a Kick pode não deixar o navegador pedir: tenta pelo servidor */ }
    // 2) pelo nosso servidor
    try {
      const c = pickCreds(await api('/api/kick/connection'));
      if (c) return c;
    } catch { /* usa a chave fixa */ }
    return KICK_FALLBACK;
  }
  const VOTE_RE = /^\s*#?(10|[1-9])\s*$/;
  const live = { on: false, channel: '', status: 'off', conn: null, voting: false, closed: false, endsAt: 0, timer: null, votes: new Map(), paint: 0 };

  function connectKick(channel, onMsg, onStatus) {
    let ws = null, stopped = false, retry = 0, chatroomId = null;
    async function resolveRoom() {
      if (/^\d+$/.test(channel)) return Number(channel); // id do chat digitado direto
      const r = await fetch('https://kick.com/api/v2/channels/' + encodeURIComponent(channel), { headers: { Accept: 'application/json' } });
      if (r.status === 404) throw new Error('Não achei o canal "' + channel + '" na Kick.');
      if (!r.ok) throw new Error('A Kick não respondeu (erro ' + r.status + '). Tente de novo.');
      const j = await r.json();
      if (!j.chatroom || !j.chatroom.id) throw new Error('Não achei o chat desse canal.');
      return j.chatroom.id;
    }
    let lastError = '';
    async function open() {
      const creds = await kickCreds(); // a cada (re)conexão: a chave pode ter mudado
      if (stopped) return;
      ws = new WebSocket(kickWsUrl(creds));
      ws.onmessage = (m) => {
        let d; try { d = JSON.parse(m.data); } catch { return; }
        if (d.event === 'pusher:connection_established') {
          ws.send(JSON.stringify({ event: 'pusher:subscribe', data: { auth: '', channel: 'chatrooms.' + chatroomId + '.v2' } }));
        } else if (d.event === 'pusher_internal:subscription_succeeded') {
          retry = 0; lastError = ''; onStatus('on');
        } else if (d.event === 'pusher:ping') {
          ws.send(JSON.stringify({ event: 'pusher:pong', data: {} }));
        } else if (d.event === 'pusher:error') {
          const e = typeof d.data === 'string' ? (() => { try { return JSON.parse(d.data); } catch { return {}; } })() : (d.data || {});
          lastError = (e.code ? e.code + ' ' : '') + (e.message || '');
        } else if (d.event === 'App\\Events\\ChatMessageEvent') {
          let x; try { x = typeof d.data === 'string' ? JSON.parse(d.data) : d.data; } catch { return; }
          const s = x.sender || {};
          onMsg({ user: String(s.id || s.username || ''), text: String(x.content || '') });
        }
      };
      ws.onclose = (ev) => {
        if (stopped) return;
        if (!lastError && ev && ev.code && ev.code !== 1000) lastError = 'código ' + ev.code + (ev.reason ? ' ' + ev.reason : '');
        retry++;
        // depois de algumas tentativas, mostra o motivo que a Kick deu
        onStatus('reconnecting', retry >= 3 && lastError ? 'Reconectando ao chat… (a Kick recusou: ' + lastError + ')' : '');
        setTimeout(() => { if (!stopped) open(); }, Math.min(15000, 1000 * 2 ** retry));
      };
    }
    resolveRoom()
      .then((id) => { chatroomId = id; if (!stopped) open(); })
      .catch((e) => { if (!stopped) onStatus('error', e.message || 'Não deu para falar com a Kick.'); });
    return { stop() { stopped = true; if (ws) ws.close(); } };
  }

  // Canal "teste": um chat de mentira votando sem parar, para experimentar sem live.
  function simulatedChat(onMsg, onStatus) {
    const weights = Array.from({ length: 10 }, () => Math.random() ** 2);
    const sum = weights.reduce((a, b) => a + b, 0);
    const noise = ['kkkkk', 'essa é boa demais', 'salve', 'que ano', 'PRIMEIRO', '11', 'vota no 3 galera'];
    const t = setInterval(() => {
      const user = 'viewer' + Math.floor(Math.random() * 300);
      if (Math.random() < 0.2) return onMsg({ user, text: noise[Math.floor(Math.random() * noise.length)] });
      let r = Math.random() * sum, n = 0;
      while (r > weights[n] && n < 9) r -= weights[n++];
      onMsg({ user, text: String(n + 1) });
    }, 120);
    setTimeout(() => onStatus('on'), 300);
    return { stop() { clearInterval(t); } };
  }

  const LIVE_TEXT = { off: '', connecting: 'Conectando ao chat…', on: 'Chat conectado', reconnecting: 'Reconectando ao chat…', error: '' };
  function setLiveStatus(status, msg) {
    live.status = status;
    const text = msg || (LIVE_TEXT[status] + (status === 'on' ? ': ' + live.channel : ''));
    $('live-status').textContent = text;
    $('live-status').classList.toggle('error', status === 'error');
    $('live-connect').textContent = live.on ? 'Desconectar' : 'Conectar ao chat';
    $('live-channel').disabled = live.on;
    $('live-panel').hidden = !live.on;
    $('live-dot').dataset.status = status;
    if (!live.voting) $('live-info').textContent = text;
    if (status === 'error') stopLive(true);
  }

  function startLive(channel) {
    live.on = true;
    live.channel = channel;
    save('salvauma:kick', channel);
    setLiveStatus('connecting');
    const onStatus = (s, msg) => setLiveStatus(s, msg);
    live.conn = channel.toLowerCase() === 'teste' ? simulatedChat(onChat, onStatus) : connectKick(channel, onChat, onStatus);
    if (!$('view-bracket').hidden) liveDecorate(duelTarget());
    else if (!$('view-round').hidden && state.rounds[state.index]) liveDecorate(roundTarget());
  }
  function stopLive(keepMessage) {
    if (live.conn) live.conn.stop();
    live.conn = null;
    live.on = false;
    cancelVote();
    document.querySelectorAll('.opt-num, .chat-row').forEach((n) => n.remove());
    if (!keepMessage) setLiveStatus('off');
    else { $('live-connect').textContent = 'Conectar ao chat'; $('live-channel').disabled = false; $('live-panel').hidden = true; }
  }
  $('live-channel').value = load('salvauma:kick', '');
  $('live-form').addEventListener('submit', (e) => {
    e.preventDefault();
    if (live.on) return stopLive();
    const channel = $('live-channel').value.trim().replace(/^.*kick\.com\//i, '').replace(/[/?#].*$/, '');
    if (!channel) { $('live-channel').focus(); return; }
    $('live-channel').value = channel;
    startLive(channel);
  });

  // Número grande em cada capa e uma barrinha com os votos do chat
  // Onde a votação do chat acontece: nas rodadas (10 músicas) ou nos duelos do mata-mata (2).
  let liveTarget = null;
  function roundTarget() {
    return {
      box: $('options'), badge: 'Chat salvou',
      count: () => (state.rounds[state.index] ? state.rounds[state.index].options.length : 0),
      onOpen: () => endIntro(true), // mostra todas as músicas para o chat ver os números
      onClose: (winners, max, total) => {
        const round = state.rounds[state.index];
        if (total) state.chatPicks[round.id] = { ids: winners.map((c) => c.dataset.id), pct: Math.round(max / total * 100), total };
        else delete state.chatPicks[round.id];
        const last = state.index === state.rounds.length - 1;
        $('next').textContent = last ? 'Ver minha lista →' : 'Próximo ano →';
        $('next').hidden = false;
      }
    };
  }
  function duelTarget() {
    return { box: $('bk-duel'), badge: 'Chat escolheu', count: () => 2, onOpen: () => {}, onClose: () => {} };
  }
  function liveDecorate(target) {
    cancelVote();
    liveTarget = target;
    target.box.before($('live-panel')); // o painel do chat fica logo acima das músicas
    if (!live.on) return;
    [...target.box.querySelectorAll('.opt')].forEach((card, i) => {
      if (!card.querySelector('.opt-num')) card.querySelector('.opt-media').append(el('span', { class: 'opt-num', text: String(i + 1), 'aria-hidden': 'true' }));
      if (!card.querySelector('.chat-row')) {
        card.querySelector('.opt-body').append(el('div', { class: 'chat-row', hidden: '' }, [
          el('span', { class: 'chat-bar' }, [el('span')]), el('span', { class: 'chat-n' })
        ]));
      }
    });
    $('live-open').textContent = 'Abrir votação do chat';
  }

  function onChat(msg) {
    if (!live.voting || !msg.user) return;
    const m = msg.text.match(VOTE_RE);
    if (!m || !liveTarget || Number(m[1]) > liveTarget.count()) return;
    live.votes.set(msg.user, Number(m[1]));
    if (!live.paint) live.paint = requestAnimationFrame(paintChat);
  }

  function chatCounts() {
    const counts = new Array(10).fill(0);
    live.votes.forEach((n) => { counts[n - 1]++; });
    return counts;
  }
  function paintChat() {
    live.paint = 0;
    const counts = chatCounts();
    const total = live.votes.size;
    if (!liveTarget) return;
    [...liveTarget.box.querySelectorAll('.opt')].forEach((card, i) => {
      const row = card.querySelector('.chat-row');
      if (!row) return;
      row.hidden = false;
      const pct = total ? Math.round(counts[i] / total * 100) : 0;
      row.querySelector('.chat-bar span').style.width = pct + '%';
      row.querySelector('.chat-n').textContent = counts[i] + ' · ' + pct + '%';
    });
    if (live.voting) {
      const left = Math.max(0, Math.ceil((live.endsAt - Date.now()) / 1000));
      $('live-info').textContent = 'Chat votando: digite de 1 a ' + liveTarget.count() + ' · ' + total + (total === 1 ? ' voto' : ' votos') + ' · ' + left + ' s';
    }
  }

  function openVote() {
    if (!liveTarget) return;
    liveTarget.onOpen();
    document.querySelectorAll('.opt.chat-win').forEach((c) => c.classList.remove('chat-win'));
    document.querySelectorAll('.badge-chat').forEach((b) => b.remove());
    live.votes.clear();
    live.voting = true;
    live.endsAt = Date.now() + Number($('live-time').value) * 1000;
    $('live-open').textContent = 'Encerrar agora';
    $('live-panel').classList.add('voting');
    clearInterval(live.timer);
    live.timer = setInterval(() => { if (Date.now() >= live.endsAt) closeVote(); else paintChat(); }, 250);
    paintChat();
  }
  function closeVote() {
    if (!live.voting) return;
    live.voting = false;
    clearInterval(live.timer);
    $('live-panel').classList.remove('voting');
    paintChat();
    const counts = chatCounts();
    const total = live.votes.size;
    const max = Math.max(...counts);
    const cards = [...liveTarget.box.querySelectorAll('.opt')];
    const winners = cards.filter((c, i) => max > 0 && counts[i] === max);
    winners.forEach((card) => {
      card.classList.add('chat-win');
      card.querySelector('.opt-tags').append(el('span', { class: 'badge badge-chat', text: liveTarget.badge }));
    });
    const names = winners.map((c) => SONG_BY_ID[c.dataset.id].title);
    $('live-info').textContent = !total ? 'Votação encerrada: ninguém votou.'
      : 'Votação encerrada: ' + total + (total === 1 ? ' voto' : ' votos') + '. ' + (names.length > 1 ? 'Empate: ' + names.join(', ') : (liveTarget.badge === 'Chat escolheu' ? 'O chat escolheu ' : 'O chat salvou ') + names[0]) + '.';
    $('live-open').textContent = 'Votar de novo';
    liveTarget.onClose(winners, max, total); // rodada: guarda a escolha do chat (votar de novo substitui)
  }
  function cancelVote() {
    live.voting = false;
    clearInterval(live.timer);
    if (live.paint) { cancelAnimationFrame(live.paint); live.paint = 0; }
    const panel = $('live-panel');
    if (panel) panel.classList.remove('voting');
    if (live.on) $('live-info').textContent = LIVE_TEXT[live.status] + (live.status === 'on' ? ': ' + live.channel : '');
  }
  $('live-open').addEventListener('click', () => (live.voting ? closeVote() : openVote()));

  renderCategories();
  show('home');
})();
