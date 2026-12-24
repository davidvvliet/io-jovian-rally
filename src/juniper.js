// Juniper Heights: an O'Neill cylinder in orbit round Jupiter with a town on its inside. Numbers only, no drawing: course.js,
// physics.js and rivals.js read this. It is drawn in wonders-juniper.js.
// The town is flat here, as if the cylinder had been cut open and unrolled: x runs round it (east, with the turn), z along its axis.
// x never jumps: after one lap everything stands at x+TURN, which is the same place. Course answers for any x (see Course.turn).
import { CatmullRomCurve3, Vector3 } from 'three'
import { body, clear } from './juniper-body.js'
const { sin, cos, abs, hypot, round, ceil, floor, PI } = Math,
  ease = (x) => {
    x = x < 0 ? 0 : x > 1 ? 1 : x
    return x * x * (3 - 2 * x)
  }
export const R = 180,
  TURN = 2 * PI * R,
  END = 230 // metres: radius, once round, half its length
export const near = (d, l) => d - l * round(d / l)
// Land and windows: three of each. mid: middle of a land strip, half: half its width
export const LAND = { mid: [0, TURN / 3, (TURN * 2) / 3], half: 120 }
// How far x lies inside the land (positive) or out over a window (negative)
export const shore = (x) => LAND.half - abs(near(x, TURN / 3))

// ---- The picture: a point of the flat town as seen by someone standing at cx. Exact, for any height.
export const roll = (x, y, z, cx, o) => {
  const a = (x - cx) / R,
    r = R - y
  o[0] = cx + r * sin(a)
  o[1] = R - r * cos(a)
  o[2] = z
  return o
}

// ---- Weight: the floor turns eastward, so driving east presses you down and driving west lifts you. True would be (1+v/40)²,
// which has you floating off the road; RIM softens it to what is still fun.
const RIM = 186
export const weight = (vx) => {
  const k = 1 + (vx < -60 ? -60 : vx > 60 ? 60 : vx) / RIM
  return k * k
}

// ---- The lap: corners [x,z,radius], one turn round. Straights and true arcs, in even steps.
const corners = [
  [0, -140, 46],
  [462, -140, 45],
  [462, -50, 45],
  [196, -50, 47],
  [196, 45, 47],
  [335, 45, 60],
  [425, 132, 60],
  [715, 132, 60],
  [800, 25, 55],
  [862, 25, 50],
  [990, 172, 60],
  [TURN, 172, 46],
]
const START = [0, 80]
function way(P) {
  const n = P.length,
    at = (i) => {
      const q = P[((i % n) + n) % n],
        k = floor(i / n)
      return [q[0] + k * TURN, q[1], q[2]]
    },
    parts = []
  const bend = (i) => {
    const [a, b] = at(i - 1),
      [x, z, r] = at(i),
      [c, d] = at(i + 1),
      h = Math.atan2(z - b, x - a),
      e = Math.atan2(d - z, c - x),
      t = Math.atan2(sin(e - h), cos(e - h)),
      l = r * Math.tan(abs(t) / 2)
    return { h, t, r, x: x - l * cos(h), z: z - l * sin(h) }
  }
  for (let i = 0; i < n; i++) {
    const q = bend(i),
      w = bend(i + 1),
      k = q.t < 0 ? -1 : 1,
      end = q.h + q.t,
      x = q.x + q.r * k * (sin(end) - sin(q.h)),
      z = q.z - q.r * k * (cos(end) - cos(q.h))
    parts.push(
      [
        abs(q.t) * q.r,
        (f) => {
          const a = q.h + (k * f) / q.r
          return [q.x + q.r * k * (sin(a) - sin(q.h)), q.z - q.r * k * (cos(a) - cos(q.h))]
        },
      ],
      [hypot(w.x - x, w.z - z), (f) => [x + f * cos(w.h), z + f * sin(w.h)]]
    )
  }
  const len = parts.reduce((a, p) => a + p[0], 0),
    last = parts.at(-1),
    x0 = last[1](0),
    lead = hypot(START[0] + TURN - x0[0], START[1] - x0[1]) // the start line lies on the last straight
  const count = round(len / 12),
    out = []
  for (let i = 0; i < count; i++) {
    let s = (i * len) / count + lead,
      shift = -TURN
    if (s < last[0]) {
      const p = last[1](s)
      out.push([p[0] + shift, p[1]])
      continue
    }
    s -= last[0]
    for (const [l, f] of parts) {
      if (s <= l) {
        const p = f(s)
        out.push(p)
        break
      }
      s -= l
    }
  }
  return out
}
// A smooth line through the points that goes once round and joins up one turn further on. Answers like a three.js curve.
export class Around {
  constructor(line, turn) {
    const n = line.length,
      p = [-1, 0, 1].flatMap((k) => line.map(([x, z]) => new Vector3(x + k * turn, 0, z))),
      c = (this.c = new CatmullRomCurve3(p))
    c.arcLengthDivisions = (3 * n - 1) * 18
    const l = c.getLengths()
    this.all = l.at(-1)
    this.from = l[n * 18]
    this.len = l[2 * n * 18] - this.from
  }
  getLength() {
    return this.len
  }
  getPointAt(u) {
    return this.c.getPointAt((this.from + u * this.len) / this.all)
  }
  getTangentAt(u) {
    return this.c.getTangentAt((this.from + u * this.len) / this.all)
  }
}
// Banking on a grid that closes on itself in x. Same rules as Course.bakeBanks.
export function banks(c, angle) {
  const w = round(TURN / 2),
    ux = TURN / w,
    uz = 2,
    z0 = -END,
    h = ceil((2 * END) / uz) + 1,
    map = new Float32Array(w * h),
    sum = new Float32Array(w * h),
    clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x)
  for (let j = 0; j < c.count; j++) {
    const { x: px, z: pz, a } = c.nodes[j],
      d = j * c.size,
      bank = -clamp(angle(c.at(d + 20).a - c.at(d - 20).a) * 0.223, -0.254, 0.254),
      u = px / ux,
      v = (pz - z0) / uz,
      co = cos(a),
      si = sin(a)
    for (let k = Math.max(0, floor(v) - 14); k <= v + 14 && k < h; k++)
      for (let i = floor(u) - 14; i <= u + 14; i++) {
        const dx = (i - u) * ux,
          dz = (k - v) * uz,
          side = dx * co + dz * si,
          along = dx * si - dz * co,
          taper = clamp((26 - abs(side)) * 0.08333),
          weight = clamp(1 - (along * along) / 97) ** 2 * taper * taper,
          q = (((i % w) + w) % w) + k * w
        map[q] += side * bank * weight * taper
        sum[q] += weight
      }
  }
  for (let q = 0; q < map.length; q++) if (sum[q]) map[q] /= Math.max(0.8, sum[q])
  const t = map.slice()
  for (let k = 1; k < h - 1; k++)
    for (let i = 0; i < w; i++) {
      const q = k * w,
        a = (i + w - 1) % w,
        b = (i + 1) % w
      map[q + i] = (4 * t[q + i] + t[q + a] + t[q + b] + t[q + i - w] + t[q + i + w]) / 8
    }
  return (x, z) => {
    const u = (((x / ux) % w) + w) % w,
      v = (z - z0) / uz
    if (v < 0 || v >= h - 1) return 0
    const i = u | 0,
      k = v | 0,
      p = u - i,
      q = v - k,
      a = k * w,
      j = (i + 1) % w,
      m = map[a + i] + (map[a + j] - map[a + i]) * p,
      n = map[a + w + i] + (map[a + w + j] - map[a + w + i]) * p
    return m + (n - m) * q
  }
}
const k = 1 / R // everything that repeats once round is a whole number of waves
// The lap crosses the windows four times. Out over the first one, both times, the road is of glass; the other two have steel bridges
export const over = (c, s, window) => {
  const x = c.at(s).x,
    k = ((round((x - TURN / 6) / (TURN / 3)) % 3) + 3) % 3
  return shore(x) < -1 && (k === 0) === window
}
export const GLASS = true,
  STEEL = false
// Every stretch over glass or steel as [from,to], and the length of one pane of the glass road
export function spans(c, kind) {
  const out = []
  let a = null
  for (let s = 0; s < c.len; s += 1) {
    const o = over(c, s, kind)
    if (o && a === null) a = s
    if (!o && a !== null) {
      out.push([a, s])
      a = null
    }
  }
  return out
}
export const PANE = 9
// Where the barrier stands: as far beyond the limit of the karts everywhere. q: -1 left, 1 right
export const fence = (c, s, q) => c.road.limit(s, q) + 1.55
// 0..1: how far the kerb on the right is lowered, because the lane of the court leaves or joins there
export const lowered = (c, s) => {
  const F = c.road.fork
  if (!F) return 0
  s = ((s % c.len) + c.len) % c.len
  if (s < F.from - 14 || s > F.to + 34) return 0
  const g = c.road.gate(s),
    wide = g ? g[1] - g[0] : 0
  return ease((s - F.from + 14) / 8) * ease((F.to + 34 - s) / 8) * (1 - ease((wide - 1.5) / 3.5))
}
const swell = (x, z) =>
  1.6 * sin(x * k * 7 + 0.4) * cos(z * 0.021) +
  1.2 * sin(z * 0.034 + x * k * 4) +
  0.35 * cos(x * k * 13 - z * 0.03)
export const juniper = {
  name: 'Juniper Heights',
  track: "O'Neill cylinder",
  place: 'juniper',
  laps: 3,
  turn: TURN,
  pull: 2.6,
  accent: 0xd9a441,
  floor: false,
  sky: 'own',
  style: 3,
  light: {
    sun: [-0.82, 0.54, 0.45],
    key: [2.25, 1.86, 1.3],
    high: [0.2, 0.24, 0.3],
    bounce: [0.2, 0.21, 0.12],
    side: [0.5, 0.42, 0.3],
    from: [0.9, 0.2, -0.3],
    line: [0.4, 0.42, 0.36],
    edge: [
      [0.55, 0.6, 0.65],
      [0.55, 0.6, 0.65],
    ],
    eye: [0.3, 0.33, 0.34],
    veil: [0.12, 0.13, 0.13],
  },
  line: way(corners),
  // x and z of s are printed by plan.mjs. The ramp faces east
  jumps: [1290],
  jumpSide: [0],
  pads: [60, 330, 815, 1210, 1390, 1860],
  padSide: [0, 0, 0, 0, 0, 0],
  // Juniper Court: a dead end inside the half circle after the first window. Tight and dusty: a clean run gains a third of a second
  road: {
    width: [
      [80, 8.7],
      [600, 8.7],
    ],
    edges: [],
    turns: [],
    // Masts with canvas and a rope net on the outside of the bend over the window (juniper-sails.js): who comes flying off the roofs across the whole road is stopped there
    tall: [[1, 955, 1085, 12, 20]],
    fork: { from: 590, to: 765, side: 5, pull: 0.5, lo: 4.5, hi: 5.2, flare: [2, 0], rub: 0.2 },
  },
  shape: (x, z, b) => b + swell(x, z) * ease((shore(x) + 4) / 30),
  body,
  clear, // what stands in the way through the garage
  open: [[-9, 1e5]],
  view: 40,
}
// Closest point of the lap, for any x. Same answer as Course.project.
export function project(c, x, z, last) {
  const N = c.count,
    local = last !== undefined,
    start = local ? floor((((last % c.len) + c.len) % c.len) / c.size) + N - 12 : 0
  let best = Infinity,
    at = 0
  for (let j = start; j < start + (local ? 25 : N); j++) {
    const i = j % N,
      p = c.nodes[i],
      q = c.nodes[(i + 1) % N],
      dx = near(q.x - p.x, TURN),
      dz = q.z - p.z,
      ex = near(x - p.x, TURN),
      ez = z - p.z
    let u = (ex * dx + ez * dz) / (dx * dx + dz * dz)
    u = u < 0 ? 0 : u > 1 ? 1 : u
    const d = (ex - u * dx) ** 2 + (ez - u * dz) ** 2
    if (d < best) {
      best = d
      at = i + u
    }
  }
  const s = at * c.size,
    p = c.at(s)
  return {
    s: local ? last + near(s - last, c.len) : s,
    side: near(x - p.x, TURN) * cos(p.a) + (z - p.z) * sin(p.a),
    a: p.a,
    d: Math.sqrt(best),
  }
}
// Seen down the axis the town is a ring: that is the map in the HUD and the menu. North, away from the start, is outward.
export const chart = (n) => {
  const a = n.x / R,
    r = 300 - n.z * 0.62
  return { x: r * sin(a), z: -r * cos(a) }
}
