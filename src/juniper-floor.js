// Juniper Heights, what the wheels stand on, for dust, spray and sparks: asphalt concrete glass steel grass dirt gravel water planks, as it is drawn. Set as `tread` on the data of the course.
//   juniper.tread(c,s,side,x,z)    s, side as in the race (more than 500: a way), x, z: the wheel; x grows by a TURN a lap, so everything here is measured the short way round. Asked fourteen times a tick, so it looks up and does not search
import { juniper, over, GLASS, shore, near, TURN } from './juniper.js'
import { court, pools, SHORE } from './juniper-roofs.js'
import { gone } from './juniper-ways.js'
const { abs, min, max, hypot, round } = Math,
  HOME = [851, 113]
// The ball field: home plate, the ground round the bases, the mound (Diamond in juniper-ways.js)
const diamond = (x, z) => {
  const a = near(HOME[0] - x, TURN),
    b = HOME[1] - z,
    home = hypot(a, b),
    mound = hypot(a - 13, b - 13),
    lo = min(a, b),
    hi = max(a, b)
  return (
    (mound < 24 && lo > -1.8 && !(lo > 2.6 && hi < 24.4 && home > 3.4 && mound > 2.6)) ||
    home < 4.2 ||
    mound < 2.6
  )
}
const books = new WeakMap()
// For every metre of a way a number: how deep the bed of the creek lies there, or 1 where the boards run over a window
function book(r) {
  let b = books.get(r)
  if (!b) {
    b = new Float32Array(Math.ceil(r.long) + 2)
    const p = {}
    for (let u = 0; u < b.length; u++) {
      r.point(min(u, r.long), 0, p)
      b[u] = r.id === 'bed' ? p.y : shore(p.x) < 0.6 ? 1 : 0
    }
    books.set(r, b)
  }
  return b
}
export function tread(c, s, side, x, z) {
  if (side > 500) {
    const r = c.road.routes.list[round(side / 1000) - 1],
      u = max(0, min(r.long, r.metre(s)))
    if (r.d.out && gone(r, u)) return 'steel'
    switch (r.id) {
      case 'tether':
      case 'net':
        return 'steel'
      case 'creek': {
        const [a, b] = r.gaps[0]
        return (u > a - 15 && u <= a) || book(r)[u | 0] ? 'planks' : u >= b && u < b + 32 ? 'dirt' : 'grass'
      }
      case 'bed':
        return book(r)[u | 0] < SHORE + 0.1 ? 'water' : 'dirt'
      case 'garage':
        return u < (r.roof[0]?.[1] ?? 0) + 5 ? 'concrete' : diamond(x, z) ? 'dirt' : 'grass'
      case 'roofs':
        return 'gravel'
      case 'lawn': {
        const p = pools(c, x, z),
          o = court(c)?.ring
        return p < -0.2
          ? 'water'
          : p < 0.6
            ? 'concrete'
            : p < 2.1
              ? 'planks'
              : !o || hypot(near(x - o[0], TURN), z - o[1]) > o[2] + 7.6
                ? 'grass'
                : 'concrete'
      }
    }
    return 'asphalt'
  }
  if (over(c, s, GLASS)) return 'glass'
  const h = c.road.half(s)
  return abs(side) < h + 0.3 || c.road.lane(s, side) === 1
    ? 'asphalt'
    : abs(side) < h + 2.2
      ? 'concrete'
      : 'grass'
}
juniper.tread = tread
