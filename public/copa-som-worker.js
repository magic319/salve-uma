/* Copa das Músicas: o som do dono, codificado em Opus e mandado para o servidor.
 * Roda num worker, fora da página: uma travada da página (ou ela ficar atrás de outra janela) não corta o som.
 * Envio: [2 bytes: tamanho][pacote]... um POST por vez, para os pacotes chegarem na ordem. */
'use strict';
let url = '', som = '', aba = false, ativo = false, leitor = null, fimVisto = null;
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
  const headers = { 'X-Som': som, 'Content-Type': 'application/octet-stream' };
  if (aba) headers['X-Som-Aba'] = '1'; // o som é da própria aba da Copa (extensão)
  fetch(url, { method: 'POST', headers, body, signal: AbortSignal.timeout(5000) })
    .then((r) => {
      return r.ok ? r.json() : null; // 404: o servidor reiniciou e o dono ainda não recriou a sala (segue tentando)
    })
    .then((j) => {
      if (!j) return;
      if (typeof j.ouvintes === 'number' && j.ouvintes !== ouvintes) { ouvintes = j.ouvintes; postMessage({ ouvintes }); }
      // o dono clicou em "Parar o som da sala" na Copa: o número muda
      if (typeof j.fim === 'number') { if (fimVisto === null) fimVisto = j.fim; else if (j.fim !== fimVisto) { fimVisto = j.fim; if (ativo) postMessage({ parou: true }); } }
    })
    .catch(() => {}) // caiu ou demorou demais: segue com os próximos
    .finally(() => { enviando = false; if (fila.length >= 10) enviar(); });
}
setInterval(enviar, 250); // manda o que sobrou (fim de música, som baixinho)

onmessage = (e) => {
  const m = e.data || {};
  if (m.cmd === 'ligar') { url = m.url; som = m.som; aba = !!m.aba; ativo = true; fimVisto = null; ler(m.readable); }
  else if (m.cmd === 'parar') {
    ativo = false;
    try { if (leitor) leitor.cancel(); } catch {}
    try { if (enc && enc.state !== 'closed') enc.close(); } catch {}
    fila = [];
  }
};
