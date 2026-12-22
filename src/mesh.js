// Display-list builder. Vertices are transformed and lit once in model space.
// Only articulated parts get separate draw calls. All colors below are sRGB.
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

export const PI = Math.PI,
  TAU = PI * 2
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
export const lerp = (a, b, t) => a + (b - a) * t
export function random(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
}
// Scene builders yield between batches on the title. Other callers
// need the same geometry immediately, including all unfinished batches.
export function finishBuild(work) {
  let step
  do step = work.next()
  while (!step.done)
  return step.value
}
export function group(parent, x = 0, y = 0, z = 0) {
  const g = new T.Group()
  parent.add(g)
  g.position.set(x, y, z)
  return g
}
const solid = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide })
const light = new T.Vector3(-0.52, 0.85, 0.48).normalize()
const glint = new T.Vector3(-0.45, 0.7, 0.67).normalize()
const v = new T.Vector3(),
  n = new T.Vector3(),
  color = new T.Color()
const parts = new Map()
function primitive(key, init) {
  if (!parts.has(key)) parts.set(key, init())
  return parts.get(key)
}

// ---- boulders ---------------------------------------------------------------------------------------
// Rocks are what a driver sees most of, so they are drawn by hand: rings of corners from the buried foot up to a flat top.
// The paint is in the corners. A broken edge catches the sun, the side falls off towards the ground, and the foot
// goes into cold shade. Everything stays inside the unit ball that the old lumps filled.
const place = (p) => {
  const h = Math.sin(p[0] * 12.9898 + p[2] * 78.233 + p[1] * 3.7) * 43758.5453
  return h - Math.floor(h)
}
const EDGE = [2.1, 1.86, 1.42],
  TOP = [1.62, 1.5, 1.24],
  SIDE = [1.12, 1.04, 1],
  LOW = [0.44, 0.41, 0.58],
  FOOT = [0.2, 0.2, 0.34]
function stone(...blocks) {
  const xyz = [],
    nrm = [],
    tone = [],
    a = new T.Vector3(),
    b = new T.Vector3(),
    c = new T.Vector3()
  const tri = (p, q, r, ...t) => {
    // counter-clockwise from outside
    a.set(...p)
    b.set(...q).sub(a)
    c.set(...r).sub(a)
    b.cross(c).normalize()
    for (const v of [p, q, r]) xyz.push(...v)
    for (let i = 0; i < 3; i++) {
      nrm.push(b.x, b.y, b.z)
      tone.push(...t[i])
    }
  }
  // rings: [height, tilt along x, tilt along z, shift x, shift z, corner radii...] from the foot to the top
  for (const { turn = 0, rings } of blocks) {
    const R = rings.map(([y, u, w, sx, sz, ...r]) =>
      r.map((q, i) => {
        const f = turn + (TAU * (i + (i % 2) * 0.16)) / r.length,
          x = Math.sin(f) * q,
          z = Math.cos(f) * q
        return [x + sx, y + x * u + z * w, z + sz]
      })
    )
    const last = R.length - 1
    for (let j = 0; j < last; j++) {
      const lo = R[j],
        hi = R[j + 1],
        n = lo.length,
        rim = j === last - 1 && last > 1,
        under = j === 0
      const l = rim ? SIDE : under ? FOOT : LOW,
        h = rim ? EDGE : j === last - 2 ? EDGE : SIDE
      if (hi.length === n)
        for (let i = 0; i < n; i++) {
          const k = (i + 1) % n
          tri(lo[i], lo[k], hi[k], l, l, h)
          tri(lo[i], hi[k], hi[i], l, h, h)
        }
      else {
        // fewer corners above: every upper corner takes its share of the lower edge
        const m = hi.length,
          up = (i) => Math.floor((i * m) / n) % m
        for (let i = 0; i < n; i++) {
          const k = (i + 1) % n,
            o = up(i),
            q = up(k)
          tri(lo[i], lo[k], hi[q], l, l, h)
          if (o !== q) tri(lo[i], hi[q], hi[o], l, h, h)
        }
      }
    }
    const t = R[last]
    for (let i = 2; i < t.length; i++) tri(t[0], t[i - 1], t[i], TOP, EDGE, TOP)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(nrm, 3))
  g.tone = tone
  return g
}
const STONES = [
  [
    // small: a broken slab and a wedge, 10 triangles
    stone({
      rings: [
        [-0.5, 0, 0, 0, 0, 0.86, 0.98, 0.8, 0.94],
        [0.62, 0.2, -0.12, 0.05, 0, 0.7, 0.62, 0.74, 0.6],
      ],
    }),
    stone({
      turn: 0.4,
      rings: [
        [-0.5, 0, 0, 0, 0, 0.95, 0.8, 0.97, 0.84],
        [0.55, -0.42, 0.1, -0.1, 0.06, 0.62, 0.72, 0.5, 0.66],
      ],
    }),
  ],
  [
    // middle: anvil, block, fang, table
    stone({
      rings: [
        [-0.3, 0, 0, 0, 0, 0.72, 0.66, 0.78, 0.62, 0.74],
        [0.36, 0.1, -0.06, 0, 0, 0.98, 0.9, 0.99, 0.86, 0.95],
        [0.86, 0.16, -0.1, 0.05, 0, 0.56, 0.62, 0.5],
      ],
    }),
    stone({
      turn: 0.7,
      rings: [
        [-0.3, 0, 0, 0, 0, 0.9, 0.84, 0.93, 0.8, 0.9],
        [0.55, -0.22, 0.08, 0, 0, 0.88, 0.8, 0.86, 0.74, 0.84],
        [0.78, -0.24, 0.1, -0.05, 0.03, 0.58, 0.62, 0.56],
      ],
    }),
    stone({
      turn: 0.2,
      rings: [
        [-0.3, 0, 0, 0, 0, 0.97, 0.8, 0.92, 0.84, 0.98],
        [0.42, 0.24, 0.1, 0.12, 0.02, 0.7, 0.62, 0.72, 0.58, 0.66],
        [0.94, 0.3, 0.1, 0.26, 0.05, 0.24, 0.36, 0.28],
      ],
    }),
    stone({
      turn: 1.1,
      rings: [
        [-0.3, 0, 0, 0, 0, 0.84, 0.78, 0.88, 0.8, 0.86],
        [0.2, 0.05, 0.1, 0, 0, 0.99, 0.93, 1, 0.9, 0.97],
        [0.56, 0.08, 0.12, 0.04, -0.02, 0.76, 0.7, 0.78],
      ],
    }),
  ],
  [
    // large: the same family with a second block leaning on it, or a ledge half way up
    stone(
      {
        rings: [
          [-0.3, 0, 0, -0.14, 0, 0.72, 0.64, 0.76, 0.62, 0.7],
          [0.4, 0.1, -0.06, -0.12, 0, 0.86, 0.8, 0.87, 0.76, 0.84],
          [0.92, 0.14, -0.1, -0.08, 0, 0.5, 0.56, 0.46],
        ],
      },
      {
        turn: 0.9,
        rings: [
          [-0.3, 0, 0, 0.56, 0.3, 0.42, 0.4, 0.4, 0.42],
          [0.34, -0.5, 0.1, 0.5, 0.26, 0.36, 0.4, 0.3, 0.38],
        ],
      }
    ),
    stone({
      turn: 0.5,
      rings: [
        [-0.3, 0, 0, 0, 0, 0.9, 0.97, 0.86, 0.98, 0.88],
        [0.24, 0.06, 0.03, 0, 0, 0.94, 0.99, 0.9, 0.96, 0.9],
        [0.3, 0.06, 0.03, 0.1, 0.03, 0.66, 0.62, 0.7, 0.6, 0.66],
        [0.95, 0.1, -0.08, 0.14, 0.02, 0.52, 0.58, 0.5],
      ],
    }),
    stone(
      {
        turn: 0.2,
        rings: [
          [-0.3, 0, 0, 0.1, 0, 0.8, 0.7, 0.78, 0.74, 0.8],
          [0.34, 0.2, 0.08, 0.2, 0.02, 0.7, 0.62, 0.7, 0.58, 0.66],
          [1, 0.26, 0.1, 0.3, 0.05, 0.3, 0.4, 0.32],
        ],
      },
      {
        turn: 0.3,
        rings: [
          [-0.3, 0, 0, -0.52, 0.12, 0.46, 0.44, 0.48, 0.42],
          [0.3, 0.34, -0.1, -0.5, 0.1, 0.4, 0.38, 0.42, 0.36],
        ],
      }
    ),
  ],
]
const identity = new T.Matrix4()
function frame(p, r, s) {
  return new T.Matrix4().compose(
    new T.Vector3(...p),
    new T.Quaternion().setFromEuler(new T.Euler(...r, 'YXZ')),
    new T.Vector3(...s)
  )
}
export class Batch {
  constructor() {
    this.xyz = []
    this.rgb = []
    this.index = []
    this.base = identity
  }
  at(p, r, fn, s = [1, 1, 1]) {
    const old = this.base
    this.base = old.clone().multiply(frame(p, r, s))
    fn(this)
    this.base = old
  }
  // Remember which triangles fn draws, so that they can be taken away later (see launch.js)
  mark(on, fn) {
    const i = this.index.length
    fn()
    if (on) (this.marked ||= []).push([i, this.index.length])
  }
  paint(c, shine = 0) {
    color.set(c)
    if (shine === -1) {
      this.rgb.push(color.r, color.g, color.b)
      return
    }
    const d = n.dot(light),
      h = clamp(d * 0.68 + 0.48)
    const spec = shine * Math.pow(Math.max(0, n.dot(glint)), 22)
    const bounce = Math.max(0, -n.y) * 0.07
    this.rgb.push(
      color.r * (0.26 + 0.9 * h) + spec + 0.001 + bounce * 0.22,
      color.g * (0.3 + 0.81 * h) + spec + 0.001,
      color.b * (0.49 + 0.51 * h) + spec + 0.004 + bounce * 0.22
    )
  }
  add(geo, c, p, s, r = [0, 0, 0], shine = 0) {
    const mat = this.base.clone().multiply(frame(p, r, s))
    const norm = new T.Matrix3().getNormalMatrix(mat)
    const offset = this.xyz.length / 3
    const { position, normal } = geo.attributes
    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i).applyMatrix4(mat)
      n.fromBufferAttribute(normal, i).applyNormalMatrix(norm)
      this.xyz.push(v.x, v.y, v.z)
      this.paint(c, shine)
    }
    const ix = geo.index?.array
    for (let i = 0; i < (ix?.length ?? position.count); i++) this.index.push(offset + (ix ? ix[i] : i))
  }
  box(c, p, s, r, bevel = 0, shine = 0) {
    if (bevel) this.add(new RoundedBoxGeometry(...s, 1, bevel), c, p, [1, 1, 1], r, shine)
    else
      this.add(
        primitive('box', () => new T.BoxGeometry()),
        c,
        p,
        s,
        r,
        shine
      )
  }
  ball(c, p, s, r, shine = 0.08, k = 12) {
    this.add(
      primitive('s' + k, () => new T.SphereGeometry(1, k, Math.ceil(k * 0.66))),
      c,
      p,
      s,
      r,
      shine
    )
  }
  tube(c, p, top, bottom, h, r, k = 12, shine = 0) {
    const max = Math.max(top, bottom),
      a = top / max,
      b = bottom / max
    this.add(
      primitive('t' + [a, b, k], () => new T.CylinderGeometry(a, b, 1, k)),
      c,
      p,
      [max, h, max],
      r,
      shine
    )
  }
  ring(c, p, rad, width, r, k = 20, shine = 0.12) {
    this.add(
      primitive('r' + [width / rad, k], () => new T.TorusGeometry(1, width / rad, 6, k)),
      c,
      p,
      [rad, rad, rad],
      r,
      shine
    )
  }
  // A boulder with a top, a side and a foot. Its place picks the shape, so nobody has to throw dice for it.
  // c: its colour. s: half sizes. Turned about Y as asked, but tipped over only a little: the top stays the top.
  rock(c, p, s, r = [0, 0, 0]) {
    const h = place(p),
      big = Math.max(...s),
      list = STONES[big < 1.05 ? 0 : big < 2.9 ? 1 : 2],
      i = this.rgb.length
    const shape = list[Math.floor(h * list.length)],
      v = 0.9 + 0.2 * ((h * 7.31) % 1)
    this.add(shape, c, p, s, [r[0] * 0.36, r[1], r[2] * 0.36])
    for (let k = 0; k < shape.tone.length; k++) this.rgb[i + k] *= shape.tone[k] * v
  }
  // Explicit polygons for the course, decals and hand-shaped silhouettes.
  face(c, a, b, d, e, lit = false) {
    const i = this.xyz.length / 3
    if (lit)
      n.crossVectors(
        new T.Vector3(...b).sub(new T.Vector3(...a)),
        new T.Vector3(...d).sub(new T.Vector3(...a))
      )
        .normalize()
        .transformDirection(this.base)
    for (const p of e ? [a, b, d, e] : [a, b, d]) {
      v.set(...p).applyMatrix4(this.base)
      this.xyz.push(v.x, v.y, v.z)
      this.paint(c, lit ? 0 : -1)
    }
    this.index.push(i, i + 1, i + 2)
    if (e) this.index.push(i, i + 2, i + 3)
  }
  finish(parent, material = solid) {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.xyz, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(this.rgb, 3))
    g.setIndex(this.index)
    const obj = new T.Mesh(g, material)
    parent?.add(obj)
    return obj
  }
}
export function part(parent, draw) {
  const b = new Batch()
  draw(b)
  return b.finish(parent)
}
export function makeCanvas(w, h) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  return canvas.getContext('2d')
}
let soft
export function shadow(parent, width, length, opacity = 0.55) {
  if (!soft) {
    const ctx = makeCanvas(64, 64)
    const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
    grad.addColorStop(0, '#fff')
    grad.addColorStop(0.58, '#ffffffcf')
    grad.addColorStop(1, '#ffffff00')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, 64, 64)
    soft = new T.CanvasTexture(ctx.canvas)
  }
  const m = new T.Mesh(
    new T.PlaneGeometry(width, length),
    new T.MeshBasicMaterial({ map: soft, color: 0x080816, transparent: true, opacity, depthWrite: false })
  )
  m.rotation.x = -PI / 2
  parent.add(m)
  return m
}
