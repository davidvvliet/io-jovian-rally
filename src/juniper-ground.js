// Juniper Heights, what lies on the ground: lawns, drives, side streets, the street the race runs on with its kerbs and pavements.
//   const G=bake(gl)                 pictures painted by the graphics card in a few ms: grain (grass, asphalt, concrete, clouds), slope (their relief)
//   const m=townMap(P)               lots, drives, side streets and shade around things, painted from the plan, half a metre a dot
//   ground(c,P,u)                    [meshes] land and street, lit like the houses (juniper-light.js)
import * as T from 'three'
import { TURN, END, LAND, near, shore, lowered, GLASS, over } from './juniper.js'
import { matter } from './juniper-light.js'
import { dice } from './juniper-plan.js'
import { WET } from './juniper-rain.js'
import { REFLECT } from './juniper-marks.js'
const { sin, cos, abs, min, max, hypot, floor, round, ceil, PI } = Math,
  TAU = PI * 2,
  mix = (a, b, k) => a + (b - a) * k,
  f = (x, n = 4) => x.toFixed(n)
const NOISE = `
float H(vec2 p,float n){p=mod(p,n);vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float V(vec2 p,float n){vec2 i=floor(p),f=p-i;f=f*f*(3.-2.*f);return mix(mix(H(i,n),H(i+vec2(1.,0.),n),f.x),mix(H(i+vec2(0.,1.),n),H(i+1.,n),f.x),f.y);}
float F(vec2 p,float n){float a=.5,s=0.;for(int i=0;i<6;i++){s+=a*V(p,n);p=p*2.+17.;n*=2.;a*=.5;}return s;}
`
let kept
export function bake(gl) {
  if (kept) return kept
  const N = 1024,
    target = () =>
      new T.WebGLRenderTarget(N, N, {
        depthBuffer: false,
        generateMipmaps: true,
        minFilter: T.LinearMipmapLinearFilter,
        magFilter: T.LinearFilter,
        wrapS: T.RepeatWrapping,
        wrapT: T.RepeatWrapping,
        anisotropy: 8,
      })
  const scene = new T.Scene(),
    cam = new T.Camera(),
    quad = new T.Mesh(new T.PlaneGeometry(2, 2))
  quad.frustumCulled = false
  scene.add(quad)
  const run = (t, src, uniforms = {}) => {
    quad.material = new T.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms,
      vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: 'varying vec2 u;' + NOISE + src,
    })
    const old = gl.getRenderTarget(),
      auto = gl.autoClear
    gl.autoClear = false
    gl.setRenderTarget(t)
    gl.render(scene, cam)
    gl.setRenderTarget(old)
    gl.autoClear = auto
    quad.material.dispose()
  }
  const grain = target(),
    slope = target()
  run(
    grain,
    `
  // Blades, thrown down at random in three layers, tips lighter than the foot
  float grass(vec2 p){float best=-1.,v=.12;for(int k=0;k<4;k++){float n=k<2?96.:64.;vec2 q=p*n+float(k)*7.3,c=floor(q);
    for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 e=c+vec2(i,j);float a=H(e+float(k)*13.,n)*6.283,r=H(e+31.,n),o=H(e+57.+float(k),n);
      vec2 d=q-e-vec2(H(e+3.,n),H(e+9.,n)),t=vec2(cos(a),sin(a));float l=dot(d,t),L=1.1+r*.7,w=abs(dot(d,vec2(-t.y,t.x))-l*l*(r-.5)*.35);
      if(l>-.5*L&&l<.5*L&&w<.085*(1.-pow(abs(l)/(.5*L),3.))&&o>best){best=o;v=mix(.22,.95,(l/L+.5))*(.62+.5*r);}}}
    return v;}
  float stones(vec2 p,float n){vec2 q=p*n,c=floor(q);float a=9.,b=9.,t=0.;for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 e=c+vec2(i,j),d=q-e-.15-.7*vec2(H(e,n),H(e+19.,n));float l=dot(d,d);if(l<a){b=a;a=l;t=H(e+5.,n);}else b=min(b,l);}
    return (.35+.65*t)*smoothstep(0.,.22,sqrt(b)-sqrt(a));}
  void main(){
    float as=.55*stones(u,250.)+.25*stones(u+.31,120.)+.28*F(u*40.,40.);
    float pits=smoothstep(.62,.78,V(u*260.,260.))*smoothstep(.45,.65,F(u*12.,12.)),co=.42+.42*F(u*9.,9.)+.16*V(u*vec2(22.,380.),380.)+.10*V(u*420.,420.)-.35*pits;
    gl_FragColor=vec4(grass(u),as,co,(F(u*5.,5.)-.5)*1.5+.5);}`
  )
  run(
    slope,
    `uniform sampler2D g;void main(){float e=1./${N}.;vec4 a=texture2D(g,u+vec2(e,0.))-texture2D(g,u-vec2(e,0.)),b=texture2D(g,u+vec2(0.,e))-texture2D(g,u-vec2(0.,e));gl_FragColor=vec4(a.g,b.g,a.r,b.r)*.5+.5;}`,
    { g: { value: grain.texture } }
  )
  quad.geometry.dispose()
  return (kept = { grain: grain.texture, slope: slope.texture, run })
}
const canvas = (w, h) => {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c.getContext('2d', { willReadFrequently: false })
}
const texture = (ctx, o = {}) =>
  Object.assign(new T.CanvasTexture(ctx.canvas), {
    wrapS: T.RepeatWrapping,
    wrapT: T.RepeatWrapping,
    anisotropy: 8,
    ...o,
  })
// ---- What the years did to the tarmac: 17.4 m across, 69.6 m along. red: tone, green: tar and cracks, blue: iron lids
let worn
function repairs() {
  if (worn) return worn
  const w = 512,
    h = 2048,
    k = w / 17.4,
    g = canvas(w, h),
    r = dice(5),
    all = (fn) => {
      for (const y of [-h, 0, h]) {
        g.setTransform(1, 0, 0, 1, 0, y)
        fn()
      }
      g.setTransform(1, 0, 0, 1, 0, 0)
    }
  g.fillStyle = 'rgb(128,0,0)'
  g.fillRect(0, 0, w, h)
  g.lineCap = g.lineJoin = 'round'
  for (let i = 0; i < 60; i++) {
    const x = r() * w,
      y = r() * h,
      R = 20 + r() * 90,
      d = r() < 0.6
    all(() => {
      const s = g.createRadialGradient(x, y, 0, x, y, R)
      s.addColorStop(0, d ? 'rgba(90,0,0,.35)' : 'rgba(165,0,0,.30)')
      s.addColorStop(1, 'rgba(128,0,0,0)')
      g.fillStyle = s
      g.fillRect(x - R, y - R, 2 * R, 2 * R)
    })
  }
  const line = (p, col, W) =>
    all(() => {
      g.strokeStyle = col
      g.lineWidth = W
      g.beginPath()
      p.forEach((q, i) => (i ? g.lineTo(...q) : g.moveTo(...q)))
      g.stroke()
    })
  g.globalCompositeOperation = 'source-over'
  for (let i = 0; i < 9; i++) {
    // squares dug up for pipes and filled again
    const W = (1.4 + r() * 2.6) * k,
      L = (1.6 + r() * r() * 11) * k,
      x = 20 + r() * (w - W - 40),
      y = r() * h,
      t = r() < 0.7 ? 70 + r() * 30 : 155 + r() * 20
    all(() => {
      g.fillStyle = `rgb(${t | 0},0,0)`
      g.fillRect(x, y, W, L)
      g.strokeStyle = 'rgba(60,190,0,.7)'
      g.lineWidth = 1.5
      g.strokeRect(x, y, W, L)
    })
  }
  g.globalCompositeOperation = 'lighter'
  const tar = (p, W) => {
    for (const [k, a] of [
      [2.1, 0.16],
      [1.5, 0.22],
      [1, 0.34],
    ])
      line(p, `rgba(0,200,0,${a})`, W * k)
  } // poured by hand: thick in the middle, thin at the edge
  const walk = (x, y, a, n, wild) => {
    const p = [[x, y]]
    for (let i = 0; i < n; i++) {
      a += (r() - 0.5) * wild
      x += cos(a) * 11
      y += sin(a) * 11
      p.push([x, y])
    }
    return p
  }
  for (let i = 0; i < 8; i++) {
    const p = walk(-6, r() * h, (r() - 0.5) * 0.3, 50, 0.5)
    tar(p, 3.2 + r() * 1.8)
  } // across: filled with tar, or still open
  for (let i = 0; i < 4; i++) {
    const p = walk((0.12 + r() * 0.76) * w, r() * h, PI / 2, 30 + r() * 70, 0.22)
    tar(p, 3 + r() * 1.6)
  }
  for (let i = 0; i < 26; i++)
    line(walk(r() * w, r() * h, r() * TAU, 5 + r() * 14, 1.1), 'rgba(0,70,0,.7)', 1.4)
  line(
    [
      [w / 2 - 2, -40],
      [w / 2 - 2, h + 40],
    ],
    'rgba(0,90,0,.8)',
    1.6
  )
  g.globalCompositeOperation = 'source-over'
  for (const [x, y] of [
    [-3.1, 9],
    [2.6, 31],
    [-1.2, 50],
  ]) {
    const X = (x + 8.7) * k,
      Y = y * k,
      R = 0.52 * k
    all(() => {
      // manhole covers, waffled
      g.fillStyle = 'rgb(100,120,0)'
      g.beginPath()
      g.arc(X, Y, R * 1.32, 0, TAU)
      g.fill()
      g.fillStyle = 'rgb(120,0,150)'
      g.beginPath()
      g.arc(X, Y, R * 1.1, 0, TAU)
      g.fill()
      g.fillStyle = 'rgb(120,0,255)'
      g.beginPath()
      g.arc(X, Y, R, 0, TAU)
      g.fill()
      g.fillStyle = 'rgb(120,0,130)'
      for (let i = -4; i <= 4; i++)
        for (let j = -4; j <= 4; j++)
          if (hypot(i, j) < 4.2) g.fillRect(X + i * R * 0.21 - 1.2, Y + j * R * 0.21 - 1.2, 2.4, 2.4)
    })
  }
  for (const side of [0, 1])
    for (const y of [22, 57]) {
      const X = side ? w - 0.6 * k : 0.05 * k,
        Y = y * k
      all(() => {
        g.fillStyle = 'rgb(120,0,200)'
        g.fillRect(X, Y, 0.55 * k, 1.3 * k)
        g.fillStyle = 'rgb(40,255,60)'
        for (let i = 0; i < 7; i++) g.fillRect(X + 2, Y + 4 + i * 5.2, 0.55 * k - 4, 2.6)
      })
    }
  worn = texture(g)
  return worn
}
// ---- The plan as a picture. red: concrete, green: asphalt, blue: how open the ground lies (dark beside walls and under trees)
const PX = 2
export function townMap(P) {
  const w = round(TURN * PX),
    h = 2 * END * PX,
    g = canvas(w, h),
    X = (x) => x * PX,
    Z = (z) => (z + END) * PX
  const all = (x, fn) => {
    const o = floor(x / TURN) * TURN
    for (const q of [-1, 0, 1]) {
      g.setTransform(1, 0, 0, 1, (q * TURN - o) * PX, 0)
      fn()
    }
    g.setTransform(1, 0, 0, 1, 0, 0)
  }
  const soft = (x, z, R, a) =>
    all(x, () => {
      const s = g.createRadialGradient(X(x), Z(z), 0, X(x), Z(z), R * PX)
      s.addColorStop(0, `rgba(0,0,0,${a})`)
      s.addColorStop(0.5, `rgba(0,0,0,${a * 0.55})`)
      s.addColorStop(1, 'rgba(0,0,0,0)')
      g.fillStyle = s
      g.beginPath()
      g.arc(X(x), Z(z), R * PX, 0, TAU)
      g.fill()
    })
  const band = (m, half, col) =>
    all(m.x, () => {
      g.strokeStyle = col
      g.lineWidth = 2 * half * PX
      g.lineCap = 'butt'
      g.beginPath()
      g.moveTo(X(m.x), Z(m.z))
      g.lineTo(X(m.X), Z(m.Z))
      g.stroke()
    })
  g.fillStyle = 'rgb(0,0,255)'
  g.fillRect(0, 0, w, h)
  const by = (k) => P.map.filter((m) => m.kind === k)
  for (const m of by('street')) band(m, m.half + 2.4, 'rgb(255,0,255)')
  for (const m of by('path')) band(m, m.half, 'rgb(255,0,255)')
  for (const m of by('drive')) band(m, m.half, 'rgb(255,0,255)')
  for (const m of by('street')) band(m, m.half, 'rgb(0,255,255)')
  for (const m of by('lane'))
    for (const [grow, col] of [
      [0.55, 'rgb(255,0,255)'],
      [0, 'rgb(0,255,255)'],
    ])
      all(m.x, () => {
        g.strokeStyle = col
        g.lineWidth = 2 * (m.half + grow) * PX
        g.lineJoin = 'round'
        g.beginPath()
        m.points.forEach((p, i) => (i ? g.lineTo(X(p.x), Z(p.z)) : g.moveTo(X(p.x), Z(p.z))))
        g.stroke()
      })
  g.globalCompositeOperation = 'multiply'
  const dark = (m, grow, a) =>
    all(m.x, () => {
      g.translate(X(m.x), Z(m.z))
      g.rotate(m.a)
      g.filter = `blur(${grow * PX * 0.6}px)`
      g.fillStyle = `rgba(0,0,0,${a})`
      g.fillRect(
        -(m.w + grow * 0.4) * PX,
        -(m.d + grow * 0.4) * PX,
        2 * (m.w + grow * 0.4) * PX,
        2 * (m.d + grow * 0.4) * PX
      )
      g.filter = 'none'
    })
  // Only the blue channel may darken: paint yellow-white over the others
  const blue = (a) => `rgba(255,255,${round(255 * (1 - a))},1)`
  for (const m of by('base'))
    all(m.x, () => {
      g.translate(X(m.x), Z(m.z))
      g.rotate(m.a)
      for (let i = 0; i < 5; i++) {
        const e = (4.2 - i * 0.95) * PX
        g.fillStyle = blue(0.17)
        const W = m.w * PX + e,
          D = m.d * PX + e
        g.beginPath()
        g.roundRect(-W, -D, 2 * W, 2 * D, e + 0.1)
        g.fill()
      }
    })
  for (const m of by('tree'))
    all(m.x, () => {
      for (let i = 0; i < 4; i++) {
        g.fillStyle = blue(0.13)
        g.beginPath()
        g.arc(X(m.x), Z(m.z), m.half * (1.25 - i * 0.3) * PX, 0, TAU)
        g.fill()
      }
    })
  g.globalCompositeOperation = 'source-over'
  return texture(g, { wrapT: T.ClampToEdgeWrapping, flipY: false }) // first row of the picture: z = -END
}
// ---- Shared by land and street
const LIE = `
#define MW ${f(TURN)}
#define ME ${f(END)}
uniform sampler2D uGrain,uSlope,uMap,uWorn;
vec2 gx,gy;                                              // metres from dot to dot, taken before the branches: inside them the card guesses wrong at the seams
vec4 Tx(sampler2D t,vec2 uv,float k){return textureGrad(t,uv,gx*k,gy*k);}
vec3 Map(vec2 p){return textureGrad(uMap,vec2(p.x/MW,(p.y+ME)/(2.*ME)),gx/vec2(MW,2.*ME),gy/vec2(MW,2.*ME)).rgb;}
float edge(float v){float w=clamp((length(gx)+length(gy))*.35,.04,.5);return smoothstep(.5-w,.5+w,v);}
vec3 concrete(vec2 p,vec2 slab,float far){
  vec2 q=p/slab,i=floor(q),e=min(fract(q),1.-fract(q))*slab;float t=fract(sin(dot(i,vec2(41.3,289.1)))*4375.5),g=Tx(uGrain,p*.23,.23).b,m=Tx(uGrain,p*.031,.031).a,w=(length(gx)+length(gy))*.8;
  float joint=1.-smoothstep(.018,.03+w,min(e.x,e.y));
  return mix(vec3(.37,.345,.30),vec3(.30,.29,.27),t)*(.55+.72*g)*(.72+.5*m)*(1.-joint*.62*clamp(.05/(w+.02),0.,1.));
}
vec3 lawn(vec2 p,float ao,inout vec3 N,float far){
  float g=mix(Tx(uGrain,p*.21,.21).r,Tx(uGrain,p.yx*.093+.37,.093).r,.38),wide=Tx(uGrain,p*.0127,.0127).a,mid=Tx(uGrain,p*.071+.2,.071).a,fine=Tx(uGrain,p*.33,.33).a;
  float dry=smoothstep(.46,.86,wide*.55+mid*.5+(fine-.5)*.35),mown=sin(p.x*2.1+sin(p.y*.05)*2.)*.5+.5;
  vec3 c=mix(vec3(.052,.100,.020),vec3(.205,.180,.066),dry*.72);c=mix(c,vec3(.040,.082,.022),smoothstep(.55,.2,mid)*.6);
  c*=(.34+1.45*g)*(.90+.16*smoothstep(.3,.7,mown)*smoothstep(90.,20.,far));
  float bare=smoothstep(.62,.30,ao)*smoothstep(.25,.6,fine+.25);c=mix(c,vec3(.115,.082,.050)*(.6+.7*fine),bare*.75);
  vec2 s=Tx(uSlope,p*.21,.21).ba-.5;N=normalize(N+vec3(s.x,0.,s.y)*1.6);
  return c;
}
vec3 oldTar(vec2 p,out float gl){
  float g=mix(Tx(uGrain,p*.31,.31).g,Tx(uGrain,p.yx*.17+.6,.17).g,.35),m=Tx(uGrain,p*.019,.019).a,n=Tx(uGrain,p*.11+.5,.11).a;gl=.5;
  return vec3(.112,.111,.110)*(.30+1.45*g)*(.70+.42*m+.25*n);
}
`
// The land of the three valleys: a net of 4 m, lowered out of the way under the lap
export function land(P, u) {
  const step = 4,
    p = [],
    n = [],
    ix = [],
    h = P.height
  for (const mid of LAND.mid) {
    const I = round((2 * LAND.half + 4) / step),
      K = round((2 * END) / step),
      b = p.length / 3
    for (let k = 0; k <= K; k++)
      for (let i = 0; i <= I; i++) {
        const x = mid - LAND.half - 2 + i * step,
          z = -END + k * step,
          o = P.lap(x, z),
          y = h(x, z) - (o < 13 ? 0.5 : o < 16 ? 0.12 : 0.02) - (shore(x) < 0 ? 0.6 : 0)
        p.push(x, y, z)
        const e = 2,
          q = [h(x - e, z) - h(x + e, z), 2 * e, h(x, z - e) - h(x, z + e)],
          l = hypot(...q)
        n.push(q[0] / l, q[1] / l, q[2] / l)
        if (i < I && k < K) {
          const a = b + k * (I + 1) + i
          ix.push(a, a + I + 1, a + 1, a + 1, a + I + 1, a + I + 2)
        }
      }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(n, 3))
  g.setIndex(ix)
  const m = new T.Mesh(
    g,
    matter('land', u, {
      head: LIE,
      body: `
    gx=dFdx(vP.xz);gy=dFdy(vP.xz);vec3 m=Map(vP.xz);float ao=m.b,st=edge(m.g),co=edge(m.r)*(1.-st),gl;vec2 q=vP.xz;
    vec3 K=N;c=lawn(q,ao,K,far);
    if(co>.0)c=mix(c,concrete(q,vec2(2.25),far),co);
    if(st>.0){vec3 a=oldTar(q,gl);float kerb=smoothstep(.98,.80,m.g);c=mix(c,mix(a,vec3(.33,.31,.27),kerb*.8),st);}
    N=normalize(mix(K,N,max(co,st)));open=mix(.25,1.,ao);`,
    })
  )
  return m
}
// The creek: brown-green water over stones, slow in the pools. Banks and bed are the land's own
export function creek(line, c, u) {
  const curve = new T.CatmullRomCurve3(line.map(([x, z]) => new T.Vector3(x, 0, z))),
    n = 150,
    p = [],
    nor = [],
    at = [],
    ix = [],
    q = new T.Vector3(),
    d = new T.Vector3()
  for (let i = 0; i <= n; i++) {
    curve.getPointAt(i / n, q)
    curve.getTangentAt(i / n, d)
    const l = hypot(d.x, d.z),
      y = c.ground(q.x, q.z) - 1.95
    for (const s of [-5, 0, 5]) {
      p.push(q.x - (d.z / l) * s, y, q.z + (d.x / l) * s)
      nor.push(0, 1, 0)
      at.push(s, (i / n) * curve.getLength())
    }
    if (i < n)
      for (const j of [0, 1]) {
        const a = i * 3 + j
        ix.push(a, a + 3, a + 1, a + 1, a + 3, a + 4)
      }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3))
  g.setAttribute('at', new T.Float32BufferAttribute(at, 2))
  g.setIndex(ix)
  return new T.Mesh(
    g,
    matter('creek', u, {
      attrs: 'attribute vec2 at;',
      vary: 'varying vec2 vAt;',
      vert: 'vAt=at;',
      head: 'uniform sampler2D uGrain;uniform float uTime;',
      options: { side: T.DoubleSide },
      body: `
    vec2 q=vec2(vAt.x*.09,vAt.y*.05-uTime*.05);float a=texture2D(uGrain,q).a,b=texture2D(uGrain,q*2.3+vec2(.3,-uTime*.03)).a,s=texture2D(uGrain,vec2(vAt.x*.21,vAt.y*.035-uTime*.11)).b;
    c=mix(vec3(.030,.048,.034),vec3(.085,.085,.052),a);float foam=smoothstep(.74,.92,s*.7+b*.4);c=mix(c,vec3(.45,.50,.48),foam*.6);
    N=normalize(vec3((a-.5)*.35,1.,(b-.5)*.35));float fr=.03+.97*pow(1.-max(dot(N,V),0.),5.);glow+=(sky_*.8+uAir*.12)*fr*(1.-foam);wet=.35;`,
    })
  )
}
// Flat places with a floor of their own, laid on the levelled lawn: 0 the gravel of the drive-in, 1 the dirt and chalk of the ball field
export function floors(P, u) {
  const p = [],
    n = [],
    at = [],
    ix = [],
    M = 10
  for (const q of P.flat)
    for (let k = 0; k <= M; k++)
      for (let i = 0; i <= M; i++) {
        const x = q.x + ((i / M) * 2 - 1) * q.w,
          z = q.z + ((k / M) * 2 - 1) * q.d
        p.push(x, P.height(x, z) + 0.05, z)
        n.push(0, 1, 0)
        at.push(q.kind ? q.hx - x : x - q.x, q.kind ? q.hz - z : z - q.z, q.kind)
        if (i < M && k < M) {
          const a = p.length / 3 - 1
          ix.push(a, a + M + 1, a + 1, a + 1, a + M + 1, a + M + 2)
        }
      }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(n, 3))
  g.setAttribute('at', new T.Float32BufferAttribute(at, 3))
  g.setIndex(ix)
  return new T.Mesh(
    g,
    matter('floors', u, {
      attrs: 'attribute vec3 at;',
      vary: 'varying vec3 vAt;',
      vert: 'vAt=at;',
      head: LIE,
      options: { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 },
      body: `
    gx=dFdx(vP.xz);gy=dFdy(vP.xz);vec2 q=vAt.xy;float g=Tx(uGrain,vP.xz*.31,.31).g,w=Tx(uGrain,vP.xz*.045,.045).a,fine=Tx(uGrain,vP.xz*.13,.13).a,px=max(length(gx)+length(gy),.01);
    if(vAt.z<.5){
      vec2 e=vec2(${'34.,26.'})-abs(q);if(min(e.x,e.y)<.9+(w-.5)*3.)discard;
      c=vec3(.25,.225,.18)*(.45+1.*g)*(.75+.5*fine);float rut=smoothstep(.7,.0,abs(abs(fract(q.x/12.5+.2)-.5)*12.5-1.6));c*=1.-.22*rut;c=mix(c,vec3(.07,.10,.03)*(.5+g),smoothstep(.62,.74,w)*.8);
    }else{
      // q: metres from home plate along the two foul lines. Bases 27 m apart
      float home=length(q),mound=length(q-13.),inner=max(q.x,q.y),d=1e3,edge=(w-.5)*1.2;
      float skin=step(length(q-13.)+edge*.5,24.)*step(-1.8,min(q.x,q.y)),grassy=step(2.6+edge*.3,min(q.x,q.y))*step(inner,24.4+edge*.3)*step(3.4,home)*step(2.6,mound);
      float dirt=max(skin*(1.-grassy),max(step(home,4.2+edge*.3),step(mound,2.6)));
      float line=smoothstep(px,-px,abs(min(abs(q.x),abs(q.y)))-.09)*step(-.1,min(q.x,q.y))*step(2.2,home);
      vec2 b=abs(fract(q/27.+.5)-.5)*27.;float base=step(max(b.x,b.y),.34)*step(inner,28.)*step(1.,home)*step(-1.,min(q.x,q.y));
      if(dirt+line+base<.5)discard;
      c=vec3(.245,.128,.062)*(.6+.75*g)*(.78+.45*fine);c=mix(c,vec3(.60,.58,.52),max(line*(.55+.45*fine),base));
    }`,
    })
  )
}
// The street of the race. Columns from the middle outwards; beyond the pavement it runs on as lawn until the land takes over
export function street(c, P, u, raceLine) {
  const L = c.len,
    N = round(L / 2.5),
    pos = [],
    nor = [],
    uv = [],
    ex = [],
    ix = []
  const half = [
    [0, 0.0],
    [3, 0],
    [6, 0],
    [-0.62, 0],
    [0, -0.035],
    [0, -0.035, 1],
    [0.05, 0.13, 1],
    [0.05, 0.13],
    [0.36, 0.145],
    [0.36, 0.145],
    ['f', 0.15],
    ['g', 0.05],
  ] // from the kerb where negative or small; f: fence, g: end
  const cols = []
  for (const side of [-1, 1]) half.forEach(([o, y, face], i) => cols.push({ side, i, y, face: !!face, o }))
  const x = (k, e) => (k.i < 3 ? k.o : k.o === 'f' ? 12.3 : k.o === 'g' ? 16.5 : e + k.o)
  const M = cols.length
  for (let j = 0; j <= N; j++) {
    const s = (L * j) / N,
      low = lowered(c, s),
      e = c.road.half(s),
      b = c.at(s - 1.5),
      d = c.at(s + 1.5)
    for (const k of cols) {
      const X = x(k, e),
        o = X * k.side,
        p = c.at(s, o),
        q = c.at(s, o + 0.5),
        r = c.at(s, o - 0.5),
        far = k.o === 'g',
        lie = far
          ? P.height(p.x, p.z) + (k.side > 0 ? 0.05 * (1 - low) : 0.05)
          : p.y + k.y * (k.side > 0 ? 1 - low : 1)
      // Normal from the lie of the road across and along
      const ax = q.x - r.x,
        ay = q.y - r.y,
        az = q.z - r.z,
        bx = d.x - b.x,
        by = d.y - b.y,
        bz = d.z - b.z
      let nx = ay * bz - az * by,
        ny = az * bx - ax * bz,
        nz = ax * by - ay * bx
      const l = (ny < 0 ? -1 : 1) * hypot(nx, ny, nz)
      nx /= l
      ny /= l
      nz /= l
      if (k.face) {
        nx = -cos(p.a) * k.side * 0.96
        nz = -sin(p.a) * k.side * 0.96
        ny = 0.28
      }
      pos.push(p.x, lie, p.z)
      nor.push(nx, ny, nz)
      uv.push(o, s)
      ex.push(e)
    }
  }
  const skip = (s) => over(c, s, GLASS)
  for (let j = 0; j < N; j++) {
    if (skip((L * (j + 0.5)) / N)) continue
    for (let m = 0; m < M - 1; m++) {
      if (
        cols[m].side !== cols[m + 1].side ||
        (shore(c.at((L * (j + 0.5)) / N, cols[m].side * 13).x) < 0 && m % half.length > 8) ||
        m % half.length === 4 ||
        m % half.length === 6 ||
        m % half.length === 8
      )
        continue
      const a = j * M + m,
        b = a + M
      cols[m].side > 0 ? ix.push(a, a + 1, b, a + 1, b + 1, b) : ix.push(a, b, a + 1, a + 1, b, b + 1)
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3))
  g.setAttribute('at', new T.Float32BufferAttribute(uv, 2))
  g.setAttribute('brim', new T.Float32BufferAttribute(ex, 1))
  g.setIndex(ix)
  const { map, turns } = raceLine(c.id)
  u.uLine = { value: map }
  const vary = 'varying vec2 vAt,vRace;varying float vBrim;'
  return new T.Mesh(
    g,
    matter('street', u, {
      attrs: 'attribute vec2 at;attribute float brim;uniform sampler2D uLine;',
      vary,
      head: LIE + WET + REFLECT + 'uniform float uTime;',
      vert: `vAt=at;vBrim=brim;{float row=fract(at.y/${f(L)}+1e-5);int rows=textureSize(uLine,0).x;vRace=texelFetch(uLine,ivec2(min(int(row*float(rows)+.5),rows)%rows,0),0).rg;vRace.y=vRace.y*2.-1.;}`,
      body: `
    gx=dFdx(vAt);gy=dFdy(vAt);float q=abs(vAt.x),w=max(abs(gx.x)+abs(gy.x),.008),s=vAt.y,gl,mark=0.;vec2 P=vP.xz;vec2 L=vec2(vAt.x,s);
    if(q<vBrim){
      float tile=floor(s/69.6),flip=mod(tile,2.)<1.?1.:-1.;vec3 r=textureGrad(uWorn,vec2(vAt.x*flip/17.4+.5,s/69.6),gx*vec2(flip/17.4,1./69.6),gy*vec2(flip/17.4,1./69.6)).rgb;
      c=oldTar(L,gl);float n=Tx(uGrain,L*.31,.31).g,wide=Tx(uGrain,L*.021,.021).a;
      c*=mix(1.,r.r*2.,.85);
      // Two worn lanes each way, the rubber of the day's practice, tar in the cracks
      float lane=exp(-pow((abs(q-4.3)-1.15)/.42,2.));c*=1.-.13*lane;
      float off=(abs(vAt.x-vRace.x)-1.05)/.55,rub=exp(-off*off)*(.25+.75*vRace.y)*clamp(.75+wide*.5,0.,1.);c*=1.-.66*rub;
      float tar=smoothstep(.16,.62,r.g+(n-.5)*.30),crack=smoothstep(.10,.30,r.g)*(1.-tar)*.5;c=mix(c,vec3(.030,.030,.031)*(.8+.5*wide),tar*.62);c*=1.-.42*crack;
      // Paint: a double yellow line in the bends, broken in the straights; white where cars park
      float chip=smoothstep(.12,.50,n*.8+wide*.55-.12),tight=clamp(vRace.y,0.,1.);
      float yes=smoothstep(w,-w,abs(abs(vAt.x)-.17)-.075),dash=smoothstep(w,-w,abs(vAt.x)-.085)*step(fract(s/12.),.36),line=mix(dash,yes,step(.35,tight));
      c=mix(c,vec3(.62,.36,.055)*(.8+.4*n),line*chip*(1.-.6*rub)*(1.-tar*.7));mark=line*chip*.55;
      c=mix(c,vec3(.52,.50,.45)*(.8+.4*n),smoothstep(w,-w,abs(q-vBrim+1.05)-.065)*chip*.85*(1.-tar*.7));mark=max(mark,smoothstep(w,-w,abs(q-vBrim+1.05)-.065)*(.35+.65*chip));
      float iron=smoothstep(.45,.6,r.b);c=mix(c,vec3(.085,.078,.072)*(.5+r.b*.8),iron);wet=mix(.10,.42,max(tar,iron))+.12*rub;
      // Gutter: concrete, dirt along the kerb
      float gut=smoothstep(-w,w,q-vBrim+.60);if(gut>0.){vec3 k=concrete(vec2(q,s),vec2(9.,3.),far)*(.78+.2*smoothstep(0.,.45,vBrim-q));if(iron>.5)k=c;c=mix(c,k,gut);}
      vec2 e=(Tx(uSlope,L*.31,.31).rg-.5)*(1.-tar)*1.4;N=normalize(N+vec3(e.x,0.,e.y));
    }else if(q<vBrim+.36){
      c=concrete(vec2(3.3,s),vec2(9.,3.),far)*1.12;float day=smoothstep(.35,.6,vRace.y);
      if(day>0.){vec3 paint=fract(s/3.)>.5?vec3(.56,.54,.49):vec3(.38,.055,.035);c=mix(c,paint*(.7+.5*Tx(uGrain,L*.4,.4).b),day*.85*smoothstep(.25,.5,Tx(uGrain,L*.13,.13).a+.2));}
      open=.8;mark=.20;float st=edge(Map(P).g);if(st>0.){c=mix(c,oldTar(P,gl),st);mark*=1.-st;}
    }else if(q<12.15){
      c=concrete(vec2(q-vBrim-.36,s),vec2(1.7,1.7),far)*.92;float moss=smoothstep(.62,.8,Tx(uGrain,L*.05,.05).a);c=mix(c,c*vec3(.55,.62,.42),moss*.5);
      open=mix(1.,.55,smoothstep(11.2,12.1,q));
      float st=edge(Map(P).g);if(st>0.)c=mix(c,oldTar(P,gl),st);
    }else{
      vec3 m=Map(P);float ao=m.b,st=edge(m.g),co=edge(m.r)*(1.-st);
      vec3 K=N;c=lawn(P,ao*mix(.45,1.,smoothstep(12.1,13.,q)),K,far);if(co>0.)c=mix(c,concrete(P,vec2(2.25),far),co);if(st>0.)c=mix(c,oldTar(P,gl),st);N=normalize(mix(K,N,max(co,st)));open=mix(.3,1.,ao)*mix(.55,1.,smoothstep(12.1,13.2,q));
    }
    if(uWet>0.){
      // Water stands along the gutters and in the low places; elsewhere the stones shine
      float low=Tx(uGrain,vec2(q*sign(vAt.x)*.045,s*.0125),.03).a,gut=smoothstep(2.3,.45,abs(vBrim-.35-q))*step(q,vBrim+.02),pool=smoothstep(.55,.72,low*.75+gut*.30+.06)*step(q,12.2)*smoothstep(.45,1.,uWet),w_=uWet*step(q,16.4);
      float g=Tx(uGrain,L*.31,.31).g;float hard=step(q,12.15);
      c*=mix(1.,mix(mix(.72,.46,hard),.92,mark),w_);c=mix(c,vec3(.010,.011,.012),pool*.8);wet*=1.-.5*w_;
      float ring=uRain>0.?Rings(P,uTime)*uRain*smoothstep(34.,6.,far)*hard:0.;
      N=normalize(mix(N,vec3(0.,1.,0.),pool*.9));
      if(hard>0.)glow+=Shine(vP,V,pool,(g-.42)*.075*(1.-pool)+ring*.05)*w_*mix(.55+.7*g,1.25,pool);
      glow+=(sky_*.35+townBeams(vP,vec3(0.,1.,0.))*.10)*ring*.55;
      glow+=(sky_*.42+uAir*.12)*(.24+.76*pow(1.-max(V.y,0.),4.))*mix(.62+.3*g,1.15,pool)*w_*hard;
    }
    if(night_>.01){
      // Paint with glass beads and the pale kerb throw the headlamps back; along the wet edge of the kerb runs a thin light
      glow+=c*mark*Retro(vP)*night_*1.5;
      float arris=smoothstep(.10+w,.02,abs(q-vBrim-.05));glow+=c*(sky_*3.2+Lamps(vP)*.8)*arris*night_*(.35+.65*uWet);
    }`,
    })
  )
}
export const PIECES = LIE
export { repairs }
