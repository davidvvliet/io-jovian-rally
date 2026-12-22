import { survey, sight } from './survey.js'
import { fissures } from './io.js'
import { surface, family } from './surface.js'
import { landmarkSites } from './landmarks.js'
import { europa } from './europa.js'
import { basin } from './clefts.js'
import { ganymede } from './ganymede.js'
// Outer moon scenery. Each landscape uses one mesh of baked rock and ice.
// Other passes are translucent light, suspended particles or marine life.
import * as T from 'three'
import { random, clamp, lerp, TAU } from './mesh.js'

const { sin, cos, abs, min, max, floor, sqrt } = Math

// Make a 256-square seamless monochrome relief from crossed stress lines,
// irregular faults, scratches and chips. Hue and direct light live on vertices.
function relief(seed) {
  const size = 256,
    rand = random(seed)
  const height = new Float32Array(size * size),
    texels = new Uint8Array(size * size * 4)
  const grain = Float32Array.from(height, () => rand() - 0.5)
  const index = (x, y) => (x & 255) + (y & 255) * 256
  function noise(u, v, f) {
    const i = floor(u),
      j = floor(v),
      mask = f - 1
    const t = u - i,
      s = v - j
    const at = (x, y) => grain[(x & mask) + ((y & mask) << 8)]
    return lerp(lerp(at(i, j), at(i + 1, j), t), lerp(at(i, j + 1), at(i + 1, j + 1), t), s)
  }
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = index(x, y),
        u = x / size,
        v = y / size
      const a = noise(u * 8, v * 8, 8),
        b = noise(u * 16, v * 16, 16),
        c = noise(u * 64, v * 64, 64)
      const fault = sin(TAU * (u * 4 + v * 2 + 0.46 * a + 0.28 * b + 0.08 * c))
      const layers = sin(TAU * (9 * u + 45 * v + b * 2 + a))
      height[i] = 3.4 * a + 2 * b + c + 0.56 * grain[i] + 0.17 * layers - 2 * max(0, 1 - 4 * abs(fault))
    }
  for (let k = 0; k < 280; k++) {
    const x = rand() * 256,
      y = rand() * 256,
      dir = (rand() - 0.5) * 0.95 + (k % 4 === 0 ? 1.3 : 0)
    const len = 6 + rand() ** 2 * 87,
      depth = 0.12 + rand() * 0.95
    for (let j = 0; j < len; j++) {
      const i = index(floor(x + j * sin(dir)), floor(y + j * cos(dir)))
      height[i] -= depth * (1 - j / len)
    }
  }
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = index(x, y)
      const d =
        height[index(x - 1, y)] - height[index(x + 1, y)] + height[index(x, y + 1)] - height[index(x, y - 1)]
      const m = clamp(0.64 + 0.116 * height[i] - 0.132 * d, 0.13, 1)
      texels[i * 4] = texels[i * 4 + 1] = texels[i * 4 + 2] = 255 * m
      texels[i * 4 + 3] = 255
    }
  const map = new T.DataTexture(texels, size, size)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.minFilter = T.LinearMipmapLinearFilter
  map.magFilter = T.LinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}

// Vertex layout [x,y,z, sRGB pigment, exposure]. Dominant-axis projection
// lets adjacent facets share their texture coordinates most of the time.
class Strata {
  constructor() {
    this.points = []
    this.rgb = []
    this.uv = []
    this.indices = []
    this.palette = new Map()
  }
  pigment(c) {
    if (!this.palette.has(c)) {
      const col = new T.Color(c)
      if (this.tint) col.multiply(this.tint)
      this.palette.set(c, col)
    }
    return this.palette.get(c)
  }
  face(a, b, c, d) {
    const x = b[0] - a[0],
      y = b[1] - a[1],
      z = b[2] - a[2]
    const u = c[0] - a[0],
      v = c[1] - a[1],
      w = c[2] - a[2]
    const nx = y * w - z * v,
      ny = z * u - x * w,
      nz = x * v - y * u
    const inv = 1 / sqrt(nx * nx + ny * ny + nz * nz + 0.00001)
    const light = clamp((-0.745 * nx + 0.459 * ny + 0.484 * nz) * inv)
    const cool = 0.14 + 0.08 * max(0, ny * inv)
    const shine = 1.24 * light + 0.12
    const i = this.points.length / 3
    for (const p of d ? [a, b, c, d] : [a, b, c]) {
      const col = this.pigment(p[3]),
        e = p[4] ?? 1
      this.points.push(p[0], p[1], p[2])
      if (this.dawn) {
        // Sun just over the lip of the basin. A broken band of exposed
        // ice reflects the blue sky even on the dark side of the wall.
        const beam = clamp((-0.305 * nx + 0.13 * ny - 0.943 * nz) * inv)
        const cap = clamp((p[1] + 3) * 0.042)
        const k = e * (0.7 + cap * 0.52),
          glint = beam * beam * cap
        this.rgb.push(
          col.r * k * (0.25 + shine * 0.21 + beam * 3.42) + glint * 0.18,
          col.g * k * (0.55 + shine * 0.35 + beam * 1.69) + glint * 0.054,
          col.b * k * (1.43 + shine * 0.47 + beam * 0.55) + cap * 0.06
        )
      } else if (this.auroral) {
        // Broad curtains cast teal and violet bands across exposed ice.
        const band = 0.5 + 0.5 * sin(p[0] * 0.046 + p[2] * 0.024)
        const ice = clamp((col.b + col.r) * 0.68 + 0.26 + ny * inv * 0.24)
        const k = e * (1 + 0.21 * ice)
        this.rgb.push(
          col.r * k * (1.14 * (cool + shine) + 0.26 * (1 - band)),
          col.g * k * (0.39 + shine * 1.22 + 0.58 * band) + ice * band * 0.06,
          col.b * k * (0.94 + shine * 1.43) + ice * 0.066
        )
      } else
        this.rgb.push(
          col.r * e * (cool + shine) * 1.45,
          col.g * e * (cool * 1.3 + shine) * 1.4,
          col.b * e * (cool * 2 + shine) * 1.32
        )
      if (abs(ny) * inv > 0.73) this.uv.push(p[0] / 18, p[2] / 18)
      else this.uv.push((abs(nx) > abs(nz) ? p[2] : p[0]) / 15, p[1] / 21)
    }
    this.indices.push(i, i + 1, i + 2)
    if (d) this.indices.push(i, i + 2, i + 3)
  }
  // Rows run clockwise from +Z. The last sample is joined to the first.
  join(row, next) {
    for (let i = 0; i < row.length; i++) {
      const j = (i + 1) % row.length
      this.face(row[i], row[j], next[j], next[i])
    }
  }
  finish(scene, seed, ceilingTime) {
    if (!this.points.length) return
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.points, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(this.rgb, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2))
    g.setIndex(this.indices)
    const m = new T.MeshBasicMaterial({ map: relief(seed), vertexColors: true, side: T.DoubleSide })
    if (this.minor) {
      // Colour and chips at different resolutions break up tiling across
      // large faces. Both textures are reused for an entire landscape.
      const cliff = surface(this.minor, 'cliff')
      m.onBeforeCompile = (shader) => {
        shader.uniforms.cliffMap = { value: cliff }
        shader.fragmentShader =
          'uniform sampler2D cliffMap;\n' +
          shader.fragmentShader.replace(
            '#include <map_fragment>',
            `
          vec3 stone=texture2D(cliffMap,vMapUv*1.67).rgb;
          vec3 chips=texture2D(map,vMapUv*2.71).rgb;
          vec3 ridges=texture2D(map,vMapUv*vec2(.64,1.13)).rgb;
          float amount=dot(stone,vec3(.26,.58,.16));
          vec3 tint=stone/(amount+.085);
          diffuseColor.rgb*=mix(vec3(.84),tint,.47)*(chips*.53+ridges*.55)*(.78+.95*amount);
        `
          )
      }
    }
    if (ceilingTime) {
      // Interfering caustic fronts on the underside of the glacier.
      m.onBeforeCompile = (shader) => {
        shader.uniforms.clock = ceilingTime
        shader.fragmentShader =
          'uniform float clock;\n' +
          shader.fragmentShader.replace(
            '#include <color_fragment>',
            `
          #include <color_fragment>
          vec2 q=vMapUv*7.;
          float t=clock*.21;
          float a=sin(q.x+1.47*sin(.61*q.y-t)+t)+cos(q.y+sin(q.x*.73+t));
          float b=sin(q.x*1.1-q.y*.7+sin(q.y+t)+t)+cos(q.x*.42+q.y*.94-t);
          float corona=1.-smoothstep(.0,.22,abs(max(a,b)-.28));
          diffuseColor.rgb=diffuseColor.rgb*(1.29+corona*2.4)+vec3(.0,.022,.063)*corona;
        `
          )
      }
    }
    const rock = new T.Mesh(g, m)
    rock.name = 'Stratigraphy'
    scene.add(rock)
  }
}

// Height, radial scale, and palette down a vertical cross section. The
// lowest course is buried to prevent gaps where the floor slopes away.
const profiles = {
  cinder: [
    [-0.1, 1, 0x442820],
    [0.28, 0.64, 0x85452b],
    [0.48, 0.58, 0x332a29],
    [0.69, 0.4, 0x7c4a2a],
    [0.93, 0.36, 0xa88156],
    [1, 0.23, 0x432821],
  ],
  spur: [
    [-0.05, 1, 0x342f2e],
    [0.19, 0.81, 0x766e63],
    [0.39, 0.58, 0x484549],
    [0.44, 0.55, 0xbaa992],
    [0.66, 0.51, 0x555354],
    [0.86, 0.47, 0x8f9495],
    [1, 0.34, 0xceccbf],
  ],
  shard: [
    [-0.1, 1, 0x544d47],
    [0.36, 0.79, 0x78726a],
    [0.71, 0.55, 0x85949c],
    [1, 0.41, 0xd4dbd7],
  ],
  spire: [
    [-0.06, 1, 0x504c50],
    [0.24, 0.61, 0x736b64],
    [0.49, 0.49, 0x413f40],
    [0.68, 0.41, 0x999596],
    [0.73, 0.34, 0x6b6866],
    [0.91, 0.25, 0x969695],
    [1, 0.13, 0xdcc7ac],
  ],
  basalt: [
    [-0.1, 1, 0x0c272e],
    [0.28, 0.63, 0x114045],
    [0.59, 0.41, 0x186268],
    [1, 0.33, 0x458b86],
  ],
  smoker: [
    [-0.05, 1, 0x152f3c],
    [0.11, 0.61, 0x203e4a],
    [0.65, 0.33, 0x303a47],
    [0.82, 0.45, 0x724533],
    [0.94, 0.32, 0x321c23],
    [1, 0.38, 0xbd6c3d],
    [0.94, 0.2, 0xff9c42],
  ],
  plain: [
    [-0.05, 1, 0x514e4c],
    [0.38, 0.69, 0x76706b],
    [0.64, 0.54, 0x635e57],
    [0.82, 0.52, 0x998f84],
    [1, 0.37, 0xc1bab0],
  ],
}

function outcrop(env, type, x, z, r, h, count = 7) {
  const { rock, rand, ground } = env
  const profile = profiles[type],
    base = ground(x, z)
  const angle = rand() * TAU,
    tilt = type === 'smoker' ? 0.06 : 0.38
  const lean = (rand() - 0.5) * 2 * tilt * r
  const sides = Array.from({ length: count }, (_, i) => {
    const a = angle + (TAU * (i + rand() * 0.45)) / count
    return {
      u: sin(a),
      v: cos(a),
      size: 0.81 + 0.19 * rand(),
      height: 0.73 + rand() * 0.34,
      tone: 0.72 + 0.45 * rand(),
    }
  })
  let prev
  for (let k = 0; k < profile.length; k++) {
    const [t, rad, c] = profile[k]
    const row = sides.map(({ u, v, size, height, tone }) => {
      const b = rad * size * r * (0.87 + 0.13 * rand())
      const xx = x + u * b + lean * t,
        zz = z + v * b + lean * t * 0.38
      const y = k === 0 ? ground(xx, zz) - 0.95 : base + h * t * (height + (rand() - 0.5) * 0.061)
      const light = (k === 0 ? 0.41 : k === 1 ? 0.71 : 1) * tone
      return [xx, y, zz, c, light]
    })
    if (prev && type === 'smoker' && k === 2) {
      // Mineral collars accrete around the stem, with a shadow line
      // immediately below each projecting ledge.
      for (const [fraction, scale, pigment] of [
        [0.57, 0.81, 0x2a3939],
        [0.62, 1.26, 0xab794d],
      ]) {
        const shelf = row.map(([xx, y, zz], i) => {
          const f = scale * (1.44 + 0.15 * sin(1.65 * i))
          return [x + (xx - x) * f, base + (y - base) * fraction, z + (zz - z) * f, pigment]
        })
        rock.join(prev, shelf)
        prev = shelf
      }
    }
    if (prev) rock.join(prev, row)
    prev = row
  }
  const tip = [x + lean, base + h * 0.985, z + lean * 0.38, profile.at(-1)[2], 1.15]
  if (type === 'smoker') {
    tip[1] = base + h * 0.84
    tip[3] = 0xff8232
    tip[4] = 6
  }
  for (let i = 0; i < count; i++) rock.face(prev[i], prev[(i + 1) % count], tip)
}

// Triple ridges, steep scarps separated by shadowed channels.
function grooves(env, x, z, r, a) {
  const { rock, rand, ground } = env
  const h = r * (0.22 + rand() * 0.22)
  const ramp = [
    [-0.34, -0.15, 0x433c32],
    [-0.18, 0.27, 0x736656],
    [-0.11, 0.55, 0xa49b8b],
    [-0.094, 0.56, 0x3c3934],
    [-0.08, 0.67, 0x727a81],
    [-0.042, 0.86, 0x515a64],
    [-0.026, 0.94, 0xadc2cd],
    [0, 1, 0xe3f4f9],
    [0.04, 0.93, 0xb6c1c8],
    [0.06, 0.7, 0x515357],
    [0.1, 0.68, 0x94908b],
    [0.18, 0.05, 0x584e45],
    [0.25, -0.1, 0x302d2a],
  ]
  const wave = rand() * 6
  for (let k = -1; k <= 1; k++) {
    let last
    for (let j = 0; j <= 12; j++) {
      const t = j / 12,
        w = (t - 0.5) * 1.51 * r
      const edge = sin(t * Math.PI) ** 0.42
      const ridge =
        (0.58 + 0.34 * edge) * (0.88 + 0.18 * rand() + 0.076 * sin(t * 15 + wave)) * (k === 0 ? 1.42 : 0.97)
      const row = ramp.map(([offset, y, c]) => {
        const u = (k * 0.31 + offset + 0.067 * sin(t * 6 + wave) + rand() * 0.012) * r
        const xx = x + cos(a) * u + sin(a) * w,
          zz = z + sin(a) * u - cos(a) * w
        return [xx, ground(xx, zz) - 1 + h * y * ridge * edge, zz, c, 0.86 + 0.26 * rand()]
      })
      if (last) for (let i = 1; i < row.length; i++) rock.face(last[i - 1], last[i], row[i], row[i - 1])
      last = row
    }
  }
}

// Uplifted crater walls. A narrow white seam runs around each broken rim.
function crater(env, x, z, r, count) {
  const { rock, ground, rand } = env,
    first = rock.rgb.length
  const rings = [
    [1, -0.05, 0x514940],
    [0.9, 0.044, 0x807973],
    [0.84, 0.062, 0xbdb2a4],
    [0.82, 0.08, 0x676263],
    [0.81, 0.105, 0xd5d2ce],
    [0.78, 0.11, 0x50484a],
    [0.74, 0.111, 0x302e2d],
    [0.69, 0.143, 0x80766d],
    [0.64, 0.176, 0xb4ac9d],
    [0.61, 0.187, 0x625753],
    [0.6, 0.224, 0xe6e3da],
    [0.56, 0.239, 0xa49b8c],
    [0.54, 0.22, 0x706b61],
    [0.49, 0.11, 0x322e2b],
    [0.42, 0.1, 0x998979],
    [0.31, 0.03, 0x464441],
    [0.25, -0.04, 0x403838],
  ]
  const points = Array.from({ length: count }, (_, i) => {
    const a = (TAU * i) / count
    return [
      sin(a),
      cos(a),
      0.95 + 0.048 * sin(a * 5) + 0.04 * rand() - 0.04,
      0.86 + 0.18 * rand() + 0.14 * sin(a * 3) + 0.12 * sin(a * 7),
    ]
  })
  let last
  for (const [scale, h, c] of rings) {
    const row = points.map(([u, v, s, p]) => {
      const radius = r * scale * s * (0.994 + rand() * 0.006)
      const xx = x + radius * u,
        zz = z + radius * v
      return [xx, ground(xx, zz) + h * r * p - 0.22, zz, c, 0.78 + 0.39 * rand()]
    })
    if (last) rock.join(last, row)
    last = row
  }
  if (rock.dawn && !env.title) blend(rock.rgb, first, count)
  if (r > 28) outcrop(env, 'plain', x, z, r * 0.36, r * (0.19 + 0.16 * rand()), 9)
}

// A single continuous horizon. Measure the track's outer envelope in each
// direction, then fracture the high ground into low saddles and escarpments.
// On Callisto the repeated benches represent the impact basin's inner walls.
function horizon(env) {
  const { course, ground, id, rock, rand } = env,
    first = rock.rgb.length
  const { x: cx, z: cz } = course.center
  const count = 288
  const rays = Array.from({ length: count }, (_, i) => {
    const a = (i * TAU) / count,
      u = sin(a),
      v = cos(a)
    let span = 0
    for (const n of course.nodes) span = max(span, u * (n.x - cx) + v * (n.z - cz))
    const width = 92 + 33 * sin(a * 5) + 18 * sin(a * 13)
    const foot = span + 28 + 18 * (1 + cos(7 * a)) + rand() * 4
    const erosion = clamp(0.39 + 0.34 * sin(a * 6) + 0.25 * cos(a * 9) + 0.15 * sin(a * 19))
    const peak = 8 + erosion * (36 + rand() * 8) + rand() * 3
    return { u, v, width, foot, peak, shade: 0.79 + 0.41 * rand() }
  })
  const callisto = [
    [0, -0.1, 0x554739],
    [0.12, 0.17, 0x958678],
    [0.16, 0.2, 0x776764],
    [0.19, 0.26, 0xd3c4af],
    [0.22, 0.32, 0x4e4948],
    [0.29, 0.33, 0x847970],
    [0.35, 0.46, 0xbdb3a3],
    [0.37, 0.47, 0x7b7065],
    [0.38, 0.58, 0x514d4a],
    [0.41, 0.61, 0xd3c8b6],
    [0.48, 0.62, 0x999085],
    [0.57, 0.55, 0x4e4540],
    [0.65, 0.73, 0x766d65],
    [0.68, 0.75, 0xa99d90],
    [0.71, 0.78, 0x413b37],
    [0.73, 0.94, 0x95887e],
    [0.74, 0.96, 0xc3b9a7],
    [0.79, 1, 0xe6dfcf],
    [0.88, 0.91, 0xb6afa7],
    [1, 0.33, 0x655f58],
  ]
  let last
  for (const [s, h, c] of callisto) {
    const row = rays.map(({ u, v, width, foot, peak, shade }) => {
      const d = foot + (s + rand() * 0.008) * width,
        x = cx + u * d,
        z = cz + v * d
      const y = ground(x, z) + peak * (h + rand() * 0.027) - 0.85
      return [x, y, z, c, shade]
    })
    // The camera looks outward. Reverse the faces to light the inner flanks.
    if (last) rock.join(row, last)
    last = row
  }
  blend(rock.rgb, first, count)
}
// Quads of a ring, count to a row. Share colours between neighbours in a row, and leave the ledges crisp.
function blend(rgb, first, count) {
  for (let row = first; row < rgb.length; row += count * 12)
    for (let pass = 0; pass < 3; pass++)
      for (const [l, r] of [
        [0, 1],
        [3, 2],
      ])
        for (let k = 0; k < 3; k++) {
          const mean = (i) =>
            (rgb[row + ((i + count) % count) * 12 + l * 3 + k] +
              rgb[row + ((i + count) % count) * 12 + r * 3 + k]) /
            2
          const edge = Array.from({ length: count }, (_, i) => (mean(i - 1) + mean(i)) / 2)
          for (let i = 0; i < count; i++) {
            rgb[row + i * 12 + l * 3 + k] = edge[i]
            rgb[row + i * 12 + r * 3 + k] = edge[(i + 1) % count]
          }
        }
}

// One additive mesh per family of light effects. Colors in these small
// effects shaders are authored in display space, like the sky panorama.
class Glow {
  constructor() {
    this.xyz = []
    this.color = []
    this.index = []
    this.motion = []
  }
  point(x, y, z, c, alpha, a = 0, b = 0, d = 0, f = 0) {
    this.xyz.push(x, y, z)
    this.color.push((c >> 16) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255, alpha)
    this.motion.push(a, b, d, f)
    return this.xyz.length / 3 - 1
  }
  strip(a, b, c, d) {
    this.index.push(a, b, c, c, d, a)
  }
  finish(env, custom = '', fragment = '', sky = false) {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.xyz, 3))
    g.setAttribute('tint', new T.Float32BufferAttribute(this.color, 4))
    g.setAttribute('params', new T.Float32BufferAttribute(this.motion, 4))
    g.setIndex(this.index)
    const m = new T.ShaderMaterial({
      depthWrite: false,
      transparent: true,
      side: T.DoubleSide,
      blending: T.AdditiveBlending,
      forceSinglePass: true,
      uniforms: { time: env.time, depth: { value: env.id === 4 ? 171 : 450 } },
      vertexShader: `
        uniform float time, depth;
        attribute vec4 tint, params;
        varying vec4 light, p;
        void main(){
          vec3 v=position;
          light=tint; p=params;
          ${custom}
          ${
            sky
              ? `
            vec4 clip=projectionMatrix*vec4(mat3(viewMatrix)*v,1.);
            gl_Position=clip.xyww;`
              : `
            vec4 eye=modelViewMatrix*vec4(v,1.);
            light.a*=1.-smoothstep(depth*.28,depth,-eye.z);
            gl_Position=projectionMatrix*eye;`
          }
        }`,
      fragmentShader: `
        uniform float time;
        varying vec4 light,p;
        void main(){
          vec4 c=light;
          ${fragment}
          gl_FragColor=c;
        }`,
    })
    const obj = new T.Mesh(g, m)
    obj.frustumCulled = false
    env.scene.add(obj)
  }
}
function aurora(env) {
  const glow = new Glow()
  for (let k = 0; k < 2; k++) {
    let prev
    for (let i = 0; i <= 720; i++) {
      const a = (i * TAU) / 720
      const theta = a + 0.038 * sin(17 * a + 0.31 * k) + 0.027 * sin(32 * a + 1.5 * k)
      const h = 0.175 + 0.075 * k + 0.054 * sin(4 * a + 0.3 * k) + 0.021 * sin(8 * a + 1.4)
      const x = sin(theta),
        z = -cos(theta)
      const shade = 0.44 + 0.22 * sin(a * 7) + 0.17 * sin(a * 13 + 3 * k) + 0.11 * sin(a * 22)
      // Leave a gap around Jupiter in the title composition.
      const intensity = shade * clamp((1 - cos(theta - 0.214) - 0.003) * 58)
      const bottom = glow.point(x, h, z, 0x50ffde, intensity, a, 0, k)
      const top = glow.point(x, h + 0.198 + 0.096 * sin(a * 5), z, 0xbf78f8, intensity, a, 1, k)
      if (prev) glow.strip(prev[0], prev[1], top, bottom)
      prev = [bottom, top]
    }
  }
  glow.finish(
    env,
    `
    v.y+=.013*sin(9.*p.x+time*.28+p.z)+.005*cos(27.*p.x-time*.55);
  `,
    `
    float phase=p.x*317.+sin(p.x*37.+time*.4)*6.+time*.33;
    float curtains=.77+.18*sin(phase)+.16*sin(2.6*phase+time*.2);
    c.a*=curtains*smoothstep(.0,.075,p.y)*pow(max(0.,1.-p.y),2.75);
    c.rgb=mix(c.rgb,vec3(.5,.25,1.),smoothstep(.16,.56,p.y));
  `,
    true
  )
}

// Fountain particles are ballistic in the ice field and rise as columns
// of hot particulate in water. Their seeds never change on the CPU.
function plumes(env) {
  if (!env.sites.length) return
  const { rand, sites } = env,
    under = env.id === 4
  const xyz = [],
    motion = []
  for (const [x, y, z, h] of sites)
    for (let i = 0; i < (under ? 85 : 168); i++) {
      xyz.push(x, y, z)
      motion.push(rand(), rand() * TAU, h * (0.44 + 0.56 * rand()), rand())
    }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
  g.setAttribute('motion', new T.Float32BufferAttribute(motion, 4))
  const m = new T.ShaderMaterial({
    uniforms: { time: env.time },
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader: `
      uniform float time;
      attribute vec4 motion;
      varying vec4 light;
      void main(){
        float a=motion.y, h=motion.z;
        float t=fract(motion.x+time*(.12+.14*motion.w));
        vec3 v=position;
        float size=0.;
        ${
          under
            ? `
          v.y+=h*t;
          v.x+=1.55*sin(v.y*.47+time*.48)*t;
          v.xz+=vec2(cos(a),sin(a))*(.46+2.*t);
          size=motion.w>.5?2.3+5.*t:.21;
          light=vec4(mix(vec3(1.,.395,.07),vec3(.16,.93,.84),smoothstep(.08,.46,t)),
            (.35+.32*motion.w)*(1.-t));
        `
            : `
          v.y+=h*(1.-pow(abs(1.-1.35*t),2.));
          v.xz+=vec2(cos(a),sin(a))*(.22+h*t*(.09+.12*motion.w));
          v.x+=h*.17*t*t;
          size=motion.w>.3?1.4+8.*t:.33;
          light=vec4(.49,.87,1.,(motion.w>.3?.155:.95)*(1.-t*t));
        `
        }
        vec4 eye=modelViewMatrix*vec4(v,1.);
        light.a*=1.-smoothstep(${under ? '35.,162.' : '70.,393.'},-eye.z);
        gl_Position=projectionMatrix*eye;
        gl_PointSize=clamp(730.*size/max(1.,-eye.z),1.,138.);
      }`,
    fragmentShader: `
      varying vec4 light;
      void main(){
        vec2 p=gl_PointCoord*2.-1.;
        gl_FragColor=vec4(light.rgb,light.a*pow(max(0.,1.-dot(p,p)),3.));
      }`,
  })
  const points = new T.Points(g, m)
  points.frustumCulled = false
  env.scene.add(points)
}

function chimney(env, x, z, r, h) {
  const { ground, rand, sites } = env
  outcrop(env, 'smoker', x, z, r, h, 9)
  sites.push([x, ground(x, z) + h * 0.89, z, 11 + h * 0.51, r])
  for (let j = 0; j < 3; j++) {
    const a = (TAU * (j + rand() * 0.42)) / 3
    outcrop(
      env,
      'smoker',
      x + r * 0.7 * sin(a),
      z + r * 0.7 * cos(a),
      r * (0.28 + 0.22 * rand()),
      h * (0.21 + 0.48 * rand()),
      6
    )
  }
}

// Bell, radial canals and long trailing arms share one animated draw.
// Each vertex knows its lateral offset from the animal's axis, the bell
// radius, and its signed height. Negative height tracks tentacle length.
function jellyfish(env) {
  const glow = new Glow()
  const { rand } = env
  for (const [x, y, z, r] of env.jellies) {
    const colors = rand() < 0.63 ? [0x3efadc, 0x425cff, 0xbefaff] : [0xff59a2, 0xbb39ff, 0xffde8a]
    const point = (u, h, v, c, a) => glow.point(x + u * r, y + h * r, z + v * r, c, a, u * r, v * r, h, r)
    const slices = 20
    let last
    for (const [d, h, c, opacity] of [
      [0, 0.78, 2, 0.57],
      [0.43, 0.71, 0, 0.37],
      [0.75, 0.48, 0, 0.29],
      [0.96, 0.21, 1, 0.28],
      [1, 0.06, 2, 0.77],
      [1, 0, 0, 0.92],
      [0.78, 0.08, 1, 0.35],
      [0.38, 0.29, 0, 0.58],
      [0, 0.29, 2, 0.6],
    ]) {
      const row = []
      for (let i = 0; i < slices; i++) {
        const a = (i * TAU) / slices,
          flute = (i % 2) * 0.044 * d
        row.push(point(sin(a) * (d - flute), h + flute, cos(a) * (d - flute), colors[c], opacity))
      }
      if (last)
        for (let i = 0; i < slices; i++) {
          const j = (i + 1) % slices
          glow.strip(last[i], last[j], row[j], row[i])
        }
      last = row
    }
    // Paired ribbons, wide fluted oral arms among the threadlike tendrils.
    for (let i = 0; i < 12; i++) {
      const a = (i * TAU) / 12,
        wide = i % 3 === 0
      const length = wide ? 2.1 + rand() * 0.55 : 1.8 + rand() * 2.7
      let prev
      for (let j = 0; j <= 14; j++) {
        const t = j / 14,
          theta = a + sin(t * 5) * 0.48 + t * 0.61
        const d = (wide ? 0.24 : 0.71) + sin(t * 14 + a) * 0.111 + sin(t * 6) * 0.071
        const w = (wide ? 0.126 + 0.069 * sin(t * 35) : 0.017) * (1 - 0.7 * t)
        const u = sin(theta) * d + 0.4 * t,
          v = cos(theta) * d
        const l = point(u - w, -t * length, v - w * 0.63, colors[wide ? 1 : 0], 0.77 * (1 - t * t))
        const m = point(u + w, -t * length, v + w * 0.63, colors[wide ? 2 : 0], 0.7 * (1 - t * t))
        if (prev) glow.strip(prev[0], prev[1], m, l)
        prev = [l, m]
      }
    }
  }
  glow.finish(
    env,
    `
    float phase=1.48*time+p.w*4.;
    float w=max(0.,-p.z);
    v.y+=p.w*(.36*sin(phase*.54)+.065*cos(phase));
    v.xz+=p.xy*(.11*sin(phase-.92*w)+.05*sin(2.*phase))*max(0.,1.-w);
    v.x+=p.w*(.32*sin(time*.56+p.w)+w*.17*sin(phase-.73*w));
    v.z+=p.w*(.25*cos(time*.4+p.w)+w*.11*cos(phase-.77*w));
    light.a*=.78+.19*cos(phase-.62*w);
  `,
    `
    // Radial canals carry a slow pulse toward the outer bell margin.
    if(p.z>.0){
      float angle=atan(p.x,p.y+.001);
      float vein=pow(abs(sin(6.*angle)),28.);
      float pulse=.5+.5*cos(length(p.xy)*2.6-time*1.63);
      c.rgb+=vec3(.39,.92,.81)*vein*(.4+.6*pulse);
    }
  `
  )
}

// Large filter feeders move on slow circular paths. Each vertex carries
// its anatomical position so a traveling wave can bend the paired fins
// from the shoulder outward. The thin caudal filaments follow the turn.
function planktonRays(env) {
  const body = new Glow(),
    shoal = new Glow()
  const rand = random(4533)
  function animal(x, y, z, size, heading) {
    const point = (u, v, h, c, a) => body.point(x, y + h * size, z, c, a, u, v, heading, size)
    for (const side of [-1, 1]) {
      let last
      for (let j = 0; j <= 12; j++) {
        const t = j / 12,
          x = t * side
        const front = 0.44 - 0.61 * t ** 1.44 + 0.092 * Math.exp(-((t - 0.15) ** 2) * 152)
        const back = -0.54 + 0.36 * t ** 0.62
        const row = []
        for (const [k, c, alpha] of [
          [0, 0x6affd7, 0.94],
          [0.057, 0x20aeca, 0.94],
          [0.16, 0x106e93, 0.74],
          [0.49, 0x102e64, 0.66],
          [0.84, 0x275a8d, 0.64],
          [0.96, 0x65d5fa, 0.76],
          [1, 0x527cff, 0.58],
        ]) {
          const y = -sin(k * Math.PI) * (0.033 + 0.175 * Math.exp(-t * 6)) * (1 - t) + 0.065 * x
          row.push(point(x, lerp(front, back, k), y, c, alpha))
        }
        if (last)
          for (let k = 0; k < row.length - 1; k++) body.strip(last[k], row[k], row[k + 1], last[k + 1])
        last = row
      }
      // Forked whip tail and short curled lobes on either side of the mouth.
      for (const fork of [true, false]) {
        let prev
        for (let j = 0; j <= 10; j++) {
          const t = j / 10,
            w = (1 - 0.92 * t) * (fork ? 0.024 : 0.04)
          const u = fork ? 0.027 + 0.108 * t : 0.146 - 0.095 * t * t
          const v = fork ? -0.41 - 1.37 * t : 0.42 + 0.237 * t
          const h = fork ? 0.047 * t : 0.05 * cos(4 * t)
          const l = point(side * (u - w), v, h, 0x369ee4, 0.62)
          const r = point(side * (u + w), v, h, 0x78ffdf, 0.87)
          if (prev) body.strip(prev[0], prev[1], r, l)
          prev = [l, r]
        }
      }
    }
    // Small luminous companions school alongside the ray.
    for (let i = 0; i < 17; i++) {
      const a = TAU * rand(),
        r = 1.16 + rand() * 0.66
      const u = sin(a) * r,
        v = cos(a) * r - 0.67,
        h = (rand() - 0.5) * 0.7
      const fin = (dx, dz, dy, c) =>
        shoal.point(x, y + (h + dy) * size, z, c, 0.71, u + dx, v + dz, heading, size)
      const nose = fin(0, 0.12, 0.014, 0xaafffa),
        top = fin(0, 0.015, 0.037, 0x4cead1)
      const tail = fin(0, -0.059, 0, 0x0568a9),
        belly = fin(0.027, 0, -0.029, 0xfab477)
      shoal.strip(nose, top, tail, belly)
      shoal.index.push(tail, fin(-0.03, -0.12, 0.037, 0x46d3c7), fin(0.014, -0.097, -0.029, 0x46d3c7))
    }
  }
  if (env.title) animal(-5, 15, -67, 8.6, 0.87)
  else
    for (let i = 0; i < 10; i++) {
      const { x, z, a } = env.course.at(((i + 0.37) * env.course.len) / 10, i % 2 === 0 ? -21 : 21)
      animal(x, 16.4 + rand() * 6.8, z, 7.6 + rand() * 5.7, -a + 0.45 + rand() * 1.4)
    }
  const swim = `
    float phase=p.z+.145*time;
    float pulse=1.62*time+4.*p.z;
    vec2 axis=vec2(sin(phase),cos(phase));
    vec2 flank=vec2(axis.y,-axis.x);
    v.xz+=axis*p.y*p.w+flank*(p.x*p.w-10.);
    v.y+=1.7*sin(.29*time+.4*p.z);
  `
  body.finish(
    env,
    swim +
      `
    float span=abs(p.x);
    float beat=pulse-2.1*span+.76*p.y;
    v.y+=p.w*(.37*span*span*sin(beat)+.087*span*sin(beat-.58)+.14*p.x);
    v.xz+=flank*p.w*.12*max(0.,-p.y-.4)*sin(3.*p.y+pulse);
  `,
    `
    float s=abs(p.x);
    float angle=sin(44.*s+3.*p.y);
    float arc=smoothstep(.92,1.,cos(19.*p.y+sin(s*4.)*2.));
    float fleck=smoothstep(.76,.96,angle)*arc;
    float wave=.5+.5*cos(11.*s-time*2.);
    c.rgb+=vec3(.58,1.,.87)*(fleck+wave*.09);
  `
  )
  shoal.finish(
    env,
    swim +
      `
    v.y+=.58*sin(time*1.3+p.x*4.);
    v.xz+=.83*axis*cos(time*.6+p.y*2.);
  `
  )
}

// The shelf is a folded surface, with broad troughs and narrow cracks
// transmitting blue light. Light shafts descend from the brighter seams.
function shelf(env) {
  const { rand, title, course } = env
  const rock = new Strata()
  const cx = title ? 0 : course.center.x,
    cz = title ? -63 : course.center.z
  const ceiling = title ? 22 : 36,
    step = title ? 11 : 19,
    cells = title ? 38 : 56
  const shafts = new Glow()
  let last
  for (let i = 0; i <= cells; i++) {
    const row = []
    for (let j = 0; j <= cells; j++) {
      const x = cx + (i - cells / 2 + rand() * 0.41) * step
      const z = cz + (j - cells / 2 + rand() * 0.4) * step
      const seam = cos((x + z * 0.46) * 0.056 + 0.98 * sin(z * 0.037))
      const y = ceiling + rand() * 4 + seam * 6
      const c = seam > 0.84 ? 0x82fff1 : seam > 0.45 ? 0x11cbcd : 0x104666
      row.push([x, y, z, c, 0.83 + rand() * 1.26])
      if (seam > 0.74 && rand() < 0.52) {
        const l = shafts.point(x - 5, y, z, 0x3ceafa, 0.3, 0, 0)
        const r = shafts.point(x + 5, y, z, 0xabffed, 0.2, 1, 0)
        const b = shafts.point(x + 17, 0.3, z + 2, 0x0bf1ff, 0, 1, 1)
        const a = shafts.point(x - 4, 0.3, z + 2, 0x0bf9ff, 0, 0, 1)
        shafts.strip(l, r, b, a)
      }
    }
    if (last) for (let j = 0; j < cells; j++) rock.face(last[j], row[j], row[j + 1], last[j + 1])
    last = row
  }
  rock.finish(env.scene, 7025, env.time)
  shafts.finish(
    env,
    '',
    `
    float f=sin(p.x*3.14159);
    c.a*=max(0.,f)*(.76+.24*sin(36.*p.x+time*.38)+.15*sin(77.*p.x-time*.39));
  `
  )
}

function suspendedMatter(env) {
  const { title, course, rand, time } = env
  const dots = new T.BufferGeometry()
  const xyz = [],
    count = title ? 1900 : 6400
  for (let i = 0; i < count; i++) {
    const x = title ? rand() * 183 - 130 : course.center.x + rand() * 605 - 302
    const z = title ? rand() * 112 - 112 : course.center.z + rand() * 605 - 302
    xyz.push(x, rand() * (title ? 23 : 36), z)
  }
  dots.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
  const m = new T.ShaderMaterial({
    uniforms: { time },
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader: `
      uniform float time;
      varying float glow;
      void main(){
        vec3 v=position;
        v.x+=.87*sin(time*.23+v.y*.63);
        v.y+=1.34*sin(time*.28+v.x);
        vec4 eye=modelViewMatrix*vec4(v,1.);
        float d=-eye.z;
        gl_Position=projectionMatrix*eye;
        gl_PointSize=clamp(61./max(1.,d),1.35,4.);
        glow=(.48+.23*sin(v.x*21.+time))*smoothstep(4.,13.,d)*(1.-smoothstep(24.,119.,d));
      }`,
    fragmentShader: `
      varying float glow;
      void main(){
        vec2 uv=gl_PointCoord-.5;
        gl_FragColor=vec4(.49,1.,.97,glow*max(0.,1.-4.*dot(uv,uv)));
      }`,
  })
  env.scene.add(new T.Points(dots, m))
}

// Soft halos tie the erupting fluid to the mouth of a vent. Use the same
// sprite pass for faint diffuse light around the pelagic colonies.
function ventLight(env) {
  const xyz = [],
    data = []
  const fans = new Glow(),
    rand = random(291)
  for (const [x, y, z, h, r] of env.sites) {
    xyz.push(x, y + 0.8, z, x, y + 2, z, x, y + h * 0.35, z)
    data.push(10, 0, 1.1, 18, 0, 0.38, 33, 1, 0.11)
    // White chemosynthetic tubes and waving red plumes closest to heat.
    for (let j = 0; j < 14; j++) {
      const a = ((j + rand() * 0.37) * TAU) / 14,
        u = sin(a),
        v = cos(a)
      const height = r * (0.27 + 0.47 * rand()),
        dist = r * (0.75 + rand() * 0.34)
      const base = env.ground(x + u * dist, z + v * dist) - 0.18
      let prev
      for (const [t, w, c, opacity] of [
        [0, 0.12, 0x196c82, 0.04],
        [0.68, 0.096, 0xd9f4dc, 0.58],
        [0.72, 0.19, 0xf4461d, 0.68],
        [0.89, 0.28, 0xf83719, 0.77],
        [1, 0.098, 0xff902d, 0.63],
      ]) {
        const reach = dist + t * t * height * 0.46,
          xx = x + u * reach,
          zz = z + v * reach
        const l = fans.point(xx + w * v, base + t * height, zz - w * u, c, opacity, t, a)
        const m = fans.point(xx - w * v, base + t * height, zz + w * u, c, opacity, t, a)
        if (prev) fans.strip(prev[0], prev[1], m, l)
        prev = [l, m]
      }
    }
  }
  fans.finish(
    env,
    `
    v.x+=.21*p.x*p.x*sin(position.y+time*1.6+1.2*p.y);
    v.z+=.13*p.x*p.x*cos(position.x+time*2.);
  `
  )
  for (const [x, y, z, r] of env.jellies) {
    xyz.push(x, y, z)
    data.push(r * 6.4, 1, 0.17)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
  g.setAttribute('lamp', new T.Float32BufferAttribute(data, 3))
  const mat = new T.ShaderMaterial({
    uniforms: { time: env.time },
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    vertexShader: `
      uniform float time;
      attribute vec3 lamp;
      varying vec4 rgba;
      void main(){
        vec4 eye=modelViewMatrix*vec4(position,1.);
        float d=-eye.z;
        float pulse=.9+.1*sin(position.x+time*2.);
        rgba=vec4(mix(vec3(1.,.24,.037),vec3(.0,.83,.96),lamp.y),
          pulse*lamp.z*(1.-smoothstep(42.,156.,d)));
        gl_Position=projectionMatrix*eye;
        gl_PointSize=clamp(730.*lamp.x/max(d,1.),2.,244.);
      }`,
    fragmentShader: `
      varying vec4 rgba;
      void main(){
        vec2 uv=gl_PointCoord-.5;
        gl_FragColor=vec4(rgba.rgb,rgba.a*pow(max(0.,1.-4.*dot(uv,uv)),4.));
      }`,
  })
  env.scene.add(new T.Points(g, mat))
}

function titleLandscape(env) {
  const { id, rand } = env
  if (id === 4) {
    for (let k = 0; k < 34; k++) {
      const x = -115 + rand() * 177,
        z = -90 - rand() * 42
      outcrop(env, 'basalt', x, z, 7 + rand() * 10, 5 + rand() * 14)
    }
    for (const site of [
      [-42, -77, 6, 14],
      [-38, -75, 5, 8],
      [25, -64, 5, 13],
      [16, -53, 3, 6],
      [-15, -45, 3, 4],
    ])
      chimney(env, ...site)
    env.jellies.push(
      [-14, 10.7, -36, 3.45],
      [-24, 12, -51, 1.85],
      [12, 11, -43, 1.7],
      [-6, 13, -41, 1.26],
      [7, 14, -52, 2.46],
      [-8, 8, -50, 1.07],
      [9, 16, -65, 1.26]
    )
    return
  }
  if (id === 1) return europa(env, [])
  // Stage a lower saddle at center so Jupiter and the driver read clearly.
  for (let i = 0; i < 40; i++) {
    const x = -182 + 7.3 * i,
      z = -161 - rand() * 56
    const h = (12 + rand() * 22) * lerp(0.235, 1, clamp(abs(x) / 69))
    outcrop(
      env,
      ['cinder', null, 'spur', 'plain'][id],
      x,
      z,
      17 + rand() * 19,
      h * (id === 3 ? 0.45 : id === 2 ? 0.78 : 1)
    )
  }
  if (id === 0) {
    caldera(env, -32, -99, 33, 16)
    caldera(env, 28, -96, 19, 9)
    for (let i = 0; i < 19; i++)
      outcrop(env, 'cinder', -60 + 5 * i, -66 + rand() * 11, 4 + rand() * 4, 2 + rand() * 4)
  } else if (id === 2) {
    grooves(env, -30, -89, 23, 1.1)
    grooves(env, 27, -103, 25, -0.97)
    for (const [x, z, r, h] of [
      [-43, -79, 16, 15],
      [-37, -84, 13, 11],
      [-17, -61, 5, 6],
      [23, -64, 9, 8],
    ]) {
      outcrop(env, 'spur', x, z, r, h)
      for (let i = 0; i < 5; i++)
        outcrop(
          env,
          'shard',
          x + r * (rand() - 0.5) * 1.88,
          z + rand() * r,
          r * 0.4,
          h * (0.11 + rand() * 0.45)
        )
    }
  } else {
    crater(env, -44, -111, 62, 76)
    crater(env, 34, -85, 37, 57)
    crater(env, -8, -137, 38, 56)
    for (const [x, z, r, h] of [
      [-63, -62, 11, 5],
      [-44, -118, 11, 16],
      [-14, -65, 9, 3],
      [28, -65, 9, 7],
    ])
      outcrop(env, 'plain', x, z, r, h, 11)
  }
}

// Minor bodies have permanent course seeds. Vary the rock chemistry,
// horizon profile, spacing and height of features independently for each.
function caldera(env, x, z, r, h) {
  const { rock, ground, rand } = env
  const n = 22,
    top = ground(x, z) + h
  const rays = Array.from({ length: n }, (_, i) => {
    const a = (TAU * (i + 0.57 * rand())) / n
    return [cos(a), -sin(a), 0.84 + 0.16 * rand(), 0.5 + rand() * 0.29]
  })
  let prev
  for (const [d, v, c, e] of [
    [1, 0, 0x5f3025, 1],
    [0.63, 0.46, 0x703725, 1],
    [0.34, 0.88, 0x3e2a26, 1],
    [0.26, 0.99, 0xf87426, 1.5],
    [0.22, 1, 0xffc555, 2.7],
    [0.16, 0.94, 0xff4808, 4],
  ]) {
    const row = rays.map(([u, w, size, lit], j) => {
      const xx = x + u * r * d * size,
        zz = z + w * r * d * size
      const yy = lerp(ground(xx, zz) - 1, top + (size - 0.91) * h, v)
      const channel = j % 4 === 0 && d >= 0.34
      return [xx, yy, zz, channel ? 0xff5008 : c, channel ? e * v * 1.9 : e * lit]
    })
    if (prev) rock.join(prev, row)
    prev = row
  }
  for (let i = 0; i < n; i++) rock.face(prev[i], prev[(i + 1) % n], [x, top - 0.1 * h, z, 0xffb339, 4])
}

// Broken fault faces with real shelves. Each formation has a dominant
// bedding direction and a second, finer scale of fractures around its lip.
function massif(env, x, z, r, h, azimuth, far = false) {
  const { rock, id, ground, rand } = env
  const polar = id === 1,
    large = far && r >= 31,
    steps = large ? 21 : far ? 9 : 15
  const teeth = 3 + floor(rand() * 4),
    phase = rand() * TAU
  const stretch = 0.54 + 0.34 * rand(),
    slope = large ? 0.055 + rand() * 0.15 : 0.09 + rand() * 0.18
  const shift = rand() * 0.26 - 0.13
  const base = ground(x, z),
    ca = cos(azimuth),
    sa = sin(azimuth)
  const cap = polar ? 0.62 + rand() * 0.17 : 0.32 + rand() * 0.31
  const levels = large
    ? [
        [1, -0.25, 0.25],
        [0.84, 0.19, 0.62],
        [0.82, 0.28, 0.85],
        [0.77, 0.31, 1.52],
        [0.74, 0.34, 0.34],
        [0.69, 0.49, 0.66],
        [0.61, 0.57, 0.88],
        [0.6, 0.6, 1.67],
        [0.57, 0.61, 0.35],
        [cap * 0.96, 0.79, 0.75],
        [cap * 0.94, 0.83, 1.25],
        [cap * 0.89, 0.845, 0.49],
        [cap * 0.86, 0.96, 0.88],
        [cap * 0.74, 1, 1.47],
      ]
    : far
      ? [
          [1, -0.14, 0.28],
          [0.86, 0.29, 0.64],
          [0.68, 0.61, 0.84],
          [cap, 0.94, 0.87],
          [cap * 0.86, 1, 1.37],
        ]
      : [
          [1, -0.17, 0.27],
          [0.92, 0.14, 0.61],
          [0.83, 0.28, 0.88],
          [0.77, 0.32, 1.21],
          [0.76, 0.335, 0.47],
          [0.69, 0.55, 0.74],
          [0.66, 0.62, 1.32],
          [0.63, 0.64, 0.48],
          [cap * 0.94, 0.89, 0.89],
          [cap * 0.93, 0.97, 1.14],
          [cap * 0.76, 1, 1.51],
        ]
  const tones = env.tones
  const face = Array.from({ length: steps }, (_, i) => {
    const a = (TAU * (i + 0.28 * rand())) / steps
    const prominence = sin(teeth * a + phase) * 0.12 + rand() * 0.12
    const dx = sin(a) * (0.78 + prominence),
      dz = cos(a) * stretch * (0.86 + 0.13 * rand())
    return {
      u: dx * ca + dz * sa,
      v: dz * ca - dx * sa,
      tilt: dx * slope + 0.18 * prominence + 0.13 * (rand() - 0.5),
      rib: 0.67 + 0.5 * rand(),
    }
  })
  let last
  for (const [radius, tone, exposure] of levels) {
    const k = exposure > 1.32 ? 3 : tone < 0.23 ? 0 : tone < 0.58 || exposure < 0.5 ? 1 : tone < 0.96 ? 2 : 3
    const row = face.map(({ u, v, tilt, rib }) => {
      const scale = r * radius * (0.943 + rand() * 0.057)
      const xx = x + u * scale + shift * r * tone * ca,
        zz = z + v * scale - shift * r * tone * sa
      const lift = base + h * (tone + tilt * (0.5 + 0.5 * tone))
      const yy = tone < 0 ? ground(xx, zz) - 1.75 : lift + h * 0.013 * rand()
      return [xx, yy, zz, tones[k], exposure * rib]
    })
    if (last) rock.join(last, row)
    last = row
  }
  const top = [x + shift * r * ca, base + h * 1.013, z - shift * r * sa, tones[3], 1.16]
  for (let j = 0; j < last.length; j++) rock.face(last[j], last[(j + 1) % steps], top)
}

function satellite(env) {
  const { course, id, rand, rock, ground } = env,
    site = survey(course),
    mid = sight(course)
  // Keep colour continuous from the near shoulder to the skyline.
  // Exposure distinguishes the scarp, weathered face and sunlit lip.
  const layer = family(course.id),
    white = new T.Color(0xffffff)
  const sun = rand() * 0.13
  const glint = layer.name === 'pack ice' ? 0xf3fbff : layer.pale
  const lit = (hex, amount) => new T.Color(hex).lerp(white, amount).getHex()
  env.tones =
    layer.name === 'pack ice'
      ? [0x21445d, 0x468eb4, 0x93ceea, glint]
      : [layer.lo, lit(layer.base, 0.033), lit(layer.hi, 0.112 + sun), lit(glint, 0.19 + sun)]
  rock.tint = new T.Color(layer.hi)
  rock.tint.multiplyScalar(1 / Math.max(rock.tint.r, rock.tint.g, rock.tint.b)).lerp(white, 0.81)
  rock.minor = course.id
  const height = 0.71 + rand() * 0.59,
    phase = TAU * rand(),
    waves = 3 + floor(rand() * 6),
    vents = []
  const grid = course.at(-24),
    inner = course.id < 11,
    view = course.at(-20).a + 0.29
  // Leave both the station and its approach clear. At the four inner
  // moons a low saddle in the direction of Jupiter opens the start vista.
  function clearance(x, z) {
    const d = course.project(x, z).d - 17
    const base = Math.hypot(x - site.x, z - site.z) - site.r
    return min(d, base, Math.hypot(x - mid.x, z - mid.z) - mid.r)
  }
  function skyline(x, z) {
    const a = Math.atan2(x - grid.x, grid.z - z)
    return 1 - (inner ? 0.9 : 0.61) * clamp((cos(a - view) - 0.49) * 2.45)
  }
  // A broken chain along the outer envelope. Staggered, overlapping
  // masses leave gaps for the sky instead of building an enclosing wall.
  for (let i = 0; i < 46; i++) {
    const a = (i * TAU) / 46,
      u = sin(a),
      v = cos(a),
      cx = course.center.x,
      cz = course.center.z
    let span = 0
    for (const p of course.nodes) span = max(span, (p.x - cx) * u + (p.z - cz) * v)
    const r = 36 + rand() * 54,
      d = span + r * 1.13 + 38 + rand() * 58
    const x = cx + u * d,
      z = cz + v * d
    const h =
      min(r * 0.88, (0.76 + 0.48 * cos(a * waves + phase)) * height * (19 + rand() * 40)) * skyline(x, z)
    if (h > 5) massif(env, x, z, r, h, a, true)
  }
  const count = 33 + floor(rand() * 15),
    balance = 0.31 + rand() * 0.36
  for (let i = 0; i < count; i++) {
    const side = rand() < balance ? 1 : -1
    const s = (course.len * (i + 0.82 * rand())) / count
    const { x, z, a } = course.at(s, side * (39 + rand() * 56))
    const r = min(clearance(x, z) / 1.3, 18 + rand() * 42)
    if (r < 8) continue
    const h = min(r * 1.07, (12 + rand() * 28) * height) * skyline(x, z)
    if (h < 2.5) continue
    if (id === 0 && r > 16 && (i % 3 === 0 || !vents.length) && h > 8) {
      vents.push([x, z, r * 1.12, min(r * 0.88, h * 1.21)])
      continue
    }
    if (id === 3 && i % 5 === 0 && r > 18) {
      crater(env, x, z, r, 36)
      continue
    }
    if (id === 2 && i % 4 === 1) {
      grooves(env, x, z, r * 0.94, a)
      continue
    }
    if (id === 1 && i % 5 === 0) env.sites.push([x, ground(x, z), z, h * 1.15])
    const direction = a + TAU * 0.25 + (rand() - 0.5) * 0.62
    massif(env, x, z, r * 0.9, h, direction)
    for (let j = 0; j < 3; j++) {
      const az = direction + (TAU * (j + 0.65 * rand())) / 3
      const dx = x + sin(az) * r * 0.69,
        dz = z + cos(az) * r * 0.69
      const width = r * (0.23 + 0.23 * rand())
      massif(
        env,
        dx,
        dz,
        width,
        min(width * 1.29, h * (0.25 + 0.57 * rand())),
        direction + 0.38 * rand(),
        true
      )
    }
  }
  if (vents.length) fissures(env.scene, env.time, course, vents)
}
// Race scenery uses conservative bounding discs checked against the entire
// spline. Particularly important around switchbacks, where a point well
// clear of one lane may sit on another.
function landscape(env) {
  const { id, course, rand, ground } = env
  const taken = landmarkSites(course)
  const clear = (x, z, r) =>
    course.project(x, z).d > 16.5 + r && !taken.some((q) => Math.hypot(q.x - x, q.z - z) < q.r * 0.8 + r)
  const crop = (type, x, z, r, h, n) => {
    if (clear(x, z, 1.07 * r)) outcrop(env, type, x, z, r, h, n)
  }
  const along = (count, near, range, put) => {
    for (let i = 0; i < count; i++) {
      const side = rand() > 0.5 ? 1 : -1
      const { x, z, a } = course.at(
        (course.len * (i + rand() * 0.63)) / count,
        side * (near + rand() * range)
      )
      put(x, z, a, i)
    }
  }
  if (id === 4) {
    along(56, 36, 35, (x, z) => crop('basalt', x, z, 11 + rand() * 15, 9 + rand() * 17))
    along(34, 28, 19, (x, z) => {
      const r = 5 + rand() * 3
      if (clear(x, z, r * 1.38)) chimney(env, x, z, r, 12 + rand() * 14)
    })
    along(23, 21, 28, (x, z) => {
      if (clear(x, z, 5.5)) {
        const r = 1.5 + rand() * 3.7
        env.jellies.push([x, ground(x, z) + 6.3 + r * 1.88 + rand() * 5, z, r])
      }
    })
    return
  }
  if (id === 1) {
    europa(env, taken)
    return
  }
  if (id === 2) {
    ganymede(env, taken)
    return
  }
  // Distant skyline. Large groups give the faster sections a long view.
  if (id === 3) horizon(env)
  {
    // Sublimated ice pinnacles form a serrated white fringe on the dark dust.
    const spire = random(4471)
    for (let i = 0; i < 41; i++) {
      const station = (course.len * (i + spire() * 0.6)) / 41,
        side = spire() < 0.5 ? -1 : 1
      const pos = course.at(station, side * (29 + spire() * 37))
      const size = 1.6 + spire() * 2.8
      for (let j = -3; j <= 3; j++) {
        const u = pos.x + cos(pos.a) * j * size * 1.2,
          v = pos.z + sin(pos.a) * j * size * 1.2
        const r = size * (0.44 + spire() * 0.74),
          h = r * (1.3 + 2.7 * spire()) * (1 - 0.16 * abs(j))
        if (!clear(u, v, r * 1.18)) continue
        const y = ground(u, v)
        let last
        for (const [s, k, c] of [
          [1, -0.44, 0x514753],
          [0.75, 0.26, 0x756e72],
          [0.63, 0.32, 0xc8c6be],
          [0.48, 0.84, 0xe5efff],
          [0.02, 1, 0xffecd4],
        ]) {
          const row = Array.from({ length: 6 }, (_, l) => {
            const a = (l * TAU) / 6 + j,
              radius = r * s * (0.79 + spire() * 0.25)
            return [u + sin(a) * radius - r * k * 0.15, y + h * k, v + cos(a) * radius, c]
          })
          if (last) env.rock.join(last, row)
          last = row
        }
      }
    }
    const bowls = []
    along(33, 62, 93, (x, z) => {
      const r = min(course.project(x, z).d - 17, 58 + rand() * 61)
      if (r < 19 || bowls.some(([u, v, s]) => Math.hypot(x - u, z - v) < 0.83 * (s + r))) return
      bowls.push([x, z, r])
      crater(env, x, z, r, r > 55 ? 55 : 32)
    })
    along(27, 26, 54, (x, z) => {
      const r = 7 + rand() * 18,
        h = r * (0.22 + rand() * 0.51)
      crop('plain', x, z, r, h, 11)
      for (let k = 0; k < 2; k++) {
        const a = TAU * rand()
        crop('plain', x + r * sin(a), z + r * cos(a), r * 0.47, h * (0.12 + rand() * 0.43))
      }
    })
  }
}

export function ice(scene, course, title = false) {
  const minor = course.id >= 7
  const id = minor ? course.data.style : course.id
  const seed = minor ? course.data.seed : 9741 + id * 733
  const env = {
    scene,
    course,
    title,
    id,
    rand: random(seed),
    rock: new Strata(),
    sites: [],
    jellies: [],
    ground: title ? () => 0 : (x, z) => course.ground(x, z),
    time: { value: 0 },
  }
  if (course.id === 3) env.rock.dawn = true
  if (course.id === 2) env.rock.auroral = true
  if (minor) satellite(env)
  else if (title) titleLandscape(env)
  else landscape(env)
  if (id === 3 && !minor && !title) basin(env, outcrop)
  if (id === 2 && (!minor || env.rand() > 0.45)) aurora(env)
  if (id === 4) {
    shelf(env)
    jellyfish(env)
    suspendedMatter(env)
    planktonRays(env)
    ventLight(env)
  }
  env.rock.finish(scene, seed)
  plumes(env)
  const { time } = env
  return (t) => {
    time.value = t
  }
}
