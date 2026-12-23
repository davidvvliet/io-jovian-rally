// The show of Io's last lap; the rules are in eruption.js. Everything here is a function of one clock: the same time always gives the same
// picture, so pausing, restarting and ghosts need no care. All of it is built with the course and compiled in its first frame,
// then hidden until the clock passes zero. No other course creates any of it.
//   const b=new Blast(scene,course,race.eruption)   once per load, after track, landmarks and karts, before the first draw
//   b.camera(cam,player,shot)     after the chase camera is set, before its matrices are used: lift and shake
//   b.draw(cam,models,karts)      before gl.render. models[i] is the model of karts[i], the player first
//   b.rumble                      0..1, how hard the ground shakes under the player now, for gamepad and sound
import * as T from 'three'
import { weld } from './weld.js'
import { TAU, random, clamp, lerp } from './mesh.js'
import { surface } from './surface.js'
import { LAKE } from './eruption.js'

const LIVE = 40 // bombs drawn at once
const BREACH = [-209, 44] // the west volcano, whose flank gives way into the bowl
const VENT = [-29, -258],
  TOP = 49 // the volcano ahead of the grid, sites[0] in io.js
const WAVE = 84 // m/s of the shock front. It meets the player about two seconds after the flash
const motion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')
const ease = (x) => {
  x = clamp(x)
  return x * x * (3 - 2 * x)
}
const hash = (n) => {
  const x = Math.sin(n * 127.1 + 11.7) * 43758.5453
  return x - Math.floor(x)
}

// Cauliflower: hemispheres stamped over each other, each smaller set sitting on the surface of the last.
// R height, GB slope, A how deep a point lies below its surroundings. Tiles both ways.
let puffs
// Io never changes, so every shape is worked out once and kept. After a GPU disposal three.js simply uploads it again.
const KEEP = {},
  once = (k, make) => (KEEP[k] ??= make())
// Bake in short batches between title frames. If a race starts immediately,
// finish that same deterministic bake on demand.
let baking,
  queued = false
export function warmSmoke(inMenu) {
  if (puffs || queued || !globalThis.requestIdleCallback) return
  queued = true
  baking ??= bakeSmoke()
  const batch = (deadline) => {
    if (puffs || !inMenu()) {
      queued = false
      baking = null // release any intermediate height fields if the menu closed early
      return
    }
    const end = performance.now() + Math.min(4, deadline.timeRemaining())
    while (!puffs && performance.now() < end) baking.next()
    if (!puffs) requestIdleCallback(batch)
    else queued = false
  }
  requestIdleCallback(batch)
}
function billows() {
  if (puffs) return puffs
  baking ??= bakeSmoke()
  while (!puffs) baking.next()
  return puffs
}
function* bakeSmoke() {
  const n = 512,
    m = n - 1,
    h = new Float32Array(n * n),
    rnd = random(7741)
  for (const [r, count, sink] of [
    [92, 34, 1],
    [50, 95, 0.38],
    [26, 300, 0.45],
    [13, 900, 0.55],
    [7, 2200, 0.55],
  ])
    for (let k = 0; k < count; k++) {
      if (k % Math.ceil(30000 / (r * r)) === 0) yield
      const x = (rnd() * n) | 0,
        y = (rnd() * n) | 0,
        R = r * (0.7 + 0.55 * rnd()),
        z = (sink === 1 ? rnd() * 30 : h[x + y * n]) - R * sink,
        e = Math.ceil(R),
        R2 = R * R,
        top = z + R
      for (let j = -e; j <= e; j++) {
        const row = ((y + j) & m) * n,
          w2 = R2 - j * j
        if (w2 <= 0) continue
        for (let w = Math.ceil(Math.sqrt(w2)), i = -w; i <= w; i++) {
          const q = ((x + i) & m) + row,
            d = w2 - i * i
          if (d <= 0 || h[q] >= top) continue
          const v = z + Math.sqrt(d)
          if (v > h[q]) h[q] = v
        }
      }
    }
  // Bend the circles out of round, or the cloud looks like a heap of pebbles
  const ball = h.slice(),
    k = TAU / n,
    wave = (a, p) => Float64Array.from({ length: n }, (_, i) => a * Math.sin(k * i + p))
  const A = wave(13, 1),
    B = wave(7, 2),
    C = wave(3.4, 0),
    E = wave(1.8, 4),
    F = wave(13, 5),
    G = wave(7, 3),
    H = wave(3.4, 1),
    I = wave(1.8, 2)
  for (let y = 0; y < n; y++) {
    if (!(y % 32)) yield
    for (let x = 0; x < n; x++) {
      const u =
          x +
          A[(3 * y + x) & m] +
          B[(7 * y - 4 * x) & m] +
          C[(17 * y + 9 * x) & m] +
          E[(31 * y - 23 * x) & m],
        v =
          y +
          F[(3 * x - y) & m] +
          G[(8 * x + 5 * y) & m] +
          H[(19 * x - 11 * y) & m] +
          I[(29 * x + 27 * y) & m],
        q = x + y * n
      h[q] = ball[(u & m) + (v & m) * n]
    }
  }
  let lo = 1e9,
    hi = -1e9
  for (let i = 0; i < h.length; i++) {
    if (!(i % 65536)) yield
    const v = h[i]
    if (v < lo) lo = v
    if (v > hi) hi = v
  }
  // Mean of a wide box, by running sums along both axes
  const wide = h.slice(),
    line = new Float32Array(n),
    W = 22
  for (const [a, b] of [
    [1, n],
    [n, 1],
  ])
    for (let j = 0; j < n; j++) {
      if (!(j % 32)) yield
      let s = 0
      for (let i = -W; i <= W; i++) s += wide[(i & m) * a + j * b]
      for (let i = 0; i < n; i++) {
        line[i] = s / (2 * W + 1)
        s += wide[((i + W + 1) & m) * a + j * b] - wide[((i - W) & m) * a + j * b]
      }
      for (let i = 0; i < n; i++) wide[i * a + j * b] = line[i]
    }
  const px = new Uint8Array(n * n * 4)
  for (let y = 0; y < n; y++) {
    if (!(y % 32)) yield
    for (let x = 0; x < n; x++) {
      const q = x + y * n,
        dx = h[((x + 1) & m) + y * n] - h[((x - 1) & m) + y * n],
        dy = h[x + ((y + 1) & m) * n] - h[x + ((y - 1) & m) * n]
      px[q * 4] = (255 * (h[q] - lo)) / (hi - lo)
      px[q * 4 + 1] = 128 - 127 * clamp(dx * 0.3, -1, 1)
      px[q * 4 + 2] = 128 - 127 * clamp(dy * 0.3, -1, 1)
      px[q * 4 + 3] = 255 * clamp(0.5 + (h[q] - wide[q]) / 38)
    }
  }
  puffs = new T.DataTexture(px, n, n, T.RGBAFormat)
  puffs.wrapS = puffs.wrapT = T.RepeatWrapping
  puffs.magFilter = T.LinearFilter
  puffs.minFilter = T.LinearMipmapLinearFilter
  puffs.generateMipmaps = true
  puffs.anisotropy = 4
  puffs.needsUpdate = true
  return puffs
}
const over = {
  transparent: true,
  depthWrite: false,
  blending: T.CustomBlending,
  blendSrc: T.OneFactor,
  blendDst: T.OneMinusSrcAlphaFactor,
  side: T.DoubleSide,
}
const FIRE = 'vec3 fire(float h){return vec3(1.55*h*h,.62*pow(h,3.6),.10*pow(h,6.));}\n' // the colours of the lava in io.js
const DITHER = 'float grit(){return fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))-.5;}\n'
// Lava with a skin. Two copies of the game's own lava texture drift through each other; hot (0..1) says how much of it is open.
const MOLTEN = `uniform sampler2D hot;uniform float t;
  vec3 molten(vec2 p,vec2 go,float open){
    vec2 w=vec2(sin(p.y*1.7+t*.11),cos(p.x*1.4-t*.09))*.09;
    vec3 a=texture2D(hot,p+w+go*t).rgb,b=texture2D(hot,p.yx*.43-w+go.yx*t*1.6+.4).rgb;
    float g=max(a.r,b.r*.92),h=smoothstep(.95-open,1.35-open*.75,g);
    return mix(a*.30+vec3(.034,.018,.015),vec3(0.),h)+fire(clamp(h*(.50+.50*g)+open*.16,0.,1.))*vec3(1.,.86,.8);
  }\n`
// The tint, by the direction one looks in: k 0 for rock on top of k 1 for everything
const TINT = `uniform vec2 tintTo;uniform float tintLight,tintFlash;
  vec3 tint(vec2 ray,float k){float s=dot(normalize(ray),tintTo)*.5+.5;s*=s;
    return min(mix(vec3(1.),k<.5?mix(vec3(.92,.62,.52),vec3(1.24,.80,.55),s):mix(vec3(1.,.85,.76),vec3(1.14,.93,.75),s),tintLight)+vec3(.44,.27,.14)*tintFlash*(.25+.75*s),2.);}\n`
const RAY = `varying vec3 ray;void main(){vec4 p=vec4(position.xy,1.,1.);
  ray=transpose(mat3(viewMatrix))*vec3((p.x+projectionMatrix[2][0])/projectionMatrix[0][0],(p.y+projectionMatrix[2][1])/projectionMatrix[1][1],-1.);
  gl_Position=p;}` // depth 1: passes only where the sky was left open

export class Blast {
  constructor(scene, course, rules) {
    this.near = []
    this.at = new T.InstancedBufferAttribute(new Float32Array(LIVE * 4), 4)
    this.lie = new T.InstancedBufferAttribute(new Float32Array(LIVE * 4), 4)
    this.at.setUsage(T.DynamicDrawUsage)
    this.lie.setUsage(T.DynamicDrawUsage)
    this.scene = scene
    this.course = course
    this.rules = rules
    this.t = -1
    this.rumble = 0
    this.warm = 2
    this.calm = 1
    const [x, z] = VENT,
      y = course.ground(x, z) * 0 + TOP
    this.vent = new T.Vector3(x, y, z)
    this.group = new T.Group()
    this.old = new T.Vector3()
    this.vel = new T.Vector3()
    this.u = {
      fogColor: { value: scene.fog.color },
      level: { value: LAKE.low },
      t: { value: 0 },
      vent: { value: this.vent },
      map: { value: billows() },
      light: { value: 0 },
      flash: { value: 0 },
      bolt: { value: new T.Vector4() },
      hide: { value: 1 },
      to: { value: new T.Vector3() },
      drift: { value: this.vel },
      amount: { value: 1 },
    }
    this.parts = [
      this.sky(),
      this.tint(),
      this.column(),
      this.bolts(),
      this.sparks(),
      this.wave(),
      this.embers(),
      this.lake(),
      this.shore(),
      this.breach(),
      this.marks(),
      this.bombs(),
    ]
    this.group.add(...this.parts)
    scene.add(this.group)
    this.was = []
    this.shine(scene)
    this.fog = scene.fog.color.clone()
    this.hot = new T.Color(0x7d2c17)
  }
  // Leaves the scene, the karts and the shared light exactly as they were before
  dispose() {
    if (!this.group) return
    this.scene.remove(this.group)
    for (const p of this.parts) p.geometry.dispose()
    // The very first set of materials stays: three.js then keeps its programs, and the next race on Io compiles nothing
    const mine = [...this.parts.map((p) => p.material), ...new Set(this.was.map(([m]) => m.material))]
    if (KEEP.programs) for (const a of mine) a.dispose()
    else KEEP.programs = mine
    this.u.map.value.dispose()
    KEEP.land.map.dispose()
    for (const [m, a] of this.was) m.material = a
    for (const c of this.cars ?? [])
      if (c.calm) {
        for (const k in c.calm) c.uniforms[k].value.copy(c.calm[k])
        delete c.calm
      }
    this.scene.fog.color.copy(this.fog)
    neutral()
    this.group = this.cars = null
    this.was = this.parts = []
    this.rumble = 0
  }
  add(geo, mat, order) {
    const m = new T.Mesh(geo, mat)
    m.frustumCulled = false
    m.renderOrder = order
    return m
  }
  // hide: the first draws after loading build every program and pipeline, but must not show anything
  shader(o, vertexShader, fragmentShader) {
    vertexShader =
      'uniform float hide;' + vertexShader.replace(/}\s*$/, 'if(hide>.5)gl_Position=vec4(2.,2.,2.,1.);}')
    return new T.ShaderMaterial({
      ...o,
      uniforms: { ...this.u, ...o.uniforms },
      vertexShader,
      fragmentShader,
    })
  }
  // Over the stars and Jupiter, behind everything else: the glow over the vent, a red haze along the horizon, the shell of the blast.
  sky() {
    return this.add(
      new T.PlaneGeometry(2, 2),
      this.shader(
        { ...over, transparent: false },
        RAY,
        DITHER +
          `
      varying vec3 ray;uniform vec3 to;uniform float light,flash,t;
      void main(){
        vec3 d=normalize(ray),v=normalize(to);float up=max(d.y,0.),a=acos(clamp(dot(d,v),-1.,1.));
        float side=dot(normalize(d.xz),normalize(v.xz))*.5+.5;
        float band=exp(-up*mix(5.2,3.4,side*side)),near=1./(1.+a*a*14.);
        vec3 c=vec3(.30,.062,.032)*band*(.92+.42*side*side)+vec3(.060,.016,.016)+vec3(.95,.31,.075)*near*near*near*.80;
        float dark=.12+.42*band+.25*near+.42*smoothstep(.10,.55,up);
        c*=light;dark*=light;
        c+=vec3(1.,.72,.42)*flash*(.85/(1.+a*a*16.)+.03);
        // A shell of thin gas, lit by the flash: a sharp outer edge, a soft inside
        float r=t*.52,q=(r-a)/.05,shell=(q>0.?exp(-q*2.6):exp(-q*q*260.))*exp(-t*1.25)*step(0.,t);
        c+=vec3(1.,.62,.36)*shell*.15*smoothstep(.12,.55,t);
        gl_FragColor=vec4(c+grit()/255.,min(.9,dark));
      }`
      ),
      40
    )
  }
  // The stars and Jupiter take the same tint as the land, on the open sky only. Twice source times target.
  tint() {
    return this.add(
      new T.PlaneGeometry(2, 2, 24, 1),
      this.shader(
        {
          transparent: false,
          depthWrite: false,
          blending: T.CustomBlending,
          blendSrc: T.DstColorFactor,
          blendDst: T.SrcColorFactor,
          uniforms: GLOW,
        },
        TINT +
          `varying vec3 m;
      void main(){vec3 ray=transpose(mat3(viewMatrix))*vec3((position.x+projectionMatrix[2][0])/projectionMatrix[0][0],-.2,-1.);
        gl_Position=vec4(position.xy,1.,1.);m=min(tint(ray.xz,0.)*tint(ray.xz,1.)*.5,1.);}`,
        `
      varying vec3 m;void main(){gl_FragColor=vec4(m,1.);}`
      ),
      39
    )
  }
  // The ash column. One upright sheet facing the camera; the shader finds where each ray meets a round, billowing column.
  // Large billows give the shape and the light, small ones ride on them at their own pace and fray the edge, so the cloud
  // keeps rolling without ever repeating itself.
  column() {
    const g = new T.PlaneGeometry(2, 1, 1, 6)
    g.translate(0, 0.5, 0)
    return this.add(
      g,
      this.shader(
        { ...over, uniforms: { sun: { value: new T.Vector3(-0.85, 0.48, 0.21).normalize() } } },
        `
      uniform vec3 vent,sun;uniform float t;varying vec2 at;varying vec3 key;varying float turn;
      void main(){
        vec3 b=cameraPosition-vent;b.y=0.;b=normalize(b);vec3 r=vec3(b.z,0.,-b.x);
        float y=position.y*158.-6.,wide=34.+92.*(1.-exp(-t*.16));at=vec2(position.x*min(32.+y*1.15+max(0.,y-40.)*2.,wide*1.25+10.),y);
        key=vec3(dot(sun,r),sun.y,dot(sun,b));turn=atan(b.x,b.z);
        gl_Position=projectionMatrix*viewMatrix*vec4(vent+r*at.x+vec3(0.,at.y,0.),1.);
      }`,
        FIRE +
          DITHER +
          `
      uniform sampler2D map;uniform float t,flash;uniform vec4 bolt;varying vec2 at;varying vec3 key;varying float turn;
      const float R0=15.,S=.50,N=1.15;
      void main(){
        float y=max(at.y,0.),neck=R0+S*y,x=at.x-sin(y*.04-t*.5)*y*.06;
        float head=130.*(1.-exp(-t*1.05)),wide=32.+90.*(1.-exp(-t*.16)),deep=min(head*.75,42.+wide*.16),f=(y-head+deep)/deep;
        float w0=smoothstep(.0,.6,f),v=N/(6.2832*S)*log(1.+S*y/R0),phi=0.,R=neck,cap=0.;
        // Metres per texel set the level by hand: the ways the map is read below have no usable derivatives
        float px=length(vec2(dFdx(at.x),dFdy(at.y))),lod=max(0.,log2(px*512.*N/(6.2832*neck)));
        vec4 n=vec4(.5),d;vec2 a,b;
        for(int i=0;i<3;i++){
          a=vec2((phi+turn)/6.2832*N,v-t*.115);b=vec2(x-sign(x)*t*1.5,y-t*2.2)/165.+.31;
          n=w0<.35?textureLod(map,a,lod+1.6):w0>.65?textureLod(map,b,lod+1.6):mix(textureLod(map,a,lod+1.6),textureLod(map,b,lod+1.6),(w0-.35)/.3);
          float u=clamp(f+(n.r-.5)*.42,0.,1.),dome=u<.5?smoothstep(0.,.5,u):sqrt(max(0.,1.-pow((u-.5)*2.,2.2)));
          cap=f>-.3?dome:0.;
          R=mix(neck,wide,cap)*(u>.995?0.:1.)*(.66+.56*n.r);
          phi=asin(clamp(x/max(R,.01),-1.,1.));
        }
        d=textureLod(map,(w0<.5?a:b)*2.63+vec2(.17,-t*.071),lod+1.9);
        // Frayed edge: soft over a few metres, eaten into by the small billows
        float soft=2.2+.055*y,e=(R-abs(x))/soft+(d.r-.55)*1.9,body=smoothstep(0.,1.,e);
        float veil=smoothstep(0.,1.,(R*1.16+3.-abs(x))/(R*.34+2.))*(.25+.75*d.r)*.42;
        float alpha=max(body,veil*(u_(f)))*smoothstep(-6.,1.,at.y)*smoothstep(1.12,.92,f);
        if(alpha<.004)discard;
        vec2 k=(n.gb-.5)*1.5+(d.gb-.5)*.85;
        float roof=mix(-.10,mix(-.8,.9,smoothstep(.1,.8,f)),w0);
        vec3 T1=vec3(cos(phi),0.,-sin(phi)),O=normalize(vec3(sin(phi),roof,cos(phi))+T1*k.x*1.5+vec3(0.,1.5,0.)*k.y);
        float hollow=smoothstep(.22,.68,n.a*.68+d.a*.32),h=smoothstep(8.,105.,y);
        // Smoke scatters: the light wraps round the billows instead of ending at a line
        float lit=clamp(dot(O,key)*.62+.38,0.,1.);lit*=lit*mix(.35,1.,hollow);
        vec3 ash=mix(vec3(.215,.180,.165),vec3(.150,.138,.145),h);
        vec3 c=ash*(lit*mix(vec3(2.1,1.72,1.40),vec3(1.75,1.50,1.32),h)+vec3(.24,.17,.17)*(.4+.6*hollow));
        // From below: yellow and strong at the foot, a dull red on the underside of the head
        float under=clamp(.5-.75*O.y,0.,1.);under*=under;
        c+=vec3(.95,.27,.055)*exp(-y/30.)*(.22+1.1*under)*(.45+.55*hollow);
        c+=vec3(.62,.125,.028)*under*(exp(-y/75.)*.8+w0*exp(-abs(x)/60.)*.55)*(.5+.5*hollow);
        // Deep between the billows the inside shows, and at the foot there is more fire than smoke
        float gap=smoothstep(.62,.12,n.a*.7+d.a*.3),core=exp(-y/11.)*.95+exp(-y/34.)*.5;
        c+=fire(clamp(core*(.22+1.0*gap)*(.35+.65*cos(phi)),0.,1.1));
        c+=vec3(1.,.55,.25)*flash*exp(-y/60.)*.7;
        vec2 l=at-bolt.xy;c+=vec3(.62,.60,.78)*.75*bolt.z*exp(-dot(l,l)/760.)*(.2+1.1*hollow);
        alpha*=mix(.72,1.,body);
        gl_FragColor=vec4((min(c,1.2)+grit()/255.)*alpha,alpha);
      }`.replace('u_(f)', 'smoothstep(-.02,.25,y/40.)')
      ),
      3
    )
  }
  // Nine forked strokes in the plane of the column, one shown at a time
  bolts() {
    const g = once('bolts', () => {
      const r = random(4177),
        pos = [],
        info = [],
        ix = [],
        strikes = []
      const stroke = (id, x0, y0, x1, y1, w, depth) => {
        let p = [
          [x0, y0],
          [x1, y1],
        ]
        for (let k = 0; k < 5; k++) {
          const o = [p[0]]
          for (let i = 1; i < p.length; i++) {
            const a = p[i - 1],
              b = p[i],
              l = Math.hypot(b[0] - a[0], b[1] - a[1]),
              s = (r() - 0.5) * l * 0.42
            o.push(
              [(a[0] + b[0]) / 2 - ((b[1] - a[1]) / l) * s, (a[1] + b[1]) / 2 + ((b[0] - a[0]) / l) * s],
              b
            )
          }
          p = o
        }
        for (let i = 0; i < p.length; i++) {
          const a = p[Math.max(0, i - 1)],
            b = p[Math.min(p.length - 1, i + 1)],
            l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
            f = i / (p.length - 1),
            W = w * (1 - 0.65 * f),
            k = pos.length / 3
          for (const s of [-1, 1]) {
            pos.push(p[i][0] - ((b[1] - a[1]) / l) * W * s, p[i][1] + ((b[0] - a[0]) / l) * W * s, 0)
            info.push(s, id, 1 - 0.5 * f)
          }
          if (i) ix.push(k - 2, k - 1, k, k, k - 1, k + 1)
          if (depth && i > 4 && i < p.length - 5 && r() < 0.16)
            stroke(
              id,
              p[i][0],
              p[i][1],
              p[i][0] + (r() - 0.5) * 34,
              p[i][1] + (y1 - y0) * (0.25 + 0.35 * r()),
              w * 0.5,
              depth - 1
            )
        }
      }
      for (let id = 0; id < 9; id++) {
        const y0 = 16 + r() * 46,
          s = r() < 0.5 ? -1 : 1,
          x0 = s * (4 + r() * 12),
          y1 = y0 + 24 + r() * 26,
          x1 = s * (12 + r() * 26)
        strikes.push([(x0 + x1) / 2, (y0 + y1) / 2])
        stroke(id, x0, y0, x1, y1, 1.9, 2)
      }
      const g = new T.BufferGeometry()
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
      g.setAttribute('info', new T.Float32BufferAttribute(info, 3))
      g.setIndex(ix)
      KEEP.strikes = strikes
      return g
    })
    return this.add(
      g,
      this.shader(
        { ...over, blendDst: T.OneFactor },
        `
      attribute vec3 info;uniform vec3 vent;uniform vec4 bolt;varying vec2 v;
      void main(){vec3 b=cameraPosition-vent;b.y=0.;b=normalize(b);v=vec2(info.x,info.z*bolt.z);
        gl_Position=abs(info.y-bolt.w)<.5&&bolt.z>.01?projectionMatrix*viewMatrix*vec4(vent+vec3(b.z,0.,-b.x)*position.x+vec3(0.,position.y,0.)+b*20.,1.):vec4(2.,2.,2.,1.);}`,
        `
      varying vec2 v;void main(){float d=abs(v.x);gl_FragColor=vec4((vec3(.9,.92,1.)*smoothstep(.34,.12,d)+vec3(.38,.36,.95)*pow(1.-d,3.)*.55)*v.y,0.);}`
      ),
      4
    )
  }
  // Fountains and the first blast. Free flight under the gravity the karts feel, stretched along the way they move.
  sparks() {
    const g = once('sparks', () => {
      const r = random(8807),
        pos = [],
        corner = [],
        vel = [],
        info = [],
        ix = [],
        G = 6.3
      const add = (x, y, z, vx, vy, vz, size, kind, phase, life) => {
        const i = pos.length / 3
        for (const [u, v] of [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ]) {
          pos.push(x, y, z)
          corner.push(u, v)
          vel.push(vx, vy, vz, life)
          info.push(size, kind, phase)
        }
        ix.push(i, i + 1, i + 2, i, i + 2, i + 3)
      }
      add(0, 4, 0, 0, 0, 0, 60, 0, 0, 1)
      add(0, 1, 0, 0, 0, 0, 24, 1, 0, 1)
      // Fountains: leaning jets, each made of many clots thrown at nearly the same speed
      for (let j = 0; j < 11; j++) {
        const a = r() * TAU,
          lean = 0.05 + 0.2 * r(),
          up = 15 + 15 * r(),
          n = 88
        for (let i = 0; i < n; i++) {
          const v = up * (0.72 + 0.34 * r()),
            s = v * lean + r() * 1.6,
            b = a + (r() - 0.5) * 0.55,
            vy = v
          add(
            Math.sin(a) * 4,
            0,
            Math.cos(a) * 4,
            Math.sin(b) * s,
            vy,
            Math.cos(b) * s,
            0.1 + 0.42 * r() ** 4,
            2,
            r() * 9,
            (2 * vy) / G + 1.1
          )
        }
      }
      // The blast: one volley, far and high
      for (let i = 0; i < 260; i++) {
        const a = r() * TAU,
          v = 20 + 36 * r() ** 1.5,
          e = 0.55 + 0.95 * r(),
          s = v * Math.cos(e)
        add(
          Math.sin(a) * 3,
          0,
          Math.cos(a) * 3,
          Math.sin(a) * s,
          v * Math.sin(e),
          Math.cos(a) * s,
          0.13 + 0.5 * r() ** 4,
          3,
          r() * 0.25,
          9
        )
      }
      // Sparks carried up by the heat of the lake
      for (let i = 0; i < 150; i++) {
        const a = r() * TAU,
          d = 52 * Math.sqrt(r())
        add(
          -128 + Math.sin(a) * d * 1.35 - VENT[0],
          LAKE.full - TOP,
          82 + Math.cos(a) * d - VENT[1],
          (r() - 0.5) * 2,
          1.8 + 2.6 * r(),
          (r() - 0.5) * 2,
          0.05 + 0.07 * r(),
          4,
          8 + r() * 6,
          4 + 3 * r()
        )
      }
      // The breach spits too, once it has opened
      const m = [BREACH[0] + 22 - VENT[0], 31 - TOP, BREACH[1] + 6 - VENT[1]]
      add(...m, 0, 0, 0, 17, 1, 0, 1)
      for (let i = 0; i < 110; i++) {
        const v = 6 + 9 * r() ** 1.4,
          b = 1.28 + (r() - 0.5) * 1.7
        add(
          ...m,
          Math.sin(b) * v * 0.55,
          v,
          Math.cos(b) * v * 0.55,
          0.09 + 0.25 * r() ** 3,
          2,
          1.2 + r() * 3,
          (2 * v) / G + 0.8
        )
      }
      const g = new T.BufferGeometry()
      for (const [k, a, n] of [
        ['position', pos, 3],
        ['corner', corner, 2],
        ['vel', vel, 4],
        ['info', info, 3],
      ])
        g.setAttribute(k, new T.Float32BufferAttribute(a, n))
      g.setIndex(ix)
      return g
    })
    return this.add(
      g,
      this.shader(
        { ...over, blendDst: T.OneFactor },
        `
      attribute vec2 corner;attribute vec4 vel;attribute vec3 info;uniform vec3 vent;uniform float t,flash;varying vec2 q;varying vec3 c;varying float hard;
      void main(){
        q=corner;hard=1.;float age=t-info.z;
        if(info.y>1.5&&info.y<2.5||info.y>3.5)age=mod(age,vel.w)*step(0.,age);
        vec3 p=vent+position,s=vec3(info.x);
        if(info.y>3.5)p+=vel.xyz*age+vec3(sin(age*1.7+info.z*9.),0.,cos(age*1.3+info.z*7.));
        else if(info.y>1.5)p+=vel.xyz*age-vec3(0.,3.15*age*age,0.);
        vec4 m=viewMatrix*vec4(p,1.);vec2 d=corner*info.x;
        if(info.y<.5){c=vec3(.26,.055,.012)*(.55+.05*sin(t*9.)+flash);hard=0.;d*=1.+flash;}
        else if(info.y<1.5){c=vec3(.95,.38,.08)*(.6+.08*sin(t*13.+1.)+flash);hard=0.;d.y*=.62;c*=smoothstep(info.x<20.?1.2:-1.,info.x<20.?2.2:0.,t);}
        else{
          vec2 a=(viewMatrix*vec4(vel.xyz-vec3(0.,info.y>3.5?0.:6.3*age,0.),0.)).xy;float l=length(a);vec2 u=a/max(l,.001);
          d=vec2(u.y,-u.x)*corner.x*info.x+u*corner.y*(info.x+l*.085);
          float f=age/vel.w;c=mix(vec3(1.55,.80,.20),vec3(1.05,.17,.025),smoothstep(0.,.5,f+.35*fract(info.z*7.3)))*(1.-smoothstep(.7,1.,f))*step(.0001,age);
        }
        m.xy+=d;gl_Position=projectionMatrix*m;
      }`,
        `varying vec2 q;varying vec3 c;varying float hard;void main(){float f=max(0.,1.-dot(q,q));gl_FragColor=vec4(c*mix(f*f*f,smoothstep(0.,.5,f),hard)+vec3(.7,.55,.25)*hard*pow(f,5.)*c.g,0.);}`
      ),
      5
    )
  }
  // The lake. It is made of the very triangles of the ground it covers, cut finer, so each point knows how deep it is and the
  // bright rim lies on the shore one sees. The surface heaves a little, which breaks up straight edges.
  lake() {
    const g = once('lake', () => {
      const { course } = this,
        at = course.land ? (x, z) => course.land(x, z) : (x, z) => course.ground(x, z),
        pos = [],
        n = 131,
        rim = { pos: [], rise: [] }
      let sheet
      this.scene.traverse((m) => {
        if (m.isMesh && /^ground/.test(m.material.name) && m.geometry.attributes.position.count === n * n)
          sheet = m.geometry.attributes.position
      })
      const X = (i) => sheet.getX(i),
        Z = (i) => sheet.getZ(i),
        Y = (i) => sheet.getY(i),
        bed = new Float32Array(n * n).fill(99),
        wet = new Uint8Array(n * n)
      let from = 0,
        best = 1e9
      for (let i = 0; i < n * n; i++) {
        const x = X(i),
          z = Z(i)
        if (x < LAKE.west - 15 || x > LAKE.east + 15 || z < LAKE.north - 15 || z > LAKE.south + 15) continue
        bed[i] = Math.max(Y(i), at(x, z) - 0.21)
        const d = (x - LAKE.x) ** 2 + (z - LAKE.z) ** 2
        if (d < best) {
          best = d
          from = i
        }
      }
      const todo = [from]
      while (todo.length) {
        const q = todo.pop(),
          i = q % n
        if (q < 0 || q >= n * n || wet[q] || bed[q] > LAKE.full + 0.5) continue
        wet[q] = 1
        todo.push(q - n, q + n)
        if (i) todo.push(q - 1)
        if (i < n - 1) todo.push(q + 1)
      }
      const near = (q) => wet[q] || wet[q - 1] || wet[q + 1] || wet[q - n] || wet[q + n],
        slope = (q) => Math.hypot(Y(q + 1) - Y(q - 1), Y(q + n) - Y(q - n)) / (2 * (X(q + 1) - X(q)))
      const cut = (a, b, c) => {
        if (bed[a] + bed[b] + bed[c] > 200 || !(near(a) || near(b) || near(c))) return
        const lake = wet[a] || wet[b] || wet[c],
          s = [slope(a), slope(b), slope(c)],
          m = 3
        const p = (u, v) => {
          const w = 1 - u - v,
            x = X(a) * w + X(b) * u + X(c) * v,
            z = Z(a) * w + Z(b) * u + Z(c) * v
          if (lake) pos.push(x, bed[a] * w + bed[b] * u + bed[c] * v, z)
          rim.pos.push(x, Y(a) * w + Y(b) * u + Y(c) * v, z)
          rim.rise.push(s[0] * w + s[1] * u + s[2] * v)
        }
        for (let i = 0; i < m; i++)
          for (let j = 0; j < m - i; j++) {
            p(i / m, j / m)
            p((i + 1) / m, j / m)
            p(i / m, (j + 1) / m)
            if (j < m - i - 1) {
              p((i + 1) / m, j / m)
              p((i + 1) / m, (j + 1) / m)
              p(i / m, (j + 1) / m)
            }
          }
      }
      for (let j = 0; j < n - 1; j++)
        for (let i = 0; i < n - 1; i++) {
          const k = j * n + i,
            l = k + n
          cut(k, l, k + 1)
          cut(l, l + 1, k + 1)
        }
      // The road goes under as well, and lies higher than the ground beside it
      const foot = (s, x) => {
        const q = course.at(s, x),
          d = 1.5,
          g = Math.hypot(at(q.x + d, q.z) - at(q.x - d, q.z), at(q.x, q.z + d) - at(q.x, q.z - d)) / (2 * d)
        rim.pos.push(q.x, at(q.x, q.z) + 0.33, q.z)
        rim.rise.push(g)
      }
      for (let s = 1192; s < 1334; s += 1.5)
        for (let k = 0; k < 12; k++) {
          const w = course.road.half(s) + 0.5,
            x = (u) => w * (u / 6 - 1)
          foot(s, x(k))
          foot(s, x(k + 1))
          foot(s + 1.5, x(k))
          foot(s + 1.5, x(k))
          foot(s, x(k + 1))
          foot(s + 1.5, x(k + 1))
        }
      const g = new T.BufferGeometry()
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
      const b = new T.BufferGeometry()
      b.setAttribute('position', new T.Float32BufferAttribute(rim.pos, 3))
      b.setAttribute('rise', new T.Float32BufferAttribute(rim.rise, 1))
      KEEP.rim = b
      weld(b)
      weld(g)
      return g
    })
    return this.add(
      g,
      this.shader(
        { side: T.DoubleSide, uniforms: { ...GLOW, hot: { value: surface(0, 'hot') } } },
        `
      uniform float level,t;varying vec3 p;varying float deep,far;
      void main(){vec2 q=position.xz;p=vec3(q.x,level+.16*sin(q.x*.61+q.y*.37+t*.7)+.14*sin(q.y*.83-q.x*.29-t*.5)+.10*sin(q.x*1.31-q.y*1.13+t),q.y);deep=p.y-position.y;vec4 m=viewMatrix*vec4(p,1.);far=-m.z;gl_Position=projectionMatrix*m;}`,
        FIRE +
          MOLTEN +
          TINT +
          `
      varying vec3 p;varying float deep,far;uniform vec3 fogColor;
      void main(){
        // The front: where it is shallow it is fresh and bright, behind that the skin closes over
        float shore=exp(-max(deep,0.)*1.15),wave=.5+.5*sin(p.x*.05+t*.35+3.*sin(p.z*.041-t*.21));
        vec3 c=molten(p.xz/21.,vec2(.009,.005),.50+.55*shore+.30*wave*wave);
        vec2 w=p.xz-cameraPosition.xz;
        gl_FragColor=vec4(mix(c,fogColor,smoothstep(120.,520.,far)*.8)*tint(w,0.)*tint(w,1.),1.);
      }`
      ),
      2
    )
  }
  // The shore: a band on the land just above the lava, wherever the level stands. Burnt plates outside, a bright ragged seam inside.
  shore() {
    return this.add(
      KEEP.rim,
      this.shader(
        {
          ...over,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -6,
          uniforms: { hot: { value: surface(0, 'hot') } },
        },
        `
      attribute float rise;uniform float level;varying vec2 p;varying float out_,far;
      void main(){p=position.xz;out_=(position.y-level)/clamp(rise,.07,.6);vec4 m=viewMatrix*vec4(position.x,position.y+.05,position.z,1.);far=-m.z;gl_Position=projectionMatrix*m;}`,
        FIRE +
          `
      uniform sampler2D map,hot;uniform float t;uniform vec3 fogColor;varying vec2 p;varying float out_,far;
      void main(){
        if(out_>7.||out_<-5.)discard;
        vec4 n=texture2D(map,p*.031),m=texture2D(map,p*.13+.3);float e=out_-(n.r-.5)*5.5-(m.r-.5)*1.8;
        float a=smoothstep(3.6,2.7,e)*step(-5.,out_),plate=smoothstep(.62,.36,m.a),seam=1.25*exp(-e*e*.8)+smoothstep(.2,-1.2,e)*.8;
        float heat=clamp(seam+plate*exp(-max(e,0.)*.75)*.85,0.,1.);
        vec3 c=vec3(.060,.040,.036)*(.45+m.a)+fire(heat)*vec3(1.,.86,.8);
        c=mix(c,fogColor,smoothstep(120.,520.,far)*.8);
        float halo=smoothstep(6.5,1.,out_)*.10*(1.-a);
        gl_FragColor=vec4(c*a+vec3(1.,.30,.05)*halo,a);
      }`
      ),
      2
    )
  }
  // Where it comes from: the flank of the west volcano opens and a torrent runs down into the bowl.
  breach() {
    const g = once('breach', () => {
      const [x0, z0] = BREACH,
        to = [-118, 66],
        l = Math.hypot(to[0] - x0, to[1] - z0),
        ux = (to[0] - x0) / l,
        uz = (to[1] - z0) / l,
        tri = [],
        pos = [],
        ix = [],
        A = new T.Vector3()
      // The triangles of the volcano around the way down, and the highest of them over a point
      const lo = [Math.min(x0, to[0]) - 14, Math.min(z0, to[1]) - 14],
        hi = [Math.max(x0, to[0]) + 14, Math.max(z0, to[1]) + 14]
      this.scene.traverse((m) => {
        if (!m.isMesh || !m.geometry.attributes.river) return
        const p = m.geometry.attributes.position,
          ix = m.geometry.index,
          n = p.count,
          w = new Float32Array(n * 3),
          i3 = ix ? ix.count : n
        m.updateWorldMatrix(true, false)
        for (let i = 0; i < n; i++)
          A.fromBufferAttribute(p, i)
            .applyMatrix4(m.matrixWorld)
            .toArray(w, i * 3)
        for (let i = 0; i < i3; i += 3) {
          const [a, b, c] = [0, 1, 2].map((k) => (ix ? ix.getX(i + k) : i + k) * 3)
          if (
            Math.max(w[a], w[b], w[c]) < lo[0] ||
            Math.min(w[a], w[b], w[c]) > hi[0] ||
            Math.max(w[a + 2], w[b + 2], w[c + 2]) < lo[1] ||
            Math.min(w[a + 2], w[b + 2], w[c + 2]) > hi[1]
          )
            continue
          tri.push([w[a], w[a + 1], w[a + 2], w[b], w[b + 1], w[b + 2], w[c], w[c + 1], w[c + 2]])
        }
      })
      const top = (x, z) => {
        let y = -99
        for (const q of tri) {
          const e = (q[5] - q[8]) * (q[0] - q[6]) + (q[6] - q[3]) * (q[2] - q[8])
          if (!e) continue
          const u = ((q[5] - q[8]) * (x - q[6]) + (q[6] - q[3]) * (z - q[8])) / e,
            v = ((q[8] - q[2]) * (x - q[6]) + (q[0] - q[6]) * (z - q[8])) / e
          if (u >= 0 && v >= 0 && u + v <= 1) y = Math.max(y, u * q[1] + v * q[4] + (1 - u - v) * q[7])
        }
        return y
      }
      const land = (x, z) => (this.course.land ? this.course.land(x, z) : this.course.ground(x, z)),
        n = 30
      for (let i = 0; i <= n; i++) {
        const r = 19 + (i / n) * (l - 6 - 19),
          bend = 5 * Math.sin(i * 0.33) * Math.sin((Math.PI * i) / n),
          half = 2.6 + 5.5 * (i / n) ** 1.5
        const row = []
        for (const s of [-1, 0, 1]) {
          const x = x0 + ux * r - uz * (bend + s * half),
            z = z0 + uz * r + ux * (bend + s * half)
          row.push([x, Math.max(top(x, z), land(x, z)), z])
        }
        row[1][1] = Math.max(row[1][1], (row[0][1] + row[2][1]) / 2) + 1.9
        row.forEach(([x, y, z], k) => pos.push(x, y + (k === 1 ? 0 : 0.55), z, k - 1, r - 19))
        if (i)
          for (let k = 0; k < 2; k++) {
            const a = (i - 1) * 3 + k,
              b = i * 3 + k
            ix.push(a, b, a + 1, a + 1, b, b + 1)
          }
      }
      const g = new T.BufferGeometry(),
        b = new T.InterleavedBuffer(new Float32Array(pos), 5)
      g.setAttribute('position', new T.InterleavedBufferAttribute(b, 3, 0))
      g.setAttribute('run', new T.InterleavedBufferAttribute(b, 2, 3))
      g.setIndex(ix)
      return g
    })
    return this.add(
      g,
      this.shader(
        { ...over, uniforms: { hot: { value: surface(0, 'hot') } } },
        `
      attribute vec2 run;varying vec2 v;varying float far;void main(){v=run;vec4 m=viewMatrix*vec4(position,1.);far=-m.z;gl_Position=projectionMatrix*m;}`,
        FIRE +
          MOLTEN +
          `
      varying vec2 v;varying float far;uniform vec3 fogColor;
      void main(){
        float front=max(0.,t-1.2)*13.,n=texture2D(hot,vec2(v.x*.35,v.y*.03)).r,a=smoothstep(1.,.72,abs(v.x)+(n-.4)*.35)*smoothstep(0.,2.5,front-v.y-n*6.);
        if(a<.01)discard;
        vec3 c=molten(vec2(v.x*.42,v.y/15.-t*.42),vec2(0.),.80+.30*exp(-(front-v.y)*.12)-.42*v.x*v.x);
        gl_FragColor=vec4(mix(c,fogColor,smoothstep(120.,520.,far)*.8)*a,a);
      }`
      ),
      2
    )
  }
  // One instance per bomb: centre and time of the hit, slope of the road, a seed.
  cast(g) {
    const i = new T.InstancedBufferGeometry()
    i.index = g.index
    for (const k in g.attributes) i.setAttribute(k, g.attributes[k])
    i.setAttribute('hit', this.at)
    i.setAttribute('lie', this.lie)
    i.instanceCount = 0
    this.near.push(i)
    return i
  }
  // On the road: a ring as large as the danger, filling with heat until the hit. Then molten rock that stays bright exactly
  // as long as it hurts, and a black crust that is safe to cross.
  marks() {
    return this.add(
      this.cast(new T.PlaneGeometry(2, 2)),
      this.shader(
        { ...over, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 },
        `
      attribute vec4 hit,lie;uniform float t;varying vec2 p;varying float age,seed,warn;
      void main(){p=position.xy*4.2;age=t-hit.w;seed=lie.z;warn=lie.w;gl_Position=projectionMatrix*viewMatrix*vec4(hit.x+p.x,hit.y+p.x*lie.x+p.y*lie.y+.09,hit.z+p.y,1.);}`,
        FIRE +
          `
      uniform sampler2D map;varying vec2 p;varying float age,seed,warn;
      void main(){
        float d=length(p),px=fwidth(d)+.02;vec4 n=texture2D(map,p*.045+seed);vec3 c;float a;
        if(age<0.){
          float k=1.+age/warn,on=smoothstep(0.,.10,k),beat=.82+.18*sin(k*k*34.);
          float ring=smoothstep(.20+px*1.6,.12+px*.8,abs(d-2.68)),fill=smoothstep(2.65,2.45,d),in_=smoothstep(k*2.7+.12,k*2.7-.35,d);
          float heat=fill*(.22+.30*k*k)*(.75+.5*n.a)+fill*in_*(.30+.30*k)*(.6+.8*n.a)+(1.-smoothstep(2.6,4.15,d))*.16;
          c=vec3(1.5,.62,.13)*ring*beat+vec3(1.15,.25,.035)*heat*beat;a=on*clamp(max(ring*.95,heat),0.,1.);c*=on;
        }else{
          float edge=2.75+(n.r-.5)*1.5,body=smoothstep(edge+.25,edge-.35,d);
          float cool=age<1.4?1.-.18*age/1.4:.78*exp(-(age-1.4)*2.6),crack=smoothstep(.62,.25,n.a);
          float heat=clamp(cool*(.62+.55*crack)+.30*exp(-age*.55)*crack-.12*d/2.7,0.,1.1);
          vec3 crust=vec3(.055,.045,.045)*(.5+n.a);
          float scorch=smoothstep(4.1,2.4,d+(n.r-.5)*1.2)*.55,gone=smoothstep(12.,9.,age);
          a=max(body,scorch)*gone;c=mix(vec3(.02,.014,.012)*scorch,(crust+fire(heat)*vec3(1.,.80,.75))*body,body)*gone;
          c+=vec3(1.,.30,.05)*(1.-smoothstep(2.4,4.2,d))*.35*cool*gone;
        }
        gl_FragColor=vec4(c,a);
      }`
      ),
      7
    )
  }
  // In the air: a glowing rock with a smoking tail, its hit, sparks and smoke. Free flight, worked out backwards from the hit.
  bombs() {
    const r = random(3319),
      corner = [],
      part = [],
      rnd = [],
      ix = []
    const add = (kind, u) => {
      const k = corner.length / 2,
        s = [r(), r(), r(), r()]
      for (const [x, y] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ]) {
        corner.push(x, y)
        part.push(kind, u)
        rnd.push(...s)
      }
      ix.push(k, k + 1, k + 2, k, k + 2, k + 3)
    }
    for (let i = 0; i < 22; i++) add(2, i / 21)
    for (let i = 0; i < 5; i++) add(4, i / 5)
    add(0, 0)
    add(1, 0)
    for (let i = 0; i < 26; i++) add(3, i / 26)
    add(5, 0)
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(new Float32Array((corner.length / 2) * 3), 3))
    for (const [k, a, n] of [
      ['corner', corner, 2],
      ['part', part, 2],
      ['rnd', rnd, 4],
    ])
      g.setAttribute(k, new T.Float32BufferAttribute(a, n))
    g.setIndex(ix)
    return this.add(
      this.cast(g),
      this.shader(
        over,
        `
      attribute vec4 hit,lie,rnd;attribute vec2 corner,part;uniform float t;uniform vec3 vent;varying vec2 q;varying vec4 c;varying float kind,sd;
      vec3 way;
      vec3 fall(float s){return hit.xyz+way*15.*s+vec3(0.,-33.*s-3.15*s*s+.5,0.);}
      void main(){
        float s=t-hit.w,k=part.x,size=0.,l=0.;q=corner;kind=k;sd=rnd.x;c=vec4(0.);vec3 p=hit.xyz,v=vec3(0.);
        vec2 f=normalize(hit.xz-vent.xz)+vec2(sin(lie.z*40.),cos(lie.z*40.))*.5;way=vec3(f.x,0.,f.y);
        if(k<1.5){
          if(s<0.){p=fall(s);v=way*15.+vec3(0.,-33.-6.3*s,0.);float on=smoothstep(-2.6,-2.3,s);
            if(k<.5){size=5.;c=vec4(.80,.24,.045,0.)*on;}else{size=.85;l=.035;c=vec4(1.35,.47,.09,1.)*on;}}
        }else if(k<2.5){
          float at=-2.35+part.y*2.3,a=s-at;
          if(a>0.&&a<2.1){float g=a/2.1;p=fall(at)+(rnd.xyz-.5)*(.5+a*1.5)+vec3(0.,.5*a,0.);size=.75+1.6*sqrt(a)*(.7+.6*rnd.w);v=way*15.+vec3(0.,-33.-6.3*at,0.);l=.055*(1.-smoothstep(0.,.7,a));
            c=vec4(mix(vec3(1.5,.46,.08),vec3(.34,.155,.10),smoothstep(0.,.5,a)),1.)*(1.-g)*(1.-g)*.85;c.a*=smoothstep(.0,.3,a);}
        }else if(k<3.5){
          float life=.7+.7*rnd.w;
          if(s>0.&&s<life){float an=rnd.x*6.2832,sp=2.5+8.*rnd.y;v=vec3(sin(an)*sp,4.5+9.*rnd.z,cos(an)*sp);p=hit.xyz+vec3(0.,.3,0.)+v*s-vec3(0.,6.3*s*s,0.);v.y-=12.6*s;
            size=.05+.10*rnd.w*rnd.w;l=.035;c=vec4(mix(vec3(1.7,1.05,.35),vec3(1.2,.22,.03),s/life),0.)*(1.-s/life);if(p.y<hit.y)c=vec4(0.);}
        }else if(k<4.5){
          float a=s-part.y*.12,g=a/2.4;
          if(a>0.&&g<1.){p=hit.xyz+vec3((rnd.x-.5)*3.*(1.+a),.6+a*(1.3+1.6*rnd.y),(rnd.z-.5)*3.*(1.+a));size=1.+2.1*sqrt(a);
            c=vec4(mix(vec3(.95,.30,.06),vec3(.19,.11,.09),smoothstep(0.,.45,a)),1.)*(1.-g)*(1.-g)*.34;}
        }else if(s>0.&&s<.4){p.y+=.8;size=3.6+8.*s;c=vec4(1.25,.44,.10,0.)*pow(1.-s/.4,2.);}
        vec4 m=viewMatrix*vec4(p,1.);vec2 a=(viewMatrix*vec4(v,0.)).xy;float sp=length(a);vec2 u=sp>.01?a/sp:vec2(0.,1.);
        m.xy+=vec2(u.y,-u.x)*corner.x*size+u*corner.y*(size+sp*l);
        c*=smoothstep(1.5,5.,-m.z);
        gl_Position=size>0.?projectionMatrix*m:vec4(2.,2.,2.,1.);
      }`,
        `
      uniform sampler2D map;varying vec2 q;varying vec4 c;varying float kind,sd;
      void main(){
        float f=max(0.,1.-dot(q,q));vec4 o;
        if(kind>.5&&kind<1.5){vec4 n=texture2D(map,q*.05+sd);float h=smoothstep(0.,.22,f);o=vec4(c.rgb*mix(.80,1.25,smoothstep(.65,.25,n.a))*h,h*c.a);}
        else if(kind>1.5&&kind<2.5||kind>3.5&&kind<4.5){vec4 n=textureLod(map,q*.13+sd*7.,2.6);o=c*smoothstep(.0,.85,f-(1.-n.r)*.35)*vec4(vec3(.65+.6*n.a),1.);}
        else o=c*(kind<.5?f*f*f:f*f);
        gl_FragColor=o;
      }`
      ),
      8
    )
  }
  // Which bombs are worth drawing now. The list is sorted by time and short; most of the lap this finds a handful.
  pick(cam, t) {
    const A = this.at.array,
      B = this.lie.array,
      c = this.course,
      all = this.rules.bombs,
      { x, z } = cam.position
    let n = 0,
      shake = 0
    for (let i = 0; i < all.length && n < LIVE; i++) {
      const b = all[i],
        s = t - b.at
      if (s < -3.6) break
      if (s > 12 || s < -Math.max(2.6, b.warn)) continue
      const d = (b.x - x) ** 2 + (b.z - z) ** 2
      if (d > 240 * 240) continue
      if (b.gx === undefined) {
        b.gx = (c.ground(b.x + 2, b.z) - c.ground(b.x - 2, b.z)) / 4
        b.gz = (c.ground(b.x, b.z + 2) - c.ground(b.x, b.z - 2)) / 4
      }
      A.set([b.x, b.y, b.z, b.at], n * 4)
      B.set([b.gx, b.gz, hash(i), b.warn], n * 4)
      n++
      if (s > 0 && s < 0.8)
        shake = Math.max(shake, Math.exp(-Math.max(0, Math.sqrt(d) - 12) / 9) * Math.exp(-s * 6))
    }
    this.at.needsUpdate = this.lie.needsUpdate = n > 0
    for (const g of this.near) g.instanceCount = n
    this.parts[10].visible = this.parts[11].visible = n > 0
    return shake
  }
  // Dust lifted by the shock, racing outwards over the plain. The land cuts its lower edge.
  wave() {
    const g = once('wave', () => {
      const n = 160,
        pos = [],
        ix = []
      for (let i = 0; i <= n; i++)
        for (let j = 0; j < 4; j++) {
          pos.push(i / n, j / 3, 0)
          if (i < n && j < 3) {
            const k = i * 4 + j
            ix.push(k, k + 4, k + 1, k + 1, k + 4, k + 5)
          }
        }
      const g = new T.BufferGeometry()
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
      g.setIndex(ix)
      // Heights of the land in a coarse map, so the front runs over hills and dips
      const m = 96,
        k = 5.6,
        x0 = VENT[0] - (m * k) / 2,
        z0 = VENT[1] - 60,
        px = new Uint8Array(m * m),
        land = (x, z) => (this.course.land ? this.course.land(x, z) : this.course.ground(x, z))
      for (let j = 0; j < m; j++)
        for (let i = 0; i < m; i++) px[i + j * m] = 255 * clamp((land(x0 + i * k, z0 + j * k) + 24) / 48)
      const map = new T.DataTexture(px, m, m, T.RedFormat)
      map.magFilter = map.minFilter = T.LinearFilter
      map.unpackAlignment = 1
      map.needsUpdate = true
      KEEP.land = { map, box: new T.Vector3(x0, z0, 1 / (m * k)) }
      return g
    })
    return this.add(
      g,
      this.shader(
        { ...over, uniforms: { land: { value: KEEP.land.map }, box: { value: KEEP.land.box } } },
        `
      uniform sampler2D land;uniform vec3 box;uniform vec3 vent;uniform float t;varying vec2 v;varying float far,near;
      void main(){float a=position.x*6.28318,r=6.+${WAVE}.*t,h=position.y;v=vec2(position.x,h);
        vec2 o=vent.xz+vec2(sin(a),cos(a))*(r-h*h*9.);float y=texture2D(land,(o-box.xy)*box.z).r*48.-24.;
        vec4 m=viewMatrix*vec4(o.x,y-.6+h*(11.+r*.05),o.y,1.);
        far=r;near=-m.z;gl_Position=t<4.5?projectionMatrix*m:vec4(2.,2.,2.,1.);}`,
        `
      uniform sampler2D map;uniform float t;varying vec2 v;varying float far,near;
      void main(){vec4 n=mix(textureLod(map,vec2(v.x*15.,v.y*.55-t*.22),3.2),textureLod(map,vec2(v.x*41.+t*.05,v.y*1.3-t*.5),3.6),.4);
        float a=smoothstep(1.,.25,v.y+(n.r-.5)*.8)*smoothstep(.0,.22,v.y)*smoothstep(4.5,2.4,t)*smoothstep(3.,24.,near)*(.45+.55*n.a);
        vec3 c=mix(vec3(.50,.25,.14),vec3(1.15,.74,.42),clamp(n.a*exp(-t*.45)*1.1+.15*n.r,0.,1.));
        gl_FragColor=vec4(c*a*.85,a*.75);}`
      ),
      6
    )
  }
  // Embers in the air round the player: a box of them that travels with the camera, wrapped, so the count stays small
  embers() {
    const g = once('embers', () => {
      const r = random(515),
        pos = [],
        corner = [],
        info = [],
        ix = []
      for (let i = 0; i < 260; i++) {
        const p = [r(), r(), r()],
          s = [0.018 + 0.05 * r() ** 2.4, r(), 0.4 + r()]
        for (const [u, v] of [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ]) {
          pos.push(...p)
          corner.push(u, v)
          info.push(...s)
        }
        const k = i * 4
        ix.push(k, k + 1, k + 2, k, k + 2, k + 3)
      }
      const g = new T.BufferGeometry()
      for (const [k, a, n] of [
        ['position', pos, 3],
        ['corner', corner, 2],
        ['info', info, 3],
      ])
        g.setAttribute(k, new T.Float32BufferAttribute(a, n))
      g.setIndex(ix)
      return g
    })
    return this.add(
      g,
      this.shader(
        { ...over, blendDst: T.OneFactor },
        `
      attribute vec2 corner;attribute vec3 info;uniform vec3 drift;uniform float t,light;varying vec2 q;varying vec3 c;
      void main(){
        const vec3 box=vec3(52.,17.,52.);
        vec3 fall=vec3(1.6,-.85,2.4)*info.z,p=position*box+fall*t+vec3(sin(t*.9+info.y*40.),sin(t*1.3+info.y*70.)*.5,cos(t*.7+info.y*55.))*.8;
        vec3 o=cameraPosition-vec3(0.,1.5,0.);p=mod(p-o,box)-box*.5;
        vec4 m=viewMatrix*vec4(p+o,1.);
        vec2 a=(viewMatrix*vec4(fall-drift,0.)).xy*.022;float l=length(a);vec2 u=a/max(l,.0001);
        m.xy+=vec2(u.y,-u.x)*corner.x*info.x+u*corner.y*(info.x+l);
        float z=-m.z;c=mix(vec3(1.7,.62,.12),vec3(1.15,.24,.03),info.y)*(.55+.45*sin(t*(5.+9.*info.y)+info.y*90.))*light*smoothstep(3.5,8.,z)*(1.-smoothstep(17.,25.,z))/(1.+l*5.);
        q=corner;gl_Position=projectionMatrix*m;
      }`,
        `varying vec2 q;varying vec3 c;void main(){float f=max(0.,1.-dot(q,q));gl_FragColor=vec4(c*f*f,0.);}`
      ),
      13
    )
  }
  // The chase camera looks down on the kart. Raise it a little while the column shoots up, unless the player needs the road.
  camera(cam, p, shot) {
    const t = this.rules.t
    if (t < 0 || shot || motion?.matches) return
    if (t < 2.2) {
      const c = this.course,
        q = c.at(p.s + 45).a - c.at(p.s).a,
        busy = p.air > 0.3 || p.drift || Math.abs(q - TAU * Math.round(q / TAU)) > 0.5
      this.calm += ((busy ? 0 : 1) - this.calm) * 0.1
      cam.rotation.x += 0.054 * ease(t / 0.45) * ease((2.1 - t) / 0.8) * this.calm
    }
    const k = this.rumble
    if (k < 0.02) return
    cam.position.y += 0.055 * k * Math.sin(t * 61)
    cam.position.x += 0.03 * k * Math.sin(t * 47 + 1)
    cam.rotation.z += 0.0045 * k * Math.sin(t * 53 + 2)
  }
  draw(cam, cars, karts) {
    const t = (this.t = this.rules.t),
      { u } = this,
      on = t >= 0
    this.group.visible = on || this.warm > 0
    if (this.warm > 0) this.warm--
    u.t.value = Math.max(t, 0)
    u.hide.value = on ? 0 : 1
    this.parts[5].visible = t < 4.5
    const calm = motion?.matches
    const light = on ? ease(t / 2.1) : 0,
      flash = on ? (calm ? 0.18 * ease(t / 0.46) : Math.min(1, t * 30)) * Math.exp(-t * 2.6) : 0
    u.light.value = light
    u.flash.value = flash
    GLOW.glowOn.value = light + flash * 1.5
    GLOW.tintLight.value = light
    GLOW.tintFlash.value = flash
    if (!on) GLOW.glowOne.value.set(1, 1, 1)
    this.scene.fog.color.copy(this.fog).lerp(this.hot, light * 0.8)
    this.cars = cars
    this.relight(cars, light + flash * 0.6, t)
    if (this.warm > 0) for (const g of this.near) g.instanceCount = 1
    if (!on) {
      this.rumble = 0
      this.old.copy(cam.position)
      return
    }
    u.to.value.copy(this.vent).sub(cam.position)
    u.to.value.y += 16
    const to = GLOW.tintTo.value.set(u.to.value.x, u.to.value.z).normalize(),
      e = cam.matrixWorld.elements,
      g = Math.hypot(e[8], e[10]) || 1
    let w = ((-e[8] * to.x - e[10] * to.y) / g) * 0.5 + 0.5
    w *= w // one value for the whole landmark, in the middle of the view
    GLOW.glowOne.value
      .set(
        lerp(1, lerp(1, 1.14, w), light),
        lerp(1, lerp(0.85, 0.93, w), light),
        lerp(1, lerp(0.76, 0.75, w), light)
      )
      .addScaledVector(FLARE, flash * (0.25 + 0.75 * w))
    this.vel.copy(cam.position).sub(this.old).multiplyScalar(60)
    if (this.vel.lengthSq() > 4900) this.vel.set(0, 0, 0)
    this.old.copy(cam.position)
    // Lightning: at most one strike per slot, a flash and a weaker second one
    const k = Math.floor(t / 0.62),
      s = t - k * 0.62,
      hit = t > 1.2 && hash(k) < 0.3,
      id = Math.floor(hash(k + 0.5) * 9)
    u.bolt.value.set(
      ...KEEP.strikes[id],
      hit && !calm ? Math.exp(-s * 11) + (s > 0.13 ? 0.7 * Math.exp(-(s - 0.13) * 13) : 0) : 0,
      id
    )
    // The blast under the wheels when the front arrives, over a growl that dies away
    const gap = t - Math.max(0, Math.hypot(u.to.value.x, u.to.value.z) - 6) / WAVE
    const level = this.rules.level(t)
    u.level.value = level
    this.parts[7].visible = this.parts[8].visible = t > 3
    GLOW.glowLake.value.set(-112, level + 9, 72, ease((t - 3) / 12) * 1.5)
    this.rumble = clamp(
      0.22 * Math.exp(-t * 0.35) + (gap > 0 ? Math.exp(-gap * 2.4) : 0) + 0.8 * this.pick(cam, t)
    )
  }
  // Everything solid is lit inside its own material, so the light costs no extra pass. Rock and sand turn red; road, paint, signs
  // and props much less, and karts not at all, so what a driver has to read keeps its colours. Rock, buildings and props also get
  // light with a direction: from the glow over the vent, and later from the lake below.
  shine(scene) {
    const lit = new Map()
    for (const o of scene.children)
      if (o !== this.group)
        o.traverse((m) => {
          const a = m.material
          if (!m.isMesh || a.transparent) return
          if (a.isShaderMaterial) {
            // the machines and workers of landmarks.js
            if (a.uniforms.team || a.userData.glow) return
            a.userData.glow = true
            Object.assign(a.uniforms, { glowOne: GLOW.glowOne })
            a.fragmentShader =
              'uniform vec3 glowOne;\n' +
              a.fragmentShader.replace(
                '#include <fog_fragment>',
                '#include <fog_fragment>\ngl_FragColor.rgb*=glowOne;'
              )
            return
          }
          if (!a.isMeshBasicMaterial) return
          const flat = /^(road|deck)/.test(a.name),
            shape = !flat && !/^hot/.test(a.name),
            mild = flat || !a.map,
            sand = /^ground/.test(a.name)
          if (!lit.has(a)) {
            const b = a.clone(),
              was = a.onBeforeCompile,
              key = a.customProgramCacheKey()
            b.onBeforeCompile = (s, gl) => {
              was.call(a, s, gl)
              Object.assign(s.uniforms, GLOW)
              s.vertexShader =
                'varying vec3 vGlowAt;\n' +
                s.vertexShader.replace(
                  '#include <project_vertex>',
                  '#include <project_vertex>\nvGlowAt=(modelMatrix*vec4(transformed,1.)).xyz-cameraPosition;'
                )
              s.fragmentShader =
                'varying vec3 vGlowAt;uniform vec3 glowVent;uniform vec4 glowLake;uniform float glowOn;\n' +
                TINT +
                s.fragmentShader
              if (shape)
                s.fragmentShader = s.fragmentShader.replace(
                  '#include <opaque_fragment>',
                  `
            if(glowOn>0.){
              vec3 N=normalize(cross(dFdx(vGlowAt),dFdy(vGlowAt))),E=-normalize(vGlowAt);if(dot(N,E)<0.)N=-N;
              vec3 L=glowVent-cameraPosition-vGlowAt;float d2=dot(L,L);L/=sqrt(d2);
              float edge=1.-dot(N,E);edge*=edge;
              vec3 add=vec3(1.,.27,.055)*max(0.,dot(N,L)*.9+.1)*(.55+1.1*edge)*(1.-.55*smoothstep(.6,.95,N.y))*(.35+.65/(1.+d2/62500.));
              if(glowLake.w>0.){L=glowLake.xyz-cameraPosition-vGlowAt;d2=dot(L,L);
                add+=vec3(1.,.36,.075)*glowLake.w*max(0.,dot(N,L/sqrt(d2))*.8+.2)*(1.-.8*smoothstep(.6,.95,N.y))/(1.+d2/2600.);}
              outgoingLight+=add*glowOn*(outgoingLight*1.5+.055);
            }
            #include <opaque_fragment>`
                )
              s.fragmentShader = s.fragmentShader.replace(
                '#include <dithering_fragment>',
                `if(glowOn>0.)gl_FragColor.rgb=min(gl_FragColor.rgb,1.)*tint(vGlowAt.xz,1.)${mild ? '' : '*tint(vGlowAt.xz,0.)'};
            ${
              sand
                ? `if(glowOn>0.){                     // pale sulphur would outshine the lava: pull its lights down, most of all around the lake
              vec3 s=gl_FragColor.rgb,q=glowLake.xyz-cameraPosition-vGlowAt;float y=dot(s,vec3(.35,.5,.15));
              gl_FragColor.rgb=mix(s,s*vec3(1.,.86,.80)/(1.+1.1*smoothstep(.25,.95,y)),min(glowOn,1.)*(.35+.65*glowLake.w/(1.+dot(q,q)/14000.)));}`
                : ''
            }
            #include <dithering_fragment>`
              )
            }
            b.customProgramCacheKey = () => 'glow' + mild + shape + sand + key
            lit.set(a, b)
          }
          this.was.push([m, a])
          m.material = lit.get(a)
        })
  }
  // Karts have their own light. Turn the fill side towards the volcano and warm what the ground throws back.
  relight(cars, k, t) {
    if (!k && !this.lit) return
    this.lit = !!k
    for (const car of cars) {
      const u = car.uniforms
      if (!u?.side) continue
      const o = (car.calm ??= {
        side: u.side.value.clone(),
        from: u.from.value.clone(),
        jove: u.jove.value.clone(),
        ground: u.ground.value.clone(),
        line: u.line.value.clone(),
        key: u.key.value.clone(),
      })
      const flick = 1 + 0.07 * Math.sin(t * 7.3) + 0.05 * Math.sin(t * 12.1 + 1),
        d = (this.dir ??= new T.Vector3()),
        q = clamp(k)
      const P = car.root.position,
        far = Math.hypot(P.x - GLOW.glowLake.value.x, P.z - GLOW.glowLake.value.z),
        low = (ease((95 - far) / 70) * GLOW.glowLake.value.w) / 1.5
      // Over the lake the light comes from below, and is stronger than the vent's
      d.copy(this.vent).sub(P).normalize()
      d.y -= low * 1.9
      d.normalize()
      u.side.value
        .copy(o.side)
        .lerp(HOT.set(1.25 + 0.9 * low, 0.38 + 0.36 * low, 0.09 + 0.08 * low), q)
        .multiplyScalar(lerp(1, flick, q))
      u.from.value.copy(o.from).lerp(d, q).normalize()
      u.jove.value.copy(o.jove).lerp(d, q).normalize()
      u.ground.value.copy(o.ground).lerp(EMBER, q * 0.7)
      if (low > 0) {
        u.ground.value.r += 0.85 * low * flick
        u.ground.value.g += 0.3 * low * flick
        u.ground.value.b += 0.05 * low
      }
      u.line.value.copy(o.line).lerp(LINE, q * 0.8)
      u.key.value.copy(o.key).multiply(new T.Vector3(lerp(1, 1.02, q), lerp(1, 0.86, q), lerp(1, 0.72, q)))
    }
  }
}
const GLOW = {
  tintTo: { value: new T.Vector2(0, 1) },
  tintLight: { value: 0 },
  tintFlash: { value: 0 },
  glowOne: { value: new T.Vector3(1, 1, 1) },
  glowVent: { value: new T.Vector3(VENT[0], TOP + 34, VENT[1]) },
  glowLake: { value: new T.Vector4(-120, -6, 70, 0) },
  glowOn: { value: 0 },
}
const neutral = () => {
  GLOW.glowOn.value = GLOW.tintLight.value = GLOW.tintFlash.value = GLOW.glowLake.value.w = 0
  GLOW.glowOne.value.set(1, 1, 1)
}
const FLARE = new T.Vector3(0.44, 0.27, 0.14),
  HOT = new T.Vector3(),
  EMBER = new T.Color(0.34, 0.115, 0.05),
  LINE = new T.Vector3(0.85, 0.25, 0.07)
