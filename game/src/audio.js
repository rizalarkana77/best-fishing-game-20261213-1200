'use strict';
/* Dawnlight Angler — every sound is synthesized with WebAudio.
   No audio files, no network. Created lazily on first user gesture. */
window.AnglerAudio = (() => {
  let ctx = null, master = null, muted = false;
  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = 0.5;
    master.connect(ctx.destination);
    return true;
  }
  function tone(freq, dur, type = 'sine', vol = 0.25, slideTo = null, delay = 0) {
    if (muted || !ensure()) return;
    const t0 = ctx.currentTime + delay;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + dur + 0.05);
  }
  function noise(dur, vol = 0.2, freq = 900, delay = 0, q = 0.8) {
    if (muted || !ensure()) return;
    const t0 = ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource(); src.buffer = buf;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(master); src.start(t0);
  }
  return {
    unlock() { ensure(); },
    toggleMute() { muted = !muted; return muted; },
    isMuted() { return muted; },
    cast() { noise(0.35, 0.16, 1600, 0, 2); tone(520, 0.3, 'sine', 0.05, 980); },
    splash(big = false) { noise(big ? 0.5 : 0.28, big ? 0.34 : 0.2, 700); noise(0.2, 0.12, 1900, 0.03); },
    nibble() { tone(880, 0.09, 'sine', 0.1); },
    bite() { tone(1320, 0.16, 'triangle', 0.28); tone(1760, 0.22, 'triangle', 0.24, null, 0.09); },
    hook() { tone(300, 0.18, 'square', 0.12, 620); noise(0.15, 0.18, 1200); },
    reel() { tone(1900 + Math.random() * 500, 0.035, 'square', 0.045); },
    strain() { tone(140, 0.2, 'sawtooth', 0.06, 110); },
    snap() { noise(0.12, 0.35, 3200, 0, 4); tone(900, 0.25, 'sawtooth', 0.14, 160, 0.02); },
    escape() { tone(660, 0.3, 'sine', 0.14, 330); },
    caught(rarity = 0) {
      const base = [523, 659, 784, 1047];
      base.forEach((f, i) => tone(f, 0.32, 'triangle', 0.22, null, i * 0.1));
      if (rarity >= 2) [1319, 1568].forEach((f, i) => tone(f, 0.45, 'triangle', 0.2, null, 0.42 + i * 0.13));
      this.splash(true);
    },
    coin() { tone(1568, 0.1, 'square', 0.1); tone(2093, 0.22, 'square', 0.1, null, 0.07); },
    buy() { this.coin(); tone(1047, 0.3, 'triangle', 0.16, null, 0.14); },
    deny() { tone(196, 0.22, 'square', 0.12, 147); },
    quest() { [784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.35, 'triangle', 0.2, null, i * 0.11)); },
    click() { tone(740, 0.06, 'triangle', 0.12); },
    dayEnd() { [659, 523, 440, 523].forEach((f, i) => tone(f, 0.5, 'sine', 0.18, null, i * 0.22)); },
  };
})();
