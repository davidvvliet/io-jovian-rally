// Juniper Heights, what lies on the ground: lawns, drives, side streets, the street the race runs on with its kerbs and pavements.
//   const G=bake(gl)                 pictures painted by the graphics card in a few ms: grain (blades, stones, concrete, clouds) for everything that is not painted by hand (juniper-paint.js)
//   const m=townMap(P)               lots, drives, side streets and shade around things, painted from the plan, half a metre a dot
//   ground(c,P,u)                    [meshes] land and street, lit like the houses (juniper-light.js)
import * as T from 'three'
import { TURN, END, LAND, near, shore, lowered, GLASS, over } from './juniper.js'
import { matter } from './juniper-light.js'
import { dice } from './juniper-plan.js'
import { WET } from './juniper-rain.js'
import { REFLECT } from './juniper-marks.js'
import { TILE } from './juniper-paint.js'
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
  const grain = target()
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
  quad.geometry.dispose()
  return (kept = { grain: grain.texture, run })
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
uniform sampler2D uGrain,uMap,uTar,uWalk,uLawn;
vec2 gx,gy;                                              // metres from dot to dot, taken before the branches: inside them the card guesses wrong at the seams
vec4 Tx(sampler2D t,vec2 uv,float k){return textureGrad(t,uv,gx*k,gy*k);}
vec3 Map(vec2 p){return textureGrad(uMap,vec2(p.x/MW,(p.y+ME)/(2.*ME)),gx/vec2(MW,2.*ME),gy/vec2(MW,2.*ME)).rgb;}
float edge(float v){float w=clamp((length(gx)+length(gy))*.35,.04,.5);return smoothstep(.5-w,.5+w,v);}
// Painted: one look at the picture, one at the wide drift that hides its repeats
// What a puddle on the street sees: the bright end of the town, and on Main Street the fronts of the shops with their lit windows
vec3 Mirror(vec3 p,vec3 V,float bump,float waver,vec3 light,float night){
  vec3 r=vec3(-V.x+waver*.03,max(V.y+bump,.01),-V.z);float up=r.y+waver*.11;
  // Trees and roofs stand dark against the haze: their outline is read from the grain where the mirrored ray leaves the street
  vec2 d=normalize(r.xz+vec2(1e-4)),hit=p.xz+d*24.;float crown=Tx(uGrain,hit*.0215,.0215).a+.35*(Tx(uGrain,hit*.083,.083).a-.5),line=.05+.40*smoothstep(.38,.66,crown);
  float cloud=Tx(uGrain,hit*vec2(.031,.012)+up*.2,.031).a;
  vec3 m=light*mix(vec3(.50,.43,.36),vec3(1.22,1.06,.80),smoothstep(.04,.50,up+(cloud-.5)*.35));
  m=mix(vec3(.055,.062,.034)*light*1.4,m,smoothstep(line-.05,line+.05,up));
  float shops=smoothstep(14.,10.,abs(p.x))*smoothstep(170.,130.,p.z)*smoothstep(-4.,6.,p.z);
  if(shops>0.&&abs(r.x)>.01){                             // water is never still: the picture wavers and its edges run into each other
    float t=(15.-sign(r.x)*p.x)/abs(r.x),h=r.y*t+waver*.5,z=p.z+r.z*t+waver*1.6,k=fract(floor(z/11.)*.618),pane=abs(fract(z/2.75)-.5);
    vec3 wall=mix(vec3(.17,.095,.065),vec3(.24,.21,.16),smoothstep(.35,.6,k))*(light*1.6+.02);
    wall=mix(wall,vec3(.80,.60,.32)*(.36+.6*night),smoothstep(.2,.9,h)*smoothstep(3.3,2.5,h)*smoothstep(.48,.36,pane));
    m=mix(m,wall,shops*smoothstep(8.,5.6,h));}
  return m;
}
vec3 concrete(vec2 p){return Tx(uWalk,p*${f(1 / TILE.walk[0], 5)},${f(1 / TILE.walk[0], 5)}).rgb*(.72+.56*Tx(uGrain,p*.021,.021).a);}
vec3 lawn(vec2 p,float ao){
  float wide=Tx(uGrain,p*.0127,.0127).a;vec3 c=Tx(uLawn,p*${f(1 / TILE.lawn[0], 5)},${f(1 / TILE.lawn[0], 5)}).rgb;
  c*=mix(vec3(.72,.86,.80),vec3(1.38,1.14,.86),smoothstep(.30,.72,wide));                // lush and cool here, dry and warm there
  return mix(c,vec3(.125,.088,.060)*(.5+c.g*3.),smoothstep(.62,.30,ao)*.8);              // trodden earth beside walls and under trees
}
vec3 oldTar(vec2 p){return Tx(uTar,p*vec2(${f(1 / TILE.tar[0], 5)},${f(1 / TILE.tar[1], 5)})+vec2(.13,.29),${f(1 / TILE.tar[0], 5)}).rgb*(.76+.5*Tx(uGrain,p*.019,.019).a);}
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
    gx=dFdx(vP.xz);gy=dFdy(vP.xz);vec3 m=Map(vP.xz);float ao=m.b,st=edge(m.g),co=edge(m.r)*(1.-st);vec2 q=vP.xz;
    if(co+st<.995)c=lawn(q,ao);
    if(co>.0)c=mix(c,concrete(q),co);
    if(st>.0)c=mix(c,mix(oldTar(q),vec3(.33,.31,.27),smoothstep(.98,.80,m.g)*.8),st);
    open=mix(.25,1.,ao);`,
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
export function* street(c, P, u, raceLine) {
  // in bites, for the menu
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
    if (j % 120 === 119) yield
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
  yield
  const { map, turns } = raceLine(c.id)
  u.uLine = { value: map }
  yield
  const vary = 'varying vec2 vAt,vRace;varying float vBrim;'
  return new T.Mesh(
    g,
    matter('street', u, {
      attrs: 'attribute vec2 at;attribute float brim;uniform sampler2D uLine;',
      vary,
      head: LIE + WET + REFLECT + 'uniform float uTime;',
      vert: `vAt=at;vBrim=brim;{float row=fract(at.y/${f(L)}+1e-5);int rows=textureSize(uLine,0).x;vRace=texelFetch(uLine,ivec2(min(int(row*float(rows)+.5),rows)%rows,0),0).rg;vRace.y=vRace.y*2.-1.;}`,
      body: `
    gx=dFdx(vAt);gy=dFdy(vAt);float q=abs(vAt.x),w=max(abs(gx.x)+abs(gy.x),.008),s=vAt.y,mark=0.,hold=0.,rut=0.;vec2 P=vP.xz,L=vec2(vAt.x,s);
    if(q<vBrim){
      vec4 r=textureGrad(uTar,vec2(vAt.x/${f(TILE.tar[0])}+.5,s*${f(round(L / TILE.tar[1]) / L, 7)}),gx*vec2(${TILE.tar.map((v) => f(1 / v, 5))}),gy*vec2(${TILE.tar.map((v) => f(1 / v, 5))}));
      float wide=Tx(uGrain,L*.021,.021).a;c=r.rgb*mix(vec3(.80,.82,.92),vec3(1.18,1.12,1.02),smoothstep(.25,.75,wide));hold=r.a-.5;    // hold: where rubber and water take first
      // The rubber of the day's practice, painted lines worn along the strokes
      float off=(abs(vAt.x-vRace.x)-1.05)/.7,rub;rut=exp(-off*off);rub=smoothstep(.22,.85,rut*(.35+.65*vRace.y)+hold*.6);c*=mix(vec3(1.),vec3(.46,.45,.52),rub);
      // Paint: a double yellow line in the bends, broken in the straights; white where cars park
      float chip=smoothstep(-.42,-.12,hold),tight=clamp(vRace.y,0.,1.);
      float yes=smoothstep(w,-w,abs(abs(vAt.x)-.17)-.075),dash=smoothstep(w,-w,abs(vAt.x)-.085)*step(fract(s/12.),.36),line=mix(dash,yes,step(.35,tight));
      c=mix(c,vec3(.66,.38,.055),line*chip*(1.-.5*rub));mark=line*chip*.55;
      float side=smoothstep(w,-w,abs(q-vBrim+1.05)-.065);c=mix(c,vec3(.56,.54,.49),side*chip*.9);mark=max(mark,side*(.35+.65*chip));
      // Gutter: concrete, dirt and leaves along the kerb
      float gut=smoothstep(-w,w,q-vBrim+.60);c=mix(c,vec3(.30,.275,.235)*(.72+.5*wide+.35*hold)*(.70+.30*smoothstep(0.,.45,vBrim-q)),gut);
      c=mix(c,vec3(.20,.135,.070),smoothstep(.35,.9,(q-vBrim+1.9)*.42+hold*.9+wide*.3-.1)*.45);
    }else if(q<vBrim+.36){
      c=concrete(vec2(3.3,s))*1.12;float day=smoothstep(.35,.6,vRace.y);
      if(day>0.){vec3 paint=fract(s/3.)>.5?vec3(.60,.58,.52):vec3(.42,.050,.035);c=mix(c,paint*(.6+1.3*c.g),day*.9);}
      open=.8;mark=.20;float st=edge(Map(P).g);if(st>0.){c=mix(c,oldTar(P),st);mark*=1.-st;}
    }else if(q<12.15){
      c=concrete(vec2(q-vBrim-.36,s));open=mix(1.,.55,smoothstep(11.2,12.1,q));
      float st=edge(Map(P).g);if(st>0.)c=mix(c,oldTar(P),st);
    }else{
      vec3 m=Map(P);float ao=m.b,st=edge(m.g),co=edge(m.r)*(1.-st);
      if(co+st<.995)c=lawn(P,ao*mix(.45,1.,smoothstep(12.1,13.,q)));if(co>0.)c=mix(c,concrete(P),co);if(st>0.)c=mix(c,oldTar(P),st);open=mix(.3,1.,ao)*mix(.55,1.,smoothstep(12.1,13.2,q));
    }
    if(uWet>0.&&q<16.4){
      // Water stands along the gutters and in the low places. Everything it mirrors is drawn out into strokes
      float hard=step(q,12.15),low=Tx(uGrain,vec2(vAt.x*.052+.31+.11*sin(s*${f((2 * PI * round(L / 140)) / L, 7)}),s*${f(round(L * 0.0173) / L, 7)}),.03).a,gut=smoothstep(1.9,.25,abs(vBrim-.35-q))*step(q,vBrim+.02),lie=(low*.86+gut*.15+rut*.03+hold*.10+.01),wetter=step(q,vBrim)*hard*smoothstep(.45,1.,uWet),pool=smoothstep(.572,.632,lie)*wetter;
      c*=mix(vec3(1.),mix(mix(vec3(.72),vec3(.44,.45,.52),hard),vec3(.92),mark),uWet);c*=1.-.45*smoothstep(.53,.585,lie)*wetter;c=mix(c,vec3(.010,.012,.016),pool*.85);
      if(hard>0.){
        float ring=uRain>0.?Rings(P,uTime)*uRain*smoothstep(34.,6.,far):0.,stroke=mix(clamp(.80+1.5*hold,.15,1.5),1.2,pool);
        glow+=Shine(vP,V,pool,hold*.05*(1.-pool)+ring*.05)*uWet*stroke;
        glow+=(sky_*.35+townBeams(vP,vec3(0.,1.,0.))*.10)*ring*.55;
float slant=1.-max(V.y,0.);
        glow+=(sky_*.42+uAir*.12)*(.24+.76*slant*slant*slant*slant)*.70*stroke*uWet*(1.-pool);
        if(pool>0.)glow+=Mirror(vP,V,ring*.05,hold+(low-.6)*2.,sky_*.40+uAir*1.05,night_)*(.12+.86*slant*slant*slant)*pool*uWet;
      }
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
