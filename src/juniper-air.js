// Juniper Heights, what hangs in the air: long thin clouds along the axis, shafts of sun from the windows.
// Both stand still in the hull, near its middle where the flat plan is no use: positions here are X, Y from the axis and z along it.
import * as T from 'three'
import { R, TURN, END } from './juniper.js'
import { HEAD } from './juniper-light.js'
import { dice } from './juniper-plan.js'
const { sin, cos, PI } = Math,
  TAU = PI * 2,
  f = (x, n = 4) => x.toFixed(n)
const HULL = `vec3 inHull(vec3 h){float b=cameraPosition.x/${f(R)},c=cos(b),s=sin(b);return vec3(cameraPosition.x+h.x*c+h.y*s,${f(R)}+h.y*c-h.x*s,h.z);}
`
const mesh = (g, m, name, order) => {
  const o = new T.Mesh(g, m)
  o.frustumCulled = false
  o.userData.far = true
  o.name = name
  o.renderOrder = order
  return o
}
export function clouds(u) {
  const p = [],
    q = [],
    ix = [],
    r = dice(77)
  // Each a long gutter round the axis, seen from below: cross section a flat arc
  for (let k = 0; k < 7; k++) {
    const a0 = (k / 7) * TAU + r(),
      rad = 16 + r() * 26,
      z0 = -150 + r() * 230,
      l = 110 + r() * 130,
      w = 0.35 + r() * 0.3,
      b = p.length / 3,
      N = 12,
      M = 5
    for (let i = 0; i <= N; i++)
      for (let j = 0; j <= M; j++) {
        const v = (j / M) * 2 - 1,
          s = i / N,
          a = a0 + v * w + 0.35 * (s - 0.5),
          e = rad + 5 * v * v
        p.push(e * sin(a), -e * cos(a), z0 + l * s)
        q.push(s * 2 - 1, v, k + r() * 0.001, l)
        if (i < N && j < M) {
          const o = b + i * (M + 1) + j
          ix.push(o, o + 1, o + M + 1, o + 1, o + M + 2, o + M + 1)
        }
      }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  g.setAttribute('at', new T.Float32BufferAttribute(q, 4))
  g.setIndex(ix)
  return mesh(
    g,
    new T.ShaderMaterial({
      name: 'clouds',
      uniforms: u,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      vertexShader: `attribute vec4 at;varying vec4 vAt;varying vec3 vH;${HULL}void main(){vAt=at;vH=position;gl_Position=projectionMatrix*viewMatrix*vec4(inHull(position),1.);}`,
      fragmentShader: `${HEAD}uniform sampler2D uGrain;varying vec4 vAt;varying vec3 vH;void main(){
      vec2 q=vec2(vAt.x*vAt.w*.5,vAt.y*13.);float a=texture2D(uGrain,q*vec2(.0021,.0105)+vAt.z*.37).a,b=texture2D(uGrain,q*vec2(.0095,.031)+vAt.z*.71).a;
      float body=(1.-vAt.x*vAt.x)*(1.-vAt.y*vAt.y),d=smoothstep(.30-.16*uDusk.y,.95-.34*uDusk.y,a*.62+b*.38+body*.42-.12)*smoothstep(0.,.35,body);
      float n=uDusk.w,low=uDusk.z;vec3 c=mix(vec3(.74,.77,.80),vec3(.95,.56,.34),low)*(.80+.35*b);c=mix(c,vec3(.085,.105,.135)*(.55+.9*b),min(uDusk.y*1.4,1.));c=mix(c,vec3(.022,.027,.045)+uJoveTone*.20,n);
      gl_FragColor=vec4(townTone(c),d*mix(.62+.36*uDusk.y,.40,n));}`,
    }),
    'clouds',
    2
  )
}
// Sunbeams. A ribbon for each, always turned to the eye round its own length
export function shafts(u) {
  const p = [],
    o = [],
    e = [],
    ix = [],
    r = dice(31)
  for (let k = 0; k < 3; k++)
    for (let j = 0; j < 6; j++) {
      const mid = (k * TAU) / 3,
        A = mid - PI / 3 + (r() - 0.5) * 0.42,
        B = mid - 0.3 + j * 0.115 + (r() - 0.5) * 0.1,
        z = -190 + j * 66 + (r() - 0.5) * 60,
        a = [(R + 4) * sin(A), -(R + 4) * cos(A), z + 34],
        b = [(R - 2) * sin(B), -(R - 2) * cos(B), z - 6],
        w = [8 + r() * 7, 15 + r() * 13],
        n = p.length / 3
      for (const [s, v] of [
        [0, -1],
        [0, 1],
        [1, -1],
        [1, 1],
      ]) {
        const h = s ? b : a,
          g = s ? a : b
        p.push(...h)
        o.push(g[0] - h[0], g[1] - h[1], g[2] - h[2])
        e.push(s, v, w[s], r() * 0.5 + 0.5)
      }
      ix.push(n, n + 1, n + 2, n + 1, n + 3, n + 2)
    }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  g.setAttribute('other', new T.Float32BufferAttribute(o, 3))
  g.setAttribute('at', new T.Float32BufferAttribute(e, 4))
  g.setIndex(ix)
  return mesh(
    g,
    new T.ShaderMaterial({
      name: 'shafts',
      uniforms: u,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      blending: T.AdditiveBlending,
      vertexShader: `attribute vec3 other;attribute vec4 at;varying vec4 vAt;varying float vFar;${HULL}void main(){
      vec3 h=inHull(position),d=inHull(position+other)-h;if(at.x>.5)d=-d;vec3 s=normalize(cross(d,h-cameraPosition));h+=s*at.y*at.z;vAt=vec4(at.xy,at.w,0.);vec4 v=viewMatrix*vec4(h,1.);vFar=-v.z;gl_Position=projectionMatrix*v;}`,
      fragmentShader: `${HEAD}uniform sampler2D uGrain;varying vec4 vAt;varying float vFar;void main(){
      float side=1.-vAt.y*vAt.y,dust=texture2D(uGrain,vec2(vAt.y*.05+vAt.z,vAt.x*.32+vAt.z*3.)).a;
      float a=side*side*smoothstep(0.,.12,vAt.x)*smoothstep(1.,.55,vAt.x)*smoothstep(12.,90.,vFar)*(.55+.9*dust)*vAt.z;
      gl_FragColor=vec4(pow(max(key*vec3(.33,.31,.27)*a*.038*(1.-uDusk.w),0.),vec3(.62)),1.);}`,
    }),
    'shafts',
    4
  )
}
