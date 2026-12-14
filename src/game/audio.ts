/** Tiny Web Audio synth: no audio files needed. */

let ctx: AudioContext | null = null;
let muted = false;

function ac(): AudioContext | null {
  if (muted) return null;
  if (!ctx) {
    try {
      ctx = new AudioContext();
    } catch {
      return null;
    }
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

export function tone(freq: number, dur = 0.12, type: OscillatorType = 'triangle', vol = 0.12, delay = 0) {
  const a = ac();
  if (!a) return;
  const t = a.currentTime + delay;
  const osc = a.createOscillator();
  const gain = a.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain).connect(a.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

export function noise(dur = 0.08, vol = 0.15, delay = 0) {
  const a = ac();
  if (!a) return;
  const t = a.currentTime + delay;
  const buf = a.createBuffer(1, Math.floor(a.sampleRate * dur), a.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 2;
  const src = a.createBufferSource();
  const gain = a.createGain();
  const filter = a.createBiquadFilter();
  filter.type = 'highpass';
  filter.frequency.value = 1800;
  gain.gain.value = vol;
  src.buffer = buf;
  src.connect(filter).connect(gain).connect(a.destination);
  src.start(t);
}

/** A tone that glides from one pitch to another (sirens, groans). */
export function sweep(from: number, to: number, dur = 0.3, type: OscillatorType = 'sawtooth', vol = 0.08, delay = 0) {
  const a = ac();
  if (!a) return;
  const t = a.currentTime + delay;
  const osc = a.createOscillator();
  const gain = a.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, t);
  osc.frequency.exponentialRampToValueAtTime(to, t + dur);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(vol, t + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain).connect(a.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

const PENTATONIC = [0, 2, 4, 7, 9];

/** Map a price (1..99) to a pentatonic note, so a sorted row plays a rising tune. */
export function priceToFreq(value: number): number {
  const step = Math.max(0, Math.min(14, Math.floor((value / 100) * 15)));
  const semis = 12 * Math.floor(step / 5) + PENTATONIC[step % 5];
  return 261.63 * 2 ** (semis / 12);
}

export const sfx = {
  get muted() {
    return muted;
  },
  toggleMute() {
    muted = !muted;
    return muted;
  },
  click: () => tone(660, 0.06, 'square', 0.05),
  pick: (value: number) => tone(priceToFreq(value), 0.18, 'triangle', 0.16),
  slide: (value: number) => tone(priceToFreq(value), 0.1, 'sine', 0.1),
  wrong: () => {
    tone(150, 0.25, 'sawtooth', 0.08);
    tone(110, 0.3, 'sawtooth', 0.08, 0.05);
  },
  chop: () => {
    noise(0.07, 0.25);
    tone(900, 0.05, 'square', 0.03);
  },
  tick: () => tone(1200, 0.03, 'square', 0.03),
  /** Play a list of prices as a quick arpeggio: a sorted list sounds like a rising run. */
  melody(values: number[], gap = 0.09) {
    values.forEach((v, i) => tone(priceToFreq(v), 0.2, 'triangle', 0.12, i * gap));
  },
  win() {
    [0, 4, 7, 12, 16].forEach((s, i) => tone(523.25 * 2 ** (s / 12), 0.25, 'triangle', 0.13, i * 0.08));
  },
  lose() {
    [7, 4, 0, -5].forEach((s, i) => tone(261.63 * 2 ** (s / 12), 0.3, 'triangle', 0.12, i * 0.14));
  },
};
