// Places that light themselves: Under the Ice (wonders-runs.js) and Juniper Heights (wonders-juniper.js).
//   const tick=wonder(scene,course)   instead of ice(), for courses with data.place. Belongs to the course scene
//   tick.grid(race)                   when karts have been added, or null for the menu. Everything that moves starts again from here
//   tick(t)                           once per frame, before the scene is drawn. No allocation
//   warm(gl,scene,cam,tick)           compiles in the background, with karts and effects, so that no race waits for a shader
// Two ideas carry the ice. `cast` is a small map of where light reaches the ground, baked from the terrain. `lens` adds a few lines
// to every shader in the scene, so road, rails, rocks and karts alike light up in the headlamps and fade into the water.
import * as T from 'three'
import { sin, cos, min, random, TAU, vec } from './moonkit.js'
import { makeKart } from './kart.js'
import { Effects } from './effects.js'
import { worlds } from './wonders-runs.js'
import { town } from './wonders-juniper.js'

// ---- One lens for every shader ----
const HEAD = `varying vec3 vWon;uniform sampler2D wCast;uniform vec4 wAt;uniform vec3 wDay,wDark,wSun,wGlow;uniform vec4 wLamp[6],wAim[6];uniform float wBeam;
vec3 lamps(vec3 w){
  float a=0.;
  for(int i=0;i<6;i++){
    vec3 d=w-wLamp[i].xyz;float f=dot(d,wAim[i].xyz);if(f<-1.||f>110.||wLamp[i].w<=0.)continue;
    vec3 s=d-wAim[i].xyz*f;float side=length(vec3(s.x,s.y*1.5,s.z)),wide=1.1+.30*f,far=f/wAim[i].w;
    // Two beams overlap: a broad low one, and a narrow one that reaches down the road.
    a+=wLamp[i].w*smoothstep(-.6,3.4,f)*(exp(-side*side/(wide*wide))*exp(-far*2.1)*1.25+exp(-side*side/(2.+.016*f*f))*exp(-far*.8)*.55);
  }
  return a*wBeam*vec3(1.,.965,.88);
}
vec3 wonder(vec3 c,vec3 w,float least){
  float hi=max(c.r,max(c.g,c.b)),lo=min(c.r,min(c.g,c.b)),lamp=smoothstep(.62,.9,hi)*smoothstep(.45,.75,(hi-lo)/(hi+.001));
  vec4 lit=texture2D(wCast,(w.xz-wAt.xy)*wAt.z);
  float sun=lit.r;
  vec3 l=max(wDark+wDay*sun,vec3(least))+wGlow*lit.g+wDay*lit.b*3.4;
  if(sun<.6)l+=lamps(w)*(1.-sun)*(1.-lit.b*.7);
  c=pow(max(c,0.),vec3(2.2));
  vec3 o=c*mix(l,vec3(max(1.,l.r)),lamp*.8);
  return pow(o,vec3(.4545));
}
`
const MIST = `uniform vec4 wMist,wHaze;uniform vec3 wMistA,wMistB;
// Thickest at a level, thinning out above it. Over it a thin veil that only distance shows.
float pile(float y){float h=y-wMist.x;return h<0.?h:wMist.y*(1.-exp(-h/wMist.y));}
vec4 mist(vec3 w){
  vec3 v=w-cameraPosition;float l=length(v),dy=abs(v.y)<.02?.02:v.y,e=cameraPosition.y;v/=l;
  float m=wMist.z*l*(pile(e+dy)-pile(e))/dy,k=wHaze.x*l*exp(-max(0.,.5*(w.y+e)-wMist.x)/wHaze.y);
  float g=pow(max(0.,dot(v,wSun)*.5+.5),wHaze.z),down=exp(-max(0.,wMist.x-e)*.10);vec3 c=mix(wMistA,wMistB,g)*down;
  // The player's own beams show in it
  float a=0.;for(int i=0;i<3;i++){float s=6.+float(i*i)*7.;vec3 p=cameraPosition+v*s,d=p-wLamp[0].xyz;float f=dot(d,wAim[0].xyz),q=length(d-wAim[0].xyz*f)/(.9+.24*max(f,0.));a+=step(s,l)*step(0.,f)*exp(-q*q-f*.06)*min(1.,exp((wMist.x-p.y)/wMist.y))*(3.+float(i)*4.);}
  float t=exp(-m-k);return vec4(c*(1.-t)+vec3(1.,.93,.80)*a*wMist.z*wLamp[0].w*wHaze.w,t);
}
vec3 veiled(vec3 c,vec3 w,float add){vec4 m=mist(w);return pow(pow(max(c,0.),vec3(2.2))*(add>.99?sqrt(m.a):m.a)+m.rgb*(1.-add),vec3(.4545));}
`
// Safe to call again when karts have been added: what has been treated stays as it is.
function lens(scene, u) {
  const twins = new Map()
  const edit = (s, o, m) => {
    let v = s.vertexShader.replace('#include <project_vertex>', T.ShaderChunk.project_vertex)
    if (!/vec4 mvPosition/.test(v)) return
    let hit = false
    v = v.replace(/gl_Position\s*=[^;]*projectionMatrix\s*\*\s*mvPosition[^;]*;/, (g) => {
      hit = true
      return `
      vWon=transpose(mat3(viewMatrix))*mvPosition.xyz+cameraPosition;
      ${g}`
    })
    if (!hit) return
    s.vertexShader = 'varying vec3 vWon;\n' + v
    Object.assign(s.uniforms, u)
    const kart = !!m.uniforms?.heat,
      add = m.blending === T.AdditiveBlending,
      call =
        (add || o.userData.raw
          ? ''
          : `gl_FragColor.rgb=wonder(gl_FragColor.rgb,vWon,${kart ? '.30' : '0.'});`) +
        `gl_FragColor.rgb=veiled(gl_FragColor.rgb,vWon,${add ? '1.' : m.blending === T.CustomBlending ? '1.-gl_FragColor.a' : '0.'});`
    s.fragmentShader =
      HEAD +
      MIST +
      (s.fragmentShader.includes('#include <fog_fragment>')
        ? s.fragmentShader.replace('#include <fog_fragment>', '#include <fog_fragment>\n' + call)
        : s.fragmentShader.replace(/}\s*$/, call + '}'))
  }
  scene.traverse((o) => {
    const m = o.material
    if (!m || o.userData.seen) return
    o.userData.seen = true
    if (o.userData.far) return
    o.frustumCulled = false
    const kind = o.userData.raw ? 1 : 0,
      key = m.uuid + kind
    if (m.isShaderMaterial) {
      if (!twins.has(m)) {
        twins.set(m, m)
        edit(m, o, m)
      }
      return
    }
    if (!twins.has(key)) {
      const n = m.clone(),
        before = m.onBeforeCompile,
        base =
          m.customProgramCacheKey === T.Material.prototype.customProgramCacheKey
            ? before.toString()
            : m.customProgramCacheKey()
      n.onBeforeCompile = (s, r) => {
        before.call(m, s, r)
        edit(s, o, m)
      }
      n.customProgramCacheKey = () => 'lens' + kind + (m.blending === T.AdditiveBlending) + base
      twins.set(key, n)
    }
    o.material = twins.get(key)
  })
}
// Compile in the background. The menu keeps its last picture until this place can be drawn without a stall, and then the
// shaders of karts and effects follow. One set of all of them is kept, so the next moon and every race find them ready.
let spare
export function warm(gl, scene, cam, tick) {
  if (tick.build) {
    tick.busy = () => {
      if (!tick.build(20, gl)) warm(gl, scene, cam, tick)
      return true
    }
    return
  } // a town goes up in bites, then its shaders
  const programs = (s) => {
    const all = new Set()
    for (const m of gl.compile(s, cam, scene)) {
      const p = gl.properties.get(m).currentProgram
      if (p) {
        all.add(p)
        if (!p.kept) {
          p.kept = true
          m.dispose = () => {}
        }
      }
    }
    return [...all]
  }
  tick.lens(scene)
  let wait = programs(scene),
    end = performance.now() + 2500,
    frame = 0,
    list
  tick.busy = () => {
    if (wait) {
      if (performance.now() < end && !wait.every((p) => p.isReady())) return true
      wait = null
    }
    if (++frame < 8) return false
    if (!list) {
      spare ??= {}
      if (spare[tick.set]) {
        tick.busy = null
        return false
      }
      const s = (spare[tick.set] = new T.Scene())
      makeKart(s, 0)
      const fx = new Effects(s)
      if (tick.set === 'town') fx.town()
      tick.lens(s)
      programs(s)
      list = []
      s.traverse((o) => {
        if (o.material) {
          list.push([s, o])
          o.visible = false
        }
      })
      scene.traverse((o) => {
        if (o.name === 'dust') list.push([scene, o])
      })
      return false
    }
    // Compiled is not ready: the driver finishes a shader and takes in its pictures when it first draws. So everything the race
    // brings along is drawn once, one piece a frame, into a single pixel that the menu then paints over.
    const [s, o] = list.pop() ?? []
    if (o) {
      const g = o.geometry,
        was = o.visible,
        shown = [],
        v = gl.getViewport(new T.Vector4())
      if (s === scene)
        for (const c of scene.children) {
          shown.push(c.visible)
          c.visible = false
        }
      else {
        s.fog = scene.fog
        if (g.isInstancedBufferGeometry) g.instanceCount = 1
        else if (!g.drawRange.count) g.setDrawRange(0, 6)
      }
      o.visible = true
      gl.setViewport(0, 0, 1, 1)
      gl.render(s, cam)
      gl.setViewport(v)
      gl.clearDepth()
      scene.children.forEach((c, i) => {
        if (s === scene) c.visible = shown[i]
      })
      o.visible = was
    }
    if (!list.length) tick.busy = null
    return false
  }
}

// Dust that only shows where a headlamp finds it. The box follows the camera.
function dust(count, time, u) {
  const r = random(count),
    g = new T.BufferGeometry(),
    box = 'vec3(46.,16.,46.)'
  g.setAttribute('position', new T.BufferAttribute(new Float32Array(count * 3).map(r), 3))
  const p = new T.Points(
    g,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: { ...u, uTime: time },
      vertexShader: `uniform vec4 wLamp[6],wAim[6];uniform float uTime;varying float a;
      void main(){vec3 b=${box},p=position*b+vec3(uTime*1.3,uTime*.2,uTime*.7);p=mod(p-cameraPosition,b)-b*.5+cameraPosition;
        vec3 e=1.-smoothstep(b*.34,b*.5,abs(p-cameraPosition)),d=p-wLamp[0].xyz;float f=dot(d,wAim[0].xyz),s=length(d-wAim[0].xyz*f)/(1.2+.26*max(f,0.));
        a=e.x*e.y*e.z*(.03+smoothstep(0.,3.,f)*exp(-s*s)*exp(-f*.05));
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);gl_PointSize=clamp(26./gl_Position.w*projectionMatrix[1][1],1.4,5.);}`,
      fragmentShader:
        'varying float a;void main(){vec2 q=gl_PointCoord*2.-1.;gl_FragColor=vec4(vec3(1.,.9,.76)*a*smoothstep(1.,.1,dot(q,q)),1.);}',
    })
  )
  p.frustumCulled = false
  p.name = 'dust'
  p.visible = false
  return p
}
let web
export function cracks() {
  // red: scratches on the surface, green: cracks, blue: clouds of bubbles. Repeats
  if (web) return web
  const N = 512,
    g = Object.assign(document.createElement('canvas'), { width: N, height: N }).getContext('2d'),
    r = random(60113)
  g.fillStyle = '#000'
  g.fillRect(0, 0, N, N)
  g.globalCompositeOperation = 'lighter'
  g.lineCap = 'round'
  const all = (f) => {
    for (const x of [-N, 0, N])
      for (const y of [-N, 0, N]) {
        g.setTransform(1, 0, 0, 1, x, y)
        f()
      }
  }
  for (let k = 0; k < 60; k++) {
    const x = r() * N,
      y = r() * N,
      R = 10 + r() * 46,
      a = 0.1 + 0.22 * r()
    all(() => {
      const s = g.createRadialGradient(x, y, 0, x, y, R)
      s.addColorStop(0, `rgba(0,0,255,${a})`)
      s.addColorStop(1, 'rgba(0,0,255,0)')
      g.fillStyle = s
      g.fillRect(x - R, y - R, 2 * R, 2 * R)
    })
  }
  const run = (x, y, a, l, w) => {
    const p = [[x, y]]
    for (let d = 0; d < l; d += 9) {
      a += (r() - 0.5) * 0.26 + (r() < 0.12 ? (r() - 0.5) * 1.3 : 0)
      x += cos(a) * 9
      y += sin(a) * 9
      p.push([x, y])
      if (w > 0.8 && r() < 0.07) run(x, y, a + (r() < 0.5 ? -1 : 1) * (0.6 + r() * 0.7), l * 0.3, w * 0.5)
    }
    for (const [t, o] of [
      [w * 26, 0.035],
      [w * 15, 0.05],
      [w * 7, 0.08],
      [w * 2.4, 0.25],
      [w * 0.8, 0.6],
    ])
      all(() => {
        g.strokeStyle = `rgba(0,255,0,${o})`
        g.lineWidth = t
        g.beginPath()
        p.forEach((q, i) => (i ? g.lineTo(...q) : g.moveTo(...q)))
        g.stroke()
      })
  }
  for (let k = 0; k < 5; k++) run(r() * N, r() * N, r() * TAU, 260 + r() * 330, 0.7 + r() * 0.9)
  for (let k = 0; k < 150; k++) {
    const x = r() * N,
      y = r() * N,
      a = r() * TAU,
      l = 20 + r() * 120
    all(() => {
      g.strokeStyle = `rgba(255,0,0,${0.1 + r() * 0.05})`
      g.lineWidth = 0.7 + r() * 0.0
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(x + cos(a) * l, y + sin(a) * l)
      g.stroke()
    })
  }
  web = new T.CanvasTexture(g.canvas)
  web.wrapS = web.wrapT = T.RepeatWrapping
  web.anisotropy = 8
  return web
}
export function wonder(scene, c) {
  if (c.turn) return town(scene, c)
  const start = performance.now(),
    time = { value: 0 },
    w = worlds[c.data.place](scene, c, time),
    g = w.ground
  scene.fog.color.setRGB(0.012, 0.012, 0.016)
  scene.fog.near = 900
  scene.fog.far = 2000
  const v = (n) => Array.from({ length: 6 }, () => new T.Vector4(0, -999, 0, n)),
    lampAt = v(0),
    lampTo = v(38)
  const u = {
    wCast: { value: g.map },
    wAt: { value: new T.Vector4(...g.at, 1 / g.span, 0) },
    wDay: vec(w.day),
    wDark: vec(w.dark),
    wGlow: vec(w.glow),
    wSun: vec(w.sun),
    wMist: { value: new T.Vector4(...w.mist.sea) },
    wHaze: { value: new T.Vector4(...w.mist.haze) },
    wMistA: vec(w.mist.away),
    wMistB: vec(w.mist.sun),
    wLamp: { value: lampAt },
    wAim: { value: lampTo },
    wBeam: { value: w.beam },
  }
  const motes = dust(w.dust, time, { wLamp: u.wLamp, wAim: u.wAim })
  scene.add(motes)
  let race = null,
    fresh = true,
    zero = 0,
    seen = 0
  const tick = (t) => {
    if (fresh) {
      fresh = false
      zero = t
    }
    // Karts, effects and another ghost may arrive later
    if (scene.children.length !== seen) {
      seen = scene.children.length
      tick.lens(scene)
    }
    t -= zero
    time.value = t
    if (race)
      for (let i = 0; i < 6; i++) {
        const k = i ? race.cars[i - 1] : race.player
        if (!k) break
        const up = k.y - c.ground(k.x, k.z)
        lampAt[i].set(k.x + 1.2 * sin(k.a), k.y + 1.0, k.z - 1.2 * cos(k.a), i ? 0.5 : 1)
        lampTo[i].set(sin(k.a), -0.045 - min(0.12, up * 0.006), -cos(k.a), (i ? 26 : 38) * w.reach)
      }
    w.tick(t, race)
  }
  tick.lens = (s) => lens(s, u)
  tick.set = 'ice'
  tick.grid = (r) => {
    race = r
    fresh = true
    seen = 0
    if (r) tick.busy = null
    motes.visible = !!r
    for (const l of lampAt) l.w = 0
    // The menu shows the place without karts: lamps stand along the road instead.
    if (!r)
      [-4, 26, 60, 100].forEach((d, i) => {
        const p = c.at(c.data.view + d, i % 2 ? 3 : -3)
        lampAt[i].set(p.x, p.y + 1.2, p.z, 1)
        lampTo[i].set(sin(p.a), -0.05, -cos(p.a), 38)
      })
  }
  tick.grid(null)
  tick.info = { ms: Math.round(performance.now() - start) }
  tick.dispose = () => g.map.dispose()
  return tick
}
