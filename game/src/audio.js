// Procedural WebAudio for Dusk Post — no audio files, everything synthesized.
// Sound palette: warm triangle plucks in D major pentatonic (the post horn),
// filtered noise for wind and sea air, a low sawtooth putter for the engine.
// The context is created lazily on the first user gesture; every call is a
// no-op until then, and a visible mute toggle lives on the first screen.

export class PostAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineNodes = null;
    this.musicTimer = 0;
    this.step = 0;
    this.intensity = 0; // 0 menu, 1 flying
  }

  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.8;
    const comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -18; comp.ratio.value = 6;
    this.master.connect(comp); comp.connect(this.ctx.destination);
    this.startEngine();
    this.startWind();
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.setTargetAtTime(muted ? 0 : 0.8, this.ctx.currentTime, 0.03);
  }

  noiseBuffer() {
    if (this._noise) return this._noise;
    const len = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { // pinkish noise: softer than white hiss
      const white = Math.random() * 2 - 1;
      last = last * 0.72 + white * 0.28;
      data[i] = last * 1.6;
    }
    this._noise = buf;
    return buf;
  }

  startEngine() {
    const ctx = this.ctx;
    const osc = ctx.createOscillator(); osc.type = 'sawtooth'; osc.frequency.value = 62;
    const sub = ctx.createOscillator(); sub.type = 'triangle'; sub.frequency.value = 31;
    const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 420; filter.Q.value = 2;
    const gain = ctx.createGain(); gain.gain.value = 0;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 11; // propeller putter
    const lfoGain = ctx.createGain(); lfoGain.gain.value = 0.012;
    lfo.connect(lfoGain); lfoGain.connect(gain.gain);
    osc.connect(filter); sub.connect(filter); filter.connect(gain); gain.connect(this.master);
    osc.start(); sub.start(); lfo.start();
    this.engineNodes = { osc, sub, filter, gain, lfo };
  }

  startWind() {
    const ctx = this.ctx;
    const src = ctx.createBufferSource(); src.buffer = this.noiseBuffer(); src.loop = true;
    const filter = ctx.createBiquadFilter(); filter.type = 'bandpass'; filter.frequency.value = 700; filter.Q.value = 0.6;
    const gain = ctx.createGain(); gain.gain.value = 0;
    src.connect(filter); filter.connect(gain); gain.connect(this.master);
    src.start();
    this.windNodes = { filter, gain };
  }

  // Called every frame with flight state; smooths engine and wind to match.
  update(dt, { throttle, speed, flying }) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const e = this.engineNodes;
    const target = flying ? 0.035 + throttle * 0.05 : 0.012;
    e.gain.gain.setTargetAtTime(target, t, 0.12);
    e.osc.frequency.setTargetAtTime(52 + throttle * 58, t, 0.1);
    e.sub.frequency.setTargetAtTime(26 + throttle * 29, t, 0.1);
    e.lfo.frequency.setTargetAtTime(8 + throttle * 9, t, 0.1);
    e.filter.frequency.setTargetAtTime(340 + throttle * 520, t, 0.1);
    this.windNodes.gain.gain.setTargetAtTime(flying ? 0.012 + speed / 9000 : 0.004, t, 0.2);
    this.windNodes.filter.frequency.setTargetAtTime(520 + speed * 5, t, 0.2);
    this.updateMusic(dt);
  }

  // Sparse pentatonic plucks, scheduled on the audio clock. Bass on the beat,
  // melody only while flying; quiet under the effects.
  updateMusic(dt) {
    if (!this.ctx || this.muted) return;
    this.musicTimer -= dt;
    if (this.musicTimer > 0) return;
    this.musicTimer = 0.42;
    const scale = [293.66, 329.63, 369.99, 440, 493.88, 587.33]; // D E F# A B D
    const bassLine = [146.83, 146.83, 196, 220];
    const step = this.step++;
    if (step % 4 === 0) this.pluck(bassLine[(step / 4) % 4 | 0], 0.05, 1.4);
    if (this.intensity > 0) {
      const pattern = [0, -1, 2, -1, 4, 3, -1, 2, 0, -1, 5, 4, 3, -1, 2, 1];
      const note = pattern[step % pattern.length];
      if (note >= 0) this.pluck(scale[note], 0.035, 0.9);
    }
  }

  pluck(freq, volume, decay) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const osc = ctx.createOscillator(); osc.type = 'triangle'; osc.frequency.value = freq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(volume, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    osc.connect(gain); gain.connect(this.master);
    osc.start(t); osc.stop(t + decay + 0.05);
  }

  tone(freqFrom, freqTo, duration, type, volume) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const osc = ctx.createOscillator(); osc.type = type;
    osc.frequency.setValueAtTime(freqFrom, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqTo), t + duration);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(volume, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(gain); gain.connect(this.master);
    osc.start(t); osc.stop(t + duration + 0.05);
  }

  noiseBurst(duration, filterFreq, volume, type = 'lowpass') {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const src = ctx.createBufferSource(); src.buffer = this.noiseBuffer();
    src.playbackRate.value = 0.7 + Math.random() * 0.3;
    const filter = ctx.createBiquadFilter(); filter.type = type; filter.frequency.value = filterFreq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(volume, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    src.connect(filter); filter.connect(gain); gain.connect(this.master);
    src.start(t); src.stop(t + duration + 0.05);
  }

  // Named effects; rising pitch = good, falling = bad, consistently.
  click() { this.pluck(660, 0.06, 0.25); }
  ring(centre) { this.pluck(centre ? 880 : 659.25, 0.09, 0.8); setTimeout(() => this.pluck(centre ? 1318.5 : 987.77, 0.07, 0.9), 70); }
  drop() { this.tone(520, 180, 0.45, 'sine', 0.06); }
  delivered() { this.noiseBurst(0.16, 500, 0.16); this.pluck(587.33, 0.09, 1); setTimeout(() => this.pluck(880, 0.08, 1.1), 110); }
  missed() { this.tone(330, 196, 0.4, 'triangle', 0.07); }
  stormHit() { this.noiseBurst(0.7, 300, 0.22); this.tone(90, 45, 0.6, 'sine', 0.16); }
  birdHit() { this.noiseBurst(0.25, 1800, 0.1, 'bandpass'); this.tone(1200, 700, 0.2, 'square', 0.03); }
  windShift() { this.noiseBurst(1.1, 900, 0.08, 'bandpass'); }
  touchdown(grade) {
    this.noiseBurst(0.22, 700, 0.14);
    if (grade >= 2) { this.pluck(587.33, 0.09, 1); setTimeout(() => this.pluck(880, 0.09, 1.2), 130); setTimeout(() => this.pluck(1174.66, 0.08, 1.4), 260); }
    else this.tone(392, 262, 0.5, 'triangle', 0.07);
  }
  routeDone() { [587.33, 739.99, 880, 1174.66].forEach((f, i) => setTimeout(() => this.pluck(f, 0.08, 1.2), i * 140)); }
}
