// Servidor de salas do modo ONLINE do Idiotas Fight.
// Não roda a luta: só junta dois jogadores pelo código da sala e repassa as mensagens
// de um pro outro (cada jogo manda os botões apertados e os dois simulam a mesma luta).
//
// Uso:  node relay.js            (porta 8787, ou a variável de ambiente PORT)
// Sem dependências: WebSocket implementado aqui mesmo (só texto, que é o que o jogo usa).
//
// Mensagens antes de parear (JSON):
//   jogo -> servidor  {"t":"create"}                 cria sala, responde {"t":"created","room":"ABCD"}
//   jogo -> servidor  {"t":"join","room":"ABCD"}     entra; os dois recebem {"t":"paired","host":true/false}
//   servidor -> jogo  {"t":"error","msg":"..."}      sala não existe / cheia
// Depois de pareado, qualquer mensagem é repassada igualzinha pro outro jogador.
// Se um sair, o outro recebe {"t":"peer_left"}.
const http = require("http");
const crypto = require("crypto");

const PORT = Number(process.env.PORT) || 8787;
const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ"; // sem I e O (confundem com 1 e 0)
const MAX_MSG = 64 * 1024;
// só para testes: atraso artificial (ms) ao repassar, simulando internet lenta
const LAG_MS = Number(process.env.LAG_MS) || 0;
const rooms = new Map(); // código -> { host, guest }

const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

function newCode() {
  for (let tries = 0; tries < 1000; tries++) {
    let c = "";
    for (let i = 0; i < 4; i++) c += LETTERS[crypto.randomInt(LETTERS.length)];
    if (!rooms.has(c)) return c;
  }
  throw new Error("sem códigos livres");
}

// ---------- WebSocket mínimo (RFC 6455) ----------
function frame(opcode, payload) {
  const len = payload.length;
  let head;
  if (len < 126) head = Buffer.from([0x80 | opcode, len]);
  else if (len < 65536) { head = Buffer.alloc(4); head[0] = 0x80 | opcode; head[1] = 126; head.writeUInt16BE(len, 2); }
  else { head = Buffer.alloc(10); head[0] = 0x80 | opcode; head[1] = 127; head.writeBigUInt64BE(BigInt(len), 2); }
  return Buffer.concat([head, payload]);
}

class Client {
  constructor(sock) {
    this.sock = sock;
    this.buf = Buffer.alloc(0);
    this.room = null;
    this.peer = null;
    this.alive = true;
    this.frag = null; // mensagem fragmentada em andamento
    sock.on("data", (d) => this.onData(d));
    sock.on("close", () => this.onClose());
    sock.on("error", () => sock.destroy());
  }
  sendText(s) { if (!this.sock.destroyed) this.sock.write(frame(0x1, Buffer.from(s, "utf8"))); }
  sendJson(o) { this.sendText(JSON.stringify(o)); }
  close() { if (!this.sock.destroyed) { this.sock.write(frame(0x8, Buffer.alloc(0))); this.sock.end(); } }
  onData(d) {
    this.buf = Buffer.concat([this.buf, d]);
    while (this.buf.length >= 2) {
      const b0 = this.buf[0], b1 = this.buf[1];
      const fin = (b0 & 0x80) !== 0, op = b0 & 0x0f, masked = (b1 & 0x80) !== 0;
      let len = b1 & 0x7f, off = 2;
      if (len === 126) { if (this.buf.length < 4) return; len = this.buf.readUInt16BE(2); off = 4; }
      else if (len === 127) { if (this.buf.length < 10) return; len = Number(this.buf.readBigUInt64BE(2)); off = 10; }
      if (len > MAX_MSG) { this.sock.destroy(); return; }
      const need = off + (masked ? 4 : 0) + len;
      if (this.buf.length < need) return;
      let payload = this.buf.subarray(off + (masked ? 4 : 0), need);
      if (masked) {
        const m = this.buf.subarray(off, off + 4);
        payload = Buffer.from(payload);
        for (let i = 0; i < payload.length; i++) payload[i] ^= m[i & 3];
      }
      this.buf = this.buf.subarray(need);
      if (op === 0x8) { this.close(); return; }
      if (op === 0x9) { this.sock.write(frame(0xA, payload)); continue; }
      if (op === 0xA) { this.alive = true; continue; }
      if (op === 0x1 || op === 0x2) this.frag = [payload];
      else if (op === 0x0 && this.frag) this.frag.push(payload);
      else continue;
      if (fin && this.frag) { const msg = Buffer.concat(this.frag).toString("utf8"); this.frag = null; this.onMessage(msg); }
    }
  }
  onMessage(msg) {
    this.alive = true;
    // pareado: repassa sem nem abrir
    if (this.peer) {
      const p = this.peer;
      if (LAG_MS > 0) setTimeout(() => p.sendText(msg), LAG_MS); else p.sendText(msg);
      return;
    }
    let o;
    try { o = JSON.parse(msg); } catch { return; }
    if (o.t === "create" && !this.room) {
      const code = newCode();
      rooms.set(code, { host: this, guest: null });
      this.room = code;
      this.sendJson({ t: "created", room: code });
      log("sala criada", code, "salas:", rooms.size);
    } else if (o.t === "join" && !this.room) {
      const code = String(o.room || "").toUpperCase().trim();
      const r = rooms.get(code);
      if (!r) { this.sendJson({ t: "error", msg: "SALA NÃO ENCONTRADA" }); return; }
      if (r.guest) { this.sendJson({ t: "error", msg: "SALA CHEIA" }); return; }
      r.guest = this;
      this.room = code;
      this.peer = r.host;
      r.host.peer = this;
      r.host.sendJson({ t: "paired", host: true });
      this.sendJson({ t: "paired", host: false });
      log("sala pareada", code);
    }
  }
  onClose() {
    if (this.peer) { this.peer.sendJson({ t: "peer_left" }); this.peer.peer = null; }
    if (this.room) { rooms.delete(this.room); log("sala fechada", this.room, "salas:", rooms.size); }
    this.room = null;
    this.peer = null;
  }
}

const clients = new Set();

// Encaixa o servidor de salas num servidor HTTP do Node que já existe (o do jogo ou outro app).
// Só atende conexões WebSocket no caminho indicado (ex.: "/ws"); as outras ficam pro app.
// Uso:  const { attachRelay } = require("./relay");  attachRelay(server, "/ws");
function attachRelay(server, path = null) {
  server.on("upgrade", (req, sock) => {
    const url = String(req.url || "/").split("?")[0];
    if (path && url !== path) return; // não é do jogo: deixa outro handler cuidar
    const key = req.headers["sec-websocket-key"];
    if (!key || String(req.headers.upgrade).toLowerCase() !== "websocket") { sock.destroy(); return; }
    const accept = crypto.createHash("sha1").update(key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").digest("base64");
    sock.write("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n" +
      "Sec-WebSocket-Accept: " + accept + "\r\n\r\n");
    sock.setNoDelay(true); // manda os botões na hora, sem juntar pacotes
    const c = new Client(sock);
    clients.add(c);
    sock.on("close", () => clients.delete(c));
  });
}

// ping a cada 20 s: derruba conexões mortas e evita que a hospedagem feche conexões paradas
setInterval(() => {
  for (const c of clients) {
    if (!c.alive) { c.sock.destroy(); continue; }
    c.alive = false;
    if (!c.sock.destroyed) c.sock.write(frame(0x9, Buffer.alloc(0)));
  }
}, 20000).unref();

module.exports = { attachRelay, rooms };

// rodando sozinho (node relay.js): servidor só de salas, aceita WebSocket em qualquer caminho
if (require.main === module) {
  const server = http.createServer((req, res) => {
    res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Idiotas Fight - servidor online ok. Salas abertas: " + rooms.size + "\n");
  });
  attachRelay(server);
  server.listen(PORT, () => log("servidor online do Idiotas Fight na porta", PORT));
}
