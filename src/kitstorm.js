// Power-up 7: a piece of Jupiter's weather comes down. DECK: the clouds that turn over the one it is after, rust and cream around a red eye. SPOT: the same storm, small, on the road: a piece of GLSL for the marks
import { TAU, sin, cos } from './moonkit.js'
const IN = 'attribute vec4 iA,iB,iC,iD;uniform float time;varying vec4 vC,vD;\n#include <fog_pars_vertex>\n'
const WHIRL = `
// Bands of the Great Red Spot at radius r (1: its rim) and angle a, turning: the closer to the middle the faster. x: how red, y: relief
vec2 whirl(float r,float a,float t,float seed){
  float lg=log(r+.12),k=a*.159155;
  // Broad bands first, wound up by the turning; the threads between them only where one is close enough to see them
  float n1=texture2D(boil,vec2(k+lg*.70+t*.10+seed,lg*.55-t*.02)).r,n2=texture2D(boil,vec2(k*2.+lg*1.5+t*.20,lg*1.3+seed)).r,n3=texture2D(boil,vec2(k*4.+lg*3.0+t*.38,lg*2.4)).g;
  float fine=1.-smoothstep(.02,.10,fwidth(r)),arm=.5+.5*sin(a*2.+lg*7.5+t*.9+(n1-.5)*6.);n3=mix(.35,n3,fine);
  return vec2(clamp(arm*.62+(n1-.5)*.9+(n2-.5)*.45+.19,0.,1.),n1*.42+n2*.38+n3*.26);}
`
export function deck(n = 32, m = 15) {
  // a flat shield that hangs down at the rim. position: x, z from -1 to 1
  const p = [],
    at = (i, j) => {
      const r = (j / m) ** 1.7
      return [r * cos((i / n) * TAU), r * sin((i / n) * TAU), 0]
    }
  for (let i = 0; i < n; i++)
    for (let j = 0; j < m; j++)
      for (const [a, b] of j
        ? [
            [i, j],
            [i + 1, j],
            [i + 1, j + 1],
            [i, j],
            [i + 1, j + 1],
            [i, j + 1],
          ]
        : [
            [i, 0],
            [i + 1, 1],
            [i, 1],
          ])
        p.push(...at(a, b))
  return { position: [p, 3] }
}
// iA: middle, radius. iB: how much of it is there, how far the bolt has gathered, height above the ground, flash. iC: seed
export const DECK = {
  vertexShader: `${IN}varying vec2 vQ;varying vec4 vB;varying float vFar;
void main(){
  float r=length(position.xy);vQ=position.xy;vB=iB;vC=iC;vD=iD;vec3 w=iA.xyz+vec3(position.x*iA.w,-iB.z*.86*r*r*r-iB.z*(.24+.10*iB.y)*pow(1.-smoothstep(0.,.21,r),1.4),position.y*iA.w);        // a dome that comes down at the rim, and in the middle the eye hangs down like a funnel
  vec4 mvPosition=viewMatrix*vec4(w,1.);vFar=-mvPosition.z;gl_Position=projectionMatrix*mvPosition;
  #include <fog_vertex>
}`,
  fragmentShader: `
uniform sampler2D boil;uniform float time,night;uniform vec3 key,high;varying vec2 vQ;varying vec4 vB,vC,vD;varying float vFar;
#include <fog_pars_fragment>
${WHIRL}
void main(){
  float r=length(vQ),a=atan(vQ.y,vQ.x),on=vB.x,run=vB.y,flash=vB.w;vec2 w=whirl(r*2.1,a,time*1.35,vC.x);
  float rag=texture2D(boil,vec2(a*.6366,r*1.4+vC.x)).r,shape=(1.-smoothstep(.62,1.,r+(rag-.5)*.35))*smoothstep(1.02-1.1*on,1.25-1.1*on,1.-r+.25*(rag-.5)+.1);
  float eye=1.-smoothstep(.10,.17,r+(w.y-.5)*.06),collar=exp(-pow((r-.21)*17.,2.));
  vec3 c=mix(vec3(1.10,.72,.40),vec3(.66,.215,.085),smoothstep(.22,.62,w.x));c=mix(c,vec3(.40,.062,.022),smoothstep(.62,.98,w.x));c=mix(c,vec3(1.05,.82,.58),collar*.75*(.5+w.y));c=mix(c,vec3(.66,.050,.016),eye*.88);
  float relief=.28+1.9*w.y*w.y;c*=relief*(.62+.5*smoothstep(1.,.15,r))*mix(1.,.82,night);
  c+=vec3(1.1,.20,.035)*pow(max(0.,w.y-.42),1.4)*(1.6+2.2*run)*exp(-r*2.2);                                      // lit from within, more and more while the bolt gathers
  c+=vec3(1.9,1.2,1.1)*exp(-r*r*70.)*run*run*1.6+(vec3(.80,.92,1.10)*(.25+w.y))*flash*exp(-r*1.8);
  float al=shape*(.80+.45*w.y)*min(1.,on*1.4);al=clamp(al,0.,.97)*smoothstep(4.,14.,vFar);
  gl_FragColor=vec4((1.-exp(-c*1.5))*al,al);
}`,
}
// p from -1 to 1 at the ring that counts; lock 1 once it has stopped, run: how far the bolt has gathered
export const SPOT = `${WHIRL}
vec4 spot(vec2 p,float r,float a,float lock,float run,float seed){
  vec2 w=whirl(r*1.15,a,time*(2.6+2.4*lock),seed);float in_=1.-smoothstep(.94,1.02,r),d=abs(r-1.);
  vec3 c=mix(vec3(.95,.62,.34),vec3(.62,.075,.020),smoothstep(.25,.80,w.x));c=mix(c,vec3(.80,.060,.015),1.-smoothstep(.22,.42,r));c*=.45+1.25*w.y;
  vec4 o=vec4(c,1.)*in_*.86;
  float haze=exp(-max(0.,r-1.)*3.4)*(1.-in_);o+=vec4(vec3(.95,.17,.03)*.55,.35)*haze*(.5+w.y);
  vec3 rim=mix(vec3(1.7,1.15,.62),vec3(2.2,1.9,1.8),lock);o.rgb+=rim*exp(-d*d*260.)*(1.+.5*w.y)+mix(vec3(1.5,.34,.05),vec3(2.,.8,.45),lock)*exp(-d*7.)*.40;       // the pale collar: here it counts
  float shut=1.-run;o.rgb+=lock*(vec3(2.4,1.6,1.3)*exp(-pow((r-shut)*8.,2.))*.9+vec3(2.5,1.9,1.4)*exp(-r*r*7.)*run*1.2)*step(r,1.05);
  return o;
}
`
