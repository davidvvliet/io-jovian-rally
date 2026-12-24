// Juniper Heights: the glass of the hover cars. One mesh for all of them, clear enough to see the seats, with the sky in its upper half and, after dark, the lamps of the street.
//   domes(P,u)       P.put.comet and P.put.minnow, P.parked: number of the comet in the garage, that one goes where u.uPark says (metres from where it was put)
import * as T from 'three'
import { matter } from './juniper-light.js'
const { sin, cos, PI } = Math,
  TAU = PI * 2
export const DOME = { comet: [0.15, 0.8, 1.35, 0.95, 0.74], minnow: [0.05, 0.78, 1.0, 0.95, 0.82] } // where along the car, half its width, half its length, how high it sits, how high it is
export function domes(P, u) {
  u.uPark ??= { value: new T.Vector3() }
  u.uWink ??= { value: 0 }
  const pos = [],
    nor = [],
    own = [],
    ix = [],
    N = 18,
    J = 6
  for (const name in DOME)
    (P.put[name] ?? []).forEach((t, n) => {
      const [bz, br, bl, by, bh] = DOME[name],
        c = cos(t.a),
        s = sin(t.a),
        S = t.size,
        base = pos.length / 3,
        mine = name === 'comet' && n === P.parked ? 1 : 0
      for (let j = 0; j <= J; j++)
        for (let i = 0; i <= N; i++) {
          const e = ((j / J) * PI) / 2,
            a = (i / N) * TAU,
            x = sin(a) * cos(e) * br,
            y = sin(e) * bh,
            z = cos(a) * cos(e) * bl,
            nx = x / br / br,
            ny = y / bh / bh,
            nz = z / bl / bl,
            l = Math.hypot(nx, ny, nz),
            q = z - bz // the kit turns a model round: its front lies at -z
          pos.push(t.x + (c * x - s * q) * S, t.y + (by - 0.03 + y) * S, t.z + (s * x + c * q) * S)
          nor.push((c * nx - s * nz) / l, ny / l, (s * nx + c * nz) / l)
          own.push(mine)
          if (j < J && i < N) {
            const k = base + j * (N + 1) + i,
              m = k + N + 1
            ix.push(k, k + 1, m, k + 1, m + 1, m)
          }
        }
      // The one in the garage blinks before it changes over: one of its headlamps, amber, own 2 on the left, 3 on the right of who drives behind it. Their normals carry the place in the disc, which grows with the distance, so that it is seen from 40 m
      if (mine)
        for (const e of [1, -1]) {
          const k = pos.length / 3,
            R = 1
          for (const [i, j] of [
            [-1, -1],
            [1, -1],
            [1, 1],
            [-1, 1],
          ]) {
            const x = e * 0.52 + i * R,
              q = -2.82
            pos.push(t.x + (c * x - s * q) * S, t.y + (0.62 + j * R) * S, t.z + (s * x + c * q) * S)
            nor.push(i, j, 0)
            own.push(e > 0 ? 2 : 3)
          }
          ix.push(k, k + 1, k + 2, k, k + 2, k + 3)
        }
    })
  if (!pos.length) return null
  const g = new T.BufferGeometry(),
    set = (k, a, n) => g.setAttribute(k, new T.Float32BufferAttribute(a, n))
  set('position', pos, 3)
  set('normal', nor, 3)
  set('own', own, 1)
  g.setIndex(ix)
  const m = new T.Mesh(
    g,
    matter('domes', u, {
      attrs: 'attribute float own;uniform vec3 uPark;',
      vary: 'varying float vOwn;',
      head: 'uniform float uWink;',
      vert: 'p+=uPark*step(.5,own);vOwn=own;',
      options: { transparent: true, depthWrite: false, side: T.DoubleSide },
      body: `
    vec3 r=reflect(-V,N);float F=.05+.95*pow(1.-max(dot(N,V),0.),4.),up=smoothstep(-.05,.35,r.y),bars=smoothstep(.06,.11,abs(fract(atan(r.x,r.y)*2.2)-.5))*smoothstep(.05,.10,abs(fract(r.z*2.6)-.5));
    vec3 mirror=mix(ground_*.7+key_*.05,(sky_*1.25+key_*.22)*mix(.35,1.,bars),up);
    vec3 lamps=townBeams(vP,vec3(0.,1.,0.));mirror+=lamps*(.10+.55*smoothstep(.55,.95,r.y));                                // the lamps overhead lie in its top
    c=vec3(0.);glow=mirror*F*1.5+key_*pow(max(dot(r,sun),0.),220.)*6.*step(.5,open);
    float k_=clamp(F*1.1+.10+.35*pow(max(dot(r,sun),0.),220.),0.,1.);if(!gl_FrontFacing){glow*=.35;k_*=.5;}glow+=vec3(.030,.050,.048)*(sky_+key_*.2+lamps*.4);
    if(vOwn>1.5){float w=smoothstep(12.,45.,far),d=length(vN.xy)/mix(.40,.98,w),on=step(.5,uWink*(vOwn-2.5)*2.);if(on<.5||d>1.)discard;float core=smoothstep(.40,.30,d);k_=clamp(core+.5*pow(1.-d,2.2),0.,1.);glow=vec3(1.,.21,.01)*(core*1.0+.75)*k_;c=vec3(0.);}`,
      out: 'gl_FragColor=vec4(townTone(o/max(k_,.12)),k_);',
    })
  )
  m.name = 'domes'
  return m
}
