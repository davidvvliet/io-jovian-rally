// Track data is authored in map coordinates. The offline-style bake gives
// steering, collision, road geometry and the minimap the same arc-length table.
import { CatmullRomCurve3, Vector3 } from 'three'
import { satellites } from './satellites.js'
import { random, clamp, lerp, PI, TAU } from './mesh.js'
import { route } from './routes.js'
import { Road } from './roads.js'
import { places } from './places.js'
import { juniper, Around, banks, project, weight, near } from './juniper.js'
import { under } from './runs.js'

export const moons = [
  {
    name: 'Io',
    track: 'Caldera Run',
    fog: 0xf58576,
    rock: 0x682953,
    cliff: 0x9c3c4c,
    soil: 0xca5250,
    line: [
      [0, 0],
      [0, -91],
      [35, -151],
      [124, -164],
      [191, -127],
      [178, -63],
      [110, -23],
      [97, 34],
      [173, 66],
      [225, 124],
      [195, 203],
      [96, 222],
      [19, 184],
      [-62, 206],
      [-127, 157],
      [-112, 103],
      [-29, 69],
    ],
    jumps: [0.198, 0.459, 0.8],
    pads: [0.064, 0.345, 0.425, 0.634, 0.71, 0.937],
  },
  {
    name: 'Europa',
    track: 'Prism Shelf',
    fog: 0xbaafff,
    rock: 0x40429e,
    cliff: 0x407ace,
    soil: 0x9fdff9,
    line: [
      [0, 0],
      [0, -91],
      [-52, -150],
      [-25, -225],
      [78, -238],
      [167, -169],
      [278, -185],
      [314, -129],
      [245, -55],
      [162, -36],
      [131, 22],
      [178, 92],
      [271, 88],
      [301, 152],
      [243, 197],
      [149, 175],
      [70, 103],
      [-32, 136],
      [-87, 99],
      [-76, 54],
      [-17, 42],
    ],
    jumps: [0.116, 0.294, 0.583, 0.841],
    pads: [0.035, 0.193, 0.407, 0.512, 0.696, 0.799, 0.948],
  },
  {
    name: 'Ganymede',
    track: 'Fault Line',
    fog: 0xffcf98,
    rock: 0x484183,
    cliff: 0x725495,
    soil: 0x61c891,
    line: [
      [0, 0],
      [0, -92],
      [63, -147],
      [39, -232],
      [-65, -235],
      [-99, -152],
      [-161, -139],
      [-209, -199],
      [-194, -274],
      [-100, -324],
      [63, -338],
      [171, -266],
      [213, -161],
      [158, -104],
      [174, -22],
      [257, 11],
      [249, 84],
      [183, 111],
      [112, 65],
      [68, 107],
      [88, 173],
      [43, 217],
      [-79, 188],
      [-83, 107],
      [-14, 65],
    ],
    jumps: [0.095, 0.33, 0.548, 0.849, 0.949],
    pads: [0.033, 0.139, 0.224, 0.39, 0.436, 0.603, 0.697, 0.799, 0.89],
  },
  {
    name: 'Callisto',
    track: 'Valhalla Basin',
    line: [
      [0, 0],
      [0, -96],
      [-76, -180],
      [-50, -261],
      [39, -277],
      [141, -249],
      [196, -163],
      [151, -97],
      [91, -110],
      [53, -67],
      [124, 6],
      [184, 64],
      [149, 145],
      [56, 168],
      [21, 116],
      [-52, 124],
      [-77, 84],
      [-11, 22],
    ],
    jumps: [0.166, 0.306, 0.443, 0.7],
    pads: [0.03, 0.11, 0.231, 0.574, 0.64, 0.805, 0.933],
  },
  {
    name: 'Europa',
    track: 'Under the Ice',
    ...under,
    line: [
      [0, 0],
      [0, -86],
      [-32, -148],
      [0, -216],
      [106, -244],
      [134, -141],
      [264, -126],
      [285, -35],
      [199, 32],
      [105, -8],
      [54, 112],
      [-7, 157],
      [-54, 94],
      [-23, 50],
    ],
    jumps: [0.072, 0.357, 0.692],
  },
]
// The two guest runs are registered at startup. The minor satellites each have
// a permanent seed, so their time records correspond to repeatable routes.
export function registerRuns(extras) {
  moons.length = 5
  moons.push(...extras)
  for (const sat of satellites) {
    if (moons.slice(0, 4).some((m) => m.name === sat.name)) continue
    const seed = [...sat.name].reduce((a, c) => Math.imul(a ^ c.charCodeAt(0), 16777619), 2166136261)
    const roll = random(seed)
    // Skip the draws that shaped the first routes. Surface, gravity and hills stay as they were.
    for (let j = 10 + Math.floor(roll() * 6); j > 0; j--) roll()
    const style = [3, 2, 1, 3, 0][Math.floor(roll() * 5)]
    moons.push({
      name: sat.name,
      track: 'Orbital sprint',
      sat,
      ...route(seed),
      style,
      seed,
      pull: 1.08 + roll() * 0.42,
      relief: 0.54 + roll() * 0.66,
      ...places[sat.name],
    })
  }
  moons.push(juniper)
}
export const wrap = (n, m) => ((n % m) + m) % m
export const angle = (a) => wrap(a + PI, TAU) - PI
export const STEP = 1 / 60,
  HALF = 8.7
// Valhalla Basin has a crater inside its double left-hander: the road runs round the floor, 40 to 44 m from the middle.
// Level inside r0, back to the old ground at r1. Deeper than 4 m, the flight off the ramp gets so long that it costs time.
export const BOWL = { x: 97, z: -67.2, r0: 46, r1: 78, deep: 4 }
export class Course {
  constructor(id) {
    this.id = id
    this.data = moons[id]
    this.turn = this.data.turn ?? 0 // metres of x once round, for a course on the inside of a cylinder (juniper.js)
    this.weight = this.turn ? weight : null // how heavy a kart is there, from its speed in x
    this.gravity = [1.8, 1.31, 1.43, 1.24, 1.31, 1.8, 1.04][id] ?? this.data.pull
    this.data.gravity = this.gravity
    this.surface = id > 6 ? (this.data.look?.style ?? this.data.style) : id
    const spline = this.turn
      ? new Around(this.data.line, this.turn)
      : new CatmullRomCurve3(
          this.data.line.map(([x, z]) => new Vector3(x, 0, z)),
          true
        )
    spline.arcLengthDivisions = 3000
    this.len = spline.getLength()
    this.count = Math.round(this.len / 2.5)
    this.size = this.len / this.count
    this.nodes = Array.from({ length: this.count }, (_, i) => {
      const u = i / this.count,
        { x, z } = spline.getPointAt(u),
        t = spline.getTangentAt(u)
      return { x, z, a: Math.atan2(t.x, -t.z) }
    })
    this.jumps = this.data.jumps.map((u, i) => ({
      s: u > 1 ? u : this.len * u,
      x: this.data.jumpSide?.[i] ?? [0, 3, -3, 0, 3][i],
    })) // above 1: metres
    this.pads = this.data.pads.map((u, i) => ({
      s: u > 1 ? u : this.len * u,
      x: this.data.padSide?.[i] ?? [0, -3.5, 3, 0, -3, 3, 0, -3, 3][i],
    }))
    this.center = this.nodes.reduce((a, n) => ({ x: a.x + n.x / this.count, z: a.z + n.z / this.count }), {
      x: 0,
      z: 0,
    })
    if (id !== 5 && id !== 6) {
      if (this.turn) this.bankAt = banks(this, angle)
      else this.bakeBanks()
      this.apron = this.height(this.nodes[0].x, this.nodes[0].z)
    }
    if (id > 6 && !this.data.place) this.siteJumps()
    this.road = new Road(this)
    this.stars = []
    for (let i = 0; i < this.len / 65; i++) {
      const s = 33 + 65 * i
      if (
        this.jumps.some((j) => Math.abs(j.s - s) < 38) ||
        this.pads.some((j) => Math.abs(j.s - s) < 20) ||
        s > this.len - 28
      )
        continue
      for (let k = -1; k <= 1; k++) this.stars.push({ s: s + k * 6, x: [-3.6, 0, 3.6, 0][i % 4] + k * 0.7 })
    }
    this.stars.push(...this.road.cells())
    this.rings = this.jumps.map((j) => ({ s: j.s + 17, x: j.x }))
    this.items = [...this.rings.map((p) => ({ ...p, ring: true })), ...this.stars]
  }
  // Score candidate launches against real sampled vertical trajectories.
  // A ring should be visible from the ramp, with room to land after it.
  siteJumps() {
    // Score both lanes first. Choosing the best pair together keeps one
    // great jump from forcing the other into a hairpin.
    const candidates = this.jumps.map((j) => {
      const spots = []
      for (let s = 85; s < this.len - 110; s += 4) {
        const base = this.at(s, j.x)
        const bend = (d) => Math.abs(angle(this.at(s + d).a - base.a))
        const approach = bend(-22),
          exit = bend(21)
        let cost = (approach + exit) * 22 + 355 * Math.max(0, approach - 0.3, exit - 0.3) ** 2
        const late = Math.max(bend(60), bend(90), bend(110))
        cost += 18 * Math.max(0, late - 0.84) ** 2
        for (const speed of [36, 44, 52]) {
          const slope = ((this.at(s + 3, j.x).y - base.y) * speed) / 3
          const vy = speed * 0.15 + clamp(slope, -2.1, 2.1)
          let air = 0,
            end = 0,
            turn = 0
          for (let t = 0.1; t <= 5; t += 0.1) {
            const p = this.at(s + speed * t, j.x)
            const h = base.y + 1.05 + vy * t - 0.5 * this.gravity * 3.5 * t * t - p.y
            if (h < 0) break
            air = Math.max(air, h)
            end = t
            turn = Math.max(turn, Math.abs(angle(p.a - base.a)))
          }
          // No blind corner just after touchdown either.
          const flightTurn = turn
          turn = Math.max(turn, Math.abs(angle(this.at(s + speed * end + 25).a - base.a)))
          cost +=
            0.19 * Math.abs(air - 3.9) +
            3 * Math.max(0, air - 6.7) ** 2 +
            Math.max(0, 2 - air) * 3 +
            Math.max(0, end - 2.25) * 3 +
            Math.max(0, turn - 0.35) * 10 +
            12 * Math.max(0, turn - 1) ** 2 +
            32 * Math.max(0, flightTurn - 0.93) ** 2
        }
        spots.push({ s, cost })
      }
      return spots.sort((a, b) => a.cost - b.cost)
    })
    let best = Infinity
    for (const a of candidates[0]) {
      if (a.cost + candidates[1][0].cost >= best) break
      const b = candidates[1].find((q) => Math.abs(q.s - a.s) >= this.len * 0.17)
      if (b && a.cost + b.cost < best) {
        best = a.cost + b.cost
        this.jumps[0].s = a.s
        this.jumps[1].s = b.s
      }
    }
    // Prefer long gaps. On shorter circuits, retry with closer spacing
    // and distribute the final boost in a clear stretch away from jumps.
    const pads = []
    const clear = (s, gap) =>
      !this.jumps.some((j) => s > j.s - 30 && s < j.s + 70) && !pads.some((p) => Math.abs(p.s - s) < gap)
    const add = (s) => pads.push({ s, x: [0, -3.5, 3, 0, -3][pads.length] })
    for (const gap of [85, 72, 60]) {
      for (const { s } of this.pads) if (pads.length < 5 && clear(s, gap)) add(s)
      if (pads.length === 5) break
    }
    if (pads.length < 5) {
      const spaces = []
      for (let s = 60; s < this.len - 50; s += 5)
        if (clear(s, 60)) {
          const a = this.at(s).a
          const cost = Math.abs(angle(this.at(s + 24).a - a)) + Math.abs(angle(this.at(s + 55).a - a))
          spaces.push({ s, cost })
        }
      for (const { s } of spaces.sort((a, b) => a.cost - b.cost)) if (pads.length < 5 && clear(s, 60)) add(s)
    }
    this.pads = pads
  }
  // Rasterize superelevation once. All tyres, shadows, scenery and the track
  // sample the same continuous 2 m grid, even on a transition to a shoulder.
  bakeBanks() {
    const { x, z } = this.center,
      unit = 2
    // 964 m square, larger only for a course that reaches beyond it
    const reach = this.nodes.reduce((m, n) => Math.max(m, Math.abs(n.x - x), Math.abs(n.z - z)), 0),
      w = Math.max(482, 2 * Math.ceil(reach / unit + 16))
    const map = new Float32Array(w * w)
    const weights = new Float32Array(w * w)
    for (let j = 0; j < this.count; j++) {
      const { x: px, z: pz, a } = this.nodes[j],
        d = j * this.size
      const curve = angle(this.at(d + 20).a - this.at(d - 20).a)
      const bank = -clamp(curve * 0.223, -0.254, 0.254)
      const u = (px - x) / unit + w / 2,
        v = (pz - z) / unit + w / 2
      const cos = Math.cos(a),
        sin = Math.sin(a)
      for (let k = Math.floor(v) - 14; k <= v + 14; k++)
        for (let i = Math.floor(u) - 14; i <= u + 14; i++) {
          const dx = (i - u) * unit,
            dz = (k - v) * unit
          const side = dx * cos + dz * sin,
            along = dx * sin - dz * cos
          const taper = clamp((26 - Math.abs(side)) * 0.08333)
          const weight = clamp(1 - (along * along) / 97) ** 2 * taper * taper
          const q = i + k * w
          map[q] += side * bank * weight * taper
          weights[q] += weight
        }
    }
    for (let q = 0; q < map.length; q++) if (weights[q]) map[q] /= Math.max(0.8, weights[q])
    // Filter the height field at the inside of tight bends.
    const t = map.slice()
    for (let j = w; j < map.length - w; j++)
      map[j] = (4 * t[j] + t[j - 1] + t[j + 1] + t[j - w] + t[j + w]) / 8
    this.bankAt = (px, pz) => {
      const u = (px - x) / unit + w / 2,
        v = (pz - z) / unit + w / 2
      if (u < 0 || v < 0 || u >= w - 1 || v >= w - 1) return 0
      const i = u | 0,
        k = v | 0,
        q = i + k * w
      return lerp(lerp(map[q], map[q + 1], u - i), lerp(map[q + w], map[q + w + 1], u - i), v - k)
    }
  }
  // A deck laid over the land for part of a race (see eruption.js) carries wheels, shadows and the camera alike.
  ground(x, z) {
    const y = this.land(x, z)
    return this.deck ? Math.max(y, this.deck(x, z)) : y
  }
  land(x, z) {
    const y = this.height(x, z)
    if (this.apron === undefined) return y
    const dx = this.dx(x - this.nodes[0].x),
      dz = z - this.nodes[0].z
    const r2 = dx * dx + dz * dz
    if (r2 > 72 * 72) return y
    const u = clamp((Math.sqrt(r2) - 17) / 55)
    return lerp(this.apron, y, u * u * (3 - 2 * u))
  }
  height(x, z) {
    const k = [0, 0.4, 0.8, 0.35, 0.32, 0.18, 0.1][this.id] ?? 0.25
    const base =
      (2.8 + k * 1.1) * Math.sin(x * 0.027) * Math.cos(z * 0.022) +
      2.3 * Math.sin(z * 0.039) +
      1.21 * Math.cos((x + z) * 0.049) +
      0.81 * Math.sin((x - 2 * z) * 0.017)
    if (!this.bankAt) return base
    // Long grades give each course a distinctive skyline. Preserve the
    // launch apron at the origin and put the biggest drops away from it.
    const bank = this.bankAt(x, z)
    if (this.data.shape) return this.data.shape(x, z, bank)
    switch (this.id) {
      case 0:
        return (
          base * 0.71 +
          bank +
          7.9 * Math.sin(x * 0.018) * Math.sin((z + 29) * 0.023) -
          5.8 * Math.sin(z * 0.019)
        )
      case 1:
        return (
          base * 0.63 +
          bank +
          8.3 * Math.sin((x - 34) * 0.021) * Math.sin(z * 0.018) +
          5.6 * Math.cos((x + z) * 0.016)
        )
      case 2:
        return (
          base * 0.61 +
          bank +
          8.6 * Math.sin(x * 0.017 + z * 0.006) * Math.sin(z * 0.023) +
          6 * Math.cos(z * 0.023)
        )
      case 3:
        return (
          base * 0.54 +
          bank +
          8.4 * Math.cos(Math.hypot(x - 71, z + 41) * 0.025) +
          3.1 * Math.sin((z + x) * 0.018) -
          this.bowl(x, z)
        )
      case 4:
        return (
          base * 0.62 + bank + 6.2 * Math.sin(z * 0.029) * Math.cos(x * 0.021) + 3.7 * Math.sin(x * 0.032)
        )
      default:
        return (
          bank +
          this.data.relief *
            (base * 0.72 + 6.2 * Math.sin(x * 0.023 + this.id) * Math.cos(z * 0.027 + this.id * 0.7))
        )
    }
  }
  bowl(x, z) {
    const d = Math.hypot(x - BOWL.x, z - BOWL.z),
      u = clamp((d - BOWL.r0) / (BOWL.r1 - BOWL.r0))
    return d > BOWL.r1 ? 0 : BOWL.deep * (1 - u * u * (3 - 2 * u))
  }
  dx(d) {
    return this.turn ? near(d, this.turn) : d
  } // difference of two x, the short way round
  at(s, offset = 0) {
    const f = wrap(s, this.len) / this.size,
      j = Math.floor(f) % this.count,
      u = f - Math.floor(f)
    const p = this.nodes[j],
      q = this.nodes[(j + 1) % this.count]
    const a = p.a + angle(q.a - p.a) * u
    let x = lerp(p.x, q.x, u) + offset * Math.cos(a),
      z = lerp(p.z, q.z, u) + offset * Math.sin(a)
    if (this.turn)
      x +=
        this.turn *
        (Math.round((s - wrap(s, this.len)) / this.len) +
          (f >= this.count ? 1 : j === this.count - 1 ? u : 0))
    return { x, z, y: this.ground(x, z) + 0.32, a }
  }
  // Closest segment, optionally restricted to a window around the last contact.
  project(x, z, last) {
    if (this.turn) return project(this, x, z, last)
    const local = last !== undefined
    const start = local ? Math.floor(wrap(last, this.len) / this.size) + this.count - 12 : 0
    let best = Infinity,
      idx = 0,
      t = 0
    for (let j = start; j < start + (local ? 25 : this.count); j++) {
      const i = j % this.count,
        p = this.nodes[i],
        q = this.nodes[(i + 1) % this.count]
      const dx = q.x - p.x,
        dz = q.z - p.z
      const u = clamp(((x - p.x) * dx + (z - p.z) * dz) / (dx * dx + dz * dz))
      const d = (x - p.x - u * dx) ** 2 + (z - p.z - u * dz) ** 2
      if (d < best) {
        best = d
        idx = i
        t = u
      }
    }
    const s = (idx + t) * this.size,
      p = this.at(s)
    return {
      s: local ? last + (angle(((s - last) * TAU) / this.len) * this.len) / TAU : s,
      side: (x - p.x) * Math.cos(p.a) + (z - p.z) * Math.sin(p.a),
      a: p.a,
      d: Math.sqrt(best),
    }
  }
}
