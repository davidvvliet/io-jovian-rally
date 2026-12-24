// Callisto: the rail of the old launch base, the flight over the rings, and the strike of the last lap, all without air
//   motor(tools)               the sound, for the bank
//   const m=new Moon(rush); m.update(t,p,c,w,go)      m.fx(name)
// Nothing here is heard through the picture. The rail holds a kart where the book says so (haul). In the sky (p.thrown) only his own side jets are there.
// The strike comes twice: first through the ice, 3.8 km/s, and only to who has his wheels on it. Then the grains, as fast as the dust map runs (dust.js); those hit the kart wherever it is
// Before that, on the first lap, a greater one strikes beside the start ('great', then 'quake', meteor.js): light first, and nothing to hear, only the music holds its breath. What one hears comes through the ground
// After the last strike a thin ring of dust stands there and creeps outward (front.js): who drives through it has grains on his kart for a moment
import { STRIKE, STAND, foot } from './clocks.js'
const TAU = 2 * Math.PI,
  { sin, abs, exp, hypot, tanh, min, max } = Math,
  clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x)
const ICE = 3800,
  FULL = 100,
  RINGS = 2.6 // m/s of a wave in cold ice; metres from the strike up to which the blow has its whole strength, beyond that it falls with the distance; s for which the ground goes on trembling
export function motor({ loop, dull, noise }) {
  // A linear motor: one coil after the other takes hold of the kart. Hum, the beat of the coils, and a little of the plates
  loop(
    'jRail',
    1,
    () => {
      const d = dull(0.04)
      return (t) =>
        tanh(
          (0.5 * sin(TAU * 110 * t) +
            0.34 * sin(TAU * 220 * t + 0.7) +
            0.22 * sin(TAU * 330 * t + 2) +
            0.15 * sin(TAU * 550 * t + 1) +
            0.09 * sin(TAU * 880 * t)) *
            (0.72 + 0.28 * sin(TAU * 22 * t)) +
            0.9 * d(noise())
        )
    },
    0,
    1
  )
}
export class Moon {
  constructor(rush) {
    this.r = rush
    this.clear()
  }
  clear() {
    this.wave = 0
    this.loud = 1
    this.deep = false
    this.dust = 0
    this.pull = 0
    this.side = 0
  }
  update(t, p, c, w, go) {
    const r = this.r
    if (c.id !== 3 || !r.hull.land) return
    const v = clamp(p.speed / 40, 0, 1.3),
      flies = go && p.thrown > 0,
      haul = go && w && p.air <= 0.1 ? w.r.d.haul?.(clamp(w.u / w.r.long)) || 0 : 0
    this.pull = haul ? 1 : 0
    // It takes him up through the notes as he gets faster, and lets go of him at the lip in the same moment
    r.set(
      'rail',
      'jRail',
      t,
      haul ? 0.27 + 0.17 * v : 0,
      0.45 + 1.05 * v,
      undefined,
      haul ? 0.05 : 0.008,
      r.world,
      2
    )
    // Cold gas. Out here nothing else is left to hear
    const jet = flies ? clamp(abs(p.steer || 0) * 1.15 - 0.1) + (p.boost > 0 ? 0.5 : 0) : 0
    r.set(
      'jets',
      'rHiss',
      t,
      0.055 * Math.min(1.2, jet),
      0.34 + 0.05 * jet,
      -0.5 * clamp(p.steer || 0, -1, 1),
      jet ? 0.03 : 0.07,
      r.hits,
      1
    )
    if (this.wave && t >= this.wave) {
      const left = exp(-(t - this.wave) / RINGS) // who comes down while the ground still trembles feels the rest of it
      if (p.air <= 0.1) {
        const q = this.deep
        r.shot('cHeavy', (q ? 0.3 : 0.5 * this.loud) * left, { rate: q ? 0.5 : 0.72, rank: 3, bus: r.hits })
        r.shot('gSwell', (q ? 0.3 : 0.42 * this.loud) * left, {
          fade: q ? 0.42 : 0.95,
          rate: q ? 0.85 : 1.15,
          rank: 2,
          bus: r.hits,
        })
        this.wave = 0
      } else if (left < 0.12) this.wave = 0
    }
    if (this.dust && t >= this.dust) {
      r.shot('eFall', 0.34, { rate: 0.82, rank: 2, bus: r.hits })
      r.shot('gGravel', 0.15, { len: 1.5, rate: 1.15, rank: 1, bus: r.hits })
      this.dust = 0
    }
    const at = r.race?.meteor?.at,
      b = at == null || !STRIKE ? -1 : r.race.time - at
    if (b <= 0 || b >= STAND.until) {
      this.side = 0
      return
    }
    const q = c.at(STRIKE.s, STRIKE.off),
      off = hypot(c.dx(q.x - p.x), q.z - p.z) - foot(b),
      side = off < 0 ? -1 : 1
    if (this.side && side !== this.side && abs(off) < 12 && p.air < STAND.high * 0.8)
      r.shot('gGravel', 0.13 * v, { len: 0.42, rate: 1.45, rank: 1, bus: r.hits })
    this.side = side
  }
  fx(name) {
    const r = this.r,
      c = r.race?.course
    if (c?.id !== 3 || !r.hull.land) return false
    if (name === 'great') {
      const g = r.duck.gain,
        t = r.ctx.currentTime
      g.setTargetAtTime(0.22, t, 0.03)
      g.setTargetAtTime(1, t + 0.42, 0.3)
      return true
    }
    if (name === 'quake') {
      this.wave = r.ctx.currentTime
      this.deep = true
      return true
    }
    if (name !== 'impact' || !STRIKE) return false
    const p = r.race.player,
      q = c.at(STRIKE.s, STRIKE.off),
      d = hypot(c.dx(q.x - p.x), q.z - p.z),
      t = r.ctx.currentTime
    this.deep = false
    this.loud = min(1, FULL / max(1, d))
    this.wave = t + d / ICE
    this.dust = t + d / STRIKE.speed
    return true
  }
}
