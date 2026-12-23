// Gates of rock and ice: what grew there and has a lane between its feet, so that one sees 3 s ahead where it goes. Drawn into the scenery's own mesh (ice.js), no draw call of their own.
//   rockGates(env)      env from ice.js. Landmarks that serve as gates stand in PLAN (landmarks.js) with on:[lane, metre, ...]
import { clamp, lerp } from './mesh.js'
const { sin, cos, PI, abs } = Math,
  hash = (n) => {
    const x = sin(n * 127.1 + 31.7) * 43758.5453
    return x - Math.floor(x)
  }
// Beds of the arch by height, every 2.6 m another one
const BEDS = [0x6d6570, 0x8d8178, 0x5c5662, 0xa89a88, 0x77706f, 0x958c88, 0xc9bda8]
// A natural arch over lane r at metre u: W metres from the middle to the middle of each foot, H high, a thick foot and a thin crown
function arch(env, r, u, { W = 13, H = 21, foot = 5.4, crown = 2.9, turn = 0, seed = 1 }) {
  const o = {},
    N = 20,
    S = 9,
    m = r.point(u, 0, {}),
    a = m.a + turn,
    F = [sin(a), -cos(a)],
    X = [cos(a), sin(a)]
  let last = null
  for (let i = 0; i <= N; i++) {
    const t = (i / N) * PI,
      q = -cos(t) * W * (1 + 0.05 * sin(t * 3 + seed)),
      x = m.x + X[0] * q,
      z = m.z + X[1] * q,
      up = sin(t) ** 0.72
    const y = lerp(env.ground(x, z) - 3.5, m.y + H, up),
      k = lerp(foot, crown, up ** 0.7) * (0.88 + 0.24 * hash(i + seed * 17)),
      row = []
    // Its cross section stands square to the arch: out along the arch's own normal and along the lane
    const n = [-cos(t) * (1 - up * 0.35), sin(t)],
      l = Math.hypot(...n) || 1
    for (let j = 0; j < S; j++) {
      const b = (j / S) * 2 * PI,
        s = k * (0.84 + 0.3 * hash(i * 7 + j * 3 + seed)),
        d = cos(b) * s,
        e = sin(b) * s * 1.15
      const px = x + ((X[0] * n[0]) / l) * d + F[0] * e,
        pz = z + ((X[1] * n[0]) / l) * d + F[1] * e,
        py = y + (n[1] / l) * d
      row.push([
        px,
        py,
        pz,
        BEDS[((Math.floor(py / 2.6) % BEDS.length) + BEDS.length) % BEDS.length],
        0.8 + 0.35 * hash(j + i * 5) + (n[1] * d > 1 ? 0.35 : 0),
      ])
    }
    if (last) env.rock.join(last, row)
    last = row
  }
}
// A knob: a tower of bright frost that the dust left standing. Leans to one side at its top. q beside the middle of lane r
function knob(env, r, u, q, { R = 3.6, H = 18, lean = 0, seed = 1 }) {
  const m = r.point(u, q, {}),
    X = [cos(m.a), sin(m.a)],
    base = env.ground(m.x, m.z)
  let last = null
  for (const [s, h, c, light] of [
    [1.15, -0.12, 0x6a5f66, 0.7],
    [0.94, 0.1, 0x8b8482, 0.9],
    [0.86, 0.3, 0xa9a6a6, 1],
    [0.66, 0.34, 0xc9ccd0, 1],
    [0.6, 0.62, 0xe5ecf4, 1.05],
    [0.42, 0.68, 0xeef3fa, 1.1],
    [0.34, 0.92, 0xf6f8fc, 1.15],
    [0.03, 1, 0xffffff, 1.2],
  ]) {
    const row = Array.from({ length: 7 }, (_, l) => {
      const a = (-l * 2 * PI) / 7 + seed,
        d = R * s * (0.82 + 0.3 * hash(l + seed * 9 + h * 3)),
        off = lean * h * h
      return [
        m.x + sin(a) * d + X[0] * off,
        base + H * h + (h > 0.05 && h < 0.99 ? 1.1 * (hash(l * 3 + seed + h * 7) - 0.5) : 0),
        m.z + cos(a) * d + X[1] * off,
        c,
        light,
      ]
    })
    if (last) env.rock.join(last, row)
    last = row
  }
}
export function rockGates(env) {
  const R = (id) => env.course.road.routes?.list.find((r) => r.id === id)
  if (env.id === 3) {
    const dish = R('dish'),
      knobs = R('knobs')
    if (dish) arch(env, dish, 268, { W: 14.5, H: 23, foot: 5.8, crown: 3.3, seed: 3 })
    if (knobs) {
      for (const g of [-1, 1])
        knob(env, knobs, 47, g * 9.6, { R: 4.2, H: g < 0 ? 23 : 20, lean: -g * 5.6, seed: g + 3 })
      knob(env, knobs, 61, 8.6, { R: 3.4, H: 13, lean: -1.5, seed: 6 })
      knob(env, knobs, 72, -8.6, { R: 3.6, H: 15, lean: 1.5, seed: 8 })
    }
  }
}
