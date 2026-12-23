// Jupiter's radiation: how much of it is where and when. The same for everybody and in every race.
//   dose(course,s,side,t)   0..1 at metre s, side metres right of the middle, t seconds into the race, out in the open
//   shade(course,s,side,t)  0..1 how much of it something there keeps off
//   front(course,t,out)     the next wave: out.in s until it is here, negative once it is, out.k 0..1 how strong it is now. false when none is in sight
// A map can say more itself:
//   course.shelters=[[from,to,left,right,share],...]   metres of road in the shade: bridges, tunnels, arches, big rocks
//   course.hot=[[from,to,dose],...]                    stretches that are hotter
//   course.tide.shelter(s,side,t)                      shade that moves, 0..1
//   course.shield(s,side,t)                            whatever else it needs: share that gets through, 0..1, 0 under water
import { clamp } from './mesh.js'
import { CLOCK, X } from './tide.js'
// base: everywhere, all the time.   wave: first, every, s of the race. rise, stay, fall in s
export const BELT = {
  0: { base: 0.25, first: CLOCK.start + X.wave, every: CLOCK.period, stay: 3, rise: 0.6, fall: 1.6, wave: 1 }, // Io: 5.5 s after each high tide the volcanoes' plasma arrives
  1: { base: 0.32 }, // Europa: hot on the ice, nothing in the ocean
  2: {
    base: 0,
    hot: [
      [235, 430, 0.9],
      [1010, 1180, 0.9],
      [1770, 1960, 1],
    ],
  }, // Ganymede's own field shields, except where the aurora comes down
  6: { base: 0.6 }, // Ring Run: out in the open, inside Io's orbit
}
const SHADE = {
  0: [
    [0, 1.5, -9, 9],
    [513, 519.5, -9, 9],
    [595.5, 601.5, -9, 9],
    [801.5, 808.5, -9, 9],
    [932.5, 938.5, -9, 9],
    [1038.5, 1041.5, -9, 9],
    [1374, 1376, -9, 9],
  ],
} // Io's arch, gantries, pipes, conveyor
const EDGE = 14 // m over which a hot stretch comes and goes
export const belt = (c) => BELT[c.id]
export const WARN = 4 // s of warning, of the clock on the wall
export function front(c, t, out) {
  const b = BELT[c.id]
  if (!b?.every) return false
  let x = t - b.first
  x -= b.every * Math.max(0, Math.round(x / b.every))
  const end = b.stay + b.fall
  if (x > end) x -= b.every
  out.in = -x
  out.k = x < -b.rise ? 0 : x < 0 ? 1 + x / b.rise : x < b.stay ? 1 : clamp(1 - (x - b.stay) / b.fall)
  return true
}
const W = { in: 0, k: 0 }
export function shade(c, s, side, t) {
  if (side > 500) return c.road.routes.shade(s, side)
  const L = c.len
  s -= L * Math.floor(s / L)
  let k = c.tide?.shelter ? c.tide.shelter(s, side, t) : 0
  const list = c.shelters ?? (c.tide ? null : SHADE[c.id])
  if (list)
    for (let i = 0; i < list.length; i++) {
      const q = list[i]
      if (s >= q[0] && s <= q[1] && side >= (q[2] ?? -99) && side <= (q[3] ?? 99)) k = Math.max(k, q[4] ?? 1)
    }
  return k
}
export function dose(c, s, side, t) {
  const b = BELT[c.id]
  if (!b) return 0
  const L = c.len
  s -= L * Math.floor(s / L)
  let d = b.base
  const hot = c.hot ?? b.hot
  if (hot)
    for (let i = 0; i < hot.length; i++) {
      const h = hot[i]
      d = Math.max(d, h[2] * clamp(Math.min(s - h[0], h[1] - s) / EDGE))
    }
  if (b.every && front(c, t, W)) d = Math.max(d, b.wave * W.k)
  if (c.shield) d *= c.shield(s, side, t)
  return d
}
