/*
 * Quanto custa? — streamer x chat chutando preços.
 * 1) aparece o item (com o ano do preço); o streamer digita o palpite escondido e trava;
 * 2) o chat manda números ("4500", "4.500", "4,5 mil", "R$ 4500"; vale o último) até o tempo acabar;
 * 3) revela o preço. Pontos pela distância: até 2% = 10, 10% = 8, 25% = 5, 50% = 3, 100% = 1.
 * O "chute do chat" é a mediana dos palpites; quem chegar mais perto do preço ganha a rodada.
 * Cada pessoa leva os próprios pontos, e a mais perto ganha +5 — o streamer joga junto, com a mesma
 * regra, e no fim aparece no ranking com o chat.
 */
(function () {
  const { $, el, shuffle, liveBar, Placar, placarPanel, seg, setting, countdown } = Kit;
  const STEPS = [[0.02, 10], [0.1, 8], [0.25, 5], [0.5, 3], [1, 1]];
  const SCALE = { '': 1, 'milhões': 1e6, 'bilhões': 1e9 };
  const CUR_NAME = { 'R$': 'reais', 'US$': 'dólares', '€': 'euros', '£': 'libras', BTC: 'bitcoins' };
  let cfg, list = [], idx = 0, round = null, clock = null, total = 0, wins = 0, losses = 0, history = [], scores = {}, me = { pts: 0, hits: 0 };

  const view = (name) => ['setup', 'play', 'final'].forEach((v) => { $(v).hidden = v !== name; });
  function onLiveChange(on) {
    if (!$('play').hidden) return;
    if (on) { if ($('final').hidden) view('setup'); } else view('none');
  }

  // ---------- números ----------
  // Lê um palpite escrito do jeito brasileiro (ou não) e devolve na escala do item.
  function parseValue(text, scale) {
    let t = String(text).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    t = t.replace(/r\$|us\$|u\$s|\$|€|£|reais|real|dolares|dolar|euros|euro|libras|libra|bitcoins|bitcoin|btc/g, '').replace(/\s+/g, '');
    const m = t.match(/^(\d[\d.,]*)(k|milhoes|milhao|mil|mi|mm|bilhoes|bilhao|bi)?$/);
    if (!m) return null;
    let s = m[1];
    const dots = (s.match(/\./g) || []).length, commas = (s.match(/,/g) || []).length;
    if (dots && commas) s = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
    else if (commas) s = commas > 1 ? s.replace(/,/g, '') : s.replace(',', '.');
    else if (dots) s = /^\d{1,3}(\.\d{3})+$/.test(s) ? s.replace(/\./g, '') : (dots > 1 ? null : s);
    if (s == null) return null;
    let n = parseFloat(s);
    if (!isFinite(n) || n <= 0) return null;
    const unit = SCALE[scale || ''];
    const suf = m[2] || '';
    const mult = /^(k|mil)$/.test(suf) ? 1e3 : /^(mi|mm|milh)/.test(suf) ? 1e6 : /^bi/.test(suf) ? 1e9 : 0;
    if (mult) n = n * mult / unit;
    else if (unit > 1 && n >= unit / 10) n = n / unit; // escreveu o número inteiro: 222000000
    return n;
  }
  const num = (n) => n.toLocaleString('pt-BR', { maximumFractionDigits: n < 10 ? 2 : n < 1000 ? 1 : 0 });
  function money(n, item) {
    const s = num(n) + (item.scale ? ' ' + (n < 2 && item.scale === 'milhões' ? 'milhão' : n < 2 && item.scale === 'bilhões' ? 'bilhão' : item.scale) : '');
    if (item.cur === 'BTC') return s + ' BTC';
    // centavos aparecem como "R$ 3,20"
    const fixed = !item.scale && item.v % 1 ? n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : null;
    return item.cur + ' ' + (fixed || s);
  }
  const errOf = (g, v) => Math.abs(g - v) / v;
  const ptsOf = (g, v) => { const r = errOf(g, v); const s = STEPS.find(([max]) => r <= max + 1e-9); return s ? s[1] : 0; };
  const errTxt = (g, v) => { const r = errOf(g, v); return r < 0.005 ? 'na mosca!' : (g > v ? '+' : '−') + Math.round(r * 100) + '%'; };
  const median = (a) => { const s = a.slice().sort((x, y) => x - y); const h = s.length >> 1; return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; };

  // ---------- rodadas ----------
  function startGame() {
    cfg = { rounds: Number(setting('qc-rounds', 8)), time: Number(setting('qc-time', 30)) };
    // não repete o que já saiu nesta sessão
    list = Kit.fresh('qc', PRECOS, cfg.rounds, (p) => p.q + '|' + p.ref);
    idx = 0; total = 0; wins = 0; losses = 0; history = []; scores = {}; me = { pts: 0, hits: 0 };
    view('play');
    startRound();
  }

  function unitHint(item) {
    const name = CUR_NAME[item.cur] || item.cur;
    return item.scale ? 'Responda em ' + item.scale + ' de ' + name + ' (ex.: "' + (item.scale === 'milhões' ? '150' : '3,5') + '")' : 'Responda em ' + name;
  }

  function startRound() {
    const item = list[idx];
    round = { item, guesses: new Map(), mine: null, phase: 'guess' };
    $('k-progress').textContent = 'Item ' + (idx + 1) + ' de ' + list.length;
    $('k-fill').style.width = (idx / list.length * 100) + '%';
    $('k-timer').textContent = '';
    $('k-emoji').textContent = item.emoji || '💰';
    $('k-ask').textContent = item.q;
    $('k-ref').textContent = item.ref + ' · ' + unitHint(item);
    $('k-answer').hidden = true;
    const input = el('input', { class: 'live-input', type: 'password', inputmode: 'decimal', autocomplete: 'off', placeholder: 'Seu palpite (fica escondido)', 'aria-label': 'Seu palpite' });
    const lock = el('button', { type: 'button', class: 'btn btn-live', text: 'Travar palpite' });
    const err = el('p', { class: 'note k-err', role: 'alert' });
    const go = () => {
      const g = parseValue(input.value, item.scale);
      if (g == null) { err.textContent = 'Digite só o número, por exemplo 4500 ou 4,5 mil.'; input.focus(); return; }
      lockGuess(g);
    };
    lock.addEventListener('click', go);
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
    $('k-body').replaceChildren(el('p', { class: 'note', text: 'Seu palpite secreto (aparece como bolinhas na tela):' }), el('div', { class: 'live-form' }, [input, lock]), err);
    $('k-info').textContent = 'Trave seu palpite para abrir os chutes do chat.';
    $('k-next').hidden = true;
    input.focus();
    // chat de teste: chutes espalhados em volta do preço, escritos de jeitos diferentes
    Live.simulator(() => {
      if (Math.random() < 0.1) return ['kkkk', 'caro demais', 'sei la'][Math.floor(Math.random() * 3)];
      const g = item.v * Math.exp((Math.random() + Math.random() + Math.random() - 1.5) * 0.9);
      const r = Math.random();
      if (item.scale) return r < 0.7 ? num(g) : num(g) + (item.scale === 'milhões' ? ' milhões' : ' bi');
      if (g >= 1000 && r < 0.3) return num(g / 1000) + ' mil';
      if (r < 0.6) return item.cur === 'BTC' ? String(Math.round(g)) : item.cur + ' ' + num(g);
      return g < 10 ? g.toFixed(2).replace('.', ',') : String(Math.round(g));
    });
  }

  function lockGuess(g) {
    if (round.phase !== 'guess') return;
    round.mine = g;
    round.phase = 'collect';
    $('k-body').replaceChildren(
      el('p', { class: 'c-locked', text: '🔒 Palpite travado' }),
      el('p', { class: 'p-call', text: 'Chat, quanto custa? Mandem o número!' })
    );
    $('k-info').textContent = '0 palpites';
    clock = countdown(cfg.time, (s, w) => { $('k-timer').textContent = Kit.timerText(s, w); }, reveal);
    const btn = $('k-next');
    btn.hidden = false;
    btn.textContent = 'Encerrar e ver o preço';
  }

  function onChat(msg) {
    if (!round || round.phase !== 'collect' || !msg.user) return;
    const g = parseValue(msg.text, round.item.scale);
    if (g == null) return;
    round.guesses.set(msg.user, { user: msg.user, name: msg.name, g });
    const n = round.guesses.size;
    $('k-info').textContent = n + (n === 1 ? ' palpite' : ' palpites') + ' (vale o último de cada um)';
  }

  function reveal() {
    if (round.phase !== 'collect') return;
    Kit.sfx('revela');
    round.phase = 'done';
    if (clock) clock.stop();
    $('k-timer').textContent = '';
    const { item, mine } = round;
    const v = item.v;
    const all = [...round.guesses.values()];
    let myPts = ptsOf(mine, v);
    const med = all.length ? median(all.map((x) => x.g)) : null;
    let result = 'tie';
    if (med == null || errOf(mine, v) < errOf(med, v)) result = 'win';
    else if (errOf(mine, v) > errOf(med, v)) result = 'lose';
    if (result === 'win') wins++; else if (result === 'lose') losses++;
    // pontos de cada um; o mais perto de todos (streamer incluído; em empate, quem chutou antes) ganha +5
    const ranked = all.concat([{ me: true, name: 'Você', g: mine }]).sort((a, b) => errOf(a.g, v) - errOf(b.g, v) || (a.me ? -1 : b.me ? 1 : 0));
    ranked.forEach((x, i) => {
      const p = ptsOf(x.g, v) + (i === 0 ? 5 : 0);
      if (x.me) { myPts = p; if (p) { me.pts += p; me.hits++; } return; }
      if (!p) return;
      Placar.add(x.user, x.name, p);
      const s = scores[x.user] || (scores[x.user] = { name: x.name, pts: 0, hits: 0 });
      s.pts += p; s.hits++; s.name = x.name;
    });
    total += myPts;
    const closest = ranked[0].me;

    $('k-answer').textContent = money(v, item);
    $('k-answer').hidden = false;
    const row = (who, g, extra, cls) => el('li', { class: 'p-row k-row' + (cls ? ' ' + cls : '') }, [
      el('span', { class: 'p-label', text: who }),
      el('span', { class: 'k-val', text: money(g, item) }),
      el('span', { class: 'p-count', text: errTxt(g, v) }),
      el('span', { class: 'p-mark', text: extra })
    ]);
    const rows = [row('Você' + (closest ? ' · 1º, o mais perto!' : ''), mine, '+' + myPts, result === 'win' ? 'hit' : '')];
    if (med != null) rows.push(row('Chat (mediana de ' + all.length + ')', med, '', result === 'lose' ? 'hit' : ''));
    ranked.filter((x) => !x.me).slice(0, 3).forEach((x) => { const i = ranked.indexOf(x); rows.push(row((i + 1) + 'º ' + x.name, x.g, '+' + (ptsOf(x.g, v) + (i === 0 ? 5 : 0)), 'k-viewer')); });
    $('k-body').replaceChildren(
      el('p', { class: 'c-locked ' + (result === 'lose' ? 'nok' : 'ok'), text: med == null ? 'Ninguém do chat chutou.' : result === 'win' ? '✓ Você chegou mais perto que o chat!' : result === 'lose' ? '✗ O chat chegou mais perto.' : 'Empate com o chat!' }),
      el('ol', { class: 'p-top k-top' }, rows)
    );
    $('k-info').textContent = all.length ? all.length + ' palpites · o mais perto ganhou +5 no placar' : '';
    $('k-score').textContent = 'Você ' + wins + ' x ' + losses + ' Chat';
    history.push({ item, mine, med, pts: myPts, result });
    const btn = $('k-next');
    btn.hidden = false;
    btn.textContent = idx === list.length - 1 ? 'Ver resultado →' : 'Próximo →';
  }

  function next() {
    if (round.phase === 'collect') return reveal();
    if (round.phase !== 'done') return;
    if (idx < list.length - 1) { idx++; startRound(); window.scrollTo(0, 0); } else finish();
  }

  function finish() {
    Live.simulator(null);
    Kit.rankingFinal($('f-title'), $('f-lede'), $('f-list'), scores, me, list.length,
      'Contra a mediana do chat, você chegou mais perto em ' + wins + ' e o chat em ' + losses + '.');
    view('final');
    window.scrollTo(0, 0);
  }

  seg('opt-rounds', [5, 8, 12].map((n) => [n, String(n)]), 'qc-rounds', 8);
  seg('opt-time', [20, 30, 45].map((n) => [n, n + ' s']), 'qc-time', 30);
  $('start').addEventListener('click', startGame);
  $('k-next').addEventListener('click', next);
  $('f-again').addEventListener('click', () => view('setup'));
  Kit.replay(startGame);
  placarPanel($('placar'));
  view('none');
  liveBar($('livebar'), onChat, onLiveChange);
  window.__qc = { parseValue }; // usado nos testes
})();
