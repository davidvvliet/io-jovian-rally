// What stands beside a road of varying width: basalt cutting, open runoff, steel deck over a lava channel,
// and the crust causeway of a fork. Numbers come from c.road (roads.js). Called once by buildTrack.
//   const edge=trackside(scene,c,{sheet,rocks,b,accent,light})
//   edge.outer(s,q)   where the shoulder ends, metres from the centre line
//   edge.post(s,q)    where the rail stands, or null where something else does the job
//   edge.sink(x,z)    how far to lower the coarse terrain mesh there, so channels are not filled in
//   edge.dip(s,x)     metres the gravel lies lower there, because it is paved over
//   edge.shade(s,x)   null, or how much red, green and blue reaches the road
//   edge.busy(p,r)    true if a loose rock of radius r may not lie at p={x,z}
import { clamp, lerp, random, PI, TAU } from './mesh.js'
import { markerPost, turnSign, lit, dye } from './props.js'
import { gapShape, cleftShade } from './clefts.js'
import { mouths } from './routes-look.js'
const RAIL = 1.49,
  ease = (x) => {
    x = clamp(x)
    return x * x * (3 - 2 * x)
  }
const steel = 0x4b505c,
  dark = 0x23262e,
  rust = 0x6d4630,
  amber = 0xffae1a,
  black = 0x15161a
export const plain = { outer: () => 14, post: () => 11.94, sink: () => 0, busy: null }
export function trackside(scene, c, { sheet, rocks, b, accent }) {
  const road = mouths(c),
    h = c.size,
    N = c.count
  if (!road.data) return { ...plain, busy: (p, r) => c.project(p.x, p.z).d < r + 13 }
  const rnd = random(4177 + c.id),
    R = (a, d) => a + (d - a) * rnd(),
    f = c.id ? null : road.fork // lava, crust and paint of Io's own fork
  const P = (s, o, y = 0) => {
    const p = c.at(s, o)
    return [p.x, p.y + y, p.z]
  }
  const LAVA = -1.75,
    LIP = 1.35 // lava below the road, deck edge past the limit
  // The visible island: karts are 1.3 m wide each side of the point the limits speak about.
  const isle = (s) => {
    const g = road.gate(s)
    if (!g) return null
    const t = 1.25 * clamp((g[1] - g[0]) / 2.9)
    return [g[0] + t, g[1] - t]
  }
  const crustR = (s) => road.limit(s, 1) + 1.35,
    laneL = (s) => {
      const i = isle(s)
      return i ? i[1] : Math.max(road.half(s), road.mix(road.C, s) - 4)
    }
  const outer = (s, q) => {
    const k = road.kind(s, q),
      l = road.near?.(s, q) ?? road.limit(s, q)
    if (k === 'mouth') return road.gravel(s, q)
    if (k === 'deck' || k === 'bridge' || k === 'slab') return road.half(s) + 0.05
    if (k === 'bank' || k === 'apron') return l + 1.9
    if (k === 'crust') return isle(s)?.[0] ?? Math.max(road.half(s), laneL(s))
    return k === 'rock' || k === 'cliff' ? l + 3 : l + 3.55
  }
  // Right of the cleft the rail curves away and runs on until it is inside the rock; on the left it meets the rock by itself. d: metres before the cleft, negative in it
  const cliffs = road.data.cleft ? road.data.edges.filter((w) => w[3] === 'cliff' && w[0] > 0) : []
  const post = (s, q) => {
    let d = 99
    for (const w of cliffs) if (w[0] === q) d = Math.min(d, Math.max(w[1] - s, s - w[2]))
    if (!['rail', 'apron'].includes(road.kind(s, q)) && !(road.kind(s, q) === 'cliff' && d > -9 && d < 3))
      return null
    return road.limit(s, q) + RAIL + (d > 0 ? 2.7 * ease(1 - d / 10) : 2.7 - d * 0.6)
  }

  // Runs of rows that share a kind on one side: [first row, last row]
  const runs = (q, kind) => {
    const out = []
    for (let j = 0; j < N; j++)
      if (road.kind(j * h + 0.01, q) === kind) {
        const l = out.at(-1)
        l && l[1] === j ? (l[1] = j + 1) : out.push([j, j + 1])
      }
    return out
  }
  const basins = [] // {q,from,to,near(s),far(s)}: where the coarse ground must go down
  // Lava from offset l(s) to r(s), with a broken bank and a strip of fine ground outside it.
  function channel(j0, j1, q, l, r, { bank = true, y = () => LAVA } = {}) {
    const rows = j1 - j0,
      S = (j) => (j0 + j) * h
    sheet(
      1,
      rows,
      5,
      rows,
      (u, _, i, j) => {
        const s = S(j),
          p = c.at(s, q * lerp(l(s), r(s), u))
        return [p.x, p.y + y(s), p.z, u, s / 9, 1]
      },
      'hot'
    )
    if (!bank) return
    const lip = (s, k) =>
        r(s) + [-0.4, 0.5, 1.3, 2.2][k] + 0.55 * Math.sin(s * 0.7 + k * 2) + 0.35 * Math.sin(s * 1.9 + k),
      H = (s, k) => [LAVA - 0.3, -1.05, -0.35, 0.1][k] + 0.18 * Math.sin(s * 1.3 + k * 4)
    for (let j = 0; j < rows; j++)
      for (let k = 0; k < 3; k++) {
        const s = S(j),
          t = S(j + 1),
          A = P(s, q * lip(s, k), H(s, k)),
          B = P(t, q * lip(t, k), H(t, k)),
          C = P(t, q * lip(t, k + 1), H(t, k + 1)),
          D = P(s, q * lip(s, k + 1), H(s, k + 1)),
          col = [0x8a4a30, 0x8c8078, 0xb9a68a][k]
        rocks.face(col, A, B, C, null, true)
        rocks.face(col, A, C, D, null, true)
      }
    sheet(
      1,
      rows,
      5,
      rows,
      (u, _, i, j) => {
        const s = S(j),
          p = c.at(s, q * (lip(s, 3) - 0.2 + 13 * u))
        return [p.x, p.y - lerp(0.22, 0.47, u), p.z, p.x / 14, p.z / 14, 0.6 + 0.12 * Math.sin(p.x * 0.11)]
      },
      'ground'
    )
    basins.push({ q, from: S(0) - 2, to: S(rows) + 2, far: (s) => r(s) + 3 })
  }

  // ---- basalt cutting: two tiers of cooled columns, higher in the middle
  const column = (s, q, o, r, y0, y1, col) => {
    if (c.id === 3) {
      const k = 0.75 + 0.5 * R(0, 1)
      rocks.rock(
        [0x8f7f6c, 0x7d6d5c, 0xa39482][Math.floor(R(0, 2.99))],
        P(s + R(-0.5, 0.5), q * (o + 0.35), Math.max(0, y1) * 0.2 - 0.35),
        [r * 1.25 * k, Math.max(0.45, y1 * 0.5 * k), r * 1.15 * k],
        [R(-0.4, 0.4), R(0, 3), R(-0.4, 0.4)]
      )
      return
    }
    const a0 = R(0, 1),
      m = P(s, q * o),
      n = 6,
      ring = (y) =>
        Array.from({ length: n }, (_, i) => {
          const a = a0 + (TAU * i) / n
          return [
            m[0] + Math.sin(a) * r,
            m[1] + y + (y > y0 ? 0.16 * Math.sin(a * 1 + s) : 0),
            m[2] + Math.cos(a) * r,
          ]
        })
    const lo = ring(y0),
      hi = ring(y1),
      top = [m[0], m[1] + y1 + 0.08, m[2]]
    for (let i = 0; i < n; i++) {
      const k = (i + 1) % n
      rocks.face(col, lo[i], lo[k], hi[k], null, true)
      rocks.face(col, lo[i], hi[k], hi[i], null, true)
      rocks.face(0xe0cfae, hi[i], hi[k], top, null, true)
    }
  }
  for (const q of [-1, 1])
    for (const [j0, j1] of runs(q, 'rock')) {
      const a = j0 * h,
        z = j1 * h
      for (let s = a + 0.6; s < z - 0.4; s += 1.75) {
        const u = ease((s - a) / 16) * ease((z - s) / 16),
          H = 0.9 + u * (3.1 + 1.1 * Math.sin(s * 0.23) + 0.8 * Math.sin(s * 0.61)),
          e = road.limit(s, q) + 2.7
        column(s, q, e + 1.05 + R(0, 0.3), 1.12, -1.2, H * R(0.82, 1.1), R(0, 1) < 0.2 ? 0x8a5b48 : 0x9b8f8b)
        column(s + 0.8, q, e + 2.75 + R(0, 0.5), 1.3, -1.2, H * R(1.25, 1.6), 0x90847f)
        if (u > 0.3) column(s + 0.3, q, e + 4.9 + R(0, 0.7), 1.6, -1.2, H * R(1.6, 2.25), 0x857a78)
        if (rnd() < 0.4)
          rocks.rock(
            0xcfc4bd,
            P(s, q * (e - 0.25), -0.1),
            [R(0.3, 0.6), R(0.2, 0.4), R(0.3, 0.6)],
            [rnd(), rnd() * 3, rnd()]
          )
      }
      for (let s = a + 9; s < z - 6; s += 17.5)
        b.at(P(s, q * (road.limit(s, q) + 1.86)), [0, -c.at(s).a, 0], () => markerPost(b, accent, 1.5))
    }

  // ---- open runoff: no rail, a low broken berm far out, posts to read the bend by
  for (const q of [-1, 1])
    for (const [j0, j1] of runs(q, 'open')) {
      if (c.id !== 1)
        for (let s = j0 * h; s < j1 * h; s += 1.5) {
          const l = road.limit(s, q) + 1.75,
            k = R(0.45, 1.05)
          rocks.rock(
            0xd8c9b4,
            P(s, q * (l + 0.24 + R(-0.1, 0.5)), -0.12),
            [k * 1.25, k * 0.72, k],
            [rnd() * 0.5, rnd() * 3, rnd() * 0.5]
          )
        }
      for (let s = j0 * h + 6; s < j1 * h; s += 11)
        b.at(P(s, q * (road.limit(s, q) + 1.36)), [0, -c.at(s).a, 0], () => markerPost(b, accent, 1.68))
    }

  // ---- paved aprons on the way out of bends: asphalt up to the rail, with hatching that says it is not the road
  for (const q of [-1, 1])
    for (const [j0, j1] of runs(q, 'apron')) {
      const S = (j) => (j0 + j) * h,
        e = (s) => road.limit(s, q) + 1.25
      sheet(
        1,
        j1 - j0,
        c.wall && q > 0 && S(0) < 800 && S(j1 - j0) > 800 ? 12 : 3,
        j1 - j0,
        (u, _, i, j) => {
          const s = S(j),
            o = q * lerp(road.half(s), e(s), u),
            p = c.at(s, o),
            l = 0.74 + 0.07 * Math.sin(s * 0.21 + i) - 0.12 * u,
            B = 0.5 + 0.5 * Math.sin(p.x * 0.046 + p.z * 0.024)
          return [
            p.x,
            p.y + 0.022,
            p.z,
            o / 8.7,
            s / 8.7,
            ...(c.wall && q > 0
              ? c.wall.light(s, o)
              : c.id === 2
                ? [l * (1 - 0.24 * B), l * (0.96 + 0.26 * B), l * 1.4]
                : [l * 1.06, l, l * 0.93]),
          ]
        },
        'road'
      )
      const [c1, c2] =
        c.id === 2 ? [0x584a86, 0xa9adc4] : c.id === 1 ? [0x2458b8, 0xd3dfe8] : [0xc27a1c, 0xcfc2a4]
      for (let s = S(0) + 6, i = 0; s < S(j1 - j0) - 5; s += 2.9, i++) {
        const o = (s) => road.half(s) + 1.35,
          w = road.limit(s, q) + 0.35 - o(s)
        if (w < 1.7 || (c.wall && q > 0 && s > 700 && s < 920)) continue
        const k = w * 0.62,
          n = 5,
          F = (t, x) => P(t, q * x, 0.09),
          a = (u) => [s + k * u, o(s) + w * u] // short pieces, to follow the camber
        for (let m = 0; m < n; m++) {
          const [t0, x0] = a(m / n),
            [t1, x1] = a((m + 1) / n)
          b.face(i % 2 ? c1 : c2, F(t0, x0), F(t0 + 0.62, x0), F(t1 + 0.62, x1), F(t1, x1))
        }
      }
    }

  // ---- lamps on short masts at the foot of the walls, and markers between them
  for (const [q, from, to] of road.cleft?.walls ?? [])
    for (const s of road.cleft.lamps) {
      if (s < from + 4 || s > to - 4) continue
      b.at(P(s, q * (road.limit(s, q) + 1.5)), [0, -c.at(s).a, 0], () => {
        b.tube(0x4a4654, [0, 0.2, 0], 0.34, 0.56, 0.7, [0, PI / 4, 0], 4)
        b.tube(0x6a6f7a, [0, 1.2, 0], 0.13, 0.2, 1.7, [0, PI / 4, 0], 4)
        b.box(0x22242c, [q * 0.05, 2.8, 0], [0.42, 2, 0.62])
        b.box(0xffc27a, [-q * 0.17, 2.8, 0], [0.12, 1.66, 0.4], [0, 0, 0], 0, -1)
      })
      for (const d of [-6, 6])
        if (s + d > from + 6 && s + d < to - 6)
          b.at(P(s + d, q * (road.limit(s + d, q) + 1.46)), [0, -c.at(s + d).a, 0], () =>
            markerPost(b, accent, 1.4)
          )
    }

  // ---- snow, pushed aside by the plough
  for (const q of [-1, 1])
    for (const [j0, j1, low] of [
      ...runs(q, 'bank'),
      ...(c.id === 1 ? runs(q, 'open').map((r) => [...r, 0.3]) : []),
    ]) {
      const a = j0 * h,
        z = j1 * h,
        prof = [
          [1.2, -0.2, 0.8],
          [1.5, 0.75, 0.86],
          [2.1, 1.5, 0.98],
          [3, 1.95, 1.22],
          [4.2, 1.65, 1.3],
          [6, 0.7, 1.12],
          [9, -0.5, 1],
        ]
      sheet(
        1,
        j1 - j0,
        6,
        j1 - j0,
        (u, _, i, j) => {
          const s = (j0 + j) * h,
            k = ease((s - a) / 14) * ease((z - s) / 14),
            [o, y, l] = prof[i],
            n =
              0.72 +
              0.2 * Math.sin(s * 0.31) +
              0.16 * Math.sin(s * 0.83 + i) +
              0.1 * Math.sin(s * 2.1 + i * 2)
          const p = c.at(s, q * (road.limit(s, q) + o + 0.25 * Math.sin(s * 1.3 + i)))
          let Y = p.y + (y > 0 ? y * n * k * (low ?? 1) : y) - 0.25 * (1 - k)
          if (c.id === 1 && road.routes)
            for (const r of road.routes.list) {
              if (r.d.under || r.kind === 'catch' || !r.inbox(p.x, p.z)) continue
              r.find(p.x, p.z)
              const o = Math.abs(r.q) - r.wide(r.u, r.q) - 1.8
              if (r.u > 0 && r.u < r.long && o < 2)
                Y = Math.min(Y, r.top(r.u, r.q) - 0.6 + Math.max(0, o) * 1.2)
            }
          return [p.x, Y, p.z, p.x / 9, (p.z + y * 2) / 9, l * 0.98, l * 1.03, l * 1.12]
        },
        'ground'
      )
      if (!low)
        for (let s = a + 12; s < z - 8; s += 17.5)
          b.at(P(s, q * (road.limit(s, q) + 2.9), 1), [0, -c.at(s).a, 0], () => {
            b.tube(0xc24a22, [0, 0.9, 0], 0.09, 0.13, 2.4, [0, PI / 4, q * -0.08], 4)
            b.box(0xf4f6f8, [q * 0.07, 1.75, 0], [0.2, 0.38, 0.2])
            b.box(accent, [q * 0.1, 2.22, 0], [0.27, 0.3, 0.27], [0, 0, 0], 0, -1)
          })
    }

  // ---- a bridge of ice. The slab and the walls below it belong to the scenery mesh (clefts.js).
  const gap = gapShape(c)
  if (gap) {
    const [j0, j1] = runs(1, 'bridge')[0]
    for (const q of [-1, 1]) {
      if (road.routes?.loam(((j0 + j1) / 2) * h, q)) continue
      const e = (s) => q * (road.limit(s, q) + 0.95)
      for (let j = j0; j < j1; j++) {
        const s = j * h,
          t = s + h
        lit(
          b,
          [P(s, e(s), 1), P(t, e(t), 1), P(t, e(t), 1.2), P(s, e(s), 1.2)],
          dye(0x8f9dac, 0.7),
          dye(0x8f9dac, 0.7),
          dye(0xdfe8f0, 1),
          dye(0xdfe8f0, 1)
        )
        if ((j - j0) % 2 === 0)
          b.at(P(s, e(s)), [0, -c.at(s).a, 0], () => {
            b.tube(0x5b6673, [q * 0.08, 0.65, 0], 0.12, 0.19, 1.3, [0, PI / 4, 0], 4)
            if ((j - j0) % 4 === 0) b.box(accent, [q * 0.08, 1.42, 0], [0.24, 0.26, 0.24], [0, 0, 0], 0, -1)
          })
      }
      // Portal posts, tall enough to be read from the top of the descent
      for (const s of [j0 * h, j1 * h])
        b.at(P(s, e(s)), [0, -c.at(s).a, 0], () => {
          b.tube(0x3a424f, [q * 0.1, 0.35, 0], 0.62, 0.9, 0.9, [0, PI / 4, 0], 4)
          b.tube(0xb2431f, [q * 0.1, 2.3, 0], 0.36, 0.5, 3, [0, PI / 4, 0], 4)
          for (const y of [1.6, 2.7]) b.box(0xf1f3f5, [q * 0.1, y, 0], [0.68, 0.42, 0.68])
          b.box(accent, [q * 0.1, 4, 0], [0.56, 0.44, 0.56], [0, 0, 0], 0, -1)
          b.box(0x2a313c, [q * 0.1, 4.3, 0], [0.76, 0.18, 0.76])
        })
    }
    // Fine ground from the lips outwards, over the hole in the terrain mesh
    const n = Math.round((gap.g.left + gap.g.right) / gap.step)
    for (const q of [-1, 1])
      sheet(
        1,
        n,
        5,
        n,
        (u, _, i, j) => {
          const v = -gap.g.left + j * gap.step,
            [x, z] = gap.spot(gap.lip(v, q) + q * [-0.12, 1.2, 4, 8, 13, 19][i], v),
            l = [1.22, 1.12, 1, 0.95, 0.93, 0.92][i]
          return [x, c.ground(x, z) + [0.12, 0.2, 0.05, -0.02, -0.12, -0.4][i], z, x / 14, z / 14, l * 0.9]
        },
        'ground'
      )
  }

  // ---- steel deck across a lava channel
  for (const [j0, j1] of runs(1, 'deck')) {
    // plating from kerb to kerb, laid just over the road
    sheet(
      1,
      j1 - j0,
      8,
      j1 - j0,
      (u, _, i, j) => {
        const s = (j0 + j) * h,
          o = lerp(-road.limit(s, -1) - LIP + 0.4, road.limit(s, 1) + LIP - 0.4, u),
          p = c.at(s, o),
          l = (0.98 + 0.09 * Math.sin(s * 0.9)) * (1 - 0.25 * Math.abs(u * 2 - 1) ** 3)
        return [p.x, p.y + 0.03, p.z, o / 8.7, s / 8.7, l, l * 0.97, l * 0.95]
      },
      'deck'
    )
    // Expansion joints, and a hazard bar where the asphalt ends
    for (let j = j0; j <= j1; j++)
      if ((j - j0) % 2 === 0 || j === j1) {
        const s = j * h,
          W = road.limit(s, 1) + LIP - 0.45,
          n = 8
        for (let i = 0; i < n; i++) {
          const o = lerp(-W, W, i / n),
            q = lerp(-W, W, (i + 1) / n),
            end = j === j0 || j === j1
          const w = end ? 0.5 : (j - j0) % 4 ? 0.05 : 0.14
          b.face(
            end && i % 2 ? amber : black,
            P(s - 0.02, o, 0.05),
            P(s + w, o, 0.05),
            P(s + w, q, 0.05),
            P(s - 0.02, q, 0.05)
          )
          if (!end)
            b.face(
              0x9298a4,
              P(s + w, o, 0.05),
              P(s + w + 0.05, o, 0.05),
              P(s + w + 0.05, q, 0.05),
              P(s + w, q, 0.05)
            )
        }
      }
  }
  for (const q of [-1, 1])
    for (const [j0, j1] of runs(q, 'deck')) {
      const e = (s) => road.limit(s, q) + LIP,
        s0 = j0 * h,
        s1 = j1 * h
      channel(
        j0,
        j1,
        q,
        (s) => e(s) - 0.6,
        (s) => e(s) + (q < 0 ? 11 : 7.4),
        { y: () => -1.35 }
      ) // the refinery stands on the right
      for (let j = j0; j < j1; j++) {
        const s = j * h,
          t = s + h,
          F = (col, o0, y0, o1, y1) =>
            b.face(
              col,
              P(s, q * (e(s) + o0), y0),
              P(t, q * (e(t) + o0), y0),
              P(t, q * (e(t) + o1), y1),
              P(s, q * (e(s) + o1), y1)
            )
        // Kerb beam with hazard paint on its road face, then the girder down to the lava, lit from below
        F(j % 2 ? amber : black, -0.42, 0.02, -0.42, 0.34)
        F(0x8d919b, -0.42, 0.34, 0, 0.34)
        F(steel, 0, 0.34, 0, -0.2)
        F(rust, 0, -0.2, 0.12, -0.9)
        F(0xa8401a, 0.12, -0.9, 0.12, LAVA)
        if ((j - j0) % 2 === 0)
          b.at(P(s, q * (e(s) - 0.2), 0), [0, -c.at(s).a, 0], () => {
            b.tube(steel, [0, 0.72, 0], 0.13, 0.2, 0.86, [0, PI / 4, 0], 4)
            if ((j - j0) % 8 === 0) b.box(amber, [0, 1.36, 0], [0.24, 0.28, 0.24], [0, 0, 0], 0, -1)
          })
        lit(
          b,
          [
            P(s, q * (e(s) - 0.2), 0.98),
            P(t, q * (e(t) - 0.2), 0.98),
            P(t, q * (e(t) - 0.2), 1.18),
            P(s, q * (e(s) - 0.2), 1.18),
          ],
          dye(0x7d8794, 0.6),
          dye(0x7d8794, 0.6),
          dye(0xc9a878, 1.05),
          dye(0xc9a878, 1.05)
        )
      }
      for (const s of [s0 + 0.4, s1 - 0.4])
        b.at(P(s, q * (e(s) - 0.15), 0), [0, -c.at(s).a, 0], () => {
          // end posts
          b.tube(dark, [q * 0.12, 1.2, 0], 0.46, 0.66, 2.9, [0, PI / 4, 0], 4)
          for (const y of [0.7, 1.7])
            b.tube(
              amber,
              [q * 0.12, y, 0],
              0.56 - (y - 0.7) * 0.069,
              0.6 - (y - 0.7) * 0.069,
              0.46,
              [0, PI / 4, 0],
              4
            )
          b.box(0xffd9a0, [q * 0.12, 2.78, 0], [0.6, 0.26, 0.6], [0, 0, 0], 0, -1)
          b.box(dark, [q * 0.12, 2.98, 0], [0.8, 0.16, 0.8])
        })
    }

  // ---- the cut: a causeway of cooled crust across a lava flow
  if (f) {
    const [j0, j1] = runs(1, 'crust')[0] ?? [0, 0],
      i0 = Math.round(road.island[0] / h),
      i1 = Math.round(road.island[1] / h)
    const flow = (s) => LAVA + 0.35 + 0.12 * Math.sin(s * 0.31)
    // Surface of the lane, a little darker and hotter towards its rims
    sheet(
      1,
      j1 - j0,
      6,
      j1 - j0,
      (u, _, i, j) => {
        const s = (j0 + j) * h,
          p = c.at(s, lerp(laneL(s) - 0.2, crustR(s), u)),
          rim = Math.abs(u - 0.5) * 2,
          l = 0.98 - 0.5 * rim ** 4 + 0.08 * Math.sin(s * 1.7 + i * 2)
        return [
          p.x,
          p.y + 0.015 - (rim > 0.99 ? 0.35 : 0),
          p.z,
          p.x / 9,
          p.z / 9,
          l * 1.05,
          l * 0.86,
          l * 0.8,
        ]
      },
      'cliff'
    )
    const grow = (s) => ease((s - j0 * h) / 12) * ease((j1 * h - s) / 12)
    channel(
      i0,
      i1,
      1,
      (s) => isle(s)?.[0] ?? laneL(s),
      (s) => isle(s)?.[1] ?? laneL(s),
      { bank: false, y: (s) => lerp(-0.05, flow(s), clamp(((isle(s)?.[1] ?? 0) - (isle(s)?.[0] ?? 0)) / 3)) }
    )
    channel(
      j0,
      Math.round(1216 / h),
      1,
      (s) => crustR(s) - 0.3,
      (s) => crustR(s) + 0.4 + 6.5 * Math.min(grow(s), ease((1216 - s) / 16)),
      { y: flow }
    ) // ends short of the mast's anchors
    // Broken rims. Slabs lean out over the melt and glow where they meet it.
    const slab = (s, o, q, k) => {
      rocks.rock(
        rnd() < 0.25 ? 0x9a5a3e : 0x7d7573,
        P(s, o, -0.12),
        [k * 1.3, k * 0.62, k * 1.1],
        [rnd() * 0.4, rnd() * 3, rnd() * 0.4]
      )
    }
    for (let s = i0 * h + 1; s < i1 * h - 1; s += 1.35) {
      const g = isle(s)
      if (!g) continue
      const w = clamp((g[1] - g[0]) / 2.6, 0.25, 1)
      slab(s, g[0] + (0.22 + R(0, 0.5)) * w, 1, R(0.4, 0.85) * w)
      slab(s, g[1] - (0.22 + R(0, 0.5)) * w, 1, R(0.4, 0.85) * w)
    } // smaller where the island runs out
    for (let s = j0 * h + 3; s < j1 * h - 3; s += 1.35)
      slab(s, crustR(s) + 0.1 + R(-0.1, 0.4), 1, R(0.45, 0.95))
    for (let s = i0 * h + 8; s < i1 * h - 6; s += 15)
      for (const [o, i] of [
        [isle(s)?.[0], 0.16],
        [isle(s)?.[1], -0.16],
      ])
        if (o) b.at(P(s, o + i), [0, -c.at(s).a, 0], () => markerPost(b, amber, 1.5))
    for (let s = j0 * h + 9; s < j1 * h - 4; s += 15)
      b.at(P(s, crustR(s) - 0.04), [0, -c.at(s).a, 0], () => markerPost(b, amber, 1.5))
    // Seen from well before: amber arrows on the right half of the road, then two dashed lines that lead in
    const paint = (...l) => b.face(0xffa414, ...l.map(([s, o]) => P(s, o, 0.052)))
    b.mark(true, () => {
      for (const [s, o] of [
        [1046, 3.9],
        [1064, 4.3],
        [1082, 4.7],
      ]) {
        paint([s, o - 0.22], [s, o + 0.22], [s + 4.2, o + 0.42], [s + 4.2, o - 0.02])
        paint([s + 3.6, o - 0.95], [s + 4.3, o + 1.55], [s + 7.4, o + 1.15])
        paint([s + 3.6, o - 0.95], [s + 7.4, o + 1.15], [s + 6.6, o + 0.2])
      }
      for (let s = 1092; s < i0 * h; s += 4) {
        const e = (s, w) => (s < f.from ? f.side - 1.2 * ease((f.from - s) / 20) : road.mix(road.C, s)) + w
        for (const w of [-3.4, 3.4])
          if (e(s, w) < road.limit(s, 1) + 1)
            paint(
              [s, e(s, w) - 0.13],
              [s + 2.2, e(s + 2.2, w) - 0.13],
              [s + 2.2, e(s + 2.2, w) + 0.13],
              [s, e(s, w) + 0.13]
            )
      }
    })
    // Nose: impact drums and a board that points both ways out
    // They stand where the island is wide enough to keep them clear of both lanes.
    let s = i0 * h
    while (s < i1 * h && !(isle(s) && isle(s)[1] - isle(s)[0] > 2.6)) s += 0.5
    const g = isle(s),
      m = (g[0] + g[1]) / 2,
      at = c.at(s, m)
    for (const [d, o] of [
      [-2.6, 0],
      [-1.5, -0.4],
      [-1.5, 0.5],
      [-0.4, -0.75],
      [-0.4, 0.05],
      [-0.4, 0.85],
    ])
      b.at(P(s + d, m + o), [0, 0, 0], () => {
        b.tube(0xe05a10, [0, 0.55, 0], 0.42, 0.42, 1.1, [0, 0, 0], 9)
        b.tube(0xf2ead8, [0, 0.62, 0], 0.435, 0.435, 0.26, [0, 0, 0], 9)
      })
    for (const q of [-1, 1])
      b.at(
        P(s + 4.5, m + q * 0.95 + 0.3),
        [0, -at.a - q * 0.2, 0],
        () => turnSign(b, q, c.id),
        [0.34, 0.7, 0.5]
      )
  }

  const place = (x, z) => {
    const p = c.project(x, z)
    return [((p.s % c.len) + c.len) % c.len, p.side, p.d]
  }
  // The coarse terrain can rise through a wide apron in a hollow
  for (const [q, from, to, k] of road.data.low ?? [])
    basins.push({ q, from, to, k, far: (s) => road.limit(s, q) + 8 })
  const box = basins.map((q) => {
    const m = c.at((q.from + q.to) / 2)
    return { ...q, x: m.x, z: m.z, r: (q.to - q.from) / 2 + 45 }
  })
  return {
    outer,
    post,
    shade: cleftShade(c),
    dip: (s, x) => {
      const k = road.kind(s, x)
      return k === 'apron' ? 0.16 : k === 'mouth' && Math.abs(x) > road.gravel(s, x) - 0.4 ? 0.5 : 0
    }, // gravel under the paving, clear of it
    sink(x, z) {
      let k = gap?.near(x, z, 6.5) ? 40 : 0
      for (const q of box) {
        if ((x - q.x) ** 2 + (z - q.z) ** 2 > q.r * q.r) continue
        const [s, o] = place(x, z),
          d = o * q.q
        if (s > q.from - 7 && s < q.to + 7 && d > 0 && d < q.far(clamp(s, q.from + 2, q.to - 2)))
          k = Math.max(k, q.k ?? 8)
      }
      return k
    },
    busy(p, r) {
      const [s, o, d] = place(p.x, p.z),
        q = o < 0 ? -1 : 1
      if (
        d <
        r + Math.max(13, outer(s, q) - 1, road.limit(s, q) + ({ rock: 8, bank: 9 }[road.kind(s, q)] ?? 2.5))
      )
        return true
      if (gap?.near(p.x, p.z, r + 1.5)) return true
      return box.some((t) => t.q === q && s > t.from - r && s < t.to + r && d < t.far(s) + r)
    },
  }
}
