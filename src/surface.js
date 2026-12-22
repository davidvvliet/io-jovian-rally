// Baked tileable surface textures. Every map is painted from periodic height fields: relief light,
// cavity occlusion and edge highlights go into the colour, so a plain MeshBasicMaterial has real
// material character. Maps are painted lazily on first use, about 105-160 ms for all five of a course.
//
// EXPORTS
//   surface(id,kind)            cached repeating CanvasTexture (256 px, sRGB). kind: road shoulder ground cliff hot
//   surfaceMaterial(id,kind)    cached MeshBasicMaterial: map x vertexColors x macro variation, fog on
//   strip(id)                   transparent decal material for long natural bands: black lava tongues on 0
//                               and 5, rust linea on 1 and 4, pale grooves elsewhere. Lay it with drape(). The ground maps leave these out on purpose.
//   drape(points,height,opts)   ribbon geometry over the terrain for strip(). opts {width,lift,shade}
//   bands(id,height,opts)       one Mesh of long non-repeating strips. opts {seed,count,width,radius,x,z,shade}.
//                               Default width 9 m for linea, 24 m for lava tongues and grooves
//                               With road.js terrain:  scene.add(bands(id,(x,z)=>course.project(x,z).d<19?null
//                                 :course.ground(x,z)-.21,{x:course.center.x,z:course.center.z}))
//   macro()                     shared 128 px low-contrast map: R = brightness, G = tint, .5 = neutral
//   variant(id,{seed})          look of a seeded moon (7+): one of the FAMILIES below that suits its scenery style
//                               (read from course.js), never the same as the two moons before it in the menu, plus a
//                               slight shade of its own. Also takes style, family (a name) and base (sRGB hex to tint
//                               towards). Optional: a moon nobody registered gets the same look from its own data
//   family(id)                  palette of a seeded moon for matching scenery: {name, base, hi, lo, pale, rock, ...}
//                               as sRGB hex. null for 0-6
//   prepare(id)                 paints all five now, for a loading screen
//   release(id)                 frees that course's textures and materials
//   scroll(dt)                  once per frame: lava creeps, all hot surfaces breathe
//   METRES[kind], mean(id,kind) the numbers below
//
// ids: 0 Io, 1 Europa, 2 Ganymede, 3 Callisto, 4 Europa's ocean, 5 Io lava tube, 6 ring run, 7+ seeded moons
//
// HOW TO USE. The maps carry the hue, so vertex colours should carry LIGHT, not paint: near-neutral,
// 1.0 = flat ground in full sun, warm above 1 for grazing sun, .3-.5 and cool for shade. Values to about
// 1.8 are fine (float attribute, clamped only at output). Strong hues in both places multiply to mud.
//
// Two materials add what a map cannot hold: Europa's ground and shoulder are multiplied up (see GAIN) so ice stays
// white under vertex light of .5-.9, and surfaceMaterial(id,'road') carries most of a road's look: grain that stays sharp
// under the camera, a worn dark line where the fast line runs, sheen towards the horizon and one feature per moon (WEAR).
// It needs u=side/8.7 with 0 on the centre line and v=s/8.7 counted from the start over the whole lap. The road map
// alone is only its quiet base colour. The fast line is worked out here from the course, so road.js passes nothing extra.
//
// Linear mean luminance of each map, hit by finish(). In sRGB: .05=25% .1=35% .2=48% .3=58% .4=67%
// Ids 7+ carry theirs in FAMILIES: road .036-.16, shoulder .05-.36, ground .05-.48, cliff .045-.24, hot .115-.18.
//              Io   Europa Ganym. Callisto Ocean Tube  Ring         metres per tile and mapping
//   road      .050   .130   .130   .030    .062  .026  .092         8.7  half the road: u=side/8.7, v=s/8.7
//   shoulder  .130   .420   .110   .050    .085  .040  .080         5    u across, v along, or planar
//   ground    .360   .600   .100   .055    .080  .035  .085         14   planar u=x/14, v=z/14: the baked relief
//                                                                        then agrees with a sun from -x,+z
//   cliff     .070   .240   .095   .050    .070  .035  .075         16   u along the wall, v up: ledges lit from +v
//   hot       .115   .130   .200   .170    .110  .170  .130         9    planar, or v along the flow
//
// OPEN GROUND. surfaceMaterial already multiplies in macro() at 10 tiles (140 m) per repeat, turned 37 deg, with
// a tint pair per course: Io drifts between burnt orange and SO2 frost. With your own material on surface(),
// get the same effect from vertex colours: light x (1 + .25 n), n = smooth noise at 40-90 m, -1..1, plus the
// TINT pair for the sign of a second noise.
import * as T from 'three'
import { random, makeCanvas, clamp, TAU } from './mesh.js'
import { Course, moons } from './course.js'

export const KINDS = ['road', 'shoulder', 'ground', 'cliff', 'hot']
export const METRES = { road: 8.7, shoulder: 5, ground: 14, cliff: 16, hot: 9 }
const MEAN = {
  // columns: ids 0-6. Small moons keep theirs in FAMILIES
  road: [0.05, 0.13, 0.13, 0.03, 0.062, 0.026, 0.092],
  shoulder: [0.13, 0.42, 0.11, 0.05, 0.085, 0.04, 0.08],
  ground: [0.36, 0.6, 0.1, 0.055, 0.08, 0.035, 0.085],
  cliff: [0.07, 0.24, 0.095, 0.05, 0.07, 0.035, 0.075],
  hot: [0.115, 0.13, 0.2, 0.17, 0.11, 0.17, 0.13],
}
export const mean = (id, kind) =>
  id < 7
    ? MEAN[kind][id]
    : kind === 'hot'
      ? look(id).style < 2
        ? [0.115, 0.13][look(id).style]
        : 0.18
      : look(id).family.mean[KINDS.indexOf(kind)]
// Linear multipliers for the two ends of the macro tint. Open ground gets them in full, the rest a third.
const TINT = [
  [
    [0.95, 0.65, 0.44],
    [1.13, 1.1, 1.42],
  ],
  [
    [0.92, 0.6, 0.43],
    [0.82, 1, 1.12],
  ],
  [
    [0.74, 0.66, 0.6],
    [1.18, 1.3, 1.42],
  ],
  [
    [0.78, 0.72, 0.7],
    [1.2, 1.32, 1.45],
  ],
  [
    [0.75, 0.95, 1.05],
    [1.35, 1.1, 0.8],
  ],
  [
    [0.8, 0.75, 0.8],
    [1.35, 1.05, 0.85],
  ],
  [
    [0.8, 0.68, 0.62],
    [1.2, 1.12, 1.05],
  ],
]

const N = 256,
  M = N - 1,
  A = N * N
let rnd
const field = () => new Float32Array(A)
const smooth = (a, b, x) => {
  x = clamp((x - a) / (b - a))
  return x * x * (3 - 2 * x)
}
const at = (x, y) => (x & M) + (y & M) * N
const each = (fn) => {
  for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i++) fn(i, x, y)
}
const make = (fn) => {
  const f = field()
  each((i, x, y) => {
    f[i] = fn(i, x, y)
  })
  return f
}
const rgb = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255].map((v) => v / 255)

// Periodic gradient noise, about -1..1. fx,fy = cells per tile.
function noise(fx, fy = fx, out = field(), amp = 1) {
  const gx = new Float32Array(fx * fy),
    gy = new Float32Array(fx * fy)
  for (let i = 0; i < fx * fy; i++) {
    const a = rnd() * TAU
    gx[i] = Math.cos(a) * 1.5
    gy[i] = Math.sin(a) * 1.5
  }
  // Both gradients are linear along a row inside one cell, so each row collapses to two lines and a blend.
  const ease = (t) => t * t * t * (t * (t * 6 - 15) + 10),
    w = N / fx,
    E = new Float32Array(N)
  for (let x = 0; x < N; x++) {
    const u = (x + 0.5) / w
    E[x] = ease(u - Math.floor(u))
  }
  for (let y = 0; y < N; y++) {
    const v = ((y + 0.5) * fy) / N,
      b = Math.floor(v),
      q = v - b,
      s = ease(q),
      r0 = (b % fy) * fx,
      r1 = ((b + 1) % fy) * fx
    let x = 0
    for (let a = 0; a < fx; a++) {
      const c = (a + 1) % fx,
        g0 = (gx[r0 + a] + (gx[r1 + a] - gx[r0 + a]) * s) * amp,
        g1 = (gx[r0 + c] + (gx[r1 + c] - gx[r0 + c]) * s) * amp
      const k0 = (gy[r0 + a] * q * (1 - s) + gy[r1 + a] * (q - 1) * s) * amp,
        k1 = (gy[r0 + c] * q * (1 - s) + gy[r1 + c] * (q - 1) * s) * amp - g1
      for (const end = Math.min(N, Math.ceil((a + 1) * w - 0.5)); x < end; x++) {
        const p = (x + 0.5) / w - a,
          l = k0 + g0 * p
        out[y * N + x] += l + (k1 + g1 * p - l) * E[x]
      }
    }
  }
  return out
}
function fbm(fx, fy, oct, gain = 0.5) {
  const f = field()
  for (let k = 0, a = 1; k < oct; k++, a *= gain) noise(Math.min(N, fx << k), Math.min(N, fy << k), f, a)
  return f
}
// Periodic Voronoi: distance to the nearest border in px, two random numbers per cell, offset from centre.
// wx,wy bend the borders. sy<1 stretches cells vertically.
function cells(nx, ny, { jitter = 0.9, wx, wy, bend = 0, sy = 1 } = {}) {
  const n = nx * ny,
    px = new Float32Array(n),
    py = new Float32Array(n),
    r1 = new Float32Array(n),
    r2 = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    px[i] = 0.5 + (rnd() - 0.5) * jitter
    py[i] = 0.5 + (rnd() - 0.5) * jitter
    r1[i] = rnd()
    r2[i] = rnd()
  }
  const w = N / nx,
    h = N / ny,
    o = { e: field(), a: field(), b: field(), x: field(), y: field() }
  const X = new Float64Array(9),
    Y = new Float64Array(9),
    I = new Int32Array(9)
  let lx = 1e9,
    ly = 1e9
  for (let y = 0, i = 0; y < N; y++)
    for (let x = 0; x < N; x++, i++) {
      const u = x + 0.5 + (wx ? wx[i] * bend : 0),
        v = y + 0.5 + (wy ? wy[i] * bend : 0),
        cx = Math.floor(u / w),
        cy = Math.floor(v / h)
      if (cx !== lx || cy !== ly) {
        // the nine neighbours only change when the pixel changes cell
        lx = cx
        ly = cy
        for (let j = 0; j < 9; j++) {
          const a = cx + (j % 3) - 1,
            b = cy + ((j / 3) | 0) - 1,
            c = (I[j] = (((a % nx) + nx) % nx) + (((b % ny) + ny) % ny) * nx)
          X[j] = (a + px[c]) * w
          Y[j] = (b + py[c]) * h
        }
      }
      let best = 1e9,
        k = 0
      for (let j = 0; j < 9; j++) {
        const a = X[j] - u,
          b = (Y[j] - v) * sy,
          d = a * a + b * b
        if (d < best) {
          best = d
          k = j
        }
      }
      const kx = X[k] - u,
        ky = (Y[k] - v) * sy
      let e = 1e9 // squared until the end, so only one root per pixel
      for (let j = 0; j < 9; j++)
        if (j !== k) {
          const a = X[j] - u,
            b = (Y[j] - v) * sy,
            dx = a - kx,
            dy = b - ky,
            t = (a + kx) * dx + (b + ky) * dy,
            q = (t * t) / (dx * dx + dy * dy)
          if (q < e) e = q
        }
      o.e[i] = Math.sqrt(e) / 2
      o.a[i] = r1[I[k]]
      o.b[i] = r2[I[k]]
      o.x[i] = -kx
      o.y[i] = -ky
    }
  return o
}
// Wrapped box blur, two passes: close enough to a gaussian for occlusion.
function blur(f, r) {
  const n = 2 * r + 1
  let a = f
  for (let pass = 0; pass < 4; pass++) {
    const sx = pass & 1 ? N : 1,
      sy = pass & 1 ? 1 : N,
      b = field()
    for (let y = 0; y < N; y++) {
      let s = 0
      for (let x = -r; x <= r; x++) s += a[(x & M) * sx + y * sy]
      for (let x = 0; x < N; x++) {
        b[x * sx + y * sy] = s / n
        s += a[((x + r + 1) & M) * sx + y * sy] - a[((x - r) & M) * sx + y * sy]
      }
    }
    a = b
  }
  return a
}
// Thin scratches, wrapped. dir in radians from +v, spread around it.
function scratches(count, min, max, dir, spread) {
  const f = field()
  for (let k = 0; k < count; k++) {
    let x = rnd() * N,
      y = rnd() * N
    const a = dir + (rnd() - 0.5) * spread,
      l = min + rnd() * (max - min),
      p = 0.3 + rnd() * 0.7,
      dx = Math.sin(a),
      dy = Math.cos(a)
    for (let t = 0; t < l; t++, x += dx, y += dy) {
      const X = Math.floor(x),
        q = x - X,
        v = p * Math.sin((Math.PI * (t + 0.5)) / l),
        i = at(X, Math.floor(y)),
        j = at(X + 1, Math.floor(y))
      f[i] = Math.max(f[i], v * (1 - q))
      f[j] = Math.max(f[j], v * q)
    }
  }
  return f
}
// Straight fracture blocks: irregular columns, each broken at its own heights. turn=true gives beds instead.
// e = px to the nearest joint, a/b per block, c per column, x/y offset from the block centre.
function blocks(nx, ny, { wx, wy, bend = 0, jitter = 0.7, turn = false } = {}) {
  const n = nx * ny,
    W = N / nx,
    H = N / ny,
    cut = [],
    row = [],
    r1 = [],
    r2 = [],
    rc = [],
    o = { e: field(), a: field(), b: field(), c: field(), x: field(), y: field() }
  for (let i = 0; i < nx; i++) {
    cut[i] = (rnd() - 0.5) * jitter
    rc[i] = rnd()
  }
  for (let i = 0; i < n; i++) {
    row[i] = (rnd() - 0.5) * 0.9 + ((i / ny) | 0) * 0.37
    r1[i] = rnd()
    r2[i] = rnd()
  }
  const X = (k) => (k + cut[((k % nx) + nx) % nx]) * W,
    Y = (c, k) => (k + row[c * ny + (((k % ny) + ny) % ny)]) * H
  each((i, x, y) => {
    let u = x + 0.5 + (wx ? wx[i] * bend : 0),
      v = y + 0.5 + (wy ? wy[i] * bend : 0)
    if (turn) {
      const t = u
      u = v
      v = t
    }
    let k = Math.floor(u / W) + 2
    while (X(k) > u) k--
    const c = ((k % nx) + nx) % nx,
      l = X(k),
      r = X(k + 1)
    // Column phase can exceed a whole block, so start from the highest block that could reach v.
    let j = Math.floor(v / H - c * 0.37) + 2
    while (Y(c, j) > v) j--
    const b = Y(c, j),
      t = Y(c, j + 1),
      id = c * ny + (((j % ny) + ny) % ny),
      p = u - (l + r) / 2,
      q = v - (b + t) / 2
    o.e[i] = Math.min(u - l, r - u, v - b, t - v)
    o.a[i] = r1[id]
    o.b[i] = r2[id]
    o.c[i] = rc[c]
    o.x[i] = turn ? q : p
    o.y[i] = turn ? p : q
  })
  return o
}
// Bowl, raised rim and bright ejecta. Returns ejecta 0..1, adds to the height field.
function craters(h, list) {
  const ray = field()
  for (const [r, n] of list)
    for (let k = 0; k < n; k++) {
      const cx = (rnd() * N) | 0,
        cy = (rnd() * N) | 0,
        R = r * (0.7 + rnd() * 0.6),
        p = rnd() * 9,
        W = Math.ceil(R * 2.6)
      for (let y = -W; y <= W; y++)
        for (let x = -W; x <= W; x++) {
          const a = Math.atan2(y, x),
            d = (Math.hypot(x, y) / R) * (1 + 0.07 * Math.sin(a * 3 + p) + 0.05 * Math.sin(a * 7 - p)),
            i = at(cx + x, cy + y)
          h[i] += R * (d < 1 ? (d * d - 1) * 0.3 + 0.17 * smooth(0.45, 1, d) : 0.17 * Math.exp(-(d - 1) * 3))
          ray[i] = Math.max(
            ray[i],
            smooth(2.5, 0.9, d) *
              (0.55 + 0.45 * Math.sin(a * 9 + p * 5) * Math.sin(a * 4 + p)) *
              (d < 0.8 ? 0.35 : 1)
          )
        }
    }
  return ray
}
// Distance in px to a wrapped line family a*u+b*v=phase (integer a,b), bent by a noise field.
const line = (a, b, phase, w, amp) => {
  const s = N / Math.hypot(a, b)
  return (i, x, y) => {
    const t = (a * x) / N + (b * y) / N + phase + w[i] * amp
    return (t - Math.round(t)) * s
  }
}

class Paint {
  constructor(base) {
    this.c = new Float32Array(A * 3)
    const b = rgb(base)
    for (let i = 0; i < A * 3; i++) this.c[i] = b[i % 3]
  }
  // Blend a colour through a mask, a field or fn(i,x,y).
  lay(hex, mask) {
    const [r, g, b] = rgb(hex),
      c = this.c,
      f = typeof mask === 'function'
    each((i, x, y) => {
      const m = clamp(f ? mask(i, x, y) : mask[i]),
        k = i * 3
      if (m > 0) {
        c[k] += (r - c[k]) * m
        c[k + 1] += (g - c[k + 1]) * m
        c[k + 2] += (b - c[k + 2]) * m
      }
    })
    return this
  }
  mul(fn) {
    const c = this.c
    each((i, x, y) => {
      const m = fn(i, x, y)
      c[i * 3] *= m
      c[i * 3 + 1] *= m
      c[i * 3 + 2] *= m
    })
    return this
  }
  // Height in px. Relief light from (lx,ly), cavities darken, crests get a painted highlight.
  light(h, { k = 0.35, lx = -0.6, ly = 0.6, ao = 0.12, r = 5, edge = 0.1, cool = 0.06 } = {}) {
    const wide = blur(h, r),
      fine = blur(h, 1),
      c = this.c
    each((i, x, y) => {
      const gx = h[at(x + 1, y)] - h[at(x - 1, y)],
        gy = h[at(x, y + 1)] - h[at(x, y - 1)]
      const d = clamp((-gx * lx - gy * ly) * k, -0.6, 0.7),
        o = clamp((h[i] - wide[i]) * ao, -0.62, 0.22),
        e = clamp((h[i] - fine[i]) * edge, -0.25, 0.4)
      const m = (1 + d) * (1 + o) * (1 + e),
        s = clamp(1 - m) * cool,
        j = i * 3 // shade leans cool, light stays warm
      c[j] *= m - s * 0.5
      c[j + 1] *= m
      c[j + 2] *= m + s
    })
    return this
  }
  // Divide out broad brightness so no single blotch gives the repeat away.
  flatten(amount = 0.7, r = 30) {
    const c = this.c,
      l = make((i) => c[i * 3] * 0.3 + c[i * 3 + 1] * 0.59 + c[i * 3 + 2] * 0.11),
      b = blur(l, r)
    let m = 0
    for (const v of l) m += v / A
    return this.mul((i) => 1 + (m / Math.max(0.02, b[i]) - 1) * amount)
  }
  // Pull towards the average colour: s=.5 halves all contrast.
  soft(s) {
    const c = this.c,
      m = this.average()
    for (let i = 0; i < A * 3; i++) c[i] = m[i % 3] + (c[i] - m[i % 3]) * s
    return this
  }
  average() {
    const m = [0, 0, 0],
      c = this.c
    for (let i = 0; i < A * 3; i += 21) for (let k = 0; k < 3; k++) m[k] += (c[i + k] * 7) / A
    return m
  }
  // Swing the overall hue to `hex` and keep the painted variation.
  tint(hex, amount = 0.85) {
    const b = rgb(hex),
      m = this.average(),
      L = (v) => v[0] * 0.3 + v[1] * 0.59 + v[2] * 0.11,
      k = L(m) / L(b),
      c = this.c
    const f = b.map((v, i) => 1 + ((v * k) / m[i] - 1) * amount)
    for (let i = 0; i < A * 3; i++) c[i] *= f[i % 3]
    return this
  }
  finish(mean) {
    const c = this.c,
      ctx = makeCanvas(N, N),
      img = ctx.createImageData(N, N),
      d = img.data
    const lin = (v) => (v <= 0 ? 0 : v >= 1 ? 1 : v < 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
    // Four gain steps settle the mean even when highlights clip. A 1-in-7 sample is plenty.
    let g = 1
    for (let t = 0; t < 4; t++) {
      let s = 0,
        n = 0
      for (let i = 0; i < A * 3; i += 21, n++)
        s += 0.2126 * lin(c[i] * g) + 0.7152 * lin(c[i + 1] * g) + 0.0722 * lin(c[i + 2] * g)
      g *= ((mean * n) / s) ** 0.44
    }
    for (let i = 0; i < A; i++) {
      for (let k = 0; k < 3; k++) d[i * 4 + k] = c[i * 3 + k] * g * 255 + 0.5
      d[i * 4 + 3] = 255
    }
    ctx.putImageData(img, 0, 0)
    return ctx.canvas
  }
}

// Shared ingredients -------------------------------------------------------
// Angular stones: every cell is a tilted facet, only cells above `keep` exist.
function stones(nx, keep, size, tilt = 0.5) {
  const wx = fbm(10, 10, 3),
    wy = fbm(10, 10, 3),
    c = cells(nx, nx, { wx, wy, bend: 34 / nx })
  const m = make((i) => (c.a[i] < keep ? 0 : smooth(0.4, 2, c.e[i] - (1 - c.b[i]) * size)))
  const h = make(
    (i) =>
      m[i] *
      (Math.min(c.e[i], size) * 1.1 +
        1 +
        (c.x[i] * (c.b[i] - 0.5) + c.y[i] * (((c.a[i] * 7) % 1) - 0.5)) * tilt)
  )
  return { m, h, c }
}
// Painters. Each takes a palette, so several moons share one ------------------

// The body of nearly every road: one quiet tone with slow drifts and a few hairline cracks. Everything finer comes from
// grain(), everything that follows the course from the shader. p.crack = [colour, strength].
function bed(p) {
  const f = fbm(5, 5, 5, 0.5),
    q = fbm(3, 3, 4),
    g = noise(128),
    streak = fbm(20, 1, 3),
    n = p.cells ?? 2,
    cr = cells(n, n, { wx: fbm(5, 5, 4), wy: fbm(5, 5, 4), bend: 14, jitter: 1 })
  const crack = make((i) => smooth(1.5, 0.3, cr.e[i]) * smooth(-0.1, 0.45, q[i] + (cr.a[i] - 0.5) * 0.6))
  return new Paint(p.base)
    .lay(p.hi, (i) => smooth(0, 0.9, f[i] * 0.7 + streak[i] * 0.5) * 0.55)
    .lay(p.lo, (i) => smooth(0, -0.9, q[i] * 0.7 + f[i] * 0.5) * 0.55)
    .light(
      make((i) => f[i] * 1.5 + g[i] * 0.45 - crack[i] * 1.2),
      { k: 0.24, lx: -0.45, ly: 0.7, ao: 0.12, r: 5, edge: 0.14 }
    )
    .flatten(0.85)
    .soft(p.soft ?? 0.55)
    .lay(p.crack[0], (i) => crack[i] * p.crack[1])
}
// Broken rock half buried in fines.
function gravel(p) {
  const a = stones(9, p.keep ?? 0.45, 6),
    b = stones(24, 0.4, 2.6),
    f = fbm(8, 8, 5, 0.6),
    g = noise(128)
  const h = make((i) => Math.max(a.h[i] * 1.1, b.h[i] * 0.9) + f[i] * 1.8 + g[i] * 0.6),
    m = make((i) => Math.max(a.m[i], b.m[i]))
  return new Paint(p.base)
    .lay(p.hi, (i) => smooth(-0.1, 0.7, f[i]) * 0.8)
    .lay(p.lo, (i) => smooth(0, -0.7, f[i]) * 0.7)
    .lay(p.rock, m)
    .lay(p.rock2, (i) => m[i] * (a.c.b[i] > 0.55) * 0.8)
    .lay(p.salt, (i) => b.m[i] * (b.c.b[i] > 0.84) * (1 - a.m[i]) * 0.8)
    .lay(p.hi, (i) => m[i] * smooth(0.1, 0.8, f[i]) * 0.4)
    .light(h, { k: 0.22, ao: 0.12, r: 6, edge: 0.13, cool: p.cool ?? 0.06 })
    .flatten(0.8)
    .soft(0.85)
}
// Smooth sulfur crust: soft swells, a few healed cracks, scattered lava grit. The orange and frost drifts
// come from the macro tint, far larger than the tile.
function sulfur() {
  const f = fbm(4, 4, 6, 0.5),
    q = fbm(5, 5, 4, 0.5),
    g = noise(128),
    w = fbm(3, 3, 3),
    s = stones(30, 0.955, 1.6)
  const c = cells(4, 4, { wx: f, wy: q, bend: 22 }),
    open = make((i) => smooth(0.05, 0.6, w[i]))
  const h = make((i) => f[i] * 7 + Math.min(c.e[i], 4) * 0.6 * open[i] + g[i] * 0.35 + s.h[i] * 1.2)
  return new Paint(0xc4924a)
    .lay(0xd8b468, (i) => smooth(-0.1, 0.7, f[i]) * 0.7)
    .lay(0xa5652f, (i) => smooth(0.1, -0.7, q[i]) * 0.55)
    .lay(0xd8cda6, (i) => smooth(0.2, 0.9, q[i] + f[i] * 0.4) * 0.5)
    .lay(0x5b3a22, (i) => smooth(2.2, 0.3, c.e[i]) * 0.55 * open[i])
    .lay(0x2e2728, (i) => s.m[i] * 0.85)
    .light(h, { k: 0.13, ao: 0.05, r: 8, edge: 0.08 })
    .flatten(0.8)
    .soft(0.75)
}
// Pale plains ice: wind-polished swells and faint hairline fractures. Linea are strips, see bands().
function plainsIce() {
  const f = fbm(4, 4, 6, 0.5),
    q = fbm(5, 5, 4, 0.55),
    g = noise(128),
    w = fbm(3, 3, 3),
    z = fbm(3, 3, 3)
  const c = cells(4, 4, { wx: f, wy: q, bend: 16 }),
    d = cells(11, 11, { wx: q, wy: f, bend: 9 })
  const a = make((i) => smooth(-0.25, 0.45, w[i])),
    b = make((i) => smooth(0, 0.5, z[i]))
  const h = make(
    (i) => f[i] * 6 + Math.min(c.e[i], 4) * 0.5 * a[i] + Math.min(d.e[i], 1.6) * 0.4 * b[i] + g[i] * 0.35
  )
  return new Paint(0xb4d2e0)
    .lay(0xe6f1f4, (i) => smooth(-0.1, 0.6, f[i]) * 0.85)
    .lay(0x8fbdd6, (i) => smooth(0.1, -0.7, q[i]) * 0.65)
    .lay(0x4f93b8, (i) => smooth(2, 0.3, c.e[i]) * 0.7 * a[i])
    .lay(0x79aeca, (i) => smooth(1.3, 0.2, d.e[i]) * 0.55 * b[i])
    .lay(0xa87f66, (i) => smooth(-0.3, -0.95, z[i] + f[i] * 0.5) * 0.3)
    .light(h, { k: 0.13, ao: 0.055, r: 8, edge: 0.08, cool: 0.12 })
    .flatten(0.8)
    .soft(0.8)
}
// Impact-gardened regolith. p.pits = [radius px, count] list, p.frost = bright rims and ejecta strength.
function regolith(p) {
  const f = fbm(5, 5, 6, 0.56),
    q = fbm(4, 4, 5, 0.55),
    g = noise(128),
    s = stones(26, p.keep ?? 0.88, 2.4)
  const h = make((i) => f[i] * 5.5 + g[i] * 0.55 + s.h[i]),
    flat = Float32Array.from(h),
    ray = craters(h, p.pits)
  return new Paint(p.base)
    .lay(p.hi, (i) => smooth(-0.1, 0.7, f[i]) * 0.75)
    .lay(p.lo, (i) => smooth(0.05, -0.7, q[i]) * 0.7)
    .lay(p.pale, (i) => ray[i] * 0.5 * p.frost * (0.7 + f[i] * 0.6))
    .lay(
      p.pale,
      (i) => smooth(0.3, 2, h[i] - flat[i]) * p.frost * smooth(-0.45, 0.5, q[i] + f[i] * 0.5) * 0.75
    ) // patchy frost holds on the rims
    .lay(p.lo, (i) => smooth(-1, -4, h[i] - flat[i]) * 0.5)
    .lay(p.lo, (i) => s.m[i] * 0.6)
    .lay(p.pale, (i) => s.m[i] * (s.c.b[i] > 0.9) * p.frost * 0.7)
    .light(h, { k: 0.19, ao: 0.085, r: 7, edge: 0.1, cool: 0.08 })
    .flatten(0.8)
    .soft(p.soft ?? 0.85)
}
// Seafloor: rippled silt, crusts of pale mineral, dark nodules.
function seabed() {
  const f = fbm(4, 4, 6, 0.52),
    q = fbm(5, 5, 5, 0.58),
    g = noise(128),
    w = fbm(3, 3, 4),
    s = stones(22, 0.86, 3)
  const rip = make(
      (i, x, y) => Math.sin((((x * 2 + y * 7) * TAU) / N) * 2 + w[i] * 7 + f[i] * 2) * smooth(-0.4, 0.3, q[i])
    ),
    crust = make((i) => smooth(0.1, 0.95, q[i] + f[i] * 0.35))
  const h = make(
    (i) => f[i] * 4.5 + rip[i] * 1.7 + crust[i] * 2.4 + g[i] * 0.5 * (1 + crust[i] * 2) + s.h[i] * 1.1
  )
  return new Paint(0x46585a)
    .lay(0x687a74, (i) => smooth(-0.1, 0.7, f[i]) * 0.75)
    .lay(0x293a42, (i) => smooth(0.1, -0.7, q[i]) * 0.7)
    .lay(0x8f8a70, (i) => crust[i] * 0.6)
    .lay(0xb4b7a2, (i) => crust[i] * smooth(0.1, 0.7, f[i]) * 0.4)
    .lay(0x1f2628, (i) => s.m[i] * 0.85)
    .light(h, { k: 0.2, ao: 0.09, r: 6, edge: 0.11, cool: 0.1 })
    .flatten(0.8)
    .soft(0.8)
}
// Ropy glass-skinned pahoehoe.
function ropes() {
  const f = fbm(5, 5, 5, 0.52),
    q = fbm(4, 4, 4),
    g = noise(128),
    c = cells(4, 4, { wx: f, wy: q, bend: 26 }),
    d = cells(9, 9, { wx: q, wy: f, bend: 12 })
  const rope = make((i) => Math.sin(c.e[i] * 0.62 + f[i] * 3.4) * smooth(-0.4, 0.4, q[i]))
  const h = make(
    (i) => f[i] * 4 + rope[i] * 2 + Math.min(c.e[i], 7) * 0.9 + Math.min(d.e[i], 2) * 0.4 + g[i] * 0.25
  )
  return new Paint(0x3a3437)
    .lay(0x574c4b, (i) => smooth(0, 0.8, f[i]) * 0.7)
    .lay(0x221f26, (i) => smooth(0, -0.7, q[i]) * 0.7)
    .lay(0x6d3f2c, (i) => smooth(4, 0.5, c.e[i]) * 0.45)
    .lay(0x7f8590, (i) => smooth(0.55, 1, rope[i]) * 0.35) // sky glint on the rope crowns
    .light(h, { k: 0.24, ao: 0.11, r: 5, edge: 0.2, cool: 0.12 })
    .flatten(0.8)
    .soft(0.85)
}
// Io: jointed basalt, rust-red breaks, sulfur settled on the ledges and running down.
function basaltCliff() {
  const f = fbm(6, 4, 5, 0.55),
    g = noise(128),
    q = fbm(4, 4, 4),
    wash = fbm(26, 3, 3)
  const c = cells(13, 4, { wx: f, wy: q, bend: 5, sy: 0.3 }),
    k = cells(6, 3, { wx: f, wy: q, bend: 9, sy: 0.55 })
  const h = make(
    (i) =>
      Math.min(c.e[i], 4.5) * 1.35 +
      c.a[i] * 6 +
      c.x[i] * (c.b[i] - 0.5) * 0.5 +
      k.a[i] * 7 +
      Math.min(k.e[i], 3) * 0.8 +
      f[i] * 2.6 +
      g[i] * 0.55
  )
  const up = make((i, x, y) => h[at(x, y)] - h[at(x, y + 3)])
  return new Paint(0x47393a)
    .lay(0x6b4a40, (i) => smooth(0.45, 0.9, c.b[i]) * 0.75)
    .lay(0x2b2529, (i) => smooth(0.4, 0.1, c.a[i]) * 0.7)
    .lay(0x7c3f28, (i) => smooth(0.1, 0.8, q[i]) * 0.55)
    .lay(0xa77a35, (i) => smooth(0.15, 0.8, wash[i]) * 0.32)
    .light(h, { k: 0.13, lx: -0.45, ly: 0.8, ao: 0.085, r: 7, edge: 0.16 })
    .flatten(0.75)
    .lay(0xc4943f, (i) => smooth(2, 7, up[i]) * 0.75 * (0.6 + f[i]))
}
// Sheared blue ice: tall leaning fracture planes, frost on upward faces, rust staining along the shears.
function iceCliff() {
  const f = fbm(5, 5, 5, 0.52),
    g = noise(128),
    q = fbm(2, 3, 4, 0.5),
    z = fbm(3, 2, 3),
    wash = fbm(26, 2, 4, 0.6)
  const c = blocks(6, 2, { wx: q, wy: f, bend: 17 }),
    k = blocks(15, 5, { wx: z, wy: q, bend: 15 }),
    d = cells(9, 5, { wx: f, wy: q, bend: 8, sy: 0.5 })
  const h = make(
    (i) =>
      c.c[i] * 10 +
      c.a[i] * 6 +
      c.x[i] * (c.b[i] - 0.5) * 0.55 +
      c.y[i] * (c.a[i] - 0.5) * 0.12 +
      Math.min(c.e[i], 4) * 0.9 +
      k.x[i] * (k.b[i] - 0.5) * 0.7 +
      k.a[i] * 2.6 +
      Math.min(k.e[i], 1.5) * 0.5 +
      (d.x[i] * (d.a[i] - 0.5) + d.y[i] * (d.b[i] - 0.5)) * 0.3 +
      f[i] * 2.6 +
      g[i] * 0.45
  )
  const up = make((i, x, y) => h[at(x, y)] - h[at(x, y + 3)])
  return new Paint(0x7f9fb0)
    .lay(0xaac1ca, (i) => smooth(0.35, 0.95, k.a[i]) * 0.7)
    .lay(0x436b86, (i) => smooth(0.5, 0.05, c.a[i]) * 0.6)
    .lay(0xcbd9dc, (i) => smooth(0, 0.7, wash[i] + f[i] * 0.3) * 0.55)
    .lay(0x8a5f4a, (i) => smooth(0.1, 0.8, wash[i] * 0.7 + z[i] * 0.8) * 0.55)
    .lay(0x1f4b6b, (i) => smooth(5, 0.5, c.e[i]) * 0.7)
    .lay(0x3a6783, (i) => smooth(1.6, 0.2, k.e[i]) * 0.55)
    .light(h, { k: 0.15, lx: -0.55, ly: 0.7, ao: 0.075, r: 7, edge: 0.12, cool: 0.16 })
    .flatten(0.8)
    .lay(0xe8f0f1, (i) => smooth(1.8, 6, up[i]) * 0.75)
}
// Bedded rock. Bed heights are irregular and every bed is offset, tilted and broken, so no stripe survives
// the repeat. p.ice = share of beds that are clean ice.
function beds(p) {
  const f = fbm(5, 6, 5, 0.58),
    g = noise(128),
    q = fbm(2, 3, 5, 0.55),
    wash = fbm(26, 2, 4, 0.6),
    z = fbm(4, 4, 3),
    wy = fbm(3, 4, 4, 0.55),
    wx = fbm(5, 5, 3)
  const c = blocks(7, 3, { wx, wy, bend: 13, turn: true, jitter: 1.1 }),
    k = blocks(21, 5, { wx, wy, bend: 13, turn: true, jitter: 1.1 }),
    b = cells(6, 5, { wx: f, wy: q, bend: 9 })
  const ice = make(
    (i) =>
      smooth(0.98 - p.ice, 1 - p.ice, k.c[i]) *
      smooth(-0.55, 0.15, z[i] + (k.a[i] - 0.5) * 0.7) *
      smooth(0.2, 1.2, k.e[i])
  )
  const h = make(
    (i) =>
      c.c[i] * 6 +
      c.a[i] * 8 +
      c.x[i] * (c.b[i] - 0.5) * 0.22 +
      Math.min(c.e[i], 3) * 1.1 +
      k.c[i] * 2 +
      k.a[i] * 2.4 +
      b.a[i] * 6 +
      b.x[i] * (b.b[i] - 0.5) * 0.35 +
      Math.min(k.e[i], 1.3) * 0.5 +
      f[i] * 3.6 +
      g[i] * 0.6 +
      wash[i] * 1.2
  )
  const up = make((i, x, y) => h[at(x, y)] - h[at(x, y + 3)])
  return new Paint(p.base)
    .lay(p.hi, (i) => smooth(0.4, 1, k.a[i]) * 0.7)
    .lay(p.lo, (i) => smooth(0.45, 0.05, b.a[i]) * 0.7)
    .lay(p.pale, (i) => ice[i] * (0.62 + f[i] * 0.5 + (k.b[i] - 0.5) * 0.35))
    .lay(0x6f93a6, (i) => ice[i] * smooth(0.5, 0, k.b[i]) * 0.4)
    .lay(p.lo, (i) => smooth(0.1, 0.7, wash[i]) * 0.45)
    .lay(0x1c181b, (i) => smooth(2, 0.3, c.e[i]) * 0.7)
    .light(h, { k: 0.14, lx: -0.5, ly: 0.75, ao: 0.08, r: 7, edge: 0.13, cool: 0.08 })
    .flatten(0.85)
    .lay(p.pale, (i) => smooth(2.4, 7, up[i]) * p.frost)
}
// Pillow lava: a heap of bulbous lobes, each budded over the last, with glassy skins, stretch cracks along
// the crown and pale mineral packed into the gaps.
function pillows() {
  const f = fbm(6, 6, 5, 0.55),
    g = noise(128),
    q = fbm(4, 4, 4),
    d = cells(13, 13, { wx: q, wy: f, bend: 9 })
  const h = new Float32Array(A).fill(-6),
    rib = field(),
    tone = field(),
    rim = new Float32Array(A).fill(1)
  // A jittered 5 x 8 brick layout covers the tile without obvious rows. Later lobes sit in front.
  const lobes = Array.from({ length: 40 }, (_, k) => ({
    x: (((k % 5) + ((k / 5) & 1) * 0.5 + rnd() * 0.5) * N) / 5,
    y: ((((k / 5) | 0) + rnd() * 0.6) * N) / 8,
    rx: 27 + rnd() * rnd() * 26,
    ry: 21 + rnd() * rnd() * 17,
    z: rnd() * 13,
    a: (rnd() - 0.5) * 1.1,
    t: rnd(),
  }))
  for (const { x, y, rx, ry, z, a, t } of lobes) {
    const W = Math.ceil(rx * 1.15),
      c = Math.cos(a),
      n = Math.sin(a),
      X = Math.round(x),
      Y = Math.round(y)
    for (let v = -W; v <= W; v++)
      for (let u = -W; u <= W; u++) {
        const i = at(X + u, Y + v),
          p = (u * c + v * n) / rx,
          r = ((v * c - u * n) / ry) * (1 + p * 0.22),
          e = p * p + r * r + f[i] * 0.22 // egg shaped, slightly lumpy
        if (e >= 1) continue
        const top = z + Math.pow(1 - e, 0.6) * 17
        if (top > h[i]) {
          h[i] = top
          rib[i] = Math.sin(r * 6 + p * (t * 6 - 3) + f[i] * 3 + t * 9)
          tone[i] = t
          rim[i] = e
        }
      }
  }
  const gap = make((i) => smooth(3, -4, h[i])),
    relief = make(
      (i) =>
        h[i] +
        rib[i] * 0.55 * smooth(0.95, 0.3, rim[i]) +
        Math.min(d.e[i], 1.7) * 0.9 * smooth(0.9, 0.4, rim[i]) +
        f[i] * 2.2 +
        g[i] * 0.5
    )
  return new Paint(0x3f4b50)
    .lay(0x64716f, (i) => smooth(0.4, 1, tone[i]) * 0.65)
    .lay(0x29343d, (i) => smooth(0.5, 0, tone[i]) * 0.65)
    .lay(0x7f7a62, (i) => smooth(0, 0.8, q[i] + f[i] * 0.4) * 0.4)
    .light(relief, { k: 0.17, lx: -0.4, ly: 0.8, ao: 0.07, r: 9, edge: 0.1, cool: 0.12 })
    .lay(0x12181d, (i) => smooth(0.72, 1, rim[i]) * 0.6) // chilled glass at the margins
    .lay(0x9a8a62, (i) => gap[i] * 0.6 * (0.7 + f[i]))
    .lay(0x10151a, (i) => smooth(1.1, 0.2, d.e[i]) * smooth(0.9, 0.3, rim[i]) * smooth(-0.3, 0.3, f[i]) * 0.6)
    .lay(0xa9c0c2, (i) => smooth(0.32, 0.02, rim[i]) * smooth(-0.3, 0.5, f[i]) * 0.22)
    .flatten(0.75)
}
// Lava-tube lining: remelted glaze that sagged in curtains from old flow benches.
function drips() {
  const f = fbm(5, 5, 5, 0.52),
    g = noise(128),
    q = fbm(4, 3, 4),
    run = fbm(17, 1, 3, 0.6),
    len = fbm(20, 1, 2, 0.7)
  const lip = [
    [20, 30],
    [74, 64],
    [158, 26],
    [204, 48],
  ].map(([v, l]) => [v + rnd() * 22, l])
  let h = make((i, x, y) => f[i] * 2.4 + run[i] * 3.4 + g[i] * 0.2),
    wet = field()
  each((i, x, y) => {
    // each bench: a rounded lip with tapered drips hanging under it
    for (const [v, l] of lip) {
      const d = (((v + q[i] * 34 + f[i] * 5 - y) % N) + N) % N,
        L = l * (0.3 + Math.max(0, 0.6 + len[i] + q[i] * 0.6)),
        r = d < L ? Math.sqrt(1 - d / L) : 0
      const bead = 0.45 + 0.55 * Math.abs(Math.sin(((x * TAU) / N) * 11 + q[i] * 2))
      h[i] += r * 6 * bead
      wet[i] = Math.max(wet[i], r * bead)
    }
  })
  return new Paint(0x37313a)
    .lay(0x5a4a48, (i) => smooth(0, 0.7, q[i]) * 0.7)
    .lay(0x1c1a22, (i) => smooth(0.3, -0.6, run[i]) * 0.7)
    .lay(0x74402b, (i) => smooth(0.1, 0.8, run[i] + f[i] * 0.5) * (1 - wet[i]) * 0.5)
    .light(h, { k: 0.24, lx: -0.6, ly: 0.55, ao: 0.1, r: 6, edge: 0.22, cool: 0.14 })
    .flatten(0.8)
    .lay(
      0xaab2c2,
      (i) => smooth(0.5, 1.5, h[i] - h[at((i & M) + 2, (i >> 8) - 1)]) * smooth(0.1, 0.5, wet[i]) * 0.45
    ) // glassy glint down the lit side
}
// Lava: rafted crust with ropy folds, white-hot only in the widest cracks. p.wide = channel width.
function lava(p) {
  const f = fbm(6, 6, 5, 0.58),
    q = fbm(3, 3, 4, 0.55),
    g = noise(128),
    w = fbm(5, 5, 4)
  const c = cells(4, 4, { wx: f, wy: w, bend: 24 }),
    d = cells(11, 11, { wx: w, wy: f, bend: 12 })
  const wide = make((i) => 1.6 + smooth(-0.3, 0.6, q[i]) * p.wide),
    fine = make((i) => smooth(0.2, -0.5, q[i] + f[i] * 0.6))
  const heat = make(
    (i) =>
      Math.max(Math.exp(-((c.e[i] / wide[i]) ** 2)), Math.exp(-((d.e[i] / 1.5) ** 2)) * fine[i] * 0.7) *
      (1 + f[i] * 0.25)
  )
  const h = make(
    (i) =>
      f[i] * 3.4 +
      Math.sin(c.e[i] * 0.75 + f[i] * 5) * 0.9 +
      Math.min(c.e[i], 9) * 0.5 +
      Math.min(d.e[i], 3) * 0.5 +
      g[i] * 0.6
  )
  return new Paint(p.base)
    .lay(p.hi, (i) => smooth(0, 0.7, f[i]) * 0.7)
    .lay(p.halo, (i) => Math.exp(-c.e[i] / 11) * (p.rim ?? 0) * (0.6 + f[i] * 0.5))
    .light(h, { k: 0.3, ao: 0.14, r: 5, edge: 0.2 })
    .flatten(0.6)
    .lay(p.glow[0], (i) => Math.exp(-c.e[i] / 9) * 0.55 * (wide[i] / 6))
    .lay(p.glow[0], (i) => smooth(0.06, 0.4, heat[i]))
    .lay(p.glow[1], (i) => smooth(0.3, 0.62, heat[i]))
    .lay(p.glow[2], (i) => smooth(0.58, 0.88, heat[i]))
    .lay(p.glow[3], (i) => smooth(0.88, 1.05, heat[i]))
}
// Fractured ice lit from below: straight shears, not pool ripples.
function litIce() {
  const f = fbm(6, 6, 5, 0.55),
    q = fbm(3, 3, 4, 0.55),
    g = noise(128),
    s = scratches(90, 20, 110, 0.7, 2.6)
  const c = cells(4, 4, { wx: f, wy: q, bend: 5, jitter: 1.1 }),
    d = cells(10, 10, { wx: q, wy: f, bend: 4, jitter: 1.1 }),
    t = cells(24, 24, { wx: f, wy: q, bend: 3 })
  const wide = make((i) => 1 + smooth(-0.3, 0.7, q[i]) * 5)
  const heat = make((i) =>
    Math.max(
      Math.exp(-((c.e[i] / wide[i]) ** 2)),
      Math.exp(-((d.e[i] / 1.1) ** 2)) * smooth(0.5, -0.5, q[i] + f[i] * 0.5) * 0.7
    )
  )
  const h = make(
    (i) =>
      f[i] * 2.6 +
      (c.x[i] * (c.a[i] - 0.5) + c.y[i] * (c.b[i] - 0.5)) * 0.5 +
      (d.x[i] * (d.a[i] - 0.5) + d.y[i] * (d.b[i] - 0.5)) * 0.55 +
      t.a[i] * 1.1 +
      Math.min(c.e[i], 6) * 0.6 +
      g[i] * 0.4
  )
  return new Paint(0x2b4b66)
    .lay(0x567c93, (i) => smooth(0.35, 1, d.a[i]) * 0.6)
    .lay(0x15293f, (i) => smooth(0.45, 0, d.b[i]) * 0.75)
    .lay(0x8fb0bf, (i) => smooth(0.1, 0.8, f[i]) * 0.45)
    .light(h, { k: 0.26, ao: 0.11, r: 5, edge: 0.16 })
    .flatten(0.55)
    .lay(0xa5c9d8, (i) => s[i] * 0.5)
    .lay(0x1180bd, (i) => Math.exp(-c.e[i] / 10) * 0.75 * (0.3 + wide[i] / 6))
    .lay(0x1fa2da, (i) => smooth(0.15, 0.55, heat[i]))
    .lay(0x7fdcf5, (i) => smooth(0.5, 0.85, heat[i]))
    .lay(0xecfbff, (i) => smooth(0.85, 1, heat[i]))
}
// Clean ice exposed in fractures through dark rock.
function vein(p) {
  const f = fbm(6, 6, 5, 0.58),
    q = fbm(3, 3, 4, 0.55),
    w = fbm(5, 5, 4),
    g = noise(128),
    t = cells(20, 20, { wx: f, wy: q, bend: 4 })
  const c = cells(3, 3, { wx: f, wy: w, bend: 20, jitter: 1.1 }),
    d = cells(9, 9, { wx: w, wy: f, bend: 9 })
  const wide = make((i) => 3 + smooth(-0.45, 0.5, q[i]) * 14),
    e = make((i) => c.e[i] + f[i] * 2.5 + (t.a[i] - 0.5) * 2)
  const ice = make((i) =>
    Math.max(
      smooth(wide[i], wide[i] - 1.8, e[i]),
      smooth(1.7, 0.5, d.e[i]) * smooth(0.35, -0.25, q[i]) * 0.85
    )
  )
  const h = make(
    (i) =>
      f[i] * 3.4 +
      g[i] * 0.6 +
      (1 - ice[i]) * (2.6 + Math.min(d.e[i], 4) * 0.6 + d.a[i] * 3) +
      ice[i] * ((t.x[i] * (t.a[i] - 0.5) + t.y[i] * (t.b[i] - 0.5)) * 0.7 + Math.min(t.e[i], 1.4) * 0.7)
  )
  return new Paint(p.base)
    .lay(p.hi, (i) => smooth(0.3, 1, d.a[i]) * 0.65)
    .lay(p.lo, (i) => smooth(0.4, 0, d.b[i]) * 0.65)
    .lay(0x7f98a3, (i) => smooth(wide[i] + 7, wide[i], e[i]) * 0.5)
    .lay(0x9cc6d8, ice)
    .lay(0xeaf7f9, (i) => ice[i] * smooth(wide[i] * 0.75, wide[i] * 0.1, Math.max(0, c.e[i]) + t.a[i] * 4))
    .lay(0x4f93b4, (i) => ice[i] * smooth(1.3, 0.2, t.e[i]) * 0.55)
    .light(h, { k: 0.2, ao: 0.1, r: 6, edge: 0.13, cool: 0.1 })
    .flatten(0.4)
}
// Ring run power deck: dark cells between bright charge channels.
function charge() {
  const g = noise(128),
    f = fbm(8, 8, 5, 0.6),
    q = fbm(4, 4, 4),
    s = scratches(90, 10, 70, 0, 0.4)
  const jx = (x) => Math.min(x & 63, 64 - (x & 63)),
    jy = (y) => Math.min(y & 127, 128 - (y & 127)),
    slot = (x, y) => Math.max(Math.abs(jx(x) - 32) - 2.6, Math.abs(jy(y) - 37) - 24)
  const h = make(
    (i, x, y) =>
      f[i] * 0.9 +
      g[i] * 0.35 +
      smooth(0.4, 2.4, Math.min(jx(x), jy(y))) * 3 -
      smooth(5, 3, slot(x, y)) * 3 +
      Math.sin((y * TAU) / 8) * 0.7 * smooth(7, 9, slot(x, y))
  )
  return new Paint(0x3f3a3d)
    .lay(0x5b5351, (i) => smooth(0, 0.7, q[i]) * 0.6)
    .light(h, { k: 0.3, ao: 0.18, r: 4, edge: 0.22 })
    .flatten(0.6)
    .lay(0x86503a, (i) => smooth(-0.1, 0.7, q[i] + f[i] * 0.4) * 0.5)
    .lay(0x9a9290, (i) => s[i] * 0.5)
    .lay(0x0f5f96, (i, x, y) => Math.exp(-Math.max(0, slot(x, y)) / 5) * 0.8)
    .lay(0x49c4f2, (i, x, y) => smooth(1.5, -0.5, slot(x, y)))
    .lay(0xeafcff, (i, x, y) => smooth(0.2, -2, slot(x, y)))
}

// Painters for the small moons ----------------------------------------------
// Powder deep enough to slump: soft parallel grooves with pit chains along them, as on Phobos.
function powder(p) {
  const f = fbm(4, 4, 6, 0.5),
    q = fbm(4, 4, 5, 0.55),
    g = noise(128),
    w = fbm(3, 3, 4),
    s = stones(24, p.keep ?? 0.92, 2.4)
  const l1 = line(1, 2, 0.2, w, 0.12),
    l2 = line(1, 2, 0.62, w, 0.2),
    l3 = line(2, -1, 0.4, q, 0.1),
    groove = field(),
    h = field()
  each((i, x, y) => {
    const a = l1(i, x, y) / 9,
      b = l2(i, x, y) / 5,
      c = l3(i, x, y) / 6,
      pit = 0.55 + 0.45 * Math.sin((((x * 2 - y) * TAU) / N) * 5 + q[i] * 4) // beads the groove
    groove[i] = Math.max(
      Math.exp(-a * a) * pit,
      Math.exp(-b * b) * 0.7,
      Math.exp(-c * c) * 0.5 * smooth(-0.2, 0.4, q[i])
    )
    h[i] = f[i] * 5 + g[i] * 0.35 + s.h[i] * 1.1 - groove[i] * 5.5
  })
  const ray = craters(h, p.pits)
  return new Paint(p.base)
    .lay(p.hi, (i) => smooth(-0.1, 0.7, f[i]) * 0.75)
    .lay(p.lo, (i) => smooth(0.1, -0.7, q[i]) * 0.7)
    .lay(p.lo, (i) => groove[i] * 0.45)
    .lay(p.pale, (i) => ray[i] * 0.35)
    .lay(p.rock, (i) => s.m[i] * 0.8)
    .light(h, { k: 0.17, ao: 0.07, r: 8, edge: 0.08 })
    .flatten(0.8)
    .soft(0.9)
}
// Boulder field, stones on stones at three sizes. Frost survives only on the faces that look away from the sun.
function rubble(p) {
  const a = stones(6, 0.42, 10, 0.6),
    b = stones(13, 0.4, 5, 0.55),
    c = stones(30, 0.4, 2.1),
    f = fbm(6, 6, 5, 0.58),
    q = fbm(3, 3, 5, 0.55),
    g = noise(128)
  const h = make((i) => Math.max(a.h[i] * 1.15, b.h[i] * 1.05, c.h[i] * 0.9) + f[i] * 2.2 + g[i] * 0.6),
    big = make((i) => Math.max(a.m[i], b.m[i]))
  const shade = make((i, x, y) => h[at(x - 3, y + 3)] - h[at(x + 1, y - 1)])
  return new Paint(p.base)
    .lay(p.lo, (i) => smooth(0.2, -0.6, f[i]) * 0.7)
    .lay(p.rock, (i) => c.m[i] * 0.6)
    .lay(p.rock, big)
    .lay(p.hi, (i) => a.m[i] * (a.c.b[i] > 0.5) * 0.6 + b.m[i] * (b.c.b[i] > 0.65) * 0.6)
    .light(h, { k: 0.2, ao: 0.1, r: 7, edge: 0.13, cool: 0.1 })
    .flatten(0.8)
    .lay(p.frost, (i) => smooth(0.5, 4, shade[i]) * smooth(-0.35, 0.35, q[i]) * 0.8)
    .lay(p.frost, (i) => (1 - big[i]) * smooth(0.15, 0.75, q[i] + f[i] * 0.3) * 0.55)
    .soft(0.9)
}
// Ice shattered into tilted plates. Snow bridges some of the cracks, the open ones go deep blue.
function floes(p) {
  const f = fbm(5, 5, 6, 0.5),
    q = fbm(4, 4, 4, 0.55),
    z = fbm(3, 3, 3),
    g = noise(128),
    c = cells(4, 4, { wx: f, wy: q, bend: 9, jitter: 1.1 }),
    d = cells(10, 10, { wx: q, wy: f, bend: 5, jitter: 1.1 })
  const open = make((i) => smooth(-0.45, 0.25, z[i])),
    wide = make((i) => 1.6 + 4 * smooth(-0.1, 0.7, q[i])),
    fine = make((i) => smooth(0.25, -0.3, z[i] + (c.b[i] - 0.5) * 0.6))
  const h = make(
    (i) =>
      (c.x[i] * (c.a[i] - 0.5) + c.y[i] * (c.b[i] - 0.5)) * 0.3 +
      c.a[i] * 4 +
      Math.min(c.e[i], wide[i] + 1.5) * 1.2 * open[i] +
      ((d.x[i] * (d.a[i] - 0.5) + d.y[i] * (d.b[i] - 0.5)) * 0.3 + Math.min(d.e[i], 1.8) * 0.8) * fine[i] +
      f[i] * 3.2 +
      g[i] * 0.3
  )
  return new Paint(p.base)
    .lay(p.hi, (i) => smooth(0.3, 0.95, c.a[i]) * 0.7)
    .lay(p.lo, (i) => smooth(0.45, 0, c.b[i]) * 0.55)
    .lay(p.hi, (i) => smooth(0.05, 0.7, f[i]) * 0.6)
    .lay(p.lo, (i) => smooth(1.6, 0.2, d.e[i]) * fine[i] * 0.75)
    .light(h, { k: 0.17, ao: 0.07, r: 7, edge: 0.09, cool: 0.12 })
    .flatten(0.8)
    .soft(0.7)
    .lay(p.lo, (i) => smooth(wide[i] + 7, wide[i], c.e[i]) * open[i] * 0.5)
    .lay(p.deep, (i) => smooth(wide[i], wide[i] * 0.35, c.e[i]) * open[i] * 0.9)
}
// Red rock under a patchy crust of sulfur: yellow skins with cracked, lifted rims and white fumarole salts.
function stain(p) {
  const f = fbm(6, 6, 5, 0.56),
    q = fbm(7, 7, 5, 0.6),
    g = noise(128),
    s = stones(22, 0.82, 3),
    c = cells(12, 12, { wx: f, wy: q, bend: 8 }),
    d = make((i) => q[i] + f[i] * 0.28)
  const skin = make((i) => smooth(0.12, 0.26, d[i])),
    h = make(
      (i) =>
        f[i] * 4.6 +
        g[i] * 0.5 +
        s.h[i] * 1.1 * (1 - skin[i]) +
        skin[i] * (2.4 + Math.min(c.e[i], 2.2) * 0.8) +
        smooth(0.12, 0.03, Math.abs(d[i] - 0.25)) * 1.3
    )
  return new Paint(p.base)
    .lay(p.hi, (i) => smooth(0, 0.8, f[i]) * 0.7)
    .lay(p.lo, (i) => smooth(0, -0.7, f[i]) * 0.7)
    .lay(p.lo, (i) => s.m[i] * 0.7)
    .lay(p.rust, (i) => smooth(-0.25, 0.2, d[i]) * 0.6)
    .lay(p.salt, (i) => skin[i] * (0.5 + f[i] * 0.4))
    .lay(p.pale, (i) => smooth(0.5, 1, d[i]) * 0.6)
    .lay(p.rust, (i) => skin[i] * smooth(1.4, 0.2, c.e[i]) * 0.6)
    .light(h, { k: 0.18, ao: 0.085, r: 6, edge: 0.11 })
    .flatten(0.75)
    .soft(0.88)
}
// Riven slate: thin sheets broken back in steps, so parallel edges run across each block, and a few sharp splinters.
function sheets(p) {
  const f = fbm(3, 3, 5, 0.45),
    q = fbm(5, 5, 5, 0.55),
    g = noise(128),
    c = cells(4, 4, { wx: q, wy: f, bend: 5, jitter: 1.1 }),
    s = stones(20, 0.9, 3, 0.8)
  const v = make(
      (i) =>
        f[i] * 1.3 + c.b[i] * 3 + (c.x[i] * Math.cos(c.a[i] * TAU) + c.y[i] * Math.sin(c.a[i] * TAU)) * 0.085
    ),
    n = make((i) => Math.floor(v[i])),
    u = make((i) => v[i] - n[i])
  const tone = (k) => {
    const t = Math.sin(k * 127.1 + 3) * 43758.5
    return t - Math.floor(t)
  }
  const h = make(
    (i) =>
      (n[i] + smooth(0, 0.13, u[i])) * 4.6 +
      Math.min(c.e[i], 1.6) * 1.2 +
      q[i] * 1.4 +
      g[i] * 0.3 +
      s.h[i] * 1.2
  )
  return new Paint(p.base)
    .lay(p.hi, (i) => smooth(0.5, 1, tone(n[i])) * 0.75)
    .lay(p.lo, (i) => smooth(0.45, 0, tone(n[i])) * 0.7)
    .lay(p.rust, (i) => smooth(0.25, 0.85, q[i]) * 0.4)
    .lay(p.hi, (i) => s.m[i] * 0.5)
    .light(h, { k: 0.2, ao: 0.1, r: 6, edge: 0.13, cool: 0.1 })
    .flatten(0.8)
    .soft(0.9)
    .lay(p.pale, (i) => smooth(0.3, 0.05, u[i]) * smooth(0, 0.5, q[i]) * 0.45)
    .lay(p.lo, (i) => smooth(1.1, 0.2, c.e[i]) * 0.7)
}
// Crossed crystal lamellae of etched meteoric iron. Whole numbers of lines per tile, a new heading in every grain.
const HATCH = [
  [23, 0],
  [11, 20],
  [11, -20],
  [0, 23],
]
const etch = (c, w) =>
  make((i, x, y) => {
    const [a, b] = HATCH[(c.a[i] * 4) & 3]
    return Math.sin(((x * a + y * b) / N + w[i] * 0.5) * TAU) * smooth(0.5, 2.5, c.e[i])
  })
// Bare nickel-iron: heat-dimpled metal in big faceted plates, bright where scoured, rust in the hollows.
function iron(p) {
  const f = fbm(5, 5, 5, 0.55),
    q = fbm(3, 3, 5, 0.55),
    g = noise(128),
    c = cells(4, 4, { wx: f, wy: q, bend: 7, jitter: 1.1 }),
    d = cells(9, 9, { wx: q, wy: f, bend: 10 }),
    l = etch(c, q)
  const bare = make((i) => smooth(-0.25, 0.35, q[i] + (c.b[i] - 0.5) * 0.7)),
    bowl = make((i) => Math.sqrt(Math.min(d.e[i], 11)))
  const h = make(
    (i) =>
      c.a[i] * 9 +
      (c.x[i] * (c.b[i] - 0.5) + c.y[i] * (c.a[i] - 0.5)) * 0.24 +
      Math.min(c.e[i], 3) * 1.2 -
      bowl[i] * 1.1 * (0.4 + 0.6 * bare[i]) +
      l[i] * 0.4 * bare[i] +
      f[i] * 2 +
      g[i] * 0.4 * (1.4 - bare[i])
  )
  return new Paint(p.base)
    .lay(p.hi, (i) => bare[i] * smooth(0.2, 0.9, c.b[i]) * 0.8)
    .lay(p.lo, (i) => smooth(0.4, 0, c.a[i]) * 0.6)
    .lay(p.pale, (i) => smooth(0.2, 1, l[i]) * bare[i] * 0.3)
    .lay(p.rust, (i) => (1 - bare[i]) * (0.55 + f[i] * 0.5))
    .lay(p.rust, (i) => smooth(5, 1, c.e[i]) * 0.55)
    .light(h, { k: 0.2, ao: 0.1, r: 7, edge: 0.16, cool: 0.12 })
    .flatten(0.75)
    .soft(0.92)
}
// Coarse olivine sand between knobs of black pyroxene.
function crystals(p) {
  const f = fbm(5, 5, 5, 0.56),
    q = fbm(3, 3, 5, 0.55),
    g = noise(128),
    c = cells(46, 46, { wx: f, wy: q, bend: 3 }),
    d = cells(9, 9, { wx: f, wy: q, bend: 12 }),
    s = stones(18, 0.72, 4, 0.7)
  const knob = make((i) => smooth(0.12, 0.32, q[i] + (d.a[i] - 0.5) * 0.5) * smooth(0.3, 2, d.e[i]))
  const h = make(
    (i) =>
      f[i] * 4 +
      Math.min(c.e[i], 1.5) * 0.8 +
      c.a[i] * 0.8 +
      knob[i] * (5 + Math.min(d.e[i], 7) * 0.9 + (d.x[i] * (d.b[i] - 0.5) + d.y[i] * (d.a[i] - 0.5)) * 0.3) +
      s.h[i] * (1 - knob[i]) * 0.9 +
      g[i] * 0.4
  )
  return new Paint(p.base)
    .lay(p.hi, (i) => smooth(0.45, 1, c.a[i]) * 0.7)
    .lay(p.lo, (i) => smooth(0.4, 0, c.b[i]) * 0.6)
    .lay(p.hi, (i) => smooth(0, 0.8, f[i]) * 0.5)
    .lay(p.rock, (i) => s.m[i] * 0.75)
    .lay(p.rock, knob)
    .lay(p.pale, (i) => (1 - knob[i]) * (c.a[i] > 0.94) * smooth(0.3, 1.3, c.e[i]) * 0.55)
    .light(h, { k: 0.19, ao: 0.09, r: 7, edge: 0.12, cool: 0.08 })
    .flatten(0.8)
    .soft(0.85)
}
// Pierced steel planking laid lengthwise and half lost under fines. p.sand = how much of it is buried.
function planking(p) {
  const f = fbm(6, 6, 5, 0.56),
    q = fbm(3, 4, 5, 0.55),
    g = noise(128),
    s = scratches(120, 16, 120, 0, 0.2),
    tone = Array.from({ length: 8 }, () => rnd() - 0.5)
  const jx = (x) => Math.min(x & 63, 64 - (x & 63)),
    jy = (x, y) => {
      const v = (y + [0, 150, 70, 214][x >> 6]) & M
      return Math.min(v, N - v)
    }
  const hole = (x, y) => {
    const a = (((x + 11) & 63) % 21) - 10.5,
      b = Math.max(0, Math.abs(((y + ((((x + 11) & 63) / 21) | 0) * 16) & 31) - 16) - 6)
    return jx(x) < 4 ? 9 : Math.hypot(a, b)
  }
  const sand = make((i, x, y) =>
    smooth(-0.22, 0.3, q[i] * 0.75 + f[i] * 0.55 + p.sand + smooth(7, 0, jx(x)) * 0.25)
  )
  const h = make((i, x, y) => {
    const m = 1 - sand[i]
    return (
      f[i] * 2.6 * sand[i] +
      sand[i] * 1.8 +
      g[i] * 0.4 +
      m * (smooth(0.4, 2.2, Math.min(jx(x), jy(x, y))) * 2 - smooth(4.4, 2.8, hole(x, y)) * 2.4) -
      s[i] * 0.4 * m
    )
  })
  return new Paint(p.steel)
    .mul((i, x) => 1 + tone[((x >> 6) * 3) & 7] * 0.3)
    .lay(p.rust, (i) => smooth(-0.1, 0.7, f[i]) * 0.55)
    .lay(p.dark, (i, x, y) => smooth(4, 2.8, hole(x, y)) * 0.7)
    .lay(p.dark, (i, x, y) => smooth(1.8, 0.6, Math.min(jx(x), jy(x, y) + 0.8)) * 0.7)
    .lay(p.base, sand)
    .lay(p.hi, (i) => sand[i] * smooth(0, 0.8, f[i]) * 0.7)
    .lay(p.lo, (i) => sand[i] * smooth(0, -0.8, q[i]) * 0.5)
    .light(h, { k: 0.24, lx: -0.45, ly: 0.7, ao: 0.12, r: 5, edge: 0.14 })
    .flatten(0.7)
    .soft(p.road ? 0.5 : 0.85)
    .lay(p.scratch, (i) => s[i] * (1 - sand[i]) * 0.35)
}
// Split flagstones, no two the same grey, their sheets broken back in shallow steps.
function flagRoad(p) {
  const f = fbm(8, 8, 5, 0.6),
    q = fbm(4, 4, 4),
    g = noise(128),
    lay = fbm(4, 4, 4, 0.5),
    s = scratches(130, 16, 120, 0, 0.2)
  const c = blocks(5, 3, { wx: q, wy: f, bend: 5, jitter: 0.8 }),
    cr = cells(4, 3, { wx: f, wy: q, bend: 18 }),
    v = make((i) => lay[i] * 3 + c.a[i] * 7),
    step = make((i) => {
      const u = v[i] - Math.floor(v[i])
      return Math.floor(v[i]) + smooth(0, 0.12, u)
    })
  const h = make(
    (i) =>
      Math.min(c.e[i], 2.6) * 1.3 +
      c.x[i] * (c.b[i] - 0.5) * 0.12 +
      step[i] * 0.9 +
      f[i] * 1.3 +
      g[i] * 0.5 -
      smooth(1.5, 0.2, cr.e[i]) * 1.6 * (c.b[i] > 0.55) -
      s[i] * 0.5
  )
  return new Paint(p.base)
    .lay(p.hi, (i) => smooth(0.45, 1, c.a[i]) * 0.8)
    .lay(p.lo, (i) => smooth(0.5, 0, c.a[i]) * 0.8)
    .lay(p.rust, (i) => (c.b[i] > 0.72) * smooth(-0.3, 0.6, q[i]) * 0.45)
    .light(h, { k: 0.24, lx: -0.5, ly: 0.65, ao: 0.14, r: 4, edge: 0.15, cool: 0.1 })
    .flatten(0.8)
    .soft(0.5)
    .lay(p.scratch, (i) => s[i] * 0.25)
    .lay(p.seal, (i) => smooth(1.5, 0.4, c.e[i]) * 0.6)
}
// Forged plates, etched by the frost of space: lamellae show through the polish.
function forgedRoad(p) {
  const f = fbm(6, 6, 5, 0.56),
    q = fbm(3, 4, 5, 0.55),
    g = noise(128),
    s = scratches(200, 20, 150, 0, 0.16),
    c = cells(6, 4, { wx: q, wy: f, bend: 12 }),
    l = etch(c, q)
  const jx = (x) => Math.min(x & 127, 128 - (x & 127)),
    jy = (x, y) => Math.abs((x < 128 ? y : (y + 128) & M) - 128),
    bead = (x, y) => Math.sin((y * TAU) / 6) * smooth(4.5, 2, jx(x))
  const h = make(
    (i, x, y) =>
      f[i] * 1.2 +
      g[i] * 0.3 +
      l[i] * 0.4 +
      smooth(5, 2, jx(x)) * 2 +
      bead(x, y) * 0.4 -
      smooth(3, 1, jy(x, y)) * 2.4 +
      c.a[i] * 0.8 -
      s[i] * 0.4
  )
  return new Paint(p.base)
    .lay(p.hi, (i) => smooth(0.4, 1, c.b[i]) * 0.55)
    .lay(p.lo, (i) => smooth(0.4, 0, c.a[i]) * 0.5)
    .lay(p.pale, (i) => smooth(0, 1, l[i]) * 0.2)
    .light(h, { k: 0.28, lx: -0.45, ly: 0.65, ao: 0.17, r: 4, edge: 0.2, cool: 0.14 })
    .flatten(0.85)
    .soft(0.5)
    .lay(p.rust, (i, x, y) => smooth(20, 2, Math.min(jx(x), jy(x, y))) * 0.4 * smooth(-0.35, 0.5, f[i]))
    .lay(p.rust, (i) => smooth(0.25, 0.8, q[i]) * 0.3)
    .lay(p.scratch, (i) => s[i] * 0.25)
    .lay(0x141216, (i, x, y) => smooth(1.8, 0.6, jy(x, y)) * 0.7)
}
// Steeply cleaved slate or iron: leaning sheets, snapped at uneven heights. p.lam = lamination strength.
function cleaved(p) {
  const f = fbm(5, 5, 5, 0.55),
    q = fbm(2, 3, 4, 0.5),
    g = noise(128),
    wash = fbm(24, 2, 4, 0.6),
    c = blocks(9, 2, { wx: q, wy: f, bend: 22, jitter: 1 }),
    k = blocks(25, 3, { wx: q, wy: f, bend: 22, jitter: 1 })
  const h = make(
    (i) =>
      c.a[i] * 11 +
      c.c[i] * 6 +
      c.x[i] * (c.b[i] - 0.5) * 0.5 +
      Math.min(c.e[i], 3) +
      k.a[i] * 3 * p.lam +
      k.x[i] * (k.b[i] - 0.5) * 0.5 +
      Math.min(k.e[i], 1.3) * 0.7 * p.lam +
      f[i] * 2.8 +
      g[i] * 0.5
  )
  const up = make((i, x, y) => h[at(x, y)] - h[at(x, y + 3)])
  return new Paint(p.base)
    .lay(p.hi, (i) => smooth(0.4, 1, k.a[i]) * 0.7)
    .lay(p.lo, (i) => smooth(0.5, 0.05, c.a[i]) * 0.65)
    .lay(p.rust, (i) => smooth(0.05, 0.75, wash[i] + q[i] * 0.4) * 0.5)
    .light(h, { k: 0.14, lx: -0.55, ly: 0.7, ao: 0.08, r: 7, edge: 0.13, cool: 0.1 })
    .flatten(0.8)
    .lay(p.lo, (i) => smooth(1.6, 0.2, c.e[i]) * 0.6)
    .lay(p.pale, (i) => smooth(2.4, 7, up[i]) * p.frost)
}
// Welded rubble: blocks of every size set in dark matrix.
function breccia(p) {
  const f = fbm(6, 6, 5, 0.56),
    q = fbm(3, 3, 4),
    g = noise(128),
    a = stones(5, 0.35, 12, 0.55),
    b = stones(11, 0.35, 6, 0.5),
    c = stones(24, 0.45, 2.6)
  const h = make((i) => Math.max(a.h[i], b.h[i] * 1.1, c.h[i]) * 0.95 + f[i] * 4 + g[i] * 0.6),
    up = make((i, x, y) => h[at(x, y)] - h[at(x, y + 3)])
  return new Paint(p.base)
    .lay(p.lo, (i) => smooth(0.2, -0.6, f[i]) * 0.6)
    .lay(p.rock, (i) => Math.max(a.m[i], b.m[i], c.m[i] * 0.6) * 0.8)
    .lay(p.hi, (i) => a.m[i] * (a.c.b[i] > 0.6) * 0.7 + b.m[i] * (b.c.b[i] > 0.7) * 0.6)
    .light(h, { k: 0.17, lx: -0.5, ly: 0.75, ao: 0.09, r: 7, edge: 0.13, cool: 0.1 })
    .flatten(0.8)
    .lay(p.frost, (i) => smooth(1.8, 6, up[i]) * smooth(-0.5, 0.3, q[i]) * (p.cap ?? 0.6))
}

// Palettes -------------------------------------------------------------------
const GAN = { base: 0x5d5047, hi: 0x7f6d5b, lo: 0x372f2e, pale: 0xbcc8cd },
  CAL = { base: 0x48423f, hi: 0x685e57, lo: 0x262326, pale: 0xc3d0d8 }
const RING = { base: 0x7b4a38, hi: 0xa06a4e, lo: 0x44291f, pale: 0xc7a184 }
const paint = {
  road: [
    () => bed({ base: 0x4b4541, hi: 0x5e554e, lo: 0x383330, crack: [0x1c1918, 0.55] }),
    () => bed({ base: 0x7391a6, hi: 0x94b0c0, lo: 0x55738b, cells: 3, crack: [0xd6e8f0, 0.42] }),
    () => bed({ base: 0x8a8d90, hi: 0xa3a6a6, lo: 0x6e7176, crack: [0x55585e, 0.3] }),
    () => bed({ base: 0x2c2e35, hi: 0x3a3c44, lo: 0x1f2026, crack: [0x14151a, 0.5] }),
    () => bed({ base: 0x3f5a58, hi: 0x55706a, lo: 0x2b4347, crack: [0x1d3133, 0.3] }),
    () => bed({ base: 0x32302f, hi: 0x3f3c3a, lo: 0x252423, crack: [0x141210, 0.5] }),
    () => bed({ base: 0x76777c, hi: 0x8f9094, lo: 0x5a5b61, soft: 0.45, crack: [0x4a4a50, 0] }),
  ],
  shoulder: [
    () =>
      gravel({ base: 0x9c6a2c, hi: 0xc99b3e, lo: 0x6a3a20, rock: 0x39322f, rock2: 0x5b4e47, salt: 0xc7a660 }),
    () =>
      gravel({
        base: 0x9cbccb,
        hi: 0xd6e6ea,
        lo: 0x94694f,
        rock: 0xa3cadd,
        rock2: 0xe4f0f3,
        salt: 0x5c9cc4,
        cool: 0.12,
      }),
    () =>
      gravel({ base: 0x5a4e45, hi: 0x7b6c5e, lo: 0x352d2b, rock: 0x6e6259, rock2: 0x463d3a, salt: 0xc9d2d2 }),
    () =>
      gravel({ base: 0x433d3b, hi: 0x5f5751, lo: 0x252225, rock: 0x57504d, rock2: 0x353133, salt: 0xc9d6dd }),
    () =>
      gravel({ base: 0x4a5b5a, hi: 0x8d8a70, lo: 0x273740, rock: 0x364347, rock2: 0x5a6a68, salt: 0xc9c6a8 }),
    () =>
      gravel({ base: 0x3b3538, hi: 0x5a4d4a, lo: 0x201d23, rock: 0x322f37, rock2: 0x514e59, salt: 0x8c4a2b }),
    () => gravel({ ...RING, rock: 0x6d4233, rock2: 0x935d45, salt: 0xc7a184 }),
  ],
  ground: [
    sulfur,
    plainsIce,
    () =>
      regolith({
        ...GAN,
        frost: 0.42,
        pits: [
          [10, 3],
          [6, 7],
          [3.5, 18],
        ],
      }),
    () =>
      regolith({
        ...CAL,
        frost: 1,
        keep: 0.9,
        soft: 0.95,
        pits: [
          [13, 3],
          [8, 8],
          [5, 16],
          [3, 40],
        ],
      }),
    seabed,
    ropes,
    () =>
      regolith({
        ...RING,
        frost: 0.35,
        keep: 0.92,
        soft: 0.75,
        pits: [
          [9, 2],
          [5, 6],
          [3, 14],
        ],
      }),
  ],
  cliff: [
    basaltCliff,
    iceCliff,
    () => beds({ ...GAN, ice: 0.3, frost: 0.5 }),
    () => beds({ ...CAL, ice: 0.14, frost: 0.85 }),
    pillows,
    drips,
    () => beds({ ...RING, ice: 0, frost: 0.4 }),
  ],
  hot: [
    () =>
      lava({
        base: 0x2b2325,
        hi: 0x51423d,
        halo: 0,
        wide: 7,
        glow: [0x8c1c08, 0xe04808, 0xff9c1c, 0xffe28a],
      }),
    litIce,
    () => vein(GAN),
    () => vein(CAL),
    () =>
      lava({
        base: 0x2a3337,
        hi: 0x5a6766,
        halo: 0xb3ab86,
        rim: 0.8,
        wide: 5,
        glow: [0x9a3a10, 0xe8791c, 0xffc04a, 0xfff0b8],
      }),
    () =>
      lava({
        base: 0x261f22,
        hi: 0x43373a,
        halo: 0,
        wide: 13,
        glow: [0x941c06, 0xe84c08, 0xffa622, 0xffeaa0],
      }),
    charge,
  ],
}

// Small-moon families ---------------------------------------------------------
// Each is a full set of painters with its own means, macro tint, growth from the road edges and gain.
// `on` lists the scenery styles it may appear with: 0 lava field, 1 ice, 2 ridges, 3 basin.
const LAVA = {
  base: 0x2b2325,
  hi: 0x51423d,
  halo: 0,
  wide: 7,
  glow: [0x8c1c08, 0xe04808, 0xff9c1c, 0xffe28a],
}
const DUST = {
  base: 0x74483a,
  hi: 0x97644c,
  lo: 0x482b25,
  pale: 0xb98d70,
  rock: 0x45302b,
  rock2: 0x634036,
  salt: 0xb98f70,
}
const COAL = {
  base: 0x2c2a2d,
  hi: 0x56545a,
  lo: 0x171619,
  rock: 0x403e43,
  rock2: 0x232226,
  pale: 0xc4cddb,
  frost: 0xc4cddb,
  salt: 0xc4cddb,
}
const PACK = {
  base: 0xa9cfe0,
  hi: 0xe9f4f7,
  lo: 0x6fa6c4,
  deep: 0x1d5f8c,
  rock: 0x9cc4d8,
  rock2: 0xdfeef3,
  salt: 0x4f94ba,
  cool: 0.12,
}
const BRIM = {
  base: 0x73402f,
  hi: 0x935b42,
  lo: 0x40241f,
  rust: 0x8f5228,
  salt: 0xb8974a,
  pale: 0xd8cfa6,
  rock: 0x4d2d26,
  rock2: 0x6d4030,
}
const SLATE = {
  base: 0x515b67,
  hi: 0x7e8a97,
  lo: 0x2b313a,
  rust: 0x74605a,
  pale: 0xb9c5ce,
  rock: 0x3d4651,
  rock2: 0x6d7b8a,
  salt: 0x9fb2c2,
}
const IRON = {
  base: 0x6a6765,
  hi: 0x9b9893,
  lo: 0x37353a,
  rust: 0x7a4526,
  pale: 0xcfccc4,
  rock: 0x55534f,
  rock2: 0x8d8a86,
  salt: 0x8a4f2a,
}
const TAN = {
  base: 0xa58a66,
  hi: 0xc6ab84,
  lo: 0x745b42,
  pale: 0xdcc8a4,
  rock: 0x7b6750,
  rock2: 0x94805f,
  salt: 0xd8c7a6,
}
const OLIV = {
  base: 0x5c5f49,
  hi: 0x848668,
  lo: 0x35372d,
  pale: 0xc0c49a,
  rock: 0x272725,
  rock2: 0x4e5140,
  salt: 0xadb088,
}
const FAMILIES = [
  {
    name: 'dust',
    on: [2, 3],
    pal: DUST,
    mean: [0.085, 0.1, 0.12, 0.085],
    tint: [
      [0.72, 0.62, 0.6],
      [1.25, 1.12, 1.05],
    ],
    edge: [0x8f5a42, 0.7],
    road: () => bed({ base: 0x6b4a40, hi: 0x83604f, lo: 0x4f352e, crack: [0x33211d, 0.5] }),
    wear: { grain: [1, 0.3, 0] },
    ground: () =>
      powder({
        ...DUST,
        pits: [
          [9, 2],
          [5, 5],
          [3, 12],
        ],
      }),
    cliff: () => beds({ ...DUST, ice: 0, frost: 0.45 }),
  },
  {
    name: 'charcoal',
    on: [1, 3],
    pal: COAL,
    mean: [0.036, 0.05, 0.05, 0.045],
    tint: [
      [0.8, 0.8, 0.85],
      [1.25, 1.35, 1.45],
    ],
    edge: [0xa9c0ce, 0.6],
    road: () => bed({ base: 0x37363b, hi: 0x48474d, lo: 0x27262b, crack: [0x17161a, 0.55] }),
    wear: { grain: [1.1, 0, 0] },
    ground: () => rubble(COAL),
    cliff: () => breccia(COAL),
  },
  {
    name: 'pack ice',
    on: [1],
    pal: PACK,
    mean: [0.16, 0.36, 0.48, 0.24],
    tint: [
      [0.72, 0.85, 1],
      [1.05, 1.08, 1.12],
    ],
    gain: [1, 1.4, 1.75],
    road: () => bed({ base: 0x7f9fb2, hi: 0x9dbbca, lo: 0x628498, cells: 3, crack: [0xd9eaf1, 0.35] }),
    wear: { grain: [0.25, 0.75, 0], shine: 1.3, seam: [0.05, 0.07, 0.08] },
    ground: () => floes(PACK),
    cliff: iceCliff,
  },
  {
    name: 'brimstone',
    on: [0],
    pal: BRIM,
    mean: [0.06, 0.1, 0.15, 0.08],
    tint: [
      [0.78, 0.62, 0.55],
      [1.2, 1.15, 0.95],
    ],
    edge: [0xa5833c, 0.5],
    road: () => bed({ base: 0x4d3b38, hi: 0x634b43, lo: 0x362827, crack: [0x7d6128, 0.5] }),
    wear: { grain: [1, 0, 0.4] },
    ground: () => stain(BRIM),
    cliff: () => beds({ ...BRIM, pale: 0xc79a30, ice: 0.12, frost: 0.6 }),
  },
  {
    name: 'slate',
    on: [1, 2],
    pal: SLATE,
    mean: [0.095, 0.095, 0.11, 0.09],
    tint: [
      [0.72, 0.74, 0.8],
      [1.2, 1.2, 1.25],
    ],
    road: () =>
      flagRoad({
        base: 0x55626f,
        hi: 0x74828f,
        lo: 0x3a4552,
        rust: 0x6b5d5a,
        scratch: 0xa3b2bf,
        seal: 0x1b2027,
      }),
    wear: { grain: [0.6, 0.4, 0] },
    ground: () => sheets(SLATE),
    cliff: () => cleaved({ ...SLATE, lam: 1, frost: 0.4 }),
  },
  {
    name: 'iron',
    on: [0, 2, 3],
    pal: IRON,
    mean: [0.09, 0.07, 0.075, 0.075],
    tint: [
      [0.85, 0.7, 0.6],
      [1.2, 1.2, 1.22],
    ],
    road: () =>
      forgedRoad({
        base: 0x64636a,
        hi: 0x85848a,
        lo: 0x44434a,
        pale: 0xb6b5b8,
        rust: 0x78452a,
        scratch: 0xd0d0d4,
      }),
    wear: { grain: [0.2, 1, 0], shine: 1.6 },
    ground: () => iron(IRON),
    cliff: () => cleaved({ ...IRON, lam: 0.35, frost: 0.25 }),
  },
  {
    name: 'tan',
    on: [2, 3],
    pal: TAN,
    mean: [0.115, 0.17, 0.22, 0.15],
    tint: [
      [0.8, 0.72, 0.64],
      [1.1, 1.1, 1.12],
    ],
    edge: [0xa88a64, 0.92],
    road: () =>
      planking({
        ...TAN,
        road: true,
        sand: -0.38,
        steel: 0x7f7a72,
        dark: 0x3b342e,
        rust: 0x86583c,
        scratch: 0xc9c4ba,
      }),
    wear: { grain: [0.8, 0.3, 0], drift: 0.42 },
    shoulder: () =>
      planking({ ...TAN, sand: 0.12, steel: 0x7a746b, dark: 0x2f2925, rust: 0x86583c, scratch: 0xc9c4ba }),
    ground: () =>
      regolith({
        ...TAN,
        frost: 0.45,
        keep: 0.95,
        soft: 0.8,
        pits: [
          [12, 2],
          [6, 6],
          [3.2, 22],
        ],
      }),
    cliff: () => beds({ ...TAN, ice: 0, frost: 0.4 }),
  },
  {
    name: 'olivine',
    on: [0, 2],
    pal: OLIV,
    mean: [0.045, 0.07, 0.085, 0.06],
    tint: [
      [0.7, 0.74, 0.72],
      [1.22, 1.18, 1],
    ],
    road: () => bed({ base: 0x3b4139, hi: 0x4c5445, lo: 0x292e29, crack: [0x8a9560, 0.5] }),
    wear: { grain: [1.1, 0, 0], sky: [0.075, 0.095, 0.045] },
    ground: () => crystals(OLIV),
    cliff: () =>
      breccia({ ...OLIV, base: 0x3a3c32, rock: 0x5a5e49, hi: 0x7c8062, frost: 0xa5a882, cap: 0.45 }),
  },
]
const HOT = [() => lava(LAVA), litIce, (f) => vein(f.pal), (f) => vein(f.pal)]
// The scenery style belongs to the course, so read it there. Seeds pick from the families that suit it, and step
// on when either of the two moons before it in the menu already has that one.
const plan = []
function assign(id, seed, style) {
  if (moons[id]?.seed !== seed) return pick(seed, style, [])
  for (let i = Math.max(7, plan.length); i <= id; i++)
    plan[i] = pick(moons[i].seed, moons[i].style, [plan[i - 1], plan[i - 2]])
  return plan[id]
}
function pick(seed, style, near) {
  const fit = FAMILIES.filter((f) => f.on.includes(style)),
    n = (seed >>> 9) % fit.length,
    row = fit.map((_, i) => fit[(n + i) % fit.length])
  return row.find((f) => !near.includes(f)) ?? row.find((f) => f !== near[0])
}

// Cache -----------------------------------------------------------------------
const maps = new Map(),
  mats = new Map(),
  looks = new Map()
export function variant(
  id,
  { seed = moons[id]?.seed ?? id * 7919, style = moons[id]?.style ?? 3, base, family: name } = {}
) {
  release(id)
  looks.set(id, {
    seed,
    style,
    base,
    family: FAMILIES.find((f) => f.name === name) ?? assign(id, seed, style),
  })
}
// For scenery that should match: {name, base, hi, lo, pale, rock, rock2, salt} as sRGB hex. Null for ids 0-6.
export const family = (id) => (id < 7 ? null : { name: look(id).family.name, ...look(id).family.pal })
const look = (id) => {
  if (!looks.has(id)) variant(id)
  return looks.get(id)
}
function texture(ctx, name, flags) {
  const map = new T.CanvasTexture(ctx.canvas ?? ctx)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.minFilter = T.LinearMipmapLinearFilter
  map.anisotropy = 4 // clamped to the device limit by three
  map.colorSpace = T.SRGBColorSpace
  map.flipY = false // row 0 is v=0, so the painter's +y is +v
  return Object.assign(map, { name }, flags)
}
export function surface(id, kind) {
  const key = kind + id
  if (!maps.has(key)) {
    const k = KINDS.indexOf(kind),
      my = id > 6 ? look(id) : null,
      f = my?.family
    rnd = random((my ? my.seed : 9176 + id * 131) + k * 1009)
    const p = !my
      ? paint[kind][id]()
      : kind === 'hot'
        ? HOT[my.style](f)
        : f[kind]
          ? f[kind]()
          : gravel(f.pal)
    if (my && kind !== 'hot') {
      // no two moons of a family are quite the same shade
      const r = random(my.seed ^ 0x5bd1),
        m = [0, 0, 0].map(() => 0.96 + r() * 0.08)
      for (let i = 0; i < A * 3; i++) p.c[i] *= m[i % 3]
      if (my.base !== undefined) p.tint(my.base, kind === 'road' ? 0.45 : 0.9)
    }
    maps.set(key, texture(p.finish(mean(id, kind)), key))
  }
  return maps.get(key)
}
export function prepare(id) {
  for (const k of KINDS) surfaceMaterial(id, k)
}
export function release(id) {
  for (const key of [...KINDS.map((k) => k + id), 'strip' + id]) {
    maps.get(key)?.dispose()
    mats.get(key)?.dispose()
    maps.delete(key)
    mats.delete(key)
  }
  lines.get(id)?.map.dispose()
  lines.delete(id)
}
let wide
export function macro() {
  if (!wide) {
    rnd = random(40961)
    const a = fbm(4, 4, 5, 0.5),
      b = fbm(3, 3, 5, 0.52),
      ctx = makeCanvas(128, 128),
      img = ctx.createImageData(128, 128)
    for (let i = 0; i < 128 * 128; i++) {
      const j = (i & 127) * 2 + (i >> 7) * 2 * N,
        q = (v, g) => clamp(0.5 + v * g) * 255
      img.data[i * 4] = q(a[j], 0.75)
      img.data[i * 4 + 1] = q(b[j], 0.95)
      img.data[i * 4 + 2] = 128
      img.data[i * 4 + 3] = 255
    }
    ctx.putImageData(img, 0, 0)
    wide = texture(ctx, 'macro', { colorSpace: T.NoColorSpace })
  }
  return wide
}
const time = { value: 0 }

// Road detail -----------------------------------------------------------------
// A tile of road covers 8.7 m, 3.4 cm a texel, which is mush under the camera. grain() is fetched over it at 1.45 m a
// tile and again at 5.4 m: R stone chips, G brushing along the road, B fine lava ropes. .5 is neutral, so the mips fade
// it out by themselves and nothing is left to shimmer at a distance.
let fine
function grain() {
  if (!fine) {
    rnd = random(7127)
    const a = stones(30, 0.3, 3, 0.5),
      g = noise(128),
      f = fbm(16, 16, 3, 0.6),
      w = fbm(3, 3, 4),
      q = fbm(4, 4, 3),
      s = scratches(260, 20, 170, 0, 0.1),
      b = fbm(90, 2, 2, 0.7)
    const lit = (h) => {
      const m = blur(h, 3)
      return make((i, x, y) => (h[at(x - 1, y + 1)] - h[at(x + 1, y - 1)]) * -0.5 + (h[i] - m[i]) * 0.35)
    }
    const rope = make(
      (i, x, y) =>
        Math.sin(((y / N) * 13 + Math.sin((x / N) * TAU * 3 + w[i] * 3) * 0.55 + w[i] * 1.6) * TAU) *
          smooth(-0.7, 0.2, q[i]) *
          1.8 +
        g[i] * 0.7 +
        f[i] * 0.8
    )
    const all = [
      lit(make((i) => a.h[i] * 0.8 + f[i] * 1.6 + g[i] * 1.1)),
      make((i) => b[i] * 1.1 + g[i] * 0.3 - s[i] * 1.2 + f[i] * 0.3),
      lit(rope),
    ]
    const ctx = makeCanvas(N, N),
      img = ctx.createImageData(N, N)
    all.forEach((v, k) => {
      let m = 0,
        d = 0
      for (const x of v) m += x / A
      for (const x of v) d += (x - m) ** 2 / A
      const n = 0.15 / Math.sqrt(d)
      for (let i = 0; i < A; i++) img.data[i * 4 + k] = clamp(0.5 + (v[i] - m) * n) * 255
    })
    for (let i = 0; i < A; i++) img.data[i * 4 + 3] = 255
    ctx.putImageData(img, 0, 0)
    fine = texture(ctx, 'grain', { colorSpace: T.NoColorSpace })
  }
  return fine
}
// The fast line, as metres right of the centre, with how hard the road is worked there (corners most). Relaxed for least
// curvature on 15 m stations, then on 7.5 m. One float texel per 2.5 m of course, read by the vertex shader at v = s/8.7.
const lines = new Map()
export function raceLine(id) {
  if (!lines.has(id)) {
    const c = new Course(id),
      EDGE = 6.2
    let d, n
    for (const step of [15, 7.5]) {
      const m = Math.round(c.len / step),
        P = Array.from({ length: m }, (_, i) => {
          const p = c.at((i * c.len) / m)
          return [p.x - (i * c.turn) / m, p.z, Math.cos(p.a), Math.sin(p.a)]
        })
      const old = d,
        o = n
      d = new Float32Array(m)
      n = m
      if (old)
        for (let i = 0; i < m; i++) {
          const f = (i * o) / m,
            k = Math.floor(f)
          d[i] = old[k] + (old[(k + 1) % o] - old[k]) * (f - k)
        }
      for (let t = 0; t < 260; t++)
        for (let i = 0; i < m; i++) {
          let r = 0
          for (const [k, w] of [
            [-2, 1],
            [-1, -4],
            [0, 6],
            [1, -4],
            [2, 1],
          ]) {
            const j = (i + k + m) % m,
              p = P[j]
            r += w * ((p[0] + d[j] * p[2]) * P[i][2] + (p[1] + d[j] * p[3]) * P[i][3])
          }
          const e = Math.min(EDGE, c.road.half((i * c.len) / m) - 2.5)
          d[i] = clamp(d[i] - r / 4.5, -e, e)
        }
    }
    const m = c.count,
      data = new Float32Array(m * 2),
      turn = (i) => {
        const h = c.len / n,
          a = c.at((i - 1) * h).a,
          b = c.at((i + 1) * h).a
        return Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a))) / 2 / h
      }
    const work = Array.from({ length: n }, (_, i) => smooth(0.003, 0.022, turn(i)))
    for (let i = 0; i < m; i++) {
      const f = (i * n) / m,
        k = Math.floor(f),
        t = f - k,
        mix = (a) => a[k % n] + (a[(k + 1) % n] - a[k % n]) * t
      let hard = 0
      for (let q = -1; q <= 4; q++) hard += work[(k + q + n) % n] / 6 // braking zones wear before the bend
      data[i * 2] = mix(d)
      data[i * 2 + 1] = 0.5 + 0.5 * hard
    }
    const map = new T.DataTexture(data, m, 1, T.RGFormat, T.FloatType)
    map.needsUpdate = true
    lines.set(id, { map, turns: Math.round(c.len / METRES.road) })
  }
  return lines.get(id)
}
// What the road reflects and how it wears. sky: light low over the horizon, seen in the road at a glance. sun: x,z heading
// of the low light and its colour, a long streak on the road below it. grain: weights of the three grain channels.
// Then ONE feature: seam = colour glowing in the expansion joints, stripe = painted centre line, caustic, or edge growth.
const DARK = [0, 0, 0],
  WEAR = [
    { grain: [1, 0, 0.35], sky: [0.16, 0.075, 0.035], sun: [-0.7, 0.42], low: [0.34, 0.17, 0.06] },
    { grain: [0.4, 0.45, 0], sky: [0.1, 0.17, 0.24], sun: [-0.745, 0.484], low: [0.22, 0.26, 0.3] },
    {
      grain: [0.8, 0.25, 0],
      sky: [0.035, 0.15, 0.14],
      sun: [0.3, -1],
      low: [0.05, 0.16, 0.17],
      seam: [0.14, 0.6, 0.7],
    },
    { grain: [1.1, 0, 0], sky: [0.1, 0.07, 0.12], sun: [-0.86, 0.41], low: [0.34, 0.17, 0.15] },
    { grain: [0.6, 0.5, 0], sky: [0.02, 0.1, 0.115], sun: [0, 1], low: DARK, seam: DARK, caustic: 1 },
    { grain: [0.25, 0, 0.75], sky: [0.17, 0.055, 0.014], sun: [0, 1], low: DARK },
    {
      grain: [0.5, 0.5, 0],
      sky: [0.09, 0.065, 0.04],
      sun: [-0.96, -0.16],
      low: [0.36, 0.28, 0.2],
      seam: DARK,
      stripe: [0.6, 0.27, 0.05],
    },
  ]
const SKIES = [
  [0.13, 0.06, 0.03],
  [0.09, 0.12, 0.16],
  [0.06, 0.1, 0.11],
  [0.11, 0.075, 0.065],
] // small moons, by scenery style
const wearOf = (id, f) =>
  id < 7
    ? WEAR[id]
    : {
        sky: SKIES[look(id).style].map((v) => v * (f.wear.shine ?? 1)),
        sun: [-0.7, 0.42],
        low: [0.26, 0.2, 0.15].map((v) => v * (f.wear.shine ?? 1)),
        ...f.wear,
      }
// Open ground on Europa is snow bright. An 8-bit map cannot say that under the game's .5-.9 vertex light, so the
// material multiplies it back up. Growth creeping in from both road edges: sRGB colour, amount.
const GAIN = { ground1: 1.95, shoulder1: 1.4 },
  EDGE = { 0: [0xb08a3e, 0.72], 3: [0xb4cddd, 0.8], 4: [0x8b949a, 0.5] }
// The stock basic shader plus one fetch of the macro map at 1/10 scale, turned about 37 deg.
export function surfaceMaterial(id, kind) {
  const key = kind + id
  if (!mats.has(key)) {
    const deck = kind === 'deck',
      map = deck ? surface(6, 'road') : surface(id, kind),
      hot = kind === 'hot',
      m = new T.MeshBasicMaterial({ map, vertexColors: true, name: key })
    const f = id > 6 ? look(id).family : null,
      growth = deck ? [0x7a4a22, 0.22] : kind === 'road' && (f ? f.edge : EDGE[id])
    m.color.setScalar(deck ? 1.05 : f ? (f.gain?.[KINDS.indexOf(kind)] ?? 1) : (GAIN[key] ?? 1))
    const [low, high] = f?.tint ?? TINT[id],
      amount = { road: 0.2, shoulder: 0.35, ground: 1, cliff: 0.35, hot: 0, deck: 0.2 }[kind]
    const soft = (v) => new T.Vector3(...v.map((x) => 1 + (x - 1) * amount))
    const road = deck ? { ...wearOf(id, f), grain: WEAR[6].grain } : kind === 'road' ? wearOf(id, f) : null // steel plating, same program as the road
    m.onBeforeCompile = (s) => {
      if (road) return roadShader(s, id, road, growth, soft(low), soft(high))
      Object.assign(s.uniforms, {
        uTime: time,
        uMacro: { value: macro() },
        uLow: { value: soft(low) },
        uHigh: { value: soft(high) },
        uDepth: { value: id === 1 ? 0.2 : 0.45 },
        uStart: { value: id === 1 ? 0.28 : 0.05 },
      })
      if (kind === 'cliff')
        s.fragmentShader = s.fragmentShader.replace(
          '#include <map_fragment>',
          `// A second, shifted copy of the wall shows through in patches. Brighter ledges win the border, so the
        // join follows the rock and the 16 m repeat disappears.
        vec4 wallA=texture2D(map,vMapUv),wallB=texture2D(map,vMapUv*vec2(-.93,.93)+vec2(.37,.59));
        float pick=texture2D(uMacro,vMapUv*vec2(.21,.17)).r-.5+(dot(wallB.rgb,vec3(.333))-dot(wallA.rgb,vec3(.333)))*.5;
        diffuseColor*=mix(wallA,wallB,smoothstep(-.08,.08,pick));`
        )
      s.fragmentShader =
        'uniform sampler2D uMacro;uniform vec3 uLow,uHigh;uniform float uTime,uDepth,uStart;\n' +
        s.fragmentShader.replace(
          '#include <color_fragment>',
          hot
            ? `// Bright texels ignore vertex light and breathe slowly; the crust between them stays lit.
          vec3 hotc=diffuseColor.rgb;
          float glow=smoothstep(.1,.42,max(hotc.r,max(hotc.g,hotc.b)));
          float pulse=1.35+.2*sin(uTime*1.7+vMapUv.x*2.1+3.*sin(vMapUv.y*1.3));
          diffuseColor.rgb=hotc*mix(vColor,vec3(pulse),glow);`
            : `vec2 wide=texture2D(uMacro,mat2(.08,.06,-.06,.08)*vMapUv).rg*2.-1.;
          diffuseColor.rgb*=vColor*(1.+wide.x*uDepth)*mix(vec3(1.),wide.y<0.?uLow:uHigh,smoothstep(uStart,.85,abs(wide.y)));`
        )
    }
    m.customProgramCacheKey = () =>
      road
        ? 'road' +
          ['seam', 'stripe', 'caustic'].map((k) => (road[k] ? k : '')).join('') +
          (growth ? 'growth' : '')
        : hot
          ? 'hot'
          : kind === 'cliff'
            ? 'cliff'
            : 'surface'
    mats.set(key, m)
  }
  return mats.get(key)
}

// Needs u = side/8.7 and v = s/8.7 of the whole lap. Everything here rides on one flat road, so 'up' is y.
function roadShader(s, id, w, growth, low, high) {
  const { map, turns } = raceLine(id),
    v3 = (a) => ({ value: new T.Vector3(...a) })
  Object.assign(s.uniforms, {
    uTime: time,
    uMacro: { value: macro() },
    uGrain: { value: grain() },
    uLine: { value: map },
    uTurns: { value: turns },
    uLow: { value: low },
    uHigh: { value: high },
    uMix: v3(w.grain),
    uSky: v3(w.sky),
    uSunAt: { value: new T.Vector2(...w.sun).normalize() },
    uGlint: v3(w.low),
    uSeam: v3(w.seam ?? DARK),
    uStripe: v3(w.stripe ?? DARK),
    uEdge: { value: new T.Vector4(...new T.Color(growth ? growth[0] : 0).toArray(), growth ? growth[1] : 0) },
    uDrift: { value: w.drift ?? 0 },
    uMean: { value: mean(id, 'road') },
  })
  s.vertexShader =
    'uniform sampler2D uLine;uniform float uTurns;varying vec2 vRace;varying vec3 vEye;\n' +
    s.vertexShader.replace(
      '#include <project_vertex>',
      `#include <project_vertex>
    float row=fract(uv.y/uTurns+1e-5);int rows=textureSize(uLine,0).x;
    vRace=texelFetch(uLine,ivec2(min(int(row*float(rows)+.5),rows)%rows,0),0).rg;
    vEye=(modelMatrix*vec4(transformed,1.)).xyz-cameraPosition;`
    )
  s.fragmentShader =
    `uniform sampler2D uMacro,uGrain;uniform vec3 uLow,uHigh,uMix,uSky,uGlint,uSeam,uStripe;uniform vec2 uSunAt;uniform vec4 uEdge;uniform float uTime,uMean,uDrift;
    varying vec2 vRace;varying vec3 vEye;
    // Coverage of a line of half width w at distance d. f = metres per pixel: thinner than a pixel, it fades instead of flickering.
    float ruled(float d,float w,float f){return clamp((w+f*.5-d)/f,0.,1.)*min(1.,2.*w/f);}
    ` +
    s.fragmentShader.replace(
      '#include <color_fragment>',
      `
    vec2 wide=texture2D(uMacro,mat2(.08,.06,-.06,.08)*vMapUv).rg*2.-1.;
    float near=dot(texture2D(uGrain,vMapUv*6.).rgb-.5,uMix),mid=dot(texture2D(uGrain,vMapUv*1.61+.37).rgb-.5,uMix),chip=near+mid*.7;
    float off=(abs(vMapUv.x*8.7-vRace.x)-1.)/.8,rub=exp(-off*off)*vRace.y*clamp(.9+wide.x*.4+mid*1.4,0.,1.);
    diffuseColor.rgb*=vColor*(1.+wide.x*.16)*mix(vec3(1.),wide.y<0.?uLow:uHigh,smoothstep(.05,.85,abs(wide.y)))*(1.+chip*(1.5-.7*rub))*(1.-.68*rub);
    ${
      growth
        ? `// Two scales of macro noise make the fingers, the grain breaks up the rim, passing karts keep the line clear.
    vec2 grow=texture2D(uMacro,vMapUv*vec2(.31,.13)).rg-.5,more=texture2D(uMacro,vMapUv.yx*vec2(.47,.9)).rg-.5;
    float creep=min(abs(vMapUv.x),1.)-.86+uDrift+grow.x*.62+more.y*.4+chip*.35-rub*.55,rest=smoothstep(-.12,.32,creep)*uEdge.a;
    diffuseColor.rgb=mix(diffuseColor.rgb,uEdge.rgb*vColor*(.75+chip*.9),rest);`
        : 'float rest=0.;'
    }
    ${
      w.seam
        ? `// Joints ruled in metres, so they stay straight and thin at any distance: a dark slot between two worn lips.
    vec2 px=fwidth(vMapUv)*8.7+1e-4;float du=abs(vMapUv.x)*8.7,dv=abs(fract(vMapUv.y+.5)-.5)*8.7;
    float slot=max(ruled(du,.035,px.x),ruled(dv,.035,px.y)),lip=max(ruled(du,.085,px.x),ruled(dv,.085,px.y));
    diffuseColor.rgb*=(1.+.22*(lip-slot))*(1.-.62*slot);
    float cold=max(ruled(du,.012,px.x),ruled(dv,.012,px.y))+.10*max(exp(-du*7.),exp(-dv*7.)*min(1.,.5/px.y));
    diffuseColor.rgb+=uSeam*cold*(1.-rest);`
        : ''
    }
    ${
      w.stripe
        ? `float paint=ruled(abs(vMapUv.x*8.7),.13,fwidth(vMapUv.x)*8.7+1e-4)*smoothstep(-.16,-.05,chip-rub*.12);
    diffuseColor.rgb=mix(diffuseColor.rgb,uStripe*vColor,paint*.8);`
        : ''
    }
    ${
      w.caustic
        ? `// Sunless, but the vents flicker: a slow web where two drifting noises agree.
    vec2 q=vMapUv*.85;float a=texture2D(uMacro,q+vec2(uTime*.011,uTime*.007),1.5).r+texture2D(uMacro,q.yx*1.27-vec2(uTime*.009,-uTime*.012),1.5).r-1.;
    float web=exp(-abs(a)*15.);diffuseColor.rgb*=1.+web*.5;`
        : ''
    }
    // Sheen: nothing underfoot, a soft reflection of the low sky where the road runs to the horizon, a streak below the sun.
    vec3 at=normalize(vEye);float glance=pow(1.-abs(at.y),5.),smoothness=(.55+.4*rub+wide.x*.25)*(1.-.7*rest)*(1.+chip*1.6);
    float streak=pow(max(dot(normalize(at.xz),uSunAt),0.),14.);
    diffuseColor.rgb+=(uSky+uGlint*streak)*glance*max(smoothness,0.);`
    )
}

// Long bands ------------------------------------------------------------------
// u runs across the strip (0..1, transparent at both edges), v along it, one tile per 3 widths.
function ridge() {
  // Europa: rust-stained trough between two bright ridges
  const f = fbm(5, 8, 5, 0.58),
    g = noise(128),
    w = fbm(2, 3, 3),
    q = fbm(4, 3, 4),
    c = cells(12, 24, { wx: f, wy: q, bend: 6 })
  const d = make((i, x) => Math.abs(x - 127.5 + w[i] * 11 + f[i] * 5))
  const h = make(
    (i) =>
      13 * Math.exp(-(((d[i] - 25) / 10) ** 2)) +
      6 * Math.exp(-(((d[i] - 52) / 9) ** 2)) -
      7 * Math.exp(-((d[i] / 11) ** 2)) +
      f[i] * 4 +
      g[i] * 0.7 +
      Math.min(c.e[i], 2) * 0.7
  )
  const p = new Paint(0xa9907c)
    .lay(0x855a42, (i) => smooth(70, 8, d[i]) * (0.65 + f[i] * 0.5))
    .lay(0xd3dbd9, (i) => Math.exp(-(((d[i] - 26) / 8) ** 2)) * (0.75 + f[i] * 0.5))
    .lay(0x4a2a20, (i) => smooth(13, 3, d[i]) * 0.85)
    .light(h, { k: 0.075, ao: 0.03, r: 7, edge: 0.08, cool: 0.08 })
    .soft(0.85)
  return [
    p,
    make((i, x) => smooth(108, 30, d[i] + f[i] * 16) * (0.6 + 0.4 * smooth(60, 20, d[i]) + q[i] * 0.25)),
  ]
}
function grooves(p) {
  // Ganymede: a lane of unequal pale ridges and dark troughs
  const f = fbm(5, 8, 5, 0.58),
    g = noise(128),
    w = fbm(2, 3, 3),
    q = fbm(4, 3, 4)
  const x0 = make((i, x) => x + w[i] * 12 + f[i] * 3),
    v = make((i) => Math.sin((x0[i] * TAU) / 21) * 0.6 + Math.sin((x0[i] * TAU) / 33 + 1) * 0.6 + q[i] * 0.4)
  const h = make((i) => v[i] * 4.6 + f[i] * 3.4 + g[i] * 0.7)
  const c = new Paint(p.hi)
    .lay(p.pale, (i) => smooth(-0.1, 1.1, v[i]) * 0.8)
    .lay(p.lo, (i) => smooth(-0.3, -1.1, v[i]) * 0.6)
    .light(h, { k: 0.1, ao: 0.045, r: 7, edge: 0.09 })
    .soft(0.8)
  return [c, make((i, x) => smooth(122, 74, Math.abs(x0[i] - 127.5) + f[i] * 22) * (0.72 + q[i] * 0.4))]
}
function tongue() {
  // Io: a chilled black flow with lobed margins and a dull red heart
  const f = fbm(6, 6, 5, 0.55),
    g = noise(128),
    w = fbm(2, 2, 3),
    q = fbm(4, 4, 4),
    n = fbm(5, 7, 4, 0.5),
    c = cells(5, 5, { wx: f, wy: q, bend: 18 }),
    d = cells(15, 15, { wx: q, wy: f, bend: 8 })
  const e = make((i, x) => 86 + n[i] * 34 - Math.abs(x - 127.5 + w[i] * 22)) // px inside the margin
  const h = make(
    (i) =>
      f[i] * 4 +
      Math.sin(c.e[i] * 0.7 + f[i] * 4) * 1.3 +
      Math.min(c.e[i], 6) * 0.8 +
      Math.min(d.e[i], 2) * 0.6 +
      g[i] * 0.6 +
      smooth(0, 16, e[i]) * 13
  )
  const p = new Paint(0x372f33)
    .lay(0x5a4a45, (i) => smooth(0, 0.8, f[i]) * 0.7)
    .lay(0x201c22, (i) => smooth(0.4, 0, d.a[i]) * 0.6)
    .light(h, { k: 0.24, ao: 0.1, r: 6, edge: 0.16 })
    .lay(0x8a5a2c, (i) => smooth(9, 0, e[i]) * 0.7)
    .lay(0x8f2408, (i) => smooth(2.4, 0.4, c.e[i]) * smooth(48, 78, e[i]) * 0.85)
  return [p, make((i) => smooth(-1.5, 2.5, e[i]))]
}
export function strip(id) {
  const key = 'strip' + id
  if (!mats.has(key)) {
    rnd = random(5501 + id * 77)
    const [p, alpha] =
      id === 0 || id === 5
        ? tongue()
        : id === 1 || id === 4
          ? ridge()
          : grooves([, , GAN, CAL, , , RING][id] ?? look(id).family.pal)
    const canvas = p.finish(
        id === 0 ? 0.045 : id === 5 ? 0.028 : id === 1 ? 0.27 : mean(id, 'ground') * 1.55
      ),
      ctx = canvas.getContext('2d'),
      img = ctx.getImageData(0, 0, N, N)
    for (let i = 0; i < A; i++) img.data[i * 4 + 3] = clamp(alpha[i]) * 255
    ctx.putImageData(img, 0, 0)
    const map = texture(ctx, key, { wrapS: T.ClampToEdgeWrapping })
    maps.set(key, map)
    // Depth bias in constant units only: a slope-scaled bias would pull the strip through the road at grazing angles.
    mats.set(
      key,
      new T.MeshBasicMaterial({
        map,
        vertexColors: true,
        transparent: true,
        depthWrite: false,
        name: key,
        polygonOffset: true,
        polygonOffsetFactor: 0,
        polygonOffsetUnits: -6,
      })
    )
  }
  return mats.get(key)
}
// Ribbon through [[x,z],...]. height(x,z) should sample the rendered terrain mesh, not a finer analytic surface,
// or coarse triangles will poke through. Return null where no band belongs (the road): it fades out there. shade(x,z) -> linear [r,g,b] light, default white. Ends fade out.
export function drape(
  points,
  height,
  { width = 9, lift = 0.1, shade } = {},
  out = { xyz: [], rgb: [], uv: [], ix: [] }
) {
  const curve = new T.CatmullRomCurve3(points.map(([x, z]) => new T.Vector3(x, 0, z))),
    len = curve.getLength(),
    n = Math.max(2, Math.ceil(len / 4)),
    R = clamp(Math.ceil(width / 5), 4, 10)
  let last = 0
  for (let i = 0; i <= n; i++) {
    const u = i / n,
      p = curve.getPointAt(u),
      t = curve.getTangentAt(u),
      fade = smooth(0, 0.12, u) * smooth(1, 0.88, u),
      w = width * (0.55 + 0.45 * fade)
    for (let j = 0; j <= R; j++) {
      const o = (j / R - 0.5) * w,
        x = p.x - t.z * o,
        z = p.z + t.x * o,
        c = shade?.(x, z) ?? [1, 1, 1],
        k = out.xyz.length / 3
      const y = height(x, z)
      last = y ?? last
      out.xyz.push(x, last + lift, z)
      out.rgb.push(...c.slice(0, 3), y == null ? 0 : fade)
      out.uv.push(j / R, (u * len) / width / 3)
      if (i < n && j < R) out.ix.push(k, k + 1, k + R + 1, k + 1, k + R + 2, k + R + 1)
    }
  }
  return out
}
export function bands(
  id,
  height,
  { seed = id + 1, count = 14, width = id === 1 || id === 4 ? 9 : 24, radius = 320, x = 0, z = 0, shade } = {}
) {
  const r = random(seed * 3571),
    out = { xyz: [], rgb: [], uv: [], ix: [] }
  for (let k = 0; k < count; k++) {
    // long shallow arcs at unrelated headings
    const a = r() * TAU,
      turn = (r() - 0.5) * 0.24,
      step = radius * 0.24,
      off = (r() - 0.5) * radius * 1.5,
      size = width * (0.45 + r() * r() * 1.3)
    let h = a + Math.PI / 2 - turn * 3.5,
      px = x + Math.cos(a) * off - Math.cos(h) * step * 3,
      pz = z + Math.sin(a) * off - Math.sin(h) * step * 3
    const pts = []
    for (let i = 0; i < 8; i++) {
      pts.push([px, pz])
      h += turn + (r() - 0.5) * 0.13
      px += Math.cos(h) * step
      pz += Math.sin(h) * step
    }
    drape(pts, height, { width: size, shade, lift: 0.08 + k * 0.004 }, out)
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(out.xyz, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(out.rgb, 4))
  geo.setAttribute('uv', new T.Float32BufferAttribute(out.uv, 2))
  geo.setIndex(out.ix)
  const mesh = new T.Mesh(geo, strip(id))
  mesh.material.side = T.DoubleSide
  return mesh
}
// Lava creeps, everything hot breathes. Call once per frame.
export function scroll(dt) {
  time.value += dt
  for (const id of [0, 5]) {
    const m = maps.get('hot' + id)
    if (m) m.offset.y = (m.offset.y - dt * 0.018) % 1
  }
}
