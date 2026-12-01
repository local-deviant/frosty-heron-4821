// EMBER ORBIT — random.js
// RNG seed deterministik (mulberry32) supaya mode screenshot ?seed=N selalu
// menghasilkan arena yang sama, dan supaya tes logika bisa diulang persis.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Angka acak dalam [min, max).
export function range(rng, min, max) {
  return min + rng() * (max - min);
}

// Pilihan acak dari array.
export function pick(rng, items) {
  return items[Math.floor(rng() * items.length) % items.length];
}

// Sudut acak 0..2*pi.
export function angle(rng) {
  return rng() * Math.PI * 2;
}
