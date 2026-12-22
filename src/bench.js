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
float mat;vec3 glow;
// A tungsten needle from a mass driver, the same as in the world (kitview): shares of its length from nose to tail, 1.35 times as thick here
vec3 dart(vec3 p){p.xy=rot(-.74)*p.xy;p.yz=rot(.60)*p.yz;return p;}
float slug(vec3 p){
  p=dart(p);p.xz=rot(time*1.6)*p.xz;
  const float L=1.62;float a=.5-p.y/L;vec2 q=p.xz/(L*1.35);float r=length(q),u=clamp(a/.38,0.,1.);
  float R=.0035+.0345*pow(sin(u*PI*.5),.9)-.002*clamp((a-.88)/.12,0.,1.);
  R-=.004*(smoothstep(.011,.006,abs(a-.4375))+smoothstep(.010,.005,abs(a-.706)));                 // two dark grooves
  float body=max(r-R,max(-a,a-1.));
  vec2 f=vec2(max(abs(q.x),abs(q.y)),min(abs(q.x),abs(q.y)));         // two sets of four shoes that ran in the rails
  float shoe=max(max(f.y-.019,f.x-.057),abs(abs(a-.5725)-.065)-.0385+max(0.,f.x-.034)*.55);
  vec2 g=rot(PI*.25)*q;g=vec2(max(abs(g.x),abs(g.y)),min(abs(g.x),abs(g.y)));                    // four long fins between them
  float fin=max(max(g.y-.0068,g.x-.098),max((g.x-.036-(a-.70)*.27)*.96,a-.985-(g.x-.034)*.39));
  mat=6.;float d=body;
  if(shoe<d){d=shoe;mat=f.x>.052?2.:10.;}if(fin<d){d=fin;mat=10.;}
  float cup=max(r-.029,abs(a-1.)-.03);if(-cup>d){d=-cup;mat=3.;}
  return d*L*.80;
}
float vent(vec3 p){
  p.y+=.36;p.yz=rot(.46)*p.yz;
  float r=length(p.xz),a=atan(p.z,p.x),n=noise(p.xz*7.+3.)*.05+noise(p.xz*17.)*.018;
  float crack=1.;
  for(int i=0;i<5;i++){float t=float(i)*1.2566+.35*sin(r*9.+float(i)*2.1),w=abs(sin(a-t))*r+(cos(a-t)<0.?1.:0.);crack=min(crack,w+.02*r);}
  crack=min(crack,r-.10);
  float R=.56+.035*sin(a*7.+1.)+.02*sin(a*13.);
  float lift=.07*smoothstep(.40,.14,r);
  float slab=max(r-R,abs(p.y)-.085-n-lift);
  float gap=(.045-.05*r)-crack;
  mat=4.;
  if(gap>-.004&&p.y>-.02)mat=5.;
  return max(slab,gap-(p.y>-.03?0.:9.))*.55;
}
float field(vec3 p){
  p.xy=rot(.30)*p.xy;p*=.90;
  float ball=length(p)-.185,band=max(abs(length(p.xz)-.19)-.018,abs(p.y)-.045);
  float pole=min(cyl(p-vec3(0,.20,0),.035,.085,.012),cyl(p+vec3(0,.20,0),.035,.085,.012));
  mat=1.;float d=ball;if(band<d){d=band;mat=2.;}if(pole<d){d=pole;mat=6.;}
  // lines of force: r = L sin^2, seen as light and not as a surface
  float r=length(p)+1e-4,s=max(.02,1.-(p.y*p.y)/(r*r)),L=r/s,f=atan(p.z,p.x)+time*.55;
  float w=abs(sin(f*4.))*r*sqrt(s)*.25;
  float l=min(abs(L-.60),abs(L-.38)*1.2)*s;
  float line=exp(-pow(length(vec2(l,w))/.014,2.))*smoothstep(.21,.27,r);
  glow+=vec3(.20,.62,1.)*line*(1.05+.6*sin(time*4.4-p.y*13.));
  return d*.9;
}
float hook(vec3 p){
  p.xy=rot(.62)*p.xy;p.y-=.02;p.xz=rot(time*.8)*p.xz;
  float shank=cyl(p-vec3(0,.06,0),.20,.062,.015),collar=cyl(p-vec3(0,.27,0),.045,.115,.02),hub=cyl(p+vec3(0,.14,0),.07,.12,.03);
  float eye=length(vec2(length(p.xy-vec2(0,.385))-.072,p.z))-.026;
  float a=atan(p.z,p.x),k=PI*2./4.;a=mod(a+k*.5,k)-k*.5;
  float r=length(p.xz);vec3 q=vec3(r*cos(a),p.y,r*sin(a));
  // each arm: out and up from the hub, then a flat barbed tip
  vec2 c=q.xy-vec2(.245,-.16);
  float arc=abs(length(c)-.225);
  float arm=(c.y<.0||c.x>.1&&c.y<.12)?length(vec2(arc,q.z))-.040:9.;
  float tip=length(max(abs(rot(-.30)*(q.xy-vec2(.445,-.03)))-vec2(.018,.085),0.));tip=length(vec2(tip,max(0.,abs(q.z)-.028)))-.018;
  float barb=length(max(abs(rot(.75)*(q.xy-vec2(.405,.035)))-vec2(.014,.05),0.));barb=length(vec2(barb,max(0.,abs(q.z)-.02)))-.012;
  mat=1.;float d=smin(shank,hub,.03);
  float claw=min(arm,min(tip,barb));if(claw<d){d=claw;mat=6.;}
  if(collar<d){d=collar;mat=2.;}
  if(eye<d){d=eye;mat=1.;}
  // the cable: three twisted strands, running up and out of the porthole
  float t=p.y*26.,rope=9.;
  for(int i=0;i<3;i++){float b=t+float(i)*2.094;rope=min(rope,length(p.xz-.026*vec2(cos(b),sin(b)))-.026);}
  rope=max(rope,.43-p.y);if(rope<d){d=rope;mat=7.;}
  return d*.62;
}
float well(vec3 p){
  p.yz=rot(.82)*p.yz;p.xy=rot(.16)*p.xy;
  float r=length(p.xz),sink=-.30*exp(-r*5.5),a=atan(p.z,p.x);
  // dust on its way in: arms that wind tighter towards the middle
  float arm=.5+.499*cos(a*2.+7.5*log(r+.05)+time*3.4),grain=noise(vec2(cos(a),sin(a))*5.+vec2(18.*log(r+.06)+time*4.,r*16.));
  float dens=exp(-pow((p.y-sink)/(.030+.045*r),2.))*smoothstep(.66,.46,r)*smoothstep(.03,.10,r);
  vec3 c=mix(vec3(.75,.92,1.35),mix(vec3(1.25,.72,.26),vec3(.62,.30,.14),smoothstep(.20,.60,r)),smoothstep(.06,.27,r));
  glow+=c*dens*(.10+1.15*pow(arm,2.6))*(.35+1.1*grain)*.34;
  vec3 m=p-vec3(0,-.23,0);
  glow+=vec3(.85,.97,1.3)*exp(-length(m)*17.)*.62;
  // a few lumps of rock caught in the turn
  float d=9.;for(int i=0;i<4;i++){float f=mod(float(i),2.),R=.27+.21*f,t=-time*1.7+f*1.2+(i>1?PI:0.);
    vec3 q=p-vec3(R*cos(t),-.30*exp(-R*5.5)+.03,R*sin(t));d=min(d,length(q*vec3(1.,1.25,1.))-.032-.016*f+.008*sin(q.x*60.)*sin(q.y*70.+f));}
  mat=4.;return d*.6;
}
float burn(vec3 p){
  p.xy=rot(-.80)*p.xy;p.y-=.20;
  float r=length(p.xz),y=p.y;                                        // the bell opens downwards
  float R=.105+.155*pow(clamp((.17-y)/.36,0.,1.),.62);
  float bell=max(abs(r-R)-.016,max(y-.17,-y-.19));
  float lip=torus(p+vec3(0,.19,0),R,.021),neck=cyl(p-vec3(0,.23,0),.075,.135,.02),pipe=length(vec2(r-.155,p.y-.19))-.027;
  float rib=max(abs(r-R-.015)-.012,abs(mod(y+.02,.085)-.0425)-.007);rib=max(rib,max(y-.13,-y-.16));
  mat=8.;float d=bell;if(lip<d){d=lip;mat=8.;}if(rib<d){d=rib;mat=1.;}if(neck<d){d=neck;mat=6.;}if(pipe<d){d=pipe;mat=2.;}
  float z=-y-.12;                                                    // the flame with its shock diamonds
  if(z>0.){float w=.165*(1.-.55*z/.72)*(1.+.06*sin(time*34.9+z*30.)),k=exp(-pow(r/w,2.)*2.2)*smoothstep(.80,.25,z);
    float dia=pow(.5+.499*cos(z*34.-1.1*sin(time*6.98)),3.)*exp(-pow(r/(w*.45),2.));
    glow+=(vec3(.13,.36,1.25)*k+vec3(.9,1.1,1.35)*(dia*.8+exp(-pow(r/(w*.40),2.))*.45)*smoothstep(.62,.0,z))*.26;}
  return d*.75;
}
vec2 bolt(float i){return i<.5?vec2(.13,.66):i<1.5?vec2(-.07,.33):i<2.5?vec2(.085,.22):i<3.5?vec2(-.09,-.05):i<4.5?vec2(.045,-.13):vec2(0.,-.34);}
float storm(vec3 p){
  vec3 q=p;q.y+=.36;q.yz=rot(.46)*q.yz;
  float r=length(q.xz),a=atan(q.z,q.x);
  float slab=max(r-.56-.02*sin(a*9.),abs(q.y)-.045);
  float ring=torus(q-vec3(0,.05,0),.41,.028);
  mat=9.;float d=slab;if(ring<d){d=ring;mat=5.;}
  float seg=step(.35,fract(a*6./(2.*PI)+time*1.3));
  glow+=vec3(1.3,.42,.08)*exp(-max(0.,torus(q-vec3(0,.05,0),.41,.02))*34.)*(.10+.10*seg);
  float beat=.72+.28*step(.35,fract(time*1.3))+.5*exp(-fract(time*1.3)*9.);
  for(int i=0;i<5;i++){
    vec3 A=vec3(bolt(float(i)),0.),B=vec3(bolt(float(i)+1.),0.);
    float t=max(0.,capsule(p,A,B,.028-.003*float(i)));
    glow+=(vec3(1.2,1.3,1.4)*exp(-t*70.)*.75+vec3(.22,.45,1.2)*exp(-t*15.)*.075)*beat;}
  return d*.8;
}
float item(vec3 p,int k){
  if(k==1)return slug(p);if(k==2)return vent(p);if(k==3)return field(p);if(k==4)return hook(p);
  if(k==5)return well(p);if(k==6)return burn(p);if(k==7)return storm(p);return 9.;
}
vec3 itemNormal(vec3 p,int k){vec3 g=glow;float m=mat;vec2 e=vec2(.0018,-.0018);
  vec3 n=e.xyy*item(p+e.xyy,k)+e.yyx*item(p+e.yyx,k)+e.yxy*item(p+e.yxy,k)+e.xxx*item(p+e.xxx,k);glow=g;mat=m;return normalize(n);}
// Colour and cover of a power-up along one ray
vec4 seen(vec3 o,vec3 v,int k){
  glow=vec3(0.);vec3 light=vec3(0.);bool hit=false;
  float b=dot(o,v),c=dot(o,o)-.95,h=b*b-c;if(h<0.)return vec4(0.);
  h=sqrt(h);float t=-b-h,end=-b+h;vec3 p;
  for(int i=0;i<84;i++){
    p=o+v*t;glow=vec3(0.);float d=item(p,k),st=clamp(d,.006,.032);
    light+=glow*st*24.;
    if(d<.0012){hit=true;break;}
    t+=st;if(t>end)break;
  }
  vec3 col=vec3(0.);
  if(hit){
    float m=mat;vec3 n=itemNormal(p,k);
    float ao=clamp(.35+.65*(item(p+n*.09,k)/.09),0.,1.)*.6+.4;
    if(m<1.5)col=shade(p,n,v,vec3(.80,.84,.90),1.,.12,ao);
    else if(m<2.5)col=shade(p,n,v,vec3(1.,.56,.27),1.,.22,ao);                 // copper
    else if(m<3.5)col=vec3(2.6,1.75,.85);                                      // white-hot
    else if(m<4.5)col=shade(p,n,v,vec3(.30,.235,.19)*(.6+.8*noise(p.xz*22.)),0.,.9,ao);
    else if(m<5.5)col=vec3(2.5,.72,.10)*(1.+.25*sin(time*6.+p.x*20.));         // molten
    else if(m<6.5)col=shade(p,n,v,vec3(.50,.53,.58),.85,.30,ao);               // blackened steel
    else if(m<7.5)col=shade(p,n,v,vec3(.62,.60,.55),.7,.42,ao);                // cable
    else if(m>9.5)col=shade(p,n,v,vec3(.20,.21,.24),.7,.35,ao);                  // fins
    else if(m<8.5){float q=clamp((dot(p,normalize(vec3(-.7,-.7,0.)))+.30)*2.1,0.,1.);   // a nozzle that has been through the fire
      col=shade(p,n,v,mix(vec3(.82,.84,.90),mix(vec3(.95,.66,.32),vec3(.36,.46,.80),smoothstep(.45,.9,q)),smoothstep(.1,.5,q)),1.,.16,ao);}
    else col=shade(p,n,v,vec3(.085,.085,.095)*(.7+.6*noise(p.xz*18.)),0.,.7,ao);
    if(k==1){float a=.5-dart(p).y/1.62;if(m>5.5&&m<6.5)col*=1.3;col+=mix(vec3(1.5,.42,.06),vec3(2.4,1.7,.95),smoothstep(.93,1.,a))*smoothstep(.86,.98,a)*(m>9.5?.22:1.);}
  }
  vec2 f=o.xy+v.xy*(-o.z/v.z);
  if(k==1){vec2 q=rot(-.74)*f;q/=1.05;float y=-q.y-.62,w=.050*(1.-y*2.6);                      // a thin streak behind the tail
    if(y>-.03&&w>.0&&!hit)light+=mix(vec3(2.6,2.0,1.3),vec3(1.5,.55,.12),smoothstep(0.,.26,y))*exp(-pow(q.x/w,2.)*2.)*smoothstep(.34,.05,y);
    if(!hit)light+=vec3(1.5,.60,.14)*.30*exp(-dot(q+vec2(0.,.64),q+vec2(0.,.64))*60.);}
  if(k==2){float y=f.y+.30;                                                          // the column of gas and grit
    if(y>0.){float w=.085+.17*y,n=fbm(vec2(f.x*5./(.5+y),y*3.4-time*2.6)),e=smoothstep(1.,.15,abs(f.x+.03*sin(y*9.-time*6.))/w)*smoothstep(.98,.55,y);
      float dens=e*smoothstep(.22,.62,n+.22);vec3 g=mix(vec3(1.7,.72,.22),vec3(.60,.56,.53),smoothstep(.02,.52,y));
      col=mix(col,g*(.62+.6*n),dens*.92);light+=vec3(1.5,.55,.12)*e*exp(-y*7.)*.5;return vec4(col+light,clamp(max(hit?1.:0.,dens*.92)+dot(light,vec3(.3)),0.,1.));}}
  return vec4(col+light,clamp((hit?1.:0.)+dot(light,vec3(.4)),0.,1.));
}
`
export const LOOPS = [0, 0.982, 1.6, 1.428, 1.963, 1.848, 0.9, 0.769]
// The frame: an octagon of turned steel with a porthole, four bolts, and a tongue below for the name.
// Layers: 0 the frame and the dark behind the hole, 1 the glass, 2 the lamps in the rim, all lit, 3 the flash when something is ready. 2 and 3 are light, to be added
const SLOT =
  COMMON +
  `
uniform int layer;uniform float hot;
float octagon(vec2 p,float h,float c){p=abs(p);return max(max(p.x,p.y)-h,(p.x+p.y-2.*h+c)*.7071);}
float slab2(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
float relief(vec2 p){                                                // height of the metal at p
  float o=octagon(p,1.0,.38),r=length(p),t=slab2(p+vec2(0,1.165),vec2(.80,.235),.07);
  float z=.20*smoothstep(.0,-.075,o);
  z=max(z,.13*smoothstep(.0,-.05,t));
  z-=.055*smoothstep(-.016,-.030,slab2(p+vec2(0,1.185),vec2(.735,.150),.04))*step(p.y,-.98);
  z+=.055*smoothstep(.905,.875,r)*smoothstep(.70,.73,r);             // raised ring round the porthole
  z-=.20*smoothstep(.755,.70,r);
  z-=.028*smoothstep(.014,.004,abs(o+.115))*step(.93,r);             // a milled groove along the edge
  vec2 b=abs(p)-vec2(.725,.725);float s=length(b);
  z+=.035*smoothstep(.088,.070,s);z-=.045*smoothstep(.046,.036,max(abs(b.x*.5+b.y*.866),max(abs(b.x*.5-b.y*.866),abs(b.x))));
  return z;
}
void main(){
  vec2 p=(gl_FragCoord.xy-size*.5)/zoom+mid;float px=1.2/zoom,r=length(p);
  float o=octagon(p,1.0,.38),t=slab2(p+vec2(0,1.165),vec2(.80,.235),.07),edge=min(o,t);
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
  col*=1.-.55*smoothstep(.03,.0,abs(p.y+1.0))*step(abs(p.x),.80);
  float label=smoothstep(px,-px,slab2(p+vec2(0,1.185),vec2(.725,.142),.035));
  col=mix(col,vec3(.018,.022,.032)+.05*env(vec3(0.,.5-p.y,.6),.6)*smoothstep(-1.33,-1.04,p.y),label);
  col=mix(col,vec3(.022,.028,.038)*cell,band);                       // the lamps in the rim, out
  // through the porthole
  vec3 inside=mix(vec3(.030,.040,.062),vec3(.006,.008,.014),smoothstep(.0,.70,r))+vec3(.05,.075,.11)*smoothstep(.25,-.65,p.y)*.7;
  col=mix(col,inside,smoothstep(.702,.702-px*1.5,r));
  ink=vec4(tone(col),1.)*cover;
}`
// One power-up alone, or (plate 1) behind the red lens of the warning plate
const ITEM =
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
