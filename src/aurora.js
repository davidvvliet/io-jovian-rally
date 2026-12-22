// Ganymede's last lap: the magnetic storm. Everything one sees of it; the rules are in field.js.
//   new Aurora(scene,course,race.field)   .draw(cam,player)   .dispose() puts the scene back
// Night falls on the ground, not on the karts: the light is changed inside the materials of the world. The lamps along the road
// come on and then fail, each one a moment before the player gets there. Curtains of green and violet stand over the land, light
// it as they move, and come down to the floor of the canyon.
import * as T from 'three'
import { arc, band } from './field.js'
import { clamp, lerp, random, TAU } from './mesh.js'
const motion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')
const ease = (x) => {
  x = clamp(x)
  return x * x * (3 - 2 * x)
}
const KEEP = {},
  once = (k, f) => (KEEP[k] ??= f()) // the course never changes: work every shape out once
const GREEN = 'vec3(.13,1.,.36)',
  VIOLET = 'vec3(.56,.15,1.)',
  JUMP = 1928

// The field line on the road, as Astra drew it. It has the one mint colour of the lap to itself.
function rail(c, u) {
  const p = [],
    st = [],
    ix = [],
    N = Math.ceil(132 / c.size),
    n = 9
  for (let i = 0; i <= N; i++) {
    const s = (Math.floor(1812 / c.size) + i) * c.size
    for (let j = 0; j < n; j++) {
      const side = ((j / (n - 1)) * 2 - 1) * c.road.half(s),
        q = c.at(s, side),
        l = i * n + j
      p.push(q.x, q.y + 0.064, q.z)
      st.push(side - arc(s), s)
      if (i && j) ix.push(l - n - 1, l - 1, l - n, l - 1, l, l - n)
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(st, 2))
  g.setIndex(ix)
  const m = new T.Mesh(
    g,
    new T.ShaderMaterial({
      uniforms: u,
      side: T.DoubleSide,
      forceSinglePass: true,
      depthWrite: false,
      transparent: true,
      blending: T.AdditiveBlending,
      vertexShader: `varying vec2 tc;varying float depth;
      void main(){tc=uv;vec4 v=modelViewMatrix*vec4(position,1.);depth=-v.z;gl_Position=projectionMatrix*v;}`,
      fragmentShader: `uniform float t,power,charge;varying vec2 tc;varying float depth;
      void main(){
        float d=abs(tc.x),x=tc.y;
        float edge=abs(d-${band}),b=fract(x*.105-t*2.25-.17*d);
        float w=(.10+.11*charge)*(1.-smoothstep(1.8,2.3,d))+.92*exp(-edge*10.)+.28*exp(-edge*2.);
        w+=(1.-smoothstep(1.8,1.95,d))*smoothstep(.85,.96,b)*.67;
        w*=smoothstep(1814.,1846.,x)*(1.-smoothstep(1916.,1928.,x));
        gl_FragColor=vec4(mix(vec3(.07,1.,.66),vec3(.87,1.,.96),charge*.55),w*power*(1.-smoothstep(85.,148.,depth)));
      }`,
    })
  )
  m.renderOrder = 3
  return m
}

// Lamps: the posts that already stand along the rails and the four pairs in the canyon. die = where the player is when one fails.
function lampList(c) {
  const L = [],
    cleft = c.road.cleft?.lamps ?? [1952, 1970, 1988, 2004]
  for (let j = 1; j < c.count; j += 7) {
    const s = j * c.size
    if (s > 1925 && s < 2035) continue
    for (const q of [-1, 1])
      if (c.road.kind(s, q) === 'rail' || c.road.kind(s, q) === 'apron') {
        const p = c.at(s, q * (c.road.limit(s, q) + 1.4))
        L.push([p.x, p.y + 1.62, p.z, s - 38, 1.05, s, q])
      }
  }
  cleft.forEach((s, i) => {
    for (const q of [-1, 1]) {
      const p = c.at(s, q * (c.road.limit(s, q) + 1.3))
      L.push([p.x, p.y + 2.9, p.z, [1884, 1898, 1911, 1923][i] + (q > 0 ? 3 : 0), 1.5, s, q])
    }
  })
  return L
}
const M = 256
// What the ground needs to know, 256 texels over the whole course: R where the lamp here fails, G its pool of light, B the canyon,
// A the band of the road, whose kerbs and rails must be seen however dark it gets
function lampMap(c) {
  let a = [1e9, 1e9, -1e9, -1e9]
  for (const n of c.nodes)
    a = [Math.min(a[0], n.x), Math.min(a[1], n.z), Math.max(a[2], n.x), Math.max(a[3], n.z)]
  const size = Math.max(a[2] - a[0], a[3] - a[1]) + 60,
    box = [a[0] - 30, a[1] - 30, size],
    k = size / M,
    px = new Uint8Array(M * M * 4),
    put = (p, n, v) => {
      const i = Math.floor((p.x - box[0]) / k),
        j = Math.floor((p.z - box[1]) / k)
      if (i >= 0 && j >= 0 && i < M && j < M) {
        const q = (j * M + i) * 4 + n
        px[q] = Math.max(px[q], v)
      }
    },
    near = new Float32Array(M * M).fill(1e9)
  for (const [x, y, z, die, power] of lampList(c)) {
    const R = power > 1.2 ? 13 : 9,
      i = Math.round((x - box[0]) / k - 0.5),
      j = Math.round((z - box[1]) / k - 0.5),
      n = Math.ceil((R * 1.7) / k)
    for (let v = Math.max(0, j - n); v <= Math.min(M - 1, j + n); v++)
      for (let w = Math.max(0, i - n); w <= Math.min(M - 1, i + n); w++) {
        const d = Math.hypot(box[0] + (w + 0.5) * k - x, box[1] + (v + 0.5) * k - z),
          q = v * M + w,
          g = 255 * Math.exp(-(((d / R) * 1.55) ** 2)) * Math.min(1, 0.45 + 0.4 * power)
        if (d < near[q]) {
          near[q] = d
          px[q * 4] = 255 * clamp(die / c.len)
        }
        px[q * 4 + 1] = Math.min(255, px[q * 4 + 1] + g)
      }
  }
  for (let s = 1934; s < 2030; s += 3)
    for (let o = -26; o <= 26; o += 1.7)
      put(c.at(s, o), 2, 255 * ease((s - 1934) / 12) * ease((2030 - s) / 12))
  for (let s = 0; s < c.len; s += 1.9)
    for (const q of [-1, 1]) for (let o = 0; o < c.road.limit(s, q) + 5; o += 1.6) put(c.at(s, q * o), 3, 255)
  const t = new T.DataTexture(px, M, M)
  t.minFilter = t.magFilter = T.LinearFilter
  t.needsUpdate = true
  t.userData = { box }
  return t
}
// Rays of a curtain: one row of noise, soft and fine
function rays() {
  const n = 512,
    r = random(77),
    a = new Uint8Array(n * 2 * 4),
    layer = (f) => {
      const g = Float32Array.from({ length: f }, r)
      return (x) => {
        const u = (x * f) / n,
          i = u | 0
        return lerp(g[i % f], g[(i + 1) % f], ease(u - i))
      }
    }
  const A = layer(18),
    B = layer(53),
    C = layer(140),
    D = layer(256)
  for (let x = 0; x < n; x++)
    for (let y = 0; y < 2; y++) {
      const k = (y * n + x) * 4
      a[k] = 255 * clamp((0.5 * A(x) + 0.35 * B(x) + 0.15 * C(x) - 0.18) * 1.5)
      a[k + 1] = 255 * clamp((0.45 * B(x) + 0.35 * C(x) + 0.3 * D(x) - 0.2) * 1.5)
      a[k + 2] = 255 * A(x)
      a[k + 3] = 255
    }
  const t = new T.DataTexture(a, n, 2)
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.magFilter = T.LinearFilter
  t.minFilter = T.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.needsUpdate = true
  return t
}

// Curtains. A path on the ground, a height, and folds that wander along it. kind 0 sky (moves with the camera), 1 land, 2 canyon
// walls, 3 across the canyon: those part in the middle before the player.
function curtains(c, u) {
  const pos = [],
    nor = [],
    a = [],
    b = [],
    ix = []
  const ribbon = (pts, H, bright, phase, kind) => {
    let l = 0,
      first = pos.length / 3
    pts.forEach((p, i) => {
      const q = pts[Math.max(0, i - 1)],
        n = pts[Math.min(pts.length - 1, i + 1)],
        dx = n[0] - q[0],
        dz = n[2] - q[2],
        d = Math.hypot(dx, dz) || 1
      if (i) l += Math.hypot(p[0] - q[0], p[2] - q[2])
      const f = i / (pts.length - 1)
      for (const k of [0, 0.25, 1]) {
        pos.push(p[0], p[1], p[2])
        nor.push(-dz / d, dx / d)
        a.push(l, k, H, bright)
        b.push(phase, kind, f, p[3] ?? 0)
      }
      if (i)
        for (let j = 0; j < 2; j++) {
          const o = first + i * 3 + j
          ix.push(o - 3, o, o - 2, o - 2, o, o + 1)
        }
    })
  }
  const r = random(4021)
  for (const [r0, from, to, H, br, ph] of [
    [250, -0.4, 2.5, 190, 0.85, 0],
    [330, 1.9, 4.9, 250, 0.7, 2.1],
    [210, 3.9, 6.2, 150, 0.8, 4.4],
  ]) {
    const pts = []
    for (let i = 0; i <= 110; i++) {
      const q = lerp(from, to, i / 110),
        R = r0 + 34 * Math.sin(q * 7 + ph) + 16 * Math.sin(q * 17 + ph * 2)
      pts.push([R * Math.sin(q), -16 + 14 * Math.sin(q * 5 + ph), -R * Math.cos(q)])
    }
    ribbon(pts, H, br, ph, 0)
  }
  // Over the land, never nearer than 34 m to the road, along the lap
  for (const [s, x, len, H] of [
    [210, 58, 120, 62],
    [420, -64, 130, 70],
    [640, -60, 120, 66],
    [900, 66, 130, 72],
    [1130, -62, 120, 64],
    [1420, 60, 120, 60],
    [1640, -64, 120, 66],
    [1790, -70, 110, 74],
    [2090, 70, 130, 72],
    [2230, -60, 110, 60],
  ]) {
    const pts = []
    for (let i = 0; i <= 44; i++) {
      const v = s + (i / 44 - 0.5) * len,
        o = x + Math.sign(x) * (9 * Math.sin(i * 0.21 + s) + 5 * Math.sin(i * 0.55)),
        p = c.at(v, o),
        y = c.ground(p.x, p.z)
      if (c.project(p.x, p.z).d < 30) continue
      pts.push([p.x, y - 1, p.z])
    }
    if (pts.length > 12) ribbon(pts, H, 0.62, s * 0.7, 1)
  }
  // Down both walls of the canyon to its floor
  for (const q of [-1, 1])
    for (const [from, to, off, H, br] of [[1908, 2052, 0.5, 32, 1.25]]) {
      const pts = [],
        n = Math.round((to - from) / 1.5)
      for (let i = 0; i <= n; i++) {
        const s = lerp(from, to, i / n),
          p = c.at(
            s,
            q * (c.road.limit(s, q) + off + (1 - ease((s - from) / 24)) * 7 + 0.5 * Math.sin(s * 0.4 + q))
          )
        pts.push([p.x, p.y - 0.2, p.z])
      }
      ribbon(pts, H, br, q * 3 + off * 5, 2)
    }
  // And across it
  for (const [s, br] of [
    [1964, 0.95],
    [2003, 0.95],
  ]) {
    const pts = []
    for (let i = 0; i <= 36; i++) {
      const o = lerp(-13, 13, i / 36),
        p = c.at(s + 1.6 * Math.sin(i * 0.5 + s), o)
      pts.push([p.x, p.y, p.z, o])
    }
    ribbon(pts, 30, br, s, 3)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('across', new T.Float32BufferAttribute(nor, 2))
  g.setAttribute('a', new T.Float32BufferAttribute(a, 4))
  g.setAttribute('b', new T.Float32BufferAttribute(b, 4))
  g.setIndex(ix)
  const m = new T.Mesh(
    g,
    new T.ShaderMaterial({
      uniforms: u,
      side: T.DoubleSide,
      forceSinglePass: true,
      depthWrite: false,
      transparent: true,
      blending: T.AdditiveBlending,
      vertexShader: `attribute vec2 across;attribute vec4 a,b;uniform float t,wake,peak,power;uniform vec3 me;varying vec4 q,k;varying float far,part,broad;uniform sampler2D ray;
      void main(){
        float l=a.x,y=a.y,p=b.x,kind=b.y,fold=kind<.5?16.:kind<1.5?5.:kind<2.5?1.1:1.8,f=kind<.5?.012:kind<1.5?.055:.17;
        vec3 v=position;if(kind<.5)v+=vec3(cameraPosition.x,0.,cameraPosition.z);
        // Folds travel along the curtain, the top trails behind the foot
        float w=sin(l*f*6.28+t*.55+p-y*.7)+.55*sin(l*f*15.-t*.8+p*2.-y)+.25*sin(l*f*37.+t*1.3);
        v.xz+=across*fold*w*(kind>1.5?.35+.9*y:1.);v.y+=y*a.z;
        // A kart is a conductor in the field: curtains near it swing away and ripple after it has gone by
        vec2 d=v.xz-me.xz;float r=length(d),near=kind>.5?exp(-r*r/210.):0.;
        v.xz+=d/max(r,1.)*near*wake*(2.2+3.5*y)+across*near*wake*1.6*sin(r*.7-t*7.);
        part=kind>2.5?abs(b.w):99.;broad=texture2D(ray,vec2((l*(kind<.5?.0011:kind>1.5?.021:.0062)+p)*.37-t*.007+.3,.25)).b;k=vec4(kind,p,b.z,a.w);
        vec4 e=viewMatrix*vec4(v,1.);far=-e.z;q=vec4(l,y,a.z,near);
        gl_Position=power>0.&&(kind<1.5||peak>0.)?projectionMatrix*e:vec4(2.,2.,2.,1.);if(kind<.5)gl_Position.z=min(gl_Position.z,gl_Position.w*.9999);}`,
      fragmentShader: `uniform sampler2D ray;uniform float t,power,peak,wake;varying vec4 q,k;varying float far,part,broad;
      void main(){
        bool sky=k.x<.5,close=k.x>1.5;
        // What costs nothing comes first: most of the screen can be empty curtain, so leave before the lookups
        float cut=k.w*smoothstep(0.,.08,k.z)*(1.-smoothstep(.92,1.,k.z))*(1.-smoothstep(.72,1.,q.y))*(close?.56*peak*(1.-smoothstep(110.,190.,far))*smoothstep(1.5,9.,far):sky?1.25:1.-smoothstep(240.,420.,far));
        // Across the road: open where one drives, so that rivals and the ring stay in sight
        if(part<90.)cut*=smoothstep(3.,10.,part+max(0.,q.y*30.-6.)*.7);
        gl_FragColor=vec4(0.);float l=q.x*(sky?.0011:close?.021:.0062)+k.y,y=q.y;
        // Rays: broad folds of light with fine threads in them, both drifting along the curtain
        vec2 X=vec2(dFdx(l),0.),Y=vec2(dFdy(l),0.);if(cut*power<.012)return;   // lookups after this carry their own slopes
        vec4 A=textureGrad(ray,vec2(l+t*.0045,.25),X,Y),B=textureGrad(ray,vec2(l*3.1-t*.011,.25),X*3.1,Y*3.1);
        float beam=A.r*(.35+1.1*B.g)+.55*B.r*B.g,top=.30+.70*broad+.25*A.g;
        // A hard lower edge that ripples, then a long fade upwards that is different for every ray
        float h=y-(close?0.:.05+.07*A.b);float body=smoothstep(0.,close?.015:.03,h)*(exp(-h*(sky?3.6:close?3.2:4.2)/top)+.75*exp(-h*(close?22.:26.)));
        float w=body*beam*(.45+.9*smoothstep(.25,.7,broad))*cut;
        vec3 c=mix(${GREEN},${VIOLET},smoothstep(.12,.55,h/top+.30*(A.b-.5)));
        c=mix(c,vec3(.75,1.,.72),(close?.22:.45)*exp(-h*30.)*beam);
        if(close)w*=1.+.8*q.w*wake;
        gl_FragColor=vec4(c,min(w*power,1.));}`,
    })
  )
  m.frustumCulled = false
  m.renderOrder = 2
  return m
}
// The lamps as light: a hard point with a halo. They flare, stutter and are gone.
function bulbs(c, u) {
  const L = lampList(c),
    g = new T.BufferGeometry()
  g.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      L.flatMap((l) => l.slice(0, 3)),
      3
    )
  )
  g.setAttribute(
    'lamp',
    new T.Float32BufferAttribute(
      L.flatMap((l) => [l[3], l[4], l[5] * 0.37 + l[6]]),
      3
    )
  )
  const m = new T.Points(
    g,
    new T.ShaderMaterial({
      uniforms: u,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `attribute vec3 lamp;uniform float at_,t,power,high,still;varying vec2 on;
      void main(){float left=lamp.x-at_,life=smoothstep(-1.,1.,left),wild=(1.-smoothstep(4.,30.,left))*(1.-still);
        float jump=fract(sin(floor(t*17.)*12.9+lamp.z*78.2)*43758.5);life*=1.-wild*step(.45,jump)*.92;life*=1.+1.1*wild+(1.-still)*2.6*(1.-smoothstep(2.,5.,left))*smoothstep(-1.,1.5,left);
        vec4 e=modelViewMatrix*vec4(position,1.);float d=-e.z;on=vec2(life*power*(1.-smoothstep(150.,330.,d)),lamp.y);
        gl_PointSize=clamp(high*(.9+1.5*lamp.y)*2.1/max(d,1.),4.,high*.2);gl_Position=on.x>.002?projectionMatrix*e:vec4(2.,2.,2.,1.);}`,
      fragmentShader: `varying vec2 on;void main(){vec2 p=gl_PointCoord*2.-1.;float r=length(p),k=max(0.,1.-r);
      gl_FragColor=vec4(mix(vec3(1.,.50,.13),vec3(1.,.90,.66),smoothstep(.75,.95,k)),(k*k*k*.55+smoothstep(.84,.93,k))*min(on.x,1.6));}`,
    })
  )
  m.onBeforeRender = (gl) => {
    u.high.value = gl.domElement.height
  }
  m.frustumCulled = false
  m.renderOrder = 3
  return m
}
// Open sky only: stars and haze sink back, so that the curtains have black to stand on
function night(u) {
  const m = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms: u,
      depthWrite: false,
      blending: T.CustomBlending,
      blendSrc: T.OneFactor,
      blendDst: T.SrcAlphaFactor,
      vertexShader: 'void main(){gl_Position=vec4(position.xy,1.,1.);}',
      fragmentShader:
        'uniform float power;void main(){gl_FragColor=vec4(vec3(.004,.003,.010)*power,1.-.72*power);}',
    })
  )
  m.frustumCulled = false
  m.renderOrder = 40
  return m
}

// Shared by all patched materials
const STORM = {
  stormMap: { value: null },
  stormBox: { value: new T.Vector3() },
  stormPower: { value: 0 },
  stormAt: { value: 0 },
  stormT: { value: 0 },
  stormPeak: { value: 0 },
  stormMe: { value: new T.Vector3() },
  stormLen: { value: 1 },
}
// Slow waves of light, some 200 m long: worked out at the corners of the mesh
const WAVES = `uniform vec3 stormMe;uniform float stormPower,stormT,stormPeak;varying vec3 vStorm;varying vec4 vWave;\n`,
  WAVE = `vStorm=vec3(0.);vWave=vec4(0.);
if(stormPower>0.){
  vec4 w=vec4(transformed,1.);
  #ifdef USE_INSTANCING
    w=instanceMatrix*w;
  #endif
  vStorm=(modelMatrix*w).xyz;vec2 p=vStorm.xz;
  float a=.5+.5*sin(p.x*.021+p.y*.013+stormT*.33+1.7*sin(p.y*.017-stormT*.17)),b=.5+.5*sin(p.y*.024-p.x*.011-stormT*.27+1.4*sin(p.x*.019+stormT*.21));
  a*=a*a;vWave=vec4(a,b*b*b*(1.-.85*a),stormPeak*exp(-dot(p-stormMe.xz,p-stormMe.xz)/900.),sin(p.x*.030+p.y*.041+stormT*.5));}`
const GRADE = `uniform sampler2D stormMap;uniform vec3 stormBox;uniform float stormPower,stormAt,stormT,stormPeak,stormLen;varying vec3 vStorm;varying vec4 vWave;float road_;
  // Near black. What light there is comes from a lamp that still burns, or from the curtains that drift overhead.
  vec3 storm(vec3 c,vec3 at,float paint,float amber){
    float y=dot(c,vec3(.32,.52,.16));vec4 m=texture2D(stormMap,(at.xz-stormBox.xy)/stormBox.z);road_=m.a;
    float left=m.r*stormLen-stormAt,on=smoothstep(-2.,5.,left)*m.g;
    float low=m.b*stormPeak;
    vec3 light=vec3(.115,.112,.142)+${GREEN}*(vWave.x*.30+low*.34)+${VIOLET}*(vWave.y*(.34+.26*low)+low*.06)+vWave.z*vec3(.03,.10,.05)+vec3(1.25,.70,.27)*on*1.05;
    float grey=mix(y,y*y*1.1,max(low,m.b*.7));                    // the lamp light painted on the canyon goes out with the lamps
    light+=road_*vec3(.085,.088,.112)*(1.-.6*low);            // never so dark that the road itself is lost
    vec3 d=mix(vec3(grey),c,.05+.73*paint)*light*mix(1.55,2.6,paint);
    d=mix(d,c*.80,amber);                                     // brake marks, pads and arrows mean something: they keep their colour
    return mix(c,d,stormPower);}
  // Kerbs, rails and boards hold a charge: a glow of their own, green here and violet there, after the haze
  vec3 edge(vec3 c,vec3 at,float far){
    float y=dot(c,vec3(.32,.52,.16));
    return stormPower*road_*(1.-smoothstep(150.,240.,far))*(.05+y*(.62+.10*sin(at.x*.35-at.z*.29+stormT*3.)))*mix(vec3(.80,.52,1.28),vec3(.22,.95,.46),smoothstep(-.35,.35,vWave.w));}\n`

export class Aurora {
  constructor(scene, c, state) {
    this.scene = scene
    this.state = state
    this.c = c
    this.warm = 2
    this.fog = scene.fog.color.clone()
    this.night = new T.Color(0x07060d)
    STORM.stormMap.value = once('map', () => lampMap(c))
    STORM.stormBox.value.fromArray(KEEP.map.userData.box)
    STORM.stormLen.value = c.len
    const u = (this.u = {
      power: { value: 0 },
      charge: { value: 0 },
      t: { value: 0 },
      peak: { value: 0 },
      wake: { value: 0 },
      at_: { value: 0 },
      still: { value: 0 },
      high: { value: 900 },
      me: { value: new T.Vector3() },
      ray: { value: once('rays', rays) },
    })
    this.group = new T.Group()
    this.group.add(curtains(c, u), rail(c, u), bulbs(c, u), night(u))
    scene.add(this.group)
    this.was = []
    this.lights = []
    this.quiet = null
    this.old = { value: 1 }
    this.dim = { value: new T.Vector3(1, 1, 1) }
    this.patch()
  }
  patch() {
    const lit = new Map(),
      seen = new Set(),
      dim = (this.dim = KEEP.dim ??= this.dim)
    for (const o of this.scene.children)
      if (o !== this.group)
        o.traverse((m) => {
          const a = m.material
          if (!a) return
          if (a.transparent) {
            if (a.isShaderMaterial && a.fragmentShader.includes('curtains=.77')) {
              // the quiet aurora of laps 1 and 2 (ice.js) gives way
              const b = a.clone()
              b.uniforms = { ...a.uniforms, stormOld: this.old }
              b.fragmentShader =
                'uniform float stormOld;\n' +
                a.fragmentShader.replace('gl_FragColor=c;', 'gl_FragColor=c*vec4(1.,1.,1.,stormOld);')
              this.was.push([m, a])
              m.material = b
              this.quiet = m
            }
            return
          }
          if (a.isShaderMaterial) {
            const v = a.uniforms
            if (v.team) {
              // The karts stay in their own light: brighter than on a normal lap, neutral, with a green and a violet edge
              if (seen.has(v)) return
              seen.add(v)
              for (const [key, r, g, b, add = 0] of [
                ['key', 2.5, 2.3, 2.0],
                ['high', 2.6, 2.7, 2.4, 0.1],
                ['side', 1.5, 1.5, 1.5],
                ['eye', 2.4, 2.3, 2.1, 0.16],
                ['edgeA', 1.3, 2.6, 1.5],
                ['edgeB', 2.6, 1.3, 2.8],
              ]) {
                const q = v[key]?.value
                if (q?.isVector3 || q?.isColor) {
                  const base = q.clone(),
                    to = q.clone()
                  if (q.isColor) to.setRGB(q.r * r + add, q.g * g + add, q.b * b + add)
                  else to.set(q.x * r + add, q.y * g + add, q.z * b + add)
                  this.lights.push({ a: q, base, lit: to })
                }
              }
              return
            }
            if (!v.fogColor || a.userData.storm) return
            a.userData.storm = true
            v.stormDim = dim
            a.fragmentShader =
              'uniform vec3 stormDim;\n' +
              a.fragmentShader.replace(
                '#include <fog_fragment>',
                'gl_FragColor.rgb*=stormDim;\n#include <fog_fragment>'
              )
            a.needsUpdate = true
            return
          }
          if (
            !a.isMeshBasicMaterial ||
            !m.isMesh ||
            m.userData.h !== undefined ||
            a.color.getHex() !== 0xffffff
          )
            return // cells and signals keep their colours
          if (!lit.has(a)) {
            const b = a.clone(),
              was = a.onBeforeCompile,
              key = a.customProgramCacheKey(),
              plain = !a.map
            b.onBeforeCompile = (s, gl) => {
              was.call(a, s, gl)
              Object.assign(s.uniforms, STORM)
              s.vertexShader =
                WAVES +
                s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n' + WAVE)
              s.fragmentShader =
                GRADE +
                s.fragmentShader.replace(
                  '#include <fog_fragment>',
                  `vec3 raw_=gl_FragColor.rgb;float amber_=0.;if(stormPower>0.){
              vec3 k=gl_FragColor.rgb;float hi=max(k.r,max(k.g,k.b)),paint=smoothstep(.35,.7,(hi-min(k.r,min(k.g,k.b)))/max(hi,.02))${plain ? '' : '*.6'};
              amber_=${plain ? 'step(k.g,k.r)*step(k.b,k.g)*smoothstep(.55,.75,(hi-k.b)/max(hi,.02))*smoothstep(.25,.45,hi)' : '0.'};
              gl_FragColor.rgb=storm(k,vStorm,paint,amber_);
            }
            #include <fog_fragment>
            ${plain ? 'if(stormPower>0.&&road_>0.)gl_FragColor.rgb=max(gl_FragColor.rgb,edge(raw_,vStorm,vFogDepth)*(1.-amber_));' : ''}`
                )
            }
            b.customProgramCacheKey = () => 'storm' + plain + key
            lit.set(a, b)
          }
          this.was.push([m, a])
          m.material = lit.get(a)
        })
  }
  draw(cam, p) {
    const { state, u, c } = this,
      calm = !!motion?.matches,
      t = state.t,
      on = t >= 0
    this.group.visible = on || this.warm > 0
    if (this.warm > 0) this.warm--
    const power = on ? ease(t / (calm ? 5 : 2.2)) : 0,
      s = on ? p.s - 2 * c.len : 0
    const peak = on && state.surge !== null ? ease((s - 1812) / 75) * (1 - ease((s - 2075) / 70)) : 0
    u.power.value = power
    u.t.value = on ? (calm ? t * 0.25 : t) : 0
    u.peak.value = peak
    u.wake.value = calm ? 0 : power * clamp(p.speed / 40)
    u.at_.value = on ? lerp(-200, s, ease(t / 1.2)) : -200
    u.still.value = calm ? 1 : 0
    u.me.value.set(p.x, p.y, p.z)
    u.charge.value = clamp((p.flux || 0) / 39)
    STORM.stormPower.value = power
    STORM.stormAt.value = u.at_.value
    STORM.stormT.value = u.t.value
    STORM.stormPeak.value = peak
    STORM.stormMe.value.copy(u.me.value)
    this.old.value = 1 - power
    if (this.quiet) this.quiet.visible = power < 1
    this.dim.value.set(lerp(1, 0.3, power), lerp(1, 0.32, power), lerp(1, 0.36, power))
    this.scene.fog.color.copy(this.fog).lerp(this.night, power)
    if (on) for (const l of this.lights) l.a.copy(l.base).lerp(l.lit, power)
  }
  dispose() {
    if (!this.group) return
    this.scene.remove(this.group)
    const mine = []
    this.group.traverse((o) => {
      if (o.geometry) {
        o.geometry.dispose()
        mine.push(o.material)
      }
    })
    if (this.quiet) this.quiet.visible = true
    for (const [m, a] of this.was) {
      mine.push(m.material)
      m.material = a
    }
    if (KEEP.programs) for (const a of new Set(mine)) a.dispose()
    else KEEP.programs = mine // the first set keeps its programs for the next race
    for (const l of this.lights) l.a.copy(l.base)
    KEEP.map.dispose()
    KEEP.rays.dispose()
    this.scene.fog.color.copy(this.fog)
    STORM.stormPower.value = STORM.stormPeak.value = 0
    this.dim.value.set(1, 1, 1)
    this.group = null
    this.was = this.lights = []
  }
}
