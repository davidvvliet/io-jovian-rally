// Juniper Heights, the end of the hull that is a hillside: eight terraces that climb round the whole ring, houses on them, a cliff
// above with the hub in the middle, mist, and water that falls the way things fall in here: straight for a watcher outside,
// so in a bow for everyone who turns with the town.
//   hillAt(k,q,x)       -> [y,z] on terrace k, q: 0 foot of the wall .. 1 top .. 2 bank .. 3 front of the gardens .. 4 back .. 5 next wall
//   settle(add,dice,…)  -> puts houses, trees and lamps on it (plan)         hillside(u) -> meshes
import * as T from 'three'
import { R, TURN, END } from './juniper.js'
import { matter, HEAD } from './juniper-light.js'
const { sin, cos, tan, acos, abs, min, max, floor, PI } = Math,
  TAU = PI * 2,
  lerp = (a, b, k) => a + (b - a) * k,
  f = (x, n = 4) => x.toFixed(n)
const STEPS = 5,
  RISE = 20,
  DEEP = 37,
  ROWS = [
    [0, 0],
    [12.4, 1.1],
    [12.6, 7.6],
    [14.4, 11.5],
    [17.4, 33],
    [20, 37],
  ]
const wave = (k, x) => {
  const a = (x * TAU) / TURN
  return [
    1.3 * sin(3 * a + k * 1.3) + 0.6 * sin(5 * a + k * 2.2),
    5 * sin(2 * a + k * 0.9) + 3 * sin(4 * a + k * 2.1),
  ]
}
export function hillAt(k, q, x) {
  const i = min(4, floor(q)),
    e = q - i,
    [y0, z0] = ROWS[i],
    [y1, z1] = ROWS[i + 1],
    a = wave(k, x),
    b = wave(k + 1, x),
    w = max(0, (q - 3) / 2) // the back of a terrace is the foot of the next
  return [
    1.5 + k * RISE + lerp(y0, y1, e) + lerp(a[0], b[0], w),
    END + 3 + k * DEEP + lerp(z0, z1, e) + lerp(a[1], b[1], w),
  ]
}
// Large plain shapes, so that the slope can be read from the far side of the town: every terrace is cut into a few long pieces,
// and each piece is one thing. 0 meadow, 1 village, 2 wood, 3 field of wheat
const ZONES = [
  [1, 0, 1, 2, 1, 3, 1, 0, 1, 2],
  [2, 1, 3, 1, 0, 1, 2, 3, 1],
  [1, 3, 1, 2, 1, 0, 1, 2],
  [2, 1, 0, 2, 3, 1, 2],
  [2, 0, 2, 1, 2, 3],
]
export const zone = (k, x) => {
  const Z = ZONES[k],
    n = Z.length,
    q = ((((x / TURN + k * 0.137) % 1) + 1) % 1) * n,
    i = floor(q)
  return [Z[i], q - i, TURN / n]
} // kind, how far along it, its length
const CREEKS = [
  [650, 1],
  [90, 0.5],
  [1010, 0.45],
] // x where water comes down, how much
export const TITLE = [942, 1] // where the name of the town stands: x, terrace
const gap = (x, X) => abs(((x - X + TURN * 1.5) % TURN) - TURN / 2)
export function settle(add, r, { title, houses, trees, pick, wall, roof, trim, scale }) {
  const letters = (k, x) =>
      title && k === TITLE[1] && gap(x, TITLE[0]) < (title.size[0] * 0.5 * R) / (R - 34) + 5,
    broad = trees.filter((n) => n !== 'fir'),
    fir = trees.includes('fir') ? 'fir' : null
  for (let k = 0; k < STEPS; k++) {
    const y = 1.5 + k * RISE + 14,
      wide = R / (R - y),
      wet = (x, more = 0) => CREEKS.some(([X, w]) => gap(x, X) < (12 * w + 5 + more) * wide)
    // Villages: one row of houses that all look down the slope, a tree in every other garden, a hedge of firs behind
    const n = floor((TAU * (R - y)) / 23)
    for (let i = 0; i < n; i++) {
      const x = ((i + 0.5) / n) * TURN,
        [kind, at, len] = zone(k, x),
        rim = min(at, 1 - at) * len
      if (kind !== 1 || rim < 11 * wide || wet(x, 6)) continue
      if (houses.length) {
        const [Y, Z] = hillAt(k, 3.42, x)
        add(pick(houses), x, Z, 0, {
          y: Y + 0.1,
          wide,
          size: scale,
          A: pick(wall),
          B: pick(roof),
          C: pick(trim),
        })
      }
      if (i % 2 && broad.length && !letters(k, x)) {
        const X = x + 11.5 * wide,
          [Y, Z] = hillAt(k, 3.1 + r() * 0.3, X)
        if (!wet(X))
          add(pick(broad), X, Z, r() * 6.28, { y: Y - 0.2, wide, size: scale * (0.75 + r() * 0.3) })
      }
    }
    // Woods stand close, meadows have one big tree
    const m = floor((TAU * (R - y)) / 9.5)
    for (let i = 0; i < m; i++) {
      const x = ((i + r() * 0.8) / m) * TURN,
        [kind, at, len] = zone(k, x),
        rim = min(at, 1 - at) * len
      if (kind === 2 && rim > 4 * wide && !wet(x, 2))
        for (const q of [3.05 + r() * 0.35, 3.5 + r() * 0.45]) {
          const [Y, Z] = hillAt(k, q, x)
          add(fir && r() < 0.72 ? fir : pick(trees), x, Z, r() * 6.28, {
            y: Y - 0.3,
            wide,
            size: scale * (0.85 + r() * 0.55),
          })
        }
      if (kind === 0 && broad.length && !wet(x, 4) && abs(at - 0.42) * len < 4.8 * wide) {
        const [Y, Z] = hillAt(k, 3.5, x)
        add(pick(broad), x, Z, r() * 6.28, { y: Y - 0.3, wide, size: scale * 1.25 })
      }
    }
    // The promenade on top of the wall
    const l = floor((TAU * (R - y)) / 38)
    for (let i = 0; i < l; i++) {
      const x = ((i + 0.2 + ((0.37 * k) % 1)) / l) * TURN
      if (wet(x) || letters(k, x)) continue
      const [Y, Z] = hillAt(k, 1.8, x)
      add('streetlamp', x, Z, PI, { y: Y, wide, size: scale })
    }
  }
  // The crest, above the rock
  for (let i = 0; i < 110 && trees.length; i++) {
    const x = r() * TURN
    if (CREEKS.some(([X, w]) => gap(x, X) < 30 * w)) continue
    const [Y, Z] = cliffAt(4.8 + r() * 0.9, x)
    add(fir && r() < 0.75 ? fir : pick(trees), x, Z, r() * 6.28, {
      y: Y - 0.5,
      wide: R / (R - Y),
      size: scale * (0.8 + r() * 0.5),
    })
  }
}
const CLIFF = [
    [0, 0],
    [13, 3.5],
    [16, 5],
    [31, 8.5],
    [34, 11],
    [38, 17],
    [46, 24],
  ],
  TOPY = 1.5 + STEPS * RISE,
  TOPZ = END + 3 + STEPS * DEEP
const cliffAt = (q, x) => {
  const i = min(CLIFF.length - 2, floor(q)),
    e = q - i,
    a = (x * TAU) / TURN,
    w = wave(STEPS, x),
    o = 1 - min(1, q / 5)
  return [
    TOPY +
      lerp(CLIFF[i][0], CLIFF[i + 1][0], e) +
      w[0] * o +
      (q > 0 && q < 5 ? 2.2 * sin(a * 11 + q * 2) : 0),
    TOPZ + lerp(CLIFF[i][1], CLIFF[i + 1][1], e) + w[1] * o + (q > 0 && q < 5 ? 1.8 * sin(a * 23 + q) : 0),
  ]
}
export function hillside(u, title) {
  const p = [],
    at = [],
    zo = [],
    ix = [],
    N = 300
  const sheet = (rows, fn, kind) => {
    const b = p.length / 3
    for (let j = 0; j <= N; j++)
      for (let i = 0; i < rows.length; i++) {
        const x = (j / N) * TURN,
          [y, z] = fn(rows[i], x)
        p.push(x, y, z)
        at.push(rows[i], kind)
        if (j < N && i < rows.length - 1) {
          const a = b + j * rows.length + i,
            c = a + rows.length
          ix.push(a, c, a + 1, a + 1, c, c + 1)
        }
      }
  }
  sheet([0, 1], (q, x) => (q ? hillAt(0, 0, x) : [-14, END - 0.4]), 9)
  for (let k = 0; k < STEPS; k++) {
    sheet([0, 1], (q, x) => hillAt(k, q, x), k)
    sheet([1.0001, 2, 3, 3.5, 4, 5], (q, x) => hillAt(k, q, x), k)
  }
  sheet([0, 1, 2, 3, 4, 5, 6], cliffAt, 20)
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  g.setAttribute('at', new T.Float32BufferAttribute(at, 2))
  g.setIndex(ix)
  g.computeVertexNormals()
  // The pieces of every terrace as a small picture: one row each
  const W = 512,
    D = new Uint8Array(W * STEPS * 4)
  for (let k = 0; k < STEPS; k++)
    for (let i = 0; i < W; i++) {
      const [kind, q, len] = zone(k, ((i + 0.5) / W) * TURN)
      D.set([kind * 80, Math.min(255, min(q, 1 - q) * len * 8), 0, 255], (k * W + i) * 4)
    }
  const map = new T.DataTexture(D, W, STEPS)
  map.wrapS = T.RepeatWrapping
  map.magFilter = map.minFilter = T.NearestFilter
  map.needsUpdate = true
  const land = new T.Mesh(
    g,
    matter(
      'hill',
      { ...u, uZones: { value: map } },
      {
        attrs: 'attribute vec2 at;',
        vary: 'varying vec2 vAt;',
        vert: 'vAt=at;',
        head: 'uniform sampler2D uGrain,uZones;',
        options: { side: T.DoubleSide },
        body: `
    if(N.y<0.)N=-N;
    vec2 q=vec2(vP.x*.7,vP.z+vP.y);
    float wide=texture2D(uGrain,q*.0061).a,fine=texture2D(uGrain,q*.17).a,blade=texture2D(uGrain,q*.11).r,near_=exp(-far*.006),w=length(fwidth(vP.xy))*.6+.02;
    if(vAt.y>19.){                                      // bare rock in tall folds, a wood on the crest
      float layer=texture2D(uGrain,vec2(vP.x*.004,vP.y*.031)).a,crag=texture2D(uGrain,vec2(vP.x*.013,vP.y*.004)).a;c=mix(vec3(.36,.29,.215),vec3(.15,.13,.115),smoothstep(.36,.66,layer*.45+crag*.62))*(.72+.5*fine);
      c=mix(c,vec3(.035,.068,.020)*(.6+.8*fine),smoothstep(.45,.75,N.y+wide*.2));
    }else if(vAt.x<1.00005){                            // the wall: pale stone with tall blind arches, a cornice, a dark foot of ivy
      float R_=${f(R)}-vP.y,bay=vP.x/${f(TURN / 60)},x_=(fract(bay)-.5)*${f(TURN / 60)},h=vAt.x*12.4;
      c=mix(vec3(.50,.425,.31),vec3(.42,.37,.285),fine)*(.82+.3*wide);
      float arch=(h<6.4?abs(x_):length(vec2(x_,h-6.4)))-5.0,low_=step(vAt.y,1.5),in_=smoothstep(w,-w,arch)*low_;
      c=mix(c,c*.40,in_);c=mix(c,c*1.25,smoothstep(w,-w,abs(arch-.5)-.4)*low_);
      c*=1.-.28*(1.-low_)*smoothstep(w+.3,.0,abs(abs(x_)-8.6));c*=1.-.45*smoothstep(w+.15,.0,abs(h-11.2)-.15);c=mix(c,vec3(.032,.060,.018)*(.6+.8*fine),smoothstep(.50,.62,wide+.24-h*.05)*.9);
      if(vAt.y>8.5)c=vec3(.36,.31,.24)*(.7+.5*fine);
    }else if(vAt.x<3.){                                 // the promenade: parapet, paving, a clipped hedge
      float e=vAt.x-1.;c=vec3(.36,.325,.26)*(.8+.3*fine);if(e<.10)c=vec3(.52,.46,.36);
      if(e>1.){vec3 hedge=vec3(.028,.056,.016)*(.55+.9*fine);c=mix(hedge,vec3(.075,.135,.030)*(.55+.9*blade),smoothstep(.30,.36,e-1.));}
    }else{
      vec4 z_=texture2D(uZones,vec2(vP.x/${f(TURN)},(vAt.y+.5)/${f(STEPS)}));float kind=floor(z_.r*3.19+.5),rim=z_.g*32.;
      vec3 grass=mix(vec3(.066,.128,.026),vec3(.110,.165,.036),smoothstep(.3,.7,wide))*(.62+.76*mix(.5,blade,near_));
      c=grass;
      if(kind>2.5){float rows=.5+.5*sin(vP.z*2.1);c=mix(vec3(.38,.27,.085),vec3(.27,.185,.055),mix(.5,rows,near_))*(.7+.6*mix(.5,fine,near_));}
      else if(kind>1.5)c=vec3(.028,.052,.017)*(.6+.8*fine);
      else if(kind>.5)c=mix(c,vec3(.17,.155,.125),smoothstep(.03+w*.02,.0,abs(vAt.x-3.18)-.05)*.8);
      c=mix(vec3(.026,.050,.015)*(.6+.8*fine),c,smoothstep(.9,1.5,rim));                                          // hedges between them
    }
    // The mirrors send this slope a sun of its own, from the left and from in front
    {vec3 s2=normalize(vec3(sun.x,sun.y+.15,-.55));glow+=c*key_*max(dot(N,s2),0.)*.95;}`,
      }
    )
  )
  const out = [land, hub(u), falls(u), mist(u)]
  if (title) {
    // the name of the town, lit from the promenade at night
    const m = new T.Mesh(
      title,
      matter('title', u, {
        body: `c=vec3(.70,.65,.55);{vec3 s2=normalize(vec3(sun.x,sun.y+.15,-.55));glow+=c*key_*max(dot(N,s2),0.)*.95;}glow+=c*vec3(1.,.80,.52)*(N.z<-.5?1.:.18)*(.30+1.1*exp(-max(vP.y-${f(1.5 + TITLE[1] * RISE + 12.5)},0.)*.16))*smoothstep(.2,.6,night_);`,
      })
    )
    out.push(m)
  }
  return out
}
// The letters, set along the wall in the bow of the ring
export function titled(model) {
  const d = model.near,
    n = d.p.length / 3,
    p = new Float32Array(n * 3),
    q = new Float32Array(n * 3),
    [X, k] = TITLE,
    [Y, Z] = hillAt(k, 1.35, X),
    wide = R / (R - Y)
  for (let i = 0; i < n; i++) {
    const x = X + d.p[i * 3] * wide,
      [y, z] = hillAt(k, 1.35, x)
    p.set([x, d.p[i * 3 + 1] + y - 0.3, d.p[i * 3 + 2] + z], i * 3)
    q.set([d.n[i * 4], d.n[i * 4 + 1], d.n[i * 4 + 2]], i * 3)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(p, 3))
  g.setAttribute('normal', new T.BufferAttribute(q, 3))
  g.setIndex([...d.i])
  return g
}
function hub(u) {
  // Where the axis comes out of the hill: a drum of steel with a ring of lamps, louvres turning slowly behind it
  const p = [],
    at = [],
    ix = [],
    N = 96,
    rows = [
      [31, TOPZ + 20, 0],
      [31, TOPZ + 12, 1],
      [27, TOPZ + 11, 2],
      [26, TOPZ + 17, 3],
      [10, TOPZ + 17.5, 4],
      [9, TOPZ + 13, 5],
      [0.5, TOPZ + 12.5, 6],
    ]
  for (let j = 0; j <= N; j++)
    rows.forEach(([r, z, q], i) => {
      const x = (j / N) * TURN
      p.push(x, R - r, z)
      at.push(q, r)
      if (j < N && i < rows.length - 1) {
        const a = j * rows.length + i,
          c = a + rows.length
        ix.push(a, c, a + 1, a + 1, c, c + 1)
      }
    })
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  g.setAttribute('at', new T.Float32BufferAttribute(at, 2))
  g.setIndex(ix)
  g.computeVertexNormals()
  return new T.Mesh(
    g,
    matter('hub', u, {
      attrs: 'attribute vec2 at;',
      vary: 'varying vec2 vAt;',
      vert: 'vAt=at;',
      head: 'uniform sampler2D uGrain;uniform float uTime;',
      options: { side: T.DoubleSide },
      body: `
    float a=vP.x/${f(R)},g=texture2D(uGrain,vec2(a*3.,vAt.y*.03)).a;c=vec3(.17,.18,.17)*(.6+.7*g);
    if(vAt.x>3.&&vAt.x<4.){float v=fract((a+uTime*.02)*${f(18 / TAU, 5)});c=mix(vec3(.025,.03,.032),vec3(.20,.21,.20),smoothstep(.0,.62,v)*step(v,.8));}
    float k=fract(a*${f(36 / TAU, 5)})-.5,lamp=smoothstep(.30,.16,length(vec2(k*4.4,(vAt.x-1.5)*3.)));glow+=vec3(1.,.76,.46)*lamp*(.9+2.2*smoothstep(.1,.5,night_));`,
    })
  )
}
function falls(u) {
  // Free fall from radius a to radius b: outside, a straight line; inside, it lags behind the turn
  const p = [],
    at = [],
    ix = []
  const ribbon = (rows, w) => {
    const b = p.length / 3
    rows.forEach(([x, y, z, k, white], i) => {
      for (const s of [-1, -0.33, 0.33, 1]) {
        p.push(x + (s * w * (1 + k) * R) / (R - y), y, z - (1 - s * s) * 0.8)
        at.push(s, i * 2.2 + rows.length, white, w)
      }
      if (i < rows.length - 1)
        for (let j = 0; j < 3; j++) {
          const a = b + i * 4 + j
          ix.push(a, a + 4, a + 1, a + 1, a + 4, a + 5)
        }
    })
  }
  for (const [X, w] of CREEKS) {
    const top = cliffAt(5, X),
      foot = hillAt(STEPS - 1, 4.5, X),
      a = R - top[0],
      b = R - foot[0],
      rows = []
    let x = X
    for (let i = 0; i <= 14; i++) {
      const k = i / 14,
        r = lerp(a, b, k),
        al = acos(min(1, a / r))
      x = X - (tan(al) - al) * R
      rows.push([x, R - r, lerp(top[1] - 3, foot[1] - 3, k ** 0.6), 0.25 * k, 1])
    }
    ribbon(rows, 7.5 * w)
    for (let k = STEPS - 1; k >= 0; k--) {
      const run = (q0, q1, n, w0, w1, white) => {
        const o = []
        for (let i = 0; i <= n; i++) {
          const e = i / n,
            q = lerp(q0, q1, e),
            [y, z] = hillAt(k, q, x)
          o.push([x, y + 0.35, z - (q < 1.01 ? 0.9 : 0.2), lerp(w0, w1, e) / 7.5 - 1, white])
        }
        ribbon(o, 7.5 * w)
      }
      run(4.75, 3.1, 5, 12, 8, 0)
      run(3.1, 1, 3, 8, 8, 0.25)
      run(1, 0, 4, 8, 9.5, 1)
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  g.setAttribute('at', new T.Float32BufferAttribute(at, 4))
  g.setIndex(ix)
  g.computeVertexNormals()
  const m = new T.Mesh(
    g,
    matter('falls', u, {
      attrs: 'attribute vec4 at;',
      vary: 'varying vec4 vAt;',
      vert: 'vAt=at;',
      head: 'uniform sampler2D uGrain;uniform float uTime;',
      options: { side: T.DoubleSide, transparent: true, depthWrite: false },
      body: `
    float s=texture2D(uGrain,vec2(vAt.x*.10*vAt.w+vAt.w,vAt.y*.012-uTime*.060)).a,t=texture2D(uGrain,vec2(vAt.x*.27*vAt.w+.4,vAt.y*.020-uTime*.085)).a;
    float body=smoothstep(1.,.80,abs(vAt.x)+(s-.5)*.35),foam=vAt.z*.42+smoothstep(.36,.70,s*.55+t*.5)*.75;c=mix(vec3(.055,.115,.125),vec3(.84,.89,.90),clamp(foam,0.,1.));N=normalize(vec3(N.x*.3,.5,-.8));glow+=c*key_*.45*clamp(foam,0.,1.);wet=.4;`,
      out: 'gl_FragColor=vec4(townTone(o),body*(.80+.2*t));',
    })
  )
  m.renderOrder = 1
  return m
}
function mist(u) {
  const p = [],
    at = [],
    ix = [],
    N = 72
  ;[
    [-2, 34, END + 1, 0.42],
    [24, 64, END + 40, 0.4],
    [50, 94, END + 92, 0.44],
    [88, 132, END + 176, 0.62],
  ].forEach(([y0, y1, z, k], l) => {
    const b = p.length / 3
    for (let j = 0; j <= N; j++)
      for (let i = 0; i <= 3; i++) {
        p.push((j / N) * TURN, lerp(y0, y1, i / 3), z + i * 3)
        at.push(i / 3, k, l)
        if (j < N && i < 3) {
          const a = b + j * 4 + i
          ix.push(a, a + 4, a + 1, a + 1, a + 4, a + 5)
        }
      }
  })
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  g.setAttribute('at', new T.Float32BufferAttribute(at, 3))
  g.setIndex(ix)
  const m = new T.Mesh(
    g,
    new T.ShaderMaterial({
      name: 'mist',
      uniforms: u,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      vertexShader: `attribute vec3 at;varying vec3 vAt,vP;${HEAD}void main(){vAt=at;vec3 p=position;vP=p;mat3 q;townRoll(p,q);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
      fragmentShader: `${HEAD}uniform sampler2D uGrain;uniform float uTime;varying vec3 vAt,vP;
      float Spray(float x){float s=0.,d;${CREEKS.map(([X, w]) => `d=x-${f(X)};d-=${f(TURN)}*floor(d/${f(TURN)}+.5);s+=${f(w)}*exp(-d*d/${f(900 * w * w + 300)});`).join('')}return s;}
      void main(){
      float a=texture2D(uGrain,vec2(vP.x*${f(2 / TURN, 6)}+uTime*.0009+vAt.z*.3,vP.y*.006+vAt.z*.21)).a,b=texture2D(uGrain,vec2(vP.x*${f(7 / TURN, 6)}-uTime*.0016,vP.y*.017+vAt.z*.37)).a;
      float n=uDusk.w,far=length(Seen(vP)),d=smoothstep(.34,.86,a*.7+b*.42)*smoothstep(0.,.42,vAt.x)*smoothstep(1.,.45,vAt.x)*vAt.y*smoothstep(20.,110.,far)*(.16+Spray(vP.x));
      vec3 c=mix(uAir*1.12+uSunset*.16,uAir*2.+uJoveTone*.07,n);gl_FragColor=vec4(townTone(c),d);}`,
    })
  )
  m.renderOrder = 2
  return m
}
