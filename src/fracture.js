// Europa's last lap: the shelf breaks. Everything one sees of it; the rules are in shelf.js.
//   new Fracture(scene,course,race.shelf)   .draw(height of the buffer)   .dispose() puts the scene back   .rumble 0..1
// Cracks are cut into the materials of the ground, the road and the ice themselves, from one map of distances to the nearest
// crack, so they cost no pass of their own and one looks down into them. Plumes and snow are functions of race time.
import * as T from 'three'
import { makeCanvas as canvas, random, clamp, lerp, TAU } from './mesh.js'
import { line, half, seams } from './shelf.js'
import { gapShape } from './clefts.js'
import { HOLE, HOLEV } from './ocean.js'

const motion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')
const ease = (x) => {
  x = clamp(x)
  return x * x * (3 - 2 * x)
}
const SUN = new T.Vector3(-0.745, 0.459, 0.484).normalize(),
  JOVE = new T.Vector3(0.344, 0.136, -1).normalize()
const front = (s) => (Math.sqrt(2025 + 48 * Math.max(0, s)) - 45) / 24 // when the crack passes s: at 45 m/s from the line, then faster and faster
const G = 4.6 // m/s2 of the game on Europa
const BOX = [-157, -292, 540],
  N = 1024,
  FAR = 5,
  LAST = 24 // corner and size of the map in metres, its texels, range of distance and of time
const KEEP = {},
  once = (k, f) => (KEEP[k] ??= f()) // the course never changes: work every shape out once

// Only the bridge guides and the polished vent line need decals.
// An 8 m strip centred at x=3 covers the widest guide plus a clear margin.
// The through-ice fissures themselves live in the road and terrain shaders.
const reach = 128
function frost() {
  const g = canvas(128, 2048),
    rand = random(419)
  g.scale(16, 16)
  g.translate(1, 0)
  function path(pts) {
    g.beginPath()
    g.moveTo(...pts[0])
    for (let i = 1; i < pts.length; i++) g.lineTo(...pts[i])
  }
  function stroke(col, w) {
    g.strokeStyle = col
    g.lineWidth = w
    g.stroke()
  }
  const grad = g.createLinearGradient(line - half - 0.3, 0, line + half + 0.3, 0)
  for (const [u, col] of [
    [0, '#d3ffff00'],
    [0.09, '#cdffffed'],
    [0.15, '#0694b2ed'],
    [0.5, '#12477dcc'],
    [0.85, '#0599bdef'],
    [0.92, '#d3ffffef'],
    [1, '#d3ffff00'],
  ])
    grad.addColorStop(u, col)
  g.fillStyle = grad
  g.fillRect(line - half - 0.3, 33, half * 2 + 0.6, 51)
  for (let i = 0; i < 260; i++) {
    g.fillStyle = rand() > 0.45 ? '#eaffff65' : '#1644758a'
    g.fillRect(line + (rand() - 0.5) * 4, 33 + rand() * 49, rand() * 0.11, 1 + rand())
  }
  // The crest hides the bridge deck until late. Two rows of frost
  // point into the vent line before the kart reaches the slope.
  for (let i = 0; i < 4; i++) {
    const y = 10 + i * 6,
      w = half + 0.75 - i * 0.21
    for (const d of [-1, 1]) {
      const x = line + w * d
      path([
        [x, y - 1],
        [x, y + 1.6],
        [x - 0.67 * d, y + 2.6],
      ])
      stroke('#07274b', 0.62)
      stroke('#2ae3fe', 0.43)
      stroke('#f0ffff', 0.22)
    }
  }
  for (const s of seams) {
    const y = s - 1272
    for (let i = 0; i < 2; i++) {
      const a = y + 3 * i
      path([
        [line - half, a - 1.7],
        [line, a + 1.55],
        [line + half, a - 1.7],
      ])
      stroke('#061637', 1.27)
      stroke('#19e7ff', 0.9)
      stroke('#ffffff', 0.47)
    }
  }
  const tex = new T.CanvasTexture(g.canvas)
  tex.flipY = false
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}
// The crack network, drawn in road coordinates. One rift wanders along the whole lap, wide in the snow and thin where it crosses
// the tarmac, with branches that die out.
function network(c) {
  const r = random(6151),
    segs = [],
    P = (s, x) => {
      const q = c.at(s, x)
      return [q.x, q.z]
    }
  const slim = (s, x, w) => {
    const e = Math.abs(x) - c.road.limit(s, x) - 1.2
    return e > 0 ? lerp(0.16, w, ease(e / 5)) : Math.min(w, 0.07 + 0.1 * w)
  }
  const run = (pts, w, taper, late = 0) => {
    for (let i = 1; i < pts.length; i++) {
      const [s, x] = pts[i - 1],
        [S, X] = pts[i],
        a = P(s, x),
        b = P(S, X)
      if (Math.hypot(a[0] - b[0], a[1] - b[1]) > 30) continue
      const f = (u) => (taper ? 1 - u / (pts.length - 1) : 1)
      segs.push([
        ...a,
        ...b,
        slim(s, x, w * f(i - 1)),
        slim(S, X, w * f(i)),
        front(s) + late + Math.abs(x) * 0.008,
        front(S) + late + Math.abs(X) * 0.008,
      ])
    }
  }
  const twig = (s, x, go, out, len, w, depth) => {
    const pts = [[s, x]],
      n = Math.max(3, Math.round(len / 2.6))
    let a = out
    for (let i = 0; i < n; i++) {
      a += (r() - 0.5) * 0.9
      a = lerp(a, out, 0.3)
      s += (go * Math.cos(a) * len) / n
      x += (Math.sin(a) * len) / n
      if (Math.abs(x) > 46) break
      pts.push([s, x])
      if (depth && i > 0 && r() < 0.34)
        twig(
          s,
          x,
          go,
          a + (r() < 0.5 ? -1 : 1) * (0.5 + r() * 0.6),
          len * (0.25 + 0.35 * r()),
          w * 0.55,
          depth - 1
        )
    }
    run(pts, w, true, 0.12)
  }
  const main = (from, to, side, w, step, every) => {
    const pts = []
    let s = from,
      k = 0
    while (s < to) {
      const x = side(s) + (r() - 0.5) * step * 0.62
      pts.push([s, x])
      if (k++ % every === 1)
        twig(s, x, 1, (r() < 0.5 ? -1 : 1) * (0.45 + 0.8 * r()), 9 + 20 * r(), w * 0.55, 1)
      s += step * (0.6 + 0.8 * r())
    }
    run(pts, w, false)
  }
  const L = c.len,
    wander = (s) => {
      const a = (s * TAU * 6) / L
      return 25 * Math.sin(a + 0.4) + 7 * Math.sin(a * 2.7 + 1)
    }
  // Down the middle from the line, then out into the snow
  main(-6, 190, (s) => 1.6 * Math.sin(s * 0.045) - ease((s - 105) / 75) * 24, 2.8, 4.2, 2)
  main(
    150,
    1262,
    (s) => lerp(-22, wander(s), ease((s - 150) / 90)) * (1 - 0.75 * ease((s - 1215) / 45)),
    1.9,
    5,
    3
  )
  main(330, 1240, (s) => -wander(s + 150) * 1.35, 2.4, 6, 4)
  // The split of the bridge stays left of the fast line
  main(1258, 1408, (s) => -1.35 + 0.55 * Math.sin(s * 0.11), 2.6, 3.4, 2)
  main(1400, L + 10, (s) => wander(s) * ease((s - 1400) / 60) - 1.3, 1.9, 5, 3)
  main(1430, L, (s) => -wander(s + 90) * 1.4, 2.2, 6, 4)
  // Bands that cross the road, seen as lines from a distance
  for (let s = 60; s < L; s += 120 + 90 * r()) {
    if (s > 1255 && s < 1405) continue
    twig(s, -40, 1, 1.25 + 0.3 * (r() - 0.5), 82, 1.7, 0)
  }
  return segs
}
function crackMap(c) {
  const px = new Uint8Array(N * N * 4),
    near = new Float32Array(N * N).fill(FAR),
    k = BOX[2] / N
  for (let i = 0; i < px.length; i += 4) {
    px[i] = 255
    px[i + 1] = 255
  }
  for (const [ax, az, bx, bz, wa, wb, ta, tb] of network(c)) {
    const dx = bx - ax,
      dz = bz - az,
      l2 = dx * dx + dz * dz || 1,
      l = Math.sqrt(l2)
    const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - FAR - BOX[0]) / k)),
      i1 = Math.min(N - 1, Math.ceil((Math.max(ax, bx) + FAR - BOX[0]) / k))
    const j0 = Math.max(0, Math.floor((Math.min(az, bz) - FAR - BOX[1]) / k)),
      j1 = Math.min(N - 1, Math.ceil((Math.max(az, bz) + FAR - BOX[1]) / k))
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const x = BOX[0] + (i + 0.5) * k - ax,
          z = BOX[1] + (j + 0.5) * k - az,
          u = clamp((x * dx + z * dz) / l2),
          d = Math.hypot(x - u * dx, z - u * dz),
          q = j * N + i
        if (d >= near[q]) continue
        // Signed distance crosses zero cleanly even where a crack is thinner than a texel. The plain one tells a crack from the
        // seam between two neighbours.
        const side = (x * dz - z * dx) / l >= 0 ? 1 : -1
        near[q] = d
        px[q * 4] = 127.5 + (127.5 * side * d) / FAR
        px[q * 4 + 1] = (255 * d) / FAR
        px[q * 4 + 2] = 255 * Math.min(1, lerp(wa, wb, u) / FAR)
        px[q * 4 + 3] = 255 * Math.min(1, lerp(ta, tb, u) / LAST)
      }
  }
  const t = new T.DataTexture(px, N, N)
  t.minFilter = t.magFilter = T.LinearFilter
  t.needsUpdate = true
  return t
}
// Coarse companion for the light from below: how strongly the ice glows here, when it starts, and how high the ground is
const M = 128,
  LOW = -32,
  HIGH = 64
function glowMap(c) {
  const d = new Float32Array(M * M).fill(1e3),
    w = new Float32Array(M * M),
    t = new Float32Array(M * M).fill(LAST),
    k = BOX[2] / M,
    px = new Uint8Array(M * M * 4)
  for (const [ax, az, bx, bz, wa, wb, ta, tb] of network(c))
    for (let q = 0; q <= 2; q++) {
      const u = q / 2,
        i = Math.floor((lerp(ax, bx, u) - BOX[0]) / k),
        j = Math.floor((lerp(az, bz, u) - BOX[1]) / k)
      if (i < 0 || j < 0 || i >= M || j >= M) continue
      const n = j * M + i,
        W = lerp(wa, wb, u)
      if (W > w[n]) {
        d[n] = 0
        w[n] = W
        t[n] = Math.min(t[n], lerp(ta, tb, u))
      }
    }
  // Two sweeps carry distance, width and time outwards from the cracks
  const pull = (n, m, s) => {
    const e = d[m] + s
    if (e < d[n]) {
      d[n] = e
      w[n] = w[m]
      t[n] = t[m] + s * k * 0.012
    }
  }
  for (let j = 1; j < M; j++)
    for (let i = 1; i < M - 1; i++) {
      const n = j * M + i
      pull(n, n - 1, 1)
      pull(n, n - M, 1)
      pull(n, n - M - 1, 1.41)
      pull(n, n - M + 1, 1.41)
    }
  for (let j = M - 2; j >= 0; j--)
    for (let i = M - 2; i > 0; i--) {
      const n = j * M + i
      pull(n, n + 1, 1)
      pull(n, n + M, 1)
      pull(n, n + M + 1, 1.41)
      pull(n, n + M - 1, 1.41)
    }
  for (let j = 0; j < M; j++)
    for (let i = 0; i < M; i++) {
      const n = j * M + i
      px[n * 4] = 255 * Math.exp((-d[n] * k) / 11) * clamp(0.35 + w[n] / 2.2)
      px[n * 4 + 1] = 255 * clamp((c.ground(BOX[0] + (i + 0.5) * k, BOX[1] + (j + 0.5) * k) - LOW) / HIGH)
      px[n * 4 + 2] = 255 * clamp(t[n] / LAST)
      px[n * 4 + 3] = 255
    }
  const x = new T.DataTexture(px, M, M)
  x.minFilter = x.magFilter = T.LinearFilter
  x.needsUpdate = true
  return x
}
// Shared by every patched material. on: 0 before lap 3, 1 when the light has turned. deep: grows along the lap.
const RIFT = {
  riftFlash: { value: 0.75 },
  riftMap: { value: null },
  riftGlow: { value: null },
  riftIce: { value: null },
  riftT: { value: -1 },
  riftOn: { value: 0 },
  riftDeep: { value: 0 },
  riftOne: { value: new T.Vector3(1, 1, 1) },
}
const COLD = `uniform sampler2D riftMap,riftIce;uniform float riftFlash,riftT,riftOn,riftDeep;varying vec3 vRift;
  uniform sampler2D riftGlow;
  // The sun counts for less, shade turns to deep blue, and the ocean lights the ice from inside
  vec3 cold(vec3 c,float k){float y=dot(c,vec3(.30,.55,.15));
    vec3 d=mix(c,y*vec3(.30,.86,1.62),.78)*mix(.40,.62,smoothstep(.35,.95,y));return mix(c,d,riftOn*k);}
  vec3 below(vec3 c,vec3 at,float far,float up,float snow,float cliff){
    vec4 g=texture2D(riftGlow,(at.xz-vec2(${BOX[0]}.,${BOX[1]}.))/${BOX[2]}.);
    float lit=smoothstep(-.1,.8,riftT-g.b*${LAST}.)*(.72+.38*riftDeep)*(1.-.45*far),h=at.y-(g.g*${HIGH}.+${LOW}.);
    vec3 a=texture2D(riftIce,at.xz*.031).rgb,b=texture2D(riftIce,vec2((at.x+at.z)*.045,at.y*.05)).rgb;
    // In the ground: pools of light under thin snow, veined by the old cracks. In cliffs: from the foot up, through the beds.
    float pool=g.r*g.r*(.25+1.1*a.b)*(1.-.55*a.g),foot=exp(-max(0.,h)/5.5)*(.35+.65*g.r)*(.35+.95*b.b)*(1.-.6*b.g)*(1.-.75*up);
    vec3 deep_=vec3(.00,.30,.42),near=vec3(.10,.86,.80);
    return c+lit*(snow*mix(deep_,near,g.r*g.r)*pool*.62+cliff*mix(deep_,near,exp(-max(0.,h)/2.6))*foot*1.05);}
  vec3 rift(vec3 c,vec3 at,float dist,float snow,float slope,float fog){
    vec4 f=texture2D(riftMap,(at.xz-vec2(${BOX[0]}.,${BOX[1]}.))/${BOX[2]}.);
    float age=riftT-f.a*${LAST}.,d=(f.r-.5)*${2 * FAR}.,u=f.g*${FAR}.,w=f.b*${FAR}.;
    // Most pixels are nowhere near a crack: leave before the detail is read. Gradients are taken first, they need every pixel.
    vec2 gx=dFdx(at.xz),gy=dFdy(at.xz);
    if(age<=0.||u>${FAR}.*.96||slope<.55)return c;
    vec3 n=textureGrad(riftIce,at.xz*.19,gx*.19,gy*.19).rgb,m=textureGrad(riftIce,at.xz*.047+.3,gx*.047,gy*.047).rgb;
    float along=(textureGrad(riftMap,(at.xz+gx-vec2(${BOX[0]}.,${BOX[1]}.))/${BOX[2]}.,vec2(0.),vec2(0.)).r-f.r)*${2 * FAR}.,down=(textureGrad(riftMap,(at.xz+gy-vec2(${BOX[0]}.,${BOX[1]}.))/${BOX[2]}.,vec2(0.),vec2(0.)).r-f.r)*${2 * FAR}.;
    d+=(n.r-.5)*min(.55,w*.9)+(m.r-.5)*min(.9,w*.8);
    float px=clamp(abs(along)+abs(down),.004,1.5);
    w*=smoothstep(0.,.45,age)*(.62+.38*smoothstep(.4,5.,age));
    float a=abs(d),in_=clamp((w-a)/px+.5,0.,1.)*min(1.,2.*w/px)*step(u,w+1.6),reach=exp(-dist/95.);
    // Light that comes up through the ice beside the crack, and the powder thrown out as it opens
    float near=max(0.,a-w);
    c+=vec3(.02,.30,.32)*exp(-near/mix(.45,2.2,snow))*smoothstep(.04,.3,w)*(.35+.65*riftDeep)*reach*(1.-fog)*step(u,w+3.8);
    c=mix(c,vec3(.93,.98,1.),exp(-near/(.10+.10*w))*(.35+.75*n.b)*smoothstep(1.1,0.,near/(.12+.35*w))*(1.-fog*.7)*smoothstep(.05,.30,w)*min(1.,(w+.12)/px));
    c=mix(c,vec3(.95,.99,1.),exp(-age*2.6)*exp(-near*1.1)*riftFlash);
    if(in_>.002){
      vec3 V=at-cameraPosition;vec2 h=V.xz/max(.03,-V.y);float hl=max(length(h),.001);
      float d2=(texture2D(riftMap,(at.xz+h/hl*.7-vec2(${BOX[0]}.,${BOX[1]}.))/${BOX[2]}.).r-.5)*${2 * FAR}.-(f.r-.5)*${2 * FAR}.;
      float k=clamp(d2/.7,-1.,1.)*hl,z=min((k>0.?w-d:w+d)/max(abs(k),.16),26.);
      vec2 hit=at.xz+h*z;vec3 wall=texture2D(riftIce,vec2((hit.x+hit.y)*.075,z*.11)).rgb,bits=texture2D(riftIce,vec2((hit.x-hit.y)*.21,z*.27)).rgb;
      vec3 ice=mix(vec3(.74,.92,1.),vec3(.12,.50,.74),smoothstep(0.,.25+1.2*w,z));
      ice=mix(ice,vec3(.006,.055,.12),smoothstep(.25+.5*w,1.2+5.*w,z));
      ice*=(.42+.80*wall.r)*(.60+.7*bits.r)*mix(.82,1.12,wall.b)*(k>0.?1.08:.80);
      // The ocean's own depth: blue-green, stronger the further the lap goes, lost with distance
      ice+=vec3(.04,.62,.60)*exp(-pow((z-2.-4.5*w)/(1.5+4.*w),2.))*smoothstep(.05,.6,w)*(.30+.70*riftDeep)*(.5+.8*wall.b)*(.25+.75*reach);
      c=mix(c,mix(ice,vec3(.02,.20,.26),smoothstep(.0,1.,fog)*.6),in_*(1.-.55*fog));
    }
    return c;
  }\n`

// Thin veneer with the fast line on the right of the bridge. The split beside it is cut into the ice.
function lane(c, clock) {
  const p = [],
    uv = [],
    ix = [],
    dist = [],
    start = 1272,
    step = c.size,
    j0 = Math.ceil(start / step)
  for (let j = j0; j * step < start + reach; j++) {
    const s = j * step,
      h = c.road.half(s)
    for (let k = 0; k <= 8; k++) {
      const x = h * (k / 4 - 1),
        v = c.at(s, x),
        a = p.length / 3
      p.push(v.x, v.y + 0.064, v.z)
      uv.push((1 + x) / 8, (s - start) / reach)
      dist.push(s)
      if (j !== j0 && k) ix.push(a - 10, a - 1, a - 9, a - 1, a, a - 9)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  geo.setIndex(ix)
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setAttribute('dist', new T.Float32BufferAttribute(dist, 1))
  return new T.Mesh(
    geo,
    new T.ShaderMaterial({
      uniforms: { map: { value: once('frost', frost) }, clock },
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      forceSinglePass: true,
      vertexShader: `attribute float dist;varying vec2 tc;varying float s,depth;
      void main(){tc=uv;s=dist;vec4 m=modelViewMatrix*vec4(position,1.);depth=-m.z;gl_Position=projectionMatrix*m;}`,
      fragmentShader: `uniform sampler2D map;uniform float clock;varying vec2 tc;varying float s,depth;
      void main(){
        float age=clock-(sqrt(2025.+48.*s)-45.)/24.;
        vec4 p=texture2D(map,tc);
        p.rgb+=vec3(.1,.5,.7)*exp(-max(age,0.)*3.);
        p.a*=smoothstep(0.,.5,age)*smoothstep(0.,.05,min(tc.y,1.-tc.y))*(1.-smoothstep(110.,190.,depth));
        gl_FragColor=p;
        #include <colorspace_fragment>
      }`,
    })
  )
}

// A plume in vacuum: grains leave the vent at one speed and fly on parabolas. Streaks run along time of flight, so they slow down
// towards the top as they should, and the same grains come back down outside as thin snow. One quad each.
const PLUMES = [
  // s, side, height, size, seconds after the front passed. Near ones are low enough to be seen whole.
  [72, -40, 24, 1, 0.2],
  [118, 60, 42, 1.3, 0.4],
  [205, 34, 22, 0.9, 0.3],
  [330, 120, 105, 2.6, 0.6],
  [415, 48, 30, 1.1, 0.3],
  [520, -56, 46, 1.4, 0.4],
  [610, 74, 64, 1.8, 0.5],
  [742, -44, 28, 1.1, 0.3],
  [845, 66, 52, 1.5, 0.4],
  [975, -62, 58, 1.6, 0.4],
  [1090, 46, 30, 1.1, 0.3],
  [1150, -150, 120, 2.8, 0.6],
  [1400, -105, 74, 2, 0.4],
  [1452, -44, 34, 1.2, 0.3],
  [1560, 62, 50, 1.5, 0.4],
  [1690, -48, 34, 1.2, 0.3],
  [1770, 80, 62, 1.8, 0.4],
]
PLUMES.push([286, -95, 150, 5.2, 0.8], [760, -120, 140, 4.8, 0.6], [1551, -62, 165, 5.0, 0.9])
const DUST = Array.from({ length: 17 }, (_, i) => 8 + i * 13) // where the front throws up powder on the road as it runs ahead of the player
function plumes(c, u) {
  const n = PLUMES.length + 2 + DUST.length + 4,
    at = new Float32Array(n * 4),
    kind = new Float32Array(n * 4)
  PLUMES.forEach(([s, x, h, r, late], i) => {
    const q = c.at(s, x)
    at.set([q.x, q.y - 1.5, q.z, front(s) + late], i * 4)
    kind.set([h, r, i * 0.37, 0], i * 4)
  })
  // Low curtains over both seams of the fast line, and two that go with the great slab (time from its start)
  seams.forEach((s, i) => {
    const q = c.at(s, line)
    at.set([q.x, q.y - 0.1, q.z, front(s) + 0.4], (PLUMES.length + i) * 4)
    kind.set([2.3, half * 0.9, i * 0.5, 1], (PLUMES.length + i) * 4)
  })
  DUST.forEach((s, i) => {
    const k = PLUMES.length + 2 + i,
      q = c.at(s, 1.6 * Math.sin(s * 0.045))
    at.set([q.x, q.y - 0.3, q.z, front(s) - 0.05], k * 4)
    kind.set([2.6 + 1.4 * Math.sin(i * 2.4), 0.8, i * 0.29, 3], k * 4)
  })
  const g = gapShape(c)
  ;[
    [-9, 9, 20, 1.1, 1.0],
    [-86, 3, 40, 2.0, 1.3],
    [-30, -13, 8, 2.4, 0.8],
    [-50, -12, 10, 2.6, 1.1],
  ].forEach(([v, o, h, w, late], i) => {
    const [x, z] = g.spot((g.lip(v, 1) + g.lip(v, -1)) / 2 + o, v),
      k = (n - 4 + i) * 4
    at.set([x, SLAB.sea - 1, z, late], k)
    kind.set([h, w, i * 0.7 + 0.2, 2], k)
  })
  const geo = new T.InstancedBufferGeometry()
  geo.setAttribute(
    'position',
    new T.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -1, 0.25, 0, 1, 0.25, 0, -1, 1, 0, 1, 1, 0], 3)
  )
  geo.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4, 4, 3, 5])
  geo.setAttribute('at', new T.InstancedBufferAttribute(at, 4))
  geo.setAttribute('kind', new T.InstancedBufferAttribute(kind, 4))
  const m = new T.Mesh(
    geo,
    new T.ShaderMaterial({
      uniforms: u,
      transparent: true,
      depthWrite: false,
      blending: T.CustomBlending,
      blendSrc: T.OneFactor,
      blendDst: T.OneMinusSrcAlphaFactor,
      side: T.DoubleSide,
      vertexShader: `attribute vec4 at,kind;uniform float t,slab;uniform vec3 sun;varying vec2 q;varying vec4 k;varying float age,side,back,fade;
      void main(){
        k=kind;bool slabs=kind.w>1.5&&kind.w<2.5;age=(slabs?slab:t)-at.w;float T_=sqrt(2.*kind.x/${G}),wide=kind.w>.5&&kind.w<1.5?kind.y+.4:kind.y*(1.+3.6*T_);
        vec3 b=at.xyz-cameraPosition;b.y=0.;float l=length(b);b/=l;vec3 r=vec3(-b.z,0.,b.x);
        q=vec2(position.x*wide,position.y*kind.x);side=dot(r,sun);back=max(0.,dot(b,sun));back*=back;
        fade=(1.-.35*smoothstep(200.,520.,l))*smoothstep(3.,12.,l);
        gl_Position=age>0.&&(!slabs||slab>0.)&&(kind.w<2.5||age<1.6)?projectionMatrix*viewMatrix*vec4(at.xyz+r*q.x+vec3(0.,q.y,0.),1.):vec4(2.,2.,2.,1.);}`,
      fragmentShader: `uniform sampler2D map;varying vec2 q;varying vec4 k;varying float age,side,back,fade;
      void main(){
        float H=k.x,T_=sqrt(2.*H/${G}),root=sqrt(max(0.,1.-q.y/H)),up=T_*(1.-root),down=T_*(1.+root);
        bool low=k.w>.5&&k.w<1.5;
        // Rising: thin at the vent, fanning out with time of flight
        float w1=low?k.y:k.y*(.30+1.55*up),x1=q.x/w1,w2=low?k.y*1.1:k.y*(.7+1.6*down),x2=q.x/w2;
        float jets=texture2D(map,vec2(x1*.21+k.z,(up-age)*.17)).r,fine=texture2D(map,vec2(x1*.83+k.z*3.,(up-age)*.42)).g;
        float core=exp(-x1*x1*(low?1.1:2.4))*smoothstep(1.,.86,abs(q.x)/(low?k.y+.4:k.y*(1.+3.6*T_)));
        float grain=texture2D(map,vec2(x1*1.9+k.z*7.,(up-age)*.9)).g;
        float a1=core*mix(.25+1.5*jets*jets+1.1*jets*fine,.10+1.5*jets*fine+2.2*grain*jets,smoothstep(.2,1.6,up))*(low?.5:1.8/(1.+.13*up*up))*smoothstep(0.,.35,age-up)*(.35+.65*root);
        float snow=texture2D(map,vec2(x2*.61+k.z*5.,(down-age)*.21)).g;snow*=texture2D(map,vec2(x2*1.9+k.z,(down-age)*.63)).g;
        float a2=low?0.:exp(-x2*x2*2.6)*(.10+1.5*snow*snow*2.)*smoothstep(0.,.6,age-down)*.62*smoothstep(1.,.7,q.y/H);
        float big=smoothstep(3.2,4.4,k.y);a1*=mix(1.,.30+1.5*jets*fine+.75*grain,big);a2*=1.+.6*big;float a=clamp(a1+a2,0.,1.)*fade*(k.w>2.5?smoothstep(1.5,.2,age)*.8:1.);
        // Sunlit on one side, shaded on the other; bright against the sun, a trace of Jupiter's light on the far side
        float lit=clamp(.55+.62*x1*side+.25*(1.-abs(side)),.0,1.);
        vec3 c=mix(vec3(.12,.36,.58),vec3(.86,.95,1.),smoothstep(0.,.9,lit));c+=vec3(.16,.19,.20)*back*(.4+.6*jets);c+=vec3(.16,.10,.05)*(1.-lit);
        c=mix(c,vec3(.25,.98,.95),(.45+.2*big)*exp(-q.y/(5.+9.*big))*(low?0.:1.));
        gl_FragColor=vec4(min(c,vec3(1.05))*a,a*.86);}`,
    })
  )
  m.frustumCulled = false
  m.renderOrder = 6
  return m
}
// Two sorts of streak: R broad jets, G single grains
function streaks() {
  const n = 256,
    m = n - 1,
    r = random(919),
    px = new Uint8Array(n * n * 2),
    layer = (fx, fy) => {
      const g = Float32Array.from({ length: fx * fy }, r)
      return (x, y) => {
        const u = (x * fx) / n,
          v = (y * fy) / n,
          i = u | 0,
          j = v | 0,
          a = ease(u - i),
          b = ease(v - j),
          q = (i, j) => g[(j % fy) * fx + (i % fx)]
        return lerp(lerp(q(i, j), q(i + 1, j), a), lerp(q(i, j + 1), q(i + 1, j + 1), a), b)
      }
    }
  const A = layer(9, 3),
    B = layer(26, 7),
    C = layer(64, 20)
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++)
      px[(y * n + x) * 2] = 255 * clamp((0.5 * A(x, y) + 0.32 * B(x, y) + 0.26 * C(x, y) - 0.2) * 1.45)
  const f = new Float32Array(n * n)
  for (let i = 0; i < 2600; i++) {
    const x = (r() * n) | 0,
      y = (r() * n) | 0,
      l = 2 + 7 * r(),
      b = 0.35 + 0.65 * r() ** 2
    for (let k = 0; k < l; k++) {
      const q = ((y + k) & m) * n + x
      f[q] = Math.max(f[q], b * (1 - (k / l) * 0.6))
      f[q - x + ((x + 1) & m)] = Math.max(f[q - x + ((x + 1) & m)], b * 0.4)
    }
  }
  for (let i = 0; i < n * n; i++) px[i * 2 + 1] = 255 * clamp(0.16 * C(i & m, i >> 8) + f[i])
  const t = new T.DataTexture(px, n, n, T.RGFormat)
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.magFilter = T.LinearFilter
  t.minFilter = T.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.unpackAlignment = 1
  t.needsUpdate = true
  return t
}
// Fine crystals that fall back all along the lap, in a box that moves with the camera
function snowfall(u) {
  const r = random(77),
    n = 900,
    p = new Float32Array(n * 3),
    k = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    p.set([r(), r(), r()], i * 3)
    k.set([r(), r() ** 3, r()], i * 3)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(p, 3))
  g.setAttribute('kind', new T.BufferAttribute(k, 3))
  const m = new T.Points(
    g,
    new T.ShaderMaterial({
      uniforms: u,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `attribute vec3 kind;uniform float t,light,high;uniform vec3 sun;varying float a;
      void main(){vec3 size=vec3(70.,34.,70.),o=position*size;o.y-=t*(1.6+1.8*kind.x);o.xz+=vec2(.5,.3)*t*(kind.z-.5);
        vec3 c=cameraPosition,v=mod(o-c,size)-size*.5+c;vec4 e=viewMatrix*vec4(v,1.);float d=-e.z;
        a=light*(.35+.65*kind.y)*(1.-smoothstep(20.,35.,d))*smoothstep(2.,6.,d)*(.30+1.5*pow(.5+.5*sin(t*(3.+6.*kind.x)+kind.z*40.),9.))*(.55+1.6*pow(max(0.,dot(normalize((v-c).xz),normalize(sun.xz))),4.));
        gl_PointSize=clamp(high*(.010+.026*kind.y)/max(d,.5),1.2,high*.006);gl_Position=projectionMatrix*e;}`,
      fragmentShader: `varying float a;void main(){vec2 p=gl_PointCoord*2.-1.;float k=max(0.,1.-dot(p,p));gl_FragColor=vec4(vec3(.80,.93,1.),k*k*a);}`,
    })
  )
  m.frustumCulled = false
  m.renderOrder = 7
  return m
}
// Open sky only: the haze goes and the sky darkens, Jupiter stays as it is, with the wide ring that moonlight makes in ice crystals
function heaven(u) {
  const m = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms: u,
      transparent: false,
      depthWrite: false,
      blending: T.CustomBlending,
      blendSrc: T.OneFactor,
      blendDst: T.SrcAlphaFactor,
      vertexShader: `varying vec3 ray;void main(){vec4 e=vec4((position.x+projectionMatrix[2][0])/projectionMatrix[0][0],(position.y+projectionMatrix[2][1])/projectionMatrix[1][1],-1.,0.);ray=transpose(mat3(viewMatrix))*e.xyz;gl_Position=vec4(position.xy,1.,1.);}`,
      fragmentShader: `uniform vec3 jove,sun;uniform float light;varying vec3 ray;
      void main(){vec3 r=normalize(ray);float a=acos(clamp(dot(r,jove),-1.,1.)),k=1.-smoothstep(.085,.13,a);
        float ring=smoothstep(.355,.378,a)*exp(-max(0.,a-.378)*15.),pale=exp(-abs(a-.374)*90.);
        float up=smoothstep(-.02,.35,r.y);
        vec3 c=vec3(.62,.80,.95)*ring*.10+vec3(.95,.70,.45)*pale*.05;c+=vec3(.95,.78,.58)*exp(-max(0.,a-.10)*13.)*.13*(1.-k);
        c+=vec3(.02,.30,.34)*exp(-max(r.y,0.)*15.)*.55;
        // The 22 degree halo: sharp and warm inside, soft and blue outside, brightest at its foot. And the pillar under the sun.
        float b=acos(clamp(dot(r,sun),-1.,1.)),turn=atan(r.x*sun.z-r.z*sun.x,r.x*sun.x+r.z*sun.z),e=asin(clamp(r.y,-1.,1.)),foot=exp(-turn*turn*9.);
        float halo=smoothstep(.345,.395,b)*exp(-max(0.,b-.395)*16.)*.8;
        c+=(vec3(.60,.86,1.)*halo+vec3(1.,.72,.45)*exp(-abs(b-.383)*60.)*.35)*(.07+.42*foot);
        c+=vec3(.80,.93,1.)*exp(-turn*turn*900.)*exp(-abs(e-.477)*3.2)*.46+vec3(.55,.80,1.)*exp(-b*6.)*.45;
        gl_FragColor=vec4(c*light,mix(1.,mix(mix(.34,.20,up),1.,k),light));}`,
    })
  )
  m.frustumCulled = false
  m.renderOrder = 40
  return m
}

// The moment to remember. Left of the bridge the crevasse is open for 88 metres. As the pack comes up to it, the ocean wells up
// to the brim and a plate of the shelf as long as six trucks is pushed out of it. The edge towards the road rises, so that one
// looks at its wet underside, and water and broken ice pour off it.
const SLAB = { v: -47, long: 66, wide: 32, thick: 13, sea: 4.4 }
function slab(c, u) {
  const r = random(2203),
    g = gapShape(c),
    mid = (v) => (g.lip(v, 1) + g.lip(v, -1)) / 2,
    [x, z] = g.spot(mid(SLAB.v) - 2, SLAB.v),
    a = c.at(g.g.s).a
  // Local x runs along the crack towards the bridge, z towards the driver who arrives, y up
  const V = [Math.cos(a), Math.sin(a)],
    U = [Math.sin(a), -Math.cos(a)],
    D = [V[0] - g.g.slant * U[0], V[1] - g.g.slant * U[1]],
    l = Math.hypot(...D),
    yaw = -Math.atan2(D[1], D[0])
  const pose = (o, k) => {
    const calm = motion?.matches,
      q = Math.max(0, k - 0.35),
      rise = calm ? ease(q / 4.5) : 1 - Math.exp(-0.85 * q) * (Math.cos(1.05 * q) + 0.8 * Math.sin(1.05 * q)),
      tip = ease(q / (calm ? 6 : 4.4)),
      sway = calm ? 0 : Math.exp(-q * 0.16)
    o.scale.setScalar(1)
    o.position.set(x, SLAB.sea + lerp(-19, 5.2, rise), z)
    o.rotation.set(
      -0.3 * tip - 0.035 * Math.sin(q * 0.9) * sway,
      yaw,
      0.25 * tip + 0.03 * Math.sin(q * 0.7 + 1) * sway,
      'YXZ'
    )
  }
  // Outline of a broken plate and the rings of its edge: beds that stand proud or were torn away
  const n = 19,
    foot = Array.from({ length: n }, (_, i) => {
      const q = ((i + 0.6 * (r() - 0.5)) * TAU) / n,
        k = 0.78 + 0.3 * r(),
        X = Math.cos(q),
        Y = Math.sin(q),
        s = Math.max(Math.abs(X), Math.abs(Y)) ** 0.65
      return [(((X / s) * SLAB.long) / 2) * k, (((Y / s) * SLAB.wide) / 2) * k]
    })
  const ys = [0, -0.07, -0.3, -0.37, -0.7, -0.78, -1].map((y) => y * SLAB.thick),
    out = [0.96, 1, 0.95, 1.02, 0.95, 0.99, 0.84],
    pos = [],
    nor = []
  const top = foot.map(() => (r() - 0.5) * 2.6),
    rough = ys.map((_, j) =>
      foot.map(() => [1 + (j ? 0.12 : 0.02) * (r() - 0.5), (j > 1 ? 0.12 : 0) * (r() - 0.5) * SLAB.thick])
    )
  const pt = (i, j) => {
    i %= n
    const f = foot[i],
      [k, h] = rough[j][i]
    return [f[0] * out[j] * k, ys[j] + h + (j < 2 ? top[i] : 0), f[1] * out[j] * k]
  }
  const tri = (A, B, C) => {
    const e = [0, 1, 2].map((i) => B[i] - A[i]),
      f = [0, 1, 2].map((i) => C[i] - A[i])
    let N = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]
    const l = Math.hypot(...N) || 1
    N = N.map((q) => q / l)
    for (const p of [A, B, C]) {
      pos.push(...p)
      nor.push(...N)
    }
  }
  const last = ys.length - 1,
    keel = foot.map((_, i) => {
      const p = pt(i, last)
      return [p[0] * 0.5, -SLAB.thick * (1.02 + 0.34 * r()), p[2] * 0.5]
    })
  for (let i = 0; i < n; i++) {
    for (let j = 1; j < ys.length; j++) {
      const A = pt(i, j - 1),
        B = pt(i + 1, j - 1),
        C = pt(i + 1, j),
        E = pt(i, j)
      tri(A, B, C)
      tri(A, C, E)
    }
    tri([1.5, 0.9, -1], pt(i + 1, 0), pt(i, 0))
    const A = pt(i, last),
      B = pt(i + 1, last),
      C = keel[(i + 1) % n],
      E = keel[i]
    tri(A, B, C)
    tri(A, C, E)
    tri(E, C, [2, -SLAB.thick * 1.2, 1])
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('normal', new T.Float32BufferAttribute(nor, 3))
  const berg = new T.Mesh(
    geo,
    new T.ShaderMaterial({
      uniforms: { ...u, ice: RIFT.riftIce },
      side: T.DoubleSide,
      vertexShader: `varying vec3 at,l,nn,ln;varying float d;void main(){l=position;ln=normal;vec4 w=modelMatrix*vec4(position,1.);at=w.xyz;nn=mat3(modelMatrix)*normal;vec4 e=viewMatrix*w;d=-e.z;gl_Position=projectionMatrix*e;}`,
      fragmentShader: `uniform sampler2D ice,map;uniform vec3 sun,fogColor;uniform float slab,t;varying vec3 at,l,nn,ln;varying float d;
      void main(){
        vec3 V=normalize(cameraPosition-at),N=normalize(nn);if(dot(N,V)<0.)N=-N;
        float up=smoothstep(.72,.86,abs(ln.y))*step(-3.,l.y),under=smoothstep(-.7*${SLAB.thick}.,-1.*${SLAB.thick}.,l.y),s=max(0.,dot(N,sun));
        vec2 q=abs(ln.y)>.6?l.xz/19.:vec2((abs(ln.x)>abs(ln.z)?l.z:l.x)/23.,l.y/19.);
        vec3 a=texture2D(ice,q).rgb,b=texture2D(ice,q*2.7+.37).rgb,w=texture2D(ice,q*.31+.11).rgb;
        float bed=smoothstep(.40,.64,texture2D(ice,vec2(q.x*.12+l.y*.004,l.y/27.)).b*.8+a.b*.2);
        vec3 c=mix(mix(vec3(.012,.13,.26),vec3(.10,.40,.58),bed*.75+.25*w.r),mix(vec3(.18,.68,.86),vec3(.86,.97,1.),bed),s)*(.55+.65*a.r)*(.78+.42*b.r);
        c=mix(c,vec3(.01,.09,.20),a.g*.85*(1.-.5*under));
        // The underside was in the ocean until now: clear turquoise, wet, with the light of the water playing over it
        vec2 k=at.xz*.075;float play=texture2D(ice,k+vec2(t*.021,-t*.013)).b*texture2D(ice,k*1.7-vec2(t*.017,t*.011)).b;
        c=mix(c,mix(vec3(.01,.25,.36),vec3(.16,.92,.88),clamp(.05+.55*w.r*b.r+2.2*play*play,0.,1.))*(1.-.6*a.g),under*.86);
        c+=vec3(.02,.36,.36)*exp(-max(0.,at.y-${SLAB.sea})/4.5)*(.35+.7*b.r)*(1.-up);
        c+=vec3(.04,.22,.26)*exp(l.y/1.6)*(1.-up)*(.4+.8*a.r);
        vec3 H=normalize(V+sun);c+=vec3(.75,.95,1.)*pow(max(0.,dot(normalize(N+(b-.5)*.5),H)),42.)*.8*(1.-up);
        c=mix(c,vec3(.66,.86,1.)*(.55+.55*s)*(.86+.16*w.r),up);
        // Water in sheets while it rises, later only threads
        vec3 f=texture2D(map,vec2((l.x+l.z)*.014,l.y*.014+slab*.19)).rgb;float run=smoothstep(.42,.80,f.r)*(.45+.55*texture2D(map,vec2((l.x+l.z)*.05,l.y*.03+slab*.36)).r);
        c=mix(c,vec3(.78,.97,1.),run*(1.-up)*(.10+.50*exp(-max(0.,slab-2.6)*.4)));
        gl_FragColor=vec4(mix(c,fogColor,smoothstep(120.,460.,d)*.6),1.);}`,
    })
  )
  berg.renderOrder = 1
  berg.frustumCulled = false
  berg.scale.setScalar(1e-5) // nothing to see in the warm-up frames; pose() gives it its size
  // Water that falls from the lower edge: strips that hang from the plate and end in the sea
  const e = [],
    tc = [],
    ix = []
  let run = 0
  for (let i = 0; i <= n; i++) {
    const p = pt(i, 5),
      o = pt(i + n - 1, 5)
    run += i ? Math.hypot(p[0] - o[0], p[2] - o[2]) : 0
    for (const w of [0, 1]) {
      e.push(...p)
      tc.push(run, w)
    }
    if (i) {
      const k = i * 2
      ix.push(k - 2, k - 1, k, k, k - 1, k + 1)
    }
  }
  const fg = new T.BufferGeometry()
  fg.setAttribute('position', new T.Float32BufferAttribute(e, 3))
  fg.setAttribute('uv', new T.Float32BufferAttribute(tc, 2))
  fg.setIndex(ix)
  const falls = new T.Mesh(
    fg,
    new T.ShaderMaterial({
      uniforms: u,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      blending: T.CustomBlending,
      blendSrc: T.OneFactor,
      blendDst: T.OneMinusSrcAlphaFactor,
      vertexShader: `varying vec2 q;varying float fall;void main(){vec4 w=modelMatrix*vec4(position,1.);float h=max(0.,w.y-${SLAB.sea});w.y=mix(w.y,min(w.y,${SLAB.sea}),uv.y);q=vec2(uv.x,uv.y);fall=h*uv.y;gl_Position=projectionMatrix*viewMatrix*w;}`,
      fragmentShader: `uniform sampler2D map;uniform float slab;varying vec2 q;varying float fall;void main(){
        float T_=sqrt(2.*max(fall,0.)/${G}),n=texture2D(map,vec2(q.x*.021,(T_-slab)*.16)).r,f=texture2D(map,vec2(q.x*.083,(T_-slab)*.33)).r,g=texture2D(map,vec2(q.x*.21,(T_-slab)*.8)).g;
        float a=smoothstep(.40,.86,n*.75+f*.38)*.95+g*.55*smoothstep(.3,.6,n);a*=smoothstep(.45,1.3,slab)*(.30+.70*exp(-max(0.,slab-4.)*.22))/(1.+.35*T_);
        gl_FragColor=vec4(mix(vec3(.50,.93,.98),vec3(.96,1.,1.),f)*a,a*.8);}`,
    })
  )
  falls.renderOrder = 6
  falls.frustumCulled = false
  berg.add(falls)
  // The sea: black water lit from far below. It stands just under the lower of the two lips; on the open side a wall holds it.
  const brim = (v, q) => {
      const [X, Z] = g.spot(g.lip(v, q) + q * 1.5, v)
      return c.ground(X, Z)
    },
    level = (v) => Math.min(SLAB.sea, brim(v, -1) - 1, lerp(brim(v, 1) - 0.8, 99, ease((-v - 13) / 6)))
  const w = [],
    rim = [],
    si = [],
    K = 8
  let rows = 0
  for (let v = -84; v <= 40; v += 4) {
    const y = level(v)
    for (let k = 0; k <= K; k++) {
      const e = Math.abs((k / K) * 2 - 1),
        [X, Z] = g.spot(lerp(mid(v), k < K / 2 ? g.lip(v, -1) : g.lip(v, 1), e * 1.06), v)
      w.push(X, y, Z)
      rim.push((1 - e) * g.wide(v))
      if (rows && k) {
        const i = rows * (K + 1) + k
        si.push(i - K - 2, i - K - 1, i - 1, i - 1, i - K - 1, i)
      }
    }
    rows++
  }
  const wg = new T.BufferGeometry()
  wg.setAttribute('position', new T.Float32BufferAttribute(w, 3))
  wg.setAttribute('rim', new T.Float32BufferAttribute(rim, 1))
  wg.setIndex(si)
  const sea = new T.Mesh(
    wg,
    new T.ShaderMaterial({
      uniforms: { ...u, mid: { value: new T.Vector4(x, z, D[0] / l, D[1] / l) } },
      side: T.DoubleSide,
      vertexShader: `attribute float rim;uniform float sea,slab,t;uniform vec4 mid;varying vec3 at;varying float shore;void main(){at=position;shore=rim;float r=length(at.xz-mid.xy);
      at.y+=sea+.55*sin(r*.33-t*1.9)*exp(-r*.018)*(.35+.65*exp(-max(0.,slab-3.)*.25));gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);}`,
      fragmentShader: `uniform sampler2D map;uniform float t,slab;uniform vec3 sun;uniform vec4 mid;varying vec3 at;varying float shore;
      // Slow swell in low gravity: three long waves and two layers of ripples that drift across each other
      vec2 wave(vec2 p,vec2 d,float k,float w,float h){return d*k*h*cos(dot(p,d)*k-t*w);}
      void main(){vec2 p=at.xz;
        vec2 s=wave(p,vec2(.86,.51),.42,.85,.17)+wave(p,vec2(-.38,.92),.71,1.1,.09)+wave(p,vec2(.99,-.10),1.25,1.5,.045);
        float n=texture2D(map,p*vec2(.020,.045)+vec2(t*.008,s.x*.05)).r,m=texture2D(map,p.yx*vec2(.034,.075)-vec2(t*.011,s.y*.05)).r;
        s+=(vec2(n,m)-.5)*.34;
        vec2 o=p-mid.xy;vec2 k=vec2(dot(o,mid.zw)/${(SLAB.long / 2).toFixed(1)},dot(o,vec2(-mid.w,mid.z))/${(SLAB.wide / 2).toFixed(1)});float e=length(k);
        vec3 V=normalize(cameraPosition-at),N=normalize(vec3(-s.x,1.,-s.y));
        float f=pow(1.-max(0.,dot(V,N)),4.),in_=max(0.,dot(V,N));
        // Black depth, light from the ice edge and from under the plate, a dim mirror of the horizon on the slopes
        vec3 c=vec3(.002,.020,.032)+vec3(.01,.20,.23)*in_*in_*n;
        c+=vec3(.02,.46,.46)*(exp(-shore/1.6)*(.45+.55*m)+.42*exp(-shore/7.)*(.3+.9*n)*(.6+.8*smoothstep(-.12,.2,s.x))+.9*exp(-max(0.,e-1.)*3.2)*(.5+.6*n))*(.55+.45*in_);
        float face_=dot(s,normalize(cameraPosition.xz-p));c+=vec3(.05,.30,.38)*(.25+f)*(.14+1.75*smoothstep(-.02,.20,face_)*(.55+.7*n));
        // Glints: thin, broken, only on the crests
        c+=vec3(.55,.88,1.)*(smoothstep(.09,.17,s.x*.7+s.y*.7)*smoothstep(.56,.70,n*.5+m*.6)*.30+pow(max(0.,dot(reflect(-V,N),sun)),90.)*smoothstep(.5,.8,m)*.7);
        // Foam where the plate stirs it
        c=mix(c,vec3(.70,.93,.98),clamp(exp(-pow((e-1.05)*4.5,2.))*smoothstep(.35,.8,n*.6+m*.6)*(.25+.75*exp(-max(0.,slab-3.)*.18)),0.,1.)*.8);
        gl_FragColor=vec4(c,1.);}`,
    })
  )
  sea.frustumCulled = false
  sea.renderOrder = 1
  // Blocks that break off the rising edge. Each knows when and where it lets go, so it needs nothing per frame.
  const m = 64,
    drift = 38,
    from = new Float32Array((m + drift) * 4),
    go = new Float32Array((m + drift) * 4),
    o = new T.Object3D(),
    p = new T.Vector3()
  for (let i = 0; i < m; i++) {
    const late = 0.9 + 4.6 * r() ** 1.4,
      f = pt(Math.floor(r() * n * 0.5 + n * 0.97) % n, 1 + ((r() * 5) | 0))
    pose(o, late)
    o.updateMatrix()
    p.set(...f).applyMatrix4(o.matrix)
    from.set([p.x, p.y, p.z, late], i * 4)
    const k = 1.5 + 3 * r()
    go.set(
      [
        -U[0] * k + V[0] * (r() - 0.3) * 2.5,
        0.5 + 2.4 * r(),
        -U[1] * k + V[1] * (r() - 0.3) * 2.5,
        0.35 + 1.75 * r() ** 2.5,
      ],
      i * 4
    )
  }
  for (let i = 0; i < drift; i++) {
    const v = i < 29 ? lerp(13, 38, (i + r()) / 29) : lerp(-13, -26, (i - 29 + r()) / 9),
      e = (r() * 2 - 1) * 0.8,
      [X, Z] = g.spot(lerp(mid(v), g.lip(v, e < 0 ? -1 : 1), Math.abs(e)), v)
    from.set([X, level(v), Z, -1], (m + i) * 4)
    go.set([r() * 7, 0, r() * 6, 0.45 + 1.5 * r() ** 1.8], (m + i) * 4)
  }
  const base = new T.IcosahedronGeometry(1, 0),
    bg = new T.InstancedBufferGeometry()
  bg.setAttribute('position', base.attributes.position)
  bg.setAttribute('normal', base.attributes.normal)
  bg.setAttribute('from', new T.InstancedBufferAttribute(from, 4))
  bg.setAttribute('go', new T.InstancedBufferAttribute(go, 4))
  const bits = new T.Mesh(
    bg,
    new T.ShaderMaterial({
      uniforms: u,
      vertexShader: `attribute vec4 from,go;uniform float slab,t,sea;varying vec3 n;varying float y;
      void main(){float k=slab-from.w,q=k*(1.+2.*fract(go.x*7.3))+go.w*9.;mat3 R=mat3(cos(q),0.,-sin(q),0.,1.,0.,sin(q),0.,cos(q))*mat3(1.,0.,0.,0.,cos(q*.8),sin(q*.8),0.,-sin(q*.8),cos(q*.8));
        bool swim=from.w<0.;if(swim){q=go.x+t*.05*(go.z-3.);R=mat3(cos(q),0.,-sin(q),.07*sin(t*.8+go.z),1.,0.,sin(q),0.,cos(q));}
        vec3 p=from.xyz+go.xyz*k-vec3(0.,${(G / 2).toFixed(2)}*k*k,0.);if(swim)p=from.xyz+vec3(.5*sin(t*.11+go.z),sea+.16*sin(t*1.1+go.x)+.10,.5*cos(t*.13+go.x));n=R*normal;y=position.y;
        gl_Position=(swim?slab>=0.:k>0.&&p.y>${SLAB.sea}-3.)?projectionMatrix*viewMatrix*vec4(p+R*(position*(swim?vec3(1.5,.30,1.1):vec3(1.,.62,.8)))*go.w,1.):vec4(2.,2.,2.,1.);}`,
      fragmentShader: `uniform vec3 sun;varying vec3 n;varying float y;void main(){vec3 N=normalize(n);float s=max(0.,dot(N,sun));
        gl_FragColor=vec4(mix(vec3(.05,.42,.56),vec3(.90,.98,1.),s*.9+.1)+vec3(.0,.22,.22)*max(0.,-N.y),1.);}`,
    })
  )
  bits.frustumCulled = false
  bits.renderOrder = 1
  return [berg, sea, bits, pose]
}

export class Fracture {
  constructor(scene, c, state) {
    this.scene = scene
    this.state = state
    this.c = c
    this.clock = { value: -1 }
    this.rumble = 0
    this.warm = 2
    this.fog = scene.fog.color.clone()
    this.dark = new T.Color(0x0b3044)
    scene.traverse((m) => {
      if (m.name === 'Europa ice') RIFT.riftIce.value = m.material.map
    })
    RIFT.riftMap.value = once('map', () => crackMap(c))
    RIFT.riftGlow.value = once('glow', () => glowMap(c))
    const u = (this.u = {
      t: { value: 0 },
      slab: { value: -1 },
      sea: { value: -26 },
      light: { value: 0 },
      high: { value: 900 },
      sun: { value: SUN },
      jove: { value: JOVE },
      map: { value: once('streaks', streaks) },
      fogColor: { value: scene.fog.color },
    })
    this.group = new T.Group()
    ;[this.berg, this.sea, this.bits, this.pose] = slab(c, u)
    this.snow = snowfall(u)
    this.group.add(lane(c, this.clock), plumes(c, u), this.snow, heaven(u), this.berg, this.sea, this.bits)
    scene.add(this.group)
    this.was = []
    this.karts = []
    this.patch()
  }
  patch() {
    const lit = new Map()
    for (const o of this.scene.children)
      if (o !== this.group)
        o.traverse((m) => {
          const a = m.material
          if (!a || a.transparent) return
          if (a.isShaderMaterial) {
            if (a.uniforms.team) {
              if (!this.karts.some((k) => k.u === a.uniforms))
                this.karts.push({ u: a.uniforms, m, was: null })
              return
            }
            if (!a.uniforms.fogColor) return
            if (!a.userData.rift) {
              a.userData.rift = true
              Object.assign(a.uniforms, { riftOne: RIFT.riftOne })
              a.fragmentShader =
                'uniform vec3 riftOne;\n' +
                a.fragmentShader.replace(
                  '#include <fog_fragment>',
                  '#include <fog_fragment>\ngl_FragColor.rgb*=riftOne;'
                )
              a.needsUpdate = true
            }
            return
          }
          if (
            !a.isMeshBasicMaterial ||
            !m.isMesh ||
            m.userData.h !== undefined ||
            a.color.getHex() !== 0xffffff
          )
            return // cells and lamps keep their colours
          const ice = m.name === 'Europa ice',
            ground = /^(ground|shoulder)/.test(a.name),
            road = /^road/.test(a.name),
            cut = ice || ground || road
          if (!lit.has(a)) {
            const b = a.clone(),
              was = a.onBeforeCompile,
              key = a.customProgramCacheKey()
            b.onBeforeCompile = (s, gl) => {
              was.call(a, s, gl)
              Object.assign(s.uniforms, RIFT, HOLE)
              s.vertexShader =
                'varying vec3 vRift;varying float vGone;' +
                HOLEV +
                '\n' +
                s.vertexShader.replace(
                  '#include <project_vertex>',
                  `#include <project_vertex>\nvRift=(modelMatrix*vec4(transformed,1.)).xyz;vGone=0.;
            if(holeT>=0.){vec4 h_=hole(vRift.xz);vGone=h_.y;float d_=h_.x*9.*smoothstep(0.,1.6,holeT)+(h_.y>.5&&holeT<2.2?2.6*holeT*holeT:0.);mvPosition.xyz-=mat3(viewMatrix)*vec3(0.,d_,0.);gl_Position=projectionMatrix*mvPosition;vRift.y-=d_;}`
                )
              s.fragmentShader =
                'varying float vGone;' +
                HOLEV +
                COLD +
                s.fragmentShader
                  .replace(
                    'void main() {',
                    'void main() {\nif(holeT>=0.?hole(vRift.xz).y>.5&&(holeT>2.2||vRift.y<-40.):holeO>.5&&hole(vRift.xz).z>.5)discard;'
                  )
                  .replace(
                    '#include <dithering_fragment>',
                    `if(riftOn>0.||riftT>=0.){
              ${road || ice || ground ? '' : 'float hi_=max(gl_FragColor.r,max(gl_FragColor.g,gl_FragColor.b)),paint_=smoothstep(.40,.75,(hi_-min(gl_FragColor.r,min(gl_FragColor.g,gl_FragColor.b)))/max(hi_,.02))*step(gl_FragColor.b,gl_FragColor.r);'}
              gl_FragColor.rgb=cold(gl_FragColor.rgb,${road ? '.45' : ice || ground ? '1.' : '.66*(1.-paint_)'});
              float far_=smoothstep(fogNear,fogFar,vFogDepth),up_=abs(normalize(cross(dFdx(vRift),dFdy(vRift))).y);
              ${road ? '' : 'gl_FragColor.rgb=below(gl_FragColor.rgb,vRift,far_,smoothstep(.55,.9,up_),' + (ground ? '1.' : ice ? '.75*smoothstep(.55,.9,up_)' : '0.') + ',' + (ice ? '1.' : ground ? '0.' : '.22') + ');'}
              ${cut ? `gl_FragColor.rgb=rift(gl_FragColor.rgb,vRift,vFogDepth,${road ? '0.' : '1.'},${ice ? 'up_' : '1.'},far_);` : ''}
            }
            #include <dithering_fragment>`
                  )
            }
            b.customProgramCacheKey = () => 'rift' + cut + ice + road + !a.map + key
            lit.set(a, b)
          }
          this.was.push([m, a])
          m.material = lit.get(a)
        })
  }
  draw(high = innerHeight * Math.min(devicePixelRatio, 2)) {
    // height of the drawing buffer, for the size of points
    const t = this.state.t,
      on = t >= 0,
      { u } = this
    const calm = motion?.matches
    RIFT.riftFlash.value = calm ? 0.35 : 0.75
    this.snow.visible = !calm && !this.scene.userData.lean
    this.group.visible = on || this.warm > 0
    this.clock.value = t
    if (this.warm > 0) this.warm--
    const light = on ? ease(t / (calm ? 6 : 2.6)) : 0
    RIFT.riftT.value = t
    RIFT.riftOn.value = light
    RIFT.riftDeep.value = on ? ease(t / 36) : 0
    u.t.value = Math.max(0, t)
    u.light.value = light
    u.high.value = high
    RIFT.riftOne.value.set(lerp(1, 0.58, light), lerp(1, 0.76, light), lerp(1, 0.9, light))
    this.scene.fog.color.copy(this.fog).lerp(this.dark, light * 0.92)
    if (!on) {
      this.rumble = 0
      this.berg.visible = this.sea.visible = this.bits.visible = this.warm > 0
      return
    }
    // The slab waits for the player (rules clock, so a skipped frame changes nothing)
    const k = (this.state.slabAt ?? null) === null ? -1 : t - this.state.slabAt,
      show = k >= 0
    this.berg.visible = this.sea.visible = this.bits.visible = show
    u.slab.value = k
    if (show) {
      this.pose(this.berg, k)
      u.sea.value = lerp(-26, 0, ease(k / 1.7))
    }
    this.rumble = calm
      ? 0
      : clamp(
          0.55 * Math.exp(-t * 1.1) +
            (show ? 0.8 * ease((k - 0.3) / 0.8) * Math.exp(-Math.max(0, k - 2) * 0.6) : 0)
        )
    this.near = show ? ease(k / 2) * (1 - ease((k - 7) / 4)) : 0
    this.relight(light)
  }
  relight(k) {
    for (const q of this.karts) {
      const o = (q.was ??= Object.fromEntries(
          ['side', 'high', 'ground', 'line', 'edgeA', 'edgeB']
            .filter((n) => q.u[n]?.value?.clone)
            .map((n) => [n, q.u[n].value.clone()])
        )),
        f = RIFT.riftDeep.value
      const set = (n, r, g, b) => {
        if (!o[n]) return
        const v = q.u[n].value.copy(o[n])
        if (v.isColor) {
          v.r *= lerp(1, r, k)
          v.g *= lerp(1, g, k)
          v.b *= lerp(1, b, k)
        } else {
          v.x *= lerp(1, r, k)
          v.y *= lerp(1, g, k)
          v.z *= lerp(1, b, k)
        }
      }
      set('edgeA', 1.1, 1.5, 1.6)
      set('edgeB', 1.1, 1.5, 1.6)
      set('ground', 0.85, 1.2 + 0.45 * f, 1.2 + 0.45 * f)
      const g = 1.18 + 0.42 * this.near
      set('high', 1.08 * g, g, g)
      set('side', 1.05 * g, g, g)
    }
  }
  dispose() {
    if (!this.group) return
    this.scene.remove(this.group)
    const mine = []
    this.group.traverse((o) => {
      if (o.geometry) {
        o.geometry.dispose()
        mine.push(o.material)
      }
    })
    for (const [m, a] of this.was) {
      mine.push(m.material)
      m.material = a
    }
    if (KEEP.programs) for (const a of new Set(mine)) a.dispose()
    else KEEP.programs = mine // the first set keeps its programs for the next race
    for (const q of this.karts) if (q.was) for (const n in q.was) q.u[n].value.copy(q.was[n])
    KEEP.map.dispose()
    KEEP.glow.dispose()
    KEEP.streaks.dispose()
    KEEP.frost.dispose()
    this.scene.fog.color.copy(this.fog)
    RIFT.riftOn.value = RIFT.riftDeep.value = 0
    RIFT.riftT.value = -1
    RIFT.riftOne.value.set(1, 1, 1)
    this.group = null
    this.was = this.karts = []
    this.rumble = 0
  }
}
