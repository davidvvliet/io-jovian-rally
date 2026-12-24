// The ground of the moons: painted textures (painters.js, brush.js) and the materials that lay them.
// Old shading on purpose: light, wear and dirt are painted into the picture. The shader only adds what a picture that
// repeats cannot hold: large drifts of colour, coloured shade, the worn line of this course and dirt along its edges.
//
// EXPORTS
//   surface(id,kind)            cached repeating texture (sRGB). kind: road shoulder ground cliff hot.
//                               image.tone = its mean colour, linear. Its repeat fits METRES, so three's own materials
//                               scale it right; a shader of your own has to use texture.matrix or accept another scale
//   surfaceMaterial(id,kind)    cached MeshBasicMaterial: map x vertexColors x drift, fog on. Also kind 'deck' (steel)
//   macro()                     shared 128 px low-contrast map: R = brightness, G = tint, .5 = neutral
//   raceLine(id)                {map,turns}: the fast line of a course as a float texture
//   scroll(dt)                  once per frame: lava creeps, all hot surfaces breathe
//   METRES[kind], mean(id,kind) metres per unit of uv, and the mean brightness of each map (linear)
//
// ids: 0 Io, 1 Europa, 2 Ganymede, 3 Callisto, 4 Europa's ocean, 5 Io lava tube, 6 ring run. Juniper Heights paints its own ground
// The maps carry the hue, so vertex colours carry LIGHT: near-neutral, 1 = flat ground in full sun, .3-.5 for shade.
// The road needs u=side/8.7 with 0 on the centre line and v=s/8.7 counted from the start over the whole lap.
import * as T from 'three'
import { LANE } from './salt.js'
import { crust } from './deep.js'
import { random, makeCanvas, clamp, finishBuild, TAU } from './mesh.js'
import { Course } from './course.js'
import * as by from './painters.js'

export const KINDS = ['road', 'shoulder', 'ground', 'cliff', 'hot']
export const METRES = { road: 8.7, bare: 8.7, silt: 14, shoulder: 5, ground: 14, cliff: 16, hot: 9 }
const TILE = {
  road: [17.4, 34.8],
  bare: [17.4, 34.8],
  silt: [40, 40],
  shoulder: [7, 7],
  ground: [20, 20],
  cliff: [16, 16],
  hot: [9, 9],
} // metres one picture covers
const tile = (id, kind) => (kind === 'cliff' && (id === 5 || id === 6) ? [32, 32] : TILE[kind]) // these two walls are long and seen as a whole
const MEAN = {
  // columns: ids 0-6
  road: [0.052, 0.13, 0.12, 0.04, 0.062, 0.03, 0.2],
  shoulder: [0.15, 0.4, 0.11, 0.055, 0.115, 0.04, 0.08],
  ground: [0.36, 0.6, 0.11, 0.062, 0.08, 0.035, 0.095],
  cliff: [0.07, 0.26, 0.1, 0.052, 0.07, 0.035, 0.08],
  bare: { 3: 0.34 },
  silt: { 3: 0.112 },
  hot: [0.13, 0.14, 0.2, 0.17, 0.12, 0.17, 0.13],
}
export const mean = (id, kind) => MEAN[kind][id]
// Linear multipliers for the two ends of the drift. Open ground gets them in full, the rest a third.
const TINT = [
  [
    [0.92, 0.6, 0.42],
    [1.12, 1.08, 1.05],
  ],
  [
    [0.66, 0.86, 1.05],
    [1.05, 1.05, 1.08],
  ],
  [
    [0.72, 0.7, 0.92],
    [1.2, 1.25, 1.3],
  ],
  [
    [0.8, 0.76, 0.74],
    [1.22, 1.22, 1.24],
  ],
  [
    [0.68, 0.95, 1.05],
    [1.35, 1.1, 0.8],
  ],
  [
    [0.8, 0.75, 0.8],
    [1.35, 1.05, 0.85],
  ],
  [
    [0.8, 0.66, 0.62],
    [1.2, 1.12, 1.05],
  ],
]
// What colour a surface keeps where the light on it is weak: never grey, and a cold blue, not violet
const SHADE = [
  [0.92, 0.82, 1.3],
  [0.8, 0.98, 1.22],
  [0.82, 0.95, 1.25],
  [0.94, 0.97, 1.12],
  [0.75, 1.05, 1.2],
  [0.9, 0.95, 1.14],
  [0.9, 0.95, 1.12],
]

const N = 256,
  M = N - 1,
  A = N * N
let rnd
const field = () => new Float32Array(A),
  smooth = (a, b, x) => {
    x = clamp((x - a) / (b - a))
    return x * x * (3 - 2 * x)
  }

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

// Palettes -------------------------------------------------------------------
// Two main colours and one accent a course. Stones: rock, hi (sunlit), lo (turned away), dark (shadow under them).
const P = {
  io: {
    base: 0xcd8f38,
    hi: 0xe7b657,
    lo: 0xa65f28,
    pale: 0xf2d490,
    stone: { rock: 0x573440, hi: 0x9a6153, lo: 0x37212f, dark: 0x2a1724 },
  },
  europa: {
    base: 0xbfdcec,
    hi: 0xf3fafc,
    lo: 0x86b8d8,
    deep: 0x2c6da3,
    rust: 0xa8664c,
    wall: { base: 0x7fb0cf, hi: 0xc3e2ef, lo: 0x4f86b0, deep: 0x23588a, rust: 0x9a6656, snow: 0xf4fbfd },
    stone: { rock: 0xa9cfe3, hi: 0xf0f9fb, lo: 0x5f9cc4, dark: 0x2c5f8c },
  },
}
P.basalt = { base: 0x5a3a3e, hi: 0xa56c54, lo: 0x3b2632, dark: 0x1c121f, warm: 0x8c4529, cap: 0xcf9340 }
const LAVA = { crust: 0x3a2831, hi: 0x6b4a48, lo: 0x20161f, glow: [0xa8240a, 0xee5a0c, 0xffa526, 0xffe89a] }
const COLD = { crust: 0x2c5a7c, hi: 0x8fc2dc, lo: 0x173450, glow: [0x1278b4, 0x2aa9e0, 0x8fe2f8, 0xf2fdff] }
const stone = (rock, hi, lo, dark) => ({ rock, hi, lo, dark })
const IRON = {
  base: 0x64656a,
  hi: 0x9d9da2,
  lo: 0x383b44,
  pale: 0xd4d3d0,
  rust: 0xa35528,
  rock: 0x52545c,
  rock2: 0x888a90,
  stone: stone(0x5c5e66, 0xaeacaa, 0x31343e, 0x1c1e26),
}
const GAN = {
  base: 0x716b66,
  hi: 0xa39f96,
  lo: 0x4a4546,
  pale: 0xd8e0dc,
  rock: 0x5d5654,
  stone: stone(0x66605c, 0xc0bfb4, 0x3e393c, 0x272326),
}
const CAL = {
  base: 0x4b4643,
  hi: 0x7b736c,
  lo: 0x2b2829,
  pale: 0xd2dbdf,
  rock: 0x5c5551,
  stone: stone(0x544e4b, 0xb9bcbb, 0x2d292a, 0x181618),
}
const RING = {
  base: 0x94543a,
  hi: 0xc4815a,
  lo: 0x5a3526,
  pale: 0xe6bd92,
  rock: 0x5c3a2e,
  stone: stone(0x64453a, 0xc08863, 0x3c2822, 0x281a16),
}
const SEA = {
  base: 0x3f6266,
  hi: 0x6f9086,
  lo: 0x223f4e,
  pale: 0xc2bd8c,
  rock: 0x23343c,
  stone: stone(0x2f4650, 0x8aa394, 0x1b2c38, 0x101c26),
}
const TUBE = {
  base: 0x3e3837,
  hi: 0x6a544e,
  lo: 0x262122,
  pale: 0x988e8a,
  rock: 0x322b2b,
  stone: stone(0x433a38, 0x8b6a60, 0x262022, 0x171314),
}
const CAVE = { base: 0x3f3938, hi: 0x504643, lo: 0x322d2d } // calm: the lava tube lights it itself, .6 to 1.5 times its mean
const tar = (base, hi, lo, joint, lip, more) => ({ base, hi, lo, joint, lip, patch: lo, ...more })
const veins = (p) => (s) => by.molten({ ...COLD, crust: p.rock, hi: p.hi, lo: p.stone.dark }, s)
const strata = (p, more) => (s) =>
  by.beds(
    { base: p.base, hi: p.hi, lo: p.lo, dark: p.stone.dark, warm: p.rust ?? p.rock, pale: p.pale, ...more },
    s
  )
const cliffs = (p, more) => (f) =>
  by.columns(
    { base: p.base, hi: p.hi, lo: p.lo, dark: p.stone.dark, warm: p.rust ?? p.rock, cap: p.pale, ...more },
    f
  )
const paint = {
  road: [
    (s) => by.road(tar(0x494345, 0x5f5651, 0x35303a, 0x1d181f, 0x8c7867, { patch: 0x2d2831 }), s),
    (s) => by.road(tar(0x54799a, 0x7ba3bd, 0x3b5b7c, 0x24405c, 0xb9deed, { patch: 0x3f6184, scuffs: 10 }), s),
    (s) =>
      by.road(tar(0x86857f, 0xaaaaa2, 0x65635f, 0x383638, 0xd2d6d0, { patch: 0x62605c, glow: 0x7fe6dc }), s),
    (s) => by.track({ ...CAL, base: 0x453e39, hi: 0x675d54, lo: 0x2a2624 }, s),
    (s) => by.road(tar(0x3d6266, 0x5c8480, 0x284850, 0x15303a, 0x8fb3a4, { patch: 0x2a4850 }), s),
    (s) => by.road(tar(0x3a3434, 0x50463f, 0x2a2527, 0x161214, 0x836450), s),
    (s) =>
      by.road(
        tar(0x6b7782, 0x8f9ca6, 0x4d5965, 0x28313b, 0xc0cad0, {
          kind: 'plate',
          repairs: [],
          stripe: 0xc8641c,
        }),
        s
      ),
  ],
  bare: {
    3: (s) => by.bare({ base: 0xaeb8ba, hi: 0xe6ecec, lo: 0x7c898f, deep: 0x47545c, grit: 0x3a3634 }, s),
  }, // what lies under Callisto's dust
  silt: {
    3: (s) =>
      by.silt(
        { ...CAL, base: 0x6d6155, hi: 0x887a6b, lo: 0x574c42, pale: 0xb3a594, sun: [-0.308, -0.951] },
        s
      ),
  }, // and that dust itself, where it has gathered deep
  shoulder: [
    (s) =>
      by.verge(
        {
          base: 0x8f5834,
          hi: 0xcb8e40,
          lo: 0x63383a,
          stone: { rock: 0x6e4850, hi: 0xd2a07c, lo: 0x412735, dark: 0x2a1622 },
        },
        s
      ),
    (s) => by.verge({ base: 0xa3cbe0, hi: 0xeaf5f8, lo: 0x6fa8cc, stone: P.europa.stone }, s),
    ...[
      GAN,
      CAL,
      {
        base: 0x51666f,
        hi: 0x86a0a6,
        lo: 0x2e434e,
        loose: 330,
        big: 6,
        stone: stone(0x5c747d, 0xbccccd, 0x31444f, 0x121c24),
      },
      TUBE,
      RING,
    ].map((p) => (s) => by.verge(p, s)),
  ],
  ground: [
    (s) => by.sand(P.io, s),
    (s) => by.plates(P.europa, s),
    (s) =>
      by.regolith(
        {
          ...GAN,
          grooves: 7,
          fresh: 0.7,
          craters: [
            [1.5, 2],
            [0.7, 6],
            [0.32, 16],
          ],
        },
        s
      ),
    (s) =>
      by.regolith(
        {
          ...CAL,
          base: 0x453e39,
          hi: 0x675d54,
          lo: 0x2a2624,
          sun: [-0.308, -0.951],
          fresh: 0.55,
          craters: [
            [1.3, 2],
            [0.7, 8],
            [0.36, 24],
            [0.2, 40],
          ],
        },
        s
      ),
    (s) =>
      by.sand(
        {
          ...SEA,
          comb: 0.45,
          crust: 0xb39a58,
          stones: 12,
          sizes: [
            [0.3, 0.7],
            [0.14, 0.3],
            [0.06, 0.12],
          ],
          reach: 2.2,
        },
        s
      ),
    (s) =>
      by.slabs(
        {
          ...TUBE,
          ...CAVE,
          stone: { ...TUBE.stone, dark: 0x2a2229 },
          rows: [
            [34, 8, 4.6],
            [34, 4, 2.2],
          ],
          turn: 1.4,
          grit: 14,
        },
        s
      ),
    (s) =>
      by.regolith(
        {
          ...RING,
          fresh: 0.4,
          craters: [
            [1.2, 2],
            [0.55, 6],
            [0.28, 14],
          ],
        },
        s
      ),
  ],
  cliff: [
    (s) => by.columns(P.basalt, s),
    (s) => by.shards(P.europa.wall, s),
    strata(GAN, { icy: 4 }),
    strata(CAL, { icy: 3 }),
    (s) =>
      by.pillows(
        { base: SEA.base, hi: SEA.hi, lo: SEA.lo, dark: 0x122430, warm: 0x7d7448, cap: 0xb8a868 },
        s
      ),
    (s) =>
      by.flows(
        {
          base: 0x3a3939,
          hi: 0x4f4c49,
          lo: 0x2f2f30,
          dark: 0x222224,
          warm: 0x423b36,
          cold: 0x3b3f43,
          cap: 0x5c5852,
        },
        s
      ),
    (s) =>
      by.flank(
        {
          base: 0x6b4636,
          hi: 0x83583f,
          lo: 0x4e332a,
          pale: 0x987358,
          dust: 0x8f6c54,
          stone: stone(0x5a3c31, 0x8c674f, 0x402a25, 0x2f1f1c),
          fresh: 0.6,
          craters: [
            [2.7, 4],
            [1.2, 13],
            [0.5, 48],
          ],
        },
        s
      ),
  ],
  hot: [
    (s) => by.molten(LAVA, s),
    (s) => by.molten(COLD, s),
    veins(GAN),
    veins(CAL),
    (s) => by.molten({ ...LAVA, crust: 0x34464a, hi: 0x7f8a72, lo: 0x1a2830 }, s),
    (s) => by.molten({ ...LAVA, wide: 0.95 }, s),
    veins(IRON),
  ],
}
// Cache -----------------------------------------------------------------------
const maps = new Map(),
  mats = new Map()
function texture(canvas, name, flags) {
  const map = canvas.data
    ? new T.DataTexture(canvas.data, canvas.width, canvas.height)
    : new T.CanvasTexture(canvas.canvas)
  if (canvas.data)
    Object.assign(map, { image: canvas, magFilter: T.LinearFilter, generateMipmaps: true, needsUpdate: true })
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.minFilter = T.LinearMipmapLinearFilter
  map.anisotropy = 4 // 8 looks the same at racing speed: 99 of 100 dots within 2 of 255
  map.colorSpace = T.SRGBColorSpace
  map.flipY = false // row 0 is v=0, so the painter's +y is +v
  return Object.assign(map, { name }, flags)
}
export function surface(id, kind) {
  return maps.get(kind + id) ?? finishBuild(paintSurface(id, kind))
}
// The same in two bites, ahead of time
export function* paintSurface(id, kind) {
  const key = kind + id
  if (!maps.has(key)) {
    const road = kind === 'road'
    let draw = paint[kind][id](917 + id * 131 + KINDS.indexOf(kind) * 1009)
    if (draw.next) draw = yield* draw
    yield
    const map = texture(
        draw.finish(mean(id, kind), road ? by.streaks() : null, undefined, road ? 0.09 : 0.05),
        key
      ),
      [w, h] = tile(id, kind),
      m = METRES[kind]
    map.repeat.set(m / w, m / h)
    maps.set(key, map)
  }
  return maps.get(key)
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

// The fast line, as metres right of the centre, with how hard the road is worked there (corners most). Relaxed for least
// curvature on 15 m stations, then on 7.5 m. One float texel per 2.5 m of course, read by the vertex shader at v = s/8.7:
// r the line, g the wear, b half the width of the road.
const lines = new Map()
export function raceLine(id) {
  if (!lines.has(id)) {
    const c = new Course(id),
      EDGE = 6.2
    let d, n
    c.turn ??= 0 // x gained per lap by a course that never closes: only Juniper's town has any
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
      data = new Float32Array(m * 4),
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
      data.set([mix(d), 0.5 + 0.5 * hard, c.road.half((i * c.len) / m), 0], i * 4)
    }
    const map = new T.DataTexture(data, m, 1, T.RGBAFormat, T.FloatType)
    map.needsUpdate = true
    lines.set(id, { map, turns: Math.round(c.len / METRES.road) })
  }
  return lines.get(id)
}
const v3 = (a) => ({ value: new T.Vector3(...a) })
// Open ground on Europa is snow bright. An 8-bit map cannot say that under the game's .5-.9 vertex light, so the
// material multiplies it back up. Dirt creeping in from both road edges: sRGB colour, amount.
const GAIN = { ground1: 1.95, shoulder1: 1.4 },
  EDGE = {
    0: [0xc48c3c, 0.85],
    1: [0xd2e8f2, 0.6],
    3: [0xb4cddd, 0.5],
    4: [0xa3adb3, 0.5],
    5: [0x5a4038, 0.4],
  }
const LIT = `vec3 lit=vColor*mix(uShade,vec3(1.),smoothstep(.08,.85,dot(vColor,vec3(.333))));`
// Decks wear the plates of the ring run. The same picture under a name of its own, because every course sets the length of its road picture
function steel() {
  const map = surface(6, 'road').clone()
  map.needsUpdate = true
  return map
}
// Callisto's dust, see dust.js: how much lies where, 60 across x one row per 2.5 m. Call dusty(race.dust) once per frame; without a race the road is untouched
const lying = { value: null },
  ROW = { value: 1 },
  WIDTH = 22.5
// The light of a meteor as it strikes: where it burns, and how strongly. In y: 1 for the great one, whose shadows are worked out when the land is built (callisto.js, `seen`), .25 while it is still on its way (fall.js)
export const flash = { value: new T.Vector4(0, 0, 0, 0), high: 0 }
// Where the great one struck and which way it flew (sin, cos): from then on rays of ice lie over the dust. Far away: none yet (great.js, show)
export const rays = { value: new T.Vector4(1e6, 1e6, 0, 1) }
export function flare(x, y, z, w, great = false) {
  flash.value.set(x, +great, z, w)
  flash.high = y + 6
}
export function dusty(d) {
  if (!d) {
    d = dusty.still ??= { pic: new Uint8Array([160, 128, 160, 128]), n: 1, fresh: true }
    d.fresh = d !== dusty.last
  }
  if (d !== dusty.last) {
    lying.value?.dispose()
    const m = (lying.value = new T.DataTexture(
      d.pic,
      d.pic.length / d.n / 2,
      d.n,
      T.RGFormat,
      T.UnsignedByteType
    ))
    m.wrapT = T.RepeatWrapping
    m.magFilter = m.minFilter = T.LinearFilter
    m.unpackAlignment = 1
    dusty.last = d
    d.fresh = true
  }
  if (d.fresh) {
    d.fresh = false
    lying.value.needsUpdate = true
  }
}
export function surfaceMaterial(id, kind) {
  const key = kind + id
  if (!mats.has(key)) {
    const deck = kind === 'deck',
      map = deck ? steel() : surface(id, kind === 'lane' ? 'ground' : kind),
      hot = kind === 'hot',
      m = new T.MeshBasicMaterial({ map, vertexColors: true, name: key })
    const road = deck || kind === 'road',
      growth = deck ? [0x7a4a22, 0.22] : EDGE[id]
    m.color.setScalar(deck ? 0.48 : (GAIN[key] ?? 1))
    const [low, high] = TINT[id],
      amount = { road: 0.3, shoulder: 0.4, ground: 1, lane: 1, cliff: 0.4, hot: 0, deck: 0.2 }[kind],
      soft = (v) => v3(v.map((x) => 1 + (x - 1) * amount))
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, {
        uTime: time,
        uMacro: { value: macro() },
        uLow: soft(low),
        uHigh: soft(high),
        uShade: v3(SHADE[id]),
      })
      if (road) return roadShader(s, id, map, growth, deck)
      if (id === 3 && (kind === 'ground' || kind === 'lane')) return dustLand(s, kind === 'lane')
      if (id === 3 && kind === 'shoulder') return dustVerge(s)
      s.fragmentShader =
        'uniform sampler2D uMacro;uniform vec3 uLow,uHigh,uShade;uniform float uTime;\n' +
        s.fragmentShader.replace(
          '#include <color_fragment>',
          hot
            ? `// Bright paint ignores the light and breathes slowly; the crust between it stays lit.
          vec3 hotc=diffuseColor.rgb;
          float glow=smoothstep(.12,.4,max(hotc.r,max(hotc.g,hotc.b)));
          diffuseColor.rgb=hotc*mix(vColor,vec3(1.35+.2*sin(uTime*1.7+vMapUv.x*2.1+3.*sin(vMapUv.y*1.3))),glow);`
            : `vec2 wide=texture2D(uMacro,mat2(.11,.08,-.08,.11)*vMapUv).rg*2.-1.;${LIT}
          diffuseColor.rgb*=lit*(1.+wide.x*.3)*mix(vec3(1.),wide.y<0.?uLow:uHigh,smoothstep(.08,.6,abs(wide.y)));`
        )
    }
    m.customProgramCacheKey = () =>
      road
        ? 'road' +
          (id === 3 ? 'dust' : growth ? 'growth' : '') +
          (id === 4 ? 'web' : '') +
          (id === 1 && !deck ? 'salt' : '')
        : hot
          ? 'hot'
          : id === 3 && (kind === 'ground' || kind === 'lane' || kind === 'shoulder')
            ? 'dustland' + kind
            : 'surface'
    mats.set(key, m)
  }
  return mats.get(key)
}
// The road is one picture as wide as the track. Two things on it belong to the course: rubber along the fast line and
// dirt along the edges. Both take their outline from the strokes of the picture, so they look painted with them.
let salts
const saltMap = () => {
  if (!salts) {
    salts = new T.DataTexture(LANE.map, LANE.map.length / 4, 1, T.RGBAFormat, T.FloatType)
    salts.needsUpdate = true
  }
  return salts
}
function roadShader(s, id, map, growth, deck) {
  if (id === 3) return dustRoad(s, id, map)
  const { map: line, turns } = raceLine(id)
  map.repeat.y = Math.max(1, Math.round(turns / 4)) / turns
  map.offset.x = 0.5
  map.updateMatrix() // whole pictures to a lap
  Object.assign(s.uniforms, {
    uLine: { value: line },
    uTurns: { value: turns },
    uSalt: { value: id === 1 ? saltMap() : null },
    uCrust: { value: id === 1 ? crust() : null },
    uEdge: { value: new T.Vector4(...new T.Color(growth ? growth[0] : 0).toArray(), growth ? growth[1] : 0) },
    uRubber: v3([0.5, 0.48, 0.54]),
    uFrost: { value: id === 3 ? 1 : 0 },
  })
  const salty = id === 1 && !deck
  s.vertexShader =
    (salty ? 'uniform sampler2D uSalt;varying vec3 vSalt,vIceAt;varying vec2 vSheen;\n' : '') +
    'uniform sampler2D uLine;uniform float uTurns;varying vec4 vRace;\n' +
    s.vertexShader.replace(
      '#include <project_vertex>',
      `#include <project_vertex>
    float row=fract(uv.y/uTurns+1e-5);int rows=textureSize(uLine,0).x;
    vRace=vec4(texelFetch(uLine,ivec2(min(int(row*float(rows)+.5),rows)%rows,0),0).rgb,uv.x*8.7);${
      salty
        ? `int n_=textureSize(uSalt,0).x;vSalt=vec3(texelFetch(uSalt,ivec2(min(int(row*float(n_)+.5),n_)%n_,0),0).rg,uv.y*8.7);if(uv.y>uTurns*10.)vSalt.xy=vec2(-999.,0.);
    vIceAt=(modelMatrix*vec4(transformed,1.)).xyz;vec3 to_=normalize(vIceAt-cameraPosition);float low_=pow(1.-abs(to_.y),5.);
    vSheen=vec2(low_,low_*pow(max(dot(normalize(to_.xz),vec2(-.8386,.5448)),0.),24.));`
        : ''
    }`
    )
  s.fragmentShader =
    (salty ? 'varying vec3 vSalt,vIceAt;varying vec2 vSheen;uniform sampler2D uCrust;\n' : '') +
    `uniform sampler2D uMacro;uniform vec3 uLow,uHigh,uShade;uniform vec4 uEdge;uniform vec3 uRubber;uniform float uFrost,uTime;varying vec4 vRace;
    ` +
    s.fragmentShader.replace(
      '#include <color_fragment>',
      `
    vec2 wide=texture2D(uMacro,mat2(.16,.12,-.24,.32)*vMapUv).rg*2.-1.;${LIT}
    float hold=diffuseColor.a-.5;                    // painted streaks: where rubber and dirt take first
    float off=(abs(vRace.w-vRace.x)-1.)/.8,rub=smoothstep(.3,.8,exp(-off*off)*vRace.y+wide.x*.16+hold*.6);
    vec3 paint=diffuseColor.rgb*mix(vec3(1.),wide.y<0.?uLow:uHigh,smoothstep(.05,.7,abs(wide.y)))*(1.+wide.x*.14);
    paint*=mix(vec3(1.),uRubber,rub);
    ${
      growth
        ? `float side=vRace.z-abs(vRace.w),rim=uFrost*smoothstep(2.6,.4,side);                                  // frost lies firm at the edge of the road
    float dust=smoothstep(mix(-.1,.16,rim),mix(.85,.5,rim),.42-side*mix(.2,.26,uFrost)+wide.y*.5+hold*mix(.85,1.3,rim)-.3*exp(-off*off)-rub*.3)*uEdge.a;     // soft drifts that thin out towards the line
    paint=mix(paint,uEdge.rgb*(.92+hold*.6+wide.x*.25),dust);`
        : ''
    }
    diffuseColor.rgb=paint*lit;${
      id === 4
        ? `
    // Under the ice the vents flicker: a slow web of light where two drifting noises agree
    vec2 q=vec2(vRace.w,vMapUv.y*34.8)*.098;float a=texture2D(uMacro,q+vec2(uTime*.011,uTime*.007),1.5).r+texture2D(uMacro,q.yx*1.27-vec2(uTime*.009,-uTime*.012),1.5).r-1.;
    diffuseColor.rgb*=1.+.5*exp(-abs(a)*15.);`
        : ''
    }
    ${
      salty
        ? `// Bare ice: dark, blue, mirror smooth, white scratches in it. The lane: one of Europa's own red lines. A crust of rust red salt in broken plates with
    // crystals on them, worn pale in the middle. It ends along the joints of its plates, and its colour runs on in the cracks of the ice
    vec2 m_=vec2(vRace.w,vSalt.z),o_=m_/8.7;vec4 S_=texture2D(uCrust,m_/7.),U_=texture2D(uCrust,m_.yx/23.+.37);float near_=clamp(1.-distance(vIceAt,cameraPosition)/75.,0.,1.),off_=m_.x-vSalt.x,out_=abs(off_)-vSalt.y,lane_=out_+(S_.b-.5)*1.7+(U_.b-.5)*.9,bare=smoothstep(-.05,.09,lane_);
    float crack=abs(texture2D(uMacro,o_*vec2(.62,.21)+.13).r+.5*texture2D(uMacro,o_.yx*vec2(.37,.83)).g-.75),fine=abs(texture2D(uMacro,o_*vec2(1.7,.9)+.4).g-.5);
    vec3 deep=mix(vec3(.010,.055,.120),vec3(.030,.190,.300),clamp(.5+wide.x*.7+wide.y*.4,0.,1.))*vColor*1.25;deep=mix(deep,vec3(.42,.72,.85)*vColor,smoothstep(.030,.004,crack)*.55+smoothstep(.022,.0,fine)*.22);
    float vein=smoothstep(.30,.85,S_.a)*smoothstep(2.9,.1,lane_)+smoothstep(.045,.006,crack)*smoothstep(4.2,.3,lane_);
    deep=mix(deep,vec3(.30,.060,.018)*vColor,min(vein,1.)*.9);deep*=1.-.45*smoothstep(.34,.0,lane_);
    vec3 dull=mix(vec3(.062,.012,.006),vec3(.335,.064,.019),clamp(S_.r*1.25-.15+(U_.r-.45)*.7+(S_.b-.5)*.18,0.,1.));
    float worn=exp(-off_*off_*.42)*clamp(.35+1.3*texture2D(uCrust,vec2(m_.x/5.,m_.y/46.)).r,0.,1.);dull=mix(dull,vec3(.47,.205,.098)*(.55+.85*S_.r),worn*.70);
    dull=mix(dull,dull*.32,smoothstep(.35,.9,S_.a)*(1.-.7*worn)*(.45+.55*near_));
    dull=mix(dull,vec3(.74,.46,.27),smoothstep(.12,.45,S_.a)*smoothstep(.85,.5,S_.a)*.42*(1.-.5*worn));
    float gem=(S_.g-.5)*near_*(1.-.75*worn);dull=mix(dull,vec3(1.,.86,.62),clamp(gem*1.7,0.,.9));dull*=1.+min(gem,0.)*1.3;
    dull=mix(dull,vec3(.80,.55,.34),smoothstep(-.20,-.04,lane_)*(1.-bare)*.55)*vColor*(1.-.30*rub);
    diffuseColor.rgb=mix(dull,deep,bare);
    // The low sky in the ice: worked out at the corners of the road and laid over the picture in streaks, as it was done in 2005
    float gloss=(1.-.8*min(vein,1.))*(.62+.5*wide.x+.35*smoothstep(.05,.0,fine));
    diffuseColor.rgb+=bare*gloss*(vec3(.26,.55,.72)*vSheen.x+vec3(.9,.97,1.)*vSheen.y);`
        : ''
    }`
    )
}
// Callisto: two pictures, ice and the dust on it, and the map of what the karts have swept. The painted streaks decide where the
// dust holds longest, so its edge is ragged like the strokes. What was thrown aside lies in low ridges that catch the sun.
function dustRoad(s, id, map) {
  const { map: line, turns } = raceLine(id),
    k = Math.max(1, Math.round(turns / 4)) / turns
  map.repeat.y = k
  map.offset.x = 0.5
  map.updateMatrix()
  if (!lying.value) dusty()
  Object.assign(s.uniforms, {
    uTurns: { value: turns },
    uIce: { value: surface(3, 'bare') },
    uDust: lying,
    uSun: v3([-0.305, 0.13, -0.943]),
    uFlash: flash,
    uRays: rays,
  })
  s.vertexShader =
    'uniform float uTurns;uniform vec4 uFlash;varying vec3 vRace,vEye;\n' +
    s.vertexShader.replace(
      '#include <project_vertex>',
      `#include <project_vertex>
    {vec3 at=(modelMatrix*vec4(position,1.)).xyz;vec2 d=at.xz-uFlash.xz;vEye=at-cameraPosition;vRace=vec3(uv.x*8.7/${WIDTH.toFixed(1)}+.5,uv.y/uTurns,uFlash.w*(uFlash.y>.5?.72/(1.+dot(d,d)*.00025):.5*exp(-dot(d,d)*.0009)));}`
    )
  s.fragmentShader =
    `uniform sampler2D uMacro,uIce,uDust;uniform vec4 uRays;uniform vec3 uLow,uHigh,uShade,uSun;varying vec3 vRace,vEye;
    float chance(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
    float along(float x){float i=floor(x),f=x-i;return mix(chance(vec2(i,3.)),chance(vec2(i+1.,3.)),f*f*(3.-2.*f));}
    ` +
    s.fragmentShader.replace(
      '#include <color_fragment>',
      `
    vec2 wide=texture2D(uMacro,mat2(.16,.12,-.24,.32)*vMapUv).rg*2.-1.,lies=texture2D(uDust,vRace.xy).rg;${LIT}lit+=vRace.z*vec3(1.,.90,.74);
    float hold=diffuseColor.a-.5,much=lies.r*1.594,slope=lies.g*1.992-1.;
    float cover=smoothstep(-.075,.075,much-.57+hold*.34+wide.y*.03);                      // .57: half ice, half dust for the tyres
    vec3 dust=diffuseColor.rgb*mix(vec3(1.),wide.y<0.?uLow:uHigh,smoothstep(.05,.7,abs(wide.y))*.6)*(1.+wide.x*.16);
    dust*=1.+clamp(much-1.,0.,.35)*1.1+clamp(slope*1.5,-.45,.9);                          // loose ridges: lit on the side of the sun, dark behind
    vec3 A=dFdx(vEye),B=dFdy(vEye);vec2 ax=dFdx(vMapUv),ay=dFdy(vMapUv);diffuseColor.rgb=dust*lit;
    if(cover<1.){                                                                          // most of the road is dust: there nobody asks for the ice
    vec3 ice=textureGrad(uIce,vMapUv,ax,ay).rgb;
    // The sun stands so low that every crack and bump throws a shadow: look a hand's breadth towards it along the ground, is it higher there?
    vec3 g=vec3(dot(A,A),dot(A,B),dot(B,B));vec2 f=vec2(dot(A,uSun),dot(B,uSun));
    f=vec2(g.z*f.x-g.y*f.y,g.x*f.y-g.y*f.x)/max(g.x*g.z-g.y*g.y,1e-12);vec2 to=(ax*f.x+ay*f.y)*.28;
    float rise=textureGrad(uIce,vMapUv+clamp(to,-.09,.09),ax,ay).g-ice.g;
    ice*=(1.+wide.x*.18)*(1.-clamp(rise*3.4,-.55,.72)/(1.+dot(vEye,vEye)*.0004));
    float film=1.-smoothstep(.10,.62,much);ice*=mix(vec3(.80,.80,.80),vec3(1.16,1.22,1.28),film);    // the cleaner it is swept, the colder it shines
    // Polished ice throws the low sun back at whoever drives towards it, broken up by its scratches
    vec3 look=normalize(vEye);look.y=-look.y;look.x+=(ice.g-.36)*.22;float glare=pow(max(0.,dot(normalize(look),uSun)),26.);
    ice+=vec3(1.,.86,.66)*glare*(.15+.6*film)*(ice.g*2.2-.35);
    // Frost crystals: one flashes up here, one there, as you drive past
    vec2 cell=vMapUv*vec2(120.,480.),dot2=fract(cell)-.5;cell=floor(cell);float dice=fract(sin(dot(cell,vec2(12.9898,78.233)))*43758.5453);
    float spark=smoothstep(.93,1.,sin(dice*630.+dot(vEye,vec3(.9,1.7,1.1))*1.3))*step(.93,dice)*film*smoothstep(30.,8.,length(vEye))*smoothstep(.42,.12,length(dot2));
    diffuseColor.rgb=mix(ice,dust,cover)*lit+vec3(1.,.97,.9)*spark*.9*(1.-cover);}
    // Beside the new crater the ice it threw out lies over the edge of the road: splinters that point away from its middle, and single grains between them, fewer with every step
    vec2 ground=vEye.xz+cameraPosition.xz,off=ground-uRays.xy;float far=dot(off,off),in_=8.7-abs(vRace.x*22.5-11.25);
    if(far<1500.&&in_<3.4){far=sqrt(far);
      vec2 out_=off/far;float th=atan(off.x,-off.y)*22.,much_=smoothstep(38.,27.,far),px=fwidth(in_)+.01;
      // The thrown sheet itself runs out within a foot or two, ragged as the strokes of the picture
      float lies=smoothstep(-.10-px,.10+px,much_*(.10+.75*along(th*.55)*along(th*1.9+31.)+.55*pow(along(th*5.3+7.),3.))-in_+(hold-.05)*.55),shade=0.;
      // Beyond it lie splinters, long ones and small ones, each turned a little its own way, with its shadow
      for(int k=0;k<2;k++){
        float g=k==0?1.35:3.4;vec2 cell=ground*g+vec2(float(k)*17.3,0.),n=floor(cell);float luck=chance(n),turn=(chance(n+3.)-.5)*1.7,seen=1.-smoothstep(.10,.32,px*g);
        if(luck<much_*(k==0?.55:.75)*exp(-in_*(k==0?.75:1.05))){
          vec2 d=cell-n-.5-(vec2(chance(n+5.),chance(n+9.))-.5)*.42,ax_=vec2(out_.x*cos(turn)-out_.y*sin(turn),out_.x*sin(turn)+out_.y*cos(turn));
          float l=.10+.20*chance(n+11.),w=l*(.12+.26*chance(n+13.));vec2 e=vec2(dot(d,ax_),dot(d,vec2(-ax_.y,ax_.x)));e.x+=.9*abs(e.y);e.y+=.25*e.x;
          float in1=1.-abs(e.x)/l-abs(e.y)/w,soft=px*g/w*.9+.02;d-=vec2(.30,.95)*.075;vec2 b=vec2(dot(d,ax_),dot(d,vec2(-ax_.y,ax_.x)));float in2=1.-abs(b.x)/l-abs(b.y)/w;
          lies=max(lies,smoothstep(-soft,soft,in1)*seen);shade=max(shade,smoothstep(-soft,soft+.2,in2)*seen);}}
      diffuseColor.rgb*=1.-.6*shade*(1.-lies);
      if(lies>.01){vec2 a=ground*.045;vec3 ice=textureGrad(uIce,a,dFdx(a),dFdy(a)).rgb;diffuseColor.rgb=mix(diffuseColor.rgb,ice*mix(vec3(1.0,1.02,1.08),vec3(1.95,1.74,1.42),along(th*1.7+9.))*lit,lies);}
    }`
    )
}
// Open ground of Callisto: the same dust and the same ice. `frost` of callisto.js says where the slopes have shed their dust; the strokes break its edge.
// lane: the ways round (ways.js). track: metres beside the middle, metres along, half its width, how squarely the sun comes from the right. Where the wheels
// run they have pressed the dust down to the ice; what they threw aside lies in low ridges, bright towards the sun and dark behind
function dustLand(s, lane) {
  if (lane) s.uniforms.uTrail = { value: surface(3, 'road') }
  Object.assign(s.uniforms, {
    uIce: { value: surface(3, 'bare') },
    uSilt: { value: surface(3, 'silt') },
    uSun: v3([-0.305, 0.13, -0.943]),
    uFlash: flash,
    uRays: rays,
  })
  // To the fragments go: frost, how straight you look through it towards the sun, and the light of a meteor. All of it changes slowly over the ground
  s.vertexShader =
    'uniform vec3 uSun;uniform vec4 uFlash;attribute vec2 frost;varying vec3 vLand;\n' +
    (lane ? 'attribute vec4 track;varying vec4 vTrack;varying vec3 vEye;\n' : '') +
    s.vertexShader.replace(
      '#include <project_vertex>',
      `#include <project_vertex>
    {vec3 at=(modelMatrix*vec4(position,1.)).xyz;vec2 d=at.xz-uFlash.xz;float into=max(0.,dot(normalize(at-cameraPosition),uSun));into*=into;vLand=vec3(frost.x,into*into*into,uFlash.w*(uFlash.y>.5?frost.y:.5*exp(-dot(d,d)*.0009)));${lane ? 'vTrack=track;vEye=at-cameraPosition;' : ''}}`
    )
  s.fragmentShader =
    'uniform sampler2D uMacro,uIce,uSilt;uniform vec4 uRays;uniform vec3 uLow,uHigh,uShade;varying vec3 vLand;\n' +
    (lane
      ? `uniform sampler2D uTrail;uniform vec3 uSun;varying vec4 vTrack;varying vec3 vEye;
    float hill(float x,float w){x/=w;return exp(-x*x);}
    float lump(float x){float i=floor(x),f=x-i;f*=f*(3.-2.*f);return mix(fract(sin(i*127.1)*437.5453),fract(sin((i+1.)*127.1)*437.5453),f);}
    `
      : '') +
    s.fragmentShader.replace(
      '#include <color_fragment>',
      `
    vec2 wide=texture2D(uMacro,mat2(.11,.08,-.08,.11)*vMapUv).rg*2.-1.;${LIT}lit+=vLand.z*vec3(1.,.90,.74);
    ${
      lane
        ? `// Where karts drive nothing is left of the craters: the same streaks as on the road, and they run out ragged towards the edge
    float hold=.5;if(vTrack.z>0.){vec4 trail=texture2D(uTrail,vec2(vTrack.x/8.7+.5,vTrack.y/34.8));hold=trail.a;diffuseColor.rgb=mix(diffuseColor.rgb,trail.rgb*1.8,smoothstep(-.2,.9,vTrack.z-1.1-abs(vTrack.x)+(hold-.5)*2.6));}`
        : ''
    }
    // A pond of deep dust (its own picture, painters.js, silt). No line round it: the dust lies in the hollows of the ground first, in ever larger patches, and a thin film of it reaches further out
    float pond=0.;
    if(vLand.x<0.){float at=-vLand.x,high=texture2D(map,vMapUv*.37+.21).g-diffuseColor.g*.6;float d=at-.52+1.1*smoothstep(.6,1.,at)+clamp(high-.02,-.10,.12)*4.2*(1.-smoothstep(.75,1.,at))+wide.x*.30+wide.y*.22,soft=max(.05,fwidth(d));pond=smoothstep(-soft,.10+soft,d);
      vec3 silt=texture2D(uSilt,vMapUv*.5).rgb;
      diffuseColor.rgb=mix(diffuseColor.rgb*mix(vec3(1.),vec3(1.55,1.48,1.38),.75*smoothstep(.02,.6,at+wide.x*.15)),silt,pond);wide*=1.-.4*pond;lit+=.05*pond*vec3(1.,1.02,1.12);}
    vec3 dust=diffuseColor.rgb*(1.+wide.x*.34)*mix(vec3(1.),wide.y<0.?uLow:uHigh,smoothstep(.08,.6,abs(wide.y))*.5);
    // Rays of ice that the great one threw out. It came in low: they lie to both sides and ahead, none where it came from, as after every slanting impact
    float ray=0.,pit=0.,gush=.5;vec2 off=vMapUv*20.-uRays.xy;float far=dot(off,off);
    if(far<44000.){far=sqrt(far);vec2 n=off/max(far,1.);float along=dot(n,vec2(uRays.z,-uRays.w)),th=atan(n.x,-n.y);
      float lobe=pow(.5+.5*sin(th*9.+1.6*sin(th*4.+1.)),5.)+.7*pow(.5+.5*sin(th*23.+2.2*sin(th*6.)),7.);      // broad ones and thin ones between them, no two alike
      ${
        lane
          ? `// In its own bowl the ice was thrown outwards from the middle: long streaks, clear and dark ones, and dust that fell back between them
      if(far<40.){float flat_=smoothstep(.72,.94,abs(normalize(cross(dFdx(vEye),dFdy(vEye))).y));pit=smoothstep(38.,24.,far)*smoothstep(1.5,9.,far)*flat_;       // none on what stands steep: there it is broken, not swept
        gush=textureGrad(uTrail,vec2(th*1.59155,far/46.),dFdx(vMapUv)*1.4,dFdy(vMapUv)*1.4).a;}`
          : ''
      }
      ray=min(1.,lobe*1.15)*smoothstep(12.,24.,far)*mix(.80,.16,smoothstep(30.,205.,far))*smoothstep(-.55,-.05,along)*(1.-pond);}
    float peak=step(5.,vLand.x),bare=smoothstep(.40,.58,max(ray,min(vLand.x-10.*peak,1.))+(diffuseColor.g-.075)*2.4+wide.x*.16);${
      lane
        ? `
    float shine=0.;
    if(vTrack.z>0.){
      // Two ways the wheels went, one old and faint, each with its own wander
      float q=vTrack.x,u=vTrack.y,near=1.-smoothstep(18.,70.,length(vEye)),px=fwidth(q),e=smoothstep(.0,1.1,vTrack.z-abs(q));
      float a=q-.55*sin(u*.061)-.34*sin(u*.143+1.3),b=q+.8*sin(u*.047+2.)-.5*sin(u*.117);a=abs(a)-1.22;b=abs(b)-1.22;
      float w=.33+px*.6,new=hill(a,w)*(.62+.38*lump(u*.21+step(0.,q)*9.)),old=hill(b,w*1.15)*.5*lump(u*.13+4.);
      float run=max(new,old)*e,side=(-a*new*2.4/w-b*old*2.4/w)*e*.36*sign(q)*vTrack.w;                   // slope of the rut, seen by the sun
      float rib=mix(1.,.62+.76*smoothstep(.25,.75,abs(fract(u*2.2+abs(a)*.6)*2.-1.)),near*new*(1.-smoothstep(.05,.22,fwidth(u))));      // the tread, close by only
      dust*=(1.-(.34+.24*pond)*run)*rib*(1.+clamp(side*(1.+.8*pond),-.5,1.1));
      float open=run*1.2-(hold-.5)*1.1+wide.x*.22-.16*lump(u*.37);
      bare=max(bare,smoothstep(.62,.80,open)*(1.-pond));       // in deep dust no wheel ever reaches the ice
shine=max(run,vLand.x)*bare;
    }`
        : ''
    }
    // Frost: a cold glimmer in the shade, and it flares up when you look through it towards the sun
    vec2 at=vMapUv*.9${lane ? '+vec2(.31,.83)*(vEye.y+cameraPosition.y)*.045' : ''},ax=dFdx(at),ay=dFdy(at);diffuseColor.rgb=dust*lit;                // the ice is only looked up where there is some
    if(bare>0.){vec3 ice=textureGrad(uIce,at,ax,ay).rgb;${
      lane
        ? `
      ice*=mix(vec3(1.),mix(vec3(.34,.44,.60),vec3(1.22,1.16,1.06),smoothstep(.22,.72,gush+wide.x*.3)),pit);bare*=1.-.85*pit*smoothstep(.62,.80,gush+wide.y*.4);
      // Polished ice throws the low sun back at whoever drives towards it, broken up by its scratches
      if(shine>0.){vec3 look=normalize(vEye);look.y=-look.y;look.x+=(ice.g-.36)*.22;ice+=vec3(1.,.86,.66)*pow(max(0.,dot(normalize(look),uSun)),26.)*.6*shine*max(0.,ice.g*2.2-.35);}`
        : ''
    }
      // Ice that stands up into the light (spires.js): blue and dark where it is thick, and where it is thin the sun behind it comes through
      float up=peak,thin=clamp(vLand.x-11.,0.,1.);
      diffuseColor.rgb=mix(diffuseColor.rgb,ice*(max(lit,mix(vec3(.20,.235,.30),vec3(.125,.165,.235)+.09*thin,up))+mix(vec3(1.5,1.28,1.),mix(vec3(.15,.235,.35),vec3(2.0,1.78,1.42),thin*thin*(3.-2.*thin)),up)*vLand.y),bare);}`
    )
}
// The rubble beside the road of Callisto. What the great one threw out fell on it as well: thick beside the new crater, further off only in patches between the stones
function dustVerge(s) {
  Object.assign(s.uniforms, {
    uIce: { value: surface(3, 'bare') },
    uTrail: { value: surface(3, 'road') },
    uRays: rays,
  })
  s.vertexShader =
    'varying vec2 vLies;\n' +
    s.vertexShader.replace(
      '#include <project_vertex>',
      `#include <project_vertex>
    vLies=(modelMatrix*vec4(position,1.)).xz;`
    )
  s.fragmentShader =
    'uniform sampler2D uMacro,uIce,uTrail;uniform vec4 uRays;uniform vec3 uLow,uHigh,uShade;varying vec2 vLies;\n' +
    s.fragmentShader.replace(
      '#include <color_fragment>',
      `
    vec2 wide=texture2D(uMacro,mat2(.11,.08,-.08,.11)*vMapUv).rg*2.-1.;${LIT}
    float hold=diffuseColor.g;vec3 stone=diffuseColor.rgb*(1.+wide.x*.3)*mix(vec3(1.),wide.y<0.?uLow:uHigh,smoothstep(.08,.6,abs(wide.y)));
    vec2 off=vLies-uRays.xy,at=vLies*.045,ax=dFdx(at),ay=dFdy(at);float far=dot(off,off);
    if(far<3600.){far=sqrt(far);
      float lies=smoothstep(.0,.16,1.15-far*.030+wide.x*.22+wide.y*.14-hold*1.6);
      if(lies>0.){vec3 ice=textureGrad(uIce,at,ax,ay).rgb;
        float gush=textureGrad(uTrail,vec2(atan(off.x,-off.y)*1.59155,far/46.),ax*1.6,ay*1.6).a;                 // the same streaks as in the bowl, outwards from its middle
        ice*=mix(vec3(.62,.68,.80),vec3(1.95,1.74,1.42),smoothstep(.22,.72,gush+wide.x*.3));stone=mix(stone,ice,lies*(1.-.8*smoothstep(.62,.80,gush+wide.y*.4)));}}
    diffuseColor.rgb=stone*lit;`
    )
}
// Lava creeps, everything hot breathes. Call once per frame.
export function scroll(dt) {
  time.value += dt
  for (const id of [0, 5]) {
    const m = maps.get('hot' + id)
    if (m) m.offset.y = (m.offset.y - dt * 0.018) % 1
  }
}
