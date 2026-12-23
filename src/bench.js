// The workbench: small machined objects, drawn with light instead of icons. One hidden WebGL canvas of its own ray-marches them,
// and the visible 2D canvases take a copy. Nothing here touches the renderer of the race.
//   draw(canvas,'slot',{layer,hot})                               one layer of the power-up slot, see SLOT
//   draw(canvas,'item',{kind,time})                               one power-up alone, for the help; with plate:1 and heat, the warning plate
//   warm(), ready(name)                                           compile in the background, so that no race waits for it
//   add(name,source)                                              another picture that shares the light and the helpers
const VERT = '#version 300 es\nin vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'
// Studio light for every object: a big soft box up on the left, a strip on the right, a dark horizon. That is what makes steel look like steel
const COMMON = `#version 300 es
precision highp float;
uniform vec2 size,mid;uniform float zoom,time;out vec4 ink;
#define PI 3.14159265
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float hash2(vec2 p){return fract(sin(dot(p,vec2(41.31,289.17)))*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash2(i),hash2(i+vec2(1,0)),f.x),mix(hash2(i+vec2(0,1)),hash2(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){return .5*noise(p)+.27*noise(p*2.1+7.)+.15*noise(p*4.3+3.)+.08*noise(p*8.7);}
float smin(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
float smax(float a,float b,float k){return -smin(-a,-b,k);}
float capsule(vec3 p,vec3 a,vec3 b,float r){vec3 q=p-a,d=b-a;return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.))-r;}
float box(vec3 p,vec3 b,float r){vec3 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-r;}
float cyl(vec3 p,float h,float r,float e){vec2 d=vec2(length(p.xz)-r,abs(p.y)-h)+e;return min(max(d.x,d.y),0.)+length(max(d,0.))-e;}
float torus(vec3 p,float R,float r){return length(vec2(length(p.xz)-R,p.y))-r;}
vec3 env(vec3 r,float rough){
  float h=r.y,e=.03+rough*.5;
  vec3 c=mix(vec3(.045,.05,.065),vec3(.17,.20,.25),smoothstep(-.7,.05,h));
  c=mix(c,vec3(.50,.58,.70),smoothstep(-.05-e,.85+e,h));
  c*=1.-.62*(1.-rough)*exp(-pow((h-.02)/(.07+rough*.2),2.));
  vec2 q=vec2(r.x+.46,r.y-.52);
  float soft=smoothstep(.30+e,.30-e,abs(q.x))*smoothstep(.24+e,.24-e,abs(q.y))*step(-.35,r.z);
  c+=soft*vec3(1.75,1.72,1.62)*(1.-.45*rough);
  float strip=smoothstep(.055+e*.7,.055-e*.7,abs(r.x-.72))*smoothstep(-.75,-.2,h)*smoothstep(.95,.6,h);
  c+=strip*vec3(1.0,1.05,1.2)*(1.-.4*rough);
  c+=smoothstep(.35,.95,-h)*vec3(.20,.13,.07);                       // the warm floor of the road
  return c;
}
vec3 shade(vec3 p,vec3 n,vec3 v,vec3 tint,float metal,float rough,float ao){
  vec3 r=reflect(v,n);float f=pow(clamp(1.+dot(v,n),0.,1.),5.);
  vec3 refl=env(r,rough),light=normalize(vec3(-.5,.75,.6));
  float d=max(0.,dot(n,light));
  vec3 body=tint*(.10+.16*(.5+.5*n.y)+.95*d)*ao;
  return mix(body+refl*(.045+.5*f)*(1.-rough*.6)*ao,refl*mix(tint,vec3(1.),f*.7)*mix(.45,1.,ao),metal);
}
vec3 tone(vec3 c){c=max(c,0.);c=c/(1.+c*.28);return pow(c*1.02,vec3(1./1.95));}
`
// ---- the seven power-ups. Each lives in a ball of radius .97 around the origin
const ITEMS = `
// The seven power-ups for the slot, out of space. Each lives in a ball of radius .97 around the origin. The same names as before, the same way to use them:
//   float item(vec3 p,int k)   distance to the solid parts; sets mat, adds light to glow          vec4 seen(vec3 o,vec3 v,int k)   colour and cover along one ray
// mat: 11 rock that burns, 12 broken road, 13 a small planet, 14 nothing at all, 15 the bell of an engine, 16 a cloud, 17 red-hot rim
float mat;vec3 glow;
float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);float a=dot(i,vec3(1.,57.,113.));
  #define h1(x) fract(sin(x)*43758.5453)
  return mix(mix(mix(h1(a),h1(a+1.),f.x),mix(h1(a+57.),h1(a+58.),f.x),f.y),mix(mix(h1(a+113.),h1(a+114.),f.x),mix(h1(a+170.),h1(a+171.),f.x),f.y),f.z);}
float line_(float d,float w){return exp(-d*d/(w*w));}
// 1 Meteor: it comes toward us, down to the left, and burns up the other way
const vec3 FALL=vec3(-.60,-.55,.58);
vec3 rolled(vec3 p){p-=FALL*.36;p.xy=rot(.5)*p.xy;p.yz=rot(time*3.49066)*p.yz;return p;}
float meteor(vec3 p){
  vec3 q=rolled(p);float r=length(q);vec3 n=q/max(r,.001);
  float d=r-.355-.085*(n3(n*2.3+4.)-.5)-.030*(n3(n*6.5)-.5);
  for(int i=0;i<5;i++){float f=float(i);vec3 c=normalize(vec3(sin(f*2.4+.4),cos(f*1.7),sin(f*3.9+1.)));float a=length(n-c)-.34-.05*sin(f*5.);d=max(d,-(length(n-c)-.30)*.12+(r-.355)-.0);d+=.030*smoothstep(.34,.10,length(n-c));}
  mat=11.;
  vec3 w=p-FALL*.36;float back=-dot(w,normalize(FALL)),side=length(w+normalize(FALL)*back);                      // the fire it drags along, all round it and far behind
  float u=clamp(back/1.80,-.3,1.),ta=atan(w.z,dot(w,vec3(.68,-.74,0.))),tongue=.5+.5*cos(ta*2.+3.*n3(vec3(back*2.2-time*2.6,1.,2.))),wide=.47*(1.-(.78+.22*tongue)*max(u,0.))*smoothstep(-.42,-.05,back);
  float t=n3(vec3(w.xy*5.+FALL.xy*time*5.,w.z*5.+time*4.))*.6+n3(w*11.+vec3(time*7.))*.4,k=smoothstep(1.15,.35,side/max(wide,.03)+t*.75-.25)*smoothstep(1.,.62,u+.20*tongue*u)*step(-.35,back);
  glow+=mix(vec3(1.5,.27,.022),vec3(2.2,1.10,.30),clamp(k*1.4-u*1.0,0.,1.))*k*1.55;
  glow+=vec3(1.5,.45,.08)*exp(-max(0.,r-.40)*11.)*.05;
  return d*.8;
}
// 2 Geyser: plates of the road that stand up round a hole, and a column out of it
float geyser(vec3 p){
  p.y+=.50;p.yz=rot(.40)*p.yz;float r=length(p.xz),a=atan(p.z,p.x),k=PI*2./7.,id=floor(a/k+.5);a-=id*k;
  float h=fract(sin(id*12.9)*43758.5);vec3 q=vec3(r*cos(a)-.42,p.y,r*sin(a));q.xy=rot(-.42-.45*h)*q.xy;                                // seven of them, each tilted in its own way
  float slab=box(q,vec3(.23,.048,.165-.05*q.x),.012)-.008*n3(q*20.);
  float base=max(r-.60,abs(p.y+.085)-.035);
  mat=12.;float d=slab;if(base<d){d=base;mat=r<.40?5.:12.;}
  glow+=vec3(1.5,.42,.05)*exp(-max(0.,r-.16)*11.)*exp(-abs(p.y)*9.)*.18;
  return d*.62;
}
// 3 Magnetosphere: a planet and its field, pressed flat by the wind of the sun on the left, drawn out into a tail on the right. Few lines, thick, with air between them
float who;                                                                                 // which strand, or how far from the pole: the colour of what gives light by itself
float magneto(vec3 p){
  p.xz=rot(.38*sin(time*2.61799+1.))*p.xz;p.xy=rot(.15)*p.xy;p/=1.+.045*sin(time*2.61799);             // it breathes
  float bow=length(vec2((p.x+.95-.80*dot(p.yz,p.yz))*.75,p.z))-.024*smoothstep(.62,.30,abs(p.y))+step(.62,abs(p.y))*.3;
  p.x+=.24;float ball=length(p)-.200;vec3 q=p;q.x*=mix(1.36,.655,smoothstep(-.10,.30,q.x));q.y*=.60;
  float r=length(q)+1e-4,s=max(.03,1.-q.y*q.y/(r*r)),L=r/s,f=atan(q.z,q.x),w=abs(sin(f*2.))*.5*r*sqrt(s),l=min(abs(L-.76),abs(L-.43)*1.15)*s*1.15;
  float line=length(vec2(l,w))-.030*smoothstep(.10,.24,length(p)-.10);line=max(line,.215-length(p));
  mat=13.;float d=ball;if(line<d){d=line;mat=18.;who=clamp(abs(p.y)/(length(p)+.01),0.,1.);}if(bow<d){d=bow;mat=18.;who=-1.;}
  glow+=vec3(.10,.45,1.3)*exp(-max(line,0.)*26.)*.030;return d*.55;
}
// 4 Flux tube: a rope of three strands, taut and twisted, that comes apart at both feet as the lines of a field do
float flux(vec3 p){
  p.xy=rot(-.76)*p.xy;float y=p.y,h=abs(y),fray=smoothstep(.46,.93,h),R=.135+.21*fray*fray,t=y*(6.6-1.4*fray)+time*3.49066,d=9.;
  for(int i=0;i<3;i++){float b=t+float(i)*2.0944,l=length(vec3(p.xz-R*vec2(cos(b),sin(b)),max(0.,h-.92)))-(.050-.030*fray);if(l<d){d=l;who=float(i);}}
  mat=19.;glow+=(who<.5?vec3(1.5,.62,.10):vec3(.10,.42,1.4))*exp(-max(d,0.)*13.)*.075;return d*.55;
}
// 5 Black hole: a ball of nothing. The disc and its bent image are drawn in seen(), from the ray itself
float hole_(vec3 p){mat=14.;return length(p)-.265;}
// 6 Solar flare: one loop of fire on the edge of the sun, closed at the top. It breathes and sways. It only tears once it is used (ARCH in kitplasma.js)
const vec3 SUN=vec3(0.,-1.56,0.);const float SR=1.03;
float flare_(vec3 p){
  float up=.94+.07*sin(time*2.99199+1.);
  float d=length(p-SUN)-SR-.012*n3(p*9.+time*.4);mat=15.;
  vec3 q=p-vec3(0.,-.66,0.);q.xz=rot(.35*sin(time*2.99199))*q.xz;q.y/=up;float a=atan(q.x/.54,q.y/1.24),l=9.;
  for(int i=0;i<3;i++){float b=a*.55+.5*sin(time*2.99199)+float(i)*2.0944;vec2 k=.070*vec2(cos(b),sin(b));
    float g=(length(vec2(q.x/.54,q.y/1.24))-1.)*mix(.54,1.05,smoothstep(.75,.15,abs(a)))-k.x;l=min(l,length(vec2(g,q.z-k.y))-(.046-.010*float(i))*(.75+.5*n3(vec3(a*5.,time*2.5,float(i)*7.))));}
  if(q.y<-.02)l=9.;
  if(l<d){d=l;mat=20.;}
  glow+=vec3(1.5,.42,.05)*exp(-max(l,0.)*13.)*.055+vec3(1.5,.50,.07)*exp(-max(0.,length(p-SUN)-SR)*12.)*.06;return d*.6;
}
// 7 Great Red Storm: the spot itself, turning slowly, two arms of cloud torn out of its edge, and the bolt under it
vec2 bolt(float i){return i<.5?vec2(.02,.16):i<1.5?vec2(-.11,-.10):i<2.5?vec2(.09,-.20):i<3.5?vec2(-.07,-.48):i<4.5?vec2(.07,-.56):vec2(-.03,-.93);}
vec2 whirl(vec2 p){float r=length(p),a=atan(p.y,p.x);float s=r*27.-a*2.-time*2.61799,n=n3(vec3(p*6.,1.5));return vec2(.5+.5*sin(s+(n-.5)*2.6),n);}
float cloud_(vec3 p){
  p.y-=.33;p.yz=rot(-.72)*p.yz;p.xy=rot(.12)*p.xy;p.xz/=vec2(1.12,.90);float r=length(p.xz),a=atan(p.z,p.x);
  float arm=pow(.5+.5*cos(2.*a+r*7.5-time*2.61799),2.6),edge=.55+.33*arm;                       // where the arms are it reaches far out, between them one sees through
  vec2 w=whirl(p.xz);float h=.070*sqrt(max(0.,1.-pow(r/edge,2.)))+.026*w.x*smoothstep(edge,.3,r)+.010*w.y;
  float eye=.10*exp(-r*r*40.);mat=16.;return max(abs(p.y+eye*.6)-h,r-edge)*.42;
}
float storm(vec3 p){
  float d=cloud_(p),t=9.;
  for(int i=0;i<5;i++)t=min(t,capsule(p,vec3(bolt(float(i)),.02),vec3(bolt(float(i)+1.),.02),.034-.0045*float(i)));
  if(t<d){d=t;mat=21.;}glow+=vec3(.20,.62,1.35)*exp(-max(t,0.)*17.)*.075*(.6+.4*step(.35,fract(time*.83333)));
  return d;
}
float item(vec3 p,int k){
  if(k==1)return meteor(p);if(k==2)return geyser(p);if(k==3)return magneto(p);if(k==4)return flux(p);
  if(k==5)return hole_(p);if(k==6)return flare_(p);if(k==7)return storm(p);return 9.;
}
vec3 itemNormal(vec3 p,int k){vec3 g=glow;float m=mat;vec2 e=vec2(.0022,-.0022);
  vec3 n=e.xyy*item(p+e.xyy,k)+e.yyx*item(p+e.yyx,k)+e.yxy*item(p+e.yxy,k)+e.xxx*item(p+e.xxx,k);glow=g;mat=m;return normalize(n);}
// Gas in the disc of the black hole, at l (in radii of the hole) and angle a. co: 1 where it comes toward us
vec4 gas(float l,float a,float co){
  float lg=log(l),s=.5+.5*sin(lg*15.+a*2.+time*3.2),n=n3(vec3(cos(a+lg*2.+time*.9)*4.,sin(a+lg*2.+time*.9)*4.,lg*11.)),band=smoothstep(1.45,1.80,l)*(1.-smoothstep(2.5,3.5,l)),d=clamp(.25+.55*s*n+.55*n,0.,1.)*band,hot=clamp(1.25-(l-1.6)*.62+(n-.5)*.6,0.,1.);
  return vec4(mix(mix(vec3(.75,.12,.012),vec3(1.7,.62,.08),smoothstep(0.,.5,hot)),vec3(2.3,1.95,1.4),smoothstep(.45,1.,hot))*(.35+1.2*d)*pow(1.+.5*co,2.),1.)*min(1.,d*1.9);
}
vec4 abyss(vec2 p){
  p=rot(.22)*p;float r0=.265,b=1.60,t=.30,px=.03;vec2 q=p/r0;float r=length(q);vec4 o=vec4(0.);
  if(q.y>0.){float tt=t*t,w=b*b-q.y*q.y-q.x*q.x*tt,L=(-w+sqrt(w*w+4.*tt*q.x*q.x*b*b))/(2.*tt),l=sqrt(max(L,0.));if(l>1.3)o=gas(l,atan(q.y/sqrt(l*l*tt+b*b)*l,q.x),-q.x/l);}
  float dark=1.-smoothstep(1.02-px,1.02+px,r);o*=1.-dark;o.a=max(o.a,dark);
  float ring=exp(-pow((r-1.14)/.075,2.));o.rgb+=vec3(2.2,1.75,1.1)*ring*(1.1-.5*q.x/max(r,.1));o.a=max(o.a,ring*.9);
  o.rgb+=vec3(1.5,.60,.14)*exp(-pow((r-1.40)/.14,2.))*smoothstep(.1,-.6,q.y)*.55;
  if(q.y<=0.){float l=length(vec2(q.x,q.y/t));if(l>1.3){vec4 g=gas(l,atan(q.y/t,q.x),-q.x/l);o=o*(1.-g.a)+g;}}
  o.rgb+=vec3(1.2,.45,.10)*exp(-max(0.,r-1.)*1.3)*.20*(1.-dark);return o;
}
// Colour and cover of a power-up along one ray
vec4 seen(vec3 o,vec3 v,int k){
  vec2 f=o.xy+v.xy*(-o.z/v.z);
  if(k==5){vec4 h=abyss(f);return vec4(h.rgb,clamp(max(h.a,dot(h.rgb,vec3(.3))),0.,1.));}
  glow=vec3(0.);vec3 light=vec3(0.);bool hit=false;
  float b=dot(o,v),c=dot(o,o)-.95,h=b*b-c;if(h<0.)return vec4(0.);
  h=sqrt(h);float t=-b-h,end=-b+h;vec3 p;
  for(int i=0;i<96;i++){
    p=o+v*t;glow=vec3(0.);float d=item(p,k),st=clamp(d,.005,k==4||k==6?.026:.030);
    light+=glow*st*(k==1?5.5:k==6?9.:k==4?10.:k==3?12.:24.);
    if(d<.0014){hit=true;break;}
    t+=st;if(t>end)break;
  }
  vec3 col=vec3(0.);
  if(hit){
    float m=mat;vec3 n=itemNormal(p,k);float ao=clamp(.35+.65*(item(p+n*.09,k)/.09),0.,1.)*.6+.4;
    if(m>17.5){                                                     // gas that shines by itself: full in the middle, deeper in colour at the edge, so that it is round
      float e=clamp(dot(n,-v),0.,1.),y=e*e;vec3 c=vec3(1.),w=vec3(2.1,2.1,1.9);
      if(m<18.5){c=who<-.5?vec3(.42,.80,1.5):mix(vec3(.10,.46,1.75),vec3(.10,1.45,.62),smoothstep(.52,.90,who));w=c+vec3(.75,.95,.95);y*=.55+.45*sin(p.y*12.-time*5.23599);}
      else if(m<19.5){vec3 q=p;q.xy=rot(-.76)*q.xy;float k=.60+.40*sin(q.y*9.-time*6.98132);c=who<.5?vec3(1.75,.50,.03):who<1.5?vec3(.03,.22,1.5):vec3(.05,.42,1.9);w=who<.5?vec3(2.9,2.0,.9):vec3(1.5,2.3,3.0);y=pow(e,5.)*(.35+.85*k);c*=.55+.7*k;}
      else if(m<20.5){float g=n3(p*13.-vec3(0.,time*3.,0.));c=vec3(1.75,.44,.03)*(.55+.7*g);w=vec3(2.7,1.75,.62);y*=.35+g;}
      col=mix(c,w,clamp(y,0.,1.));}
    else if(m>10.5&&m<11.5){                                              // rock: grey-brown crust, and in the cracks and at the front it glows
      vec3 q=rolled(p);float a=n3(q*9.),g=n3(q*21.),crack=smoothstep(.045,.0,abs(n3(q*4.6+7.)-.5)),front=clamp(dot(n,normalize(FALL))*.9+.15,0.,1.);
      col=shade(p,n,v,mix(vec3(.075,.060,.055),vec3(.27,.215,.18),a*.6+g*.4),0.,.9,ao);
      col=mix(col,mix(vec3(1.7,.28,.02),vec3(2.7,1.5,.45),clamp(crack*front*1.4,0.,1.)),clamp(crack*(.15+1.2*front),0.,1.));col+=vec3(1.7,.46,.06)*pow(front,3.)*(.20+.6*a);col+=vec3(1.5,.42,.06)*pow(1.+dot(n,v),2.6)*.75;}
    else if(m<12.5&&m>11.5){col=shade(p,n,v,vec3(.27,.225,.20)*(.55+.9*n3(p*19.)),0.,.8,ao);col+=vec3(1.7,.46,.055)*exp(-length(vec2(length(p.xz)*.8,p.y+.52))*4.2)*1.5*max(0.,.35+.65*dot(n,normalize(vec3(-p.x,-.1,-p.z))));}
    else if(m<13.5&&m>12.5){vec3 q=p;q.xy=rot(.15)*q.xy;float y=q.y/.200,a=n3(vec3(q.xz*6.,y*3.)),band=.5+.5*sin(y*11.+a*2.2);col=shade(p,n,v,mix(vec3(.62,.30,.13),vec3(.94,.80,.58),band),0.,.55,ao)*1.15;col+=vec3(.10,.9,.38)*smoothstep(.62,1.,abs(y))*.8;}
    else if(m>16.5)col=vec3(2.9,2.0,.95);
    else if(m>15.5){vec3 q=p;q.y-=.33;q.yz=rot(-.72)*q.yz;q.xy=rot(.12)*q.xy;q.xz/=vec2(1.12,.90);float r=length(q.xz);vec2 w=whirl(q.xz);
      vec3 c=mix(vec3(.92,.36,.10),vec3(.34,.030,.008),smoothstep(.30,.70,w.x));c=mix(c,mix(vec3(1.,.70,.40),vec3(.62,.24,.09),w.x),smoothstep(.40,.60,r));c=mix(c,vec3(.50,.018,.004)*(.7+.6*w.x),1.-smoothstep(.12,.34,r));
      col=c*(.40+1.35*max(0.,dot(n,normalize(vec3(-.5,.75,.6)))))*(.60+.75*w.y)*ao+c*vec3(.7,1.1,1.8)*exp(-length(p.xz)*4.)*.6;}          // cloud: it has no shine

    else if(m>14.5){vec3 q=normalize(p-SUN);q.xz=rot(time*.35)*q.xz;float a=n3(q*5.+time*.3)*.5+n3(q*13.+time*.4)*.5,b=n3(q*31.-time*.5),e=clamp(dot(n,-v),0.,1.),w=clamp(a*.75+b*.45-.10,0.,1.);   // the skin of the sun: it boils, and it is darker towards the edge
      col=mix(vec3(1.25,.20,.012),mix(vec3(2.0,.70,.07),vec3(2.7,1.75,.62),smoothstep(.45,.85,w)),smoothstep(.12,.50,w))*(.45+.75*e);
      float spot=smoothstep(.36,.22,length(q-normalize(vec3(.35,.25,.9))))+smoothstep(.20,.12,length(q-normalize(vec3(-.8,.1,.5))));col*=1.-.72*spot*smoothstep(.2,.6,a+.2);col+=vec3(2.,.65,.10)*pow(1.-e,3.)*.8;}
    else if(m>4.5&&m<5.5)col=vec3(2.6,1.0,.20);
    else col=shade(p,n,v,vec3(.50,.53,.58),.85,.30,ao);
  }
  if(k==2){float y=f.y+.44;                                          // the column: white-hot where it leaves, then fire, then smoke that rolls over at the top
    if(y>0.){float w=.080+.060*y+.34*pow(max(0.,y-.42),1.25),n=fbm(vec2(f.x*5.5/(.55+y*.6),y*3.0-time*2.7)),g=fbm(vec2(f.x*9.+3.,y*6.-time*4.2)),e=smoothstep(1.05,.25,abs(f.x+.03*sin(y*8.-time*5.))/w+(g-.5)*.8)*smoothstep(1.40,1.05,y+.10*n);
      float dens=clamp(e*(1.3-.35*y),0.,1.),q=clamp(y*1.05+(n-.5)*1.15,0.,1.);vec3 s=mix(vec3(.10,.082,.080),vec3(.62,.50,.40),clamp(.35+(g-.35)*1.6-(f.x/w)*.35,0.,1.));
      vec3 G=mix(vec3(2.8,2.0,1.0),mix(vec3(2.0,.62,.06),s,smoothstep(.50,.78,q)),smoothstep(.10,.38,q));
      col=mix(col,G,dens*.96);light+=vec3(1.5,.50,.08)*exp(-abs(f.x)*7.)*exp(-y*4.)*.45;return vec4(col+light,clamp(max(hit?1.:0.,dens*.96)+dot(light,vec3(.3)),0.,1.));}}
  return vec4(col+light,clamp((hit?1.:0.)+dot(light,vec3(.4)),0.,1.));
}
`
export const LOOPS = [0, 1.8, 1.6, 2.4, 1.8, 1.848, 2.1, 2.4]
// The frame: an octagon of turned steel with a porthole, four bolts, and a tongue below for the name.
// Layers: 0 the frame and the dark behind the hole, 1 the glass, 2 the lamps in the rim, all lit, 3 the flash when something is ready. 2 and 3 are light, to be added
const SLOT =
  COMMON +
  `
uniform int layer;uniform float hot;
float octagon(vec2 p,float h,float c){p=abs(p);return max(max(p.x,p.y)-h,(p.x+p.y-2.*h+c)*.7071);}
float relief(vec2 p){                                                // height of the metal at p
  float o=octagon(p,1.0,.38),r=length(p);
  float z=.20*smoothstep(.0,-.075,o);
  z+=.055*smoothstep(.905,.875,r)*smoothstep(.70,.73,r);             // raised ring round the porthole
  z-=.20*smoothstep(.755,.70,r);
  z-=.028*smoothstep(.014,.004,abs(o+.115))*step(.93,r);             // a milled groove along the edge
  vec2 b=abs(p)-vec2(.725,.725);float s=length(b);
  z+=.035*smoothstep(.088,.070,s);z-=.045*smoothstep(.046,.036,max(abs(b.x*.5+b.y*.866),max(abs(b.x*.5-b.y*.866),abs(b.x))));
  return z;
}
void main(){
  vec2 p=(gl_FragCoord.xy-size*.5)/zoom+mid;float px=1.2/zoom,r=length(p);
  float o=octagon(p,1.0,.38),edge=o;
  float a=fract(atan(p.x,p.y)/(2.*PI)+1.),band=smoothstep(.0,px*1.5,.022-abs(r-.722)),cell=smoothstep(.02,.10,.5-abs(fract(a*36.)-.5));
  vec3 lamp=mix(vec3(.25,.80,1.05),vec3(1.2,.55,.12),hot);
  if(layer==2){vec3 c=tone(lamp*1.9)*cell*band+tone(lamp*.5)*.35*exp(-abs(r-.722)*20.)*smoothstep(px,-px,edge);ink=vec4(c,max(c.r,max(c.g,c.b)));return;}
  if(layer==3){vec3 c=(vec3(1.,.93,.78)*(cell*band+.42*smoothstep(.702,.60,r))+vec3(1.,.70,.32)*.55*exp(-abs(r-.722)*7.))*smoothstep(px,-px,edge);ink=vec4(min(c,1.),max(c.r,max(c.g,c.b)));return;}
  if(layer==1){
    if(r>.71){ink=vec4(0.);return;}
    float dark=.72*smoothstep(.55,.702,r),arc=smoothstep(.055,.0,abs(r-.60-.03*p.y))*smoothstep(.15,.85,dot(normalize(p),normalize(vec2(-.55,.83))));
    float low=smoothstep(.022,.0,abs(r-.645))*smoothstep(.75,.98,dot(normalize(p),normalize(vec2(.62,-.78))));
    vec3 c=vec3(.85,.93,1.)*(arc*.42+low*.38)+vec3(.55,.68,.85)*.16*smoothstep(.0,.55,p.y-.35*p.x)*smoothstep(.70,.5,r);
    ink=vec4(c,max(dark,max(c.g,c.b)))*smoothstep(.702,.702-px*1.5,r);return;
  }
  float cover=smoothstep(px,-px,edge);
  vec3 v=normalize(vec3(p*.10,-1.));
  vec2 e=vec2(.0065,0.);
  vec3 n=normalize(vec3(relief(p-e)-relief(p+e),relief(p-e.yx)-relief(p+e.yx),2.*e.x));
  // turned on a lathe round the porthole, milled straight elsewhere: the grooves stretch every highlight across themselves
  float lathe=smoothstep(.96,.93,r);
  vec2 along=normalize(mix(vec2(1.,0.),vec2(-p.y,p.x)/max(r,.01),lathe));
  float grain=mix(noise(vec2(p.x*5.,p.y*190.)),noise(vec2(atan(p.y,p.x)*3.,r*240.)),lathe)-.5;
  vec2 across=vec2(-along.y,along.x);
  n=normalize(n+vec3(across*grain*.20,0.));
  vec3 L=normalize(vec3(-.45,.70,.62)),L2=normalize(vec3(.65,-.35,.75)),H=normalize(L-v),H2=normalize(L2-v),T=vec3(along,0.);
  T=normalize(T-n*dot(T,n));
  float s1=pow(sqrt(max(0.,1.-pow(dot(T,H),2.))),46.)*smoothstep(-.1,.5,dot(n,L)),s2=pow(sqrt(max(0.,1.-pow(dot(T,H2),2.))),70.)*smoothstep(.0,.5,dot(n,L2));
  vec3 steel=vec3(.50,.54,.60)*(.82+.36*grain),R=reflect(v,n);
  float flat_=smoothstep(.90,.995,n.z);
  vec3 col=steel*(.03+env(R,.30)*mix(1.15,.62,flat_));
  col+=vec3(1.,.96,.88)*s1*mix(.20,.62,lathe)*(.75+.5*grain)+vec3(.66,.80,1.)*s2*mix(.05,.30,lathe);
  col+=vec3(.95,.97,1.)*pow(max(0.,dot(n,normalize(L-v))),26.)*.55*(1.-flat_);     // the bevels catch the lamp
  float wear=smoothstep(.50,.72,fbm(p*3.1+4.));col*=1.-.24*wear;
  col=mix(col,vec3(dot(col,vec3(.33)))*vec3(1.05,.97,.86),.35*wear);
  col*=1.-.55*smoothstep(-.035,.0,edge);                             // the outer edge falls away
  col*=.74+.30*smoothstep(-1.4,.9,p.y);
  col*=1.-.82*smoothstep(.79,.745,r)*smoothstep(.70,.72,r);          // dirt and shadow in the seam
  col*=1.-.50*smoothstep(.045,.0,abs(r-.925))*step(o,-.02);          // where the ring sits on the plate
  col=mix(col,vec3(.022,.028,.038)*cell,band);                       // the lamps in the rim, out
  // through the porthole
  vec3 inside=mix(vec3(.030,.040,.062),vec3(.006,.008,.014),smoothstep(.0,.70,r))+vec3(.05,.075,.11)*smoothstep(.25,-.65,p.y)*.7;
  col=mix(col,inside,smoothstep(.702,.702-px*1.5,r));
  ink=vec4(tone(col),1.)*cover;
}`
// One power-up alone, or (plate 1) behind the red lens of the warning plate
export const ITEM =
  COMMON +
  ITEMS +
  `
uniform int kind,plate;uniform float heat;
float home(vec2 p){float b=max(abs(p.x)-.86,abs(p.y)-.92);return smax(b,(p.y+abs(p.x)*.52-.98)*.88,.08);}
void main(){
  vec2 p=(gl_FragCoord.xy-size*.5)/zoom+mid;vec3 ro=vec3(0.,0.,5.4);
  if(plate==0){vec4 s=seen(ro,normalize(vec3(p,0.)-ro),kind);ink=vec4(min(tone(s.rgb),vec3(1.)),s.a);return;}
  float px=1.2/zoom,o=home(p),r=length(p+vec2(0.,.10)),h=.0065;
  if(o>px){ink=vec4(0.);return;}
  #define up(q) (.20*smoothstep(0.,-.10,home(q))+.05*smoothstep(.78,.74,length(q+vec2(0.,.10)))*smoothstep(.60,.64,length(q+vec2(0.,.10))))
  vec3 n=normalize(vec3(up(p-vec2(h,0.))-up(p+vec2(h,0.)),up(p-vec2(0.,h))-up(p+vec2(0.,h)),2.*h)),v=vec3(0.,0.,-1.);
  float grain=noise(vec2(p.x*5.,p.y*150.))-.5;n=normalize(n+vec3(0.,grain*.2,0.));
  vec3 L=normalize(vec3(-.45,.70,.62));
  vec3 col=vec3(.46,.47,.50)*(.8+.4*grain)*(.05+env(reflect(v,n),.30)*mix(1.1,.6,smoothstep(.9,.995,n.z)))+vec3(1.,.95,.88)*pow(max(0.,dot(n,normalize(L-v))),24.)*.45;
  col*=1.-.55*smoothstep(-.04,0.,o);
  col+=vec3(1.5,.16,.03)*heat*exp(-max(0.,r-.60)*11.)*.32;               // the lens lights its own frame
  if(r<.62){
    vec3 back=mix(vec3(.60,.045,.012),vec3(.07,.006,.004),smoothstep(0.,.62,r))*(.35+2.1*heat);
    vec4 s=seen(ro,normalize(vec3((p+vec2(0.,.10))*1.08,0.)-ro),kind);
    s.rgb=kind==1?pow(s.rgb,vec3(.72))*1.7+vec3(.06,.05,.045):s.rgb;          // dark steel on dark red would be lost
    back=back*(1.-s.a)+s.rgb*mix(vec3(1.),vec3(1.25,.80,.70),.6);
    back*=1.-.6*smoothstep(.48,.62,r);
    back+=vec3(1.,.8,.75)*.30*smoothstep(.05,0.,abs(r-.53))*smoothstep(.2,.9,dot(normalize(p+vec2(0.,.10)),normalize(vec2(-.5,.86))));
    col=mix(col,back,smoothstep(.62,.62-px*1.5,r));
  }
  ink=vec4(tone(col),1.)*smoothstep(px,-px,o);
}`
const SOURCES = { slot: SLOT, item: ITEM },
  INTS = new Set(['kind', 'layer', 'plate', 'count'])
let gl,
  canvas,
  failed = false
const programs = {}
function start() {
  if (gl || failed) return !!gl
  canvas = document.createElement('canvas')
  canvas.width = canvas.height = 4
  gl = canvas.getContext('webgl2', {
    alpha: true,
    premultipliedAlpha: true,
    antialias: false,
    depth: false,
    powerPreference: 'high-performance',
  })
  if (!gl) {
    failed = true
    return false
  }
  canvas.addEventListener('webglcontextlost', (e) => {
    if (e.target === canvas) {
      failed = true
      gl = null
    }
  })
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
  return true
}
function program(name) {
  if (!start()) return null
  if (programs[name]) return programs[name]
  const p = gl.createProgram(),
    shader = (type, src) => {
      const s = gl.createShader(type)
      gl.shaderSource(s, src)
      gl.compileShader(s)
      gl.attachShader(p, s)
      return s
    }
  shader(gl.VERTEX_SHADER, VERT)
  const f = shader(gl.FRAGMENT_SHADER, SOURCES[name])
  gl.bindAttribLocation(p, 0, 'p')
  gl.linkProgram(p)
  return (programs[name] = { p, f, at: {} })
}
export const add = (name, source) => {
  SOURCES[name] = COMMON + source
}
// Give the memory of a large picture back, before a race
export function trim() {
  if (gl) canvas.width = canvas.height = 4
}
export function warm(...names) {
  for (const n of names.length ? names : Object.keys(SOURCES)) program(n)
}
// Is it compiled? Asking never waits
export function ready(name) {
  const q = program(name)
  if (!q) return failed
  if (q.ready) return true
  const ext = gl.getExtension('KHR_parallel_shader_compile')
  return !ext || gl.getProgramParameter(q.p, ext.COMPLETION_STATUS_KHR)
}
// Close the workshop: a phone has few contexts to spare. The next draw opens it again
export function shut() {
  gl?.getExtension('WEBGL_lose_context')?.loseContext()
  gl = canvas = null
  for (const n in programs) delete programs[n]
}
// view: zoom in pixels per unit and the point in the middle. Everything else goes to the uniform of the same name.
// into: {g,x,y,w,h,alpha} puts the picture into part of a larger sheet
export function draw(target, name, view = {}, into) {
  const q = program(name)
  if (!q) return false
  if (!q.ready) {
    if (!gl.getProgramParameter(q.p, gl.LINK_STATUS)) {
      console.error(name, gl.getShaderInfoLog(q.f) || gl.getProgramInfoLog(q.p))
      failed = true
      gl = null
      return false
    }
    q.ready = true
  }
  const w = into ? into.w : target.width,
    h = into ? into.h : target.height
  if (canvas.width < w || canvas.height < h) {
    canvas.width = Math.max(canvas.width, w)
    canvas.height = Math.max(canvas.height, h)
  }
  gl.viewport(0, 0, w, h)
  gl.useProgram(q.p)
  const at = (n) => (q.at[n] === undefined ? (q.at[n] = gl.getUniformLocation(q.p, n)) : q.at[n])
  gl.uniform2f(at('size'), w, h)
  for (const n in view) {
    const v = view[n],
      u = at(n)
    if (!u) continue
    if (INTS.has(n)) gl.uniform1i(u, v)
    else if (typeof v === 'number') gl.uniform1f(u, v)
    else if (v.length === 2) gl.uniform2f(u, v[0], v[1])
    else if (n === 'lit') gl.uniform1fv(u, v)
    else gl.uniform4fv(u, v)
  }
  gl.clearColor(0, 0, 0, 0)
  gl.clear(gl.COLOR_BUFFER_BIT)
  gl.drawArrays(gl.TRIANGLES, 0, 3)
  if (into) {
    const { g, x, y } = into
    if (into.alpha === undefined) g.clearRect(x, y, w, h)
    else g.globalAlpha = into.alpha
    g.drawImage(canvas, 0, canvas.height - h, w, h, x, y, w, h)
    g.globalAlpha = 1
    return true
  }
  const g = target.getContext('2d')
  g.clearRect(0, 0, w, h)
  g.drawImage(canvas, 0, canvas.height - h, w, h, 0, 0, w, h)
  return true
}
