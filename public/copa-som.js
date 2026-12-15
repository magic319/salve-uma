/* Copa das Músicas: a janela do som. O dono abre pelo link da Copa, de preferência em outro navegador
 * (o Edge já vem no Windows): o navegador que compartilha o som mostra a faixa "compartilhando" em todas as
 * abas dele, e assim ela fica fora da janela da Copa que vai para a live.
 * Ela segue o que a sala manda tocar (pelo servidor), toca no Spotify do dono e manda o som dela para a sala.
 * Link: /copa-som#sala=CODIGO&k=CHAVE (a chave serve só para mandar o som; não comanda a sala). */
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const API = '/api/copa-musicas';
  const hash = new URLSearchParams(location.hash.slice(1));
  const sala = String(hash.get('sala') || '').toUpperCase(), chave = String(hash.get('k') || '');
  const valido = /^[A-Z0-9]{6}$/.test(sala) && /^[a-f0-9]{32}$/.test(chave);
  let stream = null, worker = null, ouvintes = 0, parou = '', fimVisto = null;
  let pub = null, relogio = -Infinity, conectado = false, salaSumiu = false;

  // ---------- o que aparece na janela ----------
  function status(t, ruim) { const s = $('cs-status'); s.textContent = t; s.classList.toggle('error', !!ruim); }
  function render() {
    $('cs-sala').textContent = valido ? '· sala ' + sala : '';
    $('cs-ligar').hidden = !valido || !conectado || !!stream;
    $('cs-ligar').textContent = parou ? '📡 Mandar o som de novo' : '📡 Começar a mandar o som';
    $('cs-parar').hidden = !stream;
    if (!valido) {
      // aberta sem o link: quase sempre pela página da Copa de antes da atualização (ela abria esta janela sozinha)
      let pelaCopa = false;
      try { pelaCopa = !!(window.opener && window.opener.location.pathname.startsWith('/copa-das-musicas')); } catch {}
      status(pelaCopa
        ? 'A página da Copa que abriu esta janela é da versão antiga. Feche esta janela, dê F5 na Copa das Músicas e clique em "📡 Mandar o som para a sala" de novo: ela vai dar um link para abrir em outro navegador.'
        : 'Link incompleto. Na Copa das Músicas, clique em "📡 Mandar o som para a sala", use "Copiar o link" e cole o link inteiro aqui.', true);
    }
    else if (salaSumiu) status('A sala ' + sala + ' não está aberta agora. Abra a Copa no navegador do dono; esta janela continua sozinha quando a sala voltar.', true);
    else if (!conectado) status('Conectando à sala…');
    else if (stream) {
      const a = alvo();
      const agora = !a ? 'Nada tocando agora.' : a.src === 'yt' ? 'Tocando um clipe do YouTube (cada um ouve o clipe pelo próprio navegador).' : a.tocando ? 'Tocando a música ' + a.lado + '.' : 'Música ' + a.lado + ' pausada.';
      status('Mandando o som para a sala' + (ouvintes ? ' · ' + ouvintes + ' ouvindo' : '') + '. ' + agora);
    }
    else if (parou) status(parou, true);
    else status('Clique no botão. O navegador vai perguntar o que compartilhar: deixe marcado "Compartilhar o áudio da guia" e clique em Permitir.');
  }

  // ---------- a sala ao vivo (o que o dono manda tocar) ----------
  function ouvirSala() {
    const es = new EventSource(API + '/' + sala + '/ao-vivo');
    es.onmessage = (e) => {
      let j; try { j = JSON.parse(e.data); } catch { return; }
      conectado = true; salaSumiu = false;
      relogio = Math.max(relogio, j.agora - Date.now()); // atraso da rede só diminui: o maior visto é o mais certo
      pub = j.pub || {};
      const fim = pub.somFim || 0;
      if (fimVisto === null) fimVisto = fim;
      else if (fim !== fimVisto) { fimVisto = fim; if (stream) parar('O dono parou o som da sala pela Copa. Clique para mandar de novo.'); }
      seguir();
      render();
    };
    es.onerror = () => {
      if (es.readyState !== EventSource.CLOSED) return; // caiu a conexão: o navegador tenta de novo sozinho
      // a sala não existe (o servidor reiniciou e o dono ainda não voltou): tenta de novo daqui a pouco
      es.close(); conectado = false; salaSumiu = true; render();
      setTimeout(ouvirSala, 5000);
    };
  }
  const alvo = () => {
    const t = pub && pub.tocando;
    if (!t) return null;
    return { lado: t.lado, id: t.id, src: t.src, tocando: !!t.tocando, pos: t.pos || 0, em: t.em - (Number.isFinite(relogio) ? relogio : 0) };
  };
  const esperado = (a) => Math.max(0, a.pos + (a.tocando ? Date.now() - a.em : 0));

  // ---------- o Spotify do dono (toca só enquanto manda o som) ----------
  let spApi = null;
  const spEspera = [];
  window.onSpotifyIframeApiReady = (a) => { spApi = a; spEspera.splice(0).forEach((f) => f(a)); };
  function spotifyApi() {
    return new Promise((resolve) => {
      if (spApi) return resolve(spApi);
      spEspera.push(resolve);
      if (!document.querySelector('script[data-spotify]')) {
        const sc = document.createElement('script');
        sc.src = 'https://open.spotify.com/embed/iframe-api/v1'; sc.async = true; sc.dataset.spotify = '1';
        document.head.append(sc);
      }
    });
  }
  const SP = { ctrl: null, criando: false, uri: '', pos: 0, dur: 0, tocando: false, andando: false, novo: true, retomar: 0, seekEm: 0, trocouEm: 0 };
  function criar(uri) {
    if (SP.criando) return;
    SP.criando = true;
    spotifyApi().then((api) => {
      const h = document.createElement('div');
      $('cs-sp').replaceChildren(h);
      api.createController(h, { uri, width: '100%', height: 152 }, (c) => {
        SP.ctrl = c; SP.uri = uri;
        c.addListener('ready', () => seguir(true));
        c.addListener('playback_update', (e) => aviso(e && e.data));
      });
    });
  }
  function pausar() { if (SP.ctrl && SP.tocando) SP.ctrl.pause(); }
  function seguir(forcar) {
    const a = alvo();
    if (!stream || !a || !a.tocando || a.src === 'yt' || !a.id) return pausar();
    const uri = 'spotify:track:' + a.id;
    if (!SP.ctrl) return criar(uri);
    if (SP.uri !== uri) {
      SP.uri = uri; SP.novo = false; SP.trocouEm = performance.now(); SP.pos = 0; SP.andando = false;
      SP.ctrl.loadUri(uri);
      SP.ctrl.play();
      SP.retomar = esperado(a) > 3000 ? esperado(a) : 0; // entrou no meio da música: vai para o mesmo ponto
      return;
    }
    if (!SP.tocando || !SP.andando) (SP.pos > 1500 ? (SP.ctrl.resume || SP.ctrl.togglePlay) : SP.ctrl.play).call(SP.ctrl);
    if (forcar) { SP.ctrl.seek(esperado(a) / 1000); SP.seekEm = performance.now(); }
  }
  function aviso(d) {
    if (!d) return;
    const pos = d.position || 0;
    if (!SP.novo) { if (pos < 3000) SP.novo = true; else return; } // ainda é a música anterior
    const andando = !d.isPaused && pos > 0 && pos !== SP.pos;
    Object.assign(SP, { tocando: !d.isPaused, andando, pos, dur: d.duration || SP.dur });
    // só a prévia de 30 s: o Spotify não achou o login neste navegador
    const previa = !!d.duration && d.duration <= 31500;
    $('cs-previa').hidden = !previa;
    if (previa && !$('cs-previa-passos').childNodes.length && window.Kit && Kit.cookieSteps) $('cs-previa-passos').append(Kit.cookieSteps());
    const a = alvo();
    if (!stream || !a || !a.tocando || a.src === 'yt') { if (!d.isPaused) SP.ctrl.pause(); return; }
    if (SP.retomar && !d.isPaused && pos > 0) {
      const r = SP.retomar; SP.retomar = 0;
      if (r < (d.duration || Infinity) - 1500) { SP.ctrl.seek(r / 1000); SP.seekEm = performance.now(); }
      return;
    }
    // saiu mais de 2,5 s do que a Copa mandou: pula para o lugar certo
    if (!previa && andando && performance.now() - SP.seekEm > 4000 && performance.now() - SP.trocouEm > 2500) {
      const quer = esperado(a);
      if (Math.abs(quer - pos) > 2500 && quer < (d.duration || Infinity) - 1000) { SP.ctrl.seek(quer / 1000); SP.seekEm = performance.now(); }
    }
  }

  // ---------- mandar o som desta janela ----------
  async function ligar() {
    if (stream || !valido) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia || !window.MediaStreamTrackProcessor || !window.AudioEncoder || !window.Worker) {
      status('Este navegador não consegue mandar o som. Use o Edge, o Chrome ou o Opera no computador.', true);
      return;
    }
    let s;
    try {
      s = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: 1, width: 320, height: 180 }, // o navegador só compartilha com vídeo junto; não é usado
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, suppressLocalAudioPlayback: false },
        preferCurrentTab: true, selfBrowserSurface: 'include', surfaceSwitching: 'exclude', systemAudio: 'exclude', monitorTypeSurfaces: 'exclude'
      });
    } catch { status('O som não foi compartilhado. Clique de novo e escolha Permitir.', true); return; }
    const track = s.getAudioTracks()[0];
    if (!track) { s.getTracks().forEach((t) => t.stop()); status('Faltou o som: clique de novo e deixe marcado "Compartilhar o áudio da guia".', true); return; }
    stream = s; parou = '';
    s.getTracks().forEach((t) => t.addEventListener('ended', () => parar('O som parou de ir para a sala. Clique para mandar de novo.'))); // "Parar de compartilhar"
    // até 2 s de som guardado: se esta janela der uma travada, nada se perde
    const proc = new MediaStreamTrackProcessor({ track, maxBufferSize: 200 });
    worker = new Worker('/copa-som-worker.js');
    worker.onmessage = (e) => {
      const m = e.data || {};
      if (typeof m.ouvintes === 'number') { ouvintes = m.ouvintes; render(); }
    };
    worker.postMessage({ cmd: 'ligar', readable: proc.readable, url: API + '/' + sala + '/som', som: chave }, [proc.readable]);
    seguir(true); render();
  }
  function parar(msg) {
    if (!stream) return;
    stream.getTracks().forEach((t) => t.stop());
    stream = null;
    if (worker) { worker.postMessage({ cmd: 'parar' }); const w = worker; setTimeout(() => w.terminate(), 1000); worker = null; }
    ouvintes = 0; parou = msg || '';
    avisarFim();
    pausar(); render();
  }
  // avisa a sala na hora (senão ela só percebe uns segundos depois, quando o som some)
  function avisarFim() {
    try { fetch(API + '/' + sala + '/som-fim', { method: 'POST', headers: { 'X-Som': chave }, keepalive: true }).catch(() => {}); } catch {}
  }

  $('cs-ligar').addEventListener('click', ligar);
  window.addEventListener('pagehide', () => { if (stream) avisarFim(); }); // fechou a janela mandando o som
  $('cs-parar').addEventListener('click', () => parar('Parou de mandar o som. Clique para mandar de novo.'));
  // o texto acompanha a música mesmo sem novidade da sala
  setInterval(() => { if (stream) render(); }, 2000);
  if (valido) ouvirSala();
  render();
})();
