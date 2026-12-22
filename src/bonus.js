// Bonus runs: 5 = drained lava tube on Io, 6 = engineered track through Jupiter's dusty ring.
//
//   registerRuns(bonusData)                      // same shape as `moons`, plus the optional fields below
//   const tick=bonusWorld(scene,course)          // course.id 5 or 6, once per load, after scene.fog is set
//   tick(t)                                      // t in seconds, once per frame. No allocation
//   tick.dispose()                               // removes and frees everything made here
//   tick.info                                    // {triangles, calls, ms}
//
// The caller draws road, shoulder, fence, ramps, pads and start arch. Everything else is here.
// Fields for the caller, optional:
//   fog,near,far  bonusWorld sets scene.fog from these itself
//   floor:false   (run 6) no terrain sheet and no boulders: the track hangs in space
//   sky:'own'     (run 6) bonusWorld paints stars, sun, ring and the only Jupiter over whatever is there,
//                 so sky.draw can be skipped
//
// Light is baked into vertex colour: rgb = every soft source, alpha = N.L for the sun. The cave shader
// multiplies alpha by a per-pixel test against the skylight outlines, so sun patches have hard edges
// on rock, floor and road alike without any shadow map.
import * as T from 'three'
import { clamp, lerp, random, makeCanvas, PI, TAU } from './mesh.js'
import { surface, macro } from './surface.js'

const TRENCH = [60, 178] // metres along the lap with no roof
const CANALS = [
  [359, 7],
  [750, 8],
  [1058, 7],
] // [s, half length] where lava crosses under steel grating
const BORED = [648, 742] // the moonlet the track is drilled through

export const bonusData = [
  {
    name: 'Io',
    track: 'Lava Tube',
    trench: TRENCH,
    grates: CANALS,
    fog: 0x1c0a06,
    near: 50,
    far: 420,
    rock: 0x37313a,
    cliff: 0x37313a,
    soil: 0x2b2226,
    line: [
      [0, 0],
      [0, -90],
      [-24, -148],
      [-90, -178],
      [-165, -162],
      [-232, -186],
      [-303, -180],
      [-347, -128],
      [-341, -62],
      [-350, 5],
      [-350, 55],
      [-332, 86],
      [-300, 97],
      [-268, 86],
      [-250, 55],
      [-243, 8],
      [-207, -34],
      [-155, -44],
      [-112, -12],
      [-104, 42],
      [-88, 96],
      [-46, 122],
      [-8, 92],
    ],
    jumps: [0.026, 0.213],
    pads: [0.147, 0.303, 0.4, 0.5, 0.668, 0.835],
  },
  {
    name: 'Jupiter',
    track: 'Ring Run',
    bore: BORED,
    fog: 0x060304,
    near: 260,
    far: 1500,
    rock: 0x7b4a38,
    cliff: 0x7b4a38,
    soil: 0x44291f,
    floor: false,
    sky: 'own',
    line: [
      [0, 0],
      [0, -100],
      [-14, -190],
      [22, -270],
      [105, -300],
      [190, -268],
      [275, -292],
      [362, -250],
      [372, -160],
      [318, -95],
      [322, -10],
      [378, 65],
      [345, 155],
      [250, 178],
      [170, 132],
      [88, 150],
      [14, 106],
    ],
    jumps: [0.045, 0.705],
    pads: [0.16, 0.262, 0.36, 0.465, 0.6, 0.82, 0.92],
  },
]

// Shared helpers --------------------------------------------------------------
const smooth = (a, b, x) => {
  x = clamp((x - a) / (b - a))
  return x * x * (3 - 2 * x)
}
// Twice the area of a quad from its diagonals; creases fold cells to nothing and those are left out.
const spread = (a, b, c, d) => {
  const x = b[0] - a[0],
    y = b[1] - a[1],
    z = b[2] - a[2],
    u = d[0] - c[0],
    v = d[1] - c[1],
    w = d[2] - c[2]
  return Math.hypot(y * w - z * v, z * u - x * w, x * v - y * u)
}
const unit = (v) => {
  const l = Math.hypot(...v)
  return v.map((x) => x / l)
}
const lattice = Float32Array.from(
  { length: 4096 },
  (
    (r) => () =>
      r() * 2 - 1
  )(random(40427))
)
// Value noise, -1..1. wrap repeats it in x after that many cells.
function noise(x, y, wrap = 0) {
  const i = Math.floor(x),
    j = Math.floor(y),
    a = x - i,
    b = y - j,
    s = a * a * (3 - 2 * a),
    t = b * b * (3 - 2 * b)
  const p = wrap ? ((i % wrap) + wrap) % wrap : i,
    q = wrap ? (p + 1) % wrap : i + 1,
    u = Math.imul(j, 668265),
    v = u + 668265
  const e = lattice[(Math.imul(p, 374761) + u) & 4095],
    f = lattice[(Math.imul(q, 374761) + u) & 4095]
  const g = lattice[(Math.imul(p, 374761) + v) & 4095],
    h = lattice[(Math.imul(q, 374761) + v) & 4095]
  const m = e + (f - e) * s
  return m + (g + (h - g) * s - m) * t
}
const fbm = (x, y) =>
  noise(x, y) * 0.6 + noise(x * 2.1 + 7, y * 2.1) * 0.28 + noise(x * 4.3, y * 4.3 + 3) * 0.12
// Rows of [s,...values], eased between keys and periodic in s.
function track(rows, len) {
  return (s, k) => {
    s = ((s % len) + len) % len
    let i = 0
    while (i < rows.length && rows[i][0] <= s) i++
    const a = rows[(i - 1 + rows.length) % rows.length],
      b = rows[i % rows.length]
    return lerp(a[k + 1], b[k + 1], smooth(i ? a[0] : a[0] - len, i < rows.length ? b[0] : b[0] + len, s))
  }
}
// Vertex accumulator. Colours are linear and hold light, not paint.
class Mesh {
  constructor() {
    this.p = []
    this.u = []
    this.c = []
    this.i = []
  }
  vert(x, y, z, u, v, c, a = 0) {
    this.p.push(x, y, z)
    this.u.push(u, v)
    this.c.push(c[0], c[1], c[2], a)
    return this.p.length / 3 - 1
  }
  // Grid of rows x cols. at(i,j) -> [x,y,z,u,v,...]; shade(p,n,i,j) -> [r,g,b,alpha]. Repeating a row or a
  // column makes a hard crease, because normals come from the neighbours on either side.
  // toward(p,i,j) is a point on the visible side; the whole sheet is flipped to face it.
  sheet(rows, cols, at, shade, { skip, wrap = false, toward } = {}) {
    const g = [],
      base = this.p.length / 3,
      n = [0, 0, 0],
      N = new Float32Array(rows * cols * 3)
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) g.push(at(i, j))
    const near = (i, j) =>
      g[clamp(i, 0, rows - 1) * cols + (wrap ? (j + cols - 1) % (cols - 1) : clamp(j, 0, cols - 1))]
    let vote = 0
    for (let i = 0, k = 0; i < rows; i++)
      for (let j = 0; j < cols; j++, k += 3) {
        const a = near(i - 1, j),
          b = near(i + 1, j),
          c = near(i, j - 1),
          d = near(i, j + 1),
          p = g[i * cols + j]
        const ux = b[0] - a[0],
          uy = b[1] - a[1],
          uz = b[2] - a[2],
          vx = d[0] - c[0],
          vy = d[1] - c[1],
          vz = d[2] - c[2]
        const x = uy * vz - uz * vy,
          y = uz * vx - ux * vz,
          z = ux * vy - uy * vx,
          l = Math.hypot(x, y, z) || 1
        N[k] = x / l
        N[k + 1] = y / l
        N[k + 2] = z / l
        const t = toward ? toward(p, i, j) : [p[0], 1e6, p[2]]
        vote += Math.sign(x * (t[0] - p[0]) + y * (t[1] - p[1]) + z * (t[2] - p[2]))
      }
    const sign = vote < 0 ? -1 : 1
    for (let i = 0, k = 0; i < rows; i++)
      for (let j = 0; j < cols; j++, k++) {
        const p = g[k]
        n[0] = N[k * 3] * sign
        n[1] = N[k * 3 + 1] * sign
        n[2] = N[k * 3 + 2] * sign
        const c = shade(p, n, i, j)
        this.vert(p[0], p[1], p[2], p[3], p[4], c, c[3])
        if (
          i < rows - 1 &&
          j < cols - 1 &&
          !skip?.(i, j) &&
          spread(p, g[k + cols + 1], g[k + 1], g[k + cols]) > 0.03
        ) {
          const q = base + k
          this.i.push(q, q + 1, q + cols, q + 1, q + cols + 1, q + cols)
        }
      }
  }
  quad(a, b, c, d, col, alpha = 0, uv = [0, 0, 1, 0, 1, 1, 0, 1]) {
    const k = this.vert(...a, uv[0], uv[1], col, alpha)
    this.vert(...b, uv[2], uv[3], col, alpha)
    this.vert(...c, uv[4], uv[5], col, alpha)
    this.vert(...d, uv[6], uv[7], col, alpha)
    this.i.push(k, k + 1, k + 2, k, k + 2, k + 3)
  }
  // Flat-shaded prism between two points. col is a colour or a function of the normal. glow 1 = self-lit.
  rod(a, b, r, col, { k = 4, glow = 0, wide = 1, end = r } = {}) {
    const d = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]),
      l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    const up = Math.abs(d[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0]
    const x = unit([d[1] * up[2] - d[2] * up[1], d[2] * up[0] - d[0] * up[2], d[0] * up[1] - d[1] * up[0]])
    const y = [x[1] * d[2] - x[2] * d[1], x[2] * d[0] - x[0] * d[2], x[0] * d[1] - x[1] * d[0]]
    const dir = (i, w) => {
      const t = ((i + 0.5) * TAU) / k,
        c = Math.cos(t) * w,
        s = Math.sin(t)
      return [0, 1, 2].map((q) => x[q] * c + y[q] * s)
    }
    const on = (p, v, r) => [p[0] + v[0] * r, p[1] + v[1] * r, p[2] + v[2] * r]
    for (let i = 0; i < k; i++) {
      const p = dir(i, wide),
        q = dir(i + 1, wide)
      this.quad(
        on(a, p, r),
        on(a, q, r),
        on(b, q, end),
        on(b, p, end),
        typeof col === 'function' ? col(unit(dir(i + 0.5, 1))) : col,
        glow,
        [i * 0.5, 0, i * 0.5 + 0.5, 0, i * 0.5 + 0.5, l / 4, i * 0.5, l / 4]
      )
    }
  }
  build(parent, material, tag) {
    if (!this.i.length) return
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(this.u, 2))
    g.setAttribute('color', new T.Float32BufferAttribute(this.c, 4))
    g.setIndex(this.i)
    const m = new T.Mesh(g, material)
    m.name = tag
    m.matrixAutoUpdate = false
    parent.add(m)
    return m
  }
}
// A stock basic material with its colour step replaced. Vertex colour arrives as vec4 vColor.
function painted(key, options, uniforms, head, body, world = false) {
  const m = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, ...options })
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms)
    if (world)
      s.vertexShader =
        'varying vec3 vAt;\n' +
        s.vertexShader.replace(
          '#include <project_vertex>',
          '#include <project_vertex>\nvAt=(modelMatrix*vec4(transformed,1.)).xyz;'
        )
    s.fragmentShader =
      (world ? 'varying vec3 vAt;' : '') +
      head +
      '\n' +
      s.fragmentShader.replace('#include <color_fragment>', body)
  }
  m.customProgramCacheKey = () => 'bonus-' + key
  return m
}
const additive = { transparent: true, depthWrite: false, blending: T.AdditiveBlending }
function points(count, attributes, options, tag) {
  const g = new T.BufferGeometry()
  for (const k in attributes)
    g.setAttribute(k, new T.BufferAttribute(attributes[k], attributes[k].length / count))
  const p = new T.Points(g, new T.ShaderMaterial({ ...additive, ...options }))
  p.frustumCulled = false
  p.name = tag
  p.userData.decal = true
  return p
}
const DOT = 'vec2 q=gl_PointCoord*2.-1.;float r2=dot(q,q);'
// Drifting points in a box that wraps around the camera, so a few hundred cover the whole lap.
function motes(count, box, time, { drift, size, color, ember = false, sun = [0, 1, 0] }) {
  const r = random(count),
    xyz = new Float32Array(count * 3).map(r),
    seed = new Float32Array(count).map(r),
    v = (a) => ({ value: new T.Vector3(...a) })
  return points(
    count,
    { position: xyz, seed },
    {
      uniforms: { uTime: time, uBox: v(box), uDrift: v(drift), uColor: v(color), uSun: v(sun) },
      vertexShader: `attribute float seed;uniform float uTime;uniform vec3 uBox,uDrift,uSun;varying float vA;
      void main(){
        vec3 p=position*uBox+uDrift*uTime*(.4+seed)+vec3(sin(uTime*.7+seed*40.),0.,cos(uTime*.6+seed*70.))*.5;
        p=mod(p-cameraPosition,uBox)-uBox*.5;
        float d=length(p);
        vec3 edge=1.-smoothstep(uBox*.36,uBox*.5,abs(p));
        vA=edge.x*edge.y*edge.z*smoothstep(1.,5.,d)*(.35+.65*fract(seed*17.));
        ${ember ? 'vA*=.55+.45*sin(uTime*(3.+seed*5.)+seed*60.);' : 'vA*=.3+1.7*pow(max(0.,dot(p/d,uSun)),3.);'}
        gl_Position=projectionMatrix*viewMatrix*vec4(p+cameraPosition,1.);
        float px=${size.toFixed(3)}*(.5+seed)*projectionMatrix[1][1]*720./gl_Position.w;
        gl_PointSize=clamp(px,1.6,9.);vA*=min(1.,px/1.6);
      }`,
      fragmentShader: `uniform vec3 uColor;varying float vA;void main(){${DOT}gl_FragColor=vec4(uColor*vA*smoothstep(1.,.1,r2),1.);}`,
    },
    'motes'
  )
}
// Soft light bloom at fixed places: rows of [x,y,z,size in metres,r,g,b].
function halos(list) {
  const n = list.length,
    xyz = new Float32Array(n * 3),
    size = new Float32Array(n),
    color = new Float32Array(n * 3)
  list.forEach((h, i) => {
    xyz.set(h.slice(0, 3), i * 3)
    size[i] = h[3]
    color.set(h.slice(4), i * 3)
  })
  return points(
    n,
    { position: xyz, size, color },
    {
      vertexColors: true,
      vertexShader:
        'attribute float size;varying vec3 vC;void main(){vec4 p=viewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=min(240.,size*projectionMatrix[1][1]*360./gl_Position.w);vC=color*exp(gl_Position.w*-.0045);}',
      fragmentShader: `varying vec3 vC;void main(){${DOT}float a=max(0.,1.-r2);gl_FragColor=vec4(vC*(a*a*a*.55+pow(a,24.)*.9),1.);}`,
    },
    'halos'
  )
}

// Run 5: the lava tube --------------------------------------------------------
const SUN = [-0.47, 0.768, 0.434],
  SLOPE = [SUN[0] / SUN[1], SUN[2] / SUN[1]] // same sun as mesh.js; metres of drift per metre of height
const HOT = [1, 0.27, 0.045],
  DAY = [1, 0.94, 0.84]
const O = { x: -300, z: 45, gate: 86 } // the great chamber, and where the bore meets it
// Half widths left and right, ceiling height. The shoulder and fence take the first 14 m.
const BORE = [
  [0, 24, 30, 24],
  [58, 30, 32, 25],
  [180, 29, 31, 23],
  [290, 29, 31, 26],
  [345, 30, 31, 25],
  [420, 30, 27, 24],
  [535, 28, 25, 19],
  [574, 19, 19, 12.6],
  [628, 19, 19, 12.6],
  [640, 22, 22, 17],
  [905, 26, 26, 19],
  [990, 31, 30, 25],
  [1100, 27, 31, 24],
  [1180, 22, 31, 24],
  [1225, 19, 31, 23],
  [1285, 22, 30, 23],
]
// Side channels: centre and width on the left, then on the right. Width 0 = none.
const FLOW = [
  [0, 19, 0, 19, 7.5],
  [48, 19, 0, 19, 7.5],
  [58, 19, 0, 19, 0],
  [186, 19, 0, 19, 0],
  [196, 19, 0, 19, 8],
  [352, 19, 0, 19, 8],
  [366, 19, 8, 19, 0],
  [540, 18.5, 7, 19, 0],
  [570, 14.9, 1.1, 14.9, 1.1],
  [630, 14.9, 1.1, 14.9, 1.1],
  [640, 19, 0, 19, 0],
  [912, 19, 0, 19, 0],
  [924, 19, 8, 19, 0],
  [1050, 19, 8, 19, 0],
  [1066, 19, 0, 19, 8],
]
const FALLS = [
  [262, 1, 15, 7],
  [322, 1, 16, 4],
  [475, -1, 14, 7],
  [985, -1, 16, 8],
  [1150, 1, 15, 7],
  [1245, 1, 14, 9],
] // [s, side, height, width]
// Skylights: sun patch centre [s, side, radius, rock thickness]. The hole sits up-sun of it.
const SKY = [
  [232, 1, 8.5, 9],
  [440, 2, 8, 9],
  [1112, -1, 9.5, 9],
]
// One wall, foot to crown, as fractions of half width and height. Doubled points are the lips of old flow levels.
const WALL = [
  [0.8, -0.09],
  [0.8, 0],
  [0.815, 0.1],
  [0.815, 0.1],
  [0.905, 0.105],
  [0.905, 0.105],
  [0.93, 0.25],
  [0.93, 0.25],
  [0.985, 0.262],
  [1, 0.37],
  [0.945, 0.455],
  [0.945, 0.455],
  [0.985, 0.475],
  [0.965, 0.6],
  [0.9, 0.735],
  [0.775, 0.855],
  [0.575, 0.94],
  [0.3, 0.985],
  [0, 1],
]
const LIP = [0, 0.1, 0.35, 0.35, 0, 0, 0.5, 0.5, 0, 0, 0.8, 0.8, 0, 0.3, 0.5, 0.6, 0.7, 0.7, 0.7] // how far each point juts when the wall ripples
const DOME = [
  [78, -2],
  [78, 0],
  [77.5, 3.2],
  [77.5, 3.2],
  [81, 3.5],
  [82, 8],
  [82, 8],
  [86, 8.4],
  [88, 14],
  [85, 17],
  [85, 17],
  [88, 17.6],
  [87, 25],
  [82, 33.5],
  [71, 42],
  [54, 48.5],
  [35, 51.5],
  [16, 52.5],
  [0, 53],
]
const CUTS = SKY.length + 2,
  LAVA = -0.06 // lava stands just above the caller's terrain
const holeRadius = (h, a) =>
  h.r * (1 + 0.15 * Math.sin(3 * a + h.p) + 0.08 * Math.sin(7 * a + 2 * h.p) + 0.035 * Math.sin(13 * a))
const LIGHTS = `
  uniform vec4 uHole[${CUTS}],uSpan[${CUTS}];uniform vec3 uDay;
  float inside(vec2 q,vec4 h,vec4 e){
    q-=h.xy;float l=dot(e.xy,e.xy);if(l>0.)q-=e.xy*clamp(dot(q,e.xy)/l,0.,1.);
    float a=atan(q.y,q.x);
    return h.z*(1.+.15*sin(3.*a+e.z)+.08*sin(7.*a+2.*e.z)+.035*sin(13.*a))-length(q);
  }
  float beam(vec3 p){
    float k=0.;
    for(int i=0;i<${CUTS};i++){
      vec4 h=uHole[i],e=uSpan[i];float top=p.y>h.w-.5?h.w+e.w:h.w;
      k=max(k,smoothstep(-1.3,1.5,inside(p.xz+vec2(${SLOPE.map((v) => v.toFixed(4))})*(top-p.y),h,e)));
    }
    return k;
  }
  bool gone(vec3 p){
    for(int i=0;i<${CUTS - 1};i++)if(p.y>uHole[i].w-9.&&p.y<uHole[i].w+3.&&inside(p.xz,uHole[i],uSpan[i])>0.)return true;
    return false;
  }`
function lavaTube(course, time) {
  const L = course.len,
    rnd = random(5150),
    bore = track(BORE, L),
    flow = track(FLOW, L),
    P = (s, o) => course.at(s, o)
  let a0 = 640,
    a1 = 880
  while (Math.hypot(P(a0, 0).x - O.x, P(a0, 0).z - O.z) < O.gate) a0 -= 0.5
  while (Math.hypot(P(a1, 0).x - O.x, P(a1, 0).z - O.z) < O.gate) a1 += 0.5
  const CHAMBER = [a0, a1]
  const inChamber = (s) => s > CHAMBER[0] && s < CHAMBER[1],
    inTrench = (s) => s > TRENCH[0] - 0.01 && s < TRENCH[1] + 0.01
  const river = (s, side) => [flow(s, side < 0 ? 0 : 2), flow(s, side < 0 ? 1 : 3)]
  // Ribs: old choke points every 30 to 50 m that break the bore into lit frames.
  const ribs = []
  for (let s = 18; s < L; s += 30 + rnd() * 20)
    if (
      !inChamber(s) &&
      !(s > 545 && s < 640) &&
      !(s > 45 && s < 195) &&
      !SKY.some((k) => Math.abs(k[0] - s) < 26)
    )
      ribs.push([s, 1.8 + rnd() * 2])
  const pinch = (s) => {
    let k = 0
    for (const [r, d] of ribs)
      if (Math.abs(s - r) < 12) k = Math.max(k, d * Math.exp(-(((s - r) / 2.9) ** 2)))
    return k
  }
  // Rim of the collapsed stretch, left and right. The right wall falls away where Jupiter stands.
  const rim = track(
    [
      [0, 24, 24],
      [60, 26, 26],
      [92, 26, 15],
      [118, 24, 6.5],
      [158, 22, 6],
      [178, 21, 17],
      [200, 20, 20],
    ],
    L
  )

  function wall(s, side, k) {
    const q = WALL[k],
      w = bore(s, side < 0 ? 0 : 1),
      H = bore(s, 2),
      p = pinch(s),
      v = q[1],
      tight = clamp((w - 17) / 12)
    const ripple =
      fbm(s * 0.045 + side * 31, k * 0.6 + side * 9) * 3 + noise(s * 0.17, k * 1.3 + side * 5) * 1.1
    const swell =
      (ripple * (0.35 + LIP[k]) * tight + p * smooth(0.02, 0.3, v) * (0.6 + LIP[k])) * (k < 3 ? 0.35 : 1)
    const o = side * q[0] * (w - (k < 16 ? swell : swell * q[0])),
      drop = k > 13 ? Math.max(0, swell) * 0.75 : 0
    const h = v * H * (v < 0.5 ? 1 + 0.1 * noise(s * 0.03 + k, side * 4) * tight : 1) - drop,
      a = P(s, o),
      c = P(s, 0)
    // ... then occlusion (crevices behind the lips stay dark), offset and height above the road.
    return [
      a.x,
      lerp(a.y, c.y, clamp(v * 2)) + h,
      a.z,
      s / 16,
      0,
      0.45 + 0.55 * LIP[k] + 0.2 * smooth(0.5, 0.8, v),
      o,
      h,
    ]
  }
  const roof = (s, o) => {
    // ceiling height above the road centre at offset o
    const side = o < 0 ? -1 : 1
    let a = wall(s, side, 18)
    for (let k = 17; k > 8; k--) {
      const b = wall(s, side, k)
      if (Math.abs(b[6]) >= Math.abs(o))
        return lerp(a[7], b[7], (Math.abs(o) - Math.abs(a[6])) / (Math.abs(b[6]) - Math.abs(a[6]) || 1))
      a = b
    }
    return a[7]
  }
  // Skylights, the chamber oculus and the trench share one table with the shader.
  const holes = SKY.map(([s, o, r, thick], i) => {
    const p = P(s, o),
      H = bore(s, 2) * 0.97
    return {
      x: p.x + SLOPE[0] * H,
      z: p.z + SLOPE[1] * H,
      r,
      y: p.y + H,
      thick,
      p: i * 2.1 + 0.6,
      patch: p,
      sx: 0,
      sz: 0,
    }
  })
  const oy = course.ground(O.x, O.z),
    island = { x: O.x + 5, y: oy + 6, z: O.z - 3 }
  holes.push({
    x: island.x + SLOPE[0] * 46,
    z: island.z + SLOPE[1] * 46,
    r: 14,
    y: oy + 52,
    thick: 11,
    p: 4,
    patch: island,
    sx: 0,
    sz: 0,
  })
  {
    const a = P(TRENCH[0] + 27, 4),
      b = P(TRENCH[1] - 20, 14)
    holes.push({
      x: a.x,
      z: a.z,
      r: 33,
      y: P(110, 0).y + 25,
      thick: 0,
      p: 1,
      patch: P(118, 4),
      sx: b.x - a.x,
      sz: b.z - a.z,
    })
  }

  // Point sources: skylight bounce, lava falls and the lake. [x,y,z,power,colour]
  const glows = [],
    lights = holes.map((h, i) => [
      h.patch.x,
      h.patch.y + 1.5,
      h.patch.z,
      i === 3 ? 2000 : i === 4 ? 500 : h.r * h.r * 3.6,
      DAY,
    ])
  for (const [s, side, h, w] of FALLS)
    for (const k of [0.2, 0.55, 0.9]) {
      const p = P(s, side * bore(s, side < 0 ? 0 : 1) * 0.8)
      lights.push([p.x, p.y + h * k, p.z, w * 11, HOT])
      glows.push([p.x, p.y + h * k, p.z, w * 2.6, 0.5, 0.12, 0.015])
    }
  const fall = { a: 1.93, h: 27, w: 12, r: 75 } // chamber lava fall: compass angle about O, drop, width, distance
  for (const k of [0.08, 0.3, 0.6, 0.9]) {
    const p = [O.x + Math.cos(fall.a) * fall.r, oy + fall.h * k, O.z + Math.sin(fall.a) * fall.r]
    lights.push([...p, 330, HOT])
    glows.push([...p, 30, 0.5, 0.12, 0.015])
  }
  for (let i = 0; i < 6; i++)
    lights.push([O.x + Math.cos((i * TAU) / 6) * 23, oy - 1, O.z + Math.sin((i * TAU) / 6) * 23, 430, HOT])
  const out = [0, 0, 0, 0]
  // Soft light at a point. p[6],p[7] = offset and height let rock near a channel see it as a strip. s = -1: no channel.
  function glow(p, n, s, ao = 1) {
    let r = 0.13,
      g = 0.155,
      b = 0.215
    if (s >= 0) {
      if (inTrench(s)) {
        r += 0.24
        g += 0.25
        b += 0.3
      }
      const a = course.at(s).a,
        nr = n[0] * Math.cos(a) + n[2] * Math.sin(a),
        o = p[6] ?? 0,
        h = p[7] ?? 0
      for (const side of [-1, 1]) {
        const [m, w] = river(s, side),
          c = m * side
        if (w < 0.2) continue
        let e = 0
        for (const q of [-0.33, 0, 0.33]) {
          const dx = c + q * w - o,
            dy = LAVA - 0.2 - h,
            d = Math.hypot(dx, dy) + 0.35
          e +=
            (((Math.max(0, nr * dx + n[1] * dy + 0.22 * d) / d) * (0.25 + Math.max(0, -dy) / d)) /
              (d + 1.2)) *
            Math.exp(-d * 0.085)
        }
        e *= w * 4.6 * smooth(0.2, 2, w + 1)
        r += e + w * 0.007
        g += e * 0.27 + e * e * 0.014 + w * 0.003
        b += e * 0.045 + w * 0.0012
      }
    }
    for (const [x, y, z, k, c] of lights) {
      const dx = x - p[0],
        dy = y - p[1],
        dz = z - p[2],
        d2 = dx * dx + dy * dy + dz * dz
      if (d2 > 14400) continue
      const d = Math.sqrt(d2),
        e = ((k * Math.max(0, (n[0] * dx + n[1] * dy + n[2] * dz) / d + 0.18)) / (d2 + 20)) * (1 - d2 / 14400)
      r += e * c[0]
      g += e * c[1]
      b += e * c[2]
    }
    out[0] = r * ao
    out[1] = g * ao
    out[2] = b * ao
    out[3] = Math.min(0.99, Math.max(0, n[0] * SUN[0] + n[1] * SUN[1] + n[2] * SUN[2]))
    return out
  }

  // Stations: every 4 m, doubled where something has to end in a clean edge.
  const S = []
  {
    let s = 0
    for (const e of [...TRENCH, ...CHAMBER, ...CANALS.flatMap(([s, h]) => [s - h, s + h]), L].sort(
      (a, b) => a - b
    )) {
      const n = Math.max(1, Math.round((e - s) / 4))
      for (let i = 0; i <= n; i++) S.push(i === n ? e : s + ((e - s) * i) / n)
      s = e
    }
  }
  const span = (from, to) =>
    S.filter(
      (s, i) => s >= from && s <= to && !(s === from && S[i + 1] === s) && !(s === to && S[i - 1] === s)
    )
  const rock = new Mesh(),
    ground = new Mesh(),
    lava = new Mesh(),
    veil = new Mesh(),
    grate = new Mesh(),
    light = new Mesh()
  const C = WALL.length * 2 - 1,
    col = (j) => (j < WALL.length ? [-1, j] : [1, C - 1 - j]),
    arch = (s, j) => wall(s, ...col(j))
  const lined = (s) => {
    const c = P(s, 0)
    return [c.x, c.y + 5, c.z]
  }
  // v follows the wall upward so the glaze curtains hang down.
  const run = [0]
  for (let j = 1; j < C; j++) {
    const a = arch(420, j - 1),
      b = arch(420, j)
    run.push(run[j - 1] + Math.hypot(a[6] - b[6], a[7] - b[7]) / 16)
  }
  for (const [from, to] of [
    [0, TRENCH[0]],
    [TRENCH[1], CHAMBER[0]],
    [CHAMBER[1], L],
  ]) {
    const rows = span(from, to),
      mid = rows.map(lined)
    rock.sheet(
      rows.length,
      C,
      (i, j) => {
        const p = arch(rows[i], j)
        p[4] = j < WALL.length ? run[j] : run[C - 1] - run[j]
        return p
      },
      (p, n, i) => glow(p, n, rows[i], p[5]),
      { toward: (p, i) => mid[i] }
    )
  }

  // Open trench: benches, a sheer face, a broken rim and the plain beyond it.
  {
    const rows = span(...TRENCH),
      prof = [
        [0.8, -0.1],
        [0.8, 0],
        [0.83, 0.12],
        [0.83, 0.12],
        [0.93, 0.13],
        [0.95, 0.36],
        [0.95, 0.36],
        [1, 0.38],
        [1.02, 0.7],
        [1.03, 1],
        [1.03, 1],
        [1.35, 1.05],
        [2.1, 1.02],
        [3.4, 0.9],
      ]
    const edge = (s, side, k) => {
      const q = prof[k],
        w = bore(s, side < 0 ? 0 : 1),
        R = rim(s, side < 0 ? 0 : 1),
        jag = fbm(s * 0.09 + side * 7, 2) * 3 + noise(s * 0.4, side) * 1.1
      const o = side * (w * q[0] - (k > 1 && k < 11 ? fbm(s * 0.07 + side * 3, k * 0.8) * 1.8 : 0)),
        a = P(s, o),
        c = P(s, 0)
      const h = q[1] * R + (k > 8 ? jag * smooth(4, 20, R) + (k > 10 ? fbm(o * 0.04, s * 0.04) * 2 : 0) : 0)
      return [
        a.x,
        lerp(a.y, c.y, clamp(q[1] * 2)) + h,
        a.z,
        s / 16,
        k > 9 ? 1.6 + Math.abs(o) / 16 : (q[1] * R) / 16,
        k === 4 || k === 7 ? 0.55 : 0.9,
        o,
        h,
      ]
    }
    for (const side of [-1, 1])
      rock.sheet(
        rows.length,
        prof.length,
        (i, k) => edge(rows[i], side, k),
        (p, n, i) => {
          const c = glow(p, n, rows[i], p[5])
          c[3] = Math.min(0.99, c[3]) + 2
          return c
        },
        {
          toward: (p, i) => {
            const c = lined(rows[i])
            c[1] += 9
            return c
          },
        }
      )
    // Broken cross-sections where the roof starts again.
    for (const s of TRENCH) {
      const way = s === TRENCH[0] ? -1 : 1,
        c = P(s, 0),
        view = lined(s - way * 30)
      rock.sheet(
        4,
        C,
        (i, j) => {
          const p = arch(s, j),
            [side, k] = col(j),
            v = WALL[k][1],
            R = lerp(rim(s, 0), rim(s, 1), clamp(p[6] / 50 + 0.5)),
            t = i / 3
          const o = p[6] * (1 + 0.04 * i * (v < 0.5 ? 1 : 0.6)) + side * (v < 0.5 ? i * 1.2 : i * 0.5),
            h = lerp(p[7], v < 0.42 ? p[7] : R + 2 + fbm(o * 0.12, s) * 3, t)
          const a = P(s + way * (i ? t * 3.4 + noise(o * 0.3, i + s) * 0.7 : 0), o)
          return [a.x, lerp(P(s, p[6]).y, c.y, clamp(v * 2)) + h, a.z, o / 16, h / 16, i ? 1 : 0.75, o, h]
        },
        (p, n) => {
          const c = glow(p, n, s, p[5])
          c[3] = Math.min(0.99, c[3]) + 2
          return c
        },
        { toward: () => view }
      )
    }
  }

  // Banks and channels outside the 14 m shoulder. Never lower than LAVA, so the caller's terrain stays hidden.
  const canal = (s, i) =>
    CANALS.some(
      ([c, h]) =>
        s >= c - h && s <= c + h && !(s === c - h && S[i + 1] === s) && !(s === c + h && S[i - 1] === s)
    )
  const bank = (s, side, i) => {
    const foot = inChamber(s) ? 14.4 : bore(s, side < 0 ? 0 : 1) * 0.83 + 0.4,
      [c, w] = river(s, side),
      full = smooth(0.3, 3, w),
      half = w / 2,
      tight = w > 0.2 && w < 4
    if (canal(s, i))
      return [
        [13.6, -0.2],
        [13.8, -0.2],
        [14, -0.2],
        [14, -0.2],
        [15, -0.2],
        [foot - 2, -0.2],
        [foot - 1, -0.1],
        [foot - 1, 0.2],
        [foot - 0.5, 0.4],
        [foot, 0.6],
      ]
    const lip = tight ? 0.06 : 0.6,
      lift = 0.05 + 0.3 * full * (1 + noise(s * 0.3, side))
    return [
      [13.6, -0.1],
      [14.1, 0.02],
      [c - half - lip, lift],
      [c - half - lip, lift],
      [c - half + 0.1, -0.3 * full],
      [c + half - 0.1, -0.3 * full],
      [c + half + lip, 0.15 + 0.6 * full],
      [c + half + lip, 0.15 + 0.6 * full],
      [Math.max(foot - 1, c + half + lip), 0.3 + 0.5 * full],
      [foot, 0.7],
    ].map(([o, h], k) => [
      clamp(o, 13.6, foot),
      h +
        (k > 1 && k !== 4 && k !== 5 && !tight
          ? Math.max(-0.1, fbm(s * 0.12, o * 0.2 + side * 8) * 0.45)
          : 0),
    ])
  }
  for (const side of [-1, 1]) {
    ground.sheet(
      S.length,
      10,
      (i, k) => {
        const s = S[i],
          [o, h] = bank(s, side, i)[k],
          a = P(s, side * o)
        return [a.x, a.y + h, a.z, a.x / 11, a.z / 11, k > 3 && k < 6 ? 0.5 : 1, side * o, h]
      },
      (p, n, i) => glow(p, n, S[i], p[5]),
      { skip: (i, k) => k === 4 && river(S[i], side)[1] > 3 }
    )
    lava.sheet(
      S.length,
      4,
      (i, k) => {
        const s = S[i],
          [c, w] = river(s, side),
          x = canal(s, i),
          o = x ? lerp(13.4, Math.max(c + w / 2, 17), k / 3) : c + (k / 1.5 - 1) * (w / 2 + 0.2),
          a = P(s, side * o)
        return [
          a.x,
          a.y + (w > 0.2 || x ? LAVA + 0.04 * Math.sin(s * 0.5 + k) : -4),
          a.z,
          o / 9 + side * 0.3,
          s / 9,
        ]
      },
      () => [1, 1, 1, 0],
      { skip: (i) => !canal(S[i], i) && river(S[i], side)[1] < 0.2 && river(S[i + 1], side)[1] < 0.2 }
    )
  }
  // Deck plates over each crossing.
  for (const [c, h] of CANALS)
    grate.sheet(
      9,
      9,
      (i, j) => {
        const s = c - h - 0.4 + ((2 * h + 0.8) * i) / 8,
          o = (j - 4) * 3.48,
          a = P(s, o)
        return [a.x, a.y + 0.075, a.z, o, s - c]
      },
      () => [1, 1, 1, h]
    )
  // Road light, laid over the caller's road and shoulder as a multiplier. .5 = unchanged.
  light.sheet(
    S.length,
    9,
    (i, j) => {
      const s = S[i],
        o = (j - 4) * 3.47,
        a = P(s, o)
      return [a.x, a.y + 0.055, a.z, 0, 0, 1, o, 0]
    },
    (p, n, i) => {
      const s = S[i],
        c = glow(p, n, s, 1)
      for (const [q, h] of CANALS) {
        const e = 1.1 * Math.exp(-Math.max(0, Math.abs(s - q) - h) / 3)
        c[0] += e
        c[1] += e * 0.24
        c[2] += e * 0.03
      }
      for (let q = 0; q < 3; q++) c[q] = 0.24 + 0.34 * Math.pow(c[q], 0.6)
      return c
    }
  )

  // Lava falls. at(across, up, toward the viewer) -> [x,y,z]. Lava alpha 1 = fast and hotter.
  const pour = (at, h, w, rows) =>
    lava.sheet(
      rows + 1,
      5,
      (i, j) => {
        const t = j / 4 - 0.5,
          y = i / rows,
          p = at(
            t * w * (1.35 + 0.35 * y),
            h * (1 - y) - (i === rows ? 0.6 : 0),
            Math.sin((j / 4) * PI) * (1.4 + w * 0.1) + (i < 2 ? -0.9 + 0.45 * i : 0.15 * y)
          )
        return [...p, (t * w * 1.35) / 9, (-y * h) / 16]
      },
      (p, n, i, j) => [1, j / 4, i / rows, 1]
    )
  for (const [s, side, h, w] of FALLS) {
    const o = side * (bore(s, side < 0 ? 0 : 1) * 0.8)
    pour(
      (x, y, d) => {
        const a = P(s + x, o - side * d)
        return [a.x, a.y + y, a.z]
      },
      h,
      w,
      8
    )
  }

  // The great chamber ----------------------------------------------------------
  const dome = (a, k, f = 0) => {
    // k may be fractional
    const i = Math.min(DOME.length - 2, Math.floor(k)),
      t = k - i,
      r = lerp(DOME[i][0], DOME[i + 1][0], t),
      y = lerp(DOME[i][1], DOME[i + 1][1], t)
    const far = smooth(10, 60, r),
      d = (fbm(Math.cos(a) * 5 + 20, Math.sin(a) * 5 + k * 0.45) * 5 + noise(a * 14, k) * 1.3) * far,
      R = r - d * (y < 0.5 ? 0.3 : 1) - f
    return [
      O.x + Math.cos(a) * R,
      oy + y - (r < 60 ? Math.abs(d) * 0.6 + noise(a * 5, r * 0.1) * 1.2 * far : 0),
      O.z + Math.sin(a) * R,
    ]
  }
  const level = (y) => {
    let k = 1
    while (k < DOME.length - 2 && DOME[k + 1][1] < y) k++
    return k + clamp((y - DOME[k][1]) / (DOME[k + 1][1] - DOME[k][1] || 1))
  }
  // The bores meet the round wall at a slant, so everything there is cut by its true distance from the road.
  const gate = CHAMBER.map((s) => ({ p: P(s, 0), h: bore(s, 2) + 3, w: 16.4 })),
    A = 84
  const cut = (p, reach, rise) =>
    gate.some(
      (g) =>
        Math.hypot(p[0] - g.p.x, p[2] - g.p.z) < 70 &&
        p[1] < g.p.y + (rise ?? g.h) &&
        course.project(p[0], p[2]).d < (reach ?? g.w)
    )
  const open = (cols, test) => {
    const hit = []
    return {
      mark: (i, j, p) => {
        hit[i * cols + j] = test(p)
        return p
      },
      skip: (i, j) =>
        hit[i * cols + j] || hit[i * cols + j + 1] || hit[(i + 1) * cols + j] || hit[(i + 1) * cols + j + 1],
    }
  }
  const mouth = open(A + 1, (p) => cut(p)),
    lane = open(97, (p) => Math.hypot(p[0] - O.x, p[2] - O.z) > 62 && cut(p, 14.6, 99))
  rock.sheet(
    DOME.length,
    A + 1,
    (k, j) => {
      const a = (j / A) * TAU,
        p = dome(a, k),
        e = DOME[k]
      return mouth.mark(k, j, [
        ...p,
        (j / A) * 32,
        (k < 13 ? e[1] : 33 + (82 - e[0]) * 0.9) / 16,
        k === 4 || k === 7 || k === 11 ? 0.45 : 0.95,
      ])
    },
    (p, n) => glow(p, n, -1, p[5]),
    { wrap: true, toward: () => [O.x, oy + 12, O.z], skip: mouth.skip }
  )
  // Collars. A slanted bore meets the wall up to 25 m earlier on one side than on the other, so each strand of the arch
  // runs on along the road until it reaches the wall, then folds back flat against it to cover the cut edge.
  const meet = (gs, o, h) => {
    let best = gs,
      miss = 1e9
    for (let s = gs - 46; s <= gs + 46; s += 1) {
      const p = P(s, o),
        e = dome(Math.atan2(p.z - O.z, p.x - O.x), level(h), 0.5),
        m =
          Math.abs(Math.hypot(p.x - O.x, p.z - O.z) - Math.hypot(e[0] - O.x, e[2] - O.z)) +
          Math.abs(s - gs) * 0.02
      if (m < miss) {
        miss = m
        best = s
      }
    }
    return best
  }
  for (const gs of CHAMBER) {
    const place = (i, j) => {
      const p = arch(gs, j),
        [side, k] = col(j),
        v = WALL[k][1],
        t = Math.max(0, (i - 3) / 3)
      return [p[6] + side * (v > 0.9 ? 0 : 1) * 11 * t + p[6] * 0.3 * t, Math.max(-2, p[7] + v * 11 * t), p]
    }
    const reach = [3, 4, 5, 6].map((i) => {
      // smoothed along the arch, so its edge is a curve and not a staircase
      let a = Array.from({ length: C }, (_, j) => {
        const [o, h] = place(i, j)
        return meet(gs, o, h)
      })
      for (let n = 0; n < 2; n++)
        a = a.map((v, j) => (a[Math.max(0, j - 1)] + 2 * v + a[Math.min(C - 1, j + 1)]) / 4)
      return a
    })
    rock.sheet(
      7,
      C,
      (i, j) => {
        const [o, h, p] = place(i, j),
          f = Math.min(1, i / 3),
          s = lerp(gs, reach[Math.max(0, i - 3)][j], f),
          q = P(s, o)
        return [
          q.x,
          lerp(p[1] - P(gs, 0).y + P(s, 0).y, oy + h, f),
          q.z,
          o / 16,
          (h + (i < 3 ? i * 3 : 9)) / 16,
          0.7 + 0.3 * Math.max(0, (i - 3) / 3),
        ]
      },
      (p, n) => glow(p, n, -1, p[5]),
      { toward: () => [O.x, oy + 8, O.z] }
    )
  }
  // Floor: lake shore, the terrace that carries the road, then steps up to the wall.
  const plan = [
    [34, -0.2],
    [35.4, 0.35],
    [35.4, 0.35],
    [37.4, 0.5],
    [39.5, 0.12],
    [52, -0.1],
    [64.5, 0.12],
    [67.5, 0.7],
    [67.5, 0.7],
    [69, 1.7],
    [80, 2],
  ]
  const shore = (a, r) =>
    r + (r < 37.5 ? fbm(Math.cos(a) * 3, Math.sin(a) * 3) * 2.4 - 1.5 : r > 66 ? noise(a * 9, 2) * 1.2 : 0)
  ground.sheet(
    plan.length,
    97,
    (k, j) => {
      const a = (j / 96) * TAU,
        r = shore(a, plan[k][0]),
        x = O.x + Math.cos(a) * r,
        z = O.z + Math.sin(a) * r
      const h = plan[k][1]
      return lane.mark(k, j, [
        x,
        course.ground(x, z) + (h > 0.1 && h < 0.6 && course.project(x, z).d < 16 ? 0.1 : h),
        z,
        x / 11,
        z / 11,
        k === 0 ? 0.6 : 1,
      ])
    },
    (p, n) => glow(p, n, -1, p[5]),
    { wrap: true, skip: lane.skip }
  )
  lava.sheet(
    9,
    49,
    (k, j) => {
      const a = (j / 48) * TAU,
        r = k * 4.6,
        x = O.x + Math.cos(a) * r,
        z = O.z + Math.sin(a) * r
      return [x, course.ground(x, z) + 0.05, z, x / 9, z / 9]
    },
    () => [1, 1, 1, 0],
    { wrap: true }
  )
  // Sulfur frost drifted under the oculus: the one bright, cool-lit thing in the cave.
  rock.sheet(
    9,
    41,
    (k, j) => {
      const a = ((j % 40) / 40) * TAU,
        t = k / 8,
        r = 18 * t * (1 + 0.17 * Math.sin(a * 3 + 1) + 0.09 * Math.sin(a * 7)),
        h =
          9.5 * (1 - t * t) ** 1.6 * (1 + 0.25 * Math.sin(a * 2 + t * 4)) +
          (k < 8 ? fbm(Math.cos(a) * t * 4, Math.sin(a) * t * 4) * 3.2 : 0)
      return [island.x + Math.cos(a) * r, oy - 0.8 + h, island.z + Math.sin(a) * r, (j / 40) * 6, t * 1.6]
    },
    (p, n) => {
      const g = glow(p, n, -1, 1)
      g[3] = Math.min(0.99, g[3]) + 4
      return g
    },
    { wrap: true }
  )
  {
    const ca = Math.cos(fall.a),
      sa = Math.sin(fall.a),
      at = (r, x) => [O.x + ca * r - sa * x, O.z + sa * r + ca * x]
    pour(
      (x, y, d) => {
        const [X, Z] = at(fall.r - d * 1.4, x)
        return [X, oy + y + 0.5, Z]
      },
      fall.h,
      fall.w,
      10
    )
    lava.sheet(
      9,
      3,
      (i, j) => {
        const r = 77 - i * 1.6,
          [x, z] = at(r, (j - 1) * (4.2 + 0.8 * Math.sin(i * 2)))
        return [x, course.ground(x, z) + 0.27 + 2.1 * smooth(66, 69, r), z, j * 0.45, -r / 9]
      },
      () => [1.1, 1.1, 1.1, 0.2]
    )
  }

  // Skylight chimneys and their shafts of light.
  holes.slice(0, CUTS - 1).forEach((h, q) => {
    const M = 40,
      ring = (j, k) => {
        const a = (j / M) * TAU,
          r = holeRadius(h, a) * k
        return [h.x + Math.cos(a) * r, h.z + Math.sin(a) * r]
      }
    const under = (x, z) => {
      if (q < SKY.length) {
        const c = course.project(x, z)
        return course.at(c.s).y + roof(c.s, c.side)
      }
      const a = Math.atan2(z - O.z, x - O.x),
        r = Math.hypot(x - O.x, z - O.z)
      let k = DOME.length - 1
      while (k > 12 && DOME[k][0] < r) k--
      return dome(a, k + clamp((DOME[k][0] - r) / (DOME[k][0] - (DOME[k + 1]?.[0] ?? 0) || 1)))[1]
    }
    const lip = Array.from({ length: M + 1 }, (_, j) => under(...ring(j % M, 1)))
    rock.sheet(
      5,
      M + 1,
      (i, j) => {
        const [x, z] = ring(j % M, [1.005, 0.985, 1.01, 1.05, 1.16][i]),
          y = lip[j],
          e = noise((j % M) * 0.7, i + q * 9) * 0.35 * (i > 1),
          top = h.y + h.thick
        return [
          x + e,
          [y + 0.4, y - 0.5, lerp(y, top, 0.35), lerp(y, top, 0.75), top + noise((j % M) * 0.8, q) * 1.2][i],
          z - e,
          (j / M) * h.r * 0.39,
          (y + i * 2.5) / 16,
          [0.7, 0.8, 1, 1.3, 1.6][i],
        ]
      },
      (p, n) => {
        const c = glow(p, n, -1, 1),
          k = 0.16 * p[5]
        c[0] = c[0] * 0.6 + k
        c[1] = c[1] * 0.6 + k * 0.95
        c[2] = c[2] * 0.6 + k * 0.9
        c[3] = Math.min(0.99, c[3]) + 2
        return c
      },
      { wrap: true, toward: () => [h.x, h.y + 3, h.z] }
    )
    const foot = h.patch.y - 1,
      top = h.y - 1
    veil.sheet(
      5,
      M + 1,
      (i, j) => {
        const y = lerp(top, foot, i / 4),
          [x, z] = ring(j % M, 0.97)
        return [x - SLOPE[0] * (h.y - y), y, z - SLOPE[1] * (h.y - y), 0, 0]
      },
      (p, n, i) => [n[0], n[1], n[2], (q === 3 ? 0.36 : 0.27) * [1, 0.8, 0.62, 0.45, 0.22][i]],
      { wrap: true }
    )
  })
  // Hot air over the channels, as standing cards.
  for (const side of [-1, 1])
    veil.sheet(
      S.length,
      2,
      (i, k) => {
        const s = S[i],
          [c, w] = river(s, side),
          a = P(s, side * (c + w * 0.1))
        return [a.x, a.y + (k ? 3.6 : LAVA), a.z, 1, 0]
      },
      (p, n, i, k) => [0, 0, 0, k ? 0 : 0.18 * smooth(1, 7, river(S[i], side)[1])],
      { skip: (i) => river(S[i], side)[1] < 1 }
    )

  // Stalactites, and pillars where they reached the floor.
  const cone = (x, y0, z, h, r, seed, s, side, tip = 0.05) =>
    rock.sheet(
      6,
      7,
      (i, j) => {
        const t = i / 5,
          a = ((j % 6) / 6) * TAU + seed,
          R =
            r *
            lerp(1, tip, t ** 0.7) *
            (1 + 0.22 * Math.sin(t * 9 + seed) * (1 - t)) *
            (1 + 0.16 * Math.sin(a * 2 + seed))
        return [
          x + Math.cos(a) * R + noise(t * 2, seed) * r * 0.4 * t,
          y0 - h * t,
          z + Math.sin(a) * R + noise(t * 2, seed + 9) * r * 0.4 * t,
          (j / 6) * r * 0.8,
          (-h * t) / 16,
          0.6 + 0.4 * t,
          side,
          8,
        ]
      },
      (p, n) => glow(p, n, s, p[5]),
      { wrap: true, toward: (p) => [p[0] * 2 - x, p[1], p[2] * 2 - z] }
    )
  for (let k = 0; k < 170; k++) {
    const s = rnd() * L,
      u = (rnd() * 2 - 1) * 0.88,
      big = rnd() ** 2
    if (
      inChamber(s) ||
      (s > TRENCH[0] - 4 && s < TRENCH[1] + 4) ||
      (s > 556 && s < 640) ||
      SKY.some((q) => Math.abs(q[0] - s) < 22)
    )
      continue
    const o = u * bore(s, u < 0 ? 0 : 1),
      c = roof(s, o),
      h = Math.min(c - (Math.abs(o) < 15 ? 16.5 : 5), 1.6 + big * 10) // jumps need 16 m over the road
    if (h > 1.2) {
      const p = P(s, o)
      cone(p.x, P(s, 0).y + c + 0.7, p.z, h + 0.7, 0.35 + h * 0.12, rnd() * 9, s, o)
    }
  }
  for (let k = 0; k < 46; k++) {
    // chamber ceiling
    const a = rnd() * TAU,
      p = dome(a, 12.6 + rnd() * 4),
      h = 3 + rnd() ** 2 * 13,
      s = rnd()
    if (Math.hypot(p[0] - holes[3].x, p[2] - holes[3].z) > 18)
      cone(p[0], p[1] + 1.2, p[2], h, 0.6 + h * 0.11, s * 9, -1, 0)
  }
  for (let s = 205, k = 0; s < L; s += 21 + rnd() * 28, k++) {
    // pillars on the bank between road and river
    const side = k & 1 ? 1 : -1,
      w = river(s, side)[1],
      o = side * (w > 1 ? 14.6 : 16 + rnd() * 2),
      j = rnd() * 9
    if (
      (s > 530 && s < 930) ||
      (s > 1195 && side < 0) ||
      [...SKY, ...CANALS, ...FALLS].some((q) => Math.abs(q[0] - s) < 12)
    )
      continue
    const p = P(s, o),
      h = roof(s, o)
    cone(p.x, P(s, 0).y + h + 1, p.z, h * 0.62, 2.6, j, s, o, 0.24)
    cone(p.x, p.y - 0.4, p.z, -h * 0.6, 1.9, j, s, o, 0.3)
  }

  // Materials --------------------------------------------------------------
  const uniforms = {
    uTime: time,
    uMacro: { value: macro() },
    uRope: { value: surface(5, 'ground') },
    uDay: { value: new T.Vector3(...DAY).multiplyScalar(4.2) },
    uHole: { value: holes.map((h) => new T.Vector4(h.x, h.z, h.r, h.y)) },
    uSpan: { value: holes.map((h) => new T.Vector4(h.sx, h.sz, h.p, h.thick)) },
  }
  const cave = (kind, cut) =>
    painted(
      'cave' + cut,
      { map: surface(5, kind) },
      uniforms,
      'uniform sampler2D uMacro,uRope;' + LIGHTS,
      `
    ${cut ? 'if(gone(vAt))discard;' : ''}
    vec2 wide=texture2D(uMacro,mat2(.08,.06,-.06,.08)*vMapUv).rg*2.-1.;
    float nl=fract(vColor.a*.5)*2.,sky=floor(vColor.a*.5),day=nl>.001?nl*beam(vAt):0.;
    ${
      cut
        ? `// One dark basalt. The map only whispers (blurred by the mip bias, a third of its contrast), so walls read as
    // big light and dark masses and the road stays the sharpest thing in view.
    vec3 face=abs(normalize(cross(dFdx(vAt),dFdy(vAt))));
    float lid=smoothstep(.5,.85,face.y);
    vec3 grain=mix(texture2D(map,vMapUv*.5,1.1).rgb,texture2D(uRope,vAt.xz*.02,2.2).rgb,lid);
    float d=dot(grain,vec3(.3,.55,.15))/.034,mass=mix(texture2D(uMacro,vMapUv*vec2(.11,.31)+.4).r,texture2D(uMacro,vAt.xz*.009).r,lid)*2.-1.;
    d=1.+(min(d,2.2)-1.)*mix(.48,.3,lid);
    diffuseColor.rgb=vec3(.047,.043,.047)*d*(1.+mass*.75)*mix(1.,.42,step(.5,sky)*step(sky,1.5));
    // Under open sky (alpha + 2) sulfur and frost settle in patches, thickest where the rock lies flat. + 4 = buried in it.
    float settle=sky*.32+face.y*.75+wide.x*.8+wide.y*.35+(d-1.)*.16;
    settle=sky>.5?smoothstep(.72,1.25,settle+step(1.5,sky)):0.;
    vec3 salt=mix(vec3(.074,.05,.013),vec3(.07,.068,.064),smoothstep(-.12,.4,wide.y+mass*.3))*(.5+.5*d)*(1.+step(1.5,sky)*.9);
    diffuseColor.rgb=mix(diffuseColor.rgb,salt,settle);`
        : 'diffuseColor.rgb=mix(vec3(dot(diffuseColor.rgb,vec3(.3,.55,.15))),diffuseColor.rgb,.6)*.95;'
    }
    diffuseColor.rgb*=(vColor.rgb+uDay*day)*(1.+wide.x*.3);`,
      true
    )
  // Slow rafts of crust over a brighter, slower map of heat; the falls run fast and hot.
  const molten = painted(
    'lava',
    { map: surface(5, 'hot') },
    { uTime: time },
    'uniform float uTime;',
    `
    float fast=vColor.a;
    vec2 q=vMapUv+vec2(.02*sin(uTime*.31+vMapUv.y*2.),-uTime*mix(.035,.42,fast));
    vec3 a=texture2D(map,q).rgb,b=texture2D(map,q*.43+vec2(.37,uTime*.012)).rgb;
    float heat=smoothstep(.05,.5,b.r)*(.86+.14*sin(uTime*1.3+q.x*5.+3.*sin(q.y*2.)));
    diffuseColor.rgb=(a*mix(.75,2.1,heat)+vec3(.62,.085,.006)*(.3+.9*heat))*vColor.r;
    if(fast>.5){                              // falls: g runs across, b down. Torn strands, white-hot in the middle, skinned over at the edges
      vec2 st=vec2(vMapUv.x*1.5,vMapUv.y*.5-uTime*.34);
      vec3 s1=texture2D(map,st).rgb,s2=texture2D(map,st*vec2(2.3,1.2)+vec2(.31,-uTime*.22)).rgb;
      float str=s1.r*.55+s2.r*.55,edge=abs(vColor.g*2.-1.)*(1.05-.2*vColor.b)+(.5-str)*.75;
      if(edge>.86)discard;
      float core=1.-smoothstep(-.1,.86,edge);
      diffuseColor.rgb=mix(vec3(.16,.012,.002),vec3(1.5,.30,.025),core)*(.35+str*1.1)+vec3(1.1,.72,.25)*pow(core,2.5)*(.25+s2.g*1.7)+vec3(.9,.3,.04)*smoothstep(.82,1.,vColor.b);
    }`
  )
  // Bearing bars every 40 cm, cross beams every 2 m, solid striped plates at both ends (alpha = half length).
  // Bar edges widen with distance and settle to the average instead of shimmering.
  const bars = painted(
    'grate',
    { map: surface(5, 'hot'), polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 },
    { uTime: time },
    'uniform float uTime;',
    `
    vec2 m=vMapUv,f=fwidth(m)+.001;
    float bar=abs(fract(m.y/.4)-.5)*.4,beam=abs(fract(m.x/2.06+.5)-.5)*2.06;
    float open=smoothstep(-f.y,f.y,bar-.145)*smoothstep(-f.x,f.x,beam-.16),end=smoothstep(vColor.a-.95,vColor.a-.85,abs(m.y));
    open=mix(open,.22,clamp(f.y/.32,0.,1.))*(1.-end)*(1.-smoothstep(11.6-f.x,11.6+f.x,abs(m.x)));
    vec3 hot=texture2D(map,m/7.+vec2(uTime*.05,0.)).rgb*.85+vec3(.2,.028,.003);
    vec3 iron=vec3(.036,.03,.03)+vec3(.045,.009,.001)*(1.-end);
    iron=mix(iron,vec3(.42,.2,.02)*step(.5,fract((m.x+m.y)*.45)),end*step(abs(m.y),vColor.a+.2)*.85);
    diffuseColor.rgb=mix(iron,hot,open);`
  )
  // Output = road x 2 x this, so .5 leaves it alone and the sun patch doubles it.
  const wash = new T.ShaderMaterial({
    fog: true,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    vertexColors: true,
    blending: T.CustomBlending,
    blendSrc: T.DstColorFactor,
    blendDst: T.SrcColorFactor,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -8,
    uniforms: { ...T.UniformsUtils.clone(T.UniformsLib.fog), ...uniforms },
    vertexShader:
      'varying vec3 vAt,vC;varying float vFogDepth;void main(){vC=color.rgb;vAt=position;vec4 p=viewMatrix*vec4(position,1.);vFogDepth=-p.z;gl_Position=projectionMatrix*p;}',
    fragmentShader:
      LIGHTS +
      `varying vec3 vAt,vC;varying float vFogDepth;uniform float fogNear,fogFar;
      void main(){vec3 c=vC+vec3(.62,.58,.52)*beam(vAt);c=mix(c,vec3(.5),smoothstep(fogNear,fogFar,vFogDepth));gl_FragColor=vec4(min(c,1.),1.);}`,
  })
  // Shafts carry their normal in the colour and fade where the shell turns edge-on. uv.x = 1 marks hot air.
  const haze = new T.ShaderMaterial({
    ...additive,
    side: T.DoubleSide,
    vertexColors: true,
    uniforms: { uTime: time },
    vertexShader:
      'varying vec3 vN,vV,vAt;varying float vA,vK;void main(){vN=color.rgb;vA=color.a;vK=uv.x;vAt=position;vV=cameraPosition-position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 vN,vV,vAt;varying float vA,vK;uniform float uTime;
      void main(){
        float d=length(vV);
        if(vK>.5){float w=.75+.25*sin(vAt.x*.7+vAt.z*.6+uTime*1.1)*sin(vAt.y*1.9-uTime*1.7);gl_FragColor=vec4(vec3(1.,.3,.05)*vA*vA*5.*w*smoothstep(2.,14.,d),1.);return;}
        float e=abs(dot(normalize(vN),vV/d));
        float dust=.82+.18*sin(vAt.x*.9+vAt.y*.4+uTime*.3)*sin(vAt.z*.8-vAt.y*.5);
        gl_FragColor=vec4(vec3(1.,.93,.8)*vA*e*e*dust*smoothstep(1.,16.,d),1.);}`,
  })

  const group = new T.Group()
  rock.build(group, cave('cliff', true), 'rock')
  ground.build(group, cave('ground', false), 'ground')
  lava.build(group, molten, 'lava')
  grate.build(group, bars, 'grate').userData.decal = true
  const w = light.build(group, wash, 'road light')
  w.renderOrder = -2
  w.userData.decal = true
  const v = veil.build(group, haze, 'haze')
  v.renderOrder = 3
  v.userData.decal = true
  group.add(
    halos(glows),
    motes(420, [70, 26, 70], time, {
      drift: [0.5, 1.1, 0.3],
      size: 0.075,
      color: [2.2, 0.62, 0.12],
      ember: true,
    })
  )
  return group
}

// Run 6: the ring -----------------------------------------------------------
// We ride 152,000 km from Jupiter's centre, in the gossamer ring between Adrastea and Amalthea. Jupiter spans
// 56 degrees there and sits on the ring plane, because the ring is equatorial.
const RHO = 71492 / 152000
const JUP = unit([0.21, -0.09, -0.98]) // toward Jupiter, just below the horizon of the start straight
const POLE = (() => {
  const n = [0.13, 1, 0],
    d = (n[0] * JUP[0] + JUP[1]) / JUP[2]
  return unit([n[0], 1, -d])
})() // ring normal, tipped to the left
const STAR = (() => {
  const s = [-0.96, 0, -0.16]
  s[1] = -(s[0] * POLE[0] + s[2] * POLE[2]) / POLE[1] + 0.05
  return unit(s)
})() // sun, 3 degrees off the ring plane
const KEY = unit([-0.74, 0.6, -0.12]) // baked sun: lifted so decks and boulder tops still catch it
const AMBER = [2.4, 0.95, 0.2],
  CYAN = [0.55, 1.35, 1.9],
  RED = [2.4, 0.22, 0.08]
function planetMap() {
  // [latitude as sine, colour], north to south
  const belts = [
    [-1, 0x4d5560],
    [-0.9, 0x6b6a66],
    [-0.8, 0x8f8573],
    [-0.72, 0x7a6a58],
    [-0.64, 0xb39d7c],
    [-0.55, 0xa08161],
    [-0.49, 0xd0b48a],
    [-0.41, 0xe9d6b1],
    [-0.35, 0xd8b98c],
    [-0.3, 0x9c5a38],
    [-0.22, 0x7f3f27],
    [-0.15, 0xa8623d],
    [-0.11, 0xe3c79b],
    [-0.02, 0xf2e0bd],
    [0.06, 0xe6cca0],
    [0.12, 0xb9774e],
    [0.18, 0x8d4a2f],
    [0.25, 0x9a5638],
    [0.3, 0xc89a6d],
    [0.36, 0xead8b6],
    [0.44, 0xdcc39b],
    [0.5, 0xa98a69],
    [0.56, 0xcdb189],
    [0.66, 0x94795f],
    [0.74, 0xa89177],
    [0.84, 0x776d62],
    [1, 0x525862],
  ]
  const w = 1024,
    h = 512,
    ctx = makeCanvas(w, h),
    img = ctx.createImageData(w, h),
    d = img.data,
    strip = new Float32Array(1025 * 3)
  for (let i = 0, k = 0; i <= 1024; i++) {
    const y = i / 512 - 1
    while (k < belts.length - 2 && y > belts[k + 1][0]) k++
    const t = smooth(0, 1, (y - belts[k][0]) / (belts[k + 1][0] - belts[k][0]))
    for (let q = 0; q < 3; q++)
      strip[i * 3 + q] = lerp((belts[k][1] >> (16 - 8 * q)) & 255, (belts[k + 1][1] >> (16 - 8 * q)) & 255, t)
  }
  for (let j = 0, p = 0; j < h; j++) {
    const y = (j / h) * 2 - 1,
      edge = 1 - y * y
    for (let i = 0; i < w; i++, p += 4) {
      const u = i / w,
        a = noise(u * 24, y * 13, 24),
        b = noise(u * 72 + a * 1.5, y * 40 + a, 72),
        c = noise(u * 160 + b * 2, y * 90, 160)
      // The great storm: an oval in the southern belt with the flow parting around it.
      let du = u - 0.3
      du -= Math.round(du)
      const X = du / 0.036,
        Y = (y - 0.3) / 0.085,
        s = Math.hypot(X, Y) + 0.06 * b
      const lat =
        (clamp(
          (y +
            edge * (0.02 * a + 0.022 * b + 0.008 * c) +
            (s < 2.6 ? -0.05 * Math.sign(Y) * smooth(2.6, 1, s) * (s > 1 ? 1 : 0) : 0)) *
            0.5 +
            0.5
        ) *
          1024) |
        0
      const fine = 1 + 0.1 * b + 0.09 * c + 0.07 * noise(u * 40, y * 170, 40),
        storm = smooth(1.18, 0.98, s),
        pale = smooth(1.55, 1.15, s) * (1 - storm) * 0.55
      const swirl = 0.9 + 0.12 * Math.sin(s * 9 + Math.atan2(Y, X) * 2)
      for (let q = 0; q < 3; q++)
        d[p + q] = lerp(
          lerp(strip[lat * 3 + q] * fine, [244, 230, 203][q], pale),
          [186, 84, 47][q] * swirl,
          storm
        )
      d[p + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  const map = new T.CanvasTexture(ctx.canvas)
  map.wrapS = T.RepeatWrapping
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  map.flipY = false
  return map
}
// Painted steel: seams, bolts, edge wear, streaks. Mean near .3 linear, so light alone sets the level.
function plate() {
  const N = 128,
    ctx = makeCanvas(N, N),
    img = ctx.createImageData(N, N),
    r = random(77)
  for (let y = 0, k = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const ex = Math.min(x % 64, 63 - (x % 64)),
        ey = Math.min(y % 64, 63 - (y % 64)),
        e = Math.min(ex, ey),
        bolt = Math.hypot(ex - 6, ey - 6)
      let v =
        0.56 +
        0.1 * fbm(x / 22, y / 22) +
        0.07 * fbm(x / 3, y / 40) +
        (r() - 0.5) * 0.03 +
        (((x >> 6) + (y >> 6)) & 1) * 0.035
      v *= e < 1.5 ? 0.42 : e < 3 ? 1.2 : 1
      v *= bolt < 1.8 ? 1.3 : bolt < 3.1 ? 0.68 : 1
      const rust = smooth(0.12, 0.5, fbm(x / 15 + 9, y / 30)) * 0.35
      for (const f of [1 + rust * 0.12, 1 - rust * 0.35, 1.03 - rust * 0.65])
        img.data[k++] = clamp(v * f) * 255
      img.data[k++] = 255
    }
  ctx.putImageData(img, 0, 0)
  const map = new T.CanvasTexture(ctx.canvas)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}
function ringSky(time) {
  const v = (a) => ({ value: new T.Vector3(...a) }),
    g = new T.PlaneGeometry(2, 2)
  const m = new T.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: {
      uTime: time,
      uMap: { value: planetMap() },
      uJ: v(JUP),
      uN: v(POLE),
      uS: v(STAR),
      uE: v(
        unit([
          POLE[1] * JUP[2] - POLE[2] * JUP[1],
          POLE[2] * JUP[0] - POLE[0] * JUP[2],
          POLE[0] * JUP[1] - POLE[1] * JUP[0],
        ])
      ),
    },
    // A screen-filling quad: the ray comes from undoing the projection, so it follows any camera.
    vertexShader:
      'varying vec3 vD;void main(){vec4 p=inverse(projectionMatrix)*vec4(position.xy,1.,1.);vD=transpose(mat3(viewMatrix))*(p.xyz/p.w);gl_Position=vec4(position.xy,1.,1.);}',
    fragmentShader: `varying vec3 vD;uniform float uTime;uniform sampler2D uMap;uniform vec3 uJ,uN,uS,uE;
      const float R=${RHO.toFixed(5)};
      float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float vn(vec2 p){vec2 i=floor(p),f=fract(p);f*=f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
      void main(){
        vec3 d=normalize(vD),c=vec3(.0012,.0013,.0024);
        float b=dot(d,uJ),q=b*b-1.+R*R,sun=dot(d,uS),el=dot(d,uN),hit=1e9;
        // A faint band of Milky Way, crossing well above the ring.
        vec3 mn=normalize(vec3(.35,.62,.7)),m1=normalize(cross(mn,vec3(0,1,0)));
        float mw=dot(d,mn);
        if(abs(mw)<.5){
          vec2 m=vec2(atan(dot(d,cross(mn,m1)),dot(d,m1))*4.,mw*9.);
          float f=vn(m)*.5+vn(m*2.3+4.)*.27+vn(m*5.1)*.15+vn(m*11.3)*.08;
          float rift=smoothstep(.36,.62,vn(m*vec2(1.6,2.4)+9.)*.6+f*.45+.25*exp(-mw*mw*160.));
          c+=vec3(.105,.092,.11)*exp(-mw*mw*26.)*f*f*2.2*(1.-.82*rift);
        }
        if(b>0.&&q>0.){
          hit=b-sqrt(q);
          vec3 p=(hit*d-uJ)/R;
          float lat=dot(p,uN),x=dot(p,uE),z=-dot(p,uJ),lon=atan(x,z)/6.28318,mu=-dot(p,d),l=dot(p,uS);
          // Neighbouring belts slide past each other while the planet turns. Fine detail is the same map, squeezed.
          float spin=uTime*.00085+.03*sin(lat*21.)*sin(uTime*.006);
          vec2 t=vec2(lon+spin+.115,lat*-.5+.5);
          vec3 e=texture2D(uMap,vec2(t.x*5.,t.y*3.7)).rgb;
          t+=(e.rg-.42)*vec2(.0035,.0045);
          vec3 a=texture2D(uMap,t).rgb*(.72+.62*e.g);
          float day=smoothstep(-.04,.30,l);
          vec3 lit=a*mix(vec3(1.1,.42,.16),vec3(1.),smoothstep(.0,.34,l))*day*(.25+.95*max(l,0.))*pow(max(mu,.02),.28)*1.5;
          // Night side: a trace of moonlit cloud, lightning in the storm belts, aurora round the tilted magnetic pole.
          float night=1.-smoothstep(-.12,.12,l);
          vec3 dark=a*vec3(.010,.013,.022)*(.4+.6*mu);
          for(int i=0;i<4;i++){
            float k=float(i),w=uTime*(.42+.11*k)+k*7.3,n=floor(w),h=hash(vec2(n,k));
            vec2 at=vec2(mix(-.02,.23,h),mix(-.5,.62,hash(vec2(k,n))));
            vec2 o=(vec2(lon,lat)-at)*vec2(6.28*sqrt(max(.1,1.-at.y*at.y)),1.);
            float f=fract(w),flick=exp(-f*9.)*step(.35,hash(vec2(floor(uTime*24.),k)))+.6*exp(-abs(f-.3)*40.);
            dark+=vec3(.55,.72,1.3)*flick*(exp(-dot(o,o)*2600.)*4.+exp(-dot(o,o)*420.)*.7*(.4+1.2*vn(vec2(lon*110.,lat*60.))));
          }
          c=lit+dark*night;
          vec3 ax=normalize(uN-uJ*.21-uE*.05);
          float ma=acos(clamp(dot(p,ax),-1.,1.)),az=atan(dot(p,uE),-dot(p,uJ));
          float wave=.27+.02*sin(az*3.+uTime*.2)+.012*sin(az*7.-uTime*.33);
          float ray=.45+.75*vn(vec2(az*22.+uTime*.35,uTime*.25))+.4*vn(vec2(az*70.-uTime*.6,3.));
          float ring=exp(-pow((ma-wave)/.017,2.))+.32*exp(-pow((ma-wave+.05)/.05,2.))*ray;
          c+=(vec3(.20,.42,1.35)*ring*ray+vec3(.75,.16,.95)*.55*exp(-pow((ma-wave-.024)/.016,2.))*ray)*(.25+.75*night)*1.15;
          // Air at the limb: blue-white by day, a thread of red at the terminator.
          float rim=pow(1.-mu,5.);
          c+=rim*(vec3(.55,.62,.7)*day*.55+vec3(.5,.16,.05)*exp(-l*l*60.)*.6+vec3(.03,.05,.12));
        }else{
          float out1=sqrt(max(0.,1.-b*b))-R;             // haze just outside the limb
          vec3 foot=normalize(d-uJ*b);float l=dot(foot,uS);
          if(b>0.)c+=exp(-out1*170.)*(vec3(.5,.42,.36)*smoothstep(-.1,.5,l)*.5+vec3(.03,.05,.13));
        }
        // The ring, seen from a little above it: optical depth grows as 1/sin(elevation), so it is almost
        // nothing underfoot and a bright line at its own horizon. Dust scatters forward, so it blazes toward the sun.
        float g=.16+.5*pow(max(0.,sun),3.)+2.6*pow(max(0.,sun),18.)+7.*pow(max(0.,sun),120.);
        // Rays below the plane meet it at t2; lanes are drawn by distance from Jupiter, so they curve round it.
        float away=max(-el,0.),t2=.034/max(away,1e-4);
        vec3 h=t2*d,w=h-uJ;float rj=length(w)/R,sheet=0.;
        if(el<0.&&t2<hit&&rj<5.2){
          float px=fwidth(rj)*1.5,fine=1.-smoothstep(.02,.06,px),mid=1.-smoothstep(.06,.2,px);
          float n1=vn(vec2(rj*5.,1.)),n2=mix(.5,vn(vec2(rj*19.,2.)),mid),n3=mix(.5,vn(vec2(rj*71.,3.)),fine);
          float lanes=pow(n1*.45+n2*.35+n3*.3,2.2)*2.7;
          lanes*=1.-.92*mid*(1.-smoothstep(.012,.03,abs(rj-2.33)));          // two swept gaps
          lanes*=1.-.92*mid*(1.-smoothstep(.02,.045,abs(rj-1.93)));
          float shade=dot(w,uS)<0.&&length(cross(w,uS))<R?.06:1.;
          sheet=min(.05/(away+.012),2.4)*lanes*shade*(1.-smoothstep(3.6,5.2,rj));
          // Sparse boulders of ice flash as they tumble.
          vec2 g2=vec2(rj*60.,atan(dot(w,uE),dot(w,uJ))*rj*60.),id=floor(g2),o=fract(g2)-.5;
          float seed=hash(id),wink=pow(.5+.5*sin(uTime*(.8+seed*3.)+seed*90.),6.);
          c+=vec3(1.,.9,.8)*step(.955,seed)*wink*exp(-dot(o,o)*90.)*fine*shade*.8;
        }
        float puff=exp(-abs(el)*42.)*.13+exp(-abs(el)*13.)*.035;       // the thin vertical halo of the inner ring
        c+=vec3(1.,.55,.34)*(sheet*.5+puff*(hit<1e8?.35:1.))*g;
        // Sun: a hard point, a tight glare, and nothing else. There is no air out here.
        if(hit>1e8)c+=vec3(1.,.95,.86)*(smoothstep(.99996,.999975,sun)*40.+pow(max(0.,sun),9000.)*3.+pow(max(0.,sun),700.)*.55+pow(max(0.,sun),60.)*.05);
        gl_FragColor=vec4(1.-exp(-c*1.25),1.);
        #include <colorspace_fragment>
      }`,
  })
  const sky = new T.Mesh(g, m)
  sky.frustumCulled = false
  sky.renderOrder = -20
  sky.name = 'ring sky'
  sky.userData.decal = true
  // Stars as points: sharp at any resolution, hidden behind the planet.
  const n = 2600,
    r = random(911),
    xyz = new Float32Array(n * 3),
    size = new Float32Array(n),
    color = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    const z = r() * 2 - 1,
      a = r() * TAU,
      k = Math.sqrt(1 - z * z),
      p = [Math.cos(a) * k, z, Math.sin(a) * k],
      mag = r() ** 7,
      t = r()
    if (p[0] * JUP[0] + p[1] * JUP[1] + p[2] * JUP[2] > Math.sqrt(1 - RHO * RHO) - 0.002) p.fill(0)
    xyz.set(p, i * 3)
    size[i] = 1.2 + mag * 2.6
    const e = 0.16 + mag * 1.1
    color.set([e * (t < 0.25 ? 1 : 0.8), e * 0.86, e * (t < 0.25 ? 0.7 : 1)], i * 3)
  }
  const stars = points(
    n,
    { position: xyz, size, color },
    {
      depthTest: false,
      vertexColors: true,
      vertexShader:
        'attribute float size;varying vec3 vC;void main(){vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=p.xyww;gl_PointSize=size;vC=color;}',
      fragmentShader: `varying vec3 vC;void main(){${DOT}gl_FragColor=vec4(vC*max(0.,1.-r2*.8),1.);}`,
    },
    'stars'
  )
  stars.material.transparent = false
  stars.renderOrder = -19
  return [sky, stars]
}
// Portals and hoops: [s, kind, clear height]. Tall ones follow the two ramps, whose boosted flights reach 13 m.
const GATES = [
  [135, 'portal', 23],
  [205, 'portal', 23],
  [290, 'portal', 23],
  [372, 'hoop'],
  [398, 'hoop'],
  [424, 'hoop'],
  [450, 'hoop'],
  [476, 'hoop'],
  [502, 'hoop'],
  [566, 'portal', 15],
  [618, 'portal', 15],
  [785, 'portal', 15],
  [845, 'portal', 15],
  [905, 'portal', 15],
  [970, 'hoop'],
  [996, 'hoop'],
  [1022, 'hoop'],
  [1085, 'portal', 15],
  [1165, 'portal', 23],
  [1245, 'portal', 23],
  [1330, 'portal', 23],
  [1410, 'portal', 15],
  [1475, 'portal', 15],
  [1535, 'portal', 15],
]
const AMALTHEA = { x: 165, y: 4, z: -72, r: [70, 58, 118] } // long axis toward Jupiter, as tides hold it
function ringRun(course, time) {
  const L = course.len,
    rnd = random(6061),
    P = (s, o, h = 0) => {
      const p = course.at(s, o)
      return [p.x, p.y + h, p.z]
    }
  const lit = (n, k = 1, tint = [1, 1, 1]) => {
    const s = 3.3 * Math.max(0, n[0] * KEY[0] + n[1] * KEY[1] + n[2] * KEY[2]),
      j = 0.42 * Math.max(0, 0.25 + n[0] * JUP[0] + n[1] * JUP[1] + n[2] * JUP[2])
    return [
      (s + j + 0.035) * k * tint[0],
      (s * 0.95 + j * 0.62 + 0.042) * k * tint[1],
      (s * 0.86 + j * 0.36 + 0.07) * k * tint[2],
    ]
  }
  const metal = new Mesh(),
    rock = new Mesh(),
    glows = []
  const pale = (n) => lit(n, 0.8),
    dark = (n) => lit(n, 0.26, [1, 0.96, 0.95]),
    rust = (n) => lit(n, 0.75, [1.1, 0.42, 0.16])
  const lamp = (a, b, r, c, halo = 0) => {
    metal.rod(a, b, r, c, { glow: 1 })
    if (halo)
      glows.push([
        (a[0] + b[0]) / 2,
        (a[1] + b[1]) / 2,
        (a[2] + b[2]) / 2,
        halo,
        c[0] * 0.3,
        c[1] * 0.3,
        c[2] * 0.3,
      ])
  }

  // Deck: fascia with a light line, underside, and a three-chord keel truss that shows from across the loop.
  const bay = 11,
    B = Math.round(L / bay),
    st = (i) => ((i % B) * L) / B,
    rows = Math.round(L / 5.5)
  const prof = [
    [-14, 0.02],
    [-14.7, -0.25],
    [-14.7, -0.25],
    [-14.5, -1.3],
    [-14.5, -1.3],
    [-9, -2],
    [9, -2],
    [14.5, -1.3],
    [14.5, -1.3],
    [14.7, -0.25],
    [14.7, -0.25],
    [14, 0.02],
  ]
  metal.sheet(
    rows + 1,
    prof.length,
    (i, j) => [...P((i / rows) * L, ...prof[j]), j * 0.9, (i * 5.5) / 6],
    (p, n, i, j) => lit(n, j > 3 && j < 8 ? 0.3 : 0.6),
    { toward: (p, i) => P((i / rows) * L, 0, -400) }
  )
  for (const o of [-14.78, 14.78])
    metal.sheet(
      rows + 1,
      2,
      (i, j) => [...P((i / rows) * L, o, -0.42 - j * 0.2), 0, 0],
      () => [...(o < 0 ? AMBER : CYAN), 1]
    )
  for (let i = 0; i < B; i++) {
    const a = st(i),
      b = st(i + 1),
      k = P(a, 0, -7),
      K = P(b, 0, -7)
    metal.rod(k, K, 0.42, pale)
    for (const o of [-9, 9]) {
      metal.rod(P(a, o, -2.2), k, 0.2, dark)
      metal.rod(k, P(b, o, -2.2), 0.2, dark)
    }
    if (i % 2 === 0) metal.rod(P(a, -13, -1.7), P(a, 13, -1.7), 0.3, dark)
  }

  // Portal: two hexagon frames tied into a box truss, wrapping under the deck.
  const anchors = []
  function portal(s, top) {
    const hex = [
        [-13, -3.2],
        [-18.5, 1.5],
        [-19, top * 0.55],
        [-13.5, top + 2.6],
        [13.5, top + 2.6],
        [19, top * 0.55],
        [18.5, 1.5],
        [13, -3.2],
      ],
      D = 1.7
    for (const d of [-D, D])
      for (let i = 0; i < 7; i++)
        metal.rod(P(s + d, ...hex[i]), P(s + d, ...hex[i + 1]), 0.34, i === 3 ? rust : pale)
    hex.forEach((h, i) => metal.rod(P(s - D, ...h), P(s + D, ...h), 0.24, dark))
    for (let i = 0; i < 7; i++) {
      const n = i === 3 ? 6 : 3
      for (let k = 0; k < n; k++) {
        const at = (t) => [lerp(hex[i][0], hex[i + 1][0], t), lerp(hex[i][1], hex[i + 1][1], t)]
        metal.rod(
          P(s + (k & 1 ? D : -D), ...at(k / n)),
          P(s + (k & 1 ? -D : D), ...at((k + 1) / n)),
          0.13,
          dark
        )
      }
    }
    // Lamp bars face the driver; two amber marks frame the width of the road.
    for (let k = -2; k <= 2; k++)
      lamp(P(s - D - 0.4, k * 4.9 - 1.7, top + 1.9), P(s - D - 0.4, k * 4.9 + 1.7, top + 1.9), 0.17, CYAN, 4)
    for (const o of [-1, 1]) {
      lamp(P(s - D - 0.4, o * 18.75, 3), P(s - D - 0.4, o * 18.95, 7), 0.16, AMBER, 5)
      anchors.push([s, o, top])
    }
  }
  function hoop(s) {
    const R = 18.6,
      h = 3.2,
      K = 20,
      at = (i, r, d) => {
        const a = (i / K) * TAU
        return P(s + d, Math.sin(a) * r, h + Math.cos(a) * r)
      }
    const pr = [
      [R, -1.1],
      [R + 1.5, -1.1],
      [R + 1.5, -1.1],
      [R + 1.5, 1.1],
      [R + 1.5, 1.1],
      [R, 1.1],
      [R, 1.1],
      [R, -1.1],
    ]
    metal.sheet(
      K + 1,
      8,
      (i, j) => [...at(i % K, ...pr[j]), j * 0.4, i * 1.4],
      (p, n, i) => (i % 5 === 0 ? lit(n, 0.9, [1.1, 0.42, 0.16]) : lit(n, 0.62)),
      {
        toward: (p, i) => {
          const c = at(i, R + 0.7, 0)
          return [p[0] * 2 - c[0], p[1] * 2 - c[1], p[2] * 2 - c[2]]
        },
      }
    )
    for (let i = 0; i < K; i++)
      if (i % 5 !== 0 && i % 5 !== 4)
        lamp(at(i, R - 0.12, -1), at(i + 1, R - 0.12, -1), 0.13, CYAN, i % 2 ? 3.6 : 0)
  }
  for (const [s, kind, top] of GATES) kind === 'hoop' ? hoop(s) : portal(s, top)

  // Rock ----------------------------------------------------------------------
  // Lumpy body. bumps = craters as [x,y,z,angular radius,depth]. Hard terminator, warm planet-shine on the dark side.
  const ball = (
    at,
    r,
    seed,
    rough,
    U,
    V,
    { pits = [], tint = [1.05, 0.86, 0.76], spin = 0, grain = 0 } = {}
  ) => {
    const ax = Math.max(...r),
      frost = new Float32Array((U + 1) * (V + 1))
    rock.sheet(
      U + 1,
      V + 1,
      (i, j) => {
        const t = (i / U) * PI,
          f = ((j % V) / V) * TAU,
          q = [Math.sin(t) * Math.cos(f), Math.cos(t), Math.sin(t) * Math.sin(f)]
        let k =
            1 +
            rough *
              (fbm(q[0] * 1.7 + seed, q[1] * 1.7 + q[2] * 2.3 + seed) * 1.2 +
                0.3 * fbm(q[0] * 5 + q[2] * 3, q[1] * 5 + seed)) +
            (grain &&
              grain *
                (fbm(q[0] * 13 + q[1] * 5, q[2] * 13 + seed) -
                  Math.abs(fbm(q[2] * 7 + q[0] * 4, q[1] * 8 + seed * 2)) * 2)),
          bright = 0
        for (const [x, y, z, w, dep] of pits) {
          const e = Math.acos(clamp(q[0] * x + q[1] * y + q[2] * z, -1, 1)) / w
          if (e < 2) {
            k += dep * (e < 1 ? e * e - 1 + 0.22 * smooth(0.65, 1, e) : 0.22 * Math.exp(-(e - 1) * 5))
            bright = Math.max(bright, smooth(0.55, 1, e) * smooth(1.6, 1, e))
          }
        }
        frost[i * (V + 1) + j] = bright
        const X = q[0] * r[0] * k,
          Y = q[1] * r[1] * k,
          Z = q[2] * r[2] * k,
          c = Math.cos(spin),
          s = Math.sin(spin)
        return [
          at[0] + X * c - Z * s,
          at[1] + Y,
          at[2] + X * s + Z * c,
          (j / V) * Math.max(1, Math.round(ax * 0.33)),
          (i / U) * ax * 0.17,
        ]
      },
      (p, n, i, j) => {
        const c = lit(n, 1, tint),
          e = 1 + frost[i * (V + 1) + j] * 0.9
        return [c[0] * e, c[1] * e, c[2] * e * 1.05]
      },
      { wrap: true, toward: (p) => [p[0] * 2 - at[0], p[1] * 2 - at[1], p[2] * 2 - at[2]] }
    )
  }
  // Amalthea: the reddest thing in the solar system, two huge craters and bright scarps between them.
  ball([AMALTHEA.x, AMALTHEA.y, AMALTHEA.z], AMALTHEA.r, 3.3, 0.2, 52, 68, {
    tint: [0.88, 0.47, 0.33],
    grain: 0.035,
    pits: [
      [...unit([-0.9, 0.35, 0.25]), 0.42, 0.2],
      [...unit([0.75, 0.5, -0.4]), 0.38, 0.18],
      [...unit([-0.75, 0.1, -0.65]), 0.24, 0.1],
      [...unit([-0.5, 0.8, -0.2]), 0.2, 0.09],
      [...unit([0.2, 0.9, 0.4]), 0.27, 0.12],
      [...unit([-0.7, -0.1, 0.75]), 0.17, 0.08],
      [...unit([0.9, -0.1, 0.4]), 0.22, 0.1],
      [...unit([0.5, 0.2, 0.85]), 0.2, 0.09],
      [...unit([-0.95, -0.25, -0.1]), 0.13, 0.06],
      [...unit([0.1, 0.5, -0.88]), 0.2, 0.08],
      [...unit([-0.6, 0.5, 0.62]), 0.11, 0.05],
      [...unit([0.98, 0.2, -0.05]), 0.12, 0.05],
    ],
  })
  // The drilled moonlet: a skin swept along the track that turns inside out at both mouths.
  {
    const [a, b] = BORED,
      U = 26,
      V = 40,
      lamps = [0.14, 0.38, 0.62, 0.86].map((t) => lerp(a, b, t))
    rock.sheet(
      U * 2 + 1,
      V + 1,
      (i, j) => {
        const outer = i <= U,
          t = outer ? (i / U) * 2 - 1 : 1 - ((i - U) / U) * 2,
          e = Math.sin((t * PI) / 2),
          f = ((j % V) / V) * TAU,
          c = Math.cos(f),
          s = Math.sin(f)
        const wob = fbm(c * 1.6 + t * 1.4 + 9, s * 1.6 + t * 0.9) * 0.5 + fbm(c * 4 + t * 4, s * 4) * 0.16,
          grain = noise(f * 4, t * 14) * 0.7 + noise(f * 9, t * 31) * 0.35
        const thick = outer
          ? Math.sqrt(Math.max(0, 1 - e * e)) * (34 + 20 * wob) + Math.max(0, 1 - e * e) ** 0.25 * 4
          : 0
        const rx = 19.5 + grain * (outer ? 0.4 : 1) + thick * 1.05,
          ry = (s > 0 ? 21 : 10) + grain * (outer ? 0.4 : 1) + thick * (s > 0 ? 0.95 : 0.8)
        const at = lerp(a, b, e * 0.5 + 0.5)
        return [...P(at, c * rx, 2 + s * ry), (j / V) * (outer ? 16 : 8), t * 3.4, outer ? 1 : 0, at]
      },
      (p, n) => {
        if (p[5]) return lit(n, 1, [1.1, 0.8, 0.66])
        let g = 0.05
        for (const l of lamps) g += 1.5 * Math.exp(-(((p[6] - l) / 6) ** 2))
        const m = Math.min(p[6] - a, b - p[6]),
          k = lit(n, 0.5 * smooth(16, 0, m), [1.1, 0.8, 0.66])
        return [g * 0.75 + k[0], g * 0.95 + k[1], g * 1.1 + k[2]]
      },
      { wrap: true, toward: (p, i) => (i <= U ? [p[0], p[1] * 3, p[2]] : P(p[6], 0, 2)) }
    )
    for (const s of lamps)
      for (let i = 0; i < 20; i++) {
        const f = (i / 20) * TAU,
          g = ((i + 1) / 20) * TAU,
          q = (f, r) => P(s, Math.cos(f) * (19.5 - r), 2 + Math.sin(f) * ((Math.sin(f) > 0 ? 21 : 10) - r))
        metal.rod(q(f, 0.9), q(g, 0.9), 0.42, dark)
        if (i % 4 !== 3) lamp(q(f, 1.4), q(g, 1.4), 0.15, i < 10 ? CYAN : AMBER, i % 2 ? 3.4 : 0)
      }
  }
  // Tethered boulders: guy lines run from the portals to captured rocks.
  const taken = [[AMALTHEA.x, AMALTHEA.z, 125]],
    free = (x, z, r) =>
      course.project(x, z).d > r + 21 && taken.every((t) => Math.hypot(t[0] - x, t[1] - z) > t[2] * 0.75 + r)
  const pits = () =>
    Array.from({ length: 5 }, () => [
      ...unit([rnd() - 0.5, rnd() - 0.5, rnd() - 0.5]),
      0.2 + rnd() * 0.35,
      0.06 + rnd() * 0.1,
    ])
  for (const [s, o, top] of anchors) {
    const r = 5 + rnd() * 5,
      far = 42 + rnd() * 24,
      h = top * 0.8 + rnd() * 16 - 6,
      c = P(s + rnd() * 16 - 8, o * far, h)
    if (rnd() < 0.3 || !free(c[0], c[2], r + 3)) continue
    taken.push([c[0], c[2], r])
    ball(c, [r * 1.25, r * 0.9, r], rnd() * 90, 0.34, 12, 16, { pits: pits(), spin: rnd() * 6 })
    const a = P(s, o * 19, top * 0.55),
      b = P(s, o * 13.8, top + 2.6),
      d = unit([a[0] - c[0], a[1] - c[1], a[2] - c[2]]),
      e = [0, 1, 2].map((q) => c[q] + d[q] * r * 0.95),
      f = [0, 1, 2].map((q) => c[q] + d[q] * r * 1.22)
    metal.rod(e, f, 0.9, rust, { k: 6 })
    metal.rod(a, f, 0.09, pale)
    metal.rod(b, f, 0.09, pale)
    lamp(f, [f[0], f[1] + 1, f[2]], 0.2, RED, 6)
  }
  for (let k = 0, n = 0; k < 900 && n < 130; k++) {
    // loose rubble, denser near the ring plane
    const s = rnd() * L,
      o = (rnd() < 0.5 ? -1 : 1) * (23 + rnd() ** 1.7 * 115),
      r = 0.35 + rnd() ** 4 * 5.5,
      p = P(s, o, (rnd() + rnd() - 1) * 34 - 3)
    if (!free(p[0], p[2], r)) continue
    n++
    ball(
      p,
      [r * (1 + rnd() * 0.5), r * (0.7 + rnd() * 0.3), r],
      rnd() * 90,
      0.42,
      r > 2 ? 8 : 5,
      r > 2 ? 10 : 6,
      { spin: rnd() * 6 }
    )
  }

  const group = new T.Group()
  group.add(...ringSky(time))
  metal.build(
    group,
    painted(
      'steel',
      { map: plate() },
      {},
      '',
      'diffuseColor.rgb=mix(diffuseColor.rgb*vColor.rgb,vColor.rgb,vColor.a);'
    ),
    'metal'
  )
  rock.build(
    group,
    painted(
      'rock',
      { map: surface(6, 'ground') },
      {},
      '',
      'diffuseColor.rgb=mix(vec3(dot(diffuseColor.rgb,vec3(.35,.5,.15))),diffuseColor.rgb,.62)*vColor.rgb*.82;'
    ),
    'rock'
  )
  group.add(
    halos(glows),
    motes(900, [150, 60, 150], time, {
      drift: [1.6, 0.1, 2.2],
      size: 0.06,
      color: [1.25, 0.8, 0.55],
      sun: STAR,
    })
  )
  return group
}

export function bonusWorld(scene, course) {
  const start = performance.now(),
    time = { value: 0 },
    { fog, near, far } = course.data
  if (scene.fog && fog !== undefined) {
    scene.fog.color.set(fog)
    scene.fog.near = near
    scene.fog.far = far
  }
  const group = (course.id === 5 ? lavaTube : ringRun)(course, time)
  scene.add(group)
  const info = { triangles: 0, calls: 0, ms: 0 }
  group.traverse((o) => {
    if (o.geometry) {
      info.calls++
      info.triangles += o.isPoints ? 0 : o.geometry.index.count / 3
    }
  })
  info.ms = Math.round(performance.now() - start)
  const tick = (t) => {
    time.value = t
  }
  tick.info = info
  tick.dispose = () => {
    scene.remove(group)
    group.traverse((o) => {
      o.geometry?.dispose()
      if (o.material) {
        if (o.material.map?.name === '') o.material.map.dispose()
        o.material.uniforms?.uMap?.value.dispose()
        o.material.dispose()
      }
    })
  }
  return tick
}
