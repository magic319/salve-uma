/*
 * Conteudinho — "aparece algo e o chat digita um nome":
 *   'frase'   Quem disse isso?  aparece a frase; vale a pessoa/personagem (ou o filme/série/desenho)
 *   'escudo'  Escudo do time    o escudo começa embaçado e vai ficando nítido
 *   'craque'  Quem é esse jogador? (Brasileirão)  foto do elenco atual (API-Football), embaçada no começo
 *   'estadio' Que estádio é esse?  foto do estádio (API-Football), embaçada no começo; vale o nome popular ou o oficial
 *   'artista' Quem é o artista?  foto do artista (Deezer), embaçada no começo; artistas das músicas do site
 * Modo "digitando" (padrão): várias tentativas, tolerância curta a erro; 1º 15, 2º 12, 3º 10, depois 5.
 * Modo "4 opções": chat manda 1 a 4, vale a primeira resposta, 10 + bônus 5/3/2.
 * Na metade do tempo aparecem os tracinhos do nome. O streamer joga junto (com o atraso da live).
 */
window.NomeQuiz = (function () {
  const { $, el, shuffle, liveBar, Placar, placarPanel, seg, setting, norm, lev, answerVariants } = Kit;
  const ME = '__streamer__';
  const TYPE_PTS = [15, 12, 10];
  const BONUS = [5, 3, 2];
  // desfoque inicial: escudo e jogador bem embaçados; estádio só um pouco
  const BLUR = () => (mode === 'estadio' ? 8 : 45);
  const mask = (t) => t.replace(/[\p{L}\p{N}]/gu, '_');
  let mode, cfg, items = [], idx = 0, round = null, timer = null, scores = {}, me = { pts: 0, hits: 0 }, ownersOf, all = [];

  const view = (name) => ['setup', 'play', 'final'].forEach((v) => { $(v).hidden = v !== name; });
  function onLiveChange(on) {
    if (!on && !$('play').hidden) return;
    if (on) { if ($('play').hidden && $('final').hidden) view('setup'); } else view('none');
  }

  // ---------- itens ----------
  // nomes dos clubes como a API escreve -> como a gente escreve
  const CLUBE = { 'Atletico-MG': 'Atlético Mineiro', 'Atletico Paranaense': 'Athletico Paranaense', 'Bragantino': 'Red Bull Bragantino', 'RB Bragantino': 'Red Bull Bragantino', 'Chapecoense-sc': 'Chapecoense', 'Guarani Campinas': 'Guarani', 'Fortaleza EC': 'Fortaleza', 'Sport Recife': 'Sport', 'Vasco DA Gama': 'Vasco', 'Sao Paulo': 'São Paulo', 'Gremio': 'Grêmio', 'Cuiaba': 'Cuiabá', 'Criciuma': 'Criciúma', 'Vitoria': 'Vitória', 'Ceara': 'Ceará', 'Goias': 'Goiás', 'America Mineiro': 'América Mineiro', 'Atletico Goianiense': 'Atlético Goianiense', 'Operario-PR': 'Operário-PR', 'Avai': 'Avaí', 'Botafogo SP': 'Botafogo-SP', 'Ponte Preta': 'Ponte Preta' };
  const GRANDES = new Set(['Flamengo', 'Palmeiras', 'Corinthians', 'São Paulo', 'Santos', 'Vasco', 'Fluminense', 'Botafogo', 'Grêmio', 'Internacional', 'Cruzeiro', 'Atlético Mineiro']);
  const POS = { Goalkeeper: 'Goleiro', Defender: 'Defensor', Midfielder: 'Meio-campista', Attacker: 'Atacante' };
  const clube = (n) => CLUBE[n] || n;
  // Quem é esse jogador? (Brasileirão): só sorteia jogadores conhecidos (time da API → nomes como estão na API)
  const FAMOSOS = {
    'Flamengo': ['A. Rossi', 'Alex Sandro', 'Ayrton Lucas', 'Danilo', 'Emerson Royal', 'Léo Ortiz', 'Léo Pereira', 'G. Varela', 'Jorginho', 'Lucas Paquetá', 'Saúl', 'E. Pulgar', 'G. de Arrascaeta', 'N. de la Cruz', 'Bruno Henrique', 'J. Carrascal', 'Luiz Araújo', 'Pedro', 'G. Plata', 'Samuel Lino'],
    'Palmeiras': ['Carlos Miguel', 'Marcelo Lomba', 'G. Gómez', 'Murilo', 'J. Piquerez', 'Khellven', 'Andreas Pereira', 'Marlon Freitas', 'E. Martínez', 'Maurício', 'R. Sosa', 'J. Arias', 'Felipe Anderson', 'Paulinho', 'Vitor Roque', 'Lucas Evangelista', 'Bruno Fuchs'],
    'Corinthians': ['Hugo Souza', 'André Ramalho', 'F. Angileri', 'Gabriel Paulista', 'Gustavo Henrique', 'Matheus Bidu', 'Matheuzinho', 'Breno', 'Raniele', 'R. Garro', 'A. Carrillo', 'M. Depay', 'Pedro Raul', 'Vitinho', 'Yuri Alberto', 'Charles'],
    'Sao Paulo': ['Rafael', 'R. Arboleda', 'Wendell', 'R. Tolói', 'Pablo Maia', 'Marcos Antônio', 'Lucas Moura', 'J. Calleri', 'Luciano', 'André Silva', 'Ferreira', 'Sabino', 'D. Bobadilla'],
    'Fluminense': ['Fábio', 'Thiago Silva', 'Guilherme Arana', 'Samuel Xavier', 'Renê', 'Ignacio', 'J. Freytes', 'Martinelli', 'Hércules', 'PH Ganso', 'J. Savarino', 'G. Cano', 'A. Canobbio', 'Hulk', 'John Kennedy', 'Y. Soteldo', 'L. Acosta'],
    'Botafogo': ['Alex Telles', 'Marçal', 'Allan', 'H. Ziyech', 'Arthur Cabral', 'Tiquinho Soares', 'Júnior Santos', 'Vitinho', 'Gabriel Batista', 'C. Medina', 'Matheus Martins'],
    'Vasco DA Gama': ['Léo Jardim', 'Lucas Piton', 'Tchê Tchê', 'Thiago Mendes', 'Brenner', 'David', 'Nuno Moreira', 'Jair', 'Adson', 'Robert Renan', 'Paulinho'],
    'Gremio': ['Weverton', 'W. Kannemann', 'Marcos Rocha', 'F. Balbuena', 'Dodi', 'M. Villasanti', 'M. Braithwaite', 'C. Pavón', 'Tetê', 'F. Amuzu', 'Marlon', 'João Pedro'],
    'Internacional': ['S. Rochet', 'Alan Patrick', 'Bruno Henrique', 'Thiago Maia', 'A. Bernabéi', 'G. Mercado', 'Vitinho', 'Alerrandro', 'B. Aguirre', 'Juninho', 'Kayky', 'R. Villagra'],
    'Atletico-MG': ['Everson', 'Renan Lodi', 'Lyanco', 'Vitor Hugo', 'Gustavo Scarpa', 'Bernard', 'Reinier', 'Igor Gomes', 'T. Cuello', 'Alexsander', 'A. Franco', 'Fred'],
    'Cruzeiro': ['Cássio', 'Fágner', 'Fabrício Bruno', 'William', 'Gerson', 'Lucas Silva', 'Matheus Henrique', 'Matheus Pereira', 'Kaio Jorge', 'L. Romero', 'L. Sinisterra', 'L. Villalba'],
    'Bahia': ['Éverton Ribeiro', 'Willian José', 'Everaldo', 'Caio Alexandre', 'Jean Lucas', 'Erick Pulga', 'Kanu', 'Rodrigo Nestor', 'Ademir', 'Erick'],
    'Atletico Paranaense': ['Santos', 'Luiz Gustavo'],
    'RB Bragantino': ['Tiago Volpi', 'Eduardo Sasha', 'Juninho Capixaba'],
    'Fortaleza EC': ['João Ricardo', 'Pedro Henrique'],
    'Vitoria': ['Marinho', 'Lucas Arcanjo'],
  };
  const famoso = (p, serie) => serie === 'A' && (FAMOSOS[p.time] || []).includes(p.nome);
  function loadItems() {
    if (mode === 'artista') {
      // "Mais conhecidos": quem tem 2 músicas ou mais no site
      return (window.ARTISTAS || []).map((a, i) => ({ id: 'a' + i, name: a.n, alt: a.a || [], group: a.br ? 'br' : 'mundo', groups: ['all', a.br ? 'br' : 'mundo'].concat(a.k >= 2 ? ['famosos'] : []), img: 'https://cdn-images.dzcdn.net/images/artist/' + a.img + '/500x500-000000-80-0-0.jpg', ctx: a.br ? 'Artista brasileiro' : 'Artista internacional' }));
    }
    if (mode === 'frase') return FRASES.map((f, i) => ({ id: 'f' + i, name: f[2], alt: f[3] || [], group: f[0], text: f[1], ctx: f[4] }));
    const B = window.BRASILEIRAO || { times: [], jogadores: [], estadios: [] };
    if (mode === 'estadio') {
      return (B.estadios || []).map((e) => ({
        id: 's' + e.id, name: e.nome, alt: e.alt || [], group: 'br', img: e.foto,
        ctx: e.times.map(clube).join(' e ') + ' · ' + e.cidade.split(',')[0] + (e.capacidade ? ' · ' + e.capacidade.toLocaleString('pt-BR') + ' lugares' : '') + (e.oficial && e.oficial !== e.nome ? ' · ' + e.oficial : '')
      }));
    }
    if (mode === 'craque') {
      const serie = {}; B.times.forEach((t) => { serie[t.nome] = t.serie; });
      // sobrenome sozinho vale só quando é de um jogador só ("Paquetá" sim, "Silva" não)
      const last = (n) => norm(n.replace(/^[A-ZÀ-Ý]\.\s+/, '')).split(' ').pop();
      const conta = {}; B.jogadores.forEach((p) => { const l = last(p.nome); conta[l] = (conta[l] || 0) + 1; });
      return B.jogadores.map((p) => {
        // "G. de Arrascaeta" também vale "de Arrascaeta" e "Arrascaeta"
        const alt = [];
        const semInicial = p.nome.replace(/^[A-ZÀ-Ý]\.\s+/, '');
        if (semInicial !== p.nome) alt.push(semInicial);
        const ult = semInicial.split(' ').pop();
        if (ult !== semInicial && ult.length >= 4 && conta[last(p.nome)] === 1) alt.push(ult);
        const time = clube(p.time);
        const groups = ['all', serie[p.time] === 'A' ? 'A' : 'B'].concat(GRANDES.has(time) ? ['grandes'] : []);
        return { id: 'j' + p.id, name: p.nome, alt, group: time, groups, famoso: famoso(p, serie[p.time]), img: p.foto, ctx: time + ' · ' + (POS[p.posicao] || p.posicao) + (p.numero ? ' · camisa ' + p.numero : '') };
      });
    }
    const T = TIMES.concat(window.TIMES_DIFICEIS || []);
    const list = T.filter((t) => window.ESCUDOS && ESCUDOS[t[0]]).map((t, i) => ({ id: 'e' + i, name: t[0], alt: t[1] || [], group: ESCUDOS[t[0]].br ? 'br' : 'mundo', img: ESCUDOS[t[0]].img }));
    // clubes brasileiros da API que ainda não estão na lista
    const known = new Set(list.flatMap((x) => answerVariants(x.name, x.alt)));
    B.times.forEach((t) => {
      const nome = clube(t.nome);
      if (!t.escudo || answerVariants(nome, t.nome).some((v) => known.has(v))) return;
      list.push({ id: 'eb' + t.id, name: nome, alt: nome !== t.nome ? [t.nome] : [], group: 'br', img: t.escudo });
    });
    return list;
  }
  const GROUPS = () => (mode === 'frase' ? FRASE_TEMAS : mode === 'artista' ? { famosos: 'Mais conhecidos', br: 'Brasil', mundo: 'Internacional' } : mode === 'craque' ? { grandes: 'Times grandes', A: 'Série A' } : { br: 'Brasil', mundo: 'Resto do mundo' });
  const inGroup = (x, g) => g === 'all' || (x.groups ? x.groups.includes(g) : x.group === g);
  const variantsOf = (it) => answerVariants(it.name, it.alt);
  // nome exato de outro item não vale (ex.: "Galvão" não vale para uma frase do Faustão)
  function buildOwners() {
    ownersOf = new Map();
    all.forEach((it) => variantsOf(it).forEach((v) => { if (!ownersOf.has(v)) ownersOf.set(v, new Set()); ownersOf.get(v).add(it.id); }));
  }
  const FILL = /^(acho que (e |eh )?|eu acho que (e )?|e (o |a )?|eh (o |a )?|sera (que e )?|foi (o |a )?)/;
  // Que estádio é esse?: 2 chutes por pessoa por rodada; só conta como chute o nome de um estádio
  // (conversa no chat não gasta chute).
  const MAX_TRIES = 2;
  const limited = () => mode === 'estadio';
  function isNameGuess(text) {
    let g = norm(text);
    for (let i = 0; i < 2; i++) g = g.replace(FILL, '');
    return !!g && (ownersOf.has(g) || ownersOf.has(g.replace(/^(o|a|os|as)\s+/, '')));
  }
  function isRight(text, it, variants) {
    let g = norm(text);
    for (let i = 0; i < 2; i++) g = g.replace(FILL, '');
    if (!g) return false;
    const owners = ownersOf.get(g) || ownersOf.get(g.replace(/^(o|a|os|as)\s+/, ''));
    if (owners) return owners.has(it.id) || [...owners].some((id) => { const o = all.find((x) => x.id === id); return o && o.name === it.name; });
    return variants.some((v) => {
      const tol = v.length <= 6 ? 0 : v.length <= 12 ? 1 : 2;
      return tol && Math.abs(g.length - v.length) <= tol && lev(g, v) <= tol;
    });
  }
  function distractors(it) {
    const names = new Set([it.name]);
    const pick = [];
    // opções erradas: do mesmo time (craque/frase) ou da mesma região (escudo)
    for (const x of shuffle(all.filter((x) => x.group === it.group)).concat(shuffle(all.slice()))) {
      if (names.has(x.name)) continue;
      names.add(x.name); pick.push(x);
      if (pick.length === 3) break;
    }
    return pick;
  }

  // ---------- rodadas ----------
  function startGame() {
    cfg = { style: setting('nq-style', 'digitar'), group: $('opt-group') ? setting('nq-group-' + mode, (mode === 'artista' ? 'famosos' : 'all')) : 'all', rounds: Number(setting('nq-rounds', 10)), time: Number(setting('nq-time-' + mode, mode === 'escudo' ? 20 : 25)) };
    // Brasileirão: sorteia só os conhecidos (os outros continuam valendo para conferir os chutes)
    let pool = all.filter((x) => inGroup(x, cfg.group) && (mode !== 'craque' || x.famoso));
    if (pool.length < 4) pool = all;
    // não repete o que já saiu nesta sessão
    items = Kit.fresh('nome-' + mode, pool, cfg.rounds, (x) => x.id);
    idx = 0; scores = {}; me = { pts: 0, hits: 0 };
    view('play');
    startRound();
  }

  function startRound() {
    clearInterval(timer);
    const it = items[idx];
    const typing = cfg.style === 'digitar';
    round = { chatTries: new Map(), it, open: true, start: Kit.now(), endsAt: Kit.now() + cfg.time * 1000, mine: null, answers: new Map(), order: [], solved: new Map(), variants: variantsOf(it), tries: 0 };
    round.hintAt = round.start + cfg.time * 500;
    if (!typing) { round.options = shuffle([it, ...distractors(it)]); round.correct = round.options.indexOf(it); }
    $('n-progress').textContent = 'Rodada ' + (idx + 1) + ' de ' + items.length;
    $('n-fill').style.width = (idx / items.length * 100) + '%';
    // o que aparece
    if (mode === 'frase') {
      $('n-stage').className = 'n-stage n-frase';
      $('n-stage').replaceChildren(el('p', { class: 'n-tema', text: GROUPS()[it.group] || '' }), el('blockquote', { class: 'n-quote', text: '“' + it.text + '”' }));
    } else {
      $('n-stage').className = 'n-stage n-escudo' + (mode === 'craque' || mode === 'artista' ? ' n-foto' : mode === 'estadio' ? ' n-estadio' : '');
      $('n-stage').replaceChildren(el('img', { src: it.img, alt: mode === 'craque' ? 'Foto de um jogador' : mode === 'artista' ? 'Foto de um artista' : mode === 'estadio' ? 'Foto de um estádio' : 'Escudo de um time', class: 'n-crest', id: 'n-crest', style: 'filter: blur(' + BLUR() + 'px)' }));
    }
    const ask = [document.createTextNode(mode === 'frase' ? 'Quem disse isso?' : mode === 'craque' ? 'Quem é esse jogador?' : mode === 'artista' ? 'Quem é esse artista?' : mode === 'estadio' ? 'Que estádio é esse?' : 'De que time é esse escudo?')];
    if (typing) {
      const m = el('span', { class: 'q-mask', text: mask(it.name) }); m.hidden = true;
      ask.push(m, el('small', { class: 'q-hint', text: 'Na metade do tempo aparecem os tracinhos do nome' }));
    }
    $('n-ask').replaceChildren(...ask);
    renderAnswers(typing);
    $('n-me').textContent = typing ? (limited() ? 'Você joga junto: são 2 chutes por rodada, como o chat.' : 'Você joga junto: chute quantas vezes quiser.') : 'Você joga junto: aperte 1, 2, 3 ou 4 no teclado (o chat não vê a tecla; clicando, vê o mouse).';
    $('n-info').textContent = typing ? (limited() ? 'Cada pessoa tem 2 chutes. ' : '') + (Kit.hideHits() ? 'Quem acertou aparece só no fim da rodada.' : 'Ninguém acertou ainda.') : 'Chat: 0 respostas';
    $('n-next').textContent = 'Revelar agora';
    // chat de teste
    Live.simulator(typing
      ? () => {
        const r = Math.random();
        if (r < 0.2) return ['kkkk', 'sei la', 'essa é fácil', 'nunca vi'][Math.floor(Math.random() * 4)];
        if (r < 0.6) return shuffle(all.slice())[0].name;
        return Math.random() < 0.7 ? it.name.toLowerCase() : it.name.toLowerCase().slice(0, -1);
      }
      : () => (Math.random() < 0.15 ? 'kkkk' : String(Math.random() < 0.5 ? round.correct + 1 : 1 + Math.floor(Math.random() * 4))));
    if (items[idx + 1] && items[idx + 1].img) new Image().src = items[idx + 1].img;
    tick();
    timer = setInterval(tick, 200);
  }

  function tick() {
    const t = Kit.now();
    const left = Math.max(0, Math.ceil((round.endsAt - t) / 1000));
    if (round.open) Kit.timerSound(left);
    const waiting = left <= 0 && t < round.endsAt + Kit.delayMs();
    $('n-timer').textContent = round.open ? Kit.timerText(left, waiting) : '';
    // escudo e foto: começam bem embaçados e vão ficando nítidos aos poucos, até 90% do tempo
    if (round.open && mode !== 'frase') {
      const frac = Math.min(1, (t - round.start) / (cfg.time * 1000 * (mode === 'estadio' ? 0.6 : 0.9)));
      const c = $('n-crest'); if (c) c.style.filter = 'blur(' + (BLUR() * (1 - frac)).toFixed(1) + 'px)';
    }
    if (round.open && round.hintAt && t >= round.hintAt) {
      round.hintAt = 0;
      const m = $('n-ask').querySelector('.q-mask'); if (m) m.hidden = false;
      const h = $('n-ask').querySelector('.q-hint'); if (h) { h.textContent = 'Dica: os tracinhos do nome'; h.classList.add('on'); }
    }
    if (round.open && t >= round.endsAt + Kit.delayMs()) reveal();
  }

  function renderAnswers(typing) {
    const box = $('n-options');
    if (typing) {
      box.className = 'q-year';
      const input = el('input', { type: 'text', placeholder: mode === 'frase' ? 'Seu chute: quem disse' : mode === 'craque' ? 'Seu chute: o jogador' : mode === 'artista' ? 'Seu chute: o artista' : mode === 'estadio' ? 'Seu chute: o estádio' : 'Seu chute: o time', class: 'live-input secret', id: 'n-mine', autocomplete: 'off', 'aria-label': 'Seu chute' });
      const go = el('button', { type: 'button', class: 'btn', text: 'Chutar' });
      const doGuess = () => {
        const v = input.value.trim();
        if (!round.open || round.meCommit || !v) { input.focus(); return; }
        round.tries++;
        input.value = '';
        if (!isRight(v, round.it, round.variants)) {
          if (limited() && round.tries >= MAX_TRIES) { input.disabled = true; go.disabled = true; $('n-me').textContent = '✗ Errou os ' + MAX_TRIES + ' chutes desta rodada.'; return; }
          $('n-me').textContent = '✗ Errou (chute ' + round.tries + (limited() ? ' de ' + MAX_TRIES : '') + '). Chuta de novo!';
          input.focus();
          return;
        }
        input.disabled = true; go.disabled = true;
        const r = round;
        r.meCommit = () => {
          if (r.meDone) return;
          r.meDone = true; clearTimeout(r.meTimer);
          const pos = r.solved.size;
          const pts = TYPE_PTS[pos] || 5;
          r.solved.set(ME, { name: 'Você', pts });
          award(ME, 'Você', pts);
          if (round === r) { $('n-me').textContent = Kit.hideHits() ? '✓ Você acertou! A posição aparece no fim da rodada.' : '✓ Você acertou em ' + (pos + 1) + 'º! +' + pts; addFeed('Você', pts, pos + 1, true); }
        };
        if (Kit.delayMs()) { $('n-me').textContent = '✓ Acertou! Sua posição entra daqui a ' + Kit.delaySec().toLocaleString('pt-BR') + ' s (atraso da live).'; r.meTimer = setTimeout(r.meCommit, Kit.delayMs()); } else r.meCommit();
      };
      go.addEventListener('click', doGuess);
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') doGuess(); });
      box.replaceChildren(el('div', { class: 'q-year-form' }, [input, go]), el('ol', { class: 'q-close q-feed', id: 'n-feed', ...(Kit.hideHits() ? { hidden: '' } : {}) }));
    } else {
      box.className = 'q-options';
      box.replaceChildren(...round.options.map((x, i) => {
        const b = el('button', { type: 'button', class: 'q-opt', 'data-i': String(i) }, [
          el('span', { class: 'q-num', text: String(i + 1) }),
          el('span', { class: 'q-txt' }, [el('strong', { text: x.name })]),
          el('span', { class: 'q-bar' }, [el('span')]),
          el('span', { class: 'q-pct' })
        ]);
        b.addEventListener('click', () => {
          if (!round.open || round.mine != null) return;
          round.mine = i;
          round.answers.set(ME, { name: 'Você', v: i, at: Kit.now() + Kit.delayMs() });
          round.order.push(ME);
          $('n-me').textContent = '🔒 Você respondeu. Aparece na revelação.';
        });
        return b;
      }));
    }
  }

  // ---------- chat ----------
  function addFeed(name, pts, n, mine) {
    if (n > 10 && !mine) return;
    // o nick só aparece na revelação (o "Você" do streamer aparece na hora)
    $('n-feed').append(el('li', { class: mine ? 'me' : '', ...(mine ? {} : { 'data-nome': (n === 1 ? '🥇 ' : n === 2 ? '🥈 ' : n === 3 ? '🥉 ' : n + 'º ') + name }) }, [el('span', { text: (n === 1 ? '🥇 ' : n === 2 ? '🥈 ' : n === 3 ? '🥉 ' : n + 'º ') + (mine ? name : Kit.HIDDEN) }), el('span', { class: 'q-close-v', text: '+' + pts })]));
  }
  function award(user, name, pts) {
    if (!pts) return;
    if (user === ME) { me.pts += pts; me.hits += 1; return; }
    const s = scores[user] || (scores[user] = { name, pts: 0, hits: 0 });
    s.pts += pts; s.hits += 1; s.name = name;
    Placar.add(user, name, pts);
  }
  function onChat(msg) {
    if (!round || !round.open || !msg.user) return;
    if (cfg.style === 'digitar') {
      if (round.solved.has(msg.user)) return;
      if (limited()) {
        const used = round.chatTries.get(msg.user) || 0;
        if (used >= MAX_TRIES) return; // já gastou os 2 chutes
        if (!isRight(msg.text, round.it, round.variants)) { if (isNameGuess(msg.text)) round.chatTries.set(msg.user, used + 1); return; }
      } else if (!isRight(msg.text, round.it, round.variants)) return;
      const pts = TYPE_PTS[round.solved.size] || 5;
      round.solved.set(msg.user, { name: msg.name, pts });
      award(msg.user, msg.name, pts);
      if (!Kit.hideHits()) Kit.sfx('acerto');
      const n = round.solved.size;
      const chatN = n - (round.solved.has(ME) ? 1 : 0);
      if (!Kit.hideHits()) $('n-info').textContent = chatN + (chatN === 1 ? ' pessoa do chat acertou' : ' pessoas do chat acertaram');
      addFeed(msg.name, pts, n, false);
      return;
    }
    if (round.answers.has(msg.user)) return;
    const m = String(msg.text).trim().match(/^#?([1-4])$/);
    if (!m) return;
    round.answers.set(msg.user, { name: msg.name, v: Number(m[1]) - 1, at: Kit.now() });
    round.order.push(msg.user);
    const n = round.answers.size - (round.answers.has(ME) ? 1 : 0);
    $('n-info').textContent = 'Chat: ' + n + (n === 1 ? ' resposta' : ' respostas');
  }

  function reveal() {
    if (!round.open) return;
    if (round.meCommit) round.meCommit();
    Kit.sfx('revela');
    Kit.revealNames();
    round.open = false;
    clearInterval(timer);
    $('n-timer').textContent = '';
    const it = round.it;
    if (cfg.style === 'digitar') {
      const mine = round.solved.get(ME);
      const chatN = round.solved.size - (mine ? 1 : 0);
      $('n-info').textContent = chatN ? chatN + (chatN === 1 ? ' pessoa do chat acertou.' : ' pessoas do chat acertaram.') : 'Ninguém do chat acertou.';
      if (!mine) $('n-me').textContent = round.tries ? '✗ Você não acertou essa.' : 'Você não chutou.';
      const inp = $('n-mine'); if (inp) inp.disabled = true;
    } else {
      const counts = [0, 0, 0, 0];
      round.answers.forEach((a, u) => { if (u !== ME) counts[a.v]++; });
      round.order.sort((a, b) => round.answers.get(a).at - round.answers.get(b).at);
      let rank = 0, myPts = 0, myRank = 0;
      round.order.forEach((u) => {
        const a = round.answers.get(u);
        if (a.v !== round.correct) return;
        const pts = 10 + (BONUS[rank] || 0);
        if (u === ME) { myPts = pts; myRank = rank + 1; }
        award(u, a.name, pts);
        rank++;
      });
      const total = round.answers.size - (round.mine != null ? 1 : 0);
      $('n-options').querySelectorAll('.q-opt').forEach((b, i) => {
        const pct = total ? Math.round(counts[i] / total * 100) : 0;
        b.classList.add('done');
        b.classList.toggle('right', i === round.correct);
        b.classList.toggle('mine', i === round.mine);
        b.querySelector('.q-bar span').style.width = pct + '%';
        b.querySelector('.q-pct').textContent = pct + '%';
      });
      $('n-me').textContent = round.mine == null ? 'Você não chutou.' : myPts ? '✓ Você acertou (' + myRank + 'º a acertar)! +' + myPts : '✗ Você errou.';
      $('n-info').textContent = total ? counts[round.correct] + ' de ' + total + ' do chat acertaram.' : 'Ninguém do chat respondeu.';
    }
    const c = $('n-crest'); if (c) c.style.filter = 'none';
    $('n-ask').replaceChildren(el('span', { class: 'q-song', text: it.name }), el('small', { text: mode !== 'escudo' ? it.ctx || '' : (it.group === 'br' ? 'Futebol brasileiro' : 'Futebol internacional') }));
    $('n-next').textContent = idx === items.length - 1 ? 'Ver resultado →' : 'Próxima →';
  }

  function next() {
    if (round && round.open) return reveal();
    if (idx < items.length - 1) { idx++; startRound(); window.scrollTo(0, 0); } else finish();
  }

  function finish() {
    clearInterval(timer);
    Live.simulator(null);
    Kit.rankingFinal($('f-title'), $('f-lede'), $('f-list'), scores, me, items.length);
    view('final');
    window.scrollTo(0, 0);
  }

  function start(m) {
    mode = m;
    all = loadItems();
    buildOwners();
    seg('opt-style', [['digitar', 'Digitando'], ['opcoes', '4 opções (fácil)']], 'nq-style', 'digitar');
    // o Brasileirão não tem seletor: sempre todos os jogadores
    if ($('opt-group')) seg('opt-group', [['all', mode === 'frase' ? 'Tudo' : 'Todos']].concat(Object.entries(GROUPS())), 'nq-group-' + mode, (mode === 'artista' ? 'famosos' : 'all'));
    seg('opt-rounds', [10, 15, 20].map((n) => [n, String(n)]), 'nq-rounds', 10);
    seg('opt-time', [15, 20, 30].map((n) => [n, n + ' s']), 'nq-time-' + mode, mode === 'escudo' ? 20 : 25);
    Kit.secretKeys((k) => {
      if (!cfg || cfg.style === 'digitar' || !round || !round.open || round.mine != null || !/^[1-4]$/.test(k)) return false;
      const b = $('n-options').querySelectorAll('.q-opt')[Number(k) - 1];
      if (b) b.click();
      return !!b;
    });
    Kit.hitsOption();
    $('start').addEventListener('click', startGame);
    $('n-next').addEventListener('click', next);
    $('f-again').addEventListener('click', () => view('setup'));
    Kit.replay(startGame);
    placarPanel($('placar'));
    view('none');
    liveBar($('livebar'), onChat, onLiveChange);
    window.__nq = { chat: (m) => onChat(m), item: () => round && round.it, isRight: (t, id) => { const it = all.find((x) => x.id === id); return isRight(t, it, variantsOf(it)); }, all: () => all };
  }

  return { start };
})();
