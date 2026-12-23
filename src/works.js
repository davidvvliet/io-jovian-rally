// The works ghost: a very good lap by the factory's test driver, driven on this machine from a seed when the trial starts.
// Nothing is recorded, so it always obeys the physics as they are. lab/garage/medals.mjs picks the seed and sets the iridium time with it.
//   drive(course,style,tune,mode,level,watch)    the test driver itself, also behind every medal time
//   haunt(tape,prefs,id)                         adds the works ghost to a tape once you hold gold. tape.turn() steps through the ghosts
import { angle, Course } from './course.js'
import { Race } from './physics.js'
import { racingLine } from './rivals.js'
import { clamp, finishBuild } from './mesh.js'
import { TIMES, SEEDS } from './medaltimes.js'
import { arc } from './field.js'
import { MOVES } from './moves.js'
import { SLIDE, stage } from './slide.js'
import { SPLITS, pick } from './tide.js'
import { homeRun } from './io-line.js'
// drift, extras (launch, banked boost, tricks), brake: what this driver uses. lag, every: reaction and how often they look, in ticks.
// fresh: takes what the last lap adds, the vents, the field line or the slab. care: how much of the errors goes while doing so.
// wise: never slides against the bend. snap, link, clean: uses that move. tricks: how many it dares in a flight, 1 to 3. slip: slipshots in a race. sure: timing error in seconds, as a standard deviation
// hand: a last say over the input, for tests
// nerve: how sharp a bend starts a slide. hold: charge to let go at. shaky: size of the errors
export const WORKS = {
  drift: 1,
  extras: 1,
  brake: 0,
  lag: 5,
  every: 4,
  slack: 0.06,
  hold: 0.95,
  nerve: 0.42,
  shaky: 0.5,
  fresh: 1,
  care: 1,
}
// What the works driver can do with the skill moves
export const SKILLED = { wise: 1, hold: 1.15, snap: 1, link: 1, tricks: 3, clean: 1, sure: 0.04 }
// Reads the tide: which half of a split road he takes, chosen once 95 m before it, and whether the short cut is dry. Style for drive(), empty where there is no tide
export function tidal(c) {
  if (!c.tide) return {}
  const kept = {},
    L = c.len,
    f = c.road.fork,
    wrap = (n) => ((n % L) + L) % L,
    dry = (p) => {
      const t = c.clock + Math.max(0, 1110 - (p.s % L)) / Math.max(25, p.speed)
      return !f.shut?.(t)
    }
  return {
    cut: 0,
    home: c.id ? undefined : homeRun,
    half: (w, x, p) => {
      if (f && w > f.from - 40 && w < f.to && (kept['cut' + Math.floor(p.s / L)] ??= dry(p)))
        return w < f.from - 12
          ? 6.2
          : w < f.from + 45
            ? Math.max(6.2, c.road.mix(c.road.C, w + 9) + 3.4)
            : c.road.mix(c.road.C, w) + 0.8
      for (let k = 0; k < SPLITS.length; k++) {
        const q = SPLITS[k],
          d = q.from - wrap(p.s),
          near = d - L * Math.round(d / L),
          at = ((((w - q.from + L / 2) % L) + L) % L) - L / 2
        if (
          near > 95 ||
          (wrap(p.s) > q.to && near < 0) ||
          near < q.from - q.to ||
          at < -65 ||
          (w > q.to + 2 && at > 0)
        )
          continue
        const v = Math.max(25, p.speed),
          side = (kept[k + '/' + Math.round((p.s + near - q.from) / L)] ??= pick(
            k,
            c.clock + Math.max(0, near) / v,
            v
          ))
        if (side) {
          const b =
            Math.atan2(Math.sin(c.at(w + 12).a - c.at(w - 12).a), Math.cos(c.at(w + 12).a - c.at(w - 12).a)) /
            24
          return side * 4.6 - b * 110
        } // on the outside of a bend he aims further out, or he would cut the corner into the step
      }
      return null
    },
  }
}
// Courses that he drives on the rivals' line: how much of it, how much of their speed, how sharp a bend starts a slide there
const OWN = { 1: { line: 0.5, top: 1, nerve: 0.3 } }
export const line = (seed) => ({ ...WORKS, ...SKILLED, seed, pads: seed & 1, cut: (seed >> 1) & 1 })
const noise = (seed) => () => {
  seed = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  seed ^= seed + Math.imul(seed ^ (seed >>> 7), 61 | seed)
  return ((seed ^ (seed >>> 14)) >>> 0) / 4294967296 - 0.5
}
export function drive(c, s, tune = {}, mode = 'trial', level = 1, watch) {
  // A works run shares baked geometry with the live trial, but must never
  // leave its finished eruption on the player's road.
  const { deck, leap, clock } = c
  try {
    return simulate(c, s, tune, mode, level, watch)
  } finally {
    c.deck = deck
    c.leap = leap
    c.clock = clock
  }
}
const simulate = (...a) => finishBuild(steps(...a))
function* steps(c, s, tune, mode, level, watch) {
  const r = new Race(c, mode, level, s.event || (() => {}), s.race ?? 932, tune),
    p = r.player,
    er = r.eruption,
    seen = [],
    marks = [],
    rnd = noise((s.seed ?? 1) * 7919 + c.id)
  const home = s.home?.(r, c, s.seed) // drives instead of the hands below
  const L2 = 2 * c.len,
    hands = home
      ? null
      : s.snap || s.link || s.clean || s.tricks > 1 || s.slip || s.wise
        ? skilled(s, r, c)
        : null
  let f = null,
    steer = 0,
    drift = false,
    brake = false,
    n = 0,
    slides = 0,
    duds = 0,
    was = 0,
    held = 0
  const own = s.care && OWN[c.id],
    Q = own && racingLine(c).lines[0],
    plan = (A, d) => {
      const x = (((d % c.len) + c.len) % c.len) / c.size,
        i = Math.floor(x),
        a = A[i % A.length]
      return a + (A[(i + 1) % A.length] - a) * (x - i)
    }
  const shaky = s.shaky || 0,
    nerve = own?.nerve ?? s.nerve ?? 0.45,
    look = s.look ?? 0.55
  let slow = 0,
    miss = 0,
    sharp = 1 // this moment's errors: late, off line, corner misjudged
  watch?.(p, r)
  for (; !r.done && n < 14400; n++) {
    if (n % 60 === 59) yield
    if (shaky && n % 45 === 0) {
      slow = Math.round(shaky * 8 * (rnd() + 0.5))
      miss = shaky * 0.16 * rnd()
      sharp = 1 + shaky * 0.7 * rnd()
    } // held for about one corner
    if (n % s.every === 0) {
      f = s.fresh && p.lap === 3 && (s.news || NEWS)[c.id]
      if (f && (p.s - L2 < f.from || p.s - L2 > f.gone)) f = null
      const danger = er?.on && er.threats(p.s, p.speed, marks).length // looks nearer then, to be exact
      const far = Math.max(9, p.speed * look) * (danger ? 0.7 : 1),
        u = p.s + far,
        on = er?.on && p.leap,
        q =
          (er?.on && er.aim(p, far)) ||
          c.at(
            u,
            danger
              ? dodge(p, c, lane(c, p, u, s), marks)
              : f
                ? steerTo(f, p.s - L2, u - L2, p.side, lane(c, p, u, s))
                : (hands?.lane(u) ??
                  (own
                    ? clamp(own.line * plan(Q.D, u), 2 - c.road.limit(u, -1), c.road.limit(u, 1) - 2)
                    : lane(c, p, u, s)))
          )
      const e = angle(Math.atan2(q.x - p.x, -(q.z - p.z)) - p.heading),
        bend = Math.abs(
          on ? angle(er.at(on.t + 30).a - er.at(on.t).a) : angle(c.at(p.s + 30).a - c.at(p.s).a)
        )
      const E = f ? 1 - (s.care || 0) : 1
      seen.push([
        Math.max(seen.at(-1)?.[0] || 0, n + Math.round((s.lag + slow) * E)),
        e + miss * E,
        f && !f.slide ? 0 : bend * (1 + (sharp - 1) * E),
      ])
    }
    if (seen.length && seen[0][0] <= n) {
      const [, e, bend] = seen.shift()
      drift = !!s.drift && (drift ? p.charge < s.hold && bend > 0.12 : bend > nerve)
      steer = Math.abs(e) > s.slack ? Math.sign(e) : 0
      brake = !!s.brake && bend > (s.late ?? 0.85) && p.speed > 35
    }
    const e = s.fresh && p.lap === 3 && (s.news || NEWS)[c.id]?.ease,
      easing = e && !p.air && p.s - L2 > e[0] && p.s - L2 < e[1] && p.speed > e[2]
    const inp = {
      gas: true,
      steer,
      brake: brake || !!easing,
      drift,
      jump: !!s.extras && p.air > (f?.air || 1) && !p.trick,
      boost: !!s.extras && p.cells === 5 && !p.boost && !saves(er, p, c),
      launch: !!s.extras && !n && (!shaky || rnd() > -0.2),
    }
    const way = hands?.(inp)
    if (way) drift = way > 0
    if (
      own &&
      !p.way &&
      !p.air &&
      !p.wet &&
      !p.leap &&
      p.speed > own.top * plan(Q.V, p.s + 0.15 * p.speed) + (p.drift ? 3 : 1)
    ) {
      inp.gas = false
      inp.brake = !p.drift
    }
    if (home) home(inp, p, n)
    s.hand?.(inp, p, n)
    r.step(inp)
    watch?.(p, r)
    if (p.drift && !was) slides++
    if (!p.drift && was && held < 0.56) duds++
    held = p.charge
    was = p.drift
  }
  return { time: r.done ? r.time : Infinity, slides, duds, place: r.place }
}
// The new line of the last lap: Ganymede's field, Callisto's slab. Metres of that lap: from, there, until, gone.
// at: metres right of the centre. fix: how hard to steer back by what is missing. slide: whether to drift there.
// ease: after the slab's long boost, slow down to this between here and there, or the next bend throws the gain away. Found by lab/garage/b11/search.mjs
export const NEWS = {
  // 1, Europa: none any more, the shelf has broken there
  2: { from: 1790, there: 1846, until: 1908, gone: 1945, at: (d) => arc(d) - 0.5, fix: 0.4, slide: 0 },
  3: {
    from: 605,
    there: 634,
    until: 655,
    gone: 690,
    at: () => 3.6,
    fix: 0.7,
    slide: 1,
    air: 0.5,
    ease: [760, 800, 44],
  },
}
// The hands of a driver who knows the skill moves. Changes the input of this tick, returns 1 when it starts a slide of its own, -1 when it lets go of one
export function skilled(s, r, c) {
  const p = r.player,
    m = r.moves,
    rnd = noise((s.seed ?? 1) * 104729 + c.id + 77),
    off = () => (rnd() + rnd() + rnd()) * 2 * (s.sure ?? 0)
  let was = 0,
    charge = 0,
    aim = 0,
    air = 0,
    touch = 0,
    guess = 0,
    done = 0,
    side = 0,
    car = null
  const hands = (i) => {
    let way = 0
    if (p.drift && !was) {
      aim = MOVES.snap / 2 + off()
    }
    const b = p.leap ? 0 : angle(c.at(p.s + 26).a - c.at(p.s + 2).a)
    if (
      s.link &&
      !p.drift &&
      !p.air &&
      m.free < Math.max(0.45, MOVES.link) &&
      Math.abs(b) > 0.16 &&
      Math.sign(b) === -m.dir
    ) {
      // flick: steer over, and slide once the wheels follow
      i.steer = Math.sign(b)
      if ((i.drift = p.steer * b > 0 && Math.abs(p.steer) > 0.19)) way = 1
    }
    // Nobody holds a slide against the bend, or starts one while countersteering
    if (s.wise && b * b > 0.01 && i.drift && (p.drift ? p.drift * b < 0 : p.steer * b < 0)) {
      i.drift = false
      if (p.drift) way = -1
    }
    if (s.snap && p.drift && i.drift) {
      const rate = (p.charge - charge) * 60,
        n = stage(p.charge),
        arc = (q) => angle(c.at(q + 6).a - c.at(q - 6).a) * p.drift
      let left = 0
      while (left < 2.5 && arc(p.s + p.speed * left) > SLIDE.arc[0] + 0.02) left += 0.1
      const more = n < 3 && p.charge + Math.max(rate, 0.6) * left * 0.9 > SLIDE.at[n]
      if (n && !more && (p.charge - SLIDE.at[n - 1]) / Math.max(rate, 0.3) >= aim) {
        i.drift = false
        way = -1
      } else if (more || (n && aim > 0)) i.drift = true
    }
    was = p.drift
    charge = p.charge
    if (p.air > 0) {
      const g = c.gravity * 3.5,
        v = (p.air - air) * 60,
        left = air ? (v + Math.sqrt(Math.max(0, v * v + 2 * g * p.air))) / g : 9 // seconds to the ground
      if (!air) {
        touch = MOVES.clean / 2 + off()
        guess = 3 * off()
        done = 0
      }
      if (p.rampFlight && s.tricks > 1) {
        if (p.trick && p.stunts < s.tricks && p.stunts) {
          let need = m.left + MOVES.turn[p.stunts]
          for (let k = p.stunt; k < p.stunts; k++) need += MOVES.turn[k]
          if (m.last > MOVES.beat + 0.02 && flight(g) + guess > need + 0.15) i.jump = true
        }
      }
      if (s.clean && !done && left <= touch && m.flew > 0.2) {
        done = 1
        i.jump = true
      }
    }
    air = p.air
    if (s.slip) draft()
    return way
  }
  // Seconds to the ground from here. Whoever has driven a ramp before knows where it comes down
  function flight(g) {
    if (p.leap) return Math.max(0, ((r.way ?? r.eruption).last - p.leap.t) / Math.max(20, p.speed) - 0.3)
    for (let t = 0.1; t < 8; t += 0.1) {
      const q = c.at(p.s + p.speed * t, p.side),
        y = p.y + p.vy * t - (g * t * t) / 2 - 0.32
      if (y < Math.max(c.ground(q.x, q.z), c.ground(p.x + p.vx * t, p.z + p.vz * t))) return t - 0.05
    }
    return 8
  }
  // Whoever is close behind a kart anyway stays there for the second it takes, then pulls out to the roomier side
  function draft() {
    car = null
    let best = 17
    for (const k of r.cars) {
      const d = k.s - p.s - Math.round((k.s - p.s) / c.len) * c.len
      if (d > 3 && d < best && !k.finished && Math.abs(k.side - p.side) < (side ? 6 : 3.6)) {
        best = d
        car = k
      }
    }
    if (!car || (p.draftTime < 0.1 && !side)) side = 0
    if (car && p.draftTime >= MOVES.draft + 0.05 && !side)
      side = (p.side - car.side || -car.side) > 0 ? 1 : -1
    if (side && car && Math.abs(car.side + side * 4.2) > (c.road?.limit(p.s, side) ?? 9) - 1.5) side = -side
    if (side && !p.draftTime) side = 0
  }
  hands.lane = (u) =>
    car && (side || p.draftTime > 0.25) && Math.abs(angle(c.at(p.s + 34).a - c.at(p.s).a)) < 0.3
      ? clamp(car.side + side * 4.2, 2 - (c.road?.limit(u, -1) ?? 9), (c.road?.limit(u, 1) ?? 9) - 2)
      : undefined
  return hands
}
const ease = (q) => {
  q = clamp(q)
  return q * q * (3 - 2 * q)
}
function steerTo(f, here, ahead, side, x) {
  const w = (d) => ease((d - f.from) / (f.there - f.from)) * ease((f.gone - d) / (f.gone - f.until))
  return x + (f.at(ahead) - x) * w(ahead) + f.fix * w(here) * (f.at(here) - side)
}
// The eruption: a full battery is kept for the end of the deck once the leap is near, as the board over it says
const SAVE = 800
function saves(er, p, c) {
  if (!er?.on) return false
  const d = p.s % c.len
  return p.leap ? !p.leap.fly && p.leap.t < er.lip - 24 : d > 1070 - SAVE && d < 1070
}
// Lava bombs: read the marks on the road and take the nearest clear lane, as the rivals do
function dodge(p, c, x, marks) {
  const left = 2 - c.road.limit(p.s, -1),
    right = c.road.limit(p.s, 1) - 2
  let best = 1e9,
    pick = x
  for (let i = 0; i <= 16; i++) {
    const y = left + ((right - left) * i) / 16
    let cost = Math.abs(y - p.side) + 0.3 * Math.abs(y - x)
    for (const b of marks) cost += 60 * clamp((b.r + 2.4 - Math.abs(y - b.side)) / 1.1)
    if (cost < best) {
      best = cost
      pick = y
    }
  }
  return pick
}
// How far from the centre line to aim at u: the shortcut if this driver takes it, else the next pad or ramp if that is part
// of the plan. Always inside what the road allows there
function lane(c, p, u, s) {
  const L = c.len,
    w = ((u % L) + L) % L,
    f = c.road?.fork
  let x = 0
  if ((typeof s.cut === 'function' ? s.cut(p, c) : s.cut) && f && w > f.from - 45 && w < f.to)
    x = (w > f.from && c.road.mix(c.road.C, w)) || f.side
  else if (s.pads) {
    let near = 1e9
    for (const j of [...c.pads, ...c.jumps]) {
      const d = (((j.s - p.s) % L) + L) % L
      if (d > 4 && d < p.speed * 1.5 && d < near) {
        near = d
        x = clamp(j.x, -6, 6)
      }
    }
  }
  if (s.half) x = s.half(w, x, p, c) ?? x
  return c.road ? clamp(x, 2 - c.road.limit(w, -1), c.road.limit(w, 1) - 2) : x
}
// Ten frames a second, like a recorded tape. The clock is stretched by a hair where needed, so the ghost always finishes on the iridium time
// It drives on a course of its own, so nothing it does can reach the player's, and the last lap is kept for the next go
let made = {}
export function worksLap({ id }) {
  begin(id)
  if (made.work) {
    made.lap = finishBuild(made.work)
    made.work = null
  }
  return made.lap
}
const begin = (id) => {
  if (made.id !== id) made = { id, work: run(new Course(id)) }
}
const later = (f) =>
  globalThis.requestIdleCallback
    ? requestIdleCallback((d) => f(d.didTimeout ? 14 : 6), { timeout: 100 })
    : setTimeout(f, 20)
function some(id, ms = 6) {
  begin(id)
  const end = performance.now() + ms
  while (made.work && performance.now() < end) {
    const r = made.work.next()
    if (r.done) {
      made.lap = r.value
      made.work = null
    }
  }
  if (made.work)
    later((ms) => {
      if (made.id === id && made.work) some(id, ms)
    })
}
// Ready before the start button is pressed, if there is time
export const warm = (prefs, id) => {
  if ((prefs.medals?.[id] || 0) >= 3) later(() => some(id))
}
function* run(c) {
  const log = [],
    { time } = yield* steps(c, { ...line(SEEDS[c.id]), ...tidal(c) }, {}, 'trial', 1, (p) =>
      log.push([p.s, p.x, p.y, p.z, p.a])
    )
  const goal = TIMES[c.id]?.[3],
    out = []
  if (!Number.isFinite(time) || !goal) return
  for (let i = 0; i / 10 <= goal + 0.1; i++) {
    const u = Math.min(log.length - 1, (i * 6 * time) / goal),
      k = Math.min(log.length - 2, Math.floor(u)),
      f = u - k,
      a = log[k],
      b = log[k + 1]
    const [s, x, y, z] = a.map((v, j) => v + (b[j] - v) * f)
    out.push({ s, x, y, z, a: a[4] + angle(b[4] - a[4]) * f })
  }
  return out
}
const NAMES = { own: 'Your ghost', works: 'Works ghost', off: 'Ghost off' }
export function haunt(tape, prefs, id) {
  const all = {
    own: tape.best?.length && { best: tape.best, kart: tape.kart },
    works: (prefs.medals?.[id] || 0) >= 3 && { best: worksLap(tape.course), kart: 0, ink: '.86,.40,.06' },
  }
  if (!all.works?.best) delete all.works
  if (!all.own) delete all.own
  const list = [...Object.keys(all), 'off']
  const set = (m) => {
    tape.mode = m
    tape.show = m !== 'off'
    tape.cursor = 0
    const g = all[m]
    if (g) {
      tape.best = g.best
      tape.kart = g.kart
      tape.ink = g.ink
    }
  }
  if (list.length > 1)
    set(
      list.find((m) => m !== 'off' && m === prefs.ghost) ||
        (all.works && prefs.medals[id] < 4 ? 'works' : list[0])
    )
  tape.turn = () => {
    set(list[(list.indexOf(tape.mode) + 1) % list.length])
    prefs.ghost = tape.mode
    return NAMES[tape.mode]
  }
}
