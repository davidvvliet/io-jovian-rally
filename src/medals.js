// Bronze, silver and gold on every course, in single races, cups and time trials alike. Above gold, for experts, iridium.
//   won(prefs,id)                 0 none, 1 bronze, 2 silver, 3 gold, 4 iridium. Kept in prefs.medals[id]
//   earn(prefs,id,time,rookie,kit)  stores a better medal and returns it, or 0. A race on Rookie gives silver at best, one with power-ups gold
//   medalCount(prefs), count(prefs,rank)   how many of the eight
//   medalRow(prefs,id)            the three target times, for course select
//   medalLine(prefs,id,time,got)  the medal and the next target, for the results
//   present(view,course,rank,first,time,sound)   the award: a shot like those in finale.js, with .card and .done
// The times come from lab/garage/medals.mjs, which drives every course with the real physics.
import * as T from 'three'
import { TIMES } from './medaltimes.js'
import { COURSES } from './course.js'
import { chart } from './juniper.js'
import { PI, clamp, makeCanvas } from './mesh.js'
import { format } from './ui.js'
export const RANKS = ['', 'Bronze', 'Silver', 'Gold', 'Iridium']
export const rankOf = (id, time) => {
  const t = TIMES[id] || []
  return time <= t[3] ? 4 : time <= t[2] ? 3 : time <= t[1] ? 2 : time <= t[0] ? 1 : 0
}
export const won = (prefs, id) => prefs.medals?.[id] || 0
export function earn(prefs, id, time, rookie, kit) {
  const r = Math.min(rankOf(id, time), rookie ? 2 : kit ? 3 : 4) // Rookie eases off by itself in the bends, so gold starts at Sport. A lucky vent must not decide about iridium
  if (r <= won(prefs, id)) return 0
  ;(prefs.medals ??= {})[id] = r
  return r
}
export const count = (prefs, r) => COURSES.filter((id) => won(prefs, id) >= r).length // medals of rank r or better
export const medalCount = (prefs) => count(prefs, 1)
export const coin = (r, todo) => '<i class="coin c' + r + (todo ? ' todo' : '') + '"></i>'
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
let styled
export function medalStyle() {
  if (styled) return
  styled = document.head.appendChild(document.createElement('style'))
  styled.textContent = `
.coin{--a:#4a5672;--b:#28324a;--d:#1a2236;display:inline-block;flex:none;width:2.5rem;height:2.5rem;border-radius:50%;background:radial-gradient(circle,var(--d) 0 43%,transparent 45%),conic-gradient(from 20deg,var(--a),var(--b),var(--a) 24%,var(--b) 46%,var(--a) 62%,var(--b) 81%,var(--a));position:relative;vertical-align:middle}
.coin:after{content:"";position:absolute;inset:27%;border-radius:50%;background:linear-gradient(140deg,var(--a),var(--b) 70%)}
.c1{--a:#f0b184;--b:#8a4a22;--d:#6b3414}.c2{--a:#fbfdff;--b:#7d8ba0;--d:#5d6a7e}.c3{--a:#fff2a8;--b:#d28a08;--d:#9a5f04}.c4{--a:#9db4d8;--b:#3b4560;--d:#2a3146;box-shadow:0 0 0 .16rem #7a4f8c,0 0 0 .26rem #b98549}
.coin.todo{opacity:.42;filter:saturate(.75)}
.c0:after{background:#27324b}
.medals{display:flex;justify-content:space-between;gap:.7rem;margin:.3rem 0 .5rem}
.medals span{display:flex;align-items:center;gap:.65rem;font:1.42rem Rally;color:#9fb0cc}
.medals .got{color:#fff}
.medalLine{display:flex;align-items:center;gap:1.1rem;margin:1.1rem 0 1.5rem;font:1.5rem Rally;letter-spacing:.03em;color:#dfe8f7}
.medalLine .coin{width:3.7rem;height:3.7rem}
.medalLine.reward{background:#ffbd2318;border-left:.35rem solid #ffbd23;padding:.8rem 1.2rem}.reward b{font-weight:400;color:#ffcf3a}
.medalLine em{font-style:normal;color:#9fb0cc;margin-left:auto}
.award .head,.award h1,.award h2{text-align:center;left:0;right:0}
.award h1{font-size:8.2rem;bottom:calc(7.5vh + 5.6rem);color:var(--m)}
.award .head{bottom:calc(7.5vh + 15rem);color:#fff}
.award h2{color:#fff;font-size:2.4rem}
@media(max-aspect-ratio:1.15){.award h1{font-size:7rem}}`
}
let by = 1
export const paced = (v) => {
  by = v || 1
} // the limits are kept in seconds of the simulation and shown in seconds of the clock
export function medalRow(prefs, id) {
  medalStyle()
  const have = won(prefs, id)
  if (!TIMES[id]) return '' // a course without measured times yet: no medals to show, nothing to crash
  // Iridium shows itself once you hold gold
  return (
    '<div class="medals">' +
    (have > 2 ? [2, 3, 4] : [1, 2, 3])
      .map(
        (r) =>
          '<span' +
          (r <= have ? ' class="got"' : '') +
          '>' +
          coin(r, r > have) +
          format(TIMES[id][r - 1] / by) +
          '</span>'
      )
      .join('') +
    '</div>'
  )
}
export function medalLine(prefs, id, time, got, rookie, kit) {
  medalStyle()
  const r = won(prefs, id),
    next = TIMES[id]?.[r]
  return (
    '<div class="medalLine">' +
    coin(r) +
    (got === 3
      ? 'New gold medal · works ghost unlocked'
      : got
        ? 'New ' + RANKS[r].toLowerCase() + ' medal'
        : r
          ? 'Medal held · ' + RANKS[r]
          : 'No medal yet') +
    (next
      ? '<em>' +
        RANKS[r + 1] +
        ' ' +
        (rookie && r > 1 ? 'from Sport up' : kit && r > 2 ? 'without power-ups' : format(next / by)) +
        '</em>'
      : '') +
    '</div>'
  )
}

// A struck medal: the course in relief on polished metal, lit by a studio of its own
const vert = `varying vec3 n,p;varying vec2 q;varying float face;
void main(){vec4 v=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;p=v.xyz;q=position.xy;face=step(.9,abs(normal.z))*sign(normal.z);gl_Position=projectionMatrix*v;}`
const frag = `uniform vec3 tint;uniform sampler2D relief;uniform float gain,sweep,blue;varying vec3 n,p;varying vec2 q;varying float face;
float h(vec2 u){return texture2D(relief,u).r;}
void main(){
  vec3 N=normalize(n),V=normalize(p);float cut=1.;
  if(face!=0.){
    vec2 u=q/1.76+.5;if(face<0.)u.x=1.-u.x;float e=.0042;
    vec2 g=vec2(h(u+vec2(e,0.))-h(u-vec2(e,0.)),h(u+vec2(0.,e))-h(u-vec2(0.,e)));
    if(face<0.)g.x=-g.x;
    vec3 X=normalize(dFdx(p)*dFdy(q.y)-dFdy(p)*dFdx(q.y)),Y=normalize(cross(N,X));
    X=normalize(X-N*dot(X,N));if(face*dot(X,vec3(1.,0.,0.))<0.)X=-X;Y=cross(N,X);
    float grain=sin(length(q)*300.)*.004;
    N=normalize(N-(X*g.x+Y*g.y)*1.35+N.yxz*0.+X*grain);
    cut=mix(.62,1.,smoothstep(.0,.5,h(u)));
  }
  vec3 R=reflect(V,N);
  float key=smoothstep(.24,.42,R.y)*smoothstep(.97,.72,R.y)*smoothstep(1.1,.2,abs(R.x+.2));
  float strip=smoothstep(.09,.02,abs(R.x-.62))*smoothstep(-.6,.1,R.y)+.7*smoothstep(.07,.01,abs(R.x+.75));
  float sky=.17+.4*smoothstep(-.5,.9,R.y),low=.3*smoothstep(-.35,-.75,R.y);
  float front=smoothstep(.2,1.,R.z)*(.62+1.1*dot(R.xy,vec2(-.45,.75)))+.35*smoothstep(.16,.0,abs(R.x+R.y*.5-sweep))*step(0.,R.z);
  float edge=pow(1.-abs(dot(N,V)),4.);
  // Iridium: dark steel that has been through the fire. Blue and violet run in from the rim, with a thread of straw at the very edge, as on a used exhaust
  float hot=clamp((length(q)-.58)*1.72+.22*(1.-abs(dot(N,V)))+.12*R.x,0.,1.);
  vec3 burnt=mix(mix(tint,vec3(.20,.34,.66),smoothstep(.0,.35,hot)),mix(vec3(.54,.31,.68),vec3(.80,.52,.24),smoothstep(.62,1.,hot)),smoothstep(.35,.68,hot));
  vec3 M=mix(tint,burnt,blue*.85);
  vec3 c=M*(sky+low+front)*cut+mix(M,vec3(1.),.35)*(1.45*key+1.1*strip)+edge*.5*mix(M,vec3(1.),.5);
  gl_FragColor=vec4(c*gain,1.);
}`
const METAL = [0, [0.8, 0.33, 0.13], [0.68, 0.74, 0.82], [1, 0.62, 0.1], [0.4, 0.46, 0.55]],
  INK = ['', '#ffb98c', '#eef4fb', '#ffd23a', '#a9e4ff']
function relief(course, rank) {
  const S = 512,
    g = makeCanvas(S, S),
    pts = course.turn ? course.nodes.map(chart) : course.nodes,
    xs = pts.map((n) => n.x),
    zs = pts.map((n) => n.z)
  const a = Math.min(...xs),
    b = Math.max(...xs),
    c = Math.min(...zs),
    d = Math.max(...zs),
    k = (S * 0.5) / Math.max(b - a, d - c)
  g.fillStyle = '#000'
  g.fillRect(0, 0, S, S)
  g.strokeStyle = '#fff'
  g.fillStyle = '#fff'
  g.lineJoin = 'round'
  // The track as a cast ribbon with a groove down the middle, turned so its long side lies level, and a notch at the line
  const X = (a + b) / 2,
    Z = (c + d) / 2
  let turn = 0,
    wide = 0
  for (let t = 0; t < PI; t += PI / 36) {
    const u = pts.map((n) => (n.x - X) * Math.cos(t) + (n.z - Z) * Math.sin(t)),
      v = pts.map((n) => (n.z - Z) * Math.cos(t) - (n.x - X) * Math.sin(t)),
      W = Math.max(...u) - Math.min(...u),
      H = Math.max(...v) - Math.min(...v)
    if (W / H > wide) {
      wide = W / H
      turn = t
    }
  }
  const put = (n) => [
      (n.x - X) * Math.cos(turn) + (n.z - Z) * Math.sin(turn),
      (n.z - Z) * Math.cos(turn) - (n.x - X) * Math.sin(turn),
    ],
    P = pts.map(put),
    us = P.map((p) => p[0]),
    vs = P.map((p) => p[1])
  const mx = (Math.max(...us) + Math.min(...us)) / 2,
    my = (Math.max(...vs) + Math.min(...vs)) / 2,
    far = Math.max(...P.map((p) => Math.hypot(p[0] - mx, p[1] - my))),
    z = (S * 0.355) / far
  const line = (path, w, ink, shut) => {
    g.beginPath()
    path
      .map(put)
      .forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](S / 2 + (p[0] - mx) * z, S / 2 - 8 + (p[1] - my) * z))
    if (shut) g.closePath()
    g.strokeStyle = ink
    g.lineWidth = w
    g.stroke()
  }
  if (course.road.path) line(course.road.path, 13, '#bbb')
  line(pts, 25, '#fff', 1)
  line(pts, 9, '#777', 1)
  {
    const [p, q] = [put(pts[0]), put(pts[1])],
      l = Math.hypot(q[0] - p[0], q[1] - p[1]),
      n = [-(q[1] - p[1]) / l, (q[0] - p[0]) / l],
      x = S / 2 + (p[0] - mx) * z,
      y = S / 2 - 8 + (p[1] - my) * z
    g.strokeStyle = '#fff'
    g.lineWidth = 8
    g.beginPath()
    g.moveTo(x - n[0] * 23, y - n[1] * 23)
    g.lineTo(x + n[0] * 23, y + n[1] * 23)
    g.stroke()
  }
  g.strokeStyle = '#fff'
  g.lineWidth = 5
  g.beginPath()
  g.arc(S / 2, S / 2, S * 0.47, 0, 7)
  g.stroke()
  for (let i = 0; i < rank; i++) {
    // one stud per rank, on the lower rim
    g.beginPath()
    g.arc(S / 2 + (i - (rank - 1) / 2) * 36, S * 0.872, 10, 0, 7)
    g.fill()
  }
  const soft = makeCanvas(S, S)
  soft.filter = 'blur(2.2px)'
  soft.drawImage(g.canvas, 0, 0)
  const t = new T.CanvasTexture(soft.canvas)
  t.anisotropy = 4
  return t
}
export function present(view, course, rank, first, time, sound) {
  medalStyle()
  const under = view.shot,
    still = calm(),
    hold = first ? 4.6 : 2.9,
    all = new T.Group(),
    made = []
  const layer = (geo, mat, order) => {
    const m = new T.Mesh(geo, mat)
    made.push(geo, mat)
    mat.transparent = true
    mat.depthTest = mat.depthWrite = false
    m.renderOrder = order
    m.frustumCulled = false
    return m
  }
  // Darken what lies behind, so the metal is the only bright thing
  const g = makeCanvas(128, 128),
    fade = g.createRadialGradient(64, 64, 6, 64, 64, 64)
  fade.addColorStop(0, '#04081ae8')
  fade.addColorStop(0.55, '#04081ab0')
  fade.addColorStop(1, '#04081a90')
  g.fillStyle = fade
  g.fillRect(0, 0, 128, 128)
  const dim = new T.CanvasTexture(g.canvas),
    shade = layer(new T.PlaneGeometry(14, 9), new T.MeshBasicMaterial({ map: dim, fog: false }), 900)
  shade.position.z = -0.8
  const flare = makeCanvas(128, 128),
    ray = flare.createRadialGradient(64, 64, 0, 64, 64, 64)
  ray.addColorStop(0, '#ffffff')
  ray.addColorStop(0.3, '#ffffff66')
  ray.addColorStop(1, '#ffffff00')
  flare.fillStyle = ray
  flare.fillRect(0, 0, 128, 128)
  const glowMap = new T.CanvasTexture(flare.canvas),
    halo = layer(
      new T.PlaneGeometry(1, 1),
      new T.MeshBasicMaterial({ map: glowMap, color: INK[rank], blending: T.AdditiveBlending, fog: false }),
      901
    )
  halo.position.z = -0.5
  const map = relief(course, rank),
    mat = new T.ShaderMaterial({
      uniforms: {
        tint: { value: new T.Vector3(...METAL[rank]) },
        relief: { value: map },
        gain: { value: 1 },
        sweep: { value: 9 },
        blue: { value: rank === 4 ? 1 : 0 },
      },
      vertexShader: vert,
      fragmentShader: frag,
    })
  // Profile of the coin, spun around z: a raised rim with a rounded shoulder on both sides
  const w = 0.075,
    P = [
      [0, w - 0.022],
      [0.86, w - 0.022],
      [0.885, w],
      [0.965, w],
      [0.992, w - 0.02],
      [1, w - 0.05],
      [1, -w + 0.05],
      [0.992, -w + 0.02],
      [0.965, -w],
      [0.885, -w],
      [0.86, -w + 0.022],
      [0, -w + 0.022],
    ]
  const body = new T.LatheGeometry(P.map(([r, y]) => new T.Vector2(r, y)).reverse(), 96).toNonIndexed()
  body.computeVertexNormals()
  body.rotateX(PI / 2)
  const medal = layer(body, mat, 904)
  const loop = layer(new T.TorusGeometry(0.13, 0.035, 8, 24), mat, 903)
  loop.position.y = 1.08
  // Two ribbons rise from the ring, in white and the colour of the metal
  const strips = []
  const band = (s, x0, x1, c) => {
    const q = (x, y) => [x * 1 + s * y * 0.24, 1.16 + y, -0.02]
    strips.push([q(x0, 0), q(x1, 0), q(x1, 6), q(x0, 6), c])
  }
  for (const s of [-1, 1])
    for (const [a, b, c] of [
      [-0.24, -0.12, 0x14203c],
      [-0.12, -0.05, 0xffffff],
      [-0.05, 0.05, INK[rank]],
      [0.05, 0.12, 0xffffff],
      [0.12, 0.24, 0x14203c],
    ])
      band(s, a, b, new T.Color(c).multiplyScalar(s < 0 ? 0.6 : 0.92))
  const rp = [],
    rc = []
  for (const [a, b, c, d, k] of strips)
    for (const v of [a, b, c, a, c, d]) {
      rp.push(...v)
      rc.push(k.r, k.g, k.b)
    }
  const rg = new T.BufferGeometry()
  rg.setAttribute('position', new T.Float32BufferAttribute(rp, 3))
  rg.setAttribute('color', new T.Float32BufferAttribute(rc, 3))
  const ribbon = layer(
    rg,
    new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, fog: false }),
    902
  )
  const hang = new T.Group(),
    swivel = new T.Group()
  swivel.add(medal, loop)
  hang.add(ribbon, swivel)
  all.add(shade, halo, hang)
  view.scene.add(all)
  let rung = false
  const gone = () => {
    view.scene.remove(all)
    for (const m of [...made, map, dim, glowMap]) m.dispose()
  }
  return {
    age: 0,
    done: false,
    card:
      '<div class="finale award" style="--m:' +
      INK[rank] +
      '"><div class="head">' +
      (first ? 'Your first medal' : course.data.track + ' • ' + course.data.name) +
      '</div><h1>' +
      RANKS[rank] +
      '</h1><h2>' +
      format(time) +
      '</h2><p>Any key to continue</p></div>',
    skip() {
      if (this.age > 0.6) this.over = true
    },
    // Hands the camera back to the finish it interrupted
    dispose() {
      if (!this.gone) {
        this.gone = true
        gone()
        under?.dispose?.()
      }
    },
    end() {
      this.gone = true
      gone()
      view.shot = under
    },
    update(dt) {
      this.age += dt
      under?.update(dt)
      if (!rung && (still || this.age > 0.36)) {
        rung = true
        sound(first || rank === 4 ? 'cup' : rank === 3 ? 'win' : 'ring')
      }
      if (!this.done && (this.over || this.age > hold)) this.done = true
    },
    aim(cam, w, h, t) {
      under?.aim(cam, w, h, t)
      cam.clearViewOffset()
      cam.updateProjectionMatrix()
      cam.updateMatrixWorld()
      const a = still ? 9 : this.age,
        D = 6,
        H = 2 * D * Math.tan((cam.fov * PI) / 360),
        size = H * Math.min(0.235, (0.3 * w) / h)
      const fall = a < 0.36 ? 1 - (a / 0.36) ** 2 : 0,
        s = Math.max(0, a - 0.36),
        bob = still ? 0 : Math.exp(-3.4 * s) * Math.sin(17 * s) * 0.32
      all.position.copy(cam.position)
      all.quaternion.copy(cam.quaternion)
      all.translateZ(-D)
      all.scale.setScalar(size)
      shade.scale.setScalar((H / size / 6.5) * Math.max(1, w / h / 1.6))
      shade.material.opacity = clamp(a * 4)
      const lift = 0.42
      hang.position.y = lift + fall * 4.2 - bob
      hang.rotation.z = still ? 0 : 0.12 * Math.exp(-1.5 * s) * Math.sin(5.2 * s)
      swivel.rotation.y = still
        ? -0.2
        : 15 * Math.exp(-1.75 * s) + 0.34 * Math.sin(1.5 * a) * clamp(s - 1) - 0.12
      const hit = s > 0 && !still ? Math.exp(-4.2 * s) : 0
      halo.position.y = lift
      halo.scale.setScalar(3.4 + 3 * hit + 0.12 * Math.sin(t * 2))
      halo.material.opacity = s > 0 || still ? 0.16 + 0.8 * hit : 0
      mat.uniforms.gain.value = 1 + 0.9 * hit
      mat.uniforms.sweep.value = still ? 9 : -1.6 + 1.5 * ((s + 0.2) % 2.4)
    },
  }
}
