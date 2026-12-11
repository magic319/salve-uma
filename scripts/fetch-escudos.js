#!/usr/bin/env node
/*
 * Baixa o escudo de cada time de public/data/futebol.js (TIMES e TIMES_DIFICEIS) a partir do artigo
 * do clube na Wikipédia em inglês e salva em public/escudos/<nome>.png, mais public/data/escudos.js.
 * (Escudos são marca dos clubes; o dono do site optou por usá-los.)
 * Uso: node scripts/fetch-escudos.js
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'public', 'escudos');
const UA = 'Conteudinho/1.0 (football quiz build script)';
const ctx = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'public', 'data', 'futebol.js'), 'utf8'), ctx);
const CLUBES = ctx.window.TIMES.concat(ctx.window.TIMES_DIFICEIS || []).map((t) => t[0]);

// artigo do clube na Wikipédia em inglês
const TITLE = {
  'Flamengo': 'CR Flamengo', 'Corinthians': 'Sport Club Corinthians Paulista', 'Palmeiras': 'Sociedade Esportiva Palmeiras', 'São Paulo': 'São Paulo FC',
  'Santos': 'Santos FC', 'Vasco': 'CR Vasco da Gama', 'Fluminense': 'Fluminense FC', 'Botafogo': 'Botafogo de Futebol e Regatas',
  'Grêmio': 'Grêmio Foot-Ball Porto Alegrense', 'Internacional': 'Sport Club Internacional', 'Cruzeiro': 'Cruzeiro Esporte Clube',
  'Atlético Mineiro': 'Clube Atlético Mineiro', 'Bahia': 'Esporte Clube Bahia', 'Athletico Paranaense': 'Club Athletico Paranaense',
  'Real Madrid': 'Real Madrid CF', 'Barcelona': 'FC Barcelona', 'Manchester United': 'Manchester United F.C.', 'Liverpool': 'Liverpool F.C.',
  'Manchester City': 'Manchester City F.C.', 'Chelsea': 'Chelsea F.C.', 'Arsenal': 'Arsenal F.C.', 'Bayern de Munique': 'FC Bayern Munich',
  'Juventus': 'Juventus FC', 'Milan': 'AC Milan', 'Inter de Milão': 'Inter Milan', 'Paris Saint-Germain': 'Paris Saint-Germain FC',
  'Boca Juniors': 'Boca Juniors', 'River Plate': 'Club Atlético River Plate', 'Benfica': 'S.L. Benfica', 'Porto': 'FC Porto', 'Ajax': 'AFC Ajax',
  'Sport': 'Sport Club do Recife', 'Fortaleza': 'Fortaleza Esporte Clube', 'Ceará': 'Ceará Sporting Club', 'Vitória': 'Esporte Clube Vitória',
  'Goiás': 'Goiás Esporte Clube', 'Coritiba': 'Coritiba Foot Ball Club', 'Red Bull Bragantino': 'Red Bull Bragantino',
  'Chapecoense': 'Associação Chapecoense de Futebol', 'Ponte Preta': 'Associação Atlética Ponte Preta', 'Guarani': 'Guarani FC',
  'Atlético de Madrid': 'Atlético Madrid', 'Sevilla': 'Sevilla FC', 'Borussia Dortmund': 'Borussia Dortmund', 'Tottenham': 'Tottenham Hotspur F.C.',
  'Napoli': 'SSC Napoli', 'Roma': 'AS Roma', 'Olympique de Marseille': 'Olympique de Marseille', 'PSV': 'PSV Eindhoven', 'Celtic': 'Celtic F.C.',
  'Al-Nassr': 'Al-Nassr FC', 'Inter Miami': 'Inter Miami CF', 'Independiente': 'Club Atlético Independiente', 'Peñarol': 'Peñarol',
  'Colo-Colo': 'Colo-Colo', 'Galatasaray': 'Galatasaray S.K. (football)', 'Sporting': 'Sporting CP',
  'Bangu': 'Bangu Atlético Clube', 'Portuguesa': 'Associação Portuguesa de Desportos', 'Paysandu': 'Paysandu Sport Club', 'Remo': 'Clube do Remo',
  'Náutico': 'Clube Náutico Capibaribe', 'Santa Cruz': 'Santa Cruz Futebol Clube', 'Juventude': 'Esporte Clube Juventude',
  'Criciúma': 'Criciúma Esporte Clube', 'Figueirense': 'Figueirense FC', 'Leicester City': 'Leicester City F.C.',
  'Nottingham Forest': 'Nottingham Forest F.C.', 'Aston Villa': 'Aston Villa F.C.', 'Steaua Bucareste': 'FCSB', 'Estrela Vermelha': 'Red Star Belgrade',
  'Olimpia': 'Club Olimpia', 'Once Caldas': 'Once Caldas', 'LDU': 'L.D.U. Quito', 'Vélez Sarsfield': 'Club Atlético Vélez Sarsfield',
  'Nacional': 'Club Nacional de Football',
  'América Mineiro': 'América Futebol Clube (MG)', 'Avaí': 'Avaí FC', 'Atlético Nacional': 'Atlético Nacional', 'Bayer Leverkusen': 'Bayer 04 Leverkusen',
  'Feyenoord': 'Feyenoord', 'Newcastle': 'Newcastle United F.C.', 'Al-Hilal': 'Al Hilal SFC', 'Racing': 'Racing Club de Avellaneda', 'Estudiantes': 'Estudiantes de La Plata',
};
const BRASIL = new Set(['Flamengo', 'Corinthians', 'Palmeiras', 'São Paulo', 'Santos', 'Vasco', 'Fluminense', 'Botafogo', 'Grêmio', 'Internacional', 'Cruzeiro', 'Atlético Mineiro', 'Bahia', 'Athletico Paranaense', 'Sport', 'Fortaleza', 'Ceará', 'Vitória', 'Goiás', 'Coritiba', 'Red Bull Bragantino', 'Chapecoense', 'Ponte Preta', 'Guarani', 'Bangu', 'Portuguesa', 'Paysandu', 'Remo', 'Náutico', 'Santa Cruz', 'Juventude', 'Criciúma', 'Figueirense', 'América Mineiro', 'Avaí']);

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
  fs.mkdirSync(OUT, { recursive: true });
  const titleOf = (n) => TITLE[n] || n;
  const pages = {};
  for (let i = 0; i < CLUBES.length; i += 50) {
    const group = CLUBES.slice(i, i + 50);
    const j = await api({ action: 'query', titles: group.map(titleOf).join('|'), prop: 'pageimages|description', piprop: 'thumbnail', pithumbsize: '300', pilicense: 'any', redirects: '1' });
    const redirect = {};
    [...(j.query.normalized || []), ...(j.query.redirects || [])].forEach((r) => { redirect[r.from] = r.to; });
    const byTitle = {};
    (j.query.pages || []).forEach((p) => { byTitle[p.title] = p; });
    group.forEach((n) => { let t = titleOf(n); for (let k = 0; k < 3 && redirect[t]; k++) t = redirect[t]; pages[n] = byTitle[t]; });
    await sleep(2000);
  }
  const out = {};
  const report = [];
  for (const n of CLUBES) {
    const p = pages[n];
    if (!p || p.missing || !p.thumbnail) { report.push('SEM ESCUDO: ' + n + (p ? ' (' + p.title + ')' : '')); continue; }
    if (!/football|soccer|sports club|multi-sports|club/i.test(p.description || '')) report.push('CONFERIR: ' + n + ' → ' + p.title + ' (' + (p.description || 'sem descrição') + ')');
    const file = slug(n) + '.png';
    const src = p.thumbnail.source;
    const ok = fs.existsSync(path.join(OUT, file)) || await download(src, path.join(OUT, file));
    if (!ok) { report.push('NÃO BAIXOU: ' + n); continue; }
    out[n] = { img: '/escudos/' + file, br: BRASIL.has(n) };
    await sleep(400);
  }
  fs.writeFileSync(path.join(ROOT, 'public', 'data', 'escudos.js'),
    '/* Gerado por scripts/fetch-escudos.js — escudos dos clubes (Wikipédia em inglês): nome: { img, br (clube brasileiro) } */\n' +
    'window.ESCUDOS = {\n' + Object.entries(out).map(([k, v]) => '  ' + JSON.stringify(k) + ': ' + JSON.stringify(v)).join(',\n') + '\n};\n');
  console.log(report.join('\n') || 'tudo certo');
  console.log(Object.keys(out).length + ' de ' + CLUBES.length + ' clubes com escudo');
})();
