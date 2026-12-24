// Callisto's sky falls twice. In the first lap a shower of small ones comes down along the course and the great one strikes beside the start straight, before
// everybody's eyes: its crater is a road from the second lap on. In the last lap another great one strikes in the low ground and throws up the dust front.
// All of it runs on the race's own clock and on the kart that leads, so everybody in a race sees the same at the same time.
// wedge.hold: how much more grip there is while a kart that has just landed boosts
import { GREAT } from './callisto-book.js'
export const wedge = { x: 4.8, half: 2.65, run: 10, slope: 0.13, hold: 1.5 },
  strike = 565
export const WAVE = 260 // m/s: the jolt runs outwards through the ground and reaches each kart by its distance. (Ice carries it at 3.5 km/s: nobody could tell that from the flash)
export class Meteor {
  constructor(c) {
    this.base = 2 * c.len
    this.lip = c.jumps[2].s
    this.t = 0
    this.at = null
    this.approach = null
    this.last = false // t: race time. at: when the last one struck
  }
  // far: metres of the kart that leads
  // p: the kart of whoever plays here, only for the moment in which he feels it
  step(time, far, p) {
    const was = this.t
    this.t = time
    if (was < GREAT.t && time >= GREAT.t) return 'great'
    if (!this.felt && p && (time - GREAT.t) * WAVE >= Math.hypot(p.x - GREAT.x, p.z - GREAT.z)) {
      this.felt = true
      return 'quake'
    }
    if (far < this.base) return
    if (!this.last) {
      this.last = true
      return 'shower'
    }
    // It strikes .88 s after the first kart has taken off over the low ground, or passes there on the road
    if (this.approach === null && far >= this.base + strike) this.approach = time
    if (this.at === null && this.approach !== null && time - this.approach >= 0.88) {
      this.at = time
      return 'impact'
    }
  }
  // The broken slab beside the big jump is gone: it lay 2 s before the way into the crater wall and 3 s behind the one under the dish.
  // The engine still asks for it (physics.js, rivals.js); these four lines go when those calls do
  rise() {
    return 0
  }
  take() {
    return false
  }
  land() {
    return 0
  }
  aim() {}
}
