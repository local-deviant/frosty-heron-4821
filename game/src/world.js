// EMBER ORBIT — world.js
// State game, fisika orbit, tabrakan, combo, wave, dan scene untuk screenshot.
// INVARIAN KRITIS: kematian di Maw HARUS memakai jarak mentah (tak-ter-clamp)
// kapal ke pusat Maw. Clamp hanya dipakai untuk menghitung gaya gravitasi,
// dan itu nilai terpisah (pullDist). Jangan pernah samakan keduanya.

import { ARENA, MAW, SHIP, EMBER, MINE, COMBO, GAME, waveTable } from './config.js';
import { mulberry32, range } from './random.js';
import { createShip, createEmber, createMine, explosionParticles, createFloatText } from './entities.js';

export const SCENES = ['title', 'play', 'paused', 'over'];

// Buat state baru dari seed. Semua spawn lewat rng ini -> arena deterministik.
export function createWorld(seed) {
  const rng = mulberry32(seed >>> 0 || 1);
  const table = waveTable(1);
  const world = {
    seed: seed >>> 0 || 1,
    rng,
    scene: 'title',
    score: 0,
    bestCombo: 0,
    lives: GAME.lives,
    wave: 1,
    table,
    ship: createShip(),
    embers: [],
    mines: [],
    particles: [],
    texts: [],
    combo: 0, // ember beruntun saat ini (0 = tidak ada combo)
    comboTimer: 0, // sisa waktu sebelum combo putus
    embersCollected: 0,
    embersThisWave: 0,
    nearMisses: 0,
    deaths: 0,
    deathReason: '',
    elapsed: 0, // detik bermain sejak wave 1
    waveClearFlash: 0,
    deathFlash: 0,
    time: 0, // jam visual global (denyut, putaran Maw)
    stats: { embers: 0, nearMisses: 0, bestCombo: 0, wavesCleared: 0, timePlayed: 0 },
  };
  spawnWave(world);
  return world;
}

function spawnWave(world) {
  const { rng, table } = world;
  world.embers = [];
  world.mines = [];
  world.embersThisWave = 0;
  for (let i = 0; i < table.embersToClear + 2; i++) {
    world.embers.push(createEmber(rng, world.wave));
  }
  for (let i = 0; i < table.mines; i++) {
    world.mines.push(createMine(rng, world.wave, table.mineSpeed));
  }
}

// Pengali skor saat ini: x1 tanpa combo, x2..x8 saat combo berjalan.
export function comboMultiplier(world) {
  if (world.combo <= 1) return 1;
  return Math.min(COMBO.max, world.combo);
}

function addScore(world, base, x, y, label) {
  const mult = comboMultiplier(world);
  const pts = base * mult;
  world.score += pts;
  world.texts.push(createFloatText(
    x, y - 18,
    label ? `${label} +${pts}` : `+${pts}`,
    mult >= 4 ? '#7dffb0' : '#ffe9a8',
    mult >= 4 ? 20 : 17,
  ));
  return pts;
}

function collectEmber(world, ember, index) {
  world.embers.splice(index, 1);
  world.combo += 1;
  world.comboTimer = COMBO.window;
  world.bestCombo = Math.max(world.bestCombo, world.combo);
  world.stats.bestCombo = world.bestCombo;
  world.embersCollected += 1;
  world.stats.embers += 1;
  world.embersThisWave += 1;
  addScore(world, ember.value, ember.x, ember.y);
  world.particles.push(...explosionParticles(ember.x, ember.y, world.rng, '#ffb02e', 10));
  // Jaga ember tetap tersedia: spawn pengganti di orbit lain.
  world.embers.push(createEmber(world.rng, world.wave));
  if (world.embersThisWave >= world.table.embersToClear) {
    clearWave(world);
  }
}

function clearWave(world) {
  world.score += world.table.clearBonus;
  world.stats.wavesCleared += 1;
  world.texts.push(createFloatText(
    ARENA.centerX, ARENA.centerY - 120,
    `WAVE ${world.wave} CLEAR  +${world.table.clearBonus}`,
    '#7dffb0', 26,
  ));
  world.waveClearFlash = 1;
  world.wave += 1;
  world.table = waveTable(world.wave);
  world.embersThisWave = 0;
  spawnWave(world);
  return true; // pemanggil membunyikan fanfare
}

function killShip(world, reason) {
  world.lives -= 1;
  world.deaths += 1;
  world.deathReason = reason;
  world.combo = 0;
  world.comboTimer = 0;
  world.deathFlash = 1;
  world.particles.push(...explosionParticles(world.ship.x, world.ship.y, world.rng, '#ff5a1f', 34));
  world.particles.push(...explosionParticles(world.ship.x, world.ship.y, world.rng, '#ffe9a8', 18));
  if (world.lives <= 0) {
    world.scene = 'over';
    world.stats.timePlayed = world.elapsed;
    return 'over';
  }
  // Respawn di orbit aman, kebal sebentar, dengan kecepatan tangensial.
  const ship = world.ship;
  const a = range(world.rng, 0, Math.PI * 2);
  ship.x = ARENA.centerX + Math.cos(a) * SHIP.respawnRadius;
  ship.y = ARENA.centerY + Math.sin(a) * SHIP.respawnRadius;
  ship.vx = -Math.sin(a) * 150;
  ship.vy = Math.cos(a) * 150;
  ship.shield = SHIP.respawnShield;
  ship.trail = [];
  return 'respawn';
}

// Satu langkah fisika (dt detik). Input: { thrustX, thrustY, thrusting, flare }.
export function stepWorld(world, input, dt, hooks) {
  world.time += dt;
  if (world.scene !== 'play') return;
  world.elapsed += dt;
  const ship = world.ship;

  // --- Combo membusuk bila jeda terlalu lama.
  if (world.comboTimer > 0) {
    world.comboTimer -= dt;
    if (world.comboTimer <= 0) world.combo = 0;
  }
  if (world.waveClearFlash > 0) world.waveClearFlash = Math.max(0, world.waveClearFlash - dt * 1.5);
  if (world.deathFlash > 0) world.deathFlash = Math.max(0, world.deathFlash - dt * 1.2);
  if (ship.flareCooldown > 0) ship.flareCooldown -= dt;
  if (ship.shield > 0) ship.shield -= dt;

  // --- Gravitasi Maw: gaya memakai jarak TER-CLAMP (pullDist) supaya tidak
  // meledak di dekat pusat. Jarak mentah (rawDist) disimpan terpisah dan
  // HANYA dipakai untuk cek kematian di bawah. Jangan dicampur.
  const dx = ARENA.centerX - ship.x;
  const dy = ARENA.centerY - ship.y;
  const rawDist = Math.hypot(dx, dy);
  const pullDist = Math.max(rawDist, MAW.gravityFloor);
  const pull = Math.min(MAW.gravity * world.table.pull / (pullDist * pullDist), MAW.maxPull);
  ship.vx += (dx / pullDist) * pull * dt;
  ship.vy += (dy / pullDist) * pull * dt;

  // --- Thrust dari pemain.
  if (input.thrusting) {
    ship.vx += input.thrustX * SHIP.thrust * dt;
    ship.vy += input.thrustY * SHIP.thrust * dt;
    ship.thrusting = true;
  } else {
    ship.thrusting = false;
  }

  // --- Flare burst: dorongan seketika searah thrust.
  if (input.flare && ship.flareCooldown <= 0) {
    const fx = input.thrusting ? input.thrustX : Math.cos(ship.heading);
    const fy = input.thrusting ? input.thrustY : Math.sin(ship.heading);
    ship.vx += fx * SHIP.flareImpulse;
    ship.vy += fy * SHIP.flareImpulse;
    ship.flareCooldown = SHIP.flareCooldown;
    world.particles.push(...explosionParticles(ship.x, ship.y, world.rng, '#ff7a1a', 12));
    if (hooks && hooks.flare) hooks.flare();
  }

  // --- Batasi kecepatan, gerakkan kapal, simpan jejak.
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > SHIP.maxSpeed) {
    ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
    ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
  }
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  if (speed > 40) ship.heading = Math.atan2(ship.vy, ship.vx);
  ship.trail.push({ x: ship.x, y: ship.y });
  if (ship.trail.length > 22) ship.trail.shift();

  // --- KEMATIAN DI MAW: jarak MENTAH, tanpa clamp apa pun.
  // Kapal yang diam di dekat Maw HARUS mati "Swallowed by the Maw".
  const mawDx = ARENA.centerX - ship.x;
  const mawDy = ARENA.centerY - ship.y;
  const mawDist = Math.hypot(mawDx, mawDy); // <-- mentah, tidak di-clamp
  if (mawDist < MAW.killRadius) {
    const result = killShip(world, 'Swallowed by the Maw');
    if (hooks && hooks.death) hooks.death('maw');
    if (result === 'over' && hooks && hooks.gameOver) hooks.gameOver();
    return;
  }

  // --- Ranjau mengorbit Maw.
  for (const mine of world.mines) {
    mine.orbitAngle += mine.orbitSpeed * dt;
    mine.wobble += mine.wobbleSpeed * dt;
    mine.spinAngle += mine.spin * dt;
    const r = mine.orbitRadius + Math.sin(mine.wobble) * 6;
    mine.x = ARENA.centerX + Math.cos(mine.orbitAngle) * r;
    mine.y = ARENA.centerY + Math.sin(mine.orbitAngle) * r;
  }

  // --- Tabrakan ranjau + near-miss (hanya bila shield habis).
  if (ship.shield <= 0) {
    for (const mine of world.mines) {
      const d = Math.hypot(mine.x - ship.x, mine.y - ship.y);
      if (d < MINE.hitRadius) {
        const result = killShip(world, 'Struck a void mine');
        if (hooks && hooks.death) hooks.death('mine');
        if (result === 'over' && hooks && hooks.gameOver) hooks.gameOver();
        return;
      }
      if (!mine.grazed && d < MINE.nearRadius) {
        mine.grazed = true;
        world.nearMisses += 1;
        world.stats.nearMisses += 1;
        const mult = comboMultiplier(world);
        const pts = MINE.nearBonus * mult;
        world.score += pts;
        world.texts.push(createFloatText(
          ship.x, ship.y - 26, `NEAR MISS +${pts}`, '#e0aaff', 19,
        ));
        if (hooks && hooks.nearMiss) hooks.nearMiss();
      } else if (mine.grazed && d > MINE.nearResetRadius) {
        mine.grazed = false; // boleh dibayar lagi di lintasan berikutnya
      }
    }
  }

  // --- Ember: denyut + kumpul.
  for (let i = world.embers.length - 1; i >= 0; i--) {
    const ember = world.embers[i];
    ember.pulse += dt * 3;
    const d = Math.hypot(ember.x - ship.x, ember.y - ship.y);
    if (d < EMBER.collectRadius) {
      const before = world.wave;
      collectEmber(world, ember, i);
      if (hooks && hooks.pickup) hooks.pickup(world.combo);
      if (world.wave !== before && hooks && hooks.waveClear) hooks.waveClear();
    }
  }

  // --- Partikel & teks melayang menua.
  for (let i = world.particles.length - 1; i >= 0; i--) {
    const p = world.particles[i];
    p.life -= dt;
    if (p.life <= 0) { world.particles.splice(i, 1); continue; }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.985;
    p.vy *= 0.985;
  }
  for (let i = world.texts.length - 1; i >= 0; i--) {
    const t = world.texts[i];
    t.life -= dt;
    t.y -= 34 * dt;
    if (t.life <= 0) world.texts.splice(i, 1);
  }
}

// Mulai permainan baru dari title / game over.
export function startGame(world) {
  const seed = world.seed;
  const fresh = createWorld(seed);
  // Pertahankan seed yang sama supaya restart deterministik.
  Object.assign(world, fresh);
  world.scene = 'play';
}

// Kembali ke title screen.
export function toTitle(world) {
  world.scene = 'title';
}

// ---- Scene deterministik untuk screenshot (?shot=...&seed=N) ----
// Setiap scene dibangun dari world seed yang sama, lalu dimajukan sejumlah
// langkah tetap — jadi tangkapan layar selalu sama untuk seed yang sama.

export function buildShotScene(shot, seed) {
  const world = createWorld(seed);
  const idle = { thrustX: 0, thrustY: 0, thrusting: false, flare: false };
  if (shot === 'title') {
    world.scene = 'title';
    // Hiasan: kapal mengorbit pelan di title.
    for (let i = 0; i < 120; i++) stepTitleOrbit(world, 1 / 60);
    world.time = 2.0; // jam pas: prompt "PRESS ENTER..." dalam fase nyala
    return world;
  }
  if (shot === 'play') {
    world.scene = 'play';
    world.score = 1240;
    world.combo = 4;
    world.comboTimer = COMBO.window;
    world.bestCombo = 4;
    world.stats.bestCombo = 4;
    world.wave = 2;
    world.table = waveTable(2);
    world.embersCollected = 11;
    world.stats.embers = 11;
    world.embersThisWave = 3;
    // Kebal selama setup supaya kapal tidak sempat mati sebelum difoto,
    // lalu kembalikan nyawa/combo ke nilai pameran.
    world.ship.shield = 999;
    // Dorong kapal ke arah ember terdekat selama 90 frame: aksi di tengah layar.
    for (let i = 0; i < 90; i++) {
      const ember = world.embers[0];
      const dx = ember.x - world.ship.x;
      const dy = ember.y - world.ship.y;
      const len = Math.hypot(dx, dy) || 1;
      stepWorld(world, { thrustX: dx / len, thrustY: dy / len, thrusting: true, flare: false }, 1 / 60, null);
      if (world.scene !== 'play') break;
    }
    world.ship.shield = 0;
    world.lives = 3;
    world.combo = 4;
    world.comboTimer = COMBO.window;
    world.score = Math.max(world.score, 1240);
    // Jangan biarkan kapal berakhir menempel Maw di foto.
    const dC = Math.hypot(world.ship.x - ARENA.centerX, world.ship.y - ARENA.centerY);
    if (dC < 120) {
      const a = Math.atan2(world.ship.y - ARENA.centerY, world.ship.x - ARENA.centerX);
      world.ship.x = ARENA.centerX + Math.cos(a) * 200;
      world.ship.y = ARENA.centerY + Math.sin(a) * 200;
    }
    return world;
  }
  if (shot === 'near') {
    world.scene = 'play';
    world.score = 860;
    world.combo = 3;
    world.comboTimer = COMBO.window;
    world.bestCombo = 3;
    world.stats.bestCombo = 3;
    world.wave = 2;
    world.table = waveTable(2);
    world.embersThisWave = 2;
    // Ranjau dipindah ke sisi kanan tengah arena supaya teks "NEAR MISS"
    // tidak menabrak HUD skor di atas; kapal di kirinya, menjauh pelan.
    const mine = world.mines[0];
    mine.orbitAngle = 0.3;
    mine.x = ARENA.centerX + Math.cos(mine.orbitAngle) * mine.orbitRadius;
    mine.y = ARENA.centerY + Math.sin(mine.orbitAngle) * mine.orbitRadius;
    world.ship.x = mine.x - (MINE.nearRadius - 6);
    world.ship.y = mine.y;
    world.ship.vx = -60;
    world.ship.vy = 0;
    for (let i = 0; i < 12; i++) stepWorld(world, idle, 1 / 60, null);
    return world;
  }
  if (shot === 'end' || shot === 'over') {
    world.scene = 'over';
    world.score = 2480;
    world.lives = 0;
    world.deathReason = 'Struck a void mine';
    world.wave = 3;
    world.table = waveTable(3);
    world.embersThisWave = 5;
    world.stats = { embers: 23, nearMisses: 7, bestCombo: 6, wavesCleared: 2, timePlayed: 187 };
    world.elapsed = 187;
    world.time = 2.0; // prompt "PRESS R..." dalam fase nyala
    world.particles.push(...explosionParticles(ARENA.centerX + 120, ARENA.centerY - 40, world.rng, '#ff5a1f', 30));
    return world;
  }
  world.scene = 'title';
  return world;
}

// Orbit hiasan di title: kapal melayang tanpa input pemain.
function stepTitleOrbit(world, dt) {
  world.time += dt;
  const ship = world.ship;
  const dx = ARENA.centerX - ship.x;
  const dy = ARENA.centerY - ship.y;
  const dist = Math.max(Math.hypot(dx, dy), MAW.gravityFloor);
  const pull = Math.min(MAW.gravity / (dist * dist), MAW.maxPull);
  ship.vx += (dx / dist) * pull * dt * 0.35;
  ship.vy += (dy / dist) * pull * dt * 0.35;
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  ship.heading = Math.atan2(ship.vy, ship.vx);
  ship.trail.push({ x: ship.x, y: ship.y });
  if (ship.trail.length > 22) ship.trail.shift();
  for (const mine of world.mines) {
    mine.orbitAngle += mine.orbitSpeed * dt;
    mine.spinAngle += mine.spin * dt;
    mine.x = ARENA.centerX + Math.cos(mine.orbitAngle) * mine.orbitRadius;
    mine.y = ARENA.centerY + Math.sin(mine.orbitAngle) * mine.orbitRadius;
  }
  for (const ember of world.embers) ember.pulse += dt * 3;
}
