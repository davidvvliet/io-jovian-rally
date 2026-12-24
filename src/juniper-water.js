// Juniper Heights, the creek: a stream across the valley that is dammed up into a broad pool where the leap goes over it. Banks and bed are the land's own.
//   basin(c)            (x,z) -> metres to the shore of the pool, negative in it, 99 where there is no leap
//   quayed(c,s)         does the pool reach the pavement of the lap there: then that ends in a quay of stone, QUAY from the middle of the road
//   SURFACE             how high its water stands, as it is drawn
//   creek(line,c,P,u)   one mesh: the stream and the pool. P.rocks=[[x,z,r],...]: what stands in it, the water breaks white round that
import * as T from 'three'
import { matter } from './juniper-light.js'
import { SHORE } from './juniper-roofs.js'
import { ways } from './juniper-ways.js'
const { abs, min, max, hypot, ceil } = Math,
  mix = (a, b, k) => a + (b - a) * k,
  ease = (a, b, v) => {
    v = max(0, min(1, (v - a) / (b - a)))
    return v * v * (3 - 2 * v)
  }
export const SURFACE = SHORE + 0.32,
  QUAY = 12.55
export const quayed = (c, s) => {
  const p = c.at(s, -QUAY - 1)
  return basin(c)(p.x, p.z) < 0.6
}
const known = new WeakMap()
export function basin(c) {
  if (known.has(c)) return known.get(c)
  const r = ways(c).find((r) => r.id === 'creek'),
    bed = ways(c).find((r) => r.id === 'bed'),
    gap = r?.gaps?.[0]
  let f = () => 99
  if (gap && bed) {
    const o = {},
      p = r.point((gap[0] + gap[1]) / 2, 0, {})
    f = (x, z) => {
      if (hypot(x - p.x, z - p.z) > 75) return 99
      r.find(x, z)
      const u = r.u,
        q = r.q
      if (u < 10 || u > r.long - 10) return 99
      const m = abs(c.project(x, z, r.s(u)).side)
      // over the water from the jetty to the far bank, as wide as the valley is there
      return max(gap[0] - 9 - u, u - gap[1], -16 - q, QUAY - m, q - 17)
    }
    f.x = p.x
    f.z = p.z
  }
  known.set(c, f)
  return f
}
export function creek(line, c, P, u) {
  const curve = new T.CatmullRomCurve3(line.map(([x, z]) => new T.Vector3(x, 0, z))),
    n = 150,
    p = [],
    at = [],
    deep = [],
    ix = [],
    q = new T.Vector3(),
    d = new T.Vector3(),
    B = basin(c),
    long = curve.getLength()
  // the stream stands as high as the pool where it runs into it and out of it, and goes down to its own bed from there
  const near = (x, z) => (B.x === undefined ? 0 : 1 - ease(30, 78, hypot(x - B.x, z - B.z)))
  for (let i = 0; i <= n; i++) {
    curve.getPointAt(i / n, q)
    curve.getTangentAt(i / n, d)
    const l = hypot(d.x, d.z),
      k = near(q.x, q.z),
      y = mix(c.ground(q.x, q.z) - 1.95, SURFACE - 0.03, k)
    for (const s of [-7.6, 0, 7.6]) {
      const x = q.x - (d.z / l) * s,
        z = q.z + (d.x / l) * s
      p.push(x, y, z)
      at.push(s, (i / n) * long)
      deep.push(y - P.height(x, z), mix(1.15, 0.3, k), 0)
    }
    if (i < n)
      for (const j of [0, 1]) {
        const a = i * 3 + j
        ix.push(a, a + 3, a + 1, a + 1, a + 3, a + 4)
      }
  }
  if (B.x !== undefined) {
    const S = 1.5,
      N = ceil(64 / S),
      x0 = B.x - (N * S) / 2,
      z0 = B.z - (N * S) / 2,
      id = new Map(),
      o = (i, k) => {
        const key = i + k * 1e3
        if (id.has(key)) return id.get(key)
        const x = x0 + i * S,
          z = z0 + k * S,
          v = p.length / 3
        p.push(x, SURFACE, z)
        at.push(x * 0.32 + z * 0.95, x * 0.95 - z * 0.32)
        deep.push(SURFACE - P.height(x, z), 0.3, 1)
        id.set(key, v)
        return v
      }
    for (let i = 0; i < N; i++)
      for (let k = 0; k < N; k++) {
        if (B(x0 + (i + 0.5) * S, z0 + (k + 0.5) * S) > 3) continue
        const a = o(i, k),
          b = o(i + 1, k),
          e = o(i, k + 1),
          f = o(i + 1, k + 1)
        ix.push(a, e, b, b, e, f)
      }
  }
  const rocks = Array.from({ length: 16 }, (_, i) => new T.Vector3(...(P.rocks?.[i] ?? [0, -999, 0])))
  const g = new T.BufferGeometry(),
    set = (k, a, m) => g.setAttribute(k, new T.Float32BufferAttribute(a, m))
  set('position', p, 3)
  set(
    'normal',
    p.map((_, i) => (i % 3 === 1 ? 1 : 0)),
    3
  )
  set('at', at, 2)
  set('deep', deep, 3)
  g.setIndex(ix)
  const m = new T.Mesh(
    g,
    matter(
      'creek',
      { ...u, uRocks: { value: rocks } },
      {
        attrs: 'attribute vec2 at;attribute vec3 deep;',
        vert: 'vAt=at;vDeep=deep;p.y+=deep.y*uFlood;',
        vary: 'uniform float uFlood,uFlow;varying vec2 vAt;varying vec3 vDeep;',
        head: 'uniform sampler2D uGrain;uniform float uTime;uniform vec3 uRocks[16];',
        options: { side: T.DoubleSide, transparent: true, depthWrite: false },
        body: `
    // It runs: three layers of ripples at different speeds, drawn out along the stream. After the shower it stands higher, brown and in a hurry
    float run=uTime+uFlow,k=vDeep.z,w=max(length(fwidth(vP.xz)),.004),dep=vDeep.x+vDeep.y*uFlood;vec2 q=mix(vec2(vAt.x*.09,vAt.y*.05-run*.05),vec2(vAt.x*.075,vAt.y*.040-run*.062),k);
    float a=texture2D(uGrain,q).a,b=texture2D(uGrain,q*2.3+vec2(.3,-run*.05)).a,s=texture2D(uGrain,vec2(vAt.x*.21,vAt.y*.035-run*.11)).b,t=texture2D(uGrain,vec2(vAt.x*.36+a*.3,vAt.y*.15-run*.21)).a;
    c=mix(mix(vec3(.020,.052,.042),vec3(.050,.098,.074),a*.6+b*.4),mix(vec3(.066,.043,.016),vec3(.180,.125,.058),a),uFlood);
    float foam=smoothstep(.79+.04*uFlood,.97,s*.7+b*.4)*.5;
    foam=max(foam,smoothstep(.34,.02,dep+(t-.5)*.34)*smoothstep(-.12,.02,dep)*(.55+.45*t));                         // where it laps against the shore
    for(int i=0;i<16;i++){vec3 r=uRocks[i];vec2 e=vP.xz-r.xy;float d=length(e)-r.z,wake=smoothstep(.9+t*.7,.05,d)*(.35+.65*t);foam=max(foam,wake*.9);}
    c=mix(c,vec3(.52,.57,.54),foam);
    N=normalize(vec3((a-.5)*.42+(t-.5)*.34,1.,(b-.5)*.42+(s-.5)*.20));float fr=.03+.97*pow(1.-max(dot(N,V),0.),5.);glow+=(sky_*.85+uAir*.16)*fr*(1.-foam);wet=.9;
    float see=mix(.60,.96,smoothstep(.1,.95,dep));see=max(max(see,foam),uFlood*.95)*smoothstep(-.10,.03,dep);`,
        out: 'gl_FragColor=vec4(townTone(o),see);',
      }
    )
  )
  m.name = 'creek'
  return m
}
