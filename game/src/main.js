// EMBER ORBIT — main.js
// Loop fixed-step (60 Hz), state machine title/play/paused/over, dan mode
// screenshot deterministik ?shot=title|play|near|end&seed=N.
// Mode shot: bangun scene dari seed, majukan langkah tetap, lalu BEKU —
// satu frame yang sama setiap kali diambil tangkapan layarnya.

import { ARENA, GAME } from './config.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { createWorld, stepWorld, startGame, toTitle, buildShotScene } from './world.js';
import { render } from './render.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seed = Number.parseInt(params.get('seed') || '1', 10) || 1;

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const input = createInput(canvas);
const audio = createAudio();

let world;
let frozen = false; // mode shot: render sekali, jangan majukan waktu lagi
if (shot) {
  world = buildShotScene(shot, seed);
  frozen = true;
  render(ctx, world);
} else {
  world = createWorld(seed);
}

let last = performance.now();
let accumulator = 0;

const hooks = {
  pickup: (combo) => audio.pickup(combo),
  nearMiss: () => audio.nearMiss(),
  death: () => audio.explosion(),
  waveClear: () => audio.fanfare(),
  flare: () => audio.flare(),
  gameOver: () => {},
};

// Vektor thrust gabungan: keyboard menang atas mouse bila keduanya aktif.
function readThrust() {
  const kb = input.keyboardVector();
  if (kb.active) return { x: kb.x, y: kb.y, thrusting: true };
  if (input.mouseDown && input.mouseInside) {
    const s = input.steerToward(world.ship.x, world.ship.y, input.mouse.x, input.mouse.y);
    return { x: s.x, y: s.y, thrusting: s.strength > 0.12 };
  }
  if (input.mouseInside) {
    const s = input.steerToward(world.ship.x, world.ship.y, input.mouse.x, input.mouse.y);
    // Mouse sekadar mengarahkan tanpa klik: dorong pelan ke kursor.
    return { x: s.x, y: s.y, thrusting: s.strength > 0.55 };
  }
  return { x: 0, y: 0, thrusting: false };
}

function handleGlobalKeys() {
  if (input.consumePressed('m')) {
    const muted = audio.toggleMute();
    document.getElementById('mute-label').textContent = muted ? 'MUTED (M)' : 'SOUND ON (M)';
  }
  if (input.consumePressed('p') || input.consumePressed('P')) {
    if (world.scene === 'play') world.scene = 'paused';
    else if (world.scene === 'paused') world.scene = 'play';
  }
  if (input.consumePressed('r') || input.consumePressed('R')) {
    if (world.scene !== 'title') startGame(world);
  }
  if (input.consumePressed('enter') || input.consumePressed('click')) {
    audio.unlock();
    if (world.scene === 'title' || world.scene === 'over') startGame(world);
  }
}

function frame(now) {
  requestAnimationFrame(frame);
  const elapsed = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (frozen) return; // mode shot: frame sudah digambar sekali di atas
  handleGlobalKeys();
  audio.update(elapsed, world.wave, world.scene === 'play');
  if (world.scene === 'play') {
    accumulator += elapsed;
    let guard = 0;
    while (accumulator >= GAME.fixedStep && guard < 5) {
      const thrust = readThrust();
      const flare = input.consumePressed(' ') || input.consumePressed('shift');
      stepWorld(world, { ...thrust, flare }, GAME.fixedStep, hooks);
      accumulator -= GAME.fixedStep;
      guard += 1;
    }
    if (guard >= 5) accumulator = 0;
  }
  render(ctx, world);
  input.endFrame();
}

// Ukuran canvas menyesuaikan jendela, rasio arena tetap.
function fitCanvas() {
  const scale = Math.min(window.innerWidth / ARENA.width, window.innerHeight / ARENA.height);
  canvas.style.width = `${Math.floor(ARENA.width * scale)}px`;
  canvas.style.height = `${Math.floor(ARENA.height * scale)}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();
requestAnimationFrame(frame);

// Kait untuk tes otomatis (bukan bagian dari gameplay): state yang bisa dibaca.
window.EMBER = {
  world,
  get scene() { return world.scene; },
  get score() { return world.score; },
  get lives() { return world.lives; },
  get wave() { return world.wave; },
  get combo() { return world.combo; },
  get seed() { return world.seed; },
  start: () => startGame(world),
};
