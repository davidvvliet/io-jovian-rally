// Outpost hardware. Units are metres, Y is up, +Z is the presentation side.
// Every recipe appends to the caller's display list, signage included. Below y=0 is buried footing.
//
//   dish(b)    tracking antenna, 6 m reflector     depot(b)  propellant depot with pump canopy
//   rocket(b)  vacuum lander, 14 m                 robot(b)  tracked manipulator, 2.3 m
//   arch(b)    start gantry: 24 m between the legs. Its origin is meant to sit .5 m under the road
//
// All geometry goes through put(). Batch bakes the sun on white, then each vertex takes its own paint, so
// worn edges, seams, dust, soot and lamp spill are only colours. Nothing here needs a texture or a material.
import * as T from 'three'
import { PI, TAU, clamp, lerp, random } from './mesh.js'

const hull = 0x9fa19d,
  pale = 0xbfbdb4,
  grey = 0x7f8386,
  steel = 0x62676d,
  dark = 0x393d43,
  gun = 0x24272c,
  black = 0x101215,
  concrete = 0x69655f,
  foil = 0x86683a,
  frost = 0xb4c1c8
const rust = 0x9c3d18,
  orange = 0xbf420e,
  yellow = 0xa8760f,
  blue = 0x235580,
  red = 0x98200f // one accent per prop
const warm = 0xffd9a0,
  amber = 0xff9a1c,
  cool = 0xd8efff,
  alarm = 0xff2a12
const sides = [-1, 1],
  none = [0, 0, 0],
  forward = [PI / 2, 0, 0],
  across = [0, 0, PI / 2],
  front = [0, 0, 1]

// ---- paint shop -------------------------------------------------------------------------------------
const linear = new Map(),
  ink = (c) => {
    if (!linear.has(c)) linear.set(c, new T.Color(c).toArray())
    return linear.get(c)
  }
const DUST = ink(0x6d5538),
  SOOT = ink(0x0e0c0b)
let site,
  rnd = random(1)
// site: dust = height the dirt reaches, base = where it starts, k = how much, soot(p) 0..1,
// shade(p) = occlusion, lamps [[x,y,z,reach,colour,power]] light the model only, never the terrain.
function prop(b, options, draw) {
  site = { dust: 1.6, base: 0, k: 0.75, lamps: [], ...options, home: b.base.clone().invert() }
  rnd = random(options.seed ?? 7)
  draw()
}
const p0 = new T.Vector3(),
  n0 = new T.Vector3()
// faces: [[3 or 4 points], normal or one normal per point, colour, tone or one tone per point]
function put(b, faces) {
  const xyz = [],
    nrm = [],
    array = [],
    coat = []
  for (const [pts, n, c, t = 1] of faces) {
    const i = xyz.length / 3
    pts.forEach((p, k) => {
      xyz.push(...p)
      nrm.push(...(n[0].length ? n[k] : n))
      coat.push([ink(c), t.length ? t[k] : t])
    })
    array.push(i, i + 1, i + 2)
    if (pts[3]) array.push(i, i + 2, i + 3)
  }
  const position = new T.Float32BufferAttribute(xyz, 3),
    normal = new T.Float32BufferAttribute(nrm, 3)
  let o = b.rgb.length
  b.add({ attributes: { position, normal }, index: { array } }, 0xffffff, none, [1, 1, 1])
  const local = site.home.clone().multiply(b.base)
  coat.forEach(([c, t], i) => {
    p0.fromBufferAttribute(position, i).applyMatrix4(local)
    n0.fromBufferAttribute(normal, i).transformDirection(local)
    const mottle = 0.5 + 0.5 * Math.sin(p0.x * 3.1 + p0.y * 1.7 + 2 * Math.sin(p0.z * 2.3 + p0.x))
    const h = clamp(1 - (p0.y - site.base) / site.dust),
      up = 0.75 + 0.25 * Math.max(0, n0.y)
    const d = clamp(h ** 1.6 * site.k * (0.62 + 0.6 * mottle) * up),
      s = clamp(site.soot?.(p0) ?? 0)
    const spill = [0, 0, 0],
      open = site.shade?.(p0) ?? 1
    for (const [x, y, z, reach, hex, power] of site.lamps) {
      const X = x - p0.x,
        Y = y - p0.y,
        Z = z - p0.z,
        r = Math.hypot(X, Y, Z) || 1
      const e =
        power * Math.max(0, 0.15 + (0.85 * (X * n0.x + Y * n0.y + Z * n0.z)) / r) * clamp(1 - r / reach) ** 2
      ink(hex).forEach((v, k) => {
        spill[k] += v * e
      })
    }
    for (let k = 0; k < 3; k++, o++) {
      const a = lerp(
        lerp(c[k] * t * (0.93 + 0.1 * mottle), DUST[k] * (0.6 + 0.4 * Math.min(t, 1.3)), d),
        SOOT[k],
        s
      )
      b.rgb[o] = a * (b.rgb[o] * open + spill[k])
    }
  })
}
const lamp = (b, c, p, s, r) => b.box(c, p, s, r, 0, -1)

export {
  prop as kitProp,
  crate as kitCrate,
  slab as kitSlab,
  rect as kitRect,
  put as kitPut,
  hazard as kitHazard,
  rod as kitRod,
  scuff as kitScuff,
  lit as kitLit,
  lamp as kitLamp,
  pipe as kitPipe,
}
// ---- stock parts ------------------------------------------------------------------------------------
// Chamfered box. The chamfers carry the bare-metal edge wear. cut=0 gives a plain 12-triangle box.
// sit=true leaves out the underside and its chamfers (30 triangles, not 44) for things standing on something.
function crate(b, c, p, s, r = none, cut = 0.03, { edge = 1.5, foot = 0.78, sit = false } = {}) {
  const H = s.map((v) => v / 2),
    faces = [],
    unit = (a) => [0, 1, 2].map((i) => (i === a ? 1 : 0))
  const v = (g, a) => g.map((q, i) => q * (i === a || (sit && i === 1 && q < 0) ? H[i] : H[i] - cut)),
    t = (g, m = 1) => (g[1] < 0 ? foot : 1) * m
  const sign = (a, x, y, z) => {
    const g = []
    g[a] = x
    g[(a + 1) % 3] = y
    g[(a + 2) % 3] = z
    return g
  }
  const under = (n) => sit && n[1] < 0
  for (let a = 0; a < 3; a++)
    for (const q of sides) {
      const g = [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ].map(([y, z]) => sign(a, q, y, z))
      if (!under(sign(a, q, 0, 0)))
        faces.push([g.map((k) => v(k, a)), unit(a).map((n) => n * q), c, g.map((k) => t(k))])
      if (cut)
        for (const w of sides) {
          const e = sign(a, -1, q, w),
            f = sign(a, 1, q, w),
            n = sign(a, 0, q * 0.7071, w * 0.7071)
          if (!under(n))
            faces.push([
              [v(e, (a + 1) % 3), v(f, (a + 1) % 3), v(f, (a + 2) % 3), v(e, (a + 2) % 3)],
              n,
              c,
              [t(e, edge), t(f, edge), t(f, edge), t(e, edge)],
            ])
        }
    }
  if (cut)
    for (let i = 0; i < 8; i++) {
      const g = [i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1]
      if (!under(g)) faces.push([[v(g, 0), v(g, 1), v(g, 2)], g.map((n) => n * 0.577), c, t(g, edge)])
    }
  b.at(p, r, () => put(b, faces))
}
const slab = (b, c, p, s, r, foot = 0.8) => crate(b, c, p, s, r, 0, { foot })
// Turned part. rows [y,radius,colour] from the bottom up, each band painted in its upper row's colour.
// Falsy colour leaves a gap. seam = angular share of every sector that is a dark joint, on bands over 40 cm.
// flip = seen from inside. cast(point) = extra tone per vertex, for painted shadows.
function lathe(
  b,
  rows,
  { n = 12, p = none, r = none, tone, seam = 0, joint = 0.5, cast, flip = false, turn = 0, wear = 0.12 } = {}
) {
  const faces = []
  for (let j = 1; j < rows.length; j++) {
    const [y, q] = rows[j - 1],
      [Y, Q, c] = rows[j]
    if (!c) continue
    const l = (Math.hypot(Y - y, Q - q) || 1) * (flip ? -1 : 1),
      nr = (Y - y) / l,
      ny = (q - Q) / l
    for (let i = 0; i < n; i++)
      for (const [f, g, m] of seam && Math.hypot(Y - y, Q - q) > 0.4
        ? [
            [0, seam, joint],
            [seam, 1, 1],
          ]
        : [[0, 1, 1]]) {
        const A = (TAU * (i + f + turn)) / n,
          B = (TAU * (i + g + turn)) / n,
          t = (tone?.(i, j) ?? 1 - wear * rnd()) * m
        const P = (a, h, k) => [Math.sin(a) * k, h, Math.cos(a) * k],
          N = (a) => [Math.sin(a) * nr, ny, Math.cos(a) * nr]
        const pts = [P(A, y, q), P(B, y, q), P(B, Y, Q), P(A, Y, Q)],
          ns = [N(A), N(B), N(B), N(A)]
        if (!q) {
          pts.splice(1, 1)
          ns.splice(1, 1)
        } else if (!Q) {
          pts.pop()
          ns.pop()
        }
        faces.push([pts, ns, c, cast ? pts.map((q) => t * cast(q)) : t])
      }
  }
  b.at(p, r, () => put(b, faces))
}
const can = (b, c, p, a, h, r = none, n = 10, top = a, cap = c) =>
  lathe(
    b,
    [
      [-h / 2, 0],
      [-h / 2, a, cap],
      [h / 2, top, c],
      [h / 2, 0, cap],
    ],
    { n, p, r, wear: 0.06 }
  )
// Open tube between two points: chords, struts, pipes. Tones let a strut darken into its joint.
function rod(b, c, a, d, w, k = 5, t0 = 1, t1 = t0, w1 = w) {
  const x = new T.Vector3(d[0] - a[0], d[1] - a[1], d[2] - a[2]).normalize()
  const u = new T.Vector3(...(Math.abs(x.y) > 0.9 ? [1, 0, 0] : [0, 1, 0])).cross(x).normalize(),
    v = x.clone().cross(u)
  const N = (i) => {
    const q = (TAU * (i + 0.5)) / k,
      s = Math.sin(q),
      o = Math.cos(q)
    return [u.x * o + v.x * s, u.y * o + v.y * s, u.z * o + v.z * s]
  }
  const P = (o, n, r) => [o[0] + n[0] * r, o[1] + n[1] * r, o[2] + n[2] * r]
  put(
    b,
    Array.from({ length: k }, (_, i) => {
      const m = N(i),
        n = N(i + 1)
      return [[P(a, m, w), P(a, n, w), P(d, n, w1), P(d, m, w1)], [m, n, n, m], c, [t0, t0, t1, t1]]
    })
  )
}
// A heavy post: rectangular rings from the foot up. [height, half width, half depth, colour, tone, shift x, shift z]
// A band wears its upper ring's colour, and its tone runs from ring to ring: dark at the foot, light along an edge.
// tone may be [at the end of the band below, at the start of the band above]. side(i) = extra tone per side, front first.
function loft(b, rows, { p = none, r = none, cap = true } = {}) {
  const f = [],
    ring = ([y, w, d, , , x = 0, z = 0]) => [
      [x - w, y, z + d],
      [x + w, y, z + d],
      [x + w, y, z - d],
      [x - w, y, z - d],
    ],
    T = (t = 1, k) => (t.length ? t[k] : t)
  for (let j = 1; j < rows.length; j++) {
    const lo = ring(rows[j - 1]),
      hi = ring(rows[j]),
      c = rows[j][3],
      u = T(rows[j - 1][4], 1),
      v = T(rows[j][4], 0)
    if (c)
      for (let i = 0; i < 4; i++) {
        const k = (i + 1) % 4
        f.push(quad(lo[i], lo[k], hi[k], hi[i], c, [u, u, v, v]))
      }
  }
  const l = rows[rows.length - 1]
  if (cap) {
    const [q, w, e, g] = ring(l)
    f.push([[q, w, e, g], [0, 1, 0], l[3], T(l[4], 1)])
  }
  b.at(p, r, () => put(b, f))
}
// One face from its corners, counter-clockwise from outside
function quad(a, d, e, g, c, t = 1) {
  const u = d.map((v, i) => v - a[i]),
    w = (g ?? e).map((v, i) => v - a[i]),
    n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]],
    l = Math.hypot(...n) || 1
  return [g ? [a, d, e, g] : [a, d, e], n.map((v) => v / l), c, t]
}
const pipe = (b, c, pts, w, k = 5) => {
  for (let i = 1; i < pts.length; i++) rod(b, c, pts[i - 1], pts[i], w, k)
}
// Lattice mast along Y. a, d = half width and half depth at the bottom, A, D at the top.
function lattice(b, c, [a, d], [A, D], y0, y1, bays, w, { brace = c, k = 4, open = [] } = {}) {
  const P = (i, j) => {
    const t = j / bays,
      x = [-1, 1, 1, -1][i & 3],
      z = [1, 1, -1, -1][i & 3]
    return [x * lerp(a, A, t), lerp(y0, y1, t), z * lerp(d, D, t)]
  }
  for (let i = 0; i < 4; i++) {
    rod(b, c, P(i, 0), P(i, bays), w, 5, 0.95, 1.12)
    for (let j = 0; j <= bays; j++)
      if (!open.includes(i)) {
        if (j) rod(b, brace, P(i, j), P(i + 1, j), w * 0.6, k, 0.85)
        if (j < bays)
          rod(
            b,
            brace,
            j % 2 ? P(i, j) : P(i + 1, j),
            j % 2 ? P(i + 1, j + 1) : P(i, j + 1),
            w * 0.55,
            k,
            0.7,
            0.9
          )
      }
  }
}
// Flat work on the local z plane: single patches, plated panels, hazard bars, louvres, stencil lettering.
const rect = (x, y, z, w, h, c, t, lean = 0) => [
  [
    [x - w / 2 - lean, y - h / 2, z],
    [x + w / 2 - lean, y - h / 2, z],
    [x + w / 2 + lean, y + h / 2, z],
    [x - w / 2 + lean, y + h / 2, z],
  ],
  front,
  c,
  t,
]
const patch = (b, ...a) => put(b, [rect(...a)])
function plates(b, c, x, y, z, w, h, nx, ny, { gap = 0.025, foot = 0.85, back = black, vary = 0.16 } = {}) {
  const f = [rect(x, y, z, w, h, back)],
    W = w / nx,
    H = h / ny
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < ny; j++) {
      const t = 1 - vary * rnd(),
        l = lerp(foot, 1, j / ny) * t,
        u = lerp(foot, 1, (j + 1) / ny) * t
      f.push(
        rect(x - w / 2 + W * (i + 0.5), y - h / 2 + H * (j + 0.5), z + 0.008, W - gap, H - gap, c, [
          l,
          l,
          u,
          u,
        ])
      )
    }
  put(b, f)
}
function hazard(b, c, x, y, z, w, h, n) {
  const f = [rect(x, y, z, w, h, black)],
    W = w / n,
    lean = Math.min(h / 2, W * 0.42)
  for (let i = 0; i < n; i++)
    f.push(
      rect(
        x - w / 2 + W * (i + 0.5),
        y,
        z + 0.008,
        W * 0.5,
        h,
        c,
        1 - 0.3 * rnd(),
        i === 0 || i === n - 1 ? Math.min(lean, W * 0.25) : lean
      )
    )
  put(b, f)
}
// Bare metal where paint has gone, and run-off below a seam. One triangle a chip, two a run.
function scuff(b, x, y, z, w, h, n, c = hull, runs = 0, size = 1) {
  const f = []
  for (let i = 0; i < n; i++) {
    const X = x + (rnd() - 0.5) * w,
      Y = y - h / 2 + h * rnd() ** 1.8,
      r = size * (0.012 + 0.03 * rnd() ** 2),
      a = rnd() * TAU
    f.push([
      [0, 2.2, 4.1].map((k) => [X + Math.cos(a + k) * r * 2.6, Y + Math.sin(a + k) * r, z]),
      front,
      rnd() < 0.6 ? steel : dark,
      0.8 + 0.6 * rnd(),
    ])
  }
  for (let i = 0; i < runs; i++) {
    const X = x + (rnd() - 0.5) * w * 0.92,
      l = h * (0.3 + 0.5 * rnd()),
      r = 0.02 + 0.05 * rnd(),
      t = 0.45 + 0.25 * rnd()
    f.push([
      [
        [X - r, y + h / 2 - l, z],
        [X + r, y + h / 2 - l, z],
        [X + r, y + h / 2, z],
        [X - r, y + h / 2, z],
      ],
      front,
      c,
      [0.93, 0.93, t, t],
    ])
  }
  put(b, f)
}
function louvre(b, x, y, z, w, h, n, c = steel) {
  const f = [rect(x, y, z, w, h, black)],
    H = h / n
  for (let i = 0; i < n; i++)
    f.push(rect(x, y - h / 2 + H * (i + 0.62), z + 0.01, w * 0.92, H * 0.5, c, [0.5, 0.5, 1.1, 1.1]))
  put(b, f)
}
// Strokes on a 2 x 4 grid, written as xy pairs.
const glyphs = {
  0: ['01031423211001'],
  1: ['031410'],
  2: ['0314230020'],
  3: ['042412211001'],
  4: ['20240121'],
  7: ['042410'],
  A: ['0003142320', '0222'],
  F: ['000424', '0212'],
  H: ['0004', '2024', '0222'],
  L: ['040020'],
  O: ['01031423211001'],
  X: ['0420', '0024'],
  '-': ['0222'],
}
function stencil(b, text, x, y, z, h, c = gun, t = 1) {
  const u = h / 4,
    w = u * 0.36,
    f = []
  ;[...text].forEach((g, i) => {
    const X = x + (i - (text.length - 1) / 2) * u * 3.1 - u
    for (const s of glyphs[g] ?? [])
      for (let k = 2; k < s.length; k += 2) {
        const [a, d, A, D] = [s[k - 2], s[k - 1], s[k], s[k + 1]].map(Number),
          l = Math.hypot(A - a, D - d)
        const ex = ((A - a) / l) * w,
          ey = ((D - d) / l) * w // run each stroke into the next one's corner
        const q = (px, py, m, e) => [X + px * u - ey * m + ex * e, y + (py - 2) * u + ex * m + ey * e, z]
        f.push([
          [q(a, d, 1, -0.6), q(A, D, 1, 0.6), q(A, D, -1, 0.6), q(a, d, -1, -0.6)],
          front,
          c,
          t * (1 - 0.25 * rnd()),
        ])
      }
  })
  put(b, f)
}
function ladder(b, x, z, y0, y1, w = 0.42, c = steel) {
  for (const s of sides) rod(b, c, [x + (s * w) / 2, y0, z], [x + (s * w) / 2, y1, z], 0.022, 4)
  const f = []
  for (let y = y0 + 0.15; y < y1; y += 0.32) f.push(rect(x, y, z, w, 0.045, c, 1.25))
  put(b, f)
}
const radial = (b, n, fn, offset = 0) => {
  for (let i = 0; i < n; i++) b.at(none, [0, (TAU * (i + offset)) / n, 0], () => fn(i))
}
function beacon(b, x, y, z, c = alarm) {
  can(b, gun, [x, y + 0.06, z], 0.1, 0.12, none, 6)
  b.tube(c, [x, y + 0.19, z], 0.05, 0.07, 0.14, none, 6, -1)
}

// ---- tracking antenna -------------------------------------------------------------------------------
export function dish(b) {
  prop(b, { seed: 11, dust: 2.4, lamps: [[0.6, 2.5, 2.1, 2.4, warm, 1.6]] }, () => {
    lathe(
      b,
      [
        [-0.6, 2.45],
        [0.22, 2.4, concrete],
        [0.3, 2.3, pale],
        [0.3, 1.5, concrete],
      ],
      { n: 8, turn: 0.5 }
    )
    // Pedestal with bolted flanges, a door, a ladder and the cable riser
    lathe(
      b,
      [
        [0.3, 1.5],
        [0.44, 1.5, steel],
        [0.44, 1.2, dark],
        [1.55, 1.09, hull],
        [1.6, 1.09, gun],
        [2.62, 0.98, hull],
        [2.62, 1.16, dark],
        [2.76, 1.16, steel],
        [2.76, 0.9, gun],
        [2.95, 0.9, gun],
        [2.95, 1.42, dark],
        [3.1, 1.42, grey],
        [3.1, 0, dark],
      ],
      { n: 16, seam: 0.06 }
    )
    lathe(
      b,
      [
        [1.95, 1.075],
        [2.2, 1.045, orange],
      ],
      { n: 16, wear: 0.35 }
    )
    radial(
      b,
      8,
      () => {
        crate(b, steel, [0, 0.62, 1.27], [0.07, 0.4, 0.26], [-0.12, 0, 0], 0)
        can(b, grey, [0, 0.47, 1.38], 0.05, 0.06, none, 5)
      },
      0.5
    )
    b.at([0, 0, 0], [0, 0.35, 0], () => {
      crate(b, grey, [0, 1.12, 1.12], [0.72, 1.3, 0.14], [-0.1, 0, 0], 0.03)
      b.at([0, 1.12, 1.2], [-0.1, 0, 0], () => {
        patch(b, 0, 0, 0, 0.56, 1.12, dark)
        patch(b, 0.18, 0, 0.01, 0.05, 0.2, pale)
        stencil(b, 'A-4', 0, 0.33, 0.012, 0.17, pale)
      })
      lamp(b, warm, [0, 1.93, 1.15], [0.34, 0.06, 0.1])
      crate(b, gun, [0, 1.99, 1.13], [0.44, 0.06, 0.2], none, 0)
    })
    b.at(none, [0, -0.6, 0], () => ladder(b, 0, 1.28, 0.3, 3.1))
    pipe(
      b,
      gun,
      [
        [-2.6, 0.02, 0.6],
        [-1.75, 0.34, 0.5],
        [-1.2, 0.42, 0.42],
        [-1.02, 2.7, 0.36],
      ],
      0.05
    )
    pipe(
      b,
      black,
      [
        [-2.7, 0.02, 0.3],
        [-1.8, 0.34, 0.28],
        [-1.26, 0.42, 0.24],
        [-1.06, 2.7, 0.2],
      ],
      0.04
    )
    // Electronics shelter and its radiator
    b.at([1.72, 0.3, -0.95], [0, 0.5, 0], () => {
      crate(b, hull, [0, 0.62, 0], [1.15, 1.15, 0.85], none, 0.04)
      crate(b, steel, [0, 1.24, 0], [1.25, 0.08, 0.95], none, 0)
      louvre(b, 0, 0.72, 0.435, 0.8, 0.5, 6)
      hazard(b, orange, 0, 0.2, 0.436, 0.9, 0.13, 8)
      lamp(b, amber, [0.42, 1.08, 0.44], [0.07, 0.05, 0.03])
    })
    // Alidade: two braced yoke arms, elevation bearings and the drive
    const axis = 5.05
    for (const s of sides) {
      const x = s * 1.02
      for (const z of sides) rod(b, hull, [x, 3.1, z * 0.78], [x * 0.98, axis, z * 0.14], 0.085, 6, 0.75, 1.1)
      rod(b, steel, [x, 3.95, -0.5], [x, 3.95, 0.5], 0.05, 4)
      rod(b, steel, [x, 3.12, 0.74], [x, 3.95, -0.5], 0.04, 4)
      rod(b, steel, [x, 3.95, 0.5], [x, 4.55, -0.27], 0.035, 4)
      can(b, dark, [x, axis, 0], 0.3, 0.3, across, 12)
      can(b, orange, [x + s * 0.17, axis, 0], 0.2, 0.06, across, 10)
      can(b, steel, [x + s * 0.21, axis, 0], 0.09, 0.06, across, 6)
      crate(b, dark, [x, 3.2, 0], [0.34, 0.24, 1.9], none, 0.02)
    }
    rod(b, steel, [-1, 3.35, -0.62], [1, 3.35, -0.62], 0.05)
    rod(b, steel, [-1, axis, 0], [1, axis, 0], 0.11, 6)
    crate(b, grey, [0, 3.42, -0.35], [0.8, 0.55, 0.7], none, 0.03)
    can(b, gun, [0.1, 3.8, -0.35], 0.17, 0.42, across, 8)
    pipe(
      b,
      black,
      [
        [-0.55, 3.12, 0.3],
        [-0.7, 3.8, 0.42],
        [-0.45, 4.5, 0.15],
        [-0.2, axis, -0.25],
      ],
      0.035
    )
    // Reflector. Its own +Y looks along the beam, 31 degrees over the horizon.
    b.at([0, axis, 0], [1.03, 0, 0], () => {
      const R = 3.05,
        cup = (r) => (r * r) / 7.4 + 0.42,
        ribs = 16
      const ring = [0.42, 1.12, 1.86, 2.5, R - 0.04]
      // The rim's and subreflector's shadows on the bowl, traced towards the sun of mesh.js
      const sun = new T.Vector3(-0.52, 0.85, 0.48).transformDirection(b.base.clone().invert())
      const cast = ([x, y, z]) => {
        const t = (cup(R) - y) / Math.max(0.05, sun.y),
          q = Math.hypot(x + sun.x * t, z + sun.z * t),
          u = (2.7 - y) / Math.max(0.05, sun.y)
        const e = Math.hypot(x + sun.x * u, z + sun.z * u)
        return lerp(1, 0.4, clamp((q - R + 0.2) / 0.45)) * lerp(0.55, 1, clamp((e - 0.35) / 0.4))
      }
      // Plates: seams between gores and between rings, a few replaced ones, dirt settling in the bowl
      const face = []
      ring.forEach((r, i) => {
        if (i) (face.push([cup(r - 0.03), r - 0.03, pale]), face.push([cup(r), r, steel]))
        else face.push([cup(r), r])
      })
      const swap = new Map([
        [21, 0.72],
        [38, 0.8],
        [57, 1.1],
        [70, 0.7],
      ])
      lathe(b, face, {
        n: ribs * 2,
        seam: 0.05,
        joint: 0.66,
        flip: true,
        cast,
        tone: (i, j) => (j % 2 ? 1 : 0.8) * (swap.get(i * 3 + j) ?? 0.7 + 0.05 * j - 0.09 * rnd()),
      })
      lathe(
        b,
        [
          [cup(R) - 0.1, R],
          [cup(R) + 0.03, R + 0.02, hull],
          [cup(R) + 0.03, R - 0.05, pale],
        ],
        { n: ribs * 2, wear: 0.25 }
      )
      lathe(
        b,
        face.map(([y, r, c]) => [y - 0.05, r, c && grey]).filter((_, j) => j % 2 === 0),
        { n: ribs, wear: 0.3 }
      )
      // Backing structure
      radial(b, ribs / 2, () => {
        const B = [0, cup(2.7) - 0.1, 2.7],
          C = [0, -0.28, 0.62],
          D = [0, cup(1.7) - 0.06, 1.7],
          E = [0, 0.12, 1.5]
        rod(b, hull, C, E, 0.04, 3)
        rod(b, hull, E, B, 0.04, 3)
        rod(b, steel, E, D, 0.03, 3, 0.8)
        rod(b, steel, E, [0, cup(0.8) - 0.06, 0.8], 0.03, 3, 0.8)
      })
      lathe(
        b,
        [
          [0.08, 1.5],
          [0.16, 1.5, steel],
        ],
        { n: ribs / 2 }
      )
      lathe(
        b,
        [
          [-0.42, 0.72],
          [0.3, 0.66, dark],
          [0.42, 0.5, gun],
        ],
        { n: 12, wear: 0.2 }
      )
      crate(b, gun, [0, -0.3, 0], [1.5, 0.42, 0.62], none, 0.03)
      // Counterweights and the toothed elevation sector
      for (const s of sides) {
        crate(b, steel, [s * 0.6, -0.72, -0.42], [0.12, 1.1, 0.24], [0.5, 0, 0], 0.02)
        crate(b, orange, [s * 0.6, -1.22, -0.72], [0.3, 0.42, 0.62], [0.5, 0, 0], 0.03)
      }
      // Feed horn, quadripod and subreflector
      lathe(
        b,
        [
          [0.36, 0.44],
          [0.62, 0.4, grey],
          [0.62, 0.27, dark],
          [1.12, 0.2, hull],
          [1.3, 0.27, steel],
          [1.3, 0.2, gun],
          [1.1, 0.02, black],
        ],
        { n: 12 }
      )
      radial(
        b,
        4,
        () => {
          rod(b, hull, [0, cup(2.05), 2.05], [0, 2.72, 0.2], 0.034, 4, 0.85, 1.1)
          crate(b, dark, [0, cup(2.05) + 0.03, 2.05], [0.16, 0.07, 0.16], none, 0)
        },
        0.5
      )
      lathe(
        b,
        [
          [2.5, 0.05],
          [2.64, 0.48, grey],
          [2.7, 0.48, orange],
          [2.9, 0.3, steel],
          [3.02, 0.3, dark],
          [3.02, 0, gun],
        ],
        { n: 12 }
      )
      for (const a of [0, PI])
        b.at(none, [0, a, 0], () => lamp(b, alarm, [0, cup(R) + 0.07, R], [0.09, 0.09, 0.09]))
    })
  })
}

// ---- propellant depot -------------------------------------------------------------------------------
function cryo(b, x, z, r, label) {
  b.at([x, 0, z], none, () => {
    for (const [i, j] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      rod(b, steel, [i * r * 0.74, -0.3, j * r * 0.74], [i * r * 0.7, 1.3, j * r * 0.7], 0.07, 5, 0.8)
      slab(b, concrete, [i * r * 0.74, 0, j * r * 0.74], [0.42, 0.3, 0.42])
    }
    for (const s of sides) {
      rod(b, steel, [-r * 0.72, 0.2, s * r * 0.72], [r * 0.72, 1.1, s * r * 0.72], 0.03, 4)
      rod(b, steel, [s * r * 0.72, 0.2, -r * 0.72], [s * r * 0.72, 1.1, r * 0.72], 0.03, 4)
    }
    const q = r * 0.7
    lathe(
      b,
      [
        [0.62, 0],
        [0.72, q * 0.7, grey],
        [0.95, r * 0.92, grey],
        [1.25, r, hull],
        [1.34, r, dark],
        [2.7, r, hull],
        [3.25, r, blue],
        [4.5, r, hull],
        [4.6, r, steel],
        [4.95, r * 0.9, frost],
        [5.2, r * 0.6, frost],
        [5.32, 0, frost],
      ],
      { n: 10, seam: 0.05, wear: 0.22 }
    )
    stencil(b, label, 0, 3.0, r + 0.012, 0.32, pale)
    can(b, gun, [0, 5.42, 0], 0.13, 0.26, none, 6)
    rod(b, steel, [0, 5.5, 0], [0.32, 5.5, 0], 0.035, 4)
    if (r > 1) ladder(b, 0, -r - 0.12, 0.5, 5.1, 0.4)
  })
}
// Transfer skid: valve cabinet, three pressure bottles, manifold and a hose reel on a steel bed.
function skid(b) {
  slab(b, dark, [0, 0.2, 0], [1.9, 0.22, 1.15])
  for (const x of sides) slab(b, concrete, [x * 0.7, 0, 0], [0.3, 0.24, 1.2])
  crate(b, steel, [-0.5, 1.08, -0.05], [0.72, 1.55, 0.7], none, 0.03, { sit: true })
  plates(b, hull, -0.5, 1.12, 0.305, 0.62, 1.4, 1, 2, { vary: 0.25 })
  scuff(b, -0.5, 1.1, 0.316, 0.6, 1.4, 7, hull, 3)
  patch(b, -0.5, 1.55, 0.32, 0.44, 0.3, black)
  lamp(b, cool, [-0.56, 1.57, 0.322], [0.24, 0.13, 0.006])
  lamp(b, amber, [-0.34, 1.6, 0.322], [0.05, 0.05, 0.006])
  hazard(b, yellow, -0.5, 0.44, 0.32, 0.6, 0.1, 6)
  for (let i = 0; i < 3; i++)
    lathe(
      b,
      [
        [0.3, 0.14],
        [1.4, 0.14, i ? grey : blue],
        [1.52, 0.06, grey],
        [1.64, 0.05, dark],
      ],
      { n: 6, p: [0.12 + i * 0.31, 0, -0.32], wear: 0.2 }
    )
  pipe(
    b,
    steel,
    [
      [-0.12, 1.68, -0.32],
      [0.9, 1.68, -0.32],
    ],
    0.035
  )
  pipe(
    b,
    frost,
    [
      [-0.12, 0.75, 0.18],
      [0.55, 0.75, 0.18],
      [0.55, 0.36, 0.3],
      [0.95, 0.36, 0.3],
    ],
    0.055,
    6
  )
  // Reel of armoured hose, coupling parked on its hook
  lathe(
    b,
    [
      [-0.12, 0.4],
      [-0.1, 0.36, steel],
      [0.1, 0.36, black],
      [0.12, 0.4, steel],
      [0.12, 0, steel],
    ],
    { n: 12, p: [0.42, 0.98, 0.34], r: forward }
  )
  can(b, dark, [0.42, 0.98, 0.48], 0.14, 0.05, forward, 6)
  for (let i = 0; i < 3; i++)
    b.at([0.42, 0.98, 0.476], [0, 0, (i * PI) / 3], () => patch(b, 0, 0, 0, 0.72, 0.045, dark))
  pipe(
    b,
    black,
    [
      [0.78, 0.95, 0.34],
      [0.84, 0.5, 0.42],
      [0.98, 0.34, 0.5],
      [1.1, 0.55, 0.45],
      [1.02, 1.05, 0.3],
    ],
    0.04
  )
  rod(b, yellow, [1.02, 1.02, 0.3], [1, 1.28, 0.26], 0.06, 6)
}
export function depot(b) {
  prop(
    b,
    {
      seed: 23,
      dust: 2.3,
      shade: (p) => (p.z > 1 && p.y < 3.4 ? 0.72 : 1),
      lamps: [
        [-1.9, 3.2, 2.7, 3.6, warm, 2],
        [1.9, 3.2, 2.7, 3.6, warm, 2],
        [-0.3, 2.9, 0.6, 2.2, warm, 1.3],
      ],
    },
    () => {
      // Crew module on jacks: plated shell, lit slit windows, airlock with steps, roof plant
      b.at([-1.9, 0, -1.75], none, () => {
        for (const x of [-1.9, 1.9])
          for (const z of sides) {
            rod(b, steel, [x, -0.4, z * 1.1], [x, 0.75, z * 1.1], 0.1, 5)
            slab(b, concrete, [x, 0, z * 1.1], [0.5, 0.26, 0.5])
          }
        slab(b, dark, [0, 0.72, 0], [5.1, 0.26, 3])
        crate(b, hull, [0, 2.1, 0], [5, 2.5, 2.9], none, 0.12, { edge: 1.25 })
        for (const s of sides)
          b.at(none, [0, s < 0 ? PI : 0, 0], () => {
            plates(b, hull, 0, 2.08, 1.455, 4.5, 2.0, 6, 2, { vary: 0.32 })
            scuff(b, 0, 2.08, 1.47, 4.4, 1.9, 14, hull, 9)
            patch(b, 0, 2.46, 1.475, 3.3, 0.46, black)
            for (let i = 0; i < 4; i++) {
              if (i - 1 || s < 0)
                lamp(b, i === 2 ? 0xffc067 : warm, [i * 0.8 - 1.2, 2.46, 1.48], [0.6, 0.26, 0.02])
              else patch(b, i * 0.8 - 1.2, 2.46, 1.485, 0.6, 0.26, gun)
            }
            patch(b, 0, 2.76, 1.49, 3.4, 0.05, pale)
            patch(b, 0, 1.3, 1.475, 4.5, 0.16, blue)
          })
        b.at([-2.5, 0, 0], [0, -PI / 2, 0], () => {
          plates(b, hull, 0, 2.08, 0.005, 2.4, 2, 3, 2)
          louvre(b, 0.5, 2.2, 0.03, 0.8, 0.9, 8)
        })
        b.at([1.6, 0, 1.5], none, () => {
          // airlock
          crate(b, grey, [0, 1.85, 0.18], [1.25, 2.05, 0.5], none, 0.07)
          patch(b, 0, 1.8, 0.44, 0.86, 1.62, gun)
          crate(b, hull, [0, 1.8, 0.46], [0.74, 1.5, 0.08], none, 0.05)
          patch(b, 0, 2.14, 0.505, 0.3, 0.3, black)
          lamp(b, warm, [0, 2.14, 0.505], [0.22, 0.22, 0.01])
          can(b, yellow, [0.2, 1.65, 0.52], 0.09, 0.05, forward, 8)
          lamp(b, amber, [0, 2.98, 0.42], [0.5, 0.07, 0.08])
          crate(b, steel, [0, 0.76, 0.8], [1.3, 0.07, 1], none, 0.015)
          for (let i = 0; i < 3; i++) slab(b, steel, [0, 0.55 - 0.22 * i, 1.42 + 0.26 * i], [1.1, 0.05, 0.26])
          for (const s of sides)
            pipe(
              b,
              yellow,
              [
                [s * 0.6, 0.78, 0.6],
                [s * 0.6, 1.7, 0.6],
                [s * 0.6, 1.7, 1.28],
                [s * 0.55, 0.9, 2],
              ],
              0.028,
              4
            )
        })
        // Roof: radiators, ducting, whip aerials
        for (let i = 0; i < 3; i++)
          b.at([-1.6 + i * 1.15, 3.75, -0.35], [0.5, 0, 0], () => {
            slab(b, grey, [0, 0, 0], [1, 0.05, 1.5])
            b.at([0, 0.03, 0], [-PI / 2, 0, 0], () =>
              plates(b, hull, 0, 0, 0, 0.96, 1.46, 5, 1, { back: gun, gap: 0.04, vary: 0.3 })
            )
            rod(b, steel, [0, 0, 0.5], [0, -0.62, 0.24], 0.03, 4)
            rod(b, steel, [0, 0, -0.5], [0, -0.2, -0.44], 0.03, 4)
          })
        lathe(
          b,
          [
            [3.3, 0.42],
            [3.85, 0.42, grey],
            [3.85, 0.34, steel],
            [3.8, 0, gun],
          ],
          { n: 9, p: [1.7, 0, -0.5] }
        )
        pipe(
          b,
          steel,
          [
            [1.7, 3.55, 0.05],
            [1.7, 3.5, 0.8],
            [0.6, 3.45, 0.8],
            [-1.9, 3.45, 0.8],
          ],
          0.07
        )
        rod(b, steel, [2.2, 3.3, 0.9], [2.2, 6.5, 0.9], 0.035, 4, 1, 1, 0.015)
        rod(b, steel, [1.95, 5.6, 0.9], [2.45, 5.6, 0.9], 0.015, 3)
        beacon(b, -2.1, 3.35, 1)
      })
      // Tank farm and the manifold that feeds the pumps
      cryo(b, 2.05, -2.75, 1.05, 'LOX')
      cryo(b, 4.05, -1.5, 0.92, 'H2')
      pipe(
        b,
        frost,
        [
          [2.05, 0.72, -1.8],
          [2.05, 0.42, -1.1],
          [2.05, 0.42, -0.5],
          [2.55, 0.42, 0.3],
          [2.55, 0.42, 1.7],
        ],
        0.09,
        6
      )
      pipe(
        b,
        steel,
        [
          [4.05, 0.72, -0.7],
          [4.05, 0.42, -0.3],
          [2.95, 0.42, 0.3],
          [2.95, 0.42, 1.7],
        ],
        0.07,
        6
      )
      for (const [x, z] of [
        [2.55, 0.8],
        [2.95, 1.1],
      ]) {
        slab(b, dark, [x, 0.42, z], [0.26, 0.26, 0.2])
        rod(b, steel, [x, 0.42, z], [x, 0.84, z], 0.025, 4)
        can(b, red, [x, 0.82, z], 0.13, 0.03, none, 8)
      }
      // Service canopy: two trestles, a lattice girder front and back, thin roof sheets, light strips
      b.at([0, 0, 2.5], none, () => {
        for (const s of sides) {
          b.at([s * 3.95, 0, 0], none, () => {
            lattice(b, steel, [0.2, 0.6], [0.2, 0.45], 0.1, 3.3, 3, 0.055, { k: 3 })
            slab(b, concrete, [0, -0.05, 0], [0.8, 0.5, 1.6])
            b.at([0, 0.2, 0.86], [-0.04, 0, 0], () => {
              slab(b, gun, [0, 0.75, -0.06], [0.56, 1, 0.08])
              hazard(b, yellow, 0, 0.75, -0.015, 0.5, 0.94, 3)
            })
          })
          b.at([s * 1.95, 0, 0.1], none, () => skid(b), [s, 1, 1])
          rod(b, steel, [s * 3.75, 2.3, 0], [s * 2.6, 3.3, 0], 0.05)
          if (s > 0)
            b.at([0, 3.52, 1.1], [0, 0, -PI / 2], () =>
              lattice(b, steel, [0.2, 0.1], [0.2, 0.1], -4.4, 4.4, 8, 0.045, { k: 3, open: [1] })
            )
          rod(b, steel, [-4.4, 3.52 + s * 0.2, -1.15], [4.4, 3.52 + s * 0.2, -1.15], 0.05, 4)
          lamp(b, warm, [s * 1.9, 3.26, 0.1], [2.2, 0.04, 0.13])
          crate(b, gun, [s * 1.9, 3.31, 0.1], [2.4, 0.07, 0.3], none, 0)
        }
        for (let i = 0; i < 5; i++) slab(b, dark, [-4 + 2 * i, 3.52, 0], [0.09, 0.34, 2.2])
        for (let i = 0; i < 6; i++)
          if (i !== 4)
            slab(
              b,
              i % 2 ? hull : grey,
              [-3.75 + 1.5 * i, 3.76 + 0.012 * (i % 2), 0],
              [1.52, 0.05, 2.75],
              [0, 0, 0.012 * ((i % 3) - 1)],
              0.6
            ) // one sheet has gone
        // Fascia plate on the girder, bolted off centre
        crate(b, gun, [-2.2, 3.52, 1.27], [3.1, 0.52, 0.06], none, 0.015)
        plates(b, hull, -2.2, 3.52, 1.302, 3, 0.44, 3, 1, { vary: 0.3 })
        patch(b, -3.1, 3.52, 1.316, 1, 0.44, blue)
        stencil(b, 'F-2', -2.1, 3.52, 1.318, 0.28)
        scuff(b, -1.9, 3.52, 1.317, 2.4, 0.42, 9)
        crate(b, steel, [2.6, 3.98, -0.3], [1.1, 0.4, 0.9], none, 0.03, { sit: true })
        pipe(
          b,
          gun,
          [
            [2.1, 3.9, -0.3],
            [1.2, 3.86, -0.3],
            [1.2, 3.86, -1.3],
            [1.2, 3.3, -2.4],
          ],
          0.05
        )
        beacon(b, -4.2, 3.78, 1)
        beacon(b, 4.2, 3.78, 1)
      })
    }
  )
}

// ---- vacuum lander ----------------------------------------------------------------------------------
export function rocket(b) {
  prop(
    b,
    {
      seed: 37,
      dust: 1.3,
      soot: (p) => 0.85 * clamp(1.35 - p.y / 2.9) * (p.x * p.x + p.z * p.z < 6 ? 1 : 0.35),
      lamps: [[0, 11, 3, 2.4, warm, 1.2]],
    },
    () => {
      // Three nozzles under a thrust frame
      radial(b, 3, () => {
        const bell = [
          [0.55, 0.62],
          [0.62, 0.61, steel],
          [1, 0.5, dark],
          [1.4, 0.33, gun],
          [1.65, 0.2, gun],
          [2.05, 0.22, dark],
        ]
        lathe(b, bell, { n: 12, p: [0, 0, 0.72] })
        lathe(
          b,
          [0, 2, 4].map((k) => [bell[k][0], bell[k][1] - 0.02, k && black]),
          { n: 12, p: [0, 0, 0.72], flip: true }
        )
        pipe(
          b,
          grey,
          [
            [0.3, 1.5, 0.8],
            [0.42, 1.75, 0.55],
            [0.2, 2.1, 0.4],
          ],
          0.05
        )
        rod(b, steel, [-0.25, 1.35, 0.95], [-0.5, 2.1, 1.1], 0.04, 4)
      })
      lathe(
        b,
        [
          [1.95, 0],
          [1.95, 1.3, gun],
          [2.2, 1.72, dark],
          [2.35, 1.85, steel],
        ],
        { n: 8, turn: 0.5 }
      )
      // Descent stage: eight bays, alternately crinkled foil and plated equipment
      lathe(
        b,
        [
          [2.35, 1.85],
          [2.42, 1.92, dark],
          [2.42, 1.84, dark],
          [4.3, 1.84, gun],
          [4.3, 1.95, dark],
          [4.42, 1.95, grey],
          [4.42, 1.2, dark],
        ],
        { n: 8, turn: 0.5 }
      )
      radial(b, 8, (i) => {
        const z = 1.84 * Math.cos(PI / 8) + 0.02,
          w = 1.3,
          f = []
        if (i % 2) {
          // Creased Mylar: a jittered mesh whose facets each tilt and glint their own way
          const G = 5,
            V = 8,
            P = Array.from({ length: (G + 1) * (V + 1) }, (_, k) => {
              const x = k % (G + 1),
                y = (k / (G + 1)) | 0,
                e = 0.55 * (x % G && 1),
                g = 0.55 * (y % V && 1)
              return [
                (x / G - 0.5 + ((rnd() - 0.5) * e) / G) * w,
                2.44 + ((y + (rnd() - 0.5) * g) / V) * 1.86,
                z + 0.05 * rnd(),
              ]
            })
          for (let x = 0; x < G; x++)
            for (let y = 0; y < V; y++) {
              const k = y * (G + 1) + x,
                q = [P[k], P[k + 1], P[k + G + 2], P[k + G + 1]],
                d = (x + y) % 2
              for (const t of d
                ? [
                    [0, 1, 2],
                    [0, 2, 3],
                  ]
                : [
                    [0, 1, 3],
                    [1, 2, 3],
                  ]) {
                const g = rnd()
                f.push([
                  t.map((i) => q[i]),
                  [1.1 * (rnd() - 0.5), 1.2 * (rnd() - 0.5), 1],
                  g > 0.9 ? 0xc2a468 : foil,
                  0.4 + 0.8 * g * g,
                ])
              }
            }
          put(b, f)
        } else {
          plates(b, i % 4 ? hull : grey, 0, 3.36, z, 1.3, 1.76, 2, 2, { vary: 0.3 })
          scuff(b, 0, 3.36, z + 0.015, 1.2, 1.7, 5, hull, 3)
          if (i % 4) louvre(b, 0, 3.75, z + 0.02, 0.95, 0.6, 7)
          else {
            crate(b, steel, [0, 2.95, z + 0.1], [0.9, 0.6, 0.24], none, 0.03)
            lamp(b, amber, [0.34, 3.12, z + 0.23], [0.06, 0.06, 0.02])
          }
        }
      })
      // Legs: telescopic main strut, two drag struts, crushable pad
      radial(
        b,
        4,
        (i) => {
          const pad = [0, 0.22, 3.55]
          lathe(
            b,
            [
              [-0.12, 0.4],
              [0.02, 0.5, steel],
              [0.12, 0.5, grey],
              [0.2, 0.1, dark],
            ],
            { n: 9, p: [0, 0, 3.55] }
          )
          rod(b, steel, pad, [0, 2.45, 2.62], 0.075, 6, 0.8, 1.2)
          rod(b, hull, [0, 2.2, 2.72], [0, 4.25, 1.9], 0.13, 8, 0.95, 1.1)
          can(b, red, [0, 2.32, 2.67], 0.15, 0.16, [-0.4, 0, 0], 8)
          for (const s of sides) {
            rod(b, steel, pad, [s * 0.62, 2.45, 1.76], 0.05, 5)
            rod(b, steel, [s * 0.6, 4.25, 1.78], [0, 3.2, 2.33], 0.04, 4)
          }
          if (i === 0) b.at([0, 0, 0], [-0.4, 0, 0], () => ladder(b, 0, 3.42, 1.75, 4.9, 0.44, grey))
        },
        0.5
      )
      // Main tank in its strut cage
      lathe(
        b,
        [
          [4.42, 0.7],
          [4.62, 1.15, grey],
          [4.9, 1.4, grey],
          [6.2, 1.42, pale],
          [6.25, 1.43, gun],
          [7.4, 1.42, pale],
          [7.8, 1.2, grey],
          [8.05, 0.8, dark],
        ],
        { n: 16, seam: 0.04, wear: 0.2 }
      )
      radial(
        b,
        8,
        (i) => {
          const a = (i % 2 ? 1 : -1) * 0.62
          rod(b, steel, [-a, 4.42, 1.62], [a, 8.1, 1.42], 0.045, 5, 0.8, 1.1)
        },
        0.5
      )
      for (const [a, w, c] of [
        [0.62, 0.09, hull],
        [1.05, 0.05, foil],
        [3.6, 0.09, hull],
        [4.2, 0.05, gun],
      ])
        b.at(none, [0, a, 0], () =>
          pipe(
            b,
            c,
            [
              [0, 4.4, 1.3],
              [0, 4.75, 1.56],
              [0, 7.7, 1.56],
              [0, 8.15, 1.3],
            ],
            w,
            6
          )
        )
      // Crew module
      lathe(
        b,
        [
          [8.05, 0.8],
          [8.05, 1.64, gun],
          [8.22, 1.64, steel],
          [9.05, 1.6, hull],
          [9.38, 1.6, red],
          [10.55, 1.6, hull],
          [10.7, 1.62, steel],
          [12.1, 0.98, hull],
          [12.16, 1, gun],
          [12.5, 0.82, grey],
          [12.56, 0.62, gun],
          [12.88, 0.62, steel],
          [12.88, 0.42, hull],
          [12.7, 0.4, black],
          [12.7, 0, gun],
        ],
        { n: 16, seam: 0.045, wear: 0.2 }
      )
      b.at([0, 0, 0], none, () => {
        // hatch, windows and porch on the front
        crate(b, grey, [0, 9.62, 1.56], [1.02, 1.6, 0.22], none, 0.08)
        crate(b, hull, [0, 9.62, 1.68], [0.78, 1.32, 0.08], none, 0.06)
        patch(b, 0, 9.92, 1.725, 0.34, 0.34, black)
        lamp(b, warm, [0, 9.92, 1.725], [0.25, 0.25, 0.012])
        can(b, red, [0.22, 9.4, 1.74], 0.07, 0.05, forward, 8)
        crate(b, steel, [0, 8.72, 2], [1.3, 0.06, 0.85], none, 0)
        for (const s of sides) {
          pipe(
            b,
            grey,
            [
              [s * 0.62, 8.75, 1.6],
              [s * 0.62, 9.6, 2.4],
              [s * 0.62, 8.75, 2.4],
            ],
            0.025,
            4
          )
          rod(b, steel, [s * 0.5, 8.7, 2.35], [s * 0.5, 8.1, 1.62], 0.035, 4)
        }
        lamp(b, cool, [0, 10.55, 1.72], [0.4, 0.06, 0.06])
        for (const s of sides)
          b.at(none, [0, s * 0.62, 0], () =>
            b.at([0, 11.32, 1.375], [-0.43, 0, 0], () => {
              patch(b, 0, 0, 0.02, 0.62, 0.52, gun, 1, -0.04)
              patch(b, 0, 0, 0.03, 0.5, 0.4, 0x0c1a26)
              lamp(b, 0xffc67a, [0, -0.09, 0.034], [0.42, 0.13, 0.004])
              patch(b, -0.08, 0.1, 0.036, 0.24, 0.05, 0x8fb4c8)
            })
          )
      })
      b.at(none, [0, PI, 0], () => {
        plates(b, grey, 0, 9.75, 1.62, 1.1, 1.3, 2, 2)
        louvre(b, 0, 10, 1.64, 0.8, 0.5, 6)
      })
      for (const a of [0.75, PI - 0.75])
        b.at(none, [0, a, 0], () =>
          'H12'.split('').forEach((g, i) => stencil(b, g, 0, 6.95 - 0.5 * i, 1.44, 0.4, gun))
        )
      // Thruster quads
      radial(
        b,
        4,
        () => {
          slab(b, grey, [0, 8.78, 1.7], [0.34, 0.34, 0.3])
          for (const [x, y, r] of [
            [0.24, 0, [0, 0, -PI / 2]],
            [-0.24, 0, across],
            [0, 0.24, none],
            [0, -0.24, [PI, 0, 0]],
          ])
            lathe(
              b,
              [
                [-0.08, 0.04],
                [0.1, 0.1, dark],
                [0.02, 0, black],
              ],
              { n: 4, p: [x, 8.78 + y, 1.76], r }
            )
        },
        0.5
      )
      // Body radiators on booms, then the mast
      for (const s of sides)
        b.at([s * 1.6, 9.85, -0.2], none, () => {
          rod(b, steel, [0, 0.45, 0], [s * 0.5, 0.45, 0], 0.05)
          rod(b, steel, [0, -0.45, 0], [s * 0.5, -0.45, 0], 0.05)
          slab(b, pale, [s * 1.3, 0, 0], [1.7, 1.9, 0.07])
          for (const d of sides)
            b.at([s * 1.3, 0, 0], [0, d < 0 ? PI : 0, 0], () =>
              plates(b, hull, 0, 0, 0.036, 1.62, 1.8, 7, 3, { gap: 0.05, back: dark, vary: 0.35 })
            )
          slab(b, red, [s * 2.13, 0, 0], [0.06, 1.92, 0.1])
        })
      rod(b, steel, [0.62, 12.4, -0.35], [0.62, 13.85, -0.35], 0.03, 4, 1, 1, 0.012)
      b.at([-0.62, 12.95, -0.2], [0.9, -0.5, 0], () => {
        const cup = [
          [0, 0.03],
          [0.05, 0.2, hull],
          [0.16, 0.4, hull],
        ]
        lathe(b, cup, { n: 10, flip: true })
        lathe(b, cup, { n: 10 })
        rod(b, dark, [0, 0, 0], [0, 0.36, 0], 0.02, 3)
      })
      rod(b, steel, [-0.6, 12.3, -0.2], [-0.62, 12.95, -0.2], 0.04, 4)
      beacon(b, 0, 12.92, -0.5)
    }
  )
}

// ---- tracked manipulator ----------------------------------------------------------------------------
// Box-section link between two points in the y-z plane.
function link(b, c, x, [y, z], [Y, Z], w, h) {
  crate(
    b,
    c,
    [x, (y + Y) / 2, (z + Z) / 2],
    [w, Math.hypot(Y - y, Z - z), h],
    [Math.atan2(Z - z, Y - y), 0, 0],
    0.022,
    { edge: 1.7, foot: 0.9 }
  )
}
export function robot(b) {
  prop(b, { seed: 41, dust: 1.05, k: 0.85, lamps: [[0.45, 1.7, 0.4, 1.3, warm, 1]] }, () => {
    // Crawler: the belt runs round a trapezium, grousers every other plate
    const path = [
      [0.02, -0.62],
      [0.02, 0.58],
      [0.3, 0.92],
      [0.5, 0.84],
      [0.56, -0.78],
      [0.34, -0.94],
      [0.02, -0.62],
    ]
    for (const s of sides)
      b.at([s * 0.68, 0, 0], none, () => {
        const f = []
        for (let i = 1; i < path.length; i++) {
          const [y, z] = path[i - 1],
            [Y, Z] = path[i],
            l = Math.hypot(Y - y, Z - z),
            n = [0, -(Z - z) / l, (Y - y) / l],
            m = Math.max(1, Math.round(l / 0.09))
          for (let k = 0; k < m; k++) {
            const e = k % 2 ? 0.03 : 0,
              P = (t, x) => [x, lerp(y, Y, t) + n[1] * e, lerp(z, Z, t) + n[2] * e]
            f.push([
              [P(k / m, -0.2), P(k / m, 0.2), P((k + 1) / m, 0.2), P((k + 1) / m, -0.2)],
              n,
              k % 2 ? steel : gun,
              1 - 0.3 * rnd(),
            ])
          }
        }
        for (const d of sides)
          for (const [i, j, k, l] of [
            [0, 1, 2, 3],
            [3, 4, 5, 0],
          ])
            f.push([[i, j, k, l].map((q) => [d * 0.17, ...path[q]]), [d, 0, 0], black])
        put(b, f)
        for (const [y, z, r] of [
          [0.33, 0.7, 0.17],
          [0.35, -0.72, 0.17],
          [0.2, -0.4, 0.14],
          [0.2, 0, 0.14],
          [0.2, 0.38, 0.14],
        ]) {
          can(b, steel, [s * 0.18, y, z], r, 0.05, across, 10)
          can(b, dark, [s * 0.21, y, z], r * 0.45, 0.05, across, 6)
        }
        crate(b, dark, [0, 0.63, 0], [0.44, 0.05, 1.5], none, 0.012)
        slab(b, yellow, [s * 0.225, 0.63, 0], [0.015, 0.07, 1.5])
        rod(b, dark, [s * 0.2, 0.36, -0.6], [s * 0.2, 0.4, 0.55], 0.045, 4)
      })
    crate(b, dark, [0, 0.5, 0], [0.98, 0.38, 1.35], none, 0.04)
    crate(b, steel, [0, 0.42, 0.74], [0.8, 0.22, 0.16], [0.3, 0, 0], 0.02)
    b.at([0, 0.6, 0.68], none, () => hazard(b, yellow, 0, -0.02, 0.01, 0.86, 0.13, 8))
    // Slewing ring, machinery house, battery and counterweight
    can(b, steel, [0, 0.74, 0], 0.44, 0.12, none, 16)
    can(b, gun, [0, 0.82, 0], 0.38, 0.08, none, 16)
    crate(b, yellow, [-0.06, 1.06, -0.2], [0.72, 0.42, 0.86], none, 0.05, { edge: 1.35 })
    crate(b, dark, [-0.06, 1.02, -0.7], [0.84, 0.5, 0.24], none, 0.04)
    b.at([-0.06, 1.06, -0.2], none, () => {
      for (const s of sides)
        b.at([s * 0.362, 0, 0], [0, (s * PI) / 2, 0], () => {
          louvre(b, 0.16 * s, 0.03, 0, 0.36, 0.24, 5)
          scuff(b, -0.2 * s, 0, 0.003, 0.3, 0.36, 12, yellow, 0, 0.4)
          stencil(b, '07', -0.22 * s, 0.03, 0.004, 0.17)
        })
      plates(b, steel, 0, 0, 0.435, 0.6, 0.3, 3, 1, { gap: 0.015 })
    })
    b.at([-0.06, 1.02, -0.822], [0, PI, 0], () => hazard(b, yellow, 0, -0.12, 0, 0.76, 0.12, 7))
    can(b, grey, [-0.2, 1.34, -0.32], 0.12, 0.16, none, 8)
    can(b, gun, [-0.2, 1.45, -0.32], 0.08, 0.1, none, 8)
    // Arm: shoulder, boom, elbow, stick, wrist
    const S = [1.2, 0.12],
      E = [2.08, -0.3],
      W = [1.62, 0.86],
      x = 0.12
    for (const s of sides) crate(b, steel, [x + s * 0.17, 1.12, 0.1], [0.07, 0.42, 0.36], none, 0.02)
    link(b, yellow, x, S, E, 0.2, 0.22)
    link(b, yellow, x, E, W, 0.15, 0.17)
    for (const [[y, z], [Y, Z], w, h] of [
      [S, E, 0.1, 0.17],
      [E, W, 0.075, 0.13],
    ])
      for (const s of sides)
        b.at([x + s * (w + 0.004), (y + Y) / 2, (z + Z) / 2], [Math.atan2(Z - z, Y - y), 0, 0], () =>
          b.at(none, [0, (s * PI) / 2, 0], () => {
            scuff(b, 0, 0, 0, h * 0.9, 0.6, 12, yellow, 0, 0.4)
            patch(b, 0, 0.24, 0.001, h, 0.07, gun)
            patch(b, 0, -0.24, 0.001, h, 0.07, gun)
          })
        )
    for (const [q, r, w] of [
      [S, 0.14, 0.46],
      [E, 0.13, 0.3],
      [W, 0.09, 0.24],
    ]) {
      can(b, dark, [x, ...q], r, w, across, 12)
      can(b, grey, [x, ...q], r * 0.5, w + 0.05, across, 6)
    }
    const ram = (a, d, m = 0.55) => {
      const q = a.map((v, i) => lerp(v, d[i], m))
      rod(b, gun, a, q, 0.05, 6)
      rod(b, pale, q, d, 0.026, 5, 1.3)
    } // chromed piston
    ram([x - 0.16, 1.02, 0.32], [x - 0.16, 1.72, -0.05])
    ram([x, 2.2, -0.2], [x, 1.95, 0.52], 0.6)
    rod(b, steel, [x, 2.08, -0.3], [x, 2.2, -0.2], 0.04, 4)
    pipe(
      b,
      black,
      [
        [x + 0.13, 1.3, -0.1],
        [x + 0.17, 1.75, -0.32],
        [x + 0.13, 2.12, -0.42],
        [x + 0.12, 2.14, -0.1],
        [x + 0.1, 1.8, 0.6],
      ],
      0.022,
      4
    )
    pipe(
      b,
      red,
      [
        [x + 0.1, 1.28, -0.12],
        [x + 0.13, 1.78, -0.35],
        [x + 0.1, 2.17, -0.44],
        [x + 0.09, 2.18, -0.1],
        [x + 0.08, 1.84, 0.6],
      ],
      0.014,
      4
    )
    // Three-finger grab, hanging open
    can(b, steel, [x, 1.44, 0.9], 0.08, 0.22, none, 8)
    can(b, dark, [x, 1.31, 0.9], 0.15, 0.1, none, 10)
    for (let i = 0; i < 3; i++)
      b.at([x, 1.28, 0.9], [0, (TAU * i) / 3, 0], () => {
        crate(b, grey, [0, -0.1, 0.16], [0.06, 0.26, 0.05], [-0.75, 0, 0], 0.01)
        crate(b, steel, [0, -0.29, 0.2], [0.05, 0.24, 0.04], [0.45, 0, 0], 0.01)
      })
    // Work light and survey mast
    rod(b, steel, [-0.38, 1.2, -0.05], [-0.38, 1.86, -0.05], 0.025, 4)
    crate(b, gun, [-0.38, 1.9, -0.02], [0.22, 0.14, 0.18], none, 0.02)
    lamp(b, warm, [-0.38, 1.9, 0.075], [0.16, 0.08, 0.01])
    rod(b, steel, [-0.32, 1.2, -0.62], [-0.32, 2.3, -0.62], 0.012, 3)
    b.at([0.24, 1.16, -0.62], none, () => beacon(b, 0, 0.1, 0, amber))
  })
}

// ---- start gantry -----------------------------------------------------------------------------------
// The road's centre line is at y=.5 here. Nothing between the legs hangs under LOW, 9.7 m over that line.
// The road banks and the ground falls away: up to 6.4 m under the centre line at a foot (Callisto), hence
// footings down to y=-8. lab/props/slope.mjs measures it for every course, clearance.mjs checks the opening.
// From the grid camera the frame ends about 12.5 m up, so the title sits low on the beam.
const OPEN = 12,
  LOW = 10.2
// Any other label is set in caps, scaled to fit the board, and the chevrons move out to make room.
export function arch(b, label = 'Io') {
  const X = OPEN + 1.1,
    N = 8,
    y0 = LOW,
    bow = (x) => 12.5 + 1.05 * (1 - (x / OPEN) ** 2)
  const bays = Array.from({ length: 5 }, (_, i) => [(i - 2) * 5, LOW - 0.2, 1.1, 4.2, warm, 1.5])
  prop(b, { seed: 53, base: -2.4, dust: 7, k: 0.62, lamps: bays }, () => {
    // Two pylons like tusks: the face towards the road is plumb, the outer face sweeps in
    for (const s of sides)
      b.at([s * X, 0, 0], none, () => {
        const at = (y, w, d, c, t) => [y, w, d, c, t, s * (w - 1.1), 0],
          e = -s
        loft(b, [
          at(-8, 1.55, 2.05),
          at(0.75, 1.55, 2.05, concrete, [0.95, 1.4]),
          at(1.15, 1.3, 1.8, concrete, [1.5, 1]),
          at(1.3, 1.12, 1.6, dark, 0.6),
          at(2.1, 1.08, 1.5, rust, [1.1, 0.5]),
          at(4.1, 0.95, 1.33, steel, [1.05, 0.5]),
          at(4.16, 1.01, 1.39, dark, [0.7, 1.5]),
          at(4.5, 0.99, 1.37, steel, [1.1, 0.45]),
          at(4.56, 0.92, 1.3, dark, [0.5, 0.62]),
          at(5.6, 0.86, 1.2, steel, 1),
          at(9.3, 0.78, 1.08, steel, [1.35, 0.5]),
          at(9.75, 1.3, 1.5, rust, [0.7, 0.75]),
          at(12.55, 1.3, 1.5, rust, [1.2, 1.55]),
          at(13, 1.04, 1.24, rust, [1.6, 1.15]),
        ])
        b.at([s * 0.45, 0.1, 2.056], none, () => hazard(b, orange, 0, 0, 0, 2.7, 0.72, 5))
        // Three broad chevrons on a board that leans back with the pylon
        b.at([s * -0.13, 5.6, 1.42], [-0.045, 0, 0], () => {
          crate(b, gun, [0, 0, 0], [1.62, 5.2, 0.26], none, 0.07)
          const f = [],
            P = (u, v) => [u * 0.6, v, 0.14]
          for (let i = 0; i < 3; i++)
            for (const d of sides) {
              const y = -1.62 + i * 1.5,
                g = [P(0, y + 0.72), P(d, y + 0.12), P(d, y - 0.42), P(0, y + 0.18)]
              f.push([
                d > 0 ? [g[0], g[3], g[2], g[1]] : g,
                front,
                i === 2 ? pale : orange,
                [1.15, 0.95, 0.75, 1],
              ])
            }
          put(b, f)
        })
        b.at([s * 0.2, 11.15, 1.508], none, () => {
          scuff(b, 0, 0, 0, 2.4, 2.7, 0, rust, 6, 3.4)
        })
        b.at([s * -0.13, 8.4, 1.17], [-0.045, 0, 0], () => scuff(b, 0, 0.1, 0, 1.2, 1.5, 0, steel, 4, 3))
        // One big lamp on each shoulder, and the red one on top
        loft(
          b,
          [
            [-0.42, 0.5, 0.3],
            [0.42, 0.62, 0.42, gun, [0.8, 1.3]],
          ],
          { p: [e * 0.1, 11.2, 1.78], r: [PI / 2 - 0.35, 0, 0] }
        )
        b.at([e * 0.1, 11.2, 1.78], [-0.35, 0, 0], () => lamp(b, cool, [0, 0, 0.43], [0.95, 0.62, 0.02]))
        loft(
          b,
          [
            [0, 0.34, 0.34],
            [0.3, 0.24, 0.24, gun, 1.2],
          ],
          { p: [s * 0.2, 13, 0] }
        )
        b.tube(alarm, [s * 0.2, 13.46, 0], 0.12, 0.17, 0.32, none, 6, -1)
      })
    // The beam swings up between them: a closed box girder, eight plates long
    const f = [],
      lx = (i) => -OPEN - 0.05 + ((2 * OPEN + 0.1) * i) / N,
      Z = 0.95,
      B = -1.05,
      q = 0.34
    for (let i = 0; i < N; i++) {
      const x = lx(i),
        w = lx(i + 1),
        y = bow(x),
        v = bow(w),
        t = i % 2 ? 0.84 : 1
      f.push(
        quad([x, y0, Z], [w, y0, Z], [w, y0 + 0.62, Z + 0.12], [x, y0 + 0.62, Z + 0.12], rust, [
          0.55 * t,
          0.55 * t,
          1.15 * t,
          1.15 * t,
        ]),
        quad([x, y0 + 0.62, Z], [w, y0 + 0.62, Z], [w, v - q, Z], [x, y - q, Z], steel, [
          0.5 * t,
          0.5 * t,
          1.05 * t,
          1.05 * t,
        ]),
        quad([x, y - q, Z], [w, v - q, Z], [w, v, Z - q], [x, y, Z - q], steel, 1.6 * t),
        quad([x, y, Z - q], [w, v, Z - q], [w, v, B], [x, y, B], dark, 1.2 * t),
        quad([w, y0, B], [x, y0, B], [x, y, B], [w, v, B], steel, [0.55 * t, 0.55 * t, t, t]),
        quad([x, y0, B], [w, y0, B], [w, y0, Z], [x, y0, Z], dark, t)
      )
    }
    for (let i = 1; i < N; i++) {
      const x = lx(i),
        y = bow(x)
      f.push(
        [
          [
            [x - 0.05, y0, Z + 0.004],
            [x + 0.05, y0, Z + 0.004],
            [x + 0.05, y0 + 0.62, Z + 0.125],
            [x - 0.05, y0 + 0.62, Z + 0.125],
          ],
          front,
          black,
          1,
        ],
        rect(x, (y0 + 0.62 + y - q) / 2, Z + 0.008, 0.09, y - q - y0 - 0.62, black)
      )
    } // plate joints
    put(b, f)
    for (const x of [-10.4, 10.6, -6.9])
      b.at([x, 11.2, Z + 0.01], none, () => scuff(b, 0, 0.05, 0, 2.1, 1, 0, steel, 4, 2.6))
    for (let i = 0; i < N; i++) {
      const x = lx(i) + 0.18,
        w = lx(i + 1) - 0.18
      lit(
        b,
        [
          [x, y0 - 0.01, Z - 0.32],
          [w, y0 - 0.01, Z - 0.32],
          [w, y0 - 0.01, Z - 0.02],
          [x, y0 - 0.01, Z - 0.02],
        ],
        warm
      )
    } // light over the road
    // Name board: heavy frame, higher in the middle than the beam behind it
    const y = 12.36,
      H = 1.16,
      W = 5.35,
      top = (x) => y + H + 0.55 - 0.55 * (x / W) ** 2,
      F = [],
      cols = [-W, -W / 2, 0, W / 2, W]
    for (let i = 0; i < 4; i++) {
      const [x, w] = [cols[i], cols[i + 1]],
        k = 0.26
      F.push(
        quad(
          [x, y - H, 1.2],
          [w, y - H, 1.2],
          [w, y - H + k, 1.52],
          [x, y - H + k, 1.52],
          steel,
          [0.5, 0.5, 1, 1]
        ),
        quad(
          [x, top(x) - k, 1.52],
          [w, top(w) - k, 1.52],
          [w, top(w), 1.3],
          [x, top(x), 1.3],
          steel,
          [1.1, 1.1, 1.7, 1.7]
        ),
        quad([x, top(x), 1.3], [w, top(w), 1.3], [w, top(w), 0.8], [x, top(x), 0.8], steel, 1.3),
        quad(
          [x, y - H + k, 1.44],
          [w, y - H + k, 1.44],
          [w, top(w) - k, 1.44],
          [x, top(x) - k, 1.44],
          black,
          [1.6, 1.6, 0.8, 0.8]
        ),
        quad([w, y - H, 0.8], [x, y - H, 0.8], [x, top(x), 0.8], [w, top(w), 0.8], gun, [0.8, 0.8, 1.2, 1.2])
      )
    }
    for (const s of sides) {
      const x = s * W,
        k = x - s * 0.26,
        g = [
          [x, y - H, 1.2],
          [x, top(x), 1.3],
          [k, top(x) - 0.2, 1.52],
          [k, y - H + 0.26, 1.52],
        ],
        h = [
          [x, y - H, 0.8],
          [x, y - H, 1.2],
          [x, top(x), 1.3],
          [x, top(x), 0.8],
        ]
      F.push(
        quad(...(s > 0 ? g : [...g].reverse()), steel, s > 0 ? [0.8, 1.5, 1.3, 0.8] : [0.8, 1.3, 1.5, 0.8]),
        quad(...(s > 0 ? h : [...h].reverse()), steel, 0.9)
      )
    }
    put(b, F)
    const Y = y + 0.13,
      half = label === 'Io' ? 2.15 : sign(b, label, 0, Y, 1.47, 8.6, 1.42) / 2
    if (label === 'Io') title(b, 0, Y, 1.47, 1.72)
    for (const s of sides)
      for (let i = 0; i < 2; i++)
        if (half + 0.4 + i * 0.78 < 4.5)
          patch(b, s * (half + 0.62 + i * 0.78), Y, 1.46, 0.42, 1.2, orange, [0.75, 0.75, 1.2, 1.2], 0.24)
    // Chequers in big squares, and the start lamps in hooded boxes under them
    for (const s of sides) {
      const c = 0.52,
        w = 6 * c,
        x = s * (W + 0.32 + w / 2),
        Q = LOW + 1.5,
        g = [rect(x, Q, 1.26, w, 3 * c, black)]
      crate(b, dark, [x, Q, 1.08], [w + 0.3, 3 * c + 0.3, 0.34], none, 0.08)
      for (let i = 0; i < 6; i++)
        for (let j = i % 2; j < 3; j += 2)
          g.push(rect(x + (i - 2.5) * c, Q + (j - 1) * c, 1.27, c, c, pale, [0.8, 0.8, 1.1, 1.1]))
      put(b, g)
      for (let i = 0; i < 3; i++)
        loft(
          b,
          [
            [-0.31, 0.5, 0.2],
            [0.31, 0.56, 0.27, gun, [1.5, 1]],
          ],
          { p: [s * (4.85 + i * 1.22), LOW + 0.3, 1.2] }
        )
    }
  })
}
// "Io" in backlit channel letters: capital I, small round o.
function title(b, x, y, z, h) {
  const w = h * 0.27,
    o = h * 0.36,
    f = (c, ...p) => b.face(c, ...p) // unlit faces: they glow
  const bar = (c, X, Y, W, H, Z) =>
    f(
      c,
      [X - W / 2, Y - H / 2, Z],
      [X + W / 2, Y - H / 2, Z],
      [X + W / 2, Y + H / 2, Z],
      [X - W / 2, Y + H / 2, Z]
    )
  const loop = (c, X, Y, r, R, Z) => {
    for (let i = 0; i < 24; i++) {
      const P = (q, k) => [X + Math.sin((TAU * q) / 24) * k, Y + Math.cos((TAU * q) / 24) * k, Z]
      f(c, P(i, r), P(i, R), P(i + 1, R), P(i + 1, r))
    }
  }
  const X = x - h * 0.46,
    Y = y - h / 2 + o,
    U = x + h * 0.34,
    t = h * 0.17,
    S = h * 0.68 // serifs, or it reads as a small L
  for (const [c, g, Z] of [
    [0x7a2404, 0.055, z],
    [0xfff4e2, 0, z + 0.03],
  ]) {
    bar(c, X, y, w + g * 2, h - 2 * t, Z)
    for (const q of sides) bar(c, X, y + (q * (h - t)) / 2, S + g * 2, t + g * 2, Z)
    loop(c, U, Y, o - w * 0.95 - g, o + g, Z)
  }
}
// Lit capitals. Strokes on a 4 x 6 grid as xy pairs, M and W on 6 x 6. Returns the width in metres.
const caps = {
  A: ['000516364540', '0242'],
  B: ['000636454433', '033342413000'],
  C: ['44453616050110304142'],
  D: ['00063645413000'],
  E: ['46060040', '0333'],
  F: ['460600', '0333'],
  G: ['4445361605011030414323'],
  H: ['0006', '4046', '0343'],
  I: ['0006'],
  J: ['4641301001'],
  K: ['0006', '460340'],
  L: ['060040'],
  M: ['0006336660'],
  N: ['00064046'],
  O: ['103041453616050110'],
  P: ['00063645433202'],
  Q: ['103041453616050110', '2240'],
  R: ['00063645433202', '2240'],
  S: ['44453616050413334241301001'],
  T: ['0646', '2026'],
  U: ['060110304146'],
  V: ['062046'],
  W: ['0610345066'],
  X: ['0640', '0046'],
  Y: ['062346', '2320'],
  Z: ['06460040'],
  0: ['103041453616050110'],
  1: ['052620', '0040'],
  2: ['0516364544010040'],
  3: ['051636454433424130100102', '1333'],
  4: ['30360242'],
  5: ['460603334241301001'],
  6: ['4536160501103041423303'],
  7: ['064610'],
  8: ['103041423313020110', '1304051636454433'],
  9: ['0110304145361605041343'],
  '/': ['0046'],
  '-': ['0333'],
}
function sign(b, text, x, y, z, W, H) {
  const list = [...text.normalize('NFD').toUpperCase()].filter((g) => caps[g] || g === ' '),
    w = 0.62,
    gap = 2.5
  const wide = (g) => (g === ' ' ? 1.2 : g === 'I' ? 0 : 'MW'.includes(g) ? 5.2 : 4)
  const total = list.reduce((n, g) => n + wide(g) + gap, 2 * w - gap)
  const v = Math.min(H / (6 + 2 * w), W / total / 0.74),
    u = Math.min(v, W / total) // condense to 74 %, only then shrink
  const clip = (p, k, m, e) =>
    p.flatMap((a, i) => {
      // keep e*a[k] <= e*m
      const c = p[(i + 1) % p.length],
        s = e * (m - a[k]),
        t = e * (m - c[k]),
        r = s >= 0 ? [a] : []
      if (s * t < 0) r.push(a.map((n, j) => n + ((c[j] - n) * s) / (s - t)))
      return r
    })
  let X = w - total / 2
  for (const g of list) {
    const G = wide(g),
      sx = G === 5.2 ? G / 6 : 1
    for (const line of caps[g] ?? []) {
      const p = []
      for (let i = 0; i < line.length; i += 2) p.push([line[i] * sx, +line[i + 1]])
      const n = p.length - 1,
        shut = p[0] + '' === p[n] + ''
      for (let i = 0; i < n; i++) {
        const [a, c] = [p[i], p[i + 1]],
          l = Math.hypot(c[0] - a[0], c[1] - a[1]),
          d = [(c[0] - a[0]) / l, (c[1] - a[1]) / l]
        // How far a stroke runs past its end: to the mitre at a bend, to the edge of the letter at a tip
        const past = (q, from, to) => {
          const tip = (q[1] === 0 || q[1] === 6) && d[1]
          if (!from || !to) return tip ? 2 : !d[1] && (q[0] === 0 || q[0] === G) ? w : 0
          const e = [to[0] - from[0], to[1] - from[1]],
            turn = Math.acos(Math.max(-1, Math.min(1, (e[0] * d[0] + e[1] * d[1]) / Math.hypot(...e))))
          return turn > 1.7 && tip ? 2 : Math.min(w * Math.tan(turn / 2), w * 1.2)
        }
        const A = past(a, p[i - 1] ?? (shut && p[n - 1]), a),
          C = past(c, c, p[i + 2] ?? (shut && p[1]))
        for (const [col, o, Z] of [
          [0x7a2404, 0.055 / v, z],
          [0xfff4e2, 0, z + 0.03],
        ]) {
          const r = w + o,
            at = (q, e, m) => [q[0] + d[0] * e - d[1] * m, q[1] + d[1] * e + d[0] * m]
          let f = [at(a, -A - o, r), at(a, -A - o, -r), at(c, C + o, -r), at(c, C + o, r)]
          for (const [k, m, e] of [
            [1, 6 + r, 1],
            [1, -r, -1],
            [0, G + r, 1],
            [0, -r, -1],
          ])
            f = clip(f, k, m, e)
          f = f.map((q) => [x + (X + q[0]) * u, y + (q[1] - 3) * v, Z])
          for (let k = 2; k < f.length; k++) b.face(col, f[0], f[k - 1], f[k])
        }
      }
    }
    X += G + gap
  }
  return total * u
}

// ---- track furniture --------------------------------------------------------------------------------
//   slipGate(b)              origin at the ring's centre, 3.48 m clear radius, faces +Z
//   powerCell(b)             origin at its middle, axis Y
//   jumpRamp(b,pt)           pt(x,along,h) -> point on the deck, the function road.js already has
//   boostPad(b,pt)           same, for the 4.2 x 5.2 m strip
//   markerPost(b,color,h)    origin on the road beside the rail
//   turnSign(b,way)          origin on the ground, way 1 points to +X
const aqua = 0x35dcf4,
  ice = 0xe6ffff,
  copper = 0x7d4d2b
// Unlit polygon with a colour per corner, for anything that glows or reflects.
export function lit(b, pts, ...cols) {
  b.face(0, ...pts)
  const o = b.rgb.length - pts.length * 3
  pts.forEach((_, i) => {
    const c = cols[i % cols.length]
    ;(c.length ? c : ink(c)).forEach((v, k) => {
      b.rgb[o + i * 3 + k] = v
    })
  })
}
// A colour in the light (k over 1) or going into shade, which on these moons is cold and never grey
const vat = new Map()
export function dye(c, k) {
  const key = c * 64 + Math.round(k * 20)
  if (!vat.has(key)) {
    const [r, g, b] = ink(c),
      s = Math.max(0, 1 - k)
    vat.set(key, [r * k, g * k, b * k + s * 0.012 + s * b * 0.25])
  }
  return vat.get(key)
}
export function slipGate(b) {
  const n = 24,
    r = 3.51,
    polar = (a, q, z) => [Math.sin(a) * q, Math.cos(a) * q, z]
  const lamps = Array.from({ length: 6 }, (_, i) => [...polar((TAU * i) / 6, 3.3, 0.55), 1.7, aqua, 1.6])
  prop(b, { seed: 61, base: -3.7, dust: 1.5, lamps }, () => {
    // A fat hoop in rust and steel. The bore is the field emitter, so it glows from both sides.
    lathe(
      b,
      [
        [-0.34, 3.72],
        [-0.36, 3.98, dark],
        [-0.2, 4.14, rust],
        [0.2, 4.14, rust],
        [0.36, 3.98, rust],
        [0.34, 3.72, gun],
      ],
      { n, r: forward, wear: 0.25, tone: (i, j) => (j === 4 ? 1.45 : j === 5 ? 1.5 : i % 2 ? 0.85 : 1) }
    )
    for (let i = 0; i < n; i++) {
      const g = i % 6 === 2,
        h = i % 6 === 3,
        A = (TAU * i) / n + (h ? 0.05 : 0),
        B = (TAU * (i + 1)) / n - (g ? 0.05 : 0) // dark breaks under the four jaws
      const band = (q, z, Q, Z, c, d) =>
        lit(b, [polar(A, q, z), polar(B, q, z), polar(B, Q, Z), polar(A, Q, Z)], c, c, d, d)
      band(3.74, 0.34, r + 0.1, 0.2, 0x0b6f9c, aqua)
      band(r + 0.1, 0.2, r, 0.06, 0xc4fbff, aqua)
      band(r, 0.06, 3.74, -0.34, aqua, 0x0e6388)
    }
    // Four jaws hold the hoop, larger than they need to be
    for (let i = 0; i < 4; i++)
      b.at(none, [0, 0, (TAU * (i + 0.5)) / 4], () => {
        loft(b, [
          [3.62, 0.42, 0.5],
          [3.86, 0.66, 0.6, gun, [0.8, 0.7]],
          [4.18, 0.6, 0.56, hull, [1.05, 1.5]],
          [4.32, 0.4, 0.38, hull, [1.6, 1.2]],
        ])
        patch(b, 0, 4, 0.592, 0.72, 0.15, orange, 1.1)
        lit(
          b,
          [
            [-0.2, 3.7, 0.545],
            [0.2, 3.7, 0.545],
            [0.2, 3.8, 0.585],
            [-0.2, 3.8, 0.585],
          ],
          amber
        )
      })
    // It stands on two splayed legs that run on below the surface, because the road may bank under the gate
    for (const s of sides)
      loft(
        b,
        [
          [-2.6, 0.3, 0.34],
          [0, 0.24, 0.28, steel, [1, 0.8]],
          [0.3, 0.4, 0.42, rust, [1.3, 0.9]],
          [1.05, 0.3, 0.34, rust, [1.5, 1]],
        ],
        { p: [s * 3.6, -3.6, -0.02], r: [0, 0, s * 0.34] }
      )
  })
}
export function powerCell(b) {
  prop(b, { seed: 67, dust: 1, k: 0, lamps: [[0, 0, 0, 1, amber, 2.2]] }, () => {
    const n = 6,
      P = (i, q, y) => [Math.sin((TAU * i) / n) * q, y, Math.cos((TAU * i) / n) * q]
    for (const s of sides) {
      const at = s < 0 ? none : [PI, 0, 0] // both ends are the same heavy cap
      lathe(
        b,
        [
          [-0.52, 0],
          [-0.52, 0.22, gun],
          [-0.45, 0.38, grey],
          [-0.3, 0.41, yellow],
          [-0.24, 0.3, dark],
        ],
        { n, r: at, wear: 0.1, tone: (i, j) => [1, 1, 1.5, 1, 0.7][j] }
      )
      for (let i = 0; i < n; i++)
        lit(
          b,
          [P(i, 0.25, s * 0.26), P(i + 1, 0.25, s * 0.26), P(i + 1, 0.31, 0), P(i, 0.31, 0)],
          0xff9a04,
          0xff9a04,
          0xfff3a8,
          0xfff3a8
        )
    }
    for (let i = 0; i < 3; i++)
      rod(b, steel, P(i * 2 + 0.5, 0.355, -0.3), P(i * 2 + 0.5, 0.355, 0.3), 0.06, 4, 1.4)
  })
}
// Builds in flat deck coordinates (x across, y over the deck, -z along the road), then lays every vertex on the
// caller's surface. The frame is only needed so that the baked sun falls on true directions.
function drape(b, pt, length, options, draw) {
  const V = (a) => new T.Vector3(...a),
    old = b.base,
    from = b.xyz.length
  const z = V(pt(0, 0))
      .sub(V(pt(0, length)))
      .normalize(),
    y = z
      .clone()
      .cross(V(pt(1, length / 2)).sub(V(pt(-1, length / 2))))
      .normalize()
  b.base = old.clone().multiply(new T.Matrix4().makeBasis(y.clone().cross(z), y, z).setPosition(...pt(0, 0)))
  const back = b.base.clone().invert()
  prop(b, options, draw)
  b.base = old
  for (let i = from; i < b.xyz.length; i += 3) {
    p0.fromArray(b.xyz, i).applyMatrix4(back)
    p0.set(...pt(p0.x, -p0.z, p0.y))
      .applyMatrix4(old)
      .toArray(b.xyz, i)
  }
}
const up = [0, 1, 0],
  flat = (x, X, z, Z, y, c, t) => [
    [
      [x, y, -z],
      [X, y, -z],
      [X, y, -Z],
      [x, y, -Z],
    ],
    up,
    c,
    t,
  ]
// Plated deck: seams, tyre-polished lanes, hazard edging that leans the way you drive.
function deck(b, w, l, rows, edge, c, stripe, lean, pitch = 0.5) {
  const f = [],
    W = ((w - edge) * 2) / 3,
    H = l / rows
  for (let i = 0; i < 4; i++) f.push(flat(-w, w, (l * i) / 4, (l * (i + 1)) / 4, 0, black))
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < 3; i++) {
      const x = -w + edge + W * i,
        t = (i === 1 ? 1.05 : 0.82) * (1 - 0.25 * rnd())
      f.push(
        flat(x + 0.02, x + W - 0.02, H * j + 0.025, H * (j + 1) - 0.025, 0.014, c, [
          t * 0.85,
          t * 0.85,
          t * 1.1,
          t * 1.1,
        ])
      )
    }
  const m = Math.round(l / pitch),
    k = l / m
  for (const s of sides)
    for (let i = 0; i < m; i++) {
      const a = s * (w - edge + 0.02),
        d = s * w,
        z = k * i,
        t = 1 - 0.4 * rnd()
      f.push([
        [
          [a, 0.016, -z],
          [a, 0.016, -z - k * 0.5],
          [d, 0.016, -Math.min(l, z + k * 0.5 + lean)],
          [d, 0.016, -z - lean],
        ],
        up,
        stripe,
        t,
      ])
    }
  put(b, f)
}
function chevrons(b, w, first, step, size, c, tip, n = 3) {
  for (let k = 0; k < n; k++)
    for (const s of sides) {
      const z = first + k * step,
        P = (x, a, y) => [s * x, y, -(z + a + (1 - x / w) * size)],
        q = size * 0.62
      put(b, [
        [
          [
            P(w + 0.08, -0.09, 0.024),
            P(0, -0.09, 0.024),
            P(0, q + 0.09, 0.024),
            P(w + 0.08, q + 0.09, 0.024),
          ],
          up,
          gun,
          0.7,
        ],
      ])
      lit(b, [P(w, 0, 0.036), P(0, 0, 0.036), P(0, q, 0.036), P(w, q, 0.036)], c, tip, tip, c)
      lit(
        b,
        [
          P(w * 0.94, q * 0.38, 0.05),
          P(0.0, q * 0.38, 0.05),
          P(0, q * 0.62, 0.05),
          P(w * 0.94, q * 0.62, 0.05),
        ],
        tip,
        ice
      )
    }
}
export function jumpRamp(b, pt) {
  const w = 3,
    l = 7,
    g = (z) => -0.15 * z - 0.06 // g: the road under the deck, in deck coordinates
  drape(
    b,
    pt,
    l,
    { seed: 71, base: -1.1, dust: 0.9, k: 0.5, lamps: [[0, 0.5, -3.5, 3.2, aqua, 0.5]] },
    () => {
      deck(b, w, l, 4, 0.46, 0x4b5158, yellow, 0.42, 1)
      chevrons(b, 2.2, 0.75, 2.9, 1.25, 0x0f9fca, 0x7ff2ff, 2)
      put(b, [flat(-w, w, 0, 0.26, 0.03, grey, 1.3)])
      // A solid wedge: closed cheeks with three broad ribs, a thick lip at the top
      for (const s of sides) {
        const f = [],
          Q = (z, y, x = 0) => [s * (w + x), y, -z],
          F = (a, d, e, h, c, t) => f.push([[a, d, e, h], [s, 0, 0], c, t])
        for (let i = 0; i < 3; i++) {
          const a = (l * i) / 3,
            d = (l * (i + 1)) / 3,
            z = d - 0.42,
            y = g(d) - 0.04
          F(Q(a, 0), Q(d, 0), Q(d, g(d)), Q(a, g(a)), rust, [1.2, 1.2, 0.5, 0.6])
          f.push([
            [Q(a, 0.012, 0.02), Q(d, 0.012, 0.02), Q(d, -0.13, 0.07), Q(a, -0.13, 0.07)],
            [s * 0.9, 0.44, 0],
            grey,
            [1.6, 1.6, 0.9, 0.9],
          ])
          F(Q(z, -0.13, 0.1), Q(d, -0.13, 0.1), Q(d, y, 0.16), Q(z, y, 0.16), steel, [1.2, 1.2, 0.55, 0.55])
          f.push([
            [Q(z, -0.13, 0), Q(z, -0.13, 0.1), Q(z, y, 0.16), Q(z, y, 0)],
            [0, 0, 1],
            steel,
            [1.3, 1.3, 0.6, 0.6],
          ])
        }
        put(b, f)
      }
      const lip = (y, z, Y, Z, n, c, t) => [
        [
          [-w, y, -z],
          [w, y, -z],
          [w, Y, -Z],
          [-w, Y, -Z],
        ],
        n,
        c,
        t,
      ]
      put(b, [
        lip(0.03, l - 0.5, 0.1, l - 0.34, [0, 0.9, 0.4], orange, [0.8, 0.8, 1.2, 1.2]),
        lip(0.1, l - 0.34, 0.1, l - 0.04, up, orange, 1.3),
        lip(0.1, l - 0.04, -0.2, l + 0.02, [0, 0.2, -1], orange, [1.2, 1.2, 0.6, 0.6]),
        lip(-0.2, l, g(l), l, [0, 0, -1], dark, [1, 1, 0.5, 0.5]),
      ])
      lit(
        b,
        [
          [-w + 0.3, 0.108, -l + 0.26],
          [w - 0.3, 0.108, -l + 0.26],
          [w - 0.3, 0.108, -l + 0.12],
          [-w + 0.3, 0.108, -l + 0.12],
        ],
        ice
      )
    }
  )
}
export function boostPad(b, pt) {
  const w = 2.1,
    l = 5.2,
    c = 0.62
  drape(b, pt, l, { seed: 73, dust: 1, k: 0, lamps: [[0, 0.5, -2.6, 2.6, amber, 0.6]] }, () => {
    // A heavy plate with cut corners, set in a raised frame
    const f = [],
      rim = [
        [-w + c, 0],
        [w - c, 0],
        [w, c],
        [w, l / 2],
        [w, l - c],
        [w - c, l],
        [-w + c, l],
        [-w, l - c],
        [-w, l / 2],
        [-w, c],
      ],
      P = ([x, z], k, y) => [x * (1 - k / w), y, -(l / 2 + (z - l / 2) * (1 - (k * 2) / l))]
    for (const [a, d, x, X] of [
      [0, c, w - c, w],
      [c, l / 2, w, w],
      [l / 2, l - c, w, w],
      [l - c, l, w, w - c],
    ])
      f.push([
        [
          [-x, 0.012, -a],
          [x, 0.012, -a],
          [X, 0.012, -d],
          [-X, 0.012, -d],
        ],
        up,
        0x34373d,
        a < l / 2 ? [0.8, 0.8, 1, 1] : [1, 1, 1.3, 1.3],
      ])
    for (let i = 0; i < rim.length; i++) {
      const a = rim[i],
        d = rim[(i + 1) % rim.length],
        n = [d[1] - a[1], a[0] - d[0]],
        m = Math.hypot(...n)
      f.push(
        [
          [P(a, 0, 0), P(d, 0, 0), P(d, 0.1, 0.09), P(a, 0.1, 0.09)],
          [(n[0] / m) * 0.8, 0.6, (n[1] / m) * 0.8],
          steel,
          [0.7, 0.7, 1.3, 1.3],
        ],
        [
          [P(a, 0.1, 0.09), P(d, 0.1, 0.09), P(d, 0.27, 0.09), P(a, 0.27, 0.09)],
          up,
          orange,
          [1.25, 1.25, 0.85, 0.85],
        ]
      )
      lit(
        b,
        [P(a, 0.27, 0.09), P(d, 0.27, 0.09), P(d, 0.36, 0.02), P(a, 0.36, 0.02)],
        0xff9a24,
        0xff9a24,
        0x8a2a06,
        0x8a2a06
      )
    }
    put(b, f)
    // A single flared arrow. Three stripes 1.6 m apart used to reverse
    // brightness every frame near 160 km/h. Split the long stem so it
    // follows the banking even on the tight approaches.
    for (const side of sides) {
      const P = (x, z, h = 0.05) => [side * x, h, -z]
      const hot = 0xffdb54,
        amber = 0xff9322,
        red = 0xc53e0a
      lit(b, [P(0, 0.46, 0.03), P(0.86, 0.46, 0.03), P(0.86, 1.5, 0.03), P(0, 1.5, 0.03)], 0x120d0a)
      lit(b, [P(0, 1.5, 0.03), P(1.74, 1.02, 0.03), P(1.74, 2.9, 0.03), P(0, 4.84, 0.03)], 0x120d0a)
      lit(b, [P(0, 0.6), P(0.7, 0.6), P(0.7, 1.72), P(0, 1.72)], red, red, amber, amber)
      lit(b, [P(0, 1.72), P(0.7, 1.72), P(0.7, 2.3), P(0, 2.9)], amber, amber, hot, hot)
      lit(b, [P(0, 2.9), P(1.6, 1.28), P(1.6, 2.78), P(0, 4.62)], hot, amber, amber, 0xfffa9f)
      lit(b, [P(0, 4.26, 0.06), P(1.6, 2.48, 0.06), P(1.6, 2.78, 0.06), P(0, 4.62, 0.06)], hot, hot, hot, ice)
    }
  })
}
// A lantern on a saddle that grips the rail. x runs across the road, the rail lies under y=.8
export function markerPost(b, color, height = 1.46, free = true) {
  prop(b, { seed: 79, dust: 0.9, k: 0.8 }, () => {
    const h = height,
      deep = new T.Color(color).multiplyScalar(0.42).getHex()
    loft(
      b,
      [
        ...(free
          ? [
              [-0.4, 0.17, 0.15],
              [0.26, 0.17, 0.15, steel, 0.7],
            ]
          : []),
        [0.3, 0.285, 0.2, free && steel, [0.7, 0.8]],
        [0.83, 0.285, 0.2, steel, [1.1, 1.4]],
        [0.95, 0.16, 0.14, steel, [1.6, 0.8]],
        [h - 0.56, 0.12, 0.11, steel, [1.1, 0.7]],
        [h - 0.47, 0.21, 0.21, gun, 1.1],
      ],
      { cap: false }
    )
    const band = (y, w, Y, W, c, d) => {
      for (let i = 0; i < 4; i++)
        b.at(none, [0, (i * PI) / 2, 0], () =>
          lit(
            b,
            [
              [-w, y, w],
              [w, y, w],
              [W, Y, W],
              [-W, Y, W],
            ],
            c,
            c,
            d,
            d
          )
        )
    }
    band(h - 0.47, 0.175, h - 0.17, 0.215, deep, color)
    band(h - 0.17, 0.215, h - 0.07, 0.225, 0xf3eee0, 0xfffaf0)
    loft(b, [
      [h - 0.07, 0.27, 0.27],
      [h, 0.27, 0.27, gun, [1.4, 2]],
      [h + 0.1, 0.14, 0.14, gun, [1.6, 1.6]],
    ])
  })
}
// The board is an arrow itself: it says which way to go before anybody can read it. Every surface has its own paint:
// frame, panel, light and deep side of the chevrons, lamp, how many chevrons, and its width against the widest.
const BOARD = [
  [grey, 0x17191d, 0xffd23c, 0xd8860a, warm, 3, 1], // sulphur and dust: amber on black
  [0x9fb9cc, 0x0b2446, 0xc4f7ff, 0x3f9fc4, 0xbfeeff, 2, 0.71], // ice: pale blue on navy
  [0x6b6585, 0x1d1a2b, 0xa9f3d6, 0x3a8f78, 0xd9ccff, 3, 0.92], // Ganymede: mint on slate
  [0x8f7a62, 0x2c1c19, 0xffc65a, 0xb86a12, warm, 1, 1], // Callisto: a pair of amber paddles
]
export function turnSign(b, way, id = 0) {
  const [frame, panel, hi, lo, glow, count, wide] = BOARD[id] ?? BOARD[0]
  const foot = (x, h, lean = 0) =>
    loft(
      b,
      [
        [-1, 0.34, 0.34],
        [0.34, 0.3, 0.3, concrete, [0.8, 1.3]],
        [0.42, 0.17, 0.17, steel, 0.6],
        [h, 0.13, 0.13, steel, 1.1],
      ],
      { p: [x, -0.1, -0.3], r: [-0.05, 0, lean], cap: false }
    )
  prop(
    b,
    { seed: 83 + id, dust: 2.6, k: 0.6, lamps: [-1, 1].map((s) => [s * 1.35, 3.9, 0.85, 2.8, glow, 0.9]) },
    () => {
      // Flat plate with a sloping frame, from its outline. fill: triangles or quads over the corners
      const plate = (out, Y, cx, fill) => {
        const n = out.length,
          k = 0.19,
          f = [],
          P = ([x, y], q, z) => {
            const l = Math.hypot(x, y) || 1
            return [cx + way * (x - (x / l) * q * 1.15), Y + y - (y / l) * q * 1.15, z]
          }
        const F = (g, c, q) =>
          f.push(way > 0 ? quad(...g, c, q) : quad(...[...g].reverse(), c, [...q].reverse()))
        for (let i = 0; i < n; i++) {
          const a = out[i],
            d = out[(i + 1) % n],
            up = a[0] - d[0] > 0.05,
            under = d[0] - a[0] > 0.05,
            u = up ? 1.5 : under ? 0.75 : 1.05
          F(
            [P(a, 0, -0.14), P(d, 0, -0.14), P(d, 0, 0.08), P(a, 0, 0.08)],
            steel,
            under ? [0.5, 0.5, 0.8, 0.8] : [1, 1, 1.3, 1.3]
          )
          F([P(a, 0, 0.08), P(d, 0, 0.08), P(d, k, 0.2), P(a, k, 0.2)], frame, [u, u, u * 0.85, u * 0.85])
        }
        for (const g of fill) {
          F(
            g.map((i) => P(out[i], k, 0.15)),
            panel,
            g.map((i) => (out[i][1] > 0 ? 0.85 : 1.1))
          )
          F(
            [...g].reverse().map((i) => P(out[i], 0, -0.14)),
            gun,
            g.map(() => 1)
          )
        }
        put(b, f)
      }
      const chevron = (x, Y, h, w) => {
        const Q = (u, v) => [way * x + way * u * w, Y + v * h, 0.19]
        for (const s of sides)
          lit(
            b,
            [Q(-0.62, s), Q(0.12, s), Q(0.78, 0), Q(0.04, 0)],
            s > 0 ? hi : lo,
            s > 0 ? hi : lo,
            dye(hi, 0.86),
            dye(hi, 0.86)
          )
      }
      if (count === 1) {
        for (const s of sides) {
          plate(
            [
              [-1.4, 0],
              [0, -1.4],
              [1.4, 0],
              [0, 1.4],
            ],
            2.45,
            s * 1.43,
            [[0, 1, 2, 3]]
          )
          chevron(way * s * 1.43 - 0.06, 2.45, 0.62, 0.9)
          foot(s * 1.43, 1.6, -s * 0.05)
          lamp(b, glow, [s * 1.43, 3.9, 0.1], [0.5, 0.13, 0.3])
        }
        return
      }
      plate(
        [
          [-3.08, -1.06],
          [1.62, -1.3],
          [3.08, 0.04],
          [1.7, 1.36],
          [-3.08, 1.08],
          [-2.5, 0.02],
        ].map(([x, y]) => [x * wide, y]),
        2.3,
        0,
        [
          [5, 0, 1, 2],
          [5, 2, 3, 4],
        ]
      )
      for (let i = 0; i < count; i++)
        chevron(
          wide * (count === 3 ? i * 1.52 - 1.72 : i * 2.2 - 1.5),
          2.32,
          0.86 + i * 0.03,
          count === 3 ? wide : 1.05
        )
      for (const s of sides) {
        foot(s * 1.75 * wide, 2.9)
        loft(
          b,
          [
            [0, 0.42, 0.2],
            [0.2, 0.34, 0.32, gun, [1, 1.4]],
          ],
          { p: [s * 1.35 * wide, 3.62, 0.3], r: [0.25, 0, 0] }
        )
        lamp(b, glow, [s * 1.35 * wide, 3.6, 0.36], [0.62, 0.02, 0.36], [0.25, 0, 0])
      }
    }
  )
}
// Sign over the road where it splits: the start gate's small brother. Left the ramp, right the way round it.
export function forkGate(b) {
  const N = 6,
    X = 13.2,
    y0 = 8.95,
    bow = (x) => 10.35 + 0.7 * (1 - (x / X) ** 2),
    Z = 0.62,
    q = 0.24
  prop(
    b,
    {
      seed: 31,
      base: -2.4,
      dust: 5,
      k: 0.62,
      lamps: [-6.2, -2.6, 2.6, 6.2].map((x) => [x, 10.9, 2.2, 4.6, warm, 1.1]),
    },
    () => {
      for (const s of sides)
        b.at([s * 13.9, 0, 0], none, () => {
          // inner face plumb at 13.1 m
          const at = (y, w, d, c, t) => [y, w, d, c, t, s * (w - 0.8), 0]
          loft(b, [
            at(-3, 1.2, 1.5),
            at(0.6, 1.2, 1.5, concrete, [0.95, 1.4]),
            at(0.95, 1, 1.3, concrete, [1.5, 1]),
            at(1.05, 0.86, 1.16, dark, 0.6),
            at(2.7, 0.78, 1.05, rust, [1.1, 0.5]),
            at(5.3, 0.64, 0.88, steel, [1.1, 0.5]),
            at(5.36, 0.7, 0.94, dark, [0.7, 1.5]),
            at(5.75, 0.68, 0.92, steel, [1.1, 0.5]),
            at(5.81, 0.62, 0.84, dark, [0.5, 0.62]),
            at(8.2, 0.56, 0.76, steel, [1.3, 0.5]),
            at(8.55, 0.98, 1.15, rust, [0.7, 0.75]),
            at(10.85, 0.98, 1.15, rust, [1.2, 1.55]),
            at(11.25, 0.76, 0.92, rust, [1.6, 1.15]),
          ])
          b.at([s * 0.18, 0.05, 1.505], none, () => hazard(b, orange, 0, 0, 0, 2.1, 0.66, 4))
          b.at([s * 0.18, 9.7, 1.16], none, () => scuff(b, 0, 0, 0, 1.7, 1.7, 0, rust, 4, 2.4))
        })
      const f = []
      for (let i = 0; i < N; i++) {
        const x = -X + (2 * X * i) / N,
          w = -X + (2 * X * (i + 1)) / N,
          y = bow(x),
          v = bow(w),
          t = i % 2 ? 0.84 : 1
        f.push(
          quad([x, y0, Z], [w, y0, Z], [w, v - q, Z], [x, y - q, Z], steel, [
            0.5 * t,
            0.5 * t,
            1.05 * t,
            1.05 * t,
          ]),
          quad([x, y - q, Z], [w, v - q, Z], [w, v, Z - q], [x, y, Z - q], steel, 1.6 * t),
          quad([x, y, Z - q], [w, v, Z - q], [w, v, -Z], [x, y, -Z], dark, 1.2 * t),
          quad([w, y0, -Z], [x, y0, -Z], [x, y, -Z], [w, v, -Z], steel, [0.55 * t, 0.55 * t, t, t]),
          quad([x, y0, -Z], [w, y0, -Z], [w, y0, Z], [x, y0, Z], rust, 0.7 * t)
        )
        if (i) f.push(rect(x, (y0 + y - q) / 2, Z + 0.008, 0.1, y - q - y0, black))
      }
      // Two boards cut to their meaning: a block that lifts towards the ramp, and an arrow to the right
      const mid = 1.5,
        face = 1.12
      for (const line of [
        [
          [-8.85, 5.95],
          [-0.3, 5.85],
          [-0.3, 10.45],
          [-8.35, 10.65],
        ],
        [
          [0.3, 5.85],
          [7.35, 5.95],
          [8.9, 8.25],
          [7.35, 10.55],
          [0.3, 10.45],
        ],
      ]) {
        const cx = line.reduce((a, p) => a + p[0], 0) / line.length,
          cy = 8.2,
          k = 0.3,
          n = line.length,
          inner = line.map(([x, y]) => [
            x + (x < cx ? k : -k) * (line.length > 4 && x > 8 ? 1.5 : 1),
            Math.abs(y - cy) < 0.5 ? y : y + (y < cy ? k : -k),
          ])
        for (let i = 0; i < n; i++) {
          const [x, y] = line[i],
            [w, v] = line[(i + 1) % n],
            [a, c] = inner[i],
            [d, e] = inner[(i + 1) % n],
            up = Math.abs(w - x) > 4 ? (w < x ? 1.7 : 0.5) : 1
          f.push(
            quad([x, y, 0.62], [w, v, 0.62], [w, v, face], [x, y, face], steel, up * 0.8),
            quad([x, y, face], [w, v, face], [d, e, face + 0.1], [a, c, face + 0.1], steel, up)
          )
        }
        const at = (z) => inner.map(([x, y]) => [x, y, z]),
          g = at(face + 0.02),
          tone = g.map((p) => (p[1] < cy ? 1.7 : 0.8))
        f.push([[g[0], g[1], g[2], g[3]], front, black, [tone[0], tone[1], tone[2], tone[3]]])
        if (g[4]) f.push([[g[0], g[3], g[4]], front, black, [tone[0], tone[3], tone[4]]])
        const o = line.map(([x, y]) => [x, y, 0.62]).reverse()
        f.push([[o[0], o[1], o[2], o[3]], [0, 0, -1], gun, 0.9])
        if (o[4]) f.push([[o[0], o[3], o[4]], [0, 0, -1], gun, 0.9])
      }
      put(b, f)
      // Paint: light at the top, deep at the bottom, like the arrows on the turn boards
      const paint = (c, ...v) =>
        lit(
          b,
          v.map(([x, y]) => [x, 8.2 + y, face + 0.05]),
          ...v.map(([, y]) => dye(c, 0.8 + 0.22 * (y + 1.7)))
        )
      const blue = 0x48c8e8,
        gold = 0xf0a21c
      paint(blue, [-7.9, -1.62], [-4, -1.62], [-4, -0.2])
      paint(blue, [-7.35, -0.62], [-3.35, 0.92], [-3.35, 1.7], [-7.35, 0.16])
      paint(blue, [-3.75, 1.95], [-3.75, 0.1], [-1.05, 1.95])
      paint(gold, [1.5, -1.62], [2.75, -1.62], [2.75, -0.45], [1.5, 0.1])
      paint(gold, [1.5, 0.1], [2.75, -0.45], [5.1, 0.5], [5.1, 1.65])
      paint(gold, [4.75, 2.02], [5.35, -0.45], [7.75, 0.75])
      for (const x of [-6.2, -2.6, 2.6, 6.2])
        (loft(
          b,
          [
            [-0.14, 0.55, 0.42],
            [0.16, 0.42, 0.3, gun, [1.5, 1]],
          ],
          { p: [x, 10.85, 1.35] }
        ),
          lit(
            b,
            [
              [x - 0.42, 10.7, 1.05],
              [x + 0.42, 10.7, 1.05],
              [x + 0.42, 10.7, 1.65],
              [x - 0.42, 10.7, 1.65],
            ],
            warm
          ))
    }
  )
}
