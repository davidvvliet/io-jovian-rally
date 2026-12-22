// Built structures: refinery, melt station, ice harbour, observatory.
//
//   const landmarks=new Landmarks(scene,course)   builds for course.id 0..3, nothing for other ids
//   landmarks.update(t,camera)                    t in seconds. Allocates nothing
//   landmarks.dispose()
//   landmarks.colliders   [{x,z,r}] footings and walls within 40 m of the road
//   landmarks.sites       [{x,z,r}] ground taken by structures, for scenery to keep out of
//   landmarkSites(course) the same list without building anything, e.g.
//     if(landmarkSites(course).some(q=>Math.hypot(q.x-x,q.z-z)<q.r*.8+radius))continue
//
// Nothing solid is closer than HALF+3 m to the centre line below 9 m over the road.
// lab/landmarks/check.sh proves that, with every machine in motion.
//
// One mesh and one shader hold everything on a moon. Textures are layers of an
// array, so they still repeat, and moving parts are joints in a matrix palette.
// Other passes: lamp halos, shadows and lamp light on the ground, molten pools.
// Layout tables use lap fractions and every height is read from the Course, so
// structures follow the road if it changes.
import * as T from 'three'
import { HALF } from './course.js'
import { finishBuild, clamp, lerp, random, PI, TAU } from './mesh.js'
import { surfaceMaterial, METRES } from './surface.js'
import { pad, crusher, deckAt, OFF, LOW } from './launchpad.js'

const { sin, cos, abs, min, max, hypot, floor, round, ceil } = Math
export const CLEAR = HALF + 3,
  HEAD = 9 // side and head room, metres
const NEAR = 18.4 // piers stay this far out: the chase camera swings to 16.6 m
const DEEP = 12 // foundations reach this far down, for steep ground
const SUN = new T.Vector3(-0.52, 0.85, 0.48).normalize() // mesh.js
const JOVE = new T.Vector3(0.21, 0.128, -1).normalize() // view.js planet position
const JOINTS = 40,
  LIGHTS = 10
const smooth = (a, b, x) => {
  x = clamp((x - a) / (b - a))
  return x * x * (3 - 2 * x)
}

// ------------------------------------------------------------------ textures
// Layers of one array, and metres per repeat. Alpha below 1 marks self-lit
// texels, except on GRATE where it is a cut-out.
const PLATE = 0,
  RIB = 1,
  WINDOW = 2,
  STONE = 3,
  GRATE = 4,
  HAZARD = 5,
  SIGN = 6,
  TILE = 8,
  MACHINE = 9,
  STEEL = 10,
  GLOW = 11,
  GLASS = 12,
  HULL = 13,
  ICE = 14,
  DEPTH = 15
const METRE = [6, 3, 12, 8, 1.2, 2.4, 1, 1, 4, 4, 3, 1, 12, 12, 16]
const SIZE = 256
const SIGNS = [
  'PROMETHEUS SULFUR',
  'CLEARANCE 10 M',
  'CONAMARA MELT 4',
  'CAUTION  HOT LOAD',
  'GALILEO TERRACES',
  'VALHALLA ARRAY',
  'KEEP CLEAR',
  'DRIFT 07',
]
let skins
function* paintSkins() {
  if (skins) return skins
  const N = SIZE,
    data = new Uint8Array(N * N * 4 * DEPTH),
    rand = random(2214)
  const grain = Float32Array.from({ length: 65536 }, () => rand() * 2 - 1)
  // Periodic value noise, f by g cells per tile.
  const noise = (x, y, f, g = f) => {
    x = (x * f) / N
    y = (y * g) / N
    const i = floor(x),
      j = floor(y)
    let a = x - i,
      b = y - j
    a = a * a * (3 - 2 * a)
    b = b * b * (3 - 2 * b)
    const p = (j % g) * 256,
      q = ((j + 1) % g) * 256,
      k = i % f,
      l = (i + 1) % f
    const t = grain[p + k] + (grain[p + l] - grain[p + k]) * a
    return t + (grain[q + k] + (grain[q + l] - grain[q + k]) * a - t) * b
  }
  const h = new Float32Array(N * N),
    out = [0, 0, 0, 1]
  // Shared grime fields: broad dirt and vertical run-off.
  const D = new Float32Array(N * N),
    R = new Float32Array(N * N)
  for (let y = 0, i = 0; y < N; y++)
    for (let x = 0; x < N; x++, i++) {
      D[i] = noise(x, y, 6) * 0.5 + noise(x, y, 17) * 0.3 + noise(x, y, 61) * 0.2
      R[i] = noise(x, y, 48, 3) * 0.6 + noise(x, y, 90, 5) * 0.4
    }
  const dirt = (x, y) => D[y * N + x],
    drip = (x, y) => R[y * N + x]
  // height() is relief in px, color() writes out[]. Relief light is multiplied in.
  function layer(k, height, color, depth = 0.3) {
    if (height) for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++) h[i++] = height(x, y)
    for (let y = 0, i = k * N * N * 4; y < N; y++)
      for (let x = 0; x < N; x++, i += 4) {
        out[3] = 1
        color(x, y)
        let m = 1
        if (height && out[3] === 1) {
          const dx = h[y * N + ((x + 1) % N)] - h[y * N + ((x + N - 1) % N)],
            dy = h[((y + 1) % N) * N + x] - h[((y + N - 1) % N) * N + x]
          m = clamp(1 + (dx * 0.5 - dy * 0.7) * depth, 0.45, 1.5)
        }
        for (let c = 0; c < 3; c++) data[i + c] = clamp(out[c] * m) * 255
        data[i + 3] = out[3] * 255
      }
  }
  const grey = (r, g = r, b = r) => {
    out[0] = r
    out[1] = g
    out[2] = b
  }
  const stain = (r, g, b, t) => {
    t = clamp(t)
    out[0] += (r - out[0]) * t
    out[1] += (g - out[1]) * t
    out[2] += (b - out[2]) * t
  }
  const seam = (v, n) => {
    v = ((v % n) + n) % n
    return min(v, n - v)
  }
  // Welded hull sheets on a straight grid, some split in two. Running bond would read as brick.
  const plate = (x, y) => {
    const i = x >> 7,
      j = y >> 7,
      split = (i + j * 2) % 3 === 1,
      a = split ? seam(x, 64) : seam(x, 128),
      b = seam(y, 128)
    return [min(a, b), grain[(split ? x >> 6 : i + 9) + j * 37 + 11], a, b]
  }
  yield
  layer(
    PLATE,
    (x, y) => {
      const [d, , a, b] = plate(x, y),
        rivet = (abs(b - 7) < 2.2 && seam(x, 16) < 2.2) || (abs(a - 7) < 2.2 && seam(y, 16) < 2.2)
      return min(d, 2) * 1.1 + (rivet ? 1 : 0) + noise(x, y, 30) * 0.3
    },
    (x, y) => {
      const [d, v] = plate(x, y),
        e = dirt(x, y)
      grey(0.86 + v * 0.07 + e * 0.09)
      stain(0.36, 0.31, 0.28, smooth(0.12, 0.8, drip(x, y)) * 0.36)
      stain(0.42, 0.2, 0.1, smooth(0.36, 0.6, e + smooth(9, 1, d) * 0.2) * 0.7)
      stain(0.16, 0.15, 0.15, smooth(1.7, 0.4, d) * 0.75)
    }
  )
  yield
  layer(
    RIB,
    (x, y) => 5 * sin((x * TAU) / 16) + min(seam(y, 128), 2) * 1.5,
    (x, y) => {
      const e = dirt(x, y)
      grey(0.76 + e * 0.1 + 0.1 * sin((x * TAU) / 16))
      stain(0.3, 0.24, 0.2, smooth(0, 0.8, drip(x, y)) * 0.5)
      stain(0.42, 0.2, 0.11, smooth(0.38, 0.7, e + smooth(20, 0, seam(y, 128)) * 0.2) * 0.75)
      stain(0.08, 0.08, 0.1, smooth(2, 0.4, seam(y, 128)))
    },
    0.12
  )
  // Four storeys of six bays. About half the rooms are lit, in runs, never an even grid.
  yield
  layer(
    WINDOW,
    (x, y) => {
      const u = seam(x, N / 6),
        v = y & 63
      return (v > 20 && v < 48 && u > 7 ? -2 : 0) + (v < 5 ? 1.8 : 0) + (u < 3 ? 1 : 0)
    },
    (x, y) => {
      const c = floor((x / N) * 6),
        r = y >> 6,
        u = seam(x, N / 6),
        v = y & 63,
        e = dirt(x, y),
        id = grain[c + r * 41 + 300],
        run = grain[(c >> 1) + r * 13 + 900]
      grey(0.6 + e * 0.12)
      stain(0.2, 0.19, 0.2, smooth(-0.1, 0.7, drip(x, y)) * 0.55)
      stain(0.1, 0.1, 0.11, smooth(3, 1, abs(v - 19)) * 0.6)
      if (v > 21 && v < 47 && u > 8) {
        const mull = seam(x - N / 12, N / 6) < 1.2
        if (id + run * 0.9 > 0.12 && !mull) {
          // ceilings, blinds and furniture break up the light
          const k = (0.45 + 0.4 * id) * (v > 40 ? 1.3 : v < 27 ? 0.5 : 0.85) * (0.86 + 0.3 * noise(x, y, 64)),
            cool = grain[c * 7 + r] > 0.62
          out[3] = 0.02
          cool ? grey(k * 0.6, k * 0.86, k) : grey(k, k * 0.72, k * 0.38)
        } else {
          const s = 0.05 + 0.09 * smooth(46, 22, v)
          grey(s * 0.7, s * 0.85, s)
        }
      }
    },
    0.2
  )
  // Cast concrete: smooth panels, form ties, broad soft stains. Fine vertical streaks would read as wood.
  yield
  layer(
    STONE,
    (x, y) =>
      min(seam(x, 128), 2) * 0.8 +
      min(seam(y, 128), 2) * 0.8 -
      (hypot(seam(x - 32, 64), seam(y - 32, 64)) < 2.6 ? 2.4 : 0) +
      noise(x, y, 64) * 0.3,
    (x, y) => {
      const e = dirt(x, y),
        f = 0.74 + e * 0.13 + noise(x, y, 100) * 0.035 + grain[(x >> 7) + (y >> 7) * 7 + 40] * 0.045
      grey(f, f * 0.99, f * 0.97)
      stain(0.34, 0.33, 0.32, smooth(0.05, 0.7, noise(x, y, 9, 2) * 0.7 + noise(x, y, 23, 4) * 0.3) * 0.4)
      stain(0.25, 0.24, 0.23, smooth(1.7, 0.5, min(seam(x, 128), seam(y, 128))) * 0.6)
    },
    0.2
  )
  yield
  layer(GRATE, null, (x, y) => {
    grey(0.6 + dirt(x, y) * 0.2)
    out[3] = seam(x, 32) < 4.5 || seam(y, 64) < 5 ? 1 : 0
  })
  yield
  layer(HAZARD, null, (x, y) => {
    const e = dirt(x, y),
      s = smooth(-1.2, 1.2, seam(x + y, 128) - 32)
    grey(0.88, 0.55, 0.06)
    stain(0.07, 0.065, 0.06, s)
    stain(0.33, 0.24, 0.18, smooth(0.12, 0.5, e) * 0.85)
    stain(0.3, 0.28, 0.26, smooth(0.25, 0.8, drip(x, y)) * 0.5)
  })
  // Ablative tiles, scorched from below.
  yield
  layer(
    TILE,
    (x, y) => min(seam(x, 32), seam(y, 32), 1.6) * 0.9,
    (x, y) => {
      const v = grain[(x >> 5) + (y >> 5) * 29 + 500],
        d = min(seam(x, 32), seam(y, 32))
      grey(0.74 + v * 0.05 + dirt(x, y) * 0.08)
      stain(0.17, 0.14, 0.13, smooth(0.9, -0.5, y / N + drip(x, y) * 0.45) * 0.85)
      stain(0.08, 0.07, 0.08, smooth(1.5, 0.3, d) * 0.7)
    },
    0.2
  )
  // Access panels, louvres, hatches and status lamps for machinery skins.
  const mach = (x, y) => {
    const u = x & 63,
      v = y & 63,
      k = grain[(x >> 6) + (y >> 6) * 23 + 77]
    return [u, v, k, min(u, 63 - u, v, 63 - v)]
  }
  yield
  layer(
    MACHINE,
    (x, y) => {
      const [u, v, k, d] = mach(x, y),
        q = hypot(u - 32, v - 32)
      return (
        min(d, 3) +
        (d > 9
          ? k > 0.25
            ? 3 * abs(sin((v * PI) / 6))
            : k < -0.35
              ? 4 * abs(sin((u * PI) / 11))
              : q < 17
                ? 3 - min(3, abs(q - 13))
                : 0
          : 0)
      )
    },
    (x, y) => {
      const [u, v, k, d] = mach(x, y),
        e = dirt(x, y)
      grey(0.6 + k * 0.14 + e * 0.1)
      stain(0.1, 0.1, 0.11, smooth(2.5, 0.5, d) * 0.85 + (d > 9 && k > 0.25 && v % 6 < 2 ? 0.55 : 0))
      stain(0.36, 0.2, 0.12, smooth(0.3, 0.6, e) * 0.6)
      if (hypot(u - 54, v - 54) < 2.6 && k > -0.2) {
        out[3] = 0.02
        k > 0.5 ? grey(0.3, 0.95, 0.45) : grey(1, 0.5, 0.12)
      }
    }
  )
  yield
  layer(STEEL, null, (x, y) => {
    const e = dirt(x, y)
    grey(0.82 + e * 0.16)
    stain(0.4, 0.2, 0.11, smooth(0.24, 0.5, e) * 0.7)
    stain(0.28, 0.25, 0.24, smooth(0.2, 0.9, drip(x, y)) * 0.45)
  })
  yield
  layer(GLOW, null, () => {
    grey(1)
    out[3] = 0
  })
  // Dome glazing: triangular frames over a dim garden interior.
  yield
  layer(GLASS, null, (x, y) => {
    const a = seam(y, 64),
      b = seam(x + y * 0.5, 64),
      c = seam(x - y * 0.5, 64),
      d = min(a, b * 0.9, c * 0.9),
      k = 0.1 + 0.1 * noise(x, y, 9) + 0.1 * noise(x, y, 33)
    if (d < 2.6) grey(0.62)
    else {
      out[3] = 0.35
      grey(k * 1.1 + 0.05, k * 1.25 + 0.06, k * 0.8 + 0.05)
    }
  })
  // Pressure hull: ring frames, insulation blankets, a hatch here and there, and short runs of small lit ports.
  yield
  layer(
    HULL,
    (x, y) => {
      const v = seam(y, 64),
        u = seam(x, 128)
      return (
        (v < 3.5 ? 2.6 : 0) +
        min(u, 2) * 0.8 +
        ((y >> 6) & 1 ? 0 : hypot(seam(x - 16, 32), (y & 63) - 34) < 4 ? -1.6 : 0) +
        noise(x, y, 20) * 1.1
      )
    },
    (x, y) => {
      const e = dirt(x, y),
        r = y >> 6,
        c = x >> 5,
        v = grain[(x >> 7) + r * 17 + 610]
      grey(0.84 + v * 0.09 + e * 0.09, 0.86 + v * 0.09 + e * 0.09, 0.87 + v * 0.085 + e * 0.085)
      stain(0.33, 0.29, 0.27, smooth(0.05, 0.8, drip(x, y)) * 0.4)
      stain(0.38, 0.22, 0.13, smooth(0.44, 0.66, e + smooth(10, 2, seam(y, 64)) * 0.16) * 0.4)
      stain(
        0.12,
        0.12,
        0.13,
        smooth(2, 0.5, abs(seam(y, 64) - 4.5)) * 0.75 + smooth(1.6, 0.4, seam(x, 128)) * 0.6
      )
      if (!(r & 1)) {
        const d = hypot(max(0, seam(x - 16, 32) - 3.4), (y & 63) - 34),
          run = grain[(c >> 1) + r * 13 + 1200] + grain[c + r * 31 + 1300] * 0.5
        if (d < 4.4) grey(0.2)
        if (d < 3) {
          if (run > -0.12) {
            out[3] = 0.02
            const q = 0.62 + 0.3 * grain[c + r + 1400]
            grey(q, q * 0.79, q * 0.5)
          } else grey(0.03, 0.05, 0.07)
        }
      }
    },
    0.2
  )
  // Bulldozed ice and rubble
  yield
  layer(
    ICE,
    (x, y) =>
      noise(x, y, 9) * 5 + noise(x, y, 23) * 4 + floor(noise(x, y, 14) * 5) * 1.4 + noise(x, y, 70) * 1.6,
    (x, y) => {
      const e = dirt(x, y)
      grey(0.72 + e * 0.16, 0.75 + e * 0.16, 0.76 + e * 0.15)
      stain(0.3, 0.27, 0.26, smooth(0.05, 0.5, noise(x, y, 12) + e * 0.6) * 0.6)
    },
    0.24
  )
  if (typeof document !== 'undefined') {
    // lettering needs a canvas
    const el = document.createElement('canvas')
    el.width = N
    el.height = N * 2
    const ctx = el.getContext('2d', { willReadFrequently: true })
    SIGNS.forEach((s, i) => {
      const y = i * 64,
        dark = i % 2
      ctx.fillStyle = dark ? '#e2a51d' : '#1b2229'
      ctx.fillRect(0, y, N, 64)
      ctx.fillStyle = dark ? '#17140f' : '#dfe6e4'
      ctx.fillRect(4, y + 4, N - 8, 2)
      ctx.fillRect(4, y + 58, N - 8, 2)
      ctx.font = '700 38px "Arial Narrow","Helvetica Neue",Arial,sans-serif'
      ctx.textBaseline = 'middle'
      ctx.textAlign = 'center'
      ctx.fillText(s, N / 2, y + 34, N - 24)
    })
    const src = ctx.getImageData(0, 0, N, N * 2).data
    for (let k = 0; k < 2; k++)
      layer(SIGN + k, null, (x, y) => {
        const i = ((N - 1 - y + k * N) * N + x) * 4,
          w = 1 - 0.3 * smooth(0.05, 0.6, dirt(x, y))
        grey((src[i] / 255) * w, (src[i + 1] / 255) * w, (src[i + 2] / 255) * w)
        out[3] = 0.6
      })
  }
  skins = new T.DataArrayTexture(data, N, N, DEPTH)
  skins.colorSpace = T.SRGBColorSpace
  skins.wrapS = skins.wrapT = T.RepeatWrapping
  skins.minFilter = T.LinearMipmapLinearFilter
  skins.magFilter = T.LinearFilter
  skins.generateMipmaps = true
  skins.anisotropy = 4
  skins.needsUpdate = true
  return skins
}

// ------------------------------------------------------------------ kit of parts
const inks = new Map()
const ink = (c) => {
  if (!inks.has(c)) inks.set(c, new T.Color(c).toArray())
  return inks.get(c)
}
const LAYERS = { PLATE, RIB, WINDOW, STONE, GRATE, HAZARD, TILE, MACHINE, STEEL, GLOW, ink }
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = (a) => {
  const l = hypot(a[0], a[1], a[2]) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}
const span = (a, b) => hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
const mid = (a, b, t = 0.5) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]
const UP = [0, 1, 0],
  V = new T.Vector3(),
  W = new T.Vector3()
const FACES = [
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [2, 1],
  [2, -1],
] // axis, sign

class Kit {
  constructor() {
    this.pos = []
    this.nor = []
    this.tint = []
    this.uv = []
    this.bone = []
    this.ix = []
    this.M = new T.Matrix4()
    this.joint = 0
    this.base = 0
    this.joints = [{ rest: new T.Matrix4(), parent: 0, fn: null }]
    this.halos = []
    this.lights = []
    this.pools = []
    this.puffs = []
    this.rand = random(88)
    this.ground = () => 0
  }
  at(p, r, draw) {
    const old = this.M
    this.M = old
      .clone()
      .multiply(
        new T.Matrix4().compose(
          V.set(...p),
          new T.Quaternion().setFromEuler(new T.Euler(...r, 'YXZ')),
          W.set(1, 1, 1)
        )
      )
    draw(this)
    this.M = old
  }
  // Moving part. fn(t,m) writes the local motion into m, which starts as identity.
  move(p, fn, draw) {
    const old = this.M,
      was = this.joint
    this.joints.push({ rest: old.clone().multiply(new T.Matrix4().makeTranslation(...p)), parent: was, fn })
    this.joint = this.joints.length - 1
    this.M = new T.Matrix4()
    draw(this)
    this.M = old
    this.joint = was
  }
  vert(p, n, c, u, v, layer) {
    V.set(p[0], p[1], p[2]).applyMatrix4(this.M)
    W.set(n[0], n[1], n[2]).transformDirection(this.M)
    this.pos.push(V.x, V.y, V.z)
    this.nor.push(W.x, W.y, W.z)
    this.bone.push(this.joint)
    // Contact occlusion near the ground, for parts that stand on it.
    const k = this.joint ? 1 : 0.6 + 0.4 * smooth(-1, 4, V.y - this.base)
    this.tint.push(c[0], c[1], c[2], k)
    this.uv.push(u, v, layer)
    return this.pos.length / 3 - 1
  }
  // a,b,c,d counter-clockwise from outside. w,h: size in metres, for the texture.
  quad(a, b, c, d, col, layer = PLATE, w = span(a, b), h = span(a, d)) {
    col = ink(col)
    const n = unit(cross(sub(b, a), sub(d, a))),
      m = METRE[layer]
    // Half or whole repeats, so plate seams land on the edges of big faces.
    const fit = (s) => (s / m < 0.8 ? s / m : max(1, round((s / m) * 2) / 2))
    const u = fit(w),
      v = fit(h),
      o = u < 0.8 ? floor(this.rand() * 8) / 8 : 0
    const i = this.vert(a, n, col, o, 0, layer)
    this.vert(b, n, col, o + u, 0, layer)
    this.vert(c, n, col, o + u, v, layer)
    this.vert(d, n, col, o, v, layer)
    this.ix.push(i, i + 1, i + 2, i, i + 2, i + 3)
  }
  sheet(a, b, c, d, col, layer, w, h) {
    this.quad(a, b, c, d, col, layer, w, h)
    this.quad(b, a, d, c, col, layer, w, h)
  }
  // Box from its centre. taper shrinks the top. cap, top: layer and color of the top face.
  box(p, s, col, layer = PLATE, { r, taper = 1, cap, top = col } = {}) {
    if (r) return this.at(p, r, () => this.box([0, 0, 0], s, col, layer, { taper, cap, top }))
    const w = s[0] / 2,
      h = s[1] / 2,
      d = s[2] / 2
    for (const [ax, sg] of FACES) {
      if (ax === 1 && sg < 0 && !this.joint && this.buried(p[1] - h)) continue
      const q = (u, v) => {
        // u,v in -1..1 seen from outside
        const e =
          ax === 0
            ? [sg * w, v * h, -sg * u * d]
            : ax === 1
              ? [u * w, sg * h, -sg * v * d]
              : [sg * u * w, v * h, sg * d]
        if (e[1] > 0) {
          e[0] *= taper
          e[2] *= taper
        }
        return [p[0] + e[0], p[1] + e[1], p[2] + e[2]]
      }
      this.quad(
        q(-1, -1),
        q(1, -1),
        q(1, 1),
        q(-1, 1),
        ax === 1 && sg > 0 ? top : col,
        ax === 1 ? (cap ?? (layer === WINDOW ? PLATE : layer)) : layer,
        ax === 0 ? s[2] : s[0],
        ax === 1 ? s[2] : s[1]
      )
    }
  }
  buried(y) {
    V.set(0, y, 0).applyMatrix4(this.M)
    return V.y < this.base - 5
  }
  // Local height of the lowest ground under a w by d footprint. sign -1: minus the highest.
  low(x, z, w = 0, d = w, sign = 1) {
    let y = 1e9
    for (const i of [-0.5, 0, 0.5])
      for (const j of [-0.5, 0, 0.5]) {
        V.set(x + i * w, 0, z + j * d).applyMatrix4(this.M)
        y = min(y, sign * (this.ground(V.x, V.z) - V.y))
      }
    return y / (this.size ?? 1)
  }
  // Box standing on the ground: top at y, sunk well below the lowest ground under it.
  plinth(x, y, z, w, d = w, col = 0x8a8178) {
    const b = min(y - 1, this.low(x, z, w, d)) - 2
    this.box([x, (y + b) / 2, z], [w, y - b, d], col, STONE)
  }
  // Footing that rises h above the highest ground under it. Returns the height of its top.
  foot(x, z, w = 2, h = 0.7, col) {
    const top = h - this.low(x, z, w, w, -1)
    this.plinth(x, top, z, w, w, col)
    this.stub(x, z, w * 0.72)
    return top
  }
  // Open prism between two points.
  beam(a, b, w, col, { layer = STEEL, k = w < 0.3 ? 3 : 4, w2 = w, h = w } = {}) {
    const d = unit(sub(b, a)),
      len = span(a, b),
      s = unit(cross(d, abs(d[1]) > 0.95 ? [0, 0, 1] : UP)),
      u = cross(s, d)
    const v = len / METRE[layer],
      e = max(0.2, w / METRE[layer]),
      c = ink(col),
      R = k === 4 ? 0.7071 : 0.5
    const P = (o, t, q) => add(add(o, s, cos(t) * R * q), u, (sin(t) * R * q * h) / w)
    for (let i = 0; i < k; i++) {
      const t0 = ((i + 0.5) / k) * TAU,
        t1 = ((i + 1.5) / k) * TAU,
        t = ((i + 1) / k) * TAU,
        n = add([s[0] * cos(t), s[1] * cos(t), s[2] * cos(t)], u, sin(t))
      const j = this.vert(P(a, t0, w), n, c, 0, 0, layer)
      this.vert(P(b, t0, w2), n, c, 0, v, layer)
      this.vert(P(b, t1, w2), n, c, e, v, layer)
      this.vert(P(a, t1, w), n, c, e, 0, layer)
      this.ix.push(j, j + 1, j + 2, j, j + 2, j + 3)
    }
  }
  // Turned profile on the local Y axis. rows: [y,radius,color,layer]
  lathe(p, rows, k = 16, { from = 0, to = TAU } = {}) {
    let y, r, c0, l0
    for (const [y1, r1, c = c0, layer = l0 ?? PLATE] of rows) {
      c0 = c
      l0 = layer
      if (y !== undefined && (y !== y1 || r !== r1)) {
        const nr = y1 - y,
          ny = r - r1,
          l = hypot(nr, ny),
          m = METRE[layer],
          col = ink(c),
          turns = max(1, round((max(r, r1) * (to - from)) / m)),
          v0 = y / m,
          v1 = v0 + l / m
        let last
        for (let i = 0; i <= k; i++) {
          const a = from + ((to - from) * i) / k,
            s = sin(a),
            q = cos(a),
            n = [(s * nr) / l, ny / l, (q * nr) / l]
          const j = this.vert([p[0] + s * r, p[1] + y, p[2] + q * r], n, col, (turns * i) / k, v0, layer)
          this.vert([p[0] + s * r1, p[1] + y1, p[2] + q * r1], n, col, (turns * i) / k, v1, layer)
          if (i) {
            if (r > 0.05) this.ix.push(last, j, j + 1)
            if (r1 > 0.05) this.ix.push(last, j + 1, last + 1)
          }
          last = j
        }
      }
      y = y1
      r = r1
    }
  }
  // Swept tube with rounded elbows, plus a flange every few metres.
  pipe(pts, r, col, { k = r < 0.4 ? 5 : 7, flange = 0, layer = STEEL, bend = 2.4 * r } = {}) {
    const path = [pts[0]]
    for (let i = 1; i < pts.length - 1; i++) {
      const a = unit(sub(pts[i - 1], pts[i])),
        b = unit(sub(pts[i + 1], pts[i])),
        q = min(bend, span(pts[i - 1], pts[i]) / 2.1, span(pts[i + 1], pts[i]) / 2.1)
      if (a[0] * b[0] + a[1] * b[1] + a[2] * b[2] < -0.985) {
        path.push(pts[i])
        continue
      }
      const s = add(pts[i], a, q),
        e = add(pts[i], b, q)
      for (const t of [0, 0.5, 1]) path.push(mid(mid(s, pts[i], t), mid(pts[i], e, t), t))
    }
    path.push(pts[pts.length - 1])
    let last,
      len = 0,
      side
    const c = ink(col),
      m = METRE[layer]
    path.forEach((p, i) => {
      const d = unit(sub(path[min(i + 1, path.length - 1)], path[max(i - 1, 0)]))
      const u = unit(cross(d, side || (abs(d[1]) > 0.9 ? [1, 0, 0] : UP))),
        w = cross(u, d)
      side = w
      if (i) len += span(p, path[i - 1])
      let first
      for (let j = 0; j <= k; j++) {
        const a = (j / k) * TAU,
          n = add([u[0] * cos(a), u[1] * cos(a), u[2] * cos(a)], w, sin(a)),
          q = this.vert(add(p, n, r), n, c, j / k, len / m, layer)
        first ??= q
        if (i && j) this.ix.push(last + j - 1, q - 1, q, last + j - 1, q, last + j)
      }
      last = first
    })
    if (flange)
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1],
          b = pts[i],
          n = floor(span(a, b) / flange),
          d = unit(sub(b, a))
        for (let j = 1; j <= n; j++) {
          const q = mid(a, b, j / (n + 1))
          this.beam(add(q, d, -0.12), add(q, d, 0.12), r * 2.5, col, { k: 8 })
        }
      }
  }
  // Box truss between two points, w across and h deep.
  truss(a, b, w, h, n, col, t = 0.32) {
    const d = unit(sub(b, a)),
      s = unit(cross(d, abs(d[1]) > 0.9 ? [1, 0, 0] : UP)),
      u = cross(s, d)
    const P = (i, x, y) => add(add(mid(a, b, i / n), s, (x * w) / 2), u, (y * h) / 2)
    for (const x of [-1, 1]) for (const y of [-1, 1]) this.beam(P(0, x, y), P(n, x, y), t, col)
    for (let i = 0; i <= n; i++) {
      for (const x of [-1, 1]) this.beam(P(i, x, -1), P(i, x, 1), t * 0.7, col)
      for (const y of [-1, 1]) this.beam(P(i, -1, y), P(i, 1, y), t * 0.7, col)
      if (i < n) {
        const f = (i % 2) * 2 - 1
        for (const x of [-1, 1]) this.beam(P(i, x, -f), P(i + 1, x, f), t * 0.6, col, { k: 3 })
        this.beam(P(i, -f, -1), P(i + 1, f, -1), t * 0.5, col, { k: 3 })
      }
    }
  }
  // Tapering four-legged lattice tower standing at p.
  mast(p, w0, w1, h, n, col, t = 0.4, d0 = w0, d1 = w1) {
    const P = (i, k) => {
      const f = 1 - (1 - i / n) ** 1.12,
        x = [-1, 1, 1, -1][k & 3],
        z = [-1, -1, 1, 1][k & 3]
      return [
        p[0] + (x * lerp(w0, w1, f)) / 2,
        p[1] + ((h * i) / n) * (1.12 - (0.12 * i) / n),
        p[2] + (z * lerp(d0, d1, f)) / 2,
      ]
    }
    for (let i = 0; i < n; i++)
      for (let k = 0; k < 4; k++) {
        this.beam(P(i, k), P(i + 1, k), t, col)
        this.beam(P(i + 1, k), P(i + 1, k + 1), t * 0.6, col)
        this.beam(P(i, k), P(i + 1, k + 1), t * 0.45, col, { k: 3 })
        this.beam(P(i, k + 1), P(i + 1, k), t * 0.45, col, { k: 3 })
      }
  }
  // Grated walkway with hand rails. rails: bit 1 left, bit 2 right.
  walk(a, b, w = 1.4, col = 0x7a7468, rails = 3) {
    const d = unit(sub(b, a)),
      s = unit(cross(d, UP)),
      l = span(a, b),
      n = max(1, round(l / 3))
    const q = (p, x, y = 0) => add(add(p, s, (x * w) / 2), UP, y)
    this.sheet(q(a, -1), q(a, 1), q(b, 1), q(b, -1), 0x6d6a66, GRATE, w, l)
    for (const x of [-1, 1]) {
      this.beam(q(a, x, -0.12), q(b, x, -0.12), 0.22, col)
      if (!(rails & (x < 0 ? 1 : 2))) continue
      this.beam(q(a, x, 1.1), q(b, x, 1.1), 0.08, 0xc9952c, { k: 3 })
      this.beam(q(a, x, 0.55), q(b, x, 0.55), 0.05, col, { k: 3 })
      for (let i = 0; i <= n; i++)
        this.beam(q(mid(a, b, i / n), x), q(mid(a, b, i / n), x, 1.1), 0.07, col, { k: 3 })
    }
  }
  ringwalk(p, r, w, k, col) {
    // platform round a column
    const q = (t, R, y = 0) => [p[0] + sin(t) * R, p[1] + y, p[2] + cos(t) * R]
    for (let i = 0; i < k; i++) {
      const a = (i / k) * TAU,
        b = ((i + 1) / k) * TAU
      this.sheet(q(a, r + w), q(b, r + w), q(b, r), q(a, r), 0x6d6a66, GRATE, 1.8, w)
      this.beam(q(a, r + w, 1.1), q(b, r + w, 1.1), 0.08, 0xc9952c, { k: 3 })
      this.beam(q(a, r + w), q(a, r + w, 1.1), 0.07, col, { k: 3 })
      this.beam(q(a, r + w, -0.1), q(b, r + w, -0.1), 0.2, col)
      this.beam(q(a, r, -1), q(a, r + w, -0.1), 0.12, col, { k: 3 })
    }
  }
  ladder(p, h, face = 0, col = 0xc9952c) {
    this.at(p, [0, face, 0], () => {
      for (const x of [-0.25, 0.25]) this.beam([x, 0, 0], [x, h, 0], 0.07, col, { k: 3 })
      for (let y = 0.6; y < h; y += 1.2) this.beam([-0.25, y, 0], [0.25, y, 0], 0.05, col, { k: 3 })
    })
  }
  // Halo with a small bright core. blink: [flashes per second, phase] or 0.
  lamp(p, col, size = 1.6, blink = 0) {
    V.set(...p).applyMatrix4(this.M)
    this.halos.push({
      x: V.x,
      y: V.y,
      z: V.z,
      col: ink(col),
      size,
      rate: blink ? blink[0] : 0,
      ph: blink ? blink[1] : 0,
      joint: this.joint,
    })
  }
  // One puff of vapour that leaves p at speed v, over and over
  steam(p, v, size) {
    V.set(...p).applyMatrix4(this.M)
    W.set(...v).applyMatrix3(new T.Matrix3().setFromMatrix4(this.M))
    this.puffs.push([V.x, V.y, V.z, W.x, W.y, W.z, size])
  }
  strip(a, b, w, col) {
    this.beam(a, b, w, col, { layer: GLOW })
  }
  // Light that falls on structures. flicker 0..1. drop: radius of the pool it makes on the ground.
  light(p, col, reach, power = 1, flicker = 0, drop = 0) {
    V.set(...p).applyMatrix4(this.M)
    this.lights.push({ p: V.clone(), col: ink(col), reach, power, flicker, d: 0 })
    if (drop) this.pools.push({ x: V.x, z: V.z, r: drop, col: ink(col) })
  }
  sign(p, w, i, yaw = 0) {
    this.at(p, [0, yaw, 0], () => {
      const h = w / 8,
        y = 0.75 - (i & 3) * 0.25,
        l = SIGN + (i >> 2),
        c = ink(0xffffff),
        n = [0, 0, 1]
      const j = this.vert([-w / 2, -h, 0], n, c, 0, y, l)
      this.vert([w / 2, -h, 0], n, c, 1, y, l)
      this.vert([w / 2, h, 0], n, c, 1, y + 0.25, l)
      this.vert([-w / 2, h, 0], n, c, 0, y + 0.25, l)
      this.ix.push(j, j + 1, j + 2, j, j + 2, j + 3)
      this.box([0, 0, -0.16], [w + 0.3, h * 2 + 0.3, 0.26], 0x2b2b2e, STEEL)
    })
  }
  // Clad building: plinth, corner posts, parapet, roof plant.
  block(p, s, col, layer = RIB, { trim = 0x3a3836, roof = 0.5, lamp = 0xffcf90 } = {}) {
    const [x, y, z] = p,
      [w, h, d] = s,
      r = this.rand
    this.box([x, y + h / 2, z], s, col, layer, { cap: PLATE })
    this.plinth(x, y + 0.8, z, w + 0.8, d + 0.8, 0x857c72)
    // Ground floor at driver height: a lit window band under a canopy, and wall lamps
    if (layer !== WINDOW) this.box([x, y + 2.6, z], [w + 0.3, 3, d + 0.3], col, WINDOW)
    this.box([x, y + 4.3, z], [w + 1.5, 0.35, d + 1.5], trim)
    for (const i of [-1, 1])
      for (const e of [-0.3, 0.3]) {
        this.lamp([x + i * (w / 2 + 0.9), y + 3.9, z + e * d], lamp, 1.2)
        this.lamp([x + e * w, y + 3.9, z + i * (d / 2 + 0.9)], lamp, 1.2)
      }
    for (const i of [-1, 1])
      for (const j of [-1, 1])
        this.box([x + (i * w) / 2, y + h / 2, z + (j * d) / 2], [0.7, h + 0.2, 0.7], trim, STEEL)
    for (const j of [-1, 1]) {
      this.box([x, y + h + 0.1, z + (j * d) / 2], [w + 0.9, 0.9, 0.5], trim)
      this.box([x + (j * w) / 2, y + h + 0.1, z], [0.5, 0.9, d + 0.9], trim)
    }
    for (let i = 0; i < (roof * w * d) / 26; i++) {
      const a = 0.8 + r() * 2.2,
        b = 0.7 + r() * 1.8,
        c = 0.8 + r() * 2.4
      this.box(
        [x + (r() - 0.5) * (w - a - 1), y + h + b / 2, z + (r() - 0.5) * (d - c - 1)],
        [a, b, c],
        [0x6e6862, 0x8a8279, 0x4c4a4c][i % 3],
        MACHINE
      )
    }
  }
}

// ------------------------------------------------------------------ structures
// Local frame of a site: origin on the ground, +x away from the road, y up.
// For over-road pieces the origin is on the centre line, level with the highest
// road under the piece, and +z faces oncoming karts.
// o: {f: +1/-1, the z direction that faces oncoming karts, seed, lift(x,z), road(x,z)}
const PAL = [
  {
    main: 0xb7a084,
    alt: 0x8f3a1e,
    dark: 0x2f2b2d,
    steel: 0x6b5f56,
    hot: 0xff7a1c,
    lamp: 0xffb35a,
    beacon: 0xff3018,
  },
  {
    main: 0xc9d3d6,
    alt: 0xc4491d,
    dark: 0x27323b,
    steel: 0x7f8d97,
    hot: 0x46d4ff,
    lamp: 0xd8f0ff,
    beacon: 0xff3a20,
  },
  {
    main: 0xa3a29c,
    alt: 0x5f7a72,
    dark: 0x2b2a2c,
    steel: 0x665f57,
    hot: 0xffc266,
    lamp: 0xffd08a,
    beacon: 0xff3a20,
  },
  {
    main: 0xb3b8bb,
    alt: 0x3e5b74,
    dark: 0x25282e,
    steel: 0x737a80,
    hot: 0x9fd0ff,
    lamp: 0xffdda6,
    beacon: 0xff3a20,
  },
]
const HULLS = 0xd3d6d2,
  BERM = 0xc4d6de // pressure hulls, and ice heaped against them
const spin = (rate) => (t, m) => m.makeRotationY(t * rate)
// Smooth there-and-back with a pause at both ends, 0..1.
const shuttle = (t, period, ph = 0) => {
  const u = (((t / period + ph) % 1) + 1) % 1
  return smooth(0.06, 0.46, u) - smooth(0.56, 0.96, u)
}

// Parts of the settlement. Hull drum with bevelled ends, ice heaped against a wall, buried module, tank, feed line.
const drum = (k, x, z, y0, y1, R, col, n = 16) =>
  k.lathe(
    [x, 0, z],
    [
      [y0, R * 0.62, 0x34383c, PLATE],
      [y0 + 0.2, R * 0.8],
      [y0 + 1.5, R, col, HULL],
      [y1 - 1.5, R],
      [y1 - 0.2, R * 0.8, 0x34383c, PLATE],
      [y1, R * 0.62],
      [y1, 0],
    ],
    n
  )
const berm = (k, x, z, R, y, n = 13) => {
  const rows = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * TAU,
      w = 0.7 + k.rand() * 0.7,
      h = k.rand() * 1.6 - 0.7
    return [
      [-DEEP, R + 22],
      [y - 5.4, R + 7 * w],
      [y - 1.5 + h, R + 2.8 * w],
      [y + h, R + 0.3],
      [y + h - 0.6, R - 1],
    ].map(([v, r]) => [x + sin(a) * r, v, z + cos(a) * r])
  })
  rows.forEach((p, i) => {
    const q = rows[(i + 1) % n]
    for (let j = 1; j < 5; j++) k.quad(p[j - 1], q[j - 1], q[j], p[j], BERM, ICE)
  })
}
// Half-round module with an airlock at the end that faces -z in its own frame. It is mostly under the ice.
const vault = (k, x, z, L, yaw, col = 0xb4562a) => {
  const g = -k.low(x, z, 6, 6, -1)
  k.stub(x, z, 3.6)
  k.at([x, g + 0.7, z], [0, yaw, 0], () => {
    k.at([0, 0, L / 2], [PI / 2, 0, 0], () => {
      k.lathe(
        [0, 0, 0],
        [
          [-L / 2, 3.9, HULLS, HULL],
          [L / 2, 3.9],
        ],
        12
      )
      for (const y of [-0.42, -0.14, 0.14, 0.42])
        k.lathe(
          [0, y * L, 0],
          [
            [-0.4, 3.9, 0x34383c, PLATE],
            [-0.4, 4.3],
            [0.4, 4.3],
            [0.4, 3.9],
          ],
          12
        )
      k.lathe(
        [0, 0, 0],
        [
          [L / 2, 3.9, 0x34383c, PLATE],
          [L / 2 + 1.2, 2.4],
          [L / 2 + 1.2, 0],
        ],
        12
      )
      k.at([0, 0, 0], [PI, 0, 0], () =>
        k.lathe(
          [0, 0, 0],
          [
            [L / 2, 4.1, col, PLATE],
            [L / 2 + 0.5, 4.1],
            [L / 2 + 0.5, 2.2, 0x34383c],
            [L / 2 + 0.5, 0],
          ],
          12
        )
      )
    })
    k.box([0, 1.1, -1.2], [3.4, 4.4, 1.8], col)
    k.box([0, 1, -2.14], [2.3, 3.3, 0.14], 0xffd9a0, GLOW)
    k.box([0, 1, -2.24], [0.16, 3.4, 0.1], 0x34383c, STEEL)
    for (const s of [-1, 1]) k.lamp([s * 2.1, 3.3, -2.3], 0xffc266, 1.7)
    k.light([0, 2.4, -5], 0xffc27a, 17, 1.1, 0, 10)
  })
}
const tank = (k, x, z, R, P) => {
  const g = -k.low(x, z, R, R),
    y = g + R + 1.4,
    rows = []
  for (let j = 0; j <= 8; j++) {
    const a = -PI / 2 + (j / 8) * PI
    rows.push([y + sin(a) * R, max(0.01, cos(a) * R), j === 4 ? 0xb4562a : HULLS, PLATE])
  }
  k.lathe([x, 0, z], rows, 14)
  k.stub(x, z, R + 0.6)
  k.lathe(
    [x, 0, z],
    [
      [g - DEEP, R * 0.8, 0x8f979b, STONE],
      [g + 1.8, R * 0.8],
      [g + 1.8, 0],
    ],
    12
  )
  for (let j = 0; j < 6; j++) {
    const a = (j * TAU) / 6
    k.beam(
      [x + sin(a) * R * 1.05, g - 3, z + cos(a) * R * 1.05],
      [x + sin(a) * R * 0.99, y + 0.3, z + cos(a) * R * 0.99],
      0.5,
      0x8a9196
    )
  }
  k.lamp([x, y + R + 0.6, z], P.lamp, 1.5)
}
const feed = (k, o, a, b, P) => {
  const pts = [],
    n = 4
  for (const [d, r, c] of [
    [0, 0.5, HULLS],
    [1.3, 0.32, 0xb4562a],
  ]) {
    const q = Array.from({ length: n + 1 }, (_, i) => {
      const x = lerp(a[0], b[0], i / n) + d,
        z = lerp(a[1], b[1], i / n) + d * 0.6
      return [x, o.lift(x, z) + (i % n ? 1.8 : 2.4), z]
    })
    k.pipe(q, r, c, { flange: 5 })
    if (!d)
      for (let i = 1; i < n; i++)
        k.box([q[i][0] + 0.6, q[i][1] - 2.4, q[i][2] + 0.4], [2.6, 4, 0.6], 0x34383c, STEEL)
  }
}
const build = {
  // --- shared
  // Pipe rack over the road: the workhorse bridge. Two bents, a truss and live lines.
  rack(k, o, P) {
    const y = 12.2,
      X = 21.3
    for (const s of [-1, 1]) {
      for (const z of [-3, 3]) {
        const a = k.foot(s * (X + 2.4), z, 2.4),
          b = k.foot(s * (X - 3), z, 2)
        k.beam([s * (X + 2.4), a - 0.2, z], [s * (X - 0.4), y + 4.2, z], 0.75, P.alt)
        k.beam([s * (X - 3), b - 0.2, z], [s * (X - 3), y + 4.2, z], 0.75, P.alt)
        k.beam([s * (X - 3), 5, z], [s * (X + 1.4), 8.6, z], 0.34, P.steel)
        k.beam([s * (X - 3), 8.6, z], [s * (X + 1.4), 5, z], 0.34, P.steel)
      }
      for (const h of [5, 8.6, y]) k.beam([s * (X - 3), h, -3], [s * (X - 3), h, 3], 0.42, P.steel)
      k.box([s * (X - 3), 1.9, 0], [0.4, 2.2, 7.2], 0xffffff, HAZARD)
      k.lamp([s * (X - 3), y - 0.5, 3.5], P.lamp, 1.7)
      k.light([s * (X - 7), y - 1, 4], P.lamp, 17, 0.8, 0, 11)
      const g = k.foot(s * (X - 0.4), -5.6, 3.6, 0.5)
      k.box([s * (X - 0.4), g + 2.1, -5.6], [3.2, 4.2, 3.4], P.main, MACHINE)
      k.box([s * (X - 0.4), g + 4.4, -5.6], [3.6, 0.4, 3.8], P.alt)
      for (const z of [-7.5, -3.7]) k.lamp([s * (X - 0.4), g + 3.7, z], P.lamp, 1.1)
    }
    k.truss([-X - 3, y + 2.1, 0], [X + 3, y + 2.1, 0], 6, 3.7, 11, P.alt, 0.42)
    for (const [i, [z, r, c]] of [
      [-2.1, 0.62, P.main],
      [-0.7, 0.42, P.alt],
      [0.4, 0.42, P.steel],
      [1.7, 0.78, P.main],
    ].entries()) {
      const h = y + 4 + r,
        e = X + 5 + i * 1.1
      k.pipe(
        [
          [-e, -DEEP, z],
          [-e, h, z],
          [-5 - i, h, z],
          [-5 - i, h + 1.9, z],
          [2 + i, h + 1.9, z],
          [2 + i, h, z],
          [e, h, z],
          [e, -DEEP, z],
        ],
        r,
        c,
        { flange: 7 }
      )
    }
    k.walk([-X - 2, y + 0.35, 3.9], [X + 2, y + 0.35, 3.9], 1.4, P.steel)
    k.box([0, y + 0.3, 4.75], [31, 0.9, 0.16], 0xffffff, HAZARD)
    k.sign([0, y + 2.4, 4.8], 11, o.sign ?? 1)
    for (const x of [-9, 0, 9]) k.lamp([x, y - 0.1, 4.9], P.lamp, 1.5)
    k.light([0, y - 0.6, 2], P.lamp, 18, 0.7, 0, 13)
    for (const s of [-1, 1]) k.lamp([s * (X - 0.4), y + 6.4, 0], P.beacon, 2.6, [0.7, s * 0.25])
  },
  // Rail crane straddling the road. The load stays above head room all the way across.
  crane(k, o, P) {
    const H = 21,
      X = 19
    for (const s of [-1, 1]) {
      for (const z of [-6, 6]) {
        k.plinth(s * X, 0.7, z, 2.4, 4.4)
        k.stub(s * X, z, 2.4)
        k.box([s * X, 1.5, z], [1.7, 1.5, 3.6], P.dark, MACHINE)
        k.beam([s * X, 2, z], [s * X, H, z * 0.42], 1.05, P.main, { layer: PLATE, h: 1.3 })
        k.beam([s * X, 2.6, z], [s * X, H * 0.62, -z * 0.62], 0.3, P.steel)
      }
      k.box([s * X, 2.9, 0], [1.1, 1.2, 13.4], P.alt)
      k.box([s * X, H * 0.62, 0], [0.8, 0.9, 7], P.alt)
      k.box([s * X, 2.9, 6.8], [1.9, 1.5, 0.3], 0xffffff, HAZARD)
      k.lamp([s * X, H + 4.2, 0], P.beacon, 2.4, [0.55, s * 0.2 + 0.3])
    }
    k.ladder([X + 0.8, 2.4, 0], H - 3, PI / 2)
    for (const z of [-2.4, 2.4]) {
      k.box([0, H + 1.1, z], [X * 2 + 14, 2.5, 1.1], P.main)
      k.box([0, H + 1.1, z * 1.26], [X * 2 + 13.6, 0.5, 0.12], 0xffffff, HAZARD)
      k.beam([-X - 7, H + 2.5, z], [X + 7, H + 2.5, z], 0.24, P.steel)
    }
    for (const x of [-X - 6.7, X + 6.7]) k.box([x, H + 1.1, 0], [0.8, 1.6, 5.8], P.alt)
    k.sign([0, H + 1.1, 3.2], 10, 6)
    k.move(
      [0, H + 2.6, 0],
      (t, m) => m.makeTranslation(lerp(-13, 13, shuttle(t, 34)), 0, 0),
      () => {
        k.box([0, 0.7, 0], [4.4, 1.1, 6.4], P.dark, MACHINE)
        k.box([-0.9, 1.9, 0.4], [2, 1.5, 3], P.alt)
        k.box([2.6, -2.1, 2.6], [1.9, 2, 1.7], P.main, WINDOW)
        k.move(
          [0, -1, 0],
          (t, m) => m.makeRotationZ(0.045 * sin(t * 0.62)),
          () => {
            for (const x of [-1.5, 1.5])
              for (const z of [-1, 1]) k.beam([x * 0.5, 1, z * 0.5], [x, -4.4, z], 0.07, 0x1b1b1d, { k: 3 })
            k.box([0, -4.7, 0], [4, 0.6, 2.6], 0xffffff, HAZARD)
            k.box([0, -6.1, 0], [6, 2.2, 2.5], P.alt, RIB)
          }
        )
      }
    )
    k.light([0, H - 1, 0], P.lamp, 24, 0.8, 0, 15)
    for (const x of [-8, 8]) k.lamp([x, H - 0.4, 2.9], P.lamp, 1.9)
  },
  // Guyed lattice mast with beacons.
  antenna(k, o, P) {
    const H = o.h ?? 46
    k.plinth(0, 0.7, 0, 4)
    k.stub(0, 0, 3)
    k.mast([0, 0.4, 0], 2.6, 1.1, H, 9, P.alt, 0.26)
    for (let i = 0; i < 3; i++) {
      const a = (i * TAU) / 3 + PI / 2,
        x = max(-2, sin(a) * 13),
        z = cos(a) * 13
      const g = k.foot(x, z, 1.6, 0.5)
      for (const f of [0.55, 0.92]) k.beam([x, g, z], [0, H * f, 0], 0.07, 0x4a4a4c, { k: 3 })
    }
    for (const [y, a] of [
      [0.58, 0],
      [0.7, 2],
      [0.82, 4],
    ])
      k.at([0, H * y, 0], [0, a, 0], () =>
        k.at([0, 0, 1.2], [PI / 2, 0, 0], () =>
          k.lathe(
            [0, 0, 0],
            [
              [0, 1.5, P.main],
              [0.5, 1.4],
              [0.7, 0.3, P.dark],
            ],
            12
          )
        )
      )
    k.beam([0, H, 0], [0, H + 6, 0], 0.16, P.steel)
    k.lamp([0, H + 6.2, 0], P.beacon, 3.4, [0.5, 0.1])
    k.lamp([0, H * 0.55, 0.8], P.beacon, 1.8, [0.5, 0.6])
  },
  // Storage spheres on legs, linked by a gangway.
  spheres(k, o, P) {
    const R = 6.4,
      n = o.n ?? 3,
      Z = (i) => (i - (n - 1) / 2) * 16.5,
      X = (i) => 7 + (i % 2) * 3,
      y = R + 2.6
    for (let i = 0; i < n; i++) {
      k.at([X(i), 0, Z(i)], [0, 0.2 * i, 0], () => {
        const rows = []
        for (let j = 0; j <= 12; j++) {
          const a = -PI / 2 + (j / 12) * PI
          rows.push([y + sin(a) * R, max(0.01, cos(a) * R), j === 6 || j === 7 ? P.alt : P.main])
        }
        k.lathe([0, 0, 0], rows, 22)
        for (let j = 0; j < 8; j++) {
          const a = (j * TAU) / 8
          k.beam(
            [sin(a) * R, -DEEP, cos(a) * R],
            [sin(a) * R * 0.99, y + 0.4, cos(a) * R * 0.99],
            0.5,
            P.steel
          )
          k.beam(
            [sin(a) * R, 0.6, cos(a) * R],
            [sin(a + TAU / 8) * R, y - 1.5, cos(a + TAU / 8) * R],
            0.16,
            P.steel,
            { k: 3 }
          )
        }
        k.ringwalk([0, y + R * 0.8, 0], R * 0.62, 1.3, 12, P.steel)
        k.lathe(
          [0, 0, 0],
          [
            [-DEEP, R * 0.75, 0x857c72, STONE],
            [0.5, R * 0.75],
            [0.5, 0],
          ],
          14
        )
        k.pipe(
          [
            [0, y + R - 0.2, 0],
            [0, y + R + 1.6, 0],
            [R + 1.4, y + R + 1.6, 0],
            [R + 1.4, -DEEP, 0],
          ],
          0.3,
          P.alt
        )
        k.lamp([0, y + R + 2, 0], P.lamp, 1.5)
      })
      k.stub(X(i), Z(i), R + 0.6)
      if (i < n - 1)
        k.walk([X(i), R * 2 + 1.3, Z(i) + 4.6], [X(i + 1), R * 2 + 1.3, Z(i) + 11.9], 1.2, P.steel)
    }
  },

  // --- Io: sulfur refinery and lava taps
  // Derrick over an open vent. A crucible dips into the melt and comes up glowing.
  tap(k, o, P) {
    const H = 36,
      Y = 8.5
    for (const x of [-7, 7])
      for (const z of [-7, 7]) {
        const g = k.foot(x, z, 3)
        k.lathe(
          [x, 0, z],
          [
            [g - 0.1, 1, P.dark],
            [g + 0.6, 1],
            [g + 0.6, 0.75, P.steel, STEEL],
            [Y, 0.75],
          ],
          10
        )
        k.beam([x, 1.5, z], [x > 0 ? 0 : x, Y - 0.6, x > 0 ? z : 0], 0.3, P.steel)
      }
    for (const [z, d] of [
      [-7.2, 3.8],
      [0, 5.4],
      [7.2, 3.8],
    ])
      k.box([0, Y, z], [19, 1, d], P.dark, MACHINE)
    for (const s of [-1, 1]) {
      k.box([0, Y, s * 9.2], [19.2, 1.05, 0.14], 0xffffff, HAZARD)
      k.box([s * 9.6, Y, 0], [0.14, 1.05, 18.4], 0xffffff, HAZARD)
      k.walk([-9.4, Y + 0.6, s * 8.6], [9.4, Y + 0.6, s * 8.6], 1.2, P.steel)
    }
    k.mast([0, Y + 0.4, 0], 11, 2.6, H - Y, 8, P.alt, 0.52)
    k.box([0, H + 1.2, 0], [4.2, 1.4, 4.2], P.dark, MACHINE)
    k.beam([0, H + 1.5, 0], [0, H + 8, 0], 0.3, P.steel)
    k.lamp([0, H + 8.4, 0], P.beacon, 3.4, [0.45, o.seed * 0.3])
    for (const y of [18, 27]) k.lamp([2.6 - y * 0.03, y, 2.8], P.lamp, 1.6)
    // Hanging heat shields, scorched toward the vent
    for (let i = 0; i < 4; i++)
      k.at([0, 0, 0], [0, (i * PI) / 2, 0], () => {
        for (let j = -1; j <= 1; j++)
          k.at([j * 5.1, 4.3, 8.5], [0.34, 0, 0], () => {
            k.box([0, 0, 0], [4.8, 7.4, 0.4], P.main, TILE)
            k.beam([0, 3, -0.3], [0, 4.2, -1.5], 0.24, P.steel)
          })
      })
    k.box([-6, Y + 3.4, -6], [5.4, 5.6, 4.6], P.main, WINDOW)
    k.box([-6, Y + 6.5, -6], [6, 0.6, 5.2], P.alt)
    k.box([6.4, Y + 2.2, -6.4], [4.2, 3.4, 4.2], P.steel, MACHINE)
    k.box([6.2, Y + 2, 6.2], [3.4, 3, 3.4], P.alt, MACHINE)
    k.lathe(
      [0, 0, 0],
      [
        [-DEEP, 8, P.dark, STONE],
        [0.9, 7.6],
        [0.9, 6.4],
        [0.2, 6.3],
      ],
      20
    )
    k.hot(0, 0, 6.5, 0.55)
    k.light([0, 3, 0], P.hot, 24, 2.4, 0.35, 20)
    k.lamp([0, 2.2, 0], P.hot, 12)
    k.move(
      [0, H - 1, 0],
      (t, m) => m.makeTranslation(0, -(H - 6.4) * (1 - shuttle(t, 26, o.seed * 0.31)), 0),
      () => {
        k.box([0, 1.4, 0], [1.6, 1.6, 1], 0xffffff, HAZARD)
        k.lathe(
          [0, -1.6, 0],
          [
            [-2.3, 1, P.dark, TILE],
            [-1.7, 1.6],
            [0.6, 1.9],
            [0.8, 1.9, P.steel],
            [0.8, 1.6],
            [0.3, 1.55, 0xff8a20, GLOW],
            [0.3, 0],
          ],
          12
        )
        for (const x of [-1, 1]) k.beam([x * 0.4, 1.4, 0], [x * 1.8, -1, 0], 0.16, P.steel)
        k.lamp([0, -1.2, 0], P.hot, 5)
      }
    )
    for (const x of [-0.5, 0.5]) k.beam([x, Y - 3, 0], [x * 0.7, H, 0], 0.07, 0x19191b, { k: 3 })
    // Trough carrying melt to the settling pan
    const z = o.f * -16
    k.box([2, 3.4, z], [2.6, 0.4, 16], P.dark, TILE)
    k.box([2, 3.75, z], [2, 0.2, 15.8], 0xff6a12, GLOW)
    for (const s of [-1, 1]) k.box([2 + s * 1.2, 4, z], [0.3, 1.2, 16], P.main, TILE)
    for (const j of [-6, 6]) {
      k.plinth(2, 3.2, z + j, 2.2, 0.9)
      k.stub(2, z + j, 1.2)
    }
    k.lathe(
      [2, 0, z * 1.5],
      [
        [-DEEP, 3.4, P.main, TILE],
        [3, 3.8],
        [3, 3.2],
        [2.4, 3.1, 0xff7a18, GLOW],
        [2.4, 0],
      ],
      16
    )
    k.stub(2, z * 1.5, 3.8)
    k.lamp([2, 3.4, z * 1.5], P.hot, 6)
  },
  // Main plant: columns, open process frame, control block and glowing radiators.
  refinery(k, o, P) {
    const rnd = k.rand,
      col = (x, z, r, H, c) => {
        k.lathe(
          [x, 0, z],
          [
            [-DEEP, r + 1, 0x857c72, STONE],
            [0.8, r + 1],
            [0.8, r + 0.4, P.dark],
            [3, r, c, PLATE],
            [H * 0.45, r],
            [H * 0.47, r * 1.12, P.alt],
            [H * 0.5, r * 1.12],
            [H * 0.52, r * 0.8, c],
            [H, r * 0.8],
            [H + r * 0.5, r * 0.45, P.steel],
            [H + r * 0.6, 0],
          ],
          16
        )
        for (let y = H * 0.22; y < H; y += H * 0.19)
          k.ringwalk([x, y, z], y > H * 0.5 ? r * 0.8 : r, 1.3, 10, P.steel)
        k.ladder([x, 1, z + r + 0.25], H - 2)
        k.pipe(
          [
            [x, H + r * 0.5, z],
            [x, H + 3, z],
            [x - r - 1.6, H + 3, z],
            [x - r - 1.6, -DEEP, z],
          ],
          0.38,
          P.main,
          { flange: 9 }
        )
        k.lamp([x, H + 3.6, z], P.beacon, 2.8, [0.6, x * 0.13])
        k.stub(x, z, r + 1.2)
        for (const f of [0.3, 0.5, 0.72]) k.lamp([x + r + 0.6, H * f + 2, z], P.lamp, 1.4)
      }
    col(12, -20, 3, 47, P.main)
    col(20, -13, 2.3, 38, P.alt)
    col(10, -10, 2, 30, P.main)
    // Process frame
    const up = [5.5, 11, 16.6]
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 3; j++) {
        const x = 4 + j * 6.5,
          z = i * 6.5
        k.beam([x, -DEEP, z], [x, 17, z], 0.55, P.alt)
        for (const y of up) {
          if (i < 3) k.beam([x, y, z], [x, y, z + 6.5], 0.5, P.alt)
          if (j < 2) k.beam([x, y, z], [x + 6.5, y, z], 0.5, P.alt)
        }
        if (j < 1 && i < 3) {
          k.beam([x, 5.5, z], [x, 11, z + 6.5], 0.24, P.steel)
          k.beam([x, 11, z], [x, 16.6, z + 6.5], 0.24, P.steel)
        }
      }
    k.plinth(10.5, 0.4, 9.8, 15, 21.5)
    for (const y of [5.8, 11.3])
      k.sheet([4, y, 0], [17, y, 0], [17, y, 19.5], [4, y, 19.5], 0x6d6a66, GRATE, 13, 19)
    for (let i = 0; i < 9; i++) {
      const y = [0.4, 5.9, 11.4][i % 3],
        z = 3.2 + floor(i / 3) * 6.5,
        x = 7.3 + (i % 2) * 6
      k.lathe(
        [x, y, z],
        [
          [0, 1.7, P.dark],
          [0.5, 1.9, [P.main, P.steel, P.alt][floor(rnd() * 3)], RIB],
          [3.6, 1.9],
          [4.3, 0.9, P.steel],
          [4.4, 0],
        ],
        12
      )
      k.pipe(
        [
          [x, y + 4.2, z],
          [x, y + 4.9, z],
          [10.4, y + 4.9, z],
          [10.4, y + 4.9, z + 3],
        ],
        0.26,
        P.main
      )
    }
    for (const z of [1, 10, 18]) for (const y of [5, 10.6, 16]) k.lamp([3.7, y, z], P.lamp, 1.35)
    k.box([3.5, 7, 9.7], [0.2, 1.2, 19.4], 0xffffff, HAZARD)
    k.sign([3.2, 14.1, 9.7], 15, 0, -PI / 2)
    for (let i = 0; i < 4; i++) k.stub(4, i * 6.5, 1.4)
    // Radiators run dull red at the root: in vacuum, waste heat has nowhere else to go
    for (let i = 0; i < 4; i++)
      k.at([28, 0, -6 + i * 8], [0, 0.32, 0], () => {
        k.box([0, 2.6, 0], [2, 6, 2.2], P.dark, MACHINE)
        k.plinth(0, 0.6, 0, 3)
        for (let j = 0; j < 5; j++)
          k.box(
            [0, 7.6 + j * 3.4, 0],
            [0.24, 3.2, 7],
            [0xff5a18, 0xc42a0c, 0x7c180a, 0x431412, 0x2b1719][j],
            j < 3 ? GLOW : RIB
          )
        for (const z of [-3.5, 0, 3.5]) k.beam([0.1, 4.6, z], [0.1, 23, z], 0.34, P.steel)
      })
    k.block([12, 0, 31], [14, 8.6, 12], P.main, WINDOW, { trim: P.alt, roof: 1.2 })
    k.stub(8, 31, 7)
    k.pipe(
      [
        [5.6, 3, -12],
        [3, 3, -12],
        [3, 3, 27],
        [8, 3, 27],
      ],
      0.5,
      P.main,
      { flange: 6 }
    )
    k.pipe(
      [
        [7.5, 4.4, -8],
        [4.2, 4.4, -8],
        [4.2, 4.4, 1],
      ],
      0.34,
      P.alt,
      { flange: 6 }
    )
    k.light([10, 9, 10], P.lamp, 26, 0.9, 0, 20)
    k.light([26, 8, 6], 0xff4a14, 26, 1.3, 0.12, 18)
  },
  // Hot slag crosses the road in buckets on an inclined truss, into the crusher house.
  conveyor(k, o, P) {
    const A = [-45, 6.5, 0],
      B = [40, 26.5, 0]
    k.truss([A[0], A[1] + 1, 0], [B[0], B[1] + 1, 0], 4.6, 3.4, 20, P.alt, 0.36)
    k.walk([A[0], A[1] + 0.2, 3.2], [B[0], B[1] + 0.2, 3.2], 1.2, P.steel, 2)
    const d = unit(sub(B, A)),
      gap = span(A, B) / 14,
      tilt = Math.atan2(d[1], d[0])
    k.sheet(
      [A[0], A[1] + 0.1, -1.4],
      [A[0], A[1] + 0.1, 1.4],
      [B[0], B[1] + 0.1, 1.4],
      [B[0], B[1] + 0.1, -1.4],
      P.dark,
      RIB
    )
    // The belt repeats every bucket, so moving one pitch and jumping back is seamless.
    k.move(
      A,
      (t, m) => {
        const s = (t * 2.2) % gap
        m.makeTranslation(d[0] * s, d[1] * s, 0)
      },
      () => {
        for (let i = 0; i < 13; i++)
          k.at([d[0] * gap * (i + 0.02), d[1] * gap * (i + 0.02), 0], [0, 0, tilt], () => {
            k.box([0, 0.8, 0], [2.6, 1.1, 2.4], P.dark, TILE, { cap: GLOW, top: 0xff7414, taper: 1.12 })
            k.lamp([0, 1.7, 0], P.hot, 2.6)
          })
      }
    )
    for (const x of [-33, -19.4, 19.4, 31]) {
      const y = lerp(A[1], B[1], (x - A[0]) / (B[0] - A[0])) - 0.9,
        q = (f) => lerp(3.6, 2.2, f / y)
      for (const z of [-1, 1]) {
        const g = k.foot(x, z * 3.6, 2.2)
        k.beam([x, g - 0.2, z * 3.6], [x, y, z * 2.2], 0.62, P.alt)
      }
      for (let h = 4; h < y - 1; h += 5.5) {
        k.beam([x, h, -q(h)], [x, h, q(h)], 0.3, P.steel)
        if (h + 5.5 < y) k.beam([x, h, -q(h)], [x, h + 5.5, q(h + 5.5)], 0.22, P.steel)
      }
      k.lamp([x, y - 0.4, 2.8], P.lamp, 1.5)
    }
    const X = B[0] + 6
    crusher(k, X, P, LAYERS)
    k.at([A[0] - 3, 0, 0], [0, 0, 0], () => {
      // loading hopper
      for (const x of [-4, 3])
        for (const z of [-4, 4]) {
          const g = k.foot(x, z, 1.8)
          k.beam([x, g - 0.2, z], [x, 9, z], 0.6, P.alt)
        }
      k.box([-0.5, 9.8, 0], [9, 4.6, 9.6], P.main, TILE, { taper: 1.18 })
      k.box([-0.5, 6.4, 0], [5, 2.6, 5], P.dark, MACHINE)
      k.light([2, 8, 0], P.hot, 16, 1.4, 0.3, 12)
    })
    k.stub(A[0] - 3, 0, 6)
  },
  pad(k, o, P) {
    pad(k, o, P, LAYERS)
  },
  // Walking beam pump. Beam, cranks and polished rod move together.
  pumpjack(k, o, P) {
    const ph = o.seed * 1.7,
      w = 0.95
    k.plinth(0, 0.6, 0, 4.6, 17.5, 0x857c72)
    k.stub(0, 3, 3)
    k.stub(0, -4, 3)
    for (const x of [-1.5, 1.5]) {
      for (const z of [-2.4, 2.2]) k.beam([x, 0.6, z], [x * 0.4, 8.6, 0], 0.46, P.alt)
      k.beam([x * 0.8, 3.6, -1.3], [x * 0.8, 3.6, 1.3], 0.24, P.steel)
    }
    k.box([0, 1.7, -5.6], [2.6, 2.4, 3], P.dark, MACHINE)
    k.box([0, 1.7, -8], [1.8, 1.7, 1.6], P.alt, RIB)
    k.box([-2.1, 1.6, 5.6], [0.4, 2, 3.4], 0xffffff, HAZARD)
    k.move(
      [0, 9, 0],
      (t, m) => m.makeRotationX(0.22 * sin(t * w + ph)),
      () => {
        k.box([0, 0.1, -0.7], [0.8, 1.1, 11.6], P.alt)
        k.box([0, 0, 0], [1.5, 1.3, 1.5], P.dark, MACHINE)
        k.box([0, -0.5, -6.1], [4, 0.6, 0.7], P.dark, STEEL)
        for (const x of [-1, 1]) k.beam([0, 1.7, 0], [x * 0.2, 0.5, x * 4.6], 0.12, P.steel, { k: 3 })
        // Horse head: a curved face struck from the beam pivot, on two cheek plates
        const q = (x, a, r) => [x, sin(a) * r, cos(a) * r],
          n = 6
        for (let i = 0; i < n; i++) {
          const a = -0.4 + (i * 0.8) / n,
            b = a + 0.8 / n
          k.quad(q(-0.5, a, 6.9), q(0.5, a, 6.9), q(0.5, b, 6.9), q(-0.5, b, 6.9), 0xffffff, HAZARD)
          for (const s of [-1, 1])
            k.sheet(
              q(s * 0.5, a, 6.9),
              q(s * 0.5, b, 6.9),
              [s * 0.5, lerp(-0.4, 0.6, (i + 1) / n), 4.9],
              [s * 0.5, lerp(-0.4, 0.6, i / n), 4.9],
              P.alt,
              PLATE
            )
        }
      }
    )
    k.move(
      [0, 3.2, -5.6],
      (t, m) => m.makeRotationX(t * w + ph),
      () => {
        for (const x of [-1.7, 1.7]) {
          k.box([x, 0.5, 0], [0.3, 3.4, 0.8], P.steel)
          k.box([x * 1.1, -1.3, 0], [0.6, 1.5, 2], P.alt, PLATE, { taper: 0.7 })
          k.box([x, 2, 0], [0.7, 0.5, 0.5], P.dark, MACHINE)
        }
      }
    )
    k.beam([0, 0.4, 6.9], [0, 8.2, 6.9], 0.14, 0x1d1c1e)
    k.lathe(
      [0, 0, 6.9],
      [
        [-1, 0.9, P.steel],
        [1.4, 0.9],
        [1.4, 0.5, P.alt],
        [2.6, 0.5],
        [2.6, 0],
      ],
      10
    )
    k.lamp([0, 10.4, 0], P.lamp, 1)
  },

  // --- Europa: melt station
  // Research station on hydraulic legs. The road runs underneath it.
  station(k, o, P) {
    const y = 12.6,
      dark = ink(P.dark)
    const pod = (x, w, c, big) => {
      const h = big ? 8.2 : 5.6,
        d = big ? 10.5 : 8
      const ring = [
        [-d / 2 + 1.5, 0],
        [d / 2 - 1.5, 0],
        [d / 2, 1.6],
        [d / 2, h - 2],
        [d / 2 - 2, h],
        [-d / 2 + 2, h],
        [-d / 2, h - 2],
        [-d / 2, 1.6],
      ]
      for (let i = 0; i < 8; i++) {
        const a = ring[i],
          b = ring[(i + 1) % 8],
          q = (e, s) => [x + (s * w) / 2, y + e[1], e[0]],
          l = i % 4 === 2 && big ? WINDOW : PLATE
        i < 4
          ? k.quad(q(a, -1), q(a, 1), q(b, 1), q(b, -1), c, l)
          : k.quad(q(b, 1), q(b, -1), q(a, -1), q(a, 1), c, l)
        for (const s of [-1, 1]) {
          const X = x + (s * w) / 2,
            n = [s, 0, 0],
            j = k.vert([X, y + h / 2, 0], n, dark, 0.5, 0.5, MACHINE)
          k.vert(q(a, s), n, dark, a[0] / 6, a[1] / 6, MACHINE)
          k.vert(q(b, s), n, dark, b[0] / 6, b[1] / 6, MACHINE)
          s < 0 ? k.ix.push(j, j + 1, j + 2) : k.ix.push(j, j + 2, j + 1)
          k.beam([X - s * 0.2, y + a[1], a[0]], [X - s * 0.2, y + b[1], b[0]], 0.36, P.dark)
        }
      }
      for (const z of [-1, 1]) {
        if (!big)
          for (let i = 0; i < floor(w / 2.6); i++)
            k.box(
              [x - w / 2 + 1.7 + i * 2.6, y + 2.7, z * (d / 2 + 0.02)],
              [1.5, 1.1, 0.16],
              ((i * 7 + x) | 0) % 3 ? 0xffd9a0 : P.dark,
              ((i * 7 + x) | 0) % 3 ? GLOW : STEEL
            )
        k.strip(
          [x - w / 2 + 0.4, y + 0.2, z * (d / 2 - 1.4)],
          [x + w / 2 - 0.4, y + 0.2, z * (d / 2 - 1.4)],
          0.12,
          P.hot
        )
      }
      for (let i = 0; i < w / 3; i++)
        k.box([x - w / 2 + 1.5 + i * 3, y + h + 0.5, (k.rand() - 0.5) * 3], [1.6, 1, 1.8], P.steel, MACHINE)
    }
    const leg = (x, z) => {
      k.box([x, -0.1, z], [3.4, 1, 4.4], P.dark, STEEL)
      k.plinth(x, -0.2, z, 2.8, 3.6, P.steel)
      k.stub(x, z, 2.2)
      k.lathe(
        [x, 0, z],
        [
          [0.3, 0.62, P.steel, STEEL],
          [6.4, 0.62],
          [6.4, 0.95, P.alt, PLATE],
          [y + 0.4, 0.95],
        ],
        10
      )
      k.box([x, 7, z], [2.3, 0.7, 2.3], 0xffffff, HAZARD)
      k.beam([x, 1, z], [x, y, z * 0.3], 0.3, P.steel)
    }
    pod(0, 20, P.alt, true)
    for (const s of [-1, 1]) {
      pod(s * 17.2, 12, P.main)
      pod(s * 31, 12, P.main)
      k.box([s * 24.1, y + 2.4, 0], [2, 3.6, 4.4], P.dark, RIB)
      for (const z of [-3.3, 3.3]) {
        for (const X of [18.2, 27, 35.5]) leg(s * X, z)
        k.beam([s * 18.2, 7.5, z], [s * 26, y - 0.4, z], 0.26, P.steel)
      }
      k.light([s * 12, y - 1, 0], P.lamp, 20, 1, 0, 13)
      for (const z of [-4, 4]) k.lamp([s * 12, y - 0.3, z], P.lamp, 1.7)
      k.lamp([s * 36, y + 6.4, 0], P.beacon, 2.2, [0.5, 0.5])
      k.sign([0, y + 7.3, s * 5], 10, 2, s > 0 ? 0 : PI)
    }
    // Haunched girder carries the middle pod across the road
    for (const z of [-3.3, 3.3]) {
      k.box([0, y - 0.35, z], [38, 0.9, 0.8], P.dark, STEEL)
      k.box([0, y - 0.35, z * 1.14], [24, 0.55, 0.1], 0xffffff, HAZARD)
    }
    k.lathe(
      [3, y + 8, 0],
      [
        [0, 2.6, P.steel],
        [0.6, 2.6],
        [0.6, 2.4, P.main, PLATE],
        [2.2, 2.1],
        [3.3, 1.1],
        [3.7, 0],
      ],
      14
    )
    k.mast([-5, y + 8, 0], 1.8, 0.6, 15, 7, P.alt, 0.16)
    k.lamp([-5, y + 23.6, 0], P.beacon, 3.2, [0.5, 0])
    k.move([-5, y + 15, 0], spin(1.1), () => k.box([0, 0, 0.7], [4.4, 1.1, 0.4], P.main, RIB))
  },
  // Thermal drill: clad tower, turning string, core racks and the melt pond below it.
  drill(k, o, P) {
    const H = 44
    for (const x of [-5.5, 5.5]) for (const z of [-5.5, 5.5]) k.foot(x, z, 3)
    k.mast([0, 0.4, 0], 11, 5, H, 9, P.alt, 0.55)
    // Insulated cladding on the lower half, open lattice above
    const f = (y) => lerp(5.7, 2.8, 1 - (1 - y / H) ** 1.12)
    for (let i = 0; i < 4; i++)
      k.at([0, 0, 0], [0, (i * PI) / 2, 0], () => {
        const bay = (a, b, c, l) =>
          k.quad(
            [-f(a), a, f(a) + 0.2],
            [f(a), a, f(a) + 0.2],
            [f(b), b, f(b) + 0.2],
            [-f(b), b, f(b) + 0.2],
            c,
            l
          )
        if (i !== 1) bay(6, 14, P.main, PLATE)
        bay(14, 20, P.main, i % 2 ? RIB : WINDOW)
        bay(20, 21.2, 0xffffff, HAZARD)
      })
    k.box([0, H + 1.6, 0], [7, 2.6, 7], P.main)
    k.box([0, H + 3.3, 0], [7.6, 0.8, 7.6], P.alt)
    k.beam([0, H + 3, 0], [0, H + 10, 0], 0.26, P.steel)
    k.lamp([0, H + 10.3, 0], P.beacon, 3.4, [0.5, o.seed * 0.4])
    for (const s of [-1, 1]) k.lamp([s * 3.6, H + 0.4, 3.6], P.lamp, 2)
    k.move([0, 2, 0], spin(2.3), () => {
      k.lathe(
        [0, 0, 0],
        [
          [-1, 0.5, P.steel, STEEL],
          [H - 2, 0.5],
        ],
        8
      )
      for (let y = 3; y < H - 4; y += 3) k.box([0, y, 0], [1.5, 0.7, 1.5], P.dark, MACHINE)
      for (let i = 0; i < 14; i++) {
        const a = i * 0.9,
          b = a + 0.9,
          q = (t, r, h) => [sin(t) * r, h * 0.34, cos(t) * r]
        k.sheet(q(a, 0.5, i), q(a, 1.5, i), q(b, 1.5, i + 1), q(b, 0.5, i + 1), P.steel, STEEL)
      }
    })
    k.move(
      [0, 30, 0],
      (t, m) => m.makeTranslation(0, 8 * sin(t * 0.35 + o.seed), 0),
      () => {
        k.box([0, 0, 0], [4.6, 2.2, 3], 0xffffff, HAZARD)
        k.box([0, 1.6, 0], [3.4, 1.4, 3.6], P.dark, MACHINE)
      }
    )
    k.lathe(
      [0, 0, 0],
      [
        [-DEEP, 8.4, P.dark, STONE],
        [0.9, 7.8],
        [0.9, 6.7],
        [0.2, 6.6],
      ],
      20
    )
    k.hot(0, 0, 6.8, 0.5)
    k.light([0, 2.5, 0], P.hot, 22, 2, 0.08, 17)
    k.lamp([0, 1.6, 0], P.hot, 10)
    k.block([15, 0, 0], [12, 9, 15], P.main, RIB, { trim: P.alt, roof: 1 })
    k.box([8.9, 4, 3], [0.3, 5, 5.4], P.dark, WINDOW)
    k.stub(15, 0, 9)
    // Coil reel on one side, ice cores racked on the other
    const z = -15 * o.f
    for (const x of [-0.6, 4.6])
      for (const s of [-2, 2]) k.beam([x, -DEEP * 0.6, z + s], [x, 5, z], 0.5, P.alt)
    k.plinth(2, 0.5, z, 7, 6)
    k.plinth(0.7, 0.4, -z, 8, 9)
    k.move(
      [2, 5, z],
      (t, m) => m.makeRotationX(t * 0.5),
      () =>
        k.at([0, 0, 0], [0, 0, PI / 2], () => {
          k.lathe(
            [0, 0, 0],
            [
              [-2.4, 0, P.alt],
              [-2.4, 4.2],
              [-2.1, 4.2],
              [-2.1, 3.1, 0x35424c, RIB],
              [2.1, 3.1],
              [2.1, 4.2, P.alt, PLATE],
              [2.4, 4.2],
              [2.4, 0],
            ],
            18
          )
          for (const s of [-2.45, 2.45])
            for (let i = 0; i < 4; i++)
              k.box([0, s, 0], [8, 0.16, 0.7], P.dark, STEEL, { r: [0, (i * PI) / 4, 0] })
        })
    )
    k.stub(2, z, 4)
    k.pipe(
      [
        [4, 1.5, 3],
        [9, 1.5, 3],
      ],
      0.6,
      P.main
    )
    k.pipe(
      [
        [2, 8.2, z],
        [2, 20, z * 0.6],
        [1, 26, z * 0.2],
      ],
      0.22,
      P.dark
    )
    for (let i = 0; i < 5; i++)
      for (let j = 0; j < 4; j++) k.box([-1.5 + j * 1.5, 0.9 + i * 0.95, -z], [0.8, 0.8, 8], 0xa9cbd6, TILE)
    for (const s of [-3, 3]) for (const x of [-2.6, 4]) k.beam([x, -1, s - z], [x, 6, s - z], 0.34, P.alt)
    k.stub(0, -z, 4)
  },
  // A-frame lowering a survey submersible through the ice.
  launch(k, o, P) {
    for (const z of [-7, 7])
      for (const x of [-6, 6]) {
        k.foot(x, z, 2.6)
        k.beam([x, 0.4, z], [x * 0.12, 20, z * 0.9], 0.9, P.alt, { layer: PLATE })
        if (x > 0) k.beam([x * 0.55, 9.4, z * 0.95], [-x * 0.55, 9.4, z * 0.95], 0.4, P.steel)
      }
    k.truss([0, 20.6, -9], [0, 20.6, 9], 2.6, 2.2, 7, P.alt, 0.34)
    for (const z of [-9, 9]) k.lamp([0, 22.6, z], P.beacon, 2.4, [0.5, z * 0.05])
    k.lathe(
      [0, 0, 0],
      [
        [-DEEP, 7.4, P.dark, STONE],
        [1.1, 7.4],
        [1.1, 5.9, 0xffffff, HAZARD],
        [-0.5, 5.9, P.dark, RIB],
      ],
      22
    )
    k.hot(0, 0, 6, 0.35)
    k.light([0, 2, 0], P.hot, 20, 1.9, 0.1, 16)
    k.lamp([0, 1.2, 0], P.hot, 9)
    k.move(
      [0, 20, 0],
      (t, m) => {
        m.makeRotationZ(0.03 * sin(t * 0.8))
        m.setPosition(0, -7 * shuttle(t, 40), 0)
      },
      () => {
        for (const z of [-2.6, 2.6]) k.beam([0, 0.5, z * 0.6], [0, -6.4, z], 0.08, 0x18191b, { k: 3 })
        k.at([0, -8.4, 0], [PI / 2, 0, 0], () => {
          k.lathe(
            [0, 0, 0],
            [
              [-5.4, 0.3, P.dark],
              [-5, 1.1, 0xd6a21c],
              [-3.2, 1.95],
              [2.6, 2.05],
              [4.2, 1.6],
              [4.7, 1.35, 0x14303c, GLASS],
              [5.6, 0.8],
              [5.8, 0],
            ],
            16
          )
          k.lathe(
            [0, 0, 0],
            [
              [-0.9, 2.1, P.dark, STEEL],
              [-0.3, 2.1],
            ],
            16
          )
          for (let i = 0; i < 4; i++)
            k.at([0, -4.6, 0], [0, (i * PI) / 2 + PI / 4, 0], () => k.box([0, 0, 1.9], [0.2, 1.7, 2], P.alt))
        })
        k.box([0, -6.2, 0], [1.5, 0.9, 2.8], 0xd6a21c)
        for (const x of [-1.2, 1.2]) {
          k.box([x * 1.4, -9.6, 1], [0.7, 0.7, 6], P.dark, MACHINE)
          k.lamp([x, -8.8, 5.4], 0xeaffff, 2.2)
        }
      }
    )
    k.block([14, 0, 0], [10, 6.4, 14], P.main, PLATE, { trim: P.alt, roof: 0.8 })
    k.box([8.8, 3, 0], [0.3, 3.4, 8], P.dark, WINDOW)
    k.stub(14, 0, 8)
    k.pipe(
      [
        [9, 5.2, -5],
        [5, 5.2, -5],
        [5, 0.8, -5],
      ],
      0.45,
      P.main,
      { flange: 3 }
    )
  },
  // Aerial ropeway over the road. Tubs run both ways on the same loop.
  ropeway(k, o, P) {
    const E = 58,
      F = 29,
      Y = (x) => (abs(x) < F ? 19 + 4 * (x / F) ** 2 : 23 - (abs(x) - F) * 0.52)
    for (const s of [-1, 1]) {
      const x = s * F
      for (const a of [-2.6, 2.6]) for (const b of [-2.6, 2.6]) k.foot(x + a, b, 2)
      k.mast([x, 0.4, 0], 5.2, 2, 22, 6, P.alt, 0.36)
      k.box([x, 23.2, 0], [1.4, 1, 10], P.main)
      for (const z of [-3.6, 3.6])
        k.at([x, 22.8, z], [PI / 2, 0, 0], () =>
          k.lathe(
            [0, -0.3, 0],
            [
              [0, 0, P.dark],
              [0, 1.1],
              [0.6, 1.1],
              [0.6, 0],
            ],
            12
          )
        )
      k.lamp([x, 24.6, 0], P.beacon, 2.6, [0.6, s * 0.2])
      k.lamp([x, 21.6, 4.6], P.lamp, 1.6)
      k.block([s * (E + 4), 0, 0], [13, 13, 14], P.main, RIB, { trim: P.alt, roof: 0.7 })
      k.box([s * (E - 2.6), 8, 0], [0.4, 5.4, 11], 0xffcf8a, GLOW)
      k.box([s * (E - 2.7), 11.2, 0], [0.6, 1, 12], 0xffffff, HAZARD)
      k.light([s * (E - 6), 8, 0], P.lamp, 18, 1.1, 0, 12)
      k.stub(s * (E + 4), 0, 9)
    }
    for (const z of [-3.6, 3.6])
      for (let i = 0; i < 28; i++) {
        const a = lerp(-E, E, i / 28),
          b = lerp(-E, E, (i + 1) / 28)
        k.beam([a, Y(a), z], [b, Y(b), z], 0.12, 0x1c1d20, { k: 3 })
      }
    for (let i = 0; i < 6; i++) {
      const dir = i % 2 ? 1 : -1,
        ph = floor(i / 2) / 3 + (dir > 0 ? 0.13 : 0)
      k.move(
        [0, 0, dir * 3.6],
        (t, m) => {
          const x = dir * lerp(-E, E, (((t / 38 + ph) % 1) + 1) % 1)
          m.makeRotationZ(0.05 * sin(t * 1.1 + i * 2))
          m.setPosition(x, Y(x), 0)
        },
        () => {
          k.beam([0, 0.2, 0], [0, -2, 0], 0.16, P.dark)
          k.box([0, -0.05, 0], [1.4, 0.3, 0.3], P.dark, STEEL)
          for (const s of [-1, 1]) k.beam([s * 1.5, -3.2, 0], [0, -1.8, 0], 0.12, P.dark)
          k.box([0, -3.9, 0], [3.4, 1.6, 2], P.alt, RIB, { taper: 1.12, cap: TILE, top: 0xbfe3ee })
          k.box([0, -3.3, 0], [3.7, 0.25, 2.3], 0xffffff, HAZARD)
        }
      )
    }
  },
  // Pressurised domes with a lit interior, one large and two small.
  domes(k, o, P) {
    const R = o.R ?? 12
    const dome = (x, z, R) => {
      const rows = [
        [-DEEP, R + 0.9, 0x7f868a, STONE],
        [1.2, R + 0.9],
        [1.2, R + 0.2, P.main, PLATE],
        [2.6, R + 0.2],
      ]
      for (let i = 0; i <= 8; i++) {
        const a = ((i / 8) * PI) / 2
        rows.push([2.6 + sin(a) * R * 0.82, max(0.01, cos(a) * R), 0xffffff, GLASS])
      }
      k.lathe([x, 0, z], rows, 26)
      const q = (a, j) => {
        const b = ((j / 8) * PI) / 2
        return [
          x + sin(a) * cos(b) * (R + 0.08),
          2.6 + sin(b) * (R + 0.08) * 0.82,
          z + cos(a) * cos(b) * (R + 0.08),
        ]
      }
      for (let i = 0; i < 11; i++)
        for (let j = 0; j < 6; j++)
          k.beam(q((i / 11) * TAU, (j * 7) / 6), q((i / 11) * TAU, ((j + 1) * 7) / 6), 0.26, P.main, { k: 3 })
      k.lathe(
        [x, 2.6 + R * 0.8, z],
        [
          [0, R * 0.16, P.main],
          [1, R * 0.16],
          [1.5, 0],
        ],
        12
      )
      k.stub(x, z, R + 1)
      k.lamp([x, 5 + R * 0.82, z], P.beacon, 1.8, [0.5, x * 0.1])
      k.light([x, 3 + R * 0.4, z], o.warm ?? 0xffd49a, R * 2.2, 0.55, 0, R * 1.7)
    }
    dome(R + 3, 0, R)
    dome(R * 0.5 + 3, -R * 1.75, R * 0.5)
    dome(R * 0.5 + 3, R * 1.7, R * 0.45)
    k.box([R + 3, 1.9, R * 1.1], [3.4, 3.4, R], P.main, RIB)
    k.box([R, 1.9, -R * 1.15], [3.4, 3.4, R * 0.7], P.main, RIB)
    k.box([2.2, 2, 0], [2.8, 4, 5], P.alt)
    k.box([0.7, 1.8, 0], [0.3, 3, 3.4], 0xffe2b0, GLOW)
    k.lamp([0.4, 4.6, 0], P.lamp, 1.8)
  },

  // --- Ganymede: a settlement dug into the ice
  // Habitat built across the road. Karts drive through its base, under a rack of pressure hulls.
  gate(k, o, P) {
    const X = 18.6,
      Y = 13.5,
      D = 13
    for (const s of [-1, 1]) {
      k.plinth(s * (X + 12), Y, 0, 24, D * 2, P.main)
      for (const z of [-D + 4, 0, D - 4]) k.stub(s * (X + 6), z, 9)
      k.plinth(s * (X + 0.7), 4.2, 0, 1.8, D * 2 + 1.6, P.steel)
      k.box([s * (X - 0.25), 0.9, 0], [0.12, 0.8, D * 2], 0xffffff, HAZARD)
      k.box([s * (X - 0.15), 4.4, 0], [0.2, 0.5, D * 2], 0xffc878, GLOW)
      for (const z of [-1, 1]) {
        k.plinth(s * (X + 1.2), Y + 2, z * (D + 0.7), 3, 2, P.main)
        k.box([s * X, 5.5, z * (D + 1.8)], [0.7, 9, 0.25], 0xffffff, HAZARD)
        k.lamp([s * (X + 0.9), Y - 1.2, z * (D + 2)], P.lamp, 2.4)
        k.box([s * (X + 13), Y * 0.62, z * (D + 0.15)], [18, 6, 0.6], HULLS, HULL)
        k.box([s * (X + 13), 2.9, z * (D + 0.15)], [20, 3, 0.7], P.alt, MACHINE)
        for (const [y, q, c] of [
          [1, 0.34, P.alt],
          [4.9, 0.24, P.steel],
        ])
          k.pipe(
            [
              [s * (X + 2.8), y, z * (D + 1.9)],
              [s * (X + 24), y, z * (D + 1.9)],
            ],
            q,
            c,
            { flange: 5 }
          )
        for (const j of [6, 13, 20]) {
          k.lamp([s * (X + j), 6, z * (D + 1.9)], P.lamp, 1.5)
          k.strip([s * (X + j), 1.4, z * (D + 1.7)], [s * (X + j), 4.6, z * (D + 1.7)], 0.16, P.lamp)
        }
        k.light([s * (X + 13), 5, z * (D + 6)], P.lamp, 18, 0.9, 0, 13)
        for (const j of [6, 13, 20]) k.plinth(s * (X + j), Y + 1, z * (D + 0.8), 1.3, 1.6, P.main)
      }
      k.light([s * 8, Y - 2, 0], P.lamp, 22, 1.1)
      // Outer ends, seen from other parts of the lap
      k.box([s * (X + 24.1), 4, 0], [0.5, 3, 20], P.alt, MACHINE)
      k.box([s * (X + 24.1), 9, 0], [0.5, 6, 22], HULLS, HULL)
      for (const z of [-9, -3, 3, 9]) k.lamp([s * (X + 24.8), 6.4, z], P.lamp, 1.4)
      // Drive-through walls: ribs, conduits and bulkhead lights at driver height
      for (let z = -D + 2; z < D; z += 4.4) {
        k.box([s * (X - 0.1), 7.6, z], [0.7, 8.4, 0.8], P.steel, STEEL)
        k.lamp([s * (X - 0.5), 6.2, z + 2.2], P.lamp, 1.1)
      }
      for (const [y, q] of [
        [8.6, 0.3],
        [9.6, 0.22],
      ])
        k.pipe(
          [
            [s * (X - 0.5), y, -D],
            [s * (X - 0.5), y, D],
          ],
          q,
          q > 0.25 ? P.alt : P.steel
        )
    }
    k.box([0, Y + 1.8, 0], [X * 2 + 50, 3.6, D * 2 + 2], P.main, STONE)
    k.box([0, Y + 0.35, 0], [X * 2 - 0.4, 0.5, D * 2], P.dark, RIB)
    for (let z = -D + 3; z < D; z += 5) k.box([0, Y - 0.1, z], [X * 2 - 6, 0.3, 0.5], 0xffd9a0, GLOW)
    k.pool([0, 0, 0], 0xffc27a, 17)
    for (const z of [-1, 1]) {
      k.box([0, Y + 1.7, z * (D + 1.2)], [30, 1.5, 0.3], 0xffffff, HAZARD)
      for (let x = -28; x <= 28; x += 8) k.lamp([x, Y + 4.4, z * (D + 1.1)], P.lamp, 1.3)
      k.sign([0, Y + 5.6, z * (D + 0.2)], 20, 4, z > 0 ? 0 : PI)
    }
    // Pressure hulls racked across the roof, three, two and one, in cradles between tall frames
    const y = Y + 3.6,
      frame = 0x8a9196,
      rust = 0xb4562a
    const hull = (x, h, z, L, R, c = HULLS) =>
      k.at([x, h, z], [0, 0, PI / 2], () => {
        k.lathe(
          [0, 0, 0],
          [
            [-L / 2 - R * 0.5, R * 0.25, P.dark, PLATE],
            [-L / 2 - R * 0.42, R * 0.62],
            [-L / 2, R, c, HULL],
            [L / 2, R],
            [L / 2 + R * 0.42, R * 0.62, P.dark, PLATE],
            [L / 2 + R * 0.5, R * 0.25],
            [L / 2 + R * 0.5, 0],
          ],
          14
        )
        for (let i = -1.5; i < 2; i++)
          k.lathe(
            [0, (i * L) / 3.4, 0],
            [
              [-0.6, R, frame, PLATE],
              [-0.6, R + 0.5],
              [0.6, R + 0.5],
              [0.6, R],
            ],
            14
          )
      })
    for (const z of [-9, 0, 9]) hull(z ? -4 : 4, y + 4.6, z, z ? 48 : 40, 4.4, z ? HULLS : 0x7d8a92)
    for (const z of [-4.6, 4.6]) hull(-9, y + 12.6, z, 32, 4.4)
    hull(-13, y + 20.6, 0, 21, 4.4, rust)
    for (const x of [-26, -10, 7, 20]) {
      const h = x === 20 ? 11 : x === 7 ? 19 : 26
      for (const s of [-1, 1]) {
        k.beam([x, y - 3, s * 14.6], [x, y + h, s * (x === 20 ? 10 : x === 7 ? 6 : 3)], 1.1, frame, {
          layer: PLATE,
          h: 1.8,
        })
        k.lamp([x, y + 2.4, s * 15], P.lamp, 1.4)
      }
      k.beam([x, y + h, -6], [x, y + h, 6], 1, frame, { layer: PLATE })
    }
    k.lathe(
      [16, y + 9, 0],
      [
        [-9, 6, P.dark, RIB],
        [0, 6],
        [1, 7.4, HULLS, HULL],
        [7, 7.4],
        [8.4, 5, P.dark, PLATE],
        [8.4, 3.2, frame],
        [14, 3.2, HULLS, HULL],
        [15.4, 1.4, P.dark, PLATE],
        [15.4, 0],
      ],
      16
    )
    for (const s of [-1, 1])
      for (let i = 0; i < 3; i++)
        k.sheet(
          [27 + i * 5, y, s * 3.5],
          [31.4 + i * 5, y, s * 8],
          [31.4 + i * 5, y + 15 - i * 2, s * 8],
          [27 + i * 5, y + 15 - i * 2, s * 3.5],
          0xd6dbda,
          RIB,
          6,
          15
        )
    k.mast([-10, y + 25.4, 0], 4, 1.2, 24, 8, frame, 0.3)
    k.lamp([-10, y + 50, 0], P.beacon, 4.2, [0.4, 0])
    k.lamp([16, y + 25, 0], P.beacon, 2.6, [0.4, 0.5])
    k.light([-6, y + 14, 17], 0xdff2ff, 26, 0.8)
    k.light([-6, y + 14, -17], 0xdff2ff, 26, 0.8)
    for (const z of [-13.4, 13.4]) k.strip([-28, y + 0.5, z], [22, y + 0.5, z], 0.22, 0xbfe9ff)
  },
  // One tall habitat, and the harbour master of the whole moon. Six raking buttresses carry a stack of pressure
  // drums, two radiator wings and a docking yard with a freighter on its hook. It is the silhouette of the lap.
  harbour(k, o, P) {
    const dark = 0x34383c,
      frame = 0x8a9196,
      rust = 0xb4562a
    k.at([23, 0, 0], [0, o.turn, 0], () => {
      const keep = k.M
      k.M = k.M.clone().scale(W.setScalar((k.size = 0.72)))
      berm(k, 0, 0, 17, 4.5)
      k.stub(0, 0, 18)
      k.lathe(
        [0, 0, 0],
        [
          [-DEEP, 16.5, 0x8f979b, STONE],
          [4, 16.5],
          [4, 15.4, HULLS, HULL],
          [10, 14.4],
          [11.2, 12.6, dark, RIB],
          [13, 8, frame, PLATE],
          [13, 5],
        ],
        18
      )
      k.lathe(
        [0, 0, 0],
        [
          [12, 4.6, frame, RIB],
          [101, 4.6],
        ],
        12
      )
      drum(k, 0, 0, 14.5, 28, 10.4, HULLS)
      drum(k, 0, 0, 31.5, 43, 8.8, HULLS)
      drum(k, 0, 0, 52, 72, 11.6, HULLS, 20)
      drum(k, 0, 0, 76, 86, 8.2, HULLS)
      drum(k, 0, 0, 89.5, 98, 10.2, 0xb9bfc0, 18)
      // Collar where the buttresses meet, and the ring frames that tie the drums together
      k.lathe(
        [0, 0, 0],
        [
          [44.6, 5, dark, PLATE],
          [44.6, 11],
          [46, 12.4, rust, PLATE],
          [48.4, 12.4],
          [50, 10.6, dark],
          [50, 5],
        ],
        18
      )
      for (let i = 0; i < 8; i++) {
        const a = ((i + 0.5) / 8) * TAU,
          q = (r, y) => [sin(a) * r, y, cos(a) * r]
        for (const [y, z, r] of [
          [28, 31.5, 7],
          [72, 76, 6.6],
          [86, 89.5, 6.6],
        ])
          k.beam(q(r, y), q(r, z), 0.7, dark)
      }
      for (let i = 0; i < 6; i++) {
        const a = ((i + 0.5) / 6) * TAU,
          q = (r, y, s = 0) => [sin(a) * r + cos(a) * s, y, cos(a) * r - sin(a) * s],
          x = sin(a) * 29,
          z = cos(a) * 29,
          g = k.foot(x, z, 6.4, 1.6, 0x9aa4a8)
        k.beam(q(29, g - 0.4), q(11.4, 47), 2.4, HULLS, { layer: PLATE, h: 4.6, w2: 1.5 })
        k.beam(q(30.4, g + 0.6), q(12.7, 48), 0.5, rust)
        k.beam(q(21.4, 18), q(9.5, 16), 1.1, frame)
        k.beam(q(16.6, 32), q(8.4, 36), 0.9, frame)
        k.beam(q(23, 14), q(16, 5), 1, frame)
        k.strip(q(28.2, 5.5, 1.35), q(13.2, 43, 0.95), 0.2, 0xbfe9ff)
        k.lamp(q(29, g + 2.6), P.lamp, 1.6)
      }
      // Radiator wings, one each side, hung from the collar and the hub
      for (const s of [-1, 1]) {
        const at = (z, y) => [0, y, s * z],
          lo = (z) => 50 + (z - 13) * 0.55,
          hi = (z) => 95 - (z - 13) * 1.02
        for (let i = 0; i < 4; i++) {
          const a = 13 + i * 5.4,
            b = a + 4.9
          k.sheet(
            at(a, lo(a)),
            at(b, lo(b)),
            at(b, hi(b)),
            at(a, hi(a)),
            i % 2 ? 0xdfe4e2 : 0xcdd3d2,
            RIB,
            4.9,
            hi(a) - lo(a)
          )
          k.beam(at(b + 0.25, lo(b) - 1), at(b + 0.25, hi(b) + 1), 0.5, dark)
        }
        k.beam(at(12.4, 48), at(12.4, 97), 0.9, frame)
        k.beam(at(9, 49.5), at(35, 61.5), 0.9, dark)
        k.beam(at(8, 97.4), at(35, 72.2), 0.9, dark)
        for (const f of [0.33, 0.66])
          k.beam(at(12.4, lerp(lo(12.4), hi(12.4), f)), at(34.6, lerp(lo(34.6), hi(34.6), f)), 0.4, frame, {
            k: 3,
          })
        k.pipe([at(6, 55), at(11.8, 55), at(11.8, 92), at(6, 92)], 0.5, rust)
        k.lamp(at(35, 73.4), P.beacon, 2.4, [0.5, s * 0.2 + 0.3])
      }
      // The docking yard: a boom across the top, a freighter on one end, tanks on the other for balance
      k.truss([-37, 101, 0], [52, 101, 0], 5, 5.4, 15, frame, 0.5)
      k.lathe(
        [0, 0, 0],
        [
          [98, 6, dark, RIB],
          [104.5, 6],
          [105.5, 4.4, HULLS, HULL],
          [113, 4.4],
          [114.6, 2, dark, PLATE],
          [114.6, 0],
        ],
        14
      )
      k.walk([-34, 98.6, 3.6], [49, 98.6, 3.6], 1.4, frame)
      for (let x = -32; x < 50; x += 9) k.lamp([x, 98.4, 2.8], 0xdff2ff, 1.5)
      k.strip([8, 98.1, -1], [50, 98.1, -1], 0.28, 0xbfe9ff)
      k.mast([0, 114.4, 0], 3.4, 1, 24, 8, frame, 0.32)
      k.beam([0, 138, 0], [0, 150, 0], 0.3, frame)
      k.lamp([0, 150.4, 0], P.beacon, 5, [0.4, 0])
      k.lamp([0, 126, 1], P.beacon, 2, [0.4, 0.5])
      for (const [x, s] of [
        [-35, 1],
        [50, 1],
      ])
        for (const z of [-2, 2]) k.beam([0, 137, 0], [x, 103.6, z], 0.16, 0x9aa0a4, { k: 3 })
      for (const [y, a] of [
        [119, 0.4],
        [124, 2.6],
      ])
        k.at([0, y, 0], [0, a, 0], () =>
          k.at([0, 0, 1.8], [1.25, 0, 0], () =>
            k.lathe(
              [0, 0, 0],
              [
                [0, 0.3, dark],
                [0.4, 2.2, HULLS, PLATE],
                [1.2, 3.1],
                [1.1, 2.9],
                [0.5, 0.2],
              ],
              12
            )
          )
        )
      for (const z of [-3.1, 3.1])
        k.at([-31, 96, z], [0, 0, PI / 2], () =>
          k.lathe(
            [0, 0, 0],
            [
              [-6, 0.2, HULLS, PLATE],
              [-5, 2],
              [-4, 2.6],
              [4, 2.6],
              [5, 2],
              [6, 0.2],
            ],
            10
          )
        )
      k.box([-31, 101, 0], [5, 7, 7], rust, MACHINE)
      k.lamp([-38, 101, 0], P.beacon, 3, [0.7, 0.5])
      // Freighter, nose up in the clamps
      k.at([43, 0, 0], [0, 0.5, 0], () => {
        k.lathe(
          [0, 0, 0],
          [
            [68.4, 3.1, dark, PLATE],
            [71.4, 1.6],
            [72.4, 3.6, frame],
            [76, 4.6, 0xffffff, TILE],
            [88, 4.6],
            [88, 4.4, HULLS, HULL],
            [93.4, 3.6],
            [96, 1.8, rust, PLATE],
            [98.4, 1.5],
          ],
          14
        )
        for (let i = 0; i < 4; i++) {
          const a = ((i + 0.5) / 4) * TAU,
            q = (r, y) => [sin(a) * r, y, cos(a) * r]
          k.beam(q(4.4, 82), q(7.6, 69), 0.55, frame)
          k.beam(q(4.4, 74), q(7.6, 69), 0.4, frame)
          k.box(q(7.6, 68.6), [2, 0.5, 2], dark)
        }
        for (const x of [-1, 1]) {
          k.beam([x * 4.4, 99, 0], [x * 4.7, 89, 0], 0.8, rust)
          k.box([x * 4.9, 88.6, 0], [1, 1.6, 3.4], 0xffffff, HAZARD)
        }
        k.lamp([0, 68, 0], 0x8fd8ff, 4.2)
        k.lamp([4.8, 90, 2], P.beacon, 1.8, [1, 0.2])
        k.light([0, 86, 9], 0xdff2ff, 22, 1.1)
      })
      k.light([10, 20, 16], P.lamp, 30, 1)
      k.light([-9, 56, 17], 0xdff2ff, 30, 1)
      k.light([10, 96, 12], P.lamp, 26, 0.9)
      for (const a of [0, 2.1, 4.2]) k.light([sin(a) * 24, 5, cos(a) * 24], P.lamp, 24, 0.9, 0, 22)
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * TAU
        k.lamp([sin(a) * 12.7, 50.6, cos(a) * 12.7], P.lamp, 1.5)
      }
      k.M = keep
      k.size = 1
    })
    // At its feet: buried modules, propellant tanks and the lines that feed them
    vault(k, 1.4, -9, 14, PI / 2 - 0.25)
    vault(k, 2.6, 14, 13, 1.8, rust)
    tank(k, 46, -22, 5.2, P)
    tank(k, 50, 16, 4.6, P)
    tank(k, 56, -6, 4, P)
    for (const [a, b] of [
      [
        [46, -22],
        [34, -8],
      ],
      [
        [50, 16],
        [34, 7],
      ],
      [
        [56, -6],
        [36, 0],
      ],
    ])
      feed(k, o, a, b, P)
  },
  // A smaller group of habitats: stacks of pressure drums held by ribs, linked by tubes, with their feet in the ice.
  habitats(k, o, P) {
    const r = random(o.seed * 71 + 5),
      frame = 0x8a9196,
      dark = 0x34383c,
      rust = 0xb4562a
    const list = [
      [12, -24, 6.4, 25, 0],
      [32, -3, 8, 49, 1],
      [13, 17, 5.8, 19, 0],
      [38, 27, 6.6, 33, 0],
      [54, -22, 7.4, 41, 1],
    ].slice(0, o.n ?? 5)
    list.forEach(([x, z, R, H, wing], n) => {
      const g = o.lift(x, z)
      berm(k, x, z, R + 1.6, g + 2.4 + r())
      k.stub(x, z, R + 2.4)
      k.lathe(
        [x, g, z],
        [
          [-DEEP, R + 1.4, 0x8f979b, STONE],
          [3, R + 1.4],
          [4.6, R - 0.6, dark, RIB],
        ],
        14
      )
      k.lathe(
        [x, g, z],
        [
          [4, R * 0.42, frame, RIB],
          [H, R * 0.42],
        ],
        10
      )
      let y = 5,
        i = 0
      const tops = []
      while (y < H - 5) {
        const h = min(H - y, [9, 6.5, 12][floor(r() * 3)]),
          q = R * (1 - (0.2 * y) / H) * (i % 2 ? 0.84 : 1)
        drum(k, x, z, g + y, g + y + h, q, (n + i) % 3 === 2 ? 0x7d8a92 : HULLS, 14)
        tops.push([y + h, q])
        y += h + 1.6
        i++
      }
      // Ribs run from footings in the ice to a ring round the upper drum
      const e = tops[max(0, tops.length - 2)][0]
      for (let j = 0; j < (wing ? 6 : 5); j++) {
        const a = ((j + 0.3) / (wing ? 6 : 5)) * TAU,
          q = (d, y) => [x + sin(a) * d, y, z + cos(a) * d]
        k.beam(
          q(R + 5.6, k.low(x + sin(a) * (R + 5.6), z + cos(a) * (R + 5.6), 2) - 1.5),
          q(R + 0.5, g + e * 0.62),
          1.1,
          frame,
          { layer: PLATE, h: 2 }
        )
        k.beam(q(R + 0.5, g + e * 0.62), q(R * 0.9, g + e + 0.6), 1, frame, { layer: PLATE, h: 1.7 })
        k.stub(...[0, 2].map((i) => q(R + 5.6, 0)[i]), 1.6)
        if (j % 2) k.strip(q(R + 5.4, g + 3.2), q(R + 1.5, g + e * 0.57), 0.16, P.lamp)
      }
      k.lathe(
        [x, g + e, z],
        [
          [0, R * 0.92, dark, PLATE],
          [0.2, R + 0.5, rust],
          [1.5, R + 0.5],
          [1.7, R * 0.6, dark],
        ],
        14
      )
      const top = g + y - 1.6
      k.lathe(
        [x, top, z],
        [
          [0, R * 0.5, dark, RIB],
          [1.6, R * 0.5],
          [2.4, 1.4, frame, PLATE],
          [4, 1.4],
          [4, 0],
        ],
        10
      )
      k.beam([x, top + 3.6, z], [x, top + 13 + r() * 6, z], 0.26, frame)
      k.lamp([x, top + 13, z], P.beacon, 3.4, [0.4, n * 0.27])
      k.lamp([x + R * 0.5, top + 2.6, z], P.lamp, 1.6)
      if (wing)
        for (const s of [-1, 1]) {
          const w = (d, y) => [x + d * s * 0.8, y, z + d * s * 0.6],
            a = g + H * 0.42,
            b = g + H * 0.86
          for (let i = 0; i < 2; i++) {
            const p = R + 0.8 + i * 4.6,
              q = p + 4.2
            k.sheet(
              w(p, a + i * 2),
              w(q, a + i * 2 + 2),
              w(q, b - i * 3.4 - 3),
              w(p, b - i * 3.4),
              0xd6dbda,
              RIB,
              4.2,
              b - a
            )
          }
          k.beam(w(R * 0.4, a + 0.2), w(R + 10, a + 4.2), 0.5, dark)
          k.beam(w(R * 0.4, b + 1), w(R + 10, b - 6.6), 0.5, dark)
          k.beam(w(R + 9.7, a + 3), w(R + 9.7, b - 5.4), 0.4, dark)
        }
    })
    // Pressurised walkways between them
    for (const [a, b, y] of [
      [0, 1, 15],
      [1, 3, 22],
      [2, 1, 11],
      [1, 4, 29],
    ].slice(0, (o.n ?? 5) - 1)) {
      const p = list[a],
        q = list[b],
        A = [p[0], o.lift(p[0], p[1]) + y, p[1]],
        B = [q[0], o.lift(p[0], p[1]) + y, q[1]]
      k.beam(A, B, 3.2, HULLS, { layer: HULL, k: 8 })
      const d = unit(sub(B, A))
      for (let i = 1; i < 5; i++) {
        const c = mid(A, B, i / 5)
        k.beam(add(c, d, -0.3), add(c, d, 0.3), 3.9, dark, { k: 8, layer: PLATE })
      }
      k.beam(add(A, UP, -2.4), add(B, UP, -2.4), 0.5, frame)
    }
    vault(k, 1.6, -7.5, 16, PI / 2 - 0.12)
    vault(k, 2.2, 31, 15, PI / 2 + 0.2, rust)
    tank(k, 58, 8, 4.8, P)
    tank(k, 30, -34, 4.2, P)
    feed(k, o, [58, 8], [39, -1], P)
    feed(k, o, [30, -34], [32, -10], P)
    k.light([14, 8, -4], P.lamp, 34, 0.9, 0, 24)
    k.light([44, 30, 8], 0xdff2ff, 34, 0.8)
    k.light([24, 40, -12], 0xdff2ff, 30, 0.8)
  },
  // Electromagnetic launcher climbing over the road.
  driver(k, o, P) {
    const A = [-120, o.lift(-120, 0) + 4, 0],
      B = [150, 50, 0],
      n = 22,
      d = unit(sub(B, A)),
      L = span(A, B),
      tilt = Math.atan2(d[1], d[0])
    k.truss(add(A, UP, -1.7), add(B, UP, -1.7), 4.4, 3.2, 32, P.steel, 0.4)
    for (const z of [-1.1, 1.1]) k.beam([A[0], A[1] + 0.3, z], [B[0], B[1] + 0.3, z], 0.4, P.main)
    for (let i = 0; i <= n; i++) {
      const p = mid(A, B, i / n),
        R = 3.3
      k.at(p, [0, 0, tilt], () => {
        for (let j = 0; j < 8; j++) {
          const q = (e, x, c = ((j + e) / 8) * TAU) => [x, 1.5 + cos(c) * R, sin(c) * R]
          k.beam(q(0.5, 0), q(1.5, 0), 0.9, j === 0 || j === 3 ? P.dark : P.alt, { layer: MACHINE, h: 0.6 })
          k.beam(q(0.5, 0.62), q(1.5, 0.62), 0.13, 0x9fe0ff, { layer: GLOW, k: 3 })
        }
      })
      if (p[1] > 26 && i % 2) k.lamp([p[0], p[1] + 5.6, 0], P.beacon, 2.2, [0.6, i * 0.1])
      // A bent under every other coil, wherever it would not stand on a road
      if (i % 2 === 0 || o.road(p[0], 0) < NEAR + 3) continue
      const g = o.lift(p[0], 0),
        w = (y) => 2.2 + (p[1] - 3 - y) * 0.12
      for (const z of [-1, 1]) {
        k.beam([p[0], k.low(p[0], z * w(g), 1.4) - 2, z * w(g)], [p[0], p[1] - 3, z * 2], 0.9, P.main, {
          layer: STONE,
        })
        k.stub(p[0], z * w(g), 1.4)
      }
      for (let y = g + 7; y < p[1] - 4; y += 9) k.beam([p[0], y, -w(y)], [p[0], y, w(y)], 0.45, P.steel)
    }
    for (const s of [-1, 1]) {
      const x = s * 19.4,
        y = lerp(A[1], B[1], (x - A[0]) / (B[0] - A[0])),
        g = o.lift(x, 0)
      k.box([x, y - 4, 0], [2, 1.4, 7], P.main, STONE)
      k.lamp([x - s * 1.4, y - 4.4, 3.6], P.lamp, 1.8)
      for (const z of [-1, 1]) {
        k.foot(x, z * 5, 3, g + 1)
        k.beam([x, g, z * 5], [x, y - 3, z * 2.2], 1.1, P.main, { layer: STONE })
      }
    }
    k.light([0, 19, 3], P.lamp, 18, 0.8, 0, 14)
    // Sled: constant thrust up the rail, gone at the muzzle, back in the breech after a pause
    k.move(
      A,
      (t, m) => {
        const u = clamp(((t % 14) - 3) / 4.6),
          s = u * u * L
        m.makeRotationZ(tilt)
        if (u >= 1) m.scale(V.set(0.001, 0.001, 0.001))
        m.setPosition(d[0] * s, d[1] * s, 0)
      },
      () => {
        k.at([0, 1.4, 0], [0, 0, -PI / 2], () =>
          k.lathe(
            [0, 0, 0],
            [
              [-4, 0, P.dark],
              [-4, 1.5],
              [-3, 1.7, P.main],
              [3, 1.7, P.alt],
              [6, 0.7],
              [7.4, 0.1],
            ],
            12
          )
        )
        k.lamp([-4.6, 1.4, 0], 0x9fe0ff, 9)
      }
    )
    const x = A[0] - 7,
      g = A[1] - 4
    k.block([x, g, 0], [20, 14, 17], P.main, STONE, { trim: P.dark, roof: 1 })
    for (const z of [-1, 1]) k.box([x, g + 9, z * 8.7], [15, 6, 0.5], P.alt, WINDOW)
    k.stub(x, 0, 12)
    k.lamp([B[0], B[1] + 6.4, 0], P.beacon, 3.6, [1.1, 0])
  },
  // Monorail viaduct along o.curve, in world space.
  rail(k, o, P) {
    const { curve, len } = o,
      n = ceil(len / 7),
      m = round(len / 24),
      q = new T.Vector3(),
      g = new T.Vector3()
    const at = (u) => {
      curve.getPointAt(clamp(u), q)
      return [q.x, q.y, q.z]
    }
    for (let i = 0; i < n; i++) {
      const a = at(i / n),
        b = at((i + 1) / n)
      k.beam(a, b, 1.1, P.main, { layer: STONE, h: 1.7 })
      k.beam(add(a, UP, 1.1), add(b, UP, 1.1), 0.42, P.steel)
    }
    for (let i = 0; i <= m; i++) {
      const p = at(i / m)
      if (o.road(p[0], p[2]) < NEAR) continue
      const y = o.ground(p[0], p[2]),
        h = p[1] + 4 - y
      curve.getTangentAt(clamp(i / m), g)
      k.base = y
      k.box([p[0], y - 6 + h / 2, p[2]], [2.2, h, 2.2], P.main, STONE, { taper: 0.75 })
      k.box([p[0], p[1] - 2.2, p[2]], [5, 1.8, 2], P.main, STONE, { r: [0, Math.atan2(g.x, g.z), 0] })
      k.stub(p[0], p[2], 1.7)
      k.lamp([p[0], p[1] - 3.6, p[2]], P.lamp, 1.3)
    }
    const X = new T.Vector3(),
      Y = new T.Vector3(),
      Z = new T.Vector3(),
      S = new T.Vector3()
    // Curve lookups allocate, so the train reads a table: about one point a metre
    const N = ceil(len),
      track = Array.from({ length: N + 1 }, (_, i) => curve.getPointAt(i / N))
    const along = (u, out) => {
      const f = clamp(u) * N,
        i = min(N - 1, floor(f))
      return out.lerpVectors(track[i], track[i + 1], f - i)
    }
    for (let c = 0; c < 4; c++)
      k.move(
        [0, 0, 0],
        (t, m) => {
          const u = (shuttle(t, 46) * (len - 46) + 4 + c * 11.4) / len
          along(u - 3 / len, S)
          along(u + 3 / len, Z)
            .sub(S)
            .normalize()
          along(u, S)
          X.crossVectors(Y.set(0, 1, 0), Z).normalize()
          Y.crossVectors(Z, X)
          m.makeBasis(X, Y, Z)
          m.setPosition(S.x, S.y + 1.2, S.z)
        },
        () => {
          k.box([0, 1.9, 0], [3, 2.9, 10.6], c % 3 ? P.main : P.alt, PLATE, { taper: 0.94 })
          for (const s of [-1, 1]) {
            k.box([s * 1.5, 2.3, 0], [0.12, 1, 9], 0xffd49a, GLOW)
            k.box([s * 1.46, 1.1, 0], [0.16, 0.4, 10.4], P.alt)
          }
          k.box([0, 0.1, 0], [2.2, 1.4, 8], P.dark, MACHINE)
          if (c % 3) return k.box([0, 3.6, 0], [1.6, 0.7, 5], P.steel, MACHINE)
          const e = c ? 1 : -1
          k.box([0, 2.2, e * 5.4], [2.4, 1.3, 0.3], 0x10181e, STEEL)
          for (const s of [-1, 1]) k.lamp([s * 1, 1, e * 5.7], c ? 0xfff0d0 : 0xff4030, 2.2)
        }
      )
  },

  // --- Callisto: observatory and depot
  // Steerable telescopes. They track one target together and re-point twice a minute.
  scope(k, o, P) {
    const R = o.R ?? 13,
      Y = R * 0.98,
      aim = (i) => 0.9 * sin(i * 2.4),
      track = (t) => lerp(aim(floor(t / 34)), aim(floor(t / 34) + 1), smooth(0.62, 1, t / 34 - floor(t / 34)))
    k.lathe(
      [0, 0, 0],
      [
        [-DEEP, R * 0.62, P.main, STONE],
        [1.1, R * 0.62],
        [1.1, R * 0.56, P.steel, STEEL],
        [1.5, R * 0.56],
        [1.5, R * 0.5],
        [1.1, R * 0.5, P.main, STONE],
        [1.1, 0],
      ],
      24
    )
    k.stub(0, 0, R * 0.66)
    k.move(
      [0, 1.4, 0],
      (t, m) => m.makeRotationY(track(t) + o.seed * 0.02),
      () => {
        for (const s of [-1, 1]) {
          for (const z of [-1, 1]) {
            k.beam([s * R * 0.36, 0.4, z * R * 0.38], [s * R * 0.32, Y, 0], 0.62, P.main)
            k.box([s * R * 0.36, 0.4, z * R * 0.38], [1.3, 1.1, 2], P.dark, MACHINE)
          }
          k.beam([s * R * 0.36, 0.6, -R * 0.38], [s * R * 0.36, 0.6, R * 0.38], 0.55, P.main)
          k.beam([s * R * 0.35, Y * 0.5, -R * 0.2], [s * R * 0.35, Y * 0.5, R * 0.2], 0.36, P.steel)
          k.box([s * R * 0.32, Y, 0], [1.7, 1.9, 1.9], P.dark, MACHINE)
          k.beam([-R * 0.36, 0.6, s * R * 0.38], [R * 0.36, 0.6, s * R * 0.38], 0.55, P.main)
        }
        k.box([0, 2.6, 0], [R * 0.46, 3.6, R * 0.36], P.main, WINDOW)
        k.move(
          [0, Y, 0],
          (t, m) => m.makeRotationX(0.72 + 0.22 * track(t * 0.97 + 9)),
          () => {
            k.beam([-R * 0.32, 0, 0], [R * 0.32, 0, 0], 1.1, P.steel)
            const y = (r) => (r * r) / (R * 1.75) + 1.2,
              rows = [],
              back = []
            for (let i = 0; i <= 6; i++) {
              const r = (i / 6) * R
              rows.unshift([y(r), max(0.02, r), 0xd6d8d6])
              back.push([y(r) - 0.35 - (1 - i / 6) * 1.2, max(0.02, r), P.steel, RIB])
            }
            k.lathe([0, 0, 0], rows, 28)
            k.lathe([0, 0, 0], back, 28)
            k.lathe(
              [0, 0, 0],
              [
                [y(R) - 0.35, R, P.alt],
                [y(R) - 0.35, R + 0.25],
                [y(R), R + 0.25],
                [y(R), R],
              ],
              28
            )
            for (let i = 0; i < 14; i++) {
              const a = (i / 14) * TAU,
                q = (r, h) => [sin(a) * r, h, cos(a) * r]
              k.beam(q(1.4, -1.4), q(R * 0.92, y(R * 0.92) - 0.6), 0.22, P.steel, { k: 3 })
              k.beam(q(R * 0.5, y(R * 0.5) - 1), q(R * 0.5, -0.3), 0.16, P.steel, { k: 3 })
            }
            for (let i = 0; i < 4; i++) {
              const a = (i * PI) / 2 + PI / 4
              k.beam([sin(a) * R * 0.72, y(R * 0.72), cos(a) * R * 0.72], [0, R * 0.82, 0], 0.24, P.main, {
                k: 3,
              })
            }
            k.lathe(
              [0, R * 0.76, 0],
              [
                [0, 0.3, P.dark, MACHINE],
                [0, 1.2],
                [1.6, 1.2],
                [2, 0.6, P.alt],
                [2.1, 0],
              ],
              12
            )
            k.box([0, -1.6, -1.2], [4, 2.6, 3.6], P.dark, MACHINE)
            k.lamp([0, R * 0.76 + 2.4, 0], P.beacon, 2.4, [0.4, o.seed * 0.2])
          }
        )
      }
    )
    k.lamp([R * 0.5, 4.6, R * 0.4], P.lamp, 1.5)
  },
  // Optical dome on a drum, slit open to the sky.
  dome(k, o, P) {
    const R = 9.5,
      Y = 9,
      slit = 0.3,
      rows = []
    k.lathe(
      [0, 0, 0],
      [
        [-DEEP, R + 1.8, P.main, STONE],
        [1, R + 1.8],
        [1, R, P.main, RIB],
        [Y - 1.4, R],
        [Y - 1.4, R + 0.7, P.alt, PLATE],
        [Y, R + 0.7],
        [Y, R],
      ],
      28
    )
    k.stub(0, 0, R + 2)
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU
      k.box(
        [sin(a) * (R + 0.05), 4.6, cos(a) * (R + 0.05)],
        [2.4, 1.5, 0.3],
        i % 3 ? 0xffd9a0 : P.dark,
        i % 3 ? GLOW : STEEL,
        { r: [0, a, 0] }
      )
    }
    k.ringwalk([0, Y - 1.3, 0], R + 0.7, 1.4, 20, P.steel)
    for (let i = 0; i <= 8; i++) {
      const a = ((i / 8) * PI) / 2
      rows.push([sin(a) * R, max(0.02, cos(a) * R), P.main])
    }
    k.move(
      [0, Y, 0],
      (t, m) => m.makeRotationY(0.8 * sin(t * 0.045) + PI * 0.8),
      () => {
        k.lathe([0, 0, 0], rows, 26, { from: slit, to: TAU - slit })
        k.lathe([0, 0, 0], rows.map(([y, r]) => [y * 0.93, r * 0.93, 0x151a24, STEEL]).reverse(), 12)
        const q = (s, j) => {
          const a = ((j / 8) * PI) / 2
          return [sin(s * slit) * cos(a) * (R + 0.25), sin(a) * (R + 0.25), cos(slit) * cos(a) * (R + 0.25)]
        }
        for (const s of [-1, 1]) for (let j = 0; j < 8; j++) k.beam(q(s, j), q(s, j + 1), 0.6, P.alt)
        k.at([0, 1.2, 0], [0.75, 0, 0], () =>
          k.lathe(
            [0, 0, 0],
            [
              [1, 2.1, P.dark, STEEL],
              [R * 0.98, 2.1, P.main],
              [R * 0.98, 1.8, 0x0b0e14],
              [R * 0.6, 1.8],
            ],
            16
          )
        )
      }
    )
    k.light([0, Y + 3, 0], 0xff5a3a, 9, 0.7)
    k.block([R + 8, 0, 3], [12, 6, 10], P.main, WINDOW, { trim: P.alt, roof: 0.6 })
    k.stub(R + 8, 3, 7)
    k.lamp([-R - 1, Y + 0.4, 0], P.lamp, 1.6)
    k.light([-R - 3, 6, 0], P.lamp, 16, 0.8, 0, 13)
  },
  // Fixed bowl: raised rim, three masts and a receiver hung on cables.
  bowl(k, o, P) {
    const R = 27,
      H = 44,
      Y = 9,
      rows = [],
      rim = (t, y, r = R + 0.6) => [sin(t) * r, y, cos(t) * r]
    for (let i = 0; i <= 7; i++) {
      const r = R * (1 - i / 7)
      rows.push([Y * (r / R) ** 2 + 0.7, max(0.02, r), 0xc4c8c8])
    }
    k.lathe([0, 0, 0], rows, 40)
    k.lathe(
      [0, 0, 0],
      [
        [Y * 0.25, R * 0.74, P.steel, RIB],
        [Y + 0.3, R + 0.4],
        [Y + 0.9, R + 0.4, P.alt, PLATE],
        [Y + 0.9, R],
      ],
      40
    )
    k.ringwalk([0, Y + 0.9, 0], R + 0.3, 1.5, 36, P.steel)
    k.lathe(
      [0, 0, 0],
      [
        [-DEEP, R * 0.72, P.main, STONE],
        [Y * 0.3, R * 0.72],
      ],
      24
    )
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * TAU
      k.beam(rim(a, -DEEP), rim(a, Y + 0.6), 0.5, P.main)
      k.beam(rim(a, 0), rim(a + TAU / 20, Y), 0.2, P.steel, { k: 3 })
    }
    for (let i = 0; i < 10; i++) {
      const a = ((i + 0.5) / 10) * TAU
      k.lamp(rim(a, Y - 1.4, R * 0.96), P.lamp, 1.5)
      k.lamp(rim(a, 2.4, R * 0.74), 0xffc27a, 1.1)
    }
    k.light(rim(PI / 2, 3, R + 3), P.lamp, 26, 1.1, 0, 16)
    k.light(rim(-PI / 2, 3, R + 3), P.lamp, 26, 1.1, 0, 16)
    for (let i = 0; i < 8; i++) k.stub(sin((i * TAU) / 8) * R * 0.9, cos((i * TAU) / 8) * R * 0.9, 4)
    for (let i = 0; i < 3; i++) {
      const a = (i * TAU) / 3 + PI / 2,
        b = a + TAU / 3,
        [x, , z] = rim(a, 0, R + 7)
      k.foot(x, z, 6, 1.2)
      k.mast([x, 0.8, z], 5, 2.2, H, 9, P.main, 0.46)
      k.lamp([x, H + 2, z], P.beacon, 3.4, [0.4, i * 0.33])
      k.box([x, H + 0.6, z], [3, 1.4, 3], P.alt)
      for (const s of [-1, 1])
        k.beam([x + s * 0.6, H, z], add(rim(a, 31, 6), [s * 2, 0, 0]), 0.12, 0x33363a, { k: 3 })
      if (!i) {
        k.beam([x, H, z], rim(a, 0.5, R + 24), 0.14, 0x33363a, { k: 3 })
        k.foot(rim(a, 0, R + 24)[0], rim(a, 0, R + 24)[2], 2.4, 0.8)
      }
      k.truss(rim(a, 31.6, 7), rim(b, 31.6, 7), 1.8, 2, 4, P.steel, 0.24)
    }
    k.move([0, 30.4, 0], spin(0.06), () => {
      k.truss([-9, 0, 0], [9, 0, 0], 1.6, 1.8, 8, P.alt, 0.24)
      k.move(
        [0, -1, 0],
        (t, m) => m.makeTranslation(6 * sin(t * 0.09), 0, 0),
        () => {
          k.box([0, -0.4, 0], [2.6, 1.4, 2.4], P.dark, MACHINE)
          k.lathe(
            [0, -1.4, 0],
            [
              [-5, 0.2, P.main, STEEL],
              [-3, 1.5],
              [0, 1.9],
              [0.4, 0],
            ],
            14
          )
          k.lamp([0, -6.8, 0], 0x9fd0ff, 2)
        }
      )
    })
    k.light([0, 12, 0], 0xbcd6ff, 34, 0.5)
  },
  // Container yard with a slow stacker and a lit hangar.
  yard(k, o, P) {
    const r = random(o.seed * 17 + 3),
      cols = [P.alt, P.main, 0x8a5a2a, P.steel, 0x5b6a5e]
    k.plinth(14, 0.3, 0, 32, 48, P.main)
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 4; j++)
        for (let h = 0, n = 1 + floor(r() * 3.4); h < n; h++)
          k.box(
            [4 + i * 7, 1.65 + h * 2.65, -19 + j * 7.2 + (r() - 0.5) * 0.5],
            [6, 2.6, 2.5],
            cols[floor(r() * 5)],
            RIB,
            { r: [0, (r() - 0.5) * 0.03, 0] }
          )
    for (const z of [-18, -9, 1]) k.stub(3, z, 4)
    k.move(
      [11, 0.3, -8],
      (t, m) => m.makeTranslation(0, 0, 11 * sin(t * 0.07)),
      () => {
        for (const x of [-11.2, 11.2]) {
          for (const z of [-3, 3]) k.beam([x, 0, z], [x, 13, z * 0.5], 0.7, P.alt)
          k.box([x, 0.7, 0], [1.2, 1.2, 8], 0xffffff, HAZARD)
        }
        for (const z of [-1.3, 1.3]) k.box([0, 13.6, z], [24, 1.5, 0.7], P.alt)
        k.lamp([10.5, 15, 0], 0xffa020, 2.6, [1.1, 0])
        k.move(
          [0, 12.4, 0],
          (t, m) => m.makeTranslation(7 * sin(t * 0.23), -1.2 + 1.2 * sin(t * 0.31), 0),
          () => {
            k.box([0, 2.4, 0], [2.4, 1, 3.4], P.dark, MACHINE)
            for (const x of [-1, 1]) k.beam([x, 2, 0], [x * 2.4, -1, 0], 0.08, 0x1b1c1f, { k: 3 })
            k.box([0, -1.2, 0], [5.6, 0.5, 2.3], P.dark, STEEL)
          }
        )
      }
    )
    k.at([13, 0, 17], [0, 0, 0], () => {
      // hangar with a lit mouth toward the road
      const R = 8.5,
        n = 12,
        q = (t, x) => [x, 0.4 + sin(t) * R * 0.92, cos(t) * R],
        c = ink(P.main)
      for (let i = 0; i < n; i++) {
        const a = (i / n) * PI,
          b = ((i + 1) / n) * PI,
          w = (R * PI) / n
        k.quad(q(a, -11), q(a, 11), q(b, 11), q(b, -11), P.main, RIB, 22, w)
        k.quad(q(b, -10.6), q(b, 10.9), q(a, 10.9), q(a, -10.6), P.steel, RIB, 18, w)
        k.beam(q(a, -11.1), q(b, -11.1), 0.8, P.alt)
        for (const s of [-1, 1]) {
          const j = k.vert([11, 0.4, 0], [s, 0, 0], c, 0.5, 0, PLATE)
          k.vert(q(a, 11), [s, 0, 0], c, cos(a) * 2, sin(a) * 2, PLATE)
          k.vert(q(b, 11), [s, 0, 0], c, cos(b) * 2, sin(b) * 2, PLATE)
          s > 0 ? k.ix.push(j, j + 2, j + 1) : k.ix.push(j, j + 1, j + 2)
        }
      }
      for (const z of [-3.4, 0, 3.4]) k.box([-2, 7, z], [12, 0.25, 0.6], 0xffe0b0, GLOW)
      k.box([4, 2, -3], [5, 3.4, 3], P.alt, MACHINE)
      k.box([5, 1.6, 3], [6, 2.6, 3.4], P.dark, MACHINE)
      k.light([-4, 5, 0], 0xffd49a, 20, 1.6)
      for (const z of [-7, 0, 7]) k.stub(-6, z, 4)
    })
    k.pool([-3, 0, 17], 0xffc27a, 14)
    k.lamp([1.4, 9, 17], P.lamp, 1.8)
    k.sign([1.7, 10.4, 17], 9, 7, -PI / 2)
  },
  // Slim bowstring footbridge: the only thing over the road out here.
  span(k, o, P) {
    const X = 21,
      y = 11.6,
      Y = (x) => y + 7.5 * (1 - (x / X) ** 2)
    for (const s of [-1, 1]) {
      for (const z of [-2, 2]) {
        const g = k.foot(s * X, z, 2.6)
        k.beam([s * X, g - 0.2, z], [s * X, y, z * 0.8], 0.8, P.main, { layer: STONE })
      }
      k.box([s * X, y - 0.4, 0], [2.4, 1, 5], P.main, STONE)
      for (let i = 0; i < 4; i++) {
        const a = i % 2 ? 1 : -1
        k.walk([s * (X + 2.8), 0.4 + i * 2.8, -a * 4], [s * (X + 2.8), 3.2 + i * 2.8, a * 4], 1.3, P.steel)
      }
      for (const z of [-4.6, 4.6])
        k.beam([s * (X + 2.8), -DEEP * 0.6, z], [s * (X + 2.8), y + 1, z], 0.4, P.main)
      k.lamp([s * X, y + 1.6, 2.2], P.lamp, 1.9)
    }
    for (const z of [-1.7, 1.7]) {
      for (let i = 0; i < 16; i++) {
        const a = lerp(-X, X, i / 16),
          b = lerp(-X, X, (i + 1) / 16)
        k.beam([a, Y(a), z], [b, Y(b), z], 0.42, P.alt)
        if (i % 2 === 0 && i) k.beam([a, Y(a), z], [a, y, z], 0.1, P.steel, { k: 3 })
      }
      k.beam([-X, y, z], [X, y, z], 0.5, P.main, { h: 0.8 })
    }
    for (const x of [-9, -3, 3, 9]) k.beam([x, Y(x), -1.7], [x, Y(x), 1.7], 0.24, P.alt)
    k.walk([-X, y + 0.2, 0], [X, y + 0.2, 0], 2.8, P.steel)
    for (let x = -15; x <= 15; x += 6) k.lamp([x, y + 1.4, 1.5], P.lamp, 1.1)
    k.sign([0, y + 2.6, 2.1], 8, 5)
    k.light([0, y - 0.5, 0], P.lamp, 16, 0.7, 0, 12)
    k.lamp([0, y + 8.3, 0], P.beacon, 2.2, [0.4, 0.2])
  },
}

// ------------------------------------------------------------------ layout
// [structure, lap fraction, offset, radius of the ground it needs, options]
// Offset 0 spans the road, others are to the origin and the structure grows outward.
// Over-road pieces stay about 150 m clear of the landing side of a ramp.
const PLAN = [
  // The first 200 m stay empty: the grid looks across them at a volcano and Jupiter.
  [
    ['tap', 0.165, -26, 20, { seed: 1 }],
    ['pumpjack', 0.292, 21, 9, { seed: 1 }],
    ['pumpjack', 0.307, 21, 9, { seed: 2 }],
    ['pumpjack', 0.322, 21, 9, { seed: 3 }],
    ['conveyor', 0.375, 0, 52],
    ['rack', 0.435, 0, 24],
    ['spheres', 0.555, 17.5, 24],
    ['crane', 0.585, 0, 22],
    ['refinery', 0.625, 16.5, 38],
    ['rack', 0.68, 0, 24, { sign: 3 }],
    ['tap', 0.74, 26, 20, { seed: 2 }],
    ['antenna', 0.905, 20, 17, { h: 52 }],
    ['tap', 0.92, -26, 20, { seed: 3 }],
    ['pad', 0, OFF, 27, { level: LOW }],
  ],
  [
    ['launch', 0.05, 24, 20],
    ['drill', 0.08, -25, 24, { seed: 1 }],
    ['domes', 0.165, -19.6, 30, { R: 13 }],
    ['ropeway', 0.215, 0, 64],
    ['station', 0.405, 0, 40],
    ['spheres', 0.445, -17.5, 24],
    ['drill', 0.48, 24, 24, { seed: 2 }],
    ['antenna', 0.52, -20, 17],
    ['rack', 0.68, 0, 24, { sign: 2 }],
    ['domes', 0.705, -19.6, 30, { R: 11 }],
    ['launch', 0.76, 24, 20],
    ['crane', 0.79, 0, 22],
    ['drill', 0.885, -25, 24, { seed: 3 }],
  ],
  [
    ['habitats', 0.03, -24, 62, { seed: 1 }],
    ['domes', 0.07, 19.6, 34, { R: 15, warm: 0xffd9a0 }],
    ['driver', 0.235, 0, 20],
    ['gate', 0.29, 0, 46],
    ['spheres', 0.37, -17.5, 24],
    ['harbour', 0.49, 20, 46, { turn: 2.69 }],
    ['crane', 0.5, 0, 22],
    ['gate', 0.625, 0, 46],
    ['antenna', 0.68, 20, 17],
    ['habitats', 0.835, -30, 62, { seed: 3, n: 4 }],
    ['rack', 0.925, 0, 24, { sign: 4 }],
  ],
  [
    ['span', 0.085, 0, 24],
    ['dome', 0.14, -29, 22],
    ['scope', 0.185, 26, 16, { seed: 1 }],
    ['scope', 0.22, 26, 16, { seed: 2 }],
    ['scope', 0.25, 26, 16, { seed: 3 }],
    ['yard', 0.345, -20, 34, { seed: 1 }],
    ['bowl', 0.42, -52, 52],
    ['span', 0.6, 0, 24],
    ['crane', 0.65, 0, 22],
    ['antenna', 0.69, 20, 17, { h: 40 }],
    ['domes', 0.78, -19.6, 28, { R: 10 }],
    ['scope', 0.89, -27, 18, { seed: 4, R: 16 }],
    ['yard', 0.97, 20, 34, { seed: 2 }],
  ],
]
// Monorails: [lap fraction, offset, height] control points.
const RAILS = [
  [],
  [],
  [
    [
      [0.68, -60, 20],
      [0.7, -22, 19],
      [0.716, 0, 17.5],
      [0.735, 24, 17],
      [0.77, 28, 18],
      [0.8, 26, 18],
      [0.82, 38, 20],
    ],
  ],
  [],
]
// Pipelines beside the road: [from, to, offset]
const LINES = [
  [
    [0.47, 0.53, -18.6],
    [0.75, 0.79, -18.6],
  ],
  [
    [0.1, 0.14, -18.6],
    [0.52, 0.555, 18.6],
    [0.8, 0.86, 18.6],
  ],
  [[0.395, 0.44, -18.6]],
  [[0.29, 0.33, 18.6]],
]

const on = (course, u, off) => course.at(u * course.len, off)
export function landmarkSites(course) {
  const plan = PLAN[course.id] ?? [],
    more = []
  const sites = plan.map(([kind, u, off, r]) => {
    const p = on(course, u, off ? off + Math.sign(off) * r * 0.5 : 0)
    // The launcher is a long line rather than a disc: breech, track and muzzle, square to the road
    if (kind === 'driver')
      for (const x of [-127, -96, -64, -34, 34, 64, 96, 128, 150])
        more.push({ x: p.x + cos(p.a) * x, z: p.z + sin(p.a) * x, r: 14 })
    return { x: p.x, z: p.z, r, late: kind === 'pad' } // late: road.js keeps its own list of what lies there
  })
  // Piers of the monorail
  for (const pts of RAILS[course.id] ?? [])
    for (let i = 1; i < pts.length; i++)
      for (let j = 0; j < 3; j++) {
        const p = on(course, lerp(pts[i - 1][0], pts[i][0], j / 3), lerp(pts[i - 1][1], pts[i][1], j / 3))
        if (course.project(p.x, p.z).d > NEAR) more.push({ x: p.x, z: p.z, r: 5 })
      }
  return sites.concat(more)
}

export class Landmarks {
  constructor(scene, course, defer = false) {
    this.scene = scene
    this.course = course
    if (!defer) finishBuild(this.build())
  }
  *build() {
    const course = this.course
    this.colliders = []
    this.sites = landmarkSites(course)
    this.objects = []
    this.own = []
    this.triangles = 0
    const plan = PLAN[course.id]
    if (!plan) return
    const k = (this.kit = new Kit()),
      P = PAL[course.id]
    k.ground = (x, z) => course.ground(x, z)
    this.casts = []
    this.melt = []
    k.stub = (x, z, r) => {
      V.set(x, 0, z).applyMatrix4(k.M)
      const d = this.road(V.x, V.z)
      if (d < 40 && d > CLEAR) this.colliders.push({ x: V.x, z: V.z, r: min(r, d - CLEAR) })
    }
    k.hot = (x, z, r, y) => {
      V.set(x, y, z).applyMatrix4(k.M)
      this.melt.push([V.x, V.y, V.z, r])
    }
    k.pool = (p, col, r) => {
      V.set(...p).applyMatrix4(k.M)
      k.pools.push({ x: V.x, z: V.z, r, col: ink(col) })
    }
    for (const [i, [kind, u, off, rad, opt]] of plan.entries()) {
      this.place(kind, u, off, { seed: i, rad, ...opt }, P)
      yield
    }
    for (const [a, b, off] of LINES[course.id]) this.pipeline(a, b, off, P)
    for (const pts of RAILS[course.id]) {
      const curve = new T.CatmullRomCurve3(
        pts.map(([u, off, h]) => {
          const p = on(course, u, off)
          return new T.Vector3(p.x, course.ground(p.x, p.z) + h, p.z)
        }),
        false,
        'centripetal'
      )
      build.rail(
        k,
        {
          curve,
          len: curve.getLength(),
          road: (x, z) => this.road(x, z),
          ground: (x, z) => course.ground(x, z),
        },
        P
      )
    }
    yield* this.finish()
  }
  // Distance to the centre line. Coarse pass over every fourth node, then exact.
  road(x, z) {
    const { nodes, count } = this.course
    let best = 1e9,
      k = 0
    for (let i = 0; i < count; i += 4) {
      const d = (nodes[i].x - x) ** 2 + (nodes[i].z - z) ** 2
      if (d < best) {
        best = d
        k = i
      }
    }
    for (let i = k - 4; i < k + 4; i++) {
      const p = nodes[(i + count) % count],
        q = nodes[(i + 1 + count) % count],
        dx = q.x - p.x,
        dz = q.z - p.z,
        u = clamp(((x - p.x) * dx + (z - p.z) * dz) / (dx * dx + dz * dz))
      best = min(best, (x - p.x - u * dx) ** 2 + (z - p.z - u * dz) ** 2)
    }
    return Math.sqrt(best)
  }
  place(kind, u, off, opt, P) {
    const { course, kit: k } = this,
      p = on(course, u, off),
      side = Math.sign(off) || 1,
      yaw = -p.a + (side < 0 ? PI : 0),
      c = cos(yaw),
      s = sin(yaw)
    const X = (x, z) => p.x + x * c + z * s,
      Z = (x, z) => p.z - x * s + z * c
    // Bridges sit level with the highest road under them, crown, bank and grade
    // included. The rest stand on the highest ground under their middle.
    let y = p.y - 0.32
    const q = min(12, opt.rad * 0.5),
      reach = off ? [-q * 0.5, q, q] : [-12, 12, kind === 'gate' ? 15 : 7]
    for (let x = reach[0]; x <= reach[1]; x += 3)
      for (let z = -reach[2]; z <= reach[2]; z += 3) y = max(y, course.ground(X(x, z), Z(x, z)))
    if (off) y = min(y, p.y + 4)
    if (opt.level !== undefined) y = course.at(u * course.len, 0).y + opt.level
    k.M = new T.Matrix4().makeRotationY(yaw)
    k.M.setPosition(p.x, y, p.z)
    k.base = y
    const from = k.ix.length
    build[kind](
      k,
      {
        ...opt,
        f: side,
        lift: (x, z) => course.ground(X(x, z), Z(x, z)) - y,
        road: (x, z) => this.road(X(x, z), Z(x, z)),
      },
      P
    )
    this.casts.push([from, k.ix.length, y, kind])
    k.M = new T.Matrix4()
  }
  pipeline(a, b, off, P) {
    const { course, kit: k } = this,
      n = round(((b - a) * course.len) / 7),
      e = Math.sign(off)
    for (const [o, r, c] of [
      [0, 0.5, P.main],
      [1.35 * e, 0.34, P.alt],
    ]) {
      const pts = []
      for (let i = 0; i <= n; i++) {
        const q = (d, h) => {
          const p = on(course, lerp(a, b, i / n) + d / course.len, off + o)
          return [p.x, course.ground(p.x, p.z) + h, p.z]
        }
        if (i === 0) pts.push(q(0, -1.5), q(0.4, 1.7))
        else if (i === n) pts.push(q(-0.4, 1.7), q(0, -1.5))
        else if (i % 6 === 3)
          pts.push(q(-1.6, 1.7), q(-1.6, 4.4), q(1.6, 4.4), q(1.6, 1.7)) // expansion loop
        else pts.push(q(0, 1.7))
      }
      k.base = -99
      k.pipe(pts, r, c, { bend: 0.9 })
    }
    for (let i = 0; i <= n; i++) {
      const p = on(course, lerp(a, b, i / n), off + 0.7 * e),
        y = course.ground(p.x, p.z)
      k.base = y
      k.at([p.x, y, p.z], [0, -p.a, 0], () => {
        k.box([0, -1, 0], [3.2, 4.2, 0.6], P.dark, STEEL)
        k.stub(0, 0, 1.3)
        if (i % 6 === 0) {
          k.box([e * 0.4, 0.5, 1.6], [2.6, 4.6, 1.8], P.main, MACHINE)
          k.lamp([-1.3 * e, 3.1, 1.6], P.lamp, 1.2)
        }
      })
    }
  }
  *finish() {
    const k = this.kit,
      id = this.course.id,
      skin = typeof document === 'undefined' ? null : yield* paintSkins()
    if (k.joints.length > JOINTS) throw Error('too many joints ' + k.joints.length)
    const g = new T.BufferGeometry()
    for (const [name, a, n] of [
      ['position', k.pos, 3],
      ['normal', k.nor, 3],
      ['tint', k.tint, 4],
      ['skin', k.uv, 3],
      ['bone', k.bone, 1],
    ])
      g.setAttribute(name, new T.Float32BufferAttribute(a, n))
    g.setIndex(k.ix)
    this.triangles = k.ix.length / 3
    this.palette = Array.from({ length: JOINTS }, () => new T.Matrix4())
    this.local = new T.Matrix4()
    this.clock = { value: 0 }
    this.lampP = Array.from({ length: LIGHTS }, () => new T.Vector4(0, -999, 0, 1))
    this.lampC = Array.from({ length: LIGHTS }, () => new T.Vector3())
    this.fogs = T.UniformsUtils.clone(T.UniformsLib.fog)
    // Sunlight bounced off the plain, by moon. The only thing that lights a shaded wall.
    const soil = [
      [1, 0.66, 0.34],
      [0.62, 0.8, 1],
      [0.62, 0.6, 0.6],
      [0.58, 0.56, 0.58],
    ][id]
    const uniforms = {
      ...this.fogs,
      skins: { value: skin },
      joints: { value: this.palette },
      lampP: { value: this.lampP },
      lampC: { value: this.lampC },
      sun: { value: SUN },
      jove: { value: JOVE },
      soil: { value: new T.Vector3(...soil) },
      clock: this.clock,
    }
    this.show(
      g,
      new T.ShaderMaterial({
        uniforms,
        fog: true,
        vertexShader: `attribute vec4 tint;attribute vec3 skin;attribute float bone;
      uniform mat4 joints[${JOINTS}];uniform vec4 lampP[${LIGHTS}];uniform vec3 lampC[${LIGHTS}];
      varying vec4 vTint;varying vec3 vSkin,vN,vP,vLamp;
      #include <fog_pars_vertex>
      void main(){
        mat4 J=joints[int(bone+.5)];vec4 w=J*vec4(position,1.);vN=mat3(J)*normal;vP=w.xyz;vTint=tint;vSkin=skin;
        vLamp=vec3(0.);
        for(int i=0;i<${LIGHTS};i++){                 // nearest lamps, wrapped a little round corners
          vec3 d=lampP[i].xyz-w.xyz;float r=length(d),f=max(0.,1.-r/lampP[i].w);
          vLamp+=lampC[i]*f*f*max(0.,dot(vN,d)/max(r,.01)*.7+.3);
        }
        vec4 mvPosition=viewMatrix*w;gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
        fragmentShader: `precision highp sampler2DArray;
      uniform sampler2DArray skins;uniform vec3 sun,jove,soil;
      varying vec4 vTint;varying vec3 vSkin,vN,vP,vLamp;
      #include <common>
      #include <fog_pars_fragment>
      void main(){
        float layer=floor(vSkin.z+.5);
        vec4 t=texture(skins,vec3(vSkin.xy,layer));
        vec3 n=normalize(vN),e=normalize(cameraPosition-vP);
        if(layer==${GRATE}.){if(t.a<.42)discard;t.a=1.;}
        float day=max(0.,dot(n,sun)),ao=vTint.a;
        // Hard sun, a trace of planet light, and bounce from the lit plain below.
        vec3 light=vec3(1.55,1.45,1.3)*day*mix(.8,1.,ao)+vec3(.09,.078,.062)*max(0.,dot(n,jove))
          +ao*mix(soil,soil*.2+vec3(.04,.045,.065),n.y*.5+.5)*.8+vLamp*1.5;
        float glass=layer==${GLASS}.?1.:0.,metal=layer==${STONE}.||layer==${TILE}.?.12:.55+glass;
        float hit=pow(max(0.,dot(n,normalize(sun+e))),mix(34.,90.,glass))*day,rim=pow(1.-max(0.,dot(n,e)),4.);
        vec3 c=t.rgb*vTint.rgb*light+metal*(hit*vec3(1.,.93,.82)*t.g+rim*soil*.16*ao);
        c=mix(c,t.rgb*(layer==${GLOW}.?vTint.rgb*1.5:vec3(1.25)),1.-t.a);
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
      }),
      'landmarks'
    )
    this.drawHalos(uniforms)
    if (k.puffs.length) this.drawSteam(uniforms)
    yield* this.drawGround(uniforms)
    this.drawMelt()
    this.update(0)
    k.pos = k.nor = k.tint = k.uv = k.bone = k.ix = null // the build lists are large and no longer needed
  }
  show(g, m, name, order = 0, own = true) {
    const o = new T.Mesh(g, m)
    o.name = name
    o.frustumCulled = false
    o.matrixAutoUpdate = false
    o.renderOrder = order
    this.scene.add(o)
    this.objects.push(o)
    if (own) this.own.push(m)
    return o
  }
  // Camera-facing glows. Far beacons never shrink below about two pixels.
  drawHalos(uniforms) {
    const a = { position: [], corner: [], hue: [], pulse: [], bone: [] },
      ix = [],
      g = new T.BufferGeometry()
    this.kit.halos.forEach((h, i) => {
      for (const [u, v] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ]) {
        a.position.push(h.x, h.y, h.z)
        a.corner.push(u, v, h.size)
        a.hue.push(...h.col)
        a.pulse.push(h.rate, h.ph)
        a.bone.push(h.joint)
      }
      ix.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3)
    })
    for (const [n, s] of [
      ['position', 3],
      ['corner', 3],
      ['hue', 3],
      ['pulse', 2],
      ['bone', 1],
    ])
      g.setAttribute(n, new T.Float32BufferAttribute(a[n], s))
    g.setIndex(ix)
    this.show(
      g,
      new T.ShaderMaterial({
        uniforms,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        vertexShader: `attribute vec3 corner,hue;attribute vec2 pulse;attribute float bone;uniform mat4 joints[${JOINTS}];uniform float clock,fogNear,fogFar;
      varying vec2 q;varying vec3 c;
      void main(){
        vec4 p=viewMatrix*joints[int(bone+.5)]*vec4(position,1.);float z=-p.z;
        float f=fract(clock*pulse.x+pulse.y),on=pulse.x>0.?smoothstep(0.,.05,f)*smoothstep(.42,.16,f):1.;
        float s=max(corner.z*.85,z*.0042);
        p.xyz+=normalize(-p.xyz)*min(.5,z*.3);p.xy+=corner.xy*s*(.6+.4*on);q=corner.xy;
        c=hue*on*mix(1.,.35,smoothstep(fogNear,fogFar*1.6,z))*smoothstep(1.,5.,z);
        gl_Position=projectionMatrix*p;
      }`,
        fragmentShader: `varying vec2 q;varying vec3 c;
      void main(){float d=length(q),g=max(0.,1.-d);
        gl_FragColor=vec4(c*(g*g*g*.55)+(c*.6+.4*dot(c,vec3(.4)))*smoothstep(.2,.07,d),1.);
        #include <colorspace_fragment>
      }`,
      }),
      'landmark lamps',
      6
    )
  }
  // Thin vapour: soft discs that rise, swell and fade
  drawSteam(uniforms) {
    const a = { position: [], go: [], corner: [] },
      ix = [],
      g = new T.BufferGeometry()
    this.kit.puffs.forEach(([x, y, z, u, v, w, size], i) => {
      for (const [p, q] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ]) {
        a.position.push(x, y, z)
        a.go.push(u, v, w, (i * 0.381) % 1)
        a.corner.push(p, q, size)
      }
      ix.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3)
    })
    for (const [n, s] of [
      ['position', 3],
      ['go', 4],
      ['corner', 3],
    ])
      g.setAttribute(n, new T.Float32BufferAttribute(a[n], s))
    g.setIndex(ix)
    this.show(
      g,
      new T.ShaderMaterial({
        uniforms,
        transparent: true,
        depthWrite: false,
        vertexShader: `attribute vec4 go;attribute vec3 corner;uniform float clock,fogNear,fogFar;varying vec3 q;varying float a;
      void main(){float u=fract(clock*.21+go.w),r=corner.z*(.35+1.5*u),s=go.w*40.+clock*.25;
        vec4 p=viewMatrix*vec4(position+go.xyz*u*4.7,1.);p.xy+=mat2(cos(s),sin(s),-sin(s),cos(s))*corner.xy*r;
        a=smoothstep(0.,.15,u)*(1.-u)*(1.-smoothstep(fogNear,fogFar,-p.z))*smoothstep(1.,6.,-p.z);q=vec3(corner.xy,go.w*9.);gl_Position=projectionMatrix*p;}`,
        fragmentShader: `varying vec3 q;varying float a;
      void main(){float d=length(q.xy),n=.75+.25*sin(q.x*4.+q.z)*sin(q.y*5.-q.z);gl_FragColor=vec4(vec3(.80,.66,.52),pow(max(0.,1.-d*d),2.)*n*a*.62);}`,
      }),
      'landmark steam',
      5
    )
  }
  // Mesh draped over road, verge and terrain. rects: {x0,z0,x1,z1,uv,col}
  drape(rects, step) {
    const { course } = this,
      deck = course.id === 0 ? deckAt(course) : () => undefined,
      pos = [],
      uv = [],
      hue = [],
      ix = [],
      g = new T.BufferGeometry()
    for (const {
      x0,
      z0,
      x1,
      z1,
      uv: [u0, v0, u1, v1],
      col,
      used,
    } of rects) {
      const nx = ceil((x1 - x0) / step),
        nz = ceil((z1 - z0) / step),
        b = pos.length / 3,
        hit = used && new Uint8Array(nx * nz)
      if (hit)
        for (const t of used) {
          // cells under each flattened triangle
          const X = (v) => clamp(floor(((v - x0) / (x1 - x0)) * nx), 0, nx - 1),
            Z = (v) => clamp(floor(((v - z0) / (z1 - z0)) * nz), 0, nz - 1)
          const e = X(max(t[0], t[2], t[4]) + 0.5),
            f = Z(max(t[1], t[3], t[5]) + 0.5)
          for (let i = X(min(t[0], t[2], t[4]) - 0.5); i <= e; i++)
            for (let j = Z(min(t[1], t[3], t[5]) - 0.5); j <= f; j++) hit[i * nz + j] = 1
        }
      for (let i = 0; i <= nx; i++)
        for (let j = 0; j <= nz; j++) {
          const x = lerp(x0, x1, i / nx),
            z = lerp(z0, z1, j / nz)
          pos.push(x, max(course.ground(x, z) + (this.road(x, z) < 15 ? 0.37 : 0), deck(x, z) ?? -1e9), z)
          uv.push(lerp(u0, u1, i / nx), lerp(v0, v1, j / nz))
          hue.push(...col)
          if (i < nx && j < nz && (!hit || hit[i * nz + j])) {
            const q = b + i * (nz + 1) + j
            ix.push(q, q + 1, q + nz + 2, q, q + nz + 2, q + nz + 1)
          }
        }
    }
    for (const [n, a, s] of [
      ['position', pos, 3],
      ['uv', uv, 2],
      ['hue', hue, 3],
    ])
      g.setAttribute(n, new T.Float32BufferAttribute(a, s))
    g.setIndex(ix)
    return g
  }
  *drawGround(uniforms) {
    // Pulled toward the eye along the view ray: wins over the ground without sliding across it.
    const vertexShader = `attribute vec3 hue;uniform float fogNear,fogFar;varying vec2 q;varying vec3 c;varying float far;
      void main(){q=uv;c=hue;vec4 p=viewMatrix*vec4(position,1.);float z=max(1.,-p.z);far=smoothstep(fogNear,fogFar,z);p.xyz*=1.-(.16+.007*z)/z;gl_Position=projectionMatrix*p;}`
    const base = { uniforms, transparent: true, depthWrite: false, vertexShader, blending: T.CustomBlending }
    // Lamp light multiplies what is already there, so the ground keeps its texture.
    this.show(
      this.drape(
        this.kit.pools.map((p) => ({
          x0: p.x - p.r,
          z0: p.z - p.r,
          x1: p.x + p.r,
          z1: p.z + p.r,
          uv: [-1, -1, 1, 1],
          col: p.col,
        })),
        4
      ),
      new T.ShaderMaterial({
        ...base,
        blendSrc: T.DstColorFactor,
        blendDst: T.OneFactor,
        fragmentShader: `varying vec2 q;varying vec3 c;varying float far;void main(){float g=max(0.,1.-dot(q,q));gl_FragColor=vec4(mix(c,vec3(.6),.3)*g*g*(1.-far)*.5,1.);}`,
      }),
      'landmark light',
      3
    )
    // Cast shadows: flatten each structure along the sun into its own cell of one atlas.
    // Drawn at double size by a plain scanline fill, which is ten times faster than canvas paths.
    const S = 1024,
      n = 4,
      cell = S / n,
      F = cell * 2,
      big = new Uint8Array(F * F),
      atlas = new Uint8Array(S * S)
    const { pos, ix, bone } = this.kit,
      rects = [],
      sx = SUN.x / SUN.y,
      sz = SUN.z / SUN.y
    for (const [c, [from, to, y0]] of this.casts.slice(0, n * n).entries()) {
      yield
      const flat = []
      let x0 = 1e9,
        z0 = 1e9,
        x1 = -1e9,
        z1 = -1e9
      for (let i = from; i < to; i += 3) {
        if (bone[ix[i]]) continue
        const t = []
        let low = true
        for (let j = 0; j < 3; j++) {
          const v = ix[i + j] * 3,
            h = max(0, pos[v + 1] - y0)
          if (h > 0.4) low = false
          t.push(pos[v] - sx * h, pos[v + 2] - sz * h)
        }
        if (low || abs((t[2] - t[0]) * (t[5] - t[1]) - (t[4] - t[0]) * (t[3] - t[1])) < 0.02) continue
        flat.push(t)
        for (let j = 0; j < 6; j += 2) {
          x0 = min(x0, t[j])
          x1 = max(x1, t[j])
          z0 = min(z0, t[j + 1])
          z1 = max(z1, t[j + 1])
        }
      }
      if (!flat.length) continue
      x0 -= 1.5
      z0 -= 1.5
      x1 += 1.5
      z1 += 1.5
      big.fill(0)
      const kx = (F - 12) / (x1 - x0),
        kz = (F - 12) / (z1 - z0)
      for (const t of flat) {
        const X = [0, 2, 4].map((j) => 6 + (t[j] - x0) * kx),
          Z = [1, 3, 5].map((j) => 6 + (t[j] - z0) * kz)
        for (let v = ceil(min(...Z) - 0.5), e = max(...Z) - 0.5; v <= e; v++) {
          // span of the triangle on this row
          let l = 1e9,
            r = -1e9
          for (let j = 0; j < 3; j++) {
            const a = Z[j] - 0.5,
              b = Z[(j + 1) % 3] - 0.5
            if (a === b || v < min(a, b) || v > max(a, b)) continue
            const x = X[j] + ((X[(j + 1) % 3] - X[j]) * (v - a)) / (b - a)
            l = min(l, x)
            r = max(r, x)
          }
          if (r > l) big.fill(1, v * F + round(l), v * F + max(round(r), round(l) + 1))
        }
      }
      const u = (c % n) * cell,
        v = floor(c / n) * cell
      for (let j = 0; j < cell; j++)
        for (let i = 0; i < cell; i++) {
          const q = (j * F + i) * 2
          atlas[(v + j) * S + u + i] = (big[q] + big[q + 1] + big[q + F] + big[q + F + 1]) * 63.75
        }
      rects.push({
        x0,
        z0,
        x1,
        z1,
        uv: [(u + 3) / S, (v + 3) / S, (u + cell - 3) / S, (v + cell - 3) / S],
        col: [1, 1, 1],
        used: flat,
      })
    }
    const map = (this.shadowMap = new T.DataTexture(atlas, S, S, T.RedFormat))
    map.magFilter = T.LinearFilter
    map.minFilter = T.LinearMipmapLinearFilter
    map.generateMipmaps = true
    map.anisotropy = 4
    map.needsUpdate = true
    this.show(
      this.drape(rects, 4),
      new T.ShaderMaterial({
        ...base,
        uniforms: { ...uniforms, map: { value: map } },
        blendSrc: T.ZeroFactor,
        blendDst: T.SrcColorFactor,
        fragmentShader: `uniform sampler2D map;varying vec2 q;varying float far;void main(){float a=texture2D(map,q).r*(1.-far)*.96;gl_FragColor=vec4(mix(vec3(1.),vec3(.4,.41,.48),a),1.);}`,
      }),
      'landmark shadows',
      2
    )
  }
  // Open vents and melt ponds use the shared lava and lit-ice surfaces.
  drawMelt() {
    if (!this.melt.length) return
    const pos = [],
      col = [],
      uv = [],
      ix = [],
      k = METRES.hot * 0.8,
      g = new T.BufferGeometry()
    for (const [x, y, z, r] of this.melt) {
      const b = pos.length / 3,
        put = (x, z, c) => {
          pos.push(x, y, z)
          col.push(c, c, c)
          uv.push(x / k, z / k)
        }
      put(x, z, 1.2)
      for (let i = 0; i <= 20; i++) {
        put(x + sin((i / 20) * TAU) * r, z + cos((i / 20) * TAU) * r, 0.8)
        if (i) ix.push(b, b + i, b + i + 1)
      }
    }
    for (const [n, a, s] of [
      ['position', pos, 3],
      ['color', col, 3],
      ['uv', uv, 2],
    ])
      g.setAttribute(n, new T.Float32BufferAttribute(a, s))
    g.setIndex(ix)
    this.show(
      g,
      typeof document === 'undefined' ? new T.MeshBasicMaterial() : surfaceMaterial(this.course.id, 'hot'),
      'landmark melt',
      0,
      false
    )
    this.triangles += ix.length / 3
  }
  pose(t) {
    const { joints } = this.kit,
      { palette, local } = this
    for (let i = 1; i < joints.length; i++) {
      const j = joints[i]
      local.identity()
      j.fn(t, local)
      palette[i].multiplyMatrices(palette[j.parent], j.rest).multiply(local)
    }
  }
  update(t, camera) {
    if (!this.kit) return
    this.clock.value = t
    this.pose(t)
    const fog = this.scene?.fog,
      { fogNear, fogFar } = this.fogs
    fogNear.value = fog?.near ?? 1e5
    fogFar.value = fog?.far ?? 2e5
    // Only the lamps nearest the camera are live. Insertion sort leaves no garbage.
    const { lampP, lampC } = this,
      spots = this.kit.lights,
      c = camera?.position
    if (c) {
      for (const s of spots) s.d = hypot(s.p.x - c.x, s.p.z - c.z) - s.reach
      for (let i = 1; i < spots.length; i++) {
        const s = spots[i]
        let j = i - 1
        while (j >= 0 && spots[j].d > s.d) {
          spots[j + 1] = spots[j]
          j--
        }
        spots[j + 1] = s
      }
    }
    for (let i = 0; i < LIGHTS; i++) {
      const s = spots[i]
      if (!s) {
        lampC[i].setScalar(0)
        continue
      }
      const f =
        s.power *
        (1 - s.flicker * (0.5 + 0.3 * sin(t * 7.3 + s.p.x) + 0.2 * sin(t * 17.1 + s.p.z))) *
        (c ? clamp((170 - s.d) / 40) : 1)
      lampP[i].set(s.p.x, s.p.y, s.p.z, s.reach)
      lampC[i].set(s.col[0] * f, s.col[1] * f, s.col[2] * f)
    }
  }
  dispose() {
    for (const o of this.objects) {
      this.scene.remove(o)
      o.geometry.dispose()
    }
    for (const m of this.own) m.dispose()
    this.shadowMap?.dispose()
    this.objects.length = this.own.length = this.colliders.length = 0
    this.kit = null
  }
}
