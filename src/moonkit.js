// Building tools for places that light themselves (wonders-runs.js, wonders.js) and for the power-ups. Everything baked here is plain vertex colour in linear light.
import * as T from 'three'
import { clamp, lerp, random, PI, TAU } from './mesh.js'
import { surface } from './surface.js'
export { clamp, lerp, random, PI, TAU, surface }

export const { sin, cos, abs, max, min, hypot, floor, sqrt, exp } = Math
export const smooth = (a, b, x) => {
  x = clamp((x - a) / (b - a))
  return x * x * (3 - 2 * x)
}
export const unit = (v) => {
  const l = hypot(...v)
  return v.map((x) => x / l)
}
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const table = Float32Array.from(
  { length: 4096 },
  (
    (r) => () =>
      r() * 2 - 1
  )(random(90121))
)
export function noise(x, y) {
  const i = floor(x),
    j = floor(y),
    a = x - i,
    b = y - j,
    s = a * a * (3 - 2 * a),
    t = b * b * (3 - 2 * b),
    u = Math.imul(j, 668265),
    v = u + 668265,
    p = Math.imul(i, 374761),
    q = p + 374761
  const m = lerp(table[(p + u) & 4095], table[(q + u) & 4095], s)
  return m + (lerp(table[(p + v) & 4095], table[(q + v) & 4095], s) - m) * t
}
export const fbm = (x, y) =>
  noise(x, y) * 0.58 + noise(x * 2.13 + 7, y * 2.13) * 0.28 + noise(x * 4.4, y * 4.4 + 3) * 0.14

// Vertex soup with light baked into the colours. sheet() makes a grid and takes its normals from the neighbours.
export class Skin {
  constructor() {
    this.p = []
    this.u = []
    this.c = []
    this.i = []
  }
  sheet(rows, cols, at, shade, { wrap = false, out } = {}) {
    const g = [],
      base = this.p.length / 3,
      near = (i, j) =>
        g[clamp(i, 0, rows - 1) * cols + (wrap ? (j + cols - 1) % (cols - 1) : clamp(j, 0, cols - 1))],
      n = [0, 0, 0]
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) g.push(at(i, j))
    for (let i = 0; i < rows; i++)
      for (let j = 0; j < cols; j++) {
        const p = g[i * cols + j],
          a = near(i - 1, j),
          b = near(i + 1, j),
          c = near(i, j - 1),
          d = near(i, j + 1)
        const ux = b[0] - a[0],
          uy = b[1] - a[1],
          uz = b[2] - a[2],
          vx = d[0] - c[0],
          vy = d[1] - c[1],
          vz = d[2] - c[2]
        const x = uy * vz - uz * vy,
          y = uz * vx - ux * vz,
          z = ux * vy - uy * vx,
          o = out(p),
          l =
            (x * (p[0] - o[0]) + y * (p[1] - o[1]) + z * (p[2] - o[2]) < 0 ? -1 : 1) /
            (Math.sqrt(x * x + y * y + z * z) || 1)
        n[0] = x * l
        n[1] = y * l
        n[2] = z * l
        this.p.push(p[0], p[1], p[2])
        this.u.push(p[3], p[4])
        this.c.push(...shade(p, n, i, j))
        if (i < rows - 1 && j < cols - 1) {
          const k = base + i * cols + j
          this.i.push(k, k + 1, k + cols, k + 1, k + cols + 1, k + cols)
        }
      }
  }
  mesh(material, name) {
    const g = new T.BufferGeometry()
    for (const [k, v, n] of [
      ['position', this.p, 3],
      ['uv', this.u, 2],
      ['color', this.c, 3],
    ])
      g.setAttribute(k, new T.Float32BufferAttribute(v, n))
    g.setIndex(this.i)
    const m = new T.Mesh(g, material)
    m.name = name
    m.matrixAutoUpdate = false
    return m
  }
}

// Distance to the centre line on a grid, to keep hills and rocks off the road.
function reach(c, x0, z0, n, step) {
  const D = new Float32Array(n * n).fill(90),
    k = Math.ceil(88 / step)
  for (let q = 0; q < c.count; q += 2) {
    const p = c.nodes[q],
      u = (p.x - x0) / step,
      v = (p.z - z0) / step
    for (let j = max(0, floor(v) - k); j <= min(n - 1, v + k); j++)
      for (let i = max(0, floor(u) - k); i <= min(n - 1, u + k); i++) {
        const d = hypot((i - u) * step, (j - v) * step),
          o = j * n + i
        if (d < D[o]) D[o] = d
      }
  }
  return D
}

// Ground: the course's own height near the road, more relief beyond it. Returns the mesh, a height lookup and the sun map.
export function land(
  c,
  { sun, rise = () => 0, cover = () => 1, cut = () => 0, paint, material, span = 900, n = 170, sharp = 9 }
) {
  const x0 = c.center.x - span / 2,
    z0 = c.center.z - span / 2,
    step = span / (n - 1),
    N = n * n,
    H = new Float32Array(N),
    D = reach(c, x0, z0, n, step)
  for (let j = 0, o = 0; j < n; j++)
    for (let i = 0; i < n; i++, o++) {
      const x = x0 + i * step,
        z = z0 + j * step,
        f = smooth(17, 58, D[o])
      H[o] = c.ground(x, z) - 0.21 - 0.25 * smooth(12, 20, D[o]) + (f ? f * rise(x, z, D[o]) : 0)
    }
  const top = H.slice()
  for (let j = 0, o = 0; j < n; j++)
    for (let i = 0; i < n; i++, o++) H[o] -= cut(x0 + i * step, z0 + j * step)
  const at = (A, x, z) => {
    const u = clamp((x - x0) / step, 0, n - 1.001),
      v = clamp((z - z0) / step, 0, n - 1.001),
      i = u | 0,
      j = v | 0,
      o = j * n + i
    u - i
    return lerp(lerp(A[o], A[o + 1], u - i), lerp(A[o + n], A[o + n + 1], u - i), v - j)
  }
  const height = (x, z) => at(H, x, z),
    flat = hypot(sun[0], sun[2]),
    tan = sun[1] / flat,
    dx = sun[0] / flat,
    dz = sun[2] / flat,
    S = new Float32Array(N)
  for (let j = 0, o = 0; j < n; j++)
    for (let i = 0; i < n; i++, o++) {
      const x = x0 + i * step,
        z = z0 + j * step,
        y = H[o] + 0.6
      let open = 1
      for (let d = step * 1.1; d < 240 && open > 0; d *= 1.24)
        open = min(open, 0.5 + ((y + d * tan - height(x + dx * d, z + dz * d)) / d) * sharp)
      S[o] = clamp(open) * cover(x, y, z)
    }
  const skin = new Skin(),
    q = [0, 0, 0, 0, 0]
  for (let j = 0, o = 0; j < n; j++)
    for (let i = 0; i < n; i++, o++) {
      const a = H[j * n + max(0, i - 1)],
        b = H[j * n + min(n - 1, i + 1)],
        e = H[max(0, j - 1) * n + i],
        f = H[min(n - 1, j + 1) * n + i],
        nx = (a - b) / (2 * step),
        nz = (e - f) / (2 * step),
        l = 1 / hypot(nx, 1, nz)
      const x = x0 + i * step,
        z = z0 + j * step
      skin.p.push(x, H[o], z)
      skin.u.push(x / 14, z / 14)
      skin.c.push(...paint(x, H[o], z, [nx * l, l, nz * l], D[o]))
      if (i < n - 1 && j < n - 1) skin.i.push(o, o + n, o + 1, o + n, o + n + 1, o + 1)
    }
  // The map is finer than the ground, so that single blocks can throw a shadow.
  const M = 512,
    texel = span / M,
    data = new Uint8Array(M * M * 4)
  for (let j = 0, o = 0; j < M; j++)
    for (let i = 0; i < M; i++, o += 4) data[o] = at(S, x0 + (i + 0.5) * texel, z0 + (j + 0.5) * texel) * 255
  const map = new T.DataTexture(data, M, M)
  map.minFilter = map.magFilter = T.LinearFilter
  map.needsUpdate = true
  const stamp = (x, z, r, h) => {
    const l = min(64, h / tan),
      u = (x - x0) / texel,
      v = (z - z0) / texel,
      k = Math.ceil((l + r) / texel) + 1
    for (let j = max(0, floor(v) - k); j <= min(M - 1, v + k); j++)
      for (let i = max(0, floor(u) - k); i <= min(M - 1, u + k); i++) {
        const a = (i + 0.5 - u) * texel,
          b = (j + 0.5 - v) * texel,
          f = -(a * dx + b * dz),
          w = abs(a * dz - b * dx),
          e = f < 0 ? hypot(f, w) / r : w / (r * (1 - 0.55 * clamp(f / l))) + max(0, f - l) / r
        const o = (j * M + i) * 4
        data[o] *= smooth(0.75, 1.12, e)
      }
  }
  // Light at x,z for road, rails and karts alike. Channel 1: lamps, soft. Channel 2: pools of sun in a dark place, with an edge.
  const lamp = (x, z, r, ch = 1) => {
    const u = (x - x0) / texel,
      v = (z - z0) / texel,
      k = Math.ceil(r / texel)
    for (let j = max(0, floor(v) - k); j <= min(M - 1, v + k); j++)
      for (let i = max(0, floor(u) - k); i <= min(M - 1, u + k); i++) {
        const o = (j * M + i) * 4 + ch,
          e = (hypot(i + 0.5 - u, j + 0.5 - v) * texel) / r
        data[o] = min(255, data[o] + 255 * (ch > 1 ? smooth(1, 0.6, e) : max(0, 1 - e) ** 2))
      }
  }
  return {
    mesh: skin.mesh(material, 'ground'),
    height,
    top: (x, z) => at(top, x, z),
    clear: (x, z) => at(D, x, z),
    open: (x, z) => at(S, x, z),
    map,
    stamp,
    lamp,
    at: [x0, z0],
    span,
  }
}

// A lumpy body with craters. shade(p,n,bright) -> linear light. pits: [direction, angular radius, depth]
function body(
  skin,
  at,
  r,
  { seed = 1, rough = 0.14, U = 40, V = 56, pits = [], shade, squash, spin = 0, scale = 0.1 }
) {
  const bright = new Float32Array((U + 1) * (V + 1)),
    C = cos(spin),
    S = sin(spin),
    edge = pits.map((p) => (p[1] * 2.2 < PI ? cos(p[1] * 2.2) : -2)) // beyond its edge a crater changes nothing
  skin.sheet(
    U + 1,
    V + 1,
    (i, j) => {
      const t = (i / U) * PI,
        f = ((j % V) / V) * TAU,
        q = [sin(t) * cos(f), cos(t), sin(t) * sin(f)]
      let k =
          1 +
          rough *
            (fbm(q[0] * 1.6 + seed, q[1] * 1.6 + q[2] * 2.2 + seed) * 1.3 +
              0.34 * fbm(q[0] * 4.6 + q[2] * 3, q[1] * 4.6 + seed)),
        b = 0
      for (let o = 0; o < pits.length; o++) {
        const [d, w, h] = pits[o]
        if (q[0] * d[0] + q[1] * d[1] + q[2] * d[2] < edge[o]) continue
        const e = Math.acos(clamp(dot(q, d), -1, 1)) / w
        if (e < 2.2) {
          k += h * (e < 1 ? -((1 - e * e) ** 1.4) + 0.2 * smooth(0.7, 1, e) : 0.2 * exp(-(e - 1) * 4.6))
          b = max(b, smooth(0.6, 1, e) * smooth(1.7, 1, e))
        }
      }
      if (squash) k = squash(q, k)
      bright[i * (V + 1) + j] = b
      const X = q[0] * r[0] * k,
        Y = q[1] * r[1] * k,
        Z = q[2] * r[2] * k
      return [
        at[0] + X * C - Z * S,
        at[1] + Y,
        at[2] + X * S + Z * C,
        (j / V) * max(1, Math.round((r[0] * TAU * scale) / 2)),
        ((i / U) * r[1] * PI * scale) / 2,
      ]
    },
    (p, n, i, j) => shade(p, n, bright[i * (V + 1) + j]),
    { wrap: true, out: () => at }
  )
}
// Loose blocks in the lee of nothing: thrown out of craters, a few big, many small.
export function boulders(skin, ground, rnd, spots, shade) {
  for (const [x, z, r] of spots) {
    if (ground.clear(x, z) < 13.6 + r * 1.5) continue
    const y = ground.height(x, z)
    if (r > 0.7) ground.stamp(x, z, r * 1.1, r * 1.0)
    body(skin, [x, y + r * 0.25, z], [r * (1 + rnd() * 0.5), r * (0.65 + rnd() * 0.35), r], {
      seed: rnd() * 90,
      rough: 0.42,
      U: r > 3 ? 9 : 5,
      V: r > 3 ? 12 : 7,
      shade,
      spin: rnd() * 6,
      scale: 0.16,
    })
  }
}

// Work lamps: small hard points with a halo, rows of [x,y,z,size in metres,r,g,b].
export function bulbs(list) {
  const g = new T.BufferGeometry(),
    set = (k, v, n) => g.setAttribute(k, new T.Float32BufferAttribute(v, n))
  set(
    'position',
    list.flatMap((l) => l.slice(0, 3)),
    3
  )
  set(
    'size',
    list.map((l) => l[3]),
    1
  )
  set(
    'color',
    list.flatMap((l) => l.slice(4)),
    3
  )
  const p = new T.Points(
    g,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexColors: true,
      vertexShader:
        'attribute float size;varying vec3 c;void main(){vec4 mvPosition=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mvPosition;c=color;gl_PointSize=min(160.,size*620.*projectionMatrix[1][1]/gl_Position.w);}',
      fragmentShader:
        'varying vec3 c;void main(){float r=length(gl_PointCoord*2.-1.),a=max(0.,1.-r);gl_FragColor=vec4(mix(c,vec3(1.),smoothstep(.16,.08,r))*(smoothstep(.17,.11,r)*1.6+a*a*a*.55),1.);}',
    })
  )
  p.name = 'bulbs'
  return p
}
// A round bar from a to b, for masts, cables and struts.
export function bar(skin, a, b, r, color) {
  const d = unit(b.map((x, i) => x - a[i])),
    u = unit(abs(d[1]) > 0.9 ? [1, 0, 0] : [d[2], 0, -d[0]]),
    v = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]]
  skin.sheet(
    2,
    6,
    (i, j) => {
      const f = ((j % 5) / 5) * TAU,
        c = i ? b : a
      return [0, 1, 2].map((o) => c[o] + (u[o] * cos(f) + v[o] * sin(f)) * r).concat(j / 5, i)
    },
    (p, n) => color(n),
    {
      wrap: true,
      out: (p) =>
        [0, 1, 2].map((o) => {
          const t = clamp(
            dot(
              p.slice(0, 3).map((x, i) => x - a[i]),
              d
            ),
            0,
            hypot(...b.map((x, i) => x - a[i]))
          )
          return a[o] + d[o] * t
        }),
    }
  )
}

// Craters of every size on one square that repeats: slope along x and z, and how fresh the ground is. Painted once.
let pock
export function craters() {
  if (pock) return pock
  const N = 512,
    h = new Float32Array(N * N),
    fresh = new Float32Array(N * N).fill(0.5),
    r = random(4471),
    data = new Uint8Array(N * N * 4)
  for (let k = 0; k < 250; k++) {
    const R = 2.2 + 58 * (1 - (k / 250) ** 0.25),
      x = r() * N,
      y = r() * N,
      deep = R * 0.3 * (0.35 + 0.65 * r()),
      new_ = r(),
      e = Math.ceil(R * 1.9)
    for (let j = -e; j <= e; j++)
      for (let i = -e; i <= e; i++) {
        const d = (hypot(i, j) / R) * (1 + 0.07 * sin(Math.atan2(j, i) * 5 + k)),
          o = ((y + j) & (N - 1)) * N + ((x + i) & (N - 1))
        if (d > 1.9) continue
        const bowl =
            d < 1 ? d * d * 1.35 - 1.1 + (d < 0.32 ? (0.32 - d) * 0.5 : 0) : 0.25 * exp(-(d - 1) * 4.2),
          keep = d < 1 ? smooth(1, 0.75, d) : 0
        h[o] = h[o] * (1 - keep * 0.85) + deep * max(bowl, -0.8)
        if (new_ > 0.72)
          fresh[o] = max(fresh[o], 0.5 + 0.5 * (d < 1 ? 0.55 : exp(-(d - 1) * 3.4)) * (new_ - 0.5) * 2)
      }
  }
  for (let j = 0, o = 0; j < N; j++)
    for (let i = 0; i < N; i++, o++) {
      const grain = (noise(i * 0.5, j * 0.5) + noise(i * 0.21 + 9, j * 0.21)) * 0.25,
        dx = h[j * N + ((i + 1) & (N - 1))] - h[j * N + ((i - 1) & (N - 1))],
        dy = h[((j + 1) & (N - 1)) * N + i] - h[((j - 1) & (N - 1)) * N + i]
      data[o * 4] = 127.5 + clamp(dx * 0.5 + grain * 0.13, -1, 1) * 127
      data[o * 4 + 1] = 127.5 + clamp(dy * 0.5 - grain * 0.13, -1, 1) * 127
      data[o * 4 + 2] = fresh[o] * 255
      data[o * 4 + 3] = 255
    }
  pock = new T.DataTexture(data, N, N)
  pock.wrapS = pock.wrapT = T.RepeatWrapping
  pock.magFilter = T.LinearFilter
  pock.minFilter = T.LinearMipmapLinearFilter
  pock.generateMipmaps = true
  pock.anisotropy = 4
  pock.needsUpdate = true
  return pock
}
export const vec = (v) => ({ value: new T.Vector3(...v) })
