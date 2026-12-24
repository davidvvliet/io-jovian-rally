// Local time trial ghost. A 10 Hz tape of four packed values, about 6 KB
// per minute after base64. Reconstruct the rest from the course spline.
import { angle } from './course.js'
import { lerp, clamp } from './mesh.js'
import { LANE, across, laneOf } from './routes.js'
const STRIDE = 8,
  FPS = 10
// A time and its replay must always describe the same course rules.
import { BOOK } from './routebook.js'
export const recordVersion = (id) => ([8, 8, 8, 8, 7][id] ?? 6) + (BOOK[id] ? 1 : 0) // a map that gets routes starts its records and ghosts again
export const recordId = (c) => 'io-trace-' + recordVersion(c.id) + '-' + c.id
// A route in the sixteen bits of side, in cm: the main road up to 50 m either way. Above that 34 m to each side of eight routes in steps of 2 cm, below it the same for eight more
const WIDE = [3200, 63.96, 25],
  SLIM = [3400, 33.9, 50],
  cell = (c) => (c.id === 3 ? WIDE : SLIM) // cm for a way, metres to each side, steps in a metre. Callisto's landing field is 60 m wide
const pack = (side, [W, M, P] = SLIM) => {
  const k = laneOf(side)
  if (!k) return side * 100
  const j = (k - 1) % 8
  return (k < 9 ? 1 : -1) * (5000 + W * j + W / 2 + clamp(across(side), -M, M) * P)
}
const unpack = (v, [W, , P] = SLIM) => {
  const m = Math.abs(v)
  if (m < 5000) return v / 100
  const j = Math.min(7, Math.floor((m - 5000) / W))
  return LANE * (j + (v < 0 ? 9 : 1)) + (m - 5000 - W * j - W / 2) / P
}
const cache = new Map()
export class Tape {
  constructor(course) {
    this.course = course
    this.frames = []
    this.tick = 0
    this.cursor = 0
    this.show = true
    this.key = recordId(course)
    try {
      const raw = cache.get(this.key) || localStorage.getItem(this.key)
      if (!raw) return
      const packed = atob(raw)
      if (packed.length % STRIDE || packed.length > 160000) return
      const bytes = Uint8Array.from(packed, (c) => c.charCodeAt(0))
      const v = new DataView(bytes.buffer)
      this.best = []
      for (let i = 0; i < bytes.length; i += STRIDE) {
        const s = v.getUint16(i) / 8 - 32,
          side = course.road.routes ? unpack(v.getInt16(i + 2), cell(course)) : v.getInt16(i + 2) / 100
        const p =
          (!(side > 500) && course.leap?.replay(s, side, v.getInt16(i + 4) / 100)) || course.at(s, side)
        this.best.push({ s, side, x: p.x, y: v.getInt16(i + 4) / 100, z: p.z, a: v.getInt16(i + 6) / 10000 })
      }
    } catch {}
  }
  record(p) {
    if (this.tick++ % 6 !== 0 || this.frames.length >= 20000) return
    this.frames.push([p.s, p.side, p.y, p.a])
  }
  save() {
    if (this.frames.length >= 20000 || !this.frames.length) return
    const data = new DataView(new ArrayBuffer(STRIDE * this.frames.length))
    this.frames.forEach(([s, side, y, a], i) => {
      const j = i * STRIDE
      data.setUint16(j, Math.round(clamp(s + 32, 0, 8191) * 8))
      data.setInt16(j + 2, Math.round(this.course.road.routes ? pack(side, cell(this.course)) : side * 100))
      data.setInt16(j + 4, Math.round(y * 100))
      data.setInt16(j + 6, Math.round(a * 10000))
    })
    const bytes = new Uint8Array(data.buffer)
    let bin = ''
    for (let i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode(...bytes.subarray(i, i + 8192))
    const text = btoa(bin)
    cache.set(this.key, text)
    try {
      localStorage.setItem(this.key, text)
    } catch {}
  }
  sample(time) {
    if (!this.show || !this.best?.length) return
    const frame = time * FPS,
      i = Math.floor(frame),
      f = frame - i,
      a = this.best[i],
      b = this.best[i + 1]
    if (!a || !b) return
    const x = lerp(a.x, b.x, f),
      y = lerp(a.y, b.y, f),
      z = lerp(a.z, b.z, f)
    const ground = this.course.ground(x, z, y) + 0.32,
      on = a.side > 500 || b.side > 500
    return {
      x,
      y,
      z,
      a: a.a + angle(b.a - a.a) * f,
      air: Math.max(0, y - ground),
      s: lerp(a.s, b.s, f),
      side: a.side > 500 && laneOf(a.side) === laneOf(b.side) ? a.side : 0,
      speed: on ? Math.hypot(this.course.dx(b.x - a.x), b.z - a.z) * FPS : (b.s - a.s) * FPS,
      steer: 0,
      boost: 0,
      drift: 0,
    }
  }
  // Compute the split at the same distance along the course, so someone
  // taking an inside line can visibly gain on the previous lap.
  delta(p, time) {
    const f = this.best
    if (!this.show || !f?.length || time < 2) return
    while (this.cursor < f.length - 1 && f[this.cursor].s < p.s) this.cursor++
    while (this.cursor > 0 && f[this.cursor - 1].s > p.s) this.cursor--
    const a = f[this.cursor - 1],
      b = f[this.cursor]
    if (!a || !b || b.s < p.s) return
    return time - (this.cursor - 1 + (p.s - a.s) / Math.max(0.001, b.s - a.s)) / FPS
  }
}
