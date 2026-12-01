// EMBER ORBIT — entities.js
// Pabrik entitas: kapal-percikan, ember, ranjau void, partikel, teks melayang.
// File ini hanya membuat dan mengatur data — gerak dan tabrakan tinggal di world.js.

import { ARENA, MAW, SHIP, EMBER, MINE } from './config.js';
import { angle, range } from './random.js';

// Kapal-percikan: posisi, kecepatan, arah hadap, status flare & shield.
export function createShip() {
  return {
    kind: 'ship',
    x: ARENA.centerX + SHIP.respawnRadius,
    y: ARENA.centerY,
    vx: 0,
    vy: -140, // kecepatan tangensial awal: langsung mengorbit
    heading: -Math.PI / 2,
    radius: SHIP.radius,
    flareCooldown: 0,
    shield: 0,
    thrusting: false,
    trail: [], // jejak posisi terakhir untuk digambar
  };
}

// Ember: titik cahaya yang mengapung pelan di orbitnya.
export function createEmber(rng, wave) {
  const a = angle(rng);
  const r = range(rng, EMBER.minOrbit, EMBER.maxOrbit);
  return {
    kind: 'ember',
    x: ARENA.centerX + Math.cos(a) * r,
    y: ARENA.centerY + Math.sin(a) * r,
    radius: EMBER.radius,
    value: EMBER.baseValue,
    pulse: rng() * Math.PI * 2, // fase denyut cahaya
    drift: range(rng, -6, 6), // gerak radial pelan
    wave,
  };
}

// Ranjau void: berduri, mengorbit Maw dengan kecepatan sudut tetap.
// `grazed` menandai near-miss sudah dibayar untuk lintasan ini.
export function createMine(rng, wave, speedMul) {
  const a = angle(rng);
  const r = range(rng, MINE.minOrbit, MINE.maxOrbit);
  const dir = rng() < 0.5 ? -1 : 1;
  const orbitSpeed = dir * range(rng, 0.22, 0.55) * speedMul;
  return {
    kind: 'mine',
    x: ARENA.centerX + Math.cos(a) * r,
    y: ARENA.centerY + Math.sin(a) * r,
    orbitRadius: r,
    orbitAngle: a,
    orbitSpeed,
    wobble: range(rng, 0, Math.PI * 2),
    wobbleSpeed: range(rng, 0.4, 1.1),
    radius: MINE.radius,
    spin: range(rng, -1.4, 1.4), // putaran duri
    spinAngle: rng() * Math.PI * 2,
    grazed: false,
    wave,
  };
}

// Partikel: serpihan ledakan / percikan flare / debu ember.
export function createParticle(x, y, vx, vy, life, size, color) {
  return {
    kind: 'particle',
    x, y, vx, vy,
    life,
    maxLife: life,
    size,
    color,
  };
}

// Ledakan: cincin partikel ke segala arah.
export function explosionParticles(x, y, rng, color, count) {
  const out = [];
  const n = count || 26;
  for (let i = 0; i < n; i++) {
    const a = angle(rng);
    const speed = range(rng, 40, 260);
    out.push(createParticle(
      x, y,
      Math.cos(a) * speed, Math.sin(a) * speed,
      range(rng, 0.4, 0.9),
      range(rng, 2, 5),
      color || '#ffb02e',
    ));
  }
  return out;
}

// Teks melayang: "+20", "NEAR MISS +50", "WAVE 2 CLEAR +150".
export function createFloatText(x, y, text, color, size) {
  return {
    kind: 'floatText',
    x, y,
    text,
    color: color || '#f5f0ff',
    size: size || 18,
    life: 1.1,
    maxLife: 1.1,
  };
}
