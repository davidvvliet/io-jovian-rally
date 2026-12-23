// Power-ups 3, 4 and 6 are all the same stuff, gas that carries a current: the magnetosphere round a kart, the flux tube between two, the loop of a solar flare
//   LINES   the field of a planet: lines from pole to pole, and the crown of aurora over the upper one. lines(): its shape
//   ROPE    a piece of GLSL for the beam in kitfx.js: three strands twisted round each other, knots of light running along them
//   ARCH    one strand of the loop of a solar flare that stands with its feet in the engines
import { TAU } from './moonkit.js'
const IN = 'attribute vec4 iA,iB,iC,iD;uniform float time;varying vec4 vC,vD;\n#include <fog_pars_vertex>\n'
const END = `
  #ifdef USE_FOG
    o*=1.-smoothstep(fogNear,fogFar,vFogDepth);
  #endif
  o.rgb=max(o.rgb,0.);o.rgb=mix(o.rgb,1.-exp(-o.rgb*1.3),.8);
  gl_FragColor=o;
}`
export const OUTER = 8,
  INNER = 4
// position: across, along, which line. OUTER lines far out, INNER ones close in, then the crown
export function lines() {
  const p = [],
    strip = (id, n) => {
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
          p.push(x, y, id)
      }
    }
  for (let i = 0; i < OUTER + INNER; i++) strip(i, i < OUTER ? 26 : 18)
  for (let i = 0; i < 44; i++)
    for (const [x, y] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 0],
      [1, 1],
      [0, 1],
    ])
      p.push(y, (i + x) / 44, 99)
  return { position: [p, 3] }
}
// iA: middle, heading. iB: s since it was raised, s left, s since a hit, how far it has gone out. iC: where it was hit, 1 if it threw something back
export const LINES = {
  vertexShader: `${IN}varying vec4 vB;varying vec4 vL;varying vec3 vP;varying float vFar;
// A dipole: r = L sin2. Pressed flat in front by the gas it flies through, drawn out into a tail behind, as Jupiter's is
vec3 field(float th,float f,float L,float open){
  float s=sin(th),r=L*s*s;vec3 p=vec3(r*s*cos(f),r*cos(th)*1.72,r*s*sin(f));
  p.z*=p.z>0.?1.30+.75*smoothstep(0.,3.,p.z):1.02-.10*max(0.,-p.z);p.x-=iD.x*max(0.,p.z)*1.1;
  p.xz+=vec2(.17,0.)*p.y;                                                       // the axis leans ten degrees
  return p*(1.+open*vec3(.5,.25,.6));
}
void main(){
  float id=position.z,up=1.-exp(-iB.x*13.),grow=(.45+.55*up)*(1.+.16*sin(min(iB.x*13.,3.1416))),open=iB.w;vec3 p,q;float th,f,L=2.42,crown=step(98.,id);
  float s=sin(-iA.w),c=cos(iA.w);mat3 M=mat3(c,0.,-s,0.,1.,0.,s,0.,c);vec3 hit=normalize(iC.xyz+vec3(1e-4)),base=vec3(0.,.72,.15);
  if(crown>.5){                                                                 // the aurora stands where the lines go down to the pole
    f=position.y*${TAU.toFixed(5)};th=mix(.655,.44,position.x);p=field(th,f,L*(1.+.05*sin(f*5.+time*3.)+.04*sin(f*3.-time*2.1)),open)*grow;p.y+=position.x*.10;
    vL=vec4(position.y,position.x,2.,0.);vP=p;
    vec4 mvPosition=viewMatrix*vec4(iA.xyz+M*(p+base),1.);gl_Position=projectionMatrix*mvPosition;
    #include <fog_vertex>
  }else{
    float far=step(id,${(OUTER - 0.5).toFixed(1)}),n=far>.5?id/${OUTER}.:(id-${OUTER}.)/${INNER}.+.07,v=position.y;
    f=n*${TAU.toFixed(5)}+time*mix(-.35,.35,far);L*=mix(.60,1.,far)*(1.+.055*sin(time*2.61799));th=mix(.30,2.8416,v);
    p=field(th,f,L,open);q=field(th+.02,f,L,open);
    float d=acos(clamp(dot(normalize(p),hit),-1.,1.)),h=iB.z,dent=h<1.2?exp(-d*d*1.6)*exp(-h*5.)*cos(h*24.):0.;p*=(1.-.34*dent)*grow;q*=(1.-.34*dent)*grow;   // struck, it gives way and swings back
    vP=p;vL=vec4(position.x,v,1.-far,fract(sin(id*91.7)*437.5));
    vec3 a=(viewMatrix*vec4(iA.xyz+M*(p+base),1.)).xyz,b=(viewMatrix*vec4(iA.xyz+M*(q+base),1.)).xyz,t=cross(b-a,a);float l=length(t);
    float w=max(mix(.17,.12,1.-far),-a.z*.0034);
    vec4 mvPosition=vec4(a+(l>1e-5?t/l:vec3(0.))*position.x*w,1.);gl_Position=projectionMatrix*mvPosition;
    #include <fog_vertex>
  }
  vB=iB;vC=iC;vD=iD;vFar=length((viewMatrix*vec4(iA.xyz+M*p,1.)).xyz);
}`,
  fragmentShader: `
uniform sampler2D boil;uniform float time;varying vec4 vB,vC,vD,vL;varying vec3 vP;varying float vFar;
#include <fog_pars_fragment>
const vec3 GREEN=vec3(.14,1.10,.46),BLUE=vec3(.10,.42,1.25),PALE=vec3(.80,1.25,1.15);
void main(){
  float age=vB.x,left=vB.y,hit=vB.z,gone=vB.w;vec4 o;
  float fresh=1.-smoothstep(.0,.22,age),weak=left<.9&&gone<=0.?.40+.60*step(.35,fract(time*11.)*(.6+left)):1.,out_=(1.-gone)*(1.-gone);
  float d=acos(clamp(dot(normalize(vP),normalize(vC.xyz+vec3(1e-4))),-1.,1.)),wave=hit<1.?exp(-pow((d-hit*5.5)*2.6,2.))*exp(-hit*3.5)*1.6+exp(-d*d*3.)*exp(-hit*8.)*2.:0.;
  float near=smoothstep(1.2,4.5,vFar);
  if(vL.z>1.5){                                                                 // curtain: sharp and green at its foot, blue and torn into rays above
    float a=vL.x,h=vL.y;vec2 r1=texture2D(boil,vec2(a*4.,time*.16+h*.05)).rg,r2=texture2D(boil,vec2(a*9.+.3,-time*.23+h*.08)).rg;
    float ray=r1.g*.65+r2.g*.55,top=smoothstep(.0,.10,h)*(1.-smoothstep(.15+.75*ray,.30+.85*ray,h));
    o.rgb=mix(GREEN,BLUE,smoothstep(.15,.95,h))*(.35+1.9*ray*ray)*top*1.15+PALE*exp(-h*13.)*.55*ray;o.rgb*=1.+fresh*.3+wave;
  }else{
    float u=vL.x,v=vL.y,seed=vL.w,pole=abs(v-.5)*2.,dir=seed>.5?1.:-1.;
    float run=pow(.5+.5*sin(v*11.-time*(8.+5.*seed)*dir+seed*40.),5.),front=exp(-pow((v-age*3.6)*5.,2.))*step(age,.45);
    vec3 c=mix(BLUE,GREEN,smoothstep(.20,.85,pole));float on=(.34+.95*run)*(.65+.5*seed)*mix(1.,.55,vL.z)+fresh*.10+front*.7+wave*1.8;on*=mix(.40,1.,smoothstep(-1.7,.3,vP.z));                                   // the lines before the kart lie over the road its driver has to see
    o.rgb=(c*(exp(-u*u*5.)*.60)+mix(c,PALE,.45)*exp(-u*u*17.)*.90)*on*(1.-smoothstep(.86,1.,abs(u)))*smoothstep(0.,.10,v)*smoothstep(1.,.90,v);
    o.rgb=mix(o.rgb,PALE*dot(o.rgb,vec3(.5)),clamp(wave*.35+vC.w*wave*.4,0.,.8));
  }
  o.rgb*=weak*out_*near;o.a=min(.42,dot(o.rgb,vec3(.22)));${END}`,
}
// In the beam of kitfx.js. u across, s: metres from the one who gains, len: the whole length, slack: 1 when it has been let go
export const ROPE = `
// slack below 0: the one it holds is sliding, and it frays strand by strand until it snaps (RULES.tow.cut)
vec4 rope(float u,float s,float len,float slack,float age,float on,float home){
  float fray=max(0.,-slack);slack=max(0.,slack);
  float end=min(s,len-s),pin=.10+.90*smoothstep(0.,2.4,end);u/=pin;                                    // it is drawn together to a point where it takes hold
  float foot=exp(-max(end,0.)*1.1),w=.40*(1.-.45*foot)*(1.+.5*slack+.75*fray);vec3 c=vec3(0.);float turn=s*1.5-time*8.,hot=0.;
  float n=(texture2D(boil,vec2(u*.22,s*.10-time*1.3)).r-.5)*(.55+1.1*fray),m=texture2D(boil,vec2(u*.5+.3,s*.31+time*2.1)).g;
  for(int i=0;i<3;i++){
    float a=turn+float(i)*2.0944,x=u-sin(a)*w-n*.20,z=cos(a);
    vec3 k=home>.5?(i==0?vec3(.10,.46,1.35):vec3(2.1,.95,.17)):(i==0?vec3(.55,.95,1.5):vec3(.09,.42,1.45));                                              // sulphur glows amber in Io's torus, the current itself blue
    float f=texture2D(boil,vec2(x*1.9+float(i)*.31,s*.13-time*1.7)).g,g=smoothstep(.25,.80,f);        // threads of current, side by side in every strand
    float torn=1.-smoothstep(.08,.20,fray*(1.25-.32*float(i))-texture2D(boil,vec2(s*.21+float(i)*.37,time*.9)).r*.85);       // one strand after the other has gaps
    c+=k*(exp(-x*x*70.)*2.5*(.55+1.0*g)+exp(-x*x*24.)*(.30+.55*g))*(.55+.45*z)*torn;hot+=exp(-x*x*620.)*(.6+.4*z)*torn*(1.+2.2*fray);
    float y=u-sin(a*1.7+float(i)+sin(s*.9)*1.3)*w*1.45-n*.5;c+=k.bgr*vec3(.5,.8,1.)*exp(-y*y*1500.)*.9*(.4+.6*g);      // and hairs that stray from it, seen from near
  }
  c+=vec3(1.05,1.05,1.)*hot*.85+vec3(.07,.26,.72)*exp(-u*u*4.2)*(.10+.3*m);                                      // a haze of it around the three
  float q=fract(s*.115+time*2.3),knot=exp(-pow((q-.5)*(7.),2.)*4.)*exp(-u*u*15.);c+=vec3(3.2,1.55,.36)*knot*1.8;          // knots of light, toward the one who gains
  c+=vec3(1.9,1.0,.30)*foot*exp(-u*u*3.)*(.7+.6*m)+vec3(.8,1.1,1.8)*exp(-age*7.)*exp(-u*u*3.);
  float top=max(c.r,max(c.g,c.b));c*=(1.-exp(-top*1.05))/max(top,.001)*1.35;                              // bright, but it keeps its colours: a rope, no laser
  c*=(1.-smoothstep(.80,1.,abs(u)))*smoothstep(0.,.12,end)*on*(1.-.6*slack);return vec4(c,min(.88,dot(c,vec3(.46))));
}
`
// One of three strands. iA: the kart, its heading. iB: s since it was lit, power, which strand, seed. iC: half the way between the bells, their height, how far back, slope of the road
export const ARCH = {
  vertexShader: `${IN}varying vec2 vQ;varying float vA,vOn,vEnd,vGap,vFar,vS;
// v runs from the left bell over the top to the right one. torn: how far it has opened there
vec3 at(float v){
  float a=iB.x,up=smoothstep(0.,.20,a)*(1.+.10*sin(min(a*16.,3.1416))),torn=smoothstep(.55,1.15,a),n=iB.z*2.0944,q=v*3.14159,s=sin(q);
  float e=abs(v-.5),free=1.-smoothstep(0.,.42,max(0.,e-.30*torn)),R=mix(.10,.30*free+.08,torn),b=v*4.+n+a*3.;
  vec3 p=vec3(-cos(q)*(iC.x+1.35*pow(s,.75)),iC.y+3.05*pow(s,.85)*up-.55*torn*free,iC.z+.15-2.9*pow(s,.8)*up);             // like the letter omega: narrow at the feet in the engines, wide above, and it leans forward over the driver
  p.z+=torn*free*free*4.2;p.x+=sign(p.x)*torn*free*free*1.1;                                                // the loose ends fly back and apart
  return p+vec3(cos(b)*R,sin(b)*R*.8,sin(b*1.3)*R);
}
void main(){
  float v=position.y,c=cos(iA.w),s=sin(iA.w);mat3 M=mat3(c,0.,s,0.,1.,0.,-s,0.,c);vec3 p=at(v),q=at(v+.015);p.y-=p.z*iC.w;q.y-=q.z*iC.w;
  vec3 a=(viewMatrix*vec4(iA.xyz+M*p,1.)).xyz,b=(viewMatrix*vec4(iA.xyz+M*q,1.)).xyz,t=cross(b-a,a);float l=length(t);
  vA=iB.x;vOn=iB.y;vS=iB.z*.37+iB.w;vFar=length(a);vEnd=abs(v-.5);vGap=.30*smoothstep(.55,1.15,iB.x)+.24*smoothstep(1.1,1.6,iB.x);vQ=vec2(position.x,v);vC=iC;vD=iD;
  vec4 mvPosition=vec4(a+(l>1e-5?t/l:vec3(0.))*position.x*.26,1.);gl_Position=projectionMatrix*mvPosition;
  #include <fog_vertex>
}`,
  fragmentShader: `
uniform sampler2D boil;uniform float time;varying vec2 vQ;varying float vA,vOn,vEnd,vGap,vFar,vS;varying vec4 vC,vD;
#include <fog_pars_fragment>
void main(){
  float u=vQ.x,v=vQ.y,open=smoothstep(vGap-.02,vGap+.10,vEnd);if(vGap<.001)open=1.;
  float n=texture2D(boil,vec2(v*1.7+vS,time*.45)).r-.5,g=texture2D(boil,vec2(v*3.1-vS,vEnd*2.-time*1.6)).g,x=u+n*.35,w=mix(.35,1.,open);
  float core=exp(-x*x*46./(w*w)),body=exp(-x*x*9./(w*w)),run=.55+.9*smoothstep(.35,.8,g);                      // matter runs up along it from both feet
  vec3 c=vec3(1.15,.36,.035)*body*.75+vec3(2.2,1.25,.32)*exp(-x*x*22./(w*w))*run+vec3(2.6,2.4,1.9)*core*run*.8;
  c*=1.+1.6*exp(-vA*9.);vec4 o=vec4(c,min(.80,body*.75))*open*(1.-smoothstep(.75,1.,abs(u)))*vOn*smoothstep(1.4,4.2,vFar);${END}`,
}
