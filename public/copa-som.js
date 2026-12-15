/* Copa das Músicas: a janela do som. Aberta pelo dono da sala, ela toca o Spotify do dono e manda o som
 * desta janela para quem está na sala. Assim a faixa "compartilhando esta guia" do navegador fica aqui,
 * e não na janela da Copa que vai para a live. Quem comanda o player é a página da Copa (window.opener). */
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  let cfg = null; // { api, sala, dono, aoMudar } vindo da página da Copa
  let stream = null, worker = null, ouvintes = 0, parouSozinho = false;

  function status(t, ruim) { const s = $('cs-status'); s.textContent = t; s.classList.toggle("error", !!ruim); }
  function render() {
    $('cs-ligar').hidden = !cfg || !!stream;
    $('cs-ligar').textContent = parouSozinho ? '📡 Mandar o som de novo' : '📡 Começar a mandar o som';
    $('cs-parar').hidden = !stream;
    if (!cfg) status(window.opener ? 'Abrindo…' : 'Abra esta janela pela Copa das Músicas, no botão "📡 Mandar o som para a sala".');
    else if (stream) status('Mandando o som para a sala' + (ouvintes ? ' · ' + ouvintes + (ouvintes > 1 ? ' ouvindo' : ' ouvindo') : '') + '. O Spotify da Copa toca aqui.');
    else if (parouSozinho) status('O som parou de ir para a sala. Clique para mandar de novo.', true);
    else status('Clique no botão. O navegador vai perguntar o que compartilhar: deixe marcado "Compartilhar o áudio da guia" e clique em Permitir.');
  }
  // avisa a página da Copa (ela pode ter recarregado: aí a função antiga não existe mais)
  function avisar(extra) { try { if (cfg && cfg.aoMudar) cfg.aoMudar(Object.assign({ ligado: !!stream, ouvintes }, extra || {})); } catch {} }
  const urlSom = () => cfg.api + '/' + cfg.sala + '/som';

  async function ligar() {
    if (stream || !cfg) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia || !window.MediaStreamTrackProcessor || !window.Worker) {
      status('Este navegador não consegue mandar o som. Use o Chrome, Edge, Opera ou Brave no computador.', true);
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
    stream = s; parouSozinho = false;
    s.getTracks().forEach((t) => t.addEventListener('ended', () => parar(true))); // "Parar de compartilhar" do navegador
    // até 2 s de som guardado: se esta janela der uma travada, nada se perde
    const proc = new MediaStreamTrackProcessor({ track, maxBufferSize: 200 });
    worker = new Worker('/copa-som-worker.js');
    worker.onmessage = (e) => {
      const m = e.data || {};
      if (typeof m.ouvintes === 'number') { ouvintes = m.ouvintes; render(); }
      if (m.sumiu) avisar({ sumiu: true });
    };
    worker.postMessage({ cmd: 'ligar', readable: proc.readable, url: urlSom(), dono: cfg.dono }, [proc.readable]);
    render(); avisar();
  }
  function parar(sozinho) {
    if (!stream) return;
    stream.getTracks().forEach((t) => t.stop());
    stream = null;
    if (worker) { worker.postMessage({ cmd: 'parar' }); const w = worker; setTimeout(() => w.terminate(), 1000); worker = null; }
    ouvintes = 0; parouSozinho = !!sozinho;
    render(); avisar();
  }

  // o Spotify do dono (criado aqui, comandado pela página da Copa)
  let spApi = null, ctrl = null;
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
  function soltar() {
    if (ctrl) { try { ctrl.destroy(); } catch {} ctrl = null; }
    $('cs-sp').replaceChildren();
  }

  window.cmSom = {
    pronto: true,
    config(c) {
      cfg = c;
      if (worker) worker.postMessage({ cmd: 'config', url: urlSom(), dono: cfg.dono });
      render(); avisar();
    },
    ligado: () => !!stream,
    parar: () => parar(false),
    soltar,
    // cria o player aqui; os avisos dele vão para a página da Copa (protegidos: ela pode ter recarregado)
    criar(uri, pronto) {
      spotifyApi().then((a) => {
        soltar();
        const h = document.createElement('div');
        $('cs-sp').append(h);
        a.createController(h, { uri, width: '100%', height: 152 }, (c) => {
          const add = c.addListener.bind(c);
          c.addListener = (ev, fn) => add(ev, (...x) => { try { fn(...x); } catch {} });
          ctrl = c;
          try { pronto(c); } catch {}
        });
      });
    }
  };

  $('cs-ligar').addEventListener('click', ligar);
  $('cs-parar').addEventListener('click', () => parar(false));
  render();
})();
