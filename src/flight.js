// The long throw: a flight of seconds that a driver steers. One law for player and rival, asked per kart, plain numbers, nothing kept here.
// A route whose author wrote  sky:[share,share]  throws whoever leaves its lip there. From then on until he touches the ground
//   k.thrown      m/s along the strip with which he was thrown, 0: he is not in the sky. The only thing a kart remembers of it
//   his place     is on that strip, however far beside its middle, so s runs evenly under him and nobody jumps in the order
//   his height    falls with the gravity of the moon and with nothing else. How far he gets is how fast he was at the lip
//   no air        so nothing brakes him, and where his nose points changes nothing
//   steering      side jets, up to `side` m/s. brake: jets to the front. boost: jets to the back. That is how one chooses where to land
// He lands on the highest strip under him that is marked  lands:true , or on the route itself behind its gap, or on the land.
import { clamp } from './mesh.js'
export const JETS = { side: 5, out: 3.2, back: 1.1, push: 7, along: 2.6 } // m/s and m/s²: to the side, how fast it comes and by itself goes. Along the flight: at most so much more or less than thrown
const toward = (a, b, x) => (a < b ? Math.min(b, a + x) : Math.max(b, a - x))
// One tick. steer -1..1, push -1 brake .. 1 boost. Changes k.vx, k.vz
export function fly(k, r, steer, push, dt) {
  const a = r.heading(r.gaps[0][0]),
    sin = Math.sin(a),
    cos = Math.cos(a)
  let q = k.vx * cos + k.vz * sin,
    f = k.vx * sin - k.vz * cos
  if (!(k.thrown > 0)) k.thrown = Math.max(1, f)
  q = Math.abs(steer) > 0.05 ? toward(q, steer * JETS.side, JETS.out * dt) : toward(q, 0, JETS.back * dt)
  if (push)
    f = clamp(
      f + push * JETS.along * dt,
      Math.min(f, k.thrown - JETS.push),
      Math.max(f, k.thrown + JETS.push)
    )
  k.vx = f * sin + q * cos
  k.vz = q * sin - f * cos
}
// Is he over the lip and in the sky of strip r?
export const aloft = (k, r) => !!r && !!r.d.sky && k.thrown > 0
// s until he is down at height y, y as k.y
export const left = (k, y, g) => {
  const h = k.y - y,
    d = k.vy * k.vy + 2 * g * h
  return d > 0 ? Math.max(0, (k.vy + Math.sqrt(d)) / g) : 0
}
// A rival's hands in the sky: to the place he chose at the lip (k.goalX, k.goalZ, k.goalY). Answers [steer, push] in one shared array
const hands = [0, 0]
export function aim(k, r, g) {
  const t = Math.max(0.25, left(k, k.goalY, g)),
    a = r.heading(r.gaps[0][0]),
    sin = Math.sin(a),
    cos = Math.cos(a),
    X = k.goalX - k.x,
    Z = k.goalZ - k.z
  const q = k.vx * cos + k.vz * sin,
    f = k.vx * sin - k.vz * cos,
    x = (X * cos + Z * sin) / t,
    v = (X * sin - Z * cos) / t
  hands[0] = Math.abs(x - q) < 0.25 ? clamp(x / JETS.side, -1, 1) : clamp((x - q) * 1.4, -1, 1)
  hands[1] = Math.abs(v - f) < 0.6 ? 0 : clamp((v - f) * 0.6, -1, 1)
  return hands
}
// Where he wants to land. On r and on every strip marked lands an author writes  goal:[share, metres from its middle, how brave, level]:
// at the lip he takes the bravest that is within reach of his jets and not above his level, and misses its middle by what his level allows
const MISS = [5, 3.4, 2, 1.2] // m, Rookie to Expert
const AT = { x: 0, y: 0, z: 0, a: 0 }
export function choose(k, r, routes, g, level, rand) {
  const a = r.heading(r.gaps[0][0]),
    sin = Math.sin(a),
    cos = Math.cos(a),
    f = k.vx * sin - k.vz * cos,
    mood = rand() * 1.4 - 0.7
  let best = -1e9
  for (let i = 0; i < routes.list.length; i++) {
    const t = routes.list[i],
      d = t.d.goal
    if (!d || (t !== r && !t.d.lands)) continue
    t.point(d[0] * t.long, d[1], AT)
    const X = AT.x - k.x,
      Z = AT.z - k.z,
      time = Math.max(1, left(k, AT.y + 0.32, g)),
      need = Math.abs((X * sin - Z * cos) / time - f) / (JETS.push * 0.8)
    const worth = (d[2] <= level + mood ? d[2] : -d[2]) - (need > 1 ? 20 * need : 0)
    if (worth > best) {
      best = worth
      k.goalX = AT.x
      k.goalZ = AT.z
      k.goalY = AT.y + 0.32
    }
  }
  const q = (rand() * 2 - 1) * MISS[level],
    u = (rand() * 2 - 1) * MISS[level] * 3
  k.goalX += q * cos + u * sin
  k.goalZ += q * sin - u * cos
}
