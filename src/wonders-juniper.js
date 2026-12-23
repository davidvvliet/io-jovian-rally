// Juniper Heights, the picture. Same interface as wonder() in wonders.js: town(scene,course) -> tick, tick.grid(race), tick.lens(scene) ...
// Everything in the game stays on the flat plan (juniper.js). `lens` adds a few lines to every vertex shader that roll the plan up
// into a cylinder around the camera, so karts, dust, skid marks, shadows and pickups need to know nothing about it. Light, shadows and
// lamps are looked up with the flat position. scene.userData.hour sets the time of day by hand: 0 afternoon, .5 sundown, 1 night.
import * as T from 'three'
import { vec } from './moonkit.js'
import { raceLine } from './surface.js'
import { R, TURN, END, LAND, shore, near } from './juniper.js'
import { light, matter, PLACE, HEAD, WORLD } from './juniper-light.js'
import { planning, dice, CREEK } from './juniper-plan.js'
import { bake, townMap, land, street, floors, creek } from './juniper-ground.js'
import { pictures } from './juniper-paint.js'
import { hull, bridges, glassRoad, crossingLamps } from './juniper-steel.js'
import { hillside, titled } from './juniper-hill.js'
import { wetness, nearest, shower, spray } from './juniper-rain.js'
import { posts } from './juniper-marks.js'
import { mirrors } from './juniper-glass.js'
import { clouds, shafts } from './juniper-air.js'
import { solidLetters, suburbSlices, suburbTextures, suburbMaterial, SunMap, Crowd } from './suburb.js'
const { sin, cos, abs, max, min, hypot, round, ceil, sqrt, PI } = Math,
  TAU = PI * 2,
  lerp = (a, b, k) => a + (b - a) * k,
  f = (x, n = 4) => x.toFixed(n)
// Where Jupiter stands when the grid lines up: how far round from straight down at the start line, how far off the axis, and its half
// width. The station turns once in two laps: Jupiter lies under the glass road on the first lap and again in the dark of the last.
const JOVE = [186, 55, 48].map((a) => (a * PI) / 180),
  SPIN = TAU / 109

// ---- The bend, for everything the game itself brings along
const FLAT = `
varying vec3 vFlat,vSeen;
vec3 rolled(vec3 d){float a=d.x/${f(R)},r=${f(R)}-d.y-cameraPosition.y;return vec3(r*sin(a),${f(R)}-r*cos(a)-cameraPosition.y,d.z);}
vec3 rollView(vec3 v){vec3 d=transpose(mat3(viewMatrix))*v;vFlat=d+cameraPosition;d=rolled(d);vSeen=d;return mat3(viewMatrix)*d;}
`
const PROJECT = /gl_Position\s*=[^;]*projectionMatrix\s*\*\s*(mvPosition|mv|v)\b[^;]*;/
const DRESS = `
varying vec3 vFlat,vSeen;
${PLACE}
vec3 inTown(vec3 c,float add,float own){
  vec3 l=pow(max(c,0.),vec3(2.2));
  if(add<.5){
    float n=Night(vFlat.x),s=townSun(vFlat+vec3(0.,.35,0.));
    vec3 day=mix(vec3(.40,.45,.55),vec3(1.),s)*mix(vec3(1.),vec3(.92,.62,.42),uDusk.z),dark=min(vec3(.135,.165,.235)+Lamps(vFlat)*1.7+Jove(vFlat,vec3(0.,1.,0.))*1.1+Beams(vFlat,vec3(0.,.3,0.))*.6,vec3(1.15));
    l*=mix(mix(day,dark,smoothstep(0.,.75,n)),vec3(1.),own);
  }
  return pow(Air(l,vSeen,add),vec3(.4545));
}
`
function lens(scene, u) {
  const twins = new Map()
  const edit = (s, o, m) => {
    let v = s.vertexShader.replace('#include <project_vertex>', T.ShaderChunk.project_vertex),
      hit = false
    if (/vec4 mvPosition = modelViewMatrix\[ 3 \];/.test(v)) {
      hit = true
      v = v.replace(
        'vec4 mvPosition = modelViewMatrix[ 3 ];',
        'vec4 mvPosition = modelViewMatrix[ 3 ];mvPosition.xyz=rollView(mvPosition.xyz);'
      )
    } // sprites: the middle, then the corners
    else
      v = v.replace(PROJECT, (g, p) => {
        hit = true
        return `${p}.xyz=rollView(${p}.xyz);\n${g}`
      })
    if (!hit) return
    // The kart's own shadow is worked out on a plane under it. That plane is rolled with it.
    v = v
      .replace(
        'vec3 N=mat3(viewMatrix)*up;',
        `float turnA=(at.x-cameraPosition.x)/${f(R)};vec3 N=mat3(viewMatrix)*vec3(up.x*cos(turnA)-up.y*sin(turnA),up.x*sin(turnA)+up.y*cos(turnA),up.z);`
      )
      .replace('(viewMatrix*vec4(at,1.)).xyz', '(mat3(viewMatrix)*rolled(at-cameraPosition))')
    s.vertexShader = FLAT + v
    if (s.fragmentShader.includes('float a=dark*fade;')) {
      s.uniforms.uDusk = u.uDusk
      s.fragmentShader =
        (o.userData.raw ? 'uniform vec4 uDusk;' : '') +
        s.fragmentShader.replace('float a=dark*fade;', 'float a=dark*fade*(1.-.75*uDusk.w);')
    } // no sun, no hard shadow
    if (o.userData.raw) return
    Object.assign(s.uniforms, u)
    const add = m.blending === T.AdditiveBlending,
      call = `gl_FragColor.rgb=inTown(gl_FragColor.rgb,${add ? '1.' : '0.'},${o.userData.own ? '1.' : '0.'});`
    s.fragmentShader =
      DRESS +
      (s.fragmentShader.includes('#include <fog_fragment>')
        ? s.fragmentShader.replace('#include <fog_fragment>', call)
        : s.fragmentShader.replace(/}\s*$/, call + '}'))
  }
  scene.traverse((o) => {
    const m = o.material
    if (!m || o.userData.seen) return
    o.userData.seen = true
    if (o.userData.far) return
    o.frustumCulled = false
    const kind = (o.userData.raw ? 1 : 0) + (o.userData.own ? 2 : 0),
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
      n.customProgramCacheKey = () => 'town' + kind + (m.blending === T.AdditiveBlending) + base
      twins.set(key, n)
    }
    o.material = twins.get(key)
  })
}

// ---- Space, seen through the windows, with the haze of the town before it. A full screen behind everything: the ray is turned from the
// driver's own upright into the frame of the station, and from there into the frame of the stars.
const BELTS = [
  [-1, 0x766554],
  [-0.92, 0x8d7a61],
  [-0.86, 0xa99778],
  [-0.83, 0x887665],
  [-0.72, 0xab946e],
  [-0.7, 0xdbc79c],
  [-0.66, 0xbeab8a],
  [-0.58, 0x947454],
  [-0.53, 0x806454],
  [-0.51, 0xc29265],
  [-0.46, 0xe7d5ad],
  [-0.375, 0xf3e5c9],
  [-0.34, 0xe4c498],
  [-0.31, 0x995737],
  [-0.24, 0xa0603a],
  [-0.21, 0xd8925f],
  [-0.17, 0xe5c494],
  [-0.14, 0xffefcd],
  [-0.03, 0xe5c99d],
  [0.003, 0xf9e6bf],
  [0.066, 0xf2d6ac],
  [0.115, 0xd9ac79],
  [0.15, 0xbb7753],
  [0.17, 0x9a5739],
  [0.26, 0xb7734f],
  [0.29, 0xaa7050],
  [0.36, 0xdcb580],
  [0.385, 0xf8e2b9],
  [0.43, 0xf1e2c9],
  [0.46, 0xc2a279],
  [0.525, 0xe0cca8],
  [0.54, 0xb69970],
  [0.65, 0xab8663],
  [0.69, 0x907255],
  [0.76, 0xb69b7e],
  [0.81, 0x9a856f],
  [0.84, 0x776656],
  [0.95, 0x695a50],
  [1.1, 0x605449],
]
let globe
function planet(run) {
  // longitude and latitude of the whole planet, painted once by the graphics card
  if (globe) return globe
  const strip = new Uint8Array(1024 * 4)
  for (let i = 0, k = 0; i < 1024; i++) {
    const y = i / 512 - 1
    while (k < BELTS.length - 2 && y >= BELTS[k + 1][0]) k++
    let t = (y - BELTS[k][0]) / (BELTS[k + 1][0] - BELTS[k][0])
    t = t * t * (3 - 2 * t)
    ;[16, 8, 0].forEach(
      (s, q) => (strip[i * 4 + q] = lerp((BELTS[k][1] >> s) & 255, (BELTS[k + 1][1] >> s) & 255, t))
    )
    strip[i * 4 + 3] = 255
  }
  const map = new T.DataTexture(strip, 1024, 1)
  map.minFilter = map.magFilter = T.LinearFilter
  map.needsUpdate = true
  const t = new T.WebGLRenderTarget(4096, 2048, {
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
    wrapS: T.RepeatWrapping,
    anisotropy: 8,
  })
  run(
    t,
    `uniform sampler2D belt;
  float n2(vec2 p,float x){return F(p,x)*2.-1.;}
  void main(){
    float lon=u.x*64.,lat=u.y*2.-1.;                      // 64 cells round: every octave closes on itself
    float jet=sin(lat*23.)*.5;vec2 w=vec2(n2(vec2(lon*.5,lat*9.),32.),n2(vec2(lon,lat*16.)+7.,64.));
    float eddy=n2(vec2(lon*2.+w.x*2.2+jet*3.,lat*34.+w.y*2.4),128.),curl=n2(vec2(lon*4.+eddy*3.+w.x*4.,lat*70.+eddy*2.),256.);
    vec2 d=vec2((fract(u.x-.30+.5)-.5)*6.2832/.17,(lat-.318)/.085);float spot=length(d),turn=spot+.06*eddy;
    float line=lat+.016*w.x+.013*eddy+.006*curl-.085*d.y*pow(clamp((2.3-spot)*.8,0.,1.),2.);
    vec3 c=texture2D(belt,vec2(line*.5+.5,.5)).rgb;
    float streak=n2(vec2(lon*1.5+w.y*3.,line*150.),96.)*.16+n2(vec2(lon*4.+eddy*2.,line*330.),256.)*.11;
    float festoon=smoothstep(.35,.75,n2(vec2(lon+lat*60.,lat*14.),64.))*exp(-pow((lat-.05)/.05,2.));c=mix(c,vec3(.50,.52,.58),festoon*.35);
    c*=1.+streak+.10*curl;
    float a=atan(d.y,d.x)+turn*13.;vec3 storm=mix(vec3(.72,.30,.15),vec3(.80,.46,.28),.5+.5*sin(a+eddy*3.));storm=mix(storm,vec3(.96,.88,.72),smoothstep(.86,1.05,turn));storm=mix(storm,vec3(.70,.52,.38),smoothstep(1.12,1.35,turn));
    c=mix(c,storm*(1.+streak*.7),smoothstep(1.5,1.12,turn));
    for(int i=0;i<9;i++){float q=float(i);vec2 o=vec2((fract(u.x-q*.111-.03*sin(q*7.)+.5)-.5)*6.2832/.05,(lat-.545)/.024);float r=length(o)+.12*eddy;c=mix(c,vec3(.95,.91,.82)*(1.+.12*sin(atan(o.y,o.x)+r*9.)),smoothstep(1.1,.7,r)*.8);}
    gl_FragColor=vec4(clamp(c,0.,1.),1.);
  }`,
    { belt: { value: map } }
  )
  map.dispose()
  globe = t.texture
  return globe
}
function space(u, sky) {
  const m = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      name: 'space',
      depthWrite: false,
      uniforms: { ...u, ...sky },
      vertexShader: `varying vec3 vRay;void main(){vRay=transpose(mat3(viewMatrix))*vec3((position.x+projectionMatrix[2][0])/projectionMatrix[0][0],(position.y+projectionMatrix[2][1])/projectionMatrix[1][1],-1.);gl_Position=vec4(position.xy,.99999,1.);}`,
      fragmentShader: `${HEAD}uniform sampler2D stars,globe;uniform vec3 jove,axis,starSun;uniform float wide,uTurn,spinning;varying vec3 vRay;
      void main(){
        vec3 v=normalize(vRay);float a=cameraPosition.x/${f(R)},ca=cos(a),sa=sin(a),b=uTurn,cb=cos(b),sb=sin(b);
        vec3 r=vec3(ca*v.x-sa*v.y,sa*v.x+ca*v.y,v.z);r=vec3(cb*r.x-sb*r.y,sb*r.x+cb*r.y,r.z);
        // The glass stands where the ray meets the hull or the round window: so much air lies before it
        float oy=cameraPosition.y-${f(R)},A=max(dot(v.xy,v.xy),1e-5),B=oy*v.y,k=(-B+sqrt(max(B*B-A*(oy*oy-${f(R * R)}),0.)))/A;if(v.z<0.)k=min(k,(${f(-END)}-cameraPosition.z)/v.z);
        vec3 w3=abs(r);vec2 on=w3.x>w3.y&&w3.x>w3.z?r.yz/w3.x+vec2(0.,step(0.,r.x)*3.1):w3.y>w3.z?r.zx/w3.y+vec2(5.,step(0.,r.y)*2.7):r.xy/w3.z+vec2(9.,step(0.,r.z)*3.7);on*=vec2(.125,.62);on.y=1.-abs(mod(on.y,2.)-1.);float fine=max(length(dFdx(r)),length(dFdy(r)));   // the map repeats sideways only: up and down it is folded
        vec3 s=textureGrad(stars,on,vec2(fine*.125,0.),vec2(0.,fine*.62)).rgb;
        float n=uDusk.w;vec3 c=(s.r*vec3(.32,.35,.45)*.30+vec3(.9,.94,1.)*s.g+vec3(1.,.86,.7)*s.b);c=c*c*mix(1.5,2.6,n);
        // Jupiter as a ball: from so near one sees only the cap that faces us
        float D=1./wide,h=dot(r,jove),q=h*h-1.+wide*wide;
        if(h>0.&&q>-.012){
          float away=sqrt(max(1.-h*h,0.))/wide;
          if(q>0.){float t=(h-sqrt(q))*D;vec3 p=r*t-jove*D,e=normalize(cross(axis,jove)),g=cross(e,axis);
            float lat=dot(p,axis),lon=atan(dot(p,e),dot(p,g));vec2 at=vec2(lon*.1591549+.30+spinning,lat*.5+.5);
            vec3 t2=textureGrad(globe,at,vec2(dFdx(lat),0.)*.3,vec2(0.,dFdy(lat))*.5).rgb;t2*=t2;
            float mu=max(dot(p,starSun),0.),rim=max(dot(p,-r),0.),day=smoothstep(-.04,.30,dot(p,starSun));
            t2=mix(vec3(dot(t2,vec3(.3,.6,.1))),t2,1.35);c=max(t2,0.)*(.10+1.9*pow(mu,.72))*day*mix(.55,1.,pow(rim,.45))+vec3(.0016,.002,.004);
          }
          c+=vec3(1.,.78,.52)*exp(-abs(away-1.)*150.)*.10*smoothstep(-.2,.6,dot(normalize(r-jove*h),starSun));
        }
        // Old panes: a breath of green, the sky of the town in them where one looks along the glass
        c=c*vec3(.94,.98,.96);
        c=mix(c,Air(c,v*k,0.),mix(.34,1.,n));
        gl_FragColor=vec4(townTone(c),1.);}`,
    })
  )
  m.frustumCulled = false
  m.renderOrder = 6
  m.userData.far = true
  m.name = 'space' // last of the solid things: only where nothing stands before it
  return m
}

// Lamps, porches and windows on the ground: every light of the models as a soft pool, one metre a dot. Added up as light, then packed
function* pools(bulbs) {
  const w = round(TURN),
    h = 2 * END,
    sum = new Float32Array(w * h * 3),
    out = new Uint8Array(w * h * 4)
  let turn_ = 0
  for (const b of bulbs) {
    if (++turn_ % 90 === 0) yield
    const H = max(b.h, 2.2) * 0.8,
      rad = ceil(min(24, H * 2.7 + 2)),
      x0 = ((b.x % TURN) + TURN) % TURN,
      z0 = b.z + END,
      k = min(1, 0.3 + b.size * 0.25) * b.power,
      lit = b.lin.map((v) => v * k)
    for (let z = max(0, ceil(z0 - rad)); z <= min(h - 1, z0 + rad); z++)
      for (let x = ceil(x0 - rad); x <= x0 + rad; x++) {
        const q = hypot(x - x0, z - z0)
        if (q >= rad) continue
        const v = ((H * H) / (H * H + q * q)) ** 1.7 * (1 - (q / rad) ** 2),
          i = ((((x % w) + w) % w) + z * w) * 3
        sum[i] += lit[0] * v
        sum[i + 1] += lit[1] * v
        sum[i + 2] += lit[2] * v
      }
  }
  yield
  for (let i = 0; i < w * h; i++) {
    if (i % 131072 === 131071) yield
    for (let c = 0; c < 3; c++) {
      const v = sum[i * 3 + c]
      out[i * 4 + c] = 255 * sqrt(v / (1 + v * 0.55) / 1.8)
    }
    out[i * 4 + 3] = 255
  }
  const t = new T.DataTexture(out, w, h)
  t.wrapS = T.RepeatWrapping
  t.minFilter = t.magFilter = T.LinearFilter
  t.needsUpdate = true
  return t
}
// The same lights as points: near by a glow round the bulb, across the ring a field of stars
function sparks(bulbs, u) {
  const g = new T.BufferGeometry(),
    set = (k, a, n) => g.setAttribute(k, new T.Float32BufferAttribute(a, n))
  set(
    'position',
    bulbs.flatMap((b) => [b.x, b.y, b.z]),
    3
  )
  set(
    'tone',
    bulbs.flatMap((b) => b.c.map((v) => (v / 255) ** 2.2)),
    3
  )
  set(
    'size',
    bulbs.flatMap((b) => [b.size, b.on]),
    2
  )
  const m = new T.Points(
    g,
    new T.ShaderMaterial({
      name: 'sparks',
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: u,
      vertexShader: `attribute vec3 tone;attribute vec2 size;uniform float uTall;varying vec3 c;${HEAD}
      void main(){vec3 p=position;float n=step(size.y,Night(p.x)-.0001);mat3 q;townRoll(p,q);vec4 mvPosition=viewMatrix*vec4(p,1.);float d=length(mvPosition.xyz);mvPosition.xyz*=1.-.4/max(d,1.);gl_Position=projectionMatrix*mvPosition;
        float px=size.x*uTall*1.055*projectionMatrix[1][1]/max(gl_Position.w,.1),least=uTall*.0044,soft=clamp(px/least,0.,1.);gl_PointSize=clamp(px,least,uTall*.264);c=tone*n*mix(1.,Clear(d),.6)*mix(1.5*soft+.25,.42,smoothstep(3.,40.,px));if(n<.5)gl_Position=vec4(2.,2.,2.,1.);}`,
      fragmentShader:
        'varying vec3 c;void main(){float r=length(gl_PointCoord*2.-1.),a=max(0.,1.-r);gl_FragColor=vec4(pow(c*(a*a*a+.6*exp(-r*r*40.)),vec3(.4545)),1.);}',
    })
  )
  m.frustumCulled = false
  m.userData.far = true
  m.name = 'sparks'
  m.renderOrder = 3
  return m
}

// Everything is built in bites, so that the menu runs on while a town goes up. tick.build(ms) works that long and answers true until
// it is done; whoever needs the town at once (a race, a picture) gets the rest in one go.
export function town(scene, c) {
  let ms = 0,
    put = '',
    beams,
    bulbs,
    copies,
    casts,
    glass,
    rain,
    mist,
    pick,
    pics,
    card = null
  const L = light()
  scene.fog.near = 9000
  scene.fog.far = 9900 // the haze is ours
  const cast = new SunMap({
    x0: 0,
    z0: -END - 10,
    w: TURN,
    d: 2 * END + 20,
    wide: 4096,
    deep: 2048,
    wrap: true,
  })
  const u = {
    ...L.u,
    ...wetness(),
    uTall: { value: 720 },
    ...cast.uniforms,
    uGrain: { value: null },
    uTar: { value: null },
    uWalk: { value: null },
    uLawn: { value: null },
    uMap: { value: null },
    uGlow: { value: null },
  }
  const own = {}
  for (const k of [
    'uDusk',
    'uAir',
    'uSunset',
    'uJove',
    'uJoveTone',
    'uGlow',
    'uThick',
    'uBeam',
    'uAim',
    'uFlash',
    'uLit',
    'uGaze',
    'uBeams',
    ...Object.keys(cast.uniforms),
  ])
    own[k] = u[k]
  const sky = {
    stars: { value: null },
    globe: { value: null },
    jove: vec([sin(JOVE[0]) * sin(JOVE[1]), -cos(JOVE[0]) * sin(JOVE[1]), -cos(JOVE[1])]),
    axis: vec([0.16, 0.42, -0.893]),
    starSun: vec([0, 1, 0]),
    wide: { value: sin(JOVE[2]) },
    uTurn: { value: 0 },
    spinning: { value: 0 },
  }
  sky.axis.value.normalize()
  {
    const j = sky.jove.value
    sky.starSun.value.set(-j.x * 0.62 + 0.55, -j.y * 0.62 + 0.25, -j.z * 0.62 + 0.35).normalize()
  } // so that the side we see is mostly lit
  const mesh = (m, order = 4) => {
    m.frustumCulled = false
    m.userData.far = true
    m.renderOrder ||= order
    scene.add(m)
    return m
  } // near things first, so the dear pixels are drawn once
  const paint = (gl) => {
    if (u.uGrain.value) return
    const b = bake(gl)
    u.uGrain.value = b.grain
    sky.globe.value = planet(b.run)
  }
  function* raise() {
    yield // the frame of the click has enough to do
    const kit = { ...(yield* suburbSlices()) }
    kit.title = solidLetters('JUNIPER HEIGHTS', { high: 11, deep: 0.9 })
    yield
    pics = yield* suburbTextures()
    const P = yield* planning(c, kit)
    yield
    u.uMap.value = townMap(P)
    yield
    {
      const p = yield* pictures()
      for (const k in p) u[k].value = p[k]
    }
    scene.add(space(u, sky))
    mesh(land(P, u)).name = 'land'
    yield
    mesh(yield* street(c, P, u, raceLine), 3).name = 'street'
    yield
    mesh(floors(P, u))
    mesh(creek(CREEK, c, u))
    yield
    for (const part of [() => hull(c, u), () => bridges(c, u), () => hillside(u, titled(kit.title))]) {
      part().forEach((m) => mesh(m))
      yield
    }
    mesh(glassRoad(c, u, raceLine)).renderOrder = 1
    beams = shafts(u)
    scene.add(clouds(u), beams)
    const material = suburbMaterial(pics, { ...u, wet: u.uWet }, WORLD)
    copies = []
    bulbs = crossingLamps(c)
    let n0 = 0
    for (const n in P.put) {
      if (++n0 % 6 === 0) yield
      const model = kit[n],
        list = P.put[n]
      copies.push(new Crowd(scene, n, model, list, material, R))
      for (const t of list)
        for (const [x, y, z, r, g, b, size, hour] of model.lamps ?? []) {
          const co = cos(t.a),
            si = sin(t.a),
            S = t.size
          bulbs.push({
            x: t.x + (co * x - si * z) * S,
            y: t.y + y * S,
            z: t.z + (si * x + co * z) * S,
            h: y * S,
            c: [r, g, b],
            size: size * S,
            on: (hour / 255) * 0.94 + (t.seed - 0.5) * 0.1,
            dim: n === 'driveinscreen' && z > 0,
          })
        }
    }
    for (const b of bulbs) {
      b.lin = b.c.map((v) => (v / 255) ** 2.2)
      b.power ??= 1
    }
    yield
    u.uGlow.value = yield* pools(bulbs)
    mesh(sparks(bulbs, u))
    posts(c, u).forEach((m) => mesh(m))
    yield
    rain = shower(u)
    mist = spray(u)
    pick = nearest(u, bulbs)
    scene.add(rain, mist)
    glass = mirrors(scene, c)
    casts = copies
      .filter((k) => !/^(flowers|kite|wires|banner|rainsign|birdbath)$/.test(k.name))
      .map((k) => k.cast((t) => t.z <= END + 4))
      .filter(Boolean)
    put = Object.entries(P.put)
      .map(([k, v]) => k + ' ' + v.length)
      .join(' ')
    tick.info = { ms: Math.round(ms), put }
    // With the graphics card at hand (the menu) the first picture finds its pictures and shadows ready
    if (card) {
      yield
      paint(card)
      yield
      for (const k in pics) {
        card.initTexture(pics[k])
        yield
      }
      for (const k of ['uMap', 'uTar', 'uWalk', 'uLawn', 'uGlow']) card.initTexture(u[k].value)
      yield
      cast.follow(card, casts, u.sun.value, pics.skin)
    }
  }
  const work = raise()
  let up = false
  const ahead = new T.Vector3(),
    wasCam = new T.Vector3(),
    wasKart = Array.from({ length: 6 }, () => new T.Vector3()),
    speed = new Float32Array(6)
  let clock = 0
  const far6 = new Float64Array(6),
    fwd = new T.Vector3()
  let race = null,
    fresh = true,
    zero = 0,
    seen = 0,
    last = -1,
    age = 0
  const finish = () => {
    if (!up) tick.build(1e9)
  }
  const tick = (t) => {
    finish()
    if (fresh) {
      fresh = false
      zero = t
      last = -1
    }
    if (scene.children.length !== seen) {
      seen = scene.children.length
      lens(scene, own)
    }
    age = t - zero
    u.uTime.value = age
    // The sun goes down from the moment the last lap began, whoever looks and however late: a replay or a film has the same evening
    const laps = c.data.laps ?? 3
    done = race?.times
    if (!race || race.player.lap < laps) last = -1
    else if (done.length < laps - 1) {
      if (last < 0) last = race.time
    } else {
      last = 0
      for (let i = 0; i < laps - 1; i++) last += done[i]
    }
    const h = scene.userData.hour ?? (last >= 0 ? min(1, max(0, (race.time - last) / 34)) : 0)
    if (h !== L.hour) L.set(h)
    u.uWet.value = scene.userData.dry ? 0 : L.wet
    u.uRain.value = L.rain
    u.uPane.value
      .set(0.66, 0.49, 0.26)
      .multiplyScalar(1 - L.dark)
      .add(u.uJoveTone.value)
    const j = JOVE[0] - age * SPIN
    u.uJove.value.set(sin(j) * sin(JOVE[1]), -cos(j) * sin(JOVE[1]), -cos(JOVE[1]))
    u.uDusk.value.w = L.dark
    u.uDusk.value.z = min(1, L.hour * 2) * (1 - L.dark)
  }
  tick.set = 'town'
  tick.lens = (s) => lens(s, own)
  tick.build = (limit, gl) => {
    card = gl ?? card
    const t0 = performance.now()
    while (!up) {
      if (work.next().done) {
        up = true
        tick.build = null
      }
      if (performance.now() - t0 > limit) break
    }
    ms += performance.now() - t0
    if (up) tick.info.ms = Math.round(ms)
    return !up
  }
  tick.grid = (r) => {
    if (r) finish()
    race = r
    fresh = true
    seen = 0
    if (r) tick.busy = null
  }
  tick.before = (view) => {
    finish()
    const { gl, cam } = view
    u.uTall.value = gl.domElement.height
    paint(gl)
    cast.follow(gl, casts, u.sun.value, pics.skin)
    sky.stars.value = view.sky.dome.material.uniforms.stars.value
    sky.uTurn.value = age * SPIN
    // Headlamps, and a light from outside: scene.userData.flash={x,y,z,r,g,b}
    if (L.dark > 0 || L.hour > 0.5)
      for (let i = 0; i < 6; i++) {
        const k = view.cars[i],
          b = u.uBeam.value[i]
        b.w = 0
        if (!k?.root.visible) continue
        fwd.set(0, -0.1, -1).applyQuaternion(k.root.quaternion).normalize()
        const q = k.root.position
        b.set(q.x + fwd.x * 1.6, q.y + 0.75, q.z + fwd.z * 1.6, i ? 3 : 4.4)
        u.uAim.value[i].set(fwd.x, fwd.y, fwd.z, 0)
      }
    {
      let n = 0,
        near = 0,
        next = 0
      const B = u.uBeam.value,
        A = u.uAim.value,
        q = cam.position
      for (let i = 0; i < 6; i++) far6[i] = B[i].w > 0 ? (i ? hypot(B[i].x - q.x, B[i].z - q.z) : 0) : 1e9
      for (; n < 4; n++) {
        let k = 0
        for (let i = 1; i < 6; i++) if (far6[i] < far6[k]) k = i
        if (far6[k] > 130) break
        near = far6[k]
        far6[k] = 1e9
        const l = hypot(A[k].x, A[k].z) || 1
        u.uLit.value[n].copy(B[k])
        u.uGaze.value[n].set(A[k].x / l, A[k].z / l)
      }
      if (n === 4) {
        next = min(...far6)
        u.uLit.value[3].w *= min(1, max(0, (next - near) / 8))
      } // the last one fades before another takes its place
      u.uBeams.value = L.dark > 0 ? n : 0
    }
    {
      const l = scene.userData.flash,
        [a, b] = u.uFlash.value
      b.w = l ? 1 : 0
      if (l) {
        a.set(l.x, l.y, l.z, 0)
        b.set(l.r, l.g, l.b, 1)
      }
    }
    // The wet road wants to know what shines: the lamps round about, the jets, who throws up how much water
    cam.getWorldDirection(fwd)
    ahead.set(fwd.x, 0, fwd.z).normalize()
    u.uAhead.value.copy(ahead)
    const dt = min(0.1, max(0.001, age - clock))
    clock = age
    rain.visible = L.rain > 0
    mist.visible = L.wet > 0
    beams.visible = L.dark < 0.99 // no sun, no shafts of it
    if (L.wet > 0) {
      u.uRush.value.copy(cam.position).sub(wasCam).divideScalar(dt)
      if (u.uRush.value.length() > 150) u.uRush.value.set(0, 0, 0)
      for (let i = 0; i < 6; i++) {
        const k = view.cars[i],
          tail = u.uTail.value[i],
          way = u.uWay.value[i],
          on = !!k?.root.visible
        tail.w = 0
        if (!on) {
          tail.y = -999
          way.w = 0
          u.uFire.value[i].set(0, 0, 0)
          continue
        }
        const q = k.root.position,
          v = hypot(q.x - wasKart[i].x, q.z - wasKart[i].z) / dt
        if (v < 150) speed[i] += (v - speed[i]) * 0.2
        wasKart[i].copy(q)
        fwd.set(0, 0, -1).applyQuaternion(k.root.quaternion)
        const l = hypot(fwd.x, fwd.z) || 1
        way.set(fwd.x / l, 0, fwd.z / l, q.y - k.shade.position.y > 0.7 ? 0 : speed[i])
        tail.set(q.x - fwd.x * 2.5, q.y + 0.8, q.z - fwd.z * 2.5, 1)
        const b = k.uniforms?.burn?.value
        if (b) u.uFire.value[i].set(b.x, b.y, b.z).multiplyScalar(1.4)
        u.uFire.value[i].x += 0.35
      }
      pick(cam.position, ahead, L.u.uDusk.value.x)
    }
    wasCam.copy(cam.position)
    glass.draw(view.cars, race)
    cam.updateMatrixWorld()
    const e = cam.matrixWorldInverse.elements,
      p = cam.projectionMatrix.elements,
      ty = 1 / p[5],
      tx = (1 + abs(p[8])) / p[0]
    for (const k of copies) k.pick(cam.position, e, tx, ty)
  }
  tick.before.dispose = () => {}
  tick.dispose = () => {
    glass?.dispose()
    cast.dispose()
    u.uMap.value?.dispose()
    u.uGlow.value?.dispose()
  }
  return tick
}
