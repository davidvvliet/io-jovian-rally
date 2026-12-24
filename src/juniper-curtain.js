// Juniper Heights, what holds the air in where the doors stand open: a thin film of light across the round door and across the mouth of the second lock. Whoever drives through leaves a ring in it.
//   const k=curtains(hull,u0,W,cut,u)     hull: the strip, u0: metre of the second mouth, W: metres from its middle to the wall, cut: LOCK of juniper-lock.js. k.list: meshes
//   k.step(race,age)                      looks who has just gone through, age: seconds, the same as uTime
import * as T from 'three'
import { near, TURN } from './juniper.js'
import { matter } from './juniper-light.js'
import { DOOR } from './juniper-door.js'
const { sin, cos, abs, min, max, PI } = Math,
  RINGS = 6,
  UP = 0.32
export function curtains(hull, u0, W, cut, u) {
  const pos = [],
    nor = [],
    at = [],
    ix = [],
    A = { x: DOOR.x, z: DOOR.z - 1.6, y: DOOR.y, a: 0, wide: DOOR.ring },
    p = hull.point(u0 + 0.4, 0, {}),
    w = W(u0 + 0.4) + 0.4,
    B = { x: p.x, z: p.z, y: p.y + UP, a: p.a, wide: w }
  const put = (o, q, y, rim, k) => {
    pos.push(o.x + cos(o.a) * q, o.y + y, o.z + sin(o.a) * q)
    nor.push(-sin(o.a), 0, cos(o.a))
    at.push(q, y, rim, k)
  }
  // the round one: rings of points; the other: columns under the slope of its roof
  {
    const I = 48,
      J = 6,
      r = DOOR.ring + 0.6
    for (let j = 0; j <= J; j++)
      for (let i = 0; i <= I; i++) {
        const a = (i / I) * 2 * PI,
          e = (r * j) / J
        put(A, sin(a) * e, cos(a) * e, r - e, 0)
        if (j < J && i < I) {
          const b = j * (I + 1) + i
          ix.push(b, b + 1, b + I + 1, b + 1, b + I + 2, b + I + 1)
        }
      }
  }
  {
    const n = pos.length / 3,
      I = 14
    for (let i = 0; i <= I; i++) {
      const q = ((i / I) * 2 - 1) * w,
        top = min(cut.high, cut.wall + ((w - abs(q)) / (w * (1 - cut.roof))) * (cut.high - cut.wall))
      for (const [y, e] of [
        [-0.4, 3],
        [top * 0.5, min(w - abs(q), top * 0.5)],
        [top, 0],
      ])
        put(B, q, y, e, 1)
      if (i < I) for (const b of [n + i * 3, n + i * 3 + 1]) ix.push(b, b + 3, b + 1, b + 1, b + 3, b + 4)
    }
  }
  const g = new T.BufferGeometry(),
    set = (k, a, m) => g.setAttribute(k, new T.Float32BufferAttribute(a, m))
  set('position', pos, 3)
  set('normal', nor, 3)
  set('at', at, 4)
  g.setIndex(ix)
  const rings = Array.from({ length: RINGS }, () => new T.Vector4(0, 0, -99, 0)) // where someone went through: metres to the side, up, when, which film
  const m = new T.Mesh(
    g,
    matter(
      'curtain',
      { ...u, uRings: { value: rings } },
      {
        attrs: 'attribute vec4 at;',
        vary: 'varying vec4 vAt;',
        vert: 'vAt=at;',
        options: { side: T.DoubleSide, transparent: true, depthWrite: false },
        head: `uniform sampler2D uGrain;uniform float uTime;uniform vec4 uRings[${RINGS}];`,
        body: `
    vec2 q=vAt.xy;float rise=0.,ring=0.;
    for(int i=0;i<${RINGS};i++){vec4 r=uRings[i];float t=uTime-r.z;if(t<0.||t>3.||abs(r.w-vAt.w)>.5)continue;float d=length(q-r.xy)-1.2-t*(vAt.w<.5?13.:8.),k=exp(-t*1.5)*smoothstep(0.,.08,t);ring+=k*(exp(-d*d*1.1)+.55*exp(-(d+2.6)*(d+2.6)*1.4)+.3*exp(-(d+5.)*(d+5.)));rise+=k*sin(d*2.4)*exp(-abs(d)*.4);}
    // soap film: broad bands that drift, bent where a ring runs through them
    vec2 e=q*(vAt.w<.5?.021:.052)+rise*.05;float a=texture2D(uGrain,e+vec2(uTime*.011,-uTime*.017)).a,b=texture2D(uGrain,e.yx*1.7+vec2(-uTime*.019,uTime*.008)).a,k=fract((a*.65+b*.5)*3.2+uTime*.05),band=smoothstep(0.,.35,k)*smoothstep(1.,.45,k);
    float slant=1.-abs(dot(N,V)),edge=exp(-vAt.z*(vAt.w<.5?.42:1.1));
    c=vec3(.0);glow+=mix(vec3(.16,.62,.60),vec3(.86,.93,.86),band*.6+ring*.5)+vec3(.35,.20,.05)*edge;
    float film=clamp(.028+.075*band+.10*slant*slant+.42*edge+.55*ring,0.,.8);`,
        out: 'gl_FragColor=vec4(townTone(o),film*smoothstep(1.,7.,far));',
      }
    )
  )
  m.name = 'curtain'
  m.renderOrder = 6
  const was = new Float32Array(16),
    gates = [A, B]
  let next = 0
  return {
    list: [m],
    step(race, age) {
      if (!race) return
      for (let i = 0; i < 6; i++) {
        const k = i ? race.cars[i - 1] : race.player
        if (!k) continue
        for (let j = 0; j < 2; j++) {
          const o = gates[j],
            dx = near(k.x - o.x, TURN),
            dz = k.z - o.z,
            d = dx * sin(o.a) - dz * cos(o.a),
            q = dx * cos(o.a) + dz * sin(o.a),
            n = i * 2 + j
          if (
            d > 0 !== was[n] > 0 &&
            abs(d) < 6 &&
            abs(was[n]) < 6 &&
            abs(q) < o.wide &&
            abs(k.y - o.y) < o.wide
          ) {
            rings[next].set(q, k.y + 1 - o.y, age, j)
            next = (next + 1) % RINGS
          }
          was[n] = d
        }
      }
    },
  }
}
