/*
  SYNTH — every built-in sound is generated in code (no files to download,
  no copyright issues, works offline). engine.js renders each recipe ONCE into
  an AudioBuffer at load time, so pressing a button just starts a buffer:
  zero processing at play time = no delay.
*/
(function () {
  let C = null;   // the (offline) audio context currently being rendered into
  let NB = null;  // white-noise buffer for that context

  /* ---------- small helpers ---------- */
  const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  function hz(n) {
    if (typeof n === 'number') return n;
    const m = /^([A-G])([#b]?)(\d)$/.exec(n);
    const semi = NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
    const midi = semi + (+m[3] + 1) * 12;
    return 440 * Math.pow(2, (midi - 69) / 12);
  }
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const MAJ = [0, 2, 4, 5, 7, 9, 11];
  function scale(rootMidi, count) {
    const out = [];
    for (let i = 0; i < count; i++) {
      const oct = Math.floor(i / 7);
      out.push(440 * Math.pow(2, (rootMidi + oct * 12 + MAJ[i % 7] - 69) / 12));
    }
    return out;
  }
  const PENT = ['C6', 'D6', 'E6', 'G6', 'A6', 'C7', 'D7', 'E7'];

  function env(p, t, d, v, a, shape, rel) {
    const peak = Math.max(v, 0.0002);
    p.setValueAtTime(0.0001, t);
    p.exponentialRampToValueAtTime(peak, t + a);
    if (shape === 'sus') p.setValueAtTime(peak, Math.max(t + a, t + d - rel));
    p.exponentialRampToValueAtTime(0.0001, t + d);
  }
  function dest(o, pan) {
    if (!pan) return o;
    const p = C.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    p.connect(o);
    return p;
  }

  function tone(o, t, n, d, opt = {}) {
    const { type = 'sine', v = 0.3, a = 0.005, shape = 'perc', rel = 0.1, to = null, gt = d,
      glide = 'exp', vib = 0, vr = 5, vd = 0, det = 0, pan = 0, lp = 0, q = 0.7 } = opt;
    const os = C.createOscillator();
    os.type = type;
    os.frequency.setValueAtTime(hz(n), t);
    if (to != null) {
      if (glide === 'lin') os.frequency.linearRampToValueAtTime(hz(to), t + gt);
      else os.frequency.exponentialRampToValueAtTime(hz(to), t + gt);
    }
    if (det) os.detune.setValueAtTime(det, t);
    if (vib) {
      const l = C.createOscillator(); l.frequency.value = vr;
      const lg = C.createGain();
      lg.gain.setValueAtTime(0, t);
      lg.gain.linearRampToValueAtTime(vib, t + vd + 0.08);
      l.connect(lg); lg.connect(os.detune);
      l.start(t); l.stop(t + d + 0.1);
    }
    const g = C.createGain();
    env(g.gain, t, d, v, a, shape, rel);
    let node = os;
    if (lp) {
      const f = C.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; f.Q.value = q;
      os.connect(f); node = f;
    }
    node.connect(g); g.connect(dest(o, pan));
    os.start(t); os.stop(t + d + 0.05);
    return { os, g };
  }

  function noise(o, t, d, opt = {}) {
    const { v = 0.3, a = 0.002, shape = 'perc', rel = 0.1, type = 'bandpass', fq = 1000,
      to = null, gt = d, q = 1, pan = 0 } = opt;
    const s = C.createBufferSource(); s.buffer = NB; s.loop = true;
    const f = C.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(fq, t); f.Q.value = q;
    if (to) f.frequency.exponentialRampToValueAtTime(to, t + gt);
    const g = C.createGain();
    env(g.gain, t, d, v, a, shape, rel);
    s.connect(f); f.connect(g); g.connect(dest(o, pan));
    s.start(t, Math.random() * 1.5); s.stop(t + d + 0.05);
    return { s, f, g };
  }

  /* ---------- instruments ---------- */
  function bell(o, t, n, d = 1.6, v = 0.2, pan = 0) {
    const f = hz(n);
    [[1, 1], [2, 0.45], [3, 0.22], [4.2, 0.15], [5.4, 0.08]].forEach(([r, amp], i) => {
      if (f * r < 18000) tone(o, t, f * r, d / (1 + i * 0.7), { v: v * amp, a: 0.002, pan });
    });
  }
  function mallet(o, t, n, d = 0.6, v = 0.25, pan = 0) {
    const f = hz(n);
    tone(o, t, f, d, { v, pan, a: 0.002 });
    tone(o, t, f * 4, d * 0.25, { v: v * 0.2, pan, a: 0.001 });
    if (f * 9.2 < 18000) tone(o, t, f * 9.2, 0.04, { v: v * 0.08, pan, a: 0.001 });
  }
  function pluck(o, t, n, d = 0.7, v = 0.22, pan = 0) {
    const f = hz(n);
    tone(o, t, f, d, { type: 'triangle', v, pan, a: 0.002 });
    tone(o, t, f * 2, d * 0.45, { v: v * 0.35, pan, a: 0.002 });
    tone(o, t, f * 3, d * 0.2, { v: v * 0.15, pan, a: 0.002 });
  }
  function strum(o, t, notes, d = 0.9, v = 0.13) {
    notes.forEach((n, i) => pluck(o, t + i * 0.018, n, d, v));
  }
  function flute(o, t, n, d, v = 0.25) {
    tone(o, t, n, d, { v, a: 0.03, shape: 'sus', rel: 0.08, vib: 10, vr: 5, vd: 0.1 });
    noise(o, t, d, { type: 'bandpass', fq: hz(n), q: 8, v: v * 0.12, a: 0.03, shape: 'sus', rel: 0.08 });
  }
  function brass(o, t, n, d = 0.4, v = 0.16, opt = {}) {
    const f = hz(n);
    const { pan = 0, bright = 5, vib = d > 0.7 ? 14 : 0 } = opt;
    [-7, 7].forEach((dt) => {
      const os = C.createOscillator(); os.type = 'sawtooth'; os.frequency.value = f; os.detune.value = dt;
      if (vib) {
        const l = C.createOscillator(); l.frequency.value = 5.5;
        const lg = C.createGain();
        lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(vib, t + 0.35);
        l.connect(lg); lg.connect(os.detune); l.start(t); l.stop(t + d + 0.1);
      }
      const fl = C.createBiquadFilter(); fl.type = 'lowpass'; fl.Q.value = 1.2;
      const top = Math.min(f * bright, 12000);
      fl.frequency.setValueAtTime(f * 1.1, t);
      fl.frequency.linearRampToValueAtTime(top, t + 0.05);
      fl.frequency.linearRampToValueAtTime(top * 0.7, t + 0.25);
      const g = C.createGain();
      env(g.gain, t, d, v / 2, 0.025, 'sus', Math.min(0.18, d * 0.4));
      os.connect(fl); fl.connect(g); g.connect(dest(o, pan));
      os.start(t); os.stop(t + d + 0.05);
    });
  }

  /* ---------- drums & claps ---------- */
  const kick = (o, t, v = 0.6) => tone(o, t, 140, 0.4, { to: 42, gt: 0.15, v });
  function snare(o, t, v = 0.35, pan = 0) {
    noise(o, t, 0.16, { type: 'highpass', fq: 1800, v, pan });
    tone(o, t, 200, 0.07, { type: 'triangle', v: v * 0.6, pan, to: 160 });
  }
  const tom = (o, t, n = 100, v = 0.45) => tone(o, t, hz(n) * 1.6, 0.4, { to: hz(n), gt: 0.12, v });
  const hat = (o, t, v = 0.1, d = 0.05) => noise(o, t, d, { type: 'highpass', fq: 8000, v, a: 0.001 });
  function crash(o, t, v = 0.3, d = 2.5) {
    noise(o, t, d, { type: 'highpass', fq: 4500, v, q: 0.5, a: 0.001 });
    noise(o, t, d * 0.5, { type: 'bandpass', fq: 8500, v: v * 0.5, q: 0.7, a: 0.001 });
  }
  function roll(o, t, d, v0 = 0.05, v1 = 0.3) {
    for (let x = 0, i = 0; x < d; x += 0.035, i++) {
      const k = x / d;
      snare(o, t + x, (v0 + (v1 - v0) * k * k) * (i % 2 ? 0.8 : 1), i % 2 ? 0.15 : -0.15);
    }
  }
  function clap(o, t, v = 0.5, pan = 0, fq = 1300) {
    [0, 0.01, 0.021].forEach((dt) => noise(o, t + dt, 0.011, { type: 'bandpass', fq, q: 1.3, v, a: 0.0008, pan }));
    noise(o, t + 0.03, 0.16, { type: 'bandpass', fq, q: 1.1, v: v * 0.75, a: 0.001, pan });
  }
  function groupClap(o, t, n = 7) {
    for (let k = 0; k < n; k++) clap(o, t + rnd(0, 0.03), rnd(0.2, 0.35), rnd(-0.7, 0.7), rnd(900, 2000));
  }
  // A crowd of claps, computed directly into a sample buffer (light and realistic).
  function applause(o, t, d, density, inT = 0.4, outT = 1.2, v = 1.6) {
    const sr = C.sampleRate, len = Math.floor(d * sr);
    const b = C.createBuffer(2, len, sr), L = b.getChannelData(0), R = b.getChannelData(1);
    const n = Math.floor(d * density), cl = Math.floor(0.07 * sr);
    for (let i = 0; i < n; i++) {
      const st = Math.floor(Math.random() * (len - cl)), x = st / sr;
      const amp = Math.min(1, x / inT) * Math.min(1, (d - x) / outT) * rnd(0.25, 1);
      const p = Math.random(), dec = rnd(0.006, 0.016) * sr, a = rnd(0.15, 0.55);
      let lpv = 0, prev = 0;
      for (let k = 0; k < cl; k++) {
        lpv += a * (Math.random() * 2 - 1 - lpv);
        const s = (lpv - prev) * amp * Math.exp(-k / dec);
        prev = lpv;
        L[st + k] += s * (1 - p * 0.8);
        R[st + k] += s * (0.2 + p * 0.8);
      }
    }
    const s = C.createBufferSource(); s.buffer = b;
    const f = C.createBiquadFilter(); f.type = 'peaking'; f.frequency.value = 1800; f.gain.value = 4;
    const g = C.createGain(); g.gain.value = v;
    s.connect(f); f.connect(g); g.connect(o); s.start(t);
  }
  function wooWhistle(o, t, pan = 0) {
    tone(o, t, 1300, 0.7, { to: 2500, gt: 0.22, v: 0.12, a: 0.03, shape: 'sus', rel: 0.2, pan });
  }

  /* ---------- special effects ---------- */
  function refWhistle(o, t, d, v = 0.2) {
    const os = C.createOscillator(); os.frequency.value = 2900;
    const l = C.createOscillator(); l.frequency.value = 28;
    const lg = C.createGain(); lg.gain.value = 180;
    l.connect(lg); lg.connect(os.detune);
    const g = C.createGain(); env(g.gain, t, d, v, 0.015, 'sus', 0.05);
    os.connect(g); g.connect(o);
    os.start(t); os.stop(t + d + 0.05); l.start(t); l.stop(t + d + 0.05);
    noise(o, t, d, { type: 'bandpass', fq: 2900, q: 6, v: v * 0.5, a: 0.015, shape: 'sus', rel: 0.05 });
  }
  function ringer(o, t, d, fr = 1100, v = 0.16) {
    const g = C.createGain(); env(g.gain, t, d, v, 0.01, 'sus', 0.3); g.connect(o);
    const am = C.createGain(); am.gain.value = 0.5;
    const l = C.createOscillator(); l.type = 'square'; l.frequency.value = 22;
    const lg = C.createGain(); lg.gain.value = 0.5;
    l.connect(lg); lg.connect(am.gain); am.connect(g);
    [1, 2.32, 4.25, 6.63].forEach((r, i) => {
      const os = C.createOscillator(); os.frequency.value = fr * r;
      const og = C.createGain(); og.gain.value = [1, 0.6, 0.35, 0.2][i];
      os.connect(og); og.connect(am); os.start(t); os.stop(t + d + 0.1);
    });
    l.start(t); l.stop(t + d + 0.1);
  }
  function whoosh(o, t, d = 1, v = 0.45) {
    const n = noise(o, t, d, { type: 'bandpass', fq: 350, to: 3500, gt: d * 0.45, q: 1.6, v, a: d * 0.35, shape: 'sus', rel: d * 0.5 });
    n.f.frequency.exponentialRampToValueAtTime(500, t + d);
  }
  function pop(o, t, v = 0.5) {
    tone(o, t, 650, 0.12, { to: 120, gt: 0.06, v, a: 0.001 });
    noise(o, t, 0.03, { type: 'bandpass', fq: 2000, v: v * 0.6, a: 0.001 });
  }
  function squeak(o, t) {
    const os = C.createOscillator(); os.type = 'square';
    os.frequency.setValueAtTime(950, t);
    os.frequency.linearRampToValueAtTime(1450, t + 0.05);
    os.frequency.linearRampToValueAtTime(1200, t + 0.2);
    const f = C.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 3200;
    const g = C.createGain(); env(g.gain, t, 0.22, 0.14, 0.01, 'sus', 0.05);
    os.connect(f); f.connect(g); g.connect(o); os.start(t); os.stop(t + 0.27);
  }
  function honk(o, t, d = 0.3) {
    [0, 9].forEach((dt) => tone(o, t, 370, d, { to: 340, gt: d, glide: 'lin', type: 'sawtooth', det: dt, v: 0.2, lp: 1600, q: 4, a: 0.01, shape: 'sus', rel: 0.04 }));
    tone(o, t, 185, d, { type: 'square', v: 0.06, lp: 800, shape: 'sus', rel: 0.04 });
  }
  function partyHorn(o, t, base = 330, d = 1, pan = 0) {
    const p = dest(o, pan);
    [0, 6].forEach((dt) => {
      const os = C.createOscillator(); os.type = 'sawtooth'; os.detune.value = dt;
      os.frequency.setValueAtTime(base, t);
      os.frequency.exponentialRampToValueAtTime(base * 1.55, t + 0.12);
      os.frequency.setValueAtTime(base * 1.55, t + d - 0.15);
      os.frequency.exponentialRampToValueAtTime(base * 1.45, t + d);
      const am = C.createGain(); am.gain.value = 0.6;
      const l = C.createOscillator(); l.frequency.value = 65;
      const lg = C.createGain(); lg.gain.value = 0.4;
      l.connect(lg); lg.connect(am.gain);
      const bp = C.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1400; bp.Q.value = 1.2;
      const g = C.createGain(); env(g.gain, t, d, 0.18, 0.03, 'sus', 0.08);
      os.connect(am); am.connect(bp); bp.connect(g); g.connect(p);
      os.start(t); os.stop(t + d + 0.05); l.start(t); l.stop(t + d + 0.05);
    });
  }
  function croak(o, t, d) {
    const os = C.createOscillator(); os.type = 'sawtooth';
    os.frequency.setValueAtTime(120, t); os.frequency.linearRampToValueAtTime(95, t + d);
    const am = C.createGain(); am.gain.value = 0.5;
    const l = C.createOscillator(); l.type = 'square'; l.frequency.value = 36;
    const lg = C.createGain(); lg.gain.value = 0.5;
    l.connect(lg); lg.connect(am.gain);
    const bp = C.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 650; bp.Q.value = 2.5;
    const g = C.createGain(); env(g.gain, t, d, 0.7, 0.02, 'sus', 0.05);
    os.connect(am); am.connect(bp); bp.connect(g); g.connect(o);
    os.start(t); os.stop(t + d + 0.05); l.start(t); l.stop(t + d + 0.05);
  }
  function hoot(o, t, d) {
    tone(o, t, 410, d, { to: 360, gt: d, v: 0.3, a: 0.07, shape: 'sus', rel: Math.min(0.15, d / 3) });
    tone(o, t, 820, d, { to: 720, gt: d, v: 0.03, a: 0.07, shape: 'sus', rel: Math.min(0.15, d / 3) });
  }
  function melody(o, t, beat, notes, inst, d = 0.5, v = 0.2) {
    let x = 0;
    notes.forEach(([n, b]) => {
      if (n !== '-') inst(o, t + x * beat, n, Math.max(d, b * beat * 0.9), v);
      x += b;
    });
    return x * beat;
  }

  /* ---------- the sound library ---------- */
  const S = [];
  const add = (cat, id, emoji, name, hint, dur, play, extra = {}) =>
    S.push(Object.assign({ cat, id, emoji, name, hint, dur, play }, extra));

  /* ===== PAGBUBUKAS / OPENING ===== */
  add('opening', 'fanfare', '🎺', 'Grand Fanfare', 'Pagbukas ng programa', 3.4, (o, t) => {
    const T = 0.14;
    for (let i = 0; i < 3; i++) brass(o, t + i * T, 'G4', 0.11, 0.2);
    tom(o, t + 3 * T, 65, 0.5);
    brass(o, t + 3 * T, 'C5', 0.45, 0.2);
    brass(o, t + 3 * T + 0.48, 'G4', 0.16, 0.18);
    brass(o, t + 3 * T + 0.66, 'C5', 0.16, 0.18);
    const e = t + 3 * T + 0.9;
    ['C4', 'E4', 'G4', 'C5', 'E5'].forEach((n) => brass(o, e, n, 1.9, 0.12));
    kick(o, e); crash(o, e, 0.2, 2.2);
  });
  add('opening', 'welcome-chime', '🔔', 'Welcome Chime', 'Pagpasok ng mga bisita', 2.6, (o, t) => {
    ['C6', 'E6', 'G6', 'C7'].forEach((n, i) => bell(o, t + i * 0.16, n, i === 3 ? 2 : 1.2, 0.2, (i - 1.5) * 0.3));
  }, { st: true });
  add('opening', 'welcome-jingle', '🎶', 'Welcome Jingle', 'Masayang simula', 2.9, (o, t) => {
    const m = [['C5', 0], ['E5', 0.18], ['G5', 0.36], ['C6', 0.54], ['A5', 0.9], ['B5', 1.08], ['C6', 1.26]];
    m.forEach(([n, x], i) => mallet(o, t + x, n, i === 6 ? 1.3 : 0.4, 0.25));
    strum(o, t, ['C4', 'E4', 'G4']); strum(o, t + 0.9, ['B3', 'D4', 'G4']); strum(o, t + 1.26, ['C4', 'E4', 'G4', 'C5'], 1.4);
  });
  add('opening', 'doorbell', '🚪', 'Ding-Dong', 'May dumating / bagong bisita', 2.4, (o, t) => {
    bell(o, t, 'E5', 1.8, 0.3); bell(o, t + 0.55, 'C5', 1.8, 0.3);
  });
  add('opening', 'show-start', '🎬', 'Show Start', 'Simula ng palabas / performance', 4.2, (o, t) => {
    roll(o, t, 2.2, 0.04, 0.3);
    const e = t + 2.25;
    snare(o, e, 0.4); kick(o, e); crash(o, e, 0.3, 1.9);
    ['C4', 'G4', 'C5', 'E5', 'G5'].forEach((n) => brass(o, e, n, 1.6, 0.11));
  });
  add('opening', 'gong', '🥢', 'Gong', 'Opisyal na pagsisimula', 5.5, (o, t) => {
    const f0 = 98;
    [[1, 1], [1.47, 0.7], [2.09, 0.55], [2.56, 0.45], [3.18, 0.35], [3.9, 0.25], [4.8, 0.18], [6.1, 0.12]]
      .forEach(([r, a], i) => tone(o, t, f0 * r, 5.3 - i * 0.35, { v: 0.16 * a, a: 0.02 + i * 0.01, vib: 6, vr: rnd(0.3, 1.5) }));
    noise(o, t, 1.2, { type: 'lowpass', fq: 900, v: 0.12, a: 0.003 });
  });

  /* ===== PALAKPAKAN / APPLAUSE ===== */
  add('applause', 'clap-1', '👏', 'Isang Palakpak', 'Single clap', 0.4, (o, t) => clap(o, t, 0.8));
  add('applause', 'clap-3', '👏', 'Clap Clap Clap', 'Tatlong palakpak ng grupo', 1.3, (o, t) => {
    [0, 0.33, 0.66].forEach((b) => groupClap(o, t + b, 6));
  }, { st: true });
  add('applause', 'clap-rhythm', '🙌', 'Rhythm Clap', 'Pampasigla / sabay-sabay', 3.4, (o, t) => {
    [0, 1.7].forEach((s) => [0, 0.36, 0.86, 1.03, 1.2].forEach((b) => groupClap(o, t + s + b, 7)));
  }, { st: true });
  add('applause', 'clap-speedup', '⏩', 'Pabilis na Palakpak', 'Build-up bago ang reveal', 8, (o, t) => {
    let x = 0, gap = 0.65;
    while (x < 4.2) { groupClap(o, t + x, 8); x += gap; gap = Math.max(0.12, gap * 0.85); }
    applause(o, t + x, 3.5, 120, 0.1, 1.5);
  }, { st: true });
  add('applause', 'applause-short', '👏', 'Maikling Palakpakan', 'Pagkatapos ng sagot / intro', 3.8, (o, t) => {
    applause(o, t, 3.8, 70, 0.25, 1.3);
  }, { st: true });
  add('applause', 'applause-big', '🎉', 'Malakas na Palakpakan', 'Pagkatapos ng performance', 7.8, (o, t) => {
    applause(o, t, 7.8, 140, 0.7, 2.2);
  }, { st: true });
  add('applause', 'ovation', '🌟', 'Standing Ovation', 'Palakpakan na may sipol', 10.8, (o, t) => {
    applause(o, t, 10.8, 200, 1.2, 2.6);
    [1.5, 3.2, 4.0, 6.5, 7.8].forEach((x) => wooWhistle(o, t + x, rnd(-0.7, 0.7)));
    noise(o, t, 10.8, { type: 'bandpass', fq: 700, q: 0.7, v: 0.05, a: 1.5, shape: 'sus', rel: 2.5 });
  }, { st: true });

  /* ===== LARO / GAMES ===== */
  add('games', 'countdown', '⏱️', 'Countdown 3-2-1-Go!', 'Simula ng laro / karera', 3.8, (o, t) => {
    [0, 1, 2].forEach((i) => tone(o, t + i, 'A5', 0.22, { type: 'square', v: 0.12, lp: 3500, shape: 'sus', rel: 0.04 }));
    tone(o, t + 3, 'A6', 0.7, { type: 'square', v: 0.12, lp: 5000, shape: 'sus', rel: 0.2 });
  });
  add('games', 'buzz-in', '🙋', 'Buzz-In Beep', 'May unang sumagot', 0.5, (o, t) => {
    tone(o, t, 'A5', 0.35, { type: 'square', v: 0.08, lp: 4000, shape: 'sus', rel: 0.05 });
    tone(o, t, 'E6', 0.35, { type: 'square', v: 0.06, lp: 4000, shape: 'sus', rel: 0.05 });
  });
  add('games', 'correct', '✅', 'Tamang Sagot!', 'Correct answer ding', 1.4, (o, t) => {
    bell(o, t, 'E6', 0.6, 0.25); bell(o, t + 0.13, 'A6', 1.2, 0.28); mallet(o, t + 0.13, 'A5', 0.4, 0.15);
  });
  add('games', 'wrong', '❌', 'Uh-oh (Mali)', 'Wrong answer, malambing', 1.1, (o, t) => {
    tone(o, t, 'E3', 0.28, { type: 'square', v: 0.13, lp: 900, shape: 'sus', rel: 0.05 });
    tone(o, t + 0.3, 'C3', 0.65, { type: 'square', v: 0.13, lp: 800, shape: 'sus', rel: 0.2 });
  });
  add('games', 'buzzer', '🚨', 'Game Buzzer', 'Mali / tapos ang oras', 1.0, (o, t) => {
    [98, 103.5].forEach((f) => tone(o, t, f, 0.9, { type: 'sawtooth', v: 0.22, lp: 1800, shape: 'sus', rel: 0.05, a: 0.01 }));
    tone(o, t, 196, 0.9, { type: 'square', v: 0.08, lp: 1500, shape: 'sus', rel: 0.05 });
  });
  add('games', 'times-up', '⏰', "Time's Up! (Bell)", 'Ubos na ang oras', 2.8, (o, t) => ringer(o, t, 2.6));
  add('games', 'ticking', '🕰️', 'Ticking Clock (10s)', 'Habang nag-iisip; may ding sa dulo', 11.3, (o, t) => {
    for (let i = 0; i < 20; i++) {
      tone(o, t + i * 0.5, i % 2 ? 1250 : 1650, 0.06, { v: 0.3, a: 0.001 });
      noise(o, t + i * 0.5, 0.02, { type: 'highpass', fq: 3000, v: 0.1 });
    }
    bell(o, t + 10, 'C6', 1.2, 0.3);
  });
  add('games', 'thinking', '🤔', 'Thinking Music', 'Habang nag-iisip ang kalahok', 10.2, (o, t) => {
    const B = 0.3;
    melody(o, t, B, [['E5', 1], ['G5', 1], ['A5', 1], ['G5', 1], ['E5', 1], ['C5', 1], ['D5', 2], ['E5', 1], ['G5', 1], ['A5', 1], ['C6', 1],
      ['B5', 1], ['G5', 1], ['A5', 2], ['G5', 1], ['E5', 1], ['F5', 1], ['D5', 1], ['E5', 1], ['C5', 1], ['D5', 2],
      ['E5', 1], ['D5', 1], ['C5', 1], ['D5', 1], ['C5', 4]], pluck, 0.4, 0.2);
    [['C3', 'G2'], ['G2', 'D3'], ['F2', 'C3'], ['G2', 'D3'], ['G2', 'D3'], ['C3', 'G2'], ['G2', 'D3'], ['C3', 'G2']]
      .forEach((r, bar) => { pluck(o, t + bar * 4 * B, r[0], 0.5, 0.22); pluck(o, t + (bar * 4 + 2) * B, r[1], 0.5, 0.18); });
    for (let i = 0; i < 32; i++) hat(o, t + i * B, 0.035);
  });
  add('games', 'whistle', '📢', 'Referee Whistle', 'Tweet-tweet! Simula / hinto', 1.2, (o, t) => {
    refWhistle(o, t, 0.22); refWhistle(o, t + 0.35, 0.7);
  });
  add('games', 'whistle-long', '📯', 'Mahabang Pito', 'Tapos na ang laro', 1.8, (o, t) => refWhistle(o, t, 1.6));
  add('games', 'horn', '📣', 'Start / End Horn', 'Hudyat ng simula o tapos', 1.5, (o, t) => {
    [-10, 0, 12].forEach((dt) => tone(o, t, 420, 1.3, { to: 466, gt: 0.06, type: 'sawtooth', det: dt, v: 0.12, lp: 2600, q: 1.5, shape: 'sus', rel: 0.1, a: 0.02 }));
    tone(o, t, 233, 1.3, { type: 'sawtooth', v: 0.1, lp: 1200, shape: 'sus', rel: 0.1, a: 0.02 });
  });
  add('games', 'point', '🪙', 'Point / Coin', 'Nakakuha ng puntos', 0.7, (o, t) => {
    tone(o, t, 'B5', 0.08, { type: 'square', v: 0.1, lp: 6000, shape: 'sus', rel: 0.01 });
    tone(o, t + 0.08, 'E6', 0.5, { type: 'square', v: 0.1, lp: 6000 });
  });
  add('games', 'level-up', '⬆️', 'Level Up', 'Pasok sa susunod na round', 1.0, (o, t) => {
    ['C5', 'E5', 'G5', 'C6', 'E6', 'G6'].forEach((n, i) => tone(o, t + i * 0.065, n, i === 5 ? 0.5 : 0.12, { type: 'square', v: 0.09, lp: 5000 }));
  });
  add('games', 'power-up', '⚡', 'Power Up', 'Bonus / dagdag na lakas', 1.3, (o, t) => {
    tone(o, t, 180, 1.1, { to: 1500, type: 'triangle', v: 0.25, vib: 80, vr: 22, shape: 'sus', rel: 0.15 });
    tone(o, t, 180, 1.1, { to: 1500, type: 'square', v: 0.05, lp: 3000, shape: 'sus', rel: 0.15 });
  });
  add('games', 'next-round', '➡️', 'Next Round', 'Susunod na tanong / round', 1.4, (o, t) => {
    ['G5', 'C6', 'E6'].forEach((n, i) => mallet(o, t + i * 0.09, n, 0.3, 0.22));
    bell(o, t + 0.27, 'G6', 1, 0.2);
  });
  add('games', 'game-over', '🏁', 'Game Over (Soft)', 'Tapos na ang laro', 2.4, (o, t) => {
    ['G4', 'F#4', 'F4', 'E4'].forEach((n, i) => tone(o, t + i * 0.32, n, 0.3, { type: 'triangle', v: 0.25, shape: 'sus', rel: 0.05 }));
    tone(o, t + 1.3, 'C4', 1, { type: 'triangle', v: 0.25, vib: 20, vd: 0.2, shape: 'sus', rel: 0.3 });
  });

  /* ===== PANALO / WINNERS ===== */
  add('winners', 'drumroll', '🥁', 'Drumroll + Crash', '"And the winner is…"', 4.6, (o, t) => {
    roll(o, t, 3, 0.04, 0.3);
    snare(o, t + 3.05, 0.45); kick(o, t + 3.05); crash(o, t + 3.05, 0.3, 1.5);
  });
  add('winners', 'drumroll-long', '🥁', 'Mahabang Drumroll', '6 segundo + crash', 7.9, (o, t) => {
    roll(o, t, 6, 0.03, 0.3);
    snare(o, t + 6.05, 0.45); kick(o, t + 6.05); crash(o, t + 6.05, 0.3, 1.8);
  });
  add('winners', 'drumroll-open', '⏸️', 'Drumroll (Walang Dulo)', 'Ihinto mo + pindutin ang Crash', 10, (o, t) => {
    const g = C.createGain(); g.connect(o);
    g.gain.setValueAtTime(1, t); g.gain.setValueAtTime(1, t + 9.2); g.gain.linearRampToValueAtTime(0, t + 9.95);
    roll(g, t, 10, 0.1, 0.28);
  });
  add('winners', 'crash', '💥', 'Cymbal Crash', 'Ang malaking reveal!', 2.8, (o, t) => {
    crash(o, t, 0.32, 2.6); kick(o, t, 0.5);
  });
  add('winners', 'tada', '🎊', 'Ta-Da!', 'Pagpapakilala ng nanalo', 2.0, (o, t) => {
    ['G3', 'B3', 'D4', 'G4'].forEach((n) => brass(o, t, n, 0.14, 0.11));
    ['C4', 'E4', 'G4', 'C5', 'E5'].forEach((n) => brass(o, t + 0.2, n, 1.5, 0.1));
    crash(o, t + 0.2, 0.18, 1.6); kick(o, t + 0.2, 0.4);
  });
  add('winners', 'victory', '🏆', 'Victory Fanfare', 'Pag-akyat sa entablado', 3.4, (o, t) => {
    [['G4', 0, 0.18], ['C5', 0.2, 0.18], ['E5', 0.4, 0.18], ['G5', 0.6, 0.4], ['E5', 1.05, 0.18], ['G5', 1.25, 1.6]]
      .forEach(([n, x, d]) => brass(o, t + x, n, d, 0.2));
    ['C4', 'E4', 'G4'].forEach((n) => brass(o, t + 1.25, n, 1.6, 0.1));
    [0, 0.2, 0.4, 0.6].forEach((x) => snare(o, t + x, 0.15));
    kick(o, t + 1.25); crash(o, t + 1.25, 0.22, 2);
  });
  add('winners', 'winner-jingle', '🥇', 'Winner Jingle', 'Pagbibigay ng premyo', 2.9, (o, t) => {
    [['C6', 0], ['G5', 0.13], ['A5', 0.26], ['B5', 0.39], ['C6', 0.52], ['G5', 0.78], ['C6', 0.91]]
      .forEach(([n, x], i) => mallet(o, t + x, n, i === 6 ? 1.2 : 0.3, 0.25));
    ['C6', 'E6', 'G6'].forEach((n) => bell(o, t + 0.91, n, 1.6, 0.1));
    pluck(o, t, 'C3', 0.5, 0.2); pluck(o, t + 0.52, 'G2', 0.4, 0.2); pluck(o, t + 0.91, 'C3', 1, 0.2);
  });
  add('winners', 'sparkle-reveal', '🌟', 'Sparkle Reveal', 'Pagbubunyag ng sorpresa', 2.6, (o, t) => {
    whoosh(o, t, 0.8, 0.25);
    for (let i = 0; i < 16; i++) bell(o, t + 0.3 + i * 0.05, pick(PENT), 0.9, 0.09, rnd(-0.7, 0.7));
    ['C6', 'E6', 'G6'].forEach((n) => bell(o, t + 1.1, n, 1.4, 0.15));
  }, { st: true });
  add('winners', 'trophy', '🎖️', 'Trophy Moment', 'Pag-abot ng tropeo / medalya', 3.6, (o, t) => {
    scale(60, 15).forEach((f, i) => pluck(o, t + i * 0.05, f, 1, 0.14, -0.6 + i * 0.08));
    ['C6', 'E6', 'G6', 'C7'].forEach((n) => bell(o, t + 0.8, n, 2.5, 0.14));
    ['C4', 'E4', 'G4'].forEach((n) => brass(o, t + 0.8, n, 2.5, 0.07));
  }, { st: true });

  /* ===== NAKAKATAWA / FUNNY ===== */
  add('funny', 'boing', '🤸', 'Boing!', 'Talon / tumalbog', 1.1, (o, t) => {
    const os = C.createOscillator(); os.type = 'triangle';
    os.frequency.setValueAtTime(110, t); os.frequency.exponentialRampToValueAtTime(260, t + 0.06);
    const l = C.createOscillator(); l.frequency.value = 13;
    const lg = C.createGain(); lg.gain.setValueAtTime(700, t); lg.gain.exponentialRampToValueAtTime(10, t + 0.9);
    l.connect(lg); lg.connect(os.detune);
    const g = C.createGain(); env(g.gain, t, 1.0, 0.45, 0.005, 'perc');
    os.connect(g); g.connect(o); os.start(t); os.stop(t + 1.05); l.start(t); l.stop(t + 1.05);
  });
  add('funny', 'slide-up', '⤴️', 'Slide Whistle Pataas', 'Umakyat / tumalon', 1.1, (o, t) => {
    tone(o, t, 330, 1.0, { to: 1500, gt: 0.95, v: 0.25, shape: 'sus', rel: 0.12, vib: 25, vr: 6, a: 0.03 });
  });
  add('funny', 'slide-down', '⤵️', 'Slide Whistle Pababa', 'Nahulog / bumaba', 1.1, (o, t) => {
    tone(o, t, 1500, 1.0, { to: 300, gt: 0.95, v: 0.25, shape: 'sus', rel: 0.12, vib: 25, vr: 6, a: 0.03 });
  });
  add('funny', 'pop', '🎈', 'Pop!', 'Lobo / biglang lumabas', 0.3, (o, t) => pop(o, t));
  add('funny', 'squeak', '🦆', 'Rubber Duck Squeak', 'Nakakatuwang pisil', 0.8, (o, t) => { squeak(o, t); squeak(o, t + 0.3); });
  add('funny', 'clown-horn', '🤡', 'Honk Honk', 'Clown horn / biruan', 1.0, (o, t) => { honk(o, t); honk(o, t + 0.38); });
  add('funny', 'bonk', '🔨', 'Bonk!', 'Nauntog (cartoon)', 0.5, (o, t) => {
    tone(o, t, 600, 0.1, { to: 300, gt: 0.05, type: 'triangle', v: 0.4, a: 0.001 });
    tone(o, t, 200, 0.25, { to: 80, gt: 0.2, v: 0.45, a: 0.001 });
    noise(o, t, 0.02, { type: 'bandpass', fq: 2500, v: 0.2 });
  });
  add('funny', 'jump', '🦘', 'Cartoon Jump', 'Mabilis na talon', 0.45, (o, t) => {
    tone(o, t, 250, 0.32, { to: 950, gt: 0.25, glide: 'lin', type: 'square', v: 0.1, lp: 3000 });
  });
  add('funny', 'wobble', '🍮', 'Wobble Wobble', 'Nanginginig / nalilito', 1.7, (o, t) => {
    tone(o, t, 260, 1.6, { v: 0.3, vib: 250, vr: 7, shape: 'sus', rel: 0.3, a: 0.02, type: 'triangle' });
  });
  add('funny', 'oops', '😅', 'Wah-Wah (Oops!)', 'Muntik na! / sayang', 3.0, (o, t) => {
    [['F4', 0, 0.42], ['E4', 0.45, 0.42], ['Eb4', 0.9, 0.42]].forEach(([n, x, d]) => brass(o, t + x, n, d, 0.22, { bright: 3 }));
    brass(o, t + 1.35, 'D4', 1.4, 0.22, { bright: 3, vib: 45 });
  });
  add('funny', 'tiptoe', '🐾', 'Tiptoe / Sneaky', 'Dahan-dahang lakad', 3.0, (o, t) => {
    [['C3', 0], ['Eb3', 0.3], ['G3', 0.6], ['F#3', 0.9], ['F3', 1.35], ['Eb3', 1.65], ['C3', 1.95], ['G2', 2.4]]
      .forEach(([n, x]) => { pluck(o, t + x, n, 0.25, 0.32); hat(o, t + x + 0.15, 0.03); });
  });
  add('funny', 'zip', '💨', 'Zip! (Takbo)', 'Mabilis na umalis', 0.5, (o, t) => {
    tone(o, t, 300, 0.25, { to: 2800, gt: 0.2, v: 0.22 });
    noise(o, t, 0.25, { type: 'bandpass', fq: 800, to: 5000, gt: 0.2, v: 0.15, q: 2 });
  });
  add('funny', 'running', '🏃', 'Running Feet', 'Tumatakbo (cartoon)', 1.6, (o, t) => {
    for (let i = 0; i < 16; i++) tone(o, t + i * 0.07, i % 2 ? 560 : 720, 0.05, { type: 'triangle', v: 0.35, a: 0.001 });
    tone(o, t + 1.15, 300, 0.25, { to: 2800, gt: 0.2, v: 0.2 });
  });
  add('funny', 'bubbles', '🫧', 'Bubbles', 'Bula-bula', 2.2, (o, t) => {
    for (let i = 0; i < 14; i++) {
      const f = rnd(300, 800);
      tone(o, t + (i === 0 ? 0 : rnd(0, 1.8)), f, 0.09, { to: f * 2.6, gt: 0.07, v: 0.18, a: 0.004, pan: rnd(-0.6, 0.6) });
    }
  }, { st: true });
  add('funny', 'cuckoo', '🐦', 'Cuckoo!', 'Oras na! / nakakatawa', 2.0, (o, t) => {
    [0, 0.9].forEach((s) => { flute(o, t + s, 'E5', 0.3); flute(o, t + s + 0.32, 'C5', 0.45); });
  });
  add('funny', 'rimshot', '🥁', 'Ba-Dum-Tss', 'Pagkatapos ng joke', 1.6, (o, t) => {
    tom(o, t, 150, 0.4); tom(o, t + 0.17, 100, 0.45);
    snare(o, t + 0.36, 0.4); kick(o, t + 0.36, 0.4); crash(o, t + 0.36, 0.22, 1.1);
  });
  add('funny', 'snore', '😴', 'Snore (Zzz)', 'Antok / tulog', 3.3, (o, t) => {
    [0, 1.6].forEach((k) => {
      const s = t + k;
      tone(o, s, 62, 1.1, { type: 'sawtooth', v: 0.18, lp: 420, q: 3, a: 0.25, shape: 'sus', rel: 0.3, vib: 30, vr: 3 });
      noise(o, s, 1.1, { type: 'lowpass', fq: 700, v: 0.1, a: 0.25, shape: 'sus', rel: 0.3 });
      tone(o, s + 1.15, 900, 0.4, { to: 700, v: 0.04, a: 0.05, shape: 'sus', rel: 0.15 });
    });
  });

  /* ===== MAHIKA / MAGIC ===== */
  add('magic', 'wand', '🪄', 'Magic Wand', 'Bibbidi! Mahika', 2.0, (o, t) => {
    PENT.concat(['G7']).forEach((n, i) => bell(o, t + i * 0.045, n, 0.6, 0.12, -0.6 + i * 0.13));
    noise(o, t, 1.6, { type: 'highpass', fq: 7000, v: 0.05, a: 0.3, shape: 'sus', rel: 0.8 });
  }, { st: true });
  add('magic', 'fairy', '🧚', 'Fairy Twinkle', 'Kumikislap', 2.6, (o, t) => {
    for (let i = 0; i < 16; i++) bell(o, t + (i === 0 ? 0 : rnd(0, 1.8)), pick(PENT), 0.9, 0.1, rnd(-0.8, 0.8));
  }, { st: true });
  add('magic', 'surprise', '🎁', 'Surprise!', 'Pagbukas ng regalo', 2.2, (o, t) => {
    whoosh(o, t, 0.6, 0.3); pop(o, t + 0.6, 0.4);
    ['C6', 'E6', 'G6', 'C7'].forEach((n) => bell(o, t + 0.6, n, 1.5, 0.13));
  });
  add('magic', 'poof', '💨', 'Poof!', 'Nawala / lumitaw', 1.0, (o, t) => {
    noise(o, t, 0.7, { type: 'lowpass', fq: 4000, to: 300, gt: 0.6, v: 0.5, a: 0.005 });
    tone(o, t, 220, 0.4, { to: 60, v: 0.25 });
    bell(o, t + 0.2, 'E7', 0.5, 0.06);
  });
  add('magic', 'harp', '🎵', 'Harp Glissando', 'Pangarap / transition', 2.4, (o, t) => {
    scale(60, 22).forEach((f, i) => pluck(o, t + i * 0.045, f, 1.3, 0.14, -0.7 + i * 0.065));
  }, { st: true });
  add('magic', 'wind-chimes', '🎐', 'Wind Chimes', 'Kalmado / pahinga', 5.5, (o, t) => {
    for (let i = 0; i < 20; i++) bell(o, t + rnd(0, 4.5), pick(['C6', 'D6', 'E6', 'G6', 'A6', 'C7', 'D7']), 2, 0.09, rnd(-0.8, 0.8));
  }, { st: true, lvl: 0.7 });
  add('magic', 'mystery', '🔮', 'Mystery', 'Ano kaya ito?', 4.2, (o, t) => {
    ['E5', 'G#5', 'C6'].forEach((n, i) => tone(o, t, n, 4, { v: 0.07, a: 0.25, shape: 'sus', rel: 1.2, vib: 15, vr: 0.8 + i }));
    [0.6, 1.5, 2.3, 3.0].forEach((x) => bell(o, t + x, pick(['E6', 'G#6', 'C7', 'B6']), 1.2, 0.08));
  });

  /* ===== KALIKASAN / NATURE & ANIMALS ===== */
  add('nature', 'bird', '🐤', 'Birds Chirping', 'Umaga / masayang simula', 2.4, (o, t) => {
    [0, 0.12, 0.24, 0.8, 0.9, 1.0, 1.1, 1.7, 1.82].forEach((x) => {
      tone(o, t + x, rnd(2600, 3200), 0.08, { to: rnd(3800, 4600), gt: 0.05, v: 0.15, a: 0.005, pan: x < 0.5 ? -0.4 : x < 1.5 ? 0.4 : 0 });
    });
  }, { st: true });
  add('nature', 'crickets', '🦗', 'Crickets', 'Tahimik… walang sumagot', 4.5, (o, t) => {
    [{ f: 4400, p: -0.4, off: 0 }, { f: 4700, p: 0.4, off: 0.23 }].forEach((c) => {
      for (let g = 0; g < 3.9; g += 0.55) for (let k = 0; k < 4; k++) tone(o, t + c.off + g + k * 0.028, c.f, 0.022, { v: 0.07, a: 0.003, pan: c.p });
    });
  }, { st: true });
  add('nature', 'frog', '🐸', 'Ribbit (Palaka)', 'Talon ng palaka', 2.2, (o, t) => {
    [0, 0.28, 1.0, 1.28].forEach((x) => croak(o, t + x, 0.22));
  });
  add('nature', 'owl', '🦉', 'Owl Hoot', 'Gabi / tulugan', 2.6, (o, t) => {
    hoot(o, t, 0.45); hoot(o, t + 0.75, 0.2); hoot(o, t + 1.02, 0.2); hoot(o, t + 1.35, 0.7);
  });
  add('nature', 'meow', '🐱', 'Meow (Cartoon)', 'Pusa', 1.0, (o, t) => {
    const os = C.createOscillator(); os.type = 'sawtooth';
    os.frequency.setValueAtTime(480, t); os.frequency.linearRampToValueAtTime(720, t + 0.25); os.frequency.linearRampToValueAtTime(520, t + 0.75);
    const bp = C.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 3;
    bp.frequency.setValueAtTime(800, t); bp.frequency.linearRampToValueAtTime(2200, t + 0.25); bp.frequency.linearRampToValueAtTime(900, t + 0.75);
    const g = C.createGain(); env(g.gain, t, 0.85, 0.5, 0.06, 'sus', 0.25);
    os.connect(bp); bp.connect(g); g.connect(o); os.start(t); os.stop(t + 0.9);
  });
  add('nature', 'moo', '🐮', 'Moo (Cartoon)', 'Baka', 1.8, (o, t) => {
    const os = C.createOscillator(); os.type = 'sawtooth';
    os.frequency.setValueAtTime(160, t); os.frequency.linearRampToValueAtTime(150, t + 0.3); os.frequency.linearRampToValueAtTime(118, t + 1.5);
    const lp = C.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 4;
    lp.frequency.setValueAtTime(350, t); lp.frequency.linearRampToValueAtTime(1100, t + 0.5); lp.frequency.linearRampToValueAtTime(500, t + 1.2); lp.frequency.linearRampToValueAtTime(300, t + 1.6);
    const g = C.createGain(); env(g.gain, t, 1.6, 0.5, 0.15, 'sus', 0.4);
    os.connect(lp); lp.connect(g); g.connect(o); os.start(t); os.stop(t + 1.65);
  });
  add('nature', 'bee', '🐝', 'Bee Buzz', 'Bubuyog na lumilipad', 2.6, (o, t) => {
    const os = C.createOscillator(); os.type = 'sawtooth';
    os.frequency.setValueAtTime(200, t);
    [[240, 0.6], [205, 1.2], [250, 1.8], [215, 2.5]].forEach(([f, x]) => os.frequency.linearRampToValueAtTime(f, t + x));
    const l = C.createOscillator(); l.frequency.value = 9;
    const lg = C.createGain(); lg.gain.value = 50; l.connect(lg); lg.connect(os.detune);
    const lp = C.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1400;
    const p = C.createStereoPanner(); p.pan.setValueAtTime(-0.8, t); p.pan.linearRampToValueAtTime(0.8, t + 2.5);
    const g = C.createGain(); env(g.gain, t, 2.5, 0.25, 0.3, 'sus', 0.5);
    os.connect(lp); lp.connect(g); g.connect(p); p.connect(o);
    os.start(t); os.stop(t + 2.55); l.start(t); l.stop(t + 2.55);
  }, { st: true });
  add('nature', 'horse', '🐴', 'Galloping Horse', 'Karera / takbuhan', 2.7, (o, t) => {
    for (let r = 0; r < 6; r++) {
      const b = t + r * 0.42, v = 0.4 * (0.6 + 0.4 * Math.sin(Math.PI * r / 5));
      [0, 0.09, 0.18].forEach((x, k) => tone(o, b + x, [620, 520, 700][k], 0.06, { type: 'triangle', v, a: 0.001 }));
    }
  });
  add('nature', 'rain', '🌧️', 'Ulan (Rain)', 'Kalmadong background', 8, (o, t) => {
    [-0.3, 0.3].forEach((p) => noise(o, t, 8, { type: 'bandpass', fq: 2000, q: 0.3, v: 0.12, a: 0.25, shape: 'sus', rel: 1.5, pan: p }));
    for (let i = 0; i < 150; i++) {
      const f = rnd(1800, 4500);
      tone(o, t + rnd(0.05, 7.3), f, 0.025, { to: f * 0.55, v: rnd(0.02, 0.06), a: 0.001, pan: rnd(-0.9, 0.9) });
    }
  }, { st: true, lvl: 0.6 });
  add('nature', 'waves', '🌊', 'Alon (Ocean Waves)', 'Dagat / pagpapahinga', 10, (o, t) => {
    const s = C.createBufferSource(); s.buffer = NB; s.loop = true;
    const f = C.createBiquadFilter(); f.type = 'lowpass';
    const g = C.createGain();
    g.gain.setValueAtTime(0.0001, t); f.frequency.setValueAtTime(400, t);
    for (let w = 0; w < 3; w++) {
      const s0 = t + w * 3.3;
      g.gain.linearRampToValueAtTime(0.5, s0 + 1.5); f.frequency.linearRampToValueAtTime(1800, s0 + 1.5);
      g.gain.linearRampToValueAtTime(0.06, s0 + 3.3); f.frequency.linearRampToValueAtTime(450, s0 + 3.3);
    }
    g.gain.linearRampToValueAtTime(0, t + 10);
    s.connect(f); f.connect(g); g.connect(o); s.start(t); s.stop(t + 10);
  }, { lvl: 0.6 });

  /* ===== PAGLIPAT / TRANSITIONS & ANNOUNCEMENTS ===== */
  add('transitions', 'announce', '📢', 'Announcement Chime', 'Bago mag-anunsyo', 2.4, (o, t) => {
    ['C5', 'E5', 'G5'].forEach((n, i) => bell(o, t + i * 0.35, n, 1.6, 0.28));
  });
  add('transitions', 'announce-end', '🔕', 'Announcement End', 'Pagkatapos ng anunsyo', 2.4, (o, t) => {
    ['G5', 'E5', 'C5'].forEach((n, i) => bell(o, t + i * 0.35, n, 1.6, 0.28));
  });
  add('transitions', 'calm-bell', '🛎️', 'Calm Bell', 'Pakikinig / tahimik muna', 3.2, (o, t) => {
    bell(o, t, 'A5', 3, 0.25); bell(o, t + 0.9, 'E6', 2.2, 0.12);
  });
  add('transitions', 'school-bell', '🏫', 'School Bell', 'Break time / balik na', 3.2, (o, t) => ringer(o, t, 3));
  add('transitions', 'whoosh', '🌬️', 'Whoosh', 'Paglipat ng segment', 1.2, (o, t) => whoosh(o, t, 1.1));
  add('transitions', 'notify', '💬', 'Notification Ping', 'Paalala / reminder', 0.9, (o, t) => {
    tone(o, t, 'A5', 0.3, { v: 0.22 }); tone(o, t + 0.12, 'E6', 0.6, { v: 0.22 }); mallet(o, t + 0.12, 'E6', 0.3, 0.08);
  });
  add('transitions', 'heartbeat', '💓', 'Heartbeat', 'Kaba / suspense', 4.0, (o, t) => {
    for (let i = 0; i < 4; i++) {
      const x = t + i * 0.95;
      tone(o, x, 70, 0.18, { to: 40, v: 0.6, a: 0.004 }); tone(o, x + 0.22, 65, 0.16, { to: 38, v: 0.4, a: 0.004 });
    }
  });
  add('transitions', 'suspense', '😮', 'Suspense Build-Up', 'Bago ang malaking reveal', 6.5, (o, t) => {
    const d = 6.3;
    const m = C.createGain(); m.connect(o); env(m.gain, t, d, 0.5, 0.35, 'sus', 0.25);
    const trem = C.createGain(); trem.gain.value = 0.5;
    const l = C.createOscillator(); l.frequency.setValueAtTime(7, t); l.frequency.linearRampToValueAtTime(13, t + d);
    const lg = C.createGain(); lg.gain.value = 0.5; l.connect(lg); lg.connect(trem.gain); trem.connect(m);
    const fl = C.createBiquadFilter(); fl.type = 'lowpass';
    fl.frequency.setValueAtTime(500, t); fl.frequency.exponentialRampToValueAtTime(4000, t + d); fl.connect(trem);
    ['D3', 'A3', 'D4', 'F4'].forEach((n) => [-8, 8].forEach((dt) => {
      const os = C.createOscillator(); os.type = 'sawtooth'; os.frequency.value = hz(n);
      os.detune.setValueAtTime(dt, t); os.detune.linearRampToValueAtTime(dt + 500, t + d);
      const g = C.createGain(); g.gain.value = 0.06;
      os.connect(g); g.connect(fl); os.start(t); os.stop(t + d + 0.05);
    }));
    l.start(t); l.stop(t + d);
    roll(o, t + d - 2.5, 2.4, 0.02, 0.2);
  });
  add('transitions', 'break-jingle', '☕', 'Break Time Jingle', 'Intermission / pahinga', 6.4, (o, t) => {
    const B = 0.22;
    melody(o, t, B, [['C5', 1], ['E5', 1], ['G5', 1], ['E5', 1], ['F5', 1], ['A5', 1], ['G5', 2], ['E5', 1], ['G5', 1], ['C6', 1], ['G5', 1],
      ['A5', 1], ['G5', 1], ['E5', 2], ['D5', 1], ['F5', 1], ['E5', 1], ['C5', 1], ['D5', 2], ['C5', 4]], pluck, 0.35, 0.22);
    const Cc = ['C4', 'E4', 'G4'], F = ['A3', 'C4', 'F4'], G = ['B3', 'D4', 'G4'];
    [[0, Cc], [4, F], [6, Cc], [8, Cc], [12, F], [14, Cc], [16, G], [20, G], [22, Cc]].forEach(([b, ch]) => strum(o, t + b * B, ch, 0.8, 0.1));
  });

  /* ===== SELEBRASYON / PARTY ===== */
  add('party', 'party-horn', '🥳', 'Party Horn', 'Masayang selebrasyon', 1.4, (o, t) => partyHorn(o, t, 330, 1));
  add('party', 'cheer-horns', '🎺', 'Party Horns (Marami)', 'Sabay-sabay na hiyawan', 2.2, (o, t) => {
    partyHorn(o, t, 330, 1, -0.5); partyHorn(o, t + 0.25, 392, 1, 0.5); partyHorn(o, t + 0.5, 294, 1.2, 0);
  }, { st: true });
  add('party', 'confetti', '🎊', 'Confetti Pop', 'Pagsabog ng confetti', 1.8, (o, t) => {
    pop(o, t, 0.6);
    for (let i = 0; i < 25; i++) noise(o, t + rnd(0.05, 1), 0.02, { type: 'highpass', fq: rnd(3000, 7000), v: rnd(0.04, 0.12), a: 0.001, pan: rnd(-0.8, 0.8) });
    for (let i = 0; i < 8; i++) bell(o, t + rnd(0.05, 0.8), pick(PENT), 0.8, 0.07, rnd(-0.7, 0.7));
  }, { st: true });
  add('party', 'fireworks', '🎆', 'Fireworks', 'Grand finale', 4.5, (o, t) => {
    noise(o, t, 1.1, { type: 'bandpass', fq: 900, to: 3200, gt: 1, q: 6, v: 0.2, a: 0.05, shape: 'sus', rel: 0.05, pan: -0.3 });
    tone(o, t, 700, 1.1, { to: 2600, gt: 1, v: 0.06, shape: 'sus', rel: 0.05, pan: -0.3 });
    const b = t + 1.12;
    noise(o, b, 1.6, { type: 'lowpass', fq: 1200, to: 120, gt: 1.2, v: 0.7, a: 0.003 });
    tone(o, b, 90, 0.9, { to: 35, v: 0.6, a: 0.003 });
    for (let i = 0; i < 45; i++) {
      const x = 0.25 + Math.random() * 2.6;
      noise(o, b + x, 0.025, { type: 'highpass', fq: rnd(3000, 7000), v: rnd(0.05, 0.18) * (1 - x / 3.2), a: 0.001, pan: rnd(-0.8, 0.8) });
    }
  }, { st: true });
  add('party', 'celebration', '🎉', 'Celebration Beat', 'Masiglang selebrasyon', 4.4, (o, t) => {
    const B = 0.32;
    for (let i = 0; i < 8; i++) {
      if (i % 2 === 0) kick(o, t + i * B, 0.5); else snare(o, t + i * B, 0.3);
      hat(o, t + i * B, 0.06); hat(o, t + (i + 0.5) * B, 0.04);
    }
    melody(o, t, B, [['C6', 0.5], ['C6', 0.5], ['G5', 0.5], ['A5', 0.5], ['C6', 1], ['E6', 1], ['D6', 0.5], ['C6', 0.5], ['A5', 0.5], ['G5', 0.5], ['C6', 2]], mallet, 0.3, 0.25);
    const e = t + 8 * B;
    kick(o, e); crash(o, e, 0.25, 1.8);
    ['C6', 'E6', 'G6'].forEach((n) => bell(o, e, n, 1.6, 0.12));
  });
  add('party', 'birthday', '🎂', 'Happy Birthday (Music Box)', 'May nagdiriwang ng kaarawan', 11.4, (o, t) => {
    const mb = (oo, tt, n, d, v) => bell(oo, tt, hz(n) * 2, 1.2, v);
    melody(o, t, 0.4, [['G4', 0.75], ['G4', 0.25], ['A4', 1], ['G4', 1], ['C5', 1], ['B4', 2],
      ['G4', 0.75], ['G4', 0.25], ['A4', 1], ['G4', 1], ['D5', 1], ['C5', 2],
      ['G4', 0.75], ['G4', 0.25], ['G5', 1], ['E5', 1], ['C5', 1], ['B4', 1], ['A4', 2],
      ['F5', 0.75], ['F5', 0.25], ['E5', 1], ['C5', 1], ['D5', 1], ['C5', 3]], mb, 1, 0.2);
  });

  /* ===== PAGTATAPOS / CLOSING ===== */
  add('closing', 'thank-you', '🙏', 'Thank You Chime', 'Pasasalamat', 3.2, (o, t) => {
    ['C7', 'G6', 'E6', 'C6'].forEach((n, i) => bell(o, t + i * 0.18, n, 1.2, 0.17));
    ['C5', 'E5', 'G5'].forEach((n) => bell(o, t + 0.8, n, 2.2, 0.14));
  });
  add('closing', 'the-end', '🎭', 'The End', 'Pagtatapos ng programa', 2.9, (o, t) => {
    ['G3', 'B3', 'D4', 'G4'].forEach((n) => brass(o, t, n, 0.45, 0.11));
    ['C3', 'G3', 'C4', 'E4', 'G4', 'C5'].forEach((n) => brass(o, t + 0.5, n, 2, 0.09));
    tom(o, t, 98); tom(o, t + 0.5, 65); crash(o, t + 0.5, 0.15, 2);
  });
  add('closing', 'bye-bye', '👋', 'Bye-Bye Jingle', 'Paalam, mga bata!', 2.4, (o, t) => {
    [['G5', 0], ['E5', 0.25], ['G5', 0.6], ['E5', 0.85], ['C6', 1.2]].forEach(([n, x], i) => mallet(o, t + x, n, i === 4 ? 1.1 : 0.35, 0.25));
    strum(o, t + 1.2, ['C4', 'E4', 'G4', 'C5'], 1.1);
  });
  add('closing', 'twinkle', '⭐', 'Twinkle Twinkle (Music Box)', 'Background sa pag-uwi', 19.5, (o, t) => {
    const seq = 'C C G G A A G2 F F E E D D C2 G G F F E E D2 G G F F E E D2 C C G G A A G2 F F E E D D C2'.split(' ');
    const mb = (oo, tt, n, d, v) => bell(oo, tt, n, 1.1, v);
    melody(o, t, 0.38, seq.map((s) => [s[0] + '6', s[1] ? 2 : 1]), mb, 1, 0.18);
  });
  add('closing', 'wind-down', '🌙', 'Wind Down', 'Kalmadong pagtatapos', 6, (o, t) => {
    ['C4', 'E4', 'G4', 'B4'].forEach((n, i) => tone(o, t, n, 6, { type: 'triangle', v: 0.07, a: 0.4, shape: 'sus', rel: 2.5, vib: 6, vr: 0.5 + i * 0.3 }));
    [1, 2.4, 3.8].forEach((x) => bell(o, t + x, pick(['E6', 'G6', 'B6', 'C7']), 1.5, 0.06));
  }, { lvl: 0.7 });

  window.SYNTH = {
    sounds: S,
    bind(ctx, noiseBuf) { C = ctx; NB = noiseBuf; },
  };
})();
