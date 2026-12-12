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
  // cor da nota pelo número que aparece (3,96 aparece 4,0 e pinta como 4,0): ciano, verde, amarelo, laranja, vermelho, preto
  const tone = (v) => { if (v == null) return ''; const r = Math.round(v * 10) / 10; return r > 9 ? 's-top' : r >= 8 ? 's-hi' : r >= 6 ? 's-mid' : r >= 4 ? 's-lo' : r > 1 ? 's-red' : 's-zero'; };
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
    v['aa-top'] = light ? '#007f93' : '#2ee0f7';
    v['aa-good'] = light ? '#1f7a12' : '#5ee35e';
    v['aa-mid'] = light ? '#946600' : '#ffc83d';
    v['aa-bad'] = light ? '#b85500' : '#ff8a3d';
    v['aa-red'] = light ? '#c8102e' : '#ff2e2e';
    const root = document.documentElement;
    Object.entries(v).forEach(([k, val]) => root.style.setProperty('--' + k, val));
    root.style.colorScheme = light ? 'light' : 'dark';
    root.classList.add('aa-themed');
  }
  const THEME_VARS = ['bg', 'surface', 'surface-2', 'line', 'ink', 'muted', 'live', 'live-ink', 'aa-glow', 'aa-glow2', 'aa-acc', 'aa-top', 'aa-good', 'aa-mid', 'aa-bad', 'aa-red'];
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
    resetLyrics();
    renderPrep();
    view('prep');
    // a tradução demora uns segundos: o álbum inteiro já vai sendo traduzido enquanto o streamer se ajeita
    if (trOn()) { prepAll(); prepTrack(0).then(renderPrepTr); }
    renderPrepTr();
  }

  // ---------- playlist do Spotify no lugar do álbum ----------
  // A playlist vira um "álbum": cada faixa leva o artista dela (para a letra, a tradução e o clipe)
  // e toca direto pelo Spotify. Só playlist pública: o player embutido não abre as privadas.
  const isPl = () => !!album && album.kind === 'playlist';
  const plIdOf = (s) => (String(s).match(/playlist[/:]([A-Za-z0-9]{22})/) || [])[1] || null;
  async function openPlaylist(id) {
    const info = $('aa-pl-info');
    info.classList.remove('error');
    info.textContent = 'Abrindo a playlist…';
    let p = null;
    try {
      const r = await fetch('/api/spotify-playlist?id=' + encodeURIComponent(id));
      p = await r.json();
      if (!r.ok) throw new Error(p.error || String(r.status));
      if (!p.tracks || !p.tracks.length) throw new Error('vazia');
    } catch (e) {
      const m = String(e.message);
      info.textContent = m === 'nao-achou' ? 'Não achei essa playlist. Ela precisa ser pública (no Spotify: ··· → Tornar pública).'
        : m === 'vazia' ? 'Essa playlist não tem faixas que dê para tocar.' : 'Não deu para abrir a playlist agora. Tente de novo.';
      info.classList.add('error');
      return false;
    }
    info.textContent = '';
    album = {
      kind: 'playlist', id: 'pl:' + id, spId: id, title: p.name, artist: !p.owner ? 'Playlist' : p.owner === 'Spotify' ? 'Playlist do Spotify' : 'Playlist de ' + p.owner,
      cover: p.cover, coverSmall: p.cover, year: '', label: '', genres: [], type: 'Playlist', link: 'https://open.spotify.com/playlist/' + id, upc: '', cheia: !!p.cheia,
      // artist: o principal (busca da letra e do clipe); artists: todos, para mostrar na tela
      tracks: p.tracks.map((t) => ({ id: t.uri, uri: t.uri, title: t.title, dur: Math.round(t.duration / 1000), preview: t.preview || null, disk: 1, artist: String(t.artist).split(', ')[0], artists: t.artist }))
    };
    applyTheme(album.coverSmall);
    resetLyrics();
    renderPrep();
    view('prep');
    if (trOn()) { prepAll(); prepTrack(0).then(renderPrepTr); }
    renderPrepTr();
    return true;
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
        el('p', { class: 'note', text: album.tracks.length + ' faixas · ' + Math.round(tot / 60) + ' min' + (discos > 1 ? ' · ' + discos + ' discos' : '') + (album.label ? ' · ' + album.label : '') + (album.genres.length ? ' · ' + album.genres.join(', ') : '') + (album.cheia ? ' · só as 100 primeiras faixas (limite do Spotify)' : '') })
      ])
    );
    // playlist: já sabemos o link do Spotify, não precisa colar nem procurar
    $('aa-sp-box').classList.toggle('pl', isPl());
    if (isPl()) {
      spotifyId = album.spId;
      $('aa-sp-link').value = album.link;
      $('aa-sp-info').classList.remove('error');
      $('aa-sp-info').textContent = '✓ Vai tocar pela sua playlist no Spotify.';
      $('aa-start-err').textContent = '';
      return;
    }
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
    try { r = await (await fetch('/api/spotify-find?' + new URLSearchParams({ upc: a.upc, title: a.title, artist: a.artist, n: a.tracks.length }))).json(); } catch { /* sem resposta */ }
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

  // ---------- avaliação em andamento salva no navegador ----------
  // Se a página recarregar no meio da live (o OBS reiniciou a fonte, o navegador travou, F5 sem
  // querer), os votos não se perdem: na volta aparece "Continuar de onde parou".
  const SESS_KEY = 'conteudinho:aa-sessao';
  let sessDirty = false, restoring = null;
  function saveSess() {
    if (!album || $('play').hidden) return;
    const base = { v: 1, at: Date.now(), albumId: album.id, title: album.title, artist: album.artist, cover: album.coverSmall || album.cover, n: album.tracks.length, spotifyId, cur, mine, begun, closed };
    const pack = (names) => votes.map((m) => Array.from(m, ([u, x]) => (names ? [u, x.v, x.name] : [u, x.v])));
    try { localStorage.setItem(SESS_KEY, JSON.stringify({ ...base, votes: pack(true) })); } catch {
      try { localStorage.setItem(SESS_KEY, JSON.stringify({ ...base, votes: pack(false) })); } catch { /* sem espaço no navegador */ }
    }
    sessDirty = false;
  }
  function loadSess() {
    const s = load(SESS_KEY, null);
    return s && s.v === 1 && s.albumId && Array.isArray(s.votes) && Date.now() - s.at < 24 * 3600_000 ? s : null;
  }
  function clearSess() { try { localStorage.removeItem(SESS_KEY); } catch { /* sem armazenamento */ } }
  function renderResume() {
    const s = loadSess(), box = $('aa-resume');
    if (!s) { box.hidden = true; box.replaceChildren(); return; }
    const nv = s.votes.reduce((a, l) => a + l.length, 0);
    box.replaceChildren(
      el('img', { src: s.cover || '', alt: '' }),
      el('div', { class: 'aa-resume-t' }, [
        el('strong', { text: 'Avaliação em andamento: ' + s.title }),
        el('span', { text: s.artist + ' · faixa ' + (Math.max(0, s.cur) + 1) + ' de ' + s.n + ' · ' + nv + (nv === 1 ? ' voto' : ' votos') + ' do chat guardados' })
      ]),
      btn('Continuar de onde parou', 'btn btn-live btn-sm', resume),
      btn('Descartar', 'btn btn-ghost btn-sm', () => { if (confirm('Descartar os votos dessa avaliação? Não dá para desfazer.')) { clearSess(); renderResume(); } })
    );
    box.hidden = false;
  }
  async function resume() {
    const s = loadSess();
    if (!s) return renderResume();
    if (String(s.albumId).startsWith('pl:')) await openPlaylist(String(s.albumId).slice(3));
    else await openAlbum(s.albumId);
    if (!album || album.id !== s.albumId) return;
    restoring = s;
    if (s.spotifyId) { spotifyId = s.spotifyId; $('aa-sp-link').value = 'https://open.spotify.com/album/' + s.spotifyId; }
    begin();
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
    resetLyrics();
    if (!trReady(0) && !(await waitTr())) return;
    CAPA = album.tracks.length;
    setZoom(false, true);
    votes = [...album.tracks, 0].map(() => new Map());
    mine = [...album.tracks, 0].map(() => null);
    begun = album.tracks.map(() => false);
    closed = album.tracks.map(() => false);
    switches = [];
    // continuando uma avaliação salva: volta os votos, as notas do streamer e a faixa onde parou
    let startAt = 0;
    const s = restoring;
    restoring = null;
    if (s && s.albumId === album.id && s.n === album.tracks.length) {
      votes = votes.map((m, i) => new Map((s.votes[i] || []).map(([u, v, name]) => [u, { name: name || '', v }])));
      mine = mine.map((x, i) => (s.mine && s.mine[i] != null ? s.mine[i] : null));
      begun = begun.map((x, i) => !!(s.begun && s.begun[i]));
      closed = closed.map((x, i) => !!(s.closed && s.closed[i]));
      startAt = Math.min(Math.max(0, s.cur | 0), album.tracks.length - 1);
    }
    cur = -1; sel = -1; lastCtl = '';
    $('aa-cover').src = album.cover;
    $('aa-cover').alt = 'Capa de ' + album.title;
    $('aa-mini').src = album.coverSmall || album.cover;
    $('aa-bg').style.backgroundImage = 'url("' + album.cover + '")';
    $('aa-disc-l').style.backgroundImage = $('aa-halo').style.backgroundImage = 'url("' + album.cover + '")';
    $('aa-artist').textContent = album.artist;
    feed.length = 0; renderFeed();
    lyrKey = '';
    view('play');
    setupPlayer();
    goTo(startAt, false, true); // começa pausado: o streamer escolhe quando dar o play
    saveSess();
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
    loadClip(i); loadClip(i + 1);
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
    // "9 [emote:123:KEKW]" também é voto: os emotes da Kick saem antes de ler a nota
    const m = String(text || '').replace(/\[emote:\d+:[^\]]*\]/g, ' ').trim().toLowerCase().match(/^(?:nota\s*:?\s*)?(\d{1,2}(?:[.,]\d{1,2})?)(?:\s*\/\s*10)?$/);
    if (!m) return null;
    const v = Number(m[1].replace(',', '.'));
    return v >= 0 && v <= 10 ? Math.round(v * 10) / 10 : null;
  }
  function onChat(msg) {
    if ($('play').hidden || !msg.user) return;
    const v = parseNota(msg.text);
    const idx = v == null ? -1 : trackAt(Date.now() - Kit.delayMs());
    if (idx >= 0) { votes[idx].set(msg.user, { name: msg.name, v }); voteVer[idx] = (voteVer[idx] || 0) + 1; sessDirty = true; }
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
  // média do chat de cada item, guardada até chegar voto novo naquele item: com chat lotado, a tela
  // é redesenhada a cada quadro e refazer a conta de todas as faixas toda vez engasgava
  const voteVer = [], avgCache = [];
  function chatAvg(i) {
    const m = votes[i];
    if (!m) return null;
    const key = (voteVer[i] || 0) + ':' + m.size, c = avgCache[i];
    if (c && c.m === m && c.key === key) return c.val;
    let s = 0;
    for (const x of m.values()) s += x.v;
    const val = m.size ? s / m.size : null;
    avgCache[i] = { m, key, val };
    return val;
  }
  // nota conjunta: média do chat com a do streamer (se só uma existe, vale ela)
  const joint = (i) => avg([chatAvg(i), mine[i]].filter((x) => x != null));

  const btn = (text, cls, fn, id) => { const b = el('button', { type: 'button', class: cls, text }); if (id) b.id = id; b.addEventListener('click', fn); return b; };
  // medidor do rodapé do palco: rótulo, nota grande, barra de 0 a 10 e um detalhe
  // montado uma vez e depois só atualizado: assim a barra desliza (scaleX) até a nota nova
  function meter(box, label, v, sub) {
    if (!box.firstChild) box.replaceChildren(el('p', { class: 'aa-lab' }), el('div', { class: 'aa-meter-row' }, [el('b'), el('i', {}, [el('u')])]), el('small'));
    const [lab, row, small] = box.children, u = row.lastChild.firstChild, w = 'scaleX(' + (v == null ? 0 : v / 10) + ')';
    setTxt(lab, label);
    setTxt(row.firstChild, fmt(v), tone(v));
    if (u.style.transform !== w) u.style.transform = w;
    setTxt(small, sub || '');
  }
  let lastCtl = '';
  function renderCurrent() {
    sessDirty = true; // qualquer mudança no palco passa por aqui: a sessão salva vai junto
    const capa = sel === CAPA, t = album.tracks[sel], n = votes[sel].size, c = chatAvg(sel), open = votingOpen();
    const over = !capa && ended && sel === cur && open; // a música acabou e a votação continua
    // palco: o que está em votação
    $('aa-pos').textContent = album.title + (album.year ? ' (' + album.year + ')' : '') + ' · ' + (capa ? 'a capa' : 'faixa ' + (sel + 1) + ' de ' + album.tracks.length);
    $('aa-track').textContent = capa ? album.title : t.title;
    $('aa-vote-q').textContent = capa ? 'Nota do chat · capa' : 'Nota do chat';
    const st = $('aa-vote-st');
    st.className = 'aa-vote-st ' + (over ? 'over' : open ? 'open' : 'shut');
    st.textContent = over ? 'A música acabou · últimos votos!' : open ? 'Votação aberta' : !capa && closed[sel] ? 'Votação encerrada' : 'Abre quando a música começar';
    $('aa-vote-how').hidden = !open;
    $('aa-chat').textContent = fmt(c);
    $('aa-chat').className = tone(c);
    $('aa-count').textContent = n + (n === 1 ? ' voto' : ' votos');
    $('aa-ring').className = 'aa-ring ' + tone(c);
    $('aa-ring').style.setProperty('--p', c == null ? 0 : c * 10);
    $('aa-num').textContent = capa ? '◎' : String(sel + 1).padStart(2, '0');
    if (isPl()) { const who = capa ? album.artist : t.artists || t.artist; if ($('aa-artist').textContent !== who) $('aa-artist').textContent = who; } // playlist: o artista muda a cada faixa
    const tracks = album.tracks.map((_, i) => i);
    const rated = tracks.filter((i) => votes[i].size || mine[i] != null).length;
    const albChat = avg(tracks.map(chatAvg).filter((x) => x != null)), albMe = avg(tracks.map((i) => mine[i]).filter((x) => x != null));
    $('aa-ctx').textContent = rated ? 'Já avaliaram ' + rated + ' de ' + album.tracks.length + ' faixas' : 'Começando a avaliação';
    $('aa-ctx2').textContent = albChat != null || albMe != null ? 'Média do álbum até agora · chat ' + fmt(albChat) + ' · ' + (channel() || 'streamer') + ' ' + fmt(albMe) : album.tracks.length + ' faixas pela frente';
    const me = mine[sel], both = [c, me].filter((x) => x != null);
    meter($('aa-m-me'), channel() || 'Streamer', me, me == null ? 'ainda sem nota' : 'nota do streamer');
    meter($('aa-m-fin'), 'Final', avg(both), both.length === 2 ? 'média com o chat' : 'falta uma das notas');
    // controles: só refaz os botões quando muda o estado (refazer a cada mensagem do chat atrapalha o clique)
    const ctlKey = [capa, over, open, closed[sel], autoNext(), cur, sel].join('|');
    if (ctlKey !== lastCtl) {
    lastCtl = ctlKey;
    const ctl = [];
    if (capa) ctl.push(el('span', { class: 'aa-ctl-st', text: 'Votação da capa aberta.' }), btn('✓ Encerrar votação da capa', 'btn btn-live btn-sm', () => select(cur), 'aa-capa-back'));
    else if (over) ctl.push(el('span', { class: 'aa-ctl-st on', text: '🎵 A música acabou. A votação segue aberta.' }), btn(closeLabel(), 'btn btn-live btn-sm aa-close', closeVoting));
    else if (open) ctl.push(el('span', { class: 'aa-ctl-st on', text: '● Aberta' }), btn('Encerrar votação', 'btn btn-ghost btn-sm', closeVoting));
    else if (closed[sel]) ctl.push(el('span', { class: 'aa-ctl-st', text: '✓ Encerrada' }), btn('Reabrir', 'btn btn-ghost btn-sm', () => { closed[sel] = false; setVoting(sel); }));
    else ctl.push(el('span', { class: 'aa-ctl-st', text: '⏳ Abre quando a música começar' }), btn('Liberar agora', 'btn btn-ghost btn-sm', () => { begun[sel] = true; setVoting(sel); }));
    $('aa-ctl').replaceChildren(...ctl);
    }
    $('aa-capa-btn').hidden = capa;
    const capaTxt = votes[CAPA].size || mine[CAPA] != null ? 'Reabrir votação da capa' : 'Votar na capa';
    if ($('aa-capa-btn').textContent !== capaTxt) $('aa-capa-btn').textContent = capaTxt;
    const mi = $('aa-mine');
    if (document.activeElement !== mi) mi.value = me == null ? '' : fmt(me);
    mi.className = 'aa-mine-in ' + tone(me);
    $('aa-range').value = me == null ? 5 : me;
    $('aa-range').classList.toggle('unset', me == null);
    $('aa-prev').disabled = cur === 0;
    $('aa-next').textContent = cur === album.tracks.length - 1 ? 'Ver o resultado 🏁' : 'Próxima →';
  }
  // lista de faixas do palco, em duas colunas (a capa no fim)
  // As linhas são montadas uma vez por álbum e depois só atualizadas: refazer tudo a cada
  // mensagem do chat trocava o elemento embaixo do mouse no meio do clique (o "flick").
  let listAlbum = null, listRows = [], listSegs = [], listSel = null;
  const setTxt = (node, text, cls) => { if (node.textContent !== text) node.textContent = text; if (cls != null && node.className !== cls) node.className = cls; };
  function renderList() {
    const box = $('aa-list'), n = album.tracks.length;
    if (listAlbum !== album) {
      listAlbum = album; listSel = null;
      const row = (num, title, cls, fn) => {
        const li = el('li', { class: cls }, [
          el('span', { class: 'aa-tl-n', text: num }),
          el('span', { class: 'aa-tl-t', text: title }),
          el('span', { class: 'aa-tl-s ch', title: 'Nota do chat' }),
          el('span', { class: 'aa-tl-s ch me', title: 'Nota do streamer' }),
          el('span', { class: 'aa-tl-s', title: 'Nota conjunta (chat + streamer)' })
        ]);
        li.addEventListener('click', fn);
        return li;
      };
      listRows = album.tracks.map((t, i) => row(String(i + 1).padStart(2, '0'), t.title, '', () => { if (i === cur) return select(i); sel = i; goTo(i, false, true); })); // clicar numa faixa sai da capa (e carrega parada: o streamer dá o play)
      listRows.push(row('◎', isPl() ? 'Capa da playlist' : 'Capa do álbum', 'capa', () => select(CAPA)));
      const head = el('li', { class: 'hd', 'aria-hidden': 'true' }, [el('span'), el('span'), el('span', { class: 'aa-tl-s ch', text: 'chat' }), el('span', { class: 'aa-tl-s ch me', id: 'aa-tl-me' }), el('span', { class: 'aa-tl-s', text: 'conj.' })]);
      box.classList.toggle('many', n > 20);
      box.classList.toggle('lots', n > 30);
      box.replaceChildren(head, ...listRows);
      listSegs = album.tracks.map(() => el('li'));
      $('aa-segs').replaceChildren(...listSegs);
      $('aa-set-n').textContent = n + (n === 1 ? ' faixa' : ' faixas');
    }
    // cabeçalho da coluna do streamer: o nome do canal (pode conectar o chat depois de começar)
    const who = channel() || 'streamer', hm = $('aa-tl-me');
    if (hm && hm.textContent !== who) { hm.textContent = who; hm.title = 'Nota de ' + who; }
    listRows.forEach((li, i) => {
      const c = chatAvg(i), j = joint(i), cls = (i === CAPA ? 'capa' : '') + (i === sel ? ' now' : '') + (i === cur ? ' playing' : '');
      if (li.className !== cls.trim()) li.className = cls.trim();
      setTxt(li.children[2], c == null ? '–' : fmt(c), 'aa-tl-s ch ' + tone(c));
      setTxt(li.children[3], mine[i] == null ? '–' : fmt(mine[i]), 'aa-tl-s ch me ' + tone(mine[i]));
      setTxt(li.children[4], j == null ? '–' : fmt(j), 'aa-tl-s ' + tone(j));
    });
    // topo do palco: um segmento por faixa, na cor da nota conjunta
    listSegs.forEach((s, i) => { const cls = tone(joint(i)) + (i === sel ? ' now' : '') + (i === cur ? ' playing' : ''); if (s.className !== cls) s.className = cls; });
    if (listSel !== sel) { // só rola a lista quando muda o que está em votação
      listSel = sel;
      const now = listRows[sel];
      if (now) box.scrollTop = Math.max(0, now.offsetTop - (box.clientHeight - now.offsetHeight) / 2);
    }
  }

  // ---------- letra sincronizada (LRCLIB: grátis, sem chave, com o tempo de cada verso) ----------
  const lyr = new Map();
  const lyrWait = new Map(); // faixa -> promessa da letra
  let lyrKey = '', lyrAlbum = null;
  const AHEAD = 2; // traduz com folga: a faixa da vez e as 2 seguintes
  // a letra (e a tradução) é guardada por álbum: trocar de álbum começa do zero
  function resetLyrics() { if (lyrAlbum !== album) { lyr.clear(); lyrWait.clear(); lyrAlbum = album; lyrKey = ''; } }
  // letra e tradução de uma faixa; resolve quando as duas chegaram (ou quando não tem)
  function prepTrack(i) {
    if (!album || i < 0 || i >= album.tracks.length) return Promise.resolve();
    if (!lyrWait.has(i)) lyrWait.set(i, fetchLyrics(i));
    return lyrWait.get(i).then(() => (trOn() ? loadTr(i) : null));
  }
  // abriu o álbum: baixa a letra e a tradução de todas as faixas, 2 por vez, na ordem do álbum
  function prepAll() {
    const a = album;
    let next = 0;
    const worker = async () => {
      while (album === a && lyrAlbum === a && next < a.tracks.length) {
        const k = next++;
        await prepTrack(k);
        if (k === cur) { lyrKey = ''; renderLyrics(); }
      }
    };
    for (let w = 0; w < 2; w++) worker(); // 2 por vez: o LRCLIB recusa quando chegam muitas buscas juntas
  }
  function loadLyrics(i) {
    renderLyrics();
    for (let k = i; k <= i + AHEAD; k++) prepTrack(k).then(() => { if (k === cur) { lyrKey = ''; renderLyrics(); } });
  }
  async function fetchLyrics(i) {
    const a = album;
    lyr.set(i, null);
    const t = album.tracks[i], artist = t.artist || album.artist;
    // o LRCLIB recusa quando chegam muitas buscas juntas (429): espera e tenta de novo, em vez de achar que não tem letra
    let falhou = false;
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const get = async (path) => {
      for (let k = 0; k < 5; k++) {
        try {
          const r = await fetch('https://lrclib.net/api/' + path);
          if (r.ok) return await r.json();
          if (r.status !== 429 && r.status < 500) return null; // 404: não tem mesmo
          const ra = Number(r.headers.get('retry-after'));
          await wait(ra > 0 ? Math.min(ra, 30) * 1000 : 1500 * 2 ** k);
        } catch { await wait(1500 * 2 ** k); }
        if (album !== a) return null;
      }
      falhou = true;
      return null;
    };
    // playlist: o nome dela não é o álbum da faixa (com ele o LRCLIB não acha nada), então vai sem álbum
    const q = { artist_name: artist, track_name: t.title, duration: String(Math.round(t.dur)) };
    if (a.kind !== 'playlist') q.album_name = a.title;
    let r = await get('get?' + new URLSearchParams(q));
    if (!r || (!r.syncedLyrics && !r.instrumental)) {
      // pela busca: nome sem "(feat. …)", "- Remastered" etc., com duração parecida; pelo artista da faixa
      // (numa playlist o "artista do álbum" é "Playlist de fulano")
      const clean = t.title.replace(/\s*[([][^)\]]*[)\]]/g, '').replace(/\s+-\s+.*$/, '').trim() || t.title;
      const list = await get('search?' + new URLSearchParams({ track_name: clean, artist_name: artist }));
      if (Array.isArray(list)) r = list.filter((x) => (x.syncedLyrics || x.instrumental) && Math.abs((x.duration || 0) - t.dur) <= 6).sort((x, y) => Math.abs(x.duration - t.dur) - Math.abs(y.duration - t.dur))[0] || r;
    }
    if (album !== a) return; // trocou de álbum no meio
    const lines = [];
    String((r && r.syncedLyrics) || '').split(/\r?\n/).forEach((row) => {
      row = row.replace(/^\[(\d+):(\d+):(\d+)\]/, '[$1:$2.$3]'); // algumas letras do LRCLIB vêm com [mm:ss:cc]
      const m = row.match(/^\[(\d+):(\d+(?:\.\d+)?)\](.*)$/);
      if (m) lines.push({ t: (Number(m[1]) * 60 + Number(m[2])) * 1000, text: m[3].trim() });
    });
    lyr.set(i, { lines, instrumental: !!(r && r.instrumental), id: r && r.syncedLyrics ? r.id : null, tr: undefined });
    trStatus();
    // não conseguiu perguntar ao LRCLIB (não é que não tem letra): tenta de novo daqui a pouco
    if (falhou && !lines.length && !(r && r.instrumental)) {
      lyrWait.delete(i);
      setTimeout(() => { if (album === a && !lyrWait.has(i)) prepTrack(i).then(() => { if (i === cur) { lyrKey = ''; renderLyrics(); } }); }, 30000);
    }
  }
  // tradução da letra (feita no servidor, pelo Claude; cada letra é traduzida uma vez só)
  // L.tr: undefined = ainda não pediu, null = pedindo, false = não tem (já é em português, sem chave…), [] = os versos traduzidos
  const trOn = () => setting('aa-traduzir', true);
  let trServer = true;
  function loadTr(i) {
    const L = lyr.get(i);
    if (L && L.tr === null) return L.trP; // já está traduzindo
    if (!trServer || !L || !L.id || !L.lines.length || L.tr !== undefined) return Promise.resolve();
    L.tr = null;
    L.trErr = false;
    trStatus();
    L.trP = trFetch(i, L);
    return L.trP;
  }
  async function trFetch(i, L) {
    try {
      // nome, ano e gênero do álbum ajudam a entender gíria e duplo sentido
      const q = new URLSearchParams({ id: L.id, album: isPl() ? '' : album.title || '', ano: album.year || '', genero: (album.genres || []).join(', '), v: 'g3' }); // playlist: o nome dela não diz nada sobre a música // v: o glossário mudou, não usa tradução velha guardada no navegador
      const r = await fetch('/api/traduzir-letra?' + q);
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
  // a tradução da faixa i já está pronta (ou não vai ter: sem letra, já em português, desligada, deu erro 3 vezes)
  function trReady(i) {
    if (!trOn() || !trServer) return true;
    const L = lyr.get(i);
    if (!L) return false; // a letra ainda não chegou
    if (!L.id || !L.lines.length) return true;
    if (Array.isArray(L.tr) || L.tr === false) return true;
    return L.tr === undefined && L.trErr && (L.trTries || 0) >= 3;
  }
  // na preparação: como está a legenda da 1ª faixa
  function renderPrepTr() {
    const n = $('aa-tr-prep');
    if (!n || !album) return;
    const L = lyr.get(0);
    let t = '';
    if (trOn() && trServer && lyrAlbum === album) {
      const n = album.tracks.length, ok = album.tracks.filter((_, i) => trReady(i)).length;
      const conta = ok < n ? ' · ' + ok + ' de ' + n + ' faixas prontas' : ' · todas as ' + n + ' faixas prontas';
      t = (!trReady(0) ? '⏳ Preparando a legenda traduzida da 1ª faixa…' : L && Array.isArray(L.tr) ? '✓ Legenda traduzida da 1ª faixa pronta.' : '✓ Legendas sendo preparadas.') + conta;
    }
    if (n.textContent !== t) n.textContent = t;
  }
  // antes de começar: espera a tradução da 1ª faixa (até 90 s, ou até o streamer não querer esperar)
  function waitTr() {
    const a = album, btn = $('aa-start'), skip = $('aa-tr-skip'), t0 = Date.now();
    prepTrack(0);
    return new Promise((resolve) => {
      let iv = null;
      const done = (go) => { clearInterval(iv); btn.disabled = false; btn.textContent = 'Começar a avaliação'; skip.hidden = true; skip.onclick = null; resolve(go); };
      skip.hidden = false;
      skip.onclick = () => done(true);
      btn.disabled = true;
      const tick = () => {
        if (album !== a || $('prep').hidden) return done(false); // saiu da preparação
        const sec = Math.round((Date.now() - t0) / 1000);
        btn.textContent = 'Traduzindo a letra da 1ª faixa… ' + sec + ' s';
        if (trReady(0) || sec >= 90) done(true);
      };
      iv = setInterval(tick, 250);
      tick();
    });
  }
  // ao lado da opção: traduzindo…, já é em português, não deu
  function trStatus() {
    renderPrepTr();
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
    // som do clipe: a letra é marcada no tempo do álbum; se o clipe tem intro ou outra edição, ela sairia fora do tempo
    const offClip = driving && (!P.dur || Math.abs(P.dur - real) > 3000);
    if (!L || preview || offClip || (!L.lines.length && !L.instrumental)) { if (!box.hidden) { box.hidden = true; lyrKey = ''; } return; }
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
  // hold: a faixa foi carregada parada; se o Spotify começar a tocar sozinho (ele segue tocando ao trocar), pausa
  let hold = false;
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
    if (isPl()) return album.tracks.map((t) => ({ uri: t.uri, title: t.title, duration: t.dur * 1000, playable: true })); // a playlist já veio com as faixas do Spotify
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
    const clipBox = el('input', { type: 'checkbox', id: 'aa-clipe' });
    clipBox.checked = clipOn();
    // ligar o clipe já liga o som do clipe junto (dá para desmarcar o som depois); sem clipe, a opção do som fica apagada
    clipBox.addEventListener('change', () => {
      save('conteudinho:aa-clipe', clipBox.checked);
      if (clipBox.checked) { somBox.checked = true; save('conteudinho:aa-clip-som', true); loadClip(cur); loadClip(cur + 1); }
      somBox.disabled = !clipBox.checked;
      renderClipStatus();
      renderPlayer();
    });
    const somBox = el('input', { type: 'checkbox', id: 'aa-clip-som' });
    somBox.checked = somOn();
    somBox.disabled = !clipOn();
    somBox.addEventListener('change', () => { save('conteudinho:aa-clip-som', somBox.checked); renderPlayer(); });
    const vol = el('input', { type: 'range', min: '0', max: '100', step: '5', class: 'aa-clip-vol', id: 'aa-clip-vol', 'aria-label': 'Volume do clipe', title: 'Volume do clipe' });
    vol.value = String(clipVol());
    const paintVol = () => vol.style.setProperty('--fill', vol.value + '%');
    vol.addEventListener('input', () => { save('conteudinho:aa-clip-vol', Number(vol.value)); paintVol(); });
    paintVol();
    const trBox = el('input', { type: 'checkbox', id: 'aa-traduzir' });
    trBox.checked = trOn();
    trBox.addEventListener('change', () => { save('conteudinho:aa-traduzir', trBox.checked); if (trBox.checked) loadLyrics(cur); lyrKey = ''; renderLyrics(); });
    // pular de faixa carrega parada: o streamer dá o play quando quiser
    prev.addEventListener('click', () => goTo(cur - 1, false, true));
    next.addEventListener('click', () => goTo(cur + 1, false, true));
    play.addEventListener('click', togglePlay);
    seek.addEventListener('click', (e) => { const r = seek.getBoundingClientRect(); seekTo(((e.clientX - r.left) / r.width) * P.dur); });
    seek.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); seekTo(posNow() + (e.key === 'ArrowRight' ? 10000 : -10000)); } });
    const pl = el('div', { class: 'aa-pl' }, [
      el('div', { class: 'aa-pl-now' }, [el('small', { id: 'aa-pl-src', text: 'Tocando pelo Spotify' }), el('strong', { id: 'aa-pl-title' })]),
      el('div', { class: 'aa-pl-time' }, [el('span', { id: 'aa-pl-pos', text: '0:00' }), seek, el('span', { id: 'aa-pl-dur', text: '0:00' })]),
      el('div', { class: 'aa-pl-btns' }, [prev, play, next]),
      el('div', { class: 'aa-pl-opts' }, [
        el('label', { class: 'aa-pl-auto' }, [auto, document.createTextNode(' Ao encerrar a votação, tocar a próxima')]),
        el('label', { class: 'aa-pl-auto', id: 'aa-tr-opt', hidden: !trServer }, [trBox, document.createTextNode(' Legenda traduzida'), el('em', { class: 'aa-tr-st', id: 'aa-tr-st' })]),
        el('span', { class: 'aa-pl-auto aa-clip-opt', hidden: !clipLiberado }, [el('label', {}, [clipBox, document.createTextNode(' Clipe do YouTube')]), el('em', { class: 'aa-tr-st aa-clip-st', id: 'aa-clip-st' }), btn('trocar', 'link-btn aa-clip-edit', openClipDlg)]),
        el('span', { class: 'aa-pl-auto aa-clip-opt', hidden: !clipLiberado }, [el('label', {}, [somBox, document.createTextNode(' Som do clipe')]), vol])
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
          ctrl.addListener('ready', () => { P.ready = true; fresh = true; if (shouldPlay && !P.moving && !driving) ctrl.play(); });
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
    $('aa-pl-src').textContent = driving ? (shouldPlay && !P.moving ? 'Carregando o clipe…' : 'Tocando pelo clipe do YouTube') : shouldPlay && !P.moving ? 'Carregando no Spotify…' : 'Tocando pelo Spotify';
    // segurança: o Spotify parou de avisar e o tempo já passou do fim da faixa
    if (P.playing && P.moving && P.dur && !ended && P.pos + (performance.now() - P.at) > P.dur + 2500) trackEnded();
    document.querySelector('.aa-pl-btn.prev').disabled = cur <= 0;
    document.querySelector('.aa-pl-btn.next').disabled = cur >= album.tracks.length - 1;
    $('aa-pl-title').textContent = album.tracks[cur] ? album.tracks[cur].title : '';
    document.querySelector('.aa-pl').classList.toggle('playing', P.playing && P.moving);
    $('aa-screen').classList.toggle('spin', P.playing && P.moving);
    syncClip();
    renderClipStatus();
    renderLyrics();
  }
  // toca a faixa i no player do Spotify (por trás)
  function loadTrack(i, autoplay) {
    ended = false;
    clearTimeout(watchdog);
    callPlay(false);
    driving = ytDrives(i);
    if (driving) {
      // som do clipe: o Spotify fica parado e o clipe toca do começo
      shouldPlay = autoplay !== false; ytWant = performance.now(); ytVid = '';
      if (spCtrl) spCtrl.pause();
      if (!$('aa-player-note').classList.contains('aa-warn')) note('');
      setP({ pos: 0, dur: 0, playing: false, moving: false });
      return;
    }
    setP({ pos: 0, dur: 0, playing: false, moving: false });
    if (spFallback) return;
    const sp = spMap && spMap[i];
    if (!sp) { shouldPlay = false; note('Essa faixa não está nesse álbum do Spotify.'); if (spCtrl) spCtrl.pause(); return; }
    if (!$('aa-player-note').classList.contains('aa-warn')) note('');
    shouldPlay = autoplay !== false;
    hold = !shouldPlay;
    expectDur = sp.duration;
    loadAt = performance.now();
    fresh = !spCtrl;
    setP({ dur: sp.duration });
    if (!spCtrl) return; // o player ainda está abrindo: toca quando ficar pronto
    if (hold) spCtrl.pause();
    spCtrl.loadUri(sp.uri);
    if (shouldPlay) armWatchdog(i);
  }
  // se em 4 s a música não sair do 0:00, manda tocar de novo; se ainda não andar, pede um clique no ▶
  function armWatchdog(i) {
    clearTimeout(watchdog);
    watchdog = setTimeout(() => {
      if (cur !== i || P.moving || !shouldPlay || !spCtrl || driving) return;
      spCtrl.play();
      watchdog = setTimeout(() => { if (cur === i && !P.moving && shouldPlay && !driving) { shouldPlay = false; callPlay(true); renderPlayer(); } }, 4000);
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
    hold = false;
    if (driving) {
      callPlay(false);
      if (!yt || !ytReady) { shouldPlay = !shouldPlay; ytWant = performance.now(); return renderPlayer(); }
      if (ytState === 1 || ytState === 3 || shouldPlay) { shouldPlay = false; yt.pauseVideo(); return renderPlayer(); } // carregando (depois de pular) também conta como tocando
      shouldPlay = true; ytWant = performance.now(); ended = false;
      if (yt.isMuted()) yt.unMute();
      if (ytState === 0) yt.seekTo(0, true);
      yt.playVideo();
      return;
    }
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
    if (driving) { if (yt && ytReady) { if ((P.playing && P.moving) || shouldPlay) { shouldPlay = true; ytWant = performance.now(); } yt.seekTo(ms / 1000, true); } }
    else if (spCtrl) spCtrl.seek(ms / 1000);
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
    if (!d || driving) return; // som do clipe: o Spotify está parado de propósito
    if (hold && !d.isPaused && spCtrl) { spCtrl.pause(); return; } // carregada parada: espera o play do streamer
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
    lastDur = 0; shouldPlay = false; ended = false; driving = false; hold = false;
    clearTimeout(watchdog);
    Object.assign(P, { playing: false, moving: false, pos: 0, dur: 0, ready: false });
    $('aa-player').replaceChildren();
    destroyYt();
  }

  // ---------- clipe do YouTube: mudo, no meio do palco, acompanhando o Spotify ----------
  // O som continua vindo do Spotify. O clipe é achado sozinho (servidor, API do YouTube) e o streamer pode
  // colar outro link ou desligar o clipe da faixa (fica guardado neste navegador).
  // A versão do clipe pode ser diferente da do álbum, então ele acompanha o tempo da música de perto, sem exigir precisão.
  const CLIP_KEY = 'conteudinho:aa-clipes';
  let clipLiberado = false; // o servidor diz se o clipe está ligado (/api/clipe/status); desligado, a opção some
  const CLIP_CHAVE = 'conteudinho:aa-clipe-chave'; // chave do link especial, que libera o clipe só para quem tem
  const clipHdr = () => { try { const k = localStorage.getItem(CLIP_CHAVE); return k ? { 'X-Clipe-Chave': k } : {}; } catch { return {}; } };
  const clipOn = () => clipLiberado && setting('aa-clipe', true);
  const clips = new Map(); // faixa -> { st: 'busca' | 'ok' | 'none' | 'off' | 'erro', id, title, src: 'auto' | 'link', bad }
  let clipAlbum = null;
  let yt = null, ytReady = false, ytVid = '', ytState = -1, ytLoad = null, ytSeek = 0, clipRO = null;
  // O YouTube escolhe a qualidade pelo tamanho do player (não dá mais para forçar). Então o player tem
  // sempre 1920x1080 e é encolhido no CSS para caber: assim ele manda até 1080p, se a internet aguentar.
  const YT_W = 1920, YT_H = 1080;
  // Som do clipe: nas faixas com clipe, o som vem do YouTube e o Spotify fica parado (imagem e som sempre juntos)
  const somOn = () => setting('aa-clip-som', true);
  const clipVol = () => Math.max(0, Math.min(100, Number(setting('aa-clip-vol', 80)) || 0));
  const ytDrives = (i = cur) => { const c = clipAlbum === album && clips.get(i); return !!c && somOn() && clipOn() && c.st === 'ok' && !c.bad; };
  let driving = false, ytWant = 0;
  const clipKey = (i) => { const t = album.tracks[i]; return Kit.norm(t.artist || album.artist) + '|' + Kit.norm(t.title); };
  const ytId = (s) => {
    s = String(s || '').trim();
    const m = s.match(/(?:youtu\.be\/|[?&]v=|\/(?:embed|shorts|live)\/)([A-Za-z0-9_-]{11})/);
    return m ? m[1] : /^[A-Za-z0-9_-]{11}$/.test(s) ? s : '';
  };
  // o clipe da faixa i: o link do streamer, se tiver; se não, a busca automática (a faixa da vez e a próxima)
  function loadClip(i) {
    if (!album || i < 0 || i >= album.tracks.length || !clipOn()) return;
    if (clipAlbum !== album) { clips.clear(); clipAlbum = album; }
    if (clips.has(i)) return;
    const t = album.tracks[i], ov = load(CLIP_KEY, {})[clipKey(i)];
    if (ov) { clips.set(i, ov.off ? { st: 'off' } : { st: 'ok', id: ov.id, title: 'link colado', src: 'link' }); renderClipStatus(); return; }
    const c = { st: 'busca' };
    clips.set(i, c);
    renderClipStatus();
    fetch('/api/clipe?' + new URLSearchParams({ artista: t.artist || album.artist, faixa: t.title, dur: String(Math.round(t.dur || 0)), v: '4' }), { headers: clipHdr() }) // v: a busca mudou, não usa resposta guardada no navegador
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((j) => { if (j.id) Object.assign(c, { st: 'ok', id: j.id, title: j.title || '', src: 'auto' }); else c.st = j.off ? 'manual' : 'none'; })
      .catch(() => { c.st = 'erro'; setTimeout(() => { if (clips.get(i) === c) clips.delete(i); }, 60000); }) // tenta de novo daqui a pouco
      .finally(renderClipStatus);
  }
  const clipCur = () => { const c = clipAlbum === album && clips.get(cur); return clipOn() && sel !== CAPA && c && c.st === 'ok' && !c.bad ? c : null; };
  function ytApi() {
    if (ytLoad) return ytLoad;
    ytLoad = new Promise((resolve) => {
      if (window.YT && window.YT.Player) return resolve(window.YT);
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => { if (prev) prev(); resolve(window.YT); };
      document.head.append(el('script', { src: 'https://www.youtube.com/iframe_api' }));
    });
    return ytLoad;
  }
  function ensureYt() {
    if (yt || !$('aa-clip-v')) return;
    yt = 'abrindo';
    if (!clipRO && window.ResizeObserver) {
      clipRO = new ResizeObserver(([e]) => fitClip(e.target, e.contentRect.width, e.contentRect.height));
      clipRO.observe($('aa-clip'));
    }
    ytApi().then((Y) => {
      if ($('play').hidden) { yt = null; return; }
      yt = new Y.Player('aa-clip-v', {
        width: String(YT_W), height: String(YT_H),
        // player normal (não o nocookie): assim quem tem YouTube Premium logado neste navegador fica sem anúncio
        playerVars: { autoplay: 0, controls: 0, disablekb: 1, fs: 0, iv_load_policy: 3, modestbranding: 1, rel: 0, playsinline: 1, mute: 1, vq: 'hd1080' },
        events: {
          onReady: () => { ytReady = true; yt.mute(); },
          onStateChange: (e) => { ytState = e.data; if (e.data === 1) { try { yt.setPlaybackQuality('highres'); } catch { /* o YouTube pode ignorar */ } } },
          // vídeo que não deixa tocar fora do YouTube (ou foi tirado do ar): volta para a capa
          onError: () => { const c = clips.get(cur); if (c && c.id === ytVid) c.bad = true; ytVid = ''; ytState = -1; renderClipStatus(); }
        }
      });
    });
  }
  // o clipe ocupa o espaço livre do meio: do tamanho máximo que cabe, cortando até ~13% das bordas para encher mais
  // (o corte ainda esconde boa parte do título e do "mais vídeos" que o YouTube põe quando pausa)
  function fitClip(box, w, h) {
    if (!w || !h) return;
    const contain = Math.min(w / YT_W, h / YT_H), cover = Math.max(w / YT_W, h / YT_H);
    const sc = Math.min(cover, contain * 1.15);
    const bw = Math.min(w, YT_W * sc), bh = Math.min(h, YT_H * sc);
    const px = (n) => n.toFixed(1) + 'px';
    box = box.parentElement || box; // no meio do palco: a legenda (ao lado do clipe) também usa as medidas
    box.style.setProperty('--clip-s', sc.toFixed(5));
    box.style.setProperty('--clip-bw', px(bw));
    box.style.setProperty('--clip-bh', px(bh));
    box.style.setProperty('--clip-x', px((bw - YT_W * sc) / 2));
    box.style.setProperty('--clip-y', px((bh - YT_H * sc) / 2));
    box.style.setProperty('--clip-py', px((h - bh) / 2));
  }
  function destroyYt() {
    if (yt && yt !== 'abrindo') { try { yt.destroy(); } catch { /* já saiu */ } }
    yt = null; ytReady = false; ytVid = ''; ytState = -1;
    const box = $('aa-clip-box');
    if (box) box.replaceChildren(el('div', { id: 'aa-clip-v' }));
    const scr = $('aa-screen');
    if (scr) scr.classList.remove('clip'); // direto: aqui é troca de faixa ou fim da avaliação
  }
  // chamado 4x por segundo junto com o player: troca o vídeo, toca/pausa e acerta o tempo.
  // Clipe mudo: ele segue o Spotify. Com "Som do clipe": é o Spotify que fica parado e o site segue o clipe.
  function syncClip() {
    const scr = $('aa-screen');
    if (!scr) return;
    const drive = ytDrives();
    if (drive !== driving) switchDriver(drive);
    const c = drive ? clips.get(cur) : clipCur();
    if (c) ensureYt();
    let show = false;
    if (yt && ytReady) {
      if (drive) {
        if (ytVid !== c.id) {
          ytVid = c.id; ytState = -1;
          if (shouldPlay) yt.loadVideoById({ videoId: c.id, startSeconds: 0 }); else yt.cueVideoById({ videoId: c.id, startSeconds: 0 });
        }
        if (yt.isMuted()) yt.unMute();
        if (yt.getVolume() !== clipVol()) yt.setVolume(clipVol());
        if (shouldPlay && ytState !== 1 && ytState !== 3) {
          yt.playVideo();
          if (performance.now() - ytWant > 6000) { shouldPlay = false; callPlay(true); } // o navegador segurou o som: pede um clique no ▶
        }
        const on = ytState === 1;
        Object.assign(P, { playing: on, moving: on, pos: (yt.getCurrentTime() || 0) * 1000, dur: (yt.getDuration() || 0) * 1000 || P.dur, at: performance.now() });
        if (on) { if (shouldPlay) { shouldPlay = false; callPlay(false); } trackStarted(); }
        if (ytState === 0) trackEnded();
        // pausado continua na tela (dá para parar num quadro); só carregado e sem play (5) fica a capa do álbum
        show = sel !== CAPA && [1, 2, 3].includes(ytState);
      } else {
        if (!yt.isMuted()) yt.mute();
        const playing = P.playing && P.moving, target = posNow() / 1000;
        if (c) {
          if (ytVid !== c.id) {
            ytVid = c.id; ytState = -1; ytSeek = Date.now();
            yt.loadVideoById({ videoId: c.id, startSeconds: Math.max(0, target) });
          } else {
            if (playing && ytState !== 1 && ytState !== 3 && ytState !== 0) yt.playVideo();
            if (!playing && ytState === 1) yt.pauseVideo();
            const vd = yt.getDuration() || 0, now = yt.getCurrentTime() || 0;
            if (ytState === 1 && vd && target < vd - 1 && Math.abs(now - target) > 1.5 && Date.now() - ytSeek > 4000) { yt.seekTo(target, true); ytSeek = Date.now(); }
          }
          show = ytState === 1 || ytState === 2 || ytState === 3; // tocando, pausado ou carregando (acabou antes da música: volta a capa)
        } else if (ytState === 1) yt.pauseVideo();
      }
    }
    if (scr.classList.contains('clip') !== show) morph(() => scr.classList.toggle('clip', show));
  }
  // no meio da faixa o som muda de lugar (o clipe foi achado depois, deu erro, ou o streamer mexeu na opção)
  function switchDriver(drive) {
    driving = drive;
    const was = (P.playing && P.moving) || shouldPlay;
    clearTimeout(watchdog);
    if (drive) {
      // o clipe assume o som: o Spotify pausa e o clipe começa do início
      if (spCtrl) spCtrl.pause();
      ended = false; shouldPlay = was; ytWant = performance.now(); ytVid = '';
      Object.assign(P, { playing: false, moving: false, pos: 0, dur: 0, at: performance.now() });
    } else {
      if (yt && ytReady) { yt.pauseVideo(); yt.mute(); }
      ytVid = '';
      setTimeout(() => { if (!driving && album && cur >= 0) loadTrack(cur, was); }, 0); // volta para o Spotify, do começo da faixa
    }
  }
  // ao lado da opção, no controle do streamer: o que está acontecendo com o clipe da faixa
  function renderClipStatus() {
    const st = $('aa-clip-st');
    if (!st) return;
    const vol = $('aa-clip-vol');
    if (vol) vol.hidden = !somOn() || !clipOn();
    const c = clips.get(cur);
    const t = !clipOn() || !c ? '' : c.st === 'busca' ? 'procurando…' : c.st === 'ok' ? (c.bad ? 'esse vídeo não toca fora do YouTube' : c.src === 'link' ? 'link colado' : c.title)
      : c.st === 'off' ? 'desligado nesta faixa' : c.st === 'erro' ? 'não deu para buscar' : c.st === 'manual' ? 'cole o link em “trocar”' : 'não achei clipe';
    if (st.textContent !== t) { st.textContent = t; st.title = t; }
  }
  function openClipDlg() {
    if (!album || cur < 0) return;
    const d = $('aa-clip-dlg'), c = clips.get(cur), t = album.tracks[cur];
    $('aa-clip-now').textContent = t.title + ': ' + (c && c.st === 'ok' ? (c.src === 'link' ? 'usando um link colado.' : 'achei “' + c.title + '”.') : c && c.st === 'off' ? 'clipe desligado.' : 'sem clipe agora.');
    $('aa-clip-link').value = c && c.src === 'link' ? 'https://youtu.be/' + c.id : '';
    $('aa-clip-err').textContent = '';
    d.returnValue = '';
    d.showModal();
  }
  function clipDlgClosed() {
    const v = $('aa-clip-dlg').returnValue;
    if (!v || !album || cur < 0) return;
    const all = load(CLIP_KEY, {}), k = clipKey(cur);
    if (v === 'link') all[k] = { id: ytId($('aa-clip-link').value) };
    else if (v === 'off') all[k] = { off: true };
    else delete all[k];
    save(CLIP_KEY, all);
    if (v !== 'off' && !clipOn()) { save('conteudinho:aa-clipe', true); const b = $('aa-clipe'); if (b) b.checked = true; }
    clips.delete(cur);
    loadClip(cur);
  }

  // ---------- resultado (também vai para a live: palco com animação de entrada) ----------
  // Troca de layout do palco (entra/sai o clipe, amplia a capa) com View Transition: o navegador
  // fotografa o antes e o depois e anima as caixas na placa de vídeo. Sem suporte, troca direto.
  let morphing = false;
  function morph(fn) {
    const off = morphing || !document.startViewTransition || document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches || !$('aa-screen').getClientRects().length; // palco fora da tela
    if (off) return fn();
    morphing = true;
    try { document.startViewTransition(fn).finished.finally(() => { morphing = false; }); } catch { morphing = false; fn(); }
  }
  // capa grande no meio do palco, no lugar onde fica o clipe (para analisar a capa antes de votar)
  function setZoom(on, direto) {
    const scr = $('aa-screen');
    if (scr.classList.contains('zoom') !== on) (direto ? (f) => f() : morph)(() => scr.classList.toggle('zoom', on));
    const b = $('aa-zoom'), t = on ? 'Diminuir a capa' : 'Ampliar a capa';
    b.title = t; b.setAttribute('aria-label', t);
  }
  function finish() {
    setZoom(false, true);
    clearSess(); // terminou: o resultado vai para o ranking, não tem mais o que continuar
    stopPlayer();
    const rows = album.tracks.map((t, i) => ({ t, i, chat: chatAvg(i), n: votes[i].size, mine: mine[i], j: joint(i), spread: spread(i) }));
    const rated = rows.filter((r) => r.chat != null);
    const chat = avg(rated.map((r) => r.chat)), me = avg(rows.filter((r) => r.mine != null).map((r) => r.mine));
    const final = avg([chat, me].filter((x) => x != null));
    // melhor e pior faixa pela nota conjunta (chat + streamer), não só pelo chat
    const byJoint = rows.filter((r) => r.j != null).sort((a, b) => b.j - a.j);
    const both = rows.filter((r) => r.chat != null && r.mine != null).sort((a, b) => Math.abs(b.chat - b.mine) - Math.abs(a.chat - a.mine));
    const divisive = rated.filter((r) => r.n >= 3).sort((a, b) => b.spread - a.spread)[0];
    const capaChat = chatAvg(CAPA), capaMine = mine[CAPA], who = channel() || 'Streamer';
    $('f-bg').style.backgroundImage = 'url("' + album.cover + '")';
    $('f-cover').src = album.cover;
    $('f-disc-l').style.backgroundImage = $('f-halo').style.backgroundImage = 'url("' + album.cover + '")';
    $('f-cover').alt = 'Capa de ' + album.title;
    $('f-kicker').textContent = [album.year, album.tracks.length + (album.tracks.length === 1 ? ' faixa' : ' faixas')].filter(Boolean).join(' · ');
    $('f-artist').textContent = album.artist;
    $('f-title').textContent = album.title;
    const total = votesTotal();
    $('f-scores').replaceChildren(
      resScore('Chat', chat, total ? total + (total === 1 ? ' nota' : ' notas') + ' em ' + rated.length + (rated.length === 1 ? ' faixa' : ' faixas') : 'o chat não deu nota'),
      resScore(who, me, me == null ? 'sem nota' : 'nota do streamer'),
      // a nota conjunta: média do chat com a do streamer (também no adesivo da capa)
      resScore('Conjunta', final, chat != null && me != null ? 'média do chat e do streamer' : 'falta uma das notas', false, 'conj')
    );
    $('f-sticker').replaceChildren(resScore('Nota conjunta', final, '', true));
    const high = [];
    const vs = (i) => [...votes[i].values()].map((x) => x.v);
    const jSub = (r) => 'conjunta ' + fmt(r.j) + ' · chat ' + fmt(r.chat) + ' · ' + who + ' ' + fmt(r.mine);
    if (byJoint.length) high.push(card('🏆', 'Melhor faixa', byJoint[0].t.title, jSub(byJoint[0]), tone(byJoint[0].j)));
    if (byJoint.length > 1) { const w = byJoint[byJoint.length - 1]; high.push(card('👎', 'Pior faixa', w.t.title, jSub(w), tone(w.j))); }
    if (both.length && Math.abs(both[0].chat - both[0].mine) >= 1.5) high.push(card('⚔️', 'Mais discordaram', both[0].t.title, 'chat ' + fmt(both[0].chat) + ' × ' + who + ' ' + fmt(both[0].mine)));
    if (divisive && divisive.spread >= 2) high.push(card('🤔', 'A mais polêmica', divisive.t.title, 'notas de ' + fmt(Math.min(...vs(divisive.i))) + ' a ' + fmt(Math.max(...vs(divisive.i)))));
    if (capaChat != null || capaMine != null) {
      // a capa: a conjunta em destaque, chat e streamer menores do lado
      const cj = joint(CAPA), nc = votes[CAPA].size;
      high.push(el('div', { class: 'aa-res-card capa' }, [
        el('p', { class: 'aa-res-card-l' }, [el('span', { 'aria-hidden': 'true', text: '🖼 ' }), document.createTextNode('A capa')]),
        el('div', { class: 'aa-res-capa' }, [
          el('div', { class: 'aa-res-capa-j' }, [el('b', { class: tone(cj), text: fmt(cj) }), el('small', { text: 'conjunta' })]),
          el('div', { class: 'aa-res-capa-o' }, [
            el('small', {}, [document.createTextNode('chat '), el('b', { class: tone(capaChat), text: fmt(capaChat) }), document.createTextNode(nc ? ' (' + nc + (nc === 1 ? ' voto)' : ' votos)') : '')]),
            el('small', {}, [document.createTextNode(who + ' '), el('b', { class: tone(capaMine), text: fmt(capaMine) })])
          ])
        ])
      ]));
    }
    high.forEach((c, k) => c.style.setProperty('--d', (0.55 + k * 0.12) + 's'));
    $('f-high').replaceChildren(...high);
    const order = byJoint.concat(rows.filter((r) => r.j == null));
    $('f-list').classList.toggle('many', order.length > 24);
    $('f-list').replaceChildren(...order.map((r, k) => el('li', { class: k === 0 && r.j != null ? 'top' : '' }, [
      el('span', { class: 'aa-res-n', text: r.j == null ? '–' : ordinal(k + 1) }),
      el('span', { class: 'aa-res-t', text: r.t.title }),
      el('span', { class: 'aa-res-s me ' + tone(r.chat), title: 'Nota do chat', text: fmt(r.chat) }),
      el('span', { class: 'aa-res-s me ' + tone(r.mine), title: 'Nota do streamer', text: fmt(r.mine) }),
      el('span', { class: 'aa-res-s ' + tone(r.j), title: 'Nota conjunta', text: fmt(r.j) })
    ])));
    // entra no ranking do canal (o mesmo álbum avaliado de novo substitui o anterior); playlist não entra no ranking de álbuns
    if (!isPl()) {
      const rank = loadRank().filter((h) => h.id !== album.id);
      rank.unshift({ id: album.id, title: album.title, artist: album.artist, cover: album.coverSmall, year: album.year, chat, me, capaChat, capaMine, at: Date.now(), best: byJoint[0] ? byJoint[0].t.title : null });
      save(rankKey(), rank.slice(0, 300));
    }
    renderFinalRank();
    Kit.sfx('revela');
    view('final');
    revealResult();
  }
  // nota grande do resultado: sobe do zero até a nota, e a barra enche junto
  function resScore(label, v, sub, fin, cls) {
    return el('div', { class: 'aa-res-score' + (fin ? ' fin' : '') + (cls ? ' ' + cls : '') }, [
      el('p', { class: 'aa-lab', text: label }),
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
      u.style.transform = 'scaleX(0)';
      setTimeout(() => { u.style.transform = 'scaleX(' + Number(u.dataset.w) / 100 + ')'; }, calm ? 0 : delay);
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
    if (!me) pos.replaceChildren(el('b', { class: 'aa-place-n', text: '♪' }), el('div', {}, [el('strong', { text: 'Playlist' }), el('span', { text: 'playlist não entra no ranking de álbuns' + (n ? ' · os ' + Math.min(n, 8) + ' primeiros do ranking:' : '') })]));
    else if (n < 2) pos.replaceChildren(el('b', { class: 'aa-place-n top' }, [document.createTextNode('1'), el('sup', { text: 'º' })]), el('div', {}, [el('strong', { text: 'Primeiro álbum do ranking!' }), el('span', { text: 'os próximos que vocês avaliarem entram aqui' })]));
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
    // link especial do clipe (?clipe=chave): guarda a chave e tira do endereço, para não aparecer na live
    try {
      const u = new URL(location.href), ch = u.searchParams.get('clipe');
      if (ch) {
        localStorage.setItem(CLIP_CHAVE, ch);
        u.searchParams.delete('clipe');
        history.replaceState(history.state, '', u.pathname + u.search + u.hash);
      }
    } catch { /* sem armazenamento: fica sem clipe */ }
    fetch('/api/clipe/status', { headers: clipHdr() }).then((r) => r.json()).then((j) => {
      clipLiberado = !!(j && j.on);
      if (!clipLiberado) try { localStorage.removeItem(CLIP_CHAVE); } catch { /* nada */ } // chave trocada no servidor: a velha não vale mais
      document.querySelectorAll('.aa-clip-opt').forEach((x) => { x.hidden = !clipLiberado; });
      const b = $('aa-clipe'), s = $('aa-clip-som');
      if (b) b.checked = clipOn();
      if (s) s.disabled = !clipOn();
      if (clipLiberado && album && !$('play').hidden) { loadClip(cur); loadClip(cur + 1); renderClipStatus(); }
    }).catch(() => { /* sem resposta: o clipe fica desligado */ });
    $('aa-search').addEventListener('submit', (e) => { e.preventDefault(); clearTimeout(searchTimer); search($('aa-q').value); });
    $('aa-pl-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const id = plIdOf($('aa-pl-link').value), info = $('aa-pl-info');
      if (!id) { info.textContent = 'Esse não parece um link de playlist do Spotify (no Spotify: ··· → Compartilhar → Copiar link da playlist).'; info.classList.add('error'); return; }
      openPlaylist(id);
    });
    $('aa-q').addEventListener('input', () => { clearTimeout(searchTimer); searchTimer = setTimeout(() => search($('aa-q').value), 450); });
    $('aa-back').addEventListener('click', () => { clearTheme(); renderHist(); renderResume(); view('setup'); });
    $('aa-sp-link').addEventListener('input', checkSpotify);
    $('aa-start').addEventListener('click', start);
    $('aa-cookies-how').addEventListener('click', () => askCookies(false));
    $('aa-clip-dlg').querySelector('form').addEventListener('submit', (e) => {
      if (e.submitter && e.submitter.value === 'link' && !ytId($('aa-clip-link').value)) { e.preventDefault(); $('aa-clip-err').textContent = 'Não reconheci esse link. Cole o link do vídeo no YouTube.'; }
    });
    $('aa-clip-dlg').addEventListener('close', clipDlgClosed);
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
    $('aa-prev').addEventListener('click', () => goTo(cur - 1, false, true));
    $('aa-next').addEventListener('click', () => (cur === album.tracks.length - 1 ? finish() : goTo(cur + 1, false, true)));
    $('aa-end').addEventListener('click', finish);
    $('aa-home').addEventListener('click', () => {
      if (!confirm('Voltar à tela inicial? Os votos ficam salvos: dá para continuar de onde parou.')) return;
      saveSess(); // antes de sair do palco (depois dele a sessão não salva mais)
      setZoom(false, true);
      stopPlayer();
      clearTheme(); renderHist(); renderResume(); view('setup');
    });
    // capa ampliada: o botão no canto da capa (aparece com o mouse em cima); clicar na capa ou Esc volta
    $('aa-zoom').addEventListener('click', (e) => { e.stopPropagation(); setZoom(!$('aa-screen').classList.contains('zoom')); });
    $('aa-cover').addEventListener('click', () => { if ($('aa-screen').classList.contains('zoom')) setZoom(false); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('aa-screen').classList.contains('zoom')) setZoom(false); });
    $('f-new').addEventListener('click', () => { clearTheme(); renderHist(); view('setup'); $('aa-q').focus(); });
    window.addEventListener('beforeunload', (e) => { if (!$('play').hidden && votes.some((m) => m.size)) { e.preventDefault(); e.returnValue = ''; } });
    // salva a avaliação a cada 4 s (quando mudou algo), num momento folgado do navegador, e na hora de sair
    const idle = window.requestIdleCallback || ((f) => setTimeout(f, 0));
    setInterval(() => { if (sessDirty) idle(saveSess, { timeout: 1500 }); }, 4000);
    window.addEventListener('pagehide', saveSess);
    document.addEventListener('visibilitychange', () => { if (document.hidden) saveSess(); });
    renderResume();
    liveBar($('livebar'), onChat, () => { if (!$('setup').hidden) renderHist(); }, { semAtraso: true });
    Live.simulator(simMsg);
    renderHist();
    window.__aa = { state: () => ({ album, cur, sel, open: votingOpen(), ended, closed, begun, votes, mine, switches, P, spMap, spFallback, ctrl: spCtrl, lyr: [...lyr].map(([i, L]) => ({ i, id: L && L.id, n: L && L.lines.length, tr: L && (Array.isArray(L.tr) ? L.tr.length : String(L.tr)) })) }), chat: onChat, open: openAlbum, follow: onSpotify, parse: parseNota, yt: () => ({ ytState, ytVid, driving, shouldPlay, t: yt && ytReady ? yt.getCurrentTime() : null }) };
  }
  init();
})();
