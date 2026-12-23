// EUROPA'S ROUTES (what may stand here: routes.js). The ocean is one strip with the same middle as the road above it, DEEP metres lower, and every lap uses it:
//   lap 1       the crack in the ice is a scar, shut
//   lap 2       it has opened, for everybody at once: straight on where the road turns away to the right, down a ramp of ice, over the lip, 3 s of fall, along the ridge of lava, up with the geyser
//   last lap    the shelf breaks. Whoever falls off the road comes down on the same strip, and so may take what leaves it as well
// `deep` tells routes.js three things: its heights count from the land as it was made (course.bed), not from ground that sinks. Nobody leaves it over its edge.
// And whoever is in the water within its width is on it, however he got there (follow). `laid(strip)` is called once it is laid out, `planned(way)` for the line of the rivals
import { CatmullRomCurve3, Vector3 } from 'three'
import { clamp, lerp } from './mesh.js'
// How far the ground lies below the land in the crack under the ledge, as deep as the snow in it. For cameras, shadows and whatever else asks for the ground. A little deeper than the snow: who falls comes down on that (Routes.depth)
export function crack(c) {
  const r = c.road.routes?.list.find((r) => r.id === 'snow')
  if (!r) return null
  let edge = new Float64Array(77).map((_, i) => r.mix(r.Y, i))
  const deep = (x, z) => {
    if (!r.inbox(x, z)) return 0
    const a = r.u,
      b = r.q
    r.find(x, z)
    const u = r.u,
      q = r.q
    r.u = a
    r.q = b // (somebody may be reading the strip right now)
    if (u < 0 || u > 76) return 0
    const e = Math.abs(q) - r.wide(u, q || 1) - 1.5
    if (e > 2) return 0
    // Between the snow and the bridge of ice it lies as high as the snow's edge: a slot 1.5 m wide and 3 m deep was there, and who fell into it drove up through the side of the bridge
    const slot = q < 0 && u > 30 ? Math.min(1, Math.max(0, e + 2.3)) : 0,
      d = c.land(x, z) - r.mix(r.Y, u) - slot * (edge[Math.round(u)] - r.mix(r.Y, u))
    return d < 0.4 ? 0 : (d + 1.2 - 1.25 * slot) * Math.min(1, (d - 0.4) / 1.6) * (e < 0 ? 1 : 1 - e / 2)
  }
  // The height of the snow's edge under the bridge, per metre. Its surface asks for the ground in turn, so it is measured once, with the ground as it is without
  c.crack = deep
  const high = edge.map((_, i) => r.top(i, -r.half(i)))
  edge = high
  return deep
}
const RIME = [0.55, 0.66] // from here on, share of the trough, rime lies on its ice, all of it from the second number on. It takes what a kart has above 36 m/s. Bare to its end the trough won 2.1 s for a good driver, who has a boost there
const POWDER = [0.52, -3.5] // the field of deep snow between the groove behind the crack and the road, s 1374 to 1452: from this share of the strip on, and from there to its right, m. It brakes there, and iceways.js draws drifts there and nowhere else. The snow in the crack is firm
export const DEEP = 72 // m from the road down to the ridge
export const ROOF = 22 // m from the ridge to the underside of the ice
// How far the ground of strip r reaches past its edge on side g at its point i, so that who drives off it onto the main road stands right where the road's own rail holds a kart: he is handed over and not moved (drive/v3/hand.mjs)
const meet = (r, R, g, i) => {
  const u = i * r.h,
    p = r.point(u, g * r.half(u), {}),
    m = R.c.project(p.x, p.z, r.S[i])
  return Math.max(0, Math.abs(m.side) - R.rim(m.s, m.side) + 1.5)
}
export const MOUTH = { s: 722, x: -5 } // where the crack leaves the road
export const JOIN = 1055 // m of the lap from which on the ridge runs under the road
const BEND = { from: 120, x: 0, a: 0.6, b: 0.55 } // between both: straight on for `from` metres, over ramp, lip and fall, then one easy bend of 50 m to the road's line, x metres right of its middle (joins.mjs)
export const LIFT = 1345 // m of the lap at which the geyser takes a kart
export const HOLE = { s: 1425, x: -19.5 } // where it breaks through the ice, beside the road
export const RAMP = [56, 98] // m along the strip: where the ramp of ice begins to fall, and its lip. It has left the road before it falls: who does not steer for it stays up
export const TIP = 9 // m that it has fallen at the lip, and the broken road of the last lap as well
export function europa(c) {
  // One easy bend to the left: straight on where the road turns away to the right, through the cove inside its long left-hander, and in under it again
  const M = c.at(MOUTH.s, MOUTH.x),
    a0 = M.a - 0.04,
    on = (u) => ({ x: M.x + u * Math.sin(a0), z: M.z - u * Math.cos(a0) }),
    P = on(BEND.from),
    Q = c.at(JOIN, BEND.x),
    d = Math.hypot(Q.x - P.x, Q.z - P.z),
    h = [d * BEND.a, d * BEND.b],
    path = []
  const B = (p, q, r, s, t) =>
    p * (1 - t) ** 3 + 3 * q * t * (1 - t) ** 2 + 3 * r * t * t * (1 - t) + s * t ** 3
  for (let u = 0; u < BEND.from - 8; u += 20) {
    const p = on(u)
    path.push([p.x, p.z])
  }
  for (let i = 0; i <= 10; i++) {
    const t = i / 10
    path.push([
      B(P.x, P.x + h[0] * Math.sin(a0), Q.x - h[1] * Math.sin(Q.a), Q.x, t),
      B(P.z, P.z - h[0] * Math.cos(a0), Q.z + h[1] * Math.cos(Q.a), Q.z, t),
    ])
  }
  for (let s = JOIN + 18; s < 1340; s += 18.4)
    path.push({ s, x: BEND.x * (1 - Math.min(1, (s - JOIN) / 90)) ** 2 })
  path.push({ s: 1352, x: -0.4 }, { s: 1372, x: -3.4 }, { s: 1392, x: -8.8 }, { s: 1408, x: -14.1 }, HOLE)
  const curve = new CatmullRomCurve3(
    path.map((p) => {
      const q = Array.isArray(p) ? { x: p[0], z: p[1] } : c.at(p.s, p.x)
      return new Vector3(q.x, 0, q.z)
    }),
    false,
    'centripetal'
  )
  curve.arcLengthDivisions = 3000
  const l = curve.getLength(),
    [a, lip] = RAMP,
    lift = l - 83,
    sh = (u) => u / l
  const fall = (u) => (u <= a ? 0 : u < lip ? TIP * ((u - a) / (lip - a)) ** 1.7 : DEEP)
  return [
    {
      id: 'ocean',
      kind: 'normal',
      from: MOUTH.s,
      to: HOLE.s,
      path,
      enter: 'lane',
      leave: 'drop',
      deep: true,
      under: true,
      lip,
      lift,
      widths: [
        [0, 8],
        [sh(lip), 10.5],
        [sh(lip + 26), 17],
        [sh(lip + 70), 21],
        [sh(lip + 120), 32],
        [sh(l - 370), 32],
        [sh(l - 320), 25.2],
        [sh(lift - 6), 25.2],
        [sh(lift + 26), 13],
        [1, 13],
      ],
      roof: [
        [sh(lip + 30), sh(l - 22), 1e3],
        [sh(lip + 135), sh(l - 60), ROOF],
      ],
      shade: [[sh(lip), 2, 1]],
      // The island between the road and the crack belongs to the road: who only runs wide on it, with speed out of the bend before, stays up there (drawn.mjs: before, the strip kept him to its closed end, 9 of 20 goes of the sport driver)
      trim(r, R) {
        for (let i = 0; i < r.n; i++) {
          const u = i * r.h
          if (u > 30 && u <= r.mouths[0].u1) r.R[i] = Math.min(r.R[i], meet(r, R, 1, i))
        }
      },
      opens: (t, course, lap) => lap >= 1 && (!course.mayOpen || course.mayOpen()), // Shelf.opened: not under a kart, and not before somebody's eyes

      rise(share) {
        return this.shut ? 0 : -fall(share * l)
      }, // shut: the ice lies over it as if nothing were there
      laid(r) {
        // The lap runs along it as along the road above, so that place, current and vents are the same for who dived and who fell
        // (inside the long bend, where the nearest metre of the road jumps ahead, evenly)
        let a = 0,
          b = r.n - 1
        while (r.M[a] < MOUTH.s + 60) a++
        while (r.M[b] > JOIN - 15) b--
        for (let i = 0; i < r.n; i++)
          r.S[i] = Math.max(
            i > a && i < b ? r.M[a] + ((r.M[b] - r.M[a]) * (i - a)) / (b - a) : r.M[i],
            i ? r.S[i - 1] + 0.05 * r.h : -1e9
          )
        r.from = r.S[0]
        r.to = r.S[r.n - 1]
        r.mid = (r.from + r.to) / 2
        r.reach = (r.to - r.from) / 2 + 6
        for (let i = 0; i < r.n; i++) if (i * r.h > lip - 8) r.F[i] = r.P[i] = 0 // the lip is no crest and the fall no hill
      },
      planned(w, air) {
        // In the air and in water nobody brakes for a bend, and the geyser carries everybody the same way. (No air over the exit: what the road behind it asks for would count all the way back to the lip)
        for (let i = w.a; i < w.n; i++) {
          const u = (i - w.a) * w.wide
          if (u > lip - 4) {
            w.V[i] = 70
            if (u > lift - 8) w.K[i] = w.C[i] = 0
            else air[i] = 1
          }
        }
      },
    },
    // Two ways of their own in the ocean. Both begin and end on the ridge. A width is what the middle of a kart has: what one sees is 3.3 m wider.
    // The eye: the sea is squeezed through one hole, and two eddies turn before it, first to the left, then to the right. The smokers: hot water rises and draws the cold after it, so between them the current is the strongest,
    // and every chimney pulls a little to its own side. The rock before a hole slopes at 35 to 45 degrees: who misses slides in slowly and is not stuck
    {
      id: 'eye',
      kind: 'master',
      taste: [1, 1, 0.7, 0.55],
      begin: 'ocean',
      end: 'ocean',
      roof: [[0, 1, ROOF]],
      under: true,
      abs: 1,
      path: EYE,
      wall: [0.435, 0.52],
      widths: [
        [0, 10],
        [0.38, 10],
        [0.435, 3],
        [0.525, 3],
        [0.56, 10],
        [1, 9],
      ],
      flare: 1.5,
      rush: [
        [0, -6, 1.5, 0],
        [0.2, 0, 1.5, 0],
        [0.24, 2, 1.5, -11],
        [0.31, 4, 1.5, -11],
        [0.35, 6, 1.5, 8],
        [0.4, 8, 1.5, 8],
        [0.42, 8, -16.5, 0],
        [0.62, 8, -16.5, 0],
        [0.7, 0, 1.5, 0],
        [1, 0, 1.5, 0],
      ],
      planned: swim,
    },
    {
      id: 'smokers',
      kind: 'risky',
      begin: 'ocean',
      end: 'ocean',
      roof: [[0, 1, ROOF]],
      under: true,
      path: SMOKERS,
      widths: [
        [0, 9],
        [0.25, 7.5],
        [0.43, 7.5],
        [0.485, 2.6],
        [0.53, 2.6],
        [0.56, 7.5],
        [0.75, 7.5],
        [1, 9],
      ],
      flare: 1.5,
      rush: [
        [0, 20, 12, 0],
        [0.12, 30, 20, 0],
        [0.2, 30, 20, -14],
        [0.3, 30, 20, -14],
        [0.34, 30, 20, 10],
        [0.42, 30, 20, 10],
        [0.46, 30, 20, 0],
        [0.8, 30, 18, 0],
        [1, 22, 4, 0],
      ],
      planned: swim,
    },
    // On the ice. Straight on where the road bends: the groove between two crests of an old ridge, packed snow. Drawn with design.mjs, the calmest curve there is
    {
      id: 'ridge',
      kind: 'normal',
      from: 374,
      to: 572,
      width: 8,
      walls: ['wall', 'wall'],
      enter: 'lane',
      leave: 'lane',
      pace: 0.96,
      pads: [[0.56, 0]],
      path: [
        { s: 374, x: -3 },
        [101.4, -229.5],
        [111.8, -223.4],
        [122.3, -217.5],
        [132.9, -211.9],
        [143.6, -207, 0.2],
        [154.5, -202.7, 0.8],
        [165.6, -199.4, 1.6],
        [176.8, -197.2, 2.2],
        [188.3, -196, 2.4],
        [200.1, -195.3, 2.1],
        [212, -194.3, 1.2],
        [224.2, -193.2, 0.4],
        [236.4, -192.1],
        [248.6, -191.7],
        { s: 572, x: -5.5 },
      ],
    },
    // Inside the long bend right behind the start: a half pipe of bare blue ice, banked, that leads by its walls
    {
      id: 'trough',
      kind: 'risky',
      from: 36,
      to: 424,
      width: 6,
      // Shortly before it joins the road its ground widened under the road's own rail (blocked.py: 1 m into a kart that leans on that edge). So far the rail stands 1.9 m behind the limit, half a kart is 1.5
      trim(r, R) {
        for (let i = 0; i < r.n; i++) {
          const u = i * r.h
          if (u < 262 || u > 295) continue
          const p = r.point(u, 0, {}),
            m = R.c.project(p.x, p.z, r.S[i])
          r.L[i] = Math.min(r.L[i], Math.max(0, m.side - R.rim(m.s, 1) - 5.3 - r.half(u)))
        }
      },
      walls: ['wall', 'wall'],
      enter: 'lane',
      leave: 'lane',
      soft: true,
      pace: 1.06,
      hold: 0.86,
      bank: 1.2,
      rime: RIME,
      drag: (x, q, t, v) =>
        x > RIME[0] && v > 36 ? (2.2 * clamp((x - RIME[0]) / (RIME[1] - RIME[0])) * (v - 36)) / v : 0,
      path: [
        { s: 36, x: 3 },
        [9.1, -45.7],
        [11.5, -55.9],
        [14.3, -66],
        [16.9, -76.1, -0.1],
        [18.5, -86.2, -0.4],
        [18.5, -96.2, -0.7],
        [16.3, -106.2, -0.8],
        [12, -115.8, -0.8],
        [5.9, -124.6, -0.8],
        [-1.6, -132.2, -0.8],
        [-9.9, -139, -0.8],
        [-18, -145.8, -0.8],
        [-25, -153.5, -0.8],
        [-29.9, -162.4, -0.8],
        [-32.3, -172.1, -0.8],
        [-31.5, -182.2, -0.8],
        [-27.9, -192, -0.8],
        [-22, -200.9, -0.8],
        [-14.2, -208.1, -0.8],
        [-5.2, -213.4, -0.8],
        [4.5, -216.2, -0.8],
        [17.7, -216, -0.8],
        [30.6, -214.2, -0.8],
        [43.2, -214.9, -0.8],
        [55.8, -217.5, -0.7],
        [65.9, -219, -0.5],
        [76.3, -218.7, -0.2],
        [86.7, -216.2],
        [96.7, -212],
        [106.1, -207],
        [114.8, -202],
        { s: 424, x: 5.5 },
      ],
    },
    // Inside the hairpin before the crevasse: up onto a shelf of ice, on along the inner end of the crack, and over it. Its entrance is the bend itself, driven on where the road opens (42 m).
    // No rival tries it: their line flies straight from the edge, so they brake for a kink of 9 degrees and lose .7 s (level 2) to 1 s (level 3) against the road
    {
      id: 'ledge',
      kind: 'master',
      taste: [0, 0, 0, 0],
      // On the far side it begins as a narrow tongue between the drifts and is as wide as it gets from s 1385 on: who comes in with less speed has to hit it more exactly
      // Its ice comes to the road only behind the field of deep snow
      trim(r, R) {
        for (let i = 0; i < r.n; i++)
          if (r.S[i] < 1453) r.L[i] = Math.min(r.L[i], r.S[i] < 1300 ? meet(r, R, -1, i) : 0)
      },
      from: 1096,
      to: 1490,
      widths: [
        [0, 11],
        [0.114, 10.5],
        [0.21, 8.5],
        [0.306, 6.5],
        [0.449, 5.5],
        [0.481, 2.2],
        [0.55, 0.5],
        [0.625, 0.5],
        [0.645, 2.4],
        [0.7, 2.5],
        [0.74, 2.8],
        [0.79, 2.9],
        [0.83, 3.3],
        [0.88, 4.4],
        [0.93, 6],
        [1, 6],
      ],
      walls: [[[0.65, 0.87]], [[0.65, 0.717]]],
      enter: 'lane',
      leave: 'lane',
      soft: true,
      pace: 1.1,
      pads: [[0.181, 0]],
      hold: 0.85,
      gap: [
        [217, 162.2],
        [157.5, 148.7],
      ],
      // Its metres are those of the road where both run side by side, and even in between
      laid(r) {
        for (let i = 0, j = 0; i < r.n; i++) {
          const u = i * r.h
          if (u <= 54) r.S[i] = r.M[i]
          else if (u >= 214) r.S[i] = Math.max(r.S[i - 1], r.M[i])
          else {
            const a = Math.round(54 / r.h),
              b = Math.round(214 / r.h)
            r.S[i] = lerp(r.M[a], r.M[b], (i - a) / (b - a))
          }
        }
        r.from = r.S[0]
        r.to = r.S[r.n - 1]
        r.mid = (r.from + r.to) / 2
        r.reach = (r.to - r.from) / 2 + 6
      },
      path: [
        { s: 1096, x: 5 },
        [276.6, 97.6],
        [284.2, 107.1],
        [288.4, 118.2],
        [288.9, 129.7],
        [285.7, 141],
        [279.2, 151.3, 0.2],
        [270, 158.8, 0.8],
        [258.9, 163, 1.5],
        [247.2, 164.7, 2],
        [235.6, 164.5, 1.3],
        [224.2, 163.1, 0.5],
        [217, 162.2, 0.2],
        [183, 156.3, 0.3],
        [176, 154.6, 0.3],
        [167.1, 152, 0.2],
        [155.6, 147.9],
        [145.2, 142.1],
        [135.8, 135.3],
        [127.8, 127.8],
        [119.7, 120],
        [111.1, 111.4],
        [102.6, 103.7],
        [92.9, 96.9],
        [83.1, 92],
        [73.4, 89.4],
        [63.4, 89.2],
        [53.6, 91.9],
        [45, 96.4],
        { s: 1490, x: 6.4 },
      ],
    },
    // Whoever hops at the edge flies 85 to 105 m, over the crack and a tongue of ice 5 m wide, on which he has to come down. Deep snow beside it takes the speed of the fast and hardly any from the slow
    // The far side begins where the snow has come up to it: before, a wall of ice 3 m high stood there, and everybody who fell drove through it (under.mjs)
    // Old snow fills the crack under it. Who falls comes down on that and climbs out on the far side, straight onto the road, 40 m before it bends sharply. Its metres are the ledge's where one falls and the road's where one leaves it
    {
      id: 'snow',
      kind: 'catch',
      from: 1270,
      to: 1452,
      abs: 1,
      widths: [
        [0, 18],
        [0.2, 20],
        [0.33, 21.5],
        [0.45, 23.5],
        [0.6, 24],
        [0.8, 24],
        [0.92, 19],
        [1, 9.6],
      ],
      walls: ['wall', 'wall'],
      enter: 'fall',
      soft: true,
      leave: 'lane',
      pace: 1,
      powder: POWDER,
      drag: (x, q, t, v) =>
        x > POWDER[0] && q > POWDER[1]
          ? v > 13
            ? (5.5 + 1.2 * (v - 13)) / v
            : 0
          : v > 27
            ? (5 + 0.6 * (v - 27)) / v
            : 0,
      laid(r) {
        for (let i = 0; i < r.n; i++) {
          const k = Math.min(1, i / (0.55 * r.n))
          r.S[i] = Math.max(i ? r.S[i - 1] + 0.05 * r.h : -1e9, r.M[i] - 7 * (1 - k * k * (3 - 2 * k)))
        }
        r.from = r.S[0]
        r.to = r.S[r.n - 1]
        r.mid = (r.from + r.to) / 2
        r.reach = (r.to - r.from) / 2 + 6
      },
      path: [
        [227, 163.6, 0.2],
        [217.4, 163.4, 0.2],
        [207.7, 163.5, 0.3],
        [198.1, 164, 0.6],
        [188.7, 162.6, 1.1],
        [179.7, 161.4, 1.6],
        [170.6, 159.2, 2.1],
        [161.2, 155.8, 2.4],
        [153.1, 152.4, 2.4],
        [144.6, 148.4, 2.2],
        [136, 143.2, 2],
        [127.4, 137.2, 1.85],
        [119.8, 130.8, 1.4],
        { s: 1411, x: 10.5 },
        { s: 1423, x: 10.8 },
        { s: 1437, x: 11 },
        { s: 1452, x: 10.8 },
      ],
    },
  ]
}
// In water nobody brakes for a bend
const swim = (w) => {
  for (let i = w.a; i <= w.b; i++) w.V[i] = 70
}
const o = (s, x, y = 0) => ({ in: 'ocean', s, x, y })
// rush: [share of the way, m/s of top speed more than on the open road and 4, m/s2 with which the water pushes, m/s2 with which it sweeps to the right]
// Out of the slit of the eye the water presses against the kart: with speed one shoots through and hardly feels it, after a knock on the rock one crawls. That is what the knock costs
// One long bend of 43 to 49 m, a third shorter than the hairpin of the ridge: [x, z, height on the map's own scale]
export const EYE = [
  [218.5, 99, -76.3],
  [229.4, 100.7, -77.1],
  [239.9, 103.8, -77.3],
  [249.8, 108.6, -77],
  [258.5, 115.2, -76.4],
  [265.6, 123.6, -75.6],
  [270.3, 133.5, -74.7],
  [272.4, 144.3, -73.6],
  [271.7, 155.2, -72.4],
  [268.2, 165.6, -71.1],
  [262.2, 174.9, -69.7],
  [254.3, 182.4, -68.1],
  [244.8, 188, -66.4],
  [236, 191.6, -65.2],
]
export const SMOKERS = [
  o(1254, 8.5),
  o(1267, 12.6),
  o(1281, 17.3),
  o(1296, 19.3),
  o(1311, 18),
  o(1326, 13),
  o(1340, 8),
]
