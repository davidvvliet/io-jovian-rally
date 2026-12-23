// The light of Io's last lap: a night lit by an eruption. blast.js makes the eruption, this file only lights the world with it.
// The ash takes the sun: what it lit goes down to a cool dusk and keeps its own colour, sulphur yellow, road grey, rock violet. Red and orange have three sources, the vent, the sky low
// around it and the lava lake, and each of them falls only on what faces it. Above all that the sky is blue-black.
//   new Nightfall(scene,course,race.eruption)   in place of new Blast(...). Pure picture, like blast.js: nothing here changes a race
import * as T from 'three'
import { Blast } from './blast.js'
import { LAKE } from './eruption.js'
import { clamp, lerp } from './mesh.js'
const ease = (x) => {
    x = clamp(x)
    return x * x * (3 - 2 * x)
  },
  V = (...a) => ({ value: new T.Vector3(...a) })
const VENT = [-29, 83, -258],
  POOL = [-112, 9, 72] // where the light of the volcano comes from; the middle of the lake and how high over it its light stands
const SITES = [
  [311, 58, -102],
  [69, 38, 108],
  [-209, 50, 44],
  [-120, 43, 331],
  [332, 42, 226],
] // the other volcanoes (sites in io.js), at the height of their lava. The nearest one lights what stands around it
// nfOn: how far the night has come, 0..1. nfFire: colour and strength of the vent's light, with its flicker and the flash. nfPool.w: how far the lake has filled. nfSun: what is left of the sun, for the landmarks
const N = {
  nfOn: { value: 0 },
  nfFire: V(0, 0, 0),
  nfVent: V(...VENT),
  nfPool: { value: new T.Vector4(...POOL, 0) },
  nfNear: { value: new T.Vector4() },
  nfSun: V(1.55, 1.45, 1.3),
  nfHaze: V(0, 0, 0),
} // names of their own: the ground's materials already have a fire() and a lit
const HEAD = 'uniform float nfOn;uniform vec3 nfFire,nfVent,nfHaze;uniform vec4 nfPool,nfNear;\n'
// What faces the vent or the lake, at p with normal n. Light only, no colour of the ground in it. The plains lie almost edge-on to the vent and get nearly nothing
const LIT = `vec3 nfBlaze(vec3 p,vec3 n){
    vec3 L=nfVent-p;float d2=dot(L,L),lie=smoothstep(.72,.97,n.y);vec3 c=nfFire*smoothstep(.10,.72,dot(n,L)*inversesqrt(d2))*(1.-.70*lie)*(.06+.94/(1.+d2/34000.));
    if(nfPool.w>0.){L=nfPool.xyz-p;d2=dot(L,L);c+=vec3(2.5,.78,.13)*nfPool.w*max(0.,dot(n,L)*inversesqrt(d2)*.85+.15)*(1.-.62*lie)/(1.+d2/2300.);}
    if(nfNear.w>0.){L=nfNear.xyz-p;d2=dot(L,L);c+=vec3(2.4,.88,.18)*nfNear.w*smoothstep(-.05,.70,dot(n,L)*inversesqrt(d2))*(1.-.50*lie)/(1.+d2/2800.);}
    return c;}\n`
// The sun behind ash: the brighter a thing stood in it, the more it loses. The shadows of lap 1 almost close, and the fire can draw new ones
// Stone goes darker than sand and road: sulphur is pale and shows the way even at night
const DUSK = (stone, paint) =>
  `vec3 nfDusk(vec3 c,float y){return c*mix(vec3(1.),mix(${stone ? 'vec3(.44,.47,.66),vec3(.165,.195,.29)' : 'vec3(.60,.62,.82),vec3(.285,.302,.35)'},smoothstep(.02,.36,y)),nfOn${paint ? '*mix(1.,.62,smoothstep(.22,.50,y))' : ''});}\n`
// The outer mountains have a haze of their own (io.js). At night it is dark plum, with the fire in it on the vent's side
const FAR = `float nfS=max(0.,dot(normalize(vNight.xz-cameraPosition.xz),normalize(nfVent.xz-cameraPosition.xz)));nfS*=nfS;haze=mix(haze,vec3(.085,.045,.085)+nfHaze*nfS*nfS,nfOn);`

export class Nightfall extends Blast {
  constructor(...a) {
    super(...a)
    this.hot = new T.Color(0x20131f) // the haze far away: dark plum, so that the mountains stand black against the fire
    // Lake, shore and torrent (22 000 triangles) are only drawn while they are in the picture. The shaders move them up and down by some metres, hence the margin
    for (const i of [7, 8, 9]) {
      const m = this.parts[i]
      m.geometry.computeBoundingSphere()
      const b = m.geometry.boundingSphere
      if (b && b.radius > 0) {
        b.radius += 25
        m.frustumCulled = true
      }
    }
  }
  dispose() {
    super.dispose()
    rest()
  }
  // Over the stars and Jupiter, behind everything else. Blue-black above, fire low over the horizon and only on the vent's side, the shell of the blast.
  // over_: 0 on the way round, 1 beside the lake: there the whole west burns, and the leap goes into it
  sky() {
    return this.add(
      new T.PlaneGeometry(2, 2),
      this.shader(
        {
          transparent: false,
          depthWrite: false,
          side: T.DoubleSide,
          blending: T.CustomBlending,
          blendSrc: T.OneFactor,
          blendDst: T.OneMinusSrcAlphaFactor,
          uniforms: { over_: (this.wide = { value: 0 }) },
        },
        `varying vec3 ray;void main(){vec4 p=vec4(position.xy,1.,1.);
        ray=transpose(mat3(viewMatrix))*vec3((p.x+projectionMatrix[2][0])/projectionMatrix[0][0],(p.y+projectionMatrix[2][1])/projectionMatrix[1][1],-1.);gl_Position=p;}`,
        `
      varying vec3 ray;uniform vec3 to;uniform float light,flash,t,over_;
      void main(){
        vec3 d=normalize(ray),v=normalize(to);float up=max(d.y,0.),a=acos(clamp(dot(d,v),-1.,1.)),side=dot(normalize(d.xz),normalize(v.xz))*.5+.5,s2=side*side,s6=s2*s2*s2;
        float near=1./(1.+a*a*14.),low=exp(-up*mix(6.4,4.6,s6)),band=over_>0.?exp(-up*3.4):0.;
        vec3 c=vec3(1.,.34,.07)*low*low*(.34+.30*s6)+vec3(.30,.040,.030)*low*(.36+.64*s2)+vec3(.95,.31,.075)*near*near*near*.80+vec3(.004,.007,.022);
        float dark=.30+.38*low+.25*near+.34*smoothstep(.12,.55,up);
        // Beside the lake
        c=mix(c,vec3(.30,.062,.032)*band*(.92+.42*s2)+vec3(.045,.012,.018)+vec3(.95,.31,.075)*near*near*near*.80,over_);dark=mix(dark,.12+.42*band+.25*near+.42*smoothstep(.10,.55,up),over_);
        c*=light;dark*=light;
        c+=vec3(1.,.72,.42)*flash*(.85/(1.+a*a*16.)+.03);
        float r=t*.52,q=(r-a)/.05,shell=(q>0.?exp(-q*2.6):exp(-q*q*260.))*exp(-t*1.25)*step(0.,t);
        c+=vec3(1.,.62,.36)*shell*.15*smoothstep(.12,.55,t);
        gl_FragColor=vec4(c+(fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))-.5)/255.,min(.9,dark));
      }`
      ),
      40
    )
  }
  // Beside the lake the fire is in Jupiter too: stars and planet times orange. A second full picture, and only there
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
          uniforms: { over_: this.wide },
        },
        `uniform vec3 to;uniform float light,over_;varying vec3 m;
      void main(){vec3 ray=transpose(mat3(viewMatrix))*vec3((position.x+projectionMatrix[2][0])/projectionMatrix[0][0],-.2,-1.);float s=dot(normalize(ray.xz),normalize(to.xz))*.5+.5;
        gl_Position=vec4(position.xy,1.,1.);m=min(mix(vec3(1.),mix(vec3(.92,.53,.40),vec3(1.41,.74,.41),s*s),light*over_)*.5,1.);}`,
        `
      varying vec3 m;void main(){gl_FragColor=vec4(m,1.);}`
      ),
      39
    )
  }
  lake() {
    const m = super.lake(),
      a = m.material
    a.fragmentShader = a.fragmentShader.replace('*tint(w,0.)*tint(w,1.)', '')
    return m
  } // lava is a source of light: nothing tints it
  // Where a bomb comes down. Against yellow, grey and orange ground alike: the disc goes black, its rim white-hot, and the same white closes in from the rim until it hits.
  // At 75 m the ring is as flat as a line, so it never gets thinner than two and a half points of the screen
  marks() {
    const m = super.marks(),
      a = m.material,
      f = a.fragmentShader,
      i = f.indexOf('float k=1.+age/warn'),
      j = f.indexOf('}else{', i)
    if (i < 0 || j < 0) return m
    a.fragmentShader =
      f.slice(0, i) +
      `float k=1.+age/warn,on=smoothstep(0.,.07,k),beat=.86+.14*sin(k*k*34.);
          float w=max(.17,px*1.25),ring=smoothstep(w+px,w,abs(d-2.62)),fill=smoothstep(2.62+px,2.62-px,d),r=2.62*(1.-k),shut=smoothstep(w*.7+px,w*.7,abs(d-r))*fill;
          float heat=smoothstep(r-.1,r+.9,d)*fill*(.25+.55*k)*(.55+.7*n.a),glow=exp(-max(0.,d-2.62)*2.2)*(1.-fill);
          vec3 hot=vec3(1.35,1.18,.74);c=hot*max(ring,shut*.85)*beat+vec3(1.05,.30,.04)*heat*(1.-ring)+vec3(1.,.52,.14)*glow*.42*beat;
          a=on*clamp(max(max(ring,shut*.9),max(fill*.80,glow*.25)),0.,1.);c*=on;
        ` +
      f.slice(j)
    return m
  }
  // Everything solid gets the light inside its own material, so it costs no extra pass
  shine(scene) {
    const mine = new Map()
    for (const o of scene.children)
      if (o !== this.group)
        o.traverse((m) => {
          const a = m.material
          if (!m.isMesh || a.transparent || m.name === 'cave') return // inside the mountain nothing of this arrives
          if (a.isShaderMaterial) {
            if (a.uniforms.team || /lava|lake|mouth/.test(m.name) || m.userData.lava) return
            if (a.userData.glow) return
            a.userData.glow = true
            if (m.name === 'landmarks') {
              // they have a sun and lamps of their own: the fire is one more lamp, worked out at the corners like the others
              Object.assign(a.uniforms, N)
              a.vertexShader =
                HEAD +
                LIT +
                a.vertexShader.replace(
                  'vec4 mvPosition=viewMatrix*w;',
                  'if(nfOn>0.)vLamp+=nfBlaze(w.xyz,vN)*.46;\n        vec4 mvPosition=viewMatrix*w;'
                )
              a.fragmentShader =
                'uniform vec3 nfSun;\n' + a.fragmentShader.replace('vec3(1.55,1.45,1.3)*day', 'nfSun*day')
            } else {
              a.uniforms.nfOn = N.nfOn
              a.fragmentShader =
                'uniform float nfOn;\n' +
                a.fragmentShader.replace(
                  '#include <fog_fragment>',
                  'gl_FragColor.rgb*=mix(vec3(1.),vec3(.72,.73,.82),nfOn);\n#include <fog_fragment>'
                )
            }
            a.needsUpdate = true
            return
          }
          if (!a.isMeshBasicMaterial || /^hot/.test(a.name)) return
          const flat = /^(road|deck)/.test(a.name),
            stone = !flat && !!a.map && !/^(ground|shoulder)/.test(a.name)
          if (!mine.has(a)) {
            const b = a.clone(),
              was = a.onBeforeCompile,
              key = a.customProgramCacheKey()
            b.onBeforeCompile = (s, gl) => {
              was.call(a, s, gl)
              Object.assign(s.uniforms, N)
              if (!flat)
                s.vertexShader =
                  'varying vec3 vNight;\n' +
                  s.vertexShader.replace(
                    '#include <project_vertex>',
                    '#include <project_vertex>\nvNight=(modelMatrix*vec4(transformed,1.)).xyz;'
                  )
              s.fragmentShader =
                (flat ? '' : 'varying vec3 vNight;\n') +
                HEAD +
                DUSK(stone, !a.map) +
                (flat ? '' : LIT) +
                s.fragmentShader
                  .replace(
                    '#include <opaque_fragment>',
                    `if(nfOn>0.){
              float y=dot(outgoingLight,vec3(.30,.59,.11));${
                flat
                  ? `
              outgoingLight=mix(outgoingLight,nfDusk(outgoingLight,y),mix(.76,.24,smoothstep(.22,.50,y)));`
                  : `
              vec3 n=normalize(cross(dFdx(vNight),dFdy(vNight)));if(dot(n,cameraPosition-vNight)<0.)n=-n;
              ${stone ? 'vec3 own=outgoingLight*smoothstep(.42,.80,outgoingLight.r-3.*outgoingLight.b);' : ''}      // the lava streams of the volcanoes are in the stone's material: they shine, nothing darkens them
              outgoingLight=nfDusk(outgoingLight,y)+(.035+.62*min(y,.36))*mix(vec3(1.),outgoingLight/max(y,.03),.42)*nfBlaze(vNight,n);${stone ? 'outgoingLight=max(outgoingLight,own*1.12);' : ''}      // orange light on violet stone, not crimson stone`
              }
            }
            #include <opaque_fragment>`
                  )
                  .replace(
                    'gl_FragColor.rgb=mix(gl_FragColor.rgb,haze,dust*.58);',
                    FAR + 'gl_FragColor.rgb=mix(gl_FragColor.rgb,haze,dust*mix(.58,.72,nfOn));'
                  )
            }
            b.customProgramCacheKey = () => 'nightfall' + flat + stone + !a.map + key
            mine.set(a, b)
          }
          this.was.push([m, a])
          m.material = mine.get(a)
        })
  }
  draw(cam, cars, karts) {
    super.draw(cam, cars, karts)
    const t = this.t,
      on = t >= 0,
      { u } = this,
      calm = u.light.value,
      f = u.flash.value
    this.parts[1].visible = on && this.wide.value > 0.004
    N.nfOn.value = on ? Math.max(calm, 0.001) : 0
    if (!on) {
      N.nfSun.value.set(1.55, 1.45, 1.3)
      N.nfPool.value.w = N.nfNear.value.w = 0
      return
    }
    const flick = 1 + 0.07 * Math.sin(t * 7.3) + 0.05 * Math.sin(t * 12.1 + 1),
      k = calm * flick + f * 3
    N.nfFire.value.set(2.3 * k, (1.14 + 0.5 * f) * k, (0.23 + 0.5 * f) * k)
    N.nfHaze.value.set(0.27 * calm, 0.072 * calm, 0.006 * calm)
    N.nfSun.value.set(lerp(1.55, 0.44, calm), lerp(1.45, 0.46, calm), lerp(1.3, 0.52, calm))
    N.nfPool.value.set(POOL[0], u.level.value + POOL[1], POOL[2], ease((t - 3) / 12) * 1.5 * (2 - flick))
    // The nearest of the others, seen from a point a little ahead. Halfway between two of them neither shines, so the change is never seen
    const q = cam.position,
      e = cam.matrixWorld.elements,
      x = q.x - 60 * e[8],
      z = q.z - 60 * e[10]
    let a = 1e9,
      b = 1e9,
      s = null
    for (const v of SITES) {
      const d = Math.hypot(v[0] - x, v[2] - z)
      if (d < a) {
        b = a
        a = d
        s = v
      } else if (d < b) b = d
    }
    N.nfNear.value.set(...s, 1.5 * calm * (2 - flick) * clamp((b - a) / 40) * ease((330 - a) / 120))
    this.wide.value =
      ease((152 - Math.hypot(cam.position.x - LAKE.x, cam.position.z - LAKE.z)) / 62) * ease((t - 3) / 12)
  }
  // Karts have their own light: the sun goes, the vent draws a hard edge on the side that faces it, over the lake the light comes from below
  relight(cars, k, t) {
    if (!k && !this.lit) return
    this.lit = !!k
    const flick = 1 + 0.07 * Math.sin(t * 7.3) + 0.05 * Math.sin(t * 12.1 + 1),
      d = (this.dir ??= new T.Vector3()),
      q = clamp(k),
      full = ease((t - 3) / 12)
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
      const P = car.root.position,
        low = ease((95 - Math.hypot(P.x - POOL[0], P.z - POOL[2])) / 70) * full
      d.copy(this.vent).sub(P).normalize()
      d.y -= low * 1.9
      d.normalize()
      u.side.value
        .copy(o.side)
        .lerp(SIDE.set(1.35 + 0.8 * low, 0.5 + 0.26 * low, 0.13 + 0.05 * low), q)
        .multiplyScalar(lerp(1, flick, q))
      u.from.value.copy(o.from).lerp(d, q).normalize()
      u.jove.value.copy(o.jove).lerp(d, q).normalize()
      const g = u.ground.value.copy(o.ground).lerp(SOIL, q * 0.6)
      if (low > 0) {
        g.r += 0.8 * low * flick
        g.g += 0.28 * low * flick
        g.b += 0.05 * low
      }
      u.line.value.copy(o.line).lerp(LINE, q * 0.6)
      u.key.value.copy(o.key).multiply(KEY.set(lerp(1, 0.74, q), lerp(1, 0.77, q), lerp(1, 0.88, q)))
    }
  }
}
const rest = () => {
  N.nfOn.value = N.nfPool.value.w = N.nfNear.value.w = 0
  N.nfFire.value.set(0, 0, 0)
  N.nfHaze.value.set(0, 0, 0)
  N.nfSun.value.set(1.55, 1.45, 1.3)
}
const SIDE = new T.Vector3(),
  KEY = new T.Vector3(),
  SOIL = new T.Color(0.17, 0.13, 0.1),
  LINE = new T.Vector3(0.85, 0.4, 0.14)
