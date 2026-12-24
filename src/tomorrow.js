// Juniper Heights, the town of tomorrow as it was dreamt about 1960: homes, pavilions, lamps, cars, all built with the suburb kit
// (suburb.js: x to the right, y up, z towards the street, the front at z=0, true metres). Importing this file fills MODELS.
// Three tints a copy: A the shell, B the second colour, C the accent. One accent a building: turquoise, tangerine or sunny yellow.
import { TOOLS, MODELS } from './suburb.js'
const {
  Kit,
  mat,
  paint,
  lamp,
  hex,
  M,
  path,
  clump,
  board,
  tubes,
  cutout,
  neon,
  mix,
  clamp,
  smooth,
  unit,
  cross,
  dot,
  add,
  sub,
  dice,
  PLAIN,
  BREEZE,
  GRAVEL,
  STUCCO,
  PLANK,
  RIB,
  TILE,
  HEDGE,
  LEAF,
  TERRAZZO,
  RUBBLE,
  ROOM,
  STEEL,
  ENAMEL,
  GLASS,
  TUBE,
} = TOOLS
const { sin, cos, abs, min, max, hypot, floor, ceil, round, sqrt, PI } = Math,
  TAU = PI * 2
// ---- What tomorrow is made of
const SHELL = mat(PLAIN, 0xffffff, { t: 1, g: 0.42 }),
  WHITE = mat(PLAIN, 0xbeb08d, { g: 0.38 }),
  CREAM = mat(PLAIN, 0xc6b387, { g: 0.38 }),
  ACC = mat(PLAIN, 0xffffff, { t: 3, g: 0.45 }),
  SECOND = mat(PLAIN, 0xffffff, { t: 2, g: 0.42 })
const WALNUT = mat(PLANK, 0x7d4c2c, { g: 0.42 }),
  FIELD = mat(RUBBLE, 0xb4a68f, { g: 0.12 }),
  SCREEN = mat(BREEZE, 0xcfc2a4, { g: 0.2 }),
  FLOOR = mat(TERRAZZO, 0xc9bd9f, { g: 0.55 }),
  DECK = mat(PLAIN, 0xbdb196, { g: 0.3 }),
  PEBBLE = mat(GRAVEL, 0xb9ae97, { g: 0.1 })
const CHROME = M.chrome,
  DARK = mat(PLAIN, 0x2f3234, { g: 0.4 }),
  WATER = mat(ENAMEL, 0x4fb0ae, { g: 0.96 }),
  PANE = mat(GLASS, 0x303a38, { g: 0.96 })
const TURQ = 0x3f9d98,
  TANG = 0xc5622b,
  SUN = 0xdfa93a
const room = (id, o = {}) =>
  mat(ROOM, 0xffffff, { g: id / 255, w: o.w ?? 2, e: hex(o.e ?? 0xe2bd8c), h: o.h ?? 0.42 })
// ---- Building with curves
// A thin shell. P(u,v) is its upper face, t how thick. The way round is found out here
function shell(k, P, nu, nv, o = {}) {
  const { t = 0.16, top = SHELL, under = top, rim = top, a = 0.5, edges = 'abcd' } = o,
    q = (i, j) => P(i / nu, j / nv),
    c = P(0.5, 0.5),
    n = cross(sub(P(0.53, 0.5), c), sub(P(0.5, 0.53), c)),
    flip = n[1] < 0
  const N = (i, j) => {
    const u = clamp(i / nu, 0.01, 0.99),
      v = clamp(j / nv, 0.01, 0.99),
      d = cross(sub(P(u + 0.01, v), P(u - 0.01, v)), sub(P(u, v + 0.01), P(u, v - 0.01))),
      e = unit(d)
    return flip ? e.map((x) => -x) : e
  }
  const T = [],
    B = []
  for (let j = 0; j <= nv; j++) {
    T.push([])
    B.push([])
    for (let i = 0; i <= nu; i++) {
      const p = q(i, j)
      T[j].push(p)
      B[j].push(o.flat ? [p[0], p[1] - t, p[2]] : add(p, N(i, j), -t))
    }
  }
  const go = (m, rows, back) =>
    k.round(a, () =>
      k.loft(
        typeof m === 'function' ? (j, i) => m(j, back ? rows[0].length - 2 - i : i) : m,
        back ? rows.map((r) => [...r].reverse()) : rows
      )
    )
  go(top, T, flip)
  if (under) go(under, B, !flip)
  const side = (x, y, back) =>
      k.round(0.4, () => k.loft(rim, back ? [[...x].reverse(), [...y].reverse()] : [x, y])),
    col = (R, i) => R.map((r) => r[i])
  if (edges.includes('a')) side(B[0], T[0], flip)
  if (edges.includes('b')) side(B[nv], T[nv], !flip)
  if (edges.includes('c')) side(col(B, 0), col(T, 0), !flip)
  if (edges.includes('d')) side(col(B, nu), col(T, nu), flip)
}
// Skin over closed rings of points, turned so that it faces away from their middle
function skin(k, m, rows, a = 0.8) {
  let c = [0, 0, 0]
  for (const p of rows[0]) c = add(c, p, 1 / rows[0].length)
  const [p, q, r] = [rows[0][0], rows[0][1], rows[1][0]],
    out = dot(cross(sub(q, p), sub(r, p)), sub(p, c)) >= 0,
    n = rows[0].length - 2
  k.round(a, () =>
    k.loft(
      typeof m === 'function' && !out ? (j, i) => m(j, n - i) : m,
      out ? rows : rows.map((r) => [...r].reverse())
    )
  )
}
// Glass from the floor to whatever is above it. line: plan points [x,z] from left to right as seen from outside, top(x,z): where it ends
function glazing(k, line, y0, top, o = {}) {
  const {
      id = 40,
      mid = 0,
      scale = 1,
      m = WHITE,
      bar = 0.09,
      rails = [],
      deep = 0.1,
      ends = true,
      v0 = 0.03,
    } = o,
    G = room(id, o)
  let s = 0
  for (let i = 0; i < line.length - 1; i++) {
    const [x, z] = line[i],
      [X, Z] = line[i + 1],
      l = hypot(X - x, Z - z),
      a = max(y0, top(x, z)),
      b = max(y0, top(X, Z)),
      u = [(s - mid) * scale, (s + l - mid) * scale]
    const p = [
        [x, y0, z],
        [X, y0, Z],
        [X, b, Z],
        [x, a, z],
      ],
      w = [
        [u[0], v0],
        [u[1], v0],
        [u[1], v0 - 0.03 + (b - y0) * scale],
        [u[0], v0 - 0.03 + (a - y0) * scale],
      ],
      keep = p.map((q, i) => !((i === 3 && a - y0 < 0.01) || (i === 2 && b - y0 < 0.01)))
    k.poly(
      G,
      p.filter((_, i) => keep[i]),
      w.filter((_, i) => keep[i]),
      null,
      [
        [0.5, 0.5],
        [0.5, 0.5],
        [0.5, 0.5],
        [0.5, 0.5],
      ].filter((_, i) => keep[i])
    )
    const d = [(X - x) / l, 0, (Z - z) / l],
      out = [-d[2], 0, d[0]] // the way out of the glass
    k.near(() =>
      k.at([x, 0, z], d, [0, 1, 0], () => {
        if (ends || i) k.box(m, -bar / 2, y0, -0.02, bar / 2, a, deep, 'dub')
        if (ends && i === line.length - 2) k.box(m, l - bar / 2, y0, -0.02, l + bar / 2, b, deep, 'dub')
        for (const y of rails)
          if (y < min(a, b) - 0.05)
            k.box(m, bar / 2, y - bar * 0.4, 0, l - bar / 2, y + bar * 0.4, deep * 0.7, 'lrb')
      })
    )
    s += l
  }
}
// A wall panel between two plan points, upright, with a top that may slope
function panel(k, m, a, b, y0, ya, yb = ya, t = 0) {
  const l = hypot(b[0] - a[0], b[1] - a[1])
  k.at([a[0], 0, a[1]], [(b[0] - a[0]) / l, 0, (b[1] - a[1]) / l], [0, 1, 0], () => {
    k.poly(m, [
      [0, y0, 0],
      [l, y0, 0],
      [l, yb, 0],
      [0, ya, 0],
    ])
    if (t) {
      k.poly(m, [
        [l, y0, 0],
        [l, y0, -t],
        [l, yb, -t],
        [l, yb, 0],
      ])
      k.poly(m, [
        [0, y0, -t],
        [0, y0, 0],
        [0, ya, 0],
        [0, ya, -t],
      ])
      k.poly(m, [
        [l, y0, -t],
        [0, y0, -t],
        [0, ya, -t],
        [l, yb, -t],
      ])
      k.poly(m, [
        [0, ya, 0],
        [l, yb, 0],
        [l, yb, -t],
        [0, ya, -t],
      ])
    }
  })
}
const ring = (r, n, y, z = 0, x = 0, a0 = 0) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = a0 + (i / n) * TAU
    return [x + sin(a) * r, y, z + cos(a) * r]
  })
const round_ = (k, x, y, z, fn) => k.at([x, y, z], [1, 0, 0], [0, 1, 0], fn)
// A leg that tapers both ways, from a to b, thickest in the middle
const spindle = (k, m, a, b, r, n = 6, e = 0.45) => {
  const p = (t) => [0, 1, 2].map((i) => mix(a[i], b[i], t))
  k.keep(() => {
    if (k.far) return k.rod(m, a, b, r * 0.8, 3)
    k.rod(m, a, p(0.45), r * e, n, r)
    k.rod(m, p(0.45), b, r, n, r * e)
  })
}
// A door of one colour with a round light in it
function portal(k, x, z, y0, w = 1.05, h = 2.2, m = ACC) {
  k.box(m, x - w / 2, y0, z - 0.03, x + w / 2, y0 + h, z + 0.05, 'b')
  k.near(() => {
    k.at([x, y0 + h * 0.66, z + 0.05], [1, 0, 0], [0, 0, -1], () =>
      k.lathe(
        (j) => (j ? PANE : CHROME),
        [
          [0.2, 0],
          [0.17, -0.0],
          [0.001, -0.001],
        ].map(([r, y]) => [r, -y]),
        9,
        0.2
      )
    )
    k.box(CHROME, x + w * 0.34, y0 + h * 0.4, z + 0.05, x + w * 0.38, y0 + h * 0.56, z + 0.1, 'b')
  })
}
// Our mark: a sprig of juniper inside an orbit, a moon on the orbit. Middle at the origin, r the half width
export function mark(k, r, m = WHITE, c = ACC, moon = SECOND, t = 0.045) {
  const n = k.far ? 10 : k.level ? 16 : 30,
    tilt = 0.42,
    orb = (a) => {
      const x = cos(a) * r,
        y = sin(a) * r * 0.44
      return [x * cos(tilt) - y * sin(tilt), x * sin(tilt) + y * cos(tilt), sin(a) * r * 0.3]
    }
  k.keep(() =>
    k.tube(
      c,
      Array.from({ length: n }, (_, i) => orb((i / n) * TAU)),
      r * t,
      k.far ? 3 : 5,
      true
    )
  )
  const q = orb(0.55)
  k.at(q, [1, 0, 0], [0, 1, 0], () =>
    k.lathe(
      moon,
      [
        [0.001, -r * 0.13],
        [r * 0.1, -r * 0.08],
        [r * 0.13, 0],
        [r * 0.1, r * 0.08],
        [0.001, r * 0.13],
      ],
      k.far ? 4 : 8,
      3
    )
  )
  // the sprig: a stem in a slow bow, needles in pairs, two berries
  const stem = (f) => [r * (0.1 * sin(f * 2.6) - 0.04), r * (-0.62 + 1.34 * f), 0]
  k.keep(() => k.tube(m, [0, 0.25, 0.5, 0.75, 1].map(stem), r * t * 0.8, k.far ? 3 : 4))
  if (k.far)
    return k.poly(m, [
      [-r * 0.34, -r * 0.2, 0],
      [r * 0.34, -r * 0.2, 0],
      [r * 0.08, r * 0.72, 0],
    ])
  const N = k.level ? 4 : 7
  for (let i = 0; i < N; i++) {
    const f = 0.16 + (0.76 * i) / (N - 1),
      p = stem(f),
      l = r * (0.46 - 0.26 * f)
    for (const s of [-1, 1]) {
      const e = [p[0] + s * l * 0.86, p[1] + l * 0.62, 0],
        w = r * 0.05 * (k.level ? 1.6 : 1),
        d = unit([-(e[1] - p[1]), e[0] - p[0], 0]),
        h = 0.5,
        mid = [0, 1, 2].map((j) => mix(p[j], e[j], h))
      for (const z of [1, -1]) {
        const g = [p, add(mid, d, w), e, add(mid, d, -w)]
        k.poly(m, z > 0 ? g.reverse() : g)
      }
    }
  }
  for (const [f, s] of [
    [0.3, 1],
    [0.46, -1],
  ]) {
    const p = stem(f)
    k.at([p[0] + s * r * 0.1, p[1] - r * 0.02, r * 0.05], [1, 0, 0], [0, 1, 0], () =>
      k.lathe(
        c,
        [
          [0.001, -r * 0.07],
          [r * 0.06, -r * 0.03],
          [r * 0.06, r * 0.03],
          [0.001, r * 0.07],
        ],
        6,
        3
      )
    )
  }
}
// ---- Pavilions of the avenue. Their front lies at z=0, the roofs reach out over the pavement
// Folded roof: a sheet creased like paper, its creases running from front to back, glass under every gable
function folds(k) {
  const n = 6,
    w = 3.3,
    W = (n * w) / 2,
    y0 = 4.0,
    y1 = 6.3,
    z0 = -11,
    z1 = 2.7,
    Y = (x) => {
      const f = ((((x + W) / w) % 1) + 1) % 1
      return mix(y0, y1, 1 - abs(f * 2 - 1))
    },
    lip = (x) => z1 + (0.9 * (Y(x) - y0)) / (y1 - y0)
  shell(
    k,
    (u, v) => {
      const x = -W + u * 2 * W
      return [x, Y(x), mix(lip(x), z0 - 0.5, v)]
    },
    n * 2,
    3,
    { t: 0.2, flat: true, a: 0.2, under: ACC, rim: WHITE }
  )
  const line = Array.from({ length: n * 2 + 1 }, (_, i) => [-W + (i * w) / 2, 0])
  glazing(k, line, 0.1, (x) => min(3.4, Y(x) - 0.2), { id: 41, scale: 0.72, rails: [2.5], mid: 0, bar: 0.1 })
  for (let i = 0; i < n * 2; i++) {
    const a = line[i][0],
      b = line[i + 1][0]
    panel(k, WHITE, [a, 0.02], [b, 0.02], 3.4, Y(a) - 0.18, Y(b) - 0.18)
  }
  for (let i = 0; i <= n; i++) {
    const x = -W + i * w
    for (const s of [-1, 1]) {
      if ((i === 0 && s < 0) || (i === n && s > 0)) continue
      spindle(
        k,
        WHITE,
        [x + (i === 0 ? 0.12 : i === n ? -0.12 : 0), 0.1, 1.9],
        [x + s * w * 0.46, Y(x + s * w * 0.46) - 0.2, 2.2],
        0.085,
        5
      )
    }
  }
  panel(k, WALNUT, [W, 0], [W, z0], -0.3, y0 - 0.1)
  panel(k, WALNUT, [-W, z0], [-W, 0], -0.3, y0 - 0.1)
  k.box(CREAM, -W, -0.3, z0 - 0.02, W, y0 - 0.1, z0, 'fudlr')
  k.box(FLOOR, -W - 0.4, -0.5, z0, W + 0.4, 0.1, 3.6, 'db', 3.2)
  k.light([0, 3.2, 1.4], 0xffd9a0, { h: 0.3, reach: 9, power: 5, halo: 0 })
  k.near(() => {
    for (const x of [-W * 0.5, W * 0.5]) k.light([x, 3.4, 1.2], 0xffd9a0, { h: 0.34, halo: 1.2 })
  })
}
// Four thin vaults on slender stems, their lips thrown forward, coloured inside
function vaults(k) {
  const n = 4,
    w = 5.1,
    W = (n * w) / 2,
    h0 = 2.5,
    h1 = 5.5,
    z0 = -10.5,
    cat = (u) => 1 - (2 * u - 1) ** 2,
    Y = (x) => {
      const f = clamp(((x + W) / w) % 1)
      return h0 + (h1 - h0) * cat(f)
    }
  for (let i = 0; i < n; i++)
    shell(
      k,
      (u, v) => {
        const c = cat(u)
        return [
          -W + (i + u) * w,
          h0 + (h1 - h0) * c + 0.25 * c * (1 - v),
          mix(1.7 + 2.1 * c, z0 - 0.3 - 0.6 * c, v),
        ]
      },
      12,
      2,
      { t: 0.15, flat: true, a: 0.6, under: ACC, rim: WHITE, edges: 'ab' }
    )
  const S = k.far ? 4 : 8
  for (let i = 0; i < n; i++) {
    const line = Array.from({ length: S + 1 }, (_, j) => [-W + (i + j / S) * w, -0.3])
    glazing(
      k,
      line,
      0.1,
      (x) => {
        const f = clamp((x + W - i * w) / w)
        return h0 + (h1 - h0) * cat(f) - 0.14
      },
      { id: 42, scale: 0.78, bar: 0.07, rails: [2.45], mid: 0, h: 0.38 }
    )
  }
  for (let i = 0; i <= n; i++) {
    const x = -W + i * w
    k.at([x, 0, 1.35], [1, 0, 0], [0, 1, 0], () =>
      k.lathe(
        WHITE,
        [
          [0.24, 0.1],
          [0.15, 0.5],
          [0.13, 1.4],
          [0.22, 2.2],
          [0.42, 2.56],
        ],
        8,
        1
      )
    )
    k.near(() =>
      k.at([x, 0, -4.6], [1, 0, 0], [0, 1, 0], () =>
        k.lathe(
          WHITE,
          [
            [0.14, 0.1],
            [0.14, 2.5],
          ],
          6,
          1
        )
      )
    )
  }
  panel(k, SCREEN, [W, -0.3], [W, z0], -0.3, h0)
  panel(k, SCREEN, [-W, z0], [-W, -0.3], -0.3, h0)
  k.box(CREAM, -W, -0.3, z0 - 0.02, W, h0 + 0.3, z0, 'fudlr')
  k.box(FLOOR, -W - 0.4, -0.5, z0, W + 0.4, 0.1, 3.4, 'db', 3.2)
  for (const x of [-W / 2, W / 2])
    k.light([x, 4.0, 1.0], 0xffd9a0, { h: 0.32, reach: 9, power: 4, halo: 1.1 })
}
// Round hall under a scalloped dish, fins all round, a spire with a starburst
function rotunda(k) {
  const Zc = -8.6,
    r = 7.4,
    n = k.far ? 12 : 24,
    R = 10.4
  round_(k, 0, 0, Zc, () => {
    k.lathe(
      FLOOR,
      [
        [R + 0.2, -0.5],
        [R + 0.2, 0.02],
        [R - 0.5, 0.1],
        [0.01, 0.1],
      ],
      n,
      0.4
    )
    const g = ring(r, n, 0).map((p) => [p[0], p[2]])
    glazing(k, g, 0.1, () => 3.5, { id: 40, ends: false, bar: 0.08, rails: [2.5], scale: 0.72, h: 0.36 })
    k.lathe(
      WHITE,
      [
        [r + 0.02, 3.45],
        [r + 0.02, 4.0],
      ],
      n,
      0.6
    )
    // the dish: from the neck out to a rim that swings up between the fins
    const rows = (y, q) =>
      [
        [r - 0.3, 3.9],
        [r + 1.2, 4.02],
        [R * 0.92, 4.55],
        [R, 4.95],
      ].map(([a, b], j) =>
        Array.from({ length: n * 2 + 1 }, (_, i) => {
          const f = (i / (n * 2)) * TAU,
            s = j > 1 ? (i % 2 ? 0.0 : 0.3) * (j - 1) * 0.6 : 0
          return [sin(f) * (a + s * 0.8), b + s * 0.5 + y, cos(f) * (a + s * 0.8)]
        })
      )
    k.round(0.5, () => {
      k.loft(ACC, rows(0))
      k.loft(SHELL, [
        ...rows(0.18).reverse(),
        ring(4.6, n * 2, 5.35),
        ring(2.0, n * 2, 5.7),
        ring(1.7, n * 2, 6.6),
      ])
    })
    k.round(0.4, () => k.loft(WHITE, [rows(0)[3], rows(0.18)[3]]))
    k.lathe(
      PANE,
      [
        [1.7, 6.6],
        [1.55, 7.2],
        [1.0, 7.75],
        [0.001, 7.95],
      ],
      12,
      1
    )
    for (let i = 0; i < n / 2; i++) {
      const a = ((i + 0.5) / (n / 2)) * TAU
      k.at([0, 0, 0], [cos(a), 0, -sin(a)], [0, 1, 0], () => {
        const p = [
          [r + 0.1, 0.1],
          [r + 1.5, 0.1],
          [r + 0.7, 2.4],
          [r + 1.7, 4.3],
          [r + 0.1, 4.0],
        ]
        for (const s of [1, -1])
          k.poly(
            WHITE,
            (s > 0 ? p : [...p].reverse()).map(([x, y]) => [s * 0.06 * 1, y, x])
          )
        if (!k.level)
          for (let j = 1; j < 4; j++) {
            const [a_, b] = p[j - 0],
              [c, d] = p[j - 1]
            k.poly(WHITE, [
              [-0.06, d, c],
              [0.06, d, c],
              [0.06, b, a_],
              [-0.06, b, a_],
            ])
          }
      })
    }
    k.keep(() => k.rod(CHROME, [0, 7.9, 0], [0, 11.6, 0], 0.07, 4, 0.02))
    burst(k, 0, 10.6, 0, 1.15, ACC)
    k.light([0, 3.3, 0], 0xffd9a0, { h: 0.36, reach: 12, power: 5, halo: 0 })
  })
  k.near(() => portal(k, 0, Zc + r + 0.08, 0.1, 2.2, 2.4))
}
// Starburst: rays with a ball at the end of every other one
function burst(k, x, y, z, r, m, n = 12) {
  if (k.far) n = 5
  k.at([x, y, z], [1, 0, 0], [0, 1, 0], () => {
    const r_ = dice(5)
    for (let i = 0; i < n; i++) {
      const e = 1 - (2 * (i + 0.5)) / n,
        a = i * 2.4,
        q = sqrt(1 - e * e),
        d = [cos(a) * q, e, sin(a) * q],
        l = r * (i % 2 ? 1 : 0.72)
      k.keep(() =>
        k.rod(
          CHROME,
          [0, 0, 0],
          d.map((v) => v * l),
          0.022,
          3,
          0.012
        )
      )
      if (!k.far && i % 2)
        k.at(
          d.map((v) => v * l),
          [1, 0, 0],
          [0, 1, 0],
          () =>
            k.lathe(
              m,
              [
                [0.001, -0.09],
                [0.09, 0],
                [0.001, 0.09],
              ],
              6,
              3
            )
        )
    }
    k.lathe(
      m,
      [
        [0.001, -0.2],
        [0.17, -0.1],
        [0.17, 0.1],
        [0.001, 0.2],
      ],
      7,
      3
    )
  })
}
// Glass dome on a low white ring, a canopy like a leaf before the door. A garden stands inside
function dome(k) {
  const Zc = -9,
    R = 7.6,
    n = k.far ? 9 : 18,
    yb = 1.7
  round_(k, 0, 0, Zc, () => {
    k.lathe(
      FLOOR,
      [
        [R + 2.7, -0.5],
        [R + 2.7, 0.02],
        [R + 2.4, 0.1],
        [0.01, 0.1],
      ],
      n * 2,
      0.4
    )
    k.lathe(
      (j) => (j === 1 ? ACC : WHITE),
      [
        [R + 1.25, 0.1],
        [R + 1.25, 1.15],
        [R + 1.25, 1.42],
        [R + 0.6, yb],
        [R - 0.1, yb],
      ],
      n * 2,
      0.5
    )
    // triangles between white ribs
    const J = 4,
      P = (j, i) => {
        const e = (((j / J) * PI) / 2) * 0.98,
          a = ((i + (j & 1) * 0.5) / n) * TAU
        return [sin(a) * cos(e) * R, yb + sin(e) * R * 0.86, cos(a) * cos(e) * R]
      },
      t = 0.055,
      bar = (a, b) => k.keep(() => k.rod(WHITE, a, b, t, 3))
    for (let j = 0; j < J; j++)
      for (let i = 0; i < n; i++) {
        const odd = j & 1,
          a = P(j, i),
          b = P(j, i + 1),
          c = P(j + 1, i + (odd ? 1 : 0)),
          d = P(j + 1, i + (odd ? 0 : -1))
        k.poly(PANE, [a, b, c])
        k.poly(PANE, [a, c, d])
        if (!k.far) {
          bar(a, b)
          bar(a, c)
          bar(a, d)
        }
      }
    k.at([0, yb + R * 0.86, 0], [1, 0, 0], [0, 1, 0], () =>
      k.lathe(
        ACC,
        [
          [0.8, -0.12],
          [0.55, 0.1],
          [0.001, 0.2],
        ],
        9,
        1
      )
    )
    k.keep(() => k.rod(CHROME, [0, yb + R * 0.86, 0], [0, yb + R * 0.86 + 2.6, 0], 0.05, 3, 0.015))
  })
  // the leaf: a hypar thrown forward on two legs
  shell(
    k,
    (u, v) => {
      const a = u * 2 - 1
      return [
        a * (3.5 - 2.2 * v),
        3.1 + 1.0 * v * v + 0.55 * a * a * (1 - v * 0.6),
        1.9 - v * -1.9 - (1 - v) * 3.3,
      ]
    },
    10,
    4,
    { t: 0.13, flat: true, a: 0.5, top: SHELL, under: ACC, rim: WHITE }
  )
  for (const s of [-1, 1]) spindle(k, WHITE, [s * 1.9, 0.1, 1.6], [s * 1.0, 3.6, 1.9], 0.09, 5)
  k.near(() => portal(k, 0, Zc + R + 1.28, 0.1, 1.9, 2.2, PANE))
  k.light([0, 2.9, 1], 0xffd9a0, { h: 0.3, reach: 7, power: 5, halo: 1.2 })
}
// The great leaf: one sheet bent both ways, two points in the air, two on the ground
function sail(k) {
  const A = [-9.6, 0.35, -6.6],
    B = [9.6, 0.35, -6.6],
    F = [0, 9.2, 3.4],
    K = [0, 8.2, -15.5],
    P = (u, v) =>
      [0, 1, 2].map((i) => (1 - u) * (1 - v) * A[i] + u * (1 - v) * F[i] + u * v * B[i] + (1 - u) * v * K[i]),
    n = k.far ? 4 : 8
  shell(k, P, n, n, { t: 0.2, flat: true, a: 0.6, under: CREAM, rim: WHITE })
  const E = (a, b, s) =>
      Array.from({ length: n + 1 }, (_, i) => {
        const t = i / n,
          p = [0, 1, 2].map((j) => mix(a[j], b[j], t))
        return p
      }),
    top = (a, b) => (x, z) => {
      const t = clamp((x - a[0]) / (b[0] - a[0]))
      return mix(a[1], b[1], t) - 0.12
    }
  // glass a little behind the edge, on both sides of the front point
  const f = [0, 6.9, 0.3],
    a = [-7.5, 1.0, -6.0],
    b = [7.5, 1.0, -6.0],
    G = (p, q) => Array.from({ length: 7 }, (_, i) => [mix(p[0], q[0], i / 6), mix(p[2], q[2], i / 6)]),
    roof = (x, z) => {
      let u = 0.5,
        v = 0.5
      for (let i = 0; i < 5; i++) {
        const d = P(u, v),
          e = [x - d[0], z - d[2]],
          pu = sub(P(u + 0.01, v), d),
          pv = sub(P(u, v + 0.01), d),
          D = pu[0] * pv[2] - pu[2] * pv[0]
        u += ((e[0] * pv[2] - e[1] * pv[0]) / D) * 0.01
        v += ((pu[0] * e[1] - pu[2] * e[0]) / D) * 0.01
      }
      return P(u, v)[1] - 0.2
    }
  glazing(k, G(a, f), 0.1, roof, { id: 43, scale: 0.6, bar: 0.1, rails: [2.5], h: 0.34, w: 3 })
  glazing(k, G(f, b), 0.1, roof, { id: 43, scale: 0.6, bar: 0.1, rails: [2.5], h: 0.34, w: 3 })
  const back = [0, 0, -13]
  glazing(
    k,
    [
      [7.5, -6.6],
      [0, -13],
    ],
    0.1,
    roof,
    { id: 43, scale: 0.6, bar: 0.1, w: 3 }
  )
  glazing(
    k,
    [
      [0, -13],
      [-7.5, -6.6],
    ],
    0.1,
    roof,
    { id: 43, scale: 0.6, bar: 0.1, w: 3 }
  )
  for (const s of [-1, 1])
    k.at([s * 9.5, 0, -6.6], [1, 0, 0], [0, 1, 0], () =>
      k.lathe(
        FIELD,
        [
          [1.7, -0.4],
          [1.3, 0.5],
          [0.7, 0.75],
          [0.001, 0.8],
        ],
        8,
        0.9
      )
    )
  k.poly(FLOOR, [
    [-10.6, 0.1, -6.6],
    [0, 0.1, 4.2],
    [10.6, 0.1, -6.6],
    [0, 0.1, -15],
  ])
  k.near(() => portal(k, 0, 0.9, 0.1, 2.0, 2.4))
  k.light([0, 4.6, 1.4], 0xffd9a0, { h: 0.3, reach: 10, power: 6, halo: 1.4 })
}
// Drive-in: a boomerang on slanted fins, a round glass counter under it, thin lines of neon along its edge
function drivein(k) {
  const n = k.far ? 6 : 16,
    half = 11.2,
    mid = (u) => {
      const a = u * 2 - 1
      return [a * half, -1.2 + 4.2 * (1 - a * a) * 0 + 3.6 * (1 - a * a) - 3.0]
    },
    wide = (u) => {
      const a = abs(u * 2 - 1)
      return mix(3.5, 1.15, a ** 1.5)
    }
  const P = (u, v) => {
    const [x, z] = mid(u),
      a = u * 2 - 1,
      w = wide(u)
    return [x, 4.35 + 0.95 * a * a + (v < 0.5 ? 1 : 0) * 0 + (1 - v) * 0.95, z + (1 - v * 2) * w]
  }
  shell(k, P, n, 2, { t: 0.34, flat: true, a: 0.35, top: PEBBLE, under: ACC, rim: WHITE })
  if (!k.far)
    for (const e of [0, 1])
      k.tube(
        neon(e ? 0xff9a4a : 0x78e6dc),
        Array.from({ length: n + 1 }, (_, i) => {
          const p = P(i / n, e)
          return [p[0], p[1] - 0.17, p[2] + (e ? -0.05 : 0.05)]
        }),
        0.035,
        4
      )
  // fins
  for (const x of [-7.6, 7.6]) {
    const s = x > 0 ? 1 : -1,
      u = (x / half + 1) / 2,
      [, z] = mid(u),
      y = P(u, 0.5)[1] - 0.3,
      p = [
        [x, 0.05, z - 1.5],
        [x, 0.05, z + 0.5],
        [x, y, z + 1.5],
        [x, y, z - 1.9],
      ]
    for (const e of [1, -1])
      k.poly(
        WALNUT,
        (e * s > 0 ? p : [...p].reverse()).map((q) => [q[0] + e * s * 0.13, q[1], q[2]])
      )
    for (const [i, j] of [
      [1, 2],
      [3, 0],
    ]) {
      const a = p[i],
        b = p[j]
      k.poly(WHITE, [
        [x - 0.13, a[1], a[2]],
        [x + 0.13, a[1], a[2]],
        [x + 0.13, b[1], b[2]],
        [x - 0.13, b[1], b[2]],
      ])
    }
  }
  // counter
  const Zc = -2.6,
    r = 3.4,
    N = k.far ? 8 : 18
  round_(k, 0, 0, Zc, () => {
    k.lathe(
      (j) => (j ? CHROME : ACC),
      [
        [r + 0.12, 0.08],
        [r + 0.12, 1.0],
        [r + 0.16, 1.06],
        [r - 0.1, 1.08],
      ],
      N,
      0.5
    )
    glazing(
      k,
      ring(r, N, 0).map((p) => [p[0], p[2]]),
      1.05,
      () => 4.9,
      { id: 7, w: 1, scale: 0.9, ends: false, bar: 0.05, h: 0.3 }
    )
    k.near(() => {
      for (let i = 0; i < 6; i++) {
        const a = (i - 2.5) * 0.42
        k.at([sin(a) * (r + 0.75), 0.08, cos(a) * (r + 0.75)], [1, 0, 0], [0, 1, 0], () =>
          k.lathe(
            (j) => (j > 1 ? ACC : CHROME),
            [
              [0.2, 0],
              [0.04, 0.05],
              [0.04, 0.66],
              [0.2, 0.7],
              [0.2, 0.8],
              [0.001, 0.84],
            ],
            8,
            0.6
          )
        )
      }
    })
  })
  k.box(CREAM, -3.4, -0.3, -9.2, 3.4, 3.6, -4.6, 'fd')
  k.box(PEBBLE, -3.7, 3.6, -9.4, 3.7, 3.8, -4.5, 'd')
  k.poly(SCREEN, [
    [3.41, 0.2, -4.8],
    [3.41, 0.2, -9.0],
    [3.41, 3.4, -9.0],
    [3.41, 3.4, -4.8],
  ])
  k.poly(SCREEN, [
    [-3.41, 0.2, -9.0],
    [-3.41, 0.2, -4.8],
    [-3.41, 3.4, -4.8],
    [-3.41, 3.4, -9.0],
  ])
  k.box(FLOOR, -half, -0.5, -9.2, half, 0.08, 4.2, 'db', 3.2)
  // the mast that goes through the roof, name in script
  k.at([5.2, 0, -1.6], [1, 0, 0], [0, 1, 0], () => {
    k.keep(() => {
      k.bar(WHITE, [-0.45, 0, 0], [-0.1, 10.8, 0], 0.16, 0.3)
      k.bar(WHITE, [0.45, 0, 0], [0.1, 10.8, 0], 0.16, 0.3)
    })
    burst(k, 0, 11.2, 0, 1.1, ACC)
    for (const s of [1, -1])
      k.at([0, 8.1, 0], [s, 0, 0], [0, 1, 0], () => {
        const p = [
          [-3.3, -0.75],
          [2.7, -1.0],
          [3.4, 0.15],
          [2.5, 0.95],
          [-2.9, 0.75],
        ]
        k.poly(
          ACC,
          p.map(([x, y]) => [x, y, 0.2])
        )
        if (s > 0)
          for (let i = 0; i < 5; i++) {
            const a = p[i],
              b = p[(i + 1) % 5]
            k.poly(WHITE, [
              [a[0], a[1], -0.2],
              [b[0], b[1], -0.2],
              [b[0], b[1], 0.2],
              [a[0], a[1], 0.2],
            ])
          }
        const g = TOOLS.script('Perijove')
        if (k.far) return
        for (const l of g.lines)
          k.tube(
            neon(0xffe2b0),
            l.map((q) => [(q[0] - g.w / 2) * 1.35, q[1] * 1.35 - 0.38, 0.26]),
            0.045,
            4
          )
      })
  })
  for (const x of [-6, 0, 6]) k.light([x, 4.4, 1.2], 0xffd9a0, { h: 0.3, reach: 8, power: 5, halo: 1.1 })
}
// Market under five square parasols of thin concrete, each on one stem
function parasols(k) {
  const s = 4.3,
    at = [
      [-8.6, -1.4, 4.2],
      [-4.3, -3.4, 5.0],
      [0, -1.4, 4.2],
      [4.3, -3.4, 5.0],
      [8.6, -1.4, 4.2],
    ]
  at.forEach(([x, z, h], i) => {
    round_(k, x, 0, z, () => {
      const H = (a, b) => h - 1.15 * (1 - max(abs(a), abs(b))) ** 1.6 * 1.0,
        n = k.far ? 2 : 6
      shell(
        k,
        (u, v) => {
          const a = u * 2 - 1,
            b = 1 - 2 * v
          return [a * s * 0.49, H(a, b) + 0.12, b * s * 0.49]
        },
        n,
        n,
        { t: 0.12, flat: true, a: 0.45, under: i % 2 ? ACC : SHELL, rim: WHITE }
      )
      k.keep(() =>
        k.lathe(
          SHELL,
          [
            [0.26, 0.1],
            [0.12, 0.6],
            [0.1, 2.2],
            [0.22, h - 1.35],
            [0.62, h - 1.0],
          ],
          k.far ? 4 : 8,
          1
        )
      )
      k.near(() => {
        k.lathe(
          (j) => (j === 2 ? FLOOR : CHROME),
          [
            [0.95, 0.92],
            [1.0, 0.95],
            [1.0, 1.0],
            [0.2, 1.01],
          ],
          12,
          0.4
        )
        for (let j = 0; j < 4; j++) {
          const a = (j / 4) * TAU + 0.6
          k.at([sin(a) * 1.45, 0.1, cos(a) * 1.45], [1, 0, 0], [0, 1, 0], () =>
            k.lathe(
              (j) => (j > 1 ? ACC : CHROME),
              [
                [0.2, 0],
                [0.04, 0.04],
                [0.04, 0.62],
                [0.22, 0.66],
                [0.2, 0.74],
                [0.001, 0.76],
              ],
              7,
              0.6
            )
          )
        }
      })
    })
  })
  glazing(
    k,
    [
      [-10.4, -6.2],
      [-5.2, -6.2],
      [0, -6.2],
      [5.2, -6.2],
      [10.4, -6.2],
    ],
    0.1,
    () => 3.2,
    { id: 44, rails: [2.4], scale: 0.85 }
  )
  k.box(CREAM, -10.4, -0.3, -11, 10.4, 3.2, -6.22, 'fd')
  k.box(PEBBLE, -10.8, 3.2, -11.3, 10.8, 3.45, -5.4, '')
  panel(k, SCREEN, [10.41, -6.3], [10.41, -11], 0.1, 3.1)
  panel(k, SCREEN, [-10.41, -11], [-10.41, -6.3], 0.1, 3.1)
  k.box(FLOOR, -11, -0.5, -11, 11, 0.1, 2.4, 'db', 3.2)
  for (const [x, z, h] of at)
    k.light([x, h - 1.2, z + 1], 0xffd9a0, { h: 0.33, reach: 6, power: 2.6, halo: 0.8 })
}
// ---- Landmarks
// Needle: three pairs of legs that lean together, a saucer on top. The saucer's own model turns (needletop)
function needle(k) {
  const H = 40,
    r = (f) => 1.25 + 4.7 * (1 - f) ** 2.3 + 1.9 * smooth(0.78, 1, f),
    n = k.far ? 4 : 12
  for (let j = 0; j < 3; j++)
    for (const s of [-1, 1]) {
      const p = []
      for (let i = 0; i <= n; i++) {
        const f = i / n,
          a = (j / 3) * TAU + s * (0.42 - 0.22 * f + 0.16 * smooth(0.78, 1, f)),
          R = r(f)
        p.push([sin(a) * R, f * H, cos(a) * R])
      }
      const w = (f) => 0.34 - 0.12 * f,
        rows = p.map((q, i) => {
          const f = i / n,
            a = (j / 3) * TAU + s * 0.3,
            u = [sin(a), 0, cos(a)],
            t = [u[2], 0, -u[0]],
            W = w(f)
          return [
            [1, 1],
            [-1, 1],
            [-1, -1],
            [1, -1],
            [1, 1],
          ].map(([x, y]) => add(add(q, u, x * W * 1.5), t, y * W * 0.7))
        })
      k.keep(() => skin(k, WHITE, rows, 0.3))
    }
  for (const f of [0.12, 0.32, 0.52, 0.7, 0.84]) {
    const R = r(f) * 0.86
    k.keep(() =>
      k.at([0, f * H, 0], [1, 0, 0], [0, 1, 0], () =>
        k.lathe(
          (j) => (j ? ACC : WHITE),
          [
            [R * 0.72, 0],
            [R, 0.02],
            [R, 0.34],
            [R * 0.72, 0.36],
          ],
          k.far ? 6 : 12,
          0.5
        )
      )
    )
  }
  k.keep(() => k.rod(PANE, [0, 0, 0], [0, H, 0], 0.85, k.far ? 4 : 10))
  k.lathe(
    FIELD,
    [
      [7.2, -0.6],
      [6.6, 0.5],
      [6.2, 0.7],
      [0.01, 0.7],
    ],
    k.far ? 7 : 18,
    0.6
  )
  k.lathe(
    SHELL,
    [
      [1.4, H - 2.2],
      [3.2, H - 0.4],
      [3.4, H],
    ],
    k.far ? 8 : 18,
    0.6
  )
}
function needletop(k) {
  // stands at the needle's own place, turns about its axis
  const n = k.far ? 12 : 36,
    r = 9.2,
    y = 40
  k.lathe(
    (j) => [SHELL, SHELL, ACC, PANE, SHELL, SHELL, SHELL, SECOND, SHELL][j],
    [
      [3.2, y],
      [6.6, y + 0.9],
      [r, y + 2.0],
      [r + 0.12, y + 2.25],
      [r - 1.1, y + 3.7],
      [r - 0.3, y + 3.95],
      [r - 1.6, y + 4.35],
      [3.4, y + 5.3],
      [3.1, y + 6.0],
      [1.0, y + 6.5],
    ],
    n,
    0.6
  )
  k.near(() => {
    for (let i = 0; i < n / 2; i++) {
      const a = (i / (n / 2)) * TAU
      k.rod(
        WHITE,
        [sin(a) * (r + 0.14), y + 2.25, cos(a) * (r + 0.14)],
        [sin(a) * (r - 1.02), y + 3.72, cos(a) * (r - 1.02)],
        0.06,
        3
      )
    }
  })
  k.keep(() => k.rod(CHROME, [0, y + 6.4, 0], [0, y + 15, 0], 0.16, 4, 0.03))
  k.at([0, y + 9.4, 0], [1, 0, 0], [0, 1, 0], () => mark(k, 1.9, WHITE, ACC, SECOND, 0.06))
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU
    k.light([sin(a) * (r + 0.2), y + 2.1, cos(a) * (r + 0.2)], 0xffe0a8, { h: 0.36, halo: 2.0 })
  }
}
// Water: a drop on three legs
function drop(k) {
  const n = k.far ? 9 : 26,
    L = [
      [0.02, 11.2],
      [1.3, 11.6],
      [2.7, 12.9],
      [3.55, 14.8],
      [3.6, 16.6],
      [3.05, 18.5],
      [2.2, 20.2],
      [1.35, 21.9],
      [0.65, 23.6],
      [0.18, 25.2],
      [0.02, 26.0],
    ]
  k.lathe((j) => (j === 4 || j === 0 ? ACC : SHELL), L, n, 0.9)
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + PI / 3,
      m = k.far ? 2 : 7,
      p = []
    for (let j = 0; j <= m; j++) {
      const f = j / m,
        R = mix(6.0, 2.6, f) - 1.5 * sin(f * PI) * 0.9
      p.push([sin(a) * R, f * 14.2 - 0.3, cos(a) * R])
    }
    k.keep(() =>
      skin(
        k,
        WHITE,
        p.map((q, j) => {
          const u = [sin(a), 0, cos(a)],
            t = [u[2], 0, -u[0]],
            W = mix(0.34, 0.2, abs((j / m) * 2 - 1))
          return [
            [1, 1],
            [-1, 1],
            [-1, -1],
            [1, -1],
            [1, 1],
          ].map(([x, y]) => add(add(q, u, x * W * 1.6), t, y * W * 0.8))
        }),
        0.3
      )
    )
  }
  k.keep(() => k.rod(WHITE, [0, 0, 0], [0, 11.4, 0], 0.3, k.far ? 3 : 8))
  for (const s of [1])
    k.at([0, 16.2, 3.72], [1, 0, 0], [0, 1, 0], () =>
      k.near(() => mark(k, 1.7, WHITE, mat(PLAIN, SUN, { g: 0.4 }), WHITE, 0.05))
    )
  k.light([0, 11, 0], 0xffd9a0, { h: 0.36, reach: 9, power: 5, halo: 1.4 })
}
// Tall sign of the avenue: two legs that taper to their feet, the mark in the sky, boards set at angles
function tallsign(k) {
  for (const s of [-1, 1])
    k.keep(() => {
      const a = [s * 2.5, -0.3, 0],
        b = [s * 0.75, 15.5, 0]
      k.bar(WHITE, a, [mix(a[0], b[0], 0.5), 7.6, 0], 0.2, 0.34)
      k.bar(WHITE, [mix(a[0], b[0], 0.5), 7.6, 0], b, 0.3, 0.4)
      k.near(() =>
        k.at([s * 2.5, 0, 0], [1, 0, 0], [0, 1, 0], () =>
          k.lathe(
            FIELD,
            [
              [0.7, -0.3],
              [0.6, 0.35],
              [0.001, 0.4],
            ],
            7,
            0.6
          )
        )
      )
    })
  k.at([0, 14.2, 0], [1, 0, 0], [0, 1, 0], () => mark(k, 2.9, WHITE, ACC, mat(PLAIN, SUN, { g: 0.5 }), 0.045))
  for (const s of [1, -1])
    k.at([0, 8.9, 0], [s, 0, 0], [0, 1, 0], () => {
      const p = [
        [-4.3, -0.95],
        [3.5, -1.35],
        [4.7, 0.35],
        [3.4, 1.25],
        [-3.7, 1.05],
      ]
      k.poly(
        SECOND,
        p.map(([x, y]) => [x, y, 0.24])
      )
      if (s > 0)
        for (let i = 0; i < 5; i++) {
          const a = p[i],
            b = p[(i + 1) % 5]
          k.poly(WHITE, [
            [a[0], a[1], -0.24],
            [b[0], b[1], -0.24],
            [b[0], b[1], 0.24],
            [a[0], a[1], 0.24],
          ])
        }
      if (!k.far) {
        const g = TOOLS.script('Juniper')
        for (const l of g.lines)
          k.tube(
            WHITE,
            l.map((q) => [(q[0] - g.w / 2) * 1.95 - 0.2, q[1] * 1.95 - 0.55, 0.3]),
            0.085,
            4
          )
      }
    })
  for (const s of [1, -1])
    k.at([0, 6.5, 0], [s, 0, 0], [0, 1, 0], () => {
      const p = [
        [-2.3, -0.5],
        [2.6, -0.38],
        [2.3, 0.52],
        [-2.6, 0.4],
      ]
      k.poly(
        ACC,
        p.map(([x, y]) => [x, y, 0.2])
      )
      if (s > 0)
        for (let i = 0; i < 4; i++) {
          const a = p[i],
            b = p[(i + 1) % 4]
          k.poly(WHITE, [
            [a[0], a[1], -0.2],
            [b[0], b[1], -0.2],
            [b[0], b[1], 0.2],
            [a[0], a[1], 0.2],
          ])
        }
      if (!k.far) cutout(k, TOOLS.letters('HEIGHTS', { wide: 1.1 }), 0, -0.26, 0.52, 0.23, 0, 0.17, WHITE)
    })
  for (const [x, y, r] of [
    [-3.0, 4.7, 0.62],
    [-1.9, 3.9, 0.5],
    [2.9, 4.4, 0.56],
  ])
    k.near(() => {
      k.keep(() => k.rod(CHROME, [x * 0.62, y, 0], [x, y, 0], 0.04, 3))
      for (const s of [1, -1])
        k.poly(
          x > 0 ? ACC : mat(PLAIN, SUN, { g: 0.45 }),
          (s > 0
            ? [
                [0, -r],
                [r, 0],
                [0, r],
                [-r, 0],
              ]
            : [
                [0, -r],
                [-r, 0],
                [0, r],
                [r, 0],
              ]
          ).map(([a, b]) => [x + a, y + b, s * 0.06])
        )
    })
  k.light([0, 9, 0.8], 0xffe0b0, { h: 0.32, reach: 7, power: 3, halo: 1.0 })
}
// The arch over the finish: a parabola as thin as a hull allows, for up there everything weighs less. Between its legs a slim wing
// carries the six start lamps of the game: 3.23, 4.05 and 4.86 m from the middle, 6.67 m up, 1 m in front
function arch(k) {
  const half = 11.2,
    H = 14.5,
    n = k.far ? 8 : 22,
    rows = []
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * 2 - 1,
      x = t * half,
      y = H * (1 - t * t) - 0.3 - (1.2 * max(0, abs(t) - 0.96)) / 0.04,
      d = unit([1, (-2 * t * H) / half, 0]),
      up = [-d[1], d[0], 0],
      w = mix(0.42, 1.15, abs(t) ** 1.4),
      h = mix(0.26, 0.62, abs(t) ** 1.4)
    rows.push(
      [
        [0, w],
        [h, 0],
        [0, -w],
        [-h, 0],
        [0, w],
      ].map(([a, b]) => [x + up[0] * a, y + up[1] * a, b])
    )
  }
  k.keep(() => skin(k, WHITE, rows, 0.25))
  k.at([0, H - 2.7, 0], [1, 0, 0], [0, 1, 0], () => {
    mark(k, 2.15, WHITE, ACC, SECOND, 0.05)
    k.near(() => k.rod(CHROME, [0, 1.6, 0], [0, 2.3, 0], 0.05, 3))
  })
  const L = 7.7,
    m = k.far ? 2 : 10,
    wing = []
  for (let i = 0; i <= m; i++) {
    const x = mix(-L, L, i / m),
      y = 7.05 + 0.55 * (abs(x) / L) ** 1.7,
      w = mix(0.62, 0.34, abs(x) / L)
    wing.push(
      [
        [-w, 0],
        [-w * 0.2, -0.13],
        [w, -0.02],
        [w, 0.1],
        [-w * 0.2, 0.2],
        [-w, 0],
      ].map(([z, b]) => [x, y + b, z])
    )
  }
  k.keep(() => skin(k, (j) => SHELL, wing, 0.3))
  k.near(() => {
    for (const s of [1, -1])
      for (let i = 0; i < m; i++) {
        const a = wing[i],
          b = wing[i + 1],
          z = s * 0.012,
          q =
            s > 0
              ? [
                  [a[2], 0],
                  [b[2], 0],
                  [b[3], 0],
                  [a[3], 0],
                ]
              : [
                  [b[0], -0.05],
                  [a[0], -0.05],
                  [a[0], 0.05],
                  [b[0], 0.05],
                ]
        k.poly(
          ACC,
          q.map(([p, y]) => [p[0], p[1] + y, p[2] + z])
        )
      }
  })
  for (const s of [1, -1])
    for (const e of [-1, 1]) {
      k.at([0, 0, 0], [s, 0, 0], [0, 1, 0], () => {
        k.box(WHITE, e * 4.05 - 1.32, 6.44, 0.62, e * 4.05 + 1.32, 6.9, 0.9, '')
        k.near(() => {
          for (const x of [-0.9, 0.9])
            k.keep(() => k.rod(CHROME, [e * 4.05 + x, 6.88, 0.76], [e * 4.05 + x, 7.15, 0.2], 0.035, 3))
        })
      })
    }
}
// Water in the air: a bowl of stone and terrazzo, the jets themselves are drops (juniper-life.js)
function fountain(k) {
  const n = k.far ? 9 : 28
  k.lathe(
    (j) => (j < 2 ? FIELD : j < 4 ? FLOOR : WHITE),
    [
      [3.75, -0.5],
      [3.7, 0.4],
      [3.85, 0.44],
      [3.85, 0.56],
      [3.45, 0.56],
      [3.42, 0.36],
    ],
    n,
    0.4
  )
  const w = ring(3.44, n, 0.4).slice(0, -1)
  for (let i = 0; i < n; i++) k.poly(WATER, [[0, 0.4, 0], w[i], w[(i + 1) % n]])
  k.lathe(
    (j) => (j === 3 ? ACC : SHELL),
    [
      [0.55, 0.3],
      [0.22, 0.7],
      [0.18, 1.1],
      [1.25, 1.42],
      [1.32, 1.52],
      [1.2, 1.52],
      [0.001, 1.44],
    ],
    k.far ? 6 : 18,
    0.6
  )
}
// Advertising from the town's own firms, on a board with corners like nobody's before
function ad(k, sign, ground, ink, art, line) {
  const p = [
      [-3.5, -1.15],
      [3.1, -1.4],
      [3.7, 0.95],
      [-3.1, 1.35],
    ],
    G = mat(PLAIN, ground, { g: 0.4 }),
    I = (hex) => mat(PLAIN, hex, { g: 0.4 })
  for (const x of [-2.1, 2.1])
    k.keep(() => {
      k.bar(WHITE, [x * 1.12, -0.6, -0.45], [x * 0.9, 3.6, -0.12], 0.13, 0.18)
      k.near(() => k.rod(WHITE, [x * 1.12, -0.6, -1.6], [x * 0.95, 2.6, -0.2], 0.06, 4))
    })
  k.at([0, 3.05, 0], [1, 0, 0], [0, 1, 0], () => {
    k.poly(
      G,
      p.map(([x, y]) => [x, y, 0.1])
    )
    k.poly(
      WHITE,
      [...p].reverse().map(([x, y]) => [x, y, -0.1])
    )
    for (let i = 0; i < 4; i++) {
      const a = p[i],
        b = p[(i + 1) % 4]
      k.poly(WHITE, [
        [a[0], a[1], -0.1],
        [b[0], b[1], -0.1],
        [b[0], b[1], 0.1],
        [a[0], a[1], 0.1],
      ])
    }
    if (k.far) return
    TOOLS.board(k, sign, line[0], line[1], line[2], line[3], 0.115, ground, ink, { cut: 1 })
    art(I)
  })
}
const disc = (k, m, x, y, r, z = 0.12, n = 20) =>
  k.poly(
    m,
    Array.from({ length: n }, (_, i) => [x + cos((i / n) * TAU) * r, y + sin((i / n) * TAU) * r, z])
  )
const ads = {
  // a drop of oil with a small moon in it
  adoil: (k) =>
    ad(
      k,
      'gas',
      0xe7dfcc,
      0x9a4630,
      (I) => {
        const q = []
        for (let i = 0; i < 18; i++) {
          const a = (i / 18) * TAU,
            r = 0.62
          q.push([-2.15 + sin(a) * r, -0.18 - cos(a) * r + (cos(a) < 0 ? (-cos(a)) ** 3 * 0.62 : 0), 0.12])
        }
        k.poly(I(0x9a4630), q)
        disc(k, I(0xe7dfcc), -2.15, -0.24, 0.26, 0.13, 14)
      },
      [0.75, -0.05, 4.0, 1.0]
    ),
  // a bottle against a pale blue moon
  admilk: (k) =>
    ad(
      k,
      'milk',
      0x86adbf,
      0xf3ecdc,
      (I) => {
        disc(k, I(0xdfe6e2), -2.2, 0.0, 0.92, 0.12, 24)
        k.poly(I(0xf6f1e4), [
          [-2.55, -0.85, 0.13],
          [-1.85, -0.85, 0.13],
          [-1.85, 0.12, 0.13],
          [-2.05, 0.42, 0.13],
          [-2.05, 0.78, 0.13],
          [-2.35, 0.78, 0.13],
          [-2.35, 0.42, 0.13],
          [-2.55, 0.12, 0.13],
        ])
        k.poly(I(0xc5622b), [
          [-2.38, 0.72, 0.14],
          [-2.02, 0.72, 0.14],
          [-2.02, 0.86, 0.14],
          [-2.38, 0.86, 0.14],
        ])
      },
      [0.8, 0.0, 4.1, 0.72]
    ),
  // a ball and three pins
  adlanes: (k) =>
    ad(
      k,
      'lanes',
      0xc9922f,
      0x2c3a3a,
      (I) => {
        for (const [x, y] of [
          [-2.75, -0.75],
          [-2.1, -0.82],
          [-1.45, -0.89],
        ])
          k.poly(I(0xf3ecdc), [
            [x - 0.1, y, 0.12],
            [x + 0.1, y, 0.12],
            [x + 0.21, y + 0.42, 0.12],
            [x + 0.09, y + 0.92, 0.12],
            [x + 0.13, y + 1.18, 0.12],
            [x, y + 1.36, 0.12],
            [x - 0.13, y + 1.18, 0.12],
            [x - 0.09, y + 0.92, 0.12],
            [x - 0.21, y + 0.42, 0.12],
          ])
        disc(k, I(0x3b7f7a), -2.35, -0.42, 0.36, 0.14, 18)
      },
      [1.05, 0.02, 3.9, 0.62]
    ),
  // a cup under a boomerang of steam
  addiner: (k) =>
    ad(
      k,
      'diner',
      0x3b7f7a,
      0xf3ecdc,
      (I) => {
        k.poly(I(0xf3ecdc), [
          [-2.75, -0.62, 0.12],
          [-1.65, -0.62, 0.12],
          [-1.5, 0.1, 0.12],
          [-2.9, 0.1, 0.12],
        ])
        disc(k, I(0x3b7f7a), -1.42, -0.22, 0.15, 0.13, 10)
        k.poly(I(0xc5622b), [
          [-2.6, 0.32, 0.12],
          [-2.2, 0.28, 0.12],
          [-1.95, 0.45, 0.12],
          [-1.75, 0.95, 0.12],
          [-2.2, 0.55, 0.12],
        ])
      },
      [0.85, 0.0, 4.0, 0.62]
    ),
}
// Which way the bend goes: three arrow heads on a slim wing. turn 1: to the right of whoever comes
function bendsign(k, turn) {
  const p = [
    [-2.2, -0.3],
    [2.0, -0.42],
    [2.35, 0.36],
    [-2.0, 0.46],
  ]
  for (const x of [-1.3, 1.3])
    k.keep(() => k.bar(WHITE, [x * 1.1, -0.4, -0.12], [x * 0.92, 2.05, -0.08], 0.09, 0.12))
  k.at([0, 2.0, 0], [1, 0, 0], [0, 1, 0], () => {
    k.poly(
      SHELL,
      p.map(([x, y]) => [x, y, 0.05])
    )
    k.poly(
      WHITE,
      [...p].reverse().map(([x, y]) => [x, y, -0.05])
    )
    for (let i = 0; i < 4; i++) {
      const a = p[i],
        b = p[(i + 1) % 4]
      k.poly(WHITE, [
        [a[0], a[1], -0.05],
        [b[0], b[1], -0.05],
        [b[0], b[1], 0.05],
        [a[0], a[1], 0.05],
      ])
    }
    for (let i = -1; i < 2; i++) {
      const x = i * 1.22,
        q = [
          [-0.38, -0.27],
          [-0.02, -0.27],
          [0.36, 0.03],
          [-0.02, 0.33],
          [-0.38, 0.33],
          [0, 0.03],
        ].map(([a, b]) => [x + a * turn, b, 0.065])
      k.poly(ACC, turn > 0 ? [q[0], q[1], q[2], q[5]] : [q[5], q[2], q[1], q[0]])
      k.poly(ACC, turn > 0 ? [q[5], q[2], q[3], q[4]] : [q[4], q[3], q[2], q[5]])
    }
  })
}
// ---- Homes of tomorrow
const near_ = (k, fn) => k.near(fn)
// Three rooms like seed pods, let out from one core at three heights
function pods(k) {
  const Zc = -6.2,
    n = k.far ? 8 : 16,
    sq = (a, p) => Math.sign(a) * abs(a) ** p
  k.box(FLOOR, -3.2, -0.4, Zc - 3, 3.2, 0.12, Zc + 3.2, 'd', 3)
  k.at([0, 0, Zc], [1, 0, 0], [0, 1, 0], () => {
    k.lathe(
      FIELD,
      [
        [1.75, -0.3],
        [1.55, 2.4],
        [1.55, 5.4],
      ],
      k.far ? 6 : 12,
      0.8
    )
    k.lathe(
      (j) => (j ? SHELL : ACC),
      [
        [1.62, 5.4],
        [1.9, 5.55],
        [1.7, 5.8],
        [0.001, 5.95],
      ],
      k.far ? 6 : 12,
      0.6
    )
  })
  // a pod: section with a round belly and a flat crown, wider towards its window
  const pod = (a, y, L, id, W = 2.35, H = 2.9) =>
    k.at([0, y, Zc], [cos(a), 0, -sin(a)], [0, 1, 0], () => {
      const sec = (z, f, g = 1) =>
        Array.from({ length: n + 1 }, (_, i) => {
          const q = (i / n) * TAU,
            x = sq(sin(q), 0.62),
            v = sq(-cos(q), 0.7)
          return [x * W * f, H / 2 + ((v * H) / 2) * g * (v < 0 ? 1.12 : 1), z]
        })
      const S = [
          [1.2, 0.72, 0.86],
          [2.0, 0.84, 0.94],
          [3.4, 0.96, 1],
          [L - 0.35, 1, 1],
          [L, 1.0, 1.0],
        ].map(([z, f, g]) => sec(z, f, g)),
        low = (i) => {
          const q = ((i + 0.5) / n) * TAU,
            v = -cos(q),
            s = abs(sin(q))
          return s > 0.8 && v > -0.3 && v < 0.42
        }
      skin(
        k,
        (j, i) => (j === 3 ? ACC : j === 2 && !k.far && low(i) ? PANE : j === 0 ? SECOND : SHELL),
        S,
        0.75
      )
      const lip = sec(L, 1, 1),
        in_ = sec(L - 0.02, 0.9, 0.89),
        deep = sec(L - 0.55, 0.9, 0.89)
      k.round(0.3, () => {
        k.loft(
          ACC,
          [lip, in_].map((r) => r)
        )
        k.loft(SHELL, [in_, deep])
      })
      const G = deep.slice(0, -1),
        fl = min(...G.map((p) => p[1])) + 0.12
      k.poly(
        room(id, { h: 0.4 }),
        G,
        G.map((p) => [p[0], max(0.03, p[1] - fl)]),
        null,
        G.map(() => [0.5, 0.5])
      )
      k.near(() => {
        for (const x of [-0.75, 0.75])
          k.box(WHITE, x - 0.04, H * 0.06, L - 0.56, x + 0.04, H * 0.94, L - 0.48, 'bud')
      })
      k.near(() => {
        k.box(DECK, -W * 0.8, 0.02, L - 0.5, W * 0.8, 0.1, L + 1.1, 'b')
        for (const s of [-1, 1])
          k.rod(CHROME, [s * W * 0.78, 0.1, L + 1.05], [s * W * 0.78, 0.95, L + 1.05], 0.025, 4)
        k.rod(CHROME, [-W * 0.78, 0.95, L + 1.05], [W * 0.78, 0.95, L + 1.05], 0.03, 4)
      })
    })
  pod(-0.62, 1.15, 6.6, 40)
  pod(0.8, 2.05, 6.4, 41)
  pod(PI * 0.94, 1.5, 5.4, 45)
  // steps up to the core, planting under the pods
  k.at([0, 0, Zc + 1.5], [1, 0, 0], [0, 1, 0], () => {
    for (let i = 0; i < 6; i++)
      k.box(DECK, -0.65, 0.12 + i * 0.18, 2.5 - i * 0.36, 0.65, 0.2 + i * 0.18, 2.9 - i * 0.36, '')
  })
  portal(k, 0, Zc + 1.6, 1.25, 1.0, 2.05)
  k.near(() => {
    for (const [x, z, s] of [
      [-3.4, -2.6, 0.8],
      [-2.2, -1.6, 0.6],
      [3.2, -1.8, 0.75],
      [4.4, -2.9, 0.6],
      [2.4, -9.4, 0.8],
    ])
      clump(k, x, 0.4 * s, z, 0.75 * s, 0.6 * s, 9, round(x * 9) + 40, paint(M.leaf, 0x5c7a45), 0.9)
  })
  path(k, 0, -1.6, 1.4)
  path(k, 6.6, -3, 3, 'drive')
}
// Two roof planes like wings, their gutter over a wall of field stone, walnut on one side, glass on the other
function butterfly(k) {
  const V = 0.6,
    x0 = -8.4,
    x1 = 8.6,
    yv = 2.95,
    Y = (x) => (x < V ? yv + (V - x) * 0.215 : yv + (x - V) * 0.15),
    zb = -8.4,
    F = 0.22
  shell(
    k,
    (u, v) => {
      const x = u < 0.5 ? mix(x0, V, u * 2) : mix(V, x1, u * 2 - 1),
        e = abs(x - V) / 9
      return [x, Y(x) + 0.3, mix(1.5 + 1.1 * e, zb - 0.6, v)]
    },
    4,
    3,
    { t: 0.3, flat: true, a: 0.2, top: SECOND, under: CREAM, rim: ACC }
  )
  // living room: glass to the roof
  glazing(
    k,
    [
      [-7.4, -0.4],
      [-6.0, -0.4],
      [-4.6, -0.4],
      [-3.2, -0.4],
      [-1.8, -0.4],
    ],
    F,
    (x) => Y(x) - 0.02,
    { id: 40, scale: 0.82, mid: 3, rails: [2.45], bar: 0.1, h: 0.42 }
  )
  panel(k, FIELD, [-7.4, zb], [-7.4, -0.4], -0.4, Y(-7.4))
  glazing(
    k,
    [
      [-7.42, -4.6],
      [-7.42, -2.2],
    ],
    1.0,
    () => 2.4,
    { id: 44, bar: 0.08 }
  )
  // the wall that goes through: chimney and back of the bench
  k.box(FIELD, -1.8, -0.4, -3.0, -0.9, 5.3, 1.7, 'd', 1.5)
  k.box(WHITE, -1.9, 5.3, -3.1, -0.8, 5.42, 1.8, 'd')
  portal(k, 0.05, -0.55, F, 1.15, 2.25)
  panel(k, WHITE, [-0.9, -0.6], [1.0, -0.6], F, Y(-0.9), Y(1))
  k.near(() => {
    for (const x of [-0.68, 0.78]) k.box(ACC, x - 0.16, F + 0.1, -0.6, x + 0.16, 2.72, -0.56, 'b')
  })
  // walnut with a ribbon of glass under the roof
  panel(k, WALNUT, [1.0, -0.1], [7.4, -0.1], -0.4, 2.25, 2.25, 0.1)
  glazing(
    k,
    [
      [1.0, -0.2],
      [2.6, -0.2],
      [4.2, -0.2],
      [5.8, -0.2],
      [7.4, -0.2],
    ],
    2.25,
    (x) => Y(x) - 0.02,
    { id: 45, bar: 0.08, h: 0.5 }
  )
  panel(k, WALNUT, [7.4, -0.1], [7.4, zb], -0.4, Y(7.4) - 0.02)
  panel(k, CREAM, [7.4, zb], [-7.4, zb], -0.4, Y(-7.4) * 0 + yv, yv)
  k.near(() => {
    k.at([4.2, 1.25, -0.0], [1, 0, 0], [0, 1, 0], () => burst(k, 0, 0, 0.12, 0.55, ACC, 9))
  })
  k.box(FIELD, 1.3, -0.4, 0.0, 7.0, 0.62, 0.95, 'db', 1.5)
  k.near(() => {
    for (let i = 0; i < 7; i++)
      clump(
        k,
        1.8 + i * 0.8,
        0.8,
        0.48,
        0.42,
        0.34,
        6,
        i + 3,
        paint(M.leaf, [0x5c7a45, 0x6d8a4c, 0x51703f][i % 3])
      )
  })
  // carport on two V's, a screen of pierced blocks behind
  const cx0 = 7.5,
    cx1 = 12.4,
    cy = 2.72
  k.box(WHITE, cx0, cy, -6.4, cx1, cy + 0.22, 1.0, 'l', 3)
  for (const z of [0.4, -5.6])
    for (const s of [-1, 1])
      k.keep(() => k.rod(WHITE, [cx1 - 1.1, 0.05, z], [cx1 - 1.1 + s * 0.85, cy, z], 0.05, k.far ? 3 : 5))
  panel(k, SCREEN, [cx0 + 0.1, -6.0], [cx1 - 0.2, -6.0], 0.05, cy, cy, 0.16)
  k.box(FLOOR, -8, -0.4, -1.4, 7.4, F - 0.02, 1.0, 'db', 3)
  k.box(DECK, cx0, -0.4, -6.4, cx1, 0.05, 1.6, 'd', 3)
  k.box(DECK, -0.75, -0.2, 1.0, 0.9, F - 0.1, 2.6, 'db')
  k.near(() => k.light([0.1, 2.75, 0.6], 0xffd9a0, { h: 0.36, reach: 6, power: 4, halo: 0.7 }))
  k.light([10, 2.6, -2], 0xffd9a0, { h: 0.5, reach: 6, power: 2.4, halo: 0.5 })
  path(k, 0.1, 2.6, 1.4)
  path(k, (cx0 + cx1) / 2, 1.6, 3.6, 'drive')
}
// A round house on a stone foot, a ribbon of windows all the way about, a brim like a hat's
function drum(k) {
  const Zc = -6.4,
    n = k.far ? 12 : 32,
    r = 5.7,
    G = 2.45
  round_(k, 0, 0, Zc, () => {
    k.lathe(
      FIELD,
      [
        [3.5, -0.4],
        [3.3, 1.35],
      ],
      n,
      0.6
    )
    k.lathe(
      SHELL,
      [
        [3.3, 1.1],
        [4.4, 1.28],
        [r - 0.25, 1.75],
        [r, 2.05],
        [r, G],
      ],
      n,
      0.7
    )
    glazing(
      k,
      ring(r - 0.05, n, 0).map((p) => [p[0], p[2]]),
      G,
      () => 3.95,
      { id: 40, scale: 1, ends: false, bar: 0.07, h: 0.42 }
    )
    k.lathe(
      (j) => [CREAM, WHITE, ACC, SECOND, SHELL][j],
      [
        [r - 0.1, 3.95],
        [r + 1.35, 4.12],
        [r + 1.45, 4.26],
        [r + 0.9, 4.4],
        [2.2, 5.0],
        [1.7, 5.05],
      ],
      n,
      0.5
    )
    k.lathe(
      (j) => (j ? PANE : ACC),
      [
        [1.7, 5.0],
        [1.62, 5.4],
        [1.2, 5.95],
        [0.001, 6.2],
      ],
      k.far ? 6 : 14,
      0.8
    )
    k.lathe(
      ACC,
      [
        [r + 0.03, 1.94],
        [r + 0.06, 1.98],
        [r + 0.06, 2.34],
        [r + 0.03, 2.38],
      ],
      n,
      0.5
    )
  })
  // a stair that swings up to the door
  const Zd = Zc + r
  for (let i = 0; i < 9; i++)
    k.box(DECK, -0.75, 0.05 + i * 0.25, Zd + 3.3 - i * 0.34, 0.75, 0.15 + i * 0.25, Zd + 3.72 - i * 0.34, '')
  k.keep(() => {
    for (const s of [-1, 1]) k.rod(CHROME, [s * 0.72, 1.0, Zd + 3.5], [s * 0.72, 3.3, Zd + 0.4], 0.03, 4)
  })
  k.box(DECK, -1.1, 2.2, Zd - 0.6, 1.1, 2.34, Zd + 0.75, '')
  portal(k, 0, Zd + 0.02, 2.34, 1.1, 1.75)
  k.light([0, 3.7, Zd + 0.6], 0xffd9a0, { h: 0.36, reach: 6, power: 4, halo: 0.7 })
  // carport beside it: half a dish on one stem
  k.at([8.4, 0, Zc + 0.8], [1, 0, 0], [0, 1, 0], () => {
    k.lathe(
      (j) => (j < 3 ? ACC : SHELL),
      [
        [0.3, 0.05],
        [0.16, 0.6],
        [0.2, 2.0],
        [2.6, 2.75],
        [2.7, 2.85],
        [0.4, 2.95],
        [0.001, 2.98],
      ],
      k.far ? 8 : 20,
      0.6
    )
    k.lathe(
      DECK,
      [
        [3.0, -0.3],
        [3.0, 0.05],
        [0.001, 0.06],
      ],
      k.far ? 8 : 20,
      0.5
    )
  })
  k.near(() => {
    for (let i = 0; i < 9; i++) {
      const a = (i / 9 - 0.5) * 4.6 + PI
      clump(
        k,
        sin(a) * 4.3,
        0.42,
        Zc + cos(a) * 4.3,
        0.6,
        0.55,
        8,
        i + 60,
        paint(M.leaf, [0x5c7a45, 0x6d8a4c][i & 1]),
        0.9
      )
    }
  })
  path(k, 0, Zd + 3.8, 1.5)
  path(k, 8.4, 1.2, 3.0, 'drive')
}
// All roof and glass: an A whose ridge runs out over the lawn
const SHAKES = mat(PLANK, 0xffffff, { t: 3, g: 0.18 })
function aframe(k) {
  const w = 5.3,
    H = 8.4,
    zb = -11,
    z1 = 0.3,
    prow = 3.0
  for (const s of [-1, 1])
    shell(
      k,
      (u, v) => {
        const y = mix(-0.2, H, u),
          x = s * w * (1 - (u * (H + 0.2)) / (H + 0.2))
        return [x * 1, y, mix(z1 + prow * u, zb - 0.6 * u, v)]
      },
      3,
      3,
      { t: 0.22, a: 0.2, top: SHAKES, under: CREAM, rim: WHITE }
    )
  // the big slope is what a driver sees: courses of shakes with a seam over them, a band of windows under the ridge that follows the eaves
  if (!k.far)
    for (const s of [-1, 1]) {
      const P = (u, v, o) => {
          const y = mix(-0.2, H, u),
            n = [s * (H + 0.2), w],
            l = hypot(...n)
          return [s * w * (1 - u) + (n[0] / l) * o, y + (n[1] / l) * o, mix(z1 + prow * u, zb - 0.6 * u, v)]
        },
        quad = (m, u0, u1, v0, v1, o) => {
          const q = [P(u0, v0, o), P(u0, v1, o), P(u1, v1, o), P(u1, v0, o)]
          k.poly(m, s > 0 ? q : q.reverse())
        }
      for (let i = 0; i < 3; i++) {
        const a = 0.16 + i * 0.25
        quad(WHITE, 0.575, 0.755, a - 0.012, a + 0.192, 0.17)
        quad(PANE, 0.59, 0.74, a, a + 0.18, 0.19)
      }
      quad(WHITE, 0.13, 0.155, 0, 1, 0.16)
      quad(WHITE, 0.175, 0.185, 0, 1, 0.16)
      k.near(() => {
        for (const v of [0.03, 0.97])
          k.keep(() => k.bar(WHITE, P(0.19, v, 0.17), P(0.97, v, 0.17), 0.1, 0.08))
        k.at(P(0.36, 0.5, 0.17), [0, 0, -s], unit([-s * w, H, 0]), () =>
          mark(k, 1.05, WHITE, SECOND, WHITE, 0.03)
        )
      })
    }
  k.keep(() => k.bar(WHITE, [0, H - 0.02, z1 + prow + 0.5], [0, H - 0.02, zb - 0.8], 0.3, 0.26, ''))
  const X = [-4.1, -2.75, -1.4, 0, 1.4, 2.75, 4.1],
    top = (x) => H * (1 - abs(x) / w) - 0.42
  glazing(
    k,
    X.map((x) => [x, -1.2]),
    0.5,
    (x) => max(0.5, top(x)),
    { id: 40, scale: 0.62, w: 3, bar: 0.1, h: 0.42 }
  )
  k.near(() => {
    k.box(WHITE, -3.1, 2.95, -1.3, 3.1, 3.2, -0.95, 'b')
    k.box(ACC, -1.35, 2.2, -1.16, 1.35, 2.95, -1.1, 'b')
  })
  portal(k, 0, -1.12, 0.5, 1.15, 1.72)
  panel(k, WALNUT, [4.6, zb + 0.4], [-4.6, zb + 0.4], 0, 0.9, 0.9)
  k.poly(WALNUT, [
    [4.6, 0.9, zb + 0.4],
    [-4.6, 0.9, zb + 0.4],
    [0, H - 0.4, zb + 0.4],
  ])
  // chimney like a horn, a deck on short legs
  k.at([2.3, 0, -6.4], [1, 0, 0], [0, 1, 0], () =>
    k.keep(() =>
      k.lathe(
        (j) => (j > 1 ? DARK : WHITE),
        [
          [0.5, 3],
          [0.34, 7.2],
          [0.42, 8.6],
          [0.3, 8.6],
        ],
        k.far ? 5 : 10,
        0.6
      )
    )
  )
  k.box(DECK, -5.0, 0.3, -1.2, 5.0, 0.5, 2.6, '', 3)
  k.near(() => {
    for (const x of [-4.6, 4.6]) k.rod(CHROME, [x, 0.5, 2.5], [x, 1.35, 2.5], 0.03, 4)
    k.rod(CHROME, [-4.6, 1.35, 2.5], [-0.9, 1.35, 2.5], 0.03, 4)
    k.rod(CHROME, [0.9, 1.35, 2.5], [4.6, 1.35, 2.5], 0.03, 4)
    for (let i = 0; i < 2; i++)
      k.box(DECK, -0.8, 0.02, 2.6 + i * 0.4, 0.8, 0.36 - i * 0.17, 3.0 + i * 0.4, 'bd')
    for (const x of [-6.0, -5.0, 5.6])
      clump(k, x, 0.45, 1.2, 0.65, 0.6, 8, round(x * 5) + 90, paint(M.leaf, 0x5c7a45), 0.9)
  })
  k.light([0, 3.9, -0.6], 0xffd9a0, { h: 0.36, reach: 6, power: 3, halo: 0.7 })
  path(k, 0, 3.4, 1.4)
  path(k, 7.6, 0.5, 3.0, 'drive')
}
// Three shells one behind the other, each a little further shut
function shells(k) {
  const n = k.far ? 6 : 14,
    one = (a0, a1, h0, h1, z0, z1, lip, tone) =>
      shell(
        k,
        (u, v) => {
          const t = u * PI,
            s = sin(t) ** 0.86,
            w = mix(a0, a1, v),
            h = mix(h0, h1, v)
          return [-cos(t) * w, s * h - 0.15, mix(z0 + lip * s, z1, v)]
        },
        n,
        3,
        { t: 0.17, a: 0.6, top: tone, under: CREAM, rim: ACC, edges: 'ab' }
      )
  one(6.4, 5.0, 4.3, 3.3, -1.6, -6.2, 2.6, SHELL)
  one(5.3, 4.1, 6.3, 4.6, -5.2, -9.4, 1.6, SECOND)
  one(4.4, 0.5, 4.9, 0.5, -8.6, -13.6, 1.2, SHELL)
  const G = (a, h, z, id, m, rails) =>
    glazing(
      k,
      Array.from({ length: m + 1 }, (_, i) => [-a + (i / m) * 2 * a, z]),
      0.15,
      (x) => h * max(0, 1 - (x / a) ** 2) ** 0.45,
      { id, scale: 0.8, bar: 0.09, rails, h: 0.42 }
    )
  G(5.7, 3.75, -2.2, 40, 8, [2.4])
  G(4.7, 5.6, -5.9, 41, 6, [4.2])
  portal(k, 0, -2.14, 0.15, 1.15, 2.15)
  k.box(FLOOR, -6.9, -0.4, -6, 6.9, 0.13, 1.4, 'db', 3)
  k.near(() => {
    for (const [x, z] of [
      [-6.6, -7],
      [6.4, -7.4],
      [-5.4, -10.6],
      [5.2, -11],
    ])
      clump(k, x, 0.5, z, 0.8, 0.7, 8, round(x * 7) + 9, paint(M.leaf, 0x5c7a45), 0.9)
  })
  k.light([0, 3.2, -0.8], 0xffd9a0, { h: 0.36, reach: 7, power: 4, halo: 0.8 })
  path(k, 0, 1.4, 1.5)
  path(k, 8.3, 0, 3.0, 'drive')
}
// A saucer on one stem, windows round its brim, a stair let down like a gangway
function saucer(k) {
  const Zc = -6.4,
    n = k.far ? 12 : 32,
    r = 5.7
  round_(k, 0, 0, Zc, () => {
    k.lathe(
      DECK,
      [
        [4.6, -0.4],
        [4.6, 0.06],
        [4.3, 0.12],
        [0.01, 0.12],
      ],
      n,
      0.5
    )
    k.lathe(
      SHELL,
      [
        [1.5, 0.1],
        [0.85, 0.8],
        [0.72, 2.2],
        [1.0, 3.2],
        [2.2, 3.75],
      ],
      k.far ? 6 : 14,
      0.8
    )
    k.lathe(
      (j) => [SHELL, SHELL, SHELL, ACC][j],
      [
        [2.1, 3.7],
        [3.9, 4.0],
        [r - 0.3, 4.75],
        [r + 0.25, 5.25],
        [r + 0.12, 5.42],
      ],
      n,
      0.6
    )
    glazing(
      k,
      ring(r - 0.35, n, 0).map((p) => [p[0], p[2]]),
      5.35,
      () => 6.55,
      { id: 40, w: 2, ends: false, bar: 0.07, h: 0.4 }
    )
    k.lathe(
      (j) => [WHITE, ACC, SECOND, SHELL, SHELL][j],
      [
        [r - 0.1, 6.5],
        [r + 0.35, 6.6],
        [r + 0.2, 6.84],
        [4.2, 7.5],
        [2.2, 7.95],
        [1.5, 8.0],
      ],
      n,
      0.6
    )
    k.lathe(
      PANE,
      [
        [1.5, 7.95],
        [1.3, 8.45],
        [0.7, 8.85],
        [0.001, 8.95],
      ],
      k.far ? 6 : 12,
      1
    )
    k.keep(() => k.rod(CHROME, [0, 8.9, 0], [0, 11.4, 0], 0.045, 3, 0.015))
    k.at([0, 11.4, 0], [1, 0, 0], [0, 1, 0], () =>
      k.lathe(
        ACC,
        [
          [0.001, -0.18],
          [0.16, 0],
          [0.001, 0.18],
        ],
        7,
        3
      )
    )
    k.near(() => {
      for (let i = 0; i < 8; i++) {
        const a = ((i + 0.5) / 8) * TAU
        k.at([sin(a) * 3.4, 3.93, cos(a) * 3.4], [1, 0, 0], [0, 1, 0], () =>
          k.lathe(
            lamp(0xffe0a8, 0.4, PLAIN, 0xeadfc6),
            [
              [0.001, -0.1],
              [0.16, -0.05],
              [0.18, 0.04],
            ],
            7,
            1
          )
        )
      }
    })
    k.light([0, 3.6, 2.2], 0xffd9a0, { h: 0.38, reach: 8, power: 5, halo: 0.8 })
  })
  for (let i = 0; i < 12; i++)
    k.box(DECK, -0.6, 0.12 + i * 0.33, Zc + 7.4 - i * 0.42, 0.6, 0.2 + i * 0.33, Zc + 7.84 - i * 0.42, '')
  k.keep(() => {
    for (const s of [-1, 1]) {
      k.bar(WHITE, [s * 0.64, 0.1, Zc + 7.8], [s * 0.64, 4.2, Zc + 2.6], 0.07, 0.22)
      k.rod(CHROME, [s * 0.64, 1.1, Zc + 7.8], [s * 0.64, 4.4, Zc + 3.6], 0.03, 4)
    }
  })
  k.near(() => {
    for (let i = 0; i < 5; i++) {
      const a = 2.2 + i * 0.55
      clump(
        k,
        sin(a) * 5.2,
        0.42,
        Zc + cos(a) * 5.2,
        0.65,
        0.55,
        8,
        i + 30,
        paint(M.leaf, [0x5c7a45, 0x6d8a4c][i & 1]),
        0.9
      )
    }
  })
  path(k, 0, 1.5, 1.5)
  path(k, 5.6, -1, 3, 'drive')
}
// ---- Along the road
// A run of the low barrier, 2.4 m: a curved lip of enamelled concrete, its hollow side to the road, one band of colour
function rail(k, tall = 1) {
  const P = [
      [-0.3, -0.2],
      [-0.34, 0.16],
      [-0.27, 0.52],
      [-0.1, 0.75],
      [0.06, 0.8],
      [0.16, 0.74],
      [0.17, 0.63],
      [0.06, 0.4],
      [0.02, 0.2],
      [0.12, -0.2],
    ].map(([z, y]) => [z, y > 0 ? y * tall : y]),
    L = 1.215,
    m = (j) => (j === 6 ? ACC : SHELL)
  if (k.far) return k.box(SHELL, -L, -0.1, -0.3, L, 0.78 * tall, 0.12, 'dblr')
  k.round(0.75, () =>
    k.loft(
      (j) => m(j),
      [...P]
        .reverse()
        .map(([z, y]) => [
          [-L, y, z],
          [L, y, z],
        ])
        .reverse()
        .map((r) => [...r].reverse())
    )
  )
}
// The same without the hollow: closes side streets, with a diamond on it
function gate(k) {
  rail(k)
  k.near(() => {
    k.keep(() => k.rod(CHROME, [0, 0.7, -0.1], [0, 1.25, -0.1], 0.03, 4))
    for (const s of [1, -1])
      k.poly(
        ACC,
        (s > 0
          ? [
              [0, 1.15],
              [0.36, 1.5],
              [0, 1.85],
              [-0.36, 1.5],
            ]
          : [
              [0, 1.15],
              [-0.36, 1.5],
              [0, 1.85],
              [0.36, 1.5],
            ]
        ).map(([a, b]) => [a, b, -0.1 + s * 0.03])
      )
  })
}
// Lamp: four thin stems out of one foot, each bowed under a flat head
function stemlamp(k) {
  const S = [
      [0, 6.5, 2.0, 0.6],
      [-0.75, 5.5, 0.95, 0.46],
      [0.8, 5.0, 0.7, 0.42],
      [0.12, 4.2, -0.75, 0.36],
    ],
    glass = lamp(0xffd9a0, 0.3, PLAIN, 0xefe7d4),
    bow = ([x, h, z], f) => {
      const e = f * f * (1.6 - 0.6 * f)
      return [x * e, h * (1 - (1 - f) ** 1.7) * 1.0, z * e]
    }
  if (k.far) {
    k.keep(() => {
      for (const s of S.slice(0, 3)) {
        k.bar(WHITE, [0, 0, 0], bow(s, 0.6), 0.09, 0.09)
        k.bar(WHITE, bow(s, 0.6), bow(s, 1), 0.08, 0.08)
        const p = bow(s, 1)
        k.box(SHELL, p[0] - s[3], p[1] - 0.06, p[2] - s[3], p[0] + s[3], p[1] + 0.05, p[2] + s[3])
      }
    })
    k.light([0, 6.3, 2.0], 0xffd9a0, { h: 0.3, halo: 2.0 })
    return
  }
  k.lathe(
    (j) => (j ? WHITE : FIELD),
    [
      [0.46, -0.3],
      [0.42, 0.16],
      [0.16, 0.24],
      [0.11, 0.7],
      [0.05, 1.1],
    ],
    8,
    0.6
  )
  for (const s of S) {
    const n = k.level ? 4 : 8
    k.keep(() =>
      k.tube(
        WHITE,
        Array.from({ length: n + 1 }, (_, i) => bow(s, i / n)),
        0.042,
        k.level ? 3 : 5
      )
    )
    const p = bow(s, 1),
      r = s[3]
    k.at(p, [1, 0, 0], [0, 1, 0], () =>
      k.lathe(
        (j) => (j < 1 ? glass : j < 2 ? ACC : SHELL),
        [
          [0.001, -0.1],
          [r * 0.8, -0.07],
          [r, 0.0],
          [r * 0.55, 0.1],
          [0.001, 0.17],
        ],
        k.level ? 8 : 16,
        0.9
      )
    )
  }
  k.light([0, 6.25, 2.0], 0xffd9a0, { h: 0.3, reach: 9, power: 14, halo: 2.0, dir: [0, -1, 0] })
}
// Post of the single rail: a stem that opens into two arms
function pylon(k) {
  const H = 7.4
  k.keep(() => {
    const w = (y, a, b) =>
      [
        [a, b],
        [-a, b],
        [-a, -b],
        [a, -b],
        [a, b],
      ].map(([x, z]) => [x, y, z])
    skin(
      k,
      SHELL,
      [
        w(-0.4, 0.5, 0.4),
        w(1.5, 0.3, 0.25),
        w(4.6, 0.2, 0.19),
        w(H - 1.4, 0.24, 0.22),
        w(H - 0.45, 0.66, 0.24),
        w(H, 0.72, 0.24),
      ],
      0.3
    )
  })
  k.near(() =>
    k.lathe(
      FIELD,
      [
        [1.1, -0.4],
        [1.0, 0.3],
        [0.001, 0.42],
      ],
      8,
      0.6
    )
  )
}
// Where water or road lies right under the beam: a post that stands 4.2 beside it and reaches over like a street lamp
function crane(k) {
  const L = [
      [4.2, -0.4, 0.42, 0.42],
      [4.2, 1.5, 0.34, 0.32],
      [4.12, 4.0, 0.34, 0.27],
      [3.6, 5.7, 0.34, 0.26],
      [2.5, 6.62, 0.32, 0.25],
      [1.1, 6.92, 0.28, 0.25],
      [-0.7, 6.98, 0.2, 0.24],
    ],
    n = L.length
  k.keep(() => {
    skin(
      k,
      SHELL,
      L.map(([x, y, a, b], i) => {
        const p = L[max(0, i - 1)],
          q = L[min(n - 1, i + 1)],
          l = hypot(q[0] - p[0], q[1] - p[1]),
          u = (q[1] - p[1]) / l,
          v = -(q[0] - p[0]) / l
        return [
          [a, b],
          [-a, b],
          [-a, -b],
          [a, -b],
          [a, b],
        ].map(([e, z]) => [x + u * e, y + v * e, z])
      }),
      0.5
    )
    k.box(SHELL, -0.72, 6.8, -0.24, 0.72, 7.4, 0.24, '')
  })
  k.near(() =>
    k.at([4.2, 0, 0], [1, 0, 0], [0, 1, 0], () =>
      k.lathe(
        FIELD,
        [
          [0.74, -0.4],
          [0.68, 0.3],
          [0.001, 0.4],
        ],
        8,
        0.6
      )
    )
  )
}
// One car of the train, 9 m, hangs its skirts over the rail. Middle at the origin, the rail's crown at y=0
function railcar(k, end = 0) {
  const L = 4.7,
    n = k.far ? 8 : 16,
    sec = (z, f, l = 0) =>
      Array.from({ length: n + 1 }, (_, i) => {
        const q = (i / n) * TAU,
          x = Math.sign(sin(q)) * abs(sin(q)) ** 0.7,
          v = Math.sign(-cos(q)) * abs(cos(q)) ** 0.72
        return [x * 1.32 * f, 1.05 + l + v * 1.32 * f, z]
      }),
    win = (i) => {
      const q = ((i + 0.5) / n) * TAU
      return abs(sin(q)) > 0.72 && -cos(q) > 0.02 && -cos(q) < 0.62
    }
  const S = end
    ? [
        [-L, 0.97],
        [-L + 0.3, 1],
        [0, 1],
        [L - 2.4, 1],
        [L - 1.0, 0.9, -0.06],
        [L - 0.2, 0.62, -0.22],
        [L + 0.15, 0.25, -0.36],
        [L + 0.2, 0.02, -0.4],
      ]
    : [
        [-L, 0.97],
        [-L + 0.3, 1],
        [0, 1],
        [L - 0.3, 1],
        [L, 0.97],
      ]
  skin(
    k,
    (j, i) => {
      const nose = end && j >= 3
      return win(i) && j > 0 && (!end || j < 6) && (end || j < S.length - 2)
        ? PANE
        : (i === 2 || i === n - 3) && !k.far
          ? ACC
          : SHELL
    },
    S.map((s) => sec(...s)),
    0.8
  )
  for (const s of end ? [-1] : [-1, 1]) {
    const g = sec(s * L, 0.97).slice(0, -1),
      z = cross(sub(g[2], g[0]), sub(g[5], g[0]))[2]
    k.poly(DARK, z * s > 0 ? g : g.reverse())
  }
  for (const s of [-1, 1])
    k.box(DARK, s * 0.62 - 0.1, -1.0, -L + 0.5, s * 0.62 + 0.1, 0.3, L - (end ? 2.4 : 0.5), 'u')
}
// ---- Cars that float a hand's breadth above the drive
function hover(k, o) {
  const BODY = o.inside ? { ...TOOLS.BODY, e: [0.26, 0.22, 0.16], h: 1 } : TOOLS.BODY
  const n = k.far ? 7 : 15,
    Z = o.z,
    H = o.sec,
    rows = Z.map(([z, w, y0, y1, fin]) => {
      const p = [] // right half from keel to deck, then mirrored
      const half = [
        [0, y0],
        [w * 0.62, y0 + 0.0],
        [w * 0.93, mix(y0, y1, 0.2)],
        [w, mix(y0, y1, 0.48)],
        [w * 0.95, mix(y0, y1, 0.8)],
        [w * 0.9, y1 + fin],
        [w * 0.74, y1 + fin * 0.25],
        [w * 0.42, y1 + 0.02],
        [0, y1 + 0.05],
      ]
      return [
        ...half.map(([x, y]) => [x, y, z]),
        ...half
          .slice(0, -1)
          .reverse()
          .map(([x, y]) => [-x, y, z]),
      ]
    })
  const spear = (j, i) => {
    const c = i < 8 ? i : 15 - i
    return c === 2 && j > 0
      ? CHROME
      : c === 3 && j > 2 && j < rows.length - 3
        ? mat(ENAMEL, 0xffffff, { t: 2, g: 0.86 })
        : BODY
  }
  skin(k, spear, rows, 0.55)
  for (const [s, r] of [
    [1, rows[0]],
    [-1, rows.at(-1)],
  ]) {
    const g = r.slice(0, -1),
      c = [0, (g[0][1] + g[8][1]) / 2, g[0][2] + s * 0.1]
    k.round(1, () => {
      for (let i = 0; i < g.length; i++) {
        const a = g[i],
          b = g[(i + 1) % g.length],
          q = [a, b, c],
          m = dot(cross(sub(b, a), sub(c, a)), [0, 0, s]) > 0
        k.poly(CHROME, m ? q : [b, a, c])
      }
    })
  }
  // the bubble, seats in it, a stick to steer with. Its glass is in juniper-dome.js, from afar it is part of the car
  const [bz, br, bl, by, bh] = o.dome
  k.near(() => {
    for (const x of [-0.36, 0.36]) {
      k.box(
        mat(PLAIN, 0xffffff, { t: 2, g: 0.3 }),
        x - 0.3,
        by - 0.1,
        bz - 0.45,
        x + 0.3,
        by + 0.12,
        bz + 0.2,
        'd'
      )
      k.box(
        mat(PLAIN, 0xffffff, { t: 2, g: 0.3 }),
        x - 0.28,
        by,
        bz - 0.62,
        x + 0.28,
        by + 0.46,
        bz - 0.44,
        'd'
      )
    }
    k.box(
      mat(PLAIN, 0x33383a, { g: 0.4 }),
      -0.5,
      by - 0.08,
      bz + bl * 0.52,
      0.5,
      by + 0.14,
      bz + bl * 0.66,
      'd'
    )
    k.tube(
      CHROME,
      [
        [-0.36, by - 0.02, bz + 0.52],
        [-0.36, by + 0.24, bz + 0.3],
      ],
      0.025,
      4
    )
    k.at([-0.36, by + 0.25, bz + 0.29], [1, 0, 0], [0, 1, 0], () =>
      k.lathe(
        DARK,
        [
          [0.001, -0.05],
          [0.06, 0],
          [0.001, 0.06],
        ],
        7,
        1
      )
    )
  })
  k.at([0, by - 0.03, bz], [1, 0, 0], [0, 1, 0], () => {
    const N = k.far ? 6 : 14,
      J = k.far ? 2 : 5,
      R = []
    for (let j = 0; j <= J; j++) {
      const e = ((j / J) * PI) / 2
      R.push(
        Array.from({ length: N + 1 }, (_, i) => {
          const a = (i / N) * TAU
          return [sin(a) * cos(e) * br, sin(e) * bh, cos(a) * cos(e) * bl]
        })
      )
    }
    if (k.far) k.round(1.2, () => k.loft(PANE, R))
    else
      k.poly(
        DARK,
        R[0]
          .slice(0, -1)
          .map(([x, , z]) => [x, 0.035, z])
          .reverse()
      )
    k.near(() => k.tube(CHROME, R[0].slice(0, -1), 0.03, 4, true))
  })
  k.near(() => {
    for (const s of [-1, 1]) {
      const f = rows[0],
        z = Z[0][0]
      k.at([s * o.lamp[0], o.lamp[1], o.lamp[2]], [1, 0, 0], [0, 0, 1], () =>
        k.lathe(
          (j) => (j < 2 ? CHROME : mat(ENAMEL, 0xf4eed8, { g: 0.95 })),
          [
            [0.17, -0.16],
            [0.15, 0.06],
            [0.11, 0.05],
            [0.001, 0.09],
          ],
          10,
          0.9
        )
      )
      k.at([s * o.tail[0], o.tail[1], o.tail[2]], [1, 0, 0], [0, 0, -1], () =>
        k.lathe(
          (j) => (j < 1 ? CHROME : lamp(0xff3a1c, 0.32, ENAMEL, 0xa02418)),
          [
            [0.12, -0.1],
            [0.1, 0.1],
            [0.001, 0.3],
          ],
          9,
          1.2
        )
      )
    }
  })
  // Underneath: a plate of steel and what lifts it, two warm discs. The one in the garage flies over whoever drives there
  k.box(mat(PLAIN, 0x7d8784, { g: 0.3 }), -0.55, 0.18, -Z[0][0] * 0.62, 0.55, 0.32, Z[0][0] * 0.62, 'u')
  k.near(() => {
    for (const s of [-1, 1])
      k.at([0, 0.18, s * Z[0][0] * 0.36], [1, 0, 0], [0, -1, 0], () =>
        k.lathe(
          (j) => (j < 1 ? CHROME : lamp(0xffb868, 0.02, ENAMEL, 0xd8c8a0)),
          [
            [0.4, -0.004],
            [0.33, 0.004],
            [0.001, 0.004],
          ],
          12,
          0.4
        )
      )
  })
}
const COMET = {
    z: [
      [2.75, 0.42, 0.42, 0.7, 0],
      [2.45, 0.7, 0.34, 0.8, 0],
      [1.7, 0.9, 0.3, 0.9, 0.02],
      [0.6, 0.97, 0.29, 0.94, 0.04],
      [-0.6, 0.97, 0.29, 0.94, 0.1],
      [-1.5, 0.94, 0.31, 0.92, 0.28],
      [-2.3, 0.86, 0.36, 0.86, 0.52],
      [-2.75, 0.66, 0.44, 0.78, 0.62],
    ],
    dome: [0.15, 0.8, 1.35, 0.95, 0.74],
    lamp: [0.52, 0.62, 2.62],
    tail: [0.6, 0.74, -2.72],
  },
  comet = (k) => hover(k, COMET)
const minnow = (k) =>
  hover(k, {
    z: [
      [1.75, 0.4, 0.4, 0.72, 0],
      [1.45, 0.72, 0.32, 0.86, 0],
      [0.7, 0.9, 0.29, 0.95, 0.02],
      [-0.3, 0.92, 0.29, 0.97, 0.04],
      [-1.1, 0.8, 0.33, 0.92, 0.12],
      [-1.75, 0.46, 0.44, 0.8, 0.22],
    ],
    dome: [0.05, 0.78, 1.0, 0.95, 0.82],
    lamp: [0.5, 0.66, 1.62],
    tail: [0.36, 0.7, -1.72],
  })
// ---- Gardens
// Pool like a kidney, water to the brim
function kidney(k) {
  const n = k.far ? 10 : 28,
    f = (q, r) => {
      const a = (q / n) * TAU,
        R = r * (3.0 + 0.75 * cos(2 * a + 0.4) - 0.75 * sin(a))
      return [sin(a) * R * 1.25, 0, cos(a) * R * 0.85]
    },
    row = (r, y) =>
      Array.from({ length: n + 1 }, (_, i) => {
        const p = f(i, r)
        return [p[0], y, p[2]]
      })
  k.round(0.4, () =>
    k.loft((j) => (j < 2 ? FLOOR : WHITE), [row(1.22, -0.1), row(1.2, 0.07), row(1.02, 0.08), row(1.0, 0.02)])
  )
  const w = row(1.0, 0.03).slice(0, -1)
  for (let i = 0; i < n; i++) k.poly(WATER, [[0, 0.03, 0], w[i], w[(i + 1) % n]])
}
// Lounger of bent wire and slats, a parasol like a flower
function lounge(k) {
  for (const s of [-1, 1])
    k.at([s * 1.1, 0, 0], [1, 0, 0], [0, 1, 0], () => {
      const p = [
        [1.0, 0.3],
        [0.45, 0.34],
        [-0.05, 0.3],
        [-0.35, 0.55],
        [-0.75, 1.0],
      ]
      for (let i = 0; i < 4; i++)
        for (const e of [1, -1]) {
          const q = [
            [-0.3, p[i][1], p[i][0]],
            [0.3, p[i][1], p[i][0]],
            [0.3, p[i + 1][1], p[i + 1][0]],
            [-0.3, p[i + 1][1], p[i + 1][0]],
          ]
          k.poly(ACC, e > 0 ? q : q.reverse())
        }
      k.near(() => {
        for (const x of [-0.28, 0.28])
          k.tube(
            CHROME,
            [
              [x, 0.3, 0.9],
              [x, 0, 0.6],
              [x, 0, -0.5],
              [x, 0.4, -0.3],
            ],
            0.018,
            3
          )
      })
    })
  k.keep(() => k.rod(WHITE, [0, 0, -0.2], [0, 2.5, -0.2], 0.035, 4))
  k.at([0, 2.35, -0.2], [1, 0, 0], [0, 1, 0], () =>
    k.lathe(
      (j) => (j ? SHELL : ACC),
      [
        [1.35, -0.05],
        [1.3, 0.04],
        [0.6, 0.34],
        [0.001, 0.42],
      ],
      k.far ? 6 : 12,
      0.5
    )
  )
}
// Juniper: a slim column of dark blue green
function juniper(k) {
  const m = paint(M.leaf, 0x4b6a4c)
  k.bare = k.far
  k.keep(() => k.rod(M.bark, [0, -0.4, 0], [0, 0.6, 0], 0.12, 3))
  const L = [
    [0.02, 0.25],
    [0.62, 0.7],
    [0.86, 1.9],
    [0.78, 3.4],
    [0.5, 5.0],
    [0.02, 6.7],
  ]
  k.lathe(
    { ...m, k: HEDGE, c: m.c.map((v) => v * (k.far ? 0.95 : 0.72)) },
    k.far ? L : L.map(([r, y]) => [r * 0.86, y]),
    k.far ? 5 : 7,
    3
  )
  if (k.far) return
  const R = dice(11),
    n = k.level ? 20 : 46
  for (let i = 0; i < n; i++) {
    const f = (i + 0.5) / n,
      y = 0.5 + f * 5.9,
      r = 0.95 * sin(PI * min(1, 0.1 + f * 0.92)) ** 0.6 * (1 - f * 0.35),
      a = i * 2.4 + R() * 0.5,
      d = [sin(a), 0, cos(a)],
      u = [d[2], 0, -d[0]],
      w = (k.level ? 0.62 : 0.46) * (1.1 - f * 0.4),
      p = [
        [-w, -w * 0.8],
        [w, -w * 0.8],
        [w * 0.7, w * 1.35],
        [-w * 0.7, w * 1.35],
      ].map(([s, v]) => [
        d[0] * r * (v > 0 ? 0.8 : 1) + u[0] * s,
        y + v,
        d[2] * r * (v > 0 ? 0.8 : 1) + u[2] * s,
      ])
    k.poly(
      m,
      p,
      [
        [0.504, 0.504],
        [0.996, 0.504],
        [0.996, 0.996],
        [0.504, 0.996],
      ],
      p.map((q) =>
        unit([q[0] * 1.2, 0.5, q[2] * 1.2]).map((v, j) => {
          const g = k.X[j] * 0
          return v + g
        })
      )
    )
  }
}
// Bowl on a foot with a spiky plant
function bowl(k) {
  k.lathe(
    SHELL,
    [
      [0.34, -0.1],
      [0.2, 0.12],
      [0.16, 0.3],
      [0.46, 0.62],
      [0.62, 0.92],
      [0.55, 0.92],
      [0.3, 0.8],
      [0.001, 0.82],
    ],
    k.far ? 6 : 14,
    0.6
  )
  k.near(() => {
    const n = k.level ? 7 : 12
    for (let i = 0; i < n; i++) {
      const a = i * 2.4,
        e = 0.35 + (0.5 * (i % 3)) / 2,
        d = [sin(a) * cos(e * 1.5), sin(e * 1.5) + 0.25, cos(a) * cos(e * 1.5)],
        t = [cos(a) * 0.06, 0, -sin(a) * 0.06],
        b = [0, 0.85, 0],
        T = add(b, d, 0.85),
        q = add(b, d, 0.35)
      for (const s of [1, -1]) {
        const p = [b, add(q, t), T, add(q, t, -1)]
        k.poly(mat(PLAIN, 0x55784e, { g: 0.25 }), s > 0 ? p : [...p].reverse())
      }
    }
  })
}
// Flag on a slim mast, one colour with our mark cut out of the light
function pennant(k) {
  k.keep(() => k.rod(WHITE, [0, -0.4, 0], [0, 8.6, 0], 0.07, k.far ? 3 : 6, 0.035))
  k.near(() =>
    k.at([0, 8.6, 0], [1, 0, 0], [0, 1, 0], () =>
      k.lathe(
        CHROME,
        [
          [0.001, -0.02],
          [0.09, 0.08],
          [0.001, 0.2],
        ],
        7,
        3
      )
    )
  )
  const n = k.far ? 3 : 9,
    w = (x) => 0.2 * sin(x * 2.2) * (0.25 + x * 0.4),
    h = 1.55,
    L = 2.9
  for (let i = 0; i < n; i++) {
    const a = (i / n) * L,
      b = ((i + 1) / n) * L,
      p = [
        [0.06 + a, 8.3 - h * (1 - a * 0.04) - 0.05 * a, w(a)],
        [0.06 + b, 8.3 - h * (1 - b * 0.04) - 0.05 * b, w(b)],
        [0.06 + b, 8.3 - 0.03 * b, w(b)],
        [0.06 + a, 8.3 - 0.03 * a, w(a)],
      ]
    for (const s of [1, -1])
      k.poly(
        ACC,
        (s > 0 ? p : [...p].reverse()).map((q) => [q[0], q[1], q[2] + s * 0.006])
      )
  }
  k.near(() => {
    for (const s of [1, -1])
      k.at([1.5, 7.5, w(1.5) + s * 0.05], [s, 0, 0], [0, 1, 0], () => {
        const n = k.level ? 10 : 18
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU,
            b = ((i + 1) / n) * TAU,
            p = (a, r) => [cos(a) * r, sin(a) * r * 0.92, 0]
          k.poly(WHITE, [p(a, 0.46), p(a, 0.56), p(b, 0.56), p(b, 0.46)])
        }
        for (const [a, l] of [
          [0, 0.44],
          [-0.75, 0.36],
          [0.75, 0.36],
        ]) {
          const t = [sin(a) * l, cos(a) * l - 0.12],
            c = cos(a) * 0.07,
            d = sin(a) * 0.07,
            h = [t[0] * 0.5, (t[1] - 0.24) * 0.5]
          k.poly(WHITE, [
            [0, -0.3, 0],
            [h[0] + c, h[1] - d, 0],
            [...t, 0],
            [h[0] - c, h[1] + d, 0],
          ])
        }
      })
  })
}
// A sundial of a bench: a curved slab on two stones
function perch(k) {
  const n = k.far ? 3 : 9,
    P = (r, y) =>
      Array.from({ length: n + 1 }, (_, i) => {
        const a = (i / n - 0.5) * 1.1
        return [sin(a) * r, y, cos(a) * r - 3.0]
      })
  k.round(0.4, () =>
    k.loft((j) => (j === 2 ? ACC : SHELL), [P(3.35, 0.36), P(3.4, 0.38), P(3.4, 0.48), P(2.75, 0.48)])
  )
  k.near(() => {
    for (const x of [-1, 1]) k.box(FIELD, x - 0.2, -0.2, -0.35, x + 0.2, 0.36, 0.25, 'ud')
  })
}
// Stepping stones across a lawn, a bed of flowers with a white rim
function stones(k) {
  const r = dice(9)
  for (let i = 0; i < 6; i++) {
    const x = 0.28 * sin(i * 1.9),
      z = -i * 0.86,
      n = k.far ? 5 : 9
    k.at([x, 0, z], [1, 0, 0], [0, 1, 0], () =>
      k.lathe(
        FLOOR,
        [
          [0.34 + r() * 0.05, -0.1],
          [0.34, 0.05],
          [0.001, 0.06],
        ],
        n,
        0.4
      )
    )
  }
}
function bed(k) {
  const n = k.far ? 8 : 20,
    row = (r, y) =>
      Array.from({ length: n + 1 }, (_, i) => {
        const a = (i / n) * TAU
        return [sin(a) * r * 1.7, y, cos(a) * r]
      })
  k.round(0.5, () =>
    k.loft(
      (j) => (j < 2 ? WHITE : mat(PLAIN, 0x5a4634, { g: 0.1 })),
      [row(1.02, -0.2), row(1.0, 0.22), row(0.88, 0.22), row(0.86, 0.12)]
    )
  )
  const top = [
    [0.86, 0.1],
    [0.78, 0.32],
    [0.42, 0.42],
    [0.001, 0.44],
  ]
  k.round(1, () =>
    k.loft(
      mat(HEDGE, 0x54743a, { g: 0.1 }),
      top.map(([r, y]) => row(r, y))
    )
  )
  k.near(() => {
    const r = dice(31),
      N = k.level ? 26 : 64
    for (let i = 0; i < N; i++) {
      const a = i * 2.4,
        q = sqrt((i + 0.5) / N) * 0.8,
        x = sin(a) * q * 1.7,
        z = cos(a) * q,
        y = 0.36 + 0.12 * (1 - q) + r() * 0.1,
        s = 0.085 + r() * 0.035,
        m = q > 0.52 ? ACC : i % 3 ? mat(PLAIN, 0xf1ead8, { g: 0.2 }) : mat(PLAIN, 0xd9a23a, { g: 0.2 })
      {
        const o = unit([sin(a) * 0.9 + r() - 0.5, 0.75, cos(a) * 0.9 + r() - 0.5]),
          u = unit(cross([0, 1, 0], o)),
          v = cross(o, u)
        k.poly(
          m,
          Array.from({ length: 6 }, (_, j) => {
            const b = (j / 6) * TAU,
              R = s * (1 + 0.25 * (j & 1))
            return [0, 1, 2].map((i) => [x, y + s, z][i] + u[i] * cos(b) * R + v[i] * sin(b) * R)
          })
        )
        if (!k.level)
          k.poly(
            mat(PLAIN, 0xe0b04a, { g: 0.2 }),
            Array.from({ length: 4 }, (_, j) => {
              const b = (j / 4) * TAU,
                R = s * 0.34
              return [0, 1, 2].map(
                (i) => [x, y + s, z][i] + o[i] * 0.012 + u[i] * cos(b) * R + v[i] * sin(b) * R
              )
            })
          )
      }
    }
  })
}
// ---- Who works here. A drop of enamel on one wheel, a plain head with one dark visor
function robot(k, arms, hat, inside) {
  const q_ = inside ? (m) => ({ ...m, e: [0.24, 0.2, 0.145], h: 1 }) : (m) => m,
    CH = q_(CHROME),
    AC = q_(ACC)
  const n = k.far ? 6 : k.level ? 10 : 18,
    E = q_(mat(ENAMEL, 0xffffff, { t: 1, g: 0.8 })),
    W = q_(mat(PLAIN, 0xfbf7ee, { g: 0.6 })),
    VISOR = mat(ENAMEL, 0x15191b, { g: 1 })
  k.at([0, 0.24, 0], [0, 1, 0], [1, 0, 0], () =>
    k.lathe(
      (j) => (j === 1 ? DARK : CH),
      [
        [0.1, -0.09],
        [0.24, -0.07],
        [0.24, 0.07],
        [0.1, 0.09],
      ],
      k.far ? 6 : 14,
      0.4
    )
  )
  k.lathe(
    (j) => (j === 2 ? AC : j === 5 ? CH : E),
    [
      [0.05, 0.34],
      [0.27, 0.46],
      [0.36, 0.72],
      [0.365, 0.82],
      [0.3, 1.08],
      [0.13, 1.22],
      [0.09, 1.3],
    ],
    n,
    0.9
  )
  // the head: wider than high
  k.at([0, 1.52, 0], [1, 0, 0], [0, 1, 0], () => {
    const sec = (y, w, d) =>
        Array.from({ length: n + 1 }, (_, i) => {
          const a = (i / n) * TAU,
            p = (v, e) => Math.sign(v) * abs(v) ** e
          return [p(sin(a), 0.7) * w, y, p(cos(a), 0.7) * d]
        }),
      S = [
        [-0.25, 0.02, 0.02],
        [-0.23, 0.24, 0.18],
        [-0.1, 0.36, 0.27],
        [0.08, 0.36, 0.27],
        [0.2, 0.25, 0.19],
        [0.24, 0.02, 0.02],
      ].map((q) => sec(...q))
    k.round(0.9, () => k.loft(E, S))
    // no face: one band of dark glass round the front, narrower towards its ends
    const m = k.far ? 3 : k.level ? 6 : 12,
      p = (v, e) => Math.sign(v) * abs(v) ** e,
      at = (a, y) => [p(sin(a), 0.7) * 0.372, y, p(cos(a), 0.7) * 0.282],
      h = (a) => 0.078 * sqrt(max(0, 1 - (a / 1.38) ** 4))
    for (let i = 0; i < m; i++) {
      const a = ((i / m) * 2 - 1) * 1.36,
        b = (((i + 1) / m) * 2 - 1) * 1.36
      k.poly(VISOR, [at(a, 0.02 - h(a)), at(b, 0.02 - h(b)), at(b, 0.02 + h(b)), at(a, 0.02 + h(a))])
    }
    k.near(() =>
      k.lathe(
        CH,
        [
          [0.13, 0.225],
          [0.12, 0.262],
          [0.001, 0.268],
        ],
        12,
        0.6
      )
    )
  })
  for (const [a, b, c] of arms) {
    k.keep(() => k.tube(CH, [a, b, c], 0.032, k.far ? 3 : 5))
    k.near(() =>
      k.at(c, [1, 0, 0], [0, 1, 0], () =>
        k.lathe(
          AC,
          [
            [0.001, -0.07],
            [0.07, 0],
            [0.001, 0.07],
          ],
          7,
          2
        )
      )
    )
  }
}
function mower(k) {
  robot(k, [
    [
      [-0.32, 1.0, 0],
      [-0.42, 0.78, 0.25],
      [-0.26, 0.88, 0.62],
    ],
    [
      [0.32, 1.0, 0],
      [0.42, 0.78, 0.25],
      [0.26, 0.88, 0.62],
    ],
  ])
  k.keep(() => {
    k.rod(CHROME, [-0.34, 0.88, 0.62], [0.34, 0.88, 0.62], 0.02, 3)
    k.rod(CHROME, [-0.28, 0.88, 0.62], [-0.22, 0.26, 1.25], 0.02, 3)
    k.rod(CHROME, [0.28, 0.88, 0.62], [0.22, 0.26, 1.25], 0.02, 3)
  })
  k.at([0, 0.22, 1.35], [0, 1, 0], [1, 0, 0], () =>
    k.lathe(
      ACC,
      [
        [0.02, -0.34],
        [0.21, -0.34],
        [0.24, -0.28],
        [0.24, 0.28],
        [0.21, 0.34],
        [0.02, 0.34],
      ],
      k.far ? 6 : 14,
      0.5
    )
  )
  k.box(CHROME, -0.3, 0.4, 1.17, 0.3, 0.46, 1.45, 'd')
}
function griller(k) {
  robot(
    k,
    [
      [
        [-0.32, 1.0, 0],
        [-0.52, 0.86, 0.2],
        [-0.38, 1.02, 0.46],
      ],
      [
        [0.32, 1.0, 0],
        [0.6, 1.1, 0.12],
        [0.56, 1.5, 0.22],
      ],
    ],
    true
  )
  k.keep(() => k.rod(CHROME, [0.56, 1.46, 0.22], [0.6, 1.96, 0.3], 0.014, 3))
  k.near(() => k.box(CHROME, 0.53, 1.94, 0.26, 0.69, 2.16, 0.29, ''))
  k.at([-0.1, 0, 0.92], [1, 0, 0], [0, 1, 0], () => {
    k.lathe(
      (j) => (j < 3 ? ACC : DARK),
      [
        [0.04, 0.42],
        [0.26, 0.48],
        [0.38, 0.66],
        [0.4, 0.8],
        [0.36, 0.8],
        [0.3, 0.74],
        [0.001, 0.73],
      ],
      k.far ? 6 : 16,
      0.7
    )
    k.keep(() => {
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * TAU + 0.5
        k.rod(CHROME, [sin(a) * 0.16, 0.5, cos(a) * 0.16], [sin(a) * 0.42, 0, cos(a) * 0.42], 0.018, 3)
      }
    })
    k.near(() => {
      for (const [x, z] of [
        [-0.14, 0.1],
        [0.14, 0.08],
        [0, -0.14],
      ])
        k.at([x, 0.79, z], [1, 0, 0], [0, 1, 0], () =>
          k.lathe(
            mat(PLAIN, 0x6b3a22, { g: 0.3 }),
            [
              [0.07, 0],
              [0.08, 0.03],
              [0.001, 0.05],
            ],
            8,
            0.7
          )
        )
    })
  })
}
function waterer(k) {
  robot(k, [
    [
      [-0.32, 1.0, 0],
      [-0.46, 0.8, 0.12],
      [-0.36, 0.66, 0.36],
    ],
    [
      [0.32, 1.0, 0],
      [0.46, 0.92, 0.26],
      [0.22, 0.98, 0.58],
    ],
  ])
  k.at([0.18, 0.86, 0.74], [1, 0, 0], unit([0, 1, 0.35]), () => {
    k.lathe(
      (j) => (j ? SHELL : ACC),
      [
        [0.15, -0.16],
        [0.16, 0.12],
        [0.08, 0.15],
        [0.001, 0.15],
      ],
      k.far ? 5 : 12,
      0.6
    )
    k.near(() => {
      k.keep(() => k.rod(ACC, [0, -0.06, 0.13], [0, 0.2, 0.46], 0.022, 4, 0.03))
      k.tube(
        CHROME,
        [
          [0, 0.12, -0.06],
          [0, 0.3, -0.1],
          [0, 0.16, -0.24],
          [0, -0.06, -0.15],
        ],
        0.016,
        4
      )
    })
  })
}
// A dog, more or less. It walks on a lawn that hangs over the road
function robodog(k) {
  const E = mat(ENAMEL, 0xffffff, { t: 1, g: 0.8 }),
    VISOR = mat(ENAMEL, 0x15191b, { g: 1 }),
    n = k.far ? 6 : 12,
    sec = (z, w, h, y) =>
      Array.from({ length: n + 1 }, (_, i) => {
        const a = (i / n) * TAU
        return [sin(a) * w, y - cos(a) * h, z]
      })
  skin(
    k,
    (j) => (j === 2 ? ACC : E),
    [
      sec(-0.42, 0.05, 0.05, 0.52),
      sec(-0.36, 0.16, 0.15, 0.52),
      sec(-0.08, 0.17, 0.16, 0.52),
      sec(0.06, 0.17, 0.16, 0.52),
      sec(0.34, 0.19, 0.18, 0.55),
      sec(0.44, 0.08, 0.08, 0.58),
    ],
    0.8
  )
  k.keep(() => {
    for (const [x, z] of [
      [-0.12, -0.3],
      [0.12, -0.3],
      [-0.13, 0.3],
      [0.13, 0.3],
    ])
      k.rod(CHROME, [x, 0.42, z], [x * 1.2, 0.0, z + 0.03], 0.03, 3)
    k.rod(CHROME, [0, 0.6, -0.38], [0, 0.92, -0.58], 0.014, 3)
    k.rod(CHROME, [0, 0.62, 0.38], [0, 0.86, 0.54], 0.05, 4)
  })
  k.near(() => {
    for (const [x, z] of [
      [-0.12, -0.3],
      [0.12, -0.3],
      [-0.13, 0.3],
      [0.13, 0.3],
    ])
      k.box(E, x * 1.2 - 0.05, 0, z - 0.05, x * 1.2 + 0.05, 0.07, z + 0.12, '')
  })
  k.at([0, 0.92, 0.6], [1, 0, 0], [0, 1, 0], () => {
    k.box(E, -0.15, -0.13, -0.16, 0.15, 0.14, 0.14, '')
    k.box(E, -0.09, -0.12, 0.14, 0.09, 0.02, 0.34, 'b')
    k.near(() => {
      k.box(DARK, -0.04, -0.03, 0.34, 0.04, 0.03, 0.37, 'b')
      k.box(VISOR, -0.155, 0.02, -0.02, 0.155, 0.1, 0.15, '')
    })
  })
}
// The house with the double garage. One drives in at the front (z>0) and out at the back: 8.2 m wide, 14.4 m long, nowhere lower than 3.4 m.
// Origin on the floor in the middle of the garage. The living room lies to the right under the same roof
function garagehouse(k) {
  const V = 4.35,
    x0 = -5.3,
    x1 = 12.6,
    yv = 3.72,
    Y = (x) => (x < V ? yv + (V - x) * 0.15 : yv + (x - V) * 0.135),
    z0 = -7.2,
    z1 = 7.2,
    zb = -5.2,
    zf = 2.6,
    F = 0.16
  shell(
    k,
    (u, v) => {
      const x = u < 0.55 ? mix(x0, V, u / 0.55) : mix(V, x1, (u - 0.55) / 0.45),
        e = abs(x - V) / 9
      return [
        x,
        Y(x) + 0.32,
        mix(
          x <= V + 0.01 ? z1 + 0.7 + 0.5 * e : mix(z1 + 0.7, zf + 1.6, min(1, (x - V) / 2.2)),
          x <= V + 0.01 ? z0 - 0.6 : mix(z0 - 0.6, zb - 0.8, min(1, (x - V) / 2.2)),
          v
        ),
      ]
    },
    6,
    3,
    { t: 0.32, flat: true, a: 0.2, top: SECOND, under: CREAM, rim: ACC }
  )
  // the two long walls. Left: stone below, a ribbon of glass, right: walnut, a door into the house
  k.box(FIELD, -4.55, -0.5, z0, -4.15, 1.2, z1, 'dlrfb', 1.5)
  for (const [a, b] of [
    [-4.17, 1],
    [-4.53, -1],
  ])
    glazing(
      k,
      b > 0
        ? [
            [a, z1],
            [a, 2.4],
            [a, -2.4],
            [a, z0],
          ]
        : [
            [a, z0],
            [a, -2.4],
            [a, 2.4],
            [a, z1],
          ],
      1.2,
      () => 2.5,
      { id: 44, bar: 0.1, scale: 0.6 }
    )
  k.box(WHITE, -4.5, 2.5, z0, -4.2, Y(-4.3) + 0.02, z1, 'dlrfb')
  panel(k, WALNUT, [4.15, z0], [4.15, z1], -0.3, yv - 0.02)
  panel(k, WALNUT, [4.5, z1], [4.5, zf], -0.4, yv)
  panel(k, WALNUT, [4.5, zb], [4.5, z0], -0.4, yv)
  k.box(ACC, 4.13, -0.3, z1 - 0.02, 4.52, yv, z1 + 0.1, 'dlr')
  k.box(ACC, 4.13, -0.3, z0 - 0.1, 4.52, yv, z0 + 0.02, 'dlrf')
  k.box(ACC, -4.57, -0.3, z1 - 0.02, -4.13, Y(-4.3), z1 + 0.1, 'dlr')
  k.box(ACC, -4.57, -0.3, z0 - 0.1, -4.13, Y(-4.3), z0 + 0.02, 'dlrf')
  k.at([4.14, 0, 0.4], [0, 0, 1], [0, 1, 0], () => portal(k, 0, 0.02, 0.02, 1.05, 2.2))
  // a beam along the ceiling between the bays, tubes of light over each: from far off a bright spot in the dark
  k.box(WHITE, -0.14, 4.12, z0 + 0.2, 0.14, Y(0) + 0.03, z1 - 0.2, 'u')
  for (const x of [-2.1, 2.1])
    for (const z of [-4.6, 0, 4.6]) {
      k.box(lamp(0xffe6bd, 2.4), x - 0.1, Y(x) - 0.16, z - 1.3, x + 0.1, Y(x) - 0.08, z + 1.3, 'u')
      k.light([x, Y(x) - 0.5, z], 0xffdfae, { h: 0.12, reach: 7, power: 3.2, halo: 0.4 })
    }
  // tools on the wall, a workbench, tyres: seen in passing
  k.near(() => {
    k.box(WALNUT, 3.5, 0.78, -5.8, 4.13, 0.86, -3.2, '')
    k.box(WHITE, 3.6, 0.05, -5.7, 3.7, 0.78, -5.6, 'du')
    k.box(WHITE, 3.6, 0.05, -3.4, 3.7, 0.78, -3.3, 'du')
    k.box(ACC, 3.98, 1.5, -5.6, 4.12, 2.3, -3.4, 'r')
  })
  // living room to the right: glass to the roof, stone chimney through it, a terrace in front
  glazing(
    k,
    [
      [6.2, zf],
      [7.7, zf],
      [9.2, zf],
      [10.7, zf],
      [12.0, zf],
    ],
    F,
    (x) => Y(x) - 0.02,
    { id: 40, scale: 0.82, mid: 3, rails: [2.6], bar: 0.1, h: 0.42 }
  )
  panel(k, WALNUT, [4.5, zf - 0.05], [6.2, zf - 0.05], F, Y(4.5), Y(6.2))
  k.box(FIELD, 5.0, -0.4, zf - 2.6, 5.9, 6.0, zf + 1.2, 'd', 1.5)
  k.box(WHITE, 4.9, 6.0, zf - 2.7, 6.0, 6.12, zf + 1.3, 'd')
  panel(k, WALNUT, [12.0, zf], [12.0, zb], -0.4, Y(12) - 0.02)
  glazing(
    k,
    [
      [12.0, zb],
      [9.4, zb],
      [6.8, zb],
      [4.5, zb],
    ],
    F,
    (x) => Y(x) - 0.02,
    { id: 42, bar: 0.1, scale: 0.7 }
  )
  k.box(FLOOR, 4.5, -0.4, zf - 0.6, 12.2, F - 0.02, zf + 2.4, 'db', 3)
  k.box(FIELD, 6.6, -0.4, zf + 2.4, 11.6, 0.55, zf + 3.2, 'd', 1.5)
  k.near(() => {
    for (let i = 0; i < 6; i++)
      clump(
        k,
        7.1 + i * 0.8,
        0.74,
        zf + 2.8,
        0.42,
        0.34,
        6,
        i + 3,
        paint(M.leaf, [0x5c7a45, 0x6d8a4c, 0x51703f][i % 3])
      )
  })
}
// ---- Behind the shops. The working side of the town, along the second street: front at z=0 on the pavement, doors open, somebody at work.
const HEDGE_ = mat(HEDGE, 0x3f5c2c, { g: 0.08 })
const DAY = (c = 0xcf934f, p = 0x9a6a3a) => lamp(c, 1, PLAIN, p),
  SHEET = mat(RIB, 0xffffff, { t: 3, g: 0.5 }),
  RIBS = mat(RIB, 0xffffff, { t: 2, g: 0.4 }),
  CRATE = mat(PLANK, 0xa9804f, { g: 0.15 }),
  SUNNY = mat(PLAIN, 0xdfa93a, { g: 0.4 }),
  SEA = mat(PLAIN, 0x3f9d98, { g: 0.4 })
// a flat roof with a thin bright lip, gravel on it
const lid = (k, x0, x1, z0, z1, y, rim = ACC, t = 0.26) => {
  k.box(WHITE, x0, y, z0, x1, y + t, z1, 'u')
  k.box(PEBBLE, x0 + 0.02, y + t - 0.1, z0 + 0.02, x1 - 0.02, y + t - 0.04, z1 - 0.02, 'dlrfb')
  k.box(rim, x0 - 0.02, y + 0.07, z1, x1 + 0.02, y + t - 0.05, z1 + 0.05, 'b')
}
// A window in a plain wall, seen from +z: frame, glass or a room, a sill, perhaps a blind half down
const window_ = (k, x0, x1, y0, y1, id = 0, blind = 0) => {
  const f = 0.07
  k.box(WHITE, x0 - f, y0 - f, -0.02, x1 + f, y1 + f, 0.05, 'dbf')
  const q = [
      [x0, y0, 0.055],
      [x1, y0, 0.055],
      [x1, y1, 0.055],
      [x0, y1, 0.055],
    ],
    w = (x1 - x0) * 0.8,
    h = (y1 - y0) * 0.8
  if (id)
    k.poly(
      room(id),
      q,
      [
        [0.3, 0.18],
        [0.3 + w, 0.18],
        [0.3 + w, 0.18 + h],
        [0.3, 0.18 + h],
      ],
      null,
      [
        [0.5, 0.5],
        [0.5, 0.5],
        [0.5, 0.5],
        [0.5, 0.5],
      ]
    )
  else k.poly(PANE, q)
  k.near(() => {
    if (blind) k.box(blind > 1 ? ACC : CREAM, x0, mix(y1, y0, 0.42), 0.056, x1, y1, 0.075, 'd')
    k.box(WHITE, (x0 + x1) / 2 - 0.03, y0, 0.056, (x0 + x1) / 2 + 0.03, y1, 0.085, 'bf')
    k.box(WHITE, x0 - 0.14, y0 - 0.16, -0.02, x1 + 0.14, y0 - f, 0.2, '')
  })
}
// The back of a house: a door for the bins, windows in every storey with one of them lit, pipes, the box that cools the shop, washing on a line
const rear = (k, W, D, H, seed) =>
  k.at([0, 0, -D], [-1, 0, 0], [0, 1, 0], () => {
    const n = max(1, floor((H - 0.6) / 2.75)),
      r = (i) => ((seed * 7 + i * 13) % 17) / 17
    k.poly(ACC, [
      [-W, -0.45, 0.012],
      [W, -0.45, 0.012],
      [W, 1.05, 0.012],
      [-W, 1.05, 0.012],
    ])
    for (let j = 0; j < n; j++) {
      const y = 1.35 + j * 2.85,
        h = min(1.25, H - y - 0.35)
      if (h < 0.5) break
      let x = -W + 1.0,
        i = 0
      while (x < W - 1.7) {
        const w = j ? 1.5 : 1.15,
          door = !j && i === 1
        if (door) portal(k, x + 0.6, 0.0, -0.4, 1.1, 2.45, seed % 2 ? SUNNY : SEA)
        else
          window_(
            k,
            x,
            x + w,
            y,
            y + h,
            i === (seed + j) % 3 ? 41 + ((seed + j) % 4) : 0,
            r(i + j * 5) > 0.6 ? 1 + (seed % 2) : 0
          )
        x += w + 0.95 + r(i) * 0.5
        i++
      }
    }
    k.near(() => {
      k.keep(() => {
        k.rod(WHITE, [W - 0.35, -0.3, 0.09], [W - 0.35, H, 0.09], 0.055, 4)
        k.rod(CHROME, [-W + 0.4, -0.3, 0.08], [-W + 0.4, H * 0.62, 0.08], 0.04, 4)
        k.rod(CHROME, [-W + 0.4, H * 0.62, 0.08], [-W + 1.4, H * 0.62, 0.08], 0.04, 4)
      })
      k.box(WHITE, W - 1.5, 0.25, 0.02, W - 0.6, 1.0, 0.46, 'd')
      k.at([W - 1.05, 0.625, 0.47], [1, 0, 0], [0, 0, 1], () =>
        k.lathe(
          DARK,
          [
            [0.29, 0],
            [0.001, 0.01],
          ],
          k.level ? 7 : 12,
          0.2
        )
      )
      if (!k.level || H > 4) {
        const y = min(H - 0.25, 3.15),
          A = -W + 0.5,
          B = W - 0.9
        k.keep(() => {
          for (const x of [A, B]) k.rod(WHITE, [x, y, 0.0], [x, y, 0.75], 0.03, 4)
          k.rod(CHROME, [A, y, 0.68], [B, y, 0.68], 0.012, 3)
        })
        const M_ = [ACC, WHITE, SUNNY, CREAM, SEA]
        let x = A + 0.3 + r(3)
        for (let i = 0; x < B - 1; i++) {
          const w = [0.8, 1.2, 0.55, 0.9][(i + seed) % 4]
          cloth(k, M_[(i * 2 + seed) % 5], x, w, y - 0.02, [0.7, 0.95, 1.05][(i + seed) % 3], 0.68, i * 1.7)
          x += w + 0.16 + (r(i + 7) > 0.7 ? 1.3 : 0)
        }
      }
    })
  })
// the side walls, seen by whoever comes along the street: a dado in the colour of the house, the sprig of the town, a pipe down the corner
const gable = (k, W, z, D, H, m = ACC, what = true) => {
  for (const s of [1, -1]) {
    const x = s * (W + 0.015),
      q = [
        [x, -0.45, z],
        [x, -0.45, -D],
        [x, 1.05, -D],
        [x, 1.05, z],
      ]
    k.poly(m, s > 0 ? q : q.reverse())
    k.near(() => {
      const t = [
        [x + s * 0.01, 1.05, z],
        [x + s * 0.01, 1.05, -D],
        [x + s * 0.01, 1.13, -D],
        [x + s * 0.01, 1.13, z],
      ]
      k.poly(WHITE, s > 0 ? t : t.reverse())
      if (what)
        k.at([x, min(2.35, H - 1.0), (z - D) / 2 + 0.6], [0, 0, -s], [0, 1, 0], () =>
          mark(k, 0.82, m, WHITE, SUNNY, 0.05)
        )
      k.keep(() => k.rod(WHITE, [x + s * 0.06, -0.3, -D + 0.5], [x + s * 0.06, H, -D + 0.5], 0.05, 4))
    })
    if (H > 3 && D + z > 4.5)
      k.at([s * W, 0, 0], [0, 0, -s], [0, 1, 0], () => {
        const at_ = (v) => -s * v
        for (let j = 0; j < max(1, floor((H - 0.6) / 2.75)); j++) {
          const y = 1.45 + j * 2.85,
            h = min(1.2, H - y - 0.4)
          if (h > 0.5)
            for (const v of j ? [-D + 1.7, (z - D) / 2 + 0.8] : [-D + 1.7]) {
              const c = at_(v)
              window_(k, c - 0.65, c + 0.65, y, y + h, j && s > 0 ? 43 : 0, s > 0 ? 0 : 1)
            }
        }
      })
  }
}
// lamp on a swan's neck over a door
const swan = (k, x, y) => {
  k.near(() => {
    k.keep(() =>
      k.tube(
        CHROME,
        [
          [x, y, 0],
          [x, y + 0.28, 0.18],
          [x, y + 0.3, 0.46],
          [x, y + 0.16, 0.6],
        ],
        0.022,
        4
      )
    )
    k.at([x, y + 0.06, 0.62], [1, 0, 0], [0, 1, 0], () =>
      k.lathe(
        (j) => (j ? ACC : lamp(0xffe0a8, 1)),
        [
          [0.001, -0.06],
          [0.17, -0.02],
          [0.06, 0.1],
          [0.001, 0.14],
        ],
        9,
        1
      )
    )
  })
  k.light([x, y, 0.7], 0xffd9a0, { h: 0.3, reach: 6, power: 4, halo: 0.8 })
}
const crates = (k, x, z, n = 3) =>
  k.near(() => {
    for (let i = 0; i < n; i++) {
      const y = i < 2 ? 0 : 0.42,
        X = x + (i % 2) * 0.62 + (i === 2 ? 0.3 : 0)
      k.box(CRATE, X, y, z, X + 0.56, y + 0.4, z + 0.44, 'd')
      if (!k.level)
        for (let j = 0; j < 2; j++)
          k.box(
            DARK,
            X - 0.005,
            y + 0.1 + j * 0.15,
            z + 0.442,
            X + 0.565,
            y + 0.13 + j * 0.15,
            z + 0.446,
            'b'
          )
    }
  })
const can = (k, x, z, m = CHROME, s = 1) =>
  k.near(() =>
    k.at([x, 0, z], [1, 0, 0], [0, 1, 0], () =>
      k.lathe(
        m,
        [
          [0.17 * s, 0],
          [0.18 * s, 0.52 * s],
          [0.1 * s, 0.66 * s],
          [0.1 * s, 0.78 * s],
          [0.13 * s, 0.8 * s],
          [0.001, 0.82 * s],
        ],
        9,
        0.7
      )
    )
  )
const wheel = (k, m, p, r, t) =>
  k.keep(() =>
    k.tube(
      m,
      Array.from({ length: k.level ? 7 : 12 }, (_, i) => [
        p[0] + cos((i / (k.level ? 7 : 12)) * TAU) * r,
        p[1] + sin((i / (k.level ? 7 : 12)) * TAU) * r,
        p[2],
      ]),
      t,
      3,
      true
    )
  )
function bike(k, x, z, m) {
  k.near(() => {
    const y = 0.33
    wheel(k, DARK, [x - 0.52, y, z], 0.31, 0.025)
    wheel(k, DARK, [x + 0.52, y, z], 0.31, 0.025)
    k.keep(() => {
      const A = [x - 0.52, y, z],
        B = [x + 0.52, y, z],
        C = [x - 0.12, y, z],
        D = [x - 0.24, 0.86, z],
        E = [x + 0.36, 0.88, z]
      for (const [a, b] of [
        [A, C],
        [A, D],
        [C, D],
        [C, E],
        [D, E],
        [E, B],
      ])
        k.rod(m, a, b, 0.026, 3)
      k.rod(CHROME, [x + 0.34, 1.02, z - 0.22], [x + 0.34, 1.02, z + 0.22], 0.018, 3)
      k.rod(m, E, [x + 0.34, 1.02, z], 0.02, 3)
    })
    k.box(DARK, x - 0.38, 0.9, z - 0.07, x - 0.12, 0.96, z + 0.07, '')
  })
}
// cloth on a line, blown a little by the turning town: one sheet from x to x+w, seen from both sides
const cloth = (k, m, x, w, y, h, z, s) => {
  const n = k.level ? 2 : 4,
    row = (y) =>
      Array.from({ length: n + 1 }, (_, i) => [
        x + (w * i) / n,
        y,
        z + 0.1 * sin((i / n) * 5 + s) * (y < 2 ? 1.6 : 0.4),
      ]),
    A = row(y),
    B = row(y - h)
  k.round(1, () => {
    k.loft(m, [B, A])
    k.loft(m, [[...B].reverse(), [...A].reverse()])
  })
}
// Two garages, one door half way up: light inside, a bench, somebody has been busy
function backgarage(k) {
  const W = 4.3,
    H = 3.25,
    D = 6.2,
    T = 2.55
  for (const [a, b] of [
    [-W, -3.7],
    [-0.55, 0.55],
    [3.7, W],
  ])
    k.box(SECOND, a, -0.5, -0.3, b, T, 0, 'd')
  k.box(SECOND, -W, T, -0.3, W, H, 0, 'd')
  for (const x of [-W, W]) panel(k, SECOND, x > 0 ? [x, 0] : [x, -D], x > 0 ? [x, -D] : [x, 0], -0.5, H)
  panel(k, CREAM, [W, -D], [-W, -D], -0.5, H)
  rear(k, W, D, H, 1)
  lid(k, -W - 0.35, W + 0.35, -D - 0.3, 0.75, H)
  k.box(SHEET, -3.7, 0, -0.22, -0.55, T, -0.12, 'db')
  k.near(() => {
    k.box(CHROME, -2.35, 0.55, -0.12, -1.9, 0.62, -0.06, 'b')
  })
  gable(k, W, 0, D, H)
  // the other one stands open
  k.poly(DAY(), [
    [0.55, 0, -D * 0.62],
    [3.7, 0, -D * 0.62],
    [3.7, T, -D * 0.62],
    [0.55, T, -D * 0.62],
  ])
  k.poly(DAY(0x9a6430), [
    [0.55, 0, -0.3],
    [0.55, 0, -D * 0.62],
    [0.55, T, -D * 0.62],
    [0.55, T, -0.3],
  ])
  k.poly(DAY(0x9a6430), [
    [3.7, 0, -D * 0.62],
    [3.7, 0, -0.3],
    [3.7, T, -0.3],
    [3.7, T, -D * 0.62],
  ])
  k.poly(DAY(0x8a5c30), [
    [0.55, 0.01, -0.3],
    [3.7, 0.01, -0.3],
    [3.7, 0.01, -D * 0.62],
    [0.55, 0.01, -D * 0.62],
  ])
  k.box(SHEET, 0.55, 1.95, -0.3, 3.7, T, -0.2, 'db')
  k.poly(SHEET, [
    [0.55, 1.7, 0.62],
    [3.7, 1.7, 0.62],
    [3.7, 1.98, -0.22],
    [0.55, 1.98, -0.22],
  ])
  k.poly(WHITE, [
    [3.7, 1.68, 0.62],
    [0.55, 1.68, 0.62],
    [0.55, 1.96, -0.22],
    [3.7, 1.96, -0.22],
  ])
  k.near(() => {
    const z = -D * 0.62 + 0.1
    k.box(DARK, 0.9, 0.85, z, 3.3, 0.93, z + 0.55, 'b')
    for (const x of [1.0, 3.15]) k.box(DARK, x, 0, z + 0.1, x + 0.08, 0.85, z + 0.45, 'du')
    for (let i = 0; i < 5; i++)
      k.box(i % 2 ? ACC : DARK, 1.1 + i * 0.42, 1.35, z, 1.16 + i * 0.42, 1.75 + 0.1 * (i % 3), z + 0.05, 'b')
    for (let i = 0; i < 3; i++)
      k.at([3.2, 0.12 + i * 0.22, -1.0], [1, 0, 0], [0, 1, 0], () =>
        k.lathe(
          DARK,
          [
            [0.18, -0.1],
            [0.34, -0.08],
            [0.36, 0],
            [0.34, 0.09],
            [0.18, 0.1],
          ],
          10,
          0.8
        )
      )
    k.at([2.1, 2.15, -2], [1, 0, 0], [0, 1, 0], () =>
      k.lathe(
        (j) => (j ? ACC : lamp(0xffe9c0, 1)),
        [
          [0.001, -0.05],
          [0.24, -0.02],
          [0.05, 0.16],
          [0.001, 0.2],
        ],
        10,
        0.8
      )
    )
  })
  can(k, -4.0, 0.28, ACC, 1.15)
  swan(k, 0, 2.62)
  k.light([2.1, 1.8, -1.2], 0xffc070, { h: 0.2, reach: 6, power: 5, halo: 0 })
}
// The kitchen of the diner: a long window with the lamps on, a striped awning, two flues, crates by the door
function backkitchen(k) {
  const W = 4.7,
    H = 3.5,
    D = 6.6
  k.box(FIELD, -W, -0.5, -0.4, 1.0, 1.0, 0, 'd', 1.5)
  k.box(SECOND, -W, 2.55, -0.4, W, H, 0, 'd')
  k.box(SECOND, 1.0, -0.5, -0.4, W, 2.55, 0, 'd')
  k.box(SECOND, -W, 1.0, -0.4, -4.2, 2.55, 0, 'du')
  glazing(
    k,
    [
      [-4.2, -0.05],
      [-2.5, -0.05],
      [-0.8, -0.05],
      [1.0, -0.05],
    ],
    1.0,
    () => 2.55,
    { id: 41, scale: 0.95, v0: 0.4, mid: 4, h: 1, bar: 0.08 }
  )
  for (const x of [-W, W]) panel(k, SECOND, x > 0 ? [x, 0] : [x, -D], x > 0 ? [x, -D] : [x, 0], -0.5, H)
  panel(k, CREAM, [W, -D], [-W, -D], -0.5, H)
  rear(k, W, D, H, 2)
  lid(k, -W - 0.3, W + 0.3, -D - 0.3, 0.55, H, WHITE)
  gable(k, W, 0, D, H)
  const n = k.far ? 1 : 8,
    x0 = -4.4,
    w = 5.6 / n
  for (let i = 0; i < n; i++) {
    const m = i & 1 ? WHITE : ACC,
      a = x0 + i * w,
      b = a + w
    k.poly(m, [
      [a, 2.42, 0.85],
      [b, 2.42, 0.85],
      [b, 2.86, 0.02],
      [a, 2.86, 0.02],
    ])
    k.near(() =>
      k.poly(m, [
        [a, 2.26, 0.86],
        [b, 2.26, 0.86],
        [b, 2.42, 0.85],
        [a, 2.42, 0.85],
      ])
    )
  }
  portal(k, 2.4, 0, 0.0, 1.05, 2.15)
  k.near(() => {
    k.box(WHITE, 1.7, 2.32, 0, 3.1, 2.42, 0.9, 'b')
    k.box(DECK, 1.75, -0.1, 0, 3.05, 0.1, 0.5, 'db')
  })
  swan(k, 3.6, 2.25)
  k.keep(() => {
    for (const [x, h] of [
      [-2.6, 1.7],
      [-1.4, 2.3],
    ])
      k.at([x, H + 0.1, -2.4], [1, 0, 0], [0, 1, 0], () =>
        k.lathe(
          CHROME,
          [
            [0.26, 0],
            [0.26, h],
            [0.44, h + 0.05],
            [0.1, h + 0.32],
            [0.001, h + 0.33],
          ],
          k.far ? 4 : 10,
          0.6
        )
      )
  })
  crates(k, 3.3, 0.05, 3)
  can(k, 1.35, 0.25)
  can(k, 1.72, 0.3, CHROME, 0.85)
  k.light([-1.6, 2.0, 0.5], 0xffd9a0, { h: 0.28, reach: 6, power: 4, halo: 0 })
}
// Washing day behind a wall of pierced blocks
function laundry(k) {
  const W = 4.3
  k.box(SCREEN, -W, -0.5, -0.22, 1.4, 1.45, 0, 'd', 1)
  k.box(SCREEN, 2.6, -0.5, -0.22, W, 1.45, 0, 'd', 1)
  k.box(WHITE, -W - 0.05, 1.45, -0.27, 1.45, 1.55, 0.05, 'd')
  k.box(WHITE, 2.55, 1.45, -0.27, W + 0.05, 1.55, 0.05, 'd')
  k.near(() => {
    for (let i = 0; i < 6; i++) k.box(ACC, 1.46 + i * 0.19, 0.12, -0.14, 1.58 + i * 0.19, 1.25, -0.08, '')
  })
  for (const [z, o] of [
    [-1.5, 0],
    [-3.1, 2],
  ]) {
    k.keep(() => {
      for (const x of [-3.9, 3.9]) {
        k.rod(WHITE, [x, -0.4, z], [x, 3.15, z], 0.05, k.far ? 3 : 5)
        k.rod(WHITE, [x, 3.05, z - 0.5], [x, 3.05, z + 0.5], 0.035, 3)
      }
      k.near(() => k.rod(CHROME, [-3.9, 3.05, z], [3.9, 3.05, z], 0.012, 3))
    })
    const M_ = [WHITE, ACC, CREAM, SUNNY, SECOND, WHITE, SEA]
    let x = -3.5
    for (let i = 0; x < 3.0; i++) {
      const w = [1.5, 0.7, 1.2, 0.8, 1.4][(i + o) % 5]
      cloth(k, M_[(i + o) % 7], x, min(w, 3.6 - x), 3.02, [1.45, 0.8, 1.3, 0.95, 1.5][(i + o) % 5], z, i + o)
      x += w + 0.16
    }
  }
  k.near(() => {
    k.box(CRATE, -0.6, 0, -2.5, 0.2, 0.38, -1.9, 'd')
    for (const [x, z, s] of [
      [-3.8, -0.65, 0.5],
      [-2.9, -0.6, 0.4],
      [3.7, -0.65, 0.5],
    ])
      clump(k, x, 0.45 * s + 0.1, z, 0.6 * s, 0.6 * s, 7, round(x * 9) + 77, paint(M.leaf, 0x4f7038))
  })
}
// The dock of the stores: a shed of ribbed sheet, a platform under a hood, one gate half up
function backdock(k) {
  const W = 5.0,
    H = 4.8,
    D = 7.5,
    z = -1.5
  k.box(RIBS, -W, 3.15, z - 0.3, W, H, z, 'd')
  for (const [a, b] of [
    [-W, -3.7],
    [-0.7, W],
  ])
    k.box(RIBS, a, -0.5, z - 0.3, b, 3.15, z, 'du')
  for (const x of [-W, W]) panel(k, RIBS, x > 0 ? [x, z] : [x, -D], x > 0 ? [x, -D] : [x, z], -0.5, H)
  panel(k, CREAM, [W, -D], [-W, -D], -0.5, H)
  rear(k, W, D, H, 3)
  lid(k, -W - 0.2, W + 0.2, -D - 0.2, z + 0.25, H, WHITE)
  gable(k, W, z, D, H, WHITE)
  k.box(DECK, -4.4, -0.5, z, 1.6, 0.85, -0.05, 'db')
  k.box(SUNNY, -4.4, 0.68, -0.05, 1.6, 0.85, -0.01, 'b')
  k.box(SHEET, -3.7, 2.05, z - 0.22, -0.7, 3.15, z - 0.12, 'db')
  k.poly(DAY(), [
    [-3.7, 0.85, z - 2.2],
    [-0.7, 0.85, z - 2.2],
    [-0.7, 3.1, z - 2.2],
    [-3.7, 3.1, z - 2.2],
  ])
  k.poly(DAY(0x9a6430), [
    [-3.7, 0.85, z - 0.3],
    [-3.7, 0.85, z - 2.2],
    [-3.7, 3.1, z - 2.2],
    [-3.7, 3.1, z - 0.3],
  ])
  k.poly(DAY(0x9a6430), [
    [-0.7, 0.85, z - 2.2],
    [-0.7, 0.85, z - 0.3],
    [-0.7, 3.1, z - 0.3],
    [-0.7, 3.1, z - 2.2],
  ])
  k.poly(DAY(0x8a5c30), [
    [-3.7, 0.86, z - 0.3],
    [-0.7, 0.86, z - 0.3],
    [-0.7, 0.86, z - 2.2],
    [-3.7, 0.86, z - 2.2],
  ])
  k.at([0, 0.86, z - 1.9], [1, 0, 0], [0, 1, 0], () => crates(k, -3.4, 0, 3))
  k.at([0, 0.86, -1.0], [1, 0, 0], [0, 1, 0], () => crates(k, -0.3, 0, 3))
  shell(
    k,
    (u, v) => {
      const x = mix(-4.7, 1.9, u)
      return [x, 3.45 + 0.5 * (1 - v) + 0.1 * sin(u * PI * 4) ** 2, mix(0.35, z, v)]
    },
    k.far ? 2 : 8,
    1,
    { t: 0.1, flat: true, a: 0.6, top: ACC, under: WHITE, rim: WHITE }
  )
  k.at([3.2, 2.45, z + 0.05], [1, 0, 0], [0, 1, 0], () => mark(k, 1.05, WHITE, ACC, SUNNY, 0.06))
  portal(k, 2.4, z, 0, 1.0, 2.1)
  can(k, 4.2, z + 0.4, ACC, 1.2)
  can(k, 3.75, z + 0.55, SEA, 1.2)
  swan(k, 2.4, 2.5)
  k.light([-2.2, 2.2, z - 1], 0xffc070, { h: 0.2, reach: 6, power: 5, halo: 0 })
}
// Two storeys over a workshop, a stair up the outside, light in the upper window
function backstairs(k) {
  const W = 4.0,
    H = 6.0,
    D = 6.2
  k.box(SECOND, -W, -0.5, -0.35, W, 0.9, 0, 'du')
  k.box(SECOND, -W, 2.35, -0.35, W, 3.8, 0, 'd')
  for (const [a, b, y0, y1] of [
    [-W, -3.4, 0.9, 2.35],
    [-0.6, W, 0.9, 2.35],
    [-W, -1.5, 3.8, 5.2],
    [2.7, W, 3.8, 5.2],
  ])
    k.box(SECOND, a, y0, -0.35, b, y1, 0, 'du')
  k.box(SECOND, -W, 5.2, -0.35, W, H, 0, 'd')
  glazing(
    k,
    [
      [-3.4, -0.05],
      [-2.0, -0.05],
      [-0.6, -0.05],
    ],
    0.9,
    () => 2.35,
    { id: 44, scale: 0.95, v0: 0.35, h: 1, bar: 0.08 }
  )
  glazing(
    k,
    [
      [-1.5, -0.05],
      [0.6, -0.05],
      [2.7, -0.05],
    ],
    3.8,
    () => 5.2,
    { id: 41, scale: 0.95, v0: 0.4, h: 1, bar: 0.08 }
  )
  for (const x of [-W, W]) panel(k, SECOND, x > 0 ? [x, 0] : [x, -D], x > 0 ? [x, -D] : [x, 0], -0.5, H)
  panel(k, CREAM, [W, -D], [-W, -D], -0.5, H)
  rear(k, W, D, H, 4)
  shell(
    k,
    (u, v) => {
      const x = mix(-W - 0.4, W + 0.4, u)
      return [x, H + 0.3 + 0.55 * abs(u - 0.45), mix(0.7, -D - 0.3, v)]
    },
    4,
    1,
    { t: 0.24, flat: true, a: 0.2, top: PEBBLE, under: CREAM, rim: ACC }
  )
  gable(k, W, 0, D, H)
  // the stair: from the right foot up to the landing on the left
  const n = k.far ? 4 : 12
  for (let i = 0; i < n; i++) {
    const f = (i + 0.5) / n,
      x = mix(3.8, -1.7, f)
    k.box(DECK, x - 0.26, f * 3.1 - 0.05, 0.03, x + 0.26, f * 3.1 + 0.04, 0.78, 'b')
  }
  k.box(DECK, -3.6, 3.0, 0.0, -1.6, 3.14, 0.85, 'b')
  k.keep(() => {
    for (const z of [0.78])
      for (const [a, b] of [
        [
          [3.8, 1.0, z],
          [-1.7, 4.05, z],
        ],
        [
          [-1.7, 4.05, z],
          [-3.6, 4.05, z],
        ],
        [
          [-3.6, 4.05, z],
          [-3.6, 4.05, 0],
        ],
        [
          [3.8, 0, z],
          [3.8, 1.0, z],
        ],
        [
          [-1.7, 0, z],
          [-1.7, 4.05, z],
        ],
        [
          [-3.6, 0, z],
          [-3.6, 4.05, z],
        ],
      ])
        k.rod(WHITE, a, b, 0.032, 3)
  })
  portal(k, -2.6, 0, 3.14, 1.0, 2.0)
  portal(k, 2.2, 0, 0, 1.0, 2.1)
  k.near(() => {
    cloth(k, ACC, -1.2, 0.8, 2.95, 0.7, 0.62, 1)
    cloth(k, WHITE, -0.25, 0.9, 2.45, 0.8, 0.62, 3)
  })
  bike(k, -0.2, 0.35, ACC)
  swan(k, -2.6, 5.45)
  k.light([0.6, 4.6, 0.5], 0xffd9a0, { h: 0.28, reach: 6, power: 4, halo: 0 })
}
// Where the bins stand. One of the household puts them out, and is pleased about it
function binnook(k) {
  k.box(SCREEN, -1.9, -0.5, -2.0, 1.9, 1.75, -1.8, 'd', 1)
  k.box(WHITE, -1.95, 1.75, -2.05, 1.95, 1.85, -1.75, 'd')
  for (const x of [-1.9, 1.75]) k.box(FIELD, x, -0.5, -2.0, x + 0.15, 1.6, 0, 'd', 1.5)
  const bin = (x, z, m) =>
    k.at([x, 0, z], [1, 0, 0], [0, 1, 0], () =>
      k.lathe(
        (j) => (j > 1 ? CHROME : m),
        [
          [0.26, 0.02],
          [0.32, 0.8],
          [0.35, 0.82],
          [0.34, 0.9],
          [0.1, 1.02],
          [0.001, 1.04],
        ],
        k.far ? 5 : 12,
        0.6
      )
    )
  bin(-1.2, -1.25, ACC)
  bin(-0.45, -1.3, SEA)
  bin(0.35, -0.05, SUNNY)
  k.at([0.95, 0, -0.75], [cos(-0.7), 0, sin(-0.7)], [0, 1, 0], () =>
    robot(k, [
      [
        [-0.32, 1.0, 0],
        [-0.4, 0.86, 0.3],
        [-0.22, 0.92, 0.56],
      ],
      [
        [0.32, 1.0, 0],
        [0.4, 0.86, 0.3],
        [0.22, 0.92, 0.56],
      ],
    ])
  )
}
// The milk van, at the kerb
function milkvan(k) {
  k.box(HEDGE_, -3.1, -0.4, -3.2, 3.1, 1.25, -2.7, 'd')
  k.box(WHITE, -3.2, -0.4, -2.7, 3.2, 0.35, -2.5, 'd')
  const n = k.far ? 6 : 12
  k.at([0, 0, -1.25], [1, 0, 0], [0, 1, 0], () => {
    const sec = (x, h, w, y0, p = 0.5) =>
      Array.from({ length: n + 1 }, (_, i) => {
        const a = (i / n) * TAU,
          s = (v, e) => Math.sign(v) * abs(v) ** e
        return [x, y0 + h / 2 - (s(cos(a), p) * h) / 2, s(sin(a), p) * w]
      })
    const R = [
      [-2.45, 1.3, 0.62, 0.45],
      [-2.25, 1.72, 0.86, 0.32],
      [-0.2, 1.95, 0.92, 0.28],
      [1.0, 1.9, 0.92, 0.28],
      [1.55, 1.55, 0.88, 0.3],
      [2.05, 0.98, 0.8, 0.32],
      [2.4, 0.62, 0.6, 0.4],
    ].map((r) => sec(...r))
    k.round(0.6, () =>
      skin(
        k,
        (j, i) => {
          const a = ((i + 0.5) / n) * TAU,
            v = -cos(a)
          return j === 3 && v > 0.0 && v < 0.95 ? PANE : v > -0.45 && v < -0.05 ? ACC : SHELL
        },
        R,
        0.7
      )
    )
    for (const [r, s] of [
      [R[0], -1],
      [R.at(-1), 1],
    ]) {
      const g = r.slice(0, -1),
        m = cross(sub(g[1], g[0]), sub(g[3], g[0]))[0]
      k.poly(SHELL, m * s > 0 ? g : g.reverse())
    }
    k.near(() => {
      k.box(DARK, -1.7, 0.62, 0.9, -0.3, 1.85, 0.94, 'b')
      for (let i = 0; i < 3; i++)
        for (let j = 0; j < 4; j++)
          k.box(
            j === 3 ? ACC : WHITE,
            -1.6 + j * 0.32,
            0.72 + i * 0.36,
            0.92,
            -1.42 + j * 0.32,
            0.98 + i * 0.36,
            0.97,
            'b'
          )
      for (const s of [-1, 1])
        k.at([2.28, 0.72, s * 0.42], [0, 0, 1], [1, 0, 0], () =>
          k.lathe(
            (j) => (j < 2 ? CHROME : mat(ENAMEL, 0xf4eed8, { g: 0.95 })),
            [
              [0.15, -0.12],
              [0.14, 0.06],
              [0.1, 0.05],
              [0.001, 0.09],
            ],
            9,
            0.9
          )
        )
    })
    k.box(DARK, -2.1, 0.14, -0.6, 2.1, 0.34, 0.6, 'u')
    k.at([-0.9, 2.22, 0], [1, 0, 0], [0, 1, 0], () => {
      k.lathe(
        WHITE,
        [
          [0.16, 0.0],
          [0.17, 0.42],
          [0.08, 0.62],
          [0.08, 0.78],
          [0.001, 0.8],
        ],
        k.far ? 5 : 10,
        0.7
      )
      k.lathe(
        ACC,
        [
          [0.1, 0.76],
          [0.1, 0.86],
          [0.001, 0.88],
        ],
        k.far ? 5 : 10,
        0.6
      )
    })
  })
}
// A string of lamps from roof to roof over the street, x across it
function festoon(k) {
  const L = 4.0,
    Y = (x) => 5.0 - 0.75 * (1 - (x / L) ** 2)
  k.keep(() => {
    for (const s of [-1, 1]) k.rod(WHITE, [s * L, 2.6, 0], [s * L, 5.1, 0], 0.05, k.far ? 3 : 5)
    k.tube(
      DARK,
      Array.from({ length: k.far ? 3 : 9 }, (_, i) => {
        const x = mix(-L, L, i / (k.far ? 2 : 8))
        return [x, Y(x), 0]
      }),
      0.018,
      3
    )
  })
  if (k.far) return
  for (let i = 0; i < 8; i++) {
    const x = mix(-L, L, (i + 0.5) / 8),
      m = [0xffd890, 0xffb070, 0xffe8c0][i % 3]
    k.at([x, Y(x) - 0.2, 0], [1, 0, 0], [0, 1, 0], () =>
      k.lathe(
        (j) => (j < 2 ? lamp(m, 1, PLAIN, 0xe8d8b0) : CHROME),
        [
          [0.001, -0.17],
          [0.15, -0.06],
          [0.13, 0.07],
          [0.04, 0.15],
          [0.001, 0.18],
        ],
        k.level ? 5 : 9,
        1.4
      )
    )
  }
  k.light([-1.6, 4.1, 0], 0xffd9a0, { h: 0.3, reach: 8, power: 5, halo: 0.9 })
  k.light([1.6, 4.1, 0], 0xffd9a0, { h: 0.3, reach: 8, power: 5, halo: 0.9 })
}
// A glazed passage over the street, from upstairs to upstairs
function skyway(k) {
  const L = 4.6,
    y = 4.35,
    h = 2.25,
    w = 1.15
  k.box(WHITE, -L, y, -w, L, y + 0.26, w, '')
  k.box(ACC, -L - 0.01, y + 0.05, -w - 0.03, L + 0.01, y + 0.18, w + 0.03, 'ud')
  for (const s of [1, -1])
    glazing(
      k,
      [-L, -L / 2, 0, L / 2, L].map((x) => [s * x, s * w]),
      y + 0.26,
      () => y + h,
      { id: 41, scale: 0.7, h: 1, bar: 0.09 }
    )
  shell(
    k,
    (u, v) => [mix(-L - 0.2, L + 0.2, u), y + h + 0.1 + 0.42 * sin(v * PI), mix(w + 0.35, -w - 0.35, v)],
    2,
    k.far ? 2 : 6,
    { t: 0.12, flat: true, a: 0.6, top: SECOND, under: CREAM, rim: WHITE }
  )
  for (const s of [-1, 1]) {
    k.box(FIELD, s * 4.35 - 0.28, -0.5, -1.0, s * 4.35 + 0.28, y, 1.0, 'du', 1.5)
    k.box(WHITE, s * 4.35 - 0.34, y - 0.14, -1.1, s * 4.35 + 0.34, y, 1.1, '')
  }
  k.light([0, y - 0.1, 0], 0xffd9a0, { h: 0.3, reach: 8, power: 6, halo: 0.7 })
}
// The way in: two fins of stone and a wing across them, the name of the town on top, high enough for everybody
function towngate(k) {
  const X = 6.1,
    y = 5.0,
    n = k.far ? 4 : 14
  for (const s of [-1, 1]) {
    const p = [
      [s * X, -0.6],
      [s * (X + 1.05), -0.6],
      [s * (X + 0.72), 8.2],
      [s * (X + 0.12), 8.2],
    ]
    for (const z of [1.25, -1.25]) {
      const f = p.map(([a, b]) => [a, b, z])
      k.poly(
        FIELD,
        z > 0 === s > 0 ? f : f.reverse(),
        f.map((q) => [q[0] * 0.4, q[1] * 0.4])
      )
    }
    for (const [i, j, m] of [
      [3, 0, FIELD],
      [1, 2, FIELD],
      [2, 3, WHITE],
    ]) {
      const a = p[i],
        b = p[j],
        q = [
          [a[0], a[1], 1.25],
          [b[0], b[1], 1.25],
          [b[0], b[1], -1.25],
          [a[0], a[1], -1.25],
        ]
      k.poly(m, s > 0 ? q : q.reverse(), [
        [0, 0],
        [3.5, 0],
        [3.5, 1],
        [0, 1],
      ])
    }
  }
  const Y = (x) => y + 0.55 * (1 - (x / X) ** 2),
    rows = Array.from({ length: n + 1 }, (_, i) => {
      const x = mix(-X - 0.15, X + 0.15, i / n),
        w = mix(1.9, 1.25, abs(x) / X)
      return [
        [-w, 0],
        [0, -0.22],
        [w, 0],
        [w, 0.16],
        [0, 0.3],
        [-w, 0.16],
        [-w, 0],
      ].map(([z, b]) => [x, Y(x) + b, z])
    })
  k.keep(() => skin(k, (j) => SHELL, rows, 0.35))
  k.near(() => {
    for (let i = 0; i < 9; i++) {
      const x = mix(-X + 0.7, X - 0.7, i / 8)
      k.box(lamp(0xffe2ac, 1), x - 0.16, Y(x) - 0.24, -0.16, x + 0.16, Y(x) - 0.17, 0.16, 'u')
    }
  })
  for (const s of [1, -1])
    k.at([0, y + 2.05, 0], [s, 0, 0], [0, 1, 0], () => {
      const p = [
        [-4.9, -1.05],
        [4.3, -1.25],
        [5.3, 0.45],
        [4.1, 1.45],
        [-4.3, 1.2],
      ]
      k.poly(
        ACC,
        p.map(([a, b]) => [a, b, 0.22])
      )
      if (s > 0)
        for (let i = 0; i < 5; i++) {
          const a = p[i],
            b = p[(i + 1) % 5]
          k.poly(WHITE, [
            [a[0], a[1], -0.22],
            [b[0], b[1], -0.22],
            [b[0], b[1], 0.22],
            [a[0], a[1], 0.22],
          ])
        }
      if (!k.far) {
        const g = TOOLS.script('Juniper')
        for (const l of g.lines)
          k.tube(
            WHITE,
            l.map((q) => [(q[0] - g.w / 2) * 2.25 - 0.35, q[1] * 2.25 - 0.7, 0.3]),
            0.105,
            4
          )
      } else
        k.poly(WHITE, [
          [-2.9, -0.25, 0.26],
          [2.4, -0.35, 0.26],
          [2.4, 0.35, 0.26],
          [-2.9, 0.45, 0.26],
        ])
    })
  for (const x of [-3.4, 3.0]) k.keep(() => k.bar(WHITE, [x, Y(x) + 0.1, 0], [x, y + 1.2, 0], 0.16, 0.22))
  k.at([X + 0.42, 10.1, 0], [1, 0, 0], [0, 1, 0], () => mark(k, 1.9, WHITE, SUNNY, SEA, 0.055))
  k.keep(() => k.rod(WHITE, [X + 0.42, 8.1, 0], [X + 0.42, 9.0, 0], 0.07, 4))
  for (const x of [-3.2, 0, 3.2])
    k.light([x, y - 0.1, 0], 0xffd9a0, { h: 0.3, reach: 9, power: 6, halo: 0.9 })
}
// Footbridge over the creek: a deck like a drawn bow between two winding stairs. Somebody fishes from it
function footbridge(k) {
  const X = 6.6,
    n = k.far ? 4 : 16,
    Y = (x) => 4.95 + 0.62 * (1 - (x / X) ** 2),
    rows = Array.from({ length: n + 1 }, (_, i) => {
      const x = mix(-X, X, i / n),
        t = mix(0.16, 0.34, abs(x) / X)
      return [
        [-0.95, 0.0],
        [-0.4, -t],
        [0.4, -t],
        [0.95, 0.0],
        [0.95, 0.12],
        [-0.95, 0.12],
        [-0.95, 0.0],
      ].map(([z, b]) => [x, Y(x) + b, z])
    })
  k.keep(() => skin(k, WHITE, rows, 0.35))
  k.keep(() => {
    for (const z of [-0.88, 0.88]) {
      k.tube(
        ACC,
        Array.from({ length: n + 1 }, (_, i) => {
          const x = mix(-X, X, i / n)
          return [x, Y(x) + 1.15, z]
        }),
        0.055,
        k.far ? 3 : 5
      )
      k.near(() => {
        for (let i = 0; i <= 18; i++) {
          const x = mix(-X, X, i / 18)
          k.rod(WHITE, [x, Y(x) + 0.1, z], [x, Y(x) + 1.13, z], 0.022, 3)
        }
      })
    }
  })
  for (const s of [-1, 1])
    k.at([s * (X + 0.9), 0, 0], [s, 0, 0], [0, 1, 0], () => {
      k.keep(() => k.rod(WHITE, [0, -0.8, 0], [0, 6.6, 0], 0.2, k.far ? 4 : 9))
      k.lathe(
        FIELD,
        [
          [2.0, -0.6],
          [1.9, 0.22],
          [0.001, 0.24],
        ],
        k.far ? 6 : 14,
        0.6
      )
      k.at([0, 6.6, 0], [1, 0, 0], [0, 1, 0], () =>
        k.lathe(
          ACC,
          [
            [1.7, 0.0],
            [1.75, 0.08],
            [0.5, 0.42],
            [0.001, 0.46],
          ],
          k.far ? 6 : 16,
          0.6
        )
      )
      if (k.far) {
        k.keep(() =>
          k.lathe(
            SECOND,
            [
              [1.35, 0.6],
              [1.35, 4.9],
            ],
            6,
            0.8
          )
        )
        return
      }
      const N = k.level ? 10 : 22,
        T = TAU * 1.25
      for (let i = 0; i < N; i++) {
        const f = (i + 1) / N,
          a = PI - T * (1 - f),
          y = f * 5.0,
          d = (T / N) * 0.62,
          p = (r, b) => [cos(b) * r, y, sin(b) * r],
          t = [p(0.18, a - d), p(1.5, a - d), p(1.5, a + d), p(0.18, a + d)]
        k.poly(DECK, [...t].reverse())
        k.poly(
          CREAM,
          t.map(([x, , z]) => [x, y - 0.07, z])
        )
      }
      k.keep(() =>
        k.tube(
          ACC,
          Array.from({ length: k.level ? 9 : 20 }, (_, i) => {
            const f = i / ((k.level ? 9 : 20) - 1),
              a = PI - T * (1 - f)
            return [cos(a) * 1.48, f * 5.0 + 1.0, sin(a) * 1.48]
          }),
          0.045,
          4
        )
      )
    })
  k.at([2.9, Y(2.9) + 0.12, 0.35], [1, 0, 0], [0, 1, 0], () => {
    robot(
      k,
      [
        [
          [-0.32, 1.0, 0],
          [-0.36, 0.92, 0.3],
          [-0.1, 1.02, 0.52],
        ],
        [
          [0.32, 1.0, 0],
          [0.36, 0.92, 0.3],
          [0.1, 1.06, 0.56],
        ],
      ],
      true
    )
    k.keep(() => {
      k.rod(ACC, [0, 1.0, 0.45], [0.2, 2.2, 2.5], 0.022, 3, 0.01)
      k.near(() => k.rod(WHITE, [0.2, 2.2, 2.5], [0.2, 0.75, 2.5], 0.008, 3))
    })
    k.near(() =>
      k.at([0.2, 0.7, 2.5], [1, 0, 0], [0, 1, 0], () =>
        k.lathe(
          ACC,
          [
            [0.001, -0.07],
            [0.06, 0],
            [0.001, 0.09],
          ],
          6,
          2
        )
      )
    )
  })
  for (const s of [-1, 1])
    k.light([s * 3, Y(3) + 1.2, 0], 0xffd9a0, { h: 0.32, reach: 7, power: 4, halo: 0.8 })
}
// ---- Close to the road
// A roof on two V's for the car, a screen behind it. The car itself is put under it by the plan
function carport(k) {
  const W = 2.9,
    z0 = -5.6,
    z1 = 0.6
  shell(
    k,
    (u, v) => {
      const x = mix(-W - 0.35, W + 0.35, u)
      return [x, 2.85 + 0.75 * abs(u - 0.36), mix(z1, z0, v)]
    },
    4,
    1,
    { t: 0.22, flat: true, a: 0.2, top: SECOND, under: CREAM, rim: ACC }
  )
  for (const z of [-0.2, -4.9])
    for (const x of [-W + 0.3, W - 0.3])
      for (const s of [-1, 1])
        k.keep(() => k.rod(WHITE, [x, -0.2, z], [x + s * 0.55, 2.9, z], 0.05, k.far ? 3 : 5))
  panel(k, SCREEN, [-W, z0 + 0.2], [W, z0 + 0.2], -0.4, 2.5, 2.5, 0.18)
  k.box(DECK, -W, -0.4, z0, W, 0.05, z1 + 0.8, 'd', 3)
  k.near(() => {
    k.box(WHITE, W - 0.9, 0.05, z0 + 0.3, W - 0.1, 1.9, z0 + 0.9, 'd')
    k.box(ACC, W - 0.86, 0.1, z0 + 0.9, W - 0.14, 1.85, z0 + 0.93, 'b')
  })
  k.light([0, 2.6, -1.5], 0xffd9a0, { h: 0.4, reach: 6, power: 3, halo: 0.5 })
}
// The letter boxes of five houses: small rockets on one rail
function mailboxes(k) {
  k.keep(() => {
    for (const x of [-1.9, 1.9]) k.rod(WHITE, [x, -0.4, 0], [x, 1.0, 0], 0.06, k.far ? 3 : 6)
    k.box(WHITE, -2.3, 1.0, -0.1, 2.3, 1.1, 0.1, '')
  })
  const C = [ACC, SHELL, SUNNY, SECOND, SEA]
  C.forEach((m, i) =>
    k.at([(i - 2) * 0.92, 1.36, 0], [1, 0, 0], [0, 0, 1], () => {
      k.lathe(
        (j) => (j > 2 ? CHROME : m),
        [
          [0.001, -0.42],
          [0.17, -0.4],
          [0.24, -0.1],
          [0.23, 0.18],
          [0.13, 0.42],
          [0.001, 0.52],
        ],
        k.far ? 5 : 12,
        0.8
      )
      k.near(() => {
        for (const a of [0, 2.1, 4.2])
          k.poly(m, [
            [sin(a) * 0.2, -0.44, -cos(a) * 0.2],
            [sin(a) * 0.4, -0.52, -cos(a) * 0.4],
            [sin(a) * 0.21, -0.05, -cos(a) * 0.21],
          ])
        for (const a of [0, 2.1, 4.2])
          k.poly(m, [
            [sin(a) * 0.21, -0.05, -cos(a) * 0.21],
            [sin(a) * 0.4, -0.52, -cos(a) * 0.4],
            [sin(a) * 0.2, -0.44, -cos(a) * 0.2],
          ])
      })
    })
  )
}
// Three walls of pierced blocks set one before the other, a trough of green at their foot
function screens(k) {
  for (const [x, w, h, z, m] of [
    [-2.2, 2.0, 2.1, -0.9, SCREEN],
    [0, 2.3, 2.7, -0.45, mat(BREEZE, 0xffffff, { t: 3, g: 0.2 })],
    [2.2, 2.0, 1.8, -0.9, SCREEN],
  ]) {
    k.box(m, x - w / 2, -0.4, z - 0.18, x + w / 2, h, z, 'd', 1)
    k.box(WHITE, x - w / 2 - 0.05, h, z - 0.24, x + w / 2 + 0.05, h + 0.1, z + 0.06, 'd')
  }
  k.box(FLOOR, -3.2, -0.4, -0.35, 3.2, 0.42, 0.35, 'd', 3)
  k.near(() => {
    for (let i = 0; i < 8; i++)
      clump(
        k,
        -2.8 + i * 0.8,
        0.62,
        0,
        0.44,
        0.4,
        7,
        i + 130,
        paint(M.leaf, [0x43642f, 0x54743a, 0x3d5a33][i % 3])
      )
  })
}
// A clipped hedge with a ball at either end, on a low white wall
function hedgerow(k) {
  k.box(WHITE, -3.4, -0.4, -0.55, 3.4, 0.4, 0.55, 'd')
  k.box(HEDGE_, -3.0, 0.4, -0.42, 3.0, 1.42, 0.42, 'd')
  for (const x of [-3.0, 3.0])
    k.at([x, 1.35, 0], [1, 0, 0], [0, 1, 0], () =>
      k.lathe(
        HEDGE_,
        [
          [0.45, -0.95],
          [0.55, -0.5],
          [0.62, 0],
          [0.48, 0.42],
          [0.001, 0.64],
        ],
        k.far ? 5 : 10,
        1.2
      )
    )
  k.near(() => {
    const r = dice(5)
    for (let i = 0; i < (k.level ? 10 : 26); i++)
      clump(
        k,
        -2.9 + (5.8 * i) / (k.level ? 9 : 25),
        1.36 + r() * 0.12,
        (r() - 0.5) * 0.6,
        0.26,
        0.22,
        3,
        i + 160,
        paint(M.leaf, 0x4a6b34)
      )
  })
}
// A length of high clipped hedge on a pale foot, for a row without gaps. 2.4 long, 2.3 high
function greenwall(k) {
  k.box(WHITE, -1.2, -0.5, -0.42, 1.2, 0.2, 0.42, 'd')
  k.box(HEDGE_, -1.2, 0.2, -0.36, 1.2, 2.24, 0.36, 'd')
  k.near(() => {
    const r = dice(11)
    for (let i = 0; i < (k.level ? 8 : 20); i++)
      clump(
        k,
        -1.05 + (2.1 * i) / (k.level ? 7 : 19),
        2.2 + r() * 0.1,
        (r() - 0.5) * 0.5,
        0.27,
        0.2,
        3,
        i + 190,
        paint(M.leaf, [0x4a6b34, 0x41602e, 0x557a3b][i % 3])
      )
  })
}
// Where the train's bus stops: a slab with a round nose held by one wall, a bench, a clock
function busstop(k) {
  const n = k.far ? 3 : 9,
    nose = Array.from({ length: n + 1 }, (_, i) => {
      const a = -PI / 2 + (i / n) * PI
      return [2.3 + cos(a) * 1.15, -0.55 + sin(a) * 1.15]
    }),
    P = [[-2.9, -1.7], ...nose, [-2.9, 0.6]],
    y = 2.65
  k.poly(
    PEBBLE,
    [...P].reverse().map(([x, z]) => [x, y + 0.24, z])
  )
  k.poly(
    CREAM,
    P.map(([x, z]) => [x, y, z])
  )
  k.round(0.5, () => {
    for (let i = 0; i < P.length; i++) {
      const a = P[i],
        b = P[(i + 1) % P.length]
      k.poly(
        ACC,
        [
          [a[0], y, a[1]],
          [a[0], y + 0.24, a[1]],
          [b[0], y + 0.24, b[1]],
          [b[0], y, b[1]],
        ].reverse()
      )
    }
  })
  k.box(FIELD, -2.6, -0.4, -1.6, -2.1, y, 0.3, 'du', 1.5)
  k.box(SCREEN, -2.1, -0.4, -1.55, 1.4, y, -1.4, 'du', 1)
  k.keep(() => k.rod(WHITE, [2.5, -0.4, -0.5], [2.5, y, -0.5], 0.06, k.far ? 3 : 6))
  k.near(() => {
    k.box(WALNUT, -1.8, 0.42, -1.2, 1.1, 0.5, -0.75, '')
    for (const x of [-1.4, 0.7]) k.box(CHROME, x - 0.04, 0, -1.1, x + 0.04, 0.42, -0.85, 'du')
    k.at([2.5, 3.6, -0.5], [1, 0, 0], [0, 0, 1], () =>
      k.lathe(
        (j) => (j > 1 ? lamp(0xfff2d4, 0.3, PLAIN, 0xf4eedd) : ACC),
        [
          [0.4, -0.08],
          [0.44, 0.0],
          [0.4, 0.09],
          [0.001, 0.092],
        ],
        16,
        0.4
      )
    )
    for (const [x, y_] of [
      [0, 0.24],
      [0.15, -0.1],
    ])
      k.keep(() => k.bar(DARK, [2.5, 3.6, -0.39], [2.5 + x, 3.6 + y_, -0.39], 0.035, 0.012))
  })
  k.light([0.5, 2.6, -0.4], 0xffd9a0, { h: 0.3, reach: 6, power: 4, halo: 0.8 })
}
// Juice from an orange
function orangestand(k) {
  const n = k.far ? 8 : 26,
    O = mat(PLAIN, 0xd9772a, { g: 0.35 }),
    r = 2.1,
    L = []
  for (let i = 0; i <= (k.far ? 5 : 12); i++) {
    const a = -1.15 + (i / (k.far ? 5 : 12)) * (1.15 + PI / 2)
    L.push([max(0.001, cos(a) * r), 1.9 + sin(a) * r])
  }
  k.lathe(O, L, n, 1)
  k.lathe(
    FLOOR,
    [
      [2.3, -0.4],
      [2.2, 0.12],
      [0.001, 0.13],
    ],
    n,
    0.5
  )
  k.at([0, 0, 0], [1, 0, 0], [0, 1, 0], () => {
    const m = k.far ? 2 : 8,
      arc = (y, R) =>
        Array.from({ length: m + 1 }, (_, i) => {
          const a = (i / m - 0.5) * 1.5
          return [sin(a) * R, y, cos(a) * R]
        })
    k.round(0.6, () => {
      k.loft(DAY(0xc78a4a), [arc(1.25, 2.03), arc(2.35, 2.1)])
      k.loft(WHITE, [arc(1.05, 2.02), arc(1.1, 2.52), arc(1.2, 2.52), arc(1.25, 2.02)])
      k.loft(WHITE, [arc(2.95, 1.75), arc(2.6, 2.72)])
      k.loft(ACC, [arc(2.48, 2.73), arc(2.62, 2.72)])
    })
  })
  k.near(() => {
    for (const [a, m] of [
      [-0.4, WHITE],
      [-0.1, SUNNY],
      [0.22, SEA],
    ])
      k.at([sin(a) * 2.32, 1.2, cos(a) * 2.32], [1, 0, 0], [0, 1, 0], () =>
        k.lathe(
          m,
          [
            [0.07, 0],
            [0.1, 0.26],
            [0.09, 0.26],
            [0.001, 0.2],
          ],
          8,
          0.6
        )
      )
  })
  k.keep(() => k.rod(mat(PLAIN, 0x6a5230), [0, 3.95, 0], [0.15, 4.45, 0], 0.09, 4))
  const g = mat(PLAIN, 0x4f7a34, { g: 0.3 })
  for (const s of [1, -1]) {
    const p = [
      [0.1, 4.25, 0],
      [0.7, 4.55, 0.28],
      [1.45, 4.45, 0],
      [0.7, 4.4, -0.28],
    ]
    k.poly(g, s > 0 ? p : [...p].reverse())
  }
  k.light([0, 2.2, 2.4], 0xffd9a0, { h: 0.3, reach: 6, power: 4, halo: 0.8 })
}
// Table for three under a parasol of eight gores
function cafe(k) {
  const n = 8,
    top = 2.55,
    R = 1.75,
    q = (i, r, y) => {
      const a = ((i + 0.5) / n) * TAU
      return [sin(a) * r, y, cos(a) * r]
    }
  for (let i = 0; i < n; i++) {
    const m = i & 1 ? SHELL : ACC,
      a = q(i, R, top - 0.52),
      b = q(i + 1, R, top - 0.52),
      c = [0, top, 0]
    k.poly(m, [a, b, c])
    k.poly(m, [b, a, add(c, [0, -0.03, 0])])
    k.near(() => {
      k.poly(m, [q(i, R * 1.0, top - 0.7), q(i + 1, R * 1.0, top - 0.7), b, a])
      k.poly(m, [a, b, q(i + 1, R * 1.0, top - 0.7), q(i, R * 1.0, top - 0.7)])
    })
  }
  k.keep(() => k.rod(WHITE, [0, 0, 0], [0, top + 0.15, 0], 0.035, k.far ? 3 : 5))
  if (k.far) return
  k.lathe(
    (j) => (j === 2 ? FLOOR : CHROME),
    [
      [0.62, 0.72],
      [0.66, 0.74],
      [0.66, 0.78],
      [0.001, 0.785],
    ],
    k.level ? 7 : 14,
    0.4
  )
  k.near(() => {
    for (let j = 0; j < 3; j++) {
      const a = (j / 3) * TAU + 0.4
      k.at([sin(a) * 1.05, 0, cos(a) * 1.05], [1, 0, 0], [0, 1, 0], () =>
        k.lathe(
          (j) => (j > 1 ? ACC : CHROME),
          [
            [0.2, 0],
            [0.03, 0.04],
            [0.03, 0.42],
            [0.22, 0.46],
            [0.2, 0.52],
            [0.001, 0.54],
          ],
          k.level ? 5 : 9,
          0.6
        )
      )
    }
  })
}
function planter(k) {
  const n = k.far ? 7 : 16,
    row = (r, y) =>
      Array.from({ length: n + 1 }, (_, i) => {
        const a = (i / n) * TAU
        return [sin(a) * r * 1.9, y, cos(a) * r]
      })
  k.round(0.5, () =>
    k.loft(
      (j) => (j < 2 ? SHELL : mat(PLAIN, 0x5a4634, { g: 0.1 })),
      [row(0.72, -0.1), row(1.0, 0.62), row(0.9, 0.64), row(0.88, 0.55)]
    )
  )
  k.keep(() =>
    k.at([0, 1.3, 0], [1, 0, 0], [0, 1, 0], () =>
      k.lathe(
        HEDGE_,
        [
          [0.02, -0.8],
          [0.62, -0.55],
          [0.8, 0],
          [0.55, 0.55],
          [0.001, 0.85],
        ],
        k.far ? 5 : 9,
        1.2
      )
    )
  )
  k.near(() => {
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4
      clump(
        k,
        sin(a) * 1.1,
        0.86,
        cos(a) * 0.5,
        0.42,
        0.36,
        6,
        i + 210,
        paint(M.leaf, [0x43642f, 0x54743a][i & 1])
      )
    }
  })
}
// ---- Fronts of the main road: two and three storeys right behind the pavement. Shops with their lamps on below, people at home above
// A lit room one can look into: back, sides, floor
// things that stand in one take their light from it, not from the sun
const indoors = (m, c, q = 0.3) => ({ ...paint(m, c), e: hex(c).map((v) => v * q), h: 1 })
const hall = (k, x0, x1, z0, z1, y0, y1, c = 0x946a3f, w = 0x68462a) => {
  k.poly(DAY(c), [
    [x0, y0, z0],
    [x1, y0, z0],
    [x1, y1, z0],
    [x0, y1, z0],
  ])
  k.poly(DAY(w), [
    [x0, y0, z1],
    [x0, y0, z0],
    [x0, y1, z0],
    [x0, y1, z1],
  ])
  k.poly(DAY(w), [
    [x1, y0, z0],
    [x1, y0, z1],
    [x1, y1, z1],
    [x1, y1, z0],
  ])
  k.poly(DAY(0x5e4027), [
    [x0, y0 + 0.01, z1],
    [x1, y0 + 0.01, z1],
    [x1, y0 + 0.01, z0],
    [x0, y0 + 0.01, z0],
  ])
}
// The way a storey hangs over the shop: soffit with a row of small lamps in it
const soffit = (k, x0, x1, y, z0, z1) => {
  k.poly(CREAM, [
    [x0, y, z0],
    [x1, y, z0],
    [x1, y, z1],
    [x0, y, z1],
  ])
  k.near(() => {
    const n = max(2, round((x1 - x0) / 1.5))
    for (let i = 0; i < n; i++) {
      const x = mix(x0, x1, (i + 0.5) / n),
        z = (z0 + z1) / 2
      k.poly(lamp(0xffe2ac, 1), [
        [x - 0.17, y - 0.012, z - 0.12],
        [x + 0.17, y - 0.012, z - 0.12],
        [x + 0.17, y - 0.012, z + 0.12],
        [x - 0.17, y - 0.012, z + 0.12],
      ])
    }
  })
}
// Striped awning from x0 to x1, its front edge at z
const awning = (k, x0, x1, y, z, n = 8, m = ACC) => {
  if (k.far) n = 1
  const w = (x1 - x0) / n
  for (let i = 0; i < n; i++) {
    const q = i & 1 ? WHITE : m,
      a = x0 + i * w,
      b = a + w
    k.poly(q, [
      [a, y - 0.42, z],
      [b, y - 0.42, z],
      [b, y, 0.02],
      [a, y, 0.02],
    ])
    k.near(() =>
      k.poly(q, [
        [a, y - 0.6, z + 0.01],
        [b, y - 0.6, z + 0.01],
        [b, y - 0.42, z],
        [a, y - 0.42, z],
      ])
    )
    k.poly(CREAM, [
      [b, y - 0.43, z],
      [a, y - 0.43, z],
      [a, y - 0.01, 0.02],
      [b, y - 0.01, 0.02],
    ])
  }
}
// A row of flower boxes, a rail over it
const balcony = (k, x0, x1, y, out, m, cloth_ = 0) => {
  k.box(WHITE, x0, y, -0.05, x1, y + 0.14, out, 'b')
  k.box(m, x0 + 0.04, y + 0.14, out - 0.07, x1 - 0.04, y + 0.92, out - 0.02, 'd')
  k.box(m, x0 + 0.04, y + 0.14, 0, x0 + 0.09, y + 0.92, out - 0.07, 'dbf')
  k.box(m, x1 - 0.09, y + 0.14, 0, x1 - 0.04, y + 0.92, out - 0.07, 'dbf')
  k.near(() => {
    k.box(WHITE, x0, y + 0.92, out - 0.11, x1, y + 0.98, out + 0.02, '')
    const n = max(2, round((x1 - x0) / 0.75))
    for (let i = 0; i < n; i++)
      if ((i * 7 + cloth_) % 3)
        clump(
          k,
          mix(x0, x1, (i + 0.5) / n),
          y + 1.02,
          out - 0.1,
          0.24,
          0.2,
          4,
          i + 300 + cloth_,
          paint(M.leaf, [0x43642f, 0x54743a, 0x5c7a45][i % 3])
        )
    if (cloth_)
      cloth(k, [WHITE, SUNNY, SEA][cloth_ % 3], mix(x0, x1, 0.3), 0.8, y + 1.0, 0.75, out + 0.03, cloth_)
  })
}
// Letters standing on an edge, or hanging in the air: middle x, foot y
const word = (k, t, x, y, h, z, m = WHITE, wide = 1.2) =>
  k.far
    ? k.poly(m, [
        [x - t.length * h * 0.42, y, z],
        [x + t.length * h * 0.42, y, z],
        [x + t.length * h * 0.42, y + h * 0.9, z],
        [x - t.length * h * 0.42, y + h * 0.9, z],
      ])
    : cutout(k, TOOLS.letters(t, { wide, fine: k.level ? 1 : 2 }), x, y, h, z, 0.07, 0.21, m)
// The baker below, the baker's family above him, washing on the balcony, a roof like an open book
function bakery(k) {
  const W = 5.0,
    y1 = 3.25,
    H = 6.5,
    D = 6.6,
    g = -1.0
  k.box(FIELD, 3.0, -0.5, -1.0, W, y1, 0, 'du', 1.5)
  k.box(FIELD, -W, -0.5, -1.0, -4.3, y1, 0, 'du', 1.5)
  k.box(ACC, -4.3, -0.5, g - 0.2, 3.0, 0.55, g + 0.04, 'd')
  glazing(
    k,
    [
      [-4.3, g],
      [-2.5, g],
      [-0.7, g],
      [1.1, g],
    ],
    0.55,
    () => y1,
    { id: 43, scale: 0.86, v0: 0.2, h: 1, bar: 0.09, w: 3 }
  )
  k.box(WALNUT, 1.1, -0.5, g - 0.2, 3.0, y1, g, 'du')
  portal(k, 2.05, g + 0.03, 0.05, 1.1, 2.3, SUNNY)
  k.box(FLOOR, -4.3, -0.5, g, 3.0, 0.05, 0.25, 'db', 3)
  soffit(k, -W, W, y1, g, 0)
  awning(k, -4.3, 1.2, y1 + 0.02, 0.62, 9)
  // upstairs
  k.box(SECOND, -W, y1, -0.35, W, y1 + 0.95, 0, 'd')
  k.box(SECOND, -W, y1 + 2.55, -0.35, W, H, 0, 'd')
  for (const [a, b] of [
    [-W, -3.4],
    [1.0, 2.2],
    [4.2, W],
  ])
    k.box(SECOND, a, y1 + 0.95, -0.35, b, y1 + 2.55, 0, 'du')
  glazing(
    k,
    [
      [-3.4, -0.05],
      [-1.2, -0.05],
      [1.0, -0.05],
    ],
    y1 + 0.95,
    () => y1 + 2.55,
    { id: 41, scale: 0.92, v0: 0.35, h: 1, bar: 0.08 }
  )
  glazing(
    k,
    [
      [2.2, -0.05],
      [4.2, -0.05],
    ],
    y1 + 0.95,
    () => y1 + 2.55,
    { id: 44, scale: 0.92, v0: 0.35, h: 1, bar: 0.08 }
  )
  balcony(k, -3.7, 1.0, y1 + 0.02, 0.95, ACC, 2)
  for (const x of [-W, W]) panel(k, SECOND, x > 0 ? [x, 0] : [x, -D], x > 0 ? [x, -D] : [x, 0], -0.5, H)
  panel(k, CREAM, [W, -D], [-W, -D], -0.5, H)
  rear(k, W, D, H, 5)
  gable(k, W, -1.0, D, H)
  shell(
    k,
    (u, v) => {
      const x = mix(-W - 0.5, W + 0.5, u)
      return [x, H + 0.26 + 0.85 * abs(u - 0.62), mix(1.1, -D - 0.3, v)]
    },
    5,
    1,
    { t: 0.24, flat: true, a: 0.2, top: PEBBLE, under: CREAM, rim: ACC }
  )
  word(k, 'BAKERY', 3.2, y1 + 0.24, 0.42, 0.06, WHITE)
  swan(k, 2.05, 2.72)
  crates(k, 1.35, -0.55, 2)
  k.light([-1.6, 2.6, 0.2], 0xffd9a0, { h: 0.28, reach: 8, power: 6, halo: 0 })
  k.light([-1.2, y1 + 2.0, 0.5], 0xffd9a0, { h: 0.3, reach: 6, power: 4, halo: 0 })
}
// Three storeys of the Orbit hotel: a fin of stone with the name on a blade, a balcony of its own for every room
function hotel(k) {
  const W = 4.7,
    y1 = 3.2,
    d = 2.75,
    H = y1 + 2 * d + 0.4,
    D = 6.8,
    g = -1.1,
    X = 2.9
  k.box(FIELD, X, -0.5, -D * 0.55, W, H + 2.6, 0.3, 'd', 1.5)
  k.box(WHITE, X - 0.08, H + 2.6, -D * 0.55 - 0.08, W + 0.08, H + 2.76, 0.38, 'd')
  glazing(
    k,
    [
      [-W + 0.2, g],
      [-2.7, g],
      [-0.9, g],
      [0.9, g],
    ],
    0.1,
    () => y1,
    { id: 40, scale: 0.8, h: 1, bar: 0.09, rails: [2.5] }
  )
  k.box(WALNUT, 0.9, -0.5, g - 0.2, X, y1, g, 'du')
  portal(k, 1.9, g + 0.03, 0.08, 1.5, 2.4, SEA)
  k.box(FLOOR, -W, -0.5, g, X, 0.08, 0.3, 'db', 3)
  soffit(k, -W, X, y1, g, 0)
  k.keep(() => k.lathe && k.rod(WHITE, [-W + 0.25, -0.4, -0.2], [-W + 0.25, y1, -0.2], 0.12, k.far ? 4 : 8))
  // the thin plate over the door
  shell(k, (u, v) => [mix(0.2, 3.4, u), 2.86 + 0.16 * (1 - v), mix(1.0, -0.4, v)], 2, 1, {
    t: 0.1,
    flat: true,
    a: 0.3,
    top: ACC,
    under: CREAM,
    rim: WHITE,
  })
  for (let i = 0; i < 2; i++) {
    const y = y1 + i * d
    k.box(SECOND, -W, y, -0.35, X, y + 0.42, 0, 'd')
    k.box(SECOND, -W, y + 0.42, -0.35, -W + 0.45, y + d, 0, 'du')
    k.box(SECOND, -1.05, y + 0.42, -0.35, -0.7, y + d, 0, 'du')
    k.box(SECOND, 2.45, y + 0.42, -0.35, X, y + d, 0, 'du')
    k.box(SECOND, -W + 0.45, y + d - 0.22, -0.35, 2.45, y + d, 0, 'u')
    glazing(
      k,
      [
        [-W + 0.45, -0.05],
        [-2.65, -0.05],
        [-1.05, -0.05],
      ],
      y + 0.42,
      () => y + d - 0.22,
      { id: [44, 41][i], scale: 0.9, h: 1, bar: 0.08 }
    )
    glazing(
      k,
      [
        [-0.7, -0.05],
        [0.9, -0.05],
        [2.45, -0.05],
      ],
      y + 0.42,
      () => y + d - 0.22,
      { id: [41, 43][i], scale: 0.9, h: 1, bar: 0.08 }
    )
    balcony(k, -W + 0.25, -0.95, y + 0.02, 0.95, i ? SUNNY : ACC, i ? 0 : 4)
    balcony(k, -0.8, 2.6, y + 0.02, 0.95, i ? ACC : SUNNY, i ? 5 : 0)
  }
  k.box(SECOND, -W, y1 + 2 * d, -0.35, X, H, 0, 'd')
  for (const x of [-W, W])
    panel(k, SECOND, x > 0 ? [x, -D * 0.5] : [x, -D], x > 0 ? [x, -D] : [x, 0], -0.5, H)
  panel(k, CREAM, [W, -D], [-W, -D], -0.5, H)
  rear(k, W, D, H, 6)
  gable(k, W, -1.1, D, H)
  lid(k, -W - 0.35, X, -D - 0.3, 1.05, H)
  // the blade, read by whoever comes along the street
  k.box(ACC, 3.68, y1 + 0.9, 0.3, 3.92, H + 2.1, 1.3, 'b')
  k.box(WHITE, 3.62, H + 2.1, 0.26, 3.98, H + 2.2, 1.36, '')
  k.box(WHITE, 3.62, y1 + 0.8, 0.26, 3.98, y1 + 0.9, 1.36, '')
  k.near(() => {
    const t = 'ORBIT',
      s = (H + 2.1 - y1 - 0.9) / 5
    for (const e of [1, -1])
      for (let i = 0; i < 5; i++)
        k.at([3.8 + e * 0.13, H + 2.1 - (i + 0.86) * s, 0.8], [0, 0, -e], [0, 1, 0], () =>
          cutout(k, TOOLS.letters(t[i], { wide: 1.15, fine: 1 }), 0, 0, s * 0.66, 0, 0.05, 0.24, WHITE)
        )
  })
  k.at([(X + W) / 2, H + 3.9, -1], [1, 0, 0], [0, 1, 0], () => mark(k, 1.05, WHITE, ACC, SUNNY, 0.06))
  k.keep(() => k.rod(WHITE, [(X + W) / 2, H + 2.7, -1], [(X + W) / 2, H + 3.3, -1], 0.05, 4))
  k.light([-1.5, 2.7, 0.1], 0xffd9a0, { h: 0.28, reach: 8, power: 6, halo: 0 })
  k.light([3.8, H, 1.9], 0xffd9a0, { h: 0.3, reach: 7, power: 4, halo: 0.8 })
}
// The show room: a hall without a corner, the new model on its turntable, a round roof like a plate with the name on its rim
function showroom(k) {
  const W = 5.6,
    H = 4.35,
    D = 7.2,
    x0 = -W + 0.2,
    x1 = W - 0.2
  hall(k, x0, x1, -5.4, -0.35, 0.3, H, 0x8d724e, 0x624930)
  k.box(FLOOR, -W, -0.5, -5.4, W, 0.3, 0.0, 'd', 3)
  k.box(ACC, -W - 0.02, 0.16, -0.02, W + 0.02, 0.3, 0.03, 'b')
  k.keep(() => {
    for (const x of [-W + 0.1, -1.9, 1.9, W - 0.1])
      k.rod(WHITE, [x, 0.3, -0.2], [x, H, -0.2], 0.07, k.far ? 3 : 6)
  })
  k.box(FIELD, W - 0.9, -0.5, -5.6, W, H, -3.6, 'du', 1.5)
  for (const x of [-W, W]) panel(k, SECOND, x > 0 ? [x, -3.4] : [x, -D], x > 0 ? [x, -D] : [x, -3.4], -0.5, H)
  panel(k, CREAM, [W, -D], [-W, -D], -0.5, H)
  rear(k, W, D, H, 7)
  k.at([-0.4, 0.3, -2.35], [1, 0, 0], [0, 1, 0], () => {
    k.lathe(
      (j) => (j === 1 ? CHROME : WHITE),
      [
        [2.95, 0],
        [2.95, 0.1],
        [2.88, 0.16],
        [0.01, 0.16],
      ],
      k.far ? 8 : 26,
      0.4
    )
  })
  if (!k.far)
    k.at([-0.4, 0.4, -2.35], [cos(0.62), 0, -sin(0.62)], [0, 1, 0], () => hover(k, { ...COMET, inside: 1 }))
  k.near(() => {
    for (const x of [-3.9, 3.3])
      k.at([x, 3.35, -2.4], [1, 0, 0], [0, 1, 0], () =>
        k.lathe(
          (j) => (j ? ACC : lamp(0xffe9c0, 1)),
          [
            [0.001, -0.05],
            [0.42, -0.02],
            [0.08, 0.24],
            [0.03, 1.0],
          ],
          12,
          0.8
        )
      )
    k.at([4.2, 0.3, -1.2], [cos(-0.5), 0, sin(-0.5)], [0, 1, 0], () =>
      robot(
        k,
        [
          [
            [-0.32, 1.0, 0],
            [-0.52, 1.1, 0.2],
            [-0.62, 1.4, 0.36],
          ],
          [
            [0.32, 1.0, 0],
            [0.4, 0.86, 0.3],
            [0.22, 0.92, 0.56],
          ],
        ],
        false,
        true
      )
    )
  })
  // the plate, thrown forward over the pavement
  shell(
    k,
    (u, v) => {
      const a = u * 2 - 1,
        x = a * (W + 0.55),
        z = mix(1.05 * (1 - 0.55 * a * a), -D - 0.2, v)
      return [x, H + 0.28 + 0.1 * (1 - v), z]
    },
    k.far ? 4 : 12,
    1,
    { t: 0.34, flat: true, a: 0.6, top: PEBBLE, under: CREAM, rim: ACC }
  )
  word(k, 'JUNIPER MOTORS', 0, H + 0.42, 0.74, 0.45, WHITE, 1.15)
  k.near(() => {
    for (let i = 0; i < 5; i++)
      k.box(CHROME, -4.4 + i * 2.2, H + 0.26, 0.42, -4.32 + i * 2.2, H + 0.46, 0.5, '')
  })
  k.light([-0.4, 3.2, -1], 0xffd9a0, { h: 0.24, reach: 9, power: 8, halo: 0 })
  k.light([0, 3.6, 1], 0xffd9a0, { h: 0.3, reach: 9, power: 5, halo: 0 })
}
// The laundrette: eight round doors, one of the household folding sheets, more of them drying on the roof
function laundrette(k) {
  const W = 4.6,
    H = 3.55,
    D = 6.0
  hall(k, -W + 0.3, 2.6, -3.0, -0.3, 0.12, H - 0.35, 0x6f7f74, 0x52625b)
  k.box(SECOND, -W, H - 0.35, -0.35, W, H + 0.55, 0, 'd')
  k.box(SECOND, -W, -0.5, -0.35, -W + 0.3, H - 0.35, 0, 'du')
  k.box(SECOND, 2.6, -0.5, -0.35, W, H - 0.35, 0, 'du')
  k.box(FLOOR, -W + 0.3, -0.5, -3.0, 2.6, 0.12, 0.1, 'db', 3)
  k.box(ACC, -W, -0.5, -0.02, -W + 0.32, 0.9, 0.03, 'db')
  portal(k, 3.6, 0, 0.0, 1.1, 2.25, ACC)
  k.keep(() => {
    for (const x of [-2.0, 0.4]) k.rod(WHITE, [x, 0.1, -0.25], [x, H - 0.35, -0.25], 0.05, k.far ? 3 : 5)
  })
  k.box(indoors(WHITE, 0xc9bc9c), -W + 0.5, 0.12, -3.0, 2.4, 2.15, -2.2, 'd')
  k.near(() => {
    for (let i = 0; i < 8; i++) {
      const x = -W + 1.15 + (i % 4) * 1.62,
        y = 0.66 + (i > 3 ? 1.0 : 0)
      k.at([x, y, -2.2], [1, 0, 0], [0, 0, 1], () =>
        k.lathe(
          (j) => (j < 2 ? CHROME : PANE),
          [
            [0.4, 0],
            [0.4, 0.1],
            [0.3, 0.12],
            [0.28, 0.05],
            [0.001, 0.02],
          ],
          k.level ? 8 : 16,
          0.5
        )
      )
      k.box(i % 3 ? ACC : SUNNY, x + 0.48, y + 0.22, -2.2, x + 0.66, y + 0.32, -2.17, 'b')
    }
    k.at([1.25, 0.12, -1.1], [cos(0.35), 0, sin(0.35)], [0, 1, 0], () =>
      robot(
        k,
        [
          [
            [-0.32, 1.0, 0],
            [-0.5, 1.0, 0.3],
            [-0.42, 1.22, 0.56],
          ],
          [
            [0.32, 1.0, 0],
            [0.5, 1.0, 0.3],
            [0.42, 1.22, 0.56],
          ],
        ],
        false,
        true
      )
    )
    k.at([1.25, 0, -1.1], [cos(0.35), 0, sin(0.35)], [0, 1, 0], () =>
      cloth(k, WHITE, -0.45, 0.9, 1.32, 0.95, 0.6, 1)
    )
    k.box(CRATE, -2.9, 0.12, -1.2, -2.0, 0.62, -0.6, 'd')
  })
  for (const x of [-W, W])
    panel(k, SECOND, x > 0 ? [x, 0] : [x, -D], x > 0 ? [x, -D] : [x, 0], -0.5, H + 0.55)
  panel(k, CREAM, [W, -D], [-W, -D], -0.5, H + 0.55)
  rear(k, W, D, H + 0.55, 8)
  gable(k, W, 0, D, H + 0.55)
  lid(k, -W - 0.3, W + 0.3, -D - 0.3, 0.55, H + 0.55)
  word(k, 'SOAP  SPIN  SUN', -1.0, H - 0.16, 0.46, 0.05, WHITE, 1.1)
  for (const [z, o] of [
    [-1.3, 1],
    [-3.0, 0],
  ]) {
    const y0 = H + 0.8
    k.keep(() => {
      for (const x of [-4.1, 4.1]) k.rod(WHITE, [x, y0, z], [x, y0 + 2.35, z], 0.05, k.far ? 3 : 5)
      k.near(() => k.rod(CHROME, [-4.1, y0 + 2.25, z], [4.1, y0 + 2.25, z], 0.012, 3))
    })
    const M_ = [ACC, WHITE, SUNNY, CREAM, SEA, WHITE]
    let x = -3.8
    for (let i = 0; x < 3.4; i++) {
      const w = [1.4, 0.8, 1.7, 0.7, 1.2][(i + o) % 5]
      cloth(
        k,
        M_[(i + o) % 6],
        x,
        min(w, 3.8 - x),
        y0 + 2.22,
        [1.6, 1.0, 1.75, 0.9, 1.4][(i + o) % 5],
        z,
        i + o
      )
      x += w + 0.14
    }
  }
  k.light([-1, 2.8, 0.3], 0xffe6c0, { h: 0.24, reach: 8, power: 6, halo: 0 })
}
// Flowers in steps under a striped awning, a garden on the roof
function florist(k) {
  const W = 3.6,
    H = 3.3,
    D = 5.4
  hall(k, -W + 0.25, W - 0.25, -2.6, -0.2, 0.05, H - 0.25, 0x80664a, 0x5c4330)
  k.box(SECOND, -W, H - 0.25, -0.3, W, H + 0.5, 0, 'd')
  for (const [a, b] of [
    [-W, -W + 0.25],
    [W - 0.25, W],
  ])
    k.box(SECOND, a, -0.5, -0.3, b, H - 0.25, 0, 'du')
  k.box(FLOOR, -W, -0.5, -2.6, W, 0.05, 0.5, 'db', 3)
  awning(k, -W, W, H - 0.12, 1.0, 9)
  k.near(() => {
    const C_ = [0xc5622b, 0xd9a23a, 0xe8dcc0, 0x984631, 0x85abbd, 0xd9a23a]
    for (let j = 0; j < 3; j++) {
      const y = 0.05 + j * 0.42,
        z = 0.3 - j * 0.62
      k.box(WALNUT, -W + 0.4, -0.4, z - 0.55, W - 1.5, y + 0.02, z, 'd')
      for (let i = 0; i < 8; i++) {
        const x = -W + 0.75 + i * 0.62
        k.at([x, y + 0.02, z - 0.28], [1, 0, 0], [0, 1, 0], () =>
          k.lathe(
            i % 3 ? CHROME : SEA,
            [
              [0.15, 0],
              [0.2, 0.3],
              [0.001, 0.28],
            ],
            k.level ? 5 : 8,
            0.6
          )
        )
        clump(
          k,
          x,
          y + 0.52,
          z - 0.28,
          0.3,
          0.26,
          k.level ? 4 : 9,
          i + j * 9 + 400,
          indoors(M.leaf, C_[(i + j * 2) % 6], 0.34)
        )
      }
    }
    k.at([W - 0.8, 0.05, -0.7], [cos(-0.3), 0, sin(-0.3)], [0, 1, 0], () =>
      robot(
        k,
        [
          [
            [-0.32, 1.0, 0],
            [-0.46, 0.92, 0.26],
            [-0.18, 1.06, 0.52],
          ],
          [
            [0.32, 1.0, 0],
            [0.46, 0.92, 0.26],
            [0.18, 1.06, 0.52],
          ],
        ],
        false,
        true
      )
    )
    k.at([W - 0.8, 1.28, -0.12], [1, 0, 0], [0, 1, 0], () =>
      clump(k, 0, 0, 0, 0.26, 0.26, 8, 451, indoors(M.leaf, 0xc5622b))
    )
  })
  for (const x of [-W, W]) panel(k, SECOND, x > 0 ? [x, 0] : [x, -D], x > 0 ? [x, -D] : [x, 0], -0.5, H + 0.5)
  panel(k, CREAM, [W, -D], [-W, -D], -0.5, H + 0.5)
  rear(k, W, D, H + 0.5, 9)
  gable(k, W, 0, D, H + 0.5)
  k.box(WHITE, -W - 0.12, H + 0.5, -D - 0.1, W + 0.12, H + 0.62, 0.14, '')
  k.box(HEDGE_, -W + 0.1, H + 0.6, -1.0, W - 0.1, H + 1.35, -0.25, 'd')
  k.keep(() => {
    for (const x of [-3.0, 0, 3.0])
      for (const z of [-1.4, -4.4]) k.rod(WHITE, [x, H + 0.6, z], [x, H + 2.7, z], 0.05, k.far ? 3 : 5)
    for (let i = 0; i < (k.far ? 2 : 7); i++)
      k.box(WALNUT, -3.4, H + 2.7, -1.2 - i * 0.55, 3.4, H + 2.84, -1.1 - i * 0.55, '')
  })
  word(k, 'FLORA', 0, H - 0.02, 0.42, 0.05, WHITE, 1.3)
  k.light([0, 2.6, 0.4], 0xffd9a0, { h: 0.26, reach: 7, power: 6, halo: 0 })
}
// ---- Over the main road, 12.7 m from the middle to either side
// A glazed passage from upstairs to upstairs, a clock in the middle of it, lamps under its floor
function skybridge(k) {
  const L = 8.75,
    y = 4.5,
    h = 2.35,
    w = 1.45,
    n = k.far ? 2 : 8,
    X = Array.from({ length: n + 1 }, (_, i) => mix(-L, L, i / n))
  k.box(WHITE, -L, y, -w, L, y + 0.3, w, '')
  k.box(ACC, -L - 0.01, y + 0.06, -w - 0.04, L + 0.01, y + 0.22, w + 0.04, 'ud')
  for (const s of [1, -1])
    glazing(
      k,
      X.map((x) => [s > 0 ? x : -x, s * w]),
      y + 0.3,
      () => y + h,
      { id: s > 0 ? 41 : 43, scale: 0.62, h: 1, bar: 0.1, mid: 8.7 }
    )
  shell(
    k,
    (u, v) => [mix(-L - 0.2, L + 0.2, u), y + h + 0.12 + 0.5 * sin(v * PI), mix(w + 0.45, -w - 0.45, v)],
    2,
    k.far ? 2 : 7,
    { t: 0.14, flat: true, a: 0.6, top: SECOND, under: CREAM, rim: WHITE }
  )
  for (const s of [-1, 1]) {
    k.box(FIELD, s * 8.42 - 0.33, -0.6, -1.15, s * 8.42 + 0.33, y, 1.15, 'du', 1.5)
    k.box(WHITE, s * 8.42 - 0.42, y - 0.16, -1.3, s * 8.42 + 0.42, y, 1.3, '')
  }
  k.near(() => {
    for (let i = 0; i < 7; i++) {
      const x = mix(-6.6, 6.6, i / 6)
      k.poly(lamp(0xffe2ac, 1), [
        [x - 0.3, y - 0.012, -0.16],
        [x + 0.3, y - 0.012, -0.16],
        [x + 0.3, y - 0.012, 0.16],
        [x - 0.3, y - 0.012, 0.16],
      ])
    }
  })
  for (const s of [1, -1])
    k.at([0, y + 1.35, s * (w + 0.02)], [s, 0, 0], [0, 1, 0], () => {
      k.at([0, 0, 0], [1, 0, 0], [0, 0, 1], () =>
        k.lathe(
          (j) => (j < 2 ? ACC : lamp(0xfff0d0, 0.3, PLAIN, 0xe9dcbc)),
          [
            [1.36, 0],
            [1.36, 0.26],
            [1.16, 0.3],
            [0.001, 0.3],
          ],
          k.far ? 10 : 30,
          0.4
        )
      )
      if (k.far) return
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU,
          r = i % 3 ? 0.98 : 0.92
        k.keep(() =>
          k.bar(
            DARK,
            [sin(a) * r, cos(a) * r, 0.32],
            [sin(a) * 1.08, cos(a) * 1.08, 0.32],
            i % 3 ? 0.04 : 0.08,
            0.02
          )
        )
      }
      for (const [a, l, t] of [
        [-0.98, 0.58, 0.1],
        [0.62, 0.86, 0.07],
      ])
        k.keep(() =>
          k.bar(DARK, [-sin(a) * 0.14, -cos(a) * 0.14, 0.34], [sin(a) * l, cos(a) * l, 0.34], t, 0.02)
        )
    })
  for (const x of [-5, 0, 5]) k.light([x, y - 0.1, 0], 0xffd9a0, { h: 0.3, reach: 9, power: 6, halo: 0.6 })
}
// Metis Oil: two leaves of concrete on one leg each, lamps in their undersides, meeting over the road. One fills up without stopping
function oilroof(k) {
  const Z = 5.4,
    n = k.far ? 4 : 12,
    m = k.far ? 3 : 8
  for (const s of [-1, 1]) {
    const P = (u, v) => {
      const x = s * mix(0.18, 11.4, u),
        b = v * 2 - 1,
        a = clamp((abs(x) - 0.18) / 11.2),
        q = (abs(x) - 8.55) / 8.4,
        z = -b * (Z * (1 - 0.3 * (1 - a) ** 2) - 1.5 * max(0, a - 0.75))
      return [x, 5.15 + 1.55 * q * q + 0.75 * b * b - 0.35 * (abs(q) < 0.12 ? 1 - abs(q) / 0.12 : 0), z]
    }
    shell(k, P, n, m, { t: 0.26, flat: true, a: 0.6, top: SHELL, under: CREAM, rim: ACC })
    k.at([s * 8.62, 0, 0], [1, 0, 0], [0, 1, 0], () =>
      k.lathe(
        SHELL,
        [
          [0.62, -0.6],
          [0.42, 0.4],
          [0.3, 2.2],
          [0.36, 3.9],
          [0.7, 4.8],
          [1.25, 5.12],
        ],
        k.far ? 6 : 14,
        0.9
      )
    )
    k.near(() => {
      for (const [x, z] of [
        [2.2, -2.4],
        [2.2, 2.4],
        [5.2, -2.7],
        [5.2, 2.7],
        [5.4, 0],
        [2.0, 0],
      ]) {
        const b = z / Z,
          q = (x - 8.55) / 8.4,
          y = 4.85 + 1.55 * q * q + 0.75 * b * b
        k.at([s * x, y, z], [1, 0, 0], [0, 1, 0], () =>
          k.lathe(
            lamp(0xffe6b8, 1),
            [
              [0.001, -0.07],
              [0.42, -0.05],
              [0.46, 0.1],
            ],
            k.level ? 7 : 14,
            0.8
          )
        )
      }
    })
    // the pumps: a drop on a foot, two hoses
    for (const z of [-2.4, 2.4])
      k.at([s * 8.62, 0.05, z], [1, 0, 0], [0, 1, 0], () => {
        k.lathe(
          FLOOR,
          [
            [0.62, -0.5],
            [0.6, 0.1],
            [0.001, 0.12],
          ],
          k.far ? 6 : 14,
          0.5
        )
        k.lathe(
          (j) => (j === 2 ? WHITE : j === 5 ? CHROME : ACC),
          [
            [0.26, 0.1],
            [0.32, 0.85],
            [0.33, 0.95],
            [0.33, 1.45],
            [0.3, 1.55],
            [0.12, 1.85],
            [0.16, 1.95],
            [0.18, 2.15],
            [0.001, 2.35],
          ],
          k.far ? 6 : 14,
          0.8
        )
        k.near(() => {
          for (const e of [-1, 1])
            k.keep(() =>
              k.tube(
                DARK,
                [
                  [0, 1.35, e * 0.32],
                  [-s * 0.1, 1.1, e * 0.62],
                  [-s * 0.05, 0.55, e * 0.6],
                  [0, 0.9, e * 0.36],
                ],
                0.035,
                4
              )
            )
        })
      })
    k.light([s * 4, 4.7, 0], 0xffe0b0, { h: 0.3, reach: 11, power: 8, halo: 0.5 })
  }
  for (const e of [1, -1])
    k.at([0, 7.05, e * 2.6], [e, 0, 0], [0, 1, 0], () => {
      word(k, 'METIS OIL', 0, -0.05, 1.15, 0, ACC, 1.2)
      k.near(() => k.box(WHITE, -4.3, -0.18, -0.02, 4.3, -0.06, 0.09, ''))
    })
  k.keep(() => {
    for (const x of [-3.6, 0, 3.6])
      for (const z of [-2.55, 2.55]) k.rod(WHITE, [x, 5.7, z], [x, 6.95, z], 0.06, 3)
  })
}
// Washing day over the main road: lines from house to house, high enough for everybody
function washlines(k) {
  const L = 8.7
  for (const s of [-1, 1])
    for (const z of [-2.1, 2.1])
      k.keep(() => {
        k.rod(WHITE, [s * L, -0.4, z], [s * L, 8.0, z], 0.08, k.far ? 3 : 6)
        k.near(() =>
          k.at([s * L, 8.05, z], [1, 0, 0], [0, 1, 0], () =>
            k.lathe(
              ACC,
              [
                [0.001, -0.14],
                [0.14, 0],
                [0.001, 0.14],
              ],
              8,
              2
            )
          )
        )
      })
  for (const s of [-1, 1]) k.box(WHITE, s * L - 0.05, 7.6, -2.1, s * L + 0.05, 7.7, 2.1, '')
  const M_ = [WHITE, ACC, CREAM, SUNNY, SECOND, WHITE, SEA]
  for (const [z, o, y] of [
    [-1.5, 0, 7.6],
    [0, 3, 7.35],
    [1.5, 5, 7.6],
  ]) {
    const Y = (x) => y - 0.55 * (1 - (x / L) ** 2)
    k.near(() =>
      k.keep(() =>
        k.tube(
          CHROME,
          Array.from({ length: 7 }, (_, i) => {
            const x = mix(-L, L, i / 6)
            return [x, Y(x), z]
          }),
          0.014,
          3
        )
      )
    )
    let x = -7.6 + o * 0.3
    for (let i = 0; x < 6.6; i++) {
      const w = [1.6, 0.8, 1.3, 0.7, 1.5][(i + o) % 5]
      cloth(
        k,
        M_[(i * 3 + o) % 7],
        x,
        w,
        Y(x + w / 2) - 0.02,
        [1.45, 0.95, 1.25, 0.85, 1.4][(i + o) % 5],
        z,
        i + o
      )
      x += w + [0.5, 0.2, 0.9, 0.3][(i + o) % 4]
    }
  }
}
// A string of lamps over the main road
function lampstring(k) {
  const L = 8.7,
    Y = (x) => 6.1 - 1.0 * (1 - (x / L) ** 2)
  k.keep(() => {
    for (const s of [-1, 1]) k.rod(WHITE, [s * L, -0.4, 0], [s * L, 6.2, 0], 0.07, k.far ? 3 : 5)
    k.tube(
      DARK,
      Array.from({ length: k.far ? 3 : 11 }, (_, i) => {
        const x = mix(-L, L, i / (k.far ? 2 : 10))
        return [x, Y(x), 0]
      }),
      0.018,
      3
    )
  })
  if (k.far) return
  for (let i = 0; i < 13; i++) {
    const x = mix(-L, L, (i + 0.5) / 13),
      m = [0xffd890, 0xffb070, 0xffe8c0][i % 3]
    k.at([x, Y(x) - 0.2, 0], [1, 0, 0], [0, 1, 0], () =>
      k.lathe(
        (j) => (j < 2 ? lamp(m, 1, PLAIN, 0xe8d8b0) : CHROME),
        [
          [0.001, -0.19],
          [0.17, -0.07],
          [0.15, 0.07],
          [0.04, 0.16],
          [0.001, 0.19],
        ],
        k.level ? 5 : 9,
        1.4
      )
    )
  }
  for (const x of [-4.5, 0, 4.5]) k.light([x, 4.9, 0], 0xffd9a0, { h: 0.3, reach: 8, power: 5, halo: 0.9 })
}
// A stall of the market on the pavement: what grows on the terraces, under a striped roof
function stall(k) {
  const W = 2.1,
    y = 2.45,
    n = k.far ? 1 : 7,
    w = (W * 2 + 0.4) / n
  for (const s of [1, -1])
    for (let i = 0; i < n; i++) {
      const m = i & 1 ? WHITE : ACC,
        a = -W - 0.2 + i * w,
        b = a + w,
        q = [
          [a, y, s * 1.0],
          [b, y, s * 1.0],
          [b, y + 0.62, 0],
          [a, y + 0.62, 0],
        ],
        r = [
          [a, y - 0.2, s * 1.01],
          [b, y - 0.2, s * 1.01],
          [b, y, s * 1.0],
          [a, y, s * 1.0],
        ]
      k.poly(m, s > 0 ? q : q.reverse())
      k.near(() => k.poly(m, s > 0 ? r : r.reverse()))
    }
  k.poly(CREAM, [
    [-W - 0.2, y - 0.01, -1],
    [W + 0.2, y - 0.01, -1],
    [W + 0.2, y - 0.01, 1],
    [-W - 0.2, y - 0.01, 1],
  ])
  k.keep(() => {
    for (const x of [-W, W])
      for (const z of [-0.85, 0.85]) k.rod(WHITE, [x, -0.3, z], [x, y, z], 0.045, k.far ? 3 : 5)
  })
  k.box(WALNUT, -W + 0.1, -0.3, -0.55, W - 0.1, 0.78, 0.6, 'd')
  k.box(SECOND, -W + 0.08, 0.62, 0.6, W - 0.08, 0.8, 0.63, 'b')
  k.near(() => {
    const C_ = [0xd9772a, 0x8a2f22, 0x6d8a4c, 0xdfa93a, 0xc9b58a]
    for (let i = 0; i < 5; i++) {
      const x = -W + 0.52 + i * 0.79,
        m = mat(PLAIN, C_[i], { g: 0.4 })
      k.at([x, 0.86, 0.05], [1, 0, 0], unit([0, 1, 0.35]), () => {
        k.box(CRATE, -0.35, -0.1, -0.42, 0.35, 0.12, 0.42, 'd')
        for (let a = 0; a < (k.level ? 6 : 15); a++)
          k.at(
            [-0.24 + (a % 3) * 0.24, 0.17, -0.32 + floor(a / 3) * (k.level ? 0.5 : 0.16)],
            [1, 0, 0],
            [0, 1, 0],
            () =>
              k.lathe(
                m,
                [
                  [0.001, -0.11],
                  [0.12, 0],
                  [0.001, 0.11],
                ],
                k.level ? 4 : 6,
                2
              )
          )
      })
    }
  })
  k.light([0, 2.2, 0.4], 0xffd9a0, { h: 0.3, reach: 6, power: 4, halo: 0.5 })
}
// The airlock at the end of the avenue: a round door as wide as a street in the end wall of the town. A collar with fifteen ribs, a lamp in
// each; eight leaves that turn aside when it opens, light behind them; a round window in the middle, and through it one sees where one is
function airlock(k) {
  // As much door as the wall carries: 51 m across. A funnel of light, ribs with lamps round it. Its leaves turn: they are `iris` in juniper-door.js
  const cy = 10.6,
    R = 12.3,
    r0 = 5.5,
    n = k.far ? 28 : 72,
    GLOW = lamp(0xf07a1c, 1, PLAIN, 0xcf7a34),
    HOT = lamp(0xffd08a, 1, PLAIN, 0xe0b878),
    lit = (m, q) => ({ ...m, e: [0.42 * q, 0.29 * q, 0.13 * q], h: 1 }),
    shell = lit(SHELL, 0.34),
    teal = lit(ACC, 0.22),
    sun = lit(SECOND, 0.55)
  k.at([0, cy, 0], [1, 0, 0], [0, 0, 1], () => {
    k.lathe(
      (j) => [SHELL, ACC, SHELL, SHELL, SECOND, GLOW, shell, teal, HOT, shell][j],
      [
        [17.0, -6.2],
        [17.0, 1.2],
        [16.5, 2.0],
        [15.8, 2.2],
        [15.2, 2.2],
        [14.8, 1.8],
        [13.1, -0.2],
        [12.95, -0.3],
        [12.8, -1.0],
        [12.4, -1.7],
        [R - 0.15, -2.7],
      ],
      n,
      0.4
    )
  })
  // fins across the band of light, like the leaves of a lampshade: they give it depth and size
  for (let i = 0, q = k.far ? 20 : 40; i < q; i++) {
    const a = ((i + 0.5) / q) * TAU
    k.at([0, cy, 0], [cos(a), -sin(a), 0], [sin(a), cos(a), 0], () =>
      k.box(shell, -0.09, 12.9, -0.6, 0.09, 14.95, 2.0, 'b')
    )
  }
  for (let i = 0; i < 19; i++) {
    const a = (i / 18 - 0.5) * 4.24
    k.at([0, cy, 0], [cos(a), -sin(a), 0], [sin(a), cos(a), 0], () => {
      k.box(SHELL, -0.62, 15.5, -6.2, 0.62, 18.3, 2.9, 'b')
      k.box(ACC, -0.46, 18.3, -6.0, 0.46, 18.6, 2.4, 'd')
      k.box(HOT, -0.26, 16.0, 2.9, 0.26, 17.8, 2.98, 'b')
    })
  }
  // lamps on both sides of the way; its floor belongs to the deck (juniper-outside.js)
  for (const z of [8, 15, 22])
    for (const x of [-8.3, 8.3]) {
      k.box(SHELL, x - 0.24, -0.4, z - 0.24, x + 0.24, 0.95, z + 0.24, 'd')
      k.box(HOT, x - 0.19, 0.95, z - 0.19, x + 0.19, 1.22, z + 0.19, 'd')
      k.box(ACC, x - 0.3, 1.22, z - 0.3, x + 0.3, 1.32, z + 0.3, '')
    }
  for (const [x, y] of [
    [-9, 18.5],
    [9, 18.5],
    [-13, 8],
    [13, 8],
    [0, 3],
  ])
    k.light([x, y, 3.4], 0xffcf8c, { h: 0.3, reach: 16, power: 8, halo: 0.8 })
  for (const z of [8, 15, 22])
    for (const x of [-8.3, 8.3]) k.light([x, 1.1, z], 0xffd9a0, { h: 0.3, reach: 5, power: 3, halo: 0.3 })
}
// The far bank of the creek: boulders shoulder to shoulder, three that have rolled into the water, tufts of grass in the gaps
function stone(k, m, x, y, z, r, h, seed) {
  // a boulder with few, broad faces: rings with a wobble, flat on top, turned about its own foot
  const d = dice(seed),
    n = k.far ? 6 : 8,
    turn = d() * TAU,
    sx = 0.88 + d() * 0.3,
    sz = 0.82 + d() * 0.26,
    lean = (d() - 0.5) * 0.3,
    w = Array.from({ length: n }, () => 0.84 + d() * 0.3),
    R = [
      [0.7, -1],
      [1.0, -0.35],
      [0.97, 0.18],
      [0.76, 0.62],
      [0.36, 0.84],
    ]
  const L = R.map(([a, b], q) =>
    Array.from({ length: n + 1 }, (_, i) => {
      const t = ((i % n) / n) * TAU + turn,
        e = a * r * (w[i % n] + (q - 2) * 0.045 * (i % 2 ? 1 : -1))
      return [
        x + sin(t) * e * sx + lean * b * h,
        y + b * h * (1 + 0.12 * sin(t * 2 + seed)),
        z + cos(t) * e * sz,
      ]
    })
  )
  skin(k, m, L, 0.62)
  k.poly(m, L[4].slice(0, n).reverse())
}
function boulders(k) {
  const m = [0x9c8c6e, 0x877a60, 0xab9b7c, 0x7b7058].map((c) => mat(PLAIN, c, { g: 0.14 }))
  let x = -3.7
  for (let i = 0; x < 3.8; i++) {
    const w = [1.25, 0.92, 1.4, 1.05, 0.85][i % 5]
    stone(
      k,
      m[i % 4],
      x + w * 0.5,
      -0.74 - 0.07 * (i % 3),
      -0.1 + 0.2 * (i % 2),
      w * 0.66,
      0.62 + 0.08 * (i % 2),
      i + 410
    )
    x += w * 0.88
  }
  for (const [x, z, r, i] of [
    [-2.7, 1.25, 0.62, 1],
    [1.3, 1.6, 0.74, 2],
    [3.0, 1.0, 0.5, 3],
  ])
    stone(k, m[i], x, -1.35, z, r, 0.62, i + 440)
  k.near(() => {
    for (let i = 0; i < 6; i++)
      clump(
        k,
        -3.1 + i * 1.22,
        -0.34,
        -0.3,
        0.3,
        0.15,
        7,
        i + 470,
        paint(M.leaf, i % 2 ? 0x55703a : 0x6b7f42)
      )
  })
}
// ---- Fill the table
// What stands on a flat roof: the chimney of the living room through it, sheet lead at its foot, two pots; caps of the fans, a dome of glass over the bath, a mast for the wireless
function roofstack(k) {
  k.box(FIELD, -0.85, -0.3, -0.55, 0.85, 2.7, 0.55, 'du', 1.5)
  k.box(WHITE, -1.02, 2.7, -0.72, 1.02, 2.88, 0.72, '')
  k.box(ACC, -1.05, 2.75, -0.75, 1.05, 2.83, 0.75, 'du')
  k.near(() => {
    k.box(CHROME, -0.98, -0.02, -0.68, 0.98, 0.14, 0.68, 'd')
    for (const x of [-0.4, 0.4])
      k.at([x, 2.88, 0], [1, 0, 0], [0, 1, 0], () =>
        k.lathe(
          (j) => (j < 2 ? mat(PLAIN, 0xa8593a, { g: 0.2 }) : DARK),
          [
            [0.2, 0],
            [0.17, 0.42],
            [0.13, 0.42],
            [0.001, 0.3],
          ],
          10,
          0.6
        )
      )
  })
}
function roofvents(k) {
  const n = k.far ? 6 : 14
  for (const [x, z, h, r] of [
    [-1.5, 0.2, 0.62, 0.3],
    [-0.7, -0.45, 0.85, 0.24],
    [1.9, -0.2, 0.55, 0.34],
  ])
    k.at([x, 0, z], [1, 0, 0], [0, 1, 0], () =>
      k.lathe(
        (j) => (j < 2 ? SHELL : j < 4 ? CHROME : ACC),
        [
          [r * 0.62, -0.1],
          [r * 0.55, h * 0.62],
          [r * 0.55, h * 0.64],
          [r * 1.12, h * 0.7],
          [r * 1.05, h * 0.86],
          [0.001, h],
        ],
        n,
        0.7
      )
    )
  k.at([0.55, 0, 0.35], [1, 0, 0], [0, 1, 0], () =>
    k.lathe(
      (j) => (j < 2 ? WHITE : PANE),
      [
        [0.72, -0.1],
        [0.72, 0.22],
        [0.62, 0.26],
        [0.52, 0.52],
        [0.28, 0.7],
        [0.001, 0.76],
      ],
      n,
      0.8
    )
  )
  k.keep(() => k.rod(CHROME, [2.5, -0.1, -0.5], [2.5, 3.0, -0.5], 0.035, 4, 0.018))
  k.near(() => burst(k, 2.5, 2.9, -0.5, 0.42, ACC, 8))
}
// A rock in the creek, 1 to its edge, its foot dark with water, moss on its head
function wetrock(k) {
  stone(k, mat(PLAIN, 0x5a5244, { g: 0.55 }), 0, -0.25, 0, 1.04, 0.42, 511)
  stone(k, mat(PLAIN, 0x857a63, { g: 0.16 }), 0.04, 0.06, -0.03, 0.86, 0.4, 511)
  k.near(() => {
    for (let i = 0; i < 3; i++)
      clump(
        k,
        -0.2 + i * 0.22,
        0.34 + 0.05 * (i & 1),
        0.1 - 0.12 * i,
        0.24,
        0.07,
        3,
        i + 530,
        paint(M.leaf, 0x55703a)
      )
  })
}
Object.assign(MODELS, {
  wetrock,
  roofstack,
  roofvents,
  airlock,
  boulders,
  crane,
  bakery,
  hotel,
  showroom,
  laundrette,
  florist,
  skybridge,
  oilroof,
  washlines,
  lampstring,
  stall,
  garagehouse,
  backgarage,
  backkitchen,
  laundry,
  backdock,
  backstairs,
  binnook,
  milkvan,
  festoon,
  skyway,
  towngate,
  footbridge,
  carport,
  mailboxes,
  screens,
  hedgerow,
  greenwall,
  busstop,
  orangestand,
  cafe,
  planter,
  folds,
  vaults,
  rotunda,
  dome,
  sail,
  drivein,
  parasols,
  needle,
  needletop,
  drop,
  tallsign,
  arch,
  fountain,
  ...ads,
  bendright: (k) => bendsign(k, 1),
  bendleft: (k) => bendsign(k, -1),
  stones,
  bed,
  mower,
  griller,
  waterer,
  robodog,
  pods,
  butterfly,
  drum,
  aframe,
  shells,
  saucer,
  rail,
  railbend: (k) => rail(k, 1.22),
  gate,
  streetlamp: stemlamp,
  pylon,
  railcar,
  railnose: (k) => railcar(k, 1),
  comet,
  minnow,
  kidney,
  lounge,
  juniper,
  bowl,
  pennant,
  perch,
})
