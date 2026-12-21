/*
 * Conteudinho — conexão com o chat da Kick, compartilhada por todos os jogos.
 *
 * O chat é lido pela mesma conexão que o site da Kick usa (Pusher). Não é a API oficial,
 * então pode parar de funcionar se a Kick mudar algo. A chave do Pusher muda de tempos em
 * tempos (mudou em out/2026), então é pedida para a Kick ao conectar e de novo quando a reconexão falha; a fixa abaixo só
 * é usada se esse pedido falhar.
 *
 * O canal conectado fica guardado no navegador: conectando uma vez, todas as páginas do
 * Conteudinho já abrem ligadas no mesmo chat (até o streamer desconectar).
 *
 *   Live.connect(canal, onMsg, onStatus) -> { stop() }
 *     onMsg({ user, name, slug, text })   user = id estável, name = nome para mostrar, slug = canal da conta (para a foto)
 *     onStatus(status, mensagem?)   'connecting' | 'on' | 'reconnecting' | 'error'
 *   Live.remember(canal) / Live.forget() / Live.saved() -> { channel, on }
 *   Live.cleanChannel('https://kick.com/fulano') -> 'fulano'
 *   Canal "teste": chat de mentira (Live.simulator(fn) troca o que ele manda).
 *
 * Entrar com a Kick (API oficial): Live.login() manda para a Kick e volta com um passe do nosso servidor
 * (guardado junto com o canal). Com o passe, o chat chega pelo servidor (a Kick manda cada mensagem para ele),
 * sem depender do Pusher. Live.oficial() diz se o canal guardado entrou assim; Live.oficialOn() se o site tem o login.
 */
(function () {
  const KEY = 'conteudinho:live';
  const KICK_FALLBACK = { app_key: '34bf7a0ff419a2a775b9', cluster: 'us2' };
  const SAFE_KEY = /^[A-Za-z0-9_-]{2,64}$/;
  const kickWsUrl = (c) => 'wss://ws-' + c.cluster + '.pusher.com/app/' + c.app_key + '?protocol=7&client=js&version=8.4.0&flash=false';
  const pickCreds = (c) => (c && SAFE_KEY.test(c.app_key || '') && SAFE_KEY.test(c.cluster || '') ? { app_key: c.app_key, cluster: c.cluster } : null);

  async function kickCreds() {
    // 1) direto na Kick, pelo navegador
    try {
      const r = await fetch('https://web.kick.com/api/v1/realtime/connection', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ client: { id: 'conteudinho', type: 'web' }, capabilities: { accepted_providers: [{ provider: 'pusher' }] } }),
        signal: AbortSignal.timeout(8000)
      });
      if (r.ok) {
        const b = await r.json();
        const conns = (b && b.data && b.data.connections) || b.connections || [];
        const c = pickCreds((conns.find((x) => x.provider === 'pusher') || {}).credentials);
        if (c) return c;
      }
    } catch { /* a Kick pode não deixar o navegador pedir: tenta pelo servidor */ }
    // 2) pelo nosso servidor
    try {
      const r = await fetch('/api/kick/connection', { signal: AbortSignal.timeout(8000) });
      if (r.ok) { const c = pickCreds(await r.json()); if (c) return c; }
    } catch { /* usa a chave fixa */ }
    return KICK_FALLBACK;
  }

  function connectKick(channel, onMsg, onStatus) {
    let ws = null, stopped = false, retry = 0, chatroomId = null, lastError = '', lastIn = 0, pingAt = 0, again = null;
    let creds = null, credsVelhas = false; // a chave do Pusher: pedida na 1ª conexão e de novo só se a reconexão falhar
    // espera antes de reconectar: na hora na 1ª tentativa, depois 1 s, 2 s e no máximo 5 s
    // (com um pouco de sorteio, para vários streamers não baterem na Kick no mesmo instante)
    const espera = (n) => Math.round([250, 1000, 2000, 5000][Math.min(n, 4) - 1] * (1 + Math.random() * 0.3));
    const fatal = (msg) => Object.assign(new Error(msg), { fatal: true }); // não adianta tentar de novo
    async function resolveRoom() {
      if (/^\d+$/.test(channel)) return Number(channel); // id do chat digitado direto
      const r = await fetch('https://kick.com/api/v2/channels/' + encodeURIComponent(channel), { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(10000) });
      if (r.status === 404) throw fatal('Não achei o canal "' + channel + '" na Kick.');
      if (!r.ok) throw new Error('A Kick não respondeu (erro ' + r.status + '). Tente de novo.');
      const j = await r.json();
      if (!j.chatroom || !j.chatroom.id) throw fatal('Não achei o chat desse canal.');
      return j.chatroom.id;
    }
    // a Kick falhou de passagem (fora do ar, limite de pedidos): tenta de novo algumas vezes antes de desistir
    async function findRoom() {
      for (let k = 0; ; k++) {
        try { return await resolveRoom(); } catch (e) {
          if (e.fatal || k >= 4 || stopped) throw e;
          onStatus('reconnecting', 'A Kick não respondeu. Tentando de novo…');
          await new Promise((r) => setTimeout(r, 2000 * 2 ** k));
        }
      }
    }
    // reconecta já: a conexão caiu, travou calada ou a internet voltou
    function reconnect(delay) {
      if (stopped || again) return;
      const old = ws; ws = null;
      if (old) { old.onclose = old.onmessage = null; try { old.close(); } catch { /* já fechou */ } }
      again = setTimeout(() => { again = null; if (!stopped) open(); }, delay);
    }
    // conexão "zumbi" (caiu sem avisar, comum quando a rede oscila): sem nada chegando por 10 s, pergunta
    // se a Kick ainda está lá (uma mensagem minúscula); sem resposta em 5 s, derruba e conecta de novo na hora
    const watchdog = setInterval(() => {
      if (stopped || !ws || ws.readyState !== 1) return;
      const now = Date.now();
      if (pingAt && now - pingAt > 5000) { lastError = 'a conexão parou de responder'; onStatus('reconnecting', ''); reconnect(0); return; }
      if (!pingAt && now - lastIn > 10000) { pingAt = now; try { ws.send(JSON.stringify({ event: 'pusher:ping', data: {} })); } catch { /* vai cair no próximo giro */ } }
    }, 1000);
    const online = () => { if (!stopped && chatroomId && (!ws || ws.readyState > 1)) { clearTimeout(again); again = null; reconnect(0); } }; // ainda achando o canal: o próprio começo conecta
    addEventListener('online', online);
    async function open() {
      // a chave do Pusher: reaproveitada para reconectar na hora; pedida de novo só quando a reconexão falha
      // (a chave muda de tempos em tempos e aí o Pusher recusa a velha)
      if (!creds || credsVelhas) { creds = await kickCreds(); credsVelhas = false; }
      if (stopped) return;
      ws = new WebSocket(kickWsUrl(creds));
      lastIn = Date.now(); pingAt = 0;
      ws.onmessage = (m) => {
        lastIn = Date.now(); pingAt = 0; // qualquer coisa chegando prova que está viva
        let d; try { d = JSON.parse(m.data); } catch { return; }
        if (d.event === 'pusher:connection_established') {
          ws.send(JSON.stringify({ event: 'pusher:subscribe', data: { auth: '', channel: 'chatrooms.' + chatroomId + '.v2' } }));
        } else if (d.event === 'pusher_internal:subscription_succeeded') {
          retry = 0; lastError = ''; onStatus('on');
        } else if (d.event === 'pusher:ping') {
          ws.send(JSON.stringify({ event: 'pusher:pong', data: {} }));
        } else if (d.event === 'pusher:error') {
          const e = typeof d.data === 'string' ? (() => { try { return JSON.parse(d.data); } catch { return {}; } })() : (d.data || {});
          lastError = (e.code ? e.code + ' ' : '') + (e.message || '');
        } else if (d.event === 'App\\Events\\ChatMessageEvent') {
          let x; try { x = typeof d.data === 'string' ? JSON.parse(d.data) : d.data; } catch { return; }
          const s = x.sender || {};
          onMsg({ user: String(s.id || s.username || ''), name: String(s.username || s.slug || 'alguém'), slug: String(s.slug || ''), text: String(x.content || '') });
        }
      };
      ws.onclose = (ev) => {
        if (stopped) return;
        if (!lastError && ev && ev.code && ev.code !== 1000) lastError = 'código ' + ev.code + (ev.reason ? ' ' + ev.reason : '');
        retry++;
        if (retry >= 2) credsVelhas = true; // falhou de novo: pode ser a chave que mudou
        // depois de algumas tentativas, mostra o motivo que a Kick deu
        onStatus('reconnecting', retry >= 3 && lastError ? 'Reconectando ao chat… (a Kick recusou: ' + lastError + ')' : '');
        // o código com que o Pusher fechou diz o que fazer: 4000-4099 a conexão foi recusada (chave, app: pede a
        // chave de novo e espera), 4100-4199 está cheio (espera), 4200-4299 é para reconectar na hora
        const c = (ev && ev.code) || 0;
        if (c >= 4000 && c < 4100) { credsVelhas = true; reconnect(Math.max(5000, espera(retry))); }
        else if (c >= 4100 && c < 4200) reconnect(Math.max(1000, espera(retry)));
        else reconnect(c >= 4200 && c < 4300 ? 0 : espera(retry));
      };
    }
    findRoom()
      .then((id) => { chatroomId = id; if (!stopped) open(); })
      .catch((e) => { if (!stopped) onStatus('error', e.message || 'Não deu para falar com a Kick.'); });
    return {
      stop() {
        stopped = true; clearInterval(watchdog); clearTimeout(again); removeEventListener('online', online);
        if (ws) ws.close();
      }
    };
  }

  // Pela API oficial: o servidor repassa o chat que a Kick manda para ele (SSE)
  function connectOficial(passe, onMsg, onStatus) {
    let es = null, stopped = false, falhas = 0, again = null;
    function open() {
      es = new EventSource('/api/kick/oficial/chat?t=' + encodeURIComponent(passe));
      es.addEventListener('pronto', () => { falhas = 0; onStatus('on'); });
      es.addEventListener('falhou', () => onStatus('reconnecting', 'A Kick não confirmou o chat ainda. Tentando de novo…'));
      es.onmessage = (m) => { let d; try { d = JSON.parse(m.data); } catch { return; } onMsg(d); };
      es.onerror = () => {
        if (stopped) return;
        if (es.readyState === 2) { // o servidor recusou (passe velho) ou caiu de vez: tenta de novo devagar
          falhas++;
          if (falhas >= 6) { onStatus('error', 'Não deu para ler o chat pela Kick. Entre com a Kick de novo ou conecte pelo nome do canal.'); return; }
          onStatus('reconnecting', '');
          again = setTimeout(() => { again = null; if (!stopped) open(); }, Math.min(15000, 1500 * 2 ** falhas));
        } else onStatus('reconnecting', '');
      };
    }
    open();
    return { stop() { stopped = true; clearTimeout(again); if (es) es.close(); } };
  }

  // Canal "teste": um chat de mentira, para experimentar sem live. Cada jogo pode trocar
  // o que ele manda com Live.simulator(() => 'texto'); o padrão é votar de 1 a 10.
  let simulate = null;
  function defaultSim() {
    if (!defaultSim.w) { defaultSim.w = Array.from({ length: 10 }, () => Math.random() ** 2); defaultSim.s = defaultSim.w.reduce((a, b) => a + b, 0); }
    if (Math.random() < 0.2) return ['kkkkk', 'essa é boa demais', 'salve', 'que ano', 'PRIMEIRO', '11'][Math.floor(Math.random() * 6)];
    let r = Math.random() * defaultSim.s, n = 0;
    while (r > defaultSim.w[n] && n < 9) r -= defaultSim.w[n++];
    return String(n + 1);
  }
  const FAKE_NAMES = ['ana_gamer', 'joaozinho', 'mari.s', 'pedrao', 'bia_lima', 'lucas123', 'carol', 'tiago_br', 'nanda', 'rafa_ttv', 'gui', 'leti'];
  function simulatedChat(onMsg, onStatus) {
    const t = setInterval(() => {
      const n = Math.floor(Math.random() * 300);
      const name = FAKE_NAMES[n % FAKE_NAMES.length] + (n >= FAKE_NAMES.length ? n : '');
      onMsg({ user: 'viewer' + n, name, text: String((simulate || defaultSim)()) });
    }, 120);
    setTimeout(() => onStatus('on'), 300);
    return { stop() { clearInterval(t); } };
  }

  let oficialOn = null;
  function load() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } }
  function store(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* sem armazenamento */ } }

  window.Live = {
    connect(channel, onMsg, onStatus) {
      if (String(channel).toLowerCase() === 'teste') return simulatedChat(onMsg, onStatus);
      const v = load();
      if (v.oficial && v.channel && String(v.channel).toLowerCase() === String(channel).toLowerCase()) return connectOficial(v.oficial, onMsg, onStatus);
      return connectKick(channel, onMsg, onStatus);
    },
    // entrar com a Kick: volta para esta mesma página
    login() { location.assign('/api/kick/login?volta=' + encodeURIComponent(location.pathname)); },
    // a volta da Kick: #kick=<passe>&canal=<slug> (ou #kick-erro=...). Guarda e limpa o endereço.
    voltaLogin() {
      const h = new URLSearchParams(location.hash.slice(1));
      if (!h.has('kick') && !h.has('kick-erro')) return null;
      history.replaceState(history.state, '', location.pathname + location.search);
      if (h.has('kick-erro')) return { erro: h.get('kick-erro') };
      const canal = String(h.get('canal') || '').toLowerCase(), passe = h.get('kick') || '';
      if (!canal || !passe) return { erro: 'A Kick não mandou o canal.' };
      store({ channel: canal, on: true, oficial: passe });
      return { canal };
    },
    oficial() { const v = load(); return !!(v.oficial && v.channel); },
    oficialOn() { return oficialOn || (oficialOn = fetch('/api/kick/oficial').then((r) => r.json()).then((j) => !!(j && j.on)).catch(() => false)); },
    simulator(fn) { simulate = fn || null; },
    remember(channel) { const v = load(); store(Object.assign({ channel, on: true }, v.oficial && v.channel === channel ? { oficial: v.oficial } : {})); },
    forget() { store({ channel: load().channel || '', on: false }); }, // o passe sai junto: conectar de novo pelo nome volta ao Pusher
    saved() {
      const v = load();
      if (!v.channel) { try { const old = JSON.parse(localStorage.getItem('salvauma:kick')); if (old) return { channel: old, on: false }; } catch { /* nada */ } }
      return { channel: v.channel || '', on: !!v.on };
    },
    cleanChannel(input) { return String(input || '').trim().replace(/^.*kick\.com\//i, '').replace(/[/?#].*$/, ''); }
  };
})();
