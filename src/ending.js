// The end of the game: a parade through Juniper Heights at night, up through the fireworks, out of the great window, and the whole
// station before Jupiter with the player's own numbers. One view.shot over two scenes; lengths in bars of its music.
import * as T from 'three'
import { Course, moons } from './course.js'
import { makeKart } from './kart.js'
import { buildTrack } from './road.js'
import { KARTS, player, kartOf } from './karts.js'
import { liveries, mix, worn } from './liveries.js'
import { clamp, lerp, random } from './mesh.js'
import { Voyage, calm } from './voyage.js'
import { R, roll } from './juniper.js'
import { medalCount } from './medals.js'
import { warm } from './wonders.js'
import { prize } from './finale.js'

const { sin, cos, PI, hypot, exp, min, max } = Math,
  V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
const ease = (x, a = 0, b = 1) => {
  x = clamp((x - a) / (b - a))
  return x * x * (3 - 2 * x)
}
export const BAR = 240 / 84 // seconds a bar: 84 beats a minute, four to the bar
const PACE = 8.5,
  GAP = 9.5 // the parade: metres a second, metres from kart to kart

// ---- Fireworks. Nothing here has weight but what the spin gives it: a star flies straight, the air turns with the town and slows it
// down. Seen from the town that is z'' = W^2 z - (K+2iW) z' in the cross-section, solved exactly below, so the card needs one clock only.
// On the axis a burst stays a perfect ball; near the ground it is carried out and against the turn.
const K = 1.35,
  W = 0.21 // drag per second; turn of the town, a good deal quicker than the real one
const [L1, L2] = (() => {
  const a = Math.sqrt(hypot(K * K, 4 * K * W)),
    b = Math.atan2(4 * K * W, K * K) / 2,
    x = a * cos(b),
    y = a * sin(b)
  return [
    [(-K + x) / 2, (-2 * W + y) / 2],
    [(-K - x) / 2, (-2 * W - y) / 2],
  ]
})()
const c2 = ([x, y]) => `vec2(${x.toFixed(6)},${y.toFixed(6)})`,
  over = (([x, y]) => {
    const d = x * x + y * y
    return [x / d, -y / d]
  })([L2[0] - L1[0], L2[1] - L1[1]])
const TONES = [
    [1, 0.66, 0.24],
    [1, 0.94, 0.84],
    [0.34, 1, 0.7],
    [1, 0.17, 0.07],
  ],
  LIFT = 1.9
const SKY = {
  vertexShader: `attribute vec4 from,go;attribute vec3 tone;attribute vec2 end;uniform float time;uniform vec2 px;varying vec3 c;varying vec3 q;
  vec2 mul(vec2 a,vec2 b){return vec2(a.x*b.x-a.y*b.y,a.x*b.y+a.y*b.x);}
  vec2 grow(vec2 l,float t){return exp(l.x*t)*vec2(cos(l.y*t),sin(l.y*t));}
  // from: angle round from straight down at x 0, metres from the axis, z, second it opens. Back to where the camera sees it
  vec3 path(float t){
    if(t<0.){float u=1.+t/${LIFT.toFixed(1)},r=mix(178.,from.y,1.-(1.-u)*(1.-u)),a=from.x+.07*(1.-u)-cameraPosition.x/${R.toFixed(1)};return vec3(cameraPosition.x+r*sin(a),${R.toFixed(1)}-r*cos(a),from.z);}
    vec2 z=from.y*vec2(sin(from.x),-cos(from.x)),B=mul(go.xy-mul(${c2(L1)},z),${c2(over)});z=mul(z-B,grow(${c2(L1)},t))+mul(B,grow(${c2(L2)},t));
    float a=-cameraPosition.x/${R.toFixed(1)};z=mul(z,vec2(cos(a),sin(a)));return vec3(cameraPosition.x+z.x,${R.toFixed(1)}+z.y,from.z+go.z*(1.-exp(-${K}*t))/${K});}
  vec4 eye(vec3 p){return projectionMatrix*viewMatrix*vec4(p,1.);}
  void main(){
    float t=time-from.w,life=abs(go.w),shell=step(life,0.),puff=step(go.w,-.001),on=mix(step(0.,t)*step(t,life),step(-${LIFT.toFixed(1)},t)*step(t,0.),shell),k=clamp(t/max(life,.01),0.,1.);
    c=vec3(0.);q=vec3(0.);gl_Position=vec4(2.,2.,2.,1.);if(on<.5)return;
    if(puff>.5){ // the flash and the smoke it leaves
      float a=from.x-cameraPosition.x/${R.toFixed(1)},r=go.x*(.35+.65*(1.-exp(-2.*t)));vec4 A=eye(vec3(cameraPosition.x+from.y*sin(a),${R.toFixed(1)}-from.y*cos(a),from.z));if(A.w<.2)return;
      A.xy+=vec2(end.x*2.-1.,end.y)*r*vec2(projectionMatrix[0][0],projectionMatrix[1][1]);c=tone*(1.1*exp(-t*4.)+.16*(1.-k)*(1.-k));q=vec3(end.x*2.-1.,end.y,1.);gl_Position=A;return;}
    // The trail: every place the star has been, all but the first sixth of the way, so it bends with the flight and hangs in the air
    float cap=step(1.01,end.x),e=min(end.x,1.),long_=mix(t*.85,.16,shell),at=t-long_*(1.-e),lo=shell>.5?-${LIFT.toFixed(1)}:0.,dt=max(long_*.08,.012);
    vec4 A=eye(path(max(at+dt*.5,lo))),Z=eye(path(max(at-dt*.5,lo)));if(A.w<.2||Z.w<.2)return;
    vec2 d=(A.xy/A.w-Z.xy/Z.w)*px;float l=length(d);d=l>.0001?d/l:vec2(0.,1.);
    float wide=clamp(px.y*.46*projectionMatrix[1][1]/A.w,1.3,px.y*.02)*(.42+.58*e)*(1.+1.2*exp(-max(t,0.)*7.));vec4 p=mix(Z,A,.5);
    p.xy+=(vec2(-d.y,d.x)*end.y+d*cap)*wide/px*p.w;gl_Position=p;
    float flick=mix(1.,.45+.55*sin(time*43.+go.x*91.+go.z*57.),smoothstep(.55,.9,k)),ember=.6+.4*sin(time*31.+e*37.+go.y*71.);
    vec3 head=mix(tone,vec3(1.,.95,.85),exp(-max(t,0.)*5.))*2.7*flick*(1.-k*k*k),tail=mix(tone,vec3(1.,.50,.14),.5)*ember*(1.-k*k)*(.85-.35*k);
    c=mix(mix(tail*smoothstep(0.,.3,e)*(.4+.6*e),head,smoothstep(.72,1.,e)),tone*.9*(.12+.88*e*e),shell);q=vec3(cap,end.y,0.);}`,
  fragmentShader:
    'varying vec3 c,q;void main(){float r=dot(q.xy,q.xy);gl_FragColor=vec4(c*(q.z>.5?max(0.,exp(-3.4*r)-.034):max(0.,exp(-3.2*r)-.04)),1.);}',
}
// [second it opens, degrees round from straight down, metres from the axis, z, colour, radius it reaches, stars]
function fireworks(scene, list) {
  const from = [],
    go = [],
    tone = [],
    r = random(41),
    g = new T.InstancedBufferGeometry()
  for (const [at, deg, d, z, k, size, n] of list) {
    const c = TONES[k],
      a = (deg * PI) / 180,
      add = (v, w, t) => {
        from.push(a, d, z, at)
        go.push(...v, w)
        tone.push(...t)
      }
    add([0, 0, 0], 0, [1, 0.72, 0.42])
    add([size * 1.4, 0, 0], -5, c)
    for (let i = 0; i < n; i++) {
      const u = 1 - (2 * (i + 0.5)) / n,
        b = i * 2.39996,
        q = Math.sqrt(1 - u * u),
        v = size * K * (0.93 + 0.12 * r()),
        core = i % 5 === 0,
        m = core ? 0.46 : 1,
        C = core ? TONES[[3, 0, 1, 0][k]] : c
      add([q * cos(b) * v * m, u * v * m, q * sin(b) * v * m], (k ? 3.6 : 4.8) + 1.4 * r(), C)
    }
  }
  const M = 8,
    end = [],
    ix = []
  for (let i = 0; i <= M; i++) {
    const e = i < M ? i / (M - 1) : 2
    end.push(e, -1, e, 1)
    if (i < M) ix.push(2 * i, 2 * i + 2, 2 * i + 1, 2 * i + 1, 2 * i + 2, 2 * i + 3)
  }
  g.setAttribute('end', new T.Float32BufferAttribute(end, 2))
  g.setIndex(ix)
  g.setAttribute('position', new T.Float32BufferAttribute(new Float32Array((end.length / 2) * 3), 3))
  for (const [k, a, n] of [
    ['from', from, 4],
    ['go', go, 4],
    ['tone', tone, 3],
  ])
    g.setAttribute(k, new T.InstancedBufferAttribute(new Float32Array(a), n))
  const m = new T.Mesh(
    g,
    new T.ShaderMaterial({
      ...SKY,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      blending: T.AdditiveBlending,
      uniforms: { time: { value: -9 }, px: { value: new T.Vector2(1280, 720) } },
    })
  )
  m.frustumCulled = false
  m.renderOrder = 20
  m.userData.far = true
  m.name = 'fireworks'
  scene.add(m)
  return m.material.uniforms
}

// ---- The shots. bars: length. at(k,t,cam): k runs 0 to 1 through the shot, t seconds since it began. lead(t): where the first kart is
const o = [0, 0, 0]
const toward = (cam, x, y, z, tip = 0) => {
  roll(x, y, z, cam.position.x, o)
  cam.up.set(sin(tip), cos(tip), 0)
  cam.lookAt(o[0], o[1], o[2])
}
const beside = (c, s, side, y, out) => {
  const p = c.at(s, side)
  return out.set(p.x, p.y + y, p.z)
}
const p = V(),
  q = V()
const SHOTS = [
  {
    name: 'Main Street',
    bars: 3,
    start: -24,
    at(k, t, cam, c) {
      cam.position.set(2.2, lerp(3.0, 4.4, k), 92)
      cam.fov = 66
      toward(cam, 0, lerp(34, 46, ease(k)), 0)
    },
  },
  {
    name: 'The six',
    bars: 2,
    start: -10,
    at(k, t, cam, c, lead) {
      const s = lead + lerp(11, 8.2, k)
      beside(c, s, lerp(-3.4, -2.2, k), 1.35, p)
      cam.position.copy(p)
      cam.fov = 40
      beside(c, lead - 7, 0.6, 1.7, q)
      toward(cam, q.x, q.y, q.z)
    },
  },
  {
    name: 'Porches',
    bars: 2,
    start: 566,
    at(k, t, cam, c, lead) {
      beside(c, lead + lerp(3.6, 0.6, k), 4.4, 0.72, p)
      cam.position.copy(p)
      cam.fov = 46
      beside(c, lead + lerp(0.9, 0.2, k), 0, 1.12, q)
      toward(cam, q.x, q.y, q.z)
    },
  },
  {
    name: 'The bend',
    bars: 2,
    start: 548,
    at(k, t, cam, c, lead) {
      const u = ease(k, 0, 0.9)
      beside(c, lerp(628, 616, u), lerp(-2, -5.2, u), lerp(15, 0.95, u), p)
      cam.position.copy(p)
      cam.fov = lerp(50, 40, u)
      beside(c, lead - lerp(20, 9, u), 0, 0.9, q)
      toward(cam, q.x, q.y, q.z)
    },
  },
  {
    name: 'Fireworks',
    bars: 3,
    start: 62,
    still: true,
    at(k, t, cam, c, lead) {
      const w = ease(k, 0.02, 0.6)
      cam.position.set(0.6, lerp(1.5, 2.3, k) + c.ground(0, 34), lerp(31, 34.5, k))
      cam.fov = lerp(50, 70, w)
      toward(cam, 0, lerp(8, 64, w), -60)
    },
  },
  {
    name: 'Up',
    bars: 4,
    start: 62,
    still: true,
    at(k, t, cam, c) {
      const up = ease(k, 0, 0.62),
        on = ease(k, 0.18, 1.12) / ease(1, 0.18, 1.12)
      cam.position.set(47 * ease(k, 0.1, 0.8), lerp(6, 150, up), lerp(64, -236, on ** 1.35))
      cam.fov = lerp(72, 64, k)
      const far = lerp(-60, -330, k)
      toward(cam, cam.position.x, lerp(120, 166, ease(k, 0, 0.7)), far, 0.35 * ease(k, 0.1, 0.9))
    },
  },
  {
    name: 'Outside',
    bars: 1,
    out: true,
    at(k, t, cam) {
      cam.fov = 52
    },
  },
  {
    name: 'Numbers',
    bars: 7,
    out: true,
    at(k, t, cam) {
      cam.fov = 34
    },
  },
  {
    name: 'Io',
    bars: 2,
    out: true,
    at(k, t, cam) {
      cam.fov = 34
    },
  },
]
{
  let a = 0
  for (const s of SHOTS) {
    s.from = a * BAR
    s.long = s.bars * BAR
    a += s.bars
  }
}
const total = SHOTS.at(-1).from + SHOTS.at(-1).long,
  HOUR = 1
// On the beat, counted from the moment the six stop, 90 to 120 m across. The last five open over each other where the camera flies through them
const show = () =>
  [
    [1, 34, 92, -138, 0, 48],
    [4.5, 322, 72, -84, 2, 50],
    [8, 48, 70, -78, 3, 52],
    [11.3, 338, 58, -74, 1, 54],
    [14.3, 64, 62, -96, 0, 58],
    [17.3, 196, 38, -128, 2, 56],
    [19.6, 300, 60, -158, 3, 54],
    [21.2, 66, 56, -166, 1, 56],
    [22.2, 24, 16, -172, 0, 60],
    [23, 190, 58, -170, 2, 56],
    [23.8, 128, 60, -174, 0, 58],
    [24.5, 268, 44, -168, 3, 54],
  ].map(([b, ...x]) => [SHOTS[4].from + (b * BAR) / 4, ...x, 380])

const km = (m) => (m < 10000 ? Math.round(m).toLocaleString('en') + ' m' : (m / 1000).toFixed(1) + ' km')
const span = (s) => {
  const m = Math.round(s / 60),
    h = Math.floor(m / 60)
  return h ? h + ' h ' + (m % 60) + ' min' : m + ' min'
}
export function numbers(prefs) {
  const t = prefs.tally ?? { races: 0, wins: 0, drift: 0, time: 0, karts: [] },
    k = t.karts.indexOf(max(...t.karts, 0))
  return [
    [t.races, 'Races'],
    [t.wins, 'Wins'],
    [medalCount(prefs) + ' / ' + moons.length, 'Medals'],
    [km(t.drift), 'Sideways'],
    [KARTS[k < 0 ? player() : k].name, 'Kart of choice'],
    [span(t.time), 'On the road'],
  ]
}

// ---- What is heard besides the music: the street, the shells, and each report again from the far side of the town
function noise(A) {
  if (!A?.ctx) return null
  const bus = A.mix.fx,
    loops = [A.loop('motor', bus, 0.62), A.loop('grit', bus, 0.55), A.loop('air', bus, 0.5)],
    bang = (t, k, low) => {
      A.play(bus, 'tom', t, 0.42 * low, 0.55 * k, 0.34, 0.25)
      A.play(bus, 'rumble', t + 0.02, 1.1 * low, 0.34 * k, 0.9, 0.5, 0.01, 0.5)
      if (low > 0.8) A.play(bus, 'grit', t + 0.05, 2.2, 0.07 * k, 0.5, 1.4, 0.05, 0.4)
    }
  let next = 0
  return {
    street(k, roll) {
      ;[0.05 * (0.35 + 0.65 * roll), 0.07 * roll, 0.022].forEach((v, i) =>
        loops[i].volume.setTargetAtTime(v * k, A.ctx.currentTime, 0.12)
      )
      if (A.ctx.currentTime > next) {
        const t = (next = A.ctx.currentTime + 0.55 + 0.5 * Math.random())
        if (k > 0.05) for (let i = 0; i < 4; i++) A.play(bus, 'beep', t + i * 0.045, 19.4, 0.011 * k, 0.02)
      }
    }, // crickets
    burst(d, far) {
      const t = A.ctx.currentTime + d / 340
      bang(t, exp(-d / 260), 1)
      bang(t + far / 340, 0.34, 0.72)
      bang(t + far / 340 + 0.31, 0.15, 0.6)
    },
    hush(on) {
      A.mix.music.gain.setTargetAtTime(on ? 0 : 1, A.ctx.currentTime, on ? 0.05 : 0.02)
      if (on) this.street(0, 0)
    },
    end() {
      for (const l of loops) l.retire()
      A.mix.music.gain.setTargetAtTime(1, A.ctx.currentTime, 0.05)
    },
  }
}

const LAST = SHOTS.length - 1
// A gold edge round the name, for good
export function gild(root) {
  const svg = root.querySelector('.logo svg'),
    rim = svg?.querySelector('g>g')
  if (!rim) return
  const gold = rim.cloneNode(true)
  gold.setAttribute('fill', 'url(#gilt)')
  gold.setAttribute('stroke', 'url(#gilt)')
  gold.setAttribute('stroke-width', '15')
  rim.setAttribute('stroke-width', '22')
  rim.after(gold)
  svg
    .querySelector('defs')
    .insertAdjacentHTML(
      'beforeend',
      '<linearGradient id="gilt" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="70" y2="215"><stop stop-color="#fff6cf"/><stop offset=".22" stop-color="#f2bf4e"/><stop offset=".45" stop-color="#8a5414"/><stop offset=".55" stop-color="#ffe9a6"/><stop offset=".78" stop-color="#d8952b"/><stop offset="1" stop-color="#6d3f0e"/></linearGradient>'
    )
}
export class Ending {
  // done(): the film is over and its last picture stands. The title may come up over it
  constructor(host, done) {
    this.host = host
    this.done = done
    this.age = 0
    this.shown = -1
    this.frames = 0
    const { view } = host,
      c = (this.c = new Course(moons.findIndex((m) => m.place === 'juniper')))
    this.out = new Voyage(view.gl, view.sky.dome.material.uniforms.stars.value)
    this.space = new T.Scene()
    this.out.build(this.space)
    host.screen('ending', '<div class="reel"></div>')
    this.text = document.querySelector('.reel')
    this.town(c)
    view.gl.compile(this.space, view.cam)
  }
  town(c) {
    const { view, prefs } = this.host
    view.load(c, null, false, (scene) => {
      this.scene = scene
      scene.userData.course = c
      scene.userData.hour = HOUR
      this.track = buildTrack(scene, c)
      const me = player()
      this.karts = [me, ...KARTS.map((_, i) => i).filter((k) => k !== me)].map((k, i) => {
        const m = makeKart(scene, k)
        if (!i)
          m.paint(
            mix(
              k,
              liveries(k).findIndex((x) => x.id === 'final'),
              worn(prefs, k)[1]
            )
          )
        return m
      })
      scene.traverse((o) => {
        if (o.isMesh) o.userData.own = true
      }) // light() below lights them, the town need not dim them
      this.list = show()
      this.fire = fireworks(scene, this.list)
      this.cup = prize(scene)
      this.gold = scene.getObjectByName('cup').material.uniforms
      // The cup rides on the nose of the winner, wherever that kart carries it highest
      const Z = 1.45,
        hit = new T.Raycaster(V(0.02, 3, Z), V(0, -1, 0)).intersectObject(
          new T.Mesh(this.karts[0].body.children[0].geometry, new T.MeshBasicMaterial({ side: T.DoubleSide }))
        )[0]
      this.nose = new T.Matrix4()
        .makeRotationY(0.4)
        .setPosition(0, (hit?.point.y ?? 0.7) - 0.02, Z)
        .scale(V(0.62, 0.62, 0.62))
    })
    view.cars = this.karts
    this.inside = true
    view.shot = this
    warm(view.gl, this.scene, view.cam, view.scenery)
  }
  leave() {
    const { view } = this.host,
      { out, space } = this,
      stage = (scene) => {
        for (const x of [...space.children]) scene.add(x)
        out.scene = scene
        scene.fog = null
        scene.background = null
      }
    stage.scenery = out.scenery
    this.inside = false
    this.karts = this.bulbs = null
    view.load(this.c, null, false, stage)
    view.shot = this
  }
  get shot() {
    let i = LAST
    while (i && this.age < SHOTS[i].from) i--
    return SHOTS[i]
  }
  // The town goes up in bites while the title is still there: its lamps can be asked for only when it stands
  lamps() {
    this.scene.traverse((o) => {
      if (o.name === 'street') this.beams = o.material.uniforms.uBeam
      if (o.name === 'sparks') {
        const { position: p, tone, size } = o.geometry.attributes
        this.bulbs = [p.array, tone.array, size.array]
      }
    })
  }
  skip() {
    if (this.age < 0.6 || this.over) return
    if (this.inside) this.age = SHOTS[6].from + BAR * 0.5
    else this.end()
  }
  end() {
    if (this.over) return
    this.over = true
    this.age = max(this.age, total)
    this.sound?.end()
    this.done()
  }
  update(dt) {
    if (this.inside && this.host.view.scenery.busy?.()) return
    if (this.inside && !this.bulbs) this.lamps()
    // The clock starts with the first picture that is really shown, and the music with it
    if (this.frames < 3) {
      if (++this.frames === 3) {
        this.host.music?.('ending')
        this.sound = noise(this.host.audio)
      }
      return
    }
    const was = this.age
    this.age += dt
    if (this.over) return
    if (this.age >= total) return this.end()
    if (this.inside && this.shot.out) this.leave()
    const s = this.shot,
      hush = s === SHOTS[6]
    if (hush !== this.hush) {
      this.hush = hush
      this.sound?.hush(hush)
    }
    if (this.inside) {
      const cam = this.host.view.cam.position
      this.sound?.street(1 - ease(cam.y, 8, 120), s.still ? 0 : 1)
      for (const [t, deg, d, z] of this.list)
        if (was < t && this.age >= t) {
          const a = (deg * PI) / 180 - cam.x / R,
            x = d * sin(a),
            y = -d * cos(a) + R - cam.y
          this.sound?.burst(hypot(x, y, z - cam.z), R + d)
        }
    }
    this.write(s)
  }
  write(s) {
    const t = this.age - s.from,
      n = s === SHOTS[7] ? 1 + Math.floor(t / BAR) : s === SHOTS[LAST] ? 20 : 0
    if (n === this.shown) return
    this.shown = n
    const x = n < 20 ? numbers(this.host.prefs)[n - 1] : 0
    this.text.innerHTML =
      n === 20
        ? '<div class="home won"><div class="logo">' +
          document.getElementById('brand').innerHTML +
          '</div></div>'
        : x
          ? '<div class="count"><div class="head">' +
            x[1] +
            '</div><h1 style="font-size:' +
            min(16.8, 66 / String(x[0]).length).toFixed(1) +
            'rem">' +
            x[0] +
            '</h1></div>'
          : ''
    if (n === 20) gild(this.text)
  }
  // Every lamp the kart passes runs over its bodywork, and so does every burst
  light(m, flash) {
    const [P, C, S] = this.bulbs ?? [[], [], []],
      { x, y, z } = m.root.position,
      u = m.uniforms,
      { c } = this
    let X = 0,
      Y = 0.002,
      Z = 0,
      r = 0,
      g = 0,
      b = 0
    const add = (dx, dy, dz, k, R, G, B, soft) => {
      const d = dx * dx + dy * dy + dz * dz,
        i = k / (d + soft),
        l = i / Math.sqrt(d + 0.01)
      X += dx * l
      Y += dy * l
      Z += dz * l
      r += R * i
      g += G * i
      b += B * i
    }
    for (let i = 0, j = 0; i < P.length; i += 3, j += 2) {
      const dx = c.dx(P[i] - x)
      if (dx > 26 || dx < -26) continue
      const dz = P[i + 2] - z
      if (dz > 26 || dz < -26) continue
      add(dx, P[i + 1] - y - 0.7, dz, S[j] * 80, C[i], C[i + 1], C[i + 2], 7)
    }
    if (flash) add(c.dx(flash.x - x) * 0.5, 60, flash.z - z, 9000, flash.r, flash.g, flash.b, 900)
    u.from.value.set(X, Y, Z).normalize()
    u.jove.value
      .copy(u.from.value)
      .setY(u.from.value.y * 0.5)
      .normalize()
    u.side.value.set(r, g, b)
    u.key.value.set(0.56, 0.6, 0.7)
    u.eye.value.set(0.24, 0.24, 0.25)
    u.high.value.set(0.07, 0.085, 0.13)
  }
  aim(cam, w, h, time) {
    const s = this.shot,
      t = this.age - s.from,
      k = clamp(t / s.long),
      { c } = this,
      { view } = this.host,
      thin = w / h < 1.15
    cam.clearViewOffset()
    cam.up.set(0, 1, 0)
    if (!this.inside) return this.wide(cam, w, h, s, k, time)
    cam.near = 0.25
    cam.far = 1200
    let flash = null,
      best = 0.02
    for (const [at, deg, d, z, tone] of this.list) {
      const a = this.age - at,
        i = a < 0 ? 0 : exp(-a * 1.7) * (calm() ? 0.4 : 1)
      if (i > best) {
        best = i
        const C = TONES[tone]
        flash = this.flash ??= {}
        flash.x = ((deg * PI) / 180) * R
        flash.y = R - d
        flash.z = z
        flash.r = C[0] ** 2 * 13 * i
        flash.g = C[1] ** 2 * 13 * i
        flash.b = C[2] ** 2 * 13 * i
      }
    }
    this.scene.userData.flash = flash
    const lead = s.start + (s.still ? 0 : PACE * t)
    this.karts.forEach((m, i) => {
      // On the move two by two behind the leader; standing in two rows of three, the winner right before us
      const at =
          (((lead - (s.still ? (i % 5 ? 0 : 7.5) : i * GAP) - (s.still && i === 4 ? 7.5 : 0)) % c.len) +
            c.len) %
          c.len,
        side = s.still ? [0, -4.4, 0.1, 4.4, -4.9, 4.9][i] : i ? (i % 2 ? 1.7 : -1.7) : 0,
        g = c.at(at, side),
        b = c.at(at + 6)
      const x = g.x + (s.start < 0 && at > c.len / 2 ? -c.turn : 0),
        bend = Math.atan2(sin(b.a - g.a), cos(b.a - g.a))
      view.position(
        time,
        m,
        {
          x,
          y: g.y,
          z: g.z,
          a: g.a,
          air: 0,
          steer: clamp(bend * 1.6, -1, 1),
          speed: s.still ? 0 : PACE,
          boost: 0,
          s: lead,
          spring: 0,
        },
        false
      )
      this.light(m, flash)
    })
    const kart = this.karts[0]
    kart.root.updateMatrixWorld()
    this.cup(kart.body.matrixWorld, this.nose)
    {
      const { side, from } = kart.uniforms,
        l = side.value,
        k = min(1, (l.x + l.y + l.z) * 0.45)
      this.gold.lamp.value = 1.3 + 2.6 * k
      this.gold.flash.value = 1.2 + 2.4 * k
      this.gold.sun.value.copy(from.value)
    }
    s.at(calm() ? 0.5 : k, t, cam, c, lead)
    if (thin) cam.fov = min(96, cam.fov * 1.62)
    cam.updateProjectionMatrix()
    this.fire.time.value = this.age
    this.fire.px.value.set(w, h)
    this.track(time, null)
    for (const o of this.scene.children)
      if (o.userData.h !== undefined || (o.material?.forceSinglePass && !o.material.isShaderMaterial))
        o.visible = false // no cells, no jump gates
    view.scenery.before?.(view, time)
    for (const b of this.beams?.value ?? []) b.w *= 3.2 // headlamps for the camera, not for driving
  }
  // The station before Jupiter: nothing moves but the camera and the turning of the town. It goes on behind the title
  wide(cam, w, h, s, k, time) {
    const { out } = this,
      st = out.station,
      a = st.root.position,
      thin = w / h < 1.15,
      j = out.jove.value,
      near = s === SHOTS[6],
      all = (this.age - SHOTS[7].from) / (total - SHOTS[7].from),
      rest = max(0, this.age - total),
      slow = calm() ? 0 : 1
    for (const x of out.stops) {
      for (const m of x.moons) m.visible = false
      if (x.ring) x.ring.visible = false
    }
    out.trail.visible = out.belt.visible = false
    cam.near = 0.05
    cam.far = 690
    cam.fov = near ? 52 : 34
    out.clock.value = time
    out.view.value.set(w, h)
    j.set(-0.12, -0.06, -1).normalize()
    if (near) {
      cam.position.copy(a).add(V(-2, 0, -6 - 2 * k))
      cam.lookAt(cam.position.x + j.x - 0.12 + 0.1 * k, cam.position.y + j.y + 0.05, cam.position.z + j.z)
    } else {
      const u = slow ? ease(all, -0.25, 1.1) : 0.85,
        d = (lerp(4.4, 10.5, u) + slow * 2.2 * (1 - exp(-rest * 0.02))) * (thin ? 1.7 : 1)
      cam.position.copy(a).add(
        V(lerp(1.9, 0.02, u) + slow * 0.1 * sin(rest * 0.05), lerp(-0.34, 0.16, u), 1)
          .normalize()
          .multiplyScalar(d)
      )
      cam.lookAt(a)
      if (thin) cam.setViewOffset(w, h, 0, 0.12 * h, w, h)
      else cam.setViewOffset(w, h, -0.19 * w, 0, w, h)
    }
    const size = near ? 0.72 : 0.4,
      D = 300
    out.planet.position.copy(j).multiplyScalar(D).add(cam.position)
    out.planet.scale.setScalar(D * size)
    out.planet.rotation.set(0.05, 1.9 + 0.012 * time * slow, 0.09, 'ZXY')
    out.jupiterNow()
    out.sky.material.uniforms.size.value = size
    out.shine.value = 0.9
    st.root.visible = !near
    st.set({ night: 1, open: 0.78 })
    st.update(time * slow, 0.06)
  }
  dispose() {}
}
