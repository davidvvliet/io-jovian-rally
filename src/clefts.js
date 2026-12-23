// Breaks in the crust that a road has to deal with. Their shape comes from course.road.gap (roads.js), and their
// walls are written into the scenery mesh of the moon, so they share its texture, its light and its draw call.
//   cleft(block,crust,course)  Ganymede: a passage between two scarps, with slabs of ice wedged across it
//   basin(env,outcrop)   Callisto: the terraced wall and the central peak of the crater the road runs through
//   gapShape(course)       the outline, for whoever needs it: walls, ground cover and terrain
//   crevasse(ice,course)   Europa: an open crack across the road, and the ice slab that carries the road over it
import { clamp, lerp, random, TAU } from './mesh.js'
import { BOWL } from './course.js'
const ease = (x) => {
    x = clamp(x)
    return x * x * (3 - 2 * x)
  },
  hash = (n) => {
    n = Math.sin(n * 127.1 + 3.7) * 43758.5453
    return n - Math.floor(n)
  }
export function gapShape(course) {
  const g = course.road.gap
  if (!g) return null
  // v runs along the crack and equals the side of the road near it, u along the road. Lips break in straight stretches.
  const o = course.at(g.s),
    U = [Math.sin(o.a), -Math.cos(o.a)],
    V = [Math.cos(o.a), Math.sin(o.a)],
    step = 3.4
  const rough = (v, k) => {
    const f = v / step + 500,
      i = Math.floor(f)
    return lerp(hash(i + k * 91), hash(i + 1 + k * 91), f - i)
  }
  const wide = (v) => g.half * Math.sqrt(Math.max(0, 1 - (v / (v < 0 ? g.left : g.right)) ** 2))
  const lip = (v, q) =>
    -g.slant * v +
    3 * Math.sin(v * 0.055 + 1) * clamp(Math.abs(v) / 30) +
    q * wide(v) * (0.86 + 0.32 * rough(v, q + 2))
  const spot = (u, v) => [o.x + U[0] * u + V[0] * v, o.z + U[1] * u + V[1] * v]
  return {
    g,
    step,
    wide,
    lip,
    spot,
    // Is (x,z) within m metres of the opening?
    near(x, z, m) {
      const u = (x - o.x) * U[0] + (z - o.z) * U[1],
        v = (x - o.x) * V[0] + (z - o.z) * V[1]
      return v > -g.left - m * 0.4 && v < g.right + m * 0.4 && u < lip(v, 1) + m && u > lip(v, -1) - m
    },
  }
}
export function crevasse(ice, course) {
  const shape = gapShape(course)
  if (!shape) return
  const { g, step, lip, spot } = shape,
    road = course.road,
    rows = []
  // Walls: beds of ice that step inwards, bright at the lip and dark blue below
  const beds = [
    [0.12, 0, 1],
    [-1.3, 0.02, 0.95],
    [-3.6, 0.06, 0.66],
    [-6.6, 0.12, 0.4],
    [-11, 0.22, 0.24],
    [-18, 0.4, 0.12],
    [-g.deep, 0.6, 0.05],
  ]
  for (let v = -g.left; v <= g.right + 0.1; v += step)
    rows.push(
      [-1, 1].map((q) => {
        const mid = (lip(v, 1) + lip(v, -1)) / 2,
          w = lip(v, q) - mid,
          k = clamp((shape.wide(v) / g.half) * 1.25),
          n = Math.round(v / step)
        return beds.map(([y, i, e], j) => {
          const jut = j > 1 ? (hash(Math.floor(n / 2) * 7 + j * 13 + q) - 0.5) * 0.2 : 0,
            [x, z] = spot(mid + w * (1 - i - jut), v),
            [X, Z] = spot(lip(v, q), v)
          return [
            x,
            course.ground(X, Z) + (y < 0 ? y * (0.25 + 0.75 * k) : y),
            z,
            v,
            -y,
            e,
            j === 3 ? 0.5 : 0.1,
            j ? -y * 0.55 : 0,
          ]
        })
      })
    )
  for (let i = 1; i < rows.length; i++) {
    for (const q of [0, 1])
      for (let j = 1; j < beds.length; j++) {
        const a = rows[i - 1][q],
          b = rows[i][q],
          l = [a[j - 1], a[j], b[j], b[j - 1]],
          t = 0.12 + 0.5 * hash(j * 5 + q) * (j < 4 ? 1 : 0.4)
        ice.face(q ? l : l.reverse(), t, j === 1 ? 0.2 : 1)
      }
    const n = beds.length - 1,
      a = rows[i - 1],
      b = rows[i]
    ice.face([a[0][n], b[0][n], b[1][n], a[1][n]], 0, 1)
  }
  // On the open side the far lip was thrown up: a dark broken face over the snow, so a driver sees the crack long
  // before the bridge. It starts clear of the road and dies out with the crack.
  let last = null
  for (let v = -g.left + 1; v < -road.limit(g.s, -1) - 3; v += step * 0.8) {
    const [x0, z0] = spot(lip(v, 1), v),
      d = course.project(x0, z0, g.s).d - road.limit(g.s, -1),
      n = Math.floor(v / 6)
    const H =
        g.lift *
        ease((d - 4) / 8) *
        ease((v + g.left) / 24) *
        (0.55 + 0.6 * hash(n * 3.7)) *
        (0.94 + 0.12 * hash(v)),
      col = []
    // From the snow behind over the crest and down the face: metres back, height, light, snow
    for (const [b, y, e] of [
      [15, -0.03, 1],
      [7, 0.55, 1],
      [2.2, 0.93, 1],
      [0, 1, 0.95],
      [-0.5, 0.72, 0.62],
      [0.1, 0.68, 0.42],
      [-0.35, 0.36, 0.5],
      [0.25, 0.32, 0.3],
      [0, -0.03, 0.34],
    ]) {
      const [x, z] = spot(lip(v, 1) + b + (b ? hash(v + y) * 0.5 : 0), v)
      col.push([
        x,
        course.ground(x, z) + (y < 0 ? -0.25 : H * y),
        z,
        v + b,
        H * (1 - y),
        e,
        y > 0.3 && y < 0.9 ? 0.35 : 0,
        y === 1 ? 0 : 3,
      ])
    }
    if (last)
      for (let j = 1; j < col.length; j++)
        ice.face(
          [last[j - 1], last[j], col[j], col[j - 1]],
          j < 4 ? 0.7 : 0.1 + 0.3 * hash(n + j * 5),
          j < 4 ? 0 : 1
        )
    last = col
  }
  // The slab under the road: an arch, thick where it leaves the walls
  const wide = (s, q) => road.routes?.rim(s, q) ?? road.limit(s, q),
    bare = (q) => !!road.routes?.loam(g.s, q)
  const h = course.size,
    j0 = Math.floor((g.s - g.span) / h),
    j1 = Math.ceil((g.s + g.span) / h),
    P = (s, o, y) => {
      const p = course.at(s, o)
      return [p.x, p.y + y, p.z]
    }
  // Its polished top. The light falls off to the rims, where the ice is thickest.
  for (let j = j0; j < j1; j++)
    for (let i = 0; i < 6; i++) {
      const s = j * h,
        t = s + h,
        V = (s, k) => {
          const o = lerp(-wide(s, -1) - 0.7, wide(s, 1) + (bare(1) ? 1.2 : 0.7), k / 6)
          return [...P(s, o, 0.03), s * 0.8, o * 0.8, 1.08 - 0.05 * Math.abs(k - 3), 0, 9]
        }
      ice.face([V(s, i), V(s, i + 1), V(t, i + 1), V(t, i)], 0.42 + 0.1 * Math.sin(j * 0.9 + i), 1)
    }
  const thick = (s) => 1.5 + 4.6 * Math.abs((s - g.s) / g.span) ** 2.4 + 0.35 * Math.sin(s * 1.9),
    edge = (s, q) => q * (wide(s, q) + 1.25)
  const vert = (s, o, y, d, e, r) => [...P(s, o, y), s, d, e, 0.1, r]
  for (let j = j0; j < j1; j++) {
    const s = j * h,
      t = s + h,
      T = [thick(s), thick(t)]
    for (const q of [-1, 1]) {
      const a = edge(s, q),
        b = edge(t, q),
        put = (l) => ice.face(q > 0 ? l : l.reverse(), 0.34 + 0.2 * hash(j), 1)
      put([
        vert(s, a - q * 0.2, -T[0] * 0.55, T[0] * 0.55, 0.8, 1.5),
        vert(t, b - q * 0.2, -T[1] * 0.55, T[1] * 0.55, 0.8, 1.5),
        vert(t, b, 0.05, 0, 1, 0),
        vert(s, a, 0.05, 0, 1, 0),
      ])
      put([
        vert(s, a - q * 1.3, -T[0], T[0], 0.45, 3),
        vert(t, b - q * 1.3, -T[1], T[1], 0.45, 3),
        vert(t, b - q * 0.2, -T[1] * 0.55, T[1] * 0.55, 0.8, 2),
        vert(s, a - q * 0.2, -T[0] * 0.55, T[0] * 0.55, 0.8, 2),
      ])
      // Kerb of sawn ice blocks. It is what a kart leans against.
      const c = s + 0.12,
        d = t - 0.12,
        y = 0.36 + 0.14 * hash(j * 3 + q),
        i0 = edge(c, q) - q * 0.62,
        i1 = edge(d, q) - q * 0.62,
        o0 = edge(c, q),
        o1 = edge(d, q)
      const B = (s, o, y, e) => [...P(s, o, y), s * 2, o + y, e, 0, 9]
      if (!bare(q)) {
        put([B(c, o0, 0, 0.9), B(d, o1, 0, 0.9), B(d, o1, y, 1), B(c, o0, y, 1)])
        put([B(d, i1, 0, 0.6), B(c, i0, 0, 0.6), B(c, i0, y, 1), B(d, i1, y, 1)])
        put([B(c, i0, y, 1), B(c, o0, y, 1), B(d, o1, y, 1), B(d, i1, y, 1)])
        put([B(c, i0, 0, 0.6), B(c, o0, 0, 0.6), B(c, o0, y, 0.9), B(c, i0, y, 0.9)])
      }
      for (let n = 0; n < 2; n++) {
        // icicles
        const u = s + (h * (n + hash(j * 7 + n + q))) / 2,
          l = 0.5 + 1.9 * hash(j * 11 + n * 3 + q) ** 2,
          o = edge(u, q) - q * (0.25 + 0.8 * hash(j + n)),
          m = -thick(u) * 0.62
        ice.face(
          [vert(u - 0.16, o, m, 0, 0.8, 0), vert(u, o, m - l, l, 1, 0), vert(u + 0.16, o, m, 0, 0.8, 0)],
          0.8,
          1
        )
      }
    }
    ice.face(
      [
        vert(s, edge(s, -1) + 1.3, -T[0], 0, 0.4, 9),
        vert(t, edge(t, -1) + 1.3, -T[1], 0, 0.4, 9),
        vert(t, edge(t, 1) - 1.3, -T[1], 8, 0.4, 9),
        vert(s, edge(s, 1) - 1.3, -T[0], 8, 0.4, 9),
      ],
      0.2,
      1
    )
  }
}

// The walls are ordinary fault blocks (ganymede.js) that follow the road instead of a straight line. They stand
// steeper and closer than the rest, and little sky reaches their feet.
export function cleft(block, crust, course) {
  const g = course.road.cleft
  if (!g) return
  const road = course.road
  crust.lamps = g.lamps.flatMap((s) =>
    [-1, 1].map((q) => {
      const p = course.at(s, q * road.limit(s, q))
      return [p.x, p.y + 2, p.z]
    })
  )
  g.walls.forEach(([q, a, z, H], i) => {
    const m = (a + z) / 2,
      p = course.at(m)
    block(p.x, p.z, p.a, q, z - a, H, {
      group: 2e4 + i,
      steps: 3,
      old: 0.3,
      back: 1.6,
      ends: 0.5,
      loose: false,
      reach: 7,
      lean: 0.42,
      foot: 0.4,
      deep: 0.7,
      path: (u, v) => {
        const s = m + u,
          w = course.at(s, q * (road.limit(s, q) + 2.3 + v))
        return [w.x, w.z]
      },
    })
  })
  crust.lamps = null
  // Slabs that slid down from the crest and stuck: broken beams of ice in four pieces, each a little out of line.
  const cut = [
    [-1, 0.05],
    [-0.86, 0.94],
    [0.34, 1.12],
    [1, 0.62],
    [0.8, -0.08],
    [-0.3, -0.2],
  ] // cross-section: along the road, up
  for (const [i, [s, y0, lean, T]] of g.slabs.entries()) {
    const o = course.at(s),
      U = [Math.sin(o.a + lean), -Math.cos(o.a + lean)],
      V = [Math.cos(o.a + lean), Math.sin(o.a + lean)]
    crust.key = [-U[0] * 0.76, 0.65, -U[1] * 0.76, i < 2 ? 1 : 0] // light on the front and the top of the first two, so the bridge shows from afar
    const breaks = [-18, -7.5 + 3 * hash(s), 1 + 3 * hash(s + 1), 9.5 + 2 * hash(s + 2), 17]
    for (let i = 0; i < 4; i++) {
      const dx = (hash(s + i * 7) - 0.5) * 1.3,
        dy = (hash(s + i * 5 + 3) - 0.5) * 1.1,
        k = 0.88 + 0.3 * hash(s + i * 3 + 9),
        tip = (hash(s + i * 11) - 0.5) * 0.13
      const at = (v, j) => {
        const [w0, h0] = cut[j],
          w = (w0 * T * k + dx) * (1 + 0.12 * (hash(i * 13 + j * 3 + s) - 0.5)),
          h = h0 * T * 1.15 * k + dy + (v - breaks[i]) * tip + v * lean * 0.35
        return [
          o.x + U[0] * w + V[0] * v,
          o.y + y0 + h,
          o.z + U[1] * w + V[1] * v,
          v + s * 3,
          -h - w * 0.6,
          j < 1 || j > 3 ? 0.42 : 1,
          0.95,
          j === 1 || j === 2 ? 0.2 : h0 > 0.5 ? 1.6 : 4,
        ]
      }
      const A = cut.map((_, j) => at(breaks[i], j)),
        B = cut.map((_, j) => at(breaks[i + 1], j)),
        n = cut.length
      for (let j = 0; j < n; j++) {
        const m = (j + 1) % n
        crust.face(B[m], A[m], A[j], B[j])
      }
      for (const [E, f] of [
        [A, 1],
        [B, 0],
      ])
        for (let j = 1; j < n - 1; j++)
          f ? crust.face(E[0], E[j], E[j + 1]) : crust.face(E[0], E[j + 1], E[j])
    }
  }
  crust.key = null
}
// How much light reaches the road in the cleft: cold blue dusk, and a warm pool under every pair of lamps.
export function cleftShade(course) {
  const g = course.road.cleft
  if (!g) return null
  const a = Math.max(...g.walls.map((w) => w[1])) + 3,
    z = Math.min(...g.walls.map((w) => w[2])) - 3,
    L = course.len
  return (s, x) => {
    s = ((s % L) + L) % L
    if (s < a - 16 || s > z + 16) return null
    const k = ease((s - a + 16) / 22) * ease((z + 16 - s) / 22),
      e = Math.abs(x) / course.road.limit(s, x)
    let w = 0
    for (const l of g.lamps) w += Math.exp(-(((s - l) / 5) ** 2)) * (0.3 + 0.9 * e * e)
    return [lerp(1, 0.4 + 2.1 * w, k), lerp(1, 0.5 + 1.15 * w, k), lerp(1, 0.68 + 0.3 * w, k)]
  }
}

// The crater of Valhalla Basin. Rays from its middle: each starts to climb where the road and its rail end, and stops short of
// the next stretch of road. Where the road comes over the rim there is no room, and the wall runs out into a notch.
export function basin(env, outcrop) {
  const { course, ground, rock } = env,
    rnd = random(8123),
    R = (a, b) => a + (b - a) * rnd(),
    { x: X, z: Z } = BOWL,
    N = 132,
    first = rock.rgb.length
  const free = (x, z) => {
    const p = course.project(x, z)
    return p.d - Math.max(12, course.road.limit(p.s, p.side) + 2.6)
  }
  const rays = Array.from({ length: N }, (_, i) => {
    const a = (TAU * i) / N,
      u = Math.sin(a),
      v = Math.cos(a)
    let from = 0,
      to = 0
    // Clearance shrinks by a metre a metre at most (the limit eases in by less), so a wide gap can be crossed in bigger steps
    for (
      let d = 48, f;
      d < 94 && !to;
      d += from ? clamp(Math.floor(f * 0.6), 1, Math.max(1, from + 31 - d)) : 1
    ) {
      f = free(X + u * d, Z + v * d)
      if (!from) {
        if (f > 0) from = d
      } else if (f < 0 || d - from > 30) to = d
    }
    return { u, v, from, run: from ? (to || 94) - from : 0 }
  })
  // Room and height change gently from ray to ray
  const soft = (f, n) =>
    rays.map((_, i) => {
      let t = 0
      for (let k = -n; k <= n; k++) t += f(rays[(i + k + N) % N])
      return t / (2 * n + 1)
    })
  const run = rays.map((r, i) => Math.min(...[-1, 0, 1].map((k) => rays[(i + k + N) % N].run))),
    from = soft((r) => r.from || 60, 1)
  const tall = rays.map((_, i) => {
    let m = 1
    for (let k = -7; k <= 7; k++) if (run[(i + k + N) % N] < 9) m = Math.min(m, ease((Math.abs(k) - 1) / 6))
    return m
  })
  // Scree, then stepped cliffs with ledges, and a rim of bared ice, bright as in real pictures of Callisto
  const cut = [
    [0, -0.08, 0x554739],
    [0.05, 0.05, 0x6d6054],
    [0.13, 0.12, 0x5b4f47],
    [0.15, 0.25, 0xa79783],
    [0.2, 0.27, 0x4e4948],
    [0.215, 0.41, 0x847970],
    [0.225, 0.44, 0xd3c8b6],
    [0.3, 0.46, 0x4a4644],
    [0.32, 0.62, 0x8f857a],
    [0.33, 0.66, 0xd9d1c2],
    [0.4, 0.68, 0x48403c],
    [0.42, 0.83, 0x9a8f84],
    [0.43, 0.87, 0xdfe6ee],
    [0.455, 1, 0xf4f8ff],
    [0.52, 1.02, 0xdfe8f2],
    [0.63, 0.84, 0x8d8882],
    [0.82, 0.42, 0x655f58],
    [1, -0.12, 0x4d463f],
  ]
  const H = rays.map(
      (_, i) =>
        (23 +
          3.4 * Math.sin(i * 0.31) +
          2.2 * Math.sin(i * 0.83 + 1) +
          2.6 * Math.max(0, Math.sin(i * 1.9)) +
          R(-1.2, 1.2)) *
        tall[i] *
        ease(run[i] / 20)
    ),
    tone = rays.map(() => R(0.78, 1.18))
  // Older rock that would stick out at the foot of the wall goes
  const P = rock.points,
    I = rock.indices,
    buried = (v) => {
      const x = P[v * 3] - X,
        z = P[v * 3 + 2] - Z,
        i = Math.round((Math.atan2(x, z) / TAU) * N + N) % N
      return (
        H[i] > 8 &&
        Math.hypot(x, z) < from[i] + 0.34 * Math.min(run[i], 30) &&
        Math.hypot(x, z) > 46 &&
        P[v * 3 + 1] < ground(X + x, Z + z) + H[i] * 0.6
      )
    }
  let kept = 0
  for (let k = 0; k < I.length; k += 3)
    if (!(buried(I[k]) || buried(I[k + 1]) || buried(I[k + 2]))) {
      I[kept++] = I[k]
      I[kept++] = I[k + 1]
      I[kept++] = I[k + 2]
    }
  I.length = kept
  let last = null
  for (const [t, h, c] of cut) {
    const row = rays.map(({ u, v }, i) => {
      const w = Math.min(run[i], 30),
        d = from[i] + (t + 0.016 * Math.sin(i * 1.7 + h * 9) + R(-0.006, 0.006)) * w
      if (!(H[i] > 0.8)) return
      const x = X + u * d,
        z = Z + v * d
      return [x, ground(x, z) - 0.5 + h * H[i], z, c, tone[i] * (t < 0.06 ? 0.7 : 1)]
    })
    if (last)
      for (let i = 0; i < N; i++) {
        const j = (i + 1) % N
        if (H[i] > 0.8 && H[j] > 0.8) rock.face(last[i], last[j], row[j], row[i])
      }
    last = row
  }
  // Rebound peak in the middle: layered rock, then a crown of clean ice
  const e = { ...env, rand: rnd }
  for (const [dx, dz, r, h, k] of [
    [0, 0, 14, 15, 'plain'],
    [8, -7, 8.5, 8.5, 'plain'],
    [-9, 5, 8, 7, 'plain'],
    [-4, -9, 6, 14, 'shard'],
    [5, 5, 5, 12, 'shard'],
    [1, -1, 6.5, 24, 'shard'],
    [12, 3, 3.4, 5, 'shard'],
    [-13, -3, 3.2, 4.6, 'shard'],
  ])
    outcrop(e, k, X + dx, Z + dz, r, h, k === 'shard' ? 6 : 11)
  return first
}
