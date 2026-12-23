// Io backcountry. The long lens on the title stage uses its own miniature
// range. In the race the same mountain profiles are placed in map metres.
import * as T from 'three'
import { finishBuild, random, clamp, lerp, TAU } from './mesh.js'
import { surface, surfaceMaterial } from './surface.js'
import { carve } from './cave.js'
import { ash, bombs } from './fumes.js'

// A one-channel temperature map wraps around each cone. Draw branching,
// narrowing flows into the map once. The shader samples it over the same
// rock as the rest of the valley, so only the molten parts give off light.
export const SURGE = { value: 1 }
let flows
function heatMap() {
  if (flows) return flows
  const w = 1024,
    h = 256,
    ink = new Uint8Array(w * h),
    rnd = random(99463)
  function river(start, x, width, end, step) {
    let speed = 0
    for (let y = start; y < end; y++) {
      const f = (y - start) / (end - start)
      speed = speed * 0.79 + (rnd() - 0.5) * 1.12
      x += step + speed
      const r = width * (1 - 0.85 * f) * (0.74 + 0.39 * rnd() + 0.23 * Math.sin(0.182 * y + step * 57))
      if (y > 20 && f < 0.56 && rnd() < 0.024 && width > 8)
        river(y, x, width * 0.38, y + (end - y) * (0.34 + 0.66 * rnd()), rnd() * 1.45 - 0.72)
      for (let i = Math.floor(x - 4 * r); i <= x + 4 * r; i++) {
        const d = Math.abs(i - x) / r,
          index = (i & 1023) + y * w
        const temp = 0.56 / (1 + d * d * 2) + 0.51 * clamp((1.26 - d) * 2) + 0.11 * (rnd() - 0.5)
        ink[index] = Math.max(ink[index], 255 * clamp(temp) * clamp((end - y) * 0.1))
      }
    }
  }
  for (let i = 0; i < 22; i++)
    river(
      0,
      (i * w) / 22 + rnd() * 10,
      i % 3 === 0 ? 12 + rnd() * 10 : 3 + rnd() * 6,
      i % 3 === 0 ? 256 : Math.round(64 + rnd() * 175),
      rnd() * 0.87 - 0.435
    )
  for (let y = 0; y < 46; y++)
    for (let x = 0; x < w; x++) {
      const t = clamp((1 - y / 46) ** 3 + 0.24 * Math.sin(x * 0.04) + rnd() * 0.23) * (1 - y / 46)
      const i = x + y * w
      ink[i] = Math.max(ink[i], t * 234)
    }
  flows = new T.DataTexture(ink, w, h, T.RedFormat)
  flows.wrapS = T.RepeatWrapping
  flows.generateMipmaps = true
  flows.magFilter = T.LinearFilter
  flows.minFilter = T.LinearMipmapLinearFilter
  flows.needsUpdate = true
  return flows
}
function lavaRock(time) {
  const material = new T.MeshBasicMaterial({
    map: surface(0, 'cliff'),
    vertexColors: true,
    side: T.DoubleSide,
  })
  material.onBeforeCompile = (s) => {
    s.uniforms.flow = { value: heatMap() }
    s.uniforms.clock = time
    s.uniforms.surge = SURGE
    s.vertexShader =
      'attribute vec2 river; varying vec2 vRiver;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvRiver=river;')
    s.fragmentShader =
      'uniform sampler2D flow; uniform float clock,surge; varying vec2 vRiver;\n' +
      s.fragmentShader.replace(
        '#include <color_fragment>',
        `
        vec3 rock=diffuseColor.rgb;
        float t=texture2D(flow,vRiver).r;
        float eddy=sin(clock*2.8-81.*vRiver.y+cos(vRiver.x*238.));
        float heat=t*(.94+.09*eddy)*(.88+.12*surge)+min(.19,rock.r*.54)*smoothstep(.2,.6,t);
        vec3 light=vec3(1.6*heat*heat, .56*pow(heat,4.), .062*pow(heat,7.));
        diffuseColor.rgb=rock*vColor+light;
      `
      )
  }
  return material
}

const sun = new T.Vector3(-0.85, 0.48, 0.21).normalize()
const normal = new T.Vector3(),
  edge = new T.Vector3()
class Stone {
  constructor() {
    this.xyz = []
    this.uv = []
    this.rgb = []
    this.river = []
    this.idx = []
  }
  // Vertices are [x,y,z,ambient,heatU,heatV]. Project rock along the
  // principal axis of each face to keep ledges from smearing at the lip.
  panel(a, b, c, d, ochre = 0) {
    normal.set(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    edge.set(c[0] - a[0], c[1] - a[1], c[2] - a[2])
    normal.cross(edge).normalize()
    const i = this.xyz.length / 3
    const light = 0.87 * clamp(normal.dot(sun)) + 0.19 * clamp(normal.y)
    const warm = ochre * (light + 0.1)
    const nx = Math.abs(normal.x),
      ny = Math.abs(normal.y),
      nz = Math.abs(normal.z)
    const top = ny > Math.max(nx, nz),
      side = !top && nx > nz
    for (const p of d ? [a, b, c, d] : [a, b, c]) {
      this.xyz.push(p[0], p[1], p[2])
      this.uv.push((side ? p[2] : p[0]) / 13, (top ? p[2] : p[1]) / 13)
      const k = p[3]
      this.rgb.push(
        k * (0.14 + light * 1.1 + warm * 2.75),
        k * (0.16 + light + warm * 1.32),
        k * (0.27 + 0.82 * light - warm * 0.37)
      )
      if (p.length > 4) this.river.push(p[4], p[5])
    }
    this.idx.push(i, i + 1, i + 2)
    if (d) this.idx.push(i, i + 2, i + 3)
  }
  build(scene, material) {
    const g = new T.BufferGeometry()
    for (const [name, arr, size] of [
      ['position', this.xyz, 3],
      ['uv', this.uv, 2],
      ['color', this.rgb, 3],
      ['river', this.river, 2],
    ]) {
      if (arr.length) g.setAttribute(name, new T.Float32BufferAttribute(arr, size))
    }
    g.setIndex(this.idx)
    scene.add(new T.Mesh(g, material))
  }
}

// Fluted terraces around an open caldera. Parallel ridges break the
// silhouette while the flow coordinates descend the entire mountainside.
function cone(b, rnd, x, z, r, h, buried, ground) {
  const segments = 48,
    angle = rnd() * TAU
  const ridges = Array.from({ length: segments }, () => rnd() - 0.5)
  const section = [
    [0.097, 1, 0],
    [0.146, 0.956, 0.055],
    [0.198, 0.827, 0.164],
    [0.27, 0.642, 0.26],
    [0.328, 0.52, 0.343],
    [0.405, 0.401, 0.425],
    [0.492, 0.322, 0.514],
    [0.58, 0.239, 0.596],
    [0.702, 0.168, 0.697],
    [0.78, 0.116, 0.782],
    [0.912, 0.041, 0.91],
    [0.97, -buried / h, 1],
  ]
  let prev
  for (const [radius, height, f] of section) {
    const ring = []
    for (let i = 0; i < segments; i++) {
      const u = i / segments,
        a = u * TAU + angle
      const spur = ridges[i] * 0.124 + 0.025 * Math.sin(9 * a + 3 * f) + 0.032 * (rnd() - 0.5)
      const d = r * radius * (1 + spur * (1 - f))
      const y =
        h *
        (height +
          (ground ? 0.19 * Math.sin(Math.PI * f ** 1.3) : 0) +
          spur * (0.53 + 0.36 * Math.sin(f * 8)) +
          0.018 * Math.sin(a * 4 + f))
      const X = x + Math.sin(a) * d,
        Z = z + Math.cos(a) * d
      const lift = ground ? ground(x, z) * (1 - f) + ground(X, Z) * f : 0
      ring.push([X, y + lift, Z, 0.52 + f * 0.36 + ridges[i] * 0.28, u, f])
    }
    ring.push([...ring[0]])
    ring[segments][4] = 1
    for (let i = 0; i < segments; i++) {
      if (prev) {
        b.panel(ring[i], ring[i + 1], prev[i])
        b.panel(prev[i], ring[i + 1], prev[i + 1])
      } else
        b.panel(ring[i], ring[i + 1], [x, h * 0.955 + (ground ? ground(x, z) : 0), z, 0.2, i / segments, 0])
    }
    prev = ring
  }
}

// Each outcrop is cut by a common bedding plane. The seam is recessed
// below a sunlit cap to give the shelf a cast shadow without another pass.
function crag(b, rnd, x, y, z, r, h, sulfur, column = false) {
  const sides = column ? 6 : 8
  const theta = rnd() * TAU,
    tilt = (rnd() - 0.5) * 0.43,
    stretch = column ? 1 : 0.51 + rnd() * 0.45
  const direction = column ? 0 : rnd() * TAU
  const cuts = Array.from({ length: sides }, () => (column ? 0.98 + rnd() * 0.04 : 0.69 + rnd() * 0.39))
  const ledge = 0.29 + rnd() * 0.39,
    cap = 0.32 + rnd() * 0.36
  const rings = column
    ? [
        [1.12, -0.42, 0.24],
        [1, 0.88, 0.5],
        [0.96, 0.96, 0.86],
        [0.86, 1, 1.16],
      ]
    : [
        [1.24, -0.53, 0.23],
        [1, 0.14, 0.51],
        [0.85, ledge - 0.075, 0.76],
        [0.7, ledge, 0.99],
        [0.61, ledge + 0.035, 0.47],
        [cap, 0.94, 0.81],
        [cap * 0.88, 1, 1.14],
      ]
  const slices = cuts.map((cut, i) => {
    const a = theta + (TAU * i) / sides,
      dx = Math.sin(a) * cut,
      dz = Math.cos(a) * cut * stretch
    return [
      dx * Math.cos(direction) - dz * Math.sin(direction),
      dz * Math.cos(direction) + dx * Math.sin(direction),
      column ? 0.02 * rnd() - 0.01 : 0.17 * Math.sin(a + direction) + 0.13 * (rnd() - 0.5),
    ]
  })
  let prev
  for (const [radius, t, k] of rings) {
    const row = slices.map(([dx, dz, slope]) => {
      const flare = radius * (column ? 1 : 1 + 0.09 * (rnd() - 0.5))
      const u = x + r * (dx * flare + tilt * t),
        v = z + r * dz * flare
      const altitude = t < 0 ? y - Math.max(6, -t * h) : y + h * (t + slope * (0.44 + t * 0.55))
      return [u, altitude, v, k * (0.89 + 0.22 * rnd())]
    })
    const lip = t === ledge || t === 1
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides
      if (prev) b.panel(prev[i], prev[j], row[j], row[i], sulfur * (lip ? 1.34 : 0.09))
      if (t === 1) b.panel(row[i], row[j], [x + tilt * r, y + h * 1.01, z, 1.17], null, sulfur)
    }
    prev = row
  }
}

// Two nested faults form the edge of the basin. Each mesa has a level
// sulphur cap over a much darker broken shelf and a fan of rock at its foot.
function rim(scene, sites) {
  const b = new Stone(),
    n = 408,
    rnd = random(9001)
  const cuts = Array.from({ length: n }, (_, i) => {
    const a = (TAU * i) / n,
      x = Math.sin(a),
      z = Math.cos(a)
    const saddle = clamp((-z - 0.22) * 1.7) * clamp((x + 0.58) * 2.5)
    const plateau = clamp(0.42 + Math.cos(12 * a) * 0.65 + Math.cos(7 * a) * 0.35)
    const rise = (30 + 14 * Math.sin(5 * a) + 9 * Math.cos(9 * a) + plateau * 24) * (1 - 0.78 * saddle)
    const hinter = (55 + 18 * Math.cos(7 * a) + 19 * clamp(0.5 + Math.cos(14 * a))) * (1 - 0.76 * saddle)
    return {
      x,
      z,
      rise,
      hinter,
      offset: 20 * Math.sin(6 * a) + 13 * Math.cos(11 * a) + 7 * rnd(),
      seam: 0.7 + 0.36 * rnd(),
    }
  })
  let prev
  for (const [rad, f, k, gold] of [
    [287, 0, 0.28, 0],
    [319, 0.26, 0.62, 0],
    [336, 0.52, 0.82, 0.05],
    [339, 0.62, 1.73, 0.38],
    [348, 0.64, 0.31, 0.68],
    [363, 0.97, 0.87, 0.05],
    [366, 1, 1.72, 0.7],
    [378, 0.99, 1.1, 0.64],
    [395, 0.52, 0.27, 0.11],
    [417, 0.58, 0.54, 0],
    [436, 0.96, 0.81, 0.05],
    [439, 1, 1.7, 0.42],
    [467, 0.94, 1, 0.2],
    [475, 0, 0.4, 0],
  ]) {
    const row = cuts.map(({ x, z, rise, hinter, offset, seam }) => {
      const far = rad > 401,
        v = rad + (far ? -0.69 : 1) * offset + 3 * (rnd() - 0.5)
      const u = 53 + v * x,
        w = 28 + v * z
      let clear = 1
      for (const [cx, cz, width] of sites)
        clear = Math.min(clear, clamp(Math.hypot(cx - u, cz - w) / width - 0.57))
      const y = (far ? hinter : rise) * f + 2.8 * (rnd() - 0.5)
      return [u, f ? y * clear - 4 * (1 - clear) : -19, w, k * seam]
    })
    if (prev)
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n
        b.panel(prev[i], row[i], prev[j], null, gold)
        b.panel(prev[j], row[i], row[j], null, gold)
      }
    prev = row
  }
  // Retain directional shading beyond the road fog distance. Without this
  // second haze curve, the outer range turns into a solid band of colour.
  const mat = new T.MeshBasicMaterial({ map: surface(0, 'cliff'), vertexColors: true, side: T.DoubleSide })
  mat.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <fog_fragment>',
      `
      float dust=smoothstep(92.,570.,vFogDepth);
      vec3 haze=mix(vec3(.57,.26,.16),vec3(.41,.202,.22),dust);
      gl_FragColor.rgb=mix(gl_FragColor.rgb,haze,dust*.58);
    `
    )
  }
  b.build(scene, mat)
}

// One batch for the entire sky of ejecta. Position, age and cooling are
// analytic, so a frame only changes a single clock. The fastest fragments
// elongate along their projected velocity, leaving a short luminous streak.
function ejecta(scene, time, vents, title) {
  const rnd = random(6125),
    xyz = [],
    quad = [],
    jet = [],
    size = [],
    idx = []
  for (const [x, z, r, h] of vents) {
    function add(y, span, peak, width, kind, jitter) {
      const i = xyz.length / 3
      const a = rnd() * TAU,
        off = rnd(),
        period = 1 / (1.1 + Math.sqrt(peak) * 0.72)
      const x0 = x + Math.sin(a) * jitter,
        z0 = z + Math.cos(a) * jitter
      for (const [u, v] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ]) {
        xyz.push(x0, y, z0)
        quad.push(u, v)
        jet.push(span * Math.sin(a), peak, span * Math.cos(a), off)
        size.push(width, kind, period)
      }
      idx.push(i, i + 1, i + 2, i, i + 2, i + 3)
    }
    add(h * 0.992, 0, 0, r * 0.47, 0, 0)
    add(h * 1.002, 0, 0, r * 0.19, 1, 0)
    for (let i = 0; i < (title ? 82 : 46); i++) {
      const rise = h * (0.22 + rnd() ** 2 * 0.62)
      add(h * 0.99, r * (0.03 + rnd() * 0.27), rise, h * (0.08 + rnd() * 0.18), 2, r * 0.061 * rnd())
    }
    for (let i = 0; i < (title ? 540 : 300); i++) {
      const rise = h * (0.06 + rnd() ** 3 * 0.83)
      add(
        h * 0.993,
        r * (0.025 + rnd() ** 2 * 0.62),
        rise,
        h * (0.0025 + rnd() ** 3 * 0.013),
        3,
        r * 0.077 * rnd()
      )
    }
  }
  const g = new T.BufferGeometry()
  for (const [name, arr, n] of [
    ['position', xyz, 3],
    ['corner', quad, 2],
    ['jet', jet, 4],
    ['size', size, 3],
  ])
    g.setAttribute(name, new T.Float32BufferAttribute(arr, n))
  g.setIndex(idx)
  const sprite = new T.ShaderMaterial({
    depthWrite: false,
    transparent: true,
    blending: T.AdditiveBlending,
    uniforms: {
      clock: time,
      surge: SURGE,
      fogRange: { value: new T.Vector2(scene.fog?.near ?? 100, scene.fog?.far ?? 480) },
    },
    vertexShader: `
      uniform float clock,surge;
      uniform vec2 fogRange;
      attribute vec2 corner;
      attribute vec4 jet;
      attribute vec3 size;
      varying vec2 uvSpark;
      varying vec3 light;
      varying float hot;
      void main(){
        float age=fract(jet.a+size.z*clock);
        float rise=age*4.*(1.-age);
        vec3 fly=jet.xyz*vec3(.55+.45*surge,surge,.55+.45*surge),p=position+fly*vec3(age,rise,age);
        vec4 mv=modelViewMatrix*vec4(p,1.);
        float intensity=(1.-smoothstep(fogRange.x,fogRange.y,-mv.z))*(.45+.55*surge);
        vec2 d=corner*size.x*(size.y<2.5?.5+.5*surge:1.);
        hot=0.;
        if(size.y<.5){
          light=vec3(.72,.135,.023);
        }else if(size.y<1.5){
          d.y*=.49;
          light=vec3(1.4,.61,.105);
        }else if(size.y<2.5){
          d*=.57+.86*age;
          light=vec3(.27,.084,.022)*(1.-age)*(1.-rise*.73);
        }else{
          if(fract(jet.a*57.)>surge*.64)intensity=0.;     // at the big squeeze all of them fly
          vec3 velocity=fly*vec3(1.,4.-8.*age,1.);
          vec2 axis=(modelViewMatrix*vec4(velocity,0.)).xy;
          vec2 unit=axis/max(length(axis),.0001);
          d=vec2(unit.y,-unit.x)*d.x+unit*d.y+corner.y*size.z*axis*.008;
          light=mix(vec3(1.9,1.36,.37),vec3(.97,.09,.02),age);
          light*=1.-smoothstep(.57,1.,age);
          hot=1.;
        }
        uvSpark=corner;
        light*=intensity;
        mv.xy+=d;
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader: `
      varying vec2 uvSpark;
      varying vec3 light;
      varying float hot;
      void main(){
        float f=max(0.,1.-dot(uvSpark,uvSpark));
        float profile=mix(f*f*f*f,f,hot);
        gl_FragColor=vec4(light*profile,1.);
      }`,
  })
  const jets = new T.Mesh(g, sprite)
  jets.frustumCulled = false
  scene.add(jets)
}

export function volcanoes(scene, course, title = false) {
  return finishBuild(buildVolcanoes(scene, course, title))
}
export function* buildVolcanoes(scene, course, title = false) {
  const time = { value: 0 },
    rnd = random(519),
    peaks = new Stone(),
    cliffs = new Stone()
  // [x, z, radius, altitude]. Set the visual landmarks from the approach
  // to each bend first, then fit the skirts to the course clearance.
  const sites = title
    ? [
        [-27, -92, 35, 14.4],
        [35, -102, 26, 9.6],
      ]
    : [
        [-29, -258, 102, 49],
        [311, -102, 85, 66],
        [69, 108, 52, 44],
        [-209, 44, 75, 60],
        [-120, 331, 96, 51],
        [332, 226, 87, 50],
      ]
  for (const v of sites) {
    const [x, z] = v
    if (!title) v[2] = Math.min(v[2], course.project(x, z).d - 20)
    if (!title && v[3] === 44)
      cone(
        peaks,
        rnd,
        ...v,
        3,
        (X, Z) => course.ground(X, Z) * Math.min(1, Math.hypot(X - x, Z - z) / v[2] / 0.97)
      ) // its foot follows the land
    else cone(peaks, rnd, ...v, title ? 3 : 12)
  }
  function cluster(x, z, r, h, n, sulfur) {
    for (let j = 0; j < n; j++) {
      const a = rnd() * TAU,
        d = j ? r * (0.48 + 1.27 * rnd()) : 0
      const u = x + Math.sin(a) * d,
        v = z + Math.cos(a) * d
      const radius = r * (j ? 0.29 + 0.42 * rnd() : 1)
      const height = h * (j ? 0.26 + 0.56 * rnd() : 1)
      // The widest slab, including basal flare and lean, fits in 1.55 radii.
      if (!title && course.project(u, v).d < 19 + radius * 1.55) continue
      if (sites.some(([cx, cz, w]) => Math.hypot(u - cx, v - cz) < w * 0.59 + radius)) continue
      crag(cliffs, rnd, u, title ? 0 : course.ground(u, v) - 0.6, v, radius, height, sulfur)
    }
  }
  if (title) {
    // Low saddle behind the driver preserves the silhouette against Jupiter.
    for (let i = 0; i < 27; i++) {
      const x = -170 + 10 * i,
        z = -168 - rnd() * 50
      const height = lerp(0.38, 0.72, clamp(Math.abs(x) / 74)) * (9 + rnd() * 16)
      cluster(x, z, 11 + rnd() * 19, height, 5, 0.18)
    }
    for (const [x, z, r, h] of [
      [-65, -71, 10, 7],
      [-49, -79, 7, 9],
      [-37, -51, 5, 3.9],
      [-19, -47, 5, 1.9],
      [-9, -63, 5, 3.6],
      [7, -52, 5, 2.7],
      [18, -57, 4, 3.1],
      [23, -44, 3, 6.2],
    ]) {
      cluster(x, z, r, h, 6, 0.36)
    }
  } else {
    yield
    rim(scene, sites)
    yield
    // Broad sulfur benches follow the outside of the major turns. Beyond
    // them the silhouette is left open wherever a vent marks an exit.
    const terraces = [
      [-81, -97, 23, 13],
      [-145, -168, 44, 21],
      [148, -247, 38, 12],
      [252, -206, 40, 28],
      [105, -86, 21, 10],
      [170, 5, 19, 12],
      [260, -17, 37, 23],
      [312, 42, 36, 16],
      [178, 126, 24, 20],
      [-53, 136, 17, 7],
      [-40, 275, 28, 10],
      [-215, 177, 36, 20],
      [-187, -83, 57, 23],
      [126, 309, 45, 32],
      [258, 272, 32, 17],
      [263, 194, 14, 8],
      [-107, -6, 34, 16],
      [-188, 244, 31, 27],
    ]
    for (const [x, z, r, h] of terraces) cluster(x, z, r, h, 10, 0.35 + rnd() * 0.52)

    yield
    // Cooling joints: interlocked six-sided basalt stacks, each fan
    // descending towards one low end. Vary scale with the sight line.
    for (const [x, z, s, h, angle] of [
      [-59, -72, 2, 16, 0.72],
      [181, -230, 4, 22, 0.32],
      [91, -95, 2.7, 14, 0.9],
      [166, 13, 2.1, 18, 0.3],
      [270, 89, 2.6, 23, 1.3],
      [146, 115, 2.5, 19, 0.1],
      [70, 284, 3.4, 26, 0.4],
      [-169, 101, 2.6, 19, 2],
      [-88, 4, 3.4, 20, 1.6],
      [-26, 142, 1.9, 10, 0.2],
    ]) {
      for (let j = -4; j <= 4; j++)
        for (let k = 0; k < 4; k++) {
          const a = (j + 0.5 * (k % 2)) * 1.57 * s,
            d = k * 1.39 * s
          const u = x + a * Math.cos(angle) - d * Math.sin(angle)
          const v = z + d * Math.cos(angle) + a * Math.sin(angle)
          if (course.project(u, v).d < 19 + 1.55 * s) continue
          const height = h * (1 - 0.12 * Math.abs(j) - k * 0.123 + rnd() * 0.29)
          crag(cliffs, rnd, u, course.ground(x, z) - 1, v, s, height, 0.21, true)
        }
    }
  }
  yield
  cliffs.build(scene, surfaceMaterial(0, 'cliff'))
  if (!title) yield* carve(scene.children.at(-1), course, 1.8)
  peaks.build(scene, lavaRock(time))
  if (!title) yield* carve(scene.children.at(-1), course, 1.8)
  ash(scene, time, sites, title) // the dark column first, the fountain glows in front of it
  ejecta(scene, time, sites, title)
  bombs(scene, time, sites, title)
  return (t) => {
    time.value = t
  }
}
