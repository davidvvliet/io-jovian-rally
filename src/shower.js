// Callisto, the second rim. Static rock and dust on the surface,
// instanced boulders and a single batch of airborne dust and meteors.
// Race time drives the whole effect, including pause and replay.
import * as T from 'three'
import { Batch, random, clamp, TAU } from './mesh.js'
import { wedge } from './meteor.js'
const motion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')
function lip(c, state, u) {
  const b = new Batch(),
    { x, half, run, slope } = wedge
  const point = (i, d, h = 0.08) => {
    const p = c.at(state.lip + d, x + i)
    return [p.x, p.y + h + Math.max(0, d + run) * slope, p.z]
  }
  const rand = random(531)
  // The surface is a buckled, split slab. Its fresh, incandescent seams
  // continue across the shoulder to the white edge of the impact pit.
  const rows = []
  for (let j = 0; j <= 8; j++) {
    const row = []
    for (let i = 0; i <= 6; i++) {
      const side = i === 0 || i === 6,
        edge = j === 0 || j === 8
      const u = half * (i / 3 - 1) + (side ? (i === 0 ? -1 : 1) * rand() * 0.42 : (rand() - 0.5) * 0.48)
      const d = run * (j / 8 - 1) + (edge ? (j === 0 ? -1 : 1) * rand() * 0.34 : (rand() - 0.5) * 0.58)
      row.push([u, d])
    }
    rows.push(row)
  }
  const stone = [0x48445b, 0x3f4353, 0x4e4b5c, 0x545367, 0x555066, 0x5e5866]
  for (let j = 0; j < 8; j++)
    for (let i = 0; i < 6; i++) {
      const pts = [rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j + 1][i]]
      const mx = pts.reduce((a, v) => a + v[0], 0) / 4,
        md = pts.reduce((a, v) => a + v[1], 0) / 4
      const edge = i === 0 || i === 5
      const h = 0.044 + rand() * 0.03,
        r = edge ? 0.91 : 0.966
      b.face(0x251e30, ...pts.map(([u, d]) => point(u, d, 0.016)))
      const rim = pts.map(([u, d]) => point(mx + (u - mx) * r, md + (d - md) * r, h))
      b.face(stone[Math.floor(rand() * stone.length)], ...rim)
      for (let l = 0; l < 4; l++) {
        const n = (l + 1) % 4
        const hot = (i === 0 && l === 3) || (i === 5 && l === 1) || (j === 6 && l === 0) || rand() < 0.04
        b.face(
          hot ? (edge ? 0xfff2aa : 0xffbc48) : 0x272236,
          rim[l],
          rim[n],
          point(...pts[n], 0.016),
          point(...pts[l], 0.016)
        )
        b.face(
          0x614752,
          point(...pts[l], 0.016),
          point(...pts[n], 0.016),
          point(...pts[n], -1.5),
          point(...pts[l], -1.5)
        )
      }
    }
  // The inner rim rises under the broken road. One fan of heaved strata
  // runs from the playable lip to the radial ejecta, following the bend.
  // Bottoms stay buried. No walls or raised fragments in the driving lane.
  const pit = c.at(669, 19),
    strata = [0x615966, 0x837577, 0x95877e, 0x726773, 0x534d5c]
  function split(i, d, h) {
    const q = c.at(state.lip + d, x + i)
    return [q.x, q.y - 0.32 + h, q.z]
  }
  const rim = [],
    base = []
  for (let i = 0; i < 13; i++) {
    const f = i / 12,
      side = half - 0.3 + f * 10.3
    const lip = [],
      floor = []
    for (let j = 0; j < 10; j++) {
      const a = j / 9,
        d = -run * (1 - a) + f * (3.7 + 3.6 * a) + rand() * 0.6
      const offset = side + rand() * 0.6
      const p = split(offset, d, 0),
        dist = Math.hypot(p[0] - pit.x, p[2] - pit.z)
      const h =
        (0.19 + run * slope * a) * (1 - f * 0.5) +
        1.85 * Math.exp(-(((dist - 4.8) / 3.4) ** 2)) +
        (rand() - 0.3) * f * 0.96
      lip.push([p[0], p[1] + h, p[2]])
      floor.push([p[0], p[1] - 0.48, p[2]])
    }
    rim.push(lip)
    base.push(floor)
  }
  for (let i = 1; i < rim.length; i++) {
    const l = rim[i - 1],
      r = rim[i]
    for (let j = 1; j < l.length; j++) {
      const col = strata[Math.floor(rand() * strata.length)]
      b.face(col, l[j - 1], r[j - 1], l[j], null, true)
      b.face(strata[Math.floor(rand() * strata.length)], l[j], r[j - 1], r[j], null, true)
      if (i === 1) b.face(0x443346, l[j - 1], l[j], base[0][j], base[0][j - 1])
    }
    for (const j of [0, l.length - 1]) {
      const a = l[j],
        z = r[j],
        low = (v) => [v[0], v[1] - 0.14, v[2]]
      b.face(0xffdda3, a, z, low(z), low(a))
      b.face(0x41374b, low(a), low(z), base[i][j], base[i - 1][j])
    }
  }
  // Follow two exposed layers through the broken shoulder all the way
  // back to the source. The narrower seam marks the crest of the launch.
  // Each molten edge has two sloped faces. Sample the adjoining slabs
  // rather than offsetting in world Z, which buries the seam on a bend.
  const inset = (p, q, w, h) => [
    p[0] + (q[0] - p[0]) * w,
    p[1] + (q[1] - p[1]) * w + h,
    p[2] + (q[2] - p[2]) * w,
  ]
  for (const j of [3, 7])
    for (let i = 1; i < rim.length; i++) {
      const l = rim[i - 1],
        r = rim[i],
        a = l[j],
        z = r[j]
      for (const side of [-1, 1]) {
        const q = side < 0 ? r[j - 1] : l[j + 1],
          w = (j === 3 ? 0.2 : 0.135) + 0.055 * Math.sin(i * 7.61 + j)
        const band = (col, d, h) =>
          b.face(col, inset(a, q, 0, h), inset(z, q, 0, h), inset(z, q, d, h), inset(a, q, d, h))
        band(0xff7225, w, 0.045)
        band(0xffe69a, w * 0.38, 0.054)
      }
    }
  for (let j = 0; j < 140; j++) {
    const i = Math.floor(1 + rand() * 11),
      row = Math.floor(rand() * 10),
      p = rim[i][row]
    const r = 0.15 + rand() * (0.35 + i * 0.07)
    b.rock(
      row === 3 || row === 7 ? 0x98564a : strata[j % 5],
      [p[0] + rand() - 0.5, p[1] - 0.24, p[2] + rand() - 0.5],
      [r * 1.6, r * 0.56, r],
      [rand() * 0.4, rand() * 0.8, rand() * 0.72]
    )
  }
  for (const a of [-26, -21, -16, -8, -4]) {
    for (const sign of [-1, 1]) {
      const e = sign * (a < -10 ? 1.16 : 1.86)
      for (const [h, off, col] of [
        [0.095, 0, 0xc57838],
        [0.1, 0.47, 0xffedb4],
      ]) {
        b.face(
          col,
          point(e, a, h),
          point(0, a + 1.25, h),
          point(0, a + 2.1 - off, h),
          point(e, a + 0.85 - off, h)
        )
      }
    }
  }
  return b.finish(
    null,
    new T.ShaderMaterial({
      vertexColors: true,
      side: T.DoubleSide,
      uniforms: u,
      vertexShader: `varying vec3 col;uniform float age;
    void main(){
      float k=(1.-smoothstep(.45,5.,age))*smoothstep(.67,.97,color.r);
      col=mix(color,vec3(1.,.9,.58),k*.68);
      // Fresh orange fractures cool a little more slowly than the crest.
      float edge=smoothstep(.88,.99,color.r)*(1.-smoothstep(.22,.35,color.g));
      col=mix(col,vec3(1.,.31,.043),edge*(1.-smoothstep(2.,11.,age)));
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
      fragmentShader: `varying vec3 col;void main(){gl_FragColor=vec4(col,1.);
      #include <colorspace_fragment>
    }`,
    })
  )
}
// Height of the ground over the whole course, for dust that thins out before it touches anything
function reliefMap(c) {
  const N = 128
  let a = 1e9,
    b = 1e9,
    d = -1e9,
    e = -1e9
  for (const n of c.nodes) {
    a = Math.min(a, n.x)
    b = Math.min(b, n.z)
    d = Math.max(d, n.x)
    e = Math.max(e, n.z)
  }
  const span = Math.max(d - a, e - b) + 80,
    at = new T.Vector3(a - 40, b - 40, span),
    h = new Uint16Array(N * N)
  for (let i = 0; i < N * N; i++)
    h[i] = T.DataUtils.toHalfFloat(
      c.ground(at.x + (((i % N) + 0.5) * span) / N, at.y + ((((i / N) | 0) + 0.5) * span) / N)
    )
  const m = new T.DataTexture(h, N, N, T.RedFormat, T.HalfFloatType)
  m.minFilter = m.magFilter = T.LinearFilter
  m.needsUpdate = true
  return [m, at]
}
// Bake one irregular dust cloud and its sun-facing relief into a small map.
// Every particle turns a different patch of the edge into the light.
function dustMap() {
  const size = 128,
    px = new Uint8Array(4 * size * size),
    rand = random(720)
  const noise = new Float32Array(size * size)
  for (let n = 4; n <= 64; n *= 2) {
    const grid = Float32Array.from({ length: n * n }, () => rand() - 0.5)
    const at = (x, y) => grid[(x % n) + (y % n) * n]
    for (let j = 0; j < size; j++)
      for (let i = 0; i < size; i++) {
        const x = (i * n) / size,
          y = (j * n) / size,
          u = x | 0,
          v = y | 0
        let a = x - u,
          b = y - v
        a = a * a * (3 - 2 * a)
        b = b * b * (3 - 2 * b)
        noise[i + j * size] +=
          ((1 - b) * ((1 - a) * at(u, v) + a * at(u + 1, v)) +
            b * ((1 - a) * at(u, v + 1) + a * at(u + 1, v + 1))) *
          Math.pow(4 / n, 0.76)
      }
  }
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const k = i + j * size,
        x = (2 * i) / size - 1,
        y = (2 * j) / size - 1
      const d = 1 - Math.hypot(x, y)
      const relief = noise[k] - noise[((i + 2) % size) + size * ((j + 3) % size)]
      const opacity = clamp((d - 0.08 + noise[k] * 0.32) * 2.1) * clamp(d * 7)
      px[k * 4] = Math.round(255 * clamp(0.47 + relief * 1.2 + noise[k] * 0.37))
      px[k * 4 + 1] = Math.round(255 * clamp(0.5 + noise[k] * 0.6))
      px[k * 4 + 2] = 0
      px[k * 4 + 3] = Math.round(255 * opacity * opacity * (3 - 2 * opacity))
    }
  const m = new T.DataTexture(px, size, size)
  m.minFilter = T.LinearMipmapLinearFilter
  m.magFilter = T.LinearFilter
  m.generateMipmaps = true
  m.needsUpdate = true
  return m
}
const falls = [
  [115, 19, 0.89, 0.84],
  [126, -25, 1.3, 0.6],
  [168, 44, 2, 0.4],
  [242, 25, 4, 0.5],
  [363, -29, 7.6, 0.6],
  [532, -29, 12, 0.6],
  [698, -26, -1, 1.6],
  [669, 19, -1, 1.22],
  [881, 21, 20, 0.68],
  [979, -21, 23, 0.75],
  [1177, -18, 27, 0.86],
  [1274, 19, 30, 0.86],
  [1367, -19, 32, 0.74],
  [1456, 19, 34, 0.68],
]
function pits(c, u) {
  const b = new Batch(),
    rand = random(906),
    times = []
  for (const [s, side, t, f] of falls) {
    const p = c.at(s, side),
      N = 38,
      r = Math.min(8.85, 0.47 * (c.project(p.x, p.z).d - 9), 7 * f)
    if (r < 2) continue
    const rays = Array.from({ length: N }, (_, i) => {
      const a = (TAU * (i + rand() * 0.35)) / N
      return [Math.cos(a), Math.sin(a), 0.87 + 0.19 * rand(), 0.72 + 0.48 * rand()]
    })
    // Rubble on the outer flank. Keep fragments below the collision rail on
    // the road side. These use the same rise clock as their parent pit.
    const stone = [0x72636c, 0x8a807a, 0x3f3441, 0x5a515d, 0xbf9680]
    for (let i = 0; i < (t < 0 ? 84 : 24); i++) {
      const a = rand() * TAU,
        d = (0.8 + rand() * 0.4) * r,
        x = p.x + Math.sin(a) * d,
        z = p.z + Math.cos(a) * d
      const k = (0.056 + 0.13 * rand()) * r,
        y = c.ground(x, z) + r * (1.2 - d / r) * 0.68
      b.rock(stone[i % 5], [x, y, z], [k * 1.6, k, k * 1.35], [rand(), a, rand()])
    }
    let last = null
    for (const [d, h, col] of [
      [0, 0.09, 0xfff8d1],
      [0.4, 0.12, 0xffe195],
      [0.56, 0.34, 0xffc673],
      [0.71, 0.47, 0xfff8e8],
      [0.78, 0.5, 0xe5bcc0],
      [0.83, 0.39, 0x655769],
      [0.86, 0.355, 0xffdc95],
      [0.91, 0.31, 0x8c7480],
      [1.25, 0.02, 0x494053],
      [1.47, -0.16, 0x282238],
    ]) {
      const row = rays.map(([a, z, g, l]) => {
        const X = p.x + r * a * d * g,
          Z = p.z + r * z * d * g
        return [X, c.ground(X, Z) + 0.14 + r * h * l, Z]
      })
      if (last)
        for (let i = 0; i < N; i++) {
          const j = (i + 1) % N
          const shade = d < 0.8 ? col : [0x4e4150, 0x706271, 0x89736e, 0x685461, 0x4b424e][(i * 3) % 5]
          b.face(shade, last[i], last[j], row[j])
          b.face(d < 0.8 ? col : 0x574b56, last[i], row[j], row[i])
        }
      last = row
    }
    while (times.length < b.xyz.length / 3) times.push(t)
  }
  const m = new T.ShaderMaterial({
    uniforms: u,
    side: T.DoubleSide,
    vertexColors: true,
    vertexShader: `attribute float onset;uniform float t,age;varying vec3 col;
      void main(){float a=onset<0.?age:t-onset;float cooling=smoothstep(.4,6.,a);col=mix(color,vec3(.18,.092,.073)*color,cooling*smoothstep(.54,1.,color.r));
        vec3 p=position;p.y-=8.*(1.-smoothstep(.0,.38,a));
        gl_Position=a<0.?vec4(2.,2.,2.,1.):projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
    fragmentShader: `varying vec3 col;void main(){gl_FragColor=vec4(col,1.);
      #include <colorspace_fragment>
    }`,
  })
  const o = b.finish(null, m)
  o.geometry.setAttribute('onset', new T.Float32BufferAttribute(times, 1))
  return o
}
// One instanced draw for the two big falls and their satellites. The
// matching trails below use the same birth time and ballistic path.
function boulders(list, u) {
  const rock = new T.IcosahedronGeometry(1, 0),
    geo = new T.InstancedBufferGeometry()
  geo.setAttribute('position', rock.attributes.position)
  for (const [i, key] of ['origin', 'velocity', 'life', 'axis'].entries())
    geo.setAttribute(key, new T.InstancedBufferAttribute(new Float32Array(list.flatMap((q) => q[i])), 3))
  geo.instanceCount = list.length
  const mat = new T.ShaderMaterial({
    uniforms: u,
    vertexShader: `attribute vec3 origin,velocity,life,axis;
    uniform float t,age,lean,calm;
    varying vec3 at,body; varying float glow;
    void main(){
      float r=life.z,d=(life.x<0.?age:t-life.x)-r*.24;
      float a=smoothstep(0.,.26,d)*(1.-smoothstep(2.,5.5,d))*(1.-smoothstep(14.,29.,length(velocity.xz)*d));
      if(a<=0.||r<lean*.7){gl_Position=vec4(2.,2.,2.,1.);return;}
      vec3 center=origin+velocity*d;center.y-=2.7*d*d;
      float theta=7.*r+(1.-.85*calm)*d*(4.+6.*r);
      vec3 n=normalize(axis);
      body=position*vec3(.85+axis.x*.3,.54+.23*r,1.1+.38*axis.y);
      body*=1.+.22*sin(dot(position,axis)*7.7+5.*r);
      vec3 p=body*cos(theta)+cross(n,body)*sin(theta)+n*dot(n,body)*(1.-cos(theta));
      at=center+p*a*life.y*(.23+.57*r*r);
      glow=1.-smoothstep(.2,1.65,d);
      vec4 v=modelViewMatrix*vec4(at,1.);
      gl_Position=v.z>-4.?vec4(2.,2.,2.,1.):projectionMatrix*v;
    }`,
    fragmentShader: `varying vec3 at,body;varying float glow;
    void main(){
      vec3 n=normalize(cross(dFdx(at),dFdy(at)));
      float sun=max(0.,dot(n,normalize(vec3(.8,.62,-.38))));
      vec3 color=mix(vec3(.15,.12,.17),vec3(.82,.74,.63),sun);
      float rim=1.-max(0.,dot(n,normalize(cameraPosition-at)));
      color+=glow*vec3(1.,.77,.38)*(.07+rim*rim+.52*smoothstep(.56,.61,body.y));
      gl_FragColor=vec4(color,1.);
    }`,
  })
  const m = new T.Mesh(geo, mat)
  m.frustumCulled = false
  return m
}
function shower(c, u) {
  const rocks = [],
    axis = random(3819)
  const rand = random(7401),
    xyz = [],
    attrs = [],
    vel = [],
    uv = [],
    ix = []
  function card(p, v, when, scale, type) {
    if (type === 3)
      rocks.push([[p.x, p.y, p.z], v, [when, scale, rand0], [axis() - 0.5, axis() - 0.5, axis() - 0.5]])
    const i = xyz.length / 3
    for (const [x, y] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      xyz.push(p.x, p.y, p.z)
      vel.push(...v)
      attrs.push(when, scale, type, rand0)
      uv.push(x, y)
    }
    ix.push(i, i + 1, i + 2, i, i + 2, i + 3)
  }
  let rand0 = 0
  // All impacts are beside the circuit. The largest tracks the driver's
  // arrival, so the rim is already lifted before even a boosted kart arrives.
  for (const [s, side, when, f] of falls) {
    const hero = when === -1
    const p = c.at(s, side)
    const v = hero ? [115, 78, -16] : [-114, 92, -16]
    for (let i = 0; i < 4; i++) {
      const q = i === 0 ? p : c.at(s + rand() * 42 - 21, side * (1.15 + rand()))
      card(q, v, when, f * (i === 0 ? 1 : 0.15 + rand() * 0.3), 0)
      rand0 = rand()
    }
    card(p, [0, 0, 0], when, f, 1)
    if (hero) {
      // Narrow ejecta jets, split in the direction of travel. The long
      // secondary plume towers 160 m above the old crater plain.
      for (let i = 0; i < 16; i++) {
        const a = rand() * TAU,
          r = rand() * 23
        rand0 = rand()
        card(p, [r * Math.cos(a), 55 + rand() * 90, r * Math.sin(a)], when, f * (0.58 + rand() * 0.68), 4)
      }
      for (let i = 0; i < 110; i++) {
        const a = (TAU * i) / 110
        rand0 = rand()
        card(p, [Math.cos(a), 0, Math.sin(a)], when, 1.5 + rand() * 3.8, 5)
      }
    }
    // Sunlit dust remains over every crater after the ballistic fragments fall.
    for (let i = 0; i < 11; i++) {
      rand0 = rand()
      card(p, [rand() * 8 - 4, 6 + rand() * 21, rand() * 8 - 4], when, f * (0.58 + rand() * 0.77), 6)
    }
    for (let j = 0; j < 66; j++) {
      const a = rand() * TAU,
        r = (4 + rand() * 8) * f,
        h = (7 + rand() * 24) * f
      card(p, [r * Math.cos(a), h, r * Math.sin(a)], when, f * (0.3 + rand()), j < 22 ? 2 : 3)
      rand0 = rand()
    }
  }
  const g = new T.BufferGeometry()
  for (const [n, a, k] of [
    ['position', xyz, 3],
    ['info', attrs, 4],
    ['velocity', vel, 3],
    ['uv', uv, 2],
  ])
    g.setAttribute(n, new T.Float32BufferAttribute(a, k))
  g.setIndex(ix)
  const m = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
    uniforms: u,
    vertexShader: `attribute vec4 info;attribute vec3 velocity;
    uniform float t,age,calm,lean;
    varying vec2 q;varying vec4 h;varying vec3 place;
    void main(){
      q=uv;
      float a=info.x<0.?age:t-info.x,k=info.z,r=info.w,s=info.y,opacity=1.;
      vec3 center=position;
      vec2 xy=uv;
      if(k<.5){
        float b=a+(s<.4?.22-r*.55:0.);
        opacity=smoothstep(-1.5,-1.,b)*(1.-smoothstep(.0,.39,b));
        center+=velocity*max(0.,-b);
        float l=(uv.y+1.)*.5;
        center+=velocity*l*(.53+.18*r);
        vec2 dir=normalize((mat3(viewMatrix)*velocity).xy);
        xy=vec2(dir.y,-dir.x)*uv.x*s*(7.-5.*l);
      }else if(k<1.5){
        opacity=smoothstep(-.15,.02,a)*(1.-smoothstep(.02,.98,a))*(1.-.7*calm);
        xy*=s*(32.+21.*a);
      }else if(k>5.5){
        opacity=.47*smoothstep(.2,1.2,a);
        center+=velocity*min(1.,a*.48);
        xy*=s*(3.6+5.6*r)*vec2(1.5,.85);
      }else if(k>4.5){
        float b=max(a,0.);
        center+=velocity*(3.+81.*b*(1.-.2*b));
        center.y+=1.8+sin(r*10.)*.8;
        xy*=s*vec2(1.5+2.*b,.7+.45*b);
        opacity=.63*smoothstep(.0,.18,a)*(1.-smoothstep(.65,1.25,a));
      }else if(k>3.5){
        float b=max(0.,a-r*.085);
        float z=(uv.y+1.)*.5;
        float travel=min(1.36,b)*z;
        center+=velocity*travel;
        center.xz+=velocity.xz*travel*travel*.33;
        center.y-=13.*travel*travel;
        xy=vec2(uv.x*(.7+z*3.8)*s,0.);
        opacity=smoothstep(.0,.16,b)*(1.-smoothstep(.58,2.6,b));
      }else{
        float b=a-r*.24;
        float d=k<2.5?b*.84:b;
        opacity=smoothstep(0.,.28,b)*(1.-smoothstep(2.,5.5,b));
        if(k>2.5&&r<lean*.7)opacity=0.;
        center+=velocity*d;
        opacity*=1.-smoothstep(14.,29.,length(velocity.xz)*d);
        center.y-=2.7*d*d;
        if(k<2.5)xy*=s*(4.+5.4*d);
        else{
          float travel=min(.14,d)*(.5+.5*uv.y);
          vec3 dir=velocity-vec3(0.,5.4*d,0.);
          center-=dir*travel;
          vec2 v=(mat3(viewMatrix)*dir).xy;
          xy=vec2(v.y,-v.x)/max(.01,length(v))*uv.x*s*(.32+.4*r+.42*uv.y);
          opacity*=.54*(1.-smoothstep(.4,2.,d));
        }
      }
      h=vec4(k,opacity,r,a);
      vec4 v=modelViewMatrix*vec4(center,1.);
      v.xy+=xy;
      if(k>4.5)h.y*=smoothstep(5.,23.,-v.z);
      place=v.xyz*mat3(viewMatrix)+cameraPosition;
      gl_Position=opacity<=0.||v.z>-4.?vec4(2.,2.,2.,1.):projectionMatrix*v;
    }`,
    fragmentShader: `uniform sampler2D dust,relief;uniform vec3 reliefAt;varying vec2 q;varying vec4 h;varying vec3 place;
    void main(){
      float r=length(q),k=h.x,fade=h.y;
      float a=h.z*6.28;
      vec2 rot=mat2(cos(a),sin(a),-sin(a),cos(a))*q;
      vec3 col=vec3(.73,.84,1.);
      if(k<.5){
        float x=abs(q.x),y=clamp(.5+.5*q.y,0.,1.);
        // A rounded white leading edge with a wide, faint blue halo.
        // Both lobes reach zero inside all four edges of the billboard.
        float nose=max(.105-y,0.)*9.6;
        float d=x*x+nose*nose;
        float tail=pow(1.-y,1.32);
        float core=exp(-d*13.)*tail;
        float halo=exp(-d*3.8)*tail;
        fade*=min(1.,(core*1.14+halo*.53)*(1.-smoothstep(.66,.99,d)));
        col=mix(col,vec3(1.,1.,.98),min(1.,core*1.55));
      }else if(k<1.5){
        col=mix(col,vec3(1.,.99,.82),exp(-r*r*12.));
        fade*=1.-smoothstep(.12,1.,r);
        fade*=smoothstep(0.,9.,place.y-texture2D(relief,(place.xz-reliefAt.xy)/reliefAt.z).r);
      }else if(k>4.5||k<2.5){

        vec4 puff=texture2D(dust,rot*.5+.5);
        float sun=clamp(.30+.25*q.y-.35*q.x+.78*puff.r-.27*r,0.,1.);
        float hot=1.-smoothstep(.24,1.7,h.w);
        col=mix(vec3(.265,.245,.34),vec3(1.,.96,.86),sun);
        col+=vec3(.25,.18,.07)*hot*puff.g;
        fade*=puff.a*(k>4.5?.86:.72)*(1.-smoothstep(.78,1.,r));
        float lift=place.y-texture2D(relief,(place.xz-reliefAt.xy)/reliefAt.z).r;
        fade*=smoothstep(.1,k>5.5?6.:k>4.5?1.6:3.5,lift+.8*(puff.g-.5));
      }else if(k>3.5){
        float x=abs(q.x),y=clamp(.5+.5*q.y,0.,1.);
        fade*=pow(1.-y,.56)*exp(-x*x*2.2)*(1.-smoothstep(.68,1.,x));
        col=mix(vec3(1.,.98,.85),vec3(.96,.83,.7),smoothstep(.19,1.,h.w));
      }else{
        float core=1.-smoothstep(.04,.95,abs(q.x));
        fade*=core*(1.-smoothstep(-1.,1.,q.y));
        col=mix(vec3(.87,.81,.74),vec3(1.,.95,.71),1.-smoothstep(0.,.75,h.w));
      }
      gl_FragColor=vec4(col,fade);
    }`,
  })
  const obj = new T.Mesh(g, m)
  obj.frustumCulled = false
  return [obj, boulders(rocks, u)]
}
// Thin fans of pale ejecta across the tyre lines from the closest pits.
// Share the exact rows of the road mesh. The paint, pads and skids stay clear.
function deposits(c, u) {
  const xyz = [],
    st = [],
    ix = []
  for (const [s, side, t] of falls) {
    if (s < 800) continue
    const start = xyz.length / 3,
      sg = Math.sign(side)
    for (let i = Math.floor((s - 26) / c.size); i <= Math.ceil((s + 32) / c.size); i++) {
      const d = i * c.size
      for (let j = 0; j <= 8; j++) {
        const x = j * 0.25 - 1,
          p = c.at(d, x * c.road.half(d)),
          l = xyz.length / 3
        xyz.push(p.x, p.y + 0.024, p.z)
        st.push(x * sg, d - s, t)
        if (j && l >= start + 9) ix.push(l - 10, l - 1, l - 9, l - 1, l, l - 9)
      }
    }
  }
  const g = new T.BufferGeometry()
  g.setIndex(ix)
  g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
  g.setAttribute('sampleAt', new T.Float32BufferAttribute(st, 3))
  return new T.Mesh(
    g,
    new T.ShaderMaterial({
      transparent: true,
      uniforms: u,
      depthWrite: false,
      side: T.DoubleSide,
      forceSinglePass: true,
      vertexShader: `attribute vec3 sampleAt; varying vec3 q;uniform float t;
      void main(){
        q=vec3(sampleAt.xy,t-sampleAt.z);
        gl_Position=q.z<0.?vec4(2.,2.,2.,1.):projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
      fragmentShader: `uniform sampler2D dust;varying vec3 q;
      void main(){
        float f=1.-q.x,d=(q.y-f*5.)/(14.+5.*f);
        vec2 uv=vec2(f*.45,q.y*.038);
        vec4 a=texture2D(dust,fract(uv)),b=texture2D(dust,fract(uv*5.7));
        float streak=pow(.5+.5*sin(q.y*3.4/(.64+f)+2.*a.g),4.);
        float amount=(1.-smoothstep(.15,1.,abs(d+.46*(a.g-.5))))*(1.-smoothstep(.03,1.86,f));
        float tracks=smoothstep(.012,.048,abs(abs(q.x)-.30));
        float alpha=smoothstep(f*.21,.78+f*.21,q.z)*amount*(.27+.22*tracks)*clamp(.24*a.r+.73*b.g+.36*streak,.12,1.);
        gl_FragColor=vec4(vec3(.91,.84,.76),alpha);
      }`,
    })
  )
}
export class Shower {
  constructor(scene, c, state) {
    this.state = state
    this.scene = scene
    const [relief, reliefAt] = reliefMap(c)
    this.u = {
      dust: { value: dustMap() },
      relief: { value: relief },
      reliefAt: { value: reliefAt },
      t: { value: -1 },
      age: { value: -3 },
      calm: { value: 0 },
      lean: { value: 0 },
    }
    this.ramp = lip(c, state, this.u)
    ;[this.sky, this.chips] = shower(c, this.u)
    this.pits = pits(c, this.u)
    this.fans = deposits(c, this.u)
    scene.add(this.ramp, this.sky, this.pits, this.fans, this.chips)
    this.warm = 3
    this.draw(0)
  }
  draw(pixelHeight) {
    const { t, at, approach } = this.state,
      u = this.u,
      age = at !== null ? t - at : approach === null ? -3 : Math.min(-0.001, t - approach - 0.88)
    u.age.value = age
    u.t.value = t < 0 ? -4 : t
    u.calm.value = motion?.matches ? 1 : 0
    u.lean.value = this.scene.userData.lean || motion?.matches ? 1 : 0
    this.ramp.visible = age >= 0 || this.warm > 0
    this.ramp.position.y = -4.1 * (1 - clamp(age / 0.49)) ** 2
    // Compile while the countdown is running. Negative ages put
    // every vertex outside the clip volume, including the first streak.
    this.sky.visible = this.chips.visible = this.fans.visible = this.pits.visible = t >= 0 || this.warm > 0
    if (this.warm > 0) this.warm--
  }
  dispose() {
    this.u.dust.value.dispose()
    this.u.relief.value.dispose()
    for (const o of [this.ramp, this.sky, this.pits, this.fans, this.chips]) {
      this.scene.remove(o)
      o.geometry.dispose()
      o.material.dispose()
    }
  }
}
