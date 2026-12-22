// The featured moons as places: airless ground under one hard sun, night with headlamps, and the big things that stand there.
//   const tick=wonder(scene,course)   instead of ice(), for courses with data.place (see places.js). Belongs to the course scene
//   tick.grid(race)                   when karts have been added, or null for the menu. Everything that moves starts again from here
//   tick(t)                           once per frame, before the scene is drawn. No allocation
//   warm(gl,scene,cam,tick)           compiles in the background, with karts and effects, so that no race waits for a shader
// Two ideas carry all of them. `cast` is a small map of where the sun reaches the ground, baked from the terrain and the
// bodies over it. `lens` adds a few lines to every shader in the scene, so road, rails, rocks and karts alike fall into those
// shadows, light up in the headlamps, and sink behind the near horizon of a very small world.
import * as T from 'three'
import {
  sin,
  cos,
  abs,
  max,
  min,
  hypot,
  floor,
  sqrt,
  exp,
  clamp,
  lerp,
  random,
  PI,
  TAU,
  surface,
  smooth,
  unit,
  dot,
  noise,
  fbm,
  Skin,
  land,
  body,
  pits,
  boulders,
  discs,
  star,
  bulbs,
  beam,
  bar,
  DARK,
  daylight,
  rock,
  vec,
  stone,
  FACE,
  FACED,
  PALE,
  faced,
  normal,
  lump,
  rings,
} from './moonkit.js'
import { makeKart } from './kart.js'
import { Effects } from './effects.js'
import { worlds as road } from './wonders-road.js'
import { worlds as codex } from './wonders-codex.js'

// ---- One lens for every shader ----
// Everything that differs between moons is a uniform, so all of them share one set of programs.
const HEAD = `varying vec3 vWon;uniform sampler2D wCast;uniform vec4 wAt,wRim;uniform vec3 wDay,wDark,wSun,wGlow,wFrom;uniform vec4 wLamp[6],wAim[6],wMoon[6];uniform float wBeam;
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
vec3 wonder(vec3 c,vec3 w,float own,float least,float self){
  float hi=max(c.r,max(c.g,c.b)),lo=min(c.r,min(c.g,c.b)),lamp=self*smoothstep(.62,.9,hi)*smoothstep(.45,.75,(hi-lo)/(hi+.001));
  vec4 lit=texture2D(wCast,(w.xz-wAt.xy)*wAt.z);
  float sun=max(own,lit.r);
  // Bodies that drift overhead carry their shadows with them.
  if(wMoon[0].w>0.)for(int i=0;i<6;i++){vec3 d=wMoon[i].xyz-w;float f=dot(d,wSun);if(f>wMoon[i].w)sun*=smoothstep(.88,1.06,length(d-wSun*f)/wMoon[i].w);}
  vec3 l=max(wDark+wDay*sun,vec3(least))+wGlow*lit.g+wDay*lit.b*3.4;
  if(sun<.6)l+=lamps(w)*(1.-sun)*(1.-lit.b*.7);
  c=pow(max(c,0.),vec3(2.2));
  vec3 o=c*mix(l,vec3(max(1.,l.r)),lamp*.8);
  // Light from behind the horizon catches whatever stands or lies between it and the eye.
  if(wRim.w>0.){
    vec3 n=normalize(cross(dFdx(w),dFdy(w))),v=normalize(w-cameraPosition);if(dot(n,v)>0.)n=-n;
    float g=1.+dot(n,v),r=(g*g*g*.9+.10)*max(0.,dot(n,wFrom)+.30)*smoothstep(.35,.97,dot(v,wFrom));
    o+=wRim.rgb*r*(.05+1.6*c)*wRim.w;
  }
  return pow(o,vec3(.4545));
}
`
// Only the moons that have `mist` pay for it: their shaders are a set of their own.
const MIST = `uniform vec4 wMist,wHaze;uniform vec3 wMistA,wMistB;
// Fine dust that lies in the hollows like a sea: a level, and how fast it thins out above it. Over it a thin veil that only distance shows.
float thick(float y){float h=y-wMist.x;return h<0.?h:wMist.y*(1.-exp(-h/wMist.y));}
vec4 mist(vec3 w){
  vec3 v=w-cameraPosition;float l=length(v),dy=abs(v.y)<.02?.02:v.y,e=cameraPosition.y;v/=l;
  float m=wMist.z*l*(thick(e+dy)-thick(e))/dy,k=wHaze.x*l*exp(-max(0.,.5*(w.y+e)-wMist.x)/wHaze.y);
  float g=pow(max(0.,dot(v,wSun)*.5+.5),wHaze.z),down=exp(-max(0.,wMist.x-e)*.10);vec3 c=mix(wMistA,wMistB,g)*down;
  // The player's own beams show in it
  float a=0.;for(int i=0;i<3;i++){float s=6.+float(i*i)*7.;vec3 p=cameraPosition+v*s,d=p-wLamp[0].xyz;float f=dot(d,wAim[0].xyz),q=length(d-wAim[0].xyz*f)/(.9+.24*max(f,0.));a+=step(s,l)*step(0.,f)*exp(-q*q-f*.06)*min(1.,exp((wMist.x-p.y)/wMist.y))*(3.+float(i)*4.);}
  float t=exp(-m-k);return vec4(c*(1.-t)+vec3(1.,.93,.80)*a*wMist.z*wLamp[0].w*wHaze.w,t);
}
vec3 veiled(vec3 c,vec3 w,float add){vec4 m=mist(w);return pow(pow(max(c,0.),vec3(2.2))*(add>.99?sqrt(m.a):m.a)+m.rgb*(1.-add),vec3(.4545));}
`
const MATTE = /^(stone|beds|body|lobe|vault)$/
// Safe to call again when karts have been added: what has been treated stays as it is.
function lens(scene, u, night, mist) {
  const twins = new Map()
  const edit = (s, o, m) => {
    let v = s.vertexShader.replace('#include <project_vertex>', T.ShaderChunk.project_vertex)
    if (!/vec4 mvPosition/.test(v)) return
    let hit = false
    v = v.replace(/gl_Position\s*=[^;]*projectionMatrix\s*\*\s*mvPosition[^;]*;/, (g) => {
      hit = true
      return `
      vWon=transpose(mat3(viewMatrix))*mvPosition.xyz+cameraPosition;
      {vec3 up=viewMatrix[1].xyz;float k=dot(mvPosition.xyz,up);mvPosition.xyz-=up*(dot(mvPosition.xyz,mvPosition.xyz)-k*k)*wBend;}
      ${g}`
    })
    if (!hit) return
    s.vertexShader = 'varying vec3 vWon;uniform float wBend;\n' + v
    s.uniforms.wBend = u.wBend
    if (m.name === 'sea' || (!mist && (m.blending === T.AdditiveBlending || o.userData.raw))) return
    Object.assign(s.uniforms, u)
    const kart = !!m.uniforms?.heat,
      add = m.blending === T.AdditiveBlending,
      call =
        (add || o.userData.raw
          ? ''
          : `gl_FragColor.rgb=wonder(gl_FragColor.rgb,vWon,${o.userData.own ? '1.' : '0.'},${kart ? '.30' : '0.'},${MATTE.test(m.name) ? '0.' : '1.'});`) +
        (mist
          ? `gl_FragColor.rgb=veiled(gl_FragColor.rgb,vWon,${add ? '1.' : m.blending === T.CustomBlending ? '1.-gl_FragColor.a' : '0.'});`
          : '')
    s.fragmentShader =
      HEAD +
      (mist ? MIST : '') +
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
    const kind = (o.userData.own ? 1 : 0) + (o.userData.raw ? 2 : 0),
      key = m.uuid + kind
    if (m.isShaderMaterial) {
      if (!twins.has(m)) {
        twins.set(m, m)
        if (!(night && m.uniforms.heat)) edit(m, o, m)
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
      n.customProgramCacheKey = () =>
        'lens' + (mist ? 'mist' : '') + kind + MATTE.test(m.name) + (m.blending === T.AdditiveBlending) + base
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
      if (!tick.build(9)) warm(gl, scene, cam, tick)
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
      const night = tick.set ?? (tick.night ? 1 : 0) + (tick.mist ? 2 : 0)
      spare ??= []
      if (spare[night]) {
        tick.busy = null
        return false
      }
      const s = (spare[night] = new T.Scene())
      makeKart(s, 0)
      new Effects(s)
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
// Ice that shows the world upside down. The picture comes from tick.before(); the ice adds depth: cracks at four levels, frost on top.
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
const sheetOfIce = (ground, sun) =>
  new T.ShaderMaterial({
    name: 'ice',
    uniforms: {
      uWorld: { value: null },
      uRes: { value: new T.Vector2(1, 1) },
      uWeb: { value: cracks() },
      uCast: { value: ground.map },
      uAt: { value: new T.Vector3(...ground.at, 1 / ground.span) },
      uSun: vec(sun),
      uDeep: { value: [new T.Vector3(188, -137, 0), new T.Vector3(322, -390, 1)] },
    },
    vertexShader:
      'attribute vec3 color;varying vec3 w;varying float k;void main(){w=position;k=color.r;vec4 mvPosition=viewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mvPosition;}',
    fragmentShader: `uniform sampler2D uWorld,uWeb,uCast;uniform vec2 uRes;uniform vec3 uAt,uSun,uDeep[2];varying vec3 w;varying float k;
    void main(){
      vec3 v=w-cameraPosition;float far=length(v);v/=far;
      vec4 sunny=texture2D(uCast,(w.xz-uAt.xy)*uAt.z);vec3 top=texture2D(uWeb,w.xz/11.).rgb,wide=texture2D(uWeb,w.zx/67.+.3).rgb;
      float swept=sunny.a,edge=(k-.5)*60.,near=exp(-far/60.);
      float frost=clamp(smoothstep(.26,.36,wide.b+.35*top.b)*(1.-swept)*.8+smoothstep(7.,0.,edge+6.*wide.b),0.,1.);
      // What stands above, seen in the ice: a little unrest close by, streaks where it is scratched
      vec2 q=gl_FragCoord.xy/uRes;q.y=1.-q.y;
      vec2 ripple=(vec2(wide.g,wide.b)-.12)*.010+(top.rg-.1)*.012*near;q+=ripple;
      vec3 up=texture2D(uWorld,q).rgb*.5+.25*(texture2D(uWorld,q+vec2(0.,.0045)).rgb+texture2D(uWorld,q-vec2(0.,.0045)).rgb);up=pow(up,vec3(2.2));
      float c=max(-v.y,0.),mirror=(.42+.58*pow(1.-c,3.5))*(1.-.55*top.r*near);
      // Down into it: the ray bends at the surface, so that near and far cracks slide past each other
      vec3 r=refract(v,vec3(0.,1.,0.),.763);vec2 slip=r.xz/-r.y;vec3 deep=vec3(.0015,.013,.011)+vec3(.004,.035,.028)*wide.b;float dim=1.;
      for(int i=0;i<4;i++){float d=.15+float(i*i)*.75;vec2 at=(w.xz+slip*d)/(52.-float(i)*7.)+float(i)*.37;vec3 l=texture2D(uWeb,at).rgb;deep+=dim*(vec3(.20,.42,.36)*l.g*l.g+vec3(.02,.09,.075)*l.g+vec3(.004,.030,.024)*l.b)*(.3+.7*sunny.r);dim*=.55;}
      // Two old rovers frozen in below the lane, headlamps still on
      for(int i=0;i<2;i++){vec2 e=w.xz+slip*1.5-uDeep[i].xy,b=abs(e)-vec2(1.9,1.05);float g=dot(e-vec2(2.6,0.),e-vec2(2.6,0.)),l=length(vec2(e.x-1.9,abs(e.y)-.7));
        deep*=1.-.8*smoothstep(.35,-.15,max(b.x,b.y));deep+=vec3(1.,.66,.30)*(.34*exp(-g/9.)+.05*exp(-g/70.)+1.6*exp(-l*l*14.));}
      vec3 h=reflect(v,vec3(0.,1.,0.));float s=max(dot(h,uSun),0.);
      vec3 col=mix(deep,up,mirror)+vec3(1.,.80,.70)*(pow(s,900.)*3.+pow(s,60.)*(.10+.5*top.r+.25*wide.b))*sunny.r;
      vec3 snow=(vec3(.03,.12,.105)+vec3(1.0,.72,.66)*sunny.r*.55)*(.72+.5*top.b);
      col=mix(col,snow,frost*.92);
      gl_FragColor=vec4(pow(col,vec3(.4545)),1.);}`,
  })
// The upside-down picture: the same scene and shaders at half size, drawn first and copied from the canvas, as post.js does.
function mirrored(m, u) {
  const eye = new T.PerspectiveCamera(),
    size = new T.Vector2()
  eye.matrixAutoUpdate = true
  let copy
  const draw = (view, t) => {
    const { gl, cam, scene, sky } = view
    gl.getDrawingBufferSize(size)
    const lean = view.graphics?.level > 6 ? 2 : 1,
      W = size.x >> lean,
      H = size.y >> lean,
      pr = gl.getPixelRatio(),
      U = m.mesh.material.uniforms
    if (!copy || copy.image.width !== W || copy.image.height !== H) {
      copy?.dispose()
      copy = new T.FramebufferTexture(W, H)
      copy.minFilter = copy.magFilter = T.LinearFilter
      U.uWorld.value = copy
    }
    U.uRes.value.copy(size)
    eye.position.set(cam.position.x, 2 * m.level - cam.position.y, cam.position.z)
    eye.quaternion.set(-cam.quaternion.x, cam.quaternion.y, -cam.quaternion.z, cam.quaternion.w)
    eye.projectionMatrix.copy(cam.projectionMatrix)
    eye.projectionMatrixInverse.copy(cam.projectionMatrixInverse)
    const off = [m.mesh]
    for (const k of view.cars) off.push(k.shade, k.sunShadow)
    if (lean > 1) for (const o of scene.children) if (/^(rock|plate|steel)$/.test(o.name)) off.push(o)
    const was = off.map((o) => o.visible)
    for (const o of off) o.visible = false
    u.wBend.value *= -1
    gl.setViewport(0, 0, W / pr, H / pr)
    if (!view.noSky) sky.draw(eye, t)
    gl.render(scene, eye)
    gl.copyFramebufferToTexture(copy)
    u.wBend.value *= -1
    off.forEach((o, i) => (o.visible = was[i]))
    gl.setViewport(0, 0, size.x / pr, size.y / pr)
    gl.clear()
  }
  draw.dispose = () => copy?.dispose()
  return draw
}

// The top of the dust: long swells that catch a low sun, seen only at a slant and gone close by.
let swells
function rolling() {
  if (swells) return swells
  const N = 128,
    d = new Uint8Array(N * N * 4),
    r = random(77),
    G = [4, 8, 16, 32].map((n) => [n, Float32Array.from({ length: n * n }, () => r() * 2 - 1)])
  for (let j = 0, o = 0; j < N; j++)
    for (let i = 0; i < N; i++, o += 4) {
      let h = 0,
        k = 0.55
      for (const [n, t] of G) {
        const u = (i / N) * n,
          v = (j / N) * n,
          a = u | 0,
          b = v | 0,
          x = smooth(0, 1, u - a),
          y = smooth(0, 1, v - b),
          q = (m, l) => t[(l % n) * n + (m % n)]
        h += k * lerp(lerp(q(a, b), q(a + 1, b), x), lerp(q(a, b + 1), q(a + 1, b + 1), x), y)
        k *= 0.55
      }
      d[o] = 127 + 110 * clamp(h, -1, 1)
      d[o + 3] = 255
    }
  swells = new T.DataTexture(d, N, N)
  swells.wrapS = swells.wrapT = T.RepeatWrapping
  swells.magFilter = T.LinearFilter
  swells.minFilter = T.LinearMipmapLinearFilter
  swells.generateMipmaps = true
  swells.needsUpdate = true
  return swells
}
const premixed = {
  transparent: true,
  depthWrite: false,
  blending: T.CustomBlending,
  blendSrc: T.OneFactor,
  blendDst: T.OneMinusSrcAlphaFactor,
}
// Where a kart breaks through the top of the dust: x, z, heading and age of the last eight times. The surface parts there and closes again,
// and a few soft puffs are thrown up.
const PARTED = 8
function splashes(Y) {
  const at = Array.from({ length: PARTED }, () => new T.Vector4(0, 0, 0, 99)),
    born = new Float32Array(PARTED).fill(-99),
    was = []
  let n = 0,
    last = 0
  return {
    at,
    tick(t, race) {
      if (t < last) {
        born.fill(-99)
        was.length = 0
      }
      last = t
      if (race)
        for (let i = 0; i < 6; i++) {
          const k = i ? race.cars[i - 1] : race.player
          if (!k) break
          const under = k.y + 0.5 < Y
          if (was[i] !== undefined && was[i] !== under) {
            at[n].set(k.x, k.z, k.a, 0)
            born[n] = t
            n = (n + 1) % PARTED
          }
          was[i] = under
        }
      for (let i = 0; i < PARTED; i++) at[i].w = t - born[i]
    },
  }
}
function puffs(Y, sun, mist, parted) {
  const N = 16,
    g = new T.BufferGeometry(),
    rnd = random(41),
    p = []
  for (let i = 0; i < PARTED * N; i++) p.push((i / N) | 0, rnd() * 2 - 1, rnd())
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  const m = new T.Points(
    g,
    new T.ShaderMaterial({
      ...premixed,
      name: 'sea',
      uniforms: {
        uAt: { value: parted },
        sun: vec(sun),
        A: vec(mist.away),
        B: vec(mist.sun),
        q: { value: new T.Vector2(Y, mist.haze[2]) },
      },
      vertexShader: `uniform vec4 uAt[${PARTED}];uniform vec3 sun,A,B;uniform vec2 q;varying vec4 tint;
      void main(){vec4 e=uAt[int(position.x+.5)];float a=e.w,s=position.y,r=position.z,go=1.-exp(-a*1.7);vec2 f=vec2(sin(e.z),-cos(e.z));
        vec2 o=e.xy+f*((fract(r*7.3)*16.-4.)+go*6.)+vec2(-f.y,f.x)*sign(s)*(1.2+abs(s)*1.6+go*(1.5+3.5*fract(r*3.1)));
        vec3 w=vec3(o.x,q.x+.2+go*(.8+3.4*r)-a*a*.10,o.y),v=normalize(w-cameraPosition);
        vec4 mvPosition=viewMatrix*vec4(w,1.);gl_Position=projectionMatrix*mvPosition;
        tint=vec4(mix(A,B,pow(max(0.,dot(v,sun)*.5+.5),q.y))*1.25,.42*smoothstep(0.,.12,a)*pow(max(0.,1.-a/3.6),1.5)*smoothstep(3.,14.,length(w-cameraPosition)));
        gl_PointSize=a>3.6?0.:min(260.,(2.2+go*5.)*620.*projectionMatrix[1][1]/gl_Position.w);if(a>3.6)gl_Position=vec4(2.,2.,2.,1.);}`,
      fragmentShader:
        'varying vec4 tint;void main(){vec2 c=gl_PointCoord*2.-1.;float r=dot(c,c);if(r>1.)discard;float k=tint.a*(1.-r)*(1.-r);gl_FragColor=vec4(pow(tint.rgb*(1.-.35*c.y),vec3(.4545))*k,k);}',
    })
  )
  m.name = 'puffs'
  m.renderOrder = 7
  m.userData.raw = true
  return m
}
function seaOfDust(c, Y, sun, mist, time, parted) {
  const g = new T.PlaneGeometry(1100, 1100, 60, 60)
  g.rotateX(-PI / 2)
  g.translate(c.center.x, Y + 0.9, c.center.z)
  const m = new T.Mesh(
    g,
    new T.ShaderMaterial({
      ...premixed,
      side: T.DoubleSide,
      name: 'sea',
      uniforms: {
        uTime: time,
        map: { value: rolling() },
        sun: vec(sun),
        A: vec(mist.away),
        B: vec(mist.sun),
        glow: { value: mist.haze[2] },
        uAt: { value: parted },
      },
      vertexShader:
        'varying vec3 w;void main(){w=position;vec4 mvPosition=viewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mvPosition;}',
      fragmentShader: `uniform sampler2D map;uniform float uTime,glow;uniform vec3 sun,A,B;uniform vec4 uAt[${PARTED}];varying vec3 w;
      float h(vec2 p){return texture2D(map,p/170.+uTime*vec2(.0011,.0004)).r*1.+texture2D(map,p.yx/61.-uTime*.0013).r*.45+texture2D(map,p/21.+uTime*.004).r*.14;}
      void main(){vec3 v=w-cameraPosition;float l=length(v);v/=l;vec2 s=normalize(sun.xz);float a=h(w.xz),d=(h(w.xz+s*2.6)-a)*3.4,g=pow(max(0.,dot(v,sun)*.5+.5),glow);
        vec3 c=mix(A,B,g)*(1.+1.5*clamp(-d,-.55,1.)+.5*(a-.8));float k=smoothstep(8.,60.,l)*smoothstep(.0,.05,abs(v.y)+.02)*smoothstep(520.,300.,l)*(.40+.45*smoothstep(.55,1.1,a));
        for(int i=0;i<${PARTED};i++){float t=uAt[i].w;if(t>5.)continue;vec2 f=vec2(sin(uAt[i].z),-cos(uAt[i].z)),q=w.xz-uAt[i].xy;float o=abs(dot(q,vec2(-f.y,f.x))),e=dot(q,f)-3.,
          W=(1.6+3.6*(1.-exp(-t*1.3)))*(1.-.6*smoothstep(2.,5.,t)),n=exp(-e*e/150.)*smoothstep(5.,2.4,t);k*=1.-.9*n*exp(-pow(o/W,4.));c*=1.+1.1*n*exp(-pow((o-W*1.35)/(.7+.3*t),2.));}
        gl_FragColor=vec4(pow(c,vec3(.4545))*k,k);}`,
    })
  )
  m.name = 'sea'
  m.renderOrder = 6
  m.userData.raw = true
  return m
}
// What the same dust does to the sky: a band of dusk around the horizon, bright where the sun stands. Drawn right after the stars.
function afterglow(sun, mist) {
  const g = new T.PlaneGeometry(2, 2),
    m = new T.Mesh(
      g,
      new T.ShaderMaterial({
        ...premixed,
        uniforms: {
          sun: vec(sun),
          A: vec(mist.away),
          B: vec(mist.sun),
          q: { value: new T.Vector4(...mist.haze) },
        },
        vertexShader: `varying vec3 ray;void main(){vec4 p=vec4(position.xy,1.,1.);ray=transpose(mat3(viewMatrix))*vec3((p.x+projectionMatrix[2][0])/projectionMatrix[0][0],(p.y+projectionMatrix[2][1])/projectionMatrix[1][1],-1.);gl_Position=vec4(p.xy,.99999,1.);}`,
        fragmentShader: `uniform vec3 sun,A,B;uniform vec4 q;varying vec3 ray;
      void main(){vec3 v=normalize(ray);float t=q.x*q.y*7./(max(v.y,0.)+.045),b=dot(v,sun)*.5+.5,g=pow(max(b,0.),q.z);float k=1.-exp(-t);
        vec3 c=mix(A*.8,B,g)*k+B*(.22*pow(max(b,0.),90.)+.6*pow(max(b,0.),1200.));gl_FragColor=vec4(pow(c,vec3(.4545)),k*.92);}`,
      })
    )
  m.frustumCulled = false
  m.renderOrder = -2
  m.name = 'afterglow'
  m.userData.far = true
  return m
}

// A comet that has come apart: eleven heads in a row, every tail blown straight away from the sun, the dust in a slow curve, the gas in a line.
const round = Math.round
// One body broken into pieces: seeds in a unit ball, each piece what lies nearest to its seed. A piece is [seed, r(direction)], where r gives
// the distance to its surface, the way that surface faces, and whether it is old crust or a fresh break.
function broken(rnd, n, squash = 0.86) {
  const seeds = []
  while (seeds.length < n) {
    const p = [rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1]
    if (dot(p, p) < 0.8 && seeds.every((q) => hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) > 0.4))
      seeds.push(p)
  }
  return seeds.map((s, k) => {
    const walls = seeds
      .filter((q) => q !== s)
      .map((q) => {
        const d = [q[0] - s[0], q[1] - s[1], q[2] - s[2]],
          l = hypot(...d)
        return [d.map((v) => v / l), l / 2]
      })
    // The faces are blended where they meet, so that an edge is a worn bevel and not a row of teeth
    // The faces are blended where they meet, so that an edge is a worn bevel and not a row of teeth
    const [x, y, z] = s,
      ss = dot(s, s),
      R = new Float64Array(walls.length)
    return [
      s,
      ([a, b, c]) => {
        const e = x * a + y * b + z * c,
          out = sqrt(e * e - ss + 1) - e
        let r0 = out
        for (let i = 0; i < walls.length; i++) {
          const [d, l] = walls[i],
            f = a * d[0] + b * d[1] + c * d[2],
            r = (R[i] = f > 0.05 ? l / f : 9)
          if (r < r0) r0 = r
        }
        let w = 0,
          crust = 0,
          nx = 0,
          ny = 0,
          nz = 0
        for (let i = 0; i <= walls.length; i++) {
          const own = i === walls.length,
            r = (own ? out : R[i]) - r0
          if (r > 0.2) continue
          const f = exp(-r * 26),
            d = own ? [x + a * out, y + b * out, z + c * out] : walls[i][0]
          w += f
          if (own) crust = f
          nx += d[0] * f
          ny += d[1] * f
          nz += d[2] * f
        }
        const r = r0 - Math.log(w) / 26,
          l = 1 / hypot(nx, ny, nz)
        return {
          r,
          n: [nx * l, ny * l, nz * l],
          crust: crust / w > 0.5,
          deep: hypot(x + a * r, y + b * r, z + c * r),
        }
      },
    ]
  })
}
// Puts a piece into a skin. at: where its middle goes, size: metres per unit, turn: a rotation of a vector. shade(p,n,crust,deep)
function chip(skin, [s, reach], at, size, turn, shade, U = 20, V = 30) {
  const nor = [],
    k = s[0] * 9
  skin.sheet(
    U + 1,
    V + 1,
    (i, j) => {
      const t = (i / U) * PI,
        f = (-(j % V) / V) * TAU,
        u = [sin(t) * cos(f), cos(t), sin(t) * sin(f)],
        h = reach(u),
        r =
          h.r *
          (1 +
            0.05 * noise(u[0] * 4 + k, u[1] * 4 + u[2] * 3) +
            0.02 * noise(u[0] * 13, u[1] * 13 + u[2] * 9)),
        q = turn(u),
        n = turn(h.n)
      return [
        at[0] + q[0] * r * size,
        at[1] + q[1] * r * size,
        at[2] + q[2] * r * size,
        (j / V) * max(1, Math.round(size * 0.35)),
        (i / U) * size * 0.2,
        n,
        h.crust,
        h.deep,
      ]
    },
    (p, n) =>
      shade(
        p,
        [0, 1, 2].map((i) => n[i] * 0.35 + p[5][i] * 0.65),
        p[6],
        p[7]
      ),
    { wrap: true, out: () => at }
  )
}
const turned = (a, b) => {
  const c = cos(a),
    s = sin(a),
    d = cos(b),
    e = sin(b)
  return ([x, y, z]) => {
    const X = c * x + s * z,
      Z = c * z - s * x
    return [X, d * y - e * Z, e * y + d * Z]
  }
}
// The curtain that an impact throws up where there is no air: a cone of grains, every one on its own arc. at: [x,y,z,age]
function curtains(at, sun, lit, shade) {
  const N = 1500,
    g = new T.BufferGeometry(),
    rnd = random(77),
    p = []
  for (let i = 0; i < at.length * N; i++) p.push((i / N) | 0, rnd() * TAU, rnd())
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  const m = new T.Points(
    g,
    new T.ShaderMaterial({
      ...premixed,
      name: 'curtain',
      uniforms: { uHit: { value: at }, sun: vec(sun), A: vec(shade), B: vec(lit) },
      vertexShader: `uniform vec4 uHit[${at.length}];uniform vec3 sun,A,B;varying vec4 tint;
      void main(){vec4 e=uHit[int(position.x+.5)];float a=e.w,f=position.y,r=position.z,q=fract(r*37.7),up=.78+.22*fract(r*91.3)+.06*sin(f*7.),v=(5.+17.*r)*(.85+.25*sin(f*11.+e.x));
        vec3 d=vec3(cos(f)*cos(up),sin(up),sin(f)*cos(up)),w=e.xyz+d*(1.5+v*a)-vec3(0.,1.55*a*a,0.);float low=smoothstep(e.y-1.,e.y+1.2,w.y);
        vec4 mvPosition=viewMatrix*vec4(w,1.);gl_Position=projectionMatrix*mvPosition;
        tint=vec4(mix(A,B,.35+.65*smoothstep(-.6,.7,dot(vec3(cos(f),.3,sin(f)),sun))),(q>.93?.075:.30+.55*q)*smoothstep(0.,.08,a)*smoothstep(7.,2.5,a)*low*smoothstep(3.,14.,length(w-cameraPosition)));
        gl_PointSize=a>7.?0.:min(q>.93?150.:16.,(q>.93?1.6+a*1.3:.10+.22*q*q+a*.035)*620.*projectionMatrix[1][1]/gl_Position.w);if(a>7.)gl_Position=vec4(2.,2.,2.,1.);}`,
      fragmentShader:
        'varying vec4 tint;void main(){vec2 c=gl_PointCoord*2.-1.;float r=dot(c,c);if(r>1.)discard;float k=tint.a*(1.-r)*(1.-r);gl_FragColor=vec4(pow(tint.rgb*(1.-.3*c.y),vec3(.4545))*k,k);}',
    })
  )
  m.frustumCulled = false
  m.name = 'puffs'
  m.renderOrder = 7
  m.userData.raw = true
  return m
}
// Beds of rock, drawn per pixel by height: each layer its own tone, seams and thin cracks between them
const LAYER = 2.9,
  layer = (x, y, z) => (y + 60 + 1.1 * sin(x * 0.031) * sin(z * 0.027)) / LAYER
const strata = (tones) => ({
  name: 'strata',
  uniforms: { uBed: { value: tones.map((t) => new T.Vector3(...t)) } },
  head: 'uniform vec3 uBed[5];\n',
  paint: `
  {float q=(vOn.y+60.+1.1*sin(vOn.x*.031)*sin(vOn.z*.027)+.35*(wide.g/max(mean.g,.01)-1.))/${LAYER},f=fract(q);int i=int(mod(floor(q),5.)),j=int(mod(floor(q)+1.,5.));
  diffuseColor.rgb*=mix(uBed[i],uBed[j],smoothstep(.90,1.,f))*(1.-.30*smoothstep(.10,.0,abs(f-.37))-.22*smoothstep(.06,.0,abs(f-.68)))*(1.-.5*smoothstep(.84,.94,f)*smoothstep(1.,.95,f));}`,
})
// Rock faces beside the road, in ledges, with gullies and an uneven crest. rows: [side, from, to, height, metres beyond the rail, lean].
// shade(p,n,t) gets how far up the face it is, over 1 on its back
function flank(skin, c, ground, rows, shade) {
  const R = 17
  rows.forEach(([q, a, b, h, gap = 3, lean = 0.5], k) => {
    const n = Math.round((b - a) / 2.5),
      e = k * 7.3
    skin.sheet(
      n + 1,
      R + 4,
      (i, j_) => {
        const j = q > 0 ? j_ : R + 3 - j_,
          s = a + ((b - a) * i) / n,
          way = smooth(a - 1, a + 26, s) * smooth(b + 1, b - 26, s),
          t = min(1, j / R),
          back = max(0, j - R),
          foot = c.road.limit(s, q) + gap + (1 - way) * 5,
          f = c.at(s, q * foot)
        const H =
            h *
            (0.82 + 0.6 * noise(s * 0.04, e) + 0.26 * noise(s * 0.13, e + 3) + 0.1 * noise(s * 0.41, e + 5)) *
            way,
          y = f.y - 1 + H * t,
          g = c.at(s, q * (foot + H * lean * t)),
          m = layer(g.x, y, g.z),
          d = m - floor(m),
          ledge = (d < 0.8 ? d / 0.8 : (1 - d) / 0.2) - 0.5
        const o = max(
            foot - 0.3,
            foot +
              H * lean * (t * 0.75 + 0.25 * t * t) +
              way *
                smooth(0, 0.08, t) *
                (1.9 * ledge +
                  (3.2 * noise(s * 0.085, e) + 1.7 * noise(s * 0.24, t * 1.6 + e)) * (0.35 + 0.8 * t) +
                  0.7 * noise(s * 0.62, y * 0.35))
          ),
          p = c.at(s, q * (o + [0, 1.6, 9, 24][back])),
          low = ground.height(p.x, p.z) - 1.2
        return [
          p.x,
          back > 2 ? low : back > 1 ? lerp(low, max(low, y), 0.62) : max(low, y + (back ? 0.4 : 0)),
          p.z,
          s / 9,
          (H * t + back * 4) / 9,
          t + back,
          f.x,
          f.z,
        ]
      },
      (p, n) => shade(p, n, p[5]).map((v) => v * (0.84 + 0.3 * fbm(p[0] * 0.07 + p[2] * 0.05, p[1] * 0.11))),
      { out: (p) => [p[0] * 2 - p[6], p[1] - 60, p[2] * 2 - p[7]] }
    )
  })
}
// Pitted blocks, half in the ground or (foot over 0) on a broad stump of layered rock: what lies under a block is not worn away with the rest.
// Three shapes for all of them, turned and stretched. Their light is worked out per pixel, so the colours carry the normal
function shapes(rnd, n = 3) {
  return Array.from({ length: n }, () => {
    const s = new Skin()
    s.bright = []
    body(s, [0, 0, 0], [1.25, 0.95, 1.08], {
      seed: rnd() * 40,
      rough: 0.15,
      U: 30,
      V: 44,
      scale: 0.6,
      pits: [...pits(rnd, 3, 0.45, 0.62, 0.3), ...pits(rnd, 20, 0.12, 0.32, 0.4)],
      shade: (p, n, b) => {
        s.bright.push(b)
        return n
      },
    })
    return s
  })
}
function fallen(stump, cap, shape, ground, rnd, x, z, r, foot, shade) {
  const y = ground.height(x, z) - 1.2,
    e = rnd() * 40,
    h = r * foot,
    a = rnd() * TAU,
    C = cos(a),
    D = sin(a),
    up = (0.9 + 0.25 * rnd()) * (rnd() < 0.5 ? -1 : 1),
    wide = 0.9 + 0.3 * rnd(),
    o = cap.p.length / 3,
    Y = y + h + r * (foot ? 0.6 : 0.34)
  if (foot)
    stump.sheet(
      17,
      33,
      (i, j) => {
        const t = i / 16,
          f = (-(j % 32) / 32) * TAU,
          Y = y + t * h * 1.25,
          m = layer(x, Y, z),
          d = m - floor(m),
          w =
            r *
            (1.42 - 0.62 * t + 0.3 * smooth(0.3, 0, t)) *
            (1 +
              0.08 * ((d < 0.8 ? d / 0.8 : (1 - d) / 0.2) - 0.5) +
              0.26 * noise(cos(f) * 1.7 + e, sin(f) * 1.7 + t * 0.9) +
              0.1 * noise(cos(f) * 5 + e, sin(f) * 5 + t * 3))
        return [x + cos(f) * w, Y, z + sin(f) * w, (Math.round(r * 0.7) * j) / 32, (t * h) / 9, t]
      },
      (p, n) => shade(p, n, p[5]),
      { wrap: true, out: (p) => [x, p[1] - r * 0.4, z] }
    )
  // Turned upside down it is a half turn about x as well, so that the faces keep looking outward
  const q = up < 0 ? -1 : 1
  for (let i = 0; i < shape.p.length; i += 3) {
    const X = shape.p[i] * wide * r,
      H = shape.p[i + 1] * up * r,
      Z = shape.p[i + 2] * q * r,
      g = shape.c[i] / wide,
      v = shape.c[i + 1] / up,
      w = shape.c[i + 2] * q,
      l = 1 / hypot(g, v, w),
      open =
        (0.62 + 0.38 * smooth(-0.1, 0.6, (Y + H - y - 1.2) / r)) * (1 + 0.12 * shape.bright[i / 3]) * l * 0.5
    cap.p.push(x + X * C - Z * D, Y + H, z + X * D + Z * C)
    cap.c.push((g * C - w * D) * open + 0.5, v * open + 0.5, (g * D + w * C) * open + 0.5)
  }
  for (const u of shape.u) cap.u.push(u)
  for (const k of shape.i) cap.i.push(k + o)
  ground.stamp(x, z, r * 1.15, h + r)
}
// Sunlight in floating ice crystals: the ring of 22 degrees around the sun, the two mock suns beside it, a pillar, and a glow along the horizon
function halo(sun, power = 1) {
  const h = unit(sun),
    x = unit([-h[2], 0, h[0]]),
    y = [-x[2] * h[1], x[2] * h[0] - x[0] * h[2], x[0] * h[1]],
    g = new T.BufferGeometry(),
    n = 12,
    p = [],
    u = [],
    ix = []
  for (let j = 0; j <= n; j++)
    for (let i = 0; i <= n; i++) {
      const a = ((i / n) * 2 - 1) * 1.05,
        b = lerp(-0.35, 0.95, j / n)
      p.push(...h.map((v, o) => v + x[o] * Math.tan(a * 0.9) + y[o] * Math.tan(b * 0.9)))
      u.push(a, b)
      if (i < n && j < n) {
        const o = j * (n + 1) + i
        ix.push(o, o + 1, o + n + 2, o, o + n + 2, o + n + 1)
      }
    }
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  g.setIndex(ix)
  const m = new T.Mesh(
    g,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      blending: T.AdditiveBlending,
      uniforms: { h: vec(h), power: { value: power } },
      vertexShader:
        'varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=p.xyww;gl_Position.z*=.99998;}',
      fragmentShader: `uniform vec3 h;uniform float power;varying vec3 d;void main(){vec3 v=normalize(d);float a=acos(clamp(dot(v,h),-1.,1.)),up=asin(v.y)-asin(h.y),side=abs(atan(v.x*h.z-v.z*h.x,v.x*h.x+v.z*h.z));
      vec3 e=(vec3(a)-vec3(.379,.384,.390))/vec3(.022,.026,.031),ring=exp(-max(e,0.)*1.0)*smoothstep(-1.1,.1,e);
      vec3 c=ring*(.20+.16*smoothstep(.1,.38,up))*vec3(1.,.93,.86);                                                                  // brighter at the top
      vec3 q=(vec3(side)-vec3(.388,.394,.402))/vec3(.018,.024,.036);c+=exp(-max(q,0.)*1.1)*smoothstep(-1.3,.1,q)*exp(-up*up/.0011)*vec3(1.1,.92,.74)*.85;   // mock suns
      c+=vec3(1.,.90,.74)*(.0045/(a*a+.0045)*.62+.13*exp(-a*3.4));                                                                   // glow
      c+=vec3(1.,.84,.62)*exp(-side*side/.0009)*exp(-abs(up)*5.5)*.42;                                                               // pillar
      c+=vec3(.95,.97,1.)*.10*exp(-up*up/.0005)*smoothstep(1.0,.3,side)*smoothstep(.02,.1,side);                                     // the band through both
      c+=vec3(.60,.72,.92)*.10*exp(-max(v.y,0.)*7.)*smoothstep(1.1,.3,side);
      gl_FragColor=vec4(pow(c*power*smoothstep(1.02,.6,side)*smoothstep(.93,.6,a),vec3(.7)),1.);}`,
    })
  )
  m.frustumCulled = false
  m.renderOrder = -1
  m.name = 'halo'
  m.userData.far = true
  m.userData.raw = true
  return m
}
function comet(sun, at) {
  const h = unit(at),
    k = dot(sun, h),
    x = unit(h.map((v, i) => v * k - sun[i])),
    y = [h[1] * x[2] - h[2] * x[1], h[2] * x[0] - h[0] * x[2], h[0] * x[1] - h[1] * x[0]],
    up = y[1] < 0 ? -1 : 1
  const g = new T.BufferGeometry(),
    q = [
      [-0.7, -0.62],
      [2.1, -0.62],
      [2.1, 0.95],
      [-0.7, 0.95],
    ]
  g.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      q.flatMap(([a, b]) => h.map((v, i) => v + x[i] * a + y[i] * b * up)),
      3
    )
  )
  g.setAttribute('uv', new T.Float32BufferAttribute(q.flat(), 2))
  g.setIndex([0, 1, 2, 0, 2, 3])
  const m = new T.Mesh(
    g,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      blending: T.AdditiveBlending,
      vertexShader:
        'varying vec2 q;void main(){q=uv;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=p.xyww;gl_Position.z*=.99999;}',
      fragmentShader: `varying vec2 q;void main(){vec3 c=vec3(0.);
      for(int i=0;i<11;i++){float f=float(i),e=f-4.;vec2 d=q-vec2(e*.052+.008*sin(f*5.1),e*.024+.004*sin(f*3.7));
        float b=i==4?1.:.16+.30*fract(sin(f*12.99)*43.7),r=length(d);
        c+=b*vec3(1.,.95,.84)*(.00012/(r*r+.00005)+.0042/(r+.012)*exp(-r*5.));
        if(d.x<=0.)continue;
        float v=d.y-.13*d.x*d.x,w=.010+.115*d.x,s=v/w,a=exp(-s*s*1.5)*exp(-d.x*(i==4?1.25:2.6))*smoothstep(0.,.02,d.x)*.030/(.055+d.x);
        a*=.80+.20*sin(s*9.+f*2.)*smoothstep(.05,.4,d.x);
        c+=b*a*vec3(1.,.91,.74)*3.4;
        if(i==4){float n=(d.y+.045*d.x+.006*sin(d.x*17.))/(.006+.022*d.x);c+=vec3(.36,.60,.82)*exp(-n*n)*exp(-d.x*1.1)*smoothstep(0.,.03,d.x)*(.42+.10*sin(d.x*41.+sin(d.x*13.)*2.));}
      }
      vec2 o=smoothstep(vec2(-.7,-.62),vec2(-.45,-.4),q)*smoothstep(vec2(2.1,.95),vec2(1.6,.6),q);gl_FragColor=vec4(c*o.x*o.y,1.);}`,
    })
  )
  m.frustumCulled = false
  m.renderOrder = -1
  m.name = 'comet'
  m.userData.far = true
  return m
}

// Vapour from open ice: soft puffs that rise, widen and thin out. Rows of [foot, direction, reach].
function vapour(list, time, cold, warm) {
  const N = 30,
    g = new T.BufferGeometry(),
    rnd = random(9),
    p = [],
    d = [],
    s = []
  for (const [a, e, l] of list)
    for (let i = 0; i < N; i++) {
      p.push(...a)
      d.push(...e.map((v) => v * l))
      s.push(i / N, rnd() * 2 - 1, rnd() * 2 - 1)
    }
  for (const [k, v] of [
    ['position', p],
    ['go', d],
    ['seed', s],
  ])
    g.setAttribute(k, new T.Float32BufferAttribute(v, 3))
  const m = new T.Points(
    g,
    new T.ShaderMaterial({
      ...premixed,
      uniforms: { uTime: time, cold: vec(cold), warm: vec(warm) },
      vertexShader: `attribute vec3 go,seed;uniform float uTime;varying float k;varying vec2 q;
      void main(){float a=fract(seed.x+uTime*.045),u=pow(a,.72),l=length(go);vec3 w=position+go*u+vec3(seed.y,seed.y*seed.z*.5,seed.z)*l*.16*a+vec3(.10,0.,.03)*l*a*a;
        vec4 mvPosition=viewMatrix*vec4(w,1.);gl_Position=projectionMatrix*mvPosition;q=seed.yz;k=smoothstep(0.,.05,a)*pow(1.-a,1.6)*.30;
        gl_PointSize=min(300.,l*(.05+.34*u)*620.*projectionMatrix[1][1]/gl_Position.w);}`,
      fragmentShader:
        'uniform vec3 cold,warm;varying float k;varying vec2 q;void main(){vec2 c=gl_PointCoord*2.-1.;float r=dot(c,c);if(r>1.)discard;float a=k*(1.-r)*(1.-r)*(1.+.3*sin(c.x*4.+q.x*9.)*sin(c.y*5.+q.y*7.));gl_FragColor=vec4(mix(cold,warm,smoothstep(-.6,.9,c.x))*a,a);}',
    })
  )
  m.name = 'vapour'
  m.renderOrder = 5
  m.frustumCulled = false
  m.userData.raw = true
  return m
}

// Hull plating: seams, rivets and runs of soot. Four panels each way, repeats.
let plating
function plates() {
  if (plating) return plating
  const N = 512,
    g = Object.assign(document.createElement('canvas'), { width: N, height: N }).getContext('2d'),
    r = random(2208),
    Q = N / 4
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 4; j++) {
      const x = i * Q,
        y = j * Q,
        v = (196 + r() * 40) | 0
      g.fillStyle = `rgb(${v},${v},${v + 4})`
      g.fillRect(x, y, Q, Q)
      for (let k = 0; k < 16; k++) {
        g.fillStyle = `rgba(${r() < 0.6 ? '20,16,14' : '255,255,255'},${0.03 + r() * 0.07})`
        g.fillRect(x + r() * Q, y + r() * Q, 4 + r() * 60, 1 + r() * 4)
      }
      if (r() < 0.4) {
        g.strokeStyle = 'rgba(30,28,30,.55)'
        g.lineWidth = 2
        g.strokeRect(x + 22 + r() * 20, y + 24 + r() * 16, 40 + r() * 24, 34 + r() * 20)
      }
      g.fillStyle = 'rgba(25,24,28,.8)'
      g.fillRect(x, y, Q, 3)
      g.fillRect(x, y, 3, Q)
      g.fillStyle = 'rgba(255,255,255,.35)'
      g.fillRect(x + 3, y + 3, Q - 3, 1.5)
      g.fillRect(x + 3, y + 3, 1.5, Q - 3)
      g.fillStyle = 'rgba(40,38,42,.7)'
      for (let k = 8; k < Q; k += 12) {
        g.fillRect(x + k, y + 8, 2.5, 2.5)
        g.fillRect(x + 8, y + k, 2.5, 2.5)
        g.fillRect(x + k, y + Q - 7, 2.5, 2.5)
      }
    }
  plating = new T.CanvasTexture(g.canvas)
  plating.wrapS = plating.wrapT = T.RepeatWrapping
  plating.anisotropy = 8
  plating.colorSpace = T.SRGBColorSpace
  return plating
}

const worlds = {
  // Metis, in the shadow of Jupiter. What light there is comes from the ring of sunset ahead and from the karts.
  eclipse(scene, c, time) {
    const from = unit([-0.13, 0.13, -1]),
      rnd = random(311),
      tint = [1, 0.86, 0.76]
    const glow = (n, k = 1) => {
      const l = max(0, dot(n, from))
      return [0, 1, 2].map((q) => tint[q] * k * (0.42 + 1.5 * l * [1.5, 0.75, 0.42][q]))
    }
    const ground = land(c, {
      sun: [0, 1, 0],
      cover: () => 0,
      material: stone(c),
      rise: (x, z, d) =>
        13 * fbm(x * 0.011 + 4, z * 0.011) +
        9 * Math.max(0, noise(x * 0.02, z * 0.02 + 9)) * smooth(30, 80, d) +
        2.4 * fbm(x * 0.06, z * 0.06),
      paint: (x, y, z, n) => {
        const k = 0.85 + 0.3 * fbm(x * 0.05, z * 0.05)
        return glow(n, k)
      },
    })
    const rock = new Skin(),
      spots = []
    for (let k = 0; k < 330; k++) {
      const p = c.at(rnd() * c.len, (rnd() < 0.5 ? -1 : 1) * (16 + rnd() ** 1.8 * 70))
      spots.push([p.x, p.z, 0.4 + rnd() ** 5 * 7])
    }
    boulders(rock, ground, rnd, spots, (p, n, b) => glow(n, 1.1 + b))
    // Rock faces close to the road, for the headlamps. Work lights hang on them
    const crag = new Skin(),
      steel = new Skin(),
      lamps = [],
      hang = []
    const rows = [
      [-1, 214, 322, 11, 3.4, 0.45],
      [1, 352, 452, 12, 3.4, 0.45],
      [-1, 462, 548, 10, 3.4, 0.45],
      [1, 470, 556, 9, 3.4, 0.45],
      [-1, 622, 724, 12, 3.4, 0.45],
      [-1, 852, 1046, 12, 3.4, 0.45],
      [-1, 1082, 1206, 15, 3.4, 0.4],
      [1, 1096, 1190, 13, 3.4, 0.4],
      [-1, 1222, 1312, 12, 3.4, 0.45],
    ]
    for (const [q, a, b, h] of rows)
      for (let s = a + 30, k = 0; s < b - 24; s += 31, k++) {
        const p = c.at(s, q * (c.road.limit(s, q) + 2.4))
        hang.push([p.x, p.y + 4.6, p.z])
        ground.lamp(p.x, p.z, 17)
        bar(steel, [p.x, p.y - 0.8, p.z], [p.x, p.y + 4.7, p.z], 0.1, (n) =>
          [0.1, 0.085, 0.07].map((v) => v * (1.3 + n[1]))
        )
      }
    const warm = (p, n) => {
      const o = [0, 0, 0]
      for (const e of hang) {
        const b = [e[0] - p[0], e[1] - p[1], e[2] - p[2]],
          l = Math.sqrt(b[0] * b[0] + b[1] * b[1] + b[2] * b[2])
        if (l > 30) continue
        const k = (26 * (0.25 + 0.75 * max(0, dot(n, b) / l))) / (6 + l * l)
        o[0] += k * 1.3
        o[1] += k * 0.74
        o[2] += k * 0.32
      }
      return o
    }
    flank(crag, c, ground, rows, (p, n, t) => {
      const a = glow(n, 1.15),
        w = warm(p, n)
      return a.map((v, i) => v + w[i])
    })
    // The station in the crook of the road: four dishes that listen while the planet hides the sun. Floodlit from below
    const [ax, ay, az] = unit([from[0], 0.42, from[2]]),
      U = unit([-az, 0, ax]),
      V = [ay * U[2] - az * U[1], az * U[0] - ax * U[2], ax * U[1] - ay * U[0]],
      white = (p, n) => {
        const l = 0.1 + 0.9 * max(0, -n[1] * 0.55 + 0.45) * exp(-max(0, p[1] - p[5]) * 0.055)
        return [1.42 * l, 1.1 * l, 0.78 * l]
      }
    for (const [s, o, R, h] of c.data.dishes) {
      const f = c.at(s, o),
        y0 = ground.height(f.x, f.z) - 0.6,
        C = [f.x, y0 + h, f.z],
        on = (u, v, d) => [0, 1, 2].map((i) => C[i] + (U[i] * u + V[i] * v) * R + [ax, ay, az][i] * d * R)
      for (const side of [1, -1])
        steel.sheet(
          15,
          73,
          (i, j) => {
            const e = [0, 0.12, 0.16, 0.2, 0.36, 0.4, 0.44, 0.6, 0.64, 0.68, 0.82, 0.86, 0.9, 0.985, 1][i],
              a = ((side * (j % 72)) / 72) * TAU
            return [
              ...on(e * cos(a), e * sin(a), 0.34 * e * e - (side > 0 ? 0.03 : 0)),
              e,
              (i % 3 === 2 && i < 13 ? 0.62 : 1) * (j % 6 ? 1 : 0.66) * (i === 14 ? 1.6 : 1),
              y0,
            ]
          },
          (p, n) => white(p, n).map((v, i) => v * p[4] * (side > 0 ? 0.42 + 0.75 * p[3] ** 1.5 : 0.55)),
          { wrap: true, out: () => on(0, 0, side > 0 ? 3 : -3) }
        )
      for (let k = 0; k < 4; k++) {
        const a = (k * PI) / 2 + 0.7,
          b = on(0.82 * cos(a), 0.82 * sin(a), 0.2)
        bar(steel, b, on(0, 0, 0.92), 0.09, (n) => white([0, b[1], 0, 0, 0, y0], n))
      }
      bar(steel, on(0, 0, 0.86), on(0, 0, 0.99), 0.5, (n) => white([0, C[1], 0, 0, 0, y0], n))
      for (let k = 0; k < 4; k++) {
        const a = (k * PI) / 2 + 0.4,
          b = [f.x + cos(a) * R * 0.42, y0, f.z + sin(a) * R * 0.42]
        bar(steel, b, on(0, 0, -0.05), 0.28, (n) => white([0, y0 + h * 0.4, 0, 0, 0, y0], n))
        bar(
          steel,
          [b[0], y0 + h * 0.42, b[2]],
          [f.x + cos(a + PI / 2) * R * 0.42, y0 + h * 0.42, f.z + sin(a + PI / 2) * R * 0.42],
          0.1,
          (n) => white([0, y0 + h * 0.4, 0, 0, 0, y0], n)
        )
      }
      ground.lamp(f.x, f.z, R * 3.1)
      lamps.push([...on(0, 0, 1.02), 1.5, 1, 0.12, 0.06])
      for (const a of [0.3, 2.4, 4.5])
        lamps.push([f.x + cos(a) * R * 0.8, y0 + 1, f.z + sin(a) * R * 0.8, 2.4, 1, 0.7, 0.34])
    }
    const gear = steel.mesh(new T.MeshBasicMaterial({ vertexColors: true, name: 'steel' }), 'steel')
    gear.userData.raw = true
    // Outside the shadow the big moons are full. Io is a little larger than our own Moon in our sky.
    scene.add(
      ground.mesh,
      rock.mesh(stone(c), 'rock'),
      crag.mesh(
        stone(c, {
          own: strata([
            [1.05, 1, 0.95],
            [0.62, 0.55, 0.5],
            [1.25, 1.16, 1.05],
            [0.8, 0.7, 0.62],
            [0.46, 0.42, 0.4],
          ]),
        }),
        'crag'
      ),
      gear,
      bulbs([...lamps, ...hang.map((p) => [...p, 1.9, 1, 0.62, 0.26])]),
      discs([
        [[0.3, 0.15, 0.95], 0.95, 1.25, 1.08, 0.62],
        [[-0.12, 0.105, 0.99], 0.5, 1.05, 1.0, 0.9],
        [[0.72, 0.17, 0.62], 0.42, 0.72, 0.66, 0.58],
      ])
    )
    return {
      ground,
      day: [0, 0, 0],
      dark: [0.02, 0.012, 0.01],
      glow: [1.25, 0.72, 0.32],
      beam: 4.2,
      bend: 1 / 9000,
      dust: 700,
      rim: [1, 0.4, 0.13, 1],
      from,
    }
  },

  // Valetudo, half a kilometre in radius. A low sun turns the dust to gold and every hollow blue. Loose moonlets drift past,
  // their shadows sweep the road, and the road itself is tied down with cables.
  float(scene, c, time) {
    const sun = unit([-0.8, 0.235, 0.43]),
      rnd = random(77),
      dark = [0.02, 0.045, 0.135],
      lit = daylight(
        sun,
        [1.06, 0.94, 0.78],
        5.6,
        dark.map((x) => x * 2.2)
      ),
      flat = hypot(sun[0], sun[2])
    const tilt = [(sun[0] / sun[1]) * 0.36, (sun[2] / sun[1]) * 0.36]
    const ground = land(c, {
      sun,
      sharp: 16,
      material: stone(c, { tilt, rough: 0.7 }),
      rise: (x, z, d) => 5 * fbm(x * 0.01, z * 0.01 + 2) + 1.6 * fbm(x * 0.05, z * 0.05),
      paint: (x, y, z, n) => lit(n, 1, 1 + 0.25 * fbm(x * 0.03, z * 0.03)),
    })
    const blocks = new Skin(),
      spots = []
    for (let k = 0; k < 520; k++) {
      const p = c.at(rnd() * c.len, (rnd() < 0.5 ? -1 : 1) * (14 + rnd() ** 2.1 * 80))
      spots.push([p.x, p.z, 0.3 + rnd() ** 5 * 7])
    }
    boulders(blocks, ground, rnd, spots, (p, n, b) =>
      lit(n, 1, 0.42 + b * 0.2).map((x, i) => x * [1.05, 0.95, 0.85][i])
    )
    // The tethers
    const steel = new Skin(),
      tips = [],
      grey = (n) => {
        const l = max(0, dot(n, sun))
        return [0, 1, 2].map((q) => [0.62, 0.56, 0.5][q] * l + dark[q] * 1.6)
      }
    for (let s = 14; s < c.len; s += 28)
      for (const q of [-1, 1]) {
        const w = c.road.limit(s, q) + 1.75,
          a = c.at(s, q * w),
          b = c.at(s, q * (w + 1.3)),
          e = c.at(s, q * (w + 10))
        if ([a, b, e].some((p) => c.project(p.x, p.z).d < 11.6)) continue
        const top = [b.x, a.y + 3.5, b.z],
          foot = [e.x, ground.height(e.x, e.z) - 0.2, e.z]
        bar(steel, [a.x, a.y - 0.8, a.z], top, 0.13, grey)
        bar(steel, top, foot, 0.045, grey)
        bar(steel, [foot[0], foot[1] - 0.4, foot[2]], [foot[0], foot[1] + 0.7, foot[2]], 0.34, grey)
        tips.push([top[0], top[1] + 0.12, top[2], 0.62, 0.25, 0.75, 1])
      }
    // One lumpy body, seen eleven times: far away as moons, close by as moonlets. Its light is worked out in the shader, so it can turn.
    const shape = lump(rnd),
      all = [],
      moons = Array.from({ length: 6 }, () => new T.Vector4())
    const skin = (spin, far) =>
      rock(c, 'body', faced(sun, [6.0, 3.45, 1.5], [0.035, 0.09, 0.28], far ? 1.5 : 2.2, spin), {
        options: { fog: false },
        head: FACE,
        body: [PALE, FACED],
      })
    const add = (r, rate, far) => {
      const spin = { value: 0 },
        m = new T.Mesh(shape, skin(spin, far))
      m.scale.setScalar(r)
      m.userData.far = far
      m.userData.raw = true
      m.name = 'moonlet'
      scene.add(m)
      const o = { m, spin, rate }
      all.push(o)
      return o
    }
    const far = [
      [0.4, 430, 95, 92, 0.03],
      [2.75, 430, 72, 50, 0.045],
      [1.75, 470, 84, 62, -0.04],
    ].map(([a, d, y, r, w]) => ({ ...add(r, w, true), a, d, y }))
    // Close ones: [s, side, height, radius, metres it wanders along the road, seconds for that]. Three are passed in mid air; the
    // others stand toward the sun, where their shadows fall on the road.
    const near = [
      [196, 29, 19, 10, 16, 52],
      [470, -29, 20, 11, 14, 61],
      [872, 27, 15, 9, 14, 47],
      [262, 0, 21, 9.5, 34, 58],
      [702, 0, 20, 9, 30, 66],
      [1010, 0, 22, 10, 36, 55],
    ].map(([s, side, y, r, go, T_], i) => {
      const p = c.at(s, side),
        l = side ? 0 : y / sun[1],
        o = add(r, 0.1 + 0.03 * i)
      return {
        ...o,
        x: p.x + sun[0] * l,
        y: p.y + y,
        z: p.z + sun[2] * l,
        r,
        go,
        T_,
        dx: sin(p.a),
        dz: -cos(p.a),
        i,
      }
    })
    scene.add(
      ground.mesh,
      blocks.mesh(stone(c), 'rock'),
      steel.mesh(new T.MeshBasicMaterial({ vertexColors: true, name: 'steel' }), 'steel'),
      bulbs(tips),
      star(sun)
    )
    return {
      ground,
      day: [1.5, 1.08, 0.62],
      dark,
      sun,
      moons,
      beam: 0.8,
      bend: 1 / 1050,
      tick(t) {
        for (const o of all) {
          o.spin.value = t * o.rate
          o.m.rotation.y = o.spin.value
        }
        for (const o of far)
          o.m.position.set(
            c.center.x * 0.5 + o.d * sin(o.a - t * 0.002),
            o.y,
            c.center.z * 0.5 - o.d * cos(o.a - t * 0.002)
          )
        for (const o of near) {
          const k = o.go * sin((t * TAU) / o.T_ + o.i * 1.9)
          o.m.position.set(o.x + o.dx * k, o.y + 1.4 * sin(t * 0.21 + o.i), o.z + o.dz * k)
          moons[o.i].set(o.m.position.x, o.m.position.y, o.m.position.z, o.r * 0.93)
        }
      },
    }
  },

  // Themisto: a pale second body rests on the rust-red first, and the road goes through the gap where they touch.
  binary(scene, c, time) {
    const sun = unit([0.46, 0.56, 0.62]),
      rnd = random(5),
      rust = daylight(sun, [0.9, 0.76, 0.55], 1.35),
      bone = daylight(sun, [2.35, 2.62, 4.1], 1.0),
      [X, Y, Z, RX, RY, RZ] = c.data.lobe,
      [from, to] = c.data.bore
    const inside = (x, y, z) => ((x - X) / RX) ** 2 + ((y - Y) / RY) ** 2 + ((z - Z) / RZ) ** 2,
      rim = (a) => 1 + 0.05 * sin(3 * a + 1) + 0.035 * sin(7 * a + 2) + 0.02 * sin(13 * a)
    // Three holes in the roof. Each is found by following the sun up from the spot on the road that it lights.
    const holes = [
      [278, -2.5, 4.3],
      [322, 3, 3.7],
      [366, -1, 4.6],
    ].map(([s, o, r]) => {
      const p = c.at(s, o)
      let l = 6
      for (; l < 60; l += 0.4) {
        const x = p.x + sun[0] * l,
          y = p.y + sun[1] * l,
          z = p.z + sun[2] * l,
          q = c.project(x, z, s),
          u = -q.side / 17.6,
          v = (y - c.at(q.s).y + 1) / 16.2
        if (hypot(u, v) > rim(Math.atan2(v, u)) * 1.02) break
      }
      return { p, r, l, at: [p.x + sun[0] * l, p.y + sun[1] * l, p.z + sun[2] * l] }
    })
    // Does the body stand between a point and the sun?
    const clear = (x, y, z) => {
      const a = [(x - X) / RX, (y - Y) / RY, (z - Z) / RZ],
        d = [sun[0] / RX, sun[1] / RY, sun[2] / RZ],
        A = dot(d, d),
        B = dot(a, d),
        C = dot(a, a)
      const t = -B / A,
        h = sqrt(max(0, C + (t > 0 ? B * t : 0)))
      return t <= 0 && C > 1 ? 1 : smooth(0.975, 1.01, h)
    }
    const base = c.ground(X, Z),
      tilt = [(sun[0] / sun[1]) * 0.75, (sun[2] / sun[1]) * 0.75]
    const blocks = c.data.fallen
      .map(([s, o, r, foot = 0]) => {
        const p = c.at(s, o)
        return [p.x, p.z, r, foot]
      })
      .filter(([x, z, r, foot]) => c.project(x, z).d > r * (foot ? 1.75 : 1.6) + 12.5)
    // How near the next block is, in its radii, on a grid of 6 m
    const gx = c.center.x - 480,
      gz = c.center.z - 480,
      dusty = new Float32Array(25600).fill(9)
    for (const [x, z, r] of blocks)
      for (let j = -9; j <= 9; j++)
        for (let i = -9; i <= 9; i++) {
          const u = (((x - gx) / 6) | 0) + i,
            v = (((z - gz) / 6) | 0) + j,
            k = u + v * 160
          dusty[k] = min(dusty[k], hypot(gx + u * 6 + 3 - x, gz + v * 6 + 3 - z) / r)
        }
    const ground = land(c, {
      sun,
      material: stone(c, { tilt }),
      cover: clear,
      sharp: 14,
      n: 148,
      rise: (x, z, d) => {
        const e = sqrt(inside(x, base, z))
        return (
          9 * fbm(x * 0.01 + 3, z * 0.01) +
          2.6 * fbm(x * 0.05, z * 0.05) +
          8 * exp(-(((e - 0.86) / 0.14) ** 2)) * (0.7 + 0.6 * noise(x * 0.05, z * 0.05))
        )
      },
      // Pale dust from the second body lies around the contact, and around every block of it.
      paint: (x, y, z, n) => {
        const near = dusty[(((x - gx) / 6) | 0) + (((z - gz) / 6) | 0) * 160] ?? 9
        const e = sqrt(inside(x, y + 4, z)),
          k = (0.9 + 0.32 * fbm(x * 0.03, z * 0.03)) * (1 - 0.62 * smooth(1.12, 0.93, e)),
          f = max(
            smooth(1.5, 0.95, e + 0.22 * fbm(x * 0.04, z * 0.04)),
            near < 2.9 ? 0.8 * smooth(2.3, 1.0, near + 1.3 * fbm(x * 0.06, z * 0.06)) : 0
          ),
          a = rust(n, 1, k),
          b = f > 0 ? bone(n, 1, k) : a
        return a.map((v, i) => lerp(v, b[i], f))
      },
    })
    // The body. The road's way through it is cut per pixel, so the edge of the opening is clean.
    const way = []
    for (let i = 0; i <= 8; i++) {
      const p = c.at(lerp(from - 30, to + 30, i / 8))
      way.push(p)
    }
    const own = {
      uX: { value: way.map((p) => p.x) },
      uY: { value: way.map((p) => p.y) },
      uZ: { value: new T.Vector2(way[0].z, way[8].z) },
      uAt: vec([X, Y, Z]),
      uHalf: vec([RX, RY, RZ]),
      uHole: { value: holes.map((h) => new T.Vector4(...h.at, h.r)) },
    }
    const ARCH = `uniform float uX[9],uY[9];uniform vec2 uZ;uniform vec3 uAt,uHalf;uniform vec4 uHole[3];
      float arch(vec3 w){float f=clamp((w.z-uZ.x)/(uZ.y-uZ.x),0.,.9999)*8.;int i=int(f);float k=f-float(i);
        if(w.z>uZ.x||w.z<uZ.y)return 9.;
        vec2 q=vec2(mix(uX[i],uX[i+1],k)-w.x,w.y-mix(uY[i],uY[i+1],k)+1.)/vec2(17.6,16.2);float a=atan(q.y,q.x);
        return length(q)/(1.+.05*sin(3.*a+1.)+.035*sin(7.*a+2.)+.02*sin(13.*a));}
      `,
      ragged = (a) => 1 + 0.13 * sin(3 * a + 1) + 0.09 * sin(5 * a + 2) + 0.05 * sin(11 * a),
      u1 = unit([sun[2], 0, -sun[0]]),
      v1 = [sun[1] * u1[2], sun[2] * u1[0] - sun[0] * u1[2], -sun[1] * u1[0]]
    const lobe = new Skin(),
      tone = faced(sun, [2.3, 1.86, 1.28], [0.13, 0.17, 0.27], 84)
    body(lobe, [X, Y, Z], [RX, RY, RZ], {
      seed: 4.1,
      rough: 0.13,
      U: 72,
      V: 108,
      squash: (q, k) =>
        lerp(
          1,
          k,
          smooth(22, 48, hypot(X + q[0] * RX - (q[2] > 0 ? way[2].x : way[6].x), Y + q[1] * RY - base - 3))
        ),
      scale: 0.045,
      pits: [
        [unit([-0.35, 0.12, 0.93]), 0.36, 0.13],
        [unit([-0.9, 0.35, 0.3]), 0.42, 0.15],
        [unit([0.35, 0.55, 0.75]), 0.27, 0.09],
        [unit([0.1, 0.95, 0.2]), 0.4, 0.13],
        [unit([0.9, 0.3, -0.2]), 0.36, 0.12],
        [unit([-0.2, 0.4, -0.9]), 0.33, 0.11],
        ...pits(rnd, 40, 0.12, 0.3, 0.4),
      ],
      shade: (p, n, b) => normal(n, 0.35 + 0.65 * smooth(base - 2, base + 34, p[1])),
    })
    const hull = lobe.mesh(
      rock(
        c,
        'lobe',
        { ...tone, ...own },
        {
          options: { side: T.DoubleSide },
          head: FACE + ARCH,
          body: [PALE, FACED],
          cut: 'if(arch(vOn)<.985)discard;',
        }
      ),
      'lobe'
    )
    hull.userData.own = true
    // The passage: ledges of broken rock, holes that let the sun in, a line of work lamps on either side.
    for (const { p, r } of holes) ground.lamp(p.x, p.z, r * 1.25, 2)
    const lamps = [],
      posts = new Skin(),
      iron = (n) => [0.1, 0.095, 0.09].map((x) => x * (1.2 + n[1]))
    for (let s = from + 6, q = 1; s < to - 4; s += 16, q = -q) {
      const p = c.at(s, q * 12.4),
        y = c.at(s).y
      lamps.push([s, q, p.x, y + 4.6, p.z])
      ground.lamp(p.x, p.z, 15)
      bar(posts, [p.x, y - 1.2, p.z], [p.x, y + 4.6, p.z], 0.09, iron)
      const e = c.at(s, q * 11.7)
      bar(posts, [p.x, y + 4.6, p.z], [e.x, y + 4.7, e.z], 0.2, iron)
    }
    const vault = new Skin(),
      R = Math.ceil((to - from + 44) / 2),
      V = 56,
      ledge = (s, f) => {
        const a = s * 0.13 + 2.2 * noise(s * 0.04, f * 2),
          k = a - floor(a)
        return (k < 0.82 ? k / 0.82 : (1 - k) / 0.18) - 0.5
      }
    vault.sheet(
      R + 1,
      V + 1,
      (i, j) => {
        const s = from - 22 + ((to - from + 44) * i) / R,
          f = ((j / V) * 1.16 - 0.08) * PI,
          g = smooth(0, 22, min(s - from, to - s)),
          bump =
            0.07 * ledge(s + f * 9, f) +
            0.09 * max(-0.5, fbm(s * 0.09, f * 2.3)) +
            0.035 * noise(s * 0.55, f * 9) +
            0.02 * noise(s * 1.3, f * 19),
          w = rim(f) * (1 + g * (0.06 + bump)),
          p = c.at(s, -cos(f) * 17.6 * w)
        return [p.x, c.at(s).y - 1 + sin(f) * 16.2 * w, p.z, s / 13, (f * 17) / 13, s, f, bump * g]
      },
      (p, n) => {
        let g = 0.035
        const e = [p[0], p[1], p[2]]
        for (const h of holes) {
          const d = Math.sqrt((e[0] - h.at[0]) ** 2 + (e[1] - h.at[1]) ** 2 + (e[2] - h.at[2]) ** 2),
            b = [h.p.x - e[0], h.p.y - e[1], h.p.z - e[2]],
            l = Math.sqrt(dot(b, b))
          g += 0.85 * exp((-d * d) / 70) + (34 * max(0, (dot(n, b) / l) * -1)) / (30 + l * l)
        }
        const m = min(p[5] - from, to - p[5])
        g += 0.6 * exp(-max(0, m + 6) / 9)
        const w = [0, 0, 0]
        for (const q of lamps) {
          if (abs(q[0] - p[5]) > 26) continue
          const b = [q[2] - e[0], q[3] - e[1], q[4] - e[2]],
            l = Math.sqrt(dot(b, b)),
            k = (11 * (0.25 + 0.75 * max(0, -dot(n, b) / l))) / (5 + l * l)
          w[0] += k
          w[1] += k * 0.66
          w[2] += k * 0.36
        }
        const k = clamp(1 - 5 * p[7], 0.35, 1.35)
        return [(g * 1.05 + w[0]) * k, (g * 0.98 + w[1]) * k, (g * 0.9 + w[2]) * k]
      },
      {
        out: (p) => {
          const q = c.at(p[5])
          return [2 * p[0] - q.x, 2 * p[1] - q.y - 5, 2 * p[2] - q.z]
        },
      }
    )
    const HOLE = `vec3 e=(vOn-uAt)/uHalf;if(dot(e,e)>.993)discard;
      for(int i=0;i<3;i++){vec3 d=vOn-uHole[i].xyz;float f=dot(d,uSun);if(f<-6.)continue;d-=uSun*f;float a=atan(dot(d,uV),dot(d,uU));if(length(d)<uHole[i].w*(1.+.13*sin(3.*a+1.)+.09*sin(5.*a+2.)+.05*sin(11.*a)))discard;}`
    const inner = vault.mesh(
      rock(
        c,
        'vault',
        { ...own, uSun: vec(sun), uU: vec(u1), uV: vec(v1) },
        {
          options: { side: T.DoubleSide, map: surface(c.id, 'cliff') },
          head: 'uniform vec3 uSun,uU,uV;' + ARCH,
          cut: HOLE,
          body: [
            'float grey=dot(mean,vec3(.333));vec3 near=texture2D(map,vMapUv).rgb;diffuseColor.rgb=grey*vec3(1.,.97,.93)*pow(dot(near,vec3(.333))/grey*(.55+.45*dot(fine,vec3(.333))/grey),1.35)*2.6;',
            'diffuseColor.rgb*=vColor;',
          ],
        }
      ),
      'vault'
    )
    // Above each hole a chimney runs toward the sun. Light grazes its walls, more the higher up.
    const slit = new Skin()
    for (const { at, r } of holes)
      slit.sheet(
        9,
        31,
        (i, j) => {
          const f = ((j % 30) / 30) * TAU,
            t = i * 3.2 - 5,
            k =
              r *
              ragged(f) *
              (i > 7 ? 0.02 : 1 + (i > 1 ? 0.16 * noise(f * 1.9 + at[2], i * 0.9) + 0.02 * i : 0))
          return [0, 1, 2]
            .map((q) => at[q] + sun[q] * t + (u1[q] * cos(f) + v1[q] * sin(f)) * k)
            .concat(f * 1.2, t / 9, i)
        },
        (p, n) => {
          const k = (0.05 + 0.085 * max(0, p[5] - 1) ** 1.5) * (1 + 0.5 * noise(p[3] * 3, p[4] * 7))
          return [k * 1.2, k * 1.03, k * 0.82]
        },
        { wrap: true, out: () => at.map((x, q) => x + sun[q] * 14) }
      )
    const well = slit.mesh(
      rock(c, 'well', own, {
        options: { side: T.DoubleSide, map: surface(c.id, 'cliff') },
        head: ARCH,
        cut: 'if(arch(vOn)<1.09)discard;',
        body: [
          'float grey=dot(mean,vec3(.333));diffuseColor.rgb=vec3(.30)*(.4+.6*dot(texture2D(map,vMapUv).rgb,vec3(.333))/grey);',
          'diffuseColor.rgb*=vColor*4.5;',
        ],
      }),
      'slit'
    )
    well.userData.raw = true
    const red = new Skin(),
      pale = new Skin(),
      spots = [],
      near = []
    for (let k = 0; k < 330; k++) {
      const p = c.at(rnd() * c.len, (rnd() < 0.5 ? -1 : 1) * (15 + rnd() ** 1.7 * 75))
      if (sqrt(inside(p.x, base, p.z)) > 1.1) spots.push([p.x, p.z, 0.35 + rnd() ** 5 * 6.5])
    }
    for (let k = 0; k < 250; k++) {
      const a = rnd() * TAU,
        e = 0.74 + rnd() ** 1.6 * 0.52
      near.push([X + cos(a) * RX * e, Z + sin(a) * RZ * e, 0.7 + rnd() ** 3 * 8.5])
    }
    boulders(red, ground, rnd, spots, (p, n, b) => rust(n, 1, 1 + b * 0.4))
    boulders(pale, ground, rnd, near, (p, n, b) => bone(n, 1, 0.95 + b * 0.3))
    const gear = posts.mesh(new T.MeshBasicMaterial({ vertexColors: true, name: 'steel' }), 'steel')
    gear.userData.raw = true
    // Beyond the pale body: a narrow pass through the bronze rock, then pale blocks that came down with it, each on its foot
    const crag = new Skin(),
      loose = new Skin(),
      fill = (n, k) => {
        const g = k * (0.16 * max(0, 0.75 - n[1]) + 0.05)
        return [g, g * 0.93, g * 0.8]
      }
    flank(
      crag,
      c,
      ground,
      [
        [-1, 470, 700, 16, 3.4, 0.42],
        [1, 562, 690, 14, 3.4, 0.42],
        [-1, 1236, 1404, 11, 3.4, 0.5],
        [1, 1500, 1600, 10, 3.4, 0.5],
        [-1, 1622, 1712, 12, 3.4, 0.5],
      ],
      (p, n, t) => rust(n, 1, t > 1 ? 1 : 0.92 + 0.5 * smooth(0.9, 1, t)).map((v, i) => v + fill(n, 0.9)[i])
    )
    const forms = shapes(rnd)
    blocks.forEach(([x, z, q, foot], i) =>
      fallen(crag, loose, forms[i % 3], ground, rnd, x, z, q, foot, (p, n, t) =>
        rust(n, 0.55 + 0.45 * smooth(1.1, 0.8, t), 0.95).map((v, i) => v + fill(n, 1.4)[i])
      )
    )
    scene.add(
      ground.mesh,
      crag.mesh(
        stone(c, {
          own: strata([
            [1.12, 1.04, 0.92],
            [0.62, 0.56, 0.5],
            [1.32, 1.22, 1.05],
            [0.8, 0.74, 0.66],
            [0.42, 0.38, 0.35],
          ]),
        }),
        'crag'
      ),
      loose.mesh(
        rock(c, 'body', faced(sun, [2.5, 2.1, 1.55], [1.05, 0.9, 0.7], 16), {
          options: { fog: false },
          head: FACE,
          body: [PALE, FACED],
        }),
        'rock'
      ),
      hull,
      inner,
      well,
      red.mesh(stone(c), 'rock'),
      pale.mesh(stone(c), 'rock'),
      gear,
      star(sun),
      bulbs(
        lamps.map((l) => [...((p) => [p.x, l[3] + 0.0, p.z])(c.at(l[0], l[1] * 11.6)), 1.15, 1, 0.62, 0.28])
      ),
      ...holes.map(({ at, p, r }) =>
        beam(
          at.map((x, i) => x + sun[i] * 3),
          [p.x, p.y - 0.3, p.z],
          r * 0.95,
          r * 1.1,
          [0.34, 0.3, 0.24]
        )
      )
    )
    return {
      ground,
      day: [1.05, 1, 0.94],
      dark: DARK,
      sun,
      glow: [1.1, 0.72, 0.38],
      beam: 3.2,
      bend: 1 / 4200,
      dust: 260,
    }
  },

  // Leda: plum ground under a low sun, and a crack full of lamplight. The road runs along its lip, crosses it on a bare slab,
  // and the second time the tarmac simply ends and starts again on the other side.
  chasm(scene, c, time) {
    const sun = unit([0.55, 0.27, -0.79]),
      rnd = random(41),
      dark = [0.042, 0.036, 0.062],
      lit = daylight(
        sun,
        [1.1, 0.95, 0.86],
        4.6,
        dark.map((x) => x * 1.8)
      ),
      tilt = [(sun[0] / sun[1]) * 0.4, (sun[2] / sun[1]) * 0.4]
    // The crack as a line of [x, z, half width, normal x, normal z]. The normal points to its left: west, then north.
    const trace = (P, n) => {
      const curve = new T.CatmullRomCurve3(P.map((p) => new T.Vector3(...p)))
      return Array.from({ length: n + 1 }, (_, i) => {
        const p = curve.getPointAt(i / n),
          d = curve.getTangentAt(i / n),
          l = hypot(d.x, d.y)
        return [p.x, p.y, max(1, p.z), d.y / l, -d.x / l]
      })
    }
    const n = 170,
      line = trace(c.data.crack, n),
      arms = c.data.clefts.map((P) => {
        const l = trace(P, 54),
          X = l.map((p) => p[0]),
          Z = l.map((p) => p[1])
        return { l, box: [min(...X) - 52, max(...X) + 52, min(...Z) - 52, max(...Z) + 52] }
      })
    // Metres from the lip (negative inside), the side, and how far along
    const from = (line, x, z) => {
      const n = line.length - 1
      let b = 1e9,
        k = 0
      const look = (i) => {
        const l = line[i],
          a = x - l[0],
          e = z - l[1],
          d = a * a + e * e
        if (d < b) {
          b = d
          k = i
        }
      }
      for (let i = 0; i <= n; i += 6) look(i)
      for (let i = max(0, k - 5), e = min(n, k + 5); i <= e; i++) look(i)
      const l = line[k],
        a = x - l[0],
        e = z - l[1],
        v = a * l[3] + e * l[4],
        u = k && k < n ? 0 : abs(a * l[4] - e * l[3])
      return [hypot(v, u) - l[2], v, k / n]
    }
    const off = (x, z) => from(line, x, z),
      arm = (x, z) => {
        let b = [99, 0, 0]
        for (let i = 0; i < 3; i++) {
          const { l, box } = arms[i]
          if (x > box[0] && x < box[1] && z > box[2] && z < box[3]) {
            const o = from(l, x, z)
            if (o[0] < b[0]) b = o
          }
        }
        return b
      },
      lip = new Map()
    const tone = (x, z) => 0.95 + 0.3 * fbm(x * 0.03, z * 0.03)
    const ground = land(c, {
      sun,
      sharp: 14,
      material: stone(c, { tilt, rough: 0.8 }),
      // The lip across from the driver is thrown up: the left one first, the right one before the leap.
      rise: (x, z) => {
        const [o, v, k] = off(x, z),
          [a, b, e] = arm(x, z)
        lip.set(x * 4096 + z, min(o, a))
        const far = v > 0 ? smooth(0.6, 0.45, k) : smooth(0.5, 0.6, k)
        return (
          (8 * fbm(x * 0.011 + 2, z * 0.011) + 2.4 * fbm(x * 0.05, z * 0.05)) * smooth(0, 40, min(o, a)) +
          (b < 0
            ? (9 + 5 * noise(x * 0.05, z * 0.05)) *
              exp(-max(0, a) / 22) *
              smooth(0, 0.14, e) *
              smooth(1, 0.86, e)
            : 0) +
          far * (12 + 5 * noise(x * 0.05, z * 0.05)) * exp(-max(0, o) / 38) * smooth(0, 0.12, k)
        )
      },
      cut: (x, z) => ((lip.get(x * 4096 + z) ?? min(off(x, z)[0], arm(x, z)[0])) < 6.4 ? 75 : 0),
      paint: (x, y, z, n) => lit([n[0] * 0.9, n[1], n[2] * 0.9], 1, tone(x, z)),
    })
    // Walls in beds of rock, lamps on both of them at two depths, black at the bottom
    const spot = (i, q, a, L = line) => {
        const l = L[i]
        return [l[0] + l[3] * q * (l[2] + a), l[1] + l[4] * q * (l[2] + a)]
      },
      lamps = []
    for (let i = 14, k = 0; i < n - 8; i += 2, k++) {
      const q = k % 2 ? 1 : -1,
        deep = k % 4 < 2 ? 4.5 : 10,
        [x, z] = spot(i, q, -1.1 - deep * 0.1),
        [X, Z] = spot(i, q, 0)
      lamps.push([x, ground.top(X, Z) - deep, z])
    }
    // In the arms they hang on the high side only, where the road can see them
    const strings = arms.map(({ l }) => {
      const o = []
      for (let i = 4, k = 0; i < l.length - 4; i += 2, k++) {
        const deep = k % 2 ? 1.2 : -3.4,
          [x, z] = spot(i, -1, -0.9, l),
          [X, Z] = spot(i, -1, 1.5, l)
        o.push([x, ground.top(X, Z) - 4.2 - deep, z])
      }
      return o
    })
    const walls = new Skin(),
      prof = [
        [13.2, 0],
        [6, 0],
        [1, 0.05],
        [0, -0.5],
        [-0.5, -3],
        [0.3, -6],
        [-1.6, -7],
        [-1.2, -13],
        [-2.6, -17],
        [-1.7, -19],
        [-3.6, -30],
        [-5, -46],
        [-7, -66],
      ],
      C = prof.length
    for (const [L, shine] of [[line, lamps], ...arms.map((a, i) => [a.l, strings[i]])])
      walls.sheet(
        L.length,
        C * 2,
        (i, j) => {
          const q = j < C ? 1 : -1,
            k = j < C ? j : C * 2 - 1 - j,
            [a, b] = prof[k],
            l = L[i],
            g = min(1, l[2] / 9),
            rough =
              k > 2
                ? (1.7 * noise(i * 0.55 + k * 7, k * 3.1 + q * 9) + 0.7 * noise(i * 1.9, k * 5 + q)) * g
                : 0,
            [x, z] = spot(i, q, max(-l[2] * 0.93, a * (k > 2 ? g : 1) + rough), L),
            [X, Z] = k > 2 ? spot(i, q, 0, L) : [x, z]
          return [
            x,
            ground.top(X, Z) + 0.1 * (k < 3) + b * (k > 2 ? 0.2 + 0.8 * g : 1),
            z,
            i * 0.28,
            (k < 4 ? (j < C ? -a : a) : b) / 14,
            l[3] * q,
            -b,
            l[4] * q,
          ]
        },
        (p, m) => {
          const [x, y, z, , , nx, deep, nz] = p
          if (deep < 0.3) return lit(m, 1, tone(x, z))
          const s = lit(m, smooth(5, 1, deep) * (nx * sun[0] + nz * sun[2] < 0 ? 1 : 0)),
            k = 0.9 + 0.35 * noise(x * 0.3 + z * 0.3, deep * 0.6),
            o = s.map((x) => x * 0.5)
          for (const e of shine) {
            const b = [e[0] - x, e[1] - y, e[2] - z],
              l = Math.sqrt(b[0] * b[0] + b[1] * b[1] + b[2] * b[2])
            if (l > 36) continue
            const g = (k * 105 * (0.22 + 0.78 * max(0, dot(m, b) / l))) / (9 + l * l)
            o[0] += g * 1.25
            o[1] += g * 0.6
            o[2] += g * 0.17
          }
          const f = smooth(23, 3, deep) ** 1.4
          return o.map((x) => x * f)
        },
        { out: (p) => [p[0] + p[5] * 40, p[1] - 40, p[2] + p[7] * 40] }
      )
    const rockWall = walls.mesh(stone(c, { tilt, options: { side: T.DoubleSide } }), 'crack')
    rockWall.userData.own = true
    const slab = new Skin(),
      steel = new Skin(),
      tips = [],
      iron = (m) => {
        const l = max(0, dot(m, sun)),
          d = max(0, -m[1])
        return [0.5 * l + 0.06 + 0.55 * d, 0.42 * l + 0.04 + 0.27 * d, 0.48 * l + 0.06 + 0.08 * d]
      }
    const over = (s) => {
      const p = c.at(s)
      return off(p.x, p.z)[0]
    }
    for (let s = 20, a = 0, k = 0; s < c.len; s += 1) {
      const on = over(s) < 5
      if (on && !a) a = s
      if (on || !a) continue
      const at = (v, o, y) => {
          const p = c.at(v, o)
          return [p.x, p.y + y, p.z]
        },
        z = s,
        m = (a + z) / 2,
        w = c.road.limit(m, 1) + 0.55,
        [g0, g1] = c.data.open[0]
      if (k++) {
        // the leap: an open grating hangs below it for whoever misses the ramp
        for (let i = 0; i <= 12; i++) {
          const o = lerp(-w, w, i / 12)
          bar(steel, at(g0 - 1, o, -0.16), at(g1 + 1, o, -0.16), i % 12 ? 0.035 : 0.13, iron)
        }
        for (let v = g0, i = 0; v <= g1; v += 1, i++)
          bar(steel, at(v, -w, -0.2), at(v, w, -0.2), i % 5 ? 0.03 : 0.11, iron)
        for (const [v, q] of [
          [g0, -1],
          [g1, 1],
        ])
          slab.sheet(
            2,
            7,
            (i, j) => at(v, lerp(-w, w, j / 6), i ? -1.6 - 0.5 * noise(j * 3, v) : -0.12).concat(0, 0),
            (p, m) => iron(m).map((x) => x * 0.5),
            { out: () => at(v + q * 9, 0, 0) }
          )
        for (const v of [g0, g1])
          for (let i = 0; i <= 6; i++) tips.push([...at(v, lerp(-w, w, i / 6), 0.12), 0.7, 1, 0.62, 0.22])
      } else {
        const sec = [
          [-w, -0.1],
          [-w, -1.1],
          [-w * 0.6, -2.8],
          [w * 0.6, -2.8],
          [w, -1.1],
          [w, -0.1],
        ]
        slab.sheet(
          13,
          6,
          (i, j) => at(lerp(a, z, i / 12), ...sec[j]).concat(i * 0.4, j * 0.5),
          (p, m) => iron(m).map((x) => x * 0.55),
          {
            out: (p) => {
              const q = c.project(p[0], p[2]),
                e = c.at(q.s)
              return [e.x, e.y - 1.4, e.z]
            },
          }
        )
        for (const q of [-1, 1])
          for (let i = 0; i <= 8; i++)
            tips.push([...at(lerp(a + 2, z - 2, i / 8), q * (w - 0.1), 0.12), 0.7, 1, 0.62, 0.22])
      }
      a = 0
    }
    // Where the road runs along the lip, a cable is all there is.
    for (const [q, from, to] of c.data.cable)
      for (let s = from, last = null; s <= to; s += 8) {
        const p = c.at(s, q * 11.35),
          top = [p.x, p.y + 0.95, p.z]
        bar(steel, [p.x, p.y - 0.9, p.z], top, 0.07, iron)
        if (last) bar(steel, last, top, 0.03, iron)
        last = top
        if ((s - from) % 16 < 1) tips.push([p.x, p.y + 1.08, p.z, 0.75, 1, 0.62, 0.22])
      }
    // The derrick stands where the crack runs to
    const [fx, fz] = c.data.derrick,
      y0 = ground.top(fx, fz) - 0.5,
      at = (k, h) => {
        const e = (k * PI) / 2 + 0.6,
          r = 5.2 * (1 - h * 0.78)
        return [fx + r * cos(e), y0 + h * 36, fz + r * sin(e)]
      }
    for (let k = 0; k < 4; k++) {
      bar(steel, at(k, 0), at(k, 1), 0.24, iron)
      for (let i = 0; i < 7; i++) {
        bar(steel, at(k, i / 7), at(k + 1, (i + 1) / 7), 0.09, iron)
        bar(steel, at(k, (i + 1) / 7), at(k + 1, (i + 1) / 7), 0.09, iron)
      }
      for (const h of [0.29, 0.57, 0.86]) tips.push([...at(k, h), 1.3, 1, 0.62, 0.22])
    }
    tips.push([fx, y0 + 37, fz, 2.6, 1, 0.16, 0.08])
    // The belt on its trestles, high over the road, and the heap under its far end
    const [A, B] = c.data.belt,
      mid = c.project((A[0] + B[0]) / 2, (A[2] + B[2]) / 2),
      Y = c.at(mid.s).y,
      L = hypot(B[0] - A[0], B[2] - A[2]),
      wx = (-(B[2] - A[2]) / L) * 2.1,
      wz = ((B[0] - A[0]) / L) * 2.1,
      run = (f, q, h) => [
        lerp(A[0], B[0], f) + wx * q,
        Y + lerp(A[1], B[1], f) + h,
        lerp(A[2], B[2], f) + wz * q,
      ],
      K = 26
    for (let i = 0; i < K; i++) {
      const f = i / K,
        g = (i + 1) / K
      for (const q of [-1, 1]) {
        for (const h of [0, 3.4]) bar(steel, run(f, q, h), run(g, q, h), 0.17, iron)
        bar(steel, run(f, q, 0), run(f, q, 3.4), 0.1, iron)
        bar(steel, run(i % 2 ? f : g, q, 0), run(i % 2 ? g : f, q, 3.4), 0.08, iron)
      }
      bar(steel, run(f, -1, 3.4), run(f, 1, 3.4), 0.08, iron)
      if (i % 2) tips.push([...run(f, 0, -0.35), 1.7, 1, 0.66, 0.3])
    }
    slab.sheet(
      2,
      6,
      (i, j) => [
        ...run(i, [-0.8, -0.8, 0.8, 0.8, -0.8, -0.8][j], [0.1, 0.7, 0.7, 0.1, 0.1, 0.1][j]),
        (i * L) / 6,
        j * 0.4,
      ],
      (p, m) => iron(m).map((x, i) => x * [0.26, 0.3, 0.32][i]),
      { out: (p) => run(clamp((p[0] - A[0]) / (B[0] - A[0])), 0, 0.4) }
    )
    for (const f of [0.06, 0.24, 0.72, 0.9]) {
      const legs = [-1, 1].map((q) => {
          const a = run(f, q, 0),
            x = a[0] + wx * q * 1.1,
            z = a[2] + wz * q * 1.1
          return [a, [x, ground.height(x, z) - 0.6, z]]
        }),
        n = max(2, Math.round((legs[0][0][1] - legs[0][1][1]) / 6)),
        pt = (q, t) => legs[q][0].map((v, i) => lerp(v, legs[q][1][i], t))
      for (const q of [0, 1]) {
        bar(steel, ...legs[q], 0.24, iron)
        for (let i = 0; i < n; i++) {
          bar(steel, pt(q, i / n), pt(1 - q, (i + 1) / n), 0.09, iron)
          bar(steel, pt(0, (i + 1) / n), pt(1, (i + 1) / n), 0.09, iron)
        }
      }
    }
    const heap = new Skin(),
      [hx, , hz] = run(1, 0, 0),
      hy = ground.height(hx, hz) - 2,
      top = min(Y + B[1] - 3, hy + 25)
    heap.sheet(
      18,
      49,
      (i, j) => {
        const f = (-(j % 48) / 48) * TAU,
          t = i / 17,
          r =
            (top - hy) *
            1.22 *
            t *
            (1 + 0.1 * noise(cos(f) * 2, sin(f) * 2) + 0.05 * noise(cos(f) * 7, sin(f) * 7))
        return [
          hx + cos(f) * r,
          top - (top - hy) * (t - 0.05 * exp(-t * 9)) + 0.5 * noise(cos(f) * 9 + t * 6, sin(f) * 9),
          hz + sin(f) * r,
          (j / 48) * 12,
          t * 4,
          t,
        ]
      },
      (p, m) => {
        const g = 0.42 * exp(-hypot(p[0] - hx, p[2] - hz) / 16) * max(0, m[1])
        return lit(m, 1, 1).map((v, i) => v * [1.55, 0.92, 0.62][i] + g * [1.3, 0.8, 0.35][i])
      },
      { wrap: true, out: () => [hx, hy - 6, hz] }
    )
    ground.stamp(hx, hz, (top - hy) * 1.0, (top - hy) * 0.75)
    for (const o of [-5, 5]) {
      const p = c.at(mid.s, o)
      ground.lamp(p.x, p.z, 15)
    }
    const blocks = new Skin(),
      spots = []
    for (let k = 0; k < 420; k++) {
      const p = c.at(rnd() * c.len, (rnd() < 0.5 ? -1 : 1) * (15 + rnd() ** 1.9 * 75))
      if (min(off(p.x, p.z)[0], arm(p.x, p.z)[0]) > 9 && hypot(p.x - fx, p.z - fz) > 13)
        spots.push([p.x, p.z, 0.35 + rnd() ** 5 * 7])
    }
    boulders(blocks, ground, rnd, spots, (p, n, b) => lit(n, 1, 0.62 + b * 0.2))
    for (const m of [
      slab.mesh(new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, name: 'steel' }), 'slab'),
      steel.mesh(new T.MeshBasicMaterial({ vertexColors: true, name: 'steel' }), 'steel'),
    ]) {
      m.userData.raw = true
      scene.add(m)
    }
    // One rock face close to the road, where it turns back towards the start
    const crag = new Skin()
    flank(
      crag,
      c,
      ground,
      [
        [1, 1256, 1424, 12, 3.4, 0.45],
        [-1, 560, 676, 8, 3.4, 0.5],
      ],
      (p, m, t) => lit(m, 1, t > 1 ? 1 : 1 + 0.4 * smooth(0.9, 1, t))
    )
    scene.add(
      ground.mesh,
      rockWall,
      heap.mesh(stone(c, { tilt }), 'heap'),
      crag.mesh(
        stone(c, {
          tilt,
          own: strata([
            [1.05, 1.0, 0.96],
            [0.66, 0.52, 0.44],
            [1.25, 1.16, 1.08],
            [0.86, 0.62, 0.48],
            [0.5, 0.46, 0.46],
          ]),
        }),
        'crag'
      ),
      blocks.mesh(stone(c, { tilt }), 'rock'),
      star(sun),
      bulbs([...tips, ...[...lamps, ...strings.flat()].map((l) => [...l, 2.2, 1, 0.56, 0.2])])
    )
    return { ground, day: [1.14, 1.02, 0.98], dark, sun, glow: [1.5, 0.8, 0.28], beam: 1.6, bend: 1 / 5200 }
  },

  // Adrastea: ivory ground, shade warmed by Jupiter, and the ring from horizon to horizon. A slalom between blocks bigger than the road.
  ring(scene, c, time) {
    const sun = unit([-0.8, 0.42, 0.12]),
      to = unit(c.data.aim),
      rnd = random(19),
      dark = [0.21, 0.088, 0.032],
      tilt = [(sun[0] / sun[1]) * 0.6, (sun[2] / sun[1]) * 0.6]
    const lit = (n, open = 1, k = 1) => {
      const l = max(0, dot(n, sun)) * 2.2 * open * k,
        j = 0.3 + 1.1 * max(0, dot(n, to))
      return [1.02 * l + dark[0] * j * k * 2, 0.99 * l + dark[1] * j * k * 2, 0.92 * l + dark[2] * j * k * 2]
    }
    const ground = land(c, {
      sun,
      sharp: 12,
      material: stone(c, { tilt }),
      rise: (x, z, d) => 8 * fbm(x * 0.011 + 7, z * 0.011) + 2 * fbm(x * 0.05, z * 0.05),
      paint: (x, y, z, n) => lit(n, 1, 0.95 + 0.25 * fbm(x * 0.03, z * 0.03)),
    })
    const shape = lump(rnd),
      all = [],
      moons = Array.from({ length: 6 }, () => new T.Vector4()),
      skin = (spin, size) =>
        rock(c, 'body', faced(sun, [2.75, 2.35, 1.75], [0.42, 0.18, 0.07], size, spin), {
          options: { fog: false },
          head: FACE,
          body: [PALE, FACED],
        })
    const add = (r, rate, a = 0, size = 2) => {
      const spin = { value: a },
        m = new T.Mesh(shape, skin(spin, size))
      m.scale.setScalar(r)
      m.rotation.y = a
      m.userData.raw = true
      m.name = 'moonlet'
      scene.add(m)
      const o = { m, spin, rate, r }
      all.push(o)
      return o
    }
    // Grounded blocks in the crook of every bend, half sunk
    const spots = []
    let last = -99
    for (let s = 90; s < c.len - 60; s += 6) {
      const turn = ((c.at(s + 22).a - c.at(s - 22).a + PI * 5) % TAU) - PI
      if (abs(turn) < 0.34 || s - last < 62) continue
      const r = 15 + 9 * rnd(),
        q = Math.sign(turn),
        p = c.at(s, q * (c.road.limit(s, q) + 4 + r * 1.28))
      if (c.project(p.x, p.z).d < 14 + r * 1.25) continue
      const o = add(r, 0, rnd() * TAU, 2.4)
      o.m.name = 'block'
      o.m.position.set(p.x, ground.height(p.x, p.z) + r * 0.3, p.z)
      ground.stamp(p.x, p.z, r * 1.05, r * 1.05)
      last = s
      for (let k = 0; k < 14; k++) {
        const a = rnd() * TAU,
          d = r * (1.1 + rnd() * 0.6)
        spots.push([p.x + d * cos(a), p.z + d * sin(a), 0.5 + rnd() ** 3 * 3])
      }
    }
    for (let k = 0; k < 360; k++) {
      const p = c.at(rnd() * c.len, (rnd() < 0.5 ? -1 : 1) * (15 + rnd() ** 1.9 * 75))
      spots.push([p.x, p.z, 0.35 + rnd() ** 5 * 5])
    }
    const small = new Skin()
    boulders(small, ground, rnd, spots, (p, n, b) => lit(n, 1, 0.95 + b * 0.3))
    // Loose ring stuff crosses overhead, all of it the same way.
    const loose = Array.from({ length: 14 }, (_, i) => {
      const p = c.at((c.len * (i + 0.5)) / 14),
        r = i < 6 ? 4 + 3 * rnd() : 1.2 + 2.4 * rnd()
      return {
        ...add(r, 0.12 + 0.2 * rnd(), rnd() * 6),
        x: p.x,
        z: p.z,
        y: p.y + 34 + r + rnd() * 10,
        go: rnd() * 300,
        v: 5 + rnd() * 3,
        i,
      }
    })
    scene.add(ground.mesh, small.mesh(stone(c, { tilt }), 'rock'), rings(to, -0.3, 0.011, sun), star(sun))
    return {
      ground,
      day: [1.18, 1.12, 1.02],
      dark,
      sun,
      moons,
      beam: 0.8,
      bend: 1 / 2300,
      tick(t) {
        for (const o of loose) {
          const k = ((o.go + t * o.v) % 300) - 150
          o.m.rotation.y = o.spin.value = t * o.rate
          o.m.position.set(o.x + k * 0.92, o.y, o.z + k * 0.38)
          if (o.i < 6) moons[o.i].set(o.m.position.x, o.m.position.y, o.m.position.z, o.r * 0.93)
        }
      },
    }
  },
  // Autonoe: a lake frozen as smooth as glass under needles of rock, pale rose light and jade ice. The road ends at the shore;
  // on the lake there is only a swept lane between low banks of crushed frost, and everything stands on its own reflection.
  mirror(scene, c, time) {
    const sun = unit([0.8, 0.33, -0.42]),
      rnd = random(113),
      dark = [0.016, 0.095, 0.08],
      lit = daylight(
        sun,
        [1.3, 0.93, 0.88],
        4.9,
        dark.map((x) => x * 1.7)
      ),
      tilt = [(sun[0] / sun[1]) * 0.62, (sun[2] / sun[1]) * 0.62],
      shore = c.data.lake,
      Y = c.ground(188, -262)
    const ground = land(c, {
      sun,
      sharp: 14,
      material: stone(c, { tilt, rough: 0.75 }),
      cut: (x, z) => (shore(x, z) < -1 ? 3 : 0),
      rise: (x, z) =>
        (15 * max(0, fbm(x * 0.011 + 5, z * 0.011) + 0.18) + 2.2 * fbm(x * 0.05, z * 0.05)) *
        smooth(4, 70, shore(x, z)),
      paint: (x, y, z, n) => {
        const k = 0.95 + 0.25 * fbm(x * 0.03, z * 0.03),
          f = smooth(0.8, 0.95, n[1] + 0.12 * fbm(x * 0.07, z * 0.07))
        return lit(n, 1, k).map((v, i) => v * lerp([0.62, 0.52, 0.5][i], 1.2, f))
      },
    })
    // The bed is never seen: its triangles go, so that nothing hides what hangs upside down below the ice.
    {
      const g = ground.mesh.geometry,
        p = g.attributes.position,
        ix = g.index.array,
        on = Uint8Array.from({ length: p.count }, (_, i) => (shore(p.getX(i), p.getZ(i)) > 1.5 ? 1 : 0)),
        keep = new Uint32Array(ix.length)
      let n = 0
      for (let i = 0; i < ix.length; i += 3)
        if (on[ix[i]] | on[ix[i + 1]] | on[ix[i + 2]]) {
          keep[n++] = ix[i]
          keep[n++] = ix[i + 1]
          keep[n++] = ix[i + 2]
        }
      g.setIndex(new T.BufferAttribute(keep.slice(0, n), 1))
    }
    // Rock needles: [x, z, foot, height, lean]. Three groups, one inside each long bend.
    const needles = new Skin(),
      slabs = new Skin(),
      rock = (p, n, b = 0) => {
        const f = smooth(0.35, 0.75, n[1]),
          foot = exp(-max(0, p[1] - Y) / 5)
        return lit(n, 1, 1).map(
          (v, i) => v * lerp([0.62, 0.4, 0.38][i], 1.15, f) + foot * [0.01, 0.16, 0.13][i]
        )
      }
    for (const [X, Z, r, h, q] of [
      [64, -322, 25, 92, 0.1],
      [82, -296, 17, 58, -0.16],
      [44, -300, 15, 40, 0.2],
      [72, -346, 12, 30, -0.1],
      [192, -190, 19, 46, -0.2],
      [206, -214, 13, 30, 0.2],
      [314, -338, 18, 64, 0.14],
      [328, -316, 14, 38, -0.2],
      [-150, -230, 34, 74, 0.1],
      [500, -300, 40, 96, -0.1],
      [200, -520, 46, 84, 0.12],
      [236, -104, 8, 27, 0.14],
      [246, -97, 5, 15, -0.2],
      [374, -430, 8, 30, -0.12],
      [362, -437, 5, 17, 0.2],
      [343, -226, 7, 23, 0.1],
    ]) {
      const k = X * 0.7,
        rows = 30,
        cols = 33
      needles.sheet(
        rows,
        cols,
        (i, j) => {
          const t = i / (rows - 1),
            f = (-(j % (cols - 1)) / (cols - 1)) * TAU,
            edge =
              1 +
              0.2 * sin(3 * f + k) +
              0.12 * sin(5 * f + k * 2 + t * 2) +
              0.3 * noise(sin(f) * 2.2 + k, cos(f) * 2.2 + t * 5) +
              0.1 * noise(f * 4 + k, t * 22),
            w = r * edge * ((1 - t) ** 0.86 * 0.86 + 0.14 * (1 - t) ** 6) + 0.12 * (1 - t),
            y = t * h + (i && i < rows - 1 ? h * 0.03 * noise(f * 3 + k, t * 9 + k) : 0)
          return [
            X + cos(f) * w + q * y * 0.45,
            i ? Y - 0.3 + y : Y - 0.3,
            Z + sin(f) * w + q * y * 0.2,
            (j / (cols - 1)) * 8,
            (t * h) / 12,
          ]
        },
        (p, n) => rock(p, n),
        { wrap: true, out: (p) => [X + q * (p[1] - Y) * 0.45, p[1] - 4, Z + q * (p[1] - Y) * 0.2] }
      )
      ground.stamp(X, Z, r * 0.95, h * 0.9)
    }
    // Plates of ice pushed up beside the lane
    const jade = (p, n, top) => {
      const l = max(0, dot(n, sun))
      return top
        ? lit(n, 1, 0.24).map((v, i) => v * [0.72, 1, 0.93][i] * (0.8 + 0.5 * noise(p[0] * 1.3, p[2] * 1.3)))
        : [0.05 + 0.35 * l, 0.3 + 0.62 * l, 0.24 + 0.52 * l]
    }
    for (let s = 96; s < 1380; s += 7 + rnd() * 17) {
      const q = rnd() < 0.5 ? -1 : 1,
        o = 13.4 + rnd() ** 2 * 30,
        p = c.at(s, q * o),
        R = 1.1 + rnd() ** 2 * 3.4
      if (c.project(p.x, p.z).d < 12.6 + R || shore(p.x, p.z) > -4) continue
      const a = rnd() * TAU,
        lean = 0.35 + rnd() * 0.7,
        u = [cos(a), 0, sin(a)],
        v = [-sin(a) * cos(lean), sin(lean), cos(a) * cos(lean)],
        m = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]],
        T_ = 0.35 + rnd() * 0.35
      const n = 5 + floor(rnd() * 2),
        rim = Array.from({ length: n }, (_, i) => {
          const f = (i / n) * TAU,
            w = R * (0.7 + 0.45 * rnd())
          return [cos(f) * w * 1.3, sin(f) * w + R * 0.35]
        })
      const at = (i, j) => {
          const [a, b] = j === 'mid' ? [0, R * 0.35] : rim[i % n]
          return [0, 1, 2].map((o) => [p.x, Y, p.z][o] + u[o] * a + v[o] * b + m[o] * (j === 1 ? T_ : 0))
        },
        put = (pts, nn, top) => {
          const l = dot(nn, [0, 1, 0]) < 0 && top ? nn.map((x) => -x) : nn,
            base = slabs.p.length / 3
          for (const w of pts) {
            const y = max(w[1], Y - 0.2)
            slabs.p.push(w[0], y, w[2])
            slabs.u.push((w[0] + w[2]) / 9, y / 9)
            slabs.c.push(...jade(w, l, top))
          }
          for (let i = 1; i < pts.length - 1; i++) slabs.i.push(base, base + i, base + i + 1)
        }
      put(
        rim.map((_, i) => at(i, 1)),
        m,
        true
      )
      put(
        rim.map((_, i) => at(i, 0)),
        m.map((x) => -x),
        true
      )
      for (let i = 0; i < n; i++) {
        const A = at(i, 0),
          B = at(i + 1, 0),
          C = at(i + 1, 1),
          D = at(i, 1),
          e = unit(A.map((x, o) => (x + B[o]) / 2 - at(0, 'mid')[o]))
        put([A, B, C, D], e, false)
      }
      ground.stamp(p.x, p.z, R * 0.8, R * 1.2)
    }
    // Banks of crushed frost along the lane, thicker outside the bends, and the lamps on their poles
    const crushed = (p, n) => {
        const k = clamp(
            0.8 +
              0.75 * noise(p[0] * 2.1 + p[1] * 3, p[2] * 2.1 - p[1]) +
              0.3 * noise(p[0] * 0.4, p[2] * 0.4),
            0.25,
            1.4
          ),
          l = max(0, dot(n, sun)) * k,
          s = (0.55 + 0.45 * n[1]) * (0.5 + 0.5 * k)
        return [0.64 * l + 0.02 * s, 0.62 * l + 0.115 * s, 0.6 * l + 0.098 * s]
      },
      floe = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, name: 'stone' }),
      bank = new Skin(),
      steel = new Skin(),
      lamps = [],
      bend = (s) => {
        const a = c.at(s + 14).a - c.at(s - 14).a
        return Math.atan2(sin(a), cos(a))
      }
    for (const q of [-1, 1]) {
      const S = []
      for (let s = 82; s <= 1396; s += 1.3) S.push(s)
      bank.sheet(
        S.length,
        5,
        (i, j) => {
          const s = S[i],
            b = max(0, -q * bend(s)),
            w = c.road.limit(s, q) + 1.2,
            g = min(1, i / 5, (S.length - 1 - i) / 5),
            h = (0.2 + 0.7 * b + 0.2 * noise(s * 0.33, q * 7)) * g,
            o = [0, 0.55, 1.25, 2.1, 3.3][j] * (1 + b * 0.8),
            y = [-0.05, 0.62, 1, 0.55, -0.05][j] * h * (1 + 0.9 * noise(s * 1.1, j * 5 + q * 3)),
            p = c.at(
              s,
              q *
                (w + o + (j % 4 ? 0.45 * noise(s * 1.3 + 9, j * 7 + q) : j ? 0.9 * noise(s * 0.5, q * 5) : 0))
            )
          return [p.x, Y + y, p.z, 0, 0]
        },
        crushed,
        { out: (p) => [p[0], p[1] - 3, p[2]] }
      )
      // Broken pieces pushed aside by the plough
      for (let s = 88; s < 1392; s += 1.2 + rnd() * 1.7) {
        const b = max(0, -q * bend(s)),
          R = 0.16 + rnd() ** 2.5 * (0.55 + 0.6 * b),
          p = c.at(s, q * (c.road.limit(s, q) + 1.5 + R * 1.3 + rnd() ** 1.5 * (1.4 + 2 * b))),
          f = rnd()
        body(bank, [p.x, Y + R * 0.35 + 0.15 * b, p.z], [R * (1 + f * 0.6), R * (0.6 + 0.4 * f), R], {
          seed: rnd() * 90,
          rough: 0.55,
          U: 3,
          V: 5,
          shade: crushed,
          spin: rnd() * 6,
          scale: 0.3,
        })
      }
      for (let s = 92; s < 1390; s += 26) {
        const w = c.road.limit(s, q) + 3.4,
          p = c.at(s, q * w),
          h = 1.9,
          hot = -q * bend(s) > 0.18
        bar(steel, [p.x, Y - 0.1, p.z], [p.x, Y + h, p.z], 0.05, () => [0.05, 0.07, 0.07])
        lamps.push(
          hot ? [p.x, Y + h + 0.1, p.z, 1.7, 1, 0.42, 0.16] : [p.x, Y + h + 0.1, p.z, 1.2, 0.35, 1, 0.78]
        )
      }
    }
    // The swept lane goes into the spare channel of the sun map
    {
      const M = 512,
        d = ground.map.image.data,
        k = ground.span / M,
        [x0, z0] = ground.at
      for (let o = 3; o < d.length; o += 4) d[o] = 0
      for (let s = 76; s < 1402; s += 1.2) {
        const p = c.at(s),
          u = (p.x - x0) / k,
          v = (p.z - z0) / k
        for (let j = -7; j <= 7; j++)
          for (let i = -7; i <= 7; i++) {
            const a = floor(u) + i,
              b = floor(v) + j,
              e = hypot((a + 0.5 - u) * k, (b + 0.5 - v) * k),
              o = (b * M + a) * 4 + 3
            d[o] = max(d[o], 255 * smooth(11.6, 9.6, e))
          }
      }
    }
    const N = 74,
      x0 = -110,
      z0 = -500,
      W = 600,
      ice = new Skin()
    for (let j = 0; j <= N; j++)
      for (let i = 0; i <= N; i++) {
        const x = x0 + (i * W) / N,
          z = z0 + (j * W * 0.82) / N,
          d = shore(x, z)
        ice.p.push(x, Y, z)
        ice.u.push(0, 0)
        ice.c.push(clamp(-d / 60 + 0.5), 0, 0)
        if (i < N && j < N && d < 16) {
          const o = j * (N + 1) + i
          ice.i.push(o, o + N + 1, o + 1, o + 1, o + N + 1, o + N + 2)
        }
      }
    const glass = ice.mesh(sheetOfIce(ground, sun), 'ground')
    glass.userData.raw = true
    const gear = steel.mesh(new T.MeshBasicMaterial({ vertexColors: true, name: 'steel' }), 'steel')
    gear.userData.raw = true
    const blocks = new Skin(),
      spots = []
    for (let k = 0; k < 330; k++) {
      const p = c.at(rnd() * c.len, (rnd() < 0.5 ? -1 : 1) * (15 + rnd() ** 1.8 * 80))
      if (shore(p.x, p.z) > 6) spots.push([p.x, p.z, 0.35 + rnd() ** 5 * 6])
    }
    boulders(blocks, ground, rnd, spots, (p, n, b) => lit(n, 1, 0.5 + b * 0.2))
    const cliff = needles.mesh(stone(c, { tilt: [0, 0], rough: 1 }), 'needle')
    cliff.userData.own = true
    scene.add(
      ground.mesh,
      cliff,
      slabs.mesh(floe, 'plate'),
      bank.mesh(floe, 'bank'),
      blocks.mesh(stone(c, { tilt }), 'rock'),
      gear,
      glass,
      bulbs(lamps),
      star(sun),
      discs([
        [[0.42, 0.3, -0.86], 0.55, 1.05, 0.98, 0.85],
        [[-0.62, 0.22, -0.75], 0.36, 0.9, 0.72, 0.5],
      ])
    )
    return {
      ground,
      day: [1.18, 1.0, 0.94],
      dark,
      sun,
      beam: 1.0,
      bend: 1 / 5200,
      mirror: { level: Y, mesh: glass },
    }
  },

  // Ersa: black glassy rock in a sea of silver dust. The sun stands low ahead of the start line; the way back has it from behind.
  dusk(scene, c, time) {
    const sun = unit(c.data.light.sun),
      rnd = random(14),
      dark = [0.032, 0.056, 0.07],
      lit = daylight(
        sun,
        [1.22, 0.98, 0.72],
        7.0,
        dark.map((x) => x * 1.1)
      ),
      tilt = [(sun[0] / sun[1]) * 0.1, (sun[2] / sun[1]) * 0.1],
      Y = c.data.sea
    const ground = land(c, {
      sun,
      sharp: 9,
      material: stone(c, { tilt }),
      rise: (x, z, d) =>
        5 * fbm(x * 0.012 + 3, z * 0.02) +
        1.8 * fbm(x * 0.05, z * 0.05) +
        7 * max(0, 1 - 2.6 * abs(noise(x * 0.006 + 2, z * 0.017))) * smooth(24, 70, d),
      paint: (x, y, z, n) => lit(n, 1, 0.95 + 0.3 * fbm(x * 0.03, z * 0.03)),
    })
    // Blades of rock, standing in the dust edge on to the sun: [x, z, half width, height, lean, turn]
    // The rock lies in beds: each one a ledge that catches the light, dark joints between them, cracks down through several
    const bed = (y) => {
      const f = y * 0.27 + 0.8 * noise(y * 0.09, 5),
        k = f - floor(f)
      return (k < 0.78 ? k / 0.78 : (1 - k) / 0.22) - 0.5
    }
    const layer = (y, a) => {
      const w = y + 1.3 * noise(a * 0.06, 4) + 0.5 * noise(a * 0.21, 9),
        f = w * 0.27 + 0.8 * noise(w * 0.09, 5),
        v = a * 0.13 + 0.9 * noise(y * 0.05, a * 0.02)
      return (
        (1 + 0.55 * noise(w * 0.62, 3) + 0.22 * noise(w * 1.9, 8)) *
        (1 - 0.55 * smooth(0.13, 0, abs(f - Math.round(f)))) *
        (1 -
          0.6 *
            smooth(0.09, 0, abs(v - Math.round(v))) *
            smooth(-0.1, 0.3, noise(Math.round(v) * 3.7, y * 0.06)))
      )
    }
    const blades = new Skin(),
      blade = (X, Z, r, h, q, a) => {
        const k = X * 0.31 + Z * 0.17,
          y0 = ground.height(X, Z) - 3,
          rows = h > 35 ? 52 : 26,
          cols = h > 35 ? 37 : 23,
          C = cos(a),
          S = sin(a),
          wide = max(1, Math.round((r * 4.2) / 12))
        blades.sheet(
          rows,
          cols,
          (i, j) => {
            const t = i / (rows - 1),
              y = t * (h + 3),
              f = (-(j % (cols - 1)) / (cols - 1)) * TAU,
              g = smooth(0, 0.06, t) * smooth(1, 0.9, t),
              chip = max(0, noise(y * 0.11 + k, cos(f) > 0 ? 3 : 8) - 0.2) * smooth(0.55, 0.95, abs(cos(f)))
            const w =
                r *
                  (1 - t ** 1.7) *
                  (1 +
                    0.16 * noise(t * 7 + k, f) +
                    g *
                      (0.022 * bed(y + 9 * noise(f * 0.8, k)) +
                        0.03 * noise(y * 0.8, f * 4 + k) -
                        0.42 * chip)) +
                0.1,
              b =
                w *
                0.3 *
                (1 +
                  0.4 * noise(f * 2 + k, t * 5) +
                  g * (0.13 * bed(y + 3 * noise(f * 2, k)) + 0.16 * noise(y * 0.45, f * 5 + k)))
            const U = q * h * t * t + r * 0.35 * sin(t * 3 + k),
              V = r * 0.12 * sin(t * 4 + k),
              u = cos(f) * w + U,
              v = sin(f) * b + V
            return [
              X + u * C - v * S,
              y0 + y + (i && i < rows - 1 ? h * 0.012 * noise(f * 4 + k, t * 13) : 0),
              Z + u * S + v * C,
              (j / (cols - 1)) * wide,
              y / 12,
              X + U * C - V * S,
              Z + U * S + V * C,
              u * 1.4 + (sin(f) > 0 ? 40 : 0),
            ]
          },
          (p, n) => lit(n, 1, 0.62 * layer(p[1] - y0, p[7] + k) * (0.9 + 0.3 * fbm(p[1] * 0.1 + k, k))),
          { wrap: true, out: (p) => [p[5], p[1], p[6]] }
        )
        ground.stamp(X, Z, r * 0.8, h)
      }
    for (const b of [
      [-74, -330, 24, 104, 0.12, 0.25],
      [-112, -352, 19, 74, -0.1, 0.1],
      [-44, -372, 14, 58, 0.2, 0.5],
      [92, -250, 12, 44, -0.15, 0.3],
      [62, -640, 30, 92, -0.1, -0.2],
      [180, -300, 11, 38, 0.15, 0.9],
      [340, -300, 22, 70, 0.1, 1.2],
      [345, -60, 18, 60, -0.15, 1.5],
      [118, 20, 13, 46, 0.1, 0.4],
      [330, 150, 24, 80, 0.1, 0.7],
      [-95, -120, 13, 40, 0.1, 0.2],
      [95, 220, 20, 66, 0.12, 0.1],
    ])
      blade(...b)
    // Pairs of them make a gate on every crest the road crosses
    for (let s = 60; s < c.len - 40; s += 2) {
      const a = c.at(s - 2).y,
        b = c.at(s).y,
        e = c.at(s + 2).y
      if (b < a || b <= e || b < Y + 3.2) continue
      for (const q of [-1, 1]) {
        const p = c.at(s, q * (19 + 2 * rnd()))
        if (c.project(p.x, p.z).d > 18) blade(p.x, p.z, 3.1 + rnd(), 10 + rnd() * 8, 0, (rnd() - 0.5) * 0.9)
      }
      s += 40
    }
    const rubble = new Skin(),
      spots = []
    for (let k = 0; k < 420; k++) {
      const p = c.at(rnd() * c.len, (rnd() < 0.5 ? -1 : 1) * (15 + rnd() ** 1.8 * 75))
      spots.push([p.x, p.z, 0.35 + rnd() ** 5 * 6])
    }
    boulders(rubble, ground, rnd, spots, (p, n, b) => lit(n, 1, 0.6 + b * 0.25))
    // Marker lamps wherever the road is under the dust, so close that they draw the line
    const steel = new Skin(),
      lamps = []
    for (let s = 0; s < c.len; s += 13) {
      const y = c.at(s).y
      if (y > Y + 2.2) continue
      for (const q of [-1, 1]) {
        const p = c.at(s, q * (c.road.limit(s, q) + 1.7))
        bar(steel, [p.x, p.y - 0.9, p.z], [p.x, p.y + 1.5, p.z], 0.06, () => [0.05, 0.055, 0.06])
        lamps.push([p.x, p.y + 1.6, p.z, 1.5, ...(q < 0 ? [1, 0.7, 0.38] : [1, 0.93, 0.82])])
      }
    }
    const rock = blades.mesh(stone(c, { tilt: [0, 0], rough: 1 }), 'blade')
    rock.userData.own = true
    const gear = steel.mesh(new T.MeshBasicMaterial({ vertexColors: true, name: 'steel' }), 'steel')
    gear.userData.raw = true
    const parted = splashes(Y),
      mist = {
        sea: [Y, 1.5, 0.025, 1],
        haze: [0.0009, 34, 8, 0.5],
        away: [0.036, 0.062, 0.078],
        sun: [0.78, 0.53, 0.29],
      }
    scene.add(
      ground.mesh,
      rock,
      rubble.mesh(stone(c, { tilt }), 'rock'),
      gear,
      bulbs(lamps),
      seaOfDust(c, Y, sun, mist, time, parted.at),
      puffs(Y, sun, mist, parted.at),
      afterglow(sun, mist),
      star(sun),
      discs([
        [[-0.72, 0.3, -0.6], 0.5, 1.0, 0.9, 0.95],
        [[0.62, 0.3, 0.72], 1.2, 0.95, 0.86, 0.72],
      ])
    )
    return {
      ground,
      day: [1.24, 1.04, 0.82],
      dark,
      sun,
      from: sun,
      rim: [1, 0.76, 0.48, 0.8],
      beam: 3.0,
      bend: 1 / 5200,
      mist,
      tick: parted.tick,
    }
  },

  // S/2018 J 4: a broken comet over a great crater. A warm sun from behind the start, the comet's own cold light from ahead. The road leaps in
  // over the rim and rides round under a steep wall of banded rock; the bowl falls away on the inside to a mouth of broken slabs that smokes.
  comet(scene, c, time) {
    const sun = unit(c.data.light.sun),
      from = unit([0.03, 0.27, -0.96]),
      rnd = random(23),
      dark = [0.034, 0.076, 0.15],
      warm = daylight(sun, [1.16, 1.02, 0.82], 6.4, dark),
      tilt = [(sun[0] / sun[1]) * 0.4, (sun[2] / sun[1]) * 0.4],
      C = c.data.great
    const lit = (n, open = 1, k = 1) => {
      const l = max(0, (dot(n, from) + 0.45) / 1.45) ** 1.6 * k,
        o = warm(n, open, k)
      return [o[0] + 0.72 * l, o[1] + 0.98 * l, o[2] + 1.34 * l]
    }
    const out = (x, z) => hypot(x - C.x, z - C.z),
      turn = (x, z) => {
        const a = Math.atan2(C.z - z, C.x - x) * 57.296
        return a < -90 ? a + 360 : a
      },
      ring = (f) => 105 + 40 * smooth(20, 185, f) // degrees round from the west, and how far out the road runs there
    // The wall: how high it stands above the road, metres out from the road's middle
    const tall = (f) => smooth(-6, 16, f) * smooth(186, 166, f),
      crest = (f) => 7 + 4.5 * noise(f * 0.11, 2) + 2.2 * noise(f * 0.37, 6),
      foot = 16.5,
      deepest = (f) => 21 + 5 * noise(f * 0.09, 9)
    const table = Array.from({ length: 194 }, (_, i) => {
      const f = i - 6,
        a = f / 57.296
      return [
        ring(f) + foot,
        deepest(f),
        c.ground(C.x - ring(f) * cos(a), C.z - ring(f) * sin(a)),
        crest(f),
        tall(f),
      ]
    })
    const field = (x, z) => {
      const f = turn(x, z)
      if (f < -6 || f > 186) return -99
      const [R, W, y, top, k] = table[floor(f + 6)],
        o = out(x, z) - R
      return o < 0 || o > W + 14 ? -99 : lerp(y, top, min(1, o / W) * k)
    }
    const flat = hypot(sun[0], sun[2]),
      shade = (x, y, z) => {
        let k = 1
        if (out(x, z) < C.rim + 10)
          for (let d = 4; d < 76 && k > 0; d += 6)
            k = min(
              k,
              smooth(
                2.2,
                -1.2,
                field(x + (sun[0] / flat) * d, z + (sun[2] / flat) * d) - y - (d * sun[1]) / flat
              )
            )
        return k
      }
    // Frost stays where the sun comes least: on the far side of the bowl
    const rime = (x, y, z, o) => {
      const f = turn(x, z),
        k =
          (1 - 0.75 * o) *
          smooth(96, 150, f) *
          smooth(-0.3, 0.25, fbm(x * 0.045 + y * 0.09, z * 0.045) + 0.35 * noise(f * 1.1, y * 0.45))
      return (v) => v.map((q, i) => q + (1 - o) * [0.16, 0.26, 0.42][i] + k * [1.15, 1.75, 2.5][i])
    }
    const beds = [
      [1.2, 1.14, 1.04],
      [0.64, 0.6, 0.56],
      [0.44, 0.32, 0.27],
      [1.14, 0.94, 0.72],
      [0.27, 0.28, 0.33],
      [1.0, 1.0, 0.98],
      [0.66, 0.45, 0.35],
    ].map((b) => new T.Vector3(...b))
    // The beds are drawn per pixel: each layer its own rock, thin seams in it, pale scree running down over them
    const own = {
      name: 'beds',
      uniforms: {
        uBowl: { value: new T.Vector4(C.x, C.z, C.floor, C.rim + 16) },
        uBed: { value: beds },
        uIce: { value: new T.Vector3(c.at(926).x, c.at(926).z, 14.6) },
      },
      head: 'uniform vec4 uBowl;uniform vec3 uBed[7],uIce;\n',
      paint: `
  {vec2 e=vOn.xz-uBowl.xy;float r=length(e),a=atan(e.y,e.x),in_=smoothstep(uBowl.z-4.,uBowl.z+12.,r)*smoothstep(uBowl.w+12.,uBowl.w+1.,r);
  if(in_>0.){float q=(vOn.y+60.+1.1*sin(e.x*.031)*sin(e.y*.027)+.35*(wide.g/max(mean.g,.01)-1.))/3.9,f=fract(q);int i=int(mod(floor(q),7.)),j=int(mod(floor(q)+1.,7.));
    vec3 b=mix(uBed[i],uBed[j],smoothstep(.90,1.,f))*(1.-.30*smoothstep(.10,.0,abs(f-.37))-.22*smoothstep(.06,.0,abs(f-.68)))*(1.-.45*smoothstep(.86,.95,f)*smoothstep(1.,.95,f));
    float fan=smoothstep(.45,1.,.62*sin(a*19.+3.*sin(a*5.))+.45*sin(a*47.+r*.03));
    diffuseColor.rgb*=mix(vec3(1.),mix(mix(b,vec3(1.06,1.03,.98),fan*.5),vec3(1.15),.82*smoothstep(.35,1.1,vColor.b-vColor.r)),in_);}
  // The broken face of the fallen piece: the layers it froze in, dusty ones between clear ones, and cracks
  vec2 m=abs(vOn.xz-uIce.xy);float ice=smoothstep(.25,.9,vColor.b-vColor.r)*step(m.x,uIce.z+7.)*step(m.y,46.);
  if(ice>0.){float h=vOn.y*.55+vOn.z*.16*sign(vOn.x-uIce.x)+1.2*sin(vOn.z*.11)+.35*(wide.g/max(mean.g,.01)-1.),k=fract(h*.27),d=fract(h*.81+.2);
    float lay=mix(.26,1.35,smoothstep(.0,.10,k)*smoothstep(1.,.62,k))*(1.-.35*smoothstep(.22,.0,abs(d-.5)));
    diffuseColor.rgb*=mix(vec3(1.),mix(vec3(1.06,.95,.84),vec3(1.),smoothstep(.4,1.,lay))*lay,ice);}}`,
    }
    const X = C.x - 4,
      Z = C.z + 2
    const ground = land(c, {
      sun,
      sharp: 14,
      n: 190,
      material: stone(c, { tilt, own }),
      cover: shade,
      rise: (x, z, d) => {
        const r = out(x, z),
          f = turn(x, z)
        return (
          (6 * fbm(x * 0.012 + 5, z * 0.012) + 2 * fbm(x * 0.05, z * 0.05)) * smooth(190, 235, r) +
          1.1 * fbm(x * 0.07, z * 0.07) -
          17 * smooth(ring(f) - 14, ring(f) - 62, r) * smooth(-40, 0, f)
        )
      },
      // A light blanket lies around the rim, in rays; frost has settled round the mouth in the middle
      paint: (x, y, z, n) => {
        const r = out(x, z),
          f = Math.atan2(z - C.z, x - C.x),
          ray =
            smooth(0.1, 0.6, noise(f * 7, 1)) *
            smooth(C.rim + 130, C.rim, r) *
            smooth(C.rim - 10, C.rim + 6, r),
          k = (0.9 + 0.3 * fbm(x * 0.03, z * 0.03)) * (1 + 0.25 * ray),
          far = smooth(0.0, 0.55, fbm(x * 0.008 + 4, z * 0.008))
        const g = hypot(x - X, z - Z),
          ice = smooth(74 + 26 * noise(Math.atan2(z - Z, x - X) * 5, 3), 26, g) * 0.85
        return rime(
          x,
          y,
          z,
          r < C.rim && turn(x, z) > 88 ? shade(x, y, z) : 1
        )(lit(n, 1, k)).map(
          (v, i) =>
            v *
            lerp(
              lerp(
                [1.04, 1.0, 0.94][i],
                [0.74, 0.7, 0.7][i],
                far * (1 - ray) * smooth(C.rim - 8, C.rim + 20, r)
              ),
              [1.05, 1.32, 1.72][i],
              ice
            )
        )
      },
    })
    // The wall itself, in ledges, with buttresses and gullies, and a sharp crest
    const wall = new Skin(),
      rows = 30,
      cols = 196,
      ledge = (y, f) => {
        const q = (y + 60) / 3.9 + 0.4 * noise(f * 0.2, 3),
          k = q - floor(q)
        return (k < 0.8 ? k / 0.8 : (1 - k) / 0.2) - 0.5
      }
    wall.sheet(
      cols,
      rows,
      (i, j) => {
        const f = lerp(-7, 187, i / (cols - 1)),
          R = ring(f),
          a = f / 57.296,
          at = (o) => [C.x - (R + o) * cos(a), C.z - (R + o) * sin(a)],
          T_ = tall(f),
          W = deepest(f),
          [bx, bz] = at(foot),
          y0 = min(c.ground(bx, bz), ground.height(bx, bz)) - 1.5,
          top = crest(f) + 0.8 * noise(f * 1.7, 4)
        const t = min(1, j / (rows - 4)),
          back = max(0, j - (rows - 4)),
          y = lerp(y0, top, t ** 0.92 * T_),
          g = smooth(0, 0.12, t) * T_
        let o =
            foot +
            W * (t * 0.86 + 0.14 * t * t) +
            g *
              (2.1 * ledge(y, f) +
                (3.4 * noise(f * 0.42, 1) + 1.7 * noise(f * 1.3, t * 2)) * (1 - t * 0.5) +
                0.6 * noise(f * 4, y * 0.5)),
          h = y
        if (back) {
          o += [0, 2.5, 11, 30][back]
          const [p, q] = at(o)
          h =
            back > 2
              ? ground.height(p, q) - 2.5
              : lerp(ground.height(p, q) - 2.5, y - (back > 1 ? 1.2 : -0.35), T_)
        }
        const [x, z] = at(o)
        return [x, h, z, i * 0.17, h / 14, t, back, -cos(a), -sin(a)]
      },
      (p, n) => {
        const o = shade(p[0] - p[7] * 1.5, p[1] + 1, p[2] - p[8] * 1.5),
          e = smooth(0.93, 1, p[5]) * (p[6] < 2 ? 1 : 0)
        return rime(
          ...p.slice(0, 3),
          o
        )(lit(n, o, (0.8 + 0.22 * fbm(p[0] * 0.06, p[1] * 0.09 + p[2] * 0.06)) * (1 + 0.9 * e))).map(
          (v, i) => v + e * (1 - o) * [4.2, 3.2, 2.0][i]
        )
      },
      { out: (p) => [p[0] + p[7] * 60, p[1] - 70, p[2] + p[8] * 60] }
    )
    // A mouth: slabs of dark rock broken up and outward round a throat, frost on whatever faces the vapour
    const slabs = new Skin(),
      slab = (x, z, a, w, th, h, lean, k) => {
        const y0 = ground.height(x, z) - h * 0.12,
          C_ = cos(a),
          S = sin(a)
        slabs.sheet(
          13,
          17,
          (i, j) => {
            const t = i / 12,
              f = ((j % 16) / 16) * TAU,
              cu = cos(f),
              su = sin(f),
              e = max(abs(cu), abs(su)),
              s = noise(k, 7) > 0 ? 1 : -1,
              cut = 1 - 0.3 * (1 + (s * cu) / e) * 0.55 - 0.12 * noise(cu * 4 + k, su * 2),
              step = 0.1 * (floor(t * 4 + noise(k, 1)) % 2 ? 1 : -1) * (abs(cu / e) > 0.8 ? 1 : 0)
            const W = w * (1 - 0.3 * t + step + 0.1 * noise(t * 6 + k, cu * 2)),
              D = th * (1 - 0.4 * t) * (1 + 0.22 * noise(t * 7, cu * 3 + k)),
              off = lean * h * t + 0.05 * h * noise(k, t * 4),
              y = h * 1.15 * t * lerp(1, cut, smooth(0.15, 0.9, t))
            return [
              x + C_ * ((su / e) * D + off) - ((S * cu) / e) * W,
              y0 + y,
              z + S * ((su / e) * D + off) + ((C_ * cu) / e) * W,
              (j / 16) * 4,
              (t * h) / 7,
              t,
              su / e,
              x + C_ * off,
              z + S * off,
            ]
          },
          (p, n) => {
            const ice = clamp(
              smooth(0.4, 0.8, p[5] + 0.3 * noise(p[0] * 0.3 + p[1] * 0.2, p[2] * 0.3)) +
                0.55 * smooth(0.2, -0.7, p[6]) * smooth(0.15, 0.6, p[5])
            )
            return lit(n, 1, 1).map((v, i) => v * lerp([0.4, 0.36, 0.32][i], [0.92, 1.22, 1.62][i], ice))
          },
          { wrap: true, out: (p) => [p[7], p[1], p[8]] }
        )
      }
    const mouth = (x, z, R, H, n, k) => {
      for (let i = 0; i < n; i++) {
        const a = ((i + 0.7 * rnd() - 0.35) / n) * TAU + k,
          big = i % 4 === 1,
          h = H * (big ? 0.85 + 0.25 * rnd() : 0.28 + 0.34 * rnd())
        slab(
          x + R * cos(a),
          z + R * sin(a),
          a + rnd() * 0.5 - 0.25,
          R * (big ? 0.5 : 0.28 + 0.22 * rnd()),
          R * (0.15 + 0.1 * rnd()),
          h,
          0.14 + 0.42 * rnd(),
          i * 2.3 + k
        )
      }
      ground.stamp(x, z, R * 1.15, H * 0.75)
    }
    mouth(X, Z, 22, 47, 12, 0.55)
    mouth(X + 3, Z - 2, 11, 27, 6, 1.7)
    const vents = [
      [[X, ground.height(X, Z) + 7, Z], unit([-0.05, 1, 0.04]), 132],
      [[X - 7, ground.height(X, Z) + 5, Z + 5], unit([-0.26, 1, 0.12]), 92],
      [[X + 8, ground.height(X, Z) + 5, Z - 4], unit([0.2, 1, -0.1]), 78],
    ]
    // The second sight, where the second leap comes down: a piece of the comet has fallen here and split. The road runs through the cleft.
    // Dark crust outside; blue ice inside, in the layers it froze in. Jupiter stands in the gap.
    const M = c.at(926),
      halves = []
    for (const q of [-1, 1]) {
      const [RX, RY, RZ, dz] = q < 0 ? [40, 47, 35, -3] : [33, 36, 31, 5],
        Z0 = M.z + dz,
        y0 = min(ground.height(M.x + q * 16, Z0), ground.height(M.x + q * (16 + RX * 0.7), Z0)) - 6,
        k = q * 9 + 4
      const face = (z, y) =>
        13.5 +
        1.1 * abs(noise(z * 0.11 + k, y * 0.13)) * 2 +
        0.9 * abs(noise(z * 0.4, y * 0.3 + k)) +
        0.2 * max(0, y - 17) +
        (y > 15 ? 2.2 * noise(z * 0.09, y * 0.1 + k) : 0)
      wall.sheet(
        30,
        65,
        (i, j) => {
          const f = (PI * (q < 0 ? j : 64 - j)) / 64,
            out = i > 12,
            t = min(1, i / 12),
            o = out ? (((i - 13) / 16) * PI) / 2 : 0,
            cf = cos(f),
            sf = max(0, sin(f)) ** 0.8
          const rag =
              1 +
              0.17 * noise(f * 2.2 + k, o * 2) +
              0.13 * (1 - 2.4 * abs(noise(f * 4.5 + k, o * 3 + 3))) +
              0.05 * noise(f * 14 + k, o * 9),
            R = t * rag
          const z = RZ * R * cf,
            y = RY * R * sf,
            g = face(z, y)
          return out
            ? [
                M.x + q * (g + RX * sin(o) * (1 + 0.22 * noise(f * 2 + k, o * 3))),
                y0 + RY * rag * cos(o) * sf,
                Z0 + RZ * rag * cos(o) * cf,
                (o * RX) / 10,
                (f * (RY + RZ)) / 20,
                1 + (i - 13) / 16,
                y,
                M.x + q * (14 + RX * 0.4),
                Z0,
              ]
            : [
                M.x + q * (g + 1.2 * smooth(0.9, 1, t)),
                y0 + y,
                Z0 + z,
                z / 10,
                y / 10,
                t,
                y,
                M.x + q * (14 + RX * 0.4),
                Z0,
              ]
        },
        (p, n, i) => {
          const h = p[6] - 4
          if (i > 12) {
            const ice = smooth(1.16, 1.0, p[5] + 0.16 * noise(p[1] * 0.2, p[2] * 0.2))
            return lit(n, 0.5 + 0.5 * smooth(0, 9, p[1] - y0), 1).map(
              (v, i) => v * lerp([0.6, 0.52, 0.45][i], [1.0, 1.2, 1.5][i], ice)
            )
          }
          const e = smooth(0.55, 1, p[5]),
            glow = 0.75 + 1.5 * e * e + 1.1 * smooth(3, 30, h)
          return lit(n, 0.35 + 0.65 * smooth(4, 30, h), 0.9).map(
            (v, i) => v * [0.8, 1.0, 1.2][i] + glow * [0.62, 1.22, 1.95][i]
          )
        },
        { out: (p) => [p[7], y0 + RY * 0.3, p[8]] }
      )
      halves.push([M.x + q * (16 + RX * 0.45), y0 + RY * 0.93, Z0])
    }
    for (const [i, p] of halves.entries()) vents.push([p, unit([0.1 - 0.25 * i, 1, 0.1]), 58 - 10 * i])
    // Smaller ones along the way home
    for (const [s, q, R, H] of [
      [1068, 1, 6, 10],
      [1150, -1, 7, 14],
      [1262, 1, 5.5, 10],
      [1345, -1, 8, 15],
      [1440, 1, 5.5, 9],
      [1530, -1, 7, 13],
    ]) {
      const p = c.at(s, q * (c.road.limit(s, q) + 9 + R * 1.7))
      if (c.project(p.x, p.z).d < 13 + R * 2) continue
      mouth(p.x, p.z, R, H, 7, s * 0.37)
      vents.push([[p.x, ground.height(p.x, p.z) + 1, p.z], unit([0.06, 1, 0.05]), 30 + H])
    }
    // What was thrown out: around the mouth, down the wall, over the rim
    const rubble = new Skin(),
      spots = []
    for (let k = 0; k < 130; k++) {
      const a = rnd() * TAU,
        r = 30 + rnd() ** 1.5 * 52
      spots.push([X + r * cos(a), Z + r * sin(a), 0.5 + rnd() ** 4 * 5])
    }
    for (let k = 0; k < 420; k++) {
      const p = c.at(rnd() * c.len, (rnd() < 0.5 ? -1 : 1) * (15 + rnd() ** 1.9 * 75)),
        f = turn(p.x, p.z),
        o = out(p.x, p.z) - ring(f)
      if ((f > -8 && f < 188 && o > 11 && o < 52) || hypot(p.x - M.x, p.z - M.z) < 56) continue
      spots.push([p.x, p.z, 0.35 + rnd() ** 5 * 6])
    }
    boulders(rubble, ground, rnd, spots, (p, n, b) => lit(n, 1, 0.6 + b * 0.3))
    const cliff = wall.mesh(stone(c, { tilt: [0, 0], own, options: { side: T.DoubleSide } }), 'wall'),
      rock = slabs.mesh(stone(c, { tilt: [0, 0] }), 'mouths')
    cliff.userData.own = rock.userData.own = true
    scene.add(
      ground.mesh,
      cliff,
      rock,
      rubble.mesh(stone(c, { tilt }), 'rock'),
      vapour(vents, time, [0.56, 0.67, 0.82], [0.98, 0.9, 0.8]),
      comet(unit([0.87, 0.45, 0.22]), from),
      star(sun)
    )
    return {
      ground,
      day: [1.22, 1.1, 0.92],
      dark: [0.044, 0.07, 0.112],
      sun,
      rim: [0.5, 0.76, 1.12, 1.3],
      from,
      beam: 1.6,
      bend: 1 / 4200,
    }
  },

  // Ananke: white frost under a very low sun, ice crystals in the sky around it, blue shadows as long as the hills allow.
  // The parent body hangs in pieces over the basin, and stones from it come down beside the road.
  shards(scene, c, time) {
    const sun = unit(c.data.light.sun),
      rnd = random(49),
      [C0, C1] = c.data.chute,
      tilt = [sun[0] * 0.9, sun[2] * 0.9]
    const lit = (n, open = 1, k = 1) => {
      const e = max(0, dot(n, sun)) ** 0.45,
        l = ((19 * e) / (1 + 0.62 * e)) * open * k,
        s = (0.55 + 0.45 * n[1]) * k
      return [1.1 * l + 0.5 * s, 0.96 * l + 1.05 * s, 0.76 * l + 2.15 * s]
    }
    const pieces = broken(random(12), 15),
      FROST = [1.0, 1.06, 1.14],
      ROCK = [0.6, 0.43, 0.31]
    // Frost lies on what faces up; breaks show the inside: pale stone outside, darker and browner towards the core
    const inner = (p, deep) => {
      const b = 0.75 + 0.35 * smooth(-0.3, 0.3, noise(deep * 9, p[0] * 0.02 + p[2] * 0.02))
      return [0.78, 0.68, 0.57].map((v, i) => lerp([0.52, 0.3, 0.18][i], v, smooth(0.25, 0.85, deep)) * b)
    }
    // Banks of frost on both sides of the run: high outside the bends, low inside. Their heights go on a grid first, for the shadows
    const step = 3.4,
      count = Math.ceil((C1 - C0) / step),
      turning = Array.from({ length: count + 1 }, (_, j) => {
        const s = C0 + j * step,
          a = c.at(s - 9),
          b = c.at(s + 9)
        return Math.atan2(sin(b.a - a.a), cos(b.a - a.a)) / 18
      })
    const bank = (j, q, t) => {
      const s = C0 + j * step,
        k = turning[j] * q,
        H =
          (7.0 + 300 * max(-0.01, -k) + 2.2 * noise(s * 0.05, q * 3) + 0.8 * noise(s * 0.21, q)) *
          smooth(C0, C0 + 40, s) *
          smooth(C1, C1 - 55, s),
        foot = c.road.limit(s, q) + 2.2
      return [
        s,
        q *
          (foot +
            7.6 * t ** 0.62 * (1 - 0.25 * smooth(0, 0.03, k)) +
            0.8 * noise(s * 0.09, t * 2 + q * 5) * t),
        c.at(s, q * foot).y - 0.7 + H * t ** 1.9,
        H,
      ]
    }
    const W = 300,
      cell = 3,
      gx = c.center.x - (W * cell) / 2,
      gz = c.center.z - (W * cell) / 2,
      top = new Float32Array(W * W).fill(-999),
      box = [9e9, -9e9, 9e9, -9e9]
    for (let j = 0; j <= count; j++)
      for (const q of [-1, 1])
        for (const t of [0.7, 1]) {
          const [s, o, y] = bank(j, q, t),
            p = c.at(s, o),
            u = round((p.x - gx) / cell),
            v = round((p.z - gz) / cell)
          for (let a = -1; a < 2; a++)
            for (let b = -1; b < 2; b++) {
              const i = (v + a) * W + u + b
              top[i] = max(top[i], y - (a || b ? 0.8 : 0))
            }
          box[0] = min(box[0], p.x - 5)
          box[1] = max(box[1], p.x + 5)
          box[2] = min(box[2], p.z - 5)
          box[3] = max(box[3], p.z + 5)
        }
    const flat = hypot(sun[0], sun[2]),
      far = [(sun[0] / flat) * 105, (sun[2] / flat) * 105],
      shade = (x, y, z) => {
        let k = 1
        if (
          max(x, x + far[0]) < box[0] ||
          min(x, x + far[0]) > box[1] ||
          max(z, z + far[1]) < box[2] ||
          min(z, z + far[1]) > box[3]
        )
          return 1
        for (let d = 5; d < 105 && k > 0; d += 3) {
          const u = round((x + (sun[0] / flat) * d - gx) / cell),
            v = round((z + (sun[2] / flat) * d - gz) / cell)
          if (u < 0 || v < 0 || u >= W || v >= W) break
          k = min(k, smooth(1.6, -0.6, top[v * W + u] - y - (d * sun[1]) / flat))
        }
        return k
      }
    const ground = land(c, {
      sun,
      sharp: 12,
      n: 190,
      material: stone(c, { tilt, rough: 0.6 }),
      cover: (x, y, z) => shade(x, y, z),
      rise: (x, z, d) => {
        const r = fbm(x * 0.011 + 3, z * 0.011)
        return (
          15 * r +
          smooth(60, 90, d) * 10 * max(0, r) +
          1.5 * (1 - abs(noise(x * 0.05 + z * 0.03, z * 0.05 - x * 0.02)))
        )
      },
      // Wind has never blown here: the frost is thin on the hills and thick in the hollows
      paint: (x, y, z, n) => {
        const bare = smooth(
            0.12,
            0.5,
            fbm(x * 0.014 + 9, z * 0.014) + 0.35 * noise(x * 0.09, z * 0.09) + (1 - n[1]) * 2.4 + 0.02
          ),
          k = 0.92 + 0.14 * fbm(x * 0.06, z * 0.06)
        return lit(n, 1, k).map((v, i) => v * lerp(FROST[i], ROCK[i] * 1.25, bare * 0.85))
      },
    })
    const banks = new Skin()
    for (const q of [-1, 1])
      banks.sheet(
        count + 1,
        14,
        (j, i_) => {
          const i = q > 0 ? i_ : 13 - i_,
            t = min(1, i / 9),
            back = max(0, i - 9),
            [s, o, y0, H] = bank(j, q, t),
            p = c.at(s, o + q * back * back * 0.95),
            low = ground.height(p.x, p.z) - 1
          return [
            p.x,
            back ? lerp(max(y0 + H * (0.02 - 0.06 * back * back), low), low, back / 4) : y0,
            p.z,
            s / 9,
            abs(o) / 9 + i * 0.05,
            t,
            back,
            H,
          ]
        },
        (p, n) => {
          const ice = smooth(0.75, 0.2, p[5] + 0.35 * noise(p[3] * 2.3, p[1] * 0.3)) * (p[6] ? 0 : 1)
          return lit(n, shade(p[0], p[1] + 0.6, p[2]), 1).map(
            (v, i) => v * lerp(FROST[i], [0.7, 0.9, 1.08][i], ice) + [0.1, 0.24, 0.46][i] * ice * 0.7
          )
        },
        { out: (p) => [p[0], p[1] - 50, p[2]] }
      )
    // Fragments: great ones along the way up, small ones everywhere
    const rubble = new Skin(),
      place = (x, z, r, sink = 0.25) => {
        const at = [x, ground.height(x, z) + r * (0.62 - sink), z],
          a = rnd() * TAU,
          b = (rnd() - 0.5) * 2.4
        chip(
          rubble,
          pieces[(rnd() * pieces.length) | 0],
          at,
          r * 2.0,
          turned(a, b),
          (p, n, crust, deep) => {
            const f = smooth(0.35, 0.75, n[1] + 0.25 * noise(p[0] * 0.5, p[2] * 0.5))
            return lit(n, 0.55 + 0.45 * smooth(-0.2, 0.6, (p[1] - at[1]) / r + 0.4), 1).map(
              (v, i) => v * lerp(crust ? ROCK[i] : inner(p, deep)[i], FROST[i], f)
            )
          },
          r > 5 ? 22 : r > 2 ? 12 : 8,
          r > 5 ? 32 : r > 2 ? 16 : 11
        )
        ground.stamp(x, z, r * 0.95, r * 1.5)
      }
    for (const [s, o, r] of [
      [1085, -28, 11],
      [1120, 30, 14],
      [1178, -33, 16],
      [1290, 31, 13],
      [1335, -30, 12],
      [1392, 32, 17],
      [1440, -34, 14],
      [150, -46, 15],
      [60, 44, 12],
      [30, -60, 18],
    ]) {
      const p = c.at(s, o)
      if (c.project(p.x, p.z).d > r + 12) place(p.x, p.z, r)
    }
    for (let k = 0; k < 95; k++) {
      const s = rnd() * c.len,
        p = c.at(s, (rnd() < 0.5 ? -1 : 1) * (19 + rnd() ** 1.7 * 85)),
        r = 0.8 + rnd() ** 4 * 6
      if (c.project(p.x, p.z).d > 14 + r * 1.6) place(p.x, p.z, r)
    }
    // The stones that come down
    const from = unit([0.6, 0.52, 0.6]),
      SPEED = 46,
      LEAD = 4.2,
      stones = c.data.falls.map(([s, o, r], k) => {
        const p = c.at(s, o),
          spin = { value: 0 },
          sk = new Skin()
        chip(
          sk,
          pieces[(k * 4 + 2) % pieces.length],
          [0, 0, 0],
          1.75,
          (v) => v,
          (q, n) => normal(n),
          18,
          28
        )
        const m = sk.mesh(
          rock(c, 'body', faced(sun, [13, 10.4, 7.6], [0.45, 0.8, 1.5], 2, spin), {
            options: { fog: false },
            head: FACE,
            body: [PALE, FACED],
          }),
          'moonlet'
        )
        m.matrixAutoUpdate = true
        m.scale.setScalar(r)
        m.userData.raw = true
        scene.add(m)
        return { m, spin, r, s, k, x: p.x, z: p.z, y: ground.height(p.x, p.z) + r * 0.35, born: -99 }
      })
    const hits = stones.map((o) => new T.Vector4(o.x, o.y, o.z, 99)),
      moons = Array.from({ length: 6 }, () => new T.Vector4())
    let last = 0
    // The parent: its pieces a little apart, and what came loose drawn out on both sides
    const sky = new Skin(),
      mid = unit([0.66, 0.2, 0.72]),
      FAR = 560,
      R = 128,
      side = unit([mid[2], 0, -mid[0]]),
      up = [
        mid[1] * side[2] - mid[2] * side[1],
        mid[2] * side[0] - mid[0] * side[2],
        mid[0] * side[1] - mid[1] * side[0],
      ],
      air = [0.01, 0.016, 0.03]
    const tone = (p, n, crust, deep) => {
      const l = max(0, dot(n, sun)) ** 0.8,
        b = crust
          ? [0.92, 0.84, 0.73]
          : [0.8, 0.6, 0.42].map((v, i) => lerp([0.5, 0.2, 0.09][i], v, smooth(0.2, 0.8, deep)))
      return b.map((v, i) => v * l * 1.15 + air[i])
    }
    for (const P of pieces) {
      const s = P[0],
        open = 1.2 + 0.75 * max(0, s[0] * side[0] + s[1] * side[1] + s[2] * side[2]),
        at = mid.map((v, i) => v * FAR + s[i] * R * open + side[i] * R * 0.1 * s[0])
      chip(sky, P, at, R * 0.965, turned(s[1] * 0.16, s[2] * 0.16), tone, 24, 36)
    }
    for (let k = 0; k < 150; k++) {
      const f = (rnd() < 0.62 ? 1 : -1) * (0.55 + rnd() ** 1.6 * 3.1),
        w = 0.1 + 0.07 * abs(f),
        at = mid.map(
          (v, i) =>
            v * FAR +
            side[i] * R * f +
            up[i] * R * (0.42 * f * (f > 0 ? 0.5 : 0.35) + (rnd() + rnd() - 1) * w) +
            v * (rnd() - 0.5) * 90
        )
      chip(
        sky,
        pieces[k % pieces.length],
        at,
        1.6 + rnd() ** 4 * 17,
        turned(rnd() * 6, rnd() * 6),
        tone,
        5,
        7
      )
    }
    const parent = sky.mesh(
      new T.ShaderMaterial({
        vertexColors: true,
        name: 'parent',
        uniforms: { mid: vec(mid.map((v) => v * FAR)), sun: vec(sun.map((v) => v * 0.035)), R: { value: R } },
        vertexShader: `uniform vec3 mid;uniform float R;varying vec3 k,q;void main(){k=color;q=(position-mid)/R;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=p;gl_Position.z=p.w*(.9997+.00028*clamp((length(position)-300.)/500.,0.,1.));}`,
        // Relief from the difference in height towards the sun: broad swells, craters, grain
        fragmentShader: `uniform vec3 sun;varying vec3 k,q;
        float h3(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
        float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
        float pit(vec3 p,float s){vec3 i=floor(p*s),f=fract(p*s)-.5;float d=length(f-.35*(vec3(h3(i),h3(i+7.),h3(i+13.))-.5))/(.16+.24*h3(i+3.));return d<1.?-(1.-d*d)+.35*smoothstep(.6,1.,d):.35*exp(-(d-1.)*6.);}
        float up(vec3 p){return .9*n3(p*3.1)+.45*n3(p*7.3)+.22*n3(p*17.)+.11*n3(p*39.)+.20*pit(p,3.2)+.13*pit(p+3.,6.7);}
        void main(){float a=up(q),d=a-up(q+sun);gl_FragColor=vec4(pow(max(k*clamp(1.+4.2*d,.05,2.4)*(.72+.34*a),0.),vec3(.4545)),1.);}`,
      }),
      'comet'
    )
    parent.frustumCulled = false
    parent.userData.far = true
    parent.userData.raw = true
    const wall = banks.mesh(stone(c, { tilt, rough: 0.35 }), 'banks')
    wall.userData.own = true
    scene.add(
      ground.mesh,
      wall,
      rubble.mesh(stone(c, { tilt: [0, 0], rough: 0.8 }), 'rock'),
      parent,
      curtains(hits, sun, [1.15, 0.98, 0.76], [0.22, 0.34, 0.58]),
      halo(sun),
      star(sun)
    )
    return {
      ground,
      day: [1.28, 1.1, 0.86],
      dark: [0.115, 0.185, 0.325],
      sun,
      moons,
      rim: [1.3, 1.0, 0.66, 1.2],
      from: sun,
      beam: 0.9,
      bend: 1 / 3000,
      tick(t, race) {
        if (t < last) for (const o of stones) o.born = -99
        last = t
        for (const o of stones) {
          // In a race each stone sets out when the player comes near; in the menu they simply follow one another
          const go = race
            ? race.player.s > o.s - 88 - LEAD * 40 && race.player.s < o.s + 200
            : t % 26 > o.k * 2.2 && t % 26 < o.k * 2.2 + 1
          if (go && o.born < 0) o.born = t
          else if (!race && t % 26 < 0.5) o.born = -99
          const a = o.born < 0 ? -1 : t - o.born,
            b = o.born < 0 ? LEAD : max(0, LEAD - a),
            d = b * SPEED,
            h = hits[o.k]
          o.m.visible = o.born >= 0
          o.spin.value = o.k + (LEAD - b) * (0.5 + 0.1 * o.k)
          o.m.rotation.y = o.spin.value
          o.m.position.set(o.x + from[0] * d, o.y + from[1] * d, o.z + from[2] * d)
          h.w = o.born < 0 || a < LEAD ? 99 : a - LEAD
          if (o.m.visible) moons[o.k].set(o.m.position.x, o.m.position.y, o.m.position.z, o.r * 1.15)
          else moons[o.k].set(0, -9999, 0, 0.001)
        }
      },
    }
  },

  // Dia: steel-blue ground, embers in the shade, and a survey ship in two pieces. The tail stands in the ground, engines up; the hold
  // lies at the end of the furrow it ploughed, open at both ends, with holes that let the sun in.
  wreck(scene, c, time) {
    // Where the pieces slid: [from x, z, to x, z, half width]. Scorched and ploughed, broken where they bounced.
    const slides = [
        [150, 30, -62, -318, 19],
        [372, -92, 215, 96, 19],
        [215, 96, -58, 158, 19],
      ],
      burnt = (x, z) => {
        let m = 0
        for (const [a, b, e, f, r] of slides) {
          const u = e - a,
            v = f - b,
            l = hypot(u, v),
            t = clamp(((x - a) * u + (z - b) * v) / l / l),
            d = hypot(x - a - u * t, z - b - v * t) + 11 * fbm(x * 0.07, z * 0.07)
          m = max(
            m,
            smooth(r * 1.2, r * 0.45, d) * smooth(-0.62, -0.3, noise(t * l * 0.03, r)) * (0.75 + 0.25 * t)
          )
        }
        return m
      }
    const sun = unit([0.62, 0.6, 0.42]),
      rnd = random(22),
      dark = [0.085, 0.026, 0.03],
      lit = daylight(
        sun,
        [0.8, 0.98, 1.26],
        4.4,
        dark.map((x) => x * 1.5)
      ),
      tilt = [(sun[0] / sun[1]) * 0.7, (sun[2] / sun[1]) * 0.7],
      H = c.data.hull,
      F = c.ground(H.x, H.z + 40),
      C = [H.x, F + H.up, H.z]
    const ground = land(c, {
      sun,
      sharp: 12,
      material: stone(c, { tilt }),
      rise: (x, z) => {
        const w = abs(x - H.x),
          f = smooth(-405, -330, z) * smooth(-95, -130, z)
        return (
          (9 * fbm(x * 0.011 + 8, z * 0.011) + 2.2 * fbm(x * 0.05, z * 0.05)) * (1 - f * smooth(80, 45, w)) -
          1.5 * burnt(x, z)
        )
      },
      paint: (x, y, z, n) => {
        const k = 1 - 0.93 * burnt(x, z)
        return lit(
          n,
          1,
          (0.95 +
            0.3 * fbm(x * 0.03, z * 0.03) -
            0.35 * smooth(34, 8, abs(x - H.x)) * smooth(-390, -350, z) * smooth(-90, -130, z)) *
            1
        ).map((v) => v * k)
      },
    })
    // Panels of the hull: 24 round, 4 m long. Which are missing is one table, for the shape, the light and the shafts alike.
    const J = 24,
      I = Math.round(H.len / 4),
      holes = [
        [6, 2, 2, 3],
        [12, 4, 2, 2],
        [17, 2, 3, 3],
        [22, 3, 2, 2],
        [9, 15, 1, 2],
      ],
      torn = [],
      gone = (i, j) => {
        j = (j + J) % J
        if (i < 0 || i >= I) return true
        const a = 2.1 + 1.9 * noise(j * 0.9, 3.3) + 1.2 * noise(j * 2.3, 8),
          b = 3 + 2.6 * noise(j * 0.8, 11) + 1.4 * noise(j * 2.1, 5)
        if (i < a || i >= I - b) return true
        return holes.some(([m, n, u, v]) => i >= m && i < m + u && j >= n && j < n + v) || torn[i * J + j]
      }
    for (let k = 0; k < I * J; k++) torn[k] = rnd() < 0.035
    // Does the ship stand between a point and the sun? In its own frame the hull is a straight oval tube.
    const [kx, ky] = [1 / H.rx, 1 / H.ry],
      A = (sun[0] * kx) ** 2 + (sun[1] * ky) ** 2,
      cell = (x, y, z) =>
        gone(floor((z - C[2]) / 4), floor((((Math.atan2(y * ky, x * kx) + TAU) % TAU) / TAU) * J))
    const reached = (x, y, z) => {
      x -= C[0]
      y -= C[1]
      const a = x * kx,
        b = y * ky,
        B = a * sun[0] * kx + b * sun[1] * ky,
        D = B * B - A * (a * a + b * b - 1)
      if (D <= 0) return 1
      const q = sqrt(D)
      for (const t of [(-B - q) / A, (-B + q) / A])
        if (t > 0.3 && !cell(x + sun[0] * t, y + sun[1] * t, z + sun[2] * t)) return 0
      return 1
    }
    {
      const d = ground.map.image.data,
        k = ground.span / 512,
        [x0, z0] = ground.at
      for (let j = floor((C[2] - 50 - z0) / k); j < (C[2] + H.len + 20 - z0) / k; j++)
        for (let i = floor((C[0] - 55 - x0) / k); i < (C[0] + 24 - x0) / k; i++) {
          let l = 0
          for (let q = 0; q < 4; q++)
            l += reached(x0 + (i + 0.25 + (q & 1) * 0.5) * k, F + 0.2, z0 + (j + 0.25 + (q >> 1) * 0.5) * k)
          d[(j * 512 + i) * 4] *= l / 4
        }
    }
    // Red emergency lamps along both walls
    const lamps = []
    for (let z = 10, q = 1; z < H.len - 14; z += 12, q = -q) {
      lamps.push([C[0] + q * 14.9, F + 6.2, C[2] + z])
      ground.lamp(C[0] + q * 9, C[2] + z, 17)
    }
    const glow = (p, n) => {
      const o = [0.02, 0.01, 0.012]
      if (reached(p[0] + n[0] * 0.4, p[1] + n[1] * 0.4, p[2])) {
        const l = max(0, dot(n, sun)) * 3.2
        o[0] += l * 0.8
        o[1] += l * 0.98
        o[2] += l * 1.2
      }
      for (const e of lamps) {
        const b = [e[0] - p[0], e[1] - p[1], e[2] - p[2]],
          l = hypot(...b)
        if (l > 26) continue
        const g = ((15 * (0.12 + 0.88 * max(0, dot(n, b) / (l + 0.01)))) / (6 + l * l)) * exp(-l * 0.045)
        o[0] += g * 1.4
        o[1] += g * 0.17
        o[2] += g * 0.08
      }
      const m = min(p[2] - C[2], C[2] + H.len - p[2]),
        e = 0.1 * exp(-max(0, m) / 12)
      return [o[0] + e * 0.8, o[1] + e, o[2] + e * 1.25]
    }
    const skin = new Skin(),
      inner = new Skin(),
      bones = new Skin(),
      paint = (j, v) => {
        const b = j % 12 === 4 ? [1.05, 0.24, 0.05] : j % 12 === 5 ? [0.16, 0.16, 0.18] : [0.8, 0.82, 0.86]
        return b.map((x) => x * v)
      }
    // One tube of panels: place(local x,y, metres along) -> world, r(u) -> how wide, out/in light
    const tube = (n, r, place, miss, outside, within, char) => {
      for (let i = 0; i < n; i++)
        for (let j = 0; j < J; j++) {
          if (miss(i, j)) continue
          const v = 0.86 + 0.22 * rnd(),
            dent = 0.1 + 0.35 * (miss(i - 1, j) + miss(i + 1, j) + miss(i, j - 1) + miss(i, j + 1)),
            k = [
              [i, j],
              [i, j + 1],
              [i + 1, j + 1],
              [i + 1, j],
            ].map(([a, b]) => {
              const f = (b / J) * TAU,
                [X, Y] = r(a * 4),
                q = 1 + dent * 0.1 * noise(a * 3.1 + b * 0.7, b * 2.3 + a)
              return {
                p: place(cos(f) * X * q, sin(f) * Y * q, a * 4),
                i: place(cos(f) * (X * q - 0.4), sin(f) * (Y * q - 0.4), a * 4),
                o: place(0, 0, a * 4),
                u: a,
                f: b,
              }
            })
          for (const side of [0, 1]) {
            const S = side ? inner : skin,
              base = S.p.length / 3,
              P = k.map((e) => (side ? e.i : e.p)),
              a = P[1].map((x, o) => x - P[0][o]),
              b = P[3].map((x, o) => x - P[0][o])
            let m = unit([a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]])
            if (
              dot(
                m,
                P[0].map((x, o) => x - k[0].o[o])
              ) *
                (side ? -1 : 1) <
              0
            )
              m = m.map((x) => -x)
            k.forEach((e, o) => {
              const p = P[o],
                w = unit(p.map((x, q) => x - e.o[q])),
                nn = side ? w.map((x) => -x) : w
              S.p.push(...p)
              S.u.push(e.u * 0.25, e.f * 0.25)
              const s = 1 - 0.75 * char(e.u * 4, e.f)
              S.c.push(
                ...(side
                  ? within(p, m).map((x, q) => x * [0.62, 0.62, 0.66][q])
                  : outside(p, nn, m).map((x, q) => x * paint(j, v)[q] * s))
              )
            })
            S.i.push(base, base + 1, base + 2, base, base + 2, base + 3)
          }
        }
    }
    const shine = (p, n, m) => {
      const l = (0.6 * max(0, dot(n, sun)) + 0.4 * max(0, dot(m, sun))) * 1.75,
        s = 0.6 + 0.4 * n[1]
      return [0.84 * l + dark[0] * 2.4 * s, 0.97 * l + dark[1] * 2.4 * s, 1.14 * l + dark[2] * 2.4 * s]
    }
    tube(
      I,
      () => [H.rx, H.ry],
      (x, y, u) => [C[0] + x, C[1] + y, C[2] + u],
      gone,
      (p, n, m) => shine(p, n, m),
      glow,
      (u, f) =>
        exp(-u / 9) * (0.6 + 0.4 * noise(f * 0.9, 2)) +
        exp(-(H.len - u) / 13) * (0.7 + 0.4 * noise(f * 0.8, 7))
    )
    // Ribs, and stringers between them
    const rib = (z, a0, a1, place, light) => {
      const n = 30
      bones.sheet(
        n + 1,
        5,
        (i, j) => {
          const f = lerp(a0, a1, i / n),
            q = [
              [0, -0.3],
              [-0.95, -0.3],
              [-0.95, 0.3],
              [0, 0.3],
              [0, -0.3],
            ][j]
          return [
            ...place(cos(f) * (H.rx - 0.35 + q[0]), sin(f) * (H.ry - 0.35 + q[0]), z + q[1]),
            0.08 + 0.03 * (i & 1),
            0.08 + 0.03 * (j & 1),
            f,
          ]
        },
        (p, n) => light(p, n).map((x) => x * 0.55),
        { wrap: true, out: (p) => place(cos(p[5]) * (H.rx - 0.8), sin(p[5]) * (H.ry - 0.8), z) }
      )
    }
    const inHull = (x, y, u) => [C[0] + x, C[1] + y, C[2] + u]
    for (let z = 2; z < H.len; z += 8) rib(z, -0.42, PI + 0.42 - (z < 6 ? 0.9 : 0), inHull, glow)
    for (const j of [1, 4, 7, 10, 13])
      for (let i = 0; i < I; i += 2) {
        if (gone(i, j) && gone(i + 1, j)) continue
        const f = (j / J) * TAU,
          a = inHull(cos(f) * (H.rx - 0.6), sin(f) * (H.ry - 0.6), i * 4)
        bar(bones, a, [a[0], a[1], a[2] + 8], 0.16, (n) => glow(a, n).map((x) => x * 0.6))
      }
    // Crates along the walls and down the furrow
    const crate = (at, h, yaw, color, light) => {
      const S = bones,
        a = cos(yaw),
        b = sin(yaw)
      for (const [n, u, v] of [
        [
          [1, 0, 0],
          [0, 1, 0],
          [0, 0, 1],
        ],
        [
          [-1, 0, 0],
          [0, 1, 0],
          [0, 0, 1],
        ],
        [
          [0, 0, 1],
          [0, 1, 0],
          [1, 0, 0],
        ],
        [
          [0, 0, -1],
          [0, 1, 0],
          [1, 0, 0],
        ],
        [
          [0, 1, 0],
          [1, 0, 0],
          [0, 0, 1],
        ],
      ]) {
        const base = S.p.length / 3,
          R = (q) => [q[0] * a - q[2] * b, q[1], q[0] * b + q[2] * a],
          m = R(n)
        for (const [s, t] of [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ]) {
          const q = R([0, 1, 2].map((o) => (n[o] + u[o] * s + v[o] * t) * h[o])),
            p = q.map((x, o) => x + at[o])
          S.p.push(...p)
          S.u.push(s * 0.12 + 0.12, t * 0.12 + 0.12)
          S.c.push(...light(p, m).map((x, o) => x * color[o]))
        }
        S.i.push(base, base + 1, base + 2, base, base + 2, base + 3)
      }
    }
    const hue = () =>
      [
        [0.62, 0.17, 0.045],
        [0.42, 0.43, 0.45],
        [0.15, 0.16, 0.18],
        [0.36, 0.33, 0.24],
      ][floor(rnd() * 4)]
    for (let z = 16; z < H.len - 22; z += 5 + rnd() * 8) {
      const q = rnd() < 0.5 ? -1 : 1,
        h = [0.8 + rnd() * 0.5, 0.7 + rnd() * 0.6, 0.9 + rnd() * 0.9],
        x = C[0] + q * (12.4 + h[0])
      crate([x, F + h[1] * 0.9, C[2] + z], h, rnd() * 0.2 - 0.1, hue(), glow)
    }
    // The tail: the same hull, broken end down, engines to the sky. Fins, four bells and a beacon that still burns.
    const T0 = [-62, ground.height(-62, -318) - 12, -318],
      G = 1.45,
      frame = (at, k, x, y, z) => {
        const turn = new T.Matrix4().makeRotationFromEuler(new T.Euler(x, y, z, 'YXZ')),
          v = new T.Vector3()
        return (x, y, u) => {
          v.set(x * k, y * k, u * k).applyMatrix4(turn)
          return [at[0] + v.x, at[1] + v.y, at[2] + v.z]
        }
      }
    const tail = frame(T0, G, -PI / 2 + 0.62, -0.75, 0.5),
      wide = (u) => {
        const k = 1 - 0.3 * smooth(34, 66, u)
        return [16 * k, 14 * k]
      }
    const lost = (i, j) => {
      j = (j + J) % J
      return (
        i < 0 ||
        i > 17 ||
        i < 4 + 3.5 * noise(j * 0.7, 31) + 1.5 * noise(j * 2.3, 5) ||
        (i > 8 && i < 12 && j > 1 && j < 5 + (i & 1)) ||
        (i > 5 && i < 8 && j > 7 && j < 10)
      )
    }
    tube(
      18,
      wide,
      tail,
      lost,
      (p, n, m) => shine(p, n, m),
      (p, n) => [0.05, 0.02, 0.02],
      (u, f) =>
        clamp(
          exp(-max(0, u - 14) / 13) * 1.05 +
            0.55 * max(0, fbm(f * 0.45 + 2, u * 0.05)) +
            smooth(56, 72, u) * 0.6
        )
    )
    const metal = (n) => {
      const l = max(0, dot(n, sun)) * 1.5
      return [0.62 * l + 0.06, 0.66 * l + 0.03, 0.74 * l + 0.035]
    }
    skin.sheet(
      4,
      25,
      (i, j) => {
        const f = ((j % 24) / 24) * TAU,
          q = [1, 0.72, 0.5, 0.04][i]
        return [...tail(cos(f) * 11.2 * q, sin(f) * 9.8 * q, 72 + [0, 1.6, 2, 2][i]), i * 0.3, j * 0.25]
      },
      (p, n) => shine(p, n, n).map((x) => x * 0.5),
      { wrap: true, out: () => tail(0, 0, 60) }
    )
    for (const [x, y, s] of [
      [5, 4, 1],
      [-5, 4, 1],
      [5, -4, 1],
      [-5, -4, 1],
    ]) {
      const o = tail(x * 0.95, y * 0.9, 73)
      skin.sheet(
        8,
        25,
        (i, j) => {
          const f = ((j % 24) / 24) * TAU,
            t = i / 7,
            q = s * (1.1 + 3.0 * t ** 0.62)
          return [...tail(x * 0.95 + cos(f) * q, y * 0.9 + sin(f) * q, 73 + t * 8), i * 0.2, j * 0.2]
        },
        (p, n, i) => metal(n).map((v, o) => v * (1.1 - 0.5 * exp(-i / 2)) * [1.1, 0.92, 0.8][o]),
        { wrap: true, out: () => tail(x * 0.95, y * 0.9, 77) }
      )
    }
    for (const f of [0.5, 2.6, 4.7]) {
      const at = (q, u) => tail(cos(f) * q, sin(f) * q, u),
        e = [
          [10.5, 44],
          [10.5, 70],
          [21, 75],
          [21, 67],
        ].map(([q, u]) => at(q, u)),
        a = e[1].map((x, o) => x - e[0][o]),
        b = e[3].map((x, o) => x - e[0][o]),
        m = unit([a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]])
      for (const q of [1, -1]) {
        const base = skin.p.length / 3,
          n = m.map((x) => x * q)
        e.forEach((p, o) => {
          const l = [p[0] + n[0] * 0.35, p[1] + n[1] * 0.35, p[2] + n[2] * 0.35]
          skin.p.push(...l)
          skin.u.push([0, 1.6, 1.8, 1.2][o], [0, 0, 1, 1][o])
          skin.c.push(...shine(p, n, n).map((x, k) => x * (o > 1 ? [0.85, 0.2, 0.05] : [0.7, 0.72, 0.76])[k]))
        })
        skin.i.push(base, base + 1, base + 2, base, base + 2, base + 3)
      }
    }
    ground.stamp(T0[0], T0[2], 24, 70)
    // Torn plates: bent like the hull they came from, ragged, sooty, one edge deep in the ground. Never as far as the rail.
    const scrap = (x, z, R, color) => {
      const n = 6,
        k = rnd() * 90,
        turn = new T.Matrix4().makeRotationFromEuler(
          new T.Euler(0.25 + rnd() * 1.0, rnd() * TAU, (rnd() - 0.5) * 0.7, 'YXZ')
        ),
        v = new T.Vector3(),
        long = 1 + rnd() * 0.7,
        y = ground.height(x, z) + R * (0.02 + 0.22 * rnd()),
        grid = []
      for (let i = 0; i <= n; i++)
        for (let j = 0; j <= n; j++) {
          let a = (i / n) * 2 - 1,
            b = (j / n) * 2 - 1
          const e = max(abs(a), abs(b)),
            q = e > 0.9 ? 1 - 0.42 * max(0, noise(i * 1.7 + k, j * 1.7) + 0.25) : 1
          a *= q
          b *= q
          v.set(a * R * long, -R * 0.34 * b * b + R * 0.1 * noise(a * 2 + k, b * 2), b * R).applyMatrix4(turn)
          grid.push([x + v.x, y + v.y, z + v.z, a, b])
        }
      const at = (i, j) => grid[clamp(i, 0, n) * (n + 1) + clamp(j, 0, n)],
        mid = (s, i, j) => {
          const A = at(i - 1, j),
            B = at(i + 1, j),
            C = at(i, j - 1),
            D = at(i, j + 1),
            a = [0, 1, 2].map((o) => B[o] - A[o]),
            b = [0, 1, 2].map((o) => D[o] - C[o])
          return unit([a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]).map(
            (x) => x * s
          )
        }
      for (const s of [-1, 1]) {
        const S = s < 0 ? skin : inner,
          base = S.p.length / 3
        for (let i = 0; i <= n; i++)
          for (let j = 0; j <= n; j++) {
            const p = at(i, j),
              m = mid(s, i, j),
              soot = clamp(
                1 -
                  1.5 * max(0, noise(p[3] * 1.6 + k, p[4] * 1.6 + 3) + 0.15) -
                  0.5 * max(abs(p[3]), abs(p[4])) ** 4,
                0.1,
                1
              )
            S.p.push(p[0] + m[0] * 0.05, p[1] + m[1] * 0.05, p[2] + m[2] * 0.05)
            S.u.push(p[3] * R * 0.06 + k, p[4] * R * 0.06)
            S.c.push(...shine(p, m, m).map((x, o) => x * soot * (s < 0 ? color[o] : 0.42)))
          }
        for (let i = 0; i < n; i++)
          for (let j = 0; j < n; j++) {
            const o = base + i * (n + 1) + j
            S.i.push(o, o + 1, o + n + 1, o + 1, o + n + 2, o + n + 1)
          }
      }
      ground.stamp(x, z, R * 0.7, R * 0.8)
    }
    const tone = () =>
        [
          [0.8, 0.82, 0.86],
          [0.74, 0.76, 0.8],
          [0.86, 0.22, 0.055],
          [0.3, 0.31, 0.34],
        ][floor(rnd() ** 1.3 * 4)],
      free = (x, z, R) => c.project(x, z).d > 15.4 + R * 1.75
    for (let k = 0; k < 44; k++) {
      const s = 785 + rnd() * 140,
        q = rnd() < 0.5 ? -1 : 1,
        R = 0.8 + rnd() ** 2 * 2.6,
        p = c.at(s, q * (15.6 + R * 1.8 + rnd() * 14))
      if (free(p.x, p.z, R)) scrap(p.x, p.z, R, tone())
    }
    for (const [a, b, e, f, r] of slides)
      for (let k = 0; k < 34; k++) {
        const t = rnd(),
          l = hypot(e - a, f - b),
          o = (rnd() - 0.5) * r * 2.6,
          x = lerp(a, e, t) - ((f - b) / l) * o,
          z = lerp(b, f, t) + ((e - a) / l) * o,
          R = 0.9 + rnd() ** 2.4 * 4.2
        if (free(x, z, R)) scrap(x, z, R, tone())
      }
    // Ribs that stuck where they fell, and cable torn out of the hull
    const day = (p, n) => shine(p, n, n).map((x) => x * 0.75)
    for (const [x, z, yaw, a0, a1, k] of [
      [-27, -214, 0.5, 0.35, 1.7, 0.8],
      [31, -176, -0.5, 1.1, 2.5, 0.62],
      [352, -60, 0.9, 0.5, 1.9, 0.8],
      [331, -26, 0.3, 1.2, 2.4, 0.55],
      [176, 86, -0.7, 0.5, 1.6, 0.6],
    ]) {
      const o = [x, ground.height(x, z) - k * 5.5, z]
      rib(0, a0, a1, frame(o, k, (rnd() - 0.5) * 0.3, yaw, (rnd() - 0.5) * 0.4), day)
      ground.stamp(x, z, 3, 9)
    }
    for (const [x, z, f] of [
      [25, -150, 2.4],
      [-24, -168, 1.2],
      [350, -84, 2.6],
      [356, -34, 3.6],
      [196, 84, 2],
    ]) {
      let a = f,
        p = [x, ground.height(x, z) + 0.2, z]
      for (let k = 0; k < 20; k++) {
        a += 0.55 * noise(k * 0.45, x) + 0.12
        const u = p[0] + cos(a) * 1.3,
          v = p[2] + sin(a) * 1.3,
          q = [u, ground.height(u, v) + 0.12 + max(0, noise(k * 0.6, z)) * 1.6, v]
        if (c.project(u, v).d < 15.2) break
        bar(bones, p, q, 0.13, () => [0.045, 0.03, 0.035])
        p = q
      }
    }
    // The nose rolled on and came to rest beside the last straight
    const N0 = [-58, ground.height(-58, 158) + 4, 158],
      nose = frame(N0, 1.1, 0.12, -2.5, 0.9),
      slim = (u) => {
        const k = sqrt(max(0.02, 1 - (u / 50) ** 2.2))
        return [16 * k, 14 * k]
      }
    tube(
      12,
      slim,
      nose,
      (i, j) =>
        i < 0 ||
        i > 11 ||
        i < 1.4 + 2.2 * noise(j * 0.8, 51) ||
        (i === 7 && (j % 12 === 7 || j % 12 === 8 || j % 12 === 6)),
      (p, n, m) => shine(p, n, m),
      () => [0.05, 0.02, 0.02],
      (u, f) => exp(-u / 12) * 0.9
    )
    for (const u of [10, 28, 42]) {
      const q = nose(0, 0, u)
      ground.stamp(q[0], q[2], 15 - u * 0.15, 13)
    }
    const top = tail(0, 0, 82),
      wires = new Skin()
    bar(wires, tail(0, 0, 73), top, 0.14, metal)
    const rubble = new Skin(),
      spots = []
    for (let k = 0; k < 420; k++) {
      const p = c.at(rnd() * c.len, (rnd() < 0.5 ? -1 : 1) * (15 + rnd() ** 1.9 * 75))
      if (
        (abs(p.x - H.x) > 24 || p.z < C[2] - 8 || p.z > C[2] + H.len + 4) &&
        hypot(p.x - T0[0], p.z - T0[2]) > 28 &&
        hypot(p.x - N0[0] + 15, p.z - N0[2] + 18) > 38
      )
        spots.push([p.x, p.z, 0.35 + rnd() ** 5 * 6.5])
    }
    for (let k = 0; k < 60; k++) {
      const a = rnd() * TAU,
        d = 22 + rnd() ** 1.5 * 26
      spots.push([T0[0] + cos(a) * d, T0[2] + sin(a) * d, 0.6 + rnd() ** 2 * 4])
    }
    boulders(rubble, ground, rnd, spots, (p, n, b) => lit(n, 1, 0.7 + b * 0.2))
    // Two cut cables spit sparks beside the road, each in bursts
    // Each spark is a short streak: it flies out, falls the eight metres to the floor and bounces twice.
    const jets = [
        [C[0] - 11.9, F + 8.2, C[2] + 34],
        [C[0] + 11.9, F + 8.6, C[2] + 70],
      ],
      P = [],
      D = [],
      E = [],
      X = []
    for (const j of jets)
      for (let k = 0; k < 90; k++) {
        const o = P.length / 3,
          q = [rnd(), rnd(), rnd(), j[0] > C[0] ? -1 : 1]
        for (let i = 0; i < 4; i++) {
          P.push(...j)
          D.push(...q)
          E.push(i >> 1, (i & 1) * 2 - 1)
        }
        X.push(o, o + 1, o + 2, o + 1, o + 3, o + 2)
      }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(P, 3))
    g.setAttribute('seed', new T.Float32BufferAttribute(D, 4))
    g.setAttribute('corner', new T.Float32BufferAttribute(E, 2))
    g.setIndex(X)
    const sparks = new T.Mesh(
      g,
      new T.ShaderMaterial({
        name: 'sparks',
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        blending: T.AdditiveBlending,
        uniforms: { uTime: time },
        vertexShader: `uniform float uTime;attribute vec4 seed;attribute vec2 corner;varying float a,e;
        vec3 path(float t){vec3 v=vec3(seed.w*(.5+2.6*seed.y),.6+3.4*seed.z,(fract(seed.x*7.)-.5)*5.);float y=v.y*t-5.5*t*t,f=(v.y+sqrt(v.y*v.y+22.*8.1))/11.,s=t-f;
          if(s>0.){float u=.40*(11.*f-v.y),h=u/5.5;y=-8.1+(s<h?u*s-5.5*s*s:max(0.,.4*u*(s-h)-5.5*(s-h)*(s-h)));t=f+s*.6;}
          return position+vec3(v.x*t,y,v.z*t);}
        void main(){float n=uTime*.42+seed.w*.21+.5,b=floor(n),t=max(fract(n)*2.9-seed.x*.5,0.);e=corner.x;
          a=step(.001,t)*exp(-t*.9)*smoothstep(2.4,1.9,t)*step(.25,fract(sin(b*7.3+seed.w)*91.7))*(.4+.6*seed.y);
          vec4 A=projectionMatrix*viewMatrix*vec4(path(t),1.),B=projectionMatrix*viewMatrix*vec4(path(max(t-.055,0.)),1.);vec2 d=A.xy/A.w-B.xy/B.w;d.x*=projectionMatrix[1][1]/projectionMatrix[0][0];d=length(d)>1e-5?normalize(d):vec2(0.,1.);
          vec4 p=corner.x>.5?A:B;p.xy+=vec2(-d.y*projectionMatrix[0][0]/projectionMatrix[1][1],d.x)*corner.y*max(.030*projectionMatrix[1][1],.0016*p.w);gl_Position=A.w<.5||B.w<.5?vec4(2.,2.,2.,1.):p;}`,
        fragmentShader:
          'varying float a,e;void main(){gl_FragColor=vec4(mix(vec3(1.,.34,.08),vec3(1.,.86,.62),e*a)*a*(.25+.75*e)*2.2,1.);}',
      })
    )
    sparks.frustumCulled = false
    sparks.name = 'sparks'
    const plated = () =>
        new T.MeshBasicMaterial({ map: plates(), vertexColors: true, side: T.DoubleSide, name: 'stone' }),
      own = (m) => {
        m.userData.raw = true
        return m
      }
    scene.add(
      ground.mesh,
      own(skin.mesh(plated(), 'hull')),
      own(inner.mesh(plated(), 'hold')),
      own(bones.mesh(plated(), 'ribs')),
      own(wires.mesh(new T.MeshBasicMaterial({ vertexColors: true, name: 'steel' }), 'steel')),
      rubble.mesh(stone(c, { tilt }), 'rock'),
      sparks,
      star(sun),
      bulbs([...lamps.map((l) => [...l, 1.5, 1, 0.13, 0.05]), [...top, 3.4, 1, 0.16, 0.07]]),
      // Where the sun comes through: from the middle of a hole down to the floor
      ...holes.slice(0, 4).map(([i, j, u, v]) => {
        const f = ((j + v / 2) / J) * TAU,
          a = [C[0] + cos(f) * H.rx, C[1] + sin(f) * H.ry, C[2] + (i + u / 2) * 4],
          l = (a[1] - F) / sun[1]
        return beam(
          a,
          a.map((x, o) => x - sun[o] * l),
          min(u, v) * 1.9,
          min(u, v) * 2.1,
          [0.2, 0.27, 0.36]
        )
      })
    )
    return {
      ground,
      day: [1.02, 1.14, 1.36],
      dark,
      sun,
      glow: [1.5, 0.22, 0.1],
      beam: 2.0,
      bend: 1 / 5200,
      dust: 240,
    }
  },
}

import { worlds as far } from './wonders-far.js'
Object.assign(worlds, far)
import { worlds as runs } from './wonders-runs.js'
Object.assign(worlds, runs)
import { town } from './wonders-juniper.js'
export function wonder(scene, c) {
  if (c.turn) return town(scene, c)
  const start = performance.now(),
    time = { value: 0 },
    w = (worlds[c.data.place] ?? road[c.data.place] ?? codex[c.data.place])(scene, c, time),
    g = w.ground
  scene.fog.color.setRGB(0.012, 0.012, 0.016)
  scene.fog.near = 900
  scene.fog.far = 2000
  const v = (n) => Array.from({ length: 6 }, () => new T.Vector4(0, -999, 0, n)),
    lampAt = v(0),
    lampTo = v(38),
    none = Array.from({ length: 6 }, () => new T.Vector4())
  const u = {
    wCast: { value: g.map },
    wAt: { value: new T.Vector4(...g.at, 1 / g.span, 0) },
    wDay: vec(w.day),
    wDark: vec(w.dark),
    wGlow: vec(w.glow ?? [0, 0, 0]),
    wSun: vec(w.sun ?? [0, 1, 0]),
    wFrom: vec(w.from ?? [0, 0, 0]),
    wRim: { value: new T.Vector4(...(w.rim ?? [0, 0, 0, 0])) },
    wMoon: { value: w.moons ?? none },
    wMist: { value: new T.Vector4(...(w.mist?.sea ?? [0, 1, 0, 0])) },
    wHaze: { value: new T.Vector4(...(w.mist?.haze ?? [0, 1, 1, 0])) },
    wMistA: vec(w.mist?.away ?? [0, 0, 0]),
    wMistB: vec(w.mist?.sun ?? [0, 0, 0]),
    wLamp: { value: lampAt },
    wAim: { value: lampTo },
    wBeam: { value: w.beam },
    wBend: { value: w.bend },
  }
  const motes = w.dust && dust(w.dust, time, { wLamp: u.wLamp, wAim: u.wAim })
  if (motes) scene.add(motes)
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
        lampTo[i].set(sin(k.a), -0.045 - min(0.12, up * 0.006), -cos(k.a), (i ? 26 : 38) * (w.reach ?? 1))
      }
    w.tick?.(t, race)
  }
  tick.lens = (s) => lens(s, u, !!c.data.night, !!w.mist)
  tick.mist = !!w.mist
  tick.night = !!c.data.night
  tick.grid = (r) => {
    race = r
    fresh = true
    seen = 0
    if (r) tick.busy = null
    if (motes) motes.visible = !!r
    for (const l of lampAt) l.w = 0
    // The menu shows the place without karts: lamps stand along the road instead.
    if (!r)
      [-4, 26, 60, 100].forEach((d, i) => {
        const p = c.at((c.data.view ?? 0) + d, i % 2 ? 3 : -3)
        lampAt[i].set(p.x, p.y + 1.2, p.z, 1)
        lampTo[i].set(sin(p.a), -0.05, -cos(p.a), 38)
      })
  }
  if (w.mirror) tick.before = mirrored(w.mirror, u)
  tick.grid(null)
  tick.info = { ms: Math.round(performance.now() - start) }
  tick.dispose = () => {
    g.map.dispose()
    tick.before?.dispose()
  }
  return tick
}
