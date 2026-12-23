// What is round the kart: air, nothing, or water. Where there is no air there is no sound but what comes up through the frame of one's own kart: the motor as a dull hum, wheels on steel or ice, a knock. No wind, no rain, nobody else
// That is so outside the hull of Juniper Heights, and on the crusts of Europa, Ganymede and Callisto. There one has at least the ground; in a long flight or a fall not even that. The ocean under Europa's ice is the calmest place of all
//   steel(tools)              the sounds, for the bank
//   pressure(r,u)             how much air there is on metre u of a way, 0..1. Its author says where the piece outside lies (`out` in routebook.js), juniper-ways.js where the two airlocks are
//   const h=new Hull(rush); h.update(t,p,c,w,go)      h.v: the air round the player. h.land: a moon without air. h.free: how deep in a flight or a fall he is, 0..1. h.carries(k): how much of another kart gets here
// Without wind the ear has nothing to tell the speed by, so there the frame tells it: roll()
// Everything goes by the place of the kart. The doors let no air out, they are only places
import { away, locks } from './clocks.js'
const PI = Math.PI,
  TAU = 2 * PI,
  { sin, exp, abs, min, max, tanh, ceil, round } = Math,
  clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x)
// [hertz the frame lets through, how much of it, the signals in his helmet, what is left of the music, how far that is shut]
const TOWN = [20000, 1, 1, 1, 20000],
  DECK = [620, 0.95, 0.6, 0.9, 2400],
  CRUST = [2600, 0.86, 0.9, 1, 20000],
  GROOVES = [2600, 1, 0.9, 1, 20000],
  FREE = [430, 0.3, 0.36, 0.1, 900],
  WATER = [1500, 0.8, 0.5, 1, 1000],
  FALL = [430, 0.8, 0.5, 1, 900]
// Outside and under water it is dull, not quiet: a way is never more than 3 dB from the road (doors.mjs, follow.mjs). FALL: Europa's fall and flight, where all but the music fades by itself once the wheels are off the ice
// GROOVES: Ganymede, a little fuller, so that its road is as loud as it was while it still had wind
const go_ = (x, a, b) => {
    const t = clamp((x - a) / (b - a))
    return t * t * (3 - 2 * t)
  },
  mix = (a, b, k) => a.map((x, i) => (i % 4 ? x + (b[i] - x) * k : x * (b[i] / x) ** k))
const WHEELS = 0.62 // metres from the middle of the kart to an axle
// Joints, in metres of a way, as drawn in juniper-outside.js: [first, distance, every how manieth is a sill]
const PLATES = { hull: [2.875, 5.75, 2], tether: [5.75, 11.5, 1] },
  DOORSTEP = [0.8, 1.6]
const spans = new WeakMap()
const span = (r) => {
  let s = spans.get(r)
  if (s === undefined) {
    const a = r.d?.out ? away(r) : null
    s = a ? { a, l: locks(r) } : null
    spans.set(r, s)
  }
  return s
}
export function pressure(r, u) {
  const s = span(r)
  if (!s) return 1
  if (!s.l) return u > s.a[0] && u < s.a[1] ? 0 : 1
  const [[a, b], [c, d]] = s.l
  return u <= a || u >= d ? 1 : u < b ? 1 - (u - a) / (b - a) : u <= c ? 0 : (u - c) / (d - c)
}
export function steel({ once, loop, dull, low, band, noise, crack, SR }) {
  // A wheel falls into the gap between two plates. Felt more than heard: no edge, two tones of the plate. And at the sills a deep one
  once('oJoint', 0.26, () => {
    const n = dull(0.05)
    return (t) => {
      const k = min(1, t / 0.0025)
      return tanh(
        k *
          (1.1 * sin(TAU * (88 * t + 0.35 * (1 - exp(-70 * t)))) * exp(-26 * t) +
            0.85 * sin(TAU * 214 * t) * exp(-30 * t) +
            0.55 * sin(TAU * 391 * t) * exp(-40 * t) +
            1.6 * n(noise()) * exp(-40 * t))
      )
    }
  })
  once('oSill', 0.55, () => {
    const n = dull(0.04)
    return (t) => {
      const k = min(1, t / 0.003)
      return tanh(
        k *
          (1.35 * sin(TAU * (54 * t + 0.7 * (1 - exp(-46 * t)))) * exp(-10 * t) +
            0.7 * sin(TAU * 137 * t) * exp(-14 * t) +
            0.62 * sin(TAU * 268 * t) * exp(-20 * t) +
            0.34 * sin(TAU * 433 * t) * exp(-30 * t) +
            2.0 * n(noise()) * exp(-28 * t))
      )
    }
  })
  // Rubber on steel plate: a low murmur, and the plate that answers a little
  loop('oDeck', 1.6, () => {
    const a = dull(0.035),
      b = band(5),
      c = band(7),
      g = low(0.0014)
    return (t) =>
      tanh(2.6 * a(noise()) * (0.8 + 7 * abs(g(noise()))) + 0.4 * b(noise(), 146) + 0.22 * c(noise(), 262))
  })
  // Grating, three bars to the metre: at 30 m/s that is a tone of 90 hertz. It is played as fast as one drives
  loop(
    'oGrate',
    1,
    () => {
      const g = low(0.0016),
        n = dull(0.05)
      return (t) => {
        const e = 0.8 + 5 * abs(g(noise()))
        return tanh(
          e *
            (0.8 * sin(TAU * 90 * t) +
              0.5 * sin(TAU * 180 * t + 0.6) +
              0.34 * sin(TAU * 270 * t + 1.9) +
              0.2 * sin(TAU * 450 * t + 0.3) +
              0.12 * sin(TAU * 540 * t)) +
            0.9 * n(noise())
        )
      }
    },
    0,
    1
  )
  // The road through wheels and frame, no air in between: a dark roar that rolls in waves. And what is screwed to a frame and shakes at speed: many small hard knocks with a short ring
  loop('fRoar', 1.7, () => {
    const a = band(0.8),
      b = band(1.1),
      d = dull(0.035),
      g = low(0.0018)
    return (t) =>
      tanh((1.3 * a(noise(), 340) + 0.62 * b(noise(), 760) + 1.5 * d(noise())) * (0.72 + 7 * abs(g(noise()))))
  })
  loop('fRattle', 1.3, () => {
    const v = Array.from({ length: 10 }, () => ({ t: 9, f: 1, a: 0 })),
      TONES = [930, 1240, 1480, 1890, 2370, 2920, 3560],
      a = band(1)
    let k = 0
    return (t) => {
      if (noise() * 0.5 + 0.5 < 240 / SR) {
        const q = v[(k = (k + 1) % 10)]
        q.t = 0
        q.f = TONES[((noise() * 0.5 + 0.5) * 6.99) | 0] * (1 + 0.02 * noise())
        q.a = (0.3 + 0.7 * abs(noise())) * (noise() > 0 ? 1 : -1)
      }
      let y = 0
      for (const q of v)
        if (q.t < 0.03) {
          y += q.a * sin(TAU * q.f * q.t) * exp(-210 * q.t)
          q.t += 1 / SR
        }
      return tanh(0.62 * y + 0.5 * a(noise(), 1900))
    }
  })
}
// What is not a thing out there but an instrument in his helmet stays clear
const CLEAR = /^(rPing|rClick|drive|b[A-Z])/
export class Hull {
  constructor(rush) {
    const r = (this.r = rush),
      c = rush.ctx,
      m = rush.s.mix
    this.frame = c.createBiquadFilter()
    this.frame.type = 'lowpass'
    this.frame.Q.value = 0.35
    this.frame.frequency.value = 20000
    this.left = c.createGain()
    this.frame.connect(this.left)
    this.left.connect(m.effects)
    this.tell = c.createGain()
    this.tell.connect(rush.hits)
    this.hush = c.createGain()
    m.score.disconnect()
    m.score.connect(this.hush)
    this.hush.connect(rush.duck)
    this.plugged = false
    this.clear()
  }
  clear() {
    this.v = 1
    this.at = null
    this.way = null
    this.said = ''
    this.up = 0
    this.free = 0
    this.lost = 0
    this.last = null
    this.reopen()
  }
  // A race that ends out there must not leave its silence to the menu and to the next map: everything is open again until update() says otherwise
  reopen() {
    if (!this.shut) return
    this.shut = false
    const r = this.r,
      t = r.ctx.currentTime,
      g = (q, x) => q.setTargetAtTime(x, t, 0.05)
    for (const q of [
      r.air.gain,
      r.town.out.gain,
      r.place.spots.gain,
      this.left.gain,
      this.tell.gain,
      this.hush.gain,
    ])
      g(q, 1)
    g(this.frame.frequency, 20000)
    r.open = 20000
    g(r.lid.frequency, 20000)
  }
  // Only where there is an outside does anything go through the frame. Everywhere else the way is as it was
  plug(on) {
    if (on === this.plugged) return
    const r = this.r
    this.plugged = on
    r.dip.disconnect()
    r.dip.connect(on ? this.frame : r.s.mix.effects)
  }
  // Where a blow goes: out there it comes through the frame like everything else
  bus(name) {
    return !this.plugged ? this.r.hits : !CLEAR.test(name) && this.v < 0.5 ? this.r.world : this.tell
  }
  update(t, p, c, w, go) {
    const r = this.r
    if (this.course !== c) {
      this.course = c
      const list = c.road.routes?.list ?? []
      this.land = (c.id === 1 || c.id === 2 || c.id === 3) && list.length > 0
      this.plug(this.land || list.some((q) => span(q)))
      this.said = ''
    }
    const dt = clamp(t - (this.last ?? t), 0, 0.1)
    this.last = t
    if (!this.plugged) {
      this.v = 1
      return
    }
    let T,
      tc = 0.025,
      slow = 0.05
    if (this.land) {
      // Off the ground nothing comes up any more: a jump grows quiet, a long flight falls silent. The music only leaves when it takes long
      const F = c.id === 1 ? FALL : FREE,
        shelf = r.race.shelf,
        leap = p.leap?.fly ? (p.leap.t % 1000) - (shelf?.way?.rim ?? 0) : -1
      this.up = p.air > 0.1 && !p.wet ? this.up + dt : 0
      const sky = p.thrown > 0,
        free = p.wet
          ? 0
          : max(
              0.75 * go_(this.up, 0.35, 1.3),
              go_(this.up, sky ? 0.02 : 1.1, sky ? 0.35 : 2.4),
              shelf?.calm?.(p) || 0,
              leap > 0 ? 1 : 0
            ),
        lost = p.wet
          ? 0
          : max(go_(this.up, sky ? 0.3 : 1.2, sky ? 1.6 : 2.8), shelf?.calm?.(p) || 0, leap > 0 ? 1 : 0)
      this.free = free
      this.spout = !!p.leap?.fly && !!shelf && leap <= 0
      this.v = 0
      T = p.wet || this.spout ? WATER : mix(c.id === 2 ? GROOVES : CRUST, F, free)
      if (T !== WATER)
        T[0] = round((T[0] * (1 + 1.1 * (1 - free) * go_(this.roll(t, p, go), 18, 50))) / 100) * 100
      if (!p.wet && !this.spout) ((T[3] = 1 + (F[3] - 1) * lost), (T[4] = 20000 * (F[4] / 20000) ** lost))
      tc = p.wet ? 0.03 : p.air > 0.1 ? 0.05 : 0.012
      if (F === FALL && free > 0) slow = 0.3
    } else {
      this.v = w ? pressure(w.r, w.u) : 1
      T = mix(DECK, TOWN, this.v)
    }
    const said = T.map((x) => x.toPrecision(3)).join()
    if (said !== this.said) {
      this.said = said
      this.shut = true
      const v = this.v,
        g = (q, x, k = tc) => q.setTargetAtTime(x, t, k)
      g(r.air.gain, v)
      g(r.town.out.gain, v)
      g(r.place.spots.gain, v)
      g(this.frame.frequency, T[0])
      g(this.left.gain, T[1])
      g(this.tell.gain, T[2])
      g(this.hush.gain, T[3], max(tc, slow))
      r.open = T[4]
      g(r.lid.frequency, T[4], max(tc, slow))
    }
    this.joints(t, p, w, go)
  }
  // How fast he is, felt in the metal: the roar grows evenly, the rattle late and then quickly, and while it burns the whole frame shakes. Answers his speed
  roll(t, p, go) {
    const r = this.r,
      v = abs(p.speed) * (r.race.pace || 1) * clamp(r.race.slow ?? 1),
      w = clamp(v / 50, 0, 1.25),
      on = go && p.air <= 0.1 && !p.wet && !p.leap?.fly ? 1 : 0,
      burn = p.boost > 0 ? 1 : 0,
      tc = on ? 0.05 : 0.025,
      part = r.race.course.id === 2 ? 0.7 : 1 // Ganymede has its ice grains besides (rift.js)
    r.set(
      'roar',
      'fRoar',
      t,
      on * 0.8 * max(0, w - 0.22) ** 1.35 * part,
      0.62 + 0.55 * w,
      undefined,
      tc,
      r.world,
      2
    )
    r.set(
      'metal',
      'fRattle',
      t,
      on * (0.19 * w ** 2.4) * (1 + 0.1 * burn) * part,
      0.72 + 0.34 * w + 0.06 * burn,
      undefined,
      tc,
      r.world,
      1
    )
    return v
  }
  // Another kart. Ice carries sound, so he is there as long as both have their wheels on it; water carries it even better
  carries(k) {
    const p = this.r.race.player
    return p.wet
      ? k.wet
        ? 0.7
        : 0
      : k.wet || p.air > 0.1 || k.air > 0.1 || abs(k.side - p.side) > 60
        ? 0
        : 0.32
  }
  // The joints under the wheels, put on the clock a little ahead like what stands beside the road. Front axle, then the rear one
  joints(t, p, w, go) {
    const r = this.r,
      s = w && span(w.r),
      plan = s && PLATES[w.r.id],
      v = max(0, p.speed * (r.race?.pace || 1) * clamp(r.race?.slow ?? 1))
    if (!plan || !go || v < 4) {
      this.at = null
      return
    }
    const u = w.u + WHEELS
    if (this.way !== w.r || this.at === null || abs(this.at - u) > v * 0.18 + 6) this.at = u
    this.way = w.r
    const from = max(this.at, u),
      to = u + v * 0.16
    if (to <= from) return
    this.at = to
    if (p.air > 0.1) return
    const hit = (at, sill, k, rate = 1) => {
      const wait = (at - u) / v,
        q = clamp(v / 36, 0.3, 1.3)
      r.shot(sill ? 'oSill' : 'oJoint', k * q, {
        at: wait,
        rate: rate * (0.96 + 0.08 * r.dice()),
        rank: sill ? 2 : 1,
        bus: r.world,
      })
      if (sill)
        r.shot('oSill', 0.62 * k * q, {
          at: wait + (2 * WHEELS) / v,
          rate: 1.06 * rate,
          rank: 1,
          bus: r.world,
        })
    }
    const [a, b] = s.l?.[0] ?? [0, 0],
      each = (first, step, x, y, f) => {
        for (let n = max(0, ceil((x - first) / step)); first + n * step < y; n++) f(first + n * step, n)
      }
    if (b > a) each(a + DOORSTEP[0], DOORSTEP[1], max(from, a), min(to, b), (at) => hit(at, 0, 0.09, 1.5))
    const [first, step, every] = plan
    each(first, step, max(from, s.l ? b : s.a[0]), min(to, s.a[1]), (at, n) =>
      hit(at, n % every === 0, n % every === 0 ? 0.16 : 0.095)
    )
  }
}
