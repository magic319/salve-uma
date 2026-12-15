/* Copa das Músicas: o som do dono, codificado em Opus e mandado para o servidor.
 * Roda num worker, fora da página: uma travada da página (ou ela ficar atrás de outra janela) não corta o som.
 * Envio: [2 bytes: tamanho][pacote]... um POST por vez, para os pacotes chegarem na ordem. */
'use strict';
let url = '', dono = '', ativo = false, leitor = null;
let enc = null, formato = '', fila = [], enviando = false, ouvintes = -1;

function novoEncoder(a) {
  try { if (enc && enc.state !== 'closed') enc.close(); } catch {}
  enc = new AudioEncoder({
    output: (c) => {
      if (!c.byteLength || c.byteLength > 1500) return;
      const b = new Uint8Array(c.byteLength);
      c.copyTo(b);
      fila.push(b);
      if (fila.length >= 10) enviar(); // 200 ms de som
    },
    error: () => { enc = null; } // o próximo pedaço de som cria outro (não para de mandar)
  });
  enc.configure({ codec: 'opus', sampleRate: a.sampleRate, numberOfChannels: a.numberOfChannels, bitrate: 96000 });
  formato = a.sampleRate + '/' + a.numberOfChannels;
}

async function ler(readable) {
  leitor = readable.getReader();
  for (;;) {
    let r;
    try { r = await leitor.read(); } catch { break; }
    if (r.done) break;
    const a = r.value;
    try {
      // o formato do som mudou (ex.: de estéreo para mono): começa outro encoder
      if (!enc || enc.state === 'closed' || formato !== a.sampleRate + '/' + a.numberOfChannels) novoEncoder(a);
      if (enc.encodeQueueSize < 100) enc.encode(a);
    } catch { enc = null; }
    a.close();
    if (!ativo) break;
  }
  postMessage({ fim: true });
}

function enviar() {
  if (enviando || !fila.length || !url) return;
  if (fila.length > 150) fila.splice(0, fila.length - 25); // a internet travou: volta para perto do ao vivo
  const pac = fila.splice(0);
  let n = 0;
  for (const p of pac) n += 2 + p.length;
  const body = new Uint8Array(n), dv = new DataView(body.buffer);
  let i = 0;
  for (const p of pac) { dv.setUint16(i, p.length); body.set(p, i + 2); i += 2 + p.length; }
  enviando = true;
  fetch(url, { method: 'POST', headers: { 'X-Dono': dono, 'Content-Type': 'application/octet-stream' }, body, signal: AbortSignal.timeout(5000) })
    .then((r) => {
      if (r.status === 404) postMessage({ sumiu: true }); // o servidor reiniciou: a página recria a sala
      return r.ok ? r.json() : null;
    })
    .then((j) => { if (j && typeof j.ouvintes === 'number' && j.ouvintes !== ouvintes) { ouvintes = j.ouvintes; postMessage({ ouvintes }); } })
    .catch(() => {}) // caiu ou demorou demais: segue com os próximos
    .finally(() => { enviando = false; if (fila.length >= 10) enviar(); });
}
setInterval(enviar, 250); // manda o que sobrou (fim de música, som baixinho)

onmessage = (e) => {
  const m = e.data || {};
  if (m.cmd === 'ligar') { url = m.url; dono = m.dono; ativo = true; ler(m.readable); }
  else if (m.cmd === 'config') { url = m.url; dono = m.dono; }
  else if (m.cmd === 'parar') {
    ativo = false;
    try { if (leitor) leitor.cancel(); } catch {}
    try { if (enc && enc.state !== 'closed') enc.close(); } catch {}
    fila = [];
  }
};
