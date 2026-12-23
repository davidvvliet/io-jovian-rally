// Power-up 2: the moon itself breaks out through the road, and each does it in its own way.
//   GEYSERS[course id]      numbers and colours. JET: the column itself. PLUME: the clouds around it, from the baked puffs. Both are batches of kitfx.js
import { TAU, sin, cos } from './moonkit.js'
import { PUFFS, CUT } from './puffs.js'
import { FIRE } from './kitmeteor.js'

// kind   0 lava, 1 water, 2 dust, 3 air, 4 black smoke under water (JET knows these)
// tall   metres the column reaches; wide: half width at the ground and at the top; clouds: how many hang around it, their size at birth and at the end, how much they cover
// from   share of the height at which the clouds begin (0: at the ground)
// up     s a cloud lives; peak: share of that until it is at its highest (above 1: it never comes down); out: m it drifts away
// lit, shade: the clouds in the sun and out of it; glow: light from below, and how high it reaches; low, hot: what shines in the cracks of the road, from the rim to the middle
// plain  how much of the colour of the light its dust does not take on: on Callisto it would turn pink
// slab   the broken road; body: the particles per tick, first: those of the moment it breaks open
const IO = {
  kind: 0,
  tall: 9.4,
  wide: [0.62, 1.5],
  clouds: 18,
  size: [1.7, 6.2],
  cover: 0.88,
  up: 1.7,
  peak: 1.2,
  out: 3.0,
  lit: [0.5, 0.36, 0.17],
  shade: [0.13, 0.075, 0.09],
  glow: [0.95, 0.2, 0.025],
  reach: 2.6,
  low: [1.5, 0.3, 0.03],
  hot: [3.2, 1.9, 0.8],
  slab: [0.02, 0.017, 0.016],
  body: 'lava',
  light: [1.35, 0.45, 0.08],
}
const EUROPA = {
  kind: 1,
  tall: 13,
  wide: [0.4, 1.55],
  clouds: 13,
  size: [1.8, 6.2],
  cover: 0.58,
  up: 1.9,
  peak: 0.75,
  out: 4.4,
  from: 0.52,
  lit: [1.0, 1.04, 1.08],
  shade: [0.42, 0.62, 0.84],
  glow: [0.04, 0.16, 0.22],
  reach: 1.6,
  low: [0.02, 0.3, 0.5],
  hot: [0.4, 0.95, 1.15],
  slab: [0.3, 0.4, 0.47],
  body: 'water',
  light: [0.06, 0.26, 0.36],
}
// Ganymede: the only moon with a field of its own. Its ice stands in the light of its aurora
const GANYMEDE = {
  ...EUROPA,
  tall: 12,
  clouds: 14,
  lit: [0.93, 0.96, 1.0],
  shade: [0.26, 0.38, 0.5],
  glow: [0.02, 0.28, 0.2],
  reach: 3.2,
  low: [0.015, 0.13, 0.13],
  hot: [0.55, 1.0, 0.98],
  slab: [0.15, 0.135, 0.125],
  light: [0.05, 0.2, 0.17],
}
// Callisto: no heat at all. Frozen gas below the crust gives way, black dust shoots up in the vacuum with flakes of frost, and falls back at once
const CALLISTO = {
  kind: 2,
  plain: 0.7,
  tall: 9.6,
  wide: [0.6, 2.0],
  clouds: 19,
  size: [1.6, 5.4],
  cover: 0.84,
  up: 1.6,
  peak: 0.62,
  out: 4.2,
  lit: [0.235, 0.215, 0.195],
  shade: [0.032, 0.03, 0.032],
  glow: [0.1, 0.17, 0.21],
  reach: 1.4,
  low: [0.08, 0.2, 0.28],
  hot: [0.62, 0.88, 1.02],
  slab: [0.04, 0.034, 0.03],
  body: 'frost',
  light: [0.1, 0.2, 0.26],
}
// Under the ice: a black smoker, hot at its mouth. The water carries the smoke up, it never comes down
const SMOKER = {
  kind: 4,
  tall: 10.5,
  wide: [0.55, 1.5],
  clouds: 21,
  size: [1.5, 6.4],
  cover: 0.9,
  up: 2.3,
  peak: 1.3,
  out: 2.4,
  lit: [0.19, 0.215, 0.21],
  shade: [0.016, 0.024, 0.028],
  glow: [1.05, 0.3, 0.045],
  reach: 1.5,
  low: [1.25, 0.27, 0.03],
  hot: [3.0, 1.7, 0.65],
  slab: [0.022, 0.026, 0.028],
  body: 'smoker',
  light: [1.0, 0.34, 0.07],
}
// The rings: the road is a deck of steel, and what comes through it is the dust of the ring itself, fine as smoke and red brown. Nothing glows, only the sun falls through the hole
const RING = {
  ...CALLISTO,
  plain: 0.45,
  tall: 10.5,
  out: 5.2,
  lit: [0.62, 0.43, 0.32],
  shade: [0.115, 0.066, 0.062],
  glow: [0.16, 0.085, 0.05],
  low: [0.1, 0.06, 0.04],
  hot: [0.8, 0.56, 0.36],
  slab: [0.06, 0.056, 0.058],
  light: [0.26, 0.15, 0.09],
}
// Juniper Heights: a main under the street bursts. Air of the town at full pressure, white with cold, and it takes the leaves with it
const AIR = {
  kind: 3,
  tall: 11,
  wide: [0.42, 1.9],
  clouds: 14,
  size: [1.4, 5.6],
  cover: 0.42,
  up: 1.3,
  peak: 1.1,
  out: 3.8,
  lit: [1.0, 1.0, 0.98],
  shade: [0.52, 0.6, 0.68],
  glow: [0.05, 0.1, 0.14],
  reach: 1.4,
  low: [0.015, 0.04, 0.07],
  hot: [0.3, 0.55, 0.75],
  slab: [0.13, 0.13, 0.13],
  body: 'air',
  light: [0.12, 0.2, 0.26],
}
export const GEYSERS = {
  0: IO,
  1: EUROPA,
  2: GANYMEDE,
  3: CALLISTO,
  4: SMOKER,
  5: { ...IO, tall: 8, clouds: 15 },
  6: RING,
  118: AIR,
}
export const geyser = (id) => GEYSERS[id] ?? IO

// Clouds of one geyser, as a function of its age: nothing is stored. put(x,y,z,size,turn,cloud,age,cover,heat)
export function clouds(g, age, until, seed, x, y, z, sx, sz, put) {
  const n = g.clouds
  for (let i = n - 1; i >= 0; i--) {
    const f = (age / g.up + i / n + seed) % 1,
      born = age - f * g.up
    if (born < 0 || born > until) continue
    const k = (((i * 0.618 + seed * 7 + Math.floor(age / g.up + i / n + seed) * 0.377) % 1) + 1) % 1,
      a = k * TAU * 3,
      t = f / g.peak,
      q = g.from ?? 0,
      h = g.tall * Math.max(0.02, q + (1 - q) * (1 - (1 - t) * (1 - t))),
      r = 0.12 + g.out * f ** 1.35 * (0.45 + 0.75 * ((k * 5.3) % 1))
    const fade = (g.kind ? min1(f * 9) : smooth(0.02, 0.34, f)) * (1 - smooth(0.52, 1, f)),
      s = g.size[0] + (g.size[1] - g.size[0]) * f ** 0.8
    const u = r * cos(a),
      v = r * sin(a)
    put(
      x + u - sx * h * 0.25,
      y + Math.max(h + sx * u + sz * v, s * 0.18),
      z + v - sz * h * 0.25,
      s * (0.8 + 0.4 * ((k * 3.7) % 1)),
      k * 9 + (k > 0.5 ? 1.1 : -1.1) * f * 1.5,
      Math.floor(k * 4.99),
      f * 2.6,
      fade * g.cover,
      Math.exp(-h / g.reach)
    )
  }
}
const min1 = (x) => (x < 1 ? x : 1),
  smooth = (a, b, x) => {
    x = Math.min(1, Math.max(0, (x - a) / (b - a)))
    return x * x * (3 - 2 * x)
  }

const IN = 'attribute vec4 iA,iB,iC,iD;uniform float time;varying vec4 vC,vD;\n#include <fog_pars_vertex>\n'
// iA: middle, size. iB: turn, cloud, age, cover. iC: light from below
export const PLUME = {
  vertexShader: `${IN}${CUT}uniform vec3 sun;varying vec2 vQ;flat varying vec4 vWay;varying vec4 vB;
void main(){
  vec2 at=cut(position,floor(iB.y));
  vec4 mvPosition=viewMatrix*vec4(iA.xyz,1.);float s=sin(iB.x),c=cos(iB.x),odd=fract(iB.y)>.25?-1.:1.;mat2 R=mat2(c,s,-s,c);
  vQ=at*vec2(odd,1.);vec2 l=normalize((mat3(viewMatrix)*sun).xy+vec2(0.,.9)),d=vec2(0.,-1.);
  vWay=vec4(dot(l,R[0])*odd,dot(l,R[1]),dot(d,R[0])*odd,dot(d,R[1]));                          // to the sun, and down to the glow, as the cloud sees them
  vB=iB;vB.w*=smoothstep(2.2,8.,-mvPosition.z);vC=iC;vD=iD;                                    // never a wall in front of the lens
  mvPosition.xy+=R*at*iA.w;gl_Position=projectionMatrix*mvPosition;
  #include <fog_vertex>
}`,
  fragmentShader: `
uniform sampler2D puffs;uniform vec3 gLit,gShade,gGlow,key,high;uniform float night;varying vec2 vQ;flat varying vec4 vWay;varying vec4 vB,vC,vD;
#include <fog_pars_fragment>
${PUFFS}
void main(){
  vec4 p=puff(puffs,floor(vB.y),vB.z,vQ);float a=min(1.,p.a*vB.w*1.15);if(a<.004)discard;
  vec3 L=.55*high*2.2+.62*key;L=mix(L,vec3(dot(L,vec3(.3,.59,.11))),vC.y);vec3 c=smoke(p,vWay.xy,gLit,gShade)*L*mix(1.,.8,night);
  float below=clamp(p.b*.55+dot(p.rg*2.-1.,vWay.zw)*1.35+.18,0.,1.3);c+=gGlow*below*vC.x*(1.+.6*night);
  c=mix(c,1.-exp(-c*1.3),.6);vec4 o=vec4(c*a,a);
  #ifdef USE_FOG
    o*=1.-smoothstep(fogNear,fogFar,vFogDepth);
  #endif
  gl_FragColor=o;
}`,
}
// The column: a strip from the crack upward that always faces the camera. iA, iB: ends and half widths. iC: kind, age, seed, power. iD: how far its head has come, 0 to 1
export const JET = {
  vertexShader: `${IN}varying vec2 vQ;varying float vLen,vFar,vSun;uniform vec3 sun;
void main(){
  float v=position.y,u=position.x;vQ=vec2(u,v);vC=iC;vD=iD;vLen=length(iB.xyz-iA.xyz);
  vec3 a=(viewMatrix*vec4(iA.xyz,1.)).xyz,b=(viewMatrix*vec4(iB.xyz,1.)).xyz,p=mix(a,b,v),d=normalize(b-a),s=normalize(cross(d,p));
  vSun=dot(normalize((mat3(viewMatrix)*sun).xyz),s);vFar=length(p);
  vec4 mvPosition=vec4(p+s*u*mix(iA.w,iB.w,v*v*.5+v*.5)*1.35,1.);gl_Position=projectionMatrix*mvPosition;
  #include <fog_vertex>
}`,
  fragmentShader: `
uniform sampler2D boil;uniform vec3 key,high,gLit,gShade,gGlow;uniform float time,night;varying vec2 vQ;varying float vLen,vFar,vSun;varying vec4 vC,vD;
#include <fog_pars_fragment>
${FIRE}
void main(){
  float u=vQ.x*1.35,v=vQ.y,k=vC.x,seed=vC.z,y=v*vLen,t=time;vec4 o=vec4(0.);
  float head=vD.x,rise=1.-smoothstep(head-.10,head+.02,v);                                      // it shoots up when it opens
  if(k<.5){                                                          // lava: a rope of it below, that comes apart into rags and clots
    vec2 a=texture2D(boil,vec2(u*.20+seed,y*.055-t*1.05)).rg,b=texture2D(boil,vec2(u*.46-seed,y*.120-t*1.75)).rg;
    float x=abs(u+(a.r-.5)*(.35+1.1*v)),n=a.r*.60+b.r*.40,cut=mix(.05,.62,smoothstep(.12,.95,v))+(1.-vC.w)*.6+.8*smoothstep(.70,1.,v)+.7*smoothstep(.035,.0,v-.02*(1.-x));
    float d=smoothstep(cut,cut+.13,n+.26*(1.-x))*(1.-smoothstep(.72,1.02,x));
    float h=clamp(.98-v*.42-x*x*.55+(b.r-.5)*1.15,0.,1.),crust=smoothstep(.52,.82,a.g*.6+b.g*.5)*smoothstep(-.05,.35,v);
    vec3 c=fire(h);
    c=mix(c,vec3(.075,.030,.024),crust*.92*(1.-smoothstep(.70,1.,h)));
    o=vec4(c*d,d);
    o.rgb+=vec3(1.,.27,.035)*exp(-u*u*2.6)*exp(-v*2.6)*.35*(1.-d*.5);                            // the light it throws into the smoke
  }else if(k>1.5&&k<2.5||k>3.5){                                     // dust, or black smoke: dense, torn into strands
    // In a vacuum every grain flies straight, so its strands stand still across the jet and only the light in them runs up. Smoke under water winds
    float slow=k>3.?.62:1.,dry=k<3.?1.:0.;vec2 a=texture2D(boil,vec2(u*.24+seed,y*.050-t*1.0*slow)).rg,b=texture2D(boil,vec2(u*.62-seed,y*.105-t*1.7*slow)).rg,c=texture2D(boil,vec2(u*1.5+seed*3.,mix(y*.060-t*2.3*slow,t*.31,dry))).rg,e=texture2D(boil,vec2(u*3.1-seed*2.,t*.47)).rg,m=texture2D(boil,vec2(u*.55+seed*2.,y*.042-t*1.5)).rg;
    float x=abs(u+(a.r-.5)*mix(.25+.9*v,.10+.35*v,dry)),n=a.r*.45+b.r*.32+mix(c.g*.26,c.g*.12+e.g*.10+m.r*.12-.04,dry),cut=mix(-.12,.60,smoothstep(.05,.95,v))+(1.-vC.w)*.7+.5*smoothstep(.75,1.,v)+.9*smoothstep(.055,.0,v-.035*(1.-x)-.03*(c.g-.4));
    float d=smoothstep(cut,cut+.34,n+.22*(1.-x))*(1.-smoothstep(.55,1.,x));
    float lit=clamp(.50+.45*u*vSun+.9*(b.r-.5)+mix(.25*(c.g-.4),.30*(e.g+c.g-.8)+.7*(m.r-.5),dry),0.,1.);
    vec3 L=.55*high*2.2+.62*key;if(k<3.)L=mix(L,vec3(dot(L,vec3(.3,.59,.11))),.7);vec3 col=mix(gShade*.8,gLit*1.15,lit)*L*mix(1.,.8,night);
    if(k<3.)col+=vec3(.85,.95,1.)*pow(e.g,6.)*(.4+.8*v)*m.r*1.4*(high*1.6+key);                            // frost in it
    else col+=vec3(2.2,.75,.12)*exp(-y*1.15)*(.35+.9*b.g);                                        // its mouth is 400 degrees hot
    o=vec4(col*d,d*.97);o.rgb+=gGlow*exp(-u*u*2.6)*exp(-y*.9)*.30*(1.-d*.6);
  }else if(k>2.5){                                                   // air: one sees it only by the cold fog in it, and it is very fast
    float k0=t*1.3;vec2 a=texture2D(boil,vec2(u*.40+seed,k0*.17)).rg,b=texture2D(boil,vec2(u*1.2-seed,k0*.27)).rg,p=texture2D(boil,vec2(u*.35+seed*5.,y*.040-t*1.9)).rg,q=texture2D(boil,vec2(u*.95-seed*2.,y*.070-t*2.9)).rg;
    float x=abs(u)/(.80+.35*p.r*v),body=1.-smoothstep(.40,1.,x+(b.r-.5)*.3),d=body*smoothstep(.10+.45*v,.75+.40*v,b.g*.35+p.r*.45+q.r*.45)*(1.-smoothstep(.72,1.,v))*vC.w;
    o=vec4(mix(vec3(.72,.80,.86),vec3(1.04),clamp(.6+.4*u*vSun+.5*(q.r-.5),0.,1.))*(.35+.65*clamp(high*2.2+key*.4,0.,1.)),1.)*d*mix(.72,.42,v);
  }else{                                                             // water: white where it is torn, blue where you look into it
    // Under pressure: a hard white jet below, all of it fast straight streaks. Higher up it tears into threads, and those into spray.
    // The streaks stand still across the jet and only the light in them runs up: so they stay straight however fast it is
    float w=u+.10*v*v*sin(y*.55-t*7.+seed*9.),k0=t*.9;vec2 a=texture2D(boil,vec2(w*.36+seed,k0*.13)).rg,b=texture2D(boil,vec2(w*1.05-seed,k0*.21)).rg,c=texture2D(boil,vec2(w*2.3+seed*3.,k0*.34)).rg;
    vec2 p=texture2D(boil,vec2(w*.30+seed*5.,y*.034-t*1.25)).rg,q=texture2D(boil,vec2(w*.85-seed*2.,y*.075-t*2.1)).rg;             // packets of water on their way up
    float x=abs(w)/(.84+.30*p.r*v),tear=smoothstep(.22,1.,v),n=b.g*.42+c.g*.18+a.r*.26+q.r*.46;
    float body=1.-smoothstep(.62-.30*v,1.,x+(c.r-.5)*(.16+.5*v)),cut=mix(-.45,.66,tear)+(1.-vC.w)*.8+.30*x*v+.5*smoothstep(.90,1.,v);
    float d=body*smoothstep(cut,cut+mix(.16,.42,v),n)*smoothstep(.0,.02,v+.010*(1.-x));
    float lit=clamp(.66+.40*u*vSun+.40*(b.r-.5),0.,1.),line=smoothstep(.34,.80,b.g*.55+c.g*.35+q.r*.25);
    vec3 col=mix(mix(vec3(.50,.68,.82),vec3(.84,.94,1.),lit),mix(vec3(.92,.98,1.04),vec3(1.15),lit),max(line,.40+.4*v));
    col*=mix(vec3(1.),vec3(.62,.98,.90),step(.25,gGlow.g)*exp(-y*.20)*(1.-.8*line)*(1.-.6*lit));      // Ganymede: the aurora lies on the ice, the crests stay white
    o=vec4(col*(.90+.10*night),1.)*d*mix(1.,.80,v);
    o+=vec4(.84,.93,1.,.85)*exp(-x*x*2.6)*(p.r*.7+q.r*.5)*.42*smoothstep(.10,.55,v)*(1.-smoothstep(.86,1.,v))*(1.-o.a)*vC.w;     // the fine spray that hangs around it
  }
  o*=rise*smoothstep(1.6,6.5,vFar);
  #ifdef USE_FOG
    o*=1.-smoothstep(fogNear,fogFar,vFogDepth);
  #endif
  gl_FragColor=o;
}`,
}
