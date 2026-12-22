// Ganymede keeps what stands there today, the launch tower with its crane, the station across the road, the pressure drums, the launcher,
// and gets a dam: massive battered concrete along the outside of a long bend, with the road at its foot. Water has run down it for years,
// and where it ran most it froze. The dam feeds the rest: lines run to the station, and a pressure pipe crosses the road behind it.
// Straight edges, flat roofs, slanted glass, bands of light. Nothing round-arched, no hats.
//
// Same frame as in landmarks.js: origin on the ground, +x away from the road, y up. k is its Kit, L its texture layers.
import { lerp, clamp, random, PI, TAU } from './mesh.js'
import { strip, mix, ICE_ } from './shipyard.js'

const { sin, cos, min, max, hypot, sqrt, floor } = Math
const DEEP = 12,
  DARK = 0x2b2a2c,
  DAMP = 0x4e5552,
  RIME = 0xc3d6dd,
  STEELY = 0x4a5a60,
  CONCRETE = 0x9aa3a5,
  PALE = 0xaeb5b9,
  HULLS = 0xd3d6d2,
  RUST = 0xb4562a,
  FRAME = 0x8a9196,
  COLD = 0xbfe9ff,
  ROOM = 0xd8b98a
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k],
  size = (a) => hypot(a[0], a[1], a[2]),
  unit = (a) => {
    const l = size(a) || 1
    return [a[0] / l, a[1] / l, a[2] / l]
  }
const soft = (a, b, x) => {
  x = clamp((x - a) / (b - a))
  return x * x * (3 - 2 * x)
}
const shuttle = (t, period, ph = 0) => {
  const u = (((t / period + ph) % 1) + 1) % 1
  return soft(0.06, 0.46, u) - soft(0.56, 0.96, u)
}
// A stepped mass. M(d,e,y) maps along, inwards and up into the local frame; prof is a line [e,y] that climbs from the foot.
// Risers darken towards their foot, treads and edges are light. ds: where it is cut along d.
const facing = (M, d) => {
  const a = M(d, 0, 0),
    b = M(d, 1, 0)
  return unit(sub(b, a))
}
export const steps = (
  k,
  L,
  M,
  ds,
  prof,
  col,
  { layer = L.STONE, lo = 0.7, hi = 1.16, frost = true } = {}
) => {
  const E = ds.map((d) => facing(M, d)),
    y0 = max(0, prof[0][1]),
    y1 = prof.at(-1)[1],
    t = (y) => lerp(0.86, 1.1, clamp((y - y0) / (y1 - y0)))
  for (let i = 1; i < prof.length; i++) {
    const [e, y] = prof[i - 1],
      [f, v] = prof[i],
      l = hypot(f - e, v - y),
      up = (f - e) / l,
      out = (v - y) / l,
      flat = out < 0.2
    strip(
      k,
      L,
      ds.map((d) => M(d, e, y)),
      ds.map((d) => M(d, f, v)),
      E.map((n) => [-n[0] * out, up, -n[2] * out]),
      flat && frost ? RIME : col,
      layer,
      () => (flat ? 1.35 : lo * t(y)),
      () => (flat ? 1.2 : hi * t(v))
    )
  }
}
// Buttress: the same line, w wide, with lit edges, its sides running back to the wall at depth back
export const buttress = (k, L, M, d, w, prof, back, col, c = 0.4) => {
  const h = w / 2
  steps(k, L, M, [d - h + c, d + h - c], prof, col, { lo: 0.86, hi: 1.3 })
  for (const s of [-1, 1]) {
    const e = facing(M, d),
      side = unit(sub(M(d + s, 0, 0), M(d, 0, 0))),
      n = unit([side[0] - e[0], 0, side[2] - e[2]]),
      N = prof.map(() => n),
      y1 = prof.at(-1)[1],
      t = (i) => lerp(1.2, 1.75, clamp(prof[i][1] / y1))
    strip(
      k,
      L,
      prof.map(([e, y]) => M(d + s * (h - c), e, y)),
      prof.map(([e, y]) => M(d + s * h, e + c, y)),
      N,
      col,
      L.STONE,
      t,
      t,
      true
    )
    strip(
      k,
      L,
      prof.map(([e, y]) => M(d + s * h, e + c, y)),
      prof.map(([, y]) => M(d + s * h, back, y)),
      prof.map(() => side),
      col,
      L.STONE,
      (i) => lerp(0.62, 1.05, clamp(prof[i][1] / y1)),
      (i) => lerp(0.5, 0.86, clamp(prof[i][1] / y1)),
      true
    )
  }
}
// Where water ran: two stains side by side that thin out downwards, one longer than the other
const streak = (k, p, n, w, h) => {
  const s = [n[2], 0, -n[0]],
    o = add(p, n, 0.06),
    q = (x, y) => {
      const v = add(o, s, x * w)
      return [v[0], v[1] - y * h, v[2]]
    }
  for (const [x, u, l, c] of [
    [-0.24, 0.5, 1, DAMP],
    [0.27, 0.42, 0.56, 0x656c69],
  ])
    k.quad(
      q(x - u * 0.12, l),
      q(x + u * 0.12, l),
      q(x + u / 2, 0),
      q(x - u / 2, 0),
      c,
      3,
      undefined,
      undefined,
      1.12,
      0.8
    )
}
// Grid of points as one skin: every point belongs to its neighbours, so neither light nor texture breaks anywhere. g[j][i]: row j from
// the bottom, point i across. The texture hangs from the top row and is drawn out downwards, tone(i,j) and white(i,j) paint it
const drape = (k, L, g, col, tone, white, { across = 7.3, down = 70, u0 = 0 } = {}) => {
  const J = g.length - 1,
    n = g[0].length - 1,
    m = n >> 1,
    c = L.ink(col),
    w = L.ink(0xe4eef2),
    at = []
  let base
  for (let i = 0, u = u0; i <= n; i++) {
    if (i) u += size(sub(g[J][i], g[J][i - 1])) / across
    for (let j = J, v = 0; j >= 0; j--) {
      if (j < J) v -= size(sub(g[j + 1][i], g[j][i])) / down
      const p = sub(g[j][min(n, i + 1)], g[j][max(0, i - 1)]),
        q = sub(g[min(J, j + 1)][i], g[max(0, j - 1)][i]),
        f = white(i, j)
      const x = k.vert(
        g[j][i],
        unit([p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]]),
        L.shade(
          c.map((s, h) => lerp(s, w[h], f)),
          tone(i, j)
        ),
        u,
        v,
        L.ICE
      )
      base ??= x
    }
  }
  const id = (i, j) => base + i * (J + 1) + J - j
  for (let i = 0; i < n; i++)
    for (let j = 0; j < J; j++)
      k.ix.push(id(i, j), id(i + 1, j), id(i + 1, j + 1), id(i, j), id(i + 1, j + 1), id(i, j + 1))
}
// Frozen fall: one curtain from the edge at the top down a profile [e,y]. It ran in strands of different strength, bulged where it met a
// ledge, and stopped at different heights: some strands reach the ground, the others end in icicles
export const fall = (k, L, M, d0, d1, prof, { n = 12, J = 8, wide = 1.25, deep = 1.8, hang = 8 } = {}) => {
  const r = random(1 + floor(k.rand() * 1e6)),
    m = (d0 + d1) / 2,
    l = (d1 - d0) / 2,
    top = prof.at(-1)[1],
    g0 = prof[0][1],
    R = Array.from({ length: n + 1 }, () => r())
  const e = (y) => {
    let i = 1
    while (i < prof.length - 1 && prof[i][1] < y) i++
    const [a, p] = prof[i - 1],
      [b, q] = prof[i]
    return lerp(a, b, clamp((y - p) / (q - p)))
  }
  const end = R.map((v, i) =>
      i % 6 === 2 || v > 0.9 ? g0 : g0 + 3.4 + hang * (0.25 + 0.75 * r()) * (i % 4 === 0 ? 1 : 0.65)
    ),
    bulge = Array.from({ length: J + 1 }, () => Array.from({ length: n + 1 }, () => r() ** 2))
  const soft_ = (i, j) => (bulge[j][i] * 2 + bulge[j][max(0, i - 1)] + bulge[j][min(n, i + 1)]) / 4,
    strand = (i) => (i & 1 ? 0.6 + 0.8 * R[i] : 0.12 * R[i])
  const g = Array.from({ length: J + 1 }, (_, j) =>
    Array.from({ length: n + 1 }, (_, i) => {
      const t = j / J,
        s = t + (j && j < J ? ((R[i] - 0.5) * 0.5) / J : 0),
        y = lerp(end[i], top, s),
        u = ((i + (i && i < n ? (R[i] - 0.5) * 0.55 : 0)) / n) * 2 - 1,
        f = 1 - s ** 3
      return M(
        m + u * l * lerp(wide, 1, s),
        e(y) -
          0.25 -
          (1 - u * u) * deep * (0.4 + 0.8 * (1 - s)) -
          f * (strand(i) * 1.35 + (soft_(i, j) * 2.1 * deep) / 1.8) +
          (j ? 0 : 0.5),
        y
      )
    })
  )
  const left = M(1, 0, 0),
    right = M(0, 0, 0),
    flip =
      (left[0] - right[0]) * (M(0, 1, 0)[2] - right[2]) - (left[2] - right[2]) * (M(0, 1, 0)[0] - right[0]) >
      0
  if (flip) for (const a of g) a.reverse()
  const o = (i) => (flip ? n - i : i)
  drape(
    k,
    L,
    g,
    0x8fbfd6,
    (i, j) => lerp(0.7, 1.08, j / J) * (o(i) & 1 ? 1.12 : 0.5 + 0.2 * R[o(i)]),
    (i, j) => clamp(soft_(o(i), j) * 1.5 - 0.25 + (o(i) & 1 ? 0.22 : 0) + (j > J - 2 ? 0.15 : 0)),
    { u0: r() }
  )
  for (let i = 1; i < n; i++)
    if (end[i] > g0 + 1 && (i & 1 || R[i] > 0.5)) {
      const p = g[0][o(i)],
        q = M(0, 0.45, 0),
        z = M(0, 0, 0),
        x = q[0] - z[0],
        y = q[2] - z[2],
        h = 1.4 + 2.6 * r()
      k.beam(
        [p[0] + x * 2, p[1] + 2.2, p[2] + y * 2],
        [p[0] + x * 0.4, p[1] - h, p[2] + y * 0.4],
        0.8 + 0.4 * R[i],
        0xb4d6e4,
        { k: 3, w2: 0.05, layer: L.ICE }
      )
    }
}
// What reached the ground: a low swell of ice in front of a fall. low(d,e): the ground there
const swell = (k, L, M, d0, d1, low, n = 8) => {
  const r = random(1 + floor(k.rand() * 1e6)),
    R = Array.from({ length: n + 1 }, () => r()),
    g = [
      [19.1, -0.5],
      [19.9, 0.7],
      [21.3, 1.7],
      [23.6, 2.5],
    ].map(([e, h], j) =>
      R.map((v, i) => {
        const u = (i / n) * 2 - 1,
          f = sqrt(max(0, 1 - u * u * 0.96)),
          d = lerp(d0, d1, (i + (i && i < n ? (R[n - i] - 0.5) * 0.6 : 0)) / n),
          q = lerp(23.4, e - (v - 0.4) * (j < 3 ? 1.1 : 0), lerp(0.35, 1, f))
        return M(d, q, low(d, q) + (j ? h * (0.45 + 1.1 * v) * f : h))
      })
    )
  const a = M(0, 0, 0),
    b = M(1, 0, 0),
    c = M(0, 1, 0),
    flip = (b[0] - a[0]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[0] - a[0]) > 0
  if (flip) for (const l of g) l.reverse()
  drape(
    k,
    L,
    g,
    0xa9cfe0,
    (i, j) => [0.62, 0.86, 1.1, 0.95][j] * (0.86 + 0.3 * R[flip ? n - i : i]),
    (i, j) => [0.1, 0.35, 0.7, 0.4][j],
    { down: 22, u0: r() }
  )
}
const lampPost = (k, P, p) => {
  k.beam([p[0], p[1] - 0.4, p[2]], [p[0], p[1] + 2.4, p[2]], 0.24, DARK, { k: 3 })
  k.lamp([p[0], p[1] + 2.7, p[2]], P.lamp, 1.7)
}
// Control cabin with a flat roof: the glass leans out over the edge, so that they can look straight down. w along the wall, d deep
const cabin = (k, L, P, w, d, { h = 3.2, lean = 1.1, glow = ROOM, m = 4, gear = true } = {}) => {
  const y = 2.6,
    W = w + lean * 2,
    D = d + lean * 2
  k.stack(
    [0, 0, 0],
    [
      [-3, w + 0.2, d + 0.2],
      [y - 0.9, w, d, CONCRETE, L.STONE],
      [y - 0.9, w + 1.6, d + 1.6],
      [y, w + 1.6, d + 1.6, DARK, L.PLATE],
      [y, w, d],
      [y + h, W, D, glow, L.GLOW],
      [y + h, W + 1.8, D + 1.8],
      [y + h + 0.35, W + 1.8, D + 1.8, COLD, L.GLOW],
      [y + h + 1.3, W + 1.5, D + 1.5, PALE, L.PLATE],
    ],
    { c: 0.1 }
  )
  for (const s of [-1, 1]) {
    for (let i = 0; i <= m; i++) {
      const f = i / m - 0.5
      k.beam([f * w, y, s * (d / 2 + 0.05)], [f * W, y + h, s * (D / 2 + 0.05)], 0.36, DARK, { k: 3 })
    }
    for (let i = 1; i < 3; i++) {
      const f = i / 3 - 0.5
      k.beam([s * (w / 2 + 0.05), y, f * d], [s * (W / 2 + 0.05), y + h, f * D], 0.36, DARK, { k: 3 })
    }
    k.beam(
      [-w * 0.5, y + h * 0.36, s * (d / 2 + lean * 0.36 + 0.06)],
      [w * 0.5, y + h * 0.36, s * (d / 2 + lean * 0.36 + 0.06)],
      0.2,
      DARK,
      { k: 3 }
    )
  }
  if (gear) {
    k.box([w * 0.2, y + h + 2, -d * 0.12], [w * 0.34, 1.5, d * 0.4], FRAME, L.MACHINE)
    k.beam([-w * 0.3, y + h + 1, -d * 0.2], [-w * 0.3, y + h + 7, -d * 0.2], 0.3, DARK, { k: 3 })
  }
  return y + h + 1.3
}

// The dam. o.along(d,e): the point d metres further along the road and e metres out from its middle
export function wall(k, o, P, L) {
  const { STONE, PLATE, RIB, GLOW, STEEL, MACHINE, HAZARD } = L,
    M = (d, e, y) => {
      const [x, z] = o.along(d, e)
      return [x, y, z]
    },
    H = 39,
    W = 16.6,
    n = 8,
    D = (i) => (i - n / 2) * W,
    col = CONCRETE,
    G = (d) => o.lift(...o.along(d, 24)),
    yaw = (d) => {
      const e = facing(M, d)
      return Math.atan2(-e[0], -e[2])
    }
  // The wall between the buttresses, eight courses with a step between each two
  const E = (y) => 24.6 + (y + 14) * 0.13,
    prof = [[E(-14), -14]]
  for (let i = 0; i < 8; i++) {
    const y = lerp(4, H - 2, (i + 1) / 8),
      e = E(i ? lerp(4, H - 2, i / 8) : -14) + i * 0.55
    prof.push([e + 0.7, y], [e + 1.15, y])
  }
  const EH = prof.at(-1)[0],
    falls = [1.5, 2.5, 5.5].map((i) => D(i)),
    posts = [0, 4, n]
  for (let i = 0; i < n; i++) {
    steps(k, L, M, [D(i), D(i + 1)], prof.slice(0, 5), 0x6f7b79)
    steps(k, L, M, [D(i), D(i + 1)], prof.slice(4), i & 1 ? 0x949b9f : col)
  }
  // Buttresses: three steps, then a long shoulder that slides back under the crown. Only three of them carry a cabin
  const foot = [
      [19.6, -14],
      [20.6, 7],
      [21.8, 7],
      [22.6, 15.5],
      [24.2, 15.5],
      [25, 24],
    ],
    bp = [...foot, [26.8, 24], [27.4, H - 9], [EH - 1.7, H - 2.2]],
    tall = [...foot, [26.8, 24], [27.6, H - 5], [28.6, H - 5], [28.9, H + 1.6]]
  for (let i = 0; i <= n; i++) {
    const d = D(i),
      end = i === 0 || i === n,
      up = posts.includes(i)
    buttress(k, L, M, d, end ? 6.4 : up ? 5.4 : 4.4, up ? tall : bp, EH + 1, i & 1 ? col : 0xa2a8ab, 0.5)
    for (const e of [22, 24.5]) k.stub(...o.along(d, e), 2.2)
    if (up)
      k.at(M(d, EH - 0.4, H + 1.4), [0, yaw(d), 0], () => {
        const y = cabin(k, L, P, end ? 7 : 9, 9.6, { m: end ? 4 : 5 })
        k.lamp([-(end ? 7 : 9) * 0.3, y + 6, -1.9], P.beacon, 3, [0.4, i * 0.1])
      })
    streak(
      k,
      M(d + 1.1, 20.75, 6.6),
      facing(M, d).map((v) => -v),
      1.1,
      6
    )
  }
  // Crown: a band that hangs over with a line of light under it, a parapet, the road on top, the back
  const ds = Array.from({ length: n + 1 }, (_, i) => D(i)),
    B = EH + 12
  steps(
    k,
    L,
    M,
    ds,
    [
      [EH, H - 2],
      [EH - 1.5, H - 0.4],
      [EH - 1.6, H + 1.4],
      [EH - 0.9, H + 1.4],
    ],
    0xa7aeb2,
    { lo: 0.62, hi: 1.34 }
  )
  steps(
    k,
    L,
    M,
    ds,
    [
      [EH - 0.9, H + 1.4],
      [EH - 0.9, H - 0.2],
      [B, H - 0.2],
    ],
    0x848a8d
  )
  for (let i = 0; i < n; i++)
    k.strip(M(D(i) + 3.4, EH - 1.5, H - 0.5), M(D(i + 1) - 3.4, EH - 1.5, H - 0.5), 0.34, COLD)
  const far = ds.map((d) => facing(M, d))
  strip(
    k,
    L,
    ds.map((d) => M(d, B + 5, -14)),
    ds.map((d) => M(d, B, H - 0.2)),
    far,
    col,
    STONE,
    () => 0.6,
    () => 1.05
  )
  for (const s of [-1, 1]) {
    const d = s * (D(n) + 2.8),
      q = [M(d, 30, 18), M(d, B + 1, 18), M(d, B, H - 0.2), M(d, 30, H - 0.2)]
    k.sheet(...q, col, STONE)
  } // both ends closed
  // Workshops at the foot: square portals with a roller shutter, half open where somebody works
  for (let i = 0; i < n; i++) {
    const d = D(i + 0.5),
      g = max(-9, min(G(d - 5), G(d + 5)))
    if (falls.includes(d)) continue
    const p = M(d, 22.8, 0),
      lit = i % 3 !== 1,
      w = 9.6,
      h = 7.4,
      sh = lit ? 3.4 : 0
    k.at([p[0], 0, p[2]], [0, yaw(d), 0], () => {
      for (const s of [-1, 1]) {
        k.stack(
          [s * (w / 2 + 1.3), 0, -2],
          [
            [g - 6, 2.8, 4.6, col, STONE],
            [g + h + 3, 2.6, 4, 0xa1a7aa, STONE],
          ]
        )
        k.box([s * (w / 2 + 0.02), g + h * 0.4, 0.12], [0.5, h * 0.8, 0.3], 0xffffff, HAZARD)
      }
      k.box([0, g + h + 1.5, -1.9], [w + 0.2, 3, 4], 0xa1a7aa, STONE)
      k.box([0, g + h + 3.4, -1.5], [w + 5.8, 0.9, 5.4], P.copper, PLATE)
      k.box([0, g + (h + sh) / 2, -1.8], [w, h - sh, 0.3], 0x5c6a70, RIB)
      if (lit) {
        k.box([0, g + sh / 2 - 0.4, -2.9], [w, sh + 1, 0.3], 0xffc98a, GLOW)
        k.box([0, g + sh + 0.1, -1.7], [w, 0.4, 0.5], 0xffffff, HAZARD)
        for (const x of [-2.6, 1.1]) k.box([x, g + 0.7, -2.4], [1.9, 2, 0.7], DARK, MACHINE)
      }
      k.strip([-w / 2 + 0.6, g + h - 0.1, 0.2], [w / 2 - 0.6, g + h - 0.1, 0.2], 0.24, COLD)
      k.lamp([-w / 2 - 1.3, g + h + 1.2, 0.5], P.lamp, 1.8)
    })
    k.light(M(d, 17.6, g + 5), P.lamp, 20, 0.9, 0, 12)
    streak(
      k,
      M(d + 3.4, E(20) + 2.4, 19),
      facing(M, d).map((v) => -v),
      1.6,
      9
    )
    streak(
      k,
      M(d - 4.2, E(30) + 3, 31),
      facing(M, d).map((v) => -v),
      2,
      12
    )
  }
  // Three spillways, frozen as they ran, each under a steel gate between two piers with the rams that lift it
  for (const d of falls) {
    const g = G(d),
      q = [
        [22.4, g - 2],
        [23.2, g + 2.6],
        [24.8, g + 8],
        [26, 16],
        [27.4, 24],
        [28.6, 31],
        [EH - 2.4, H - 1.4],
        [EH - 1.2, H + 0.9],
      ]
    fall(
      k,
      L,
      M,
      d - 5.6,
      d + 5.6,
      q.map(([e, y]) => [e - 0.4, y])
    )
    k.at(M(d, EH + 1.6, 0), [0, yaw(d), 0], () => {
      for (const x of [-6.6, 6.6]) {
        k.stack(
          [x, 0, 0],
          [
            [H - 2, 2.6, 5],
            [H + 7, 2.4, 4.6, PALE, STONE],
          ]
        )
        k.beam([x * 0.78, H + 3, 1.6], [x * 0.78, H + 8.6, 1.6], 0.9, HULLS)
        k.beam([x * 0.78, H + 7, 1.6], [x * 0.78, H + 10, 1.6], 0.5, DARK)
      }
      k.box([0, H + 4.2, 0.8], [11, 4.6, 0.6], STEELY, RIB)
      k.box([0, H + 2.2, 1.2], [11.4, 0.8, 0.6], 0xffffff, HAZARD)
    })
    k.light(M(d, 19, g + 7), 0xbfe4ff, 22, 1, 0, 10)
    swell(k, L, M, d - 7.4, d + 7.4, (x, e) => o.lift(...o.along(x, e)))
  }
  // Control room over the first two of them
  {
    const p = M(D(1.5), EH + 1.6, 0),
      q = M(D(2.5), EH + 1.6, 0),
      c = mix(p, q, 0.5)
    k.at([c[0], H + 4.6, c[2]], [0, yaw(D(2)), 0], () => {
      const y = cabin(k, L, P, 27, 6.4, { m: 12, h: 2.8 })
      for (const x of [-9, 0, 9]) k.box([x, y + 0.8, -0.4], [4.6, 1.6, 3], x ? FRAME : HULLS, MACHINE)
      for (const x of [-12.6, 12.6]) k.lamp([x, 1.2, 4.4], P.lamp, 2)
    })
  }
  // Two penstocks down one bay
  {
    const d = D(4.5)
    for (const s of [-1, 1]) {
      const pts = [
        [EH - 1, H - 6],
        [27.6, H - 8.6],
        [24.6, 18],
        [23.4, 11.4],
      ].map(([e, y]) => M(d + s * 3.1, e, y))
      k.pipe(pts, 2.3, P.copper, { k: 10, flange: 4.6, bend: 5 })
    }
  }
  k.at(M(D(6.5), 24.2, 21.4), [0, yaw(D(6.5)), 0], () => {
    k.sign([0, 0, 0], 12, 4)
    for (const x of [-4, 4]) k.box([x, 0, -2.4], [0.6, 0.8, 4.6], DARK, STEEL)
  })
  for (let i = 0; i < n; i += 2) lampPost(k, P, M(D(i) + W * 0.5, EH - 1, H + 1.4))
  // Water gauge: pale marks up two buttresses, on the side where the karts come from
  {
    const front = (y) => {
      let i = 1
      while (bp[i][1] < y || bp[i][1] === bp[i - 1][1]) i++
      const [e, a] = bp[i - 1],
        [f, b] = bp[i]
      return lerp(e, f, (y - a) / (b - a))
    }
    for (const i of [2, 6])
      for (let y = 1.2, j = 0; y < 28; y += 1.6, j++)
        k.at(M(D(i), front(y + 0.8) + 0.08, y + 0.8), [0, yaw(D(i)), 0], () =>
          k.quad(
            [-0.75, -0.8, 0.2],
            [0.75, -0.8, 0.2],
            [0.75, 0.8, 0.2],
            [-0.75, 0.8, 0.2],
            j % 4 === 3 ? 0x8e3b26 : j & 1 ? 0x3b4346 : 0xc9d2d2,
            PLATE
          )
        )
  }
  // Catwalks from buttress to buttress, a lamp on each
  for (let i = 0; i < n; i++)
    if (!falls.includes(D(i + 0.5)) && i !== 4) {
      const a = M(D(i) + 2, 24.9, 17.6),
        b = M(D(i + 1) - 2, 24.9, 17.6)
      k.walk(a, b, 1.5, STEELY, 2)
      k.lamp(add(mix(a, b, 0.5), [0, 2.2, 0]), P.lamp, 1.6)
    }
  // Gantry on the crown: it lifts the gates out for repair. Its arm hangs over the road side
  k.at(M(D(6.5), EH + 4.4, H + 0.6), [0, yaw(D(6.5)), 0], () => {
    for (const x of [-6, 6]) {
      for (const z of [-3.4, 3.4]) k.beam([x, 0, z], [x * 0.86, 13, z * 0.5], 1.5, FRAME, { w2: 1.1 })
      k.box([x, 0.5, 0], [2.2, 1.4, 9], DARK, MACHINE)
    }
    k.box([0, 13.8, 2.4], [14, 2, 2.6], RUST, PLATE)
    k.box([0, 13.4, 3.75], [14, 0.9, 0.3], 0xffffff, HAZARD)
    k.box([0, 14.8, 5.4], [3, 1.8, 15], FRAME, RIB)
    k.box([0, 16.6, -2.6], [6, 3, 5], HULLS, PLATE)
    k.box([0, 17, 0.05], [5, 1.4, 0.4], ROOM, GLOW)
    k.beam([0, 14, 11.6], [0, 7, 11.6], 0.22, 0x23282d, { k: 3 })
    k.box([0, 6.4, 11.6], [1.6, 1.6, 1.2], 0xffffff, HAZARD)
    k.lamp([0, 16.6, 12.8], P.beacon, 2.8, [0.55, 0.6])
  })
  // Ends step down into the ice
  for (const s of [-1, 1])
    for (const [j, h] of [
      [0, 27],
      [1, 15],
      [2, 5],
    ]) {
      const d = s * (D(n) + 6.4 + j * 8.6),
        p = M(d, 31 + j, 0)
      k.at([p[0], 0, p[2]], [0, yaw(d), 0], () => {
        k.stack(
          [0, 0, 0],
          [
            [-14, 9.6, 17],
            [h, 8.6, 14, j & 1 ? 0x949b9f : col, STONE],
            [h, 9.6, 15],
            [h + 1.2, 9.2, 14.6, PALE, PLATE],
          ]
        )
      })
      k.stub(p[0], p[2], 4.4)
    }
}

// Where the station hands its lines over: two pipes out of its back wall, a valve block, and down into the line along the road
export function tie(k, o, P, L) {
  const M = (d, y, e = o.tie) => {
      const [x, z] = o.along(d, e)
      return [x, y, z]
    },
    g = o.lift(...o.along(17, o.tie))
  k.pipe([M(12.4, g + 9.4), M(17, g + 9.4), M(17, g - 1)], 0.9, HULLS, { k: 10, flange: 4, bend: 2 })
  k.pipe([M(12.4, g + 6.8, o.tie - 3), M(20, g + 6.8, o.tie - 3), M(20, g - 1, o.tie - 1.4)], 0.6, P.alt, {
    flange: 4,
    bend: 1.6,
  })
  const p = M(18.4, 0, o.tie - 1)
  k.at([p[0], 0, p[2]], [0, 0, 0], () =>
    k.stack(
      [0, 0, 0],
      [
        [g - 3, 5.4, 7, P.main, L.STONE],
        [g + 1.6, 5, 6.6, P.main, L.STONE],
        [g + 1.6, 3.6, 4.6],
        [g + 3.2, 3.4, 4.4, P.alt, L.MACHINE],
      ]
    )
  )
  k.lamp(M(18.4, g + 4.2), P.lamp, 1.8)
}

// Pressure pipe across the road: a hull-white tube on four concrete trestles, with a steel truss under the long span
export function main(k, o, P, L) {
  const { STONE, PLATE, RIB, HULL, GLOW, STEEL, MACHINE, HAZARD } = L,
    R = 3.1,
    Y = 19.4,
    X = 20.6
  k.at([0, Y, 0], [0, 0, -PI / 2], () => {
    k.lathe(
      [0, 0, 0],
      [
        [-47, R * 0.94, DARK, PLATE],
        [-47, R],
        [47, R, HULLS, HULL],
        [47, R * 0.94],
      ],
      14
    )
    for (const [y, c] of [
      [-41, RUST],
      [-X, DARK],
      [-10, DARK],
      [0, RUST],
      [10, DARK],
      [X, DARK],
      [41, RUST],
    ])
      k.lathe(
        [0, y, 0],
        [
          [-0.9, R, DARK, PLATE],
          [-0.9, R + 0.7, c],
          [0.9, R + 0.7, c],
          [0.9, R, DARK],
        ],
        14
      )
  })
  k.truss([-X, Y - R - 1.7, 0], [X, Y - R - 1.7, 0], 5, 2.4, 11, FRAME, 0.42)
  k.walk([-X - 1, Y - R - 0.6, 4.4], [X + 1, Y - R - 0.6, 4.4], 1.4, STEELY, 2)
  for (const z of [-1, 1]) k.strip([-X + 1, Y - R - 3, z * 2.5], [X - 1, Y - R - 3, z * 2.5], 0.26, COLD)
  for (const s of [-1, 1]) {
    // Trestles: two raked legs each, a sill at the foot, a saddle on top
    for (const [x, w] of [
      [X, 2.6],
      [34, 2.2],
    ]) {
      const g = min(k.low(s * x, -6, 2), k.low(s * x, 6, 2))
      k.box([s * x, g - 2, 0], [4.4, 6, 17], 0x8f979b, STONE)
      for (const z of [-1, 1]) {
        k.beam([s * x, g, z * 6.4], [s * x, Y - R - 0.6, z * 2.7], w, CONCRETE, {
          layer: STONE,
          h: w * 1.15,
          w2: w * 0.74,
        })
        k.stub(s * x, z * 6.4, 2.4)
      }
      k.box([s * x, lerp(g, Y, 0.45), 0], [w * 0.7, 1.5, 8.4], CONCRETE, STONE)
      k.stack(
        [s * x, 0, 0],
        [
          [Y - R - 1.6, 3, 8.6],
          [Y - R - 0.2, 3.4, 9.2, DARK, PLATE],
          [Y - R + 1.6, 2.2, 7.4, FRAME, PLATE],
        ]
      )
      k.box([s * x - s * 1.6, g + 3.4, -6.2], [0.4, 3.4, 2.4], 0xffffff, HAZARD)
    }
    k.lamp([s * (X - 1.6), Y - R - 1.2, 4.6], P.lamp, 2)
    k.light([s * (X - 4), Y - 5, 4], P.lamp, 22, 0.9, 0, 13)
    // Valve house at each end: the tube goes in at the top and stays under the ground from there
    const x = s * 49
    k.stack(
      [x, 0, 0],
      [
        [-DEEP, 14, 15, CONCRETE, STONE],
        [Y - 6, 12.6, 13.4, CONCRETE, STONE],
        [Y - 6, 11, 11.6],
        [Y + 4.6, 10.4, 11, 0xa2a8ab],
        [Y + 4.6, 11.6, 12.2],
        [Y + 5.6, 11.4, 12, PALE, PLATE],
      ]
    )
    for (const z of [-4, 4]) k.stub(x, z, 6)
    k.at([x, Y + 5.6, 0], [0, s > 0 ? PI / 2 : -PI / 2, 0], () => {
      if (s > 0) {
        const y = cabin(k, L, P, 8, 6.4)
        k.lamp([-2.4, y + 6, -1.3], P.beacon, 3, [0.5, 0.3])
      } else {
        k.box([0, 2, 0], [6, 4, 5], P.alt, MACHINE)
        k.beam([0, 4, 0], [0, 9, 0], 1.4, RUST)
        k.lamp([0, 10, 0], P.beacon, 3, [0.5, 0.8])
      }
    })
    for (const z of [-1, 1]) {
      k.box([x - s * 2, 6, z * 7.3], [6, 5, 0.6], 0x5c6a70, RIB)
      k.strip([x - s * 5, 9.2, z * 7.4], [x + s * 1, 9.2, z * 7.4], 0.26, COLD)
      streak(k, [x + s * 3, Y - 7, z * 6.8], [0, 0, z], 1.5, 9)
    }
  }
  k.box([0, Y - R - 1.2, 2.7], [30, 0.9, 0.2], 0xffffff, HAZARD)
  for (const z of [-1, 1]) k.sign([0, Y - R - 1.8, z * (z > 0 ? 5.3 : 2.9)], 13, 1, z > 0 ? 0 : PI)
  for (const x of [-9, 0, 9]) k.lamp([x, Y - R - 3.2, 0], P.lamp, 1.5)
  // One joint has leaked for years: it froze on its way down the trestle beside the road
  {
    const M = (d, e, y) => [-27.4 + d, y, 7.6 - e],
      g = o.lift(-27.4, 5)
    fall(
      k,
      L,
      M,
      -2.7,
      2.7,
      [
        [0, g - 2],
        [1, g + 4],
        [2.6, 11],
        [3.4, Y - R + 0.4],
        [4.6, Y + 1.6],
        [6.6, Y + R + 0.2],
      ],
      { n: 8, J: 7, wide: 1.7, deep: 1.2, hang: 4 }
    )
  }
  for (let i = 0; i < 6; i++) {
    const x = -15 + i * 1.9
    k.beam([x, Y - R - 2.9, 2.2], [x, Y - R - 4.2 - k.rand() * 1.1, 2.2], 0.42, ICE_, {
      k: 3,
      w2: 0.06,
      layer: L.ICE,
    })
  }
}

// Today's pipe rack, gantry, mast and tanks, in the thicker way of building
export function rack(k, o, P, L) {
  const { PLATE, STEEL, MACHINE, HAZARD } = L,
    y = 12.2,
    X = 21.3
  for (const s of [-1, 1]) {
    for (const z of [-3, 3]) {
      const a = k.foot(s * (X + 2.4), z, 2.6),
        b = k.foot(s * (X - 3), z, 2.3)
      k.beam([s * (X + 2.4), a - 0.2, z], [s * (X - 0.4), y + 4.2, z], 0.95, P.alt)
      k.beam([s * (X - 3), b - 0.2, z], [s * (X - 3), y + 4.2, z], 0.95, P.alt)
      k.beam([s * (X - 3), 5, z], [s * (X + 1.4), 8.6, z], 0.44, P.steel)
      k.beam([s * (X - 3), 8.6, z], [s * (X + 1.4), 5, z], 0.44, P.steel)
    }
    for (const h of [5, y]) k.beam([s * (X - 3), h, -3], [s * (X - 3), h, 3], 0.5, P.steel)
    k.box([s * (X - 3), 1.9, 0], [0.5, 2.2, 7.2], 0xffffff, HAZARD)
    k.lamp([s * (X - 3), y - 0.5, 3.5], P.lamp, 1.7)
    k.light([s * (X - 7), y - 1, 4], P.lamp, 17, 0.8, 0, 11)
    const g = k.foot(s * (X - 0.4), -5.6, 3.6, 0.5)
    k.box([s * (X - 0.4), g + 2.1, -5.6], [3.2, 4.2, 3.4], P.main, MACHINE)
    k.box([s * (X - 0.4), g + 4.4, -5.6], [3.6, 0.4, 3.8], P.alt)
    k.lamp([s * (X - 0.4), y + 6.4, 0], P.beacon, 2.6, [0.7, s * 0.25])
  }
  k.truss([-X - 3, y + 2.1, 0], [X + 3, y + 2.1, 0], 6, 3.7, 11, P.alt, 0.5)
  for (const [i, [z, r, c]] of [
    [-1.9, 0.72, HULLS],
    [-0.4, 0.5, P.alt],
    [1.4, 0.86, P.main],
  ].entries()) {
    const h = y + 4 + r,
      e = X + 5 + i * 1.3
    k.pipe(
      [
        [-e, -DEEP, z],
        [-e, h, z],
        [-5 - i, h, z],
        [-5 - i, h + 1.9, z],
        [2 + i, h + 1.9, z],
        [2 + i, h, z],
        [e, h, z],
        [e, -DEEP, z],
      ],
      r,
      c,
      { flange: 7 }
    )
  }
  k.walk([-X - 2, y + 0.35, 3.9], [X + 2, y + 0.35, 3.9], 1.4, P.steel, 2)
  k.box([0, y + 0.3, 4.75], [31, 0.9, 0.16], 0xffffff, HAZARD)
  k.sign([0, y + 2.4, 4.8], 11, o.sign ?? 1)
  for (const x of [-9, 0, 9]) k.lamp([x, y - 0.1, 4.9], P.lamp, 1.5)
  k.strip([-15, y - 0.1, -3], [15, y - 0.1, -3], 0.2, COLD)
  k.light([0, y - 0.6, 2], P.lamp, 18, 0.7, 0, 13)
}
// Its left end lies on a bracket of the dam
export function crane(k, o, P, L) {
  const { STONE, PLATE, RIB, WINDOW, STEEL, MACHINE, HAZARD } = L,
    H = 21,
    X = 19,
    l = -25.4,
    r = X + 7
  for (const z of [-6, 6]) {
    k.plinth(X, 0.7, z, 2.6, 4.6)
    k.stub(X, z, 2.4)
    k.box([X, 1.5, z], [1.9, 1.7, 3.8], P.dark, MACHINE)
    k.beam([X, 2, z], [X, H, z * 0.42], 1.25, HULLS, { layer: PLATE, h: 1.5 })
    k.beam([X, 2.6, z], [X, H * 0.62, -z * 0.62], 0.4, FRAME)
  }
  k.box([X, 2.9, 0], [1.3, 1.4, 13.4], P.alt)
  k.box([X, H * 0.62, 0], [1, 1.1, 7], P.alt)
  k.box([X, 2.9, 6.8], [2, 1.6, 0.3], 0xffffff, HAZARD)
  k.lamp([X, H + 4.4, 0], P.beacon, 2.4, [0.55, 0.5])
  k.ladder([X + 0.9, 2.4, 0], H - 3, PI / 2)
  k.stack(
    [l, 0, 0],
    [
      [H - 6.4, 2, 5.4],
      [H - 1.4, 6.4, 8.6, CONCRETE, STONE],
      [H - 0.2, 6.4, 8.6, PALE, STONE],
    ],
    { c: 0.2 }
  )
  k.box([l + 1.6, H + 0.2, 0], [2, 0.8, 8], DARK, MACHINE)
  k.lamp([l + 2.4, H - 1.4, 4.8], P.lamp, 1.8)
  for (const z of [-2.4, 2.4]) {
    k.box([(l + r) / 2, H + 1.1, z], [r - l, 2.7, 1.3], HULLS, PLATE)
    k.box([(l + r) / 2, H + 1.1, z * 1.3], [r - l - 0.4, 0.5, 0.12], 0xffffff, HAZARD)
    k.beam([l, H + 2.6, z], [r, H + 2.6, z], 0.28, FRAME)
  }
  for (const x of [l + 0.3, r - 0.3]) k.box([x, H + 1.1, 0], [0.9, 1.8, 6], P.alt)
  k.sign([0, H + 1.1, 3.3], 10, 6)
  k.strip([-15, H - 0.4, 0], [15, H - 0.4, 0], 0.24, COLD)
  k.move(
    [0, H + 2.6, 0],
    (t, m) => m.makeTranslation(lerp(-13, 13, shuttle(t, 34)), 0, 0),
    () => {
      k.box([0, 0.7, 0], [4.4, 1.1, 6.4], P.dark, MACHINE)
      k.box([-0.9, 1.9, 0.4], [2.2, 1.6, 3.2], RUST)
      k.box([2.6, -2.1, 2.6], [1.9, 2, 1.7], HULLS, WINDOW)
      k.move(
        [0, -1, 0],
        (t, m) => m.makeRotationZ(0.045 * sin(t * 0.62)),
        () => {
          for (const x of [-1.5, 1.5])
            for (const z of [-1, 1]) k.beam([x * 0.5, 1, z * 0.5], [x, -4.4, z], 0.1, 0x1b1b1d, { k: 3 })
          k.box([0, -4.7, 0], [4, 0.7, 2.6], 0xffffff, HAZARD)
          k.box([0, -6.1, 0], [6, 2.3, 2.6], P.alt, RIB)
        }
      )
    }
  )
  k.light([0, H - 1, 0], P.lamp, 24, 0.8, 0, 15)
  for (const x of [-8, 8]) k.lamp([x, H - 0.4, 3], P.lamp, 1.9)
}
export function antenna(k, o, P, L) {
  const { PLATE } = L,
    H = o.h ?? 46
  k.plinth(0, 0.9, 0, 4.4)
  k.stub(0, 0, 3)
  k.mast([0, 0.4, 0], 3, 1.3, H, 9, P.alt, 0.34)
  for (let i = 0; i < 3; i++) {
    const a = (i * TAU) / 3 + PI / 2,
      x = max(-2, sin(a) * 13),
      z = cos(a) * 13,
      g = k.foot(x, z, 1.8, 0.5)
    for (const f of [0.55, 0.92]) k.beam([x, g, z], [0, H * f, 0], 0.11, 0x4a4a4c, { k: 3 })
  }
  for (const [y, a, R] of [
    [0.58, 0, 1.9],
    [0.7, 2, 1.6],
    [0.82, 4, 1.5],
  ])
    k.at([0, H * y, 0], [0, a, 0], () =>
      k.at([0, 0, 1.4], [PI / 2, 0, 0], () =>
        k.lathe(
          [0, 0, 0],
          [
            [-0.3, 0.5, DARK, PLATE],
            [0.7, R, FRAME],
            [0.5, R * 0.9, DARK],
            [0.1, 0.3, HULLS],
            [1.2, 0.1, RUST],
          ],
          10
        )
      )
    )
  k.beam([0, H, 0], [0, H + 6, 0], 0.22, P.steel)
  k.lamp([0, H + 6.2, 0], P.beacon, 3.4, [0.5, 0.1])
  k.lamp([0, H * 0.55, 0.8], P.beacon, 1.8, [0.5, 0.6])
}
export function spheres(k, o, P, L) {
  const { PLATE, STONE } = L,
    R = 6.4,
    n = o.n ?? 3,
    Z = (i) => (i - (n - 1) / 2) * 16.5,
    X = (i) => 7 + (i % 2) * 3,
    y = R + 2.6
  for (let i = 0; i < n; i++) {
    k.at([X(i), 0, Z(i)], [0, 0.2 * i, 0], () => {
      const rows = []
      for (let j = 0; j <= 8; j++) {
        const a = -PI / 2 + (j / 8) * PI
        rows.push([y + sin(a) * R, max(0.01, cos(a) * R), j === 4 || j === 5 ? P.alt : HULLS])
      }
      k.lathe([0, 0, 0], rows, 18)
      k.lathe(
        [0, 0, 0],
        [
          [y - 0.35, R * 0.99, DARK, PLATE],
          [y - 0.3, R + 0.45],
          [y + 0.3, R + 0.45, RUST],
          [y + 0.35, R * 0.99],
        ],
        18
      )
      for (let j = 0; j < 8; j++) {
        const a = (j * TAU) / 8
        k.beam([sin(a) * R, -DEEP, cos(a) * R], [sin(a) * R * 0.99, y + 0.4, cos(a) * R * 0.99], 0.7, FRAME)
        if (j & 1)
          k.beam(
            [sin(a) * R, 0.6, cos(a) * R],
            [sin(a + TAU / 8) * R, y - 1.5, cos(a + TAU / 8) * R],
            0.24,
            P.steel,
            { k: 3 }
          )
      }
      k.ringwalk([0, y + R * 0.8, 0], R * 0.62, 1.3, 12, P.steel)
      k.lathe(
        [0, 0, 0],
        [
          [-DEEP, R * 0.75, 0x857c72, STONE],
          [0.5, R * 0.75],
          [0.5, 0],
        ],
        14
      )
      k.pipe(
        [
          [0, y + R - 0.2, 0],
          [0, y + R + 1.6, 0],
          [R + 1.4, y + R + 1.6, 0],
          [R + 1.4, -DEEP, 0],
        ],
        0.4,
        P.alt
      )
      k.lamp([0, y + R + 2, 0], P.lamp, 1.5)
    })
    k.stub(X(i), Z(i), R + 0.6)
    if (i < n - 1)
      k.walk([X(i), R * 2 + 1.3, Z(i) + 4.6], [X(i + 1), R * 2 + 1.3, Z(i) + 11.9], 1.2, P.steel, 2)
  }
}
