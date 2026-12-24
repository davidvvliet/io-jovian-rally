// Juniper Heights, the sails: tall masts behind the outer rail of the bend over the window, canvas between them and a rope net from mast to mast, like round a ball field.
// They stand wherever the road's data say that something tall stands (road.data.tall, juniper.js) and are as high as c.road.tall() says: whoever flies into them is stopped by them.
import * as T from 'three'
const { sin, cos, max, round, PI } = Math,
  mix = (a, b, k) => a + (b - a) * k
const UP = 0.32,
  BAY = 9.4,
  BEHIND = 2.35,
  LEAN = 0.1 // metres from mast to mast, metres behind the limit of the karts, how far they lean out for every metre of height
const CREAM = [0.62, 0.56, 0.44],
  TEAL = [0.045, 0.27, 0.26],
  SUN = [0.7, 0.36, 0.045],
  CANVAS = [
    [0.075, 0.52, 0.5],
    [0.98, 0.89, 0.7],
    [1.02, 0.33, 0.055],
    [0.98, 0.89, 0.7],
  ]
function row(c, [q, a, b]) {
  const n = round((b - a) / BAY),
    o = []
  for (let i = 0; i <= n; i++) {
    const s = mix(a, b, i / n),
      p = c.at(s, q * (c.road.limit(s, q) + BEHIND)),
      h = max(2.3, c.road.tall(s, q)),
      e = [q * cos(p.a), q * sin(p.a)]
    o.push({
      s,
      x: p.x,
      z: p.z,
      y: c.ground(p.x, p.z) + UP,
      h,
      e,
      along: [sin(p.a), 0, -cos(p.a)],
      at: (y) => [p.x + e[0] * y * LEAN, c.ground(p.x, p.z) + UP + y, p.z + e[1] * y * LEAN],
    })
  }
  return o
}
// Masts, cables and canvas, into the steel of the ways
export function sails(c, steel) {
  for (const t of c.road.data?.tall ?? []) {
    const M = row(c, t)
    M.forEach((m, i) => {
      const back = (d, y) => [m.x + m.e[0] * d, m.y + y, m.z + m.e[1] * d]
      steel.bar(m.at(-1.6), m.at(m.h * 0.55), 0.46, 0.46, CREAM, m.along)
      steel.bar(m.at(m.h * 0.55), m.at(m.h), 0.3, 0.3, CREAM, m.along)
      steel.bar(m.at(m.h), m.at(m.h + 0.62), 0.62, 0.62, SUN, m.along)
      steel.bar(m.at(m.h * 0.55 - 0.22), m.at(m.h * 0.55 + 0.22), 0.6, 0.6, TEAL, m.along)
      steel.bar(back(-1.7, -1.1), back(0.2, -1.1), 0.5, 0.4, CREAM) // the arm on which it stands, out from under the road
      if (!i) return
      const l = M[i - 1],
        rope = (y, Y, r, col, sag) => {
          let w = l.at(y)
          for (let k = 1; k <= 4; k++) {
            const f = k / 4,
              A = l.at(y),
              B = m.at(Y),
              p = [0, 1, 2].map((j) => mix(A[j], B[j], f) - (j === 1 ? sag * 4 * f * (1 - f) : 0))
            steel.bar(w, p, r, r, col)
            w = p
          }
        }
      rope(l.h, m.h, 0.1, TEAL, 0.5)
      rope(1.5, 1.5, 0.1, TEAL, 0.1)
      if (l.h < 5 || m.h < 5) return
      // One canvas a bay, point up and point down in turn, its edges drawn in, its belly blown outwards
      const down = i % 2,
        f = down ? [0.96, 0.96, 0.24] : [0.22, 0.22, 0.95],
        A = l.at(l.h * f[0]),
        B = m.at(m.h * f[1]),
        X = l.at(l.h * f[2]),
        Y = m.at(m.h * f[2]),
        C = [0, 1, 2].map((j) => (X[j] + Y[j]) / 2),
        N = 7,
        col = CANVAS[i % 4]
      const p = (i_, j_) => {
        const v = j_ / (N - 1),
          g = ((i_ / (N - 1)) * 2 - 1) * 0.93,
          bow = sin(v * PI) * 0.09,
          w = (1 - v) * (1 - bow) + 0.02 * v,
          k = 0.5 + (g * w) / 2,
          rise = (1 - g * g) * (1 - v) * 0.9 * (down ? -1 : 1),
          belly = 0.9 * sin(v * PI * 0.9 + 0.2) * (1 - g * g)
        return [0, 1, 2].map((j) => mix(mix(A[j], B[j], k), C[j], v) + (j === 1 ? rise : m.e[j >> 1] * belly))
      }
      steel.sheet(N, N, p, (i_, j_) => col.map((x) => x * (j_ === 0 || i_ === 0 || i_ === N - 1 ? 0.8 : 1)))
      for (const [P, Q] of [
        [p(0, 0), l.at(l.h * f[0])],
        [p(N - 1, 0), m.at(m.h * f[1])],
      ])
        steel.bar(P, Q, 0.09, 0.09, TEAL)
      const tip = p(N >> 1, N - 1)
      for (const n of [l, m]) steel.bar(tip, n.at(n.h * f[2]), 0.07, 0.07, TEAL)
    })
  }
}
// The rope net behind the canvas, with the paint of the net under the tether. info of that paint: at in metres, over above 0 where there is rope
export function backstop(c, paint) {
  const p = [],
    n = [],
    t = [],
    o = [],
    ix = []
  for (const w of c.road.data?.tall ?? []) {
    const M = row(c, w),
      K = 6
    M.forEach((m, i) => {
      for (let k = 0; k <= K; k++) {
        const y = mix(1.1, m.h - 0.15, k / K),
          v = m.at(y)
        p.push(v[0] + m.e[0] * 0.25, v[1], v[2] + m.e[1] * 0.25)
        n.push(-m.e[0], 0, -m.e[1])
        t.push(i * BAY, y)
        o.push(1)
      }
      if (i)
        for (let k = 0; k < K; k++) {
          const a = p.length / 3 - (K + 1) * 2 + k
          ix.push(a, a + 1, a + K + 1, a + 1, a + K + 2, a + K + 1)
        }
    })
  }
  if (!ix.length) return null
  const g = new T.BufferGeometry()
  for (const [k, a, s] of [
    ['position', p, 3],
    ['normal', n, 3],
    ['at', t, 2],
    ['over', o, 1],
  ])
    g.setAttribute(k, new T.Float32BufferAttribute(a, s))
  g.setIndex(ix)
  const m = new T.Mesh(g, paint)
  m.name = 'backstop'
  m.renderOrder = 7
  return m
}
