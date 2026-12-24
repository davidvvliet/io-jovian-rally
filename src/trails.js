// What lies under the flight of the catapult, for whoever looks down on it for six seconds: the old sledge ways that lead up to it, two wheel ruts each, and boulders that rolled down into
// the dust, each with its long shadow. All of it in the land's own triangles, laid out finer and lit by the same sun, so no edge shows. Nobody can reach the boulders.
//   trails(scene,c,sites)   one mesh, one draw call, with the paint of the ways round. After the land is built (callisto.js, scene.userData.land and .shade)
import * as T from 'three'
import { clamp, random, TAU } from './mesh.js'
import { surfaceMaterial } from './surface.js'
import { SUN, rough } from './callisto.js'
const { sin, cos, hypot, abs, max, min, sqrt, floor, round } = Math,
  HALF = 2.6
const PATHS = [
  [
    [221, -203],
    [223, -186],
    [222, -168],
    [218.5, -146],
    [216, -120],
    [216, -94],
    [213, -70],
    [209, -49],
    [206, -34],
  ], // from below its end through the valley
  [
    [199, -158],
    [205, -142],
    [212, -128],
    [215, -108],
  ],
  [
    [209, -4],
    [213, 9],
    [219, 22],
    [223, 38],
    [224, 54],
    [219, 70],
  ], // the fields where people come down
  [
    [262, 26],
    [247, 17],
    [233, 17],
    [222, 27],
  ],
  [
    [256, 84],
    [246, 70],
    [234, 58],
    [224, 48],
  ],
]
export function trails(scene, c, sites = []) {
  const land = scene.userData.land,
    shade = scene.userData.shade,
    g = land.geometry,
    A = g.attributes,
    P = A.position.array,
    I = g.index.array,
    flat = hypot(SUN[0], SUN[2]),
    ux = SUN[0] / flat,
    uz = SUN[2] / flat,
    up = SUN[1] / flat,
    rnd = random(6151)
  // A point every metre: x, z, metres along, heading
  const lines = PATHS.map((K, k) => {
    const L = []
    let u = 0
    for (let i = 0; i < K.length - 1; i++) {
      const p = K[max(0, i - 1)],
        a = K[i],
        b = K[i + 1],
        d = K[min(K.length - 1, i + 2)],
        n = Math.ceil(hypot(b[0] - a[0], b[1] - a[1]))
      for (let j = 0; j < n; j++) {
        const f = j / n,
          q = (m) =>
            a[m] +
            0.5 *
              f *
              (b[m] -
                p[m] +
                f * (2 * p[m] - 5 * a[m] + 4 * b[m] - d[m] + f * (3 * a[m] - 3 * b[m] + d[m] - p[m])))
        const x = q(0) + 0.5 * sin(u * 0.09 + k * 2),
          z = q(1)
        if (L.length) {
          const o = L.at(-1)
          u += hypot(x - o[0], z - o[1])
        }
        L.push([x, z, u + k * 137, 0])
      }
    }
    for (let i = 0; i < L.length; i++) {
      const a = L[max(0, i - 1)],
        b = L[min(L.length - 1, i + 1)]
      L[i][3] = Math.atan2(b[0] - a[0], -(b[1] - a[1]))
    }
    return L
  })
  // The way next to a place, or how a place lies to the way `only`: all corners of a triangle have to speak of the same one. Where another is as near, the ruts run out into it
  const near = (x, z, only) => {
    let best = 1e9,
      o = null,
      at = 0,
      l = null,
      k = 0,
      other = 1e9
    lines.forEach((L, n) => {
      let b = 1e9,
        j = 0
      for (let i = 0; i < L.length; i++) {
        const d = (L[i][0] - x) ** 2 + (L[i][1] - z) ** 2
        if (d < b) {
          b = d
          j = i
        }
      }
      if (only === undefined ? b < best : n === only) {
        other = min(other, best)
        best = b
        o = L[j]
        l = L
        at = j
        k = n
      } else other = min(other, b)
    })
    if (best > 90) return null
    const s = sin(o[3]),
      q = cos(o[3]),
      e =
        min(at, l.length - 1 - at) -
        abs((x - o[0]) * s - (z - o[1]) * q) * (at === 0 || at === l.length - 1 ? 1 : 0),
      side = (x - o[0]) * q + (z - o[1]) * s
    return {
      k,
      q: side,
      u: o[2] + (x - o[0]) * s - (z - o[1]) * q,
      half: min(HALF * clamp(e / 7 + 0.12), abs(side) + (sqrt(other) - sqrt(best)) * 0.6),
      turn: -(ux * q + uz * s),
    }
  }
  // Boulders where no way runs, no road and no building, near the line of the flight
  const R = c.road.routes.list,
    free = (x, z, r) => {
      const p = c.project(x, z)
      if (p.d < c.road.limit(p.s, p.side) + 4 + r) return false
      if (sites.some((q) => hypot(q.x - x, q.z - z) < q.r * 1.15 + r + 2)) return false
      for (const w of R) {
        if (x < w.box[0] - 30 || x > w.box[1] + 30 || z < w.box[2] - 30 || z > w.box[3] + 30) continue
        w.find(x, z)
        const u = w.u
        if (w.d.sky && w.hole(clamp(u, 0, w.long))) continue
        if (
          u > -3 - r &&
          u < w.long + 3 + r &&
          abs(w.q) < w.wide(clamp(u, 0, w.long), w.q || 1) + (w.d.lands ? 1 : 2.6) + r
        )
          return false
      }
      return true
    }
  const stones = []
  for (let t = 0; t < 9000 && stones.length < 46; t++) {
    const z = -205 + rnd() * 330,
      x = 218 + (rnd() - 0.5) * (z > -20 ? 150 : 120),
      r = 0.5 + 1.9 * rnd() ** 2.2
    if (
      stones.some((s) => hypot(s.x - x, s.z - z) < (s.r + r) * 2.2 + (rnd() < 0.5 ? 14 : 1)) ||
      !free(x, z, r)
    )
      continue
    const y = c.ground(x, z)
    if (shade(x, y + 0.3, z) < 0.4) continue
    stones.push({ x, z, r, high: r * (0.75 + 0.35 * rnd()), k: rnd() * 60, turn: rnd() * TAU, y: 0 })
  }
  scene.userData.stones = stones
  const reach = (s) => (s.high / up) * 1.15 + s.r + 1.5
  const shadow = (dark, x, z) => {
    let open = 1
    for (const s of dark) {
      const X = x - s.x,
        Z = z - s.z,
        l = -(X * ux + Z * uz),
        q = abs(X * uz - Z * ux) / s.r
      if (l < -s.r || q > 1.25) continue
      const over =
        s.high * sqrt(max(0, 1 - (q / 1.12) ** 2)) * (1 + 0.15 * rough(q * 3 + s.k, 1)) -
        up * max(0, l - 0.2 * s.r)
      open = min(open, clamp(1 - over / (0.06 + max(0, l) * 0.035)))
    }
    return open
  }
  // Which triangles of the land: along the ruts, and under each boulder and its shadow
  const mine = [],
    keep = [],
    N = new Float32Array(P.length),
    grown = []
  for (let i = 0; i < I.length; i += 3) {
    const a = I[i],
      b = I[i + 1],
      d = I[i + 2],
      x = (P[a * 3] + P[b * 3] + P[d * 3]) / 3,
      z = (P[a * 3 + 2] + P[b * 3 + 2] + P[d * 3 + 2]) / 3
    if (x < 110 || x > 330 || z < -240 || z > 160) {
      keep.push(a, b, d)
      continue
    }
    const e = [P[b * 3] - P[a * 3], P[b * 3 + 1] - P[a * 3 + 1], P[b * 3 + 2] - P[a * 3 + 2]],
      f = [P[d * 3] - P[a * 3], P[d * 3 + 1] - P[a * 3 + 1], P[d * 3 + 2] - P[a * 3 + 2]],
      n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]
    for (const v of [a, b, d]) for (let q = 0; q < 3; q++) N[v * 3 + q] += n[q]
    const w = near(x, z),
      track = w && w.half > 0 && abs(w.q) < w.half + 2.3
    let dark = stones.filter((s) => {
      const X = x - s.x,
        Z = z - s.z,
        l = -(X * ux + Z * uz),
        q = abs(X * uz - Z * ux)
      return l > -s.r - 2.4 && l < reach(s) + 2.4 && q < s.r * 1.25 + 2.4
    })
    if (dark.length) {
      let some = false
      for (let i = 0; i <= 6 && !some; i++)
        for (let j = 0; j <= 6 - i; j++)
          if (
            shadow(dark, P[a * 3] + (e[0] * i + f[0] * j) / 6, P[a * 3 + 2] + (e[2] * i + f[2] * j) / 6) < 1
          ) {
            some = true
            break
          }
      if (!some) dark = []
    }
    if (track || dark.length) mine.push([a, b, d, dark, track ? w.k : -1])
    else keep.push(a, b, d)
  }
  g.setIndex(keep)
  const pos = [],
    uv = [],
    frost = [],
    col = [],
    track = [],
    ix = [],
    at = new Map(),
    lit = new Map(),
    unit = (n) => {
      const l = 1 / (hypot(...n) || 1)
      return n.map((v) => v * l)
    },
    light = (n, s) => {
      const e = 0.035 + 0.075 * abs(n[1]),
        k = max(0, n[0] * SUN[0] + n[1] * SUN[1] + n[2] * SUN[2]) * s
      return [e * 0.74 + 3.85 * k, e * 0.98 + 3.3 * k, e * 1.52 + 2.6 * k]
    }
  const sun = (v) => {
    if (!lit.has(v)) lit.set(v, shade(P[v * 3], P[v * 3 + 1] + 0.21, P[v * 3 + 2]))
    return lit.get(v)
  }
  for (const [a, e, d, dark, k] of mine) {
    const FINE = dark.length ? 5 : 2
    const point = (i, j) => {
      const m = j / FINE,
        l = i / FINE,
        h = 1 - l - m,
        mix = (o, n, q) => o[a * n + q] * h + o[e * n + q] * l + o[d * n + q] * m,
        x = mix(P, 3, 0),
        z = mix(P, 3, 2),
        key = (round((x + 500) * 40) * 1e5 + round((z + 900) * 40)) * 8 + k + 1
      if (at.has(key)) return at.get(key)
      const y = mix(P, 3, 1)
      const open = dark.length ? shadow(dark, x, z) : 1
      const n0 = unit([mix(N, 3, 0), mix(N, 3, 1), mix(N, 3, 2)]),
        s0 = sun(a) * h + sun(e) * l + sun(d) * m,
        was = light(n0, s0),
        is = light(n0, s0 * open),
        r = pos.length / 3,
        w = k < 0 ? null : near(x, z, k)
      pos.push(x, y, z)
      for (let q = 0; q < 2; q++) {
        uv.push(mix(A.uv.array, 2, q))
        frost.push(mix(A.frost.array, 2, q))
      }
      for (let q = 0; q < 3; q++) col.push(max(0.01, mix(A.color.array, 3, q) + is[q] - was[q]))
      if (w) track.push(w.q, w.u, max(0.001, w.half), w.turn)
      else track.push(9, 0, 0, 0)
      at.set(key, r)
      return r
    }
    for (let i = 0; i < FINE; i++)
      for (let j = 0; j < FINE - i; j++) {
        ix.push(point(i, j), point(i + 1, j), point(i, j + 1))
        if (i + j < FINE - 1) ix.push(point(i + 1, j), point(i + 1, j + 1), point(i, j + 1))
      }
  }
  // The boulders themselves: broken lumps, a third of each in the dust
  const ball = new T.IcosahedronGeometry(1, 2).attributes.position.array
  for (const s of stones) {
    const y = scene.userData.high(s.x, s.z),
      seen = new Map(),
      flats = Array.from({ length: 7 }, () => {
        const n = unit([rnd() - 0.5, rnd() * 0.9 - 0.2, rnd() - 0.5])
        return [...n, 0.62 + 0.26 * rnd()]
      }),
      tone = 0.62 + 0.34 * rnd()
    for (let i = 0; i < ball.length; i += 9) {
      const tri = [0, 3, 6].map((k) => {
        const X = ball[i + k],
          Y = ball[i + k + 1],
          Z = ball[i + k + 2]
        let w = 1 + 0.16 * rough(X * 1.4 + s.k, Z * 1.4 + Y * 2)
        for (const [a, b, d, h] of flats) {
          const o = X * a + Y * b + Z * d
          if (o * w > h) w = h / o
        }
        w += 0.03 * rough(X * 5 + s.k, Z * 5 + Y * 4)
        return [X * w * (1.05 + 0.2 * sin(s.k)), (Y * w * s.high) / s.r, Z * w]
      })
      const E = tri[1].map((v, q) => v - tri[0][q]),
        F = tri[2].map((v, q) => v - tri[0][q]),
        n = unit([E[1] * F[2] - E[2] * F[1], E[2] * F[0] - E[0] * F[2], E[0] * F[1] - E[1] * F[0]]),
        C = cos(s.turn),
        S = sin(s.turn),
        nx = n[0] * C - n[2] * S,
        nz = n[0] * S + n[2] * C,
        L = light([nx, n[1], nz], 1)
      for (const [X, Y, Z] of tri) {
        const vx = X * C - Z * S,
          vz = X * S + Z * C
        ix.push(pos.length / 3)
        pos.push(s.x + vx * s.r, y + Y * s.r + s.high * 0.42, s.z + vz * s.r)
        uv.push((s.x + (X + Y * 0.7) * s.r) / 4, (s.z + (Z + Y * 0.9) * s.r) / 4)
        col.push(L[0] * tone, L[1] * tone, L[2] * tone)
        frost.push(n[1] > 0.75 ? 0.16 : 0, 0)
        track.push(9, 0, 0, 0)
      }
    }
  }
  scene.userData.trails = [mine.length, mine.filter((m) => m[3].length).length, ix.length / 3]
  const o = new T.BufferGeometry()
  for (const [n, a, k] of [
    ['position', pos, 3],
    ['uv', uv, 2],
    ['frost', frost, 2],
    ['color', col, 3],
    ['track', track, 4],
  ])
    o.setAttribute(n, new T.Float32BufferAttribute(a, k))
  o.setIndex(ix)
  const m = new T.Mesh(o, surfaceMaterial(3, 'lane'))
  m.name = 'trails'
  m.renderOrder = 1
  scene.add(m)
  return m
}
