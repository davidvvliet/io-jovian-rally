// Worlds of the second set of featured moons, about road and ground. One function per moon, named after `place` in places-road.js.
//   place(scene,course,time) -> {ground,day,dark,sun,glow,moons,rim,from,beam,bend,dust,tick(t)}   see lab/bonus/moons2/GUIDE.md
import * as T from 'three'
import {
  sin,
  cos,
  abs,
  max,
  min,
  hypot,
  floor,
  exp,
  clamp,
  lerp,
  random,
  PI,
  TAU,
  smooth,
  unit,
  dot,
  noise,
  fbm,
  Skin,
  land,
  body,
  boulders,
  star,
  bulbs,
  bar,
  beam,
  reach,
  daylight,
  stone,
  rock,
  discs,
  surface,
} from './moonkit.js'
import { mean } from './surface.js'
import { groundSheet } from './road.js'

const pick = (A, k) => {
  k = clamp(k, 0, A.length - 1.001)
  const i = k | 0
  return A[i] + (A[i + 1] - A[i]) * (k - i)
}
const plain = (skin, name, double) => {
  const m = skin.mesh(
    new T.MeshBasicMaterial({ vertexColors: true, name: 'steel', side: double ? T.DoubleSide : T.FrontSide }),
    name
  )
  return m
}
// Loose stones along the road: many small ones, few big ones, none where `free` says no
const strew = (c, rnd, count, big, free = () => true) => {
  const l = []
  for (let k = 0; k < count; k++) {
    const p = c.at(rnd() * c.len, (rnd() < 0.5 ? -1 : 1) * (15 + rnd() ** 1.8 * 75)),
      r = 0.35 + rnd() ** 5 * big
    if (free(p.x, p.z, r)) l.push([p.x, p.z, r])
  }
  return l
}
// Beds of rock: a wall steps in and out with height
const beds = (y, a) => {
  const f = y * 0.42 + 1.4 * noise(a, 3.1),
    k = f - floor(f)
  return (k < 0.8 ? k / 0.8 : (1 - k) / 0.2) - 0.5
}
// Tone of a cliff: thin and thick beds, darker joints between them, and cracks that run down through several beds
const strata = (y, a) => {
  const w = y + 2.2 * noise(a * 0.018, 4) + 0.7 * noise(a * 0.07, 9),
    b = noise(w * 0.55, 3) * 0.5 + noise(w * 1.7, 8) * 0.3,
    f = w * 0.23 + 0.5 * noise(w * 0.1, 2),
    joint = smooth(0.1, 0.0, abs(f - Math.round(f))),
    v = a * 0.085 + 0.9 * noise(y * 0.05, a * 0.02),
    crack =
      smooth(0.07, 0.0, abs(v - Math.round(v))) * smooth(-0.1, 0.3, noise(Math.round(v) * 3.7, y * 0.06))
  return (1 + 0.42 * b) * (1 - 0.5 * joint) * (1 - 0.62 * crack)
}
// A flat shape on the road, given in course coordinates
const paint = (skin, c, color, pts, h = 0.05) => {
  const base = skin.p.length / 3
  for (const [s, o] of pts) {
    const p = c.at(s, o)
    skin.p.push(p.x, p.y + h, p.z)
    skin.u.push(0, 0)
    skin.c.push(...color)
  }
  for (let i = 1; i < pts.length - 1; i++) skin.i.push(base, base + i, base + i + 1)
}

// A blade of rock standing up: long, thin, with a ragged edge that leans. at: middle of its foot, a: the way it runs
const fin = (skin, at, a, long, thick, high, lean, seed, shade, n = 15) => {
  const C = cos(a),
    S = sin(a),
    m = n > 20 ? 15 : 7
  const top = (u) =>
    high * (1 - abs(u) ** 1.7) * (0.72 + 0.34 * noise(u * 2.3 + seed, seed) + 0.2 * noise(u * 7 + seed, 2))
  skin.sheet(
    m,
    n,
    (i, j) => {
      const f = ((j % (n - 1)) / (n - 1)) * TAU,
        h = i / (m - 1),
        u = cos(f) * (1 - 0.3 * h),
        k =
          1 +
          0.16 * noise(cos(f) * 3 + seed, h * 4 + sin(f) * 2) +
          (n > 20 ? 0.09 * noise(cos(f) * 11 + seed, h * 13) : 0),
        y = h * max(0.4, top(u)),
        w = sin(f) * thick * (1 - h ** 1.25 * 0.97) * k + (lean * y * y) / high,
        l = u * long * k
      return [at[0] + S * l + C * w, at[1] - 1.5 + y, at[2] - C * l + S * w, l / 9, y / 7]
    },
    shade,
    {
      wrap: true,
      out: () => [at[0] + C * lean * high * 0.3, at[1] + high * 0.3, at[2] + S * lean * high * 0.3],
    }
  )
}

// A block with flat faces, cut by planes [direction, distance] around its middle. inner(k): which plane cut this face, -1 for the round outside
const block = (
  skin,
  at,
  r,
  rnd,
  shade,
  { U = 10, V = 17, planes, ball = 9, yaw = rnd() * 6, lean = 0 } = {}
) => {
  const P =
      planes ??
      Array.from({ length: 12 }, () => [
        unit([rnd() - 0.5, (rnd() - 0.5) * 0.9, rnd() - 0.5]),
        0.55 + 0.45 * rnd(),
      ]),
    C = cos(yaw),
    S = sin(yaw),
    c = cos(lean),
    s = sin(lean),
    N = [],
    K = []
  const turn = ([x, y, z]) => {
    const a = x * c - y * s,
      b = x * s + y * c
    return [a * C - z * S, b, a * S + z * C]
  }
  skin.sheet(
    U,
    V,
    (i, j) => {
      const t = (i / (U - 1)) * PI,
        f = ((j % (V - 1)) / (V - 1)) * TAU,
        q = [sin(t) * cos(f), cos(t), sin(t) * sin(f)]
      let k = ball,
        w = -1
      P.forEach(([n, d], m) => {
        const e = dot(n, q)
        if (e > 0.01 && d / e < k) {
          k = d / e
          w = m
        }
      })
      const n = w < 0 ? q : P[w][0]
      N[i * V + j] = turn(unit(n.map((x, o) => x / r[o])))
      K[i * V + j] = w
      const p = turn(q.map((x, o) => x * k * r[o]))
      return [at[0] + p[0], at[1] + p[1], at[2] + p[2], (p[0] + p[2]) / 8, p[1] / 8]
    },
    (p, n, i, j) => shade(p, N[i * V + j], K[i * V + j]),
    { wrap: true, out: () => at }
  )
}

// Broken stone, laid on in metres from three sides, so that no wall can stretch it. One tile: red = blocks between joints, green = grain
// and chips, blue = halves of drill holes, all around one half
let chips
const hewnMap = () => {
  if (chips) return chips
  const N = 256,
    n = 6,
    rnd = random(77),
    h = new Float32Array(N * N),
    tone = new Float32Array(N * N),
    d = new Uint8Array(N * N * 4),
    cell = Array.from({ length: n * n }, () => [
      rnd() * 0.9 + 0.05,
      rnd() * 0.9 + 0.05,
      rnd(),
      (rnd() - 0.5) * 5,
      (rnd() - 0.5) * 5,
    ]),
    holes = Array.from({ length: 9 }, (_, i) => [(i + 0.2 + rnd() * 0.6) / 9, rnd(), 0.25 + rnd() * 0.5])
  const wave = (x, y, k, s) => {
    const X = x * k,
      Y = y * k,
      i = floor(X),
      j = floor(Y),
      u = X - i,
      v = Y - j,
      g = (a, b) => {
        const q = sin((((a % k) + k) % k) * 127.1 + (((b % k) + k) % k) * 311.7 + s) * 43758.5
        return q - floor(q)
      },
      a = u * u * (3 - 2 * u),
      b = v * v * (3 - 2 * v)
    return lerp(lerp(g(i, j), g(i + 1, j), a), lerp(g(i, j + 1), g(i + 1, j + 1), a), b) - 0.5
  }
  for (let y = 0, o = 0; y < N; y++)
    for (let x = 0; x < N; x++, o++) {
      const X = (x / N) * n + 0.07 * wave(x / N, y / N, 20, 1),
        Y = (y / N) * n + 0.07 * wave(x / N, y / N, 20, 2)
      let a = 9,
        b = 9,
        w,
        wx,
        wy
      for (let j = floor(Y) - 1; j <= floor(Y) + 1; j++)
        for (let i = floor(X) - 1; i <= floor(X) + 1; i++) {
          const q = cell[(((j % n) + n) % n) * n + (((i % n) + n) % n)],
            u = i + q[0] - X,
            v = j + q[1] - Y,
            e = max(abs(u), abs(v)) * 0.7 + (abs(u) + abs(v)) * 0.3
          if (e < a) {
            b = a
            a = e
            w = q
            wx = u
            wy = v
          } else if (e < b) b = e
        }
      h[o] =
        -0.55 * smooth(0.05, 0.0, b - a) +
        wx * w[3] +
        wy * w[4] +
        1.1 * wave(x / N, y / N, 16, 3) +
        0.8 * wave(x / N, y / N, 40, 4) +
        0.5 * wave(x / N, y / N, 96, 8)
      tone[o] = w[2] - 0.5 - 0.7 * smooth(0.045, 0.0, b - a) * (0.5 + wave(x / N, y / N, 8, 9))
    }
  const at = (x, y) => h[((y + N) % N) * N + ((x + N) % N)]
  for (let y = 0, o = 0; y < N; y++)
    for (let x = 0; x < N; x++, o++) {
      const u = x / N,
        v = y / N
      let k = 0
      for (const [m, z, l] of holes) {
        const e = ((u - m + 1.5) % 1) - 0.5,
          f = (v - z + 1) % 1
        if (f < l)
          k += smooth(0.013, 0.004, abs(e)) * (e > 0 ? 1 : -1.2) * smooth(0, 0.02, f) * smooth(l, l - 0.02, f)
      }
      const g = wave(u, v, 32, 5) + 0.8 * wave(u, v, 80, 6) + 0.6 * wave(u, v, 128, 7)
      d[o * 4] =
        255 * clamp(0.5 + 0.2 * tone[o] + 0.17 * (at(x - 1, y) - at(x + 1, y) + at(x, y - 1) - at(x, y + 1)))
      d[o * 4 + 1] = 255 * clamp(0.5 + 0.55 * g)
      d[o * 4 + 2] = 255 * clamp(0.5 + 0.42 * k)
      d[o * 4 + 3] = 255
    }
  chips = new T.DataTexture(d, N, N)
  chips.wrapS = chips.wrapT = T.RepeatWrapping
  chips.magFilter = T.LinearFilter
  chips.minFilter = T.LinearMipmapLinearFilter
  chips.generateMipmaps = true
  chips.anisotropy = 8
  chips.needsUpdate = true
  return chips
}
// size: metres of one big block. drill: how strong the drill marks are
const hewn = (c, { size = 4, drill = 0, tint = [1, 1, 1], options } = {}) =>
  rock(
    c,
    'hewn',
    {
      uHewn: { value: new T.Vector4(1 / (size * 6), drill, mean(c.id, 'cliff'), 0) },
      uChip: { value: hewnMap() },
      uStone: { value: new T.Vector3(...tint) },
    },
    {
      options: { side: T.DoubleSide, map: hewnMap(), ...options },
      head: `uniform vec4 uHewn;
uniform sampler2D uChip;uniform vec3 uStone;vec3 laid(vec3 q,vec3 w){return texture2D(uChip,q.zy).rgb*w.x+texture2D(uChip,q.xz).rgb*w.y+texture2D(uChip,q.xy).rgb*w.z;}
`,
      body: [
        `vec3 fn=abs(normalize(cross(dFdx(vOn),dFdy(vOn)))),w3=pow(fn+.02,vec3(6.));w3/=w3.x+w3.y+w3.z;
  vec3 q3=vOn*uHewn.x,b0=laid(q3,w3),b1=laid(q3*3.3+.37,w3),b2=laid(q3*9.7+.71,w3);
  diffuseColor.rgb=uStone*(uHewn.z*max(.12,(.10+1.8*b0.r)*(.20+1.6*b1.r)*(.38+.76*b2.g+.48*b2.r)*(1.+uHewn.y*(1.-w3.y)*(laid(q3*2.4,w3).b-.5))));`,
        'diffuseColor.rgb*=vColor;',
      ],
    }
  )

// A bluff in steps beside the road from s0 to s1, on side w
const bluff = (c, skin, s0, s1, w, top, shade) => {
  const P = [
      [0, -0.1],
      [0, 0],
      [0.7, 0.3],
      [0.9, 0.34],
      [3.0, 0.35],
      [3.6, 0.64],
      [3.8, 0.68],
      [6.6, 0.69],
      [7.2, 0.97],
      [7.6, 1],
      [15, 1.02],
      [30, 0.8],
      [37, -0.3],
    ],
    n = Math.round((s1 - s0) / 3.6)
  skin.sheet(
    n + 1,
    P.length,
    (i, j) => {
      const s = lerp(s0, s1, i / n),
        g = smooth(s0, s0 + 30, s) * smooth(s1, s1 - 30, s),
        [a, b] = P[j],
        o =
          16.4 +
          a * 1.15 +
          (1 - g) * 4 +
          (j && j < 10
            ? 1.8 * beds(s * 0.5 + (j >> 1) * 2.3, w * 3) +
              1.3 * noise(s * 0.24, (j >> 1) * 3) +
              0.6 * noise(s * 0.8, j)
            : 0),
        p = c.at(s, w * max(14.8, o))
      return [p.x, c.at(s).y - 0.6 + top * b * g * (0.86 + 0.4 * noise(s * 0.045, w + 2)), p.z, 0, 0, s]
    },
    shade,
    {
      out: (p) => {
        const v = c.at(p[5], w * 42)
        return [v.x, p[1] - 22, v.z]
      },
    }
  )
}

export const worlds = {
  // Harpalyke: one road becomes two. The high one runs in the sun along the outside of a split rock, the low one through the split.
  split(scene, c, time) {
    const sun = unit([-0.72, 0.42, 0.3]),
      rnd = random(35),
      dark = [0.04, 0.057, 0.112],
      lit = daylight(sun, [1.1, 0.92, 0.72], 1.9, dark),
      tilt = [(sun[0] / sun[1]) * 0.5, (sun[2] / sun[1]) * 0.5]
    const M = c.data.ridge,
      Q = c.data.lowway,
      K = (z) => (-z - 120) / 10,
      m = (z) => pick(M, K(z)),
      q = (z) => pick(Q, K(z)),
      road = c.road
    // The two halves: [middle in z, half length, height, inner foot from the trench, outer foot], the inner faces lean apart
    const halves = [
      { side: -1, z: -294, len: 56, top: 46 },
      { side: 1, z: -286, len: 78, top: 86 },
    ]
    const crown = (h, z) => {
      const e = abs((z - h.z) / h.len),
        k = z * 0.055 + h.side * 2.3,
        f = k - floor(k)
      return (
        h.top *
        (1 - e ** 3.4) *
        (0.74 +
          0.2 * noise(z * 0.05 + h.side * 5, 1) +
          0.16 * (f < 0.75 ? f / 0.75 : (1 - f) / 0.25) +
          0.05 * noise(z * 0.4, h.side))
      )
    }
    const span = (h, z, y) => {
      const e = (z - h.z) / h.len
      if (abs(e) >= 1) return null
      const t = (y + 9) / (crown(h, z) + 9)
      if (t >= 1) return null
      const thin = (1 - t ** 3.2) * (1 - abs(e) ** 6),
        near = q(z) + h.side * (5.95 + max(0, y - 3) * (h.side < 0 ? 0.13 : 0.24)),
        far = h.side < 0 ? m(z) + 11.9 - max(0, y - 24) * 0.2 : q(z) + 54 - 12 * abs(e)
      return h.side < 0
        ? [near - max(0.2, (near - far) * thin), near]
        : [near, near + max(0.2, (far - near) * thin)]
    }
    const shade = (x, y, z) => (shut(x, y, z) + shut(x, y + 1.6, z - 1.4) + shut(x, y - 1.6, z + 1.4)) / 3,
      shut = (x, y, z) => {
        if (z > -150 || z < -440 || x > 110 || x < -110) return 1
        for (let d = 1; d < 100; d += 3.4) {
          const X = x + sun[0] * d,
            Y = y + sun[1] * d,
            Z = z + sun[2] * d
          for (const h of halves) {
            const a = Y < h.top + 4 && span(h, Z, Y)
            if (a && X > a[0] && X < a[1]) return 0
          }
        }
        return 1
      }
    const own = (x, z) => {
        const k = K(z)
        return k > 7.4 && k < 24 && x > m(z) + 14.2 && x < q(z) + 27
      },
      tone = (x, z) => 0.92 + 0.3 * fbm(x * 0.03, z * 0.03)
    const ground = land(c, {
      span: 1000,
      n: 189,
      sun,
      sharp: 14,
      cover: shut,
      material: stone(c, { tilt }),
      cut: (x, z) => (own(x, z) ? 15 : 0),
      rise: (x, z, d) =>
        (K(z) > 3 && K(z) < 29 && x > -140 && x < 60 ? 0.15 : 1) *
        (9 * fbm(x * 0.011 + 4, z * 0.011) +
          2.4 * fbm(x * 0.05, z * 0.05) +
          34 * smooth(62, 90, d) * max(0, 0.1 + fbm(x * 0.016 + 9, z * 0.016))),
      paint: (x, y, z, n) => lit(n, 1, tone(x, z)),
    })
    // Lamps of the low road, on both walls by turns
    const lamps = [],
      teal = [0.1, 0.92, 1]
    for (let z = -206, k = 1; z > -358; z -= 15, k = -k)
      lamps.push([q(z) + k * 5.5, c.ground(q(z), z) + 3.3, z])
    const lamplight = (p, n, o) => {
      for (const l of lamps) {
        const b = [l[0] - p[0], l[1] - p[1], l[2] - p[2]],
          d = hypot(...b)
        if (d > 34) continue
        const g = (5.2 * (0.25 + 0.75 * max(0, dot(n, b) / d))) / (5 + d * d)
        o[0] += g * 0.1
        o[1] += g * 0.8
        o[2] += g * 1.75
      }
      return o
    }
    // The cut itself, finer than the ground: ridge shoulder, wall, floor, far wall, bank
    const cut = new Skin(),
      off = [
        -19, -15.5, -12.6, -10.7, -9.7, -8.7, -7.7, -6.7, -6, -5.6, 0, 5.6, 6, 6.7, 7.7, 8.7, 9.7, 10.7, 12.6,
        16, 21, 27, 34,
      ],
      R = 100
    cut.sheet(
      R + 1,
      off.length,
      (i, j) => {
        const z = -184 - (186 * i) / R,
          o = off[j],
          x0 = q(z) + o,
          w =
            smooth(5.7, 6.6, abs(o)) *
            smooth(12.5, 10.5, abs(o)) *
            smooth(7.2, 9.5, K(z)) *
            smooth(24.3, 22.4, K(z)),
          y0 = c.ground(x0, z)
        const push = (o < 0 ? -1 : 1) * w * (0.2 + 1.0 * beds(y0, z * 0.05) + 0.5 * noise(z * 0.5, y0 * 0.6)),
          x = o < 0 ? max(x0 + push, min(x0, m(z) + 13)) : x0 + push
        return [
          x,
          y0 +
            0.06 -
            0.8 * smooth(13.6, 12.6, x - m(z)) -
            0.5 * (j === 0 || j === off.length - 1 || i === 0 || i === R),
          z,
          z / 14,
          (x + y0 * 1.3) / 14,
        ]
      },
      (p, n) => {
        const e = [p[0] + n[0] * 0.8, p[1] + n[1] * 0.8 + 0.4, p[2] + n[2] * 0.8]
        let open = shut(...e)
        for (let d = 2; d < 60 && open > 0; d *= 1.35)
          open = min(
            open,
            0.5 + ((e[1] + sun[1] * d - c.ground(e[0] + sun[0] * d, e[2] + sun[2] * d)) / d) * 7
          )
        return lamplight(p, n, lit(n, clamp(open), tone(p[0], p[2])))
      },
      { out: (p) => [p[0], p[1] - 30, p[2]] }
    )
    // Split rock: every half is a closed skin, from the foot of its inner face over the crown and down the outside
    const rock = new Skin()
    for (const h of halves)
      rock.sheet(
        97,
        45,
        (i, j) => {
          const z = h.z + h.len * 0.998 * (1 - i / 48),
            t = (j / 44) * 2 - 1,
            in_ = t < 0,
            y0 = in_ ? -9.5 : h.side < 0 ? 4 : -1,
            top = max(y0 + 0.2, crown(h, z)),
            y = lerp(top - 0.05, y0, abs(t) ** 1.15)
          const a = span(h, z, y) ?? [q(z) + h.side * 8, q(z) + h.side * 8.2],
            x = in_ === h.side > 0 ? a[0] : a[1],
            g = smooth(top, top - 5, y) * smooth(y0, y0 + 9, y) * (in_ ? 0.8 : 1),
            push =
              g *
              (2.3 * beds(y, z * 0.04 + h.side) +
                1.6 * beds(z * 0.5 + y * 0.12, h.side * 3) +
                1.3 * noise(z * 0.22, y * 0.16) +
                0.7 * noise(z * 0.8, y * 0.7))
          return [
            x + (in_ ? 1 : -1) * h.side * (0.6 + abs(push) * 0.8),
            y,
            z + g * 1.4 * noise(y * 0.2, z * 0.1),
            z / 80,
            y / 9,
          ]
        },
        (p, n) => {
          const e = p.slice(0, 3).map((x, i) => x + n[i] * 2.2),
            o = lit(
              n,
              dot(n, sun) > 0 ? shade(...e) * (e[1] > c.ground(e[0], e[2]) ? 1 : 0) : 0,
              0.86 * strata(p[1], p[2]) + 0.14 * fbm(p[2] * 0.06, p[1] * 0.09)
            ),
            a = lamplight(p, n, o.slice()),
            b = lamplight(
              p,
              n.map((x) => -x),
              o
            )
          return a[1] > b[1] ? a : b
        },
        { out: (p) => [q(p[2]) + h.side * (h.side < 0 ? 11 : 26), p[1] - 2, p[2]] }
      )
    // Second lane: tarmac, white rims, and a dashed line that leads into it
    const line = new Skin(),
      white = [0.8, 0.8, 0.74],
      amber = [1, 0.55, 0.06],
      blue = [0.06, 0.8, 0.78],
      f = road.fork,
      S0 = f.from + 58,
      S1 = f.to - 72,
      n = Math.round((S1 - S0) / 3),
      C = (s) => road.mix(road.C, s)
    const lane = groundSheet(
      scene,
      c.id,
      1,
      n,
      8,
      n,
      (u, v, i, j) => {
        const s = lerp(S0, S1, j / n),
          w = lerp(4.6, 5.0, 1),
          p = c.at(s, C(s) + (i / 4 - 1) * w)
        return [p.x, p.y + 0.03, p.z, ((i / 4 - 1) * w) / 8.7, s / 8.7, 0.92 - 0.12 * abs(i / 4 - 1) ** 4]
      },
      'road'
    )
    lane.name = 'paint lane'
    for (let s = S0; s < S1 - 3; s += 3)
      for (const k of [-1, 1])
        paint(
          line,
          c,
          white,
          [
            [s, C(s) + k * 4.45],
            [s + 3, C(s + 3) + k * 4.45],
            [s + 3, C(s + 3) + k * 4.62],
            [s, C(s) + k * 4.62],
          ],
          0.07
        )
    for (let s = S0 + 4; s < S1 - 6; s += 11)
      for (const k of [-1, 1])
        paint(
          line,
          c,
          blue,
          [
            [s, C(s) + k * 0.95],
            [s + 0.9, C(s) + k * 0.95],
            [s + 2.4, C(s + 2.4)],
            [s + 1.5, C(s + 1.5)],
          ],
          0.075
        )
    // The choice, painted on the road and standing beside it: up in amber on the left, down in blue on the right
    const arrow = (s, o, col, lean) => {
      paint(line, c, col, [
        [s, o - 0.32],
        [s + 4.4, o - 0.32 + lean],
        [s + 4.4, o + 0.32 + lean],
        [s, o + 0.32],
      ])
      paint(line, c, col, [
        [s + 4.2, o - 1.15 + lean],
        [s + 7.4, o + lean * 1.7],
        [s + 4.2, o + 1.15 + lean],
      ])
    }
    for (const s of [80, 96, 112]) {
      arrow(s, -3.4, amber, -0.25)
      arrow(s, 3.6, blue, 0.5)
    }
    const steel = new Skin(),
      iron = (n) => [0.22, 0.23, 0.24].map((x) => x * (0.7 + 0.5 * n[1])),
      tips = []
    for (const [side, col] of [
      [-1, amber],
      [1, blue],
    ]) {
      const at = (o, y, s = 92) => {
        const p = c.at(s, side * o)
        return [p.x, p.y + y, p.z]
      }
      for (const o of [13, 17.4]) bar(steel, at(o, -1), at(o, 7.4), 0.17, iron)
      const board = (a, b, y0, y1, color, z) => {
        const g = [at(a, y0, 92 - z), at(b, y0, 92 - z), at(b, y1, 92 - z), at(a, y1, 92 - z)],
          k = line.p.length / 3
        for (const v of g) {
          line.p.push(...v)
          line.u.push(0, 0)
          line.c.push(...color)
        }
        line.i.push(k, k + 1, k + 2, k, k + 2, k + 3)
      }
      board(12.3, 18.1, 3.1, 7.3, [0.02, 0.03, 0.035], 0.2)
      const tri = (pts, color) => {
        const k = line.p.length / 3
        for (const [o, y] of pts) {
          line.p.push(...at(o, y, 91.7))
          line.u.push(0, 0)
          line.c.push(...color)
        }
        for (let i = 1; i < pts.length - 1; i++) line.i.push(k, k + i, k + i + 1)
      }
      const u = side < 0 ? 1 : -1,
        y = (v) => 5.2 + u * v
      tri(
        [
          [14.5, y(-1.5)],
          [15.9, y(-1.5)],
          [15.9, y(0.2)],
          [14.5, y(0.2)],
        ],
        col
      )
      tri(
        [
          [13.3, y(0.1)],
          [17.1, y(0.1)],
          [15.2, y(1.7)],
        ],
        col
      )
      for (const o of [12.3, 18.1]) tips.push([...at(o, 7.5), 0.8, ...(side < 0 ? [1, 0.6, 0.14] : teal)])
    }
    // Along the ridge only low posts with amber lamps, on the edge above the trench
    for (let s = 196; s < 388; s += 12) {
      const p = c.at(s, -11.6),
        e = c.at(s, 11.5)
      for (const w of [p, e])
        if (w === p || C(s) > 18) {
          bar(steel, [w.x, w.y - 1, w.z], [w.x, w.y + 1.0, w.z], 0.09, iron)
          tips.push([w.x, w.y + 1.1, w.z, 0.7, 1, 0.62, 0.16])
        }
    }
    for (const l of lamps) {
      ground.lamp(l[0], l[2], 15)
      bar(steel, [l[0], l[1] - 3.6, l[2]], l, 0.07, iron)
      tips.push([...l, 1.7, ...teal])
    }
    const blocks = new Skin()
    boulders(
      blocks,
      ground,
      rnd,
      strew(c, rnd, 420, 6.5, (x, z) => !(K(z) > 2 && K(z) < 29 && x > m(z) - 6 && x < q(z) + 46)),
      (p, n, b) => lit(n, 1, 0.95 + b * 0.3)
    )
    // The second half of the lap. Blades of rock lean away on both sides before the first ramp and again before the second
    const bare = (p, n) => lit(n, 1, 0.92 * strata(p[1], p[0] + p[2]) + 0.14 * fbm(p[2] * 0.06, p[1] * 0.09)),
      far_ = new Skin()
    for (const [s0, s1, big] of [
      [856, 972, 26],
      [1462, 1572, 22],
    ])
      for (let s = s0, k = 0; s < s1; s += 15 + rnd() * 7, k++)
        for (const w of [-1, 1]) {
          const l = 6 + rnd() * 5,
            v = big * (0.55 + rnd() * 0.7),
            p = c.at(s + (w > 0 ? 7 : 0), w * (20.5 + rnd() * 3))
          fin(
            far_,
            [p.x, p.y - 0.6, p.z],
            p.a + w * 0.3 + rnd() * 0.2,
            l,
            2.2 + rnd() * 1.4,
            v,
            w * 0.22,
            k * 7.3 + w * 3 + s0,
            bare
          )
          ground.stamp(p.x, p.z, 5, v * 0.8)
        }
    // Bluffs along the first bend after it and along the outside of the last ones
    bluff(c, far_, 1628, 1850, -1, 30, bare)
    bluff(c, far_, 1168, 1300, 1, 20, bare)
    // Balanced rock: a block as big as a house on a thin neck, straight ahead of the first ramp
    const [bx, bz] = [391, -196],
      by = c.ground(bx, bz),
      neck = [
        [2.1, -0.1],
        [1.7, 0.03],
        [1.15, 0.13],
        [0.8, 0.3],
        [0.62, 0.52],
        [0.5, 0.74],
        [0.46, 0.88],
        [0.78, 1.0],
        [0.2, 1.04],
      ]
    far_.sheet(
      neck.length,
      29,
      (i, j) => {
        const a = ((j % 28) / 28) * TAU,
          [u, v] = neck[i],
          l =
            17 *
            u *
            (1 + 0.26 * noise(cos(a) * 2 + 5, sin(a) * 2 + v) + 0.12 * noise(cos(a) * 6, sin(a) * 6 + v * 4))
        return [bx + cos(a) * l, by + v * 50, bz + sin(a) * l, 0, 0]
      },
      bare,
      { wrap: true, out: () => [bx, by + 18, bz] }
    )
    block(far_, [bx - 3, by + 61, bz + 2], [27, 13, 21], rnd, bare, { U: 17, V: 33, lean: 0.1 })
    ground.stamp(bx, bz, 20, 60)
    for (let v = 0; v < 5; v++)
      tips.push([bx - 17 * lerp(1.5, 0.62, v / 4) - 1.4, by + 5 + v * 8.5, bz + 3, 1.3, ...teal])
    const more = far_.mesh(hewn(c, { size: 7, tint: [1.5, 0.98, 0.52] }), 'more')
    more.userData.own = true
    const wall = cut.mesh(stone(c, { tilt, rough: 0.9, options: { side: T.DoubleSide } }), 'cut'),
      stand = rock.mesh(hewn(c, { size: 7, tint: [1.5, 0.98, 0.52] }), 'rocks')
    wall.userData.own = stand.userData.own = true
    const signs = plain(line, 'paint', true),
      metal = plain(steel, 'steel')
    metal.userData.raw = true
    scene.add(
      ground.mesh,
      wall,
      stand,
      more,
      signs,
      metal,
      blocks.mesh(stone(c, { tilt }), 'rock'),
      star(sun),
      bulbs(tips),
      discs([
        [[-0.3, 0.34, -1], 0.42, 0.8, 0.72, 0.6],
        [[0.05, 0.52, -1], 0.26, 0.75, 0.75, 0.8],
      ])
    )
    return {
      ground,
      day: [1.12, 1.0, 0.84],
      dark: [0.042, 0.062, 0.108],
      sun,
      glow: [0.14, 1.1, 1.75],
      beam: 1.8,
      bend: 1 / 4600,
    }
  },

  // Thebe: a crater wider than two football fields, and the road goes over it. Jupiter behind the far rim in its true size.
  rim(scene, c, time) {
    const sun = unit([0.55, 0.34, 0.66]),
      to = unit(c.data.aim),
      rnd = random(10),
      dark = [0.036, 0.046, 0.13],
      day = daylight(sun, [0.98, 0.76, 0.62], 1.55, dark),
      tilt = [(sun[0] / sun[1]) * 0.5, (sun[2] / sun[1]) * 0.5]
    const lit = (n, open = 1, k = 1) => {
      const j = 0.07 + 0.34 * max(0, dot(n, to))
      return day(n, open, k).map((x, i) => x + [0.36, 0.2, 0.13][i] * j * k)
    }
    const [X, Z, R0] = c.data.crater,
      tone = (x, z) => {
        const d = hypot(x - X, z - Z) / R0
        return (
          0.92 +
          0.28 * fbm(x * 0.03, z * 0.03) -
          0.3 * smooth(1.02, 0.55, hypot(x - X2, z - Z2) / R2) +
          (d < 1.9
            ? 0.22 * noise(Math.atan2(z - Z, x - X) * 9, d * 0.7) * smooth(0.35, 0.8, d) * smooth(1.9, 1.1, d)
            : 0)
        )
      }
    const peak = [X - 37, Z + 4],
      [X2, Z2, R2] = c.data.second,
      [X3, Z3, R3] = c.data.third,
      rim3 = (x, z) => hypot(x - X3, z - Z3) / R3
    const ground = land(c, {
      span: 1000,
      sun,
      sharp: 13,
      n: 207,
      material: stone(c, { tilt }),
      paint: (x, y, z, n) => lit(n, 1, tone(x, z)),
      rise: (x, z, d) => {
        const a = Math.atan2(z - Z, x - X),
          r = hypot(x - X, z - Z) / R0,
          step = r * 5.5 + 0.5 * noise(a * 4, 2),
          k = step - floor(step)
        return (
          (9 * fbm(x * 0.011 + 1, z * 0.011) +
            2.2 * fbm(x * 0.05, z * 0.05) +
            (z > 90 || x > 300 ? 30 * smooth(60, 90, d) * max(0, 0.1 + fbm(x * 0.017 + 2, z * 0.017)) : 0)) *
            smooth(1.1, 1.7, r) +
          (r < 1.05 && r > 0.42 ? 4.2 * (smooth(0.55, 1, k) - k) * smooth(1.05, 0.95, r) : 0) +
          11 * (0.55 + 0.6 * noise(a * 3, 7) + 0.35 * noise(a * 11, 1)) * exp(-(((r - 1.1) / 0.13) ** 2)) +
          ((e2) =>
            3 *
            (0.5 +
              0.6 * noise(Math.atan2(z - Z2, x - X2) * 3, 3) +
              0.3 * noise(Math.atan2(z - Z2, x - X2) * 9, 1)) *
            exp(-(((e2 - 1.08) / 0.12) ** 2)))(hypot(x - X2, z - Z2) / R2) +
          13 *
            (0.6 +
              0.6 * noise(Math.atan2(z - Z3, x - X3) * 3, 5) +
              0.3 * noise(Math.atan2(z - Z3, x - X3) * 10, 2)) *
            exp(-(((rim3(x, z) - 1.12) / 0.16) ** 2)) +
          30 * exp(-((hypot(x - peak[0], z - peak[1]) / 11) ** 1.5)) * (1 + 0.3 * noise(x * 0.2, z * 0.2))
        )
      },
    })
    const iron = (n) => {
        const l = max(0, dot(n, sun))
        return [0.62 * l + 0.07, 0.46 * l + 0.06, 0.42 * l + 0.11]
      },
      steel = new Skin(),
      tips = [],
      j = c.jumps[0],
      at = (s, o, y) => {
        const p = c.at(s, o)
        return [p.x, p.y + y, p.z]
      }
    // Two lattice masts lean out over each pit from the take-off, tied back to the rock. Runway lamps up to the edge, a landing row beyond
    c.jumps.forEach((j, n) => {
      const k1 = n ? 0.62 : 1,
        land = n ? [128, 190] : [150, 232],
        glow = n ? [0.45, 0.62, 1] : [1, 0.66, 0.26]
      for (const q of [-1, 1]) {
        const s0 = j.s - 2,
          foot = (k, h) => {
            const e = (k * PI) / 2 + PI / 4,
              w = 1.9 * (1 - h * 0.7)
            return at(s0 + cos(e) * w + h * 13 * k1, q * (13.6 + sin(e) * w + h * 1.5), -1 + h * 25 * k1)
          }
        for (let k = 0; k < 4; k++) {
          bar(steel, foot(k, 0), foot(k, 1), 0.16, iron)
          for (let i = 0; i < 8; i++) bar(steel, foot(k, i / 8), foot(k + 1, (i + 1) / 8), 0.07, iron)
        }
        const head = at(s0 + 13 * k1, q * 15.1, -0.6 + 25 * k1)
        bar(steel, head, at(s0 - 34 * k1, q * 20, -0.6), 0.06, iron)
        bar(
          steel,
          at(s0 + 6.5 * k1, q * 14.3, -0.8 + 12.4 * k1),
          at(s0 - 22 * k1, q * 17.5, -0.6),
          0.05,
          iron
        )
        tips.push([...head, 2.6, 1, 0.26, 0.1])
        for (const h of [0.33, 0.66]) tips.push([...foot(0, h), 1.1, ...glow])
        for (let s = j.s - 54; s < j.s - 6; s += 9) tips.push([...at(s, q * 10.9, 0.45), 0.8, ...glow])
        for (let s = j.s + land[0]; s < j.s + land[1]; s += 10) {
          const p = at(s, q * 12.1, 1.3)
          bar(steel, at(s, q * 12.1, -1), p, 0.09, iron)
          tips.push([...p, 1.2, 0.45, 0.62, 1])
        }
      }
    })
    // The second crater: a ring of blue lamps on its rim, a lit mast in its middle, and the road along its edge
    for (let k = 0; k < 30; k++) {
      const a = (k / 30) * TAU,
        x = X2 + cos(a) * R2 * 0.97,
        z = Z2 + sin(a) * R2 * 0.97
      if (c.project(x, z).d < 13) continue
      const y = ground.height(x, z)
      bar(steel, [x, y - 1, z], [x, y + 2, z], 0.08, iron)
      tips.push([x, y + 2.2, z, 1.5, 0.45, 0.62, 1])
    }
    {
      const y = ground.height(X2, Z2),
        leg = (k, h) => [
          X2 + cos((k * PI) / 2) * (6 - 5 * h),
          y - 1 + h * 80,
          Z2 + sin((k * PI) / 2) * (6 - 5 * h),
        ]
      for (let k = 0; k < 4; k++) {
        bar(steel, leg(k, 0), leg(k, 1), 0.18, iron)
        for (let i = 0; i < 9; i++) bar(steel, leg(k, i / 9), leg(k + 1, (i + 1) / 9), 0.07, iron)
      }
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * TAU + 0.3,
          x = X2 + cos(a) * R2 * 0.97,
          z = Z2 + sin(a) * R2 * 0.97
        if (c.project(x, z).d < 26) continue
        const q = [x, ground.height(x, z) + 0.5, z],
          w = [X2, y + 77, Z2],
          m = (u) => q.map((v, i) => lerp(v, w[i], u) - (i === 1 ? 7 * sin(u * PI) : 0))
        for (let i = 0; i < 8; i++) {
          bar(steel, m(i / 8), m((i + 1) / 8), 0.05, iron)
          if (i) tips.push([...m(i / 8), 0.9, 1, 0.66, 0.26])
        }
      }
      for (const h of [0.25, 0.5, 0.75]) tips.push([...leg(0, h), 1.4, 1, 0.66, 0.26])
      tips.push([X2, y + 80, Z2, 3.4, 1, 0.26, 0.1])
    }
    // The lamp chain of the tall mast runs on over pylons beside the road, and twice right across it, as far as the last straight
    {
      let w = [X2, ground.height(X2, Z2) + 66, Z2]
      ;[
        [1352, 1],
        [1412, 1],
        [1472, -1],
        [1532, -1],
        [1592, -1],
        [1652, 1],
        [1712, 1],
        [1772, 1],
        [1832, 1],
      ].forEach(([s, q], n) => {
        const top = n < 1 ? 24 : 19,
          leg = (k, h) => {
            const u = (k * PI) / 2 + PI / 4,
              r = 1.7 * (1 - h * 0.8)
            return at(s + cos(u) * r, q * (16 + sin(u) * r), -1 + h * top)
          }
        for (let k = 0; k < 4; k++) {
          bar(steel, leg(k, 0), leg(k, 1), 0.15, iron)
          for (let i = 0; i < 6; i++) bar(steel, leg(k, i / 6), leg(k + 1, (i + 1) / 6), 0.06, iron)
        }
        const v = at(s, q * 16, top - 0.6),
          l = hypot(...v.map((x, i) => x - w[i])),
          N = Math.round(l / 6.5),
          m = (u) => w.map((x, i) => lerp(x, v[i], u) - (i === 1 ? l * 0.055 * sin(u * PI) : 0))
        for (let i = 0; i < N; i++) {
          bar(steel, m(i / N), m((i + 1) / N), 0.05, iron)
          if (i) tips.push([...m(i / N), 1.2, 1, 0.66, 0.26])
        }
        tips.push([v[0], v[1] + 1, v[2], 1.8, 1, 0.26, 0.1])
        w = v
      })
    }
    const blocks = new Skin(),
      spots = strew(c, rnd, 400, 6.5)
    for (let k = 0; k < 60; k++) {
      const a = rnd() * TAU,
        r = R3 * (rnd() < 0.6 ? 1.04 + rnd() * 0.35 : rnd() ** 0.6 * 0.8)
      spots.push([X3 + cos(a) * r, Z3 + sin(a) * r, 0.5 + rnd() ** 3 * 4.5])
    }
    for (let k = 0; k < 200; k++) {
      const a = rnd() * TAU,
        r = R0 * (rnd() < 0.45 ? 1.02 + rnd() * 0.35 : rnd() ** 0.6 * 0.8)
      spots.push([X + cos(a) * r, Z + sin(a) * r, 0.5 + rnd() ** 3.4 * 7])
    }
    boulders(blocks, ground, rnd, spots, (p, n, b) => lit(n, 1, 0.95 + b * 0.3))
    // And a bluff stands close along the outside of the last bends
    const cliff = new Skin()
    bluff(c, cliff, 1636, 1872, -1, 25, (p, n) => lit(n, 1, 1.0 + 0.2 * fbm(p[0] * 0.04, p[2] * 0.04)))
    const wall = cliff.mesh(hewn(c, { size: 7, tint: [1.72, 0.8, 0.5] }), 'bluff')
    wall.userData.own = true
    const metal = plain(steel, 'steel')
    metal.userData.raw = true
    scene.add(
      ground.mesh,
      wall,
      blocks.mesh(stone(c, { tilt }), 'rock'),
      metal,
      star(sun),
      bulbs(tips),
      discs([
        [[0.62, 0.2, -1], 0.55, 0.95, 0.72, 0.4],
        [[-0.86, 0.36, -1], 0.3, 0.8, 0.76, 0.7],
      ])
    )
    return { ground, day: [1.14, 0.92, 0.74], dark: [0.06, 0.06, 0.12], sun, beam: 1.3, bend: 1 / 3600 }
  },

  // Amalthea: red ground under a low sun ahead. The road breaks through the rim between two horns and falls down the wall.
  plunge(scene, c, time) {
    // Two lights: Jupiter fills the crater, warm and without an edge; the sun is so low that it only touches the crests
    const sun = unit([-0.9, 0.17, -0.42]),
      to = unit(c.data.aim),
      rnd = random(9),
      dark = [0.024, 0.011, 0.006],
      big = unit([0.3, 0.62, -1]),
      tilt = [(to[0] / to[1]) * 0.32, (to[2] / to[1]) * 0.32]
    const [X, Z, R0] = c.data.crater,
      apricot = [1.12, 1.42, 1.45],
      iron = (n) => [0.3, 0.2, 0.12].map((x, i) => x * (0.25 + 0.9 * max(0, dot(n, to))) + dark[i])
    // Streaks of paler ground run down the wall, wider toward the floor
    const pale = (x, z) => {
      const e = hypot(x - X, z - Z) / R0,
        a = Math.atan2(z - Z, x - X)
      return (
        smooth(0.3, 0.55, e) *
        smooth(1.04, 0.84, e) *
        smooth(0.02, 0.42, noise(a * 13, 1.5) + 0.45 * noise(a * 41, e * 2) + 0.25 * (1 - e))
      )
    }
    const lit = (p, n, k = 1, open = 1) => {
      const f = pale(p[0], p[2])
      const j = max(0, dot(n, to) * 0.8 + 0.2),
        e = max(0, dot(n, sun)) * open * smooth(4, 15, p[1]),
        g = k * (0.05 + 1.15 * j ** 2.6 + 0.09 * max(0, n[1]))
      return [0, 1, 2].map((i) =>
        min(
          1.15,
          ([0.92, 0.74, 0.5][i] * g + dark[i] * 3 + [1, 0.86, 0.72][i] * 0.8 * e) * lerp(1, apricot[i], f)
        )
      )
    }
    const horns = []
    for (const q of [-1, 1]) {
      const p = c.at(148, q * 46)
      horns.push([p.x, p.z, q])
    }
    const ground = land(c, {
      sun: big,
      sharp: 4,
      n: 186,
      material: stone(c, { tilt }),
      paint: (x, y, z, n, d, o = 1) =>
        lit(
          [x, y, z],
          n,
          0.94 +
            0.28 * fbm(x * 0.03, z * 0.03) +
            0.1 * sin(y * 1.1 + 2 * noise(x * 0.02, z * 0.02)) * smooth(0.5, 0.8, hypot(x - X, z - Z) / R0)
        ),
      rise: (x, z, d) => {
        const e = hypot(x - X, z - Z) / R0,
          a = Math.atan2(z - Z, x - X)
        let y =
          (9 * fbm(x * 0.011 + 3, z * 0.011) + 2.4 * fbm(x * 0.05, z * 0.05)) * smooth(1, 1.4, e) +
          (e < 1
            ? 5 * noise(a * 17, e * 2) * smooth(0.35, 0.6, e) * smooth(1, 0.85, e) +
              2 * fbm(x * 0.04, z * 0.04)
            : 0) +
          (9 + 9 * noise(a * 5, 4) + 4 * noise(a * 16, 2)) * exp(-(((e - 1.02) / 0.09) ** 2))
        for (const [hx, hz] of horns) {
          const r = (hypot((x - hx) * 0.95, (z - hz) * 0.7) / 21) * (1 + 0.3 * noise(x * 0.07 + 3, z * 0.07)),
            k = r * 4.5 + noise(x * 0.05, z * 0.05)
          y += (38 + 7 * noise(x * 0.09, z * 0.09)) * exp(-(r ** 3)) * (0.86 + 0.14 * (k - floor(k)))
        }
        return (
          y + 34 * exp(-((hypot(x - X - 6, z - Z + 4) / 19) ** 1.7)) * (1 + 0.25 * noise(x * 0.12, z * 0.12))
        )
      },
    })
    const steel = new Skin(),
      tips = []
    // Amber lamps mark the outside of the fall, red ones the notch
    for (let s = 120; s <= 860; s += s < 340 ? 14 : 26)
      for (const q of [-1, 1]) {
        const p = c.at(s, q * 11.9)
        if (s > 340 && ((s / 26) & 1) === (q > 0 ? 1 : 0)) continue
        bar(steel, [p.x, p.y - 1, p.z], [p.x, p.y + 1.25, p.z], 0.09, iron)
        tips.push([p.x, p.y + 1.4, p.z, 0.95, ...(s < 340 ? [1, 0.62, 0.2] : [0.95, 0.85, 0.6])])
      }
    for (const [x, z] of horns) {
      const y = ground.height(x, z)
      bar(steel, [x, y - 2, z], [x, y + 7, z], 0.13, iron)
      tips.push([x, y + 7.3, z, 2.4, 1, 0.2, 0.08])
    }
    const blocks = new Skin(),
      spots = strew(c, rnd, 440, 7)
    for (let k = 0; k < 260; k++) {
      const a = rnd() * TAU,
        r = R0 * (rnd() < 0.35 ? 0.98 + rnd() * 0.25 : 0.15 + rnd() * 0.7)
      spots.push([X + cos(a) * r, Z + sin(a) * r, 0.5 + rnd() ** 3.4 * 8])
    }
    boulders(blocks, ground, rnd, spots, (p, n, b) => lit(p, n, 0.95 + b * 0.3))
    const metal = plain(steel, 'steel')
    metal.userData.raw = true
    scene.add(ground.mesh, blocks.mesh(stone(c, { tilt }), 'rock'), metal, star(sun), bulbs(tips))
    return {
      ground,
      day: [1.06, 0.84, 0.6],
      dark: [0.085, 0.055, 0.036],
      sun: big,
      rim: [0.8, 0.66, 0.5, 0.12],
      from: sun,
      beam: 1.2,
      bend: 1 / 4200,
    }
  },

  // Himalia: ochre walls in ledges on both sides all the way round, one in the sun and one in blue shade. A butte ends the first straight.
  canyon(scene, c, time) {
    const sun = unit([0.6, 0.6, 0.42]),
      rnd = random(16),
      dark = [0.02, 0.066, 0.19],
      day = daylight(sun, [1.08, 0.9, 0.72], 1.45, dark),
      tilt = [(sun[0] / sun[1]) * 0.45, (sun[2] / sun[1]) * 0.45],
      [n0, n1] = c.data.narrow
    // Foot of the wall from the middle of the road, and how high it stands
    const tight = (s) => smooth(n0 - 70, n0, s) * smooth(n1 + 70, n1, s),
      foot = (s, q) =>
        lerp(
          21 + 9 * noise(s * 0.013, q * 7) + 3 * noise(s * 0.05, q * 3),
          15.2 + 0.7 * noise(s * 0.09, q),
          tight(s)
        ),
      high = (s, q) =>
        (46 + 13 * noise(s * 0.009, q * 5 + 2) + 5 * noise(s * 0.034, q)) * lerp(1, 1.2, tight(s))
    // Sunbeams: from a spot on the road up towards the sun, to where the wall stands. There the rim has a notch
    const rays = []
    for (let s = n0 + 6; s < n1 - 4; s += 33) {
      const p = c.at(s, 2.5 * sin(s))
      let l = 4,
        v
      for (; l < 70; l += 0.5) {
        v = c.project(p.x + sun[0] * l, p.z + sun[2] * l, s)
        if (abs(v.side) > 15.2) break
      }
      rays.push({ p, l, s: v.s, q: Math.sign(v.side), y: sun[1] * l })
    }
    const notch = (s, q) => {
      let k = 0
      for (const r of rays) if (r.q === q) k = max(k, smooth(7.5, 3.5, abs(s - r.s)))
      return k * tight(s)
    }
    // Beds in three colours: cream, ochre, brown. The same height has the same colour everywhere
    const bed = (y) => {
        const a = noise(y * 0.31, 2.5),
          b = noise(y * 0.83, 7.1)
        return [0.86 + 0.3 * a + 0.2 * b, 0.82 + 0.52 * a + 0.32 * b, 0.78 + 0.72 * a + 0.46 * b]
      },
      tint = (o, y, k = 1) => {
        const b = bed(y)
        return o.map((x, i) => x * lerp(1, b[i], k))
      }
    const [bx0, bx1, bz0, bz1] = ((l) => [
      min(...l.map((p) => p.x)) - 60,
      max(...l.map((p) => p.x)) + 60,
      min(...l.map((p) => p.z)) - 60,
      max(...l.map((p) => p.z)) + 60,
    ])([n0 - 60, n0, (n0 + n1) / 2, n1, n1 + 60].map((s) => c.at(s)))
    const ground = land(c, {
      span: 1130,
      n: 213,
      sun,
      sharp: 11,
      material: stone(c, { tilt }),
      cover: (x, y, z) => {
        if (x < bx0 || x > bx1 || z < bz0 || z > bz1) return 1
        const p = c.project(x, z)
        return p.d > 40 ? 1 : 1 - tight(p.s)
      },
      rise: (x, z, d) =>
        (52 + 12 * fbm(x * 0.009, z * 0.009) + 3 * fbm(x * 0.05, z * 0.05)) * smooth(34, 54, d),
      paint: (x, y, z, n, d) => tint(day(n, 1, 0.92 + 0.28 * fbm(x * 0.03, z * 0.03)), y, smooth(18, 34, d)),
    })
    // How much of the sun a point on the wall sees, against the ground's own heights
    const seen = (x, y, z) => {
      let o = 1
      for (let d = 3; d < 130 && o > 0; d *= 1.4)
        o = min(o, 0.5 + ((y + sun[1] * d - ground.height(x + sun[0] * d, z + sun[2] * d)) / d) * 6)
      return clamp(o)
    }
    // Tall clefts split the wall into blocks of 15 to 30 m
    const cleft = (s, y, q) => {
      const v = s / 21 + 0.8 * noise(s * 0.012, q * 4) + 0.12 * noise(y * 0.09, s * 0.004)
      return smooth(0.2, 0.03, abs(v - Math.round(v))) * (1 - tight(s))
    }
    // Profile of a wall: [part of the depth, part of the height]. Steep faces, and ledges with rubble
    const prof = [
        [-0.12, -0.05],
        [0.0, 0.02],
        [0.1, 0.1],
        [0.16, 0.27],
        [0.2, 0.3],
        [0.36, 0.34],
        [0.4, 0.5],
        [0.44, 0.56],
        [0.62, 0.6],
        [0.66, 0.78],
        [0.69, 0.93],
        [0.75, 1],
        [1.05, 1.02],
        [1.5, 0.98],
      ],
      n = Math.round(c.len / 4.2),
      walls = new Skin(),
      C = prof.length
    for (const q of [-1, 1])
      walls.sheet(
        n + 1,
        C,
        (i, j) => {
          const s = ((i % n) / n) * c.len,
            [a, b0] = prof[j],
            f = foot(s, q),
            h = high(s, q),
            t = tight(s),
            cutAt = notch(s, q) * smooth(0.16, 0.3, b0),
            b = lerp(b0, min(b0, 0.2 + b0 * 0.06), cutAt),
            lean = t * (1 - cutAt) * (-11 * smooth(0.2, 0.72, b0) - a * 18 * smooth(0.1, 0.5, b0)),
            r =
              j > 1 && j < 12
                ? 2.6 * noise(s * 0.1 + (j >> 1) * 3, j * 0.6 + q * 4) +
                  2.2 * beds(s * 0.5 + j * 0.3, q * 3) +
                  0.9 * noise(s * 0.45, j * 5 + q) +
                  4.2 * cleft(s, b * h, q) +
                  2.6 * noise(Math.round(s / 21 + 0.8 * noise(s * 0.012, q * 4)) * 5.3, j >> 2)
                : 0,
            p = c.at(
              s,
              q * max(b0 > 0.24 && t > 0.5 ? 4 : 13.4, f + a * 24 + lean + max(r, j < 4 ? -0.4 : -2.5))
            ),
            y = c.at(s).y
          return [
            p.x,
            y - 0.6 + b * h + (j > 4 ? 1.2 * noise(s * 0.07, j + q * 3) : 0),
            p.z,
            s / 80,
            (b * h + a * 8) / 9,
            s,
          ]
        },
        (p, m) => {
          const t = tight(p[5])
          const o = day(
            m,
            (1 - t * 0.96) * seen(p[0] + m[0] * 3, p[1] + m[1] * 3 + 0.6, p[2] + m[2] * 3),
            strata(p[1], p[5])
          )
          if (t > 0.02) {
            let g = 0
            for (const r of rays) {
              const u = clamp((p[1] - r.p.y) / r.y, 0, 1.4),
                d = hypot(p[0] - r.p.x - sun[0] * u * r.l, p[2] - r.p.z - sun[2] * u * r.l)
              g += 1.5 * exp((-d * d) / 70) + 0.16 * exp(-d / 16)
            }
            for (let i = 0; i < 3; i++)
              o[i] += t * g * [0.95, 0.66, 0.36][i] + t * [0.004, 0.022, 0.05][i] * (1 + m[1])
          }
          return tint(o, p[1])
        },
        {
          wrap: false,
          out: (p) => {
            const v = c.at(p[5], q * 70)
            return [v.x, p[1] - 26, v.z]
          },
        }
      )
    const rock = walls.mesh(hewn(c, { size: 9, tint: [1.42, 0.86, 0.5] }), 'walls')
    rock.userData.own = true
    // The butte: stands on the outside of the first bend, straight ahead of the start
    const [bx, bz] = [-8, -596],
      butte = new Skin(),
      lev = [
        [1.5, -0.05],
        [1.25, 0.1],
        [1.0, 0.17],
        [0.95, 0.36],
        [0.8, 0.4],
        [0.76, 0.62],
        [0.6, 0.65],
        [0.57, 0.86],
        [0.5, 0.96],
        [0.3, 1],
        [0.01, 1.01],
      ],
      y0 = c.ground(bx, bz)
    butte.sheet(
      lev.length,
      49,
      (i, j) => {
        const a = ((j % 48) / 48) * TAU,
          [r, h] = lev[i],
          k =
            40 *
            r *
            (1 +
              0.22 * noise(cos(a) * 2 + 5, sin(a) * 2 + h * 2) +
              0.1 * noise(cos(a) * 7, sin(a) * 7 + h * 3))
        return [bx + cos(a) * k, y0 + h * 138, bz + sin(a) * k * 0.8, a * 3, h * 9]
      },
      (p, m) => tint(day(m, 1), p[1]),
      { wrap: true, out: () => [bx, y0 + 45, bz] }
    )
    const tower = butte.mesh(hewn(c, { size: 12, tint: [1.42, 0.86, 0.5] }), 'butte')
    tower.userData.own = true
    ground.stamp(bx, bz, 20, 60)
    // Rope bridges high above the road, with lamps
    const steel = new Skin(),
      tips = [],
      iron = (m) => [0.34, 0.31, 0.28].map((x, i) => x * (0.25 + 1.3 * max(0, dot(m, sun))) + dark[i] * 0.7)
    for (const s of [175, 1240, 1830]) {
      const w = foot(s, 1) + 13,
        v = foot(s, -1) + 13,
        h = min(high(s, 1), high(s, -1)) * 0.6,
        at = (o, y, ds = 0) => {
          const p = c.at(s, o)
          return [p.x + sin(p.a) * ds, c.at(s).y + y, p.z - cos(p.a) * ds]
        },
        N = 18
      for (const ds of [-1.1, 1.1])
        for (const up of [0, 1.3])
          for (let i = 0; i < N; i++) {
            const f = (k) => {
              const u = k / N,
                o = lerp(-v, w, u)
              return at(o, h - 5.5 * sin(u * PI) + up, ds)
            }
            bar(steel, f(i), f(i + 1), up ? 0.05 : 0.1, iron)
            if (up) bar(steel, f(i), ((p) => [p[0], p[1] - 1.3, p[2]])(f(i)), 0.035, iron)
          }
      for (let i = 1; i < N; i++) {
        const u = i / N,
          o = lerp(-v, w, u),
          y = h - 5.5 * sin(u * PI)
        bar(steel, at(o, y, -1.1), at(o, y, 1.1), 0.16, iron)
        if (i % 3 === 0) tips.push([...at(o, y + 1.4, i % 2 ? 1.1 : -1.1), 1.1, 1, 0.7, 0.32])
      }
    }
    for (const { p } of rays) ground.lamp(p.x, p.z, 6.2, 2)
    // In the narrows lamps hang on the walls
    for (let s = n0, q = 1; s < n1; s += 17, q = -q) {
      const p = c.at(s, q * (foot(s, q) - 0.4))
      tips.push([p.x, p.y + 5.2, p.z, 1.5, 0.35, 0.8, 1])
      ground.lamp(p.x, p.z, 14)
    }
    const blocks = new Skin()
    boulders(
      blocks,
      ground,
      rnd,
      strew(c, rnd, 460, 4.5, (x, z, r) => {
        const p = c.project(x, z)
        return abs(p.side) < foot(p.s, Math.sign(p.side)) - r * 0.4 && abs(p.side) > 14 + r * 1.6
      }),
      (p, m, b) => day(m, 1, 0.95 + b * 0.3)
    )
    const metal = plain(steel, 'steel')
    metal.userData.raw = true
    scene.add(
      ground.mesh,
      rock,
      tower,
      blocks.mesh(stone(c, { tilt }), 'rock'),
      metal,
      star(sun),
      bulbs(tips),
      ...rays.map(({ p, l }) =>
        beam(
          [p.x + sun[0] * (l + 16), p.y + sun[1] * (l + 16), p.z + sun[2] * (l + 16)],
          [p.x, p.y - 0.3, p.z],
          3.6,
          4.6,
          [0.36, 0.27, 0.15]
        )
      )
    )
    return {
      ground,
      day: [1.14, 1.02, 0.86],
      dark: [0.048, 0.086, 0.185],
      sun,
      glow: [0.35, 0.8, 1.0],
      beam: 1.3,
      bend: 1 / 5200,
    }
  },

  // Iocaste: a crest of ice at sunrise. The light is so low that only the crests catch it; between them it stays blue-black.
  blade(scene, c, time) {
    const sun = unit([-0.8, 0.36, 0.3]),
      rnd = random(50),
      dark = [0.01, 0.03, 0.08],
      day = daylight(sun, [1.0, 0.97, 0.9], 2.5, dark),
      tilt = [(sun[0] / sun[1]) * 0.4, (sun[2] / sun[1]) * 0.4],
      L = c.len
    // Blue ice shows where the ground is steep, frost lies where it is flat. Far down there is no light left
    const lit = (p, n, open = 1, k = 1) => {
      const s = smooth(0.93, 0.55, n[1]),
        v = smooth(-88, -12, p[1])
      return day(n, open * v, k).map((x, i) => x * lerp(1, [0.46, 0.7, 0.92][i], s) * (0.12 + 0.88 * v))
    }
    // The ground falls away at the edge of the road: distance to the road, on the same grid as the ground
    const N = 190,
      g = 900 / (N - 1),
      x0 = c.center.x - 450,
      z0 = c.center.z - 450,
      near = reach(c, x0, z0, N, g),
      home = (x, z) => smooth(62, 95, hypot(x, z)),
      fall = (x, z) =>
        smooth(9.5, 40, near[Math.round((z - z0) / g) * N + Math.round((x - x0) / g)]) * home(x, z)
    const ground = land(c, {
      sun,
      sharp: 14,
      n: N,
      cut: (x, z) => {
        const f = fall(x, z)
        return 88 * f * (1 + 0.14 * noise(x * 0.03, z * 0.03)) + 4 * smooth(0, 0.05, f)
      },
      material: stone(c, { tilt }),
      paint: (x, y, z, n) =>
        lit(
          [x, y, z],
          n,
          1,
          0.92 + 0.3 * fbm(x * 0.03, z * 0.03) + 0.12 * noise(y * 0.4 + 2 * noise(x * 0.03, z * 0.03), 3)
        ),
      rise: (x, z, d) => {
        const out = smooth(170, 260, hypot(x - 215, z + 55)),
          r = 1 - min(1, abs(noise(x * 0.01 + 4, z * 0.01)) * 3.4) // other ridges stand far out, sharp as this one
        return (
          smooth(40, 88, d) *
          (12 * fbm(x * 0.03, z * 0.03) + out * (20 + 88 * r * r + 16 * noise(x * 0.05, z * 0.05)))
        )
      },
    })
    const ice = new Skin(),
      shade = (p, n) => lit(p, [n[0], n[1] * 0.55, n[2]], 1, strata(p[1] * 0.6, p[0] + p[2]) * 0.95 + 0.08)
    // The faces of the ridge, straight down from the edge of the road
    const prof = [
        [-0.95, -0.06],
        [1.7, -0.16],
        [1.95, -0.6],
        [2.2, -3],
        [2.8, -9],
        [4.2, -20],
        [7, -38],
        [12, -60],
      ],
      n = Math.round(L / 4.5),
      faces = new Skin(),
      gone = (s) => 1 - home(c.at(s).x, c.at(s).z)
    for (const q of [-1, 1])
      faces.sheet(
        n + 1,
        prof.length,
        (i, j) => {
          const s = ((i % n) / n) * L,
            [a, b] = prof[j],
            e = gone(s),
            w = j > 2 ? 0.7 * noise(s * 0.16 + j * 2, q * 5 + j) + 0.25 * noise(s * 0.6, j * 3 + q) : 0,
            p = c.at(
              s,
              q * (c.road.limit(s, q) + (j < 2 ? a : max(1.75, a + w * (j > 5 ? 3 : 1)) * (1 - e) + 1.7 * e))
            )
          return [p.x, p.y + b * (1 - e) - e * 0.5, p.z, s / 14, b / 9]
        },
        shade,
        {
          out: (p) => {
            const v = c.project(p[0], p[2]),
              o = c.at(v.s, 0)
            return [o.x, p[1] - 2, o.z]
          },
        }
      )
    // The gate: two needles lean together over the road, Jupiter stands between them
    const gate = c.data.needles,
      sunk = (x, z, y) => y - ground.height(x, z) + 2
    for (const q of [-1, 1]) {
      const p = c.at(gate, q * 32),
        d = sunk(p.x, p.z, p.y)
      fin(ice, [p.x, p.y - d, p.z], p.a, 25, 13, 86 + d - q * 7, (-q * 27) / (86 + d), 5 + q, shade, 31)
    }
    const horn = c.data.horn,
      hy = ground.height(horn[0], horn[1])
    fin(ice, [horn[0], hy - 6, horn[1]], 1.2, 120, 62, 270, -0.1, 3.3, shade, 41)
    // Smaller needles come up out of the depth beside the road, now left, now right
    for (let s = 150, q = 1; s < L - 90; s += 26 + rnd() * 30) {
      q = rnd() < 0.7 ? -q : q
      if (c.jumps.some((j) => s > j.s - 24 && s < j.s + 150)) continue
      const h = 3 + rnd() ** 1.6 * 13,
        p = c.at(s, q * (18.5 + h * 0.25 + rnd() * 3)),
        d = sunk(p.x, p.z, p.y)
      fin(
        ice,
        [p.x, p.y - d, p.z],
        p.a + (rnd() - 0.5) * 0.5,
        5 + h * 0.4,
        2.4 + h * 0.1,
        h + d,
        q * 0.03,
        rnd() * 50,
        shade,
        15
      )
    }
    // A wire on thin posts is all there is between the kart and the depth
    const steel = new Skin(),
      tips = [],
      iron = (n) => [0.42, 0.45, 0.5].map((x, i) => x * (0.25 + 1.3 * max(0, dot(n, sun))) + dark[i]),
      post = (s, q, y) => {
        const p = c.at(s, q * (c.road.limit(s, q) + 1.65))
        return [p.x, p.y + y, p.z]
      }
    for (const q of [-1, 1])
      for (let s = 78, k = 0; s < L - 72; s += 9, k++) {
        bar(steel, post(s, q, -1), post(s, q, 1.15), 0.06, iron)
        if (s + 9 < L - 72)
          for (const y of [0.6, 1.05]) bar(steel, post(s, q, y), post(s + 9, q, y), 0.028, iron)
        if (k % 4 === (q > 0 ? 0 : 2)) tips.push([...post(s, q, 1.3), 0.7, 0.7, 0.87, 1])
      }
    const metal = plain(steel, 'steel')
    metal.userData.raw = true
    const cliff = () =>
        stone(c, {
          tilt: [tilt[0] * 0.6, tilt[1] * 0.6],
          options: { side: T.DoubleSide, map: surface(c.id, 'cliff') },
        }),
      rock = ice.mesh(cliff(), 'blades'),
      face = faces.mesh(cliff(), 'faces')
    rock.userData.own = face.userData.own = true
    scene.add(ground.mesh, face, rock, metal, star(sun), bulbs(tips))
    return {
      ground,
      day: [1.1, 1.08, 1.02],
      dark: [0.04, 0.07, 0.13],
      sun,
      rim: [1.4, 1.3, 1.1, 0.2],
      from: sun,
      beam: 1.4,
      bend: 1 / 4200,
    }
  },

  // Carme: a quarry cut in steps, with a dark lake at the bottom. Sunlight on the west and north faces, work lamps everywhere else.
  mine(scene, c, time) {
    const [X, Z, W, D, ly] = c.data.quarry,
      L = c.len,
      sun = unit([0.6, 0.44, 0.46]),
      rnd = random(85),
      dark = [0.03, 0.034, 0.03],
      day = daylight(sun, [1.05, 0.98, 0.82], 1.55, dark),
      tilt = [(sun[0] / sun[1]) * 0.4, (sun[2] / sun[1]) * 0.4]
    // Work lamps on masts, left and right in turn. They light the rock around them too
    const lamps = [],
      steel = new Skin(),
      tips = [],
      iron = (n) => [0.26, 0.25, 0.22].map((x, i) => x * (0.3 + 1.1 * max(0, dot(n, sun))) + dark[i])
    for (let s = 16, q = 1; s < L - 20; s += 43, q = -q) {
      const p = c.at(s, q * 13.4),
        e = c.at(s, q * 12.9),
        h = 9.5
      bar(steel, [p.x, p.y - 2, p.z], [p.x, p.y + h, p.z], 0.15, iron)
      for (const w of [-1, 1]) {
        const a = c.at(s + w * 1.1, q * 12.9),
          l = [a.x, p.y + h - 0.1, a.z]
        bar(steel, [p.x, p.y + h, p.z], l, 0.07, iron)
        tips.push([...l, 2.0, 1, 0.66, 0.3])
      }
      lamps.push([e.x, p.y + h - 1, e.z, c.at(s, q * 5)])
    }
    const warm = (p) => {
      let g = 0
      for (const l of lamps) {
        const a = p[0] - l[0],
          b = p[2] - l[2],
          d = a * a + b * b
        if (d < 1500) {
          const e = d + (p[1] - l[1]) ** 2
          g += 34 / (e + 46)
        }
      }
      return min(1.1, g)
    }
    // Rust-brown rock in lighter and darker beds. Copper-green water stains run down the faces in narrow streaks
    const seam = (x, y, z) => {
      const h = y + 1.1 * noise(x * 0.03, z * 0.03),
        b = 0.5 + 0.5 * noise(h * 0.55, 9.1),
        d = smooth(0.15, 0.5, noise(h * 0.23, 4.5)),
        l = x + z * 1.3,
        g =
          0.85 *
          smooth(0.3, 0.55, noise(l * 0.17, y * 0.02 + 3) + 0.25 * noise(l * 0.6, 1)) *
          smooth(-0.15, 0.25, noise(x * 0.017 + 3, z * 0.017)) *
          (0.45 + 0.55 * smooth(-0.2, 0.3, noise(l * 0.05, y * 0.16)))
      const o = lerp(0.62 + 0.75 * b, 0.36, d)
      return [lerp(1.06 * o, 0.16, g), lerp(0.74 * o, 0.74, g), lerp(0.56 * o, 0.66, g)]
    }
    const lit = (p, n, open, k = 1) => {
      const g = warm(p),
        s = n[1] > 0.8 ? [0.74, 0.55, 0.43] : seam(...p)
      return day(n, open, k).map((x, i) => (x + [1, 0.64, 0.33][i] * g * 2.5) * s[i])
    }
    // Where a point lies: distance to the road, how far inside the lower road, how far outside the upper one
    const N = 200,
      span = 940,
      g = span / (N - 1),
      x0 = c.center.x - span / 2,
      z0 = c.center.z - span / 2,
      near = reach(c, x0, z0, N, g),
      far = (x, z) => near[Math.round((z - z0) / g) * N + Math.round((x - x0) / g)]
    const inner = (x, z) => max(abs(x - X) - W, abs(z - Z) - D),
      outer = (x, z) => max(-95 - x, x - 334, -235 - z, z - (x > 36 ? 180 : 268)),
      block = (x, z) => x > 4 && x < 90 && z > 104 && z < 185
    const ground = land(c, {
      sun,
      sharp: 11,
      span,
      n: N,
      material: stone(c, { tilt }),
      paint: (x, y, z, n) => lit([x, y, z], n, 1, 0.92 + 0.26 * fbm(x * 0.03, z * 0.03)),
      cover: (x, y, z) => smooth(13, 27, y),
      cut: (x, z) => {
        const d = far(x, z),
          low = 9 * smooth(13.5, 20, d)
        if (block(x, z)) return lerp(low, c.ground(x, z) - 37, smooth(22, 29, d))
        if (outer(x, z) > 0) return lerp(low, -31 - 7 * fbm(x * 0.02, z * 0.02), smooth(38, 47, d))
        return low
      },
    })
    // Terraces: along the road from s0 to s1 on side q, `wide` across, rising (or falling) by up(s) in n steps with a sharp edge each
    const walls = new Skin(),
      terrace = (s0, s1, q, n, wide, up, back) => {
        const M = Math.round((s1 - s0) / 3.4) + 1,
          P = [[12.2, 0]]
        for (let k = 0; k < n; k++)
          P.push(
            [k, 0, 0],
            [k, 0, 0.0],
            [k, 0.08, 0.05],
            [k, 0.9, 0.55],
            [k, 1, 0.8],
            [k, 1, 0.8],
            [k, 1, 1.7]
          )
        P.push([n, 1, 0])
        if (back) P.push([n, 2, 1])
        const at = (i, j) => {
          const s = lerp(s0, s1, i / (M - 1)),
            e = smooth(s0 - 1, s0 + 22, s) * smooth(s1 + 1, s1 - 22, s),
            b = c.at(s, q * 12.2).y - 0.45,
            w = wide(s),
            h = up(s, b) * e
          let o = 12.2,
            y = 0
          if (j) {
            const [k, m, a] = P[j],
              b = floor((s + k * 3.1) / 6.8),
              r = sin(b * 12.9 + k * 78.2 + q) * 4375.5,
              v = r - floor(r)
            o =
              15.4 +
              (w - 15.4) * (k < n ? k / max(1, n - 1) : 1) +
              (k < n ? 0 : 3) +
              a +
              (m < 2 && k < n ? 1.1 * noise(s * 0.05, k * 5 + q) + 1.5 * (v - 0.4) : 0)
            y = h * (k < n ? (k + min(m, 1)) / n : 1) - (m === 2 ? 26 : 0)
            if (k < n && m > 0.5)
              y += 0.5 * noise(b * 3.3, k * 7) - (m === 1 && a < 1 ? max(0, 0.9 * noise(s * 1.7, k * 3)) : 0)
          }
          const p = c.at(s, q * max(o, 12.2))
          return [p.x, b + y - (1 - e) * (j ? 7 : 0), p.z, 0, 0]
        }
        walls.sheet(
          M,
          P.length,
          at,
          (p, n, i, j) => {
            const v = j ? P[j][1] : 0,
              m = v === 1 && P[j][2] < 1 ? 2.5 : v === 0 ? 0.28 : 1
            return lit(p, n, 0.1 + 0.9 * smooth(9, 24, p[1]), m * (1 + 0.25 * noise(p[0] * 0.2, p[2] * 0.2)))
          },
          { out: (p) => [p[0], p[1] - 20, p[2]] }
        )
      }
    const reachTo = (q, w) => (s, b) => c.at(s, q * w).y - b
    terrace(-185, 612, -1, 7, () => 72, reachTo(-1, 74)) // from the lower road up to the upper one
    terrace(
      -66,
      640,
      1,
      2,
      () => 24,
      (s, b) => ly + 0.4 - b
    ) // from the lower road down to the lake
    terrace(
      735,
      2262,
      1,
      5,
      () => 46,
      () => 31,
      1
    ) // above the upper road
    terrace(
      646,
      760,
      1,
      4,
      () => 27,
      () => 29,
      1
    )
    terrace(
      L - 232,
      L - 78,
      1,
      4,
      () => 26,
      (s, b) => max(0, 37 - b),
      1
    ) // the block between hairpin and plunge
    // The lake: dark and clear like glass, paler green-blue on its shelf, a black edge. Terraces, island and lamps stand in it upside down
    const lake = new Skin(),
      R = 142
    lake.sheet(
      20,
      73,
      (i, j) => {
        const a = ((j % 72) / 72) * TAU,
          r = (R * i) / 19
        return [X + cos(a) * r, ly, Z + sin(a) * r, (cos(a) * r) / 16, (sin(a) * r) / 16]
      },
      (p) => {
        const v = inner(p[0], p[2]) + 22,
          w = noise(p[0] * 0.045, p[2] * 0.045),
          e = smooth(-40, -8, v) * smooth(-1, -6, v),
          k = smooth(0.07, 0.0, abs(noise(p[0] * 0.05 + 9, p[2] * 0.05)))
        return [
          0.003 + 0.018 * e + 0.02 * k,
          (0.03 + 0.135 * e + 0.05 * k) * (1 + 0.3 * w),
          (0.04 + 0.14 * e + 0.05 * k) * (1 + 0.3 * w),
        ]
      },
      { wrap: true, out: (p) => [p[0], p[1] - 9, p[2]] }
    )
    const water = plain(lake, 'lake')
    water.userData.raw = true
    Object.assign(water.material, { transparent: true, opacity: 0.58, depthWrite: false })
    water.renderOrder = 1
    {
      const ix = ground.mesh.geometry.index.array,
        p = ground.mesh.geometry.attributes.position,
        wet = (k) => inner(p.getX(k), p.getZ(k)) < -19 && far(p.getX(k), p.getZ(k)) > 18,
        keep = []
      for (let k = 0; k < ix.length; k += 3)
        if (!(wet(ix[k]) && wet(ix[k + 1]) && wet(ix[k + 2]))) keep.push(ix[k], ix[k + 1], ix[k + 2])
      ground.mesh.geometry.setIndex(keep)
    }
    for (const l of lamps) ground.lamp(l[3].x, l[3].z, 21)
    // An island of rock was left standing in the lake
    const col = new Skin(),
      lev = [
        [1.5, -0.02],
        [1.3, 0.05],
        [1.0, 0.06],
        [0.94, 0.27],
        [1.0, 0.29],
        [0.8, 0.31],
        [0.77, 0.52],
        [0.82, 0.54],
        [0.62, 0.56],
        [0.58, 0.77],
        [0.62, 0.79],
        [0.4, 0.81],
        [0.35, 0.97],
        [0.3, 1],
        [0.01, 1.01],
      ]
    col.sheet(
      lev.length,
      33,
      (i, j) => {
        const a = ((j % 32) / 32) * TAU,
          [r, h] = lev[i],
          k =
            30 *
            r *
            (1 + 0.24 * noise(cos(a) * 2 + 5, sin(a) * 2) + 0.1 * noise(cos(a) * 7, sin(a) * 7 + (i >> 2)))
        return [X + 18 + cos(a) * k, ly + h * 82, Z + sin(a) * k, 0, 0]
      },
      (p, n) => lit(p, n, 1),
      { wrap: true, out: () => [X + 18, ly + 30, Z] }
    )
    for (let i = 0; i < 26; i++) {
      const f = i / 25,
        a = f * TAU * 2.2,
        r = 30 * lerp(0.55, 1.15, f) + 1.5
      tips.push([X + 18 + cos(a) * r, ly + lerp(72, 8, f), Z + sin(a) * r, 1.4, 1, 0.62, 0.24])
    }
    // Conveyors on trestles cross right over the road, with lamps under the belt
    for (const [S, lean] of [
      [70, -0.14],
      [1490, -0.1],
    ]) {
      const Y = c.at(S, 0).y,
        at = (o, up, w) => {
          const p = c.at(S + w, o)
          return [p.x, Y + 15.5 + o * lean + up, p.z]
        }
      let last
      for (let o = -60; o <= 66; o += 6) {
        const now = [at(o, 0, -1.6), at(o, 0, 1.6), at(o, 2.8, -1.6), at(o, 2.8, 1.6)]
        if (last) {
          for (let k = 0; k < 4; k++) bar(steel, last[k], now[k], 0.17, iron)
          for (const [a, b] of [
            [0, 2],
            [1, 3],
            [0, 1],
          ])
            bar(steel, last[a], now[b], 0.1, iron)
        }
        last = now
        if ((o + 60) % 12 === 0) tips.push([...at(o, -0.8, 0), 1.8, 1, 0.66, 0.3])
      }
      for (const o of [-44, -14.6, 14.6, 44])
        for (const w of [-1, 1]) {
          const g = c.at(S + w * 4, o)
          bar(steel, [g.x, Y + (o > 20 ? -30 : -4), g.z], at(o, 0, w * 1.6), 0.24, iron)
        }
    }
    // Rubble at the foot of every wall beside the road
    const rubble = new Skin(),
      heap = []
    for (let s = 6; s < L - 6; s += 1.9 + rnd() * 3.4)
      for (const q of [-1, 1]) {
        if (rnd() < 0.35) continue
        const r = 0.25 + rnd() ** 4 * 1.3,
          p = c.at(s, q * (13.7 + r * 1.5 + rnd() * 1.2))
        heap.push([p.x, p.z, r])
      }
    boulders(rubble, ground, rnd, heap, (p, n, b) => lit(p, n, 0.1 + 0.9 * smooth(9, 24, p[1]), 1 + b * 0.3))
    const metal = plain(steel, 'steel')
    metal.userData.raw = true
    const cliff = () => hewn(c, { size: 5, drill: 1, tint: [1.5, 1.25, 1.08] })
    const wall = walls.mesh(cliff(), 'walls'),
      pillar = col.mesh(cliff(), 'pillar')
    wall.userData.own = pillar.userData.own = true
    const below = [wall, pillar].map((m) => {
        const q = m.clone()
        q.name = 'mirrored'
        q.matrix.makeScale(1, -1, 1).setPosition(0, 2 * ly, 0)
        return q
      }),
      low = bulbs(tips.filter((l) => inner(l[0], l[2]) < 95).map((l) => [l[0], 2 * ly - l[1], ...l.slice(2)]))
    scene.add(
      ground.mesh,
      rubble.mesh(hewn(c, { size: 1.6, tint: [1.4, 1.2, 1.05] }), 'rock'),
      ...below,
      low,
      water,
      wall,
      pillar,
      metal,
      star(sun),
      bulbs(tips)
    )
    return {
      ground,
      day: [1.04, 1.1, 0.98],
      dark: [0.055, 0.06, 0.052],
      sun,
      glow: [3.2, 1.85, 0.8],
      beam: 1.6,
      bend: 1 / 4200,
    }
  },

  // Carpo: dark blue rock on a long slope in raking sunlight, ivory rubble in streaks down the hill. The boulder that made the groove rests by the start.
  slope(scene, c, time) {
    const sun = unit([-0.5, 0.34, 0.55]),
      rnd = random(24),
      dark = [0.012, 0.03, 0.085],
      day = daylight(sun, [1.16, 1.0, 0.76], 2.2, dark),
      tilt = [(sun[0] / sun[1]) * 0.45, (sun[2] / sun[1]) * 0.45],
      track = c.data.rolled
    // Pale rubble has slid down the hill in long streaks
    const lit = (p, n, open = 1, k = 1) => {
      const s =
        smooth(
          0.05,
          0.5,
          noise(p[2] * 0.055 + 0.6 * noise(p[0] * 0.012, p[2] * 0.02), p[0] * 0.006 + 4) +
            0.35 * noise(p[2] * 0.21, p[0] * 0.015)
        ) * smooth(0.62, 0.85, n[1])
      return day(n, open, k).map((x, i) => x * lerp([0.52, 0.68, 0.98][i], [2.05, 1.66, 1.1][i], s))
    }
    // Down the slope from the course the ground falls away, up the slope it climbs on to a crest
    const ground = land(c, {
      sun,
      sharp: 13,
      span: 940,
      n: 196,
      material: stone(c, { tilt }),
      paint: (x, y, z, n) =>
        lit(
          [x, y, z],
          n,
          1,
          (0.92 + 0.26 * fbm(x * 0.03, z * 0.03)) *
            (1 - 0.35 * exp(-(((z - track(x)) / 9) ** 2)) * smooth(-40, -20, x))
        ),
      rise: (x, z, d) => {
        const up = max(0, x - 345),
          down = max(0, -15 - x),
          k = x * 0.055 + z * 0.018 + 1.1 * noise(x * 0.012, z * 0.012),
          f = k - floor(k) // long steps of rock run along the hill
        return (
          (up * 0.3 -
            min(70, up * up * 0.0011) -
            down * 0.34 +
            4.5 * (smooth(0.72, 0.98, f) - f) * smooth(25, 45, d) +
            7 * fbm(x * 0.012 + 2, z * 0.012) +
            2.2 * fbm(x * 0.05, z * 0.05)) *
          (1 - 0.8 * exp(-(((z - track(x)) / 16) ** 2)))
        )
      },
    })
    // The boulder, half sunk at the end of its groove
    const big = new Skin(),
      bx = -43,
      bz = track(-43),
      by = ground.height(bx, bz)
    body(big, [bx, by + 13, bz], [20, 18, 19], {
      seed: 7.3,
      rough: 0.3,
      U: 34,
      V: 46,
      shade: (p, n, b) => lit(p, n, 0.35 + 0.65 * smooth(-1, 7, p[1] - by), 1 + b * 0.25),
    })
    ground.stamp(bx, bz, 19, 30)
    // Broken blocks of rock stick out of the hill, in groups
    const tors = new Skin(),
      shade = (p, n) => lit(p, [n[0], min(n[1], 0.6), n[2]], 1, 1.25 * strata(p[1] * 0.8, p[0] + p[2]))
    for (let k = 0, s = 120; s < c.len - 60; s += 34 + rnd() * 34, k++) {
      const q = rnd() < 0.55 ? 1 : -1,
        h = 7 + rnd() ** 1.8 * 24,
        o = 17 + h * 0.45 + rnd() * 16,
        p = c.at(s, q * o)
      if (ground.clear(p.x, p.z) < 15 + h * 0.32 || abs(p.z - track(p.x)) < 17 + h * 0.4) continue
      for (let i = 0; i < 3; i++) {
        const g = h * (i ? 0.35 + rnd() * 0.3 : 0.8),
          x = p.x + (i ? (rnd() - 0.5) * h * 1.6 : 0),
          z = p.z + (i ? (rnd() - 0.5) * h * 1.6 : 0)
        if (ground.clear(x, z) < 14.5 + g * 0.75) continue
        block(tors, [x, ground.height(x, z) + g * 0.12, z], [g * 0.75, g * 0.7, g * 0.62], rnd, shade, {
          lean: 0.35,
        })
        ground.stamp(x, z, g * 0.6, g * 0.7)
      }
    }
    // Nets on posts hold loose rock back above the road
    const steel = new Skin(),
      tips = [],
      iron = (n) => [0.36, 0.36, 0.32].map((x, i) => x * (0.25 + 1.3 * max(0, dot(n, sun))) + dark[i])
    for (const [s0, s1, q] of [
      [395, 520, -1],
      [690, 880, 1],
      [1140, 1600, -1],
    ]) {
      let last
      for (let s = s0; s <= s1; s += 9) {
        const p = c.at(s, q * 14.2),
          r = 0.42 * q,
          foot = [p.x, p.y - 1.2, p.z],
          top = [p.x - cos(p.a) * q * 1.3, p.y + 4.6, p.z - sin(p.a) * q * 1.3]
        if (c.jumps.some((j) => abs(s - j.s) < 26) || abs(p.z - track(p.x)) < 17) {
          last = null
          continue
        }
        bar(steel, foot, top, 0.11, iron)
        if (last) {
          for (const f of [0.35, 0.6, 0.85, 1])
            bar(
              steel,
              last[0].map((x, i) => lerp(x, last[1][i], f)),
              foot.map((x, i) => lerp(x, top[i], f)),
              0.03,
              iron
            )
          bar(steel, last[0], top, 0.022, iron)
          bar(steel, last[1], foot, 0.022, iron)
        }
        last = [foot, top]
        if ((s - s0) % 27 === 0) tips.push([top[0], top[1] + 0.2, top[2], 1, 1, 0.8, 0.5])
      }
    }
    const blocks = new Skin(),
      spots = strew(c, rnd, 360, 4)
    for (let k = 0; k < 110; k++) {
      const x = -30 + rnd() * 420
      spots.push([x, track(x) + (rnd() < 0.5 ? -1 : 1) * (11 + rnd() * 9), 0.4 + rnd() ** 2.5 * 2.6])
    }
    boulders(blocks, ground, rnd, spots, (p, n, b) => lit(p, n, 1, 0.95 + b * 0.3))
    // Half way: a slab of the crest has slid down and lies across the road on two blocks
    {
      const S = 765,
        m = c.at(S),
        q = (o, y, ds = 0) => {
          const p = c.at(S + ds, o)
          return [p.x, m.y + y, p.z]
        },
        flat = [
          [[0, 1, 0], 1],
          [[0, -1, 0], 1],
          ...Array.from({ length: 8 }, (_, i) => {
            const a = ((i + rnd() * 0.6) / 8) * TAU
            return [unit([cos(a), (rnd() - 0.5) * 0.6, sin(a)]), 0.8 + 0.2 * rnd()]
          }),
        ]
      block(tors, q(3, 18.6), [37, 3.9, 15], rnd, shade, {
        planes: flat,
        lean: -0.12,
        yaw: 0.16,
        U: 19,
        V: 41,
      })
      for (const o of [-26, 27]) {
        const p = q(o, 0)
        block(tors, [p[0], p[1] + 4, p[2]], [11, o < 0 ? 13 : 17, 14], rnd, shade, { U: 14, V: 25 })
        ground.stamp(p[0], p[2], 13, 16)
      }
      ground.stamp(m.x, m.z, 22, 26)
      for (const o of [-7, 0, 7]) tips.push([...q(o, 14.0 + o * 0.12), 1.4, 1, 0.82, 0.52])
      ground.lamp(m.x, m.z, 17)
    }
    // A gallery over the last descent keeps falling rock off the road: posts, beams, and a roof of plates with gaps
    const old = (n) => iron(n).map((x, i) => x * [0.44, 0.36, 0.31][i]),
      roof = new Skin(),
      R0 = c.len - 430,
      at = (s, o, y) => {
        const p = c.at(s, o),
          m = c.at(s)
        return [p.x, m.y + y, p.z]
      }
    for (let k = 0; k <= 14; k++) {
      const s = R0 + k * 9
      for (const o of [-15.4, 15.4]) bar(steel, at(s, o, -3), at(s, o, 12.8), 0.42, old)
      bar(steel, at(s, -17, 13), at(s, 17, 13), 0.4, old)
      bar(steel, at(s, -15.4, 8.8), at(s, -11, 12.7), 0.2, old)
      bar(steel, at(s, 15.4, 8.8), at(s, 11, 12.7), 0.2, old)
      if (k < 14) {
        for (const o of [-15.4, 0, 15.4]) bar(steel, at(s, o, 13.3), at(s + 9, o, 13.3), 0.22, old)
        for (let j = 0; j < 5; j++) {
          if ((k * 3 + j * 5) % 7 === 0) continue
          const o = -16.6 + j * 6.8,
            dent = noise(k * 1.7, j * 2.3) * 0.5
          roof.sheet(
            2,
            2,
            (a, b) => [...at(s + 0.6 + a * 7.8, o + b * 6.3, 13.7 + dent * (a + b - 1)), 0, 0],
            (p, n) => old(n).map((x) => x * 0.8),
            { out: (p) => [p[0], p[1] - 9, p[2]] }
          )
        }
        tips.push([...at(s + 4.5, k % 2 ? -9 : 9, 12.5), 1.5, 1, 0.82, 0.52])
        ground.lamp(...((p) => [p[0], p[2]])(at(s + 4.5, k % 2 ? -6 : 6, 0)), 13)
      }
    }
    const lid = plain(roof, 'roof', true)
    lid.userData.raw = true
    const metal = plain(steel, 'steel')
    metal.userData.raw = true
    const rock = tors.mesh(hewn(c, { size: 5, tint: [0.92, 1.02, 1.22] }), 'tors'),
      ball = big.mesh(stone(c, { tilt: [tilt[0] * 0.7, tilt[1] * 0.7] }), 'boulder')
    rock.userData.own = ball.userData.own = true
    scene.add(
      ground.mesh,
      lid,
      rock,
      ball,
      blocks.mesh(stone(c, { tilt }), 'rock'),
      metal,
      star(sun),
      bulbs(tips)
    )
    return {
      ground,
      day: [1.16, 1.04, 0.84],
      dark: [0.036, 0.058, 0.12],
      sun,
      rim: [1.2, 1.05, 0.75, 0.16],
      from: sun,
      glow: [1.0, 0.82, 0.52],
      beam: 1.3,
      bend: 1 / 3600,
    }
  },

  // Thyone: slabs of dark crust over nothing, champagne light from a low sun. The other half of the moon hangs ahead, in pieces.
  broken(scene, c, time) {
    const sun = unit([0.62, 0.38, 0.42]),
      rnd = random(45),
      dark = [0.016, 0.034, 0.058],
      sunlit = daylight(sun, [1.12, 1.0, 0.84], 2.4, dark),
      to = unit(c.data.aim),
      day = (n, o, k = 1) => {
        const j = 0.3 * max(0, 0.25 + dot(n, to)) + 0.1 * max(0, -dot(n, to))
        return sunlit(n, o, k).map((x, i) => x + [1, 0.8, 0.6][i] * j * k)
      },
      tilt = [(sun[0] / sun[1]) * 0.35, (sun[2] / sun[1]) * 0.35],
      cracks = c.data.cracks
    // Dark crust outside; where it broke, pale mineral shows in layers. Below there is no light
    const fade = (y) => 0.1 + 0.9 * smooth(-62, -8, y),
      crust = (p, n, k = 1) => day(n, 1, k * fade(p[1])).map((x, i) => x * [0.98, 0.94, 0.92][i]),
      inside = (p, n, k = 1) => {
        const f = fade(p[1]),
          v = smooth(0.1, 0.0, abs(noise(p[1] * 0.1 + 3, (p[0] + p[2]) * 0.022)))
        return day(n, 1, k * f).map(
          (x, i) => x * [0.92, 1.86, 2.42][i] * (1 + 1.1 * v) + [0.012, 0.11, 0.19][i] * f
        )
      }
    const N = 206,
      span = 940,
      g = span / (N - 1),
      x0 = c.center.x - span / 2,
      z0 = c.center.z - span / 2,
      near = reach(c, x0, z0, N, g),
      far = (x, z) => near[Math.round((z - z0) / g) * N + Math.round((x - x0) / g)]
    const across = (x, z) => {
      let k = 0
      for (const [X, Z, a, w] of cracks) {
        const s = sin(a),
          q = -cos(a),
          d = abs((x - X) * s + (z - Z) * q + 5 * noise(x * 0.06, z * 0.06)),
          t = abs((x - X) * q - (z - Z) * s)
        if (t < 110) k = max(k, smooth(w + 1, w - 7, d))
      }
      return k
    }
    const ground = land(c, {
      sun,
      sharp: 13,
      span,
      n: N,
      material: hewn(c, { size: 6 }),
      paint: (x, y, z, n, d) => {
        const e = smooth(0.8, 0.62, n[1])
        const a = crust([x, y, z], n, 0.95 + 0.35 * fbm(x * 0.04, z * 0.04)),
          b = inside([x, y, z], n, 0.9 * strata(y * 0.9, x + z))
        return a.map((v, i) => lerp(v, b[i], e))
      },
      rise: (x, z, d) => 3.5 * fbm(x * 0.03, z * 0.03) + (noise(x * 0.02, z * 0.02) > 0.1 ? 2.5 : 0),
      cut: (x, z) => {
        const d = far(x, z),
          w = 31 + 15 * noise(x * 0.035 + 2, z * 0.035) + 4 * noise(x * 0.13, z * 0.13)
        return 78 * max(smooth(w, w + 7, d), across(x, z) * smooth(13.5, 21, d))
      },
    })
    // The slabs in the open: plates of crust that drift beside, below and high above the road
    const drift = new Skin(),
      shade = (p, n, k) =>
        n[1] > 0.75 ? crust(p, n, 1.05) : inside(p, n, 0.85 * strata(p[1] * 1.1, p[0] + p[2])),
      flat = () => [
        [[0, 1, 0], 0.9 + rnd() * 0.1],
        [[0, -1, 0], 1],
        ...Array.from({ length: 7 }, (_, i) => {
          const a = ((i + rnd() * 0.7) / 7) * TAU
          return [unit([cos(a), (rnd() - 0.5) * 0.7, sin(a)]), 0.62 + 0.38 * rnd()]
        }),
      ]
    for (let i = 0, k = 0; i < 400 && k < 46; i++) {
      const x = x0 + 40 + rnd() * (span - 80),
        z = z0 + 40 + rnd() * (span - 80),
        d = far(x, z),
        r = 8 + rnd() ** 2 * 34,
        y = -34 + rnd() ** 1.4 * 95
      if (d < r * 1.15 + (y > 30 ? -60 : 46) || hypot(x, z) < r + 30) continue
      block(drift, [x, y, z], [r, r * (0.16 + rnd() * 0.22), r * (0.6 + rnd() * 0.4)], rnd, shade, {
        planes: flat(),
        lean: (rnd() - 0.5) * 0.55,
        U: 13,
        V: 23,
      })
      k++
    }
    // Two of them hang right over the road
    for (const s of [560, 1290]) {
      const p = c.at(s, 0)
      block(drift, [p.x - 6, p.y + 31, p.z], [46, 10, 23], rnd, shade, {
        planes: flat(),
        lean: 0.16,
        yaw: 0.2,
        U: 19,
        V: 39,
      })
      ground.stamp(p.x - 6, p.z, 24, 30)
    }
    // The broken half: a ball cut by the planes between random points, its pieces pushed apart
    const moon = new Skin(),
      [mx, my, mz] = c.data.remains ?? [-190, 138, -640],
      R = 112,
      far_ = unit([0.8, 0.35, 0.5]),
      sites = Array.from({ length: 17 }, () =>
        unit([rnd() - 0.5, rnd() - 0.5, rnd() - 0.5]).map((x) => x * (0.25 + 0.6 * rnd()))
      ),
      skinOf = (p, n, k) => {
        const o = k < 0 ? [1.1, 1.02, 0.96] : [0.92, 1.86, 2.42],
          l = 1 + 0.35 * noise(p[0] * 0.05 + p[1] * 0.03, p[2] * 0.05 + p[1] * 0.04)
        return day(n, 1, l).map((x, i) => x * o[i])
      }
    sites.forEach((s, i) => {
      const away = 1.3 + 0.75 * max(0, dot(unit(s), far_)),
        m = s.map((x, o) => x * R * away)
      // Distances from the piece's own middle: to its neighbours' planes, and to the round outside
      const P = sites
        .filter((_, j) => j !== i)
        .map((q) => {
          const d = q.map((x, o) => x - s[o]),
            l = hypot(...d)
          return [d.map((x) => x / l), l / 2]
        })
      const N_ = [],
        K_ = [],
        U = 17,
        V = 29
      moon.sheet(
        U,
        V,
        (a, b) => {
          const t = (a / (U - 1)) * PI,
            f = ((b % (V - 1)) / (V - 1)) * TAU,
            q = [sin(t) * cos(f), cos(t), sin(t) * sin(f)],
            e = dot(q, s)
          let k = -e + Math.sqrt(max(0, e * e + 1 - dot(s, s))),
            w = -1
          P.forEach(([n, d], j) => {
            const v = dot(n, q)
            if (v > 0.01 && d / v < k) {
              k = d / v
              w = j
            }
          })
          N_[a * V + b] = w < 0 ? unit(s.map((x, o) => x + q[o] * k)) : P[w][0]
          K_[a * V + b] = w
          const o = q.map((x, o) => m[o] + x * k * R * 0.96)
          return [mx + o[0], my + o[1], mz + o[2], (o[0] + o[2]) / 40, o[1] / 40]
        },
        (p, n, a, b) => skinOf(p, N_[a * V + b], K_[a * V + b]),
        { wrap: true, out: () => [mx + m[0], my + m[1], mz + m[2]] }
      )
    })
    for (let i = 0; i < 34; i++) {
      const q = unit([rnd() - 0.5 + far_[0] * 0.8, rnd() - 0.5 + far_[1] * 0.5, rnd() - 0.5 + far_[2] * 0.8]),
        d = R * (1.5 + rnd() * 1.6),
        r = 3 + rnd() ** 2 * 15
      block(
        moon,
        [mx + q[0] * d, my + q[1] * d * 0.7, mz + q[2] * d * 0.6],
        [r, r * 0.8, r],
        rnd,
        (p, n) => skinOf(p, n, rnd() < 0.5 ? -1 : 1),
        { U: 7, V: 11 }
      )
    }
    // Loose stones along the road, rubble in the gaps, lamps on both edges of every gap
    const blocks = new Skin(),
      spots = strew(c, rnd, 300, 3.4)
    for (const [X, Z, a] of cracks)
      for (let i = 0; i < 26; i++) {
        const o = (rnd() < 0.5 ? -1 : 1) * (13 + rnd() * 13),
          d = (rnd() - 0.5) * 44
        spots.push([X + cos(a) * o + sin(a) * d, Z + sin(a) * o - cos(a) * d, 0.6 + rnd() ** 2 * 3])
      }
    boulders(
      blocks,
      ground,
      rnd,
      spots.filter(([x, z]) => far(x, z) < 30),
      (p, n, b) => crust(p, n, 1 + b * 0.3)
    )
    const steel = new Skin(),
      tips = [],
      iron = (n) => [0.36, 0.34, 0.32].map((x, i) => x * (0.25 + 1.3 * max(0, dot(n, sun))) + dark[i])
    for (const [X, Z, a, w] of cracks)
      for (const e of [-1, 1])
        for (const q of [-1, 1])
          for (const m of [0, 9, 18]) {
            const d = e * (w + 7 + m),
              p = c.project(X + sin(a) * d, Z - cos(a) * d),
              o = c.at(p.s, q * 12.4),
              h = m ? 1.4 : 5.2
            bar(steel, [o.x, o.y - 1.5, o.z], [o.x, o.y + h, o.z], m ? 0.08 : 0.15, iron)
            tips.push([o.x, o.y + h + 0.2, o.z, m ? 0.9 : 2, 1, 0.72, 0.4])
          }
    const metal = plain(steel, 'steel')
    metal.userData.raw = true
    const plates = drift.mesh(hewn(c, { size: 7 }), 'plates'),
      half = moon.mesh(hewn(c, { size: 22 }), 'moonlet')
    plates.userData.own = half.userData.own = true
    scene.add(
      ground.mesh,
      plates,
      half,
      blocks.mesh(stone(c, { tilt }), 'rock'),
      metal,
      star(sun),
      bulbs(tips),
      discs(
        Array.from({ length: 230 }, () => {
          const a = -0.32 + rnd() ** 1.5 * 2.7,
            h = 0.2 + 0.1 * sin(a * 1.4) + (rnd() - 0.5) * (rnd() - 0.5) * 0.34,
            k = 0.25 + rnd() ** 2 * 0.9
          return [[sin(a), h, -cos(a)], 0.05 + rnd() ** 5 * 0.36, 0.95 * k, 1.0 * k, 1.06 * k]
        })
      )
    )
    return {
      ground,
      day: [1.12, 1.04, 0.92],
      dark: [0.04, 0.056, 0.078],
      sun,
      rim: [1.5, 1.3, 1.0, 0.2],
      from: sun,
      glow: [1.2, 0.85, 0.45],
      beam: 1.4,
      bend: 1 / 4200,
    }
  },
}
