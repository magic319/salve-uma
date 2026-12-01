#!/usr/bin/env node
/*
 * Baixa as bandeiras (PNG, 320 px de largura) de todos os países de public/data/paises.js
 * para public/flags/<código>.png. As imagens vêm do flagcdn.com (domínio público).
 * Uso: node scripts/fetch-flags.js   (só baixa as que ainda não existem)
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'public', 'flags');
const ctx = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'public', 'data', 'paises.js'), 'utf8'), ctx);
const PAISES = ctx.window.PAISES;

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  let got = 0, skip = 0;
  for (const p of PAISES) {
    const file = path.join(OUT, p.code + '.png');
    if (fs.existsSync(file)) { skip++; continue; }
    const res = await fetch('https://flagcdn.com/w320/' + p.code + '.png');
    if (!res.ok) { console.log('falhou:', p.code, res.status); continue; }
    fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
    got++;
  }
  console.log('baixadas:', got, '· já existiam:', skip, '· total:', PAISES.length);
})();
