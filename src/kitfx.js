// How the seven power-ups look. kitview.js draws the pickups and calls this; rules and numbers live in kit.js.
//   meteor: iron that burns, low over the road (kitmeteor.js)      geyser: the moon breaks out through the road, differently on each (kitgeyser.js)
//   magnetosphere: field lines from pole to pole, crowned with aurora; flux tube: a rope of plasma between two karts; solar flare: one loop of the star from bell to bell that tears open, and its jets (kitplasma.js)
//   black hole: nothing, a ring of light, and a disc of hot gas that is bent over the top of it (kithole.js)      great red storm: Jupiter's clouds come down, then the bolt (kitstorm.js)
// Everything is instanced: a draw call per kind of thing, each only while there is something to draw. All positions are world positions
// and pass through mvPosition, so that the bent worlds of wonders.js bend them too.
import * as T from 'three'
import { random, TAU, PI, sin, cos, abs, max, min, hypot } from './moonkit.js'
import { RULES } from './kit.js'
import { GRADE } from './post.js'
import { puffs, OCTAGON, FAN } from './puffs.js'
import { rock, sheath, ROCK, SHEATH, SCORCH, FIRE, SIZE } from './kitmeteor.js'
import { geyser, clouds, JET, PLUME } from './kitgeyser.js'
import { lines, LINES, ROPE, ARCH } from './kitplasma.js'
import { HOLE } from './kithole.js'
import { deck, DECK as CLOUDS, SPOT } from './kitstorm.js'

// Where a kart's flames come out, in its own axes: across, up, along, radius. Karts that know better have a list of their own (exits)
export const JETS = [
  [-0.57, 0.81, -2.4, 0.335],
  [0.57, 0.81, -2.4, 0.335],
]
const HIGH = SIZE * 1.02 // the middle of a meteor above the road
// What the one who sits in the kart feels, in the same frame as the picture: a shake of the camera, and a push on the springs of the camera behind the kart (chase.js, where there is one):
// back: it is left behind (+) or runs up (-), lens: wider (+) or drawn in (-), dip: thrown up. Nothing of it with reduced motion
const FELT = {
  slug: { shock: 0.1, back: -7, lens: 26 },
  vent: { shock: 0.07, dip: -1.3 },
  field: { shock: 0.03, lens: 20 },
  tow: { shock: 0.05, back: 13, lens: 16 },
  well: { shock: 0.05, back: -5, lens: -34 },
  burn: { shock: 0.12, back: 24, lens: 60, squat: 2.4 },
  storm: { shock: 0.05, dip: -1.6, lens: 22 },
  block: { shock: 0.1, back: -3 },
  parry: { shock: 0.14, lens: 42 },
  struck: { shock: 0.24, back: -8, dip: -3 },
  cut: { shock: 0.05, back: 6 },
  castoff: { shock: 0.03, back: -4 },
  ride: { shock: 0.12, dip: -3, lens: 30 },
  sling: { shock: 0.08, back: 18, lens: 44 },
  dodge: { lens: 14 },
}
const TOW = [0, 0.62, -2.2],
  DECK = 0.32,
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
  float w=mix(iA.w,iB.w,v),wide=max(w,-p.z*px);vThin=w/wide;vFar=length(p);if(iC.x<1.5)vThin=abs(dot(p/max(vFar,.01),d));      // a meteor's trail wants to know whether one looks along it
  vec4 mvPosition=vec4(p+s*u*wide,1.);
  gl_Position=projectionMatrix*mvPosition;
  #include <fog_vertex>
}`,
  fragmentShader:
    SQ +
    `
uniform sampler2D boil;uniform float time,night;uniform vec3 soil,key,high;varying vec2 vQ;varying vec4 vC,vD;varying float vLen,vFar,vThin;
#include <fog_pars_fragment>
${FIRE}${ROPE}
void main(){
  float u=vQ.x,v=vQ.y,k=vC.x,seed=vC.z,on=vC.w,x2=u*u;vec4 o=vec4(0.);
  if(k<1.5){                                                         // meteor: the fire right behind it, all along where it has been. vD.xy: which part of the trail this is
    v=mix(vD.x,vD.y,v);float n=texture2D(boil,vec2(u*.16+seed,v*1.1-time*2.4)).r,m=texture2D(boil,vec2(u*.36-seed,v*2.6-time*4.)).r,w=1.-v,b=n*.6+m*.4;
    float x=abs(u+(n-.5)*(.5+v)),cut=.16+.80*v+.35*x,d=smoothstep(cut-.05,cut+.50,b+.30)*(1.-smoothstep(.60,1.,abs(u))),h=clamp(.92-v*.74-x*.46+(m-.5)*.75,0.,1.);
    vec4 f=blaze(h);o=vec4(f.rgb*.96,.84)*d*f.a*(.95-.40*v)*on;o.rgb+=vec3(.9,.24,.03)*exp(-x2*3.)*w*w*.16*on;o*=smoothstep(2.4,8.,vFar)*mix(1.,.10+.45*smoothstep(.30,.95,abs(u)),smoothstep(.90,.985,vThin));      // from straight behind: a ring of fire round a black stone
  }else if(k<3.5){                                                   // a white-hot point with its glow. vD: colour
    float r=length(vec2(u,v*2.-1.));o.rgb=(vec3(3.2)*exp(-r*r*70.)+vD.rgb*(exp(-r*r*9.)*.9+exp(-r*4.)*.35))*(1.-smoothstep(.75,1.,r))*on;
    o.a=min(.4,dot(o.rgb,vec3(.12)));
  }else if(k<4.5){                                                   // flux tube. vD: metres from the one who gains at either end, whole length, slack. seed: 0 the current goes out, 1 it comes home
    float s=mix(vD.x,vD.y,v);
    o=rope(u,s,vD.z,vD.w,vC.y,on,seed);
    o*=smoothstep(1.5,4.5,vFar);
  }else if(k<6.5){                                                   // solar flare: what comes out of the engines. vD.x: 0 orange, 1 white-gold
    float n=texture2D(boil,vec2(u*.2+seed,v*.7-time*7.)).r,m=texture2D(boil,vec2(u*.45-seed,v*1.9-time*10.)).g,w=1.-v,hot=vD.x,x=abs(u+(n-.5)*.9*v);
    float body=exp(-x*x*mix(9.,4.,v))*(1.-smoothstep(.72,1.,abs(u))),h=clamp(1.15-x*1.05-v*.95+(n-.5)*.55+(m-.5)*.35,0.,1.),torn=smoothstep(v*.95-.25,v*.95+.30,n*.55+m*.65);
    vec3 c=mix(mix(vec3(1.05,.30,.025),vec3(1.65,.86,.17),smoothstep(.12,.55,h)),mix(vec3(2.2,1.45,.55),vec3(2.7,2.45,1.9),hot),smoothstep(.45,.95,h));
    o.rgb=c*body*torn*pow(w,.75)*1.25*on*smoothstep(1.2,4.,vFar);o.a=min(.7,dot(o.rgb,vec3(.22)));
  }else if(k>8.5){                                                   // a charge crawling along the road, from a kart to the ring that is after it
    float f=mix(vD.x,vD.y,v),lift=sin(f*3.1416),a=(texture2D(boil,vec2(f*1.3+seed,time*1.7)).r-.5)*1.9*lift,b=(texture2D(boil,vec2(f*2.1-seed,.5-time*2.3)).r-.5)*1.7*lift;
    float d=abs(u-a),d2=abs(u-b);vec3 c=mix(vec3(2.6,.62,.13),vec3(1.5,1.9,3.1),vD.z);
    o.rgb=(c*(exp(-d*34.)*1.5+exp(-d2*46.)+exp(-d*7.)*.18)+vec3(1.6)*exp(-d*90.))*(.55+.6*f)*on;o.a=min(.5,dot(o.rgb,vec3(.12)));
  }else if(k>7.5){                                                   // where a meteor will be next: the road ahead of it begins to glow
    float f=mix(vD.x,vD.y,v),run=fract(f*2.6-time*2.4);
    o.rgb=(vec3(3.,1.5,.45)*exp(-x2*40.)+vec3(1.5,.48,.08)*exp(-x2*4.5)*.5)*(1.-f)*smoothstep(0.,.08,f)*(.40+1.1*exp(-sq((run-.5)*4.5)))*on;o.a=min(.45,dot(o.rgb,vec3(.14)));
  }else{                                                             // lightning
    float c=abs(u),k0=.07/max(vThin,.2);o.rgb=(vec3(3.4,3.6,4.)*(1.-smoothstep(k0*.4,k0*1.6,c))+vec3(.42,.86,1.7)*exp(-c*9.)*1.1+vec3(.12,.34,.80)*exp(-c*3.4)*.30*(1.-c))*on;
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
uniform sampler2D boil;uniform float time,night,dark;uniform vec3 soil,key,high,gLow,gHot,gSlab,gLight;varying vec2 vQ;varying vec4 vC,vD;varying float vR;
#include <fog_pars_fragment>
${SPOT}vec2 h2(vec2 p){return fract(sin(vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))))*43758.545);}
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
  if(k<1.5){                                                         // light and shadow under a meteor, drawn out behind it. vD.xy: heading
    vec2 q=vec2(dot(vQ,vec2(vD.y,vD.x)),dot(vQ,vec2(vD.x,-vD.y))),l=q;l.y=q.y>0.?q.y*1.3:q.y*.30;
    float d=length(l);o.rgb=(vec3(1.05,.40,.075)*exp(-d*d*.55)+vec3(.42,.12,.018)*exp(-d*.75))*on*(.85+.15*sin(time*31.))*edge;
    o.a=.55*exp(-dot(q*vec2(1.7,1.5),q*vec2(1.7,1.5)))*on;
  }else if(k<2.5){                                                   // vent: slabs break apart, and what is below shines through
    float wild=texture2D(boil,vQ*.09+seed).r-.5,reach=3.1*min(1.,age*6.+.25),in_=1.-smoothstep(reach*.55,reach,r+wild),j=in_>0.?joint(vQ*.92+seed*7.):9.;
    float early=1.-smoothstep(.30,.75,age),fine=fwidth(vQ.x)+fwidth(vQ.y);     // before it blows: wider and white-hot, and never thinner than a pixel
    float gap=mix(.015,.17,pow(max(0.,1.-r/3.),1.3))*(.7+.3*min(1.,age*2.)+.5*early)+min(.16,fine*.35),crack=(1.-smoothstep(gap,gap+.05+fine*.4,j))*in_;
    float hole=1.-smoothstep(.45,.95,r+.35*(texture2D(boil,vQ*.21+seed).r-.5));crack=max(crack,hole*min(1.,age*4.));
    float beat=.82+.18*sin(time*23.+seed*9.)*sin(time*9.1);
    vec3 below=mix(gLow,gHot,clamp((1.-smoothstep(.2,2.4,r))*(1.-smoothstep(0.,gap+.03,j))+hole+early*.45,0.,1.))*(1.+.9*early);
    o=vec4(gSlab*in_,in_*.74*(1.-crack));
    o.rgb+=(vec3(.09,.08,.07)+gSlab*.6)*in_*(1.-smoothstep(.10,.16,j))*(1.-crack)*(key*.5+high)*step(gap,j);    // broken edges catch the light
    o=mix(o,vec4(below*beat,1.),crack);
    o.rgb+=gLight*beat*(exp(-r*r*.16)*.42+exp(-r*.7)*.25)*(1.-crack)*edge*min(1.,age*4.);
    o*=on;
  }else if(k<3.5){                                                   // magnetosphere: its light on the road, in rays like the aurora above
    vec2 q=vec2(dot(vQ,vec2(vD.y,vD.x))/2.3,(dot(vQ,vec2(vD.x,-vD.y))+.35)/3.1);float l=length(q),f=atan(q.x,q.y)*.31831,n=texture2D(boil,vec2(f*2.,time*.22+l*.05)).g,m=texture2D(boil,vec2(f*4.,.4-time*.31)).r,ray=n*.7+m*.45;
    float out_=max(0.,l-1.);o.rgb=(vec3(.12,1.,.44)*(exp(-sq((l-1.)*15.))*(.2+1.3*ray)+exp(-out_*7.)*step(1.,l)*ray*ray*.55)+vec3(.08,.36,1.05)*exp(-out_*3.4)*(.14+.42*ray*ray)*step(.6,l))*on*edge;o.a=min(.3,dot(o.rgb,vec3(.18)));
  }else if(k<5.5){                                                   // black hole. vD.x: its radius, vD.y: radius that catches, vD.z: how far it is open
    float R=vD.x,open=vD.z,l=log(r+.45),arm=a*.31831;                 // two turns of the noise, so that it meets itself
    float s1=texture2D(boil,vec2(arm+l*.95+time*.12,l*.8+time*.45)).g,s2=texture2D(boil,vec2(arm*2.+l*1.9+time*.24+.4,l*1.4+time*.80)).r,s3=texture2D(boil,vec2(arm*4.+l*3.4+time*.5,l*2.6+time*1.2)).g;
    float band=(1.-smoothstep(R*.72,R*1.03,r))*open,dust=(pow(s1,1.6)*1.0+pow(s2,3.)*.5+pow(s3,2.)*.30)*band,sink=exp(-r*r/(vD.y*vD.y*.62))*open,h=exp(-max(0.,r-1.)*.36);
    o.a=min(.94,dust*.60+sink*.92+band*.22);
    o.rgb=soil*(high*1.1+key*.5+.05)*dust*.75*(1.-sink*.7);
    o.rgb+=mix(mix(vec3(.62,.085,.010),vec3(1.35,.45,.055),smoothstep(.10,.50,h)),vec3(1.7,1.35,.85),smoothstep(.50,1.,h))*dust*dust*(.45+2.1*h);      // what falls in begins to glow: rust, orange, white
    float rim=r-R*.985;o.rgb+=(vec3(1.5,.62,.13)*exp(-sq(rim*7.))*(.35+.75*s1)+vec3(1.,.28,.04)*exp(-abs(rim)*2.2)*.16)*open;                         // the edge that counts
    o*=on;
  }else if(k<7.5){                                                   // great red storm on the road. vD.x: radius, vD.y: 0 follows, 1 locked, vD.z: how far the lock has run
    float R=vD.x;o=spot(vQ/R,r/R,a,vD.y,vD.z,seed);o.a=max(o.a,smoothstep(R-.1,R+.25,r)*(1.-smoothstep(R+.4,R+1.1,r))*.55);o.rgb*=1.+.35*dark;o*=on;
  }else if(k<8.5){                                                   // light of a bolt or a bang on the road around it. vD.x: 0 fire, 1 lightning
    float q=r*r/(vR*vR);o.rgb=mix(vec3(1.,.55,.2),vec3(.80,1.,1.18),vD.x)*(exp(-q*7.)*1.5+exp(-q*2.6)*.4)*edge*on*(vR>10.?1.:.5)*min(1.,.5/(.2+dot(high,vec3(1.))));      // white ground needs less
  }else{                                                             // what a bolt leaves: a burnt star, still hot in the cracks
    float ray=texture2D(boil,vec2(a*.9549+seed,seed)).r,q=r/(vR*(.45+.55*ray)),j=q<1.?joint(vQ*1.5+seed*5.):9.,soot=1.-smoothstep(.15,1.,q),glow=exp(-age*1.1);
    o=vec4(vec3(.012),soot*.80);
    o.rgb+=mix(vec3(1.4,.30,.04),vec3(2.,1.8,2.2),exp(-age*5.))*(1.-smoothstep(.02,.07,j))*soot*soot*glow*1.6+vec3(1.3,.5,.15)*exp(-r*r*3.)*glow*glow;
    o*=on;
  }
  ${OUT}`,
}
// Bent light: the picture so far, looked up somewhere else. iA: middle, half size. iB: kind, power, seed, how steeply we look down on it
const air = {
  vertexShader: `${IN}varying vec2 vQ,vS;varying vec4 vB;
void main(){
  vec4 c=viewMatrix*vec4(iA.xyz,1.),mvPosition=c;vQ=position.xy;vB=iB;vC=iC;vD=iD;
  vS=vec2(projectionMatrix[0][0],projectionMatrix[1][1])*iA.w/max(.5,-c.z)*.5;
  if(iB.x>.5)vB.y*=smoothstep(4.,9.,-c.z);
  mvPosition.xy+=position.xy*iA.w;
  gl_Position=projectionMatrix*mvPosition;
  #include <fog_vertex>
}`,
  fragmentShader:
    SQ +
    `
uniform sampler2D boil,map,near,wide;uniform vec2 res;uniform float time,glow;uniform vec3 soil,key,high;varying vec2 vQ,vS;varying vec4 vB,vC,vD;
#include <fog_pars_fragment>
${GRADE}
${HOLE}vec3 shown(vec2 v){return grade(texture2D(map,v).rgb,haze(near,wide,v,glow));}                 // what post.js shows at v
void main(){
  float r=length(vQ);if(r>=1.)discard;
  vec2 at=gl_FragCoord.xy/res;float p=vB.y;vec3 c;
  if(vB.x<.5){                                                       // hot gas
    float m=(1.-r)*(1.-r)*p;vec2 n=vec2(texture2D(boil,vQ*.30+vec2(vB.z,-time*1.1)).r,texture2D(boil,vQ*.34+vec2(.5-vB.z,-time*1.4)).r)-.5;
    gl_FragColor=vec4(shown(at+n*m*vS*.42),1.-smoothstep(.7,1.,r));return;      // out at the rim the rush of a boost shows through
  }
  // Black hole. What stands in front of it has kept its alpha (see PIT): there the picture stays as it is
  float clear=1.-texture2D(map,at).a,ring=.235*p,fall=(1.-r*r)*(1.-r*r);if(clear<.01)discard;
  vec2 d=vQ/max(r,.001),s=vQ-d*min(ring*ring/max(r,.04)*fall,1.5);float tw=.50*p*fall*exp(-r*2.4);s=mat2(cos(tw),sin(tw),-sin(tw),cos(tw))*s;
  c=shown(clamp(at+(s-vQ)*vS,vec2(.002),vec2(.998)))*(1.-.42*exp(-r*2.4)*p*(1.-r));                 // light that passes close by is drawn in, and some of it is lost
  vec4 h=hole(vQ,vB.w,p,length(fwidth(vQ)));gl_FragColor=vec4(c*(1.-h.a)+h.rgb,(1.-smoothstep(.86,1.,r))*clear*smoothstep(.02,.35,p));
}`,
}
// The black hole in the scene. rich: it only takes the alpha of the picture away where one can see it, and 'air' does the rest after post.js. Else, in Performance mode, it is drawn here, without the bent light
const pit = {
  vertexShader: `${IN}varying vec2 vQ;varying vec4 vB;
void main(){
  vec4 mvPosition=viewMatrix*vec4(iA.xyz,1.);vQ=position.xy;vB=iB;vC=iC;vD=iD;vB.y*=smoothstep(4.,9.,-mvPosition.z);mvPosition.xy+=position.xy*iA.w;gl_Position=projectionMatrix*mvPosition;vec4 b=projectionMatrix*vec4(mvPosition.xy,mvPosition.z-.9-iC.x,1.);gl_Position.z=b.z/b.w*gl_Position.w;                  // it lets go of the picture before one drives through it
  #include <fog_vertex>
}`,
  fragmentShader: `uniform sampler2D boil;uniform float time;varying vec2 vQ;varying vec4 vB,vC,vD;
#include <fog_pars_fragment>
${SQ}${HOLE}
void main(){float r=length(vQ);if(r>=1.)discard;if(vB.x>.5)gl_FragColor=vec4(0.,0.,0.,1.);else gl_FragColor=hole(vQ,vB.w,vB.y,length(fwidth(vQ)))*(1.-smoothstep(.86,1.,r))*smoothstep(.02,.35,vB.y);}`,
}
// The storm: one sheet over the whole picture, before anything that glows by itself is drawn: rings, flames and lamps stand out of the dark.
// It multiplies what is there, so rock and road take the light of the bolt and the night sky stays black.
const veil = {
  vertexShader: 'varying vec2 vQ;void main(){vQ=position.xy;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader: `uniform float dark,flash,night,own;uniform vec4 strike;varying vec2 vQ;
void main(){
  float d=length((vQ-strike.xy)*vec2(strike.z,1.)),near=mix(.45,1.,exp(-d*d*1.1)*strike.w+(1.-strike.w)*.3),f=flash*near;
  vec3 low=mix(vec3(1.),mix(vec3(.80,.52,.41),vec3(1.,.74,.63),night),dark*(.80+.20*smoothstep(-.4,.7,vQ.y)));
  float rim=smoothstep(.62,1.35,length(vQ*vec2(.86,1.)));low*=1.-own*.62*rim*(1.-.45*night);low.r+=own*rim*.07;
  gl_FragColor=vec4(mix(low,vec3(1.),min(1.,f*1.4)),min(1.,f)*.98);
}`,
}

const HOOK = 0.16,
  LOOSE = 0.34,
  OUTFIELD = 0.38,
  BURNT = 5,
  SEGS = 12,
  TRAIL = 11,
  BOLT = 44,
  BURN = 120,
  SKY = 22 // s: the rope jumps across, whips back, a field goes out, a burnt star stays; pieces of a cable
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
      puffs: { value: puffs() },
    })
    const g = (this.moon = geyser(c.data.id ?? c.id))
    for (const [k, q] of [
      ['gLit', g.lit],
      ['gShade', g.shade],
      ['gGlow', g.glow],
      ['gLow', g.low],
      ['gHot', g.hot],
      ['gSlab', g.slab],
      ['gLight', g.light],
    ])
      own[k] = { value: new T.Vector3(...q) }
    const make = (s, o, name) => {
      const m = new T.ShaderMaterial({ ...s, fog: true, ...o, name })
      m.uniforms = { ...T.UniformsUtils.clone(T.UniformsLib.fog), ...own }
      return m
    }
    this.rock = new Batch(scene, rock(), 6, make(ROCK, {}, 'kit'), 0)
    this.sheath = new Batch(scene, sheath(), 6, make(SHEATH, PREMIXED, 'kit'), 12.45)
    this.scorch = new Batch(
      scene,
      strip(1),
      BURN,
      make(
        SCORCH,
        { ...PREMIXED, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 },
        'kit'
      ),
      2.08
    )
    this.scorch.two = true
    this.jet = new Batch(scene, strip(24), 12, make(JET, PREMIXED, 'kit'), 11.4)
    this.jet.two = true
    this.plume = new Batch(
      scene,
      { position: [FAN.flatMap((i) => OCTAGON.slice(i * 3, i * 3 + 3)), 3] },
      200,
      make(PLUME, PREMIXED, 'kit'),
      this.moon.kind ? 11.5 : 11.3
    ) // mist hangs before the water, smoke behind the lava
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
    const quad = { position: [[-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0], 3] }
    this.lines = new Batch(scene, lines(), 6, make(LINES, PREMIXED, 'kit'), 12.4)
    this.arch = new Batch(scene, strip(40), 18, make(ARCH, PREMIXED, 'kit'), 12.6)
    this.pit = new Batch(scene, quad, 6, make(pit, PREMIXED, 'kit'), 10.9)
    this.mask = new Batch(
      scene,
      quad,
      6,
      make(
        pit,
        {
          ...PREMIXED,
          blendSrc: T.ZeroFactor,
          blendDst: T.OneFactor,
          blendSrcAlpha: T.ZeroFactor,
          blendDstAlpha: T.OneMinusSrcAlphaFactor,
        },
        'kit'
      ),
      10.9
    )
    this.deck = new Batch(scene, deck(), 4, make(CLOUDS, PREMIXED, 'kit'), 2.3)
    this.all = [
      this.rock,
      this.sheath,
      this.scorch,
      this.jet,
      this.plume,
      this.mark,
      this.air,
      this.beam,
      this.lines,
      this.arch,
      this.pit,
      this.mask,
      this.deck,
    ]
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
        blendSrcAlpha: T.ZeroFactor,
        blendDstAlpha: T.OneFactor,
      })
    ))
    v.frustumCulled = false
    v.renderOrder = 2.05
    v.userData.raw = v.userData.far = true
    scene.add(v)
    // What is remembered between ticks, all of it made once
    this.was = kit.live.map(() => ({ on: false, type: 0, phase: 0, age: 0 }))
    this.way = kit.live.map(() => ({ n: 0, p: new Float32Array(TRAIL * 3) })) // where a meteor was, newest first
    this.burnt = Array.from({ length: BURN }, () => ({
      t: -99,
      u: 0,
      x: 0,
      y: 0,
      z: 0,
      X: 0,
      Y: 0,
      Z: 0,
      m: 0,
      l: 0,
      seed: 0,
    }))
    this.burn = 0
    this.last = kit.live.map(() => ({ x: 0, y: 0, z: 0, t: -9, m: 0 })) // and what it left on the road
    this.near = []
    this.lay = (x, y, z, s, turn, cloud, age, cover, heat) =>
      this.plume.put(
        x,
        y,
        z,
        s,
        turn,
        cloud + ((turn * 3) & 1) * 0.5,
        age,
        cover,
        heat,
        this.moon.plain ?? 0,
        0,
        0,
        0,
        0,
        0,
        0
      )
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
    this.sky = kit.live.map(() => ({ on: 0, run: 0, flash: 0, x: 0, y: 0, z: 0 }))
    this.when = 0 // the clouds over each storm: they gather and dissolve in their own time
    this.dark = this.mine = 0
    this.share = 1
    this.rnd = random(4711)
    this.v = new T.Vector3()
    this.tick = 0
  }
  lie(f, x, z, r) {
    // how the road lies around x, z
    const c = this,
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
  ground(x, z) {
    return this.lane > 500 ? this.c.floor(this.lane, x, z) : this.c.ground(x, z)
  } // lane: side of what is drawn just now. On a bridge or in a tunnel the land is not the floor
  slope(x, z, ux, uz) {
    const c = this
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
      this.lane = e.side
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
          const vx = e.q * sin(e.a),
            vz = -e.q * cos(e.a),
            y = e.y + HIGH,
            g = this.last[i]
          if (e.phase > w.phase && d < NEAR) {
            fx.emit('splinter', e.x, y, e.z, vx * 0.5, 0, vz * 0.5, 40, 1, e.y, e.a)
            this.flare(e.x, e.y, e.z, 0, 8)
          }
          if (d < 95)
            fx.emit(
              hypot(this.dx(e.x - this.view.cam.position.x), e.z - this.view.cam.position.z) < 14
                ? 'short'
                : 'meteor',
              e.x - 1.5 * sin(e.a),
              y,
              e.z + 1.5 * cos(e.a),
              vx,
              0,
              vz,
              d < 50 ? 1 : 0.6,
              1,
              e.y,
              e.a
            )
          if (tick % 2 === 0 || e.phase > w.phase) {
            // soot on the road, one flat piece every two ticks
            const l = hypot(this.dx(e.x - g.x), e.z - g.z)
            if (g.t > -9 && l > 0.5 && l < 9) {
              const s = this.burnt[(this.burn = (this.burn + 1) % BURN)]
              s.x = g.x
              s.y = g.y
              s.z = g.z
              s.u = g.t
              s.X = e.x
              s.Y = e.y
              s.Z = e.z
              s.t = now
              s.m = g.m
              s.l = g.m += l
              s.seed = i * 0.37
            }
            g.x = e.x
            g.y = e.y
            g.z = e.z
            g.t = now
          }
        } else if (e.type === 2) {
          if (d < 100 && e.phase) {
            open++
            const g = this.moon
            if (!w.phase) {
              fx.emit('slabs', e.x, e.y + 0.1, e.z, 0, 0, 0, 26, 1, e.y)
              fx.emit('chips', e.x, e.y + 0.1, e.z, 0, 0, 0, 18, 1, e.y)
              fx.emit(g.body, e.x, e.y + 0.2, e.z, 0, 0, 0, 30, 1, e.y)
              fx.emit('ring', e.x, e.y + 0.1, e.z, 0, 0, 0, g.kind === 3 ? 12 : 40, 1, e.y)
              this.flare(e.x, e.y, e.z, g.kind && g.kind !== 4 ? 1 : 0, 10)
            } else
              fx.emit(
                g.body,
                e.x,
                e.y + 0.2,
                e.z,
                0,
                0,
                0,
                (d < 45 ? 0.9 : 0.35) * this.share * clamp((e.life - e.age) * 1.5),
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
        // a meteor that has hit something or broken up
        fx.emit(
          'fireball',
          e.x + 1.7 * sin(e.a),
          e.y + HIGH,
          e.z - 1.7 * cos(e.a),
          e.q * sin(e.a) * 0.5,
          0,
          -e.q * cos(e.a) * 0.5,
          40,
          1,
          e.y,
          e.a
        )
        this.flare(e.x, e.y, e.z, 0, 6)
        const s = this.stars[(this.star = (this.star + 1) % this.stars.length)]
        s.t = now
        s.x = e.x
        s.z = e.z
        s.seed = this.rnd()
        s.size = 3.2
        this.lie(s.fit, e.x, e.z, 2.6)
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
    if (e.type === 7 && !e.owner && this.race.time - (this.brewed ?? -9) > 1) {
      this.brewed = this.race.time
      this.felt('storm')
    }
    if (e.type === 2) this.lie(this.fit[i], e.x, e.z, 2.4)
    if (e.type === 1) {
      // it catches fire at the nose of the kart
      this.way[i].n = 0
      const g = this.last[i]
      g.t = -9
      g.m = 0
      const k = this.karts[max(0, e.owner)]
      this.fx.emit('muzzle', e.x, e.y + HIGH, e.z, k.vx, 0, k.vz, 18, 1, e.y, e.a)
      this.flare(e.x, e.y, e.z, 0, 9)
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
    b.lane = this.lane
  }
  // From the eye of the storm down into the ring: a main channel, bent at every step, and three that lead nowhere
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
    this.walk(b, e.x, e.y, e.z, (0.1 * j.x) / l, 1, (0.1 * j.z) / l, 0.8, 1.17, 12, 0.85, true)
    const s = this.stars[(this.star = (this.star + 1) % this.stars.length)]
    s.t = b.t
    s.x = e.x
    s.z = e.z
    s.seed = r()
    s.size = 3.4
    this.lie(s.fit, e.x, e.z, 2.6)
    this.flare(e.x, e.y, e.z, 1, 13)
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
    if (!i) this.felt(type)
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

  felt(type) {
    const f = FELT[type],
      v = this.view,
      s = v.chase?.speed
    if (!f || calm.matches) return
    v.shock = max(v.shock || 0, f.shock || 0)
    if (s) for (const n of ['back', 'lens', 'dip', 'squat']) if (f[n] && n in s) s[n] += f[n]
  }

  // ---- Once a frame ----
  draw(t) {
    const { race, kit, karts, mark, beam, air, view } = this,
      now = race.time,
      cam = view.cam,
      lean = view.scene.userData.lean || !view.post.on,
      j = calm.matches,
      dt = clamp(now - this.when, 0, 0.1)
    this.when = now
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
      this.lane = e.side
      const f = this.fit[i],
        seed = (i * 0.137) % 1,
        left = e.life - e.age
      if (e.type === 1) {
        const far = clamp((d - 12) / 40),
          sa = sin(e.a),
          ca = cos(e.a),
          y = e.y + HIGH,
          g = this.slope(e.x, e.z, sa, -ca),
          q = this.way[i],
          lit = clamp(e.age * 7, 0.35),
          h = SIZE * 0.8
        this.rock.put(e.x, y, e.z, SIZE, e.a, g, e.age * 11, lit, seed, 0, 0, 0, 0, 0, 0, 0)
        this.sheath.put(e.x, y, e.z, SIZE, e.a, g, 3.2 + 3.4 * lit, lit, seed, 0, 0, 0, 0, 0, 0, 0)
        const T =
          TRAIL * lerp(0.64, 1, clamp((hypot(this.dx(e.x - cam.position.x), e.z - cam.position.z) - 10) / 8)) // close to the camera a third shorter: the road ahead stays free
        for (let n = 0, ax = e.x - h * sa, ay = y - g * h, az = e.z + h * ca; n < q.n && n < T; n++) {
          const o = n * 3,
            bx = ax + this.dx(q.p[o] - ax),
            by = q.p[o + 1],
            bz = q.p[o + 2]
          if ((bx - e.x) * sa - (bz - e.z) * ca > -h && n < 3) continue // still inside the stone
          beam.put(
            ax,
            ay,
            az,
            0.62 + 0.05 * n,
            bx,
            by,
            bz,
            0.67 + 0.05 * n,
            1,
            e.age,
            seed,
            1,
            n / T,
            min(1, (n + 1) / T),
            0,
            0
          )
          ax = bx
          ay = by
          az = bz
        }
        if (far > 0.2) this.star3(e.x, y, e.z, 1.4 + 1.8 * far, 0.75 * far, 1.5, 0.45, 0.06)
        if (e.owner) this.path(e, sa, ca, seed)
        mark.put(
          e.x,
          e.y,
          e.z,
          8.5,
          this.slope(e.x, e.z, 1, 0),
          this.slope(e.x, e.z, 0, 1),
          0,
          0,
          1,
          e.age,
          seed,
          1 + 0.9 * far,
          sa,
          ca,
          0,
          0
        )
      } else if (e.type === 2) {
        const on = clamp(left / 0.9),
          up = e.phase ? clamp((e.age - RULES.vent.arm) * 4.5) : 0,
          g = this.moon
        mark.put(e.x, f[0], e.z, 6.6, f[1], f[2], f[3], f[4], 2, e.age, seed, clamp(left / 0.5), 0, 0, 0, 0)
        if (up > 0)
          this.jet.put(
            e.x,
            f[0] - 0.1,
            e.z,
            g.wide[0],
            e.x - 3 * f[1],
            f[0] + g.tall * 0.9,
            e.z - 3 * f[2],
            g.wide[1],
            g.kind,
            e.age,
            seed,
            on,
            up * 1.2,
            0,
            0,
            0
          )
        if (up > 0) this.near.push(i)
        if (up > 0 && !g.kind && !lean && d < 60)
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
        const mine = e.owner === 0,
          rise = e.phase ? 1 - clamp((this.far(e.x, e.z) - (mine ? 9 : 2)) / (mine ? 24 : 6)) : 0,
          h = e.phase ? f[0] + 2.15 + (mine ? 4.6 : 2.3) * rise * rise * (3 - 2 * rise) : e.y + 0.9, // over whoever drives into it: one has to see one's own kart
          up = cam.position.y - h,
          tilt = max(0.17, abs(up / hypot(this.dx(cam.position.x - e.x), cam.position.z - e.z, up))),
          size = e.phase ? 7.2 * (0.45 + 0.55 * s) : 2.6
        if (lean)
          this.pit.put(e.x, h, e.z, size, 0, e.phase ? s : 0.9, seed, tilt, 5 * rise, 0, 0, 0, 0, 0, 0, 0)
        else {
          this.mask.put(e.x, h, e.z, size, 1, e.phase ? s : 0.9, seed, tilt, 5 * rise, 0, 0, 0, 0, 0, 0, 0)
          air.put(e.x, h, e.z, size, 1, e.phase ? s : 0.9, seed, tilt, 0, 0, 0, 0, 0, 0, 0, 0)
        }
      } else if (e.type === 7) {
        if (e.phase < 2) this.lie(f, e.x, e.z, 2.6)
        const run = e.phase ? clamp((e.age - S.follow) / S.lock) : 0,
          on = e.phase === 2 ? clamp(left / S.flash) : clamp(e.age * 5)
        if (!e.phase && e.target >= 0) this.hold(karts[e.target], e, seed, on * clamp(e.age * 3))
        const q = this.sky[i]
        q.live = now
        q.x = e.x
        q.y = f[0]
        q.z = e.z
        q.run = e.phase === 2 ? 1 : run
        q.flash = e.phase === 2 ? on : 0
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
          e.phase === 2 ? on * on * 0.5 : on,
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
      this.lane = k.side
      const sa = sin(k.a),
        ca = cos(k.a),
        s = this.skin[i],
        off = now - s.off,
        f = this.fire[i],
        b = now - f.until
      this.cable(i, k, now, t, sa, ca)
      if (s.left > 0 || off < OUTFIELD) {
        const gone = s.left > 0 ? 0 : clamp(off / OUTFIELD)
        const slip =
          hypot(k.vx, k.vz) > 4
            ? clamp(
                Math.atan2(sin(Math.atan2(k.vx, -k.vz) - k.a), cos(Math.atan2(k.vx, -k.vz) - k.a)),
                -0.7,
                0.7
              )
            : 0
        s.lag = (s.lag || 0) + (slip - (s.lag || 0)) * min(1, dt * 7)
        this.lines.put(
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
          s.lag,
          0,
          0,
          0
        )
        if (!gone)
          mark.put(
            k.x,
            k.y - (k.air || 0),
            k.z,
            5.6,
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
          hot = clamp((a - 0.05) / 0.3),
          on = (1 - clamp(b / 0.12)) * clamp(a * 14),
          l = (4.4 + 2.6 * hot) * (0.93 + 0.07 * sin(t * 71 + i * 2)),
          g = this.slope(k.x, k.z, sa, -ca),
          bells = view.cars[i].exits || JETS
        for (const [u, h, w, r = 0.335] of bells) {
          // from inside the bell; a smaller bell has a thinner, shorter flame
          const { x, y, z } = view.cars[i].spot([u, h, 0.45 + w], k, this.v),
            m = r / 0.335,
            L = l * (0.5 + 0.5 * m)
          beam.put(
            x,
            y,
            z,
            0.4 * m,
            x - L * sa,
            y - g * L,
            z + L * ca,
            0.52 * m,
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
        // One loop of the star's own field, a foot in either bell. It rises, stands over the kart, tears open at the top and is thrown back: that is what drives him on
        {
          const l0 = bells[0],
            l1 = bells[bells.length > 1 ? 1 : 0],
            w = max(0.5, abs(l0[0] - l1[0]) / 2),
            h = (l0[1] + l1[1]) / 2
          for (let n = 0; n < 3; n++)
            this.arch.put(k.x, k.y, k.z, k.a, a, on, n, i * 0.37, w, h, -l0[2], g, 0, 0, 0, 0)
        }
        if (this.far(k.x, k.z) < 70)
          mark.put(
            k.x - 2.9 * sa,
            k.y - (k.air || 0),
            k.z + 2.9 * ca,
            4.6,
            this.slope(k.x, k.z, 1, 0),
            this.slope(k.x, k.z, 0, 1),
            0,
            0,
            8,
            a,
            0,
            on * (0.62 + 0.1 * sin(t * 53 + i)) * (1 - clamp((k.air || 0) * 0.7)),
            0,
            0,
            0,
            0
          ) // its light on the road: one smooth sheet
        const { x, y, z } = view.cars[i].spot([0, 0.95, -0.3], k, this.v)
        if (!lean && this.far(k.x, k.z) < 45)
          air.put(
            x - 3.4 * sa,
            y + 0.2,
            z + 3.4 * ca,
            2.3,
            0,
            on * 0.55 * hot,
            i * 0.31,
            0,
            0,
            0,
            0,
            0,
            0,
            0,
            0,
            0
          )
      }
    }
    for (let i = 0; i < this.sky.length; i++) {
      const q = this.sky[i],
        live = now - q.live < 0.05
      if (!live) q.flash = max(0, q.flash - dt * 5)
      q.on = clamp(q.on + dt * (live ? 1.5 : -1.1))
      if (!live) q.run = max(0, q.run - dt * 2)
      if (q.on > 0)
        this.deck.put(
          q.x,
          q.y + SKY + (i % 3) * 1.6,
          q.z,
          52,
          q.on,
          q.run,
          SKY,
          q.flash * (j ? 0.3 : 1),
          i * 0.31,
          0,
          0,
          0,
          0,
          0,
          0,
          0
        )
    }
    if (this.near.length) {
      // the clouds of all geysers, far ones first
      this.near.sort(
        (a, b) => this.far(kit.live[b].x, kit.live[b].z) - this.far(kit.live[a].x, kit.live[a].z)
      )
      for (const i of this.near) {
        const e = kit.live[i],
          f = this.fit[i]
        clouds(
          this.moon,
          e.age - RULES.vent.arm,
          e.life - RULES.vent.arm - 0.8,
          (i * 0.137) % 1,
          e.x,
          f[0],
          e.z,
          f[1],
          f[2],
          this.lay
        )
      }
      this.near.length = 0
    }
    for (const s of this.burnt) {
      const a = now - s.t
      if (a < 0 || a > 7 || this.far(s.X, s.Z) > NEAR) continue
      this.scorch.put(s.x, s.y, s.z, 0.62, s.X, s.Y, s.Z, 0.62, now - s.u, a, s.m, s.l, s.seed, 0, 0, 0)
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
      this.lane = b.lane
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
  // Meteors never steer, so the road can show where one will be: 32 m ahead of it, up to the rail. Only when it comes from behind us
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
        r = e.side > 500 ? c.road.routes.strip(e.side) : null,
        q = c.at(e.s + d, r ? r.k * 1000 : 0)
      if (
        abs(this.dx(x - q.x) * cos(q.a) + (z - q.z) * sin(q.a)) >
        (r ? r.half(r.metre(e.s + d)) : c.road.half(e.s + d)) + 1.4
      )
        return
      const y = this.ground(x, z) + DECK + 0.1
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
          y = this.ground(x, z) + DECK + 0.16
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
    let X = r.x,
      Y = r.y + 0.12,
      Z = r.z,
      slack = 0,
      on = 1,
      oa = k.a,
      wide = 0.35
    if (r.on && r.hold >= 0) {
      const o = this.karts[r.hold],
        p = this.view.cars[r.hold].tow ?? TOW
      oa = o.a
      wide = 0.8
      X = o.x + p[2] * sin(o.a)
      Y = o.y + p[1] + 0.12
      Z = o.z - p[2] * cos(o.a)
    } // both feet at its tail, one on either side of its eye
    X = k.x + this.dx(X - k.x)
    const go = r.on ? clamp((now - r.from) / HOOK) : 0,
      off = clamp(loose / LOOSE),
      age = now - r.from,
      oc = cos(oa),
      os = sin(oa)
    if (r.on) slack = (1 - go) * 0.7
    else {
      slack = 1
      on = 1 - clamp((off - 0.75) / 0.25)
    }
    const fray = r.on && r.hold >= 0 && !slack ? clamp(this.race.kit.notes[r.hold].slid / RULES.tow.cut) : 0 // he slides: it gives way, and one sees why
    for (let side = -1; side < 2; side += 2) {
      const x = k.x + 1.42 * side * ca + 0.35 * sa,
        y = k.y + 0.95,
        z = k.z + 1.42 * side * sa - 0.35 * ca
      let U = X + wide * side * oc,
        V = Y,
        W = Z + wide * side * os
      if (r.on) {
        U = lerp(x, U, go)
        V = lerp(y, V, go)
        W = lerp(z, W, go)
      } else {
        const w = (1 - off) * (1 - off) * (r.cut ? 0.55 : 1)
        U = lerp(x, U, w)
        V = lerp(y, V, w) + (r.cut ? 0.8 : 0.4) * sin(off * PI)
        W = lerp(z, W, w)
      }
      const dx = U - x,
        dy = V - y,
        dz = W - z,
        len = hypot(dx, dy, dz)
      if (len < 0.4) continue
      this.star3(x, y, z, 0.4, 0.8 * on, 1.5, 0.9, 0.4)
      if (!slack)
        this.star3(
          U,
          V,
          W,
          0.62 + 0.75 * fray,
          0.85 + 0.15 * sin(t * 31 + i + side),
          1.7,
          0.95 + 0.5 * fray,
          0.34 + 0.9 * fray
        ) // where it takes hold it burns, like the spots under Io in Jupiter's aurora
      const n = min(SEGS, max(3, (len / 4) | 0)),
        nx = (-dz / len) * side,
        nz = (dx / len) * side,
        bow = min(0.55, len * 0.02) * (1 - slack),
        lift = min(0.6, len * 0.018) * (1 - slack)
      let ax = x,
        ay = y,
        az = z
      for (let s = 1; s <= n; s++) {
        const v = s / n,
          b = 4 * v * (1 - v),
          wave = slack * sin(v * 9 - t * 38 + side) * sin(v * PI) * min(1.1, len * 0.05) - bow * b,
          bx = x + dx * v - nx * wave,
          bz = z + dz * v - nz * wave
        let by = y + dy * v + abs(slack * wave) * 0.4 + lift * b
        if (s < n) by = max(by, this.ground(bx, bz) + DECK + 0.3) // over a crest, not through it
        if (side < 0)
          this.beam.put(
            ax,
            ay,
            az,
            0.62,
            bx,
            by,
            bz,
            0.62,
            4,
            age,
            0,
            on,
            ((s - 1) / n) * len,
            v * len,
            len,
            slack - fray
          )
        else
          this.beam.put(
            ax,
            ay,
            az,
            0.62,
            bx,
            by,
            bz,
            0.62,
            4,
            age,
            1,
            on,
            ((n - s + 1) / n) * len,
            ((n - s) / n) * len,
            len,
            slack - fray
          )
        ax = bx
        ay = by
        az = bz
      }
    }
    if (!slack)
      this.mark.put(
        X,
        this.ground(X, Z) + DECK,
        Z,
        2.6,
        this.slope(X, Z, 1, 0),
        this.slope(X, Z, 0, 1),
        0,
        0,
        3,
        0,
        0,
        0.75,
        sa,
        ca,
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
