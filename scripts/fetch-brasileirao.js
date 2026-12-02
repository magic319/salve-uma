#!/usr/bin/env node
/*
 * Futebol brasileiro atual pela API-Football (plano grátis: 100 consultas por dia).
 * 1) times das Séries A e B (lista de 2024, a última liberada no grátis): 2 consultas;
 * 2) elenco ATUAL de cada time (/players/squads não pede temporada): 1 consulta por time;
 * 3) baixa escudos (public/escudos/br-*.png) e fotos dos jogadores (public/jogadores/<id>.png);
 *    imagens não contam nas consultas.
 * Gera public/data/brasileirao.js. Para antes de 90 consultas no dia e continua de onde parou
 * (cache em scripts/.brasileirao-cache.json, fora do git). Precisa de APIFOOTBALL_KEY no .env.
 * Uso: node scripts/fetch-brasileirao.js
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
try { process.loadEnvFile(path.join(ROOT, '.env')); } catch { /* sem .env */ }
const KEY = process.env.APIFOOTBALL_KEY;
if (!KEY) { console.error('Falta APIFOOTBALL_KEY no .env'); process.exit(1); }
const API = 'https://v3.football.api-sports.io';
const H = { 'x-apisports-key': KEY };
const CACHE = path.join(__dirname, '.brasileirao-cache.json');
const LIMITE = 90;
const LIGAS = [[71, 'A'], [72, 'B']];
const SEASON = 2024;

// nome popular e apelidos de cada estádio (a API usa o nome oficial); chave = id do estádio na API
const ESTADIO = {
  'Casa de Apostas Arena Fonte Nova': ['Arena Fonte Nova', ['Fonte Nova']],
  'Estádio José Pinheiro Borda': ['Beira-Rio', ['Beira Rio', 'Jose Pinheiro Borda']],
  'Estádio Olímpico Nilton Santos': ['Nilton Santos', ['Engenhao', 'Estadio Nilton Santos']],
  'Allianz Parque': ['Allianz Parque', ['Allianz']],
  'Estadio Jornalista Mário Filho (Maracanã)': ['Maracanã', ['Mario Filho']],
  'MorumBIS': ['Morumbi', ['MorumBIS', 'Cicero Pompeu de Toledo']],
  'Arena do Grêmio': ['Arena do Grêmio', []],
  'Neo Química Arena': ['Neo Química Arena', ['Itaquera', 'Arena Corinthians', 'Arena de Itaquera']],
  'Estádio São Januário': ['São Januário', []],
  'Ligga Arena': ['Arena da Baixada', ['Ligga Arena', 'Baixada', 'Joaquim Americo']],
  'Estádio Governador Magalhães Pinto': ['Mineirão', ['Magalhaes Pinto']],
  'Estádio Manoel Barradas': ['Barradão', ['Manoel Barradas']],
  'Estádio Heriberto Hülse': ['Heriberto Hülse', []],
  'Estádio Antônio Accioly': ['Antônio Accioly', []],
  'Estádio Alfredo Jaconi': ['Alfredo Jaconi', ['Jaconi']],
  'Estádio Governador Plácido Aderaldo Castelo': ['Castelão', ['Placido Aderaldo Castelo', 'Arena Castelao']],
  'Estádio Nabi Abi Chedid': ['Nabi Abi Chedid', ['Nabizao']],
  'Arena MRV': ['Arena MRV', ['MRV']],
  'Arena Pantanal': ['Arena Pantanal', []],
  'Estádio Adelmar da Costa Carvalho': ['Ilha do Retiro', ['Adelmar da Costa Carvalho']],
  'Estádio Raimundo Sampaio': ['Independência', ['Raimundo Sampaio']],
  'Estádio Urbano Caldeira': ['Vila Belmiro', ['Vila', 'Urbano Caldeira']],
  'Arena Condá': ['Arena Condá', ['Conda']],
  'Estádio Brinco de Ouro da Princesa': ['Brinco de Ouro', ['Brinco de Ouro da Princesa']],
  'Estádio Moisés Lucarelli': ['Moisés Lucarelli', ['Majestoso']],
  'Estádio Onésio Brasileiro Alvarenga': ['Estádio OBA', ['OBA', 'Onesio Brasileiro Alvarenga']],
  'Estádio Aderbal Ramos da Silva': ['Ressacada', ['Aderbal Ramos da Silva']],
  'Estádio Rei Pelé': ['Rei Pelé', ['Trapichao']],
  'Estádio Major Antônio Couto Pereira': ['Couto Pereira', ['Major Antonio Couto Pereira']],
  'Estádio Leônidas Sodré de Castro': ['Curuzu', ['Leonidas Sodre de Castro']],
  'Estádio de Hailé Pinheiro': ['Serrinha', ['Haile Pinheiro']],
  'Estádio Augusto Bauer': ['Augusto Bauer', []],
  'Estádio Germano Krüger': ['Germano Krüger', []],
  'Estádio Santa Cruz': ['Estádio Santa Cruz', ['Santa Cruz']],
  'Estádio Municipal Dr. Novelli Júnior': ['Novelli Júnior', ['Novelli Junior', 'Novelli']],
  'Estádio Dr. Jorge Ismael de Biasi': ['Jorjão', ['Jorge Ismael de Biasi']],
  'Estádio José Maria de Campos Maia': ['Maião', ['Jose Maria de Campos Maia']],
  'Arena da Amazônia': ['Arena da Amazônia', ['Arena Amazonia']]
};

const cache = (() => { try { return JSON.parse(fs.readFileSync(CACHE, 'utf8')); } catch { return { ligas: {}, elencos: {} }; } })();
const saveCache = () => fs.writeFileSync(CACHE, JSON.stringify(cache));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const slug = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// o saldo é lido uma vez no começo (a consulta de status também conta no limite por minuto)
// e depois contado aqui mesmo
async function usadas() {
  for (let i = 0; i < 3; i++) {
    try { const j = await (await fetch(API + '/status', { headers: H })).json(); if (j.response && j.response.requests) return j.response.requests.current; } catch { /* tenta de novo */ }
    await sleep(15000);
  }
  return null;
}
let contadas = null;
async function api(pathq) {
  if (contadas === null) { contadas = await usadas(); if (contadas === null) throw new Error('não deu para ler o saldo de consultas'); }
  if (contadas >= LIMITE) throw new Error('limite');
  contadas++;
  const r = await fetch(API + pathq, { headers: H });
  const j = await r.json();
  const errs = j.errors && Object.keys(j.errors).length ? JSON.stringify(j.errors) : '';
  if (errs) throw new Error(errs);
  await sleep(6500); // o grátis aceita ~10 por minuto
  return j.response;
}
// largura de um PNG/JPEG (para reconhecer o ícone genérico de 150x150 da API)
function largura(file) {
  const b = fs.readFileSync(file);
  if (b[0] === 0x89) return b.readUInt32BE(16);
  let i = 2;
  while (i < b.length) {
    if (b[i] !== 0xFF) { i++; continue; }
    const m = b[i + 1];
    if (m >= 0xC0 && m <= 0xC3) return b.readUInt16BE(i + 7);
    i += 2 + b.readUInt16BE(i + 2);
  }
  return 0;
}
// artigo do estádio na Wikipédia em inglês, para os que vêm sem foto da API
const WIKI = { 'Allianz Parque': 'Allianz Parque', 'Arena MRV': 'Arena MRV', 'Estádio Onésio Brasileiro Alvarenga': 'Estádio Onésio Brasileiro Alvarenga', 'Estádio de Hailé Pinheiro': 'Estádio Hailé Pinheiro', 'Estádio Dr. Jorge Ismael de Biasi': 'Estádio Doutor Jorge Ismael de Biasi' };
async function fotoWiki(oficial, file) {
  const title = WIKI[oficial] || oficial;
  const q = new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', titles: title, prop: 'pageimages', piprop: 'thumbnail', pithumbsize: '800', redirects: '1' });
  try {
    const j = await (await fetch('https://en.wikipedia.org/w/api.php?' + q, { headers: { 'User-Agent': 'Conteudinho/1.0 (football quiz build script)' } })).json();
    const p = (j.query && j.query.pages || [])[0];
    if (!p || !p.thumbnail) return false;
    const r = await fetch(p.thumbnail.source, { headers: { 'User-Agent': 'Conteudinho/1.0 (football quiz build script)' } });
    if (!r.ok) return false;
    fs.writeFileSync(file, Buffer.from(await r.arrayBuffer()));
    return true;
  } catch { return false; }
}

async function download(url, file) {
  if (fs.existsSync(file)) return true;
  for (let i = 0; i < 3; i++) {
    try { const r = await fetch(url); if (r.ok) { fs.writeFileSync(file, Buffer.from(await r.arrayBuffer())); return true; } } catch { /* tenta de novo */ }
    await sleep(2000);
  }
  return false;
}

(async () => {
  let parou = false;
  try {
    for (const [id, serie] of LIGAS) {
      if (cache.ligas[serie] && cache.ligas[serie][0] && cache.ligas[serie][0].venue !== undefined) continue;
      const resp = await api('/teams?league=' + id + '&season=' + SEASON);
      cache.ligas[serie] = resp.map((t) => ({ id: t.team.id, name: t.team.name, logo: t.team.logo, venue: t.venue && t.venue.id ? { id: t.venue.id, name: t.venue.name, city: t.venue.city, capacity: t.venue.capacity, image: t.venue.image } : null }));
      saveCache();
      console.log('Série', serie + ':', resp.length, 'times');
    }
    const times = [...(cache.ligas.A || []), ...(cache.ligas.B || [])];
    for (const t of times) {
      if (cache.elencos[t.id]) continue;
      const resp = await api('/players/squads?team=' + t.id);
      cache.elencos[t.id] = (resp[0] && resp[0].players) || [];
      saveCache();
      console.log(t.name + ':', cache.elencos[t.id].length, 'jogadores');
    }
  } catch (e) {
    parou = true;
    console.log(e.message === 'limite' ? 'Parei antes de ' + LIMITE + ' consultas hoje. Rode de novo amanhã para continuar.' : 'Erro da API: ' + e.message);
  }

  // imagens e arquivo de dados com o que já tem
  fs.mkdirSync(path.join(ROOT, 'public', 'escudos'), { recursive: true });
  fs.mkdirSync(path.join(ROOT, 'public', 'jogadores'), { recursive: true });
  const out = { times: [], jogadores: [], estadios: [] };
  fs.mkdirSync(path.join(ROOT, 'public', 'estadios'), { recursive: true });
  const estadios = new Map();
  for (const [serie] of LIGAS.map(([, s]) => [s])) {
    for (const t of cache.ligas[serie] || []) {
      const logo = 'br-' + slug(t.name) + '.png';
      const okLogo = await download(t.logo, path.join(ROOT, 'public', 'escudos', logo));
      const elenco = cache.elencos[t.id];
      out.times.push({ id: t.id, nome: t.name, serie, escudo: okLogo ? '/escudos/' + logo : null, temElenco: !!elenco });
      // estádio (sem repetir os que dois times dividem)
      const v = t.venue;
      if (v && v.image) {
        if (!estadios.has(v.id)) {
          let file = v.id + path.extname(new URL(v.image).pathname || '.png');
          let ok = await download(v.image, path.join(ROOT, 'public', 'estadios', file));
          // a API manda um ícone genérico quando não tem foto: tenta a Wikipédia
          if (ok && largura(path.join(ROOT, 'public', 'estadios', file)) < 300) {
            fs.unlinkSync(path.join(ROOT, 'public', 'estadios', file));
            file = v.id + '-wiki.jpg';
            ok = fs.existsSync(path.join(ROOT, 'public', 'estadios', file)) || await fotoWiki(v.name, path.join(ROOT, 'public', 'estadios', file));
            if (!ok) console.log('Sem foto do estádio:', v.name);
          }
          if (ok) {
            const [nome, alt] = ESTADIO[v.name] || [v.name.replace(/^Est[aá]dio\s+/, ''), []];
            estadios.set(v.id, { id: v.id, nome, oficial: v.name, alt: alt.concat(v.name), cidade: v.city, capacidade: v.capacity, times: [t.name], foto: '/estadios/' + file });
          }
        } else estadios.get(v.id).times.push(t.name);
      }
      for (const p of elenco || []) {
        // time principal: 19 anos ou mais e camisa até 35
        if (!p.photo || !(p.age >= 19) || !(p.number >= 1 && p.number <= 35)) continue;
        const file = p.id + '.png';
        if (!await download(p.photo, path.join(ROOT, 'public', 'jogadores', file))) continue;
        out.jogadores.push({ id: p.id, nome: p.name, idade: p.age, numero: p.number, posicao: p.position, time: t.name, foto: '/jogadores/' + file });
      }
    }
  }
  out.estadios = [...estadios.values()];
  // jogador sem foto: a API manda uma silhueta genérica, sempre a mesma imagem. Imagem repetida
  // em 5 ou mais jogadores é a silhueta: esses jogadores saem do jogo e o arquivo é apagado.
  const hash = (f) => require('crypto').createHash('md5').update(fs.readFileSync(path.join(ROOT, 'public', f))).digest('hex');
  const porHash = {};
  out.jogadores.forEach((p) => { p.h = hash(p.foto); (porHash[p.h] = porHash[p.h] || []).push(p); });
  const silhueta = new Set(Object.keys(porHash).filter((h) => porHash[h].length >= 5));
  const semFoto = out.jogadores.filter((p) => silhueta.has(p.h));
  semFoto.forEach((p) => { try { fs.unlinkSync(path.join(ROOT, 'public', p.foto)); } catch { /* já apagado */ } });
  out.jogadores = out.jogadores.filter((p) => !silhueta.has(p.h));
  out.jogadores.forEach((p) => { delete p.h; });
  if (semFoto.length) console.log('Sem foto (silhueta da API), fora do jogo:', semFoto.length);
  fs.writeFileSync(path.join(ROOT, 'public', 'data', 'brasileirao.js'),
    '/* Gerado por scripts/fetch-brasileirao.js — API-Football: times das Séries A e B e elencos atuais */\n' +
    'window.BRASILEIRAO = ' + JSON.stringify(out, null, 0).replace(/\},\{/g, '},\n  {') + ';\n');
  const comElenco = out.times.filter((t) => t.temElenco).length;
  console.log('\nTimes:', out.times.length, '· estádios:', out.estadios.length, '(' + comElenco + ' com elenco) · jogadores com foto:', out.jogadores.length, '· consultas usadas hoje:', await usadas());
  if (parou) console.log('Faltam elencos: rode o script de novo amanhã.');
})();
