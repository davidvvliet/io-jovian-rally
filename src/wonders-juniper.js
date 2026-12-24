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
import { domes } from './juniper-dome.js'
import { film } from './juniper-film.js'
import { barrier } from './juniper-barrier.js'
import { creek } from './juniper-water.js'
import { bake, townMap, land, street, floors, PIECES } from './juniper-ground.js'
import { pictures } from './juniper-paint.js'
import { hull, bridges, glassRoad, crossingLamps } from './juniper-steel.js'
import { hillside, titled } from './juniper-hill.js'
import { wetness, roofs, nearest, shower, spray, motes } from './juniper-rain.js'
import { wading } from './juniper-roofs.js'
import { day } from './juniper-day.js'
import { posts } from './juniper-marks.js'
import { mirrors } from './juniper-glass.js'
import { clouds, shafts } from './juniper-air.js'
import './tomorrow.js'
import { railway } from './juniper-rail.js'
import { life } from './juniper-life.js'
import { lanes } from './juniper-ways.js'
import './juniper-floor.js'
import { glow as doorglow, iris, DOOR } from './juniper-door.js'
import { outside } from './juniper-outside.js'
import { cut, see } from './juniper-cut.js'
import { giant, GAZE, TOWARDS, SUN } from './juniper-jove.js'
import { solidLetters, suburbSlices, suburbTextures, suburbMaterial, SunMap, Crowd } from './suburb.js'
const { sin, cos, abs, max, min, hypot, round, ceil, sqrt, PI } = Math,
  TAU = PI * 2,
  lerp = (a, b, k) => a + (b - a) * k,
  f = (x, n = 4) => x.toFixed(n)
// Where Jupiter stands when the grid lines up: how far round from straight down at the start line, how far off the axis, and its half
// width. One turn in 27.25 s: at 180 m from the
// axis that presses as hard as the karts feel it (2.6 x 3.5 m/s2, within 5 %), and the fountains lean by the same number. About two turns a lap
const JOVE = [140, 48, 50.5].map((a) => (a * PI) / 180),
  SPIN = TAU / 27.25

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
    vec3 day=mix(vec3(.40,.45,.55),vec3(1.),s)*mix(vec3(1.),vec3(.92,.62,.42),uDusk.z),dark=day,lamp=n>0.||uDusk.y>0.?Lamps(vFlat):vec3(0.),beam=uBeams>0?Beams(vFlat,vec3(0.,.3,0.)):vec3(0.);
    if(n>0.)dark=min(vec3(.135,.165,.235)+lamp*1.7+Jove(vFlat,vec3(0.,1.,0.))*1.1+beam*.6,vec3(1.15));
    if(uDusk.y>0.)day=mix(day,vec3(.27,.32,.40)+lamp*1.1+beam*.4,uDusk.y);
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
        s.fragmentShader.replace('float a=dark*fade;', 'float a=dark*fade*(1.-.75*max(uDusk.w,uDusk.y*.9));')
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
function space(u, sky) {
  const m = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      name: 'space',
      depthWrite: false,
      uniforms: { ...u, ...sky },
      vertexShader: `varying vec3 vRay;void main(){vRay=transpose(mat3(viewMatrix))*vec3((position.x+projectionMatrix[2][0])/projectionMatrix[0][0],(position.y+projectionMatrix[2][1])/projectionMatrix[1][1],-1.);gl_Position=vec4(position.xy,.99999,1.);}`,
      fragmentShader: `${HEAD}uniform float uOut;uniform sampler2D stars,uGrain;uniform vec3 jove,starSun;uniform float wide,uTurn;${GAZE}varying vec3 vRay;
      void main(){
        vec3 v=normalize(vRay);float a=cameraPosition.x/${f(R)},ca=cos(a),sa=sin(a),b=uTurn,cb=cos(b),sb=sin(b);
        vec3 r=vec3(ca*v.x-sa*v.y,sa*v.x+ca*v.y,v.z);r=vec3(cb*r.x-sb*r.y,sb*r.x+cb*r.y,r.z);
        // The glass stands where the ray meets the hull or the round window: so much air lies before it
        float oy=cameraPosition.y-${f(R)},A=max(dot(v.xy,v.xy),1e-5),B=oy*v.y,k=(-B+sqrt(max(B*B-A*(oy*oy-${f(R * R)}),0.)))/A;if(v.z<0.)k=min(k,(${f(-END)}-cameraPosition.z)/v.z);
        vec3 w3=abs(r);vec2 on=w3.x>w3.y&&w3.x>w3.z?r.yz/w3.x+vec2(0.,step(0.,r.x)*3.1):w3.y>w3.z?r.zx/w3.y+vec2(5.,step(0.,r.y)*2.7):r.xy/w3.z+vec2(9.,step(0.,r.z)*3.7);on*=vec2(.125,.62);on.y=1.-abs(mod(on.y,2.)-1.);float fine=max(length(dFdx(r)),length(dFdy(r)));   // the map repeats sideways only: up and down it is folded
        vec3 s=textureGrad(stars,on,vec2(fine*.125,0.),vec2(0.,fine*.62)).rgb;
        float n=uDusk.w;vec3 c=(s.r*vec3(.32,.35,.45)*.30+vec3(.9,.94,1.)*s.g+vec3(1.,.86,.7)*s.b);c=c*c*mix(1.5,2.6,max(n,uOut));
        // Jupiter as a ball: from so near one sees only the cap that faces us
        float D=1./wide,h=dot(r,jove),q=h*h-1.+wide*wide;
        if(h>0.&&q>-.012){
          float away=sqrt(max(1.-h*h,0.))/wide;
          if(q>0.){float t=(h-sqrt(q))*D;vec3 p=r*t-jove*D,t2=Jove(p);
            float mu=dot(p,starSun),rim=max(dot(p,-r),0.),day=smoothstep(-.09,.05,mu);
            t2=mix(vec3(dot(t2,vec3(.3,.6,.1))),t2,1.10);c=max(t2,0.)*1.55*pow(clamp((mu+.09)/1.09,0.,1.),.80)*day*mix(.30,1.,pow(rim,.55))+vec3(.0016,.002,.004);
          }
          c+=vec3(1.,.78,.52)*exp(-abs(away-1.)*150.)*.10*smoothstep(-.05,.55,dot(normalize(r-jove*h),starSun));
        }
        // Old panes: a breath of green, the sky of the town in them where one looks along the glass
        c=c*mix(vec3(.94,.98,.96),vec3(1.),uOut);
        float side_=v.z<0.&&(${f(-END)}-cameraPosition.z)/v.z<k+.01?0.:1.-uOut,g_=max(dot(v,castSun),0.);c=c*mix(1.,.45,side_*(1.-n))+side_*(uAir*vec3(.62,.80,.98)*(.50+.34*v.y)+uSunset*(pow(g_,6.)*.55+g_*.10))*(1.-n)*.76;
        if(uOut<1.)c=mix(c,Air(c,v*k,0.),mix(.34,1.,n)*(1.-uOut));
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
      void main(){vec3 p=position;float n=step(size.y,Eve(p.x)-.0001);mat3 q;townRoll(p,q);vec4 mvPosition=viewMatrix*vec4(p,1.);float d=length(mvPosition.xyz);mvPosition.xyz*=1.-.4/max(d,1.);gl_Position=projectionMatrix*mvPosition;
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
    alive,
    beams,
    bulbs,
    copies,
    casts,
    glass,
    rain,
    mist,
    pick,
    pics,
    card = null,
    beyond = null,
    show = null,
    dust = null,
    leaves = null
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
    flow: { value: null },
    marks: { value: null },
    belt: { value: null },
    jove: vec(TOWARDS),
    starSun: vec(SUN),
    wide: { value: sin(JOVE[2]) },
    uTurn: { value: 0 },
  }
  const all = [],
    cuts = []
  const mesh = (m, order = 4) => {
    m.frustumCulled = false
    m.userData.far = true
    m.renderOrder ||= order
    scene.add(m)
    all.push(m)
    return m
  } // near things first, so the dear pixels are drawn once
  const paint = (gl) => {
    if (u.uGrain.value) return
    const b = bake(gl)
    u.uGrain.value = b.grain
    const J = giant(b.run)
    for (const k in J) sky[k].value = J[k]
  }
  function* raise() {
    yield // the frame of the click has enough to do
    const kit = { ...(yield* suburbSlices()) }
    kit.title = solidLetters('JUNIPER HEIGHTS', { high: 11, deep: 0.9, color: 0xa89a78 })
    yield
    pics = yield* suburbTextures()
    const P = yield* planning(c, kit)
    u.uDry.value = roofs(P, kit)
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
    lanes(c, P, u, PIECES).forEach((m) => mesh(m, 3))
    yield
    mesh(creek(CREEK, c, P, u), 5)
    yield
    for (const part of [() => hull(c, u), () => bridges(c, u), () => hillside(u, titled(kit.title))]) {
      part().forEach((m) => mesh(m))
      yield
    }
    mesh(glassRoad(c, u, raceLine)).renderOrder = 1
    mesh(barrier(P, u))
    if (P.rail) mesh(railway(P, u)).name = 'railway'
    beams = shafts(u)
    scene.add(clouds(u), beams, doorglow(u))
    leaves = mesh(iris(u))
    yield
    beyond = outside(c, u)
    beyond?.list.forEach((m) => mesh(m))
    scene.add((dust = motes(u)))
    yield
    const material = suburbMaterial(pics, { ...u, wet: u.uWet }, '#define TOWN_IN\n' + WORLD)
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
    alive = life(P, copies, c, u, R)
    alive.water.forEach((m) => mesh(m, 5))
    {
      const m = domes(P, u)
      if (m) mesh(m, 6)
    }
    show = film(P, u)
    if (show) mesh(show)
    yield
    u.uGlow.value = yield* pools(bulbs)
    mesh(sparks(bulbs, u))
    posts(c, u).forEach((m) => mesh(m))
    yield
    rain = shower(u)
    mist = spray(u)
    pick = nearest(u, bulbs)
    for (const m of all) {
      if (beyond?.list.includes(m) || m === leaves) continue
      const q = cut(m)
      if (q) {
        cuts.push(q)
        yield
      }
    }
    scene.add(rain, mist)
    glass = mirrors(scene, c)
    for (const m of [...all, ...copies.flatMap((k) => k.levels.map((l) => l?.m))])
      if (m && !alive.water.includes(m)) {
        m.updateMatrixWorld(true)
        m.matrixAutoUpdate = false
      }
    casts = copies
      .filter(
        (k) =>
          !/^(flowers|kite|wires|banner|rainsign|birdbath|needletop|railcar|railnose|mower|robodog|waterer|stones|bed)$/.test(
            k.name
          )
      )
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
  const now = day(0)
  let race = null,
    fresh = true,
    zero = 0,
    seen = 0,
    last = -1,
    age = 0
  const finish = () => {
    if (!up) tick.build(1e9)
  }
  const jove = (t) => {
    const j = JOVE[0] - t * SPIN
    u.uJove.value.set(sin(j) * sin(JOVE[1]), -cos(j) * sin(JOVE[1]), -cos(JOVE[1]))
  } // where he stands after t seconds, seen from the turning town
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
    alive.step(age)
    // The race clock says what time it is, for everybody the same: a replay or a film has the same evening. hour alone (ending, stills) means: after the shower
    const o = scene.userData
    day(o.clock ?? race?.time ?? 0, now, race?.laps)
    alive.park(o.clock ?? race?.time ?? 0, race?.cpu?.seed ?? 0)
    beyond?.step(race, age)
    if (o.hour !== undefined) {
      now.hour = o.hour
      now.rain = now.gloom = o.rain ?? 0
      now.wet = o.hour > 0.3 ? 1 : 0
      now.flood = now.wet
      now.flow = now.flood * age
    }
    if (now.hour !== L.hour || now.rain !== L.rain || now.wet !== L.wet || now.gloom !== L.gloom)
      L.set(now.hour, now.rain, now.wet, now.gloom)
    u.uFlood.value = now.flood
    u.uFlow.value = now.flow
    u.uIris.value = beyond ? now.door : 0
    show?.step(now.hour)
    u.uWet.value = scene.userData.dry ? 0 : L.wet
    u.uRain.value = L.rain
    u.uPane.value
      .set(0.66, 0.49, 0.26)
      .multiplyScalar(1 - L.dark)
      .add(u.uJoveTone.value)
    jove(age)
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
  // The menu's pictures of this course, 9.5 s each with a dark half second between them. First the deck outside: over its rail to Jupiter with his red spot, which keeps to the part that the menu leaves free.
  // The town turns once in 27.25 s, so he moves; the lens goes along with him on a path of eight places. Then the court in the big bend by day, under the far end of the town
  const under = c.road.routes?.list.find((r) => r.id === 'hull'),
    here = {},
    SHOT = [
      [170, -1, 2.6, -30, 10],
      [173, -1, 2.6, -22, 9],
      [177, -1.5, 3.2, -19, 6],
      [180, -2, 4.6, -22, -5],
      [182, -2, 5.8, -35, -11],
      [180, -1.8, 5.6, -50, -9],
      [176, -1.5, 4.2, -56, 0],
      [172, -1.2, 2.9, -47, 8],
    ], // metres along, right of the middle, height, degrees to the right, degrees up
    COURT = [
      [941, 10, 8, -66, 5],
      [961, 11, 9.2, -88, 2],
    ],
    PART = 9.5,
    FIRST = 15.4
  let veil = null
  const lay = (cam, p, h, a, e) => {
    const w = p.a + (a * PI) / 180,
      g = (e * PI) / 180
    cam.position.set(p.x, p.y + h, p.z)
    cam.fov = 66
    cam.lookAt(p.x + sin(w) * cos(g), p.y + h + sin(g), p.z - cos(w) * cos(g))
    cam.updateProjectionMatrix()
  }
  const postcard = (cam, t) => {
    // -> how far the town has turned, seconds
    t = (((t + 0.35) % (2 * PART)) + 2 * PART) % (2 * PART)
    const inside = t > PART,
      f = t % PART,
      dark = max(0, 1 - min(f, PART - f) / 0.35)
    if (!veil) {
      veil = new T.Mesh(
        new T.PlaneGeometry(2, 2),
        new T.ShaderMaterial({
          uniforms: { dark: { value: 0 } },
          vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
          fragmentShader: 'uniform float dark;void main(){gl_FragColor=vec4(.002,.004,.010,dark);}',
          transparent: true,
          depthTest: false,
          depthWrite: false,
        })
      )
      veil.name = 'veil'
      veil.frustumCulled = false
      veil.renderOrder = 1e6
      scene.add(veil)
    } else veil.visible = dark > 0
    veil.material.uniforms.dark.value = dark * dark * (3 - 2 * dark)
    if (inside) {
      const [A, B] = COURT,
        x = f / PART,
        [s, q, h, a, e] = A.map((v, n) => v + (B[n] - v) * x)
      lay(cam, c.at(s, q), h, a, e)
    } else {
      const k = ((((f + FIRST + 1) * SPIN) / TAU) % 1) * 8,
        i = Math.floor(k),
        g = k - i,
        [s, q, h, a, e] = SHOT[0].map((_, n) => {
          const [A, B, C, D] = [7, 0, 1, 2].map((d) => SHOT[(i + d) % 8][n])
          return B + (g * (C - A + g * (2 * A - 5 * B + 4 * C - D + g * (3 * (B - C) + D - A)))) / 2
        })
      under.point(s, q, here)
      lay(cam, here, h, a, e)
    }
    return f + FIRST - 5
  }
  tick.before = (view) => {
    finish()
    const { gl, cam } = view
    u.uTall.value = gl.domElement.height
    let turned = age
    if (view.preview && !view.shot && under) {
      turned = postcard(cam, view.panTime)
      jove(turned)
    } else if (veil) veil.visible = false
    paint(gl)
    cast.follow(gl, casts, u.sun.value, pics.skin)
    sky.stars.value = view.sky.dome.material.uniforms.stars.value
    sky.uTurn.value = turned * SPIN
    // Headlamps, and a light from outside: scene.userData.flash={x,y,z,r,g,b}
    if (L.dark > 0 || L.hour > 0.5 || L.gloom > 0)
      for (let i = 0; i < 6; i++) {
        const k = view.cars[i],
          b = u.uBeam.value[i]
        b.w = 0
        if (!k?.root.visible) continue
        fwd.set(0, -0.1, 1).applyQuaternion(k.root.quaternion).normalize()
        const q = k.root.position
        b.set(q.x + fwd.x * 1.6, q.y + 0.75, q.z + fwd.z * 1.6, i ? 3 : 4.4)
        u.uAim.value[i].set(fwd.x, fwd.y, fwd.z, 0)
      }
    {
      let n = 0,
        last = 0,
        next = 0
      const B = u.uBeam.value,
        A = u.uAim.value,
        q = cam.position
      for (let i = 0; i < 6; i++)
        far6[i] = B[i].w > 0 ? (i ? hypot(near(B[i].x - q.x, TURN), B[i].z - q.z) : 0) : 1e9
      for (; n < 4; n++) {
        let k = 0
        for (let i = 1; i < 6; i++) if (far6[i] < far6[k]) k = i
        if (far6[k] > 130) break
        last = far6[k]
        far6[k] = 1e9
        const l = hypot(A[k].x, A[k].z) || 1
        u.uLit.value[n].copy(B[k])
        u.uGaze.value[n].set(A[k].x / l, A[k].z / l)
      }
      if (n === 4) {
        next = min(...far6)
        u.uLit.value[3].w *= min(1, max(0, (next - last) / 8))
      } // the last one fades before another takes its place
      u.uBeams.value = L.dark > 0 || L.gloom > 0 ? n : 0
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
    const out = beyond ? beyond.look(cam) : 0
    u.uOut.value = out
    u.uThick.value = L.thick * (1 - 0.9 * out) // no air out there: razor sharp, black, and dry
    if (dust) dust.visible = out > 0.3
    rain.visible = L.rain > 0 && out < 0.5
    let wade = 0
    if (race)
      for (let i = 0; i < 6; i++) {
        const k = i ? race.cars[i - 1] : race.player,
          w = u.uWay.value[i]
        if (k) w.y += (wading(c, k) - w.y) * min(1, dt * 14)
        if (w.y < 0.01) w.y = 0
        wade += w.y
      }
    mist.visible = (L.wet > 0 || wade > 0) && out < 0.5
    beams.visible = L.dark < 0.99 // no sun, no shafts of it
    if (L.wet > 0 || wade > 0) {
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
        fwd.set(0, 0, 1).applyQuaternion(k.root.quaternion)
        const l = hypot(fwd.x, fwd.z) || 1
        way.set(fwd.x / l, way.y, fwd.z / l, q.y - k.shade.position.y > 0.7 ? 0 : speed[i])
        tail.set(q.x - fwd.x * 2.5, q.y + 0.8, q.z - fwd.z * 2.5, 1)
        const b = k.uniforms?.burn?.value
        if (b) u.uFire.value[i].set(b.x, b.y, b.z).multiplyScalar(1.4)
        u.uFire.value[i].x += 0.35
      }
      if (L.wet > 0) pick(cam.position, ahead, L.u.uDusk.value.x, L.u.uDusk.value.y)
    }
    wasCam.copy(cam.position)
    glass.draw(view.cars, race)
    cam.updateMatrixWorld()
    const e = cam.matrixWorldInverse.elements,
      p = cam.projectionMatrix.elements,
      ty = 1 / p[5],
      tx = (1 + abs(p[8])) / p[0]
    for (const k of copies) k.pick(cam.position, e, tx, ty)
    for (const q of cuts) see(q, cam.position, e, tx, ty)
    beyond?.see(cam, out, e, tx, ty)
    {
      const a = (DOOR.x - cam.position.x) / R,
        r = R - DOOR.y,
        d = -(e[2] * (cam.position.x + r * Math.sin(a)) + e[6] * (R - r * Math.cos(a)) + e[10] * -END + e[14])
      leaves.visible = d > -DOOR.r
    } // the great door, unless it is behind us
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
