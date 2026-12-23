// THE WAYS ON EUROPA'S SURFACE, what one sees of them. Rules: europa-book.js. The engine's own picture of a lane (routes-look.js) is plain grey, this takes its place.
//   ridge    the groove between the two crests of an old ridge: packed snow with ruts, slopes of snow and rubble on both sides, rust red salt along their foot
//   trough   a half pipe of bare blue ice, polished where everybody runs, white with rime at its rims
//   ledge    a white shelf with a floor of clear ice, low banks of snow, broken off where the crack cuts it
//   snow     old snow in the crack under it
//   iceways(scene,c,list)     called by routes-look.js      crests(c,w,pile)  the broken blocks along way w, for icework.js      stripes(c,b)  launch strips and the lip of the gap
import * as T from 'three'
import { clamp, lerp, random, TAU } from './mesh.js'
import { groundSheet } from './road.js'
import { gapShape } from './clefts.js'
import { shard, ease } from './deep.js'
const TOP = 0.32,
  STEP = 2,
  OUT = 1.5 // OUT: m that the wheels of a kart stand outside of where its middle can go
const SUN = [-0.47, 0.77, 0.43],
  BARE = 20 // BARE: laps added to v, the shader of the road takes such ground for bare ice
const LOOK = {
  ridge: { ice: false, bank: 3.6, far: [2.6, 4.4], rows: 1 }, // bank: how high what lies beside it stands; far: how far out its crest is, and where it is over
  trough: { ice: true, bank: 2.1, far: [1.9, 3.6], pipe: true },
  ledge: { ice: true, bank: 0.75, far: [1.2, 2.6] },
  snow: { ice: false, bank: 0.6, far: [1.3, 3], pit: true },
} // pit: it lies in the crack. Walls of ice, blue shade at the bottom
// Where along the ridge its crests stand: [metre, share]
const CREST = [
  [30, 0],
  [62, 1],
  [112, 1],
  [140, 0],
]
const line = (P, x) => {
  let i = 1
  while (i < P.length - 1 && P[i][0] < x) i++
  const a = P[i - 1],
    b = P[i]
  return lerp(a[1], b[1], ease((x - a[0]) / (b[0] - a[0])))
}
const across = [0, 0.35, 0.7, 1, 1.35, 1.8, 2.4, 3.4, 5, 7.5, 11] // shares of far[0], then metres
class Sheet {
  constructor() {
    this.P = []
    this.C = []
    this.U = []
    this.X = []
  }
  // n by m points at(i,j) -> [x,y,z,u,v]. tint(i,j,light) -> [r,g,b]. hide(i,j): this patch is left out
  grid(n, m, at, tint, hide) {
    const base = this.P.length / 3,
      Q = []
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) Q.push(at(i, j))
    const q = (i, j) => Q[clamp(i, 0, n - 1) * m + clamp(j, 0, m - 1)]
    for (let i = 0; i < n; i++)
      for (let j = 0; j < m; j++) {
        const p = q(i, j),
          a = q(i + 1, j),
          b = q(i - 1, j),
          c = q(i, j + 1),
          d = q(i, j - 1),
          e = [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
          f = [c[0] - d[0], c[1] - d[1], c[2] - d[2]]
        let N = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]
        const l = Math.hypot(...N) || 1,
          g = N[1] < 0 ? -1 / l : 1 / l
        this.P.push(p[0], p[1], p[2])
        this.U.push(p[3], p[4])
        this.C.push(
          ...tint(i, j, 0.6 + 0.56 * Math.max(0, (N[0] * SUN[0] + N[1] * SUN[1] + N[2] * SUN[2]) * g))
        )
      }
    for (let i = 0; i < n - 1; i++)
      for (let j = 0; j < m - 1; j++) {
        if (hide?.(i, j)) continue
        const k = base + i * m + j
        this.X.push(k, k + m, k + 1, k + m, k + m + 1, k + 1)
      }
  }
  into(scene, type) {
    const m = groundSheet(scene, 1, 1, 1, 1, 1, () => [0, 0, 0, 0, 0, 1], type),
      G = new T.BufferGeometry()
    G.setAttribute('position', new T.Float32BufferAttribute(this.P, 3))
    G.setAttribute('color', new T.Float32BufferAttribute(this.C, 3))
    G.setAttribute('uv', new T.Float32BufferAttribute(this.U, 2))
    G.setIndex(this.X)
    m.geometry.dispose()
    m.geometry = G
    return m
  }
}
// Rime on a way of ice: flat patches along the way, thin at first, on most of the ice from r.d.rime[1] of the way on. There the ice takes speed
function rime(S, r, rows, h) {
  const rnd = random(77),
    [x0, x1] = r.d.rime,
    o = {},
    N = 7,
    end = r.long - 3
  for (let u = x0 * r.long; u < end; u += 0.62) {
    const full = ease((u / r.long - x0) / (x1 - x0))
    if (rnd() > 0.25 + 0.75 * full) continue
    const long = lerp(3, 6.5, rnd()) * lerp(0.7, 1.15, full),
      wide = lerp(0.35, 0.8, rnd()) * lerp(0.7, 1.25, full),
      R = rows[Math.min(rows.length - 1, Math.round((u + long / 2) / h))],
      lo = Math.max(R.a, -r.half(R.u) - 1.2) + wide + 0.2,
      hi = Math.min(R.b, r.half(R.u) + 1.2) - wide - 0.2
    if (hi < lo) continue
    const q0 = lerp(lo, hi, rnd()),
      slant = 0.09 * (rnd() - 0.5),
      lift = 0.016 + 0.02 * rnd(),
      k = S.P.length / 3,
      white = lerp(0.84, 0.99, rnd()),
      a = rnd() * 9
    for (let i = 0; i <= N; i++) {
      const v = i / N,
        w = wide * Math.sqrt(Math.max(0, 4 * v * (1 - v))) * (1 + 0.35 * Math.sin(a + i * 2.3)),
        m = Math.min(end + 2, u + v * long)
      for (const e of [-1, 1]) {
        const p = r.point(
            m,
            q0 + slant * (v - 0.5) * long + e * w * (1 + 0.25 * Math.sin(a * 3 + i * 1.7 + e)),
            o
          ),
          c = snow(1.03, white * (0.97 + 0.03 * Math.sin(i * 2 + a)))
        S.P.push(p.x, p.y + TOP + 0.05 + lift, p.z)
        S.U.push(p.x / 11, p.z / 11)
        S.C.push(...c)
      }
    }
    for (let i = 0; i < N; i++) {
      const j = k + 2 * i
      S.X.push(j, j + 2, j + 1, j + 1, j + 2, j + 3)
    }
  }
}
const snow = (l, k = 1) => {
  l = Math.min(l, 0.98) * k
  return [l * 0.86, l * 0.95, l * 1.08]
}
export function iceways(scene, c, list) {
  const road = c.road,
    gap = gapShape(c),
    o = {},
    ICE = new Sheet(),
    SNOW = new Sheet(),
    lap = BARE * Math.round(c.len / 8.7)
  // The main road or another way at (x,z), where what lies beside way r may not come up through it. 1e9 where there is none
  const floor = (x, z, r, s) => {
    let y = 1e9
    const p = c.project(x, z, s)
    if (Math.abs(p.side) < road.routes.rim(p.s, p.side) + 3.5) y = c.ground(x, z) - 0.25
    for (const t of list) {
      if (t === r || !t.inbox(x, z)) continue
      t.find(x, z)
      if (t.u >= 0 && t.u <= t.long && !t.hole(t.u) && Math.abs(t.q) < t.wide(t.u, t.q || 1) + OUT + 0.6)
        y = Math.min(y, t.top(t.u, t.q) - 0.3)
    }
    return y
  }
  // Where the snow has come up beside the ledge and both are one ground, only the ledge is drawn
  const beside = (r) => r.ends ?? (r.id === 'snow' ? list.find((t) => t.id === 'ledge') : null)
  const same = (r, x, z, y) => {
    const e = beside(r)
    for (const t of list) {
      if (t === r || !e || t !== e || !t.inbox(x, z)) continue
      t.find(x, z)
      if (
        t.u >= 0 &&
        t.u <= t.long &&
        !t.hole(t.u) &&
        Math.abs(t.q) < t.wide(t.u, t.q || 1) + OUT - 0.3 &&
        t.top(t.u, t.q) - y < 0.9
      )
        return true
    }
    return false
  }
  for (const r of list) {
    const L = LOOK[r.id]
    if (!L) continue
    const n = Math.max(4, Math.round(r.long / STEP)),
      h = r.long / n,
      rows = [],
      hole = (i) => r.hole((i + 0.5) * h)
    for (let i = 0; i <= n; i++) {
      const u = i * h,
        w = { [-1]: r.wide(u, -1), 1: r.wide(u, 1) },
        s = r.s(u),
        off = (q) => {
          const a = r.point(u, q, o),
            m = c.project(a.x, a.z, s)
          return Math.abs(m.side) - road.half(m.s) + 0.12
        }
      const k = {}
      for (const q of [-1, 1]) {
        let a = 0
        for (let j = -4; j <= 4; j++) {
          const v = clamp(u + j * 1.6, 0, r.long)
          a += r.wall(v, q) && !r.free.some((f) => f.q === q && v >= f.u0 - 1 && v <= f.u1 + 1) ? 1 / 9 : 0
        }
        // no bank on the main road or right beside it
        const e = r.point(u, q * (w[q] + OUT + L.far[0]), o),
          m = c.project(e.x, e.z, s)
        k[q] = ease(a) * clamp((Math.abs(m.side) - road.routes.rim(m.s, m.side) - 0.8) / 3)
      }
      // Where it still lies on the main road, its floor begins at the edge of the tarmac
      let a = -w[-1] - OUT * k[-1],
        b = w[1] + OUT * k[1]
      if (r.own(u) < 0.02 || r.id === 'snow') {
        // the deep snow lies against the road over a long way: there too it begins at the tarmac
        if (off(a) < 0 && off(b) < 0) a = b = off(a) > off(b) ? a : b
        else
          for (const e of [-1, 1])
            if (off(e < 0 ? a : b) < 0) {
              let lo = e < 0 ? a : b,
                hi = e < 0 ? b : a
              for (let t = 0; t < 14; t++) {
                const m = (lo + hi) / 2
                if (off(m) < 0) lo = m
                else hi = m
              }
              if (e < 0) a = hi
              else b = hi
            }
      }
      let deep = 0
      if (L.pit)
        for (const q of [-1, 1]) {
          const e = r.point(u, q * (w[q] + OUT + 2.4), o)
          deep = Math.max(deep, c.land(e.x, e.z) - r.top(u, 0))
        }
      rows.push({
        u,
        w,
        s,
        k,
        a,
        b,
        deep: clamp(deep / 4.6),
        cut: { [-1]: a > -w[-1] + 0.05, 1: b < w[1] - 0.05 },
      })
    }
    const wear = (q, W) => Math.exp(-((q + 1.1) ** 2) / 1.1) + Math.exp(-((q - 1.1) ** 2) / 1.1) // where the wheels run
    // ---- the floor
    const m = 13,
      Q = (R, j) => lerp(R.a, R.b, j / (m - 1))
    ;(L.ice ? ICE : SNOW).grid(
      n + 1,
      m,
      (i, j) => {
        const R = rows[i],
          q = Q(R, j),
          p = r.point(R.u, q, o)
        return [p.x, p.y + TOP + 0.05, p.z, L.ice ? q / 8.7 : p.x / 11, L.ice ? R.s / 8.7 + lap : p.z / 11]
      },
      (i, j, l) => {
        const R = rows[i],
          q = Q(R, j),
          e = clamp((Math.abs(q) - r.half(R.u) + 1.2) / 2.4),
          t = wear(q),
          rag = 0.04 * Math.sin(R.u * 0.7 + j * 1.9)
        if (L.pipe)
          return [
            l * (0.8 + 0.26 * e - 0.1 * t + rag),
            l * (0.95 + 0.12 * e - 0.05 * t + rag),
            l * (1.14 + 0.02 * e + rag),
          ]
        if (L.ice) return [l * (0.92 + 0.2 * e + rag), l * (1 + 0.12 * e + rag), l * (1.08 + 0.08 * e + rag)]
        const v = snow(l, 0.9 - 0.2 * t + rag + 0.02 * e)
        if (L.pit) {
          const f = R.deep * (0.82 + 0.18 * (1 - e))
          return v.map((x, n) => x * lerp(1, [0.15, 0.3, 0.6][n], f))
        }
        return v
      },
      (i, j) => {
        if (hole(i) || !beside(r)) return hole(i)
        const R = rows[i],
          p = r.point(R.u + h / 2, Q(R, j + 0.5), o)
        return same(r, p.x, p.z, p.y)
      }
    )
    if (r.d.rime) rime(SNOW, r, rows, h)
    // ---- what the karts drag onto the tarmac: a tongue of its own ground, ragged at its end. One sees it from far off, where the opening itself is still flat
    for (let i = 0; i < n; i++) {
      const A = rows[i],
        B = rows[i + 1]
      if (r.own(A.u) > 0.02 || r.own(B.u) > 0.02 || !(A.cut[-1] || A.cut[1] || B.cut[-1] || B.cut[1]))
        continue
      const p0 = r.point(A.u, 0, o),
        side = c.project(p0.x, p0.z, A.s).side < 0 ? -1 : 1
      const tip = (R) => {
        const e = Math.min(R.u, r.long - R.u),
          k = clamp((e - 1) / 16),
          rag = 0.6 * Math.sin(R.u * 0.43) + 0.35 * Math.sin(R.u * 1.1 + 1)
        return -side * Math.min(R.w[-side], lerp(-R.w[side], R.w[-side], ease(k)) + rag * (k < 1 ? 1 : 0.5))
      }
      // Its edge is a low lip of packed snow, 10 cm high. What lies beyond the tarmac is drawn in to its rim, so that floor and tongue are one
      const V0 = [0, 0.22, 0.44, 0.66, 0.8, 0.9, 0.96, 1],
        LIFT = [0, 0, 0, 0, 0.05, 0.1, 0.09, -0.03]
      const P = (R, j) => {
        const q = lerp(side * R.w[side], tip(R), V0[j])
        let a = r.point(R.u, q, o),
          x = a.x,
          z = a.z
        const m = c.project(x, z, R.s),
          h = road.half(m.s),
          out = Math.abs(m.side) > h + 0.05
        if (out) {
          a = c.at(m.s, Math.sign(m.side) * (h + 0.05))
          x = a.x
          z = a.z
        }
        if (m.side * side < 0.7) {
          a = c.at(m.s, side * 0.7)
          x = a.x
          z = a.z
        }
        return [x, c.ground(x, z) + TOP + 0.045 + (out ? 0 : LIFT[j]), z, q, out]
      }
      const RA = V0.map((_, j) => P(A, j)),
        RB = V0.map((_, j) => P(B, j))
      for (let j = 0; j < V0.length - 1; j++) {
        const V = [RA[j], RB[j], RB[j + 1], RA[j + 1]]
        if (V.every((v) => v[4])) continue
        const S = L.ice ? ICE : SNOW,
          k = S.P.length / 3
        V.forEach((p, g) => {
          const R = g === 0 || g === 3 ? A : B,
            e = V0[g < 2 ? j : j + 1],
            t = wear(p[3]),
            edge = clamp((e - 0.8) / 0.2),
            l = (0.98 - 0.06 * e) * (e > 0.93 && e < 1 ? 1.1 : 1)
          S.P.push(p[0], p[1], p[2])
          S.U.push(L.ice ? p[3] / 8.7 : p[0] / 11, L.ice ? R.s / 8.7 + lap : p[2] / 11)
          const v = L.ice ? [l * (0.86 - 0.1 * t), l * (1 - 0.05 * t), l * 1.14] : snow(l, 0.92 - 0.22 * t)
          S.C.push(
            ...(e === 1
              ? [v[0] * 0.62, v[1] * 0.5, v[2] * 0.44]
              : v.map((x, n) => x * lerp(1, [1.04, 1.04, 1.02][n], edge)))
          )
        })
        S.X.push(k, k + 1, k + 3, k + 1, k + 2, k + 3)
      }
    }
    // ---- beside it: the bank, its crest, and down or up to the land
    for (const q of [-1, 1]) {
      const M = across.length,
        far = L.far
      const at = (i, j) => {
        const R = rows[i],
          k = R.k[q],
          d0 = R.w[q] + OUT * k,
          share = across[j],
          d = j < 5 ? share * far[0] : lerp(far[0] * 1.35, far[1], 1) + (share - 1.8) * 1.05
        const top =
          r.id === 'ridge'
            ? line(CREST, R.u) *
              L.bank *
              (1 + 0.16 * Math.sin(R.u * 0.27 + q * 2) + 0.09 * Math.sin(R.u * 0.83 + q))
            : L.bank * (1 + 0.07 * Math.sin(R.u * 0.5 + q))
        const p = r.point(R.u, q * (d0 + d), o),
          x = p.x,
          z = p.z,
          m = c.project(x, z, R.s),
          e = Math.abs(m.side) - road.routes.rim(m.s, m.side) - 3.4
        const edge = r.point(R.u, q * d0, o).y + TOP + 0.05,
          H = top * k
        // The rise of the bank: round like a pipe, or a slope of snow
        const v = clamp(d / far[0]),
          up = L.pipe ? 1 - Math.sqrt(1 - v * v * 0.98) : ease(v),
          land = c.ground(x, z) + lerp(0.24, -0.42, Math.min(d / 11, clamp(e / 7)))
        // The wall of the crack: beds of ice that step back. Where the old crack goes on towards the bridge there is only a crest of snow, and behind it the deep
        if (L.pit && R.deep > 0.12) {
          if (gap.near(x, z, 1.2))
            return [
              x,
              edge + 0.75 * Math.max(0, 1 - ((d - 0.8) / 0.9) ** 2) - Math.max(0, d - 1.5) * 2.6,
              z,
              x / 11,
              z / 11,
            ]
          const T = c.land(x, z) + 0.1,
            h = T - edge,
            n = j * 3.1 + Math.floor(R.u / 5) * 1.7,
            step = [0, 0.36, 0.66, 0.97, 1][Math.min(j, 4)] + (j && j < 3 ? 0.07 * Math.sin(n * 5.3) : 0),
            a =
              j < 5
                ? R.w[q] +
                  OUT +
                  [0, 0.22, 0.75, 1.15, 2.3][j] +
                  (j ? 0.28 * Math.sin(R.u * 0.41 + j) + 0.2 * Math.sin(R.u * 1.3 + q) : 0)
                : 0
          if (h > 0.5) {
            if (j < 5) {
              const p = r.point(R.u, q * a, o)
              return [
                p.x,
                edge + h * step * 1 + (j > 2 ? 0.25 * Math.sin(R.u * 0.7) : 0),
                p.z,
                (R.u + j * 2) / 6,
                (edge + h * step) / 6,
              ]
            }
            return [x, T - 0.1 + lerp(0.24, -0.42, Math.min(d / 11, clamp(e / 7))), z, x / 11, z / 11]
          }
        }
        let y = edge + H * up
        if (j >= 5 || k < 0.05) {
          const f = d - far[0] * (k < 0.05 ? 0 : 1),
            y0 = edge + (k < 0.05 ? -0.06 : H)
          y = clamp(land, y0 - f * (k < 0.05 ? 0.85 : 1.5), y0 + f * 1.5)
        } else
          y = Math.max(y, Math.min(land, edge + H * up + d * 0.6) * (k > 0.5 ? 1 : 0) + (k > 0.5 ? 0 : -1e9))
        y = Math.min(y, floor(x, z, r, R.s) + TOP)
        return [x, y, z, x / 11, z / 11]
      }
      const tint = (i, j, l) => {
        const R = rows[i],
          k = R.k[q],
          f = across[j]
        if (L.pipe && j < 4) {
          const e = j / 3
          return [l * lerp(0.62, 1.02, e * e), l * lerp(0.86, 1.06, e * e), l * lerp(1.16, 1.12, e)]
        }
        if (r.id === 'ridge') {
          const red =
              k *
              line(CREST, R.u) *
              Math.max(0, 1 - Math.abs(f - 0.35) / 0.5) *
              (0.55 + 0.45 * Math.sin(R.u * 0.9 + q) * Math.sin(R.u * 0.37)),
            a = snow(l, 1.02)
          return [a[0] * (1 + 0.02 * red), a[1] * (1 - 0.22 * red), a[2] * (1 - 0.38 * red)]
        }
        if (L.pit && R.deep > 0.12) {
          const p = j < 4 ? [0.16, 0.42, 0.72, 1][j] : 1
          if (p < 1) return [lerp(0.1, 0.62, p) * l, lerp(0.3, 0.95, p) * l, lerp(0.62, 1.2, p) * l]
        }
        return snow(l, j < 5 ? 0.94 : 0.92 - 0.06 * clamp((f - 3) / 6))
      }
      // the pipe is ice up to its rim, everything else is snow
      const part = (S, a, b, ice) =>
        S.grid(
          n + 1,
          b - a + 1,
          (i, j) => {
            const p = at(i, j + a)
            if (ice) {
              p[3] = ((rows[i].w[q] + j) / 8.7) * q
              p[4] = rows[i].s / 8.7 + lap
            }
            return p
          },
          (i, j, l) => tint(i, j + a, l),
          (i, j) => {
            if (hole(i) || !beside(r)) return hole(i)
            const p = r.point(rows[i].u + h / 2, q * (rows[i].w[q] + OUT + 1), o)
            return same(r, p.x, p.z, p.y)
          }
        )
      if (L.pipe) {
        part(ICE, 0, 3, true)
        part(SNOW, 3, M - 1)
      } else if (L.pit) {
        part(ICE, 0, 3, true)
        part(SNOW, 3, M - 1)
      } else part(SNOW, 0, M - 1)
    }
    // ---- the broken ends beside a gap: beds of ice, bright above, dark below
    for (const g of r.gaps ?? [])
      for (const [u, to] of [
        [g[0], -1],
        [g[1], 1],
      ]) {
        const w = r.wide(u, 1) + OUT + L.far[1],
          left = to > 0 ? r.wide(u, -1) + OUT + 0.3 : w,
          K = 11,
          D = [0, 0.5, 1.6, 3.4, 6.5, 10]
        ICE.grid(
          D.length,
          K,
          (i, j) => {
            const q = lerp(-left, w, j / (K - 1)),
              p = r.point(
                u + to * (0.25 * D[i] * 0.4 + (i ? 0.5 * Math.sin(j * 2.1 + i * 3) : 0)),
                clamp(q, -w, w),
                o
              )
            return [p.x, p.y + TOP + 0.05 - D[i], p.z, q / 8.7, (r.s(u) + D[i]) / 8.7 + lap]
          },
          (i, j) => {
            const l = [1.15, 1, 0.72, 0.5, 0.34, 0.2][i] * (0.9 + 0.12 * Math.sin(j * 1.7 + i))
            return [l * 0.62, l * 0.94, l * 1.18]
          }
        )
      }
  }
  for (const r of list)
    if (r.d.powder)
      drifts(
        scene,
        r,
        list.find((t) => t.id === 'ledge')
      )
  return { lanes: ICE.into(scene, 'road'), parts: {}, ground: SNOW.into(scene, 'ground') }
}
// Deep snow, blown into drifts with ripples from the wind on them: r.d.powder says where. It stands .1 to .8 m over the floor, wheels sink in (nowhere lower, or shreds of the kart's shadow stick out), and it runs out flat towards the firm snow and towards the groove t
let ripples
const ripple = () => {
  if (ripples) return ripples
  const N = 256,
    D = new Uint8Array(N * N * 4),
    K = TAU / N
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const p =
          9 * y * K +
          1.2 * Math.sin(2 * x * K) +
          0.8 * Math.sin((3 * x + y) * K + 1) +
          0.45 * Math.sin((5 * x - 2 * y) * K + 2),
        m = clamp(0.55 + 0.35 * Math.sin((2 * x - y) * K + 1) + 0.25 * Math.sin((x + 3 * y) * K)),
        h = (Math.sin(p) + 0.4 * Math.sin(2 * p + 0.9)) * m,
        l = 0.9 + 0.085 * h,
        i = (y * N + x) * 4
      D[i] = 255 * clamp(l * 0.93)
      D[i + 1] = 255 * clamp(l * 1.035)
      D[i + 2] = 255 * clamp(l * 1.01 + 0.01)
      D[i + 3] = 255
    }
  const t = (ripples = new T.DataTexture(D, N, N))
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.colorSpace = T.SRGBColorSpace
  t.magFilter = T.LinearFilter
  t.minFilter = T.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.anisotropy = 8
  t.needsUpdate = true
  return t
}
function drifts(scene, r, t) {
  const [x0, q0] = r.d.powder,
    u0 = x0 * r.long - 5,
    n = Math.round((r.long - u0) / 1.25),
    m = 25,
    o = {},
    S = new Sheet(),
    B = 2.6,
    Q = (u, j) => lerp(q0 - 1.4, r.wide(u, 1) + OUT, j / (m - 1))
  const height = (u, q, x, z) => {
    let e =
      ease((u - u0) / 9) *
      ease((r.long + 1 - u) / 4) *
      ease((q - q0 + 1.4) / B) *
      ease((r.wide(u, 1) + OUT - q) / 1.5 + 0.25)
    if (t.inbox(x, z)) {
      t.find(x, z)
      if (t.u >= 0 && t.u <= t.long && !t.hole(t.u))
        e *= ease((Math.abs(t.q) - t.wide(t.u, t.q || 1) - OUT + 0.9) / 1.5)
    }
    return (
      -0.1 +
      e *
        (0.54 +
          0.15 * Math.sin(u * 0.83 + q * 0.55) +
          0.12 * Math.sin(u * 0.37 - q * 1.05 + 2) +
          0.06 * Math.sin(u * 1.9 + q * 1.7))
    )
  }
  S.grid(
    n + 1,
    m,
    (i, j) => {
      const u = u0 + (i * (r.long - u0)) / n,
        q = Q(u, j),
        p = r.point(u, q, o),
        h = height(u, q, p.x, p.z)
      return [p.x, p.y + TOP + 0.05 + h, p.z, p.x / 4.6, p.z / 4.6]
    },
    (i, j, l) => snow(l, 1.03)
  )
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(S.P, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(S.C, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(S.U, 2))
  g.setIndex(S.X)
  const k = new T.Mesh(g, new T.MeshBasicMaterial({ map: ripple(), vertexColors: true, side: T.DoubleSide }))
  k.matrixAutoUpdate = false
  scene.add(k)
}
// Blocks that broke and froze together again: along both crests of the ridge, here and there on the rims of the other ways. add(block, x axis, y axis, z axis, place, light, texture)
export function crests(c, w, rocks) {
  const r = random(707),
    o = {}
  const put = (u, q, size, sink, tilt, turn = 0) => {
    const p = w.point(u, q, o),
      m = c.project(p.x, p.z)
    if (Math.abs(m.side) < c.road.limit(m.s, m.side) + size[0] * 0.6 + 1) return
    const a = p.a + turn,
      X = [Math.cos(a), tilt, Math.sin(a)],
      Z = [-Math.sin(a), 0, Math.cos(a)],
      l = Math.hypot(...X)
    X.forEach((_, i) => (X[i] /= l))
    const Y = [Z[1] * X[2] - Z[2] * X[1], Z[2] * X[0] - Z[0] * X[2], Z[0] * X[1] - Z[1] * X[0]]
    rocks.add(shard(r, size, 5, 0.18), X, Y, Z, [p.x, p.y + sink + size[1] * 0.22, p.z], p.y + 11, r() * 40)
  }
  // Two kinds: a plate that was pushed up and stands on its edge, and a lump. Both lie half in the snow
  const plate = (u, q, out, k, deep) => {
    const a = 2.4 + 2.6 * r(),
      t = (0.45 + 0.55 * r()) * (r() < 0.7 ? 1 : -1)
    put(
      u,
      q * (w.wide(u, q) + OUT + out),
      [a * k, (0.55 + 0.5 * r()) * k, (1.8 + 2.2 * r()) * k],
      deep + a * k * 0.13 * Math.abs(t),
      q * t,
      (r() - 0.5) * 1.1
    )
  }
  const lump = (u, q, out, k, deep) =>
    put(
      u,
      q * (w.wide(u, q) + OUT + out),
      [(1 + 1.1 * r()) * k, (0.9 + 0.8 * r()) * k, (1.1 + 1.5 * r()) * k],
      deep - 0.15,
      q * (r() - 0.4) * 0.6,
      (r() - 0.5) * 1.4
    )
  if (w.id === 'ridge')
    for (const q of [-1, 1])
      for (let u = 36; u < 138; u += 1.9 + 2.1 * r()) {
        const k = line(CREST, u)
        if (k < 0.15) continue
        ;(r() < 0.62 ? plate : lump)(u, q, 2.9 + 1.9 * r(), 0.6 + 0.45 * k, 3.3 * k - 0.35)
      }
  if (w.id === 'trough')
    for (const q of [-1, 1])
      for (let u = 62; u < w.long - 44; u += 7 + 15 * r()) {
        plate(u, q, 3.2 + 1.3 * r(), 0.9, 1.5)
        if (r() < 0.6) lump(u + 1.6 + r(), q, 3.4 + 1.5 * r(), 0.8, 1.3)
      }
  if (w.id === 'ledge')
    for (const q of [-1, 1])
      for (let u = 74; u < w.long - 60; u += 5 + 9 * r()) {
        if (w.hole(u) || w.hole(u + 4) || w.hole(u - 4) || (q < 0 && u > 168 && u < 232)) continue
        ;(r() < 0.5 ? plate : lump)(u, q, 2 + 1.6 * r(), 0.8, 0.35)
      }
}
const DARK = 0x18222e,
  ORANGE = 0xff8a14
export function stripes(c, b) {
  const o = {}
  for (const w of c.road.routes?.list ?? []) {
    if (!LOOK[w.id]) continue
    const P = (u, q, y) => {
      const p = w.point(u, q, o)
      return [p.x, p.y + TOP + y, p.z]
    }
    for (const p of w.pads ?? [])
      for (let k = 0; k < 4; k++)
        for (const [h, col, y] of [
          [3, DARK, 0.1],
          [2.5, ORANGE, 0.12],
        ]) {
          const s = p.u - 6 + k * 4,
            t = h === 3 ? 0.35 : 0,
            x = (v) => p.q + v
          b.face(
            col,
            P(s - t, x(-h), y),
            P(s + 1.5 + t, x(-h), y),
            P(s + 3.6 + t, x(0), y),
            P(s + 2.1 - t, x(0), y)
          )
          b.face(
            col,
            P(s + 2.1 - t, x(0), y),
            P(s + 3.6 + t, x(0), y),
            P(s + 1.5 + t, x(h), y),
            P(s - t, x(h), y)
          )
        }
    for (const g of w.gaps ?? []) {
      const h = w.wide(g[0], 1) + OUT - 0.2,
        n = 8
      for (let k = 0; k < n; k++) {
        const a = lerp(-h, h, k / n),
          d = lerp(-h, h, (k + 1) / n)
        b.face(
          k & 1 ? ORANGE : DARK,
          P(g[0] - 1.7, a, 0.1),
          P(g[0] - 0.5, a, 0.1),
          P(g[0] - 0.5, d, 0.1),
          P(g[0] - 1.7, d, 0.1)
        )
      }
    }
  }
}
