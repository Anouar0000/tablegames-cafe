// Cozy Tabletop Web Audio Sound Engine (Zero external audio files)
// All sounds use gentle envelopes & warm frequencies suited to a café tabletop hub.

const MUTE_KEY = 'tablegames_muted';

let audioCtx = null;
// Start muted by default; user can tap 🔇 -> 🔊 in the top bar anytime
let mutedState = (() => {
  try {
    return localStorage.getItem(MUTE_KEY) !== '0';
  } catch {
    return true;
  }
})();

const listeners = new Set();

export function isSoundMuted() {
  return mutedState;
}

export function setSoundMuted(next) {
  mutedState = Boolean(next);
  try {
    localStorage.setItem(MUTE_KEY, mutedState ? '1' : '0');
  } catch {
    // ignore storage limits
  }
  listeners.forEach((cb) => cb(mutedState));
}

export function toggleSoundMuted() {
  setSoundMuted(!mutedState);
  if (!mutedState) {
    // Play a tiny friendly tap so the user knows sound is ON
    playClick();
  }
  return mutedState;
}

export function subscribeSoundMute(cb) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

function getCtx() {
  if (mutedState || typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function tone(ctx, { freq = 440, endFreq = null, type = 'sine', start = 0, dur = 0.12, gain = 0.1 }) {
  const now = ctx.currentTime + start;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq !== null) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + dur);
  }
  amp.gain.setValueAtTime(0.0001, now);
  amp.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), now + Math.min(0.014, dur * 0.25));
  amp.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  osc.connect(amp);
  amp.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + dur + 0.02);
}

function noiseBurst(ctx, { start = 0, dur = 0.07, gain = 0.07, filterFreq = 1200, q = 1.2 }) {
  const sampleRate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(sampleRate * dur));
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) {
    data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (length * 0.45));
  }
  const src = ctx.createBufferSource();
  src.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = filterFreq;
  filter.Q.value = q;

  const amp = ctx.createGain();
  const now = ctx.currentTime + start;
  amp.gain.setValueAtTime(gain, now);
  amp.gain.exponentialRampToValueAtTime(0.0001, now + dur);

  src.connect(filter);
  filter.connect(amp);
  amp.connect(ctx.destination);
  src.start(now);
}

// Soft wooden tap
export function playClick() {
  const ctx = getCtx();
  if (!ctx) return;
  tone(ctx, { freq: 520, endFreq: 260, type: 'triangle', dur: 0.055, gain: 0.08 });
}

// Crisp card flick / deal
export function playCardFlip() {
  const ctx = getCtx();
  if (!ctx) return;
  noiseBurst(ctx, { dur: 0.065, gain: 0.09, filterFreq: 1850, q: 0.9 });
  tone(ctx, { freq: 340, endFreq: 520, type: 'triangle', dur: 0.05, gain: 0.05 });
}

// Mechanical brass toggle switch
export function playSwitch(isOn = true) {
  const ctx = getCtx();
  if (!ctx) return;
  noiseBurst(ctx, { dur: 0.04, gain: 0.08, filterFreq: isOn ? 1600 : 900, q: 1.5 });
  tone(ctx, {
    freq: isOn ? 280 : 380,
    endFreq: isOn ? 520 : 210,
    type: 'triangle',
    dur: 0.075,
    gain: 0.09,
  });
}

// Brass combination lock wheel tick
export function playTumbler() {
  const ctx = getCtx();
  if (!ctx) return;
  noiseBurst(ctx, { dur: 0.032, gain: 0.08, filterFreq: 2400, q: 2.2 });
  tone(ctx, { freq: 680, endFreq: 420, type: 'sine', dur: 0.045, gain: 0.07 });
}

// Iron safe keypad button tone
export function playKeyBeep(digit = 5) {
  const ctx = getCtx();
  if (!ctx) return;
  const num = Number(digit);
  const base = Number.isFinite(num) ? 460 + num * 38 : 600;
  tone(ctx, { freq: base, type: 'sine', dur: 0.07, gain: 0.075 });
}

// Warm bolt unlock chord
export function playUnlock() {
  const ctx = getCtx();
  if (!ctx) return;
  noiseBurst(ctx, { dur: 0.06, gain: 0.09, filterFreq: 1100, q: 1.4 });
  tone(ctx, { freq: 440, type: 'triangle', start: 0.03, dur: 0.16, gain: 0.09 });
  tone(ctx, { freq: 554.37, type: 'triangle', start: 0.11, dur: 0.18, gain: 0.09 });
  tone(ctx, { freq: 659.25, type: 'sine', start: 0.19, dur: 0.28, gain: 0.1 });
}

// Power relay restored hum + bright chime
export function playPowerOn() {
  const ctx = getCtx();
  if (!ctx) return;
  tone(ctx, { freq: 110, endFreq: 220, type: 'triangle', start: 0, dur: 0.28, gain: 0.08 });
  tone(ctx, { freq: 392, type: 'sine', start: 0.14, dur: 0.2, gain: 0.08 });
  tone(ctx, { freq: 587.33, type: 'sine', start: 0.24, dur: 0.34, gain: 0.09 });
}

// Brass service hatch bell ding!
export function playHatchBell() {
  const ctx = getCtx();
  if (!ctx) return;
  tone(ctx, { freq: 1046.5, type: 'sine', start: 0, dur: 0.42, gain: 0.09 });
  tone(ctx, { freq: 2093, type: 'sine', start: 0, dur: 0.26, gain: 0.04 });
  tone(ctx, { freq: 1567.98, type: 'sine', start: 0.09, dur: 0.36, gain: 0.06 });
}

// Grandfather clock harmonic chime
export function playClockChime() {
  const ctx = getCtx();
  if (!ctx) return;
  const notes = [659.25, 523.25, 587.33, 392.0];
  notes.forEach((f, i) => {
    tone(ctx, { freq: f, type: 'sine', start: i * 0.16, dur: 0.48, gain: 0.09 });
    tone(ctx, { freq: f * 2, type: 'sine', start: i * 0.16, dur: 0.25, gain: 0.03 });
  });
}

// Subtle low wood thud for wrong code / locked
export function playError() {
  const ctx = getCtx();
  if (!ctx) return;
  tone(ctx, { freq: 210, endFreq: 145, type: 'triangle', start: 0, dur: 0.14, gain: 0.1 });
  tone(ctx, { freq: 170, endFreq: 120, type: 'triangle', start: 0.11, dur: 0.14, gain: 0.09 });
}

// Playful punchy NOPE! stamp
export function playNope() {
  const ctx = getCtx();
  if (!ctx) return;
  tone(ctx, { freq: 420, endFreq: 240, type: 'sawtooth', start: 0, dur: 0.12, gain: 0.06 });
  tone(ctx, { freq: 290, endFreq: 170, type: 'triangle', start: 0.09, dur: 0.16, gain: 0.09 });
}

// Bomb / Cursed Espresso comedic boom
export function playBomb() {
  const ctx = getCtx();
  if (!ctx) return;
  noiseBurst(ctx, { start: 0, dur: 0.36, gain: 0.16, filterFreq: 320, q: 0.7 });
  tone(ctx, { freq: 150, endFreq: 42, type: 'sawtooth', start: 0, dur: 0.38, gain: 0.12 });
}

// Defuse / Safe Honey Tea sparkling relief
export function playDefuse() {
  const ctx = getCtx();
  if (!ctx) return;
  [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
    tone(ctx, { freq: f, type: 'sine', start: i * 0.065, dur: 0.22, gain: 0.08 });
  });
}

// Victory / Escaped warm café fanfare
export function playVictory() {
  const ctx = getCtx();
  if (!ctx) return;
  [392.0, 493.88, 587.33, 783.99, 987.77].forEach((f, i) => {
    tone(ctx, { freq: f, type: 'triangle', start: i * 0.09, dur: 0.38, gain: 0.09 });
  });
}

// Gentle wooden knock for incoming chat message
export function playChatPing() {
  const ctx = getCtx();
  if (!ctx) return;
  tone(ctx, { freq: 720, endFreq: 880, type: 'sine', start: 0, dur: 0.075, gain: 0.05 });
}
