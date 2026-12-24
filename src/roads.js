// How wide the road is, what stands beside it and where it forks. Pure numbers, no rendering.
// One object per course, made by Course: c.road. A course without an entry in ROADS answers with the
// constants the game always had, so its times and ghosts stay valid.
//
//   half(s)        tarmac, metres from the centre line to its edge
//   limit(s,q)     how far the middle of a kart may go on side q (-1 left, 1 right), always positive
//   wall(s,side,air) null or {over,back,turn,guide}: signed penetration, safe offset, slant, soft airborne return
//   rub(s,side,t,rival)  0 on tarmac, 1 on the shoulder, between on crust. Scales drag and loss of grip. A fork may bring its own rub(s,metres from the lane's middle,t);
//                  t is the time of the race, missing when a line is planned; rival is true when a rival asks for himself
//   lane(s,side)   0 main road, 1 on the cut of a fork, 1+k on route k (side above 500, see routes.js)
//   heading(s,l)   where lane l points at s, for steering help
//   rate(s,l)      metres of s per metre driven in lane l, for looking ahead
//   corner(s)      0..1 through marked, tightening bends
//   lateral(s,v,drift,lift,grip) extra limit on lateral acceleration, m/s²
//   kind(s,q)      'rail' | 'open' | 'rock' | 'deck' | 'crust' | 'bank' | 'bridge' | 'cliff' | 'apron', for the renderer
//   cleft          a passage between two walls of rock, see clefts.js
//   gap            a crack across the road, see clefts.js
// Everything stays in (s, side), so progress, ghosts, places and the wrong-way test need no change:
// a fork is a wide stretch with an island in it.
import { clamp, lerp, TAU } from './mesh.js'
import { across, laneOf } from './routes.js'
import { pool, spill, crust } from './tide.js'

const HALF = 8.7,
  ROOM = 1.75,
  wrap = (n, m) => ((n % m) + m) % m,
  near = (d, l) => d - l * Math.round(d / l)
// Height of the continuous obstacle at the road edge. Ignore isolated marker
// lights. Above it the magnetic suspension can catch a kart without an impact.
const TOP = {
  slab: 0.65,
  rail: 0.78,
  apron: 0.78,
  deck: 1.07,
  bridge: 1.26,
  bank: 1.8,
  open: 0.65,
  crust: 0.65,
  rock: 5,
  cliff: 25,
}
export const APRON = { hold: 0.18, drag: 0.1 } // share of the grip it takes, and drag in 1/s
export const GUIDE_ANGLE = 0.11 // radians toward the road, shared by every kart
export const impactStrength = (v, normal) => clamp((Math.abs(v) * normal) / 21)
export const retention = (normal, impact, weight = 1) =>
  clamp(1 - (0.045 + 0.68 * normal ** 1.32 + 0.11 * impact) / weight, 0.32, 0.98)
const ease = (x) => {
  x = clamp(x)
  return x * x * (3 - 2 * x)
}
const ROOMS = {
  slab: 0.9,
  rail: ROOM,
  open: 6.4,
  rock: 1.15,
  drop: ROOM,
  deck: 1.2,
  crust: ROOM,
  bank: 2.1,
  bridge: 1.3,
  cliff: 1.25,
  apron: 7.4,
} // from the tarmac's edge to the limit
export const ROADS = {
  // Caldera Run. width: [metres, half width], eased between. edges: [side, from, to, kind, room if not the usual, metres to narrow again].
  // The grid, the arch and the finish camera (s 1340 to 80) keep the standard road.
  0: {
    width: [
      [80, 8.7],
      [112, 10.4],
      [200, 10.4],
      [232, 8.7],
      [288, 8.7],
      [322, 11],
      [362, 11],
      [416, 7.8],
      [455, 7.8],
      [490, 10.2],
      [560, 10.2],
      [600, 8.7],
      [768, 9.4],
      [828, 6.7],
      [880, 6.7],
      [912, 10.8],
      [984, 10.8],
      [1012, 9],
      [1108, 8.7],
      [1136, 7.4],
      [1226, 7.4],
      [1252, 8.7],
    ],
    edges: [
      [-1, 96, 206, 'open'],
      [-1, 300, 380, 'rock'],
      [-1, 818, 890, 'deck'],
      [1, 818, 890, 'deck'],
      [1, 958, 1000, 'open'],
    ],
    // Shortcut over cooled crust, inside the double right-hander. The ramp before it is on the other side of the road.
    turns: [540, 980],
    fork: {
      from: 1110,
      to: 1252,
      side: 5,
      pull: 0.36,
      lo: 4.5,
      hi: 5.2,
      flare: [2, 0],
      rub: (s, d, t) => (t == null ? 0.06 : lerp(0.06, 1.3, s < 1128 ? spill(t) : pool(t))),
      shut: (t) => !crust(t),
    },
  },
  // Prism Shelf. The road is ploughed: snowbanks outside the hairpins, paved exits, open snowfields, and one bridge of ice.
  1: {
    width: [
      [80, 8.7],
      [282, 8.7],
      [300, 10.2],
      [340, 10.2],
      [372, 7.9],
      [402, 7.9],
      [440, 10.6],
      [494, 10.6],
      [520, 8.7],
      [566, 8.7],
      [588, 10.2],
      [668, 10.2],
      [704, 7.7],
      [744, 7.7],
      [776, 8.9],
      [1064, 8.9],
      [1086, 10.6],
      [1190, 10.6],
      [1212, 8.7],
      [1262, 9.8],
      [1312, 6.8],
      [1350, 6.8],
      [1374, 8.7],
      [1536, 8.7],
      [1556, 10],
      [1580, 8.7],
      [1606, 8.7],
      [1624, 10.4],
      [1668, 10.4],
      [1692, 8.7],
    ],
    edges: [
      [1, 292, 352, 'open'],
      [1, 436, 506, 'bank'],
      [-1, 574, 682, 'bank'],
      [-1, 1072, 1176, 'bank'],
      [1, 1118, 1158, 'open'],
      [-1, 1250, 1306, 'open'],
      [-1, 1307, 1353, 'bridge'],
      [1, 1307, 1353, 'bridge'],
      [-1, 1612, 1680, 'bank'],
      [-1, 228, 330, 'apron', 8.4],
      [1, 922, 984, 'apron'],
      [-1, 1172, 1252, 'apron', 6],
      [1, 1456, 1510, 'apron'],
      [1, 1722, 1790, 'apron', 7.4, 24],
    ],
    // s: where it crosses, half: half its width, left and right: how far it runs, span: half the length of the slab, lift: height of the thrown-up far lip
    turns: [170, 1005, 1675],
    gap: { s: 1330, half: 16.5, left: 88, right: 46, slant: 0.72, deep: 30, span: 23, lift: 12.5 },
  },
  // Fault Line. Slides end wide here, so the way out of every hard bend has room beside it. The road is narrow
  // where it is straight, and it leaps into a cleft between two scarps before the last hairpin but one.
  2: {
    width: [
      [80, 8.7],
      [600, 8.7],
      [640, 7.9],
      [684, 7.9],
      [712, 8.9],
      [1000, 8.9],
      [1040, 7.7],
      [1130, 7.7],
      [1160, 8.7],
      [1384, 8.7],
      [1405, 7.9],
      [1440, 7.9],
      [1462, 8.7],
      [1900, 8.7],
      [1932, 9],
      [1956, 7.5],
      [2002, 7.5],
      [2026, 8.7],
    ],
    edges: [
      [-1, 88, 160, 'apron'],
      [1, 252, 346, 'apron'],
      [1, 366, 446, 'apron'],
      [-1, 452, 512, 'apron'],
      [-1, 534, 592, 'apron'],
      [-1, 1200, 1280, 'apron'],
      [1, 1274, 1390, 'apron', 10.6],
      [-1, 1456, 1536, 'apron'],
      [-1, 1542, 1614, 'apron'],
      [1, 1690, 1765, 'apron'],
      [1, 1762, 1834, 'apron'],
      [-1, 1826, 1894, 'apron'],
      [-1, 1946, 2016, 'cliff'],
      [1, 1946, 2004, 'cliff'],
      [-1, 2024, 2092, 'apron'],
      [-1, 2116, 2168, 'apron'],
    ],
    // walls: [side, from, to, height]. slabs: [s, underside above the road, how far it leans, thickness]. Karts fly up to 6 m here.
    turns: [380, 1475, 1710],
    cleft: {
      walls: [
        [-1, 1938, 2026, 27],
        [1, 1936, 2014, 29],
      ],
      slabs: [
        [1967, 13.2, 0.16, 3],
        [1978, 16.8, -0.22, 4.2],
        [1995, 12.2, -0.15, 3.2],
      ],
      lamps: [1952, 1970, 1988, 2004],
    },
  },
  // Valhalla Basin. Paved exits, and a ramp that leaps over the rim of a crater.
  3: {
    width: [
      [80, 8.7],
      [1480, 8.7],
    ],
    edges: [
      [-1, 292, 440, 'apron', 7.4, 60],
      [-1, 672, 756, 'apron', 7.4, 30],
      [1, 734, 910, 'apron', 5.5, 30],
      [-1, 1180, 1260, 'apron', 7, 34],
      [1, 1236, 1340, 'apron', 10, 46],
      [-1, 1318, 1470, 'apron', 7.4, 60],
    ],
    turns: [210, 610, 995],
    low: [[-1, 1226, 1280, 0.4]],
  },
}
export class Road {
  constructor(c) {
    const d = (this.data = ROADS[c.id] ?? c.data.road)
    this.c = c
    this.hit = { over: 0, back: 0, turn: 0 }
    if (!d) return
    const N = (this.n = c.count),
      h = (this.h = c.size),
      L = c.len,
      f = () => new Float32Array(N)
    this.W = f()
    this.L = f()
    this.R = f()
    this.A = f()
    this.B = f()
    this.C = f()
    this.D = f()
    this.E = []
    this.G = f()
    const key = d.width
    for (let i = 0; i < N; i++) {
      const s = i * h
      let k = 0
      while (k < key.length && key[k][0] <= s) k++
      const a = key[(k + key.length - 1) % key.length],
        b = key[k % key.length],
        run = wrap(b[0] - a[0], L)
      this.W[i] = lerp(a[1], b[1], ease(wrap(s - a[0], L) / run))
      const kinds = ['rail', 'rail'],
        room = [ROOM, ROOM]
      for (const [q, from, to, kind, far, out] of d.edges) {
        const m = (from + to) / 2,
          x = (to - from) / 2 - Math.abs(near(s - m, L)),
          e = q > 0 ? 1 : 0
        if (x > 0) {
          kinds[e] = kind
          room[e] = lerp(
            ROOM,
            far ?? ROOMS[kind],
            ease(x / (out && near(s - m, L) > 0 ? out : kind === 'open' || kind === 'apron' ? 22 : 8))
          )
        }
      }
      // A smooth pinch on the exit. Keep the spline, jumps and scenery
      // stations fixed. The pavement, apron, barriers and AI share the taper.
      for (const apex of d.turns ?? []) {
        const x = near(s - apex, L)
        this.G[i] = Math.max(this.G[i], ease((x + 52) / 23) * ease((57 - x) / 22))
        const pinch = ease((x + 22) / 35) * ease((76 - x) / 37)
        this.W[i] = lerp(this.W[i], 6.65, pinch)
        for (let j = 0; j < 2; j++) room[j] = lerp(room[j], Math.min(room[j], 2.05), pinch)
      }
      this.E[i] = kinds
      this.L[i] = this.W[i] + room[0]
      this.R[i] = this.W[i] + room[1]
    }
    if (d.fork) this.split(d.fork)
    this.gap = d.gap
    this.cleft = d.cleft
  }
  // The cut is a Bezier curve in the plane, then written down as an offset from the centre line at every node.
  split(f) {
    const { c, h } = this,
      a = c.at(f.from, f.side),
      b = c.at(f.to, f.side),
      l = Math.hypot(b.x - a.x, b.z - a.z) * f.pull
    const X = [a.x, a.x + Math.sin(a.a) * l, b.x - Math.sin(b.a) * l, b.x],
      Z = [a.z, a.z - Math.cos(a.a) * l, b.z + Math.cos(b.a) * l, b.z]
    const at = (P, t) =>
      P[0] * (1 - t) ** 3 + 3 * P[1] * t * (1 - t) ** 2 + 3 * P[2] * t * t * (1 - t) + P[3] * t ** 3
    this.path = []
    let last = f.from,
      prev = null,
      i = Math.ceil(f.from / h)
    for (let k = 0; k <= 160; k++) {
      const x = at(X, k / 160),
        z = at(Z, k / 160),
        p = c.project(x, z, last)
      this.path.push({ x, z })
      last = p.s
      while (prev && i * h <= p.s && i * h < f.to) {
        this.C[i] = lerp(prev.side, p.side, (i * h - prev.s) / (p.s - prev.s))
        i++
      }
      prev = p
    }
    const i0 = Math.ceil(f.from / h),
      i1 = Math.floor(f.to / h)
    for (let i = i0; i <= i1; i++) {
      if (!this.C[i]) this.C[i] = f.side
      // The island keeps karts out between A and B. It opens from nothing, so its nose is a shallow wedge.
      const gap = this.C[i] - f.lo - this.R[i]
      if (gap > 0) {
        this.A[i] = this.R[i]
        this.B[i] = this.R[i] + gap
      }
      this.R[i] = Math.max(this.R[i], this.C[i] + f.hi)
      this.D[i] = Math.atan2(
        ((this.C[i + 1] || f.side) - (this.C[i - 1] || f.side)) / 2,
        h * Math.max(0.2, 1 - this.C[i] * this.bend(i))
      )
      if (this.R[i] > this.W[i] + ROOM + 0.01) this.E[i][1] = 'crust'
    }
    // The outer rim flares at both ends, so a kart that turns in early or runs wide on the way out finds room.
    const [p, q] = f.flare
    for (let i = i0 - 8; i <= i1 + 16; i++) {
      const s = i * h,
        x = i < i0 || i > i1 ? f.side : this.C[i],
        e = Math.max(
          p * ease((s - f.from + 16) / 16) * ease((f.from + 34 - s) / 20),
          q * ease((s - f.to + 46) / 22) * ease((f.to + 30 - s) / 30)
        )
      if (e > 0 && x + f.hi + e > this.R[i]) {
        this.R[i] = x + f.hi + e
        if (this.R[i] > this.W[i] + ROOM + 0.01) this.E[i][1] = 'crust'
      }
    }
    const on = []
    for (let i = i0; i <= i1; i++) if (this.B[i]) on.push(i)
    this.island = [on[0] * h, on.at(-1) * h]
    this.fork = f
  }
  bend(i) {
    const n = this.c.nodes,
      N = n.length,
      d = n[(i + 1) % N].a - n[(i + N - 1) % N].a
    return (d - TAU * Math.round(d / TAU)) / 2 / this.h
  }
  mix(T, s) {
    const f = wrap(s, this.c.len) / this.h,
      i = Math.floor(f) % this.n
    return T[i] + (T[(i + 1) % this.n] - T[i]) * (f - Math.floor(f))
  }
  half(s) {
    return this.data ? this.mix(this.W, s) : HALF
  }
  corner(s) {
    return this.G ? this.mix(this.G, s) : 0
  }
  // Lateral acceleration in m/s². At speed the front tyres wash out
  // under power. Unload the throttle or rotate the rear to get bite back.
  lateral(s, v, drift, lift, grip = 1) {
    if (!this.G || v <= 27) return Infinity
    const load = this.corner(s) * ease((v - 27) / 8)
    return load > 0 ? ((16 + 58 * drift + 27 * lift) * grip) / load : Infinity
  }
  limit(s, q) {
    return this.data ? this.mix(q < 0 ? this.L : this.R, s) : HALF + ROOM
  }
  kind(s, q) {
    return this.data ? this.E[Math.floor(wrap(s, this.c.len) / this.h) % this.n][q < 0 ? 0 : 1] : 'rail'
  }
  // Edges of the island at s, equal when there is none.
  gate(s) {
    if (!this.fork) return null
    const i = Math.floor(wrap(s, this.c.len) / this.h) % this.n
    return this.B[i] && this.B[(i + 1) % this.n] ? [this.mix(this.A, s), this.mix(this.B, s)] : null
  }
  // How the ground holds and rolls here at time t. One shared object, so copy out what you need. A course fills it in: road.skin=(f,s,side,t)=>{}
  //   hold  share of the grip, .35 to 1.2    pace  times the top speed    drag  1/s    ice  0..1, tyres keep their force while they slip    carry  -1..1, the ground pushes along
  feel(s, side, t, v) {
    if (side > 500) {
      const r = this.routes.strip(side)
      return r.feel(r.metre(s), across(side), t, v)
    }
    const f = (this.felt ??= { hold: 1, pace: 1, drag: 0, ice: 0, carry: 0 })
    f.hold = this.grip ? this.grip(s, side, t) : 1
    f.ice = this.slick ? this.slick(s, side, t) : 0
    f.carry = this.carry ? this.carry(s, side, t) : 0
    f.pace = 1
    f.drag = 0
    // The paved run-off beside the road is dusty: a slide may end there, but nobody drives there for free
    if (this.data && side) {
      const out = (side < 0 ? -side : side) - this.half(s)
      if (out > 0 && this.kind(s, side) === 'apron') {
        const x = clamp(out / 1.5)
        f.hold *= 1 - APRON.hold * x
        f.drag = APRON.drag * x
      }
    }
    this.skin?.(f, s, side, t)
    return f
  }
  grip(s, side, t) {
    return 1
  }
  carry(s, side, t) {
    return this.c.tide ? this.c.tide.carry(s, side, t) : 0
  }
  lane(s, side) {
    if (side > 500) return 1 + laneOf(side)
    if (!this.fork || side < 6) return 0
    const g = this.gate(s)
    if (g) return side > (g[0] + g[1]) / 2 ? 1 : 0
    return this.mix(this.C, s) && side > this.half(s) + 0.3 ? 1 : 0 // turning in, or coming back
  }
  // How high above the ground something stands behind the rail that stops whoever flies into it, 0 where nothing does. tall:[[side,from,to,metres high,metres over which it rises at either end]]
  tall(s, side) {
    const T = this.data?.tall
    if (!T || side > 500) return 0
    s = wrap(s, this.c.len)
    for (const [q, a, b, high, rise] of T)
      if (q * side > 0 && s > a && s < b)
        return Math.max(0.01, high * clamp((s - a) / rise) * clamp((b - s) / rise))
    return 0
  }
  wall(s, side, air = 0) {
    if (side > 500) return null // a route has walls of its own: strip.touch
    const w = this.hit,
      q = side < 0 ? -1 : 1,
      T = q < 0 ? this.L : this.R
    const over = side * q - this.limit(s, q)
    w.over = 0
    if (over > 0) w.over = over * q
    else if (this.fork && side > 6 && air < 3.5) {
      const g = this.gate(s)
      if (g) {
        // A ramp flight can clear the drums and signs. Ease the boundary
        // back out on descent to guide the kart onto the nearer lane.
        const inset = Math.max(0, air - 1.5) * 0.25 * (g[1] - g[0])
        const a = g[0] + inset,
          b = g[1] - inset
        if (side > a && side < b) w.over = side - a < b - side ? side - a : side - b
      }
    }
    if (!w.over) return null
    w.guide =
      over > 0 &&
      (air > TOP[this.kind(s, q)] || (q > 0 && air !== 0 && this.c.wall?.full(wrap(s, this.c.len)) > 0.1))
    if (w.guide && this.tall(s, q) > air) w.guide = false // something stands there that high
    w.turn = 0
    w.back = this.data ? side - w.over - 0.17 * Math.sign(w.over) : q * (HALF + ROOM - 0.17) // where to put the kart
    if (this.data) {
      // the wall's own slant against the centre line
      const V = over > 0 ? T : w.over > 0 ? this.A : this.B,
        i = Math.floor(wrap(s, this.c.len) / this.h) % this.n,
        j = (i + 1) % this.n
      if (V[i] && V[j])
        w.turn = clamp(Math.atan(((V[j] - V[i]) * (V === this.L ? -1 : 1)) / this.h), -0.5, 0.5)
    }
    return w
  }
  // The same for a kart that stands at an angle and so reaches further to both sides
  // Whoever fell from a route and lies far beyond the edge is led back over a few ticks, not thrown
  touch(s, side, air, far) {
    const w = this.meet(s, side, air, far)
    if (w && this.routes && Math.abs(w.over) > 1.5)
      w.back = side + Math.sign(w.over) * (w.far - (air > 0 ? 0.2 : 0.4))
    if (this.routes && w === this.hit) w.soft = this.routes.loam(s, side) // out where only the fallen get to stands a bank of loose ground, no rail
    return w
  }
  meet(s, side, air, far) {
    const foot = this.routes?.flank(s, side, air, far)
    if (foot) return foot
    const rock =
      this.c.tide && this.c.clock !== null ? this.c.tide.wall(s, side, air, this.c.clock, 1.6 + far) : null
    if (rock) {
      rock.far = 0
      return rock
    }
    let w = this.wall(s, side + far, air)
    if (w && w.over > 0) {
      w.far = far
      return w
    }
    w = this.wall(s, side - far, air)
    if (w && w.over < 0) {
      w.far = far
      return w
    }
    w = this.wall(s, side, air)
    if (w) w.far = 0
    return w
  }
  rub(s, side, time, rival) {
    if (side > 500 || this.routes?.trodden(s, side)) return 0
    if (this.c.tide && time != null) {
      const lava = this.c.tide.rub(s, side, time)
      if (lava > 0.02) return lava
    }
    if (Math.abs(side) <= this.half(s)) return 0
    if (this.data && this.kind(s, side) === 'apron') return 0 // paved, for slides that end wide
    if (this.fork && side > 0) {
      const c = this.mix(this.C, s)
      if (c && Math.abs(side - c) < this.fork.hi + 1) {
        const r = this.fork.rub
        return typeof r === 'function' ? r(wrap(s, this.c.len), side - c, time, rival) : r
      }
    }
    return 1
  }
  // Metres of s per metre driven. The inside of a bend is shorter than its centre line.
  rate(s, lane = 0) {
    return lane > 1
      ? this.routes.rate(s, lane - 1)
      : lane
        ? 1 /
          Math.max(
            0.35,
            1 - this.mix(this.C, s) * this.bend(Math.floor(wrap(s, this.c.len) / this.h) % this.n)
          )
        : 1
  }
  // Metres from the edge of the surface of whatever road he is on, below 0 on it. And kart k beside kart p: metres to the right, 1e6 when they are on roads that do not touch
  edge(s, side) {
    if (side > 500) {
      const r = this.routes.strip(side)
      const q = across(side),
        u = r.metre(s)
      return Math.max(q - r.wide(u, 1), -q - r.wide(u, -1))
    }
    return Math.abs(side) - this.half(s)
  }
  beside(k, p) {
    return this.routes && (k.side > 500 || p.side > 500)
      ? this.routes.seen(k, p.side) - p.side
      : k.side - p.side
  }
  // The limit of the main road at node i moves out to x metres, see routes.js
  push(i, q, x) {
    if (!this.data) {
      this.data = { width: [], edges: [] }
      const f = (y) => new Float32Array((this.n = this.c.count)).fill(y)
      this.h = this.c.size
      this.W = f(HALF)
      this.L = f(HALF + ROOM)
      this.R = f(HALF + ROOM)
      this.A = f(0)
      this.B = f(0)
      this.C = f(0)
      this.D = f(0)
      this.G = f(0)
      this.E = Array.from({ length: this.n }, () => ['rail', 'rail'])
    }
    const T = q ? this.R : this.L
    if (x <= T[i]) return
    T[i] = x
    if (x > this.W[i] + ROOM + 0.6) this.E[i][q] = 'open'
  }
  // How far the road turns between d metres before s and d metres after it, on the road that belongs to side
  arc(s, side, d) {
    if (side > 500) return this.routes.arc(s, laneOf(side), d)
    const c = this.c,
      a = c.at(s + d).a - c.at(s - d).a
    return a - TAU * Math.floor((a + Math.PI) / TAU)
  }
  heading(s, lane = 0) {
    return lane > 1 ? this.routes.heading(s, lane - 1) : this.c.at(s).a + (lane ? this.mix(this.D, s) : 0)
  }
}
