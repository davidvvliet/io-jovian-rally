// Juniper Heights, the second airlock from inside: the covered way from under the hull up to the lawn. Enamel panels with rivets, lockers, pressure gauges, round windows into the
// engineers' rooms, pipes along the slope of the roof, two amber lamps that turn while the air comes in, and the daylight of the town at its upper end.
//   lock(...)   its inner skin (one mesh, all of it painted), the breath of air from its nozzles (one mesh), where the lamps are
//   LOCK        the cut across it: how high it is, how wide its ceiling. juniper-outside.js hangs frames, pipes and lamps on it
import * as T from 'three'
import { matter } from './juniper-light.js'
const { sin, cos, hypot, round } = Math,
  f = (x, n = 4) => x.toFixed(n)
export const LOCK = { high: 6.9, wall: 4.9, roof: 0.62 }
// r: the strip, from metre u0 to u1, W(u): metres from the middle to the wall, pt(r,u,q,y): a point on it, BAY: metres from frame to frame
export function lock(r, u0, u1, W, pt, BAY, u) {
  const H = LOCK.high,
    K = LOCK.wall,
    p = [],
    n = [],
    at = [],
    face = [],
    ix = [],
    N = round((u1 - u0) / 2.2),
    step = (u1 - u0) / N,
    L = u1 - u0
  const cut = (w) => [
      [
        [-w + 0.1, -0.4],
        [-w - 0.25, 1],
      ],
      [
        [-w - 0.25, 1],
        [-w - 0.5, K],
      ],
      [
        [-w - 0.5, K],
        [-w * LOCK.roof, H],
      ],
      [
        [-w * LOCK.roof, H],
        [w * LOCK.roof, H],
      ],
      [
        [w * LOCK.roof, H],
        [w + 0.5, K],
      ],
      [
        [w + 0.5, K],
        [w + 0.25, 1],
      ],
      [
        [w + 0.25, 1],
        [w - 0.1, -0.4],
      ],
    ],
    KIND = [0, 1, 2, 3, 2, 1, 0]
  for (let k = 0; k < 7; k++) {
    let was = -1
    for (let i = 0; i <= N; i++) {
      const U = u0 + i * step,
        w = W(U),
        [A, B] = cut(w)[k],
        l = hypot(B[0] - A[0], B[1] - A[1]),
        a = pt(r, U, A[0], A[1]),
        b = pt(r, U, B[0], B[1]),
        h = r.point(U, 0, {}).a,
        nx = (B[1] - A[1]) / l,
        ny = -(B[0] - A[0]) / l,
        base = p.length / 3
      for (const [q, v] of [
        [a, k < 3 ? 0 : l],
        [b, k < 3 ? l : 0],
      ]) {
        p.push(...q)
        n.push(nx * cos(h), ny, nx * sin(h))
        at.push(k === 3 ? (q === a ? -l / 2 : l / 2) : v, U - u0)
        face.push(KIND[k], k < 3 ? -1 : 1)
      }
      if (was >= 0) ix.push(was, base, was + 1, was + 1, base, base + 1)
      was = base
    }
  }
  // its front faces look inwards
  {
    const v = (i) => p.slice(i * 3, i * 3 + 3),
      [a, b, c] = [v(ix[0]), v(ix[1]), v(ix[2])],
      e = [0, 1, 2].map((i) => b[i] - a[i]),
      g = [0, 1, 2].map((i) => c[i] - a[i]),
      x = [e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0]]
    if (x[0] * n[0] + x[1] * n[1] + x[2] * n[2] < 0)
      for (let i = 0; i < ix.length; i += 3) {
        const t = ix[i]
        ix[i] = ix[i + 1]
        ix[i + 1] = t
      }
  }
  const bays = round(L / BAY),
    lamps = [u0 + BAY * 1.5, u0 + BAY * (bays - 1.5)].map((U) => new T.Vector3(...pt(r, U, 0, H - 0.55)))
  const g = new T.BufferGeometry(),
    set = (k, a, s) => g.setAttribute(k, new T.Float32BufferAttribute(a, s))
  set('position', p, 3)
  set('normal', n, 3)
  set('at', at, 2)
  set('face', face, 2)
  g.setIndex(ix)
  const skin = new T.Mesh(
    g,
    matter(
      'lock',
      { ...u, uLamps: { value: lamps } },
      {
        attrs: 'attribute vec2 at,face;',
        vary: 'varying vec2 vAt,vFace;',
        vert: 'vAt=at;vFace=face;',
        options: { side: T.DoubleSide },
        head: `uniform sampler2D uGrain;uniform float uTime;uniform vec3 uLamps[2];
    float box(vec2 p,vec2 h,float r){vec2 d=abs(p)-h+r;return length(max(d,0.))+min(max(d.x,d.y),0.)-r;}
    float hash(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*4375.5);}
    // a panel held by rivets: its colour, a dark joint round it, a lit upper edge
    void panel(inout vec3 c,vec2 p,vec2 h,vec3 paint,float w){float d=box(p,h,.16);c=mix(c,paint,smoothstep(w,-w,d));c*=1.-.62*smoothstep(.035+w,.0,abs(d))*clamp(.07/w,0.,1.);c*=1.+.30*smoothstep(.10+w,.04,abs(d+.09))*step(h.y-.35,p.y)*step(w,.1);
      vec2 e=h-abs(p);float m=min(e.x,e.y),along=e.x<e.y?p.y:p.x;c*=1.-.45*smoothstep(.045+w,.02,length(vec2(m-.17,(fract(along/.46)-.5)*.46)))*step(w,.05)*step(d,0.);}`,
        body: `
    float k=vFace.x,v=vAt.x,s=vAt.y,w=max(length(fwidth(vAt))*.7,.003),bay=floor(s/${f(BAY)}),t=(fract(s/${f(BAY)})-.5)*${f(BAY)},id=hash(vec2(bay,vFace.y+3.)),eve=smoothstep(.1,.7,Eve(vP.x)),home=smoothstep(${f(L - 20)},${f(L)},s),lamp=0.;
    vec4 g=texture2D(uGrain,vec2(s*.11,v*.23)+bay*.37),g2=texture2D(uGrain,vec2(s*.031,v*.05));vec3 cream=vec3(.40,.355,.265),teal=vec3(.055,.215,.205),sun=vec3(.60,.30,.04),steel=vec3(.17,.172,.17);
    if(k<.5){                                                    // the sill: poured in cream, yellow and black where the doors close
      c=vec3(.30,.268,.205)*(.84+.24*g.a);c=mix(c,teal,smoothstep(w,-w,abs(v-1.12)-.10));float e=min(s,${f(L)}-s),x=(s+v*.9)*1.1,z=smoothstep(w,-w,e-5.);c=mix(c,mix(sun*(.9+.2*g.a),vec3(.035),smoothstep(-w*1.4,w*1.4,abs(fract(x)-.5)-.25)),z);
      c*=1.-.45*smoothstep(.045+w,.0,abs(fract(s/${f(BAY)}+.5)-.5)*${f(BAY)})*clamp(.09/w,0.,1.);c*=1.-.35*smoothstep(.5,.0,v)*g2.a;}
    else if(k<1.5){                                             // the wall, 3.9 m high: a kick plate, a row of lockers or enamel, a row of what a lock needs
      c=steel*(.8+.4*g.a);
      vec3 low=id>.66?sun:teal;panel(c,vec2(t,v-1.10),vec2(${f(BAY / 2 - 0.34)},.62),low*(.84+.24*g.b),w);
      panel(c,vec2(t,v-2.76),vec2(${f(BAY / 2 - 0.34)},.92),cream*(.86+.22*g.a),w);
      if(id<.33){float l=abs(fract(t/1.15+.5)-.5)*1.15;c*=1.-.55*smoothstep(.022+w,.0,.575-l)*step(abs(v-1.1),.52)*step(abs(t),2.3);                    // lockers: doors, slits, handles
        vec2 q=vec2((fract(t/1.15+.5)-.5)*1.15,v-1.42);c*=1.-.7*step(abs(t),2.3)*smoothstep(w,-w,abs(q.x)-.26)*smoothstep(w,-w,abs(q.y)-.12)*smoothstep(.2+w*12.,.2-w*12.,abs(fract(q.y*14.)-.5));
        c=mix(c,vec3(.55,.52,.44),step(abs(t),2.3)*smoothstep(w,-w,box(q-vec2(.34,-.36),vec2(.035,.13),.03)));}
      if(id<.38){                                               // three gauges: the needles climb together, that is the air coming in
        vec2 q=vec2((fract(t/1.3+.5)-.5)*1.3,v-2.82);float on=step(abs(t),1.95),d=length(q),a=atan(q.x,q.y),i=floor(t/1.3+.5),fill=fract(uTime*.16+i*.07);
        c=mix(c,vec3(.10,.10,.10),on*smoothstep(w,-w,d-.50));c=mix(c,vec3(.62,.56,.42),on*smoothstep(w,-w,abs(d-.47)-.035));float dial=on*smoothstep(w,-w,d-.41);vec3 F=vec3(.70,.66,.54);
        F=mix(F,vec3(.62,.10,.03),smoothstep(w,-w,abs(d-.33)-.035)*step(1.35,a)*step(a,2.3));F=mix(F,vec3(.05,.24,.22),smoothstep(w,-w,abs(d-.33)-.035)*step(-2.3,a)*step(a,1.3));
        F*=1.-.8*smoothstep(w,-w,abs(d-.27)-.05)*smoothstep(.10+w*4.,.10-w*4.,abs(fract(a*2.2)-.5))*step(abs(a),2.35);float n_=mix(-2.2,2.2,smoothstep(0.,.8,fill)*smoothstep(1.,.93,fill));vec2 h_=vec2(sin(n_),cos(n_));
        F=mix(F,vec3(.03),smoothstep(w,-w,abs(q.x*h_.y-q.y*h_.x)-.016)*step(-.06,dot(q,h_))*step(d,.33));F=mix(F,vec3(.03),smoothstep(w,-w,d-.05));c=mix(c,F,dial);glow+=dial*F*vec3(1.,.82,.52)*(.50+.6*eve);
      }else if(id<.72){                                         // two round windows into a lit room, a shelf with things on it
        vec2 q=vec2(abs(t)-1.15,v-2.80);float d=length(q);c=mix(c,vec3(.50,.47,.39)*(.9+.2*g.a),smoothstep(w,-w,d-.74));c*=1.-.5*smoothstep(.03+w,.0,abs(d-.74));
        float b=atan(q.x,q.y)/6.2832*10.;c*=1.-.6*smoothstep(.055+w,.03,length(vec2(d-.655,(fract(b)-.5)*.41)))*step(w,.05);float in_=smoothstep(w,-w,d-.56);
        vec2 z=q-vec2(dot(V.xz,vec2(N.z,-N.x)),V.y)/max(dot(V,N),.25)*.45;vec3 room=mix(vec3(.62,.34,.13),vec3(.95,.62,.28),smoothstep(-.6,.7,z.y));room*=1.-.75*step(abs(z.y+.12),.035);float n_=floor(z.x*2.1+id*3.);
        room*=1.-.7*step(abs(fract(z.x*2.1+id*3.)-.5),.22)*step(-.09,z.y)*step(z.y,.10+.22*hash(vec2(n_,bay)));
        c=mix(c,room*.25,in_);glow+=in_*room*(.62+.45*eve);c*=1.-.6*in_*smoothstep(.05+w,.0,abs(d-.56));
      }else{                                                    // louvres, and a hatch with a wheel
        vec2 q=vec2(t+1.2,v-2.78);float lou=box(q,vec2(1.05,.62),.08);c=mix(c,vec3(.05,.052,.055)+vec3(.20,.19,.16)*mix(smoothstep(.15,.9,fract(v*5.)),.5,clamp(w*12.-.4,0.,1.)),smoothstep(w,-w,lou));c*=1.-.5*smoothstep(.03+w,.0,abs(lou));
        q=vec2(t-1.35,v-2.78);float d=length(q),e=box(q,vec2(.78,.72),.2);c=mix(c,sun*.9,smoothstep(w,-w,e));c*=1.-.6*smoothstep(.03+w,.0,abs(e));float a=atan(q.y,q.x);
        c=mix(c,vec3(.55,.53,.46),smoothstep(w,-w,min(abs(d-.40)-.045,max(d-.40,abs(sin(a*2.5+id*9.))*d-.032))));}
      float drip=smoothstep(.42,.75,texture2D(uGrain,vec2(s*.42,v*.02)).a)*smoothstep(3.9,.6,v);c*=1.-.20*drip;c*=mix(.70,1.,smoothstep(.0,.5,v));lamp=exp(-v*.42)*.75+exp(-(3.9-v)*.55)*.55;}
    else if(k<2.5){                                             // the slope behind the pipes: ribbed sheet
      float rib=abs(fract(s*2.6)-.5)*2.,b=smoothstep(.0,.25,w*2.6);c=vec3(.19,.182,.155)*(.85+.25*g.a)*mix(.72+.40*smoothstep(.2,.8,rib),.95,b);lamp=.55;}
    else{                                                       // the ceiling: panels, two rows of lights behind milk glass
      c=steel*.8;panel(c,vec2(abs(v)-2.9,t),vec2(.92,${f(BAY / 2 - 0.34)}),cream*(.84+.22*g.a),w);panel(c,vec2(v,t),vec2(.62,${f(BAY / 2 - 0.34)}),teal*(.9+.2*g.b),w);
      float d=box(vec2(abs(v)-1.28,t),vec2(.36,${f(BAY / 2 - 0.62)}),.34);c=mix(c,vec3(.55,.52,.44),smoothstep(w,-w,d-.09));float on=smoothstep(w,-w,d);c=mix(c,vec3(.8),on);glow+=on*vec3(1.35,1.06,.70)*(.95+.35*eve)*(.86+.14*smoothstep(.0,-.30,d));lamp=.35;}
    vec3 warm=vec3(1.,.74,.44);glow+=c*warm*(.20+lamp*(.42+.35*eve))*(1.-.35*smoothstep(1.6,2.9,abs(t)));
    // the two lamps turn: a narrow beam to either side, brighter the nearer
    for(int i=0;i<2;i++){vec3 d=vP-uLamps[i];float l=length(d),a=uTime*4.2+float(i)*1.4,b=abs(dot(normalize(d.xz+vec2(1e-4)),vec2(sin(a),cos(a))));glow+=(c+.05)*vec3(2.6,1.02,.13)*(pow(b,26.)*2.4/(1.+l*l*.045)+.16/(1.+l*l*.25));}
    // where the way ends stands the light of the town
    glow+=c*mix(vec3(.62,.66,.58),vec3(.40,.27,.15),eve)*home*home*(1.7-.7*N.y);wet=.22;`,
      }
    )
  )
  skin.name = 'lock'
  // The breath of the lock: from every second frame a fan of mist down the wall
  const P = [],
    Q = [],
    I = []
  for (let b = 0; b < bays - 1; b++) {
    const e = b % 2 ? 1 : -1,
      U = u0 + BAY * (b + 1),
      i = P.length / 3,
      w = W(U)
    for (const [s, v] of [
      [-1, 0],
      [1, 0],
      [-1, 1],
      [1, 1],
    ]) {
      P.push(...pt(r, U + s * (0.25 + 1.9 * v), e * (w + 0.36 - 0.55 * v), K - 0.15 - 4.3 * v))
      Q.push(s, v, b * 1.7 + e)
    }
    I.push(i, i + 1, i + 2, i + 1, i + 3, i + 2)
  }
  const h = new T.BufferGeometry()
  h.setAttribute('position', new T.Float32BufferAttribute(P, 3))
  h.setAttribute(
    'normal',
    new T.Float32BufferAttribute(
      P.map((_, i) => (i % 3 === 1 ? 1 : 0)),
      3
    )
  )
  h.setAttribute('at', new T.Float32BufferAttribute(Q, 3))
  h.setIndex(I)
  const air = new T.Mesh(
    h,
    matter('lockair', u, {
      attrs: 'attribute vec3 at;',
      vary: 'varying vec3 vAt;',
      vert: 'vAt=at;',
      options: { side: T.DoubleSide, transparent: true, depthWrite: false },
      head: 'uniform sampler2D uGrain;uniform float uTime;',
      body: `
    float v=vAt.y,x=vAt.x,a=texture2D(uGrain,vec2(x*.16+vAt.z,v*.30-uTime*.95)).a,b=texture2D(uGrain,vec2(x*.31-vAt.z,v*.55-uTime*1.5)).b,puff=.55+.45*sin(uTime*2.1+vAt.z*2.3);
    float mist=smoothstep(1.,.25,abs(x))*smoothstep(1.,.25,v)*smoothstep(.0,.05,v)*smoothstep(.10,.62,a*.6+b*.5)*puff;c=vec3(.6);glow+=vec3(.50,.47,.40);`,
      out: 'gl_FragColor=vec4(townTone(o),mist*.62*smoothstep(1.5,6.,far));',
    })
  )
  air.name = 'lockair'
  air.renderOrder = 6
  return { skin, air, lamps }
}
