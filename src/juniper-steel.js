// Juniper Heights, the hull and what carries the road across the windows: frames, both ends, two truss bridges and the glass road.
import * as T from 'three'
import { R, TURN, END, LAND, over, GLASS, STEEL } from './juniper.js'
import { matter } from './juniper-light.js'
import { WET } from './juniper-rain.js'
import { REFLECT } from './juniper-marks.js'
const { sin, cos, abs, max, min, hypot, round, ceil } = Math,
  lerp = (a, b, k) => a + (b - a) * k,
  f = (x, n = 4) => x.toFixed(n)
const BAYS = 48 // round the wall with the window
export const DROP = 9 // the glass of the windows lies this far under the streets
// Nets of points with a colour each. Both sides show, so it does not matter which way round they are wound
export class Net {
  constructor() {
    this.p = []
    this.c = []
    this.i = []
  }
  sheet(n, m, at, tone) {
    const b = this.p.length / 3
    for (let j = 0; j < m; j++)
      for (let i = 0; i < n; i++) {
        const q = at(i, j)
        this.p.push(q[0], q[1], q[2])
        this.c.push(...tone(i, j))
        if (i < n - 1 && j < m - 1) {
          const a = b + j * n + i
          this.i.push(a, a + 1, a + n, a + 1, a + n + 1, a + n)
        }
      }
  }
  quad(P, col, seg = 1) {
    this.sheet(
      seg + 1,
      2,
      (i, j) => {
        const k = i / seg
        return [0, 1, 2].map((q) => lerp(lerp(P[0][q], P[1][q], k), lerp(P[3][q], P[2][q], k), j))
      },
      () => col
    )
  }
  // A bar with a square section between two points, up: which way its depth points
  bar(a, b, w, h, col, up = [0, 1, 0]) {
    const d = [0, 1, 2].map((q) => b[q] - a[q]),
      l = hypot(...d)
    let s = [d[1] * up[2] - d[2] * up[1], d[2] * up[0] - d[0] * up[2], d[0] * up[1] - d[1] * up[0]],
      m = hypot(...s)
    if (m < l * 0.01) {
      s = [1, 0, 0]
      m = 1
    }
    const S = s.map((v) => ((v / m) * w) / 2),
      U = [S[1] * d[2] - S[2] * d[1], S[2] * d[0] - S[0] * d[2], S[0] * d[1] - S[1] * d[0]].map(
        (v) => ((v / l / (w / 2)) * h) / 2
      )
    const at = (p, i, k) => [0, 1, 2].map((q) => p[q] + S[q] * i + U[q] * k),
      seg = max(1, ceil(l / 14))
    for (const [i, k, I, K] of [
      [-1, -1, 1, -1],
      [1, -1, 1, 1],
      [1, 1, -1, 1],
      [-1, 1, -1, -1],
    ])
      this.quad([at(a, i, k), at(b, i, k), at(b, I, K), at(a, I, K)], col, seg)
  }
  mesh(material) {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3))
    g.setIndex(this.i)
    g.computeVertexNormals()
    return new T.Mesh(g, material)
  }
}
const steelOf = (u) =>
  matter('steel', u, {
    attrs: 'attribute vec3 color;',
    vary: 'varying vec3 vC;',
    vert: 'vC=color;',
    head: 'uniform sampler2D uGrain;',
    options: { side: T.DoubleSide },
    body: `
  float g=texture2D(uGrain,vP.xz*.09+vP.y*.13).a,h=texture2D(uGrain,vP.xy*.31+vP.z*.2).b;c=vC*(.72+.3*g+.25*h);c=mix(c,vec3(.16,.075,.035),smoothstep(.60,.80,g*.7+h*.35)*.55*step(vC.r,vC.g+.004));wet=.35;open=.8;
  if(vC.r>.2&&vC.r<.25){                                 // the shore: poured in panels, bolted seams, stains under the coping, a hatch here and there
    float w=length(fwidth(vP.yz))*.7+.01,hatchy=0.;vec2 q=vec2(vP.z/5.75,(vP.y+11.)/3.6),i=floor(q),e=(fract(q)-.5)*vec2(5.75,3.6),b=vec2(2.875,1.8)-abs(e);float id=fract(sin(dot(i+floor(vP.x*.1),vec2(41.3,289.1)))*4375.5),m=min(b.x,b.y);
    c=vec3(.215,.20,.165)*(.70+.35*g+.25*h)*(.86+.24*id);c*=1.-.40*smoothstep(.05,.95,texture2D(uGrain,vec2(vP.z*.13,vP.y*.007)).a)*smoothstep(-11.,0.,vP.y);
    c*=1.-.62*smoothstep(w+.05,.0,m)*clamp(.10/w,0.,1.);float bolt=length(vec2(m-.32,(fract((b.x<b.y?e.y:e.x)*1.25)-.5)*.8));c*=1.-.45*smoothstep(.09+w,.05,bolt)*step(w,.12);
    if(id>.80&&i.y>.5&&i.y<1.5){vec2 k=abs(e)-vec2(.75,1.05);float d=length(max(k,0.))+min(max(k.x,k.y),0.)-.18;c=mix(c,vec3(.10,.135,.120)*(.8+.4*g),smoothstep(w,-w,d));c*=1.-.5*smoothstep(w+.05,.0,abs(d));c=mix(c,vec3(.55,.40,.10),smoothstep(w,-w,max(abs(e.x-.45)-.07,abs(e.y)-.32)));}
    c=mix(c,vec3(.13,.065,.03),smoothstep(.62,.85,g*.75+h*.3)*.35);}`,
  })
// Where the lap is out over a window: [[from,to],...] in metres of s
export function spans(c, kind) {
  const out = []
  let a = null
  for (let s = 0; s < c.len; s += 1) {
    const o = over(c, s, kind)
    if (o && a === null) a = s
    if (!o && a !== null) {
      out.push([a, s])
      a = null
    }
  }
  return out
}
export function hull(c, u) {
  const out = [],
    steel = steelOf(u),
    frame = new Net(),
    W = TURN / 3 - 2 * LAND.half,
    D = -DROP
  const beam = (x0, x1, z0, z1, y0, y1, col) => {
    const nx = max(1, ceil((x1 - x0) / 14))
    frame.quad(
      [
        [x0, y1, z0],
        [x1, y1, z0],
        [x1, y1, z1],
        [x0, y1, z1],
      ],
      col,
      nx
    )
    if (x1 - x0 > z1 - z0) {
      frame.quad(
        [
          [x0, y0, z0],
          [x1, y0, z0],
          [x1, y1, z0],
          [x0, y1, z0],
        ],
        col,
        nx
      )
      frame.quad(
        [
          [x0, y0, z1],
          [x1, y0, z1],
          [x1, y1, z1],
          [x0, y1, z1],
        ],
        col,
        nx
      )
    } else {
      frame.quad(
        [
          [x0, y0, z0],
          [x0, y0, z1],
          [x0, y1, z1],
          [x0, y1, z0],
        ],
        col
      )
      frame.quad(
        [
          [x1, y0, z0],
          [x1, y0, z1],
          [x1, y1, z1],
          [x1, y1, z0],
        ],
        col
      )
    }
  }
  // Where the lap goes over the shore the wall stays below the road
  const crossing = (x, z) =>
    c.nodes.some((n) => {
      const dx = n.x - x
      return (
        abs(dx - TURN * Math.round(dx / TURN)) < 13 &&
        abs(n.z - z) < 14.5 &&
        hypot(dx - TURN * Math.round(dx / TURN), n.z - z) < 15.5
      )
    })
  const paint = [0.115, 0.135, 0.13],
    along = (a, q, w, y0, y1) => {
      for (let z = -END; z < END; z += 46) beam(a + W * q - w, a + W * q + w, z, z + 46, y0, y1, paint)
    }
  for (const mid of LAND.mid) {
    const a = mid + LAND.half
    for (let z = -END; z <= END; z += 46) beam(a - 1, a + W + 1, z - 1.1, z + 1.1, D - 3, D + 0.8, paint)
    for (let z = -END + 23; z < END; z += 46) beam(a, a + W, z - 0.35, z + 0.35, D - 1.4, D, paint)
    for (const q of [1 / 3, 2 / 3]) along(a, q, 0.8, D - 2.4, D + 0.4)
    for (const q of [1 / 6, 0.5, 5 / 6]) along(a, q, 0.25, D - 1.2, D - 0.1)
    // A sill where the ribs end
    for (const x of [a, a + W])
      for (let z = -END; z < END; z += 46) beam(x - 1.3, x + 1.3, z, z + 46, D - 3.2, D + 1.1, paint)
    // The shore: a wall down to the glass, a coping stone along it
    for (const [x, e] of [
      [a, -1],
      [a + W, 1],
    ])
      for (let z = -END; z < END; z += 5.75) {
        if (crossing(x + e, z + 2.9)) continue
        frame.quad(
          [
            [x, -DROP - 2, z],
            [x, -DROP - 2, z + 5.75],
            [x + e * 0.8, -0.2, z + 5.75],
            [x + e * 0.8, -0.2, z],
          ],
          [0.24, 0.225, 0.19]
        )
        beam(x + min(0, e * 1.8), x + max(0, e * 1.8), z, z + 5.75, -0.5, 0.16, [0.34, 0.315, 0.27])
      }
  }
  out.push(frame.mesh(steel))
  // The end with the round window: a wall in two storeys with ribs, a promenade between them, the ring of the window, twelve spokes
  const wall = new Net(),
    ring = (y0, y1, z0, z1, col, n = 180) =>
      wall.sheet(
        2,
        n + 1,
        (i, j) => [(j / n) * TURN, i ? y1 : y0, i ? z1 : z0],
        () => col
      )
  const stone = [1, 0, 0],
    plain = [0, 1, 0],
    Z = -END // red: stone with openings, green: without, blue: steel
  ring(-12, 20, Z, Z, stone)
  ring(20, 20, Z, Z - 9, plain)
  ring(20, 21.2, Z, Z, plain)
  ring(20, 46, Z - 9, Z - 9, stone)
  ring(46, 46, Z - 9, Z - 3, plain)
  ring(46, 52, Z - 3, Z - 3, [0, 0, 1])
  ring(52, 52, Z - 3, Z - 12, [0, 0, 1])
  const N = BAYS
  for (let k = 0; k < N; k++) {
    const x = (k * TURN) / N,
      w = k % 4 ? 0.9 : 1.7,
      d = k % 4 ? 1.5 : 3.4,
      t = k % 4 ? 19 : 22.4
    for (const [z, y0, y1] of [
      [Z, -3, t],
      [Z - 9, 21, 46],
    ]) {
      wall.quad(
        [
          [x - w, y0, z + d],
          [x + w, y0, z + d],
          [x + w * 0.8, y1, z + d * 0.6],
          [x - w * 0.8, y1, z + d * 0.6],
        ],
        plain
      )
      for (const e of [-1, 1])
        wall.quad(
          [
            [x + e * w, y0, z],
            [x + e * w, y0, z + d],
            [x + e * w * 0.8, y1, z + d * 0.6],
            [x + e * w * 0.8, y1, z],
          ],
          plain
        )
    }
  }
  const spokes = new Net(),
    Y = (i) => lerp(50, R - 9, (i / 13) ** 0.6)
  for (let k = 0; k < 12; k++) {
    const X = (k * TURN) / 12
    for (const [dz, ww, col] of [
      [0, 1, [0.15, 0.17, 0.17]],
      [-3, 1.3, [0.1, 0.11, 0.115]],
    ])
      spokes.sheet(
        14,
        2,
        (i, j) => [X + ((j - 0.5) * 2.6 * ww * R) / (R - Y(i)), Y(i), Z - 3.5 + dz],
        () => col
      )
    for (const e of [-1, 1])
      spokes.sheet(
        14,
        2,
        (i, j) => [X + (e * 1.3 * R) / (R - Y(i)), Y(i), Z - 3.5 - 3 * j],
        () => [0.12, 0.135, 0.135]
      )
  }
  for (const r of [92, 50, 9])
    for (const [y0, y1, z0, z1] of [
      [R - r - 1.1, R - r + 1.1, Z - 3.4, Z - 3.4],
      [R - r - 1.1, R - r - 1.1, Z - 3.4, Z - 6],
    ])
      spokes.sheet(
        2,
        121,
        (i, j) => [(j / 120) * TURN, i ? y1 : y0, i ? z1 : z0],
        () => [0.15, 0.17, 0.17]
      )
  const masonry = matter('masonry', u, {
    attrs: 'attribute vec3 color;',
    vary: 'varying vec3 vC;',
    vert: 'vC=color;',
    head: 'uniform sampler2D uGrain;float hash(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*4375.5);}',
    options: { side: T.DoubleSide },
    body: `
    float g=texture2D(uGrain,vec2(vP.x+vP.z,vP.y)*.043).a,h=texture2D(uGrain,vec2(vP.x+vP.z,vP.y)*.19).b,run=texture2D(uGrain,vec2(vP.x*.09+vP.z*.1,vP.y*.006)).a,w=length(fwidth(vP.xy))*.7;
    vec2 slab=vec2(vP.x/${f(TURN / BAYS)}*3.,vP.y/4.),e=min(fract(slab),1.-fract(slab))*vec2(${f(TURN / BAYS / 3)},4.);
    c=mix(vec3(.46,.385,.275),vec3(.38,.335,.265),hash(floor(slab)))*(.62+.5*g)*(.62+.8*h)*(.74+.5*smoothstep(.3,.75,run));
    c*=1.-.35*(1.-smoothstep(.04,.07+w,min(e.x,e.y)))*clamp(.12/(w+.06),0.,1.);
    if(vC.b>.5)c=vec3(.13,.15,.15)*(.7+.6*g);
    if(vC.r>.5){
      float bay=vP.x/${f(TURN / BAYS)},id=floor(bay),u_=(fract(bay)-.5)*${f(TURN / BAYS)},soft=.05+w;vec3 warm=mix(vec3(1.,.62,.28),vec3(1.,.78,.48),hash(vec2(id,3.)));float n=smoothstep(.2,.8,night_);
      if(vP.y<20.){                                    // an arcade of great arches: shade behind them, shop light in some
        float r_=min(5.2,${f((TURN / BAYS) * 0.36)}),arch=vP.y<8.5?abs(u_)-r_:length(vec2(u_,vP.y-8.5))-r_;float in_=smoothstep(soft,-soft,arch),rim_=smoothstep(soft,-soft,abs(arch-.45)-.35);
        c=mix(c,c*1.18,rim_);vec2 q=vec2(u_,vP.y);float bars=max(smoothstep(.16+w,.10,abs(mod(q.x+.9,1.8)-.9)),smoothstep(.16+w,.10,abs(mod(q.y,3.4)-1.7)));
        vec3 room=mix(vec3(.030,.040,.043),vec3(.10,.10,.09),bars*.8);float on=step(.45,hash(vec2(id,9.)))*n;
        glow+=warm*on*in_*(1.-bars)*(.16+.5*exp(-pow((vP.y-4.)/4.,2.)));c=mix(c,room,in_);open=mix(1.,.45,in_);
      }else{                                           // three tall windows in every bay
        float k=mod(u_+1.9,3.8)-1.9,col=floor((u_+1.9)/3.8),in_=smoothstep(soft,-soft,abs(k)-.95)*smoothstep(soft,-soft,abs(vP.y-33.)-9.6)*step(abs(col),1.);
        float bars=smoothstep(.14+w,.08,abs(mod(vP.y-23.4,2.4)-1.2));float on=step(.62,hash(vec2(id*3.+col,floor((vP.y-23.4)/4.8))))*n;
        c=mix(c,mix(vec3(.028,.036,.042),vec3(.11,.11,.10),bars),in_);glow+=warm*on*in_*(1.-bars)*.34;
      }
    }`,
  })
  out.push(wall.mesh(masonry), spokes.mesh(steel))
  return out
}
const RAIL = 11.9,
  PANE = 9
// Truss bridges over the second and third window, and the steel under the glass road
export function bridges(c, u) {
  const n = new Net(),
    at = (s, o, y) => {
      const p = c.at(s, o)
      return [p.x, p.y + y, p.z]
    },
    green = [0.055, 0.1, 0.078],
    grey = [0.095, 0.105, 0.105],
    dark = [0.026, 0.034, 0.034]
  for (const [a, b] of spans(c, STEEL)) {
    const N = 2 * round((b - a + 8) / 18),
      h = (b - a + 8) / N,
      s = (i) => a - 4 + i * h,
      X = 12.7,
      H = 6.4
    for (const e of [-1, 1])
      for (let i = 0; i < N; i++) {
        n.bar(at(s(i), e * X, 0.3), at(s(i + 1), e * X, 0.3), 0.5, 0.7, green)
        if (i > 0 && i < N - 1) n.bar(at(s(i), e * X, H), at(s(i + 1), e * X, H), 0.5, 0.6, green)
        n.bar(at(s(i), e * X, i % 2 ? H : 0.3), at(s(i + 1), e * X, i % 2 ? 0.3 : H), 0.34, 0.42, green)
        if (i) n.bar(at(s(i), e * X, 0.3), at(s(i), e * X, H), 0.26, 0.3, green)
        n.bar(at(s(i), e * (RAIL + 0.1), 0.62), at(s(i + 1), e * (RAIL + 0.1), 0.62), 0.12, 0.34, grey)
        n.bar(at(s(i), e * (RAIL + 0.1), 1.12), at(s(i + 1), e * (RAIL + 0.1), 1.12), 0.12, 0.14, grey)
        n.bar(at(s(i), e * 10.5, -0.9), at(s(i + 1), e * 10.5, -0.9), 0.4, 1.4, green)
      }
    for (let i = 0; i <= N; i++) {
      n.bar(at(s(i), -X, -0.7), at(s(i), X, -0.7), 0.4, 0.9, green)
      if (i % 2 && i < N) n.bar(at(s(i), -X, H + 0.1), at(s(i), X, H + 0.1), 0.36, 0.44, green)
    }
    for (let i = 1; i < N - 2; i += 2)
      for (const e of [-1, 1])
        n.bar(at(s(i), e * X, H + 0.1), at(s(i + 2), -e * X, H + 0.1), 0.16, 0.18, green)
    for (let q = a + 20; q < b - 8; q += 36)
      for (const e of [-1, 1]) n.bar(at(q, e * 10.5, -1.4), at(q, e * 7, -DROP), 0.7, 0.7, green) // legs down to the ribs of the window
  }
  for (const [a, b] of spans(c, GLASS)) {
    const N = round((b - a) / PANE),
      h = (b - a) / N,
      s = (i) => a + i * h
    for (let i = 0; i <= N; i++) {
      if (i % 2 === 0) n.bar(at(s(i), -RAIL, -0.36), at(s(i), RAIL, -0.36), 0.24, 0.56, dark)
      if (i < N) {
        for (const o of [-RAIL, RAIL]) n.bar(at(s(i), o, -0.28), at(s(i + 1), o, -0.28), 0.46, 0.52, grey)
        for (const e of [-1, 1]) {
          const o = e * 9
          n.bar(at(s(i), o, -0.75), at(s(i + 1), o, -0.75), 0.5, 1.3, dark)
          for (const [y, w] of [
            [0.45, 0.1],
            [0.8, 0.1],
            [1.18, 0.16],
          ])
            n.bar(at(s(i), e * RAIL, y), at(s(i + 1), e * RAIL, y), w, w, grey)
          for (const k of [0, 1 / 3, 2 / 3]) {
            const q = s(i) + k * h
            n.bar(at(q, e * RAIL, -0.1), at(q, e * RAIL, 1.18), 0.1, 0.1, grey, [
              sin(c.at(q).a),
              0,
              -cos(c.at(q).a),
            ])
          }
        }
      }
      if (i % 4 === 2)
        for (const e of [-1, 1]) n.bar(at(s(i), e * 9, -1.4), at(s(i), e * 6, -DROP), 0.5, 0.5, green)
    }
  }
  return [n.mesh(steelOf(u))]
}
// The panes themselves: green at the edges, scratched by years of traffic, rubber on the fast line, the town's sky at a glance.
// They lie over whatever has been drawn below them, so the colour is laid on already weighted.
export function glassRoad(c, u, raceLine) {
  const p = [],
    nor = [],
    uv = [],
    ix = [],
    O = [-RAIL, -9.2, 0, 9.2, RAIL],
    L = c.len
  for (const [a, b] of spans(c, GLASS)) {
    const N = round((b - a) / PANE),
      h = (b - a) / N,
      S = 3
    for (let i = 0; i < N; i++)
      for (let k = 0; k < 4; k++) {
        const q = p.length / 3
        for (let j = 0; j <= S; j++) {
          const s = a + (i + j / S) * h
          for (const [o, e] of [
            [O[k], 0],
            [O[k + 1], 1],
          ]) {
            const v = c.at(s, o)
            p.push(v.x, v.y, v.z)
            nor.push(0, 1, 0)
            uv.push(o, s, e * (O[k + 1] - O[k]), (j / S) * h, O[k + 1] - O[k], h, i * 4 + k)
          }
          if (j < S)
            ix.push(q + j * 2, q + j * 2 + 1, q + j * 2 + 2, q + j * 2 + 1, q + j * 2 + 3, q + j * 2 + 2)
        }
      }
  }
  const g = new T.BufferGeometry(),
    buf = new T.InterleavedBuffer(new Float32Array(uv), 7)
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3))
  g.setAttribute('at', new T.InterleavedBufferAttribute(buf, 4, 0))
  g.setAttribute('pane', new T.InterleavedBufferAttribute(buf, 3, 4))
  g.setIndex(ix)
  return new T.Mesh(
    g,
    matter(
      'glass',
      { ...u, uLine: { value: raceLine(c.id).map } },
      {
        attrs: 'attribute vec4 at;attribute vec3 pane;uniform sampler2D uLine;',
        vary: 'varying vec4 vAt;varying vec3 vPane;varying vec2 vRace;',
        head: 'uniform sampler2D uGrain,uSlope;' + WET + REFLECT,
        vert: `vAt=at;vPane=pane;{float row=fract(at.y/${f(L)}+1e-5);int rows=textureSize(uLine,0).x;vRace=texelFetch(uLine,ivec2(min(int(row*float(rows)+.5),rows)%rows,0),0).rg;}`,
        options: {
          transparent: true,
          depthWrite: false,
          side: T.DoubleSide,
          blending: T.CustomBlending,
          blendSrc: T.OneFactor,
          blendDst: T.OneMinusSrcAlphaFactor,
        },
        body: `
      vec2 e=min(vAt.zw,vPane.xy-vAt.zw);float d=min(e.x,e.y);
      vec4 g1=texture2D(uGrain,vec2(vAt.x*.21,vAt.y*.012)),g2=texture2D(uGrain,vec2(vAt.x*.9+vAt.y*.03,vAt.y*.041)),g3=texture2D(uGrain,vP.xz*.07);
      float n=fract(sin(vPane.z*37.7)*911.3),fr=.04+.96*pow(1.-max(dot(N,V),0.),5.);
      // Scratches run with the traffic; dust lies in the corners; rubber where they all drive
      float scratch=smoothstep(.58,.80,g2.b)*smoothstep(.30,.66,g1.a)*exp(-far*.03),dust_=smoothstep(.42,0.,d)*.22+smoothstep(.45,.9,g3.a)*.10;
      float off=(abs(vAt.x-vRace.x)-1.05)/.5,rub=exp(-off*off)*(.30+.70*(vRace.y*2.-1.))*(.30+.70*g2.a)*.60;
      float rim=smoothstep(.16,.03,d);`,
        // The picture below is already on the screen, so what the glass adds has to be small: it is laid over it, not mixed in light
        out: `vec3 r=reflect(-V,N);float sunny=pow(max(dot(r,sun),0.),420.)*lit;
      float veil=clamp(fr*1.05+.035,0.,.8),marks=clamp(scratch*.34+dust_,0.,.8),cover=1.-(1.-veil)*(1.-marks)*(1.-rim*.62);
      vec3 col=(mix(sky_*1.15,uAir,.45)*veil+light*vec3(.40,.43,.41)*marks+vec3(.050,.20,.135)*(light*.75+uJoveTone*.5+.01)*rim*.62)/cover;
      col=mix(col,vec3(.012)*light,rub/max(rub+cover,.02));cover=max(cover,rub);col+=key_*sunny*4.;
      // Both edges: a strip of milk glass with light in it, then a walkway of steel grating as far as the rail
      float w=max(fwidth(vAt.x),.01),o_=abs(vAt.x),line=smoothstep(w,-w,abs(o_-8.95)-.24),walk=smoothstep(9.2-w,9.2+w,o_);
      vec2 hole=abs(fract(vec2(vAt.x*7.,vAt.y*3.5))-.5);float open_=mix(.42,smoothstep(.20,.26,min(hole.x+.12,hole.y)),smoothstep(.10,.02,w)),plate=.55+.45*step(.06,fract(vAt.y/3.)*3.);
      col=mix(col,vec3(.085,.092,.090)*(.6+.6*g1.a)*plate*light,walk);cover=mix(cover,.96-.38*open_,walk);
      float seg=smoothstep(.03,.05+w,abs(fract(vAt.y/3.)-.5)*3.-0.)*1.;
      col=mix(col,vec3(.78,.75,.66)*(.75+.35*g1.b)*(light*.95+vec3(.10))+vec3(1.,.74,.42)*(.10+1.05*smoothstep(.15,.6,night_))*(.82+.18*seg),line);cover=max(cover,line*.97);
      if(uWet>0.)col+=Shine(vP,V,.75,(g3.a-.5)*.03)*uWet*.8/max(cover,.05);
      gl_FragColor=vec4(townTone(col*Clear(far))*cover,cover);`,
      }
    )
  )
}
// Lamps of the crossings: a bulb on every other post of the glass road, one under each portal of the trusses
export function crossingLamps(c) {
  const out = [],
    put = (s, o, y, size, on) => {
      const p = c.at(s, o)
      out.push({ x: p.x, y: p.y + y, z: p.z, h: y, c: [255, 190, 112], size, on })
    }
  for (const [a, b] of spans(c, GLASS))
    for (let s = a + 4, k = 0; s < b; s += 9, k++)
      for (const e of [-1, 1]) put(s, e * (RAIL + 0.05), 1.42, 0.55, 0.3 + (0.1 * (k % 3)) / 3)
  for (const [a, b] of spans(c, STEEL)) {
    const N = 2 * round((b - a + 8) / 18),
      h = (b - a + 8) / N
    for (let i = 1; i < N; i += 2)
      for (const o of [-5.5, 5.5]) put(a - 4 + i * h, o, 5.9, 1.0, 0.34 + (0.1 * (i % 5)) / 5)
  }
  return out
}
