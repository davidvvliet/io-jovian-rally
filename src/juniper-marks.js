// Juniper Heights: what tells a driver at night where the road goes. White posts along both barriers, close together in the bends,
// each with a glass reflector that answers the headlamps: white on the right, amber on the left. By day they are just posts.
//   turns(c)          the bends of the lap: [{s, from, to, side}]; side: the outside of the bend, +1 right
//   posts(c,u)        two meshes: the wood and the glass
import * as T from 'three'
import { TURN, over, shore, fence, GLASS, STEEL } from './juniper.js'
import { matter, HEAD } from './juniper-light.js'
import { open } from './juniper-ways.js'
const { sin, cos, abs, atan2, max } = Math
const bend = (c, s) => {
  const a = c.at(s - 9).a,
    b = c.at(s + 9).a
  return atan2(sin(b - a), cos(b - a))
}
export function turns(c) {
  const out = []
  let t = null
  for (let s = 0; s < c.len; s += 2) {
    const b = bend(c, s)
    if (abs(b) > 0.11) {
      if (t && t.side !== -Math.sign(b)) {
        out.push(t)
        t = null
      }
      t ??= { from: s, side: -Math.sign(b), sum: 0, w: 0 }
      t.sum += s * abs(b)
      t.w += abs(b)
      t.to = s
    } else if (t) {
      out.push(t)
      t = null
    }
  }
  if (t) out.push(t)
  return out.filter((t) => t.to - t.from > 10).map((t) => ({ ...t, s: t.sum / t.w }))
}
export const REFLECT = `
// How much of the driver's own headlamps comes straight back from glass beads or a reflector at p
float Retro(vec3 p){
  vec3 d=p-uBeam[0].xyz;d.x-=${TURN.toFixed(4)}*floor(d.x/${TURN.toFixed(4)}+.5);float l=length(d),k=dot(d.xz,normalize(uAim[0].xz+1e-5))/max(l,.1);
  return step(.01,uBeam[0].w)*smoothstep(.45,.93,k)*smoothstep(2.,9.,l)*exp(-l*.0095);
}
`
export function posts(c, u) {
  const at = [],
    put = (s, o, side) => {
      if (open(c, s, side)) return
      const p = c.at(s, o)
      at.push({
        x: p.x,
        y: c.ground(p.x, p.z) + 0.12,
        z: p.z,
        a: p.a,
        side,
        air: over(c, s, GLASS) || over(c, s, STEEL) || shore(p.x) < 2,
      })
    }
  for (const side of [-1, 1])
    for (let s = 4; s < c.len - 2;) {
      const b = max(abs(bend(c, s)), abs(bend(c, s + 10)))
      put(s, side * (fence(c, s, side) - 0.45), side)
      s += (b > 0.09 ? 7.5 : 18) * (fence(c, s, side) > 20 ? 2 : 1)
    }
  // Both sides of the island in front of the court
  if (c.road.fork)
    for (let s = c.road.island[0] + 3; s < c.road.island[1]; s += 9) {
      const g = c.road.gate(s)
      if (g && g[1] - g[0] > 3.6) {
        put(s, g[0] + 1.1, 1)
        put(s, g[1] - 1.1, -1)
      }
    }
  const pos = [],
    nor = [],
    ix = [],
    W = 0.055,
    H = 0.92
  for (const p of at) {
    if (p.air) continue
    const fx = sin(p.a),
      fz = -cos(p.a),
      rx = cos(p.a),
      rz = sin(p.a),
      P = (r, y, f) => [p.x + rx * r + fx * f, p.y + y, p.z + rz * r + fz * f]
    const quad = (a, b, c_, d, n) => {
      const i = pos.length / 3
      for (const v of [a, b, c_, d]) {
        pos.push(...v)
        nor.push(...n)
      }
      ix.push(i, i + 1, i + 2, i, i + 2, i + 3)
    }
    quad(P(-W, -0.2, -W), P(W, -0.2, -W), P(W, H, -W), P(-W, H, -W), [-fx, 0, -fz])
    quad(P(W, -0.2, W), P(-W, -0.2, W), P(-W, H, W), P(W, H, W), [fx, 0, fz])
    quad(P(W, -0.2, -W), P(W, -0.2, W), P(W, H, W), P(W, H, -W), [rx, 0, rz])
    quad(P(-W, -0.2, W), P(-W, -0.2, -W), P(-W, H, -W), P(-W, H, W), [-rx, 0, -rz])
    quad(P(-W, H, -W), P(W, H, -W), P(W, H, W), P(-W, H, W), [0, 1, 0])
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3))
  g.setIndex(ix)
  const wood = new T.Mesh(
    g,
    matter('posts', u, {
      head: REFLECT,
      options: { side: T.DoubleSide },
      body: `c=vec3(.62,.60,.54);glow+=vec3(.16,.16,.15)*Retro(vP)*night_;`,
    })
  )
  wood.name = 'posts'
  const e = new T.BufferGeometry()
  e.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      at.flatMap((p) => [p.x - sin(p.a) * 0.08, p.y + (p.air ? 0.8 : 0.74), p.z + cos(p.a) * 0.08]),
      3
    )
  )
  e.setAttribute(
    'tone',
    new T.Float32BufferAttribute(
      at.flatMap((p) => (p.side > 0 ? [0.95, 0.93, 0.84] : [1, 0.5, 0.1])),
      3
    )
  )
  const glass = new T.Points(
    e,
    new T.ShaderMaterial({
      name: 'reflectors',
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: u,
      vertexShader: `attribute vec3 tone;uniform float uTall;varying vec3 c;${HEAD}${REFLECT}
      void main(){vec3 p=position;float n=smoothstep(.15,.6,Night(p.x)),k=n*(.22+2.6*Retro(p));mat3 q;townRoll(p,q);vec4 m=viewMatrix*vec4(p,1.);float d=length(m.xyz);m.xyz*=1.-.5/max(d,1.);gl_Position=projectionMatrix*m;
        float px=.46*uTall*projectionMatrix[1][1]*.5/max(gl_Position.w,.1),least=uTall*.0082;gl_PointSize=clamp(px,least,uTall*.05);c=tone*k*mix(1.,Clear(d),.5)*mix(.45,1.,clamp(px/least,0.,1.));if(k<.004)gl_Position=vec4(2.,2.,2.,1.);}`,
      fragmentShader:
        'varying vec3 c;void main(){float r=length(gl_PointCoord*2.-1.),a=max(0.,1.-r);gl_FragColor=vec4(pow(c*(.55*a*a+1.6*smoothstep(.42,.22,r)),vec3(.4545)),1.);}',
    })
  )
  glass.name = 'reflectors'
  glass.renderOrder = 3
  return [wood, glass]
}
