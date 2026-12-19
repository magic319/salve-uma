/*
 * Cidade Dorme: a página do host (cria a sala, configura, mostra na live) e a dos jogadores (entram
 * pelo link ou código, cada um na sua tela). O servidor (lib/cidade.js) narra e manda em tudo; aqui só
 * mostra a sala e o que é só meu (papel, escolha da noite), e manda as escolhas.
 */
(function () {
  const { $, el, load, save, seg, sfx, timerSound } = window.Kit;
  const API = '/api/cidade';
  const PAPEIS = {
    assassino: { nome: 'Assassino', emoji: '🔪', desc: 'À noite, escolha com os outros assassinos quem vai morrer. De dia, finja que é da cidade.' },
    medico: { nome: 'Médico', emoji: '💉', desc: 'À noite, escolha alguém para proteger (pode ser você). Não vale a mesma pessoa duas noites seguidas.' },
    detetive: { nome: 'Detetive', emoji: '🔎', desc: 'À noite, investigue alguém e descubra se é assassino. Cuidado ao contar: os assassinos vão atrás de você.' },
    cidadao: { nome: 'Cidadão', emoji: '🏠', desc: 'À noite, marque em quem você desconfia (ninguém vê; de manhã sai só o mais desconfiado). De dia, descubra os assassinos e vote neles.' }
  };
  const ERROS = {
    'sala-nao-existe': 'Essa sala não existe (ou já acabou). Confira o código.',
    'nome-invalido': 'Escolha um nome com pelo menos 2 letras.',
    'nome-em-uso': 'Já tem alguém com esse nome na sala.',
    'sala-cheia': 'A sala está cheia (máximo de 20 pessoas).',
    expulso: 'O host tirou você dessa sala.',
    'entre-de-novo': 'Você saiu da sala. Entre de novo.',
    'poucos-jogadores': 'Faltam jogadores.',
    'fora-de-hora': 'Já passou dessa parte.',
    'protegeu-ontem': 'Você protegeu essa pessoa na noite passada. Escolha outra.',
    'ja-investigou': 'Você já investigou alguém esta noite.',
    'alvo-invalido': 'Não dá para escolher essa pessoa.',
    'voto-invalido': 'Não dá para votar nessa pessoa.',
    devagar: 'Calma, uma mensagem por vez.',
    'muitas-salas': 'O site está com salas demais agora. Tente de novo em alguns minutos.'
  };
  const erroTxt = (e) => ERROS[e && e.error] || 'Não deu certo. Tente de novo.';

  // ---------- estado ----------
  const url = new URL(location.href);
  let codigo = (url.searchParams.get('sala') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  let host = null;   // { sala, dono }
  let cred = null;   // { id, chave, nome }
  let st = null;     // a sala (pública)
  let meu = null;    // o que é só meu
  let desvio = 0, fonte = null, ultimaFase = '', ultimaN = -1;

  const chaveJog = (c) => 'cd:j:' + c;
  async function api(caminho, body) {
    const headers = { 'Content-Type': 'application/json' };
    if (host && host.sala === codigo) headers['X-Dono'] = host.dono;
    if (cred) headers['X-Jogador'] = cred.id + ':' + cred.chave;
    const r = await fetch(API + caminho, { method: body ? 'POST' : 'GET', headers, body: body ? JSON.stringify(body) : undefined, cache: 'no-store' });
    let j = {};
    try { j = await r.json(); } catch { /* sem corpo */ }
    if (!r.ok) throw Object.assign(j || {}, { status: r.status });
    return j;
  }
  const post = (c, b) => api(c, b || {});

  // ---------- início ----------
  function mostrarInicio() {
    $('inicio').hidden = false;
    $('sala').hidden = true;
    $('e-codigo').value = codigo;
    const salvo = load('cd:nome', '');
    if (salvo) $('e-nome').value = salvo;
    $('c-nome').value = salvo || canalKick();
    (codigo ? $('e-nome') : $('e-codigo')).focus();
    const h = load('cd:host', null);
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
  function canalKick() { try { return String((JSON.parse(localStorage.getItem('conteudinho:live')) || {}).channel || '').slice(0, 25); } catch { return ''; } }
  // criar a sala já coloca o streamer no jogo: ele joga nesta janela, com o papel no cantinho debaixo da câmera
  $('criar').addEventListener('click', async () => {
    const nome = $('c-nome').value.trim();
    $('criar-erro').textContent = '';
    if (nome.replace(/[^\p{L}\p{N}]/gu, '').length < 2) { $('criar-erro').textContent = erroTxt({ error: 'nome-invalido' }); $('c-nome').focus(); return; }
    $('criar').disabled = true;
    try {
      const r = await post('/sala');
      host = { sala: r.sala, dono: r.dono };
      codigo = r.sala;
      cred = null;
      save('cd:host', host);
      await post('/' + codigo + '/config', configLocal());
      try { await entrar(nome); } catch (e) { $('criar-erro').textContent = erroTxt(e); }
      abrirSala();
      if (cred && !load(CANT_KEY, null)) abrirAjuste();
    } catch (e) { $('criar-erro').textContent = erroTxt(e); }
    $('criar').disabled = false;
  });
  $('e-codigo').addEventListener('input', (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6); });
  $('f-entrar').addEventListener('submit', async (e) => {
    e.preventDefault();
    const c = $('e-codigo').value, nome = $('e-nome').value.trim();
    $('entrar-erro').textContent = '';
    if (c.length !== 6) { $('entrar-erro').textContent = 'O código tem 6 letras e números.'; return; }
    codigo = c;
    if (!(host && host.sala === c)) host = null;
    try { await entrar(nome); abrirSala(); } catch (err) { $('entrar-erro').textContent = erroTxt(err); }
  });
  async function entrar(nome) {
    const velho = load(chaveJog(codigo), null);
    const r = await post('/' + codigo + '/entrar', { nome, id: velho && velho.id, chave: velho && velho.chave });
    cred = { id: r.id, chave: r.chave, nome: r.nome };
    save(chaveJog(codigo), cred);
    save('cd:nome', nome);
  }
  function abrirSala() {
    $('inicio').hidden = true;
    $('sala').hidden = false;
    if (url.searchParams.get('sala') !== codigo) { url.searchParams.set('sala', codigo); history.replaceState(null, '', url); }
    document.body.classList.add('im-na-sala');
    $('host').hidden = !host;
    $('esconder-codigo').hidden = !host;
    $('codigo').textContent = codigo;
    $('link').textContent = location.host + '/cidade-dorme?sala=' + codigo;
    if (host) montarConfig();
    conectar();
  }

  // ---------- ao vivo ----------
  function conectar() {
    if (fonte) fonte.close();
    meu = null;
    const q = cred ? '?j=' + encodeURIComponent(cred.id) + '&k=' + encodeURIComponent(cred.chave) : '';
    fonte = new EventSource(API + '/' + codigo + '/ao-vivo' + q);
    fonte.onmessage = (ev) => {
      try { st = JSON.parse(ev.data); } catch { return; }
      desvio = st.agora - Date.now();
      if (cred && !st.jogadores.some((p) => p.id === cred.id)) {
        const nome = cred.nome;
        cred = null;
        meu = null;
        localStorage.removeItem(chaveJog(codigo));
        if (!host) { saiu(nome); return; }
      }
      render();
    };
    fonte.addEventListener('eu', (ev) => {
      try { meu = JSON.parse(ev.data); } catch { return; }
      renderMeu();
      renderVoto();
      renderTeclado();
      renderCant();
    });
    fonte.onerror = () => {
      fetch(API + '/' + codigo).then((r) => {
        if (r.status !== 404) return;
        fonte.close();
        $('status').textContent = 'A sala acabou (o site pode ter sido atualizado). Crie ou entre numa sala nova.';
        if (host) { localStorage.removeItem('cd:host'); host = null; }
        setTimeout(() => location.assign('/cidade-dorme'), 3500);
      }).catch(() => {});
    };
  }
  function saiu(nome) {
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
  const papelTag = (papel) => papel ? el('span', { class: 'im-tag cd-tag-' + papel, text: PAPEIS[papel].emoji + ' ' + PAPEIS[papel].nome }) : null;
  const vivos = () => st.j ? st.j.ordem.filter((id) => { const p = jog(id); return p && p.vivo; }) : [];
  // cada pessoa da partida tem uma tecla (na ordem da cidade); à noite, apertar a tecla escolhe a pessoa sem mostrar quem
  const TECLAS = '1234567890QWERTYUIOP';
  const teclaDe = (id) => (st && st.j ? TECLAS[st.j.ordem.indexOf(id)] || '' : '');
  const idDaTecla = (k) => { const i = TECLAS.indexOf(k); const id = i < 0 || !st.j ? null : st.j.ordem[i]; return id && teclaDe(id) ? id : null; };
  const joga = () => !!(meu && meu.papel && cred);
  const ativa = () => ['papeis', 'noite', 'amanhecer', 'dia', 'votacao', 'eliminado'].includes(st.fase);

  // ---------- desenhar ----------
  function render() {
    if (!st) return;
    if (st.j && st.j.n !== ultimaN) { ultimaN = st.j.n; fecharMeu(); }
    if (st.fase !== ultimaFase) {
      fecharMeu(); // a cada parte nova o painel secreto fecha (não fica aberto na live)
      cantAviso = '';
      if (st.fase === 'noite') sfx('fim');
      else if (['amanhecer', 'eliminado', 'fim', 'papeis'].includes(st.fase)) sfx('revela');
      else if (st.fase === 'votacao') { sfx('acerto'); if (navigator.vibrate && meu && meu.vivo) navigator.vibrate(80); }
      ultimaFase = st.fase;
    }
    document.body.dataset.fase = st.fase;
    $('codigo-box').classList.toggle('im-codigo-grande', st.fase === 'lobby');
    renderStatus();
    renderAnuncio();
    renderMeu();
    renderVoto();
    renderTeclado();
    renderCant();
    renderCidade();
    renderEventos();
    renderFim();
    renderEspera();
    renderJogadores();
    if (host) { renderHost(); renderEuHost(); }
  }

  const relogio = () => el('span', { class: 'im-relogio', id: 'relogio' });
  setInterval(() => {
    const t = $('relogio');
    if (!t || !st || !st.j || !st.j.fim) return;
    const falta = Math.max(0, Math.ceil((st.j.fim - agora()) / 1000));
    t.textContent = falta >= 60 ? Math.floor(falta / 60) + ':' + String(falta % 60).padStart(2, '0') : falta + 's';
    t.classList.toggle('im-relogio-fim', falta <= 5);
    if (st.fase === 'votacao' || st.fase === 'noite') timerSound(falta);
  }, 250);

  const NOME_FASE = { papeis: 'Os papéis', noite: 'Noite', amanhecer: 'Amanheceu', dia: 'Dia', votacao: 'Votação', eliminado: 'Votação', fim: 'Fim de jogo' };
  function renderStatus() {
    const box = $('status');
    box.replaceChildren();
    if (st.fase === 'lobby') {
      const n = st.jogadores.filter((p) => p.on).length;
      box.append(el('span', { class: 'im-fase', text: 'Sala de espera' }), el('span', { text: n < st.minimo ? `Esperando jogadores: ${n} de pelo menos ${st.minimo}` : `${n} na sala. ${host ? 'Pode começar quando quiser.' : 'Esperando o host começar.'}` }));
      return;
    }
    const j = st.j;
    const c = j.contagem;
    box.append(...[
      el('span', { class: 'im-fase', text: (st.fase === 'noite' ? '🌙 ' : st.fase === 'fim' ? '' : '☀️ ') + NOME_FASE[st.fase] + (st.fase === 'fim' || st.fase === 'papeis' ? '' : ' ' + j.dia) }),
      el('span', { class: 'im-sub', text: `${j.vivos} vivos · ${c.assassinos} assassino${c.assassinos > 1 ? 's' : ''}${c.medico ? ' · médico' : ''}${c.detetive ? ' · detetive' : ''}` }),
      st.fase === 'votacao' ? el('span', { class: 'im-davez', text: `${j.votaram} de ${j.vivos} votaram` }) : null,
      j.fim ? relogio() : null
    ].filter(Boolean));
  }

  // o anúncio grande do meio da tela
  function renderAnuncio() {
    const box = $('anuncio');
    const a = st.j && st.j.anuncio;
    if (!a || st.fase === 'lobby' || st.fase === 'fim') { box.replaceChildren(); box.className = 'cd-anuncio'; box.dataset.chave = ''; return; }
    const chave = st.fase + ':' + (st.j.dia || 0) + ':' + st.j.n;
    if (box.dataset.chave === chave) return;
    box.dataset.chave = chave;
    box.className = 'cd-anuncio cd-anuncio-' + st.fase;
    const suspeitoDe = (ev) => ev.suspeito ? el('p', { class: 'cd-anuncio-sub' }, ['🤔 Os cidadãos desconfiam de ', chip(ev.suspeito)]) : null;
    const papelDe = (ev) => ev.papel ? el('span', { class: 'cd-anuncio-papel' }, ['Era ', papelTag(ev.papel)]) : null;
    let filhos = [];
    if (a.tipo === 'papeis') filhos = [el('p', { class: 'cd-anuncio-tit', text: 'Olhem seus papéis!' }), el('p', { class: 'cd-anuncio-sub', text: 'Cada um vê o seu na página do jogo, em segredo. A primeira noite já vai começar.' })];
    else if (a.tipo === 'noite') filhos = [el('p', { class: 'cd-anuncio-tit', text: '🌙 A cidade dorme…' }), el('p', { class: 'cd-anuncio-sub', text: 'Todo mundo: abra a página do jogo e faça sua escolha. Ninguém sabe quem está matando, protegendo ou só desconfiando.' })];
    else if (a.tipo === 'amanhecer') filhos = a.morto
      ? [el('p', { class: 'cd-anuncio-tit' }, ['☀️ Amanheceu. ', chip(a.morto, 'cd-chip-grande'), ' morreu esta noite.']), papelDe(a), suspeitoDe(a)]
      : [el('p', { class: 'cd-anuncio-tit', text: '☀️ Amanheceu. Ninguém morreu esta noite!' }), suspeitoDe(a)];
    else if (a.tipo === 'dia') filhos = [el('p', { class: 'cd-anuncio-tit', text: `☀️ Dia ${a.dia}: discutam no chat!` }), el('p', { class: 'cd-anuncio-sub', text: 'Quem são os assassinos? Falem no chat da live. Depois vem a votação.' })];
    else if (a.tipo === 'votacao') filhos = [el('p', { class: 'cd-anuncio-tit', text: 'Votação: quem sai da cidade?' }), el('p', { class: 'cd-anuncio-sub', text: 'Quem está vivo vota na página do jogo. Empate: ninguém sai.' })];
    else if (a.tipo === 'eliminado') filhos = a.morto
      ? [el('p', { class: 'cd-anuncio-tit' }, ['A cidade tirou ', chip(a.morto, 'cd-chip-grande'), '.']), papelDe(a)]
      : [el('p', { class: 'cd-anuncio-tit', text: a.empate ? 'Empate! Ninguém saiu da cidade.' : 'Ninguém saiu da cidade.' })];
    else if (a.tipo === 'fim') filhos = [el('p', { class: 'cd-anuncio-tit', text: a.vencedor === 'cidade' ? '🏆 A cidade venceu!' : '🔪 Os assassinos venceram!' })];
    box.replaceChildren(...filhos.filter(Boolean));
  }

  // ---------- o que é só meu ----------
  let meuTimer = null, meuFecha = 0;
  const MEU_TEMPO = 10000;
  function abrirMeu() { $('meu').dataset.aberto = 'true'; tocouMeu(); }
  function fecharMeu() { clearInterval(meuTimer); meuTimer = null; $('meu').dataset.aberto = 'false'; }
  // fecha sozinho depois de 10 s sem mexer
  function tocouMeu() {
    meuFecha = Date.now() + MEU_TEMPO;
    if (meuTimer) return;
    meuTimer = setInterval(() => {
      const falta = Math.max(0, meuFecha - Date.now());
      $('meu-tempo').style.width = (falta / MEU_TEMPO * 100) + '%';
      if (!falta) fecharMeu();
    }, 100);
  }
  $('meu-ver').addEventListener('click', abrirMeu);
  $('meu-esconder').addEventListener('click', fecharMeu);
  $('meu-aberto').addEventListener('pointerdown', tocouMeu);
  $('meu-aberto').addEventListener('keydown', tocouMeu);

  function renderMeu() {
    const box = $('meu');
    const tem = !!(st && meu && meu.papel && (ativa() || st.fase === 'fim'));
    box.hidden = !tem || st.fase === 'fim' || !!host; // o host (a tela da live) vê o papel no cantinho debaixo da câmera
    if (box.hidden) return;
    const P = PAPEIS[meu.papel];
    const noite = st.fase === 'noite' && meu.vivo;
    const temAcao = noite; // todo mundo escolhe alguém à noite (o cidadão marca em quem desconfia)
    $('meu-chamada').textContent = !meu.vivo ? 'Toque para ver (você morreu)' : noite ? 'Toque para ver seu papel e fazer sua ação' : 'Toque para ver seu papel';
    // (a capa é igual para todo mundo à noite: nada nela pode mostrar se a pessoa tem ação, senão a live descobre o papel do streamer)
    box.classList.toggle('cd-meu-morto', !meu.vivo);
    $('meu-papel').replaceChildren(
      el('span', { class: 'cd-papel-emoji', text: P.emoji }),
      el('div', {}, [el('strong', { text: P.nome }), el('p', { text: P.desc })])
    );
    $('meu-papel').className = 'cd-papel cd-papel-' + meu.papel;
    // informações que ficam (parceiros, investigações, quem protegi)
    const info = [];
    if (!meu.vivo) info.push(el('p', { class: 'cd-morto', text: '💀 Você morreu. Pode continuar assistindo, mas não conte nada no chat!' }));
    if (meu.papel === 'assassino') info.push(el('p', { class: 'cd-info' }, meu.parceiros.length ? ['Seus parceiros: ', ...meu.parceiros.flatMap((id, i) => [i ? ', ' : '', chip(id)])] : ['Você é o único assassino.']));
    if (meu.papel === 'detetive' && meu.investigacoes.length) info.push(el('ul', { class: 'cd-invest' }, meu.investigacoes.map((i) => el('li', {}, [el('span', { class: 'im-sub', text: 'Noite ' + i.dia + ': ' }), chip(i.id), i.assassino ? el('b', { class: 'cd-sim', text: ' é assassino!' }) : el('span', { class: 'cd-nao', text: ' não é assassino' })]))));
    if (meu.papel === 'medico' && meu.ultimoProtegido && noite) info.push(el('p', { class: 'cd-info' }, ['Na noite passada você protegeu ', chip(meu.ultimoProtegido), '.']));
    $('meu-info').replaceChildren(...info);
    // a ação da noite
    const acao = $('meu-acao');
    if (!temAcao) {
      acao.replaceChildren();
    } else {
      const perg = { assassino: 'Quem vai morrer esta noite?', medico: 'Quem você vai proteger?', detetive: meu.investigado ? 'Investigação feita' : 'Quem você quer investigar?', cidadao: 'Em quem você desconfia?' }[meu.papel];
      const opcoes = vivos().filter((id) => {
        if (meu.papel === 'assassino') return id !== cred.id && !meu.parceiros.includes(id);
        if (meu.papel === 'detetive' || meu.papel === 'cidadao') return id !== cred.id;
        return true;
      });
      const escolhido = meu.papel === 'assassino' ? meu.alvo : meu.papel === 'medico' ? meu.protegido : meu.papel === 'cidadao' ? meu.suspeita : meu.investigado;
      const grade = el('div', { class: 'im-votar-grade' }, opcoes.map((id) => {
        const bloqueado = (meu.papel === 'medico' && id === meu.ultimoProtegido) || (meu.papel === 'detetive' && meu.investigado && id !== meu.investigado);
        const b = el('button', { type: 'button', class: 'im-voto' + (escolhido === id ? ' im-voto-on cd-voto-' + meu.papel : ''), 'aria-pressed': String(escolhido === id), disabled: bloqueado, style: '--c:' + corDe(id) }, [el('i'), el('span', { text: nomeDe(id) + (id === cred.id ? ' (você)' : '') })]);
        b.addEventListener('click', async () => {
          tocouMeu();
          try { await post('/' + codigo + '/noite', { alvo: id }); } catch (e) { $('meu-erro') && ($('meu-erro').textContent = erroTxt(e)); }
        });
        return b;
      }));
      const fim = meu.papel === 'detetive' && meu.investigado
        ? (() => { const i = meu.investigacoes[meu.investigacoes.length - 1]; return el('p', { class: 'cd-resposta' }, [chip(i.id), i.assassino ? el('b', { class: 'cd-sim', text: ' é assassino!' }) : el('span', { class: 'cd-nao', text: ' não é assassino.' })]); })()
        : el('p', { class: 'note', text: meu.papel === 'cidadao' ? 'Ninguém vê sua escolha. De manhã, aparece só quem foi o mais desconfiado pelos cidadãos.' : escolhido ? 'Escolhido. Dá para trocar até a noite acabar.' : meu.papel === 'assassino' && meu.parceiros.length ? 'Se vocês escolherem pessoas diferentes, vale a mais escolhida (empate: sorteio).' : '' });
      acao.replaceChildren(el('p', { class: 'im-votar-tit', text: perg }), grade, fim, el('p', { class: 'note error', id: 'meu-erro', role: 'alert' }));
    }
  }
  // ---------- modo teclado ----------
  let tecladoMsg = '', tecladoTimer = null, noiteApertada = '';
  const chaveNoite = () => st.j.n + ':' + st.j.dia;
  function escolhiNoite() {
    if (!meu) return false;
    if (host && noiteApertada === chaveNoite()) return true; // apertou alguma tecla esta noite (deu certo ou não, a tela é igual)
    return meu.papel === 'assassino' ? meu.alvo != null : meu.papel === 'medico' ? meu.protegido != null : meu.papel === 'detetive' ? meu.investigado != null : meu.suspeita != null;
  }
  function renderTeclado() {
    const box = $('teclado');
    const noite = st && st.fase === 'noite', voto = st && st.fase === 'votacao';
    const mostra = joga() && meu.vivo && (noite || voto);
    box.hidden = !mostra;
    if (!mostra) return;
    // à noite o texto é o mesmo para qualquer papel: quem vê a live não descobre se é matar, proteger, investigar ou desconfiar
    const linhas = noite
      ? [el('p', { class: 'cd-teclado-tit', text: '🌙 Escolha alguém: aperte a tecla da pessoa' }),
         el('p', { class: 'cd-teclado-st', text: escolhiNoite() ? 'Você escolheu ●●●●● ✔ (outra tecla troca)' : 'Ainda não escolheu.' })]
      : [el('p', { class: 'cd-teclado-tit', text: 'Votação: aperte a tecla de quem sai (ou − para pular)' }),
         el('p', { class: 'cd-teclado-st' }, meu.voto ? ['Você votou em ', meu.voto === 'pular' ? 'ninguém (pular)' : chip(meu.voto), ' ✔'] : ['Ainda não votou.'])];
    if (tecladoMsg) linhas.push(el('p', { class: 'note', text: tecladoMsg }));
    box.replaceChildren(...linhas);
  }
  function avisoTeclado(msg) {
    tecladoMsg = msg;
    clearTimeout(tecladoTimer);
    tecladoTimer = setTimeout(() => { tecladoMsg = ''; renderTeclado(); }, 2500);
    renderTeclado();
  }
  document.addEventListener('keydown', async (e) => {
    if (!joga() || !meu.vivo || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement && document.activeElement.tagName)) return;
    const k = e.key.toUpperCase();
    if (st.fase === 'noite') {
      const id = idDaTecla(k);
      if (!id) return;
      e.preventDefault();
      noiteApertada = chaveNoite();
      // o detetive não troca a investigação: a tela finge que aceitou (uma mensagem diferente entregaria o papel)
      if (meu.papel === 'detetive' && meu.investigado) { cantAviso = 'Você já investigou esta noite.'; renderCant(); avisoTeclado(''); return; }
      try { await post('/' + codigo + '/noite', { alvo: id }); cantAviso = ''; }
      catch {
        // para o host, a tela não muda (a live veria que não deu, e por quê entrega o papel): o aviso vai para o cantinho
        cantAviso = 'Não dá para escolher ' + nomeDe(id) + '. Aperte outra tecla.';
        if (!host) { avisoTeclado('Essa pessoa não pode ser escolhida. Aperte outra tecla.'); return; }
      }
      renderCant();
      avisoTeclado('');
    } else if (st.fase === 'votacao') {
      const pular = k === '-' || k === '_';
      const id = pular ? 'pular' : idDaTecla(k);
      if (!id) return;
      e.preventDefault();
      try { await post('/' + codigo + '/voto', { alvo: id }); avisoTeclado(''); }
      catch { avisoTeclado('Não dá para votar nessa pessoa.'); }
    }
  });

  // ---------- cantinho secreto ----------
  // O host joga na janela que vai para a live. O papel dele aparece num cantinho que ele arrasta para debaixo
  // da câmera: no monitor dele dá para ler, e na live a câmera (que fica por cima no OBS) cobre.
  const CANT_KEY = 'conteudinho:cam-box'; // a mesma caixinha da webcam da Mímica e do Desenha aí: posicionou lá, já vale aqui
  const cant = el('div', { class: 'cd-cantinho', id: 'cantinho' });
  cant.hidden = true;
  document.body.append(cant);
  let cantAjuste = false, cantAviso = '', arrasto = null;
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
      el('p', { class: 'cd-cant-txt', text: 'Seu papel aparece aqui durante a partida e, se você for detetive, o resultado da investigação também. Na live, a câmera cobre este cantinho. Puxe a ponta de baixo para mudar o tamanho.' }),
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
    const mostra = !!(host && st && joga() && ativa());
    if (cantAjuste) {
      // esqueceu de apertar "Pronto" e a rodada começou: guarda onde ele deixou e já mostra a carta ali
      if (!mostra || arrasto) return;
      salvarCant(); cantAjuste = false; cant.classList.remove('cd-cantinho-ajuste');
    }
    cant.hidden = !mostra;
    if (!mostra) return;
    posCant();
    const P = PAPEIS[meu.papel];
    const linhas = [el('p', { class: 'cd-cant-papel cd-cant-' + meu.papel, text: P.emoji + ' ' + P.nome + (meu.vivo ? '' : ' (morto)') })];
    if (meu.papel === 'assassino') linhas.push(el('p', { text: meu.parceiros.length ? 'Parceiros: ' + meu.parceiros.map(nomeDe).join(', ') : 'Você é o único assassino.' }));
    if (meu.papel === 'medico' && meu.ultimoProtegido) linhas.push(el('p', { class: 'cd-cant-velho', text: 'Ontem protegeu: ' + nomeDe(meu.ultimoProtegido) }));
    if (meu.papel === 'detetive') {
      const inv = meu.investigacoes.slice().reverse();
      if (!inv.length) linhas.push(el('p', { class: 'cd-cant-velho', text: 'Investigue à noite: o resultado aparece aqui.' }));
      inv.forEach((i, k) => linhas.push(el('p', { class: k ? 'cd-cant-velho' : 'cd-cant-novo' }, [nomeDe(i.id) + ': ', i.assassino ? el('b', { class: 'cd-sim', text: 'é assassino!' }) : el('span', { class: 'cd-nao', text: 'não é assassino' })])));
    }
    if (st.fase === 'noite' && meu.vivo) {
      const esc = meu.papel === 'assassino' ? meu.alvo : meu.papel === 'medico' ? meu.protegido : meu.papel === 'detetive' ? meu.investigado : meu.suspeita;
      const verbo = { assassino: 'Vai matar', medico: 'Vai proteger', detetive: 'Investigou', cidadao: 'Desconfia de' }[meu.papel];
      if (esc && meu.papel !== 'detetive') linhas.push(el('p', { class: 'cd-cant-esc', text: verbo + ': ' + nomeDe(esc) }));
    }
    if (cantAviso) linhas.push(el('p', { class: 'cd-cant-aviso', text: cantAviso }));
    cant.replaceChildren(...linhas);
  }

  // ---------- votação ----------
  function renderVoto() {
    const box = $('votar');
    const pode = !!(st && st.fase === 'votacao' && meu && meu.papel && meu.vivo);
    box.hidden = !pode;
    if (!pode) return;
    const opcoes = vivos().filter((id) => id !== cred.id);
    const b = (id, rot) => {
      const on = meu.voto === id;
      const x = el('button', { type: 'button', class: 'im-voto' + (on ? ' im-voto-on' : '') + (id === 'pular' ? ' cd-pular' : ''), 'aria-pressed': String(on), style: '--c:' + (id === 'pular' ? '#777' : corDe(id)) }, [el('i'), el('span', { text: rot })]);
      x.addEventListener('click', async () => { try { await post('/' + codigo + '/voto', { alvo: id }); } catch (e) { $('votar-info').textContent = erroTxt(e); } });
      return x;
    };
    $('votar-grade').replaceChildren(...opcoes.map((id) => b(id, nomeDe(id))), b('pular', 'Ninguém (pular)'));
    $('votar-info').textContent = meu.voto ? 'Voto enviado ✔ Dá para trocar até acabar o tempo.' : 'Toque em quem você quer tirar da cidade.';
  }

  // ---------- a cidade (quem está vivo e quem morreu) ----------
  function renderCidade() {
    const box = $('cidade');
    if (!st.j || st.fase === 'lobby') { box.replaceChildren(); return; }
    box.replaceChildren(el('p', { class: 'im-lado-tit', text: 'A cidade' }), el('div', { class: 'cd-grade' }, st.j.ordem.map((id) => {
      const p = jog(id) || { nome: 'Saiu', vivo: false };
      return el('div', { class: 'cd-casa' + (p.vivo ? '' : ' cd-casa-morta') + (cred && id === cred.id ? ' cd-casa-eu' : '') + (p.votou ? ' cd-casa-votou' : '') }, [
        joga() && p.vivo && teclaDe(id) ? el('kbd', { class: 'cd-tecla', text: teclaDe(id) }) : null, chip(id), p.vivo ? null : el('span', { class: 'cd-caveira', text: '💀' }),
        papelTag(p.papel), p.votou ? el('span', { class: 'im-tag im-tag-ok', text: 'votou' }) : null,
        p.on === false && p.vivo ? el('span', { class: 'im-tag', text: 'off' }) : null
      ]);
    })));
  }

  // ---------- o que já aconteceu ----------
  function renderEventos() {
    const box = $('eventos');
    if (!st.j || !st.j.eventos.length || st.fase === 'lobby') { box.replaceChildren(); return; }
    const linhas = st.j.eventos.slice().reverse().map((ev) => {
      const quem = ev.morto ? [chip(ev.morto), ' ', papelTag(ev.papel)] : [];
      if (ev.tipo === 'noite') return el('li', {}, [el('span', { class: 'im-sub', text: 'Noite ' + ev.dia + ': ' }), ...(ev.morto ? [...quem, ' morreu'] : ['ninguém morreu']), ...(ev.suspeito ? [el('span', { class: 'im-sub', text: ' · desconfiaram de ' }), chip(ev.suspeito)] : [])]);
      const votos = Object.entries(ev.votos || {});
      return el('li', {}, [
        el('span', { class: 'im-sub', text: 'Dia ' + ev.dia + ': ' }), ...(ev.morto ? [...quem, ' saiu pela votação'] : [ev.empate ? 'empate, ninguém saiu' : 'ninguém saiu']),
        votos.length ? el('details', { class: 'im-res-votos' }, [el('summary', { text: 'Votos' }), el('ul', {}, votos.map(([a, b]) => el('li', {}, [chip(a), el('span', { class: 'im-seta', text: '→' }), b === 'pular' ? el('span', { class: 'im-sub', text: 'pulou' }) : chip(b)])))]) : null
      ]);
    });
    box.replaceChildren(el('p', { class: 'im-lado-tit', text: 'O que aconteceu' }), el('ul', {}, linhas));
  }

  // ---------- fim ----------
  function renderFim() {
    const box = $('cd-fim');
    if (st.fase !== 'fim' || !st.j) { box.replaceChildren(); box.dataset.n = ''; return; }
    if (box.dataset.n === String(st.j.n)) return;
    box.dataset.n = String(st.j.n);
    const j = st.j, ganhou = j.vencedor;
    const meuTime = meu && meu.papel ? (meu.papel === 'assassino' ? 'assassinos' : 'cidade') : null;
    const pts = Object.entries(j.pontos || {}).sort((a, b) => b[1] - a[1]);
    box.replaceChildren(el('div', { class: 'im-res cd-fim cd-fim-' + ganhou }, [
      el('p', { class: 'im-res-tit', text: ganhou === 'cidade' ? 'A cidade venceu!' : 'Os assassinos venceram!' }),
      meuTime ? el('p', { class: 'im-res-eu', text: meuTime === ganhou ? `Você ganhou! +${j.pontos[cred.id] || 0} ponto${(j.pontos[cred.id] || 0) === 1 ? '' : 's'}` : 'Seu time perdeu dessa vez.' }) : null,
      el('div', { class: 'cd-todos' }, j.ordem.map((id) => { const p = jog(id); return el('span', { class: 'cd-todo' + (p && !p.vivo ? ' cd-casa-morta' : '') }, [chip(id), papelTag(p && p.papel)]); })),
      pts.length ? el('div', { class: 'im-res-pts' }, pts.map(([id, n]) => el('span', { class: 'im-res-pt' }, [chip(id), el('b', { text: '+' + n })]))) : null
    ]));
    if (meuTime === ganhou) sfx('acerto');
  }

  // ---------- sala de espera ----------
  function renderEspera() {
    const box = $('cd-espera');
    if (st.fase !== 'lobby') { box.replaceChildren(); return; }
    const on = st.jogadores.filter((p) => p.on);
    box.replaceChildren(
      cred ? el('p', { class: 'im-espera-eu' }, ['Você está na sala como ', chip(cred.id), '. ', host ? '' : 'Quando o host começar, seu papel aparece aqui.']) : host ? el('p', { class: 'note', text: 'Mostre o código ou o link na live: o chat entra pelo link, com o mesmo nome da Kick. Você está só apresentando; para jogar, use o "Voltar a jogar" no painel ao lado.' }) : '',
      cred && host ? el('p', { class: 'note', text: 'Mostre o código ou o link na live: o chat entra pelo link, com o mesmo nome da Kick. Seu papel aparece só no cantinho debaixo da sua câmera.' }) : '',
      el('div', {}, [el('p', { class: 'im-lado-tit', text: `Na sala (${on.length})` }), on.length ? el('div', { class: 'im-na-sala-grade' }, on.map((p) => chip(p.id))) : el('p', { class: 'im-na-sala-vazio', text: 'Ninguém entrou ainda.' })]),
      el('div', { class: 'im-regras' }, [
        el('p', { class: 'im-lado-tit', text: 'Como joga' }),
        el('ol', {}, [
          el('li', { text: 'Cada um recebe um papel secreto: 🔪 assassino, 💉 médico, 🔎 detetive ou 🏠 cidadão. Os assassinos sabem quem são os outros assassinos.' }),
          el('li', { text: 'À noite, todo mundo escolhe alguém na página do jogo: os assassinos escolhem quem morre, o médico protege, o detetive investiga e os cidadãos marcam em quem desconfiam.' }),
          el('li', { text: 'De dia, todo mundo discute no chat da live e vota em quem sai da cidade. Empate: ninguém sai.' }),
          el('li', { text: 'A cidade vence se tirar todos os assassinos. Os assassinos vencem se ficarem em número igual ao resto.' }),
          el('li', { text: 'Quem morre não conta nada no chat!' })
        ])
      ])
    );
  }

  // ---------- jogadores ----------
  function renderJogadores() {
    const lista = st.jogadores.slice().sort((a, b) => b.pts - a.pts || a.nome.localeCompare(b.nome));
    $('n-jogadores').textContent = '(' + st.jogadores.filter((p) => p.on).length + ' on)';
    $('jogadores').replaceChildren(...lista.map((p) => {
      const fora = st.j && st.fase !== 'lobby' && !p.joga;
      const li = el('li', { class: 'im-j' + (p.on ? '' : ' im-j-off') + (fora ? ' im-j-fora' : '') + (cred && p.id === cred.id ? ' im-j-eu' : '') }, [
        chip(p.id), p.dono ? el('span', { class: 'im-tag', text: 'host' }) : null, p.robo ? el('span', { class: 'im-tag', text: 'robô' }) : null,
        fora ? el('span', { class: 'im-tag', text: 'assistindo' }) : null, p.joga && !p.vivo ? el('span', { text: '💀' }) : null,
        el('b', { class: 'im-j-pts', text: String(p.pts) })
      ]);
      if (host && !(cred && p.id === cred.id)) {
        const x = el('button', { type: 'button', class: 'im-j-tirar', title: 'Tirar da sala', 'aria-label': 'Tirar ' + p.nome + ' da sala', text: '×' });
        x.addEventListener('click', () => { if (confirm('Tirar ' + p.nome + ' da sala?')) post('/' + codigo + '/remover', { id: p.id }).catch(() => {}); });
        li.append(x);
      }
      return li;
    }));
  }

  // ---------- host ----------
  const OPCOES = {
    assassinos: { box: 'o-assassinos', itens: [[1, '1'], [2, '2'], [3, '3']], def: 1 },
    medico: { box: 'o-medico', itens: [['1', 'Sim'], ['0', 'Não']], def: '1' },
    detetive: { box: 'o-detetive', itens: [['1', 'Sim'], ['0', 'Não']], def: '1' },
    tempoNoite: { box: 'o-noite', itens: [[20, '20s'], [30, '30s'], [45, '45s'], [60, '60s']], def: 30 },
    tempoDia: { box: 'o-dia', itens: [[60, '1min'], [90, '1min30'], [120, '2min'], [180, '3min'], [300, '5min']], def: 90 },
    tempoVoto: { box: 'o-voto', itens: [[30, '30s'], [45, '45s'], [60, '60s'], [90, '90s']], def: 45 },
    revelar: { box: 'o-revelar', itens: [['1', 'Sim'], ['0', 'Não']], def: '1' }
  };
  const BOOL = ['medico', 'detetive', 'revelar'];
  const valor = (k, v) => BOOL.includes(k) ? String(v) === '1' : Number(v);
  function configLocal() {
    const c = {};
    for (const [k, o] of Object.entries(OPCOES)) c[k] = valor(k, Kit.setting('cd-' + k, o.def));
    return c;
  }
  let configMontada = false;
  function montarConfig() {
    if (configMontada) return;
    configMontada = true;
    for (const [k, o] of Object.entries(OPCOES)) seg(o.box, o.itens, 'cd-' + k, o.def, (v) => post('/' + codigo + '/config', { [k]: valor(k, v) }).catch(() => {}));
    post('/' + codigo + '/config', configLocal()).catch(() => {});
    const bCant = el('button', { type: 'button', class: 'btn btn-ghost im-mini', text: 'Posicionar debaixo da câmera' });
    bCant.addEventListener('click', abrirAjuste);
    $('host').insertBefore(el('div', { class: 'im-eu' }, [el('p', { class: 'im-lado-tit', text: 'Cantinho secreto' }), el('p', { class: 'note', text: 'Seu papel (e o resultado, se for detetive) aparece num cantinho que fica debaixo da sua câmera: na live, a câmera cobre.' }), bCant]), $('eu-host'));
    if (url.searchParams.get('teste') === '1') {
      const b = (txt, body) => { const x = el('button', { type: 'button', class: 'btn btn-ghost im-mini', text: txt }); x.addEventListener('click', () => post('/' + codigo + '/robos', body).catch(() => {})); return x; };
      $('host').append(el('div', { class: 'im-eu' }, [el('p', { class: 'im-lado-tit', text: 'Teste: robôs que jogam sozinhos' }), el('div', { class: 'im-barra-acoes' }, [b('+1 robô', { n: 1 }), b('+3 robôs', { n: 3 }), b('+6 robôs', { n: 6 }), b('Tirar robôs', { tirar: true })])]));
    }
  }
  function renderHost() {
    const box = $('host-acoes'), f = st.fase;
    const btn = (txt, cls, fn) => { const b = el('button', { type: 'button', class: 'btn ' + cls, text: txt }); b.addEventListener('click', async () => { b.disabled = true; try { await fn(); } catch (e) { $('host-erro').textContent = erroTxt(e) + (e.minimo ? ` Precisa de ${e.minimo} pessoas on (tem ${e.tem}).` : ''); } b.disabled = false; }); return b; };
    const antes = $('host-erro') ? $('host-erro').textContent : '';
    const erro = el('p', { class: 'note error', id: 'host-erro', role: 'alert' });
    const filhos = [];
    if (f === 'lobby' || f === 'fim') {
      filhos.push(btn(f === 'lobby' ? 'Começar partida' : 'Nova partida', 'btn-live btn-big', () => post('/' + codigo + '/comecar')));
      if (f === 'fim') filhos.push(btn('Voltar para a sala de espera', 'btn-ghost', () => post('/' + codigo + '/lobby')));
      if (f === 'lobby' && st.jogadores.some((p) => p.pts)) filhos.push(btn('Zerar placar', 'btn-ghost', () => confirm('Zerar o placar de todo mundo?') && post('/' + codigo + '/lobby', { zerar: true })));
    } else {
      const rot = { papeis: 'Começar a noite agora', noite: 'Amanhecer agora', amanhecer: 'Continuar', dia: 'Ir para a votação', votacao: 'Encerrar votação', eliminado: 'Continuar' }[f];
      filhos.push(btn(rot, f === 'dia' || f === 'votacao' ? 'btn-sun' : 'btn-ghost', () => post('/' + codigo + '/avancar')));
      filhos.push(btn('Cancelar partida', 'btn-ghost im-perigo', () => confirm('Cancelar a partida (ninguém ganha ponto)?') && post('/' + codigo + '/lobby')));
    }
    box.replaceChildren(...filhos, erro);
    if (box.dataset.fase === f) erro.textContent = antes;
    box.dataset.fase = f;
    const cfg = $('config');
    if (cfg.dataset.fase !== f) { cfg.open = f === 'lobby'; cfg.dataset.fase = f; }
  }
  function renderEuHost() {
    const box = $('eu-host');
    const modo = cred ? 'jogando' : 'apresentando';
    if (box.dataset.modo === modo) return;
    box.dataset.modo = modo;
    if (cred) {
      const b = el('button', { type: 'button', class: 'btn btn-ghost im-mini', text: 'Só apresentar (sair do jogo)' });
      b.addEventListener('click', async () => {
        try { await post('/' + codigo + '/sair'); } catch { /* já saiu */ }
        localStorage.removeItem(chaveJog(codigo));
        cred = null;
        conectar();
      });
      box.replaceChildren(el('p', { class: 'im-lado-tit', text: 'Você está jogando' }), el('p', { class: 'note', text: 'Seu papel aparece só no cantinho debaixo da câmera. À noite e na votação, aperte a tecla da pessoa: a tela só mostra "Você escolheu ●●●●●".' }), b);
    } else {
      // o host joga nesta janela (que é a da live): o papel vai para o cantinho debaixo da câmera, e as escolhas pelas teclas
      const inp = el('input', { class: 'im-input', maxlength: '25', placeholder: 'Seu nome na Kick', value: load('cd:nome', '') || canalKick() });
      const err = el('p', { class: 'note error', role: 'alert' });
      const b = el('button', { type: 'button', class: 'btn im-mini', text: 'Voltar a jogar' });
      b.addEventListener('click', async () => { try { await entrar(inp.value.trim()); conectar(); if (!load(CANT_KEY, null)) abrirAjuste(); } catch (e) { err.textContent = erroTxt(e); } });
      box.replaceChildren(el('p', { class: 'im-lado-tit', text: 'Você está só apresentando' }), el('div', { class: 'im-vez-linha' }, [inp, b]), err);
    }
  }

  // ---------- barra ----------
  $('copiar').addEventListener('click', async () => {
    const link = location.origin + '/cidade-dorme?sala=' + codigo;
    try { await navigator.clipboard.writeText(link); $('copiar').textContent = 'Copiado!'; } catch { prompt('Copie o link:', link); }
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
    if (!confirm(host ? 'Sair da página da sala? (ela continua aberta: dá para voltar pela página do Cidade Dorme)' : 'Sair da sala?')) return;
    if (cred && !host) { try { await post('/' + codigo + '/sair'); } catch { /* já saiu */ } localStorage.removeItem(chaveJog(codigo)); }
    location.assign('/cidade-dorme');
  });

  // ---------- começo ----------
  (async function iniciar() {
    const h = load('cd:host', null);
    if (codigo && h && h.sala === codigo) host = h;
    const velho = codigo ? load(chaveJog(codigo), null) : null;
    if (codigo && (host || velho)) {
      try {
        const r = await fetch(API + '/' + codigo);
        if (!r.ok) throw new Error();
        if (velho) { try { await entrar(velho.nome); } catch { localStorage.removeItem(chaveJog(codigo)); cred = null; } }
        if (host || cred) { abrirSala(); return; }
      } catch { if (host) { localStorage.removeItem('cd:host'); host = null; } }
    }
    mostrarInicio();
  })();

  window.__cd = { get st() { return st; }, get meu() { return meu; }, get cred() { return cred; } };
})();
