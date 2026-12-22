// Circuits for the small moons. Ten outlines, each a polygon of [x,y,corner radius] in metres.
// A moon's name seed picks one, then stretches, bends, mirrors and reverses it and chooses the
// start straight, so no two moons share a lap. The seed is permanent, and so is the route.
import { random, TAU } from './mesh.js'

export const SHAPES = {
  needle: [
    [0, 0, 45],
    [0, 370, 26],
    [53, 370, 26],
    [70, 215, 70],
    [190, 170, 50],
    [190, 0, 60],
  ],
  chicane: [
    [0, 0, 40],
    [0, 205, 40],
    [110, 300, 40],
    [110, 430, 40],
    [195, 430, 40],
    [195, 235, 40],
    [85, 140, 40],
    [85, 0, 40],
  ],
  kidney: [
    [0, 0, 60],
    [0, 250, 75],
    [110, 330, 70],
    [240, 250, 55],
    [120, 150, 38],
    [245, 20, 50],
    [120, -60, 60],
  ],
  corner: [
    [0, 0, 40],
    [0, 310, 38],
    [80, 310, 38],
    [80, 90, 30],
    [270, 90, 40],
    [270, 0, 40],
  ],
  triangle: [
    [0, 0, 62],
    [0, 430, 32],
    [310, 160, 55],
  ],
  switchback: [
    [0, 0, 42],
    [0, 290, 34],
    [200, 290, 26],
    [200, 237, 26],
    [72, 237, 26],
    [72, 184, 26],
    [200, 184, 40],
    [200, 0, 42],
  ],
  keyhole: [
    [0, 0, 37],
    [0, 190, 50],
    [-75, 260, 55],
    [-40, 380, 75],
    [115, 380, 75],
    [150, 260, 55],
    [75, 190, 50],
    [75, 0, 37],
  ],
  boot: [
    [0, 0, 40],
    [0, 330, 38],
    [95, 330, 38],
    [85, 150, 45],
    [235, 85, 32],
    [240, 5, 32],
    [130, 30, 60],
  ],
  esses: [
    [0, 0, 50],
    [0, 260, 60],
    [90, 350, 60],
    [210, 300, 45],
    [160, 215, 32],
    [225, 140, 32],
    [160, 60, 32],
    [215, -20, 42],
    [120, -75, 55],
  ],
  horseshoe: [
    [0, 0, 38],
    [0, 280, 38],
    [200, 280, 37],
    [200, 205, 37],
    [78, 205, 37],
    [78, 76, 37],
    [200, 76, 37],
    [200, 0, 37],
  ],
}
const kinds = Object.keys(SHAPES),
  STEP = 12
const span = (p, q) => Math.hypot(q[0] - p[0], q[1] - p[1])

// Replace each corner with an arc.
function round(shape) {
  const n = shape.length,
    out = []
  for (let i = 0; i < n; i++) {
    const p = shape[i],
      a = shape[(i + n - 1) % n],
      b = shape[(i + 1) % n],
      l = span(a, p),
      m = span(p, b)
    const ux = (p[0] - a[0]) / l,
      uy = (p[1] - a[1]) / l,
      vx = (b[0] - p[0]) / m,
      vy = (b[1] - p[1]) / m
    const turn = Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy),
      t = Math.tan(Math.abs(turn) / 2)
    const cut = Math.min(p[2] * t, 0.49 * l, 0.49 * m),
      r = (cut / t) * Math.sign(turn)
    for (let k = 0; k <= 12; k++) {
      const w = (turn * k) / 12,
        f = r * Math.sin(w) - cut,
        g = r * (1 - Math.cos(w))
      out.push([p[0] + ux * f - uy * g, p[1] + uy * f + ux * g])
    }
  }
  return out
}
// Even stations around a closed outline.
function stations(pts) {
  const n = pts.length,
    len = pts.reduce((s, p, i) => s + span(p, pts[(i + 1) % n]), 0),
    count = Math.round(len / STEP),
    out = []
  let i = 0,
    s = 0,
    d = span(pts[0], pts[1])
  for (let k = 0; k < count; k++) {
    const want = (k * len) / count
    while (s + d < want) {
      s += d
      i++
      d = span(pts[i % n], pts[(i + 1) % n])
    }
    const p = pts[i % n],
      q = pts[(i + 1) % n],
      u = (want - s) / d
    out.push([p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u])
  }
  return out
}
// Heading change at each station. Then the closest approach of two stretches that are not neighbours.
const turns = (l) =>
  l.map((p, i) => {
    const a = l.at(i - 1),
      b = l[(i + 1) % l.length],
      ux = p[0] - a[0],
      uy = p[1] - a[1],
      vx = b[0] - p[0],
      vy = b[1] - p[1]
    return Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy)
  })
const gap = (l) => {
  let best = 1e9
  for (let i = 0; i < l.length; i++)
    for (let j = i + 8; j < l.length && l.length + i - j >= 8; j++)
      best = Math.min(best, (l[i][0] - l[j][0]) ** 2 + (l[i][1] - l[j][1]) ** 2)
  return Math.sqrt(best)
}
export function route(seed) {
  // Similar names have similar seeds, so stir the bits first. With this factor no two
  // neighbours in the catalogue get the same outline, and each outline serves 7 to 14 moons.
  const h = Math.imul(seed ^ (seed >>> 15), 252031)
  const kind = kinds[((h ^ (h >>> 16)) >>> 0) % kinds.length],
    roll = random(h),
    vary = (x) => (roll() * 2 - 1) * x
  roll()
  roll()
  for (let slack = 1; ; slack *= 0.8) {
    const sx = 1 + vary(0.14) * slack,
      sy = 1 + vary(0.14) * slack,
      lean = vary(0.22) * slack,
      flip = roll() < 0.5 ? -1 : 1
    let l = SHAPES[kind].map(([x, y, r]) => [
      (x + lean * y + vary(9) * slack) * sx * flip,
      (y + vary(9) * slack) * sy,
      r * (1 + vary(0.12)),
    ])
    if (roll() < 0.5) l.reverse()
    // A slow swell keeps the straights from looking ruled.
    const a = roll() * TAU,
      b = roll() * TAU
    l = stations(round(l).map(([x, y]) => [x + 5 * Math.sin(y * 0.021 + a), y + 5 * Math.sin(x * 0.021 + b)]))
    const n = l.length,
      t = turns(l).map(Math.abs)
    if (slack > 0.05 && (gap(l) < 47 || Math.max(...t) > STEP / 21)) continue // keep to 47 m apart, 21 m corners
    // The turning from `a` stations before each one to `b` after it, and a pick among the straightest.
    const load = (a, b) =>
      t.map((_, i) => {
        let s = 0
        for (let k = a; k <= b; k++) s += t[(i + k + n) % n]
        return s
      })
    const pick = (sums, ease, ok) => {
      const at = []
      let least = 1e9
      for (let i = 0; i < n; i++)
        if (ok(i)) {
          at.push(i)
          least = Math.min(least, sums[i])
        }
      const fit = at.filter((i) => sums[i] <= least + ease)
      return fit[Math.floor(roll() * fit.length)]
    }
    // The grid needs 40 m of straight behind the line, and the station a clear run ahead of it.
    const first = pick(load(-4, 6), 0.06, () => true)
    l = [...l.slice(first), ...l.slice(0, first)]
    t.push(...t.splice(0, first))
    // Pads go where the road opens up, easiest first. The course sites the ramps, then keeps five of these.
    const pads = [],
      calm = load(0, 6)
    for (let k = 0; k < 20; k++) {
      const i = pick(calm, 0.1, (i) => i > 4 && i < n - 3 && pads.every((j) => Math.abs(i - j) > 3))
      if (i && calm[i] < 1.4) pads.push(i)
    }
    // Start at the origin heading roughly north, towards Jupiter.
    const [ox, oy] = l[0],
      [qx, qy] = l[2],
      yaw = Math.atan2(qx - ox, qy - oy) - (0.17 + vary(0.27)),
      c = Math.cos(yaw),
      s = Math.sin(yaw)
    return {
      kind,
      jumps: [0.3, 0.7],
      pads: pads.map((i) => i / n),
      line: l.map(([x, y]) => [(x - ox) * c - (y - oy) * s, -(x - ox) * s - (y - oy) * c]),
    }
  }
}
