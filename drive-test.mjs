// Offline. Run with "node drive-test.mjs" from the source directory.
// This exercises the same Race.step and held digital controls as the game.
// The lap drivers have no DOM, playback clock, direct kart movement or access to the rivals' plan.
import assert from 'node:assert/strict'
import { Course, COURSES, RUNS, STEP, angle, registerRuns, wrap } from './src/course.js'
import { Race } from './src/physics.js'
import { CLOCK } from './src/tide.js'
import { recordId, recordVersion } from './src/ghost.js'
import { worksLap } from './src/works.js'
import { arc } from './src/field.js'
import { gapShape } from './src/clefts.js'
import { bonusData } from './src/bonus.js'
import { wrongWay } from './src/ui.js'
import { KARTS, choose, player, kartOf } from './src/karts.js'
import { CUP, recordCup, trophy } from './src/cups.js'
import { TIMES } from './src/medaltimes.js'
import { earn, won, medalCount } from './src/medals.js'

const gas = { gas: true, brake: false, drift: false, jump: false, steer: 0 }
const clamp = (x, a, b) => Math.min(b, Math.max(a, x))
const distance = (s, p, L) => wrap(s - p + L / 2, L) - L / 2
const round = (n) => +n.toFixed(2)
// For two wide cross sections at a bend, circles around the centre
// samples may overlap even when the actual ribbon is well separated.
// Test separation along each section's tangent before accepting it.
function separated(c, a, b) {
  const x = c.dx(b.x - a.x),
    z = b.z - a.z
  const along = x * Math.sin(a.a) - z * Math.cos(a.a)
  const cross = Math.sin(a.a - b.a)
  return (
    Math.min(Math.abs(along - b.left * cross), Math.abs(along + b.right * cross)) > a.margin &&
    (along - b.left * cross) * (along + b.right * cross) > 0
  )
}
// Check every course in both directions of the mapping used by physics.
function geometry(c) {
  const { nodes, count, size, len, road } = c
  const spans = nodes.map((p, i) => {
    const s = i * size,
      left = road.limit(s, -1),
      right = road.limit(s, 1)
    return { ...p, left, right, max: Math.max(left, right), margin: size }
  })
  const tag = c.data.name + ' / ' + c.data.track
  let radius = Infinity,
    closest2 = Infinity,
    rotation = 0
  assert(Number.isFinite(len) && len > 100 && c.gravity > 0, tag)
  for (const { s, x } of [...c.items, ...c.pads, ...c.jumps])
    assert(
      s > 0 && s < len && !road.wall(s, x) && (Math.abs(x) < road.half(s) || road.lane(s, x)),
      tag + ' misplaced pickup'
    )
  assert(c.rings.length <= c.jumps.length, tag + ' more rings than ramps')
  for (let i = 0; i < count; i++) {
    const p = nodes[i],
      q = nodes[(i + 1) % count]
    assert(Math.abs(Math.hypot(c.dx(p.x - q.x), p.z - q.z) - size) < 0.05, tag + ' degenerate segment')
    const bend = angle(q.a - p.a)
    rotation += bend
    const width = road.half(i * size),
      a = spans[i]
    assert(width > 0 && width < a.left && width < a.right, tag + ' invalid width')
    assert(
      Math.abs(bend) *
        Math.max(road.limit(i * size, Math.sign(bend)), road.limit((i + 1) * size, Math.sign(bend))) <
        size,
      tag + ' folded inner edge'
    )
    radius = Math.min(radius, size / Math.abs(bend))
    // Check that nonadjacent stretches can't share the same rail. Allow
    // an extra full sample spacing for features between the test points.
    for (let j = i + 16; j <= Math.min(count - 1, count + i - 16); j++) {
      const r = nodes[j]
      const d2 = c.dx(p.x - r.x) ** 2 + (p.z - r.z) ** 2,
        b = spans[j]
      closest2 = Math.min(closest2, d2)
      if (d2 <= (a.max + b.max + size) ** 2)
        assert(separated(c, a, b) || separated(c, b, a), tag + ' overlapping branches ' + i + ' and ' + j)
    }
    // Include the start seam, shoulder offsets and a continuous second lap.
    const s = i * size + len
    for (const lane of [-a.left, -width, 0, width, a.right]) {
      const { x, z, y } = c.at(s, lane),
        back = c.project(x, z, s - 0.8)
      assert(
        Number.isFinite(y) && Math.abs(back.s - s) < 1.2 && Math.abs(back.side - lane) < 0.12,
        tag + ' incorrect progress at node ' + i
      )
    }
  }
  const gap = Math.sqrt(closest2)
  // A slide onto a paved apron should keep full grip up to its outer rail.
  for (const [q, start, end, kind] of road.data?.edges ?? []) {
    if (kind !== 'apron') continue
    const s = (start + end) / 2,
      limit = road.limit(s, q),
      side = q * (limit - 0.1)
    assert(road.kind(s, q) === 'apron' && Math.abs(side) > road.half(s), tag + ' missing apron')
    assert(!road.wall(s, side) && road.rub(s, side) === 0, tag + ' blocked or loose apron')
    assert(road.wall(s, q * (limit + 0.1)), tag + ' missing apron rail')
  }
  // The crevasse runs diagonally. Check both edges of the pavement as
  // well as the centre so a wider approach cannot outgrow the slab.
  if (c.id === 1) {
    const shape = gapShape(c)
    assert(shape, tag + ' missing ice bridge')
    const { s, span } = shape.g
    const start = Math.floor((s - span) / size) * size,
      end = Math.ceil((s + span) / size) * size
    for (const q of [-1]) assert.equal(road.kind(s, q), 'bridge', tag + ' missing bridge rail')
    const samples = Math.ceil((2 * span) / 0.25)
    for (let step = -samples; step <= samples; step++) {
      const t = s + (step * 2 * span) / samples,
        width = road.half(t)
      for (let i = -16; i <= 16; i++) {
        const p = c.at(t, (width * i) / 16)
        const overGap = shape.near(p.x, p.z, 0)
        if (step === 0) assert(overGap, tag + ' bridge and crevasse misaligned')
        if (overGap) assert(t >= start && t <= end, tag + ' crevasse extends beyond bridge')
      }
    }
  }
  if (road.fork) {
    for (let s = road.island[0] + 0.2; s < road.island[1]; s += 0.5) {
      const [a, b] = road.gate(s)
      assert(a >= road.half(s) && b > a && road.limit(s, 1) > b, tag + ' island outside road')
      assert(!road.wall(s, (a + b) / 2, 4), tag + ' invisible wall over island')
      assert(road.wall(s, road.limit(s, 1) + 1, 4), tag + ' missing outer rail in flight')
      for (const side of [a + 0.25 * (b - a), b - 0.25 * (b - a)]) {
        const hit = road.wall(s, side)
        assert(hit && Number.isFinite(hit.turn) && !road.wall(s, hit.back), tag + ' invalid island contact')
      }
    }
  }
  assert(Math.abs(Math.abs(rotation) - (c.turn ? 0 : 2 * Math.PI)) < 0.001, tag + ' open or tangled spline')
  return { radius, gap }
}

// Six decisions per second, with a further 100 ms between seeing a turn
// and pressing a key. Aim towards the apex unless a ramp or bonus is visible.
// The maximum preview is 42 metres (less than one second at boost speed).
function driver(c, drift) {
  const targets = [...c.jumps, ...c.pads]
  let lit = false
  return (p) => {
    const speed = clamp(p.speed, 12, 53)
    const route = p.side > 500 ? 1000 * Math.floor((p.side + 500) / 1000) : 0 // he may have rolled onto a route: then he drives along that one
    const at = (d) => (route ? c.road.routes.way(p, d).a : c.at(p.s + d).a)
    const road = { a: at(0) }
    const nearTurn = angle(at(speed * 0.32) - road.a) / 0.32
    const turn = angle(at(speed * 0.72) - road.a) / 0.72
    let lane = route || clamp(turn * 3, -3, 3)
    if (!route)
      for (const point of targets) {
        const d = distance(point.s, p.s, c.len)
        if (d < 0 || d > 42) continue
        lane = point.x
        break
      }
    const aim = angle(road.a - p.heading) + Math.atan2(lane - p.side, speed * 0.46)
    const want = 4 * aim + 0.74 * nearTurn + 0.23 * turn - 0.35 * p.steer - 0.35 * p.drift
    const steer = Math.abs(want) > 0.44 ? Math.sign(want) : 0
    const slide =
      drift &&
      p.air < 0.01 &&
      (p.drift ? p.drift * turn > 0.12 && p.charge < 0.97 : steer * turn > 0.48 && p.speed > 17)
    const brake = Math.abs(turn) > 1.1 && speed > 34
    const ramp = c.jumps.some((j) => {
      const d = distance(j.s, p.s, c.len)
      return d > -8 && d < 60
    })
    lit = (p.red > 0.3 || (lit && p.red > 0)) && !brake && !ramp
    return { ...gas, steer, drift: slide, brake, boost: lit && !p.lit, burn: lit }
  }
}

function drive(c, level, style) {
  const events = {}
  const airborneHits = []
  const r = new Race(c, 'race', level, (e, label) => {
    const key = e === 'boost' ? label : e
    events[key] = (events[key] || 0) + 1
    if (e === 'crash' && r.player.air > 0.1) airborneHits.push(Math.round(wrap(r.player.s, c.len)))
  })
  const choose = driver(c, style === 'pilot')
  let keys = gas,
    pending = gas,
    ticks = 0,
    off = 0,
    slides = 0,
    air = 0,
    draft = 0
  const p = r.player,
    tag = [c.data.name, c.data.track, level, style].join(' / ')
  const budget = (r.laps * c.len) / (9 * STEP)
  assert.equal(r.cars.length, 5)
  for (; !r.done && ticks < budget; ticks++) {
    if (style !== 'gas' && ticks % 10 === 0) pending = choose(p)
    if (ticks % 10 === 6) keys = pending
    const prev = p.s,
      put = events.reset || 0
    r.step(keys)
    assert(Number.isFinite(p.s + p.x + p.y + p.z + p.speed), tag)
    assert(Math.abs(p.s - prev) < 10 || events.reset > put, tag + ' jumped branch')
    assert((c.id === 1 && p.leap) || !c.road.wall(p.s, p.side, p.air), tag + ' escaped rail')
    if (c.road.rub(p.s, p.side) > 0.5) off++
    if (p.drift) slides++
    if (p.air > 0) air++
    if (p.draft > 0.5) draft++
  }
  assert(r.done, tag + ' timeout')
  assert.equal(r.times.length, r.laps)
  assert.equal(events.win, 1)
  assert.equal(events.lap || 0, r.laps - 1)
  assert.equal(r.cpu.me.finished, true)
  assert.equal(r.time, r.cpu.me.time, tag + ' timing mismatch')
  assert(Math.abs(ticks * STEP - r.time) <= STEP + 0.00001, tag + ' crossing outside finish tick')
  assert(Math.abs(r.times.reduce((a, b) => a + b, 0) - r.time) < 1e-6, tag + ' split mismatch')
  const position = r.place,
    end = r.time
  r.step(gas)
  assert.equal(r.time, end)
  assert.equal(events.win, 1)
  // Actual finish times, even for rivals behind the player at the flag.
  for (let i = 0; i < budget && r.cars.some((k) => !k.finished); i++) r.cpu.step(STEP)
  assert(
    r.cars.every((k) => k.finished && k.time > 0 && k.bestLap > 0),
    tag + ' stuck rival'
  )
  const times = r.cars.map((k) => k.time).sort((a, b) => a - b)
  assert.equal(r.cpu.me.place, position)
  assert(
    r.cpu.results().every((x, i, a) => x.place === i + 1 && (!i || x.time >= a[i - 1].time)),
    tag + ' podium'
  )
  const jumps = events.jump || 0,
    rings = events.ring || 0,
    gates = c.rings.length * r.laps
  const drift = (events['Drift boost'] || 0) + (events['Super drift'] || 0)
  assert(rings <= gates && rings <= jumps && jumps <= (events.land || 0) + 1, tag + ' invalid flight count')
  if (style !== 'pilot') assert.equal(slides + drift, 0)
  return {
    id: c.id,
    level,
    style,
    secs: round(end),
    pos: position,
    firstCPU: round(times[0]),
    lastCPU: round(times.at(-1)),
    wall: events.crash || 0,
    bump: events.bump || 0,
    offPct: round((100 * off) / ticks),
    slideSec: round(slides * STEP),
    drift,
    jumps,
    rings,
    gates,
    airSec: round(air * STEP),
    draftSec: round(draft * STEP),
    pads: events['Launch strip'] || 0,
    cells: events.star || 0,
    airborneHits: airborneHits.join(','),
  }
}

// The driver never taps jump. Exercise that input separately on Io's straight.
function controls(c) {
  const events = []
  const r = new Race(c, 'solo', 1, (e) => events.push(e))
  assert.equal(r.cars.length, 0)
  for (let i = 0; i < 35; i++) r.step(gas)
  r.step({ ...gas, jump: true })
  for (let i = 0; i < 12; i++) r.step(gas)
  assert(r.player.air > 0.1)
  r.step({ ...gas, jump: true })
  for (let i = 0; i < 120; i++) r.step(gas)
  assert.equal(events.filter((e) => e === 'jump').length, 1)
  assert(events.includes('land'))
  const s = r.player.s
  r.reset()
  assert.equal(r.player.s, s)
  assert(
    Math.abs(r.player.side) < r.course.road.half(r.player.s),
    'reset puts him back on the road, side ' + r.player.side
  )
  assert.equal(r.player.air, 0)
  const reverse = { ...gas, gas: false, brake: true }
  for (let i = 0; i < 180; i++) r.step(reverse)
  assert(r.cpu.wrongWay && r.player.s < s)
  assert.equal(wrongWay(r), false, 'reverse should not trigger the warning')
  const road = c.at(r.player.s)
  const oncoming = { ...r.player, heading: road.a + Math.PI, speed: 16 }
  assert.equal(wrongWay({ ...r, player: oncoming }), true, 'wrong heading should trigger the warning')
  assert.equal(r.times.length, 0)
}

// Same centre-line aim each tick. Only the pedal and drift inputs change.
// Use time trials so traffic and Rookie assistance cannot decide the result.
// One time trial, same centre-line aim. style: gas, brake or slide
function pace(c, style, off = 0) {
  let hits = 0,
    slide = false,
    up = null
  const flown = [],
    L = c.len // where he took off and came down: nobody brakes in the air
  const r = new Race(c, 'trial', 1, (k, l) => {
      if (k === 'crash' && l !== 'Lava bomb' && !(c.tide?.split(r.player.s) && Math.abs(r.player.side) < 3))
        hits++
    }),
    p = r.player // rails only
  if (off) {
    const q = c.at(p.s, p.side + off)
    p.side += off
    p.x = q.x
    p.z = q.z
  }
  while (!r.done && r.time < 300) {
    const q =
      r.eruption?.aim(p, Math.max(9, p.speed * 0.55)) ||
      ((at) =>
        c.at(
          at,
          p.side > 500
            ? 1000 * Math.floor((p.side + 500) / 1000)
            : c.tide && [0, 0.7, 1.4, 2.1].some((d) => c.tide.step(at, r.time + d) > 0.05)
              ? c.tide.dry(at, r.time + 0.55)
              : 0
        ))(p.s + Math.max(9, p.speed * 0.55))
    const e = angle(Math.atan2(q.x - p.x, p.z - q.z) - p.heading)
    const bend = Math.abs(angle(c.at(p.s + 30).a - c.at(p.s).a))
    slide =
      style === 'slide' &&
      (slide ? p.charge < 1.15 && bend > 0.12 : bend > 0.45 || (p.wash > 0.2 && p.speed > 36 && bend > 0.3))
    const v = p.speed,
      ahead = (t) => (Math.abs(angle(c.at(p.s + v * t + 7).a - c.at(p.s + v * t - 7).a)) / 14) * v * v,
      m = style === 'brake' ? 28 : 44,
      look = style !== 'gas' && !p.leap && v > 14
    if (p.air > 0) up ??= p.s
    else if (up !== null) {
      if (p.s - up > 40) flown.push([up % L, p.s % L])
      up = null
    }
    const f = look && flown.find((q) => (((q[0] - p.s) % L) + L) % L < v * 0.7),
      down = f
        ? Math.max(
            ...[-24, -12, 0, 12].map(
              (d) => (Math.abs(angle(c.at(f[1] + d + 7).a - c.at(f[1] + d - 7).a)) / 14) * v * v
            )
          )
        : 0
    const brake =
        look &&
        (ahead(0.4) > m ||
          ahead(0.7) > m * 1.25 ||
          ahead(1) > m * 1.55 ||
          (p.boost > 0 && ahead(0.12) > m * 0.9) ||
          down > m),
      lift = look && ahead(0.12) > m * 0.9
    const hot =
      (p.red > 0.3 || (p.lit && p.red > 0)) &&
      !brake &&
      !lift &&
      (p.red > 0.75 || style === 'gas' || ![0.12, 0.5, 0.9, 1.3].some((t) => ahead(t) > 17)) // nobody lets the kart short out, or burns into a hard bend
    r.step({
      gas: !lift,
      steer: Math.abs(e) > 0.05 && !(look && p.wash > 0.25) ? Math.sign(e) : 0,
      brake,
      drift: slide,
      boost: hot && !p.lit,
      burn: hot,
    })
  }
  assert(r.done)
  return { time: r.time, hits }
}
// Does it pay to brake? With a tide: over four starts of it, a quarter of an orbit apart
function pays(c, gas, brake) {
  if (!c.tide) return brake.time < gas.time * 0.96
  const start = CLOCK.start
  let a = gas.time,
    b = brake.time
  for (let i = 1; i < 4; i++) {
    CLOCK.start = start + (i * CLOCK.period) / 4
    a += pace(c, 'gas').time
    b += pace(c, 'brake').time
  }
  CLOCK.start = start
  return b < a * 0.97
}
function cornerPace(courses) {
  for (const c of courses.slice(0, 4)) {
    // Full gas on Callisto now and then falls into a way by luck, one race swings by 3 s: there the middle of three starts counts
    const go = (style) => {
      if (c.id !== 3) return pace(c, style)
      const R = [0, -1.5, 1.5].map((x) => pace(c, style, x)),
        sort = (k) => R.map((r) => r[k]).sort((a, b) => a - b)
      return { time: sort('time')[1], hits: sort('hits')[style === 'brake' ? 2 : 1] }
    }
    const gas = go('gas'),
      brake = go('brake'),
      slide = go('slide')
    const name = c.data.name
    assert(
      gas.hits >= (c.id ? 6 : 5) && gas.time - slide.time >= 6,
      name + ' needs two demanding corners each lap'
    )
    assert(!brake.hits && pays(c, gas, brake), name + ' braking should avoid the rail and save time')
    assert(
      slide.hits <= 3 && slide.hits * 2 < gas.hits && slide.time < brake.time * 0.96,
      name + ' a drift should win, with 3 rail touches a race at most, got ' + slide.hits
    )
    console.log(
      name,
      'gas, brake, drift (s)',
      ...[gas, brake, slide].map((v) => v.time.toFixed(2)),
      'rail touches',
      ...[gas, brake, slide].map((v) => v.hits)
    )
  }
}

function cleanDrift(courses) {
  for (const c of courses.slice(4)) {
    const q = pace(c, 'slide')
    assert(q.hits <= 3, c.data.name + ' a drift with ' + q.hits + ' rail touches')
    console.log(c.data.name, 'drift (s)', q.time.toFixed(2), 'rail touches', q.hits)
  }
}

function drivingSkills(courses) {
  const c = courses[0],
    go = { gas: true, steer: 0 }
  function trial(course = c, tune = {}) {
    const events = []
    const r = new Race(course, 'trial', 1, (e, l) => events.push(l || e), 932, tune)
    r.events = events
    return r
  }
  function place(r, s, v, side = 0) {
    const p = r.player
    Object.assign(p, r.course.at(s, side), { s, speed: v, side })
    p.travel = p.heading = p.a
    return p
  }
  // Io's diversion. Stopping short of it is fine. At the barrier, wait
  // two seconds before the hint and six before a single course correction.
  for (const d of [990, 1001, 1042, 1068, 1080]) {
    const r = trial(),
      er = r.eruption,
      p = place(r, 2 * c.len + Math.min(1068, d), 0, -1)
    p.lap = 3
    er.t0 = -25
    er.t = 25
    er.up = true
    er.from = 16
    c.deck = er.over
    er.bombs = []
    r.cpu.me.s = r.cpu.me.best = p.s
    r.cpu.me.lap = 3
    r.cpu.seen = true
    if (d > 1070) {
      p.speed = 20
      for (let i = 0; i < 120 && p.s < 2 * c.len + d; i++) r.step(go)
      assert(p.leap)
      p.speed = 0
    }
    const stop = { steer: 0, gas: false },
      hint = 'Follow the arrows →'
    for (let i = 0; i < 119; i++) r.step(stop)
    assert(!r.events.includes(hint))
    r.step(stop)
    assert.equal(r.events.includes(hint), d > 1000)
    for (let i = 120; i < 359; i++) r.step(stop)
    assert(!r.events.includes('reset'))
    const before = p.s
    r.step(stop)
    assert(Math.abs(p.s - before) < 0.001)
    if (d < 1000) {
      assert(!r.events.includes('reset'))
      continue
    }
    assert.equal(r.events.at(-1), 'reset')
    assert.equal(p.side, p.leap ? 0 : 5)
    if (d === 1042) for (let i = 0; i < 500; i++) r.step(stop)
    for (let i = 0; i < 420 && !p.leap?.fly; i++) r.step(go)
    assert(p.leap?.fly)
    for (const label of [hint, 'reset']) assert.equal(r.events.filter((e) => e === label).length, 1)
  }
  // Direct setups isolate contact angles and the outer tire of a ramp.
  const hits = []
  for (const sign of [-1, 1])
    for (const deg of [8, 30, 77, 106]) {
      const r = trial(),
        p = place(r, 6, 40, (c.road.limit(6, sign) - 0.01) * sign)
      p.travel = p.heading = p.a += (deg * sign * Math.PI) / 180
      const before = p.heading
      r.step(go)
      assert.equal(r.events[0], 'Rail contact')
      assert(sign * Math.sin(p.travel - r.course.at(p.s).a) < 0)
      assert(Math.abs(angle(p.heading - before)) < 0.04)
      const speed = p.speed
      let spin = 0
      for (let i = 0; i < 12; i++) {
        const h = p.heading
        r.step(go)
        spin = Math.max(spin, (Math.abs(angle(p.heading - h)) * 180) / Math.PI)
      }
      assert(Math.abs(angle(p.heading - p.travel)) < 1e-5)
      assert(spin < 14)
      hits.push(+speed.toFixed(1))
    }
  assert(hits[0] > hits[1] && hits[1] > hits[2])
  console.log('8,30,77,106 degree impacts from 40 m/s, post-impact', hits)
  // Cross the limit at jump height. The low barrier, snowbank and apron
  // guide a kart home. The rock face in the cleft can still take a hit.
  for (const [id, s, q, solid] of [
    [0, 1176, -1, false],
    [1, 634, -1, false],
    [3, 728, -1, false],
    [2, 1980, 1, true],
  ]) {
    const r = trial(courses[id]),
      road = r.course.road
    const p = place(r, s, 40, q * (road.limit(s, q) - 0.01))
    p.y += 4
    p.air = 4
    p.rampFlight = p.trick = true
    p.boost = 0.4
    p.travel = p.heading = p.a += q * 0.53
    r.step(go)
    assert(!road.wall(p.s, p.side, p.air))
    assert.equal(r.events.includes('Rail contact'), solid)
    assert.equal(p.trick, !solid)
    if (!solid) {
      assert(p.speed >= 40 && p.boost > 0.37 && !p.rail)
      assert(q * Math.sin(p.travel - r.course.at(p.s).a) < 0)
    }
  }
  // Repeat the same squeeze well beyond the old half-second cooldown.
  // Only a real separation should rearm the impact against this rival.
  const knocks = [],
    duel = new Race(c, 'race', 1, (k, l, strength) => {
      if (k === 'bump') knocks.push(strength)
    })
  const opponent = duel.cars[0]
  duel.cpu.step = () => {}
  for (const rival of duel.cars) rival.ghost = 1
  function squeeze(offset, closing) {
    const p = place(duel, 10, 30)
    Object.assign(opponent, c.at(10, offset), {
      s: 10,
      side: offset,
      ghost: 0,
      speed: 30,
      vx: 30 * Math.sin(p.a) - closing * Math.cos(p.a),
      vz: -30 * Math.cos(p.a) - closing * Math.sin(p.a),
    })
    duel.step(go)
  }
  for (let i = 0; i < 130; i++) squeeze(i % 3 === 1 ? 3.04 : 2.8, 4)
  assert.equal(knocks.length, 1)
  assert(duel.player.scrape > 0.2)
  squeeze(4, 0)
  squeeze(2.8, 9)
  assert.equal(knocks.length, 2)
  assert(knocks[0] > 0 && knocks[0] < knocks[1] && knocks[1] <= 1)
  squeeze(4, 0)
  squeeze(2.8, -4)
  assert.equal(knocks.length, 2)
  const bursts = [],
    chain = new Race(c, 'trial', 1, (k, l) => bursts.push([k, l]))
  const pad = c.pads[0],
    driver = place(chain, pad.s - 2.7, 30, pad.x)
  driver.store = 1
  chain.step({ ...go, boost: true })
  assert.deepEqual(
    bursts.map((e) => e[1]),
    ['Cell boost', 'Launch strip']
  )
  const left = driver.boost
  driver.charge = 1
  driver.drift = 1
  chain.step(go)
  assert(driver.boost > left + 0.6 && driver.boost <= 3.4, 'a drift boost must lengthen the one that burns')
  assert(bursts.some((e) => e[1] === 'Super drift'))
  driver.boost = 0.1
  driver.charge = 0.65
  driver.drift = 1
  chain.step(go)
  assert(bursts.some((e) => e[0] === 'boost' && e[1] === 'Drift boost'))
  assert(driver.boost > 0.3 && driver.boost < 0.6)
  // Clip the right lip of Io's final ramp and turn towards the crust.
  // This line crosses the splitter in mid-air before settling on the road.
  const crossing = trial(),
    lip = c.jumps.at(-1),
    kart = place(crossing, lip.s - 0.18, 39, lip.x + 3.8)
  kart.travel = kart.heading = kart.a += 0.15
  let cleared = false
  for (let i = 0; i < 360 && kart.s < c.road.fork.to + 38; i++) {
    const ahead = kart.s + 20,
      target = c.at(ahead, c.road.mix(c.road.C, ahead) || c.road.fork.side)
    const error = angle(Math.atan2(target.x - kart.x, kart.z - target.z) - kart.heading)
    crossing.step({ ...go, steer: Math.sign(error) })
    if (kart.air > 4 && c.road.gate(kart.s) && c.road.wall(kart.s, kart.side)) cleared = true
  }
  assert(cleared && !crossing.events.includes('Rail contact'), 'airborne collision at the lava fork')
  assert(kart.s > c.road.fork.to && kart.air === 0, 'failed to land beyond the fork')
  const launch = trial(),
    normal = trial()
  for (let i = 0; i < 42; i++) {
    launch.step({ ...go, launch: true })
    normal.step(go)
  }
  assert(launch.player.speed > normal.player.speed + 7)
  assert.equal(launch.events.filter((e) => e === 'launch').length, 1)
  const bank = trial()
  const p = place(bank, 33, 30)
  p.store = 1
  bank.step(go)
  bank.step(go)
  assert.equal(p.cells, 5)
  assert(!p.boost)
  assert.equal(bank.events.filter((e) => e === 'bank').length, 1)
  bank.step({ ...go, boost: true, burn: true })
  assert(p.lit && p.boost > 0.25)
  for (let i = 0; i < 60; i++) bank.step({ ...go, burn: true })
  assert(p.lit && p.boost && p.store > 0.4 && p.store < 0.75)
  bank.step({ ...go, burn: false })
  for (let i = 0; i < 9; i++) bank.step({ ...go, burn: false })
  assert(!p.lit && !p.boost && p.store > 0.4, 'the key lets go and the rest is kept')
  const straight = trial()
  place(straight, 5, 27)
  for (let i = 0; i < 110; i++)
    straight.step({ ...go, steer: Math.floor((i + 8) / 16) % 2 ? -1 : 1, drift: true })
  assert(
    straight.player.drift &&
      straight.player.charge < 0.3 &&
      !straight.player.boost &&
      !straight.events.includes('Drift boost'),
    'straight-line drift farm'
  )
  const trick = trial()
  place(trick, 6, 24)
  trick.step({ ...go, jump: true })
  for (let i = 0; i < 115; i++) trick.step({ ...go, jump: i === 16 || i === 21 })
  assert(!trick.events.includes('trick') && !trick.events.includes('Trick landing'))
  const ramp = trial(courses[3]),
    j = ramp.course.jumps[0]
  place(ramp, j.s - 0.18, 39, j.x + 3.6)
  ramp.step(go)
  assert(ramp.events.includes('jump'))
  for (let i = 0; i < 240 && ramp.player.air > 0; i++) {
    const p = ramp.player,
      q = ramp.course.at(p.s + 23)
    const steer = Math.sign(angle(Math.atan2(q.x - p.x, p.z - q.z) - p.heading))
    ramp.step({ ...go, jump: true, steer })
  }
  assert.equal(ramp.events.filter((e) => e === 'trick').length, 1)
  assert(ramp.events.includes('Trick landing'))
  // Europa's ocean: the same place on three laps. A scar that carries him, a way down for whoever wants it, and the broken shelf
  for (const lap of [1, 2, 3])
    for (const dive of [true, false]) {
      const c = courses[1],
        race = trial(c),
        O = c.road.routes.list.find((r) => r.d.deep),
        L = c.len,
        s0 = (lap - 1) * L,
        seen = {},
        kart = place(race, s0 + (lap === 3 ? 380 : 735), 36, dive ? -5 : 3)
      kart.lap = lap
      let wet = 0,
        deep = 0,
        fly = 0,
        end = 0,
        ticks = 0
      for (; ticks < 60 * 80 && !end; ticks++) {
        const p = race.player,
          u = O.metre(p.s),
          far = Math.max(9, p.speed * 0.4),
          d = ((p.s % L) + L) % L,
          down = dive && lap > 1 && d < 800
        const q = p.leap
          ? null
          : p.side > 500 || down
            ? O.point(clamp(u + far, 0, O.long), 0, {})
            : c.at(
                p.s + far,
                d < 800
                  ? d < 660
                    ? 0
                    : dive
                      ? -5
                      : 3.5
                  : race.shelf.sunk && d < 1436
                    ? race.shelf.stream(d + far)
                    : 0
              )
        race.step({
          ...gas,
          brake: !q || p.speed > (p.side > 500 || p.wet || (race.shelf.sunk && d > 780) ? 99 : 30),
          steer: q ? clamp(angle(Math.atan2(q.x - p.x, p.z - q.z) - p.heading) * 3, -1, 1) : 0,
        })
        for (const k of ['x', 'y', 'z', 's', 'side', 'speed'])
          assert(Number.isFinite(p[k]), 'Europa lap ' + lap + ': ' + k + ' is no number')
        wet += !!p.wet
        deep = Math.min(deep, p.y)
        fly = Math.max(fly, p.leap?.t ?? 0)
        if (p.s >= s0 + (lap === 3 ? 1786 : 1560) || race.done) end = race.time
      }
      const under = wet > 0,
        want = (lap === 2 && dive) || lap === 3
      assert.equal(
        under,
        want,
        'Europa lap ' +
          lap +
          (dive ? ' at the crack' : ' on the road') +
          ': ' +
          (under ? 'in the water' : 'stayed dry')
      )
      assert(
        end,
        'Europa lap ' +
          lap +
          (dive ? ' at the crack' : ' on the road') +
          ' never came through: s ' +
          (race.player.s % L).toFixed(0)
      )
      if (want)
        assert(
          deep < -60 && deep > -90 && (lap === 3 ? fly > 100 && fly < 1000 : fly > 1000),
          'Europa lap ' + lap + ': deepest ' + deep.toFixed(0) + ' m, flight ' + fly.toFixed(0)
        )
      assert.equal(race.shelf.sunk, lap === 3)
    }
  console.log('Europa: crack shut on lap 1, open on lap 2, shelf gone on lap 3 OK')
  const fault = courses[2]
  for (const lap of [1, 2, 3])
    for (const miss of [false, true]) {
      const race = trial(fault),
        s = (lap - 1) * fault.len
      const k = place(race, s + 1799.8, 35, 0)
      k.lap = lap
      for (let i = 0; i < 6; i++) race.step(go)
      for (const cue of ['storm', 'induction'])
        assert.equal(race.events.filter((e) => e === cue).length, +(lap === 3))
      // Crossing back over the same metres must never charge the kart again.
      for (let n = 0; n < 2; n++)
        for (let d = 1850; d < 1916; d += 0.5) {
          place(race, s + d, 35, miss ? -3 : arc(d))
          race.step(go)
        }
      assert.equal(race.events.filter((e) => e === 'Magnetic launch').length, +(lap === 3 && !miss))
      assert((k.flux || 0) <= 66.001)
    }
  console.log('Ganymede storm and induction, one launch per kart OK')
  // Stress the crater at the speed cap. Start at the far left of the lip,
  // hold right across the first bend, then turn back for the paved exit.
  const basin = courses[3],
    lip3 = basin.jumps[2],
    flight = trial(basin, KARTS[3].tune)
  for (const lap of [1, 2, 3]) {
    const race = trial(basin),
      s = (lap - 1) * basin.len
    const k = place(race, s + 564.7, 23, 0)
    k.lap = lap
    for (let i = 0; i < 68; i++) race.step(go)
    for (const cue of ['shower', 'impact'])
      assert.equal(race.events.filter((e) => e === cue).length, +(lap === 3))
    place(race, s + lip3.s - 0.18, 35, 4.8)
    k.y += 0.82
    race.step(go)
    assert(!k.impactFlight, 'the broken slab beside the jump is gone')
    for (let i = 0; i < 120; i++) race.step(go)
    assert(!race.events.includes('Impact boost'))
  }
  // The great one of the first lap, and the jolt after it: once each, by the race's clock
  {
    const race = trial(basin)
    for (let i = 0; i < 60 * 4; i++) race.step(go)
    for (const cue of ['great', 'quake']) assert.equal(race.events.filter((e) => e === cue).length, 1, cue)
  }
  console.log('Callisto strikes of the first and the last lap OK')
  const car = place(flight, lip3.s - 0.13, 53, lip3.x - 3.8)
  car.y += 1.03
  car.heading = car.travel = car.a += 0.16
  car.boost = 0.41
  car.steer = car.drift = 1
  let peak = 0
  for (let i = 0; i < 240; i++) {
    const right = car.s < 714
    const turn = angle(basin.at(car.s + 21).a - car.heading)
    const target = basin.at(car.s + car.speed * 0.65, car.s < 785 ? -6 : 0)
    const aim = angle(Math.atan2(target.x - car.x, car.z - target.z) - car.heading)
    const steer = right
      ? 1
      : car.s < 775
        ? car.s < 715 || turn < -0.035
          ? -1
          : turn > 0.035
            ? 1
            : 0
        : Math.abs(aim) > 0.03
          ? Math.sign(aim)
          : 0
    flight.step({ brake: true, steer, drift: right, jump: i === 1 })
    peak = Math.max(peak, car.air)
    if (!car.air) break
  }
  assert(
    peak > 9.8 && !car.air && flight.events.includes('Trick landing'),
    'short or incomplete crater flight'
  )
  assert(
    !flight.events.includes('Rail contact') &&
      car.side > basin.road.half(car.s) &&
      basin.road.kind(car.s, car.side) === 'apron',
    'missed the right crater apron'
  )
  assert(Math.abs(car.y - basin.ground(car.x, car.z) - 0.32) < 1e-5, 'floating at touchdown')
  console.log(
    'Callisto crater peak and touchdown (m), speed (km/h)',
    round(peak),
    round(car.s),
    round(car.speed * 3.6)
  )
  const tune = trial(c, { accel: 1.06 })
  for (let i = 0; i < 42; i++) tune.step(go)
  assert(tune.player.speed > normal.player.speed)
  console.log('launch, garage tune, cell bank and release, single trick and landing, one-wheel ramp OK')
}

// Old cup places still count. New results may improve a place or a medal,
// but replaying with another kart or difficulty must never erase either.
function progression(courses) {
  const prefs = { cups: { 2: 2 } }
  for (const c of courses) {
    const version = (c.id < 4 ? 8 : c.id === 4 ? 7 : 6) + (c.road.routes ? 1 : 0)
    assert.equal(recordVersion(c.id), version)
    assert.equal(recordId(c), 'io-trace-' + version + '-' + c.id)
  }
  const io = courses[0],
    live = new Race(io, 'trial', 1),
    { deck, leap } = io
  assert.equal(leap, live.eruption)
  const works = worksLap(io)
  assert(works.length > 500 && works.every((q) => Number.isFinite(q.s + q.x + q.y + q.z + q.a)))
  assert.equal(io.deck, deck, 'works lap left the final launcher raised')
  assert.equal(io.leap, leap, 'works lap changed the player replay path')
  assert(!live.eruption.on)
  assert.equal(trophy(prefs), 2)
  assert.deepEqual(CUP.courses, COURSES)
  recordCup(prefs, 0, 1)
  recordCup(prefs, 0, 5)
  assert.deepEqual(prefs.cups, { 0: 1, 2: 2 })
  assert.equal(trophy(prefs), 3)
  assert.deepEqual(
    Object.keys(TIMES).map(Number),
    courses.map((c) => c.id)
  )
  for (const { id } of courses) {
    const [bronze, silver, gold, iridium] = TIMES[id]
    assert(Number.isFinite(bronze) && bronze > silver && silver > gold && gold > iridium && iridium > 0)
    assert.equal(earn(prefs, id, bronze + 0.001), 0)
    for (const [i, t] of TIMES[id].entries()) {
      assert.equal(earn(prefs, id, t), i + 1)
      assert.equal(earn(prefs, id, t), 0)
    }
    assert.equal(earn(prefs, id, bronze), 0)
    assert.equal(won(prefs, id), 4)
  }
  assert.equal(medalCount(prefs), COURSES.length)
  assert.equal(KARTS.length, 6)
  for (const [i, kart] of KARTS.entries()) {
    choose(i)
    assert.equal(player(), i)
    const field = [player(), ...Array.from({ length: 5 }, (_, n) => kartOf(n))]
    assert.deepEqual(field.sort(), [0, 1, 2, 3, 4, 5])
    if (i) assert.equal(kartOf(i - 1), 0)
    const r = new Race(courses[0], 'trial', 1, () => {}, 932, kart.tune)
    assert.deepEqual(r.tune, kart.tune)
    for (let j = 0; j < 60; j++) r.step(gas)
    assert(r.player.speed > 0 && Number.isFinite(r.player.s))
  }
  choose(0)
  console.log('Checked six kart swaps, the cup and every medal boundary.')
}

registerRuns(bonusData)
const courses = [...COURSES, ...RUNS].sort((a, b) => a - b).map((id) => new Course(id)) // the first seven stand at their own number, Juniper Heights last
assert.deepEqual(
  courses.map((c) => c.id),
  [0, 1, 2, 3, 4, 5, 6, 118]
)
progression(courses)
const bounds = courses.map(geometry)
console.log('Checked', courses.length, 'routes.')
console.log(
  'Smallest radius (m)',
  round(Math.min(...bounds.map((b) => b.radius))),
  'closest separated branches (m)',
  round(Math.min(...bounds.map((b) => b.gap)))
)
controls(courses[0])
drivingSkills(courses)
cornerPace(courses)
cleanDrift(courses)

// A quick starter can move before the first staggered AI decision.
// Check every tick, since automatic recovery could hide a bad grid state.
for (const c of courses)
  for (let level = 0; level < 4; level++) {
    const seed = 900 + c.id * 17 + level
    const r = new Race(c, 'race', level, () => {}, seed)
    for (let frame = 0; frame < 45; frame++) {
      r.step(gas)
      for (const k of r.cars) {
        if (k.rescue || !Number.isFinite(k.x + k.y + k.z + k.vx + k.vz + k.a + k.speed))
          assert.fail(c.data.name + ' grid fault, seed ' + seed + ' frame ' + frame + ' ' + k.name)
      }
    }
  }
console.log('Grid launches checked at all four difficulty levels.')

const results = []
for (const c of courses.slice(0, 5)) {
  const held = drive(c, 1, 'gas')
  const grip = drive(c, 1, 'grip')
  const [easy, pilot, hard, expert] = [0, 1, 2, 3].map((level) => drive(c, level, 'pilot'))
  results.push(held, grip, easy, pilot, hard, expert)
  assert(held.secs > pilot.secs * 1.1 && held.wall > pilot.wall, c.data.name + ' assist too strong')
  assert(
    pilot.offPct < 12 && pilot.rings >= (pilot.gates - !c.id) * 0.5 && pilot.drift > 0,
    c.data.name + ' handling'
  )
  assert(easy.firstCPU > hard.firstCPU, c.data.name + ' pacing reversed')
}
for (const c of courses.filter((c) => c.data.place)) {
  if (c.road.routes) {
    // At least two leaps on every map. Where there are routes, a way with a gap to fly over is a leap too, but one ramp has to be on the main road: the ramp at 805 on Juniper Heights made room for the way over the roofs
    const leaps = c.jumps.length + c.road.routes.list.filter((r) => r.gaps.length).length
    assert(c.pads.length >= 4 && c.jumps.length >= 1 && leaps >= 2 && c.data.road, c.data.name)
  } else assert(c.pads.length >= 4 && c.jumps.length >= 2 && c.data.road, c.data.name)
  for (const p of c.pads)
    assert(
      c.jumps.every((j) => p.s <= j.s - 30 || p.s >= j.s + 70),
      c.data.name + ' strip too close to a ramp'
    )
}
for (const c of courses.slice(5)) results.push(drive(c, 1, 'pilot'))
const summary = [
  'id',
  'level',
  'style',
  'secs',
  'pos',
  'firstCPU',
  'lastCPU',
  'wall',
  'bump',
  'drift',
  'jumps',
  'rings',
  'gates',
]
console.table(results, process.argv.includes('--details') ? undefined : summary)
console.log(
  results.length,
  'full races checked. Pilot uses drift, grip steers without drift, gas only accelerates.'
)
console.log(
  'Levels 0–3 are Rookie, Sport, Pro and Expert. Use --details for flight time, airborne rail contacts in metres from the start and pickups.'
)
