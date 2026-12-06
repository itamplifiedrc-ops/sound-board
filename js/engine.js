/*
  ENGINE — zero-delay playback.
  - Every sound is decoded/rendered into memory (AudioBuffer) BEFORE the show starts.
  - Pressing a pad only does: createBufferSource() + start()  → plays immediately.
  - Leading silence is trimmed from every sound (incl. uploaded MP3s) so it starts on the first sample.
  - A "keep-alive" signal keeps the audio device awake so the first sound is never cut/delayed.
*/
const Engine = (() => {
  const SR = 44100;
  let ctx = null, master = null;
  const buffers = new Map(); // id -> AudioBuffer
  const gains = new Map();   // id -> per-sound volume (custom sounds)
  const voices = new Map();  // id -> Set of playing {src, g}
  let onEnd = () => {};
  let onChange = () => {};

  function create() {
    const AC = window.AudioContext || window.webkitAudioContext;
    try { ctx = new AC({ latencyHint: 'interactive' }); } catch (e) { ctx = new AC(); }
    const comp = ctx.createDynamicsCompressor(); // protects against clipping when sounds overlap
    comp.threshold.value = -6; comp.knee.value = 6; comp.ratio.value = 8;
    comp.attack.value = 0.002; comp.release.value = 0.2;
    master = ctx.createGain();
    master.connect(comp); comp.connect(ctx.destination);
    // keep-alive: an inaudible constant signal so the sound card / speaker never goes to sleep
    try {
      const k = ctx.createConstantSource(); k.offset.value = 0.00002;
      k.connect(ctx.destination); k.start();
    } catch (e) { /* older browsers: not needed */ }
    document.addEventListener('visibilitychange', () => { if (!document.hidden) resume(); });
  }

  function resume() {
    if (ctx && ctx.state !== 'running') ctx.resume().catch(() => {});
  }

  // Call from a user gesture (the "Simulan" button) to unlock audio on all browsers.
  function unlock() {
    resume();
    const b = ctx.createBuffer(1, 1, ctx.sampleRate);
    const s = ctx.createBufferSource(); s.buffer = b; s.connect(ctx.destination); s.start();
  }

  function makeNoise(c) {
    const b = c.createBuffer(1, SR * 2, SR), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }

  function copyBuffer(src, start, end) {
    const len = Math.max(1, end - start);
    const out = new AudioBuffer({ numberOfChannels: src.numberOfChannels, length: len, sampleRate: src.sampleRate });
    for (let ch = 0; ch < src.numberOfChannels; ch++) {
      out.copyToChannel(src.getChannelData(ch).subarray(start, start + len), ch);
    }
    return out;
  }

  // Remove silence at the start (and optionally the end) so playback is instant.
  function trim(buf, thr = 0.002, trimEnd = false) {
    const n = buf.length, chs = [];
    for (let c = 0; c < buf.numberOfChannels; c++) chs.push(buf.getChannelData(c));
    const loud = (i) => chs.some((d) => Math.abs(d[i]) > thr);
    let s = 0; while (s < n && !loud(s)) s++;
    if (s >= n) return buf;
    s = Math.max(0, s - Math.floor(buf.sampleRate * 0.002)); // keep 2 ms so the attack isn't clipped
    let e = n;
    if (trimEnd) {
      e = n - 1; while (e > s && !loud(e)) e--;
      e = Math.min(n, e + Math.floor(buf.sampleRate * 0.05));
    }
    if (s === 0 && e === n) return buf;
    return copyBuffer(buf, s, e);
  }

  function normalize(buf, target = 0.8) {
    let peak = 0;
    for (let c = 0; c < buf.numberOfChannels; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (a > peak) peak = a; }
    }
    if (peak < 1e-5) return;
    const k = target / peak;
    for (let c = 0; c < buf.numberOfChannels; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < d.length; i++) d[i] *= k;
    }
  }

  // Scheduling (bind + play) is synchronous, so several sounds can render in parallel safely.
  async function loadSynth(def) {
    const oc = new OfflineAudioContext(def.st ? 2 : 1, Math.ceil(def.dur * SR), SR);
    SYNTH.bind(oc, makeNoise(oc));
    const out = oc.createGain(); out.connect(oc.destination);
    def.play(out, 0.003);
    const rendering = oc.startRendering();
    let buf = await rendering;
    buf = trim(buf, 0.0008);
    normalize(buf, def.lvl || 0.8);
    buffers.set(def.id, buf);
    return buf;
  }

  // Decode an uploaded/recorded file into a trimmed AudioBuffer.
  function decode(arrayBuffer) {
    const copy = arrayBuffer.slice(0);
    return new Promise((res, rej) => {
      const p = ctx.decodeAudioData(copy, (b) => res(trim(b, 0.003, true)), (e) => rej(e || new Error('decode failed')));
      if (p && p.catch) p.catch(() => {});
    });
  }

  function setBuffer(id, buf, vol = 1) { buffers.set(id, buf); gains.set(id, vol); }
  function setGain(id, vol) {
    gains.set(id, vol);
    const set = voices.get(id);
    if (set) set.forEach(({ g }) => g.gain.setTargetAtTime(vol, ctx.currentTime, 0.01));
  }
  function remove(id) { stop(id); buffers.delete(id); gains.delete(id); }

  function play(id) {
    const buf = buffers.get(id);
    if (!buf) return 0;
    if (ctx.state !== 'running') ctx.resume();
    const src = ctx.createBufferSource(); src.buffer = buf;
    const g = ctx.createGain(); g.gain.value = gains.has(id) ? gains.get(id) : 1;
    src.connect(g); g.connect(master);
    src.start();
    const v = { src, g };
    let set = voices.get(id);
    if (!set) { set = new Set(); voices.set(id, set); }
    set.add(v);
    src.onended = () => {
      set.delete(v);
      g.disconnect();
      if (!set.size && voices.get(id) === set) { voices.delete(id); onEnd(id); onChange(); }
    };
    onChange();
    return buf.duration;
  }

  function stop(id) {
    const set = voices.get(id);
    if (!set) return;
    const now = ctx.currentTime;
    set.forEach(({ src, g }) => {
      g.gain.cancelScheduledValues(now);
      g.gain.setValueAtTime(g.gain.value, now);
      g.gain.linearRampToValueAtTime(0, now + 0.04);
      try { src.stop(now + 0.05); } catch (e) {}
    });
  }
  function stopAll() { [...voices.keys()].forEach(stop); }

  function setVolume(v) {
    if (master) master.gain.setTargetAtTime(v, ctx.currentTime, 0.01);
  }

  return {
    create, resume, unlock, loadSynth, decode, setBuffer, setGain, remove,
    play, stop, stopAll, setVolume,
    has: (id) => buffers.has(id),
    duration: (id) => (buffers.has(id) ? buffers.get(id).duration : 0),
    isPlaying: (id) => voices.has(id),
    anyPlaying: () => voices.size > 0,
    set onEnd(fn) { onEnd = fn; },
    set onChange(fn) { onChange = fn; },
    get state() { return ctx ? ctx.state : 'none'; },
  };
})();
