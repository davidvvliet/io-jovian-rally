// Route and ground helpers for the featured moons, shared by places.js and places-road.js. Numbers only.
const hyp = Math.hypot,
  sin = Math.sin,
  cos = Math.cos
export const ease = (x) => {
  x = x < 0 ? 0 : x > 1 ? 1 : x
  return x * x * (3 - 2 * x)
}
// A bowl of radius r with a raised lip. Smooth across the rim, gone at 2r.
export function bowl(x, z, [cx, cz, r, deep, lip = 0.17]) {
  const e = hyp(x - cx, z - cz) / r
  if (e >= 2) return 0
  const rim = lip * Math.exp(-(((e - 1.04) * 4.2) ** 2))
  return deep * (rim - (e < 1 ? (1 - e * e) ** 1.5 : 0))
}
// A route from its corners [x,z,radius]: straights and true arcs, in even steps, starting on the first straight beside the origin.
export function route(P) {
  const n = P.length,
    run = [],
    path = []
  P.forEach(([x, z, r], i) => {
    const [a, b] = P[(i + n - 1) % n],
      [c, d] = P[(i + 1) % n],
      h = Math.atan2(z - b, x - a),
      t = Math.atan2(Math.sin(Math.atan2(d - z, c - x) - h), Math.cos(Math.atan2(d - z, c - x) - h))
    const l = r * Math.tan(Math.abs(t) / 2)
    run.push({ h, t, r, l, x: x - l * cos(h), z: z - l * sin(h) })
  })
  run.forEach((q, i) => {
    const w = run[(i + 1) % n],
      k = q.t / Math.abs(q.t),
      end = q.h + q.t,
      x = q.x + q.r * k * (sin(end) - sin(q.h)),
      z = q.z - q.r * k * (cos(end) - cos(q.h))
    path.push(
      [
        Math.abs(q.t) * q.r,
        (f) => {
          const a = q.h + (k * f) / q.r
          return [q.x + q.r * k * (sin(a) - sin(q.h)), q.z - q.r * k * (cos(a) - cos(q.h))]
        },
      ],
      [hyp(w.x - x, w.z - z), (f) => [x + f * cos(w.h), z + f * sin(w.h)]]
    )
  })
  const len = path.reduce((a, p) => a + p[0], 0),
    count = Math.round(len / 15)
  return Array.from({ length: count }, (_, i) => {
    let s = (path[0][0] + hyp(path[1][1](0)[0], path[1][1](0)[1]) + (i * len) / count) % len
    for (const [l, at] of path) {
      if (s <= l) return at(s)
      s -= l
    }
    return path[0][1](0)
  })
}
export const swell = (x, z) => 1.7 * sin(x * 0.021 + 0.6) * cos(z * 0.019) + 1.2 * sin(z * 0.031 + x * 0.008)
