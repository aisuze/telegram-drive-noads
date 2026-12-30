#!/usr/bin/env node
/* Attach to app WebView via CDP, fill login form, click button, print page state. */
const http = require('http');

function getJSON(url) {
  return new Promise((res, rej) => {
    http.get(url, (r) => {
      let d = '';
      r.on('data', (c) => (d += c));
      r.on('end', () => res(JSON.parse(d)));
    }).on('error', rej);
  });
}

function makeWs(url) {
  // minimal websocket client over raw socket
  const { EventEmitter } = require('events');
  const net = require('net');
  const crypto = require('crypto');
  const ee = new EventEmitter();
  const key = crypto.randomBytes(16).toString('base64');
  const u = new URL(url);
  const sock = net.connect(Number(u.port), u.hostname, () => {
    sock.write(
      `GET ${u.pathname}${u.search} HTTP/1.1\r\nHost: ${u.host}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: ${key}\r\nSec-WebSocket-Version: 13\r\n\r\n`
    );
  });
  let buf = Buffer.alloc(0);
  let upgraded = false;
  sock.on('data', (chunk) => {
    buf = Buffer.concat([buf, chunk]);
    if (!upgraded) {
      const idx = buf.indexOf('\r\n\r\n');
      if (idx === -1) return;
      const head = buf.slice(0, idx).toString();
      if (!/101/.test(head.split('\r\n')[0])) { ee.emit('error', new Error('upgrade failed: ' + head.split('\r\n')[0])); return; }
      buf = buf.slice(idx + 4);
      upgraded = true;
      ee.emit('open');
    }
    // parse websocket frames
    while (buf.length >= 2) {
      const b0 = buf[0], b1 = buf[1];
      const opcode = b0 & 0x0f;
      let len = b1 & 0x7f, off = 2;
      if (len === 126) { len = buf.readUInt16BE(2); off = 4; }
      else if (len === 127) { len = Number(buf.readBigUInt64BE(2)); off = 10; }
      if (buf.length < off + len) break;
      const payload = buf.slice(off, off + len);
      buf = buf.slice(off + len);
      if (opcode === 1) ee.emit('message', payload.toString());
      else if (opcode === 9) { // ping -> pong
        sock.write(frame(10, payload));
      }
    }
  });
  sock.on('error', (e) => ee.emit('error', e));
  function frame(opcode, payload) {
    const len = payload.length;
    const mask = crypto.randomBytes(4);
    let header;
    if (len < 126) header = Buffer.from([0x81, 0x80 | len]);
    else if (len < 65536) header = Buffer.from([0x81, 0x80 | 126]); header = Buffer.concat([header, (() => { const b = Buffer.alloc(2); b.writeUInt16BE(len); return b; })()]);
    // note: for len>=65536 unsupported (payloads are small)
    const masked = Buffer.alloc(len);
    for (let i = 0; i < len; i++) masked[i] = payload[i] ^ mask[i % 4];
    return Buffer.concat([header, mask, masked]);
  }
  ee.send = (obj) => {
    try { sock.write(frame(1, Buffer.from(JSON.stringify(obj)))); } catch (e) { ee.emit('error', e); }
  };
  return ee;
}

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

async function main() {
  const targets = await getJSON('http://127.0.0.1:9222/json');
  const page = targets.find((t) => t.type === 'page' && (t.url.includes('tauri.localhost') || t.url.includes('localhost') || t.webSocketDebuggerUrl));
  if (!page) { console.log('NO PAGE TARGETS:', JSON.stringify(targets.map((t) => ({ type: t.type, url: t.url })))); return; }
  console.log('PAGE:', page.url);
  const ws = makeWs(page.webSocketDebuggerUrl);
  let idc = 0;
  const pending = new Map();
  const evalJS = (expr) => new Promise((resolve, reject) => {
    const id = ++idc;
    pending.set(id, { resolve, reject });
    ws.send({ id, method: 'Runtime.evaluate', params: { expression: expr, returnByValue: true, awaitPromise: true } });
    setTimeout(() => { if (pending.has(id)) { pending.delete(id); reject(new Error('eval timeout')); } }, 15000);
  });
  ws.on('message', (raw) => {
    const m = JSON.parse(raw);
    if (m.id && pending.has(m.id)) {
      const p = pending.get(m.id);
      pending.delete(m.id);
      if (m.error) p.reject(new Error(JSON.stringify(m.error)));
      else p.resolve(m.result);
    }
  });
  ws.on('error', (e) => console.log('WS ERROR:', e.message));
  await new Promise((r) => ws.on('open', r));
  await sleep(500);

  const info = await evalJS(`JSON.stringify({url: location.href, title: document.title, bodyLen: document.body ? document.body.innerText.length : -1})`);
  console.log('INFO:', info.result && info.result.result ? info.result.result.value : JSON.stringify(info));

  // Fill the two inputs (ID API, Hash API)
  const fill = await evalJS(`(() => {
    const inputs = document.querySelectorAll('input');
    const set = (el, v) => {
      const proto = el instanceof HTMLInputElement ? HTMLInputElement.prototype : HTMLTextAreaElement.prototype;
      const desc = Object.getOwnPropertyDescriptor(proto, 'value');
      desc.set.call(el, v);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    };
    if (inputs.length >= 2) { set(inputs[0], '34689370'); set(inputs[1], '3461d5e8d0ba39b5963d299f0dd12672'); }
    return JSON.stringify({ count: inputs.length, types: [...inputs].map(i => i.type + ':' + (i.value||'').slice(0,8)) });
  })()`);
  console.log('FILL:', fill.result && fill.result.result ? fill.result.result.value : JSON.stringify(fill));

  await sleep(1000);
  // Click the phone-login button
  const click = await evalJS(`(() => {
    const btns = [...document.querySelectorAll('button, [role="button"], a')];
    const target = btns.find(b => (b.innerText||'').includes('Lanjutkan') || (b.innerText||'').includes('telepon'));
    if (!target) return JSON.stringify({ found: false, all: btns.map(b => (b.innerText||'').slice(0,40)).slice(0,10) });
    target.click();
    return JSON.stringify({ found: true, text: (target.innerText||'').slice(0,50) });
  })()`);
  console.log('CLICK:', click.result && click.result.result ? click.result.result.value : JSON.stringify(click));

  await sleep(12000);

  const after = await evalJS(`JSON.stringify({body: document.body ? document.body.innerText.slice(0, 1200) : 'NO BODY'})`);
  console.log('AFTER:', after.result && after.result.result ? after.result.result.value : JSON.stringify(after));
}

main().catch((e) => { console.log('SCRIPT ERROR:', e.message); process.exit(1); });
