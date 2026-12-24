// Rival drivers, race order and lap logic. Pure simulation: no rendering, no
// allocation after construction, deterministic for a seed and the player's motion.
//
//   const rivals=new Rivals(course,seed,{level:'medium'}) // or 'easy', 'hard', 'expert', 0..3
//   place the player at grid(course,5)                    // s -20, side 2.7
//   every 1/60 s: rivals.step(1/60,player)                // counts 3 s down, then races
//   rivals.go()                                           // or end the countdown yourself
//
// options   count 5, laps 2, countdown 3 (s, Infinity waits for go()), slot (the player's,
//           default count), drivers DRIVERS, tune {overrides for TUNE,
//           for example {gravityScale:3.5}}
// player    {s,side,x,y,z,speed}. Rivals see and avoid it. Contact with it is the main loop's.
// .cars     stable objects, same conventions as the player:
//   s       continuous metres: negative on the grid, first lap ends at course.len
//   side    metres right of centre; x y z world position, y = course.at(s,side).y + air,
//           plus the ramp underneath while climbing one
//   a       heading, 0 = -Z, clockwise from above as in Course. Includes the slide angle
//   speed   m/s; vx vy vz velocity; lap from 1, held at the last; boost seconds left
//   air     height above the road, 0 with wheels down; steer -1..1, right positive
//   drift   0, or the signed share of full slide, + in a right-hander
//   hit     1 on a hard knock or landing, fading; place from 1; finished, time, bestLap
//   Write side, x, z, speed, vx or vz from outside to bump one. The next step absorbs it.
// .me       the same record for the player: lap, place, finished, time, bestLap
// .wrongWay true after about a second of travelling backwards
// .clock    race time, negative in the countdown
// .order(player) leader first, reused array holding cars and the player object
// .results() rows for the finish screen. .reset() replays the same race
import { angle, wrap } from './course.js'
import { GUIDE_ANGLE } from './roads.js'
import { SPLITS, planSide } from './tide.js'
import { Hits, rail, reach, sway } from './contact.js'
import { Ride } from './ride.js'
import { fly, aloft, aim, choose } from './flight.js'
import { BOOST, SLIDE, burn, stage } from './slide.js'
import { FIRE, LEE, fit, fill, front, heat, dose, shade } from './fire.js'
const NONE = [],
  SKY = { in: 0, k: 0 },
  SKIES = [0, 0.1, 0.2, 0.3] // how much more often a level goes under a roof when a wave will be there with him
import { CARRY, ENGINE, GRIP, fade, grip, holds, settle } from './tyres.js'
import { clamp, lerp, random, TAU } from './mesh.js'
import { EARLY } from './shelf.js'
import { wedge } from './meteor.js'
import { FLOOR, FUNNEL } from './eruption.js'
import { SLOT } from './kit.js'
import { across, jets, LANE as FLOORS, laneOf } from './routes.js'
import { BOTCH, TASTE, waysOf } from './ways.js'
const slipped = (d, own) => (Math.abs(d - own) > 3 && Math.abs(d - own) < 45 ? d - own : 0) // the same on one and the same road: far inside a bend the nearest metre jumps
const renamed = (d, own, far = 35) => (Math.abs(d - own) > 1 && Math.abs(d - own) < far ? d - own : 0) // metres of the lap that a change of road gave him, beyond what he drove

// Numbers shared with the player's kart mirror src/physics.js. Metres, seconds, radians.
// After a change there: update these, then run lab/rivals/field.mjs and retune LEVELS.
export const TUNE = {
  top: 38,
  accel: 17,
  brake: 28, // thrust falls off with the square of speed
  boostTop: BOOST.top,
  boostAccel: ENGINE.boost,
  bleed: 1.22, // bleed: share of overspeed lost per second
  padTime: BOOST.strip,
  padHalf: 2.1,
  padLong: 2.6, // boost seconds, half width and half length
  rampHalf: 4.18,
  rampLong: 7,
  rampAngle: 0.15,
  rampAt: -7, // rampAt: the foot, from jump.s. The lip is at 0
  ringTime: BOOST.gate,
  ringHalf: 3.46,
  ringLow: 0.55,
  ringHigh: 6.65, // air height that counts
  cells: 5,
  cellTime: 1.03,
  cellCarry: 0.65,
  cellHalf: 1.9, // five are banked until fired; carry: boost still running
  launchTime: 0.78,
  trickTime: 0.42,
  trickCarry: 0.34,
  yaw: [1.78, 0.013, 0.39, 0.44],
  fade: [34, 12, 0.39, 0.24],
  airborne: 0.59, // see lateral()
  crest: [1.15, 0.43, 2.25], // load lost per g of a crest falling away, and where a kart lets go
  bite: 0.07,
  stiff: 9,
  slide: 2.7, // s to load a tyre; slip angle is side force / (this * speed)
  drag: 0.055,
  slideDrag: 0.093, // speed lost per unit of side force the rack makes, gripped and sliding
  driftIn: 14,
  driftOut: 7,
  charge: 0.96,
  arc: [0.042, 0.092], // side force to enter and leave a slide; charge as in physics.js
  turbo: [0.56, 0.33, 0.94, 0.57], // charge -> boost seconds, two stages
  spin: 4,
  yawLag: 0.07,
  gravityScale: 3.5, // times course.gravity: flights then fit the road
  shoulderGrip: 0.72,
  shoulderDrag: 0.74, // off the tarmac. Its width and the rail are in course.road
  long: 3.35,
  wide: 2.5,
  bounce: 0.2, // contact ellipse between two karts
  draftTop: 2.6,
  draftAccel: 3.5,
}
export const DRIVERS = [
  // line: precision. push: aggression. corner, top: pace shares. react: s. slip: mistakes per corner.
  // start, flair: chance of a perfect launch and of a trick, at full skill. hunt: how often they go after a leader.
  {
    name: 'Vex Marrow',
    line: 0.95,
    push: 0.55,
    corner: 1.0,
    top: 1.002,
    react: 0.12,
    slip: 0.03,
    start: 0.55,
    flair: 0.35,
    hunt: 1,
  }, // all-round
  {
    name: 'Ilse Rook',
    line: 0.9,
    push: 0.85,
    corner: 0.965,
    top: 1.006,
    react: 0.08,
    slip: 0.05,
    start: 0.65,
    flair: 0.6,
    hunt: 0.9,
  }, // fast in a straight line
  {
    name: 'Dorn Haka',
    line: 0.72,
    push: 1.0,
    corner: 0.97,
    top: 0.992,
    react: 0.2,
    slip: 0.08,
    start: 0.3,
    flair: 0.8,
    hunt: 0.75,
  }, // shoves, dives, errs
  {
    name: 'Sable Quill',
    line: 0.98,
    push: 0.25,
    corner: 1.03,
    top: 0.972,
    react: 0.17,
    slip: 0.01,
    start: 0.6,
    flair: 0.15,
    hunt: 0.6,
  }, // clean and quick in corners
  {
    name: 'Cass Orlov',
    line: 0.8,
    push: 0.7,
    corner: 1.01,
    top: 0.976,
    react: 0.03,
    slip: 0.07,
    start: 0.95,
    flair: 0.5,
    hunt: 0.6,
  }, // off the line first
  {
    name: 'Nadia Kest',
    line: 0.86,
    push: 0.4,
    corner: 0.95,
    top: 0.977,
    react: 0.26,
    slip: 0.04,
    start: 0.4,
    flair: 0.3,
    hunt: 0.4,
  },
  {
    name: 'Tarn Voss',
    line: 0.6,
    push: 0.9,
    corner: 0.96,
    top: 0.962,
    react: 0.05,
    slip: 0.1,
    start: 0.8,
    flair: 0.9,
    hunt: 0.5,
  },
]
// How hard a driver tries, 0 to 1. At 1 a rival drives by the player's own limits: same grip, top speed and boosts.
const corner = (x) => Math.min(1.1, 0.8 + 0.22 * x),
  topAt = (x) => Math.min(1, 0.8 + 0.2 * x),
  gainAt = (x) => clamp(0.35 + 0.65 * x, 0.2, 1) // shares of each
export const LEVELS = [
  // base: effort when level with the player. lo, hi: how far the catch-up may take it.
  // pull: effort per metre of gap. wait: extra per metre past 40 ahead of the player, chase: past 20 behind.
  // lead: metres the pack plans to be ahead of the player early on, and at the flag.
  // hunt: the most effort of the two who go after a leading player. push: what they add on the last lap.
  // ease: how fast they let up, per second, up to twice that when they are far ahead, so that one big mistake is not the end of a beginner's race.
  // grace: seconds of standing still they wait for. After that they drive their own race, wake: and this much harder, 12 s later.
  // skill: share of launches, tricks and banked boosts used well. slip: mistake rate.
  {
    name: 'easy',
    base: 0.1,
    lo: -1.5,
    hi: 0.55,
    pull: 0.009,
    wait: 0.006,
    chase: 0.005,
    lead: [-40, -140],
    hunt: 0.35,
    push: -0.1,
    ease: 0.04,
    grace: 8,
    wake: 0.6,
    skill: 0.35,
    slip: 2,
  },
  {
    name: 'medium',
    base: 0.43,
    lo: -0.9,
    hi: 0.94,
    pull: 0.0035,
    wait: 0.005,
    chase: 0,
    lead: [50, -140],
    hunt: 1.05,
    push: 0.04,
    ease: 0,
    grace: 4,
    wake: 0,
    skill: 0.65,
    slip: 1.3,
  },
  {
    name: 'hard',
    base: 0.65,
    lo: 0.62,
    hi: 1.05,
    pull: 0.003,
    wait: 0.001,
    chase: 0,
    lead: [50, 5],
    hunt: 1.07,
    push: 0.1,
    ease: 0,
    grace: 1e9,
    wake: 0,
    skill: 0.85,
    slip: 0.8,
  },
  {
    name: 'expert',
    base: 0.88,
    lo: 0.8,
    hi: 1.36,
    pull: 0.003,
    wait: 0,
    chase: 0,
    lead: [55, 30],
    hunt: 1.3,
    push: 0.25,
    ease: 0,
    grace: 1e9,
    wake: 0,
    skill: 1,
    slip: 0.5,
  },
]
const INSET = 1.9 // a driver aims no closer to the edge of the tarmac
// What the attitude jets of a flying kart can do, as in physics.js. On the ground tyres.js has the say
const lateral = (T, v, load, drift) => {
  const f = clamp((v - T.fade[0]) / T.fade[1])
  return (
    v *
    ((T.yaw[0] - T.yaw[1] * v + T.yaw[2] * drift) * (1 - T.fade[2] * f) + T.yaw[3] * (1 - T.fade[3] * f)) *
    (0.68 + 0.32 * load)
  )
}
export const loaded = (T, fall, v, G) => clamp(T.crest[0] - (T.crest[1] * fall * v * v) / (16 * G), 0.35, 1) // fall: see crests()
// How sharply the road falls away around each node, over 4 m fore and aft, and its slope there.
function crests(course) {
  const N = course.count,
    y = (i) => course.at(i * course.size, 0).y,
    F = new Float64Array(N),
    P = new Float64Array(N)
  for (let i = 0; i < N; i++) {
    const s = i * course.size,
      a = course.at(s - 4, 0).y,
      b = course.at(s + 4, 0).y
    F[i] = 2 * y(i) - a - b
    P[i] = (b - a) / 8
  }
  return { F, P }
}
const LANE = 3.45 // side by side spacing: a kart is 3.3 wide
// rate: change per second. The rest is extra effort: off the line, in one-lap races, and fading over the first half.
const BAND = { launch: 0.35, rate: 0.035, sprint: 0.07, early: 0.08 }
const PACE = 33 // m/s: what a second of standing still costs
// Skill moves, the numbers of moves.js: what a surge adds, how fast it fades, and what each move is worth. MOVED: share of the chances they take
const SURGE = { cap: 7, push: 22, fade: 0.7, small: 0.4, big: 0.8, land: 1.15, shot: 1.5, draft: 1 }
const MOVED = { easy: 0, medium: 0, hard: 0.45, expert: 0.7 }
// What the moves are worth to a player beyond that, as effort: over several laps, in a sprint. Only what they may do at most,
// those who are far ahead ease off as before. Rookie and Sport go by a player who knows no moves.
const LIFT = { easy: [0, 0], medium: [0.03, 0.03], hard: [0.18, 0.12], expert: [0.25, 0.21] }
// A duel, one rival: he starts at base and learns slowly how fast his opponent is, between lo and hi, to be about so many metres behind (back).
// day: he has good and bad days, up to so many metres either way, so that no course decides a duel beforehand.
// pull: effort per metre at once, learn: per metre and second, rate: the most it changes per second
const DUEL = {
  easy: { base: 0.45, lo: -0.5, hi: 0.75, back: 11 },
  medium: { base: 0.6, lo: 0, hi: 0.9, back: 5 },
  hard: { base: 0.75, lo: 0.4, hi: 1.05, back: -2 },
  expert: { base: 0.86, lo: 0.7, hi: 1.15, back: -4 },
  day: 24,
  pull: 0.012,
  learn: 0.002,
  rate: 0.07,
}
// On Rookie and Sport the last two rivals stay in reach of a player who keeps driving, however slowly.
// from: metres ahead of him at which they let up. pull: effort per metre beyond. lo: how far.
const COMPANY = { from: 25, pull: 0.02, lo: -1.2 }
const ROOM = 3.5 // m between the middles of two karts in the air
const SHOT = 0.13 // heading of the camera in Io's leap, as in view.js
// Hunting. end: metres before the flag in which a saved bank is spent. tow: how close behind to use the slipstream.
// place: only a player this far up is hunted. gap: metres kept behind until the last lap.
// keen: extra effort. pull: effort per metre. rate: change per second.
const HUNT = { place: 2, end: 420, tow: 26, gap: 6, keen: 0.24, pull: 0.012, rate: 0.09 }
const ROOKIE_TURN = 25 // m/s through the diversion, before the deck accelerates everyone
export const pull = (course, T) => (course.gravity ?? course.data?.gravity ?? 1.4) * T.gravityScale
const near = (d, len) => d - len * Math.round(d / len)
const toward = (a, b, r) => (a < b ? Math.min(b, a + r) : Math.max(b, a - r))

// Grid slot i, two wide: rows at -6, -13, -20 and on back.
export function grid(course, i) {
  const s = -6 - 7 * (i >> 1),
    side = i % 2 ? 2.7 : -2.7
  return { s, side, ...course.at(s, side) }
}

// ---------------------------------------------------------------- racing line
// Gauss-Seidel on bending energy (curvature squared) plus c times stretch, with
// the offset at each node boxed by lo and hi. A weight above 1 straightens flights.
export function relax(g, d, lo, hi, w, c, sweeps, from = 0, n = g.n) {
  const { X, Z, U, V, n: N, h } = g,
    px = g.px,
    pz = g.pz,
    W = g.W,
    e = c * h * h
  for (let i = 0; i < N; i++) {
    px[i] = X[i] + d[i] * U[i]
    pz[i] = Z[i] + d[i] * V[i]
  }
  for (let k = 0; k < sweeps; k++)
    for (let q = 0; q < n; q++) {
      // On the inside of a bend the nodes crowd together: without this a kink there would look cheap.
      if (!q && k % 20 === 0)
        for (let i = 0; i < N; i++) {
          const a = (i + N - 1) % N,
            b = (i + 1) % N
          W[i] = w[i] * clamp((2 * h) / Math.hypot(px[b] - px[a] + 2 * g.step, pz[b] - pz[a]), 0.7, 3) ** 3
        }
      const j = (from + (k & 1 ? n - 1 - q : q) + N) % N,
        a = (j + N - 1) % N,
        b = (j + 1) % N,
        aa = (j + N - 2) % N,
        bb = (j + 2) % N
      const wa = W[a],
        wj = W[j],
        wb = W[b]
      const f = (p) =>
        wa * (p[aa] - 2 * p[a] + p[j]) -
        2 * wj * (p[a] - 2 * p[j] + p[b]) +
        wb * (p[j] - 2 * p[b] + p[bb]) +
        e * (2 * p[j] - p[a] - p[b])
      const r = (f(px) * U[j] + f(pz) * V[j]) / (wa + 4 * wj + wb + 2 * e)
      d[j] = clamp(d[j] - 1.5 * r, lo[j], hi[j])
      px[j] = X[j] + d[j] * U[j]
      pz[j] = Z[j] + d[j] * V[j]
    }
}
function strip(course, n) {
  const f = () => new Float64Array(n),
    g = {
      n,
      h: course.len / n,
      step: (course.turn ?? 0) / n,
      X: f(),
      Z: f(),
      U: f(),
      V: f(),
      px: f(),
      pz: f(),
      W: f(),
    }
  for (let i = 0; i < n; i++) {
    const p = course.at(i * g.h)
    g.X[i] = p.x - i * g.step
    g.Z[i] = p.z
    g.U[i] = Math.cos(p.a)
    g.V[i] = Math.sin(p.a)
  }
  return g
}
const spread = (from, to) =>
  to.map((_, i) => {
    const f = (i * from.length) / to.length,
      j = Math.floor(f)
    return lerp(from[j], from[(j + 1) % from.length], f - j)
  })
const plans = new WeakMap() // by course object: seeded runs may share an id
// -> {lines:[fast, other], marks, split}. The other line takes the opposite choice at
// every ramp where that costs under a second, listed in split. Each line has per-node offset D, slope S, path
// curvature K, speed ceiling V and the curvature C of the corner that sets it.
export const lineFor = (course, tune) => racingLine(course, { ...TUNE, ...tune }) // as the race will ask for it, ahead of time
export function racingLine(course, T = TUNE) {
  const key = JSON.stringify(T),
    kept = plans.get(course)
  if (kept?.key === key) return kept
  const N = course.count,
    h = course.size,
    g = strip(course, N),
    G = pull(course, T)
  const node = (s) => Math.round(wrap(s, course.len) / h) % N
  const f = () => new Float64Array(N)
  const road = course.road,
    E = f().map((_, i) => road.half(i * h) - INSET),
    fork = road.island,
    fall = crests(course).F
  // Fastest a corner of curvature k can be taken, by bisection.
  const ceiling = (k, fall, on) => {
    // on: the ground there, without a time, so the road as it is on the first lap
    const ok = (v) => v * v * k < 0.95 * holds(v, loaded(T, fall, v, G), on.hold, 1, 0.7 * on.ice)
    if (ok(58)) return 70
    let a = 7,
      b = 58
    for (let i = 0; i < 11; i++) {
      const v = (a + b) / 2
      if (ok(v)) a = v
      else b = v
    }
    return a
  }
  const make = (d) => ({
    D: d,
    S: f(),
    K: f(),
    V: f(),
    C: f(),
    air: new Uint8Array(N),
    gift: f(),
    F: f(),
    time: 0,
  })

  // Curvature, then the ceiling: corner grip, and brakes working backwards from each corner.
  function profile(L, marks) {
    const { D, S, K, V, C, F, air, gift } = L,
      ds = g.px
    air.fill(0)
    gift.fill(0)
    for (const m of marks) {
      if (m.pad && Math.abs(D[m.i] - m.x) < T.padHalf - 0.3) gift[m.i] = T.padTime
      if (m.take) {
        for (let k = 0; k < m.n; k++) air[(m.i + k + 1) % N] = 1
        gift[(m.i + Math.round((T.rampLong + 17) / h)) % N] = T.ringTime
      }
    }
    const X = (i) => g.X[i] + D[i] * g.U[i],
      Z = (i) => g.Z[i] + D[i] * g.V[i],
      raw = g.pz
    for (let i = 0; i < N; i++) {
      const a = (i + N - 1) % N,
        b = (i + 1) % N,
        x = X(i),
        z = Z(i)
      const ux = x - X(a) + g.step,
        uz = z - Z(a),
        vx = X(b) - x + g.step,
        vz = Z(b) - z,
        p = Math.hypot(ux, uz),
        q = Math.hypot(vx, vz)
      raw[i] = (2 * Math.asin(clamp((ux * vz - uz * vx) / (p * q), -1, 1))) / (p + q)
      S[i] = (D[b] - D[a]) / (2 * h)
    }
    for (let i = 0; i < N; i++) K[i] = (raw[(i + N - 1) % N] + 2 * raw[i] + raw[(i + 1) % N]) / 4
    for (let i = 0; i < N; i++) {
      ds[i] = Math.hypot(X((i + 1) % N) - X(i) + g.step, Z((i + 1) % N) - Z(i))
    }
    for (let i = 0; i < N; i++) {
      V[i] = air[i]
        ? Math.min(70, Math.sqrt(24 / (Math.abs(K[i]) + 1e-5)))
        : ceiling(Math.abs(K[i]), fall[i], road.feel(i * h, D[i]))
      C[i] = K[i]
    }
    for (let k = 2 * N; k--;) {
      // Whoever corners cannot brake as hard. A good driver still brakes a little on the way in
      const i = k % N,
        j = (i + 1) % N,
        u = clamp((V[j] ** 2 * Math.abs(K[j])) / holds(V[j], 1, 1, 1)),
        v = Math.sqrt(V[j] ** 2 + (air[i] ? 0 : 2 * 0.72 * T.brake * (1 - 0.7 * u * u) * ds[i]))
      if (v < V[i]) {
        V[i] = v
        C[i] = C[j]
      }
    }
    // Drive it from a flying start to price the line, boosts included.
    let v = 30,
      boost = 0,
      t = 0
    for (let k = 0; k < 2 * N; k++) {
      const i = k % N,
        top = boost > 0 ? T.boostTop : T.top
      F[i] = v
      if (gift[i]) boost = gift[i]
      const a = air[i]
        ? boost > 0
          ? 0.61 * T.boostAccel * fade(v, top)
          : 0
        : (v < top
            ? (T.accel + (boost > 0 ? T.boostAccel : 0)) * fade(v, top)
            : -T.bleed * (v - top) - 0.08 * Math.abs(K[i]) * v * v) -
          T.shoulderDrag * road.rub(i * h, D[i]) * v
      const dt = ds[i] / v
      if (k >= N) t += dt
      boost -= dt
      v = Math.min(Math.sqrt(Math.max(25, v * v + 2 * a * ds[i])), V[(i + 1) % N])
    }
    return (L.time = t)
  }
  // How many nodes a launch at speed v covers before the road comes back up.
  function flight(j, v) {
    let s = j.s + T.rampAt + T.rampLong,
      y = course.at(s, j.x).y + T.rampLong * T.rampAngle
    const G = pull(course, T) * (course.weight?.(v * Math.sin(course.at(s).a)) ?? 1)
    let vy =
      Math.max(3, v * T.rampAngle) +
      clamp(((course.at(s + 2, j.x).y - course.at(s, j.x).y) / 2) * v, -2.1, 2.1)
    for (let t = 0; t < 6; t += 1 / 60) {
      s += v / 60
      vy -= G / 60
      y += vy / 60
      if (y < course.at(s, j.x).y) break
    }
    return Math.ceil((s - j.s) / h)
  }
  const w = f().fill(1),
    lo = E.map((e) => -e),
    hi = E.slice()
  let base,
    best = Infinity
  for (const c of [0, 1e-4, 4e-4]) {
    // a little stretch often beats pure curvature
    let d
    for (const q of [6, 2, 1]) {
      const m = q === 1 ? g : strip(course, Math.round(N / q)),
        one = new Float64Array(m.n).fill(1)
      d = d ? spread(d, new Float64Array(m.n)) : new Float64Array(m.n)
      const e = one.map((_, i) => road.half(i * m.h) - INSET)
      relax(
        m,
        d,
        e.map((x) => -x),
        e,
        one,
        c,
        q === 1 ? 120 : 400
      )
    }
    const L = make(d)
    profile(L, [])
    if (L.time < best) {
      best = L.time
      base = L
      base.c = c
    }
  }
  // Price every jump (over, left, right) and then every pad (hit or ignore).
  const marks = [],
    reach = Math.round(110 / h)
  const attempt = (at, setup, mark) => {
    const keep = [w.slice(), lo.slice(), hi.slice()]
    setup()
    const d = base.D.slice()
    relax(g, d, lo, hi, w, base.c, 260, at - reach, 2 * reach + (mark.n || 0))
    const L = make(d)
    L.c = base.c
    profile(L, [...marks, mark])
    const trial = [w.slice(), lo.slice(), hi.slice()]
    ;[w, lo, hi].forEach((a, i) => a.set(keep[i]))
    return { L, trial, mark }
  }
  const box = (i, n, a, b) => {
    for (let k = -n; k <= n; k++) {
      const j = (i + k + N) % N
      lo[j] = Math.max(-E[j], a)
      hi[j] = Math.min(E[j], b)
    }
  }
  const accept = (o) => {
    base = o.L
    marks.push(o.mark)
    ;[w, lo, hi].forEach((a, i) => a.set(o.trial[i]))
  }
  const jump = (j) => {
    const i = node(j.s + T.rampAt),
      n = flight(j, Math.max(base.F[i], T.top * 0.9))
    const clear = T.rampHalf + 0.6,
      tries = []
    tries.push(
      attempt(
        i,
        () => {
          box(i + 1, 3, j.x - 1.6, j.x + 1.6)
          for (let k = 0; k <= n; k++) w[(i + k) % N] = 2.5
        },
        { i, n, x: j.x, take: 1, j }
      )
    )
    if (j.x - clear > -E[i]) tries.push(attempt(i, () => box(i, 5, -99, j.x - clear), { i, x: j.x, j }))
    if (j.x + clear < E[i]) tries.push(attempt(i, () => box(i, 5, j.x + clear, 99), { i, x: j.x, j }))
    return tries
  }
  const time = (o) => o.L.time - (o.mark.take ? 0.15 : 0) // near ties fly, because racing drivers would
  for (const j of course.jumps || []) accept(jump(j).reduce((a, b) => (time(b) < time(a) ? b : a)))
  profile(base, marks)
  for (const p of course.pads || []) {
    const i = node(p.s),
      o = attempt(i, () => box(i, 1, p.x - T.padHalf + 0.9, p.x + T.padHalf - 0.9), { i, x: p.x, pad: 1 })
    if (o.L.time < base.time - 0.02) accept(o)
  }
  profile(base, marks)
  const fast = base,
    main = marks.slice(),
    split = new Set()
  for (const m of main)
    if (m.j) {
      const k = marks.indexOf(m),
        was = base.time
      marks.splice(k, 1)
      // Free the ramp's own box and stiffness before trying it the other way.
      const keep = [w.slice(), lo.slice(), hi.slice()]
      for (let q = -6; q <= (m.n || 0) + 6; q++) {
        const j = (m.i + q + N) % N
        w[j] = 1
        lo[j] = -E[j]
        hi[j] = E[j]
      }
      const o = jump(m.j)
        .filter((o) => !o.mark.take !== !m.take)
        .sort((a, b) => a.L.time - b.L.time)[0] // none on a narrow road
      if (o && o.L.time < was + 1) {
        accept(o)
        split.add(m.j)
      } else {
        marks.push(m)
        ;[w, lo, hi].forEach((a, i) => a.set(keep[i]))
      }
    }
  // A fork: the second line takes the cut, so each driver chooses, early, and keeps to it.
  let cut = null
  if (fork) {
    const F = road.fork,
      i = node(F.from),
      n = node(F.to) - i
    // Nobody can fly the ramp just before it and turn in as well
    const m = marks.find((m) => m.j && F.from - m.j.s > 0 && F.from - m.j.s < 40)
    if (m) marks.splice(marks.indexOf(m), 1)
    const o = attempt(
      i,
      () => {
        if (m) {
          for (let q = -6; q <= (m.n || 0) + 6; q++) {
            const j = (m.i + q + N) % N
            w[j] = 1
            lo[j] = -E[j]
            hi[j] = E[j]
          }
          box(m.i, 5, m.x + T.rampHalf + 1, 99)
        }
        for (let k = 0; k <= n; k++) {
          const j = (i + k) % N,
            C = road.C[j],
            on = road.B[j]
          lo[j] = on ? Math.min(road.B[j] + 2.6, C + 1) : Math.min(C - 1.5, E[j])
          hi[j] = C + 1.5
        }
      },
      { i, n, x: F.side }
    )
    base = o.L
    ;[w, lo, hi].forEach((a, q) => a.set(o.trial[q]))
    cut = { s: F.from - 15, run: F.to - F.from + 30, cut: true }
  }
  const other = base
  // Europa: the other line is the salted lane. Every bend is a new choice between the two
  const salted = road.salt
    ? make(
        f().map((_, i) => {
          const s = i * h,
            F = road.fork,
            w = F && cut ? clamp((s - F.from + 45) / 30) * clamp((F.to + 45 - s) / 30) : 0
          return lerp(clamp(road.salt(s), -E[i], E[i]), other.D[i], w)
        })
      )
    : null
  if (salted)
    profile(
      salted,
      marks.filter((m) => Math.abs(salted.D[m.i] - m.x) < (m.pad ? T.padHalf : T.rampHalf - 1))
    )
  profile(other, marks)
  profile(fast, main)
  const plan = {
    key,
    lines: [fast, salted ?? other],
    marks: main,
    split: road.salt
      ? road.bends.map((s) => ({ s, run: 90, bend: true })).concat(cut || [])
      : [...split].map((j) => ({ s: j.s, run: 20 })).concat(cut || []),
  }
  plans.set(course, plan)
  return plan
}

// ---------------------------------------------------------------- drivers
class Car {
  constructor(id, who) {
    this.id = id
    this.driver = who
    this.name = who ? who.name : 'Player'
    Object.assign(this, SLOT)
    this.cut = this.surge = this.tug = 0 // power-ups and skill moves, see kit.js and moves.js
    this.s = this.side = this.x = this.y = this.z = this.a = this.speed = 0
    this.lap = 1
    this.boost = this.air = this.drift = this.steer = 0
    this.finished = false
    this.time = 0
    this.place = id + 1
    this.hit = 0
    this.rescue = false
    this.lag = 0 // metres that a change of road moved him along the lap. The order of the field takes them up slowly: nobody loses a place by a change of numbers
    this.vx = this.vy = this.vz = this.w = this.best = this.node = this.road = 0
    fit(this)
    this.shaded = 0
    this.rest = this.railed = this.tyre = this.ramp = this.rise = this.fly = 0
    this.wasSide =
      this.wasSpeed =
      this.slide =
      this.charge =
      this.shift =
      this.goal =
      this.lo =
      this.hi =
      this.follow =
      this.draft =
        0
    this.mood =
      this.plan =
      this.pass =
      this.hold =
      this.effort =
      this.pace =
      this.power =
      this.greed =
      this.wander =
      this.phase =
      this.corner =
        0
    this.half = this.tideGo = 0
    this.tideId = -1
    this.hunt =
      this.dare =
      this.forked =
      this.hungry =
      this.save =
      this.wait =
      this.sore =
      this.rank =
      this.fired =
      this.whip =
      this.settle =
      this.lost =
      this.sway =
      this.wide =
        0
    this.load = 1
    this.launch = this.trick = this.flip = this.crest = false
    this.leap = null
    this.safe = 0
    this.evade = NaN
    this.fault = this.bias = this.stuck = this.off = this.ghost = this.react = 0
    this.lapStart = this.lastLap = this.bestLap = 0
    this.twist = this.swing = this.spun = this.mercy = this.wild = this.caught = this.toCome = 0
    this.knocked = 9
    this.bulk = 1
    this.calm = false // see contact.js
    this.ax = this.ay = this.wash = this.loose = this.force = this.dug = 0 // see tyres.js
    this.ride = new Ride() // see ride.js
    this.across = this.sideWas = 0 // m/s sideways on the road
    this.way = this.botch = this.lane = 0
    this.asked = null // way: the route he wants or is on. botch: metres of it where he will get it wrong, see decide
  }
}
const o = { d: 0, m: 0, k: 0, v: 0, c: 0 } // scratch for line samples

export class Rivals {
  constructor(course, seed = 1, options = {}) {
    this.course = course
    this.seed = seed
    this.er = null
    this.marks = [] // er: Io's last lap, given by Race
    this.hits = new Hits(course)
    course.sunk?.swap(false) // Europa: the shelf is whole again, before anything is measured
    course.deck = null // left standing by an earlier race, it would be taken for road below
    this.options = {
      count: 5,
      level: 1,
      laps: 2,
      countdown: 3,
      slot: undefined,
      drivers: DRIVERS,
      ...options,
    }
    const T = (this.tune = { ...TUNE, ...this.options.tune })
    this.level = LEVELS[this.options.level] || LEVELS.find((l) => l.name === this.options.level) || LEVELS[1]
    this.laps = this.options.laps
    this.tops = this.options.drivers.map((d) => 1 + d.top - 0.985)
    this.plan = racingLine(course, T)
    this.ways = course.road.routes ? waysOf(course, T, this.plan) : null
    this.g = pull(course, T)
    const N = course.count,
      f = () => new Float64Array(N)
    this.X = f()
    this.Z = f()
    this.A = f()
    this.B = f() // nodes, heading and heading change
    Object.assign(this, crests(course)) // F, P: falls and slopes
    const wide = Math.max(
      ...Array.from({ length: N }, (_, i) =>
        Math.max(course.road.limit(i * course.size, -1), course.road.limit(i * course.size, 1))
      )
    )
    const M = (this.M = 2 * Math.ceil(Math.max(12, wide + 0.2) / 3) + 1) // road height every 3 m across, -12 to 12 or as wide as it gets
    this.Y = new Float64Array(N * M)
    this.lanes = [0, 0]
    for (let i = 0; i < N; i++) {
      const s = i * course.size,
        p = course.at(s)
      this.X[i] = p.x
      this.Z[i] = p.z
      this.A[i] = p.a
      this.B[i] = angle(course.at(s + course.size).a - p.a)
      for (let k = 0; k < M; k++) {
        const q = course.at(s, 3 * k - (M - 1) * 1.5)
        this.Y[i * M + k] = course.still(q.x, q.z) + 0.32
      }
    }
    this.cars = Array.from(
      { length: this.options.count },
      (_, i) => new Car(i, this.options.drivers[i % this.options.drivers.length])
    )
    this.me = new Car(this.cars.length, null) // the player as the rivals see them
    this.pack = [...this.cars, this.me]
    this.ranks = this.pack.slice()
    this.board = this.pack.slice()
    this.reset()
  }
  reset() {
    const { course, cars, options } = this,
      rand = (this.rand = random((this.seed * 7919 + (course.id | 0) * 104729) >>> 0))
    for (let i = 0; i < 9; i++) rand() // the first draws of nearby seeds are alike
    this.clock = -options.countdown
    this.tick = 0
    this.tempo = 1
    this.say = options.say // tempo: how fast the race runs, see fire.js
    this.wrongWay = false
    this.reverse = 0
    this.seen = false
    // Quick drivers start towards the back, shuffled by the seed, so they have to come through.
    const slot = options.slot === undefined ? cars.length : options.slot
    const order = cars.map((c) => [c.driver.top + 0.022 * rand(), c]).sort((a, b) => a[0] - b[0])
    order.forEach(([, c], i) => {
      const fresh = new Car(c.id, c.driver),
        p = grid(course, i < slot ? i : i + 1)
      Object.assign(c, fresh, p, { y: p.y, best: p.s })
      c.flux = c.fluxEnd = 0
      c.charged = false
      c.usedLip = c.impactFlight = false
      c.seenIce = 0
      c.iceLink = false
      c.node = Math.floor(wrap(c.s, course.len) / course.size)
      c.react = c.driver.react * (0.7 + 0.9 * rand())
      c.wander = rand() * TAU
      c.phase = rand() * TAU
      c.greed = rand()
      c.corner = -1
      this.push(c, Math.min(0.95, this.level.base + BAND.launch))
      c.plan = (rand() - 0.5) * 50
      this.sample(c, c.s, 0)
      c.wasSide = c.side
      c.road = c.a
      c.shift = c.goal = c.side - o.d
      ;[c.lo, c.hi] = this.span(c)
      c.follow = 99
      c.forked = c.risk = -9
      c.form = 0
      c.day = cars.length === 1 ? rand() + rand() - 1 : 0
      c.launch = rand() < c.driver.start * this.level.skill
      if (c.launch) c.react = 0
      c.save = 2 + 7 * rand()
      c.rank = c.id + 1
      c.hungry = rand()
      if (this.ways) c.asked = new Int16Array(this.ways.length).fill(-1)
    })
    // Two of them make it personal: they go after a player who gets away.
    const keen = cars.map((c) => [c.driver.hunt * (0.35 + rand()), c]).sort((a, b) => b[0] - a[0])
    keen.forEach(([, c], i) => (c.hunt = i < 2 ? 1 : 0))
    Object.assign(this.me, new Car(cars.length, null), grid(course, slot))
    this.me.best = this.me.s
    for (let i = 0; i < this.ranks.length; i++) this.ranks[i] = this.pack[i]
    this.sort()
  }
  go() {
    if (this.clock < 0) this.clock = 0
  }

  // Blend of the two lines at s, plus the driver's own wander. Fills o.
  sample(c, s, preview) {
    if (c.way && this.ways[c.way - 1]?.fill(o, c, s, preview)) {
      this.shelf?.aim(c, s + preview, o)
      return o
    }
    const L = this.plan.lines,
      A = L[0],
      B = L[1],
      N = A.D.length
    const f = wrap(s + preview, this.course.len) / this.course.size,
      i = Math.floor(f) % N,
      j = (i + 1) % N,
      u = f - Math.floor(f)
    const g = c.greed,
      q = 1 - g
    o.d = (A.D[i] + (A.D[j] - A.D[i]) * u) * g + (B.D[i] + (B.D[j] - B.D[i]) * u) * q
    o.m = (A.S[i] + (A.S[j] - A.S[i]) * u) * g + (B.S[i] + (B.S[j] - B.S[i]) * u) * q
    o.k = (A.K[i] + (A.K[j] - A.K[i]) * u) * g + (B.K[i] + (B.K[j] - B.K[i]) * u) * q
    o.v = (A.V[i] + (A.V[j] - A.V[i]) * u) * g + (B.V[i] + (B.V[j] - B.V[i]) * u) * q
    o.c = g > 0.5 ? A.C[i] : B.C[i]
    if (this.field && c.lap === 3) this.field.aim(c, s + preview, o)
    if (this.dust && c.lean && c.side < 500) o.d += c.lean
    if (this.meteor && c.lap === 3) this.meteor.aim(c, s + preview, o)
    if (this.shelf) this.shelf.aim(c, s + preview, o)
    return o
  }
  lineAt(c, s) {
    return this.sample(c, s, 0).d
  }

  // A leap onto a route: he hops at the point its author chose, and has turned his kart so far that it carries him there
  spring(c, v) {
    const W = this.ways[c.way - 1],
      len = this.course.len
    if (W.off === undefined || W.ramp) return v
    const d = near(W.spot0 - c.s, len)
    if (d > 0 || d < -6) return v
    const go = Math.atan2(c.vx, -c.vz),
      r = W.r,
      a = r.heading(6),
      x = W.onto.x + 1.3 * r.hand * Math.cos(a),
      z = W.onto.z + 1.3 * r.hand * Math.sin(a),
      need = angle(Math.atan2(this.course.dx(x - c.x), c.z - z) - go),
      turn = clamp(need, -0.36, 0.36),
      k = W.hop ? v * 0.955 : v
    if (Math.abs(need) > 0.55 || v < W.least + 9) {
      c.way = 0
      c.goal = 0
      c.shift = c.side - this.lineAt(c, c.s)
      return v
    } // somebody was in his way, or he is too slow: not this time
    c.vx = k * Math.sin(go + turn)
    c.vz = -k * Math.cos(go + turn)
    c.vy = W.hop ? jets(c.vy, v) : clamp(c.vy, -2.1, 2.1)
    c.fly = 1 / 60
    c.crest = false
    c.slide = 0
    return k
  }

  // Closest centre-line segment within four nodes of the last one.
  locate(c) {
    const R = this.course.road.routes
    if (R) {
      const t = R.follow(c),
        move = t.side - c.side
      if (Math.abs(move) > 500) {
        // another road: the same place, other numbers
        c.lo += move
        c.hi += move
        c.sideWas += move
        c.evade += move
        c.lag -= renamed(t.s - c.s, c.speed / 60, R.far(t.side, c.side))
        if (t.lane && !(c.way && R.list[c.way - 1].ends?.k === t.lane)) {
          if (c.way !== t.lane) c.botch = 0
          c.way = t.lane
          if (R.strip(t.side).kind === 'catch') {
            c.goal = 0
            c.shift = across(t.side)
          }
        }
      } else c.lag -= slipped(t.s - c.s, c.speed / 60)
      if (t.gap) c.gap = t.gap
      c.s = t.s
      c.side = t.side
      c.road = t.a
      c.off = t.lane ? 0 : c.off
      c.node = Math.floor(wrap(c.s, this.course.len) / this.course.size) % this.X.length
      return
    }
    const { X, Z, A, B } = this,
      N = X.length,
      h = this.course.size
    let best = Infinity,
      idx = 0,
      t = 0
    for (let k = -4; k <= 4; k++) {
      const i = (c.node + k + N) % N,
        j = (i + 1) % N,
        dx = this.course.dx(X[j] - X[i]),
        dz = Z[j] - Z[i],
        ex = this.course.dx(c.x - X[i]),
        ez = c.z - Z[i]
      const u = clamp((ex * dx + ez * dz) / (dx * dx + dz * dz)),
        d = (ex - u * dx) ** 2 + (ez - u * dz) ** 2
      if (d < best) {
        best = d
        idx = i
        t = u
      }
    }
    const j = (idx + 1) % N,
      a = A[idx] + B[idx] * t
    c.node = idx
    c.road = a
    c.side =
      (this.course.dx(c.x - X[idx]) - t * this.course.dx(X[j] - X[idx])) * Math.cos(a) +
      (c.z - Z[idx] - t * (Z[j] - Z[idx])) * Math.sin(a)
    c.s += near((idx + t) * h - c.s, this.course.len)
  }

  // Same surface as course.at(s,side).y without the garbage. Cubic along the road,
  // because a linear blend has kinks sharp enough to throw karts off crests.
  height(c) {
    if (c.side > 500) return this.course.floor(c.side, c.x, c.z) + 0.32
    if (c.way && this.course.road.routes) return this.course.ground(c.x, c.z) + 0.32
    const Y = this.Y,
      M = this.M,
      N = this.X.length,
      f = wrap(c.s, this.course.len) / this.course.size,
      i = Math.floor(f),
      u = f - i
    const g = clamp((c.side + (M - 1) * 1.5) / 3, 0, M - 1.001),
      k = Math.floor(g),
      w = g - k
    const a = ((i + N - 1) % N) * M + k,
      b = (i % N) * M + k,
      d = ((i + 1) % N) * M + k,
      e = ((i + 2) % N) * M + k,
      o = 1 - w
    const p = Y[a] * o + Y[a + 1] * w,
      q = Y[b] * o + Y[b + 1] * w,
      m = Y[d] * o + Y[d + 1] * w,
      n = Y[e] * o + Y[e + 1] * w
    return (
      (this.course.tide ? this.course.tide.lift(c.x, c.z, this.course.clock ?? 0) : 0) +
      q +
      0.5 * u * (m - p + u * (2 * p - 5 * q + 4 * m - n + u * (3 * (q - m) + n - p))) -
      (this.shelf?.sunk ? this.shelf.lower(c.s, c.side) : 0)
    )
  }

  step(dt, player) {
    this.clock += dt
    this.tick++
    this.hits.time = this.clock
    const { cars } = this,
      racing = this.clock >= 0
    this.er?.step?.(this.clock, this.me, this.pack, this.laps)
    this.watch(dt, player)
    for (const k of this.pack) {
      k.across +=
        (clamp((Math.abs(k.side - k.sideWas) > 400 ? 0 : k.side - k.sideWas) / dt, -12, 12) - k.across) * 0.25
      k.sideWas = k.side
    }
    for (let i = 0; i < cars.length; i++) {
      const c = cars[i]
      c.hit = Math.max(0, c.hit - dt * 4)
      // External nudges can also change speed and progress. Validate them
      // before a driver's next decision samples the road.
      this.shelf?.world(c) // Europa: whoever was late on the shelf still has it
      if (this.mend(c, dt)) continue
      if ((this.tick + i) % 6 === 0) this.think(c, 0.1) // ten decisions a second, staggered
      if (racing) this.drive(c, dt)
    }
    this.shelf?.world(player)
    if (racing) {
      this.contact(dt)
      this.spread(dt)
    }
    for (let i = 0; i < cars.length; i++) this.score(cars[i], dt)
    this.sort()
  }

  // Follow the player's own s. Progress is accumulated, so backing over the line
  // and returning gains nothing, and a leap ahead earns nothing until undone.
  watch(dt, p) {
    const m = this.me,
      len = this.course.len
    if (!p) {
      m.ghost = 1
      return
    }
    m.ghost = 0
    m.of = p
    m.moves = p.surge !== undefined
    const d = near(p.s - m.s, len)
    if (!this.seen) {
      m.s += d
      m.best = Math.min(m.s, 0)
      this.seen = true
      m.x = p.x
      m.z = p.z
    } else if (d < Math.max(40, this.course.road.routes?.far(p.side, 1000 * m.lane) ?? 0)) {
      m.s += d
      m.lag -=
        laneOf(p.side) !== m.lane
          ? renamed(d, p.speed * dt, this.course.road.routes?.far(p.side, 1000 * m.lane))
          : this.course.road.routes
            ? slipped(d, p.speed * dt)
            : 0
    }
    m.lane = laneOf(p.side)
    const vx = (p.x - m.x) / dt,
      vz = (p.z - m.z) / dt,
      sane = vx * vx + vz * vz < 6400
    m.vx = sane ? vx : 0
    m.vz = sane ? vz : 0
    if (this.clock > 0 && !p.leap) m.lost += dt * clamp(1 - p.speed / 15) // seconds thrown away, as good as standing still
    m.x = p.x
    m.y = p.y
    m.z = p.z
    m.side = p.side
    m.speed = p.speed
    m.leap = p.leap
    if (this.tick % 6 === 1) m.wasQ = p.leap?.q
    m.fly = p.air > 0.3 && !p.crest ? 1 : 0
    m.wide = clamp(
      m.wide +
        (p.leap?.fly && (this.er.goal?.(p.leap.t) ?? this.er.touch) - p.leap.t > 1.4 * p.speed
          ? 1.44
          : -2.16) *
          dt
    )
    if (this.cars.length === 1 && this.course.road.gate(p.s)) m.cut = this.course.road.lane(p.s, p.side) // the way he took, see think
    // Facing does not count, only travel: a spin is not a wrong way.
    const rate = d / dt
    this.reverse = this.clock < 0 ? 0 : clamp(this.reverse + (rate < -3 ? dt : rate > 2 ? -3 * dt : 0), 0, 1)
    if (this.reverse > 0.8) this.wrongWay = true
    else if (this.reverse <= 0) this.wrongWay = false
    this.score(m, dt)
  }
  score(c, dt) {
    const len = this.course.len
    if (c.s <= c.best) return
    const old = c.best
    c.best = c.s
    if (c.best < 0) return
    const lap = Math.floor(c.best / len) // laps completed
    if (lap < c.lap) return
    if (!c.finished) {
      const t = this.clock - (dt * (c.best - lap * len)) / Math.max(1e-6, c.best - old) // time at the line
      c.lastLap = t - c.lapStart
      c.lapStart = t
      c.bestLap = c.bestLap ? Math.min(c.bestLap, c.lastLap) : c.lastLap
      if (lap >= this.laps) {
        c.finished = true
        c.time = t
      }
    }
    c.lap = Math.min(lap + 1, this.laps)
  }
  sort() {
    const r = this.ranks
    for (let i = 0; i < r.length; i++) r[i].lag -= clamp(r[i].lag, -1 / 30, 1 / 30) // 2 m/s
    for (let i = 1; i < r.length; i++) {
      const c = r[i]
      let j = i
      while (j > 0 && this.leads(c, r[j - 1])) {
        r[j] = r[j - 1]
        j--
      }
      r[j] = c
    }
    for (let i = 0; i < r.length; i++) r[i].place = i + 1
  }
  leads(a, b) {
    return a.finished && b.finished
      ? a.time < b.time
      : a.finished !== b.finished
        ? a.finished
        : a.s + a.lag > b.s + b.lag
  }
  // Leader first. The player's own object stands in its place. The array is reused.
  order(player) {
    for (let i = 0; i < this.ranks.length; i++)
      this.board[i] = this.ranks[i] === this.me && player ? player : this.ranks[i]
    return this.board
  }
  // For the results screen: real times, or an honest estimate for cars still out.
  results() {
    return this.ranks.map((c) => ({
      name: c.name,
      car: c,
      place: c.place,
      finished: c.finished,
      bestLap: c.bestLap,
      time: c.finished
        ? c.time
        : this.clock + ((this.laps * this.course.len - c.s) * Math.max(1, this.clock)) / Math.max(1, c.s),
    }))
  }

  // The tarmac a driver may aim for here, or the cut once past the nose of the island. Reused pair.
  span(c) {
    const r = this.course.road,
      l = this.lanes
    if (c.side > 500) {
      const q = r.routes.strip(c.side),
        u = q.metre(c.s),
        e = Math.min(q.half(u), q.slim),
        x = c.side - FLOORS * q.k
      l[0] = FLOORS * q.k - Math.max(0.2, e - (q.wall(u, -1) ? 1.9 : 1.2))
      l[1] = FLOORS * q.k + Math.max(0.2, e - (q.wall(u, 1) ? 1.9 : 1.2))
      return this.course.data.clear?.(l, q, u, this.clock, this.seed) ?? l
    }
    if (c.fly && c.way && this.ways[c.way - 1].off !== undefined) {
      l[0] = -40
      l[1] = 40
      return l
    } // in the leap onto a route there is no tarmac to keep to
    const g = r.gate(c.s)
    if (g && r.lane(c.s, c.side)) {
      l[0] = g[1] + 0.9
      l[1] = r.limit(c.s, 1) - 0.9
    } else {
      l[1] = r.half(c.s) - INSET
      l[0] = -l[1]
      if (r.fork && c.greed < 0.5) {
        const x = Math.max(r.mix(r.C, c.s), r.mix(r.C, c.s + c.speed * 0.25))
        if (x && !g) l[1] = Math.max(l[1], x + 1.5)
      } // turning in or rejoining
    }
    if (c.half) {
      if (c.half < 0) l[1] = Math.min(l[1], -2)
      else l[0] = Math.max(l[0], 2)
    }
    const e = this.er && !this.er.free?.(c) ? this.er.sides(c.s + c.speed * 0.45) : null
    if (e) {
      l[0] = Math.max(l[0], e[0] + 0.7)
      l[1] = Math.min(l[1], e[1] - 0.7)
    }
    return l
  }

  tideSide(c) {
    const len = this.course.len
    let half = 0
    const way = c.way ? this.course.road.routes.list[c.way - 1] : null,
      to = way ? way.aim : 0
    for (let k = 0; k < SPLITS.length; k++) {
      const q = SPLITS[k],
        d = near(q.from - c.s, len),
        lap = Math.round((c.s + d - q.from) / len)
      if (d > 105 || d < q.from - q.to || (way && way.d.from < q.from && way.to > q.from)) continue // his route leaves the road before it
      const id = lap * 8 + k
      if (c.tideId !== id) {
        c.tideId = id
        c.tideGo = planSide(
          k,
          this.clock + Math.max(0, d) / Math.max(25, c.speed),
          Math.max(25, c.speed),
          this.clock,
          this.level.skill,
          this.rand()
        )
      }
      if (
        way &&
        way.d.from > q.from &&
        way.d.from < q.to + 45 &&
        !(d < 4 && to * c.side < 0 && this.course.tide.step(c.s + 6, this.clock) > 0.45)
      )
        c.tideGo = to // the half that leads to his route
      if (d < 4 && c.tideGo * c.side < 0 && this.course.tide.step(c.s + 6, this.clock) > 0.45)
        c.tideGo = -c.tideGo // too late to cross
      half = c.tideGo
    }
    c.half = half
  }

  // Side of k as c sees it: next to each other where two roads part, they are on different ones
  sideOf(k, c) {
    const R = this.course.road.routes
    return R && (k.side > 500 || c.side > 500) ? R.seen(k, c.side) : k.side
  }
  // Take the route ahead? Once a lap for each, by its kind, the level, the driver, who is in the way, and whether it will be open
  decide(c, s, v, len) {
    const R = this.course.road.routes,
      rand = this.rand,
      w = c.driver,
      n = this.options.level | 0,
      lane = laneOf(c.side)
    if (c.way) {
      const r = R.list[c.way - 1],
        W = this.ways[c.way - 1],
        u = r.metre(s),
        road = r.base(u)?.k ?? 0 // road: the one beside it, where he comes from or goes back to
      if (lane && lane !== c.way && lane !== road) c.way = lane
      else if (
        (lane !== c.way &&
          (u > r.long
            ? u > r.long + 50
            : !c.fly &&
              (u > r.inner || (!R.enter(r) && !(u < 0 && R.open(r, this.clock - u / Math.max(20, v))))))) ||
        !W
      ) {
        c.way = lane
        c.botch = 0
        c.goal = 0
        c.shift = c.side - this.lineAt(c, s)
      } // past it, fallen off it, or it shut before he was in
      if (!lane || c.way !== lane || !r.doors.length) return // on a route that others leave he goes on asking himself
    } else if (lane) {
      c.way = this.ways[lane - 1] ? lane : 0
      return
    }
    if (c.finished || (c.fly && !c.wet) || (this.er?.on && !this.shelf && s > (this.laps - 1) * len + 900))
      return
    for (let i = 0; i < R.list.length; i++) {
      const r = R.list[i],
        W = this.ways[i],
        d = near(r.from - s, len),
        lap = Math.round((s + d - r.from) / len)
      if (
        !W ||
        r.d.lands ||
        W.home !== lane ||
        d > W.lead - 4 ||
        d < (W.off === undefined ? Math.min(W.lead - 32, lane ? 20 : 45) : W.lead - 32) ||
        c.asked[i] === lap
      )
        continue // who only now comes onto this road is still asked, as long as he can turn in
      c.asked[i] = lap
      let want =
        TASTE[r.kind][n] *
        (r.d.taste?.[n] ?? r.d.taste ?? 1) *
        (r.kind === 'normal' ? 1 : 0.55 + 0.6 * w.push)
      if (r.kind === 'normal')
        for (const k of this.pack)
          if (k !== c && !(k.ghost > 0)) {
            const e = near(k.s - s, len)
            if (e > 3 && e < 34) want += k.way === r.k ? -0.3 : 0.2
          } // out of the queue
      if (W.off !== undefined && !W.ramp)
        for (const k of this.pack)
          if (k !== c && !(k.ghost > 0) && Math.abs(near(k.s - s, len) - 2) < 4) want = 0 // nobody leaps out of a crowd
      if (
        LEE &&
        n &&
        r.kind === 'normal' &&
        r.cover.length &&
        front(this.course, this.clock + d / Math.max(20, v), SKY) &&
        SKY.in < 1 &&
        want > 0
      )
        want += SKIES[n] // a wave will be there: under the roof is the place to be
      const star =
        this.course.id === 3 &&
        n < 2 &&
        !lap &&
        r.id === 'base' &&
        !this.shown &&
        (this.came = (this.came | 0) + 1) > this.seed % 3
      const yes = rand() < want || star,
        slip = rand(),
        at = rand()
      if (
        !yes ||
        !R.open(r, this.clock + d / Math.max(20, v)) ||
        (W.least && W.least > Math.min(v + 6, this.tune.top * 1.15)) ||
        (this.course.tide &&
          !lane &&
          r.aim * c.side < 0 &&
          this.course.tide.split(s) &&
          this.course.tide.step(s + 6, this.clock) > 0.45) ||
        (r.d.ready && !r.d.ready(this.clock + d / Math.max(20, v), this.course, c))
      )
        continue
      if (star) this.shown = c
      c.way = r.k
      c.botch = !star && slip < BOTCH[r.kind][n] * (0.6 + 6 * w.slip) ? 8 + at * Math.max(1, r.long - 30) : 0
      return
    }
  }

  // Tactics, ten times a second: corners, traffic, draft and how hard to try.
  think(c, dt) {
    const { course } = this,
      { driver: w, s } = c,
      L = this.level,
      T = this.tune,
      len = this.course.len,
      v = c.speed,
      rand = this.rand
    c.hold -= dt
    if (course.tide) this.tideSide(c)
    // A new corner is a new decision about line, commitment and nerve.
    this.sample(c, s, v * 0.6)
    const turn = Math.abs(o.c) > 0.009 && o.v < 60 ? Math.sign(o.c) : 0
    if (turn !== c.corner) {
      c.corner = turn
      if (turn) {
        // Too hot, or a lift. Leading with the player close behind makes hands sweat.
        const press = s > this.me.s && s < this.me.s + 90 ? 1.6 : 1
        c.fault = rand() < w.slip * L.slip * press ? (rand() < 0.6 ? 0.06 : -0.09) : 0
        c.bias = (rand() - 0.5) * 3.6 * (1.15 - w.line)
      } else c.fault = 0
    }
    if (rand() < 0.012) c.phase = rand() * TAU
    // Drift between the two lines, but commit to one well before a ramp where they part.
    let greed = clamp(w.line * 0.55 + 0.75 * (0.5 + 0.5 * Math.sin(s * 0.0043 + c.phase))),
      rate = 0.125
    let fork = false // on the way into the cut: no detours, no passing
    for (const q of this.plan.split) {
      const d = near(q.s - s, len)
      if (d >= 150 || d <= -q.run) continue
      let first = c.greed > 0.5
      if (q.bend)
        first = ((c.id * 7 + Math.round((s + d - q.s) / len) * 3 + Math.round(q.s)) % 10) / 10 < w.push // the bold slide on the ice
      if (q.cut) {
        // one decision per lap: the bold take the cut often, the careful hardly ever
        const lap = Math.round((s + d - q.s) / len)
        if (c.forked !== lap) {
          c.forked = lap
          c.dare = rand() < clamp((w.push - 0.1) * 0.8) ? 1 : 0
        }
        const lead = this.me.s - s,
          R = course.road
        if (this.cars.length === 1 && !this.me.ghost && d > (c.dare ? 22 : 68) && lead > -2)
          c.dare = (lead < d + 15 + R.island[0] - R.fork.from ? this.me.side > 2 : this.me.cut) ? 0 : 1
        // A lane that floods: he stays out if it will be shut when he gets there. A reckless one now and then does not look, a rookie leaves it alone.
        if (R.fork.shut) {
          if (c.risk !== lap) {
            c.risk = lap
            c.bold = rand() < clamp(w.push - 0.5) * 0.3
          }
          if (L === LEVELS[0] || (d > 22 && !c.bold && R.fork.shut(this.clock + d / Math.max(20, v))))
            c.dare = 0
        }
        first = !c.dare || (!!this.er && lap >= this.laps - 1)
        fork = !first && d < 70
      }
      greed = first ? 1 : 0
      rate = 0.5
    }
    c.greed = toward(c.greed, greed, rate * dt)
    if (this.ways) {
      this.decide(c, s, v, len)
      if (c.way && laneOf(c.side) !== c.way) {
        const u = this.ways[c.way - 1]?.r?.metre(s)
        if (u < 0) fork = true
      }
    }

    // A hunter's last lap: keep the bank for the run to the flag, and sit in the leader's tow on the straights before it.
    const lead = this.me,
      togo = this.laps * len - s,
      behind = lead.s - s
    const duel =
      c.hunt &&
      !lead.ghost &&
      !lead.finished &&
      lead.place <= HUNT.place &&
      behind > -6 &&
      behind < 45 &&
      togo < Math.min(len, 900)

    const me = this.lineAt(c, s)
    const [left, right] = this.span(c)
    let block = null,
      gap = 1e9,
      chased = false,
      tow = false,
      lo = left,
      hi = right,
      draft = 0,
      follow = 99
    for (let i = 0; i < this.pack.length; i++) {
      const k = this.pack[i]
      if (k === c || k.ghost > 0 || Math.abs(k.y - c.y) > 4) continue
      const ds = near(k.s - s, len),
        mine = k === this.me,
        room = LANE + (mine ? 0.85 : 0.1),
        soon = clamp(k.across * 0.4, -1.6, 1.6),
        his = this.sideOf(k, c)
      if (his > 9e5) continue
      if (
        ds > -6.2 - (mine ? 0.8 : 0) - Math.max(0, k.speed - v) * 0.3 &&
        ds < 6.2 + (mine ? 0.8 : 0) + Math.max(0, v - k.speed) * 0.3
      ) {
        // alongside: own the space on this side of them
        // Whoever is out wide keeps a lane of road: nobody gets squeezed onto the shoulder.
        if (his < c.side) lo = Math.max(lo, Math.min(right, Math.max(his + Math.max(0, soon), left) + room))
        else hi = Math.min(hi, Math.max(left, Math.min(his + Math.min(0, soon), right) - room))
      }
      if (ds < -3 && ds > -14 && k.speed > v - 1) chased = true
      if (ds > 5 && ds < 24) tow = true
      if (ds <= 1.5 || ds > 12 + v * 0.5 + Math.max(0, v - k.speed) * 1.5) continue
      const over = Math.abs(his - c.side)
      if (over < 1.9 && ds > 3 && ds < 17 && v > 22 && Math.abs(o.k) < 0.012) draft = 1
      if (over < 3.2 || Math.abs(his + soon - c.side) < 2.8)
        follow = Math.min(follow, Math.max(3, k.speed + (ds - (mine ? 6.8 : 6)) * 1.5))
      if (ds < gap && Math.abs(his - (this.lineAt(c, k.s) + c.shift)) < 3.2) {
        gap = ds
        block = k
      }
    }
    c.lo = lo
    c.hi = hi
    c.follow = follow
    c.draft = toward(c.draft, draft, dt * (draft ? 0.8 : 1.6))
    // Pick a side, then stay with it until past or until the door shuts.
    if (fork) {
      c.pass = 0
      c.goal = 0
      c.hold = 0
    } else if (block && (v > block.speed - 1.5 || gap < 9 || c.stuck > 0.5)) {
      const base = this.lineAt(c, block.s),
        side = this.sideOf(block, c)
      if (c.hold <= 0 || !c.pass) {
        let best = 1e9,
          pick = 0
        for (let q = -1; q <= 1; q += 2) {
          const lane = side + q * (LANE + 0.15)
          if (lane > right + 0.7 || lane < left - 0.7) continue
          let cost =
            Math.abs(lane - base) + 0.6 * Math.abs(lane - c.side) - (q === turn ? 1 + 2.5 * w.push : 0)
          for (let i = 0; i < this.pack.length; i++) {
            const k = this.pack[i]
            if (k === c || k === block || k.ghost > 0) continue
            const ds = near(k.s - s, len)
            if (
              ds > -7 &&
              ds < gap + 9 &&
              Math.abs(this.sideOf(k, c) + clamp(k.across * 0.4, -1.6, 1.6) - lane) < 3.3
            )
              cost += 6
          }
          if (cost < best) {
            best = cost
            pick = q
          }
        }
        if (best < 6 + 7 * w.push || c.stuck > 0.5) {
          c.pass = pick
          c.hold = 1.1 + rand() * 0.9
        } else c.pass = 0
      }
      c.goal = c.pass ? clamp(side + c.pass * (LANE + 0.15), left - 0.6, right + 0.6) - base : 0
    } else if (
      duel &&
      !turn &&
      !c.pass &&
      behind > 7 &&
      behind < HUNT.tow &&
      laneOf(lead.side) === laneOf(c.side)
    ) {
      c.goal = clamp(lead.side, left, right) - this.lineAt(c, s + behind)
    } else if (c.hold <= 0) {
      c.pass = 0
      c.goal = c.bias + (1 - w.line) * 1.3 * Math.sin(s * 0.021 + c.wander)
      // One defensive move on a straight, by the drivers who like that sort of thing.
      if (w.push > 0.6 && !turn)
        for (let i = 0; i < this.pack.length; i++) {
          const k = this.pack[i],
            ds = k.ghost > 0 || k === c ? 0 : near(k.s - s, len)
          if (
            ds < -4 &&
            ds > -11 &&
            k.speed > v - 0.5 &&
            Math.abs(k.side - c.side) > 1 &&
            Math.abs(k.side - c.side) < 500
          ) {
            c.goal = clamp((k.side - me) * 0.4, -1.8, 1.8)
            c.hold = 1.6
            break
          }
        }
    }
    if (this.er?.on) this.dodge(c, left, right)
    this.kit?.think(c, left, right)
    // Everyone has a plan for the next while: attack, sit in, or save it for later.
    if (rand() < 0.012) {
      c.mood = (rand() - 0.5) * 0.12
      c.plan = (rand() - 0.5) * 70 + (w.top - 0.98) * 300
    }
    // Catch-up. Effort leans towards that place around the player: slow, small, and only ever driving
    // harder or softer. Nobody exceeds the player's own grip, top speed or boosts.
    // The first half of a race is theirs: they push hardest there, and it tells on them later.
    const early = lead.ghost ? 0 : BAND.early * clamp(1 - (2 * lead.s) / (this.laps * len))
    let x = L.base + early + c.mood + (this.laps > 1 ? 0 : BAND.sprint),
      most = L.hi + early,
      least = L.lo,
      quick = BAND.rate,
      ease = L.ease
    if (!lead.ghost && !lead.finished) {
      const done = clamp(lead.s / (this.laps * len)),
        ahead = s - lead.s
      const far = ahead - c.plan - lerp(L.lead[0], L.lead[1], done)
      const over = far > 0 ? Math.max(0, far - PACE * Math.max(0, lead.lost - L.grace)) : far // nobody waits for a kart that stood still
      x += L.wake * clamp((lead.lost - L.grace) / 12)
      x -= over * L.pull + Math.max(0, over - 40) * L.wait + Math.min(0, over + 20) * L.chase
      ease *= clamp(over / 40, 1, 2) // faster the further they are out of reach
      if (
        L.grace < 99 &&
        this.cars.length > 2 &&
        c.place - (lead.place < c.place ? 1 : 0) > this.cars.length - 2
      ) {
        const far = ahead - COMPANY.from - PACE * Math.max(0, lead.lost - L.grace)
        if (far > 0) {
          x -= far * COMPANY.pull
          least = Math.min(least, COMPANY.lo)
        }
      }
      // The hunters sit a few lengths behind a leading player, and on the last lap they go for the pass.
      // Rookies abandon the chase when the diversion closes the road.
      if (c.hunt && ahead < 4 && lead.place <= HUNT.place && !(L === LEVELS[0] && this.er?.shut)) {
        const last = lead.s > (this.laps - 1 + (this.laps > 1 ? 0 : 0.6)) * len
        x = Math.max(
          x,
          L.base + HUNT.keen + (last ? L.push : 0) - (ahead + (last ? 0 : HUNT.gap)) * HUNT.pull
        )
        most = Math.max(most, L.hunt)
        quick = HUNT.rate
      }
    }
    if (this.cars.length === 1 && !lead.ghost && !lead.finished) {
      const D = DUEL[L.name],
        gap = s - lead.s + D.back + DUEL.day * c.day - PACE * Math.max(0, lead.lost - 2) // he does not wait for somebody who stands still
      c.form = clamp(c.form - gap * DUEL.learn * dt, D.lo - D.base, D.hi - D.base)
      x = D.base + c.form + 0.5 * c.mood - gap * DUEL.pull
      least = D.lo
      most = D.hi
      quick = ease = DUEL.rate
    }
    const lift = this.me.moves && this.cars.length > 1 ? LIFT[L.name][this.laps > 1 ? 0 : 1] : 0,
      aim = clamp(x + lift, least, most + lift)
    this.push(c, toward(c.effort, aim, (aim < c.effort ? Math.max(quick, ease) : quick) * dt))
    // A full bank is spent on a clear straight, and for a reason: to answer a pass, to get by, or to stay ahead.
    // Patience runs out in the end.
    c.sore = c.place > c.rank ? 2.5 : c.sore - dt
    c.rank = c.place
    let hot = c.red > 0.3 + 0.45 * L.skill && rand() < 0.12 + 0.6 * L.skill,
      hold = false
    // A roof ahead on his way, or over him: he keeps what he has, takes the red in under it and burns there, where it runs back into the bar
    if (
      LEE &&
      L.skill > 0.4 &&
      !c.fried &&
      (c.red > 0.02 || c.dose > 0.6 || (front(this.course, this.clock, SKY) && SKY.in > -3 && SKY.in < 6))
    ) {
      const side = c.way && laneOf(c.side) !== c.way ? 1000 * c.way : c.side,
        over = (q) => shade(this.course, s + v * q, side, this.clock) > 0.5
      if (c.roof > 0.5) hot = c.red > 0.02 && over(0.35) && rand() < 0.2 + 0.6 * L.skill
      else if (c.red < 0.55 + 0.35 * L.skill) {
        let q = 0.3
        while (q < 2.8 && !(over(q) && over(q + 0.35))) q += 0.35
        if (q >= 2.8 && !c.way && front(this.course, this.clock + 3, SKY) && SKY.in < 3 && SKY.in > -3)
          for (const r of this.course.road.routes?.list ?? NONE)
            if (r.kind === 'normal' && r.cover.length && !r.begins) {
              const d = near(r.from - s, len) / Math.max(20, v)
              if (d > 0 && d < 6) q = d
            } // not on it yet, but he knows where it is
        if (q < 6 && c.red + (q * c.dose) / FIRE.red[LEVELS.indexOf(L)] < 0.95) {
          hot = false
          hold = true
        }
      }
    }
    if (hot && !c.finished && !c.fly && c.boost < 0.25) {
      this.turbo(c, FIRE.full * c.store)
      c.store = c.wait = 0
      c.save = 2 + 7 * rand()
      c.fired = this.clock
    } else if (
      !hold &&
      c.cells >= T.cells &&
      !c.finished &&
      !c.fly &&
      c.boost < 0.25 &&
      !(duel && togo > HUNT.end)
    ) {
      c.wait += dt * Math.max(L.skill, 0.8 * c.hunt)
      let clear = true
      for (let q = 0.4; q < 1.5 && clear; q += 0.35) clear = this.sample(c, s, v * q).v * c.pace > T.boostTop
      if (
        (clear && (duel || c.wait > c.save || (c.wait > 0.4 && (c.sore > 0 || chased || tow)))) ||
        c.wait > c.save + 7
      ) {
        this.turbo(c, FIRE.full * c.store)
        c.store = c.wait = 0
        c.save = 2 + 7 * rand()
        c.fired = this.clock
      }
    }
  }

  // Lava bombs: read the marks on the road, as the player does, and take the nearest clear lane.
  dodge(c, left, right) {
    const M = this.er.threats(c.s, c.speed, this.marks)
    if (!M.length) {
      c.evade = NaN
      return
    }
    let best = 1e9,
      pick = c.side
    for (let x = left; x <= right + 0.01; x += (right - left) / 10) {
      let cost =
        Math.abs(x - c.side) + 0.15 * Math.abs(x) + (c.evade === c.evade ? 0.6 * Math.abs(x - c.evade) : 0) // stay with a decision
      for (const b of M) cost += 60 * clamp((b.r + 1.6 - Math.abs(x - b.side)) / 1.1)
      for (const k of this.pack)
        if (k !== c && !(k.ghost > 0) && Math.abs(k.s - c.s) < 7 && Math.abs(k.side - x) < 2.6) cost += 9
      if (cost < best) {
        best = cost
        pick = x
      }
    }
    c.evade = pick
    c.pass = 0
    c.hold = 0.25
  }
  // On the deck and over the lake a rival runs along the path itself: t by speed, q towards its own lane.
  overLava(c, dt) {
    const T = this.tune,
      er = this.er,
      f = c.leap,
      rand = this.rand
    this.absorb(c)
    if (f.fly && f.own !== undefined) f.q = f.own // up here only its own jets move a kart
    if (f.lane === undefined) f.lane = clamp(f.q * 0.5 + (c.id - 2) * 1.5, -4.4, 4.4)
    let v = Math.hypot(c.vx, c.vz)
    const own = this.tops[c.id % this.tops.length],
      top =
        c.boost > 0
          ? T.boostTop * Math.min(1, (0.4 + 0.6 * c.power) * own)
          : T.top * Math.min(1, own * c.power)
    const rookie = this.level === LEVELS[0]
    const most = f.t < er.lip - 26 ? (rookie ? ROOKIE_TURN : 33 + 5 * c.pace) * c.driver.corner : 99 // through the bend
    if (!f.fly) {
      v +=
        dt *
        (v > most
          ? -Math.min(T.brake, 9 * (v - most))
          : v > top
            ? -T.bleed * (v - top)
            : (T.accel + (c.boost > 0 ? T.boostAccel : 0)) * fade(v, top))
      if (f.t > er.lip - 26 && v < FLOOR) v += 75 * dt
      // A full bank pays here, and the board over the deck says so
      if (!rookie && f.t > er.lip - 24 && c.cells >= T.cells && !f.asked) {
        f.asked = true
        if (rand() < this.level.skill) {
          this.turbo(c, FIRE.full * c.store)
          c.store = c.wait = 0
        }
      }
      if (f.t >= er.lip) {
        c.speed = v
        v = er.launch(c)
        c.fly = dt
        c.flip = rand() < c.driver.flair * this.level.skill
      }
    }
    if (f.fly && er.settle) v = er.settle(f, v, dt)
    f.t = Math.min(er.stop?.(f.t) ?? er.last, f.t + v * dt)
    // Room to the side of everyone near, most of all the player: side by side in the air, never one in the other
    let push = 0
    for (const k of this.pack) {
      const l = k === c || k.ghost > 0 ? null : k.leap
      if (!l) continue
      const d = Math.abs(l.t - f.t),
        x = f.q - l.q,
        room = k === this.me ? 4.6 : 3.7
      const reach =
        (k === this.me ? (l.t < f.t ? 11 : 7) : 6.5) +
        clamp((l.t < f.t ? k.speed - v : v - k.speed) * 0.7, 0, 5) // sooner when the gap is closing
      if (d < reach && Math.abs(x) < room)
        push += (Math.sign(x) || (c.id & 1 ? 1 : -1)) * (room - Math.abs(x)) * clamp((reach - d) / 2)
    }
    const lane = f.t < 6 ? f.lane : this.choose(c, f, v)
    f.v = toward(
      f.v || 0,
      clamp((lane - f.q) * 2, push ? -1 : -3.4, push ? 1 : 3.4) + clamp(push * 3, -4.5, 4.5),
      16 * dt
    )
    const q = f.q + f.v * dt
    const edge = er.room ? Math.max(6.8, er.room(f.t, f)) : f.fly ? 6.8 : 5.9 // more room in the air than on the deck
    f.own = f.q = clamp(q, -edge, edge)
    if (f.q !== q) f.v = 0
    const p = er.at(f.t, f.q)
    c.boost = Math.max(0, c.boost - dt)
    c.drift = toward(c.drift, !f.fly && f.t > 8 && f.t < er.lip - 30 ? 0.8 : 0, dt * 3)
    c.w = 0
    c.x = p.x
    c.z = p.z
    c.s = f.base + p.s
    c.side = c.wasSide = f.q
    c.road = p.a
    c.vx = v * Math.sin(p.a)
    c.vz = -v * Math.cos(p.a)
    c.a = angle(c.a + angle(p.a + c.drift * 0.3 - c.a) * Math.min(1, 8 * dt))
    c.steer = c.drift * 0.5
    const y = (er.any ? er.bed(f, p.x, p.z) : this.course.ground(p.x, p.z)) + 0.32
    if (f.fly) {
      c.y = er.height(f) + 0.32
      c.vy = er.climb(f, v)
      c.fly += dt
      if (c.flip && c.fly > 0.5) {
        c.flip = false
        c.trick = true
        c.whip = 0.52
      }
      if (c.y <= y) {
        c.y = y
        c.fly = 0
        c.vy = 0
        c.hit = 0.6
        c.settle = 0.53
        if (c.trick) this.turbo(c, T.trickTime + Math.min(T.trickCarry, c.boost))
        c.trick = false
        c.leap = null
      }
    } else {
      if (!er.any) c.y = f.t < er.lip ? y : er.deck(er.lip - 0.001) + 0.32
      c.vy = 0
    } // over the lip the deck is behind him already
    c.whip = Math.max(0, c.whip - dt)
    c.air = c.fly ? Math.max(0.01, c.y - y) : 0
    c.speed = c.wasSpeed = v
    c.node = Math.floor(wrap(c.s, this.course.len) / this.course.size) % this.X.length
    c.shift = c.side - this.lineAt(c, c.s)
    c.goal = c.pass = c.tyre = c.slide = c.stuck = c.off = c.ramp = c.rise = 0
  }

  // Choose a free lane before take-off and keep it: clear of everyone near for the whole flight, most of all of the player.
  // The camera swings round in the leap (view.js), so a kart a few lengths behind can also end up between it and the player.
  choose(c, f, v) {
    if (f.aim !== undefined && (this.tick + c.id) % 6) return f.aim
    const er = this.er,
      goal = er.goal?.(f.t) ?? er.touch,
      m = this.me,
      l = m.leap,
      drift = l ? clamp((l.q - (m.wasQ ?? l.q)) * 10, -5, 5) * 0.5 : 0
    let best = 1e9,
      pick = f.lane
    for (let q = -6.8, most = f.t > er.lip - 12 ? 6.9 : 6; q < 6.9; q += 0.85)
      if (Math.abs(q) < most) {
        let cost =
            0.03 * Math.abs(q - f.lane) +
            0.03 * Math.abs(q - f.q) +
            (f.aim === undefined ? 0 : 0.06 * Math.abs(q - f.aim)),
          wide = m.wide
        for (let t = 0.15; t < 5 && cost < best; t += 0.33) {
          const at = f.t + v * t,
            side = toward(f.q, q, 3.4 * (t - 0.1))
          if (at > goal) break
          for (const k of this.pack) {
            const n = k === c || k.ghost > 0 ? null : k.leap
            if (!n) continue
            const me = k === m,
              gap = Math.abs(n.t + k.speed * t - at),
              x = Math.abs(
                side -
                  (me ? n.q + drift * Math.min(1, t) : gap < 5 ? n.q : toward(n.q, n.aim ?? n.q, 3.4 * t))
              )
            if (gap < 6.5) cost += (me ? 4 : 2) * clamp(((me ? 4.6 : 3.7) - x) / 1.2) * clamp((6.5 - gap) / 2)
          }
          const there = l ? l.t + m.speed * t : 0
          if (there <= at || there > goal) continue
          wide = clamp(wide + 0.33 * (there > er.lip && goal - there > 1.4 * m.speed ? 1.44 : -2.16))
          const me = er.at(there, l.q + drift * Math.min(1, t)),
            a = me.a,
            p = er.at(at, side)
          const w = wide * wide * (3 - 2 * wide),
            look = a + 0.37 * angle(er.at(there + 9).a - a) + w * 0.95 * angle(SHOT - a),
            x = p.x - me.x,
            z = p.z - me.z
          if (z * Math.cos(look) - x * Math.sin(look) < 9 + 7 * w)
            cost += (0.12 + w) * clamp((3.8 - Math.abs(x * Math.cos(look) + z * Math.sin(look))) / 1.4) // in front of the lens
        }
        if (cost < best) {
          best = cost
          pick = q
        }
      }
    return (f.aim = pick)
  }
  drive(c, dt) {
    const T = this.tune,
      rand = this.rand,
      w = c.driver,
      course = this.course,
      own = this.tops[c.id % this.tops.length]
    if (c.rescue) return this.tow(c, dt)
    if ((this.er?.any || !(c.side > 500)) && this.er?.follow(c, course.len)) return this.overLava(c, dt)
    if (this.clock < c.react) {
      c.speed = 0
      return
    }
    if (!c.finished) {
      c.roof = shade(this.course, c.s, c.side, this.clock)
      c.shaded = Math.max(c.roof, c.draft * FIRE.tow)
      const now = heat(
        c,
        dose(this.course, c.s, c.side, this.clock) * (1 - c.shaded),
        dt,
        dt / this.tempo,
        LEVELS.indexOf(this.level)
      )
      if (c.draft > 0.5 && !c.fried) fill(c, FIRE.draft * dt)
      if (now) {
        if (now === 1) c.slide = c.charge = 0
        this.say?.(now === 1 ? 'fry' : 'boot', undefined, 1, c.id + 1)
      }
    }
    if (c.launch) {
      c.launch = false
      this.turbo(c, T.launchTime)
    }
    c.whip = Math.max(0, c.whip - dt)
    c.settle -= dt
    if (c.ghost > 0) c.ghost -= dt
    this.absorb(c)
    let v = Math.sqrt(c.vx * c.vx + c.vz * c.vz)
    c.a = angle(c.a - c.twist) // without a knock. A good driver catches the tail, a poor one only half
    const helm =
      (c.twist || c.swing) && c.knocked > w.react + 0.5 * (1 - this.level.skill)
        ? -clamp(2.4 * c.twist + 0.35 * c.swing, -1, 1) * (0.25 + 0.7 * this.level.skill)
        : 0
    const loose = sway(c, dt, c.load, helm, c.twist ? 0.4 : 1, v, c.fly)
    const go = v > 1 ? Math.atan2(c.vx, -c.vz) : c.a // direction of travel, the nose may differ
    const road = course.road,
      rub = road.rub(c.s, c.side, this.clock, true),
      [left, right] = this.span(c),
      heavy = course.weight ? course.weight(c.vx) : 1,
      g = this.g * heavy,
      on = c.side > 500 ? road.routes.strip(c.side) : null,
      u = on ? on.metre(c.s) : 0,
      W = this.shelf?.swim(c, this.options.level | 0),
      wet = !!W?.wet,
      drop =
        ((on ? on.mix(on.F, u) : this.shelf?.sunk && this.shelf.lower(c.s) > 0 ? 0 : this.F[c.node]) *
          v *
          v) /
        (16 * g)
    c.load = lerp(
      c.load,
      clamp(T.crest[0] - T.crest[1] * drop, 0.35, 1) * (course.weight ? 0.3 + 0.7 * heavy : 1),
      0.24
    )
    const feel = road.feel(c.s, c.side, this.clock, v),
      hold = c.fly || wet ? 1 : feel.hold,
      pace = c.fly || wet ? 1 : feel.pace,
      sand = c.fly || wet ? 0 : feel.drag,
      icy = c.fly || wet ? 0 : feel.ice,
      carry = c.fly ? 0 : feel.carry * (feel.carry < 0 ? CARRY.back : 1),
      lean = c.fly ? 0 : feel.bank || 0
    const dry = grip(v, c.load, hold * (1 - GRIP.shoulder * rub)),
      mu =
        c.fly || wet
          ? Math.max(8, lateral(T, v, c.load, Math.abs(c.drift))) *
            (wet ? EARLY.turn : this.shelf?.falls(c) ? EARLY.fall : T.airborne)
          : Math.max(6, holds(v, c.load, hold * (1 - GRIP.shoulder * rub), Math.abs(c.drift), icy * c.dug))
    c.dug = clamp(c.dug + dt * (Math.abs(c.drift) > 0.5 ? GRIP.dig[0] : -GRIP.dig[1]))

    // Where the driver wants to be.
    this.sample(c, c.s, v * 0.07)
    if (this.dust && !c.fly && c.side < 500) this.dust.seek(c, c.s + v * 0.6, o.d - (c.lean || 0), o.c, dt) // ice on the straights, grip in the bends
    const evade = c.evade === c.evade // out of the way of a bomb, quicker than any other change of lane
    if (evade) c.shift = c.goal = c.evade - o.d
    const free = clamp(o.d + c.shift, left - 0.6, right + 0.6)
    const target = c.lo <= c.hi ? clamp(free, c.lo, c.hi) : (c.lo + c.hi) / 2
    const held = evade || Math.abs(target - o.d - c.shift) > 0.01
    c.shift = toward(c.shift, c.goal, (c.pass ? 4.5 : 1.8) * dt)
    // Held off the line by the road edge or a neighbour, follow the road, not the line's own slant.
    const bend = held ? (on ? on.mix(on.K, u) : this.B[c.node] / course.size) : o.k
    const most =
        evade || (road.routes && (c.side < left - 4 || c.side > right + 4))
          ? 6
          : c.half * target > 0 && c.half * c.side < 1.6
            ? 4.6
            : 2.4,
      e = clamp(c.side - target, -most, most),
      along = c.road + (held ? 0 : Math.atan(o.m)),
      skew = angle(go - along)
    const tight = clamp(1 - o.c * (target - o.d), 0.7, 1.25) // moving inside shortens the radius
    const cruise = c.finished ? 0.74 : 1
    const nerve = w.corner * c.pace * cruise * (1 + c.fault)
    let limit = o.v * nerve * Math.sqrt(tight)
    if (c.side < left - 1.3 || c.side > right + 1.3) limit *= 0.93
    // Ground that changes during the race: what it holds here and in the next second, with room to brake
    if (c.way) limit = this.careful(c, limit, nerve, v)
    if ((road.skin || road.grip) && !c.fly && !c.way) {
      const K = this.plan.lines[c.greed > 0.5 ? 0 : 1].K,
        n = K.length
      for (let q = 0; q < 5; q++) {
        const far = q * 0.26 * v,
          k = Math.abs(K[Math.floor(wrap(c.s + far, course.len) / course.size) % n])
        if (k < 0.004) continue
        const on = road.feel(c.s + far, o.d + c.shift, this.clock + q * 0.26)
        if (on.hold >= 1 && !on.ice) continue
        limit = Math.min(
          limit,
          nerve * Math.sqrt((0.95 * holds(v, 1, on.hold, 1, 0.7 * on.ice)) / k + T.brake * on.hold * far)
        )
      }
    }
    limit = Math.min(limit, c.follow)
    if (this.level === LEVELS[0] && this.er?.shut) {
      const s = c.s % course.len
      if (s > FUNNEL[0] - 46 && s < FUNNEL[1]) limit = Math.min(limit, ROOKIE_TURN * w.corner)
    }

    // Steering: path curvature, damped heading error and lateral error (2.1 rad/s, zeta .95).
    const ask = v * v * bend - 4 * v * Math.sin(skew) - 4.4 * e
    const cap = Math.min(mu, v * 2.4) // slow karts are limited by lock, not grip
    const A = clamp(ask, -cap, cap)
    if (wet)
      c.slide = c.charge = 0 // no tyres, no slide
    else if (!c.fly) {
      const load = Math.abs(A)
      const keep =
        c.slide &&
        hold < 0.97 &&
        v >= 14 &&
        A * c.slide > 0 &&
        Math.abs(ask) > 0.6 * holds(v, c.load, hold, 0)
      if (!c.slide && load > T.driftIn * hold && v > 19 && c.rest <= 0) {
        c.slide = Math.sign(A)
        c.charge = 0
      } else if (c.slide && !keep && (c.charge > 1.02 || load < T.driftOut || v < 14 || A * c.slide < 0)) {
        // full charge: cash it in
        const n = stage(c.charge)
        if (!c.finished && n) {
          this.turbo(c, SLIDE.pay[n - 1])
          fill(c, FIRE.slide[n - 1])
        }
        if (!c.finished && n) this.moved(c, c.charge > 0.94 ? SURGE.big : SURGE.small)
        c.slide = 0
        c.rest = 0.4
      }
    }
    c.rest -= dt
    if (c.slide && !c.fly)
      c.charge +=
        dt *
        T.charge *
        clamp(
          ((on ? on.mix(on.K, u) * 12 : (this.B[c.node] * 12) / course.size) * c.slide - T.arc[0]) / T.arc[1]
        )
    c.drift = toward(c.drift, c.fly ? 0 : c.slide, dt * 4.5)
    const stiff = lerp(T.stiff, T.slide, Math.abs(c.drift))
    // The nose leads the travel by the slip angle that makes this much side force.
    const slip = c.fly ? c.drift * 0.2 : clamp(c.tyre / (stiff * Math.max(v, 8)), -0.5, 0.5)
    const turn = clamp(c.tyre / Math.max(v, 4) + 7 * angle(go + slip - c.a), -T.spin, T.spin)
    c.w += (turn - c.w) * Math.min(1, dt / T.yawLag)
    c.a = angle(c.a + c.w * dt + c.twist)
    // Front wheels: into the corner, or against it once the tail is out.
    c.steer += (clamp((A / 90) * 0.8 - c.drift * 1.15, -1, 1) - c.steer) * Math.min(1, dt * 10)

    // Forces along and across the direction of travel.
    c.tyre += (A - c.tyre) * Math.min(1, dt / T.bite)
    c.tyre = clamp(c.tyre, -mu, mu)
    const spare = Math.sqrt(Math.max(0.08, 1 - (c.tyre / mu) ** 2)) // share of the grip that is free for braking and drive
    c.ay = c.fly ? 0 : c.tyre
    c.wash += (clamp((Math.abs(ask) - cap) / 14) * (c.fly ? 0 : 1) - c.wash) * 0.2
    const sin = Math.sin(go),
      cos = Math.cos(go),
      R = (c.tyre * loose.hold) / Math.cos(lean) + 15 * Math.sin(lean) + loose.turn * v
    const draft = c.draft > 0.4 ? c.draft : 0
    const top = c.burn
      ? 53
      : c.boost > 0
        ? (wet ? W.top - 4 : 0) +
          (T.boostTop + FIRE.push[0] * c.red) * Math.min(1, (0.4 + 0.6 * c.power) * own)
        : (T.top + draft * T.draftTop) *
            (wet && this.level !== LEVELS[0] && this.level !== LEVELS[1] ? 1 : Math.min(1, own * c.power)) *
            cruise *
            pace +
          SURGE.cap * c.surge +
          CARRY.cap * carry +
          (wet ? W.top - 4 : 0)
    let F
    if (c.fly && !wet) F = c.boost > 0 ? T.boostAccel * 0.61 * fade(v, top) : 0
    else {
      if (v > limit + 0.4) F = -Math.min(T.brake, (v - limit) * 9, 0.95 * dry * spare)
      else if (v > top) F = -T.bleed * (v - top)
      else
        F =
          (T.accel + draft * T.draftAccel + (c.boost > 0 ? T.boostAccel : 0) + SURGE.push * c.surge) *
          fade(v, top) *
          (v > limit - 0.3 ? 0.35 : 1)
      if (c.stun) F = Math.min(F, -6)
      if (c.fried) F = Math.min(F, -3)
      if (F > 0 && hold < 0.97) F *= clamp(1.6 - (1.1 * Math.abs(ask)) / Math.max(1, mu)) // gently, where the tyres hold little
      if (F > 0) F = Math.min(F + CARRY.thrust * Math.max(0, carry), dry * (0.45 + 0.75 * spare)) // the driven wheels hold the bend as well
      F -= (T.shoulderDrag * rub + sand) * v
      F -=
        lerp(GRIP.scrub[0], GRIP.scrub[1], Math.abs(c.drift)) *
        Math.abs(R) *
        (1 - 0.45 * icy * Math.abs(c.drift))
      F -=
        clamp(
          course.tide
            ? on
              ? on.mix(on.P, u)
              : this.P[c.node] + course.tide.tilt(c.x, c.z, this.clock)
            : c.vy / Math.max(5, v),
          -0.22,
          0.22
        ) * this.g // hills
    }
    if (F > 0) F *= loose.push
    if (on?.d.haul && !c.fly) {
      const h = on.d.haul(clamp(u / on.long))
      if (h) F = v < h ? Math.max(F, Math.min(32, (h - v) * 6)) : v > h + 7 ? Math.min(F, (h + 7 - v) * 4) : F
    }
    F -= loose.scrub
    settle(
      c,
      c.fly || F < 0 ? 0 : T.accel + (c.boost > 0 ? T.boostAccel : 0),
      c.fly ? 0 : Math.max(0, -F - 4),
      dt
    )
    if (c.fly && on?.d.sky && (c.thrown > 0 || on.hole(u))) {
      if (!(c.thrown > 0)) choose(c, on, road.routes, g, LEVELS.indexOf(this.level), rand)
      const h = aim(c, on, g)
      fly(c, on, h[0], h[1], dt)
      c.tyre = 0
    } else {
      if (c.thrown) c.thrown = 0
      c.vx += (F * sin + R * cos) * dt
      c.vz += (R * sin - F * cos) * dt
      if (wet) {
        c.vx += W.ax * dt
        c.vz += W.az * dt
      }
    }
    if (lean) {
      const a = Math.atan2(c.vx, -c.vz),
        b = a - course.wall.lead(c.s, c.side, a, dt),
        k = Math.hypot(c.vx, c.vz)
      c.vx = k * Math.sin(b)
      c.vz = -k * Math.cos(b)
    }
    if (v > 1 && !c.fly && Math.cos(go - c.a + c.twist) < 0) {
      c.vx *= 0.9
      c.vz *= 0.9
    } // knocked backwards: scrub it off
    c.x += c.vx * dt
    c.z += c.vz * dt
    const s = c.s,
      before = c.side
    this.locate(c)
    const now = c.side > 500 ? road.routes.strip(c.side) : null,
      clear = c.fly || (now && c.y - this.height(c) > 0.45) ? c.y + (c.vy - g * dt) * dt - this.height(c) : 0
    const wall = now
      ? aloft(c, now)
        ? null
        : now.touch(c.x, c.z, clear, reach(c.a - c.road)) || course.data.body?.(now, c, this.clock, this.seed)
      : (this.er && this.er.wall(c, 0)) ||
        (c.gap && road.routes.leaps(c.gap, c.s, c.side) && !road.tall(c.s, c.side)
          ? null
          : road.touch(c.s, c.side, clear, reach(c.a - c.road)))
    if (wall) {
      // the energy rail turns momentum back, as it does for the player
      const q = Math.sign(wall.over),
        d = c.side - wall.back + q * (wall.far || 0),
        line = c.road + wall.turn
      c.x -= d * Math.cos(c.road)
      c.z -= d * Math.sin(c.road)
      c.side -= d
      if (wall.guide || wall.soft) {
        const into = Math.sin(angle(Math.atan2(c.vx, -c.vz) - line)) * q
        if (into > 0) {
          const k = Math.hypot(c.vx, c.vz) * (wall.soft && !wall.high ? 1 - 0.35 * into : 1),
            a = line - q * (wall.soft ? 0.02 : GUIDE_ANGLE)
          c.vx = k * Math.sin(a)
          c.vz = -k * Math.cos(a)
        }
      } else {
        const hit = rail(c, line, q, c.vx, c.vz)
        c.vx = hit.vx
        c.vz = hit.vz
        if (hit.impact > 0) {
          if (hit.impact > 0.12) {
            c.tyre = 0
            c.slide = 0
            c.trick = false
          }
          if (hit.normal > 0.48) c.boost = 0
          if (c.railed <= 0) {
            c.hit = Math.max(c.hit, hit.impact)
            this.hits.note(
              c.id + 1,
              -1,
              hit.impact,
              c.x + hit.x,
              c.y + 0.35,
              c.z + hit.z,
              -q * Math.cos(line),
              -q * Math.sin(line),
              hit.slide,
              hit.spin
            )
          }
          c.railed = 0.5
        }
      }
    }
    if (c.side > 500) c.under = 0
    else if (course.tide && !c.leap) {
      const out = course.tide.bar(c, this.clock)
      if (out) {
        const q = course.at(out.s, out.side)
        c.s = out.s
        c.side = out.side
        c.x = q.x
        c.z = q.z
      }
      c.under = course.tide.under(c.s, c.side, this.clock)
    }
    if (c.draft > 0.4) c.tug += dt
    else if (c.tug) {
      if (c.tug > SURGE.draft && v > 28) this.moved(c, SURGE.shot)
      c.tug = 0
    }
    c.surge = Math.max(0, c.surge - dt / SURGE.fade)
    c.railed -= dt
    c.boost = Math.max(0, c.boost - dt)

    // Height: ramps throw the kart, gravity brings it back.
    const floor = this.height(c)
    c.wet = wet
    v = Math.sqrt(c.vx * c.vx + c.vz * c.vz)
    if (c.way && !c.fly && c.side < 500 && !c.botch) v = this.spring(c, v)
    if (c.fly) {
      if (road.routes && c.vy > 0 && road.routes.over(c.x, c.z, c.y) < c.y + 1.9) c.vy = 0 // the underside of a bridge
      if (road.routes && c.side > 500 && c.y - floor > 2) {
        // the ceiling of a tunnel comes down to meet him, as it does for the player
        const lid = road.routes.lid(c.x, c.z, c.y, floor) - 1.9
        if (lid < c.y - 0.2) {
          if (!(c.railed > 0)) {
            v *= 0.72
            c.vx *= 0.72
            c.vz *= 0.72
            c.boost = 0
            c.trick = c.flip = false
            c.hit = Math.max(c.hit, 0.5)
          }
          c.railed = 0.34
          c.y = Math.max(floor, lid, c.y - 0.5)
          c.vy = Math.min(c.vy, -8)
        }
      }
      if (road.routes && c.crest && c.y - floor > 0.8 && (before > 500 || c.side > 500)) c.crest = false
      if (wet) {
        if (!c.wet) {
          c.vy *= 0.5
          const q = this.shelf.ride.entry(c, c.a)
          const f = this.shelf.ride.dip(c.speed, q) / Math.max(1, c.speed)
          c.vx *= f
          c.vz *= f
          c.trick = false
        }
        this.shelf.sink(c, g, dt, W)
      } else c.vy -= (this.shelf?.pull(c, g) ?? g) * dt
      c.y += c.vy * dt
      c.fly += dt
      const high = c.y - floor
      if (c.crest) {
        // the magnets pull a kart that hopped off a crest straight back
        c.vy -= dt * (6 + Math.max(0, high) * 95)
        if (high > 0.25) c.y = lerp(c.y, floor + 0.25, 0.46)
      } else if (c.flip && high > 0.6) {
        c.flip = false
        c.trick = true
        c.whip = 0.52
      }
      if (c.y <= floor) {
        c.y = floor
        c.fly = 0
        if (!c.crest) c.hit = Math.max(c.hit, clamp(-c.vy / 12))
        c.vy = 0
        if (c.gap) {
          if (laneOf(c.side) === c.gap) {
            if (this.course.road.routes.strip(c.side).d.bend) c.boost = 0
            else this.turbo(c, 0.7)
          }
          c.gap = 0
        }
        const kick = this.meteor?.land(c)
        if (c.trick) this.moved(c, SURGE.land)
        if (kick) this.turbo(c, kick)
        else if (c.trick) this.turbo(c, T.trickTime + Math.min(T.trickCarry, c.boost))
        c.trick = c.crest = c.flip = false
        c.settle = 0.53
      }
    } else if (course.tide && !c.ramp && c.y - floor > 0.35 && course.tide.split(c.s - 1)) {
      // over the edge of a block
      c.fly = dt
      c.crest = false
      c.slide = 0
      c.flip = c.y - floor > 1.6 && rand() < w.flair * this.level.skill
      c.vy = clamp(c.vy, -3, 3) - g * dt
      c.y += c.vy * dt
    } else {
      const fell =
        road.routes &&
        (before > 500 || c.side > 500) &&
        (c.y - floor - c.rise > 0.45 || (c.side > 500 && c.y - floor > 0.02 && road.routes.pit(c))) &&
        !c.ramp // over the edge of a route: he falls as he was going
      if (fell) {
        const W = c.way && this.ways[c.way - 1],
          hop = W && W.hop && !c.botch
        c.fly = dt
        c.crest = false
        c.vy = (hop ? jets(c.vy, v) : clamp(c.vy, this.shelf?.lipped(c) ? -11.5 : -9, 0.3 * v)) - g * dt
        if (hop) c.speed *= 0.955
        c.y += c.vy * dt
        c.slide = 0
      }
      // Magnetic wheels hold the crests, so only ramps let go. The foot must be hit
      // square on; sliding off the side is just a drop.
      else c.vy = clamp((floor - c.y + c.rise) / dt, -15, 15)
      for (let i = 0; i < course.jumps.length; i++) {
        const j = course.jumps[i],
          foot = j.s + T.rampAt,
          on = Math.abs(c.side - j.x) < T.rampHalf
        if (c.ramp === i + 1) {
          const u = near(c.s - foot, course.len) / T.rampLong
          c.rise = clamp(u) * T.rampLong * T.rampAngle
          if (u >= 1 || u < 0 || !on) {
            c.ramp = 0
            c.slide = 0
            if (u >= 1) c.vy = Math.max(3, v * T.rampAngle) + clamp(c.vy - v * T.rampAngle, -2.1, 2.1)
            const lift = u >= 1 && course.data.jet?.(c, this.clock)
            if (lift) this.turbo(c, lift)
            c.y = floor + c.rise
            c.rise = 0
            c.fly = dt
            c.crest = false
            c.flip = u >= 1 && rand() < w.flair * this.level.skill
          }
        } else if (!c.ramp && on && this.crossed(s, c.s, foot)) c.ramp = i + 1
      }
      if (this.meteor && !c.fly && !c.ramp && c.lap === 3) {
        if (this.meteor.take(c, s, v)) {
          c.vy = Math.max(3, v * wedge.slope) + clamp(c.vy - v * wedge.slope, -2.1, 2.1)
          c.y = floor + c.rise
          c.rise = c.slide = 0
          c.fly = dt
          c.crest = false
          c.flip = rand() < w.flair * this.level.skill
        } else c.rise = this.meteor.rise(c)
      }
      if (
        !c.fly &&
        drop > T.crest[2] &&
        v > 25 &&
        !rub &&
        !c.ramp &&
        c.settle <= 0 &&
        c.railed <= 0 &&
        !course.jumps.some((j) => {
          const d = near(c.s - j.s, course.len)
          return d >= -32 && d < 2
        })
      ) {
        c.fly = dt
        c.crest = true
        c.vy = (now ? now.mix(now.P, now.metre(c.s)) : this.P[c.node]) * v + 1.48
        c.y = Math.max(floor + 0.01, c.y + c.vy * dt)
      }
      if (!c.fly && wet && W.ay) {
        c.fly = dt
        c.vy = 6
        c.y += 0.1
        c.crest = false
      }
      if (!c.fly && this.shelf?.edge(s, c)) {
        c.fly = dt
        c.vy = -v * this.shelf.steep()
        c.y += c.vy * dt
        c.crest = c.flip = false
        c.ramp = c.rise = c.slide = 0
      }
      if (!c.fly) c.y = floor + c.rise
      if (now)
        for (const p of now.pads)
          if (
            !course.road.routes.dead(now, p.u) &&
            Math.abs(c.side - p.x) < T.padHalf &&
            this.crossed(s, c.s, p.s - T.padLong)
          )
            this.turbo(c, T.padTime)
      for (let i = 0; i < course.pads.length; i++) {
        // once per strip, at its front edge
        const p = course.pads[i]
        if (Math.abs(c.side - p.x) < T.padHalf && this.crossed(s, c.s, p.s - T.padLong))
          this.turbo(c, T.padTime)
      }
    }
    const current = this.field?.pull(c, s, c.fly ? c.y - floor : 0)
    if (current > c.boost) this.turbo(c, current)
    // (no vents in the road: see Shelf.water)
    // The gates work as they do for the player, but nobody takes them from anybody.
    for (let i = 0; i < course.items.length; i++) {
      const m = course.items[i]
      if (!this.crossed(s, c.s, m.s)) continue
      const d = Math.abs(c.side - m.x),
        h = c.fly ? c.y - floor : 0
      if (d < T.ringHalf && h > T.ringLow && h < T.ringHigh) this.turbo(c, T.ringTime)
    }
    c.speed = c.wasSpeed = v
    c.wasSide = c.side
    c.air = c.fly ? Math.max(0.01, c.y - floor) : 0

    if (this.er?.on) {
      c.safe -= dt
      if (c.safe <= 0 && this.er.struck(c)) {
        // the same bombs and the same price as for the player
        const u = this.er.hurt(v) / Math.max(v, 0.1)
        c.vx *= u
        c.vz *= u
        c.speed = c.wasSpeed = v * u
        c.hit = 1
        c.boost = 0
        c.safe = 2.5
      }
    }
    if (this.er?.burns(c)) {
      // as for the player: back to before the barrier
      c.s = this.er.back(c)
      const q = course.at(c.s)
      Object.assign(c, {
        x: q.x,
        y: q.y,
        z: q.z,
        a: q.a,
        side: 0,
        wasSide: 0,
        vx: 8 * Math.sin(q.a),
        vz: -8 * Math.cos(q.a),
        speed: 8,
        wasSpeed: 8,
        road: q.a,
        ghost: 1.2,
        node: Math.floor(wrap(c.s, course.len) / course.size),
      })
      c.boost = c.fly = c.air = c.vy = c.rise = c.ramp = c.tyre = c.slide = c.shift = c.goal = 0
    }
    // Trouble: first try the other way round, then get towed.
    c.stuck = v < 3.5 ? c.stuck + dt : Math.max(0, c.stuck - 2 * dt)
    c.off =
      Math.abs(c.side) > road.half(c.s) + 4 && rub === 1
        ? c.off + dt * (road.routes && road.limit(c.s, c.side) > road.half(c.s) + 9 ? 0.45 : 1)
        : 0 // where people fall there is room, and he needs a moment
    if (c.stuck > 1.6 && c.ghost <= 0 && c.stuck < 1.7) {
      c.pass = -c.pass
      c.hold = 0
      c.ghost = 1.4
    }
    if (c.stuck > 3.5 || c.off > 1.4) c.rescue = true
    this.mend(c, dt)
  }
  // Broken numbers are mended at once, before the road, another kart or the player's contact code can read them.
  mend(c, dt) {
    const sum = c.x + c.z + c.y + c.a + c.vx + c.vy + c.vz + c.w + c.speed + c.s + c.side + c.air
    if (Number.isFinite(sum)) return false
    c.rescue = true
    c.a = NaN
    this.tow(c, dt)
    return true
  }
  // On a route: he looks at the ground as it will be, and where he gets it wrong he comes too slowly to a leap, or drifts over an open edge
  careful(c, limit, nerve, v) {
    const W = this.ways[c.way - 1],
      r = W?.r
    if (!r) return limit
    const u = r.metre(c.s),
      T = this.tune,
      n = W.K.length
    if (!c.fly && u < r.long)
      for (let q = 0; q < 5; q++) {
        const far = q * 0.26 * v,
          i = Math.floor((W.lead + u + far) / W.h)
        if (i < 0 || i >= n || u + far < 0 || u + far > r.long) continue
        const k = Math.abs(W.K[i])
        if (k < 0.004) continue
        const on = r.feel(u + far, 0, this.clock + q * 0.26, v)
        if (on.hold >= 1 && !on.ice) continue
        limit = Math.min(
          limit,
          nerve * Math.sqrt((0.95 * holds(v, 1, on.hold, 1, 0.7 * on.ice)) / k + T.brake * on.hold * far)
        )
      }
    if (!c.botch && W.least && !c.fly && u > 0) {
      const d = W.edge(u)
      if (d > 0 && d < 52) {
        // before a leap he goes to the middle, where the launch strip lies, and burns what he has if he is too slow
        c.goal = 0
        c.shift -= Math.sign(c.shift) * Math.min(Math.abs(c.shift), 4 / 60)
        if (d < 32 && v < W.least + 3 && c.boost < 0.1 && c.store > FIRE.least && !c.fried) {
          const x = Math.min(c.store, 0.3)
          this.turbo(c, FIRE.full * x)
          c.store -= x
        }
      }
    }
    if (c.botch && W.least) {
      const d = W.edge(u)
      if (d > 0 && d < 46) limit = Math.min(limit, W.least - 2)
    } else if (c.botch && u > c.botch && u < c.botch + 22) {
      const q = !r.wall(u, -1) ? -1 : !r.wall(u, 1) ? 1 : 0
      if (q) c.shift += (q * 7) / 60
      else limit *= 0.8
    }
    return limit
  }
  push(c, x) {
    c.effort = x
    c.pace = corner(x)
    c.power = topAt(x)
  } // the three always move together
  moved(c, x) {
    const n = this.me.moves ? MOVED[this.level.name] : 0
    if (n && this.rand() < n) c.surge = Math.max(c.surge, x)
  }
  turbo(c, time) {
    c.boost = burn(c.boost, time * gainAt(c.effort))
  }
  // Someone outside moved this car: turn the edit into a real shove.
  absorb(c) {
    if (c.side !== c.wasSide) {
      const d = clamp(c.side - c.wasSide, -3, 3)
      c.x += d * Math.cos(c.road)
      c.z += d * Math.sin(c.road)
      c.wasSide = c.side
    }
    if (c.speed !== c.wasSpeed) {
      const v = clamp(c.speed, 0, this.tune.boostTop),
        k = Math.sqrt(c.vx * c.vx + c.vz * c.vz)
      if (k > 0.5) {
        c.vx *= v / k
        c.vz *= v / k
      } else {
        c.vx = v * Math.sin(c.a)
        c.vz = -v * Math.cos(c.a)
      }
      c.wasSpeed = c.speed
    }
  }
  crossed(a, b, s) {
    const len = this.course.len,
      d = near(s - a, len)
    return b > a && d > 0 && d <= b - a
  }
  // A recovery drone carries the kart back at walking-the-dog speed: visible, never a teleport.
  tow(c, dt) {
    c.impactFlight = false
    if (!(c.x === c.x && c.z === c.z && c.a === c.a)) {
      // only broken numbers may jump
      c.s = c.best
      const p = this.course.at(c.s)
      c.x = p.x
      c.z = p.z
      c.y = p.y
      c.a = p.a
      c.node = Math.floor(wrap(c.s, this.course.len) / this.course.size)
      c.w = c.vy = c.steer = c.shift = 0
    }
    this.locate(c)
    const d = this.lineAt(c, c.s) - c.side,
      r = toward(0, d, 12 * dt)
    c.x += r * Math.cos(c.road) + 5 * dt * Math.sin(c.road)
    c.z += r * Math.sin(c.road) - 5 * dt * Math.cos(c.road)
    c.a = angle(c.a + clamp(angle(c.road - c.a), -3 * dt, 3 * dt))
    const y = this.height(c)
    c.y = toward(c.y, Math.abs(d) > 0.5 ? y + 1.2 : y, 5 * dt)
    c.vx = 5 * Math.sin(c.road)
    c.vz = -5 * Math.cos(c.road)
    c.twist =
      c.swing =
      c.spun =
      c.toCome =
      c.vy =
      c.w =
      c.tyre =
      c.ramp =
      c.rise =
      c.slide =
      c.drift =
      c.steer =
      c.boost =
        0
    c.speed = c.wasSpeed = 5
    c.wasSide = c.side
    c.fly = dt
    c.air = Math.max(0.01, c.y - y)
    c.ghost = 1.2
    if (Math.abs(d) < 0.5 && c.y <= y + 0.05) {
      c.rescue = c.crest = c.trick = c.flip = false
      c.air = c.fly = c.stuck = c.off = c.shift = c.goal = 0
      c.y = y
    }
  }

  // Nobody can brake or steer much in the air, so karts that fly close together are eased apart sideways.
  // A rival gives way to the player, never the other way round.
  spread(dt) {
    const len = this.course.len,
      road = this.course.road
    for (const c of this.cars) {
      let want = 0
      if (c.fly && !c.crest && !c.leap && !c.rescue && !(c.ghost > 0) && !(c.side > 500))
        for (const k of this.pack) {
          if (k === c || !k.fly || k.leap || k.ghost > 0 || Math.abs(k.y - c.y) > 2.6) continue
          const ds = Math.abs(near(k.s - c.s, len)),
            d = c.side - k.side
          if (ds < 7 && Math.abs(d) < ROOM)
            want +=
              (Math.sign(d) || (c.id < k.id ? -1 : 1)) *
              (ROOM - Math.abs(d)) *
              clamp((7 - ds) / 2.5) *
              (k === this.me ? 6 : 3.5)
        }
      if (want * c.side > 0 && Math.abs(c.side) > road.half(c.s) - 1.2) want = 0
      c.sway = toward(c.sway, clamp(want, -3.6, 3.6), (want ? 24 : 12) * dt)
      if (c.sway) {
        c.x += c.sway * Math.cos(c.road) * dt
        c.z += c.sway * Math.sin(c.road) * dt
      }
    }
  }

  mass(c) {
    return c.bulk * (this.kit ? this.kit.mass(c) : 1)
  }
  // Rivals among themselves. The player's own contacts are in physics.js, by the same rules
  contact() {
    const p = this.cars
    for (let i = 0; i < p.length; i++)
      for (let j = i + 1; j < p.length; j++) {
        const a = p[i],
          b = p[j]
        if ((a.leap?.fly && b.leap?.fly) || a.ghost > 0 || b.ghost > 0) continue // see overLava
        if (this.hits.pair(a, b, i + 1, j + 1, this.mass(a), this.mass(b)) && this.hits.impact) {
          a.hit = Math.max(a.hit, this.hits.impact)
          b.hit = Math.max(b.hit, this.hits.impact)
        }
      }
  }
}
