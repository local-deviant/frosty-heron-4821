// EMBER ORBIT — audio.js
// Semua suara disintesis dengan WebAudio: tanpa file audio eksternal, tanpa
// request network. Nada pickup naik mengikuti combo, near-miss berkilau,
// ledakan dari noise, fanfare tiap clear wave, bass pulse berdenyut.

export function createAudio() {
  let ctx = null;
  let muted = false;
  let bassTimer = 0;
  let beat = 0;

  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    } catch {
      ctx = null;
    }
    return ctx;
  }

  // Dipanggil dari gesture pertama (klik / tombol) supaya AudioContext boleh jalan.
  function unlock() {
    const c = ensure();
    if (c && c.state === 'suspended') {
      c.resume().catch(() => {});
    }
  }

  function tone(freq, dur, type, vol, when, slideTo) {
    if (muted) return;
    const c = ensure();
    if (!c) return;
    try {
      const t0 = c.currentTime + (when || 0);
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), t0 + dur);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(vol || 0.2, t0 + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(gain).connect(c.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.05);
    } catch {
      // Headless / tanpa audio: game tetap jalan tanpa suara.
    }
  }

  function noiseBurst(dur, vol, lowpass) {
    if (muted) return;
    const c = ensure();
    if (!c) return;
    try {
      const t0 = c.currentTime;
      const len = Math.max(1, Math.floor(c.sampleRate * dur));
      const buffer = c.createBuffer(1, len, c.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = c.createBufferSource();
      src.buffer = buffer;
      const filter = c.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = lowpass || 900;
      const gain = c.createGain();
      gain.gain.setValueAtTime(vol || 0.3, t0);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(filter).connect(gain).connect(c.destination);
      src.start(t0);
    } catch {
      // Tanpa audio: abaikan.
    }
  }

  return {
    unlock,
    get muted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    // Pickup: nada naik mengikuti combo (x1 rendah -> x8 tinggi).
    pickup(combo) {
      const step = Math.max(1, Math.min(8, combo || 1));
      const base = 520 * Math.pow(1.059463, (step - 1) * 2);
      tone(base, 0.14, 'triangle', 0.22);
      tone(base * 1.5, 0.18, 'sine', 0.14, 0.03);
    },
    // Near-miss: shimmer dua nada tinggi yang cepat.
    nearMiss() {
      tone(1240, 0.1, 'sine', 0.12);
      tone(1860, 0.16, 'sine', 0.1, 0.05);
    },
    // Ledakan: noise + nada jatuh.
    explosion() {
      noiseBurst(0.5, 0.4, 700);
      tone(160, 0.45, 'sawtooth', 0.18, 0, 40);
    },
    // Fanfare clear wave: arpeggio naik 4 nada.
    fanfare() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((f, i) => tone(f, 0.22, 'triangle', 0.2, i * 0.09));
    },
    // Flare burst: whoosh pendek.
    flare() {
      noiseBurst(0.18, 0.16, 2400);
      tone(300, 0.16, 'sine', 0.1, 0, 720);
    },
    // Dipanggil tiap frame saat bermain: denyut bass pelan tiap 0,5 detik,
    // makin cepat di wave tinggi.
    update(dt, wave, playing) {
      if (!playing || muted) return;
      bassTimer += dt;
      const interval = Math.max(0.32, 0.55 - wave * 0.03);
      if (bassTimer >= interval) {
        bassTimer = 0;
        beat = (beat + 1) % 4;
        tone(beat === 0 ? 98 : 65.4, 0.22, 'sine', 0.11);
      }
    },
  };
}
