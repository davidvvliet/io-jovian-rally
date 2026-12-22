// Smoke and vapour far from the road. Everything here is a function of the clock of its course.
//   ash(scene,time,vents,title)     a dark column over every volcano, red from below. vents: [x,z,r,h]
//   bombs(scene,time,vents,title)   a few big bombs from each, with a glowing trail
//   veils(env)                      Europa's geysers: tall thin curtains of vapour that bend over at the top. env.sites: [x,y,z,h]
import * as T from 'three'
import { random, TAU } from './mesh.js'
import { puffs, PUFFS } from './puffs.js'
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
  g.setAttribute(
    'position',
    new T.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)
  )
  g.setIndex([0, 1, 2, 0, 2, 3])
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
    attribute vec4 A,B;uniform float clock;uniform vec2 fogRange;varying vec2 q;flat varying vec4 way;flat varying vec4 say;
    void main(){
      float t=fract(B.y+clock*.0155),up=1.-(1.-t)*(1.-t)*.35-.65*(1.-t);                    // quick at the mouth, slow above
      vec3 p=A.xyz+vec3(sin(B.z*3.)*A.w*(.35+t*1.5)+t*t*B.x*.50,up*B.x,cos(B.z*5.)*A.w*(.35+t*1.2));
      vec4 mv=viewMatrix*vec4(p,1.);float s=A.w*(2.3+8.8*t),a=B.z+(B.z>3.14?-1.:1.)*(t*1.7);vec2 u=vec2(cos(a),sin(a));
      mv.xy+=mat2(u.x,u.y,-u.y,u.x)*position.xy*s;q=position.xy;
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
    attribute vec4 A,B;attribute float C;uniform float clock;uniform vec2 fogRange;varying vec2 q;flat varying vec4 say;
    void main(){
      float t=fract(B.w+C*clock);vec3 way=vec3(B.x,B.y*(4.-8.*t),B.z);
      vec4 mv=viewMatrix*vec4(A.xyz+vec3(B.x*t,B.y*4.*t*(1.-t),B.z*t),1.);
      vec2 d=(mat3(viewMatrix)*way).xy;float l=length(d);d/=max(l,.001);
      float tail=A.w*3.+l*min(.16,t),wide=A.w*2.6;                                       // the trail is what it flew in the last moments
      q=vec2(position.x*2.6,(.5-position.y)*(tail+A.w*2.6)/A.w-1.3);say=vec4(t,B.w,(1.-smoothstep(fogRange.x,fogRange.y,-mv.z))*smoothstep(0.,.02,t)*(1.-smoothstep(.9,1.,t)),tail/A.w);
      mv.xy+=vec2(d.y,-d.x)*position.x*wide+d*((position.y-.5)*(tail+A.w*2.6)+A.w*1.3);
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
  const { rand, sites } = env,
    pos = [],
    say = [],
    ix = [],
    K = 16
  for (const [x, y, z, h] of sites)
    for (let k = 0; k < 4; k++) {
      const a = rand() * TAU,
        s = rand(),
        tall = h * (k < 2 ? 1 : 0.55 + 0.3 * rand()),
        lean = h * (0.05 + 0.16 * rand()) * (k < 2 ? 1 : 1.5)
      for (let i = 0; i <= K; i++)
        for (const u of [-1, 1]) {
          pos.push(x, y, z, i / K)
          say.push(u * (k < 2 ? 1 : 1.4), a, s, tall, lean)
        }
      for (let i = 0; i < K; i++) {
        const o = pos.length / 4 - (K + 1) * 2 + i * 2
        ix.push(o, o + 1, o + 3, o, o + 3, o + 2)
      }
    }
  const g = new T.BufferGeometry(),
    P = new T.InterleavedBuffer(new Float32Array(pos), 4),
    S = new T.InterleavedBuffer(new Float32Array(say), 5)
  g.setAttribute('position', new T.InterleavedBufferAttribute(P, 3, 0))
  g.setAttribute('v', new T.InterleavedBufferAttribute(P, 1, 3))
  g.setAttribute('S', new T.InterleavedBufferAttribute(S, 4, 0))
  g.setAttribute('lean', new T.InterleavedBufferAttribute(S, 1, 4))
  g.setIndex(ix)
  add(
    env.scene,
    g,
    new T.ShaderMaterial({
      ...over,
      uniforms: { boil: { value: noise() }, time: env.time },
      vertexShader: `
    attribute float v,lean;attribute vec4 S;uniform float time;varying vec4 q;
    // v is time of flight: grains leave at one speed, slow down and come over the top
    vec3 at(float v){float f=v/.80,sway=sin(time*.35+S.z*20.+v*2.)*.012*v;return vec3(cos(S.y)*(lean*v*v+S.w*sway),S.w*(1.-(1.-f)*(1.-f)),sin(S.y)*(lean*v*v+S.w*sway));}
    void main(){
      vec3 p=at(v),d=at(v+.02)-at(v-.02);vec4 mv=viewMatrix*vec4(position+p,1.);d=mat3(viewMatrix)*d;
      vec3 s=normalize(cross(d,mv.xyz));mv.xyz+=s*S.x*S.w*(.016+.12*v*v+.05*v);
      q=vec4(sign(S.x),v,S.z,(1.-smoothstep(90.,400.,-mv.z))*(abs(S.x)>1.1?.55:1.));gl_Position=projectionMatrix*mv;
    }`,
      fragmentShader: `
    uniform sampler2D boil;uniform float time;varying vec4 q;
    void main(){
      float x=q.x,v=q.y,t=time*.16;
      vec2 a=texture2D(boil,vec2(x*.16*(.4+v)+q.z,v*.55-t)).rg,b=texture2D(boil,vec2(x*.34*(.4+v)-q.z*3.,v*1.5-t*2.1)).rg;
      float edge=1.-x*x,n=a.g*.6+b.g*.4,veil=smoothstep(.30,.86,n+.24*(1.-v)*edge)*edge*(.4+.6*edge);
      float al=veil*(1.-smoothstep(.62,1.,v+(b.r-.5)*.3))*mix(.72,.46,smoothstep(0.,.5,v))*smoothstep(0.,.03,v)*q.w;if(al<.004)discard;
      vec3 c=mix(vec3(.30,.55,.80),vec3(.90,.97,1.),smoothstep(.25,.8,n*.8+x*.18+.1));
      gl_FragColor=vec4(c*al,al);
    }`,
    })
  )
}
