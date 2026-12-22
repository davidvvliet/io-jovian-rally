// Worlds of the bonus runs that got a second lane. Numbers in runs.js, tools in moonkit.js, light on road and karts by the lens in wonders.js.
import * as T from 'three'
import {
  sin,
  cos,
  abs,
  max,
  min,
  hypot,
  floor,
  exp,
  sqrt,
  clamp,
  lerp,
  random,
  PI,
  TAU,
  smooth,
  unit,
  dot,
  noise,
  fbm,
  Skin,
  land,
  boulders,
  bulbs,
  bar,
  craters,
  surface,
  vec,
} from './moonkit.js'
import { mean } from './surface.js'
import { groundSheet } from './road.js'
import { cracks } from './wonders.js'

// ---- Under the Ice: no sun, no sky ----
// Ground, rock and ice work out their own light per pixel: up to twelve fires (hot vents), one hole in the ceiling that lets cold light
// down, the headlamps of the karts and next to nothing else. A fire of negative strength is a cold lamp. Vertex colour = normal, its length = how open the place is.
// uv.x runs through four stone colours, uv.y glows by itself. ICE: uv.x 0 ceiling, 1 blocks; uv.y frost.
const FIRES = 12
const deep = (c, u, ice) =>
  new T.ShaderMaterial({
    name: ice ? 'deep ice' : 'deep rock',
    side: T.DoubleSide,
    uniforms: {
      ...u,
      uMap: { value: surface(c.id, 'ground') },
      uMean: { value: mean(c.id, 'ground') },
      uPock: { value: craters() },
      uWeb: { value: cracks() },
    },
    vertexShader:
      'attribute vec3 color;varying vec3 w,c;varying vec2 k;void main(){w=position;c=color;k=uv;vec4 mvPosition=viewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mvPosition;}',
    fragmentShader: `uniform sampler2D uMap,uPock,uWeb;uniform float uMean;uniform vec4 uFire[${FIRES}],uHole,uThin[3];uniform vec3 uAmb,uCold,uTone[4];varying vec3 w,c;varying vec2 k;
    float lum(sampler2D m,vec3 q,vec3 b){vec3 g=vec3(.35,.45,.2);return dot(texture2D(m,q.zy).rgb,g)*b.x+dot(texture2D(m,q.xz).rgb,g)*b.y+dot(texture2D(m,q.xy).rgb,g)*b.z;}
    vec3 dent(vec3 q,vec3 b){vec3 X=texture2D(uPock,q.yz).rgb*2.-1.,Y=texture2D(uPock,q.xz+.37).rgb*2.-1.,Z=texture2D(uPock,q.xy+.71).rgb*2.-1.;return b.x*vec3(0.,X.xy)+b.y*vec3(Y.x,0.,Y.y)+b.z*vec3(Z.xy,0.);}
    vec3 hue(float p){return p>0.?p*vec3(1.,.40,.105):-p*vec3(.52,.86,1.);}
    vec3 lit(vec3 n,vec3 v,float open,float wrap){
      vec3 l=uAmb*open*(.62+.38*n.y);
      for(int i=0;i<${FIRES};i++){vec3 d=uFire[i].xyz-w;float r=dot(d,d);if(r>7000.)continue;l+=hue(uFire[i].w)*${ice ? '(uFire[i].w>0.?vec3(1.18,.84,.52):vec3(1.))*' : ''}max(0.,dot(n,d)/sqrt(r)+wrap)/(1.+wrap)/(r+14.)*exp(-r/2600.)*mix(.14,1.,smoothstep(.35,.95,open));}
      // Cold light: a column under the hole, and what the water scatters out of it
      vec2 q=w.xz-uHole.xy;float a=length(q),pool=uHole.z*(1.05+(uHole.w-w.y)*.13);
      l+=uCold*(smoothstep(pool,pool*.55,a)*(.15+.85*max(0.,n.y))*(.8+.35*sin(w.x*1.3+2.*sin(w.z*.9))*sin(w.z*1.1))*2.2+exp(-a/17.)*.16*max(0.,.6+.4*dot(n,normalize(vec3(-q.x,6.,-q.y)))));
      vec4 T=texture2D(wCast,(w.xz-wAt.xy)*wAt.z);float m=T.g;l+=uCold*T.b*smoothstep(11.,17.,a)*(.35+.65*max(0.,n.y))*open*3.+vec3(1.,.42,.13)*m*${ice ? '.16' : '1.05'}*(.55+.45*n.y)*open+uCold*exp(-a/55.)*.055*open;
      return l+lamps(vWon)*(.10+.90*max(0.,dot(n,v)));}
    void main(){
      vec3 raw=c*2.-1.;float open=length(raw);vec3 n=raw/max(open,.01),v=cameraPosition-w;float far=length(v),near=exp(-far/60.);v/=far;
      vec3 b=pow(abs(n),vec3(4.));b/=b.x+b.y+b.z;vec3 col;
      ${
        ice
          ? `
      if(dot(n,v)<0.)n=-n;
      float roof=1.-k.x,a=length(w.xz-uHole.xy);if(roof>.5&&a<uHole.z*(1.+.10*sin(3.*atan(w.z-uHole.y,w.x-uHole.x)+1.)+.06*sin(7.*atan(w.z-uHole.y,w.x-uHole.x))))discard;
      // Clear dark ice with white cracks at three depths, that slide past each other, and milky patches full of bubbles
      vec2 p,slip;if(b.y>.5){p=w.xz;slip=-v.xz/max(.3,abs(v.y));}else if(b.x>b.z){p=w.zy;slip=-v.zy/max(.3,abs(v.x));}else{p=w.xy;slip=-v.xy/max(.3,abs(v.z));}
      vec3 A=texture2D(uWeb,p/47.).rgb,B=texture2D(uWeb,p.yx/13.+.3).rgb,C=texture2D(uWeb,(p+slip*.7)/29.+.6).rgb,D=texture2D(uWeb,(p+slip*2.2)/37.+.1).rgb;
      float milk=clamp(smoothstep(.10,.55,A.b*.8+B.b*.45)+k.y,0.,1.),snow=smoothstep(.55,.9,k.y),vein=(A.g*.8+B.g*.35*near)*(1.-snow),inside=(1.-.75*milk)*(C.g*.6+D.g*.4);
      n=normalize(n-(.13+.55*roof)*dent(w/43.,b)-(.05+.11*roof+.05*snow)*dent(w/9.,b)*(.2+.8*near));
      vec3 base=mix(vec3(.055,.115,.140),vec3(.27,.36,.40),milk)*(.86+.28*B.r)+vec3(.20,.26,.28)*B.r*near;
      if(snow>0.){float g=lum(uMap,w/1.9,b)/uMean,q=lum(uMap,w/7.,b)/uMean;base=mix(base,vec3(.25,.32,.355)*(.25+.40*g+.35*q),snow);}
      float face=max(0.,dot(n,v));vec3 lamp=lamps(vWon);
      col=base*lit(n,v,open,.25)*mix(vec3(.62,.80,.90),vec3(.96,.95,.86),snow);
      // Light travels inside the ice: along its cracks, and round the hole
      col+=vec3(.011,.062,.083)*(vein*(1.1+.5*roof)+inside*2.3+.16*milk+.13*roof+.12*(1.-snow))*(.45+.55*open);
      col+=lamp*vec3(.30,.62,.72)*(inside*.55+vein*.35)*(.3+.7*face);
      if(roof>.5){float thin=0.;for(int i=0;i<3;i++){vec2 e=(w.xz-uThin[i].xy)/uThin[i].z;thin+=uThin[i].w*exp(-dot(e,e)*(1.+.5*A.b));}
        col+=vec3(.10,.42,.50)*thin*(.30+.55*milk+1.1*vein+.8*inside)*(.7+.6*A.r);}
      col+=uCold*vec3(.55,.92,1.)*roof*exp(-max(0.,a-uHole.z)/9.)*(.16+.9*vein+.5*inside);
      for(int i=0;i<${FIRES};i++){vec3 d=uFire[i].xyz-w;float r=length(d);d/=r;float q=max(0.,dot(n,normalize(d+v)));
        col+=hue(uFire[i].w)*(exp(-r/10.)*.00050*(.6+4.*(vein+inside))*open+(1.-snow)*pow(max(0.,dot(-v,d)),3.)*(.10+.5*vein+.8*inside+.10*milk)*.16/(r*r+260.)+pow(q,60.)*(1.-.7*milk)*.55/(r*r+60.));}
      col+=lamp*pow(face,30.)*(.55-.4*milk)+uAmb*pow(1.-face,4.)*.55*open;`
          : `
      float h=lum(uMap,w/6.5,b)/uMean,g=lum(uMap,w/1.7+.3,b)/uMean,wide=lum(uMap,w/37.,b)/uMean;
      vec3 px=dFdx(w),py=dFdy(w),r1=cross(py,n),r2=cross(n,px);float det=dot(px,r1);
      vec2 dH=vec2(lum(uMap,(w+px)/6.5,b),lum(uMap,(w+py)/6.5,b))/uMean-h;dH=dH*.26+(vec2(lum(uMap,(w+px)/1.7+.3,b),lum(uMap,(w+py)/1.7+.3,b))/uMean-g)*.07*near;
      n=normalize(abs(det)*n-sign(det)*(dH.x*r1+dH.y*r2)*exp(-far/60.));n=normalize(n-.25*dent(w/23.,b));
      float bed=(w.y+.9*sin(w.x*.07)*sin(w.z*.06)+.8*wide)*.62,f=fract(bed),steep=smoothstep(.75,.45,abs(n.y));
      float t=clamp(k.x+.9*(wide-1.)+.35*(h-1.),0.,2.999);int i=int(t);
      vec3 tone=mix(i==0?uTone[0]:i==1?uTone[1]:uTone[2],i==0?uTone[1]:i==1?uTone[2]:uTone[3],smoothstep(.15,.85,fract(t)));
      col=tone*(.32+.45*h+.23*g)*(1.-.45*steep*smoothstep(.80,.97,f)*smoothstep(1.,.97,f))*(1.+.25*steep*(fract(floor(bed)*.37)-.5));
      col*=lit(n,v,open,.12);
      vec3 W=texture2D(uWeb,(b.y>.5?w.xz:b.x>b.z?w.zy:w.xy)/7.).rgb;
      col+=vec3(1.,.27,.035)*k.y*(smoothstep(.25,.75,W.g+k.y*.35)*1.6+.05*k.y);`
      }
      gl_FragColor=vec4(pow(col,vec3(.4545)),1.);}`,
  })
const lay = (n, open = 1) => [n[0] * open * 0.5 + 0.5, n[1] * open * 0.5 + 0.5, n[2] * open * 0.5 + 0.5]
// Soft light in water: no core, only a glow. Rows of [x,y,z,metres,r,g,b]
const halos = (list) => {
  const l = list.flatMap((v) => [0, 1, 2, 3].map(() => v)),
    g = quads(
      l.map((v) => v.slice(0, 3)),
      { size: l.map((v) => [v[3]]), tint: l.map((v) => v.slice(4)) }
    )
  const p = new T.Mesh(
    g,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: T.AdditiveBlending,
      vertexShader:
        'attribute vec2 corner;attribute float size;attribute vec3 tint;varying vec3 c;varying vec2 q;void main(){vec4 mvPosition=modelViewMatrix*vec4(position,1.);q=corner;c=tint*smoothstep(2.,22.,-mvPosition.z);mvPosition.xy+=corner*size*.5;gl_Position=projectionMatrix*mvPosition;}',
      fragmentShader:
        'varying vec3 c;varying vec2 q;void main(){float a=max(0.,1.-length(q));gl_FragColor=vec4(c*a*a*(.35+.65*a),1.);}',
    })
  )
  p.frustumCulled = false
  p.name = 'halo'
  p.renderOrder = 5
  return p
}
const quads = (at, more) => {
  const g = new T.BufferGeometry(),
    n = at.length / 4,
    ix = []
  g.setAttribute('position', new T.Float32BufferAttribute(at.flat(), 3))
  for (const k in more) g.setAttribute(k, new T.Float32BufferAttribute(more[k].flat(), more[k][0].length))
  const e = []
  for (let i = 0; i < n; i++) {
    e.push(-1, -1, 1, -1, 1, 1, -1, 1)
    ix.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3)
  }
  g.setAttribute('corner', new T.Float32BufferAttribute(e, 2))
  g.setIndex(ix)
  return g
}
// A chimney built by hot water: ledges that grow outward and are hollow below, a throat that glows. Returns its mouth
const smoker = (
  skin,
  x,
  y,
  z,
  r,
  h,
  seed,
  { U = 24, V = 15, ledges = h / 3.2, wide = 1, lean = 0, way = 0, pale = 0 } = {}
) => {
  const m = V - 1
  skin.sheet(
    U,
    V,
    (i, j) => {
      const f = ((j % m) / m) * TAU,
        in_ = i > U - 4,
        t = in_ ? 1 : i / (U - 4),
        C = cos(f),
        S = sin(f)
      const L = t * ledges + 0.45 * noise(C * 1.2 + seed, S * 1.2 + seed) + 0.2 * noise(t * 5, seed),
        k = L - floor(L),
        keep =
          clamp(0.35 + 1.1 * noise(C * 1.7 + floor(L) * 3.1 + seed, S * 1.7 + seed)) *
          smooth(0.06, 0.18, t) *
          smooth(1, 0.9, t)
      const saw = k < 0.8 ? (k / 0.8) ** 2 : (1 - k) / 0.2,
        q = 0.4 + 0.62 * wide * exp(-t * 8) + 0.2 * (1 - t) + 0.07 * smooth(0.88, 1, t)
      let R =
          r *
          q *
          (1 +
            0.52 * keep * saw +
            0.22 * noise(C * 2.2 + seed, S * 2.2 + t * 7) +
            0.11 * noise(C * 5 + seed, S * 5 + t * 19)),
        Y = h * t
      if (in_) {
        const e = i - (U - 4)
        R *= [1, 0.74, 0.55, 0.1][e]
        Y = h - [0, -0.02, 0.05, 0.11][e] * r * 2
      }
      const s = lean * h * t * t
      return [
        x + C * R + cos(way) * s,
        y - 0.9 * (i === 0) + Y,
        z + S * R + sin(way) * s,
        clamp(
          pale
            ? 2.1 + 0.9 * noise(C * 2 + seed, t * 6) + 0.5 * t
            : 0.3 +
                1.0 * noise(C * 1.5 + seed, S * 1.5 + t * 4) +
                1.1 * t * t -
                1.6 * smooth(0.8, 0.96, t) +
                0.9 * keep * saw,
          0,
          2.99
        ),
        pale
          ? 0
          : in_
            ? [0.1, 0.5, 1.1, 1.6][i - (U - 4)]
            : (k > 0.8 ? 0.42 * keep * t : 0) + 0.75 * smooth(0.9, 1, t),
        k > 0.8 ? 0.45 : 0.55 + 0.45 * k,
      ]
    },
    (p, n) => lay(n, p[5] * smooth(-0.5, 3.5, p[1] - y) ** 0.4),
    {
      wrap: true,
      out: (p) => {
        const t = clamp((p[1] - y) / h),
          s = lean * h * t * t
        return [x + cos(way) * s, p[1] - (p[4] > 1 ? 3 : 0), z + sin(way) * s]
      },
    }
  )
  return [x + cos(way) * lean * h, y + h, z + sin(way) * lean * h]
}
// A plate of broken ice: an uneven polygon with flat faces and a chipped rim. X and Z: its half axes in the plane as vectors, Y: half its thickness
const floe = (skin, at, X, Y, Z, rnd, { n = 7, frost = 0.12, open = 1, rough = 0.3 } = {}) => {
  const f0 = rnd() * TAU,
    ring = Array.from({ length: n }, (_, i) => {
      const f = f0 + ((i + 0.75 * (rnd() - 0.5)) / n) * TAU,
        C = cos(f),
        S = sin(f),
        k = (1 - rough * rnd()) / max(abs(C), abs(S)) ** 0.8
      return [C * k, S * k, (rnd() - 0.5) * 0.36]
    })
  const put = (u, v, w) => [0, 1, 2].map((o) => at[o] + X[o] * u + Y[o] * v + Z[o] * w)
  const face = (P, rim) => {
    const a = P[0],
      b = P[1],
      e = P[2],
      U = b.map((x, i) => x - a[i]),
      W = e.map((x, i) => x - a[i])
    let N = [U[1] * W[2] - U[2] * W[1], U[2] * W[0] - U[0] * W[2], U[0] * W[1] - U[1] * W[0]]
    const l = hypot(...N) || 1,
      m = [0, 1, 2].map((o) => P.reduce((q, p) => q + p[o], 0) / P.length - at[o])
    N = N.map((x) => (x / l) * (dot(N, m) < 0 ? -1 : 1))
    const q = skin.p.length / 3,
      c = lay(N, open * (0.7 + 0.3 * N[1]))
    for (const p of P) {
      skin.p.push(...p)
      skin.u.push(1, rim)
      skin.c.push(...c)
    }
    for (let i = 1; i < P.length - 1; i++) skin.i.push(q, q + i, q + i + 1)
  }
  const inner = 0.9 + 0.05 * rnd(),
    top = ring.map(([a, b, t]) => put(a * inner, 1 + t * 0.3, b * inner)),
    low = ring.map(([a, b, t]) => put(a * inner, -1 + t * 0.3, b * inner)),
    u = ring.map(([a, b, t]) => put(a, 0.66 + t, b)),
    d = ring.map(([a, b, t]) => put(a, -0.66 + t, b))
  face(top, frost)
  face(low, frost * 0.5)
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    face([top[i], top[j], u[j], u[i]], frost + 0.45)
    face([u[i], u[j], d[j], d[i]], frost + 0.1)
    face([low[i], low[j], d[j], d[i]], frost + 0.25)
  }
}
// The same, given by a middle, half sizes and turns: heading a, then pitch along it and roll across it
const tilted = (skin, at, a, [u, t, v], [pitch, roll, yaw], rnd, o) => {
  const C = cos(a + yaw),
    S = sin(a + yaw),
    mix = (p, q, k) => p.map((x, i) => x * cos(k) + q[i] * sin(k)),
    neg = (p) => p.map((x) => -x)
  let A = [S, 0, -C],
    B = [C, 0, S],
    U = [0, 1, 0]
  ;[A, U] = [mix(A, U, pitch), mix(U, neg(A), pitch)]
  ;[B, U] = [mix(B, U, roll), mix(U, neg(B), roll)]
  floe(
    skin,
    at,
    A.map((x) => x * u),
    U.map((x) => x * t),
    B.map((x) => x * v),
    rnd,
    o
  )
}

export const worlds = {
  under(scene, c, time) {
    const rnd = random(4004),
      road = c.road,
      f = road.fork,
      R = road.path,
      P = (s, o, h = 0) => {
        const p = c.at(s, o)
        return [p.x, p.y + h, p.z]
      }
    // The second lane in metres of its own: l -> middle, heading, ground
    const long = [0]
    for (let i = 1; i < R.length; i++)
      long.push(long[i - 1] + hypot(R[i].x - R[i - 1].x, R[i].z - R[i - 1].z))
    const END = long.at(-1),
      lane = (l, o = 0, h = 0) => {
        let i = 1
        while (i < R.length - 1 && long[i] < l) i++
        const a = R[max(0, i - 2)],
          b = R[min(R.length - 1, i + 1)],
          k = clamp((l - long[i - 1]) / (long[i] - long[i - 1])),
          x = lerp(R[i - 1].x, R[i].x, k),
          z = lerp(R[i - 1].z, R[i].z, k),
          d = hypot(b.x - a.x, b.z - a.z),
          X = (b.x - a.x) / d,
          Z = (b.z - a.z) / d
        return { x: x - Z * o, z: z + X * o, y: c.ground(x - Z * o, z + X * o) + h, X, Z }
      }
    const HOLE = P(150, -1.5),
      [HX, HY, HZ] = HOLE,
      TOP = HY + 24,
      GX = 264,
      GZ = -32,
      GY = c.ground(GX, GZ)
    // ---- the ground, and what stands on it
    const ground = land(c, {
      sun: [0, 1, 0],
      cover: () => 0,
      n: 150,
      span: 760,
      rise: (x, z, d) =>
        5 * fbm(x * 0.014 + 2, z * 0.014) +
        2.2 * fbm(x * 0.06, z * 0.06) +
        9 * smooth(40, 90, d) * max(0, 0.1 + fbm(x * 0.02 + 5, z * 0.02)),
      paint: (x, y, z, n) => lay(n),
    })
    const rock = new Skin(),
      rubble = new Skin(),
      ice = new Skin(),
      steel = new Skin(),
      mark = new Skin(),
      mouths = [],
      fires = [],
      glows = [],
      tips = []
    const vent = (x, z, r, h, o = {}) => {
      const y = c.ground(x, z) - 0.3,
        m = smoker(rock, x, y, z, r, h, o.seed ?? rnd() * 50, o)
      mouths.push([...m, r, h, o.big ?? 0, o.pale ?? 0])
      return m
    }
    // The great smoker on the island: one tall chimney, grown together with six smaller ones
    const great = vent(GX, GZ, 6.0, 23.5, { U: 60, V: 41, ledges: 7.5, wide: 0.42, seed: 3.2, big: 1 })
    for (const [d, o, r, h] of [
      [-6.2, -0.6, 2.9, 15.5],
      [-9.6, 1.0, 2.2, 9],
      [5.8, 0.9, 3.0, 17.5],
      [9.4, -0.5, 2.6, 11.5],
      [13.4, 0.6, 2.0, 6.5],
      [-14.0, -0.2, 1.9, 6],
    ]) {
      const p = c.at(703 + d, 17 + o),
        a = Math.atan2(p.z - GZ, p.x - GX)
      vent(p.x, p.z, r, h, { U: 34, V: 23, wide: 0.5, seed: d * 7 + 1, lean: 0.04, way: a })
    }
    fires.push(
      [GX, GY + 27, GZ, 700],
      ...[
        [720, 17, 100],
        [684, 17, 110],
      ].map(([q, o, w]) => {
        const p = c.at(q, o)
        return [p.x, p.y + 6, p.z, w]
      })
    )
    ground.lamp(GX, GZ, 54)
    ground.lamp(GX, GZ, 30)
    // Smaller ones beside the road: [s, side, how many, height]
    for (const [s, o, n, h, big] of [
      [34, -23, 3, 13, 1],
      [214, -22, 2, 17],
      [246, 20, 3, 7],
      [300, -19, 4, 17, 1],
      [414, 20, 3, 11],
      [446, -19, 2, 6],
      [520, -19, 4, 14, 1],
      [566, 19, 2, 7],
      [626, -19, 3, 8],
      [700, -20, 2, 9],
      [904, 20, 2, 11],
      [960, -19, 3, 12, 1],
      [1020, 20, 3, 8],
      [1225, 20, 3, 7],
      [1262, -19, 4, 12, 1],
      [1292, 19, 2, 6],
    ]) {
      const p = c.at(s, o),
        y = p.y,
        chalk = [246, 446, 566, 1020, 1225].includes(s)
      for (let k = 0; k < n; k++) {
        const a = k * 2.4 + s,
          d = k ? 2.6 + k * 1.1 : 0,
          x = p.x + cos(a) * d,
          z = p.z + sin(a) * d,
          H = h * (k ? 0.35 + 0.4 * rnd() : 1)
        if (c.project(x, z).d < 14.4) continue
        vent(x, z, 1.5 + H * 0.12, H, { seed: s + k * 3, lean: 0.06 * rnd(), way: a, pale: +chalk })
      }
      if (big) fires.push([p.x, y + h + 2, p.z, 430])
      if (!chalk) {
        ground.lamp(p.x, p.z, 15 + h * 1.9)
        glows.push([p.x, y + h * 0.8, p.z, 30, 0.3, 0.1, 0.022])
      } else glows.push([p.x, y + h * 0.9, p.z, 24, 0.05, 0.1, 0.11])
      ground.stamp(p.x, p.z, 3, 3)
    }
    // Pale towers of chalk, long cold: what the first bend points at. Two work lamps stand among them
    for (const [s, o, r, h] of [
      [352, -27, 3.4, 19],
      [344, -33, 2.6, 14],
      [362, -31, 2.4, 12],
      [336, -24, 1.9, 8],
      [368, -22, 1.8, 7],
      [356, -38, 2.6, 16],
    ]) {
      const p = c.at(s, o)
      smoker(rock, p.x, p.y - 0.4, p.z, r, h, s, {
        U: 34,
        V: 19,
        ledges: h / 2.1,
        pale: 1,
        wide: 0.7,
        lean: 0.04,
        way: s,
      })
    }
    {
      const p = c.at(347, -21)
      fires.push([p.x, p.y + 3, p.z, -380])
      glows.push([p.x, p.y + 3, p.z, 26, 0.04, 0.11, 0.14])
      tips.push([p.x, p.y + 3, p.z, 1.6, 0.6, 0.9, 1])
    }
    glows.push(
      [GX, GY + 25, GZ, 80, 0.55, 0.19, 0.045],
      [GX, GY + 9, GZ, 52, 0.22, 0.07, 0.016],
      [HX, TOP - 1, HZ, 46, 0.1, 0.34, 0.42],
      [HX, HY + 4, HZ, 34, 0.03, 0.1, 0.13]
    )
    {
      const A = ground.mesh.geometry.attributes,
        p = A.position,
        u = A.uv
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i),
          z = p.getZ(i)
        let t = 0.25 + 0.5 * fbm(x * 0.02, z * 0.02 + 4)
        for (const m of mouths) {
          const d = hypot(x - m[0], z - m[2]) / (3 + m[4] * 0.55)
          if (d < 2.2) t += 1.1 * exp(-d * d)
        }
        u.setXY(i, clamp(t, 0, 2.6), 0)
      }
    }

    // Three places where the ice above is thin and lets some daylight through: [s, side, metres, how much]
    const thin = [
      [396, 2, 24, 0.55],
      [606, 9, 24, 0.6],
      [1092, -1, 30, 0.6],
    ].map(([s, o, q, k]) => {
      const p = c.at(s, o)
      cold(ground, p.x, p.z, q * 1.15, k * 0.42)
      glows.push([p.x, p.y + 22, p.z, 64, 0.022 * k, 0.085 * k, 0.1 * k])
      return new T.Vector4(p.x, p.z, q, k)
    })

    // ---- banks of old lava beside the road, in steps: [from, to, side, height]
    const banks = new Skin(),
      pillow = (x, z) => 1 - abs(noise(x * 0.42, z * 0.42)) * 1.7
    for (const [s0, s1, q, H] of [
      [14, 104, -1, 7],
      [172, 338, -1, 11],
      [372, 456, 1, 9],
      [470, 548, -1, 7],
      [884, 968, 1, 10],
      [964, 1046, -1, 8],
      [1196, 1300, -1, 9],
    ]) {
      const n = Math.round((s1 - s0) / 2.7),
        prof = [
          [0, -0.12],
          [0.3, 0.1],
          [1.0, 0.33],
          [1.6, 0.42],
          [3.0, 0.45],
          [3.7, 0.7],
          [4.5, 0.8],
          [6.4, 0.82],
          [7.2, 1.0],
          [9, 1.06],
          [14, 0.98],
          [22, 0.62],
          [32, -0.05],
        ]
      banks.sheet(
        n + 1,
        prof.length,
        (i, j) => {
          const s = lerp(s0, s1, i / n),
            e = smooth(0, 16, min(s - s0, s1 - s)),
            [a, h] = prof[j],
            o =
              15.2 +
              a * 1.25 +
              (1 - e) * 5 +
              1.5 * noise(s * 0.09, (j >> 1) * 3 + q) +
              (j > 1 && j < 11 ? 1.1 * noise(s * 0.34, j * 0.9) : 0),
            p = c.at(s, q * max(14.3, o)),
            k = H * h * e * (0.72 + 0.5 * noise(s * 0.05, q + 3))
          return [
            p.x,
            p.y - 0.5 + max(k, h < 0 ? -1 : 0) + (j > 0 && j < 11 ? 0.9 * e * pillow(p.x + j * 2, p.z) : 0),
            p.z,
            clamp(0.25 + 0.7 * noise(s * 0.05, j * 0.5) + 0.5 * h, 0, 2),
            0,
            s,
          ]
        },
        (p, n) => lay(n, 0.6 + 0.4 * max(0, n[1])),
        {
          out: (p) => {
            const v = c.at(p[5], q * 40)
            return [v.x, p[1] - 16, v.z]
          },
        }
      )
    }
    const u0 = banks.u.length
    boulders(
      banks,
      ground,
      rnd,
      Array.from({ length: 230 }, () => {
        const p = c.at(rnd() * c.len, (rnd() < 0.5 ? -1 : 1) * (15 + rnd() ** 1.7 * 40))
        return [p.x, p.z, 0.35 + rnd() ** 4 * 3.2]
      }).filter(([x, z, r]) => {
        const p = c.project(x, z),
          g = road.gate(p.s)
        return !g || p.side < 0
      }),
      (p, n, b) => lay(n, 0.55 + 0.45 * max(0, n[1]))
    )
    for (let i = u0; i < banks.u.length; i += 2) {
      banks.u[i] = 0.35
      banks.u[i + 1] = 0
    }

    // ---- the ceiling
    const N = [124, 136],
      X0 = c.center.x - 310,
      Z0 = c.center.z - 335,
      step = 5
    const roof = (x, z) => {
      const d = ground.clear(x, z),
        g = c.ground(x, z),
        a = hypot(x - GX, z - GZ),
        q = hypot(x - HX, z - HZ)
      const cell = noise(
          floor(x / 19 + 0.6 * noise(x * 0.03, z * 0.03)) * 7.3,
          floor(z / 23 + 0.6 * noise(z * 0.03, x * 0.03)) * 5.1
        ),
        keel = 1 - abs(noise(x * 0.017 + 4, z * 0.017)) * 2.4
      let y =
        25.5 +
        5 * fbm(x * 0.012 + 1, z * 0.012) +
        2.1 * cell -
        11 * smooth(0.72, 1, keel) * smooth(9, 24, d) +
        7 * exp((-a * a) / 420)
      y = lerp(y, TOP, smooth(22, 8, q))
      return max(y, g + lerp(16.5, 8, smooth(12, 30, d)))
    }
    const lid = new Skin(),
      at = []
    for (let j = 0; j < N[1]; j++) for (let i = 0; i < N[0]; i++) at.push(roof(X0 + i * step, Z0 + j * step))
    lid.sheet(
      N[1],
      N[0],
      (j, i) => [X0 + i * step, at[j * N[0] + i], Z0 + j * step, 0, 0.15],
      (p, n) => lay(n),
      { out: (p) => [p[0], p[1] + 90, p[2]] }
    )
    // Wall of the drill hole, and the probe that hangs in it
    lid.sheet(
      5,
      33,
      (i, j) => {
        const a = ((j % 32) / 32) * TAU,
          r = 4.6 * (1 + 0.1 * sin(3 * a + 1) + 0.06 * sin(7 * a)) * [1.16, 1.0, 0.97, 0.95, 0.95][i]
        return [HX + cos(a) * r, TOP + [-0.35, 0.3, 3, 8, 16][i], HZ + sin(a) * r, 1, 1]
      },
      (p, n) => lay(n),
      { wrap: true, out: (p) => [p[0] * 2 - HX, p[1], p[2] * 2 - HZ] }
    )

    // ---- the fallen shelf over the second lane
    const L0 = 50,
      L1 = END - 48,
      r = () => rnd() - 0.5
    const plate = (l, q, h, size, turns, o) => {
      const p = lane(l),
        X = p.x - p.Z * q,
        Z = p.z + p.X * q
      if (c.project(X, Z).d < 14.3 + min(size[0], size[2]) * 0.35) return
      tilted(ice, [X, p.y + h, Z], Math.atan2(p.X, -p.Z), size, turns, rnd, o)
    }
    for (let l = L0, k = 0; l < L1; l += 7.4, k++) {
      const w = lane(l),
        gap = hypot(w.x + w.Z * 9.1 - GX, w.z - w.X * 9.1 - GZ) < 15,
        out = 2.2 * (l > 122 && l < 148),
        dim = {
          open: gap ? 0.85 : 0.45 + 0.35 * exp(-(((hypot(w.x - GX, w.z - GZ) - 14) / 16) ** 2)),
          frost: 0.05,
        } // a gap: open toward the great smoker, its light falls in. out: room for the camera, that swings wide in the last bend
      if (!gap)
        plate(
          l + r() * 2,
          -9.1 - out - rnd() * 0.6,
          3.2 + r(),
          [4.6 + rnd() * 1.6, 0.95 + rnd() * 0.3, 7.2 + rnd() * 1.4],
          [r() * 0.18, 1.5 + r() * 0.12, r() * 0.12],
          { ...dim, rough: 0.18, n: 6 }
        )
      plate(
        l + 3 + r() * 2,
        8.9 + rnd() * 0.6,
        4.0 + r(),
        [5.0 + rnd() * 1.4, 1.0 + rnd() * 0.3, 6.4 + rnd() * 1.6],
        [r() * 0.22, 1.64 + r() * 0.16, r() * 0.16],
        dim
      )
      if (!gap)
        plate(
          l + r() * 3,
          -9.6 - out - rnd() * 2,
          1.6,
          [2.2 + rnd() * 2, 0.7, 2.4 + rnd() * 1.2],
          [r() * 1.2, 0.5 + r(), r() * 2],
          { frost: 0.25, rough: 0.4, n: 6 }
        )
      if (k % 5 !== 3)
        plate(
          l + r() * 2,
          0.6 + r() * 2,
          12.0 + (k % 2) * 1.0 + (k < 2 ? 0.9 : 0) + r() * 0.5,
          [5.0 + rnd() * 2.0, 0.65 + rnd() * 0.35, 10.4 + rnd() * 1.4],
          [r() * 0.1, (k % 2 ? 0.07 : -0.06) + r() * 0.05, r() * 0.34],
          { n: 9, frost: 0.1, open: gap ? 0.75 : 0.45, rough: 0.22 }
        )
      // Outside: more of the same shelf, thrown up behind it and leaning on it
      for (let m = 0; m < 2; m++)
        plate(
          l + r() * 7,
          14.5 + m * 8 + rnd() * 4,
          5.0 - m * 2.4 + rnd() * 2.4,
          [5 + rnd() * 5, 0.7 + rnd() * 0.6, 5 + rnd() * 4],
          [r() * 0.7, 0.55 + rnd() * 0.5 - m * 0.2, r() * 1.4],
          { frost: 0.22, rough: 0.4 }
        )
      if (k % 2)
        plate(
          l + r() * 5,
          1 + r() * 12,
          14.0 + rnd() * 2.2,
          [3.5 + rnd() * 3.5, 0.6 + rnd() * 0.4, 3.4 + rnd() * 3],
          [r() * 1.0, r() * 1.3, r() * 2],
          { frost: 0.25, rough: 0.42, n: 6 }
        )
    }

    // ---- the lane itself: a worn groove, slush pushed to both sides
    const l0 = 26,
      l1 = END - 14,
      rows = Math.round((l1 - l0) / 2.6),
      strip = groundSheet(
        scene,
        c.id,
        1,
        rows,
        6,
        rows,
        (u, v, i, j) => {
          const l = lerp(l0, l1, j / rows),
            p = lane(l, (i / 6 - 0.5) * 5.6)
          return [p.x, p.y + 0.035, p.z, (i / 6 - 0.5) * 0.65, l / 8.7, 1.02, 0.86, 0.84]
        },
        'road'
      )
    strip.name = 'groove'
    for (const q of [-1, 1])
      ice.sheet(
        rows + 1,
        6,
        (i, j) => {
          const l = lerp(l0, l1, i / rows),
            e = smooth(0, 14, min(l - l0, l1 - l)),
            o = q * [1.95 + 0.35 * noise(l * 0.35, q * 4), 2.5, 3.6, 4.8, 6.2, 8.4][j],
            p = lane(l, o),
            y = q < 0 ? -2.2 * smooth(13.2, 11.0, c.project(p.x, p.z).d) : 0
          return [
            p.x,
            p.y +
              y +
              0.02 +
              e * (0.05 + [0, 0.12, 0.1, 0.16, 0.34, 0.9][j] * (0.7 + 0.9 * noise(l * 0.6, j * 2 + q))) -
              (1 - e) * 0.16,
            p.z,
            1,
            0.85,
            l,
          ]
        },
        (p, n) =>
          lay(
            n,
            0.42 +
              0.4 *
                smooth(-0.2, 0.9, cos(((p[5] - L0 - 14.8) / 29.6) * TAU)) *
                smooth(L0, L0 + 6, p[5]) *
                smooth(L1, L1 - 6, p[5]) +
              0.5 * smooth(L0 + 4, L0 - 8, p[5]) +
              0.5 * smooth(L1 - 4, L1 + 8, p[5])
          ),
        { out: (p) => [p[0], p[1] - 20, p[2]] }
      )
    // Where no wall stands, a low bank of broken ice marks the edge of the lane; lamps on the points of the island
    for (let l = 30; l < END - 10; l += 2.7)
      for (const q of [-1, 1]) {
        if (l > L0 - 4 && l < L1 + 2) continue
        const p = lane(l),
          k = c.project(p.x, p.z, lerp(f.from, f.to, l / END)),
          g = road.gate(k.s)
        if (q < 0 && (!g || g[1] - g[0] < 3.4)) continue
        const o = q < 0 ? -7.4 : 7.7 + (l < 46 || l > END - 34 ? 1.2 : 0),
          e = lane(l, o),
          z = 0.5 + rnd() * 0.8
        tilted(
          ice,
          [e.x, e.y + z * 0.25, e.z],
          rnd() * 6,
          [z * 1.5, z * 0.5, z * 1.2],
          [r() * 1.4, r() * 1.4, 0],
          rnd,
          { n: 5 + ((rnd() * 2) | 0), frost: 0.3, rough: 0.45 }
        )
      }
    for (let s = f.from + 36; s < f.to - 24; s += 2.6) {
      const g = road.gate(s)
      if (!g || g[1] - g[0] < 4.4) continue
      const p = P(s, g[0] + 1.95 + rnd() * 0.3),
        q = 0.45 + rnd() * 0.75
      tilted(
        rubble,
        [p[0], p[1] + q * 0.25, p[2]],
        rnd() * 6,
        [q * 1.2, q * 0.8, q * 1.0],
        [r() * 0.9, r() * 0.9, 0],
        rnd,
        { n: 6, rough: 0.25, frost: 0 }
      )
    }
    const iron = (n) => [0.1, 0.105, 0.11].map((x) => x * (0.5 + 0.5 * n[1]))
    for (let s = f.from + 48; s < f.to - 34; s += 17) {
      const g = road.gate(s)
      if (!g || g[1] - g[0] < 4) continue
      const p = P(s, g[0] + 2.4)
      bar(steel, [p[0], p[1] - 0.6, p[2]], [p[0], p[1] + 1.5, p[2]], 0.07, iron)
      tips.push([p[0], p[1] + 1.6, p[2], 0.8, 1, 0.55, 0.16])
    }

    // ---- the way in, marked by the drilling crew: lamps that light up one after the other toward the passage, and an arrow board on the point of the island
    const run = [],
      post = (p, h, k) => {
        bar(steel, [p.x, p.y - 0.8, p.z], [p.x, p.y + h, p.z], 0.06, iron)
        run.push([p.x, p.y + h + 0.12, p.z, 1.15, k])
      }
    let turn = 0
    for (let s = f.from - 96; s < f.from - 2; s += 8.5) {
      const p = c.at(s, 11.75)
      post({ x: p.x, y: c.ground(p.x, p.z), z: p.z }, 1.5, turn++)
    }
    for (let l = 7; l < 58; l += 8.5) {
      const p = lane(l, l < 46 ? 9.7 : 7.9)
      post(p, 1.5 + l * 0.012, turn++)
    }
    const span = turn
    {
      const s = f.from + 66,
        g = road.gate(s),
        p = c.at(s, (g[0] + g[1]) / 2 - 0.1),
        w = [cos(p.a), sin(p.a)],
        y = c.ground(p.x, p.z),
        at = (u, v, d = 0) => [p.x + w[0] * u + sin(p.a) * d, y + v, p.z + w[1] * u - cos(p.a) * d],
        board = (n) => [0.03, 0.033, 0.036].map((x) => x * (0.7 + 0.5 * abs(n[1])))
      for (const u of [-1.05, 1.05]) bar(steel, at(u, -1), at(u, 4.5), 0.09, iron)
      for (const v of [1.75, 2.2, 2.65, 3.1, 3.55, 4.0])
        bar(steel, at(-1.42, v, 0.06), at(1.42, v, 0.06), 0.24, board)
      for (const [u, v] of [
        [-1.2, 2.85],
        [-0.72, 2.85],
        [-0.24, 2.85],
        [0.24, 2.85],
        [0.72, 2.85],
        [1.2, 2.85],
        [0.8, 3.27],
        [0.4, 3.69],
        [0.8, 2.43],
        [0.4, 2.01],
      ])
        run.push([...at(u, v, -0.26), 0.62, -1])
    }

    // ---- brinicles: brine sinks from the ceiling and freezes the water round it into tubes
    const tube = (x, z, r, seed, part) => {
      const g = ground.height(x, z) - 0.2,
        y1 = roof(x, z) + 1,
        y0 = part ? lerp(g, y1, 0.12 + 0.6 * part) : g,
        H = y1 - y0,
        bend = [noise(seed, 1) * 2.6, noise(seed, 5) * 2.6],
        mid = (t) => [
          x + bend[0] * sin((1 - t) * 3 + seed) * (1 - t),
          z + bend[1] * sin((1 - t) * 2.4 + seed * 2) * (1 - t),
        ]
      ice.sheet(
        20,
        8,
        (i, j) => {
          const t = i / 19,
            a = ((j % 7) / 7) * TAU + t * 4,
            m = mid(t),
            k =
              r *
                (part ? 0.05 + 1.0 * t : 0.34 + 0.66 * t + 0.8 * exp(-t * 22)) *
                (1 +
                  2.6 * smooth(0.72, 1, t) ** 2 +
                  0.55 * noise(t * 11 + seed, 2) +
                  0.3 * noise(t * 29, seed)) *
                (1 + 0.2 * noise(cos(a) * 2 + seed, sin(a) * 2 + t * 9)) +
              0.02
          return [m[0] + cos(a) * k, y0 + H * t, m[1] + sin(a) * k, 1, 0.3 + 0.3 * noise(t * 7, seed)]
        },
        (p, n) => lay(n),
        {
          wrap: true,
          out: (p) => {
            const m = mid((p[1] - y0) / H)
            return [m[0], p[1] + 0.4, m[1]]
          },
        }
      )
      if (!part)
        for (let k = 0; k < 3; k++)
          tilted(
            ice,
            [x + r * 4 * (rnd() - 0.5), g + 0.25, z + r * 4 * (rnd() - 0.5)],
            rnd() * 6,
            [r * (1.4 + rnd()), 0.16, r * (1.2 + rnd())],
            [(rnd() - 0.5) * 0.5, (rnd() - 0.5) * 0.5, 0],
            rnd,
            { n: 7, frost: 0.35 }
          )
    }
    for (let k = 0; k < 20; k++) {
      const s = 1046 + k * 8.4,
        q = k % 2 ? 1 : -1,
        o = q * (16 + rnd() ** 1.6 * 12)
      for (let m = 0; m < 9; m++) {
        const p = c.at(s + (rnd() - 0.5) * 10, o + (rnd() - 0.5) * 9 * (m > 0))
        if (c.project(p.x, p.z).d > (m ? 14.4 : 14.8))
          tube(
            p.x,
            p.z,
            m ? 0.26 + rnd() ** 2 * 0.6 : 0.46 + rnd() * 0.4,
            s + m * 3,
            m ? 0.15 + 0.85 * rnd() : 0
          )
      }
    }
    for (const [s, o] of [
      [1078, -24],
      [1118, 23],
      [1172, -25],
    ]) {
      const p = c.at(s, o)
      fires.push([p.x, p.y + 4, p.z, -560])
      glows.push([p.x, p.y + 4, p.z, 34, 0.05, 0.14, 0.18])
      tips.push([p.x, p.y + 4, p.z, 1.8, 0.6, 0.9, 1])
    }

    // ---- keels: where plates of the ceiling have been pushed together, broken ones stick down out of it
    for (const [s0, s1, o0, o1] of [
      [-30, 95, 34, 20],
      [170, 300, 30, 22],
      [330, 470, -26, -34],
      [505, 600, 26, -24],
      [900, 1010, -22, -36],
      [1215, 1300, 26, 30],
      [640, 820, -24, -26],
    ])
      for (let s = s0; s < s1; s += 3.4) {
        const p = c.at(s, lerp(o0, o1, (s - s0) / (s1 - s0)) + r() * 7),
          d = c.project(p.x, p.z).d,
          big = 3.4 + rnd() * 4.6,
          y = roof(p.x, p.z)
        if (d < 8 || hypot(p.x - HX, p.z - HZ) < 18) continue
        tilted(
          ice,
          [p.x, max(y - big * 0.12, c.ground(p.x, p.z) + (d < 19 ? 17 + big * 0.7 : 3 + big)), p.z],
          p.a + r() * 1.4,
          [big * (0.55 + rnd() * 0.5), 0.5 + rnd() * 0.8, big * 1.25],
          [r() * 0.8, (rnd() < 0.5 ? -1 : 1) * (0.85 + rnd() * 0.6), 0],
          rnd,
          { frost: 0.12, rough: 0.45, n: 5 + ((rnd() * 3) | 0) }
        )
      }

    // ---- the light through the hole, and the probe
    const cone = shaft([HX, TOP + 3, HZ], [HX, HY - 0.5, HZ], 4.0, 9.6, time)
    ground.lamp(HX, HZ, 11.5, 2)
    const probe = (n) => [0.3, 0.31, 0.32].map((x) => x * (0.35 + 0.65 * max(0, n[1]) + 0.25 * abs(n[0]))),
      steelAt = (y0, y1, r0, r1) =>
        steel.sheet(
          2,
          17,
          (i, j) => {
            const a = (j / 16) * TAU,
              r = i ? r1 : r0
            return [HX + cos(a) * r, TOP + (i ? y1 : y0), HZ + sin(a) * r, 0, 0]
          },
          (p, n) => probe(n),
          { wrap: true, out: (p) => [HX, p[1], HZ] }
        )
    for (const [a, b, r, q] of [
      [14, 3.2, 0.1, 0.1],
      [3.2, 2.4, 0.1, 0.95],
      [2.4, -3.6, 0.95, 0.95],
      [-3.6, -3.9, 1.15, 1.15],
      [-3.9, -4.6, 1.15, 0.75],
      [-4.6, -5.6, 0.75, 0.1],
    ])
      steelAt(a, b, r, q)
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * TAU
      tips.push([HX + cos(a) * 1.2, TOP - 3.75, HZ + sin(a) * 1.2, 1.3, 0.55, 0.9, 1])
    }

    // ---- the choice, painted on the road: round the smoker in amber, under the ice in blue
    const paint = (color, pts, h = 0.05) => {
      const base = mark.p.length / 3
      for (const [s, o] of pts) {
        const p = c.at(s, o)
        mark.p.push(p.x, p.y + h, p.z)
        mark.u.push(0, 0)
        mark.c.push(...color)
      }
      for (let i = 1; i < pts.length - 1; i++) mark.i.push(base, base + i, base + i + 1)
    }
    const arrow = (s, o, col, lean) => {
      paint(col, [
        [s, o - 0.32],
        [s + 4.4, o - 0.32 + lean],
        [s + 4.4, o + 0.32 + lean],
        [s, o + 0.32],
      ])
      paint(col, [
        [s + 4.2, o - 1.15 + lean],
        [s + 7.4, o + lean * 1.7],
        [s + 4.2, o + 1.15 + lean],
      ])
    }
    for (const s of [f.from - 42, f.from - 27, f.from - 12]) {
      arrow(s, -3.6, [0.2, 0.215, 0.22], -0.2)
      arrow(s, 4.2, [0.2, 0.215, 0.22], 0.6)
    }

    // Light that all of this works with
    while (fires.length < FIRES) fires.push([0, -999, 0, 0])
    const F = fires.slice(0, FIRES).map((v) => new T.Vector4(...v)),
      power = F.map((v) => v.w)
    const u = {
      uFire: { value: F },
      uHole: { value: new T.Vector4(HX, HZ, 4.6, TOP) },
      uThin: { value: thin },
      uAmb: vec([0.052, 0.108, 0.14]),
      uCold: vec([0.62, 0.95, 1.08]),
      uTone: {
        value: [
          [0.105, 0.112, 0.118],
          [0.2, 0.125, 0.08],
          [0.42, 0.27, 0.13],
          [0.62, 0.58, 0.5],
        ].map((v) => new T.Vector3(...v)),
      },
    }
    const wake = stir(c, time)
    const stone = deep(c, u, false),
      frozen = deep(c, u, true),
      raw = (m) => {
        m.userData.raw = true
        return m
      },
      plain = (s, name) => {
        const m = s.mesh(
          new T.MeshBasicMaterial({ vertexColors: true, name: 'steel', side: T.DoubleSide }),
          name
        )
        return m
      }
    ground.mesh.material = stone
    scene.add(
      raw(ground.mesh),
      raw(rock.mesh(stone, 'vents')),
      raw(rubble.mesh(stone, 'rubble')),
      raw(banks.mesh(stone, 'banks')),
      raw(lid.mesh(frozen, 'ceiling')),
      raw(ice.mesh(frozen, 'shelf')),
      plain(steel, 'steel'),
      plain(mark, 'paint'),
      smoke(mouths, (at_) => roof(at_[0], at_[2]), time),
      cone,
      halos(glows),
      bulbs(tips),
      guide(run, span, time),
      flakes(760, time),
      froth(mouths, (m) => roof(m[0], m[2]), time),
      warm(mouths, time),
      wake.mesh
    )
    let fresh = true
    return {
      ground,
      sun: [0, 1, 0],
      day: [0.52, 0.8, 0.92],
      dark: [0.092, 0.146, 0.172],
      glow: [3.6, 1.2, 0.3],
      beam: 5.6,
      reach: 1.5,
      bend: 0,
      dust: 620,
      mist: {
        sea: [-90, 1e5, 0.0002, 0],
        haze: [0.0088, 1e5, 1, 30],
        away: [0.0035, 0.0205, 0.03],
        sun: [0.0035, 0.0205, 0.03],
      },
      tick(t, race) {
        wake.tick(t, race)
        if (fresh) {
          fresh = false
          scene.fog.color.setRGB(0.0035, 0.0205, 0.03)
        }
        for (let i = 0; i < FIRES; i++)
          F[i].w = power[i] * (0.94 + 0.05 * sin(t * 5.1 + i * 2) + 0.04 * sin(t * 11.7 + i))
      },
    }
  },
}

// The column of cold light: three shells one inside the other, streaks that turn slowly, fine snow sinking through it
function shaft(a, b, r0, r1, time) {
  const p = [],
    k = [],
    ix = [],
    n = 40
  for (let m = 0; m < 3; m++) {
    const base = p.length / 3,
      q = [1, 0.74, 0.45][m]
    for (let i = 0; i < 2; i++)
      for (let j = 0; j <= n; j++) {
        const f = (j / n) * TAU,
          r = (i ? r1 : r0) * q
        p.push((i ? b : a)[0] + cos(f) * r, (i ? b : a)[1], (i ? b : a)[2] + sin(f) * r)
        k.push(j / n, i, m)
      }
    for (let j = 0; j < n; j++)
      ix.push(base + j, base + j + 1, base + n + 1 + j, base + j + 1, base + n + 2 + j, base + n + 1 + j)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  g.setAttribute('k', new T.Float32BufferAttribute(k, 3))
  g.setIndex(ix)
  const m = new T.Mesh(
    g,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      blending: T.AdditiveBlending,
      uniforms: { uTime: time, uA: vec(a) },
      vertexShader:
        'attribute vec3 k;varying vec3 q,w;void main(){q=k;w=position;vec4 mvPosition=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mvPosition;}',
      fragmentShader: `uniform float uTime;uniform vec3 uA;varying vec3 q,w;void main(){vec3 v=w-cameraPosition;float l=length(v);vec2 d=normalize(w.xz-uA.xz);float f=abs(dot(d,normalize(v.xz))),a=q.x*6.2832,t=uTime*.05;
      float s=.62+.20*sin(a*5.+t*3.+q.z*2.)+.16*sin(a*11.-t*5.+q.z)+.12*sin(a*23.+t*7.);
      gl_FragColor=vec4(vec3(.20,.50,.60)*pow(f,1.7)*s*mix(.95,.42,q.y)*smoothstep(1.02,.9,q.y)*smoothstep(3.,20.,l)*(.42+.12*q.z),1.);}`,
    })
  )
  m.name = 'beam'
  m.renderOrder = 6
  return m
}

// Black smoke, lit from below by the throat it comes out of. It rises to the ceiling and spreads under it.
function smoke(list, roof, time) {
  const at = [],
    info = [],
    rnd = random(515)
  for (const [x, y, z, r, h, big, pale] of list) {
    const count = big ? 90 : h > 10 ? 16 : 9,
      top = min(roof([x, y, z]) - y, big ? 30 : 7 + h * 0.9)
    for (let i = 0; i < count; i++) {
      const q = [(i + rnd() * 0.8) / count, rnd(), top, (big ? r * 0.62 : r * 0.55) * (pale ? -1 : 1)]
      for (let k = 0; k < 4; k++) {
        at.push([x, y, z])
        info.push(q)
      }
    }
  }
  const p = new T.Mesh(
    quads(at, { info }),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.CustomBlending,
      blendSrc: T.OneFactor,
      blendDst: T.OneMinusSrcAlphaFactor,
      uniforms: { uTime: time },
      name: 'smoke',
      vertexShader: `attribute vec4 info;attribute vec2 corner;uniform float uTime;varying vec4 q;varying vec2 e;varying float hot;void main(){
      float t=fract(info.x+uTime*(.050+.012*info.y)*24./(10.+info.z)),a=info.y*40.,up=1.-pow(1.-t,1.35),R=abs(info.w);
      vec3 w=position;float y=up*info.z*1.12,cap=smoothstep(.72,1.,t);w.y+=min(y,info.z-.6*R);
      w.xz+=vec2(cos(a),sin(a))*(R*.35+R*2.2*t*t+R*6.*cap*cap)+vec2(sin(y*.31+uTime*.35+a*.1),cos(y*.27-uTime*.3+a*.1))*R*.75*t;
      vec4 mvPosition=viewMatrix*vec4(w,1.);hot=info.w<0.?-1.:exp(-y/(R*2.6));e=corner;
      q=vec4(a,t,smoothstep(0.,.05,t)*(1.-smoothstep(.78,1.,t))*smoothstep(3.,12.,-mvPosition.z),info.y);
      mvPosition.xy+=corner*R*(.75+1.9*t);gl_Position=projectionMatrix*mvPosition;}`,
      fragmentShader: `varying vec4 q;varying vec2 e;varying float hot;void main(){float s=sin(q.x),c=cos(q.x);vec2 p=mat2(c,-s,s,c)*e;
      float r=length(p)+.13*sin(p.x*5.+q.x)*sin(p.y*6.+q.x*2.)+.09*sin(p.x*11.-q.x)*sin(p.y*9.+q.x),k=smoothstep(1.,.25,r);if(k<=0.)discard;
      float lump=.75+.35*sin(p.x*4.+q.x*3.)*sin(p.y*5.-q.x)+.18*sin(p.x*9.+q.x)*sin(p.y*8.);
      vec3 col=(vec3(.013,.014,.015)+vec3(1.,.33,.07)*(hot*1.5+.035*exp(-q.y*2.))*(.75-.35*e.y))*lump;float a=k*q.z*mix(.42,.62,max(0.,hot));if(hot<0.){col=vec3(.050,.082,.092)*lump*(1.15-.5*q.y);a*=.8;}
      gl_FragColor=vec4(pow(col,vec3(.4545))*a,a);}`,
    })
  )
  p.frustumCulled = false
  p.name = 'smoke'
  p.renderOrder = 4
  p.userData.raw = true
  return p
}

// Daylight that comes down through thin ice: a wide soft pool in the third channel of the light map
function cold(ground, x, z, r, k) {
  const D = ground.map.image.data,
    M = ground.map.image.width,
    t = ground.span / M,
    u = (x - ground.at[0]) / t,
    v = (z - ground.at[1]) / t,
    n = Math.ceil((r * 2) / t)
  for (let j = max(0, floor(v) - n); j <= min(M - 1, v + n); j++)
    for (let i = max(0, floor(u) - n); i <= min(M - 1, u + n); i++) {
      const e = (hypot(i + 0.5 - u, j + 0.5 - v) * t) / r,
        o = (j * M + i) * 4 + 2
      D[o] = min(255, D[o] + 255 * k * exp(-e * e * 1.6))
    }
  ground.map.needsUpdate = true
}

// Specks that sink through still water. They show in the beams of the karts, and faintly everywhere
function flakes(count, time) {
  const r = random(count),
    g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(new Float32Array(count * 3).map(r), 3))
  const p = new T.Points(
    g,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: { uTime: time },
      vertexShader: `uniform float uTime;varying float a;void main(){vec3 b=vec3(42.,15.,42.),q=position,p=q*b+vec3(uTime*.30+.7*sin(uTime*.21+q.y*40.),-uTime*(.10+.22*q.x),uTime*.17+.7*cos(uTime*.18+q.x*40.));p=mod(p-cameraPosition,b)-b*.5+cameraPosition;
      vec3 e=1.-smoothstep(b*.34,b*.5,abs(p-cameraPosition));vec4 mvPosition=viewMatrix*vec4(p,1.);float k=fract(q.z*7.3);a=e.x*e.y*e.z*smoothstep(1.5,5.,-mvPosition.z)*(.45+.55*k);
      gl_Position=projectionMatrix*mvPosition;a*=.25+.75*exp(-gl_Position.w*.055);gl_PointSize=clamp((14.+34.*k*k)/gl_Position.w*projectionMatrix[1][1],1.2,6.);}`,
      fragmentShader:
        'varying float a;void main(){vec2 q=gl_PointCoord*2.-1.;gl_FragColor=vec4((min(lamps(vWon)*.34,vec3(.75))+vec3(.030,.060,.070))*a*smoothstep(1.,.15,dot(q,q)),1.);}',
    })
  )
  p.frustumCulled = false
  p.name = 'flakes'
  p.renderOrder = 6
  return p
}

// One bubble: a bright rim, clear inside, a glint at the top
const PEARL = `vec2 q=gl_PointCoord*2.-1.;float d=dot(q,q);if(d>1.)discard;float rim=smoothstep(.35,.92,d)*smoothstep(1.,.93,d),glint=smoothstep(.10,.0,dot(q-vec2(-.32,-.42),q-vec2(-.32,-.42)));`
// Bubbles that rise from the chimneys to the ceiling, growing and swaying as they go
function froth(list, roof, time) {
  const rnd = random(77),
    at = [],
    info = []
  for (const [x, y, z, r, h, big, pale] of list) {
    const n = big ? 34 : h > 10 ? 12 : 5,
      top = min(roof([x, y, z]) - y, 24)
    for (let i = 0; i < n; i++) {
      at.push(x + (rnd() - 0.5) * r * 0.7, y, z + (rnd() - 0.5) * r * 0.7)
      info.push((i + rnd()) / n, rnd(), top, pale ? 0 : 1)
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(at, 3))
  g.setAttribute('info', new T.Float32BufferAttribute(info, 4))
  const p = new T.Points(
    g,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: { uTime: time },
      vertexShader: `attribute vec4 info;uniform float uTime;varying vec3 c;void main(){float t=fract(info.x+uTime*(1.5+info.y)/info.z),y=t*info.z,k=info.y*40.;vec3 p=position+vec3(sin(y*1.1+k)*.35+sin(uTime*.3+k)*.8*t,y,cos(y*.9+k)*.35+cos(uTime*.27+k)*.8*t);
      vec4 mvPosition=viewMatrix*vec4(p,1.);c=mix(vec3(.10,.19,.22),vec3(.55,.24,.08),info.w*exp(-y*.22))*smoothstep(0.,.06,t)*(1.-smoothstep(.9,1.,t))*(1.-smoothstep(60.,105.,-mvPosition.z));
      gl_Position=projectionMatrix*mvPosition;gl_PointSize=clamp((60.+110.*info.y)*(.7+.6*t)/gl_Position.w*projectionMatrix[1][1],1.6,26.);}`,
      fragmentShader: `varying vec3 c;void main(){${PEARL}gl_FragColor=vec4((c*1.5+min(lamps(vWon)*.25,vec3(.5))*step(.001,c.g))*(rim+glint*.9+.10),1.);}`,
    })
  )
  p.frustumCulled = false
  p.name = 'froth smoke'
  p.renderOrder = 5
  return p
}

// Warm water over the vents: a tall veil, folded, that climbs very slowly
function warm(list, time) {
  const l = list
    .filter((m) => !m[6] && m[4] > 7)
    .flatMap(([x, y, z, r, h, big], i) =>
      [0, 1, 2, 3].map(() => [x, y - h * 0.15, z, big ? 15 : 3.2 + h * 0.38, big ? 22 : 5 + h * 1.0, i * 1.7])
    )
  const p = new T.Mesh(
    quads(
      l.map((v) => v.slice(0, 3)),
      { info: l.map((v) => v.slice(3)) }
    ),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: { uTime: time },
      vertexShader:
        'attribute vec2 corner;attribute vec3 info;varying vec2 q;varying float k,a;void main(){vec4 mvPosition=viewMatrix*vec4(position+vec3(0.,info.y*(corner.y*.5+.5),0.),1.);mvPosition.x+=corner.x*info.x*(.55+.45*(corner.y*.5+.5));q=corner;k=info.z;a=smoothstep(5.,24.,-mvPosition.z);gl_Position=projectionMatrix*mvPosition;}',
      fragmentShader: `uniform float uTime;varying vec2 q;varying float k,a;void main(){float y=q.y*.5+.5,t=uTime*.16+k;
      float f=sin(q.x*3.1+1.3*sin(y*4.-t*2.+k)+k)*.5+.5,g=sin(q.x*6.3-1.7*sin(y*6.5-t*3.1)+k*2.)*.5+.5,e=(1.-q.x*q.x)*smoothstep(0.,.16,y)*pow(1.-y,1.2);
      gl_FragColor=vec4(mix(vec3(.30,.115,.032),vec3(.055,.085,.085),smoothstep(.05,.75,y))*e*e*(.35+.65*f*f+.45*g*g)*a*.75,1.);}`,
    })
  )
  p.frustumCulled = false
  p.name = 'warm halo'
  p.renderOrder = 5
  return p
}

// The lamps that show the way in. Rows of [x,y,z,size,place in the row]; place -1: the arrow board, which breathes
function guide(list, n, time) {
  const g = new T.BufferGeometry()
  g.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      list.flatMap((l) => l.slice(0, 3)),
      3
    )
  )
  g.setAttribute(
    'info',
    new T.Float32BufferAttribute(
      list.flatMap((l) => l.slice(3)),
      2
    )
  )
  const p = new T.Points(
    g,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: { uTime: time },
      vertexShader: `attribute vec2 info;uniform float uTime;varying float k;void main(){float t=fract(uTime*.75-info.y/${n.toFixed(1)});k=info.y<0.?.72+.28*sin(uTime*4.7):.30+1.1*exp(-t*7.);
      vec4 mvPosition=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mvPosition;gl_PointSize=clamp(info.x*(info.y<0.?1.:.75+.35*k)*620.*projectionMatrix[1][1]/gl_Position.w,info.y<0.?2.5:4.,info.y<0.?40.:46.);}`,
      fragmentShader:
        'varying float k;void main(){float r=length(gl_PointCoord*2.-1.),a=max(0.,1.-r);gl_FragColor=vec4((mix(vec3(1.,.74,.40),vec3(1.,.96,.88),smoothstep(.26,.05,r))*smoothstep(.30,.10,r)*1.3+vec3(1.,.66,.32)*a*a*a*.75)*k,1.);}',
    })
  )
  p.frustumCulled = false
  p.name = 'bulbs'
  p.renderOrder = 6
  return p
}

// Bubbles that wheels whip out of the slush. Births are written by the clock of the race; a new start wipes them
function stir(c, time) {
  const N = 160,
    g = new T.BufferGeometry(),
    A = new T.BufferAttribute(new Float32Array(N * 4), 4),
    V = new T.BufferAttribute(new Float32Array(N * 3), 3),
    R = c.road,
    f = R.fork
  A.setUsage(T.DynamicDrawUsage)
  V.setUsage(T.DynamicDrawUsage)
  for (let i = 0; i < N; i++) A.setW(i, -99)
  g.setAttribute('position', new T.BufferAttribute(new Float32Array(N * 3), 3))
  g.setAttribute('born', A)
  g.setAttribute('go', V)
  const mesh = new T.Points(
    g,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: { uTime: time },
      vertexShader: `attribute vec3 go;attribute vec4 born;uniform float uTime;varying float a;void main(){float t=uTime-born.w,k=fract(go.y*91.7);t=t<0.||t>1.6?-1.:t;vec3 p=born.xyz+go*(1.-exp(-3.2*t))/3.2+vec3(sin(t*7.+k*40.)*.07,t*(.7+.5*k),cos(t*6.+k*30.)*.07);
      a=t<0.?0.:smoothstep(1.6,.7,t)*min(1.,t*12.);vec4 mvPosition=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mvPosition;gl_PointSize=a*clamp((38.+80.*k*k)/gl_Position.w*projectionMatrix[1][1],1.6,16.);}`,
      fragmentShader: `varying float a;void main(){if(a<=0.)discard;${PEARL}gl_FragColor=vec4((vec3(.20,.30,.33)+min(lamps(vWon)*.35,vec3(.6)))*(rim+glint+.12)*a,1.);}`,
    })
  )
  mesh.frustumCulled = false
  mesh.name = 'wake smoke'
  mesh.renderOrder = 6
  let n = 0,
    last = 0,
    due = 0
  return {
    mesh,
    tick(t, race) {
      if (t < last) {
        for (let i = 0; i < N; i++) A.setW(i, -99)
        A.needsUpdate = true
        due = 0
      }
      last = t
      if (!race || t < due) return
      due = t + 0.06
      let any = false
      for (const k of [race.player, ...race.cars]) {
        if (
          k.s < f.from ||
          k.s > f.to ||
          k.air > 0.1 ||
          k.speed < 12 ||
          !R.lane(k.s, k.side) ||
          abs(k.side - R.mix(R.C, k.s)) < 1.7
        )
          continue
        for (const q of [-1, 1])
          for (let j = 0; j < (k === race.player ? 2 : 1); j++) {
            const i = n++ % N
            A.setXYZW(
              i,
              k.x + 1.29 * q * cos(k.a) - 1.33 * sin(k.a),
              k.y + 0.12,
              k.z + 1.29 * q * sin(k.a) + 1.33 * cos(k.a),
              t
            )
            V.setXYZ(i, k.vx * 0.42 + (rand() - 0.5) * 5, 1 + rand() * 2.6, k.vz * 0.42 + (rand() - 0.5) * 5)
            any = true
          }
      }
      if (any) A.needsUpdate = V.needsUpdate = true
    },
  }
}
const rand = random(9091)
