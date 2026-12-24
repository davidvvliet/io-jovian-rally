// Callisto, what the wheels stand on where it is not dust, and what they throw up in a drift (tread.js, view.js)
//   tread(c,s,side)   'steel' in the trough of the old catapult and with the wheels on what is left of its rail in the haul road, or null: whatever the map has there. Set as `tread` on the data of the course
//   iced(c,s,side)    does a way lie on bare ice there: the floor of the new crater. The road itself knows it by its dust (dust.js), which ends at its edge
//   ink(fx,c,side,dry)   the colours of what flies there: white on ice, grey on gravel, brown elsewhere (effects.js)
//   tail(fx,k,n,i,x,h,z,a,w)   the rooster tail of one rear wheel in a drift, dark brown where the ground is dust. k: the kart, n: 0 for the player, i: -1 left, 1 right, a: the way he looks, w: how much
import { moons } from './course.js'
// TROUGH: metres of `base` where the slabs end and the trough begins (launch-base.js); the rail itself takes hold only at 163
// REST: share of `far` with two strips of steel in it, a track apart. ON: metres beside the middle where the wheels are still on them
const TROUGH = 118,
  REST = [0.19, 0.57],
  ON = 0.6
const GRAVEL = new Set(['knobs', 'near', 'far', 'outer', 'valley', 'floor', 'ejecta', 'yard'])
const LEAN = 1.05,
  OUTER = 1.3,
  INNER = 0.8,
  RIVAL = 0.35 // how far outwards the wheels throw, 0 is straight back. The outer wheel carries the kart and throws high, the inner one low, for on its side lies the road ahead
const way = (c, side) => (side > 500 ? c.road.routes?.list[Math.round(side / 1000) - 1] : null)
export function tread(c, s, side) {
  const r = way(c, side)
  if (r?.id !== 'base' && r?.id !== 'far') return null
  const u = r.metre(s)
  if (r.id === 'base') return u > TROUGH && u < r.gaps[0][0] ? 'steel' : null
  return u > REST[0] * r.long && u < REST[1] * r.long && Math.abs(side - 1000 * r.k) < ON ? 'steel' : null
}
export function iced(c, s, side) {
  const r = way(c, side)
  return !!r?.d.ice && r.d.ice(Math.max(0, Math.min(1, r.metre(s) / r.long))) > 0
}
export const ink = (fx, c, side, dry) =>
  !dry ? fx.shaved : GRAVEL.has(way(c, side)?.id) ? fx.stony : fx.soil
export function tail(fx, k, n, i, x, h, z, a, w) {
  const outer = i * k.drift < 0
  if (fx.colors === fx.soil) fx.colors = fx.umber
  fx.emit(
    'tail',
    x,
    h + 0.06,
    z,
    k.vx,
    0,
    k.vz,
    (outer ? OUTER : INNER) * (n ? RIVAL : 1) * w,
    outer ? 2 : 1,
    h,
    a - LEAN * i
  )
}
moons[3].tread = tread
