/*
 * Conteudinho — Avaliar álbum: o streamer escolhe um álbum e avalia faixa a faixa junto com o chat.
 * 1) busca no Deezer: capa de 1000 px, faixas, ano e gravadora;
 * 2) toca pelo Spotify (faixa inteira para quem tem Premium): o player do site comanda o do Spotify;
 *    a página fica nas cores da capa do álbum;
 * 3) em cada faixa o chat manda a nota de 0 a 10 (vale a última de cada um) e o streamer dá a dele;
 *    a votação da faixa só abre quando a música começa a tocar (ou quando o streamer libera)
 *    e continua aberta depois que ela acaba, até o streamer encerrar;
 *    a capa tem votação própria, que o streamer abre quando quiser (não entra na média do álbum);
 * 4) no fim: nota do álbum (média das faixas), melhor e pior faixa e onde o streamer e o chat discordaram;
 *    cada canal (a live conectada) tem o seu ranking de álbuns, e o resultado mostra onde o álbum entrou.
 * A nota do chat vai para a faixa que estava na tela da live quando ele viu (descontado o atraso da live).
 * Tela da votação: um palco 16:9 para a live (capa desfocada de fundo, faixas, letra sincronizada do LRCLIB,
 * espaço da câmera, painel de votação com o chat reconstruído) e embaixo a barra de controles do streamer.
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
  let album = null, cur = -1, sel = -1, CAPA = 0, switches = [], votes = [], mine = [], begun = [], closed = [], spotifyId = null, results = [];
  const VIEWS = ['setup', 'prep', 'play', 'final'];
  const view = (name) => {
    VIEWS.forEach((v) => { $(v).hidden = v !== name; });
    document.body.classList.toggle('aa-voting', name === 'play' || name === 'final'); // na votação e no resultado: tela cheia, sem o topo do site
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
    v['aa-acc'] = acc ? hsla(ah, aS, Math.min(Math.max(al, 0.62), 0.74)) : hsla(h, Math.min(s0, 0.25), 0.86); // destaque do palco (fundo sempre escuro)
    v['aa-glow2'] = hsla(h, Math.max(s0, 0.3), light ? 0.75 : 0.35, light ? 0.35 : 0.3);
    v['aa-good'] = light ? '#1f7a12' : '#5ee35e';
    v['aa-mid'] = light ? '#946600' : '#ffc83d';
    v['aa-bad'] = light ? '#c0341d' : '#ff6b4a';
    const root = document.documentElement;
    Object.entries(v).forEach(([k, val]) => root.style.setProperty('--' + k, val));
    root.style.colorScheme = light ? 'light' : 'dark';
    root.classList.add('aa-themed');
  }
  const THEME_VARS = ['bg', 'surface', 'surface-2', 'line', 'ink', 'muted', 'live', 'live-ink', 'aa-glow', 'aa-glow2', 'aa-acc', 'aa-good', 'aa-mid', 'aa-bad'];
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
    closed = album.tracks.map(() => false);
    switches = [];
    cur = -1; sel = -1;
    $('aa-cover').src = album.cover;
    $('aa-cover').alt = 'Capa de ' + album.title;
    $('aa-bg').style.backgroundImage = 'url("' + album.cover + '")';
    $('aa-artist').textContent = album.artist;
    feed.length = 0; renderFeed();
    lyr.clear();
    view('play');
    setupPlayer();
    goTo(0, false, true); // começa pausado: o streamer escolhe quando dar o play
  }
  // auto: o próprio Spotify já trocou de faixa (e está tocando); paused: carrega sem tocar
  function goTo(i, auto, paused) {
    if (i < 0 || i >= album.tracks.length || i === cur) return;
    cur = i;
    begun[i] = !!auto;
    closed[i] = false;
    if (sel !== CAPA) { sel = i; setVoting(auto ? i : -1); } // votando na capa: a capa continua na tela
    if (!auto) loadTrack(i, !paused);
    loadLyrics(i);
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
    setVoting(i === CAPA || (begun[i] && !closed[i]) ? i : -1);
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
    const idx = v == null ? -1 : trackAt(Date.now() - Kit.delayMs());
    if (idx >= 0) votes[idx].set(msg.user, { name: msg.name, v });
    feed.push({ name: msg.name, text: msg.text, vote: v != null, counted: idx >= 0, k: ++feedSeq });
    if (feed.length > 40) feed.splice(0, feed.length - 40);
    schedule();
  }
  // ---------- chat reconstruído na tela ----------
  const feed = [];
  let feedSeq = 0, feedShown = 0;
  const nameColor = (n) => { let h = 0; for (const c of String(n)) h = (h * 31 + c.charCodeAt(0)) % 360; return 'hsl(' + h + ' 75% 68%)'; };
  // emotes da Kick vêm como [emote:id:nome]
  function msgNodes(text) {
    const out = [], re = /\[emote:(\d+):([^\]]*)\]/g;
    let last = 0, m;
    while ((m = re.exec(text))) {
      if (m.index > last) out.push(document.createTextNode(text.slice(last, m.index)));
      out.push(el('img', { class: 'aa-emote', src: 'https://files.kick.com/emotes/' + m[1] + '/fullsize', alt: m[2], title: m[2] }));
      last = re.lastIndex;
    }
    if (last < text.length) out.push(document.createTextNode(text.slice(last)));
    return out;
  }
  function renderFeed() {
    const box = $('aa-feed');
    box.replaceChildren(...feed.slice(-14).map((m) => el('li', { class: (m.counted ? 'vote' : m.vote ? 'late' : '') + (m.k > feedShown ? ' new' : '') }, [
      el('strong', { style: 'color:' + nameColor(m.name), text: m.name }),
      el('span', {}, msgNodes(m.text))
    ])));
    feedShown = feedSeq;
  }
  let pending = false;
  function schedule() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => { pending = false; renderCurrent(); renderList(); if (feedShown !== feedSeq) renderFeed(); });
  }
  const chatAvg = (i) => avg([...votes[i].values()].map((x) => x.v));

  const btn = (text, cls, fn, id) => { const b = el('button', { type: 'button', class: cls, text }); if (id) b.id = id; b.addEventListener('click', fn); return b; };
  // medidor do rodapé do palco: rótulo, nota grande, barra de 0 a 10 e um detalhe
  function meter(box, label, v, sub) {
    box.replaceChildren(
      el('p', { class: 'aa-kicker', text: label }),
      el('div', { class: 'aa-meter-row' }, [el('b', { class: tone(v), text: fmt(v) }), el('i', {}, [el('u', { style: 'width:' + (v == null ? 0 : v * 10) + '%' })])]),
      el('small', { text: sub || '' })
    );
  }
  function renderCurrent() {
    const capa = sel === CAPA, t = album.tracks[sel], n = votes[sel].size, c = chatAvg(sel), open = votingOpen();
    const over = !capa && ended && sel === cur && open; // a música acabou e a votação continua
    // palco: o que está em votação
    $('aa-pos').textContent = album.title + (album.year ? ' (' + album.year + ')' : '') + ' · ' + (capa ? 'a capa' : 'faixa ' + (sel + 1) + ' de ' + album.tracks.length);
    $('aa-track').textContent = capa ? album.title : t.title;
    $('aa-vote-q').textContent = capa ? 'Que nota essa capa?' : 'Que nota essa faixa?';
    const st = $('aa-vote-st');
    st.className = 'aa-vote-st ' + (over ? 'over' : open ? 'open' : 'shut');
    st.textContent = over ? 'A música acabou · últimos votos!' : open ? 'Votação aberta' : !capa && closed[sel] ? 'Votação encerrada' : 'Abre quando a música começar';
    $('aa-vote-how').hidden = !open;
    $('aa-chat').textContent = fmt(c);
    $('aa-chat').className = tone(c);
    $('aa-count').textContent = String(n);
    const tracks = album.tracks.map((_, i) => i);
    const rated = tracks.filter((i) => votes[i].size || mine[i] != null).length;
    const albChat = avg(tracks.map(chatAvg).filter((x) => x != null)), albMe = avg(tracks.map((i) => mine[i]).filter((x) => x != null));
    $('aa-ctx').textContent = rated ? 'Já avaliaram ' + rated + ' de ' + album.tracks.length + ' faixas' : 'Começando a avaliação';
    $('aa-ctx2').textContent = albChat != null || albMe != null ? 'Média do álbum até agora · chat ' + fmt(albChat) + ' · ' + (channel() || 'streamer') + ' ' + fmt(albMe) : album.tracks.length + ' faixas pela frente';
    const me = mine[sel], both = [c, me].filter((x) => x != null);
    meter($('aa-m-me'), channel() || 'Streamer', me, me == null ? 'ainda sem nota' : 'nota do streamer');
    meter($('aa-m-chat'), 'Plateia', c, n + (n === 1 ? ' voto' : ' votos'));
    meter($('aa-m-fin'), 'Final', avg(both), both.length === 2 ? 'média do streamer e do chat' : '');
    // controles
    const ctl = [];
    if (capa) ctl.push(el('span', { class: 'aa-ctl-st', text: 'Votação da capa aberta.' }), btn('✓ Encerrar votação da capa', 'btn btn-live btn-sm', () => select(cur), 'aa-capa-back'));
    else if (over) ctl.push(el('span', { class: 'aa-ctl-st on', text: '🎵 A música acabou. A votação segue aberta.' }), btn(closeLabel(), 'btn btn-live btn-sm aa-close', closeVoting));
    else if (open) ctl.push(el('span', { class: 'aa-ctl-st on', text: '● Aberta' }), btn('Encerrar votação', 'btn btn-ghost btn-sm', closeVoting));
    else if (closed[sel]) ctl.push(el('span', { class: 'aa-ctl-st', text: '✓ Encerrada' }), btn('Reabrir', 'btn btn-ghost btn-sm', () => { closed[sel] = false; setVoting(sel); }));
    else ctl.push(el('span', { class: 'aa-ctl-st', text: '⏳ Abre quando a música começar' }), btn('Liberar agora', 'btn btn-ghost btn-sm', () => { begun[sel] = true; setVoting(sel); }));
    $('aa-ctl').replaceChildren(...ctl);
    $('aa-capa-btn').hidden = capa;
    $('aa-capa-btn').textContent = votes[CAPA].size || mine[CAPA] != null ? '🖼 Reabrir votação da capa' : '🖼 Votar na capa';
    const mi = $('aa-mine');
    if (document.activeElement !== mi) mi.value = me == null ? '' : fmt(me);
    mi.className = 'aa-mine-in ' + tone(me);
    $('aa-range').value = me == null ? 5 : me;
    $('aa-range').classList.toggle('unset', me == null);
    $('aa-prev').disabled = cur === 0;
    $('aa-next').textContent = cur === album.tracks.length - 1 ? 'Ver o resultado 🏁' : 'Próxima →';
  }
  // lista de faixas do palco, em duas colunas (a capa no fim)
  function renderList() {
    const items = album.tracks.map((t, i) => {
      const c = chatAvg(i);
      const li = el('li', { class: (i === sel ? 'now' : '') + (i === cur ? ' playing' : '') }, [
        el('span', { class: 'aa-tl-n', text: String(i + 1).padStart(2, '0') }),
        el('span', { class: 'aa-tl-t', text: t.title }),
        el('span', { class: 'aa-tl-s ' + tone(c), text: c == null ? '–' : fmt(c) })
      ]);
      li.addEventListener('click', () => { if (i === cur) return select(i); sel = i; goTo(i); }); // clicar numa faixa sai da capa
      return li;
    });
    const cc = chatAvg(CAPA), capaLi = el('li', { class: 'capa' + (sel === CAPA ? ' now' : '') }, [el('span', { class: 'aa-tl-n', text: '◎' }), el('span', { class: 'aa-tl-t', text: 'Capa do álbum' }), el('span', { class: 'aa-tl-s ' + tone(cc), text: cc == null ? '–' : fmt(cc) })]);
    capaLi.addEventListener('click', () => select(CAPA));
    const box = $('aa-list');
    box.classList.toggle('many', album.tracks.length > 20);
    box.classList.toggle('lots', album.tracks.length > 30);
    box.replaceChildren(...items, capaLi);
  }

  // ---------- letra sincronizada (LRCLIB: grátis, sem chave, com o tempo de cada verso) ----------
  const lyr = new Map();
  let lyrKey = '';
  async function loadLyrics(i) {
    if (lyr.has(i)) {
      renderLyrics();
      if (trOn()) loadTr(i);
      if (i === cur && i + 1 < album.tracks.length) loadLyrics(i + 1);
      return;
    }
    lyr.set(i, null);
    renderLyrics();
    const t = album.tracks[i], artist = t.artist || album.artist;
    const get = (path) => fetch('https://lrclib.net/api/' + path).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    let r = await get('get?' + new URLSearchParams({ artist_name: artist, track_name: t.title, album_name: album.title, duration: String(Math.round(t.dur)) }));
    if (!r || (!r.syncedLyrics && !r.instrumental)) {
      // pela busca: nome sem "(feat. …)", "- Remastered" etc., com duração parecida
      const clean = t.title.replace(/\s*[([][^)\]]*[)\]]/g, '').replace(/\s+-\s+.*$/, '').trim() || t.title;
      const list = await get('search?' + new URLSearchParams({ track_name: clean, artist_name: album.artist }));
      if (Array.isArray(list)) r = list.filter((x) => (x.syncedLyrics || x.instrumental) && Math.abs((x.duration || 0) - t.dur) <= 6).sort((a, b) => Math.abs(a.duration - t.dur) - Math.abs(b.duration - t.dur))[0] || r;
    }
    const lines = [];
    String((r && r.syncedLyrics) || '').split('\n').forEach((row) => {
      const m = row.match(/^\[(\d+):(\d+(?:\.\d+)?)\](.*)$/);
      if (m) lines.push({ t: (Number(m[1]) * 60 + Number(m[2])) * 1000, text: m[3].trim() });
    });
    lyr.set(i, { lines, instrumental: !!(r && r.instrumental), id: r && r.syncedLyrics ? r.id : null, tr: undefined });
    lyrKey = '';
    renderLyrics();
    if (trOn()) loadTr(i);
    // já deixa a letra (e a tradução) da próxima faixa pronta
    if (i === cur && i + 1 < album.tracks.length) loadLyrics(i + 1);
  }
  // tradução da letra (feita no servidor, pelo Claude; cada letra é traduzida uma vez só)
  // L.tr: undefined = ainda não pediu, null = pedindo, false = não tem (já é em português, sem chave…), [] = os versos traduzidos
  const trOn = () => setting('aa-traduzir', true);
  let trServer = true;
  async function loadTr(i) {
    const L = lyr.get(i);
    if (!trServer || !L || !L.id || !L.lines.length || L.tr !== undefined) return;
    L.tr = null;
    L.trErr = false;
    trStatus();
    try {
      const r = await fetch('/api/traduzir-letra?id=' + encodeURIComponent(L.id));
      if (!r.ok) throw new Error(String(r.status));
      const j = await r.json();
      if (j.off) { trServer = false; const o = $('aa-tr-opt'); if (o) o.hidden = true; }
      L.trPt = j.lang === 'pt';
      L.tr = Array.isArray(j.lines) && j.lines.length === L.lines.length && j.lines.some((x) => x) ? j.lines : false;
    } catch {
      // deu erro: tenta de novo daqui a pouco (até 3 vezes)
      L.tr = undefined;
      L.trErr = true;
      L.trTries = (L.trTries || 0) + 1;
      if (L.trTries < 3) setTimeout(() => { if (lyr.get(i) === L && trOn()) loadTr(i); }, 8000 * L.trTries);
    }
    trStatus();
    if (i === cur) { lyrKey = ''; renderLyrics(); }
  }
  // ao lado da opção: traduzindo…, já é em português, não deu
  function trStatus() {
    const n = $('aa-tr-st');
    if (!n) return;
    const L = lyr.get(cur);
    let t = '';
    if (trOn() && L && L.lines.length) {
      if (L.tr === null) t = 'traduzindo…';
      else if (L.trPt) t = 'já é em português';
      else if (L.tr === undefined && L.trErr) t = 'não deu, tentando de novo';
      else if (L.tr === false) t = 'sem tradução';
    }
    if (n.textContent !== t) n.textContent = t;
  }
  // legenda: o verso atual (grande) e o próximo; com tradução, a tradução grande em cima e o original menor embaixo
  function renderLyrics() {
    trStatus();
    const box = $('aa-lyrics'), L = lyr.get(cur);
    const real = spMap && spMap[cur] ? spMap[cur].duration : (album.tracks[cur] ? album.tracks[cur].dur * 1000 : 0);
    const preview = P.dur && real - P.dur > 5000; // tocando só a prévia: o tempo não é o da faixa
    if (!L || preview || (!L.lines.length && !L.instrumental)) { if (!box.hidden) { box.hidden = true; lyrKey = ''; } return; }
    box.hidden = false;
    if (!L.lines.length) { if (lyrKey !== 'inst') { lyrKey = 'inst'; box.replaceChildren(el('p', { class: 'aa-ly cur', text: '♪ Instrumental' })); } return; }
    const pos = posNow() + 250;
    let k = -1;
    for (let j = 0; j < L.lines.length && L.lines[j].t <= pos; j++) k = j;
    const tr = trOn() && Array.isArray(L.tr) ? L.tr : null;
    const key = cur + ':' + k + (tr ? ':t' : '');
    if (key === lyrKey) return;
    lyrKey = key;
    const line = (j, cls) => { const x = j >= 0 && L.lines[j]; return el('p', { class: 'aa-ly ' + cls + (x && !x.text ? ' wait' : ''), text: !x ? '' : x.text || '♪ ♪ ♪' }); };
    const first = k < 0 ? el('p', { class: 'aa-ly cur wait', text: '♪ ♪ ♪' }) : line(k, 'cur');
    // sem tradução, ou num trecho sem canto: o próximo verso, como antes
    if (!tr || k < 0 || !L.lines[k].text) return box.replaceChildren(first, line(k + 1, 'next'));
    // tradução igual ao original (um nome, um "yeah") não aparece de novo
    const t = k >= 0 && L.lines[k].text && tr[k] && Kit.norm(tr[k]) !== Kit.norm(L.lines[k].text) ? tr[k] : '';
    // com tradução: o português grande no lugar do verso, e o original menor embaixo
    if (!t) return box.replaceChildren(first);
    box.replaceChildren(el('p', { class: 'aa-ly tr', text: t }), el('p', { class: 'aa-ly orig', text: L.lines[k].text }));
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
    const trBox = el('input', { type: 'checkbox', id: 'aa-traduzir' });
    trBox.checked = trOn();
    trBox.addEventListener('change', () => { save('conteudinho:aa-traduzir', trBox.checked); if (trBox.checked) loadTr(cur); lyrKey = ''; renderLyrics(); });
    prev.addEventListener('click', () => goTo(cur - 1));
    next.addEventListener('click', () => goTo(cur + 1));
    play.addEventListener('click', togglePlay);
    seek.addEventListener('click', (e) => { const r = seek.getBoundingClientRect(); seekTo(((e.clientX - r.left) / r.width) * P.dur); });
    seek.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); seekTo(posNow() + (e.key === 'ArrowRight' ? 10000 : -10000)); } });
    const pl = el('div', { class: 'aa-pl' }, [
      el('div', { class: 'aa-pl-now' }, [el('small', { id: 'aa-pl-src', text: 'Tocando pelo Spotify' }), el('strong', { id: 'aa-pl-title' })]),
      el('div', { class: 'aa-pl-time' }, [el('span', { id: 'aa-pl-pos', text: '0:00' }), seek, el('span', { id: 'aa-pl-dur', text: '0:00' })]),
      el('div', { class: 'aa-pl-btns' }, [prev, play, next]),
      el('div', { class: 'aa-pl-opts' }, [
        el('label', { class: 'aa-pl-auto' }, [auto, document.createTextNode(' Ao encerrar a votação, tocar a próxima')]),
        el('label', { class: 'aa-pl-auto', id: 'aa-tr-opt', hidden: !trServer }, [trBox, document.createTextNode(' Legenda traduzida'), el('em', { class: 'aa-tr-st', id: 'aa-tr-st' })])
      ])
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
    renderLyrics();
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
  // a música acabou: a votação continua aberta até o streamer encerrar
  function trackEnded() {
    if (ended) return;
    ended = true;
    schedule();
  }
  const closeLabel = () => (autoNext() && cur < album.tracks.length - 1 ? '✓ Encerrar votação e tocar a próxima' : '✓ Encerrar votação');
  // o streamer fecha a votação da faixa; se a música já acabou, passa para a próxima (com a opção ligada)
  function closeVoting() {
    if (sel === CAPA) return;
    closed[sel] = true;
    setVoting(-1);
    if (sel === cur && ended && autoNext() && cur < album.tracks.length - 1) goTo(cur + 1);
    renderCurrent();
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
    return [el('strong', { text: '⚠ O Spotify está tocando só a prévia (o navegador escondeu o seu login). ' }), btn('Ver como liberar', 'link-btn', () => askCookies(false))];
  }

  function stopPlayer() {
    clearInterval(uiTimer);
    if (spCtrl) { try { spCtrl.destroy(); } catch { /* já saiu */ } spCtrl = null; }
    lastDur = 0; shouldPlay = false; ended = false;
    clearTimeout(watchdog);
    Object.assign(P, { playing: false, moving: false, pos: 0, dur: 0, ready: false });
    $('aa-player').replaceChildren();
  }

  // ---------- resultado (também vai para a live: palco com animação de entrada) ----------
  function finish() {
    stopPlayer();
    const rows = album.tracks.map((t, i) => ({ t, i, chat: chatAvg(i), n: votes[i].size, mine: mine[i], spread: spread(i) }));
    const rated = rows.filter((r) => r.chat != null);
    const chat = avg(rated.map((r) => r.chat)), me = avg(rows.filter((r) => r.mine != null).map((r) => r.mine));
    const final = avg([chat, me].filter((x) => x != null));
    const byChat = rated.slice().sort((a, b) => b.chat - a.chat);
    const both = rows.filter((r) => r.chat != null && r.mine != null).sort((a, b) => Math.abs(b.chat - b.mine) - Math.abs(a.chat - a.mine));
    const divisive = rated.filter((r) => r.n >= 3).sort((a, b) => b.spread - a.spread)[0];
    const capaChat = chatAvg(CAPA), capaMine = mine[CAPA], who = channel() || 'Streamer';
    $('f-bg').style.backgroundImage = 'url("' + album.cover + '")';
    $('f-cover').src = album.cover;
    $('f-cover').alt = 'Capa de ' + album.title;
    $('f-kicker').textContent = ['Resultado', album.year, album.tracks.length + (album.tracks.length === 1 ? ' faixa' : ' faixas')].filter(Boolean).join(' · ');
    $('f-artist').textContent = album.artist;
    $('f-title').textContent = album.title;
    const total = votesTotal();
    $('f-scores').replaceChildren(
      resScore('Chat', chat, total ? total + (total === 1 ? ' nota' : ' notas') + ' em ' + rated.length + (rated.length === 1 ? ' faixa' : ' faixas') : 'o chat não deu nota'),
      resScore(who, me, me == null ? 'sem nota' : 'nota do streamer'),
      resScore('Nota do álbum', final, chat != null && me != null ? 'média do chat e do streamer' : '', true)
    );
    const high = [];
    const vs = (i) => [...votes[i].values()].map((x) => x.v);
    if (byChat.length) high.push(card('🏆', 'Melhor faixa', byChat[0].t.title, 'chat ' + fmt(byChat[0].chat), tone(byChat[0].chat)));
    if (byChat.length > 1) { const w = byChat[byChat.length - 1]; high.push(card('👎', 'Pior faixa', w.t.title, 'chat ' + fmt(w.chat), tone(w.chat))); }
    if (both.length && Math.abs(both[0].chat - both[0].mine) >= 1.5) high.push(card('⚔️', 'Mais discordaram', both[0].t.title, 'chat ' + fmt(both[0].chat) + ' × ' + who + ' ' + fmt(both[0].mine)));
    if (divisive && divisive.spread >= 2) high.push(card('🤔', 'A mais polêmica', divisive.t.title, 'notas de ' + fmt(Math.min(...vs(divisive.i))) + ' a ' + fmt(Math.max(...vs(divisive.i)))));
    if (capaChat != null || capaMine != null) high.push(card('🖼', 'A capa', capaChat != null ? 'chat ' + fmt(capaChat) : who + ' ' + fmt(capaMine), (capaChat != null && capaMine != null ? who + ' ' + fmt(capaMine) + ' · ' : '') + (votes[CAPA].size ? votes[CAPA].size + (votes[CAPA].size === 1 ? ' nota do chat' : ' notas do chat') : 'o chat não deu nota'), tone(capaChat != null ? capaChat : capaMine)));
    high.forEach((c, k) => c.style.setProperty('--d', (0.55 + k * 0.12) + 's'));
    $('f-high').replaceChildren(...high);
    const order = byChat.concat(rows.filter((r) => r.chat == null));
    $('f-list').classList.toggle('many', order.length > 24);
    $('f-list').replaceChildren(...order.map((r, k) => el('li', { class: k === 0 && r.chat != null ? 'top' : '' }, [
      el('span', { class: 'aa-res-n', text: r.chat == null ? '–' : ordinal(k + 1) }),
      el('span', { class: 'aa-res-t', text: r.t.title }),
      el('span', { class: 'aa-res-s ' + tone(r.chat), title: 'Nota do chat', text: fmt(r.chat) }),
      el('span', { class: 'aa-res-s me ' + tone(r.mine), title: 'Nota do streamer', text: fmt(r.mine) })
    ])));
    // entra no ranking do canal (o mesmo álbum avaliado de novo substitui o anterior)
    const rank = loadRank().filter((h) => h.id !== album.id);
    rank.unshift({ id: album.id, title: album.title, artist: album.artist, cover: album.coverSmall, year: album.year, chat, me, capaChat, capaMine, at: Date.now(), best: byChat[0] ? byChat[0].t.title : null });
    save(rankKey(), rank.slice(0, 300));
    renderFinalRank();
    Kit.sfx('revela');
    view('final');
    revealResult();
  }
  // nota grande do resultado: sobe do zero até a nota, e a barra enche junto
  function resScore(label, v, sub, fin) {
    return el('div', { class: 'aa-res-score' + (fin ? ' fin' : '') }, [
      el('p', { class: 'aa-kicker', text: label }),
      el('b', { class: tone(v), 'data-v': v == null ? '' : String(v), text: fmt(v) }),
      el('i', {}, [el('u', { 'data-w': v == null ? '0' : String(v * 10) })]),
      el('small', { text: sub || '' })
    ]);
  }
  const card = (icon, label, title, sub, cls) => el('div', { class: 'aa-res-card' }, [
    el('p', { class: 'aa-res-card-l' }, [el('span', { 'aria-hidden': 'true', text: icon + ' ' }), document.createTextNode(label)]),
    el('strong', { text: title }),
    el('small', { class: cls || '', text: sub })
  ]);
  function revealResult() {
    const box = $('aa-res'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    box.classList.remove('go');
    void box.offsetWidth; // recomeça as animações
    box.classList.add('go');
    box.querySelectorAll('.aa-res-score').forEach((sc, k) => {
      const b = sc.querySelector('b'), u = sc.querySelector('u'), v = b.dataset.v === '' ? null : Number(b.dataset.v), delay = 350 + k * 220;
      u.style.width = '0%';
      setTimeout(() => { u.style.width = u.dataset.w + '%'; }, calm ? 0 : delay);
      if (v == null || calm) { b.textContent = fmt(v); return; }
      b.textContent = fmt(0);
      const t0 = performance.now() + delay, dur = 1100;
      const step = (now) => { const p = Math.min(1, Math.max(0, (now - t0) / dur)); b.textContent = fmt(v * (1 - (1 - p) ** 3)); if (p < 1) requestAnimationFrame(step); };
      requestAnimationFrame(step);
    });
  }
  function spread(i) {
    const v = [...votes[i].values()].map((x) => x.v), m = avg(v);
    return v.length ? Math.sqrt(avg(v.map((x) => (x - m) ** 2))) : 0;
  }
  const votesTotal = () => votes.slice(0, album.tracks.length).reduce((s, m) => s + m.size, 0);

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
  // no resultado: em que lugar o álbum entrou no ranking da live (os 8 primeiros, mais ele se ficou abaixo)
  function renderFinalRank() {
    const by = rankBy(), other = by === 'chat' ? 'me' : 'chat', all = loadRank(), list = sortRank(all, by), n = all.length;
    const me = all.find((h) => h.id === album.id);
    const placeBy = (b) => sortRank(all, b).findIndex((h) => h.id === album.id) + 1;
    $('f-rank-t').textContent = channel() ? 'Ranking da live · ' + channel() : 'Ranking de álbuns';
    const pos = $('f-rank-pos'), byName = by === 'chat' ? 'pela nota do chat' : 'pela nota do streamer';
    if (n < 2) pos.replaceChildren(el('b', { class: 'aa-place-n top' }, [document.createTextNode('1'), el('sup', { text: 'º' })]), el('div', {}, [el('strong', { text: 'Primeiro álbum do ranking!' }), el('span', { text: 'os próximos que vocês avaliarem entram aqui' })]));
    else if (me[by] == null) pos.replaceChildren(el('b', { class: 'aa-place-n', text: '–' }), el('div', {}, [el('strong', { text: by === 'chat' ? 'O chat não deu nota' : 'Sem nota do streamer' }), el('span', { text: 'fica no fim do ranking ' + byName })]));
    else {
      const p = placeBy(by);
      pos.replaceChildren(el('b', { class: 'aa-place-n' + (p === 1 ? ' top' : '') }, [document.createTextNode(String(p)), el('sup', { text: 'º' })]), el('div', {}, [
        el('strong', { text: p === 1 ? '🏆 Novo topo do ranking!' : 'lugar no ranking' }),
        el('span', { text: 'de ' + n + ' álbuns ' + byName + (me[other] != null ? ' · ' + (by === 'chat' ? 'pelo streamer: ' : 'pelo chat: ') + ordinal(placeBy(other)) : '') })
      ]));
    }
    rankToggle($('f-rank-by'), renderFinalRank);
    const k = list.findIndex((h) => h.id === album.id), MAX = 8;
    const row = (h, i) => el('li', { class: h.id === album.id ? 'now' : '' }, [
      el('span', { class: 'aa-res-n', text: h[by] == null ? '–' : ordinal(i + 1) }),
      el('img', { src: h.cover, alt: '', loading: 'lazy' }),
      el('span', { class: 'aa-res-a' }, [el('strong', { text: h.title }), el('small', { text: h.artist + (h.year ? ' · ' + h.year : '') })]),
      el('span', { class: 'aa-res-s ' + tone(h[by]), text: fmt(h[by]) })
    ]);
    const items = list.slice(0, MAX).map(row);
    if (k >= MAX) items.push(el('li', { class: 'gap', 'aria-hidden': 'true', text: '…' }), row(list[k], k));
    $('f-rank-list').replaceChildren(...items);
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
    // nota exata: digita no número grande (8,7 / 9.25 / 10); vazio = sem nota
    $('aa-mine').addEventListener('input', () => {
      const raw = $('aa-mine').value.trim(), v = raw ? parseNota(raw) : null;
      $('aa-mine').classList.toggle('bad', !!raw && v == null);
      if (raw && v == null) return;
      mine[sel] = v;
      $('aa-mine').className = 'aa-mine-in ' + tone(v);
      $('aa-range').value = v == null ? 5 : v;
      $('aa-range').classList.toggle('unset', v == null);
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
    window.__aa = { state: () => ({ album, cur, sel, open: votingOpen(), ended, closed, begun, votes, mine, switches, P, spMap, spFallback, ctrl: spCtrl, lyr: [...lyr].map(([i, L]) => ({ i, id: L && L.id, n: L && L.lines.length, tr: L && (Array.isArray(L.tr) ? L.tr.length : String(L.tr)) })) }), chat: onChat, open: openAlbum, follow: onSpotify, parse: parseNota };
  }
  init();
})();
