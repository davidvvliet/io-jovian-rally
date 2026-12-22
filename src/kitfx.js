// How the seven power-ups look. kitview.js draws the pickups and calls this; rules and numbers live in kit.js.
//   slug: a tungsten needle from a mass driver, white-hot behind      vent: the road breaks open and a column of gas and grit stands in it, lit from below
//   field: lines of force, seen at the edge and where something hits them      tow: a steel cable with a grapple, humming
//   well: light, road and dust bend into it      overburn: a flame with shock diamonds      storm: a ring burnt into the road, then the bolt
// Everything is instanced: six draw calls at most, each only while there is something to draw. All positions are world positions
// and pass through mvPosition, so that the bent worlds of wonders.js bend them too.
import * as T from 'three'
import { random, TAU, PI, sin, cos, abs, max, min, hypot } from './moonkit.js'
import { RULES } from './kit.js'

// Where a kart's flames come out, in its own axes: across, up, along, radius. Karts that know better have a list of their own (exits)
export const JETS = [
  [-0.57, 0.81, -2.4, 0.335],
  [0.57, 0.81, -2.4, 0.335],
]
const DECK = 0.32,
  NEAR = 130 // the road lies DECK above course.ground; nothing is drawn beyond NEAR
const calm = matchMedia('(prefers-reduced-motion: reduce)')
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x),
  lerp = (a, b, t) => a + (b - a) * t
const PREMIXED = {
  transparent: true,
  depthWrite: false,
  side: T.DoubleSide,
  blending: T.CustomBlending,
  blendSrc: T.OneFactor,
  blendDst: T.OneMinusSrcAlphaFactor,
}

// ---- Batches: one mesh, sixteen numbers per copy ----
class Batch {
  constructor(scene, shape, n, mat, order) {
    const g = new T.InstancedBufferGeometry()
    for (const k in shape) g.setAttribute(k, new T.Float32BufferAttribute(...shape[k]))
    this.n = 0
    this.max = n
    this.data = new Float32Array(n * 16)
    const b = (this.buf = new T.InstancedInterleavedBuffer(this.data, 16).setUsage(T.DynamicDrawUsage))
    ;['iA', 'iB', 'iC', 'iD'].forEach((k, i) =>
      g.setAttribute(k, new T.InterleavedBufferAttribute(b, 4, i * 4))
    )
    const m = (this.mesh = new T.Mesh(g, mat))
    m.frustumCulled = false
    m.renderOrder = order
    m.userData.raw = true
    scene.add(m)
    this.cold = 4 // drawn, out of sight, in the first frames of the countdown: nothing is compiled in the race
  }
  put(a, b, c, d, e, f, g, h, i, j, k, l, m, n, o, p) {
    if (this.n >= this.max) return
    if (this.by) {
      const x = this.by(a)
      if (this.two) e += x - a
      a = x
    }
    const q = this.data,
      z = this.n++ * 16
    q[z] = a
    q[z + 1] = b
    q[z + 2] = c
    q[z + 3] = d
    q[z + 4] = e
    q[z + 5] = f
    q[z + 6] = g
    q[z + 7] = h
    q[z + 8] = i
    q[z + 9] = j
    q[z + 10] = k
    q[z + 11] = l
    q[z + 12] = m
    q[z + 13] = n
    q[z + 14] = o
    q[z + 15] = p
  }
  flush() {
    if (this.cold) {
      this.cold--
      if (!this.n) this.put(0, -9e3, 0, 1, 0, -9e3, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0)
    }
    this.mesh.geometry.instanceCount = this.n
    this.mesh.visible = this.n > 0
    if (this.n) this.buf.needsUpdate = true
    this.n = 0
  }
  dispose() {
    this.mesh.removeFromParent()
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
  }
}

// ---- Shapes ----
const strip = (n) => {
  const p = []
  for (let i = 0; i < n; i++) {
    const a = i / n,
      b = (i + 1) / n
    for (const [x, y] of [
      [-1, a],
      [1, a],
      [1, b],
      [-1, a],
      [1, b],
      [-1, b],
    ])
      p.push(x, y, 0)
  }
  return { position: [p, 3] }
}
const sheet = (n) => {
  const p = [],
    q = (i) => (i / n) * 2 - 1,
    m = (i) => min(abs(q(i)), abs(q(i + 1)))
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++)
      if (hypot(m(i), m(j)) < 1)
        for (const [x, y] of [
          [i, j],
          [i + 1, j],
          [i + 1, j + 1],
          [i, j],
          [i + 1, j + 1],
          [i, j + 1],
        ])
          p.push(q(x), q(y), 0)
  return { position: [p, 3] }
}
const dome = (n) => {
  const g = new T.IcosahedronGeometry(1, n).attributes.position,
    p = []
  for (let i = 0; i < g.count; i += 3) {
    if (max(g.getY(i), g.getY(i + 1), g.getY(i + 2)) < -0.42) continue
    for (let j = 0; j < 3; j++) p.push(g.getX(i + j), g.getY(i + j), g.getZ(i + j))
  }
  return { position: [p, 3] }
}
// Turned and bent metal. part: 0 slug, 1 grapple; how hot it can get; 0 bright, 1 copper, 2 blackened
const LONG = 2.4 // metres from nose to tail. slot.js draws the same dart from the same shares of this
function steel() {
  const pos = [],
    nor = [],
    part = [],
    put = (p, n, k) => {
      pos.push(...p)
      nor.push(...n)
      part.push(...k)
    }
  const lathe = (id, prof, N, kind = 0, hot = () => 0) => {
    for (let i = 0; i < prof.length - 1; i++) {
      const [z0, r0] = prof[i],
        [z1, r1] = prof[i + 1],
        l = hypot(z1 - z0, r1 - r0) || 1,
        nr = (z1 - z0) / l,
        nz = -(r1 - r0) / l
      const at = (a, z, r) => [
        [r * cos(a), r * sin(a), z],
        [nr * cos(a), nr * sin(a), nz],
        [id, hot(z), kind],
      ]
      for (let j = 0; j < N; j++) {
        const a = (j * TAU) / N,
          b = ((j + 1) * TAU) / N,
          A = at(a, z0, r0),
          B = at(b, z0, r0),
          C = at(b, z1, r1),
          D = at(a, z1, r1)
        for (const v of [A, B, C, A, C, D]) put(...v)
      }
    }
  }
  const facet = (P, k) => {
    const [a, b, c] = P,
      u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
      v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]],
      n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]],
      l = hypot(...n) || 1
    for (let i = 1; i < P.length - 1; i++)
      for (const q of [P[0], P[i], P[i + 1]])
        put(
          q,
          n.map((x) => x / l),
          k(q)
        )
  }
  // The slug, nose at -z: a needle, two sets of four shoes that ran in the launch rails, long narrow fins, a hot cup for a tail
  const at = (u) => (u - 0.5) * LONG,
    hot = (z) => clamp((z / LONG + 0.5 - 0.88) / 0.11),
    turn = (P, ...o) =>
      lathe(
        0,
        P.map(([u, r]) => [at(u), r * LONG]),
        20,
        ...o
      )
  turn([
    [0, 0],
    [0.004, 0.0035],
    ...[1, 2, 3, 4, 5, 6, 7, 8].map((i) => [
      (0.38 * i) / 8,
      0.0035 + 0.0345 * Math.sin(((i / 8) * PI) / 2) ** 0.9,
    ]),
    [0.43, 0.038],
  ])
  turn(
    [
      [0.43, 0.038],
      [0.43, 0.034],
      [0.445, 0.034],
      [0.445, 0.038],
    ],
    2
  )
  turn([
    [0.445, 0.038],
    [0.7, 0.038],
  ])
  turn(
    [
      [0.7, 0.038],
      [0.7, 0.034],
      [0.712, 0.034],
      [0.712, 0.038],
    ],
    2
  )
  turn(
    [
      [0.712, 0.038],
      [0.88, 0.038],
      [1, 0.036],
      [1, 0.028],
      [0.975, 0.018],
      [0.97, 0],
    ],
    0,
    hot
  )
  for (let f = 0; f < 4; f++) {
    const w = (f * PI) / 2 + PI / 4,
      W = (f * PI) / 2,
      t = (w, x, u, r) => [r * LONG * cos(w) - x * sin(w), r * LONG * sin(w) + x * cos(w), at(u)],
      k = (c) => () => [0, 0, c],
      h = 0.0045 * LONG,
      S = [
        [0.7, 0.036],
        [0.93, 0.098],
        [1.01, 0.098],
        [0.985, 0.034],
      ]
    for (const s of [-1, 1])
      facet(
        (s > 0 ? S : [...S].reverse()).map((q) => t(w, s * h, ...q)),
        k(2)
      )
    for (let i = 0; i < 3; i++)
      facet([t(w, -h, ...S[i]), t(w, h, ...S[i]), t(w, h, ...S[i + 1]), t(w, -h, ...S[i + 1])], k(2))
    for (const [u, v] of [
      [0.47, 0.545],
      [0.6, 0.675],
    ]) {
      // a shoe: dark steel, its worn copper face outside
      const g = 0.015 * LONG,
        q = 0.012,
        B = [
          [u, 0.034],
          [u + q, 0.053],
          [v - q, 0.053],
          [v, 0.034],
        ]
      for (const s of [-1, 1])
        facet(
          (s > 0 ? B : [...B].reverse()).map((p) => t(W, s * g, ...p)),
          k(2)
        )
      for (let i = 0; i < 3; i++)
        facet(
          [t(W, -g, ...B[i]), t(W, g, ...B[i]), t(W, g, ...B[i + 1]), t(W, -g, ...B[i + 1])],
          k(i === 1 ? 1 : 2)
        )
    }
  }
  // The grapple: a hub and four claws that close on whatever they hit
  lathe(
    1,
    [
      [-0.1, 0],
      [-0.1, 0.05],
      [-0.02, 0.085],
      [0.1, 0.085],
      [0.16, 0.045],
      [0.3, 0.035],
      [0.3, 0],
    ],
    12
  )
  lathe(
    1,
    [
      [0.1, 0.086],
      [0.11, 0.1],
      [0.15, 0.1],
      [0.16, 0.06],
    ],
    12,
    1
  )
  for (let c = 0; c < 4; c++) {
    const w = (c * PI) / 2 + PI / 4,
      P = [
        [0.03, 0.06],
        [-0.08, 0.22],
        [-0.27, 0.3],
        [-0.44, 0.22],
        [-0.52, 0.1],
      ],
      W = [0.052, 0.058, 0.052, 0.04, 0.006]
    const t = (j, s) => {
      const [z, r] = P[j],
        k = W[j],
        [x, y] = [
          [-k, -k * 0.6],
          [k, -k * 0.6],
          [k, k * 0.6],
          [-k, k * 0.6],
        ][s % 4]
      return [(r + y) * cos(w) - x * sin(w), (r + y) * sin(w) + x * cos(w), z]
    }
    for (let i = 0; i < 4; i++)
      for (let s = 0; s < 4; s++) facet([t(i, s), t(i, s + 1), t(i + 1, s + 1), t(i + 1, s)], () => [1, 0, 0])
  }
  return { position: [pos, 3], normal: [nor, 3], part: [part, 3] }
}

// ---- Shaders ----
const IN = 'attribute vec4 iA,iB,iC,iD;uniform float time;varying vec4 vC,vD;\n#include <fog_pars_vertex>\n'
const SQ = 'float sq(float x){return x*x;}\n'
const OUT = `
  #ifdef USE_FOG
    o*=1.-smoothstep(fogNear,fogFar,vFogDepth);
  #endif
  o.rgb=max(o.rgb,0.);o.rgb=mix(o.rgb,1.-exp(-o.rgb*1.3),.8);
  gl_FragColor=o;
}`
// Strips from A to B that always face the camera. iA, iB: ends and half widths. iC: kind, age, seed, power. iD: see each kind
const beam = {
  vertexShader: `${IN}uniform float px;varying vec2 vQ;varying float vLen,vFar,vThin;
void main(){
  float v=position.y,u=position.x;vQ=vec2(u,v);vC=iC;vD=iD;vLen=length(iB.xyz-iA.xyz);
  vec3 a=(viewMatrix*vec4(iA.xyz,1.)).xyz,b=(viewMatrix*vec4(iB.xyz,1.)).xyz,p=mix(a,b,v),d=normalize(b-a+vec3(0.,1e-5,0.));
  vec3 s=cross(d,p);float l=length(s);s=l>1e-4?s/l:vec3(1.,0.,0.);
  float w=mix(iA.w,iB.w,v),wide=max(w,-p.z*px);vThin=w/wide;vFar=length(p);
  vec4 mvPosition=vec4(p+s*u*wide,1.);
  gl_Position=projectionMatrix*mvPosition;
  #include <fog_vertex>
}`,
  fragmentShader:
    SQ +
    `
uniform sampler2D boil;uniform float time,night;uniform vec3 soil,key,high;varying vec2 vQ;varying vec4 vC,vD;varying float vLen,vFar,vThin;
#include <fog_pars_fragment>
void main(){
  float u=vQ.x,v=vQ.y,k=vC.x,seed=vC.z,on=vC.w,x2=u*u;vec4 o=vec4(0.);
  if(k<1.5){                                                         // slug: a thin line of shocked gas, white at the metal. vD.xy: which part of the trail this is
    v=mix(vD.x,vD.y,v);float n=texture2D(boil,vec2(seed,v*2.1-time*6.)).r,w=1.-v;
    o.rgb=vec3(3.4,2.7,1.8)*exp(-x2*60.)*w*sqrt(w)+vec3(2.6,.95,.20)*exp(-x2*9.)*w*w*(.45+.8*n);
    o.rgb*=on;o.a=min(.5,dot(o.rgb,vec3(.15)));
  }else if(k<2.5){                                                   // vent: three shells of a hollow jet, front and back of each
    float y=v*vLen,dens=0.,lit=0.,A0=0.,cut=mix(.30,.60,v*v)+(1.-on)*.5;
    for(int i=0;i<3;i++){
      float f=float(i),x=u/(1.-.29*f);if(abs(x)>=1.)continue;
      float c=sqrt(1.-x*x),a=asin(x)*.3183;vec2 p=vec2(a*.62+seed+f*.37,y*.052-time*(1.05+.3*f));
      float A=texture2D(boil,p).r,B=texture2D(boil,vec2(1.31-p.x,p.y+.41)).r,m=smoothstep(cut,cut+.30,A);
      dens+=(m+.7*smoothstep(cut,cut+.30,B))*c*(.42+.24*f);lit+=m*(A-B)*(.5+.5*x);A0=max(A0,m*c);
    }
    float front=1.-smoothstep(vD.x-.16,vD.x,v),a=(1.-exp(-dens*(1.9-1.1*v)))*front*(1.-smoothstep(.62,1.,v))*smoothstep(1.6,6.5,vFar);
    vec3 body=mix(soil,vec3(dot(soil,vec3(.333))),.45)*(high*1.2+key*.42*(.7+1.1*lit)+.04)*(1.+.9*lit);
    vec3 below=vec3(1.05,.30,.045)*exp(-y*1.05)+vec3(1.1,.62,.2)*exp(-y*3.4)+vec3(.13,.042,.010)*exp(-y*.32);
    o=vec4((body+(below*(1.+1.4*night)+vec3(.75,.30,.10)*night*exp(-y*.16)*(.5+lit))*(.25+.75*A0)*(1.+1.3*lit))*a,a*.95);
  }else if(k<3.5){                                                   // a white-hot point with its glow. vD: colour
    float r=length(vec2(u,v*2.-1.));o.rgb=(vec3(3.2)*exp(-r*r*70.)+vD.rgb*(exp(-r*r*9.)*.9+exp(-r*4.)*.35))*(1.-smoothstep(.75,1.,r))*on;
    o.a=min(.4,dot(o.rgb,vec3(.12)));
  }else if(k<4.5){                                                   // cable. vD: metres from the winch at either end, whole length, slack
    float s=mix(vD.x,vD.y,v),x=u/.36,e=abs(u);
    if(abs(x)<1.){
      float z=sqrt(1.-x*x),lay=.62+.20*sin(s*34.+x*2.6)+.20*sin(s*34.-x*2.6)*z;
      o=vec4((vec3(.52,.54,.58)*(high*1.8+key*.55*z+.10)*lay+(key*.8+.25)*pow(max(0.,1.-abs(x-.25)),7.)*lay),1.)*on;
    }
    // It vibrates too fast to see: a blur of a few centimetres between the nodes, more in the first moment
    float node=abs(sin(s*.55)),env=(.36+(.10+.54*exp(-vC.y*7.))*node)*(1.-vD.w);
    float blur=(1.-smoothstep(env*.7,env+.001,e))*.34;
    o+=vec4(vec3(.85,.90,1.)*(high+key*.45+.22)*blur,blur*.4)*on*(1.-o.a);
  }else if(k<6.5){                                                   // overburn. vD.x: 0 orange, 1 blue-white
    float n=texture2D(boil,vec2(u*.2+seed,v*.7-time*7.)).r,w=1.-v,hot=vD.x;
    float cell=v*6.6-.30,q=fract(cell)-.5,dia=exp(-q*q*(26.+90.*abs(u))-abs(u)*(3.6+cell*.5))*(1.-smoothstep(.45,1.,v))*step(0.,cell);     // shock diamonds: pointed at the rim, bright in the middle
    vec3 edge=mix(vec3(1.5,.36,.035),vec3(.20,.60,2.6),hot),core=mix(vec3(2.6,1.35,.40),vec3(1.7,2.3,3.1),hot);
    o.rgb=edge*exp(-x2*mix(10.,5.,v))*pow(w,1.2)*(.16+.60*n)+core*(exp(-x2*70.)*w*w*.35+dia*1.05);
    o.rgb*=on*smoothstep(1.2,4.,vFar);o.a=min(.35,dot(o.rgb,vec3(.2)))*.6;
  }else if(k>8.5){                                                   // a charge crawling along the road, from a kart to the ring that is after it
    float f=mix(vD.x,vD.y,v),lift=sin(f*3.1416),a=(texture2D(boil,vec2(f*1.3+seed,time*1.7)).r-.5)*1.9*lift,b=(texture2D(boil,vec2(f*2.1-seed,.5-time*2.3)).r-.5)*1.7*lift;
    float d=abs(u-a),d2=abs(u-b);vec3 c=mix(vec3(2.6,1.05,.25),vec3(1.5,1.9,3.1),vD.z);
    o.rgb=(c*(exp(-d*34.)*1.5+exp(-d2*46.)+exp(-d*7.)*.18)+vec3(1.6)*exp(-d*90.))*(.55+.6*f)*on;o.a=min(.5,dot(o.rgb,vec3(.12)));
  }else if(k>7.5){                                                   // where a slug will be next: the road ahead of it begins to glow
    float f=mix(vD.x,vD.y,v),run=fract(f*2.6-time*2.4);
    o.rgb=(vec3(3.,1.5,.45)*exp(-x2*40.)+vec3(1.5,.48,.08)*exp(-x2*4.5)*.5)*(1.-f)*smoothstep(0.,.08,f)*(.40+1.1*exp(-sq((run-.5)*4.5)))*on;o.a=min(.45,dot(o.rgb,vec3(.14)));
  }else{                                                             // lightning
    float c=abs(u),k0=.07/max(vThin,.2);o.rgb=(vec3(3.4,3.6,4.)*(1.-smoothstep(k0*.4,k0*1.6,c))+vec3(.55,.72,1.9)*exp(-c*9.)*1.1+vec3(.22,.26,.85)*exp(-c*3.4)*.30*(1.-c))*on;
    o.a=min(.8,(1.-smoothstep(k0*.4,k0*1.6,c))*on);
  }
  ${OUT}`,
}
// Sheets on the road. iA: middle, half size. iB: slope x, z and curvature x, z. iC: kind, age, seed, power
const mark = {
  vertexShader: `${IN}varying vec2 vQ;varying float vR;
void main(){
  vec2 q=position.xy*iA.w;vQ=q;vR=iA.w;vC=iC;vD=iD;
  vec4 mvPosition=viewMatrix*vec4(iA.xyz+vec3(q.x,dot(iB.xy,q)+.5*dot(iB.zw,q*q)+.055,q.y),1.);
  gl_Position=projectionMatrix*mvPosition;
  // In front of the plates that lie on the road, for the depth test only
  vec4 b=projectionMatrix*vec4(mvPosition.xyz*(1.-min(.3,max(.55,.13*iA.w)/max(.1,-mvPosition.z))),1.);gl_Position.z=b.z/b.w*gl_Position.w;
  #include <fog_vertex>
}`,
  fragmentShader:
    SQ +
    `
uniform sampler2D boil;uniform float time,night,dark;uniform vec3 soil,key,high;varying vec2 vQ;varying vec4 vC,vD;varying float vR;
#include <fog_pars_fragment>
vec2 h2(vec2 p){return fract(sin(vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))))*43758.545);}
// How far to the nearest joint between broken slabs
float joint(vec2 p){
  vec2 n=floor(p),f=p-n,g0=vec2(0.),r0=vec2(0.);float best=9.;
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 g=vec2(float(i),float(j)),r=g+.15+.7*h2(n+g)-f;float d=dot(r,r);if(d<best){best=d;r0=r;g0=g;}}
  best=9.;
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 g=vec2(float(i),float(j)),r=g+.15+.7*h2(n+g)-f;if(abs(g.x-g0.x)+abs(g.y-g0.y)<.5)continue;best=min(best,dot(.5*(r0+r),normalize(r-r0)));}
  return best;
}
void main(){
  float r=length(vQ),k=vC.x,age=vC.y,seed=vC.z,on=vC.w,a=atan(vQ.y,vQ.x),edge=1.-smoothstep(vR*.8,vR,r);vec4 o=vec4(0.);
  if(k<1.5){                                                         // light and shadow under a slug, drawn out behind it. vD.xy: heading
    vec2 q=vec2(dot(vQ,vec2(vD.y,vD.x)),dot(vQ,vec2(vD.x,-vD.y))),l=q;l.y=q.y>0.?q.y*1.3:q.y*.30;
    float d=length(l);o.rgb=(vec3(.62,.24,.055)*exp(-d*d*1.3)+vec3(.20,.065,.012)*exp(-d*1.3))*on;
    o.a=.45*exp(-dot(q*vec2(4.2,.8),q*vec2(4.2,.8)))*on;
  }else if(k<2.5){                                                   // vent: slabs break apart, and what is below shines through
    float wild=texture2D(boil,vQ*.09+seed).r-.5,reach=3.1*min(1.,age*6.+.25),in_=1.-smoothstep(reach*.55,reach,r+wild),j=in_>0.?joint(vQ*.92+seed*7.):9.;
    float early=1.-smoothstep(.30,.75,age),fine=fwidth(vQ.x)+fwidth(vQ.y);     // before it blows: wider and white-hot, and never thinner than a pixel
    float gap=mix(.015,.17,pow(max(0.,1.-r/3.),1.3))*(.7+.3*min(1.,age*2.)+.5*early)+min(.16,fine*.35),crack=(1.-smoothstep(gap,gap+.05+fine*.4,j))*in_;
    float hole=1.-smoothstep(.45,.95,r+.35*(texture2D(boil,vQ*.21+seed).r-.5));crack=max(crack,hole*min(1.,age*4.));
    float beat=.82+.18*sin(time*23.+seed*9.)*sin(time*9.1);
    vec3 below=mix(vec3(1.5,.30,.03),vec3(3.2,1.9,.8),clamp((1.-smoothstep(.2,2.4,r))*(1.-smoothstep(0.,gap+.03,j))+hole+early*.45,0.,1.))*(1.+.9*early);
    o=vec4(vec3(.020,.017,.016)*in_,in_*.74*(1.-crack));
    o.rgb+=vec3(.10,.09,.08)*in_*(1.-smoothstep(.10,.16,j))*(1.-crack)*(key*.5+high)*step(gap,j);    // broken edges catch the light
    o=mix(o,vec4(below*beat,1.),crack);
    o.rgb+=vec3(1.25,.42,.08)*beat*(exp(-r*r*.16)*.42+exp(-r*.7)*.25)*(1.-crack)*edge*min(1.,age*4.);
    o*=on;
  }else if(k<3.5){                                                   // field: where the lines meet the road
    vec2 q=vec2(dot(vQ,vec2(vD.y,vD.x))/2.0,(dot(vQ,vec2(vD.x,-vD.y))+.25)/2.9);float l=pow(pow(abs(q.x),2.7)+pow(abs(q.y),2.7),.37),n=texture2D(boil,vec2(atan(q.x,q.y)*.3183,time*.35)).g;
    o.rgb=vec3(.55,.78,1.15)*(exp(-sq((l-1.)*13.))*(.25+1.2*n)+exp(-sq((l-1.)*3.))*.16)*on;
  }else if(k<5.5){                                                   // well. vD.x: its radius, vD.y: radius that catches, vD.z: how far it is open
    float R=vD.x,open=vD.z,l=log(r+.45),arm=a*.31831;                 // two turns of the noise, so that it meets itself
    float s1=texture2D(boil,vec2(arm+l*.85+time*.10,l*.9+time*.55)).g,s2=texture2D(boil,vec2(arm*2.+l*1.7+time*.2+.4,l*1.6+time*.95)).r;
    float band=(1.-smoothstep(R*.70,R*1.04,r))*open,dust=(pow(s1,1.7)*1.1+pow(s2,3.)*.55)*band;
    float sink=exp(-r*r/(vD.y*vD.y*.75))*open;
    o.a=min(.92,dust*.62+sink*.80+band*.16);
    o.rgb=soil*(high*1.2+key*.55+.06)*dust*1.05*(1.-sink*.6);
    o.rgb+=vec3(1.,.62,.30)*dust*exp(-r*.42)*1.5+vec3(1.6,1.45,1.3)*pow(s1,3.)*exp(-r*.85)*open*2.2;
    o.rgb+=vec3(.95,.80,.60)*exp(-sq((r-R*.985)*5.))*(.10+.45*s1)*open*.8;                    // the edge that counts
    o*=on;
  }else if(k<7.5){                                                   // storm ring. vD.x: radius, vD.y: 0 follows, 1 locked, vD.z: how far the lock has run
    float R=vD.x,lock=vD.y,run=vD.z,turn=a*.63662,n=texture2D(boil,vec2(turn+time*.2,time*.9)).g,m=texture2D(boil,vec2(turn*1.5-time*.31,.3-time*.6)).g;
    float d=abs(r-R-(n-.4)*.20*(1.-.5*lock)),d2=abs(r-R+(m-.4)*.34);
    vec3 cool=vec3(1.5,1.9,3.1),c=mix(vec3(2.6,.80,.12),cool,lock);
    o.a=max((1.-smoothstep(.16,.52,d))*.80,smoothstep(R-.1,R+.25,r)*(1.-smoothstep(R+.55,R+1.15+.5*n,r))*.88);     // charred, most of all just outside the light
    o.rgb=c*(exp(-d*d*40.)*1.5+exp(-d2*d2*110.)*(.4+1.2*m)+exp(-d*2.2)*.26);
    o.rgb+=c*(1.-smoothstep(R*.55,R,r))*(.05+.09*lock);               // the road inside is lit
    float shut=R*(1.-run);o.rgb+=cool*lock*(exp(-sq((r-shut)*7.))*.9+exp(-r*r*2.)*run*1.4);        // closes on the middle while the bolt gathers
    float spoke=texture2D(boil,vec2(turn*2.+seed,r*.22-time*1.3)).g;o.rgb+=cool*pow(spoke,5.)*lock*(1.-smoothstep(R*.9,R*1.05,r))*2.2;
    o.rgb*=1.+.5*dark;o*=on;
  }else if(k<8.5){                                                   // light of a bolt or a bang on the road around it. vD.x: 0 fire, 1 lightning
    float q=r*r/(vR*vR);o.rgb=mix(vec3(1.,.55,.2),vec3(.75,.9,1.35),vD.x)*(exp(-q*7.)*1.5+exp(-q*2.6)*.4)*edge*on*(vR>10.?1.:.5)*min(1.,.5/(.2+dot(high,vec3(1.))));      // white ground needs less
  }else{                                                             // what a bolt leaves: a burnt star, still hot in the cracks
    float ray=texture2D(boil,vec2(a*.9549+seed,seed)).r,q=r/(vR*(.45+.55*ray)),j=q<1.?joint(vQ*1.5+seed*5.):9.,soot=1.-smoothstep(.15,1.,q),glow=exp(-age*1.1);
    o=vec4(vec3(.012),soot*.80);
    o.rgb+=mix(vec3(1.4,.30,.04),vec3(2.,1.8,2.2),exp(-age*5.))*(1.-smoothstep(.02,.07,j))*soot*soot*glow*1.6+vec3(1.3,.5,.15)*exp(-r*r*3.)*glow*glow;
    o*=on;
  }
  ${OUT}`,
}
// A shell around a kart. iA: middle, heading. iB: seconds since it was raised, seconds left, seconds since a hit, how far it has gone out. iC: where it was hit; 1 if it threw something back
const shell = {
  vertexShader: `${IN}varying vec3 vP;varying vec4 vB;varying float vNe;
void main(){
  float up=1.-exp(-iB.x*16.);vec3 S=vec3(2.02,1.72,2.95)*(.6+.4*up)*(1.+iB.w*.45),q=abs(position);
  float e=2.7,m=pow(pow(q.x,e)+pow(q.y,e)+pow(q.z,e),1./e);q/=m;                 // squarer than an egg: wheels and wing are inside
  vec3 n=normalize(sign(position)*pow(q,vec3(e-1.))/S);
  float s=sin(-iA.w),c=cos(iA.w);mat3 M=mat3(c,0.,-s,0.,1.,0.,s,0.,c);
  vP=position;vB=iB;vC=iC;vD=iD;vec3 w=iA.xyz+M*(position/m*S+vec3(0.,.42,.25));vNe=abs(dot(normalize(M*n),normalize(cameraPosition-w)));
  vec4 mvPosition=viewMatrix*vec4(w,1.);
  gl_Position=projectionMatrix*mvPosition;
  #include <fog_vertex>
}`,
  fragmentShader:
    SQ +
    `
uniform sampler2D boil;uniform float time;varying vec3 vP;varying vec4 vB,vC,vD;varying float vNe;
#include <fog_pars_fragment>
void main(){
  vec3 p=normalize(vP);float age=vB.x,left=vB.y,hit=vB.z,gone=vB.w,rim=pow(1.-vNe,2.2);
  // Lines from a coil in the nose to one in the tail, each with its own current
  float q=length(p.xy),a=atan(p.x,p.y+.0001)*.15915,sway=(texture2D(boil,vec2(a*2.,time*.21)).r-.5)*.5*q,x=(a+.5)*22.+sway,id=floor(x),f=.5-abs(fract(x)-.5);
  float w=length(fwidth(p.xy))*3.5/max(q,.12)+.006,h=fract(sin(id*91.7)*437.5),line=((1.-smoothstep(w*.5,w*1.7,f))+exp(-f*13.)*.22)*(.25+1.1*h*h);
  float x3=(a+.5)*66.-sway*3.,fine=(1.-smoothstep(w*1.6,w*4.8,.5-abs(fract(x3)-.5)))*.16;
  float flow=.35+.65*pow(.5+.5*sin(p.z*7.-time*(10.+5.*h)+h*40.),3.),seen=rim*.95+.10;
  // The first third of a second is the one that throws things back: then all of it shows, and a front runs over it
  float fresh=1.-smoothstep(0.,.35,age),front=exp(-sq((p.z+1.2-age*8.)*3.))*step(age,.5);seen+=fresh*.26+front*.9;
  // Where something hit it, a wave runs out
  float d=acos(clamp(dot(p,normalize(vC.xyz+vec3(.0001))),-1.,1.)),wave=hit<1.?exp(-sq((d-hit*6.)*3.2))*exp(-hit*4.)+exp(-d*d*4.)*exp(-hit*9.)*.5:0.;
  seen+=wave*2.2;
  float weak=left<.9&&gone<=0.?.45+.55*step(.35,fract(time*11.)*(.6+left)):1.;
  vec3 c=mix(vec3(.62,.84,1.18),vec3(1.35,1.45,1.6),clamp(fresh*.6+wave+vC.w*.6,0.,1.));
  float glow=(line*flow+fine)*seen+rim*rim*.07+wave*.12,out_=(1.-gone)*(1.-gone);
  vec4 o=vec4(c*glow*1.55*weak*smoothstep(-.42,-.18,p.y)*out_,0.);o.a=min(.30,glow*.30)*weak*out_;
  ${OUT}`,
}
// Bent light: the picture so far, looked up somewhere else. iA: middle, half size. iB: kind, power, seed, how steeply we look down on it
const air = {
  vertexShader: `${IN}varying vec2 vQ,vS;varying vec4 vB;
void main(){
  vec4 c=viewMatrix*vec4(iA.xyz,1.),mvPosition=c;vQ=position.xy;vB=iB;vC=iC;vD=iD;
  vS=vec2(projectionMatrix[0][0],projectionMatrix[1][1])*iA.w/max(.5,-c.z)*.5;
  mvPosition.xy+=position.xy*iA.w;
  gl_Position=projectionMatrix*mvPosition;
  #include <fog_vertex>
}`,
  fragmentShader:
    SQ +
    `
uniform sampler2D boil,map,near,wide;uniform vec2 res;uniform float time,glow;uniform vec3 soil,key,high;varying vec2 vQ,vS;varying vec4 vB,vC,vD;
#include <fog_pars_fragment>
// What post.js shows at v, but for the corners: they are darkened where a point is seen, not where it comes from
vec3 shown(vec2 v){vec3 c=texture2D(map,v).rgb,b=texture2D(near,v).rgb*.9+texture2D(wide,v).rgb*2.1;c=1.-(1.-c)*(1.-min(b*glow,vec3(.92)));return mix(c,c*c*(3.-2.*c),.12);}
void main(){
  float r=length(vQ);if(r>=1.)discard;
  vec2 at=gl_FragCoord.xy/res;float p=vB.y,corner=1.-.24*smoothstep(.45,1.05,length((at-.5)*vec2(1.25,1.)));vec3 c;
  if(vB.x<.5){                                                       // hot gas
    float m=(1.-r)*(1.-r)*p;vec2 n=vec2(texture2D(boil,vQ*.30+vec2(vB.z,-time*1.1)).r,texture2D(boil,vQ*.34+vec2(.5-vB.z,-time*1.4)).r)-.5;
    gl_FragColor=vec4(shown(at+n*m*vS*.42)*corner,1.-smoothstep(.7,1.,r));return;      // out at the rim the rush of a boost shows through
  }
  // A lens as heavy as a small moon: past the ring the world is only drawn inward, inside it stands upside down
  float ring=.30*p,fall=(1.-r*r)*(1.-r*r),pull=ring*ring/max(r,.04)*fall;vec2 d=vQ/max(r,.001),s=vQ-d*min(pull,1.5);
  float tw=.55*p*fall*exp(-r*2.);s=mat2(cos(tw),sin(tw),-sin(tw),cos(tw))*s;
  c=shown(clamp(at+(s-vQ)*vS,vec2(.002),vec2(.998)));
  c*=1.+1.1*exp(-sq((r-ring)*16.))*p-.35*exp(-r*r*26.)*p;
  // The dust that is falling in, seen through the same lens: the far side of the disc is lifted over the top
  vec2 q=vec2(s.x,s.y/max(.16,vB.w));float l=length(q),lg=log(l+.05),a=atan(q.y,q.x)*.31831;
  float s1=texture2D(boil,vec2(a+lg*.9+time*.16,lg*1.1+time*.8)).g,s2=texture2D(boil,vec2(a*2.+lg*1.5+time*.3,lg*2.+time*1.2)).r;
  float band=(1.-smoothstep(.34,.80,l))*smoothstep(.03,.12,l),dust=(pow(s1,1.5)+.35*s2*s2)*band*p,side=1.+.7*q.x/max(l,.05);    // the side that comes toward us is brighter
  vec3 hot=soil*(high+key*.6)*dust*.9+mix(vec3(1.5,.72,.28),vec3(1.7,1.75,1.9),exp(-l*5.5))*dust*exp(-l*5.5)*3.2*side;
  hot+=vec3(1.8,1.9,2.1)*exp(-r*r*900.)*p*1.6+vec3(.5,.55,.7)*exp(-r*15.)*p*.5;
  hot=1.-exp(-hot*1.2);gl_FragColor=vec4((c*(1.-min(.85,dust*.55))+hot)*corner,1.-smoothstep(.8,1.,r));
}`,
}
// Machined metal, mirrored like the rings of a core. iA: place, heading. iB: which part, roll, pitch, heat. iC: size, how far the claws are open
const metal = {
  vertexShader: `${IN}attribute vec3 part;varying vec3 vW,vN,vL;varying vec2 vHot;
void main(){
  float on=abs(part.x-iB.x)<.5?iC.x:0.;vec3 q=position,n=normal;
  float s=sin(iB.y),c=cos(iB.y);mat3 Z=mat3(c,s,0.,-s,c,0.,0.,0.,1.);s=sin(iB.z);c=cos(iB.z);mat3 X=mat3(1.,0.,0.,0.,c,s,0.,-s,c);s=sin(-iA.w);c=cos(iA.w);mat3 Y=mat3(c,0.,-s,0.,1.,0.,s,0.,c);
  if(part.x>.5)q.xy*=mix(1.,iC.y,smoothstep(0.,.30,length(q.xy)));
  mat3 M=Y*X*Z;vec3 w=iA.xyz+M*q*on;vW=w;vN=M*n;vL=position;vHot=vec2(part.y*iB.w,part.z);vC=iC;vD=iD;
  vec4 mvPosition=viewMatrix*vec4(w,1.);
  gl_Position=projectionMatrix*mvPosition;
  #include <fog_vertex>
}`,
  fragmentShader:
    SQ +
    `
uniform samplerCube scene_;uniform float seen,night;uniform vec3 sun,key,high,lamp;varying vec3 vW,vN,vL;varying vec2 vHot;varying vec4 vC,vD;
#include <fog_pars_fragment>
void main(){
  vec3 N=normalize(vN),V=normalize(vW-cameraPosition);if(dot(N,V)>0.)N=-N;
  vec3 R=reflect(V,N),tint=vHot.y>1.5?vec3(.13,.13,.14):vHot.y>.5?vec3(1.05,.50,.24):vec3(.60,.63,.70);float ne=max(0.,-dot(N,V)),hot=vHot.x;
  vec3 c=mix(mix(vec3(.03),high*.9,smoothstep(-.2,.6,R.y)),pow(texture(scene_,R,.8).rgb,vec3(2.2)),seen);
  c=smoothstep(0.,1.05,c*1.25)*tint*1.7*(.93+.07*sin(vL.z*260.))+tint*(high*.8+key*.35*max(0.,dot(N,sun)))*.10;
  float rs=max(0.,dot(R,sun));c+=key*tint*(pow(rs,220.)*5.+pow(rs,18.)*.28);
  vec3 l=lamp-vW;float ll=length(l);c+=night*tint*pow(max(0.,dot(R,l/ll)),20.)*2.*exp(-ll*.03);
  c+=tint*.42*pow(1.-ne,3.)*(.5+.5*N.y);
  c=mix(c,mix(vec3(1.6,.30,.03),vec3(3.2,2.4,1.4),hot)*(.3+1.6*hot),smoothstep(.05,.75,hot));
  c=mix(c,1.-exp(-c*1.35),.75);
  gl_FragColor=vec4(c,1.);
  #include <colorspace_fragment>
  #include <fog_fragment>
}`,
}
// The storm: one sheet over the whole picture, before anything that glows by itself is drawn: rings, flames and lamps stand out of the dark.
// It multiplies what is there, so rock and road take the light of the bolt and the night sky stays black.
const veil = {
  vertexShader: 'varying vec2 vQ;void main(){vQ=position.xy;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader: `uniform float dark,flash,night,own;uniform vec4 strike;varying vec2 vQ;
void main(){
  float d=length((vQ-strike.xy)*vec2(strike.z,1.)),near=mix(.45,1.,exp(-d*d*1.1)*strike.w+(1.-strike.w)*.3),f=flash*near;
  vec3 low=mix(vec3(1.),mix(vec3(.44,.50,.66),vec3(.74,.78,.90),night),dark*(.80+.20*smoothstep(-.4,.7,vQ.y)));
  float rim=smoothstep(.62,1.35,length(vQ*vec2(.86,1.)));low*=1.-own*.62*rim*(1.-.45*night);low.b+=own*rim*.05;
  gl_FragColor=vec4(mix(low,vec3(1.),min(1.,f*1.4)),min(1.,f)*.98);
}`,
}

const HOOK = 0.16,
  LOOSE = 0.34,
  OUTFIELD = 0.38,
  BURNT = 5,
  SEGS = 12,
  TRAIL = 11,
  BOLT = 44 // s: the grapple flies out, a cable whips back, a field goes out, a burnt star stays; pieces of a cable
export class Seven {
  constructor(kitview) {
    const { view, race, kit, u } = kitview,
      { scene, c } = view,
      car = view.cars[0].uniforms
    this.view = view
    this.race = race
    this.kit = kit
    this.c = c
    this.karts = [race.player, ...race.cars]
    const soil = view.effects.colors.sheet.reduce(
      (a, q) => [a[0] + q[0] / 3, a[1] + q[1] / 3, a[2] + q[2] / 3],
      [0, 0, 0]
    )
    const own = (this.u = {
      time: u.time,
      boil: u.boil,
      scene_: u.scene_,
      seen: u.seen,
      night: u.night,
      sun: u.sun,
      key: u.key,
      lamp: u.lamp,
      high: car.high,
      soil: { value: new T.Vector3(...soil) },
      px: { value: 0.001 },
      res: { value: new T.Vector2(1, 1) },
      dark: { value: 0 },
      own: { value: 0 },
      flash: { value: 0 },
      strike: { value: new T.Vector4(0, 0, 1, 1) },
    })
    const make = (s, o, name) => {
      const m = new T.ShaderMaterial({ ...s, fog: true, ...o, name })
      m.uniforms = { ...T.UniformsUtils.clone(T.UniformsLib.fog), ...own }
      return m
    }
    this.metal = new Batch(scene, steel(), 14, make(metal, { side: T.DoubleSide }, 'kit'), 0)
    // What bends the picture is drawn after post.js, from the copy that is made there anyway: a second copy in the middle of a frame costs half a millisecond.
    // The hidden twin is for the lens of wonders.js, which walks through the scene. 'sea' tells it to leave the colours alone: they come from the finished picture
    const { map, near, wide, glow } = view.post.mix.uniforms
    Object.assign(own, { map, near, wide, glow })
    this.after = new T.Scene()
    this.air = new Batch(
      this.after,
      { position: [[-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0], 3] },
      8,
      make(air, { transparent: true, depthWrite: false, fog: false }, 'sea'),
      0
    )
    {
      const t = (this.twin = new T.Mesh(this.air.mesh.geometry, this.air.mesh.material))
      t.visible = false
      t.userData.raw = true
      scene.add(t)
    }
    this.mark = new Batch(
      scene,
      sheet(10),
      22,
      make(
        mark,
        { ...PREMIXED, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 },
        'kit'
      ),
      2.1
    )
    this.beam = new Batch(scene, strip(4), 260, make(beam, PREMIXED, 'kit'), 12.5)
    this.shell = new Batch(scene, dome(4), 6, make(shell, PREMIXED, 'kit'), 12.4)
    this.all = [this.metal, this.mark, this.air, this.beam, this.shell]
    this.beam.two = true
    // Every lap on the station adds a full turn to x. The lens does not mind, but whatever looks from the camera to a thing does: so all of it is put on the player's side of the seam
    if (this.c.turn) for (const b of this.all) b.by = (x) => this.by(x)
    const fx = view.effects
    this.fx = this.c.turn ? { emit: (kind, x, ...o) => fx.emit(kind, this.by(x), ...o) } : fx
    const v = (this.veil = new T.Mesh(
      new T.PlaneGeometry(2, 2),
      new T.ShaderMaterial({
        ...veil,
        uniforms: { dark: own.dark, flash: own.flash, strike: own.strike, night: own.night, own: own.own },
        depthTest: false,
        depthWrite: false,
        transparent: true,
        blending: T.CustomBlending,
        blendSrc: T.DstColorFactor,
        blendDst: T.SrcAlphaFactor,
      })
    ))
    v.frustumCulled = false
    v.renderOrder = 2.05
    v.userData.raw = v.userData.far = true
    scene.add(v)
    // What is remembered between ticks, all of it made once
    this.was = kit.live.map(() => ({ on: false, type: 0, phase: 0, age: 0 }))
    this.way = kit.live.map(() => ({ n: 0, p: new Float32Array(TRAIL * 3) })) // where a slug was, newest first
    this.fit = kit.live.map(() => new Float32Array(5)) // height, slopes and curvatures of the road under an entry
    this.rope = this.karts.map(() => ({
      on: false,
      from: 0,
      off: -9,
      cut: false,
      x: 0,
      y: 0,
      z: 0,
      hold: -1,
    }))
    this.skin = this.karts.map(() => ({ from: -9, left: 0, off: -9, hit: -9, x: 0, y: 0, z: 1, parry: 0 }))
    this.fire = this.karts.map(() => ({ from: -9, until: -9 }))
    this.bolts = [0, 1, 2].map(() => ({ t: -9, x: 0, y: 0, z: 0, n: 0, p: new Float32Array(7 * BOLT) }))
    this.bolt = 0
    this.stars = Array.from({ length: 6 }, () => ({
      t: -99,
      x: 0,
      z: 0,
      fit: new Float32Array(5),
      seed: 0,
      size: 3,
    }))
    this.star = 0
    this.bangs = Array.from({ length: 4 }, () => ({ t: -9, x: 0, y: 0, z: 0, cold: 0, size: 6 }))
    this.bang = 0
    {
      const h = car.high.value
      this.pale = clamp(1.5 - 0.97 * (h.x + h.y + h.z), 0.5, 1)
    } // on Europa's ice half the flash is as bright
    this.dark = this.mine = 0
    this.share = 1
    this.rnd = random(4711)
    this.v = new T.Vector3()
    this.tick = 0
  }
  lie(f, x, z, r) {
    // how the road lies around x, z
    const c = this.c,
      y = c.ground(x, z),
      a = c.ground(x + r, z),
      b = c.ground(x - r, z),
      d = c.ground(x, z + r),
      e = c.ground(x, z - r)
    f[0] = y + DECK
    f[1] = (a - b) / 2 / r
    f[2] = (d - e) / 2 / r
    f[3] = (a + b - 2 * y) / r / r
    f[4] = (d + e - 2 * y) / r / r
  }
  slope(x, z, ux, uz) {
    const c = this.c
    return (c.ground(x + ux, z + uz) - c.ground(x - ux, z - uz)) / 2
  }
  dx(x) {
    return this.c.dx ? this.c.dx(x) : x
  } // on the station the road runs round a cylinder: x of two things side by side may differ by a full turn
  by(x) {
    const p = this.race.player.x
    return p + this.dx(x - p)
  } // the same place, counted in the player's lap
  far(x, z) {
    const p = this.race.player
    return hypot(this.dx(x - p.x), z - p.z)
  }

  // ---- 60 times a second ----
  step() {
    const { race, kit, karts } = this,
      fx = this.fx,
      now = race.time,
      tick = ++this.tick
    let storm = 0,
      mine = 0,
      open = 0
    for (let i = 0; i < kit.live.length; i++) {
      const e = kit.live[i],
        w = this.was[i]
      if (e.on && (!w.on || w.type !== e.type || e.age < w.age)) {
        this.fresh(e, i)
        w.phase = 0
      }
      if (e.on) {
        const d = this.far(e.x, e.z)
        if (e.type === 1) {
          const q = this.way[i]
          if (tick & 1) {
            q.p.copyWithin(3, 0, (TRAIL - 1) * 3)
            q.p[0] = e.x
            q.p[1] = e.y + 0.52
            q.p[2] = e.z
            q.n = min(TRAIL, q.n + 1)
          }
          if (e.phase > w.phase && d < NEAR) {
            fx.emit(
              'sparks',
              e.x,
              e.y + 0.5,
              e.z,
              e.q * sin(e.a) * 0.4,
              0,
              -e.q * cos(e.a) * 0.4,
              34,
              1,
              e.y,
              e.a
            )
            this.flare(e.x, e.y, e.z, 0, 5)
          }
          if (d < 90)
            fx.emit(
              'dart',
              e.x - LONG * 0.6 * sin(e.a),
              e.y + 0.5,
              e.z + LONG * 0.6 * cos(e.a),
              e.q * sin(e.a),
              0,
              -e.q * cos(e.a),
              1.6,
              1,
              e.y,
              e.a
            )
        } else if (e.type === 2) {
          if (d < 95 && e.phase) {
            open++
            if (!w.phase) {
              fx.emit('slabs', e.x, e.y + 0.1, e.z, 0, 0, 0, 26, 1, e.y)
              fx.emit('chips', e.x, e.y + 0.1, e.z, 0, 0, 0, 34, 1, e.y)
              fx.emit('vent', e.x, e.y + 0.2, e.z, 0, 0, 0, 34, 1, e.y)
              fx.emit('ring', e.x, e.y + 0.1, e.z, 0, 0, 0, 46, 1, e.y)
              this.flare(e.x, e.y, e.z, 0, 9)
            } else
              fx.emit(
                'vent',
                e.x,
                e.y + 0.2,
                e.z,
                0,
                0,
                0,
                (d < 45 ? 1.7 : 0.6) * this.share * clamp((e.life - e.age) * 1.5),
                1,
                e.y
              )
          }
        } else if (e.type === 5) {
          if (e.phase && !w.phase) this.lie(this.fit[i], e.x, e.z, 6)
        } else if (e.type === 7) {
          storm = max(storm, 1 - d / 160)
          const k = karts[e.target]
          if (e.target === 0 && e.phase < 2)
            mine = e.phase ? 1 : 0.45 + 0.55 * clamp(e.age / RULES.storm.follow)
          if (k && e.phase < 2 && this.far(k.x, k.z) < 70 && (tick + i) % (e.phase ? 3 : 6) === 0) {
            // the air round the one it is after is charged: arcs from his wing tips
            const s = this.rnd() < 0.5 ? -1.6 : 1.6,
              c = cos(k.a),
              q = sin(k.a)
            fx.emit(
              'arc',
              k.x + s * c - 1.7 * q,
              k.y + 1.5,
              k.z + s * q + 1.7 * c,
              k.vx,
              0,
              k.vz,
              1,
              e.phase ? 3 : 1,
              k.y
            )
          }
          if (e.phase === 2 && w.phase < 2) this.strike(e)
          else if (e.phase < 2 && d < 80 && tick % 3 === 0) {
            const a = this.rnd() * TAU
            fx.emit(
              'arc',
              e.x + e.q * cos(a),
              e.y + 0.15,
              e.z + e.q * sin(a),
              0,
              0,
              0,
              1,
              e.phase ? 3 : 1,
              e.y
            )
          }
        }
        w.phase = e.phase
        w.age = e.age
      } else if (w.on && w.type === 1 && this.far(e.x, e.z) < NEAR) {
        // a slug that has hit something or broken up
        fx.emit(
          'sparks',
          e.x,
          e.y + 0.5,
          e.z,
          e.q * sin(e.a) * 0.3,
          0,
          -e.q * cos(e.a) * 0.3,
          40,
          1,
          e.y,
          e.a
        )
        fx.emit('chips', e.x, e.y + 0.3, e.z, 0, 0, 0, 8, 1, e.y)
        this.flare(e.x, e.y, e.z, 0, 7)
      }
      w.on = e.on
      w.type = e.type
    }
    this.dark += (clamp(storm * 1.4) - this.dark) * (storm > 0 ? 0.07 : 0.05)
    if (this.dark < 0.004) this.dark = 0
    this.share = open > 2 ? 2 / open : 1 // grit in the air: two vents' worth is all there is
    this.mine += (mine - this.mine) * (mine > this.mine ? 0.14 : 0.09)
    if (this.mine < 0.004) this.mine = 0
    for (let i = 0; i < karts.length; i++) {
      const k = karts[i],
        r = this.rope[i],
        s = this.skin[i],
        f = this.fire[i]
      if (k.tow >= 0) {
        // cable
        const e = kit.live[k.tow]
        if (!r.on) {
          r.on = true
          r.from = now
          r.cut = false
        }
        if (e.on && e.type === 4) {
          r.x = e.x
          r.y = e.y
          r.z = e.z
          r.hold = e.target
        }
      } else if (r.on) {
        r.on = false
        r.off = now
      }
      if (k.field > 0) {
        // field
        if (k.field > s.left + 0.05 || s.left <= 0) {
          s.from = now
          s.off = -9
          s.hit = -9
          s.parry = 0
        }
        s.left = k.field
      } else if (s.left > 0) {
        s.left = 0
        s.off = now
      }
      if (k.burn > 0) {
        if (now > f.until + 0.1) f.from = now
        f.until = now
      } // overburn
      if (k.stun > 0 && (tick + i) % 4 === 0 && this.far(k.x, k.z) < 90)
        // no drive: the coils arc over
        fx.emit(
          'arc',
          k.x + (this.rnd() - 0.5) * 1.6,
          k.y + 0.4 + this.rnd() * 0.6,
          k.z + (this.rnd() - 0.5) * 1.6,
          k.vx,
          0,
          k.vz,
          1,
          2,
          k.y
        )
    }
  }
  fresh(e, i) {
    // something new
    if (e.type === 2) this.lie(this.fit[i], e.x, e.z, 2.4)
    if (e.type === 1) {
      // out of the driver: a flash at the muzzle
      this.way[i].n = 0
      const k = this.karts[max(0, e.owner)]
      this.fx.emit('muzzle', e.x, e.y + 0.5, e.z, k.vx, 0, k.vz, 16, 1, e.y, e.a)
      this.flare(e.x, e.y, e.z, 0, 6)
    }
  }
  flare(x, y, z, cold, size) {
    const b = this.bangs[(this.bang = (this.bang + 1) % this.bangs.length)]
    b.t = this.race.time
    b.x = x
    b.y = y
    b.z = z
    b.cold = cold
    b.size = size
  }
  // From Jupiter down into the ring: a main channel, bent at every step, and three that lead nowhere
  strike(e) {
    const b = this.bolts[(this.bolt = (this.bolt + 1) % 3)],
      j = this.view.cars[0].uniforms.jove.value,
      l = hypot(j.x, j.z) || 1,
      fx = this.fx,
      r = this.rnd
    b.n = 0
    b.t = this.race.time
    b.x = e.x
    b.y = e.y
    b.z = e.z
    this.walk(b, e.x, e.y, e.z, (0.42 * j.x) / l, 1, (0.42 * j.z) / l, 0.8, 1.17, 20, 0.85, true)
    const s = this.stars[(this.star = (this.star + 1) % this.stars.length)]
    s.t = b.t
    s.x = e.x
    s.z = e.z
    s.seed = r()
    s.size = 3.4
    this.lie(s.fit, e.x, e.z, 2.6)
    this.flare(e.x, e.y, e.z, 1, 17)
    if (this.far(e.x, e.z) < NEAR) {
      fx.emit('sparks', e.x, e.y + 0.3, e.z, 0, 0, 0, 46, 1, e.y)
      fx.emit('chips', e.x, e.y + 0.1, e.z, 0, 0, 0, 24, 1, e.y)
      for (let i = 0; i < 5; i++)
        fx.emit('arc', e.x + (r() - 0.5) * 3, e.y + 0.3, e.z + (r() - 0.5) * 3, 0, 0, 0, 1, 3, e.y)
    }
  }
  // Short kinks near the ground, where we see them, longer and longer toward the sky. w: half width of the glow
  walk(b, x, y, z, dx, dy, dz, st, grow, count, w, fork) {
    const r = this.rnd,
      p = b.p
    for (let i = 0; i < count && b.n < BOLT; i++, st *= grow) {
      const o = b.n++ * 7,
        s = st * 0.62,
        X = x + dx * st + (r() - 0.5) * s * 2,
        Y = y + dy * st * (0.6 + 0.8 * r()),
        Z = z + dz * st + (r() - 0.5) * s * 2
      p[o] = x
      p[o + 1] = y
      p[o + 2] = z
      p[o + 3] = X
      p[o + 4] = Y
      p[o + 5] = Z
      p[o + 6] = w * (fork ? 1 : 1 - (0.8 * (i + 1)) / count)
      x = X
      y = Y
      z = Z
      if (fork && i > 2 && i < 13 && i % 3 === 0) {
        const a = r() * TAU
        this.walk(
          b,
          x,
          y,
          z,
          0.8 * cos(a),
          -0.35 - 0.5 * r(),
          0.8 * sin(a),
          st * 0.6,
          1.02,
          6,
          w * 0.42,
          false
        )
      }
    }
  }
  // From view.event. i: whose it is, 0 the player
  event(type, strength, i) {
    const k = this.karts[i]
    if (!k) return
    const fx = this.fx,
      near = this.far(k.x, k.z) < 100,
      now = this.race.time,
      put = (kind, n, h = 0, level = 1) =>
        near && fx.emit(kind, k.x, k.y + h, k.z, k.vx, 0, k.vz, n, level, k.y, k.a)
    if (type === 'block' || type === 'parry') {
      const s = this.skin[i],
        c = cos(k.a),
        q = sin(k.a)
      let x = 0,
        z = 1,
        best = 400 // where from: the nearest thing that hits
      for (const e of this.kit.live)
        if (e.type !== 4 && e.type) {
          const X = this.dx(e.x - k.x),
            Z = e.z - k.z,
            d = X * X + Z * Z
          if (d < best) {
            best = d
            x = X * c + Z * q
            z = -X * q + Z * c
          }
        }
      const l = hypot(x, z) || 1
      s.x = x / l
      s.y = 0.15
      s.z = z / l
      s.hit = now
      s.parry = type === 'parry' ? 1 : 0
      put('sparks', type === 'parry' ? 30 : 16, 0.7)
      this.flare(k.x, k.y, k.z, 1, type === 'parry' ? 8 : 5)
    }
    if (type === 'struck') {
      put('sparks', 34, 0.5)
      put('chips', 14, 0.1)
      this.flare(k.x, k.y, k.z, 0, 7)
    }
    if (type === 'cut') {
      // whose cable it was
      for (const r of this.rope) if (r.hold === i && (r.on || r.off > now - 0.05)) r.cut = true
      put('sparks', 18, 0.7)
    }
    if (type === 'ride' || type === 'sling') {
      put('shock', 22, 0.05)
      put('ignite', 26, 0.7)
    }
    if (type === 'dodge') put('burst', 14, 0.6, 2)
    if (type === 'castoff') put('sparks', 8 + 10 * strength, 0.5)
  }

  // ---- Once a frame ----
  draw(t) {
    const { race, kit, karts, mark, beam, metal, air, shell, view } = this,
      now = race.time,
      cam = view.cam,
      lean = view.scene.userData.lean,
      j = calm.matches
    this.u.px.value = (2.2 * Math.tan((cam.fov * PI) / 360)) / view.gl.domElement.height
    const S = RULES.storm,
      W = RULES.well
    for (const s of this.stars) {
      const a = now - s.t
      if (a < 0 || a > BURNT || this.far(s.x, s.z) > NEAR) continue
      mark.put(
        s.x,
        s.fit[0],
        s.z,
        s.size,
        s.fit[1],
        s.fit[2],
        s.fit[3],
        s.fit[4],
        9,
        a,
        s.seed,
        clamp((BURNT - a) / 1.5),
        0,
        0,
        0,
        0
      )
    }
    for (let i = 0; i < kit.live.length; i++) {
      const e = kit.live[i]
      if (!e.on) continue
      const d = this.far(e.x, e.z)
      if (d > NEAR + 20) continue
      const f = this.fit[i],
        seed = (i * 0.137) % 1,
        left = e.life - e.age
      if (e.type === 1) {
        const far = clamp((d - 5) / 22),
          sa = sin(e.a),
          ca = cos(e.a),
          y = e.y + 0.52,
          g = this.slope(e.x, e.z, sa, -ca),
          h = LONG * 0.48,
          q = this.way[i]
        metal.put(e.x, y, e.z, e.a, 0, t * 9, Math.atan(g), 1, 1, 1, 0, 0, 0, 0, 0, 0)
        for (let n = 0, ax = e.x - h * sa, ay = y - g * h, az = e.z + h * ca; n < q.n; n++) {
          const o = n * 3,
            bx = ax + this.dx(q.p[o] - ax),
            by = q.p[o + 1],
            bz = q.p[o + 2]
          if ((bx - e.x) * sa - (bz - e.z) * ca > -h && n < 3) continue // still inside the metal
          beam.put(
            ax,
            ay,
            az,
            0.26 + 0.03 * n,
            bx,
            by,
            bz,
            0.29 + 0.03 * n,
            1,
            e.age,
            seed,
            1,
            n / TRAIL,
            (n + 1) / TRAIL,
            0,
            0
          )
          ax = bx
          ay = by
          az = bz
        }
        const G = 0.55 + 0.35 * far
        this.star3(e.x - h * sa, y - g * h, e.z + h * ca, G, 1, 1.9, 0.75, 0.2)
        if (e.owner) this.path(e, sa, ca, seed)
        mark.put(
          e.x,
          e.y,
          e.z,
          6.4,
          this.slope(e.x, e.z, 1, 0),
          this.slope(e.x, e.z, 0, 1),
          0,
          0,
          1,
          e.age,
          seed,
          1 + 1.7 * far,
          sa,
          ca,
          0,
          0
        )
      } else if (e.type === 2) {
        const on = clamp(left / 0.9),
          up = e.phase ? clamp((e.age - RULES.vent.arm) * 4.5) : 0
        mark.put(e.x, f[0], e.z, 6.6, f[1], f[2], f[3], f[4], 2, e.age, seed, clamp(left / 0.5), 0, 0, 0, 0)
        if (up > 0)
          beam.put(
            e.x,
            f[0] - 0.1,
            e.z,
            1.15,
            e.x - 3 * f[1],
            f[0] + 9.2,
            e.z - 3 * f[2],
            2.7,
            2,
            e.age,
            seed,
            on,
            up * 1.2,
            0,
            0,
            0
          )
        if (up > 0 && !lean && d < 60)
          air.put(e.x, f[0] + 7.6, e.z, 3.6, 0, on * 0.8, seed, 0, 0, 0, 0, 0, 0, 0, 0, 0)
      } else if (e.type === 5) {
        const open = e.phase ? clamp((e.age - W.fly) / 0.35) : 0,
          shut = clamp(left / 0.35),
          s = e.phase ? open * (2 - open) * shut : 0.32
        if (e.phase)
          mark.put(
            e.x,
            f[0],
            e.z,
            W.r * 1.12,
            f[1],
            f[2],
            f[3],
            f[4],
            5,
            e.age,
            seed,
            shut,
            W.r,
            W.core,
            open,
            0
          )
        const h = e.phase ? f[0] + 1.7 : e.y + 0.8,
          up = cam.position.y - h,
          tilt = up / hypot(this.dx(cam.position.x - e.x), cam.position.z - e.z, up)
        if (!lean)
          air.put(
            e.x,
            h,
            e.z,
            e.phase ? 6.2 * (0.55 + 0.45 * s) : 2.2,
            1,
            s,
            seed,
            abs(tilt),
            0,
            0,
            0,
            0,
            0,
            0,
            0,
            0
          )
      } else if (e.type === 7) {
        if (e.phase < 2) this.lie(f, e.x, e.z, 2.6)
        const run = e.phase ? clamp((e.age - S.follow) / S.lock) : 0,
          on = e.phase === 2 ? clamp(left / S.flash) : clamp(e.age * 5)
        if (!e.phase && e.target >= 0) this.hold(karts[e.target], e, seed, on * clamp(e.age * 3))
        mark.put(
          e.x,
          f[0],
          e.z,
          4.4,
          f[1],
          f[2],
          f[3],
          f[4],
          7,
          e.age,
          seed,
          on,
          e.q * (e.phase ? 1 : 1 + 0.05 * sin(t * 9)),
          e.phase ? 1 : 0,
          run,
          0
        )
      }
    }
    for (let i = 0; i < karts.length; i++) {
      const k = karts[i]
      if (this.far(k.x, k.z) > NEAR) continue
      const sa = sin(k.a),
        ca = cos(k.a),
        s = this.skin[i],
        off = now - s.off,
        f = this.fire[i],
        b = now - f.until
      this.cable(i, k, now, t, sa, ca)
      if (s.left > 0 || off < OUTFIELD) {
        const gone = s.left > 0 ? 0 : clamp(off / OUTFIELD)
        shell.put(
          k.x,
          k.y,
          k.z,
          k.a,
          now - s.from,
          s.left,
          now - s.hit,
          gone,
          s.x,
          s.y,
          s.z,
          s.parry,
          0,
          0,
          0,
          0
        )
        if (!gone)
          mark.put(
            k.x,
            k.y - (k.air || 0),
            k.z,
            3.9,
            this.slope(k.x, k.z, 1, 0),
            this.slope(k.x, k.z, 0, 1),
            0,
            0,
            3,
            0,
            0,
            clamp((now - s.from) * 6) * (1 - clamp((k.air || 0) * 1.6)),
            sa,
            ca,
            0,
            0
          )
      }
      if (b < 0.12 && b >= -0.02) {
        const a = now - f.from,
          hot = clamp((a - 0.1) / 0.45),
          on = (1 - clamp(b / 0.12)) * clamp(a * 14),
          l = (4.2 + 3 * hot) * (0.93 + 0.07 * sin(t * 71 + i * 2)),
          g = this.slope(k.x, k.z, sa, -ca)
        for (const [u, h, w, r = 0.335] of view.cars[i].exits || JETS) {
          // from inside the bell; a smaller bell has a thinner, shorter flame
          const b = 0.45 + w,
            x = k.x + b * sa + u * ca,
            z = k.z - b * ca + u * sa,
            y = k.y + h,
            m = r / 0.335,
            L = l * (0.5 + 0.5 * m)
          beam.put(
            x,
            y,
            z,
            0.34 * m,
            x - L * sa,
            y - g * L,
            z + L * ca,
            0.27 * m,
            6,
            a,
            u * 0.53 + i * 0.1,
            on,
            hot,
            0,
            0,
            0
          )
        }
      }
    }
    let flash = 0,
      hit = null // two flashes over the picture, no more: it may not flash more than three times a second
    for (const b of this.bolts) {
      const a = now - b.t
      if (a < 0 || a > 0.42) continue
      const pow = j
          ? 1 - a / 0.42
          : a < 0.05
            ? 1
            : a < 0.09
              ? 0.28
              : a < 0.15
                ? 0.95
                : a < 0.19
                  ? 0.22
                  : a < 0.24
                    ? 0.6
                    : 0.6 * max(0, 1 - (a - 0.24) / 0.18),
        o = b.p // strokes, as in a real one
      for (let n = 0; n < b.n; n++) {
        const q = n * 7
        beam.put(
          o[q],
          o[q + 1],
          o[q + 2],
          o[q + 6],
          o[q + 3],
          o[q + 4],
          o[q + 5],
          o[q + 6],
          7,
          a,
          0,
          pow,
          0,
          0,
          0,
          0
        )
      }
      const s =
        (j
          ? pow
          : a < 0.05
            ? 1
            : a < 0.15
              ? 1 - 6 * (a - 0.05)
              : a < 0.19
                ? 0.62
                : 0.62 * max(0, 1 - (a - 0.19) / 0.2)) * clamp(1.25 - this.far(b.x, b.z) / 170, 0.2, 1)
      if (s > flash) {
        flash = s
        hit = b
      }
    }
    for (const b of this.bangs) {
      const a = now - b.t,
        l = b.cold ? 0.42 : 0.26
      if (a < 0 || a > l) continue
      mark.put(
        b.x,
        b.y,
        b.z,
        b.size,
        this.slope(b.x, b.z, 1, 0),
        this.slope(b.x, b.z, 0, 1),
        0,
        0,
        8,
        a,
        0,
        (1 - a / l) ** 1.6,
        b.cold,
        0,
        0,
        0
      )
    }
    const u = this.u,
      v = this.v
    u.dark.value = this.dark
    u.own.value = this.mine * (j ? 0.8 : 0.86 + 0.14 * sin(t * 13))
    u.flash.value = flash * (j ? 0.3 : 1) * this.pale
    if (hit) {
      v.set(this.by(hit.x), hit.y + 2, hit.z).project(cam)
      u.strike.value.set(v.x, v.y, view.w / view.h, v.z < 1 ? 1 : 0)
    }
    this.veil.visible = this.dark > 0 || this.mine > 0 || flash > 0 || mark.cold > 0
    for (const b of this.all) b.flush()
  }
  over() {
    // after post.js
    const { view } = this,
      e = view.gl.domElement
    if (!this.air.mesh.visible || !view.post.on) return
    this.u.res.value.set(e.width, e.height)
    view.gl.render(this.after, view.cam)
  }
  // Slugs never steer, so the road can show where one will be: 32 m ahead of it, up to the rail. Only when it comes from behind us
  path(e, sa, ca, seed) {
    const p = this.race.player,
      c = this.c,
      gap = this.dx(p.x - e.x) * sa - (p.z - e.z) * ca
    if (gap < -3 || gap > 60) return
    const on = clamp((60 - gap) / 25) * clamp((gap + 3) / 3)
    let ax = e.x,
      az = e.z,
      ay = e.y + 0.1
    for (let n = 1; n <= 8; n++) {
      const d = n * 4,
        x = e.x + sa * d,
        z = e.z - ca * d,
        q = c.at(e.s + d, 0)
      if (abs(this.dx(x - q.x) * cos(q.a) + (z - q.z) * sin(q.a)) > c.road.half(e.s + d) + 1.4) return
      const y = c.ground(x, z) + DECK + 0.1
      this.beam.put(ax, ay, az, 0.34, x, y, z, 0.34, 8, 0, seed, on, (n - 1) / 8, n / 8, 0, 0)
      ax = x
      ay = y
      az = z
    }
  }
  // As long as a ring follows a kart, a charge runs along the road between the two. It breaks when the ring stops: now is the time to leave it
  hold(k, e, seed, on) {
    if (!k) return
    const c = this.c,
      sa = sin(k.a),
      ca = cos(k.a),
      n = 5
    for (let s = -1; s < 2; s += 2) {
      let ax = k.x + 1.35 * s * ca + 1.5 * sa,
        az = k.z + 1.35 * s * sa - 1.5 * ca,
        ay = k.y + 0.16
      const x0 = ax,
        z0 = az,
        far = this.dx(e.x - ax),
        l = hypot(far, e.z - az) || 1,
        X = ax + far - (far / l) * e.q + s * ca * 0.8,
        Z = e.z - ((e.z - az) / l) * e.q + s * sa * 0.8
      for (let i = 1; i <= n; i++) {
        const v = i / n,
          x = lerp(x0, X, v),
          z = lerp(z0, Z, v),
          y = c.ground(x, z) + DECK + 0.16
        this.beam.put(ax, ay, az, 0.62, x, y, z, 0.62, 9, 0, seed + s * 0.21, on, (i - 1) / n, v, 0, 0)
        ax = x
        ay = y
        az = z
      }
    }
  }
  star3(x, y, z, r, on, R, G, B) {
    this.beam.put(x, y - r, z, r, x, y + r, z, r, 3, 0, 0, on, R, G, B, 0)
  }
  cable(i, k, now, t, sa, ca) {
    const r = this.rope[i],
      loose = now - r.off
    if (!r.on && loose > LOOSE) return
    let x = k.x + 2.1 * sa,
      y = k.y + 0.75,
      z = k.z - 2.1 * ca
    let X = r.x,
      Y = r.y + 0.12,
      Z = r.z,
      slack = 0,
      on = 1
    if (r.on && r.hold >= 0) {
      const o = this.karts[r.hold]
      X = o.x - 2.2 * sin(o.a)
      Y = o.y + 0.62
      Z = o.z + 2.2 * cos(o.a)
    } // hooked under its tail
    X = x + this.dx(X - x)
    if (r.on) {
      const u = clamp((now - r.from) / HOOK)
      X = lerp(x, X, u)
      Y = lerp(y, Y, u)
      Z = lerp(z, Z, u)
      slack = (1 - u) * 0.7
    } else {
      const u = clamp(loose / LOOSE),
        w = (1 - u) * (1 - u) * (r.cut ? 0.55 : 1)
      X = lerp(x, X, w)
      Y = lerp(y, Y, w) + (r.cut ? 0.8 : 0.4) * sin(u * PI)
      Z = lerp(z, Z, w)
      slack = 1
      on = 1 - clamp((u - 0.75) / 0.25)
    }
    const dx = X - x,
      dy = Y - y,
      dz = Z - z,
      len = hypot(dx, dy, dz)
    if (len < 0.4) return
    const n = min(SEGS, max(2, (len / 5) | 0)),
      nx = -dz / len,
      nz = dx / len
    if (!slack && len > 9) {
      // seen from behind, the kart would hide a cable from its nose: two short ones from its sides, joined ahead of it
      const q = 3.6 / len
      x += dx * q
      y += dy * q + 0.12
      z += dz * q
      for (let s = -1; s < 2; s += 2)
        this.beam.put(
          k.x + 1.42 * s * ca - 0.9 * sa,
          k.y + 1.18,
          k.z + 1.42 * s * sa + 0.9 * ca,
          0.13,
          x,
          y,
          z,
          0.13,
          4,
          now - r.from,
          0,
          1,
          -4,
          0,
          len,
          0
        )
      this.metal.put(x, y, z, Math.atan2(dx, -dz), 1, 0.4, 0, 0, 0.42, 0.5, 0, 0, 0, 0, 0, 0)
    }
    if (!slack) {
      const v = 1 - (((now - r.from) * 1.4) % 1)
      this.star3(x + (X - x) * v, y + (Y - y) * v, z + (Z - z) * v, 0.42, 1, 2.2, 1.2, 0.35)
    } // one light, running to the one who gains
    let ax = x,
      ay = y,
      az = z
    for (let s = 1; s <= n; s++) {
      const v = s / n,
        wave = slack * sin(v * 9 - t * 38) * sin(v * PI) * min(1.1, len * 0.05),
        bx = x + (X - x) * v + nx * wave,
        bz = z + (Z - z) * v + nz * wave
      let by = y + (Y - y) * v + abs(wave) * 0.4
      if (s < n) by = max(by, this.c.ground(bx, bz) + DECK + 0.3) // over a crest, not through it
      this.beam.put(
        ax,
        ay,
        az,
        0.15,
        bx,
        by,
        bz,
        0.15,
        4,
        now - r.from,
        0,
        on,
        ((s - 1) / n) * len,
        v * len,
        len,
        slack
      )
      ax = bx
      ay = by
      az = bz
    }
    if (r.on || !r.cut)
      this.metal.put(
        X,
        Y,
        Z,
        Math.atan2(dx, -dz),
        1,
        r.on ? 0.4 : t * 20,
        Math.atan2(dy, hypot(dx, dz)),
        0,
        1.15 * on,
        r.on && now - r.from > HOOK ? 1 : 1.35,
        0,
        0,
        0,
        0,
        0,
        0
      )
  }
  dispose() {
    for (const b of this.all) b.dispose()
    this.veil.removeFromParent()
    this.veil.geometry.dispose()
    this.veil.material.dispose()
    this.twin.removeFromParent()
  }
}
