// EMBER ORBIT — config.js
// Satu-satunya tempat angka tuning tinggal: fisika orbit, tabel wave, palet.
// Semua modul lain mengimpor dari sini, jadi mengubah "rasa" game = edit file ini.

export const ARENA = {
  width: 960,
  height: 640,
  centerX: 480,
  centerY: 320,
};

// The Maw: sumur gravitasi di tengah arena.
export const MAW = {
  // Jari-jari visual pusaran (gambar), dan jari-jari bunuh (fisika).
  // Keduanya sengaja berbeda: killRadius HARUS dibandingkan dengan jarak
  // mentah (tak-ter-clamp) di world.js — jangan pernah clamp sebelum cek ini.
  visualRadius: 46,
  killRadius: 30,
  // Tarikan dasar; dikali wave.pull di bawah.
  gravity: 26000,
  // Jarak minimum yang dipakai HANYA untuk menghitung gaya gravitasi
  // (supaya gaya tidak meledak di dekat pusat). Bukan untuk cek kematian.
  gravityFloor: 70,
  maxPull: 460,
};

export const SHIP = {
  radius: 11,
  thrust: 540, // px/s^2
  maxSpeed: 430,
  flareImpulse: 300, // px/s sekali tekan Space/Shift
  flareCooldown: 1.6, // detik
  respawnShield: 2.0, // detik kebal setelah respawn
  respawnRadius: 250, // jarak orbit aman saat respawn
};

export const EMBER = {
  radius: 9,
  collectRadius: 24, // jarak kapal-ember yang dihitung tertangkap
  baseValue: 10,
  minOrbit: 95,
  maxOrbit: 300,
};

export const MINE = {
  radius: 14,
  hitRadius: 24, // kapal + ranjau bersentuhan di bawah jarak ini
  nearRadius: 52, // lewat sedekat ini tanpa kena = near-miss
  nearResetRadius: 96, // menjauh sejauh ini baru boleh near-miss lagi
  minOrbit: 115,
  maxOrbit: 305,
  nearBonus: 25,
};

// Satu wave = satu "ronde" arcade: berapa ember harus dikumpulkan,
// berapa ranjau mengorbit, seberapa kuat Maw menarik, seberapa cepat ranjau.
export function waveTable(wave) {
  const n = Math.max(1, wave | 0);
  return {
    wave: n,
    embersToClear: 5 + n, // ember yang harus dikumpulkan untuk clear wave
    mines: Math.min(4 + 2 * (n - 1), 16),
    pull: 1 + 0.12 * (n - 1), // pengali gravitasi Maw
    mineSpeed: 1 + 0.15 * (n - 1), // pengali kecepatan orbit ranjau
    clearBonus: 150,
  };
}

export const COMBO = {
  window: 2.5, // detik antar ember agar combo tetap hidup
  max: 8, // pengali tertinggi x8
};

export const GAME = {
  lives: 3,
  fixedStep: 1 / 60,
};

// Palet: gelap, ember oranye menyala, ranjau ungu berduri, kapal percikan putih-emas.
export const PALETTE = {
  background: '#07060f',
  arenaRing: 'rgba(120, 110, 255, 0.10)',
  mawCore: '#ff5a1f',
  mawMid: '#c22ed0',
  mawOuter: '#2a0a4a',
  ember: '#ffb02e',
  emberCore: '#fff3c4',
  mine: '#b45cff',
  mineSpike: '#e0aaff',
  mineCore: '#3d0a5e',
  ship: '#ffe9a8',
  shipFlame: '#ff7a1a',
  trail: 'rgba(255, 176, 46, 0.55)',
  hudText: '#f5f0ff',
  hudDim: '#9d94c7',
  danger: '#ff3d5e',
  good: '#7dffb0',
};
