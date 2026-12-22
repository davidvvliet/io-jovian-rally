// Juniper Heights: the glass road is laid in panes, and every joint knocks under the wheels, front axle and back. Every second joint
// lies on a beam: a deep thump of the whole frame, the ones between only rattle. The joints heard are the joints seen (juniper-steel.js).
//   panes(sound,race,s,v,rolling)   once a picture, from Sound.update. s: metres into the lap, v: 0..1 of 50 m/s
import { GLASS, PANE, over, spans } from './juniper.js'
const { sin, exp, PI, floor, round } = Math,
  TAU = 2 * PI,
  AXLES = 2.1,
  AHEAD = 0.05,
  plans = new WeakMap(),
  last = new WeakMap()
function knock(ctx) {
  const R = ctx.sampleRate,
    b = ctx.createBuffer(1, round(R * 0.42), R),
    d = b.getChannelData(0)
  let seed = 7,
    low = 0
  for (let i = 0; i < d.length; i++) {
    const t = i / R,
      n = (seed = (Math.imul(seed, 1664525) + 1013904223) | 0) / 2147483648
    low += (n - low) * 0.24
    const body = exp(-15 * t) * sin(TAU * (58 * t + 0.62 * (1 - exp(-38 * t)))),
      pane = 0.2 * exp(-30 * t) * sin(TAU * 228 * t) + 0.09 * exp(-46 * t) * sin(TAU * 611 * t),
      rattle = 0.34 * low * (exp(-44 * t) + 0.45 * exp(-70 * Math.abs(t - 0.045)))
    d[i] = Math.tanh(1.5 * body + pane + rattle) * Math.min(1, t * 700) * Math.min(1, (0.42 - t) * 16) * 0.8
  }
  return b
}
export function panes(sound, race, s, v, rolling) {
  const c = race?.course
  if (!c?.turn || !rolling || v < 0.08) {
    if (race) last.delete(race)
    return
  }
  if (!over(c, s, GLASS)) {
    last.delete(race)
    return
  }
  let plan = plans.get(c)
  if (!plan) {
    plan = spans(c, GLASS).map(([a, b]) => ({
      a,
      b,
      n: round((b - a) / PANE),
      h: (b - a) / round((b - a) / PANE),
    }))
    plans.set(c, plan)
  }
  const g = plan.find((g) => s >= g.a - 1 && s <= g.b + 1)
  if (!g) return
  // Pictures come 60 times a second, joints five times: each is put on the clock a little before it is reached, at its own moment
  const speed = v * 50,
    next = floor((s - g.a) / g.h) + 1,
    wait = (g.a + next * g.h - s) / speed
  if (wait > AHEAD || next > g.n || last.get(race) === next) return
  last.set(race, next)
  sound.samples.knock ??= knock(sound.ctx)
  const deep = next % 2 === 0,
    t = sound.ctx.currentTime + wait,
    bus = sound.mix.fx,
    k = (0.35 + 0.65 * v) * (deep ? 0.3 : 0.13),
    rate = (deep ? 0.92 : 1.34) + 0.1 * v
  for (const [d, m] of [
    [0, 1],
    [AXLES / speed, 0.8],
  ])
    sound.play(bus, 'knock', t + d, rate, k * m, 0.26, rate, 0.002, 0.05)
}
