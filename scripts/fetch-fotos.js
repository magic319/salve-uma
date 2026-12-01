#!/usr/bin/env node
/*
 * Monta public/data/fotos.js para o "Onde é isso?": fotos de lugares de cada país, tiradas das
 * categorias "Quality images of <país>" (e "Featured pictures of <país>") do Wikimedia Commons.
 * Fica só com fotos de paisagem/rua: JPEG deitado, grande, com coordenada, e sem bicho, comida,
 * objeto, interior, museu, retrato etc. (pelo título e pelas categorias da foto).
 * O Commons limita pedidos (HTTP 429): o script vai devagar, espera o tempo que o servidor pedir e
 * guarda o resultado de cada país num cache (pasta temporária), então dá para rodar de novo e ele
 * continua de onde parou. Também reaproveita as fotos que já estão em public/data/fotos.js.
 *   node scripts/fetch-fotos.js              continua baixando os países que faltam
 *   node scripts/fetch-fotos.js --so-cache   só gera o fotos.js com o que já foi baixado
 *   node scripts/fetch-fotos.js 12 --novo    começa do zero
 * Uso: node scripts/fetch-fotos.js [máximo por país, padrão 12] [--novo] [--so-cache]
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const os = require('os');

const ROOT = path.join(__dirname, '..');
const PER = Number(process.argv[2]) || 12;
const API = 'https://commons.wikimedia.org/w/api.php';
const UA = 'Conteudinho/1.0 (geography quiz build script)';
const ctx = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'public', 'data', 'paises.js'), 'utf8'), ctx);
const PAISES = ctx.window.PAISES;

// países em que a categoria geral quase não tem fotos soltas
const EXTRA = { gb: ['Quality images of England', 'Quality images of Scotland', 'Quality images of Wales'] };
const CACHE = path.join(os.tmpdir(), 'conteudinho-fotos-cache.json');
const SO_CACHE = process.argv.includes('--so-cache');
const cache = process.argv.includes('--novo') ? {} : (() => { try { return JSON.parse(fs.readFileSync(CACHE, 'utf8')); } catch { return {}; } })();
// o que já está publicado em fotos.js conta como baixado (o cache da pasta temporária pode sumir)
if (!process.argv.includes('--novo')) {
  try {
    const c = { window: {} };
    vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'public', 'data', 'fotos.js'), 'utf8'), c);
    const by = {};
    (c.window.FOTOS || []).forEach((f) => { (by[f[0]] || (by[f[0]] = [])).push(f); });
    Object.entries(by).forEach(([code, list]) => { if (!cache[code] || cache[code].length < list.length) cache[code] = list; });
  } catch { /* ainda não existe */ }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let lastCall = 0;
async function api(params) {
  // POST: a lista de 50 arquivos não cabe numa URL
  const body = new URLSearchParams({ format: 'json', formatversion: '2', maxlag: '5', ...params });
  let last = '';
  for (let i = 0; i < 8; i++) {
    const wait = lastCall + 900 - Date.now(); // no máximo ~1 pedido por segundo
    if (wait > 0) await sleep(wait);
    lastCall = Date.now();
    try {
      const res = await fetch(API, { method: 'POST', headers: { 'User-Agent': UA, 'Content-Type': 'application/x-www-form-urlencoded' }, body });
      if (res.ok) {
        const j = await res.json();
        if (!j.error || j.error.code !== 'maxlag') return j;
        last = 'maxlag';
      } else last = 'HTTP ' + res.status;
      const ra = Number(res.headers.get('retry-after'));
      await sleep((ra > 0 ? ra : 20 * (i + 1)) * 1000);
      continue;
    } catch (e) { last = e.message; }
    await sleep(5000 * (i + 1));
  }
  throw new Error('API falhou (' + last + ')');
}

async function members(cat, type) {
  const out = [];
  let cont = {};
  do {
    const j = await api({ action: 'query', list: 'categorymembers', cmtitle: 'Category:' + cat, cmtype: type, cmlimit: '500', ...cont });
    out.push(...((j.query && j.query.categorymembers) || []).map((m) => m.title));
    cont = j.continue || null;
    await sleep(120);
  } while (cont && out.length < 1500);
  return out;
}

// subcategorias que costumam ter paisagem/rua
const GOOD_SUB = /(nature|landscape|beach|village|cit(y|ies)|town|street|mountain|architecture|lake|river|coast|island|by city|by region|by province|by prefecture|by state)/i;
const BAD = new RegExp([
  'fossil', 'f[oó]sil', 'trilobit', 'orthoceras', 'insect', 'butterfl', 'moth', 'beetle', 'dragonfl', 'damselfl', 'spider', 'bird', '\\baves\\b',
  'animal', 'mammal', 'reptil', 'lizard', 'snake', 'frog', 'fish', 'flower', '\\bflor', 'fleur', 'plant', 'orchid', 'mushroom', 'fung', 'lichen',
  'food', 'cuisine', 'dish', 'dessert', 'drink', 'portrait', 'people', 'women', '\\bmen\\b', '\\bman\\b', 'woman', 'child', 'girl', '\\bboy',
  'interior', 'inside', 'ceiling', 'museum', 'museo', 'mus[eé]e', 'exhibit', 'sculpture', 'statue', 'relief', 'stucco', 'zellij', 'mosaic',
  '\\btiles?\\b', 'pattern', 'ceramic', 'pottery', 'lamp', 'knocker', '\\bcoins?\\b', 'banknote', 'painting', '\\bicons?\\b', 'altar', 'organ\\b',
  'stained glass', 'vitral', 'detail', 'close-up', 'closeup', 'macro', 'night sky', 'milky way', 'logo', '\\bmaps?\\b', '\\bflags?\\b',
  'coat of arms', 'inscription', 'plaque', 'graffiti', 'automobile', '\\bcars?\\b', 'aircraft', 'airplane', 'airbus', 'boeing', 'helicopter',
  'wiki indaba', 'wikimania', 'conference', 'meetup', 'concert', 'festival', 'parade', 'sport', 'football', 'match', 'athlet', 'cyclist',
  'tomb', 'grave', 'cemetery', 'skull', 'bone', 'jewel', 'textile', 'costume', 'dress', 'shoe', 'weapon', 'manuscript', 'book', 'document'
].join('|'), 'i');

const stripHtml = (s) => String(s || '').replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#039;/g, "'").replace(/\s+/g, ' ').trim();
const seriesKey = (t) => t.replace(/^File:/, '').replace(/[\d_\-–.,()]+/g, ' ').trim().slice(0, 18).toLowerCase();

async function details(titles) {
  const pages = {};
  for (let i = 0; i < titles.length; i += 50) {
    let cont = {};
    do {
      const j = await api({
        action: 'query', titles: titles.slice(i, i + 50).join('|'), prop: 'imageinfo|categories|coordinates',
        iiprop: 'url|size|mime|extmetadata', iiurlwidth: '1280', iiextmetadatafilter: 'Artist|LicenseShortName',
        clshow: '!hidden', cllimit: 'max', colimit: 'max', ...cont
      });
      for (const p of (j.query && j.query.pages) || []) {
        const cur = pages[p.title] || (pages[p.title] = { title: p.title, cats: [] });
        if (p.imageinfo) cur.ii = p.imageinfo[0];
        if (p.categories) cur.cats.push(...p.categories.map((c) => c.title));
        if (p.coordinates) cur.coord = true;
      }
      cont = j.continue || null;
      await sleep(120);
    } while (cont);
  }
  return Object.values(pages);
}

function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

(async () => {
  const out = [];
  const report = [];
  for (const p of PAISES) {
    if (cache[p.code]) { out.push(...cache[p.code]); report.push(p.code + ':' + cache[p.code].length); continue; }
    if (SO_CACHE) continue;
    try { await country(p); } catch (e) { report.push(p.code + ':0'); console.log(p.code, 'falhou:', e.message); }
  }
  async function country(p) {
    const names = [p.en, p.en.replace(/^the /, '')].filter((v, i, a) => a.indexOf(v) === i);
    let files = [];
    for (const n of names) {
      for (const base of ['Quality images of ', 'Featured pictures of ']) {
        const cat = base + n;
        files.push(...await members(cat, 'file'));
        if (files.length < 150) {
          const subs = (await members(cat, 'subcat')).filter((s) => GOOD_SUB.test(s));
          for (const s of subs.slice(0, 12)) { files.push(...await members(s.replace(/^Category:/, ''), 'file')); if (files.length > 600) break; }
        }
      }
      if (files.length) break;
    }
    for (const cat of EXTRA[p.code] || []) files.push(...await members(cat.replace(/^Category:/, ''), 'file'));
    files = shuffle([...new Set(files)].filter((t) => /\.jpe?g$/i.test(t))).slice(0, 400);
    const info = files.length ? await details(files) : [];
    const ok = info.filter((f) => {
      const ii = f.ii;
      if (!ii || ii.mime !== 'image/jpeg' || !ii.thumburl || !f.coord) return false;
      const r = ii.width / ii.height;
      if (ii.width < 1600 || r < 1.25 || r > 2.6) return false;
      return !BAD.test(f.title + ' ' + f.cats.join(' '));
    });
    const picked = [];
    const seen = new Set();
    for (const f of shuffle(ok)) {
      const k = seriesKey(f.title);
      if (seen.has(k)) continue;
      seen.add(k);
      const md = f.ii.extmetadata || {};
      picked.push([p.code, f.ii.thumburl, stripHtml(md.Artist && md.Artist.value).slice(0, 80) || 'autor desconhecido', stripHtml(md.LicenseShortName && md.LicenseShortName.value), f.ii.descriptionurl]);
      if (picked.length >= PER) break;
    }
    out.push(...picked);
    cache[p.code] = picked;
    fs.writeFileSync(CACHE, JSON.stringify(cache));
    report.push(p.code + ':' + picked.length);
    process.stdout.write(p.code + ' ' + files.length + '→' + ok.length + '→' + picked.length + '\n');
  }
  const body = '/* Gerado por scripts/fetch-fotos.js — fotos do Wikimedia Commons: [país, url, autor, licença, página da foto] */\n' +
    'window.FOTOS = [\n' + out.map((r) => '  ' + JSON.stringify(r)).join(',\n') + '\n];\n';
  fs.writeFileSync(path.join(ROOT, 'public', 'data', 'fotos.js'), body);
  console.log('total:', out.length, 'fotos ·', report.filter((r) => !r.endsWith(':0')).length, 'países com foto');
})();
