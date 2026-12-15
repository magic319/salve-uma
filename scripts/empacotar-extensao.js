// Monta public/conteudinho-som.zip (a extensão "Conteudinho: som da sala" para o dono da Copa das Músicas baixar).
// Antes, copia o public/copa-som-worker.js para dentro da extensão (o envio do som é o mesmo da janela do som).
// Uso: node scripts/empacotar-extensao.js
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const RAIZ = path.join(__dirname, '..');
const EXT = path.join(RAIZ, 'extensao-som');
const SAIDA = path.join(RAIZ, 'public', 'conteudinho-som.zip');
const PASTA = 'conteudinho-som/'; // ao descompactar, sai uma pasta com este nome

fs.copyFileSync(path.join(RAIZ, 'public', 'copa-som-worker.js'), path.join(EXT, 'som-worker.js'));

const arquivos = [];
(function listar(dir, rel) {
  for (const n of fs.readdirSync(dir).sort()) {
    const p = path.join(dir, n);
    if (fs.statSync(p).isDirectory()) listar(p, rel + n + '/');
    else arquivos.push({ nome: PASTA + rel + n, dados: fs.readFileSync(p) });
  }
})(EXT, '');

const TAB = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
const crc32 = (b) => { let c = -1; for (const x of b) c = TAB[(c ^ x) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };

// zip simples (deflate), data fixa para o arquivo não mudar se nada mudou
const partes = [], central = [];
let pos = 0;
const DOS_HORA = 0, DOS_DATA = ((2026 - 1980) << 9) | (1 << 5) | 1;
for (const a of arquivos) {
  const nome = Buffer.from(a.nome, 'utf8');
  const comp = zlib.deflateRawSync(a.dados, { level: 9 });
  const crc = crc32(a.dados);
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x0800, 6); local.writeUInt16LE(8, 8);
  local.writeUInt16LE(DOS_HORA, 10); local.writeUInt16LE(DOS_DATA, 12); local.writeUInt32LE(crc, 14);
  local.writeUInt32LE(comp.length, 18); local.writeUInt32LE(a.dados.length, 22); local.writeUInt16LE(nome.length, 26); local.writeUInt16LE(0, 28);
  partes.push(local, nome, comp);
  const cd = Buffer.alloc(46);
  cd.writeUInt32LE(0x02014b50, 0); cd.writeUInt16LE(20, 4); cd.writeUInt16LE(20, 6); cd.writeUInt16LE(0x0800, 8); cd.writeUInt16LE(8, 10);
  cd.writeUInt16LE(DOS_HORA, 12); cd.writeUInt16LE(DOS_DATA, 14); cd.writeUInt32LE(crc, 16); cd.writeUInt32LE(comp.length, 20);
  cd.writeUInt32LE(a.dados.length, 24); cd.writeUInt16LE(nome.length, 28); cd.writeUInt32LE(pos, 42);
  central.push(cd, nome);
  pos += local.length + nome.length + comp.length;
}
const cdBuf = Buffer.concat(central);
const fim = Buffer.alloc(22);
fim.writeUInt32LE(0x06054b50, 0); fim.writeUInt16LE(arquivos.length, 8); fim.writeUInt16LE(arquivos.length, 10);
fim.writeUInt32LE(cdBuf.length, 12); fim.writeUInt32LE(pos, 16);
fs.writeFileSync(SAIDA, Buffer.concat([...partes, cdBuf, fim]));
console.log('ok:', path.relative(RAIZ, SAIDA), arquivos.length, 'arquivos,', fs.statSync(SAIDA).size, 'bytes');
