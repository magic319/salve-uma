/* Conteudinho: som da sala. A janelinha do ícone: lê o link do som na aba da Copa (só o dono tem) e pede a captura. */
'use strict';
const $ = (id) => document.getElementById(id);
const COPA = /^(https:\/\/conteudinho\.online|http:\/\/localhost:\d+)\/copa-das-musicas/;
let aba = null, link = null;

function status(t, ruim) { $('status').textContent = t; $('status').classList.toggle('ruim', !!ruim); }

async function abaAlvo() {
  const pedida = Number(new URLSearchParams(location.search).get('aba')); // para testar com a janelinha aberta numa aba
  if (pedida) return chrome.tabs.get(pedida);
  const [t] = await chrome.tabs.query({ active: true, currentWindow: true });
  return t;
}
// o link que a Copa deixa na página do dono: https://.../copa-som#sala=CODIGO&k=CHAVE
async function lerLink() {
  const [r] = await chrome.scripting.executeScript({ target: { tabId: aba.id }, func: () => document.documentElement.dataset.cmSom || '' });
  try {
    const u = new URL(r.result);
    const h = new URLSearchParams(u.hash.slice(1));
    const sala = h.get('sala') || '', som = h.get('k') || '';
    return /^[A-Z0-9]{6}$/.test(sala) && /^[a-f0-9]{32}$/.test(som) ? { origem: u.origin, sala, som } : null;
  } catch { return null; }
}

async function mostrar() {
  const e = (await chrome.storage.session.get('estado')).estado || {};
  $('sala').textContent = e.ligado && e.sala ? '· sala ' + e.sala : link ? '· sala ' + link.sala : '';
  $('parar').hidden = !e.ligado;
  $('ligar').hidden = !!e.ligado || !!e.ligando || !link;
  if (e.ligado) status('Mandando o som ' + (aba && e.tabId === aba.id ? 'desta aba' : 'de outra aba') + ' para a sala' + (e.ouvintes ? ' · ' + e.ouvintes + ' ouvindo' : '') + '.');
  else if (e.ligando) status('Ligando…');
  else if (e.erro) status('Não deu para pegar o som: ' + e.erro + '. Clique de novo.', true);
  else if (!aba || !COPA.test(aba.url || '')) status('Abra a Copa das Músicas nesta aba e clique no ícone de novo.', true);
  else if (!link) status('Só o dono da sala manda o som. Crie ou continue a sua Copa e clique no ícone de novo (se acabou de instalar, dê F5 na Copa).', true);
  else status('Pronto para mandar o som desta aba para a sala.');
}

$('ligar').addEventListener('click', async () => {
  $('ligar').hidden = true;
  status('Ligando…');
  try {
    // o navegador só deixa capturar a aba em que o dono clicou no ícone
    const streamId = await chrome.tabCapture.getMediaStreamId({ targetTabId: aba.id });
    await chrome.runtime.sendMessage({ para: 'fundo', cmd: 'ligar', tabId: aba.id, streamId, origem: link.origem, sala: link.sala, som: link.som });
  } catch (e) {
    await chrome.storage.session.set({ estado: { ligado: false, erro: String((e && e.message) || e) } });
  }
  mostrar();
});
$('parar').addEventListener('click', async () => {
  await chrome.runtime.sendMessage({ para: 'fundo', cmd: 'parar' });
  mostrar();
});
chrome.storage.onChanged.addListener((_m, area) => { if (area === 'session') mostrar(); });

(async () => {
  try {
    aba = await abaAlvo();
    if (aba && COPA.test(aba.url || '')) link = await lerLink();
  } catch {}
  mostrar();
})();
