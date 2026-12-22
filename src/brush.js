// Paint kit: tileable pictures made of real brush strokes on a canvas, not of noise. A picture covers w x h metres and
// every size below is in metres; +y is up the wall or on along the road. A shape that leaves the picture on one side
// comes back in on the other. The order of painting is that of a painter: broad wash, large shapes, middle ones, a few
// small ones in groups, then a light edge towards the sun and a dark one away from it.
import { random, TAU } from './mesh.js'
const { sin, cos, abs, min, max, floor, hypot, round, PI } = Math
const parts = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255]
export const blend = (a, b, t) => {
  const p = parts(a),
    q = parts(b)
  return (
    (round(p[0] + (q[0] - p[0]) * t) << 16) |
    (round(p[1] + (q[1] - p[1]) * t) << 8) |
    round(p[2] + (q[2] - p[2]) * t)
  )
}
const ink = (h, a) => `rgba(${(h >> 16) & 255},${(h >> 8) & 255},${h & 255},${a.toFixed(3)})`
const LINEAR = Float32Array.from({ length: 256 }, (_, i) => {
  const v = i / 255
  return v < 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
})
export const shift = (p, x, y) => p.map((q) => [q[0] + x, q[1] + y])
// The part of a convex shape on the side of a line where a*x+b*y<d
export function cut(p, a, b, d) {
  const out = []
  for (let i = 0, n = p.length; i < n; i++) {
    const u = p[i],
      v = p[(i + 1) % n],
      e = a * u[0] + b * u[1] - d,
      f = a * v[0] + b * v[1] - d
    if (e <= 0) out.push(u)
    if ((e < 0 && f > 0) || (e > 0 && f < 0)) {
      const t = e / (e - f)
      out.push([u[0] + (v[0] - u[0]) * t, u[1] + (v[1] - u[1]) * t])
    }
  }
  return out
}
// Fine structure of real stone for close up, 256 x 256: grains of one to four dots, each lit from above. The mip maps
// average it away by themselves, so nothing is left of it a few metres on.
let dots
function speckle() {
  if (dots) return dots
  const r = random(90210),
    h = new Float32Array(65536)
  dots = new Uint8Array(65536)
  for (let k = 0; k < 9000; k++) {
    const x = floor(r() * 256),
      y = floor(r() * 256),
      s = r() < 0.14 ? 2 : r() < 0.5 ? 1 : 0,
      v = r()
    for (let j = -s; j <= s; j++)
      for (let i = -s; i <= s; i++)
        if (i * i + j * j <= s * s + 0.5)
          h[(((y + j) & 255) << 8) | ((x + i) & 255)] = v + (s - hypot(i, j)) * 0.35
  }
  for (let y = 0; y < 256; y++)
    for (let x = 0; x < 256; x++) {
      const a = (i, j) => h[(((y + j) & 255) << 8) | ((x + i) & 255)]
      dots[(y << 8) | x] = max(
        0,
        min(
          255,
          127.5 +
            127.5 * ((a(-1, 1) + a(0, 1) - a(1, -1) - a(0, -1)) * -0.42 + (h[(y << 8) | x] - 0.6) * 0.35)
        )
      )
    }
  return dots
}
export class Brush {
  constructor(w, h, px, py, base, seed) {
    const c = document.createElement('canvas')
    c.width = px
    c.height = py
    const x = (this.x = c.getContext('2d', { willReadFrequently: true }))
    this.sx = px / w
    this.sy = py / h
    Object.assign(this, { w, h, px, py, r: random(seed), sun: [-0.707, 0.707] })
    x.fillStyle = ink(base, 1)
    x.fillRect(0, 0, px, py)
  }
  span(a, b) {
    return a + this.r() * (b - a)
  }
  pick(l) {
    return l[floor(this.r() * l.length)]
  }
  // Draws once for every copy of the box that shows inside the picture
  copies(x0, y0, x1, y1, draw) {
    const { w, h, sx, sy, x } = this
    for (let i = floor(x0 / w); i * w < x1; i++)
      for (let j = floor(y0 / h); j * h < y1; j++) {
        x.setTransform(sx, 0, 0, sy, -i * w * sx, -j * h * sy)
        draw(x)
      }
  }
  poly(p, hex, a = 1) {
    if (p.length < 3) return this
    let x0 = 1e9,
      y0 = 1e9,
      x1 = -1e9,
      y1 = -1e9
    for (const [x, y] of p) {
      if (x < x0) x0 = x
      if (x > x1) x1 = x
      if (y < y0) y0 = y
      if (y > y1) y1 = y
    }
    const s = ink(hex, a)
    this.copies(x0, y0, x1, y1, (c) => {
      c.fillStyle = s
      c.beginPath()
      c.moveTo(p[0][0], p[0][1])
      for (let i = 1; i < p.length; i++) c.lineTo(p[i][0], p[i][1])
      c.closePath()
      c.fill()
    })
    return this
  }
  // Airbrush: a soft round patch, squashed and turned
  mist(x, y, r, hex, a, flat = 1, turn = 0) {
    const g = this.x.createRadialGradient(0, 0, 0, 0, 0, r)
    g.addColorStop(0, ink(hex, a))
    g.addColorStop(0.45, ink(hex, a * 0.62))
    g.addColorStop(1, ink(hex, 0))
    this.copies(x - r, y - r, x + r, y + r, (c) => {
      c.translate(x, y)
      c.rotate(turn)
      c.scale(1, flat)
      c.fillStyle = g
      c.beginPath()
      c.arc(0, 0, r, 0, TAU)
      c.fill()
    })
    return this
  }
  // One stroke: set down thin, full in the middle, lifted off ragged. a: heading, bend: how far the middle swings out
  stroke(x, y, len, wide, a, hex, alpha, bend = 0) {
    const dx = cos(a),
      dy = sin(a),
      r = this.r,
      L = [],
      R = []
    for (const [t, w] of [
      [0, 0.12],
      [0.07, 0.62],
      [0.28, 1],
      [0.6, 0.94],
      [0.86, 0.78],
    ]) {
      const q = bend * sin(PI * t),
        u = (t - 0.5) * len,
        k = wide * 0.5 * w,
        e = k * (0.86 + r() * 0.28),
        f = k * (0.86 + r() * 0.28)
      L.push([x + dx * u - dy * (q + e), y + dy * u + dx * (q + e)])
      R.push([x + dx * u - dy * (q - f), y + dy * u + dx * (q - f)])
    }
    const end = (t, k) => {
      const q = bend * sin(PI * min(t, 1)),
        u = (t - 0.5) * len
      return [x + dx * u - dy * (q + k * wide), y + dy * u + dx * (q + k * wide)]
    }
    return this.poly(
      [
        ...L,
        end(0.93 + r() * 0.07, 0.3),
        end(0.84 + r() * 0.06, 0.13),
        end(0.98 + r() * 0.07, -0.02),
        end(0.85 + r() * 0.06, -0.18),
        end(0.92 + r() * 0.07, -0.3),
        ...R.reverse(),
      ],
      hex,
      alpha
    )
  }
  // n strokes spread evenly over the picture in random order. fn(x,y,i) paints one
  each(n, fn) {
    const nx = max(1, round(Math.sqrt((n * this.w) / this.h))),
      ny = max(1, round(n / nx)),
      l = []
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) l.push([((i + this.r()) * this.w) / nx, ((j + this.r()) * this.h) / ny])
    for (let i = l.length - 1; i > 0; i--) {
      const k = floor(this.r() * (i + 1))
      ;[l[i], l[k]] = [l[k], l[i]]
    }
    l.forEach(([x, y], i) => fn(x, y, i))
    return this
  }
  // Slow waves without a seam, about -1..1, for drifts and groups. Different k, different field
  drift(k, fx = 1, fy = 1) {
    const r = random(k * 7919 + 13),
      q = [0, 0, 0, 0].map(() => [
        round((r() * 2 - 1) * 1.6 * fx + (r() < 0.5 ? 0.6 : -0.6) * fx),
        round((r() * 2 - 1) * 1.6 * fy + (r() < 0.5 ? 0.6 : -0.6) * fy),
        r() * TAU,
      ])
    return (x, y) => {
      let s = 0
      for (const [a, b, p] of q) s += sin(((x / this.w) * a + (y / this.h) * b) * TAU + p)
      return s / 2.1
    }
  }
  // The picture divided into nx x ny angular pieces that fit together, `gap` metres apart (or gap(i,x,y)). tall>1: upright pieces.
  // Each: {p corners, x, y middle, a, b two random numbers}
  cells(nx, ny, { jitter = 0.8, gap = 0, tall = 1, shiftRow = 0.5 } = {}) {
    const { w, h, r } = this,
      W = w / nx,
      H = h / ny,
      S = [],
      out = []
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++)
        S.push([
          (i + 0.5 + (j & 1) * shiftRow + (r() - 0.5) * jitter) * W,
          (j + 0.5 + (r() - 0.5) * jitter) * H,
          r(),
          r(),
        ])
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const [x, y, a, b] = S[j * nx + i],
          g = typeof gap === 'function' ? gap(a, x, y) : gap,
          R = W * 3 + H * 3
        let p = [
          [-R, -R],
          [R, -R],
          [R, R],
          [-R, R],
        ]
        for (let v = -2; v <= 2; v++)
          for (let u = -2; u <= 2; u++) {
            if (!u && !v) continue
            const I = i + u,
              J = j + v,
              q = S[(((J % ny) + ny) % ny) * nx + (((I % nx) + nx) % nx)],
              X = q[0] + floor(I / nx) * w - x,
              Y = (q[1] + floor(J / ny) * h - y) / tall,
              d = hypot(X, Y)
            if (d > 1e-6) p = cut(p, X / d, Y / d, d / 2 - g / 2)
          }
        if (p.length > 2) out.push({ p: p.map((q) => [q[0] + x, q[1] * tall + y]), x, y, a, b })
      }
    return out
  }
  // Uneven edges for a straight-sided piece
  rough(p, amp, step) {
    const out = [],
      r = this.r
    for (let i = 0; i < p.length; i++) {
      const [x, y] = p[i],
        [X, Y] = p[(i + 1) % p.length],
        l = hypot(X - x, Y - y),
        n = max(1, round(l / step))
      if (l < 1e-6) continue
      for (let k = 0; k < n; k++) {
        const t = k / n,
          q = (r() - 0.5) * amp * (k ? 1 : 0.6)
        out.push([x + (X - x) * t - ((Y - y) / l) * q, y + (Y - y) * t + ((X - x) / l) * q])
      }
    }
    return out
  }
  // Painted edges: a light touch along the sides that face the sun, a dark one along those that do not
  bevel(p, hi, lo, wide, a = 0.8, sun = this.sun) {
    let area = 0
    for (let i = 0; i < p.length; i++) {
      const u = p[i],
        v = p[(i + 1) % p.length]
      area += u[0] * v[1] - v[0] * u[1]
    }
    const s = area > 0 ? 1 : -1
    for (let i = 0; i < p.length; i++) {
      const u = p[i],
        v = p[(i + 1) % p.length],
        X = v[0] - u[0],
        Y = v[1] - u[1],
        l = hypot(X, Y)
      if (l < wide * 0.7) continue
      const nx = (Y / l) * s,
        ny = (-X / l) * s,
        k = nx * sun[0] + ny * sun[1],
        w = wide * (0.55 + 0.45 * abs(k)) * (0.75 + this.r() * 0.5),
        e = min(0.32, (wide * 1.3) / l)
      this.poly(
        [
          u,
          v,
          [v[0] - X * e - nx * w, v[1] - Y * e - ny * w],
          [u[0] + X * e * 0.8 - nx * w * 0.8, u[1] + Y * e * 0.8 - ny * w * 0.8],
        ],
        k > 0 ? hi : lo,
        a * min(1, 0.25 + abs(k))
      )
    }
    return this
  }
  // A stone: shadow, body, one bright plane and one dark plane, edges. c: {rock, hi, lo, dark}
  stone(p, c, { tone = 0.5, high = 0.06, edge = 0.03, sun = this.sun } = {}) {
    let x = 0,
      y = 0
    for (const q of p) {
      x += q[0] / p.length
      y += q[1] / p.length
    }
    const [a, b] = sun,
      t = (this.r() - 0.5) * 1.1,
      A = a * cos(t) - b * sin(t),
      B = a * sin(t) + b * cos(t),
      d = A * x + B * y,
      s = high * 1.2,
      o = (this.r() - 0.35) * edge * 2.4
    const body = blend(c.lo, c.rock, 0.35 + tone * 0.65)
    this.poly(shift(p, -a * s, -b * s), c.dark, 0.62).poly(p, body)
    this.poly(cut(p, -A, -B, -d - o), blend(body, c.hi, 0.45 + tone * 0.3), 0.9).poly(
      cut(p, A, B, d - edge * 2.6 - high),
      c.lo,
      0.6
    )
    return this.bevel(p, c.hi, c.dark, edge, 0.85, sun)
  }
  // A free pebble, r metres, with n corners
  pebble(x, y, r, c, o) {
    const n = 5 + floor(this.r() * 3),
      t = this.r() * TAU,
      f = 0.62 + this.r() * 0.35,
      g = this.r() * PI,
      p = []
    for (let i = 0; i < n; i++) {
      const a = t + ((i + (this.r() - 0.5) * 0.5) / n) * TAU,
        k = r * (0.8 + this.r() * 0.35),
        u = cos(a) * k,
        v = sin(a) * k * f
      p.push([x + u * cos(g) - v * sin(g), y + u * sin(g) + v * cos(g)])
    }
    return this.stone(p, c, { tone: this.r(), high: r * 0.35, edge: r * 0.24, ...o })
  }
  // A long line along points, thick in the middle, with a paler lip on the side away from the sun
  line(pts, wide, hex, a, lip, la = 0.5) {
    const L = [],
      R = [],
      n = pts.length - 1
    for (let i = 0; i <= n; i++) {
      const u = pts[max(0, i - 1)],
        v = pts[min(n, i + 1)],
        l = hypot(v[0] - u[0], v[1] - u[1]) || 1,
        k = wide * 0.5 * (0.25 + 0.75 * sin((PI * (i + 0.15)) / (n + 0.3))) * (0.75 + this.r() * 0.5),
        nx = -(v[1] - u[1]) / l,
        ny = (v[0] - u[0]) / l
      L.push([pts[i][0] + nx * k, pts[i][1] + ny * k])
      R.push([pts[i][0] - nx * k, pts[i][1] - ny * k])
    }
    const p = [...L, ...R.reverse()]
    if (lip !== undefined)
      this.poly(shift(p, -this.sun[0] * wide * 0.55, -this.sun[1] * wide * 0.55), lip, la)
    return this.poly(p, hex, a)
  }
  // Wanders from x,y at heading a
  walk(x, y, a, step, n, turn = 0.5) {
    const p = [[x, y]]
    for (let i = 0; i < n; i++) {
      a += (this.r() - 0.5) * turn
      p.push([(x += cos(a) * step), (y += sin(a) * step)])
    }
    return p
  }
  // Chipped rock: angular flakes of falling size laid over each other in random order, each with its own slope to the light.
  // Only the overlaps make edges, so no net of lines appears. rows: [count, length, width], a: how they stand, c: {base hi lo dark}
  chisel(rows, c, { a = PI / 2, turn = 0.5, edge = 0.1 } = {}) {
    const r = this.r,
      [X, Y] = this.sun
    for (const [n, len, wide] of rows)
      this.each(n, (x, y) => {
        const t = a + (r() - 0.5) * turn,
          l = (len * (0.6 + r() * 0.8)) / 2,
          w = (wide * (0.6 + r() * 0.8)) / 2,
          ca = cos(t),
          sa = sin(t),
          k = r(),
          p = []
        for (const [u, v] of [
          [-1, -0.35 - r() * 0.5],
          [-0.35 + r() * 0.3, -1],
          [0.5 + r() * 0.3, -0.85],
          [1, -0.1 + r() * 0.6],
          [0.55 - r() * 0.3, 1],
          [-0.6 - r() * 0.2, 0.7],
        ])
          p.push([x + ca * u * l - sa * v * w, y + sa * u * l + ca * v * w])
        const tone =
          k < 0.3
            ? blend(c.base, c.lo, 0.45 + r() * 0.5)
            : k > 0.72
              ? blend(c.base, c.hi, 0.3 + r() * 0.45)
              : blend(c.base, k > 0.5 ? c.hi : c.lo, r() * 0.25)
        this.poly(shift(p, -X * edge * 0.9, -Y * edge * 0.9), c.dark, 0.5).poly(p, tone, 0.94)
        const m = r() * w * 0.9 - w * 0.35,
          q = cut(p, sa, -ca, sa * x - ca * y - m)
        if (q.length > 2) this.poly(q, k < 0.5 ? c.hi : c.lo, 0.16 + r() * 0.16) // the flake bends once along its length
        this.bevel(p, blend(tone, c.hi, 0.75), blend(tone, c.dark, 0.6), edge * min(1.4, wide), 0.75)
      })
    return this
  }
  // Brings the picture to a mean brightness (linear). mask: 0..255 for the alpha channel. Returns {data,width,height,tone}, tone = its mean colour, linear
  // swing: [hex, amount, limit] turns the whole picture towards a colour and keeps its contrasts; its mean colour is no more saturated than limit. grain: how strong the fine structure is
  finish(mean, mask, swing, grain = 0.05) {
    const { x, px, py } = this
    x.setTransform(1, 0, 0, 1, 0, 0)
    const d = x.getImageData(0, 0, px, py).data,
      H = [new Uint32Array(256), new Uint32Array(256), new Uint32Array(256)]
    let n = 0
    for (let i = 0; i < d.length; i += 28, n++) {
      H[0][d[i]]++
      H[1][d[i + 1]]++
      H[2][d[i + 2]]++
    }
    const W = [0.2126, 0.7152, 0.0722],
      f = [1, 1, 1]
    if (swing) {
      const m = H.map((h) => h.reduce((s, c, v) => s + c * v, 0) / n),
        b = parts(swing[0]),
        L = (v) => v[0] * 0.3 + v[1] * 0.59 + v[2] * 0.11,
        k = L(m) / L(b),
        c = m.map((v, i) => v + (b[i] * k - v) * swing[1]),
        hue = max(...c),
        full = (hue - min(...c)) / hue,
        g = L(c),
        s = min(1, (swing[2] ?? 1) / full)
      for (let i = 0; i < 3; i++) f[i] = (g + (c[i] - g) * s) / m[i]
    }
    const lum = (g) => {
      let s = 0
      for (let k = 0; k < 3; k++)
        for (let v = 0; v < 256; v++) if (H[k][v]) s += W[k] * H[k][v] * LINEAR[min(255, round(v * g * f[k]))]
      return s / n
    }
    let g = 1
    for (let t = 0; t < 5; t++) g *= (mean / lum(g)) ** 0.45
    const [q, Q, u] = f.map((f) => Float32Array.from({ length: 256 }, (_, v) => v * g * f)),
      s = speckle(),
      G = Float32Array.from({ length: 256 }, (_, v) => 1 + (v / 127.5 - 1) * grain)
    for (let i = 0, j = 0; i < d.length; i += 4, j++) {
      const e = G[s[(((j / px) & 255) << 8) | ((j % px) & 255)]]
      d[i] = q[d[i]] * e
      d[i + 1] = Q[d[i + 1]] * e
      d[i + 2] = u[d[i + 2]] * e
      if (mask) d[i + 3] = mask[j]
    }
    return {
      data: d,
      width: px,
      height: py,
      gain: g,
      tone: H.map((h, k) => {
        let s = 0
        for (let v = 0; v < 256; v++) s += h[v] * LINEAR[min(255, round(v * g * f[k]))]
        return s / n
      }),
    }
  }
  // Airbrush over everything so far: what follows stays sharp. k: 2, 4 or 8 dots, a: how much of it
  soften(k, a = 1) {
    const { x, px, py } = this,
      m = 4,
      w = px / k,
      h = py / k,
      c = document.createElement('canvas')
    c.width = w + 2 * m
    c.height = h + 2 * m
    const s = c.getContext('2d', { willReadFrequently: true })
    s.imageSmoothingQuality = 'high'
    for (let j = -1; j < 2; j++)
      for (let i = -1; i < 2; i++) s.drawImage(x.canvas, m + i * w, m + j * h, w, h)
    x.setTransform(1, 0, 0, 1, 0, 0)
    x.globalAlpha = a
    x.imageSmoothingQuality = 'high'
    x.drawImage(c, -m * k, -m * k, (w + 2 * m) * k, (h + 2 * m) * k)
    x.globalAlpha = 1
    return this
  }
  // The picture as one grey channel
  grey() {
    const { x, px, py } = this
    x.setTransform(1, 0, 0, 1, 0, 0)
    const d = x.getImageData(0, 0, px, py).data,
      o = new Uint8Array(px * py)
    for (let i = 0; i < o.length; i++) o[i] = d[i * 4]
    return o
  }
}
