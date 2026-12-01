// Tes interaktif EMBER ORBIT di headless Chrome via CDP + screenshot nyata.
// Jalankan: node tests/browser.mjs   (dari root entry)
//  - title -> Enter mulai -> kumpul ember (skor naik) -> pause/resume
//    -> game over -> R restart; hitung 0 page error, 0 console error.
//  - Ambil 4 screenshot ?shot= dari shots.json ke screenshots/ (JPEG q80).
//  - Cek tiap file <=256 KiB, sisi panjang <=1280, sisi pendek >=480.
//  - Cek determinisme screenshot: tangkap shot play 2x, byte harus identik.
import { spawn } from 'node:child_process';
import { writeFileSync, readFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
const CHROME = `${process.env.HOME}/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome`;
const PORT = 8931;
const SHOTS = JSON.parse(readFileSync(join(ROOT, 'shots.json'), 'utf8'));

let pass = 0;
let fail = 0;
function check(name, cond, detail) {
  if (cond) { pass++; console.log(`PASS  ${name}`); }
  else { fail++; console.log(`FAIL  ${name}${detail ? ` — ${detail}` : ''}`); }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitFor(url, tries = 40) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url);
      if (r.ok) return true;
    } catch { /* belum nyala */ }
    await sleep(250);
  }
  return false;
}

// ---------- server + chrome ----------
const server = spawn('node', ['serve.ts', '--port', String(PORT)], { cwd: ROOT, stdio: 'ignore' });
const chrome = spawn(CHROME, [
  '--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars',
  `--remote-debugging-port=9222`, '--window-size=1280,800',
  '--user-data-dir=/tmp/ember-chrome-profile', '--mute-audio', 'about:blank',
], { stdio: 'ignore' });

const errors = [];
let cdp = null;
async function connect(url) {
  const ws = new WebSocket(url);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0;
  const pending = new Map();
  const listeners = [];
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id !== undefined && pending.has(msg.id)) {
      const { res, rej } = pending.get(msg.id);
      pending.delete(msg.id);
      msg.error ? rej(new Error(JSON.stringify(msg.error))) : res(msg.result);
    } else if (msg.method) {
      listeners.forEach((fn) => fn(msg));
    }
  };
  return {
    send: (method, params) => new Promise((res, rej) => {
      const mid = ++id;
      pending.set(mid, { res, rej });
      ws.send(JSON.stringify({ id: mid, method, params: params || {} }));
    }),
    onEvent: (fn) => listeners.push(fn),
    close: () => ws.close(),
  };
}
async function newTab(url) {
  const res = await fetch('http://127.0.0.1:9222/json/new?about:blank', { method: 'PUT' });
  const target = await res.json();
  const ws = await connect(target.webSocketDebuggerUrl);
  await ws.send('Page.enable');
  await ws.send('Runtime.enable');
  await ws.send('Page.navigate', { url });
  await sleep(1200);
  return ws;
}
async function evalJs(ws, expr) {
  const r = await ws.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(`JS exception: ${JSON.stringify(r.exceptionDetails).slice(0, 400)}`);
  return r.result.value;
}
async function key(ws, type, keyName, code, keyCode) {
  await ws.send('Input.dispatchKeyEvent', {
    type, key: keyName, code, windowsVirtualKeyCode: keyCode, nativeVirtualKeyCode: keyCode,
  });
}
async function pressKey(ws, keyName, code, keyCode) {
  await key(ws, 'keyDown', keyName, code, keyCode);
  await key(ws, 'keyUp', keyName, code, keyCode);
}
// Dimensi JPEG dari header SOF0/SOF2 (tanpa library eksternal).
function jpegSize(buf) {
  let off = 2;
  while (off < buf.length) {
    if (buf[off] !== 0xff) { off++; continue; }
    const marker = buf[off + 1];
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { height: buf.readUInt16BE(off + 5), width: buf.readUInt16BE(off + 7) };
    }
    const len = buf.readUInt16BE(off + 2);
    off += 2 + len;
  }
  return null;
}

try {
  if (!existsSync(CHROME)) throw new Error(`chrome tidak ketemu: ${CHROME}`);
  if (!(await waitFor(`http://127.0.0.1:${PORT}/`))) throw new Error('serve.ts tidak nyala');
  if (!(await waitFor('http://127.0.0.1:9222/json/version'))) throw new Error('chrome CDP tidak nyala');

  // ---------- tes interaktif ----------
  const tab = await newTab(`http://127.0.0.1:${PORT}/?seed=7`);
  tab.onEvent((msg) => {
    if (msg.method === 'Runtime.exceptionThrown') {
      errors.push(`exception: ${JSON.stringify(msg.params.exceptionDetails).slice(0, 300)}`);
    }
    if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      errors.push(`console.error: ${JSON.stringify(msg.params.args).slice(0, 300)}`);
    }
  });
  await sleep(1500);
  check('game termuat: window.EMBER ada, scene title',
    (await evalJs(tab, '!!window.EMBER && window.EMBER.scene')) === 'title');
  await pressKey(tab, 'Enter', 'Enter', 13);
  await sleep(400);
  check('Enter: scene play', (await evalJs(tab, 'window.EMBER.scene')) === 'play');
  // Teleport kapal ke ember terdekat (uji lewat game yang sedang jalan).
  await evalJs(tab, `(() => { const w = window.EMBER.world; const e = w.embers[0];
    w.ship.x = e.x; w.ship.y = e.y; w.ship.vx = 0; w.ship.vy = 0; return true; })()`);
  await sleep(700);
  const scoreAfter = await evalJs(tab, 'window.EMBER.score');
  check('kumpul ember di browser: skor naik', scoreAfter > 0, `score=${scoreAfter}`);
  // Pause / resume.
  await pressKey(tab, 'p', 'KeyP', 80);
  await sleep(300);
  check('P: pause', (await evalJs(tab, 'window.EMBER.scene')) === 'paused');
  await pressKey(tab, 'p', 'KeyP', 80);
  await sleep(300);
  check('P lagi: resume ke play', (await evalJs(tab, 'window.EMBER.scene')) === 'play');
  // Game over: 1 nyawa + teleport ke ranjau.
  await evalJs(tab, `(() => { const w = window.EMBER.world; w.lives = 1; const m = w.mines[0];
    w.ship.x = m.x; w.ship.y = m.y; w.ship.vx = 0; w.ship.vy = 0; w.ship.shield = 0; return true; })()`);
  await sleep(700);
  check('game over: scene over, lives 0',
    (await evalJs(tab, 'window.EMBER.scene')) === 'over' && (await evalJs(tab, 'window.EMBER.lives')) === 0);
  // R restart.
  await pressKey(tab, 'r', 'KeyR', 82);
  await sleep(400);
  const st = await evalJs(tab, '({scene: window.EMBER.scene, score: window.EMBER.score, lives: window.EMBER.lives})');
  check('R restart: play, skor 0, lives 3',
    st.scene === 'play' && st.score === 0 && st.lives === 3, JSON.stringify(st));
  check('0 page error + 0 console error selama tes interaktif', errors.length === 0, errors.join(' | '));
  tab.close();

  // ---------- screenshot ----------
  mkdirSync(join(ROOT, 'screenshots'), { recursive: true });
  for (const shot of SHOTS) {
    const tab2 = await newTab(`http://127.0.0.1:${PORT}/${shot.query}`);
    await sleep(600);
    const img = await tab2.send('Page.captureScreenshot', { format: 'jpeg', quality: 80 });
    const buf = Buffer.from(img.data, 'base64');
    const path = join(ROOT, 'screenshots', shot.name);
    writeFileSync(path, buf);
    const dim = jpegSize(buf);
    check(`screenshot ${shot.name}: <=256 KiB, panjang <=1280, pendek >=480`,
      buf.length <= 262144 && dim && Math.max(dim.width, dim.height) <= 1280 && Math.min(dim.width, dim.height) >= 480,
      `${buf.length} bytes, ${dim ? `${dim.width}x${dim.height}` : 'dimensi tak terbaca'}`);
    tab2.close();
  }
  // Determinisme screenshot: play 2x harus byte-identik.
  const t1 = await newTab(`http://127.0.0.1:${PORT}/?shot=play&seed=7`);
  await sleep(500);
  const s1 = Buffer.from((await t1.send('Page.captureScreenshot', { format: 'jpeg', quality: 80 })).data, 'base64');
  t1.close();
  const t2 = await newTab(`http://127.0.0.1:${PORT}/?shot=play&seed=7`);
  await sleep(500);
  const s2 = Buffer.from((await t2.send('Page.captureScreenshot', { format: 'jpeg', quality: 80 })).data, 'base64');
  t2.close();
  check('determinisme screenshot play: 2 tangkapan byte-identik', s1.equals(s2), `${s1.length} vs ${s2.length} bytes`);
} catch (err) {
  fail++;
  console.log(`FAIL  harness: ${err.message}`);
} finally {
  try { chrome.kill(); } catch { /* sudah mati */ }
  try { server.kill(); } catch { /* sudah mati */ }
}

console.log(`\n${pass} pass, ${fail} fail`);
process.exit(fail === 0 ? 0 : 1);
