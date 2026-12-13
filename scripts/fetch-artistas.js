/*
 * Quem é o artista?: a foto de cada artista das músicas do site (shared/game.js), pela API pública do Deezer.
 * Usa o id da faixa que já está em public/covers.js: a faixa diz quem é o artista principal e a foto dele.
 * Grava public/data/artistas.js:  { n: nome no Deezer, a: outros nomes que valem, img: hash da foto, br, k: músicas no site }
 *   node scripts/fetch-artistas.js
 * Artista sem foto no Deezer fica de fora (aparece no fim).
 * Bandas, grupos e duplas (scripts/artistas-grupos.json) também ficam de fora: o jogo é de artista solo.
 */
const fs = require('fs');
const path = require('path');
const Game = require('../shared/game');

const OUT = path.join(__dirname, '..', 'public', 'data', 'artistas.js');
const COVERS = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'public', 'covers.js'), 'utf8').match(/=\s*(\{[\s\S]*\});?\s*$/)[1]);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const SEM_FOTO = /^(|d41d8cd98f00b204e9800998ecf8427e)$/;
const GRUPOS = new Set(JSON.parse(fs.readFileSync(path.join(__dirname, 'artistas-grupos.json'), 'utf8')).map((n) => n.trim().toLowerCase()));
const grupo = (x) => [x.n].concat(x.a).some((n) => GRUPOS.has(n.trim().toLowerCase()));
// o nome do artista quando o do site traz a banda junto
const RENOMEAR = { 'Bob Marley & The Wailers': 'Bob Marley' };

async function getJson(url) {
  for (let k = 0; k < 3; k++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(12000) });
      if (r.ok) { const j = await r.json(); if (!j.error) return j; if (j.error.code !== 4) return null; } // 4 = muitas requisições
    } catch { /* tenta de novo */ }
    await sleep(2000);
  }
  return null;
}
// outros jeitos de escrever o nome que o chat usa: "&" vira "e", sem "MC"/"DJ"/"The", sem "Banda"/"Grupo"
// nome com parceria ("A feat. B", "A & B" quando o Deezer diz que o artista é só A) não vira apelido
const PARCERIA = /\s(feat\.?|ft\.?|part\.?|com|x|&|e)\s|,/i;
const parceria = (doSite, nome) => PARCERIA.test(doSite) && doSite.toLowerCase() !== nome.toLowerCase();
function apelidos(nome, doSite) {
  const out = new Set([doSite]);
  if (parceria(doSite, nome)) out.delete(doSite);
  for (const n of parceria(doSite, nome) ? [nome] : [nome, doSite]) {
    if (/&/.test(n)) { out.add(n.replace(/\s*&\s*/g, ' e ')); }
    const sem = n.replace(/^(MC|Mc|DJ|Dj|The|Banda|Grupo|Os|As)\s+/, '');
    if (sem !== n && sem.length >= 4) out.add(sem);
    const semMcs = n.replace(/\s+MC'?s$/i, '');
    if (semMcs !== n) out.add(semMcs);
  }
  out.delete(nome);
  return [...out].filter(Boolean);
}

(async () => {
  // a 1ª música de cada artista do site que tem faixa no Deezer
  const porArtista = new Map();
  for (const s of Game.SONGS) {
    const c = COVERS[s.id];
    if (!Array.isArray(c) || !c[1]) continue;
    const e = porArtista.get(s.artist) || { faixa: c[1], br: s.origin === 'br', k: 0 };
    e.k++;
    porArtista.set(s.artist, e);
  }
  console.log('artistas do site com faixa no Deezer:', porArtista.size);
  const porId = new Map(), semFoto = [];
  let n = 0;
  for (const [doSite, e] of porArtista) {
    const t = await getJson('https://api.deezer.com/track/' + e.faixa);
    const a = t && t.artist;
    const md5 = a && String(a.md5_image || ((a.picture_small || '').match(/artist\/([0-9a-f]*)\//) || [])[1] || '');
    if (!a || SEM_FOTO.test(md5)) { semFoto.push(doSite); }
    else {
      // o nome que aparece: o do site, quando é de um artista só (o Deezer às vezes escreve diferente: "Bamdamel")
      const nome = parceria(doSite, a.name) ? a.name : doSite;
      const x = porId.get(a.id) || { n: nome, a: [], img: md5, br: e.br, k: 0 };
      if (!parceria(doSite, a.name) && x.n !== doSite && x.n === a.name) { x.a.push(x.n); x.n = doSite; }
      x.k += e.k;
      for (const ap of apelidos(a.name, doSite).concat(a.name)) if (ap !== x.n && !x.a.includes(ap)) x.a.push(ap);
      porId.set(a.id, x);
    }
    if (++n % 50 === 0) console.log('…', n);
    await sleep(160);
  }
  for (const x of porId.values()) if (RENOMEAR[x.n]) { x.a = [x.n].concat(x.a.filter((a) => a !== RENOMEAR[x.n])); x.n = RENOMEAR[x.n]; }
  const lista = [...porId.values()].filter((x) => !grupo(x)).sort((x, y) => x.n.localeCompare(y.n, 'pt'));
  const linhas = lista.map((x) => '  ' + JSON.stringify(x)).join(',\n');
  fs.writeFileSync(OUT, '// Gerado por scripts/fetch-artistas.js (fotos do Deezer). { n: nome, a: outros nomes, img: hash da foto, br, k: músicas no site }\nwindow.ARTISTAS = [\n' + linhas + '\n];\n');
  console.log('gravados:', lista.length, '| sem foto:', semFoto.length, semFoto.slice(0, 30));
})();
