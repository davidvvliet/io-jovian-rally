// Callisto's land: old dark dust, craters of every size upon each other, a few worn knobs, and the rings of Valhalla as low bright
// ridges one behind the other on the horizon. White is frost, and frost lasts only where the sun hardly reaches it: along the rims of
// craters and on slopes that look away from the sun, in broken rings and patches.
//   land(scene,c,edge,sites,surfaceMaterial)   a mesh round the course, a wall where the road runs inside a crater, one mesh out to the
//        horizon. Purely to look at: near the road and round every building the ground is exactly c.ground, where karts and landmarks stand
// Light is in the vertex colours: a low hard sun and no air, so shadows are long and nearly black. `frost` says how much ice is bare.
import * as T from 'three'
import { random, clamp, TAU } from './mesh.js'
import { BOWL } from './course.js'
import { split } from './great.js'
import { GREAT } from './callisto-book.js'
import { spires, nose, bowls } from './spires.js'
const { sin, cos, abs, min, max, hypot, exp, floor, ceil, sqrt, PI } = Math,
  ease = (a, b, x) => {
    x = clamp((x - a) / (b - a))
    return x * x * (3 - 2 * x)
  }
export const SUN = (() => {
  const v = [-0.305, 0.2, -0.943],
    l = hypot(...v)
  return v.map((x) => x / l)
})() // a little higher than it stands in the sky, or the land would be all shadow
const SOUTH = [
  [1822, 10],
  [1925, 14],
  [2050, 19],
  [2205, 26],
  [2390, 34],
  [2610, 45],
] // the same circles again behind the course: radius and height. From the ground one sees the first, from the throw of the catapult all of them in rows
const VAL = { x: 330, z: -1500, from: 560, to: 1260, gap: 78 } // Valhalla: its middle, far ahead of the start straight, its nearest and furthest ridge, and from one to the next
const BIG = [
  [-215, -250, 112],
  [322, -6, 104],
  [70, 318, 112],
  [-222, 92, 96],
  [345, -330, 120],
  [-60, -520, 130],
  [-420, -60, 130],
  [300, 330, 125],
  [-330, 360, 140],
  [560, 150, 150],
] // wide craters whose rims stand on the horizon
const VIEWS = [400, 470, 530, 590].map((s) => [s, 627, -52, 60]) // from this metre of the lap one sees the building at (metre, side): the land there and behind it stays low, this wide
// Smooth noise, -1 to 1, the same everywhere for the same place
const table = (() => {
  const r = random(5507)
  return Float32Array.from({ length: 4096 }, () => r() * 2 - 1)
})()
const noise = (x, z) => {
  const i = floor(x),
    j = floor(z),
    u = x - i,
    v = z - j,
    a = u * u * (3 - 2 * u),
    b = v * v * (3 - 2 * v),
    h = (p, q) => table[(p * 73 + q * 1361 + ((p * q) & 31) * 7) & 4095]
  return (h(i, j) * (1 - a) + h(i + 1, j) * a) * (1 - b) + (h(i, j + 1) * (1 - a) + h(i + 1, j + 1) * a) * b
}
export const rough = (x, z) => noise(x, z) * 0.6 + noise(x * 2.3 + 9, z * 2.3) * 0.4
function shapes(c) {
  const r = random(33071),
    { x: cx, z: cz } = c.center,
    B = 40,
    grid = new Map()
  const put = (x, z, R, kind, fresh) => {
    const o = { x, z, R, kind, fresh, p: r() * TAU, q: r() },
      reach = R * (kind ? 1 : 2.1)
    for (let i = floor((x - reach) / B); i <= floor((x + reach) / B); i++)
      for (let j = floor((z - reach) / B); j <= floor((z + reach) / B); j++) {
        const k = i * 4096 + j
        let l = grid.get(k)
        if (!l) grid.set(k, (l = []))
        l.push(o)
      }
    return o
  }
  const spread = (n, fn, to) => {
    for (let i = 0; i < n; i++) {
      const a = r() * TAU,
        d = sqrt(r()) * to
      fn(cx + cos(a) * d, cz + sin(a) * d)
    }
  }
  // Old and wide first, small and fresh last. Wide ones keep clear of each other, or none of them would look round
  const all = []
  for (const [x, z, R] of BIG) all.push(put(x, z, R, 0, 0.9))
  const crater = (R, fresh, gap) => (x, z) => {
    const o = R()
    if (
      o < 7 + max(0, hypot(x - cx, z - cz) - 270) * 0.13 ||
      all.some((q) => {
        const d = hypot(q.x - x, q.z - z)
        return d < (q.R + o) * gap && d > (q.R - o) * 0.75
      })
    )
      return
    all.push(put(x, z, o, 0, fresh()))
  }
  spread(
    150,
    crater(
      () => 34 + r() * 30,
      () => 0.4 + r() * 0.6,
      1.08
    ),
    900
  )
  spread(
    420,
    crater(
      () => 16 + r() * 14,
      () => 0.4 + r() * 0.6,
      1.05
    ),
    620
  )
  spread(
    700,
    crater(
      () => 7 + r() * 7,
      () => (r() < 0.6 ? 0.8 + r() * 0.2 : 0.35),
      0.95
    ),
    330
  )
  for (let k = 0; k < 5; k++) {
    const a = r() * TAU,
      d = 230 + sqrt(r()) * 300,
      X = cx + cos(a) * d,
      Z = cz + sin(a) * d
    for (let i = 0, n = 2 + floor(r() * 3); i < n; i++)
      put(X + (r() - 0.5) * 70, Z + (r() - 0.5) * 70, 14 + r() * r() * 18, 1, 0.6)
  } // knobs, few and in groups
  for (const [dx, dz, R, h] of [
    [0, 0, 24, 0.4],
    [15, -8, 15, 0.34],
    [-14, 9, 15, 0.32],
    [-9, -14, 11, 0.38],
    [10, 14, 11, 0.3],
  ])
    put(BOWL.x + dx, BOWL.z + dz, R, 1, 0.8).q = (h - 0.24) / 0.3
  return (x, z) => grid.get(floor(x / B) * 4096 + floor(z / B))
}
function relief(c, sites) {
  const S = shapes(c),
    n = c.nodes,
    N = n.length,
    out = { y: 0, rim: 0 }
  const road = (x, z) => {
    let b = 1e9
    for (let i = 0; i < N; i += 3) {
      const e = n[i].x - x,
        f = n[i].z - z,
        d = e * e + f * f
      if (d < b) b = d
    }
    return sqrt(b)
  }
  // The same for the ways round: on a lane, and where people come down on the ground as it is, the land is what the wheels feel
  const ways = (c.road.routes?.list ?? []).map((r) => ({ r, b: r.box }))
  const lane = (x, z) => {
    let e = 1e9
    for (const { r, b } of ways) {
      if (x < b[0] - 16 || x > b[1] + 16 || z < b[2] - 16 || z > b[3] + 16) continue
      r.find(x, z)
      const u = r.u
      if (u < -14 || u > r.long + 14 || (r.d.sky && r.hole(u))) continue
      e = min(e, max(abs(r.q) - r.wide(min(r.long, max(0, u)), r.q || 1), -u, u - r.long))
    }
    return e
  }
  const views = VIEWS.map(([s, t, o, w]) => {
    const p = c.at(s),
      q = c.at(t, o),
      l = hypot(q.x - p.x, q.z - p.z)
    return { x: p.x, z: p.z, u: (q.x - p.x) / l, v: (q.z - p.z) / l, l, w }
  })
  return (x, z) => {
    const away = road(x, z)
    let free = ease(17, 34, away)
    if (free) free *= ease(2, 14, lane(x, z))
    if (free)
      for (const q of sites) {
        free *= ease(q.r * 0.95, q.r * 1.4 + 6, hypot(q.x - x, q.z - z))
        if (!free) break
      }
    out.y = out.rim = 0
    if (!free) return out
    let y = 0,
      f = 0
    const l = S(x, z)
    if (l)
      for (const o of l) {
        const dx = x - o.x,
          dz = z - o.z,
          a = Math.atan2(dz, dx),
          R = o.R * (1 + 0.05 * sin(a * 3 + o.p) + 0.035 * sin(a * 5 + o.p * 2)),
          u = hypot(dx, dz) / R,
          wear = 0.45 + 0.55 * o.fresh
        if (o.kind) {
          if (u < 1) y += o.R * (0.24 + 0.3 * o.q) * (1 - u * u) ** 2 * (1 + 0.16 * sin(a * 2 + o.p) * u)
        } else if (u < 2.1) {
          const wide = o.R > 90,
            deep = min(13, o.R * 0.24) * wear,
            high = (wide ? 17 : min(8, o.R * 0.17)) * wear
          const bowl = u < 1 ? -deep * (1 - ease(wide ? 0.8 : 0.45, 0.98, u)) : 0,
            lip =
              u < 1
                ? ease(wide ? 0.82 : 0.62, 1, u)
                : exp(-(u - 1) * (wide ? 8 : 6)) * (1 - ease(1.5, 2.1, u))
          y += bowl + high * lip * (1 + 0.18 * sin(a * 4 + o.p) + 0.12 * sin(a * 9 + o.p * 3))
          f = max(f, o.fresh * ease(wide ? 0.91 : 0.84, 0.98, u) * (1 - ease(1.02, wide ? 1.06 : 1.12, u)))
        }
      }
    for (const q of views) {
      const s = (x - q.x) * q.u + (z - q.z) * q.v,
        o = abs((z - q.z) * q.u - (x - q.x) * q.v),
        low = ease(0, 40, s) * (1 - ease(1, 1.5, o / (q.w * (0.5 + (s / q.l) * 0.5))))
      if (y > 3) y += (3 + (y - 3) * 0.22 - y) * low
    }
    y += 1.1 * sin(x * 0.061 + z * 0.02) * cos(z * 0.053 - x * 0.017) + 0.5 * rough(x * 0.11, z * 0.11)
    out.y = y * free
    out.rim = f * ease(0.35, 1, free)
    return out
  }
}
function mesh(X, Z, Y, F, tris, uvs) {
  const n = X.length,
    pos = new Float32Array(n * 3),
    rgb = new Float32Array(n * 3),
    uv = new Float32Array(n * 2),
    nor = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    pos[i * 3] = X[i]
    pos[i * 3 + 1] = Y[i]
    pos[i * 3 + 2] = Z[i]
    uv[i * 2] = uvs ? uvs[i * 2] : X[i] / 14
    uv[i * 2 + 1] = uvs ? uvs[i * 2 + 1] : Z[i] / 14
  }
  for (let i = 0; i < tris.length; i += 3) {
    const a = tris[i] * 3,
      b = tris[i + 1] * 3,
      d = tris[i + 2] * 3,
      ux = pos[b] - pos[a],
      uy = pos[b + 1] - pos[a + 1],
      uz = pos[b + 2] - pos[a + 2],
      vx = pos[d] - pos[a],
      vy = pos[d + 1] - pos[a + 1],
      vz = pos[d + 2] - pos[a + 2],
      x = uy * vz - uz * vy,
      y = uz * vx - ux * vz,
      z = ux * vy - uy * vx
    for (const k of [a, b, d]) {
      nor[k] += x
      nor[k + 1] += y
      nor[k + 2] += z
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(pos, 3))
  g.setAttribute('uv', new T.BufferAttribute(uv, 2))
  const W = new Float32Array(n * 2)
  for (let i = 0; i < n; i++) W[i * 2] = F[i]
  g.setAttribute('frost', new T.BufferAttribute(W, 2))
  g.setIndex(tris)
  return { g, nor, rgb, pos, F, W }
}
// Lines of the grid along one axis: close together where the course is, further and further apart outside
function lines(middle, half, step, to) {
  const l = [0]
  for (let d = step, s = step; ;) {
    l.push(d)
    l.unshift(-d)
    if (d >= to) break
    if (d > half) s *= 1.09
    d += s
  }
  return Float32Array.from(l, (v) => v + middle)
}
// Ponds of deep dust, smooth and without craters, as Galileo saw it lie in the low places: 0 none, 1 deep. There it brakes (callisto-book.js), and so one sees where
// own: those that only exist from the strike on. They lie inside of what the road counts as its own, the others keep off its shoulder
export function ponds(c, own = false) {
  const list = (c.road.routes?.list ?? []).filter(
    (r) => r.d.drag && r.d.kind === 'catch' && !r.d.own === !own
  )
  // The paint is the brake itself: what slows a kart at 32 m/s is deep dust. The shore wanders, but only outwards, so nobody is braked by ground that looks firm (firm.mjs)
  return (x, z) => {
    let d = 0,
      w = 0,
      m = 0,
      asked = false
    for (const r of list) {
      if (x < r.box[0] - 12 || x > r.box[1] + 12 || z < r.box[2] - 12 || z > r.box[3] + 12) continue
      r.find(x, z)
      const u = r.u,
        q = abs(r.q)
      if (u < -16 || u > r.long + 1) continue
      if (!asked) {
        asked = true
        w = max(0, rough(x * 0.045 + 3, z * 0.045) + 0.3)
        m = max(0, rough(x * 0.13, z * 0.13 + 7) + 0.3)
      }
      // Wide gentle shores, wider than the mesh is coarse: the shader frays them (paint/tail.js)
      const out = 3 + 6 * w + 2 * m,
        U = clamp(u, 0, r.long) / r.long,
        g = r.q < 0 ? -1 : 1,
        h = r.half(U * r.long),
        brake = 16 * (r.d.drag(U, g * (q + 0.5), 0, 32) + r.d.drag(U, g * (q + 3.5 + m), 0, 32)) // m/s2
      d = max(d, ease(1.5, 8, brake) * ease(h + out + 7, h + out - 3, q) * ease(-out - 7, -out + 2, u))
    }
    if (d > 0 && !own) {
      const p = c.project(x, z)
      d *= ease(0, 3, p.d - c.road.limit(p.s, p.side))
    }
    return d
  }
}
export function* land(scene, c, edge, sites, surfaceMaterial) {
  const R = relief(c, sites),
    { x: cx, z: cz } = c.center,
    mat = surfaceMaterial(3, 'ground'),
    flat = hypot(SUN[0], SUN[2]),
    ux = SUN[0] / flat,
    uz = SUN[2] / flat,
    up = SUN[1] / flat
  let x0 = 1e9,
    x1 = -1e9,
    z0 = 1e9,
    z1 = -1e9
  for (const n of c.nodes) {
    x0 = min(x0, n.x)
    x1 = max(x1, n.x)
    z0 = min(z0, n.z)
    z1 = max(z1, n.z)
  }
  const gx = lines((x0 + x1) / 2, (x1 - x0) / 2 + 45, 3.1, 460),
    gz = lines((z0 + z1) / 2, (z1 - z0) / 2 + 45, 3.1, 520),
    W = gx.length,
    H = gz.length,
    X = new Float32Array(W * H),
    Z = new Float32Array(W * H),
    Y = new Float32Array(W * H),
    F = new Float32Array(W * H),
    down = new Float32Array(W * H),
    pond = new Float32Array(W * H),
    deep = ponds(c)
  for (let j = 0, k = 0; j < H; j++)
    for (let i = j % 24 === 23 ? (yield, 0) : 0; i < W; i++, k++) {
      const x = (X[k] = gx[i]),
        z = (Z[k] = gz[j]),
        o = R(x, z),
        p = (pond[k] = deep(x, z))
      down[k] = edge.sink(x, z)
      Y[k] =
        c.ground(x, z) -
        0.21 +
        o.y * (1 - p) +
        p *
          (0.1 * rough(x * 0.16 + 5, z * 0.11) +
            0.05 * sin(x * 0.35 + 2.2 * rough(x * 0.05, z * 0.05) + z * 0.2) -
            0.04)
      F[k] = o.rim * (1 - p)
    }
  const tris = []
  for (let j = 0; j < H - 1; j++)
    for (let i = 0; i < W - 1; i++) {
      const k = j * W + i,
        l = k + W
      tris.push(k, l, k + 1, l, l + 1, k + 1)
    }
  // Which grid cell a metre lies in
  const index = (g) => {
      const a = g[0],
        n = Math.ceil(g.at(-1) - a),
        T = new Uint16Array(n + 1)
      for (let m = 0, i = 0; m <= n; m++) {
        while (i < g.length - 2 && g[i + 1] <= a + m) i++
        T[m] = i
      }
      return (v) => {
        let i = T[min(n, max(0, floor(v - a)))]
        while (i < g.length - 2 && g[i + 1] <= v) i++
        return i
      }
    },
    ix = index(gx),
    iz = index(gz)
  const X1 = gx.at(-1),
    Z1 = gz.at(-1),
    high = (x, z) => {
      const i = ix(x),
        j = iz(z),
        a = (x - gx[i]) / (gx[i + 1] - gx[i]),
        b = (z - gz[j]) / (gz[j + 1] - gz[j]),
        k = j * W + i
      return (
        ((Y[k] - down[k]) * (1 - a) + (Y[k + 1] - down[k + 1]) * a) * (1 - b) +
        ((Y[k + W] - down[k + W]) * (1 - a) + (Y[k + W + 1] - down[k + W + 1]) * a) * b
      )
    } // as it is drawn: what was cut away for a lane throws no shadow
  // How much sun gets here: walk towards it and see what stands in between
  yield
  const peaks = spires(c, sites),
    shade = (x, y, z, own) => {
      let open = peaks.sun(x, y + 0.2, z, ux, uz, up, own)
      if (open <= 0) return 0
      for (let i = 1, d = 2.6; i <= 34; i++, d *= 1.13) {
        const X = x + ux * d,
          Z = z + uz * d
        if (X < gx[0] || X > X1 || Z < gz[0] || Z > Z1) break
        const over = high(X, Z) - (y + 0.2 + up * d)
        if (over > 0) {
          open = min(open, 1 - over / (0.35 + d * 0.012))
          if (open <= 0) return 0
        }
      }
      return open
    }
  // How much of the flash of the great one gets here (n: which way the ground faces). It burns 6 m above the plain, so every ridge throws a long black shadow
  const fx = GREAT.x,
    fz = GREAT.z,
    fy = c.land(fx, fz) + 6,
    seen = (scene.userData.seen = (x, y, z, nx, ny, nz) => {
      const dx = fx - x,
        dy = fy - y,
        dz = fz - z,
        d = hypot(dx, dy, dz),
        face = 0.26 + (1.5 * (nx * dx + ny * dy + nz * dz)) / (d + 0.1)
      if (face <= 0 || d > 420) return 0
      let open = 1
      for (let i = 1, n = min(26, ceil(d / 4)); i < n && open > 0; i++) {
        const f = (i / n) ** 1.5,
          X = x + dx * f,
          Z = z + dz * f
        if (X < gx[0] || X > X1 || Z < gz[0] || Z > Z1) continue
        if (d * (1 - f) < 24) break
        open = min(open, 1 - (high(X, Z) - (y + 0.5 + dy * f)) / (0.4 + d * f * 0.02))
      }
      return ((max(0, open) * 1.3 * min(1.15, face)) / (1 + d * d * 0.00025)) * (1 - ease(300, 420, d))
    })
  scene.userData.shade = shade // for the lanes, ways.js
  // Light, and where frost lasts: rims in broken arcs, and patches on slopes that look away from the sun
  const light = (m, lit, cold = 1, whole = 0) => {
    const { nor, rgb, pos, F, W } = m
    for (let i = 0, k = 0; i < rgb.length; i += 3, k++) {
      const l = 1 / (hypot(nor[i], nor[i + 1], nor[i + 2]) || 1),
        nx = nor[i] * l,
        ny = abs(nor[i + 1]) * l,
        nz = nor[i + 2] * l,
        s = max(0, nx * SUN[0] + ny * SUN[1] + nz * SUN[2]) * lit(k),
        e = 0.035 + 0.075 * ny,
        x = pos[i],
        z = pos[i + 2],
        q = rough(x * 0.055, z * 0.055),
        back = -(nx * ux + nz * uz)
      W[k * 2 + 1] = seen(x, pos[i + 1], z, nx, ny, nz)
      rgb[i] = e * 0.74 + 3.85 * s
      rgb[i + 1] = e * 0.98 + 3.3 * s
      rgb[i + 2] = e * 1.52 + 2.6 * s
      F[k] = max(
        F[k] * (whole + (1 - whole) * ease(-0.3, 0.05, q)),
        cold * ease(0.16, 0.4, back) * ease(0.12, 0.42, q + 0.2 * F[k]) * 0.85
      )
      W[k * 2] = F[k]
    }
    m.g.setAttribute('color', new T.BufferAttribute(rgb, 3))
    const o = new T.Mesh(m.g, mat)
    o.name = 'land'
    o.renderOrder = 1
    scene.add(o)
    return o // last of all that is solid: whatever stands on it need not be painted twice
  }
  // Under the road and the lanes it goes down, but the light falls on it as if it did not
  yield
  const all = light(mesh(X, Z, Y, F, tris), (i) => shade(X[i], Y[i], Z[i])),
    at = all.geometry.attributes.position
  for (let i = 0; i < down.length; i++) at.array[i * 3 + 1] -= down[i]
  {
    const f = all.geometry.attributes.frost.array
    for (let i = 0; i < pond.length; i++) if (pond[i] > 0.01) f[i * 2] = -pond[i]
  }
  scene.userData.high = high
  scene.userData.land = all // the bowls of the shower are cut into it, pits.js
  yield
  if (edge.own) split(scene, all, edge.own)
  yield
  const wall = basin()
  yield
  // The road runs through one of the craters: a worn wall with slumped steps and a broken white rim, wherever the next stretch of road
  // leaves room for it, and a heap of old knobs in the middle
  function basin() {
    const N = 260,
      V = 26,
      { x: X0, z: Z0 } = BOWL,
      free = (x, z) => {
        const p = c.project(x, z)
        return p.d - max(12, c.road.limit(p.s, p.side) + 2.6)
      }
    const ray = Array.from({ length: N }, (_, i) => {
      const a = (TAU * i) / N,
        u = sin(a),
        v = cos(a)
      let from = 0,
        to = 0
      for (let d = 48, f; d < 96 && !to; d += from ? clamp(floor(f * 0.6), 1, max(1, from + 33 - d)) : 1) {
        f = free(X0 + u * d, Z0 + v * d)
        if (!from) {
          if (f > 0) from = d
        } else if (f < 0 || d - from > 32) to = d
      }
      return { u, v, a, from: from || 62, run: from ? (to || 96) - from : 0 }
    })
    const at = (i) => ray[((i % N) + N) % N],
      mean = (f, n) =>
        ray.map((_, i) => {
          let t = 0
          for (let k = -n; k <= n; k++) t += f(at(i + k))
          return t / (2 * n + 1)
        }),
      least = ray.map((_, i) => {
        let m = 99
        for (let k = -3; k <= 3; k++) m = min(m, at(i + k).run)
        return m
      })
    const from = mean((r) => r.from, 2),
      tall = ray.map((_, i) => {
        let t = 0
        for (let k = -5; k <= 5; k++) t += ease(9, 24, least[(i + k + N) % N])
        return min(t / 11, ease(8, 20, least[i]))
      })
    for (let turn = 0; turn < 2; turn++)
      for (let i = 0; i < 2 * N; i++) {
        const k = turn ? 2 * N - 1 - i : i,
          p = turn ? k + 1 : k - 1
        tall[k % N] = min(tall[k % N], tall[((p % N) + N) % N] + 0.045)
      } // where it ends it runs out as a slope, not as a tent
    const n = N * (V + 1),
      x = new Float32Array(n),
      y = new Float32Array(n),
      z = new Float32Array(n),
      f = new Float32Array(n),
      st = new Float32Array(n * 2),
      tri = []
    const step = (t) =>
      0.36 * ease(-0.03, 0.19, t) +
      0.02 * ease(0.17, 0.26, t) +
      0.3 * ease(0.22, 0.4, t) +
      0.02 * ease(0.38, 0.46, t) +
      0.3 * ease(0.4, 0.58, t) -
      ease(0.6, 1.02, t)
    for (let i = 0; i < N; i++) {
      const r = ray[i],
        w = min(least[i], 32),
        H = (15.5 + 2.2 * rough(r.a * 4 + 2, 1) + 1.4 * rough(r.a * 13, 5)) * tall[i]
      for (let k = 0; k <= V; k++) {
        const t = k / V,
          j = k * N + i,
          g = 0.022 * rough(r.a * 21, t * 3) + 0.012 * noise(r.a * 60, t * 6),
          d = from[i] + (t + g * sin(PI * t)) * w
        x[j] = X0 + r.u * d
        z[j] = Z0 + r.v * d
        const gully = 0.5 + 0.5 * rough(r.a * 30 + t * 0.8, 7 + t),
          h = step(t) - 0.12 * gully * ease(0.05, 0.2, t) * (1 - ease(0.42, 0.58, t))
        y[j] = c.ground(x[j], z[j]) - 0.55 + H * h
        // the picture follows the slope, a whole number of times round (20 m of ground is 1.43 of these units)
        st[j * 2] = ((i < N / 2 ? i : N - i) / N) * 1.4286 * 36
        st[j * 2 + 1] = k
          ? st[(j - N) * 2 + 1] + hypot(d - hypot(x[j - N] - X0, z[j - N] - Z0), y[j] - y[j - N]) / 14
          : 0
        f[j] =
          tall[i] *
          max(
            ease(0.5, 0.56, t + g) * (1 - ease(0.6, 0.68, t + g)),
            0.75 * gully * ease(0.36, 0.4, t + g) * (1 - ease(0.42, 0.47, t + g))
          )
      }
    }
    for (let k = 0; k < V; k++)
      for (let i = 0; i < N; i++) {
        const a = k * N + i,
          b = k * N + ((i + 1) % N)
        if (max(tall[i], tall[(i + 1) % N]) < 0.03) continue
        tri.push(a, b, a + N, b, b + N, a + N)
      }
    return light(mesh(x, z, y, f, tri, st), (i) => shade(x[i], y[i] + 0.6, z[i]), 0.9)
  }
  // Out to the horizon: rings of ever larger pieces. The ground falls away, a small moon
  const A = 264,
    K = 24,
    n = A * (K + 1),
    x = new Float32Array(n),
    z = new Float32Array(n),
    y = new Float32Array(n),
    f = new Float32Array(n),
    t = []
  for (let k = 0, i = 0; k <= K; k++) {
    const d = 420 * Math.pow(1500 / 420, k / K)
    for (let a = 0; a < A; a++, i++) {
      const u = (a / A) * TAU
      x[i] = cx + sin(u) * d
      z[i] = cz + cos(u) * d
      const o = R(x[i], z[i]),
        e = max(0, d - 430),
        inside = x[i] > gx[0] + 9 && x[i] < X1 - 9 && z[i] > gz[0] + 9 && z[i] < Z1 - 9
      y[i] =
        c.ground(x[i], z[i]) * (1 - ease(430, 700, d)) +
        o.y * (1 + e * 0.0012) * (1 - 0.72 * ease(420, 560, d) * ease(0.45, 0.8, (z[i] - cz) / d)) -
        e * e * 0.00002 -
        (inside ? 2.4 : 0.21)
      f[i] = o.rim
    }
  }
  for (let k = 0; k < K; k++)
    for (let a = 0; a < A; a++) {
      const i = k * A + a,
        j = k * A + ((a + 1) % A)
      t.push(i, i + A, j, j, i + A, j + A)
    }
  yield
  const far = light(mesh(x, z, y, f, t), () => 1, 0.5)
  far.renderOrder = 2
  yield
  const N = peaks.x.length,
    knobs = N
      ? [
          light(
            mesh(peaks.x, peaks.z, peaks.y, peaks.f, peaks.tris, peaks.st),
            (i) => shade(peaks.x[i], peaks.y[i] + 0.4, peaks.z[i], peaks.own[i]),
            0,
            1
          ),
        ]
      : []
  yield
  const h = nose(c)
  if (h)
    knobs.push(light(mesh(h.x, h.z, h.y, h.f, h.tris, h.st), (i) => shade(h.x[i], h.y[i] + 0.3, h.z[i]), 0.3))
  yield
  const w = bowls(c)
  if (w)
    knobs.push(
      light(mesh(w.x, w.z, w.y, w.f, w.tris, w.st), (i) => shade(w.x[i], w.y[i] + 0.5, w.z[i]), 0.6, 1)
    )
  yield
  join(far, rings(), wall, ...knobs)
  // Valhalla: low ridges in rows, each a ribbon along its circle, higher the further away, so that one stands behind the other
  function rings() {
    const N = [
        [-1, -0.25],
        [-0.42, 0.52],
        [-0.13, 0.95],
        [0, 1],
        [0.12, 0.93],
        [0.5, 0.5],
        [1, -0.25],
      ],
      L = [
        [-1.5, -0.3],
        [-0.5, 0.6],
        [-0.07, 1],
        [0.07, 1],
        [0.6, 0.55],
        [1.6, -0.3],
      ],
      X = [],
      Z = [],
      Y = [],
      F = [],
      t = []
    // One ridge: circle r, pieces of `piece` metres, up(a,d): how high, white(a): how much frost lies on its crest, over(d): how far down its foot reaches
    const ridge = (r, i, piece, from, to, up, white, over, S = N) => {
      const n = ceil(((to - from) * r) / piece)
      let last = -1
      for (let k = 0; k <= n; k++) {
        const a = from + ((to - from) * k) / n,
          b = (a + TAU) % TAU,
          R = r + 16 * noise(b * 5 + i * 9, i) + 5 * noise(b * 17, i * 3),
          x = VAL.x + sin(a) * R,
          z = VAL.z + cos(a) * R,
          d = hypot(x - cx, z - cz)
        if (d < 395 || d > 1420) {
          last = -1
          continue
        }
        const e = max(0, d - 430),
          near = ease(395, 470, d),
          h = up(b, d, near),
          wide = (26 + h * 0.7) * near,
          base = c.ground(x, z) * (1 - ease(430, 700, d)) - e * e * 0.00002 - 1 - over(d),
          at = X.length
        for (const [o, l] of S) {
          const q = R + o * wide
          X.push(VAL.x + sin(a) * q)
          Z.push(VAL.z + cos(a) * q)
          Y.push(base + h * l * (1 + 0.001 * e))
          F.push(h > (S === L ? 2 : 4) ? (o > -0.2 && o < 0.3 ? 1 : o === 0.5 ? 0.12 : 0) * white(a) : 0)
        }
        if (last >= 0)
          for (let j = 0; j < S.length - 1; j++) {
            const p = last + j,
              s = at + j
            t.push(p, p + 1, s, s, p + 1, s + 1)
          }
        last = at
      }
    }
    // North: only what faces the start straight. Seen lengthwise, from 400 to 450 m, they would be snowy mountains
    for (let r = VAL.to, i = 0; r >= VAL.from; r -= VAL.gap, i++)
      ridge(
        r,
        i,
        15,
        -1.14,
        0.36,
        (a, d, near) => {
          const A = a > PI ? a - TAU : a
          return (
            (22 + 40 * ease(430, 1050, d)) *
            (1 + 0.18 * noise(a * 9 + i * 3, i * 5)) *
            ease(-0.72, -0.35, noise(a * 6 + i * 5.3, i * 2.1)) *
            near *
            (1 - ease(0.02, 0.34, A)) *
            ease(-1.12, -0.75, A)
          )
        },
        (a) => 1 - ease(-0.14, 0.0, a),
        () => 0
      )
    SOUTH.forEach(([r, h], i) =>
      ridge(
        r,
        i + 11,
        21,
        -0.62,
        0.62,
        (a, d, near) =>
          h *
          near *
          (1 - ease(1120, 1400, d)) *
          (1 + 0.16 * noise(a * 14 + i * 3, i * 5) + 0.05 * noise(a * 47, i * 3)) *
          (0.25 + 0.75 * ease(-0.75, -0.35, noise(a * 9 + i * 5.3, i * 2.1))),
        (a) => 0.8 + 0.35 * noise(a * 31 + i * 7, i * 3.3),
        () => 3,
        L
      )
    )
    const m = mesh(X, Z, Y, Float32Array.from(F), t)
    if (m.nor[1] < 0) for (let i = 0; i < m.nor.length; i++) m.nor[i] *= -1
    return light(m, () => 1, 0, 0.5)
  }
  // Three pieces, one draw call
  function join(a, ...more) {
    const G = [a, ...more].map((m) => m.geometry),
      g = (a.geometry = new T.BufferGeometry()),
      ix = []
    let base = 0
    for (const q of G) {
      for (const v of q.index.array) ix.push(v + base)
      base += q.attributes.position.count
    }
    for (const [n, k] of [
      ['position', 3],
      ['uv', 2],
      ['frost', 2],
      ['color', 3],
    ]) {
      const o = new Float32Array(base * k)
      let i = 0
      for (const q of G) {
        o.set(q.attributes[n].array, i)
        i += q.attributes[n].array.length
      }
      g.setAttribute(n, new T.BufferAttribute(o, k))
    }
    g.setIndex(ix)
    for (const q of G) q.dispose()
    for (const m of more) scene.remove(m)
  }
}
