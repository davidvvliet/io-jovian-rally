// Local time trial ghost. A 10 Hz tape of four packed values, about 6 KB
// per minute after base64. Reconstruct the rest from the course spline.
import { angle } from './course.js'
import { lerp, clamp } from './mesh.js'
const STRIDE = 8,
  FPS = 10
// A time and its replay must always describe the same course rules.
const versions = [8, 8, 8, 8]
for (const id of [7, 11, 25, 33, 37, 61, 111]) versions[id] = 7 // small moons with a new route or road
for (const id of [8, 13]) versions[id] = 7 // small moons with a new route or road
for (const id of [22, 113]) versions[id] = 7 // small moons with a new route or road
for (const id of [10, 35]) versions[id] = 7 // small moons with a new route or road
for (const id of [70, 81, 96]) versions[id] = 7 // small moons with a new route or road
for (const id of [9, 16]) versions[id] = 7 // small moons with a new route or road
for (const id of [14]) versions[id] = 7 // small moons with a new route or road
for (const id of [50]) versions[id] = 7 // small moons with a new route or road
for (const id of [85]) versions[id] = 7 // small moons with a new route or road
for (const id of [104, 108]) versions[id] = 7 // small moons with a new route or road
for (const id of [23]) versions[id] = 7 // small moons with a new route or road
for (const id of [24, 45]) versions[id] = 7 // small moons with a new route or road
for (const id of [110]) versions[id] = 7 // small moons with a new route or road
for (const id of [49]) versions[id] = 7 // small moons with a new route or road
for (const id of [4]) versions[id] = 7 // small moons with a new route or road
export const recordVersion = (id) => versions[id] ?? 6
export const recordId = (c) => 'io-trace-' + recordVersion(c.id) + '-' + c.id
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
          side = v.getInt16(i + 2) / 100
        const p = course.leap?.replay(s, side) || course.at(s, side)
        this.best.push({ s, x: p.x, y: v.getInt16(i + 4) / 100, z: p.z, a: v.getInt16(i + 6) / 10000 })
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
      data.setInt16(j + 2, Math.round(side * 100))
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
    const ground = this.course.ground(x, z) + 0.32
    return {
      x,
      y,
      z,
      a: a.a + angle(b.a - a.a) * f,
      air: Math.max(0, y - ground),
      s: lerp(a.s, b.s, f),
      speed: (b.s - a.s) * FPS,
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
