// Juniper Heights, the round door in the end wall: what the wall, the lawn and the air have to know of it. Its model is `airlock` in tomorrow.js.
// Everything about its place stands here, so that the way through it (outside the hull) finds one door and not five numbers.
//   DOOR       x, y, z of its middle (metres, y above the street), r: how far the wall is cut out, ring: radius of the light
//   WASH       GLSL for painted ground and masonry: DoorWash(p), the warm light that comes out of it, day and night
//   glow(u)    the light in the air before it, one quad
//   iris(u)    its leaves, one mesh. uIris 0 shut .. 1 open
import * as T from 'three'
import { R, TURN, END } from './juniper.js'
import { HEAD, matter } from './juniper-light.js'
const f = (x, n = 4) => x.toFixed(n)
export const DOOR = { x: 0, y: 15.9, z: -END, r: 25.2, ring: 20.8 }
export const WASH = `
vec3 DoorWash(vec3 p){                                   // nothing beyond 95 m: most of the town never asks
  if(p.z>${f(DOOR.z + 95)})return vec3(0.);vec3 q=vec3(mod(p.x-${f(DOOR.x)}+${f(TURN / 2)},${f(TURN)})-${f(TURN / 2)},p.y-${f(DOOR.y)},p.z-(${f(DOOR.z)}));
  float out_=max(length(q.xy)-${f(DOOR.ring)},0.),d=sqrt(out_*out_+q.z*q.z*.5);return vec3(1.,.60,.25)*exp(-d*.075)*(.62+.45*smoothstep(.1,.7,Eve(p.x)))*smoothstep(95.,60.,q.z);}
`
export function glow(u) {
  const h = 66,
    g = new T.BufferGeometry(),
    y = DOOR.y - R
  g.setAttribute(
    'position',
    new T.Float32BufferAttribute([-h, y - h, 0, h, y - h, 0, -h, y + h, 0, h, y + h, 0], 3)
  )
  g.setIndex([0, 1, 2, 1, 3, 2])
  const m = new T.Mesh(
    g,
    new T.ShaderMaterial({
      name: 'doorglow',
      uniforms: u,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `varying vec2 vQ;varying float vFar;void main(){vQ=position.xy-vec2(0.,${f(y)});float b=cameraPosition.x/${f(R)},c=cos(b),s=sin(b);vec2 h=position.xy;      // one flat picture before the wall, wherever in the ring the eye is
      vec4 v=viewMatrix*vec4(cameraPosition.x+h.x*c+h.y*s,${f(R)}+h.y*c-h.x*s,${f(DOOR.z + 6.5)},1.);vFar=-v.z;gl_Position=projectionMatrix*v;}`,
      fragmentShader: `${HEAD}varying vec2 vQ;varying float vFar;void main(){float d=length(vQ),e=abs(d-${f(DOOR.ring)}),n=smoothstep(.1,.7,Eve(0.));
      float a=exp(-e*.20)*.34+exp(-e*.075)*.16;a*=smoothstep(64.,34.,d)*mix(.55,1.,smoothstep(0.,14.,d))*smoothstep(25.,120.,vFar);gl_FragColor=vec4(vec3(1.,.50,.17)*a*(.42+.75*n),1.);}`,
    })
  )
  m.frustumCulled = false
  m.userData.far = true
  m.renderOrder = 4
  m.name = 'doorglow'
  return m
}
// The leaves of the door: an iris of ten. Shut they leave a round window in the middle, open they have swung away behind the collar, and the way out is free.
// uIris 0..1 turns them, each about its own hinge on the rim. The race clock moves it (juniper-day.js), so it opens for everybody at once
const LEAVES = 10,
  RIM = 18.7,
  EYE = 8.4,
  BACK = 4.35,
  SWING = 1.72
export function iris(u) {
  const p = [],
    n = [],
    hub = [],
    at = [],
    ix = [],
    I = 6,
    J = 12,
    TAU = Math.PI * 2
  for (let l = 0; l < LEAVES; l++) {
    const turn = (l / LEAVES) * TAU,
      hx = Math.sin(turn) * RIM,
      hy = Math.cos(turn) * RIM
    for (const face of [0, 1]) {
      const b = p.length / 3
      for (let j = 0; j <= J; j++)
        for (let i = 0; i <= I; i++) {
          const k = j / J,
            r = EYE + (RIM + 0.5 - EYE) * k,
            a = turn + (((i / I) * 1.16 - 0.08) * TAU) / LEAVES + 0.62 * (1 - k),
            z = -BACK - 0.42 * (i / I) - (face ? 0.16 : 0) - 0.3 * Math.sin(k * Math.PI)
          p.push(DOOR.x + Math.sin(a) * r, DOOR.y + Math.cos(a) * r, DOOR.z + z)
          n.push(-Math.cos(a) * 0.28, Math.sin(a) * 0.28, face ? -1 : 1)
          hub.push(DOOR.x + hx, DOOR.y + hy)
          at.push(i / I, k, l)
          if (i < I && j < J) {
            const q = b + j * (I + 1) + i
            ix.push(q, q + 1, q + I + 1, q + 1, q + I + 2, q + I + 1)
          }
        }
    }
  }
  const g = new T.BufferGeometry(),
    set = (k, a, s) => g.setAttribute(k, new T.Float32BufferAttribute(a, s))
  set('position', p, 3)
  set('normal', n, 3)
  set('hub', hub, 2)
  set('leaf', at, 3)
  g.setIndex(ix)
  const m = new T.Mesh(
    g,
    matter('iris', u, {
      attrs: 'attribute vec2 hub;attribute vec3 leaf;uniform float uIris;',
      vary: 'varying vec3 vLeaf;',
      vert: `vLeaf=leaf;{float a=uIris*${f(SWING)},c=cos(a),s=sin(a);vec2 e=p.xy-hub;p.xy=hub+vec2(c*e.x-s*e.y,s*e.x+c*e.y);n.xy=vec2(c*n.x-s*n.y,s*n.x+c*n.y);}`,
      head: 'uniform sampler2D uGrain;',
      options: { side: T.DoubleSide },
      body: `
      float w=max(fwidth(vLeaf.y),.002),x=fwidth(vLeaf.x)+.002,k=vLeaf.y,g=texture2D(uGrain,vLeaf.xy*vec2(.5,1.1)+vLeaf.z*.37).a;
      c=mix(vec3(.46,.395,.285),vec3(.40,.335,.23),g);                                                   // cream enamel, a band of the yellow of the door, two lines of turquoise
      float in_=smoothstep(.33-w,.33+w,k)*smoothstep(.71+w,.71-w,k);c=mix(c,vec3(.62,.36,.055)*(.85+.3*g),in_);
      c=mix(c,vec3(.055,.21,.20),smoothstep(w,-w,min(abs(k-.33),abs(k-.71))-.013));
      float seam=min(vLeaf.x,1.-vLeaf.x);c*=1.-.45*smoothstep(.035+x,.0,seam);
      vec2 b=vec2((fract(k*11.)-.5)/11.*10.,(seam-.075)*11.);c*=1.-.4*smoothstep(.16+w*8.,.10,length(b));
      float lip=smoothstep(.045+w,.045-w,k);c=mix(c,vec3(.62,.63,.62),lip);wet=.25+.7*lip;                     // the bright edge round the window
      glow+=vec3(1.,.60,.24)*smoothstep(.72,1.,k)*(.22+.5*smoothstep(.1,.7,Eve(0.)))*c;`,
    })
  )
  m.name = 'iris'
  return m
}
