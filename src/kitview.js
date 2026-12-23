// How the power-ups hang over the road: the seven real things themselves, three side by side, no ball round them. In use they are in kitfx.js, the rules in kit.js; this only reads race.kit.
//   const kit=new KitView(view)      in View.grid, after everything else has joined the scene
//   kit.reflect()                    before the frame is drawn: during the countdown it draws the loops of the seven into one sheet
//   kit.step()                       every 60 Hz tick, after race.step
//   kit.draw(t)                      once per frame. No allocation
//   kit.event(name,strength,i)       from View.event. i: whose it is, 0 the player
//   kit.dispose()
import * as T from 'three'
import { ITEM, LOOPS } from './bench.js'
import { fbm, smooth, abs, min, max, sin, cos } from './moonkit.js'
import { Seven } from './kitfx.js'
export { JETS } from './kitfx.js'

const DECK = 0.32,
  FAR = 190,
  HOLD = 0.26,
  MOST = 9 // the road lies DECK above course.ground. How far one sees them, how long a taken one takes into the kart, how many at once
const HALF = 1.05,
  SIZE = 1.5 // half a picture in units of the bench, metres to a unit: the things are 2.5 m
const TALL = [0, 1.62, 1.34, 1.62, 1.62, 1.52, 1.38, 1.66] // middle above the road. Geyser and flare stand on it, the others hang
const FREE = new Set([1, 2, 5, 6, 7]) // what has no loop of its own fades from its end into its start
// The light each of them throws on the road, and how much
const LIGHT = [
  [0, 0, 0],
  [1.5, 0.55, 0.09],
  [1.0, 0.36, 0.09],
  [0.08, 0.72, 1.15],
  [0.16, 0.46, 1.45],
  [1.0, 0.7, 0.38],
  [1.6, 0.92, 0.17],
  [0.3, 0.55, 1.25],
]

// Two channels of soft noise that repeat, for everything that boils
function boil() {
  const N = 128,
    d = new Uint8Array(N * N * 2),
    wrap = (f, x, y) => {
      const u = x / N,
        v = y / N,
        s = 8
      return (
        (f((x * s) / N, (y * s) / N) * (1 - u) + f((x * s) / N - s, (y * s) / N) * u) * (1 - v) +
        (f((x * s) / N, (y * s) / N - s) * (1 - u) + f((x * s) / N - s, (y * s) / N - s) * u) * v
      )
    }
  for (let i = 0; i < N * N; i++) {
    const x = i % N,
      y = (i / N) | 0,
      a = wrap((p, q) => fbm(p + 40, q + 40), x, y),
      b = wrap((p, q) => 1 - Math.min(1, abs(fbm(p * 1.4 + 80, q * 1.4 + 60)) * 4.2), x, y)
    d[i * 2] = 255 * smooth(-0.55, 0.55, a)
    d[i * 2 + 1] = 255 * max(0, min(1, b))
  }
  const t = new T.DataTexture(d, N, N, T.RGFormat)
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.minFilter = t.magFilter = T.LinearFilter
  t.needsUpdate = true
  return t
}

// ---- The sheet: a row for each thing, a column for each moment of its loop. Drawn by the renderer of the race itself, so nothing is copied and it gets smaller pictures for the distance
const sheets = new WeakMap()
class Sheet {
  constructor(gl) {
    const small = matchMedia('(pointer:coarse)').matches
    this.gl = gl
    this.N = small ? 16 : 24
    this.cell = small ? 96 : 160
    this.next = 0
    this.done = false
    this.to = new T.WebGLRenderTarget(this.N * this.cell, 7 * this.cell, {
      depthBuffer: false,
      minFilter: T.LinearMipmapLinearFilter,
      magFilter: T.LinearFilter,
      generateMipmaps: false,
      anisotropy: 4,
    })
    const u = (this.u = {
      size: { value: new T.Vector2(this.cell, this.cell) },
      mid: { value: new T.Vector2() },
      from: { value: new T.Vector2() },
      zoom: { value: this.cell / 2 / HALF },
      time: { value: 0 },
      kind: { value: 1 },
      plate: { value: 0 },
      heat: { value: 0 },
      fade: { value: 1 },
    })
    const fragmentShader =
      ITEM.replace(/^#version.*\n/, '').replace(
        'void main(){',
        'uniform vec2 from;uniform float fade;\n#define gl_FragCoord (gl_FragCoord-vec4(from,0.,0.))\nvoid paint(){'
      ) +
      '\nvoid main(){paint();vec2 e=gl_FragCoord.xy/size*2.-1.;ink*=fade*(1.-smoothstep(.86,1.,length(e)));}'
    this.mat = new T.RawShaderMaterial({
      glslVersion: T.GLSL3,
      uniforms: u,
      vertexShader: 'in vec3 position;void main(){gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader,
      depthTest: false,
      depthWrite: false,
      blending: T.CustomBlending,
      blendSrc: T.OneFactor,
      blendDst: T.OneMinusConstantAlphaFactor,
      blendAlpha: 1,
    })
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))
    this.mesh = new T.Mesh(g, this.mat)
    this.mesh.frustumCulled = false
    this.scene = new T.Scene().add(this.mesh)
    this.cam = new T.Camera()
    gl.compile(this.scene, this.cam)
  }
  // Four pictures a frame. The first picture of everything comes first
  work() {
    if (this.done || !(this.gl.properties.get(this.mat).currentProgram?.isReady() ?? true)) return
    const { gl, u, to, N, cell } = this,
      was = gl.getRenderTarget(),
      clear = gl.autoClear
    gl.autoClear = false
    for (let i = 0; i < 4 && !this.done; i++) {
      const n = this.next++,
        k = (n % 7) + 1,
        f = (n / 7) | 0,
        x = f * cell,
        y = (k - 1) * cell,
        L = LOOPS[k],
        tail = FREE.has(k) ? (f / N - 0.75) * 4 : 0,
        last = this.next === 7 * N
      to.viewport.set(x, y, cell, cell)
      to.scissor.set(x, y, cell, cell)
      to.scissorTest = true
      to.texture.generateMipmaps = last && tail <= 0
      u.from.value.set(x, y)
      u.kind.value = k
      u.fade.value = 1
      u.time.value = L + (f / N) * L
      this.mat.blendAlpha = 1
      gl.setRenderTarget(to)
      gl.render(this.scene, this.cam)
      if (tail > 0) {
        to.texture.generateMipmaps = last
        u.time.value = (f / N) * L
        u.fade.value = this.mat.blendAlpha = tail
        gl.render(this.scene, this.cam)
      }
      this.done = last
    }
    gl.autoClear = clear
    gl.setRenderTarget(was)
    if (this.done) {
      this.mat.dispose()
      this.mesh.geometry.dispose()
    }
  }
}

// ---- On the road. Two quads each: the light under it, then the thing itself, which turns towards the camera but stands upright
//   iAt x,y,z,kind (y on the road)   iGo where the kart is that took it, and how long ago, -1 if it hangs   iUp slope of the road, how far it has come up, a number of its own
const shape = () => {
  const pos = []
  for (const k of [0, 1])
    for (const [x, y] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, -1],
      [1, 1],
      [-1, 1],
    ])
      pos.push(x, y, k)
  return new T.Float32BufferAttribute(pos, 3)
}
const shader = {
  vertexShader: `
attribute vec4 iAt,iGo,iUp;uniform float time,N;uniform float tall[8],loop[8];uniform vec3 light[8];
varying vec2 vQ;varying vec4 vC;varying vec3 vF;varying float vKind,vPart;
#include <fog_pars_vertex>
void main(){
  int k=int(iAt.w+.5);float t=time+iUp.w,away=distance(iAt.xyz,cameraPosition),b=iGo.w,go=b<0.?0.:clamp(b/${HOLD.toFixed(2)},0.,1.),up=iUp.z;
  float big=${(SIZE * HALF).toFixed(3)}*(1.+.95*smoothstep(14.,62.,away));                             // far away a little larger, so that one can tell in time what it is
  vQ=position.xy;vKind=iAt.w;vPart=position.z;float f=fract(t/loop[k])*N;vF=vec3(floor(f),mod(floor(f)+1.,N),fract(f));
  vec3 w=iAt.xyz;vec4 mvPosition;
  if(position.z<.5){
    vec2 q=position.xy*3.1;w.xz+=q;w.y+=.06+dot(iUp.xy,q);
    float beat=k==1?.86+.14*sin(t*17.)*sin(t*11.3):k==2?.55+.45*pow(.5+.5*sin(t*3.92699),2.):k==7?.55+.45*step(.35,fract(t*.83333)):k==3?.88+.12*sin(t*2.61799):1.;
    vC=vec4(light[k]*beat,1.)*up*(1.-go);mvPosition=viewMatrix*vec4(w,1.);
  }else{
    float hang=k==2||k==6?0.:.07*sin(t*2.1),s=big*mix(.25,1.,up);
    w.y+=tall[k]*big/${(SIZE * HALF).toFixed(3)}*mix(.35,1.,up)+hang;
    if(b>=0.){float u=go*go*(3.-2.*go);w=mix(w,iGo.xyz,u);s*=1.-.86*u;}
    vec3 to=cameraPosition-w;to.y*=.25;to=normalize(to);vec3 side=normalize(vec3(to.z,0.,-to.x));
    w+=side*position.x*s+cross(to,side)*position.y*s;
    vC=vec4(up*(1.-smoothstep(.75,1.,go))*smoothstep(1.6,3.4,away));mvPosition=viewMatrix*vec4(w,1.);
  }
  gl_Position=projectionMatrix*mvPosition;
  #include <fog_vertex>
}`,
  fragmentShader: `
uniform sampler2D sheet;uniform float N,night;varying vec2 vQ;varying vec4 vC;varying vec3 vF;varying float vKind,vPart;
#include <fog_pars_fragment>
void main(){
  vec4 o;
  if(vPart<.5){
    float r=length(vQ);if(r>1.)discard;
    float e=1.-r,fall=pow(1./(1.+r*r*7.),1.5)*smoothstep(0.,.45,e),k=vKind;                             // light of something 1.4 m up, and the dark patch under it
    o=vec4(vC.rgb*fall*mix(.34,.52,night),.46*vC.a*exp(-r*r*(k>1.5&&k<2.5||k>5.5&&k<6.5?22.:11.)));
    if(k>4.5&&k<5.5){float ring=exp(-pow((r-.40)*16.,2.));o=vec4(vC.rgb*ring*.42,.80*vC.a*smoothstep(.46,.10,r));}   // the hole takes the light away and leaves a thin ring
    o.rgb=1.-exp(-o.rgb*1.2);
  }else{
    vec2 p=vQ*.5+.5,row=vec2(1./N,1./7.);p.y=(p.y+floor(vKind-.5))*row.y;
    o=mix(texture2D(sheet,vec2((p.x+vF.x)*row.x,p.y)),texture2D(sheet,vec2((p.x+vF.y)*row.x,p.y)),vF.z)*vC.a;
  }
  #ifdef USE_FOG
    o*=1.-.65*smoothstep(fogNear,fogFar,vFogDepth);
  #endif
  if(o.a+o.r+o.g+o.b<.004)discard;
  gl_FragColor=o;
}`,
}

export class KitView {
  constructor(view) {
    const { scene, race, c } = (this.view = view)
    this.race = race
    this.kit = race.kit
    // Slope and height never change, so ask the ground once
    const car = view.cars[0].uniforms
    this.cores = this.kit.cores.map((q) => ({
      x: q.x,
      z: q.z,
      y: c.ground(q.x, q.z) + DECK,
      gx: (c.ground(q.x + 1, q.z) - c.ground(q.x - 1, q.z)) / 2,
      gz: (c.ground(q.x, q.z + 1) - c.ground(q.x, q.z - 1)) / 2,
      back: q.back,
      gone: -9,
      home: q.back <= race.time ? -9 : q.back,
      kind: q.type,
      who: null,
      far: 0,
    }))
    this.seen = []
    if (!sheets.has(view.gl)) sheets.set(view.gl, new Sheet(view.gl))
    this.sheet = sheets.get(view.gl)
    const g = (this.geo = new T.InstancedBufferGeometry())
    g.setAttribute('position', shape())
    this.own = {}
    for (const k of ['iAt', 'iGo', 'iUp'])
      g.setAttribute(
        k,
        (this.own[k] = new T.InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(
          T.DynamicDrawUsage
        ))
      )
    g.instanceCount = 0
    this.u = {
      boil: { value: boil() },
      sun: car.sun,
      key: car.key,
      lamp: { value: new T.Vector3() },
      time: { value: 0 },
      N: { value: this.sheet.N },
      sheet: { value: this.sheet.to.texture },
      night: { value: c.data.night ? 1 : 0 },
      tall: { value: TALL },
      loop: { value: LOOPS },
      light: { value: LIGHT.map((q) => new T.Vector3(...q)) },
    }
    const m = new T.ShaderMaterial({
      ...shader,
      fog: true,
      transparent: true,
      side: T.DoubleSide,
      depthWrite: false,
      blending: T.CustomBlending,
      blendSrc: T.OneFactor,
      blendDst: T.OneMinusSrcAlphaFactor,
    })
    m.uniforms = { ...T.UniformsUtils.clone(T.UniformsLib.fog), ...this.u }
    this.mesh = new T.Mesh(g, m)
    this.mesh.frustumCulled = false
    this.mesh.userData.raw = true
    this.mesh.renderOrder = 3
    scene.add(this.mesh) // raw: bent with the ground like everything else, but not lit twice
    this.seven = new Seven(this)
  }
  reflect() {
    this.sheet.work()
  }
  step() {
    const { race, kit } = this,
      t = race.time
    for (let i = 0; i < this.cores.length; i++) {
      const q = this.cores[i],
        k = kit.cores[i]
      if (k.back === q.back) {
        if (!(t - q.gone < HOLD)) q.kind = k.type
        continue
      }
      q.back = k.back
      if (k.back <= t) continue
      let best = 1e9
      q.who = race.player // it flies to whoever took it
      for (let j = -1; j < race.cars.length; j++) {
        const o = j < 0 ? race.player : race.cars[j],
          d = this.seven.dx(o.x - q.x) ** 2 + (o.z - q.z) ** 2
        if (d < best) {
          best = d
          q.who = o
        }
      }
      q.gone = t
      q.home = k.back
    }
    this.seven.step()
  }
  event(name, strength, i) {
    this.seven.event(name, strength, i)
  }
  draw(t) {
    const { race, seen } = this,
      p = race.player,
      now = race.time,
      cam = this.view.cam.position,
      u = this.u,
      { iAt, iGo, iUp } = this.own
    let n = 0
    u.time.value = t % 5040
    if (this.view.c.turn && !this.dusk)
      this.view.scene.traverse((o) => {
        this.dusk ??= o.material?.uniforms?.uDusk
      }) // Juniper Heights turns dark on the way; its lens leaves this in every material
    u.night.value = this.dusk ? this.dusk.value.w : this.view.c.data.night ? 1 : 0
    if (this.sheet.done)
      for (const q of this.cores) {
        if (!q.kind) continue
        const dx = this.seven.dx(q.x - p.x),
          d = dx * dx + (q.z - p.z) ** 2
        if (d > FAR * FAR) continue
        const age = now - q.gone,
          taken = age >= 0 && age < HOLD
        q.up = taken ? 1 : min(1, max(0, (now - q.home) / 0.35))
        if (q.up <= 0) continue
        q.far = (this.seven.by(q.x) - cam.x) ** 2 + (q.z - cam.z) ** 2
        q.age = taken ? age : -1
        let j = n
        if (n < MOST) n++
        else if (q.far >= seen[0].far) continue
        else {
          for (let i = 1; i < MOST; i++) seen[i - 1] = seen[i]
          j = MOST - 1
        } // full: the farthest one goes
        while (j > 0 && seen[j - 1].far < q.far) {
          seen[j] = seen[j - 1]
          j--
        } // the farthest first
        seen[j] = q
      }
    for (let i = 0; i < n; i++) {
      const q = seen[i],
        w = q.who
      iAt.setXYZW(i, this.seven.by(q.x), q.y, q.z, q.kind)
      if (q.age < 0) iGo.setXYZW(i, 0, 0, 0, -1)
      else iGo.setXYZW(i, this.seven.by(w.x), w.y + 0.75, w.z, q.age)
      iUp.setXYZW(i, q.gx, q.gz, q.up * q.up * (3 - 2 * q.up), ((q.x * 7.3 + q.z * 3.1) % 5) + 5)
    }
    this.geo.instanceCount = n
    if (n) iAt.needsUpdate = iGo.needsUpdate = iUp.needsUpdate = true
    u.lamp.value.set(p.x + 1.2 * sin(p.a), p.y + 1, p.z - 1.2 * cos(p.a))
    this.seven.draw(t)
  }
  dispose() {
    this.seven.dispose()
    this.mesh.parent?.remove(this.mesh)
    this.geo.dispose()
    this.mesh.material.dispose()
    this.u.boil.value.dispose()
  }
}
