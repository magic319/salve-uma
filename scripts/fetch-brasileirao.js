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
      if (cache.ligas[serie]) continue;
      const resp = await api('/teams?league=' + id + '&season=' + SEASON);
      cache.ligas[serie] = resp.map((t) => ({ id: t.team.id, name: t.team.name, logo: t.team.logo }));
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
  const out = { times: [], jogadores: [] };
  for (const [serie] of LIGAS.map(([, s]) => [s])) {
    for (const t of cache.ligas[serie] || []) {
      const logo = 'br-' + slug(t.name) + '.png';
      const okLogo = await download(t.logo, path.join(ROOT, 'public', 'escudos', logo));
      const elenco = cache.elencos[t.id];
      out.times.push({ id: t.id, nome: t.name, serie, escudo: okLogo ? '/escudos/' + logo : null, temElenco: !!elenco });
      for (const p of elenco || []) {
        // time principal: 19 anos ou mais e camisa até 35
        if (!p.photo || !(p.age >= 19) || !(p.number >= 1 && p.number <= 35)) continue;
        const file = p.id + '.png';
        if (!await download(p.photo, path.join(ROOT, 'public', 'jogadores', file))) continue;
        out.jogadores.push({ id: p.id, nome: p.name, idade: p.age, numero: p.number, posicao: p.position, time: t.name, foto: '/jogadores/' + file });
      }
    }
  }
  fs.writeFileSync(path.join(ROOT, 'public', 'data', 'brasileirao.js'),
    '/* Gerado por scripts/fetch-brasileirao.js — API-Football: times das Séries A e B e elencos atuais */\n' +
    'window.BRASILEIRAO = ' + JSON.stringify(out, null, 0).replace(/\},\{/g, '},\n  {') + ';\n');
  const comElenco = out.times.filter((t) => t.temElenco).length;
  console.log('\nTimes:', out.times.length, '(' + comElenco + ' com elenco) · jogadores com foto:', out.jogadores.length, '· consultas usadas hoje:', await usadas());
  if (parou) console.log('Faltam elencos: rode o script de novo amanhã.');
})();
