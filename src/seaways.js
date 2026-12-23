// THE TWO WAYS OF THEIR OWN IN THE OCEAN, what one sees of them. Rules: europa-book.js (EYE, SMOKERS), shelf.js (rush, VENTS).
//   the great eye   a wall of black lava inside the hairpin with one slit in it, and round the slit an iris of salts that hot water left there. Behind it the ice is torn, so the slit is lit from within:
//                   the brightest thing in the dark, dead ahead when one comes round the first bend. The water that is squeezed through it draws two eddies on its face
//   black smokers   two rows of chimneys, tall and crooked, embers in their mouths, and between them the floor with two slits that lift a kart
// Both leave the ridge at its right edge and come back to it: `cover` tells the ridge where its edge has to be open
//   new Seaways(ocean)   before the ridge     .cover(x,z)     .chimneys  for the smoke     .build(stone,warm)
import * as T from 'three'
import { clamp, lerp, random, PI, TAU } from './mesh.js'
import { sheet, shard, Pile, HEAD, ease } from './deep.js'
const LOW = [
  [0, 0],
  [1.6, 0],
  [2.3, 0.65],
  [3.1, 0.95],
  [4.2, 0.1],
  [6, -4],
  [9, -14],
  [15, -30],
  [27, -48],
  [45, -62],
] // beside where the wheels of a kart still reach: crust, then the drop
const low = (e) => {
  let i = 1
  while (i < LOW.length - 1 && LOW[i][0] < e) i++
  const [a, b] = LOW[i - 1],
    [A, B] = LOW[i]
  return lerp(b, B, clamp((e - a) / (A - a)))
}
const PUPIL = { a: 3.4, b: 5.6, y: 3, p: 2.4 } // the slit: half as wide, half as high, its middle above the way, how pointed. At the floor a kart and a half wide
export class Seaways {
  constructor(o) {
    this.o = o
    this.list = o.shelf.arms
    this.eye = this.list.find((r) => r.id === 'eye')
    this.vents = this.list.find((r) => r.id === 'smokers')
    this.chimneys = o.shelf.pipes
    const n = this.chimneys.length
    this.gate = n ? [n - 2, n - 1] : null
    // For the light that shows both from far away: where the slit is, and where the smokers stand
    if (this.eye) {
      const r = this.eye,
        u = ((r.d.wall[0] + r.d.wall[1]) / 2) * r.long,
        p = r.point(u, 0, {})
      this.lens = [p.x, r.top(u, 0) + PUPIL.y, p.z]
    }
    if (this.vents) {
      const r = this.vents,
        p = r.point(r.long * 0.45, 0, {})
      this.glow = [p.x, r.top(r.long * 0.45, 0) + 5, p.z]
    }
    // what hot water has left on the floor where their way begins, [x, y, z, how much, how wide]
    this.trail = this.vents
      ? [
          [2, 0.3, 2.5],
          [11, 0.46, 2.2],
          [21, 0.56, 1.8],
        ].map(([u, k, l]) => {
          const r = this.vents,
            p = r.point(u, 1.5, {})
          return [p.x, r.top(u, 0), p.z, k, l]
        })
      : []
  }
  // Is it over the ridge itself?
  over(x, z, more = 0) {
    const s = this.o.shelf.sea
    s.find(x, z)
    return s.u > 150 && s.u < s.long && Math.abs(s.q) < 12.6 + more
  }
  // How far inside one of the ways the point lies, m; below 0 beside it. y: how high the way is there
  cover(x, z) {
    let m = -99
    for (const r of this.list) {
      if (!r.inbox(x, z)) continue
      r.find(x, z)
      if (r.u < 2 || r.u > r.long - 2) continue
      const e = r.half(r.u) + 0.6 - Math.abs(r.q)
      if (e > m) {
        m = e
        this.y = r.top(r.u, clamp(r.q, -r.half(r.u), r.half(r.u)))
      }
    }
    return m
  }
  build(stone, warm) {
    const { o } = this,
      { add } = o,
      to = o.sea,
      p = {},
      rnd = random(31)
    // ---- the floors: the same black lava as the ridge, narrower
    const X = [45, 27, 15, 9, 6, 4.2, 3.1, 2.3, 1.6],
      side = X.length
    for (const r of this.list) {
      const n = Math.round(r.long / 2),
        cols = side * 2 + 3,
        eye = r === this.eye
      add(
        sheet(n + 1, cols, (i, j) => {
          const u = (i / n) * r.long,
            h = r.half(u),
            g = j < side ? -1 : j > cols - 1 - side ? 1 : 0,
            e = g < 0 ? X[j] : g ? X[cols - 1 - j] : 0,
            k = r.mix(r.K, u),
            q = g ? g * (h + e) : (j - side - 1) * (h + 0.8) * 0.5,
            most = q * k > 0 ? 0.72 / Math.max(1e-4, Math.abs(k)) : 99
          const wild =
            e > 0.5
              ? Math.min(1, e / 4) * (1.1 * Math.sin(u * 0.43 + e) + 0.7 * Math.sin(u * 1.13 + e * 2.1))
              : 0
          r.point(u, Math.sign(q) * Math.min(most, Math.abs(q) + 0.8 * Math.max(0, wild)), p)
          let y =
            r.top(u, clamp(q, -h, h)) +
            (g ? low(e) : 0) +
            0.5 * wild +
            0.05 -
            (this.over(p.x, p.z, 1.2) ? (g ? 1.9 : 0.14) : 0)
          // its rims never stand in the ridge's way, nor in that of the other one
          if (g)
            for (const t of [o.shelf.sea, ...this.list]) {
              if (t === r || !t.inbox(p.x, p.z)) continue
              t.find(p.x, p.z)
              if (t.u > (t === o.shelf.sea ? 150 : 0) && t.u < t.long && Math.abs(t.q) < t.half(t.u) + 3.4)
                y = Math.min(y, t.top(t.u, clamp(t.q, -t.half(t.u), t.half(t.u))) - 0.35)
            }
          const day = eye ? 0.1 + 1.25 * Math.exp(-(((u - r.long * 0.6) / 15) ** 2)) : 0.1,
            E = g
              ? 12.5 + Math.min(e - 1.6, 2.6) + Math.max(0, e - 4.2) * 0.6
              : (Math.abs(q) / (h + 1.6)) * 12.5
          return [
            p.x,
            y,
            p.z,
            r.s(u),
            Math.sign(q) * E,
            g ? 0.1 + (day - 0.1) * 0.22 * Math.exp(-e / 5) : day,
            warm(p.x, p.z),
          ]
        }),
        stone,
        0,
        to
      )
    }
    if (this.eye) this.wall(rnd)
    if (this.vents) this.stacks(rnd)
    this.threads(rnd)
  }
  // The wall round the slit: rings from its edge outwards, on both faces and through the hole
  wall(rnd) {
    const { o, eye: r } = this,
      { add, mat, over } = o,
      [u0, u1] = r.d.wall.map((x) => x * r.long),
      N = 64,
      p = {},
      mid = (u0 + u1) / 2,
      half = (u1 - u0) / 2,
      Y0 = r.top(mid, 0),
      a = r.heading(mid)
    const lens = (w) => {
      const c = Math.cos(w),
        s = Math.sin(w),
        k = (Math.abs(c / PUPIL.a) ** PUPIL.p + Math.abs(s / PUPIL.b) ** PUPIL.p) ** (-1 / PUPIL.p)
      return [c * k, s * k]
    }
    // [metres beyond the edge of the slit, how thick the wall is there, as a share]. It runs from the ridge's slope out into the abyss, and up to the ice
    const R = [
      [0, 0],
      [0, 0.42],
      [0.5, 0.86],
      [1.1, 1],
      [1.5, 0.93],
      [2.2, 1.16],
      [2.9, 1.04],
      [3.7, 1.3],
      [4.5, 1.12],
      [5.6, 1.36],
      [7, 1.2],
      [10, 1.5],
      [14, 1.1],
      [20, 1.45],
      [28, 0.9],
      [40, 0.2],
    ]
    // The ridge runs past it: there the wall ends, a cliff beside the way, never in it. lim: metres beyond the edge of the slit, for every ray
    const sea = o.shelf.sea,
      lim = Array.from({ length: N }, (_, j) => {
        const w = (j / N) * TAU + PI / 2,
          [ex, ey] = lens(w),
          l = Math.hypot(ex, ey)
        for (let m = 0; m <= 40; m += 0.5) {
          const f = r.point(mid, ex + (ex / l) * m, p)
          sea.find(f.x, f.z)
          if (
            sea.u > 150 &&
            sea.u < sea.long &&
            Math.abs(sea.q) < 16.2 &&
            Y0 + PUPIL.y + ey + (ey / l) * m > sea.top(sea.u, 0) - 7
          )
            return Math.max(0, m - 0.5 - 0.8 * Math.abs(Math.sin(j * 1.7)))
        }
        return 99
      })
    const face = (dir) =>
      sheet(R.length, N + 1, (i, j) => {
        // dir 1: towards the kart, -1: the back
        const w = ((j % N) / N) * TAU + PI / 2,
          [ex, ey] = lens(w),
          L = Math.min(lim[j % N], lim[(j + 1) % N], lim[(j + N - 1) % N]),
          [was, b_] = R[i],
          out = Math.min(was, L),
          b = was > L + 1.5 ? 0 : b_,
          l = Math.hypot(ex, ey),
          big = ease((out - 3) / 9),
          rough =
            big *
            (1.3 * Math.sin(w * 5 + out * 0.8) +
              0.9 * Math.sin(w * 11 - out * 1.7) +
              0.8 * Math.sin(w * 3 + out * 0.31))
        const f = r.point(mid, ex + (ex / l) * out, p),
          off = -dir * (b * half + rough * 0.8),
          x = f.x + Math.sin(a) * off,
          z = f.z - Math.cos(a) * off
        return [
          x,
          Math.min(Y0 + PUPIL.y + ey + (ey / l) * out, over(x, z) + 1),
          z,
          out,
          (j / N) * TAU,
          big,
          rough,
        ]
      })
    const skin = mat(
      HEAD +
        `void main(){vec4 A=texture2D(rock,vec2(q.y*.6366,q.x*.16)),B=texture2D(rock,vec2(at.x+at.z,at.y)/9.);float beat=.90+.10*sin(t*1.3);
      vec3 c=mix(vec3(.010,.014,.020),vec3(.095,.115,.130),A.r*.5+B.r*.55);
      // the iris: salts in rings, pale at the slit, rust further out, drawn into rays as by a brush
      float ray=texture2D(noise,vec2(q.y*1.2732,q.x*.05)).r,iris=smoothstep(6.4+1.6*(ray-.5),3.6,q.x),ring=.62+.38*sin(q.x*3.3+ray*3.);
      vec3 salt=mix(vec3(.62,.86,.86),mix(vec3(.62,.40,.17),vec3(.25,.10,.035),smoothstep(2.4,5.2,q.x)),smoothstep(.7,2.6,q.x+ray));
      c=mix(c,salt*(.20+.62*A.r+.35*ray)*ring*mix(.62,1.,smoothstep(.3,1.6,q.x)),iris*.92);
      // what shines through the slit licks its edge
      // (far off, where it shows the way; who drives through sees the rock)
      float far=smoothstep(5.,34.,distance(at,cameraPosition));
      c+=vec3(.22,.95,1.05)*exp(-q.x*1.5)*beat*(.34+.42*A.r)*mix(.13+.35*A.r*A.r,1.,far)+vec3(.05,.24,.27)*exp(-q.x*.36)*(.4+.8*A.r)*beat*mix(.55,1.,far);
      gl_FragColor=vec4(murk(c,at),1.);}`
    )
    add(face(1), skin, 0, o.sea)
    add(face(-1), skin, 0, o.sea)
    // The light in it. One flies through: it opens as one comes near
    const glow = { transparent: true, depthWrite: false, blending: T.AdditiveBlending },
      y = r.top(u1, 0) + PUPIL.y
    const quads = (L) => {
      const g = [],
        q = [],
        ix = []
      L.forEach((P) => {
        const n = g.length / 3
        P.forEach(([x, y, z, ...a]) => {
          g.push(x, y, z)
          q.push(...a)
        })
        ix.push(n, n + 1, n + 2, n, n + 2, n + 3)
      })
      const b = new T.BufferGeometry()
      b.setAttribute('position', new T.Float32BufferAttribute(g, 3))
      b.setAttribute('a', new T.Float32BufferAttribute(q, 4))
      b.setIndex(ix)
      return b
    }
    const four = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]
    add(
      quads([
        four.map(([a, b]) => {
          const w = r.point(u1 + 1, a * 9, {})
          return [w.x, y + b * 10, w.z, a, b, 0, 0]
        }),
      ]),
      mat(
        HEAD +
          `void main(){float d=distance(at,cameraPosition),n=texture2D(noise,vec2(q.x*.4+t*.012,q.y*.3-t*.02)).r,e=length(q.xy*vec2(1.5,.9));gl_FragColor=vec4(mix(vec3(.20,.80,.92),vec3(.80,1.,.98),smoothstep(.75,.0,e))*smoothstep(1.,.1,e)*(.65+.6*n)*smoothstep(5.,34.,d)*exp(-d*.0040)*under*.95,1.);}`,
        glow
      ),
      6,
      o.sea
    )
    // The torn ice behind it, and the day that falls through
    const L = []
    for (let i = 0; i < 9; i++) {
      const u = lerp(u1 + 4, u1 + 34, (i + rnd() * 0.6) / 9),
        f = r.point(u, (rnd() - 0.5) * 5, {}),
        y1 = over(f.x, f.z) + 1,
        y0 = r.top(u, 0) - 1,
        w = 1.3 + 2.1 * rnd(),
        a = r.heading(u)
      L.push(
        four.map(([s, b]) => {
          const v = b > 0 ? 1 : 0,
            k = s * w * (v ? 0.55 : 1.5)
          return [f.x + Math.cos(a) * k, lerp(y0, y1, v), f.z + Math.sin(a) * k, s, v, i, 0]
        })
      )
    }
    add(
      quads(L),
      mat(
        HEAD +
          `void main(){float d=distance(at,cameraPosition),n=texture2D(noise,vec2(q.x*.12+q.z*.17,q.y*.07+t*.012)).r;gl_FragColor=vec4(vec3(.16,.60,.72)*pow(1.-q.x*q.x,1.6)*(.25+.75*q.y)*smoothstep(.25,.7,n)*smoothstep(3.,14.,d)*exp(-d*.006)*under*.8,1.);}`,
        glow
      ),
      8,
      o.sea
    )
    add(
      sheet(16, 5, (i, j) => {
        const u = lerp(u1, u1 + 40, i / 15),
          e = (j - 2) * (1.3 + 0.7 * Math.sin(i * 1.9)) * Math.sin(PI * clamp(i / 15, 0.04, 0.96)),
          f = r.point(u, e + Math.sin(i * 0.8) * 1.2, {})
        return [f.x, over(f.x, f.z) - 0.25, f.z, (j - 2) / 2, i / 15]
      }),
      mat(
        HEAD +
          `void main(){float n=texture2D(noise,at.xz*.21).r,e=abs(q.x)+(n-.5)*.7;if(e>1.)discard;gl_FragColor=vec4(murk(mix(vec3(.90,1.,1.),vec3(.16,.62,.74),smoothstep(.35,.95,e)),at),1.);}`
      ),
      1,
      o.sea
    )
  }
  // The chimneys: rings, crust and embers as those beside the ridge, only taller; rubble round each foot
  stacks(rnd) {
    const P = [],
      A = [],
      ix = [],
      n = 12,
      pile = (this.rubble = new Pile(0.12)),
      w = this.vents
    for (const m of this.chimneys) {
      const [, , h, x, y0, z, f0] = m,
        first = P.length / 3,
        q = rnd() * 9,
        lean = [(rnd() - 0.5) * 2.2, (rnd() - 0.5) * 2.2]
      const rings = [
        [-9, 4.2],
        [-3, 3.1],
        [0, 2.25],
        [0.1, 1.65],
        [0.2, 1.95],
        [0.31, 1.3],
        [0.42, 1.62],
        [0.55, 1.1],
        [0.68, 1.36],
        [0.8, 0.88],
        [0.91, 1.1],
        [0.98, 0.84],
        [1, 0.5],
        [0.94, 0.38],
      ]
      rings.forEach(([v, wide], i) => {
        const y = v <= 0 ? v : v * h,
          b = v > 0 ? v * v : 0
        for (let j = 0; j <= n; j++) {
          const a = ((j % n) / n) * TAU,
            f =
              wide *
              f0 *
              (1 + 0.2 * Math.sin((j % n) * 2.4 + i * 1.7 + q) + 0.1 * Math.sin((j % n) * 5.1 + i * 3.1))
          P.push(
            x + lean[0] * b + Math.cos(a) * f,
            y0 + y + (v > 0.05 && v < 1 ? 0.3 * Math.sin((j % n) * 3.3 + i * 2 + q) : 0),
            z + lean[1] * b + Math.sin(a) * f
          )
          A.push(q * 3 + a * 1.9, y, clamp(v), i === rings.length - 1 ? 1 : 0)
          if (i && j) {
            const k = first + i * (n + 1) + j
            ix.push(k - n - 2, k - n - 1, k - 1, k - 1, k - n - 1, k)
          }
        }
      })
      for (let i = 0; i < 9; i++) {
        const a = rnd() * TAU,
          d = (2.3 + 1.7 * rnd()) * f0,
          s = 0.5 + 0.8 * rnd(),
          X = x + Math.cos(a) * d,
          Z = z + Math.sin(a) * d
        w.find(X, Z)
        if (Math.abs(w.q) < w.half(w.u) + s * 0.6) continue
        pile.add(
          shard(rnd, [s, 0.8 * s, s * 0.8], 4, 0.25),
          [Math.cos(a), 0, Math.sin(a)],
          [0, 1, 0],
          [-Math.sin(a), 0, Math.cos(a)],
          [X, y0 + 0.1, Z],
          0,
          rnd() * 40
        )
      }
      m.top = [x + lean[0], y0 + h, z + lean[1]]
    }
    // The gate: a bridge of the same crust from one to the other, as they grow where hot water runs along the underside of a ledge
    if (this.gate) {
      const [a, b] = this.gate.map((i) => this.chimneys[i]),
        K = 12,
        M = 9,
        first = P.length / 3,
        dx = b[3] - a[3],
        dz = b[5] - a[5],
        l = Math.hypot(dx, dz),
        ya = a[4] + a[2] * 0.6,
        yb = b[4] + b[2] * 0.66
      for (let i = 0; i <= K; i++) {
        const v = i / K,
          y = lerp(ya, yb, v) + 2.3 * Math.sin(PI * v) ** 0.7 + 0.35 * Math.sin(i * 2.1),
          cx = a[3] + dx * v,
          cz = a[5] + dz * v,
          w = (1.15 - 0.45 * Math.sin(PI * v)) * (1 + 0.13 * Math.sin(i * 2.7))
        for (let j = 0; j <= M; j++) {
          const c = ((j % M) / M) * TAU,
            f = w * (1 + 0.18 * Math.sin((j % M) * 2.2 + i * 1.3)),
            up = Math.sin(c) * f * (Math.sin(c) < 0 ? 1.35 + 0.5 * Math.sin(i * 1.9 + j) : 1),
            out = Math.cos(c) * f
          P.push(cx - (dz / l) * out, y + up, cz + (dx / l) * out)
          A.push(i * 0.9 + c * 1.3, y - a[4] + up, 0.6 + 0.14 * Math.sin(i * 1.7 + j), 0)
          if (i && j) {
            const k = first + i * (M + 1) + j
            ix.push(k - M - 2, k - M - 1, k - 1, k - 1, k - M - 1, k)
          }
        }
      }
    }
    const g = (this.stack = new T.BufferGeometry())
    g.setAttribute('position', new T.Float32BufferAttribute(P, 3))
    g.setAttribute('a', new T.Float32BufferAttribute(A, 4))
    g.setIndex(ix)
    g.computeVertexNormals()
  }
  // What the current tears along on both ways, so that one sees where it goes before one is in it, and how it sweeps across before the hole
  threads(rnd) {
    const { o } = this,
      { add, mat } = o
    for (const r of this.list) {
      const n = Math.ceil(r.long / 2) + 1,
        D = new Float32Array(n * 4)
      for (let i = 0; i < n; i++) {
        const u = Math.min(i * 2, r.long),
          p = r.point(u, 0, {})
        D.set([p.x, r.top(u, 0), p.z, r.half(u)], i * 4)
      }
      const path = new T.DataTexture(D, n, 1, T.RGBAFormat, T.FloatType)
      path.needsUpdate = true
      // how far the water has been swept aside on its way, metres: what a flake would do that is let go in the middle
      const S = new Float32Array(n * 4)
      {
        let v = 0,
          x = 0
        for (let i = 0; i < n; i++) {
          const s = (i * 2) / r.long,
            K = r.d.rush
          let j = 1
          while (j < K.length - 1 && K[j][0] < s) j++
          const f = lerp(K[j - 1][3], K[j][3], clamp((s - K[j - 1][0]) / (K[j][0] - K[j - 1][0])))
          v = (v + f * 0.055) * 0.9
          x = (x + v * 0.055) * 0.94
          S[i * 4] = clamp(x, -3, 3)
        }
      }
      const sweep = new T.DataTexture(S, n, 1, T.RGBAFormat, T.FloatType)
      sweep.needsUpdate = true
      const M = r === this.eye ? 210 : 150,
        B = new Float32Array(M * 4)
      for (let i = 0; i < M; i++)
        B.set([rnd(), (rnd() + rnd() - 1) * 0.95, 0.15 + 3.6 * rnd() ** 1.8, rnd()], i * 4)
      const g = new T.InstancedBufferGeometry()
      g.setAttribute('position', new T.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3))
      g.setIndex([0, 1, 2, 0, 2, 3])
      g.setAttribute('b', new T.InstancedBufferAttribute(B, 4))
      g.instanceCount = M
      const long = r.long.toFixed(1)
      add(
        g,
        mat(
          'varying vec2 e;varying float far;void main(){float a=(1.-e.y*e.y)*e.x*(1.-e.x)*4.*(.35+.65*e.x);gl_FragColor=vec4(vec3(.52,.98,1.)*a*far,1.);}',
          {
            transparent: true,
            depthWrite: false,
            blending: T.AdditiveBlending,
            uniforms: Object.assign({ path: { value: path }, sweep: { value: sweep } }, o.u),
          },
          `attribute vec4 b;uniform sampler2D path,sweep;uniform float t,under;varying vec2 e;varying float far;
        vec4 P(float s){float f=clamp(s/2.,0.,${n - 2}.);int i=int(f);f-=float(i);vec4 A=mix(texelFetch(path,ivec2(i,0),0),texelFetch(path,ivec2(i+1,0),0),f);A.w=b.y*A.w+mix(texelFetch(sweep,ivec2(i,0),0).x,texelFetch(sweep,ivec2(i+1,0),0).x,f);return A;}
        void main(){e=vec2(position.x,position.y);float v=34.+16.*b.w,s=mod(b.x*${long}+v*t,${long});vec4 A=P(s),B=P(s+2.);vec3 d=normalize(B.xyz-A.xyz),r=normalize(vec3(-d.z,0.,d.x));d=normalize(d*2.+r*(B.w-A.w));
          vec3 at=A.xyz+r*A.w+vec3(0.,b.z,0.),w=normalize(cross(d,cameraPosition-at));float D=distance(at,cameraPosition);at+=d*(position.x-.5)*4.8+w*position.y*.045*(1.+.035*D);
          far=smoothstep(2.,7.,D)*smoothstep(170.,90.,D)*smoothstep(0.,10.,s)*smoothstep(${long},${long}-10.,s)*under;gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);}`
        ),
        8,
        o.sea
      )
    }
  }
}
