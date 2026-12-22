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
  rock(c, p, s, r, detail = 0) {
    this.add(
      primitive('i' + detail, () => new T.IcosahedronGeometry(1, detail)),
      c,
      p,
      s,
      r
    )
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
