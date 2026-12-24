// What a strike throws up on Callisto. There is no air, so nothing billows or hangs: every grain flies its own arc. All that left the crater in the same
// moment at 45 degrees lies on one cone at any time, open to the sky, its foot running outward and its rim falling back. So that is what one sees: a thin
// curtain of streaks that leans away from the crater, the light comes through, and behind it the sky is clear at once.
// The big one of the last lap runs on the clock of the dust map (dust.js, STRIKE.speed): where its foot passes, new dust lies.
// One draw call; all motion is worked out on the graphics card from the time since the strike.
//   const f=new Front(scene,c,falls)    falls: [s,side,when,size], when -1: with the big one    f.draw(age,t)    f.dispose()
import { flash } from './surface.js'
import * as T from 'three'
import { random, TAU } from './mesh.js'
import { STRIKE } from './dust.js'
import { GREAT } from './callisto-book.js'
import { WAVE } from './meteor.js'
const LAST = 4.6 // seconds until the big one has fallen
const FRAGMENT = `uniform vec3 sun;varying vec4 h;varying vec3 ray,face;varying float dust,jet;
      float dice(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
      float one(float x,float k){float i=floor(x),f=x-i;return mix(dice(vec2(i,k)),dice(vec2(i+1.,k)),f*f*(3.-2.*f));}
      float two(vec2 p){vec2 i=floor(p),f=p-i;f*=f*(3.-2.*f);return mix(mix(dice(i),dice(i+vec2(1.,0.)),f.x),mix(dice(i+vec2(0.,1.)),dice(i+1.),f.x),f.y);}
      void main(){
        float u=h.x,v=h.y,w=fwidth(u),far=length(ray);vec3 e=ray/far;
        #ifdef VEIL
        // Standing dust: one closed veil, finest grains that rise and sink in slow clumps. No rays, that is for what a blow throws out
        float t=h.z,clump=two(vec2(u*.055,v*1.1-t*.10)),part=two(vec2(u*.24+3.,v*3.2-t*(.34-.62*h.w))),g=mix(two(vec2(u*1.9,v*17.-t*2.2)),.5,smoothstep(.25,.6,w));
        float up=1.-v,thick=dust*smoothstep(3.,26.,far)*(.40+.9*clump)*(.62+.76*part)*(.72+.56*g)*(1.5*up*up*smoothstep(0.,.30+.4*clump,up)+3.4*exp(-v*9.));
        // Seen along the sheet there is no edge: it is grains, not glass, so it thins out there and at its foot
        float edge=abs(dot(e,normalize(face)));thick*=smoothstep(.055,.24,v);float a=(1.-exp(-thick/(edge+.30)))*smoothstep(0.,.45,edge);if(a<.006)discard;
        // The foot stands in the shadow of what is above it, the crest in the full sun
        float to=max(dot(e,sun),0.);vec3 c=vec3(.47,.415,.35)*(.42+.58*smoothstep(0.,.5,v))*(.82+.36*g)+vec3(.62,.53,.43)*(pow(to,5.)*.7+pow(to,40.)*.7);
        #else
        // Rays: broad ones, and finer and finer threads in them, as fine as the picture can show
        float s=.50*one(u*.55,1.)+.30*mix(one(u*2.3,2.),.5,smoothstep(.2,.45,w))+.34*mix(one(u*8.7,3.),.5,smoothstep(.05,.115,w));
        // Every thread is grains, thrown up and falling back
        float g=two(vec2(u*2.3,v*5.-h.z*(2.6-3.4*h.w)*1.6));
        float thick=smoothstep(.40+.14*jet,.86,s)*(.45+.9*g)*pow(1.-v,.65+.9*jet)*2.9+.8*exp(-v*13.)*(1.-jet);
        // Close by one sees them singly, the more so the thinner the sheet has been drawn out
        float thin=smoothstep(.35,1.1,w*44.),hair=mix(two(vec2(u*44.,v*16.-h.z*7.)),.5,thin),mote=mix(two(vec2(u*19.+7.,v*46.-h.z*17.)),.5,smoothstep(.35,1.,max(w*19.,fwidth(v)*46.)));
        thick*=mix(1.,.10+2.5*smoothstep(.40,.80,hair*.72+mote*.34),(1.-.8*thin)*smoothstep(.04,.40,v*.5+h.z*.9));thick*=1.-.55*thin*smoothstep(.2,.45,h.z);
        // In its first moments the great one's stands as a wall: behind it the ground is torn open, and one sees that only when it parts
        thick+=max(0.,dust-1.)*(.35+.9*g)*exp(-v*2.4)*(1.-v)*(1.-smoothstep(.35,1.,v));
        thick*=min(dust,1.)*smoothstep(4.,34.,far)*smoothstep(0.,.07,v);
        float a=1.-exp(-thick/(abs(dot(e,face))+.28));if(a<.004)discard;
        // Fine grains throw the light forward: dark with the sun behind one, glowing against it
        float to=max(dot(e,sun),0.);vec3 c=vec3(.215,.190,.165)*(.6+.8*g)+vec3(.62,.53,.43)*(pow(to,5.)*.8+pow(to,40.)*.9)*(1.-.85*clamp(dust-1.,0.,1.));      // through the wall no sun comes
        c+=vec3(1.3,.62,.22)*exp(-h.z*5.5)*(1.-v);
        #endif
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
        gl_FragColor=vec4(gl_FragColor.rgb*a,a);
      }`
// The dust front of the last lap. The strike has opened the ground, and what escapes there throws the finest dust up all along a ring that creeps outward
// through the low ground, for half a minute. No air, so it is a thin sheet of grains going up and one of grains coming down, no cloud: who stands before it sees
// nothing behind it but sky, who drives through is out again in a moment, and who flies looks down on its crest.
export const STAND = { from: 34, to: 128, slow: 13, high: 15, rise: 1.4, until: 42 } // metres from the strike, first and last. s it takes. Metres high. s until it stands. s when it falls
export const foot = (b) => STAND.from + (STAND.to - STAND.from) * (1 - Math.exp(-b / STAND.slow))
class Stand {
  constructor(scene, c, u) {
    const p = c.at(STRIKE.s, STRIKE.off),
      r = random(9127),
      N = 240,
      rows = 5,
      K = 16,
      P = [],
      W = [],
      L = [],
      I = [],
      A = [[], [], [], []],
      crest = Float32Array.from({ length: N }, () => 0.62 + 0.38 * r())
    for (let q = 0; q < 2; q++)
      for (let i = 0; i < N; i++) crest[i] = (crest[(i + N - 1) % N] + crest[i] * 2 + crest[(i + 1) % N]) / 4
    const land = Array.from({ length: N }, (_, i) => {
      const a = (i / N) * TAU
      return Array.from({ length: K }, (_, k) => {
        const d = (STAND.to * 1.1 * k) / (K - 1)
        return c.ground(p.x + Math.sin(a) * d, p.z + Math.cos(a) * d)
      })
    })
    for (let q = 0; q < 2; q++) {
      const o = P.length / 3
      for (let i = 0; i <= N; i++)
        for (let j = 0; j <= rows; j++) {
          const a = (i / N) * TAU
          P.push(p.x, p.y, p.z)
          W.push(Math.sin(a), Math.cos(a), j / rows, crest[(i + q * 53) % N])
          L.push((i / N) * 430, q)
          for (let k = 0; k < 4; k++) A[k].push(...land[i % N].slice(k * 4, k * 4 + 4))
          if (i < N && j < rows) {
            const k = o + i * (rows + 1) + j
            I.push(k, k + rows + 1, k + 1, k + 1, k + rows + 1, k + rows + 2)
          }
        }
    }
    const g = new T.BufferGeometry()
    g.setIndex(I)
    for (const [n, a, k] of [
      ['position', P, 3],
      ['way', W, 4],
      ['lane', L, 2],
      ['landA', A[0], 4],
      ['landB', A[1], 4],
      ['landC', A[2], 4],
      ['landD', A[3], 4],
    ])
      g.setAttribute(n, new T.Float32BufferAttribute(a, k))
    this.scene = scene
    this.mesh = new T.Mesh(
      g,
      new T.ShaderMaterial({
        uniforms: u,
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        forceSinglePass: true,
        premultipliedAlpha: true,
        blending: T.CustomBlending,
        blendSrc: T.OneFactor,
        blendDst: T.OneMinusSrcAlphaFactor,
        vertexShader: `uniform float age;attribute vec4 way,landA,landB,landC,landD;attribute vec2 lane;varying vec4 h;varying vec3 ray,face;varying float dust,jet;
      float one(int i){return i<4?landA[i]:i<8?landB[i-4]:i<12?landC[i-8]:landD[min(i,15)-12];}
      void main(){
        float b=age,R=${STAND.from.toFixed(1)}+${(STAND.to - STAND.from).toFixed(1)}*(1.-exp(-b/${STAND.slow.toFixed(1)}))-6.*lane.y,v=way.z,f=clamp(R/${(STAND.to * 1.1).toFixed(1)},0.,.999)*15.;int i=int(f);float low=mix(one(i),one(i+1),fract(f));
        // It comes out of the low ground and stays there: no veil on the hills
        float H=(1.-smoothstep(${(p.y + 3).toFixed(1)},${(p.y + 13).toFixed(1)},low))*${STAND.high.toFixed(1)}*way.w*smoothstep(0.,${STAND.rise.toFixed(1)},b)*(1.-smoothstep(${(STAND.until - 5).toFixed(1)},${STAND.until.toFixed(1)},b))*(1.-.18*lane.y),out_=R+H*(.55*v+.25*v*v)*(1.-1.5*lane.y);jet=0.;
        vec3 p=vec3(position.x+way.x*out_,low+H*v-.2,position.z+way.y*out_);
        ray=p-cameraPosition;face=normalize(vec3(way.x,-(.55+.5*v)*(1.-1.5*lane.y),way.y));h=vec4(lane.x+lane.y*17.3,v,b+3.,lane.y>.5?1.:0.);
        dust=.9*smoothstep(0.,${STAND.rise.toFixed(1)},b)*(1.-smoothstep(${(STAND.until - 5).toFixed(1)},${STAND.until.toFixed(1)},b));
        gl_Position=b<=0.||b>=${STAND.until.toFixed(1)}?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
        fragmentShader: FRAGMENT,
        defines: { VEIL: 1 },
      })
    )
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 11
    this.mesh.name = 'standing dust'
    scene.add(this.mesh)
  }
  dispose() {
    this.scene.remove(this.mesh)
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
  }
}
export class Front {
  constructor(scene, c, falls) {
    this.scene = scene
    this.runs = []
    falls = [...falls].sort((a, b) => (a[2] < 0 ? 1e9 : a[2]) - (b[2] < 0 ? 1e9 : b[2]))
    const r = random(771),
      P = [],
      W = [],
      K = [],
      A = [],
      B = [],
      L = [],
      E = [],
      I = []
    for (const [s, side, when, f, great] of falls) {
      const start = I.length
      const big = when === -1 && s === STRIKE.s,
        p = big ? c.at(STRIKE.s, STRIKE.off) : c.at(s, side),
        N = big ? 288 : great ? 160 : 72,
        rows = big ? 6 : great ? 5 : 4,
        speed = big ? STRIKE.speed : great ? 34 : 19 * f,
        last = big ? LAST : great ? 3.4 : 2.1 + 0.5 * f,
        high = big ? 46 : great ? 30 : 11 * f,
        far = speed * last
      const crest = Float32Array.from({ length: N }, () => 0.5 + 0.5 * r()),
        land = []
      for (let q = 0; q < 2; q++)
        for (let i = 0; i < N; i++)
          crest[i] = (crest[(i + N - 1) % N] + crest[i] * 2 + crest[(i + 1) % N]) / 4
      for (let i = 0; i < N; i++) {
        const a = (i / N) * TAU,
          y = []
        for (let k = 0; k < 8; k++) {
          const d = (far * k) / 7
          y.push(c.ground(p.x + Math.sin(a) * d, p.z + Math.cos(a) * d))
        }
        land.push(y)
      }
      // What comes in low throws nothing back where it came from, and most of it out to both sides: so are the rays of such craters
      if (great)
        for (let i = 0; i < N; i++) {
          const a = (i / N) * TAU,
            b = Math.cos(great.a) * Math.cos(a) - Math.sin(great.a) * Math.sin(a),
            k = Math.max(0, Math.min(1, (b + 0.75) / 0.45))
          crest[i] *= k * k * (3 - 2 * k) * (1.12 - 0.35 * Math.max(0, b) ** 3)
        }
      // One or two leaning curtains, and in the middle a steep fountain: single streaks, no two of the same length
      const own = Float32Array.from({ length: N }, () => 0.12 + 0.88 * r() ** 2.2)
      // The great one digs its bowl at a stroke, 54 m long: its curtain stands at the foot of that rim from the first picture on and runs out from there. Otherwise one would see the finished crater before anything flies
      const rim = (i) => {
        if (!great) return 0
        const a = (i / N) * TAU - great.a
        return 1 / Math.hypot(Math.cos(a) / (great.long + 7), Math.sin(a) / (great.wide + 10))
      }
      for (let q = 0; q < (big ? 4 : 3); q++) {
        const o = P.length / 3,
          jet = q === (big ? 3 : 2)
        for (let i = 0; i <= N; i++)
          for (let j = 0; j <= rows; j++) {
            const a = (i / N) * TAU,
              y = land[i % N]
            P.push(p.x, p.y, p.z)
            W.push(Math.sin(a), Math.cos(a), j / rows, (jet ? own : crest)[(i + q * 37) % N])
            K.push(
              when,
              jet ? 2.6 : speed,
              jet ? (big ? 62 : 22 * f) : high * (1 - q * 0.14),
              jet ? 2.6 : last
            )
            A.push(y[0], y[1], y[2], y[3])
            B.push(y[4], y[5], y[6], y[7])
            L.push((i / N) * (big && !jet ? 240 : 60), q, jet ? 1 : 0)
            E.push(jet ? 0 : rim(i % N) * (1 - 0.08 * q))
            if (i < N && j < rows) {
              const k = o + i * (rows + 1) + j
              I.push(k, k + rows + 1, k + 1, k + 1, k + rows + 1, k + rows + 2)
            }
          }
      }
      this.runs.push([when, last, start, I.length])
    }
    const g = new T.BufferGeometry()
    g.setIndex(I)
    for (const [n, a, k] of [
      ['position', P, 3],
      ['way', W, 4],
      ['kind', K, 4],
      ['landA', A, 4],
      ['landB', B, 4],
      ['lane', L, 3],
      ['rim', E, 1],
    ])
      g.setAttribute(n, new T.Float32BufferAttribute(a, k))
    this.u = {
      age: { value: -1 },
      t: { value: -9 },
      sun: { value: new T.Vector3(-0.305, 0.2, -0.943).normalize() },
    }
    this.mesh = new T.Mesh(
      g,
      new T.ShaderMaterial({
        uniforms: this.u,
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        forceSinglePass: true,
        premultipliedAlpha: true,
        blending: T.CustomBlending,
        blendSrc: T.OneFactor,
        blendDst: T.OneMinusSrcAlphaFactor,
        vertexShader: `uniform float age,t;attribute vec4 way,kind,landA,landB;attribute vec3 lane;attribute float rim;varying vec4 h;varying vec3 ray,face;varying float dust,jet;
      float land(float f){f=clamp(f,0.,1.)*6.999;int i=int(f);float a=i<4?landA[i]:landB[i-4],b=i<3?landA[i+1]:landB[i-3];return mix(a,b,f-floor(f));}
      void main(){
        float b=kind.x<0.?age:t-kind.x,q=b/kind.w,R=kind.y*b*(1.-.05*lane.y*(1.-lane.z))+1.5*lane.z+rim*(1.-exp(-b*70.)),v=way.z,at=step(.5,rim);
        float H=kind.z*mix(smoothstep(0.,.16,q),.22+.78*smoothstep(0.,.06,q),at)*max(0.,1.-q*q)*way.w,out_=R+H*(v+.3*v*v)*mix(1.,.24,lane.z);jet=lane.z;
        vec3 p=vec3(position.x+way.x*out_,land(R/(kind.y*kind.w))+H*v-.2,position.z+way.y*out_);
        ray=p-cameraPosition;face=normalize(vec3(way.x,mix(-1.,-.24,lane.z),way.y));
        h=vec4(lane.x+lane.y*17.3,v,b,q);
        dust=mix(smoothstep(0.,.05,q),1.,at)*(1.-smoothstep(.55,1.,q))/(1.+R/(kind.y*kind.w)*.9)+at*8.*(1.-smoothstep(.16,.66,b));
        gl_Position=b<=0.||q>=1.?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
        fragmentShader: FRAGMENT,
      })
    )
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 11
    this.mesh.name = 'dust front'
    scene.add(this.mesh)
    this.warm = 3
    this.stand = new Stand(scene, c, this.u)
  }
  draw(age, t) {
    this.u.age.value = age
    this.u.t.value = t
    let a = 1e9,
      b = 0
    // Only what is in flight right now is sent to the card at all
    for (const [when, last, i, j] of this.runs) {
      const q = when < 0 ? age : t - when
      if ((q > 0 && q < last) || this.warm > 0) {
        if (i < a) a = i
        if (j > b) b = j
      }
    }
    this.mesh.visible = b > 0
    if (b) this.mesh.geometry.setDrawRange(a, b - a)
    this.stand.mesh.visible = (age > 0 && age < STAND.until) || this.warm > 0
    if (this.warm > 0) this.warm--
  }
  dispose() {
    this.stand.dispose()
    this.scene.remove(this.mesh)
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
  }
}
// Light of the falling meteors on the ground: [x,y,z,strength] of the brightest at this moment
const out = [0, 0, 0, 0, false],
  spots = new WeakMap()
export function glare(falls, c, t, age) {
  out[3] = 0
  if (t < 0) return out
  let P = spots.get(c)
  if (!P) spots.set(c, (P = falls.map(([s, side]) => c.at(s, side))))
  for (let i = 0; i < falls.length; i++) {
    const when = falls[i][2],
      f = falls[i][3],
      b = when < 0 ? age : t - when,
      w = b < 0 || b > 1.1 || (when < 0 && age <= -2) ? 0 : 1.5 * f * Math.exp(-b * 4.4) // nothing glows before it strikes: there is no air to burn in
    if (w > out[3]) {
      out[0] = P[i].x
      out[1] = P[i].y
      out[2] = P[i].z
      out[3] = w
      out[4] = !!falls[i][4]
    }
  }
  return out
}

// The jolt that runs outwards through the ground lifts every kart for a moment as it passes under it. b: seconds since the strike (shower.js)
export const heave = { b: -9 }
export function hop(x, z) {
  if (heave.b < 0 || heave.b > 2) return 0
  const u = (heave.b - Math.hypot(x - GREAT.x, z - GREAT.z) / WAVE) / 0.24
  return u > 0 && u < 1 ? 0.14 * Math.sin(Math.PI * u) : 0
}
// The same light on a kart: its second source of light turns to the strike, and its shadow runs away from there. own: its uniforms (kart.js), lit: the light of the course
export function struck(own, at, lit) {
  const f = flash.value,
    x = f.x - at.x,
    y = flash.high - at.y,
    z = f.z - at.z,
    d = x * x + y * y + z * z,
    k = f.w > 0 ? f.w / (1 + d * (f.y > 0.1 ? 0.00025 : 0.003)) : 0
  if (k < 0.02) {
    if (own.lit) {
      own.lit = false
      own.side.value.set(...lit.side)
      own.from.value.set(...lit.from).normalize()
      own.beam.value.copy(own.noon)
    }
    return
  }
  own.lit = true
  own.side.value.set(lit.side[0] + 3.4 * k, lit.side[1] + 3 * k, lit.side[2] + 2.4 * k)
  own.from.value.set(x, y, z).normalize()
  if (k > 0.16) {
    const l = 1 / Math.hypot(x, z)
    own.beam.value.set(x * l * 0.78, 0.62, z * l * 0.78)
  } else own.beam.value.copy(own.noon)
}
