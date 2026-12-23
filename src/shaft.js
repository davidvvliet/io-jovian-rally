// THE FALL: walls of clear blue ice in broken steps, the cove of the icebreaker, pieces of road and ice that fall alongside, the water, the splash.
//   new Shaft(o)      o: the Ocean it belongs to (add, mat, u, c, shelf)
//   .draw(time,p,on,run)
import * as T from 'three'
import { clamp, lerp, random, PI, TAU } from './mesh.js'
import { FROM, LIP, TIP, SEA, COVE, SHIP, REAL } from './shelf.js'
import {
  rim,
  walk,
  wall,
  behind,
  shard,
  Pile,
  sheet,
  tower,
  ease,
  puffs,
  BLOCK,
  BLOCKV,
  ICE,
  HEAD,
  VERT,
  FOG,
  CLOSE,
} from './deep.js'
const PACE = 42,
  G2 = 2.3,
  R2 = REAL / 2 // m/s over the edge; half of the gravity: for the spray, and in the fall
const SWELL =
  'float swell(vec2 p){return .30*sin(p.x*.13+t*1.1)+.22*sin(p.y*.17-t*.9)+.12*sin((p.x+p.y)*.31+t*1.7);}'
const SLOTS = 6 // splashes at one time
export class Shaft {
  constructor(o) {
    const { c, shelf, u, add, mat } = (this.o = o),
      r = random(1977),
      land = (x, z) => c.land(x, z)
    this.u = Object.assign(
      {
        tau: { value: -9 },
        S: { value: Array.from({ length: SLOTS }, () => new T.Vector4(0, -999, 0, -99)) },
        D: { value: Array.from({ length: SLOTS }, () => new T.Vector4(0, -1, 40, 1)) },
        dunk: { value: 9 },
        sunk: { value: 9 },
        into: { value: new T.Vector4() },
      },
      u
    )
    this.next = 0
    const line = walk(rim(c), 1),
      floor = (q) => (q.s < LIP - 1 ? land(q.x, q.z) - shelf.fall(q.s) - 2.2 : SEA - 1.4) // the ice ends just below the water: from under it one looks past it into the open sea
    // ---- walls: blocks in steps that come forward as one goes down. Nothing stands out further than 3.6 m
    const ice = new Pile(0.24)
    const end = (q) => q.s > CLOSE - 0.01,
      ends = [] // the wall across the far end
    for (let i = 0; i < line.length;) {
      const q = line[i],
        small = q.s < LIP - 1,
        w = small ? 4.5 + 2 * r() : 9 + 6 * r(),
        n = ice.p.length / 3
      tower(ice, r, q, w, land(q.x, q.z), floor(q), small ? 0.35 : 1)
      if (end(q)) ends.push([n, ice.p.length / 3])
      i += Math.max(3, Math.round(w * 0.8))
    }
    // the broken end of the road: the same ice under it, from wall to wall
    const cut = walk(
      [
        [1, 0],
        [-1, 0],
      ].map(([q]) => {
        const p = c.at(LIP - 1.2, q * wall(LIP, q))
        return { x: p.x, z: p.z, s: LIP }
      }),
      1
    )
    for (let i = 0; i < cut.length;) {
      const q = cut[i],
        w = 5 + 3.5 * r()
      tower(ice, r, q, w, land(q.x, q.z) - TIP - 1.3, SEA - 7, 0.5)
      i += Math.round(w * 0.75)
    }
    // hanging ice over the first metres of the ocean
    const blocks = mat(
      ICE +
        `uniform float dim;void main(){
      float h=clamp((q.w-at.y)/47.,0.,1.);vec3 c=clear(h,1.);
      // The water plays over the last steps
      float wet=exp(-max(0.,at.y-(${SEA}.))/3.2)*smoothstep(-2.5,0.,at.y-(${SEA}.))*(1.-abs(N.y));vec2 g=vec2(dot(at.xz,vec2(.83,.55)),at.y);
      float net=texture2D(ice,g/9.+vec2(t*.012,-t*.017)).a*texture2D(ice,g.yx/6.7-vec2(t*.015,t*.011)).a;c+=vec3(.04,.40,.46)*wet*(.16+.42*smoothstep(.0,1.,net));float line=at.y-(${SEA}.)-1.1*texture2D(noise,vec2(dot(at.xz,vec2(.061,.053)),t*.02)).r+.2;c=mix(c,vec3(.50,.86,.95),smoothstep(.34,.0,abs(line))*(.35+.4*net));
      // and under it the light of the open water runs down over the ice
      // : fine moving threads, no cells, and towards its lower edge the ice melts into the dark of the water
      float dn=max(0.,(${SEA}.)-at.y),ra=1.-abs(2.*texture2D(noise,g*.105+vec2(t*.011,-t*.014)).r-1.),rb=1.-abs(2.*texture2D(noise,g.yx*.083-vec2(t*.013,t*.009)+.4).r-1.),deep_=under*step(at.y,${SEA}.);
      c*=1.-deep_*.88*smoothstep(1.,5.5,dn);
      c+=vec3(.012,.115,.150)*deep_*exp(-dn/3.6)*(1.-.6*abs(N.y))*(.55+.35*texture2D(noise,g*.031).r+1.5*pow(ra*rb,7.));
      gl_FragColor=vec4(murk(c,at),1.);}`,
      { side: T.FrontSide },
      BLOCK
    )
    this.walls = add(ice.mesh(), blocks)
    this.blocks = blocks
    // what shows between the blocks
    this.behind = (L, floor, top = (q) => land(q.x, q.z) - 0.8) =>
      sheet(L.length, 5, (i, j) => {
        const q = L[i],
          y0 = land(q.x, q.z),
          y = lerp(top(q), floor(q) - 1, j / 4)
        return [q.x + q.nx * 7.5, y, q.z + q.nz * 7.5, 0, 0, 0, y0]
      })
    const back = add(
      this.behind(line, floor),
      mat(
        HEAD +
          'void main(){float h=clamp((q.w-at.y)/47.,0.,1.);vec3 c=mix(vec3(.05,.30,.48),vec3(.004,.05,.11),smoothstep(0.,.7,h));c=mix(c,vec3(.002,.016,.022),smoothstep(-.5,2.5,' +
          SEA.toFixed(1) +
          '-at.y));gl_FragColor=vec4(murk(c,at),1.);}'
      )
    )
    this.back = back.material
    // ---- the snow at the edge, bent over it
    const bend = [
      [3.4, 0.1],
      [1.0, 0.14],
      [-0.2, 0.02],
      [-0.45, -0.34],
      [-0.25, -0.85],
      [0.6, -1.3],
    ]
    this.brim = (line) =>
      sheet(line.length, bend.length, (i, j) => {
        const q = line[i],
          k =
            1 +
            0.8 * Math.sin(i * 0.37) * Math.sin(i * 0.113 + 1) +
            0.45 * Math.sin(i * 1.3) +
            0.3 * Math.sin(i * 2.9),
          [a, y] = bend[j],
          x = q.x + q.nx * (a < 0 ? a * k : a),
          z = q.z + q.nz * (a < 0 ? a * k : a)
        return [x, (j < 2 ? land(x, z) : land(q.x, q.z)) + y * (y < 0 ? k : 1), z, i, j / 5, 0, 0]
      })
    const snow = add(
      this.brim(line),
      mat(
        HEAD +
          `void main(){
      float n=texture2D(noise,vec2(q.x*.031,q.y*.4)).r,m=texture2D(ice,vec2(q.x*.12,q.y*.45)).r;vec3 c=mix(vec3(.90,.95,.98),vec3(.36,.66,.84),smoothstep(.42,.95,q.y+(n-.5)*.5));c*=.70+.45*m;gl_FragColor=vec4(murk(c*.92,at),1.);}`
      )
    )
    this.snow = snow.material
    // Somebody most of a lap late falls on past that end (ocean.js, look). For him it is gone, like the ice behind it
    this.ends = [
      [this.walls, (k) => ends.some(([a, b]) => k >= a && k < b)],
      [back, (k) => end(line[Math.floor(k / 5)])],
      [snow, (k) => end(line[Math.floor(k / bend.length)])],
    ].map(([m, hit]) => [m.geometry, behind(m.geometry, hit)])
    // ---- slabs of the torn road that still hang on the edge
    const road = new Pile(0.13),
      paint = (x) => {
        const h = c.road.half(LIP),
          e = Math.abs(x)
        return e > h - 1.1
          ? Math.round(x * 7) & 1
            ? [0.88, 0.92, 0.95]
            : [0.06, 0.17, 0.4]
          : Math.abs(x - c.road.salt(LIP)) < 2.8
            ? [0.205, 0.08, 0.045]
            : [0.13, 0.25, 0.33]
      }
    for (let x = -12.5; x < 12.6;) {
      const w = 2.2 + 2.6 * r(),
        l = 4 + 4.5 * r(),
        out = -l * 0.5 + 0.6 + 3.2 * r(),
        m = x + w / 2,
        p = c.at(LIP + out, m),
        n = c.at(LIP - 1, m),
        a = p.a + (r() - 0.5) * 0.16,
        tip = 0.27 + 0.26 * r(),
        fx = Math.sin(a),
        fz = -Math.cos(a),
        R = (r() - 0.5) * 0.12
      road.add(
        shard(r, [w * 1.02, 1.15, l], 3, 0.05),
        [Math.cos(a), R, Math.sin(a)],
        [fx * Math.sin(tip), Math.cos(tip), fz * Math.sin(tip)],
        [-fx * Math.cos(tip), Math.sin(tip), -fz * Math.cos(tip)],
        [p.x, land(n.x, n.z) - TIP - 0.95 - Math.max(0, out) * 0.36 - 0.25 * r(), p.z],
        land(n.x, n.z),
        r() * 40,
        [...paint(m), 1, 0, 0, 0, 0]
      )
      x += w
    }
    // ---- what falls alongside. Every piece starts so that it is near the kart when the kart comes by: tau is the kart's time since the edge
    const at0 = c.at(LIP),
      y0 = (this.y0 = land(at0.x, at0.z) - TIP + 0.3),
      kart = (this.kart = (u) => y0 - PACE * shelf.steep() * u - R2 * u * u),
      fall = new Pile(0.16),
      hits = []
    // Few, large and slow: they came loose some seconds before and turn beside the way, never in it
    for (let i = 0; i < 20; i++) {
      const s = lerp(LIP + 22, LIP + 146, (i + r()) / 20),
        u = (s - LIP) / PACE,
        x = lerp(2.5, -4, ease(u / 3)) + (i & 1 ? -1 : 1) * (9.4 + 3.6 * r()),
        tar = i % 5 === 1,
        p = c.at(s, x),
        want = kart(u) + (r() - 0.45) * 17,
        T = 1.6 + 2.6 * r(),
        top = want + R2 * T * T
      if (want < SEA - 2 || top > land(p.x, p.z) - 1.5) continue
      const size = tar
          ? [3 + 2 * r(), 1.0, 3.2 + 2.2 * r()]
          : r() < 0.4
            ? [2.6 + 2 * r(), 2 + 1.6 * r(), 2.4 + 1.6 * r()]
            : [1 + 1.2 * r(), 0.9 + 0.9 * r(), 1 + r()],
        T0 = u - T,
        spin = (r() < 0.5 ? -1 : 1) * (0.12 + 0.38 * r()),
        q = r() * TAU
      fall.add(
        shard(r, size, tar ? 3 : 4, tar ? 0.05 : 0.14),
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
        [0, 0, 0],
        0,
        r() * 40,
        tar ? [...paint((r() - 0.5) * 9), 1, p.x, top, p.z, T0] : [spin, q, 0, 0, p.x, top, p.z, T0]
      )
      hits.push([p.x, p.z, T0 + Math.sqrt((top - SEA) / R2), Math.max(...size)])
    }
    const split = (p) => {
      const g = p.mesh(),
        b = g.getAttribute('b').array,
        n = b.length / 8,
        A = new Float32Array(n * 4),
        B = new Float32Array(n * 4)
      for (let i = 0; i < n; i++)
        for (let k = 0; k < 4; k++) {
          A[i * 4 + k] = b[i * 8 + k]
          B[i * 4 + k] = b[i * 8 + 4 + k]
        }
      g.setAttribute('b', new T.BufferAttribute(A, 4))
      g.setAttribute('d', new T.BufferAttribute(B, 4))
      return g
    }
    const tar = `if(tint.a>.5){vec4 A=texture2D(ice,fu/3.1);float up=smoothstep(.6,.9,N.y),grit=texture2D(noise,fu*.9).r;vec3 top=tint.rgb*(.7+.7*grit)*(.6+.8*A.r);top=mix(top,vec3(.62,.86,.95),A.g*.45);c=mix(mix(c,vec3(.05,.15,.24)*(.5+A.r),.35),top*q.x*1.5*(1.-.45*h),up);c+=vec3(.50,.74,.85)*pow(max(q.y,0.),1.6)*.5*(1.-.5*h);}`
    const pieces = mat(
      ICE +
        `varying vec4 tint;void main(){float h=clamp((q.w-at.y)/47.,0.,1.);vec3 c=clear(h*.8,1.12);${tar}gl_FragColor=vec4(murk(c,at),1.);}`,
      { uniforms: this.u, side: T.FrontSide },
      BLOCKV +
        `attribute vec4 b,d;uniform float tau;varying vec4 tint;
      void main(){q=a;N=normal;tint=vec4(b.rgb,b.w);vec3 l=position;float y=0.;
        if(d.w!=0.){float T_=max(0.,tau-d.w);l*=smoothstep(0.,.35,T_);float w=(b.w>.5?.34:b.x)*T_,f=b.w>.5?d.x:b.y;vec3 e=normalize(vec3(sin(f),.35*cos(f*3.),cos(f)));l=l*cos(w)+cross(e,l)*sin(w)+e*dot(e,l)*(1.-cos(w));l+=d.xyz;y=d.y-${R2.toFixed(4)}*T_*T_;l.y+=y-d.y;q.w=d.y+1.;if(y<${SEA - 3}.||T_<=0.)l=vec3(0.,-999.,0.);}
        at=l;V=normalize(cameraPosition-at);plane(position,normal,vec3(0.));gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);}`
    )
    add(split(road), pieces)
    this.fall = add(split(fall), pieces)
    // ---- the water: long swell, webs of foam along the ice and in the wash, pale light on it from above
    {
      const P = rim(c).filter((p) => p.s >= LIP - 1),
        b = [1e9, -1e9, 1e9, -1e9]
      for (const p of P) {
        b[0] = Math.min(b[0], p.x)
        b[1] = Math.max(b[1], p.x)
        b[2] = Math.min(b[2], p.z)
        b[3] = Math.max(b[3], p.z)
      }
      const U = 3,
        nx = Math.ceil((b[1] - b[0] + 10) / U) + 1,
        nz = Math.ceil((b[3] - b[2] + 10) / U) + 1,
        D = new Float32Array(nx * nz),
        pool = (x, z, d) => {
          if (d < -2) return 0
          const q = c.project(x, z)
          return q.d > 16
            ? 0
            : Math.exp(-((((q.side ?? 0) - shelf.stream(q.s)) / 4.6) ** 2)) *
                ease((q.s - 884) / 30) *
                (1 - ease((q.s - 952) / 14))
        }
      const near = line.filter((_, i) => i % 2 === 0)
      for (let j = 0; j < nz; j++)
        for (let i = 0; i < nx; i++) {
          const x = b[0] - 5 + i * U,
            z = b[2] - 5 + j * U
          let m = 1e9,
            s = 1
          for (const q of near) {
            const dx = x - q.x,
              dz = z - q.z,
              e = dx * dx + dz * dz
            if (e < m) {
              m = e
              s = dx * q.nx + dz * q.nz > 0 ? -1 : 1
            }
          }
          D[j * nx + i] = s * Math.sqrt(m)
        }
      const inb = (i, j) => [0, 1, nx, nx + 1].some((k) => D[j * nx + i - k] > -5)
      this.sea = add(
        sheet(
          nz,
          nx,
          (j, i) => [
            b[0] - 5 + i * U,
            SEA,
            b[2] - 5 + j * U,
            D[j * nx + i],
            pool(b[0] - 5 + i * U, b[2] - 5 + j * U, D[j * nx + i]),
          ],
          (j, i) => inb(i, j)
        ),
        mat(
          HEAD +
            `uniform vec4 S[${SLOTS}];varying float wash;${SWELL}void main(){
        vec3 V=normalize(cameraPosition-at);vec2 p=at.xz;float n=texture2D(noise,p*.012+vec2(t*.011,t*.008)).r,m=texture2D(noise,p.yx*.027-vec2(t*.016,t*.010)).g,k=n*.6+m*.4;
        vec2 w=vec2(n,m)*.05;float f1=texture2D(ice,p/5.3+w+vec2(t*.016,0.)).a,f2=texture2D(ice,p.yx/2.1-w*2.-vec2(0.,t*.022)).a;
        float w1=texture2D(ice,p/23.+w*2.+vec2(t*.013,0.)).r,w2=texture2D(ice,p.yx/9.5+w-vec2(0.,t*.021)).r,chop=w1*.55+w2*.6;vec3 c=mix(vec3(.002,.018,.036),vec3(.008,.115,.165),smoothstep(.36,.70,chop*.6+k*.4));c+=vec3(.06,.30,.36)*smoothstep(.62,.80,chop)*.35;c+=vec3(.05,.15,.20)*pow(1.-abs(V.y),2.5);
        // The day falls through the crack and lies on the water where the current runs: there one goes in
        c+=vec3(.030,.36,.44)*q.y*(.35+1.5*smoothstep(.34,.72,chop*.6+k*.4))+vec3(.50,.95,1.)*q.y*smoothstep(.60,.78,chop)*.75;
        float torn=texture2D(noise,p*.083+w).r,foam=max(smoothstep(4.4,-1.2,q.x+(torn-.35)*7.)*.85,smoothstep(.56,.74,n*.6+torn*.42)*.40);
        for(int i=0;i<${SLOTS};i++){float g=t-S[i].w,e=distance(p,S[i].xz);if(g>0.&&g<7.)foam=max(foam,(smoothstep(1.6+g*4.,.0,abs(e-g*6.5))*.9+smoothstep(3.+g*3.5,0.,e))*smoothstep(7.,1.5,g));}
        foam=min(foam,.56);float lace=f1*.62+f2*.38,web=smoothstep(1.02-foam*.85,1.16-foam*.72,lace);c+=vec3(.05,.20,.23)*foam*(1.-web);c=mix(c,mix(vec3(.16,.50,.62),vec3(.66,.91,.97),smoothstep(.3,.9,lace)*(.45+.6*w1)),web*step(.02,foam)*.80);
        if(under>.5){c=mix(vec3(.05,.34,.44),vec3(.62,.95,1.),smoothstep(.42,.75,k))*(.35+.85*abs(V.y));c=mix(c,vec3(.70,.95,1.),smoothstep(.1,.9,foam)*.35*(.4+f1));
          // From below one looks out only through a round window; flatter than that, water mirrors the deep
          c=mix(vec3(.008,.062,.092)+vec3(.03,.20,.25)*smoothstep(.50,.72,k),c,smoothstep(.30,.72,abs(V.y)))+vec3(.05,.33,.40)*q.y*(.35+smoothstep(.40,.75,k));}
        gl_FragColor=vec4(murk(c,at),1.);}`,
          { uniforms: this.u },
          'attribute vec4 a;uniform float t;varying vec4 q;varying vec3 at;varying float wash;' +
            SWELL +
            'void main(){q=a;wash=0.;at=position;at.y+=swell(at.xz);gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);}'
        )
      )
      // ---- floes. Never where the karts go in
      const floes = new Pile(0.2)
      let n = 0
      for (let i = 0; i < 2400 && n < 150; i++) {
        const a = Math.floor(r() * nx),
          e = Math.floor(r() * nz),
          d = D[e * nx + a],
          x = b[0] - 5 + a * U,
          z = b[2] - 5 + e * U,
          w = n < 44 ? 2 + 6.5 * r() ** 1.7 : 0.45 + 1.3 * r() ** 2
        if (d < w * 0.6) continue
        const q = c.project(x, z)
        if (q.d < 6.5 + w * 0.5 && q.s > LIP + 48) continue
        const h = 0.9 + 1.2 * r() + w * 0.12,
          y = r() * TAU,
          up = 0.25 * h
        floes.add(
          shard(r, [w, n < 44 ? h : h * 0.4, w * (0.6 + 0.5 * r())], n < 44 ? 5 : 1, 0.1),
          [Math.cos(y), 0, Math.sin(y)],
          [0, 1, 0],
          [-Math.sin(y), 0, Math.cos(y)],
          [x, SEA + up, z],
          SEA + 14,
          r() * 40,
          [x, z, r() * TAU, w]
        )
        n++
      }
      add(
        floes.mesh(),
        mat(
          ICE +
            `void main(){vec3 c=clear(.10,.95);float low=smoothstep(.35,-.25,at.y-(${SEA}.));c=mix(c,vec3(.80,.96,1.),smoothstep(.45,.0,abs(at.y-(${SEA}.)-.12))*.7);c=mix(c,vec3(.03,.36,.46),low*.75);gl_FragColor=vec4(murk(c,at),1.);}`,
          { side: T.FrontSide },
          BLOCKV +
            `attribute vec4 b;uniform float t;${SWELL}void main(){q=a;N=normal;vec3 l=position;vec2 e=l.xz-b.xy;l.y+=swell(b.xy)+e.x*.035*sin(t*.8+b.z)+e.y*.035*cos(t*.7+b.z*2.);at=l;V=normalize(cameraPosition-at);plane(position,normal,V);gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);}`
        )
      )
    }
    // ---- the light that comes down with one: soft sheets, all from the same side, gone before they reach the water
    {
      this.rays = (list) => {
        const V = [],
          K = []
        for (const [x, y, z, w] of list) {
          V.push(x, y, z, w)
          K.push(r(), y - SEA)
        }
        const g = new T.InstancedBufferGeometry()
        g.setAttribute('position', new T.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3))
        g.setIndex([0, 1, 2, 0, 2, 3])
        g.setAttribute('v', new T.InstancedBufferAttribute(new Float32Array(V), 4))
        g.setAttribute('k', new T.InstancedBufferAttribute(new Float32Array(K), 2))
        g.instanceCount = V.length / 4
        return g
      }
      const list = []
      for (let i = 0; i < 13; i++) {
        const s = lerp(LIP + 16, CLOSE - 6, (i + 0.5 * r() + 0.2) / 13),
          x = ((i % 3) - 1) * 8.5 + (r() - 0.5) * 4,
          p = c.at(s, x)
        list.push([p.x, land(p.x, p.z) + 1, p.z, 5 + 5 * r()])
      }
      this.rayed = add(
        this.rays(list),
        mat(
          `uniform sampler2D noise;uniform float t;varying vec3 e;varying float far;void main(){float n=texture2D(noise,vec2(e.x*.22+e.z,e.y*.05+t*.010)).r,m=texture2D(noise,vec2(e.x*.61+e.z*3.,t*.017)).g;
        gl_FragColor=vec4(vec3(.30,.72,.86)*pow(1.-e.x*e.x,2.)*(.25+1.2*smoothstep(.34,.70,n*.6+m*.4))*pow(1.-e.y,1.35)*smoothstep(0.,.06,e.y)*far*.40,1.);}`,
          { transparent: true, depthWrite: false, blending: T.AdditiveBlending },
          `attribute vec4 v;attribute vec2 k;varying vec3 e;varying float far;
        void main(){vec3 A=normalize(vec3(.20,-1.,.13)),o=v.xyz+A*position.y*k.y,X=normalize(cross(A,cameraPosition-o));e=vec3(position.xy,k.x);far=smoothstep(7.,26.,distance(o.xz,cameraPosition.xz));gl_Position=projectionMatrix*viewMatrix*vec4(o+X*position.x*v.w*(1.+.35*position.y),1.);}`
        ),
        11
      ).material
    }
    // ---- ice dust: it falls as slowly as the kart does, so it hangs beside it and glints
    {
      const list = []
      for (let i = 0; i < 420; i++) {
        const s = lerp(LIP + 4, LIP + 150, r()),
          u = (s - LIP) / PACE,
          p = c.at(s, (r() + r() - 1) * 13)
        list.push([p.x, Math.max(SEA + 1, kart(u) + (r() - 0.4) * 22), p.z, r()])
      }
      this.motes = (list) => {
        const g = new T.InstancedBufferGeometry()
        g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
        g.setIndex([0, 1, 2, 0, 2, 3])
        g.setAttribute('k', new T.InstancedBufferAttribute(new Float32Array(list.flat()), 4))
        g.instanceCount = list.length
        return g
      }
      this.moted = add(
        this.motes(list),
        mat(
          'varying vec2 e;varying float b;void main(){float d=length(e),r=max(0.,1.-d);gl_FragColor=vec4(vec3(.62,.92,1.)*(r*r*r*1.6+max(0.,1.-abs(e.x)*9.)*r*.5+max(0.,1.-abs(e.y)*9.)*r*.5)*b,1.);}',
          { uniforms: this.u, transparent: true, depthWrite: false, blending: T.AdditiveBlending },
          `attribute vec4 k;uniform float tau;varying vec2 e;varying float b;
        void main(){e=position.xy;float f=6.2832*k.w;vec3 o=k.xyz+vec3(.5*sin(tau*.6+f),-2.2*(tau-1.6),.5*cos(tau*.5+f*3.)),v=cameraPosition-o;float d=length(v),g=sin(tau*(1.5+3.*k.w)+f*7.);b=(.16+.84*g*g*g*g)*smoothstep(1.5,5.,d)*smoothstep(90.,40.,d)*smoothstep(${SEA}.,${SEA + 20}.,o.y)*step(-2.,tau);
          v/=d;vec3 X=normalize(cross(vec3(0.,1.,0.),v)),Y=cross(v,X);gl_Position=b>.01?projectionMatrix*viewMatrix*vec4(o+(X*e.x+Y*e.y)*(.07+.06*k.w)*(1.+.05*d),1.):vec4(2.,2.,2.,1.);}`
        ),
        11
      ).material
    }
    // ---- the splash. A kart comes in flat and fast, so the water tears up in two sheets along its way that meet before its nose. No air, so no mist:
    // every drop flies its own arc and falls back. The sheets thin out and break into threads, and from their rims stand jets that part into drops
    const THROW = `uniform vec4 S[${SLOTS}],D[${SLOTS}];
      vec3 leave(float w,float slot,out vec3 v,out float born){vec4 s=S[int(slot+.5)],d=D[int(slot+.5)];vec3 F=vec3(d.x,0.,d.y),X=vec3(-d.y,0.,d.x);float q=abs(w),m=d.z*.32*(1.-pow(q,1.3)),f=.5+.5*sin(w*19.+slot*2.4+1.9*sin(w*7.+slot));
        born=m/max(d.z,1.);v=normalize(X*sign(w)*smoothstep(0.,.45,q)+F*(1.-q)*.9+vec3(0.,.001,0.))*(2.6+1.5*f)+F*d.z*.20+vec3(0.,(4.6+4.8*f*f)*(.70+.30*q)*d.w,0.);return s.xyz+F*m+X*sign(w)*1.25*smoothstep(0.,.3,q);}`
    {
      const N = 84,
        M = 7,
        Q = [],
        I = []
      for (let k = 0; k < SLOTS; k++) {
        const o = Q.length / 3
        for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) Q.push((i / N) * 2 - 1, j / M, k)
        for (let j = 0; j < M; j++)
          for (let i = 0; i < N; i++) {
            const a = o + j * (N + 1) + i
            I.push(a, a + 1, a + N + 2, a, a + N + 2, a + N + 1)
          }
      }
      const g = new T.BufferGeometry()
      g.setAttribute('position', new T.Float32BufferAttribute(Q, 3))
      g.setIndex(I)
      add(
        g,
        mat(
          `uniform sampler2D noise;varying vec3 q;varying float age,high;void main(){if(age<=0.||high<0.)discard;
        // threads that the water is drawn out into, fine beside coarse; the higher and the older, the more of the sheet between them is gone
        float n=texture2D(noise,vec2(q.x*8.+q.z*.3,q.y*.10-age*.05)).g,m=texture2D(noise,vec2(q.x*21.,q.y*.16-age*.08)).r,k=n*.55+m*.45,tear=mix(.20,.62,clamp(q.y*.62+age*.75,0.,1.)),a=smoothstep(tear-.03,tear+.05,k);if(a<.02)discard;
        float rib=smoothstep(.46,.66,k),rim=1.-smoothstep(tear,tear+.09,k);
        vec3 c=mix(vec3(.018,.17,.25),vec3(.12,.52,.64),clamp(q.y*.7+(n-.5)*1.2,0.,1.));c=mix(c,vec3(.86,.98,1.),clamp(rib*.70+rim*.45*q.y,0.,1.));
        a*=mix(.34,.88,max(rib,rim*q.y))*smoothstep(1.5,.7,age)*smoothstep(0.,.3,high);gl_FragColor=vec4(c*a,a);}`,
          {
            uniforms: this.u,
            transparent: true,
            depthWrite: false,
            side: T.DoubleSide,
            blending: T.CustomBlending,
            blendSrc: T.OneFactor,
            blendDst: T.OneMinusSrcAlphaFactor,
          },
          `uniform float t;varying vec3 q;varying float age,high;${THROW}
        void main(){q=position;vec3 v;float born,h=1.;vec3 o=leave(q.x,q.z,v,born);age=t-S[int(q.z+.5)].w-born;float g=max(0.,age-.24*(1.-q.y));v.y*=.62+.38*q.y;o+=v*g-vec3(0.,${G2}*g*g,0.);high=o.y-(${SEA}.);gl_Position=age>0.&&age<1.5?projectionMatrix*viewMatrix*vec4(o,1.):vec4(2.,2.,2.,1.);}`
        ),
        12
      )
    }
    {
      const A = [],
        B = []
      for (const [x, z, h, w] of hits)
        for (let i = 0; i < 9; i++) {
          A.push(x, z, -1, h - 0.05)
          B.push((i + r()) / 9, r(), r(), 0.5 + 0.25 * w)
        }
      for (let k = 0; k < SLOTS; k++)
        for (let i = 0; i < 96; i++) {
          const w = (i + 1.6 * r()) / 48 - 1,
            u = r(),
            l = r()
          for (let b = 0; b < 5; b++) {
            A.push(w + (r() - 0.5) * 0.012, b, k, 0.05 * r())
            B.push(u, l, r(), 0.45 + 0.95 * r() * r())
          }
        }
      const g = new T.InstancedBufferGeometry()
      g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
      g.setIndex([0, 1, 2, 0, 2, 3])
      g.setAttribute('A', new T.InstancedBufferAttribute(new Float32Array(A), 4))
      g.setAttribute('B', new T.InstancedBufferAttribute(new Float32Array(B), 4))
      g.instanceCount = A.length / 4
      add(
        g,
        mat(
          'varying vec2 e;varying float a;void main(){float d=1.-dot(e,e);if(d<0.)discard;float k=a*smoothstep(0.,.55,d)*(.72+.28*e.y);gl_FragColor=vec4(mix(vec3(.62,.90,.97),vec3(1.),smoothstep(.3,.9,d))*k,k);}',
          {
            uniforms: this.u,
            transparent: true,
            depthWrite: false,
            blending: T.CustomBlending,
            blendSrc: T.OneFactor,
            blendDst: T.OneMinusSrcAlphaFactor,
          },
          `attribute vec4 A,B;uniform float tau,t;varying vec2 e;varying float a;${THROW}
        void main(){e=position.xy;vec3 v,o;float g,born;if(A.z<0.){g=tau-A.w;float w=B.x*6.2832;v=vec3(cos(w)*(1.+2.*B.y),3.+6.*B.z,sin(w)*(1.+2.*B.y))*B.w;o=vec3(A.x,${SEA}.,A.y);}
          else{o=leave(A.x,A.z,v,born);g=t-S[int(A.z+.5)].w-born-A.w;v*=vec3(1.+.5*B.y,(.86+.40*B.x)*(.70+.42*B.z),1.+.5*B.y);}
          float on=step(0.,g);g=max(g,0.);o+=v*g-vec3(0.,${G2}*g*g,0.);v.y-=${2 * G2}*g;float far=distance(o,cameraPosition);a=on*step(${SEA}.,o.y)*smoothstep(2.,5.,far)*smoothstep(3.4,2.4,g);
          vec3 d=normalize(v),x=normalize(cross(d,cameraPosition-o));gl_Position=a>.01?projectionMatrix*viewMatrix*vec4(o+x*e.x*(.010+.013*B.z)*B.w*(1.+.07*far)+d*e.y*(.018+.010*length(v))*B.w*(1.+.02*far),1.):vec4(2.,2.,2.,1.);}`
        ),
        13
      )
    }
    // ---- under the surface: the bubbles that go in with the kart, and the moment one sees nothing but them
    {
      const n = 420,
        K = new Float32Array(n * 4)
      for (let i = 0; i < n; i++)
        K.set([(r() - 0.5) * 7, (r() - 0.5) * 4.5, 1.5 * r() ** 1.8, 0.035 + 0.16 * r() ** 2.4], i * 4)
      const g = new T.InstancedBufferGeometry()
      g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
      g.setIndex([0, 1, 2, 0, 2, 3])
      g.setAttribute('k', new T.InstancedBufferAttribute(K, 4))
      g.instanceCount = n
      add(
        g,
        mat(
          'varying vec2 e;varying float far;void main(){float d=length(e);if(d>1.)discard;float rimm=smoothstep(.55,.95,d)*(1.-smoothstep(.95,1.,d)),hot=smoothstep(.34,.0,distance(e,vec2(-.35,.42)));gl_FragColor=vec4(vec3(.55,.90,1.)*(rimm*.8+.10)+vec3(1.)*hot,1.)*far;}',
          { uniforms: this.u, transparent: true, depthWrite: false, blending: T.AdditiveBlending },
          `attribute vec4 k;uniform float dunk;uniform vec4 into;uniform vec3 way;varying vec2 e;varying float far;
        void main(){e=position.xy;float g=dunk-k.z;vec3 o=into.xyz+way*k.z+vec3(k.x,k.y+1.8*g+.25*sin(g*5.+k.x*9.),k.x*.7+.3*cos(g*4.+k.y*7.));vec3 v=normalize(cameraPosition-o),X=normalize(cross(vec3(0.,1.,0.),v)),Y=cross(v,X);far=smoothstep(3.4,1.6,g)*.9*smoothstep(1.6,4.5,distance(o,cameraPosition))*step(cameraPosition.y,${SEA + 0.3});gl_Position=g>0.&&g<3.4&&o.y<${SEA}.?projectionMatrix*viewMatrix*vec4(o+(X*e.x+Y*e.y)*k.w*(1.+.3*g),1.):vec4(2.,2.,2.,1.);}`
        ),
        13
      )
      this.u.way = { value: new T.Vector3() }
      this.o.to.children.at(-1).material.uniforms.way = this.u.way
      this.veil = add(
        new T.PlaneGeometry(2, 2),
        mat(
          'uniform float sunk;varying vec2 e;void main(){float up=.5+.5*e.y;gl_FragColor=vec4(mix(vec3(.010,.075,.115),vec3(.20,.56,.66),up*up),.88*smoothstep(.26,.0,sunk));}',
          { uniforms: this.u, transparent: true, depthWrite: false, depthTest: false },
          'varying vec2 e;void main(){e=position.xy;gl_Position=vec4(position.xy,0.,1.);}'
        ),
        60
      )
    }
  }
  splash(k, time) {
    const i = (this.next = (this.next + 1) % SLOTS),
      a = k.travel ?? k.heading ?? k.a
    this.u.S.value[i].set(k.x, SEA, k.z, time)
    // a clean entry throws up little water, a crooked one a lot
    this.u.D.value[i].set(
      Math.sin(a),
      -Math.cos(a),
      clamp(k.speed, 18, 50),
      1.25 - 0.45 * this.o.shelf.ride.entry(k, a)
    )
  }
  // on: somebody may be down there. run: metres of the player since the edge of the road or of the crevasse, below 0 before
  draw(time, p, on, run) {
    const race = this.o.view.race,
      u = this.u
    if (!on) {
      this.start = null
      this.into = null
      u.tau.value = -9
      u.dunk.value = 9
      this.veil.visible = false
      for (const s of u.S.value) s.w = -99
      this.was = null
      return
    }
    if (run > -42 && run < 60) this.start ??= time - run / Math.max(24, p.speed)
    else if (run < -60) this.start = this.into = null
    u.tau.value = this.start == null ? -9 : time - this.start
    const all = (this.all ??= []),
      was = (this.was ??= [])
    all.length = 0
    all.push(p, ...race.cars)
    all.forEach((k, i) => {
      if (k.wet && !was[i] && k.y > SEA - 9) {
        this.splash(k, time)
        if (!i) {
          this.into = time
          u.into.value.set(k.x, SEA - 0.6, k.z, 0)
          const v = Math.min(p.speed, 44),
            a = p.travel ?? p.heading
          u.way.value.set(Math.sin(a) * v, -9, -Math.cos(a) * v)
        }
      }
      was[i] = !!k.wet
    })
    u.dunk.value = this.into == null ? 9 : time - this.into
    // The veil comes when the lens goes through the surface, not the kart
    if (this.into == null) this.through = null
    else if (this.o.view.cam.position.y < SEA + 0.35) this.through ??= time
    u.sunk.value = this.through == null ? 9 : time - this.through
    this.veil.visible = u.sunk.value < 0.26
  }
}
