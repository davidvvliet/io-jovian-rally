// Six racers and their pilots. Kestrel 07 is id 0, the rivals are 1 to 5.
//
// Axes: +z is the nose, y=0 the road, metres. The hubs sit at x +-1.31,
// z +-1.334 on every kart, and the thrust line leaves at x +-.57, y .8, z -2.4,
// because view.js puts dust, skids and exhaust there.
//
// DRAW CALLS, four a kart: the kart, its sun shadow (same buffers, flattened),
// the contact shade, and one additive mesh for jets and lamp halos.
// Wheels, suspension, arms, torso and head are posed in the vertex shader from
// seven small matrices, so nothing here needs a mesh of its own.
//
// Light is worked out per pixel: one hard sun, bounce off the lit ground, and a
// two-tone reflection (black sky over bright ground) that slides over paint and
// metal as the kart turns. Only occlusion is baked. Geometry is built once per
// kart and kept, so a second race costs nothing.
import * as T from 'three'
import { Batch, PI, TAU, shadow, group, makeCanvas, random, clamp, lerp } from './mesh.js'
import { family } from './surface.js'
const sides = [-1, 1],
  sin = Math.sin,
  cos = Math.cos,
  abs = Math.abs,
  X = PI / 2
export const teams = [0xff3d0a, 0x019eff, 0xfbc517, 0x01d094, 0xdd2044, 0x9849f0]

// ---- Materials: colour, gloss, metal, glow kind, edge wear ----
// Glow kinds: 1 steady lamp, 2 brake lamp, 3 hot nozzle wall, 4 decal ink.
const mat = (hex, gloss = 0.2, metal = 0, glow = 0, wear = 0) => ({
  c: new T.Color(hex),
  gloss,
  metal,
  glow,
  wear,
})
const M = {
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
const stain = [0x8d8a86, 0x97897a, 0xa07d4e, 0x8e5a3c, 0x6a4560, 0x44507e, 0x4a6478, 0x3a3d42].map((c, i) =>
  mat(c, 0.55, 0.95, 0, i > 6 ? 0.5 : 0)
)

// man: shoulder width, height and forward lean of the pilot. rest: the arm that lies along the cockpit rail
const kits = [
  {
    name: 'KESTREL',
    num: '07',
    a: 0xf5460c,
    b: 0xf6f0e2,
    wing: 'feather',
    nose: 'beak',
    pods: 'hip',
    jet: 'bell',
    lid: 'swift',
    rim: 7,
    man: [1, 1, 0],
    suit: 0xb7b1a4,
    visor: 0xffb040,
  },
  {
    name: 'VANTAGE',
    num: '22',
    a: 0x0c70c8,
    b: 0xd3d9dd,
    wing: 'biplane',
    nose: 'shovel',
    pods: 'slab',
    jet: 'quad',
    lid: 'crest',
    rim: 5,
    man: [0.93, 1.05, -0.05],
    suit: 0x1d3f78,
    visor: 0xff8440,
  },
  {
    name: 'DRAYMAN',
    num: '41',
    a: 0xe2a010,
    b: 0x222326,
    wing: 'cage',
    nose: 'bull',
    pods: 'tank',
    jet: 'slot',
    lid: 'brim',
    rim: 6,
    man: [1.2, 1.04, -0.12],
    rest: -1,
    suit: 0x3a3a3b,
    visor: 0x7fb0ff,
  },
  {
    name: 'MANTIS',
    num: '88',
    a: 0x0b9c6b,
    b: 0x2b3035,
    wing: 'vee',
    nose: 'needle',
    pods: 'blade',
    jet: 'tri',
    lid: 'tail',
    rim: 3,
    man: [0.92, 0.93, 0.2],
    suit: 0xa9b0a6,
    visor: 0xffc040,
  },
  {
    name: 'CORSAIR',
    num: '13',
    a: 0xb01230,
    b: 0x1d1e21,
    wing: 'fin',
    nose: 'fork',
    pods: 'scoop',
    jet: 'plug',
    lid: 'stripe',
    rim: 10,
    man: [1.07, 0.97, 0.13],
    suit: 0x26262b,
    visor: 0xb4d4ee,
  },
  {
    name: 'HALCYON',
    num: '56',
    a: 0x6d36bd,
    b: 0xc4c6cc,
    wing: 'hoop',
    nose: 'dome',
    pods: 'drum',
    jet: 'petal',
    lid: 'bubble',
    rim: 0,
    man: [0.88, 0.92, 0.02],
    rest: 1,
    suit: 0xc9c6d6,
    visor: 0x58dcff,
  },
]

// ---- Builder ----
const v = new T.Vector3(),
  n = new T.Vector3(),
  bend = new T.Vector3()
const V = (...a) => new T.Vector3(...a)
const round = (k, e = 2.6) =>
  Array.from({ length: k }, (_, i) => {
    // superellipse, x -1..1, y 0..1
    const a = ((i + 0.5) / k) * TAU,
      f = (x) => Math.sign(x) * abs(x) ** (2 / e)
    return [f(cos(a)), f(sin(a)) * 0.5 + 0.5]
  })
const facet = [
  [1, 0.24],
  [1, 0.66],
  [0.68, 1],
  [-0.68, 1],
  [-1, 0.66],
  [-1, 0.24],
  [-0.74, 0],
  [0.74, 0],
]
class Kit extends Batch {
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

// ---- Shared maps ----
const cells = {
  num: (i) => [(i % 4) * 128, Math.floor(i / 4) * 96, 128, 96],
  name: (i) => [(i % 2) * 256, 192 + Math.floor(i / 2) * 48, 256, 48],
  hazard: [256, 96, 128, 48],
  arrow: [256, 144, 64, 48],
  stencil: [320, 144, 64, 48],
  bars: [384, 96, 64, 96],
}
let maps
function paintMaps() {
  // Marks: red prints off-white, green prints black, blue the team colour.
  const g = makeCanvas(512, 512),
    W = '#f00',
    K = '#0f0',
    C = '#00f'
  g.fillStyle = '#000'
  g.fillRect(0, 0, 512, 512)
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  kits.forEach((k, i) => {
    let [x, y, w, h] = cells.num(i)
    g.save()
    g.beginPath()
    g.rect(x + 2, y + 2, w - 4, h - 4)
    g.clip()
    g.font = 'italic 900 92px "Arial Black",Impact,Arial'
    g.fillStyle = W
    g.fillText(k.num, x + w / 2 - 3, y + h / 2 + 5, w - 14)
    g.restore()
    ;[x, y, w, h] = cells.name(i)
    g.font = 'italic 900 38px "Arial Black",Impact,Arial'
    g.fillStyle = W
    g.fillText(k.name, x + w / 2, y + h / 2 + 2, w - 14)
  })
  let [x, y] = cells.hazard
  g.save()
  g.beginPath()
  g.rect(x + 2, y + 2, 124, 44)
  g.clip()
  g.fillStyle = K
  g.fillRect(x, y, 128, 48)
  g.fillStyle = W
  for (let i = -2; i < 8; i++) {
    g.beginPath()
    g.moveTo(x + i * 24, y + 48)
    g.lineTo(x + i * 24 + 12, y + 48)
    g.lineTo(x + i * 24 + 44, y)
    g.lineTo(x + i * 24 + 32, y)
    g.fill()
  }
  g.restore()
  ;[x, y] = cells.arrow
  g.fillStyle = W
  g.beginPath()
  g.moveTo(x + 32, y + 4)
  g.lineTo(x + 58, y + 42)
  g.lineTo(x + 6, y + 42)
  g.fill()
  ;[x, y] = cells.stencil
  g.font = '900 15px Arial'
  g.fillText('LOX', x + 32, y + 12)
  g.fillText('VENT', x + 32, y + 28)
  g.fillRect(x + 6, y + 39, 52, 3)
  ;[x, y] = cells.bars
  for (let i = 0; i < 3; i++) {
    g.beginPath()
    g.moveTo(x + 4 + i * 20, y + 92)
    g.lineTo(x + 14 + i * 20, y + 92)
    g.lineTo(x + 22 + i * 20, y + 4)
    g.lineTo(x + 12 + i * 20, y + 4)
    g.fill()
  }
  const marks = new T.CanvasTexture(g.canvas)
  marks.anisotropy = 4
  // Wear, tiling: red chips and scratches, green dust blotches, blue fine grain.
  const S = 256,
    r = random(77),
    px = makeCanvas(S, S),
    img = px.createImageData(S, S),
    d = img.data
  const grid = (k) => {
    const a = Float32Array.from({ length: k * k }, r)
    return (x, y) => {
      x = (x / S) * k
      y = (y / S) * k
      const i = x | 0,
        j = y | 0,
        s = (t) => t * t * (3 - 2 * t),
        u = s(x - i),
        w = s(y - j),
        q = (a, b) => a[(b % k) * k + (a % k)]
      const at = (p, o) => a[((j + o) % k) * k + ((i + p) % k)]
      return lerp(lerp(at(0, 0), at(1, 0), u), lerp(at(0, 1), at(1, 1), u), w)
    }
  }
  const o = [4, 9, 19, 41, 85].map(grid)
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const [a, b, c, e, f] = o.map((q) => q(x, y)),
        i = (y * S + x) * 4
      d[i] = 255 * clamp(b * 0.3 + c * 0.3 + e * 0.25 + f * 0.25 - 0.05)
      d[i + 1] = 255 * clamp((a * 0.4 + b * 0.3 + c * 0.2 + e * 0.1) * 1.7 - 0.35)
      d[i + 2] = 255 * clamp(0.35 + 0.3 * f + 0.35 * r())
      d[i + 3] = 255
    }
  px.putImageData(img, 0, 0)
  px.globalCompositeOperation = 'lighter'
  px.lineWidth = 0.8
  for (let i = 0; i < 70; i++) {
    const x = r() * S,
      y = r() * S,
      a = (r() - 0.5) * 0.7,
      l = 8 + r() ** 3 * 70
    px.strokeStyle = 'rgba(255,0,0,' + (0.1 + r() * 0.35) + ')'
    px.beginPath()
    px.moveTo(x, y)
    px.lineTo(x + cos(a) * l, y + sin(a) * l)
    px.stroke()
  }
  const wear = new T.CanvasTexture(px.canvas)
  wear.wrapS = wear.wrapT = T.RepeatWrapping
  wear.anisotropy = 4
  // Contact shade: soft tyre patches and floor, nose toward the top of the map.
  const s = makeCanvas(128, 160)
  const blob = (x, y, w, h, a) => {
    s.save()
    s.translate(x, y)
    s.scale(w, h)
    const q = s.createRadialGradient(0, 0, 0, 0, 0, 1)
    q.addColorStop(0, 'rgba(255,255,255,' + a + ')')
    q.addColorStop(0.45, 'rgba(255,255,255,' + a * 0.72 + ')')
    q.addColorStop(1, 'rgba(255,255,255,0)')
    s.fillStyle = q
    s.fillRect(-1, -1, 2, 2)
    s.restore()
  }
  blob(64, 80, 50, 76, 0.75)
  blob(64, 84, 36, 58, 0.8)
  for (const i of sides) for (const j of sides) blob(64 + i * 35, 80 + j * 34, 17, 24, 0.95)
  return (maps = { marks, wear, shade: new T.CanvasTexture(s.canvas) })
}

// ---- Wheels: woven alloy tyres, for ground with no air. The shader cuts the tread ----
function wheel(b, side, kit, paint, hero, rear) {
  const K = hero ? 30 : 26,
    lugs = 22,
    w = rear ? 0.33 : 0.27,
    R = rear ? 0.58 : 0.54
  b.at([0, 0, 0], [0, side * X, 0], () => {
    // local +z now points outboard
    const tread = [
      [0.4, w * 0.86],
      [0.47, w],
      [R - 0.05, w],
      [R - 0.012, w * 0.8],
      [R, w * 0.4],
      [R, -w * 0.4],
      [R - 0.012, -w * 0.8],
      [R - 0.05, -w],
      [0.4, -w * 0.95],
    ]
    if (!hero) tread.splice(4, 2, [R + 0.004, 0])
    // u runs round the tyre. v is 0 at the outer bead, .25 to .75 over the tread, 1 at the inner bead
    const at = tread.map(([r, z]) =>
      r > R - 0.045
        ? 0.5 - (0.25 * z) / (w * 0.8)
        : z > 0
          ? (0.22 * (r - 0.4)) / (R - 0.45)
          : 1 - (0.22 * (r - 0.4)) / (R - 0.45)
    )
    b.lathe(M.rubber, tread, K, { crease: 0.5, uv: (u, j) => [u, at[j]] })
    if (hero)
      b.fine(() => {
        for (let j = 0; j < lugs; j++)
          b.at([0, 0, 0], [0, 0, (j * TAU) / lugs], () => {
            for (const s of sides) {
              b.sheet(
                M.lug,
                3,
                1,
                (i, j) => {
                  // open strip: ends and underside are never seen
                  const y = 0.045 + (i < 2 ? -1 : 1) * 0.033,
                    z = j * w * 0.96
                  return [R + (i % 3 ? 0.017 : -0.02) - z * z * 0.12, y - z * 0.42, s * z]
                },
                { loop: false, crease: 0.9, flip: s }
              )
              if (s > 0) b.box(M.lug, [R - 0.05, 0.1, w + 0.002], [0.1, 0.05, 0.02])
            }
          })
      })
    const face = { flip: 1 } // these run inward, so their outside is on the other hand
    const z = w * 0.86,
      dish = kit.rim === 0 ? -0.02 : rear ? 0.17 : 0.1
    const rim = [
      [0.405, z + 0.02],
      [0.385, z + 0.035],
      [0.355, z + 0.01],
      [0.335, z - dish],
      [0.3, z - dish - 0.02],
      [0.0, z - dish - 0.05],
    ]
    if (!hero) rim.splice(4, 1)
    b.lathe((j) => (j < 2 ? paint.rimA : j < (hero ? 4 : 3) ? M.iron : M.matte), rim, hero ? K : 22, face)
    b.lathe(
      M.matte,
      [
        [0, -w * 0.7],
        [0.4, -w * 0.8],
      ],
      hero ? 16 : 10,
      { flip: 1 }
    )
    const n = kit.rim
    if (n)
      for (let j = 0; j < n; j++)
        b.at([0, 0, 0], [0, 0, (j * TAU) / n], () => {
          b.sheet(
            paint.rimB,
            4,
            hero ? 2 : 1,
            (i, q) => {
              const k = hero ? q : q * 2,
                r = [0.07, 0.2, 0.365][k],
                h = [0.05, 0.032, n > 8 ? 0.022 : 0.045][k],
                d = [z - dish + 0.06, z - dish + 0.05, z - 0.005][k]
              return [r, (i === 0 || i === 3 ? -1 : 1) * h, d - (i < 2 ? 0 : 0.05)]
            },
            { crease: 0.9 }
          )
        })
    else
      b.lathe(
        (j) => (j === 1 ? paint.B : paint.A),
        [
          [0.37, z],
          [0.25, z + 0.045],
          [0.13, z + 0.05],
          [0.0, z + 0.06],
        ],
        22,
        face
      )
    const hub = [
      [0.115, z - dish],
      [0.105, z - dish + 0.09],
      [0.07, z - dish + 0.12],
      [0, z - dish + 0.12],
    ]
    if (!hero) hub.splice(1, 1)
    b.lathe((j) => (j < (hero ? 2 : 1) ? M.steel : paint.A), hub, hero ? 12 : 8, face)
  })
}

// ---- Pilot: pressure race suit, collar ring, harness, hoses and backpack ----
function pilot(b, kit, P, hero) {
  const [wide, tall, lean] = kit.man,
    suit = mat(kit.suit, 0.1)
  // Reshape the body. Above the collar it only moves, and the hands stay on the wheel
  const shape = (grip) => (p) => {
    const y = Math.min(p.y, 1.6) - 0.72,
      k = 1 - (grip ? clamp((p.z + 0.12) / 0.5) : 0),
      q = p.clone()
    q.x *= lerp(1, wide, k * clamp((1.66 - p.y) / 0.2))
    q.y += y * (tall - 1) * k
    q.z += y * lean * k
    return q
  }
  b.warp = shape(0)
  const K = hero ? 18 : 10,
    H = hero ? 10 : 5
  b.bone(2, 0, () => {
    const rows = [
      [0.72, 0.27, 0.21, 0.02],
      [0.92, 0.29, 0.2, -0.04],
      [1.12, 0.34, 0.215, -0.1],
      [1.28, 0.385, 0.225, -0.14],
      [1.4, 0.4, 0.21, -0.17],
      [1.49, 0.33, 0.18, -0.19],
      [1.55, 0.2, 0.15, -0.2],
      [1.62, 0.16, 0.14, -0.2],
    ]
    const s = round(K, 2.3)
    b.sheet(
      (i, j) => (j > 3 && j < 6 ? P.yoke : abs(s[i][0]) > 0.86 && j < 4 ? M.seam : suit),
      K,
      rows.length - 1,
      (i, j) => {
        const [y, w, d, z] = rows[j]
        return [s[i][0] * w, y, z + (s[i][1] * 2 - 1) * d]
      }
    )
    // Pressure collar, then the head and neck restraint over the shoulders
    b.ring(M.steel, [0, 1.585, -0.2], 0.205, 0.028, [X, 0, 0], hero ? 22 : 12)
    b.pipe(
      M.carbon,
      [
        [-0.17, 1.41, 0.06],
        [-0.215, 1.5, -0.12],
        [-0.2, 1.555, -0.33],
        [0, 1.575, -0.43],
        [0.2, 1.555, -0.33],
        [0.215, 1.5, -0.12],
        [0.17, 1.41, 0.06],
      ],
      [0.04, 0.05, 0.055, 0.06, 0.055, 0.05, 0.04],
      hero ? 6 : 4,
      hero ? 16 : 8
    )
    for (const i of sides) {
      b.belt(
        M.strap,
        [
          [i * 0.2, 1.34, -0.42],
          [i * 0.215, 1.5, -0.33],
          [i * 0.215, 1.535, -0.2],
          [i * 0.19, 1.475, -0.03],
          [i * 0.15, 1.33, 0.075],
          [i * 0.09, 1.1, 0.11],
          [i * 0.03, 0.95, 0.14],
        ],
        0.085
      )
      if (hero) b.box(M.steel, [i * 0.14, 1.3, 0.1], [0.1, 0.045, 0.03], [-0.2, 0, 0])
    }
    b.tube(M.steel, [0, 0.96, 0.165], 0.055, 0.055, 0.03, [X, 0, 0], 8)
    // Life support: off-white shell, dark radiator back, two ribbed hoses to the helmet
    b.at([0, 1.2, -0.5], [-0.1, 0, 0], () => {
      b.loft(
        (i, j) => (i > 0 && i < 5 ? P.B : M.matte),
        [
          [-0.15, 0.2, -0.24, 0.24],
          [-0.13, 0.26, -0.29, 0.28],
          [0.06, 0.27, -0.3, 0.29],
          [0.1, 0.24, -0.28, 0.27],
        ],
        facet,
        { cap: M.matte, seams: [1] }
      )
      for (let j = 0; j < (hero ? 5 : 3); j++)
        b.box(M.iron, [0, -0.13 + j * 0.055, -0.158], [0.3, 0.026, 0.02])
      b.decal(
        M.matte,
        cells.hazard,
        [0.13, 0.235, -0.152],
        [-0.13, 0.235, -0.152],
        [-0.13, 0.175, -0.152],
        [0.13, 0.175, -0.152]
      )
      for (const i of sides) b.box(i < 0 ? M.idle : M.lamp, [i * 0.17, 0.2, -0.155], [0.03, 0.03, 0.012])
    })
    for (const i of sides) {
      const c = [
        [i * 0.17, 1.4, -0.56],
        [i * 0.25, 1.55, -0.55],
        [i * 0.29, 1.64, -0.38],
        [i * 0.25, 1.66, -0.2],
        [i * 0.19, 1.65, -0.05],
      ]
      b.pipe(hero ? (q, j) => (j % 2 ? M.seam : M.iron) : M.seam, c, 0.035, hero ? 6 : 4, hero ? 20 : 7, {
        crease: 0.2,
      })
    }
  })
  // Arms blend from the shoulder (0) to the steering wheel (1)
  const wheelC = [0, 1.2, 0.58]
  for (const i of sides) {
    if (kit.rest === i) {
      b.bone(2, 0, () => {
        b.pipe(
          (q, j) => (j < 2 ? P.yoke : j === 4 ? P.B : j > 8 ? M.glove : suit),
          [
            [i * 0.31, 1.42, -0.18],
            [i * 0.42, 1.38, -0.17],
            [i * 0.6, 1.27, -0.16],
            [i * 0.7, 1.22, -0.04],
            [i * 0.69, 1.27, 0.16],
            [i * 0.68, 1.29, 0.34],
          ],
          [0.125, 0.142, 0.12, 0.105, 0.095, 0.07],
          H,
          10
        )
        b.ball(M.glove, [i * 0.68, 1.285, 0.4], [0.06, 0.045, 0.1], undefined, 0, 6)
      })
      continue
    }
    b.warp = shape(1)
    const sh = [i * 0.4, 1.39, -0.17],
      el = [i * 0.6, 1.07, 0.12],
      wr = [i * 0.33, 1.18, 0.42]
    b.bone(
      2,
      (p) => 0.99 * clamp((p.z + 0.12) / 0.56) ** 1.4,
      () => {
        b.pipe(
          (q, j) => (j < 2 ? P.yoke : j === 4 ? P.B : j === 7 ? M.seam : j > 9 ? M.glove : suit),
          [[i * 0.31, 1.42, -0.18], sh, [i * 0.53, 1.25, -0.05], el, [i * 0.48, 1.1, 0.28], wr],
          [0.125, 0.142, 0.12, 0.098, 0.095, 0.075],
          H,
          hero ? 12 : 10
        )
        if (hero) b.ball(M.seam, el, [0.1, 0.1, 0.1], undefined, 0, hero ? 8 : 6)
        b.pipe(
          M.glove,
          [wr, [i * 0.29, 1.2, 0.48], [i * 0.262, 1.215, 0.55]],
          [0.09, 0.072, 0.06],
          hero ? 8 : 5,
          hero ? 4 : 2
        )
      }
    )
    b.bone(2, 0.99, () => {
      // weight 1 is the wheel itself
      b.ball(M.glove, [i * 0.255, 1.22, 0.58], [0.062, 0.085, 0.075], undefined, 0, hero ? 10 : 6)
      if (hero)
        for (let f = 0; f < 4; f++)
          b.pipe(
            M.glove,
            [
              [i * 0.27, 1.175 + f * 0.032, 0.54],
              [i * 0.3, 1.175 + f * 0.032, 0.615],
              [i * 0.25, 1.175 + f * 0.032, 0.645],
            ],
            0.019,
            5,
            4
          )
    })
  }
  b.warp = null
  b.bone(2, 1, () =>
    b.at(wheelC, [-0.42, 0, 0], () => {
      b.pipe(
        M.matte,
        [
          [-0.1, 0.17, 0],
          [-0.24, 0.14, 0],
          [-0.27, 0, 0],
          [-0.22, -0.15, 0],
          [0, -0.17, 0],
          [0.22, -0.15, 0],
          [0.27, 0, 0],
          [0.24, 0.14, 0],
          [0.1, 0.17, 0],
        ],
        0.028,
        hero ? 6 : 4,
        hero ? 20 : 9
      )
      b.box(M.carbon, [0, -0.02, 0], [0.42, 0.15, 0.035])
      b.box(M.lamp, [0, 0.03, -0.02], [0.13, 0.05, 0.012])
    })
  )
  if (hero)
    b.bone(0, 1, () => {
      for (const i of sides)
        b.pipe(
          suit,
          [
            [i * 0.15, 0.8, -0.05],
            [i * 0.2, 0.98, 0.38],
            [i * 0.2, 0.8, 0.85],
          ],
          [0.14, 0.125, 0.1],
          H,
          5
        )
    })
  b.warp = shape(0)
  helmet(b, kit, P, hero)
  b.warp = null
}
// One shell in one livery. u runs round from the back, v from neck to crown.
function helmet(b, kit, P, hero) {
  const nu = hero ? 28 : 16,
    nv = hero ? 14 : 8,
    lid = kit.lid,
    wide = lid === 'bubble' ? 1.08 : 1
  const shell = (a, q, g = 0) => {
    // a: longitude, 0 at the face. q: latitude
    const f = cos(a),
      c = cos(q) ** 0.86,
      y = sin(q)
    let x = sin(a) * c * (0.272 * wide + g),
      z = f * c * ((f > 0 ? 0.335 : 0.355) + g),
      h = y * (0.3 * wide + g)
    if (f > 0 && y < 0) z += 0.05 * f * c * Math.min(1, y * y * 4) // chin bar
    if (f < -0.3 && lid === 'tail') z -= 0.17 * (-f - 0.3) * clamp(1 - abs(y - 0.1) * 1.7) // teardrop
    if (lid === 'brim' && y > 0.5) h = 0.15 + (h - 0.15) * 0.72
    return [x, h, z]
  }
  b.bone(3, 0, () =>
    b.at([0, 1.865, -0.2], [0.05, 0, 0], () => {
      const lat = (j) => lerp(-0.83, X, j / nv)
      b.sheet(
        (i, j) => {
          const a = 1 - abs(((i + 0.5) / nu) * 2 - 1),
            q = lat(j + 0.5) // a: 0 at the back, 1 at the face
          const back = 1 - a
          if (q < -0.5) return M.carbon
          if (lid === 'swift') return q > 0.1 && q < 0.42 && a < 0.74 ? P.B : q < -0.42 ? P.B : P.A
          if (lid === 'crest') return q > 0.75 ? P.B : q < -0.3 ? P.B : P.A
          if (lid === 'brim') return q > 0.42 ? P.A : q > 0.2 ? P.B : P.A
          if (lid === 'tail') return a < 0.3 && q < 0.6 ? P.B : P.A
          if (lid === 'stripe')
            return a < 0.09 || a > 0.91 || (q > 0.7 && (back < 0.1 || a < 0.1)) ? M.foil : P.A
          return q < -0.2 ? P.B : P.A
        },
        nu,
        nv,
        (i, j) => shell(PI + (i / nu) * TAU, lat(j)),
        { crease: 0.4 }
      )
      b.lathe(
        M.rubber,
        [
          [0.0, 0],
          [0.2, 0],
          [0.215, 0.02],
          [0.2, 0.05],
        ],
        hero ? 18 : 10,
        { flip: 0 }
      )
      // Visor: one smoked piece, proud of the shell, with a thin gasket behind it
      const vis = (m, x, lo, hi, g, uu, vv) =>
        b.sheet(
          m,
          uu,
          vv,
          (i, j) => {
            const a = lerp(-x, x, i / uu),
              e = Math.sqrt(Math.max(0, 1 - (a / x) ** 4))
            return shell(
              a,
              lerp(lerp(lo, hi, 0.5), j / vv < 0.5 ? lo : hi, abs((j / vv) * 2 - 1) * (0.35 + 0.65 * e)),
              g
            )
          },
          { loop: false, flip: 1, crease: 0.3 }
        )
      const big = lid === 'bubble'
      vis(M.rubber, big ? 1.62 : 1.42, big ? -0.34 : -0.3, big ? 0.78 : 0.5, 0.008, hero ? 18 : 10, 2)
      vis(
        M.glass,
        big ? 1.55 : 1.34,
        big ? -0.27 : -0.235,
        big ? 0.7 : 0.42,
        0.02,
        hero ? 20 : 12,
        hero ? 8 : 4
      )
      for (const i of sides) {
        b.tube(M.iron, [i * 0.278 * wide, 0.05, 0.03], 0.05, 0.05, 0.03, [0, 0, X], hero ? 10 : 6)
        b.tube(M.carbon, [i * 0.2, -0.17, 0.17], 0.055, 0.05, 0.05, [X, i * 0.5, 0], hero ? 8 : 6)
      }
      if (lid === 'crest')
        b.plate(
          P.B,
          [
            [-0.4, 0.02],
            [-0.42, 0.2],
            [-0.24, 0.37],
            [0.06, 0.37],
            [0.22, 0.24],
            [0, 0.26],
            [-0.24, 0.18],
          ],
          0.05,
          P.B
        )
      if (lid === 'brim')
        b.sheet(
          P.B,
          4,
          14,
          (i, j) => {
            const a = (j / 14 - 0.5) * TAU,
              p = shell(a, 0.44, i === 1 || i === 2 ? 0.055 : -0.01)
            return [p[0], p[1] + (i < 2 ? 0.018 : -0.012), p[2]]
          },
          { crease: 0.9 }
        )
      if (lid === 'stripe')
        for (const i of sides)
          b.plate(
            P.B,
            [
              [-0.44, -0.02],
              [-0.3, 0.18],
              [-0.1, 0.17],
              [-0.22, -0.02],
            ],
            0.018
          )
      if (hero || lid === 'tail')
        b.fine(() =>
          b.decal(
            lid === 'tail' ? P.B : P.A,
            cells.num(kits.indexOf(kit)),
            ...[
              [0.1, 0.02],
              [-0.1, 0.02],
              [-0.1, -0.12],
              [0.1, -0.12],
            ].map(([x, y]) => [x, y, lid === 'tail' ? -0.475 : -0.362])
          )
        )
    })
  )
}

// ---- Suspension: arms run from the tub (weight 0) to the hub (1) ----
function suspension(b, P, hero) {
  const k = hero ? 6 : 4
  for (const i of sides)
    for (const j of sides) {
      const z = j * 1.334,
        hub = 0.98
      b.bone(
        1,
        (p) => (abs(p.x) - 0.42) / (hub - 0.42),
        () => {
          for (const [y, yi, d] of [
            [0.4, 0.4, 0.27],
            [0.7, 0.74, 0.2],
          ])
            for (const s of sides)
              b.pipe(
                y > 0.5 ? M.iron : M.dull,
                [
                  [i * 0.42, yi, z + s * d],
                  [i * 0.7, lerp(yi, y, 0.5), z + s * d * 0.55],
                  [i * hub, y, z + s * 0.03],
                ],
                hero ? 0.031 : 0.036,
                k,
                hero ? 2 : 1
              )
          b.pipe(
            M.steel,
            [
              [i * 0.42, 0.5, z - j * 0.33],
              [i * hub, 0.5, z - j * 0.2],
            ],
            0.02,
            k,
            1
          )
          if (j < 0)
            b.pipe(
              M.iron,
              [
                [i * 0.3, 0.6, z],
                [i * hub, 0.56, z],
              ],
              0.045,
              k,
              1
            )
        }
      )
      b.bone(1, 1, () => {
        b.box(M.iron, [i * 0.99, 0.55, z], [0.07, 0.42, 0.16])
        b.tube(M.dull, [i * 1.03, 0.55, z], 0.27, 0.27, 0.04, [0, 0, X], hero ? 18 : 8)
        if (hero) b.box(P.A, [i * 1.02, 0.72, z + j * -0.17], [0.09, 0.15, 0.13], [j * 0.8, 0, 0])
      })
      // Coil-over: foot on the lower arm, head on the tub
      const foot = [i * 0.86, 0.46, z + j * -0.1],
        top = [i * 0.47, 1.0, z + j * -0.16]
      b.bone(
        1,
        (p) => 0.8 * (1 - (p.y - 0.46) / 0.54),
        () => {
          b.pipe(M.steel, [foot, top], 0.03, k, 1)
          const N = hero ? 5 : 0
          if (!hero)
            b.pipe(
              P.spring,
              [0.3, 0.8].map((t) => foot.map((a, u) => lerp(a, top[u], t))),
              0.066,
              5,
              1
            )
          for (let q = 0; q < N; q++) {
            const t = 0.3 + (q * 0.55) / N,
              p = foot.map((a, u) => lerp(a, top[u], t))
            b.fine(() => b.ring(P.spring, p, 0.066, 0.016, [X, 0, 0], 7))
          }
        }
      )
    }
}

// ---- Engines ----
// Each entry gives [dx, dy, radius, flattening] for the exits on one side.
const exits = {
  bell: [[0, 0, 0.335, 1]],
  quad: [
    [0, 0.2, 0.2, 1],
    [0, -0.2, 0.2, 1],
  ],
  slot: [[0, 0, 0.3, 0.55]],
  tri: [
    [0, 0.2, 0.17, 1],
    [-0.17, -0.1, 0.17, 1],
    [0.17, -0.1, 0.17, 1],
  ],
  plug: [[0, 0, 0.34, 1]],
  petal: [[0, 0, 0.3, 1]],
}
function nozzle(b, type, r, hero, k = hero ? 26 : type === 'bell' || type === 'plug' ? 16 : 10) {
  const q = (rz) => rz.map(([a, z]) => [a * r, z])
  if (type === 'plug') {
    // aerospike: ring of flame round a stained spike
    b.lathe(
      (j) => [M.iron, M.dull, stain[2], stain[5], M.matte, M.hot, M.hot][j],
      q([
        [0.6, -1.7],
        [0.95, -1.84],
        [1, -2.0],
        [1, -2.2],
        [0.93, -2.22],
        [0.86, -2.2],
        [0.8, -1.95],
        [0.5, -1.92],
      ]),
      k
    )
    return b.lathe(
      (j) => [M.hot, stain[5], stain[3], stain[1], M.dull][j],
      q([
        [0.62, -1.95],
        [0.6, -2.14],
        [0.46, -2.28],
        [0.25, -2.43],
        [0.1, -2.52],
        [0, -2.53],
      ]),
      k
    )
  }
  const petals = type === 'petal',
    cut = (l) => (hero ? l : l.filter((_, i) => i % 2 === 0 || i === l.length - 1))
  // Outside and lip, cooler at the chamber and bluer toward the rim
  b.lathe(
    (j) => ((hero ? j < 7 : j < 3) ? stain[hero ? j : j * 2 + 1] : M.dull),
    cut(
      q([
        [0.4, -1.8],
        [0.44, -1.88],
        [0.55, -1.95],
        [0.68, -2.03],
        [0.8, -2.12],
        [0.89, -2.21],
        [0.95, -2.3],
        [1, -2.42],
        [0.93, -2.42],
      ])
    ),
    k,
    petals ? { ribs: Array.from({ length: k / 2 }, (_, i) => i * 2) } : {}
  )
  // Inside: dark walls that catch the glow of a hot ring round the injector plate
  const eye = V().applyMatrix4(b.base)
  b.tint = (p) => {
    const a = Math.hypot(p.x - eye.x, p.y - eye.y) / r
    return a < 0.34 ? 0.12 + 0.88 * clamp((a - 0.16) / 0.16) ** 2 : clamp(1 - (a - 0.34) / 0.55) ** 2.6 * 0.62
  }
  b.lathe(
    M.hot,
    cut(
      q([
        [0.93, -2.42],
        [0.86, -2.27],
        [0.72, -2.12],
        [0.52, -1.98],
        [0.34, -1.86],
        [0.24, -1.83],
        [0.12, -1.82],
        [0, -1.82],
      ])
    ),
    k
  )
  b.tint = null
  if (hero) {
    for (const [a, z] of [
      [0.6, -1.96],
      [0.98, -2.33],
    ])
      b.ring(M.dull, [0, 0, z], a * r + 0.01, 0.016, undefined, 20)
    b.fine(() => {
      for (let i = 0; i < 12; i++)
        b.at([0, 0, 0], [0, 0, (i * TAU) / 12], () =>
          b.pipe(
            stain[2],
            [
              [0.44, -1.88],
              [0.68, -2.03],
              [0.89, -2.21],
              [0.99, -2.37],
            ].map(([a, z]) => [a * r + 0.012, 0, z]),
            0.012,
            3,
            6,
            { cap: 0 }
          )
        )
    })
  }
  if (petals)
    b.fine(() => {
      for (let i = 0; i < k / 2; i += 2)
        b.at([0, 0, 0], [0, 0, ((i * 2 + 1) / k) * TAU], () =>
          b.box(M.iron, [0.93 * r, 0, -2.2], [0.03, 0.07, 0.4], [0, -0.35, 0])
        )
    })
}
function engines(b, kit, P, hero) {
  const type = kit.jet,
    S = round(hero ? 18 : 10, 2.4)
  for (const i of sides)
    b.at([i * 0.57, 0.8, 0], [0, 0, 0], () => {
      const h = type === 'slot' ? 0.27 : 0.33,
        w = type === 'slot' ? 0.36 : type === 'tri' ? 0.35 : 0.32
      // Painted cowl, then a cut line with the chamber showing
      b.loft(
        (q, j) => (j === 3 ? P.B : j === 0 ? P.A : S[q][1] < 0.3 ? M.carbon : P.A),
        [
          [-0.52, w * 0.6, -h * 0.6, h * 0.75],
          [-0.74, w * 0.92, -h * 0.9, h * 0.98],
          [-1.1, w, -h, h * 1.04],
          [-1.36, w, -h, h],
          [-1.5, w * 0.98, -h * 0.98, h * 0.98],
          [-1.72, w * 0.88, -h * 0.88, h * 0.88],
        ],
        S,
        { seams: [2, 3, 4], cap: M.matte, crease: 0.5 }
      )
      b.loft(
        M.iron,
        [
          [-1.7, 0.23, -0.23, 0.23],
          [-1.86, 0.21, -0.21, 0.21],
        ],
        round(hero ? 14 : 8, 2),
        { cap: M.matte }
      )
      b.fine(() => {
        const m = hero ? 10 : 0
        for (let j = 0; j < m; j++)
          b.at([0, 0, 0], [0, 0, (j * TAU) / m], () => {
            b.box(M.steel, [0.262, 0, -1.755], [0.03, 0.045, 0.05])
          })
        if (hero)
          for (let j = 0; j < 4; j++)
            b.box(M.matte, [0, h * 1.0, -0.88 - j * 0.085], [0.3, 0.03, 0.045], [0.5, 0, 0])
        b.pipe(
          M.copper,
          [
            [-i * 0.2, 0.2, -1.6],
            [-i * 0.3, 0.26, -1.75],
            [-i * 0.24, 0.14, -1.9],
            [-i * 0.17, 0.08, -1.93],
          ],
          0.026,
          hero ? 6 : 4,
          hero ? 9 : 5
        )
        if (hero) {
          b.pipe(
            M.steel,
            [
              [i * 0.1, 0.3, -1.55],
              [i * 0.12, 0.36, -1.72],
              [i * 0.06, 0.26, -1.92],
            ],
            0.022,
            6,
            8
          )
          b.pipe(
            M.seam,
            [
              [-i * 0.02, 0.31, -1.6],
              [-i * 0.05, 0.34, -1.76],
              [-i * 0.08, 0.22, -1.94],
            ],
            0.018,
            5,
            8
          )
        }
      })
      for (const [x, y, r, f] of exits[type])
        b.at([x * -i, y, 0], [0, 0, 0], () => {
          if (type === 'slot') {
            b.loft(
              (q, j) => stain[Math.min(7, j * 2 + 1)],
              [
                [-1.8, 0.2, -0.16, 0.16],
                [-2.0, 0.29, -0.17, 0.17],
                [-2.2, 0.325, -0.18, 0.18],
                [-2.42, 0.33, -0.185, 0.185],
              ],
              facet,
              { cap: M.matte }
            )
            b.loft(
              M.hot,
              [
                [-2.425, 0.285, -0.14, 0.14],
                [-2.43, 0.28, -0.135, 0.135],
              ],
              facet
            )
            for (const e of [-0.1, 0, 0.1]) b.box(stain[6], [0, e, -2.44], [0.6, 0.022, 0.07])
            for (const e of sides) b.box(M.iron, [0, e * 0.2, -2.2], [0.5, 0.03, 0.42])
          } else nozzle(b, type, r, hero)
        })
    })
}

// ---- Rear bodywork: the part that tells the karts apart from behind ----
const foil = [
  [0, 0.0],
  [0.3, 0.055],
  [0.7, 0.05],
  [1, 0.015],
  [1, -0.005],
  [0.6, -0.012],
  [0.2, -0.03],
] // chord 0..1, thickness
function plane(b, m, N, at, o = {}) {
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
const side = (b, i, m, cell, x, [z0, z1], [y0, y1]) => {
  if (i < 0) [z0, z1] = [z1, z0]
  b.decal(m, cell, [i * x, y0, z0], [i * x, y0, z1], [i * x, y1, z1], [i * x, y1, z0])
}
const wings = {
  // Raised, swept tips and three-feather endplates: the bird the kart is named for.
  feather(b, P, id) {
    const lift = (s) => 0.2 * Math.max(0, abs(s) - 0.36) ** 1.35 * 2.1,
      back = (s) => 0.34 * Math.max(0, abs(s) - 0.3)
    plane(
      b,
      (i, j) => (i > 2 ? M.carbon : abs(j - 7.5) < 3 ? P.B : P.A),
      16,
      (s) => [s * 1.3, 1.555 + lift(s), -1.6 - back(s), 0.42, 0.12],
      { seams: [2, 5, 11, 14] }
    )
    b.sheet(
      (i, j) => (i < 3 ? (abs(j - 7.5) < 4 ? P.B : P.A) : M.carbon),
      4,
      16,
      (i, j) => {
        // upright rear blade, leaned toward the camera
        const s = (j / 16) * 2 - 1,
          h = i === 0 || i === 3 ? 0 : 0.17,
          t = i < 2 ? 0 : 0.035
        return [s * 1.29, 1.625 + lift(s) + h, -2.07 - back(s) + h * 0.3 + t]
      },
      { crease: 0.9, seams: [4, 12] }
    )
    b.decal(
      P.B,
      cells.name(id),
      [0.42, 1.787, -2.021],
      [-0.42, 1.787, -2.021],
      [-0.42, 1.633, -2.068],
      [0.42, 1.633, -2.068]
    )
    b.fine(() => {
      for (let j = -6; j <= 6; j++)
        if (j)
          b.box(
            M.iron,
            [j * 0.17, 1.61 + lift(j * 0.13), -1.78 - back(j * 0.13)],
            [0.016, 0.03, 0.26],
            [-0.12, 0, 0]
          )
    })
    for (const i of sides) {
      b.at([i * 1.31, 0, 0], [0, 0, -i * 0.13], () => {
        b.plate(
          P.A,
          [
            [-1.46, 1.36],
            [-1.6, 1.74],
            [-1.76, 1.95],
            [-1.98, 2.08],
            [-2.56, 2.27],
            [-2.335, 1.36],
            [-2.0, 1.29],
            [-1.7, 1.29],
          ],
          0.045,
          P.B
        )
        side(b, i, P.A, cells.num(id), 0.024, [-1.7, -2.14], [1.9, 1.56])
        b.box(M.brake, [0, 1.46, -2.362], [0.05, 0.12, 0.02])
      })
      b.at([i * 0.34, 0, 0], [0, 0, 0], () =>
        b.plate(
          M.carbon,
          [
            [-1.02, 1.06],
            [-1.34, 1.1],
            [-1.6, 1.42],
            [-1.92, 1.56],
            [-1.64, 1.6],
            [-1.4, 1.52],
            [-1.2, 1.3],
          ],
          0.04,
          M.steel
        )
      )
    }
  },
  // Two flat planes on tall outriggers
  biplane(b, P, id) {
    plane(
      b,
      (i, j) => (i > 2 ? M.carbon : j > 0 && j < 5 ? P.A : P.B),
      6,
      (s) => [s * 1.12, 1.3, -1.72, 0.4, 0.14],
      { seams: [1, 5] }
    )
    plane(
      b,
      (i, j) => (i > 2 ? M.carbon : j > 0 && j < 5 ? P.A : P.B),
      6,
      (s) => [s * 1.12, 2.02, -1.86, 0.44, 0.16],
      { seams: [1, 5] }
    )
    b.box(P.B, [0, 2.12, -2.31], [2.2, 0.13, 0.03], [0.25, 0, 0])
    b.decal(
      P.B,
      cells.name(id),
      [0.4, 2.185, -2.31],
      [-0.4, 2.185, -2.31],
      [-0.4, 2.06, -2.342],
      [0.4, 2.06, -2.342]
    )
    for (const i of sides) {
      b.at([i * 1.12, 0, 0], [0, 0, 0], () =>
        b.plate(
          P.A,
          [
            [-1.6, 1.2],
            [-1.72, 2.1],
            [-2.42, 2.24],
            [-2.42, 1.98],
            [-2.2, 1.9],
            [-2.2, 1.2],
          ],
          0.045,
          P.B
        )
      )
      b.box(M.brake, [i * 1.12, 2.08, -2.43], [0.05, 0.2, 0.02])
      b.pipe(
        M.carbon,
        [
          [i * 0.45, 1.1, -1.3],
          [i * 0.42, 1.6, -1.62],
          [i * 0.4, 2.02, -1.95],
        ],
        0.04,
        5,
        5
      )
    }
  },
  // Roll cage, twin stacks, radiator deck. No wing at all.
  cage(b, P, id) {
    for (const i of sides) {
      b.pipe(
        P.A,
        [
          [i * 0.62, 1.0, -0.62],
          [i * 0.6, 1.7, -0.72],
          [i * 0.48, 2.3, -0.76],
          [0, 2.36, -0.77],
        ],
        0.05,
        5,
        7
      )
      b.pipe(
        P.A,
        [
          [i * 0.5, 2.24, -0.76],
          [i * 0.62, 1.75, -1.35],
          [i * 0.7, 1.12, -1.75],
        ],
        0.042,
        5,
        3
      )
      b.pipe(
        P.A,
        [
          [i * 0.55, 2.0, -0.75],
          [-i * 0.55, 1.25, -0.72],
        ],
        0.03,
        5,
        1
      )
      b.at([i * 0.98, 1.22, -1.25], [0.16, 0, -i * 0.1], () => {
        b.lathe(
          (j) => (j < 2 ? M.dull : j < 3 ? stain[4] : M.black),
          [
            [0.1, -0.5],
            [0.13, -0.4],
            [0.13, 0.2],
            [0.15, 0.62],
            [0.12, 0.62],
            [0, 0.35],
          ].map(([r, z]) => [r, -z]),
          9
        )
      })
    }
    b.box(M.carbon, [0, 1.26, -1.45], [1.5, 0.07, 0.75], [-0.06, 0, 0])
    for (let j = 0; j < 4; j++) b.box(M.dull, [0, 1.33, -1.16 - j * 0.17], [1.36, 0.09, 0.03], [0.3, 0, 0])
    b.box(P.B, [0, 1.24, -1.88], [1.62, 0.2, 0.06], [0.2, 0, 0])
    b.decal(
      P.B,
      cells.name(id),
      [0.42, 1.33, -1.895],
      [-0.42, 1.33, -1.895],
      [-0.42, 1.16, -1.93],
      [0.42, 1.16, -1.93]
    )
    for (const i of sides) b.box(M.brake, [i * 0.68, 1.24, -1.92], [0.18, 0.09, 0.02], [0.2, 0, 0])
  },
  // Butterfly tail, wide open in the middle
  vee(b, P, id) {
    for (const i of sides) {
      plane(
        b,
        (q, j) => (q > 2 ? M.carbon : j > 3 ? P.B : P.A),
        5,
        (s) => {
          const t = (s + 1) / 2
          return [i * (0.3 + 1.12 * t), 1.12 + 1.02 * t, -1.42 - 0.62 * t, 0.62 - 0.26 * t, 0.1]
        },
        { seams: [4] }
      )
      b.box(M.brake, [i * 1.36, 2.07, -2.32], [0.17, 0.03, 0.02], [0, 0, i * 0.75])
      b.pipe(
        M.iron,
        [
          [i * 0.62, 1.1, -1.5],
          [i * 0.86, 1.55, -1.72],
        ],
        0.028,
        5,
        1
      )
    }
    b.box(P.B, [0, 1.12, -1.86], [0.86, 0.15, 0.05], [0.3, 0, 0])
    b.decal(
      P.B,
      cells.name(id),
      [0.36, 1.185, -1.87],
      [-0.36, 1.185, -1.87],
      [-0.36, 1.05, -1.91],
      [0.36, 1.05, -1.91]
    )
  },
  // Tall spine fin over a full-width ducktail
  fin(b, P, id) {
    b.plate(
      P.A,
      [
        [-0.78, 1.15],
        [-0.95, 1.72],
        [-1.55, 2.02],
        [-2.5, 2.42],
        [-2.36, 1.95],
        [-2.42, 1.3],
        [-1.6, 1.05],
      ],
      0.06,
      P.A
    )
    for (const i of sides) side(b, i, P.A, cells.num(id), 0.031, [-1.55, -2.2], [1.93, 1.46])
    plane(
      b,
      (i, j) => (i > 2 ? M.carbon : P.A),
      8,
      (s) => [s * 1.2, 1.13 + 0.05 * abs(s), -1.62, 0.74, 0.3],
      { seams: [1, 7] }
    )
    b.box(M.brake, [0, 1.36, -2.36], [2.1, 0.035, 0.03], [0.3, 0, 0])
    for (const i of sides) {
      b.at([i * 1.22, 0, 0], [0, 0, -i * 0.1], () =>
        b.plate(
          P.B,
          [
            [-1.5, 1.05],
            [-1.7, 1.3],
            [-2.45, 1.62],
            [-2.4, 1.22],
            [-2.1, 1.0],
          ],
          0.04,
          M.foil
        )
      )
      b.box(M.carbon, [i * 0.6, 1.08, -1.7], [0.05, 0.2, 0.4])
    }
  },
  // A closed ring of wing
  hoop(b, P, id) {
    const N = 16
    b.sheet(
      (i, j) => (i > 2 ? M.carbon : j < 4 || j > 11 ? P.B : P.A),
      foil.length,
      N,
      (i, j) => {
        const a = lerp(-0.62, PI + 0.62, j / N),
          [u, t] = foil[i],
          c = 0.4,
          r = 1 + t * c
        return [
          cos(a) * 1.16 * r,
          1.42 + sin(a) * (sin(a) > 0 ? 0.86 : 0.6) * r,
          -1.62 - u * c - 0.24 * Math.max(0, sin(a)),
        ]
      },
      { crease: 0.5, cap: M.carbon, seams: [4, 8, 12] }
    )
    b.sheet(
      M.brake,
      4,
      8,
      (i, j) => {
        const a = lerp(X - 0.5, X + 0.5, j / 8),
          r = i === 1 || i === 2 ? 1.0 : 0.975
        return [cos(a) * 1.16 * r, 1.42 + sin(a) * 0.86 * r, -2.262 - (i < 2 ? 0.02 : 0)]
      },
      { crease: 0.9 }
    )
    plane(
      b,
      (i) => (i > 2 ? M.carbon : P.B),
      4,
      (s) => [s * 0.96, 1.14, -1.66, 0.34, 0.1]
    )
    for (const i of sides)
      b.plate(
        M.carbon,
        [
          [-1.3, 1.05],
          [-1.6, 1.18],
          [-1.95, 1.16],
          [-1.7, 1.0],
        ],
        0.04
      )
    b.box(P.B, [0, 1.13, -2.0], [1.0, 0.13, 0.03], [0.25, 0, 0])
    b.decal(
      P.B,
      cells.name(id),
      [0.36, 1.185, -2.0],
      [-0.36, 1.185, -2.0],
      [-0.36, 1.07, -2.03],
      [0.36, 1.07, -2.03]
    )
  },
}

// ---- Noses ----
const prow = (b, P, rows, o = {}) =>
  b.loft(
    (i, j) => (i > 5 ? M.carbon : i === 5 || i === 0 ? (j < 1 ? M.carbon : P.A) : i === 2 ? P.B : P.A),
    rows,
    facet,
    { seams: [1, 3], cap: M.carbon, ...o }
  )
const crown = (b, m, id, rows, z0, z1, w) => {
  // race number laid on a nose; z0 is the end nearer the pilot
  const y = (z) => {
    const i = rows.findIndex((q, k) => z <= q[0] && z >= rows[k + 1]?.[0]),
      [a, c] = [rows[i], rows[i + 1]]
    return lerp(a[3], c[3], (z - a[0]) / (c[0] - a[0])) + 0.004
  }
  b.decal(m, cells.num(id), [-w, y(z0), z0], [w, y(z0), z0], [w * 0.95, y(z1), z1], [-w * 0.95, y(z1), z1])
}
const noses = {
  beak(b, P, id) {
    const rows = [
      [2.5, 0.13, 0.43, 0.52],
      [2.34, 0.46, 0.37, 0.61],
      [2.0, 0.5, 0.33, 0.73],
      [1.4, 0.545, 0.3, 0.9],
      [0.95, 0.6, 0.29, 1.05],
      [0.62, 0.665, 0.28, 1.13],
    ]
    prow(b, P, rows)
    crown(b, P.B, id, rows, 0.97, 1.38, 0.28)
    plane(
      b,
      (i, j) => (i > 2 ? M.carbon : j < 3 || j > 8 ? P.A : M.carbon),
      12,
      (s) => [s * 1.2, 0.27 + 0.1 * Math.max(0, abs(s) - 0.4), 2.56 - 0.34 * abs(s), 0.44, 0.1],
      { seams: [3, 9] }
    )
    for (const i of sides) {
      b.box(M.black, [i * 0.338, 0.535, 2.335], [0.32, 0.11, 0.1], [0, i * -0.36 * -1, 0])
      b.box(M.lamp, [i * 0.338, 0.55, 2.392], [0.26, 0.035, 0.02], [0, i * 0.36, 0])
      b.at([i * 1.2, 0, 0], [0, 0, -i * 0.12], () =>
        b.plate(
          P.B,
          [
            [2.26, 0.2],
            [2.2, 0.44],
            [1.8, 0.56],
            [1.72, 0.22],
          ],
          0.035,
          P.A
        )
      )
      b.pipe(
        M.carbon,
        [
          [i * 0.42, 0.5, 2.12],
          [i * 0.72, 0.42, 2.14],
          [i * 0.96, 0.34, 2.1],
        ],
        0.03,
        5,
        4
      )
    }
  },
  shovel(b, P, id) {
    const rows = [
      [2.52, 0.72, 0.26, 0.36],
      [2.3, 0.74, 0.26, 0.44],
      [1.8, 0.62, 0.28, 0.66],
      [1.2, 0.6, 0.29, 0.88],
      [0.62, 0.665, 0.28, 1.1],
    ]
    prow(b, P, rows)
    b.box(M.carbon, [0, 0.25, 2.3], [2.3, 0.05, 0.55])
    b.box(P.B, [0, 0.29, 2.55], [2.28, 0.05, 0.06])
    crown(b, P.B, id, rows, 0.86, 1.19, 0.26)
    for (const i of sides) {
      b.box(M.lamp, [i * 0.5, 0.42, 2.46], [0.36, 0.03, 0.05], [0.3, 0, 0])
      b.box(P.A, [i * 1.14, 0.38, 2.3], [0.05, 0.26, 0.6])
    }
  },
  bull(b, P, id) {
    const rows = [
      [2.2, 0.6, 0.36, 0.86],
      [1.9, 0.66, 0.32, 0.95],
      [1.2, 0.66, 0.29, 1.02],
      [0.62, 0.68, 0.28, 1.13],
    ]
    prow(b, P, rows)
    crown(b, P.B, id, rows, 1.24, 1.8, 0.34)
    for (const y of [0.42, 0.66, 0.9])
      b.pipe(
        M.iron,
        [
          [-0.95, y, 2.12],
          [-0.7, y, 2.42],
          [0.7, y, 2.42],
          [0.95, y, 2.12],
        ],
        0.045,
        4,
        5
      )
    for (const i of sides) {
      b.pipe(
        M.iron,
        [
          [i * 0.5, 0.3, 2.3],
          [i * 0.5, 1.02, 2.42],
        ],
        0.045,
        5,
        1
      )
      b.tube(M.matte, [i * 0.42, 1.06, 2.1], 0.13, 0.1, 0.12, [X, 0, 0], 8)
      b.tube(M.lamp, [i * 0.42, 1.06, 2.165], 0.1, 0.1, 0.02, [X, 0, 0], 8)
    }
    b.box(M.dull, [0, 0.33, 2.3], [1.7, 0.16, 0.12], [0.3, 0, 0])
  },
  needle(b, P, id) {
    const rows = [
      [2.86, 0.04, 0.44, 0.5],
      [2.4, 0.14, 0.38, 0.6],
      [1.8, 0.27, 0.33, 0.75],
      [1.2, 0.42, 0.3, 0.92],
      [0.62, 0.655, 0.28, 1.12],
    ]
    prow(b, P, rows)
    crown(b, P.B, id, rows, 0.72, 1.12, 0.24)
    for (const i of sides) {
      plane(
        b,
        (q) => (q > 2 ? M.carbon : P.A),
        3,
        (s) => {
          const t = (s + 1) / 2
          return [i * (0.12 + 1.05 * t), 0.4 + 0.1 * t, 2.52 - 0.55 * t, 0.42 - 0.16 * t, 0.08]
        }
      )
      b.box(M.lamp, [i * 0.2, 0.62, 2.14], [0.03, 0.05, 0.36], [0.22, i * -0.2, 0])
    }
  },
  fork(b, P, id) {
    const rows = [
      [1.9, 0.36, 0.4, 0.66],
      [1.6, 0.5, 0.33, 0.78],
      [1.1, 0.58, 0.3, 0.94],
      [0.62, 0.665, 0.28, 1.1],
    ]
    prow(b, P, rows)
    crown(b, P.B, id, rows, 0.72, 1.06, 0.23)
    for (const i of sides) {
      b.loft(
        (q, j) => (q > 5 ? M.carbon : q === 2 ? P.B : P.A),
        [
          [2.62, 0.05, 0.34, 0.44, i * 0.52],
          [2.2, 0.15, 0.3, 0.58, i * 0.54],
          [1.5, 0.17, 0.3, 0.76, i * 0.5],
          [1.1, 0.12, 0.34, 0.8, i * 0.46],
        ],
        facet,
        { seams: [1], cap: M.carbon }
      )
      b.box(M.lamp, [i * 0.54, 0.5, 2.38], [0.2, 0.03, 0.03], [0.6, 0, 0])
    }
    plane(
      b,
      () => M.carbon,
      4,
      (s) => [s * 1.05, 0.28, 2.4, 0.4, 0.08]
    )
  },
  dome(b, P, id) {
    const rows = [
      [2.44, 0.16, 0.42, 0.58],
      [2.32, 0.4, 0.34, 0.72],
      [2.0, 0.56, 0.3, 0.86],
      [1.4, 0.64, 0.28, 1.0],
      [0.62, 0.68, 0.28, 1.14],
    ]
    const S = round(12, 2.1)
    b.loft((i, j) => (S[i][1] < 0.35 ? M.carbon : j === 2 ? P.B : P.A), rows, S, {
      seams: [2, 3],
      crease: 0.4,
      cap: M.carbon,
    })
    crown(b, P.A, id, rows, 0.84, 1.24, 0.19)
    b.ring(M.lamp, [0, 0.53, 2.4], 0.24, 0.022, [-0.25, 0, 0], 16)
    plane(
      b,
      (i) => (i > 2 ? M.carbon : P.B),
      6,
      (s) => [s * 1.1, 0.27, 2.42 - 0.3 * s * s, 0.42, 0.08]
    )
  },
}

// ---- Flanks ----
const pods = {
  hip(b, P, id, hero) {
    for (const i of sides) {
      b.loft(
        (q, j) => {
          const out = i > 0 ? q === 0 : q === 4
          return q > 5
            ? M.carbon
            : (q === 1 || q === 3) && j < 3
              ? P.B
              : out && j > 0 && j < 3
                ? M.matte
                : P.A
        },
        [
          [0.72, 0.12, 0.42, 0.66, i * 0.88],
          [0.5, 0.24, 0.35, 0.88, i * 0.93],
          [0.05, 0.29, 0.33, 0.98, i * 0.95],
          [-0.45, 0.27, 0.35, 1.02, i * 0.92],
          [-0.76, 0.16, 0.5, 1.0, i * 0.84],
        ],
        facet,
        { seams: [1, 3], cap: M.carbon }
      )
      b.fine(() => {
        for (let j = 0; j < 8; j++)
          b.box(
            M.iron,
            [i * (1.2 + 0.006 * j * (j < 4)), 0.62, 0.36 - j * 0.095],
            [0.035, 0.24, 0.03],
            [0, i * 0.6, 0]
          )
      })
      b.box(P.A, [i * 1.0, 0.3, 0], [0.5, 0.05, 1.5])
      b.box(M.matte, [i * 0.96, 0.25, 0], [0.6, 0.06, 1.4])
      b.decal(
        P.A,
        cells.stencil,
        [i * 0.93 + 0.1, 1.017, -0.3],
        [i * 0.93 - 0.1, 1.017, -0.3],
        [i * 0.93 - 0.1, 1.005, -0.16],
        [i * 0.93 + 0.1, 1.005, -0.16]
      )
    }
  },
  slab(b, P) {
    for (const i of sides) {
      b.loft(
        (q) => (q > 5 ? M.carbon : q === 2 ? P.B : P.A),
        [
          [0.74, 0.24, 0.32, 0.72, i * 0.92],
          [0.6, 0.28, 0.3, 0.84, i * 0.95],
          [-0.6, 0.28, 0.3, 0.9, i * 0.95],
          [-0.76, 0.2, 0.4, 0.92, i * 0.88],
        ],
        facet,
        { seams: [1, 2], cap: M.black }
      )
      for (let j = 0; j < 4; j++)
        b.box(M.matte, [i * 1.225, 0.6, 0.36 - j * 0.22], [0.03, 0.3, 0.1], [0.35, 0, 0])
    }
  },
  tank(b, P) {
    for (const i of sides) {
      for (const [y, x] of [
        [0.52, 1.0],
        [0.86, 0.86],
      ])
        b.at([i * x, y, 0], [0, 0, 0], () => {
          b.lathe(
            (j) => (j === 2 ? P.A : M.silver),
            [
              [0, -0.72],
              [0.13, -0.68],
              [0.185, -0.54],
              [0.185, -0.1],
              [0.185, 0.44],
              [0.13, 0.58],
              [0, 0.62],
            ].reverse(),
            8
          )
          if (y > 0.6) b.ring(M.iron, [0, 0, 0.3], 0.19, 0.02, undefined, 8)
        })
      b.box(M.matte, [i * 0.95, 0.3, 0], [0.5, 0.08, 1.4])
    }
  },
  blade(b, P) {
    for (const i of sides) {
      b.loft(
        (q, j) => (q > 5 ? M.carbon : q === 2 || j > 1 ? P.A : P.B),
        [
          [0.76, 0.03, 0.56, 0.66, i * 1.12],
          [0.3, 0.16, 0.44, 0.84, i * 1.0],
          [-0.3, 0.22, 0.36, 0.96, i * 0.9],
          [-0.76, 0.16, 0.42, 1.0, i * 0.82],
        ],
        facet,
        { seams: [1, 2], cap: M.carbon }
      )
      b.at([i * 1.18, 0, 0], [0, 0, -i * 0.25], () =>
        b.plate(
          P.B,
          [
            [0.7, 0.3],
            [0.4, 0.62],
            [-0.6, 0.5],
            [-0.66, 0.28],
          ],
          0.03,
          P.A
        )
      )
    }
  },
  scoop(b, P) {
    for (const i of sides) {
      b.loft(
        (q, j) => (q > 5 ? M.carbon : j === 0 ? M.carbon : P.A),
        [
          [0.76, 0.27, 0.36, 0.96, i * 0.93],
          [0.66, 0.29, 0.34, 1.0, i * 0.94],
          [0, 0.24, 0.34, 0.98, i * 0.9],
          [-0.76, 0.14, 0.5, 0.92, i * 0.8],
        ],
        facet,
        { seams: [1], cap: M.black }
      )
      b.box(M.foil, [i * 0.93, 0.66, 0.765], [0.42, 0.03, 0.02])
      b.box(M.black, [i * 0.93, 0.66, 0.77], [0.4, 0.4, 0.01])
      b.box(P.B, [i * 1.02, 0.29, -0.02], [0.44, 0.05, 1.5])
    }
  },
  drum(b, P) {
    for (const i of sides)
      b.at([i * 0.94, 0.64, 0], [0, 0, 0], () => {
        b.lathe(
          (j) => (j === 1 || j === 5 ? P.B : j === 3 ? M.matte : P.A),
          [
            [0, 0.72],
            [0.18, 0.7],
            [0.29, 0.55],
            [0.31, 0.25],
            [0.29, 0.2],
            [0.29, -0.2],
            [0.31, -0.25],
            [0.28, -0.58],
            [0.16, -0.74],
            [0, -0.75],
          ],
          10,
          { seams: [3, 6] }
        )
        for (let j = 0; j < 6; j++)
          b.at([0, 0, 0], [0, 0, (j * TAU) / 6], () => b.box(M.iron, [0.29, 0, 0], [0.04, 0.05, 0.38]))
      })
  },
}

function chassis(b, kit, id, P, hero) {
  // Floor, tub and cockpit
  b.box(M.carbon, [0, 0.27, 0.1], [1.5, 0.06, 3.9])
  b.loft(
    (i, j) => (i === 2 ? M.matte : i > 5 ? M.carbon : P.A),
    [
      [0.66, 0.665, 0.28, 1.06],
      [0.3, 0.68, 0.28, 0.98],
      [-0.4, 0.68, 0.28, 0.98],
      [-0.66, 0.62, 0.3, 1.05],
    ],
    facet,
    { cap: M.matte, seams: [] }
  )
  for (const i of sides) {
    // raised cockpit rail with a padded lip
    b.loft(
      (q) => (q === 2 ? M.matte : q > 5 ? M.matte : P.A),
      [
        [0.7, 0.07, 0.86, 1.13, i * 0.55],
        [0.4, 0.085, 0.84, 1.15, i * 0.58],
        [-0.3, 0.095, 0.84, 1.22, i * 0.58],
        [-0.62, 0.09, 0.84, 1.32, i * 0.54],
        [-0.8, 0.05, 0.9, 1.2, i * 0.5],
      ],
      facet,
      { cap: M.matte, seams: [2] }
    )
    b.pipe(
      M.strap,
      [
        [i * 0.44, 1.12, -0.46],
        [i * 0.42, 1.38, -0.5],
        [i * 0.34, 1.47, -0.54],
      ],
      [0.07, 0.075, 0.05],
      hero ? 6 : 4,
      5
    ) // seat bolster
  }
  b.sheet(
    M.carbon,
    hero ? 10 : 6,
    1,
    (i, j) => {
      // wind blade ahead of the wheel
      const a = lerp(-1, 1, i / (hero ? 10 : 6))
      return [a * 0.5, 1.09 + j * 0.1 * (1 - a * a * 0.6), 0.86 - a * a * 0.2 - j * 0.07]
    },
    { loop: false, flip: 1 }
  )
  // Engine bay: dark spine, firewall, tanks, plumbing
  b.box(M.matte, [0, 0.98, -0.68], [1.1, 0.5, 0.08], [-0.12, 0, 0])
  b.loft(
    (i, j) => (i === 2 ? (id ? P.A : P.B) : i === 1 || i === 3 ? P.A : M.carbon),
    [
      [-0.64, 0.36, 0.5, 1.2],
      [-1.0, 0.22, 0.5, 1.14],
      [-1.5, 0.16, 0.5, 1.04],
      [-1.95, 0.13, 0.55, 0.93],
    ],
    facet,
    { seams: [1, 2], cap: M.matte }
  )
  b.box(M.matte, [0, 0.55, -1.3], [0.7, 0.46, 1.3])
  for (const i of sides) {
    b.ball(hero ? M.foil : M.silver, [i * 0.3, 1.13, -0.93], [0.13, 0.13, 0.15], undefined, 0, hero ? 12 : 6)
    if (hero) {
      b.ring(M.iron, [i * 0.3, 1.13, -0.93], 0.137, 0.012, undefined, 14)
      b.fine(() =>
        b.pipe(
          M.copper,
          [
            [i * 0.3, 1.12, -1.07],
            [i * 0.27, 1.13, -1.3],
            [i * 0.22, 1.0, -1.6],
            [i * 0.24, 0.92, -1.85],
          ],
          0.02,
          5,
          9
        )
      )
    }
  }
  // Crash box with the race number, rain light and diffuser
  b.loft(
    M.carbon,
    [
      [-1.85, 0.2, 0.62, 1.08],
      [-2.1, 0.19, 0.66, 1.05],
    ],
    facet,
    { cap: M.matte }
  )
  b.decal(
    M.matte,
    cells.num(id),
    [0.185, 1.04, -2.104],
    [-0.185, 1.04, -2.104],
    [-0.185, 0.77, -2.104],
    [0.185, 0.77, -2.104]
  )
  b.box(M.lens, [0, 0.7, -2.11], [0.2, 0.07, 0.02])
  b.box(M.brake, [0, 0.7, -2.122], [0.16, 0.035, 0.01])
  b.sheet(M.carbon, 2, 3, (i, j) => [(i - 1) * 0.92, [0.25, 0.27, 0.36, 0.47][j], -1.55 - j * 0.27], {
    loop: false,
    flip: 1,
  })
  b.box(P.B, [0, 0.475, -2.37], [1.84, 0.03, 0.03])
  for (let j = -2; j <= 2; j++)
    b.at([j * 0.45, 0, 0], [0, 0, 0], () =>
      b.plate(
        M.carbon,
        [
          [-1.6, 0.2],
          [-1.6, 0.28],
          [-2.36, 0.47],
          [-2.36, 0.33],
        ],
        0.022
      )
    )
  // Lamp bars above each nozzle: dark lens, thin bright element
  if (kit.wing !== 'fin' && kit.wing !== 'cage')
    for (const i of sides)
      b.at([i * 0.57, 1.155, -1.7], [-0.1, 0, 0], () => {
        b.box(M.lens, [0, 0, 0], [0.42, 0.075, 0.06])
        b.box(M.brake, [0, 0.0, -0.034], [0.38, 0.03, 0.012])
      })
  noses[kit.nose](b, P, id)
  pods[kit.pods](b, P, id, hero)
  wings[kit.wing](b, P, id)
}

// ---- Baking: triangles into a coarse voxel grid, then short rays from each vertex ----
const rays = Array.from({ length: 14 }, (_, i) => {
  const y = 1 - (i + 0.5) / 7,
    r = Math.sqrt(1 - y * y),
    a = i * 2.4
  return [cos(a) * r, y, sin(a) * r]
})
function occlusion(b) {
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
function settle(b) {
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

const built = []
function model(id) {
  if (built[id]) return built[id]
  const kit = kits[id],
    hero = id === 0,
    b = new Kit()
  const A = mat(kit.a, 0.66, 0, 0, 1),
    B = mat(kit.b, 0.6, 0, 0, 1)
  const P = {
    A,
    B,
    yoke: mat(kit.a, 0.12),
    spring: mat([0xe9a11c, 0xd3d9dd, 0xb3221a, 0xe0e060, 0xd79a3a, 0xd9d9e2][id], 0.4),
    rimA: [A, M.steel, M.iron, A, M.foil, B][id],
    rimB: [M.dull, M.steel, A, M.iron, M.foil, B][id],
  }
  chassis(b, kit, id, P, hero)
  engines(b, kit, P, hero)
  suspension(b, P, hero)
  pilot(b, kit, P, hero)
  hubs.forEach(([x, z], k) => b.bone(4 + k, 0, () => wheel(b, x, kit, P, hero, z < 0)))
  settle(b)
  const ao = occlusion(b),
    g = new T.BufferGeometry(),
    count = b.xyz.length / 3
  const set = (name, data, size, Type, scale, norm = true) => {
    const a = new Type(data.length)
    for (let i = 0; i < a.length; i++) a[i] = Math.round(data[i] * scale)
    g.setAttribute(name, new T.BufferAttribute(a, size, norm))
  }
  const nn = [],
    cc = []
  for (let i = 0; i < count; i++) {
    v.fromArray(b.norm, i * 3).normalize()
    nn.push(v.x, v.y, v.z, 0)
    cc.push(...[0, 1, 2].map((k) => Math.sqrt(b.rgb[i * 3 + k])), ao[i])
  }
  g.setAttribute('position', new T.Float32BufferAttribute(b.xyz, 3))
  set('normal', nn, 4, Int16Array, 32767)
  set('rgb', cc, 4, Uint8Array, 255)
  set(
    'surf',
    b.surf.map((x, i) => (i % 4 === 2 ? x / 10 : x)),
    4,
    Uint8Array,
    255
  )
  set(
    'rig',
    b.rigs.map((x, i) => (i % 2 ? x * 255 : x)),
    2,
    Uint8Array,
    1,
    false
  )
  set(
    'edge',
    b.edge.map((x) => clamp(x / 2, -1, 1)),
    4,
    Int16Array,
    32767
  )
  set('uv', b.uv, 2, Uint16Array, 65535)
  const ix = [...b.index, ...b.detail]
  g.setIndex(new T.BufferAttribute(new (count > 65535 ? Uint32Array : Uint16Array)(ix), 1))
  g.boundingSphere = new T.Sphere(V(0, 1.1, 0), 3.3)
  const cast = new T.BufferGeometry()
  for (const k of ['position', 'rig']) cast.setAttribute(k, g.attributes[k])
  cast.setIndex(g.index)
  cast.setDrawRange(0, b.index.length)
  cast.boundingSphere = new T.Sphere(V(0, 0, 0), 7)
  return (built[id] = { g, cast, jets: flames(kit), tris: ix.length / 3 })
}
// Paint for a kart id, set by the garage. {mode,a,b,c}; see liveries.js
export const dress = []
function painter(own, now) {
  const paint = (s) => {
    own.mode.value = s?.mode || 0
    own.lid.value = s?.lid || 0
    for (const [u, c] of [
      ['coatA', 'a'],
      ['coatB', 'b'],
      ['coatC', 'c'],
      ['lidA', 'la'],
      ['lidB', 'lb'],
      ['lidC', 'lc'],
    ])
      if (s?.[c] !== undefined) own[u].value.set(s[c])
  }
  paint(now)
  return paint
}
const hubs = [
  [-1, -1.334],
  [1, -1.334],
  [-1, 1.334],
  [1, 1.334],
] // side, z. Index matches travel in the shader

// ---- Jets and lamp halos: one additive mesh ----
function flames(kit) {
  const pos = [],
    data = [],
    ix = []
  const add = (p, d) => {
    pos.push(...p)
    data.push(...d)
    return pos.length / 3 - 1
  }
  for (const i of sides)
    for (const [x, y, r, f] of exits[kit.jet])
      for (const [w, l, kind, z] of [
        [0.8, 1, 0, -2.41],
        [0.3, 0.8, 1, -1.93],
      ]) {
        // sheath from the lip, core from the throat
        const K = 12,
          J = 7,
          at = pos.length / 3 // widens a little, then closes: an under-expanded jet
        for (let j = 0; j <= J; j++)
          for (let k = 0; k < K; k++) {
            const s = j / J,
              a = (k / K) * TAU,
              e = w * r * (1 + 0.22 * sin(s * PI)) * (1 - s * s * 0.9)
            add([i * 0.57 - x * i + cos(a) * e, 0.8 + y + sin(a) * e * f, z], [kind, s * l, cos(a), sin(a)])
          }
        for (let j = 0; j < J; j++)
          for (let k = 0; k < K; k++) {
            const a = at + j * K + k,
              b = at + j * K + ((k + 1) % K)
            ix.push(a, b, b + K, a, b + K, a + K)
          }
      }
  const lamps = {
    fin: [
      [-0.7, 1.36, -2.4],
      [0, 1.36, -2.4],
      [0.7, 1.36, -2.4],
    ],
    cage: [
      [-0.68, 1.24, -1.95],
      [0.68, 1.24, -1.95],
    ],
  }[kit.wing] || [
    [-0.57, 1.155, -1.76],
    [0.57, 1.155, -1.76],
  ]
  for (const c of [...lamps, [0, 0.7, -2.16]]) {
    const o = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([x, y]) => add(c, [2, c[1] < 0.8 ? 0.2 : 0.44, x, y]))
    ix.push(o[0], o[1], o[2], o[0], o[2], o[3])
  }
  const heads = {
    beak: [0.338, 0.555, 2.42],
    shovel: [0.5, 0.43, 2.5],
    bull: [0.42, 1.06, 2.2],
    needle: [0.2, 0.62, 2.33],
    fork: [0.54, 0.5, 2.42],
    dome: [0.09, 0.53, 2.45],
  }[kit.nose]
  for (const i of sides) {
    const o = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([x, y]) => add([i * heads[0], heads[1], heads[2]], [3, 0.5, x, y]))
    ix.push(o[0], o[1], o[2], o[0], o[2], o[3])
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('data', new T.Float32BufferAttribute(data, 4))
  g.setIndex(ix)
  g.boundingSphere = new T.Sphere(V(0, 0.8, -1), 4.8)
  return g
}

// ---- Shaders ----
const pose = `
  attribute vec2 rig;
  uniform mat4 bones[7];
  uniform vec4 travel;
  uniform float empty;
  mat4 bone(int k){ // constant indices keep older drivers happy
    return k<2?(k==0?bones[0]:bones[1]):k<4?(k==2?bones[2]:bones[3]):k==4?bones[4]:k==5?bones[5]:bones[6];
  }
  vec3 posed(vec3 p,inout vec3 n){
    float w=rig.y/255.;
    // Without a driver, the body, head and legs shrink to a point under the seat. The steering wheel (weight 255) stays
    if(empty>.5&&(rig.x<.5?w>.5:rig.x>1.5&&rig.x<3.5&&(rig.x>2.5||w<.998)))return vec3(0.,.6,-.05);
    if(rig.x<.5)return p;
    if(rig.x<1.5){
      p.y+=w*(p.z<0.?(p.x<0.?travel.x:travel.y):(p.x<0.?travel.z:travel.w));
      return p;
    }
    if(rig.x<2.5){
      n=mix(mat3(bones[0])*n,mat3(bones[1])*n,w);
      return mix(bones[0]*vec4(p,1.),bones[1]*vec4(p,1.),w).xyz;
    }
    mat4 m=bone(int(rig.x+.5)-1);
    n=mat3(m)*n;
    return (m*vec4(p,1.)).xyz;
  }`
const bodyShader = {
  vertexShader: `
    attribute vec4 rgb,surf,edge;
    varying vec4 vRgb,vSurf,vEdge;
    varying vec3 vN,vW,vP,vO;
    varying vec2 vMark;
    #include <fog_pars_vertex>
    ${pose}
    void main(){
      vec3 n=normal;
      vO=normal;vP=position;vRgb=rgb;vSurf=surf;vEdge=edge*2.;vMark=uv;
      if(rig.x>3.5)vP=vec3(position.x,-9.,position.z);
      vec4 w=modelMatrix*vec4(posed(position,n),1.);
      vW=w.xyz;vN=mat3(modelMatrix)*n;
      vec4 mvPosition=viewMatrix*w;
      gl_Position=projectionMatrix*mvPosition;
      #include <fog_vertex>
    }`,
  fragmentShader: `
    #define sat(x) clamp(x,0.,1.)
    uniform sampler2D marks,wear;
    uniform vec3 sun,ground,dust,team,key,high,side,from,zenith,line,edgeA,edgeB,eye,tail,axle,burn,veil,jove,visor;
    uniform float brake,heat,boost,wave,time,spin,fade,mode,lid;
    uniform vec3 wasA,wasB,coatA,coatB,coatC,lidA,lidB,lidC;
    uniform vec3 at;
    varying vec4 vRgb,vSurf,vEdge;
    varying vec3 vN,vW,vP,vO;
    varying vec2 vMark;
    #include <fog_pars_fragment>
    // The world as the paint sees it: lit ground that streams past, a ridge line, the glow behind it,
    // a veil across the sky (haze, aurora, the ice roof) and Jupiter, or the lava. r blurs it.
    vec3 around(vec3 R,float r){
      float soft=.012+.42*r;
      float ridge=.02+.17*texture2D(wear,R.xz*.21+.37).g;
      // One read serves as grit on the ground below or folds in the sky above
      float fold=texture2D(wear,R.y<0.?R.xz/(.4-R.y)*.13+at.xz*.021:vec2(R.x*.33+R.z*.21,R.y*.17+time*.004)).g;
      vec3 low=ground*(.22+1.5*exp(R.y*5.))*mix(.55+.9*fold,1.,r);
      vec3 sky=zenith+line*(.12+2.2*exp(-max(0.,R.y-ridge)*(15.-11.*r)));
      sky+=veil*smoothstep(.12,.42,R.y)*mix(smoothstep(.25,.75,fold),.5,r);
      // Two bands across the sky, far brighter than life. The chase camera mostly sees panels that mirror the
      // sky overhead, so these are what slides over the tail, wing and helmet in a turn
      vec2 lane=vec2(dot(R,vec3(.36,-.52,.775)),dot(R,vec3(-.80,-.42,.42)))+.10*(fold-.5);
      lane=exp(-lane*lane*mix(60.,8.,sat(r*2.)));
      sky+=(line*2.4+veil*1.3+.2)*(lane.x+.7*lane.y)*smoothstep(.05,.3,R.y);
      float d=dot(R,jove);
      sky+=side*3.4*smoothstep(.945-.35*r,.957+.02*r,d)*(1.-.6*r)*mix(.72+.28*sin(R.y*62.+fold*4.),.85,r);
      return mix(low,sky,smoothstep(ridge-soft,ridge+soft,R.y));
    }
    void main(){
      vec3 N=normalize(vN),E=normalize(cameraPosition-vW);
      vec3 base=vRgb.rgb*vRgb.rgb;
      float ao=vRgb.a,gloss=vSurf.x,metal=vSurf.y,kind=floor(vSurf.z*10.+.5),paint=vSurf.w;
      vec3 a=abs(vO);
      bool tyre=vP.y<-5.;
      vec2 q=tyre?vP.xz:a.x>a.y&&a.x>a.z?vP.zy:a.y>a.z?vP.xz:vP.xy;
      vec3 rub=texture2D(wear,q*.9).rgb;
      float streak=texture2D(wear,vec2(vP.z*.16,(q.y+q.x*step(a.x,a.y))*1.3)).g;   // grime drawn out along the kart
      float relief=0.,ink1=0.;
      if(tyre&&paint<.5&&metal<.1&&vMark.x+vMark.y>0.){ // chevron blocks, shoulder cuts and a team stripe on the wall
        float a=abs(vMark.y-.5)*4.,u=vMark.x*24.,fine=fwidth(vMark.x*24.);
        float on=1.-smoothstep(.98,1.02,a),c=fract(u+a*.9),e=min(c,1.-c);
        if(fine>12.)fine=0.;                                      // the seam where u wraps
        float cut=smoothstep(.09,.15+fine,e)*mix(1.,smoothstep(.03,.07,abs(a-.42)),.8);
        float keep=(1.-smoothstep(.35,.9,fine))*(1.-.8*spin);     // blocks melt together at speed instead of strobing
        relief=(smoothstep(.10,.20,c)-smoothstep(.10,.20,1.-c))*on*keep;
        base*=mix(1.,mix(.2,.95,cut),on*keep);gloss=mix(gloss,.42,on*cut*.6);
        float v=vMark.y,ring=smoothstep(.115,.125,v)*(1.-smoothstep(.155,.165,v));
        base=mix(base,team*.8+.02,ring*.85);
        base*=1.-.6*(1.-smoothstep(.0,.012,abs(v-.19)));
      }
      // Another paint job. The baked colour only says which of the kit's two paints a panel has
      if(mode+lid>.5&&paint>.95&&kind<.5){
        vec3 da=base-wasA,db=base-wasB,hp=vP-vec3(0.,1.865,-.2);
        bool first=dot(da,da)<dot(db,db),helm=vP.y>1.56&&abs(vP.x)<.36&&vP.z>-.8&&vP.z<.3;
        float fz=max(length(fwidth(vP)),.004);
        #define band(x,w) (1.-smoothstep((w)-fz,(w)+fz,abs(x)))
        #define past(x) smoothstep(-fz,fz,x)
        if(helm&&lid>.5){
          vec3 n=hp/vec3(.272,.3,.345);float t,o=atan(abs(n.x),-n.z);   // o: 0 at the back of the head
          base=lidA;
          if(lid<1.5){                                             // Talon: raked claws from the visor back
            t=hp.z+hp.y*.75;
            base=mix(base,lidB,past(-t-.02));
            for(float i=0.;i<3.;i++)base=mix(base,i<.5?lidC:lidB,band(t-.035-i*.062,.022-i*.005)*past(hp.y+.06+i*.03));
          }else if(lid<2.5){                                       // Meridian: a pole-to-pole band and an equator
            base=mix(base,lidB,band(hp.x,.062));base=mix(base,lidC,band(abs(hp.x)-.083,.007));
            base=mix(base,lidB,past(-.085-hp.y));base=mix(base,lidC,band(hp.y+.07,.009));
          }else if(lid<3.5){                                       // Orebreaker: saw teeth around the brow
            t=hp.y-.02-.13*abs(fract(o*1.75)*2.-1.);
            base=mix(lidB,lidA,past(t));base=mix(base,lidC,band(t-.022,.010));
          }else if(lid<4.5){                                       // Compound: facets that shrink towards the brow
            vec2 u=vec2(o*2.9,hp.y*11.);vec2 r=vec2(1.,1.732),e=mod(u,r)-r*.5,f=mod(u-r*.5,r)-r*.5,m=dot(e,e)<dot(f,f)?e:f;m=abs(m);
            float hex=max(dot(m,vec2(.5,.866)),m.x),big=.50*(1.-smoothstep(-.32,.17,hp.z+hp.y*.35)),fh=fz*9.;
            base=mix(base,lidB,(1.-smoothstep(big-fh,big+fh,hex))*step(.03,big));
            base=mix(base,lidC,band(hp.z-.125-hp.y*.2,.008)*past(hp.y-.1));
          }else if(lid<5.5){                                       // Broadside: one half dark, one half light
            t=hp.x-.03-.12*hp.z;
            base=mix(lidA,lidB,past(t));base=mix(base,lidC,band(t,.020));
          }else{                                                   // Contrail: lines that close up towards the tail
            float w=.35+.65*smoothstep(-.36,.15,hp.z);
            t=(hp.y-.10)/w;
            for(float i=0.;i<4.;i++)base=mix(base,i<.5?lidC:lidB,band((t-i*.055)*w,.013*w)*step(hp.z,.12-i*.03));
            base=mix(base,lidB,past(-.13-hp.y));
          }
        }else if(mode>.5){
          base=first?coatA:coatB;
          if(tyre){}
          else if(helm){
            float t=mode<1.5?abs(vP.x)-.07:mode<2.5?vP.z*.9+(vP.y-1.865)*.7+.12:vP.y-1.985;
            base=mix(coatA,coatB,mode<1.5?band(t,.035):past(t));
            base=mix(base,coatC,mode<1.5?band(abs(vP.x)-.135,.008):band(t,.016));
          }else if(mode<1.5){                                      // twin stripes over the top, a sill line along the flanks
            float up=smoothstep(.35,.5,abs(vO.y)),x=abs(vP.x),side=1.-up,sill=vP.y-(.60+.05*vP.z);
            base=coatA;
            base=mix(base,coatB,up*band(x-.17,.095)*step(x,.5));
            base=mix(base,coatC,up*band(x-.30,.014));
            base=mix(base,coatB,side*past(-sill));
            base=mix(base,coatC,side*band(sill-.045,.013));
          }else if(mode<2.5){                                      // a raked split, broken into slashes
            float t=vP.z+.62*vP.y+.22*abs(vP.x)-.75;
            base=mix(coatB,coatA,past(t));
            base=mix(base,coatC,band(t+.05,.05));
            base=mix(base,coatB,band(t-.13,.045)+band(t-.29,.028)+band(t-.42,.014));
          }else{                                                   // bare weave, and trim tinted like a hot exhaust
            vec2 w=q*58.;float fine=1.-smoothstep(.25,.8,length(fwidth(w)));
            float over=mod(floor(w.x)+floor(w.y),2.),ply=mix(sin(fract(w.x)*3.1416),sin(fract(w.y)*3.1416),over);
            base=vec3(.013,.015,.018)*(1.+fine*1.7*(ply-.5))+vec3(.007)*over*fine;
            float t=vP.z*.5+vP.y*.9-.72,pd=min(vEdge.y-abs(vEdge.x),vEdge.w-abs(vEdge.z));
            vec3 tinted=mix(mix(coatC,vec3(.45,.16,.5),smoothstep(-.6,.5,vP.z)),vec3(.12,.3,.75),smoothstep(.4,1.9,vP.z));
            base=mix(base,first?tinted:coatC,band(t,.02));
            if(!first)base=mix(base,coatC*.7,1.-smoothstep(.012,.012+fz,pd));
          }
        }
        base=max(base,vec3(.004));
      }
      if(kind>3.5){
        vec3 ink=texture2D(marks,vMark).rgb;
        if(kind>4.5)ink=ink.grb;
        base=mix(base,vec3(.80,.77,.69),ink.r);
        base=mix(base,vec3(.012),ink.g);
        base=mix(base,team,ink.b);
        ink1=kind>4.5?.8*max(ink.r,ink.g):.82;kind=0.;
      }
      // Panel gaps and chipped edges, both from the distance to the panel border
      float d=min(vEdge.y-abs(vEdge.x),vEdge.w-abs(vEdge.z));
      float px=length(fwidth(vP));
      float chip=smoothstep(0.,.10,rub.r-.77+.30*exp(-max(d,0.)/.016))*paint;
      base=mix(base,vec3(.30,.29,.28),chip*.8);
      gloss=mix(gloss,.3,chip);metal=mix(metal,.6,chip*.7);
      float gap=(1.-smoothstep(.005,.005+max(px,.004),d))*paint*min(1.,.012/max(px,.004));
      base*=1.-.8*gap;
      // Ground dust low down and on upward faces, soot by the engines
      float low=tyre?.16:gloss>.95?0.:sat((.85-vP.y)*1.3);
      float film=low*(.25+.75*rub.g)+.10*max(0.,vO.y)*rub.g;
      if(kind<.5)base=mix(base,dust,sat(film)*(paint>.6?(.13+.24*sat(base.g*3.))*(mode>2.5?.3:1.):.36));
      float soot=tyre||gloss>.95?0.:smoothstep(-1.35,-2.15,vP.z)*(1.-smoothstep(1.25,1.75,vP.y))*(.35+.65*rub.g)*(1.-metal);
      base*=1.-.62*soot;
      if(paint>.6&&kind<.5){base*=.80+.30*rub.g;base*=1.-.34*smoothstep(.35,.95,streak);}
      gloss*=1.-(paint>.6?.35:.75)*sat(film+soot);
      if(gloss<.95&&paint<.6)gloss*=.72+.4*rub.b;
      N=normalize(N+vec3(0.,relief*.35,0.));
      // One hard sun, bounce from the lit ground, faint fill from Jupiter's side of the sky
      float s=max(0.,dot(N,sun)),near=tyre?.5:sat(vP.y*.9+.1);
      float open=mix(ao,1.,.35);
      vec3 fill=mix(ground*(.35+.65*near),high,N.y*.5+.5)*ao*ao
        +side*max(0.,dot(N,from))*ao;
      fill+=eye*max(0.,dot(N,E))*ao*(paint>.6?.7:1.);   // keeps the tail readable when the sun is ahead
      // The exhaust, as a bar of light between the engines, on whatever faces it
      vec3 J=tail+axle*clamp(dot(vW-tail,axle),-.6,.6)-vW;
      float far=dot(J,J);
      vec3 flare=burn*(max(0.,dot(N,J))/sqrt(far+.01)+.12)*open/(1.+2.6*far);
      fill+=flare;
      vec3 beam=key;
      if(wave>0.){ // caustics: they drift over the body and only creep with the road, or they would strobe at speed
        vec2 c=(vW.xz-at.xz)*2.1+at.xz*.1;
        float web=1.-abs(sin(c.x+time*.8+1.4*sin(c.y*.8-time*.5))+sin(c.y*1.2-time*.7+1.2*sin(c.x*.9+time*.6)))*.5;
        beam*=1.-.3*wave+wave*1.5*web*web*web;
      }
      vec3 light=beam*s*open+fill;
      // Clear coat: a second, smooth surface over the colour. It keeps its shine under light dust
      float coat=kind<.5&&gloss<.95?smoothstep(.55,.9,paint)*(1.-metal)*(1.-.7*sat(film*1.2+soot))*(1.-chip):0.;
      bool mirror=gloss>.95;
      float r=mirror?.0:mix(sat(1.05-gloss),.03,coat);
      vec3 R=reflect(-E,N);
      float NE=max(0.,dot(N,E)),edge=1.-NE,rim=edge;edge*=edge;edge*=edge*rim;
      vec3 env=vec3(0.);   // rubber, cloth and matt parts have nothing to mirror
      if(coat>.02||metal>.2||gloss>.45)env=around(R,r)*mix(near,1.,smoothstep(-.1,.2,R.y));
      vec3 f0=mirror?visor*.34+.02:mix(vec3(mix(.03*sat(gloss*2.),.13,coat)),base*1.25+.04,metal);
      vec3 F=f0+(1.-f0)*edge*mix(gloss*gloss*.35,.55,coat);
      float open2=mix(ao*ao,1.,mirror?.8:.25);
      vec3 hue=base/(max(base.r,max(base.g,base.b))+.02);         // the lacquer is tinted, so blue paint never reflects itself grey
      // Sun: a wide sheen from the base coat, and a hard glint from the lacquer
      float RS=max(0.,dot(R,sun)),face=step(0.,dot(N,sun));
      vec3 shine=key*face*open*(pow(RS,mix(7.,90.,gloss*gloss))*mix(.02,.5,gloss*gloss)*mix(mix(vec3(1.),hue,.5*coat)*(1.-coat*(.8-.4*sat(base.g*2.5))),base*1.6,metal)
        +pow(RS,130.)*coat*(.35+.65*sat(base.g*2.5))+pow(RS,900.)*(mirror?1.6:12.*coat+7.*metal*gloss*gloss));
      vec3 color=base*(1.-metal)*(1.-F)*light*mix(1.,.93,coat)+base*metal*light*.13+flare*.07;   // sheen of the flames on black rubber
      color+=(base*.7+.12)*rim*rim*rim*sat(N.y*1.4+.15)*ao*mix(1.,.45,coat)*mix(edgeA,edgeB,sat(dot(N,axle)*.8+.5));   // top edges stand off dark ground
      vec3 gleam=F*env*open2*(metal>.5?2.5:1.7)*mix(vec3(1.),hue,.62*coat)+shine;
      gleam*=1.-ink1;   // light numbers sit on satin vinyl, dark ones are matt ink on the lacquer: both stay legible in the glare
      if(kind>.5&&kind<1.5)color=base*(.75+.9*NE*NE);
      if(kind>1.5&&kind<2.5)color+=base*(.62+1.3*brake)+vec3(.5,.16,.1)*brake;
      if(kind>2.5&&kind<3.5)color=vec3(.012)+vRgb.r*vRgb.r*mix(mix(vec3(.55,.07,.01),vec3(1.25,.40,.07),heat),vec3(.8,1.3,1.7),boost)*(.35+.65*heat);
      // Hold paint just under the level where post.js would make it glow; lamps and jets may pass it
      float top=kind>.5?1.2:.76;
      color=min(color,top-.18*exp(-max(color-top+.18,0.)/.18));
      if(kind<.5||kind>3.5)color=1.-(1.-min(color,vec3(1.)))*exp(-gleam);   // reflections screen over the paint and may reach white
      gl_FragColor=vec4(color,fade);
      #include <colorspace_fragment>
      #include <fog_fragment>
    }`,
}
// The same vertices, slid down the sunbeam onto the road plane. Every fragment
// writes the depth of that plane, worked out from its pixel alone, so where
// triangles overlap the second one fails the LESS test and nothing darkens twice.
const castShader = {
  vertexShader: `
    uniform vec3 beam,at,up;
    flat varying vec3 vPlane;   // 1/w on the road = dot(vPlane, vec3(ndc.xy, 1))
    flat varying vec2 vRange;
    #include <fog_pars_vertex>
    ${pose}
    void main(){
      vec3 n=vec3(0.);
      vec3 p=posed(position,n),w=(modelMatrix*vec4(p,1.)).xyz;
      float h=max(0.,dot(w-at,up));
      // Not true to the sun: high parts slide out only a third as far, so the wing's
      // shadow stays joined to the body's and never trails behind as a loose shape
      w-=up*h+(beam/max(.3,dot(beam,up))-up)*max(0.,h-.68*max(0.,p.y-.75));
      vec4 mvPosition=viewMatrix*vec4(w,1.);
      gl_Position=projectionMatrix*mvPosition;
      vec3 N=mat3(viewMatrix)*up;
      float d=dot(N,(viewMatrix*vec4(at,1.)).xyz);
      vec2 k=N.xy/vec2(projectionMatrix[0][0],projectionMatrix[1][1]);
      vPlane=vec3(k,dot(k,projectionMatrix[2].xy)-N.z)/d;
      vRange=vec2(projectionMatrix[2][2],projectionMatrix[3][2]);
      #include <fog_vertex>
    }`,
  fragmentShader: `
    uniform vec2 size;
    uniform float dark,fade;
    flat varying vec3 vPlane;
    flat varying vec2 vRange;
    #include <fog_pars_fragment>
    void main(){
      float q=dot(vPlane,vec3(gl_FragCoord.xy/size*2.-1.,1.));
      gl_FragDepth=clamp(.5-.5*vRange.x+.5*vRange.y*q,0.,1.);
      float a=dark*fade;
      #ifdef USE_FOG
        a*=1.-smoothstep(fogNear,fogFar,vFogDepth);
      #endif
      gl_FragColor=vec4(.004,.004,.006,a);
    }`,
}
const jetShader = {
  vertexShader: `
    attribute vec4 data;
    uniform float reach,brake;
    varying vec4 vData;
    varying float vFace;
    #include <fog_pars_vertex>
    void main(){
      vData=data;
      vec3 p=position;
      if(data.x<1.5)p.z-=data.y*reach;
      vec4 mvPosition=modelViewMatrix*vec4(p,1.);
      vFace=abs(dot(normalize(mat3(modelViewMatrix)*vec3(data.zw,-.15)),normalize(mvPosition.xyz)));
      if(data.x>2.5)vFace=smoothstep(.1,.7,dot(normalize(mat3(modelViewMatrix)*vec3(0.,0.,1.)),normalize(-mvPosition.xyz)));   // headlamps shine forward only
      if(data.x>1.5){mvPosition.xy+=data.zw*data.y*(.6+.4*brake);mvPosition.z+=.25;}
      gl_Position=projectionMatrix*mvPosition;
      #include <fog_vertex>
    }`,
  fragmentShader: `
    uniform float power,boost,brake,time,lamp,fade;
    varying vec4 vData;
    varying float vFace;
    #include <fog_pars_fragment>
    void main(){
      vec3 c;
      if(vData.x>2.5){
        float r=max(0.,1.-length(vData.zw));
        c=vec3(.75,.9,1.)*(r*r*r*.32+pow(r,14.)*.7)*lamp*vFace;
      }else if(vData.x>1.5){
        float r=max(0.,1.-length(vData.zw));
        c=vec3(1.,.09,.03)*r*r*(.15+.45*brake);
      }else{
        float s=vData.y,core=vData.x;
        float diamond=.72+.28*cos(s*30.-1.2);
        c=mix(vec3(.10,.42,1.),vec3(.75,1.05,1.25),max(core,.35*boost))
          *pow(vFace,mix(1.6,2.6,core))*pow(1.-s,1.4)*smoothstep(0.,mix(.06,.2,core),s)
          *mix(.42,.95*boost+.04,core)*diamond*power;
        c+=vec3(1.,.30,.05)*exp(-s*9.)*.3*power*(1.-boost)*vFace*smoothstep(0.,.1,s);
      }
      c*=fade*fade*fade;                                        // flames are far brighter than white: they must dim faster to go with the kart
      #ifdef USE_FOG
        c*=1.-smoothstep(fogNear,fogFar,vFogDepth);
      #endif
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`,
}
// Shadows fall from a steeper sun, so a raised wing never lands clear of the kart
const BEAM = V(-0.42, 0.9, 0.25).normalize()
const rockLight = new T.Color(0.24, 0.215, 0.19),
  m3 = new T.Vector3()
const m1 = new T.Matrix4(),
  m2 = new T.Matrix4(),
  euler = new T.Euler(),
  quat = new T.Quaternion(),
  one = V(1, 1, 1)
// Rotation about a fixed point
const about = (out, p, x, y, z) =>
  out
    .makeRotationFromEuler(euler.set(x, y, z, 'YXZ'))
    .setPosition(0, 0, 0)
    .multiply(m2.makeTranslation(-p.x, -p.y, -p.z))
    .premultiply(m2.makeTranslation(p.x, p.y, p.z))
const HIP = V(0, 0.8, -0.05),
  NECK = V(0, 1.58, -0.2),
  COLUMN = V(0, 1.2, 0.58),
  tilt = new T.Matrix4().makeRotationX(-0.42),
  untilt = tilt.clone().invert()

// ---- Light by course ----
// key: the sun, high: open sky from above, bounce: ground from below, side+from: the big second source (Jupiter, lava),
// zenith and line: what glossy paint reflects, edge: rim, left and right of the kart, eye: fill from the camera,
// veil: what hangs in the reflected sky, wave: caustics, shade: strength of the cast shadow. A row lists only what differs from the studio light.
const studio = {
  sun: [-0.7, 0.62, 0.42],
  key: [1.75, 1.62, 1.46],
  high: [0.17, 0.19, 0.24],
  side: [0.2, 0.155, 0.12],
  from: [0.2, 0.25, -1],
  zenith: [0.035, 0.045, 0.07],
  line: [0.42, 0.36, 0.3],
  edge: [
    [1.1, 1, 0.92],
    [1.1, 1, 0.92],
  ],
  eye: [0.2, 0.19, 0.18],
  veil: [0.17, 0.19, 0.25],
  wave: 0,
  shade: 1,
}
const worlds = [
  {
    key: [1.9, 1.52, 1.18],
    high: [0.17, 0.14, 0.16],
    bounce: [0.62, 0.25, 0.08],
    line: [0.62, 0.33, 0.16],
    edge: [
      [1.4, 0.85, 0.5],
      [1.4, 0.85, 0.5],
    ],
    eye: [0.23, 0.175, 0.13],
    veil: [0.34, 0.17, 0.1],
  },
  {
    key: [1.58, 1.66, 1.74],
    high: [0.17, 0.27, 0.42],
    bounce: [0.34, 0.52, 0.68],
    side: [0.17, 0.17, 0.18],
    zenith: [0.05, 0.1, 0.16],
    line: [0.42, 0.58, 0.74],
    edge: [
      [0.85, 1.15, 1.5],
      [0.85, 1.15, 1.5],
    ],
    eye: [0.16, 0.2, 0.25],
    veil: [0.22, 0.36, 0.52],
  },
  {
    key: [1.52, 1.52, 1.5],
    high: [0.07, 0.26, 0.25],
    bounce: [0.18, 0.22, 0.26],
    zenith: [0.03, 0.17, 0.15],
    line: [0.2, 0.52, 0.48],
    edge: [
      [0.4, 2.9, 2.3],
      [2.2, 0.8, 3.6],
    ],
    eye: [0.16, 0.2, 0.2],
    veil: [0.1, 0.85, 0.62],
  },
  {
    sun: [-0.86, 0.3, 0.41],
    key: [2.05, 1.24, 1.18],
    high: [0.1, 0.17, 0.44],
    bounce: [0.18, 0.17, 0.3],
    side: [0.09, 0.13, 0.32],
    line: [0.6, 0.32, 0.42],
    edge: [
      [1.9, 0.95, 1.1],
      [0.6, 0.85, 2.0],
    ],
    eye: [0.17, 0.16, 0.23],
    veil: [0.36, 0.2, 0.42],
  },
  {
    sun: [-0.25, 0.95, 0.15],
    key: [0.62, 1.42, 1.4],
    high: [0.06, 0.26, 0.3],
    bounce: [0.03, 0.12, 0.14],
    side: [0.03, 0.14, 0.17],
    zenith: [0.04, 0.19, 0.22],
    line: [0.07, 0.34, 0.37],
    edge: [
      [0.35, 1.4, 1.4],
      [0.35, 1.4, 1.4],
    ],
    eye: [0.1, 0.2, 0.21],
    veil: [0.16, 0.85, 0.92],
    wave: 0.9,
    shade: 0.55,
  },
  {
    key: [1.75, 1.6, 1.4],
    high: [0.085, 0.115, 0.2],
    bounce: [0.42, 0.14, 0.04],
    side: [2.0, 0.76, 0.24],
    zenith: [0.02, 0.025, 0.045],
    line: [0.36, 0.15, 0.06],
    edge: [
      [0.42, 0.45, 0.62],
      [0.42, 0.45, 0.62],
    ],
    eye: [0.125, 0.135, 0.175],
    veil: [0.1, 0.045, 0.03],
    shade: 0.3,
  },
  {
    sun: [-0.74, 0.6, -0.12],
    key: [2.0, 1.82, 1.62],
    high: [0.08, 0.085, 0.12],
    bounce: [0.24, 0.17, 0.12],
    side: [0.8, 0.5, 0.27],
    from: [0.21, 0.12, -0.98],
    line: [0.55, 0.38, 0.24],
    edge: [
      [1.3, 1.0, 0.75],
      [1.3, 1.0, 0.75],
    ],
    eye: [0.21, 0.18, 0.155],
    veil: [0.17, 0.13, 0.1],
  },
]
// Small moons, by surface. The ground comes from the family that paints their terrain.
const minor = [
  { key: [1.82, 1.57, 1.32], line: [0.5, 0.34, 0.22] },
  { key: [1.65, 1.66, 1.66], high: [0.18, 0.23, 0.31], line: [0.42, 0.47, 0.54] },
  {
    high: [0.12, 0.22, 0.24],
    edge: [
      [0.7, 1.6, 1.4],
      [1.4, 0.9, 1.7],
    ],
  },
  { key: [1.85, 1.45, 1.32], high: [0.14, 0.17, 0.29], line: [0.47, 0.34, 0.33] },
]
function lightOf(c) {
  if (!c) return studio
  if (c.id < 7) return { ...studio, ...worlds[c.id], ...c.data.light }
  if (c.data.light) return { ...studio, ...c.data.light }
  const q = new T.Color(family(c.id)?.base ?? 0x808080)
  // The same hue at even brightness tints whatever the ground would light: skyline, rim and fill
  const m = q.r * 0.3 + q.g * 0.6 + q.b * 0.1,
    hue = [q.r, q.g, q.b].map((x) => clamp(x / m, 0.4, 2.2)),
    tint = (a, k) => a.map((x, i) => x * lerp(1, hue[i], k))
  const row = { ...studio, ...minor[c.surface] }
  return {
    ...row,
    bounce: [q.r, q.g, q.b].map((x) => 0.07 + 1.1 * x),
    line: tint(row.line, 0.6),
    edge: row.edge.map((e) => tint(e, 0.7)),
    eye: tint(row.eye, 0.45),
    high: tint(row.high, 0.25),
  }
}
// Lava tube: [metres, lava on the left, on the right, open sky], after FLOW and TRENCH in bonus.js
const TUBE = [
  [0, 0, 1, 0],
  [46, 0, 1, 0],
  [62, 0, 0.15, 0.3],
  [76, 0, 0, 1],
  [166, 0, 0, 1],
  [180, 0, 0.1, 0.3],
  [200, 0, 1, 0],
  [350, 0, 1, 0],
  [372, 1, 0.8, 0],
  [540, 0.9, 0.75, 0],
  [572, 0.4, 0.4, 0],
  [630, 0.4, 0.4, 0],
  [655, 0.9, 0, 0],
  [895, 0.9, 0, 0],
  [930, 1, 0, 0],
  [1045, 1, 0, 0],
  [1072, 0, 1, 0],
]
const SHAFTS = [
  [232, 1, 8.5],
  [440, 2, 8],
  [1112, -1, 9.5],
] // sun patches under the skylights: s, side, radius
const ease = (a, b, x) => {
  x = clamp((x - a) / (b - a))
  return x * x * (3 - 2 * x)
}
function tube(s, len, out) {
  let i = TUBE.length - 1
  while (TUBE[i][0] > s) i--
  const a = TUBE[i],
    b = TUBE[i + 1] ?? [len, ...TUBE[0].slice(1)],
    k = ease(a[0], b[0], s)
  for (let j = 0; j < 3; j++) out[j] = lerp(a[j + 1], b[j + 1], k)
}

// Where a driver looks, as a turn of the head: at a kart alongside, now and then back at one close behind.
// Every kart in a scene keeps a place in scene.userData.pack, so nobody has to be told about the others.
function glance(pack, me, t, right) {
  let best = 30,
    yaw = 0
  for (const o of pack) {
    if (o === me || !o.root.visible || !o.shade.visible) continue // a ghost has no shadow and is not worth a look
    const dx = o.root.position.x - me.root.position.x,
      dz = o.root.position.z - me.root.position.z
    if (dx * dx + dz * dz > 144) continue
    const x = dx * right.x + dz * right.z,
      z = dz * right.x - dx * right.z,
      back = z < -3.4
    if (abs(x) > (back ? 3.6 : 6) || z > 4 || (back && (t * 0.31 + me.id * 0.37) % 1 > 0.2)) continue
    const d = abs(x) + (back ? 6 : abs(z))
    if (d > best) continue
    best = d
    yaw = clamp(Math.atan2(x, z), -1.15, 1.15) * (back ? 1 : 0.8)
  }
  return yaw
}

// {empty:true} leaves the driver out, for the podium
export function makeKart(parent, id = 0, { empty = false } = {}) {
  const { marks, wear, shade: foot } = maps || paintMaps(),
    { g, cast, jets } = model(id)
  const root = group(parent),
    body = group(root)
  // Take dust and bounce colour from the course, through its fog
  const sky = (parent.fog?.color ?? new T.Color(0x71372f)).clone()
  sky.multiplyScalar(0.22 / Math.max(0.02, sky.r * 0.3 + sky.g * 0.6 + sky.b * 0.1))
  const course = parent.userData.course,
    lit = lightOf(course),
    vec = (a) => ({ value: V(...a) })
  const ground = lit.bounce ? new T.Color(...lit.bounce) : new T.Color(0.24, 0.215, 0.19).lerp(sky, 0.3),
    dust = new T.Color(0x8a745a).lerp(sky, 0.3)
  const bones = Array.from({ length: 7 }, () => new T.Matrix4())
  const own = {
    bones: { value: bones },
    travel: { value: new T.Vector4() },
    beam: { value: BEAM },
    ground: { value: ground },
    dust: { value: dust },
    team: { value: new T.Color(kits[id].a) },
    marks: { value: marks },
    wear: { value: wear },
    brake: { value: 0 },
    heat: { value: 0 },
    boost: { value: 0 },
    at: { value: V() },
    up: { value: V(0, 1, 0) },
    dark: { value: 0.6 },
    size: { value: new T.Vector2(1, 1) },
    reach: { value: 0.4 },
    power: { value: 0 },
    time: { value: 0 },
    sun: vec(lit.sun),
    key: vec(lit.key),
    high: vec(lit.high),
    side: vec(lit.side),
    from: vec(lit.from),
    zenith: vec(lit.zenith),
    line: vec(lit.line),
    edgeA: vec(lit.edge[0]),
    edgeB: vec(lit.edge[1]),
    eye: vec(lit.eye),
    veil: vec(lit.veil),
    jove: vec(lit.from.map((x, i) => (i === 1 ? x * 0.5 : x))),
    visor: { value: new T.Color(kits[id].visor) },
    mode: { value: 0 },
    wasA: { value: new T.Color(kits[id].a) },
    wasB: { value: new T.Color(kits[id].b) },
    coatA: { value: new T.Color() },
    coatB: { value: new T.Color() },
    coatC: { value: new T.Color() },
    lid: { value: 0 },
    lidA: { value: new T.Color() },
    lidB: { value: new T.Color() },
    lidC: { value: new T.Color() },
    spin: { value: 0 },
    lamp: { value: 0 },
    fade: { value: 1 },
    empty: { value: empty ? 1 : 0 },
    wave: { value: lit.wave },
    tail: { value: V() },
    axle: { value: V(1, 0, 0) },
    burn: { value: V() },
  }
  const iceLight = [1, 2].includes(course?.id) ? parent.userData.iceLight : null
  if (iceLight) own.sun.value.set(...iceLight.sun)
  own.sun.value.normalize()
  own.from.value.normalize()
  own.jove.value.normalize()
  const make = (shader, o) => {
    const m = new T.ShaderMaterial({ ...shader, fog: true, ...o })
    m.uniforms = { ...T.UniformsUtils.clone(T.UniformsLib.fog), ...own }
    return m
  }
  const mesh = new T.Mesh(g, make(bodyShader))
  const sunShadow = new T.Mesh(
    cast,
    make(castShader, { transparent: true, depthFunc: T.LessDepth, side: T.DoubleSide })
  )
  const jet = new T.Mesh(
    jets,
    make(jetShader, {
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      blending: T.AdditiveBlending,
    })
  )
  sunShadow.onBeforeRender = (gl) => gl.getDrawingBufferSize(own.size.value)
  sunShadow.renderOrder = -1
  jet.renderOrder = 1
  // Before a see-through kart is painted, its shape goes into the depth buffer alone: one sees through the kart, never into it.
  // The transparent flag only picks the draw list, so nothing is compiled when a kart starts to fade.
  const mask = new T.Mesh(
    g,
    make(
      { vertexShader: bodyShader.vertexShader, fragmentShader: 'void main(){gl_FragColor=vec4(0.);}' },
      {
        transparent: true,
        colorWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: 1,
        polygonOffsetUnits: 2,
      }
    )
  )
  mask.renderOrder = 0.4
  let warm = 3
  body.add(mesh, sunShadow, jet, mask)
  const shade = shadow(parent, 4.3, 5.9, 0.92)
  shade.material.map = foot
  shade.material.color.set(0x030304)
  shade.renderOrder = -2
  const at = own.at.value,
    up = own.up.value,
    travel = own.travel.value,
    fwd = V(),
    right = V()
  let last,
    was = 0,
    push = 0,
    turn = 0,
    stop = 0,
    where,
    day = 1,
    look = 0
  const pack = (parent.userData.pack ??= []),
    me = { root, id, shade }
  pack.push(me)
  const flow = [0, 0, 0]
  // What changes along the lap: ramps under the shadow, and in the lava tube which side the lava is on
  function place() {
    const { x, z } = root.position
    let q = course.project(x, z, where)
    if (q.d > 14) q = course.project(x, z)
    where = q.s
    const L = course.len,
      s = ((q.s % L) + L) % L
    for (const j of course.jumps) {
      const d = s - j.s - L * Math.round((s - j.s) / L)
      if (d < -9.4 || d > 0 || abs(q.side - j.x) > 3) continue
      // Wheels at 2.4 m either way; the ramp climbs .15 per metre over its last seven
      const h = (d) => Math.max(0, 7 + d) * 0.15,
        back = h(d - 2.4),
        front = h(d + 2.4)
      shade.position.y += (back + front) / 2 + 0.08
      up.addScaledVector(fwd.set(Math.sin(q.a), 0, -Math.cos(q.a)), -(front - back) / 4.8).normalize()
    }
    if (iceLight) {
      const shade = iceLight.cover(x, root.position.y + 1, z)
      own.key.value.set(...lit.key).multiplyScalar(1 - 0.76 * shade)
      own.dark.value *= 1 - 0.64 * shade
    }
    if (course.id !== 5) return
    tube(s, L, flow)
    const [l, r] = flow,
      sum = Math.max(l, r) + 0.35 * Math.min(l, r)
    day = flow[2]
    for (const [a, o, R] of SHAFTS)
      day = Math.max(day, 1 - ease(R - 1.5, R + 1.5, Math.hypot(s - a, q.side - o)))
    own.key.value.set(...lit.key).multiplyScalar(day)
    own.high.value.set(...lit.high).lerp(m3.set(...studio.high), day)
    const flick = 1 + 0.05 * sin(last * 5.1) + 0.04 * sin(last * 8.3 + 1)
    own.side.value.set(...lit.side).multiplyScalar(sum * flick)
    own.from.value.set(Math.cos(q.a) * (r - l), -0.32, Math.sin(q.a) * (r - l)).normalize()
    own.jove.value.copy(own.from.value).setY(0.12).normalize()
    ground
      .setRGB(...lit.bounce)
      .multiplyScalar(0.45 + 0.55 * sum)
      .lerp(rockLight, day * 0.8)
  }
  function animate(t, steer, roll, speed, boost, air, title = false, spring = 0, strike = 0) {
    const dt = clamp(t - (last ?? t), 0, 0.1)
    last = t
    if (dt > 0) {
      // acceleration in m/s2, for squat, dive and the brake lamps
      const a = clamp(((speed - was) * 40) / dt, -34, 30)
      was = speed
      push += (a - push) * Math.min(1, dt * 9)
      stop += ((push < -15 || speed < -0.02 ? 1 : 0) - stop) * Math.min(1, dt * 22)
      turn += (steer - turn) * Math.min(1, dt * 7)
    } else if (title) turn = steer
    const v = abs(speed)
    body.position.y = 0.007 * sin(t * 17) * v + spring
    body.rotation.z = -steer * 0.075
    body.rotation.x = (boost ? -0.03 : 0) - push * 0.0011
    body.updateMatrix()
    // Torso and head lean into the bend against the roll; the eyes lead the wheel
    if (!title)
      look +=
        (glance(pack, me, t, right.set(1, 0, 0).applyQuaternion(root.quaternion)) - look) *
        Math.min(1, dt * 6)
    about(
      bones[0],
      HIP,
      -push * 0.0026 + 0.13 * abs(strike),
      look * 0.12,
      turn * 0.125 + 0.004 * sin(t * 23) * v + 0.23 * strike
    )
    bones[1]
      .copy(tilt)
      .multiply(m1.makeRotationZ(-steer * 0.95))
      .multiply(untilt)
      .setPosition(0, 0, 0)
    bones[1]
      .multiply(m2.makeTranslation(-COLUMN.x, -COLUMN.y, -COLUMN.z))
      .premultiply(m2.makeTranslation(COLUMN.x, COLUMN.y, COLUMN.z))
    about(
      bones[2],
      NECK,
      -push * 0.0025 + 0.006 * sin(t * 19) * v + 0.09 * abs(strike),
      title ? 0.2 + 0.05 * sin(t * 1.1) : clamp(steer * 0.36 + look, -1.2, 1.2),
      turn * 0.13 + 0.14 * strike
    ).premultiply(bones[0])
    m1.copy(body.matrix).invert()
    hubs.forEach(([side, z], k) => {
      const front = z > 0,
        rest = front ? 0.55 : 0.59
      const y = rest - air * 0.12 + 0.013 * sin(t * (27 + k * 3) + k * 2) * v * (1 - air)
      quat.setFromEuler(
        euler.set(roll / (front ? 1 : 1.09), front ? steer * 0.41 : 0, -side * air * 0.1, 'YXZ')
      )
      const hub = bones[3 + k].compose(fwd.set(side * 1.31, y, z), quat, one).premultiply(m1).elements
      travel.setComponent(k, hub[13] - 0.55)
    })
    own.brake.value = stop
    own.dark.value =
      (0.64 * lerp(lit.shade, 1, course?.id === 5 ? day : 0)) /
      (1 + 0.45 * Math.max(0, root.position.y - shade.position.y + (title ? 0 : 0.078)))
    const fire = boost ? 1 : clamp(v * 0.62 + (push > 2 ? 0.3 : 0))
    own.heat.value = title ? 0.35 : lerp(0.18, boost ? 1 : 0.75, fire)
    own.boost.value += ((boost ? 1 : 0) - own.boost.value) * (title ? 1 : Math.min(1, dt * 14))
    own.time.value = t
    own.spin.value = clamp(v * 2.2 - 0.4)
    own.lamp.value = title === true ? 0 : 1
    own.power.value = title ? 0 : (boost ? 0.62 : 0.5 * fire) * (0.92 + 0.08 * sin(t * 71))
    own.reach.value = (boost ? 1.15 : 0.22 + 0.55 * fire) * (0.93 + 0.07 * sin(t * 69 + id))
    // Shade follows the heading; its normal is the road's
    if (mesh.material.uniforms.fade === own.fade) {
      // a ghost has a finish of its own
      const thin = own.fade.value < 0.995
      mesh.material.transparent = thin
      mesh.renderOrder = thin ? 0.5 : 0
      mask.visible = thin || warm-- > 0
    }
    shade.material.color.set(0x030304)
    if (!title) shade.material.opacity *= own.fade.value // view.js sets it afresh every frame
    up.set(0, 0, 1).applyQuaternion(shade.quaternion)
    if (course && !title) place()
    fwd.set(0, 0, -1).applyQuaternion(root.quaternion)
    fwd.addScaledVector(up, -fwd.dot(up)).normalize()
    right.crossVectors(fwd, up)
    shade.quaternion.setFromRotationMatrix(m1.makeBasis(right, fwd, up))
    at.copy(shade.position)
    own.axle.value.set(1, 0, 0).applyQuaternion(root.quaternion)
    own.tail.value.set(0, 0.8, -2.55).applyQuaternion(root.quaternion).add(root.position)
    const b = own.boost.value,
      p = own.power.value * (1 + 3.6 * b)
    own.burn.value.set(lerp(1.5, 0.35, b) * p, lerp(0.55, 1.25, b) * p, lerp(0.12, 2.0, b) * p)
  }
  return { root, shade, sunShadow, animate, body, paint: painter(own, dress[id]), uniforms: own } // uniforms.fade: 1 solid, 0 gone, with its shadow and flames
}
