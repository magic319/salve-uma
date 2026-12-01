#!/usr/bin/env node
/*
 * Gera scripts/pontos-paises.json: para cada país de public/data/paises.js, até 8 cidades grandes e
 * espalhadas pelo território ([lat, lon]), usadas pelo fetch-ruas.js para procurar imagens de rua.
 * Fonte: GeoNames (cities15000.txt, licença CC BY 4.0), baixado e descompactado à mão:
 *   https://download.geonames.org/export/dump/cities15000.zip
 * Uso: node scripts/make-pontos.js caminho/para/cities15000.txt
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const file = process.argv[2];
if (!file) { console.error('Uso: node scripts/make-pontos.js caminho/para/cities15000.txt'); process.exit(1); }
const ctx = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'public', 'data', 'paises.js'), 'utf8'), ctx);
const codes = new Set(ctx.window.PAISES.map((p) => p.code));

// colunas do GeoNames: 4 lat, 5 lon, 7 código de feição (PPLC = capital), 8 país, 14 população
const byCountry = {};
fs.readFileSync(file, 'utf8').split('\n').forEach((line) => {
  const c = line.split('\t');
  if (c.length < 15) return;
  const iso = c[8].toLowerCase();
  if (!codes.has(iso)) return;
  (byCountry[iso] || (byCountry[iso] = [])).push({ lat: +c[4], lon: +c[5], pop: +c[14] || 0, cap: c[7] === 'PPLC' });
});

const dist = (a, b) => {
  const r = Math.PI / 180;
  const x = (b.lon - a.lon) * r * Math.cos((a.lat + b.lat) / 2 * r);
  const y = (b.lat - a.lat) * r;
  return Math.sqrt(x * x + y * y) * 6371;
};
const out = {};
for (const iso of codes) {
  const list = (byCountry[iso] || []).sort((a, b) => (b.cap - a.cap) || (b.pop - a.pop)).slice(0, 40);
  if (!list.length) continue;
  // começa pela capital (ou maior cidade) e vai pegando a cidade grande mais longe das já escolhidas
  const picked = [list[0]];
  while (picked.length < Math.min(8, list.length)) {
    let best = null, bestD = -1;
    for (const c of list) {
      if (picked.includes(c)) continue;
      const d = Math.min(...picked.map((p) => dist(p, c))) * Math.log10(10 + c.pop / 1e4);
      if (d > bestD) { bestD = d; best = c; }
    }
    picked.push(best);
  }
  out[iso] = picked.map((c) => [Math.round(c.lat * 1e4) / 1e4, Math.round(c.lon * 1e4) / 1e4]);
}
fs.writeFileSync(path.join(__dirname, 'pontos-paises.json'), JSON.stringify(out));
const missing = [...codes].filter((c) => !out[c]);
console.log(Object.keys(out).length, 'países com pontos' + (missing.length ? ' · sem cidade no GeoNames: ' + missing.join(', ') : ''));
