// Juniper Heights, the single rail: one white beam that follows the lap all the way round, over the left side of the road, so that a
// driver sees the next bend in the air before he sees it on the ground. P.rail (juniper-plan.js) says where it lies.
import * as T from 'three'
import { TURN } from './juniper.js'
import { matter } from './juniper-light.js'
const { sin, cos } = Math
const SHAPE = [
  [-0.24, 0],
  [-0.34, -0.09],
  [-0.34, -0.27],
  [-0.25, -0.38],
  [-0.25, -0.64],
  [-0.34, -0.75],
  [0.34, -0.75],
  [0.25, -0.64],
  [0.25, -0.38],
  [0.34, -0.27],
  [0.34, -0.09],
  [0.24, 0],
  [-0.24, 0],
]
export function railway(P, u) {
  const L = P.rail,
    p = [],
    n = [],
    at = [],
    ix = [],
    M = SHAPE.length - 1
  for (let j = 0; j <= L.length; j++) {
    const q = L[j % L.length],
      x = q.x + (j === L.length ? TURN : 0),
      c = cos(q.a),
      s = sin(q.a)
    for (let i = 0; i < M; i++) {
      const [a, b] = SHAPE[i],
        [A, B] = SHAPE[i + 1],
        l = Math.hypot(A - a, B - b),
        nx = -(B - b) / l,
        ny = (A - a) / l
      for (const [o, y, e] of [
        [a, b, 0],
        [A, B, 1],
      ]) {
        p.push(x + c * o, q.y + y, q.z + s * o)
        n.push(-c * nx, -ny, -s * nx)
        at.push(i, e)
      }
      if (j < L.length) {
        const k = (j * M + i) * 2,
          m = k + M * 2
        ix.push(k, k + 1, m, k + 1, m + 1, m)
      }
    }
  }
  const g = new T.BufferGeometry(),
    set = (k, a, w) => g.setAttribute(k, new T.Float32BufferAttribute(a, w))
  set('position', p, 3)
  set('normal', n, 3)
  set('at', at, 2)
  g.setIndex(ix)
  return new T.Mesh(
    g,
    matter('railway', u, {
      attrs: 'attribute vec2 at;',
      vary: 'varying vec2 vAt;',
      vert: 'vAt=at;',
      options: { side: T.DoubleSide },
      body: `c=vec3(.66,.62,.53);float k_=floor(vAt.x+.01);if(k_==1.||k_==9.)c=vec3(.10,.30,.29);if(k_==11.)c=vec3(.30,.31,.31);open=.9;`,
    })
  )
}
