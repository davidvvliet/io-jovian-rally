// THE OCEAN UNDER THE ICE: what one sees of Europa from the edge down to the geyser. Rules: shelf.js, the falls: shaft.js (last lap), cleft.js (the crevasse of lap 2), tools: deep.js.
// What is drawn depends on where the kart is that one looks at, never on the lap alone. Four groups: `gone` only the last lap, `cleft` only lap 2, `sea` both, `tube` the geyser's chimney and its crater
//   new Ocean(view,shelf)   after the track, landmarks and karts     .draw(t) before every picture     .camera(cam,p)     .sight(cam) the camera for the sky
// An abyss: a ridge of black lava with nothing on either side, the ice as a dim ceiling with one bright crack that runs above the current
// to the geyser, black smokers with a glow at the mouth. Current, crack and smokers all show the same way.
import * as T from 'three'
import { clamp, lerp, random, finishBuild, PI, TAU } from './mesh.js'
import { FROM, LIP, DEEP, SEA, LIFT, END, VENTS, SHORT, STACKS } from './shelf.js'
import {
  holeMap,
  HOLE,
  HOLEV,
  ease,
  CLOSE,
  sheet,
  shard,
  Pile,
  clearIce,
  basalt,
  puffs,
  cloud,
  FOG,
  VERT,
  HEAD,
  BLOCK,
  BLOCKV,
  ICE,
} from './deep.js'
import { Shaft } from './shaft.js'
import { Cleft, cleft, grains } from './cleft.js'
import { lamps } from './lamps.js'
import { Icework } from './icework.js'
import { Seaways } from './seaways.js'
export { HOLE, HOLEV }
const TOP = 23,
  FLOOR0 = 876,
  FLOOR1 = 1444,
  ONE = 1056 // the ice above the ridge; the ridge from, to; from ONE on both ways in are the same
const CRATER = [
  [-13, 5.5],
  [-9, 7],
  [-4, 8],
  [1, 8],
  [5, 6.5],
] // [metres past the rim of the geyser's way, radius]: where it breaks through the surface
const DOOR = 27 // m along that way at which it goes into the ice
const bend = (x) => Math.atan2(Math.sin(x), Math.cos(x))
export class Ocean {
  // later: build() makes it in bites
  constructor(view, shelf, later) {
    if (!later) finishBuild(this.build(view, shelf))
  }
  *build(view, shelf) {
    const c = (this.c = view.c),
      scene = (this.scene = view.scene),
      W = shelf.way,
      sea = shelf.sea,
      RIM = (this.rim = W.rim)
    this.view = view
    this.shelf = shelf
    const shut = sea.d.shut
    sea.d.shut = false // it is built open: shut, the strip lies up in the ice, and what begins on it as well
    this.outline = cleft(c, shelf)
    yield
    this.maps = holeMap(
      c,
      shelf,
      CRATER.map(([t, r]) => ({ ...W.at(RIM + t), r })),
      this.outline
    )
    yield
    for (const f of [clearIce, basalt, cloud, puffs]) {
      f()
      yield
    }
    const u = (this.u = {
      ice: { value: clearIce() },
      rock: { value: basalt() },
      noise: { value: cloud() },
      puff: { value: puffs() },
      t: { value: 0 },
      under: { value: 0 },
      dusk: { value: 0 },
      here: { value: 0 },
      gust: { value: 0 },
      lamp: { value: new T.Vector4(0, 0, 0, 1) },
      beam: { value: 0 },
      lane: { value: 0 },
      pale: { value: new T.Vector4(0, 0, 0, 0) },
      fire: { value: new T.Vector4(0, 0, 0, 0) },
    }) // lane: 1 for who came through the crevasse
    const mat = (this.mat = (fragmentShader, o = {}, vertexShader = VERT) =>
      new T.ShaderMaterial({ uniforms: u, vertexShader, fragmentShader, side: T.DoubleSide, ...o }))
    const add = (this.add = (g, m, order = 0, to = this.to) => {
      const o = new T.Mesh(g, m)
      o.frustumCulled = false
      o.renderOrder = order
      to.add(o)
      return o
    })
    const glow = { transparent: true, depthWrite: false, blending: T.AdditiveBlending },
      cover = {
        transparent: true,
        depthWrite: false,
        blending: T.CustomBlending,
        blendSrc: T.OneFactor,
        blendDst: T.OneMinusSrcAlphaFactor,
      }
    this.group = new T.Group()
    const r = random(5)
    for (const k of ['gone', 'sea', 'tube']) this.group.add((this[k] = new T.Group()))
    this.to = this.gone
    const floor = (s, x) => {
      const p = c.at(s, x)
      return [p.x, c.land(p.x, p.z) - DEEP, p.z]
    }
    // The ice above follows the way in long waves, not every hill of the surface: so one sees far along the crack
    const H = []
    for (let s = FLOOR0; s <= FLOOR1; s += 9) {
      const p = c.at(s)
      H.push(p.x, p.z, c.land(p.x, p.z) - DEEP + TOP)
    }
    const long = (x, z) => {
      let m = 0,
        y = 0
      for (let i = 0; i < H.length; i += 3) {
        const d = (x - H[i]) ** 2 + (z - H[i + 1]) ** 2 + 500,
          w = 1 / (d * d)
        m += w
        y += w * H[i + 2]
      }
      return y / m
    }
    const over = (this.over = (x, z) =>
      long(x, z) +
      1.1 * Math.sin(x * 0.13 + z * 0.05) +
      0.9 * Math.sin(z * 0.17 - x * 0.04) +
      0.5 * Math.sin(x * 0.41 + z * 0.37))
    this.shaft = new Shaft(this)
    yield
    this.cleft = new Cleft(this)
    yield
    this.lamps = lamps(this)
    yield
    this.play = new Icework(this)
    yield
    const parts = (f) => {
      f(this.gone, (s) => s < ONE)
      f(this.sea, (s) => s >= ONE)
    }
    yield
    // ---- the crack above the current, from the hole to the geyser
    const line = (s) => shelf.stream(s) * 0.62,
      crack = []
    for (let s = CLOSE - 6; s <= LIFT + 22; s += 4) {
      const p = c.at(s, line(s) + 2.2 * (r() - 0.5))
      crack.push([p.x, p.z, s])
    }
    const far = (x, z) => {
      let m = 1e9,
        k = 0
      for (let i = 1; i < crack.length; i++) {
        const [ax, az, s] = crack[i - 1],
          [bx, bz] = crack[i],
          dx = bx - ax,
          dz = bz - az,
          v = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)),
          e = Math.hypot(x - ax - v * dx, z - az - v * dz)
        if (e < m) {
          m = e
          k = s + 4 * v
        }
      }
      return [m, k]
    }
    yield
    // ---- smokers beside the ridge: tall, crooked, on the outside of the way, and never in it
    const ways = (this.ways = new Seaways(this)),
      SMOKE = STACKS.map((m) => [...m])
    const hot = [
      ...VENTS.map(([s, x, l]) => [...floor(s + l / 2, x), 1.25, l * 0.42]),
      ...SMOKE.map(([s, x, h]) => [...floor(s, x * 0.86), 0.8, 2]),
      ...ways.chimneys.map((m) => [m[3], m[4], m[5], 0.42, 1.6]),
      ...ways.trail,
    ]
    const foot = (s, x) => {
      const p = floor(s, x)
      if (ways.cover(p[0], p[2]) > -3) p[1] = ways.y
      return p
    } // on a way of its own the floor is that way's
    const warm = (x, z) =>
      hot.reduce(
        (m, [a, , b, k, l]) => m + k * Math.exp(-(Math.max(0, Math.hypot(x - a, z - b) - l) ** 2) / 34),
        0
      )
    yield
    // ---- the ridge
    const LOW = [
        [0, 0],
        [12.6, 0],
        [13.6, 0.15],
        [14.8, 0.95],
        [15.6, 1.35],
        [16.5, 0.3],
        [18, -5],
        [21, -16],
        [28, -32],
        [40, -50],
        [60, -64],
      ],
      low = (e) => {
        let i = 1
        while (i < LOW.length - 1 && LOW[i][0] < e) i++
        const [a, b] = LOW[i - 1],
          [A, B] = LOW[i]
        return lerp(b, B, clamp((e - a) / (A - a)))
      }
    const X = [60, 40, 28, 21, 18, 16.5, 15.6, 14.8, 13.6, 12.6, 10.5, 8, 5.5, 3]
    const XS = [...X.map((x) => -x), 0, ...X.reverse()],
      wide = (s) => 1 + (16.2 / 12.6 - 1) * ease((s - 1005) / 45) * ease((1106 - s) / 45) // where both ways in come together it is as wide as the strip, then it narrows
    const bed = (x, z) => c.bed(x, z) - DEEP,
      K = 0.62
    // place(s,x) a point beside its middle, turn(s) its bend, wide(s) times as wide, glow(s) where the light lies and how much more there is
    const ridge = (from, to, place, turn, wide, glow, name = (s) => s, cross) => {
      const S = Math.round((to - from) / 2.5)
      return sheet(S + 1, XS.length, (i, j) => {
        const s = lerp(from, to, i / S),
          k = turn(s),
          e = Math.abs(XS[j]),
          n = name(s),
          w = wide(s),
          m = e <= 12.6 ? e * w : e + 12.6 * (w - 1),
          most = XS[j] * k > 0 ? 0.72 / Math.abs(k) : 99,
          rough = e > 12.8 ? 1.1 * Math.sin(n * 0.43 + e) + 0.7 * Math.sin(n * 1.13 + e * 2.1) : 0,
          x = Math.sign(XS[j]) * Math.min(most, m + (e > 12.8 ? 0.8 * rough : 0)),
          f = place(s, x),
          b = place(s, clamp(x, -24, 24)),
          [mid, day] = glow(s)
        // where a way of its own begins or ends the edge is open
        const open = e > 8 && ways.cover(f.x, f.z) > -2.2
        let y = open
          ? Math.min(bed(b.x, b.z) + (e > 12.6 ? low(e) : 0), ways.y - (e > 12.6 ? 0.25 : 0)) + 0.05
          : bed(b.x, b.z) + low(e) + 0.05 + (e > 12.8 ? 0.55 * rough : 0.0)
        // the way of those who dive and that of those who fall cross before they become one: no rim across the other
        if (e > 12.6 && cross?.(f.x, f.z, n)) y = Math.min(y, bed(f.x, f.z) - 0.35)
        return [
          f.x,
          y,
          f.z,
          n,
          open ? Math.sign(XS[j]) * 9 : XS[j],
          Math.exp(-(((x - mid) / 8.5) ** 2)) + day,
          warm(f.x, f.z),
        ]
      })
    }
    const road = [
        (s, x) => c.at(s, x),
        (s) => bend(c.at(s + 7).a - c.at(s - 7).a) / 14,
        wide,
        (s) => [line(s), 0],
      ],
      join = sea.metre(ONE),
      dive = (x, z) => {
        sea.find(x, z)
        return sea.u > 150 && sea.u < join + 4 && Math.abs(sea.q) < sea.half(sea.u) + 2.4
      },
      fall = (x, z, s) => {
        const m = c.project(x, z, s)
        return m.s > FLOOR0 && m.s < ONE + 4 && Math.abs(m.side) < 12.6 * wide(m.s) + 2.4
      }
    const stone = add(
      ridge(FLOOR0, ONE, ...road, undefined, dive),
      mat(
        HEAD +
          `uniform vec4 lamp;uniform float beam;void main(){
      float e=abs(q.y),side=smoothstep(12.4,13.6,e),drop=smoothstep(14.6,24.,e);vec2 up=vec2(.83,.55)*at.y*side*1.4;vec4 A=texture2D(rock,(at.xz+up)/8.2),B=texture2D(rock,(at.zx+up)/27.+.3);
      vec3 stone=mix(vec3(.014,.020,.028),vec3(.150,.185,.205),A.r*(.45+.8*B.r));
      // Grey mud in the hollows, drawn into ripples by the current; crusts of salt and rust where hot water came out
      vec4 R=texture2D(rock,vec2(q.x,q.y)/9.);float mud=smoothstep(.62,.34,A.r*.6+B.r*.5+side*.5)*(1.-side);stone=mix(stone,vec3(.150,.190,.200)*(.55+.75*R.a)*(.8+.4*A.b),mud*.8);
      stone=mix(stone,mix(vec3(.34,.13,.045),vec3(.62,.50,.32),A.g)*(.35+.8*A.r),smoothstep(.14,.85,q.w*(.30+A.g))*.7);
      stone=mix(stone,vec3(.36,.47,.50)*(.35+.85*A.r),side*(1.-drop)*.6);
      // Light: a pool under the crack that moves a little, embers round the vents, the lamps of the kart
      float play=texture2D(noise,at.xz*.021+vec2(t*.006,0.)).r*texture2D(noise,at.zx*.037-vec2(t*.009,0.)).g,day=q.z*(.45+2.6*smoothstep(.18,.42,play))+.95*exp(-pow((q.x-918.)/42.,2.))*(.55+.8*play);       // the open cove lets the day in as well
      day*=1.-.70*side;                       // the pool of light lies on the floor, not on the steep rim
      vec3 light=vec3(.42,.58,.66)+vec3(.95,2.5,2.9)*day+vec3(3.6,1.35,.36)*q.w*(.85+.15*sin(t*3.1+q.x));
      vec2 v=at.xz-lamp.xy;float f=dot(v,lamp.zw),w=(v.x*lamp.w-v.y*lamp.z)/(1.5+.34*max(f,0.));light+=vec3(2.6,2.5,2.1)*beam*smoothstep(1.5,7.,f)*exp(-f*.055)*exp(-w*w);
      // The edges of the way: a pale crust that catches what light there is, so that one reads the road ahead at a glance
      float rim=exp(-pow((e-12.1)/.75,2.))*smoothstep(.10,.42,A.r*.6+R.a*.5);
      gl_FragColor=vec4(murk(stone*light*(1.-.93*drop)+vec3(.13,.36,.40)*rim*(1.+1.4*day),at),1.);}`
      )
    ).material
    add(ridge(ONE, FLOOR1, ...road), stone, 0, this.sea)
    add(
      ridge(
        150,
        join,
        (u, x) => sea.point(u, x, {}),
        (u) => bend(sea.heading(u + 7) - sea.heading(u - 7)) / 14,
        (u) => Math.max(1, sea.half(u) / 12.6),
        (u) => [shelf.constructor.current(sea, u) * K, 0.6 * Math.exp(-(((u - 196) / 34) ** 2))],
        (u) => sea.s(u),
        fall
      ),
      stone,
      0,
      this.cleft.deep
    )
    yield
    ways.build(stone, warm)
    yield
    yield
    // ---- the underside of the ice, dim, and the crack in it
    {
      const b = [1e9, -1e9, 1e9, -1e9]
      for (let q = LIP; q < FLOOR1; q += 8) {
        const p = c.at(q)
        b[0] = Math.min(b[0], p.x)
        b[1] = Math.max(b[1], p.x)
        b[2] = Math.min(b[2], p.z)
        b[3] = Math.max(b[3], p.z)
      }
      const U = 5,
        nx = Math.ceil((b[1] - b[0] + 180) / U),
        nz = Math.ceil((b[3] - b[2] + 180) / U),
        cut = W.at(DOOR),
        out = W.at(RIM),
        P = (p) => `vec2(${p.x.toFixed(1)},${p.z.toFixed(1)})`
      this.to = this.sea
      add(
        sheet(nz, nx, (i, j) => {
          const x = b[0] - 90 + j * U,
            z = b[2] - 90 + i * U,
            [d, s] = far(x, z)
          return [x, over(x, z) + 1.8 * Math.exp((-d * d) / 30), z, d, s, 0, 0]
        }),
        mat(
          HEAD +
            HOLEV +
            `uniform float lane;void main(){
        vec4 h_=hole(at.xz);if((lane>.5?h_.a:h_.y)>.5&&distance(at.xz,${P(out)})>26.||distance(at.xz,${P(cut)})<11.)discard;float here_=mix(1.,smoothstep(1044.,1066.,q.y),lane);       // who came through the crevasse has only the crack before him
        vec4 A=texture2D(ice,at.xz/17.),B=texture2D(ice,at.zx/43.+.2);float n=texture2D(noise,at.xz*.05).r,m=texture2D(noise,at.zx*.19).g,tone=A.r*.6+B.r*.55;
        float near=exp(-q.x/10.)*here_,wide=exp(-q.x/38.)*here_,e=q.x+(n-.5)*4.2+(m-.5)*2.2,w=2.0+1.0*sin(q.y*.09)+.6*sin(q.y*.31);
        vec3 c=mix(vec3(.006,.040,.066),vec3(.030,.175,.250),tone*tone*1.6);c+=vec3(.020,.170,.235)*wide*(.2+1.5*tone*tone);c+=vec3(.08,.52,.64)*near*(.20+1.3*tone*tone)*(1.-.4*B.g);
        c+=vec3(.30,.75,.85)*(A.g*.6+B.g*.5)*(near*.9+wide*.10);
        c=murk(c,at);float core=smoothstep(w+.35,w-.5,e)*here_,dist=exp(-distance(at,cameraPosition)*.0055);c=mix(c,mix(vec3(.10,.50,.62),vec3(.92,1.,1.),dist),core*(.35+.65*dist));c+=vec3(.30,.80,.92)*exp(-max(0.,e-w)*.7)*.6*dist*here_;
        c+=vec3(.30,.75,.85)*exp(-max(0.,distance(at.xz,${P(cut)})-10.)*.22)*.42;
        // The smokers glow on the ice above them, 60 m to all sides: from the bend before their gate one sees nothing else of them yet
        {vec2 g=at.xz-${ways.glow ? `vec2(${ways.glow[0].toFixed(1)},${ways.glow[2].toFixed(1)})` : 'vec2(9e3)'};float r=length(g)*(1.+(n-.5)*.7),h=(.72*exp(-r*r/5200.)+.28*exp(-r/17.))*(.92+.08*sin(t*2.1))*exp(-distance(at,cameraPosition)*.0045)*under*(1.-.85*core);
          c=mix(c,mix(vec3(.62,.150,.022),vec3(1.,.42,.10),exp(-r/18.)+.35*A.g)*(.05+1.25*tone*tone+.35*A.g),min(1.,h*1.25));}
        gl_FragColor=vec4(c,1.);}`,
          { uniforms: Object.assign({}, HOLE, u) }
        )
      )
      // broken teeth along both sides of the crack
      let icy
      parts((to, mine) => {
        const teeth = new Pile(0.16)
        for (let i = 2; i < crack.length - 3; i++)
          for (const q of [-1, 1])
            if (r() < 0.55 && mine(crack[i][2] - 8)) {
              const [ax, az] = crack[i],
                [bx, bz] = crack[i + 1],
                l = Math.hypot(bx - ax, bz - az),
                k = q * (8 + 9 * r()),
                x = ax - ((bz - az) / l) * k,
                z = az + ((bx - ax) / l) * k,
                w = 3 + 4.5 * r(),
                a = r() * TAU,
                h = 3.5 + 3 * r()
              teeth.add(
                shard(r, [w, h, w * 0.75], 6, 0.25),
                [Math.cos(a), 0, Math.sin(a)],
                [0, 1, 0],
                [-Math.sin(a), 0, Math.cos(a)],
                [x, over(x, z) + h * 0.3 + 1.4 * Math.exp((-k * k) / 30), z],
                0,
                r() * 40,
                [Math.exp(-(Math.abs(k) - 5) / 8), 0]
              )
            }
        add(
          teeth.mesh(),
          (icy ??= mat(
            ICE +
              `varying vec2 lit;void main(){vec3 c=clear(.40,.9);float under_=max(0.,-N.y);c=mix(c*vec3(.22,.34,.40),c*vec3(.7,1.15,1.2)+vec3(.02,.16,.20),lit.x*(1.-.55*under_));gl_FragColor=vec4(murk(c,at),1.);}`,
            { side: T.FrontSide },
            BLOCKV +
              'attribute vec2 b;varying vec2 lit;void main(){lit=b;q=a;at=position;N=normal;V=normalize(cameraPosition-at);plane(position,normal,V);gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);}'
          )),
          0,
          to
        )
      })
    }
    yield
    // ---- a curtain of light that hangs in the crack over the whole length: so one sees from everywhere where it runs
    {
      let m
      parts((to, mine) => {
        const Q = crack.filter(
          (q) => q[2] >= CLOSE + 4 && q[2] <= LIFT - 4 && mine(q[2] + (to === this.gone ? -5 : 0))
        )
        add(
          sheet(Q.length, 4, (i, j) => {
            const [x, z, s] = Q[i],
              y = over(x, z) + 1.6
            return [
              x,
              y - [0, 2.6, 6, 11][j] * (1 + 0.25 * Math.sin(i * 1.9)),
              z,
              [0, 0.24, 0.55, 1][j],
              s,
              clamp((to === this.gone ? i : Q.length - 1 - i) / 3),
            ]
          }),
          (m ??= mat(
            HEAD +
              `void main(){float n=texture2D(noise,vec2(q.y*.045,t*.02)).r,m=texture2D(noise,vec2(q.y*.016+.4,t*.013)).g,d=distance(at,cameraPosition),side=abs(dot(normalize(cross(dFdx(at),dFdy(at))),(at-cameraPosition)/d));
      gl_FragColor=vec4(vec3(.22,.74,.88)*smoothstep(.02,.40,side)*pow(1.-q.x,2.6)*(.25+1.3*smoothstep(.3,.7,n*.6+m*.4))*q.z*(.30+.70*smoothstep(4.,26.,d))*exp(-d*.0062)*under*.95,1.);}`,
            glow
          )),
          7,
          to
        )
      })
    }
    yield
    // ---- the day that comes through it: thin veils, and broad ones under the hole
    {
      let m
      parts((to, mine) => {
        const g = [],
          q = [],
          ix = []
        for (let i = 0; i < 30; i++) {
          const s = i < 7 ? 868 + i * 14 : lerp(CLOSE, LIFT - 4, (i - 7) / 23) + 5 * r(),
            x = i < 7 ? (r() * 2 - 1) * 11 : line(s) + (r() - 0.5) * 2
          if (!mine(s)) continue
          const p = c.at(s, x),
            y = c.land(p.x, p.z) - DEEP,
            k = g.length / 3,
            w = (i < 7 ? 3.2 : 1.5) + 2.2 * r()
          for (const [a, b] of [
            [-1, 0],
            [1, 0],
            [1, 1],
            [-1, 1],
          ]) {
            g.push(p.x, y + (b ? TOP - 0.3 : i < 7 ? -14 : -2), p.z)
            q.push(a * w * (b ? 0.6 : 1.8), b, i, i < 7 ? 1.15 : 0.55 + 0.45 * r())
          }
          ix.push(k, k + 1, k + 2, k, k + 2, k + 3)
        }
        const o = new T.BufferGeometry()
        o.setAttribute('position', new T.Float32BufferAttribute(g, 3))
        o.setAttribute('a', new T.Float32BufferAttribute(q, 4))
        o.setIndex(ix)
        add(
          o,
          (m ??= mat(
            'uniform sampler2D noise;varying vec4 q;varying vec3 at;varying float e;uniform float t,under;void main(){float d=distance(at,cameraPosition),n=texture2D(noise,vec2(e*.3+q.z*.17,q.y*.07+t*.012)).r;gl_FragColor=vec4(vec3(.16,.58,.70)*pow(1.-e*e,1.5)*smoothstep(0.,.9,q.y)*q.w*(.12+.62*smoothstep(.35,.7,n))*smoothstep(12.,40.,d)*exp(-d*.012)*under,1.);}',
            glow,
            `attribute vec4 a;varying vec4 q;varying vec3 at;varying float e;void main(){q=a;e=sign(a.x);vec3 r=normalize(cross(vec3(0.,1.,0.),cameraPosition-position));at=position+r*a.x+vec3(-3.,0.,2.)*a.y;gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);}`
          )),
          8,
          to
        )
      })
      const g = [],
        q = [],
        ix = []
      this.under.forEach(([x, y, z, w], i) => {
        const k = g.length / 3
        for (const [a, b] of [
          [-1, 0],
          [1, 0],
          [1, 1],
          [-1, 1],
        ]) {
          g.push(x, y - (b ? 0 : 17), z)
          q.push(a * w * (b ? 0.6 : 1.7), b, i + 40, 1.5)
        }
        ix.push(k, k + 1, k + 2, k, k + 2, k + 3)
      })
      const o = new T.BufferGeometry()
      o.setAttribute('position', new T.Float32BufferAttribute(g, 3))
      o.setAttribute('a', new T.Float32BufferAttribute(q, 4))
      o.setIndex(ix)
      add(o, m, 8, this.cleft.deep)
    }
    yield
    // ---- smokers: stacks of rough rings, pale crust above, embers in the mouth. The vents one rides are flat, so that nothing stands in the way
    {
      let m
      parts((to, mine) => {
        const P = [],
          A = [],
          ix = [],
          n = 11
        for (const [s, x, h] of SMOKE.filter((q) => mine(q[0]))) {
          const o = floor(s, x),
            k0 = P.length / 3,
            rings = [
              [-9, 4.4],
              [-3, 3.3],
              [0, 2.6],
              [0.16, 1.9],
              [0.3, 2.1],
              [0.44, 1.45],
              [0.58, 1.65],
              [0.74, 1.05],
              [0.88, 1.25],
              [1, 0.95],
              [1.0, 0.55],
              [0.93, 0.42],
            ],
            lean = [(r() - 0.5) * 2.4, (r() - 0.5) * 2.4],
            q = r() * 9
          rings.forEach(([v, w], i) => {
            const y = v <= 0 ? v : v * h,
              b = v > 0 ? v * v : 0
            for (let j = 0; j <= n; j++) {
              const a = ((j % n) / n) * TAU,
                f =
                  w *
                  (1 + 0.2 * Math.sin((j % n) * 2.4 + i * 1.7 + q) + 0.1 * Math.sin((j % n) * 5.1 + i * 3.1))
              P.push(
                o[0] + lean[0] * b + Math.cos(a) * f,
                o[1] + y + (v > 0.05 && v < 1 ? 0.25 * Math.sin((j % n) * 3.3 + i * 2 + q) : 0),
                o[2] + lean[1] * b + Math.sin(a) * f
              )
              A.push((j / n) * 12 + q, y, clamp(v), i >= 10 ? 1 : 0)
              if (i && j) {
                const k = k0 + i * (n + 1) + j
                ix.push(k - n - 2, k - n - 1, k - 1, k - 1, k - n - 1, k)
              }
            }
          })
          SMOKE[SMOKE.indexOf(SMOKE.find((m) => m[0] === s))].push(o[0] + lean[0], o[1] + h, o[2] + lean[1])
        }
        const o = new T.BufferGeometry()
        o.setAttribute('position', new T.Float32BufferAttribute(P, 3))
        o.setAttribute('a', new T.Float32BufferAttribute(A, 4))
        o.setIndex(ix)
        o.computeVertexNormals()
        add(
          o,
          (m ??= mat(
            HEAD +
              `varying vec3 n_;void main(){vec4 A=texture2D(rock,vec2(q.x,q.y*.6)/6.5);vec3 N=normalize(n_);float up=.5+.5*N.y,beat=.88+.12*sin(t*2.7+q.x);
        vec3 c=mix(vec3(.014,.017,.021),vec3(.130,.135,.135),A.r)*(.35+.9*up);c=mix(c,mix(vec3(.40,.17,.06),vec3(.72,.62,.44),A.g+.3*A.r)*(.25+.75*A.r)*(.5+.6*up),smoothstep(.42,1.05,q.z+(A.g-.4)*.6)*.8);
        c+=vec3(.05,.17,.20)*max(0.,N.y)*(.4+A.r);c+=vec3(1.,.36,.08)*smoothstep(.78,1.,q.z)*(.18+.5*A.r)*beat*(1.-q.w);c=mix(c,mix(vec3(1.,.40,.08),vec3(1.,.86,.52),smoothstep(.95,.86,q.z))*beat,q.w);gl_FragColor=vec4(murk(c,at),1.);}`,
            {},
            'attribute vec4 a;varying vec4 q;varying vec3 at,n_;void main(){q=a;at=position;n_=normal;gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);}'
          )),
          0,
          to
        )
      })
      if (ways.stack) add(ways.stack, m, 0, this.sea)
      // the slits, with a broken crust along them
      const crust = ways.rubble ?? new Pile(0.1)
      for (const [s, x, l] of VENTS) {
        add(
          sheet(13, 5, (i, j) => {
            const w = i / 12,
              e = (j - 2) * 0.85 * Math.sin(PI * clamp(w, 0.05, 0.95)),
              m = s + l * w,
              b = foot(m, x + e)
            return [b[0], b[1] + (j === 2 ? 0.05 : 0.1), b[2], w, (j - 2) / 2, s, m]
          }),
          mat(
            HEAD +
              `void main(){vec4 A=texture2D(rock,vec2(q.w,q.y*1.7)/3.);float n=texture2D(noise,at.xz*.13+vec2(0.,t*.08)).r,k=1.-abs(q.y)+(n-.5)*.8+(A.r-.5)*.5;vec3 c=mix(vec3(.03,.018,.012),mix(vec3(.95,.27,.04),vec3(1.,.88,.55),smoothstep(.55,1.05,k)),smoothstep(.22,.55,k));gl_FragColor=vec4(murk(c,at),1.);}`
          )
        )
        for (let i = 0; i < 26; i++) {
          const m = s + (l * (i + 0.5)) / 26,
            q = i % 2 ? 1 : -1,
            p = foot(m, x + q * (1.9 + 0.5 * r())),
            a = r() * TAU,
            w = 0.7 + 0.9 * r()
          crust.add(
            shard(r, [w, 0.45, w * 0.7], 4, 0.2),
            [Math.cos(a), 0, Math.sin(a)],
            [0, 1, 0],
            [-Math.sin(a), 0, Math.cos(a)],
            [p[0], p[1] + 0.12, p[2]],
            0,
            r() * 40
          )
        }
      }
      if (VENTS.length)
        add(
          crust.mesh(),
          mat(
            'uniform sampler2D rock;varying vec4 q;varying vec3 at,N,V;varying vec2 fu,vu;' +
              FOG +
              'void main(){vec4 A=texture2D(rock,fu/2.4);vec3 c=mix(vec3(.30,.13,.05),vec3(.70,.60,.42),A.g*.8+.3*A.r)*(.3+.8*A.r)*q.x*1.5+vec3(.9,.34,.08)*.22+vec3(.4,.34,.25)*max(q.y,0.)*.5;gl_FragColor=vec4(murk(c,at),1.);}',
            { side: T.FrontSide },
            BLOCK
          )
        )
    }
    yield
    // ---- black smoke with fire in its foot, and embers. Over a vent one flies through it: thinner there
    {
      let dark
      const quad = new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)
      parts((to, mine) => {
        const I = [],
          K = [],
          put = (x, y, z, k, w, h, v, n) => {
            I.push(x, y, z, k)
            K.push(w, h, v, n)
          }
        for (const [, , h, x, y, z] of [
          ...SMOKE.filter((q) => mine(q[0])),
          ...(to === this.sea ? ways.chimneys.map((m) => [0, 0, m[2], ...m.top]) : []),
        ])
          for (let i = 0; i < 15; i++) put(x, y, z, i / 15, 1.0 + 0.05 * h, 11 + h * 0.8, 1, r())
        if (to === this.sea)
          for (const [s, x, l] of VENTS)
            for (let i = 0; i < 16; i++) {
              const q = ((i % 4) + 0.5) / 4,
                p = foot(s + l * q, x + (i % 2 ? 1.9 : -1.9))
              put(p[0], p[1], p[2], (i >> 2) / 4 + q * 0.21, 1.25, 14, 0.62, r())
            }
        const g = new T.InstancedBufferGeometry()
        g.setAttribute('position', quad)
        g.setIndex([0, 1, 2, 0, 2, 3])
        g.setAttribute('i', new T.InstancedBufferAttribute(new Float32Array(I), 4))
        g.setAttribute('k', new T.InstancedBufferAttribute(new Float32Array(K), 4))
        g.instanceCount = I.length / 4
        add(
          g,
          (dark ??= mat(
            `uniform sampler2D puff;varying vec2 uv_;varying float v,thick;varying vec3 at;${FOG}void main(){vec4 s=texture2D(puff,uv_);float a=s.a*thick;if(a<.004)discard;float fire=exp(-v*13.);vec3 c=mix(vec3(.012,.018,.026),vec3(.215,.270,.290),s.r*s.r)*(.55+.45*smoothstep(0.,.3,v));c+=mix(vec3(1.,.27,.04),vec3(1.,.70,.32),s.r)*fire*(.5+1.3*s.r);c+=vec3(.03,.19,.24)*s.r*s.r*smoothstep(.25,1.,v);gl_FragColor=vec4(murk(c,at)*a,a);}`,
            cover,
            `attribute vec4 i,k;uniform float t;varying vec2 uv_;varying float v,thick;varying vec3 at;
        void main(){v=fract(i.w+t*.105);float s=fract(i.w*7.31+k.w*3.7),f=floor(i.w+t*.105),w=k.x*(.55+3.1*pow(v,.8));vec3 o=i.xyz+vec3(0.,k.y*(1.-(1.-v)*(1.-v)),0.)+vec3(sin(s*6.3+v*4.+t*.4),0.,cos(s*9.1+v*3.6+t*.3))*(.2+1.7*v);
          vec3 e=normalize(cameraPosition-o),X=normalize(cross(vec3(0.,1.,0.),e)),Y=cross(e,X);float a=s*6.3+v*1.3*(s>.5?1.:-1.),C=cos(a),D=sin(a);uv_=(position.xy*.5+.5+vec2(step(.5,s),0.))*.5;uv_.y+=.5;
          vec2 p=mat2(C,D,-D,C)*position.xy*w;at=o+X*p.x+Y*p.y;float d=distance(o,cameraPosition);thick=smoothstep(0.,.10,v)*(1.-smoothstep(.55,1.,v))*k.z*smoothstep(3.5,13.,d);gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);}`
          )),
          9,
          to
        )
      })
      const E = [],
        M = 90,
        far_ = SMOKE.filter((q) => q[0] >= ONE)
      for (let i = 0; i < M; i++) {
        const [s, x, l] = VENTS.length ? VENTS[i % VENTS.length] : [...far_[i % far_.length].slice(0, 2), 1],
          p = foot(s + l * r(), x + (r() - 0.5) * 2.4)
        E.push(p[0], p[1], p[2], r())
      }
      const h = new T.InstancedBufferGeometry()
      h.setAttribute('position', quad)
      h.setIndex([0, 1, 2, 0, 2, 3])
      h.setAttribute('i', new T.InstancedBufferAttribute(new Float32Array(E), 4))
      h.instanceCount = M
      add(
        h,
        mat(
          'varying vec2 e;varying float v;void main(){float a=(1.-e.x*e.x)*(1.-e.y*e.y);gl_FragColor=vec4(mix(vec3(1.,.70,.30),vec3(.85,.20,.03),v)*a*a*(1.-v)*1.5,1.);}',
          glow,
          `attribute vec4 i;uniform float t;varying vec2 e;varying float v;void main(){e=position.xy;v=fract(i.w+t*(.35+.2*fract(i.w*9.)));vec3 o=i.xyz+vec3(.6*sin(t*2.+i.w*40.)*v,v*11.,.6*cos(t*1.7+i.w*31.)*v),w=normalize(cameraPosition-o),X=normalize(cross(vec3(0.,1.,0.),w));gl_Position=projectionMatrix*viewMatrix*vec4(o+X*e.x*.06+vec3(0.,e.y*.34,0.),1.);}`
        ),
        10
      )
    }
    yield
    // ---- what the water carries: flakes that hang in it, and the current drawn by all that it tears along. C: 1 in its middle, as in shelf.js (FLOW.core). Beside it the streaks are slow and faint, because there it carries nobody
    {
      const n = Math.ceil((FLOOR1 - 880) / 2) + 1,
        P = new Float32Array(n * 4)
      for (let i = 0; i < n; i++) {
        const s = 880 + i * 2,
          p = floor(s, 0)
        P.set([p[0], p[1], p[2], shelf.stream(s)], i * 4)
      }
      // The same for who came through the crevasse: his way until both are one
      const Q = P.slice()
      for (let i = 0; i < n; i++) {
        const s = 880 + i * 2
        if (s > ONE) break
        const u = Math.max(120, sea.metre(s)),
          p = sea.point(u, 0, {})
        Q.set([p.x, bed(p.x, p.z), p.z, shelf.constructor.current(sea, u)], i * 4)
      }
      this.paths = [P, Q].map((P) => {
        const t = new T.DataTexture(P, n, 1, T.RGBAFormat, T.FloatType)
        t.needsUpdate = true
        return t
      })
      this.path = { value: this.paths[0] }
      const M = 820,
        b = new Float32Array(M * 4)
      for (let i = 0; i < M; i++) {
        const k = i < 430 ? 1 : i < 520 ? 2 : 0,
          q = r() + r() - 1
        b.set(
          [
            r() * 150,
            k === 1 ? q * 3.6 : k === 2 ? (r() * 2 - 1) * 10 : (r() * 2 - 1) * 28,
            k === 1 ? 0.18 + 2.3 * r() ** 1.8 : k === 2 ? 3.8 + r() * 8.5 : -6 + r() * 24,
            k,
          ],
          i * 4
        )
      }
      const g = new T.InstancedBufferGeometry()
      g.setAttribute('position', new T.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3))
      g.setIndex([0, 1, 2, 0, 2, 3])
      g.setAttribute('b', new T.InstancedBufferAttribute(b, 4))
      g.instanceCount = M
      add(
        g,
        mat(
          'varying vec2 e;varying float k,far;void main(){float a=(1.-e.y*e.y)*e.x*(1.-e.x)*4.*(.35+.65*e.x);gl_FragColor=vec4(mix(vec3(.30,.48,.52),vec3(.52,.98,1.),k)*a*far,1.);}',
          { ...glow, uniforms: Object.assign({ path: this.path }, u) },
          `attribute vec4 b;uniform sampler2D path;uniform float t,here,lane;varying vec2 e;varying float k,far;
        vec4 P(float s){float f=clamp((s-880.)/2.,0.,${n - 2}.);int i=int(f);return mix(texelFetch(path,ivec2(i,0),0),texelFetch(path,ivec2(i+1,0),0),f-float(i));}
        void main(){e=vec2(position.x,position.y);float y=b.w>1.5?b.y*.42:b.y,C=1./(1.+y*y/3.6),v=b.w>.5?16.+36.*C:-1.5,s=here-22.+mod(b.x+v*t-here,150.);k=min(b.w,1.);far=smoothstep(150.,95.,s-here+22.)*(b.w>1.5?.22+.26*C:b.w>.5?.16+.84*C:.55)*step(mix(893.,1000.,lane),s)*step(s,1394.);
        vec4 A=P(s),B=P(s+2.);vec3 d=normalize(B.xyz-A.xyz),r=normalize(vec3(-d.z,0.,d.x));float o=y+(b.w>.5?A.w:0.);if(b.w>.5)d=normalize(d*2.+r*(B.w-A.w));
        vec3 at=A.xyz+r*o+vec3(0.,b.z,0.);float len=b.w>1.5?5.:b.w>.5?4.6:.10;vec3 w=normalize(cross(d,cameraPosition-at));at+=d*(position.x-.5)*len+w*position.y*(b.w>.5?.045:.05)*(1.+.035*distance(at,cameraPosition));far*=smoothstep(2.,6.,distance(at,cameraPosition));gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);}`
        ),
        11
      )
    }
    yield
    // ---- the throat: a crooked chimney of broken ice through the crust, and the crater it tore into the surface
    {
      this.to = this.tube
      const y0 = floor(LIFT + 3, 0)[1] + 0.6,
        f = { fly: null, t: 4, q: 0 }
      W.launch({ speed: 47, y: y0, leap: f })
      const g_ = { fly: null, t: SHORT + 4, q: 0 }
      W.launch({ speed: 37, y: y0, leap: g_ })
      const Y = (t) => {
          const a = W.height({ t: Math.max(4, t), fly: f.fly })
          return lerp(a, W.height({ t: SHORT + Math.max(4, t), fly: g_.fly }), 0.65 * ease((t - 20) / 25))
        },
        pile = new Pile(0.26)
      const frame = (t) => {
        const p = W.at(t),
          k = W.at(t + 0.5),
          j = W.at(t - 0.5),
          d = [k.x - j.x, Y(t + 0.5) - Y(t - 0.5), k.z - j.z],
          l = Math.hypot(...d),
          D = d.map((v) => v / l),
          R = [Math.cos(p.a), 0, Math.sin(p.a)],
          U = [R[1] * D[2] - R[2] * D[1], R[2] * D[0] - R[0] * D[2], R[0] * D[1] - R[1] * D[0]]
        if (U[1] < 0) U.forEach((v, i) => (U[i] = -v))
        return { o: [p.x, Y(t) + 1.2, p.z], D, R, U }
      }
      // Where karts and lens fly on both throws: nothing may stand there, and nothing beside it that reaches into the road
      const air = []
      for (let t = DOOR - 8; t < RIM + 44; t += 2)
        for (const [b, l] of [
          [0, f],
          [SHORT, g_],
        ]) {
          const p = W.at(b + t)
          air.push([p.x, W.height({ t: b + t, fly: l.fly }) + 2.2, p.z])
        }
      const clear = (o, r, top) => {
        const k = c.project(o[0], o[2])
        return (
          !(top && Math.abs(k.side) < c.road.limit(k.s, k.side) + r + 0.6) &&
          !air.some((p) => (p[0] - o[0]) ** 2 + (p[1] - o[1]) ** 2 + (p[2] - o[2]) ** 2 < (r + 4.4) ** 2)
        )
      }
      for (let t = DOOR + 0.5, i = 0; t < RIM + 5; t += 3.4, i++) {
        const F = frame(t),
          n = 9
        for (let j = 0; j < n; j++) {
          const w = ((j + (i % 2) * 0.5 + (r() - 0.5) * 0.3) / n) * TAU,
            C = Math.cos(w),
            D = Math.sin(w),
            Z = [0, 1, 2].map((k) => F.R[k] * C + F.U[k] * D),
            Xx = [0, 1, 2].map((k) => -F.R[k] * D + F.U[k] * C),
            d = 4 + 3.5 * r(),
            R0 = 9.2 + 1.7 * r() + d / 2,
            o = [0, 1, 2].map((k) => F.o[k] + Z[k] * R0),
            g = c.land(o[0], o[2])
          const h = 6 + 4 * r()
          if (o[1] > g - 0.4 || !clear(o, 4.2, o[1] + h * 0.5 > g - 0.6)) continue
          const a = (r() - 0.5) * 0.35,
            XX = Xx.map((v, k) => v * Math.cos(a) + F.D[k] * Math.sin(a)),
            YY = F.D.map((v, k) => v * Math.cos(a) - Xx[k] * Math.sin(a))
          pile.add(
            shard(r, [7.6 + 2.5 * r(), h, d], 4 + Math.floor(r() * 3), 0.18),
            XX,
            YY,
            Z,
            o,
            g,
            r() * 40,
            [t / (RIM + 5), o[1] + 3 > g ? 1 : 0]
          )
        }
      }
      // broken plates that were pushed up round the crater and lean outwards. In front they stay low: the karts fly over them
      const round = []
      for (let i = 0; i < 26; i++) {
        const w = (i / 26) * TAU + (r() - 0.5) * 0.12,
          m = RIM + lerp(-5, 7, 0.5 + 0.5 * Math.cos(w)),
          q = W.at(m, Math.sin(w) * 7.6),
          b = W.at(m + Math.cos(w) * 5.6, Math.sin(w) * 7.6),
          x = b.x,
          z = b.z,
          mid = W.at(RIM + 1),
          ox = x - mid.x,
          oz = z - mid.z,
          l = Math.hypot(ox, oz),
          front = Math.cos(w) > 0.25,
          k_ = c.project(x, z),
          h = front ? 0.9 + 0.4 * r() : 4 + 4.5 * r(),
          tip = 0.35 + 0.4 * r(),
          Z = [(ox / l) * Math.cos(tip), Math.sin(tip) * -1, (oz / l) * Math.cos(tip)],
          Yy = [(ox / l) * Math.sin(tip), Math.cos(tip), (oz / l) * Math.sin(tip)],
          g = c.land(x, z)
        if (
          Math.abs(k_.side) < c.road.limit(k_.s, k_.side) + 2.6 ||
          !clear([x, g + h * 0.4, z], h * 0.55, true)
        )
          continue
        pile.add(
          shard(r, [3 + 2.4 * r(), h * 1.7, 1.8 + 1.6 * r()], 5, 0.16),
          [-oz / l, 0, ox / l],
          Yy,
          Z,
          [x + (ox / l) * 1.6, g - h * 0.38, z + (oz / l) * 1.6],
          g + (front ? 0.6 : 3),
          r() * 40,
          [1, 1]
        )
      }
      // The edge of the hole, as thick as ice is: broken blocks that hang from the crust all round it. Where a kart or the lens flies they are small or none (clear)
      const under = random(977)
      for (const [i, [t0, R0]] of CRATER.entries())
        for (const low of i > 2 ? [0, 2.6] : [0]) {
          const v = low ? under : r,
            m = W.at(RIM + t0),
            n = Math.round((TAU * R0) / 2.1)
          for (let j = 0; j < n; j++) {
            const w = ((j + (v() - 0.5) * 0.35) / n) * TAU,
              ox = Math.cos(w),
              oz = Math.sin(w),
              x = m.x + ox * R0,
              z = m.z + oz * R0
            if (
              CRATER.some(([t, q], k) => {
                const e = W.at(RIM + t)
                return k !== i && Math.hypot(x - e.x, z - e.z) < q - 0.4
              })
            )
              continue
            for (const k of [1, 0.7, 0.45]) {
              const h = (3.2 + 2.6 * v()) * k,
                d = (2 + 1.4 * v()) * k,
                lean = (v() - 0.5) * 0.3,
                o = [x + ox * (d * 0.5 - 0.9 * k), 0, z + oz * (d * 0.5 - 0.9 * k)],
                g = c.land(o[0], o[2])
              o[1] = g - h * 0.5 + 0.15 - low
              if (!clear(o, Math.max(h, d) * 0.45, false)) continue
              const T_ = lean * 0.6,
                X = [-oz * Math.cos(T_), Math.sin(T_), ox * Math.cos(T_)],
                Y = [oz * Math.sin(T_), Math.cos(T_), -ox * Math.sin(T_)]
              pile.add(
                shard(v, [(2.5 + 0.9 * v()) * k, h, d], 5, 0.2),
                X,
                Y,
                [X[1] * Y[2] - X[2] * Y[1], X[2] * Y[0] - X[0] * Y[2], X[0] * Y[1] - X[1] * Y[0]],
                o,
                g,
                v() * 40,
                [1, 0.15]
              )
              break
            }
          }
        }
      for (const q of [-3.4, 4.1]) {
        const p = W.at(RIM + 6.9, q),
          g = c.land(p.x, p.z)
        pile.add(
          shard(under, [5.5, 1.5, 6], 6, 0.22),
          [Math.cos(p.a), 0, Math.sin(p.a)],
          [0, 1, 0],
          [-Math.sin(p.a), 0, Math.cos(p.a)],
          [p.x, g - 3.4, p.z],
          g,
          q * 7,
          [1, 0.15]
        )
      } // and a floor under its far end
      add(
        pile.mesh(),
        mat(
          ICE +
            `varying vec2 lit;void main(){float h=clamp(1.-lit.x*1.05,0.,1.);vec3 c=clear(mix(.20,.85,h)*(1.-.7*lit.y),1.12);
        // Water that runs back down the walls, and spray that whitens the last steps
        float run=texture2D(noise,vec2(fu.x*.11+q.z,at.y*.035+t*.55)).r*texture2D(noise,vec2(fu.x*.23,at.y*.06+t*.95)).g;c=mix(c,vec3(.80,.97,1.)*(1.-.5*h),smoothstep(.26,.42,run)*.55);c+=vec3(.30,.55,.62)*smoothstep(.55,1.,lit.x)*.35*(1.-lit.y*.6);
        gl_FragColor=vec4(murk(c,at),1.);}`,
          { side: T.FrontSide },
          BLOCKV +
            'attribute vec2 b;varying vec2 lit;void main(){lit=b;q=a;at=position;N=normal;V=normalize(cameraPosition-at);plane(position,normal,V);gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);}'
        )
      )
      // what shows between the blocks
      add(
        sheet(28, 15, (i, j) => {
          const F = frame(DOOR - 1.5 + Math.min(i, 26) * 2.35),
            w = (j / 14) * TAU,
            R = i > 26 ? 0 : 13.5
          const o = [0, 1, 2].map((k) => F.o[k] + (F.R[k] * Math.cos(w) + F.U[k] * Math.sin(w)) * R)
          return [o[0], Math.min(o[1], c.land(o[0], o[2]) - 1.2), o[2], Math.min(1, i / 23)]
        }),
        mat(
          HEAD +
            HOLEV +
            'void main(){if(q.x>.55&&hole(at.xz).z>.5&&at.y>' +
            (c.land(W.at(RIM).x, W.at(RIM).z) - 3).toFixed(1) +
            ')discard;float I=texture2D(ice,at.xz/11.).r;float J=texture2D(ice,at.zx/4.3+.3).r,e=smoothstep(.02,.5,hole(at.xz).z+.16*(J-.5))*step(.55,q.x);vec3 c=mix(vec3(.004,.05,.10),vec3(.10,.42,.60),q.x)*(.72+.62*I);c=mix(c,vec3(.52,.90,1.)*(.55+.75*J*I+.35*J),e*.8);gl_FragColor=vec4(murk(c,at),1.);}',
          { uniforms: Object.assign({}, HOLE, u) }
        )
      ) // towards the hole the ice gets thin and the day shines through. No lid: it ends where the crater begins, but its sides go on below, and behind the crater the last row closes it
      // the jet itself: long torn streaks along the wall
      add(
        sheet(40, 17, (i, j) => {
          const F = frame(5 + i * 2),
            w = (j / 16) * TAU,
            R = 7.6 + 0.5 * Math.sin(j * 2.7)
          const o = [0, 1, 2].map((k) => F.o[k] + (F.R[k] * Math.cos(w) + F.U[k] * Math.sin(w)) * R)
          return [o[0], o[1], o[2], i / 39, j / 16]
        }),
        mat(
          'varying vec4 q;varying vec3 at;uniform sampler2D noise;uniform float t,under,here;void main(){float d=distance(at,cameraPosition),n=texture2D(noise,vec2(q.y*3.,q.x*.5-t*1.25)).r*.6+texture2D(noise,vec2(q.y*7.,q.x*.9-t*2.1)).g*.6;gl_FragColor=vec4(vec3(.55,.88,.96)*smoothstep(.62-.22*exp(-q.x*7.),.95,n)*(.5+1.1*exp(-q.x*6.))*smoothstep(3.,12.,d)*mix(1.,smoothstep(1150.,1240.,here),under)*smoothstep(0.,.05,q.x)*smoothstep(1.,.72,q.x),1.);}',
          glow
        ),
        11
      )
      const column = (x, y, z, r0, r1, h, gust, k) => {
        const g = [],
          q = []
        for (const [a, b] of [
          [-1, 0],
          [1, 0],
          [1, 1],
          [-1, 1],
        ]) {
          g.push(x, y, z)
          q.push(a, b, r0, r1)
        }
        const o = new T.BufferGeometry()
        o.setAttribute('position', new T.Float32BufferAttribute(g, 3))
        o.setAttribute('a', new T.Float32BufferAttribute(q, 4))
        o.setIndex([0, 1, 2, 0, 2, 3])
        return add(
          o,
          mat(
            `varying vec4 q;varying vec3 at;uniform sampler2D noise;uniform float t,under,here,gust${gust ? ',show' : ''};void main(){float e=q.x,d=distance(at,cameraPosition),n=texture2D(noise,vec2(e*.35,q.y*.8-t*.9)).r*.6+texture2D(noise,vec2(e*.9+.3,q.y*2.1-t*1.7)).g*.6;
          float k=smoothstep(.38,.82,n+(1.-abs(e))*.5-.34*q.y)*(1.-e*e)*(1.-q.y*q.y)*smoothstep(0.,.05,q.y);k*=smoothstep(12.,48.,d)*mix(1.,smoothstep(1150.,1240.,here),under)*${k}${gust ? '*show' : ''};vec3 c=mix(vec3(.50,.80,.95),vec3(.95,1.,1.),n)*k*.85;gl_FragColor=vec4(c,k*.65);}`,
            cover,
            `attribute vec4 a;varying vec4 q;varying vec3 at;uniform float gust;void main(){q=a;float g=${gust ? 'gust' : '1.'};vec3 r=normalize(cross(vec3(0.,1.,0.),cameraPosition-position));at=position+r*a.x*mix(a.z,a.w*g,a.y)+vec3(0.,a.y*${h.toFixed(1)}*g,0.);gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);}`
          ),
          11
        )
      }
      const m = W.at(RIM),
        mouth = floor(LIFT + 10, 0)
      this.puff = column(m.x, c.land(m.x, m.z) - 3, m.z, 5, 15, 58, true, '1.')
      column(mouth[0], mouth[1] - 1, mouth[2], 7.5, 5, TOP + 3, false, '1.25')
      const L = []
      for (let i = 0; i < 420; i++) {
        const p = W.at(RIM - 4 + 6 * r(), (r() + r() - 1) * 5)
        L.push([p.x, c.land(p.x, p.z) - 4, p.z, 0.5 + 1.3 * r(), i % 3 ? 10 + 8 * r() : 17 + 7 * r()])
      }
      this.spring = add(grains(L, r), this.cleft.icy, 12)
      this.spring.userData.up = true
    }
    yield
    // ---- the night one shoots into: stars to all sides, also where the sky of the surface has its horizon. It gives way to that sky before the landing
    this.to = this.group
    this.night = add(
      new T.PlaneGeometry(2, 2),
      new T.ShaderMaterial({
        uniforms: {
          turn: { value: new T.Matrix3() },
          zoom: { value: 1 },
          w: { value: 0 },
          jove: { value: new T.Vector3(0, 0, -1) },
          noise: u.noise,
        },
        transparent: false,
        depthWrite: false,
        blending: T.CustomBlending,
        blendSrc: T.OneFactor,
        blendDst: T.SrcAlphaFactor,
        vertexShader:
          'uniform mat3 turn;uniform float zoom;varying vec3 ray;void main(){vec3 e=vec3((position.x+projectionMatrix[2][0])/projectionMatrix[0][0]/zoom,(position.y+projectionMatrix[2][1])/projectionMatrix[1][1]/zoom,-1.);ray=turn*e;gl_Position=vec4(position.xy,1.,1.);}',
        fragmentShader: `uniform vec3 jove;uniform float w;uniform sampler2D noise;varying vec3 ray;
        vec3 stars(vec3 r,float K,float rare,float size){vec3 p=r*K,c=floor(p),f=p-c-.5,h=fract(sin(vec3(dot(c,vec3(127.1,311.7,74.7)),dot(c,vec3(269.5,183.3,246.1)),dot(c,vec3(113.5,271.9,124.6))))*43758.5453);float d=length(f-(h.yzx-.5)*.6),b=smoothstep(size*(.5+h.y),0.,d)*step(rare,h.x);return mix(vec3(1.,.80,.60),vec3(.70,.86,1.),h.z)*b*(.45+1.4*h.y*h.y);}
        void main(){vec3 r=normalize(ray);float a=acos(clamp(dot(r,jove),-1.,1.)),disc=1.-smoothstep(.104,.110,a),band=dot(r,normalize(vec3(.50,.62,.60)))+.10*sin(r.x*3.);
          float n=texture2D(noise,r.xy*.55+r.z*.2).r*.6+texture2D(noise,r.yz*1.4+.3).g*.5,m=exp(-band*band*16.);
          vec3 c=mix(vec3(.006,.011,.026),vec3(.012,.026,.056),n)+vec3(.10,.13,.19)*m*smoothstep(.32,.75,n)+vec3(.05,.03,.02)*m*smoothstep(.55,.85,n)+vec3(.006,.016,.034);
          c+=stars(r,30.,.62,.085)*1.3+stars(r.yzx,54.,.50-.32*m,.10)*.75+stars(r.zxy,13.,.72,.048)*2.2;
          c+=vec3(.95,.70,.45)*(exp(-max(0.,a-.105)*24.)*.15+exp(-max(0.,a-.105)*7.)*.022);
          gl_FragColor=vec4(c*(1.-disc)*w,1.-w*(1.-disc));}`,
      }),
      41
    )
    this.night.visible = false
    this.puff.material.uniforms = { ...u, show: { value: 1 } }
    sea.d.shut = shut
    yield
    // ---- the dark round it all
    this.dome = add(
      new T.SphereGeometry(420, 24, 14),
      mat(
        'varying vec3 at;' + FOG + 'void main(){gl_FragColor=vec4(sea(normalize(at-cameraPosition)),under);}',
        { side: T.BackSide, depthWrite: false, transparent: true },
        'varying vec3 at;void main(){at=cameraPosition+position;gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);}'
      ),
      -10
    )
    scene.add(this.group)
    this.warm = 2
    this.eye = new T.PerspectiveCamera()
    this.eye.rotation.order = 'YXZ'
    // The surface can be left out of a picture from below: it goes to layer 1, the ocean to layer 2, the veil of the sky to 3
    for (const o of view.surface) if (!o.userData.keep) o.traverse((m) => m.layers.set(1))
    this.group.traverse((o) => o.layers.set(2))
    this.puff.layers.set(1)
    this.spring.layers.set(1)
    for (const g of [this.cleft.shut, this.cleft.open]) g.traverse((o) => o.layers.set(1))
    if (view.fracture)
      view.fracture.group.traverse((o) => {
        o.layers.set(o.renderOrder === 40 ? 3 : 1)
        if (o.renderOrder === 40) this.heaven = o
      })
    // Its pass over the sky gets its own light and direction, because the sky turns
    if (this.heaven) {
      const m = this.heaven.material,
        k = m.uniforms
      this.jove = k.jove.value.clone()
      this.day = k.light
      m.uniforms = { ...k, jove: { value: this.jove.clone() }, light: { value: 0 } }
    }
  }
  // Metres of the flight in this picture, for both throws from 0. Between two ticks the kart is drawn a little further back (chase.js), so its place on the way has to be too
  far(p) {
    const f = p.leap
    return f ? (f.t >= SHORT ? f.t - SHORT : f.t) - p.speed * (this.view.chase?.lag || 0) : 0
  }
  // Where the kart is that one looks at. run: metres since the edge it fell from; lane: it came through the crevasse; in: metres in the crevasse's strip
  look(p) {
    const S = this.shelf,
      o = (this.at ||= { d: 0, run: 0, lane: false, down: false }),
      L = this.c.len,
      q = S.spot(p)
    o.d = ((p.s % L) + L) % L
    o.run = q.run
    o.lane = !S.sunk && ((p.side > 500 && !!q.r?.d.under && q.run > -46) || !!p.leap)
    o.down = S.sunk || o.lane
    if (o.lane && p.leap) o.run = 1e3
    // The shelf went under him behind its edge, because he is most of a lap late: the ice breaks along his whole way, and he falls as everybody does. top: how high he stood
    if (!S.sunk) o.late = o.gone = false
    else if (!o.gone) {
      o.gone = true
      o.late = !o.lane && !p.leap && !p.wet && o.run > 0 && o.d < END && p.y > SEA / 2
      o.top = p.y
      const e = Math.min(o.d + 235, END - 16)
      if (o.late) o.to = this.c.at(e, S.stream(e))
    } else if (p.leap || p.wet || o.run < 0) o.late = false
    return o
  }
  // Under the roof the camera stays under it. In the throat it hangs behind the kart on the same way and looks up; while falling it looks down
  camera(cam, p) {
    const S = this.shelf,
      W = S.way,
      RIM = this.rim,
      l = p.leap,
      f = l ? (this.f_ ||= {}) : null,
      { d, run, lane, down, late } = this.look(p)
    const now = this.view.race.time,
      h = clamp((now - (this.last ?? now)) * 60, 0, 4)
    this.last = now // in steps of 1/60 s of the race, so that every class and every screen sees the same
    if (!down) {
      this.dive = this.deep = this.float = 0
      return
    }
    if (f) {
      f.t = this.far(p)
      f.q = l.q
      f.fly = l.fly
    }
    if (f?.fly) {
      const b0 = l.t >= SHORT ? SHORT : 0,
        t0 = f.fly.t0 - b0,
        u = (f.t - t0) / f.fly.run,
        w = ease((f.fly.c + 0.05 - u) / 0.12) * ease((f.t - t0 + 3) / 7)
      if (w > 0) {
        // above the kart, along the tube: so the end of it stays free, and what is in it
        const b = Math.max(t0, f.t - 10),
          k = Math.min(f.t + 20, RIM + 12),
          q = W.at(b0 + b, f.q * 0.6),
          z = W.at(b0 + k),
          y = W.height({ t: b0 + b, fly: f.fly }),
          e = W.height({ t: b0 + k, fly: f.fly }),
          l = 10 - (f.t - b),
          run = Math.hypot(z.x - q.x, z.z - q.z) || 1,
          L = Math.hypot(run, e - y),
          up = run / L,
          out = (e - y) / L,
          O = lerp(1.2, 4.3, ease((f.t - DOOR + 8) / 12))
        cam.position.lerp(
          (this.v_ ||= new T.Vector3()).set(
            q.x - Math.sin(q.a) * (l + O * out),
            y + 1 + O * up + l * 0.15,
            q.z + Math.cos(q.a) * (l + O * out)
          ),
          w
        )
        const dx = z.x - cam.position.x,
          dz = z.z - cam.position.z,
          dy = e + 2.2 - cam.position.y
        cam.rotation.x = lerp(cam.rotation.x, Math.atan2(dy, Math.hypot(dx, dz)), w)
        cam.rotation.y += bend(Math.atan2(-dx, -dz) - cam.rotation.y) * w
      }
      // While the lens turns up, the kart keeps at least a sixth of the picture below it
      cam.rotation.x = Math.min(
        cam.rotation.x,
        Math.atan2(p.y + 0.45 - cam.position.y, Math.hypot(p.x - cam.position.x, p.z - cam.position.z)) +
          Math.atan(0.66 * Math.tan((cam.fov * Math.PI) / 360))
      )
      // Over the crust on the last lap: the lens opens, the kart gets small, and Jupiter keeps its size (see sight)
      const far = b0 ? 0 : ease((f.t - RIM - 6) / 16) * (1 - ease((f.t - W.touch + 58) / 34))
      if (far > 0) {
        cam.fov = lerp(cam.fov, 64, far)
        cam.updateProjectionMatrix()
      }
      return
    }
    // The fall: first from above, so that one sees how deep it goes and where the light lies on the water. Then it sinks beside one, and the walls stand up on both sides
    const dk = p.wet && this.shaft.into != null ? now - this.shaft.into : 0,
      shut = CLOSE - LIP
    this.tail = late || (!!this.tail && !!p.wet && !p.leap && (dk < 1 || this.dive > 0 || this.float > 0))
    if ((run > 308 && !this.tail) || run < -20) this.dive = 0
    if (late ? p.air > 1 : S.falls(p) && p.air > 1 && run < shut)
      this.dive = Math.min(1, (this.dive || 0) + 0.03 * h)
    else if (!p.wet || dk > 0.6) this.dive = Math.max(0, (this.dive || 0) - 0.045 * h)
    if (this.dive > 0) {
      const y0 = lane ? this.cleft.y0 : this.shaft.y0,
        w = ease(this.dive),
        u = (this.sunk_ = p.wet ? 1 : clamp((y0 - p.y) / (y0 - SEA))),
        in_ = ease((dk - 0.14) / 0.17),
        B = lerp(lerp(8.4, 7.0, u), 8.6, ease(dk / 0.14) * (1 - in_)),
        up = lerp(3.4, 7.2, ease(u / 0.3)) - 5.0 * ease((u - 0.34) / 0.6),
        y = p.wet ? lerp(SEA + 2.5, Math.min(p.y + 2.2, SEA - 1.1), in_) : Math.max(SEA + 2.5, p.y + up)
      const Q = this.tail
          ? this.at.to
          : lane
            ? (this.goal2 ||= S.sea.point(222, S.constructor.current(S.sea, 222), {}))
            : (this.goal ||= this.c.at(934, S.stream(934))),
        run = Math.hypot(Q.x - p.x, Q.z - p.z) + B,
        look =
          lerp(-Math.atan2(y - SEA, Math.max(30, run)), -0.035, ease((u - 0.42) / 0.5)) -
          0.1 * ease(dk / 0.14) * (1 - in_),
        a = cam.rotation.y
      cam.position.x = lerp(cam.position.x, p.x + Math.sin(a) * B, w)
      cam.position.z = lerp(cam.position.z, p.z + Math.cos(a) * B, w)
      cam.position.y = lerp(cam.position.y, y, w)
      cam.rotation.x = lerp(cam.rotation.x, look, w)
    }
    this.deep = clamp((this.deep || 0) + (p.wet && run > 110 ? 0.012 : -0.03) * h)
    // While it floats down to the ridge the lens stays above it and looks past it to where the current goes
    this.float = clamp(
      (this.float || 0) + (p.wet && p.air > 0.8 && (run < 308 || this.tail) ? 0.05 : -0.025) * h
    )
    if (this.float > 0) {
      const w = ease(this.float)
      cam.position.y = lerp(cam.position.y, Math.max(cam.position.y, Math.min(p.y + 2.5, SEA - 1.1)), w)
      cam.rotation.x = lerp(cam.rotation.x, -0.125, w * (1 - ease(this.dive || 0)))
    }
    cam.rotation.x += 0.115 * ease(this.deep) * (1 - ease(this.float)) // in the ocean one sees more of the ice
    if (run > (lane ? 162 : shut + 8) && d < END && !late)
      cam.position.y = Math.min(cam.position.y, this.over(cam.position.x, cam.position.z) - 1.6)
  }
  // The sky turns with the flight. From the throat one looks straight at Jupiter, and it comes back to its own place by the time the wheels touch down
  sight(cam) {
    const p = this.view.race.player,
      long = !(p.leap?.t >= SHORT),
      f = p.leap && { t: this.far(p), fly: p.leap.fly },
      W = this.shelf.way,
      J = this.jove,
      N = this.night,
      n = N.material.uniforms,
      RIM = this.rim,
      end = RIM + (long ? 38 : 6)
    if (!J) return cam
    const h = this.heaven.material.uniforms,
      w = f?.fly
        ? ease((f.t - DOOR + 5) / 2) *
          (1 - ease((f.t - end) / ((long ? W.touch : W.near - SHORT) - end - 12)))
        : 0
    h.light.value = this.day.value * (1 - w)
    N.visible = w > 0
    if (w <= 0) {
      h.jove.value.copy(J)
      return cam
    }
    const e = this.eye,
      z =
        lerp(1, Math.max(1, Math.tan((cam.fov * PI) / 360) / 0.374), ease((f.t - RIM) / 14) * w) *
        (1 +
          0.95 * ease((f.t - RIM + 32) / 44) * (1 - ease((f.t - RIM - (long ? 16 : 0)) / (long ? 70 : 34)))),
      P = (this.point ||= new T.Vector3())
    e.position.copy(cam.position)
    e.projectionMatrix.copy(cam.projectionMatrix)
    e.projectionMatrix.elements[0] *= z
    e.projectionMatrix.elements[5] *= z
    e.projectionMatrixInverse.copy(e.projectionMatrix).invert()
    // Jupiter's place against the way, and where it shall stand: in the middle of the hole, and later a little above the kart
    const turn = bend(-Math.atan2(J.x, -J.z) - cam.rotation.y),
      v = f.t < end ? 1 : w
    e.rotation.set(
      lerp(cam.rotation.x, Math.asin(J.y) - lerp(0.045, 0.17, ease((f.t - RIM - 8) / 40)), v),
      cam.rotation.y + turn * v,
      cam.rotation.z
    )
    e.updateMatrixWorld()
    cam.updateMatrixWorld()
    n.turn.value.setFromMatrix4(e.matrixWorld)
    n.zoom.value = z
    n.w.value = w
    n.jove.value.copy(J)
    P.copy(J).transformDirection(e.matrixWorldInverse)
    if (P.z < -0.05) {
      P.x *= z
      P.y *= z
    }
    h.jove.value.copy(P.normalize()).transformDirection(cam.matrixWorld)
    return e
  }
  slam() {
    this.play.slam(this.view.race.player, this.view.race.time)
  }
  draw(t) {
    const { view, shelf: S, u, cleft: C } = this,
      cam = view.cam,
      p = view.race.player,
      { d, run, lane, down, late, top } = this.look(p),
      f = p.leap?.fly ? this.far(p) : 0,
      time = view.race.time,
      warm = this.warm > 0
    if (warm) this.warm--
    const on = S.sunk,
      open = !on && !S.sea.d.shut,
      roof = lane ? 152 : CLOSE - LIP // m of the fall after which the ice has closed over one
    const near = on ? !(d < FROM - 190 || (d > END + 20 && !p.leap)) : false,
      mouth = (!on && d > FROM - 230 && d < LIP + 60) || (lane && run < roof + 30),
      vent = (on || open) && ((d > 1255 && d < 1570) || !!p.leap)
    const below =
        down &&
        run > 0 &&
        (late
          ? cam.position.y < top - 3.5
          : run < roof
            ? cam.position.y < SEA + 10
            : !f || f < this.rim - 12) &&
        (d < END || !!p.leap),
      wet = below && (cam.position.y < SEA + 0.2 || (run > roof + 12 && !late))
    cam.layers.set(0)
    if (!below) cam.layers.enable(1)
    if (warm || near || mouth || vent || lane) cam.layers.enable(2)
    if (!below || f > DOOR - 3) cam.layers.enable(3)
    this.gone.visible = warm || (near && (d < ONE + 60 || !below))
    this.sea.visible = warm || near || (lane && (run > 70 || !!p.leap))
    this.tube.visible = warm || vent || (on && d > 1100)
    C.shut.visible = warm || (!on && !open && d > FROM - 330 && d < LIP + 70)
    C.open.visible = warm || (open && d > FROM - 330 && d < LIP + 90)
    C.deep.visible = warm || (open && mouth)
    u.t.value = time
    u.lane.value = lane ? 1 : 0
    this.path.value = this.paths[lane ? 1 : 0]
    u.under.value = wet ? 1 - ease((f - DOOR + 4) / 12) : late && below ? 1 : 0
    u.dusk.value = 1 - ease((this.shaft.u.dunk.value - 0.5) / 2.4)
    u.here.value = d
    this.dome.visible = u.under.value > 0.01
    // The eye is seen from the crevasse on, through the ice; the smokers' glow as soon as one has the bend behind one. Both fade as one comes near: then one sees them themselves
    {
      const e = this.ways.lens,
        g = this.ways.glow,
        b = 0.92 + 0.08 * Math.sin(time * 1.3)
      if (e)
        u.pale.value.set(
          e[0],
          lerp(SEA + 5, e[1], u.under.value),
          e[2],
          down && !p.leap?.fly ? b * ease((d - 895) / 40) * (1 - ease((d - 1060) / 45)) : 0
        )
      if (g)
        u.fire.value.set(
          g[0],
          g[1],
          g[2],
          below && !p.leap?.fly
            ? (0.9 + 0.1 * Math.sin(time * 2.1)) * ease((d - 1118) / 24) * (1 - ease((d - 1236) / 34))
            : 0
        )
    }
    const a = p.heading
    u.lamp.value.set(p.x + Math.sin(a), p.z - Math.cos(a), Math.sin(a), -Math.cos(a))
    u.beam.value = wet ? ease((run - roof + 30) / 40) : 0
    this.shaft.draw(time, p, down, run)
    this.play.draw(time, p, d)
    this.lamps(time)
    HOLE.holeT.value = on ? (S.t - S.broke) * (late ? 1.6 : 1) : -1
    HOLE.holeMap.value = this.maps[late ? 1 : 0]
    for (const [g, n] of this.shaft.ends) g.setDrawRange(0, late ? n : Infinity)
    HOLE.holeO.value = open && (C.open.visible || vent) ? 1 : 0
    const w = time % 11
    this.puff.visible = on
    this.spring.visible = warm || (open && ((d > 1060 && d < 1640) || !!p.leap) && !(f && f < this.rim - 6))
    this.puff.material.uniforms.show.value = f ? ease((f - this.rim - 16) / 40) : 1
    u.gust.value = on || open ? 1.05 : 0.1 + 0.42 * Math.exp(-((w - 2) ** 2) / 0.8)
  }
}
