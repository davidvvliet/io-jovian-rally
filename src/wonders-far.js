// Worlds of the three far moons: Megaclite, Sinope, Pasiphae. One function per moon, named after `place` in places-far.js.
//   place(scene,course,time) -> {ground,day,dark,sun,glow,rim,from,beam,bend,tick(t,race)}   see lab/bonus/moons2/GUIDE.md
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
  random,
  lerp,
  clamp,
  PI,
  TAU,
  smooth,
  unit,
  dot,
  fbm,
  noise,
  land,
  Skin,
  boulders,
  discs,
  star,
  bulbs,
  bar,
  beam,
  daylight,
  stone,
  craters,
  vec,
} from './moonkit.js'
import { FLEETS, HILL } from './places-far.js'

const plain = (skin, name) => skin.mesh(new T.MeshBasicMaterial({ vertexColors: true, name: 'steel' }), name)
const strew = (c, rnd, count, near, far, big) =>
  Array.from({ length: count }, () => {
    const p = c.at(rnd() * c.len, (rnd() < 0.5 ? -1 : 1) * (near + rnd() ** 1.9 * far))
    return [p.x, p.z, 0.3 + rnd() ** 5 * big]
  })

// ---- Megaclite ----
// Black lava, knapped: every face is covered with shell-shaped scars. Solid: sunlight on the side of the sun, almost nothing elsewhere.
const lava = (sun) =>
  new T.ShaderMaterial({
    name: 'lava',
    vertexColors: true,
    uniforms: { uSun: vec(sun) },
    vertexShader: `varying vec3 vP,vN,vC;varying vec2 vU;void main(){vP=position;vN=normal;vC=color;vU=uv;vec4 mvPosition=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mvPosition;}`,
    fragmentShader: `uniform vec3 uSun;varying vec3 vP,vN,vC;varying vec2 vU;
    vec2 hash(vec2 p){p=fract(p*vec2(.1031,.1030)+vC.g*7.31);p+=dot(p,p.yx+33.33);return fract((p.xx+p.yx)*p.xy*43.7);}
    // One layer of scars: how the face leans inside its scar, and how near the ridge between two of them is
    vec3 scars(vec2 p,float fade){
      vec2 c=floor(p),f=p-c,to=vec2(0.);float d=9.,e=9.;
      for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 g=vec2(float(i),float(j)),r=g+hash(c+g)*.86-f;float l=dot(r,r);if(l<d){e=d;d=l;to=r;}else if(l<e)e=l;}
      d=sqrt(d);e=sqrt(e);to+=vec2(.10,-.34);float l=length(to);
      return vec3(-to*(1.3+.13*sin(l*24.+sin(p.x*3.))*fade*smoothstep(.10,.5,l))*smoothstep(.0,.16,e-d),smoothstep(.07,.0,e-d)*hash(c+7.).x);}
    vec2 bent(vec2 p){return p+.24*vec2(sin(p.y*1.7+1.3*sin(p.x*2.3)),sin(p.x*1.9+1.1*sin(p.y*1.3+vC.g*9.)));}
    void main(){
      vec3 v=vP-cameraPosition;float far=length(v);v/=far;
      vec3 g=normalize(vN),t=normalize(vec3(g.z,.0001,-g.x)),b=cross(g,t);
      vec3 A=scars(bent(vU*vec2(.13,.062)),smoothstep(260.,60.,far)),B=scars(bent(vU*vec2(.47,.27)+4.),smoothstep(70.,20.,far));float near=smoothstep(170.,40.,far);
      vec3 n=normalize(g+(t*A.x+b*A.y)*.56+(t*B.x+b*B.y)*.26*near);
      float sunny=smoothstep(-.12,.10,dot(g,uSun)),l=max(0.,dot(n,uSun))*sunny,s=max(0.,dot(reflect(v,n),uSun)),f=.05+.6*pow(1.-max(0.,-dot(n,v)),5.),ridge=max(A.z,B.z*.45*near);
      vec3 silver=vec3(1.,.70,.40),cool=vec3(.55,.80,1.30),c=cool*(.0012+.0022+.0016*n.y+.0045*exp(-vU.y*.12));       // the lit ash around gives a little back at the foot
      float tone=.68+.9*vC.b+.16*sin(vU.y*.8+3.*sin(vU.x*.3))+near*.17*(hash(floor(vU*6.)).x-.5)*(.4+hash(floor(vU*2.3)).y);
      c+=mix(silver,vec3(1.,.42,.17),smoothstep(.05,.45,vC.b))*l*(.105*tone+.06*ridge)+silver*sunny*(pow(s,7.)*.20*tone+pow(s,50.)*1.1)*(.4+f)+cool*f*.030;
      c+=silver*pow(1.-max(0.,-dot(g,v)),5.)*max(0.,dot(v,uSun))*smoothstep(-.75,.0,dot(g,uSun))*.42;   // broken edges against the sun
      c+=vec3(.60,.19,.05)*sunny*pow(1.-max(0.,-dot(g,v)),4.)*.16*(.4+l);                // copper, only where a lit face turns away at its rim
      gl_FragColor=vec4(pow(c*mix(.35,1.,vC.r),vec3(.4545)),1.);
    }`,
  })
// Flat faces with one normal each. uv in metres along the face and above the ground
class Facets {
  constructor() {
    this.p = []
    this.n = []
    this.u = []
    this.c = []
    this.i = []
  }
  tri(a, b, c, run, base, seed, open) {
    const u = [0, 1, 2].map((k) => b[k] - a[k]),
      v = [0, 1, 2].map((k) => c[k] - a[k]),
      n = unit([u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]),
      o = this.p.length / 3,
      tone = fbm(a[1] * 0.3 + run[0], seed * 40)
    ;[a, b, c].forEach((p, k) => {
      this.p.push(...p)
      this.n.push(...n)
      this.u.push(run[k], p[1] - base)
      this.c.push(typeof open === 'number' ? open : open[k], seed, tone)
    })
    this.i.push(o, o + 1, o + 2)
  }
  mesh(material, name) {
    const g = new T.BufferGeometry()
    for (const [k, v, n] of [
      ['position', this.p, 3],
      ['normal', this.n, 3],
      ['uv', this.u, 2],
      ['color', this.c, 3],
    ])
      g.setAttribute(k, new T.Float32BufferAttribute(v, n))
    g.setIndex(this.i)
    const m = new T.Mesh(g, material)
    m.name = name
    m.matrixAutoUpdate = false
    m.userData.raw = true
    return m
  }
}
// One stone: an uneven prism along any axis, spalled at every level, broken off at a slant. at(x,h,z) places a point; levels: how many
function monolith(out, rnd, { at, w, d, h, base, taper = 0.72, slant = 0.35, levels = 6, sunk = 5 }) {
  const n = 4 + floor(rnd() * 3),
    seed = rnd(),
    A = Array.from({ length: n }, (_, i) => ((i + 0.12 + 0.76 * rnd()) / n) * TAU),
    R = A.map(() => 0.78 + 0.36 * rnd()),
    tilt = rnd() * TAU,
    K = Array.from({ length: levels + 1 }, (_, j) =>
      j === 0 ? 0 : j === levels ? 1 : (j - 0.5 + 0.8 * (rnd() - 0.3)) / levels
    )
  const ring = K.map((k, j) => {
    const kx = (rnd() - 0.5) * 0.13,
      kz = (rnd() - 0.5) * 0.13
    return A.map((a, i) => {
      const q =
          (1 - (1 - taper) * k ** 1.4) *
          (j === levels ? 0.74 + 0.22 * rnd() : 1) *
          R[i] *
          (1 + 0.2 * (rnd() - 0.5)),
        cut = slant * (cos(a - tilt) * 0.5 + 0.5) * k ** 3
      return at((cos(a) * q + kx) * w, j === 0 ? -sunk : h * (k - cut * 0.6), (sin(a) * q + kz) * d)
    })
  })
  const run = A.reduce(
    (l, a, i) => {
      l.push(l[i] + ((A[(i + 1) % n] - a + TAU) % TAU) * (w + d) * 0.5)
      return l
    },
    [0]
  )
  for (let j = 0; j < levels; j++)
    for (let i = 0; i < n; i++) {
      const k = (i + 1) % n,
        a = ring[j][k],
        b = ring[j][i],
        c = ring[j + 1][i],
        e = ring[j + 1][k],
        u = run[i],
        v = run[i + 1],
        o = j ? 1 : 0.45
      if (rnd() < 0.5) {
        out.tri(a, b, c, [v, u, u], base, seed, [o, o, 1])
        out.tri(a, c, e, [v, u, v], base, seed, [o, 1, 1])
      } else {
        out.tri(a, b, e, [v, u, v], base, seed, [o, o, 1])
        out.tri(b, c, e, [u, u, v], base, seed, [o, 1, 1])
      }
    }
  const top = ring[levels],
    mid = [0, 1, 2].map((q) => top.reduce((a, p) => a + p[q], 0) / n)
  for (let i = 0; i < n; i++)
    out.tri(top[(i + 1) % n], top[i], mid, [run[i + 1], run[i], run[i] + 1], base - 30, seed, 1)
  return ring
}

// ---- Pasiphae ----
let chalk
const chalky = () => {
  // an even map: colour comes from the vertices alone
  if (chalk) return chalk
  const N = 128,
    r = random(77),
    d = new Uint8Array(N * N * 4)
  for (let i = 0; i < N * N; i++) {
    const x = i % N,
      y = i >> 7,
      k = 188 + 26 * (noise(x * 0.25, y * 0.25) + noise(x * 0.6, y * 0.6)) * 0.7 + 22 * (r() - 0.5)
    d.set([k, k, k, 255], i * 4)
  }
  chalk = new T.DataTexture(d, N, N)
  chalk.colorSpace = T.SRGBColorSpace
  chalk.wrapS = chalk.wrapT = T.RepeatWrapping
  chalk.generateMipmaps = true
  chalk.minFilter = T.LinearMipmapLinearFilter
  chalk.magFilter = T.LinearFilter
  chalk.needsUpdate = true
  return chalk
}

// Beds of frost with dust between them, broken by joints. Repeats. The stone material shows it three times finer than its uv
const layers = []
const strata = (cold = 0) => {
  if (layers[cold]) return layers[cold]
  const W = cold ? 48 : 128,
    H = 512,
    r = random(913),
    d = new Uint8Array(W * H * 4),
    B = []
  for (let y = 0, k = 0; y < H; k++) {
    const h = r() < 0.3 ? 46 + floor(r() * 74) : 9 + floor(r() ** 2 * 30),
      stain = r() < 0.27 ? 0.55 + 0.45 * r() : 0.12 * r()
    B.push([y, Math.min(H, y + h), 0.6 + 0.4 * r(), r(), stain])
    y += h
  }
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const u = (x / W) * TAU,
        w =
          (((y +
            3 * sin(u + 1) +
            1.6 * sin(u * 3 + y * 0.02) +
            1.4 * sin(u * 7 + y * 0.05) +
            2 * (r() - 0.5)) %
            H) +
            H) %
          H,
        [a, b, tone, k, stain] = B.find((q) => w < q[1]) ?? B[0],
        f = (w - a) / (b - a)
      // Only one bed in three has a real gap under it, and that gap closes along the way
      const gap = k > 0.45 ? 0.84 * smooth(-0.6, 0.3, sin(u * (k > 0.75 ? 1 : 2) + k * 40)) : 0.25,
        q = 1 - gap * (1 - smooth(1, k > 0.75 ? 11 : 6, w - a)),
        g =
          tone *
          (1.05 - 0.16 * f) *
          (0.88 + 0.24 * r()) *
          (1 - 0.1 * smooth(0.6, 1, sin(u * 2 + k * 30 + w * 0.05)))
      const s = min(0.85, stain * (0.6 + 0.6 * sin(u + k * 20) ** 2) + 0.7 * (1 - q))
      d.set(
        cold
          ? [
              214 * g * q * lerp(1, 0.5, s),
              220 * g * q * lerp(1, 0.58, s),
              226 * g * q * lerp(1, 0.7, s),
              255,
            ]
          : [
              222 * g * q * lerp(1, 0.86, s),
              222 * g * q * lerp(1, 0.58, s),
              224 * g * q * lerp(1, 0.42, s),
              255,
            ],
        (y * W + x) * 4
      )
    }
  const o = new T.DataTexture(d, W, H)
  o.colorSpace = T.SRGBColorSpace
  o.wrapS = o.wrapT = T.RepeatWrapping
  o.generateMipmaps = true
  o.minFilter = T.LinearMipmapLinearFilter
  o.magFilter = T.LinearFilter
  o.anisotropy = 4
  o.needsUpdate = true
  return (layers[cold] = o)
}

// Frost that the wind has cut into long low ridges, seen by a light from one side. Repeats
let cut
const windcut = () => {
  if (cut) return cut
  const N = 176,
    r = random(77),
    H = new Float32Array(N * N),
    d = new Uint8Array(N * N * 4)
  const W = Array.from({ length: 11 }, (_, k) => {
    const f = 2 + floor(r() * (3 + k * 1.15))
    return [f, Math.round((r() - 0.5) * 2.6), r() * TAU, 1 / (f + 1.5), r() * TAU]
  })
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const u = (x / N) * TAU,
        v = (y / N) * TAU
      let h = 0
      for (const [a, b, p, k, q] of W)
        h +=
          k *
          (1 - abs(sin((a * u + b * v + p + 0.9 * sin(v + q) + 0.5 * sin(2 * v + u + q)) * 0.5 * 2))) ** 1.6
      H[y * N + x] = h
    }
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const s =
          (H[y * N + ((x + 1) % N)] - H[y * N + ((x + N - 1) % N)]) * 2.3 +
          (H[((y + 1) % N) * N + x] - H[((y + N - 1) % N) * N + x]) * 0.8,
        k = clamp(0.64 + 0.42 * Math.tanh(s * 2.2) + 0.07 * (r() - 0.5), 0.12, 1),
        o = (y * N + x) * 4
      d[o] = 228 * k
      d[o + 1] = 232 * k
      d[o + 2] = min(255, 240 * k + 10)
      d[o + 3] = 255
    }
  cut = new T.DataTexture(d, N, N)
  cut.colorSpace = T.SRGBColorSpace
  cut.wrapS = cut.wrapT = T.RepeatWrapping
  cut.generateMipmaps = true
  cut.minFilter = T.LinearMipmapLinearFilter
  cut.magFilter = T.LinearFilter
  cut.anisotropy = 4
  cut.needsUpdate = true
  return cut
}

export const worlds = {
  // Megaclite: a field of standing stones of black lava on silver ash, under one low sun from the side. The road is a slalom, every
  // bend goes round the foot of one stone, and their shadows lie across it in bars. One has fallen over the road and rests on another.
  stones(scene, c) {
    const sun = unit([0.8, 0.285, -0.46]),
      rnd = random(5190),
      dark = [0.022, 0.036, 0.078],
      lit = daylight(sun, [1.2, 0.98, 0.7], 7.2, dark),
      tilt = [(sun[0] / sun[1]) * 0.3, (sun[2] / sun[1]) * 0.3]
    const ground = land(c, {
      sun,
      sharp: 13,
      material: stone(c, { tilt, rough: 0.62 }),
      rise: (x, z, d) =>
        7 * fbm(x * 0.012 + 3, z * 0.012) +
        2 * fbm(x * 0.05, z * 0.05) +
        30 * smooth(66, 90, d) * max(0, 0.05 + fbm(x * 0.014 + 8, z * 0.014)),
      paint: (x, y, z, n) =>
        lit(n, 1, 0.95 + 0.28 * fbm(x * 0.03, z * 0.03) + 0.1 * sin(y * 1.4 + 3 * fbm(x * 0.02, z * 0.02))),
    })
    const {
        map,
        at: [x0, z0],
        span,
      } = ground,
      N = map.image.width,
      S = map.image.data,
      px = span / N,
      flat = hypot(sun[0], sun[2]),
      tan = sun[1] / flat,
      dx = sun[0] / flat,
      dz = sun[2] / flat
    // The shadow of a stone: a strip from its foot away from the sun, softer the further it reaches
    const shadow = (x, z, r, h) => {
      const L = min(300, h / tan)
      for (let l = -r * 0.5; l < L; l += px * 0.7) {
        const k = l / L,
          w = r * (1 - 0.3 * max(0, k)),
          soft = 0.4 + l * 0.009
        for (let q = -w - soft; q <= w + soft; q += px * 0.7) {
          const u = floor((x - dx * l - dz * q - x0) / px),
            v = floor((z - dz * l + dx * q - z0) / px)
          if (u < 0 || v < 0 || u >= N || v >= N) continue
          const o = (v * N + u) * 4,
            e = smooth(w - soft, w + soft, abs(q)) + smooth(L - 12, L, l) * 0.9
          S[o] = min(S[o], 255 * min(1, e))
        }
      }
    }
    const out = new Facets(),
      feet = [],
      room = (x, z) => c.project(x, z).d
    const raise = (o) => {
      const { x, z, yaw = 0, lean = [0, 0] } = o,
        y = ground.height(x, z),
        C = cos(yaw),
        D = sin(yaw)
      monolith(out, rnd, {
        ...o,
        base: y,
        at: (a, h, b) => [
          x + a * C - b * D + lean[0] * max(0, h),
          y + h,
          z + a * D + b * C + lean[1] * max(0, h),
        ],
      })
      feet.push([x, z, max(o.w, o.d)])
      shadow(
        x,
        z,
        abs(dx * D - dz * C) * o.d * 0.9 +
          abs(dx * C + dz * D) * 0 +
          abs(dz * C - dx * D) * 0 +
          max(o.d, abs(dz * C - dx * D) * o.w) * 0.92,
        o.h
      )
    }
    // The stone that can be seen from everywhere, straight ahead on the grid
    raise({
      x: -40,
      z: -330,
      w: 22,
      d: 13,
      h: 152,
      yaw: 0.4,
      lean: [0.05, 0.02],
      taper: 0.62,
      slant: 0.6,
      levels: 9,
    })
    // The apex stones: [s, side, width, depth, height]
    for (const [s, q, w, d, h] of [
      [214, -1, 9, 6, 58],
      [303, 1, 10, 6.5, 66],
      [398, -1, 9, 6, 30],
      [491, 1, 9.5, 6, 72],
      [640, 1, 11, 8, 86],
      [797, 1, 15, 10, 44],
      [1163, -1, 10, 6.5, 78],
      [1262, 1, 9, 6, 26],
      [1421, 1, 12, 8, 64],
      [1533, -1, 9, 6, 58],
      [1618, 1, 8.5, 6, 24],
      [1729, 1, 12, 8, 70],
    ]) {
      let k = 12.6 + d
      for (; k < 60; k += 0.4) {
        const p = c.at(s, q * k)
        if (room(p.x, p.z) > 12.6 + d * 1.25) break
      }
      const p = c.at(s, q * k)
      raise({
        x: p.x,
        z: p.z,
        w,
        d,
        h,
        yaw: p.a + PI / 2 + (rnd() - 0.5) * 0.16,
        lean: [(rnd() - 0.5) * 0.07, (rnd() - 0.5) * 0.07],
        slant: h < 34 ? 0.9 : 0.4,
      })
    }
    // An avenue on the way back: pairs, close and tall
    for (let s = 842; s < 1040; s += 33)
      for (const q of [-1, 1]) {
        if (q < 0 && s > 900 && s < 960) continue
        const p = c.at(s + (q > 0 ? 9 : 0), q * (20.5 + rnd() * 2))
        raise({
          x: p.x,
          z: p.z,
          w: 6 + rnd() * 2.5,
          d: 4.2 + rnd(),
          h: rnd() < 0.3 ? 14 + rnd() * 8 : 36 + rnd() * 30,
          yaw: p.a + PI / 2 + (rnd() - 0.5) * 0.3,
          lean: [(rnd() - 0.5) * 0.1, (rnd() - 0.5) * 0.1],
          slant: 0.3 + rnd() * 0.6,
        })
      }
    // Fallen across the road: [s, how high its underside passes over the middle]. It lies on a stump and its foot is out in the ash
    for (const [s, high, q] of [
      [168, 18.5, 1],
      [930, 15, -1],
    ]) {
      const p = c.at(s),
        R = [cos(p.a), sin(p.a)],
        a = [p.x + R[0] * q * 34, 0, p.z + R[1] * q * 34],
        b = [p.x - R[0] * q * 26, 0, p.z - R[1] * q * 26],
        mid = c.ground(p.x, p.z) + high + 5.6
      const slope = 0.3,
        L = 78,
        D = unit([-R[0] * q, slope, -R[1] * q]),
        up = unit([R[0] * q * slope, 1, R[1] * q * slope]),
        F = [R[1], 0, -R[0]],
        B = [a[0] - D[0] * 4, mid - 34 * slope - 3, a[2] - D[2] * 4]
      const put = (u, h, v) => [0, 1, 2].map((i) => B[i] + D[i] * (h - 8) + up[i] * u + F[i] * v)
      monolith(out, rnd, {
        at: put,
        w: 5.2,
        d: 7.5,
        h: L,
        base: c.ground(p.x, p.z) - 14,
        taper: 0.74,
        slant: 0.5,
        levels: 7,
        sunk: 10,
      })
      const y = ground.height(b[0], b[2]),
        top = mid + 26 * slope - 4.6 - y
      raise({ x: b[0], z: b[2], w: 9, d: 7, h: top / 0.86, yaw: p.a, slant: 0.12, levels: 4, taper: 0.85 })
      for (let h = 0; h < L - 6; h += 2) {
        const m = put(0, h, 0),
          e = m[1] - ground.top(m[0], m[2]),
          X = m[0] - (dx * e) / tan,
          Z = m[2] - (dz * e) / tan,
          r = 6.6
        if (e < 0) continue
        for (let j = -r; j <= r; j += px * 0.7)
          for (let i = -r; i <= r; i += px * 0.7) {
            const u = floor((X + i - x0) / px),
              v = floor((Z + j - z0) / px),
              g = hypot(i, j) / r
            if (g < 1 && u >= 0 && v >= 0 && u < N && v < N) {
              const o = (v * N + u) * 4
              S[o] = min(S[o], 255 * smooth(0.8, 1, g))
            }
          }
      }
    }
    // The rest of the field: tall ones, stumps, some leaning hard
    for (let n = 0, t = 0; n < 50 && t < 4000; t++) {
      const x = x0 + 80 + rnd() * (span - 160),
        z = z0 + 60 + rnd() * (span - 120),
        big = rnd() ** 2,
        w = 5 + big * 9,
        d = w * (0.5 + 0.25 * rnd()),
        e = ground.clear(x, z),
        bent = rnd() < 0.25 ? 0.55 : 0.14
      if (
        e < w + 22 ||
        feet.some((f) => hypot(f[0] - x, f[1] - z) < f[2] + w + 15) ||
        (e > 80 && rnd() < 0.45)
      )
        continue
      raise({
        x,
        z,
        w,
        d,
        h: rnd() < 0.35 ? 9 + rnd() * 14 : 26 + big * 76 + rnd() * 16,
        yaw: rnd() * TAU,
        lean: [(rnd() - 0.5) * bent, (rnd() - 0.5) * bent],
        slant: 0.2 + rnd() * 0.8,
      })
      n++
    }
    // Broken pieces, only where a stone has shed them
    for (let n = 0; n < 210; n++) {
      const f = feet[floor(rnd() * feet.length)],
        a = rnd() * TAU,
        r = f[2] * (1.05 + rnd() ** 2 * 1.3),
        x = f[0] + cos(a) * r,
        z = f[1] + sin(a) * r,
        k = 0.5 + rnd() ** 3 * 2.4,
        h = k * (0.8 + rnd() * 1.3)
      if (ground.clear(x, z) < 13.4 + k * 1.5 + h * 0.6) continue
      const y = ground.height(x, z) - 0.2,
        q = rnd() * TAU,
        l = [(rnd() - 0.5) * 1.6, (rnd() - 0.5) * 1.6]
      monolith(out, rnd, {
        at: (a, h, b) => [
          x + a * cos(q) - b * sin(q) + l[0] * max(0, h),
          y + h,
          z + a * sin(q) + b * cos(q) + l[1] * max(0, h),
        ],
        w: k,
        d: k * (0.5 + 0.4 * rnd()),
        h,
        base: y,
        levels: 2,
        taper: 0.5,
        slant: 0.8,
        sunk: 1,
      })
      if (k > 0.8) shadow(x, z, k, h)
    }
    const ash = new Skin()
    boulders(ash, ground, rnd, strew(c, rnd, 220, 15, 75, 3), (p, n, b) => lit(n, 1, 0.42 + b * 0.2))
    scene.add(
      ground.mesh,
      out.mesh(lava(sun), 'stones'),
      ash.mesh(stone(c, { tilt }), 'rock'),
      star(sun),
      discs([
        [[-0.86, 0.2, -1], 0.62, 0.95, 0.86, 0.7],
        [[-0.1, 0.4, -1], 0.3, 0.8, 0.78, 0.74],
      ])
    )
    return {
      ground,
      sun,
      day: [2.3, 1.8, 1.22],
      dark: [0.078, 0.102, 0.15],
      rim: [1, 0.74, 0.42, 0.35],
      from: sun,
      beam: 0.28,
      bend: 1 / 5200,
    }
  },

  // Sinope: night over white frost. A listening station: a hill of dishes that the road goes round, a cutting through the frost, and the
  // great dish that the road passes under. Lamps come on ahead of the kart in a wave and go out behind it. Warm are only windows and beacons.
  relay(scene, c) {
    const rnd = random(2203),
      FROST = [0.74, 0.82, 0.96],
      glow = (n, k = 1) => FROST.map((q) => q * k * (0.42 + 0.58 * n[1])),
      to = unit(c.data.aim),
      P = (s, o, y = 0) => {
        const p = c.at(s, o)
        return [p.x, p.y + y, p.z]
      }
    const ice = (rough = 0.7, map = chalky()) => stone(c, { rough, options: { map, side: T.DoubleSide } })
    const ground = land(c, {
      sun: [0, 1, 0],
      cover: () => 0,
      material: ice(0.8, windcut()),
      rise: (x, z, d) =>
        7 * fbm(x * 0.011 + 4, z * 0.011) +
        1.8 * fbm(x * 0.06, z * 0.06) +
        38 *
          smooth(64, 96, d) *
          max(0, 0.04 + fbm(x * 0.013 + 2, z * 0.013)) *
          smooth(120, 150, hypot(x - HILL.x, z - HILL.z)),
      paint: (x, y, z, n) =>
        glow(n, 1.22 + 0.4 * fbm(x * 0.05, z * 0.05) + 0.22 * noise(x * 0.03 + z * 0.1, z * 0.02)),
    })
    const steel = new Skin(),
      paint = (n) => {
        const k = 0.55 + 0.4 * n[1]
        return [0.52 * k, 0.53 * k, 0.55 * k]
      },
      red = () => [0.5, 0.075, 0.045],
      reds = []
    const lattice = (foot, head, w0, w1, n, r, skin = steel, tone = paint, mark = red) => {
      // four legs and their braces, along the line from foot to head
      const at = (k, h) =>
        [0, 1, 2].map(
          (q) =>
            lerp(foot[q], head[q], h) +
            (q === 1 ? 0 : (q ? sin : cos)((k * PI) / 2 + PI / 4) * lerp(w0, w1, h))
        )
      for (let k = 0; k < 4; k++) {
        bar(skin, at(k, 0), at(k, 1), r, tone)
        for (let i = 0; i < n; i++)
          bar(skin, at(k, i / n), at(k + 1, (i + 1) / n), r * 0.5, i % 3 === 2 ? mark : tone)
      }
    }
    const turn = (s) =>
        Math.atan2(sin(c.at(s + 16).a - c.at(s - 16).a), cos(c.at(s + 16).a - c.at(s - 16).a)),
      EAR = 1163,
      CUT = [952, 1062],
      WALL = [1492, 1668] // the wall stands only on the left, outside the bend
    // Towers: a portal now and then, masts between them, always on the outside of a bend
    const towers = [],
      whites = [],
      cones = [],
      count = Math.round(c.len / 52)
    for (let i = 0; i < count; i++) {
      const s = 22 + (i * c.len) / count,
        b = turn(s),
        cut = (s > CUT[0] - 12 && s < CUT[1] + 12) || (s > WALL[0] - 8 && s < WALL[1] + 8),
        portal = abs(b) < 0.1 && i % 3 === 0 && !cut && abs(s - EAR) > 45,
        q = s > WALL[0] - 8 && s < WALL[1] + 8 ? 1 : abs(b) > 0.1 ? (b < 0 ? 1 : -1) : i % 2 ? 1 : -1,
        heads = []
      if (abs(s - EAR) < 26) {
      } else if (portal) {
        for (const k of [-1, 1]) {
          const f = P(s, k * 13.6, -1),
            h = P(s, k * 12.6, 17.2)
          lattice(f, h, 1.05, 0.55, 9, 0.1)
          reds.push([h[0], h[1] + 0.9, h[2], 2.2, 1, 0.1, 0.05])
        }
        for (const y of [16, 17.6])
          for (const e of [-0.6, 0.6]) bar(steel, P(s + e, -13.2, y), P(s + e, 13.2, y), 0.11, paint)
        for (let k = -13.2; k < 13; k += 2.4)
          for (const e of [-0.6, 0.6]) bar(steel, P(s + e, k, 16), P(s + e, k + 2.4, 17.6), 0.05, paint)
        for (const o of [-6.6, -2.2, 2.2, 6.6]) {
          heads.push(P(s - 0.2, o, 15.6))
          bar(steel, P(s - 0.7, o, 15.75), P(s + 0.7, o, 15.75), 0.42, paint)
        }
      } else {
        const f = cut ? 19 : 13.9,
          w = cut ? 19 : 13.4,
          H = cut ? 21 : 19
        lattice(P(s, q * f, -1), P(s, q * w, H), 0.95, 0.45, 9, 0.1)
        bar(steel, P(s, q * w, H - 0.4), P(s, q * (w - 4.4), H + 0.6), 0.13, paint)
        bar(steel, P(s, q * w, H - 2.4), P(s, q * (w - 4), H + 0.4), 0.07, paint)
        for (const e of [-0.9, 0.9]) {
          heads.push(P(s + e, q * (w - 4.2), H))
          bar(
            steel,
            P(s + e - 0.5, q * (w - 4.2), H + 0.2),
            P(s + e + 0.5, q * (w - 4.2), H + 0.2),
            0.4,
            paint
          )
        }
        reds.push([...P(s, q * w, H + 1.2), 2.2, 1, 0.1, 0.05])
      }
      for (const h of heads) whites.push([...h, 3.1, 1, 0.97, 0.9])
      for (const h of portal ? [heads[0], heads[3]] : heads.slice(0, 1))
        cones.push([i, h, [h[0] + 0.3, c.ground(h[0], h[2]) + 0.2, h[2] + 0.2]])
      const p = c.at(s, portal || !heads.length ? 0 : q * 8)
      towers.push({ s, n: heads.length, x: p.x, z: p.z, r: portal ? 37 : 36 })
    }
    // Each tower's pool of light as a small stamp for the light map. set() switches one, and sums where two overlap
    const {
        map,
        at: [x0, z0],
        span,
      } = ground,
      N = map.image.width,
      data = map.image.data,
      px = span / N,
      sum = new Float32Array(N * N)
    for (const t of towers) {
      t.o = []
      t.v = []
      t.on = 0
      t.was = 0
      const u = (t.x - x0) / px,
        v = (t.z - z0) / px,
        k = Math.ceil(t.r / px)
      for (let j = max(0, floor(v) - k); j <= min(N - 1, v + k); j++) {
        const from = j * N + max(0, floor(u) - k),
          w = min(N - 1, floor(u + k)) - max(0, floor(u) - k) + 1
        for (let i = 0; i < w; i++) {
          const e = (hypot((from % N) + i + 0.5 - u, j + 0.5 - v) * px) / t.r
          if (e < 1) {
            t.o.push(from + i)
            t.v.push(255 * (1 - e * e) ** 1.25)
          }
        }
      }
    }
    const set = (t, on) => {
      for (let i = 0; i < t.o.length; i++) {
        const o = t.o[i]
        sum[o] += t.v[i] * (on - t.on)
        data[o * 4 + 1] = min(255, max(0, sum[o]))
      }
      t.on = on
      map.needsUpdate = true
    }
    // What is always lit: the hill, the station by the start, the ground under the great dish
    const ear = c.at(EAR)
    for (const [x, z, r, k] of [
      [HILL.x, HILL.z, 96, 0.55],
      [ear.x, ear.z, 34, 0.8],
      [116, 96, 62, 0.5],
    ])
      (set({ o: [], v: [], on: 0 }, 0),
        (() => {
          const u = (x - x0) / px,
            v = (z - z0) / px,
            R = r / px
          for (let j = floor(v - R); j < v + R; j++)
            for (let i = floor(u - R); i < u + R; i++) {
              const e = hypot(i + 0.5 - u, j + 0.5 - v) / R
              if (e < 1 && i >= 0 && j >= 0 && i < N && j < N) {
                const o = j * N + i
                sum[o] += 255 * k * (1 - e * e) ** 1.5
                data[o * 4 + 1] = min(255, sum[o])
              }
            }
        })())
    // Shafts of light under the lamps, all in one mesh. They are in the order of the towers, so the lit ones are a range of it
    const one = cones.map(([, a, b]) => beam(a, b, 0.35, 5.4, [0.052, 0.052, 0.048])),
      shafts = one[0],
      G = new T.BufferGeometry()
    for (const [k, n] of [
      ['position', 3],
      ['normal', 3],
      ['along', 1],
    ])
      G.setAttribute(
        k,
        new T.Float32BufferAttribute(
          one.flatMap((m) => [...m.geometry.attributes[k].array]),
          n
        )
      )
    const each = one[0].geometry.attributes.position.count,
      tris = one[0].geometry.index.count
    G.setIndex(one.flatMap((m, i) => [...m.geometry.index.array].map((v) => v + i * each)))
    for (const m of one) m.geometry.dispose()
    shafts.geometry = G
    const before = [...towers, 0].map((_, i) => cones.filter((k) => k[0] < i).length * tris)
    const lamps = bulbs(whites),
      size = lamps.geometry.getAttribute('size'),
      first = []
    size.array.fill(0)
    {
      let k = 0
      for (const t of towers) {
        first.push(k)
        k += t.n
      }
    }

    // Dishes. up: where it looks. lit from below by floodlights that stand around its foot
    const big = new Skin(),
      amber = [],
      flood =
        (y0, k = 1) =>
        (p, n) => {
          const h = max(0, p[1] - y0),
            l = (0.1 + 1.0 * exp(-h * 0.035)) * (0.42 + 0.58 * max(0, 0.35 - n[1])) * k
          return [l * 0.97, l * 0.98, l * 0.92]
        }
    const frame = (up) => {
      const u = unit([up[2], 0, -up[0]])
      return [u, [up[1] * u[2] - up[2] * u[1], up[2] * u[0] - up[0] * u[2], up[0] * u[1] - up[1] * u[0]]]
    }
    const dish = (C, R, up, y0, k = 1, rings = 9, ribs = 20, under = 0.62) => {
      const [u, v] = frame(up),
        at = (r, a, e = 0) =>
          [0, 1, 2].map(
            (q) => C[q] + (u[q] * cos(a) + v[q] * sin(a)) * r * R + up[q] * (r * r * R * 0.34 + e)
          ),
        shade = flood(y0, k)
      for (const back of [0, 1])
        big.sheet(
          rings,
          ribs * 2 + 1,
          (i, j) => [
            ...at(i / (rings - 1), ((j % (ribs * 2)) / (ribs * 2)) * TAU, back ? -0.03 * R : 0),
            j / 5,
            i / 2,
          ],
          (p, n, i, j) =>
            shade(p, n).map(
              (q) =>
                q *
                (back ? under : 0.8) *
                (j % 4 === 0 || i % 4 === 0 ? 0.7 : 1) *
                (i === rings - 1 ? 1.25 : 1)
            ),
          { wrap: true, out: () => (back ? at(0, 0, R * 0.5) : at(0, 0, -R * 0.5)) }
        )
      const iron = (n, p) => {
        const l = 0.17 * k
        return [l, l, l * 1.05]
      }
      for (let j = 0; j < ribs; j++)
        for (let i = 0, m = R > 40 ? 7 : 3, w = 0.875 / m; i < m; i++)
          bar(
            big,
            at(0.12 + i * w, (j / ribs) * TAU, -0.05 * R - 0.09 * R * (1 - i / m)),
            at(0.12 + (i + 1) * w, (j / ribs) * TAU, -0.05 * R - 0.09 * R * (1 - (i + 1) / m)),
            0.009 * R,
            iron
          )
      if (R > 20)
        for (let j = 0; j < ribs * 2; j++)
          bar(
            big,
            at(1, (j / ribs) * PI, -0.015 * R),
            at(1, ((j + 1) / ribs) * PI, -0.015 * R),
            0.017 * R,
            () => [0.52 * k, 0.53 * k, 0.52 * k]
          )
      for (let q = 0; q < 3; q++) bar(big, at(0.94, (q * TAU) / 3 + 0.5), at(0, 0, R * 0.78), 0.013 * R, iron)
      bar(big, at(0, 0, R * 0.7), at(0, 0, R * 0.84), 0.055 * R, iron)
      reds.push([...at(0, 0, R * 0.88), 1.2 + R * 0.05, 1, 0.1, 0.05])
      return at
    }
    // The hill: one in the middle, seven around it, all aimed at the small bright Jupiter
    for (let i = 0; i < 8; i++) {
      const a = (i / 7) * TAU + 0.3,
        r = i < 7 ? 62 + 6 * (i % 2) : 0,
        x = HILL.x + cos(a) * r,
        z = HILL.z + sin(a) * r,
        R = i < 7 ? 14 : 25,
        y = ground.height(x, z),
        C = [x - to[0] * R * 0.1, y + R * 1.02, z - to[2] * R * 0.1]
      dish(C, R, to, y, i < 7 ? 0.95 : 1.1, 9, i < 7 ? 14 : 20)
      const n = () => {
        const l = 0.26
        return [l, l, l * 0.95]
      }
      for (let k = 0; k < 4; k++) {
        const b = (k * PI) / 2 + 0.6
        bar(
          big,
          [x + cos(b) * R * 0.42, y - 1.5, z + sin(b) * R * 0.42],
          [C[0] - to[0] * R * 0.12, C[1] - to[1] * R * 0.12, C[2] - to[2] * R * 0.12],
          R * 0.028,
          n
        )
      }
      ground.stamp(x, z, 1, 1)
    }
    // Three more down by the last bends
    for (const [x, z, R] of [
      [118, 112, 15],
      [84, 84, 10],
      [146, 78, 10],
    ]) {
      const y = ground.height(x, z)
      dish([x, y + R * 1.02, z], R, to, y, 0.9, 9, 14)
      for (let k = 0; k < 4; k++) {
        const b = (k * PI) / 2 + 0.6
        bar(
          big,
          [x + cos(b) * R * 0.42, y - 1.5, z + sin(b) * R * 0.42],
          [x - to[0] * R * 0.12, y + R * 0.98, z - to[2] * R * 0.12],
          R * 0.028,
          () => [0.26, 0.26, 0.25]
        )
      }
    }
    // The great dish: four lattice legs beside the road, and the road goes through under it
    {
      const g = ear.y,
        up = unit([to[0] * 0.8, 1.15, to[2] * 0.8]),
        hub = [ear.x, g + 24, ear.z],
        white = (n) => {
          const k = 0.3 + 0.22 * max(0, -n[1]) + 0.16 * abs(n[0])
          return [k, k, k * 0.95]
        },
        C = hub.map((v, q) => v + up[q] * 4)
      for (const [a, b] of [
        [-13, -19],
        [-13, 19],
        [13, -19],
        [13, 19],
      ]) {
        const f = P(EAR + a, b, -2)
        lattice(
          f,
          [lerp(hub[0], f[0], 0.3), g + 22.5, lerp(hub[2], f[2], 0.3)],
          1.7,
          1.0,
          10,
          0.17,
          big,
          white,
          () => [0.36, 0.055, 0.035]
        )
        reds.push([...P(EAR + a, b * 0.86, 13), 1.6, 1, 0.1, 0.05])
      }
      const ring = (r, y, k) => [hub[0] + cos((k * TAU) / 16) * r, g + y, hub[2] + sin((k * TAU) / 16) * r]
      for (let k = 0; k < 16; k++) {
        bar(big, ring(9.5, 21.5, k), ring(9.5, 21.5, k + 1), 0.35, white)
        bar(big, ring(9.5, 23.8, k), ring(9.5, 23.8, k + 1), 0.25, white)
        bar(big, ring(9.5, 21.5, k), ring(9.5, 23.8, k + 1), 0.12, white)
        bar(big, ring(9.5, 23.8, k), C, 0.16, white)
        amber.push([ring(9.55, 22.1, k + 0.2), ring(9.55, 22.1, k + 0.8), 1.0])
      }
      const at = dish(C, 46, up, g - 14, 0.74, 13, 28, 1.8)
      for (let k = 0; k < 10; k++) reds.push([...at(1.01, (k / 10) * TAU), 2.6, 1, 0.1, 0.05])
    }
    // The transmitter by the start: a guyed mast, red and white
    {
      const X = 66,
        Z = -176,
        Y = ground.height(X, Z),
        H = 150,
        mast = (k, h) => [
          X + cos((k * TAU) / 3) * lerp(4.6, 1.2, h),
          Y - 2 + h * H,
          Z + sin((k * TAU) / 3) * lerp(4.6, 1.2, h),
        ],
        stripe = (h) => (n) => {
          const k = (0.1 + 0.85 * exp(-h * 2.4)) * (0.6 + 0.4 * max(0, n[2]))
          return floor(h * 9) % 2 ? [0.55 * k, 0.075 * k, 0.045 * k] : [0.8 * k, 0.8 * k, 0.76 * k]
        }
      for (let k = 0; k < 3; k++)
        for (let i = 0; i < 24; i++) {
          bar(big, mast(k, i / 24), mast(k, (i + 1) / 24), 0.24, stripe(i / 24))
          bar(big, mast(k, i / 24), mast(k + 1, (i + 1) / 24), 0.1, stripe(i / 24))
          bar(big, mast(k, (i + 1) / 24), mast(k + 1, (i + 1) / 24), 0.08, stripe(i / 24))
        }
      for (let k = 0; k < 3; k++)
        for (const h of [0.45, 0.92]) {
          const a = (k * TAU) / 3 + PI / 3,
            r = h * 46,
            x = X + cos(a) * r,
            z = Z + sin(a) * r
          bar(big, [x, ground.height(x, z) - 0.5, z], [X, Y + h * H, Z], 0.06, () => [0.1, 0.1, 0.11])
        }
      for (const h of [0.25, 0.5, 0.75])
        for (let k = 0; k < 3; k++) reds.push([...mast(k, h), 3, 1, 0.1, 0.05])
      reds.push([X, Y + H + 1, Z, 7, 1, 0.12, 0.06])
    }
    // Huts with lit windows, half buried in the frost
    const wall = new Skin(),
      tips = [],
      hut = (x, z, yaw, w, d, h) => {
        const y = ground.height(x, z) - 0.6,
          C = cos(yaw),
          S = sin(yaw),
          at = (a, u, b) => [x + a * C - b * S, y + u, z + a * S + b * C]
        const shape = [
          [-1, 0],
          [-1, 0.72],
          [-0.72, 1],
          [0.72, 1],
          [1, 0.72],
          [1, 0],
        ]
        wall.sheet(
          2,
          6,
          (i, j) => [...at(shape[j][0] * w, shape[j][1] * h, i ? d : -d), i, j],
          (p, n) => {
            const k = 0.32 + 0.3 * max(0, n[1])
            return [k, k * 1.02, k * 1.06]
          },
          { out: () => at(0, h * 0.4, 0) }
        )
        for (const e of [-1, 1]) {
          const o = wall.p.length / 3,
            k = 0.26
          for (const [a, b] of shape) {
            wall.p.push(...at(a * w, b * h, e * d))
            wall.u.push(a, b)
            wall.c.push(k, k * 1.02, k * 1.05)
          }
          for (let j = 1; j < 5; j++) wall.i.push(o, o + j, o + j + 1)
          amber.push(
            [at(-w * 0.55, h * 0.46, e * (d + 0.04)), at(-w * 0.1, h * 0.46, e * (d + 0.04)), h * 0.2],
            [at(w * 0.12, h * 0.46, e * (d + 0.04)), at(w * 0.57, h * 0.46, e * (d + 0.04)), h * 0.2]
          )
        }
        for (const e of [-1, 1])
          for (let b = -d * 0.8; b < d * 0.7; b += 2.1)
            amber.push([at(e * (w + 0.05), h * 0.44, b), at(e * (w + 0.05), h * 0.44, b + 1.3), h * 0.18])
        bar(wall, at(w * 0.4, h, d * 0.5), at(w * 0.4, h + 3.5, d * 0.5), 0.06, () => [0.3, 0.3, 0.32])
        reds.push([...at(w * 0.4, h + 3.7, d * 0.5), 1.2, 1, 0.1, 0.05])
        tips.push([...at(0, h * 0.5, 0), 6, 0.3, 0.13, 0.03])
      }
    for (const [s, o, w, d, h, a] of [
      [34, 23, 3.2, 7, 4.2, 0],
      [52, 31, 2.6, 5, 3.6, 1.5],
      [88, -25, 3, 6, 4, 0.2],
      [330, 28, 3, 8, 4.2, 0.1],
      [352, 38, 2.6, 5, 3.4, 1.4],
      [610, 32, 3.2, 7, 4.2, 0.3],
      [735, 30, 3.4, 9, 4.6, 1.5],
      [772, 36, 2.6, 5, 3.6, 0.1],
      [1120, -30, 3, 6, 4, 0.4],
      [1192, -29, 3.4, 8, 4.6, 0],
      [1210, 34, 2.6, 5, 3.6, 1.2],
      [1470, 24, 3, 7, 4, 0],
      [1690, 28, 3, 6, 4, 0.6],
      [1880, -26, 3.2, 7, 4.2, 1.5],
      [2090, -24, 3.2, 8, 4.2, 0],
      [2112, -34, 2.6, 5, 3.6, 1.3],
    ]) {
      const p = c.at(s, o)
      if (ground.clear(p.x, p.z) > 12.6 + hypot(w, d)) hut(p.x, p.z, p.a + a, w, d, h)
    }
    for (const [x, z, a] of [
      [-18, 34, 0.4],
      [26, 30, 1.2],
      [4, -38, 0.1],
      [-94, 602, 0.3],
      [-42, 610, 1.4],
    ])
      hut(HILL.x + x, HILL.z + z, a, 3, 6, 4)
    const panes = new Skin()
    for (const [a, b, h] of amber) {
      const o = panes.p.length / 3,
        k = 0.55 + 0.75 * rnd()
      panes.p.push(...a, ...b, b[0], b[1] + h, b[2], a[0], a[1] + h, a[2])
      panes.u.push(0, 0, 1, 0, 1, 1, 0, 1)
      for (let q = 0; q < 4; q++) panes.c.push(1 * k, 0.47 * k, 0.13 * k)
      panes.i.push(o, o + 1, o + 2, o, o + 2, o + 3)
    }
    // The cutting: walls of old frost in beds, close on both sides
    const cliff = new Skin(),
      rows = [-1.5, 0, 0.8, 1.9, 2.2, 3.8, 4.1, 6, 6.4, 8.4, 10.4, 11.6]
    for (const [e, [A, B], top_] of [
      [-1, CUT, 1],
      [1, CUT, 1],
      [-1, WALL, 0.8],
    ]) {
      const M = Math.round((B - A) * 0.67),
        chip = (i, j) => {
          const q = random(floor(j / 3 + 0.6 * noise(i, j * 0.2)) * 31 + floor(i / 2) * 7 + e + 5)
          q()
          return q()
        },
        tall = (k) =>
          top_ *
          smooth(0, 0.24, k) *
          smooth(1, 0.72, k) *
          (0.74 + 0.3 * noise(k * 9, e * 7) + 0.13 * noise(k * 31, e * 3)),
        top = (k, u) => {
          const s = lerp(A, B, k)
          return [
            s,
            13.3 +
              0.9 * noise(s * 0.09, e) +
              0.9 * noise(s * 0.31, u * 0.25 + e * 4) * min(1, u * 0.4) +
              u * 0.16 +
              (1 - tall(k)) * 5,
          ]
        }
      cliff.sheet(
        rows.length + 4,
        M + 1,
        (i, j) => {
          const k = j / M,
            h = tall(k),
            u =
              i < rows.length
                ? rows[i] * (i > 1 ? h : 1)
                : 11.6 * h - [0.1, 1.4, 4, 9][i - rows.length] * (0.3 + 0.7 * h),
            [s, o0] = top(k, min(u, 11)),
            o = o0 + (i > 1 && i < rows.length ? 1.1 * chip(i, j) : 0),
            far = i < rows.length ? 0 : [2.2, 7, 15, 26][i - rows.length],
            p = c.at(s, e * (o + far)),
            y = far > 12 ? ground.height(p.x, p.z) - 1.5 : p.y + u
          return [
            p.x,
            far > 6 && far < 12 ? max(y, ground.height(p.x, p.z)) : y,
            p.z,
            s / 44,
            (u + far) / 51 + e * 0.3,
          ]
        },
        (p, n, i, j) => {
          const bed =
            i < rows.length
              ? 0.62 + 0.38 * (noise(rows[i] * 3.1, 5) * 0.5 + 0.5) - (i % 2 === 0 && i > 2 ? 0.24 : 0)
              : 1
          return FROST.map((q, w) => q * bed * (0.55 + 0.45 * max(0, n[1])) * (w < 2 ? 1 : 1.06))
        },
        {
          out: (p, i, j) => {
            const q = c.at(lerp(A, B, 0.5), e * 60)
            return [p[0] * 0 + q.x, p[1] - 30, p[2]]
          },
        }
      )
    }
    // Drifts that the wind has cut, all in one direction: a long back, and a steep side in the dark
    const drift = new Skin(),
      W = 0.52,
      wind = [sin(W), cos(W)]
    for (let n = 0, t = 0; n < 340 && t < 3000; t++) {
      const s = rnd() * c.len,
        q = rnd() < 0.5 ? -1 : 1,
        o = 14 + rnd() ** 1.7 * 46,
        p = c.at(s, q * o),
        l = 4 + rnd() * 9,
        w = 1.1 + rnd() * 2,
        h = 0.35 + rnd() ** 2 * 1.5
      if (
        ground.clear(p.x, p.z) < 13 + w ||
        ground.clear(p.x + wind[0] * l, p.z + wind[1] * l) < 13 + w ||
        ground.clear(p.x - wind[0] * l, p.z - wind[1] * l) < 13 + w ||
        (s > CUT[0] - 10 && s < CUT[1] + 10 && o < 34) ||
        (s > WALL[0] - 10 && s < WALL[1] + 10 && q < 0 && o < 34)
      )
        continue
      n++
      drift.sheet(
        9,
        5,
        (i, j) => {
          const f = i / 4 - 1,
            k = (1 - f * f) * (1 + 0.3 * noise(i * 0.9, n)),
            a = [-1.6, -0.5, 0.12, 0.34, 0.8][j] * w * (0.35 + 0.65 * k) + 0.5 * sin(f * 2 + n),
            x = p.x + wind[0] * f * l + wind[1] * a,
            z = p.z + wind[1] * f * l - wind[0] * a
          return [x, ground.height(x, z) - 0.12 + h * k * [0, 0.62, 1, 0.35, 0][j], z, x / 7, z / 7]
        },
        (P, N, i, j) =>
          FROST.map((q, k) => q * [1.05, 1.35, 1.75, 0.34, 0.42][j] * (k === 2 && j > 2 ? 1.3 : 1)),
        { out: (P) => [P[0], P[1] - 20, P[2]] }
      )
    }
    // Blades of ice in clumps, all leaning the same way
    const blade = (x, z, h, w, a) => {
      const y = ground.height(x, z) - 0.2,
        tip = [x + h * 0.3, y + h, z + h * 0.16],
        B = [0, 1, 2].map((k) => [
          x + cos(a + (k * TAU) / 3) * w * (k ? 1 : 1.8),
          y,
          z + sin(a + (k * TAU) / 3) * w * (k ? 1 : 1.8),
        ])
      for (let k = 0; k < 3; k++) {
        const A = B[k],
          D = B[(k + 1) % 3],
          o = drift.p.length / 3,
          b = 0.62 + 0.5 * rnd()
        drift.p.push(...A, ...tip, ...D)
        drift.u.push(A[0] * 0.1, y * 0.1, x * 0.1, y * 0.1 + 0.3, D[2] * 0.1, y * 0.1)
        drift.c.push(...[0.3, 1.7, 0.3].flatMap((q) => FROST.map((v) => v * b * q)))
        drift.i.push(o, o + 1, o + 2)
      }
    }
    for (let n = 0; n < 230; n++) {
      const s = rnd() * c.len,
        q = rnd() < 0.5 ? -1 : 1,
        o = 13.5 + rnd() ** 2.2 * 34,
        large = rnd() ** 1.7
      for (let k = 0; k < 9; k++) {
        const p = c.at(s + (rnd() - 0.5) * 7, q * (o + (rnd() - 0.5) * 4)),
          h = 0.4 + large * 3 * rnd() + rnd() * 0.7
        if (
          ground.clear(p.x, p.z) > 12.6 + h * 0.42 &&
          !(s > CUT[0] - 10 && s < CUT[1] + 10) &&
          !(q < 0 && s > WALL[0] - 10 && s < WALL[1] + 10)
        )
          blade(p.x, p.z, h, 0.12 + h * 0.12, rnd() * TAU)
      }
    }
    // Glitter: crystals on the frost, each a small mirror that flashes for a moment, only where a lamp shines
    const g = new T.BufferGeometry(),
      pos = [],
      dir = []
    for (let n = 0; n < 20000; n++) {
      const p = c.at(rnd() * c.len, (rnd() < 0.5 ? -1 : 1) * (11.6 + rnd() ** 1.7 * 32))
      pos.push(p.x, ground.height(p.x, p.z) + 0.06 + (rnd() < 0.3 ? rnd() * 0.6 : 0), p.z)
      dir.push(rnd() * TAU, rnd() * TAU, rnd() * TAU, 0.4 + rnd() ** 3 * 1.6)
    }
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    g.setAttribute('dir', new T.Float32BufferAttribute(dir, 4))
    const glint = new T.Points(
      g,
      new T.ShaderMaterial({
        name: 'glint',
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        uniforms: { uMap: { value: map }, uAt: { value: new T.Vector3(x0, z0, 1 / span) } },
        vertexShader: `uniform sampler2D uMap;uniform vec3 uAt;attribute vec4 dir;varying vec3 k;void main(){
        vec4 mvPosition=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mvPosition;vec3 v=position-cameraPosition;float l=length(v);v/=l;
        float s=sin(v.x*41.+dir.x)*sin(v.y*67.+dir.y)*sin(v.z*41.+dir.z);s=smoothstep(.38,.85,abs(s))+.03;
        float lit=texture2D(uMap,(position.xz-uAt.xy)*uAt.z).g;k=mix(vec3(.80,.90,1.),vec3(1.,.93,.82),fract(dir.x*3.))*s*lit*smoothstep(150.,50.,l)*3.4;
        gl_PointSize=clamp(dir.w*90./gl_Position.w*projectionMatrix[1][1],2.,9.)*step(.004,s*lit);}`,
        fragmentShader:
          'varying vec3 k;void main(){vec2 q=abs(gl_PointCoord*2.-1.);float r=length(q);gl_FragColor=vec4(k*(smoothstep(.9,.0,r)+.5*smoothstep(.16,.0,min(q.x,q.y))*(1.-r)),1.);}',
      })
    )
    glint.frustumCulled = false
    // Far behind the ridge the sky holds a last warm light
    const dusk = new T.Mesh(
      new T.CylinderGeometry(1, 1, 1.1, 64, 8, true),
      new T.ShaderMaterial({
        name: 'dusk',
        side: T.BackSide,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        vertexShader:
          'varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=p.xyww;gl_Position.z*=.99999;}',
        fragmentShader:
          'varying vec3 d;void main(){vec3 v=normalize(d);float a=max(0.,dot(normalize(v.xz),vec2(-.45,-.893))*.5+.5),e=max(0.,v.y+.01),b=max(0.,dot(normalize(v.xz),vec2(.6,.8))*.5+.5);vec3 c=vec3(1.,.42,.13)*(.26*exp(-e*20.)*pow(a,7.)+.06*exp(-e*7.)*pow(a,4.))+vec3(.9,.38,.14)*.13*exp(-e*22.)*pow(b,9.);gl_FragColor=vec4(pow(c,vec3(.75)),1.);}',
      })
    )
    dusk.frustumCulled = false
    dusk.renderOrder = -1
    dusk.userData.far = true
    dusk.name = 'moons'
    const blocks = new Skin()
    boulders(
      blocks,
      ground,
      rnd,
      strew(c, rnd, 170, 15, 75, 5).filter((p) => hypot(p[0] - HILL.x, p[1] - HILL.z) > 112),
      (p, n, b) => glow(n, 0.62 + b * 0.3)
    )
    const tall = big.mesh(
        new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, name: 'steel' }),
        'steel'
      ),
      lit = plain(panes, 'windows')
    tall.userData.raw = lit.userData.raw = true
    scene.add(
      ground.mesh,
      plain(steel, 'steel'),
      tall,
      lit,
      wall.mesh(ice(0.3), 'huts'),
      cliff.mesh(ice(1.4, strata(1)), 'cliff'),
      drift.mesh(ice(0.5), 'frost'),
      blocks.mesh(ice(0.9), 'rock'),
      shafts,
      lamps,
      bulbs(reds),
      bulbs(tips),
      glint,
      dusk,
      discs([[[-0.62, 0.26, -1], 0.22, 0.7, 0.62, 0.5]])
    )
    const speed = c.data.signal,
      home = c.len - 60
    return {
      ground,
      day: [0, 0, 0],
      dark: [0.04, 0.05, 0.078],
      glow: [1.95, 1.93, 1.8],
      beam: 3.6,
      bend: 1 / 11000,
      dust: 420,
      tick(t, race) {
        // On the grid every lamp is lit. At the start they all go out and the wave sets off, never further ahead than 300 m, never nearer than 40
        const run = race && race.time > 0,
          s = race ? race.player.s : 0,
          wave = (t * 75) % (c.len + 420),
          reach = run ? clamp(115 + speed * max(0, race.time - 1.1) - s, 40, 300) : 0
        let a = -1,
          b = -1,
          change = false
        towers.forEach((k, i) => {
          const d = k.s - s,
            want = race
              ? !run || (d > -50 && d < reach) || (k.s > home && s < 60)
              : k.s < 60 || (k.s < wave && k.s > wave - 420)
          if (want && !k.was) k.from = run || !race ? t : -9
          k.was = want
          const on = want ? (t - k.from < 0.09 ? 0.35 : 1) : 0
          if (on !== k.on) {
            set(k, on)
            change = true
            for (let j = 0; j < k.n; j++) size.setX(first[i] + j, on ? 3.1 * (on === 1 ? 1 : 0.7 + on) : 0)
          }
          if (on && (!run || (d > -60 && d < 310))) {
            if (a < 0) a = i
            b = i
          }
        })
        if (change) size.needsUpdate = true
        if (a < 0) G.setDrawRange(0, 0)
        else G.setDrawRange(before[a], before[b + 1] - before[a])
      },
    }
  },

  // Pasiphae: a crust broken into thick plates, rust on top and frost inside, heeled over one after the other like the decks of sinking
  // ships. The road runs from plate to plate. High side: a ramp, and the gap below. Low side: down a fallen slab to the launch strip.
  decks(scene, c) {
    const sun = unit([0.66, 0.5, 0.56]),
      rnd = random(6417),
      dark = [0.026, 0.034, 0.052],
      tilt = [(sun[0] / sun[1]) * 0.42, (sun[2] / sun[1]) * 0.42]
    const lit = daylight(sun, [1.14, 1.05, 0.93], 2.5, dark),
      RUST = [0.185, 0.064, 0.037],
      FROST = [0.8, 0.87, 0.9],
      THICK = 17
    const inside = (x, z) => {
      let k = 0
      for (const f of FLEETS) {
        const d = z * f.dir,
          q = abs(x - f.x)
        k = max(k, smooth(f.from + 34, f.from + 52, d) * smooth(f.end + 2, f.end - 14, d) * smooth(96, 78, q))
      }
      return k
    }
    const rock = (o) =>
      stone(c, {
        tilt: o.tilt ?? [0, 0],
        rough: o.rough ?? 0.9,
        options: { map: chalky(), side: T.DoubleSide },
      })
    const grain = (x, z) => 0.86 + 0.36 * fbm(x * 0.05, z * 0.05) + 0.16 * noise(x * 0.4, z * 0.4)
    const ground = land(c, {
      sun,
      sharp: 12,
      material: rock({ tilt }),
      rise: (x, z, d) =>
        (1 - inside(x, z)) *
        (8 * fbm(x * 0.012 + 5, z * 0.012) +
          2.2 * fbm(x * 0.05, z * 0.05) +
          32 * smooth(64, 90, d) * max(0, 0.05 + fbm(x * 0.015 + 1, z * 0.015))),
      paint: (x, y, z, n) =>
        lit(n, 1, grain(x, z)).map((v, i) => v * RUST[i] * 1.1 * lerp(1, [0.1, 0.2, 0.34][i], inside(x, z))),
    })
    // The light map was made from the plates as the physics knows them. Now the land under them sinks into the dark
    {
      const p = ground.mesh.geometry.attributes.position
      for (let i = 0; i < p.count; i++) {
        const k = inside(p.getX(i), p.getZ(i))
        if (k) p.setY(i, p.getY(i) - k * (40 + 6 * noise(p.getX(i) * 0.05, p.getZ(i) * 0.05)))
      }
    }
    const skin = new Skin(),
      rim = new Skin()
    // A broken face: rust on top, frost below it (its beds are in the map), darker further down
    const face = (n, deep, run, thick = THICK) => {
      const w = deep + 0.8 * noise(run * 0.1, 3) + 0.5 * noise(run * 0.7, 8),
        k = smooth(1.2, 1.9, w),
        l = lit(n, 1, 1),
        low = smooth(thick * 0.6, thick * 2, deep),
        b = 0.85 + 0.35 * noise(run * 0.09, deep * 0.12)
      return [0, 1, 2].map(
        (j) => l[j] * lerp(RUST[j] * 1.3, FROST[j] * 0.62 * b * lerp(1, [0.05, 0.08, 0.14][j], low), k)
      )
    }
    const ledge = (deep, run) => {
      const b = deep * 0.62 + 0.6 * noise(run * 0.1, 3),
        i = floor(b)
      const j = floor(run * 0.21 + 0.6 * noise(i * 1.7, 2)),
        s = random(i * 131 + j * 17 + 9)
      s()
      return 0.9 * noise(i * 5.1, run * 0.1) + (s() < 0.2 ? -1.15 : 1.15 * (s() - 0.5))
    }
    const L = [0, 0.9, 1.9, 2.1, 3.6, 3.8, 5.6, 5.8, 8, 8.2, 11, 11.2, 14, THICK, THICK + 3, 38]
    const EDGE = 14.2,
      cols = [-1, -0.93, -0.86]
        .map((k) => k * EDGE)
        .concat(
          [-10.8, -5, 0, 5, 10.8],
          [0.86, 0.93, 1].map((k) => k * EDGE)
        ),
      open = c.data.open
    FLEETS.forEach((f, fi) =>
      f.heel.forEach((_, i) => {
        const a = i ? f.lips[i - 1] : f.from + 16,
          b = f.lips[i] ?? f.end + 34,
          last = i === f.lips.length,
          seed = i * 7 + fi * 31 + 3
        const X = (q) => f.x - q * f.dir,
          Z = (d) => d * f.dir,
          wide = (d, e) => 1.03 + 0.15 * noise(d * 0.045, seed + e) + 0.07 * noise(d * 0.19, seed + 4 + e)
        // Where a plate begins and ends: ragged, and a clear gap before the next one
        const near = (q) => a + (i ? 16 + 3.2 * noise(q * 0.16, seed) + 1.3 * noise(q * 0.6, seed + 2) : 0),
          far = (q) => b + (last ? 0 : 1.2 + 1.5 * noise(q * 0.17, seed + 9) + 0.9 * noise(q * 0.7, seed + 3))
        const top = (d, q) =>
          c.ground(X(q), Z(d)) - 0.22 - 0.5 * smooth(11.4, 14.5, abs(q)) * (0.6 + noise(d * 0.3, q * 0.3))
        // Past the lip the ground already falls to the next plate, so a plate's own end keeps the height of its lip; and the next one its own
        const y = (d, q) => (!last && d > b ? top(b - 0.2, q) - 0.02 * (d - b) : top(d, q)),
          R = Math.round((b - a) / 4),
          D = (r, q) => lerp(near(q), far(q), r / R)
        skin.sheet(
          R + 1,
          cols.length,
          (r, k) => {
            const q0 = cols[k],
              d = D(r, q0),
              q = abs(q0) > 11 ? q0 * wide(d, q0 > 0 ? 0 : 50) : q0
            return [X(q), y(d, q), Z(d), X(q) / 9, Z(d) / 9]
          },
          (p, n) => lit(n, 1, grain(p[0], p[2])).map((v, j) => v * RUST[j] * 1.12),
          { out: (p) => [p[0], p[1] - 40, p[2]] }
        )
        const wall = (count, at, out, side) =>
            rim.sheet(
              L.length,
              count,
              (r, k) => {
                const [d, q] = at(k),
                  run = d + q * 1.7,
                  o = out,
                  u = L[r] ? ledge(L[r], run + seed * 9) - 0.1 * max(0, L[r] - THICK) : 0
                return [
                  X(q + o[1] * u),
                  y(d, q) - L[r] + 0.02,
                  Z(d + o[0] * u),
                  run / 44,
                  L[r] / 51 + seed * 0.13,
                ]
              },
              (p, n, r, k) => {
                const [d, q] = at(k)
                return face(n, L[r], d + q * 1.7 + seed * 9)
              },
              {
                out: (p) => {
                  const d = p[2] * f.dir,
                    m = (a + b) / 2
                  return side ? [f.x, p[1], p[2]] : [p[0], p[1], Z(m + (d - m) * 0.2)]
                },
              }
            ),
          W = R * 2 + 1,
          E = 41
        for (const e of [-1, 1])
          wall(
            W,
            (k) => {
              const d = lerp(near(EDGE * e), far(EDGE * e), k / (W - 1))
              return [d, EDGE * e * wide(d, e > 0 ? 0 : 50)]
            },
            [0, e],
            true
          )
        const ends = (v, o) =>
          wall(
            E,
            (k) => {
              const q = lerp(-EDGE, EDGE, k / (E - 1)),
                d = v(q)
              return [d, q * (abs(q) > 11 ? wide(d, q > 0 ? 0 : 50) : 1)]
            },
            [o, 0],
            false
          )
        if (i) ends(near, -1)
        if (!last) ends(far, 1)
      })
    )
    // In the gaps. Low side: a fallen slab of frost, rough, with arrows. High side: a steel net over the drop, for those who come up short
    const steel = new Skin(),
      mark = new Skin(),
      tips = [],
      iron = (n) => {
        const l = max(0, dot(n, sun))
        return [0.34 * l + 0.05, 0.33 * l + 0.055, 0.31 * l + 0.07]
      },
      E = (s, o, y) => {
        const p = c.at(s, o)
        return [p.x, p.y + y, p.z]
      }
    const AMBER = [0.62, 0.3, 0.07],
      PALE = [0.4, 0.44, 0.46],
      arrow = (s, o, col) => {
        for (const [A, B, C] of [
          [
            [s, o - 1.7],
            [s + 1.9, o],
            [s + 3.1, o],
          ],
          [
            [s, o - 1.7],
            [s + 3.1, o],
            [s + 1.2, o - 1.7],
          ],
          [
            [s, o + 1.7],
            [s + 3.1, o],
            [s + 1.9, o],
          ],
          [
            [s, o + 1.7],
            [s + 1.2, o + 1.7],
            [s + 3.1, o],
          ],
        ]) {
          const k = mark.p.length / 3
          for (const [u, v] of [A, B, C]) {
            mark.p.push(...E(u, v, 0.05))
            mark.u.push(0, 0)
            mark.c.push(...col)
          }
          mark.i.push(k, k + 1, k + 2)
        }
      }
    open.forEach(([a, b], n) => {
      const j = c.jumps[n],
        q = Math.sign(j.x),
        W = c.road.half(j.s) + 0.8
      const lay = (v, o) => {
          const p = c.at(v, o)
          return [p.x, p.y - 0.3, p.z]
        },
        C = 13,
        R = 15,
        wob = (u, e) => 0.55 * noise(u * 3.1, n + e) + 0.25 * noise(u * 9, n + e)
      const spot = (r, k, drop) => {
        const v = lerp(a - 1.6, b + 1.6, r / R),
          o = -q * lerp(-0.2 + wob(r / R, 2), 10.6 + wob(r / R, 5), k / (C - 1)),
          p = lay(v, o)
        return [p[0], p[1] - drop + 0.04 * noise(v, o), p[2], p[0] / 7, p[2] / 7]
      }
      skin.sheet(
        R + 1,
        C,
        (r, k) => spot(r, k, 0),
        (p, N) => lit(N, 1, 0.62 + 0.22 * noise(p[0] * 0.5, p[2] * 0.5)).map((v, i) => v * FROST[i] * 0.8),
        { out: (p) => [p[0], p[1] - 40, p[2]] }
      )
      for (const k of [0, C - 1])
        rim.sheet(
          6,
          R + 1,
          (h, r) => {
            const p = spot(r, k, [0, 0.7, 1.5, 2.4, 3.4, 4.2][h]),
              x = c.at(a, -q * 5)
            return [p[0], p[1], p[2], r * 0.04, h * 0.03 + n * 0.21]
          },
          (p, N, h, r) => face(N, 2.6 + h * 1.5, r * 1.6 + n * 40, 9),
          {
            out: (p) => {
              const m = c.at((a + b) / 2, -q * 5)
              return [lerp(m.x, p[0], 0.0), p[1], p[2]]
            },
          }
        )
      for (let v = a - 1; v <= b + 1.5; v += 1.1) {
        const r = q > 0 ? [0.35, W] : [-W, -0.35]
        bar(steel, lay(v, r[0]), lay(v, r[1]), 0.035, iron)
      }
      for (let o = 0.35; o <= W + 0.1; o += 1.05)
        for (let v = a - 1; v < b; v += (b - a + 2) / 5)
          bar(steel, lay(v, q * o), lay(v + (b - a + 2) / 5, q * o), o < 0.4 || o > W - 1 ? 0.12 : 0.03, iron)
      // Two lines, marked before the lip: amber up to the ramp, frost white down to the slab
      for (const d of [58, 46, 34]) arrow(j.s - d, j.x, AMBER)
      for (const d of [46, 34, 22, 10]) arrow(j.s - d, -j.x, PALE)
      for (const d of [3, 9, 15]) arrow(j.s + d, -j.x, [0.55, 0.12, 0.05])
      for (let k = 0; k < 6; k++) tips.push([...E(j.s - 3 - k * 8, q * 10.0, 0.5), 1.5, 1, 0.6, 0.18])
      const foot = E(j.s - 1, q * 13.2, -2),
        head = E(j.s + 1.5, q * 12.8, 13)
      bar(steel, foot, head, 0.2, iron)
      bar(steel, head, E(j.s - 26, q * 14, -0.6), 0.05, iron)
      tips.push([...head, 3, 1, 0.55, 0.16])
    })
    // Posts with a cable along the open edges
    for (const [q, from, to] of c.data.road.edges.filter((e) => e[3] === 'slab'))
      for (let s = from + 12, k = 0; s < to - 14; s += 9, k++) {
        const gap = (v) => open.some(([a, b]) => v > a - 3 && v < b + 3)
        if (gap(s)) continue
        const w = c.road.half(s) + 2.25,
          v = c.road.half(s + 9) + 2.25
        bar(steel, E(s, q * w, -1), E(s, q * w, 1.0), 0.085, iron)
        if (s + 9 < to - 14 && !gap(s + 9) && !gap(s + 5))
          for (const y of [0.55, 0.95]) bar(steel, E(s, q * w, y), E(s + 9, q * v, y), 0.03, iron)
        if (k % 2) tips.push([...E(s, q * w, 1.1), 0.75, 1, 0.93, 0.8])
      }
    // Loose plates, resting against each other and against the decks. An outline of a few long breaks, a layered edge
    const chips = [],
      tops = []
    const slab = (x, y, z, yaw, pitch, roll, l, w, thick) => {
      const m = new T.Matrix4().makeRotationFromEuler(new T.Euler(pitch, yaw, roll, 'YXZ')),
        v = new T.Vector3(),
        seed = rnd() * 90,
        go = (a, b, h) => {
          v.set(a, h, b).applyMatrix4(m)
          return [x + v.x, y + v.y, z + v.z]
        }
      tops.push([m.clone().invert(), x, y, z, l, w, m.elements[4], m.elements[5], m.elements[6]])
      const n = 6 + floor(rnd() * 3),
        P = Array.from({ length: n }, (_, i) => {
          const a = ((i + 0.15 + 0.7 * rnd()) / n) * TAU,
            k = 0.86 + 0.26 * rnd()
          return [cos(a) * w * k * 1.1, sin(a) * l * k * 1.1]
        }),
        J = l > 60 ? 72 : 44
      const edge = (j) => {
        const t = ((j % J) / J) * n,
          i = floor(t),
          f = t - i,
          A = P[i],
          B = P[(i + 1) % n],
          g = hypot(B[0] - A[0], B[1] - A[1]),
          e = 1.3 * noise(t * 2.7, seed) + 0.8 * noise(t * 8, seed + 3)
        return [lerp(A[0], B[0], f) - ((B[1] - A[1]) / g) * e, lerp(A[1], B[1], f) + ((B[0] - A[0]) / g) * e]
      }
      for (const up of [1, -1])
        skin.sheet(
          4,
          J + 1,
          (i, j) => {
            const [a, b] = edge(j),
              k = i ? i / 3 : 0.002
            return [
              ...go(
                a * k,
                b * k,
                up > 0 ? 1.0 * noise(a * k * 0.08 + seed, b * k * 0.08) * (1 - k ** 6) : -thick
              ),
              (a * k) / 7,
              (b * k) / 7,
            ]
          },
          (p, N) => {
            const t = lit(N, 1, grain(p[0] + p[1], p[2]))
            return up > 0
              ? t.map((v, q) => v * RUST[q] * 1.12)
              : t.map(
                  (v, q) =>
                    v *
                    FROST[q] *
                    (0.3 +
                      0.22 * abs(fbm(p[0] * 0.05 + seed, p[1] * 0.09 + p[2] * 0.03)) +
                      0.1 * smooth(0.1, 0.0, abs(noise(p[0] * 0.045, p[1] * 0.06 + seed))) * -1)
                )
          },
          { wrap: true, out: () => go(0, 0, up > 0 ? -60 : 60) }
        )
      const H = [0, 0.9, 2, 3.7, 3.9, 5.7, 8, 8.2, 11].filter((h) => h < thick - 0.5).concat(thick)
      rim.sheet(
        H.length,
        J + 1,
        (i, j) => {
          const [a, b] = edge(j),
            r = hypot(a, b),
            s = H[i] && i < H.length - 1 ? ledge(H[i], (j % J) * 2.1 + seed * 9) / r : 0
          return [...go(a * (1 + s), b * (1 + s), -H[i]), j * 0.055, H[i] / 51 + seed]
        },
        (p, N, i, j) => face(N, H[i], (j % J) * 2.1 + seed * 9, thick * 2),
        { wrap: true, out: () => go(0, 0, -H[floor(H.length / 2)]) }
      )
    }
    // One stands on its edge by the first corner, as high as a ship going down by the bow
    slab(-78, 40, -672, -0.72, 1.02, 0.16, 84, 48, 30)
    // A wrack of them on both sides of the decks, sunk in the gap, leaning on the next
    for (const f of FLEETS)
      for (const e of [-1, 1])
        for (let d = f.from + 48, k = 0; d < f.end - 10; d += 27 + rnd() * 9, k++) {
          const q = e * (37 + rnd() * 8 + (k % 2) * 15),
            l = 17 + rnd() * 13,
            w = 14 + rnd() * 9,
            x = f.x - q * f.dir,
            z = d * f.dir
          if (c.project(x, z).d < w + 17) continue
          slab(
            x,
            c.ground(f.x, z) - 11 + rnd() * 8 + (k % 2) * 8,
            z,
            rnd() * 0.9 - 0.45,
            (rnd() < 0.5 ? -1 : 1) * (0.16 + rnd() * 0.5),
            e * -f.dir * (0.25 + rnd() * 0.45) * (k % 3 ? 1 : -0.7),
            l,
            w,
            11 + rnd() * 7
          )
        }
    for (const [x, z, yaw, pitch, l, w, sink] of [
      [-150, -560, 1.2, -0.72, 62, 40, 8],
      [160, -392, 0.2, -0.7, 40, 28, 8],
      [156, -190, 2.4, -0.52, 38, 30, 4],
      [-150, -90, 1.9, -0.5, 44, 34, 2],
      [462, -420, -1.3, -0.75, 56, 40, 10],
      [462, -120, -2.0, -0.6, 48, 38, 6],
      [235, -690, 0.5, -0.85, 40, 30, 10],
      [60, 275, 2.9, -0.7, 50, 34, 8],
      [250, 190, 2.2, -0.55, 34, 26, 4],
      [420, 60, -0.6, -0.6, 42, 30, 6],
    ])
      if (c.project(x, z).d > max(w, l) * 0.8 + 16)
        slab(
          x,
          ground.height(x, z) + sink + (inside(x, z) ? 30 : 0),
          z,
          yaw,
          pitch,
          (rnd() - 0.5) * 0.4,
          l,
          w,
          14
        )
    // Rubble, rust and frost, off the decks
    const heap = new Skin()
    strew(c, rnd, 300, 15, 60, 4.5).forEach((s, k) => {
      if (inside(s[0], s[1]) > 0) return
      boulders(heap, ground, rnd, [s], (p, n, b) =>
        lit(n, 1, 1 + b * 0.2).map((v, j) => v * (k % 3 ? RUST[j] * 1.05 : FROST[j] * 0.62))
      )
    })
    // Rubble at the foot of a plate: it lies where another plate's top catches it
    tops.forEach(([, X, Y, Z, l, w, a, , b], i) => {
      if (l > 60) return
      for (let n = 0, k = 0; n < 120 && k < 11; n++) {
        const f = rnd() * TAU,
          x = X + cos(f) * w * (1.0 + rnd() * 0.5),
          z = Z + sin(f) * l * (1.0 + rnd() * 0.5),
          s = 0.4 + rnd() ** 2 * 2
        let y = -1e9
        tops.forEach(([I, A, B, C, L, W, nx, ny, nz], j) => {
          if (j === i || ny < 0.86) return
          const h = B - (nx * (x - A) + nz * (z - C)) / ny,
            v = new T.Vector3(x - A, h - B, z - C).applyMatrix4(I)
          if ((v.x / W) ** 2 + (v.z / L) ** 2 < 0.42) y = max(y, h)
        })
        if (y > -1e8 && y > c.ground(x, z) - 14 && c.project(x, z).d > 17 + s * 2) {
          chips.push([x, z, s, y - s * 0.25])
          k++
        }
      }
    })
    for (const [x, z, s, y] of chips) {
      const k = rnd()
      boulders(heap, { clear: () => 99, height: () => y, stamp() {} }, rnd, [[x, z, s]], (p, n, b) =>
        lit(n, 1, 1 + b * 0.2).map((v, j) => v * (k < 0.72 ? RUST[j] * 1.05 : FROST[j] * 0.55))
      )
    }
    const own = (m) => {
        m.userData.own = true
        return m
      },
      metal = plain(steel, 'steel'),
      lines = own(
        mark.mesh(new T.MeshBasicMaterial({ vertexColors: true, name: 'steel', side: T.DoubleSide }), 'paint')
      )
    metal.userData.raw = true
    scene.add(
      ground.mesh,
      skin.mesh(rock({ tilt: tilt.map((v) => v * 0.7) }), 'decks'),
      own(rim.mesh(stone(c, { rough: 1.5, options: { map: strata(), side: T.DoubleSide } }), 'faces')),
      heap.mesh(rock({}), 'rock'),
      metal,
      lines,
      star(sun),
      bulbs(tips),
      discs([
        [[-0.55, 0.26, -1], 0.4, 0.8, 0.78, 0.7],
        [[0.75, 0.34, -1], 0.28, 0.8, 0.66, 0.5],
      ])
    )
    return { ground, sun, day: [1.42, 1.32, 1.2], dark: [0.045, 0.052, 0.072], beam: 1.3, bend: 1 / 4400 }
  },
}
