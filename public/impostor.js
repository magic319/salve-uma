/*
 * Impostor: a página do host (cria a sala, configura, mostra na live) e a dos jogadores (entram pelo
 * link ou código, cada um na sua tela). Quem manda no jogo é o servidor (lib/impostor.js); aqui só
 * mostra a sala, a carta de quem joga, e manda a dica, o voto e o chute.
 */
(function () {
  const { $, el, load, save, seg, sfx, timerSound } = window.Kit;
  const API = '/api/impostor';
  const POUCO_MOV = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ERROS = {
    'sala-nao-existe': 'Essa sala não existe (ou já acabou). Confira o código.',
    'nome-invalido': 'Escolha um nome com pelo menos 2 letras.',
    'nome-em-uso': 'Já tem alguém com esse nome na sala. Escolha outro.',
    'sala-cheia': 'A sala está cheia (máximo de 20 pessoas).',
    expulso: 'O host tirou você dessa sala.',
    'entre-de-novo': 'Você saiu da sala. Entre de novo.',
    'poucos-jogadores': 'Faltam jogadores.',
    'nao-e-sua-vez': 'Não é mais a sua vez.',
    'tem-a-palavra': 'Não vale escrever a palavra (nem um pedaço dela)!',
    vazia: 'Escreva alguma coisa.',
    'voto-invalido': 'Escolha a quantidade certa de pessoas.',
    'fora-de-hora': 'Já passou dessa parte.',
    'muitas-salas': 'O site está com salas demais agora. Tente de novo em alguns minutos.',
    'so-o-host': 'Só o host pode fazer isso.'
  };
  const erroTxt = (e) => ERROS[e && e.error] || 'Não deu certo. Tente de novo.';

  // ---------- estado ----------
  const url = new URL(location.href);
  let codigo = (url.searchParams.get('sala') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  let host = null;   // { sala, dono } se eu criei a sala
  let eu = null;     // { id, chave, nome } se estou jogando
  let st = null;     // a sala, como o servidor manda
  let desvio = 0;    // relógio do servidor - o meu
  let fonte = null;
  let carta = null;  // a minha carta da rodada
  let cartaN = -1, cartaPedindo = false;
  let escolha = [];  // votos marcados
  let votoEnviado = '';
  let ultimaDicas = 0, ultimaFase = '', ultimaVez = -1, ultimaN = -1;

  const chaveJog = (c) => 'imp:j:' + c;
  const salvarHost = () => save('imp:host', host);

  async function api(caminho, opts = {}) {
    const headers = { 'Content-Type': 'application/json' };
    if (host && host.sala === codigo) headers['X-Dono'] = host.dono;
    if (eu) headers['X-Jogador'] = eu.id + ':' + eu.chave;
    const r = await fetch(API + caminho, { method: opts.body !== undefined || opts.post ? 'POST' : 'GET', headers, body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined, cache: 'no-store' });
    let j = {};
    try { j = await r.json(); } catch { /* sem corpo */ }
    if (!r.ok) throw Object.assign(j || {}, { status: r.status });
    return j;
  }
  const post = (caminho, body) => api(caminho, { body: body || {} });

  // ---------- início: criar ou entrar ----------
  function mostrarInicio() {
    $('inicio').hidden = false;
    $('sala').hidden = true;
    $('e-codigo').value = codigo;
    const salvo = load('imp:nome', '');
    if (salvo) $('e-nome').value = salvo;
    $('c-nome').value = salvo || canalKick();
    (codigo ? $('e-nome') : $('e-codigo')).focus();
    const h = load('imp:host', null);
    if (h && h.sala) {
      fetch(API + '/' + h.sala).then((r) => r.ok && r.json()).then((j) => {
        if (!j || !j.ok) return;
        const b = $('voltar-host');
        b.hidden = false;
        b.textContent = 'Voltar para a minha sala ' + h.sala;
        b.onclick = () => { host = h; codigo = h.sala; abrirSala(); };
      }).catch(() => {});
    }
  }

  // o nome do canal da Kick (do modo live dos outros jogos), para já vir preenchido
  function canalKick() { try { return String((JSON.parse(localStorage.getItem('conteudinho:live')) || {}).channel || '').slice(0, 18); } catch { return ''; } }
  // criar a sala já coloca o streamer no jogo: ele joga nesta janela e a carta vai para o cantinho debaixo da câmera
  $('criar').addEventListener('click', async () => {
    const b = $('criar');
    const nome = $('c-nome').value.trim();
    $('criar-erro').textContent = '';
    if (nome.replace(/[^\p{L}\p{N}]/gu, '').length < 2) { $('criar-erro').textContent = erroTxt({ error: 'nome-invalido' }); $('c-nome').focus(); return; }
    b.disabled = true;
    try {
      const r = await post('/sala');
      host = { sala: r.sala, dono: r.dono };
      codigo = r.sala;
      eu = null;
      salvarHost();
      await mandarConfig(configLocal());
      try { await entrar(nome); } catch (e) { $('criar-erro').textContent = erroTxt(e); }
      abrirSala();
      if (eu && !load(CANT_KEY, null)) abrirAjuste();
    } catch (e) { $('criar-erro').textContent = erroTxt(e); }
    b.disabled = false;
  });

  $('e-codigo').addEventListener('input', (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6); });
  $('f-entrar').addEventListener('submit', async (e) => {
    e.preventDefault();
    const c = $('e-codigo').value, nome = $('e-nome').value.trim();
    $('entrar-erro').textContent = '';
    if (c.length !== 6) { $('entrar-erro').textContent = 'O código tem 6 letras e números.'; return; }
    codigo = c;
    if (!(host && host.sala === c)) host = null;
    try {
      await entrar(nome);
      abrirSala();
    } catch (err) { $('entrar-erro').textContent = erroTxt(err); }
  });

  async function entrar(nome) {
    const velho = load(chaveJog(codigo), null);
    const r = await post('/' + codigo + '/entrar', { nome, id: velho && velho.id, chave: velho && velho.chave });
    eu = { id: r.id, chave: r.chave, nome };
    save(chaveJog(codigo), eu);
    save('imp:nome', nome);
  }

  function abrirSala() {
    $('inicio').hidden = true;
    $('sala').hidden = false;
    if (url.searchParams.get('sala') !== codigo) { url.searchParams.set('sala', codigo); history.replaceState(null, '', url); }
    document.body.classList.toggle('im-sou-host', !!host);
    document.body.classList.add('im-na-sala');
    $('host').hidden = !host;
    $('esconder-codigo').hidden = !host;
    $('codigo').textContent = codigo;
    $('link').textContent = location.host + '/impostor?sala=' + codigo;
    if (host) montarConfig();
    conectar();
  }

  // ---------- ao vivo ----------
  function conectar() {
    if (fonte) fonte.close();
    const q = eu ? '?j=' + encodeURIComponent(eu.id) + '&k=' + encodeURIComponent(eu.chave) : '';
    fonte = new EventSource(API + '/' + codigo + '/ao-vivo' + q);
    fonte.onmessage = (ev) => {
      try { st = JSON.parse(ev.data); } catch { return; }
      desvio = st.agora - Date.now();
      // fui tirado da sala (ou a sala reiniciou)
      if (eu && !st.jogadores.some((p) => p.id === eu.id)) {
        const nome = eu.nome;
        eu = null;
        localStorage.removeItem(chaveJog(codigo));
        if (!host) { avisoSaida(nome); return; }
      }
      render();
    };
    fonte.onerror = () => {
      // a sala sumiu (servidor reiniciou): volta para o começo
      fetch(API + '/' + codigo).then((r) => {
        if (r.status === 404) {
          fonte.close();
          $('status').textContent = 'A sala acabou (o site pode ter sido atualizado). Crie ou entre numa sala nova.';
          if (host) { localStorage.removeItem('imp:host'); host = null; }
          setTimeout(() => location.assign('/impostor'), 3500);
        }
      }).catch(() => {});
    };
  }

  function avisoSaida(nome) {
    if (fonte) fonte.close();
    document.body.classList.remove('im-na-sala');
    $('sala').hidden = true;
    $('inicio').hidden = false;
    $('e-nome').value = nome || '';
    $('entrar-erro').textContent = 'Você saiu da sala.';
  }

  const agora = () => Date.now() + desvio;
  const jog = (id) => st && st.jogadores.find((p) => p.id === id);
  const nomeDe = (id) => { const p = jog(id); return p ? p.nome : 'Saiu'; };
  const corDe = (id) => { const p = jog(id); return p ? p.cor : '#777'; };
  const chip = (id, extra) => el('span', { class: 'im-chip' + (extra ? ' ' + extra : ''), style: '--c:' + corDe(id) }, [el('i'), nomeDe(id)]);
  const daVez = () => st.r && st.fase === 'dicas' ? st.r.ordem[st.r.vez % st.r.ordem.length] : null;
  const souJogador = () => !!(eu && st.r && st.r.ordem.includes(eu.id));

  // ---------- desenhar ----------
  function render() {
    if (!st) return;
    const r = st.r;
    // sons e vibração quando a parte do jogo muda
    if (r && r.n !== ultimaN) { ultimaN = r.n; escolha = []; votoEnviado = ''; ultimaDicas = 0; fecharCarta(); }
    if (st.fase !== ultimaFase) {
      if (st.fase === 'votacao' || st.fase === 'resultado') sfx('revela');
      if (st.fase === 'dicas' && ultimaFase && r) sfx('acerto');
      ultimaFase = st.fase;
    }
    if (r && r.dicas.length > ultimaDicas) {
      const d = r.dicas[r.dicas.length - 1];
      if (ultimaDicas > 0 || r.dicas.length === 1) mostrarUltima(d);
      ultimaDicas = r.dicas.length;
    }
    const vez = daVez();
    if (st.fase === 'dicas' && r.vez !== ultimaVez) {
      ultimaVez = r.vez;
      if (eu && vez === eu.id) { sfx('acerto'); if (navigator.vibrate) navigator.vibrate([80, 60, 80]); }
    }

    renderStatus();
    renderCarta();
    renderVez();
    renderVoto();
    renderChute();
    renderQuadro();
    renderResultado();
    renderEspera();
    renderJogadores();
    if (host) { renderHost(); renderEuHost(); }
    document.body.dataset.fase = st.fase;
    $('codigo-box').classList.toggle('im-codigo-grande', st.fase === 'lobby');
  }

  function renderStatus() {
    const r = st.r, box = $('status');
    box.replaceChildren();
    if (st.fase === 'lobby') {
      const n = st.jogadores.filter((p) => p.on).length, min = st.config.impostores * 2 + 1;
      box.append(el('span', { class: 'im-fase', text: 'Sala de espera' }), el('span', { text: n < min ? `Esperando jogadores: ${n} de pelo menos ${min}` : `${n} na sala. ${host ? 'Pode começar quando quiser.' : 'Esperando o host começar.'}` }));
      return;
    }
    const cat = el('span', { class: 'im-cat', text: (r.emoji || '') + ' ' + r.cat });
    const rod = el('span', { class: 'im-fase', text: 'Rodada ' + r.n });
    if (st.fase === 'dicas') {
      const vez = daVez();
      const volta = Math.floor(r.vez / r.ordem.length) + 1;
      box.append(rod, cat, el('span', { class: 'im-sub', text: `Volta ${volta} de ${r.voltas}` }), el('span', { class: 'im-davez' }, [eu && vez === eu.id ? el('strong', { text: 'Sua vez!' }) : el('span', {}, ['Vez de ', chip(vez)])]), relogio());
    } else if (st.fase === 'votacao') {
      box.append(rod, cat, el('span', { class: 'im-davez', text: `Votação: ${r.votaram} de ${r.ordem.length} votaram` }), relogio());
    } else if (st.fase === 'chute') {
      box.append(rod, cat, el('span', { class: 'im-davez', text: 'O impostor pego tenta adivinhar a palavra…' }), relogio());
    } else if (st.fase === 'resultado') {
      box.append(rod, cat, el('span', { class: 'im-davez', text: 'Resultado' }));
    }
  }
  const relogio = () => el('span', { class: 'im-relogio', id: 'relogio' });

  // o relógio da fase (o servidor manda o fim; aqui só conta)
  setInterval(() => {
    const t = $('relogio');
    if (!t || !st || !st.r || !st.r.fim) return;
    const falta = Math.max(0, Math.ceil((st.r.fim - agora()) / 1000));
    t.textContent = falta + 's';
    t.classList.toggle('im-relogio-fim', falta <= 5);
    if ((eu && daVez() === eu.id) || st.fase === 'votacao' || (st.fase === 'chute' && eu && st.r.chutando.includes(eu.id))) timerSound(falta);
  }, 250);

  // ---------- a carta ----------
  let cartaTimer = null, cartaFecha = 0;
  function renderCarta() {
    const area = $('carta-area');
    const mostra = souJogador() && ['dicas', 'votacao', 'chute'].includes(st.fase);
    area.hidden = !mostra || !!host; // o host (a tela da live) vê a carta só no cantinho debaixo da câmera
    if (mostra && st.r.n !== cartaN && !cartaPedindo) pedirCarta();
    renderCant();
  }
  async function pedirCarta() {
    cartaPedindo = true;
    try {
      carta = await api('/' + codigo + '/carta');
      cartaN = carta.n;
      preencherCarta();
      renderCant();
    } catch { cartaN = -1; }
    cartaPedindo = false;
  }
  function preencherCarta() {
    if (!carta) return;
    const imp = carta.papel === 'impostor';
    $('carta').classList.toggle('im-carta-impostor', imp);
    $('carta-cat').textContent = (carta.emoji || '') + ' ' + (carta.cat || '');
    $('carta-papel').textContent = imp ? 'Você é o impostor' : 'A palavra é';
    $('carta-palavra').textContent = imp ? (carta.dica ? 'Dica: ' + carta.dica : 'Sem dica!') : carta.palavra;
    $('carta-obs').textContent = imp
      ? (carta.outros ? `Tem mais ${carta.outros} impostor${carta.outros > 1 ? 'es' : ''}, mas vocês não sabem quem. ` : '') + 'Finja que sabe a palavra.'
      : 'Escreva algo sobre ela sem entregar demais.';
  }
  function abrirCarta() {
    if (!carta) return;
    $('carta').dataset.aberta = 'true';
    cartaFecha = Date.now() + 6000;
    clearInterval(cartaTimer);
    const conta = () => {
      const falta = Math.max(0, cartaFecha - Date.now());
      $('carta-tempo').style.width = (falta / 6000 * 100) + '%';
      if (!falta) fecharCarta();
    };
    cartaTimer = setInterval(conta, 100);
    conta();
  }
  function fecharCarta() {
    clearInterval(cartaTimer);
    $('carta').dataset.aberta = 'false';
  }
  $('carta-ver').addEventListener('click', abrirCarta);
  $('carta-esconder').addEventListener('click', fecharCarta);

  // ---------- a vez ----------
  function renderVez() {
    const f = $('f-dica');
    const minha = !!(eu && daVez() === eu.id);
    if (minha && f.hidden) { $('dica-txt').value = ''; $('dica-erro').textContent = ''; }
    f.hidden = !minha;
    if (minha && document.activeElement !== $('dica-txt') && !matchMedia('(hover: none)').matches) $('dica-txt').focus();
  }
  $('f-dica').addEventListener('submit', async (e) => {
    e.preventDefault();
    const txt = $('dica-txt').value.trim();
    if (!txt) return;
    const b = e.target.querySelector('button');
    b.disabled = true;
    try { await post('/' + codigo + '/dica', { txt }); $('f-dica').hidden = true; }
    catch (err) { $('dica-erro').textContent = erroTxt(err); }
    b.disabled = false;
  });

  // a última dica aparece grande por um instante (para a live ver)
  let ultimaTimer = null;
  function mostrarUltima(d) {
    const box = $('ultima');
    box.replaceChildren(chip(d.id), el('strong', { text: d.txt || (d.pulou === 'saiu' ? 'saiu da vez' : 'passou a vez') }));
    box.classList.toggle('im-ultima-pulou', !d.txt);
    box.classList.remove('im-ultima-on');
    void box.offsetWidth;
    box.classList.add('im-ultima-on');
    clearTimeout(ultimaTimer);
    ultimaTimer = setTimeout(() => box.classList.remove('im-ultima-on'), 2600);
  }

  // ---------- votação ----------
  function renderVoto() {
    const box = $('votar');
    const pode = st.fase === 'votacao' && souJogador();
    box.hidden = !pode;
    if (!pode) return;
    const r = st.r, N = r.nVotos;
    $('votar-tit').textContent = N === 1 ? 'Quem é o impostor?' : `Quem são os ${N} impostores? Escolha ${N}.`;
    const grade = $('votar-grade');
    if (host) {
      // a tela da live: os nomes com a tecla de cada um, sem marcar nada
      grade.replaceChildren(...opcoesVoto().map((id) => el('span', { class: 'im-voto im-voto-tecla', style: '--c:' + corDe(id) }, [el('kbd', { class: 'cd-tecla', text: teclaDe(id) }), el('span', { text: nomeDe(id) })])));
      $('votar-info').textContent = votoEnviado && escolha.length === N ? 'Você votou ●●●●● ✔ (aperte de novo para trocar)' : escolha.length ? `Marcou ${escolha.length} de ${N}…` : (N === 1 ? 'Aperte a tecla de quem você acha que é o impostor.' : `Aperte as teclas dos ${N} que você acha que são impostores.`);
      return;
    }
    grade.replaceChildren(...r.ordem.filter((id) => id !== eu.id).map((id) => {
      const marcado = escolha.includes(id);
      const b = el('button', { type: 'button', class: 'im-voto' + (marcado ? ' im-voto-on' : ''), 'aria-pressed': String(marcado), style: '--c:' + corDe(id) }, [el('i'), el('span', { text: nomeDe(id) })]);
      b.addEventListener('click', () => votar(id));
      return b;
    }));
    const falta = N - escolha.length;
    $('votar-info').textContent = votoEnviado && escolha.length === N ? 'Voto enviado ✔ Dá para trocar até acabar o tempo.' : falta > 0 && escolha.length ? `Falta escolher ${falta}.` : 'Toque no nome para votar.';
  }
  const TECLAS = '1234567890QWERTYUIOP';
  const opcoesVoto = () => st.r.ordem.filter((id) => id !== eu.id);
  const teclaDe = (id) => TECLAS[opcoesVoto().indexOf(id)] || '';
  document.addEventListener('keydown', (e) => {
    if (!host || !st || st.fase !== 'votacao' || !souJogador() || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement && document.activeElement.tagName)) return;
    const i = TECLAS.indexOf(e.key.toUpperCase());
    const id = i < 0 ? null : opcoesVoto()[i];
    if (!id) return;
    e.preventDefault();
    votar(id);
  });
  async function votar(id) {
    const N = st.r.nVotos;
    if (escolha.includes(id)) escolha = escolha.filter((x) => x !== id);
    else { escolha.push(id); if (escolha.length > N) escolha.shift(); }
    renderVoto();
    if (escolha.length !== N) return;
    const ids = escolha.slice();
    try { await post('/' + codigo + '/voto', { ids }); votoEnviado = ids.join(','); }
    catch (e) { $('votar-info').textContent = erroTxt(e); }
    renderVoto();
  }

  // ---------- chute do impostor pego ----------
  function renderChute() {
    const f = $('f-chute');
    const pode = st.fase === 'chute' && eu && st.r.chutando.includes(eu.id) && !st.r.chutou.includes(eu.id);
    if (pode && f.hidden) { $('chute-txt').value = ''; $('chute-erro').textContent = ''; setTimeout(() => $('chute-txt').focus(), 50); }
    f.hidden = !pode;
  }
  $('f-chute').addEventListener('submit', async (e) => {
    e.preventDefault();
    const txt = $('chute-txt').value.trim();
    if (!txt) return;
    try { await post('/' + codigo + '/chute', { txt }); $('f-chute').hidden = true; }
    catch (err) { $('chute-erro').textContent = erroTxt(err); }
  });

  // ---------- o quadro de dicas: uma linha por jogador, uma coluna por volta ----------
  function renderQuadro() {
    const box = $('quadro');
    const r = st.r;
    if (!r || st.fase === 'lobby') { box.replaceChildren(); return; }
    const res = r.res;
    const vez = daVez();
    const porJog = new Map(r.ordem.map((id) => [id, []]));
    for (const d of r.dicas) if (porJog.has(d.id)) porJog.get(d.id)[d.volta] = d;
    const cab = el('div', { class: 'im-q-linha im-q-cab' }, [el('span', { text: 'Jogador' }), ...Array.from({ length: r.voltas }, (_, i) => el('span', { text: 'Volta ' + (i + 1) }))]);
    const voltaAtual = st.fase === 'dicas' ? Math.floor(r.vez / r.ordem.length) : -1;
    const linhas = r.ordem.map((id) => {
      const ds = porJog.get(id);
      const imp = res && res.impostores.includes(id);
      const acus = (res && res.acusados.includes(id)) || (st.fase === 'chute' && r.acusados.includes(id));
      const p = jog(id);
      const votos = st.fase === 'votacao' && p && p.votou;
      const tags = [];
      if (imp) tags.push(el('span', { class: 'im-tag im-tag-imp', text: 'Impostor' }));
      else if (st.fase === 'chute' && r.chutando.includes(id)) tags.push(el('span', { class: 'im-tag im-tag-imp', text: 'Impostor' }));
      if (acus) tags.push(el('span', { class: 'im-tag im-tag-acus', text: res ? `${res.conta[id] || 0} voto${res.conta[id] === 1 ? '' : 's'}` : 'Acusado' }));
      if (votos) tags.push(el('span', { class: 'im-tag im-tag-ok', text: 'votou' }));
      if (p && !p.on) tags.push(el('span', { class: 'im-tag', text: 'off' }));
      const celulas = Array.from({ length: r.voltas }, (_, v) => {
        const d = ds[v];
        if (d) return el('span', { class: 'im-q-dica' + (d.txt ? '' : ' im-q-pulou'), text: d.txt || (d.pulou === 'saiu' ? 'saiu' : 'passou') });
        if (id === vez && v === voltaAtual) return el('span', { class: 'im-q-dica im-q-escrevendo', text: 'escrevendo…' });
        return el('span', { class: 'im-q-dica im-q-vazia' });
      });
      return el('div', { class: 'im-q-linha' + (id === vez ? ' im-q-vez' : '') + (imp ? ' im-q-imp' : '') + (eu && id === eu.id ? ' im-q-eu' : '') }, [
        el('span', { class: 'im-q-nome' }, [chip(id), ...tags]), ...celulas
      ]);
    });
    box.replaceChildren(el('div', { class: 'im-quadro', style: '--voltas:' + r.voltas }, [cab, ...linhas]));
  }

  // ---------- resultado ----------
  function renderResultado() {
    const box = $('resultado');
    const r = st.r;
    if (st.fase !== 'resultado' || !r || !r.res) { box.replaceChildren(); box.dataset.n = ''; return; }
    if (box.dataset.n === String(r.n) && box.childElementCount) return;
    box.dataset.n = String(r.n);
    const res = r.res;
    const N = res.impostores.length;
    const pegos = res.impostores.filter((id) => res.acusados.includes(id));
    const titulo = {
      tripulacao: N === 1 ? 'Pegaram o impostor!' : 'Pegaram todos os impostores!',
      impostores: N === 1 ? 'O impostor escapou!' : 'Os impostores escaparam!',
      chute: 'Pegaram, mas o impostor acertou a palavra!',
      meio: `Pegaram ${pegos.length} de ${N} impostores`
    }[res.quem];
    const souImp = eu && res.impostores.includes(eu.id);
    const ganhei = eu && res.pontos[eu.id];
    const pontos = Object.entries(res.pontos).sort((a, b) => b[1] - a[1]);
    box.replaceChildren(el('div', { class: 'im-res im-res-' + res.quem }, [
      el('p', { class: 'im-res-tit', text: titulo }),
      el('div', { class: 'im-res-palavra' }, [
        el('span', { text: 'A palavra era' }), el('strong', { text: res.palavra }),
        res.dica ? el('span', { class: 'im-res-dica', text: 'Dica do impostor: ' + res.dica }) : null
      ]),
      el('div', { class: 'im-res-imps' }, [
        el('span', { class: 'im-res-rot', text: N === 1 ? 'O impostor era' : 'Os impostores eram' }),
        ...res.impostores.map((id) => el('span', { class: 'im-res-imp' }, [
          chip(id),
          el('span', { class: 'im-res-dest', text: res.acusados.includes(id) ? (res.chutes[id] ? (res.chutes[id].certo ? `pego, mas acertou ("${res.chutes[id].txt}") +2` : `pego, chutou "${res.chutes[id].txt}"`) : 'pego') : 'escapou +3' })
        ]))
      ]),
      res.empate.length ? el('p', { class: 'note', text: 'Empate na votação: ' + res.empate.map(nomeDe).join(', ') + ' (ninguém do empate foi acusado).' }) : null,
      eu && souJogador() ? el('p', { class: 'im-res-eu', text: ganhei ? `Você ganhou +${ganhei} ponto${ganhei > 1 ? 's' : ''}!` : souImp ? 'Te pegaram. Sem pontos nessa.' : 'Você não acertou nenhum impostor.' }) : null,
      pontos.length ? el('div', { class: 'im-res-pts' }, pontos.map(([id, n]) => el('span', { class: 'im-res-pt' }, [chip(id), el('b', { text: '+' + n })]))) : null,
      votosDetalhe(res)
    ]));
    if (ganhei) sfx('acerto'); else sfx('fim');
  }
  function votosDetalhe(res) {
    const linhas = Object.entries(res.votos).map(([quem, ids]) => el('li', {}, [chip(quem), el('span', { class: 'im-seta', text: '→' }), ...ids.map((id) => chip(id, res.impostores.includes(id) ? 'im-chip-imp' : ''))]));
    if (!linhas.length) return el('p', { class: 'note', text: 'Ninguém votou.' });
    return el('details', { class: 'im-res-votos' }, [el('summary', { text: 'Quem votou em quem' }), el('ul', {}, linhas)]);
  }

  // ---------- sala de espera ----------
  function renderEspera() {
    const box = $('im-espera');
    if (st.fase !== 'lobby') { box.replaceChildren(); return; }
    const filhos = [];
    if (eu) filhos.push(el('p', { class: 'im-espera-eu' }, ['Você está na sala como ', chip(eu.id), '. ', host ? '' : 'Quando o host começar, sua carta aparece aqui.']));
    else if (host) filhos.push(el('p', { class: 'note', text: 'Mostre o código ou o link na live: o chat entra pelo link. Você está só apresentando; para jogar, use o "Voltar a jogar" no painel ao lado.' }));
    if (host && eu) filhos.push(el('p', { class: 'note', text: 'Mostre o código ou o link na live: o chat entra pelo link. Sua carta aparece só no cantinho debaixo da sua câmera.' }));
    // quem já entrou, grande (é o que a live quer ver enquanto espera)
    const on = st.jogadores.filter((p) => p.on);
    filhos.push(el('div', {}, [
      el('p', { class: 'im-lado-tit', text: `Na sala (${on.length})` }),
      on.length ? el('div', { class: 'im-na-sala-grade' }, on.map((p) => chip(p.id))) : el('p', { class: 'im-na-sala-vazio', text: 'Ninguém entrou ainda.' })
    ]));
    filhos.push(el('div', { class: 'im-regras' }, [
      el('p', { class: 'im-lado-tit', text: 'Como joga' }),
      el('ol', {}, [
        el('li', { text: 'Todo mundo recebe a mesma palavra. O impostor só recebe uma dica (ou nada).' }),
        el('li', { text: 'Na sua vez, escreva uma palavra sobre a sua. Nada óbvio demais, senão o impostor descobre.' }),
        el('li', { text: 'No fim, vote em quem você acha que é o impostor.' }),
        el('li', { text: '+1 por impostor que você votou. Impostor que escapa ganha +3; pego, pode chutar a palavra e ganhar +2.' })
      ])
    ]));
    box.replaceChildren(...filhos);
  }

  // ---------- jogadores e placar ----------
  function renderJogadores() {
    const lista = st.jogadores.slice().sort((a, b) => b.pts - a.pts || a.nome.localeCompare(b.nome));
    $('n-jogadores').textContent = '(' + st.jogadores.filter((p) => p.on).length + ' on)';
    $('jogadores').replaceChildren(...lista.map((p) => {
      const fora = st.r && st.fase !== 'lobby' && !p.joga;
      const li = el('li', { class: 'im-j' + (p.on ? '' : ' im-j-off') + (fora ? ' im-j-fora' : '') + (eu && p.id === eu.id ? ' im-j-eu' : '') }, [
        chip(p.id), p.dono ? el('span', { class: 'im-tag', text: 'host' }) : null,
        p.robo ? el('span', { class: 'im-tag', text: 'robô' }) : null,
        fora ? el('span', { class: 'im-tag', text: 'assistindo' }) : null,
        el('b', { class: 'im-j-pts', text: String(p.pts) })
      ]);
      if (host && !(eu && p.id === eu.id)) {
        const x = el('button', { type: 'button', class: 'im-j-tirar', title: 'Tirar da sala', 'aria-label': 'Tirar ' + p.nome + ' da sala', text: '×' });
        x.addEventListener('click', () => { if (confirm('Tirar ' + p.nome + ' da sala?')) post('/' + codigo + '/remover', { id: p.id }).catch(() => {}); });
        li.append(x);
      }
      return li;
    }));
  }

  // ---------- host ----------
  const OPCOES = {
    impostores: { box: 'o-impostores', itens: [[1, '1'], [2, '2'], [3, '3']], def: 1 },
    voltas: { box: 'o-voltas', itens: [[1, '1'], [2, '2'], [3, '3']], def: 2 },
    tempo: { box: 'o-tempo', itens: [[20, '20s'], [30, '30s'], [45, '45s'], [60, '60s']], def: 30 },
    tempoVoto: { box: 'o-voto', itens: [[30, '30s'], [60, '60s'], [90, '90s'], [120, '2min']], def: 60 },
    dica: { box: 'o-dica', itens: [['1', 'Uma dica'], ['0', 'Nada (difícil)']], def: '1' },
    chute: { box: 'o-chute', itens: [['1', 'Sim'], ['0', 'Não']], def: '1' }
  };
  let categorias = [];
  const configLocal = () => {
    const c = {};
    for (const [k, o] of Object.entries(OPCOES)) c[k] = Kit.setting('imp-' + k, o.def);
    c.dica = String(c.dica) === '1';
    c.chute = String(c.chute) === '1';
    c.cats = load('imp:cats', []);
    c.proprias = load('imp:proprias', '');
    return c;
  };
  async function mandarConfig(parcial) {
    if (!host) return;
    const r = await fetch(API + '/' + codigo + '/config', { method: 'POST', headers: { 'Content-Type': 'text/plain', 'X-Dono': host.dono }, body: JSON.stringify(parcial) });
    return r.ok ? r.json() : null;
  }
  let configMontada = false;
  async function montarConfig() {
    if (configMontada) return;
    configMontada = true;
    for (const [k, o] of Object.entries(OPCOES)) {
      seg(o.box, o.itens, 'imp-' + k, o.def, (v) => {
        const val = k === 'dica' || k === 'chute' ? String(v) === '1' : Number(v);
        mandarConfig({ [k]: val });
      });
    }
    const bCant = el('button', { type: 'button', class: 'btn btn-ghost im-mini', text: 'Posicionar debaixo da câmera' });
    bCant.addEventListener('click', abrirAjuste);
    $('host').insertBefore(el('div', { class: 'im-eu' }, [el('p', { class: 'im-lado-tit', text: 'Cantinho secreto' }), el('p', { class: 'note', text: 'Sua carta aparece num cantinho que fica debaixo da sua câmera: na live, a câmera cobre.' }), bCant]), $('eu-host'));
    $('proprias').value = load('imp:proprias', '');
    $('proprias-salvar').addEventListener('click', async () => {
      save('imp:proprias', $('proprias').value);
      const r = await mandarConfig({ proprias: $('proprias').value });
      $('proprias-info').textContent = r ? `${r.config.proprias.length} palavra${r.config.proprias.length === 1 ? '' : 's'} salva${r.config.proprias.length === 1 ? '' : 's'}.` : 'Não deu para salvar.';
    });
    try { categorias = await (await fetch(API + '/categorias')).json(); } catch { categorias = []; }
    desenharCats();
    $('cats-todas').addEventListener('click', () => {
      const marcadas = load('imp:cats', []);
      save('imp:cats', marcadas.length ? [] : categorias.map((c) => c.id));
      desenharCats();
      mandarConfig({ cats: load('imp:cats', []) });
    });
    // reabrir a página: manda de novo o que está salvo aqui (a sala guarda, mas pode ter mudado em outra aba)
    mandarConfig(configLocal());
    // robôs de teste: só com ?teste=1 no endereço (para testar sozinho, sem aparecer na live)
    if (url.searchParams.get('teste') === '1') {
      const box = el('div', { class: 'im-eu' }, [el('p', { class: 'im-lado-tit', text: 'Teste: robôs que jogam sozinhos' })]);
      const linha = el('div', { class: 'im-barra-acoes' });
      const b = (txt, body) => { const x = el('button', { type: 'button', class: 'btn btn-ghost im-mini', text: txt }); x.addEventListener('click', () => post('/' + codigo + '/robos', body).catch(() => {})); return x; };
      linha.append(b('+1 robô', { n: 1 }), b('+3 robôs', { n: 3 }), b('Tirar robôs', { tirar: true }));
      box.append(linha);
      $('host').append(box);
    }
  }
  function desenharCats() {
    const marcadas = load('imp:cats', []);
    const todas = !marcadas.length;
    $('cats-todas').textContent = todas ? 'desmarcar todas' : 'todas';
    $('o-cats').replaceChildren(...categorias.map((c) => {
      const on = todas || marcadas.includes(c.id);
      const b = el('button', { type: 'button', class: 'seg-btn', 'aria-pressed': String(on), text: c.emoji + ' ' + c.nome });
      b.addEventListener('click', () => {
        let m = load('imp:cats', []);
        if (!m.length) m = categorias.map((x) => x.id); // "todas" vira a lista inteira para poder tirar uma
        m = m.includes(c.id) ? m.filter((x) => x !== c.id) : m.concat(c.id);
        if (m.length === categorias.length) m = [];
        if (!m.length && marcadas.length === 1 && marcadas[0] === c.id) m = []; // desmarcou a última: volta para todas
        save('imp:cats', m);
        desenharCats();
        mandarConfig({ cats: m });
      });
      return b;
    }));
  }

  function renderHost() {
    const box = $('host-acoes');
    const r = st.r, f = st.fase;
    const btn = (txt, cls, fn) => { const b = el('button', { type: 'button', class: 'btn ' + cls, text: txt }); b.addEventListener('click', async () => { b.disabled = true; try { await fn(); } catch (e) { $('host-erro').textContent = erroTxt(e) + (e.minimo ? ` Precisa de ${e.minimo} pessoas on (tem ${e.tem}).` : ''); } b.disabled = false; }); return b; };
    const erro = el('p', { class: 'note error', id: 'host-erro', role: 'alert' });
    const filhos = [];
    if (f === 'lobby' || f === 'resultado') {
      filhos.push(btn(f === 'lobby' ? 'Começar rodada' : 'Próxima rodada', 'btn-live btn-big', () => post('/' + codigo + '/comecar')));
      if (f === 'resultado') filhos.push(btn('Voltar para a sala de espera', 'btn-ghost', () => post('/' + codigo + '/lobby')));
      if (f === 'lobby' && st.jogadores.some((p) => p.pts)) filhos.push(btn('Zerar placar', 'btn-ghost', () => confirm('Zerar o placar de todo mundo?') && post('/' + codigo + '/lobby', { zerar: true })));
    } else if (f === 'dicas') {
      filhos.push(btn('Pular a vez', 'btn-ghost', () => post('/' + codigo + '/pular')));
      filhos.push(btn('Ir para a votação', 'btn-ghost', () => post('/' + codigo + '/votacao')));
    } else if (f === 'votacao') {
      filhos.push(btn('Encerrar votação', 'btn-sun', () => post('/' + codigo + '/encerrar')));
    } else if (f === 'chute') {
      filhos.push(btn('Encerrar agora', 'btn-ghost', () => post('/' + codigo + '/encerrar')));
    }
    if (f !== 'lobby' && f !== 'resultado') filhos.push(btn('Cancelar rodada', 'btn-ghost im-perigo', () => confirm('Cancelar a rodada (ninguém ganha ponto)?') && post('/' + codigo + '/lobby')));
    const antes = $('host-erro') ? $('host-erro').textContent : '';
    box.replaceChildren(...filhos, erro);
    if (box.dataset.fase === f) erro.textContent = antes;
    box.dataset.fase = f;
    // no meio da rodada, as configurações ficam fechadas (valem para a próxima)
    const cfg = $('config');
    if (cfg.dataset.fase !== f) { cfg.open = f === 'lobby'; cfg.dataset.fase = f; }
  }

  // o host também pode jogar (ou só apresentar)
  function renderEuHost() {
    const box = $('eu-host');
    const chave = eu ? 'jogando' : 'apresentando';
    if (box.dataset.modo === chave) return;
    box.dataset.modo = chave;
    if (eu) {
      const b = el('button', { type: 'button', class: 'btn btn-ghost im-mini', text: 'Só apresentar (sair do jogo)' });
      b.addEventListener('click', async () => {
        try { await post('/' + codigo + '/sair'); } catch { /* já saiu */ }
        localStorage.removeItem(chaveJog(codigo));
        eu = null;
        conectar();
      });
      box.replaceChildren(el('p', { class: 'im-lado-tit', text: 'Você está jogando' }), el('p', { class: 'note', text: 'Sua carta aparece só no cantinho debaixo da câmera. Na votação, aperte a tecla da pessoa: a tela só mostra "Você votou ●●●●●".' }), b);
    } else {
      const inp = el('input', { class: 'im-input', maxlength: '18', placeholder: 'Seu nome no jogo', value: load('imp:nome', '') || canalKick() });
      const err = el('p', { class: 'note error', role: 'alert' });
      const b = el('button', { type: 'button', class: 'btn im-mini', text: 'Voltar a jogar' });
      b.addEventListener('click', async () => {
        try { await entrar(inp.value.trim()); conectar(); if (!load(CANT_KEY, null)) abrirAjuste(); } catch (e) { err.textContent = erroTxt(e); }
      });
      box.replaceChildren(el('p', { class: 'im-lado-tit', text: 'Você está só apresentando' }), el('div', { class: 'im-vez-linha' }, [inp, b]), err);
    }
  }

  // ---------- cantinho secreto ----------
  // O host joga na janela que vai para a live. A carta dele aparece num cantinho que ele arrasta para debaixo
  // da câmera: no monitor dele dá para ler, e na live a câmera (que fica por cima no OBS) cobre.
  const CANT_KEY = 'conteudinho:cam-box'; // a mesma caixinha do Cidade Dorme, da Mímica e do Desenha aí
  const cant = el('div', { class: 'cd-cantinho', id: 'cantinho' });
  cant.hidden = true;
  document.body.append(cant);
  let cantAjuste = false, arrasto = null;
  function posCant() {
    const p = load(CANT_KEY, null) || { x: innerWidth - 340, y: innerHeight - 230, w: 300, h: 170 };
    const w = Math.min(p.w, innerWidth), h = Math.min(p.h, innerHeight);
    Object.assign(cant.style, { width: w + 'px', height: h + 'px', left: Math.max(0, Math.min(innerWidth - w, p.x)) + 'px', top: Math.max(0, Math.min(innerHeight - h, p.y)) + 'px' });
  }
  function salvarCant() {
    const r = cant.getBoundingClientRect();
    save(CANT_KEY, { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) });
  }
  addEventListener('resize', () => { if (!cant.hidden) posCant(); });
  function abrirAjuste() {
    cantAjuste = true;
    posCant();
    cant.hidden = false;
    cant.classList.add('cd-cantinho-ajuste');
    const pronto = el('button', { type: 'button', class: 'btn im-mini', text: 'Pronto' });
    pronto.addEventListener('click', () => { salvarCant(); cantAjuste = false; cant.classList.remove('cd-cantinho-ajuste'); renderCant(); });
    cant.replaceChildren(
      el('p', { class: 'cd-cant-tit', text: '📷 Arraste para debaixo da sua câmera' }),
      el('p', { class: 'cd-cant-txt', text: 'Sua carta (a palavra, ou se você é o impostor) aparece aqui durante a rodada. Na live, a câmera cobre este cantinho. Puxe a ponta de baixo para mudar o tamanho.' }),
      pronto,
      el('span', { class: 'cd-cant-alca', 'aria-hidden': 'true' })
    );
  }
  cant.addEventListener('pointerdown', (e) => {
    if (!cantAjuste || e.target.closest('button')) return;
    arrasto = { tam: e.target.classList.contains('cd-cant-alca'), x: e.clientX, y: e.clientY, r: cant.getBoundingClientRect() };
    cant.setPointerCapture(e.pointerId);
    e.preventDefault();
  });
  cant.addEventListener('pointermove', (e) => {
    if (!arrasto) return;
    const dx = e.clientX - arrasto.x, dy = e.clientY - arrasto.y, r = arrasto.r, W = innerWidth, H = innerHeight;
    if (arrasto.tam) {
      cant.style.width = Math.min(Math.max(140, r.width + dx), W - r.left) + 'px';
      cant.style.height = Math.min(Math.max(80, r.height + dy), H - r.top) + 'px';
    } else {
      cant.style.left = Math.min(Math.max(0, r.left + dx), W - r.width) + 'px';
      cant.style.top = Math.min(Math.max(0, r.top + dy), H - r.height) + 'px';
    }
  });
  const soltar = () => { if (arrasto) { arrasto = null; salvarCant(); } };
  cant.addEventListener('pointerup', soltar);
  cant.addEventListener('pointercancel', soltar);
  function renderCant() {
    const mostra = !!(host && st && souJogador() && ['dicas', 'votacao', 'chute'].includes(st.fase) && carta && carta.n === st.r.n);
    if (cantAjuste) {
      // esqueceu de apertar "Pronto" e a rodada começou: guarda onde ele deixou e já mostra a carta ali
      if (!mostra || arrasto) return;
      salvarCant(); cantAjuste = false; cant.classList.remove('cd-cantinho-ajuste');
    }
    cant.hidden = !mostra;
    if (!mostra) return;
    posCant();
    const imp = carta.papel === 'impostor';
    const linhas = [el('p', { class: 'cd-cant-velho', text: (carta.emoji || '') + ' ' + (carta.cat || '') })];
    if (imp) {
      linhas.push(el('p', { class: 'cd-cant-papel cd-cant-assassino', text: '🕵️ Você é o impostor' }));
      linhas.push(el('p', { class: 'cd-cant-esc', text: carta.dica ? 'Dica: ' + carta.dica : 'Sem dica!' }));
      if (carta.outros) linhas.push(el('p', { class: 'cd-cant-velho', text: `Tem mais ${carta.outros} impostor${carta.outros > 1 ? 'es' : ''} (vocês não sabem quem).` }));
    } else {
      linhas.push(el('p', { class: 'cd-cant-velho', text: 'A palavra é' }));
      linhas.push(el('p', { class: 'cd-cant-papel im-cant-palavra', text: carta.palavra }));
    }
    cant.replaceChildren(...linhas);
  }

  // ---------- barra ----------
  $('copiar').addEventListener('click', async () => {
    const link = location.origin + '/impostor?sala=' + codigo;
    try { await navigator.clipboard.writeText(link); $('copiar').textContent = 'Copiado!'; }
    catch { prompt('Copie o link:', link); }
    setTimeout(() => { $('copiar').textContent = 'Copiar link'; }, 1600);
  });
  $('esconder-codigo').addEventListener('click', (e) => {
    const on = !document.body.classList.contains('im-sem-codigo');
    document.body.classList.toggle('im-sem-codigo', on);
    e.target.setAttribute('aria-pressed', String(on));
    e.target.textContent = on ? 'Mostrar código' : 'Esconder código';
  });
  const sonsOn = () => load('conteudinho:sons', true) !== false;
  const mostrarSons = () => { $('sons').textContent = sonsOn() ? '🔊 Sons' : '🔇 Sons'; $('sons').setAttribute('aria-pressed', String(sonsOn())); };
  $('sons').addEventListener('click', () => { save('conteudinho:sons', !sonsOn()); mostrarSons(); if (sonsOn()) sfx('acerto'); });
  mostrarSons();
  $('sair').addEventListener('click', async () => {
    if (!confirm(host ? 'Sair da página da sala? (ela continua aberta: dá para voltar pela página do Impostor)' : 'Sair da sala?')) return;
    if (eu && !host) { try { await post('/' + codigo + '/sair'); } catch { /* já saiu */ } localStorage.removeItem(chaveJog(codigo)); }
    location.assign('/impostor');
  });

  // ---------- começo ----------
  (async function iniciar() {
    const h = load('imp:host', null);
    if (codigo && h && h.sala === codigo) host = h;
    const velho = codigo ? load(chaveJog(codigo), null) : null;
    if (codigo && (host || velho)) {
      try {
        const r = await fetch(API + '/' + codigo);
        if (!r.ok) throw new Error();
        if (velho) {
          try { await entrar(velho.nome); } catch { localStorage.removeItem(chaveJog(codigo)); eu = null; }
        }
        if (host || eu) { abrirSala(); return; }
      } catch {
        if (host) { localStorage.removeItem('imp:host'); host = null; }
      }
    }
    mostrarInicio();
  })();

  // test hook
  window.__imp = { get st() { return st; }, get eu() { return eu; }, get carta() { return carta; } };
})();
