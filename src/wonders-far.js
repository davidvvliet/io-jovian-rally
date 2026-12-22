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
import { FLEETS } from './places-far.js'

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
let layers
const strata = () => {
  if (layers) return layers
  const W = 128,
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
        [222 * g * q * lerp(1, 0.86, s), 222 * g * q * lerp(1, 0.58, s), 224 * g * q * lerp(1, 0.42, s), 255],
        (y * W + x) * 4
      )
    }
  layers = new T.DataTexture(d, W, H)
  layers.colorSpace = T.SRGBColorSpace
  layers.wrapS = layers.wrapT = T.RepeatWrapping
  layers.generateMipmaps = true
  layers.minFilter = T.LinearMipmapLinearFilter
  layers.magFilter = T.LinearFilter
  layers.anisotropy = 4
  layers.needsUpdate = true
  return layers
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
