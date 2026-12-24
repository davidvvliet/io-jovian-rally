// Another world under a map: rock with a lane through it. So far Io's volcano. Used by routes-look.js, io.js and road.js.
//   caves(c)             the caves of this map, [] without any
//   cave.hollow(x,y,z)   > 0 in the open space of bore and hall, about metres from the rock
//   carve(mesh,c)        cuts that space out of a finished mesh (cone, land). Both work in bites: run them with yield*, or finishBuild() them at once
//   cave.build(scene)    the rock's inner and outer face, lake, lava fall over the mouth, sunbeam
//   cave.light(...)      baked light at a point. The floor of the lane takes it too
//
// The rock is a volume: land, cone and a hump over each mouth, less the bore, less the hall. Its surface is meshed on a grid (surface nets), so bore and hall
// run into each other without a seam, wherever the lane goes. Heights are the map's own; the lane's picture lies TOP above its floor.
import * as T from 'three'
import { clamp, lerp, Batch } from './mesh.js'
import { surface } from './surface.js'
import { Brush, blend } from './brush.js'
import { molten } from './fault.js'
const TOP = 0.32,
  GRID = 1.5,
  SUN = new T.Vector3(-0.85, 0.48, 0.21).normalize() // the sun of io.js: low in the west
// Heights of the cone over its radius, as in io.js
const CONE = [
  [0, 0.955],
  [0.097, 1],
  [0.146, 0.956],
  [0.198, 0.827],
  [0.27, 0.642],
  [0.328, 0.52],
  [0.405, 0.401],
  [0.492, 0.322],
  [0.58, 0.239],
  [0.702, 0.168],
  [0.78, 0.116],
  [0.912, 0.041],
  [0.97, 0],
  [9, -3],
]
export const SHAPE = {
  // mouth, end: metres of the lane where the rock begins and ends. high: of the bore. hall: middle, radius, the metres of the lane inside it. cone: as in io.js.
  // hole: radius of the crater. lake: its level. sky: [x,z,radius] where the roof has fallen in. bridge: metres of the lane under which the rock is hollow
  // run: where the lake runs off beside the lane, [from, to, side]
  // rent: the flank of the cone that has slid away, [direction, half its width (radians from the crater, 0 = +x, 90 degrees = +z), height of the edge that still stands]. The driver looks out through it, and the low sun shines in
  // foot: where a beam of the low sun ends that falls through the flank, [x, height, z, radius]. Its way is cut out of the rock
  // lobe: rounds by which the hall is wider than its circle, [x, z, radius]. The first one opens it beside the way in, so that one sees over the lake at once
  // butt: buttresses of the hall's wall, [direction (radians from its middle), half their width at the foot, how far they stand out]
  tube: {
    map: 0,
    mouth: 87.3,
    end: 341,
    high: 7.4,
    hall: { x: 70, z: 118, r: 42, u0: 96, u1: 180 },
    cone: [69, 108, 52, 44],
    hole: 8.5,
    lake: -13.2,
    bridge: [96, 148],
    rent: [2.42, 0.66, 6.5],
    run: [166, 281.9, 1],
    foot: [119.3, -12.4, 136.5, 3.8],
    lobe: [
      [98, 95, 18],
      [102, 120, 16],
    ],
    butt: [
      [1.52, 3.6, 7.5],
      [2.08, 4.2, 8.5],
      [2.72, 3.4, 7],
      [3.2, 5, 8.5],
      [3.75, 3.4, 5.5],
      [4.25, 4.4, 7],
    ],
    // raft: the lane that leaps over the lake. rib: metres of it that are a tongue of rock, pier: where that stands in the lake. shore: metres of the lake's skin (bed) up to which there is lava
    // flat: up to there the lake lies level, then it is a river that falls with the skin
    // horn: a spire of rock where the two ways part, [x, z, radius at the floor, height over it]
    // hot: plates that glow and do not carry, [metre of the raft's lane, metres right of its middle, radius]
    raft: {
      lane: 'rafts',
      bed: 'lakebed',
      rib: [12, 43.2],
      pier: [31, 3.8],
      shore: 139,
      flat: 58,
      bank: [17, 53],
      horn: [93.2, 118.1, 1.7, 6.4],
      hot: [
        [51, 0.6, 2.2],
        [58, -5.8, 2.5],
        [74, -7.4, 2.4],
        [91, -10.4, 2.2],
        [106, -11, 1.9],
      ],
    },
  },
}
const JOIN = 3.4,
  HEART = 3.4,
  LENS = 0.9 // LENS: metres of air around the lens. The mesh is up to half a metre off the hollow it is made from
const full = (r, u, q) => (r.drawn ? r.drawn(u, q) : r.wide(u, q)) // the rock keeps off the picture of a lane, not off its limit (margin.js)
const TALL = 14.8
const ROOF = 5.8 // rock over the hall, metres: under 4 the two faces of the flank meet in one cell of the grid, and that leaves splinters
const DEEP = [212, 248] // metres of the bore from which one sees neither way out nor hall nor the strip at 300: same.py checks it
const SHAFT = [-SUN.x / SUN.y, -SUN.z / SUN.y],
  FLARE = [4.4, 6.6] // the mouth is that much wider (each side) and higher than the bore
const go = (x, a, b) => {
  const t = clamp((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}
// Lanes on a rock with steep sides. Who drives or falls beside one has the lens on his side of it: it hung on its old line for a third of a second and looked at the rock from inside
const FLANKS = { rafts: 5, terrace: 14 } // metres past its end that still count
function aside(t, eye, kart, k, dt) {
  t.find(kart.x, kart.z)
  const lip = t.gaps[0]?.[0] ?? t.long,
    q = t.q,
    at = (u) => clamp(u, 0, lip),
    beside =
      t.u > 4 &&
      t.u < lip + FLANKS[t.id] &&
      Math.abs(q) > t.half(at(t.u)) - 0.6 &&
      Math.abs(q) < t.half(at(t.u)) + 12 &&
      kart.y < t.top(at(t.u), 0) + 1.5,
    off = beside && (k !== t.k || kart.air > 0)
  const o = (t.lens = clamp((t.lens ?? 0) + (off ? 9.6 : -3.6) * dt))
  if (o <= 0) return
  if (off) t.over = q < 0 ? -1 : 1
  t.find(eye.x, eye.z)
  if (t.u < -1 || t.u > lip + 1.5) return
  const w =
    (t.drawn ? Math.max(t.half(at(t.u)), t.drawn(at(t.u), t.over)) : t.half(at(t.u))) + 1.7 - t.q * t.over
  if (w <= 0 || eye.y > t.top(at(t.u), 0) + 4) return
  const a = t.heading(at(t.u)),
    d = Math.min(w, 8) * t.over * o * o * (3 - 2 * o)
  eye.x += Math.cos(a) * d
  eye.z += Math.sin(a) * d
}
// Smooth noise in space, -1..1
const hash = (i, j, k) => {
  let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k, 1274126177)
  h = Math.imul(h ^ (h >>> 13), 1103515245)
  return ((h ^ (h >>> 16)) >>> 0) / 2147483648 - 1
}
const noise = (x, y, z) => {
  const i = Math.floor(x),
    j = Math.floor(y),
    k = Math.floor(z),
    f = (t) => t * t * (3 - 2 * t),
    a = f(x - i),
    b = f(y - j),
    d = f(z - k),
    p = (e, g) => lerp(hash(i, j + e, k + g), hash(i + 1, j + e, k + g), a)
  return lerp(lerp(p(0, 0), p(1, 0), b), lerp(p(0, 1), p(1, 1), b), d)
}
// The lava of the tide loses its plates 45 to 130 m away; here one sees it from the other side of the valley
const far = (f) => {
  if (!f.includes('smoothstep(45.,130.,vFar)')) throw Error('cave.js: the lava of the tide has changed')
  return f.replace('smoothstep(45.,130.,vFar)', 'smoothstep(170.,290.,vFar)')
}
// Lava that comes and goes: attribute when says at which share of the closing (shut, 0..1) a place is covered. Its front glows
function creeps(scene, shut, heat = '.80+.26') {
  const m = molten(scene)
  m.uniforms.shut = shut
  m.vertexShader =
    'attribute float when;varying float vWhen;\n' +
    m.vertexShader.replace('void main(){', 'void main(){vWhen=when;')
  m.fragmentShader =
    'uniform float shut;varying float vWhen;\n' +
    m.fragmentShader
      .replace('void main(){', 'void main(){float rest=shut*1.04-vWhen;if(rest<0.)discard;')
      .replace(
        /gl_FragColor=vec4\((mix\(mix.*?)\s*,1\.\);/,
        'vec3 own=$1;gl_FragColor=vec4(own*1.35+vec3(1.5,.5,.09)*smoothstep(.03,.0,rest),1.);'
      )
  m.fragmentShader = far(m.fragmentShader).replace('float hot=.40+.60*', `float hot=${heat}*`)
  if (!m.fragmentShader.includes('vec3 own') || !m.fragmentShader.includes('float hot=' + heat))
    throw Error('cave.js: the lava of the tide has changed')
  return m
}
// The inner skin, 20 m of it: dark basalt that ran past and froze. Broad smooth bulges, bundles of thin flow lines that waver together, runs of glass that dripped from them, cracks from cooling, and small hard lights on what is smooth
let glassy
function basalt() {
  if (glassy) return glassy
  const W = 20,
    P = { base: 0x35363b, hi: 0x55565c, lo: 0x25262a, dark: 0x17171a, glint: 0xb9c3cf, warm: 0x453a36 },
    b = new Brush(W, W, 1024, 1024, P.base, 5077),
    TAU = 6.2832
  b.sun = [0, 1]
  const w = [1, 2, 3, 5, 7].map((k, j) => [
      k,
      [0.55, 0.34, 0.22, 0.1, 0.06][j] * (0.6 + 0.6 * b.r()),
      b.r() * TAU,
      b.r() * TAU,
    ]),
    sway = (x, y) =>
      w.reduce(
        (s, [k, a, p, q]) => s + a * Math.sin((x / W) * TAU * k + p + 1.1 * Math.sin((y / W) * TAU + q)),
        0
      )
  for (let i = 0; i < 26; i++)
    b.mist(
      b.r() * W,
      b.r() * W,
      b.span(2, 4.6),
      b.pick([P.lo, P.lo, P.hi, P.dark, P.warm]),
      b.span(0.25, 0.5),
      0.45
    )
  for (let i = 0; i < 34; i++) {
    const x = b.r() * W,
      y = b.r() * W,
      l = b.span(4, 10),
      h = b.span(0.5, 1.3),
      a = (sway(x + 1, y) - sway(x - 1, y)) / 2
    b.stroke(x, y - h * 0.42, l, h, a, P.dark, 0.4, 0.1).stroke(
      x,
      y + h * 0.25,
      l * 0.95,
      h * 0.8,
      a,
      P.hi,
      0.26,
      0.1
    )
  }
  b.soften(8, 0.85)
  for (let y = 0; y < W;) {
    // a bundle of lines, then a smooth stretch
    const n = 3 + Math.floor(b.r() * 6),
      d = b.span(0.11, 0.24),
      x0 = b.r() * W,
      len = b.span(6, 17)
    for (let i = 0; i < n; i++) {
      const Y = y + i * d,
        a = x0 + b.span(-1.6, 1.6),
        e = a + len * b.span(0.6, 1),
        L = []
      for (let x = a; x < e; x += 0.3) L.push([x, Y + sway(x, Y)])
      if (L.length > 3) b.line(L, b.span(0.035, 0.085), P.dark, b.span(0.5, 0.85), P.hi, b.span(0.35, 0.75))
    }
    if (b.r() < 0.6)
      for (let k = 3 + Math.floor(b.r() * 6); k--;) {
        const x = x0 + b.r() * len * 0.8,
          Y = y + sway(x, y),
          l = b.span(0.3, 1.5),
          v = b.span(0.05, 0.15)
        b.stroke(x + v * 0.55, Y - l * 0.5, l, v * 1.6, -TAU / 4, P.dark, b.span(0.45, 0.8))
          .stroke(x, Y - l * 0.5, l * 0.96, v, -TAU / 4, blend(P.base, P.hi, b.span(0.3, 1)), 0.85)
          .stroke(x - v * 0.2, Y - l * 0.55, l * 0.6, 0.03, -TAU / 4, P.glint, b.span(0.12, 0.34))
      }
    y += n * d + b.span(0.35, 1.5)
  }
  b.soften(2, 0.3)
  for (let k = 0; k < 20; k++)
    b.line(
      b.walk(b.r() * W, b.r() * W, TAU / 4 + (b.r() - 0.5) * 1.6, 0.3, 5 + Math.floor(b.r() * 9), 0.9),
      b.span(0.03, 0.07),
      P.dark,
      0.9,
      P.hi,
      0.35
    )
  for (let k = 0; k < 130; k++) {
    const x = b.r() * W,
      y = b.r() * W
    b.stroke(
      x,
      y + sway(x, y) * 0.2,
      b.span(0.3, 1.5),
      b.span(0.03, 0.07),
      sway(x + 0.5, y) - sway(x - 0.5, y),
      P.glint,
      b.span(0.07, 0.22)
    )
  }
  b.each(500, (x, y) =>
    b.pebble(x, y, b.span(0.03, 0.09), { rock: P.base, hi: P.hi, lo: P.lo, dark: P.dark })
  )
  const c = b.finish(0.036, null, undefined, 0.05),
    m = new T.DataTexture(c.data, c.width, c.height)
  Object.assign(m, {
    image: c,
    magFilter: T.LinearFilter,
    minFilter: T.LinearMipmapLinearFilter,
    generateMipmaps: true,
    anisotropy: 4,
    colorSpace: T.SRGBColorSpace,
    flipY: false,
    needsUpdate: true,
    name: 'cave basalt',
  })
  m.wrapS = m.wrapT = T.RepeatWrapping
  m.repeat.set(16 / W, 16 / W)
  return (glassy = m)
}
const MADE = new WeakMap()
export function caves(c) {
  if (MADE.has(c)) return MADE.get(c)
  const L = (c.road?.routes?.list ?? [])
    .filter((r) => SHAPE[r.id]?.map === c.id)
    .map((r) => new Cave(c, r, SHAPE[r.id]))
  MADE.set(c, L)
  return L
}
// How far the lava has closed the mouth, 0..1. When it opens and shuts stands in tide.js alone (mouth); here only what one sees of it. A curtain comes down over 5 s to half its height (.5): one drives in under it, and sees how long he still has.
// For 2 s after it has shut the way in still takes who was on his way to it. Then lava wells up across the ramp behind the last one who got in (.7), and when he is through the mouth, and the lens behind him too, the curtain falls to the floor (1).
// It thins out again before the way opens. The eruption of the last lap shuts it for good, in the same 4.8 s, whatever the tide was doing. c: the course, the one that was built last if it is left out (the sound asks so)
let NOW = null
const SHUTS = (z) => 0.2 * go(z, 2.3, 2.8) + 0.3 * go(z, 3.8, 4.8)
export const fall = (t, c = NOW) => {
  if (!c?.tide) return 0
  const m = c.tide.mouth(t)
  return m.back > 90
    ? 0.5 * go(m.since, 0, 2) + SHUTS(m.since)
    : m.open
      ? 0.5 * go(-m.to, -3.2, 2)
      : (0.5 * go(m.since, -3.2, 2) + SHUTS(m.since)) * (1 - go(-m.back, -1.2, -0.01))
}
// The same for the low road, which only the eruption shuts: 0..1, first down the bank beside it, over the lane when the last one is through. It counts from the eruption itself, like the way in and the launch strips: that begins up to 6 s after the leader has crossed the line
const spill = (c) => {
  const e = c.leap
  return e?.on ? 0.4 * go(e.t, 0, 1.6) + 0.6 * Math.min(1, Math.max(0, (e.t - 3) / 3.4)) : 0
}
// Lava never runs under a kart without doing anything to it: its front waits behind whoever is still on the way, and follows him. o {t,v}: how far it had come in the last picture. to: how far it wants to be, cap: how far it may, pace: how much it makes up in a second. on: it does not go back
const creep = (o, t, to, cap, pace, on) => {
  const d = t - o.t,
    x = Math.min(to, d < 0 || d > 0.5 ? cap : Math.max(cap, o.v)),
    v = d < 0 || d > 0.5 ? x : Math.min(x, o.v + pace * d)
  o.t = t
  return (o.v = on && d >= 0 && d <= 0.5 ? Math.max(v, o.v) : v)
}
// The one that is farthest back: value(k) for each kart, 1 for one whom it does not touch
const last = (c, value) => {
  let m = 1
  for (const k of c.leap?.karts ?? []) m = Math.min(m, value(k))
  return m
}
class Cave {
  constructor(c, r, d) {
    Object.assign(this, { c, r, d })
    const o = {}
    let b = [1e9, -1e9, 1e9, -1e9]
    for (let u = d.mouth - 6; u <= d.end + 6; u += 3) {
      const p = r.point(u, 0, o)
      b = [Math.min(b[0], p.x), Math.max(b[1], p.x), Math.min(b[2], p.z), Math.max(b[3], p.z)]
    }
    const h = d.hall
    if (h)
      b = [
        Math.min(b[0], h.x - h.r),
        Math.max(b[1], h.x + h.r),
        Math.min(b[2], h.z - h.r),
        Math.max(b[3], h.z + h.r),
      ]
    if (d.raft) {
      const L = c.road.routes.list
      this.raft = L.find((r) => r.id === d.raft.lane)
      this.bed = L.find((r) => r.id === d.raft.bed)
    }
    this.box = [b[0] - 22, b[1] + 22, b[2] - 22, b[3] + 22]
    if (this.bed)
      for (let u = 60; u < this.bed.long; u += 6) {
        const p = this.bed.point(u, 0, o),
          B = this.box
        B[0] = Math.min(B[0], p.x - 13)
        B[1] = Math.max(B[1], p.x + 13)
        B[2] = Math.min(B[2], p.z - 13)
        B[3] = Math.max(B[3], p.z + 13)
      }
    this.ways = [r, this.raft, this.bed] // every lane that lies in this rock
  }
  // Height of the cone's face, on the map's own scale: its foot follows the land (io.js does the same)
  cone(x, z, land) {
    const [X, Z, R, H] = this.d.cone,
      t = Math.hypot(x - X, z - Z) / R
    let i = 1
    while (CONE[i][0] < t) i++
    const a = CONE[i - 1],
      b = CONE[i]
    const f = clamp((t - 0.097) / 0.873)
    return (
      H * (lerp(a[1], b[1], (t - a[0]) / (b[0] - a[0])) + 0.19 * Math.sin(Math.PI * Math.pow(f, 1.3))) +
      land * f * Math.min(1, t / 0.97)
    )
  }
  slid(x, z) {
    const [X, Z] = this.d.cone,
      [a, w] = this.d.rent,
      D = Math.hypot(x - X, z - Z)
    let e = Math.atan2(z - Z, x - X) - a
    e = Math.abs(Math.atan2(Math.sin(e), Math.cos(e)))
    return e > 1.5 + w ? -D : D * Math.sin(w - e)
  }
  // The beam that falls through the flank: metres inside its rim at (x,y,z)
  beam(x, y, z, far = 0) {
    const f = this.d.foot
    if (!f) return -99
    const a = x - f[0],
      b = y - f[1],
      e = z - f[2],
      t = a * SUN.x + b * SUN.y + e * SUN.z
    return t < -3
      ? -99
      : far
        ? Math.min(f[3] + far - Math.hypot(a - t * SUN.x, b - t * SUN.y, e - t * SUN.z), (46 - t) * 0.8)
        : f[3] - Math.hypot(a - t * SUN.x, b - t * SUN.y, e - t * SUN.z)
  }
  // The wall of the hall at height y, metres the rock stands out from the plain round: buttresses with a broad foot, a ledge that hangs over, a bench at the lake
  face(k, y) {
    const d = this.d,
      h = d.hall
    if (k.ang === undefined) {
      k.ang = Math.atan2(k.z - h.z, k.x - h.x)
      k.butt = 0
      for (const [a, w, o] of d.butt ?? []) {
        const e = k.ang - a,
          b = Math.abs(Math.atan2(Math.sin(e), Math.cos(e))) * h.r
        k.butt = Math.max(k.butt, o * (1 - go(b, w * 0.55, w * 1.35)))
      }
      k.led = 1.5 + 3.2 * noise(k.x * 0.05, 11, k.z * 0.05)
      k.out2 = 1.6 + 1.5 * noise(k.x * 0.09, 13, k.z * 0.09)
    }
    const t = y - d.lake
    return (
      k.butt * (1.25 - 0.75 * go(t, 2, 24)) +
      k.out2 * go(y, k.led - 1.3, k.led + 0.9) * (1 - 0.8 * go(y, k.led + 3.5, k.led + 11)) +
      1.7 * (1 - go(t, 0.7, 2.3))
    )
  }
  // Does the sun reach this point? Along its ray: through the hall, then out where the flank or the crater is open
  sun(x, y, z) {
    const { d } = this,
      h = d.hall
    if (!h || !d.rent) return 0
    const b = this.beam(x, y, z)
    if (b > -0.8) return clamp(b / 1.6 + 0.5)
    if (this.wall(x, z) < -4) return 0 // beyond the hall only that beam: through the ragged flank single faces were lit there, like red splinters
    for (let t = 1.5; t < 110; t += 2.5) {
      const X = x + SUN.x * t,
        Y = y + SUN.y * t,
        Z = z + SUN.z * t,
        D = Math.hypot(X - d.cone[0], Z - d.cone[1]),
        out = clamp(Math.min(this.slid(X, Z), Y - d.rent[2]) / 2.6 + 0.5) // soft edges, wider than one cell of the rock
      if (h.r - Math.hypot(X - h.x, Z - h.z) > 0) {
        if (Y > this.cone(X, Z, -9.5) - ROOF) return Math.max(out, clamp((d.hole - D) / 2.6 + 0.5))
      } else return out
    }
    return 0
  }
  // c.project(x,z) with only those pieces of road that can be the nearest one from its cell of 6 m: the same numbers, a tenth of the time
  main(x, z) {
    const { c } = this,
      C = 6,
      i = Math.floor(x / C),
      j = Math.floor(z / C),
      key = i * 4096 + j,
      N = c.nodes,
      n = c.count,
      far = (k, x, z) => {
        const p = N[k],
          q = N[(k + 1) % n],
          dx = q.x - p.x,
          dz = q.z - p.z,
          u = clamp(((x - p.x) * dx + (z - p.z) * dz) / (dx * dx + dz * dz))
        this.part = u
        return (x - p.x - u * dx) ** 2 + (z - p.z - u * dz) ** 2
      }
    let L = (this.cells ??= new Map()).get(key)
    if (!L) {
      const D = Float64Array.from({ length: n }, (_, k) => Math.sqrt(far(k, (i + 0.5) * C, (j + 0.5) * C))),
        d = D.reduce((a, b) => Math.min(a, b)) + C * 1.4143
      L = []
      for (let k = 0; k < n; k++) if (D[k] <= d) L.push(k)
      this.cells.set(key, L)
    }
    let best = 1e18,
      at = 0,
      t = 0
    for (const k of L) {
      const d = far(k, x, z)
      if (d < best) {
        best = d
        at = k
        t = this.part
      }
    }
    const s = (at + t) * c.size,
      p = c.at(s)
    return { s, side: (x - p.x) * Math.cos(p.a) + (z - p.z) * Math.sin(p.a) }
  }
  // While the hill is built every place is asked for several times
  column(x, z) {
    const M = this.memo
    if (!M) return this.columnAt(x, z)
    let L = M.get(x)
    if (!L) M.set(x, (L = new Map()))
    let k = L.get(z)
    if (!k) L.set(z, (k = this.columnAt(x, z)))
    return k
  }
  // Everything that depends on the place alone and not on the height
  columnAt(x, z) {
    const { c, r, d } = this,
      h = d.hall,
      k = { x, z }
    r.find(x, z)
    k.u = r.u
    k.q = r.q
    const u = clamp(k.u, 0, r.long),
      w = (k.w = full(r, u, k.q || 1))
    k.floor = r.top(u, clamp(k.q, -w, w)) + TOP
    k.out = Math.max(0, -k.u, k.u - r.long)
    k.land = c.ground(x, z) + TOP - 0.05
    k.up = d.cone ? Math.max(k.land, this.cone(x, z, k.land - TOP) + TOP) : k.land
    const m = this.main(x, z)
    k.road = Math.abs(m.side) - c.road.routes.rim(m.s, m.side) - 2.2
    if (h) {
      k.wall = this.wall(x, z)
      k.eye = d.hole - Math.hypot(x - d.cone[0], z - d.cone[1]) + 0.8 * noise(x * 0.4, 5, z * 0.4)
      k.rent = d.rent
        ? this.slid(x, z) + 2.2 * noise(x * 0.12, 3, z * 0.12) + 0.8 * noise(x * 0.4, 7, z * 0.4)
        : -99
    }
    if (this.raft && k.u > d.mouth && k.u < h.u1 + 104) {
      const f = this.raft,
        b = this.bed,
        o = {}
      f.find(x, z)
      k.v = f.u
      k.p = f.q
      if (k.v > 0 && k.v < f.long) {
        k.w2 = full(f, k.v, k.p || 1)
        k.top2 = f.point(k.v, clamp(k.p, -k.w2, k.w2), o).y + TOP
      } else k.v = -9
      b.find(x, z)
      k.e = b.u
      k.f = b.q
      if (k.e > 0 && k.e < b.long) {
        k.floorb = b.point(k.e, 0, o).y + TOP
        k.wb = full(b, k.e, k.f || 1)
      } else k.e = -9
      k.bay = this.bay(k, d.lake + 3)
    }
    k.sky = -9
    for (const [X, Z, R] of d.sky ?? [])
      k.sky = Math.max(k.sky, R - Math.hypot(x - X, z - Z) + 1.3 * noise(x * 0.3, 9, z * 0.3))
    return k
  }
  wall(x, z) {
    const { d } = this,
      h = d.hall
    let w = h.r - Math.hypot(x - h.x, z - h.z)
    for (const [X, Z, R] of d.lobe ?? []) w = Math.max(w, R - Math.hypot(x - X, z - Z))
    return w + 1.6 * noise(x * 0.13, 0, z * 0.13)
  } // metres inside the wall of the hall
  open(k, y) {
    // the hollow in column k at height y
    const { d } = this,
      h = d.hall,
      n = 0.55 * noise(k.x * 0.21, y * 0.21, k.z * 0.21) + 0.25 * noise(k.x * 0.53, y * 0.53, k.z * 0.53)
    const big = this.flare(k.u),
      W = k.w + 1.35 + FLARE[0] * big + this.slack(k),
      H = d.high + FLARE[1] * big,
      v = (y - k.floor) / H,
      q = Math.abs(k.q) / W
    let a = Math.min(
      (1 - Math.pow(Math.pow(q, 2.6) + Math.pow(Math.max(0, v), 2.2), 1 / 2.3)) * Math.min(W, H) +
        Math.max(-0.35, n),
      y - k.floor + 0.45
    )
    if (k.u < d.mouth - 9 || k.u > d.end + 7 || k.out > 0) a = -9
    if (h && k.wall > -3) {
      let b = Math.min(
        k.wall - (d.butt && k.wall < 12 ? this.face(k, y) : 0) + n,
        Math.max((k.up - ROOF - y) * 0.75 + n * 0.7, k.eye, Math.min(k.rent, y - this.edge(k))),
        y - d.lake + 1.8
      )
      if (k.u > h.u0 - 16 && k.u < h.u1 + 16) {
        // the wall of rock the lane runs on, down to the lake, and the arch through it
        const deep = k.floor - 0.45 - y,
          [A, B] = d.bridge,
          m = Math.abs(k.u - (A + B) / 2) / ((B - A) / 2),
          thick = 2.6 + n + (m < 1 ? 13 * m * m * m : 99)
        b = Math.min(
          b,
          -Math.min(deep, thick - deep, k.w + 1.0 + 0.16 * Math.max(0, deep) + n - Math.abs(k.q))
        )
      }
      a = Math.max(a, Math.min(b, -this.rib(k, y), -this.quay(k, y)))
    }
    // The river comes back beside the tube at a flat angle: what is left of the rock between the two hangs down in splinters, so above the kerbs they melt into one
    if (k.e > 0) {
      const B = Math.min(this.bay(k, y) + n, -this.rib(k, y)),
        m =
          k.e > 140 && k.e < 180
            ? (go(k.e, 140, 148) *
                (1 - go(k.e, 168, 180)) *
                go(y - Math.max(k.floor, k.floorb), 1.5, 3.2) *
                Math.max(0, 8 - Math.abs(a - B)) ** 2) /
              32
            : 0
      a = Math.max(a, B) + m
    }
    // Where the leaper's lane joins the bore again: room at its outer side too, for a kart that slides along the kerb there and the lens behind it
    if (k.v > 78 && k.v < this.raft.long) {
      const W = k.w2 + JOIN,
        H = d.high + 0.6 + 1.5 * go(k.v, 100, 106) * (1 - go(k.v, 114, 119)),
        q = Math.abs(k.p) / W,
        v = (y - k.top2) / H
      a = Math.max(
        a,
        Math.min(
          (1 - Math.pow(Math.pow(q, 2.6) + Math.pow(Math.max(0, v), 2.2), 1 / 2.3)) * W + n,
          y - k.top2 + 0.45,
          (this.raft.long - k.v) * 0.6
        )
      )
    }
    // The gutter in which the lake runs off beside the lane
    const run = this.run(k)
    if (run && run.w > 0.1) {
      const e = (k.q * run.side - run.q) / run.w
      const g = Math.min(
        (1 - Math.pow(Math.abs(e), 2.4)) * run.w + n * 0.7,
        y - run.y + 1.2,
        (k.floor + 4.6 - 1.5 * e * e - y) * 0.8
      )
      a = Math.max(a, g) + (Math.max(0, 2.4 - Math.abs(a - g)) ** 2 / 9.6) * go(y - k.floor, 1.2, 2.6)
    } // the edge where its low roof meets the bore is rounded: it was a sharp ledge that began in a step, a dark triangle on the right wall at s 700 to 710
    if (h && k.rent > -3 && k.eye < 9 && k.up > k.land) a = Math.max(a, Math.min(k.rent, y - this.edge(k)))
    if (k.sky > -4) a = Math.max(a, Math.min(k.sky, y - k.floor - 3))
    if (d.foot)
      a = Math.max(
        a,
        Math.min(
          this.beam(k.x, y, k.z) + 0.9 + n,
          y - Math.max(k.floorb ?? -99, Math.abs(k.q) < k.w + 2 ? k.floor : -99) - 1.5
        )
      )
    // Over the lane that comes back from the lake hall and open flank lie close above the roof: 2.5 m of rock stay between them, or there is a hole in it
    if (k.e > 56 && k.e < 100 && y > k.floorb + this.tall(k) - 1.5) {
      const w = go(k.e, 56, 63) * (1 - go(k.e, 90, 100)),
        B = this.bay(k, y) + n
      a = Math.min(a, Math.max(B, -B - 2.5 + 9 * (1 - w)))
    }
    // Behind the plate the hill ends steeply: some metres of rock stay between its bay and the open air (sky showed through that wall)
    if (k.e > 44 && k.e < 72 && y > k.floorb + 4)
      a = Math.min(a, Math.max((this.rock(k, y) - 6.5) * 0.6, a - 9 * go(Math.abs(k.q), k.w + 2, k.w + 5)))
    return Math.min(a, this.verge(k, y))
  }
  // The tongue of rock from which one leaps over the lake: a second rib that leaves the bridge, stands on one pier and ends in the air. > 0 inside it
  rib(k, y) {
    const g = this.d.raft
    if (!g || !(k.v > g.rib[0])) return -9 // (the spire stands beside it)
    const deep = k.top2 - 0.45 - y,
      n = 0.7 * noise(k.x * 0.3, y * 0.3, k.z * 0.3),
      t = (k.v - g.rib[0]) / (g.pier[0] - g.rib[0]),
      near = g.pier[1] + 0.12 * Math.max(0, deep - 3) - Math.abs(k.v - g.pier[0]),
      thick = 2.2 + n + (t < 1 ? 11 * Math.pow(1 - clamp(t * 1.6), 2) : 2.4 * go(k.v, g.rib[1], g.pier[0]))
    const e = g.horn,
      D = Math.hypot(k.x - e[0], k.z - e[1]),
      up = y - k.floor,
      horn = Math.min(
        e[2] * (up > 0 ? 1 - Math.pow(up / e[3], 1.5) * 0.86 : 1) + 0.12 * Math.max(0, -up) + 0.8 * n - D,
        (e[3] + n - up) * 0.45
      )
    return Math.max(
      horn,
      Math.min(
        deep,
        Math.max(thick - deep, near),
        k.w2 + 0.75 + (near > 0 ? 0.13 : 0.05) * Math.max(0, deep) + n - Math.abs(k.p),
        g.rib[1] + 0.4 * n - k.v - 0.35 * Math.max(0, deep - 1)
      )
    )
  }
  // Between the bay and the lane it leads back to there is no wall, or it would be thin and full of splinters. Where the river goes its own way, more than 8 m apart, a pointed rock stands between them
  beside(k) {
    return k.f > 0 && k.q < 0 && k.u > this.d.hall.u1 - 26 && k.u < this.d.hall.u1 + 84 && k.q > -34
  }
  // Room for the lens behind a kart that slides: at the outer side where the leaper's lane has joined, and all around in the loop
  slack(k) {
    return this.d.raft
      ? (k.q < 0 ? 2.8 * go(k.u, 214, 224) * (1 - go(k.u, 246, 260)) : 0) +
          0.8 * go(k.u, 240, 256) * (1 - go(k.u, 296, 310))
      : 0
  }
  // The lava at metre e of the lake's skin: level, then it falls away with it
  level(e, floor) {
    return e > this.d.raft.flat ? Math.min(this.d.lake, floor - 0.02) : this.d.lake
  }
  // What stands in it behind the leap: the plate where one comes down, the shelf of crust to its right up to the ledge, and the rock over which the lane runs ashore. > 0 inside it
  quay(k, y) {
    return Math.max(this.plate(k, y), this.bank(k, y))
  }
  // To the right of the lake a bank of crust, from under the tongue to the plate and back to the foot of the ledge. It stands where the lane ends for a kart (its body reaches 1.3 m further than that limit)
  bank(k, y) {
    const g = this.d.raft.bank
    if (!g || !(k.e > g[0] - 3 && k.e < g[1] + 6 && k.f > 0)) return -9
    const top = this.crest(k) - y
    return Math.min(
      top,
      k.v > 58 ? Math.max(64.9 - k.v, k.p - k.w2 - 0.7) : 9,
      k.f -
        this.bed.wide(k.e, 1) -
        1.45 -
        0.1 * Math.max(0, 1 - top) +
        0.35 * noise(k.x * 0.45, y * 0.6, k.z * 0.45),
      (k.e - g[0]) * 0.7,
      (g[1] - k.e) * 0.7 + 3
    )
  }
  crest(k) {
    return this.level(k.e, k.floorb) + 1 + 0.3 * noise(k.x * 0.25, 2, k.z * 0.25) + 0.05 * Math.min(6, k.f)
  }
  plate(k, y) {
    const e = k.v - 64.6
    if (!(e > -1)) return -9
    const deep = k.top2 - 0.45 - y
    return Math.min(
      deep,
      e - 0.15 * Math.max(0, deep),
      k.w2 + 0.55 + 0.16 * Math.max(0, deep) + 0.5 * noise(k.x * 0.35, y * 0.35, k.z * 0.35) - Math.abs(k.p),
      (118 - k.v) * 0.6
    )
  }
  // Height of the bay's roof over the lake: who leaps flies up to 10 m over it, and the lens another 4 m higher
  // Under the leap itself it is 3 m higher: who hops at the edge flies 2 m over the line and touched the ceiling, which costs a quarter of his speed
  // To the left of that line the river runs off under a low arch: who aimed past the plate flew over most of the lava and was as fast as the tube
  // Who hops at the edge flies 80 m, over the whole plate, and lands on the shore behind it: the roof comes down behind that line (44 m/s: -2.3 m at raft metre 87, -4 at 99)
  tall(k) {
    const low = this.d.high + 0.6,
      arch = (k.v > 0 ? go(-k.p, 5, 9) : 1) * go(k.e, 38, 50)
    return (
      lerp(lerp(TALL, low, go(k.e, 46, 74)) + 6.8 * go(k.e, 18, 36) * (1 - go(k.e, 104, 138)), low, arch) +
      1.7 * go(k.e, 60, 66) * (1 - go(k.e, 71, 77)) * (1 - arch)
    )
  }
  // The bay where that lane comes down: the lake reaches in, then a shore. Its hollow runs into the hall and into the bore
  bay(k, y) {
    const { d } = this,
      g = d.raft
    if (!g || !(k.e > 0)) return -9
    const W = k.wb + 1.7,
      H = this.tall(k),
      lava = k.e < g.shore,
      lev = lava ? this.level(k.e, k.floorb) : k.floorb,
      low = lerp(lev - 1.8, k.floorb - 0.5, go(k.e, g.shore - 3, g.shore + 1.5)),
      v = (y - lev) / H,
      Q = Math.abs(k.f) / W,
      q = this.beside(k) ? lerp(Math.min(0.5, Q), Q, go(k.f - k.wb - k.q - k.w, 5, 8) * go(k.e, 84, 100)) : Q
    const a = Math.min(
      (1 - Math.pow(Math.pow(q, 2.6) + Math.pow(Math.max(0, v), 2.2), 1 / 2.3)) * Math.min(W, H),
      y - low,
      (this.bed.long - 6 - k.e) * 0.8
    )
    return Math.min(
      a,
      -Math.min(k.floor - 0.45 - y, k.w + 1 + 0.16 * Math.max(0, k.floor - 0.45 - y) - Math.abs(k.q)),
      -this.quay(k, y)
    )
  } // the rock under the lane it comes back to
  // The main road runs along the way out: beside it the hollow stays under its verge
  verge(k, y) {
    return Math.max(k.road + 1.5, k.land - 1.7 - y)
  }
  rock(k, y) {
    return Math.max(this.hump(k, y), k.up - 1.1 + 1.35 * go(k.sky, -4, -1.2) * go(k.road, -1.5, 0.5) - y)
  }
  edge(k) {
    return (k.edge ??=
      Math.max(k.land + 0.7, this.d.rent[2]) +
      1.9 * noise(k.x * 0.2, 1, k.z * 0.2) +
      0.7 * noise(k.x * 0.6, 1, k.z * 0.6))
  }
  // Beside the lane at metre u: middle (metres from the lane's), half width and level of the running lava
  run(k) {
    const [a, b, side] = this.d.run ?? [1, 0]
    if (k.u < a || k.u > b) return null
    const w = 2.5 * go(k.u, a, a + 12) * (1 - go(k.u, b - 10, b))
    return { side, w, q: k.w + 0.9 + w, y: this.d.lake - (k.u - a) * 0.028 }
  }
  // 0..1: how much of a hump the lane needs at metre u, by how near its roof comes to land and cone, over its whole width
  bare(u) {
    const { r, d } = this
    if (!this.need) {
      const o = {},
        N = (this.need = [])
      for (let m = 0; m <= r.long; m += 2) {
        let n = -9
        const w = full(r, m, 1)
        for (const q of [-w - 1, -w / 2, 0, w / 2, w + 1]) {
          const p = r.point(m, q, o),
            h =
              (d.high + FLARE[1] * this.flare(m)) *
              Math.pow(1 - Math.min(1, Math.abs(q) / (w + 1.35)) ** 2.6, 0.45)
          const g = this.c.ground(p.x, p.z)
          n = Math.max(n, p.y + TOP + h + 2.6 - Math.max(g, d.cone ? this.cone(p.x, p.z, g) : g))
        }
        N.push(n)
      }
      for (let i = 0; i < 3; i++)
        this.need = this.need.map((n, j, L) => Math.max(n, ((L[j - 1] ?? n) + n + (L[j + 1] ?? n)) / 3))
    }
    const i = clamp(u / 2, 0, this.need.length - 1.01),
      j = Math.floor(i)
    return go(lerp(this.need[j], this.need[j + 1], i - j), -1.5, 1)
  }
  flare(u) {
    return Math.max(
      1 - go(u, this.d.mouth + 14, this.d.mouth + 36),
      0.62 * go(u, this.d.end - 36, this.d.end - 10) * (1 - go(u, this.d.end - 1, this.d.end + 4))
    )
  }
  hollow(x, y, z) {
    const b = this.box
    if (x < b[0] || x > b[1] || z < b[2] || z > b[3]) return -9
    const k = this.column(x, z),
      h = this.d.hall
    let a = this.open(k, y)
    if (h && k.wall <= -3) a = Math.max(a, k.wall)
    return k.sky > -4 ? Math.max(a, Math.min(k.sky + 1.5, y - k.floor - 3, this.verge(k, y))) : a
  }
  // The lens stays inside the hollow. Behind a kart that slides along a wall it would hang in the rock (the wall is an arch and leans over him): it moves towards the heart of the bore until there is LENS metres of air around it,
  // or as much as this place has. It gives way softly, but never leaves less than half of that. Outside, before the mouth or behind the way out, the open air is just as good. Returns the metres it moved.
  // With the lens itself (cam) it also turns half way back to the kart, so that he stays in the picture
  // dt: seconds since the last picture. The lens gives way per second, not per picture: a screen with 120 pictures a second shows the same movement as one with 60
  keep(eye, kart, cam, dt = 1 / 60) {
    const { box: b } = this,
      k = Math.floor((kart.side + 500) / 1000),
      way = this.ways.find((w) => w && w.k === k),
      A = (this.airs ??= [])
    for (const t of (this.flanks ??= this.c.road.routes.list.filter((t) => FLANKS[t.id])))
      aside(t, eye, kart, k, dt)
    if (!way || eye.x < b[0] || eye.x > b[1] || eye.z < b[2] || eye.z > b[3]) return (this.push = 0)
    const air = (x, y, z) => {
      const c = this.column(x, z)
      let a = this.open(c, y)
      if (c.sky > -4) a = Math.max(a, Math.min(c.sky + 1.5, y - c.floor - 3))
      return Math.max(a, -this.rock(c, y))
    }
    way.find(eye.x, eye.z)
    const d = this.d,
      free = way === this.r && (way.u < d.mouth - 4 || way.u > d.end + 3),
      m = way.point(clamp(way.u, 0, way.long), 0, (this.lens ??= {}))
    let dx = m.x - eye.x,
      dy = Math.min(0, m.y + HEART - eye.y),
      dz = m.z - eye.z
    const l = Math.hypot(dx, dy, dz) || 1,
      n = Math.floor(Math.min(l, 4) / 0.4)
    dx /= l
    dy /= l
    dz /= l
    let best = -99
    for (let i = 0; i <= n; i++)
      best = Math.max(best, (A[i] = air(eye.x + dx * i * 0.4, eye.y + dy * i * 0.4, eye.z + dz * i * 0.4)))
    const to = (want) => {
      if (A[0] >= want) return 0
      for (let i = 1; i <= n; i++)
        if (A[i] >= want) return 0.4 * (i - 1 + (want - A[i - 1]) / (A[i] - A[i - 1]))
      return 0
    }
    const want = free ? -99 : Math.min(LENS, best - 0.15),
      need = to(want),
      was = this.push ?? 0,
      s = (this.push = Math.max(
        to(want * 0.5),
        was + (need - was) * (1 - Math.pow(need > was ? 0.7 : 0.92, dt * 60))
      )),
      yaw = () => Math.atan2(kart.x - eye.x, -(kart.z - eye.z)),
      a0 = yaw()
    eye.x += dx * s
    eye.y += dy * s
    eye.z += dz * s
    if (cam && s > 0.01) {
      const e = yaw() - a0
      cam.rotation.y -= 0.6 * Math.atan2(Math.sin(e), Math.cos(e))
    }
    return s
  }
  // The foundations of what stands on the hill go deep, and some came through the ceiling: their corners end in the rock above it
  clear(scene) {
    const b = this.box
    scene.traverse((o) => {
      if (o.name !== 'landmarks') return
      const { position: P, bone: B } = o.geometry.attributes
      let n = 0
      for (let i = 0; i < P.count; i++) {
        const x = P.getX(i),
          z = P.getZ(i)
        if (B?.getX(i) > 0.5 || x < b[0] || x > b[1] || z < b[2] || z > b[3]) continue
        const y = P.getY(i)
        let h = y
        while (h < y + 9 && this.hollow(x, h, z) > -1.2) h += 0.3
        if (h > y && h < y + 9) {
          P.setY(i, h)
          n++
        }
      }
      if (n) P.needsUpdate = true
    })
  }
  // The hump over a mouth: rock from the lane's side to above the bore, its front leaning back. > 0 inside it
  hump(k, y) {
    return Math.max(
      this.swell(k, y),
      this.d.foot ? this.beam(k.x, y, k.z, 3.4) + 0.9 * noise(k.x * 0.3, y * 0.3, k.z * 0.3) : -9
    )
  }
  swell(k, y) {
    const { d } = this,
      n = 1.5 * noise(k.x * 0.16, y * 0.16, k.z * 0.16) + 0.6 * noise(k.x * 0.45, y * 0.3, k.z * 0.45),
      t = y - k.floor,
      big = this.flare(k.u),
      top = d.high + FLARE[1] * big + 3
    const deep = k.sky > -7 ? 0 : this.bare(k.u) // only where the bore comes near the surface
    // Over the bay the foot of the cone swells
    let bay = -9
    if (k.e > 16 && this.bed) {
      const l = this.bed.long,
        top = (this.tall(k) + 4.6) * (1 - go(k.e, l - 24, l - 3)),
        t = y - k.floorb,
        u1 = this.d.hall.u1,
        F = Math.abs(k.f),
        f = lerp(
          F,
          Math.min(5, F),
          k.f > 0 ? go(-k.q, -13, -2) * go(k.u, u1 - 34, u1 - 22) * (1 - go(k.u, u1 + 50, u1 + 66)) : 0
        )
      bay = Math.min(
        k.wb + 5.6 + (top - t) * 0.75 - f + n,
        top - t - 0.022 * f * f + n * 0.8,
        (k.e - 16) * 0.8,
        (l - 1 - k.e) * 0.9
      )
    }
    // and over the place where the leaper's lane joins the bore again: it is wide there
    if (this.d.raft && k.u > 198 && k.u < 264) {
      const T =
          (d.high + 5.2 + 2.6 * go(k.u, 203, 210) * (1 - go(k.u, 224, 234))) *
          go(k.u, 198, 210) *
          (1 - go(k.u, 248, 264)),
        t = y - k.floor
      bay = Math.max(
        bay,
        Math.min(
          k.w + 8.5 + (T - t) * 0.75 - Math.abs(k.q) + n,
          T - t - 0.016 * k.q * k.q + n * 0.8,
          k.road * 1.2 - Math.max(0, t) * 0.25
        )
      )
    }
    if (deep <= 0 || k.out > 0) return bay
    const side = k.w + 3.6 + FLARE[0] * big + (top - t) * 0.62 - Math.abs(k.q),
      lid = top * deep - t - 0.018 * k.q * k.q,
      front = k.u - d.mouth - 0.42 * Math.max(0, t - 2),
      back = d.end - k.u - 0.42 * Math.max(0, t - 2)
    return Math.max(
      bay,
      Math.min(side + n, lid + n * 0.8, front + n * 0.5, back + n * 0.5, k.road * 1.2 - Math.max(0, t) * 0.25)
    )
  }
  // Baked light at a point with its normal. out: r g b of daylight, then how much light of the lake, then of the lava that stands in the mouth when it is shut
  inside(k, y) {
    const { d } = this,
      h = d.hall,
      a = this.open(k, y)
    return (
      a + this.rock(k, y) > -0.12 &&
      (k.bay > -2 ||
        (k.u > d.mouth + 0.5 + 0.42 * Math.max(0, y - k.floor - 2) && k.u < d.end - 0.5) ||
        (h && k.wall > -2.5) ||
        (d.foot && y < k.up - 0.6 && this.beam(k.x, y, k.z) > -3))
    )
  }
  lit(x, y, z, nx, ny, nz, k, out, inside = this.inside(k, y), lane = false) {
    const { d, r } = this,
      h = d.hall,
      a = k.u - d.mouth,
      b = d.end - k.u
    out[4] =
      Math.exp(-Math.abs(a + 2) / (a < 0 ? 4 : 5)) * (a < 0 ? clamp(1.15 - Math.abs(k.q) / 16) * 0.75 : 1)
    const l = 0.87 * clamp(nx * SUN.x + ny * SUN.y + nz * SUN.z),
      ray = k.ray ?? 0
    if (!inside) {
      const L = l + 0.19 * clamp(ny),
        w = 0.42 * go(ny, 0.55, 0.95)
      out[0] = 0.16 + L * 1.15 + w * (L + 0.1) * 2.75
      out[1] = 0.18 + L + w * (L + 0.1) * 1.32
      out[2] = 0.28 + 0.82 * L - w * (L + 0.1) * 0.3
      out[3] = 0
      return out
    }
    const day =
      0.5 * Math.exp(-Math.max(0, a) / 4) + (h && k.wall > -2.5 ? 0 : 2.2 * Math.exp(-Math.max(0, b) / 17))
    let g = 0,
      sky = 0,
      spot = 0,
      dim = 1,
      off0 = 1,
      shade = 1
    // The lake lights what is near its level and turned to it. Higher up the hall loses itself in the dark, but for the sky where the flank is gone
    if (h) {
      const arm = this.raft && k.e > d.raft.flat && k.bay > -4,
        m = arm ? this.bed.point(Math.min(k.e, d.raft.shore), clamp(k.f, -4, 4), (this.t2 ??= {})) : null,
        lake = arm ? this.level(k.e, k.floorb) : d.lake,
        X = arm ? m.x : lerp(h.x, x, 0.55),
        Z = arm ? m.z : lerp(h.z, z, 0.55),
        v = [X - x, lake - y, Z - z],
        l = Math.hypot(...v) || 1,
        off = k.wall > -2.5 || k.bay > -1 ? 0 : k.u < h.u0 ? h.u0 - k.u : k.u - h.u1,
        hall = off ? Math.exp(-Math.max(0, off) / 9) : 1,
        deep = off
          ? 0.22 * Math.exp(-Math.max(0, y - k.floor) / 3)
          : 1.25 *
            Math.exp(-Math.max(0, y - lake - 1) / 3.6) *
            (k.bay > -1 ? 1 - 0.62 * go(-k.wall, -3, 10) : 1)
      g =
        hall *
        (0.05 + 0.95 * clamp(((v[0] * nx + v[1] * ny + v[2] * nz) / l) * 0.62 + 0.38) ** 1.6) *
        (deep + 0.006)
      if (k.rent > -9 && k.wall > -3) sky += 0.7 * go(k.rent, -9, 4) * go(y, -6, 6)
      if (d.foot) {
        const b = this.beam(x, y, z)
        if (b > -7) sky += 0.55 * go(b, -7, 0) * go(y, -7, 3)
      }
      if (!off && d.butt && k.wall < 14 && k.wall > -3) {
        this.face(k, y)
        g *= lerp(0.62, 1.22, clamp(k.butt / 4.5)) * (1 - 0.45 * clamp(-ny * 1.6 - 0.2))
      } // the recesses between the buttresses lie in the dark, and so does what hangs over
      off0 = off
      dim = off ? 0.62 : 1 - 0.72 * go(y, d.lake + 9, d.lake + 26)
      for (const [X, Z, R] of d.sky ?? []) {
        const s = k.land - y,
          q = R - Math.hypot(x - X - SHAFT[0] * s, z - Z - SHAFT[1] * s)
        if (s > 0) {
          sky += 0.9 * Math.exp(-Math.max(0, Math.hypot(x - X, z - Z) - R) / 10)
          spot = Math.max(spot, clamp(q / 1.6 + 0.4))
        }
      }
    }
    const run = this.run(k)
    if (run && run.w > 0.1) {
      const p = r.point(clamp(k.u, 0, r.long), 0, (this.t ??= {})),
        e = run.q * run.side - k.q,
        v = [e * Math.cos(p.a), run.y - y, e * Math.sin(p.a)],
        l = Math.hypot(...v) || 1
      g +=
        0.72 *
        Math.min(1, run.w / 2) *
        (0.03 + 0.97 * clamp(((v[0] * nx + v[1] * ny + v[2] * nz) / l) * 0.6 + 0.4) ** 1.6) *
        Math.min(1, (3 / Math.max(2, l)) ** 2.6)
    }
    for (const [e, w] of r.d.pads ?? [])
      g += 0.14 * Math.exp(-(((k.u - e * r.long) / 5) ** 2)) * Math.exp(-Math.max(0, y - k.floor) / 2.4) // a launch strip shines on the walls beside it
    // Spire, tongue and plate stand over the lake: dark basalt, no pale daylight on it, and the lava warms the lower side
    if (this.raft && (k.v > 0 || k.e > 0) && !(lane && ny >= 0.8)) {
      const w = go(Math.max(this.rib(k, y), this.quay(k, y)), -1.5, -0.4) * (lane ? 1 - go(ny, 0.45, 0.8) : 1)
      sky *= 1 - 0.75 * w
      spot *= 1 - 0.75 * w
      shade = 1 - 0.7 * w
      g += w * (0.045 + 0.5 * Math.exp(-Math.max(0, y - d.lake - 1) / 5.5)) * (0.55 - 0.45 * ny)
      dim *= 1 - 0.38 * w
    }
    const s = (0.46 + 0.2 * ny) * dim + day * (0.45 + 0.55 * Math.abs(nz)) + sky * (0.7 + 0.5 * ny),
      S = shade * Math.max(ray, spot) * (0.25 + 1.1 * l) * 5.2
    out[0] = s * 0.93 + S * 1.14
    out[1] = s * 0.96 + S * 0.86
    out[2] = s * 1.13 + S * 0.54
    out[3] = g
    return out
  }
  *build(scene) {
    NOW = this.c
    this.c.hollows = caves(this.c)
    const over = this.flow(scene)
    this.pit(scene)
    this.memo ??= new Map()
    yield
    NOW = this.c
    const { d, r, box } = this,
      h = d.hall,
      G = GRID,
      nx = Math.ceil((box[1] - box[0]) / G),
      nz = Math.ceil((box[3] - box[2]) / G),
      low = Math.min(...Array.from({ length: Math.ceil(r.long / 3) }, (_, i) => r.point(i * 3, 0, {}).y)),
      y0 = Math.min(low, (h ? d.lake : 0) - (d.run ? (d.run[1] - d.run[0]) * 0.028 : 0)) - 5,
      ny = (Math.ceil((h ? d.cone[3] + 4 : 30) - y0) / G) | 0
    // Columns first (the search along the lane is the dear part), then heights
    const K = [],
      N = (nx + 1) * (ny + 1) * (nz + 1),
      F = new Float32Array(N),
      at = (i, j, k) => (k * (nx + 1) + i) * (ny + 1) + j,
      own = new Uint8Array(N)
    for (let k = 0; k <= nz; k++)
      for (let i = 0; i <= nx; i++) {
        if (!i) yield
        const q = this.column(box[0] + i * G, box[2] + k * G)
        K.push(q)
        const far = Math.abs(q.q) > 30 && !(h && q.wall > -6) && q.sky < -6
        for (let j = 0; j <= ny; j++) {
          const y = y0 + j * G,
            n = at(i, j, k)
          if (far) {
            F[n] = y - q.up
            continue
          }
          const a = this.open(q, y),
            p = this.hump(q, y),
            e = q.up - 1.1 + 1.35 * go(q.sky, -4, -1.2) * go(q.road, -1.5, 0.5) - y,
            rock = Math.max(p, e)
          F[n] = Math.max(a, -rock)
          own[n] =
            ((q.u < d.end + 5 || (h && q.wall > -4)) && (a > -rock - 1.7 || p > e - 0.6)) ||
            (q.u >= d.end + 5 && Math.abs(q.q) > 24 && p > e - 0.6)
              ? 1
              : 0
        }
      } // (behind the way out the ground beside the lane takes over, routes-look.js; the wall of the hall is ours wherever it stands)
    // Surface nets: one point in every cell that the surface runs through, one quad for every edge it crosses
    const P = [],
      O = [],
      id = new Int32Array(N).fill(-1),
      out = [0, 0, 0, 0, 0],
      E = [
        [0, 0, 0],
        [1, 0, 0],
        [0, 1, 0],
        [1, 1, 0],
        [0, 0, 1],
        [1, 0, 1],
        [0, 1, 1],
        [1, 1, 1],
      ],
      PAIR = [
        [0, 1],
        [2, 3],
        [4, 5],
        [6, 7],
        [0, 2],
        [1, 3],
        [4, 6],
        [5, 7],
        [0, 4],
        [1, 5],
        [2, 6],
        [3, 7],
      ],
      v = new Float32Array(8)
    for (let k = 0; k < nz; k++)
      for (let i = 0; i < nx; i++)
        for (let j = 0; j < ny; j++) {
          if (!i && !j) yield
          let m = 0,
            w = 0
          for (let e = 0; e < 8; e++) {
            const n = at(i + E[e][0], j + E[e][1], k + E[e][2])
            v[e] = F[n]
            if (v[e] > 0) m++
            w |= own[n]
          }
          if (!m || m === 8) continue
          let x = 0,
            y = 0,
            z = 0,
            n = 0
          for (const [a, b] of PAIR)
            if (v[a] > 0 !== v[b] > 0) {
              const t = v[a] / (v[a] - v[b])
              x += lerp(E[a][0], E[b][0], t)
              y += lerp(E[a][1], E[b][1], t)
              z += lerp(E[a][2], E[b][2], t)
              n++
            }
          id[at(i, j, k)] = P.length / 3
          O.push(w)
          P.push(box[0] + (i + x / n) * G, y0 + (j + y / n) * G, box[2] + (k + z / n) * G)
        }
    // Left of the plate the roof comes down seven metres within four, slantwise to the grid. Its edge is light and dark by turns there however one cuts it, so its faces are lit round instead of flat
    const blunt = (k) =>
      this.raft && k.v > 50 && k.v < 98
        ? go(k.v, 50, 58) * (1 - go(k.v, 90, 98)) * go(-k.p, 3, 5.5) * (1 - go(-k.p, 10, 13))
        : 0
    // A quad is cut along the diagonal over which its two halves lie flatter (cosine between them): always the same one gave a crease that runs slantwise over the grid a row of teeth, light and dark by turns
    const even = (a, b, e, f) => {
      const g = [a, b, e, f].map((o) => o * 3),
        N = (i, j, k) => {
          const x = P[j] - P[i],
            y = P[j + 1] - P[i + 1],
            z = P[j + 2] - P[i + 2],
            X = P[k] - P[i],
            Y = P[k + 1] - P[i + 1],
            Z = P[k + 2] - P[i + 2]
          return [y * Z - z * Y, z * X - x * Z, x * Y - y * X]
        },
        p = N(g[0], g[1], g[2]),
        q = N(g[0], g[2], g[3])
      return (p[0] * q[0] + p[1] * q[1] + p[2] * q[2]) / (Math.hypot(...p) * Math.hypot(...q) || 1)
    }
    const X = [],
      quad = (a, b, e, f, flip) => {
        if (a < 0 || b < 0 || e < 0 || f < 0 || !(O[a] & O[b] & O[e] & O[f])) return
        even(b, e, f, a) > even(a, b, e, f) + 0.01
          ? flip
            ? X.push(a, f, b, b, f, e)
            : X.push(a, b, f, b, e, f)
          : flip
            ? X.push(a, e, b, a, f, e)
            : X.push(a, b, e, a, e, f)
      }
    for (let k = 1; k < nz; k++)
      for (let i = 1; i < nx; i++)
        for (let j = 1; j < ny; j++) {
          if (i === 1 && j === 1 && k % 8 === 0) yield
          const a = F[at(i, j, k)] > 0
          if (a !== F[at(i + 1, j, k)] > 0)
            quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], a)
          if (a !== F[at(i, j + 1, k)] > 0)
            quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], a)
          if (a !== F[at(i, j, k + 1)] > 0)
            quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], a)
        }
    // Two skins: outside the basalt of the cone, inside the dark benches that the flowing lava left on the walls. Flat faces, as rock breaks; light at every corner
    const skins = [new Skin(), new Skin()],
      a = new T.Vector3(),
      b = new T.Vector3(),
      e = new T.Vector3(),
      n = new T.Vector3(),
      m = new T.Vector3(),
      N3 = new Float32Array(P.length),
      KV = [],
      col = (o) => {
        if (!KV[o]) {
          const x = P[o * 3],
            y = P[o * 3 + 1],
            z = P[o * 3 + 2],
            k = (KV[o] = { ...this.column(x, z) })
          k.ray = (k.wall > -4 || k.bay > -3) && y < k.up + 1 ? this.sun(x, y, z) : 0
        }
        return KV[o]
      }
    for (let i = 0; i < X.length; i += 3) {
      a.fromArray(P, X[i] * 3)
      b.fromArray(P, X[i + 1] * 3)
      e.fromArray(P, X[i + 2] * 3)
      n.crossVectors(m.copy(b).sub(a), e.clone().sub(a))
      for (const q of [X[i], X[i + 1], X[i + 2]]) {
        N3[q * 3] += n.x
        N3[q * 3 + 1] += n.y
        N3[q * 3 + 2] += n.z
      }
    }
    // Which skin: open()+rock() is above 0 on the walls of the hollow and below 0 outside. A face that the line crosses is cut along it, so that the rim of a mouth is a clean edge
    const SV = [],
      sideOf = (o) =>
        (SV[o] ??= (() => {
          const x = P[o * 3],
            y = P[o * 3 + 1],
            z = P[o * 3 + 2],
            q = col(o),
            R = this.rock(q, y)
          return q.bay > -2 ||
            (q.u > d.mouth + 0.2 && q.u < d.end - 0.2) ||
            (h && q.wall > -2.5) ||
            (d.foot && this.beam(x, y, z) > -3)
            ? R > 1.1
              ? 1
              : off(o, x, y, z)
            : -1
        })()),
      off = (o, x, y, z) => {
        const l = 0.6 / (Math.hypot(N3[o * 3], N3[o * 3 + 1], N3[o * 3 + 2]) || 1),
          t = this.column(x + N3[o * 3] * l, z + N3[o * 3 + 2] * l),
          Y = y + N3[o * 3 + 1] * l
        return this.open(t, Y) + this.rock(t, Y)
      } // looked at from a step off the face: where the rock is thin its other side is near
    for (let i = 0; i < X.length; i += 3) {
      if (i % 360 === 0) yield
      const V = [X[i], X[i + 1], X[i + 2]],
        s = V.map(sideOf)
      a.fromArray(P, V[0] * 3)
      b.fromArray(P, V[1] * 3)
      e.fromArray(P, V[2] * 3)
      n.crossVectors(m.copy(b).sub(a), e.clone().sub(a)).normalize()
      const f = 0.94 + 0.12 * (hash(V[0], 3, 7) * 0.5 + 0.5),
        c = m
          .copy(a)
          .add(b)
          .add(e)
          .multiplyScalar(1 / 3),
        q = { wall: h ? this.wall(c.x, c.z) : -9 }
      for (const into of [false, true]) {
        if (into ? s.every((v) => v <= 0) : s.every((v) => v > 0)) continue
        const S = skins[into ? 1 : 0],
          top = Math.abs(n.y) > (into ? 0.86 : 0.72),
          side = !top && Math.abs(n.x) > Math.abs(n.z),
          M = into ? 15 : 13,
          ring = into && !top && h && q.wall > -3,
          a0 = ring ? Math.atan2(c.z - h.z, c.x - h.x) : 0
        const arm =
          into &&
          !ring &&
          V.every((o) => {
            const k = col(o)
            return k.e > 46 && Math.abs(k.f) < Math.abs(k.q)
          }) // along the river, not along the tube beside it: its grain was drawn out there
        const cut = ring && Math.abs(n.x * Math.sin(a0) - n.z * Math.cos(a0)) > 0.72,
          along = (p, o) => {
            if (cut) return Math.hypot(p.x - h.x, p.z - h.z) * 1.1 + a0 * 9
            if (ring) {
              let e = Math.atan2(p.z - h.z, p.x - h.x) - a0
              return (a0 + Math.atan2(Math.sin(e), Math.cos(e))) * h.r
            }
            return arm ? col(o).e + 37 : col(o).u
          }
        const w = new T.Vector3(),
          full = [a, b, e].map((p, j) => {
            const o = V[j]
            w.set(N3[o * 3], N3[o * 3 + 1], N3[o * 3 + 2])
              .normalize()
              .lerp(n, into ? 0.45 * (1 - blunt(col(o))) : 0.7)
              .normalize()
            this.lit(p.x, p.y, p.z, w.x, w.y, w.z, col(o), out, into)
            return [
              p.x,
              p.y,
              p.z,
              (into && !top ? along(p, o) : side ? p.z : p.x) / M,
              (top
                ? p.z
                : ring
                  ? p.y * 1.12 +
                    5.5 * noise(p.x * 0.045, 3, p.z * 0.045) +
                    1.6 * noise(p.x * 0.13, 4, p.z * 0.13)
                  : p.y) / M,
              out[0] * f,
              out[1] * f,
              out[2] * f,
              out[3] * f,
              out[4] * f,
            ]
          })
        let poly = full
        if (s.some((v) => v > 0) && s.some((v) => v <= 0)) {
          poly = []
          for (let j = 0; j < 3; j++) {
            const g = (j + 1) % 3,
              on = (v) => into === v > 0
            if (on(s[j])) poly.push(full[j])
            if (on(s[j]) !== on(s[g])) {
              const t = s[j] / (s[j] - s[g])
              poly.push(full[j].map((v, k) => lerp(v, full[g][k], t)))
            }
          }
        }
        for (let j = 2; j < poly.length; j++)
          for (const r of [poly[0], poly[j - 1], poly[j]])
            S.put(r.slice(0, 3), r[3], r[4], r.slice(5, 8), r[8], r[9])
      }
    }
    if (this.raft) {
      this.hot(skins[1])
      this.cracks(skins[1])
    }
    this.memo = null
    yield
    const shut = { value: 0 },
      pulse = { value: 1 },
      dim = { value: 0 },
      outer = skins[0].mesh(scene, surface(0, 'cliff'), shut, pulse, { value: 0 }),
      inner = skins[1].mesh(scene, basalt(), shut, pulse, dim, true)
    outer.name = 'cave hump'
    inner.name = 'cave'
    this.shut = shut
    this.pulse = pulse
    const M = r.point(d.mouth, 0, {}),
      hearth = this.hearth(scene, shut, dim)
    const deep = [inner, ...this.lava(scene, shut)],
      time = (this.time = { value: 0 })
    deep.push(...this.shafts(scene, time, shut))
    // Before each picture. The inside is drawn for a lens in it, or one that has an opening in its picture and stands before it (from afar one still sees into it at a very flat angle, s 325 and 830). Deep in the bore, where no opening is in sight, the land outside is left out
    // Who is on the ramp keeps the lava off it (.5: the curtain alone), who is under the curtain holds that up (.7)
    const mouth = { t: -9, v: 0 },
      bank = { t: -9, v: 0 },
      waits = (k) => {
        if (k.side < 500 || this.c.road.routes.strip(k.side) !== r) return 1
        const u = r.metre(k.s) - d.mouth - 3.5
        return u < -14 ? 0.5 : u < 11 ? 0.7 : 1
      }
    const B = box,
      doors = this.doors(),
      was = scene.onBeforeRender,
      cone = new T.Frustum(),
      ball = new T.Sphere(),
      mat = new T.Matrix4()
    scene.onBeforeRender = (gl, sc, cam) => {
      was.call(scene, gl, sc, cam)
      const t = this.c.clock ?? 0
      time.value = t
      const blast = this.c.leap?.on,
        f = creep(mouth, t, fall(t, this.c), last(this.c, waits), 0.7, blast)
      if (this.spilt) this.spilt.visible = !!blast
      for (const k of scene.userData.strips ?? [])
        k.off.visible = !(k.on.visible = !this.c.road.routes.dead(k.r, k.u))
      shut.value = f
      if (over)
        over.value = blast
          ? creep(bank, t, spill(this.c), last(this.c, over.waits), over.value < 0.4 ? 0.6 : 0.24, true)
          : (bank.v = 0)
      pulse.value = 1 + 0.05 * Math.sin(t * 1.9) + 0.04 * Math.sin(t * 4.7 + 1)
      const { x, y, z } = cam.position,
        front = (M.x - x) * Math.sin(M.a) - (M.z - z) * Math.cos(M.a)
      dim.value = go(front, -4, 26)
      hearth.visible = dim.value > 0.02 && shut.value < 0.9
      const off = Math.hypot(Math.max(B[0] - x, 0, x - B[1]), Math.max(B[2] - z, 0, z - B[3])),
        K = off < 3 ? this.column(x, z) : null,
        inside = !!K && this.open(K, y) > -1.5
      let see = inside
      if (!see && off < 190) {
        cone.setFromProjectionMatrix(mat.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse))
        see = doors.some((o) => {
          ball.center.set(o.x, o.y, o.z)
          ball.radius = o.r
          return (
            (x - o.x) * o.nx + (y - o.y) * o.ny + (z - o.z) * o.nz >
              -o.r - 0.35 * Math.hypot(x - o.x, z - o.z) && cone.intersectsSphere(ball)
          )
        })
      }
      for (const o of deep) o.visible = see && off < (o.near ?? 190)
      scene.userData.deep = inside && K.u > DEEP[0] && K.u < DEEP[1]
    }
    return (this.made = { outer, inner, deep })
  }
  // The openings of the hill, each a ball and the way it looks: mouth, way out, holes in the roof and the flank
  doors() {
    const { d, r } = this,
      L = [],
      o = {}
    for (const [u, k] of [
      [d.mouth, -1],
      [d.end, 1],
    ]) {
      const p = r.point(u, 0, o)
      L.push({
        x: p.x,
        y: p.y + TOP + 5,
        z: p.z,
        r: 15,
        nx: k * Math.sin(p.a),
        ny: 0,
        nz: -k * Math.cos(p.a),
      })
    }
    for (const [x, z, w] of d.sky ?? [])
      L.push({ x, y: this.c.ground(x, z), z, r: w + 6, nx: 0, ny: 1, nz: 0 })
    if (d.foot) {
      const [x, y, z] = d.foot,
        s = 30
      L.push({ x: x + SUN.x * s, y: y + SUN.y * s, z: z + SUN.z * s, r: 20, nx: SUN.x, ny: 0, nz: SUN.z })
    }
    if (d.rent) {
      const [X, Z, R] = d.cone,
        [a] = d.rent,
        D = R * 0.7
      L.push({
        x: X + Math.cos(a) * D,
        y: 14,
        z: Z + Math.sin(a) * D,
        r: 30,
        nx: Math.cos(a),
        ny: 0,
        nz: Math.sin(a),
      })
    }
    return L
  }
  // Plates of thin crust that glow: they do not carry
  hot(S) {
    const { d } = this,
      o = {}
    d.raft.hot.forEach(([u, q, R], i) => {
      const m = this.raft.point(u, q, o),
        e = this.bed.find(m.x, m.z).u,
        y = this.level(e, this.bed.point(e, 0, {}).y + TOP) + 0.16,
        N = 9,
        at = (j, k) => {
          const a = ((j % N) / N) * 6.283 + i,
            r = R * k * (0.82 + 0.36 * (hash(j % N, i, 5) * 0.5 + 0.5))
          return [
            m.x + Math.cos(a) * r * 1.15,
            y - (k > 0.99 ? 0 : 0) + (k > 1 ? -0.5 : 0.05 * (1 - k)),
            m.z + Math.sin(a) * r,
          ]
        }
      const put = (p, c) => S.put(p, p[0] / 7, p[2] / 7, c, 0, 0),
        A = [4.2, 0.62, 0.06],
        B = [10, 2.1, 0.16],
        C = [15, 7, 1.2] // dull red in the middle, yellow where the crust is thinnest
      for (let j = 0; j < N; j++) {
        const a = at(j, 0.62),
          b = at(j + 1, 0.62),
          e = at(j + 1, 1),
          f = at(j, 1),
          g = at(j + 1, 1.06),
          h = at(j, 1.06),
          Q = (L, K) => L.forEach((p, i) => put(p, K[i]))
        Q([[m.x, y + 0.08, m.z], b, a], [A, A, A])
        Q([a, b, e, a, e, f], [A, A, B, A, B, B])
        Q([f, e, g, f, g, h], [C, C, C, C, C, C])
      }
    })
  }
  // The plate one comes down on has cooled last at its edge: cracks that still glow run along it, with spurs inwards
  cracks(S) {
    let on = null
    const f = this.raft,
      o = {},
      B = [13, 3.2, 0.25],
      D = [6, 0.9, 0.08],
      line = (a, b, v, w) => {
        const P = (u, q) => {
            if (on) {
              const p = on.point(u, q, o)
              return [p.x, this.crest(this.column(p.x, p.z)) + 0.13, p.z]
            }
            const p = f.point(u, q, o)
            return [p.x, p.y + TOP + 0.085, p.z]
          },
          du = b[0] - a[0],
          dq = b[1] - a[1],
          l = Math.hypot(du, dq) || 1,
          n = [-dq / l, du / l],
          [A, E, F, G] = [
            P(a[0] + n[0] * v, a[1] + n[1] * v),
            P(b[0] + n[0] * w, b[1] + n[1] * w),
            P(b[0] - n[0] * w, b[1] - n[1] * w),
            P(a[0] - n[0] * v, a[1] - n[1] * v),
          ]
        for (const p of [A, E, F, A, F, G])
          S.put(p, p[0] / 7, p[2] / 7, w < 0.03 && (p === E || p === F) ? D : B, 0, 0)
      }
    const U = 65.7,
      V = 80,
      walk = (at, n, spur, seed) => {
        let a = at(0),
          v = 0.03
        for (let i = 1; i <= n; i++) {
          const b = at(i),
            w = i === n ? 0.02 : 0.05 + 0.05 * (hash(i, seed, 3) * 0.5 + 0.5)
          line(a, b, v, w)
          if (i % 3 === 1) {
            let c = b,
              x = w * 0.8
            for (let j = 1; j < 4; j++) {
              const e = spur(b, j, i)
              line(c, e, x, (x = j === 3 ? 0.015 : x * 0.7))
              c = e
            }
          }
          a = b
          v = w
        }
      }
    for (const q of [-1, 1])
      walk(
        (i) => {
          const u = U + 0.5 + i * 0.9
          return [u, q * (full(f, u, q) - 0.55 - 0.45 * (hash(i, q, 8) * 0.5 + 0.5))]
        },
        Math.floor((V - U) / 0.9),
        ([u, p], j, i) => [u + 0.5 * j * hash(i, j, q + 2), p - q * j * (0.5 + 0.25 * hash(i, j, q + 5))],
        q + 20
      )
    const L = full(f, U, -1) - 0.8,
      R = full(f, U, 1) - 0.8,
      n = Math.ceil((L + R) / 0.9)
    walk(
      (i) => [U + 0.45 + 0.35 * (hash(i, 4, 9) * 0.5 + 0.5), -L + ((L + R) * i) / n],
      n,
      ([u, p], j, i) => [u + j * (0.55 + 0.2 * hash(i, j, 31)), p + 0.45 * j * hash(i, j, 32)],
      40
    )
    // The same along the bank to the right of the lake, a metre behind its edge
    const g = f.d && this.d.raft.bank
    if (g) {
      on = this.bed
      const n = Math.floor((g[1] - 10 - g[0] - 6) / 0.9)
      walk(
        (i) => {
          const u = g[0] + 6 + i * 0.9
          return [u, on.wide(u, 1) + 2.5 + 0.6 * hash(i, 2, 11)]
        },
        n,
        ([u, p], j, i) => [u + 0.5 * j * hash(i, j, 41), p + j * (0.7 + 0.3 * hash(i, j, 42))],
        60
      )
    }
  }
  // The glow of the lake as one sees it from the road, deep in the dark of the open mouth. It fades as one drives in
  hearth(scene, shut, dim) {
    const { d, r } = this,
      p = r.point(d.mouth + 15, 0, {}),
      m = new T.Mesh(
        new T.PlaneGeometry(1, 1),
        new T.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          blending: T.AdditiveBlending,
          side: T.DoubleSide,
          forceSinglePass: true,
          uniforms: { shut, dim },
          vertexShader:
            'varying vec2 q;void main(){q=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
          fragmentShader:
            'uniform float shut,dim;varying vec2 q;void main(){float e=length(q*vec2(1.,.82)+vec2(0.,.42)),k=pow(max(0.,1.-e),1.7)*dim*(1.-shut);gl_FragColor=vec4(vec3(1.9,.52,.07)*k+vec3(.9,.55,.2)*k*k*k,1.);}',
        })
      )
    m.position.set(p.x, p.y + TOP + 5.6, p.z)
    m.rotation.y = -p.a
    m.scale.set(23, 14, 1)
    m.name = 'cave hearth'
    m.renderOrder = 2
    scene.add(m)
    return m
  }
  // The lake, and the lava that wells up in the mouth and runs out over the ramp. Both are the lava of the tide
  lava(scene, shut) {
    const { d, r } = this,
      h = d.hall,
      o = {},
      made = []
    if (h) {
      const g = [],
        U = [],
        S = 26,
        R = h.r + 2,
        P = (i, j) => [h.x + ((i / S) * 2 - 1) * R, d.lake, h.z + ((j / S) * 2 - 1) * R],
        more = this.bed ? 9 : 0,
        wet = (x, z) => {
          const b = this.bed
          if (!b) return false
          b.find(x, z)
          return b.u > 0 && b.u < d.raft.flat + 3 && Math.abs(b.q) < full(b, b.u, b.q || 1) + 4
        }
      for (let i = 0; i < S + more; i++)
        for (let j = 0; j < S; j++) {
          const m = P(i + 0.5, j + 0.5)
          if (Math.hypot(m[0] - h.x, m[2] - h.z) < R + 1 || wet(m[0], m[2]))
            for (const p of [P(i, j), P(i, j + 1), P(i + 1, j + 1), P(i, j), P(i + 1, j + 1), P(i + 1, j)]) {
              g.push(...p)
              U.push(p[0] / 13, p[2] / 13)
            }
        }
      if (this.bed) {
        const b = this.bed,
          A = d.raft.flat - 1,
          B = d.raft.shore + 4,
          J = 8,
          at = (u, j) => {
            const w = b.half(u),
              q = lerp(-w - 3.4, w + 7, j / J),
              p = b.point(u, q, o),
              y = b.point(u, 0, {}).y + TOP
            return [
              p.x,
              this.level(Math.min(u, B), y) + (u <= A ? 0.01 : 0) - 0.5 * go(u, d.raft.shore, B),
              p.z,
            ]
          }
        for (let u = A; u < B; u += 2)
          for (let j = 0; j < J; j++) {
            const Q = [at(u, j), at(u + 2, j), at(u + 2, j + 1), at(u, j + 1)]
            for (const i of [0, 2, 1, 0, 3, 2]) {
              g.push(...Q[i])
              U.push(Q[i][0] / 13, Q[i][2] / 13)
            }
          }
      }
      if (d.run) {
        const [a, b] = d.run,
          at = (u, e) => {
            const n = this.run({ u, w: full(r, u, d.run[2]) }) ?? {
                q: full(r, u, -1) + 1,
                w: 0,
                y: d.lake - (b - a) * 0.028,
                side: d.run[2],
              },
              p = r.point(u, n.side * (n.q + e * (n.w + 1.1)), o)
            return [[p.x, n.y + 0.02, p.z], e * 2.6, u]
          }
        for (let u = a + 0.5; u < b - 2; u += 2)
          for (const [e, f] of [
            [-1, 0],
            [0, 1],
          ]) {
            const Q = [at(u, e), at(u + 2, e), at(u + 2, f), at(u, f)]
            for (const i of [0, 1, 2, 0, 2, 3]) {
              g.push(...Q[i][0])
              U.push(Q[i][1] / 9, Q[i][2] / 9)
            }
          }
      }
      const G = new T.BufferGeometry()
      G.setAttribute('position', new T.Float32BufferAttribute(g, 3))
      G.setAttribute('uv', new T.Float32BufferAttribute(U, 2))
      G.setAttribute('color', new T.Float32BufferAttribute(new Float32Array(g.length).fill(1), 3))
      const m = new T.Mesh(G, molten(scene))
      m.material.fragmentShader = far(m.material.fragmentShader)
      m.name = 'cave lake'
      scene.add(m)
      made.push(m)
    }
    // when: at which share of the closing this place is covered. The mouth fills from below, then a tongue runs out over the ramp
    const g = [],
      U = [],
      W = [],
      w = (u) => full(r, clamp(u, 0, r.long), 1),
      put = (p, a, b, t) => {
        g.push(...p)
        U.push(a / 15, b / 15)
        W.push(t)
      },
      quad = (A, B, C, D) => {
        for (const p of [A, B, C, A, C, D]) put(...p)
      }
    // The curtain is wider and higher than the bore there and lies under the floor at its foot, so that it ends in the rock on all sides. Along the walls it runs down to the floor first: what stays open is an arch, and no corner hangs free
    const H = d.high + FLARE[1] + 1.4,
      u0 = d.mouth + 3.5,
      Q = 16,
      V = 10,
      face = (i, j) => {
        const q = (i / Q) * 2 - 1,
          v = j / V,
          a = Math.max(0.34, (1 - Math.abs(q) ** 2.8) ** 0.45),
          y = H * v * a - 1.4 * (1 - v),
          u = u0 - 1.6 * (1 - v * v) * (1 - 0.4 * q * q) - 1.5 * noise(i * 0.55, j * 0.5, 3),
          p = r.point(u, q * (w(u) + 3.4 + FLARE[0]), o),
          z = Math.max(0, y) / (H * a)
        return [
          [p.x, p.y + TOP - 0.1 + y, p.z],
          q * 12,
          -y,
          lerp(
            z > 0.46 ? 0.04 + (0.4 * (1 - z)) / 0.54 - 0.05 * q * q : 0.96 - (0.2 * z) / 0.46,
            0.05 + 0.36 * (1 - z),
            go(Math.abs(q), 0.52, 0.8)
          ) +
            0.06 * noise(i * 0.5, 1, 2),
        ]
      }
    for (let i = 0; i < Q; i++)
      for (let j = 0; j < V; j++) quad(face(i, j), face(i, j + 1), face(i + 1, j + 1), face(i + 1, j))
    // It never runs to where karts drive on: it ends a wheel's width outside the line that holds them on the main road while the way is shut. The one on the low road does the same
    const R = this.c.road,
      to = Math.sign(r.lies(0)) || 1,
      ashore = (p, u) => {
        const m = R.routes.main(p.x, p.z, r.s(u)),
          e = R.routes.rim(m.s, to) + 1
        if (m.side * to >= e) return p
        const b = this.c.at(m.s, to * e)
        p.x = b.x
        p.z = b.z
        p.y = Math.max(this.c.ground(b.x, b.z), p.y - 0.3)
        return p
      }
    const N = 16,
      L = 33,
      run = (i, j) => {
        const v = i / N,
          q = (j / 8) * 2 - 1,
          u = u0 - 2.8 - L * v,
          e = Math.max(0, 1 - v),
          p = ashore(r.point(Math.max(1, u), q * (w(u) - 0.15 - 1.8 * v * v), o), Math.max(1, u))
        return [
          [p.x, p.y + TOP + 0.12 + 0.85 * e * e * (1 - q * q * 0.6) * (1 - v), p.z],
          q * w(u),
          L * v,
          (v > 0.68 ? 0.53 + (0.13 * (1 - v)) / 0.32 : 0.76 + (0.18 * (0.68 - v)) / 0.68) +
            0.04 * noise(i * 0.6, j * 0.8, 8),
        ]
      }
    for (let i = 0; i < N; i++)
      for (let j = 0; j < 8; j++) quad(run(i, j), run(i, j + 1), run(i + 1, j + 1), run(i + 1, j))
    const G = new T.BufferGeometry()
    G.setAttribute('position', new T.Float32BufferAttribute(g, 3))
    G.setAttribute('uv', new T.Float32BufferAttribute(U, 2))
    G.setAttribute('color', new T.Float32BufferAttribute(new Float32Array(g.length).fill(1), 3))
    G.setAttribute('when', new T.Float32BufferAttribute(W, 1))
    const M = new T.Mesh(G, creeps(scene, shut))
    M.name = 'cave mouth'
    scene.add(M)
    made.push(M)
    return made
  }
  // The low road on the last lap: a tongue of lava from the ridge beside it lies across its way in, up to the edge of the main road. It comes down to the edge of the way first, then runs along it behind the last one who still got in (late.mjs). Returns the uniform that says how far it has come
  flow(scene) {
    const { c } = this,
      r = c.road.routes.list.find((r) => r.id === 'low')
    if (!r) return null
    const shut = { value: 0 },
      g = [],
      U = [],
      W = [],
      A = 900,
      B = 964,
      I = 24,
      J = 11,
      P = []
    for (let i = 0; i <= I; i++)
      for (let j = 0; j <= J; j++) {
        // along the main road, then away from it
        const e = i / I,
          v = j / J,
          end = Math.sin(Math.PI * Math.min(1, Math.max(0, e * 0.94 + 0.03))) ** 0.45,
          s = lerp(A, B, e),
          rim = c.road.routes.rim(s, -1) + 1 + 0.6 * Math.abs(noise(i * 0.5, 2, 4)),
          x = -(rim + (24 * end + 1.5 * noise(i * 0.6, 5, 1)) * Math.pow(v, 1.15)),
          p = c.at(s, x)
        r.find(p.x, p.z)
        const y =
            Math.max(
              c.ground(p.x, p.z),
              r.u > 0 && r.u < r.long && Math.abs(r.q) < full(r, r.u, r.q || 1) + 1 ? r.top(r.u, r.q) : -99
            ) + TOP,
          swell =
            (1.25 + 0.35 * noise(i * 0.45, j * 0.6, 9)) *
            go(v, 0, 0.09) *
            (1 - go(v, 0.66, 1)) *
            Math.min(1, end * 1.3 - 0.25)
        P.push([
          [
            p.x,
            y +
              Math.max(
                -0.3,
                swell + 0.12 * go(v, 0.6, 0.8) - 0.3 * (1 - go(v, 0, 0.05)) - 0.5 * go(v, 0.93, 1)
              ),
            p.z,
          ],
          s,
          x,
          (r.find(p.x, p.z), r.q < -r.half(r.u) - 2.4)
            ? 0.05 + 0.3 * (1 - v) + 0.05 * noise(i * 0.8, j * 0.8, 2)
            : clamp(0.43 + (0.55 * (r.u / 21 - 0.75)) / 3.4 + 0.02 * noise(i * 0.8, j * 0.8, 2), 0.43, 0.97),
        ])
      }
    for (let i = 0; i < I; i++)
      for (let j = 0; j < J; j++)
        for (const k of [0, 1, 3, 0, 3, 2]) {
          const [p, a, b, w] = P[(i + (k >> 1)) * (J + 1) + j + (k & 1)]
          g.push(...p)
          U.push(a / 15, b / 15)
          W.push(w)
        }
    const G = new T.BufferGeometry()
    G.setAttribute('position', new T.Float32BufferAttribute(g, 3))
    G.setAttribute('uv', new T.Float32BufferAttribute(U, 2))
    G.setAttribute('color', new T.Float32BufferAttribute(new Float32Array(g.length).fill(1), 3))
    G.setAttribute('when', new T.Float32BufferAttribute(W, 1))
    const m = new T.Mesh(G, creeps(scene, shut, '.52+.52'))
    m.name = 'low lava'
    m.onBeforeRender = () => {}
    scene.add(m)
    this.spilt = m
    // Whoever is on it, or beyond the edge of the main road beside it: the front stays 9 m behind his middle, that is behind the lens too
    shut.waits = (k) => {
      const R = c.road.routes
      if (k.side > 500 ? R.strip(k.side) !== r : -k.side < R.rim(k.s, -1) - 0.5) return 1
      const s = ((k.s % c.len) + c.len) % c.len
      if (s < A - 25 || s > B + 25) return 1
      r.find(k.x, k.z)
      return clamp(0.39 + (0.55 * ((r.u - 9) / 21 - 0.75)) / 3.4, 0.4, 1)
    }
    return shut
  }
  // The pit under the leap of the slag road: molten slag, and it lies exactly where a kart is slowed (pace in the book). Beyond it a crust with glowing seams that cool down
  pit(scene) {
    const r = this.c.road.routes.list.find((r) => r.id === 'slagfloor'),
      c = this.c.road.routes.list.find((r) => r.id === 'slag'),
      hop0 = c?.gaps[0]?.[0]
    if (!r || !hop0) return
    const o = {},
      pace = r.d.pace,
      P = (u, q, h) => {
        const p = r.point(clamp(u, 0, r.long), q, o)
        return [p.x, p.y + TOP + h, p.z]
      },
      half = (u) => r.half(clamp(u, 0, r.long)),
      left = (u) => {
        let q = half(u)
        for (
          ;
          q > -half(u) && (typeof pace === 'function' ? pace(u / r.long, q - 0.25) : 1) < 0.9;
          q -= 0.25
        );
        return q
      }
    // It wells out from under the lane's end: at first as wide as that, and spreads to the left from there. edge: where the lane's left edge lies on the floor under it
    const lip = c.point(hop0 - 0.5, -c.half(hop0 - 0.5), {})
    r.find(lip.x, lip.z)
    const edge = r.q + 0.3
    const U0 = 0.8,
      U1 = 43,
      N = 34,
      M = 8,
      g = [],
      uv = [],
      C = [],
      row = (i) => {
        const e = i / N,
          u = lerp(U0, U1, e),
          w = half(u) + 0.5,
          a = lerp(
            edge + 0.4 * noise(u * 0.9, 5, 2),
            Math.max(-w, left(u) + 0.5 * noise(u * 0.6, 2, 7) + lerp(0, 2.5, go(e, 0.55, 1))),
            go(u, 3, 14)
          ),
          b = lerp(w, a, go(e, 0.72, 1) ** 2)
        return Array.from({ length: M + 1 }, (_, j) => {
          const q = lerp(a, b, j / M),
            rim = Math.min(j, M - j, i, N - i) ? 0 : 1
          return {
            p: P(
              u + (rim ? 0.35 * noise(u * 1.7, q * 1.3, 3) : 0),
              q,
              rim ? -0.02 : 0.1 + 0.04 * noise(u * 0.5, q * 0.5, 9)
            ),
            c: rim ? 0.18 : Math.min(j, M - j, i, N - i) === 1 ? 0.75 : 1,
          }
        })
      }
    let A = row(0)
    for (let i = 1; i <= N; i++) {
      const B = row(i)
      for (let j = 0; j < M; j++)
        for (const v of [A[j], B[j], B[j + 1], A[j], B[j + 1], A[j + 1]]) {
          g.push(...v.p)
          uv.push(v.p[0] / 15, v.p[2] / 15)
          C.push(v.c, v.c, v.c)
        }
      A = B
    }
    const G = new T.BufferGeometry()
    G.setAttribute('position', new T.Float32BufferAttribute(g, 3))
    G.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    G.setAttribute('color', new T.Float32BufferAttribute(C, 3))
    const m = new T.Mesh(G, molten(scene))
    m.material.fragmentShader = far(m.material.fragmentShader)
    m.name = 'slag pit'
    scene.add(m)
    // Seams between plates of crust, from the melt on down the floor: wide and yellow at first, then thin and red
    const b = new Batch(),
      D = 2.3,
      X = Math.floor(26 / D),
      Z = 5,
      at = (i, j) => [34 + (i + 0.42 * hash(i, j, 21)) * D, (j + 0.42 * hash(i, j, 22)) * D * 1.05],
      seam = (p, q, k) => {
        const e = clamp((p[0] - 34) / 26),
          l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1,
          w = lerp(0.13, 0.03, e) * (0.6 + 0.8 * k),
          n = [(-(q[1] - p[1]) / l) * w, ((q[0] - p[0]) / l) * w],
          h = (1 - e) ** 1.4,
          col = [0.35 + 1.5 * h, 0.05 + 0.62 * h * h, 0.01 + 0.07 * h * h]
        const K = [
          P(p[0] + n[0], p[1] + n[1], 0.09),
          P(q[0] + n[0], q[1] + n[1], 0.09),
          P(q[0] - n[0], q[1] - n[1], 0.09),
          P(p[0] - n[0], p[1] - n[1], 0.09),
        ]
        if ((K[1][2] - K[0][2]) * (K[2][0] - K[0][0]) - (K[1][0] - K[0][0]) * (K[2][2] - K[0][2]) < 0)
          K.reverse()
        b.face(0, ...K)
        for (let i = b.rgb.length - 12; i < b.rgb.length; i++) b.rgb[i] = col[i % 3]
      }
    for (let i = 0; i < X; i++)
      for (let j = -Z; j <= Z; j++)
        for (const [a, d] of [
          [1, 0],
          [0, 1],
        ]) {
          const p = at(i, j),
            q = at(i + a, j + d),
            k = hash(i * 2 + a, j, 23) * 0.5 + 0.5
          if (k < 0.24) continue
          if (
            [p, q].some(
              ([u, v]) => v < left(u) - 0.4 + 3.2 * clamp((u - 40) / 30) || Math.abs(v) > half(u) - 0.3
            )
          )
            continue
          seam(p, q, k)
        }
    if (b.xyz.length) {
      const s = b.finish(scene)
      s.name = 'slag seams'
    }
  }
  // Beams of the low sun through flank and fallen roof, seen only where fumes from the lake rise through them (there is no air here that would show them), ash that falls through them, sparks over the lake, and what the shut mouth spits
  shafts(scene, time, shut) {
    const { d, r } = this,
      h = d.hall,
      all = []
    if (!h) return []
    const list = [],
      o = {},
      P = [],
      A = [],
      B = [],
      C = [],
      S = 14,
      ax = new T.Vector3(),
      e1 = new T.Vector3(),
      e2 = new T.Vector3(),
      R = (i, k) => hash(i, k, 77) * 0.5 + 0.5
    if (!d.foot)
      for (let u = h.u0 - 2, i = 0; u < h.u1 - 34; u += 6.5, i++)
        for (const q of [i % 2 ? -2.6 : 2.4, i % 2 ? 9 : -9]) {
          const p = r.point(u, q, o),
            y = Math.abs(q) > 6 ? d.lake : p.y + TOP
          if (this.sun(p.x, y + 0.6, p.z))
            list.push([[p.x, y, p.z], 1.5 + 1.7 * R(i, 5 + q), 46, 0.55 + 0.6 * R(i, 9 + q)])
        }
    for (const [X, Z, W] of d.sky ?? []) {
      const y1 = this.c.ground(X, Z)
      r.find(X + 9, Z)
      const s = y1 - r.point(r.u, 0, o).y
      for (const [a, b, k] of [
        [-0.35, 0.2, 1],
        [0.3, -0.3, 1.2],
        [0.05, 0.45, 0.8],
      ])
        list.push([
          [X + a * W + SHAFT[0] * s, y1 - s, Z + b * W + SHAFT[1] * s],
          W * 0.36,
          s / SUN.y + 3,
          k * 1.3,
        ])
    }
    if (d.foot) {
      const [X, Y, Z, W] = d.foot
      for (const [a, b, k] of [
        [0, 0, 1.3],
        [-0.35, 0.3, 0.6],
        [0.4, -0.25, 0.7],
      ])
        list.push([[X + a * W, Y, Z + b * W], W * (a ? 0.42 : 0.95), 46, k])
    }
    // A beam is thickest where one looks through its middle, and thins out to nothing at its rim and at both ends
    for (const [p, w, l, k] of list) {
      ax.copy(SUN)
      e1.set(ax.z, 0, -ax.x).normalize()
      e2.crossVectors(ax, e1)
      const at = (i, v) => {
        const a = (i / S) * Math.PI * 2
        return [0, 1, 2].map(
          (m) =>
            p[m] +
            (e1.getComponent(m) * Math.cos(a) + e2.getComponent(m) * Math.sin(a)) * w * (1.12 - 0.12 * v) +
            ax.getComponent(m) * l * v
        )
      }
      for (let i = 0; i < S; i++)
        for (let j = 0; j < 5; j++)
          for (const [n, m] of [
            [0, 0],
            [1, 0],
            [1, 1],
            [0, 0],
            [1, 1],
            [0, 1],
          ]) {
            const v = (j + m) / 5
            P.push(...at(i + n, v))
            A.push(...p)
            B.push(k * go(v, -0.05, 0.12) * (1 - go(v, 0.55, 1)), w)
          }
    }
    if (P.length) {
      const g = new T.BufferGeometry()
      g.setAttribute('position', new T.Float32BufferAttribute(P, 3))
      g.setAttribute('foot', new T.Float32BufferAttribute(A, 3))
      g.setAttribute('ray', new T.Float32BufferAttribute(B, 2))
      const m = new T.Mesh(
        g,
        new T.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: T.BackSide,
          blending: T.AdditiveBlending,
          uniforms: { time, sun: { value: SUN } },
          vertexShader:
            'attribute vec3 foot;attribute vec2 ray;varying vec2 a;varying vec3 w,o;void main(){a=ray;w=position;o=foot;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
          fragmentShader: `uniform float time;uniform vec3 sun;varying vec2 a;varying vec3 w,o;void main(){vec3 v=normalize(w-cameraPosition),n=cross(v,sun);float l=length(n);float off=abs(dot(cameraPosition-o,n/max(l,.05)))/a.y,h=max(0.,w.y-o.y);vec3 q=w*.36;q.y-=time*.62;
          float fume=sin(q.x+1.7*sin(q.z*.8+q.y*.6))+sin(q.y*1.2+1.9*sin(q.x*.7-time*.1))+sin(q.z*1.1+1.3*sin(q.y*.8+q.x*.5));fume=.05+smoothstep(-.5,2.1,fume)*1.5*exp(-h/9.);
          float k=smoothstep(1.,.05,off)*a.x*.20*fume*min(1.,l*2.2)*smoothstep(4.,16.,length(w-cameraPosition));gl_FragColor=vec4(vec3(1.,.80,.52)*k,1.);}`,
        })
      )
      m.name = 'cave beam'
      m.renderOrder = 3
      m.frustumCulled = false
      scene.add(m)
      m.near = 70
      all.push(m)
    }
    // Points: [x,y,z], [seed, how far it falls or flies, kind 0 ash 1 spark 2 spat by the shut mouth 3 smoke over it]
    const X = [],
      F = [],
      D = [],
      mouth = r.point(d.mouth - 1, 0, {}),
      fwd = [Math.sin(mouth.a), -Math.cos(mouth.a)],
      add = (p, f, v = [0, 0, 0]) => {
        X.push(...p)
        F.push(...f)
        D.push(...v)
      }
    for (let i = 0; i < 260; i++) {
      const a = R(i, 1) * 6.283,
        l = Math.sqrt(R(i, 2)),
        k = i % 4 === 3 && d.sky?.[0]
      if (k) {
        const y = this.c.ground(k[0], k[1])
        add([k[0] + Math.cos(a) * l * k[2], y, k[1] + Math.sin(a) * l * k[2]], [R(i, 3), 13, 0])
      } else add([h.x - 7 + Math.cos(a) * l * 24, 17, h.z + Math.sin(a) * l * 26], [R(i, 3), 17 - d.lake, 0])
    }
    for (let i = 0; i < 110; i++) {
      const a = R(i, 6) * 6.283,
        l = Math.sqrt(R(i, 7))
      add(
        [h.x + Math.cos(a) * l * h.r * 0.86, d.lake, h.z + Math.sin(a) * l * h.r * 0.86],
        [R(i, 8), 8 + 15 * R(i, 4), 1]
      )
    }
    const W = full(r, d.mouth, 1)
    for (let i = 0; i < 64; i++) {
      const q = (R(i, 11) * 2 - 1) * (W + 3),
        v = 4 + 9 * R(i, 12),
        p = r.point(d.mouth - 1.5, q, {})
      add(
        [p.x, p.y + TOP + 0.5 + (i % 4 ? R(i, 14) * 1.2 : 8 + 3 * R(i, 14)), p.z],
        [R(i, 13), 1.5 + 0.8 * R(i, 15), 2],
        [-fwd[0] * v + fwd[1] * q * 0.35, 5 + 8 * R(i, 16), -fwd[1] * v - fwd[0] * q * 0.35]
      )
    }
    for (let i = 0; i < 26; i++) {
      const q = (R(i, 21) * 2 - 1) * W,
        p = r.point(d.mouth - 2, q, {})
      add(
        [p.x, p.y + TOP + d.high + 3 + 2 * R(i, 22), p.z],
        [R(i, 23), 3.4 + 1.4 * R(i, 24), 3],
        [-fwd[0] * 1.5 + 2 * R(i, 25) - 1, 4 + 2.2 * R(i, 26), -fwd[1] * 1.5]
      )
    }
    const G = new T.BufferGeometry()
    G.setAttribute('position', new T.Float32BufferAttribute(X, 3))
    G.setAttribute('fly', new T.Float32BufferAttribute(F, 3))
    G.setAttribute('go', new T.Float32BufferAttribute(D, 3))
    const p = new T.Points(
      G,
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: T.CustomBlending,
        blendSrc: T.OneFactor,
        blendDst: T.OneMinusSrcAlphaFactor,
        uniforms: { time, shut },
        vertexShader: `attribute vec3 fly,go;uniform float time,shut;varying vec4 c;varying float soft;void main(){float k=fly.z,s;vec3 p=position;float px=0.;soft=0.;c=vec4(0.);
        if(k<.5){s=fract(fly.x*7.3+time*1.9/fly.y*(.7+.6*fly.x));p.y-=s*fly.y;p.xz+=vec2(sin(time*.6+fly.x*50.),cos(time*.5+fly.x*31.))*.9;c=vec4(vec3(.62,.55,.45)*.8,.8)*smoothstep(0.,.08,s)*smoothstep(1.,.9,s);px=46.;}
        else if(k<1.5){s=fract(fly.x*7.3+time*(.16+.2*fly.x));p.y+=s*fly.y;p.xz+=vec2(sin(time*1.3+fly.x*60.),cos(time*1.1+fly.x*47.))*1.6*s;c=vec4(vec3(1.9,.62,.10)*smoothstep(0.,.06,s)*smoothstep(1.,.4,s)*(.6+.4*sin(time*9.+fly.x*90.)),0.);px=60.;}
        else if(k<2.5){float t=fract(fly.x*5.1+time/fly.y);s=t*fly.y;p+=go*s;p.y-=3.1*s*s;c=vec4(mix(vec3(2.6,1.3,.36),vec3(1.5,.25,.02),t)*shut*step(.75,shut)*smoothstep(1.,.75,t),0.);px=150.;}
        else{float t=fract(fly.x*3.7+time/fly.y);p+=go*t*fly.y;float a=shut*.42*smoothstep(0.,.15,t)*smoothstep(1.,.35,t);c=vec4(mix(vec3(.50,.13,.03),vec3(.075,.05,.045),smoothstep(0.,.4,t))*a,a);px=(1500.+2600.*t);soft=1.;}
        vec4 v=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;c*=smoothstep(1.5,5.,-v.z);gl_PointSize=clamp(px/max(.1,-v.z),1.4,soft>.5?240.:8.);if(px<.5||c.r+c.a<.002)gl_Position=vec4(2.,2.,2.,1.);}`,
        fragmentShader:
          'varying vec4 c;varying float soft;void main(){vec2 q=gl_PointCoord*2.-1.;float r=dot(q,q),f=soft>.5?smoothstep(1.,0.,r)*(.8+.2*sin(q.x*7.+q.y*5.)):smoothstep(1.,.35,r);gl_FragColor=c*f;}',
      })
    )
    p.name = 'cave ash'
    p.frustumCulled = false
    p.renderOrder = 4
    p.near = 120
    scene.add(p)
    all.push(p)
    return all
  }
  // Light on the lane's own floor and kerbs: multiplies what is there, never quite dark, because one has to see where to drive
  tint(x, y, z, n, c) {
    const k = this.column(x, z)
    if (k.u < this.d.mouth - 1 || k.u > this.d.end + 1) return null
    k.ray = k.wall > -3 || k.bay > -3 ? this.sun(x, y + 0.4, z) : 0
    const o = this.lit(x, y + 0.4, z, ...n, k, (this.o ??= [0, 0, 0, 0, 0]), true, true),
      m = go(k.u, this.d.mouth - 1, this.d.mouth + 6) * (1 - go(k.u, this.d.end - 5, this.d.end + 1)),
      low = 0.42
    const b = clamp(this.beam(x, y + 0.4, z) / 2 + 0.5) * 4.5
    return {
      m,
      rgb: [
        low + o[0] * 0.55 + o[3] * 5.2 + b * 1.2,
        low + o[1] * 0.55 + o[3] * 1.8 + b * 0.95,
        low * 1.12 + o[2] * 0.55 + o[3] * 0.42 + b * 0.62,
      ],
    }
  }
}
// Painted rock with baked daylight (color) and the light of lava (glow: of the lake, of the shut mouth)
class Skin {
  constructor() {
    this.p = []
    this.u = []
    this.c = []
    this.g = []
  }
  put(p, u, v, c, a, b) {
    this.p.push(...p)
    this.u.push(u, v)
    this.c.push(...c)
    this.g.push(a, b)
  }
  mesh(scene, map, shut, pulse, dim, glass = false) {
    const g = new T.BufferGeometry()
    for (const [n, a, z] of [
      ['position', this.p, 3],
      ['uv', this.u, 2],
      ['color', this.c, 3],
      ['glow', this.g, 2],
    ])
      g.setAttribute(n, new T.Float32BufferAttribute(a, z))
    const m = new T.MeshBasicMaterial({ map, vertexColors: true })
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { shut, pulse, dim })
      s.vertexShader =
        'attribute vec2 glow;varying vec2 vGlow;varying vec3 vAt;\n' +
        s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow=glow;vAt=position;')
      // Basalt that cooled in the tube has a skin of glass. It mirrors what lies below it (lava, where there is any near) and the pale light from outside; brightest where one looks along the wall, broken up by the rock's own picture
      s.fragmentShader =
        'uniform float shut,pulse,dim;varying vec2 vGlow;varying vec3 vAt;\n' +
        s.fragmentShader.replace(
          '#include <color_fragment>',
          `float own=dot(diffuseColor.rgb,vec3(.3,.6,.1));diffuseColor.rgb*=vColor+vec3(10.5,2.5,.34)*vGlow.x*pulse+vec3(9.,2.3,.30)*vGlow.y*shut*pulse;
        ${
          glass
            ? `vec3 eye=normalize(vAt-cameraPosition),n=normalize(cross(dFdx(vAt),dFdy(vAt)));if(dot(n,eye)>0.)n=-n;float f=1.+dot(n,eye);f=.10+.9*f*f*f;vec3 m=reflect(eye,n);float skin=smoothstep(.022,.075,own);
        diffuseColor.rgb+=skin*f*(vec3(1.5,.34,.045)*vGlow.x*pulse*smoothstep(.35,-.55,m.y)+vColor*vec3(.085,.095,.115));`
            : ''
        }diffuseColor.rgb*=1.-dim*.80;`
        )
    }
    m.customProgramCacheKey = () => 'cave' + (glass ? 1 : 0)
    const o = new T.Mesh(g, m)
    scene.add(o)
    return o
  }
}
// Cuts the caves out of a mesh: triangles that reach into the hollow are split three times over, the pieces inside go
export function* carve(mesh, c, margin = 0.9) {
  const L = caves(c),
    G = mesh?.geometry
  if (!L.length || !G?.attributes.position) return mesh
  const names = Object.keys(G.attributes),
    A = names.map((n) => G.attributes[n]),
    I = G.index ? [...G.index.array] : [...Array(A[0].count).keys()],
    pos = A[0] === G.attributes.position ? 0 : names.indexOf('position'),
    D = A.map((a) => [...a.array]),
    keep = []
  const p = (i) => [D[pos][i * 3], D[pos][i * 3 + 1], D[pos][i * 3 + 2]],
    at = (i, j, t) => {
      const n = D[pos].length / 3
      A.forEach((a, k) => {
        for (let e = 0; e < a.itemSize; e++)
          D[k].push(D[k][i * a.itemSize + e] * (1 - t) + D[k][j * a.itemSize + e] * t)
      })
      return n
    },
    mid = (i, j) => at(i, j, 0.5)
  for (const q of L) {
    const b = q.box
    q.memo ??= new Map() // build() forgets it
    let busy = 0
    const cut = (i, j, k, deep) => {
      busy++
      const P = [p(i), p(j), p(k)],
        m = [0, 1, 2].map((e) => (P[0][e] + P[1][e] + P[2][e]) / 3),
        size = Math.max(
          Math.hypot(P[0][0] - P[1][0], P[0][2] - P[1][2]),
          Math.hypot(P[0][0] - P[2][0], P[0][2] - P[2][2]),
          Math.hypot(P[1][0] - P[2][0], P[1][2] - P[2][2])
        )
      const f = [...P, m].map((e) => q.hollow(...e) + margin)
      if (f.every((e) => e > 0)) {
        if (size < 4) return
      } else if (f.every((e) => e < -size * 0.75)) return void keep.push(i, j, k)
      if (size < 2.4 || deep > 5) {
        // cut along the edge itself
        const T = [i, j, k],
          out = []
        for (let e = 0; e < 3; e++) {
          const n = (e + 1) % 3
          if (f[e] <= 0) out.push(T[e])
          if (f[e] <= 0 !== f[n] <= 0) out.push(at(T[e], T[n], f[e] / (f[e] - f[n])))
        }
        for (let e = 2; e < out.length; e++) keep.push(out[0], out[e - 1], out[e])
        return
      }
      const a = mid(i, j),
        e = mid(j, k),
        g = mid(k, i)
      cut(i, a, g, deep + 1)
      cut(a, j, e, deep + 1)
      cut(g, e, k, deep + 1)
      cut(a, e, g, deep + 1)
    }
    for (let t = 0; t < I.length; t += 3) {
      if (busy > 250) {
        busy = 0
        yield
      }
      const P = [p(I[t]), p(I[t + 1]), p(I[t + 2])]
      if (
        Math.max(P[0][0], P[1][0], P[2][0]) < b[0] ||
        Math.min(P[0][0], P[1][0], P[2][0]) > b[1] ||
        Math.max(P[0][2], P[1][2], P[2][2]) < b[2] ||
        Math.min(P[0][2], P[1][2], P[2][2]) > b[3]
      )
        keep.push(I[t], I[t + 1], I[t + 2])
      else cut(I[t], I[t + 1], I[t + 2], 0)
    }
  }
  // The mesh keeps its points (the eruption's lake looks the ground up by them); the finely cut rim becomes a small mesh of its own
  const n0 = A[0].count,
    rest = [],
    rim = []
  for (let t = 0; t < keep.length; t += 3)
    (keep[t] < n0 && keep[t + 1] < n0 && keep[t + 2] < n0 ? rest : rim).push(
      keep[t],
      keep[t + 1],
      keep[t + 2]
    )
  if (rest.length === I.length) return mesh
  G.setIndex(rest)
  const g = new T.BufferGeometry()
  names.forEach((n, k) => {
    const z = A[k].itemSize,
      a = new A[k].array.constructor(rim.length * z)
    rim.forEach((i, j) => {
      for (let e = 0; e < z; e++) a[j * z + e] = D[k][i * z + e]
    })
    g.setAttribute(n, new T.BufferAttribute(a, z, A[k].normalized))
  })
  const m = new T.Mesh(g, mesh.material)
  m.name = 'cave rim'
  mesh.parent?.add(m)
  return mesh
}
