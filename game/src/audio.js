// Synthesised sound: every effect is a few WebAudio oscillators, so the game ships no
// audio files and makes no network request. The context is created lazily on the first
// user gesture; until then every call is a silent no-op.

let context = null;
let muted = false;

function ensure() {
  if (context !== null) return context;
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return null;
    context = new AudioContext();
  } catch {
    return null;
  }
  return context;
}

export function unlockAudio() {
  const ctx = ensure();
  if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
}

export function setMuted(value) {
  muted = value;
}

export function isMuted() {
  return muted;
}

function tone(freq, start, duration, type, volume) {
  if (muted) return;
  const ctx = ensure();
  if (ctx === null) return;
  const now = ctx.currentTime + start;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(volume, now + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.05);
}

function sweep(from, to, start, duration, type, volume) {
  if (muted) return;
  const ctx = ensure();
  if (ctx === null) return;
  const now = ctx.currentTime + start;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, now);
  osc.frequency.exponentialRampToValueAtTime(to, now + duration);
  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(volume, now + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.05);
}

export const sfx = {
  step() {
    tone(190, 0, 0.05, 'sine', 0.04);
  },
  gem() {
    tone(880, 0, 0.12, 'sine', 0.12);
    tone(1318, 0.07, 0.16, 'sine', 0.1);
  },
  key() {
    tone(659, 0, 0.1, 'triangle', 0.12);
    tone(988, 0.08, 0.14, 'triangle', 0.1);
  },
  door() {
    sweep(160, 420, 0, 0.25, 'triangle', 0.12);
    tone(523, 0.18, 0.2, 'sine', 0.08);
  },
  bump() {
    tone(120, 0, 0.09, 'square', 0.06);
  },
  thorn() {
    sweep(320, 90, 0, 0.3, 'sawtooth', 0.1);
  },
  compass() {
    tone(1046, 0, 0.1, 'sine', 0.1);
    tone(1568, 0.09, 0.18, 'sine', 0.08);
  },
  level() {
    [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.09, 0.22, 'triangle', 0.12));
  },
  win() {
    [523, 659, 784, 1046, 1318, 1568].forEach((f, i) => tone(f, i * 0.11, 0.3, 'triangle', 0.12));
  },
  over() {
    [392, 330, 262, 196].forEach((f, i) => tone(f, i * 0.16, 0.3, 'triangle', 0.1));
  },
  click() {
    tone(660, 0, 0.06, 'sine', 0.07);
  },
};
