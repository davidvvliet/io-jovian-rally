// The workbench for the karts: materials, the builder that turns lofts, lathes, pipes and plates into one
// mesh, and the baking of its corner shade. kartbodies.js draws the six karts with it, kart.js runs them.
import * as T from 'three'
import { Batch, PI, TAU, random, clamp, lerp } from './mesh.js'
export const sides = [-1, 1],
  sin = Math.sin,
  cos = Math.cos,
  abs = Math.abs,
  X = PI / 2
// ---- Materials: colour, gloss, metal, glow kind, edge wear ----
// Glow kinds: 1 steady lamp, 2 brake lamp, 3 hot nozzle wall, 4 decal ink.
export const mat = (hex, gloss = 0.2, metal = 0, glow = 0, wear = 0) => ({
  c: new T.Color(hex),
  gloss,
  metal,
  glow,
  wear,
})
export const M = {
  carbon: mat(0x23262b, 0.55, 0, 0, 0.25),
  matte: mat(0x16181b, 0.18),
  black: mat(0x08090a, 0.1),
  rubber: mat(0x1b1a1a, 0.1),
  lug: mat(0x2b2927, 0.14),
  iron: mat(0x63666b, 0.42, 0.8, 0, 0.5),
  steel: mat(0xa9adb2, 0.72, 1, 0, 0.3),
  dull: mat(0x8b8780, 0.38, 0.85, 0, 0.5),
  copper: mat(0xb5713e, 0.6, 1),
  foil: mat(0xd79a3a, 0.8, 1),
  silver: mat(0xc9ccd0, 0.82, 1),
  glass: mat(0x07080a, 1, 0.0),
  screen: mat(0x10161f, 0.9),
  ram: mat(0x3a3d43, 0.62, 0.9, 0, 0.6),
  block: mat(0x4a4c50, 0.5, 0.9, 0, 0.4),
  suit: mat(0xb7b1a4, 0.1),
  seam: mat(0x4b4b4c, 0.12),
  strap: mat(0x191a1d, 0.12),
  glove: mat(0x2b2c31, 0.3),
  lamp: mat(0xdff4ff, 0.5, 0, 1),
  brake: mat(0xff1c0c, 0.4, 0, 2),
  idle: mat(0xffb43c, 0.3, 0, 1),
  lens: mat(0x3a0705, 0.9),
  hot: mat(0xff7a2a, 0.1, 0, 3),
}
// Titanium takes these colours in order as it gets hotter toward the lip.
export const stain = [0x8d8a86, 0x97897a, 0xa07d4e, 0x8e5a3c, 0x6a4560, 0x44507e, 0x4a6478, 0x3a3d42].map(
  (c, i) => mat(c, 0.55, 0.95, 0, i > 6 ? 0.5 : 0)
)
// ---- Builder ----
const v = new T.Vector3(),
  n = new T.Vector3(),
  bend = new T.Vector3()
export const V = (...a) => new T.Vector3(...a)
export const round = (k, e = 2.6) =>
  Array.from({ length: k }, (_, i) => {
    // superellipse, x -1..1, y 0..1
    const a = ((i + 0.5) / k) * TAU,
      f = (x) => Math.sign(x) * abs(x) ** (2 / e)
    return [f(cos(a)), f(sin(a)) * 0.5 + 0.5]
  })
export const facet = [
  [1, 0.24],
  [1, 0.66],
  [0.68, 1],
  [-0.68, 1],
  [-1, 0.66],
  [-1, 0.24],
  [-0.74, 0],
  [0.74, 0],
]
export class Kit extends Batch {
  constructor() {
    super()
    this.norm = []
    this.surf = []
    this.rigs = []
    this.edge = []
    this.uv = []
    this.detail = []
    this.rig = () => [0, 0]
    this.small = false
  }
  // Everything built inside fn follows a bone. w is a weight or a function of the point.
  bone(kind, w, fn) {
    const old = this.rig
    this.rig = (p) => [kind, typeof w === 'function' ? clamp(w(p)) : w]
    fn()
    this.rig = old
  }
  // Too small to matter in the cast shadow.
  fine(fn) {
    const old = this.small
    this.small = true
    fn()
    this.small = old
  }
  put(m, p, nn, e = [0, 2, 0, 2], uv = [0, 0]) {
    // p and nn already in kart space
    if (this.warp) p = this.warp(p)
    this.xyz.push(p.x, p.y, p.z)
    this.norm.push(nn.x, nn.y, nn.z)
    const t = this.tint ? this.tint(p) : 1
    this.rgb.push(m.c.r * t, m.c.g * t, m.c.b * t)
    this.surf.push(m.gloss, m.metal, m.glow, m.wear)
    this.rigs.push(...this.rig(p))
    this.edge.push(...e)
    this.uv.push(...uv)
    return this.xyz.length / 3 - 1
  }
  // Triangles are wound to agree with their normals, whatever the mirroring.
  tri(a, b, c) {
    const p = this.xyz,
      q = this.norm,
      A = a * 3,
      B = b * 3,
      C = c * 3
    const ux = p[B] - p[A],
      uy = p[B + 1] - p[A + 1],
      uz = p[B + 2] - p[A + 2],
      wx = p[C] - p[A],
      wy = p[C + 1] - p[A + 1],
      wz = p[C + 2] - p[A + 2]
    const nx = uy * wz - uz * wy,
      ny = uz * wx - ux * wz,
      nz = ux * wy - uy * wx
    if (nx * nx + ny * ny + nz * nz < 1e-14) return
    const d =
      nx * (q[A] + q[B] + q[C]) +
      ny * (q[A + 1] + q[B + 1] + q[C + 1]) +
      nz * (q[A + 2] + q[B + 2] + q[C + 2])
    ;(this.small ? this.detail : this.index).push(a, d < 0 ? c : b, d < 0 ? b : c)
  }
  // Entry point for box, ball, tube and ring, inherited from Batch.
  add(geo, m, p, s = [1, 1, 1], r = [0, 0, 0]) {
    const mtx = this.base
      .clone()
      .multiply(
        new T.Matrix4().compose(V(...p), new T.Quaternion().setFromEuler(new T.Euler(...r, 'YXZ')), V(...s))
      )
    const nm = new T.Matrix3().getNormalMatrix(mtx),
      { position, normal, uv } = geo.attributes
    const cube = position.count === 24 && geo.type === 'BoxGeometry',
      o = []
    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i).applyMatrix4(mtx)
      n.fromBufferAttribute(normal, i).applyNormalMatrix(nm)
      const f = i >> 2,
        w = cube ? s[f < 2 ? 2 : 0] : 0,
        h = cube ? s[f < 2 ? 1 : f < 4 ? 2 : 1] : 0
      o.push(
        this.put(m, v, n, cube ? [(uv.getX(i) - 0.5) * w, w / 2, (uv.getY(i) - 0.5) * h, h / 2] : undefined)
      )
    }
    const ix = geo.index?.array
    for (let i = 0; i < (ix?.length ?? o.length); i += 3)
      this.tri(...[0, 1, 2].map((k) => o[ix ? ix[i + k] : i + k]))
  }
  ring(m, p, rad, width, r, k = 12) {
    this.at(p, r || [0, 0, 0], () =>
      this.sheet(
        m,
        k,
        4,
        (i, j) => {
          const a = (i / k) * TAU,
            b = j * X,
            q = rad + cos(b + PI) * width
          return [cos(a) * q, sin(a) * q, sin(b) * width]
        },
        { crease: -0.2 }
      )
    )
  }
  // A grid of points f(i,j), closed in i. Shading breaks where faces turn by
  // more than the crease. seams (in j) and ribs (in i) cut it into panels.
  sheet(m, nu, nv, f, { loop = true, crease = 0.72, flip = 0, seams, ribs, cap, uv, soft = 0.5 } = {}) {
    const P = [],
      F = [],
      nm = new T.Matrix3().getNormalMatrix(this.base)
    for (let j = 0; j <= nv; j++) {
      P[j] = []
      for (let i = 0; i < nu + !loop; i++) P[j][i] = V(...f(i, j))
      if (loop) P[j][nu] = P[j][0]
    }
    const mid = P.map((r) =>
      r
        .slice(0, nu)
        .reduce((a, p) => a.add(p), V())
        .divideScalar(nu)
    )
    let out = 0
    for (let j = 0; j < nv; j++) {
      F[j] = []
      for (let i = 0; i < nu; i++) {
        const a = P[j][i],
          c = P[j + 1][i + 1]
        const q = (F[j][i] = c
          .clone()
          .sub(a)
          .cross(P[j + 1][i].clone().sub(P[j][i + 1])))
        out += q.dot(
          a
            .clone()
            .add(c)
            .sub(mid[j])
            .sub(mid[j + 1])
        )
        q.normalize()
      }
    }
    const sign = flip || Math.sign(out) || 1
    const cuts = (list, k) => [...new Set([0, ...(list || []), k])].sort((a, b) => a - b)
    const cu = cuts(ribs, nu),
      cv = cuts(seams, nv)
    const span = (list, k) => {
      let q = 0
      while (list[q + 1] <= k) q++
      return [list[q], list[q + 1]]
    }
    const walk = (from, to, at) => {
      let d = 0
      for (let k = from; k < to; k++) d += at(k).distanceTo(at(k + 1))
      return d
    }
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        const id = [],
          [u0, u1] = span(cu, i),
          [v0, v1] = span(cv, j),
          mm = typeof m === 'function' ? m(i, j) : m
        if (!mm) continue
        for (const [a, b] of [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ]) {
          n.set(0, 0, 0)
          bend.set(0, 0, 0)
          for (const y of [j + b - 1, j + b])
            for (const x of [i + a - 1, i + a]) {
              const q = F[y]?.[loop ? (x + nu) % nu : x]
              if (!q) continue
              bend.add(q)
              if (q.dot(F[j][i]) > crease) n.add(q)
            }
          // Paint is pressed sheet, not card: its corners lean toward the neighbours, so every panel
          // is crowned and reflections slide and curve across it
          if (mm.wear === 1 && bend.dot(n) > 0.05) n.normalize().addScaledVector(bend.normalize(), soft)
          n.multiplyScalar(sign).applyNormalMatrix(nm)
          const e = [0, 2, 0, 2]
          if (ribs) {
            const at = (k) => P[j + b][k],
              h = walk(u0, u1, at) / 2
            e[0] = walk(u0, i + a, at) - h
            e[1] = h
          }
          if (seams) {
            const at = (k) => P[k][i + a],
              h = walk(v0, v1, at) / 2
            e[2] = walk(v0, j + b, at) - h
            e[3] = h
          }
          id.push(
            this.put(mm, v.copy(P[j + b][i + a]).applyMatrix4(this.base), n, e, uv?.((i + a) / nu, j + b))
          )
        }
        this.tri(id[0], id[1], id[2])
        this.tri(id[0], id[2], id[3])
      }
    if (cap)
      for (const [j, k] of [
        [0, 1],
        [nv, nv - 1],
      ]) {
        n.copy(mid[j]).sub(mid[k]).applyNormalMatrix(nm)
        const nn = n.clone()
        const c = this.put(cap, v.copy(mid[j]).applyMatrix4(this.base), nn)
        const ring = P[j].map((p) => this.put(cap, v.copy(p).applyMatrix4(this.base), nn))
        for (let i = 0; i < nu; i++) this.tri(c, ring[i], ring[i + 1])
      }
  }
  // Rows are [z, half width, bottom, top, x offset].
  loft(m, rows, shape = facet, o = {}) {
    this.sheet(
      m,
      shape.length,
      rows.length - 1,
      (i, j) => {
        const [z, w, a, b, x = 0] = rows[j]
        return [x + shape[i][0] * w, lerp(a, b, shape[i][1]), z]
      },
      { cap: typeof m === 'function' ? m(0, 0) : m, ...o }
    )
  }
  // Points are [radius, z]. The path runs with the solid on its left, seen from +x.
  lathe(m, path, k = 16, o = {}) {
    this.sheet(
      typeof m === 'function' ? (i, j) => m(j, i) : m,
      k,
      path.length - 1,
      (i, j) => {
        const a = (i / k) * TAU
        return [cos(a) * path[j][0], sin(a) * path[j][0], path[j][1]]
      },
      { flip: -1, crease: 0.8, ...o }
    )
  }
  pipe(m, pts, r, k = 6, seg = (pts.length - 1) * 3, o) {
    const c = new T.CatmullRomCurve3(pts.map((p) => V(...p))),
      fr = c.computeFrenetFrames(seg, false),
      R = [].concat(r)
    this.sheet(
      m,
      k,
      seg,
      (i, j) => {
        const t = j / seg,
          q = t * (R.length - 1),
          d = Math.min(R.length - 2, Math.floor(q))
        const w = R.length < 2 ? R[0] : lerp(R[d], R[d + 1], q - d),
          a = (i / k) * TAU
        return c
          .getPoint(t)
          .addScaledVector(fr.normals[j], cos(a) * w)
          .addScaledVector(fr.binormals[j], sin(a) * w)
          .toArray()
      },
      { cap: typeof m === 'function' ? m(0, 0) : m, ...o }
    )
  }
  // A flat belt through the points, w wide in x.
  belt(m, pts, w, t = 0.022) {
    this.sheet(
      m,
      4,
      pts.length - 1,
      (i, j) => {
        const p = pts[j],
          a = pts[Math.max(0, j - 1)],
          b = pts[Math.min(pts.length - 1, j + 1)]
        const y = b[1] - a[1],
          z = b[2] - a[2],
          l = Math.hypot(y, z) || 1,
          h = i < 2 ? t : 0
        return [p[0] + (i === 0 || i === 3 ? -w / 2 : w / 2), p[1] + (z / l) * h, p[2] - (y / l) * h]
      },
      { crease: 0.9 }
    )
  }
  // A flat outline of [z,y] points, t thick in x.
  plate(m, pts, t = 0.04, rim = M.carbon) {
    const nm = new T.Matrix3().getNormalMatrix(this.base),
      k = pts.length
    const tris = T.ShapeUtils.triangulateShape(
      pts.map((p) => new T.Vector2(...p)),
      []
    )
    for (const s of sides) {
      n.set(s, 0, 0).applyNormalMatrix(nm)
      const nn = n.clone()
      const mid = pts.reduce((a, q) => [a[0] + q[0] / k, a[1] + q[1] / k], [0, 0])
      const id = pts.map(([z, y]) => {
        // crowned like the other panels
        if (m.wear === 1) nn.set(s, (y - mid[1]) * 0.4, (z - mid[0]) * 0.4).applyNormalMatrix(nm)
        return this.put(m, v.set((s * t) / 2, y, z).applyMatrix4(this.base), nn)
      })
      for (const q of tris) this.tri(...q.map((i) => id[i]))
    }
    this.sheet(rim, k, 1, (i, j) => [(j - 0.5) * t, pts[i][1], pts[i][0]], { crease: 0.9 })
  }
  // Printed marks: corners run top left, top right, bottom right, bottom left.
  decal(m, cell, ...c) {
    const [x, y, w, h] = cell,
      q = c.map((p) => V(...p).applyMatrix4(this.base))
    n.copy(q[3]).sub(q[1]).cross(q[2].clone().sub(q[0])).normalize()
    const ink = { ...m, glow: m.c.g > 0.35 ? 5 : 4 },
      nn = n.clone() // light panels print dark
    const id = q.map((p, i) =>
      this.put(ink, p.addScaledVector(nn, 0.006), nn, undefined, [
        (x + (i === 1 || i === 2 ? w : 0)) / 512,
        1 - (y + (i > 1 ? h : 0)) / 512,
      ])
    )
    this.fine(() => {
      this.tri(id[0], id[1], id[2])
      this.tri(id[0], id[2], id[3])
    })
  }
}

export const cells = {
  num: (i) => [(i % 4) * 128, Math.floor(i / 4) * 96, 128, 96],
  name: (i) => [(i % 2) * 256, 192 + Math.floor(i / 2) * 48, 256, 48],
  hazard: [256, 96, 128, 48],
  arrow: [256, 144, 64, 48],
  stencil: [320, 144, 64, 48],
  bars: [384, 96, 64, 96],
  chips: [0, 340, 256, 84],
  scratch: [256, 340, 256, 84],
  scuff: [0, 426, 256, 84],
}
export const foil = [
  [0, 0.0],
  [0.3, 0.055],
  [0.7, 0.05],
  [1, 0.015],
  [1, -0.005],
  [0.6, -0.012],
  [0.2, -0.03],
] // chord 0..1, thickness
export function plane(b, m, N, at, o = {}) {
  // at(s) for s in -1..1 -> [x,y,z,chord,pitch]
  b.sheet(
    m,
    foil.length,
    N,
    (i, j) => {
      const [x, y, z, c, p] = at((j / N) * 2 - 1),
        [u, t] = foil[i]
      return [x, y + c * (u * sin(p) + t * cos(p)), z - c * (u * cos(p) - t * sin(p))]
    },
    { crease: 0.55, cap: M.carbon, ...o }
  )
}
// A mark on an outer flank, reading nose to tail on the left and tail to nose on the right
export const side = (b, i, m, cell, x, [z0, z1], [y0, y1]) => {
  if (i < 0) [z0, z1] = [z1, z0]
  b.decal(m, cell, [i * x, y0, z0], [i * x, y0, z1], [i * x, y1, z1], [i * x, y1, z0])
}
// ---- Baking: triangles into a coarse voxel grid, then short rays from each vertex ----
const rays = Array.from({ length: 14 }, (_, i) => {
  const y = 1 - (i + 0.5) / 7,
    r = Math.sqrt(1 - y * y),
    a = i * 2.4
  return [cos(a) * r, y, sin(a) * r]
})
export function occlusion(b) {
  const S = 0.075,
    x0 = -1.8,
    y0 = -0.1,
    z0 = -2.8,
    nx = 48,
    ny = 36,
    nz = 78,
    vox = new Uint8Array(nx * ny * nz)
  const p = b.xyz,
    q = b.norm,
    rig = b.rigs,
    cell = (x, y, z) => {
      const i = ((x - x0) / S) | 0,
        j = ((y - y0) / S) | 0,
        k = ((z - z0) / S) | 0
      return x < x0 || y < y0 || z < z0 || i >= nx || j >= ny || k >= nz ? -1 : i + nx * (j + ny * k)
    }
  const mark = (x, y, z) => {
    const c = cell(x, y, z)
    if (c >= 0) vox[c] = 1
  }
  for (const ix of [b.index, b.detail])
    for (let t = 0; t < ix.length; t += 3) {
      const [A, B, C] = [ix[t] * 3, ix[t + 1] * 3, ix[t + 2] * 3]
      if (rig[ix[t] * 2] > 3) continue
      const l = Math.max(
        Math.hypot(p[B] - p[A], p[B + 1] - p[A + 1], p[B + 2] - p[A + 2]),
        Math.hypot(p[C] - p[A], p[C + 1] - p[A + 1], p[C + 2] - p[A + 2]),
        Math.hypot(p[C] - p[B], p[C + 1] - p[B + 1], p[C + 2] - p[B + 2])
      )
      const N = Math.ceil((l / S) * 1.2)
      for (let i = 0; i <= N; i++)
        for (let j = 0; j <= N - i; j++) {
          const u = i / N,
            w = j / N,
            o = 1 - u - w
          mark(
            p[A] * o + p[B] * u + p[C] * w,
            p[A + 1] * o + p[B + 1] * u + p[C + 1] * w,
            p[A + 2] * o + p[B + 2] * u + p[C + 2] * w
          )
        }
    }
  for (const i of sides)
    for (const j of sides)
      // wheels, as solid drums
      for (let a = -0.52; a <= 0.52; a += 0.07)
        for (let c = -0.52; c <= 0.52; c += 0.07)
          if (a * a + c * c < 0.27)
            for (let x = 1.03; x < 1.6; x += 0.07) mark(i * x, 0.55 + a, j * 1.334 + c)
  const ao = new Float32Array(p.length / 3)
  for (let i = 0; i < ao.length; i++) {
    if (rig[i * 2] > 3) {
      // wheels spin, so theirs can only depend on depth and radius
      ao[i] = clamp(
        0.35 + 1.5 * (Math.hypot(p[i * 3 + 1], p[i * 3 + 2]) - 0.2) + (abs(p[i * 3]) > 0.25 ? 0.3 : 0),
        0.3,
        1
      )
      continue
    }
    let sum = 0,
      all = 0
    for (const [x, y, z] of rays) {
      const d = x * q[i * 3] + y * q[i * 3 + 1] + z * q[i * 3 + 2]
      if (d < 0.12) continue
      all += d
      let open = 1
      for (let s = 1.7; s < 8; s += 1.25) {
        const c = cell(
          p[i * 3] + (x * s + q[i * 3] * 0.4) * S,
          p[i * 3 + 1] + (y * s + q[i * 3 + 1] * 0.4) * S,
          p[i * 3 + 2] + (z * s + q[i * 3 + 2] * 0.4) * S
        )
        if (c >= 0 && vox[c]) {
          open = s / 11
          break
        }
      }
      sum += d * open
    }
    ao[i] = all ? sum / all : 1
  }
  // Printed marks take the shade of the panel under them, or their backing would show as a box
  for (let i = 0; i < ao.length; i++)
    if (b.surf[i * 4 + 2] >= 4) {
      let sum = 0,
        all = 0
      for (let k = 0; k < ao.length; k++) {
        if (
          b.surf[k * 4 + 2] >= 4 ||
          q[k * 3] * q[i * 3] + q[k * 3 + 1] * q[i * 3 + 1] + q[k * 3 + 2] * q[i * 3 + 2] < 0.97
        )
          continue
        const d =
          (p[k * 3] - p[i * 3]) ** 2 + (p[k * 3 + 1] - p[i * 3 + 1]) ** 2 + (p[k * 3 + 2] - p[i * 3 + 2]) ** 2
        if (d < 0.2) {
          const w = 1 / (d + 0.002) ** 2
          sum += ao[k] * w
          all += w
        }
      }
      if (all) ao[i] = sum / all
    }
  return ao
}

// Printed marks also take the bend of the panel under them, or a highlight would cut out their backing
export function settle(b) {
  const { xyz: p, norm: q, surf, index: ix } = b,
    P = (i) => V(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]),
    Q = (i) => V(q[i * 3], q[i * 3 + 1], q[i * 3 + 2])
  const marks = [],
    box = new T.Box3(),
    bary = V(),
    flat = V(),
    tri = new T.Triangle()
  for (let i = 0; i < surf.length / 4; i++)
    if (surf[i * 4 + 2] >= 4) {
      marks.push([P(i), Q(i), i, 0.05])
      box.expandByPoint(P(i))
    }
  box.expandByScalar(0.3)
  for (let t = 0; t < ix.length; t += 3) {
    const [A, B, C] = [ix[t], ix[t + 1], ix[t + 2]]
    if (
      surf[A * 4 + 3] < 1 ||
      surf[A * 4 + 2] >= 4 ||
      !box.containsPoint(v.set(p[A * 3], p[A * 3 + 1], p[A * 3 + 2]))
    )
      continue
    tri.set(P(A), P(B), P(C))
    tri.getNormal(flat)
    for (const m of marks) {
      const d = abs(v.copy(m[0]).sub(tri.a).dot(flat))
      if (d >= m[3] || flat.dot(m[1]) < 0.9 || !tri.containsPoint(m[0])) continue
      tri.getBarycoord(m[0], bary)
      m[3] = d
      m[4] = Q(A)
        .normalize()
        .multiplyScalar(bary.x)
        .addScaledVector(Q(B).normalize(), bary.y)
        .addScaledVector(Q(C).normalize(), bary.z)
    }
  }
  for (const m of marks) if (m[4]) m[4].toArray(q, m[2] * 3)
}

// The few points of the body that can reach the road first when it dives, squats, leans or does two of them at once
export function lowest(b) {
  const out = new Set()
  for (const p of [-0.13, -0.06, 0, 0.06, 0.13])
    for (const r of [-0.13, -0.06, 0, 0.06, 0.13]) {
      let low = 9,
        at = 0
      const sx = sin(p),
        cx = cos(p),
        sz = sin(r),
        cz = cos(r)
      for (let i = 0; i < b.xyz.length / 3; i++) {
        if (b.rigs[i * 2] > 0.5) continue
        const y = (b.xyz[i * 3] * sz + b.xyz[i * 3 + 1] * cz) * cx - b.xyz[i * 3 + 2] * sx
        if (y < low) {
          low = y
          at = i
        }
      }
      out.add(at)
    }
  return [...out].map((i) => b.xyz.slice(i * 3, i * 3 + 3))
}

// Where a painter would lighten and where he would darken: [worn edge, hollow] for every corner, 0..1.
// Corners that share a place are taken together. A place whose neighbours lie below its faces is an edge, above them a hollow
export function worn(b) {
  const p = b.xyz,
    q = b.norm,
    N = p.length / 3,
    at = new Map(),
    spot = new Int32Array(N),
    sum = [],
    near = []
  for (let i = 0; i < N; i++) {
    const k =
      Math.round(p[i * 3] * 200) +
      '|' +
      Math.round(p[i * 3 + 1] * 200) +
      '|' +
      Math.round(p[i * 3 + 2] * 200) +
      '|' +
      b.rigs[i * 2]
    let s = at.get(k)
    if (s === undefined) {
      at.set(k, (s = sum.length))
      sum.push([0, 0, 0])
      near.push([0, 0])
    }
    spot[i] = s
    for (let a = 0; a < 3; a++) sum[s][a] += q[i * 3 + a]
  }
  for (const s of sum) {
    const l = Math.hypot(...s) || 1
    s[0] /= l
    s[1] /= l
    s[2] /= l
  }
  for (const ix of [b.index, b.detail])
    for (let t = 0; t < ix.length; t += 3)
      for (let e = 0; e < 3; e++)
        for (const [i, j] of [
          [ix[t + e], ix[t + ((e + 1) % 3)]],
          [ix[t + ((e + 1) % 3)], ix[t + e]],
        ]) {
          const x = p[j * 3] - p[i * 3],
            y = p[j * 3 + 1] - p[i * 3 + 1],
            z = p[j * 3 + 2] - p[i * 3 + 2],
            l = Math.hypot(x, y, z),
            s = spot[i]
          if (l < 1e-4) continue
          near[s][0] += (x * sum[s][0] + y * sum[s][1] + z * sum[s][2]) / l
          near[s][1]++
        }
  const out = []
  for (let i = 0; i < N; i++) {
    const [d, n] = near[spot[i]],
      k = n ? d / n : 0,
      s = sum[spot[i]],
      split =
        1 -
        (q[i * 3] * s[0] + q[i * 3 + 1] * s[1] + q[i * 3 + 2] * s[2]) /
          (Math.hypot(q[i * 3], q[i * 3 + 1], q[i * 3 + 2]) || 1)
    out.push(clamp((-k - 0.12) * 1.7 + split * 0.6 * (k < 0)), clamp((k - 0.05) * 2.4))
  }
  return out
}
