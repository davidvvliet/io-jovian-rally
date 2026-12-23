// Europa's road: bare ice, and one lane of red salt that winds through it. Pure numbers.
//   salt(course)          adds to course.road: grip(s,side,t), slick(s,side,t), skin(...) for feel(), salt(s) middle of the lane, salted(s) half its width
// Red grips, blue is fast. The lane is one unbroken ribbon, laid as straight as it can be: whoever stays on it gets round without a slide. But it never goes to the
// inside of a bend, and it passes beside every ramp. The short way, the ramps and the higher speed on the straights are on the ice.
import { clamp, lerp } from './mesh.js'
const ease = (x) => {
  x = clamp(x)
  return x * x * (3 - 2 * x)
}
export const LANE = { map: null } // [middle, half width, 0, 0] for every node of the road, for the shader of the road
export const GRIT = 1.1 // the crust of salt bites harder than a plain road
export const ROLL = 0.055 // bare ice rolls easily: this share more top speed
// Middle of the lane every 10 m, worked out by smooth.mjs: the least curvature that keeps within 2 m of the middle on the inside of a bend and passes the ramps
const WAY = [
  5.2, 6.1, 6.3, 6, 5.2, 3.9, 2.3, 0.5, -1.3, -2.7, -3.4, -3.3, -2.6, -1.6, -0.4, 0.4, 0.5, -0.3, -1.9, -3.6,
  -4.6, -4.6, -4.1, -3.4, -2.7, -2.1, -2, -2.2, -2.7, -3.1, -3.2, -3.1, -2.5, -1.6, -0.3, 1, 2.3, 3.1, 3.4,
  3.2, 2.8, 2.1, 1.2, 0.3, -0.7, -1.8, -2.7, -3.2, -3.4, -3.4, -3.4, -3.5, -3.6, -3.4, -2.7, -1.6, -0.1, 1.5,
  2.8, 3.4, 3.3, 3, 2.7, 2.8, 3.2, 3.4, 3.1, 2.2, 0.7, -0.8, -2, -2.5, -2.5, -1.9, -0.7, 0.7, 2.2, 3.3, 3.7,
  3.4, 2.4, 1, -0.6, -2, -3, -3.4, -3.3, -2.9, -2.6, -2.3, -2, -1.5, -0.5, 0.9, 2.3, 3.6, 4.3, 4.5, 4.2, 3.6,
  3, 2.8, 3, 3.4, 3.6, 3.5, 3.3, 3.3, 3.4, 3.4, 3.1, 2.4, 1.5, 1, 1.2, 1.9, 2.8, 3.4, 3.1, 2, 0.5, -1, -2.1,
  -2.8, -3.2, -3.4, -3.7, -4, -4.1, -4.1, -3.7, -3, -1.9, -0.5, 1, 2.5, 3.5, 4.1, 4.3, 4, 3.3, 2.4, 1.1, -0.3,
  -1.7, -2.7, -3.2, -3.1, -3.3, -4.2, -4.8, -4.7, -4, -2.9, -1.6, -0.3, 0.5, 0.7, 0.4, 0.1, 0.2, 0.7, 1.6,
  2.4, 2.9, 3.1, 3.2, 3.3, 3.4, 3, 1.8, 0.1, -1.7, -3, -3.4, -2.7, -0.9, 1.4, 3.6,
]
export const ICE = 0.46,
  WIDE = 3.1,
  EDGE = 1 // grip of bare ice; half the lane; metres over which one turns into the other, to each side
const YARD = [62, 1762] // the grid and the way to the line are salted from edge to edge: [until, from]
export const LANDS = [
  [240, 335],
  [374, 440],
  [612, 770],
  [1066, 1150],
  [1526, 1628],
] // and so is the ground where karts come down behind a ramp (land.mjs): on bare ice nobody would catch a landing at 42 m/s. Before the crack (770) brine has come up as well, and so it has where the geyser throws a kart back (1526)
// The ramps belong to the bold way: over the ice, off the ramp, down in the middle of the bend. The lane passes beside each of them.
export const RAMPS = [
  [2.2, -4.7],
  [3, -3.9],
] // for every ramp: where it stands, and where the lane passes it
export function salt(course) {
  course.jumps.forEach((j, i) => {
    if (RAMPS[i]) j.x = RAMPS[i][0]
  })
  const road = course.road,
    N = course.count,
    h = course.size,
    L = course.len,
    f = () => new Float32Array(N)
  const C = f(),
    W = f(),
    M = WAY.length,
    k = (i) => WAY[(i + M) % M]
  for (let i = 0; i < N; i++) {
    const s = i * h,
      g = (i * M) / N,
      j = Math.floor(g),
      u = g - j,
      [p, q, m, n] = [k(j - 1), k(j), k(j + 1), k(j + 2)]
    C[i] = q + 0.5 * u * (m - p + u * (2 * p - 5 * q + 4 * m - n + u * (3 * (q - m) + n - p)))
    W[i] =
      WIDE +
      16 *
        Math.max(
          ease((YARD[0] - s) / 26),
          ease((s - YARD[1]) / 20),
          ...LANDS.map(([a, b]) => ease((s - a + 22) / 22) * ease((b + 30 - s) / 30))
        )
  }
  LANE.map = new Float32Array(N * 4)
  for (let i = 0; i < N; i++) {
    LANE.map[i * 4] = C[i]
    LANE.map[i * 4 + 1] = W[i]
  }
  const on = (s, side) => {
    const c = road.mix(C, s),
      w = road.mix(W, s)
    return ease((w + EDGE - Math.abs(side - c)) / (2 * EDGE))
  }
  road.bends = [170, 262, 350, 470, 625, 860, 960, 1130, 1300, 1465, 1625] // where a rival makes up his mind again
  road.salt = (s) => road.mix(C, s)
  road.salted = (s) => road.mix(W, s)
  road.grip = (s, side) => {
    if (course.sunk && course.sunk.under(s)) return 0.9
    if (Math.abs(side) > road.half(s) + 0.2) return 0.8 // broken ice and paved run-off beside the road
    return lerp(ICE, GRIT, on(s, side))
  }
  road.slick = (s, side) => clamp((1 - road.grip(s, side)) / (1 - ICE))
  road.skin = (f, s, side) => {
    if (f.ice > 0 && Math.abs(side) <= road.half(s) + 0.2 && !(course.sunk && course.sunk.under(s)))
      f.pace = 1 + ROLL * f.ice
  }
}
