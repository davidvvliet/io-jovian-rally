// Each sprint has one large piece of industrial archaeology near its midpoint.
// +Z is the approach. The road, terrain and scenery share this exclusion disc.
import * as T from 'three'
import { Batch, TAU, PI, random, clamp, lerp, group } from './mesh.js'
const { sin, cos, abs, hypot, max, min, atan2 } = Math
const cache = new WeakMap()
export function midpoint(course, station) {
  if (cache.has(course)) return cache.get(course)
  const seed = course.data.seed >>> 0,
    kind = Math.imul(seed ^ (seed >>> 13), 2419) >>> 30
  const start = course.at(-18)
  let best,
    cost = Infinity
  // Score the apparent size and bearing over the approach, not just the
  // nearest point. A site on the outside of a long turn can face the driver
  // for several seconds, even on a course made up of short straights.
  for (const side of [-1, 1])
    for (let i = -15; i <= 15; i++) {
      const s = course.len * 0.5 + i * 8,
        p = course.at(s, side * 46)
      if (
        course.project(p.x, p.z).d < 44 ||
        hypot(station.x - p.x, station.z - p.z) < 66 ||
        hypot(start.x - p.x, start.z - p.z) < 87
      )
        continue
      let score = 0.14 * abs(i),
        yaw
      for (const d of [118, 91, 69, 48]) {
        const q = course.at(s - d),
          dx = p.x - q.x,
          dz = p.z - q.z
        const x = dx * cos(q.a) + dz * sin(q.a),
          z = dx * sin(q.a) - dz * cos(q.a) + 10
        const bearing = abs(atan2(x, z))
        score += 5 * abs(bearing - 0.32) + 23 * max(0, bearing - 0.57) + 0.034 * abs(z - d)
        if (d === 91) yaw = atan2(-dx, -dz)
        // A low saddle is best: the skyline clears the top of the screen.
        score += 0.065 * abs(p.y - q.y + 1) + 0.26 * max(0, p.y - q.y + 24 - 0.29 * z)
      }
      if (score > cost) continue
      let low = p.y,
        high = p.y
      for (let j = 0; j < 12; j++) {
        const a = (TAU * j) / 12,
          y = course.ground(p.x + 11 * sin(a), p.z + 11 * cos(a))
        low = min(low, y)
        high = max(high, y)
      }
      score += 0.42 * (high - low)
      if (score >= cost) continue
      best = { ...p, s, y: high + 0.4, r: 24.5, side, kind, yaw }
      cost = score
    }
  if (!best) throw Error('No clear midpoint for ' + course.data.name)
  cache.set(course, best)
  return best
}
const black = 0x141922,
  iron = 0x323a47,
  steel = 0x6a7988,
  ivory = 0xe6e1d2,
  silver = 0xb0bbc1,
  bronze = 0x915832,
  brass = 0xe8a530,
  orange = 0xce441d,
  ice = 0x9fefff,
  warm = 0xffc768,
  red = 0xff3b22
const both = [-1, 1],
  front = [PI / 2, 0, 0],
  across = [0, 0, PI / 2]
const light = (b, c, p, s) => b.box(c, p, s, undefined, 0, -1)

// Thin bars use rectangular stock, including all the open trusses.
function strut(b, c, [x, y, z], [X, Y, Z], w) {
  const a = X - x,
    h = Y - y,
    d = Z - z
  b.box(
    c,
    [(X + x) / 2, (Y + y) / 2, (Z + z) / 2],
    [w, w, hypot(a, h, d) + 0.08],
    [-atan2(h, hypot(a, d)), atan2(a, d), 0]
  )
}
function tower(b, x, y, z, w, d, h, n, tone) {
  for (const i of both)
    for (const j of both) {
      const p = x + (i * w) / 2,
        q = z + (j * d) / 2
      b.box(tone, [p, y + h / 2, q], [0.39, h, 0.39])
      for (let k = 0; k < n; k++) {
        const step = h / n,
          Y = y + step * k
        const v = [p, Y, q]
        if (i === 1) b.box(steel, [x, Y, q], [w, 0.26, 0.26])
        if (j === 1) b.box(steel, [p, Y, z], [0.26, 0.26, d])
        if (i === (k % 2 ? 1 : -1)) strut(b, silver, v, [p - w * i, Y + step, q], 0.19)
        if (j === (k % 2 ? 1 : -1)) strut(b, steel, v, [p, Y + step, q - d * j], 0.2)
      }
    }
}
function walk(b, x, y, z, w, d) {
  b.box(iron, [x, y, z], [w, 0.65, d])
  b.box(silver, [x, y + 0.34, z], [w, 0.14, d])
  for (const i of both) {
    const front = z + (i * d) / 2
    b.box(brass, [x, y + 1.7, front], [w, 0.13, 0.13])
    let n = Math.ceil(w / 2.2)
    for (let j = 0; j <= n; j++) b.box(brass, [x - w / 2 + (j * w) / n, y + 0.96, front], [0.12, 1.5, 0.12])
    for (let j = 0; j < 3; j++) light(b, warm, [x + (j - 1) * w * 0.4, y, front], [0.74, 0.17, 0.12])
  }
}
function antenna(b, x, y, z, h) {
  b.tube(iron, [x, y + h * 0.5, z], 0.11, 0.31, h, undefined, 6)
  b.box(silver, [x, y + h * 0.78, z], [1.32, 0.22, 0.4])
  b.box(orange, [x, y + h * 0.93, z], [0.5, 0.82, 0.5])
  light(b, red, [x, y + h, z], [0.4, 0.48, 0.4])
}
function cab(b, x, y, z, w, h, d, panels = 6) {
  b.box(silver, [x, y, z], [w, h, d])
  b.box(iron, [x, y - h * 0.48, z], [w + 0.25, 0.49, d + 0.27])
  b.box(iron, [x, y + h * 0.47, z], [w + 0.38, 0.39, d + 0.52])
  b.box(black, [x, y + h * 0.1, z], [w + 0.06, h * 0.46, d + 0.11])
  for (let i = 0; i < panels; i++) {
    const X = x + w * ((i + 0.5) / panels - 0.5)
    light(b, i % 4 ? ice : 0xe1ffff, [X, y + 0.1 * h, z + d / 2 + 0.08], [(w / panels) * 0.73, h * 0.3, 0.1])
  }
}
function footing(b, x, z, w, d, h = 1.2) {
  b.box(iron, [x, h - 9, z], [w, 18, d])
  b.box(steel, [x, h - 0.52, z], [w + 0.24, 1.04, d + 0.24])
  b.box(silver, [x, h + 0.06, z], [w + 0.12, 0.12, d + 0.12])
  for (const side of both)
    for (let j = -1; j <= 1; j++) {
      b.box(black, [x + j * w * 0.4, h - 0.45, z + side * (d / 2 + 0.16)], [1.18, 0.54, 0.19])
      light(b, 0xff9523, [x + j * w * 0.4, h - 0.45, z + side * (d / 2 + 0.25)], [0.73, 0.25, 0.11])
    }
}
function driven(base, p, paint) {
  const b = new Batch()
  paint(b)
  const m = b.finish(base)
  m.position.set(...p)
  m.name = 'Moving assembly'
  return m
}

// A counterweighted bucket wheel with a hollow spoke web, twelve scoops
// and two tension stays leading back to the fixed mast.
function excavator({ b, base, trim, rng }) {
  footing(b, -4, 0, 21, 10)
  for (const z of [-3.2, 3.2]) {
    b.box(black, [-4, 3.2, z], [18, 3.55, 3.2])
    for (let k = 0; k < 18; k++) b.box(iron, [-12.5 + k, 3.2, z], [0.77, 3.93, 3.55])
    for (let k = -2; k <= 2; k++) {
      const x = -4 + 3.4 * k
      b.tube(steel, [x, 3.21, z], 1.53, 1.53, 3.75, front, 10)
      b.tube(black, [x, 3.21, z], 1.18, 1.18, 3.84, front, 10)
      b.tube(trim, [x, 3.21, z], 0.73, 0.73, 4, front, 7)
    }
  }
  b.box(trim, [-5, 6, 0], [14, 2, 10.4])
  walk(b, -5, 7.3, 0, 17, 11)
  cab(b, -3, 9.4, 3, 8.5, 3.5, 4.7)
  b.box(iron, [-9, 9.7, 0], [5.2, 4.4, 6])
  b.box(trim, [-9, 11.9, 0], [5.5, 0.8, 6.4])
  tower(b, -6, 8, -1, 3.2, 4.5, 21, 6, trim)
  b.box(trim, [-6, 29, -1], [4.3, 1.8, 5.8])
  antenna(b, -7, 29, -1, 4.5)
  for (const j of both) {
    b.tube(black, [-6, 29, -1 + j * 2.6], 1.24, 1.24, 1, front, 10)
    b.tube(trim, [-6, 29, -1 + j * 2.6], 0.74, 0.74, 1.2, front, 10)
    for (const k of [0, 0.59]) {
      strut(b, steel, [-6, 29.8 + k, -1 + 2 * j], [12, 19 + k, -1 + j * 1.5], 0.19)
      strut(b, steel, [-6, 30 + k, -1 + 2 * j], [-18, 14 + k, -1 + j * 1.5], 0.21)
    }
  }
  b.box(iron, [-18, 11.8, -1], [7, 6.6, 6.4])
  for (let i = 0; i < 4; i++) b.box(i === 0 ? trim : steel, [-18, 9.3 + i * 1.55, -1], [7.26, 1.16, 6.71])
  b.at([-20, 12.8, -1], [0, 0, -1.42], () => tower(b, 0, 0, 0, 3.25, 3.6, 32.5, 10, trim))
  const radius = 8.3 + rng() * 0.95
  b.tube(black, [12, 17.8, 1], 2, 2, 7, front, 10)
  const wheel = driven(base, [12, 17.8, 3.9], (w) => {
    w.tube(iron, [0, 0, 0], 2.9, 2.9, 3.8, front, 12)
    w.tube(trim, [0, 0, 0], 2.1, 2.1, 4.2, front, 12)
    w.tube(steel, [0, 0, 0], 1.25, 1.25, 4.65, front, 8)
    for (const s of both) {
      w.ring(iron, [0, 0, s * 1.22], radius, 0.7, undefined, 24)
      w.ring(trim, [0, 0, s * 1.81], radius, 0.28, undefined, 24)
    }
    for (let i = 0; i < 12; i++)
      w.at([0, 0, 0], [0, 0, (i * TAU) / 12], () => {
        for (const j of both) {
          strut(w, i % 2 ? trim : steel, [-1, 1.4, j * 1.2], [1, radius, j * 1.2], 0.54)
          strut(w, iron, [1, 1.4, j * 1.2], [-1, radius, j * 1.2], 0.3)
        }
        w.box(iron, [0.14, radius + 0.78, 0], [2.6, 1.64, 3.95], [0, 0, -0.34])
        w.box(bronze, [-0.8, radius + 1.47, 0], [0.54, 1.26, 4.09], [0, 0, 0.14])
        w.box(silver, [-0.94, radius + 2.18, 0], [1, 0.48, 4.12])
        w.box(trim, [0, radius + 0.67, 2.02], [1.96, 0.88, 0.15], [0, 0, -0.34])
      })
  })
  return (t) => {
    wheel.rotation.z = t * 0.38
  }
}

// Sunlight concentrator: each hexagonal tile is a different mirror,
// carried on a thin truss. A pick-off assembly sits at the focal point.
function concentrator({ b, base, trim, rng }) {
  footing(b, 0, 0, 20, 13)
  b.tube(black, [0, 2, 0], 7.4, 8.7, 2, undefined, 16)
  b.tube(trim, [0, 3.6, 0], 7.3, 7.4, 1, undefined, 16)
  for (const i of both) {
    const x = 9 * i
    strut(b, steel, [i * 4, 2, -2], [x, 18, -1], 2.55)
    strut(b, ivory, [i * 6, 2, 4], [x, 18, -1], 1.82)
    strut(b, trim, [i * 5, 3, 6], [x, 13, 1], 0.61)
    b.tube(iron, [x, 18, -1], 2.23, 2.23, 3.97, across, 10)
  }
  walk(b, 0, 5.35, 0, 21, 8.5)
  cab(b, 0, 7.4, 3, 6.8, 3.62, 4)
  antenna(b, 9.6, 5, 4, 4.2)
  const hub = driven(base, [0, 20, -1], (m) => {
    m.tube(iron, [0, 0, -1.4], 2.5, 2.5, 23, across, 12)
    m.tube(black, [0, 0, -1.4], 2.02, 2.02, 23.4, across, 12)
    m.tube(trim, [0, 0, -1.4], 1.45, 1.45, 23.8, across, 12)
    m.ring(steel, [0, 0, 0.7], 13, 0.57, undefined, 18)
    m.ring(iron, [0, 0, 0.1], 8.6, 0.55, undefined, 18)
    const palette = [0xf7d578, 0xd89832, 0xffde8d, 0xe5b95b, 0xba781d, 0xc98522]
    for (let i = -3; i <= 3; i++)
      for (let j = -3; j <= 3; j++) {
        if (abs(i + j) > 3 || (!i && !j)) continue
        const x = (i + 0.5 * j) * 4.6,
          y = j * 3.984,
          z = (x * x + y * y) * 0.009
        const col = palette[Math.floor(rng() * palette.length)]
        m.at([x, y, z], [y * 0.017, -x * 0.017, 0], () => {
          m.tube(black, [0, 0, -0.36], 2.6, 2.6, 0.84, front, 6)
          m.tube(col, [0, 0, 0.12], 2.46, 2.46, 0.15, front, 6, 0.11)
          m.box(0xffefb5, [0, 2.09, 0.245], [1.07, 0.1, 0.12], [0, 0, -0.51], 0, -1)
        })
      }
    for (let i = 0; i < 6; i++) {
      const a = (i * TAU) / 6
      strut(m, steel, [0, 0, -2.6], [13 * cos(a), 13 * sin(a), 0.35], 0.59)
      strut(m, black, [12 * cos(a), 12 * sin(a), 2], [cos(a), sin(a), 12], 0.29)
    }
    m.tube(iron, [0, 0, 12], 2.1, 1.7, 2.43, front, 8)
    m.tube(silver, [0, 0, 13.42], 1.68, 1.77, 0.56, front, 8)
    m.tube(black, [0, 0, 13.87], 1.22, 1.23, 0.55, front, 8)
    m.tube(ice, [0, 0, 14.22], 0.7, 0.7, 0.21, front, 8, -1)
  })
  const phase = rng() * TAU
  return (t) => {
    hub.rotation.x = -0.45 + 0.12 * sin(t * 0.44 + phase)
  }
}

// The original crew wheel broke at a transfer joint. The hub and one
// third of the outer hull sit half buried below the surviving pressure pods.
function wreck({ b, base, trim, rng }) {
  const pod = [0x908476, steel, silver, 0x676461, 0x64626b, ivory]
  const rust = 0x743920
  const rim = 16
  b.at([0, 13, 0], [0.36, 0, 0.27], () => {
    b.tube(black, [0, 0, 0], 4.65, 4.65, 13, front, 10)
    b.tube(steel, [0, 0, 0], 4.22, 4.4, 13.6, front, 10)
    b.tube(trim, [0, 0, 0], 3.72, 4, 14.2, front, 10)
    b.tube(black, [0, 0, 0], 3.13, 3.15, 15.5, front, 10)
    b.ring(bronze, [0, 0, 7.7], 2.72, 0.27, undefined, 10)
    for (let i = 0; i < 24; i++) {
      if (i >= 2 && i < 7) continue
      b.at([0, 0, 0], [0, 0, (TAU * i) / 24], () => {
        const broken = i === 1 || i === 7,
          hx = broken ? rust : pod[Math.floor(rng() * pod.length)]
        if (i % 4 === 0) {
          for (const j of both) strut(b, bronze, [0, 2.3, j * 3.3], [0, rim, j * 2], 1.15)
          b.at([0, 2, 0], [0, 0, 0.02], () => tower(b, 0, 0, 0, 2.2, 4.8, rim - 3, 4, steel))
          b.box(trim, [0, 9, 2.7], [2.6, 6, 0.7])
        }
        if (broken) {
          for (let k = 0; k < 9; k++) {
            const len = 2.7 + rng() * 4.6
            b.box(
              k % 2 ? steel : rust,
              [i === 1 ? -len * 0.5 : len * 0.5, 14 + rng() * 3, rng() * 5 - 2.5],
              [len, 0.36, 0.45],
              [rng() * 0.4, rng() * 0.65 - 0.3, rng() * 0.64 - 0.4]
            )
          }
        }
        b.box(iron, [0, rim - 0.27, 0], [4.25, 3.7, 5.5])
        b.box(hx, [0, rim, 0], [3.92, 4.13, 5.83])
        b.box(steel, [0, rim + 1.86, 0], [3.82, 0.9, 6.52])
        b.box(broken ? rust : i % 4 === 0 ? trim : ivory, [0, rim + 0.21, 3.12], [3.84, 1.42, 0.64])
        b.box(black, [0, rim + 0.21, 3.54], [3.3, 0.82, 0.27])
        for (let j = -1; j <= 1; j++) {
          const tone = rng() > 0.34 ? black : orange
          light(b, tone, [j * 1.05, rim + 0.21, 3.71], [0.58, 0.42, 0.13])
          b.box(bronze, [0, rim - 0.86, j * 2.1], [4.1, 0.75, 0.57])
        }
      })
    }
  })
  // Wreckage in the impact trench.
  for (let i = 0; i < 19; i++) {
    const x = rng() * 26 - 13,
      z = rng() * 10 + 4,
      y = rng() * 1.6 - 4
    b.box(pod[i % 6], [x, y, z], [2 + rng() * 3, 7 + rng() * 5, 3], [rng() * 0.75, rng() * 2, rng() - 0.5])
  }
  for (let j = 0; j < 6; j++) {
    b.box(steel, [-13.3, 1, 4], [1.6, 3, 1.7], [rng(), j, rng()])
  }
  b.tube(black, [-13, 4, 4], 0.64, 0.64, 12, undefined, 6)
  const beacon = driven(base, [-13, 10, 4], (m) =>
    m.ball(red, [0, 0, 0], [0.51, 0.48, 0.51], undefined, -1, 7)
  )
  return (t) => {
    beacon.visible = t % 2.3 < 0.24 || (t % 2.3 > 0.4 && t % 2.3 < 0.68)
  }
}

// Pressure plant with a pair of high vacuum relief jets. Water crystals
// expand into hollow fans as they leave the two nozzles.
function separator({ b, base, trim, rng, hot }) {
  const heads = []
  for (let i = 0; i < 2; i++) {
    const x = i ? 9 : -8,
      z = i ? -4 : 3,
      h = (i ? 15 : 21) + rng() * 3
    footing(b, x, z, 13, 13)
    b.tube(iron, [x, 2.4, z], 5.2, 6.42, 3.8, undefined, 12)
    b.tube(silver, [x, 3.9 + h * 0.5, z], 4.4, 4.4, h, undefined, 16, 0.24)
    for (let j = 0; j < 7; j++) {
      b.tube(
        j === 1 || j === 5 ? trim : steel,
        [x, 4 + (h * j) / 7, z],
        4.54,
        4.54,
        j === 1 || j === 5 ? 1.6 : 0.44,
        undefined,
        16
      )
    }
    for (let j = 0; j < 8; j++) {
      const a = (j * TAU) / 8
      b.tube(
        j % 2 ? iron : bronze,
        [x + 4.6 * sin(a), h * 0.5 + 3, z + 4.6 * cos(a)],
        0.27,
        0.31,
        h + 3,
        undefined,
        6
      )
    }
    b.tube(iron, [x, h + 3.5, z], 4.95, 4.95, 1.5, undefined, 16)
    b.tube(ivory, [x, h + 5.3, z], 2.4, 4.71, 2.4, undefined, 16)
    b.tube(iron, [x, h + 7, z], 2.1, 2.1, 1.7, undefined, 12)
    b.tube(hot ? 0xffac45 : ice, [x, h + 7.95, z], 1.75, 1.75, 0.59, undefined, 12, -1)
    walk(b, x, h + 3, z, 10, 10)
    heads.push([x, h + 8, z])
  }
  footing(b, 0, 0, 6, 6)
  tower(b, 0, 0, 0, 4.3, 4.3, 29, 8, trim)
  walk(b, 0.5, 14, 0, 18, 3.5)
  b.tube(steel, [1, 14, 0], 1.3, 1.3, 18.5, across, 8)
  antenna(b, 0, 28, 0, 7)
  // Raised operations deck with a recessed loading bay under the windows.
  b.box(iron, [1, -5, 5], [9.8, 15, 6.3])
  for (const x of [-2.3, 4.3]) {
    b.box(trim, [x, 0.5, 8.2], [1.1, 4, 0.42])
    light(b, warm, [x, 2, 8.45], [0.7, 0.22, 0.14])
  }
  b.box(black, [1, 0.2, 8.2], [4.9, 4, 0.25])
  for (let i = 0; i < 6; i++) b.box(steel, [1, 0.15 + i * 0.35, 8.35], [4.5, 0.18, 0.2])
  cab(b, 1, 6, 5, 10, 7, 6.45)
  for (const x of [-1.45, 3.45]) {
    b.box(iron, [x, 4.05, 8.27], [4.2, 1.32, 0.2])
    for (let i = 0; i < 3; i++) b.box(steel, [x, 3.62 + i * 0.39, 8.4], [3.98, 0.16, 0.14])
  }
  const pos = [],
    speed = [],
    pop = new T.BufferGeometry()
  for (const p of heads)
    for (let i = 0; i < 146; i++) {
      pos.push(...p)
      const a = rng() * TAU,
        d = 0.22 + rng() * 0.31
      speed.push(sin(a) * d, cos(a) * d, rng(), 0.36 + rng() * 0.45)
    }
  pop.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  pop.setAttribute('jet', new T.Float32BufferAttribute(speed, 4))
  pop.boundingSphere = new T.Sphere(new T.Vector3(0, 39, 0), 35)
  const clock = { value: 0 }
  const m = new T.ShaderMaterial({
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    uniforms: { time: clock, tone: { value: new T.Color(hot ? 0xff771a : 0x7dccff) } },
    vertexShader: `attribute vec4 jet;
      uniform float time;
      varying float strength;
      void main(){
        float t=fract(time*jet.w+jet.z);
        vec3 p=position+vec3(jet.x*(1.+t*16.),t*(27.-6.*t),jet.y*(1.+t*16.));
        vec4 v=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*v;
        gl_PointSize=clamp((790.+2350.*t)/max(1.,-v.z),1.,58.);
        strength=(1.-t)*smoothstep(0.,.06,t)*.42*(1.-smoothstep(135.,295.,-v.z));
      }`,
    fragmentShader: `uniform vec3 tone;
      varying float strength;
      void main(){
        vec2 q=2.*gl_PointCoord-1.;
        float a=max(0.,1.-dot(q,q));
        gl_FragColor=vec4(tone,a*a*strength);
      }`,
  })
  const plume = new T.Points(pop, m)
  plume.name = 'Vent crystals'
  base.add(plume)
  return (t) => {
    clock.value = t
  }
}

export function buildSight(scene, c, accent, site) {
  const { x, y, z, yaw, kind } = site
  const rng = random(c.data.seed ^ 0xdad01),
    base = group(scene, x, y, z)
  base.rotation.y = yaw
  const title = ['Bucket wheel', 'Solar concentrator', 'Pressure plant', 'Broken habitat'][kind]
  const b = new Batch(),
    hot = c.surface === 0
  const trim = [orange, brass, hot ? ivory : orange, accent][kind]
  const animate = [excavator, concentrator, separator, wreck][kind]
  scene.userData.sight = site
  scene.userData.animateSight = animate({ b, base, trim, rng, hot })
  // Ice dust, rust staining and darkened lower faces.
  for (let j = 0; j < b.rgb.length; j += 3) {
    const u = b.xyz[j],
      v = b.xyz[j + 1],
      w = b.xyz[j + 2]
    const stain = clamp((6 - v) * 0.13) * (0.76 + 0.23 * sin(u * 1.7 + w + v))
    const grade = 0.967 + 0.033 * cos(0.34 * u + 1.37 * v + w * 0.3)
    for (let i = 0; i < 3; i++)
      b.rgb[j + i] = lerp(
        b.rgb[j + i] * grade,
        hot ? [0.17, 0.065, 0.033][i] : [0.07, 0.084, 0.105][i],
        stain
      )
  }
  const piece = b.finish(base)
  piece.name = title
}
