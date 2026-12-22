// Callisto. A strike beyond the outer rail throws up a second, shallow lip
// alongside the big jump. Trade the left-hand ring for a faster touchdown.
// slope: nearly as steep as the ramps (.15). hold: how much more grip there is during the landing boost
export const wedge = { x: 4.8, half: 2.65, run: 10, slope: 0.13, hold: 1.5 },
  strike = 565
export class Meteor {
  constructor(c) {
    this.base = 2 * c.len
    this.lip = c.jumps[2].s
    this.t = -1
    this.at = null
    this.approach = null
  }
  step(dt, p) {
    if (p.lap < 3) return
    if (this.t < 0) {
      this.t = 0
      return 'shower'
    }
    this.t += dt
    // A short fixed flight. Even with a boost, the road is up in time.
    if (this.approach === null && p.s >= this.base + strike) this.approach = this.t
    if (this.at === null && this.approach !== null && this.t - this.approach >= 0.88) {
      this.at = this.t
      return 'impact'
    }
  }
  // Like the fixed ramp on the other side, the lip is always there on
  // lap three, even for a rival who reached the basin before the player.
  rise(k) {
    if (k.lap !== 3 || Math.abs(k.side - wedge.x) > wedge.half) return 0
    const d = k.s - this.base - this.lip
    return d <= 0 && d >= -wedge.run ? (d + wedge.run) * wedge.slope : 0
  }
  take(k, s, v) {
    const end = this.base + this.lip
    if (k.lap !== 3 || k.s < end || s >= end || v < 8 || Math.abs(k.side - wedge.x) > wedge.half) return false
    if (!k.usedLip) {
      k.usedLip = true
      k.impactFlight = true
    }
    return true
  }
  land(k) {
    if (!k.impactFlight) return 0
    k.impactFlight = false
    return 1.35 + (k.trick ? 0.28 : 0)
  }
  aim(k, s, o) {
    const d = s - this.base - this.lip
    if (d < -79 || d > 65) return
    const target = k.id % 2 ? -3 : wedge.x
    const r = Math.min(1, (d + 79) / 65, (65 - d) / 54),
      a = r * r * (3 - 2 * r)
    o.m = o.m * (1 - a) + (target - o.d) * 6 * r * (1 - r) * (d < 0 ? 1 / 65 : -1 / 54)
    o.d += (target - o.d) * a
  }
}
