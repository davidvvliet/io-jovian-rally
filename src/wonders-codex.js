// Isonoe, Arche and Kalyke. The course data stays separate for offline race checks.
import * as T from 'three'
import * as M from './moonkit.js'
import { phase } from './places-codex.js'
const {
  PI,
  Skin,
  TAU,
  bar,
  boulders,
  bulbs,
  cos,
  daylight,
  discs,
  dot,
  fbm,
  land,
  max,
  random,
  sin,
  smooth,
  star,
  stone,
  unit,
} = M

// One batch of soft points. The vents breathe steam that rises, spreads and thins out;
// the two jets at each ramp throw glowing grains on ballistic paths.
function spray(sources, time, rand) {
  const pos = [],
    flow = [],
    jet = []
  for (const [x, y, z, h, r, key] of sources) {
    const count = key ? 405 : h > 70 ? 72 : 50
    for (let i = 0; i < count; i++) {
      const a = rand() * TAU,
        spread = rand() ** 0.8,
        k = i % 4 === 0
      const d = r * spread * (key ? 1 : 0.68)
      pos.push(x + Math.sin(a) * d * 0.13, y, z + Math.cos(a) * d * 0.13)
      flow.push(d * Math.sin(a), d * Math.cos(a), h * (0.32 + 0.68 * rand()) * (1 - 0.36 * spread), rand())
      if (key)
        jet.push((k ? 0.086 : 0.71) * (0.5 + rand()) * Math.sqrt(h), key, k ? 1 : 0, rand() * 0.25 + 0.8)
      else jet.push(r * (0.17 + 0.1 * rand()), 0, 0, rand() * 0.25 + 0.8)
    }
  }
  const g = new T.BufferGeometry()
  for (const [k, arr, n] of [
    ['position', pos, 3],
    ['flow', flow, 4],
    ['jet', jet, 4],
  ])
    g.setAttribute(k, new T.Float32BufferAttribute(arr, n))
  const m = new T.ShaderMaterial({
    depthWrite: false,
    transparent: true,
    blending: T.AdditiveBlending,
    uniforms: {
      t: time,
      beat: { value: 0 },
      burst: { value: new T.Vector4(0, 0, 0, 2) },
      tall: { value: 720 },
      puff: { value: puffMap() },
    },
    vertexShader: `attribute vec4 flow,jet;
      uniform float t,beat;uniform vec4 burst;uniform float tall;varying vec4 ink;varying vec2 spin;
      void main(){
        float mark=min(1.,abs(jet.y)),turn_=flow.w*40.+t*.12;
        float force=smoothstep(.12,.24,beat*jet.y);
        float a=fract(t*jet.w*.72*sqrt(6./flow.z)+flow.w);
        float f=sin(position.x+t*1.57-3.5*a)*.22+.78;
        float high=mix(f,.05+.95*force,mark);
        vec3 p=position+vec3(flow.x*a,4.*a*(1.-a)*flow.z,flow.y*a)*high;
        if(jet.y==0.){                               // steam: fast out of the mouth, then slow, wide and drifting
          a=fract(t*jet.w*.22*sqrt(20./flow.z)+flow.w);
          float up=1.-(1.-a)*(1.-a),turn=flow.w*40.+a*5.;
          p=position+vec3(flow.x,0.,flow.y)*(.2+.75*a)+vec3(.20*a*a,up,.09*a*a)*flow.z+vec3(sin(turn),0.,cos(turn))*a*jet.x*.6;
        }
        float age=burst.w;
        if(jet.y==2.){
          float angle=flow.w*6.2831853;
          float radius=(.7+.3*jet.w)*(1.2+age*6.);
          p=burst.xyz+vec3(cos(angle)*radius,age*(flow.z-7.)-.32,sin(angle)*radius);
        }
        vec4 mvPosition=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*mvPosition;
        float sz=jet.x*590./max(3.,-mvPosition.z);
        gl_PointSize=clamp(sz,1.,mix(53.,36.,mark));
        if(jet.y==0.)gl_PointSize=min(.14*tall,sz*tall/720.*(1.+4.6*a));
        float alpha=(1.-smoothstep(.2,.94,a))*min(1.,sz)*smoothstep(2.,9.,-mvPosition.z);
        alpha*=mix(.115,.92,jet.z)*mix(1.,force,mark);
        if(jet.y==2.){
          gl_PointSize=min(20.,sz*.23);
          alpha=step(0.,age)*(1.-smoothstep(.25,.91,age))*.84;
        }
        ink=vec4(mix(vec3(.39,.84,1.),vec3(1.,.53,.068),mark)*(.65+.7*a),alpha);
        if(jet.y==0.)ink=vec4(mix(vec3(.62,.66,.68),vec3(.36,.42,.48),smoothstep(0.,.6,a)),.52*smoothstep(0.,.06,a)*pow(1.-a,1.3)*smoothstep(6.,26.,-mvPosition.z));
        spin=jet.y==0.?vec2(cos(turn_),sin(turn_)):vec2(0.);
      }`,
    fragmentShader: `uniform sampler2D puff;varying vec4 ink;varying vec2 spin;void main(){
      vec2 q=gl_PointCoord*2.-1.;float r=max(0.,1.-dot(q,q));
      if(dot(spin,spin)>.5)r*=texture2D(puff,mat2(spin,-spin.y,spin.x)*q*.35+.5).r;   // steam has billows, each turned its own way
      gl_FragColor=vec4(ink.rgb,r*r*ink.a);
    }`,
  })
  const p = new T.Points(g, m)
  p.frustumCulled = false
  p.userData.raw = true
  p.renderOrder = 6
  p.onBeforeRender = (gl) => {
    m.uniforms.tall.value = gl.getRenderTarget()?.height ?? gl.domElement.height
  } // steam is as large on every screen
  return p
}
// Billows for the steam: soft lumps, one channel
function puffMap() {
  const w = 64,
    d = new Uint8Array(w * w)
  for (let i = 0; i < w * w; i++) {
    const x = i % w,
      y = i >> 6
    d[i] = 255 * smooth(-0.62, 0.46, fbm(x * 0.085 + 3, y * 0.085) + 0.4 * fbm(x * 0.21, y * 0.21 + 7))
  }
  const m = new T.DataTexture(d, w, w, T.RedFormat)
  m.magFilter = m.minFilter = T.LinearFilter
  m.needsUpdate = true
  return m
}

function crustMap() {
  const w = 128,
    texels = new Uint8Array(w * w * 4),
    rand = random(220)
  for (let i = 0; i < w * w; i++) {
    const x = i % w,
      y = i >> 7,
      f = fbm(x * 0.31, y * 0.056)
    // Pitted sinter: grain, small dark holes and a few long runnels
    const pit = smooth(0.16, 0.42, fbm(x * 0.47 + 9, y * 0.47)),
      run = smooth(0.12, 0.5, fbm(x * 0.52, y * 0.035 + 4))
    const k =
      (112 + f * 40 + 44 * (rand() - 0.5) + 52 * fbm(x * 0.75, y * 0.7)) * (1 - 0.5 * pit) * (1 - 0.3 * run)
    texels.set([k, k * 0.985, k * 0.955, 255], i * 4)
  }
  const t = new T.DataTexture(texels, w, w)
  t.colorSpace = T.SRGBColorSpace
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.generateMipmaps = true
  t.minFilter = T.LinearMipmapLinearFilter
  t.magFilter = T.LinearFilter
  t.needsUpdate = true
  return t
}

function jets(scene, c, time) {
  const sun = unit([-0.55, 0.53, -0.68]),
    rand = random(41459),
    dark = [0.06, 0.165, 0.24]
  const lit = daylight(sun, [1.14, 1.17, 1.26], 2.5, [0.08, 0.17, 0.23])
  const ground = land(c, {
    sun,
    material: stone(c, { rough: 0.54, tilt: [-0.33, -0.55] }),
    rise: (x, z, d) =>
      9 * fbm(x * 0.03, z * 0.026) + Math.max(0, fbm(x * 0.009, z * 0.009)) * 46 * smooth(24, 90, d),
    paint: (x, y, z, n, d) => {
      const k = lit(n, 1, 0.83 + 0.32 * fbm(x * 0.033, z * 0.033)),
        f = smooth(13, 24, d)
      return [k[0] * (0.32 + 0.22 * f), k[1] * (0.53 + 0.25 * f), k[2] * (0.72 + 0.27 * f)]
    },
  })
  const cliffs = new Skin(),
    src = [],
    rocks = [],
    dots = []
  // Evaluate the same two triangles per cell as the ground renderer. A
  // bilinear lookup can put the lip above the surface on broken slopes.
  const grid = ground.mesh.geometry.attributes.position,
    cols = Math.round(Math.sqrt(grid.count))
  function bed(x, z) {
    const step = ground.span / (cols - 1),
      u = (x - ground.at[0]) / step,
      v = (z - ground.at[1]) / step
    const o = Math.floor(u) + Math.floor(v) * cols,
      a = u % 1,
      b = v % 1
    const left = grid.getY(o + cols),
      right = grid.getY(o + 1)
    return a + b < 1
      ? grid.getY(o) * (1 - a - b) + left * b + right * a
      : grid.getY(o + cols + 1) * (a + b - 1) + left * (1 - a) + right * (1 - b)
  }
  // Concentric ledges built up by successive deposits, with oxidised
  // orange strata underneath and fresh glacial caps.
  function geyser(x, z, r, h, reach) {
    const y = ground.height(x, z),
      spin = rand() * 8,
      limit = c.project(x, z).d - 13
    const levels = [
      [0, 1.85],
      [0, 1.46],
      [0.15, 1.12],
      [0.18, 0.88],
      [0.27, 0.72],
      [0.29, 0.62],
      [0.52, 0.46],
      [0.56, 0.39],
      [0.84, 0.26],
      [1, 0.172],
      [0.96, 0.115],
      [0.69, 0.1],
    ]
    // From outside to inside, step clockwise to face the driver.
    cliffs.sheet(
      levels.length,
      97,
      (i, j) => {
        const a = (-j * TAU) / 96,
          t = levels[i],
          d = r * t[1] * (1 + 0.09 * Math.cos(5 * a + spin) + 0.12 * Math.sin(3 * a + spin + i * 0.21))
        const dist = Math.min(
          d,
          limit * (0.79 + 0.105 * Math.cos(3 * a + spin) + 0.045 * Math.sin(a * 9)) * (1 - 0.076 * i)
        )
        const X = x + Math.cos(a) * dist + 0.11 * r * t[0],
          Z = z + Math.sin(a) * dist
        const base = bed(X, Z),
          mix = smooth(1, 6, i)
        const H =
          base +
          (y - base) * mix +
          h * t[0] +
          r *
            (0.035 * Math.sin(6 * a - spin + i * 0.33) +
              0.078 * Math.sin(a + spin) +
              0.032 * Math.sin(a * 14 + spin) +
              (i > 1
                ? 0.17 * fbm((X * 2.6) / r + spin, (Z * 2.6) / r) + 0.1 * fbm((X * 7) / r, (Z * 7) / r + spin)
                : 0))
        return [X, i < 2 ? base - (i ? 0.38 : 0.94) : H, Z, j * 0.0625, i * 0.19]
      },
      (p, n, i) => {
        const a = Math.atan2(p[2] - z, p[0] - x) + spin
        const u = Math.cos(a) * 6,
          v = Math.sin(a) * 6
        // Mineral deposits follow the fall line, with broken crust near the lip.
        // Dull grey-brown sinter. Each stain starts at its own height below the lip and runs down, some wide, some a thread.
        const k = lit(n, 1, 0.8 + 0.42 * fbm(p[0] * 0.21, p[2] * 0.21 + i)),
          patch = fbm(p[0] * 0.13 + spin, p[2] * 0.13 + i * 0.4)
        const wide = fbm(u * 0.9 + i * 0.05, v * 0.9),
          thin = fbm(u * 3.1 + i * 0.07, v * 3.1 + 9),
          reach = 8.6 + 4.5 * fbm(u * 1.7 + 30, v * 1.7) - i
        const rust =
            smooth(-0.1, 0.22, wide + 0.5 * thin) *
            smooth(-1, 2.6, reach) *
            (0.6 + 0.8 * Math.max(0, patch + 0.4)),
          wet = smooth(0.1, 0.32, thin - 0.35 * wide) * smooth(-1.4, 1.2, reach)
        const pale = smooth(0.16, 0.46, patch + 0.3 * thin) * smooth(6.4, 9.4, i)
        const mix = (a, b, f) => a.map((v, j) => v + (b[j] - v) * Math.min(1, Math.max(0, f)))
        let rock = mix([0.6, 0.53, 0.45], [0.4, 0.375, 0.365], smooth(-0.3, 0.35, patch))
        rock = mix(rock, [0.56, 0.29, 0.125], 0.9 * rust)
        rock = mix(rock, [0.17, 0.145, 0.14], 0.75 * wet)
        rock = mix(rock, [0.8, 0.76, 0.67], 0.6 * pale)
        rock = mix([0.15, 0.2, 0.26], rock, smooth(0.2, 3.2, i + 1.6 * patch)) // blue ground dust climbs the foot
        rock = mix(rock, [0.12, 0.13, 0.14], smooth(9.6, 11, i)) // dark throat
        return rock.map((v, j) => v * k[j])
      },
      { wrap: true, out: (p) => [x, Math.min(y, p[1] - 1), z] }
    )
    ground.stamp(x, z, 0.7 * r, h)
    ground.lamp(x, z, r * 0.23)
    src.push([x, y + h * 0.96, z, reach, r * 1.62, 0])
    dots.push([x, y + h * 0.9, z, 0.02, 0.02, 0.03, 0.04]) // the throat is dark, the steam does the talking
  }
  for (const [s, side, r, h, f] of [
    [82, 24, 9, 8, 37],
    [106, -27, 10, 14, 57],
    [132, 39, 19, 18, 63],
    [203, -68, 37, 39, 96],
    [286, 34, 12, 12, 42],
    [390, -40, 15, 11, 45],
    [493, -34, 14, 10, 47],
    [624, 44, 18, 31, 91],
    [734, -38, 17, 18, 79],
    [875, 50, 24, 27, 59],
    [931, 25, 9, 8, 43],
    [947, -31, 11, 13, 55],
    [1032, -53, 23, 29, 87],
    [1171, -36, 14, 15, 40],
    [1325, -47, 14, 19, 78],
    [1510, -40, 17, 16, 63],
    [1643, 36, 11, 10, 48],
  ]) {
    const p = c.at(s, side)
    if (c.project(p.x, p.z).d > 13 + 1.28 * r) geyser(p.x, p.z, r, h, f)
  }
  for (let i = 0; i < 470; i++) {
    const p = c.at(rand() * c.len, (rand() < 0.5 ? -1 : 1) * (15 + rand() ** 2 * 68))
    rocks.push([p.x, p.z, 0.32 + rand() ** 5 * 5.4])
  }
  const debris = new Skin()
  boulders(debris, ground, rand, rocks, (p, n, b) => lit(n, 1, 0.62 + b))
  const beacons = []
  for (const side of [-1, 1]) {
    const lights = []
    for (const j of c.jumps) {
      const p = c.at(j.s, side * 2.8)
      src.push([p.x, p.y + 1, p.z, 25.5, 3.8, side])
      for (let n = 0; n < 7; n++) {
        const v = c.at(j.s - 3 - n * 3.7, side * 4.2)
        lights.push([v.x, v.y + (n === 0 ? 0.84 : 0.35), v.z, 1.46, 1, 0.53, 0.09])
      }
    }
    const b = bulbs(lights)
    scene.add(b)
    beacons.push(b)
  }
  src.push([0, 0, 0, 12, 1, 2])
  const plumes = spray(src, time, rand)
  const cones = cliffs.mesh(stone(c, { options: { map: crustMap() }, rough: 1.44 }), 'terraces')
  cones.userData.own = true
  scene.add(ground.mesh, cones, debris.mesh(stone(c), 'rock'), plumes, bulbs(dots), star(sun))
  return {
    ground,
    sun,
    day: [1.04, 1.03, 0.94],
    dark,
    glow: [0.09, 0.32, 0.38],
    beam: 0,
    bend: 1 / 10400,
    rim: [0.37, 0.92, 1, 0.66],
    from: sun,
    tick(t, race) {
      t = race ? race.time : t
      time.value = t
      plumes.material.uniforms.beat.value = phase(t)
      const p = race?.player,
        u = plumes.material.uniforms.burst.value
      if (p && p.liftedAt !== undefined) u.set(p.x, p.y, p.z, t - p.liftedAt)
      else u.w = 2
      // The unlit side fills one lamp at a time before the changeover.
      for (let i = 0; i < 2; i++) {
        const side = i ? 1 : -1,
          active = phase(t) * side > 0.12
        const next = (t + 3.35 + (i ? 0 : 2)) % 4
        const b = beacons[i],
          n = active ? 7 : Math.ceil(6 * smooth(3.08, 4, next))
        b.visible = n > 0
        if (n !== b.userData.n) {
          b.userData.n = n
          const sizes = b.geometry.getAttribute('size')
          for (let j = 0; j < sizes.count; j++) sizes.setX(j, j % 7 < n ? (active ? 1.65 : 1.04) : 0)
          sizes.needsUpdate = true
        }
      }
    },
  }
}

function arches(scene, c, time) {
  const {
    PI,
    TAU,
    unit,
    land,
    noise,
    fbm,
    cos,
    sin,
    max,
    min,
    abs,
    smooth,
    clamp,
    Skin,
    body,
    stone,
    boulders,
    star,
  } = M
  const sun = unit([-0.82, 0.164, -0.53]),
    rnd = M.random(8179),
    ash = new Skin(),
    arc = new Skin()
  // Warm grazing light on limestone and blue-black shadows.
  function light(n, t = 1) {
    const k = max(0, M.dot(n, sun)) * 2.32 * t,
      b = (0.74 + 0.26 * n[1]) * t
    return [k * 1.24 + 0.054 * b, k * 0.99 + 0.112 * b, k * 0.64 + 0.205 * b]
  }
  const ground = land(c, {
    sun,
    sharp: 18,
    n: 155,
    material: stone(c, { tilt: [-1.44, -0.86], rough: 0.37 }),
    rise: (x, z, d) =>
      9 * fbm(x * 0.012, z * 0.012) +
      4 * fbm(x * 0.052, z * 0.052) +
      max(0, d - 57) * (0.34 + 0.42 * noise(x * 0.031, z * 0.024)),
    cut: (x, z) => 68 * smooth(82, 60, abs(z + 128)) * smooth(138, 88, abs(x - 495)),
    paint: (x, y, z, n, d) =>
      light(n, (0.85 + 0.22 * fbm(x * 0.041, z * 0.036)) * (0.73 + 0.27 * smooth(12, 20, d))),
  })
  // Fill the shadow map with slanted cross sections of the rock. The
  // actual road and karts can pass in and out of each strip of sunlight.
  const {
      map,
      at: [x0, z0],
      span,
    } = ground,
    N = map.image.width,
    S = map.image.data,
    h = span / N
  function shadow([x, y, z], r) {
    const u = sun[0] / sun[1],
      v = sun[2] / sun[1],
      d = y - ground.top(x, z)
    const a = (x - d * u - x0) / h,
      b = (z - d * v - z0) / h,
      m = Math.ceil((r * 6.4 + 1) / h)
    for (let j = max(0, Math.floor(b - m)); j <= min(N - 1, b + m); j++)
      for (let i = max(0, Math.floor(a - m)); i <= min(N - 1, a + m); i++) {
        const dx = (i + 0.5 - a) * h,
          dz = (j + 0.5 - b) * h,
          f = dx * sun[0] + dz * sun[2],
          q = dx * dx + dz * dz - f * f
        if (q < r * r) S[(j * N + i) * 4] = 6
      }
  }
  // The gorge is in shadow, but its high bridge sits in direct sun.
  // Fill only the width of the raised stone at the level of the tyres.
  for (let j = 0; j < N; j++) {
    const z = z0 + (j + 0.5) * h
    if (z < -205 || z > -45) continue
    const mid = (442 - 0.044 * (z + 128) - x0) / h
    for (let i = Math.floor(mid) - 6; i <= mid + 6; i++) S[(j * N + i) * 4] = 255
  }
  // Iron-rich bands trace the original beds through each weathered arch.
  function stripe(p, n) {
    const k = p[1] + 0.14 * p[0] + 0.06 * p[2] + 2.1 * noise(p[0] * 0.03, p[2] * 0.03)
    const s = sin(k * 1.18) + sin(k * 3.1) * 0.27
    return light(
      n,
      (s < -0.72 ? 0.58 : s > 0.85 ? 1.27 : 0.96) * (0.89 + 0.25 * noise(k * 1.75, p[0] * 0.29 + p[2] * 0.1))
    )
  }
  // s on course, half-span, crown elevation, thickness, angle across the racing line.
  function arch(s, w, H, r, skew) {
    const p = c.at(s),
      A = p.a + skew,
      C = cos(A),
      D = sin(A),
      seed = rnd() * 50
    const point = (x, y, z) => [p.x + C * x - D * z, p.y + y, p.z + D * x + C * z]
    const n = 38,
      m = 13,
      spine = []
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * PI,
        X = cos(a),
        Y = sin(a)
      const x = w * X + Y * noise(a * 2, seed) * r * 0.8,
        z = r * fbm(a * 1.3, seed) * 1.4
      const y = (H + 8) * Y - 8 + r * noise(a * 2.2, seed + 7) * Y
      const radius = r * (0.87 + 0.68 * X ** 6 + 0.19 * noise(a * 5, seed))
      const q = point(x, y, z)
      if (y > -1) shadow(q, radius * 1.13)
      spine.push({ x, y, z, X, Y, radius, q })
    }
    arc.sheet(
      n + 1,
      m + 1,
      (i, j) => {
        const { x, y, z, X, Y, radius } = spine[i],
          a = (TAU * (j % m)) / m
        const k =
          radius *
          (1 +
            0.25 * fbm(i * 0.54 + seed, cos(a) * 2 + sin(a)) +
            0.08 * sin(a * 4 + seed) +
            0.06 * noise(i, j % m))
        return [
          ...point(x + k * X * cos(a), y + k * Y * cos(a), z + k * sin(a) * 1.29),
          (j / m) * r * 0.42,
          (i / n) * w * 0.22,
          i,
        ]
      },
      stripe,
      { wrap: true, out: (q) => spine[q[5]].q }
    )
    // Split spurs and broken counterforts extend the feet into the plain.
    for (const sign of [-1, 1])
      for (let j = 0; j < 4; j++) {
        const u = w + (0.84 + j * 0.84) * r,
          wid = (0.66 + 0.56 * rnd()) * r,
          tall = (H * (0.36 + 0.59 * rnd())) / (1 + j * 0.35)
        const base = point(sign * u, 0, (rnd() - 0.5) * 3 * r),
          [x, , z] = base
        if (ground.clear(x, z) < 14 + wid * 1.48) continue
        const y = ground.height(x, z)
        body(arc, [x, y, z], [wid, tall, wid * 0.83], {
          seed: rnd() * 52,
          U: 12,
          V: 10,
          rough: 0.38,
          shade: stripe,
        })
        ground.stamp(x, z, wid, tall)
      }
  }
  for (const a of [
    [55, 28, 29, 7, -0.17],
    [108, 31, 40, 8, 0.23],
    [176, 58, 65, 17, -0.14],
    [294, 24, 23, 5, 0.33],
    [450, 25, 24, 6, -0.05],
    [565, 23, 22, 5, 0.12],
    [699, 28, 27, 7, -0.2],
    [818, 30, 39, 8, -0.15],
    [1240, 47, 52, 12, 0.25],
    [1435, 33, 33, 9, -0.21],
    [1598, 27, 23, 5, 0.1],
    [1746, 38, 43, 10, 0.1],
  ])
    arch(...a)
  // Ride the last span lengthwise, along its crown. The flanks flare
  // toward each springing point; a new trough opens beneath the road.
  const section = [
    [0, 0],
    [1, 0],
    [1, 0.07],
    [0.87, 0.4],
    [0.76, 0.9],
    [0, 1],
    [-0.8, 0.91],
    [-0.85, 0.4],
    [-1, 0.07],
    [-1, 0],
    [0, 0],
  ]
  arc.sheet(
    53,
    section.length,
    (i, j) => {
      const [u, k] = section[j],
        s = 921 + i * 3.65,
        f = abs((i - 26) / 26)
      const x = u * (c.road.half(s) - 0.06 + k * noise(s * 0.3, u)),
        p = c.at(s, x)
      const y = 0.54 + k * (7 + 76 * f ** 3.8 + 1.47 * noise(s * 0.26, u))
      return [p.x, p.y - y, p.z, j * 0.49, i * 0.26, p.y - 3]
    },
    stripe,
    { wrap: true, out: (p) => [442, p[5], p[2]] }
  )
  // The next bed has survived too. See the span in profile before
  // steering out along the crown of its twin, above a 68 m drop.
  const center = []
  for (let i = 0; i <= 44; i++) {
    const t = (PI * i) / 44
    center.push([
      458 + 37 * sin(t) + 11 * cos(t),
      -67 + 94 * sin(t) + 2.8 * noise(t * 2, 4),
      -131 - 99 * cos(t),
    ])
  }
  arc.sheet(
    45,
    13,
    (i, j) => {
      const [x, y, z] = center[i],
        a = (TAU * (j % 12)) / 12,
        t = (PI * i) / 44
      const r = (6.8 + 7 * abs(cos(t)) ** 3) * (1 + 0.24 * noise(i * 0.69, j % 12))
      return [x + r * cos(a), y + r * sin(a) * sin(t), z - r * sin(a) * cos(t), 0, 0, i]
    },
    stripe,
    { wrap: true, out: (q) => center[q[5]] }
  )
  const rubble = []
  for (let i = 0; i < 380; i++) {
    const p = c.at(rnd() * c.len, (rnd() < 0.5 ? -1 : 1) * (17 + 58 * rnd() ** 1.68))
    rubble.push([p.x, p.z, 0.52 + 6 * rnd() ** 4])
  }
  boulders(ash, ground, rnd, rubble, stripe)
  // Apply bedding horizontally, continuous from foot to crown. These
  // lower frequencies make the long fractures visible in motion.
  for (let k = 0, j = 0; k < arc.p.length; k += 3) {
    const x = arc.p[k],
      y = arc.p[k + 1],
      z = arc.p[k + 2]
    arc.u[j++] = (x * 0.76 + z * 0.69) * 0.018
    arc.u[j++] = (y + 0.09 * x - 0.14 * z + 1.35 * noise(x * 0.033, z * 0.034)) * 0.098
  }
  const bridges = arc.mesh(stone(c, { options: { side: T.DoubleSide, map: beds() }, rough: 1.45 }), 'arches')
  bridges.userData.own = true
  scene.add(ground.mesh, bridges, ash.mesh(stone(c), 'rock'), star(sun))
  return {
    ground,
    sun,
    day: [1.12, 1.018, 0.87],
    dark: [0.046, 0.103, 0.19],
    glow: [0.03, 0.22, 0.42],
    from: sun,
    rim: [1, 0.86, 0.59, 0.27],
    beam: 0.64,
    bend: 1 / 4850,
  }
}

// A small repeating relief map. Long fractures cut across the coloured beds.
// Reuse the ordinary stone shader so the first visit needs no new program.
let layers
function beds() {
  if (layers) return layers
  const W = 256,
    H = 128,
    rnd = M.random(6715),
    data = new Uint8Array(W * H * 4)
  const cut = (i, k) => {
    for (let j = 0; j < 3; j++) data[4 * i + j] *= k
  }
  for (let y = 0; y < H; y++) {
    const band = 0.84 + 0.15 * M.noise(y * 0.25, 9) + 0.1 * M.noise(y, 8)
    for (let x = 0; x < W; x++) {
      const v = (x / W) * M.TAU,
        w = y + 3 * M.sin(v * 2) + M.sin(v * 7 + y * 0.15) + rnd() * 0.9
      const f = (8 * w) / H + 0.22 * M.sin(((w * M.TAU) / H) * 3)
      const bed = (f | 0) & 7,
        k = band * (0.8 + 0.39 * rnd()) * [0.8, 1.12, 1.21, 0.87, 1.03, 0.84, 1.1, 1.2][bed]
      const o = y * W + x
      const rust = M.abs(f - Math.round(f)) < 0.125
      data[4 * o] = 125 * k
      data[4 * o + 1] = (rust ? 77 : 124) * k
      data[4 * o + 2] = (rust ? 45 : 122) * k
      data[4 * o + 3] = 255
      if (M.abs(f - Math.round(f)) < 0.07) cut(o, 0.59)
    }
  }
  for (let j = 0; j < 23; j++) {
    let x = rnd() * W,
      y = rnd() * H,
      dx = rnd() - 0.5
    const n = 18 + rnd() * 72
    for (let i = 0; i < n; i++) {
      if (i % 7 === 0) dx = 0.55 * dx + (rnd() - 0.5) * 1.4
      x += dx + (rnd() - 0.5) * 0.75
      y++
      cut((x & 255) + (y & 127) * W, 0.37 + (i / n) * 0.46)
    }
  }
  layers = new T.DataTexture(data, W, H)
  layers.colorSpace = T.SRGBColorSpace
  layers.wrapS = layers.wrapT = T.RepeatWrapping
  layers.generateMipmaps = true
  layers.minFilter = T.LinearMipmapLinearFilter
  layers.magFilter = T.LinearFilter
  layers.needsUpdate = true
  return layers
}

// Sheet metal in concentric bands. A bright outer rail, a dark backing,
// three legs up to the feed and a steel spine along every third joint.
function receiver() {
  const bowl = new Skin(),
    N = 42,
    U = 7,
    tilt = 0.65,
    h = cos(tilt),
    v = sin(tilt)
  const at = (a, r, z) => {
    const y = sin(a) * r
    return [cos(a) * r, h * y + v * z, h * z - v * y]
  }
  const point = (i, j, offset) => {
    const r = i / U,
      a = (j / N) * TAU
    return at(a, r, 0.32 * r * r + offset)
  }
  const steel = (n) => [0.13, 0.27, 0.38].map((k) => k * (0.7 + 0.6 * n[1]))
  for (const back of [true, false]) {
    bowl.sheet(
      U + 1,
      N + 1,
      (i, j) => point(i, j, back ? -0.032 : 0).concat(0, 0),
      (_, n, i, j) => {
        const q =
          (0.78 + 0.18 * cos((j * TAU) / N + 1) + 0.09 * cos(j * PI) + 0.06 * sin(i * 20)) *
          (0.33 + (0.67 * i) / U)
        return back ? [0.08 * q, 0.22 * q, 0.4 * q] : [0.86 * q, 1 * q, 1.07 * q]
      },
      { wrap: true, out: () => [0, -1, 0] }
    )
  }
  const feed = at(0, 0, 0.82)
  for (let j = 0; j < N; j++) {
    const p = point(U, j, 0),
      q = point(U, j + 1, 0)
    bar(bowl, p, q, 0.016, () => [0.15, 1, 1])
    bar(bowl, p, point(0, j, 0), 0.003, steel)
    if (j % 3 === 0) bar(bowl, p, point(0, j, -0.17), 0.019, steel)
    if (j % 14 === 0) bar(bowl, p, feed, 0.013, () => [0.025, 0.056, 0.095])
  }
  bar(bowl, feed, at(0, 0, 0.71), 0.071, steel)
  bar(bowl, feed, at(0, 0, 0.76), 0.082, () => [0.06, 0.84, 1])
  return bowl
}

// Drive across the face of the big receiver. The surface and its gold
// panel joints follow the same paraboloid as all four tyres.
// One overhead plate for the entire dish. Panel edges, fasteners, tyre
// scrub and projected shadows all share the same mip chain.
function alloy(c) {
  const canvas = document.createElement('canvas'),
    n = 1024,
    k = n / 224
  canvas.width = canvas.height = n
  const g = canvas.getContext('2d'),
    rnd = random(32109)
  g.translate(n / 2, n / 2)
  g.scale(k, k)
  g.fillStyle = '#f9f9f9'
  g.fillRect(-112, -112, 224, 224)
  function stroke(points, color, width) {
    g.beginPath()
    for (const [x, z] of points) g.lineTo(x, z)
    g.strokeStyle = color
    g.lineWidth = width
    g.stroke()
  }
  for (let j = 0; j < 13; j++) {
    const a = j * 8.5,
      b = a + 8.5
    for (let i = 0; i < 56; i++) {
      const t = (i * TAU) / 56,
        u = t + TAU / 56
      g.beginPath()
      g.arc(0, 0, b, t, u)
      g.arc(0, 0, a, u, t, true)
      g.closePath()
      g.fillStyle = 'rgba(8,26,40,' + rnd() * 0.14 + ')'
      g.fill()
      g.strokeStyle = '#a6afb3'
      g.lineWidth = 0.14
      g.stroke()
      if (j < 3) continue
      for (const r of [a + 0.49, b - 0.46])
        for (const v of [t + 0.5 / r, u - 0.5 / r]) {
          const x = r * cos(v),
            z = r * sin(v)
          g.fillStyle = '#606879'
          g.fillRect(x - 0.17, z - 0.18, 0.39, 0.39)
          g.fillStyle = 'white'
          g.fillRect(x - 0.22, z - 0.11, 0.31, 0.18)
        }
    }
  }
  for (let j = 0; j < 2500; j++) {
    const t = rnd() * TAU,
      x = 220 * rnd() - 110,
      z = 220 * rnd() - 110,
      l = rnd() ** 3 * 3
    stroke(
      [
        [x, z],
        [x + l * cos(t), z + l * sin(t)],
      ],
      'rgba(15,32,49,.22)',
      0.14
    )
  }
  for (let i = 0; i < 98; i++) {
    const s = 676 + rnd() * 215,
      h = 4 + 58 * rnd(),
      line = rnd() < 0.5 ? -5.6 : 4.4,
      shift = (rnd() - 0.5) * 5
    for (const wheel of [-0.75, 0.75]) {
      const path = []
      for (let d = 0; d < h && s + d < 923; d += 2) {
        const p = c.at(s + d, line + shift + wheel + 1.4 * sin((s + d) * 0.042))
        path.push([p.x - 365, p.z + 189])
      }
      stroke(path, 'rgba(11,19,32,.064)', 0.22 + 0.38 * rnd())
    }
  }
  // Intersect rays from the truss with y=.003*r*r-15, along -sun.
  const shadow = (x, y, z) => {
    const a = 0.003 * (0.66 ** 2 + 0.4 ** 2),
      b = 0.63 + 0.006 * (0.66 * x - 0.4 * z)
    const t = (Math.sqrt(max(0, b * b + 4 * a * (y + 15 - 0.003 * (x * x + z * z)))) - b) / (2 * a)
    return [x + 0.66 * t, z - 0.4 * t]
  }
  for (const a of [-2.44, 0.04, 2.33])
    for (const offset of [-0.066, 0, 0.066]) {
      const path = []
      for (let i = 0; i <= 24; i++) {
        const t = i / 24,
          r = 109 * (1 - t)
        path.push(shadow(r * cos(a + offset), 20.73 + 27.27 * t, r * sin(a + offset)))
      }
      stroke(path, 'rgba(2,12,27,.65)', offset ? 0.56 : 2.4)
    }
  g.lineCap = 'round'
  stroke([shadow(0, -15, 0), shadow(0, 7, 0)], '#77848c', 6.6)
  stroke([shadow(0, 43, 0), shadow(0, 55, 0)], '#606c7b', 10)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  const m = new T.MeshBasicMaterial({ map, vertexColors: true, side: T.DoubleSide, name: 'array' })
  m.onBeforeCompile = (s) => {
    s.vertexShader =
      'varying vec3 vPlate;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvPlate=position;')
    s.fragmentShader =
      'varying vec3 vPlate;\n' +
      s.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
      vec3 n=normalize(vec3(-.006*(vPlate.x-365.),1.,-.006*(vPlate.z+189.)));
      vec3 eye=normalize(cameraPosition-vPlate);
      float spec=max(0.,dot(reflect(-eye,n),vec3(-.66,.63,.4)));
      diffuseColor.rgb*=.92+.18*pow(1.-abs(dot(n,eye)),3.)+.64*pow(spec,13.);`
      )
  }
  return m
}

function reflector(c, bars, tips, paint) {
  const color = [0.08, 0.94, 1],
    gold = [1, 0.42, 0.024],
    dark = [0.035, 0.065, 0.1]
  const at = (a, r, h = 0) => {
    const x = 365 + r * cos(a),
      z = -189 + r * sin(a)
    return [x, c.ground(x, z) + h, z, (x - 365) / 224 + 0.5, 0.5 - (z + 189) / 224]
  }
  const N = 112,
    up = { out: (p) => [p[0], p[1] - 1, p[2]] }
  const steel = new Skin()
  for (let j = 0; j < 13; j++) {
    const start = j * 8.5
    steel.sheet(
      3,
      N + 1,
      (i, k) => at((TAU * k) / N, start + i * 4.25, -0.22),
      (_, n, i, k) => {
        const v = (0.386 + 0.048 * (j % 2) + 0.029 * cos(k * 2.1)) * (0.46 + 0.44 * n[1] + 0.35 * n[2])
        return [v * 0.63, v * 0.89, v]
      },
      up
    )
    steel.sheet(
      2,
      N + 1,
      (i, k) => at((TAU * k) / N, start + 0.19 * i, -0.11),
      () => dark,
      up
    )
  }
  for (let k = 0; k < N; k += 2) {
    const a = (TAU * k) / N
    steel.sheet(
      28,
      2,
      (i, j) => at(a + 0.003 * j, 2 + i * 4, -0.1),
      () => dark,
      up
    )
    if (k % 4 === 0) tips.push(at(a, 109, 0.45).slice(0, 3).concat(2.6, 0.25, 0.82, 1))
  }
  // The inner line cuts distance. Three strips reward holding the high bank.
  for (const side of [-1, 1]) {
    const stripe = (offset, width, h, rgb) =>
      steel.sheet(
        140,
        2,
        (i, j) => {
          const s = 677 + (245 * i) / 139,
            p = c.at(s, side * (c.road.half(s) + offset + j * width))
          return [p.x, p.y + h, p.z, 0, 0]
        },
        () => rgb,
        up
      )
    stripe(-0.5, 1.8, -0.065, dark)
    stripe(-0.25, 0.66, -0.032, side > 0 ? color : gold)
    stripe(0.83, 0.22, -0.024, color)
  }
  // Three booms meet at the feed. A run of blue lamps is visible across
  // the face of the array even looking into the sun.
  const feed = [365, 48, -189]
  for (const a of [-2.44, 0.04, 2.33]) {
    const u = at(a, 109, 0.09).slice(0, 3)
    bar(bars, u, feed, 1.09, paint)
    for (const side of [-1, 1]) {
      const v = at(a + side * 0.066, 109, 0.18).slice(0, 3)
      bar(bars, v, feed, 0.28, () => dark)
      bar(bars, u, v, 1.1, paint)
    }
    for (let j = 1; j < 12; j++)
      tips.push([...u.map((x, i) => x + ((feed[i] - x) * j) / 12 - (i === 1 ? 1.24 : 0)), 3.1, 0.16, 0.82, 1])
  }
  const mast = (a, b, r, col) => bar(bars, [365, a, -189], [365, b, -189], r, col)
  mast(-15, 4, 3.7, paint)
  mast(4, 9, 2.2, () => color)
  mast(44, 55, 5.2, paint)
  mast(42, 45, 4.2, () => color)
  tips.push([365, 41, -189, 13, 0.12, 0.91, 1])
  return steel
}

function array(scene, c, time) {
  const sun = unit([-0.66, 0.63, 0.4]),
    rnd = random(9601)
  // Dark iron in the troughs, a scarlet band on raised edges.
  // Surface textures already carry the red tint. Roll off the highlights
  // before they reach the lens, keeping the crater relief in sunlight.
  const rock = (n, k, crest = 0) => {
    const l = max(0, dot(sun, n)) ** 1.45
    return [k * (0.119 + 1.16 * l), k * (0.061 + (0.31 + 0.26 * crest) * l), k * (0.043 + 0.138 * l)]
  }
  const radius = (x, z) => Math.hypot(x - 365, z + 189)
  const ground = land(c, {
    sun,
    n: 152,
    material: stone(c, { tilt: [-0.74, 0.4] }),
    rise: (x, z, d) =>
      Math.min(1, max(0, (radius(x, z) - 113) / 27)) *
      (28 * fbm(x * 0.014, z * 0.016) + 6 * fbm(x * 0.05, z * 0.05) + d * 0.14),
    cut: (x, z) => (radius(x, z) < 110 ? 0.95 : 0),
    paint: (x, y, z, n) => {
      const ridge = 0.5 + 0.5 * cos(y * 0.49 + x * 0.017 - z * 0.029)
      return rock(n, 0.7 + 0.35 * fbm(x * 0.04, z * 0.04) + 0.33 * ridge, ridge ** 4)
    },
  })
  const metal = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, name: 'steel' })
  const bars = new Skin(),
    tips = [],
    rocky = new Skin(),
    sites = [],
    dishes = [],
    shape = receiver()
  const paint = (n) => {
    const f = 0.09 + 0.72 * max(0, dot(n, sun))
    return [0.72 * f, 0.85 * f, 1.01 * f]
  }
  // Bake world-space vertices for the clearance survey. The dishes pivot
  // about their own bearing, leaving the feet and warning beacons fixed.
  for (const [x, z, r, a] of [
    [56, -150, 35, -0.44],
    [-55, -242, 17, 0.42],
    [165, -374, 23, 0.6],
    [242, -178, 32, -1.25],
    [309, -354, 18, -0.6],
    [360, 14, 39, 0.83],
    [183, -112, 21, 2.38],
    [61, 123, 22, 2.92],
    [305, 183, 31, -1.69],
    [-68, 122, 16, 1.4],
  ]) {
    const base = ground.height(x, z),
      y = base + 1.18 * r + 3,
      dish = new Skin(),
      C = cos(a),
      S = sin(a)
    for (let j = 0; j < shape.p.length; j += 3) {
      const u = shape.p[j] * r,
        w = shape.p[j + 2] * r
      dish.p.push(x + C * u + S * w, y + r * shape.p[j + 1], z + C * w - S * u)
    }
    dish.i = shape.i
    dish.u = shape.u
    dish.c = shape.c
    const mesh = dish.mesh(metal, 'receiver')
    mesh.userData.raw = true
    scene.add(mesh)
    dishes.push({ x, z, mesh })
    const foot = (i, h) => [
      x + cos((i * PI) / 2 + 0.32) * r * (0.41 - 0.28 * h),
      base - 8 + h * (y - base + 8),
      z + sin((i * PI) / 2 + 0.32) * r * (0.41 - 0.28 * h),
    ]
    for (let i = 0; i < 4; i++) {
      bar(bars, foot(i, 0), foot(i, 1), r * 0.052, paint)
      for (let j = 1; j <= 4; j++) {
        bar(bars, foot(i, j / 4), foot(i + 1, (j - 1) / 4), r * 0.021, paint)
        bar(bars, foot(i, j / 4), foot(i + 1, j / 4), r * 0.032, j === 3 ? () => [0.08, 0.93, 1] : paint)
      }
      tips.push([...foot(i, 0.75), 2.4, 0.06, 0.75, 1])
      const [X, , Z] = foot(i, 0.12),
        Y = ground.height(X, Z)
      tips.push([X, Y + 2, Z, 4.6, 0.18, 0.84, 1])
      ground.lamp(X, Z, 17)
    }
    bar(bars, [x, base - 4, z], [x, y, z], r * 0.16, (n) => paint(n).map((v) => v * 0.35))
    ground.stamp(x, z, r * 0.46, r * 1.94)
  }
  const reflectorFace = reflector(c, bars, tips, paint).mesh(alloy(c), 'ground reflector')
  reflectorFace.userData.raw = true
  scene.add(reflectorFace)
  // Signal poles lead into each change of direction. The lines
  // of racing pads cross the road below the main receiver.
  for (const pad of c.pads) {
    if (pad.s >= 675 && pad.s <= 960) continue
    const side = Math.sign(pad.x) || 1
    for (let j = 0; j < 4; j++) {
      const s = pad.s - 20 + j * 8,
        p = c.at(s, side * (c.road.limit(s, side) + 3.2))
      const up = c.at(s, side * (c.road.limit(s, side) + 4.4))
      const bottom = [p.x, p.y - 2, p.z],
        top = [up.x, p.y + 3.4 + j * 0.72, up.z]
      bar(bars, bottom, top, 0.21, paint)
      bar(bars, [top[0], top[1] - 1.8, top[2]], top, 0.32, () => [0.12, 0.94, 1])
      tips.push([...top, 1.5, 0.04, 0.72, 1])
      ground.lamp(p.x, p.z, 11)
    }
  }
  for (let j = 0; j < 360; j++) {
    const p = c.at(rnd() * c.len, (rnd() > 0.5 ? 1 : -1) * (15 + rnd() ** 2 * 62))
    if (radius(p.x, p.z) > 119) sites.push([p.x, p.z, 0.44 + rnd() ** 4 * 6])
  }
  boulders(rocky, ground, rnd, sites, (p, n) => rock(n, 0.9))
  const m = bars.mesh(metal, 'signal posts')
  m.userData.raw = true
  scene.add(
    ground.mesh,
    rocky.mesh(stone(c, { tilt: [-0.78, 0.44] }), 'shale'),
    m,
    star(sun),
    bulbs(tips),
    discs([
      [[-0.53, 0.14, -1], 0.75, 0.57, 0.67, 0.91],
      [[1, 0.23, 0.12], 1.13, 0.9, 0.65, 0.49],
      [[-1, 0.11, 0.47], 0.56, 0.72, 0.67, 0.49],
    ])
  )
  return {
    ground,
    sun,
    day: [1.1, 1.08, 1.16],
    dark: [0.103, 0.1, 0.17],
    glow: [0.075, 0.78, 1.6],
    beam: 0.64,
    bend: 1 / 3100,
    tick(t) {
      const a = 0.25 * sin(t * 0.52),
        C = cos(a),
        S = sin(a)
      for (const { x, z, mesh } of dishes) {
        mesh.matrix.makeRotationY(a).setPosition(x - C * x - S * z, 0, z + S * x - C * z)
        mesh.matrixWorldNeedsUpdate = true
      }
    },
  }
}

export const worlds = { jets, arches, array }
