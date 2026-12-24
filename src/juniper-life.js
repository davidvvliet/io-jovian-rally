// Juniper Heights, what moves by itself: two trains on the single rail, the saucer on the needle, robots on their lawns, water in the air.
//   const L=life(P,copies,c,u)       copies: the Crowds of the town. L.step(age) every frame, L.water: meshes. Everything follows from the
//   town's clock alone, so a replay shows the same train in the same place. course.hear gets the places of what can be heard
import * as T from 'three'
import { TURN, near } from './juniper.js'
import { HEAD } from './juniper-light.js'
import { parked } from './juniper-body.js'
const { sin, cos, abs, min, max, hypot, floor, round, sqrt, PI } = Math,
  TAU = PI * 2,
  f = (x, n = 4) => x.toFixed(n)
export const TURNS = TAU / 27.25,
  PACE = 22 // how fast the town must turn for its weight (radians a second), and the train go (m/s)
// Puts one copy somewhere else. a: heading, rise: how steeply it climbs along that heading
function shift(crowd, i, x, y, z, a, rise = 0) {
  const t = crowd.list[i],
    M = crowd.M,
    o = i * 16,
    s = t.size,
    l = 1 / sqrt(1 + rise * rise),
    ca = cos(a),
    sa = sin(a)
  t.x = x
  t.y = y
  t.z = z
  t.a = a
  M[o] = ca * s
  M[o + 1] = 0
  M[o + 2] = sa * s
  M[o + 4] = -sa * rise * l * s
  M[o + 5] = l * s
  M[o + 6] = ca * rise * l * s
  M[o + 8] = -sa * l * s
  M[o + 9] = -rise * l * s
  M[o + 10] = ca * l * s
  M[o + 12] = x
  M[o + 13] = y
  M[o + 14] = z
}
export function life(P, copies, c, u) {
  const by = Object.fromEntries(copies.map((k) => [k.name, k])),
    L = P.rail,
    N = L.length,
    D = new Float64Array(N + 1)
  for (let i = 0; i < N; i++) {
    const a = L[i],
      b = L[(i + 1) % N]
    D[i + 1] = D[i] + hypot(near(b.x - a.x, TURN), b.y - a.y, b.z - a.z)
  }
  const all = D[N],
    q = { x: 0, y: 0, z: 0, a: 0, rise: 0 }
  // The place d metres along the beam
  const rail = (d) => {
    d -= floor(d / all) * all
    let i = min(N - 1, floor((d / all) * N))
    while (D[i] > d) i--
    while (i < N - 1 && D[i + 1] <= d) i++
    const a = L[i],
      b = L[(i + 1) % N],
      k = (d - D[i]) / (D[i + 1] - D[i]),
      dx = near(b.x - a.x, TURN),
      dz = b.z - a.z
    let t = b.a - a.a
    t -= round(t / TAU) * TAU
    q.x = a.x + dx * k
    q.y = a.y + (b.y - a.y) * k
    q.z = a.z + dz * k
    q.a = a.a + t * k
    q.rise = (b.y - a.y) / max(0.1, hypot(dx, dz))
    return q
  }
  let age = 0
  const head = (t) => t.at * all + age * PACE,
    ground = P.height,
    top = by.needletop,
    water = [],
    jets = [] // jets: [x,y,z, out, up, how it is spread, drops]
  for (const s of P.sprinklers ?? []) jets.push([s.x, s.y + 0.25, s.z, 2.9, 6, 0, 46])
  const wells = [P.fountain, P.fountain2].filter(Boolean)
  for (const F of wells) {
    jets.push([F.x, F.y + 2.25, F.z, 0.35, 8.4, 1, 150])
    if (F.size > 1.35) jets.push([F.x, F.y + 0.7, F.z, -2.0, 5.2, 2, 170])
  }
  if (jets.length) water.push(drops(jets, u))
  // What can be heard: metres of the flat plan, like race.player
  c.hear = [
    ...(P.sprinklers ?? []).map((s) => ({ kind: 'sprinkler', x: s.x, y: s.y, z: s.z })),
    ...wells.map((F) => ({ kind: 'fountain', x: F.x, y: F.y, z: F.z })),
    ...(P.trains ?? []).map((t) => {
      const mid = { x: 0, y: 0, z: 0 }
      return {
        kind: 'train',
        at: () => {
          const p = rail(head(t) - 21.5)
          mid.x = p.x
          mid.y = p.y
          mid.z = p.z
          return mid
        },
      }
    }),
  ]
  // For the ear as well: what stands close to the road and over it, and where the houses give the engine back. [side, from metre, to metre]
  c.near = [
    ...P.close.map(([n, s, e]) => ({ s, x: e * 14.5, h: n === 'hedgerow' || n === 'mailboxes' ? 2 : 5 })),
    ...P.over
      .filter(([n]) => n === 'skybridge' || n === 'oilroof')
      .map(([, s]) => ({ s, x: 0, h: 9, over: true })),
  ]
  c.fronts = P.main.map(([side, from, to]) => [side, from, to])
  const step = (now) => {
    age = now
    for (const t of P.trains ?? []) {
      const h = head(t)
      for (const k of t.cars) {
        const p = rail(h - k.back)
        shift(by[k.name], k.i, p.x, p.y + 0.05, p.z, k.turned ? p.a + PI : p.a, k.turned ? -p.rise : p.rise)
      }
    }
    if (top) {
      const t = top.list[0]
      shift(top, 0, t.x, t.y, t.z, (age * TAU) / 96)
    }
    for (const m of P.moves ?? []) {
      const k = by[m.name]
      if (!k) continue
      if (m.name === 'mower') {
        // nine metres up, turn on the spot, nine metres back
        const w = 9,
          v = 0.5,
          go = w / v,
          turn = 5,
          e = (age + m.i * 7) % (2 * (go + turn)),
          back = e > go + turn,
          h = back ? e - go - turn : e,
          d = min(1, h / go),
          s = back ? 1 - d : d,
          r = max(0, (h - go) / turn),
          a = m.a + (back ? PI : 0) + PI * r * r * (3 - 2 * r),
          x = m.x + sin(m.a) * (s - 0.5) * w,
          z = m.z - cos(m.a) * (s - 0.5) * w
        shift(k, m.i, x, ground(x, z) + 0.03, z, a)
      } else if (m.name === 'robodog') {
        const r = 2.8,
          b = age * 0.17 + m.i,
          x = m.x + cos(b) * r,
          z = m.z + sin(b) * r
        shift(k, m.i, x, ground(x, z) + 0.03, z, b + PI)
      } else if (m.name === 'waterer') shift(k, m.i, m.x, k.list[m.i].y, m.z, m.a + 0.34 * sin(age * 0.24))
    }
  }
  // The car in the garage: by the clock of the race, because one can run into it
  const lane = c.road.routes?.list.find((r) => r.id === 'garage'),
    bay = {},
    car = P.parked === undefined ? null : by.comet,
    home = car && { x: car.list[P.parked].x, z: car.list[P.parked].z }
  const park = (t, seed) => {
    if (!car || !lane) return
    const p = parked(lane, t, seed)
    lane.point(p.u, p.q, bay)
    shift(car, P.parked, bay.x, bay.y + 0.36 + p.up + 0.05 * sin(t * 1.9), bay.z, bay.a + PI)
    u.uPark?.value.set(bay.x - home.x, p.up, bay.z - home.z)
    if (u.uWink) u.uWink.value = (t * 2.6) % 1 < 0.6 ? p.wink : 0
  }
  step(0)
  park(0, 0)
  return { step, park, water, rail }
}
// Drops that fly free: thrown up in a town that turns under them, so every jet in Juniper Heights leans the same way, towards the spin.
// Six metres a second straight up come down .8 m further on
function drops(jets, u) {
  const at = [],
    how = [],
    one = []
  for (const [x, y, z, out, up, kind, n] of jets)
    for (let i = 0; i < n; i++) {
      at.push(x, y, z)
      how.push(out, up, kind)
      one.push((i * 0.61803) % 1, (i * 0.7548 + abs(x) * 0.13) % 1, (i * 0.5698) % 1)
    }
  const g = new T.BufferGeometry(),
    set = (k, a) => g.setAttribute(k, new T.Float32BufferAttribute(a, 3))
  set('position', at)
  set('how', how)
  set('one', one)
  const m = new T.Points(
    g,
    new T.ShaderMaterial({
      name: 'drops',
      transparent: true,
      depthWrite: false,
      uniforms: u,
      vertexShader: `attribute vec3 how,one;uniform float uTall,uTime;varying vec4 c;${HEAD}
      void main(){vec3 p=position;float w=${f(TURNS, 5)},G=${f(TURNS * TURNS * 180, 3)},up=how.y*(.90+.16*one.z),T_=2.*up/G+(how.z>.5?.28:.04),t=fract(uTime/T_+one.x)*T_,a,o=how.x;
        if(how.z<.5){a=uTime*.8+floor(one.y*3.)*2.0944+.05*one.z;o*=.35+.65*one.z;}else if(how.z<1.5){a=one.y*6.2832;o*=one.z;}else{a=floor(one.y*12.)*.5236;p.xz+=vec2(cos(a),sin(a))*4.6;o*=.92+.1*one.z;}
        vec2 v=vec2(cos(a),sin(a))*o;p.x+=v.x*t+w*(up*t*t-G*t*t*t/3.);p.z+=v.y*t;p.y+=up*t-.5*G*t*t-w*v.x*t*t;
        vec3 key_,sky_,ground_,plan=p;float night_;townLight(p,key_,sky_,ground_,night_);c=vec4(key_*.20+sky_*.75+vec3(.02),.55*smoothstep(0.,.08,t)*(1.-smoothstep(.86,1.,t/T_)));
        mat3 q;townRoll(p,q);vec4 mv=viewMatrix*vec4(p,1.);float d=length(mv.xyz);c.rgb=pow(min(townAir(c.rgb,plan,d),1.),vec3(.4545));gl_Position=projectionMatrix*mv;
        float px=(.085+.075*one.z)*uTall*projectionMatrix[1][1]*.5/max(gl_Position.w,.1);c.a*=clamp(px*.8,0.,1.);gl_PointSize=clamp(px,1.4,22.);if(d>170.)gl_Position=vec4(2.,2.,2.,1.);}`,
      fragmentShader:
        'varying vec4 c;void main(){float r=length(gl_PointCoord*2.-1.);if(r>1.)discard;gl_FragColor=vec4(c.rgb*(1.-.25*r*r),c.a*smoothstep(1.,.55,r));}',
    })
  )
  m.frustumCulled = false
  m.name = 'drops'
  return m
}
