#!/usr/bin/env node
/*
 * Carreira do jogador: o escudo de cada clube de public/data/carreiras.js.
 * Usa o que já existe (public/data/escudos.js e os times do Brasileirão); o que falta vem do artigo do clube
 * na Wikipédia em inglês, como em scripts/fetch-escudos.js, e fica em public/escudos/<nome>.png.
 * Grava public/data/escudos-carreira.js:  window.ESCUDOS_CARREIRA = { clube: '/escudos/x.png' }
 * Uso: node scripts/fetch-escudos-carreira.js
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'public', 'escudos');
const UA = 'Conteudinho/1.0 (football quiz build script)';
const ctx = { window: {} };
for (const f of ['carreiras.js', 'escudos.js', 'brasileirao.js']) vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'public', 'data', f), 'utf8'), ctx);
const { CARREIRAS, ESCUDOS, BRASILEIRAO } = ctx.window;

// o mesmo clube com outro nome nas listas que já têm escudo
const MESMO = {
  'PSG': 'Paris Saint-Germain', 'Leicester': 'Leicester City', 'America-MG': 'América Mineiro', 'América-MG ': 'América Mineiro'
};
const DO_BRASILEIRAO = { 'Botafogo-SP': 'Botafogo SP' };
// sem escudo de propósito: o da Wikipédia é de outro nome do clube e entregaria errado (o jogo mostra o nome)
const SO_NOME = new Set(['Delhi Dynamos']);
// artigo do clube na Wikipédia em inglês
const TITLE = {
  'Querétaro': 'Querétaro F.C.', 'Orlando City': 'Orlando City SC', 'Mogi Mirim': 'Mogi Mirim Esporte Clube', 'Deportivo La Coruña': 'Deportivo de La Coruña',
  'Olympiacos': 'Olympiacos F.C.', 'AEK Atenas': 'AEK Athens F.C.', 'Bunyodkor': 'FC Bunyodkor', 'Kabuscorp': 'Kabuscorp S.C.P.',
  'São Caetano': 'Associação Desportiva São Caetano', 'Fiorentina': 'ACF Fiorentina', 'Parma': 'Parma Calcio 1913', 'Miami United': 'Miami United FC',
  'Udinese': 'Udinese Calcio', 'Kashima Antlers': 'Kashima Antlers', 'Lyon': 'Olympique Lyonnais', 'Al-Gharafa': 'Al-Gharafa SC',
  'New York Red Bulls': 'New York Red Bulls', 'Real Zaragoza': 'Real Zaragoza', 'União São João': 'União São João Esporte Clube',
  'Fenerbahçe': 'Fenerbahçe S.K. (football)', 'Anzhi': 'FC Anzhi Makhachkala', 'Villarreal': 'Villarreal CF',
  'Tianjin Quanjian': 'Tianjin Tianhai F.C.', 'Braga': 'S.C. Braga', 'Wolverhampton': 'Wolverhampton Wanderers F.C.', 'Espanyol': 'RCD Espanyol',
  'Al-Duhail': 'Al-Duhail SC', 'Kawasaki Frontale': 'Kawasaki Frontale', 'Consadole Sapporo': 'Hokkaido Consadole Sapporo', 'Tokyo Verdy': 'Tokyo Verdy',
  'Zenit': 'FC Zenit Saint Petersburg', 'Shanghai SIPG': 'Shanghai Port F.C.', 'Dynamo Moscou': 'FC Dynamo Moscow', 'Hoffenheim': 'TSG 1899 Hoffenheim',
  'Al-Ahli': 'Al-Ahli Saudi FC', 'Watford': 'Watford F.C.', 'Everton': 'Everton F.C.', 'Amiens': 'Amiens SC', 'Vitória de Guimarães': 'Vitória S.C.',
  'Rennes': 'Stade Rennais F.C.', 'Leeds United': 'Leeds United F.C.', 'Real Betis': 'Real Betis', 'Defensor': 'Defensor Sporting',
  'West Ham': 'West Ham United F.C.', 'Verona': 'Hellas Verona FC', 'Sparta Rotterdam': 'Sparta Rotterdam', 'Al-Ahli (Dubai)': 'Shabab Al Ahli Club',
  'Shakhtar Donetsk': 'FC Shakhtar Donetsk', 'Sharjah': 'Sharjah FC', 'Panathinaikos': 'Panathinaikos F.C.', 'Lazio': 'SS Lazio',
  'Frosinone': 'Frosinone Calcio', 'Wolfsburg': 'VfL Wolfsburg', 'Groningen': 'FC Groningen', 'Malmö': 'Malmö FF', 'LA Galaxy': 'LA Galaxy',
  'Monaco': 'AS Monaco FC', 'Cannes': 'AS Cannes', 'Bordeaux': 'FC Girondins de Bordeaux', 'Brescia': 'Brescia Calcio', 'Reggina': 'Reggina 1914',
  'New York City': 'New York City FC', 'DC United': 'D.C. United', 'Derby County': 'Derby County F.C.', 'Le Mans': 'Le Mans FC',
  'Guingamp': 'En Avant Guingamp', 'Shanghai Shenhua': 'Shanghai Shenhua F.C.', 'Montreal Impact': 'CF Montréal', 'Phoenix Rising': 'Phoenix Rising FC',
  'Mallorca': 'RCD Mallorca', 'Sampdoria': 'UC Sampdoria', 'Antalyaspor': 'Antalyaspor', 'Konyaspor': 'Konyaspor', 'Qatar SC': 'Qatar SC',
  'Sagan Tosu': 'Sagan Tosu', 'Southampton': 'Southampton F.C.', 'Los Angeles FC': 'Los Angeles FC', 'Bryne': 'Bryne FK', 'Molde': 'Molde FK',
  'Red Bull Salzburg': 'FC Red Bull Salzburg', 'Al-Ittihad': 'Ittihad FC', 'Dinamo Zagreb': 'GNK Dinamo Zagreb', 'Znicz Pruszków': 'Znicz Pruszków',
  'Lech Poznań': 'Lech Poznań', 'El Mokawloon': 'El Mokawloon SC', 'Basel': 'FC Basel', 'Rosario Central': 'Rosario Central',
  'Cerezo Osaka': 'Cerezo Osaka', 'Mumbai City': 'Mumbai City FC', 'Kitchee': 'Kitchee SC', 'Argentinos Juniors': 'Argentinos Juniors',
  'Nice': 'OGC Nice', 'Dynamo Kiev': 'FC Dynamo Kyiv', 'Genk': 'K.R.C. Genk', 'Werder Bremen': 'SV Werder Bremen', 'Leyton Orient': 'Leyton Orient F.C.',
  'Millwall': 'Millwall F.C.', 'Norwich': 'Norwich City F.C.', 'Rayo Vallecano': 'Rayo Vallecano', 'Millonarios': 'Millonarios F.C.',
  'Danubio': 'Danubio F.C.', 'Palermo': 'Palermo F.C.', 'Valencia': 'Valencia CF', 'Instituto': 'Instituto Atlético Central Córdoba',
  'Genoa': 'Genoa CFC', "Newell's Old Boys": "Newell's Old Boys", 'Al-Arabi': 'Al-Arabi SC (Qatar)'
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const slug = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
async function api(params) {
  const body = new URLSearchParams({ format: 'json', formatversion: '2', ...params });
  for (let i = 0; i < 6; i++) {
    const res = await fetch('https://en.wikipedia.org/w/api.php', { method: 'POST', headers: { 'User-Agent': UA, 'Content-Type': 'application/x-www-form-urlencoded' }, body });
    if (res.ok) return res.json();
    const wait = Number(res.headers.get('retry-after')) || 30 * (i + 1);
    console.log('Wikipédia HTTP', res.status, '· esperando', wait, 's');
    await sleep(wait * 1000);
  }
  throw new Error('Wikipédia recusou os pedidos');
}
async function download(url, file) {
  for (let i = 0; i < 5; i++) {
    const res = await fetch(url, { headers: { 'User-Agent': UA } });
    if (res.ok) { fs.writeFileSync(file, Buffer.from(await res.arrayBuffer())); return true; }
    await sleep((Number(res.headers.get('retry-after')) || 10 * (i + 1)) * 1000);
  }
  return false;
}

(async () => {
  const brasileirao = {};
  (BRASILEIRAO.times || []).forEach((t) => { brasileirao[t.nome] = t.escudo; });
  const clubes = [...new Set(CARREIRAS.flatMap((c) => c[2]))];
  const out = {}, baixar = [], report = [];
  for (const c of clubes) {
    if (SO_NOME.has(c)) continue;
    const ja = ESCUDOS[c] || ESCUDOS[MESMO[c]];
    if (ja) out[c] = ja.img;
    else if (brasileirao[DO_BRASILEIRAO[c] || c]) out[c] = brasileirao[DO_BRASILEIRAO[c] || c];
    else if (fs.existsSync(path.join(OUT, 'cr-' + slug(c) + '.png'))) out[c] = '/escudos/cr-' + slug(c) + '.png';
    else baixar.push(c);
  }
  const titleOf = (n) => TITLE[n] || n;
  const pages = {};
  for (let i = 0; i < baixar.length; i += 50) {
    const group = baixar.slice(i, i + 50);
    const j = await api({ action: 'query', titles: group.map(titleOf).join('|'), prop: 'pageimages|description', piprop: 'thumbnail', pithumbsize: '300', pilicense: 'any', redirects: '1' });
    const redirect = {};
    [...(j.query.normalized || []), ...(j.query.redirects || [])].forEach((r) => { redirect[r.from] = r.to; });
    const byTitle = {};
    (j.query.pages || []).forEach((p) => { byTitle[p.title] = p; });
    group.forEach((n) => { let t = titleOf(n); for (let k = 0; k < 3 && redirect[t]; k++) t = redirect[t]; pages[n] = byTitle[t]; });
    await sleep(2000);
  }
  for (const n of baixar) {
    const p = pages[n];
    if (!p || p.missing || !p.thumbnail) { report.push('SEM ESCUDO: ' + n + (p ? ' (' + p.title + ')' : '')); continue; }
    if (!/football|soccer|sports club|multi-sports|club/i.test(p.description || '')) report.push('CONFERIR: ' + n + ' → ' + p.title + ' (' + (p.description || 'sem descrição') + ')');
    const file = 'cr-' + slug(n) + '.png';
    if (!await download(p.thumbnail.source, path.join(OUT, file))) { report.push('NÃO BAIXOU: ' + n); continue; }
    out[n] = '/escudos/' + file;
    await sleep(400);
  }
  fs.writeFileSync(path.join(ROOT, 'public', 'data', 'escudos-carreira.js'),
    '/* Gerado por scripts/fetch-escudos-carreira.js — escudo de cada clube da Carreira do jogador: clube: imagem */\n' +
    'window.ESCUDOS_CARREIRA = {\n' + Object.entries(out).sort(([a], [b]) => a.localeCompare(b, 'pt')).map(([k, v]) => '  ' + JSON.stringify(k) + ': ' + JSON.stringify(v)).join(',\n') + '\n};\n');
  console.log(report.join('\n') || 'tudo certo');
  console.log(Object.keys(out).length + ' de ' + clubes.length + ' clubes com escudo');
})();
