// THE OLD LAUNCH BASE ON CALLISTO: what is built along the catapult (rules: callisto-book.js, base, near, far). Drawn into the landmarks' own mesh, no draw call of its own.
//   catapult(k,o,P,L)   apron of cast slabs, two light masts, and the rail: a steel trough on a trestle, magnets on both sides, a lit line in the middle that ends at its lip
//   landing(k,o,P,L)    the three places to come down, each its own shape and its own lights, so that one tells them apart from the top of the flight:
//                         base   the old strip: slabs, stripes at its threshold, a row of white lamps on both sides
//                         near   the round field: a ring of plates in the open dust, a ring of blue lamps
//                         far    the old haul road: high, narrow, a wall across its front, one row of amber lamps
// The lamps of the landing places burn only while somebody is in the air: rate -1 (landmarks.js), the second number says how many seconds after the first one they come on.
import * as T from 'three'
import { clamp, lerp, TAU } from './mesh.js'
const TOP = 0.32,
  WHEELS = 1.5 // the picture of the road lies that much above the rules. Wheels stand that far outside of where a kart's middle can go
const hash = (n) => {
  const x = Math.sin(n * 127.1 + 31.7) * 43758.5453
  return x - Math.floor(x)
}
const find = (o, id) => o.course.road.routes?.list.find((r) => r.id === id)
const p = {}
// Point u metres along lane r, q beside its middle, h above its floor
const at = (r, u, q, h = 0) => {
  r.point(u, q, p)
  return [p.x, p.y + TOP + h, p.z]
}
// A section [q,h] from left to right over the top, drawn along r. skin(i,u): [colour, layer] of the piece from point i to i+1, null: nothing there
function sweep(k, r, u0, u1, step, section, skin) {
  const n = Math.max(1, Math.round((u1 - u0) / step))
  let a = section(u0).map(([q, h]) => at(r, u0, q, h))
  for (let j = 1; j <= n; j++) {
    const u = lerp(u0, u1, j / n),
      b = section(u).map(([q, h]) => at(r, u, q, h))
    for (let i = 0; i + 1 < a.length; i++) {
      const s = skin(i, ((j - 0.5) / n) * (u1 - u0) + u0, j)
      if (s) k.quad(a[i], a[i + 1], b[i + 1], b[i], s[0], s[1], undefined, undefined, s[2] ?? 1, s[2] ?? 1)
    }
    a = b
  }
}
const CONCRETE = [0x8f8c88, 0x9a9793, 0x85827f, 0xa3a09a, 0x7b7977]
// Cast slabs, 4 m long, n beside each other. broken(u): share of them that is gone and lies under the dust
function slabs(k, r, u0, u1, w, n, L, { tone = 1, broken = () => 0, deep = 1.4, clear } = {}) {
  const N = Math.round((u1 - u0) / 4)
  for (let j = 0; j < N; j++) {
    const a = lerp(u0, u1, j / N),
      b = lerp(u0, u1, (j + 1) / N),
      W = w((a + b) / 2),
      gap = 0.05
    for (let i = 0; i < n; i++) {
      const q0 = lerp(-W, W, i / n),
        q1 = lerp(-W, W, (i + 1) / n),
        d = hash(j * 7 + i * 3 + u0)
      if (d < broken((a + b) / 2) || (clear && !clear((a + b) / 2, (q0 + q1) / 2))) continue
      const c = L.shade(
          L.ink(CONCRETE[Math.floor(hash(j + i * 13 + u0) * 5)]),
          tone * (0.9 + 0.16 * hash(j * 3 + i))
        ),
        h = 0.055 + 0.012 * hash(i * 5 + j)
      k.quad(
        at(r, a + gap, q0 + gap, h),
        at(r, a + gap, q1 - gap, h),
        at(r, b - gap, q1 - gap, h),
        at(r, b - gap, q0 + gap, h),
        c,
        L.STONE
      )
      if (!i)
        k.quad(
          at(r, b, q0, -deep),
          at(r, a, q0, -deep),
          at(r, a, q0, h),
          at(r, b, q0, h),
          c,
          L.STONE,
          undefined,
          undefined,
          0.45,
          0.8
        )
      if (i === n - 1)
        k.quad(
          at(r, a, q1, -deep),
          at(r, b, q1, -deep),
          at(r, b, q1, h),
          at(r, a, q1, h),
          c,
          L.STONE,
          undefined,
          undefined,
          0.45,
          0.8
        )
    }
  }
}
// A runway lamp, flush with the ground so that nobody rolls through a post. It burns while somebody flies
const post = (k, P, x, y, z, col, delay, L, size = 3.1, h = 0.1) => {
  k.box([x, y + h / 2 - 0.6, z], [0.62, h + 1.2, 0.62], P.dark, L.STEEL)
  k.box([x, y + h + 0.03, z], [0.36, 0.08, 0.36], col, L.PLATE)
  k.lamp([x, y + h + 0.3, z], col, size, [-1, delay])
}

export function catapult(k, o, P, L) {
  const c = o.course,
    r = find(o, 'base')
  if (!r) return
  k.M = new T.Matrix4()
  const base0 = k.base,
    end = r.gaps[0][0],
    from = 118
  const free = (u, q) => {
    r.point(u, q, p)
    const m = c.project(p.x, p.z, r.s(u))
    return Math.abs(m.side) > c.road.half(m.s) + 0.5
  }
  // ---- the apron
  slabs(k, r, 64, from, () => 5.4, 4, L, { broken: (u) => 0.5 * (1 - clamp((u - 64) / 14)), clear: free })
  // ---- the rail
  const S = [
    [-5.1, -1.5],
    [-5.1, 0.75],
    [-4.35, 0.75],
    [-3.95, 0.05],
    [-1.62, 0.05],
    [-1.1, 0.075],
    [-0.42, 0.05],
    [0.42, 0.05],
    [1.1, 0.075],
    [1.62, 0.05],
    [3.95, 0.05],
    [4.35, 0.75],
    [5.1, 0.75],
    [5.1, -1.5],
    [-5.1, -1.5],
  ]
  const FLOOR = [0x80868c, 0x8b9197, 0x757b81],
    rise = (u) => clamp((u - from) / 8)
  const flare = (u) => Math.max(0, Math.min(r.wide(u, -1), r.wide(u, 1)) + 1.75 - 4.35) // its walls begin as a funnel, as wide as a kart with its body gets there, and close up to the rail
  sweep(
    k,
    r,
    from,
    end,
    3,
    (u) =>
      S.map(([q, h]) => [
        Math.abs(q) > 3.9 ? q + Math.sign(q) * flare(u) : q,
        h > 0.1 ? lerp(0.05, h, rise(u)) : h,
      ]),
    (i, u, j) => {
      if (i === 0 || i === 12) return [P.alt, L.PLATE]
      if (i === 1 || i === 11) return u > end - 26 ? [0xffffff, L.HAZARD] : [P.main, L.STEEL]
      if (i === 2 || i === 10) return [0x4e565e, L.PLATE]
      if (i === 4 || i === 8) return [0xdfe4e6, L.STEEL, 1.25] // where the wheels run: bright from use
      if (i === 6) return [0x17191d, L.STEEL]
      if (i === 13) return [0x2a2d33, L.STEEL]
      return u > end - 7 ? [0xffffff, L.HAZARD] : [FLOOR[j % 3], L.PLATE]
    }
  )
  // The line of light in its middle: longer and longer pieces, the last one runs over the lip
  for (let u = from + 4, i = 0; u < end - 0.6; u += 4.2, i++) {
    const l = lerp(1.4, 3.4, i / 30)
    k.quad(
      at(r, u, -0.13, 0.085),
      at(r, u, 0.13, 0.085),
      at(r, Math.min(end - 0.1, u + l), 0.13, 0.085),
      at(r, Math.min(end - 0.1, u + l), -0.13, 0.085),
      P.hot,
      L.GLOW
    )
  }
  for (let u = from + 9, i = 0; u < end - 2; u += 6.2, i++)
    for (const q of [-1, 1]) {
      r.point(u, q * (5.35 + flare(u)), p)
      const a = p.a,
        x = p.x,
        y = p.y,
        z = p.z
      k.base = y - 4
      k.at([x, y + TOP + 0.35, z], [0, -a, 0], () => {
        k.box([0, 0, 0], [0.95, 1.5, 2.7], i & 1 ? P.alt : 0x59636c, L.MACHINE)
        k.box([-q * 0.1, 0.86, 0], [0.7, 0.22, 1.9], P.main, L.PLATE)
      })
      if (i % 2 === 0) k.lamp([x, y + TOP + 1.45, z], P.hot, 1.5)
    }
  // ---- what carries it
  const foot = (u, q) => {
    r.point(u, q, p)
    return [p.x, c.ground(p.x, p.z), p.z]
  }
  let last = null
  for (let u = 150; u < end + 0.5; u += (end - 1.2 - 150) / 8) {
    const a = [-1, 1].map((q) => at(r, u, q * 4.5, -1.4)),
      h = a.map((v, i) => v[1] - foot(u, (i ? 1 : -1) * 4.5)[1]),
      row = { a, b: [], h: (h[0] + h[1]) / 2 }
    k.base = foot(u, 0)[1]
    if (row.h < 0.6) continue
    for (const i of [0, 1]) {
      const g = foot(u, (i ? 1 : -1) * (4.5 + Math.max(0, h[i]) * 0.2))
      row.b.push([g[0], g[1] - 1.2, g[2]])
      k.beam(row.b[i], a[i], 0.95, P.steel, { w2: 0.7 })
      k.box([g[0], g[1] - 0.2, g[2]], [2.1, 1.6, 2.1], 0x8a8178, L.STONE)
    }
    k.beam(a[0], a[1], 0.6, P.steel)
    if (row.h > 4) {
      const m = (t) => [0, 1].map((i) => row.a[i].map((v, n) => lerp(row.b[i][n], v, t)))
      for (const [t, w] of row.h > 9
        ? [
            [0.1, 0.52],
            [0.52, 0.98],
          ]
        : [[0.1, 0.98]]) {
        const A = m(t),
          B = m(w)
        k.beam(A[0], B[1], 0.34, P.steel)
        k.beam(A[1], B[0], 0.34, P.steel)
        k.beam(A[0], A[1], 0.4, P.steel)
      }
    }
    if (last && row.h > 3)
      for (const i of [0, 1]) {
        k.beam(
          last.a[i],
          row.b[i].map((v, n) => lerp(v, row.a[i][n], 0.12)),
          0.36,
          P.steel
        )
        k.beam(
          last.b[i].map((v, n) => lerp(v, last.a[i][n], 0.12)),
          row.a[i],
          0.36,
          P.steel
        )
      }
    last = row
  }
  // ---- its lip
  r.point(end - 0.45, 0, p)
  k.base = p.y - 8
  k.at([p.x, p.y + TOP - 0.75, p.z], [0, -p.a, 0], () => {
    k.box([0, 0, 0], [10.6, 1.5, 0.9], 0xffffff, L.HAZARD)
    for (const q of [-1, 1]) {
      k.box([q * 5.5, 1.35, 0.1], [0.7, 2.6, 0.9], P.alt, L.MACHINE)
      k.lamp([q * 5.5, 2.95, 0.1], 0xffffff, 4.2)
      k.lamp([q * 5.5, 0.2, -0.6], P.beacon, 2.2, [0.8, q * 0.25])
    }
  })
  k.light(at(r, end - 6, 0, 3), P.lamp, 16, 0.8)
  // ---- two masts where the slabs begin: by their light one sees from the bend where it goes
  for (const [u, q] of [
    [88, -10.5],
    [101, 8.8],
  ]) {
    r.point(u, q, p)
    const x = p.x,
      z = p.z,
      g = c.ground(x, z),
      a = p.a
    k.base = g
    if (o.road(x - k.M.elements[12], z) < 10.5) continue
    k.mast([x, g - 1, z], 2.5, 1.1, 15, 4, P.steel, 0.2)
    k.at([x, g + 15.3, z], [0, -a, 0], () => {
      k.box([0, 0, 0], [3.4, 1.7, 0.8], P.dark, L.STEEL)
      for (const s of [-1, 0, 1]) k.box([s * 1.05, 0, 0.44], [0.8, 1.1, 0.1], 0xfff0d0, L.GLOW)
      for (const s of [-1, 1]) k.lamp([s * 0.8, 0, 0.7], 0xffe2b0, 3)
    })
    k.light([x - Math.sin(a) * 5, g + 8, z + Math.cos(a) * 5], 0xffe0b0, 20, 1, 0, 15)
  }
  k.base = base0
}
export function landing(k, o, P, L) {
  const c = o.course,
    b = find(o, 'base'),
    near = find(o, 'near'),
    far = find(o, 'far'),
    outer = find(o, 'outer')
  if (!b || !near || !far) return
  k.M = new T.Matrix4()
  const base0 = k.base,
    WHITE = 0xf4f1e8,
    AMBER = 0xffa21c,
    BLUE = 0x3f8cff,
    PAINT = 0xd9d6cc
  const paint = (r, u0, u1, q0, q1, col = PAINT, layer = L.STONE, h = 0.078) => {
    const n = Math.max(1, Math.round((u1 - u0) / 5))
    for (let i = 0; i < n; i++) {
      const u = lerp(u0, u1, i / n),
        v = lerp(u0, u1, (i + 1) / n)
      k.quad(at(r, u, q0, h), at(r, u, q1, h), at(r, v, q1, h), at(r, v, q0, h), col, layer)
    }
  }
  // ---- the strip
  {
    const u0 = b.gaps[0][1] + 0.05,
      u1 = 538,
      W = (u) => Math.min(b.wide(u, -1), b.wide(u, 1)) + WHEELS
    b.point(u0 + 10, 0, p)
    k.base = p.y - 3.5
    slabs(k, b, u0, u1, W, 4, L, { tone: 0.92, broken: (u) => 0.6 * clamp((u - 526) / 12), deep: 1.8 })
    const w = W(u0 + 2),
      A = at(b, u0, -w, -2.6),
      B = at(b, u0, w, -2.6)
    k.quad(A, B, at(b, u0, w, 0.06), at(b, u0, -w, 0.06), 0xffffff, L.HAZARD)
    for (let i = 0; i < 10; i++) {
      const q = (i - 4.5) * 1.36
      paint(b, u0 + 1.6, u0 + 11, q - 0.42, q + 0.42)
    }
    for (let u = u0 + 15; u < u1 - 5; u += 7.5) paint(b, u, u + 3.4, -0.2, 0.2)
    for (const q of [-1, 1]) paint(b, u0 + 1, u1 - 10, q * (w - 1.05) - 0.14, q * (w - 1.05) + 0.14)
    for (let u = u0 + 0.8, i = 0; u < 570; u += 5.2, i++)
      for (const q of [-1, 1]) {
        const e = at(b, u, q * (b.wide(u, q) + WHEELS + 0.75), 0),
          m = c.project(e[0], e[2])
        if (
          Math.abs(m.side) < c.road.half(m.s) + 1 ||
          c.road.routes.list.some((t) => {
            if (t === b || t.d.wild || !t.inbox(e[0], e[2])) return false
            t.find(e[0], e[2])
            return t.u >= 0 && t.u <= t.long && Math.abs(t.q) < t.wide(t.u, t.q || 1) + 1.6
          })
        )
          continue
        post(
          k,
          P,
          e[0],
          Math.max(e[1] - 0.6, c.ground(e[0], e[2]) + 0.2),
          e[2],
          WHITE,
          0.15 + i * 0.05,
          L,
          3.3
        )
      }
  }
  // ---- the round field: plates in the dust round the place where one comes down
  {
    const m = near.point(near.d.goal[0] * near.long, near.d.goal[1], {}),
      y = (x, z) => c.ground(x, z) + TOP,
      over = (x, z, d) => {
        b.find(x, z)
        return b.u > b.gaps[0][1] - 3 && Math.abs(b.q) < b.wide(b.u, b.q || 1) + WHEELS + d
      }
    k.base = y(m.x, m.z) - 3
    const N = 22,
      R0 = 6.6,
      R1 = 8.7
    for (let i = 0; i < N; i++) {
      const f = (a, R) => {
          const x = m.x + Math.sin(a) * R,
            z = m.z + Math.cos(a) * R
          return [x, y(x, z) + 0.09, z]
        },
        a = (i / N) * TAU + 0.02,
        e = ((i + 1) / N) * TAU - 0.02,
        q = f((a + e) / 2, (R0 + R1) / 2)
      if (hash(i + 3) < 0.12 || over(q[0], q[2], 1.4)) continue
      k.quad(
        f(a, R0),
        f(a, R1),
        f(e, R1),
        f(e, R0),
        L.shade(L.ink(i % 2 ? PAINT : 0x7b7977), 0.9 + 0.2 * hash(i)),
        L.STONE
      )
    }
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * TAU,
        x = m.x + Math.sin(a) * 10,
        z = m.z + Math.cos(a) * 10
      if (over(x, z, 0.6)) continue
      post(k, P, x, y(x, z), z, BLUE, 0.05 + (i % 7) * 0.07, L, 3.6)
    }
  }
  // ---- the haul road
  {
    const W = (u) => Math.min(far.wide(u, -1), far.wide(u, 1)) + WHEELS,
      f = (u, q) => {
        const e = at(far, u, q * W(u), 0)
        return c.ground(e[0], e[2])
      }
    far.point(4, 0, p)
    k.base = p.y - 4
    slabs(k, far, 0.05, 72, W, 2, L, { tone: 0.74, deep: 0.4, broken: (u) => 0.6 * clamp((u - 54) / 18) })
    // its retaining walls, as high as the land lies lower
    for (let u = 0; u < 52; u += 4)
      for (const q of [-1, 1]) {
        const a = q < 0 ? u + 4 : u,
          e = q < 0 ? u : u + 4,
          A = at(far, a, q * (W(a) + 0.02), 0),
          B = at(far, e, q * (W(e) + 0.02), 0),
          lo = (v) => [v[0], c.ground(v[0], v[2]) - 1.4, v[2]]
        k.quad(lo(A), lo(B), B, A, 0x77736e, L.STONE, undefined, undefined, 0.55, 1)
        if (u % 8 === 0 && A[1] - f(u, q) > 1.2) {
          const e = at(far, u + 0.6, q * (W(u) + 0.35), 0)
          k.beam([e[0], c.ground(e[0], e[2]) - 1, e[2]], [e[0], e[1] - 0.2, e[2]], 0.8, 0x6d6963, {
            layer: L.STONE,
            h: 1,
          })
        }
      }
    const w = W(0),
      A = at(far, 0, -w, -1.5),
      B = at(far, 0, w, -1.5),
      lo = (v) => [v[0], c.ground(v[0], v[2]) - 1.6, v[2]]
    k.quad(A, B, at(far, 0, w, 0.07), at(far, 0, -w, 0.07), 0xffffff, L.HAZARD)
    k.quad(lo(A), lo(B), B, A, 0x86827c, L.STONE, undefined, undefined, 0.6, 1)
    for (let u = 0.6, i = 0; u < 104; u += 5.4, i++) {
      const e = at(far, u, -(W(u) + 0.55), 0)
      k.base = e[1] - 4
      post(k, P, e[0], e[1], e[2], AMBER, 0.3 + i * 0.05, L, 3.5)
    }
    // The rest of the old rail, set into the haul road: the same magnets, the same line of light. Who comes down here is taken along once more (haul, callisto-book.js)
    const h = far.long,
      r0 = h * 0.19,
      r1 = h * 0.57
    for (const q of [-1, 1])
      for (let u = r0; u < r1; u += 3) {
        const v = Math.min(r1, u + 3)
        k.quad(
          at(far, u, q * 1.36 - 0.26, 0.1),
          at(far, u, q * 1.36 + 0.26, 0.1),
          at(far, v, q * 1.36 + 0.26, 0.1),
          at(far, v, q * 1.36 - 0.26, 0.1),
          0xdfe4e6,
          L.STEEL,
          undefined,
          undefined,
          1.2,
          1.2
        )
      }
    for (let u = r0 + 1, i = 0; u < r1 - 0.6; u += 4.2, i++) {
      const l = lerp(3.4, 1.4, (u - r0) / (r1 - r0))
      k.quad(
        at(far, u, -0.13, 0.11),
        at(far, u, 0.13, 0.11),
        at(far, Math.min(r1, u + l), 0.13, 0.11),
        at(far, Math.min(r1, u + l), -0.13, 0.11),
        P.hot,
        L.GLOW
      )
    }
    for (let u = r0 + 2, i = 0; u < r1 - 1; u += 6.2, i++)
      for (const q of [-1, 1]) {
        far.point(u, q * (W(u) + 0.85), p)
        if (q < 0 && outer) {
          outer.find(p.x, p.z)
          if (outer.u > 0 && outer.u < outer.long && Math.abs(outer.q) < outer.wide(outer.u, 1) + 2.1)
            continue
        } // none where the slope outside comes in
        const a = p.a,
          x = p.x,
          y = p.y,
          z = p.z
        k.base = y - 4
        k.at([x, y + TOP + 0.35, z], [0, -a, 0], () => {
          k.box([0, 0, 0], [0.95, 1.5, 2.7], i & 1 ? P.alt : 0x59636c, L.MACHINE)
          k.box([-q * 0.1, 0.86, 0], [0.7, 0.22, 1.9], P.main, L.PLATE)
        })
        if (i % 2 === 0) k.lamp([x, y + TOP + 1.45, z], P.hot, 1.5)
      }
  }
  k.base = base0
}
