// How the power-ups look: the core you pick up. The seven things that come out of it are in kitfx.js, the rules in kit.js; this only reads race.kit.
//   const kit=new KitView(view)      in View.grid, after everything else has joined the scene
//   kit.reflect()                    before the frame is drawn: during the countdown it takes the pictures the chrome mirrors
//   kit.step()                       every 60 Hz tick, after race.step
//   kit.draw(t)                      once per frame. No allocation
//   kit.event(name,strength,i)       from View.event. i: whose it is, 0 the player
//   kit.dispose()
import * as T from 'three'
import { fbm, smooth, random, TAU, PI, sin, cos, abs, max, min, hypot } from './moonkit.js'
import { Seven } from './kitfx.js'
export { JETS } from './kitfx.js'

const TALL = 1.22,
  SIZE = 0.98,
  DECK = 0.32,
  FAR = 190,
  HOLD = 0.95 // centre above the road, radius, how far cores are drawn, how long a broken one flies
const FACE = 128 // pixels per side of a mirrored picture. DECK: the road lies this far above course.ground
export const PLASMA = [0.07, 0.76, 0.27] // ionised oxygen, the green of an aurora. Nothing else on the road has it: boosts are blue, gates cyan, cells and pads amber

// ---- Shapes ----
// One core: three machined rings, each in four arcs with a hair-line joint, their pivots, and a glass ball cut into shards.
// `hub` is the middle of the piece a vertex belongs to, for when it flies apart. part: 0 to 2 ring, 3 glass; along and across the band.
const RINGS = [
    [0.72, 0.088, 0.03],
    [0.595, 0.076, 0.027],
    [0.475, 0.066, 0.024],
  ],
  GLASS = 0.395
function coreShape() {
  const pos = [],
    nor = [],
    hub = [],
    part = []
  const put = (p, n, h, k) => {
    pos.push(...p)
    nor.push(...n)
    hub.push(...h)
    part.push(...k)
  }
  const quad = (a, b, c, d) => {
    for (const v of [a, b, c, a, c, d]) put(...v)
  }
  RINGS.forEach(([R, w, d], k) => {
    // Half a profile is enough to see it: broad outer face, 45 degree chamfers, inner face. [radius, across, normal radius, normal across]
    const e = 0.017,
      edge = [
        [R + d, w - e],
        [R + d - e, w],
        [R - d + e, w],
        [R - d, w - e],
        [R - d, e - w],
        [R - d + e, -w],
        [R + d - e, -w],
        [R + d, e - w],
      ]
    const N = 18,
      gap = 0.012
    for (let q = 0; q < 4; q++) {
      const from = (q * PI) / 2 + PI / 4 + gap / R,
        to = ((q + 1) * PI) / 2 + PI / 4 - gap / R,
        m = (from + to) / 2,
        h = [R * cos(m), R * sin(m), 0]
      const at = (a, [r, z], n) => [
        [r * cos(a), r * sin(a), z],
        [n[0] * cos(a), n[0] * sin(a), n[1]],
        h,
        [k, a * R, z / w, r > R ? 1 : -1],
      ]
      for (let i = 0; i < 8; i++) {
        const A = edge[i],
          B = edge[(i + 1) % 8],
          l = hypot(B[0] - A[0], B[1] - A[1]),
          n = [-(B[1] - A[1]) / l, (B[0] - A[0]) / l]
        for (let j = 0; j < N; j++) {
          const a = from + ((to - from) * j) / N,
            b = from + ((to - from) * (j + 1)) / N
          quad(at(a, A, n), at(b, A, n), at(b, B, n), at(a, B, n))
        }
      }
      for (const [a, s] of [
        [from, -1],
        [to, 1],
      ]) {
        const v = edge.map(([r, z]) => [
          [r * cos(a), r * sin(a), z],
          [-sin(a) * s, cos(a) * s, 0],
          h,
          [k, a * R, z / w, 0],
        ])
        for (let i = 1; i < 7; i++) (put(...v[0]), put(...v[i]), put(...v[i + 1]))
      }
    }
    // Pivots: a stub with a domed cap on either side, which carries the next ring
    if (k < 2) {
      const next = RINGS[k + 1][0] + RINGS[k + 1][2],
        y = k === 0
      for (const s of [-1, 1])
        for (const [r0, r1, rad] of [
          [next - 0.01, R - d + 0.004, 0.026],
          [R + d - 0.004, R + d + 0.022, 0.044],
        ]) {
          const M = 14,
            at = (u, r, n, rr) => {
              const c = cos(u) * r,
                z = sin(u) * r,
                p = y ? [s * rr, c, z] : [c, s * rr, z],
                o = y ? [s * n[0], cos(u) * n[1], sin(u) * n[1]] : [cos(u) * n[1], s * n[0], sin(u) * n[1]]
              return [p, o, y ? [s * R, 0, 0] : [0, s * R, 0], [k, 0, 0, 0]]
            }
          for (let i = 0; i < M; i++) {
            const a = (i * TAU) / M,
              b = ((i + 1) * TAU) / M
            quad(
              at(a, rad, [0, 1], r0),
              at(b, rad, [0, 1], r0),
              at(b, rad, [0.5, 0.85], r1 - 0.006),
              at(a, rad, [0.5, 0.85], r1 - 0.006)
            )
            put(...at(a, rad, [0.7, 0.7], r1 - 0.006))
            put(...at(b, rad, [0.7, 0.7], r1 - 0.006))
            put(...at(a, 0, [1, 0], r1))
          }
        }
    }
  })
  const ball = new T.IcosahedronGeometry(GLASS, 5).attributes.position,
    r = random(717),
    seeds = Array.from({ length: 26 }, () => {
      const z = r() * 2 - 1,
        a = r() * TAU,
        q = Math.sqrt(1 - z * z)
      return [q * cos(a), q * sin(a), z]
    })
  for (let i = 0; i < ball.count; i += 3) {
    const c = [0, 1, 2].map((j) => [ball.getX(i + j), ball.getY(i + j), ball.getZ(i + j)]),
      m = [0, 1, 2].map((j) => c[0][j] + c[1][j] + c[2][j])
    let best = -9,
      s
    for (const q of seeds) {
      const d = q[0] * m[0] + q[1] * m[1] + q[2] * m[2]
      if (d > best) {
        best = d
        s = q
      }
    }
    for (const v of c)
      put(
        v,
        v.map((x) => x / GLASS),
        s.map((x) => x * GLASS),
        [3, 0, 0, 0]
      )
  }
  return { position: [pos, 3], normal: [nor, 3], hub: [hub, 3], part: [part, 4] }
}
// Light: a pool on the road, a halo, a star that flashes on the chrome, and the flash of a break. kind in z
function lightShape() {
  const pos = []
  for (const k of [0, 1, 2, 3])
    for (const [x, y] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, -1],
      [1, 1],
      [-1, 1],
    ])
      pos.push(x, y, k)
  return { position: [pos, 3] }
}
function many(shape, n) {
  const g = new T.InstancedBufferGeometry()
  for (const k in shape) g.setAttribute(k, new T.Float32BufferAttribute(...shape[k]))
  const own = {}
  for (const k of ['iAt', 'iGo', 'iUp']) {
    own[k] = new T.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(T.DynamicDrawUsage)
    g.setAttribute(k, own[k])
  }
  g.instanceCount = 0
  return [g, own]
}
// Two channels of soft noise that repeat, for everything that boils
function boil() {
  const N = 128,
    d = new Uint8Array(N * N * 2),
    wrap = (f, x, y) => {
      const u = x / N,
        v = y / N,
        s = 8
      return (
        (f((x * s) / N, (y * s) / N) * (1 - u) + f((x * s) / N - s, (y * s) / N) * u) * (1 - v) +
        (f((x * s) / N, (y * s) / N - s) * (1 - u) + f((x * s) / N - s, (y * s) / N - s) * u) * v
      )
    }
  for (let i = 0; i < N * N; i++) {
    const x = i % N,
      y = (i / N) | 0,
      a = wrap((p, q) => fbm(p + 40, q + 40), x, y),
      b = wrap((p, q) => 1 - Math.min(1, abs(fbm(p * 1.4 + 80, q * 1.4 + 60)) * 4.2), x, y)
    d[i * 2] = 255 * smooth(-0.55, 0.55, a)
    d[i * 2 + 1] = 255 * max(0, min(1, b))
  }
  const t = new T.DataTexture(d, N, N, T.RGFormat)
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.minFilter = t.magFilter = T.LinearFilter
  t.needsUpdate = true
  return t
}

// ---- Shaders ----
// A real gimbal: each ring hangs in the one outside it.
const GIMBAL = `
mat3 rx(float a){float s=sin(a),c=cos(a);return mat3(1.,0.,0.,0.,c,s,0.,-s,c);}
mat3 ry(float a){float s=sin(a),c=cos(a);return mat3(c,0.,-s,0.,1.,0.,s,0.,c);}
mat3 gimbal(float k,float t){
  mat3 m=ry(t*.8)*rx(.42+.16*sin(t*.7));if(k<.5)return m;
  m=m*rx(t*1.5);if(k<1.5)return m;
  m=m*ry(t*2.1);if(k<2.5)return m;
  return ry(t*.35)*rx(.3);
}
mat3 about(vec3 n,float a){float s=sin(a),c=cos(a),o=1.-c;return mat3(o*n.x*n.x+c,o*n.x*n.y+n.z*s,o*n.z*n.x-n.y*s,o*n.x*n.y-n.z*s,o*n.y*n.y+c,o*n.y*n.z+n.x*s,o*n.z*n.x+n.y*s,o*n.y*n.z-n.x*s,o*n.z*n.z+c);}
`
// iAt: place, phase.  iGo: velocity after a break, seconds since the break or -1.  iUp: slope of the road x and z, height above it, how far it has closed again
const coreShader = {
  vertexShader: `${GIMBAL}
attribute vec4 part,iAt,iGo,iUp;attribute vec3 hub;uniform float time;
varying vec3 vW,vN,vO,vC;varying vec4 vPart;varying vec2 vState;varying float vPhase;
#include <fog_pars_vertex>
void main(){
  float k=part.x,t=time+iAt.w,b=iGo.w,open=b>=0.?b:0.;
  mat3 M=gimbal(k,t);
  vec3 p=position,n=normal,c=hub,out_=normalize(M*hub),go=vec3(0.);
  float rnd=fract(sin(dot(hub,vec3(12.9,78.2,37.7))+iAt.w)*43758.5),size=1.;
  if(b>=0.){
    // The joints let go: arcs spring outward and tumble, the glass goes faster and is gone sooner.
    float glass=step(2.5,k),e=1.-exp(-b*7.);
    mat3 S=about(normalize(vec3(rnd-.5,.5-fract(rnd*7.),.3)),b*(6.+9.*rnd)*mix(1.,1.8,glass));
    size=1.-smoothstep(mix(.5,.22,glass),mix(.95,.6,glass),b);
    p=c+S*(p-c)*size*mix(1.,.85,glass*e);n=S*n;
    go=iGo.xyz*b+out_*vec3(1.25,1.,1.25)*(mix(2.3,3.4,glass)*(.65+.7*rnd))*e+vec3(0.,1.5*e-3.8*b*b,0.);
  }else{
    // Standing again: the arcs come in from outside and lock
    float w=1.-iUp.w;go=out_*w*w*(1.1+.5*rnd);size=smoothstep(0.,.5,iUp.w);p=c*1.+(p-c)*size;if(k>2.5)p*=size;
  }
  vec3 local=M*p*${(SIZE / 0.75).toFixed(4)}+go;
  vec3 w=iAt.xyz+local;
  if(b>=0.)w.y=max(w.y,iAt.y-iUp.z+.06+dot(iUp.xy,local.xz));      // nothing falls through the road
  vW=w;vN=M*n;vO=position;vC=iAt.xyz;vPart=part;vState=vec2(b,iUp.z);vPhase=iAt.w;
  vec4 mvPosition=viewMatrix*vec4(w,1.);
  gl_Position=projectionMatrix*mvPosition;
  #include <fog_vertex>
}`,
  fragmentShader: `
uniform samplerCube scene_;uniform sampler2D boil;uniform float time,seen,night,cold;uniform vec3 stood,sun,key,plasma,lamp,kart,ink;
varying vec3 vW,vN,vO,vC;varying vec4 vPart;varying vec2 vState;varying float vPhase;
#include <fog_pars_fragment>
// What the chrome sees. The picture was taken in the middle of the row; rays that go down are bent to where they really meet the road.
vec3 around(vec3 R,float blur){
  vec3 d=R;float h=vW.y-(vC.y-vState.y);
  if(R.y<-.02){float l=min(h/-R.y,60.);d=mix(R,vW+R*l-stood,smoothstep(-.02,-.10,R.y)*0.+1.);}
  vec3 c=pow(texture(scene_,d,blur).rgb,vec3(2.2));
  c=mix(mix(vec3(.02),vec3(.10,.11,.13),smoothstep(-.2,.5,R.y)),c,seen);
  // The player's kart, as a soft red shape that swells as it comes
  vec3 k=kart-vW;float a=dot(k,R),q=length(k-R*a);
  if(a>0.)c=mix(c,ink*(.25+.75*max(0.,R.y*.5+.5)),(1.-smoothstep(.75,1.15,q))*.85);
  return c;
}
vec3 fire(float x){return mix(plasma*x*1.5,vec3(1.3)+plasma*.3,smoothstep(.55,1.10,x));}
void main(){
  vec3 N=normalize(vN),V=normalize(vW-cameraPosition);if(dot(N,V)>0.)N=-N;
  float ne=max(0.,-dot(N,V)),far=length(vW-cameraPosition),k=vPart.x;vec3 R=reflect(V,N),color;
  vec3 mid=vC-vW;
  if(k<2.5){
    // ---- Chrome ----
    float across=abs(vPart.z),px=fwidth(vPart.z)+.001,face=step(.5,vPart.w)*step(across,.80);
    float cut=(1.-smoothstep(.03,.03+px,abs(across-.40)))*step(.5,abs(vPart.w)),slot=(1.-smoothstep(.085,.085+px,across))*face;
    float tick=face*smoothstep(.50,.54,across)*(1.-smoothstep(.03,.06,abs(fract(vPart.y*13.)-.5)*.5))*smoothstep(26.,9.,far);
    vec3 F=mix(vec3(.80,.82,.85),vec3(1.),pow(1.-ne,5.));
    vec3 near=around(R,k*.35);
    // A little more contrast than nature: that is what makes chrome look like chrome. And a rim that stands off any background
    color=near*F*(1.05+1.1*smoothstep(.15,.9,max(near.r,max(near.g,near.b))));
    color+=(vec3(.30,.34,.38)+plasma*.35)*pow(1.-ne,3.)*(.55+.45*N.y)*mix(.55,1.,night)*(1.-cold);
    color*=1.-cold*(.35+.40*smoothstep(.75,.35,ne));                 // under Ganymede's aurora everything is green: there the rings draw a dark line round it
    // Sun: a hard glint and the sheen around it
    float rs=max(0.,dot(R,sun));color+=key*(pow(rs,420.)*9.+pow(rs,28.)*.30);
    // Headlamps come back out of it like from a road sign
    vec3 l=lamp-vW;float ll=length(l);color+=night*vec3(1.,.96,.88)*(pow(max(0.,dot(R,l/ll)),24.)*3.+.10*max(0.,dot(N,l/ll)))*exp(-ll*.035);
    // The ball in the middle, mirrored in the inner faces and lighting them
    float b=dot(mid,R),d=length(mid-R*max(b,0.));
    float ball=(b>0.?1.:0.)*(smoothstep(.37,.25,d)*1.25+exp(-max(0.,d-.28)*15.)*.35),lit=max(0.,dot(N,normalize(mid)));
    float alive=vState.x<0.?1.:exp(-vState.x*9.);
    color+=(fire(.30+.95*smoothstep(.20,.02,d))*ball+plasma*lit*lit*.06)*alive;
    color*=1.-.72*cut-.45*tick;
    // A slot in the outer face lets the light through: a bright line that says which way each ring turns
    float run=.55+.45*sin(vPart.y*9.-time*7.+k*2.);
    color=mix(color,fire(.45+.55*run)*(.35+.8*run)*mix(1.,.25,1.-alive),slot);
  }else{
    // ---- Plasma behind thick glass ----
    float fres=.045+.955*pow(1.-ne,5.),rs=max(0.,dot(R,sun));
    if(vState.x<0.){
      // A hollow ball: light bends going into the glass and again going into the gas. Near the edge it never gets in, but is
      // thrown back by the inner wall: that is the bright band in which road and sky stand bent.
      vec3 r=refract(V,N,1./1.46),o=-mid;float rad=${((GLASS * SIZE) / 0.75).toFixed(4)},rc=rad*.86,m=-dot(o,r),b2=dot(o,o)-m*m;
      vec3 p=o+r*(m-sqrt(max(rc*rc-b2,0.))),n=p/rc,g=refract(r,n,1.46),hot;
      if(dot(g,g)<.5){                                               // thrown back
        vec3 q=reflect(r,n),e=p+q*(sqrt(max(rad*rad-rc*rc+pow(dot(p,q),2.),0.))-dot(p,q)),x=refract(q,-e/rad,1.46);
        vec3 bent=around(dot(x,x)<.5?q:x,0.);float in_=smoothstep(.50,.30,ne);   // 0 at the inner wall, 1 at the outer edge
        hot=(bent*(1.1+1.6*smoothstep(.10,.6,dot(bent,vec3(.33))))+vec3(.010,.018,.015))*vec3(.72,.96,.84)*mix(.35,1.25,in_)+plasma*(.015+.42*pow(1.-ne,4.5)+.10*smoothstep(.50,.46,ne)*smoothstep(.42,.46,ne));
      }else{
        float c=-dot(p,g),chord=2.*max(c,0.);vec3 near=p+g*c;float h=length(near)/rc;   // h: how close to the middle this ray comes
        // Gas: almost dark, thicker in drifting banks
        vec3 s=abs(near+n*.2*rc);s/=s.x+s.y+s.z;vec2 g1=vec2(time*.05,time*.07);vec3 w=(p+near)*1.4;
        float bank=texture2D(boil,w.xy+g1).r*s.z+texture2D(boil,w.zy+g1+.3).r*s.x+texture2D(boil,w.xz-g1+.6).r*s.y;
        hot=plasma*(chord/rc)*(.016+.115*bank*bank*bank);
        hot+=around(g,2.)*vec3(.07,.14,.11);                         // what stands behind, smoked
        // Arcs from the heart to the glass. Each holds on to a spot, wanders, lets go and strikes somewhere else
        float a=0.,foot=0.;
        for(int i=0;i<7;i++){
          float k=float(i),b=time*(.55+.07*k)+vPhase+k*.37,id=floor(b),f=b-id;vec3 z=fract(sin(vec3(id,id+3.1,id+7.7)*vec3(12.99,78.23,37.72)+k*vec3(4.1,9.7,2.3))*4375.85)*2.-1.;
          vec3 d=normalize(z+.35*sin(time*vec3(.9,1.3,1.1)+k*2.)+vec3(.001));
          float dg=dot(d,g),u=clamp((dot(p,d)-dot(p,g)*dg)/max(1.-dg*dg,.02),0.,rc),t=max(u*dg-dot(p,g),0.);
          vec3 bend=cross(d,vec3(.36,.8,.48))*sin(u/rc*7.+time*5.+k*3.)+cross(d,vec3(.8,-.36,.48))*sin(u/rc*13.-time*8.+k);
          vec3 on=d*u+bend*rc*.045*smoothstep(0.,.35,u/rc);float q=length(p+g*t-on)/rc,live=smoothstep(0.,.06,f)*smoothstep(1.,.82,f)*(.75+.25*sin(time*31.+k*5.));
          a+=(exp(-q*q*1900.)*1.5+exp(-q*22.)*.20)*live*(1.-.35*u/rc);
          float e=length(p-d*rc)/rc;foot+=(exp(-e*e*90.)+.35*exp(-e*9.))*live;
        }
        hot+=mix(plasma*1.25,vec3(.80,1.,.90),smoothstep(.35,1.3,a))*a*1.25+mix(plasma,vec3(.8,1.,.9),.35)*foot*.42;
        // The heart
        float heart=exp(-h*h*70.);hot+=vec3(1.7,1.9,1.75)*heart*heart*2.2+mix(plasma,vec3(.7,1.,.85),.45)*heart*1.3+plasma*exp(-h*5.)*.55;
        // In the distance all of it runs together: as bright as a lamp
        float deep=sqrt(max(0.,1.-h*h));hot=mix(hot,fire(.26+.40*deep+.55*heart)*1.45,smoothstep(7.,21.,far));hot=mix(hot,vec3(1.15,1.3,1.25)*(deep*deep*1.1+.05),cold*.62*smoothstep(7.,21.,far));
        hot+=vec3(.55,.75,.72)*heart*cold;
      }
      color=mix(hot,around(R,0.),fres);
      vec3 l=normalize(sun*.9+vec3(0.,.55,0.)+normalize(cameraPosition-vC)*.9);
      float hi=max(0.,dot(N,l));color+=vec3(1.,.99,.96)*(pow(hi,2600.)*5.+pow(hi,420.)*.55+pow(hi,40.)*.05);   // one sharp highlight
    }else{                                                          // a shard: clear, bright at its edges
      fres=.30+.70*pow(1.-ne,2.);color=(plasma*(.10+.9*pow(1.-ne,2.))*exp(-vState.x*4.)+vec3(.012,.02,.02))*(1.-fres*.7)+around(R,0.)*fres*1.3;
      color+=key*(pow(rs,700.)*10.+pow(rs,60.)*.25);
    }
    vec3 l=normalize(lamp-vW);color+=night*vec3(1.,.96,.88)*pow(max(0.,dot(R,l)),120.)*1.2;
  }
  color=max(color,0.);color=mix(color,1.-exp(-color*1.35),.75);   // roll off, so highlights keep a shape
  gl_FragColor=vec4(color,1.);
  #include <colorspace_fragment>
  #include <fog_fragment>
}`,
}
const lightShader = {
  vertexShader: `${GIMBAL}
attribute vec4 iAt,iGo,iUp;uniform float time;
varying vec2 vQ;varying float vKind,vPower,vAge;varying vec3 vA,vB,vD;
#include <fog_pars_vertex>
void main(){
  float k=position.z,t=time+iAt.w,b=iGo.w,on=b<0.?smoothstep(.35,1.,iUp.w):0.;
  vQ=position.xy;vKind=k;vAge=b;vPower=on*(.93+.07*sin(t*9.)*sin(t*5.3));vA=vB=vD=vec3(0.);
  vec3 w=iAt.xyz;vec4 mvPosition;
  if(k<.5){                                                          // on the road
    vec2 q=position.xy*3.2;w.xz+=q;w.y+=-iUp.z+.07+dot(iUp.xy,q);
    vA=gimbal(0.,t)[2];vB=gimbal(1.,t)[2];vD=gimbal(2.,t)[2];
    if(b>=0.)vPower=exp(-b*6.);
    mvPosition=viewMatrix*vec4(w,1.);
  }else{
    float away=length(iAt.xyz-cameraPosition),size=k<1.5?1.5*max(1.,away/38.):k<2.5?.62:4.2*(1.-exp(-max(b,0.)*16.))+.8;
    if(k>1.5&&k<2.5){                                               // the star sits where the outer ring faces us, and turns up now and then
      float beat=t*.55,n=floor(beat),f=fract(beat);vPower*=pow(max(0.,sin(f*3.1416)),18.);
      w+=gimbal(0.,t)*vec3(cos(n*2.4),sin(n*2.4),0.)*${RINGS[0][0]};
    }
    if(k<1.5)vPower*=1.+1.4*smoothstep(12.,60.,away);
    if(k<1.5&&b>=0.){                                               // the plasma is drawn into whoever broke it
      float u=smoothstep(0.,.30,b);w+=iGo.xyz*b*${(1 / 0.72).toFixed(4)}+vec3(0.,-.25*u,0.);size=mix(1.5,.5,u);vPower=2.6*(1.-smoothstep(.16,.36,b));
    }
    if(k>2.5){w+=iGo.xyz*max(b,0.)*1.3;vPower=b<0.?0.:exp(-b*9.)*1.2;}
    mvPosition=viewMatrix*vec4(w,1.);
    mvPosition.xy+=position.xy*size*(vPower>.002?1.:0.);
    mvPosition.xyz*=1.-(k>2.5?3.4:.95)/max(5.,length(mvPosition.xyz));       // in front of the rings, at the same place on the screen
  }
  if(vPower<=.002&&k>.5)mvPosition.xyz=vec3(0.,0.,9.);
  gl_Position=projectionMatrix*mvPosition;
  #include <fog_vertex>
}`,
  fragmentShader: `
uniform vec3 plasma;uniform float night,cold;varying vec2 vQ;varying float vKind,vPower,vAge;varying vec3 vA,vB,vD;
#include <fog_pars_fragment>
void main(){
  float r=length(vQ),edge=max(0.,1.-r);vec4 o=vec4(0.);
  if(vKind<.5){
    // Light from the ball, cut by the shadows of the three turning rings, with the dark patch under the whole thing
    float d=r*3.2,h=${TALL.toFixed(2)},fall=h*h*h/pow(h*h+d*d,1.5);vec3 l=normalize(vec3(vQ.x*3.2,-h,vQ.y*3.2));
    float bars=smoothstep(.04,.17,abs(dot(l,vA)))*smoothstep(.04,.18,abs(dot(l,vB)))*smoothstep(.05,.19,abs(dot(l,vD)));
    float p=fall*(.22+.78*bars)*smoothstep(0.,.4,edge);
    o.rgb=mix(plasma,vec3(1.),.22*p)*p*mix(.80,.85,night)*vPower;
    o.a=.50*smoothstep(1.05,.15,d)*vPower;
  }else if(vKind<1.5)o.rgb=mix(plasma,vec3(.75,.95,.95),cold*.7)*(edge*edge*edge*.20+pow(edge,9.)*.22)*vPower;
  else if(vKind<2.5){
    vec2 q=abs(vQ);float s=max(exp(-q.y*70.)*max(0.,1.-q.x),exp(-q.x*70.)*max(0.,1.-q.y));
    o.rgb=vec3(.92,.97,1.)*(s*s*1.6+pow(edge,14.)*1.4)*vPower;
  }else{
    o.rgb=mix(plasma,vec3(1.),.5)*(pow(edge,3.)*1.5+pow(edge,10.)*1.5)*vPower;
  }
  o.rgb=max(o.rgb,0.);o.rgb=1.-exp(-o.rgb*1.25);
  #ifdef USE_FOG
    o*=1.-smoothstep(fogNear,fogFar,vFogDepth);
  #endif
  gl_FragColor=o;
}`,
}
const ROW = 9 // cores closer together than this along the road share a picture

export class KitView {
  constructor(view) {
    const { scene, race, c } = (this.view = view)
    this.race = race
    this.kit = race.kit
    const k = this.kit.cores,
      car = view.cars[0].uniforms,
      n = 12
    // Slope and height never change, so ask the ground once
    this.cores = k.map((q) => ({
      x: q.x,
      z: q.z,
      y: c.ground(q.x, q.z) + DECK + TALL,
      gx: (c.ground(q.x + 1, q.z) - c.ground(q.x - 1, q.z)) / 2,
      gz: (c.ground(q.x, q.z + 1) - c.ground(q.x, q.z - 1)) / 2,
      back: q.back,
      gone: -9,
      vx: 0,
      vy: 0,
      vz: 0,
      home: q.back <= race.time ? -9 : q.back,
      row: 0,
    }))
    this.rows = []
    this.cores.forEach((q, i) => {
      let r = this.rows.find((r) => abs(r.s - k[i].s) < ROW)
      if (!r)
        this.rows.push((r = { s: k[i].s, x: 0, y: 0, z: 0, n: 0, cube: mirror(), face: 0, shown: false }))
      q.row = r
      r.x += q.x
      r.y += q.y
      r.z += q.z
      r.n++
    })
    for (const r of this.rows) {
      r.x /= r.n
      r.y /= r.n
      r.z /= r.n
    }
    this.time = { value: 0 }
    const own = (this.u = {
      time: this.time,
      scene_: { value: this.rows[0]?.cube },
      boil: { value: boil() },
      seen: { value: 0 },
      night: { value: c.data.night ? 1 : 0 },
      cold: { value: race.field ? 1 : 0 },
      stood: { value: new T.Vector3() },
      sun: car.sun,
      key: car.key,
      plasma: { value: new T.Vector3(...PLASMA) },
      lamp: { value: new T.Vector3() },
      kart: { value: new T.Vector3() },
      ink: car.team,
    })
    const make = (s, o) => {
      const m = new T.ShaderMaterial({ ...s, fog: true, ...o })
      m.uniforms = { ...T.UniformsUtils.clone(T.UniformsLib.fog), ...own }
      return m
    }
    const [g, ga] = many((this.shape = coreShape()), n),
      [l, la] = many(lightShape(), n)
    this.body = new T.Mesh(g, make(coreShader, { side: T.DoubleSide }))
    this.glow = new T.Mesh(
      l,
      make(lightShader, {
        transparent: true,
        side: T.DoubleSide,
        depthWrite: false,
        blending: T.CustomBlending,
        blendSrc: T.OneFactor,
        blendDst: T.OneMinusSrcAlphaFactor,
      })
    )
    this.own = [ga, la]
    this.max = n
    for (const m of [this.body, this.glow]) {
      m.frustumCulled = false
      m.userData.raw = true
    } // raw: bent with the ground like everything else, but not lit twice
    this.glow.renderOrder = 3
    this.parts = [this.body, this.glow]
    scene.add(...this.parts)
    this.cam = new T.PerspectiveCamera(-90, 1, 0.2, 600)
    this.now = 0
    this.seven = new Seven(this)
  }
  // Six pictures per row, one a frame while the lights count down. Drawn into a corner of the canvas and copied, so that no material needs a second program.
  reflect() {
    if (!this.met) {
      this.met = true
      return
    } // a road's shadow map has nothing in it before its first own frame, and GL refuses to read it
    const row = this.rows.find((r) => r.face < 6)
    if (!row) return
    const { gl, scene, sky, noSky, cam } = this.view,
      ctx = gl.getContext(),
      q = this.cam,
      ratio = gl.getPixelRatio(),
      f = row.face++,
      hide = this.view.cars
    q.position.set(row.x, row.y, row.z)
    q.up.set(0, f === 2 ? 0 : f === 3 ? 0 : 1, f === 2 ? -1 : f === 3 ? 1 : 0)
    q.lookAt(row.x + [1, -1, 0, 0, 0, 0][f], row.y + [0, 0, 1, -1, 0, 0][f], row.z + [0, 0, 0, 0, 1, -1][f])
    q.updateMatrixWorld()
    const was = hide.map((m) => m.root.visible)
    for (const m of hide) m.root.visible = m.shade.visible = false
    for (const p of this.parts) p.visible = false
    gl.setViewport(0, 0, FACE / ratio, FACE / ratio)
    gl.setScissor(0, 0, FACE / ratio, FACE / ratio)
    gl.setScissorTest(true)
    gl.clear()
    if (!noSky) sky.draw(q, this.now)
    gl.render(scene, q)
    gl.initTexture(row.cube)
    gl.state.bindTexture(ctx.TEXTURE_CUBE_MAP, gl.properties.get(row.cube).__webglTexture)
    ctx.copyTexSubImage2D(ctx.TEXTURE_CUBE_MAP_POSITIVE_X + f, 0, 0, 0, 0, 0, FACE, FACE)
    if (f === 5) ctx.generateMipmap(ctx.TEXTURE_CUBE_MAP)
    gl.setScissorTest(false)
    gl.setViewport(0, 0, this.view.w, this.view.h)
    gl.clear()
    for (const p of this.parts) p.visible = true
    hide.forEach((m, i) => {
      m.root.visible = m.shade.visible = was[i]
    })
  }
  step() {
    const { race, kit } = this,
      t = race.time
    for (let i = 0; i < this.cores.length; i++) {
      const q = this.cores[i],
        b = kit.cores[i].back
      if (b === q.back) continue
      q.back = b
      if (b <= t) continue
      // Somebody took it: the pieces fly along with whoever did
      let best = 1e9,
        who = race.player
      for (let j = -1; j < race.cars.length; j++) {
        const k = j < 0 ? race.player : race.cars[j],
          d = this.seven.dx(k.x - q.x) ** 2 + (k.z - q.z) ** 2
        if (d < best) {
          best = d
          who = k
        }
      }
      q.gone = t
      q.home = b
      q.vx = who.vx * 0.72
      q.vz = who.vz * 0.72
      q.vy = 1.6
      this.seven.fx.emit(
        'core',
        q.x + this.seven.dx(who.x - q.x) * 0.6,
        q.y + 0.35,
        q.z * 0.4 + who.z * 0.6,
        who.vx,
        0,
        who.vz,
        who === race.player ? 46 : 14,
        1,
        q.y - TALL
      )
    }
    this.seven.step()
  }
  event(name, strength, i) {
    this.seven.event(name, strength, i)
  }
  draw(t) {
    const { race, view } = this,
      p = race.player,
      now = race.time,
      u = this.u
    this.now = t
    let n = 0,
      near = 1e9,
      row = null
    for (const q of this.cores) {
      const d = this.seven.dx(q.x - p.x) ** 2 + (q.z - p.z) ** 2
      if (d > FAR * FAR) continue
      if (d < near) {
        near = d
        row = q.row
      }
      const age = now - q.gone,
        broken = age < HOLD && age >= 0,
        close = broken ? 0 : min(1, max(0, (now - q.home) / 0.55 + 1))
      if ((!broken && (close <= 0 || now < q.home - 0.55)) || n >= this.max) continue
      for (const o of this.own) {
        const a = o.iAt.array,
          g = o.iGo.array,
          s = o.iUp.array,
          i = n * 4
        a[i] = this.seven.by(q.x)
        a[i + 1] = q.y + (broken ? 0 : 0.07 * sin(t * 2.1 + q.x))
        a[i + 2] = q.z
        a[i + 3] = (q.x * 7.3 + q.z * 3.1) % 40
        g[i] = q.vx
        g[i + 1] = q.vy
        g[i + 2] = q.vz
        g[i + 3] = broken ? age : -1
        s[i] = q.gx
        s[i + 1] = q.gz
        s[i + 2] = TALL + a[i + 1] - q.y
        s[i + 3] = close
      }
      n++
    }
    this.body.geometry.instanceCount = this.glow.geometry.instanceCount = n
    this.time.value = t % 1000
    u.lamp.value.set(p.x + 1.2 * sin(p.a), p.y + 1, p.z - 1.2 * cos(p.a))
    if (this.view.c.turn && !this.dusk)
      this.view.scene.traverse((o) => {
        this.dusk ??= o.material?.uniforms?.uDusk
      }) // Juniper Heights turns dark on the way; its lens leaves this in every material
    u.night.value = this.dusk ? this.dusk.value.w : this.view.c.data.night ? 1 : 0
    this.seven.draw(t)
    if (!n) return
    for (const o of this.own) for (const k in o) o[k].needsUpdate = true
    u.scene_.value = row.cube
    u.seen.value = row.face > 5 ? 1 : 0
    u.stood.value.set(this.seven.by(row.x), row.y, row.z)
    u.kart.value.set(p.x, p.y + 0.75, p.z)
  }
  dispose() {
    this.seven.dispose()
    for (const r of this.rows) r.cube.dispose()
    this.u.boil.value.dispose()
    for (const p of this.parts) {
      p.parent?.remove(p)
      p.geometry.dispose()
      p.material.dispose()
    }
  }
}
function mirror() {
  const blank = new Uint8Array(FACE * FACE * 4),
    t = new T.CubeTexture(Array.from({ length: 6 }, () => new T.DataTexture(blank, FACE, FACE)))
  t.format = T.RGBAFormat
  t.generateMipmaps = true
  t.minFilter = T.LinearMipmapLinearFilter
  t.magFilter = T.LinearFilter
  t.needsUpdate = true
  return t
}
