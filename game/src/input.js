// EMBER ORBIT — input.js
// Keyboard + mouse diubah menjadi satu vektor thrust yang dimengerti world.js.
// Mouse mengarahkan (dorong ke kursor), WASD/panah thrust, Space/Shift flare.

export function createInput(canvas) {
  const keys = new Set();
  const mouse = { x: 0, y: 0, inside: false, down: false };
  const pressed = new Set(); // tombol yang baru ditekan sejak frame terakhir dibaca

  function keyName(event) {
    // Normalisasi ke huruf kecil: 'Enter' -> 'enter', 'Shift' -> 'shift',
    // 'ArrowUp' -> 'arrowup'. Tanpa ini, pengecekan 'enter'/'shift' di
    // main.js tidak pernah cocok karena event.key memakai huruf besar.
    return event.key.toLowerCase();
  }

  function onKeyDown(event) {
    const k = keyName(event);
    if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
      event.preventDefault();
    }
    if (!keys.has(k)) pressed.add(k);
    keys.add(k);
  }

  function onKeyUp(event) {
    keys.delete(keyName(event));
  }

  function onMouseMove(event) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = (event.clientX - rect.left) * (canvas.width / rect.width);
    mouse.y = (event.clientY - rect.top) * (canvas.height / rect.height);
    mouse.inside = true;
  }

  function onMouseDown(event) {
    onMouseMove(event);
    mouse.down = true;
    pressed.add('click');
  }

  function onMouseUp() {
    mouse.down = false;
  }

  function onBlur() {
    keys.clear();
    mouse.down = false;
  }

  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);

  // Vektor thrust dari keyboard: -1..1 per sumbu, dinormalisasi.
  function keyboardVector() {
    let x = 0;
    let y = 0;
    if (keys.has('a') || keys.has('arrowleft')) x -= 1;
    if (keys.has('d') || keys.has('arrowright')) x += 1;
    if (keys.has('w') || keys.has('arrowup')) y -= 1;
    if (keys.has('s') || keys.has('arrowdown')) y += 1;
    const len = Math.hypot(x, y);
    if (len > 0) {
      x /= len;
      y /= len;
    }
    return { x, y, active: len > 0 };
  }

  return {
    mouse,
    // Arah dorong kapal dari posisi kapal menuju titik tertentu (dipakai world
    // untuk mouse-steer). Mengembalikan vektor satuan + kekuatan 0..1.
    steerToward(fromX, fromY, targetX, targetY) {
      const dx = targetX - fromX;
      const dy = targetY - fromY;
      const dist = Math.hypot(dx, dy);
      if (dist < 4) return { x: 0, y: 0, strength: 0 };
      return { x: dx / dist, y: dy / dist, strength: Math.min(1, dist / 120) };
    },
    keyboardVector,
    // Benar bila tombol baru ditekan sejak pemanggilan terakhir.
    // Dipakai untuk aksi sekali-tekan: mulai, pause, restart, mute, flare.
    wasPressed(name) {
      return pressed.has(name);
    },
    consumePressed(name) {
      return pressed.delete(name);
    },
    endFrame() {
      pressed.clear();
    },
    get mouseDown() {
      return mouse.down;
    },
    get mouseInside() {
      return mouse.inside;
    },
  };
}
