// Smoke and vapour far from the road. Everything here is a function of the clock of its course.
//   ash(scene,time,vents,title)     a dark column over every volcano, red from below. vents: [x,z,r,h]
//   bombs(scene,time,vents,title)   a few big bombs from each, with a glowing trail
//   veils(env)                      Europa's geysers: fountains without air, thrown up and falling back in clean arcs, with glitter. env.sites: [x,y,z,h]
import * as T from 'three'
import { random, TAU } from './mesh.js'
import { puffs, octagon, PUFFS, CUT } from './puffs.js'
import { noise } from './effects.js'
const over = {
  transparent: true,
  depthWrite: false,
  blending: T.CustomBlending,
  blendSrc: T.OneFactor,
  blendDst: T.OneMinusSrcAlphaFactor,
  side: T.DoubleSide,
}
const range = (scene) => ({ value: new T.Vector2(scene.fog?.near ?? 100, scene.fog?.far ?? 480) })
const add = (scene, g, m) => {
  const o = new T.Mesh(g, m)
  o.frustumCulled = false
  scene.add(o)
  return o
}
function quads(list, names) {
  // list: one flat row of numbers per quad, names: [attribute, size]..
  const g = new T.InstancedBufferGeometry(),
    n = names.reduce((s, q) => s + q[1], 0),
    buf = new T.InstancedInterleavedBuffer(new Float32Array(list.flat()), n)
  octagon(g)
  let o = 0
  for (const [k, s] of names) {
    g.setAttribute(k, new T.InterleavedBufferAttribute(buf, s, o))
    o += s
  }
  g.instanceCount = list.length
  return g
}
export function ash(scene, time, vents, title) {
  const r = random(88),
    list = [],
    n = title ? 32 : 30
  for (const [x, z, w, h] of vents)
    for (let i = 0; i < n; i++)
      list.push([
        x,
        h * 0.93,
        z,
        w * 0.108,
        h * (title ? 1.9 : 2.7),
        (i + 0.4 * r()) / n,
        r() * TAU,
        (r() * 5) | 0,
      ])
  add(
    scene,
    quads(list, [
      ['A', 4],
      ['B', 4],
    ]),
    new T.ShaderMaterial({
      ...over,
      uniforms: { puffs: { value: puffs() }, clock: time, fogRange: range(scene) },
      vertexShader: `
    attribute vec4 A,B;uniform float clock;uniform vec2 fogRange;varying vec2 q;flat varying vec4 way;flat varying vec4 say;${CUT}
    void main(){
      float t=fract(B.y+clock*.0155),up=1.-(1.-t)*(1.-t)*.35-.65*(1.-t);                    // quick at the mouth, slow above
      vec3 p=A.xyz+vec3(sin(B.z*3.)*A.w*(.35+t*1.5)+t*t*B.x*.50,up*B.x,cos(B.z*5.)*A.w*(.35+t*1.2));
      vec4 mv=viewMatrix*vec4(p,1.);float s=A.w*(2.3+8.8*t),a=B.z+(B.z>3.14?-1.:1.)*(t*1.7);vec2 u=vec2(cos(a),sin(a));q=cut(position,B.w);
      mv.xy+=mat2(u.x,u.y,-u.y,u.x)*q*s;
      vec2 l=normalize((mat3(viewMatrix)*vec3(-.78,.9,.62)).xy+vec2(0.,.3));
      way=vec4(dot(l,u),dot(l,vec2(-u.y,u.x)),-u.y,-u.x);                                   // to the sun, and down to the fire
      say=vec4(t,B.w,min(1.,t*14.)*(1.-smoothstep(.55,1.,t))*(1.-smoothstep(fogRange.x,fogRange.y,-mv.z)),0.);
      gl_Position=projectionMatrix*mv;
    }`,
      fragmentShader: `
    uniform sampler2D puffs;varying vec2 q;flat varying vec4 way,say;${PUFFS}
    void main(){
      vec4 p=puff(puffs,say.y,say.x*2.2,q);float a=min(1.,p.a*say.z*1.15);if(a<.004)discard;
      vec3 c=smoke(p,way.xy,vec3(.33,.255,.235),vec3(.30,.22,.26));
      float below=clamp(p.b*.75+dot(p.rg*2.-1.,way.zw)*1.25,0.,1.);
      c+=vec3(1.25,.27,.045)*below*exp(-say.x*6.5)+vec3(.9,.32,.06)*exp(-say.x*26.)+vec3(.24,.050,.018)*below*exp(-say.x*1.5);
      gl_FragColor=vec4(c*a,a);
    }`,
    })
  )
}
export function bombs(scene, time, vents, title) {
  const r = random(417),
    list = []
  for (const [x, z, w, h] of vents)
    for (let i = 0; i < (title ? 6 : 7); i++) {
      const a = r() * TAU,
        span = w * (0.35 + 0.75 * r()),
        peak = h * (0.45 + 0.75 * r())
      list.push([
        x,
        h * 0.99,
        z,
        h * (0.013 + 0.013 * r()),
        span * Math.sin(a),
        peak,
        span * Math.cos(a),
        r(),
        1 / (1.6 + Math.sqrt(peak) * 0.8),
      ])
    }
  add(
    scene,
    quads(list, [
      ['A', 4],
      ['B', 4],
      ['C', 1],
    ]),
    new T.ShaderMaterial({
      ...over,
      uniforms: { boil: { value: noise() }, clock: time, fogRange: range(scene) },
      vertexShader: `
    attribute vec4 A,B;attribute float C;uniform float clock;uniform vec2 fogRange;varying vec2 q;flat varying vec4 say;${CUT}
    void main(){
      vec2 e=cut(position,-1.);
      float t=fract(B.w+C*clock);vec3 way=vec3(B.x,B.y*(4.-8.*t),B.z);
      vec4 mv=viewMatrix*vec4(A.xyz+vec3(B.x*t,B.y*4.*t*(1.-t),B.z*t),1.);
      vec2 d=(mat3(viewMatrix)*way).xy;float l=length(d);d/=max(l,.001);
      float tail=A.w*3.+l*min(.16,t),wide=A.w*2.6;                                       // the trail is what it flew in the last moments
      q=vec2(e.x*2.6,(.5-e.y)*(tail+A.w*2.6)/A.w-1.3);say=vec4(t,B.w,(1.-smoothstep(fogRange.x,fogRange.y,-mv.z))*smoothstep(0.,.02,t)*(1.-smoothstep(.9,1.,t)),tail/A.w);
      mv.xy+=vec2(d.y,-d.x)*e.x*wide+d*((e.y-.5)*(tail+A.w*2.6)+A.w*1.3);
      gl_Position=projectionMatrix*mv;
    }`,
      fragmentShader: `
    uniform sampler2D boil;uniform float clock;varying vec2 q;flat varying vec4 say;
    void main(){
      float back=max(0.,q.y),v=back/say.w,n=texture2D(boil,vec2(q.x*.16+say.y,back*.05+clock*.7)).g;
      float r=length(vec2(q.x,min(q.y,0.))),ball=smoothstep(1.,.72,length(q)),glow=exp(-r*r*2.4);
      float tail=exp(-q.x*q.x*(1.6+3.*v))*(1.-v)*(.35+.9*n)*smoothstep(1.3,.9,abs(q.x));
      vec3 c=mix(vec3(1.7,.62,.10),vec3(.62,.07,.02),smoothstep(0.,.75,v))*tail+vec3(1.,.35,.05)*glow*.35*(1.-smoothstep(0.,.3,v));
      c=mix(c,mix(vec3(1.7,1.05,.28),vec3(.95,.20,.03),say.x),ball);
      gl_FragColor=vec4(c*say.z,max(ball,tail*.35)*say.z);
    }`,
    })
  )
}
export function veils(env) {
  // No air, so no wind: every grain leaves the mouth at one speed, climbs, and falls straight back in its own arc. G is what the karts feel.
  // A bell is all grains thrown at one angle: v runs along their flight, and what the mouth did a moment ago travels up and over with them
  const { rand, sites } = env,
    G = 4.6,
    N = 14,
    K = 12,
    pos = [],
    say = [],
    ix = [],
    ice = [],
    flight = (h) => Math.sqrt((8 * h) / G)
  for (const [x, y, z, h] of sites) {
    const s = rand()
    for (const [e, out, thick] of [
      [1, 0.05, 0.8],
      [0.97, 0.1, 0.42],
      [0.9, 0.17, 0.38],
      [0.79, 0.26, 0.32],
    ]) {
      // share of the height, where it comes down, how dense
      const H = h * e,
        o = pos.length / 4
      for (let j = 0; j <= K; j++)
        for (let i = 0; i <= N; i++) {
          pos.push(x, y, z, j / K)
          const w = (i / N) * TAU
          say.push(
            i / N,
            H * (1 + 0.055 * Math.sin(w * 2 + s * 40 + e * 9) + 0.05 * Math.sin(w * 3 + s * 17 - e * 30)),
            h * out * (1 + 0.16 * Math.sin(w * 3 + s * 23 + e * 20)),
            s + e * 3,
            thick,
            flight(H)
          )
        }
      for (let j = 0; j < K; j++)
        for (let i = 0; i < N; i++) {
          const q = o + j * (N + 1) + i
          ix.push(q, q + 1, q + N + 2, q, q + N + 2, q + N + 1)
        }
    }
    for (let i = 0; i < 64; i++) {
      const H = h * (0.7 + 0.34 * rand())
      ice.push([x, y, z, rand() * TAU, H, h * (0.03 + 0.27 * rand() * rand()), rand(), 1 / flight(H), rand()])
    }
  }
  const g = new T.BufferGeometry(),
    P = new T.InterleavedBuffer(new Float32Array(pos), 4),
    Q = new T.InterleavedBuffer(new Float32Array(say), 6)
  g.setAttribute('position', new T.InterleavedBufferAttribute(P, 3, 0))
  g.setAttribute('v', new T.InterleavedBufferAttribute(P, 1, 3))
  g.setAttribute('S', new T.InterleavedBufferAttribute(Q, 4, 0))
  g.setAttribute('D', new T.InterleavedBufferAttribute(Q, 2, 4))
  g.setIndex(ix)
  const far = '(1.-smoothstep(90.,400.,-mv.z))'
  add(
    env.scene,
    g,
    new T.ShaderMaterial({
      ...over,
      uniforms: { boil: { value: noise() }, time: env.time },
      vertexShader: `
    attribute float v;attribute vec4 S;attribute vec2 D;uniform float time;varying vec4 q;varying float a;
    void main(){
      float w=S.x*6.28318,r=S.y*.006+S.z*v;vec3 n=vec3(cos(w),0.,sin(w));
      vec4 mv=viewMatrix*vec4(position+n*r+vec3(0.,4.*S.y*v*(1.-v),0.),1.);
      // thin where the ring is wide, dense where the grains are slow: at the crown. Seen along the sheet there is more of it
      float edge=1.-abs(normalize((viewMatrix*vec4(n,0.)).xyz).z);
      a=D.x*min(1.1,.16/(.10+v)*.62/(.42+abs(1.-2.*v)))*(.45+.75*edge)*smoothstep(0.,.02,v)*smoothstep(1.,.80,v)*${far};
      q=vec4(S.x,v,time/D.y-v,S.w);gl_Position=mv.z<-400.?vec4(2.,2.,2.,1.):projectionMatrix*mv;      // too far to see: not drawn
    }`,
      fragmentShader: `
    uniform sampler2D boil;varying vec4 q;varying float a;
    void main(){
      float n=texture2D(boil,vec2(q.x*3.+q.w,q.z*1.1)).g*.55+texture2D(boil,vec2(q.x*9.-q.w,q.z*2.3)).r*.45,line=texture2D(boil,vec2(q.x*22.,q.z*.7+q.w)).g;
      float al=a*smoothstep(.26,.74,n*.72+line*.34-.10*q.y);if(al<.004)discard;
      vec3 c=mix(vec3(.34,.60,.84),vec3(.92,.98,1.),smoothstep(.30,.72,n*.6+line*.45));
      gl_FragColor=vec4(c*al,al);
    }`,
    })
  )
  // Glitter: grains of ice that turn as they fly and flash when a face meets the sun
  add(
    env.scene,
    quads(ice, [
      ['A', 4],
      ['B', 4],
      ['C', 1],
    ]),
    new T.ShaderMaterial({
      ...over,
      uniforms: { time: env.time },
      vertexShader: `
    attribute vec4 A,B;attribute float C;uniform float time;varying vec2 q;flat varying float a;
    void main(){
      float v=fract(B.z+time*B.w);vec4 mv=viewMatrix*vec4(A.xyz+vec3(cos(A.w)*B.y*v,4.*B.x*v*(1.-v),sin(A.w)*B.y*v),1.);
      a=pow(max(0.,sin(time*(1.6+2.6*C)+C*90.)),9.)*smoothstep(0.,.06,v)*smoothstep(1.,.9,v)*${far};
      mv.xy+=position.xy*(.55+.9*C)*max(1.,-mv.z/75.)*step(.01,a);q=position.xy*2.;gl_Position=projectionMatrix*mv;
    }`,
      fragmentShader: `varying vec2 q;flat varying float a;
    void main(){vec2 p=abs(q);float l=(max(0.,1.-length(q)*3.2)+.75*max(0.,1.-p.x*14.)*(1.-p.y)*(1.-p.y)+.75*max(0.,1.-p.y*14.)*(1.-p.x)*(1.-p.x))*a;gl_FragColor=vec4(vec3(.85,.96,1.)*l*1.5,l*.5);}`,
    })
  )
}
