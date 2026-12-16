#!/usr/bin/env node
/**
 * 回南天 · 本地服务器
 *
 * 作用有两个：
 *   1) 静态托管本目录，用浏览器打开 http://localhost:8787 就能玩（file:// 直开也行，
 *      但指针锁定在部分浏览器上会有限制）。
 *   2) 在 /ws 上提供一个极小的 WebSocket 中继，用于"多人同楼"：同一房间号的玩家
 *      互相广播位置，客户端把对方渲染成四个人形里的另一个。
 *
 * 不依赖任何 npm 包：WebSocket 握手和帧解析都在下面手写（只支持文本帧，够用了）。
 *
 *   node server.mjs            # 默认 8787
 *   PORT=9000 node server.mjs
 */
import http from 'node:http';
import crypto from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { dirname, extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 8787);
const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2'
};

/* ------------------------------ 静态文件 ------------------------------ */
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    let p = decodeURIComponent(url.pathname);
    if (p === '/' || p === '') p = '/index.html';
    const full = resolve(HERE, '.' + normalize(p));
    if (!full.startsWith(HERE + sep) && full !== join(HERE, 'index.html')) {
      res.writeHead(403); res.end('forbidden'); return;
    }
    const st = await stat(full).catch(() => null);
    if (!st || !st.isFile()) { res.writeHead(404); res.end('not found'); return; }
    const buf = await readFile(full);
    res.writeHead(200, {
      'content-type': MIME[extname(full).toLowerCase()] || 'application/octet-stream',
      'cache-control': 'no-cache',
      'content-length': buf.length
    });
    res.end(req.method === 'HEAD' ? undefined : buf);
  } catch (e) {
    res.writeHead(500); res.end('error');
  }
});

/* ------------------------------ WebSocket 中继 ------------------------------ */
const rooms = new Map();   // room -> Set<client>

function encodeFrame(str, opcode = 0x1) {
  const payload = Buffer.from(str, 'utf8');
  const len = payload.length;
  let head;
  if (len < 126) {
    head = Buffer.from([0x80 | opcode, len]);
  } else if (len < 65536) {
    head = Buffer.alloc(4);
    head[0] = 0x80 | opcode; head[1] = 126;
    head.writeUInt16BE(len, 2);
  } else {
    head = Buffer.alloc(10);
    head[0] = 0x80 | opcode; head[1] = 127;
    head.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([head, payload]);
}

function broadcast(room, from, data) {
  const set = rooms.get(room);
  if (!set) return;
  const buf = encodeFrame(data);
  for (const c of set) {
    if (c === from || c.socket.destroyed) continue;
    try { c.socket.write(buf); } catch (e) { /* 忽略 */ }
  }
}

function joinRoom(c, room) {
  if (c.room && rooms.has(c.room)) rooms.get(c.room).delete(c);
  c.room = room;
  if (!rooms.has(room)) rooms.set(room, new Set());
  rooms.get(room).add(c);
  const n = rooms.get(room).size;
  console.log(`[ws] ${c.id} 进入 ${room}（房间内 ${n} 人）`);
}

function leaveRoom(c) {
  if (!c.room || !rooms.has(c.room)) return;
  const set = rooms.get(c.room);
  set.delete(c);
  broadcast(c.room, c, JSON.stringify({ t: 'bye', id: c.id }));
  if (!set.size) rooms.delete(c.room);
}

server.on('upgrade', (req, socket) => {
  if (!req.url || !req.url.startsWith('/ws')) { socket.destroy(); return; }
  const key = req.headers['sec-websocket-key'];
  if (!key) { socket.destroy(); return; }
  const accept = crypto.createHash('sha1').update(key + WS_GUID).digest('base64');
  socket.write(
    'HTTP/1.1 101 Switching Protocols\r\n' +
    'Upgrade: websocket\r\n' +
    'Connection: Upgrade\r\n' +
    'Sec-WebSocket-Accept: ' + accept + '\r\n\r\n'
  );
  socket.setNoDelay(true);

  const client = { socket, id: 'anon', room: null, buf: Buffer.alloc(0) };

  socket.on('data', (chunk) => {
    client.buf = Buffer.concat([client.buf, chunk]);
    while (client.buf.length >= 2) {
      const b0 = client.buf[0], b1 = client.buf[1];
      const opcode = b0 & 0x0f;
      const masked = (b1 & 0x80) !== 0;
      let len = b1 & 0x7f;
      let off = 2;
      if (len === 126) {
        if (client.buf.length < 4) return;
        len = client.buf.readUInt16BE(2); off = 4;
      } else if (len === 127) {
        if (client.buf.length < 10) return;
        len = Number(client.buf.readBigUInt64BE(2)); off = 10;
      }
      const maskLen = masked ? 4 : 0;
      if (client.buf.length < off + maskLen + len) return;
      let payload = client.buf.subarray(off + maskLen, off + maskLen + len);
      if (masked) {
        const mask = client.buf.subarray(off, off + 4);
        const out = Buffer.allocUnsafe(len);
        for (let i = 0; i < len; i++) out[i] = payload[i] ^ mask[i & 3];
        payload = out;
      }
      client.buf = client.buf.subarray(off + maskLen + len);

      if (opcode === 0x8) { try { socket.end(); } catch (e) {} return; }
      if (opcode === 0x9) { try { socket.write(encodeFrame('', 0xA)); } catch (e) {} continue; }
      if (opcode === 0xA) continue;
      if (opcode !== 0x1) continue;

      let msg;
      try { msg = JSON.parse(payload.toString('utf8')); } catch (e) { continue; }
      if (msg.t === 'hi') {
        client.id = String(msg.id || crypto.randomBytes(3).toString('hex'));
        joinRoom(client, String(msg.room || 'default'));
        broadcast(client.room, client, JSON.stringify(msg));
        try { socket.write(encodeFrame(JSON.stringify({ t: 'sys', n: rooms.get(client.room).size }))); } catch (e) {}
      } else if (client.room) {
        msg.id = client.id;
        broadcast(client.room, client, JSON.stringify(msg));
      }
    }
  });

  const bye = () => { leaveRoom(client); console.log(`[ws] ${client.id} 离开`); };
  socket.on('close', bye);
  socket.on('error', bye);
});

server.listen(PORT, () => {
  console.log(`回南天 · http://localhost:${PORT}   （联机房间直接用页面上的房间号）`);
});
