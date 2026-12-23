// The works driver on Io. With a point to look at and no idea of his speed he touched a wall a dozen times a go: there are too many bends that close up.
// So here he knows the road: how fast each bend goes, gripped and in a slide, where to brake for it, and he steers along the rivals' line instead of towards a point ahead of him.
// These are the hands of the very good driver in lab/next/drive/bots.mjs, with the same small mistakes, drawn from the seed
import { racingLine } from './rivals.js'
import { angle } from './course.js'
import { clamp } from './mesh.js'
import { holds, grip } from './tyres.js'
import { SLIDE } from './slide.js'
import { FIRE } from './fire.js'
import { skilled } from './works.js'
const LAG = 4,
  EVERY = 2,
  LOOK = 0.38,
  BRAKE = 26,
  TRUST = 1.3,
  SHAKY = 0.2,
  FROM = 18,
  HOLD = 1.02,
  FEATHER = 0.3
const noise = (s) => () => {
  s = Math.imul(s ^ (s >>> 15), 1 | s)
  s ^= s + Math.imul(s ^ (s >>> 7), 61 | s)
  return ((s ^ (s >>> 14)) >>> 0) / 4294967296 - 0.5
}
// What speed he believes in at every node of his line
function profile(c) {
  const D = racingLine(c).lines[0].D,
    N = c.count,
    h = c.size,
    at = Array.from(D, (d, i) => c.at(i * h, d)),
    K = new Float64Array(N),
    dir = (a, b) => Math.atan2(b.x - a.x, -(b.z - a.z))
  for (let i = 0; i < N; i++) {
    const a = at[(i + N - 2) % N],
      b = at[i],
      d = at[(i + 2) % N]
    K[i] = angle(dir(b, d) - dir(a, b)) / (Math.hypot(d.x - a.x, d.z - a.z) / 2)
  }
  const S = K.map((k, i) => (K[(i + N - 1) % N] + 2 * k + K[(i + 1) % N]) / 4),
    F = Array.from(D, (d, i) => c.road.feel(i * h, d))
  const make = (slide) => {
    const V = S.map((k, i) => {
      let v = 60
      while (v > 6 && v * v * Math.abs(k) > TRUST * holds(v, 1, F[i].hold, slide, 0.7 * F[i].ice)) v -= 0.25
      return v
    })
    const top = V.slice()
    for (let k = 2 * N; k--;) {
      const i = k % N,
        j = (i + 1) % N,
        used = clamp((V[j] ** 2 * Math.abs(S[j])) / holds(V[j], 1, F[j].hold, slide, 0.7 * F[j].ice))
      V[i] = Math.min(
        V[i],
        Math.sqrt(V[j] ** 2 + 2 * BRAKE * Math.min(1, 0.2 + 0.8 * F[j].hold) * Math.sqrt(1 - used * used) * h)
      )
    }
    return { V, top }
  }
  const on = (a) => (s) => {
      const f = (((s % c.len) + c.len) % c.len) / h,
        i = Math.floor(f) % N,
        u = f - Math.floor(f)
      return a[i] + (a[(i + 1) % N] - a[i]) * u
    },
    gripped = make(0)
  return {
    line: on(D),
    lean: on(S.map((_, i) => (D[(i + 1) % N] - D[(i + N - 1) % N]) / (2 * h))),
    curve: on(S),
    V: on(gripped.V),
    slow: on(make(1).V),
    free: on(gripped.top),
  }
}
export function homeRun(r, c, seed = 1) {
  const { line, lean, curve, V, slow, free } = profile(c),
    p = r.player,
    rnd = noise(seed * 7919 + 31 * c.id),
    seen = [],
    act = { gas: true, steer: 0, brake: false, drift: false }
  const hands = skilled(
    { wise: 1, hold: 1.15, snap: 1, link: 1, tricks: 3, clean: 1, sure: 0.04, seed },
    r,
    c
  )
  let press = false,
    was = false,
    miss = 0,
    sharp = 1,
    late = 0,
    sliding = false
  const clear = () => [0.2, 0.5, 0.8, 1.1].every((t) => free(p.s + Math.max(20, p.speed) * t) >= 43)
  return (i, _, n) => {
    if (n % 40 === 0) {
      miss = SHAKY * 0.05 * rnd()
      sharp = 1 + SHAKY * 0.14 * rnd()
      late = Math.round(SHAKY * 6 * (rnd() + 0.5))
    }
    if (n % EVERY === 0) {
      const v = Math.max(8, p.speed),
        er = r.eruption,
        d = Math.max(8, v * (sliding ? 0.42 : LOOK)),
        on = !!(er?.on && p.leap),
        go = (er?.on && er.aim(p, d)) || c.at(p.s + d, line(p.s + d))
      const need = Math.max(...[0.1, 0.3, 0.5].map((t) => Math.abs(curve(p.s + v * t)))) * v * v
      seen.push([
        n + LAG + late,
        angle(Math.atan2(go.x - p.x, -(go.z - p.z)) - p.heading) + miss,
        curve(p.s + v * 0.25),
        need,
        (sliding || need > 30 ? slow : V)(p.s + v * 0.1) * sharp,
        on,
      ])
    }
    while (seen.length && seen[0][0] <= n) {
      const [, e, k, need, most, on] = seen.shift(),
        v = p.speed,
        bend = Math.abs(k) * v * v,
        over = v - most
      let ask = (e * 2.2) / LOOK // the turn he asks for: to the point ahead, or along his line and back to it when he is off
      if (!on && !p.leap && !sliding && !p.drift) {
        const s = p.s + v * 0.1,
          skew = angle(p.travel - c.at(s).a - Math.atan(lean(s)))
        ask =
          (v * v * curve(s) - 4 * v * Math.sin(skew) - 4.4 * clamp(p.side - line(p.s), -2.5, 2.5)) /
            Math.max(9, v) +
          miss * 4
      }
      const x = p.drift ? (ask * p.drift * v) / grip(v) - SLIDE.turn[1] : 0,
        full = (1.78 - 0.013 * v) * (1 - 0.39 * clamp((v - 34) / 12)),
        u = p.drift
          ? p.drift *
            clamp(x / (x > 0 ? SLIDE.turn[2] - SLIDE.turn[1] : SLIDE.turn[1] - SLIDE.turn[0]), -1, 1)
          : ask / full
      act.steer = (sliding ? Math.abs(e) < 0.03 : Math.abs(u) < 0.09)
        ? 0
        : Math.abs(u) > 0.55 || Math.abs(p.steer) < Math.abs(u)
          ? Math.sign(u)
          : 0
      if (p.wash > FEATHER && Math.sign(p.steer) === act.steer) act.steer = 0
      if (!sliding)
        sliding =
          !on &&
          v > 17 &&
          need > FROM * c.road.feel(p.s, p.side, r.time).hold &&
          Math.sign(e) === Math.sign(k)
      else if (p.charge >= HOLD || (bend < 14 && need < 24) || k * p.drift < 0) sliding = false
      act.drift = sliding
      act.brake = !on && over > (act.brake ? 0.3 : 1.2)
      act.gas = !act.brake && !(over > 0.2 && !sliding)
    }
    // Burns when the road ahead is straight, or when the red has run up
    if (!press)
      press =
        !act.brake &&
        !p.fried &&
        p.store >= FIRE.least &&
        (p.red >= 0.65 || (p.store >= 0.2 && n % 4 === 0 && !p.drift && clear()))
    else press = !act.brake && p.lit && !(p.red <= 0.1 && n % 4 === 0 && !clear())
    Object.assign(i, {
      gas: act.gas,
      steer: act.steer,
      brake: act.brake,
      drift: (act.drift && !act.brake) || (act.drift && p.drift),
      launch: !n,
      boost: press && !p.lit && !was,
      burn: press,
      jump: p.rampFlight && p.air > 1 && !p.trick,
    })
    was = press
    const way = hands(i)
    if (way) act.drift = sliding = way > 0
  }
}
