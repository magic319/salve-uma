#!/usr/bin/env node
/*
 * Monta public/data/fotos-jogadores.js: a foto de cada jogador de public/data/futebol.js, tirada do
 * artigo da Wikipédia em inglês (só imagens de licença livre, do Wikimedia Commons), com autor e licença.
 * A foto aparece na revelação do "Quem é o jogador?".
 * Pede 50 artigos por vez (a Wikipédia bloqueia quem faz muitos pedidos seguidos).
 * Uso: node scripts/fetch-fotos-jogadores.js
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const UA = 'Conteudinho/1.0 (football quiz build script)';
const ctx = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'public', 'data', 'futebol.js'), 'utf8'), ctx);

// artigo exato na Wikipédia em inglês, quando o nome do jogo não é o título do artigo
const TITLE = {
  'Ronaldo Fenômeno': 'Ronaldo (Brazilian footballer)', 'Sócrates': 'Sócrates (footballer)', 'Marta': 'Marta (footballer)',
  'Alisson': 'Alisson Becker', 'Gabigol': 'Gabriel Barbosa', 'Marcos': 'Marcos (footballer, born 1973)',
  'Adriano': 'Adriano (footballer, born February 1982)', 'Hulk': 'Hulk (footballer)', 'Endrick': 'Endrick (footballer)',
  'Arrascaeta': 'Giorgian de Arrascaeta', 'Zinédine Zidane': 'Zinedine Zidane', 'Rivellino': 'Roberto Rivellino', 'Falcão': 'Paulo Roberto Falcão',
  'Taffarel': 'Cláudio Taffarel', 'Fred': 'Fred (footballer, born 1983)', 'Marcelo': 'Marcelo (footballer, born 1988)',
  'Marquinhos': 'Marquinhos', 'Formiga': 'Formiga (footballer)', 'Zagallo': 'Mário Zagallo',
  'Didi': 'Didi (footballer, born 1928)', 'Júnior': 'Leovegildo Lins da Gama Júnior', 'Careca': 'Antônio de Oliveira Filho', 'Dida': 'Nélson de Jesus Silva', 'Lúcio': 'Lucimar Ferreira da Silva', 'Denílson': 'Denílson de Oliveira Araújo', 'Nilton Santos': 'Nílton Santos', 'Edmundo': 'Edmundo (footballer)', 'Neymar': 'Neymar', 'Rogério Ceni': 'Rogério Ceni'
};

// descrição que não fala de futebol, mas o artigo é do jogador certo
const ACCEPT = new Set(['George Weah']);
// segunda tentativa na Wikipédia em português, quando o artigo em inglês não tem foto livre
const PT_TITLE = { 'Zico': 'Zico', 'Luis Suárez': 'Luis Suárez', 'Xavi': 'Xavi Hernández', 'Formiga': 'Formiga (futebolista)' };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function api(host, params) {
  const body = new URLSearchParams({ format: 'json', formatversion: '2', ...params });
  for (let i = 0; i < 6; i++) {
    const res = await fetch('https://' + host + '/w/api.php', { method: 'POST', headers: { 'User-Agent': UA, 'Content-Type': 'application/x-www-form-urlencoded' }, body });
    if (res.ok) return res.json();
    const wait = Number(res.headers.get('retry-after')) || 30 * (i + 1);
    console.log(host, 'HTTP', res.status, '· esperando', wait, 's');
    await sleep(wait * 1000);
  }
  throw new Error(host + ' recusou os pedidos');
}
const FOOT = /football|soccer|goalkeeper/i;
const strip = (s) => String(s || '').replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const chunks = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));

(async () => {
  const names = ctx.window.JOGADORES.concat(ctx.window.JOGADORES_DIFICEIS || []).map((j) => j[0]);
  const titleOf = (n) => TITLE[n] || n;
  // 1) artigos (50 por pedido), seguindo redirecionamentos
  const pages = {};
  for (const group of chunks(names, 50)) {
    const j = await api('en.wikipedia.org', { action: 'query', titles: group.map(titleOf).join('|'), prop: 'pageimages|description', piprop: 'thumbnail|name', pithumbsize: '500', pilicense: 'free', redirects: '1' });
    const redirect = {};
    [...(j.query.normalized || []), ...(j.query.redirects || [])].forEach((r) => { redirect[r.from] = r.to; });
    const byTitle = {};
    (j.query.pages || []).forEach((p) => { byTitle[p.title] = p; });
    group.forEach((n) => { let t = titleOf(n); for (let k = 0; k < 3 && redirect[t]; k++) t = redirect[t]; pages[n] = byTitle[t]; });
    await sleep(2000);
  }
  const good = (n, p) => p && !p.missing && p.thumbnail && (ACCEPT.has(n) || FOOT.test(p.description || '') || /futebol/i.test(p.description || ''));
  // 1b) quem ficou sem foto: tenta a Wikipédia em português
  const retry = names.filter((n) => !good(n, pages[n]));
  if (retry.length) {
    const j = await api('pt.wikipedia.org', { action: 'query', titles: retry.map((n) => PT_TITLE[n] || n).join('|'), prop: 'pageimages|description', piprop: 'thumbnail|name', pithumbsize: '500', pilicense: 'free', redirects: '1' });
    const redirect = {};
    [...(j.query.normalized || []), ...(j.query.redirects || [])].forEach((r) => { redirect[r.from] = r.to; });
    const byTitle = {};
    (j.query.pages || []).forEach((p) => { byTitle[p.title] = p; });
    retry.forEach((n) => { let t = PT_TITLE[n] || n; for (let k = 0; k < 3 && redirect[t]; k++) t = redirect[t]; const p = byTitle[t]; if (good(n, p) || (p && p.thumbnail && PT_TITLE[n])) pages[n] = p; });
    await sleep(2000);
  }
  const ok = names.filter((n) => good(n, pages[n]) || (PT_TITLE[n] && pages[n] && pages[n].thumbnail));
  // 2) autor e licença de cada foto no Commons (50 por pedido)
  const meta = {};
  for (const group of chunks(ok.map((n) => 'File:' + pages[n].pageimage), 50)) {
    const j = await api('commons.wikimedia.org', { action: 'query', titles: group.join('|'), prop: 'imageinfo', iiprop: 'extmetadata|url', iiextmetadatafilter: 'Artist|LicenseShortName' });
    const norm = {};
    (j.query.normalized || []).forEach((r) => { norm[r.to] = r.from; });
    (j.query.pages || []).forEach((p) => { if (p.imageinfo) meta[norm[p.title] || p.title] = p.imageinfo[0]; meta[p.title] = meta[p.title] || p.imageinfo && p.imageinfo[0]; });
    await sleep(2000);
  }
  const out = {};
  const report = [];
  names.forEach((n) => {
    const p = pages[n];
    if (!ok.includes(n)) { report.push('SEM FOTO: ' + n + (p ? ' (' + (p.title || '') + ': ' + (p.missing ? 'artigo não existe' : !p.thumbnail ? 'sem foto livre' : p.description) + ')' : '')); return; }
    const ii = meta['File:' + p.pageimage] || meta['File:' + p.pageimage.replace(/_/g, ' ')] || {};
    const md = ii.extmetadata || {};
    out[n] = [p.thumbnail.source, strip(md.Artist && md.Artist.value).slice(0, 80) || 'autor desconhecido', strip(md.LicenseShortName && md.LicenseShortName.value), ii.descriptionurl || ''];
    report.push(n + ' → ' + p.title + ' (' + p.description + ')');
  });
  fs.writeFileSync(path.join(ROOT, 'public', 'data', 'fotos-jogadores.js'),
    '/* Gerado por scripts/fetch-fotos-jogadores.js — fotos da Wikipédia/Wikimedia Commons: nome: [url, autor, licença, página da foto] */\n' +
    'window.FOTOS_JOGADORES = {\n' + Object.entries(out).map(([k, v]) => '  ' + JSON.stringify(k) + ': ' + JSON.stringify(v)).join(',\n') + '\n};\n');
  console.log(report.join('\n'));
  console.log('\n' + Object.keys(out).length + ' de ' + names.length + ' jogadores com foto');
})();
