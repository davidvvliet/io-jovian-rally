// Power-up 1: a lump of iron meteorite as big as a wheel, low over the road and on fire.
//   shapes: rock(), sheath()      shaders: ROCK, SHEATH, SCORCH, for the batches of kitfx.js: sixteen numbers per copy, iA to iD
import * as T from 'three'
import { random, TAU, PI, sin, cos, abs, max, min, hypot } from './moonkit.js'

// Iron that fell through air has thumbprints: round hollows melted out of it, side by side, with sharp ridges where they meet. `worn`: 1 on a ridge, 0 deep in a hollow
export const SIZE = 0.72 // metres from the middle to a ridge
export function rock() {
  const r = random(2718),
    way = () => {
      const z = r() * 2 - 1,
        a = r() * TAU,
        q = Math.sqrt(1 - z * z)
      return [q * cos(a), q * sin(a), z]
    }
  const pits = Array.from({ length: 46 }, () => ({
      d: way(),
      r: 0.3 + 0.5 * r() ** 1.6,
      k: 0.09 + 0.13 * r(),
    })),
    waves = Array.from({ length: 7 }, (_, i) => ({
      d: way(),
      f: 1.4 + i * 0.45,
      p: r() * TAU,
      a: 0.075 / (1 + i * 0.35),
    }))
  const high = (x, y, z) => {
    let h = 1,
      deep = 0
    for (const w of waves) h += w.a * sin((x * w.d[0] + y * w.d[1] + z * w.d[2]) * w.f * 2 + w.p)
    for (const q of pits) {
      const c = 2 - 2 * (x * q.d[0] + y * q.d[1] + z * q.d[2]),
        v = q.k * (1 - c / q.r / q.r)
      if (v > deep) deep = v
    }
    return [h - deep, 1 - min(1, deep / 0.16)]
  }
  const at = (x, y, z) => {
    const l = hypot(x, y, z)
    x /= l
    y /= l
    z /= l
    const [h] = high(x, y, z)
    return [x * h * 1.16, y * h * 0.9, z * h]
  }
  const g = new T.IcosahedronGeometry(1, 15).attributes.position,
    pos = [],
    nor = [],
    worn = [],
    seen = new Map()
  for (let i = 0; i < g.count; i++) {
    const x = g.getX(i),
      y = g.getY(i),
      z = g.getZ(i),
      key = Math.round(x * 2e3) * 4194304 + Math.round(y * 2e3) * 2048 + Math.round(z * 2e3)
    let v = seen.get(key)
    if (!v) {
      const s = abs(y) < 0.9 ? [0, 1, 0] : [1, 0, 0],
        a = [y * s[2] - z * s[1], z * s[0] - x * s[2], x * s[1] - y * s[0]],
        l = hypot(...a),
        t = a.map((q) => q / l),
        b = [y * t[2] - z * t[1], z * t[0] - x * t[2], x * t[1] - y * t[0]],
        e = 0.022
      const p = at(x, y, z),
        A = at(x + t[0] * e, y + t[1] * e, z + t[2] * e),
        B = at(x + b[0] * e, y + b[1] * e, z + b[2] * e),
        u = A.map((q, j) => q - p[j]),
        w = B.map((q, j) => q - p[j])
      const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]],
        m = hypot(...n) * (n[0] * x + n[1] * y + n[2] * z < 0 ? -1 : 1)
      v = [p, n.map((q) => q / m), high(x, y, z)[1]]
      seen.set(key, v)
    }
    pos.push(...v[0])
    nor.push(...v[1])
    worn.push(v[2])
  }
  return { position: [pos, 3], normal: [nor, 3], worn: [worn, 1] }
}
// The hot air around it: closed in front, open behind. x: round it, y: from the nose to the last tongue
export function sheath() {
  const N = 40,
    M = 20,
    p = []
  for (let i = 0; i < M; i++)
    for (let j = 0; j < N; j++)
      for (const [a, b] of [
        [j, i],
        [j + 1, i],
        [j + 1, i + 1],
        [j, i],
        [j + 1, i + 1],
        [j, i + 1],
      ])
        p.push(a / N, b / M, 0)
  return { position: [p, 3] }
}
const IN = 'attribute vec4 iA,iB,iC,iD;uniform float time;varying vec4 vC,vD;\n#include <fog_pars_vertex>\n'
// Colours of fire on the screen, from soot red over orange to a pale heart. Shared with the lava of kitgeyser.js and the beams of kitfx.js
export const FIRE = `
vec3 fire(float h){
  vec3 c=mix(vec3(.20,.018,.008),vec3(.90,.21,.018),smoothstep(.04,.40,h));
  c=mix(c,vec3(1.04,.56,.095),smoothstep(.36,.70,h));return mix(c,vec3(1.12,.98,.70),smoothstep(.70,1.,h));}
vec4 blaze(float h){return vec4(mix(mix(vec3(.96,.32,.035),vec3(1.05,.62,.13),smoothstep(.10,.50,h)),vec3(1.12,1.,.80),smoothstep(.50,.98,h)),smoothstep(-.02,.52,h));}     // flame in the air: no dark rim, it just gets thin
`
// iA: middle, half size. iB: heading, slope of the road along it, angle it has tumbled, how hot. iC: seed
export const ROCK = {
  vertexShader: `${IN}attribute float worn;varying vec3 vW,vN,vL,vMid,vGo;varying vec2 vS;
mat3 about(vec3 n,float a){float s=sin(a),c=cos(a),o=1.-c;return mat3(o*n.x*n.x+c,o*n.x*n.y+n.z*s,o*n.z*n.x-n.y*s,o*n.x*n.y-n.z*s,o*n.y*n.y+c,o*n.y*n.z+n.x*s,o*n.z*n.x+n.y*s,o*n.y*n.z-n.x*s,o*n.z*n.z+c);}
void main(){
  vec3 go=normalize(vec3(sin(iB.x),iB.y,-cos(iB.x))),side=vec3(cos(iB.x),0.,sin(iB.x));
  mat3 M=about(normalize(side*-1.+vec3(0.,.45*sin(iC.x*9.),0.)),iB.z)*about(normalize(vec3(.3,1.,.2)),iC.x*17.);      // it rolls forward, a little askew
  vec3 q=M*position*iA.w;vW=iA.xyz+q;vN=M*normal;vL=position+iC.x*3.;vMid=iA.xyz;vGo=go;vS=vec2(worn,iB.w);vC=iC;vD=iD;
  vec4 mvPosition=viewMatrix*vec4(vW,1.);gl_Position=projectionMatrix*mvPosition;
  #include <fog_vertex>
}`,
  fragmentShader: `
uniform sampler2D boil;uniform float time,night;uniform vec3 sun,key,high,lamp;varying vec3 vW,vN,vL,vMid,vGo;varying vec2 vS;varying vec4 vC,vD;
#include <fog_pars_fragment>
${FIRE}
vec2 skin(vec3 p,vec3 n){vec3 w=n*n;return texture2D(boil,p.yz).rg*w.x+texture2D(boil,p.zx+.37).rg*w.y+texture2D(boil,p.xy+.71).rg*w.z;}
void main(){
  vec3 N=normalize(vN),V=normalize(vW-cameraPosition),L=normalize(vL-vC.x*3.);
  vec2 a=skin(vL*.55,L),b=skin(vL*1.5+.2,L);float grain=a.r*.6+b.r*.4;
  vec3 gx=dFdx(vW),gy=dFdy(vW);float d=(b.r*.6+a.r*.8)*.10;vec3 r1=cross(gy,N),r2=cross(N,gx);float det=dot(gx,r1);      // fine relief from the same noise
  N=normalize(abs(det)*N-sign(det)*(dFdx(d)*r1+dFdy(d)*r2));if(dot(N,V)>0.)N=normalize(N-V*dot(N,V)*1.02);
  float ne=max(0.,-dot(N,V)),worn=smoothstep(.72,1.,vS.x+(grain-.5)*.35);
  vec3 tint=mix(vec3(.050,.043,.042),vec3(.30,.27,.25),worn*.75)*(.6+.8*grain);               // black crust, and bare metal on the ridges
  vec3 l=lamp-vW;float ll=length(l);
  vec3 c=tint*(high*1.5+key*1.5*max(0.,dot(N,sun))+night*vec3(1.,.95,.85)*max(0.,dot(N,l/ll))*2.4*exp(-ll*.03)+.05);
  c+=key*(.25+.75*worn)*pow(max(0.,dot(N,normalize(sun-V))),26.)*.65;
  // Hot where it meets the gas, and in the hollows for longer than on the ridges. The glow stays in front however it tumbles
  c*=1.35;c=mix(c,1.-exp(-c*1.3),.75);c=pow(max(c,0.),vec3(.4545));                             // from here on: colours as the screen has them
  float f=dot(normalize(vW-vMid),vGo),h=smoothstep(.10,1.42,f+(grain-.5)*1.5+(1.-vS.x)*.55)*vS.y;                       // plates of dark crust, molten in between
 
  float vein=smoothstep(.62,.95,a.g*.75+b.g*.35)*vS.y*(.50+.14*sin(time*9.+grain*20.));          // cracks glow all round
  h=max(h,vein);c=mix(c,fire(h*.80),smoothstep(.06,.38,h));
  c+=vec3(1.,.34,.05)*pow(1.-ne,2.4)*vS.y*(.62+.25*f);                                          // the fire behind lights its rim
  gl_FragColor=vec4(c,1.);
  #include <fog_fragment>
}`,
}
// iA: middle, radius. iB: heading, slope, how long the tongues are (radii), how hot. iC: seed
export const SHEATH = {
  vertexShader: `${IN}uniform sampler2D boil;varying vec2 vQ;varying vec3 vN,vP;varying float vAlong;
vec3 at(vec2 q){                                                      // across, up, back
  float a=q.x*${TAU.toFixed(5)},w=max(0.,(q.y-.30)/.70),th=min(1.,q.y/.30)*1.5708;
  float n=textureLod(boil,vec2(q.x*2.,w*.45-time*2.6+iC.x),0.).r-.5,m=textureLod(boil,vec2(q.x*4.+.3,w*.9-time*4.1),0.).r-.5;
  float z=w>0.?w*iB.z:-1.13*cos(th),r=w>0.?1.10*(1.+.20*sin(min(1.,w*2.4)*3.14)-.80*w*w)*(1.+(n*.9+m*.45)*min(1.,w*2.2)):1.10*sin(th);
  return vec3(cos(a)*r,sin(a)*r,z);
}
void main(){
  vec2 q=position.xy;vec3 p=at(q),u=at(q+vec2(.02,0.))-p,v=at(q+vec2(0.,.03))-p,n=normalize(cross(u,v)+vec3(0.,0.,1e-5));
  vec3 go=normalize(vec3(sin(iB.x),iB.y,-cos(iB.x))),side=vec3(cos(iB.x),0.,sin(iB.x)),up=cross(side,go);mat3 M=mat3(side,up,-go);
  vQ=q;vN=M*n;vC=iC;vD=vec4(iB.w,iB.z,0.,0.);vec3 w=iA.xyz+M*p*iA.w;vP=w;vAlong=abs(dot(normalize(cameraPosition-iA.xyz),go));
  vec4 mvPosition=viewMatrix*vec4(w,1.);gl_Position=projectionMatrix*mvPosition;
  #include <fog_vertex>
}`,
  fragmentShader: `
uniform sampler2D boil;uniform float time;varying vec2 vQ;varying vec3 vN,vP;varying float vAlong;varying vec4 vC,vD;
#include <fog_pars_fragment>
${FIRE}
void main(){
  float v=vQ.y,w=max(0.,(v-.30)/.70),ne=abs(dot(normalize(vN),normalize(vP-cameraPosition))),far=length(vP-cameraPosition);
  float n=texture2D(boil,vec2(vQ.x*2.+vC.x,w*.60-time*3.3)).r,m=texture2D(boil,vec2(vQ.x*4.-vC.x,w*1.3-time*5.2)).g;
  float body=n*.62+m*.38,cut=.20+.82*w*w+.12*w;                       // torn into tongues toward the end
  float d=smoothstep(cut-.06,cut+.46,body+.16)*smoothstep(.0,.16,w)*smoothstep(.04,.42,ne),shell=pow(1.-ne,1.6);
  float hot=clamp(.70-w*.80+(body-.5)*1.25,0.,1.);
  vec4 o;float a=d*mix(.80,.55,w)*mix(1.,.50,smoothstep(.75,.98,vAlong));          // from straight behind one looks through the open end at the stone
  vec4 f=blaze(hot);a*=f.a;o.rgb=f.rgb*a*1.05;
  float nose=(1.-smoothstep(.10,.44,v))*pow(1.-ne,2.4)*smoothstep(.02,.22,ne)*(.35+1.1*m);o.rgb+=vec3(1.,.46,.11)*nose*.22;      // the shock in front: thin, nearly white, and the stone is seen through it
  o.a=a*.88+nose*.03;o*=vD.x*smoothstep(2.4,8.,far);
  #ifdef USE_FOG
    o*=1.-smoothstep(fogNear,fogFar,vFogDepth);
  #endif
  gl_FragColor=o;
}`,
}
// What it leaves on the road: soot, and stone that was molten a moment ago. Flat strips. iA, iB: ends and half widths. iC: age at either end, metres along at either end. iD: seed
export const SCORCH = {
  vertexShader: `${IN}varying vec4 vQ;varying float vS;
void main(){
  vec3 d=iB.xyz-iA.xyz,s=normalize(vec3(-d.z,0.,d.x));float u=position.x,v=position.y;
  vec4 mvPosition=viewMatrix*vec4(mix(iA.xyz,iB.xyz,v)+s*u*mix(iA.w,iB.w,v)+vec3(0.,.05,0.),1.);
  vQ=vec4(u,mix(iC.z,iC.w,v),mix(iC.x,iC.y,v),0.);vS=iD.x;vC=iC;vD=iD;
  gl_Position=projectionMatrix*mvPosition;
  vec4 b=projectionMatrix*vec4(mvPosition.xyz*(1.-min(.06,.4/max(.1,-mvPosition.z))),1.);gl_Position.z=b.z/b.w*gl_Position.w;
  #include <fog_vertex>
}`,
  fragmentShader: `
uniform sampler2D boil;varying vec4 vQ;varying float vS;varying vec4 vC,vD;
#include <fog_pars_fragment>
${FIRE}
void main(){
  float u=vQ.x,m=vQ.y,age=vQ.z;vec2 a=texture2D(boil,vec2(u*.22+vS,m*.10)).rg,b=texture2D(boil,vec2(u*.6-vS,m*.31)).rg;
  float e=1.-smoothstep(.42,.98,abs(u)+(a.r-.5)*.75),gone=1.-smoothstep(${(5).toFixed(1)},7.,age);
  float soot=e*(.55+.55*b.r)*.92*gone,cool=exp(-age*.85),x=abs(u+(a.r-.5)*.5);
  float melt=(1.-smoothstep(.10,.44,x+(1.-cool)*.40+(b.r-.5)*.30)),crack=smoothstep(.62,.95,b.g)*(1.-smoothstep(.2,.7,x));
  float h=max(melt*(.35+.75*b.r),crack*.75)*cool;
  vec3 c=fire(h*1.05)*smoothstep(.02,.30,h)+vec3(.9,.22,.03)*exp(-u*u*3.)*(1.-u*u)*exp(-age*3.)*.35;
  vec4 o=vec4(vec3(.030,.025,.026)*soot*(1.-smoothstep(.02,.30,h))+c,min(.92,max(soot,smoothstep(.02,.30,h)*gone)))*smoothstep(0.,.05,age);       // it begins under the stone, not at an edge
  #ifdef USE_FOG
    o*=1.-smoothstep(fogNear,fogFar,vFogDepth);
  #endif
  gl_FragColor=o;
}`,
}
