// Jupiter, its moons and the station, seen from space. The career flies through this scene and the ending comes out into it.
// Every body is baked once on the GPU when it is first needed (colour with radius in alpha, and a normal map), so a frame only
// draws lit spheres. Nothing here knows the rules.
//   const v=new Voyage(gl,stars)   v.scenery is what view.load(...,stage) wants as stage.scenery: it draws nothing and frees the maps
//   v.build(scene)                 v.mark(states)   0 shut, 1 next, 2 done, per stop
//   v.fly(u)                       where on the line, 0 to 5; v.update(dt)   v.aim(cam,w,h,t)
import * as T from 'three'
import { clamp, lerp, random, PI, TAU } from './mesh.js'
import { belts } from './sky.js'
import { buildStation } from './station.js'

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z),
  { sin, cos } = Math
export const SUN = V(-0.86, 0.33, 0.26).normalize()
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const smooth = (x, a = 0, b = 1) => {
  x = clamp((x - a) / (b - a))
  return x * x * (3 - 2 * x)
}

export const NOISE = `
uint hu(ivec3 q){uvec3 p=uvec3(q);uint n=p.x*1597334677u^p.y*3812015801u^p.z*2798796415u;n=(n^(n>>15u))*2246822519u;n=(n^(n>>13u))*3266489917u;return n^(n>>16u);}
float hf(ivec3 p){return float(hu(p)>>8u)/16777216.;}
vec3 hv(ivec3 p){uint n=hu(p);return vec3(float(n&1023u),float((n>>10u)&1023u),float((n>>20u)&1023u))/1023.;}
float ns(vec3 p){ivec3 i=ivec3(floor(p));vec3 f=fract(p);f=f*f*(3.-2.*f);
  vec4 a=vec4(hf(i),hf(i+ivec3(1,0,0)),hf(i+ivec3(0,1,0)),hf(i+ivec3(1,1,0))),b=vec4(hf(i+ivec3(0,0,1)),hf(i+ivec3(1,0,1)),hf(i+ivec3(0,1,1)),hf(i+ivec3(1,1,1)));
  a=mix(a,b,f.z);a.xy=mix(a.xz,a.yw,f.x);return mix(a.x,a.y,f.y)*2.-1.;}
float fbm(vec3 p){return ns(p)*.5+ns(p*2.03+7.1)*.26+ns(p*4.1+3.3)*.14+ns(p*8.3+1.7)*.07+ns(p*16.7+9.2)*.04;}
`
const BAKE = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}'
// Clouds in bands: a strip of colours by latitude, bent by jets, eddies and the Great Red Spot
const CLOUDS = `varying vec2 vUv;uniform sampler2D strip;${NOISE}
vec3 at(float lon,float lat,float r,float m){return vec3(cos(lon)*r,sin(lon)*r,lat*m);}
void main(){
  float lat=1.-2.*vUv.y,lon=vUv.x*6.28319;                                   // north is -1, as in the strip
  float jet=sin(lat*24.)*.5+.5*sin(lat*13.+1.),L=lon+.10*jet;
  float w1=ns(at(L,lat,4.,11.)),w2=ns(at(L+.1*w1,lat+.012*w1,10.,26.)+3.);
  float w3=ns(at(L+.07*w2,lat+.012*w2,24.,52.)+w1),w4=ns(at(L+.03*w3,lat+.006*w3,60.,120.)+5.*w2);
  float gx=mod(lon-3.6+3.14159,6.28319)-3.14159,gy=lat-.318;vec2 g=vec2(gx/.175,gy/.088);float spot=length(g);
  float wake=smoothstep(.1,.5,gx)*smoothstep(1.7,.6,gx)*smoothstep(.13,.02,abs(lat-.245));   // the churned water behind the spot
  float amp=1.+2.2*wake;
  float line=lat+.010*w1+amp*(.0125*w2+.0095*w3+.0042*w4)-.084*sign(g.y)*min(1.,abs(g.y))*pow(clamp((2.3-spot)*.75,0.,1.),2.);
  vec3 c=texture2D(strip,vec2(line*.5+.5,.5)).rgb;
  float s1=ns(at(L,line,7.,150.)),s2=ns(at(L+.05*w3,line,16.,330.)),s3=ns(at(L,line,40.,560.));
  float cloud=.085*s1+.06*s2+.035*s3+.05*w3+.045*w4*amp;
  c*=1.+cloud;c=mix(c,c*vec3(1.06,.97,.86),clamp(.5+1.2*w2,0.,1.)*.35);
  // Blue-grey festoons trail from the southern edge of the north belt into the bright equator
  float f=lon*12.+2.2*w1+(lat+.135)*62.,hook=pow(.5+.5*sin(f),3.)*smoothstep(-.155,-.125,lat)*smoothstep(-.015,-.09,lat);
  c=mix(c,vec3(.47,.50,.54),hook*(.55+.3*w3));
  // A string of white ovals, and small brown barges in the north
  for(int i=0;i<9;i++){float a=float(i)*.62+.25*hf(ivec3(i,3,9))+1.2,o=.515+.012*(hf(ivec3(i,5,2))-.5);
    vec2 q=vec2((mod(lon-a+3.14159,6.28319)-3.14159)/.043,(lat-o)/.026);float r=length(q)+.12*w4;
    c=mix(c,mix(vec3(.96,.92,.84),vec3(.66,.52,.40),smoothstep(.75,1.,r)),smoothstep(1.35,1.,r)*.9);}
  for(int i=0;i<5;i++){float a=float(i)*1.3+.6*hf(ivec3(i,7,1));vec2 q=vec2((mod(lon-a+3.14159,6.28319)-3.14159)/.06,(lat+.255)/.012);
    c=mix(c,vec3(.36,.20,.13),smoothstep(1.2,.5,length(q)+.2*w3)*.8);}
  // The Great Red Spot: a brick oval in a pale collar, turning
  float arc=atan(g.y,g.x),turn=spot+.05*w3+.03*w4+.035*sin(arc*2.+spot*9.);
  vec3 red=mix(vec3(.70,.30,.16),vec3(.80,.44,.26),smoothstep(-.6,.8,ns(vec3(cos(arc+5.*spot)*2.,sin(arc+5.*spot)*2.,spot*9.))));
  red=mix(red,vec3(.58,.24,.14),smoothstep(.5,.0,spot)*.6);
  c=mix(c,vec3(.95,.88,.76)*(1.+.12*w4),smoothstep(1.42,1.12,turn)*.85);c=mix(c,red,smoothstep(1.0,.86,turn));
  c=mix(c,vec3(.45,.43,.42),smoothstep(.80,.99,abs(lat))*.55);c=mix(vec3(dot(c,vec3(.3,.59,.11))),c,.86);
  gl_FragColor=vec4(clamp(c,0.,1.),1.);
}`
// kind: 0 loose rock, 1 Io, 2 Europa, 3 Ganymede, 4 Callisto. r() is the surface as a distance from the centre
export const GROUND = `varying vec2 vUv;uniform int kind,seed,pass_;uniform vec3 a,b;uniform float lump;${NOISE}
vec2 pits(vec3 p,float f,int s,float many){
  vec3 q=p*f;ivec3 c=ivec3(floor(q));vec2 o=vec2(0.);
  for(int x=-1;x<2;x++)for(int y=-1;y<2;y++)for(int z=-1;z<2;z++){
    ivec3 k=c+ivec3(x,y,z)+ivec3(s,s*3,512);vec3 r=hv(k);if(r.z>many)continue;
    float u=r.z/many,size=mix(.13,.5,u*u*u),d=length(q-vec3(c+ivec3(x,y,z))-.5-(hv(k+91)-.5)*.9)/size;
    if(d>2.2)continue;
    float bowl=d<1.?-(1.-d*d)*.62+.10*exp(-d*d*30.)*step(.3,size):0.,rim=.24*exp(-(d-1.)*(d-1.)*26.),skirt=d>1.?.10*exp(-(d-1.)*3.5):.10*d*d;
    o.x+=(bowl+rim+skirt)*size/f;o.y+=(r.x>.72?1.:0.)*smoothstep(2.2,.6,d);
  }
  return o;
}
// Europa's cracks run for thousands of kilometres. x: how much, y: the double ridge, up on both sides and down in the middle
vec2 cracks(vec3 p){
  vec3 q=p+.045*vec3(ns(p*2.6),ns(p*2.6+5.),ns(p*2.6+9.))+.008*vec3(ns(p*13.),ns(p*13.+5.),ns(p*13.+9.));vec2 o=vec2(0.);
  for(int i=0;i<46;i++){vec3 n=normalize(hv(ivec3(i,4,11))-.5),e=normalize(hv(ivec3(i,9,2))-.5);float f=hf(ivec3(i,1,6));
    float d=dot(q,n)-(f-.5)*.9,w=mix(.0045,.017,f*f*f),run=smoothstep(-.35,.10,dot(p,e));if(abs(d)>w*4.)continue;
    float l=exp(-d*d/(w*w))*run;o.x=max(o.x,l*mix(.45,1.,hf(ivec3(i,3,3))));o.y+=(exp(-pow((abs(d)-w*.55)/(w*.35),2.))-.8*exp(-d*d/(w*w*.06)))*run*w*60.;}
  return o;
}
float r(vec3 p){
  vec3 s=vec3(float(seed)*3.17);
  if(kind==0){
    float h=1.+lump*(ns(p*1.25+s)*.24+ns(p*2.7+s)*.10+ns(p*5.6+s)*.035);
    h+=pits(p,1.35,seed,.55).x*.9+pits(p,2.9,seed+7,.5).x+pits(p,6.3,seed+3,.55).x+pits(p,13.,seed+5,.5).x+pits(p,27.,seed+11,.45).x;
    return h+.010*fbm(p*7.+s)+.0026*ns(p*60.)+.0016*ns(p*120.);
  }
  if(kind==1)return 1.+.010*max(0.,fbm(p*5.+2.)-.1)+.0022*fbm(p*22.)+.0008*ns(p*90.);
  if(kind==2){vec2 k=cracks(p);return 1.+k.y*.0022+.0022*fbm(p*17.)*(1.-k.x)+.0012*ns(p*70.)+pits(p,9.,3,.08).x*.25;}
  if(kind==3)return 1.+pits(p,3.4,4,.3).x*.30+pits(p,8.,6,.38).x*.45+pits(p,19.,8,.42).x*.7+.006*fbm(p*9.)+.0022*ns(p*80.);
  float d=distance(p,normalize(vec3(-.55,.30,.62)));
  return 1.+pits(p,2.6,2,.4).x*.28+pits(p,6.,5,.6).x*.5+pits(p,13.,9,.65).x*.7+pits(p,29.,1,.6).x*.8+.0045*sin(d*95.)*exp(-d*3.4)*smoothstep(.10,.2,d)+.004*fbm(p*11.);
}
vec3 skin(vec3 p,float h){
  vec3 s=vec3(float(seed)*3.17);float n=fbm(p*2.2+s),m=fbm(p*6.+s+4.),f=ns(p*42.+s),g=ns(p*95.+s);
  if(kind==0){
    float fresh=pits(p,6.3,seed+3,.55).y*.6+pits(p,13.,seed+5,.5).y*.55+pits(p,27.,seed+11,.45).y*.5;
    vec3 c=mix(a,b,smoothstep(-.35,.4,n+.5*m));
    return c*(1.+.16*m+.07*f+.05*g)*(1.+.30*fresh)*(.80+.2*smoothstep(-.02,.03,h-1.-lump*(ns(p*1.25+s)*.24+ns(p*2.7+s)*.10)));
  }
  if(kind==1){
    float lat=abs(p.y),warm=n+.6*m;
    vec3 c=mix(vec3(.86,.75,.46),vec3(.76,.56,.29),smoothstep(-.25,.35,warm));
    c=mix(c,vec3(.95,.92,.78),smoothstep(.10,.42,fbm(p*3.1+11.)));c=mix(c,vec3(.70,.68,.44),smoothstep(.15,.5,fbm(p*2.4+21.))*.6);
    c=mix(c,vec3(.50,.27,.15),smoothstep(.55,.95,lat+.25*m)*.8);
    vec3 z=p+.03*vec3(ns(p*11.),ns(p*11.+3.),ns(p*11.+6.));float pot=ns(z*6.3+4.)-.12+.16*ns(z*2.+1.);c=mix(c,vec3(.74,.42,.17),smoothstep(.30,.62,pot+.12*m)*.7);c=mix(c,vec3(.15,.10,.08),smoothstep(.60,.70,pot+.05*f));
    float pot2=ns(z*15.+8.)+.25*ns(z*3.+5.);c=mix(c,vec3(.16,.10,.07),smoothstep(.70,.80,pot2)*.85);
    float d=distance(p,normalize(vec3(-.42,-.16,.88)))+.018*m;c=mix(c,vec3(.72,.24,.10),exp(-pow((d-.30)/.055,2.))*.8);c=mix(c,vec3(.10,.07,.06),smoothstep(.085,.05,d));
    return c*(1.+.09*f+.06*g+.10*m);
  }
  if(kind==2){
    vec3 c=mix(vec3(.93,.90,.84),vec3(.83,.84,.85),smoothstep(-.1,.5,n));c=mix(c,vec3(.68,.50,.36),smoothstep(.02,.42,fbm(p*1.7+13.)+.35*m)*.72);
    c=mix(c,vec3(.46,.27,.17),cracks(p).x*.82);return c*(1.+.07*m+.05*f+.04*g);
  }
  if(kind==3){
    float v=fbm(p*1.9+5.),dark=smoothstep(.02,.07,v+.05*m);ivec3 cell=ivec3(floor(p*3.2+vec3(m*.3)+40.));vec3 dir=normalize(hv(cell)-.5);
    float groove=(sin(dot(p,dir)*(95.+70.*hf(cell+9))+9.*m)*.5+.5)*smoothstep(-.1,.3,ns(p*7.+3.));
    vec3 c=mix(vec3(.70,.66,.60)*(1.-.13*groove),vec3(.40,.34,.28),dark);
    c=mix(c,vec3(.86,.85,.83),smoothstep(.72,1.,abs(p.y)+.1*m)*.5);
    for(int i=0;i<7;i++){vec3 o=normalize(hv(ivec3(i,2,8))-.5);float d=distance(p,o),z=.035+.05*hf(ivec3(i,1,4));vec3 e=normalize(p-o);
      float ray=smoothstep(.1,.75,ns(e*9.+float(i)*5.))*exp(-d/z*.42);c=mix(c,vec3(.97,.96,.93),clamp(smoothstep(z*1.3,z*.7,d)+ray,0.,1.)*.85);}
    return c*(1.+.10*m+.07*f+.05*g);
  }
  float bright=pits(p,6.,5,.6).y*.5+pits(p,13.,9,.65).y*.75+pits(p,29.,1,.6).y*.8,d=distance(p,normalize(vec3(-.55,.30,.62)));
  vec3 c=mix(vec3(.33,.27,.22),vec3(.44,.38,.31),smoothstep(-.3,.4,n+m));c=mix(c,vec3(.80,.76,.70),clamp(bright,0.,1.)*.62);
  c=mix(c,vec3(.70,.65,.58),smoothstep(.20,.05,d+.02*m)*.7);return c*(1.+.10*m+.08*f+.06*g);
}
void main(){
  float q=(vUv.y-.5)*3.14159,l=vUv.x*6.28319;vec3 p=vec3(-cos(q)*cos(l),sin(q),cos(q)*sin(l));float h=r(p);
  if(pass_==0){gl_FragColor=vec4(clamp(skin(p,h),0.,1.),clamp((h-.5),0.,1.));return;}
  vec3 e=vec3(sin(l),0.,cos(l)),t=normalize(cross(p,e));float k=.0052;
  vec3 p1=normalize(p+e*k),p2=normalize(p+t*k),n=normalize(cross(p1*r(p1)-p*h,p2*r(p2)-p*h));
  gl_FragColor=vec4(n*sign(dot(n,p))*.5+.5,1.);
}`
const BODY = {
  vertexShader: `
  varying vec3 vP,vW;varying vec2 vUv;uniform sampler2D skin;uniform float rough;
  void main(){vUv=uv;vP=normalize(position);float h=rough>.5?texture2D(skin,uv).a+.5:1.;vec4 w=modelMatrix*vec4(vP*h,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
  fragmentShader: `
  varying vec3 vP,vW;varying vec2 vUv;uniform sampler2D skin,bump;uniform vec3 sun,jove,glow;uniform float shine,bright;uniform mat3 spin;
  void main(){
    vec3 c=texture2D(skin,vUv).rgb,P=normalize(spin*vP),N=normalize(spin*(texture2D(bump,vUv).xyz*2.-1.)),E=normalize(cameraPosition-vW);c*=c;
    float m0=max(0.,dot(N,sun))*smoothstep(-.10,.14,dot(P,sun)),m=max(.0,dot(N,E));
    float lit=mix(m0,1.5*m0/(m0+m+.22),.45);
    vec3 col=c*(vec3(3.1,2.92,2.64)*bright*lit+glow*shine*pow(max(0.,dot(N,jove)*.6+.4),1.6)+vec3(.010,.012,.018));
    col=1.-exp(-col*1.12);
    gl_FragColor=vec4(pow(col,vec3(.4545)),1.);
  }`,
}
const PLANET = {
  vertexShader:
    'varying vec3 vN,vW;varying vec2 vUv;void main(){vUv=uv;vN=normalize(mat3(modelMatrix)*position);vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
  fragmentShader: `
  varying vec3 vN,vW;varying vec2 vUv;uniform sampler2D map;uniform vec3 sun;uniform float drift,gain;
  void main(){
    vec3 N=normalize(vN),E=normalize(cameraPosition-vW);vec3 c=texture2D(map,vec2(vUv.x+drift,vUv.y)).rgb;c*=c;
    float m0=dot(N,sun),m=max(.02,dot(N,E)),day=smoothstep(-.05,.30,m0)*pow(max(0.,m0),.55);
    c=mix(c,vec3(dot(c,vec3(.33,.5,.17)))*vec3(1.05,1.,.93),.55*pow(1.-m,3.));                         // haze over the limb takes the contrast out
    vec3 col=c*(day*vec3(2.35,2.22,2.02)*mix(.42,1.,pow(m,.45))+vec3(.0035,.0045,.007));
    col+=vec3(.75,.42,.20)*c*smoothstep(-.04,.10,m0)*smoothstep(.34,.08,m0)*.55;                       // the last light goes through more air
    col+=vec3(.90,.80,.66)*pow(1.-m,5.)*smoothstep(-.05,.4,m0)*.30;
    col=1.-exp(-col*1.05*gain);gl_FragColor=vec4(pow(col,vec3(.4545)),1.);
  }`,
}
const SPACE = {
  vertexShader:
    'varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=p.xyww;}',
  fragmentShader: `
  varying vec3 vD;uniform sampler2D stars;uniform vec3 jove;uniform float size,time;
  void main(){
    vec3 d=normalize(vD);vec2 q=vec2(atan(d.x,-d.z)/6.28319+.5+.21,.52+d.y/length(d.xz)*4096./(6.28319*768.));
    vec3 f=texture2D(stars,q).rgb;float far=smoothstep(.75,.45,abs(d.y));
    vec3 c=vec3(.0065,.0085,.016)+far*(f.r*vec3(.78,.80,.95)*.36+(vec3(.88,.94,1.)*f.g+vec3(1.,.86,.71)*f.b)*(.93+.07*sin(time*1.3+dot(q,vec2(134.,21.)))));
    float a=acos(clamp(dot(d,jove),-1.,1.))/size;c+=vec3(.16,.105,.062)*exp(-max(0.,a-1.)*2.6)*smoothstep(.0,.25,size)*step(1.,a)*(.5+.5*smoothstep(.5,-.8,d.x-jove.x));
    gl_FragColor=vec4(c,1.);
  }`,
}
// A line of light in the world, drawn with a width in pixels. along runs from 0 to 5 with the stops
const TRAIL = {
  vertexShader: `
  attribute vec3 ahead;attribute vec2 edge;varying vec2 vE;varying float vD;uniform vec2 view;uniform float px;
  void main(){vec4 a=projectionMatrix*viewMatrix*vec4(position,1.),b=projectionMatrix*viewMatrix*vec4(ahead,1.);
    vec2 d=(b.xy/max(b.w,.05)-a.xy/max(a.w,.05))*view;d=length(d)>1e-5?normalize(d):vec2(1.,0.);
    float w=px*clamp(26./a.w,.42,2.4);a.xy+=vec2(-d.y,d.x)*edge.y*w/view*2.*a.w;vE=edge;vD=a.w;gl_Position=a;}`,
  fragmentShader: `
  varying vec2 vE;varying float vD;uniform float now,time,dim;uniform vec3 past,next;uniform float ring;
  void main(){
    float y=abs(vE.y),core=exp(-y*y*34.),halo=exp(-y*y*4.5)*.30-.0035,at=abs(fract(vE.x+.5)-.5),near=ring>.5?1.:smoothstep(.030,.075,at),k=ring>.5?0.:smoothstep(now-.004,now+.004,vE.x);
    float dash=ring>.5?1.:smoothstep(.10,.16,abs(fract(vE.x*24.)-.5)*1.);
    float run=ring>.5?0.:pow(fract(vE.x*1.5-time*.16),14.)*.9;
    vec3 c=mix(past*(core*1.25+halo*1.3),next*((core*.62+halo*.5)*dash+run*(core+halo*2.)),k);
    c*=near*dim*smoothstep(.15,3.,vD)*(1.-smoothstep(300.,640.,vD)*.55);gl_FragColor=vec4(c,min(1.,max(c.r,max(c.g,c.b))*.92));
  }`,
}
const GOLD = V(1, 0.66, 0.2),
  ICE = V(0.52, 0.74, 0.95)

// What stands at each stop: [kind or map, radius, x, y, z from the hero, turn]
const ROCKS = { rust: [0.5, 0.27, 0.17, 0.69, 0.44, 0.3, 41] }
const BODIES = {
  callisto: [[4, 1.42, 0, 0, 0, 1.0]],
  ganymede: [[3, 1.55, 0, 0, 0, 0.3]],
  europa: [[2, 1.5, 0, 0, 0, 0.9]],
  io: [[1, 1.5, 0, 0, 0, 2.25]],
  station: [],
  prix: [
    [3, 1.35, 0, 0, 0, 0.3],
    [1, 0.86, -3.15, 1.25, -5.5, 2.25],
    [2, 0.74, 2.75, 1.75, -4, 0.9],
    [4, 1.32, 3.6, -2.0, -8, 1.0],
  ],
}
// Whoever stays at Europa or Io drifts closer and sees the other side: how far the globe turns meanwhile, and how the camera goes
const CLOSER = { europa: 2.7, io: 2.15 },
  IN = V(-0.38, 0.48, -3.68)
export const ORDER = ['callisto', 'ganymede', 'europa', 'io', 'station', 'prix']
const LAST = ORDER.length - 1,
  TOWN = ORDER.indexOf('station'),
  CUP = ORDER.indexOf('prix'),
  STEP = 50,
  HERO = V(0.45, -0.62, -8.9)
// Jupiter: half its angle in degrees, as wide as it really stands over each of the four, then where its centre stands, degrees right and up
const JOVE = [
  [2.2, 11.7, 7.4],
  [3.8, 12.3, 7.1],
  [6.1, 12.8, 6.5],
  [9.8, 13.5, 5.3],
  [18, 16.2, 1.4],
  [24, 18.5, -3],
]
// The way leads up and to the right, winding a little, so the next stops always stand clear above the one in front
const PLACE = ORDER.map((_, j) =>
  V(j * 7.2 + 4.6 * sin(j * 2.1 + 0.3), j * 10.2 + 2.2 * cos(j * 1.7), -j * STEP)
)
const FULL = V(0.15, 0.55, -1.5),
  SMALL = V(-1.95, -1.15, -2.2)
const path = new T.CatmullRomCurve3(
  PLACE.map((p) => p.clone()),
  false,
  'centripetal'
)
const table = (list, u, k) => {
  const i = clamp(Math.floor(u), 0, list.length - 2),
    f = clamp(u - i)
  return lerp(list[i][k], list[i + 1][k], f * f * (3 - 2 * f))
}
// Draws one map over the whole of a render target
export const painter = (fragmentShader, uniforms) =>
  new T.ShaderMaterial({
    vertexShader: BAKE,
    fragmentShader,
    uniforms,
    depthTest: false,
    depthWrite: false,
    blending: T.NoBlending,
  })

export class Voyage {
  constructor(gl, stars) {
    this.gl = gl
    this.stars = stars
    this.made = []
    this.maps = {}
    this.queue = []
    this.u = this.goal = 0
    this.close = ORDER.map(() => 0)
    this.speed = 0
    this.time = 0
    this.scenery = () => {}
    this.scenery.dispose = () => this.dispose()
  }
  bake(fragmentShader, uniforms, w, h) {
    const { gl } = this,
      rt = new T.WebGLRenderTarget(w, h, {
        depthBuffer: false,
        generateMipmaps: true,
        minFilter: T.LinearMipmapLinearFilter,
        magFilter: T.LinearFilter,
        wrapS: T.RepeatWrapping,
        anisotropy: 4,
      })
    const quad = (this.quad ??= new T.Mesh(new T.PlaneGeometry(2, 2))),
      mat = painter(fragmentShader, uniforms)
    const s = new T.Scene(),
      was = gl.getRenderTarget()
    quad.material = mat
    quad.frustumCulled = false
    s.add(quad)
    gl.setRenderTarget(rt)
    gl.render(s, new T.Camera())
    gl.setRenderTarget(was)
    mat.dispose()
    this.made.push(rt)
    return rt.texture
  }
  jupiter() {
    if (this.clouds) return this.clouds
    const n = 1024,
      data = new Uint8Array(n * 4),
      c = (x, s) => (x >> s) & 255
    for (let i = 0, k = 0; i < n; i++) {
      const y = i / (n / 2) - 1
      while (y >= belts[k + 1][0]) k++
      const f = smooth(y, belts[k][0], belts[k + 1][0])
      for (let j = 0; j < 3; j++)
        data[i * 4 + j] = lerp(c(belts[k][1], 16 - 8 * j), c(belts[k + 1][1], 16 - 8 * j), f)
      data[i * 4 + 3] = 255
    }
    const strip = new T.DataTexture(data, n, 1)
    strip.minFilter = strip.magFilter = T.LinearFilter
    strip.needsUpdate = true
    this.clouds = this.bake(CLOUDS, { strip: { value: strip } }, 2048, 1024)
    strip.dispose()
    return this.clouds
  }
  // Two maps a body: the colours, with the height in alpha, and the slopes
  dress(id, pass) {
    const q = ROCKS[id]
    return {
      kind: { value: q ? 0 : id },
      seed: { value: q ? q[6] : 1 },
      pass_: { value: pass },
      a: { value: V(...(q || [1, 1, 1])) },
      b: { value: V(...(q ? q.slice(3) : [1, 1, 1])) },
      lump: { value: 1 },
    }
  }
  ground(id) {
    return (this.maps[id] ??= [0, 1].map((p) => this.bake(GROUND, this.dress(id, p), 1024, 512)))
  }
  giant(sun) {
    return new T.Mesh(
      new T.SphereGeometry(1, 160, 96),
      new T.ShaderMaterial({
        ...PLANET,
        uniforms: {
          map: { value: this.jupiter() },
          sun: { value: sun },
          drift: { value: 0 },
          gain: { value: 1 },
        },
      })
    )
  }
  body(parent, id, r) {
    const sphere = (this.sphere ??= new T.SphereGeometry(1, 144, 72))
    const m = new T.Mesh(
      sphere,
      new T.ShaderMaterial({
        ...BODY,
        uniforms: {
          skin: { value: null },
          bump: { value: null },
          rough: { value: ROCKS[id] ? 1 : 0 },
          sun: { value: SUN },
          jove: this.jove,
          glow: { value: V(0.55, 0.4, 0.27) },
          shine: this.shine,
          bright: { value: ROCKS[id] ? 1.15 : 0.8 },
          spin: { value: new T.Matrix3() },
        },
      })
    )
    m.scale.setScalar(r)
    m.visible = false
    m.frustumCulled = false
    parent.add(m)
    m.userData = { id, r, ready: false }
    return m
  }
  line(points, along, ring) {
    const pos = [],
      next = [],
      edge = [],
      ix = []
    points.forEach((p, i) => {
      const q =
        points[i + 1] ??
        p
          .clone()
          .multiplyScalar(2)
          .sub(points[i - 1])
      for (const s of [-1, 1]) {
        pos.push(p.x, p.y, p.z)
        next.push(q.x, q.y, q.z)
        edge.push(along(i), s)
      }
      if (i) {
        const k = 2 * i
        ix.push(k - 2, k - 1, k + 1, k - 2, k + 1, k)
      }
    })
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    g.setAttribute('ahead', new T.Float32BufferAttribute(next, 3))
    g.setAttribute('edge', new T.Float32BufferAttribute(edge, 2))
    g.setIndex(ix)
    const m = new T.Mesh(
      g,
      new T.ShaderMaterial({
        ...TRAIL,
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        blending: T.CustomBlending,
        blendSrc: T.OneFactor,
        blendDst: T.OneMinusSrcAlphaFactor,
        uniforms: {
          view: this.view,
          px: { value: ring ? 3.4 : 5 },
          now: this.now,
          time: this.clock,
          dim: { value: 1 },
          past: { value: GOLD.clone() },
          next: { value: ICE },
          ring: { value: ring ? 1 : 0 },
        },
      })
    )
    m.frustumCulled = false
    this.scene.add(m)
    return m
  }
  build(scene) {
    this.scene = scene
    scene.fog = null
    scene.background = null
    this.jove = { value: V(0, 0, -1) }
    this.shine = { value: 0 }
    this.view = { value: new T.Vector2(1280, 720) }
    this.now = { value: 0 }
    this.clock = { value: 0 }
    this.sky = new T.Mesh(
      new T.SphereGeometry(1, 24, 12),
      new T.ShaderMaterial({
        ...SPACE,
        side: T.BackSide,
        depthTest: false,
        depthWrite: false,
        uniforms: { stars: { value: this.stars }, jove: this.jove, size: { value: 0.1 }, time: this.clock },
      })
    )
    this.sky.renderOrder = -10
    this.sky.frustumCulled = false
    scene.add(this.sky)
    this.planet = this.giant(SUN)
    this.planet.renderOrder = -9
    this.planet.frustumCulled = false
    this.planet.material.depthWrite = false
    scene.add(this.planet)
    const curve = path.getPoints(66 * LAST)
    this.trail = this.line(
      curve.map((p, i) => {
        const f = (i / 66) % 1
        return p.clone().add(V(0, -2.1 * smooth(f, 0, 0.75) * smooth(1 - f, 0.01, 0.15), 0))
      }),
      (i) => i / 66,
      false
    )
    this.stops = ORDER.map((name, j) => {
      const at = PLACE[j],
        moons = BODIES[name].map(([id, r, x, y, z, yaw], k) => {
          const m = this.body(scene, id, r)
          m.position.set(at.x + x, at.y + y, at.z + z)
          Object.assign(m.userData, {
            yaw,
            rate: (k ? 0.05 : 0.022) * (k % 2 ? 1 : -1) + (ROCKS[id] ? 0.02 : 0),
            tilt: 0.3 * sin(j * 3.7 + k * 2.1),
          })
          return m
        })
      const hero = BODIES[name][0],
        R = hero ? hero[1] * 1.42 : 0,
        loop = []
      for (let i = 0; i <= 96; i++) {
        const a = (i / 96) * TAU,
          p = V(cos(a) * R, sin(a) * R * 0.22, sin(a) * R).applyAxisAngle(
            V(0, 0, 1),
            -0.32 + 0.2 * sin(j * 2.3)
          )
        loop.push(p.add(at))
      }
      return { at, moons, ring: R ? this.line(loop, (i) => 0, true) : null }
    })
    this.station = buildStation(scene, V(-0.36, 0.56, 0.74).normalize(), this.jove) // lit a little more from our side than the moons, or its hull would stand in the dark
    this.station.root.position.copy(PLACE[TOWN]).add(FULL)
    this.station.root.scale.setScalar(0.92)
    this.station.set({ night: 0.42 })
    // Loose stones along the ring of Jupiter, below the town
    this.stones(scene)
  }
  stones(scene) {
    const r = random(77),
      n = 260,
      geo = new T.IcosahedronGeometry(1, 4),
      p = geo.attributes.position,
      N = geo.attributes.normal,
      c = PLACE[TOWN]
    const dent = (v) => {
      const k =
        1 +
        0.17 * sin(v.x * 2.9 + v.y * 2.1 + 1) +
        0.12 * cos(v.z * 4.3 + v.x * 2.4) +
        0.055 * sin(v.y * 8.7 + v.z * 7.1) +
        0.035 * sin(v.x * 13 + v.z * 11)
      return V(v.x * k, v.y * k * 0.76, v.z * k)
    }
    for (let i = 0; i < p.count; i++) {
      const v = V().fromBufferAttribute(p, i).normalize(),
        a = V(v.y, -v.x, 0.3).cross(v).normalize(),
        b = v.clone().cross(a),
        o = dent(v)
      const n = dent(a.multiplyScalar(0.03).add(v).normalize())
        .sub(o)
        .cross(dent(b.multiplyScalar(0.03).add(v).normalize()).sub(o))
        .normalize()
      if (n.dot(o) < 0) n.negate()
      p.setXYZ(i, o.x, o.y, o.z)
      N.setXYZ(i, n.x, n.y, n.z)
    }
    const m = new T.InstancedMesh(
      geo,
      new T.ShaderMaterial({
        uniforms: { sun: { value: SUN }, shine: this.shine, jove: this.jove },
        vertexShader:
          'varying vec3 vN;varying float vK;void main(){vK=fract(float(gl_InstanceID)*.618);mat4 m=modelMatrix*instanceMatrix;vN=mat3(m)*normal;gl_Position=projectionMatrix*viewMatrix*m*vec4(position,1.);}',
        fragmentShader:
          'varying vec3 vN;varying float vK;uniform vec3 sun,jove;uniform float shine;void main(){vec3 N=normalize(vN);vec3 c=mix(vec3(.20,.12,.075),vec3(.36,.27,.20),vK);c*=vec3(3.,2.8,2.5)*max(0.,dot(N,sun))+vec3(.55,.40,.27)*shine*max(0.,dot(N,jove))+.012;gl_FragColor=vec4(pow(1.-exp(-c),vec3(.4545)),1.);}',
      }),
      n
    )
    const q = new T.Quaternion(),
      e = new T.Euler(),
      t = V(),
      s = V(),
      M = new T.Matrix4()
    for (let i = 0; i < n; i++) {
      const a = (r() - 0.5) * 2,
        z = c.z - 40 * a * Math.abs(a) - 6 * (r() - 0.3),
        x = c.x + (r() - 0.5) * 34 * (1 + 0.02 * (c.z - z)),
        k = 0.03 + 0.26 * r() ** 5
      t.set(x, c.y - 1.9 + (r() - 0.5) * 0.8 * (1 + Math.abs(z - c.z) * 0.03) - 0.1 * (x - c.x), z)
      M.compose(
        t,
        q.setFromEuler(e.set(r() * 6, r() * 6, 0)),
        s.setScalar(Math.hypot(x - c.x + HERO.x, z - c.z + HERO.z) < 4 ? 0 : k)
      )
      m.setMatrixAt(i, M)
    }
    m.frustumCulled = false
    scene.add(m)
    this.belt = m
  }
  // state per stop: 0 shut, 1 next, 2 done
  mark(states) {
    this.states = states
    this.stops.forEach((s, i) => {
      if (s.ring) {
        const u = s.ring.material.uniforms
        u.past.value.copy(states[i] === 2 ? GOLD : ICE)
        s.dim = [0.1, 0.62, 0.75][states[i]]
      }
    })
    const n = states.findIndex((s) => s !== 2)
    if (this.reach === undefined) this.now.value = n < 0 ? LAST : n
    this.reach = n < 0 ? LAST : n
  }
  fly(u, now) {
    this.goal = u
    if (now) {
      this.u = u
      this.speed = 0
    }
  }
  update(dt) {
    this.time += dt
    if (calm()) {
      this.u = this.goal
      this.speed = 0
    } else
      for (let k = 0; k < 4; k++) {
        const d = dt / 4,
          w = 4.1
        this.speed += (w * w * (this.goal - this.u) - 2 * w * this.speed) * d
        this.u += this.speed * d
      }
    ORDER.forEach((name, i) => {
      if (CLOSER[name])
        this.close[i] = clamp(
          this.close[i] + (!calm() && this.goal === i && Math.abs(this.u - i) < 0.02 ? dt / 9 : -dt / 1.1)
        )
    })
    this.now.value += (Math.min(this.reach ?? 0, LAST) - this.now.value) * Math.min(1, dt * 1.6)
  }
  aim(cam, w, h, t) {
    const { u } = this,
      thin = w / h < 1.15,
      p = (this.p ??= V()),
      low = h < 520 && !thin
    path.getPoint(clamp(u / LAST), p)
    cam.clearViewOffset()
    const sway = calm() ? 0 : 1
    cam.position.copy(p).sub(HERO)
    const near = smooth(Math.max(...this.close))
    cam.position.addScaledVector(IN, near)
    if (thin) cam.position.z += 1.6
    cam.position.x += sway * 0.1 * sin(t * 0.23)
    cam.position.y += sway * 0.07 * sin(t * 0.31)
    cam.up.set(0, 1, 0)
    cam.rotation.set(sway * 0.004 * sin(t * 0.19), 0, -clamp(this.speed * 0.035, -0.06, 0.06), 'YXZ')
    cam.fov = thin ? 46 : 36 + Math.max(0, 1.6 - w / h) * 12
    cam.near = 0.15
    cam.far = 690
    if (thin) cam.setViewOffset(w, h, 0, 0.235 * h, w, h)
    else cam.setViewOffset(w, h, -0.2 * w, (low ? 0.05 : 0.045) * h, w, h)
    this.view.value.set(w, h)
    this.clock.value = sway ? t : 3
    // Jupiter keeps its place in the sky whatever the camera passes
    const R = (table(JOVE, u, 0) * PI) / 180,
      X = ((table(JOVE, u, 1) * PI) / 180) * (thin ? 0.62 : 1),
      Y = (table(JOVE, u, 2) * PI) / 180,
      D = 300,
      j = this.jove.value
    j.set(sin(X), Math.tan(Y), -cos(X)).normalize()
    this.planet.position.copy(j).multiplyScalar(D).add(cam.position)
    this.planet.scale.setScalar(D * sin(R))
    this.planet.rotation.set(0.05, 1.9 + 0.012 * this.time * sway, 0.09, 'ZXY')
    this.sky.material.uniforms.size.value = R
    this.shine.value = clamp(R * 3.2, 0.03, 1.2)
    // Bake what is near first, one body a picture; the rest follows while the player reads
    let budget = 1
    const order = this.stops.map((s, i) => i).sort((a, b) => Math.abs(a - u) - Math.abs(b - u))
    for (const i of order)
      for (const m of this.stops[i].moons) {
        const d = m.userData
        if (!d.ready && (this.maps[d.id] || budget-- > 0)) {
          const [a, b] = this.ground(d.id)
          m.material.uniforms.skin.value = a
          m.material.uniforms.bump.value = b
          d.ready = m.visible = true
        }
        if (!d.ready) continue
        // The four of the cup are the moons one has just been to: they come up on the way there, so nobody ever sees a moon twice
        const here = i === CUP ? smooth(1 - Math.abs(i - u), 0.05, 0.6) : 1
        m.visible = here > 0 && cam.position.z + 8 > m.position.z
        m.scale.setScalar(d.r * here)
        m.rotation.set(
          d.tilt,
          d.yaw + (CLOSER[ORDER[i]] ?? 0) * smooth(this.close[i]) + d.rate * this.time * sway,
          0
        )
        m.updateMatrix()
        m.material.uniforms.spin.value.getNormalMatrix(m.matrix)
      }
    this.stops.forEach((s, i) => {
      if (s.ring)
        s.ring.material.uniforms.dim.value =
          s.dim * (i === CUP ? smooth(1 - Math.abs(i - u), 0, 0.7) : 1 - smooth(this.close[i], 0, 0.35))
    })
    // The town stands at its stop, and once more, small, among the moons of the cup: it has long passed behind the camera when it moves there
    const { root } = this.station,
      far = u > TOWN + 0.55,
      k = far ? smooth(u, TOWN + 0.55, CUP) : 1
    root.position.copy(PLACE[far ? CUP : TOWN]).add(far ? SMALL : FULL)
    root.scale.setScalar(far ? 0.3 * k + 1e-3 : 0.92)
    this.belt.visible = Math.abs(u - TOWN) < 2.2
    root.visible = u > TOWN - 3
    if (root.visible) this.station.update(this.time, sway * 0.11)
  }
  dispose() {
    for (const rt of this.made) rt.dispose()
    this.quad?.geometry.dispose()
    this.made = []
    this.maps = {}
  }
}
