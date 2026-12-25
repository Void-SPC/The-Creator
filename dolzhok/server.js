'use strict';
// Свой сервер для игры с друзьями: node server.js [порт]. Ни одной зависимости: раздаёт файлы и пересылает сообщения внутри комнат.
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto'), os = require('os');
const PORT = +process.argv[2] || +process.env.PORT || 8080, ROOT = __dirname, rooms = new Map();
const TYPE = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.woff2': 'font/woff2', '.jpg': 'image/jpeg' }, OPEN = /^\/(index\.html|cover\.jpg|(js|models|vendor|fonts)\/[\w.-]+)$/;
const srv = http.createServer((q, r) => {
  let u; try { u = decodeURIComponent(q.url.split('?')[0]); } catch (e) { u = ''; } if (u === '/') u = '/index.html'; if (!OPEN.test(u)) { r.writeHead(404); return r.end('404'); }
  fs.readFile(path.join(ROOT, u), (e, d) => { if (e) { r.writeHead(404); return r.end('404'); } if (u === '/index.html') d = d.toString().replace('<head>', '<head><script>window.DLZ_WS=1</script>'); r.writeHead(200, { 'content-type': TYPE[path.extname(u)] || 'application/octet-stream', 'cache-control': /^\/(models|vendor|fonts)/.test(u) ? 'max-age=86400' : 'no-cache' }); r.end(d); });
});
function frame(s, op = 1) { const d = Buffer.from(s), n = d.length, h = n < 126 ? Buffer.from([128 | op, n]) : Buffer.from([128 | op, 126, n >> 8, n & 255]); return Buffer.concat([h, d]); }
srv.on('upgrade', (q, k) => {
  const u = new URL(q.url, 'http://x'), name = (u.searchParams.get('room') || '').slice(0, 40), key = q.headers['sec-websocket-key']; if (u.pathname !== '/ws' || !name || !key) return k.destroy();
  if (!rooms.has(name)) rooms.set(name, new Map()); const R = rooms.get(name); if (R.size >= (name === 'lobby' ? 200 : 6)) return k.destroy();
  k.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64') + '\r\n\r\n'); k.setNoDelay(true);
  const id = crypto.randomBytes(6).toString('hex'), me = { k, d: {} }, say = (o, s) => { if (!o.k.destroyed && o.k.writableLength < 2e5) o.k.write(frame(s)); }; say(me, JSON.stringify({ id })); for (const [i, o] of R) say(me, JSON.stringify({ from: i, d: o.d })); R.set(id, me);
  let buf = Buffer.alloc(0), over = false, live = Date.now(); const bye = () => { if (over) return; over = true; clearInterval(ping); R.delete(id); for (const o of R.values()) say(o, JSON.stringify({ gone: id })); if (!R.size) rooms.delete(name); k.destroy(); }, ping = setInterval(() => { if (Date.now() - live > 20000) return bye(); k.write(frame('', 9)); }, 5000);
  k.on('data', c => { live = Date.now(); buf = Buffer.concat([buf, c]); for (;;) { if (buf.length < 2) return; const op = buf[0] & 15; let n = buf[1] & 127, o = 2; if (!(buf[1] & 128) || n === 127) return bye(); if (n === 126) { if (buf.length < 4) return; n = buf.readUInt16BE(2); o = 4; } if (n > 16000) return bye(); if (buf.length < o + 4 + n) return; const m = buf.subarray(o, o + 4), d = Buffer.from(buf.subarray(o + 4, o + 4 + n)); for (let i = 0; i < n; i++) d[i] ^= m[i & 3]; buf = buf.subarray(o + 4 + n); if (op === 8) return bye(); if (op !== 1) continue; let j; try { j = JSON.parse(d.toString()); } catch (e) { continue; } if (!j || typeof j !== 'object') continue; Object.assign(me.d, j); const s = JSON.stringify({ from: id, d: j }); for (const [i, q2] of R) if (i !== id) say(q2, s); } }); k.on('close', bye); k.on('error', bye);
});
srv.listen(PORT, () => { console.log('Должок запущен:  http://localhost:' + PORT); for (const L of Object.values(os.networkInterfaces())) for (const a of L) if (a.family === 'IPv4' && !a.internal) console.log('Для друзей в вашей сети:  http://' + a.address + ':' + PORT); });
