#!/usr/bin/env node
/*
 * Monta public/data/ruas.js para o "Onde é isso?": imagens de rua do Mapillary (CC BY-SA 4.0) perto
 * de cidades espalhadas por cada país (scripts/pontos-paises.json, gerado pelo make-pontos.js).
 * Prefere imagens 360° e de câmera boa (largura >= 1920), tiradas de 2015 para cá, com pelo menos
 * 500 m entre uma e outra. Continua de onde parou: países que já estão em ruas.js não são refeitos.
 * Precisa da chave do Mapillary em MAPILLARY_TOKEN (arquivo .env na raiz ou variável de ambiente).
 * Com --360, procura só imagens 360° (panorama, que giram livremente) para os países que ainda têm
 * poucas. O jogo só usa panoramas; ao final o arquivo fica só com eles.
 * Uso: node scripts/fetch-ruas.js [imagens por país, padrão 10] [--novo] [--360]
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
try { process.loadEnvFile(path.join(ROOT, '.env')); } catch { /* sem .env: usa a variável de ambiente */ }
const TOKEN = process.env.MAPILLARY_TOKEN;
if (!TOKEN) { console.error('Falta MAPILLARY_TOKEN (.env ou variável de ambiente).'); process.exit(1); }
const PER = Number(process.argv[2]) || 10;
const ONLY_360 = process.argv.includes('--360');
const OUT = path.join(ROOT, 'public', 'data', 'ruas.js');
const PONTOS = JSON.parse(fs.readFileSync(path.join(__dirname, 'pontos-paises.json'), 'utf8'));

const done = {};
if (!process.argv.includes('--novo')) {
  try {
    const c = { window: {} };
    vm.runInNewContext(fs.readFileSync(OUT, 'utf8'), c);
    (c.window.RUAS || []).forEach((r) => { (done[r[0]] || (done[r[0]] = [])).push(r); });
  } catch { /* ainda não existe */ }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function search(lat, lon, d, pano) {
  const bbox = [lon - d, lat - d, lon + d, lat + d].map((x) => x.toFixed(5)).join(',');
  const url = 'https://graph.mapillary.com/images?fields=id,is_pano,captured_at,width,computed_geometry&bbox=' + bbox +
    (pano ? '&is_pano=true&limit=5' : '&limit=100');
  for (let i = 0; i < 5; i++) {
    try {
      const res = await fetch(url, { headers: { Authorization: 'OAuth ' + TOKEN } });
      const j = await res.json().catch(() => ({}));
      if (res.ok) return j.data || [];
      // área com imagem demais para o filtro: sem panorama aqui (ou tenta uma área menor, nas comuns)
      if (res.status === 500 && j.error && /smaller bbox/i.test(j.error.message || '')) return pano ? [] : search(lat, lon, d / 2);
      if (res.status === 401 || res.status === 403) throw new Error('chave recusada (HTTP ' + res.status + ')');
    } catch (e) { if (/chave/.test(e.message)) throw e; }
    await sleep(2000 * (i + 1));
  }
  return [];
}
const km = (a, b) => {
  const r = Math.PI / 180;
  const x = (b[1] - a[1]) * r * Math.cos((a[0] + b[0]) / 2 * r);
  const y = (b[0] - a[0]) * r;
  return Math.sqrt(x * x + y * y) * 6371;
};

async function country(code) {
  const anchors = PONTOS[code] || [];
  const picked = [];
  const perAnchor = Math.ceil(PER / Math.max(1, anchors.length)) + 1;
  for (let round = 0; round < 3 && picked.length < PER; round++) {
    for (const [lat, lon] of anchors) {
      if (picked.length >= PER) break;
      if (picked.filter((p) => p.anchor === lat + ',' + lon).length >= perAnchor) continue;
      // um ponto aleatório a até ~3 km do centro da cidade (na 1ª volta, mais perto do centro)
      const spread = round === 0 ? 0.012 : 0.03;
      const cLat = lat + (Math.random() - 0.5) * spread * 2;
      const cLon = lon + (Math.random() - 0.5) * spread * 2;
      const found = (await search(cLat, cLon, 0.004)).filter((x) => x.computed_geometry &&
        new Date(x.captured_at).getFullYear() >= 2015 && (x.is_pano || x.width >= 1920));
      if (!found.length) continue;
      const best = found.sort((a, b) => (b.is_pano - a.is_pano) || (b.captured_at - a.captured_at)).slice(0, 8);
      const pick = best[Math.floor(Math.random() * best.length)];
      const pos = [pick.computed_geometry.coordinates[1], pick.computed_geometry.coordinates[0]];
      if (picked.some((p) => km(p.pos, pos) < 0.5)) continue;
      picked.push({ id: pick.id, pano: pick.is_pano ? 1 : 0, pos, anchor: lat + ',' + lon });
    }
  }
  return picked.map((p) => [code, p.id, p.pano]);
}

// só panoramas: vários pontos em volta de cada cidade, com pelo menos 300 m entre um e outro
async function panoramas(code) {
  const anchors = PONTOS[code] || [];
  const picked = [];
  const perAnchor = Math.ceil(PER / Math.max(1, anchors.length)) + 1;
  for (let round = 0; round < 4 && picked.length < PER; round++) {
    for (const [lat, lon] of anchors) {
      if (picked.length >= PER) break;
      if (picked.filter((p) => p.anchor === lat + ',' + lon).length >= perAnchor) continue;
      const spread = [0.015, 0.03, 0.06, 0.1][round];
      const found = (await search(lat + (Math.random() - 0.5) * spread * 2, lon + (Math.random() - 0.5) * spread * 2, 0.01, true))
        .filter((x) => x.is_pano && x.computed_geometry && new Date(x.captured_at).getFullYear() >= 2014);
      if (!found.length) continue;
      const pick = found[Math.floor(Math.random() * found.length)];
      const pos = [pick.computed_geometry.coordinates[1], pick.computed_geometry.coordinates[0]];
      if (picked.some((p) => km(p.pos, pos) < 0.3)) continue;
      picked.push({ id: pick.id, pos, anchor: lat + ',' + lon });
    }
  }
  const old = done[code] || [];
  const ids = new Set(picked.map((p) => p.id));
  const keepPano = old.filter((r) => r[2] && !ids.has(r[1]));
  return picked.map((p) => [code, p.id, 1]).concat(keepPano).slice(0, PER);
}

function write() {
  const rows = Object.values(done).flat().filter((r) => !ONLY_360 || r[2]);
  fs.writeFileSync(OUT, '/* Gerado por scripts/fetch-ruas.js — imagens de rua do Mapillary (CC BY-SA 4.0): [país, id da imagem, 360°] */\n' +
    'window.RUAS = [\n' + rows.map((r) => '  ' + JSON.stringify(r)).join(',\n') + '\n];\n');
  return rows.length;
}

(async () => {
  const todo = Object.keys(PONTOS).filter((c) => ONLY_360
    ? (done[c] || []).filter((r) => r[2]).length < Math.ceil(PER / 2)
    : !done[c] || done[c].length < Math.min(PER, 3));
  console.log('países a buscar:', todo.length, '· já prontos:', Object.keys(done).length);
  // 4 países por vez; o arquivo é salvo a cada país, então dá para parar e continuar depois
  let next = 0;
  async function worker() {
    while (next < todo.length) {
      const code = todo[next++];
      try {
        const rows = ONLY_360 ? await panoramas(code) : await country(code);
        if (rows.length) done[code] = rows;
        const total = write();
        console.log(code, rows.length, '(' + rows.filter((r) => r[2]).length + ' em 360°) · total', total);
      } catch (e) {
        console.log(code, 'falhou:', e.message);
        if (/chave/.test(e.message)) process.exit(1);
      }
    }
  }
  await Promise.all([worker(), worker(), worker(), worker(), worker(), worker()]);
  console.log('pronto:', Object.keys(done).length, 'países ·', write(), 'imagens');
})();
