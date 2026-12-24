// Juniper Heights: the hour, the light and the air, as numbers for the scripts and as GLSL for every shader in the town.
//   const L=light()        L.u: uniforms shared by all materials. L.set(hour,jove): 0 late afternoon, .5 the sun is down on the hills, 1 night
// The sun comes in by the mirrors and has one direction on the flat plan, so every valley has the same afternoon. At the end of the day
// the mirrors swing away: the sun sinks and reddens everywhere, then the dark runs round the ring from both sides.
import * as T from 'three'
import { R, TURN, END, LAND } from './juniper.js'
import { TONE, UNIFORMS, SUN_GLSL } from './suburb.js'
const { sin, cos, min, max, PI } = Math,
  clamp = (x) => (x < 0 ? 0 : x > 1 ? 1 : x),
  ease = (a, b, x) => {
    x = clamp((x - a) / (b - a))
    return x * x * (3 - 2 * x)
  },
  mix = (a, b, k) => a + (b - a) * k
export const DUSK = 757 // x where the dark begins: the third valley, last seen before Main Street
const f = (x, n = 4) => x.toFixed(n)
export const ROLL = `
void townRoll(inout vec3 p,out mat3 turn){float a=(p.x-cameraPosition.x)/${f(R)},c=cos(a),s=sin(a),r=${f(R)}-p.y;turn=mat3(c,s,0.,-s,c,0.,0.,0.,1.);p=vec3(cameraPosition.x+r*s,${f(R)}-r*c,p.z);}
`
// What everything in the town may ask, karts and dust too. Names start with a capital or u, to stay clear of other shaders.
export const PLACE = `
uniform vec4 uDusk;uniform vec3 uAir,uSunset,uJove,uJoveTone;uniform sampler2D uGlow;uniform float uThick;uniform vec4 uBeam[6],uAim[6],uFlash[2],uLit[4];uniform vec2 uGaze[4];uniform int uBeams;
float Night(float x){float d=x-${f(DUSK)};d=abs(d-${f(TURN)}*floor(d/${f(TURN)}+.5))/${f(TURN / 2)};return clamp((uDusk.x*1.4-d)*2.5,0.,1.);}
float Eve(float x){return max(Night(x),uDusk.y);}                             // how dark it is for a lamp: under the clouds they come on by day
#ifdef TOWN_IN
#define Outside(p) 0.
#else
float Outside(vec3 p){return p.y<-10.4||p.z<${f(-END - 0.7)}||p.y<-.6&&abs(mod(p.x,${f(TURN)})-280.)<21.5&&abs(p.z+100.7)<9.?1.:0.;}               // below the windows, beyond the end wall, or in the covered way up to the lawn
#endif
// The sun crosses the town and goes out through the window on the far side. There it falls on the deck, with the shadows of the frames in it; under the valleys it is dark
float OutSun(vec3 p){if(p.z<${f(-END - 0.7)})return 1.;float x=p.x-${f(TURN / 3)}*floor(p.x/${f(TURN / 3)}+.5),l=abs(x)-${f(LAND.half)},w=${f(TURN / 3 - 2 * LAND.half)};if(l<0.)return 0.;
  vec2 b=vec2(min(l,min(abs(l-w/3.),abs(l-w*2./3.))),abs(fract(p.z/46.+.5)-.5)*46.);return smoothstep(.7,1.5,b.x)*smoothstep(.9,1.7,b.y);}
${SUN_GLSL.replace('vec2 g=', `if(p.z>${f(END + 8)})return 1.;if(Outside(p)>.5)return OutSun(p);if(uDusk.y>.655)return 1.;if(Night(p.x)>.75)return 0.;vec2 g=`).replace(/return ([^;]+);\s*}\s*$/, 'return mix($1,1.,smoothstep(0.,.655,uDusk.y));}\n')}      // where it is dark nobody asks for the sun
vec3 Lamps(vec3 p){if(Outside(p)>.5)return vec3(.22,.145,.075);vec3 g=texture2D(uGlow,vec2(p.x/${f(TURN)},(p.z+${f(END)})/${f(2 * END)})).rgb;return g*g*1.8*exp(-max(p.y,0.)*.16);}
// Headlamps of the six karts, once it is dark, and one light for whoever wants to set the town alight for a moment
vec3 Beams(vec3 p,vec3 n){
  vec3 s=vec3(0.);
  for(int i=0;i<uBeams;i++){                                                      // uLit: the driver's own, then the nearest three
    vec3 d=p-uLit[i].xyz;d.x-=${f(TURN)}*floor(d.x/${f(TURN)}+.5);float al=dot(d.xz,uGaze[i]);if(al<1.5||al>85.)continue;
    float la=(uGaze[i].x*d.z-uGaze[i].y*d.x)/al,up=d.y/al+.035;if(la*la>1.2||up*up>.24)continue;                 // a low beam: wide and flat, far down the road
    s+=vec3(1.,.86,.64)*(uLit[i].w*exp(-la*la*7.-up*up*(up>0.?90.:34.)-al*.026)*smoothstep(1.5,11.,al)*(.30+.75*max(0.,-dot(n,d)/length(d))));}
  return s;
}
vec3 Flash(vec3 p,vec3 n){vec3 d=uFlash[0].xyz-p;d.x-=${f(TURN)}*floor(d.x/${f(TURN)}+.5);float l=dot(d,d);return uFlash[1].rgb*(.4+.6*max(0.,dot(n,d)/sqrt(l+1.)))*2500./(2500.+l);}
// Jupiter's light, in at a window and across: along the ray to the planet, does the hull have a window? Soft, because the planet is wide.
vec3 Jove(vec3 p,vec3 n){
  float a=p.x/${f(R)},r=${f(R)}-p.y;vec2 o=vec2(r*sin(a),-r*cos(a)),d=uJove.xy;float A=dot(d,d),B=dot(o,d),k=(-B+sqrt(max(B*B-A*(dot(o,o)-${f(R * R)}),0.)))/A;
  vec2 h=o+d*k;float x=atan(h.x,-h.y)*${f(R)},l=x-${f(TURN / 3)}*floor(x/${f(TURN / 3)}+.5),z=p.z+uJove.z*k;
  float in_=smoothstep(${f(LAND.half - 42)},${f(LAND.half + 42)},abs(l))*smoothstep(${f(-END - 40)},${f(-END + 30)},z);
  if(Outside(p)>.5)in_=1.;float c=cos(a),s=sin(a);vec3 j=vec3(c*uJove.x+s*uJove.y,-s*uJove.x+c*uJove.y,uJove.z);
  return uJoveTone*max(max(in_,.20),smoothstep(${f(-END + 60)},${f(-END - 60)},z)*.6)*(.35+.65*clamp(dot(n,j)*.8+.2,0.,1.));
}
float Clear(float l){return exp(-pow(l*uThick,1.35));}                        // near things keep their contrast, the far side of the ring goes pale
vec3 Air(vec3 c,vec3 d,float add){                                            // d: the way from the eye, metres, as drawn
  float l=length(d),t=Clear(l);vec3 v=d/max(l,.01);float g=max(dot(v,castSun),0.);
  return c*t+(uAir*(1.+.25*v.y)+uSunset*(pow(g,8.)*.34+g*g*.16))*(1.-t)*(1.-add);
}
`
export const WORLD =
  ROLL +
  PLACE +
  `
void townLight(vec3 p,out vec3 key_,out vec3 sky_,out vec3 ground_,out float night_){
  night_=Night(p.x);float n=smoothstep(0.,.75,night_);
  key_=key*(1.-n);sky_=mix(sky,vec3(.058,.078,.128),n);ground_=mix(ground,vec3(.013,.017,.025),n);if(Outside(p)>.5){sky_*=.62;ground_*=.45;}
}
float townEve(vec3 p,float night){return max(night,uDusk.y);}
vec3 townBeams(vec3 p,vec3 n){float n_=Night(p.x),k=max(n_,uDusk.y);vec3 s=uFlash[1].w>0.?Flash(p,n):vec3(0.);if(k<=0.)return s;s+=Lamps(p)*smoothstep(.25,.8,k)*(.55+.45*abs(n.y));if(uBeams>0)s+=Beams(p,n)*k;if(n_>0.)s+=Jove(p,n)*n_;return s;}
vec3 Seen(vec3 p){float a=(p.x-cameraPosition.x)/${f(R)},r=${f(R)}-p.y;return vec3(r*sin(a),${f(R)}-r*cos(a)-cameraPosition.y,p.z-cameraPosition.z);}
vec3 townAir(vec3 c,vec3 p,float far){return Air(c,Seen(p),0.);}
`
export const HEAD = UNIFORMS + TONE + WORLD
// A material of our own: flat position in, light and air worked out as for the houses. body: GLSL that sets vec3 c (linear colour),
// vec3 N, float open, vec3 glow, and may change them all. attrs, vary: more of its own.
const INSIDE = new Set([
  'street',
  'floors',
  'hub',
  'falls',
  'hill',
  'title',
  'posts',
  'railway',
  'lanes',
  'glass',
  'barrier',
  'creek',
])
export function matter(
  name,
  u,
  {
    attrs = '',
    vary = '',
    vert = '',
    head = '',
    body,
    options = {},
    out = 'gl_FragColor=vec4(townTone(o),1.);',
  }
) {
  const m = new T.ShaderMaterial({
    name,
    uniforms: u,
    defines: INSIDE.has(name) ? { TOWN_IN: 1 } : {},
    ...options,
    vertexShader: `${attrs}${vary}varying vec3 vP,vN;\n${ROLL}void main(){vec3 p=position,n=normal;\n#ifdef USE_INSTANCING\np=(instanceMatrix*vec4(p,1.)).xyz;n=mat3(instanceMatrix)*n;\n#endif\n${vert}vP=p;vN=n;mat3 turn;townRoll(p,turn);vec4 mvPosition=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mvPosition;}`,
    fragmentShader: `${HEAD}${vary}varying vec3 vP,vN;
${head}
      void main(){
        vec3 N=normalize(vN),c=vec3(.5),glow=vec3(0.),key_,sky_,ground_;float open=1.,night_,wet=0.;
        if(!gl_FrontFacing)N=-N;
        vec3 seen=Seen(vP);float far=length(seen);
        {float a=(vP.x-cameraPosition.x)/${f(R)},co=cos(a),si=sin(a);seen=vec3(co*seen.x+si*seen.y,-si*seen.x+co*seen.y,seen.z);}   // the way from the eye on the flat plan
        vec3 V=-seen/far;townLight(vP,key_,sky_,ground_,night_);
        ${body}
        float lit=max(dot(N,sun),0.);if(lit>0.)lit*=townSun(vP+N*.12);
        vec3 light=key_*lit+mix(ground_,sky_,N.y*.5+.5)*open+townBeams(vP,N);
        vec3 o=c*light+glow;
        if(wet>0.){vec3 r=reflect(-V,N);float fr=pow(1.-max(dot(N,V),0.),5.);o+=(sky_*fr*.55+key_*lit*pow(max(dot(r,sun),0.),60.)*.5)*wet;}
        o=Air(o,Seen(vP),0.);
        ${out}
      }`,
  })
  return m
}
const V = (...a) => ({ value: new T.Vector3(...a) }),
  lerp3 = (out, a, b, k) => out.set(mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k))
export function light() {
  const u = {
    sun: V(0, 1, 0),
    key: V(),
    sky: V(),
    ground: V(),
    night: { value: 0 },
    uDusk: { value: new T.Vector4() },
    uAir: V(),
    uSunset: V(),
    uJove: V(0, -1, 0),
    uJoveTone: V(),
    uThick: { value: 1 / 640 },
    uBeam: { value: Array.from({ length: 6 }, () => new T.Vector4()) },
    uAim: { value: Array.from({ length: 6 }, () => new T.Vector4()) },
    uLit: { value: Array.from({ length: 4 }, () => new T.Vector4()) },
    uGaze: { value: Array.from({ length: 4 }, () => new T.Vector2()) },
    uBeams: { value: 0 },
    uFlash: { value: [new T.Vector4(), new T.Vector4()] },
    uGlow: { value: null },
    uTime: { value: 0 },
  }
  u.uOut = { value: 0 }
  u.uIris = { value: 0 }
  u.uFlood = { value: 0 }
  u.uFlow = { value: 0 }
  const L = { u, hour: -1, dark: 0, rain: 0, wet: 0, gloom: 0 }
  L.set = (hour, rain = 0, wet = 0, gloom = 0) => {
    const g = ease(0, 0.5, hour),
      d = clamp((hour - 0.5) * 2),
      n = ease(0.1, 0.9, d),
      el = (mix(31, 4, g) * PI) / 180,
      az = (mix(-66, -60, g) * PI) / 180
    L.hour = hour
    L.dark = n
    u.sun.value.set(sin(az) * cos(el), sin(el), -cos(az) * cos(el) * -0.55).normalize()
    lerp3(u.key.value, [3.3, 2.8, 2.06], [2.25, 1.06, 0.42], g)
    lerp3(u.sky.value, [0.27, 0.385, 0.545], [0.195, 0.265, 0.385], g)
    lerp3(u.ground.value, [0.25, 0.235, 0.165], [0.115, 0.11, 0.115], g)
    u.uDusk.value.x = d
    lerp3(u.uAir.value, [0.34, 0.52, 0.75], [0.45, 0.41, 0.355], g).lerp(
      new T.Vector3(0.017, 0.024, 0.042),
      n
    )
    lerp3(u.uSunset.value, [0.44, 0.36, 0.21], [1.1, 0.46, 0.14], g).multiplyScalar(1 - n)
    // The shower: clouds along the axis take the sun out of the mirrors. What is left is slate blue, comes from everywhere and throws no shadow
    L.rain = rain
    L.wet = wet
    L.gloom = gloom
    const m = gloom * (1 - n)
    u.uDusk.value.y = gloom * 0.66
    lerp3(u.key.value, u.key.value.toArray(), [0.4, 0.45, 0.54], m)
    lerp3(u.sky.value, u.sky.value.toArray(), [0.125, 0.16, 0.215], m)
    lerp3(u.ground.value, u.ground.value.toArray(), [0.062, 0.066, 0.066], m)
    u.uSunset.value.multiplyScalar(1 - m)
    L.thick = u.uThick.value = (1 + 0.55 * L.rain) / 1000
    u.uAir.value.lerp(new T.Vector3(0.125, 0.158, 0.2), m * 0.92)
    u.uJoveTone.value.set(0.44, 0.4, 0.35).multiplyScalar(n)
    return L
  }
  return L.set(0)
}
