/* Conteudinho: som da sala. O dono da Copa das Músicas clica no ícone e manda o som da aba da Copa para a sala.
 * A janelinha do ícone (popup.js) pede o id da captura da aba; aqui se abre o documento invisível (offscreen.js),
 * que pega o som, devolve para o dono ouvir e manda para o servidor. Captura por extensão não mostra a faixa
 * cinza de "compartilhando" nas abas. O estado fica no chrome.storage.session para a janelinha mostrar. */
'use strict';
const OFF = 'offscreen.html';

async function temOffscreen() {
  const ctx = await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'], documentUrls: [chrome.runtime.getURL(OFF)] });
  return ctx.length > 0;
}
async function abrirOffscreen() {
  if (await temOffscreen()) return;
  await chrome.offscreen.createDocument({ url: OFF, reasons: ['USER_MEDIA'], justification: 'Pegar o som da aba da Copa das Músicas e mandar para quem está na sala.' });
}
const lerEstado = async () => (await chrome.storage.session.get('estado')).estado || { ligado: false };
async function salvar(muda) {
  const e = Object.assign(await lerEstado(), muda);
  await chrome.storage.session.set({ estado: e });
  await chrome.action.setBadgeText({ text: e.ligado ? 'ON' : '' });
  if (e.ligado) await chrome.action.setBadgeBackgroundColor({ color: '#2fa84f' });
  return e;
}

async function ligar(m) {
  await abrirOffscreen();
  await salvar({ ligado: false, ligando: true, erro: '', tabId: m.tabId, sala: m.sala, ouvintes: 0 });
  const base = m.origem + '/api/copa-musicas/' + m.sala;
  let r;
  try { r = await chrome.runtime.sendMessage({ para: 'offscreen', cmd: 'ligar', streamId: m.streamId, url: base + '/som', fimUrl: base + '/som-fim', som: m.som }); }
  catch (e) { r = { erro: String((e && e.message) || e) }; }
  if (!r || !r.ok) return salvar({ ligado: false, ligando: false, erro: (r && r.erro) || 'não começou' });
  return salvar({ ligado: true, ligando: false, erro: '' });
}
async function parar() {
  if (await temOffscreen()) { try { await chrome.runtime.sendMessage({ para: 'offscreen', cmd: 'parar' }); } catch {} }
  await fechar();
}
async function fechar() {
  await salvar({ ligado: false, ligando: false, ouvintes: 0 });
  if (await temOffscreen()) { try { await chrome.offscreen.closeDocument(); } catch {} }
}

chrome.runtime.onMessage.addListener((m, _de, responder) => {
  if (!m || m.para !== 'fundo') return;
  (async () => {
    if (m.cmd === 'ligar') return ligar(m);
    if (m.cmd === 'parar') return parar();
    if (m.cmd === 'ouvintes') return salvar({ ouvintes: m.n });
    if (m.cmd === 'desligou') return fechar(); // a aba fechou, o dono parou pela Copa ou a captura caiu
  })().then((e) => responder(e || {}), (e) => responder({ erro: String((e && e.message) || e) }));
  return true; // responde depois
});

// a aba da Copa fechou ou saiu da Copa: para de mandar
chrome.tabs.onRemoved.addListener(async (tabId) => { const e = await lerEstado(); if (e.ligado && e.tabId === tabId) parar(); });
chrome.tabs.onUpdated.addListener(async (tabId, muda) => {
  if (!muda.url) return;
  const e = await lerEstado();
  if (e.ligado && e.tabId === tabId && !/\/copa-das-musicas/.test(muda.url)) parar();
});
