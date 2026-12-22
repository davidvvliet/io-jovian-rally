// Europa's last lap. The existing bridge remains solid, even under the fissure.
// Two pressure seams vent through the polished ice to the right of the cells.
export const seams = [1310, 1342],
  line = 3.28,
  half = 2
export class Shelf {
  constructor(course) {
    this.base = course.len * 2
    this.t = -1
    this.slabAt = null
  }
  step(dt, player) {
    if (player.lap < 3) return
    if (this.t < 0) {
      this.t = 0
      return 'fracture'
    }
    this.t += dt
    // The first sight of the bridge triggers the rise. Keep this on the
    // race clock even when the camera looks back or a frame is skipped.
    if (this.slabAt === null && player.s >= this.base + 1170) {
      this.slabAt = this.t
      return 'calve'
    }
  }
  // Absolute race progress, not a wrapped distance. Each seam fires once
  // per kart, so reversing over one cannot farm boost or repair a missed link.
  cross(k, old, air = k.air) {
    if (k.lap !== 3 || k.s <= old) return 0
    if (k.s < this.base + seams[0] || old >= this.base + seams[1]) return 0
    for (let i = 0; i < 2; i++) {
      const at = seams[i] + this.base
      if (old >= at || k.s < at || k.seenIce & (1 << i)) continue
      k.seenIce = (k.seenIce || 0) | (1 << i)
      if (Math.abs(k.side - line) > half || air > 0.28) return 0
      if (!i) {
        k.iceLink = true
        return 0.44
      }
      return k.iceLink ? 1.09 : 0.44
    }
    return 0
  }
  // Some drivers stay with the cells. Others line up on the fast side.
  // The usual overtaking and avoidance rules still have priority.
  aim(k, s, o) {
    const d = s - this.base
    if (d < 1252 || d > 1400) return
    const r = Math.min(1, (d - 1252) / 56, (1400 - d) / 56),
      a = r * r * (3 - 2 * r)
    const x = k.id % 3 === 1 ? -3.45 : line
    o.m = o.m * (1 - a) + ((x - o.d) * 6 * r * (1 - r) * (d < 1326 ? 1 : -1)) / 56
    o.d += (x - o.d) * a
  }
}
