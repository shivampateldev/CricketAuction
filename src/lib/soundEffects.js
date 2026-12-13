// All sounds synthesized with Web Audio API — no audio files, no dependencies.
// AudioContext is created lazily: browsers allow audio only after a user gesture,
// which is always satisfied before the live auction page is reachable.

let ctx = null;

const ac = () => {
  if (!ctx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    ctx = new Ctx();
  }
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
};

// Single oscillator with optional pitch-bend
const tone = (c, freq, duration, opts = {}) => {
  const { type = "sine", volume = 0.5, start = c.currentTime, freqEnd = null } = opts;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.connect(gain);
  gain.connect(c.destination);
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (freqEnd) osc.frequency.exponentialRampToValueAtTime(freqEnd, start + duration);
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(volume, start + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
  osc.start(start);
  osc.stop(start + duration + 0.05);
};

// Shaped white-noise burst (crowd cheer simulation, wood-block clicks)
const burst = (c, duration, opts = {}) => {
  const { volume = 0.15, start = c.currentTime, bandFreq = 2000, q = 0.5 } = opts;
  const samples = Math.ceil(c.sampleRate * duration);
  const buf = c.createBuffer(1, samples, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < samples; i++) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / samples);
  }
  const src = c.createBufferSource();
  const gainNode = c.createGain();
  const filter = c.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = bandFreq;
  filter.Q.value = q;
  gainNode.gain.setValueAtTime(volume, start);
  src.buffer = buf;
  src.connect(gainNode);
  gainNode.connect(filter);
  filter.connect(c.destination);
  src.start(start);
};

export const sounds = {
  // Rich bell "ching" — primary + octave harmonic + grace note
  bid() {
    const c = ac();
    if (!c) return;
    const now = c.currentTime;
    tone(c, 880,    0.07, { volume: 0.30, start: now });           // grace note
    tone(c, 1046.5, 0.38, { volume: 0.52, start: now });           // C6 bell
    tone(c, 2093,   0.22, { volume: 0.18, start: now });           // C7 shimmer
  },

  // Deep kick + chorus sweep — "player walks onto the pitch"
  onBlock() {
    const c = ac();
    if (!c) return;
    const now = c.currentTime;
    tone(c,  80, 0.55, { freqEnd: 28,   volume: 0.90, start: now });           // sub kick
    tone(c, 160, 0.30, { freqEnd: 55,   volume: 0.45, start: now });           // body thud
    tone(c, 380, 0.72, { freqEnd: 1100, volume: 0.22, start: now + 0.12 });    // sweep A
    tone(c, 386, 0.72, { freqEnd: 1115, volume: 0.14, start: now + 0.12 });    // sweep B (chorus detune)
  },

  // Wood-block click — tense metronome at seconds 4–5
  tick() {
    const c = ac();
    if (!c) return;
    const now = c.currentTime;
    burst(c, 0.05, { volume: 0.50, start: now, bandFreq: 1400, q: 1.2 });
    tone(c, 1200, 0.04, { volume: 0.22, start: now });
  },

  // Double-beep "heartbeat" — urgent last 3 seconds
  urgentTick() {
    const c = ac();
    if (!c) return;
    const now = c.currentTime;
    tone(c, 1320, 0.065, { volume: 0.58, type: "square", start: now });
    tone(c, 1320, 0.055, { volume: 0.42, type: "square", start: now + 0.11 });
  },

  // IPL-grade celebration — bass + full C-major spread + crowd
  sold() {
    const c = ac();
    if (!c) return;
    const now = c.currentTime;
    tone(c, 130.81, 0.95, { volume: 0.58, start: now });           // C3 bass
    [261.63, 329.63, 392, 523.25, 659.25, 783.99, 1046.5].forEach((f, i) =>
      tone(c, f, 0.7, { volume: 0.44, start: now + i * 0.075 }),
    );
    burst(c, 2.0, { start: now + 0.28, volume: 0.34, bandFreq: 2000 });
    burst(c, 1.4, { start: now + 0.60, volume: 0.24, bandFreq: 4500 });
  },

  // Classic game-show wah-wah — four descending trombone notes
  unsold() {
    const c = ac();
    if (!c) return;
    const now = c.currentTime;
    [466.16, 415.3, 369.99, 311.13].forEach((f, i) =>
      tone(c, f, 0.30, { volume: 0.40 - i * 0.02, start: now + i * 0.22 }),
    );
  },

  // Grand finale — sub bass + full 8-note spread + double crowd burst
  ended() {
    const c = ac();
    if (!c) return;
    const now = c.currentTime;
    [65.41, 130.81].forEach((f) => tone(c, f, 2.0, { volume: 0.50, start: now }));
    [261.63, 329.63, 392, 523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((f, i) =>
      tone(c, f, 1.5 - i * 0.04, { volume: 0.42, start: now + i * 0.088 }),
    );
    burst(c, 2.8, { start: now + 0.55, volume: 0.40, bandFreq: 2200 });
    burst(c, 2.2, { start: now + 1.0,  volume: 0.30, bandFreq: 5200 });
  },
};
