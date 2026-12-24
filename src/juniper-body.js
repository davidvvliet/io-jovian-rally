// Juniper Heights: what stands in the garage one drives through and is solid. A car that hovers in one of the two bays and changes over to the other one once in a lap: it rises, crosses over whoever drives there and comes down,
// and the walls of the house. Pure numbers, nothing allocated per tick; the player, the rivals and the picture ask the same functions, with the clock of the race and its seed.
//   parked(r,t,seed)          where the car is at t seconds: {u,q,up,solid,soon,wink} on the way r (metres along it, metres to its right, metres it has risen; solid: so low that a kart runs into it; soon: it is changing over or
//                             will within 1.5 s; wink: the side its lamp blinks on, -1, 0, 1). Reused
//   body(r,k,t,seed)          a kart k on the way r that touches one of them: moves it out and answers like Strip.touch, for rail() of contact.js. Otherwise null
//   clear(l,r,u,t,seed)       l=[from,to], the metres to the right that a driver u metres along the way may aim for: only what is free
//   nose(r)                   {u,q,R,u1,at(u),kerb}: the round nose where the drive leaves the road, its middle and radius; at(u): the barrier from there to the corner post of the house; kerb: how long
//                             the soft kerb before it is. The plan draws them there. The kerb parts who comes on it, to the road or into the drive, whichever way he is going, and nothing on the nose holds him
const { sin, cos, abs, min, max, hypot, atan, atan2, PI } = Math,
  ease = (a, b, v) => {
    v = (v - a) / (b - a)
    v = v < 0 ? 0 : v > 1 ? 1 : v
    return v * v * (3 - 2 * v)
  }
export const BAY = 3.75,
  EVERY = 56,
  FIRST = 14,
  GLIDE = 4.8,
  RISE = 3.2 // the bays lie that far beside the middle: beside the car the middle of the house stays free, .68 m to either side for a kart. It changes over every so many
// seconds, for the first time after FIRST, in GLIDE seconds. A second and a half before it blinks to the side it will go to and sinks on its springs, then up by RISE, which is seen for a second before it goes anywhere, then across under the beam and down. So nobody finds it in his way who saw the way free
const LONG = 4.05,
  WIDE = 1.42,
  KART = [2.5, 1.65],
  ROUND = 2.4,
  HIGH = 2.1,
  WALL = 4.75
const here = { u: 0, q: 0, up: 0, solid: true, soon: false, wink: 0 },
  lie = { x: 0, y: 0, z: 0, a: 0 },
  at = { x: 0, y: 0, z: 0, a: 0 },
  hit = { over: 1, back: 0, far: 0, turn: 0, at, parked: true }
const house = (r) => (r.id === 'garage' && r.roof.length ? r.roof[0] : null)
// The way at u, q into `lie`, on the lap of the kart: x grows by a turn of the town a lap, and a kart that touches something must not fall back to the x of the first one
const lay = (r, k, u, q) => {
  r.point(u, q, lie)
  const t = r.c.turn
  if (t) lie.x += t * Math.round((k.x - lie.x) / t)
}
export function parked(r, t, seed = 0) {
  const h = house(r),
    n = (t - FIRST) / EVERY,
    k = Math.floor(n),
    d = (n - k) * EVERY,
    first = ((seed * 7919) >>> 3) & 1,
    side = (k) => ((k + first) & 1 ? 1 : -1),
    a = n < 0 ? side(-1) : side(k - 1),
    b = n < 0 ? a : side(k),
    e = n < 0 ? 1 : ease(1.2, 3, d)
  here.u = (h[0] + h[1]) / 2 - 0.4
  here.q = BAY * (a + (b - a) * e)
  const up = (here.up =
    (n < 0 ? 0 : RISE * (ease(0, 1.6, d) - ease(2.8, GLIDE, d)) - 0.13 * (1 - ease(0, 0.4, d))) -
    0.13 * ease(EVERY - 1.2, EVERY - 0.4, d))
  here.solid = up < (d < 2 ? 1.6 : 2.6)
  here.soon = (n >= 0 && d < GLIDE) || EVERY - d < 1.5
  here.wink = EVERY - d < 1.5 ? -b : n >= 0 && d < 3 ? b : 0
  return here
}
const BOW = 0.32,
  SHOVE = 0.07,
  BOTH = 1.4 // how steep it throws off; metres a tick for who stands before it; and as long as the car is that near the middle there is room on both sides of it
const rail = (h, u) => -(WALL + 1.95 + max(0, h[0] - u) * 0.21),
  TIP = 5.2,
  ROUNDED = 1.35,
  KERB = 13,
  HOLD = ROUNDED + 0.3 + 1.65 // the barrier; the middle of its round nose lies TIP before the house. HOLD: from there to the middle of a kart that touches it
export const nose = (r) => {
  const h = house(r)
  return (
    h && {
      u: h[0] - TIP,
      q: rail(h, h[0] - TIP) - ROUNDED,
      R: ROUNDED,
      u1: h[0],
      at: (u) => rail(h, u),
      kerb: KERB,
    }
  )
}
const LEAD = 0.16,
  TURN = 0.04,
  WHEEL = 1.65 // the kerb: metres to the side and radians a tick, and how far beside the middle of a kart his wheels roll
// How far to the left of the middle a kart gets there; w: 1 right of the barrier, -1 left of it
const face = (h, u) => (u > h[1] ? -WALL - (u - h[1]) * 0.3 : rail(h, u) + 1.95)
// Left of that barrier is the main road, whose tarmac takes him back. In metres to the right of the way, for every metre of the way from h[0]-BACK on
const BACK = 22,
  lap = new WeakMap(),
  road = (r, h, u) => {
    let t = lap.get(r)
    if (!t) {
      const p = {}
      t = Float64Array.from({ length: 50 }, (_, i) => {
        const v = h[0] - BACK + i,
          main = (q) => {
            r.point(v, q, p)
            return r.all.main(p.x, p.z, r.s(v)).side
          },
          M = main(0)
        return ((8.5 - M) * 10) / (M - main(-10))
      })
      lap.set(r, t)
    }
    const i = max(0, min(48, Math.floor(u - h[0] + BACK)))
    return t[i] + (t[i + 1] - t[i]) * (u - h[0] + BACK - i)
  }
// The soft kerb and the round nose behind it. Who comes on it is led past the nose on the side to which he is going
function part(r, h, k, u, q) {
  const cu = h[0] - TIP,
    cq = rail(h, cu) - ROUNDED,
    du = u - cu,
    dq = q - cq,
    d = hypot(du, dq),
    tar = road(r, h, u)
  if (d > HOLD && (q - WHEEL > -r.half(u) || q < tar)) return null
  r.point(u, q, lie)
  const b = atan((road(r, h, u + 0.5) - tar) / 0.5),
    fast = hypot(k.vx, k.vz) > 3,
    to = fast ? atan2(k.vx, -k.vz) - lie.a : 0,
    a = atan2(sin(to), cos(to)) // where the road leads and where he goes, from the way's point of view
  const off = dq * cos(a) - du * sin(a),
    way = off + 3 * max(-1, min(1, (a - b / 2) / (-b / 2))) > 0 ? 1 : -1,
    near = d < HOLD ? HOLD - d : 0
  if (!near && (way > 0 ? off > HOLD : q <= tar || abs(a) > 1.2)) return null
  let U = u,
    Q = q
  if (near) {
    const m = min(near, 0.4) / (d || 1)
    U += du * m
    Q += dq * m
  } else Q += way > 0 ? min(LEAD, HOLD - off) : -min(LEAD + 0.2 * max(0, min(1, (u - cu) / 4 + 1.5)), q - tar) // on the side of the road it brings him back onto the tarmac, before the wall of the drive begins
  const side = k.side - q,
    goal = way > 0 ? 0.05 : b - 0.06,
    step = max(0, min(TURN, way * (goal - a)))
  lay(r, k, U, Q)
  k.x = at.x = lie.x
  k.z = at.z = lie.z
  at.y = lie.y
  at.a = lie.a
  k.s += r.s(U) - r.s(u)
  k.side = hit.back = side + Q
  hit.soft = true
  hit.over = -way
  hit.turn = a + way * (step - 0.02)
  return hit
}
export function body(r, k, t, seed) {
  const h = house(r)
  if (!h) return null
  r.find(k.x, k.z)
  let { u, q } = r
  if (u < h[0] - TIP - KERB || u > h[1] + 7) return null
  if (u < h[0] - TIP) return part(r, h, k, u, q)
  const car = parked(r, t, seed),
    X = u - car.u,
    Y = q - car.q,
    ex = max(abs(X) - (LONG + KART[0] - ROUND), 0),
    ey = max(abs(Y) - (WIDE + KART[1] - ROUND), 0),
    sx = X < 0 ? -1 : 1,
    sy = Y < 0 ? -1 : 1
  let nu = 0,
    nq = 0,
    deep = 0 // which way it is pushed: along the way, to the right
  if (car.solid && abs(X) < LONG + KART[0] && abs(Y) < WIDE + KART[1] && k.y - r.top(u, q) < HIGH + car.up) {
    // Between the car and the wall there is no room for a kart. Who stands there when it comes down is pushed out along it. And never far in one tick
    if (abs(car.q + sy * (WIDE + KART[1])) > WALL) {
      nu = X > -1 ? 1 : -1
      deep = LONG + KART[0] - abs(X)
    } else if (ex > 0 || ey > 0) {
      const l = hypot(ex, ey)
      deep = ROUND - l
      nu = (ex / l) * sx
      nq = (ey / l) * sy
    } else {
      const a = LONG + KART[0] - abs(X),
        b = WIDE + KART[1] - abs(Y)
      if (a < b) {
        deep = a
        nu = sx
      } else {
        deep = b
        nq = sy
      }
    }
    deep = min(deep, 0.4, max(car.up > 0 ? 0.13 : 0.09, abs(k.speed) * 0.02)) // as quickly as he came in; who stands there when it comes down is blown aside before it is over him
  }
  // Its nose throws off to the side that is free, as the bow of a boat does: a kart that comes at it from behind goes round it and does not stop dead before it
  const bow = deep > 0 && nu < 0 && abs(nu) > abs(nq) * BOW,
    free = abs(car.q) < BOTH ? sy : car.q < 0 ? 1 : -1
  // Who hardly moves any more right before it is led to the free side at walking pace, whether he touches it or has just bounced off
  if (
    car.solid &&
    abs(k.speed) < 16 &&
    X < 0 &&
    X > -(LONG + KART[0] + 0.8) &&
    abs(Y) < WIDE + KART[1] &&
    k.y - r.top(u, q) < HIGH
  ) {
    const n =
      q + max(-0.35, min(0.35, max(-WALL, min(WALL, q + free * SHOVE * min(1, 2 - abs(k.speed) / 8))) - q))
    lay(r, k, u, n)
    k.x = lie.x
    k.z = lie.z
    k.side += n - q
    q = n
  }
  let turn = 0
  if (!(deep > 0)) {
    // the walls: they lead him along
    const w = u < h[0] - 1.2 && q < rail(h, u) ? -1 : 1,
      left = u > h[1] + 5 ? -99 : w < 0 ? road(r, h, u) : face(h, u),
      right = u > h[0] - 6 && u < h[1] ? (u < h[0] ? WALL + (h[0] - u) * 0.34 : WALL) : 99 // before the house it opens as the edge of the drive does, so that both meet. From the wall of the drive on nobody comes past its barrier any more
    if (w > 0 && q < left) {
      deep = min(max(0.28, abs(k.speed) * 0.012), left - q)
      nq = 1
    } else if (w < 0 && q > left && left > -90) {
      deep = min(0.35, q - left)
      nq = -1
    } else if (q > right) {
      deep = min(0.45, q - right)
      nq = -1
    } else return null // never far in one tick
    if (left > -90 && q <= 0)
      turn = max(
        -0.7,
        min(
          0.7,
          atan(
            (w < 0 ? road(r, h, u + 0.3) - road(r, h, u - 0.3) : face(h, u + 0.3) - face(h, u - 0.3)) / 0.6
          )
        )
      )
  }
  const U = u + nu * deep,
    Q = nu ? q + max(-0.28, min(0.28, max(-WALL, min(WALL, q + nq * deep)) - q)) : q + nq * deep,
    side = k.side - q
  lay(r, k, U, Q)
  k.x = at.x = lie.x
  k.z = at.z = lie.z
  at.y = lie.y
  at.a = lie.a
  k.s += r.s(U) - r.s(u)
  k.side = hit.back = side + Q
  hit.soft = !nu && u < h[0] && q < 0 // the barrier turns him along it like a bank of straw
  if (bow) {
    hit.over = -free
    hit.turn = free * atan(BOW)
    return hit
  }
  // n points into it. The line along it is the one that leads on, or round it on the side that is free
  const sa = sin(lie.a + turn),
    ca = cos(lie.a + turn),
    nx = -(nu * sa + nq * ca),
    nz = -(-nu * ca + nq * sa)
  let line = atan2(nz, nx)
  const fu = sin(line) * sa + cos(line) * ca,
    fq = sin(line) * ca - cos(line) * sa
  hit.over = 1
  if (fu * abs(nq) + fq * free * abs(nu) < 0) {
    line += PI
    hit.over = -1
  }
  hit.turn = line - lie.a
  return hit
}
export function clear(l, r, u, t, seed) {
  const h = house(r)
  if (!h || u < h[0] - 46 || u > h[1] + 2) return l
  const car = parked(r, t, seed),
    base = (l[0] + l[1]) / 2,
    mid = 1000 * Math.round(base / 1000),
    edge = WIDE + KART[1] + 0.25
  if (u < h[1]) {
    l[0] = max(l[0], mid - WALL + 0.3)
    l[1] = min(l[1], mid + WALL - 0.3)
  }
  if (u < car.u + LONG + KART[0]) {
    if (car.soon || car.q < 0) l[0] = min(mid - BAY + edge, l[1] - 0.2)
    if (car.soon || car.q > 0) l[1] = max(mid + BAY - edge, l[0] + 0.2)
  } // while it changes over: between both bays
  return l
}
