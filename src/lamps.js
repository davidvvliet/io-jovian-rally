// THE LAST LAMPS before the edge: a row on masts on both sides of the road. On every lap they show the way through the bend.
// On the last one they go out one after another, away from the kart and towards the hole, while the icebreaker blows her horn.
//   lamps(ocean) -> draw(time)      Whoever stands in the hole is gone with it
import * as T from 'three'
import { random } from './mesh.js'
import { FROM, SHIP } from './shelf.js'
const A = SHIP.near + 6,
  B = 792,
  STEP = 19,
  PACE = 78,
  HEAD = [-1.55, 5.55, 0] // from, to, metres between two; how fast the dark runs; the lamp, seen from the foot of the mast
export function lamps(o) {
  const { c, view } = o,
    r = random(12),
    p = [],
    k = [],
    q = [],
    pos = [],
    kin = []
  const u = { t: { value: 0 }, off: { value: -1 }, gone: { value: 0 } }
  for (let s = A, i = 0; s < B; s += STEP, i++)
    for (const side of [-1, 1]) {
      const S = s + (side > 0 ? STEP / 2 : 0),
        f = c.at(S),
        x = side * (c.road.limit(S, side) + 2.9),
        at = c.at(S, x),
        y = c.land(at.x, at.z) - 0.3,
        way = o.shelf.sea?.find(at.x, at.z),
        lean = (r() - 0.5) * 0.05,
        X = [Math.cos(f.a) * side, Math.sin(f.a) * side],
        Z = [Math.sin(f.a), -Math.cos(f.a)]
      const P = ([a, b, d]) => [
          at.x + X[0] * (a + b * lean) + Z[0] * d,
          y + b,
          at.z + X[1] * (a + b * lean) + Z[1] * d,
        ],
        seed = r()
      if (way && way.u > 12 && way.u < 186 && Math.abs(way.q) < 14) continue // not in the way down
      // beams with a light edge on the side of the lamp and a dark one below
      const beam = (a, b, w, W, col) => {
        const D = b.map((v, i) => v - a[i]),
          l = Math.hypot(...D),
          n = [-D[1] / l, D[0] / l, 0]
        const ring = (m, h) =>
            [
              [-1, -1],
              [1, -1],
              [1, 1],
              [-1, 1],
            ].map(([e, g]) => P([m[0] + n[0] * h * e, m[1] + n[1] * h * e, m[2] + h * g])),
          R = ring(a, w),
          Q = ring(b, W)
        for (let i = 0; i < 4; i++) {
          const j = (i + 1) % 4,
            t = [0.62, 0.42, 0.8, 1.05][i]
          for (const v of [R[i], R[j], Q[j], R[i], Q[j], Q[i]]) {
            p.push(...v)
            k.push(...col.map((c) => c * t))
            q.push(S, seed)
          }
        }
        for (const v of [Q[0], Q[1], Q[2], Q[0], Q[2], Q[3]]) {
          p.push(...v)
          k.push(...col.map((c) => c * 1.2))
          q.push(S, seed)
        }
      }
      const dark = [0.085, 0.12, 0.165],
        rim = [0.2, 0.27, 0.34],
        red = [0.5, 0.12, 0.05]
      beam([0, 0, 0], [0, 0.75, 0], 0.26, 0.2, red)
      beam([0, 0.7, 0], [0.05, 5.7, 0], 0.12, 0.085, dark)
      beam([0.05, 5.6, 0], [HEAD[0], 5.95, 0], 0.075, 0.06, dark)
      beam([-0.1, 4.7, 0], [-0.85, 5.72, 0], 0.04, 0.04, dark)
      beam([HEAD[0] + 0.42, 5.92, 0], [HEAD[0] - 0.42, 5.84, 0], 0.17, 0.2, rim)
      const l = P(HEAD)
      pos.push(...l, y + 0.36)
      kin.push(S, seed)
    }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  geo.setAttribute('k', new T.Float32BufferAttribute(k, 3))
  geo.setAttribute('q', new T.Float32BufferAttribute(q, 2))
  // how bright: 1 while the front is not there, two last flickers, then an ember
  const LIT = `uniform float t,off,gone;float lit(vec2 q){if(off<0.)return 1.;float g=t-off-(q.x-${A.toFixed(1)})/${PACE.toFixed(1)};return g<0.?1.:g<.30?step(.5,fract(g*9.+.45)):0.;}bool away(vec2 q){return gone>.5&&q.x>${(FROM - 2).toFixed(1)};}`
  const masts = new T.Mesh(
    geo,
    new T.ShaderMaterial({
      uniforms: u,
      side: T.DoubleSide,
      vertexShader:
        LIT +
        `attribute vec3 k;attribute vec2 q;varying vec3 c;void main(){c=k*(1.+.55*lit(q));gl_Position=away(q)?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(position,1.);}`,
      fragmentShader: 'varying vec3 c;void main(){gl_FragColor=vec4(c,1.);}',
    })
  )
  // the light: a hot core with a small halo, and the pool under it on the ground
  const g = new T.InstancedBufferGeometry()
  g.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0, -1, -1, 1, 1, -1, 1, 1, 1, 1, -1, 1, 1],
      3
    )
  )
  g.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7])
  g.setAttribute('i', new T.InstancedBufferAttribute(new Float32Array(pos), 4))
  g.setAttribute('q', new T.InstancedBufferAttribute(new Float32Array(kin), 2))
  g.instanceCount = kin.length / 2
  const glow = new T.Mesh(
    g,
    new T.ShaderMaterial({
      uniforms: u,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      side: T.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -4,
      vertexShader:
        LIT +
        `attribute vec4 i;attribute vec2 q;varying vec3 e;varying float a;void main(){e=position;a=lit(q);vec3 o=i.xyz,at;
      if(position.z>.5)at=vec3(o.x+position.x*3.4,i.w,o.z+position.y*3.4);else{vec3 v=normalize(cameraPosition-o),X=normalize(cross(vec3(0.,1.,0.),v)),Y=cross(v,X);at=o+v*.3+(X*position.x+Y*position.y)*1.15;}
      gl_Position=a<=0.||away(q)?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(at,1.);}`,
      fragmentShader:
        'varying vec3 e;varying float a;void main(){float d=length(e.xy);if(d>1.)discard;float s=1.-d;vec3 c=e.z>.5?vec3(1.,.62,.28)*s*s*.42:vec3(1.,.60,.25)*s*s*s*.55+vec3(1.,.90,.70)*smoothstep(.26,.12,d);gl_FragColor=vec4(c*a,1.);}',
    })
  )
  for (const m of [masts, glow]) {
    m.frustumCulled = false
    m.userData.keep = false
    m.layers.set(1)
    view.scene.add(m)
  }
  glow.renderOrder = 5
  const S = o.shelf
  return (time) => {
    const d = view.race.player.s % c.len
    masts.visible = glow.visible = o.warm > 0 || (d > A - 330 && d < B + 10)
    u.t.value = S.now ?? time
    u.off.value = S.off ?? -1
    u.gone.value = S.sunk ? 1 : 0
  }
}
