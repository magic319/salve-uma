// Conteudinho: página inicial com as categorias de jogos e a conexão com o chat da Kick.
(function () {
  const $ = (id) => document.getElementById(id);
  function el(tag, attrs, children) {
    const n = document.createElement(tag);
    Object.entries(attrs || {}).forEach(([k, v]) => {
      if (k === 'class') n.className = v; else if (k === 'text') n.textContent = v; else n.setAttribute(k, v);
    });
    (children || []).forEach((c) => c && n.append(c));
    return n;
  }

  // live: precisa do chat conectado. href: página do jogo (sem href = ainda não existe). novo: borda acesa e a faixa "Novo".
  const CATEGORIES = [
    { key: 'diario', name: 'Desafio do dia', icon: '📅', games: [
      { name: 'Desafio do dia', desc: 'Todo dia um desafio novo de 10 rodadas, só do seu canal. Os seus pontos entram no ranking do dia entre os streamers.', href: '/desafio-do-dia', live: true }
    ] },
    { key: 'jogos', name: 'Jogos', icon: '🎮', games: [
      { name: 'Idiotas Fight', desc: 'Jogo de luta 2D em pixel art com Spiderkong, Magashow, Giobozo, Animefla, Jota Jogadas, Onebacetin, Victor Ludgero e Raphael Brasil. Contra a CPU, com um amigo no mesmo teclado ou online por código de sala.', href: '/idiotas-fight', pc: true, novo: true } // pc: por enquanto só no computador
    ] },
    { key: 'musica', name: 'Música', icon: '🎵', games: [
      { name: 'Salve Uma', desc: 'Um ano por rodada: salve uma música, as outras vão embora. O chat vota pelo número.', href: '/salve-uma', live: false, chat: true },
      { name: 'Qual é a música?', desc: 'Toca um trechinho e o chat tenta acertar a música.', href: '/qual-e-a-musica', live: true },
      { name: 'Que ano é?', desc: 'Toca a música e o chat chuta o ano. Ganha quem chegar mais perto.', href: '/que-ano-e', live: true },
      { name: 'Avaliar álbum', desc: 'Escolha um álbum (ou uma playlist do Spotify) e ouçam juntos, faixa a faixa. Você e o chat dão a nota de 0 a 10 e no fim sai a nota do álbum.', href: '/avaliar-album', chat: true },
      { name: 'Copa das Músicas', desc: 'As 128 maiores músicas de 2026 num mata-mata até sobrar uma. O chat vota em cada confronto, dá para juntar vários streamers na mesma Copa ou jogar só com os amigos, sem live.', href: '/copa-das-musicas', chat: true, amigos: true, novo: true }, // amigos: também dá para jogar sem live (abre sem o chat)
      { name: 'Quem é o artista?', desc: 'A foto de um cantor, cantora ou rapper começa embaçada e vai ficando nítida. O chat diz quem é.', href: '/quem-e-o-artista', live: true, novo: true }
    ] },
    { key: 'geral', name: 'Geral', icon: '💬', games: [
      { name: 'Personagem misterioso', desc: 'A IA vira um personagem secreto. O chat faz perguntas, você escolhe quais mandar, e ela responde sem dizer o nome. Quem descobre primeiro ganha.', href: '/personagem-misterioso', live: true, novo: true },
      { name: 'Maior ou menor', desc: 'Dois itens lado a lado: quem vale mais, o que custa mais, qual país tem mais gente, qual música é mais antiga. Você e o chat votam.', href: '/maior-ou-menor', live: true, novo: true },
      { name: 'Você conhece seu chat?', desc: 'Dilemas de "você prefere". Você tenta adivinhar o que o chat vai escolher.', href: '/voce-conhece-seu-chat', live: true },
      { name: 'Você conhece o streamer?', desc: 'O contrário: você escolhe em segredo o que prefere e o chat tenta adivinhar. Quem acertar ganha pontos.', href: '/voce-conhece-o-streamer', live: true },
      { name: 'Verdade ou mentira', desc: 'Um fato curioso por vez. Você e o chat votam: verdade ou mentira? Quem acerta mais?', href: '/verdade-ou-mentira', live: true },
      { name: 'Quanto custa?', desc: 'Aparece um item e você e o chat chutam o preço. Quem chegar mais perto ganha.', href: '/quanto-custa', live: true },
      { name: 'Pesquisa do chat', desc: 'Uma pergunta, o chat responde e sai o top 5. Você adivinha antes.', href: '/pesquisa-do-chat', live: true },
      { name: 'Desenha aí', desc: 'Você recebe uma palavra secreta e desenha na tela. O chat tenta adivinhar.', href: '/desenha-ai', live: true },
      { name: 'Mímica', desc: 'Você recebe uma palavra secreta e faz a mímica na câmera. O chat tenta adivinhar.', href: '/mimica', live: true },
      { name: 'Quem disse isso?', desc: 'Aparece uma frase famosa e o chat diz quem disse.', href: '/quem-disse-isso', live: true },
      { name: 'Impostor', desc: 'Todo mundo recebe a mesma palavra, menos o impostor. Cada um dá uma dica e no fim todos votam. O chat entra pelo link.', href: '/impostor', live: false, novo: true },
      { name: 'Cidade Dorme', desc: 'Cada um recebe um papel secreto pelo link: assassinos, médico, detetive e cidadãos. À noite os assassinos atacam; de dia o chat discute e vota.', href: '/cidade-dorme', live: false, novo: true }
    ] },
    { key: 'geografia', name: 'Geografia', icon: '🌎', games: [
      { name: 'Onde é isso?', desc: 'Aparece a foto de um lugar e o chat tenta adivinhar o país.', href: '/onde-e-isso', live: true },
      { name: 'Bandeiras', desc: 'Aparece a bandeira e o chat diz de que país é.', href: '/bandeiras', live: true },
      { name: 'Capitais', desc: 'Aparece o país e o chat digita a capital.', href: '/capitais', live: true }
    ] },
    { key: 'futebol', name: 'Futebol', icon: '⚽', games: [
      { name: 'Copa do Chat', desc: 'Campeonato de futebol de 5 com o seu chat (ou com o chat de vários streamers juntos): times sorteados, jogos simulados no campinho, artilheiro e craque.', href: '/copa-do-chat', live: true },
      { name: 'Quem é o jogador?', desc: 'As dicas vão aparecendo e o chat tenta acertar o jogador.', href: '/quem-e-o-jogador', live: true },
      { name: 'Carreira do jogador', desc: 'Os escudos dos clubes por onde ele passou vão aparecendo, na ordem. O chat diz de quem é a carreira.', href: '/carreira-do-jogador', live: true, novo: true },
      { name: 'Que ano foi?', desc: 'Um fato do futebol e o chat chuta o ano.', href: '/que-ano-foi', live: true },
      { name: 'Qual é o time?', desc: 'Dicas sobre o clube e o chat digita o time.', href: '/qual-e-o-time', live: true },
      { name: 'Escudo do time', desc: 'O escudo começa embaçado e vai ficando nítido. O chat diz de que time é.', href: '/escudo-do-time', live: true },
      { name: 'Quem é esse jogador? (Brasileirão)', desc: 'A foto de um jogador do elenco atual começa embaçada. O chat diz quem é.', href: '/jogador-do-brasileirao', live: true },
      { name: 'Que estádio é esse?', desc: 'A foto de um estádio começa embaçada e vai ficando nítida. O chat diz qual é.', href: '/que-estadio-e-esse', live: true }
    ] }
  ];

  const live = { conn: null, on: false, channel: '' };

  function renderCats() {
    const box = $('hub-cats');
    box.replaceChildren();
    CATEGORIES.forEach((cat) => {
      const grid = el('div', { class: 'game-grid' });
      cat.games.forEach((g) => {
        const ready = !!g.href;
        const locked = ready && g.live && !live.on;
        let tag = null;
        if (!ready) tag = el('span', { class: 'badge badge-soon', text: 'Em breve' });
        else if (locked) tag = el('span', { class: 'badge badge-lock', text: 'Conecte o chat' });
        else if (g.live || g.chat) tag = el('span', { class: 'badge badge-chat', text: 'Com o chat' }); // chat: tem modo com o chat, mas abre sem ele
        else if (g.pc) tag = el('span', { class: 'badge badge-soon', text: 'Só no computador' });
        if (tag && ready && !locked && g.amigos) tag = el('span', { class: 'game-tags' }, [tag, el('span', { class: 'badge badge-amigos', text: 'Com amigos' })]);
        const inner = [el('span', { class: 'game-name', text: g.name }), el('span', { class: 'game-desc', text: g.desc }), tag];
        if (g.novo) inner.unshift(el('span', { class: 'game-novo', text: 'Novo' }));
        const cls = 'game' + (g.novo ? ' game-is-novo' : '');
        const card = ready && !locked
          ? el('a', { class: cls, href: g.href }, inner)
          : el('div', { class: cls + ' is-off', 'aria-disabled': 'true' }, inner);
        grid.append(card);
      });
      box.append(el('section', { class: 'cat-section game-cat', id: 'cat-' + cat.key }, [
        el('div', { class: 'cat-head' }, [el('span', { class: 'cat-icon', text: cat.icon, 'aria-hidden': 'true' }), el('h2', { text: cat.name })]),
        grid
      ]));
    });
  }

  const TEXT = { connecting: 'Conectando ao chat…', reconnecting: 'Reconectando ao chat…' };
  function setStatus(status, msg) {
    const s = $('hub-status');
    s.classList.toggle('error', status === 'error');
    if (status === 'on') s.textContent = 'Chat conectado: ' + live.channel + (Live.oficial() ? ' ✓ Kick oficial' : '') + '. Pode escolher um jogo.';
    else if (status === 'error') s.textContent = msg || 'Não deu para falar com a Kick.';
    else if (status === 'off') s.textContent = 'Chat desconectado.';
    else s.textContent = msg || TEXT[status] || '';
    $('hub-connect').textContent = live.conn ? 'Desconectar' : 'Conectar ao chat';
    $('hub-channel').disabled = !!live.conn;
    $('hub-kick').hidden = !kickOn || !!live.conn;
    const wasOn = live.on;
    live.on = status === 'on';
    if (wasOn !== live.on) renderCats();
  }

  function start(channel) {
    live.channel = channel;
    Live.remember(channel);
    live.conn = Live.connect(channel, () => {}, (s, msg) => {
      if (s === 'error') { stop(true); setStatus('error', msg); return; }
      setStatus(s, msg);
    });
    setStatus('connecting');
  }
  function stop() {
    if (live.conn) live.conn.stop();
    live.conn = null;
    Live.forget();
    setStatus('off');
  }

  $('hub-form').addEventListener('submit', (e) => {
    e.preventDefault();
    if (live.conn) return stop();
    const channel = Live.cleanChannel($('hub-channel').value);
    if (!channel) { $('hub-channel').focus(); return; }
    $('hub-channel').value = channel;
    start(channel);
  });

  // entrar com a Kick (API oficial), se o site tiver o login configurado
  let kickOn = false;
  $('hub-kick').addEventListener('click', () => Live.login());
  Live.oficialOn().then((on) => { kickOn = on; $('hub-kick').hidden = !on || !!live.conn; });
  const volta = Live.voltaLogin();

  // faixa do Lance Livre (fechou uma vez, não volta)
  if (!localStorage.getItem('conteudinho:ll-fechou')) {
    $('ll-faixa').hidden = false;
    $('ll-x').addEventListener('click', () => { $('ll-faixa').hidden = true; try { localStorage.setItem('conteudinho:ll-fechou', '1'); } catch { /* nada */ } });
  }

  const saved = Live.saved();
  $('hub-channel').value = saved.channel;
  if (volta && volta.erro) setStatus('error', volta.erro);
  renderCats();
  if (window.Kit) Kit.placarPanel($('placar'));
  if (saved.on && saved.channel) start(saved.channel);
})();
