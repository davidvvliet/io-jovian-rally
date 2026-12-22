// The metal of the Controls screen. Plates, bays, keys and buttons are ordinary elements with data-metal; forge() measures them and
// draws one picture behind them, lit from above, with bevels, screws, brushed grain and shadows. And the gamepad, seen from the front.
import { add, draw } from './bench.js'
const KINDS = { plate: 1, bay: 2, key: 3, button: 4, screw: 5, lens: 6 }
const MAX = 104
add(
  'panel',
  `
uniform int count;uniform vec4 part[${MAX}],look[${MAX}];uniform float u;
float inside(vec2 p,vec4 b,float r){vec2 q=abs(p-b.xy)-b.zw+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
vec2 out_(vec2 p,vec4 b,float r){vec2 d=p-b.xy,q=abs(d)-b.zw+r;vec2 g=q.x>0.&&q.y>0.?normalize(q):q.x>q.y?vec2(1.,0.):vec2(0.,1.);return g*sign(d+1e-4);}
vec3 steel(vec3 n,vec2 q,float grain,vec3 tint){
  vec3 v=vec3(0.,0.,-1.),L=normalize(vec3(-.40,.75,.60)),m=normalize(n+vec3(0.,grain*.22,0.));
  vec3 c=tint*(.8+.45*grain)*(.05+env(reflect(v,m),.32)*mix(1.10,.62,smoothstep(.90,.995,n.z)));
  c+=vec3(1.,.96,.90)*pow(max(0.,dot(m,normalize(L-v))),26.)*.42*(1.-smoothstep(.93,.995,n.z));
  // the broad sheen that slides along brushed metal
  c+=vec3(.80,.88,1.)*.050*(.6+.9*grain)*exp(-pow((q.x/size.x-.30-.22*q.y/size.y)*3.1,2.));
  return c;
}
void main(){
  vec2 p=vec2(gl_FragCoord.x,size.y-gl_FragCoord.y);vec3 col=vec3(0.);float al=0.;
  float grain=noise(vec2(p.x/u*.22,p.y/u*14.))*.65+noise(vec2(p.x/u*1.1,p.y/u*31.))*.35-.5;
  float wear=smoothstep(.52,.76,fbm(p/u*.13+3.));
  for(int i=0;i<count;i++){
    vec4 b=part[i],l=look[i];float r=l.y,reach=u*2.4;
    if(any(greaterThan(abs(p-b.xy),b.zw+reach)))continue;
    int k=int(l.x+.5);float lit=l.z,push=l.w;vec4 c=b;
    if(k==3||k==4)c.y+=push*u*.16;
    float s=inside(p,c,r),cover=smoothstep(.6,-.6,s);vec2 g=out_(p,c,r);
    if(k!=2&&k!=6&&al>0.){                                             // its shadow on whatever lies below
      float deep=k==1?1.1:k==5?.18:.42*(1.-.6*push);
      float sh=inside(p-vec2(.25,.75)*u*deep,c,r);col*=1.-.72*smoothstep(u*deep*1.3,-u*deep*.6,sh)*(1.-cover);
      if(lit>.0)col+=vec3(1.,.42,.06)*lit*.30*exp(-max(s,0.)/u*1.7)*(1.-cover);
    }
    if(k==2||k==6)if(s>0.)col+=vec3(.30,.33,.38)*smoothstep(u*.22,0.,s)*max(0.,g.y)*.55*al;   // light on the lower lip of a hole
    if(cover<=0.)continue;
    float e=-s;vec3 m;
    if(k==1){
      float w=u*.62,t=1.-smoothstep(0.,w,e),groove=smoothstep(u*.16,u*.05,abs(e-u*1.25));
      vec3 n=normalize(vec3(g.x*t*1.5,-g.y*t*1.5,1.)+vec3(g.x,-g.y,0.)*groove*sign(e-u*1.25)*.5);
      m=steel(n,p,grain,vec3(.44,.47,.52));m*=1.-.24*wear;m=mix(m,vec3(dot(m,vec3(.33)))*vec3(1.05,.97,.86),.35*wear);
      m*=1.-.35*groove;m*=.62+.38*smoothstep(c.y+c.w,c.y-c.w,p.y);m*=1.-.5*smoothstep(u*.12,0.,e);
    }else if(k==2){
      vec2 d=p-c.xy;float top=e+0.*d.x,shade=smoothstep(u*2.2,0.,p.y-(c.y-c.w)),side=smoothstep(u*1.1,0.,p.x-(c.x-c.z));
      m=vec3(.030,.034,.043)*(1.+.35*grain)+vec3(.018,.022,.030)*smoothstep(c.y-c.w,c.y+c.w,p.y);
      m*=1.-.75*max(shade,side*.6);m*=1.-.6*smoothstep(u*.35,0.,top);
    }else if(k==6){                                                    // a lit window with a little glass in front
      m=mix(vec3(.010,.013,.020),vec3(.030,.040,.058),smoothstep(c.y-c.w,c.y+c.w,p.y));m*=1.-.7*smoothstep(u*.5,0.,e);
      m+=vec3(.10,.13,.17)*.35*smoothstep(c.y+c.w*.1,c.y-c.w,p.y)*smoothstep(.0,u*.4,e);
    }else if(k==5){
      float a=.7+b.x*.37,t=1.-smoothstep(0.,c.z*.55,e);vec2 d=p-c.xy;d=rot(a)*d;
      m=steel(normalize(vec3(g.x*t,-g.y*t,1.)),p,grain*.3,vec3(.52,.54,.58));m*=1.-.85*smoothstep(c.z*.20,c.z*.10,abs(d.x))*step(abs(d.y),c.z*.78);
    }else{
      vec2 d=(p-c.xy)/c.zw;float key=k==3?1.:0.;
      float w=u*mix(.34,.46,key),t=1.-smoothstep(0.,w,e);
      vec3 n=normalize(vec3(g.x*t*1.7,-g.y*t*1.7,1.)+vec3(-d.x,d.y,0.)*.16*key*(1.-t));
      // dark anodised aluminium. Keys in use are amber, the one in the hand glows
      vec3 dark=mix(vec3(.125,.140,.170),vec3(.105,.120,.150),key),amber=vec3(.92,.47,.085);
      float gold=clamp(lit*2.,0.,1.),glow_=max(0.,lit*2.-1.);
      vec3 tint=mix(dark*2.1,amber*1.05,gold);
      m=steel(n,p,grain*mix(.8,.45,key),tint);
      m+=tint*(.10+.20*max(0.,dot(n,normalize(vec3(-.35,.8,.55)))));
      m+=vec3(1.5,.62,.10)*glow_*(.55+.35*(1.-dot(d,d)*.5));
      m*=1.-.28*push;m*=1.-.45*smoothstep(u*.10,0.,e);
    }
    col=mix(col,m,cover);al=max(al,cover);
  }
  // the drop shadow of the whole plate on the race behind it
  float s=inside(p-vec2(0.,u*.9),part[0],look[0].y),fall=.55*smoothstep(u*2.2,0.,s)*(1.-al);
  ink=vec4(tone(col)*al,max(al,fall));
}`
)
const part = new Float32Array(MAX * 4),
  look = new Float32Array(MAX * 4)
// Draw the metal under root and every [data-metal] in it. unit: one rem in CSS pixels. Order in the document is order on the bench.
export function forge(canvas, root, s = Math.min(2, window.devicePixelRatio || 1)) {
  const at = root.getBoundingClientRect(),
    unit = parseFloat(getComputedStyle(document.documentElement).fontSize)
  if (!at.width) return false
  const w = Math.round(at.width * s),
    h = Math.round(at.height * s)
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w
    canvas.height = h
  }
  let n = 0
  const put = (kind, x, y, hw, hh, r, lit = 0, push = 0) => {
    if (n < MAX) {
      part.set([x * s, y * s, hw * s, hh * s], n * 4)
      look.set([kind, Math.min(r, hw, hh) * s, lit, push], n++ * 4)
    }
  }
  for (const e of [root, ...root.querySelectorAll('[data-metal]')]) {
    const q = e.getBoundingClientRect(),
      kind = KINDS[e.dataset.metal]
    if (!q.width) continue
    const x = q.left - at.left + q.width / 2,
      y = q.top - at.top + q.height / 2,
      hw = q.width / 2,
      hh = q.height / 2
    put(
      kind,
      x,
      y,
      hw,
      hh,
      unit * (kind === 1 ? 1.3 : kind === 3 ? 0.55 : kind === 4 ? 0.45 : 0.7),
      +e.dataset.lit || 0,
      e.classList.contains('down') ? 1 : 0
    )
    if (kind === 1)
      for (const i of [-1, 1])
        for (const j of [-1, 1])
          put(5, x + i * (hw - unit * 2.15), y + j * (hh - unit * 2.15), unit * 0.62, unit * 0.62, unit)
  }
  return draw(canvas, 'panel', { part, look, count: n, u: unit * s, zoom: 1, time: 0, mid: [0, 0] })
}

// ---- the gamepad. lit: 16 buttons, 0 to 1. sticks: left x, left y, right x, right y. pull: LT, RT
add(
  'pad',
  `
uniform float lit[16];uniform vec4 sticks;uniform vec2 pull;
float mat,which;
float prism(vec3 p,vec2 b,float h,float r){vec2 q=abs(p.xy)-b+r;float d=length(max(q,0.))+min(max(q.x,q.y),0.)-r;vec2 w=vec2(d,abs(p.z)-h)+.018;return min(max(w.x,w.y),0.)+length(max(w,0.))-.018;}
void take(inout float d,float e,float m,float w){if(e<d){d=e;mat=m;which=w;}}
float stick(vec3 p,vec2 t,inout float d,float w){
  float well=length(p.xy);
  float ring=length(vec2(well-.235,p.z-.235))-.026;take(d,ring,2.,-1.);
  vec3 q=p-vec3(0.,0.,.20);q.xz=rot(-t.x*.34)*q.xz;q.yz=rot(t.y*.34)*q.yz;
  float stem=max(length(q.xy)-.085,abs(q.z-.07)-.12);take(d,stem,4.,-1.);
  vec3 c=q-vec3(0.,0.,.215);vec2 e=vec2(length(c.xy)-.165,abs(c.z)-.040)+.028;float disc=min(max(e.x,e.y),0.)+length(max(e,0.))-.028;
  disc=max(disc,-(length(c-vec3(0.,0.,.30))-.285));
  take(d,disc,5.,w);return d;
}
float map(vec3 p){
  float d=9.;mat=1.;which=-1.;vec3 s=vec3(abs(p.x),p.yz);
  // the body: a milled block with two grips growing out of it, its face planed flat
  float block=box(p-vec3(0.,.11,0.),vec3(1.04,.46,.19),.14);
  float grip=length((s-vec3(1.10,.10,-.01)-clamp(dot(s-vec3(1.10,.10,-.01),vec3(.30,-.92,-.25)),0.,.74)*vec3(.30,-.92,-.25)))-.335;
  float body=smin(block,grip,.20);
  body=smax(body,s.z-.205,.05);
  body=smax(body,-(length(s-vec3(0.,-1.28,.0))-.95),.10);              // the waist between the grips
  d=body;mat=1.;
  if(s.y<-.13-.55*max(0.,.80-s.x)&&s.x>.62||s.z<-.02)mat=3.;                 // rubber in the hands
  // milled wells
  vec2 a=vec2(p.x+.725,p.y-.235),b=vec2(p.x-.325,p.y+.075),c=vec2(p.x+.325,p.y+.075),f=vec2(p.x-.725,p.y-.235);
  float wells=min(min(length(a)-.225,length(b)-.225),min(length(c)-.205,length(f)-.275));
  d=max(d,-max(wells,.165-p.z));
  if(wells<.0&&p.z<.19)mat=2.;
  stick(vec3(a,p.z-.02),sticks.xy,d,10.);stick(vec3(b,p.z-.02),sticks.zw,d,11.);
  // d-pad
  vec3 q=vec3(c,p.z-.20);float cross_=min(prism(q,vec2(.165,.056),.045,.02),prism(q,vec2(.056,.165),.045,.02));
  cross_=max(cross_,-(length(q-vec3(0.,0.,.20))-.175));
  float w=abs(q.x)>abs(q.y)?(q.x<0.?14.:15.):(q.y>0.?12.:13.);take(d,cross_,6.,w);
  // four face buttons, domed
  for(int i=0;i<4;i++){vec2 o=i==0?vec2(0.,-.165):i==1?vec2(.165,0.):i==2?vec2(-.165,0.):vec2(0.,.165);
    vec3 r=vec3(f-o,p.z-.20+.022*lit[i]);vec2 e=vec2(length(r.xy)-.080,abs(r.z)-.055)+.03;float k=min(max(e.x,e.y),0.)+length(max(e,0.))-.03;take(d,k,7.,float(i));}
  // view, start and a lamp in the middle
  for(int i=0;i<2;i++){float g=i==0?-1.:1.;vec3 r=vec3(p.x-g*.20,p.y-.26,p.z-.205);r.xy=rot(.35*g)*r.xy;float k=prism(r,vec2(.062,.028),.022,.026);take(d,k,4.,i==0?8.:9.);}
  vec3 h=vec3(p.x,p.y-.33,p.z-.20);take(d,length(h*vec3(1.,1.,2.))*.6-.045,8.,-1.);
  // shoulders and triggers along the upper edge
  for(int i=0;i<2;i++){float g=i==0?-1.:1.;vec3 r=vec3(p.x*g,p.yz)-vec3(.70,.565,-.03);r.xy=rot(.10)*r.xy;float k=box(r+vec3(0.,.020*lit[4+i],0.),vec3(.285,.062,.115),.045);take(d,k,4.,4.+float(i));
    float z=i==0?pull.x:pull.y;vec3 t=vec3(p.x*g,p.yz)-vec3(.735,.700-.045*z,-.20);t.xy=rot(.12)*t.xy;t.yz=rot(-.35-.35*z)*t.yz;float j=box(t,vec3(.185,.125,.10),.075);take(d,j,4.,6.+float(i));}
  return d;
}
vec3 normal(vec3 p){vec2 e=vec2(.0016,-.0016);float m=mat,w=which;vec3 n=e.xyy*map(p+e.xyy)+e.yyx*map(p+e.yyx)+e.yxy*map(p+e.yxy)+e.xxx*map(p+e.xxx);mat=m;which=w;return normalize(n);}
void main(){
  vec2 q=(gl_FragCoord.xy-size*.5)/zoom+mid;vec3 o,v=normalize(vec3(q,0.)-vec3(0.,0.,7.2));
  mat3 tilt=mat3(1.,0.,0.,0.,cos(.30),sin(.30),0.,-sin(.30),cos(.30));
  o=tilt*vec3(0.,0.,7.2);v=tilt*v;
  float t=5.6,d=1.;vec3 p;bool hit=false;float near=9.;
  for(int i=0;i<90;i++){p=o+v*t;d=map(p);near=min(near,d);if(d<.0012){hit=true;break;}t+=d*.85;if(t>9.)break;}
  if(!hit){float sh=smoothstep(.16,0.,near);ink=vec4(0.,0.,0.,.35*sh*sh);return;}
  float m=mat,w=which;vec3 n=normal(p);
  float ao=clamp(map(p+n*.12)/.12,0.,1.)*.55+clamp(map(p+n*.35)/.35,0.,1.)*.45;ao=.25+.75*ao;
  float l=w>=0.?lit[int(w+.5)]:0.;vec3 col,amber=vec3(1.,.50,.09);
  float grain=noise(vec2(p.x*7.,p.y*170.))-.5;
  if(m<1.5){vec3 g=normalize(n+vec3(0.,grain*.10,0.));col=shade(p,g,v,vec3(.62,.66,.72),.88,.30,ao);col*=.72+.2*grain;}
  else if(m<2.5)col=shade(p,n,v,vec3(.05,.055,.065),0.,.6,ao);
  else if(m<3.5){float k=smoothstep(.35,.5,length(fract(rot(.785)*p.xy*17.)-.5));col=shade(p,n,v,vec3(.060,.064,.072)*(1.-.4*k),0.,.75,ao);}
  else if(m<4.5)col=shade(p,n,v,mix(vec3(.34,.36,.41),amber,l),.85,.24,ao);
  else if(m<5.5)col=shade(p,n,v,mix(vec3(.085,.09,.10),amber*.8,l),.1,.45,ao);
  else if(m<6.5)col=shade(p,n,v,mix(vec3(.115,.12,.135),amber,l),.25,.35,ao);
  else if(m<7.5)col=shade(p,n,v,mix(vec3(.10,.105,.12),amber,l),.15,.16,ao)+env(reflect(v,n),.05)*.10;
  else col=vec3(.10,.42,.60)*(.6+.8*n.z)+env(reflect(v,n),.05)*.2;
  col+=amber*l*.55*(.6+.4*n.z);
  ink=vec4(tone(col),1.);
}`
)
export const pad = (canvas, view) => draw(canvas, 'pad', view)
