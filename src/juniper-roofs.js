// The two houses in the hairpin of Juniper Heights (course 118). Their flat roofs are the way `roofs` itself: white gravel behind a low parapet, all round a thick orange edge
// that one sees from the street. The first house runs beside the main road and ends over a swimming pool, the second lies behind it in a crescent round a court. In the pool lands who falls short.
//   roofscape(c,r,net,steel)   puts them into the meshes of juniper-ways.js   net: vert(place,at,info,normal), ix
//   wings(r)                   where the houses are wider than the way: [{a,b,g,w}] metres along it, side, how much. The plan stands chimneys and vents on them
//   court(c)                   {ring:[x,z,radius] of the crescent, pool:[[x,z,r],[x,z,r]]}
//   FLOOR, FLOORS              glsl: the ground between them, as a picture over the plan (terrazzo, grass, planks, the pool), and the walls and roofs
import { TURN, near } from './juniper.js'
const { abs, min, max, sin, cos, round, hypot } = Math
const CREAM = [0.62, 0.6, 0.54],
  SHADE = [0.4, 0.38, 0.33],
  RIM = [0.6, 0.18, 0.026],
  LINE = [0.3, 0.075, 0.012],
  COPING = [0.66, 0.63, 0.55],
  GRIT = [0.5, 0.475, 0.41],
  UP = 0.32
const EDGE = 0.62,
  IN = 0.95,
  LEAN = 0.24 // the edge of a roof hangs that far down, the walls stand that far under it, its top leans that far out
export const wings = (r) => {
  const [a, b] = r.gaps[0]
  return [
    { a: a - 60, b: a - 31, g: -1, w: 5.2 },
    { a: b + 15, b: b + 39, g: -1, w: 4.8 },
  ]
}
const known = new WeakMap()
export function court(c) {
  if (known.has(c)) return known.get(c)
  const r = c.road.routes?.list.find((r) => r.id === 'roofs')
  let o = null
  if (r) {
    const [a, b] = r.gaps[0],
      e = r.point(a, 0, {}),
      d = [sin(e.a), -cos(e.a)],
      q = [cos(e.a), sin(e.a)],
      at = (t, s, m) => [e.x + d[0] * t + q[0] * s, e.z + d[1] * t + q[1] * s, m]
    const [A, B, C] = [12, 28, 44].map((u) => {
        const p = r.point(b + u, 0, {})
        return [p.x, p.z]
      }),
      D = 2 * (A[0] * (B[1] - C[1]) + B[0] * (C[1] - A[1]) + C[0] * (A[1] - B[1])),
      n = (p) => p[0] * p[0] + p[1] * p[1]
    const x = (n(A) * (B[1] - C[1]) + n(B) * (C[1] - A[1]) + n(C) * (A[1] - B[1])) / D,
      z = (n(A) * (C[0] - B[0]) + n(B) * (A[0] - C[0]) + n(C) * (B[0] - A[0])) / D
    o = { ring: [x, z, hypot(A[0] - x, A[1] - z)], pool: [at(8, 3, 8.6), at(15.5, 11, 6.6)] }
  }
  known.set(c, o)
  return o
}
export function roofscape(c, r, { vert, ix }, steel) {
  if (!r) return
  const o = {},
    n = round(r.long / 1.5),
    h = r.long / n,
    [g0, g1] = r.gaps[0]
  const pt = (u, q, y) => {
      const p = r.point(u, q, o)
      return [p.x, p.y + UP + y, p.z]
    },
    over = (u, q) => {
      const p = r.point(u, q, o)
      return p.y - c.ground(p.x, p.z)
    }
  // rows of the roof: every metre and a half, and exactly at both edges of the leap
  const U = []
  for (let i = 0; i <= n; i++) {
    const u = i * h
    if (abs(u - g0) > 0.7 && abs(u - g1) > 0.7 && !r.hole(u)) U.push(u)
  }
  U.push(g0 - 0.01, g1 + 0.01)
  U.sort((a, b) => a - b)
  const wall = (a, b, ha, hb, la, lb, what, N) => {
    // from a to b, ha and hb: from the ground up to the edge there. la, lb: metres along the house
    const L = max(ha, hb),
      v = [
        [a, 0, la, ha],
        [b, 0, lb, hb],
        [a, 1, la, ha],
        [b, 1, lb, hb],
      ].map(([p, t, l, k]) => vert([p[0], p[1] - (t ? 0 : k), p[2]], [l, t ? k : 0], [L, 4, 99, what], N))
    ix.push(v[0], v[1], v[2], v[1], v[3], v[2])
  }
  const side = (a, b, g) => {
    const x = b[0] - a[0],
      z = b[2] - a[2],
      l = Math.hypot(x, z) || 1
    return [(-z / l) * g, 0, (x / l) * g]
  }
  let last = null
  // Beside the way up stands a wall, where a kart is held: cream with a turquoise coping, like the ones along the street. It rises out of the grass and ends in a slope
  const held = [-1, 1].map((g) => {
    let a = 1e9,
      b = -1e9
    for (const u of U) {
      const q = g * r.wide(u, g),
        p = r.point(u, q, o),
        m = c.project(p.x, p.z, r.s(u))
      if (r.wall(u, g) && abs(m.side) > c.road.half(m.s) + 0.4) {
        a = min(a, u)
        b = max(b, u)
      }
    }
    return [a, b]
  })
  const tall = (u, g) => {
    const [a, b] = held[g < 0 ? 0 : 1]
    if (u < a || u > b) return 0
    const f = max(0, min(1, (u - a + 0.6) / 5)),
      e = max(0, min(1, (b - u) / 3.2))
    return 0.98 * f * f * (3 - 2 * f) * e * (2 - e)
  }
  // and as far outside as the body of a kart reaches that is held there: the roof is that much wider
  const wider = (u, g) => {
    const [a, b] = held[g < 0 ? 0 : 1]
    return u < a || u > b ? 0 : 1.75 * min(1, (u - a + 0.6) / 2)
  }
  for (const u of U) {
    const p = r.point(u, 0, o),
      L = r.wide(u, -1) + wider(u, -1),
      W = r.wide(u, 1) + wider(u, 1),
      m = c.project(p.x, p.z, r.s(u))
    let A = -L,
      B = W
    const high = over(u, 0)
    const off = (q) => {
      const v = r.point(u, q, o),
        k = c.project(v.x, v.z, m.s)
      return abs(k.side) - c.road.half(k.s) + 0.05
    } // on the lap itself the lap is the floor
    if (high < 0.3) {
      if (off(A) < 0 && off(B) < 0) {
        last = null
        continue
      }
      for (const e of [-1, 1])
        if (off(e < 0 ? A : B) < 0) {
          let a = e < 0 ? A : B,
            b = e < 0 ? B : A
          for (let k = 0; k < 14; k++) {
            const v = (a + b) / 2
            if (off(v) < 0) a = v
            else b = v
          }
          if (e < 0) A = b
          else B = b
        }
    }
    const R = {
      u,
      A,
      B,
      L,
      W,
      high,
      row: [A, (A + B) / 2, B].map((q) =>
        vert(pt(u, q, 0.05), [q - (B - A) / 2 - A, u], [(B - A) / 2, 5, 99, high])
      ),
    }
    if (last && !r.hole((last.u + u) / 2)) {
      const a = last.row,
        b = R.row
      ix.push(a[0], a[1], b[0], a[1], b[1], b[0], a[1], a[2], b[1], a[2], b[2], b[1])
      for (const g of [-1, 1]) {
        const e = g < 0 ? A : B,
          E = g < 0 ? last.A : last.B
        if (g < 0 ? A > -L + 0.01 : B < W - 0.01) continue
        const at = (s, d, y) => pt(s ? u : last.u, (s ? e : E) + g * d, y),
          k = max(0, over(u, e)),
          K = max(0, over(last.u, E)),
          t = min(EDGE, k + 0.1),
          T = min(EDGE, K + 0.1)
        const h = tall(u, g),
          H = tall(last.u, g),
          o0 = 0.14 + LEAN * min(1, H),
          o1 = 0.14 + LEAN * min(1, h) // cream inside, orange outside: one band from the coping down to the drip
        steel.quad([at(0, -0.4, 0.07), at(1, -0.4, 0.07), at(1, 0.14, 0.07), at(0, 0.14, 0.07)], CREAM)
        steel.quad([at(0, o0, H + 0.03), at(1, o1, h + 0.03), at(1, 0.14, -t), at(0, 0.14, -T)], RIM)
        steel.quad(
          [at(0, 0.145, -T), at(1, 0.145, -t), at(1, 0.145, -t - 0.09), at(0, 0.145, -T - 0.09)],
          LINE
        )
        if (h > 0 || H > 0) {
          steel.quad([at(0, -0.1, 0.05), at(1, -0.1, 0.05), at(1, -0.1, h), at(0, -0.1, H)], CREAM)
          steel.quad(
            [
              at(0, -0.16, H + 0.09),
              at(1, -0.16, h + 0.09),
              at(1, o1 + 0.07, h + 0.09),
              at(0, o0 + 0.07, H + 0.09),
            ],
            COPING
          )
          for (const [d, D] of [
            [-0.16, -0.16],
            [o0 + 0.07, o1 + 0.07],
          ])
            steel.quad(
              [at(0, d, H - 0.03), at(1, D, h - 0.03), at(1, D, h + 0.09), at(0, d, H + 0.09)],
              COPING
            )
        }
        if (k > 0.75 || K > 0.75) {
          steel.quad([at(0, 0.14, -T), at(1, 0.14, -t), at(1, -IN, -t), at(0, -IN, -T)], SHADE)
          const P = at(0, -IN, -T),
            Q = at(1, -IN, -t)
          if (abs(last.u - g1) < 0.1) {
            const k = 0.6 / (u - last.u)
            for (const i of [0, 1, 2]) P[i] += (Q[i] - P[i]) * k
          } // seen edge on it would shine through the mosaic
          wall(P, Q, max(0, K - T) + 0.05, max(0, k - t) + 0.05, last.u, u, 0, side(P, Q, g))
        } else
          steel.quad([at(0, 0.13, -T), at(1, 0.13, -t), at(1, 0.13, -k - 0.2), at(0, 0.13, -K - 0.2)], SHADE)
      }
    }
    last = R
  }
  // Two fins at the corners of the second house: from the first one they show where its roof begins
  for (const g of [-1, 1]) {
    const q = g * (r.wide(g1 + 3.5, g) + 1.8),
      F = (d, y, t) => {
        const p = r.point(g1 + 0.1 + d, q + g * t, o)
        return [p.x, c.ground(p.x, p.z) + UP + y, p.z]
      },
      O = [0.56, 0.19, 0.045],
      P = [
        [-0.5, 0],
        [3.4, 0],
        [2.6, 3.1],
        [0.9, 5.6],
        [-0.9, 5.9],
      ]
    for (const t of [0, 0.26])
      for (let i = 1; i < P.length - 1; i++)
        steel.quad(
          [
            F(P[0][0], P[0][1], t),
            F(P[i][0], P[i][1], t),
            F(P[i + 1][0], P[i + 1][1], t),
            F(P[0][0], P[0][1], t),
          ],
          O
        )
    for (let i = 0; i < P.length; i++) {
      const a = P[i],
        b = P[(i + 1) % P.length]
      steel.quad([F(a[0], a[1], 0), F(b[0], b[1], 0), F(b[0], b[1], 0.26), F(a[0], a[1], 0.26)], CREAM)
    }
  }
  // The faces over the pool and the one at the end: glass under the first roof, a mosaic under the second. Over each the same orange edge, as thick as it looks from the leap
  for (const [u, g, what] of [
    [g0 - 0.01, 1, 0],
    [g1 + 0.01, -1, 1],
    [r.long - 0.01, 1, 2],
  ]) {
    if (what === 2 && over(u, 0) < 0.9) continue
    const L = r.wide(u, -1) + wider(u, -1),
      W = r.wide(u, 1) + wider(u, 1),
      in_ = what === 1 ? -0.06 : IN * 0.6,
      v = u - g * in_,
      E = what === 1 ? EDGE + 0.34 : EDGE
    steel.quad(
      [pt(u, -L - 0.14, 0.07), pt(u, W + 0.14, 0.07), pt(u, W + 0.14, -E), pt(u, -L - 0.14, -E)],
      RIM
    )
    steel.quad(
      [
        pt(u + g * 0.01, -L - 0.14, -E),
        pt(u + g * 0.01, W + 0.14, -E),
        pt(u + g * 0.01, W + 0.14, -E - 0.1),
        pt(u + g * 0.01, -L - 0.14, -E - 0.1),
      ],
      LINE
    )
    steel.quad(
      [
        pt(u + g * 0.03, -L - 0.16, 0.1),
        pt(u + g * 0.03, W + 0.16, 0.1),
        pt(u + g * 0.03, W + 0.16, -0.02),
        pt(u + g * 0.03, -L - 0.16, -0.02),
      ],
      COPING
    )
    for (const e of [-1, 1]) {
      const w = e < 0 ? -L : W,
        h = tall(u - g * 0.5, e)
      if (h > 0.05)
        steel.quad(
          [
            pt(u, w - e * 0.16, 0.05),
            pt(u, w + e * (0.21 + LEAN), 0.05),
            pt(u, w + e * (0.21 + LEAN), h + 0.09),
            pt(u, w - e * 0.16, h + 0.09),
          ],
          CREAM
        )
    }
    const e = what === 1 ? 0 : IN,
      P = pt(v, -L + e, -E + 0.04),
      Q = pt(v, W - e, -E + 0.04),
      a = r.point(u, 0, o).a
    wall(P, Q, over(v, -L + e) - E + 0.09, over(v, W - e) - E + 0.09, -(L + W) / 2, (L + W) / 2, what, [
      sin(a) * g,
      0,
      -cos(a) * g,
    ])
  }
  // Where a house is wider than the way: the same roof a hand lower, the same edge round it, rooms under it
  for (const { a, b, g, w } of wings(r)) {
    const n = round((b - a) / 2),
      h_ = (b - a) / n,
      e0 = (u) => r.wide(u, g) + wider(u, g) + 0.14,
      at = (u, d, y) => pt(u, g * (e0(u) + d), y),
      Y = -0.16
    for (let i = 0; i < n; i++) {
      const u = a + i * h_,
        v = u + h_
      steel.quad([at(u, 0, Y), at(v, 0, Y), at(v, w, Y), at(u, w, Y)], GRIT)
      steel.quad([at(u, 0, -EDGE), at(v, 0, -EDGE), at(v, w, -EDGE), at(u, w, -EDGE)], SHADE)
      steel.quad(
        [at(u, w, Y + 0.02), at(v, w, Y + 0.02), at(v, w + 0.34, Y + 0.24), at(u, w + 0.34, Y + 0.24)],
        COPING
      )
      steel.quad(
        [
          at(u, w + 0.34, Y + 0.24),
          at(v, w + 0.34, Y + 0.24),
          at(v, w + 0.12, -EDGE),
          at(u, w + 0.12, -EDGE),
        ],
        RIM
      )
      steel.quad(
        [
          at(u, w + 0.125, -EDGE),
          at(v, w + 0.125, -EDGE),
          at(v, w + 0.125, -EDGE - 0.09),
          at(u, w + 0.125, -EDGE - 0.09),
        ],
        LINE
      )
      const P = at(u, w - IN, -EDGE),
        Q = at(v, w - IN, -EDGE)
      wall(
        P,
        Q,
        over(u, g * (e0(u) + w - IN)) - EDGE + 0.05,
        over(v, g * (e0(v) + w - IN)) - EDGE + 0.05,
        u,
        v,
        0,
        side(P, Q, g)
      )
    }
    for (const [u, k] of [
      [a, -1],
      [b, 1],
    ]) {
      steel.quad(
        [at(u, -0.1, Y + 0.22), at(u, w + 0.34, Y + 0.24), at(u, w + 0.12, -EDGE), at(u, -0.1, -EDGE)],
        RIM
      )
      const v = u - k * IN * 0.6,
        P = at(v, 0, -EDGE),
        Q = at(v, w - IN, -EDGE),
        d = r.point(u, 0, o).a
      wall(
        P,
        Q,
        over(v, g * e0(v)) - EDGE + 0.05,
        over(v, g * (e0(v) + w - IN)) - EDGE + 0.05,
        0,
        w - IN,
        0,
        [sin(d) * k, 0, -cos(d) * k]
      )
    }
  }
}
// y, but never above the roof if that runs here, or within m beside it
export function beneath(r, x, z, y, m) {
  r.find(x, z)
  const u = r.u
  return u > 0 && u < r.long && !r.hole(u) && abs(r.q) < r.wide(u, r.q || 1) + m
    ? min(y, r.point(u, r.q, {}).y - 0.12)
    : y
}
// The ground for those who fall, where it is not the terrace itself: in the grass beside it, and wherever it leaves the lie of the land
export function floor(c, r, roof, { vert, ix }, where) {
  const o = {},
    n = round(r.long / 2),
    h = r.long / n,
    rows = []
  let most = 0
  for (let i = 0; i <= n; i++) most = max(most, r.wide(i * h, -1) + r.wide(i * h, 1))
  const K = round(most / 2)
  for (let i = 0; i <= n; i++) {
    const u = i * h,
      L = r.wide(u, -1),
      W = r.wide(u, 1),
      s = r.s(u),
      row = []
    for (let k = 0; k <= K; k++) {
      const q = -L + ((L + W) * k) / K,
        p = r.point(u, q, o),
        x = p.x,
        z = p.z,
        land = c.ground(x, z),
        [side, shore] = where(x, z, s),
        y = beneath(roof, x, z, p.y, 2.4)
      row.push({
        x,
        z,
        id: vert([x, y + UP + 0.03, z], [q, u], [L + W, 7, side, 1]),
        bare: shore < -0.2 && abs(y - land) < 0.06,
      })
    }
    rows.push(row)
  }
  for (let i = 0; i < n; i++)
    for (let k = 0; k < K; k++) {
      const a = rows[i][k],
        b = rows[i][k + 1],
        d = rows[i + 1][k],
        e = rows[i + 1][k + 1]
      if (a.bare && b.bare && d.bare && e.bare) continue
      const up = (a, b, d) => (b.x - a.x) * (d.z - a.z) - (b.z - a.z) * (d.x - a.x) < 0
      if (up(a, b, d)) ix.push(a.id, b.id, d.id)
      if (up(b, e, d)) ix.push(b.id, e.id, d.id)
    } // not where it folds over on the inside of a bend
}
export const SHORE = -2.0 // how high the creek stands where the leap goes over it
// 1 while a kart drives through water: in the pool under the roofs, and in the creek under its leap
const smin = (a, b, k) => {
  const h = max(k - abs(a - b), 0) / k
  return min(a, b) - h * h * k * 0.25
}
export function pools(c, x, z) {
  const o = court(c)
  if (!o) return 60
  const [a, b] = o.pool
  return smin(hypot(near(x - a[0], TURN), z - a[1]) - a[2], hypot(near(x - b[0], TURN), z - b[1]) - b[2], 7)
}
export function wading(c, k) {
  if (!(k.side > 500) || k.air > 0.25) return 0
  const r = c.road.routes?.list[round(k.side / 1000) - 1]
  if (!r) return 0
  if (r.id === 'bed') return k.y - UP < SHORE + 0.1 ? 1 : 0
  return r.kind === 'catch' && pools(c, k.x, k.z) < -0.2 ? 1 : 0
}
// How the ground lies in the hairpin, by the plan alone, so that ways and terrace are one floor. Water stands wherever a kart is held back there
export const FLOOR = `
float Smin(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
uniform vec3 uCourt[3];
float Pools(vec2 p){return Smin(length(p-uCourt[1].xy)-uCourt[1].z,length(p-uCourt[2].xy)-uCourt[2].z,7.);}
vec3 Room(vec2 l,float H,vec3 N,vec3 V,float eve,out float lit){   // a room behind the pane: where the ray meets floor, ceiling, back wall or a wall between two rooms
  vec3 T=normalize(cross(vec3(0.,1.,0.),N)),d=vec3(dot(-V,T),-V.y,max(dot(V,N),.05));const float B=4.6,D=2.8;float id=floor(l.x/B),x=l.x-id*B;
  float tz=D/d.z,ty=(d.y>0.?H-l.y:-l.y)/(abs(d.y)<1e-3?1e-3:d.y),tx=(d.x>0.?B-x:-x)/(abs(d.x)<1e-3?1e-3:d.x),t=min(tz,min(tx,ty));vec3 p=vec3(x,l.y,0.)+d*t;
  float h=fract(sin(id*12.9898+3.)*43758.5);vec3 paint=h<.3?vec3(.46,.17,.045):h<.65?vec3(.085,.255,.24):vec3(.46,.31,.085),c;
  if(t==tz){c=mix(vec3(.45,.40,.31),paint,step(.62,abs(fract(p.x/1.15)-.5)*2.));float pic=step(abs(p.x-2.3),.62)*step(abs(p.y-H*.62),.26);c=mix(c,vec3(.62,.56,.44),pic);c=mix(c,vec3(.12,.075,.04),step(p.y,.42)*step(abs(p.x-1.5),1.0));}
  else if(t==ty)c=d.y>0.?vec3(.60,.52,.38):vec3(.20,.115,.06)*(.8+.4*step(.5,fract(p.x*.9)));else c=vec3(.42,.36,.27);
  lit=(.30+1.05*eve)*(1.15-.5*p.z/D);vec2 g=vec2(x,l.y)+d.xy/d.z*1.4-vec2(3.3,H-.42);if(t>1.4/d.z&&dot(g,g)<.035){c=vec3(1.,.82,.52);lit=1.6+1.2*eve;}
  return c;}
`
// k 4: a wall. k 5: enamel. k above: the floor
export const FLOORS = `
      if(k<4.5){if(dot(N,V)<0.)N=-N;float H=max(vInfo.x,.01),l=vAt.x,y=vAt.y,wl=max(abs(dFdx(l))+abs(dFdy(l)),.004),wy=max(abs(dFdx(y))+abs(dFdy(y)),.004),eve=smoothstep(.1,.7,Eve(vP.x));
        if(vInfo.w<.5){float lit;vec3 room=Room(vec2(l,y),H,N,V,eve,lit);float bar=smoothstep(.07+wl,.07,abs(fract(l/1.533+.5)-.5)*1.533),foot=smoothstep(.16+wy,.16,y);
          float fr=.05+.95*pow(1.-max(dot(N,V),0.),5.);c=vec3(.02,.03,.03);glow+=(room*lit*vec3(1.,.86,.66)*(1.-fr)+(sky_*.6+uAir*.12)*fr)*(1.-bar)*(1.-foot);c=mix(c,vec3(.60,.57,.50),max(bar,foot));wet=max(wet,.5*(1.-max(bar,foot)));}
        else if(vInfo.w<1.5){                            // little tiles: a sun with long and short rays between two smaller ones
          float z_=max(H/2.05,1.);vec2 t=vec2(l,y)/.16,id=floor(t);vec2 m=(id+.5)*.16/z_;float h_=fract(sin(dot(id,vec2(12.98,78.2)))*4375.5);vec3 col=mix(vec3(.62,.58,.47),vec3(.54,.50,.40),h_);
          for(int i=0;i<3;i++){vec2 e=m-vec2(float(i-1)*3.15,i==1?.98:.92);float R=length(e),a=atan(e.x,e.y),n=i==1?16.:12.,big=i==1?1.35:.80,ray=abs(fract(a/6.2832*n)-.5)*2.,len=mod(floor(a/6.2832*n),2.)<.5?big:big*.66;
            if(R<len&&ray>.35+.5*R/len)col=i==1?vec3(.60,.20,.045):vec3(.075,.29,.275);if(R<big*.30)col=i==1?vec3(.70,.42,.07):vec3(.60,.20,.045);if(R<big*.13)col=vec3(.62,.58,.47);}
          if(m.y*z_<.24)col=vec3(.075,.29,.275);vec2 g=abs(fract(t)-.5);float fug=smoothstep(.44,.5,max(g.x,g.y))*clamp(.10/max(wl+wy,.01)*.5,0.,1.);c=mix(col*(.86+.28*h_),vec3(.30,.28,.23),fug);wet=.35;glow+=c*vec3(1.,.80,.55)*eve*.95*smoothstep(3.2,.2,y);}      // lit from the water's edge in the evening
        else{vec2 e=vec2(l/1.1,y/.42);e.x+=.5*mod(floor(e.y),2.);vec2 id=floor(e),r_=abs(fract(e)-.5);float h_=fract(sin(dot(id,vec2(41.3,289.1)))*4375.5);c=mix(vec3(.30,.26,.20),vec3(.42,.36,.27),h_)*(1.-.5*smoothstep(.42,.5,max(r_.x,r_.y)));}
        c*=mix(.62,1.,smoothstep(0.,.5,y));}
      else if(k<5.5){                                    // white gravel on a flat roof: grains near by, two worn lanes, tar seams, a border of sheet metal along the parapet, lamps in it
        float eve=smoothstep(.1,.7,Eve(vP.x)),near=smoothstep(.10,.02,w),fine=Tx(uGrain,P2*.61,.61).b,coarse=Tx(uGrain,P2*.17,.17).a;
        c=vec3(.470,.440,.372)*(.84+.26*wide)*(.90+.22*coarse);c*=mix(1.,.66+.72*fine,.75);
        if(near>0.){float d_=9.,g_=0.;for(int i=0;i<2;i++){vec2 e=(i==0?mat2(.80,.60,-.60,.80):mat2(.28,.96,-.96,.28))*P2*(i==0?8.3:10.7),i_=floor(e);float h_=fract(sin(dot(i_,vec2(12.98,78.2)))*4375.5),v_=fract(h_*57.),t_=length(fract(e)-.5-(vec2(h_,fract(h_*91.))-.5)*.62)/(.20+.24*v_);if(t_<d_){d_=t_;g_=v_;}}
          c*=mix(1.,mix(.70,.90+.42*g_,smoothstep(1.15,.55,d_)),near);}
        float lane_=smoothstep(.85,.15,abs(q-1.05-.18*sin(s*.11)));c=mix(c,vec3(.205,.190,.160)*(.8+.4*fine),lane_*(.42+.25*wide));
        c*=1.-.40*smoothstep(.09+w,.03,abs(fract(s/7.2)-.5)*7.2)*(.7+.6*coarse);
        float rim=W-q,lip=min(abs(s-uRoof.x),abs(s-uRoof.y)),band=max(smoothstep(-w,w,.50-rim),smoothstep(w,-w,lip-1.10));c=mix(c,mix(vec3(.62,.59,.51),vec3(.60,.180,.026),smoothstep(w,-w,lip-.55))*(.90+.14*wide),band);c*=1.-.30*smoothstep(.05+w,.01,abs(rim-.50))*(1.-smoothstep(w,-w,lip-1.10));
        {vec2 m_=vec2(rim-.25,(fract(s/3.6+.5)-.5)*3.6);float d_=length(m_),l_=smoothstep(w,-w,d_-.10);c=mix(c,vec3(.30,.27,.20),smoothstep(w,-w,d_-.14));glow+=vec3(1.,.74,.40)*(l_*(.75+1.2*eve)+.12*eve*exp(-d_*d_*2.0));}
        wet=.06;}
      else{if(vInfo.z<9.7)discard;float px=max(length(gx)+length(gy),.004);vec2 e=abs(fract(P2/6.8)-.5)*6.8;c=concrete(P2);float eve=smoothstep(.1,.7,Eve(vP.x)),fine=Tx(uGrain,P2*.33,.33).b;
        // terrazzo in three tones, some fields of glass with a lamp under them
        vec2 id=floor(P2/6.8+.5);float h_=fract(sin(dot(id,vec2(41.3,289.1)))*4375.5),in_=smoothstep(-px,px,min(e.x,e.y)-.28);c=mix(c,h_>.62?vec3(.34,.165,.085):h_>.34?vec3(.385,.33,.235):vec3(.30,.285,.235),.72*in_)*(.86+.28*fine);
        float pool=Pools(P2),turf=uCourt[0].z+7.6-length(P2-uCourt[0].xy);
        if(h_>.90&&turf>0.&&pool>4.){vec2 m_=abs(fract(P2/6.8+.5)-.5)*6.8;float g_=smoothstep(-px,px,min(e.x,e.y)-1.5),b_=smoothstep(.10+px,.06,min(abs(m_.x-.95),abs(m_.y-.95)));c=mix(c,mix(vec3(.30,.20,.09),vec3(.12,.26,.24),b_),g_);glow+=vec3(1.,.66,.28)*g_*(1.-b_)*(.18+.8*eve);}
        if(turf<px){float b_=abs(fract((P2.x+P2.y*.35)/5.)-.5)*2.,v_=clamp(px*.5,.03,.5);vec3 g_=lawn(P2,1.)*mix(.94,1.12,smoothstep(.5-v_,.5+v_,b_));c=mix(c,vec3(.56,.52,.42),smoothstep(px,-px,turf));c=mix(c,g_,smoothstep(px,-px,turf+.30));}
        if(pool<3.){                                     // a ring of planks, a round lip of white stone, then water, a hand deep
          float ring=smoothstep(px,-px,pool-2.1);vec2 f_=vec2(P2.x,P2.y);float b=f_.x/.42,g_=abs(fract(b)-.5)*2.,n_=fract(sin(floor(b)*12.9898)*43758.5453),v_=Tx(uGrain,vec2(P2.y*1.2,P2.x*.07+n_*7.),.5).a;
          vec3 wood=mix(vec3(.255,.165,.090),vec3(.37,.255,.150),n_)*(.74+.52*v_)*(1.-.6*smoothstep(.86-px*4.,.98,g_)*clamp(.42/(px*6.+.2),0.,1.));c=mix(c,wood,ring);c=mix(c,vec3(.60,.57,.50)*(.9+.2*fine),smoothstep(px,-px,pool-.62));
          float in2=smoothstep(px,-px,pool);if(in2>0.){float T_=uTime;vec4 a_=Tx(uGrain,P2*.055+vec2(T_*.011,-T_*.014),.055),b_=Tx(uGrain,P2*.12+vec2(-T_*.022,T_*.017),.12);vec2 bend=vec2(a_.a-.5,b_.a-.5)*.55,p_=P2+bend,t_=p_/.52,i_=floor(t_);
            float r_=fract(sin(dot(i_,vec2(12.98,78.2)))*4375.5),deep=smoothstep(.0,-5.,pool);vec3 tile=mix(vec3(.080,.285,.275),vec3(.055,.235,.245),r_)*mix(1.15,.60,deep);vec2 u_=abs(fract(t_)-.5);tile*=1.-.22*smoothstep(.43,.5,max(u_.x,u_.y))*clamp(.12/px,0.,1.);
            {vec2 s_=p_-uCourt[1].xy;float R=length(s_),an=atan(s_.x,s_.y),ry=abs(fract(an/6.2832*12.)-.5)*2.,ln=mod(floor(an/6.2832*12.),2.)<.5?5.4:3.3;if(R<ln&&ry>.25+.7*R/ln)tile=mix(tile,vec3(.52,.50,.40),.80);if(abs(R-1.5)<.14)tile=vec3(.50,.20,.06);}      // a star laid into the bottom
            float net=smoothstep(.10,.0,abs(a_.a*.6+b_.b*.5-.56))*.9;tile+=vec3(.20,.27,.23)*net*(.42-.25*eve)*mix(1.,.55,deep);vec3 nn=normalize(N+vec3(a_.b-.5+(b_.a-.5)*.7,0.,a_.a-.5+(b_.b-.5)*.7)*.22);float fr=.03+.97*pow(1.-max(dot(nn,V),0.),5.);
            c=mix(c,tile*(1.-fr),in2);glow+=in2*((sky_*.85+uAir*.18)*fr+vec3(.045,.42,.38)*eve*(.35+.65*smoothstep(-.2,-2.4,pool)+net*.6)*(1.-fr));c=mix(c,vec3(.55,.58,.55),in2*.40*smoothstep(-.26,-.05,pool)*smoothstep(.46,.62,b_.g+.10*sin(T_*1.3+P2.x)));wet=mix(wet,.9,in2);}}}`
