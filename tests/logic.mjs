// Tes logika EMBER ORBIT — Node, tanpa browser.
// Jalankan: node tests/logic.mjs   (dari root entry)
// Mengimpor world.js langsung: fisika, tabrakan, combo, wave, game over.
import { createWorld, stepWorld, startGame, buildShotScene, comboMultiplier } from '../game/src/world.js';
import { ARENA, MAW, MINE, EMBER } from '../game/src/config.js';

let pass = 0;
let fail = 0;
function check(name, cond, detail) {
  if (cond) {
    pass++;
    console.log(`PASS  ${name}`);
  } else {
    fail++;
    console.log(`FAIL  ${name}${detail ? ` — ${detail}` : ''}`);
  }
}
const idle = { thrustX: 0, thrustY: 0, thrusting: false, flare: false };
const DT = 1 / 60;
function playWorld(seed) {
  const w = createWorld(seed || 7);
  w.scene = 'play';
  return w;
}

// 1. Kumpul ember: skor naik, ember terhitung.
{
  const w = playWorld();
  const ember = w.embers[0];
  w.ship.x = ember.x;
  w.ship.y = ember.y;
  w.ship.vx = 0;
  w.ship.vy = 0;
  stepWorld(w, idle, DT, null);
  check('kumpul ember: skor +10, terhitung 1', w.score === 10 && w.embersCollected === 1, `score=${w.score} collected=${w.embersCollected}`);
}

// 2. Tabrakan ranjau: nyawa 3->2, alasan jelas, respawn dengan shield.
{
  const w = playWorld();
  const mine = w.mines[0];
  w.ship.x = mine.x;
  w.ship.y = mine.y;
  w.ship.vx = 0;
  w.ship.vy = 0;
  stepWorld(w, idle, DT, null);
  check('tabrakan ranjau: lives 3->2, alasan "Struck a void mine"',
    w.lives === 2 && w.deathReason === 'Struck a void mine' && w.ship.shield > 0,
    `lives=${w.lives} reason=${w.deathReason} shield=${w.ship.shield}`);
}

// 3. KRITIS — jatuh ke Maw: kapal diam di radius 25 HARUS mati
//    "Swallowed by the Maw" (jarak mentah, tak-ter-clamp).
{
  const w = playWorld();
  w.ship.x = ARENA.centerX + 25;
  w.ship.y = ARENA.centerY;
  w.ship.vx = 0;
  w.ship.vy = 0;
  stepWorld(w, idle, DT, null);
  check('jatuh Maw (diam r=25): mati "Swallowed by the Maw"',
    w.lives === 2 && w.deathReason === 'Swallowed by the Maw',
    `lives=${w.lives} reason=${w.deathReason}`);
}
// 3b. Kapal yang ditarik masuk Maw dari jauh juga harus mati, bukan lolos.
{
  const w = playWorld();
  w.ship.x = ARENA.centerX + 120;
  w.ship.y = ARENA.centerY;
  w.ship.vx = 0;
  w.ship.vy = 0;
  let died = false;
  for (let i = 0; i < 60 * 20; i++) {
    stepWorld(w, idle, DT, null);
    if (w.deathReason === 'Swallowed by the Maw') { died = true; break; }
    if (w.scene !== 'play') break;
  }
  check('jatuh Maw (ditarik dari r=120): mati dalam 20 detik', died, `reason=${w.deathReason} lives=${w.lives}`);
}

// 4. Naik wave + bonus clear +150.
{
  const w = playWorld();
  w.embersThisWave = w.table.embersToClear - 1;
  const before = w.score;
  const ember = w.embers[0];
  w.ship.x = ember.x;
  w.ship.y = ember.y;
  w.ship.vx = 0;
  w.ship.vy = 0;
  stepWorld(w, idle, DT, null);
  check('clear wave: wave 1->2, bonus +150 masuk skor',
    w.wave === 2 && w.score === before + 10 + 150,
    `wave=${w.wave} score=${w.score} expected=${before + 160}`);
}

// 5. Game over di 0 nyawa.
{
  const w = playWorld();
  w.lives = 1;
  const mine = w.mines[0];
  w.ship.x = mine.x;
  w.ship.y = mine.y;
  w.ship.vx = 0;
  w.ship.vy = 0;
  stepWorld(w, idle, DT, null);
  check('game over: lives 0, scene over, skor tersimpan',
    w.lives === 0 && w.scene === 'over' && w.score >= 0,
    `lives=${w.lives} scene=${w.scene}`);
}

// 6. Restart reset total.
{
  const w = playWorld();
  w.score = 999;
  w.lives = 1;
  w.wave = 4;
  w.scene = 'over';
  startGame(w);
  check('restart: skor 0, lives 3, wave 1, scene play',
    w.score === 0 && w.lives === 3 && w.wave === 1 && w.scene === 'play',
    `score=${w.score} lives=${w.lives} wave=${w.wave} scene=${w.scene}`);
}

// 7. Combo: ember kedua beruntun bernilai 2x.
{
  const w = playWorld();
  const e1 = w.embers[0];
  w.ship.x = e1.x; w.ship.y = e1.y; w.ship.vx = 0; w.ship.vy = 0;
  stepWorld(w, idle, DT, null);
  const s1 = w.score;
  const e2 = w.embers[0];
  w.ship.x = e2.x; w.ship.y = e2.y; w.ship.vx = 0; w.ship.vy = 0;
  stepWorld(w, idle, DT, null);
  check('combo: ember ke-2 = 20 poin (10 x2), combo=2',
    s1 === 10 && w.score === 30 && w.combo === 2 && comboMultiplier(w) === 2,
    `s1=${s1} score=${w.score} combo=${w.combo}`);
}

// 8. Near-miss: lewat dekat ranjau = bonus +25, sekali per lintasan.
{
  const w = playWorld();
  const mine = w.mines[0];
  w.ship.x = mine.x + MINE.nearRadius - 6;
  w.ship.y = mine.y;
  w.ship.vx = 0;
  w.ship.vy = 0;
  stepWorld(w, idle, DT, null);
  check('near-miss: +25 per ranjau, nearMisses>=1, teks NEAR MISS muncul',
    w.nearMisses >= 1 && w.score === 25 * w.nearMisses && w.texts.some((t) => t.text.startsWith('NEAR MISS')),
    `score=${w.score} near=${w.nearMisses}`);
}

// 9. Determinisme: dua world seed sama = posisi ember/ranjau sama.
{
  const a = createWorld(7);
  const b = createWorld(7);
  const same = a.embers.every((e, i) => e.x === b.embers[i].x && e.y === b.embers[i].y)
    && a.mines.every((m, i) => m.x === b.mines[i].x && m.y === b.mines[i].y);
  check('determinisme world seed=7: ember & ranjau identik', same);
}

// 10. Scene screenshot deterministik.
{
  const a = buildShotScene('play', 7);
  const b = buildShotScene('play', 7);
  check('determinisme scene play: skor & posisi kapal identik',
    a.score === b.score && a.ship.x === b.ship.x && a.ship.y === b.ship.y,
    `score ${a.score} vs ${b.score}`);
  const near = buildShotScene('near', 7);
  check('scene near: teks NEAR MISS terlihat',
    near.texts.some((t) => t.text.startsWith('NEAR MISS')), `texts=${near.texts.map((t) => t.text).join('|')}`);
  const end = buildShotScene('end', 7);
  check('scene end: game over, FINAL SCORE 2480',
    end.scene === 'over' && end.score === 2480 && end.lives === 0,
    `scene=${end.scene} score=${end.score}`);
}

console.log(`\n${pass} pass, ${fail} fail`);
process.exit(fail === 0 ? 0 : 1);
