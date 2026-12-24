// Juniper Heights: the low barrier along the road, one cast strip that follows every bend instead of straight pieces that stand apart in it.
//   barrier(P,u)    one mesh out of P.runs=[{side,pts:[[x,y,z,tall,tone,signs],...]}]: a line of points along the way it is driven, side: which edge of it (1 right).
//                   P.kerb=rows of [x,y,z,metres along,metres from its middle]: the soft kerb before the round nose of the garage, painted with the same arrows, that part to both sides. P.bends: more of the same, along the outside of a bend
//                   tone 0 turquoise, 1 orange. signs 1: arrows on its hollow face, on the outside of a tight bend. Joints are only painted on
import * as T from 'three'
import { TURN, near } from './juniper.js'
import { matter } from './juniper-light.js'
const { sin, cos, atan2, hypot, min, max, PI } = Math,
  S = 1.5
// Its cut, from its foot behind over the lip down to its foot at the road: [towards the road, up]
const CUT = [
  [-0.3, -0.2],
  [-0.34, 0.16],
  [-0.27, 0.52],
  [-0.1, 0.75],
  [0.06, 0.8],
  [0.16, 0.74],
  [0.17, 0.63],
  [0.06, 0.4],
  [0.02, 0.2],
  [0.12, -0.2],
]
export function barrier(P, u) {
  const pos = [],
    nor = [],
    at = [],
    info = [],
    ix = [],
    n = CUT.length - 1
  const N = CUT.slice(1).map((b, i) => {
      const a = CUT[i],
        l = hypot(b[0] - a[0], b[1] - a[1])
      return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]
    }),
    V = [0]
  for (let i = 1; i <= n; i++)
    V.push(V[i - 1] + hypot(CUT[i][0] - CUT[i - 1][0], CUT[i][1] - CUT[i - 1][1]) * S)
  // round where the cut is round, sharp at the lip
  const soft = (i, j) => {
    const o = N[j]
    if (!o || o[0] * N[i][0] + o[1] * N[i][1] < 0.45) return N[i]
    const x = o[0] + N[i][0],
      y = o[1] + N[i][1],
      l = hypot(x, y)
    return [x / l, y / l]
  }
  for (const { side, pts } of P.runs ?? []) {
    if (pts.length < 2) continue
    let s = 0,
      was = -1
    const L = pts.length,
      blur = (i, k) => {
        let v = 0
        for (let j = -3; j <= 3; j++) v += pts[max(0, min(L - 1, i + j))][k]
        return v / 7
      }
    const even = (i) => {
      const m = min(3, i, L - 1 - i)
      let v = 0
      for (let j = -m; j <= m; j++) v += pts[i + j][1]
      return v / (2 * m + 1)
    } // its foot follows the ground without a jerk
    for (let i = 0; i < L; i++) {
      const p = pts[i],
        a = pts[max(0, i - 1)],
        b = pts[min(L - 1, i + 1)]
      if (i) s += hypot(near(p[0] - a[0], TURN), p[2] - a[2])
      const h = atan2(near(b[0] - a[0], TURN), a[2] - b[2]),
        co = -side * cos(h),
        si = -side * sin(h),
        tall = blur(i, 3),
        tone = blur(i, 4),
        sign = blur(i, 5),
        y0 = even(i),
        base = pos.length / 3
      for (let j = 0; j < n; j++)
        for (const [k, m] of [
          [j, j - 1],
          [j + 1, j + 1],
        ]) {
          const [z, y] = CUT[k],
            [nz, ny] = soft(j, m)
          pos.push(p[0] + co * z * S, y0 + (y > 0 ? y * tall : y) * S, p[2] + si * z * S)
          nor.push(co * nz, ny, si * nz)
          at.push(s, y * S * tall)
          info.push(j, tone, sign)
        }
      if (was >= 0)
        for (let j = 0; j < n; j++) {
          const q = was + j * 2,
            w = base + j * 2
          side < 0 ? ix.push(q, q + 1, w, q + 1, w + 1, w) : ix.push(q, w, q + 1, q + 1, w, w + 1)
        }
      // its two ends are cut off square
      if (i === 0 || i === L - 1) {
        const e = pos.length / 3,
          g = i ? 1 : -1
        for (const [z, y] of CUT) {
          pos.push(p[0] + co * z * S, y0 + (y > 0 ? y * tall : y) * S, p[2] + si * z * S)
          nor.push(g * sin(h), 0, -g * cos(h))
          at.push(s + g * 0.5, y * S * tall)
          info.push(-1, tone, 0)
        }
        for (let j = 1; j < n; j++) ix.push(e, e + j, e + j + 1)
      }
      was = base
    }
  }
  for (const K of [P.kerb ?? [], ...(P.bends ?? [])]) {
    const k0 = pos.length / 3,
      wide = K[0]?.length ?? 0
    K.forEach((row, i) =>
      row.forEach((p, k) => {
        const a = K[max(0, i - 1)][k],
          b = K[min(K.length - 1, i + 1)][k],
          l = row[max(0, k - 1)],
          r = row[min(wide - 1, k + 1)],
          u = [near(b[0] - a[0], TURN), b[1] - a[1], b[2] - a[2]],
          v = [near(r[0] - l[0], TURN), r[1] - l[1], r[2] - l[2]],
          n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]],
          e = hypot(...n) * (n[1] < 0 ? -1 : 1) || 1
        pos.push(p[0], p[1], p[2])
        nor.push(n[0] / e, n[1] / e, n[2] / e)
        at.push(-p[3], 0.56 + p[4] * 0.8)
        info.push(7, 1, 1)
        if (i && k) {
          const q = k0 + i * wide + k
          ix.push(q, q - 1, q - wide, q - 1, q - wide - 1, q - wide)
        }
      })
    )
  }
  const g = new T.BufferGeometry(),
    set = (k, a, m) => g.setAttribute(k, new T.Float32BufferAttribute(a, m))
  set('position', pos, 3)
  set('normal', nor, 3)
  set('at', at, 2)
  set('info', info, 3)
  g.setIndex(ix)
  const m = new T.Mesh(
    g,
    matter('barrier', u, {
      attrs: 'attribute vec2 at;attribute vec3 info;',
      vary: 'varying vec2 vAt;varying vec3 vInfo;',
      vert: 'vAt=at;vInfo=info;',
      head: 'uniform sampler2D uGrain;uniform float uWet;',
      options: { side: T.DoubleSide },
      body: `
    float s=vAt.x,y=vAt.y,j=floor(vInfo.x+.5),v=max(fwidth(s),.004),x=max(fwidth(y),.004);vec4 g=texture2D(uGrain,vec2(s*.11,y*.31)),g2=texture2D(uGrain,vec2(s*.43,y*.9));
    vec3 band=mix(vec3(.044,.270,.255),vec3(.560,.125,.024),smoothstep(.45,.55,vInfo.y));c=vec3(.575,.490,.325)*(.90+.12*g.a+.08*g2.b);
    if(j>5.5&&j<6.5)c=band*(.92+.14*g.a);
    if(vInfo.z>.05&&j>5.5){                                      // arrows that run with the bend
      float k=(s+abs(y-.56)*1.25)/2.7,e=abs(fract(k)-.5)-.25,w=(v+x*1.25)/2.7,on=smoothstep(.25,.75,vInfo.z)*smoothstep(-x,x,y-.10);c=mix(c,mix(vec3(.66,.60,.47),band,smoothstep(-w,w,e))*(.92+.14*g.a),on);}
    float joint=abs(fract(s/3.6)-.5)*3.6;joint=1.8-joint;c*=1.-.55*smoothstep(.022+v,.004,joint)*clamp(.05/v,0.,1.);
    float bolt=length(vec2(joint-.16,y-.98));c*=1.-.5*smoothstep(.045+v,.02,bolt)*step(v,.05);
    c*=mix(.62,1.,smoothstep(-.05,.34,y))*(1.-.10*smoothstep(.55,.75,g2.a)*smoothstep(.8,.2,y));c*=mix(1.,.80,uWet*.6);
    open=mix(.6,1.,smoothstep(0.,.8,y));wet=.16+.34*uWet;`,
    })
  )
  m.name = 'barrier'
  return m
}
