// Juniper Heights, the evening shower. The town makes its own weather: at sundown it rains for twenty seconds, then the road is wet
// for the rest of the race. Looks only, the grip stays the same.
//   WET              GLSL for the road: Shine(p,V,calm,bump) lamps, jets, headlamps and the round window drawn out in the wet
//   nearest(u,bulbs) -> pick(eye,ahead,dusk): the lamps that matter now, brightest first, handed to the road as a short list
//   shower(u), spray(u)   meshes: the drops, the mist behind the wheels
import * as T from 'three'
import { R, TURN, END } from './juniper.js'
import { HEAD, DUSK } from './juniper-light.js'
import { dice } from './juniper-plan.js'
const { abs, min, max, hypot, floor } = Math,
  f = (x, n = 4) => x.toFixed(n)
const N = 30 // lights on the list: karts first, then the lamps that matter most
// A light in the wet is a streak that points at the eye, so it only ever touches a few columns of the picture. The view is cut into
// COLS fans, each with the numbers of the lights that reach into it, ROOM at most: a drop of road asks three or four, not thirty.
const COLS = 96,
  ROOM = 8,
  WIDE = 2.4,
  list = () => {
    const t = new T.DataTexture(new Uint8Array(COLS * (ROOM + 1)), COLS, ROOM + 1, T.RedFormat)
    t.needsUpdate = true
    return t
  }
export const wetness = () => ({
  uWet: { value: 0 },
  uRain: { value: 0 },
  uBulb: { value: Array.from({ length: N }, () => new T.Vector4(0, -999, 0, 1)) },
  uTone: { value: Array.from({ length: N }, () => new T.Vector3()) },
  uTail: { value: Array.from({ length: 6 }, () => new T.Vector4()) },
  uFire: { value: Array.from({ length: 6 }, () => new T.Vector3()) },
  uWay: { value: Array.from({ length: 6 }, () => new T.Vector4()) },
  uMany: { value: 0 },
  uFans: { value: list() },
  uPane: { value: new T.Vector3() },
  uRush: { value: new T.Vector3() },
  uAhead: { value: new T.Vector3() },
})
export const WET = `
uniform float uWet,uRain;uniform vec4 uBulb[${N}];uniform vec3 uTone[${N}];
uniform int uMany;uniform sampler2D uFans;uniform vec3 uAhead,uPane;
// Every light in the wet is as wide as it is, but long, because the road is rough. The ring curves up, so a far lamp stands higher.
// The list is written next to the eye, so the way round the ring is only taken once.
vec3 Shine(vec3 p,vec3 V,float calm,float bump){          // V: to the eye. calm: 0 rough asphalt .. 1 a puddle
  float h=max(length(V.xz),.02),rise=V.y/h+bump,thin=1./(mix(.135,.045,calm)*(.6+rise*1.4));vec2 on=-V.xz/h;vec3 s=vec3(0.);
  p.x=cameraPosition.x+p.x-cameraPosition.x-${f(TURN)}*floor((p.x-cameraPosition.x)/${f(TURN)}+.5);
  int fan=clamp(int((dot(on,vec2(-uAhead.z,uAhead.x))/max(dot(on,uAhead.xz),.05)*${f(0.5 / WIDE)}+.5)*${f(COLS)}),0,${COLS - 1}),many=int(texelFetch(uFans,ivec2(fan,0),0).r*255.+.5);
  for(int j=1;j<=many;j++){int i=int(texelFetch(uFans,ivec2(fan,j),0).r*255.+.5);vec4 b=uBulb[i];vec3 d=b.xyz-p;float al=dot(d.xz,on),la=on.x*d.z-on.y*d.x,far=max(al,.2),e=((d.y+d.x*d.x*${f(0.5 / R, 6)})/far-rise)*thin,w=1./(b.w+far*.011);
    s+=uTone[i]*(exp(-e*e-la*la*w*w)*b.w*w*clamp(al*.7-.14,0.,1.));}
  vec3 r=vec3(-V.x,V.y+bump*.5,-V.z);if(r.z<-.05){float t=(${f(-END)}-p.z)/r.z;vec2 a=vec2(r.x*t,p.y+r.y*t-${f(R)});float q=length(a),k=abs(fract(atan(a.x,-a.y)*${f(12 / Math.PI / 2, 5)}+.5)-.5);
    float ca=cos(p.x/${f(R)}),sa=sin(p.x/${f(R)});
    // Only that part of the round window shines where Jupiter stands behind it
    s+=uPane*smoothstep(mix(135.,97.,calm),mix(45.,84.,calm),q)*smoothstep(.52,.80,dot(r,vec3(ca*uJove.x+sa*uJove.y,-sa*uJove.x+ca*uJove.y,uJove.z)))*mix(1.,.55+.45*smoothstep(.0,.10,k),calm*.8)*(1.-.35*smoothstep(3.,.0,abs(q-50.))*calm)*1.7;}
  return s*(.035+.965*pow(1.-max(V.y,0.),5.));
}
// Rings where drops strike
float Rings(vec2 p,float time){float s=0.;for(int i=0;i<2;i++){vec2 q=p*(2.3+float(i)*1.3)+float(i)*7.7,c=floor(q);float o=fract(sin(dot(c,vec2(41.3,289.1)))*4375.5),t=time*2.7+o*9.,k=floor(t),a=t-k;
  vec2 m=.25+.5*fract(sin(vec2(dot(c,vec2(12.9,78.2))+k*3.1,dot(c,vec2(39.3,11.1))+k*5.3))*4375.5);float d=length(q-c-m)-a*.26;s+=smoothstep(.055,.0,abs(d))*(1.-a)*(1.-a);}return s;}
`
const nightAt = (x, run) => {
  let d = x - DUSK
  d = abs(d - TURN * floor(d / TURN + 0.5)) / (TURN / 2)
  return min(1, max(0, (run * 1.4 - d) * 2.5))
}
export function nearest(u, all) {
  // Lamps that stand together (a row of shop windows, the bulbs of one sign) make one streak
  const bulbs = [],
    cells = new Map()
  for (const b of all) {
    if (b.dim) continue // on the back of something: the road in front does not see it
    const key =
        floor(b.x / 3) +
        ',' +
        floor(b.z / 3) +
        ',' +
        floor(b.y / 2.2) +
        ',' +
        b.lin.map((v) => (v > 0.45 * max(...b.lin) ? 1 : 0)).join(''),
      w = b.size * b.power
    let m = cells.get(key)
    if (!m) {
      cells.set(key, (m = { x: 0, y: 0, z: 0, lin: [0, 0, 0], on: 0, w: 0, n: 0, size: 0 }))
      bulbs.push(m)
    }
    m.x += b.x * w
    m.y += b.y * w
    m.z += b.z * w
    m.on += b.on * w
    for (let i = 0; i < 3; i++) m.lin[i] += b.lin[i] * w
    m.w += w
    m.size = max(m.size, b.size)
    m.n++
  }
  for (const m of bulbs) {
    for (const k of ['x', 'y', 'z', 'on']) m[k] /= m.w
    m.lin = m.lin.map((v) => v / m.w)
    m.power = min(2.2, m.w / m.size)
  }
  const best = new Float32Array(N),
    who = new Int32Array(N),
    B = u.uBulb.value,
    C = u.uTone.value
  return (eye, ahead, dusk, dark) => {
    // Jets and headlamps of the karts in front
    let k = 0
    for (let i = 0; i < 6; i++) {
      const q = u.uTail.value[i],
        c = u.uFire.value[i],
        b = u.uBeam.value[i],
        a = u.uAim.value[i]
      if (!q.w) continue
      const al = (q.x - eye.x) * ahead.x + (q.z - eye.z) * ahead.z,
        d = hypot(q.x - eye.x, q.z - eye.z)
      if (al < 1 || d > 110) continue
      const fade = min(1, (110 - d) / 30)
      B[k].set(q.x, q.y, q.z, 0.42)
      C[k++].set(c.x, c.y, c.z).multiplyScalar(1.6 * fade)
      const face = -(a.x * ahead.x + a.z * ahead.z)
      if (b.w > 0 && face > 0.05) {
        B[k].set(b.x, b.y, b.z, 0.24)
        C[k++].set(1, 0.85, 0.62).multiplyScalar(2.4 * face * fade)
      }
    }
    const room = N - k
    best.fill(0)
    let n = 0
    for (let i = 0; i < bulbs.length; i++) {
      const b = bulbs[i]
      let dx = b.x - eye.x
      dx -= TURN * floor(dx / TURN + 0.5)
      if (dx > 120 || dx < -120) continue
      const dz = b.z - eye.z
      if (dz > 120 || dz < -120) continue
      const al = dx * ahead.x + dz * ahead.z
      if (al < -2) continue
      const d = hypot(dx, dz),
        side = abs(dx * ahead.z - dz * ahead.x)
      if (d > 120 || side > 10 + al * 0.95) continue
      const v = ((b.size * b.power) / (8 + d)) * (1 - d / 120)
      if (v <= best[room - 1]) continue
      let j = min(n, room - 1)
      while (j > 0 && best[j - 1] < v) {
        best[j] = best[j - 1]
        who[j] = who[j - 1]
        j--
      }
      best[j] = v
      who[j] = i
      if (n < room) n++
    }
    const cut = n === room ? best[room - 1] : 0 // the last on the list is dark, so none of them pops in
    for (let i = 0; i < n; i++) {
      const b = bulbs[who[i]],
        on = min(1, max(0, (nightAt(b.x, dusk) - b.on) * 30)) * min(1, (best[i] - cut) / (cut * 0.5 + 1e-6))
      if (on <= 0) continue
      B[k].set(b.x + TURN * floor((eye.x - b.x) / TURN + 0.5), b.y, b.z, 0.16 + b.size * 0.34)
      C[k++].set(b.lin[0], b.lin[1], b.lin[2]).multiplyScalar(on * b.power * (1.1 + b.size * 1.5))
    }
    u.uMany.value = k
    const F = u.uFans.value,
      D = F.image.data
    D.fill(0, 0, COLS)
    for (let i = 0; i < k; i++) {
      const b = B[i],
        dx = b.x - eye.x,
        dz = b.z - eye.z,
        al = dx * ahead.x + dz * ahead.z,
        la = dz * ahead.x - dx * ahead.z,
        d = hypot(dx, dz),
        r = 2.3 * (b.w + d * 0.011)
      let from = 0,
        to = COLS - 1
      if (al > r * 1.2) {
        const m = la / al,
          e = ((r * Math.sqrt(1 + m * m)) / al) * 1.1
        from = max(0, floor((((m - e) / WIDE) * 0.5 + 0.5) * COLS))
        to = min(COLS - 1, floor((((m + e) / WIDE) * 0.5 + 0.5) * COLS))
      }
      for (let q = from; q <= to; q++) if (D[q] < ROOM) D[++D[q] * COLS + q] = i
    }
    F.needsUpdate = true
  }
}
const quads = (n, extra) => {
  const p = [],
    e = [],
    ix = []
  for (let i = 0; i < n; i++) {
    const s = extra(i),
      b = i * 4
    for (const [x, y] of [
      [-1, 0],
      [1, 0],
      [-1, 1],
      [1, 1],
    ]) {
      p.push(x, y, i)
      e.push(...s)
    }
    ix.push(b, b + 1, b + 2, b + 2, b + 1, b + 3)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  g.setAttribute('seed', new T.Float32BufferAttribute(e, 4))
  g.setIndex(ix)
  return g
}
const thing = (g, m, name, order) => {
  const o = new T.Mesh(g, m)
  o.frustumCulled = false
  o.userData.far = true
  o.name = name
  o.renderOrder = order
  o.visible = false
  return o
}
export function shower(u) {
  const r = dice(1959)
  // The box of air round the driver is filled again and again; every drop keeps its place in the town
  return thing(
    quads(1500, () => [r(), r(), r(), r()]),
    new T.ShaderMaterial({
      name: 'shower',
      uniforms: u,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      vertexShader: `${HEAD}attribute vec4 seed;uniform vec3 uRush,uAhead;uniform float uTime,uRain;varying vec3 vC;varying float vA;
      void main(){
        const vec3 B=vec3(34.,17.,40.);vec3 m=cameraPosition+uAhead*13.,v=vec3(0.,-15.-3.*seed.w,0.);
        float y=B.y*(1.-fract(seed.y+uTime*-v.y/B.y)),low=B.y-y;vec3 h=vec3(seed.x*B.x-low*low*.021,y+cameraPosition.y-5.5,seed.z*B.z);v.x=-.042*low*-v.y;   // it falls straight; we turn away under it
        h.xz=m.xz+mod(h.xz-m.xz,B.xz)-B.xz*.5;
        vec3 way=(v-uRush)*.017,to=h-cameraPosition;float d=length(to);vec3 s=normalize(cross(way,to))*(.0042+d*.00050);
        vA=uRain*step(seed.w,uRain*1.1)*smoothstep(1.2,4.,d)*.42;float n=Night(h.x);vC=mix(uAir*1.15+uSunset*.3,vec3(.045,.05,.07)+Lamps(vec3(h.x,0.,h.z))*exp(-y*.10)*.75+Beams(h,vec3(0.,.5,0.))*.9,smoothstep(.1,.8,n));
        gl_Position=projectionMatrix*viewMatrix*vec4(h+way*position.y+s*position.x,1.);}`,
      fragmentShader: `${HEAD}varying vec3 vC;varying float vA;void main(){gl_FragColor=vec4(townTone(vC),vA);}`,
    }),
    'shower',
    5
  )
}
export function spray(u) {
  const r = dice(8)
  return thing(
    quads(6 * 2 * 9, (i) => [floor(i / 18), ((i % 18) / 9) | 0, (i % 9) / 9, r()]),
    new T.ShaderMaterial({
      name: 'spray',
      uniforms: u,
      transparent: true,
      depthWrite: false,
      vertexShader: `${HEAD}attribute vec4 seed;uniform vec4 uTail[6],uWay[6];uniform vec3 uFire[6];uniform float uTime,uWet;varying vec2 vU;varying vec4 vC;
      void main(){
        int i=int(seed.x+.5);vec4 w=uWay[i];float e=seed.y*2.-1.,a=fract(uTime*2.7+seed.z+seed.w*.2),v=w.w;vec3 way=w.xyz,right=vec3(-way.z,0.,way.x);
        vec3 p=uTail[i].xyz+way*(.9-v*a*.25)+right*e*(1.25+a*.75*seed.w)+vec3(0.,-.62+1.75*a*(1.35-a),0.);
        vU=vec2(position.x,position.y*2.-1.);float size=.30+1.65*a;
        vec3 l=mix(uAir*1.05,vec3(.03,.034,.05)+Lamps(p)*.30+uFire[i]*.10*(1.-a),smoothstep(.1,.8,Night(p.x)));vC=vec4(l,.30*uWet*(1.-a)*(1.-a)*smoothstep(8.,34.,v)*smoothstep(0.,.12,a));
        mat3 q;townRoll(p,q);vec4 m=viewMatrix*vec4(p,1.);m.xy+=vU*size;gl_Position=vC.a>0.?projectionMatrix*m:vec4(2.,2.,2.,1.);}`,
      fragmentShader: `${HEAD}varying vec2 vU;varying vec4 vC;void main(){float d=dot(vU,vU);if(d>1.)discard;gl_FragColor=vec4(townTone(vC.rgb),vC.a*(1.-d)*(1.-d));}`,
    }),
    'spray',
    4
  )
}
