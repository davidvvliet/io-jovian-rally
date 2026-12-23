// Contact: two karts, or a kart and the rail. Turned boxes with rounded corners, mass and moment of inertia.
// The player and the rivals use the same code. Pure numbers, nothing allocated per tick, no randomness.
//
//   hits.pair(a,b,ma,mb)   two karts: moves them apart and exchanges momentum where they touch
//   rail(k,line,q,v...)    a kart at the rail, see there
//   sway(k,...)            what the tyres make of a knock, once per tick, before the kart is steered
//   hits.log, hits.count   the last 16 hits, for sound, sparks, camera and rumble. Entry n is log[n&15]:
//      t race time, a, b karts (0 player, id+1 a rival, -1 the rail), strength 0..1, x y z place,
//      nx nz direction in which a was pushed, slide m/s along the surface, spin: how much it turned a, rad/s
//      lasts s, how long a sound, shake or shower of sparks should go on
//   hits.last(k)           the latest hit of kart k (0 player, id+1 a rival) or undefined
//
// Fields of a kart:  twist  rad, how far a knock has turned the body away from where it drives, + to the right. Part of k.a
//                    swing  rad/s, how fast that changes      spun  -1 or 1 while it goes all the way round
//                    mercy  s, still protected after a spin   calm  true: a beginner, knocks turn him less
//                    wild   s, how long it has been sideways      knocked  s since the last knock
//                    toCome rad/s that are still to come
//                    caught 0..1, how early he steered against it. That is the skill here: caught in time, half of it never happens
import { clamp, lerp, TAU } from './mesh.js'

export const HULL = { long: 2.5, wide: 1.65, round: 0.6 } // half length, half width, corner radius: the bodies of kart.js
export const HIT = {
  bounce: [0.34, 0.12, 14], // share of the closing speed given back: soft, hard, and what counts as hard (m/s)
  rub: 0.3, // friction between two bodies
  gyration: 0.85, // m², moment of inertia per mass. A plain box has 3: here a tap is meant to show
  ends: [1.5, 0.5], // a push at the tail breaks the rear tyres loose, one at the nose is caught by the front wheels
  most: 6.2, // rad/s, the most one knock may turn a kart
  part: 0.45, // share of an overlap taken out per tick
  again: [1.5, 0.3], // within so many seconds a second knock turns him only this much
  show: 1.5, // knocks turn a kart this much more than the sums say
  now: 0.3,
  over: 0.42, // share of a turning knock that is there at once, and s in which the rest comes
  off: 1.4, // m/s at which two hooked karts are parted
  calm: 0.55, // share of a turning knock that reaches a beginner
  mercy: [0.22, 0.5, 1.4], // after a spin: share of turn, share of push, seconds
}
export const RAIL = {
  bounce: [0.4, 0.17, 20], // as above
  rub: [0.3, 0.03, 0.7], // speed lost along the rail per speed lost into it: at a touch, more for each m/s, at most. A brush costs little, a rail never pays
  turn: 0.115,
  most: 5.2, // rad/s per m/s into the rail and metre of lever
  out: 0.43, // rad, steepest way back onto the road at speed
  keep: 0.17, // of the speed is left along the road, however square the hit
}
export const TYRE = {
  hold: 13, // rad/s², how hard gripping rear tyres pull the body straight
  peak: 0.2,
  fall: 0.22, // sine of the slip angle with the most force, and the share lost when fully sideways
  gas: 0.35,
  front: 0.7, // what full thrust takes from the rear, and the front wheels' share against or into it
  damp: [9, 1.4], // 1/s, straight and sideways
  save: [0.35, 0.3, 2.6, 5], // s to react in, s in which that fades, and what it adds: pull of the tyres, damping
  gone: 0.2, // share of that pull while the rear slides after a knock
  patience: 0.75, // s a kart stays sideways at most before it is helped
  over: 1.5,
  round: 8.6, // past this angle it goes all the way round, at this rate
  scrub: 13,
  side: 9, // m/s², braking and side force of a kart that slides sideways
}
const angle = (a) => a - TAU * Math.round(a / TAU)
const L = HULL.long - HULL.round,
  W = HULL.wide - HULL.round,
  R = HULL.round
// How much further than a straight kart does a turned one reach to the side?
export const reach = (a) => L * Math.abs(Math.sin(a)) + W * Math.abs(Math.cos(a)) + R - HULL.wide

// Two boxes of half size L by W around (0,0) and (dx,dz). Fills C with the normal from a to b and the overlap.
const C = { nx: 0, nz: 0, deep: 0 },
  sf = [1, 1, -1, -1],
  sr = [-1, 1, 1, -1]
function overlap(sa, ca, sb, cb, dx, dz) {
  let best = 1e9,
    vx = 0,
    vz = 0
  for (let i = 0; i < 8; i++) {
    // the nearest points of two apart boxes always include a corner
    const own = i < 4,
      s = own ? sa : sb,
      c = own ? ca : cb,
      s2 = own ? sb : sa,
      c2 = own ? cb : ca,
      f = L * sf[i & 3],
      r = W * sr[i & 3],
      q = own ? 1 : -1
    const x = f * s + r * c - q * dx,
      z = -f * c + r * s - q * dz // that corner, seen from the middle of the other box
    const u = x * s2 - z * c2,
      v = x * c2 + z * s2,
      eu = u - clamp(u, -L, L),
      ev = v - clamp(v, -W, W),
      d = eu * eu + ev * ev
    if (d < best) {
      best = d
      vx = -q * (eu * s2 + ev * c2)
      vz = -q * (ev * s2 - eu * c2)
    }
  }
  if (best > 4 * R * R) {
    C.deep = 2 * R - Math.sqrt(best)
    return false
  }
  if (best > 1e-6) {
    const d = Math.sqrt(best)
    C.nx = vx / d
    C.nz = vz / d
    C.deep = 2 * R - d
    return true
  }
  // The cores overlap: out by the shortest way
  best = 1e9
  for (let i = 0; i < 4; i++) {
    const s = i < 2 ? sa : sb,
      c = i < 2 ? ca : cb,
      x = i & 1 ? c : s,
      z = i & 1 ? s : -c,
      d = dx * x + dz * z,
      q = d < 0 ? -1 : 1
    const e =
      L * (Math.abs(sa * x - ca * z) + Math.abs(sb * x - cb * z)) +
      W * (Math.abs(ca * x + sa * z) + Math.abs(cb * x + sb * z)) -
      Math.abs(d)
    if (e <= 0) {
      C.deep = 0
      return false
    }
    if (e < best) {
      best = e
      C.nx = q * x
      C.nz = q * z
    }
  }
  C.deep = 2 * R + best
  return true
}
// Which part of a box faces the direction (nx,nz)? From lo to hi along the tangent, a whole side when it is level with it.
const F = { lo: 0, hi: 0, far: 0 }
function face(s, c, nx, nz) {
  const f = s * nx - c * nz,
    r = c * nx + s * nz,
    af = Math.abs(f),
    ar = Math.abs(r),
    qf = f < 0 ? -1 : 1,
    qr = r < 0 ? -1 : 1
  const tf = -s * nz - c * nx,
    tr = s * nx - c * nz // forward and right along the tangent (-nz,nx)
  const t = qf * L * tf + qr * W * tr,
    level = af > ar ? 2 * W * ar : 2 * L * af,
    g = clamp(1 - level / 0.5)
  const u = t - (af > ar ? 2 * qr * W * tr : 2 * qf * L * tf) * g
  F.lo = Math.min(t, u)
  F.hi = Math.max(t, u)
  F.far = af * L + ar * W + R
}

const A = { vx: 0, vz: 0, w: 0, im: 1, ii: 1 },
  B = { vx: 0, vz: 0, w: 0, im: 1, ii: 1 }
export class Hits {
  constructor(course) {
    this.course = course
    this.time = 0
    this.count = 0
    this.log = Array.from({ length: 16 }, () => ({
      t: 0,
      a: 0,
      b: 0,
      strength: 0,
      x: 0,
      y: 0,
      z: 0,
      nx: 0,
      nz: 0,
      slide: 0,
      spin: 0,
      lasts: 0,
    }))
    this.near = new Uint8Array(256) // pairs that touch, or are not yet clear of each other
    this.scrape = this.impact = 0 // of the last pair
  }
  note(a, b, strength, x, y, z, nx, nz, slide, spin) {
    const e = this.log[this.count++ & 15]
    e.t = this.time
    e.a = a
    e.b = b
    e.strength = strength
    e.x = x
    e.y = y
    e.z = z
    e.nx = nx
    e.nz = nz
    e.slide = slide
    e.spin = spin
    e.lasts = 0.12 + 0.3 * strength + (Math.abs(spin) > 1.2 ? 0.45 : 0)
  }
  // The latest one this kart was in: 0 the player, id+1 a rival
  last(k) {
    let best = null
    for (const e of this.log) if (e.strength && (e.a === k || e.b === k) && (!best || e.t >= best.t)) best = e
    return best
  }
  load(o, k, id, mass) {
    if (id) ((o.vx = k.vx), (o.vz = k.vz))
    else ((o.vx = Math.sin(k.travel) * k.speed), (o.vz = -Math.cos(k.travel) * k.speed))
    const safe = k.mercy > 0
    o.w = k.swing
    o.im = (safe ? HIT.mercy[1] : 1) / mass
    o.ii = ((safe ? HIT.mercy[0] : 1) * (k.calm ? HIT.calm : 1)) / (mass * HIT.gyration)
  }
  store(o, k, id) {
    k.swing = clamp(o.w, -8, 8)
    if (id) {
      k.vx = o.vx
      k.vz = o.vz
      return
    }
    veer(k, o.vx, o.vz)
  }
  // A real knock: part of the turn is there at once, the rest follows while the rear tyres slide, unless the driver catches it
  knock(k, was) {
    const again = k.knocked < HIT.again[0] && !k.toCome ? HIT.again[1] : 1 // no second one on top of the first
    const all = clamp((k.swing - was) * (k.calm ? 1 : HIT.show) * again, -HIT.most, HIT.most),
      now = all * HIT.now
    k.swing = was + now
    if (Math.abs(all) > Math.abs(k.toCome)) k.knocked = k.caught = 0 // the bigger one counts, the rest adds to it
    k.toCome = clamp(k.toCome + all - now, -HIT.most, HIT.most)
  }
  // ia, ib: 0 the player, id+1 a rival. True when they touch
  pair(a, b, ia, ib, ma, mb) {
    const dx = this.course.dx(b.x - a.x),
      dz = b.z - a.z
    const key = ia * 16 + ib
    this.impact = 0
    if (dx * dx + dz * dz > 36 || Math.abs(a.y - b.y) > 1.55) {
      this.near[key] = 0
      return false
    }
    const sa = Math.sin(a.a),
      ca = Math.cos(a.a),
      sb = Math.sin(b.a),
      cb = Math.cos(b.a)
    if (!overlap(sa, ca, sb, cb, dx, dz)) {
      if (C.deep < -0.3) this.near[key] = 0
      return false
    }
    const { nx, nz, deep } = C,
      tx = -nz,
      tz = nx
    face(sa, ca, nx, nz)
    const lo = F.lo,
      hi = F.hi,
      far = F.far
    face(sb, cb, -nx, -nz)
    const off = dx * tx + dz * tz,
      l2 = off - F.hi,
      h2 = off - F.lo
    const t = (Math.max(lo, l2) + Math.min(hi, h2)) / 2,
      n = far - deep / 2
    const ax = n * nx + t * tx,
      az = n * nz + t * tz,
      bx = ax - dx,
      bz = az - dz
    this.load(A, a, ia, ma)
    this.load(B, b, ib, mb)
    const rx = B.vx - B.w * bz - A.vx + A.w * az,
      rz = B.vz + B.w * bx - A.vz - A.w * ax,
      close = -(rx * nx + rz * nz),
      slide = rx * tx + rz * tz
    const wa = A.w,
      wb = B.w
    // Two karts that hook into each other let go: whoever is sideways already is only pushed off
    const hooked = this.near[key] && (Math.abs(a.twist) > 0.45 || Math.abs(b.twist) > 0.45)
    if (hooked || a.toCome) A.ii *= 0.12 // and a turn that is still coming is not given twice
    if (hooked || b.toCome) B.ii *= 0.12
    if (close > (hooked ? -HIT.off : 0)) {
      A.ii *= lerp(HIT.ends[0], HIT.ends[1], clamp(0.5 + (ax * sa - az * ca) / 3))
      B.ii *= lerp(HIT.ends[0], HIT.ends[1], clamp(0.5 + (bx * sb - bz * cb) / 3))
      const la = ax * nz - az * nx,
        lb = bx * nz - bz * nx,
        ka = ax * tz - az * tx,
        kb = bx * tz - bz * tx,
        e = HIT.bounce
      const j =
        ((1 + lerp(e[0], e[1], clamp(close / e[2])) * clamp(close - 0.6)) * Math.max(0, close) +
          (hooked ? HIT.off + Math.min(0, close) : 0)) /
        (A.im + B.im + la * la * A.ii + lb * lb * B.ii)
      const h = hooked
        ? 0
        : clamp(-slide / (A.im + B.im + ka * ka * A.ii + kb * kb * B.ii), -HIT.rub * j, HIT.rub * j)
      const x = j * nx + h * tx,
        z = j * nz + h * tz
      A.vx -= x * A.im
      A.vz -= z * A.im
      B.vx += x * B.im
      B.vz += z * B.im
      A.w -= (la * j + ka * h) * A.ii
      B.w += (lb * j + kb * h) * B.ii
      this.store(A, a, ia)
      this.store(B, b, ib)
      if (Math.abs(A.w - wa) > 0.5) this.knock(a, wa)
      if (Math.abs(B.w - wb) > 0.5) this.knock(b, wb)
    }
    const out = (Math.max(0, deep - 0.015) * HIT.part) / (A.im + B.im)
    a.x -= nx * out * A.im
    a.z -= nz * out * A.im
    b.x += nx * out * B.im
    b.z += nz * out * B.im
    // One hit is one event. Only a real gap between the two arms the next one.
    const fresh = !this.near[key]
    this.near[key] = 1
    this.scrape = clamp(0.27 + Math.hypot(rx, rz) * 0.05)
    if (close > 0.8 && (fresh || close > 5)) {
      this.impact = clamp((close - 0.8) / 10)
      this.note(ia, ib, this.impact, a.x + ax, a.y + 0.35, a.z + az, -nx, -nz, Math.abs(slide), A.w - wa)
    }
    return true
  }
}
// The player's own numbers are a direction and a signed speed. on: never backwards, unless he was reversing
export function veer(p, vx, vz, on) {
  const v = Math.hypot(vx, vz),
    back = Math.sin(p.heading) * vx - Math.cos(p.heading) * vz < 0 && (p.speed < 0 || (!on && v < 10))
  if (v > 0.05) {
    const to = back ? Math.atan2(-vx, vz) : Math.atan2(vx, -vz)
    const d = Math.abs(angle(to - p.heading))
    if (d > 0.01) p.recover = Math.max(p.recover, Math.min(12, 8 + Math.round(9 * d))) // the chassis follows within so many ticks
    p.travel = to
  }
  p.speed = back ? -v : v
  p.vx = vx
  p.vz = vz
}

// A kart at the rail. line: where the rail points, q: 1 right, -1 left, vx vz: its velocity.
// Fills W with the velocity after, how hard it was, and turns the kart by which end touched.
export const at = { vx: 0, vz: 0, impact: 0, normal: 0, slide: 0, x: 0, z: 0, spin: 0 }
export function rail(k, line, q, vx, vz) {
  const o = at,
    sl = Math.sin(line),
    cl = Math.cos(line),
    nx = q * cl,
    nz = q * sl,
    into = vx * nx + vz * nz,
    v = Math.hypot(vx, vz)
  const s = Math.sin(k.a),
    c = Math.cos(k.a),
    f = clamp((s * nx - c * nz) / 0.12, -1, 1),
    r = clamp((c * nx + s * nz) / 0.12, -1, 1)
  const x = L * f * s + W * r * c + R * nx,
    z = -L * f * c + W * r * s + R * nz,
    lever = x * nz - z * nx,
    corner = k.swing * lever // the corner that touches
  let along = vx * sl - vz * cl
  o.x = x
  o.z = z
  o.normal = v > 0.1 ? clamp(into / v) : 0
  o.slide = Math.abs(along)
  o.impact = clamp(Math.max(into, 0.5 * corner) / 21)
  o.spin = k.swing
  const ease = (k.mercy > 0 ? HIT.mercy[0] : 1) * (k.calm ? HIT.calm : 1)
  if (corner > 0) k.swing *= -0.3
  if (into > 0) {
    const e = RAIL.bounce,
      b = lerp(e[0], e[1], clamp(into / e[2])),
      way = Math.abs(along) < 0.3 * v ? 1 : Math.sign(along)
    k.swing = clamp(k.swing - clamp(RAIL.turn * lever * into, -RAIL.most, RAIL.most) * ease, -8, 8)
    along =
      way *
      Math.max(
        Math.abs(along) - Math.min(RAIL.rub[2], RAIL.rub[0] + RAIL.rub[1] * into) * (1 + b) * into,
        RAIL.keep * v
      )
    const out = Math.min(Math.max(b * into, 0.3), Math.tan(RAIL.out) * Math.abs(along) + 1.5)
    o.vx = sl * along - out * nx
    o.vz = -cl * along - out * nz
  } else {
    o.vx = vx
    o.vz = vz
  }
  o.spin = k.swing - o.spin
  return o
}

// What the tyres make of a knock. grip: 1 on a dry road, steer: -1..1, gas: 0..1, v: speed.
// turn: rad/s for the direction of travel, scrub: m/s² of braking, hold: share of the steering, push: share of the thrust
const S = { turn: 0, scrub: 0, hold: 1, push: 1 }
export function sway(k, dt, grip, steer, gas, v, air) {
  const o = S,
    T = TYRE
  o.turn = o.scrub = 0
  o.hold = o.push = 1
  if (k.mercy > 0) k.mercy = Math.max(0, k.mercy - dt)
  k.knocked += dt
  if (!k.twist && !k.swing) return o
  const t = k.twist,
    sin = Math.sin(t),
    cos = Math.cos(t),
    side = Math.abs(sin),
    d = Math.sign(t) || Math.sign(k.swing)
  if (k.spun) {
    // Once past the point, all the way round, and out of it straight ahead
    const left = TAU - t * k.spun
    k.swing += (k.spun * clamp(left * 7, -T.round, T.round) - k.swing) * Math.min(1, 11 * dt)
    if (left < 0.06) {
      k.twist = t - TAU * k.spun
      k.spun = 0
      k.swing *= 0.3
    }
  } else if (air) k.swing -= k.swing * Math.min(1, 1.2 * dt)
  else {
    const wide = Math.abs(t) > 1.5 ? 1 : side,
      quick = clamp(v / 9)
    const bite = clamp(wide / T.peak) * (1 - T.fall * clamp((wide - T.peak) / (1 - T.peak))) * Math.sign(sin)
    const rear = bite * (1 - T.gas * gas),
      front = -T.front * steer * Math.abs(bite) * quick
    if (steer * d > -0.3) k.caught = 0
    else if (!k.caught) k.caught = Math.max(0.001, clamp(1 - (k.knocked - T.save[0]) / T.save[1]))
    let gone = 1 // the rear tyres have let go
    if (k.toCome) {
      const rest = HIT.over - k.knocked
      if (rest <= dt) {
        k.swing += k.toCome
        k.toCome = 0
      } else {
        k.swing += ((k.toCome * dt) / rest) * (1 - k.caught)
        k.toCome -= k.toCome * (dt / rest + k.caught * 12 * dt)
        gone = T.gone + (1 - T.gone) * k.caught
      }
    }
    const pull =
      gone * T.hold * grip * (k.calm ? 1.35 : 1) * (0.55 + 0.45 * quick) * (1 + (T.save[2] - 1) * k.caught)
    k.swing -=
      (pull * (rear + front) +
        (lerp(T.damp[0], T.damp[1], clamp(Math.abs(t) / 0.5)) + T.save[3] * k.caught) * k.swing) *
      dt
    // Whatever keeps him sideways, after a while the kart comes straight by itself
    k.wild =
      side > 0.12 || wide === 1
        ? Math.min(2, k.wild + dt * (side < 0.45 && wide !== 1 ? 0.65 : 1))
        : Math.max(0, k.wild - 3 * dt)
    if (k.wild > T.patience)
      k.swing += (clamp(-5 * t, -5, 5) - k.swing) * Math.min(1, (k.wild - T.patience) * 30 * dt)
    if (Math.abs(t) > T.over && k.swing * d > 1.2) {
      k.spun = d
      k.toCome = 0
      k.mercy = HIT.mercy[2] + 1
    }
  }
  k.twist += k.swing * dt
  if (!k.spun && !k.toCome && Math.abs(k.twist) < 0.004 && Math.abs(k.swing) < 0.04) k.twist = k.swing = 0
  if (!air) {
    o.scrub = T.scrub * side * grip * clamp(v / 6)
    o.turn = (T.side * sin * cos * grip) / Math.max(v, 9)
    o.push = Math.max(0.25, cos)
  }
  o.hold = 1 - 0.7 * side
  return o
}
