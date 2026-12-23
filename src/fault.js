// The faults of Io's tide and what one sees of them. Built once from the numbers in tide.js, moved in the vertex shader (see tide-view.js).
//   const f=new Fault(scene,course)
//   f.tick(t)      race time, or null for no tide
// Four parts: the broken face of basalt columns with a rim of asphalt on top, the cracks in the road, the glassy skin that the lava leaves on
// the low road, and steam with grit that comes out before the ground moves.
// Everything is laid out in s, metres of the lap, and X, metres from the fault towards the low side.
import * as T from 'three'
import { SPLITS, CLOCK, warn, deep, ember, stand, signal, barred, beat, pulse, wave } from './tide.js'
import { HALF } from './course.js'
import { surfaceMaterial } from './surface.js'
import { clamp, finishBuild, lerp, random, TAU, makeCanvas } from './mesh.js'
import { puffs, PUFFS } from './puffs.js'
const heat = { value: new T.Vector4() } // x: warning, y: lava on the low road, z: embers, w: clock
const blow = { value: new T.Vector2() } // the wave of radiation, 0..1, and its clock
const spurt = { value: new T.Vector2(9, 0) } // s since the block began to rise, 1 while that is so
const ease = (u) => {
  u = clamp(u)
  return u * u * (3 - 2 * u)
}
const sun = [-0.85, 0.48, 0.21].map((v) => v / Math.hypot(0.85, 0.48, 0.21))

// Value noise that repeats after n cells
function grid(n, seed) {
  const r = random(seed),
    d = Float32Array.from({ length: n * n }, () => r())
  return (x, y) => {
    const i = Math.floor(x),
      j = Math.floor(y),
      a = ease(x - i),
      b = ease(y - j),
      q = (k, l) => d[(((k % n) + n) % n) + (((l % n) + n) % n) * n]
    return lerp(lerp(q(i, j), q(i + 1, j), a), lerp(q(i, j + 1), q(i + 1, j + 1), a), b)
  }
}
const texture = (d, w, h) => {
  const m = new T.DataTexture(d, w, h)
  m.wrapS = m.wrapT = T.RepeatWrapping
  m.generateMipmaps = true
  m.minFilter = T.LinearMipmapLinearFilter
  m.magFilter = T.LinearFilter
  m.anisotropy = 8
  m.needsUpdate = true
  return m
}

// Freshly broken basalt, painted: four columns side by side, 4 m of height. Colour in rgb, the joints between the columns in a.
let rock
function basalt() {
  if (rock) return rock
  const W = 512,
    H = 512,
    d = new Uint8Array(W * H * 4),
    r = random(77),
    A = grid(64, 5),
    B = grid(32, 9),
    cuts = [0, 1, 2, 3].map(() => {
      const a = []
      let y = r() * 70
      while (y < H - 34) {
        a.push([y, (r() - 0.5) * 0.42])
        y += 130 + r() * 220
      }
      return a
    })
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const c = x >> 7,
        u = (x & 127) / 128,
        e = Math.min(u, 1 - u),
        g = A(x / 8, y / 8) * 0.45 + A(x / 2, y / 8) * 0.4 + B(x / 16, y / 16) * 0.5
      let l = 0.34 + 0.3 * (g - 0.67)
      l += 0.17 * Math.exp(-(((e - 0.075) / 0.03) ** 2)) * (0.45 + 0.8 * A(x / 16, y / 8)) // worn light along the edges
      l *= 1 - 0.72 * Math.exp(-((e / 0.03) ** 2)) // dark joint
      let cut = 0
      for (const [at, s] of cuts[c]) {
        const k = y - at - s * (u - 0.5) * 128 + 4 * (A(x / 8, c * 7) - 0.5)
        if (Math.abs(k) < 16) {
          l += k > 0 ? 0.13 * Math.exp(-k / 3.2) : -0.03 * Math.exp(k / 5)
          if (Math.abs(k) < 2.1) l *= 0.5
          cut = Math.max(cut, Math.exp((-k * k) / 18))
        }
      }
      // Rust runs down from the cross joints, sulphur sits in the corners
      const rust = clamp((B(x / 16 + 3, y / 64) - 0.52) * 3) * clamp(1.2 - e * 3) * 0.8,
        yellow = clamp((B(x / 16 + 11, y / 32 + 5) - 0.62) * 5) * clamp(1.15 - e * 6.5) * 0.8
      const o = 4 * (x + y * W),
        v = l * 200
      d[o] = clamp(v * (0.97 + 0.55 * rust + 0.75 * yellow) + 16 * rust + 34 * yellow, 0, 255)
      d[o + 1] = clamp(v * (0.96 - 0.02 * rust + 0.5 * yellow) + 3 * rust + 24 * yellow, 0, 255)
      d[o + 2] = clamp(v * (1.05 - 0.42 * rust - 0.35 * yellow), 0, 255)
      d[o + 3] =
        255 *
        clamp(
          Math.exp(-((e / 0.034) ** 2)) * (0.35 + A(x / 16 + 9, y / 32)) +
            cut * 0.55 * clamp(B(x / 32, y / 16 + 3) * 2 - 0.7)
        )
    }
  rock = texture(d, W, H)
  rock.anisotropy = 16
  rock.colorSpace = T.SRGBColorSpace
  return rock
}
// Cooled lava glass, 9 m. r, g: slope of the ropes, b: how light, a: cracks
let glass
function obsidian() {
  if (glass) return glass
  const N = 512,
    h = new Float32Array(N * N),
    k = new Float32Array(N * N),
    d = new Uint8Array(N * N * 4),
    A = grid(8, 31),
    B = grid(16, 8),
    C = grid(64, 4),
    D = grid(32, 17)
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const u = x / N,
        v = y / N,
        w = A(u * 8, v * 8),
        z = B(u * 16 + w * 2, v * 16),
        lobe = A(u * 8 + 3, v * 8 + 5)
      const rope = 0.5 + 0.5 * Math.sin(TAU * (v * 9 + w * 2.6 + z * 0.8)),
        flat = ease((lobe - 0.38) * 4)
      h[x + y * N] = (rope * rope * 0.75 + 0.16 * C(u * 64, v * 64)) * flat + 0.1 * D(u * 32, v * 32)
      // cracks where two noises meet: long, thin, branching
      const p = Math.abs(B(u * 16 + 5, v * 16 + 9) + 0.35 * D(u * 32, v * 32) - 0.68),
        q = Math.abs(A(u * 8 + w, v * 8 + 2) + 0.25 * D(u * 32 + 7, v * 32) - 0.62)
      k[x + y * N] = clamp(1 - Math.min(p, q * 0.8) * 26)
    }
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const i = x + y * N,
        X = y * N,
        o = i * 4
      d[o] = clamp(128 + (h[((x + 1) % N) + X] - h[((x + N - 1) % N) + X]) * 620, 0, 255)
      d[o + 1] = clamp(128 + (h[x + ((y + 1) % N) * N] - h[x + ((y + N - 1) % N) * N]) * 620, 0, 255)
      d[o + 2] = 255 * clamp(h[i])
      d[o + 3] = 255 * k[i] ** 2
    }
  return (glass = texture(d, N, N))
}
// What a hand sees of the broken stone, 35 cm: pits, crystals, chisel marks. r, g: slope, b: height
let grains
function grain() {
  if (grains) return grains
  const N = 256,
    h = new Float32Array(N * N),
    d = new Uint8Array(N * N * 4),
    A = grid(9, 61),
    B = grid(27, 62),
    C = grid(80, 63),
    D = grid(128, 64)
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const u = x / N,
        v = y / N,
        w = A(u * 9, v * 9),
        b = B(u * 27 + w, v * 27),
        pit = clamp((C(u * 80, v * 80) - 0.7) * 5),
        flake = ease(clamp((B(u * 27 + 9, v * 27 + w * 3) - 0.45) * 7))
      h[x + y * N] = 0.4 * w + 0.22 * b + 0.16 * D(u * 128, v * 128) + 0.26 * flake - 0.34 * pit
    }
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const i = x + y * N,
        o = i * 4
      d[o] = clamp(128 + (h[i] - h[((x + 1) % N) + y * N]) * 430, 0, 255)
      d[o + 1] = clamp(128 + (h[x + ((y + 1) % N) * N] - h[i]) * 430, 0, 255)
      d[o + 2] = 255 * clamp(h[i] * 1.15)
      d[o + 3] = 255
    }
  return (grains = texture(d, N, N))
}
// Lava under a crust that keeps breaking, 12 m. r: how far to the next crack between the rafts, g: the same for the small cracks, b: ropes on the crust, a: warm and cool places
let melt
const magma = () => melt ?? finishBuild(melting())
// The same in bites: a tenth of a second and more in one piece
export function* melting() {
  if (melt) return melt
  const N = 512,
    d = new Uint8Array(N * N * 4),
    A = grid(6, 71),
    B = grid(15, 12),
    C = grid(43, 3),
    D = grid(128, 8)
  // Rafts of very different size: every point pushes its border out by its own weight
  const rafts = (n, seed) => {
    const r = random(seed),
      P = Float32Array.from({ length: n * n * 3 }, () => r())
    return (u, v) => {
      const i = Math.floor(u),
        j = Math.floor(v)
      let a = 9,
        b = 9
      for (let k = -2; k < 3; k++)
        for (let l = -2; l < 3; l++) {
          const o = 3 * (((((i + k) % n) + n) % n) + ((((j + l) % n) + n) % n) * n),
            w =
              Math.hypot(i + k + 1.35 * P[o] - 0.17 - u, j + l + 1.35 * P[o + 1] - 0.17 - v) - 0.62 * P[o + 2]
          if (w < a) {
            b = a
            a = w
          } else if (w < b) b = w
        }
      return b - a
    }
  }
  const big = rafts(5, 401),
    small = rafts(12, 402)
  for (let y = 0; y < N; y++) {
    if (y % 32 === 31) yield
    for (let x = 0; x < N; x++) {
      const u = x / N,
        v = y / N,
        p = A(u * 6, v * 6),
        q = B(u * 15, v * 15),
        s = C(u * 43, v * 43),
        X = (p - 0.5) * 0.26 + (q - 0.5) * 0.1 + (s - 0.5) * 0.026,
        Y =
          (A(u * 6 + 3, v * 6 + 1) - 0.5) * 0.26 +
          (B(u * 15 + 7, v * 15 + 2) - 0.5) * 0.1 +
          (C(u * 43 + 9, v * 43 + 4) - 0.5) * 0.026
      const o = 4 * (x + y * N),
        r = big((u + X) * 5, (v + Y) * 5),
        g = small((u + X * 0.8) * 12, (v + Y * 0.8) * 12),
        rope = 0.5 + 0.5 * Math.sin(TAU * (r * 3.2 + q * 1.6 + v * 7))
      d[o] = 255 * clamp(r * 1.15)
      d[o + 1] = 255 * clamp(g * 1.15)
      d[o + 2] = 255 * clamp(0.42 * rope * clamp(r * 5) + 0.28 * s + 0.34 * D(u * 128, v * 128))
      d[o + 3] = 255 * clamp(0.5 + (p * 0.62 + q * 0.38 - 0.5) * 1.7)
    }
  }
  return (melt = texture(d, N, N))
}
// The lava of the tide, for a sheet with x across and y along the road in metres / 9. It creeps, opens and closes: broad white-hot rivers in some
// places, hairlines under a black crust in others
export function molten(scene) {
  return new T.ShaderMaterial({
    side: T.DoubleSide,
    vertexColors: true,
    uniforms: {
      map: { value: magma() },
      uHeat: heat,
      fogColor: { value: scene.fog?.color ?? new T.Color() },
      fogRange: range(scene),
    },
    vertexShader:
      'varying vec2 vUv;varying float vFar;void main(){vUv=uv*.75;vec4 mv=modelViewMatrix*vec4(position,1.);vFar=-mv.z;gl_Position=projectionMatrix*mv;}',
    fragmentShader: `uniform sampler2D map;uniform vec4 uHeat;uniform vec3 fogColor;uniform vec2 fogRange;varying vec2 vUv;varying float vFar;${FIRE}
    void main(){
      float t=uHeat.w;vec2 flow=vec2(.0012,-.0085)*t;
      vec4 zone=texture2D(map,vUv*.19+vec2(.0009,-.0031)*t),turn=texture2D(map,vUv.yx*.37+vec2(-.0021,.0013)*t);
      vec4 a=texture2D(map,vUv+flow+(turn.ab-.5)*.11),b=texture2D(map,vUv*1.7+flow*.7+(zone.ab-.5)*.17+.41);
      float hot=.40+.60*smoothstep(.24,.84,zone.a*.72+turn.a*.38-.03+.05*sin(t*.9+vUv.y*7.)),near=1.-smoothstep(45.,130.,vFar);
      // width of the cracks: open and broad where it is hot, nearly closed where the crust has set
      float w=mix(.0,.29,hot*hot),n=mix(.0,.13,hot),aa=fwidth(a.r)*.7+.004;
      float river=1.-smoothstep(w*.35-aa,w+aa,a.r),vein=(1.-smoothstep(n*.2,n+.012,b.g))*smoothstep(.12,.5,hot);
      float h=max(river*mix(.70,1.10,hot),vein*mix(.48,.84,hot));
      h*=.93+.07*sin(t*1.7+vUv.x*9.+3.*sin(vUv.y*5.));
      // The broad rivers carry a skin of their own, or they would be one white patch close to the lens
      float lens=1.-smoothstep(9.,30.,vFar);vec4 scum=texture2D(map,vUv*2.6+flow*1.9+(turn.ab-.5)*.3);
      h*=1.-river*lens*(.10+.34*smoothstep(.10,.42,scum.r)*(.55+.45*scum.b)+.10*scum.b);
      float halo=exp(-a.r*mix(26.,7.,hot))*mix(.16,.62,hot);
      vec3 crust=vec3(.030,.022,.019)*(.25+1.7*a.b*a.b+.5*b.b)+vec3(.012,.004,.001);
      vec3 c=crust*(1.-min(1.,h))+fire(h)+vec3(.42,.062,.004)*halo*(1.-river)*(.45+.9*a.b);
      vec3 all=fire(mix(.42,.92,hot));                      // from far away crust and cracks run together
      gl_FragColor=vec4(mix(mix(all*.80,c,near),fogColor,smoothstep(fogRange.x,fogRange.y,vFar)),1.);
      #include <colorspace_fragment>
    }`,
  })
}
// Cracks in the asphalt beside the fault, 3 m wide and 12 m long, the fault itself at the left edge. r: dark, g: core that glows, b: halo
let split
function cracks() {
  if (split) return split
  const W = 256,
    H = 1024,
    r = random(415),
    line = (g, p, w, c) => {
      g.strokeStyle = c
      g.lineWidth = w
      g.beginPath()
      p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
      g.stroke()
    }
  const paths = []
  for (let y = 0; y < H; y += 38 + r() * 52) {
    let a = (r() - 0.5) * 1.5,
      x = 0,
      q = y,
      p = [[0, y]]
    const n = (2 + r() ** 1.6 * 7) | 0
    for (let i = 0; i < n; i++) {
      a += (r() - 0.5) * 1.1
      x += Math.cos(a) * (10 + r() * 16)
      q += Math.sin(a) * (10 + r() * 16)
      p.push([x, q])
      if (r() < 0.35 && i) {
        const b = a + (r() < 0.5 ? 1 : -1) * (0.6 + r() * 0.7),
          l = 12 + r() * 34
        paths.push([
          [
            [x, q],
            [x + Math.cos(b) * l * 0.5, q + Math.sin(b) * l * 0.5 + r() * 6],
            [x + Math.cos(b) * l, q + Math.sin(b) * l],
          ],
          1.1,
        ])
      }
    }
    paths.push([p, 1.4 + r() * 2.2])
  }
  const draw = (w, add, blur) => {
    const g = makeCanvas(W, H)
    g.fillStyle = '#000'
    g.fillRect(0, 0, W, H)
    g.lineJoin = 'round'
    if (blur) {
      g.shadowColor = '#fff'
      g.shadowBlur = blur
    }
    for (const [p, l] of paths)
      for (const dy of [-H, 0, H])
        line(
          g,
          p.map(([x, y]) => [x, y + dy]),
          l * w + add,
          '#fff'
        )
    // the fault: a ragged slot
    g.fillStyle = '#fff'
    g.beginPath()
    g.moveTo(-9, 0)
    const q = random(9)
    for (let i = 0; i <= 64; i++)
      g.lineTo(i % 64 ? 1.5 + q() ** 2 * 9 * (blur ? 1.6 : 1) * w : 4, (i * H) / 64)
    g.lineTo(-9, H)
    g.fill()
    return g.getImageData(0, 0, W, H).data
  }
  const a = draw(1, 0, 0),
    b = draw(0.5, 0, 0),
    c = draw(1, 2, 18),
    d = new Uint8Array(W * H * 4)
  for (let i = 0; i < d.length; i += 4) {
    d[i] = a[i]
    d[i + 1] = b[i]
    d[i + 2] = c[i]
    d[i + 3] = 255
  }
  split = texture(d, W, H)
  split.wrapS = T.ClampToEdgeWrapping
  return split
}

// Colours of lava by temperature, as on the volcanoes in io.js
const FIRE = 'vec3 fire(float h){return vec3(1.55*h*h,.56*pow(h,4.),.062*pow(h,7.));}\n'
const range = (scene) => ({ value: new T.Vector2(scene.fog?.near ?? 94, scene.fog?.far ?? 474) })
class Shape {
  constructor() {
    this.p = []
    this.uv = []
    this.c = []
    this.t = []
    this.gap = []
    this.ix = []
  }
  // Three or four corners. P: places, W: texture coordinates, L: one light or one per corner, K: per corner [lift, lift above the low road, metres below the edge]
  add(P, W, L, K) {
    const n = this.p.length / 3
    P.forEach((p, i) => {
      this.p.push(...p)
      this.uv.push(W[i][0], W[i][1])
      this.c.push(...(L[0].length ? L[i] : L))
      this.t.push(K[i][0], 0, 0)
      this.gap.push(K[i][1], K[i][2])
    })
    this.ix.push(n, n + 1, n + 2)
    if (P.length > 3) this.ix.push(n, n + 2, n + 3)
  }
  build(scene, material) {
    const g = new T.BufferGeometry()
    for (const [k, a, n] of [
      ['position', this.p, 3],
      ['uv', this.uv, 2],
      ['color', this.c, 3],
      ['aTide', this.t, 3],
      ['aGap', this.gap, 2],
    ])
      g.setAttribute(k, new T.Float32BufferAttribute(a, n))
    g.setIndex(this.ix)
    const m = new T.Mesh(g, material)
    m.frustumCulled = false
    m.userData.own = true
    scene.add(m)
    return m
  }
}
const P = [9, 0]
export class Fault {
  constructor(scene, c, later = false) {
    this.c = c
    if (!later) finishBuild(this.build(scene))
  }
  *build(scene) {
    const { c } = this
    basalt()
    yield
    obsidian()
    yield
    cracks()
    yield
    const own = (q) => ({
      at: (s, X) => c.at(s, -q.up * X),
      hi: (s) => c.tide.share(q, s, true),
      lo: (s) => -CLOCK.sink * c.tide.share(q, s, false),
    })
    this.face(scene, own)
    yield
    this.gap(scene)
    this.cracks(scene, own)
    yield
    this.skin(scene, own)
    this.signals(scene)
    this.steam(scene, own)
    this.dust(scene, own)
    this.lee(scene, own)
  }
  face(scene, own) {
    const c = this.c,
      b = new Shape(),
      top = new Shape(),
      r = random(2214),
      L = c.len,
      turns = Math.round(L / HALF)
    // Light per corner: warm sun, coloured shade
    const lit = (n, k = 1) => {
      const s = Math.max(0, n[0] * sun[0] + n[1] * sun[1] + n[2] * sun[2]),
        u = Math.max(0, n[1])
      return [
        k * (0.33 + 1.45 * s + 0.34 * u),
        k * (0.31 + 1.1 * s + 0.27 * u),
        k * (0.37 + 0.72 * s + 0.23 * u),
      ]
    }
    // One wall. pos(a,X): the point a metres along the wall and X out of it, k(a): [high share, low share], edge(a,X): the same point as [s,side]
    const wall = (from, to, pos, k, edge, back = 0.05, bold = 1) => {
      const P = (q, X, y) => {
        const p = pos(q, X)
        return [p.x, p.y - y, p.z]
      }
      let a = from,
        out = 0.34
      while (a < to - 0.2) {
        const w = Math.min(to - a, 0.48 + r() ** 1.4 * 0.95),
          e = a + w,
          mid = a + w / 2,
          cell = (r() * 4) | 0,
          off = r() * 4
        out = clamp(0.38 + (out - 0.38) * 0.45 + (r() - 0.5) * 0.62, 0.1, 0.72)
        // plan of the column: root, corner, corner, root
        // Some have lost their head. Those stand further back, so that no stump looks like a block left on the road
        const torn = r() < 0.34,
          cap = 0.24 + (torn ? 0.2 + r() ** 1.5 * 1.3 : r() * 0.18),
          jag = [0, 1, 2, 3].map(() => cap + (r() - 0.5) * (torn ? 0.46 : 0.17))
        if (cap > 0.62) out = Math.min(out, 0.17 + 0.12 * r())
        const plan = [
          [a, 0],
          [a + w * 0.24, out],
          [e - w * 0.24, out],
          [e, 0],
        ]
        const o = P(mid, 0, 0),
          x = P(mid, 1, 0),
          n0 = [x[0] - o[0], 0, x[2] - o[2]],
          f = P(mid + 0.5, 0, 0),
          g0 = [(f[0] - o[0]) * 2, 0, (f[2] - o[2]) * 2]
        const cuts = [cap]
        while (cuts.at(-1) < 6) cuts.push(cuts.at(-1) + 1.2 + r() * 2)
        cuts[cuts.length - 1] = 7
        const us = [0, 0.27, 0.73, 1].map((u) => cell / 4 + 0.004 + 0.242 * u)
        for (let j = 0; j < cuts.length - 1; j++) {
          const y0 = cuts[j],
            y1 = cuts[j + 1],
            s = j ? 1 + (r() - 0.5) * 0.26 : 1,
            dim = 0.74 + r() * 0.5
          for (let i = 0; i < 3; i++) {
            const [q0, x0] = plan[i],
              [q1, x1] = plan[i + 1],
              dq = q1 - q0,
              dx = (x1 - x0) * s,
              l = Math.hypot(dq, dx),
              n = [0, 1, 2].map((m) => (n0[m] * dq - g0[m] * dx) / l),
              col = lit(n, dim * [1.32, 1, 0.62][i]),
              low = (y) => col.map((v) => v * lerp(1, 0.62, clamp(y / 5)))
            const [K, Q] = k(q0),
              [K2, Q2] = k(q1),
              h0 = j ? y0 : jag[i],
              h1 = j ? y0 : jag[i + 1]
            b.add(
              [P(q0, x0 * s, h0), P(q1, x1 * s, h1), P(q1, x1 * s, y1), P(q0, x0 * s, y1)],
              [
                [us[i], (off - h0) / 4],
                [us[i + 1], (off - h1) / 4],
                [us[i + 1], (off - y1) / 4],
                [us[i], (off - y1) / 4],
              ],
              [low(y0), low(y0), low(y1), low(y1)],
              [
                [K, K - Q, y0],
                [K2, K2 - Q2, y0],
                [K2, K2 - Q2, y1],
                [K, K - Q, y1],
              ]
            )
          }
        }
        // the rock behind the columns, seen where one has broken off
        {
          const [K, Q] = k(mid),
            l = lit([n0[0], 0, n0[2]], 0.66)
          b.add(
            [
              P(a - 0.1, 0.06, 0.05),
              P(e + 0.1, 0.06, 0.05),
              P(e + 0.1, 0.06, cap + 0.2),
              P(a - 0.1, 0.06, cap + 0.2),
            ],
            [
              [us[0] + 0.02, off / 4],
              [us[3] - 0.02, off / 4],
              [us[3] - 0.02, (off - cap) / 4],
              [us[0] + 0.02, (off - cap) / 4],
            ],
            l,
            Array(4).fill([K, K - Q, 1])
          )
        }
        // its broken top
        const [K, Q] = k(mid),
          H = cap - (torn ? 0.1 + r() * 0.22 : 0.03),
          C = P(lerp(a, e, 0.35 + 0.3 * r()), out * (0.4 + 0.3 * r()), H),
          R = plan.map(([q, x], i) => P(q, x, jag[i])),
          W = [
            [us[0] + 0.03, 0.1],
            [us[1], 0.32],
            [us[2], 0.32],
            [us[3] - 0.03, 0.1],
          ]
        for (let i = 0; i < 4; i++) {
          const A = R[i],
            B = R[(i + 1) % 4],
            p = A.map((v, m) => v - C[m]),
            q = B.map((v, m) => v - C[m])
          let n = [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]]
          const l = Math.hypot(...n) * (n[1] < 0 ? -1 : 1) || 1
          n = n.map((v) => v / l)
          b.add(
            [A, B, C],
            [W[i], W[(i + 1) % 4], [(us[1] + us[2]) / 2, 0.2]],
            lit(n, 0.82 + r() * 0.3),
            Array(3).fill([K, K - Q, cap])
          )
        }
        a = e
      }
      // The rim: the road's own surface breaks off ragged above the columns, a hand thick
      let q = from,
        j = 0.2,
        h = 0,
        thick = 0.2
      while (q < to - 0.05) {
        const q2 = Math.min(to, q + (0.22 + r() * 0.5) * bold),
          j2 = clamp(0.3 + (r() - 0.5) * 0.56 * bold, 0.03, 0.64 * bold),
          h2 = r() < 0.2 * bold ? 0.02 + r() * 0.05 * bold : 0.008 + r() * 0.012
        const [K, Q] = k(q),
          [K2, Q2] = k(q2),
          uv = (s, X) => {
            const [a, x] = edge(s, X)
            return [x / HALF, (a / L) * turns]
          }
        top.add(
          [P(q, -back, -0.006), P(q, j, h), P(q2, j2, h2), P(q2, -back, -0.006)],
          [uv(q, -back), uv(q, j), uv(q2, j2), uv(q2, -back)],
          bold > 1 ? [1.12 + h2 * 3, 1.08 + h2 * 3, 1.04 + h2 * 3] : [0.93, 0.92, 0.96],
          [
            [K, K - Q, 0],
            [K, K - Q, 0],
            [K2, K2 - Q2, 0],
            [K2, K2 - Q2, 0],
          ]
        )
        const o = P(q + 0.1, 0, 0),
          n = P(q + 0.1, 1, 0).map((v, m) => (m === 1 ? 0 : v - o[m])),
          col = lit(n, 0.62 + r() * 0.4),
          light = lit(n, 1.5),
          v = q / 4,
          t = thick,
          t2 = (thick = 0.12 + r() ** 1.6 * 0.3)
        for (const [y0, y1, o0, o1, A, B] of [
          [0, 0.12, 0, 0.012, light, light],
          [0.12, 1, 0.012, -0.1, col, col.map((v) => v * 0.8)],
        ])
          b.add(
            [
              P(q, j + o0, h + t * y0),
              P(q2, j2 + o0, h2 + t2 * y0),
              P(q2, j2 + o1, h2 + t2 * y1),
              P(q, j + o1, h + t * y1),
            ],
            [
              [0.105, v],
              [0.105, v + 0.11],
              [0.15, v + 0.11],
              [0.15, v],
            ],
            [A, A, B, B],
            [
              [K, K - Q, y0 * t],
              [K2, K2 - Q2, y0 * t],
              [K2, K2 - Q2, y1 * t],
              [K, K - Q, y1 * t],
            ]
          )
        q = q2
        j = j2
        h = h2
      }
    }
    for (const q of SPLITS) {
      const o = own(q),
        h = c.size,
        e = q.drop ? Math.floor(q.to / h) * h : q.to
      wall(
        q.from + 1,
        q.drop ? e + h : e,
        o.at,
        (s) => [o.hi(s), o.lo(s)],
        (s, X) => [s, -q.up * X]
      )
      // The end of a block that stops: across the road and its shoulder, facing the way everyone drives
      if (q.drop)
        wall(
          -0.4,
          c.road.limit(e, q.up) + 3,
          (a, X) => c.at(e + h + X, q.up * a),
          () => [1, 0],
          (a, X) => [e + h + X, q.up * a],
          h + 0.1,
          1.9
        )
    }
    const m = new T.MeshBasicMaterial({ map: basalt(), vertexColors: true, side: T.DoubleSide })
    m.onBeforeCompile = (s) => {
      s.uniforms.uHeat = heat
      s.uniforms.uBlow = blow
      s.uniforms.grain = { value: grain() }
      s.vertexShader =
        'attribute vec2 aGap;varying vec2 vHigh;\n' +
        s.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nvHigh=vec2(aGap.x*uTide.x-aGap.y,aGap.y);'
        )
      s.fragmentShader =
        'uniform vec4 uHeat;uniform vec2 uBlow;uniform sampler2D grain;varying vec2 vHigh;\n' +
        FIRE +
        s.fragmentShader
          .replace(
            '#include <map_fragment>',
            `vec4 stone=texture2D(map,vMapUv);
        // Close to the lens the grain of the stone, and light on the two corners of each column, chipped here and there
        vec4 bit=texture2D(grain,vMapUv*vec2(9.,11.5)),lump=texture2D(grain,vMapUv.yx*vec2(3.1,2.3)+.37);
        float at=fract(vMapUv.x*4.),off=abs(abs(at-.5)-.2226)+(lump.b-.5)*.022,wide=.010+.022*bit.b*lump.b,soft_=fwidth(vMapUv.x)*4.;
        float corner=(1.-smoothstep(wide*.4-soft_,wide+soft_,off))*smoothstep(.22,.5,lump.b+.35*bit.b)*min(1.,.03/(soft_+.001));
        diffuseColor.rgb*=stone.rgb*(.62+.78*bit.b)*(1.+1.5*(bit.r+bit.g-1.)+1.1*(lump.r+lump.g-1.));
        diffuseColor.rgb+=vec3(.27,.235,.205)*corner*(.45+.9*bit.b);`
          )
          .replace(
            '#include <opaque_fragment>',
            `
        // The foot stands in lava at high tide and glows, highest in the joints. Before the ground moves the joints light up on their own
        float h=max(vHigh.x,0.),foot=exp(-h*1.15),beat=.9+.1*sin(uHeat.w*2.3+vMapUv.x*9.+vMapUv.y*5.);
        float hot=uHeat.y*(foot*(.30+.75*stone.a)+.40*stone.a*exp(-h*.45))+uHeat.x*stone.a*(.45+.55*exp(-h*.8))+uHeat.z*.35*stone.a*foot;
        outgoingLight+=fire(clamp(hot*beat,0.,1.1))+vec3(.58,.155,.016)*uHeat.y*foot*(.10+5.*stone.r);
        // While the wave passes only the top of the face catches it: pale light that ends a hand below the edge
        outgoingLight+=vec3(.30,.48,.86)*uBlow.x*(1.-smoothstep(.12,1.0,vHigh.y))*(.55+.45*sin(uBlow.y*23.+vMapUv.y*7.))*(.35+2.4*stone.r);
        #include <opaque_fragment>`
          )
    }
    m.customProgramCacheKey = () => 'basalt'
    this.wall = b.build(scene, m)
    this.rim = top.build(scene, surfaceMaterial(0, 'road'))
  }
  // Sheets that lie on the road, along one side of the fault. X: metres from it, numbers or functions of s. fn(s,X): texture coordinates and share
  sheet(scene, own, list, material, order) {
    const b = new Shape()
    for (const { q, X, high, from, to, fn, y } of list) {
      const o = own(q),
        n = Math.round((to - from) / this.c.size)
      for (let i = 0; i < n; i++)
        for (let k = 0; k < X.length - 1; k++) {
          const P = [
              [i, k],
              [i, k + 1],
              [i + 1, k + 1],
              [i + 1, k],
            ].map(([i, k]) => {
              const s = lerp(from, to, i / n)
              return [s, typeof X[k] === 'function' ? X[k](s) : X[k]]
            }),
            F = P.map(([s, x]) => fn(s, x))
          b.add(
            P.map(([s, x]) => {
              const p = o.at(s, x)
              return [p.x, p.y + y, p.z]
            }),
            F,
            F.map((f) => [f[2], f[2], f[2]]),
            P.map(([s]) => [high ? o.hi(s) : o.lo(s), 0, 0])
          )
        }
    }
    const m = b.build(scene, material)
    m.renderOrder = order
    return m
  }
  cracks(scene, own) {
    const list = []
    for (const q of SPLITS)
      for (const high of [false, true])
        list.push({
          q,
          high,
          from: q.from - 6,
          to: q.drop ? q.to - 2.5 : q.to,
          y: 0.028,
          X: high ? [-3, -1.5, 0] : [0, 1.5, 3],
          fn: (s, x) => [
            Math.abs(x) / 3,
            s / 12 + (high ? 0.37 : 0),
            ease((s - q.from + 6) / 12) * (q.drop ? 1 : ease((q.to - s) / 14)),
          ],
        })
    this.across = SPLITS.filter((q) => q.drop)
    const m = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -4,
      vertexColors: true,
      blending: T.CustomBlending,
      blendSrc: T.OneFactor,
      blendDst: T.OneMinusSrcAlphaFactor,
      side: T.DoubleSide,
      uniforms: { map: { value: cracks() }, uHeat: heat, fogRange: range(scene) },
      vertexShader:
        'varying vec2 vUv;varying float vShare,vFar;void main(){vUv=uv;vShare=color.r;vec4 mv=modelViewMatrix*vec4(position,1.);vFar=-mv.z;gl_Position=projectionMatrix*mv;}',
      fragmentShader: `uniform sampler2D map;uniform vec4 uHeat;uniform vec2 fogRange;varying vec2 vUv;varying float vShare,vFar;${FIRE}
      void main(){vec3 k=texture2D(map,vUv).rgb*vShare;float clear=1.-smoothstep(fogRange.x,fogRange.y,vFar)*.8,w=uHeat.x;
        // The light runs along the fault in waves: something is about to happen
        float run=.72+.28*sin(uHeat.w*9.-vUv.y*18.);
        vec3 g=fire(min(1.15,k.g*w*1.25*run))+vec3(.95,.20,.020)*k.b*k.b*w*run*.8+vec3(.035,.006,.001)*k.g*(1.-w);
        gl_FragColor=vec4(g*clear,k.r*.86*(1.-.5*w)*vShare);
        #include <colorspace_fragment>
      }`,
    })
    this.crack = this.sheet(scene, own, list, m, 3)
    // across the road, along the end of a block that stops
    const b = new Shape(),
      c = this.c,
      h = c.size
    for (const q of this.across) {
      const e = Math.floor(q.to / h) * h + h,
        n = 8,
        W = c.road.half(e) - 0.2,
        X = [0, 1.6, 3.2, 4.4]
      for (let i = 0; i < n; i++)
        for (let k = 0; k < X.length - 1; k++) {
          const G = [
            [i, k],
            [i + 1, k],
            [i + 1, k + 1],
            [i, k + 1],
          ].map(([i, k]) => [(W * i) / n, X[k]])
          b.add(
            G.map(([a, x]) => {
              const p = c.at(e - x, q.up * a)
              return [p.x, p.y + 0.045, p.z]
            }),
            G.map(([a, x]) => [x / 4.4 + 0.02, a / 12 + 0.2]),
            G.map(([a]) => Array(3).fill(ease(a / 2) * ease((W - a) / 1.5))),
            Array(4).fill([1, 0, 0])
          )
        }
    }
    b.build(scene, m).renderOrder = 3
  }
  // Behind the end of a block the ground is torn open: narrow cracks at low tide, a black gap with a glow far down when the block stands high.
  // The ground beyond is scorched dark, so that the edge shows from far away against what lies behind it
  gap(scene) {
    const c = this.c,
      b = new Shape(),
      h = c.size
    for (const q of SPLITS)
      if (q.drop) {
        const e = Math.floor(q.to / h) * h + h,
          A = [0, 2.4, 4.8, 7.2, c.road.half(e) - 1.16],
          D = [-0.2, 2, 4, 6, 9, 13, 18, 24, 31]
        for (let k = 0; k < D.length - 1; k++)
          for (let i = 0; i < A.length - 1; i++) {
            const W = [
              [i, k],
              [i + 1, k],
              [i + 1, k + 1],
              [i, k + 1],
            ].map(([i, k]) => [A[i], D[k]])
            b.add(
              W.map(([a, d]) => {
                const p = c.at(e + d, q.up * a)
                return [p.x, p.y + 0.03, p.z]
              }),
              W.map(([a, d]) => [a, d]),
              [1, 1, 1],
              Array(4).fill([0, 0, 0])
            )
          }
      }
    const m = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -4,
      blending: T.CustomBlending,
      blendSrc: T.OneFactor,
      blendDst: T.OneMinusSrcAlphaFactor,
      side: T.DoubleSide,
      uniforms: {
        map: { value: obsidian() },
        uHeat: heat,
        uOpen: (this.open = { value: 0 }),
        fogRange: range(scene),
      },
      vertexShader:
        'varying vec2 vUv;varying float vFar;void main(){vUv=uv;vec4 mv=modelViewMatrix*vec4(position,1.);vFar=-mv.z;gl_Position=projectionMatrix*mv;}',
      fragmentShader: `uniform sampler2D map;uniform vec4 uHeat;uniform float uOpen;uniform vec2 fogRange;varying vec2 vUv;varying float vFar;${FIRE}
      void main(){vec4 k=texture2D(map,vUv/9.),w=texture2D(map,vUv.yx/23.+.4),v=texture2D(map,vec2(vUv.x/6.,.37));
        float a=vUv.x,d=vUv.y,ends=smoothstep(-.2,1.2,a)*(1.-smoothstep(6.4,7.6,a));
        float lip=(.5+uOpen*(2.6+3.4*v.b+1.6*k.b))*ends,hole=1.-smoothstep(lip-.10,lip+.05,d);
        // side cracks running away from the gap
        float run=k.a*(1.-smoothstep(3.,16.,d))*(.35+.65*uOpen);
        float scorch=.90*(1.-smoothstep(11.,31.,d+6.*w.b))*(1.-smoothstep(6.2,8.,a+w.b))*(.78+.22*k.b);
        float edge=(1.-smoothstep(lip+.05,lip+.55,d))*(1.-hole)*uOpen;
        float glow=hole*uHeat.y*(1.-smoothstep(lip*.25,lip*.95,d));
        vec3 c=fire(clamp(glow*(.35+.6*k.a),0.,1.))*.9+vec3(.16,.13,.11)*edge*(.4+k.b)+fire(run*uHeat.z*.7);
        float al=max(max(hole*.985*step(.02,lip),scorch),run*.85),clear=1.-smoothstep(fogRange.x,fogRange.y,vFar);
        gl_FragColor=vec4(c*clear,al*clear);
        #include <colorspace_fragment>
      }`,
    })
    this.pit = b.build(scene, m)
    this.pit.renderOrder = 2
    // The road crew's warning on the last metres of the high road: amber and black, worn by the wheels, broken off with the asphalt
    const g = new Shape()
    for (const q of SPLITS)
      if (q.drop) {
        const e = Math.floor(q.to / h) * h + h,
          W = c.road.half(e) - 1.3,
          n = 10
        for (let i = 0; i < n; i++)
          for (let k = 0; k < 3; k++)
            g.add(
              [
                [i, k],
                [i + 1, k],
                [i + 1, k + 1],
                [i, k + 1],
              ].map(([i, k]) => {
                const p = c.at(e - 3.2 + k * 1.05, q.up * (0.25 + ((W - 0.25) * i) / n))
                return [p.x, p.y + 0.034, p.z]
              }),
              [
                [i, k],
                [i + 1, k],
                [i + 1, k + 1],
                [i, k + 1],
              ].map(([i, k]) => [0.25 + ((W - 0.25) * i) / n, k * 1.05]),
              [1, 1, 1],
              Array(4).fill([1, 0, 0])
            )
      }
    this.band = g.build(
      scene,
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1.5,
        polygonOffsetUnits: -3,
        side: T.DoubleSide,
        uniforms: {
          map: { value: obsidian() },
          fogColor: { value: scene.fog?.color ?? new T.Color() },
          fogRange: range(scene),
        },
        vertexShader:
          'varying vec2 vUv;varying float vFar;void main(){vUv=uv;vec4 mv=modelViewMatrix*vec4(position,1.);vFar=-mv.z;gl_Position=projectionMatrix*mv;}',
        fragmentShader: `uniform sampler2D map;uniform vec3 fogColor;uniform vec2 fogRange;varying vec2 vUv;varying float vFar;
      void main(){vec4 k=texture2D(map,vUv/3.1),w=texture2D(map,vUv/13.+.2);float x=fract((vUv.x+vUv.y)/2.1),aa=fwidth(vUv.x+vUv.y)/2.1+.004;
        float bar=smoothstep(.5-aa,.5+aa,x)*(1.-smoothstep(1.-aa,1.,x));vec3 c=mix(vec3(.012,.011,.013),vec3(.80,.30,.018)*(.8+.4*k.b),bar);
        float ends=smoothstep(0.,.05,vUv.y)*(1.-smoothstep(1.9,2.0,vUv.y-.5*w.b)),worn=.93-.55*smoothstep(.25,.9,w.b)-.35*k.a-.25*(1.-smoothstep(.0,1.3,abs(vUv.x-4.6)-.9));
        gl_FragColor=vec4(mix(c,fogColor,smoothstep(fogRange.x,fogRange.y,vFar)),clamp(worn,.12,1.)*ends);
        #include <colorspace_fragment>
      }`,
      })
    )
    this.band.renderOrder = 2
  }
  skin(scene, own) {
    const c = this.c,
      list = SPLITS.map((q) => ({
        q,
        high: false,
        from: q.from - 2,
        to: q.to - (q.drop ? 1 : 2),
        y: 0.014,
        X: [0, 0.25, 0.5, 0.75, 1].map((u) => (s) => u * (c.road.half(s) - 1.16)),
        fn: (s, x) => [x / 9, s / 9, ease((s - q.from + 2) / 16) * ease((q.to - s) / 14)],
      }))
    const m = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2,
      vertexColors: true,
      side: T.DoubleSide,
      uniforms: {
        map: { value: obsidian() },
        uHeat: heat,
        fogColor: { value: scene.fog?.color ?? new T.Color() },
        fogRange: range(scene),
      },
      vertexShader:
        'varying vec2 vUv;varying float vShare,vFar;varying vec3 vEye;void main(){vUv=uv;vShare=color.r;vEye=(modelMatrix*vec4(position,1.)).xyz-cameraPosition;vec4 mv=modelViewMatrix*vec4(position,1.);vFar=-mv.z;gl_Position=projectionMatrix*mv;}',
      fragmentShader: `uniform sampler2D map;uniform vec4 uHeat;uniform vec3 fogColor;uniform vec2 fogRange;varying vec2 vUv;varying float vShare,vFar;varying vec3 vEye;${FIRE}
      void main(){vec4 k=texture2D(map,vUv),w=texture2D(map,vUv*.27+.31);float far=clamp(vFar/90.,0.,1.);
        float cover=smoothstep(.04,.42,vShare-(1.-vShare)*(w.b*1.3+k.b*.35-.35));if(cover<.01)discard;
        vec3 e=normalize(vEye),n=normalize(vec3((k.r-.5)*mix(1.5,.35,far),1.,(k.g-.5)*mix(1.5,.35,far))),r=reflect(e,n);float up=max(r.y,0.),look=max(-e.y,0.);
        // One simple picture of the sky in the glass: a warm band at the horizon, night blue above, the sun and the light side of Jupiter
        vec3 sky=mix(vec3(.34,.10,.035),vec3(.020,.022,.050),smoothstep(.02,.30,up))+vec3(.80,.55,.30)*pow(max(dot(r,normalize(vec3(.17,.17,-1.))),0.),90.)+vec3(1.,.50,.18)*pow(max(dot(r,normalize(vec3(-.85,.48,.21))),0.),40.);
        float sheen=.12+.80*pow(1.-look,5.);
        vec3 c=(vec3(.0060,.0052,.0072)+k.b*vec3(.011,.0085,.0095)+sky*sheen*(.35+.65*k.b))*(1.-.55*k.a);
        float dying=uHeat.z*(.35+.95*w.b)*(.8+.2*sin(uHeat.w*3.+w.r*20.));
        c+=fire(clamp(k.a*dying*1.25,0.,1.1))+vec3(.10,.012,.001)*dying*(k.a+.25*w.b);
        gl_FragColor=vec4(mix(c,fogColor,smoothstep(fogRange.x,fogRange.y,vFar)),cover*.97);
        #include <colorspace_fragment>
      }`,
    })
    this.glass = this.sheet(scene, own, list, m, 2)
  }
  // The lamps of the lane signals: an amber arrow over the half to take, a red cross over the other one. They blink while the ground gets ready to move
  signals(scene) {
    const c = this.c,
      b = new Shape()
    for (const [s, x, a, k, side] of c.tide.signals()) {
      const p = c.at(s, x),
        A = p.a - a,
        R = [Math.cos(A), Math.sin(A)],
        F = [-Math.sin(A), Math.cos(A)] // right and towards the driver
      for (const [w, z, kind] of [
        [1.46, 0.2, 0],
        [3.1, 0.26, 1],
      ])
        b.add(
          [
            [-1, -1],
            [1, -1],
            [1, 1],
            [-1, 1],
          ].map(([u, v]) => [
            p.x + R[0] * u * w + F[0] * z,
            p.y + 4.1 + v * w,
            p.z + R[1] * u * w + F[1] * z,
          ]),
          [
            [-1, -1],
            [1, -1],
            [1, 1],
            [-1, 1],
          ],
          [k, side, kind],
          Array(4).fill([0, 0, 0])
        )
    }
    {
      const p = c.at(c.jumps.at(-1).s - 60),
        R = [Math.cos(p.a), Math.sin(p.a)],
        F = [-Math.sin(p.a), Math.cos(p.a)],
        X = 3.95,
        Y = 8.2,
        W = 2.12
      const board = (P, z, kind) =>
        b.add(
          P.map(([x, y]) => [p.x + R[0] * x + F[0] * z, p.y + y, p.z + R[1] * x + F[1] * z]),
          P.map(([x, y]) => [(x - X) / W, (y - Y) / W]),
          [3, 1, kind],
          P.map(() => [0, 0, 0])
        )
      board(
        [
          [0.62, 6.17],
          [7.2, 6.25],
          [7.2, 10.25],
          [0.62, 10.15],
        ],
        1.32,
        0
      )
      board(
        [
          [7.2, 6.25],
          [8.42, 8.25],
          [7.2, 10.25],
        ],
        1.32,
        0
      )
      board(
        [
          [X - 5, Y - 5],
          [X + 5, Y - 5],
          [X + 5, Y + 5],
          [X - 5, Y + 5],
        ],
        1.5,
        1
      )
    }
    this.go = { value: new T.Vector4() }
    const m = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.CustomBlending,
      blendSrc: T.OneFactor,
      blendDst: T.OneMinusSrcAlphaFactor,
      uniforms: { go: this.go, uHeat: heat, fogRange: range(scene) },
      vertexColors: true,
      vertexShader:
        'varying vec2 q;varying float vFar;flat varying vec3 k;void main(){q=uv;k=color;vec4 mv=modelViewMatrix*vec4(position,1.);vFar=-mv.z;gl_Position=projectionMatrix*mv;}',
      fragmentShader: `uniform vec4 go,uHeat;uniform vec2 fogRange;varying vec2 q;varying float vFar;flat varying vec3 k;
      float arrow(vec2 p){return max(step(abs(p.x),.2)*step(abs(p.y-.28),.55),step(abs(p.y+.42),.40)*step(abs(p.x),p.y+.92));}   // points down, at the lane
      float cross_(vec2 p){return step(abs(abs(p.x)-abs(p.y)),.2)*step(max(abs(p.x),abs(p.y)),.75);}
      void main(){
        float side=k.x<.5?go.x:k.x<1.5?go.y:k.x<2.5?go.z:go.w,on=step(.5,side*k.y),live=step(.5,abs(side));if(k.x>2.5&&side>-.5)discard;
        float blink=1.-uHeat.x*.75*step(.5,fract(uHeat.w*2.4));
        vec3 lamp=mix(vec3(1.9,.075,.03),vec3(2.1,.70,.055),on);float clear=1.-smoothstep(fogRange.x*1.8,fogRange.y,vFar);
        if(k.z>.5){float r=length(q)*(k.x>2.5?.45:1.);float f=pow(max(0.,1.-r),2.)*.13*live*blink;gl_FragColor=vec4(lamp*f*clear,0.);}
        else{
          const float N=11.;vec2 g=(floor((q*.5+.5)*N)+.5)/N*2.-1.,d=(q-g)*N;       // bulbs in a square grid, a lens of light on each
          float a=mix(cross_(g),arrow(g*vec2(1.,1.)+vec2(k.y*0.,0.)),on)*live,r=length(d),aa=fwidth(d.x);
          float bulb=1.-smoothstep(.78-aa,.78+aa,r),core=1.-smoothstep(.0,.75,r);
          vec3 c=mix(vec3(.012,.013,.016),vec3(.035,.035,.04),bulb)+lamp*a*blink*(bulb*(.42+.8*core)+.035);
          gl_FragColor=vec4(c*mix(.55,1.,clear),1.);
        }
        #include <colorspace_fragment>
      }`,
    })
    this.lamps = b.build(scene, m)
    this.lamps.renderOrder = 4
  }
  // Steam out of the whole crack: a low curtain that the wind tears to one side. Knee high beside the kart and thin, so that nobody loses sight
  // of the road. Only far ahead it stands higher and closer, as a sign. Where a wisp is follows from the clock alone
  steam(scene, own) {
    const r = random(5150),
      A = [],
      B = [],
      K = []
    for (const q of SPLITS) {
      const o = own(q)
      for (let s = q.from + 2; s < q.to - 2; s += 0.95 + r() * 0.5) {
        const p = o.at(s, 0.15)
        for (let i = 0; i < 2; i++) {
          A.push(p.x, p.y, p.z, 0.75 + r() * 0.6)
          B.push((i + r() * 0.8) / 2, r() * TAU, (r() * 5) | 0, 0)
          K.push(o.lo(s), s)
        }
        if (r() < 0.75) {
          A.push(p.x, p.y, p.z, 0.55 + r() * 0.9)
          B.push(r(), r() * TAU, 0, 1)
          K.push(o.lo(s), s)
        }
      }
    }
    const g = new T.InstancedBufferGeometry()
    g.setAttribute(
      'position',
      new T.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)
    )
    g.setIndex([0, 1, 2, 0, 2, 3])
    for (const [k, a, n] of [
      ['A', A, 4],
      ['B', B, 4],
      ['K', K, 2],
    ])
      g.setAttribute(k, new T.InstancedBufferAttribute(new Float32Array(a), n))
    g.instanceCount = A.length / 4
    const m = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.CustomBlending,
      blendSrc: T.OneFactor,
      blendDst: T.OneMinusSrcAlphaFactor,
      side: T.DoubleSide,
      uniforms: { puffs: { value: puffs() }, uHeat: heat, uTide: { value: null }, fogRange: range(scene) },
      vertexShader: `
      attribute vec4 A,B;attribute vec2 K;uniform vec4 uHeat;uniform vec3 uTide;uniform vec2 fogRange;varying vec2 q;flat varying vec4 way,say;flat varying float glow;
      void main(){
        bool grit=B.w>.5;float t=fract(B.x+uHeat.w*(grit?.85:.55)*(.85+.3*fract(B.y*7.))),up=1.-(1.-t)*(1.-t);
        vec3 p=A.xyz+vec3(0.,K.x*uTide.x,0.),wind=vec3(.80,0.,-.60);
        float off=distance(p,cameraPosition),far=smoothstep(22.,85.,off);
        // gusts run along the crack
        float gust=.5+.5*sin(K.y*.21-uHeat.w*2.1+1.7*sin(K.y*.063+uHeat.w*.6)),tall=mix(.55,1.75,far)*A.w*(.65+.5*gust);
        if(grit)p+=vec3(sin(B.y)*t*2.2,A.w*(6.5*t-7.*t*t),cos(B.y)*t*2.2);
        else p+=wind*t*(1.1+1.6*gust)*(1.+.6*far)+vec3(0.,tall*(.18+.52*up),0.);
        vec4 mv=viewMatrix*vec4(p,1.);vec2 u=vec2(1.,0.),d;
        if(grit)d=position.xy*.07*A.w;
        else{
          // wide and low, drawn out along the wind as one sees it, half of them mirrored
          vec2 w=(mat3(viewMatrix)*wind).xy;float l=length(w);u=normalize(vec2(w.x+sign(w.x+.001)*.5,w.y*.35));
          vec2 k=vec2(tall*(1.5+1.5*t)*(1.+.7*l),tall*(.62+.75*t));vec2 e=position.xy*k;d=u*e.x+vec2(-u.y,u.x)*e.y;
        }
        mv.xy+=d;q=position.xy;
        vec2 l=normalize((mat3(viewMatrix)*vec3(-.85,.48,.21)).xy+vec2(0.,.35));
        way=vec4(dot(l,u),dot(l,vec2(-u.y,u.x)),-u.y,-u.x);glow=far*(1.-.6*t);
        float thick=grit?step(t,.93):min(1.,t*7.)*(1.-smoothstep(.35,1.,t))*mix(.62,.85,far)*(.45+.55*gust);
        say=vec4(t,B.z,uHeat.x*thick*(1.-smoothstep(fogRange.x*1.6,fogRange.y,off))*smoothstep(2.2,8.,-mv.z),B.w);
        gl_Position=say.z<.01?vec4(2.,2.,2.,1.):projectionMatrix*mv;
      }`,
      fragmentShader: `
      uniform sampler2D puffs;varying vec2 q;flat varying vec4 way,say;flat varying float glow;${PUFFS}
      void main(){
        if(say.w>.5){float f=max(0.,1.-dot(q,q)*4.);if(f<=0.)discard;gl_FragColor=vec4(mix(vec3(1.7,.75,.16),vec3(.30,.10,.05),say.x)*f*say.z,f*say.z*.6);return;}
        vec4 p=puff(puffs,say.y,.6+say.x*1.8,q);float a=min(1.,p.a*say.z);if(a<.004)discard;
        vec3 c=smoke(p,way.xy,vec3(.74,.70,.62),vec3(.42,.38,.40));
        float below=clamp(p.b*.75+dot(p.rg*2.-1.,way.zw)*1.25,0.,1.);
        c=c*(1.-.72*glow)+vec3(1.05,.40,.03)*(below*exp(-say.x*3.2)+.35*exp(-say.x*9.))+vec3(1.05,.27,.022)*glow*(.30+.8*below);
        gl_FragColor=vec4(c*a,a);
      }`,
    })
    this.vents = new T.Mesh(g, m)
    this.vents.frustumCulled = false
    this.vents.renderOrder = 11.3
    this.vents.userData.own = true
    scene.add(this.vents)
  }
  // While the block goes up its edge gives off dust all along, and splinters jump off it and fall down to the low side. Low and thin beside the kart, thicker further away
  dust(scene, own) {
    const r = random(616),
      A = [],
      B = [],
      K = [],
      c = this.c
    for (const q of SPLITS) {
      const o = own(q),
        to = q.drop ? Math.floor(q.to / c.size) * c.size : q.to - 12
      for (let s = q.from + 8; s < to; s += 0.62 + r() * 0.5) {
        const k = o.hi(s),
          a = c.at(s).a,
          p = o.at(s, 0.1 + r() * 0.3)
        A.push(p.x, p.y, p.z, 0.7 + r() * 0.7)
        B.push(a, (r() * 5) | 0, r(), 0)
        K.push(k, s)
        for (let i = 0; i < 2; i++) {
          A.push(p.x, p.y, p.z, 0.5 + r() * 0.8)
          B.push(a, r(), r(), 1)
          K.push(k, s)
        }
      }
    }
    const g = new T.InstancedBufferGeometry()
    g.setAttribute(
      'position',
      new T.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)
    )
    g.setIndex([0, 1, 2, 0, 2, 3])
    for (const [k, a, n] of [
      ['A', A, 4],
      ['B', B, 4],
      ['K', K, 2],
    ])
      g.setAttribute(k, new T.InstancedBufferAttribute(new Float32Array(a), n))
    g.instanceCount = A.length / 4
    const m = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.CustomBlending,
      blendSrc: T.OneFactor,
      blendDst: T.OneMinusSrcAlphaFactor,
      side: T.DoubleSide,
      uniforms: { puffs: { value: puffs() }, uSpurt: spurt, uTide: { value: null }, fogRange: range(scene) },
      vertexShader: `
      attribute vec4 A,B;attribute vec2 K;uniform vec2 uSpurt;uniform vec3 uTide;uniform vec2 fogRange;varying vec2 q;flat varying vec4 way,say;
      void main(){
        bool chip=B.w>.5;vec3 p=A.xyz+vec3(0.,K.x*uTide.x-.1,0.),low=vec3(cos(B.x),0.,sin(B.x));float off=distance(p,cameraPosition),far=smoothstep(12.,70.,off);
        float age=uSpurt.x-(chip?1.9*fract(B.z*7.+B.y):1.8*B.z),u=clamp(age/(chip?1.3:1.5+.5*A.w),0.,1.);vec2 d;
        if(chip){p+=low*(.6+2.2*B.y)*age+vec3(0.,(1.+2.2*B.z)*age-4.*age*age,0.);float a=K.y*3.+age*(5.+9.*B.y),w=(.04+.10*B.y*B.y)*A.w*(1.+far);vec2 e=position.xy*vec2(w,w*.62);d=vec2(cos(a)*e.x-sin(a)*e.y,sin(a)*e.x+cos(a)*e.y);}
        else{float tall=A.w*mix(.75,1.7,far);p+=low*(.3+.7*u)+vec3(.8,0.,-.6)*u*1.6+vec3(0.,tall*(.12+.55*u*(2.-u)),0.);d=position.xy*vec2(tall*(1.5+1.9*u),tall*(.75+1.0*u));}
        vec4 mv=viewMatrix*vec4(p,1.);mv.xy+=d;q=position.xy;
        way=vec4(normalize((mat3(viewMatrix)*vec3(-.85,.48,.21)).xy+vec2(0.,.35)),0.,-1.);
        float thick=chip?step(0.,age)*step(u,.98):smoothstep(0.,.12,u)*(1.-smoothstep(.35,1.,u))*mix(.42,.72,far);
        say=vec4(u,chip?0.:B.y,step(0.,age)*uSpurt.y*thick*(1.-smoothstep(fogRange.x*1.8,fogRange.y,off))*smoothstep(chip?.8:2.,chip?2.:9.,-mv.z),B.w);
        gl_Position=say.z<.01?vec4(2.,2.,2.,1.):projectionMatrix*mv;
      }`,
      fragmentShader: `
      uniform sampler2D puffs;varying vec2 q;flat varying vec4 way,say;${PUFFS}
      void main(){
        if(say.w>.5){if(abs(q.x)+abs(q.y)>.5)discard;gl_FragColor=vec4(vec3(.05,.041,.040)*(1.2+1.6*q.y),1.);}
        else{vec4 p=puff(puffs,say.y,.7+say.x*1.6,q);float a=min(1.,p.a*say.z);if(a<.004)discard;
          gl_FragColor=vec4(smoke(p,way.xy,vec3(.46,.33,.22),vec3(.17,.125,.115))*a,a);}
        #include <colorspace_fragment>
      }`,
    })
    this.haze = new T.Mesh(g, m)
    this.haze.frustumCulled = false
    this.haze.renderOrder = 11.4
    this.haze.userData.own = true
    scene.add(this.haze)
  }
  // The lee of the wall. When the wave comes in, what it carries strikes the top of the block and its rim, and streaks away over the heads of those who
  // drive below: nothing of it falls on the low road before the kerb on the far side
  lee(scene, own) {
    const r = random(4242),
      A = [],
      B = [],
      K = [],
      c = this.c
    for (const q of SPLITS) {
      const o = own(q),
        to = q.drop ? Math.floor(q.to / c.size) * c.size : q.to - 10
      for (let s = q.from + 20; s < to; s += 0.34) {
        const kind = r(),
          p = o.at(s, 0),
          x = o.at(s, 1),
          a = [x.x - p.x, x.z - p.z]
        const X =
            kind < 0.42
              ? 0.1
              : kind < 0.7
                ? -c.road.half(s) * r()
                : kind < 0.82
                  ? c.road.half(s) + 1.5 + r() * 5
                  : 0.2,
          e = o.at(s, X) // rim, on the block, beyond the far kerb, over the heads
        A.push(e.x, e.y, e.z, kind < 0.42 ? 0 : kind < 0.82 ? 1 : 2)
        B.push(a[0], a[1], r(), r())
        K.push(kind < 0.7 || kind >= 0.82 ? o.hi(s) : 0, s)
      }
    }
    const g = new T.InstancedBufferGeometry()
    g.setAttribute(
      'position',
      new T.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)
    )
    g.setIndex([0, 1, 2, 0, 2, 3])
    for (const [k, a, n] of [
      ['A', A, 4],
      ['B', B, 4],
      ['K', K, 2],
    ])
      g.setAttribute(k, new T.InstancedBufferAttribute(new Float32Array(a), n))
    g.instanceCount = A.length / 4
    const m = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      side: T.DoubleSide,
      uniforms: { uWave: blow, uTide: { value: null }, fogRange: range(scene) },
      vertexShader: `
      attribute vec4 A,B;attribute vec2 K;uniform vec2 uWave;uniform vec3 uTide;uniform vec2 fogRange;varying vec2 q;varying float glow;
      void main(){
        float k=fract(uWave.y*(1.6+1.2*B.w)+B.z),n=floor(uWave.y*(1.6+1.2*B.w)+B.z),h=fract(sin(n*12.9+B.z*78.2+K.y)*437.5);
        vec3 p=A.xyz+vec3(0.,K.x*uTide.x,0.),out_=vec3(B.x,0.,B.y),v=normalize(out_*1.+vec3(0.,A.w<.5?.35+.5*h:A.w<1.5?1.6:-.10,0.));
        float run=A.w<.5?3.2:A.w<1.5?1.1:11.,size=A.w<.5?.75:A.w<1.5?.35:2.6;
        p+=v*run*k*(.5+h)+vec3(0.,A.w<.5?.12:A.w<1.5?.1:.9+2.6*h,0.);
        vec4 a=viewMatrix*vec4(p,1.),b=viewMatrix*vec4(p+v*size*(1.-.5*k),1.);vec2 d=b.xy-a.xy;d/=max(length(d),1e-3);
        float wide=(A.w>1.5?.05:.055)*(1.+.02*-a.z);vec4 e=mix(a,b,position.x+.5);e.xy+=vec2(-d.y,d.x)*position.y*wide;q=position.xy;
        glow=uWave.x*smoothstep(0.,.08,k)*(1.-k)*(.5+.8*h)*(1.-smoothstep(fogRange.x*.8,fogRange.y*.7,-a.z))*smoothstep(1.5,5.,-a.z);
        gl_Position=glow<.01?vec4(2.,2.,2.,1.):projectionMatrix*e;
      }`,
      fragmentShader: `varying vec2 q;varying float glow;void main(){float f=1.-abs(q.y)*2.;f*=smoothstep(-.5,.45,q.x)*(1.-smoothstep(.46,.5,q.x));gl_FragColor=vec4(vec3(.62,.86,1.35)*f*glow*1.5,1.);
        #include <colorspace_fragment>
      }`,
    })
    this.streaks = new T.Mesh(g, m)
    this.streaks.frustumCulled = false
    this.streaks.renderOrder = 12
    this.streaks.userData.own = true
    scene.add(this.streaks)
  }
  tick(t) {
    if (t === null) spurt.value.set(9, 0)
    else {
      pulse(t, P)
      spurt.value.set(P[0], P[1])
    }
    this.haze.visible = spurt.value.y > 0 && spurt.value.x < 3.9
    blow.value.set(t === null ? 0 : wave(t), t ?? 0)
    this.streaks.visible = blow.value.x > 0
    const h = heat.value
    if (t === null) h.set(0, 0, 0.12, 0)
    else h.set(Math.max(warn(t), beat(t)), deep(t), ember(t), t + 40)
    this.open.value = t === null ? 0 : Math.min(1, stand(t))
    if (t === null) this.go.value.set(0, 0, 0, 0)
    else if (!(Math.abs(t - this.asked) < 0.1)) {
      this.asked = t
      this.go.value.set(signal(0, t), signal(1, t), signal(2, t), !this.c.leap?.up && barred(t) ? -1 : 0)
    }
    this.vents.visible = h.x > 0.01
  }
}
