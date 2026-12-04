/*
 * Conteudinho — Avaliar álbum: o streamer escolhe um álbum e avalia faixa a faixa junto com o chat.
 * 1) busca no Deezer: capa de 1000 px, faixas, ano e gravadora;
 * 2) toca pelo Spotify (faixa inteira para quem tem Premium): o player do site comanda o do Spotify;
 *    a página fica nas cores da capa do álbum;
 * 3) em cada faixa o chat manda a nota de 0 a 10 (vale a última de cada um) e o streamer dá a dele;
 *    a votação da faixa só abre quando a música começa a tocar (ou quando o streamer libera);
 *    a capa tem votação própria, que o streamer abre quando quiser (não entra na média do álbum);
 * 4) no fim: nota do álbum (média das faixas), melhor e pior faixa e onde o streamer e o chat discordaram;
 *    cada canal (a live conectada) tem o seu ranking de álbuns, e o resultado mostra onde o álbum entrou.
 * A nota do chat vai para a faixa que estava na tela da live quando ele viu (descontado o atraso da live).
 */
(function () {
  const { $, el, liveBar, setting, load, save } = Kit;
  const OLD_HIST = 'conteudinho:albuns', SP_KEY = 'conteudinho:album-spotify', COOKIE_KEY = 'conteudinho:aa-cookies-ok';

  // ---------- Deezer (JSONP: a API do Deezer não aceita fetch direto do navegador) ----------
  let seq = 0;
  function dz(path, ms) {
    return new Promise((resolve, reject) => {
      const cb = '__aadz' + (++seq) + '_' + Date.now();
      const s = document.createElement('script');
      const done = () => { clearTimeout(t); delete window[cb]; s.remove(); };
      const t = setTimeout(() => { done(); window[cb] = () => delete window[cb]; reject(new Error('tempo')); }, ms || 8000);
      window[cb] = (b) => { done(); b && !b.error ? resolve(b) : reject(new Error('deezer')); };
      s.onerror = () => { done(); reject(new Error('rede')); };
      s.src = 'https://api.deezer.com/' + path + (path.includes('?') ? '&' : '?') + 'output=jsonp&callback=' + cb;
      document.head.append(s);
    });
  }
  const TIPO = { album: 'Álbum', ep: 'EP', single: 'Single', compile: 'Coletânea' };
  const fmt = (v) => (v == null ? '–' : (Math.round(v * 10) / 10).toFixed(1).replace('.', ','));
  const tone = (v) => (v == null ? '' : v >= 8 ? 's-hi' : v >= 6 ? 's-mid' : 's-lo');
  const mmss = (s) => Math.floor(s / 60) + ':' + String(Math.round(s % 60)).padStart(2, '0');
  const avg = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);

  // cur: faixa que está tocando; sel: o que está em votação na tela (uma faixa ou a capa, CAPA = último índice)
  // switches: quando cada votação abriu (idx -1 = fechada), para saber a que item vai cada nota do chat
  let album = null, cur = -1, sel = -1, CAPA = 0, switches = [], votes = [], mine = [], begun = [], spotifyId = null, results = [];
  const VIEWS = ['setup', 'prep', 'play', 'final'];
  const view = (name) => {
    VIEWS.forEach((v) => { $(v).hidden = v !== name; });
    document.body.classList.toggle('aa-voting', name === 'play'); // na votação some o topo do site
    window.scrollTo(0, 0);
  };

  // ---------- paleta da capa: a página fica nas cores do álbum ----------
  const toHsl = (r, g, b) => {
    r /= 255; g /= 255; b /= 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
    let h = 0, s = 0;
    if (mx !== mn) { const d = mx - mn; s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn); h = (mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60; }
    return [h, s, l];
  };
  const hsla = (h, s, l, a) => 'hsl(' + Math.round(h) + ' ' + Math.round(s * 100) + '% ' + Math.round(l * 100) + '%' + (a != null ? ' / ' + a : '') + ')';
  // luminância de uma cor HSL (para escolher texto preto ou branco em cima dela)
  function lum(h, s, l) {
    const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
    const f = (n) => { const v = l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1)); return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    return 0.2126 * f(0) + 0.7152 * f(8) + 0.0722 * f(4);
  }
  let themeSeq = 0;
  function applyTheme(url) {
    const my = ++themeSeq, im = new Image();
    im.crossOrigin = 'anonymous';
    im.onload = () => {
      if (my !== themeSeq) return;
      try {
        const N = 48, c = document.createElement('canvas');
        c.width = c.height = N;
        const x = c.getContext('2d', { willReadFrequently: true });
        x.drawImage(im, 0, 0, N, N);
        const d = x.getImageData(0, 0, N, N).data, buckets = new Map();
        for (let k = 0; k < d.length; k += 4) {
          const key = ((d[k] >> 4) << 8) | ((d[k + 1] >> 4) << 4) | (d[k + 2] >> 4);
          const b = buckets.get(key) || { n: 0, r: 0, g: 0, b: 0 };
          b.n++; b.r += d[k]; b.g += d[k + 1]; b.b += d[k + 2];
          buckets.set(key, b);
        }
        const cols = [...buckets.values()].map((b) => ({ share: b.n / (N * N), hsl: toHsl(b.r / b.n, b.g / b.n, b.b / b.n) })).sort((a, b) => b.share - a.share);
        // fundo: a cor que mais aparece; destaque: a mais viva que aparece um tanto
        const score = (c) => c.share * c.hsl[1] ** 2 * (1.2 - Math.abs(c.hsl[2] - 0.55));
        const vivid = cols.filter((c) => c.share > 0.004 && c.hsl[2] > 0.18 && c.hsl[2] < 0.88).sort((a, b) => score(b) - score(a))[0];
        setTheme(cols[0].hsl, vivid && vivid.hsl[1] > 0.22 ? vivid.hsl : null);
      } catch { /* capa sem permissão de leitura: fica o visual padrão */ }
    };
    im.src = url;
  }
  function setTheme(base, acc) {
    const [h, s0, l0] = base, s = Math.min(s0, 0.55), light = l0 > 0.72;
    const v = light
      ? { bg: hsla(h, s * 0.55, 0.94), surface: hsla(h, s * 0.4, 0.985), 'surface-2': hsla(h, s * 0.5, 0.9), line: hsla(h, s * 0.4, 0.83), ink: hsla(h, 0.35, 0.1), muted: hsla(h, 0.12, 0.38) }
      : { bg: hsla(h, s * 0.6, 0.07), surface: hsla(h, s * 0.5, 0.11), 'surface-2': hsla(h, s * 0.5, 0.155), line: hsla(h, s * 0.45, 0.21), ink: hsla(h, 0.3, 0.95), muted: hsla(h, 0.14, 0.68) };
    // destaque legível no fundo; capa sem cor viva: destaque neutro no tom da capa
    const [ah, as, al] = acc || [h, Math.min(s0, 0.2), light ? 0.2 : 0.88];
    const aS = acc ? Math.max(as, 0.55) : as, aL = acc ? (light ? Math.min(Math.max(al, 0.3), 0.42) : Math.min(Math.max(al, 0.55), 0.7)) : al;
    v.live = hsla(ah, aS, aL);
    v['live-ink'] = lum(ah, aS, aL) > 0.4 ? '#0b0b0b' : '#ffffff';
    v['aa-glow'] = hsla(ah, aS, aL, light ? 0.22 : 0.28);
    v['aa-glow2'] = hsla(h, Math.max(s0, 0.3), light ? 0.75 : 0.35, light ? 0.35 : 0.3);
    v['aa-good'] = light ? '#1f7a12' : '#5ee35e';
    v['aa-mid'] = light ? '#946600' : '#ffc83d';
    v['aa-bad'] = light ? '#c0341d' : '#ff6b4a';
    const root = document.documentElement;
    Object.entries(v).forEach(([k, val]) => root.style.setProperty('--' + k, val));
    root.style.colorScheme = light ? 'light' : 'dark';
    root.classList.add('aa-themed');
  }
  const THEME_VARS = ['bg', 'surface', 'surface-2', 'line', 'ink', 'muted', 'live', 'live-ink', 'aa-glow', 'aa-glow2', 'aa-good', 'aa-mid', 'aa-bad'];
  function clearTheme() {
    themeSeq++;
    const root = document.documentElement;
    THEME_VARS.forEach((k) => root.style.removeProperty('--' + k));
    root.style.removeProperty('color-scheme');
    root.classList.remove('aa-themed');
  }



  // ---------- busca ----------
  let searchSeq = 0, searchTimer = null;
  async function search(q) {
    q = q.trim();
    if (q.length < 2) return;
    const my = ++searchSeq;
    $('aa-search-info').textContent = 'Buscando…';
    try {
      const r = await dz('search/album?q=' + encodeURIComponent(q) + '&limit=24');
      if (my !== searchSeq) return;
      results = r.data || [];
      $('aa-search-info').textContent = results.length ? '' : 'Nada encontrado. Tente outro nome.';
      $('aa-results').replaceChildren(...results.map((a) => {
        const b = el('button', { type: 'button', class: 'aa-res' }, [
          el('img', { src: a.cover_medium, alt: '', loading: 'lazy' }),
          el('strong', { text: a.title }),
          el('span', { text: a.artist.name }),
          el('small', { text: (TIPO[a.record_type] || 'Álbum') + ' · ' + a.nb_tracks + (a.nb_tracks === 1 ? ' faixa' : ' faixas') })
        ]);
        b.addEventListener('click', () => openAlbum(a.id));
        return b;
      }));
    } catch { if (my === searchSeq) $('aa-search-info').textContent = 'Não deu para falar com o Deezer. Tente de novo.'; }
  }

  async function openAlbum(id) {
    $('aa-search-info').textContent = 'Abrindo o álbum…';
    try {
      const [a, tr] = await Promise.all([dz('album/' + id), dz('album/' + id + '/tracks?limit=300')]);
      album = {
        id: a.id, title: a.title, artist: a.artist.name, cover: a.cover_xl || a.cover_big, coverSmall: a.cover_medium,
        year: (a.release_date || '').slice(0, 4), label: a.label || '', genres: ((a.genres && a.genres.data) || []).map((g) => g.name),
        type: TIPO[a.record_type] || 'Álbum', link: a.link, upc: a.upc || '',
        tracks: (tr.data || []).map((t) => ({ id: t.id, title: t.title, dur: t.duration, preview: t.preview, disk: t.disk_number, artist: t.artist && t.artist.name }))
      };
      if (!album.tracks.length) throw new Error('sem faixas');
    } catch { $('aa-search-info').textContent = 'Não deu para abrir esse álbum. Tente outro.'; return; }
    $('aa-search-info').textContent = '';
    applyTheme(album.coverSmall);
    renderPrep();
    view('prep');
  }

  // ---------- preparação: como ouvir ----------
  function renderPrep() {
    const tot = album.tracks.reduce((s, t) => s + t.dur, 0);
    const discos = new Set(album.tracks.map((t) => t.disk)).size;
    $('aa-head').replaceChildren(
      el('img', { class: 'aa-cover', src: album.cover, alt: 'Capa de ' + album.title }),
      el('div', {}, [
        el('p', { class: 'eyebrow', text: album.type + (album.year ? ' · ' + album.year : '') }),
        el('h2', { class: 'final-title', text: album.title }),
        el('p', { class: 'lede', text: album.artist }),
        el('p', { class: 'note', text: album.tracks.length + ' faixas · ' + Math.round(tot / 60) + ' min' + (discos > 1 ? ' · ' + discos + ' discos' : '') + (album.label ? ' · ' + album.label : '') + (album.genres.length ? ' · ' + album.genres.join(', ') : '') })
      ])
    );
    const saved = load(SP_KEY, {})[album.id];
    $('aa-sp-link').value = saved ? 'https://open.spotify.com/album/' + saved : '';
    $('aa-sp-search').href = 'https://open.spotify.com/search/' + encodeURIComponent(album.artist + ' ' + album.title) + '/albums';
    $('aa-start-err').textContent = '';
    checkSpotify();
    if (!saved) findSpotify();
  }
  // procura o álbum no Spotify sozinho (pelo código de barras, senão pelo nome); sem achar, o streamer cola o link
  async function findSpotify() {
    const a = album, info = $('aa-sp-info');
    info.classList.remove('error');
    info.textContent = 'Procurando o álbum no Spotify…';
    let r = null;
    try { r = await (await fetch('/api/spotify-find?' + new URLSearchParams({ upc: a.upc, title: a.title, artist: a.artist }))).json(); } catch { /* sem resposta */ }
    if (album !== a || $('aa-sp-link').value.trim()) return; // trocou de álbum ou já colou um link
    if (r && r.id) {
      $('aa-sp-link').value = 'https://open.spotify.com/album/' + r.id;
      await checkSpotify();
      if (album === a && spotifyId === r.id) info.textContent = '✓ Achei no Spotify: ' + r.name + ' (' + r.artist + '). Se não for esse, cole outro link.';
    } else info.textContent = 'Não achei esse álbum no Spotify sozinho. Cole o link acima.';
  }
  const spIdOf = (s) => (String(s).match(/album[/:]([A-Za-z0-9]{22})/) || [])[1] || null;
  let spSeq = 0;
  async function checkSpotify() {
    const id = spIdOf($('aa-sp-link').value), my = ++spSeq;
    spotifyId = id;
    const info = $('aa-sp-info');
    info.classList.remove('error');
    if (!$('aa-sp-link').value.trim()) { info.textContent = ''; return; }
    if (!id) { info.textContent = 'Esse não parece um link de álbum do Spotify.'; info.classList.add('error'); return; }
    info.textContent = 'Conferindo…';
    try {
      const r = await (await fetch('https://open.spotify.com/oembed?url=' + encodeURIComponent('https://open.spotify.com/album/' + id))).json();
      if (my !== spSeq) return;
      const same = Kit.norm(r.title).includes(Kit.norm(album.title).slice(0, 12)) || Kit.norm(album.title).includes(Kit.norm(r.title).slice(0, 12));
      info.textContent = same ? '✓ Spotify: ' + r.title : '⚠ No Spotify esse link é "' + r.title + '". Confira se é o mesmo álbum.';
    } catch { if (my === spSeq) info.textContent = 'Link do Spotify: ' + id; }
  }

  // ---------- avaliação ----------
  // antes de começar: o aviso dos cookies (o Spotify só revela que é prévia depois de tocar, então avisa antes)
  function start() {
    $('aa-start-err').textContent = '';
    if (!spotifyId) { $('aa-start-err').textContent = 'Cole o link do álbum no Spotify para começar.'; return; }
    if (load(COOKIE_KEY, false)) return begin();
    askCookies(true);
  }
  function askCookies(starting) {
    const d = $('aa-cookies');
    $('aa-cookies-steps').replaceChildren(cookieSteps());
    d.querySelectorAll('.aa-dlg-btns [value="ok"], .aa-dlg-btns [value="mesmo"]').forEach((b) => { b.hidden = !starting; });
    d.querySelector('.aa-dlg-btns [value=""]').textContent = starting ? 'Cancelar' : 'Fechar';
    d.onclose = () => {
      if (!starting) return;
      if (d.returnValue === 'ok') save(COOKIE_KEY, true);
      if (d.returnValue === 'ok' || d.returnValue === 'mesmo') begin();
    };
    d.returnValue = '';
    d.showModal();
  }
  async function begin() {
    spMap = null; spFallback = false;
    {
      const m = load(SP_KEY, {}); m[album.id] = spotifyId; save(SP_KEY, m);
      $('aa-start').disabled = true; $('aa-start').textContent = 'Abrindo o Spotify…';
      spMap = await loadSpotifyTracks();
      $('aa-start').disabled = false; $('aa-start').textContent = 'Começar a avaliação';
      spFallback = !spMap || !spMap.some((x) => x);
    }
    CAPA = album.tracks.length;
    votes = [...album.tracks, 0].map(() => new Map());
    mine = [...album.tracks, 0].map(() => null);
    begun = album.tracks.map(() => false);
    switches = [];
    cur = -1; sel = -1;
    $('aa-cover').src = album.cover;
    $('aa-cover').alt = 'Capa de ' + album.title;
    $('aa-title').textContent = album.title;
    $('aa-artist').textContent = album.artist + (album.year ? ' · ' + album.year : '');
    view('play');
    setupPlayer();
    goTo(0, false, true); // começa pausado: o streamer escolhe quando dar o play
  }
  // auto: o próprio Spotify já trocou de faixa (e está tocando); paused: carrega sem tocar
  function goTo(i, auto, paused) {
    if (i < 0 || i >= album.tracks.length || i === cur) return;
    cur = i;
    begun[i] = !!auto;
    if (sel !== CAPA) { sel = i; setVoting(auto ? i : -1); } // votando na capa: a capa continua na tela
    if (!auto) loadTrack(i, !paused);
    renderCurrent();
    renderList();
  }
  // abre a votação do item (faixa ou capa) ou fecha tudo (-1)
  function setVoting(idx) {
    const last = switches[switches.length - 1];
    if (last && last.idx === idx) return;
    switches.push({ at: Date.now(), idx });
    if (idx >= 0) sim.q = 3.5 + Math.random() * 6;
    schedule();
  }
  const votingOpen = () => { const last = switches[switches.length - 1]; return !!last && last.idx === sel && sel >= 0; };
  // a música começou a andar: libera a votação da faixa
  function trackStarted() {
    if (cur < 0 || begun[cur]) return;
    begun[cur] = true;
    if (sel === cur) setVoting(cur);
  }
  function select(i) {
    sel = i;
    setVoting(i === CAPA || begun[i] ? i : -1);
    renderCurrent();
    renderList();
  }
  // faixa que estava na tela no instante t (o chat vê a tela com atraso)
  function trackAt(t) {
    for (let k = switches.length - 1; k >= 0; k--) if (switches[k].at <= t) return switches[k].idx;
    return -1;
  }
  function parseNota(text) {
    const m = String(text || '').trim().toLowerCase().match(/^(?:nota\s*:?\s*)?(\d{1,2}(?:[.,]\d{1,2})?)(?:\s*\/\s*10)?$/);
    if (!m) return null;
    const v = Number(m[1].replace(',', '.'));
    return v >= 0 && v <= 10 ? Math.round(v * 10) / 10 : null;
  }
  function onChat(msg) {
    if ($('play').hidden || !msg.user) return;
    const v = parseNota(msg.text);
    if (v == null) return;
    const idx = trackAt(Date.now() - Kit.delayMs());
    if (idx < 0) return;
    votes[idx].set(msg.user, { name: msg.name, v });
    schedule();
  }
  let pending = false;
  function schedule() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => { pending = false; renderCurrent(); renderList(); });
  }
  const chatAvg = (i) => avg([...votes[i].values()].map((x) => x.v));

  function renderCurrent() {
    const capa = sel === CAPA, t = album.tracks[sel], n = votes[sel].size, c = chatAvg(sel);
    $('aa-pos').textContent = capa ? 'Capa do álbum' : 'Faixa ' + (sel + 1) + ' de ' + album.tracks.length + ' · ' + mmss(t.dur);
    $('aa-track').textContent = capa ? album.title : t.title;
    const call = $('aa-call');
    if (votingOpen()) {
      call.className = 'aa-call';
      call.replaceChildren(document.createTextNode(capa ? 'Chat, mande a nota da ' : 'Chat, mande a nota desta '), el('strong', { text: capa ? 'capa' : 'faixa' }), document.createTextNode(' de 0 a 10 (ex.: 8 ou 7,5)'));
    } else {
      const go = el('button', { type: 'button', class: 'link-btn', text: 'Liberar agora' });
      go.addEventListener('click', () => { begun[sel] = true; setVoting(sel); });
      call.className = 'aa-call closed';
      call.replaceChildren(el('span', { text: '⏳ A votação abre quando a música começar. ' }), go);
    }
    $('aa-nav').hidden = capa;
    $('aa-capa-back').hidden = !capa;
    $('aa-capa-back').textContent = '← Voltar para a faixa ' + (cur + 1);
    $('aa-capa-btn').disabled = capa;
    $('aa-capa-btn').textContent = capa ? '🗳 Votação da capa aberta' : '🗳 Votar na capa';
    const cc = chatAvg(CAPA);
    $('aa-capa-chat').textContent = fmt(cc); $('aa-capa-chat').className = tone(cc);
    $('aa-capa-mine').textContent = fmt(mine[CAPA]); $('aa-capa-mine').className = tone(mine[CAPA]);
    $('aa-capa').classList.toggle('on', capa);
    $('aa-chat').textContent = fmt(c);
    $('aa-chat').className = tone(c);
    $('aa-count').textContent = n ? n + (n === 1 ? ' nota' : ' notas') : 'nenhuma nota ainda';
    const mi = $('aa-mine');
    if (document.activeElement !== mi) mi.value = mine[sel] == null ? '' : fmt(mine[sel]);
    mi.className = 'aa-mine-in ' + tone(mine[sel]);
    $('aa-range').value = mine[sel] == null ? 5 : mine[sel];
    $('aa-range').classList.toggle('unset', mine[sel] == null);
    $('aa-mine-hint').hidden = mine[sel] != null;
    // distribuição das notas do chat (0 a 10)
    const bins = Array(11).fill(0);
    votes[sel].forEach((x) => { bins[Math.floor(x.v)]++; });
    const max = Math.max(1, ...bins);
    $('aa-bars').replaceChildren(...bins.map((b, k) => el('span', { class: 'aa-bar' }, [el('i', { style: 'height:' + Math.round((b / max) * 100) + '%' }), el('small', { text: String(k) })])));
    $('aa-prev').disabled = cur === 0;
    $('aa-next').textContent = cur === album.tracks.length - 1 ? 'Ver o resultado 🏁' : 'Próxima faixa →';
  }
  function renderList() {
    $('aa-list').replaceChildren(...album.tracks.map((t, i) => {
      const c = chatAvg(i);
      const li = el('li', { class: (i === sel ? 'now' : '') + (i === cur && sel === CAPA ? ' playing' : '') }, [
        el('span', { class: 'aa-n', text: String(i + 1) }),
        el('span', { class: 'aa-t' }, [el('strong', { text: t.title }), el('small', { text: mmss(t.dur) + (t.artist && t.artist !== album.artist ? ' · ' + t.artist : '') })]),
        el('span', { class: 'aa-s ' + tone(c), title: 'Nota do chat', text: fmt(c) }),
        el('span', { class: 'aa-s mine ' + tone(mine[i]), title: 'Sua nota', text: fmt(mine[i]) })
      ]);
      li.addEventListener('click', () => { if (i === cur) return select(i); sel = i; goTo(i); }); // clicar numa faixa sai da capa
      return li;
    }));
  }

  // ---------- player do site (o do Spotify toca por trás) ----------
  // estado do que está tocando: pos/dur em ms, "at" = quando pos foi lido (para a barra andar sozinha)
  const P = { playing: false, moving: false, pos: 0, dur: 0, at: 0, ready: false };
  let spApi = null, spCtrl = null, spMap = null, spFallback = false, lastDur = 0, uiTimer = null;
  // shouldPlay: pedimos para tocar e a música ainda não andou; ended: esta faixa já acabou
  let shouldPlay = false, ended = false, expectDur = 0, loadAt = 0, watchdog = null;
  // fresh: o Spotify já está mandando notícias da faixa nova (depois de trocar, ainda chegam avisos da anterior)
  let fresh = true;
  const spWait = [];
  window.onSpotifyIframeApiReady = (api) => { spApi = api; spWait.splice(0).forEach((f) => f(api)); };
  function spotifyApi() {
    return new Promise((resolve) => {
      if (spApi) return resolve(spApi);
      spWait.push(resolve);
      if (!document.querySelector('script[data-spotify]')) document.head.append(el('script', { src: 'https://open.spotify.com/embed/iframe-api/v1', async: true, 'data-spotify': '1' }));
    });
  }
  // faixas do Spotify ↔ faixas do Deezer: pelo nome, senão pela posição e duração
  async function loadSpotifyTracks() {
    try {
      const r = await fetch('/api/spotify-album?id=' + encodeURIComponent(spotifyId));
      if (!r.ok) throw new Error('spotify');
      const sp = (await r.json()).tracks || [];
      if (!sp.length) throw new Error('vazio');
      const base = (s) => Kit.norm(String(s).replace(/\s*[-–([].*$/, '')) || Kit.norm(s);
      const used = new Set();
      return album.tracks.map((t, i) => {
        let k = sp.findIndex((x, j) => !used.has(j) && base(x.title) === base(t.title));
        if (k < 0 && sp[i] && !used.has(i) && Math.abs(sp[i].duration - t.dur * 1000) < 5000) k = i;
        if (k < 0) k = sp.findIndex((x, j) => !used.has(j) && Math.abs(x.duration - t.dur * 1000) < 2000);
        if (k < 0) return null;
        used.add(k);
        return sp[k];
      });
    } catch { return null; }
  }
  const autoNext = () => setting('aa-auto', true);

  function setupPlayer() {
    stopPlayer();
    note('');
    const B = (cls, label, text) => el('button', { type: 'button', class: 'aa-pl-btn ' + cls, 'aria-label': label, title: label, text });
    const prev = B('prev', 'Faixa anterior', '⏮'), play = B('aa-pl-play', 'Tocar', '▶'), next = B('next', 'Próxima faixa', '⏭');
    const seek = el('div', { class: 'aa-pl-seek', role: 'slider', 'aria-label': 'Posição na faixa', tabindex: '0' }, [el('i'), el('b')]);
    const auto = el('input', { type: 'checkbox', id: 'aa-auto' });
    auto.checked = autoNext();
    auto.addEventListener('change', () => save('conteudinho:aa-auto', auto.checked));
    prev.addEventListener('click', () => goTo(cur - 1));
    next.addEventListener('click', () => goTo(cur + 1));
    play.addEventListener('click', togglePlay);
    seek.addEventListener('click', (e) => { const r = seek.getBoundingClientRect(); seekTo(((e.clientX - r.left) / r.width) * P.dur); });
    seek.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); seekTo(posNow() + (e.key === 'ArrowRight' ? 10000 : -10000)); } });
    const pl = el('div', { class: 'aa-pl' }, [
      el('div', { class: 'aa-pl-now' }, [el('small', { id: 'aa-pl-src', text: 'Tocando pelo Spotify' }), el('strong', { id: 'aa-pl-title' })]),
      el('div', { class: 'aa-pl-time' }, [el('span', { id: 'aa-pl-pos', text: '0:00' }), seek, el('span', { id: 'aa-pl-dur', text: '0:00' })]),
      el('div', { class: 'aa-pl-btns' }, [prev, play, next]),
      el('label', { class: 'aa-pl-auto' }, [auto, document.createTextNode(' Passar para a próxima faixa quando acabar')])
    ]);
    const parts = [pl];
    {
      // o player do Spotify fica pequeno, logo abaixo do nosso: é ele que toca (o site comanda)
      const holder = el('div');
      parts.push(el('div', { class: 'aa-sp-mini' }, [holder]));
      spotifyApi().then((api) => {
        if ($('play').hidden) return;
        const first = spMap && (spMap[cur] || spMap.find((x) => x));
        api.createController(holder, { uri: first ? first.uri : 'spotify:album:' + spotifyId, width: '100%', height: 80 }, (ctrl) => {
          spCtrl = ctrl;
          ctrl.addListener('ready', () => { P.ready = true; fresh = true; if (shouldPlay && !P.moving) ctrl.play(); });
          ctrl.addListener('playback_update', (e) => onSpotify(e && e.data));
        });
      });
      if (spFallback) note('Não deu para pegar as faixas no Spotify: troque a faixa no player do Spotify e a avaliação acompanha.');
    }
    $('aa-player').replaceChildren(...parts);
    clearInterval(uiTimer);
    uiTimer = setInterval(renderPlayer, 250);
    renderPlayer();
  }
  function note(text, warn) {
    const n = $('aa-player-note');
    if (Array.isArray(text)) n.replaceChildren(...text); else n.textContent = text;
    n.classList.toggle('aa-warn', !!warn);
  }
  const setP = (o) => { Object.assign(P, o, 'pos' in o ? { at: performance.now() } : {}); renderPlayer(); };
  // a barra só anda sozinha quando a música está andando de verdade (no começo o Spotify fica um tempo em 0:00 carregando)
  const posNow = () => Math.min(P.dur || Infinity, P.pos + (P.playing && P.moving ? performance.now() - P.at : 0));
  function renderPlayer() {
    if (!$('aa-pl-pos') || !album) return;
    const pos = posNow(), dur = P.dur;
    $('aa-pl-pos').textContent = mmss(pos / 1000);
    $('aa-pl-dur').textContent = dur ? mmss(dur / 1000) : mmss(album.tracks[cur] ? album.tracks[cur].dur : 0);
    const seek = document.querySelector('.aa-pl-seek');
    const pct = dur ? Math.min(100, (pos / dur) * 100) : 0;
    seek.firstChild.style.width = pct + '%';
    seek.lastChild.style.left = pct + '%';
    seek.setAttribute('aria-valuenow', String(Math.round(pos / 1000)));
    const play = document.querySelector('.aa-pl-play');
    const on = (P.playing && P.moving) || shouldPlay;
    play.textContent = on ? '⏸' : '▶';
    play.setAttribute('aria-label', on ? 'Pausar' : 'Tocar');
    $('aa-pl-src').textContent = shouldPlay && !P.moving ? 'Carregando no Spotify…' : 'Tocando pelo Spotify';
    // segurança: o Spotify parou de avisar e o tempo já passou do fim da faixa
    if (P.playing && P.moving && P.dur && !ended && P.pos + (performance.now() - P.at) > P.dur + 2500) trackEnded();
    document.querySelector('.aa-pl-btn.prev').disabled = cur <= 0;
    document.querySelector('.aa-pl-btn.next').disabled = cur >= album.tracks.length - 1;
    $('aa-pl-title').textContent = album.tracks[cur] ? album.tracks[cur].title : '';
    document.querySelector('.aa-pl').classList.toggle('playing', P.playing && P.moving);
  }
  // toca a faixa i no player do Spotify (por trás)
  function loadTrack(i, autoplay) {
    ended = false;
    clearTimeout(watchdog);
    callPlay(false);
    setP({ pos: 0, dur: 0, playing: false, moving: false });
    if (spFallback) return;
    const sp = spMap && spMap[i];
    if (!sp) { shouldPlay = false; note('Essa faixa não está nesse álbum do Spotify.'); if (spCtrl) spCtrl.pause(); return; }
    if (!$('aa-player-note').classList.contains('aa-warn')) note('');
    shouldPlay = autoplay !== false;
    expectDur = sp.duration;
    loadAt = performance.now();
    fresh = !spCtrl;
    setP({ dur: sp.duration });
    if (!spCtrl) return; // o player ainda está abrindo: toca quando ficar pronto
    spCtrl.loadUri(sp.uri);
    if (shouldPlay) armWatchdog(i);
  }
  // se em 4 s a música não sair do 0:00, manda tocar de novo; se ainda não andar, pede um clique no ▶
  function armWatchdog(i) {
    clearTimeout(watchdog);
    watchdog = setTimeout(() => {
      if (cur !== i || P.moving || !shouldPlay || !spCtrl) return;
      spCtrl.play();
      watchdog = setTimeout(() => { if (cur === i && !P.moving && shouldPlay) { shouldPlay = false; callPlay(true); renderPlayer(); } }, 4000);
    }, 4000);
  }
  // ▶ piscando: o navegador só deixa o som começar depois de um clique
  function callPlay(on) {
    const b = document.querySelector('.aa-pl-play');
    if (b) b.classList.toggle('call', on);
    if (on) note('Clique no ▶ para começar a tocar: o navegador pede um clique antes de liberar o som.');
    else if (!$('aa-player-note').classList.contains('aa-warn') && /Clique no ▶/.test($('aa-player-note').textContent)) note('');
  }
  function togglePlay() {
    if (!spCtrl) return;
    callPlay(false);
    if (P.playing && P.moving) { shouldPlay = false; spCtrl.pause(); return; }
    shouldPlay = true;
    // parado no meio: continua de onde estava; parado no começo (ou travado no 0:00): toca do início
    if (P.pos > 1500 && !ended) (spCtrl.resume || spCtrl.togglePlay).call(spCtrl);
    else { ended = false; spCtrl.play(); }
    armWatchdog(cur);
  }
  function seekTo(ms) {
    if (!P.dur) return;
    ms = Math.max(0, Math.min(P.dur - 500, ms));
    if (spCtrl) spCtrl.seek(ms / 1000);
    ended = false;
    setP({ pos: ms });
  }
  function trackEnded() {
    if (ended) return;
    ended = true;
    if (autoNext() && cur < album.tracks.length - 1) goTo(cur + 1);
  }
  function onSpotify(d) {
    if (!d) return;
    const pos = d.position || 0;
    if (!fresh) { if (pos < 3000) fresh = true; else return; } // ainda é a faixa anterior (ex.: o aviso de fim repetido)
    // aviso atrasado da faixa anterior (duração de outra faixa, logo depois da troca): ignora
    if (performance.now() - loadAt < 3000 && d.duration > 31500 && expectDur && Math.abs(d.duration - expectDur) > 2500) return;
    const moving = !d.isPaused && pos > 0 && pos !== P.pos;
    setP({ playing: !d.isPaused, moving, pos, dur: d.duration || P.dur });
    if (moving) { shouldPlay = false; clearTimeout(watchdog); callPlay(false); trackStarted(); }
    // fim da faixa: o Spotify chega no fim e fica parado ali ("tocando" na última posição), sem avisar
    if (d.duration && pos >= d.duration - 700 && !d.isPaused) trackEnded();
    if (!d.duration || Math.abs(d.duration - lastDur) < 1000) return;
    lastDur = d.duration;
    // faixa bem mais curta que a de verdade: o Spotify está tocando só a prévia (o player não achou o login)
    const real = spMap && spMap[cur] ? spMap[cur].duration : album.tracks[cur].dur * 1000;
    const preview = d.duration <= 31500 && real > 40000 && real - d.duration > 5000; // prévia: uns 15 a 30 s
    if (preview) note(previewHelp(), true);
    else if ($('aa-player-note').classList.contains('aa-warn')) note('');
    if (preview || !spFallback) return;
    // sem a lista do Spotify: acha a faixa do álbum com a mesma duração
    const near = album.tracks.map((t, i) => ({ i, diff: Math.abs(t.dur * 1000 - d.duration) })).filter((x) => x.diff < 2500);
    if (!near.length) return;
    near.sort((a, b) => Math.abs(a.i - (cur + 1)) - Math.abs(b.i - (cur + 1)) || a.diff - b.diff);
    goTo(near[0].i, true);
  }
  // o navegador não deixa o player do Spotify ver o login (cookies de terceiros bloqueados)
  // passo a passo de cada navegador para o player do Spotify ver o login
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
  function previewHelp() {
    save(COOKIE_KEY, false); // na próxima avaliação o aviso aparece de novo antes de começar
    return [
      el('strong', { text: '⚠ O Spotify está tocando só a prévia.' }),
      document.createTextNode(navigator.brave ? ' O Shields do Brave está escondendo o seu login do player. Para tocar inteira:' : ' O navegador está escondendo o seu login do player. Para tocar inteira:'),
      cookieSteps(),
      el('small', { text: 'Depois de liberar, recarregue esta página. Enquanto isso, o Spotify toca só um trecho de cada faixa.' })
    ];
  }

  function stopPlayer() {
    clearInterval(uiTimer);
    if (spCtrl) { try { spCtrl.destroy(); } catch { /* já saiu */ } spCtrl = null; }
    lastDur = 0; shouldPlay = false; ended = false;
    clearTimeout(watchdog);
    Object.assign(P, { playing: false, moving: false, pos: 0, dur: 0, ready: false });
    $('aa-player').replaceChildren();
  }

  // ---------- resultado ----------
  function finish() {
    stopPlayer();
    const rows = album.tracks.map((t, i) => ({ t, i, chat: chatAvg(i), n: votes[i].size, mine: mine[i], spread: spread(i) }));
    const rated = rows.filter((r) => r.chat != null);
    const chat = avg(rated.map((r) => r.chat)), me = avg(rows.filter((r) => r.mine != null).map((r) => r.mine));
    const byChat = rated.slice().sort((a, b) => b.chat - a.chat);
    const both = rows.filter((r) => r.chat != null && r.mine != null).sort((a, b) => Math.abs(b.chat - b.mine) - Math.abs(a.chat - a.mine));
    const divisive = rated.filter((r) => r.n >= 3).sort((a, b) => b.spread - a.spread)[0];
    const capaChat = chatAvg(CAPA), capaMine = mine[CAPA];
    $('f-cover').src = album.cover;
    $('f-title').textContent = album.title;
    $('f-artist').textContent = album.artist + (album.year ? ' · ' + album.year : '');
    $('f-scores').replaceChildren(scoreBox('Nota do chat', chat, rated.length ? votesTotal() + ' notas em ' + rated.length + (rated.length === 1 ? ' faixa' : ' faixas') : 'o chat não deu nota'), scoreBox('Sua nota', me, me == null ? 'você não deu nota' : ''));
    const high = [];
    if (capaChat != null || capaMine != null) high.push(el('div', { class: 'aa-hl aa-hl-capa' }, [el('img', { src: album.coverSmall, alt: '' }), el('div', {}, [el('small', { text: '🖼 A capa' }), el('strong', {}, [el('span', { class: tone(capaChat), text: 'chat ' + fmt(capaChat) }), document.createTextNode(' · '), el('span', { class: tone(capaMine), text: 'você ' + fmt(capaMine) })]), el('span', { text: votes[CAPA].size ? votes[CAPA].size + (votes[CAPA].size === 1 ? ' nota do chat' : ' notas do chat') : 'o chat não deu nota' })])]));
    if (byChat.length) high.push(card('🏆 Melhor faixa (chat)', byChat[0]));
    if (byChat.length > 1) high.push(card('👎 Pior faixa (chat)', byChat[byChat.length - 1]));
    if (both.length && Math.abs(both[0].chat - both[0].mine) >= 1.5) high.push(card('⚔️ Vocês mais discordaram', both[0], 'chat ' + fmt(both[0].chat) + ' × você ' + fmt(both[0].mine)));
    if (divisive && divisive.spread >= 2) high.push(card('🤔 A mais polêmica', divisive, 'notas de ' + fmt(Math.min(...[...votes[divisive.i].values()].map((x) => x.v))) + ' a ' + fmt(Math.max(...[...votes[divisive.i].values()].map((x) => x.v)))));
    $('f-high').replaceChildren(...high);
    const order = byChat.concat(rows.filter((r) => r.chat == null));
    $('f-list').replaceChildren(...order.map((r, k) => el('li', {}, [
      el('span', { class: 'aa-n', text: r.chat == null ? '–' : k + 1 + 'º' }),
      el('span', { class: 'aa-t' }, [el('strong', { text: r.t.title }), el('small', { text: 'faixa ' + (r.i + 1) + ' · ' + (r.n ? r.n + (r.n === 1 ? ' nota' : ' notas') : 'sem nota do chat') })]),
      el('span', { class: 'aa-s ' + tone(r.chat), title: 'Nota do chat', text: fmt(r.chat) }),
      el('span', { class: 'aa-s mine ' + tone(r.mine), title: 'Sua nota', text: fmt(r.mine) })
    ])));
    // entra no ranking do canal (o mesmo álbum avaliado de novo substitui o anterior)
    const rank = loadRank().filter((h) => h.id !== album.id);
    rank.unshift({ id: album.id, title: album.title, artist: album.artist, cover: album.coverSmall, year: album.year, chat, me, capaChat, capaMine, at: Date.now(), best: byChat[0] ? byChat[0].t.title : null });
    save(rankKey(), rank.slice(0, 300));
    renderFinalRank();
    Kit.sfx('revela');
    view('final');
  }
  function spread(i) {
    const v = [...votes[i].values()].map((x) => x.v), m = avg(v);
    return v.length ? Math.sqrt(avg(v.map((x) => (x - m) ** 2))) : 0;
  }
  const votesTotal = () => votes.slice(0, album.tracks.length).reduce((s, m) => s + m.size, 0);
  const scoreBox = (label, v, sub) => el('div', { class: 'aa-score big' }, [el('small', { text: label }), el('b', { class: tone(v), text: fmt(v) }), el('span', { text: sub || '' })]);
  const card = (label, r, sub) => el('div', { class: 'aa-hl' }, [el('small', { text: label }), el('strong', { text: r.t.title }), el('span', { text: sub || 'nota do chat ' + fmt(r.chat) })]);

  // ---------- ranking de álbuns de cada canal ----------
  const channel = () => String((window.Live && Live.saved().channel) || '').toLowerCase();
  const rankKey = () => 'conteudinho:albuns:' + (channel() || 'sem-canal');
  function loadRank() {
    const key = rankKey();
    // os álbuns avaliados antes do ranking por canal vão para o primeiro canal que abrir a página
    const old = load(OLD_HIST, null);
    if (old) { if (!load(key, []).length) save(key, old); localStorage.removeItem(OLD_HIST); }
    return load(key, []);
  }
  // por: 'chat' ou 'me' (a nota do streamer); quem não tem a nota vai para o fim
  const rankBy = () => (setting('aa-rank-by', 'chat') === 'me' ? 'me' : 'chat');
  function sortRank(list, by) {
    const other = by === 'chat' ? 'me' : 'chat', v = (h, k) => (h[k] == null ? -1 : h[k]);
    return list.slice().sort((a, b) => v(b, by) - v(a, by) || v(b, other) - v(a, other) || a.at - b.at);
  }
  const ordinal = (n) => n + 'º';
  function rankToggle(box, after) {
    const by = rankBy();
    box.replaceChildren(...[['chat', 'Nota do chat'], ['me', 'Sua nota']].map(([k, label]) => {
      const b = el('button', { type: 'button', class: 'seg-btn', 'aria-pressed': String(by === k), text: label });
      b.addEventListener('click', () => { save('conteudinho:aa-rank-by', k); after(); });
      return b;
    }));
  }
  function rankRow(h, k, by, opts) {
    const li = el('li', { class: opts.now === h.id ? 'now' : '' }, [
      el('span', { class: 'aa-n', text: h[by] == null ? '–' : ordinal(k + 1) }),
      el('img', { src: h.cover, alt: '', loading: 'lazy' }),
      el('span', { class: 'aa-t' }, [el('strong', { text: h.title }), el('small', { text: h.artist + (h.year ? ' · ' + h.year : '') + (h.best ? ' · melhor: ' + h.best : '') })]),
      el('span', { class: 'aa-s ' + tone(h.chat), title: 'Nota do chat', text: fmt(h.chat) }),
      el('span', { class: 'aa-s mine ' + tone(h.me), title: 'Sua nota', text: fmt(h.me) })
    ]);
    if (opts.open) li.addEventListener('click', () => openAlbum(h.id));
    if (opts.remove) {
      const x = el('button', { type: 'button', class: 'aa-rank-x', title: 'Excluir do histórico', 'aria-label': 'Excluir ' + h.title + ' do histórico' }, [el('span', { 'aria-hidden': 'true', text: '🗑' }), el('span', { class: 'aa-rank-x-txt', text: 'Excluir' })]);
      x.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!confirm('Excluir "' + h.title + '" do histórico de álbuns deste canal? Isso não dá para desfazer.')) return;
        save(rankKey(), loadRank().filter((r) => r.id !== h.id));
        renderHist();
      });
      li.append(x);
    }
    return li;
  }
  const rankName = () => (channel() ? 'Ranking de álbuns · ' + channel() : 'Ranking de álbuns (conecte o chat para ter o ranking da sua live)');
  function renderHist() {
    const list = sortRank(loadRank(), rankBy());
    $('aa-hist-box').hidden = !list.length;
    $('aa-rank-title').textContent = rankName();
    rankToggle($('aa-rank-by'), renderHist);
    $('aa-hist').replaceChildren(...list.map((h, k) => rankRow(h, k, rankBy(), { open: true, remove: true })));
  }
  // no resultado: em que lugar o álbum entrou e o ranking (os 10 primeiros, mais ele se ficou abaixo)
  function renderFinalRank() {
    const by = rankBy(), all = loadRank(), list = sortRank(all, by);
    const place = (b) => sortRank(all, b).findIndex((h) => h.id === album.id) + 1;
    const me = all.find((h) => h.id === album.id), n = all.length;
    const pos = $('f-rank-pos');
    if (n < 2) pos.replaceChildren(el('strong', { text: '🏅 Primeiro álbum do ranking' + (channel() ? ' de ' + channel() : '') + '!' }), document.createTextNode(' Os próximos que vocês avaliarem entram nessa lista.'));
    else {
      const parts = [];
      if (me.chat != null) parts.push(el('span', {}, [document.createTextNode('No ranking do chat entrou em '), el('strong', { text: ordinal(place('chat')) + ' lugar' }), document.createTextNode(' de ' + n + ' álbuns.')]));
      else parts.push(el('span', { text: 'O chat não deu nota, então no ranking do chat ele fica no fim.' }));
      if (me.me != null) parts.push(el('span', {}, [document.createTextNode(' No seu, em '), el('strong', { text: ordinal(place('me')) }), document.createTextNode('.')]));
      pos.replaceChildren(el('span', { class: 'aa-medal', text: place(by) === 1 && me[by] != null ? '🏆 ' : '🏅 ' }), ...parts);
    }
    $('f-rank-t').textContent = rankName();
    rankToggle($('f-rank-by'), renderFinalRank);
    const k = list.findIndex((h) => h.id === album.id);
    const top = list.slice(0, 10).map((h, i) => rankRow(h, i, by, { now: album.id }));
    if (k >= 10) top.push(el('li', { class: 'aa-rank-gap', 'aria-hidden': 'true', text: '…' }), rankRow(list[k], k, by, { now: album.id }));
    $('f-rank-list').replaceChildren(...top);
  }

  // chat de teste: notas em volta da "qualidade" de cada faixa
  const sim = { q: 7 };
  function simMsg() {
    if (Math.random() < 0.15) return ['kkkkk', 'que som', 'pula essa', 'hino'][Math.floor(Math.random() * 4)];
    const v = Math.max(0, Math.min(10, sim.q + (Math.random() + Math.random() + Math.random() - 1.5) * 3));
    return Math.random() < 0.3 ? (Math.round(v * 2) / 2).toString().replace('.', ',') : String(Math.round(v));
  }

  function init() {
    $('aa-search').addEventListener('submit', (e) => { e.preventDefault(); clearTimeout(searchTimer); search($('aa-q').value); });
    $('aa-q').addEventListener('input', () => { clearTimeout(searchTimer); searchTimer = setTimeout(() => search($('aa-q').value), 450); });
    $('aa-back').addEventListener('click', () => { clearTheme(); renderHist(); view('setup'); });
    $('aa-sp-link').addEventListener('input', checkSpotify);
    $('aa-start').addEventListener('click', start);
    $('aa-cookies-how').addEventListener('click', () => askCookies(false));
    $('aa-range').addEventListener('input', () => { mine[sel] = Number($('aa-range').value); renderCurrent(); renderList(); });
    $('aa-capa-btn').addEventListener('click', () => select(CAPA));
    $('aa-capa-back').addEventListener('click', () => select(cur));
    // nota exata: digita no número grande (8,7 / 9.25 / 10); vazio = sem nota
    $('aa-mine').addEventListener('input', () => {
      const raw = $('aa-mine').value.trim(), v = raw ? parseNota(raw) : null;
      $('aa-mine').classList.toggle('bad', !!raw && v == null);
      if (raw && v == null) return;
      mine[sel] = v;
      $('aa-mine').className = 'aa-mine-in ' + tone(v);
      $('aa-range').value = v == null ? 5 : v;
      $('aa-range').classList.toggle('unset', v == null);
      $('aa-mine-hint').hidden = v != null;
      renderList();
      renderCurrent();
    });
    $('aa-mine').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('aa-mine').blur(); });
    $('aa-mine').addEventListener('blur', () => renderCurrent());
    $('aa-prev').addEventListener('click', () => goTo(cur - 1));
    $('aa-next').addEventListener('click', () => (cur === album.tracks.length - 1 ? finish() : goTo(cur + 1)));
    $('aa-end').addEventListener('click', finish);
    $('f-new').addEventListener('click', () => { clearTheme(); renderHist(); view('setup'); $('aa-q').focus(); });
    window.addEventListener('beforeunload', (e) => { if (!$('play').hidden && votes.some((m) => m.size)) { e.preventDefault(); e.returnValue = ''; } });
    liveBar($('livebar'), onChat, () => { if (!$('setup').hidden) renderHist(); }, { semAtraso: true });
    Live.simulator(simMsg);
    renderHist();
    window.__aa = { state: () => ({ album, cur, sel, open: votingOpen(), begun, votes, mine, switches, P, spMap, spFallback, ctrl: spCtrl }), chat: onChat, open: openAlbum, follow: onSpotify, parse: parseNota };
  }
  init();
})();
