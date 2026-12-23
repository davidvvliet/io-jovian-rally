// HOW ONE GOES INTO THE WATER. Pure rules, no rendering.
//   who comes down in the current, with the nose along it, keeps his speed and more; who comes down crooked loses some
import { clamp } from './mesh.js'
import { angle } from './course.js'
const ease = (x) => {
  x = clamp(x)
  return x * x * (3 - 2 * x)
}
export const ENTRY = { good: 0.6, bad: 0.22, keep: 0.85, lose: 0.6, agile: 1.05 } // quality from which it sounds clean, and below which it is heavy; share of the speed that the cleanest and the most crooked entry leave: water always brakes; how hard one steers in the fall
export class Ride {
  constructor(shelf) {
    this.o = shelf
  }
  // The speed after the entry: no flash and no word, one simply keeps it or not
  dip(v, q) {
    return v * (ENTRY.lose + (ENTRY.keep - ENTRY.lose) * q)
  }
  // How somebody goes into the water. 1: in the current and along it; 0: crooked, or far beside it. a: where the nose points
  entry(k, a) {
    const f = this.o.flow(k)
    return ease((0.4 - Math.abs(angle(a - f.way))) / 0.32) * ease((9.5 - Math.abs(f.x - f.m)) / 6)
  }
}
