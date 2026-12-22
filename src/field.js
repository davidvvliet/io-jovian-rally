// Induction, on the approach to the cleft. Only fresh metres of rail
// grant thrust. A kart retracing its steps cannot charge the same arc twice.
import { clamp } from './mesh.js'
const enter = 1850,
  exit = 1916
export const band = 1.95
export function arc(s) {
  const r = clamp((s - 1870) / 51)
  return 3.55 * (1 - r * r * (3 - 2 * r))
}
export class Field {
  constructor(c) {
    this.base = 2 * c.len
    this.t = -1
    this.surge = null
  }
  step(dt, p) {
    if (p.lap < 3) return
    if (this.t < 0) {
      this.t = 0
      return 'storm'
    }
    this.t += dt
    if (this.surge === null && p.s >= this.base + 1800) {
      this.surge = this.t
      return 'induction'
    }
  }
  pull(k, old, air = k.air) {
    if (k.lap !== 3 || k.s <= old || k.s < this.base + enter || old >= this.base + exit) return 0
    const d = k.s - this.base,
      from = Math.max(enter, old - this.base, k.fluxEnd || 0)
    const ds = Math.min(d, exit) - from
    if (ds <= 0) return 0
    k.fluxEnd = from + ds
    if (Math.abs(k.side - arc(d)) > band || air > 0.35 || ds > 3) return 0
    k.flux = (k.flux || 0) + ds
    // Keep the current while on the line. A long ride adds a kick off the lip.
    if (k.flux >= 39 && !k.charged) {
      k.charged = true
      return 1.3
    }
    return 0.18
  }
  aim(k, s, o) {
    if (k.id % 3 === 1) return
    const d = s - this.base
    if (d < 1818 || d > 1940) return
    const r = Math.min(1, (d - 1818) / 37, (1940 - d) / 22),
      a = r * r * (3 - 2 * r)
    const m = r < 1 ? 6 * r * (1 - r) * (d < 1855 ? 1 / 37 : -1 / 22) : 0
    o.m += (arc(d + 1) - arc(d) - o.m) * a + (arc(d) - o.d) * m
    o.d += (arc(d) - o.d) * a
  }
}
