/* Conteudinho: som da sala. Documento invisível da extensão: pega o som da aba da Copa, devolve para o dono
 * continuar ouvindo (a captura deixa a aba muda) e manda para a sala pelo som-worker.js (o mesmo da janela do som). */
'use strict';
let stream = null, ctx = null, worker = null, fimUrl = '', som = '';

chrome.runtime.onMessage.addListener((m, _de, responder) => {
  if (!m || m.para !== 'offscreen') return;
  if (m.cmd === 'ligar') {
    ligar(m).then(() => responder({ ok: true }), (e) => { parar(true); responder({ erro: String((e && e.message) || e) }); });
    return true;
  }
  if (m.cmd === 'parar') { parar(true); responder({ ok: true }); }
});

async function ligar(m) {
  parar(true);
  fimUrl = m.fimUrl; som = m.som;
  stream = await navigator.mediaDevices.getUserMedia({ audio: { mandatory: { chromeMediaSource: 'tab', chromeMediaSourceId: m.streamId } }, video: false });
  const track = stream.getAudioTracks()[0];
  if (!track) throw new Error('sem som na aba');
  // o dono continua ouvindo a aba (e a live também)
  ctx = new AudioContext({ latencyHint: 'interactive' });
  ctx.createMediaStreamSource(stream).connect(ctx.destination);
  track.addEventListener('ended', () => parar());
  // até 2 s de som guardado: se o navegador der uma travada, nada se perde
  const proc = new MediaStreamTrackProcessor({ track, maxBufferSize: 200 });
  worker = new Worker('som-worker.js');
  worker.onmessage = (e) => {
    const d = e.data || {};
    if (typeof d.ouvintes === 'number') chrome.runtime.sendMessage({ para: 'fundo', cmd: 'ouvintes', n: d.ouvintes }).catch(() => {});
    if (d.parou) parar(); // o dono clicou em "Parar o som da sala" na Copa
  };
  worker.postMessage({ cmd: 'ligar', readable: proc.readable, url: m.url, som: m.som, aba: true }, [proc.readable]);
}

function parar(pelaExtensao) {
  if (!stream) return;
  stream.getTracks().forEach((t) => t.stop());
  stream = null;
  if (worker) { worker.postMessage({ cmd: 'parar' }); const w = worker; setTimeout(() => w.terminate(), 1000); worker = null; }
  if (ctx) { ctx.close().catch(() => {}); ctx = null; }
  // avisa a sala na hora: o Spotify do dono segue tocando e os convidados voltam para o próprio Spotify
  if (fimUrl) fetch(fimUrl, { method: 'POST', headers: { 'X-Som': som }, keepalive: true }).catch(() => {});
  if (!pelaExtensao) chrome.runtime.sendMessage({ para: 'fundo', cmd: 'desligou' }).catch(() => {});
}
