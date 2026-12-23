// The one boost bar, for the player and for the rivals. A slide, the slipstream and a clean landing fill it, the key burns it.
// Radiation fills it all by itself, and what does not fit any more goes on into the red. USE IT OR FRY.
// Fields of a kart:
//   store   0..1   what is in it. cells is the same in fifths, for whoever still counts cells
//   lit     true while the key burns it
//   dose    0..1   radiation that reaches him now, after shelter
//   red     0..1   how far into the red. A boost burns it off and pushes harder for it, at 1 the kart shorts out
//   roof    0..1   how much rock, ice or steel there is over him. Under it the red runs back into the bar as fast as he makes room in it
//   lee     0..1   that flow right now, for the bar and the sound
//   fried   s left until the jets run again. He rolls and steers
// Events: 'bank' the bar has just become full, 'fry' and 'boot' (kart: whose, undefined the player)
//   race.wave    null, or {in: real seconds until the front is here, negative once it is, k: 0..1 how strong now}
import { clamp } from './mesh.js'
import { dose, front, shade, WARN } from './dose.js'
export const FIRE = {
  full: 2.2,
  least: 0.12, // s a full store burns, and what it takes to light it
  slide: [0.06, 0.17, 0.28],
  snap: 0.08, // what a slide puts in by colour, and more for a perfect release
  draft: 0.09,
  clean: 0.12, // per s in the slipstream, and a clean landing
  fill: 0.11, // of the store per s, at full dose
  red: [5, 3, 3, 3], // real s at full dose from the edge of the red to the short, by level
  slow: [0.55, 1, 1, 1], // and how fast the store fills
  calm: 0.12,
  shade: 0.9,
  worth: 3,
  waste: 0.3,
  burn: 0.62, // red lost per s: without a dose, in shelter (into the bar, worth so much of it, or into nothing while the bar is full), and with a boost burning
  out: 1.2,
  safe: 3, // real s without jets, and s after that in which nothing gets into the red
  push: [4, 6], // a boost at the very end of the red: m/s and m/s² on top
  tow: 0.45,
  took: 0.35, // of the dose that is left behind another kart, and what the one in front gets on top
}
export const LEE = true // under a roof the red is worth something: who comes in with a lot of it and burns at once gets it all
// Any kart can have a store. cells: the old name, in fifths
const FIFTHS = {
  configurable: true,
  enumerable: false,
  get() {
    return Math.floor(this.store * 5 + 1e-6)
  },
  set(v) {
    this.store = v / 5
  },
} // one for all, or every kart is a shape of its own
export function fit(k) {
  k.store = k.red = k.dose = k.fried = k.cool = k.roof = k.lee = 0
  k.lit = false
  Object.defineProperty(k, 'cells', FIFTHS)
}
export const fill = (k, x) => {
  if (!k.fried) k.store = clamp(k.store + x)
}
// One tick of radiation. d: the dose. real: s of the clock on the wall. Returns 1 when he shorts out now, 2 when he is back
export function heat(k, d, dt, real, level) {
  const F = FIRE
  k.dose = d
  k.cool = Math.max(0, k.cool - dt)
  k.lee = 0
  const roof = LEE ? k.roof : 0
  if (k.fried > 0) {
    k.fried = Math.max(0, k.fried - real)
    k.boost = 0
    k.lit = false
    if (!k.fried) {
      k.cool = F.safe
      return 2
    }
    return 0
  }
  if (d > 0 && k.store < 1) k.store = clamp(k.store + d * F.fill * F.slow[level] * dt)
  else if (d > 0 && !k.cool && !(k.boost > 0)) k.red = clamp(k.red + (d * real) / F.red[level])
  if (k.red > 0) {
    if (k.boost > 0) k.red = clamp(k.red - F.burn * (1 - roof) * dt)
    else if (d <= 0) k.red = clamp(k.red - F.calm * dt)
    if (roof > 0) {
      const x = Math.min(k.red, F.shade * roof * dt, (1 - k.store) / F.worth)
      if (x > 0) {
        k.store = clamp(k.store + x * F.worth)
        k.red -= x
        k.lee = x / (F.shade * dt)
      } else k.red = clamp(k.red - F.waste * roof * dt)
    } else if (k.shaded > 0) k.red = clamp(k.red - F.shade * k.shaded * dt)
    if (k.red >= 1) {
      k.red = k.store = k.boost = 0
      k.lit = false
      k.fried = F.out
      return 1
    }
  }
  return 0
}
export { dose, front, shade, WARN }
