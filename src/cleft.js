// THE CREVASSE BESIDE THE ROAD: how one gets under the ice on lap 2. Rules: europa-book.js, shelf.js. Walls, water and light are those of shaft.js.
//   lap 1       a scar: two low ridges of pressed ice with a dark line between them, as they cross all of Europa. A bank of ice stands along the road before it
//   lap 2       the tide has pulled it open. A plate of the crust has tipped into it, that is the ramp. Then walls to both sides, and down there the water
//   last lap    everything here goes with the shelf: the crevasse lies inside the cove of the great hole (COVE in shelf.js)
// Outlines in metres u along the ocean's strip and q right of its middle.
//   cleft(c,shelf)        {rim,cave}: where the surface is open, and where the cave is down at the water, for holeMap
//   new Cleft(ocean)      .pose(state)
import * as T from 'three'
import { clamp, lerp, random, PI, TAU } from './mesh.js'
import { SEA, TIP, REAL } from './shelf.js'
import { RAMP } from './europa-book.js'
import { walk, tower, shard, Pile, sheet, wave, ease, BLOCKV, ICE, HEAD, HOLE, HOLEV } from './deep.js'
const LIP = RAMP[1],
  FROM = 54,
  FAR = 166,
  TIPS = 6,
  END = 250 // m: the lip; where the crust is open from, to, and how far its end is rounded; the end of the cave
const PACE = 41,
  R2 = REAL / 2
const line = (P) => (u) => {
  let i = 1
  while (i < P.length - 1 && P[i][0] < u) i++
  const [a, b] = P[i - 1],
    [A, B] = P[i]
  return lerp(b, B, ease((u - a) / (A - a)))
}
const GAP = line([
  [52, 6.4],
  [88, 6.3],
  [98, 8],
  [112, 10.4],
  [126, 12.4],
  [145, 13.4],
  [158, 12.6],
  [FAR, 9.5],
]) // half as wide as the opening in the surface
const cave = line([
  [96, 8.4],
  [112, 11.2],
  [126, 13.4],
  [145, 14.2],
  [FAR, 14.6],
  [185, 15.4],
  [205, 17.6],
  [225, 19],
  [240, 18.4],
  [END, 15],
])
const CAVE = (u, q = 0) => cave(u) + (q > 0 ? 26 * ease((u - 196) / 44) : 0) // on the right it opens early: from the water one looks past it at the great eye
const ROOF = line([
  [FAR, -10],
  [180, -17],
  [195, -25.5],
  [210, -34],
  [225, -42],
  [238, -48.5],
  [END, -53],
]) // the underside of the ice that closes over one, about like the fall itself, 12 m above it
const fall = (u) => (u <= RAMP[0] ? 0 : TIP * Math.min(1, (u - RAMP[0]) / (LIP - RAMP[0])) ** 1.7)
const jag = (u, q) => 0.55 * wave(u * 1.3 + 40, q * 2 + 4) * ease((u - FROM) / 8)
// How far the ground is free to the right before the tarmac begins
// Asked for the same u many times over: measured once per course, and the road is searched near the last find only (a quarter of a second of the start)
const FREE = new WeakMap()
function free(c, r, u) {
  let M = FREE.get(c)
  if (!M) FREE.set(c, (M = new Map()))
  let v = M.get(u)
  if (v === undefined) M.set(u, (v = probe(c, r, u)))
  return v
}
function probe(c, r, u) {
  let near
  const o = {},
    on = (q) => {
      const p = r.point(u, q, o),
        k = c.project(p.x, p.z, near)
      near = k.s
      return Math.abs(k.side) < c.road.half(k.s) + 1.1
    }
  let q = -7
  while (q < 16 && !on(q)) q += 1
  if (q >= 16) return 16
  let a = q - 1,
    b = q
  for (let i = 0; i < 9; i++) {
    const m = (a + b) / 2
    if (on(m)) b = m
    else a = m
  }
  return a
}
export function cleft(c, shelf) {
  const r = shelf.sea,
    o = {},
    P = [],
    Q = [],
    put = (L, u, q) => {
      const p = r.point(u, q, o)
      L.push({ x: p.x, z: p.z, s: u })
    }
  for (let u = FROM; u <= FAR; u += 2) put(P, u, -GAP(u) - jag(u, -1))
  for (let k = 1; k < 9; k++) put(P, FAR + TIPS * Math.sin((PI * k) / 9), lerp(-GAP(FAR), GAP(FAR), k / 9))
  for (let u = FAR; u >= FROM; u -= 2) put(P, u, Math.min(GAP(u) + jag(u, 1), u < 90 ? free(c, r, u) : 99))
  for (let u = LIP; u <= END; u += 3) put(Q, u, -CAVE(u))
  for (let u = END; u >= LIP; u -= 3) put(Q, u, CAVE(u, 1))
  return { rim: P, cave: Q }
}
// Grains of ice that are thrown up and fall back, each on its own arc: [x, y, z, m/s to the side, m/s up]
export function grains(L, r) {
  const n = L.length,
    A = new Float32Array(n * 4),
    B = new Float32Array(n * 4)
  L.forEach(([x, y, z, k, up], i) => {
    const w = r() * TAU
    A.set([x, y, z, r()], i * 4)
    B.set([Math.cos(w) * k, up, Math.sin(w) * k, r()], i * 4)
  })
  const g = new T.InstancedBufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
  g.setIndex([0, 1, 2, 0, 2, 3])
  g.setAttribute('A', new T.InstancedBufferAttribute(A, 4))
  g.setAttribute('B', new T.InstancedBufferAttribute(B, 4))
  g.instanceCount = n
  return g
}
export class Cleft {
  constructor(o) {
    const { c, shelf, u, mat } = o,
      S = o.shaft,
      r = (this.r = shelf.sea),
      rnd = random(4711),
      land = (x, z) => c.land(x, z),
      at = (u, q) => r.point(u, q, {}),
      { rim, cave } = o.outline
    this.o = o
    this.shut = new T.Group()
    this.open = new T.Group()
    this.deep = new T.Group()
    for (const g of [this.shut, this.open, this.deep]) o.group.add(g)
    const to = (g, geo, m, n = 0) => o.add(geo, m, n, g)
    const top = (q) => land(q.x, q.z),
      ramp = (q) => {
        const p = c.bed(q.x, q.z)
        return p - fall(q.s)
      }
    // ---- the walls. Beside the ramp down to it; from the lip on down to the water; at its end down to the roof
    const ice = new Pile(0.24),
      L = walk(rim, 1),
      far = (q) => q.s > FAR,
      floor = (q) => (q.s < LIP - 1 ? ramp(q) - 2.4 : far(q) ? ROOF(FAR) - 2 : SEA - 7)
    for (let i = 0; i < L.length;) {
      const q = L[i],
        small = q.s < LIP - 1,
        w = small ? 4 + 2.4 * rnd() : 8 + 5.5 * rnd()
      if (top(q) - floor(q) > 1.2) tower(ice, rnd, q, w, top(q), floor(q), small ? 0.25 : far(q) ? 0.4 : 0.62)
      i += Math.max(3, Math.round(w * 0.8))
    }
    // under the ice that closes over one: the walls go on, darker and darker
    for (const side of [-1, 1]) {
      const W = []
      for (let u = FAR - 2; u <= END; u += 3) {
        const p = at(u, side * CAVE(u, side))
        W.push({ x: p.x, z: p.z, s: u })
      }
      if (side > 0) W.reverse()
      const K = walk(W, 1)
      for (let i = 0; i < K.length;) {
        const q = K[i],
          w = 8 + 6 * rnd()
        tower(ice, rnd, q, w, Math.max(SEA + 3, ROOF(q.s) + 5), SEA - 7 - 11 * rnd(), 0.5, top(q))
        i += Math.round(w * 0.8)
      }
    }
    // the plate's broken end, and the ice under it
    // (their tops lie under the way of who falls: it drops .36 m a metre)
    const cut = walk(
      [-1, 1].map((q) => {
        const p = at(LIP - 1.3, q * 7.6)
        return { x: p.x, z: p.z, s: LIP }
      }),
      1
    )
    for (let i = 0; i < cut.length;) {
      const q = cut[i],
        w = 3.5 + 3 * rnd()
      tower(ice, rnd, q, w, top(q) - TIP - 6.5, SEA - 7, 0.45, top(q))
      i += Math.round(w * 0.75)
    }
    // the roof: slabs, one lower than the other, as the ice broke
    for (let u = FAR + 3; u < END + 4; u += 6.2)
      for (let q = -21; q <= 21; q += 7) {
        const v = u + (rnd() - 0.5) * 3,
          x = q + (rnd() - 0.5) * 3,
          p = at(v, x),
          h = 6 + 4 * rnd(),
          a = p.a + (rnd() - 0.5) * 0.6,
          t = (rnd() - 0.5) * 0.16
        ice.add(
          shard(rnd, [8.6 + 2 * rnd(), h, 8.4 + 2 * rnd()], 5, 0.16),
          [Math.cos(a), t, Math.sin(a)],
          [-t, 1, t],
          [-Math.sin(a), 0, Math.cos(a)],
          [p.x, ROOF(u) + h * 0.5 + 1.6 * (rnd() - 0.35), p.z],
          land(p.x, p.z),
          rnd() * 40
        )
      }
    to(this.deep, ice.mesh(), S.blocks)
    to(
      this.deep,
      S.behind(L, (q) => Math.min(floor(q), top(q) - 1)),
      S.back
    )
    for (const side of [-1, 1]) {
      const W = []
      for (let u = FAR - 4; u <= END + 2; u += 3) {
        const p = at(u, side * CAVE(u, side))
        W.push({ x: p.x, z: p.z, s: u })
      }
      if (side > 0) W.reverse()
      to(
        this.deep,
        S.behind(
          walk(W, 2),
          () => SEA - 15,
          (q) => ROOF(q.s) + 7
        ),
        S.back
      )
    }
    to(
      this.deep,
      sheet(16, 8, (i, j) => {
        const v = lerp(FAR + 4, END + 6, i / 15),
          q = lerp(-24, 24, j / 7),
          p = at(v, q)
        return [p.x, ROOF(v) + 6.5, p.z, 0, 0, 0, land(p.x, p.z)]
      }),
      S.back
    )
    // ---- the ramp: a plate of the crust. Hard snow on it, ground down to blue ice where others have driven
    {
      const N = 48,
        M = 14,
        E = (v, q) => {
          const f = q > 0 && v < 90 ? free(c, r, v) + 0.5 : 99,
            w = 6.6 + 0.35 * Math.sin(v * 1.7 + q * 2) + 0.2 * Math.sin(v * 4.1 + q)
          return Math.min(w, f)
        }
      const Y = (v, x) => {
        const p = at(v, x)
        return [p.x, c.bed(p.x, p.z) - fall(v) + 0.36 + 0.035 * Math.sin(v * 1.9 + x), p.z]
      }
      to(
        this.open,
        sheet(N + 1, M + 1, (i, j) => {
          const v =
              lerp(FROM - 3, LIP + 0.7, i / N) +
              (i === N ? 0.7 * Math.sin(j * 2.3) + 0.4 * Math.sin(j * 5.1) : 0),
            k = (j / M) * 2 - 1,
            x = k * E(v, Math.sign(k) || 1)
          return [...Y(v, x), x, v, k, 0]
        }),
        mat(
          HEAD +
            HOLEV +
            `void main(){
        float n=texture2D(noise,at.xz*.045).r,m=texture2D(noise,at.zx*.17).g;vec4 A=texture2D(ice,vec2(q.x,q.y)/7.),B=texture2D(ice,vec2(q.y,q.x)/19.+.4);
        vec3 snow=vec3(.80,.89,.95)*(.62+.30*B.r+.24*A.r),blue=mix(vec3(.10,.44,.62),vec3(.36,.74,.88),A.r*.7+B.r*.5);
        // two ruts, worn through the snow
        float rut=max(smoothstep(.95,.25,abs(q.x-1.25+.35*sin(q.y*.13))),smoothstep(.95,.25,abs(q.x+1.25+.35*sin(q.y*.13+1.)))),worn=smoothstep(.40,.62,rut*.62+(n-.5)*.7+(m-.5)*.35+.12);
        vec3 c=mix(snow,blue,worn*.85);c=mix(c,vec3(.90,.98,1.),A.g*worn*.6);
        // cracks across it, more and more towards the lip, where the plate bends
        float w=q.y+.9*sin(q.x*.55)+1.1*(n-.5),d=abs(fract(w/7.3)-.5)*7.3,k=smoothstep(66.,96.,q.y);c=mix(c,vec3(.03,.20,.34),smoothstep(.06+.13*k,.02,d)*(.25+.6*k)*smoothstep(1.,.8,abs(q.z)));c+=vec3(.25,.34,.36)*smoothstep(.34,.10,d-.05)*k*.35;
        // its edge: broken ice, light on the rim and dark beside it
        float e=1.-abs(q.z)+(m-.5)*.08;c=mix(c,vec3(.12,.50,.68)*(.6+.7*A.r),smoothstep(.12,.05,e));c*=mix(.35,1.,smoothstep(.0,.05,e));
        float lip=smoothstep(97.2,98.4,q.y);c=mix(c,vec3(.72,.95,1.),lip*.75);
        // deeper in there is less day
        c*=1.-.34*smoothstep(62.,98.,q.y);gl_FragColor=vec4(murk(c,at),1.);}`
        )
      )
      to(
        this.open,
        sheet(2, M + 1, (i, j) => {
          const k = (j / M) * 2 - 1,
            v = LIP + 0.7 + 0.7 * Math.sin(j * 2.3) + 0.4 * Math.sin(j * 5.1),
            p = Y(v, k * E(v, Math.sign(k) || 1))
          return [p[0], p[1] - i * 8, p[2], i, j, 0, p[1] + 8]
        }),
        S.back
      )
    }
    // ---- the way to it: what the wheels drag off the road, and the two ruts they leave
    to(
      this.open,
      sheet(40, 9, (i, j) => {
        const v = lerp(3, FROM + 3, i / 39),
          q = lerp(-5.4, 5.4, j / 8),
          p = at(v, q)
        return [
          p.x,
          land(p.x, p.z) + 0.4,
          p.z,
          q,
          v,
          ease((v - 3) / 9) * ease((FROM + 3 - v) / 6),
          1 - Math.abs(j / 4 - 1),
        ]
      }),
      mat(
        HEAD +
          `void main(){float n=texture2D(noise,at.xz*.075).r,m=texture2D(noise,at.zx*.29).g,A=texture2D(ice,vec2(q.x,q.y*.35)/5.).r;
      float rut=max(exp(-pow((q.x-1.25)/.55,2.)),exp(-pow((q.x+1.25)/.55,2.))),w=q.z*(rut*.95+.42*smoothstep(.0,.9,q.w))*mix(1.15,.55,smoothstep(8.,50.,q.y))+(n-.5)*.7+(m-.5)*.75;if(w<.46)discard;
      gl_FragColor=vec4(mix(vec3(.47,.27,.17),vec3(.20,.085,.05),smoothstep(.55,1.1,w))*(.75+.5*A),1.);}`,
        { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }
      )
    )
    // ---- the snow along the edge
    to(this.open, S.brim(L.filter((q) => q.s >= FROM + 4)), S.snow)
    // ---- plates of the crust that the crevasse pushed up when it opened: low along it, and two tall ones where one goes in, the gate
    const blocks = (pile, more = '') => [
      pile.mesh(),
      mat(
        ICE +
          HOLEV +
          `varying vec3 lit;void main(){vec3 c=clear(clamp((q.w-at.y)/34.,0.,1.)*.8+.03,1.02);c=mix(c,c*vec3(.75,.92,1.)+vec3(0.,.02,.04),.4);c=mix(c,vec3(.80,.88,.94)*(.62+.40*q.x)*(.82+.30*texture2D(noise,at.xz*.21).r),smoothstep(.30,.62,N.y+.35*(texture2D(noise,at.xz*.13).g-.5)));${more}gl_FragColor=vec4(c,1.);}`,
        { side: T.FrontSide, uniforms: Object.assign({}, HOLE, u) },
        BLOCKV +
          'attribute vec3 b;varying vec3 lit;' +
          HOLEV +
          `void main(){lit=b;q=a;at=position;N=normal;
        if(holeT>=0.){vec4 h=hole(b.xy);at.y-=h.x*9.*smoothstep(0.,1.6,holeT)+(h.y>.4?2.6*holeT*holeT:0.);if(h.y>.4&&holeT>2.6)at.y=-999.;}
        V=normalize(cameraPosition-at);plane(position,normal,V);gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);}`
      ),
    ]
    // the light of the crevasse on what stands beside it
    const lit = 'c+=vec3(.03,.34,.46)*exp(-max(0.,at.y-lit.z)/2.6)*(.35+.65*max(0.,-N.y+.4));'
    const up = (pile, v, q, w, h, lean, turn = 0, deep = 0.35) => {
      const p = at(v, q),
        s = Math.sign(q),
        a = p.a + turn,
        ox = Math.cos(p.a) * s,
        oz = Math.sin(p.a) * s,
        g = land(p.x, p.z),
        X = [Math.sin(a), 0, -Math.cos(a)],
        O = [ox, 0, oz],
        Y = [ox * Math.sin(lean), Math.cos(lean), oz * Math.sin(lean)],
        Z = [X[1] * Y[2] - X[2] * Y[1], X[2] * Y[0] - X[0] * Y[2], X[0] * Y[1] - X[1] * Y[0]],
        H = h * (1 + deep)
      pile.add(
        shard(rnd, [w, H, 1 + 0.16 * h + 0.5 * rnd()], 6, 0.15),
        X,
        Y,
        Z,
        [p.x + Y[0] * h * 0.5 * (1 - deep), g + h * 0.5 * (1 - deep), p.z + Y[2] * h * 0.5 * (1 - deep)],
        g + h,
        rnd() * 40,
        [p.x, p.z, g]
      )
    }
    {
      const gate = new Pile(0.2)
      for (const s of [-1, 1])
        for (let v = s < 0 ? 56 : 72; v < FAR + 4; v += 3.4 + 2.6 * rnd()) {
          const q = s * (GAP(Math.min(v, FAR)) + 1.6 + 0.9 * rnd()),
            k = 1 - ease((v - 70) / 50)
          up(
            gate,
            v,
            q,
            3.4 + 2.8 * rnd(),
            1.1 + 1.5 * rnd() + 1.6 * k,
            0.35 + 0.3 * rnd(),
            (rnd() - 0.5) * 0.4
          )
        }
      // left and right of the mouth: three to a side, the middle one highest
      for (const [v, q, w, h, l] of [
        [57, -8.6, 4.4, 5.6, 0.3],
        [62.5, -9.2, 6.2, 10.4, 0.24],
        [68.5, -9.4, 5, 7, 0.33],
        [74, 9.6, 5.6, 7.4, 0.26],
        [80, 9.8, 6.4, 11, 0.22],
        [86.5, 10, 5, 6.4, 0.34],
      ])
        up(gate, v, q, w, h, l, (rnd() - 0.5) * 0.3)
      to(this.open, ...blocks(gate, lit))
    }
    // ---- lap 1: the scar. And the bank along the road that shuts the way
    {
      const v0 = 30,
        v1 = FAR + 16,
        N = ((v1 - v0) / 1.6) | 0,
        E = [-7.6, -5.0, -3.7, -2.6, -0.95, -0.3, 0.3, 0.95, 2.6, 3.7, 5.0, 7.6],
        H = [-0.15, 0.75, 1.65, 1.5, 0.05, -0.1, -0.1, 0.05, 1.5, 1.65, 0.75, -0.15]
      const bendy = (v) => 1.3 * Math.sin(v * 0.11) + 0.6 * Math.sin(v * 0.31 + 1) + 0.3 * Math.sin(v * 0.83),
        room = (v) => free(c, r, v)
      to(
        this.shut,
        sheet(N + 1, E.length, (i, j) => {
          const v = lerp(v0, v1, i / N),
            k = ease((v - v0 - 4) / 12) * ease((v1 - v) / 16),
            x = clamp(bendy(v) * k + E[j] * (1 + 0.16 * Math.sin(v * 0.9 + j)), -99, Math.max(1.4, room(v))),
            p = at(v, x),
            h = H[j] * (1 + 0.28 * Math.sin(v * 1.3 + j * 1.7) + 0.22 * Math.sin(v * 2.9 + j))
          return [p.x, land(p.x, p.z) + 0.3 + h * k * ease((room(v) - x) / 2.5), p.z, E[j], v, k, h]
        }),
        mat(
          HEAD +
            HOLEV +
            `void main(){
        float n=texture2D(noise,at.xz*.06).r,m=texture2D(ice,vec2(q.y,q.x)/6.).r,e=abs(q.x+(n-.5)*.7);vec3 N=normalize(cross(dFdx(at),dFdy(at)));if(N.y<0.)N=-N;
        float day=.48+.52*clamp(dot(N,normalize(vec3(-.55,.62,.36))),0.,1.);vec3 c=mix(vec3(.84,.92,.97),vec3(.46,.72,.86),smoothstep(.5,.2,m+(n-.5)*.4))*day*(.8+.3*m);
        // rust in the furrow, as it comes up in all of Europa's lines, then blue, then the dark of a crack that is shut
        c=mix(c,vec3(.44,.24,.14)*(.6+.5*m),smoothstep(2.9,1.8,e)*.62*q.z);c=mix(c,vec3(.045,.17,.27),smoothstep(1.6,1.0,e)*q.z);c=mix(c,vec3(.006,.020,.036),smoothstep(.95,.6,e)*q.z);
        float a=smoothstep(0.,.10,1.-abs(q.x)/7.6)*smoothstep(0.,.12,q.z);if(a<.5*n+.2)discard;gl_FragColor=vec4(c,1.);}`,
          { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }
        )
      )
      const bank = new Pile(0.22)
      for (const [v, q, w, h, l] of [
        [55, -4.6, 4, 2.9, 0.85],
        [60.5, -4.3, 5, 4.3, 0.62],
        [66, -4.8, 4.4, 3.3, 0.78],
        [71, -4.2, 3.6, 2.3, 0.9],
        [66.5, 4.4, 4, 2.6, 0.86],
        [72, 4.2, 5.2, 4.4, 0.6],
        [78, 4.7, 4.2, 3.0, 0.8],
        [84, 4.2, 3.4, 2.0, 0.95],
      ])
        up(bank, v, q, w, h, l, (rnd() - 0.5) * 0.35)
      const B = (s, x, w, h) => {
        const p = c.at(s, x),
          g = land(p.x, p.z),
          a = p.a + (rnd() - 0.5) * 0.8,
          t = (rnd() - 0.5) * 0.5
        bank.add(
          shard(rnd, [w * (0.8 + 0.4 * rnd()), h * 1.5, w], 5, 0.2),
          [Math.cos(a), t * 0.3, Math.sin(a)],
          [-t * 0.3, 1, t * 0.3],
          [-Math.sin(a), 0, Math.cos(a)],
          [p.x, g + h * 0.26, p.z],
          g + h,
          rnd() * 40,
          [p.x, p.z, g]
        )
      }
      for (let s = 741; s < 783; s += 1.7)
        B(s, -c.road.limit(s, -1) - 1.7 - 0.5 * rnd(), 1.6 + 1.1 * rnd(), 0.75 + 0.65 * rnd())
      to(this.shut, ...blocks(bank))
    }
    // ---- the water of the cave, and the light above it
    {
      const nu = Math.round((END - LIP + 8) / 2.5),
        nq = 17
      to(
        this.deep,
        sheet(
          nu + 1,
          nq,
          (i, j) => {
            const v = lerp(LIP - 6, END + 2, i / nu),
              q = lerp(-21, 21, j / (nq - 1)),
              p = at(v, q),
              x = shelf.constructor.current(r, v)
            return [
              p.x,
              SEA,
              p.z,
              Math.min(CAVE(clamp(v, 96, END), q) - Math.abs(q), v - LIP + 2, END + 3 - v),
              Math.exp(-(((q - x) / 4.6) ** 2)) * ease((v - 184) / 26) * (1 - ease((v - 236) / 12)),
            ]
          },
          (i, j) => {
            const v = lerp(LIP - 6, END + 2, i / nu),
              q = lerp(-21, 21, j / (nq - 1))
            return Math.abs(q) < CAVE(clamp(v, 96, END)) + 4
          }
        ),
        S.sea.material
      )
      const V = []
      for (let i = 0; i < 9; i++) {
        const v = lerp(LIP + 10, FAR + 3, (i + 0.4 * rnd() + 0.3) / 9),
          q = ((i % 3) - 1) * 6.5 + (rnd() - 0.5) * 3,
          p = at(v, q)
        V.push([p.x, land(p.x, p.z) + 1, p.z, 4 + 3.5 * rnd()])
      }
      to(this.deep, S.rays(V), S.rayed, 11)
      const y0 = (this.y0 = (() => {
          const p = at(LIP, 0)
          return c.bed(p.x, p.z) - TIP + 0.3
        })()),
        steep = (TIP * 1.7) / (LIP - RAMP[0]),
        kart = (this.kart = (t) => y0 - PACE * steep * t - R2 * t * t),
        D = []
      for (let i = 0; i < 340; i++) {
        const v = lerp(LIP + 4, LIP + 140, rnd()),
          p = at(v, (rnd() + rnd() - 1) * 10)
        D.push([
          p.x,
          Math.max(
            SEA + 1,
            Math.min(kart((v - LIP) / PACE) + (rnd() - 0.4) * 20, v > FAR ? ROOF(v) - 1 : 99)
          ),
          p.z,
          rnd(),
        ])
      }
      to(this.deep, S.motes(D), S.moted, 11)
    }
    {
      const V = []
      for (let i = 0; i < 8; i++) {
        const v = lerp(188, END - 3, (i + 0.5) / 8),
          q = ((i % 3) - 1) * 8 + (rnd() - 0.5) * 4,
          p = at(v, q)
        V.push([p.x, SEA - 0.3, p.z, 2.6 + 2.2 * rnd()])
      }
      o.under = V
    }
    // ---- what comes out of it: water that freezes as it flies. No air holds it: every grain goes up and falls back on its own arc. And the light from down there
    {
      const L = []
      for (let i = 0; i < 560; i++) {
        const v = lerp(64, FAR, rnd() ** 1.3),
          p = at(v, (rnd() + rnd() - 1) * GAP(v) * 0.8),
          high = i % 3 === 0 && v < 104,
          k = (0.4 + 1.0 * rnd()) * (high ? 0.6 : 1)
        L.push([p.x, land(p.x, p.z) - 3, p.z, k, high ? 13 + 7 * rnd() : 8 + 6 * rnd() ** 1.5])
      }
      to(
        this.open,
        grains(L, rnd),
        (this.icy = mat(
          'varying vec2 e;varying float f;void main(){float d=1.-dot(e,e);if(d<0.)discard;gl_FragColor=vec4(mix(vec3(.45,.82,.95),vec3(1.),d*d)*d*f,1.);}',
          { transparent: true, depthWrite: false, blending: T.AdditiveBlending },
          `attribute vec4 A,B;uniform float t;varying vec2 e;varying float f;void main(){e=position.xy;float T_=2.*B.y/4.6,k=fract(A.w+t/T_),s=k*T_;vec3 v=vec3(B.x,B.y-4.6*s,B.z),o=A.xyz+vec3(B.x*s,B.y*s-2.3*s*s,B.z*s);float far=distance(o,cameraPosition),g=sin(s*(4.+5.*B.w)+B.w*40.);
        f=(.25+.75*g*g*g*g)*smoothstep(0.,.08,k)*smoothstep(1.,.9,k)*smoothstep(3.,9.,far);vec3 d=normalize(v),x=normalize(cross(d,cameraPosition-o));gl_Position=projectionMatrix*viewMatrix*vec4(o+x*e.x*(.035+.045*B.w)*(1.+.035*far)+d*e.y*(.05+.030*length(v))*(1.+.02*far),1.);}`
        )),
        12
      )
      const R = []
      for (let v = FROM + 4; v <= FAR + 3; v += 5) R.push(v)
      for (const s of [-0.45, 0.45])
        to(
          this.open,
          sheet(R.length, 5, (i, j) => {
            const v = R[i],
              q = s * GAP(Math.min(v, FAR)) + 0.8 * Math.sin(v * 0.7 + s),
              p = at(v, q)
            return [
              p.x,
              land(p.x, p.z) + [-7, -2.5, 0.6, 3.6, 8][j] * (1 + 0.22 * Math.sin(v * 0.37 + s * 5)),
              p.z,
              [0, 0.7, 1, 0.38, 0][j],
              v,
              s,
              clamp(Math.min(i, R.length - 1 - i) / 3),
            ]
          }),
          mat(
            HEAD +
              `void main(){float n=texture2D(noise,vec2(q.y*.05+q.z,t*.018)).r,m=texture2D(noise,vec2(q.y*.021,at.y*.05-t*.05)).g,d=distance(at,cameraPosition);
        gl_FragColor=vec4(vec3(.10,.56,.74)*q.x*q.x*q.w*(.18+1.0*smoothstep(.34,.72,n*.6+m*.4))*smoothstep(6.,30.,d)*.55,1.);}`,
            { transparent: true, depthWrite: false, blending: T.AdditiveBlending }
          ),
          11
        )
    }
  }
}
