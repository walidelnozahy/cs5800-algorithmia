/** Zombie Outbreak Lab sounds, built on the shared Web Audio synth. */
import { noise, priceToFreq, sweep, tone } from './audio';

export const zsfx = {
  /** A cartoon groan when a building turns. Higher pitch for later infections, so a spread sounds like a tune. */
  infect(order: number) {
    sweep(240, 110, 0.32, 'sawtooth', 0.05);
    tone(priceToFreq(10 + ((order * 9) % 90)), 0.2, 'triangle', 0.13, 0.05);
  },
  /** A building is spotted and joins the queue or stack. */
  sight: () => tone(880, 0.06, 'triangle', 0.06),
  skip: () => {
    tone(300, 0.05, 'square', 0.04);
    tone(240, 0.06, 'square', 0.04, 0.06);
  },
  backtrack: () => sweep(520, 300, 0.14, 'triangle', 0.08),
  siren() {
    for (let i = 0; i < 2; i++) {
      sweep(620, 900, 0.3, 'square', 0.035, i * 0.6);
      sweep(900, 620, 0.3, 'square', 0.035, i * 0.6 + 0.3);
    }
  },
  barricade: () => {
    noise(0.08, 0.2);
    tone(130, 0.12, 'square', 0.06);
  },
  trace: (step: number) => tone(523.25 * 2 ** ((step * 2) / 12), 0.16, 'sine', 0.12),
  cure() {
    [0, 7, 12, 19].forEach((s, i) => tone(392 * 2 ** (s / 12), 0.3, 'sine', 0.1, i * 0.1));
  },
};
