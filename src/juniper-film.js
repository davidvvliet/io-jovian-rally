// Juniper Heights, what the drive-in shows: from the gold hour on a film in black and white runs on the big screen, three shots of eight seconds, twelve pictures a second, scratched.
//   const m=film(P,u)     P: the plan (put.driveinscreen), u: the town's uniforms. One mesh, or null. m.step(hour): by day the screen is empty
import * as T from 'three'
import { matter } from './juniper-light.js'
const { sin, cos, min, max } = Math,
  W = 9.02,
  Y0 = 4.68,
  Y1 = 13.72,
  FROM = 0.12,
  FULL = 0.24 // the picture on the screen, metres; the hours at which the projector comes up
export function film(P, u) {
  const list = P.put.driveinscreen
  if (!list?.length) return null
  const pos = [],
    nor = [],
    at = [],
    ix = []
  for (const t of list) {
    const n = pos.length / 3,
      co = cos(t.a),
      si = sin(t.a),
      S = t.size,
      I = 8 // a model of the kit looks along its -z
    for (let i = 0; i <= I; i++)
      for (const y of [Y0, Y1]) {
        const x = (1 - (i / I) * 2) * W,
          z = -0.14
        pos.push(t.x + (co * x - si * z) * S, t.y + y * S, t.z + (si * x + co * z) * S)
        nor.push(si, 0, -co)
        at.push((-x / W) * 2, ((y - Y0) / (Y1 - Y0)) * 2 - 1)
        if (i < I && y === Y0) {
          const b = n + i * 2
          ix.push(b, b + 2, b + 1, b + 1, b + 2, b + 3)
        }
      }
  }
  const g = new T.BufferGeometry(),
    set = (k, a, m) => g.setAttribute(k, new T.Float32BufferAttribute(a, m))
  set('position', pos, 3)
  set('normal', nor, 3)
  set('at', at, 2)
  g.setIndex(ix)
  const on = { value: 0 },
    m = new T.Mesh(
      g,
      matter(
        'film',
        { ...u, uShow: on },
        {
          attrs: 'attribute vec2 at;',
          vary: 'varying vec2 vAt;',
          vert: 'vAt=at;',
          options: { side: T.DoubleSide },
          head: `uniform sampler2D uGrain;uniform float uTime,uShow;
float soft;
float In(float d){return smoothstep(soft,-soft,d);}                                                   // inside where d<0
float Box(vec2 p,vec2 b,float r){p=abs(p)-b+r;return length(max(p,0.))+min(max(p.x,p.y),0.)-r;}
float Hills(float x,float s,float h){return h*(texture2D(uGrain,vec2(x*s,.37)).a-.5+.5*(texture2D(uGrain,vec2(x*s*3.1,.71)).a-.5));}
float Stars(vec2 p){vec2 c=floor(p*9.),f=fract(p*9.)-.5;float r=fract(sin(dot(c,vec2(12.98,78.2)))*43758.5);return r>.80?In(length(f)*.11-.004-.006*fract(r*91.)):0.;}
// The planet: bands along x, a dark limb
float Giant(vec2 p,float r,float turn){float q=p.y/r,x=p.x/max(sqrt(max(1.-q*q,.02))*r,.01),w=texture2D(uGrain,vec2(x*.10+turn,q*.35)).a-.5,b=.62+.20*sin(q*13.+w*3.)+.10*sin(q*29.+w*5.);return b*sqrt(max(1.-dot(p,p)/(r*r),0.)+.06);}
// The car of the film from the side: fins, a glass dome, a lamp ahead, and air under it
float Car(vec2 p,inout float k){
  float body=min(Box(p-vec2(0.,.0),vec2(.40,.062),.06),Box(p-vec2(-.05,.045),vec2(.25,.05),.05)),fin=max(max(-p.x-.42,p.x+.20),max(p.y-.05-(-.20-p.x)*.62,-p.y)),dome=max(length((p-vec2(.02,.07))*vec2(1.,1.45))-.17,-p.y+.06);
  k=mix(k,.62,In(dome));k=mix(k,.15,In(max(length((p-vec2(.05,.115))*vec2(1.,1.))-.035,-1.)));k=mix(k,.88,In(min(body,fin)));k=mix(k,.30,In(Box(p-vec2(.02,-.012),vec2(.36,.010),.004)));k=mix(k,1.,In(length(p-vec2(.40,.012))-.024));
  k+=.45*exp(-pow((p.y+.105)*26.,2.))*smoothstep(.40,.25,abs(p.x));return body;}
float Shot(vec2 p,float t){
  float n=mod(floor(t/8.),3.),s=mod(t,8.),k;
  if(n<.5){                                                                                             // the long road, and he comes up at its end
    float h=-.18+Hills(p.x,.05,.16),y=h-p.y;k=.26+.22*smoothstep(1.,-.2,p.y)+.6*Stars(p+vec2(.3,.7))*smoothstep(.0,.7,p.y);vec2 q=p-vec2(.42,-.42+s*.085);k=mix(k,Giant(q,.62,s*.004)*1.15,In(length(q)-.62));
    k=mix(k,.12,In(p.y-h));if(p.y<-.18){float d=.30/(-.18-p.y+.02),x=(p.x+.10*(d-1.)*.12)*d,r=abs(x)-1.05;k=mix(.17+.05*texture2D(uGrain,vec2(x*.1,d*.4+s*1.6)).a,.36,smoothstep(.02*d,-.02*d,r));k=mix(k,.85,smoothstep(.02*d,-.02*d,abs(abs(x)-.95)-.025));k=mix(k,.95,smoothstep(.02*d,-.02*d,abs(x)-.035)*step(.5,fract(d*.9+s*2.2)));}
    vec2 c=p-vec2(.03+.02*sin(s*1.7),-.66+.008*sin(s*9.));k=mix(k,.10,In(length(c*vec2(1.,5.)+vec2(0.,.62))-.30));k=mix(k,.55,In(length((c-vec2(0.,.12))*vec2(1.,1.1))-.15));k=mix(k,.80,In(Box(c,vec2(.27,.085),.05)));for(float e=-1.;e<2.;e+=2.){vec2 l=c-vec2(e*.205,.02);k=mix(k,.80,In(max(abs(l.x)-.03,abs(l.y-.07)-.10)));k=mix(k,1.25,In(length(l)-.036));}
  }else if(n<1.5){                                                                                      // from the side: hills go by, slow ones far away, and a tower
    k=.30+.26*smoothstep(1.,-.3,p.y)+.5*Stars(p)*smoothstep(.1,.7,p.y);vec2 q=p-vec2(-1.05,.45);k=mix(k,Giant(q,.30,s*.004)*1.2,In(length(q)-.30));
    float a=s*.10,h=-.05+Hills(p.x+a,.07,.7);k=mix(k,.30,In(p.y-h));a=s*.45;h=-.30+Hills(p.x+a,.09,.5);k=mix(k,.17,In(p.y-h));
    float x=mod(p.x+s*.9+.4,3.4)-1.7;float tower=min(max(abs(x)-.022-max(0.,-.1-p.y)*.10,p.y-.42),min(length(vec2(x,p.y-.42)*vec2(1.,4.4))-.30,length(vec2(x,p.y-.47)*vec2(1.,2.))-.12));k=mix(k,.08,In(tower));k=mix(k,.9,In(max(abs(p.y-.418)-.012,abs(x)-.24))*step(.35,fract(x*14.)));
    k=mix(k,.36,step(p.y,-.52));k=mix(k,.88,smoothstep(soft,-soft,abs(p.y+.74)-.014)*step(.45,fract(p.x*1.1+s*2.4)));k=mix(k,.12,In(length((p-vec2(.05,-.64))*vec2(1.,7.))-.42));Car(p-vec2(.05+.05*sin(s*.8),-.47+.012*sin(s*5.)),k);
  }else{                                                                                                // home: he fills the picture, a small ship climbs before him
    k=.05+.8*Stars(p);vec2 q=p-vec2(.55-s*.03,-.75);k=mix(k,Giant(q,1.45,s*.003)*1.25*smoothstep(-1.9,.8,dot(q,vec2(.8,.5))),In(length(q)-1.45));
    vec2 v=vec2(.80,.60),o=vec2(-1.25,-.75)+v*(.10+s*.23),c=p-o,l=vec2(dot(c,v),dot(c,vec2(-v.y,v.x)));k+=.85*exp(-pow(l.y/(.012-.05*min(l.x,0.)),2.))*exp(l.x*1.4)*step(l.x,-.08);k=mix(k,.96,In(max(abs(l.y)-.036*sqrt(max(1.-l.x*l.x*36.*.55,0.)),abs(l.x)-.17)));k=mix(k,.80,In(max(abs(l.y)-.085*smoothstep(.02,-.15,l.x),abs(l.x+.09)-.06)));k=mix(k,.12,In(length(l-vec2(.05,.0))-.013));
  }
  return k;}`,
          body: `
    float t=floor(uTime*12.)/12.,j=fract(sin(t*91.7)*4375.5),s_=mod(t,8.);vec2 p=vAt+vec2(sin(t*57.),cos(t*83.))*.0035;soft=.0022+far*.00006;c=vec3(.80,.785,.74);
    if(uShow>0.){float k=Shot(p,t);
      k=mix(.03,1.,k)*(.93+.07*j)*smoothstep(0.,.35,s_)*smoothstep(8.,7.7,s_);                         // each shot fades up and down
      float g=texture2D(uGrain,vAt*vec2(.9,.45)+vec2(j,fract(j*7.3))).a;k*=.90+.22*g;k+=.16*smoothstep(.006,.0,abs(vAt.x-1.7+3.4*fract(floor(t*1.5)*.618)))*step(.55,g+.2*j);
      vec2 e=abs(vAt)-vec2(1.93,.93);float rim=smoothstep(.03,-.03,length(max(e+.12,0.))-.12);k*=rim*(1.-.10*dot(vAt*vec2(.5,1.),vAt*vec2(.5,1.)));
      glow+=vec3(1.02,1.,.93)*k*k*1.25*uShow;}
    `,
        }
      )
    )
  m.name = 'film'
  m.step = (hour) => {
    on.value = max(0, min(1, (hour - FROM) / (FULL - FROM)))
  }
  return m
}
