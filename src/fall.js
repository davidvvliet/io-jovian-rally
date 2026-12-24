// The great one of the first lap on its way down. It is ice, and it comes out of the sky ahead, straight at the ground beside the start: so it does not wander across the sky, it stands
// over its place and grows. First a star, already there while the lamps count down, in the last half second a lump that turns, in the full sun, and the fine ice it sheds shines round it as all
// ice dust does with the sun behind it. No tail: there is no air to blow one. Then the flash, for two or three pictures, and only where it struck.
//   at(left,o)          where it is `left` seconds before it strikes
//   new Fall(scene,c)   one mesh, one draw call.  draw(left)  left < 0: seconds since it struck.  light(left): how strongly it lights the ground and the karts
import * as T from 'three'
import { GREAT } from './callisto-book.js'
import { SUN } from './callisto.js'
const RISE = 0.25,
  { sin, cos, hypot, exp, max } = Math,
  long = hypot(1, RISE)
export const COME = { x: sin(GREAT.a) / long, y: RISE / long, z: -cos(GREAT.a) / long, fast: 260, size: 4.2 } // the way to where it comes from, m/s, m from its middle to its edge
export class Fall {
  constructor(scene, c) {
    this.scene = scene
    this.y = c.land(GREAT.x, GREAT.z) + 1
    this.o = { x: 0, y: 0, z: 0 }
    const g = new T.BufferGeometry(),
      P = [],
      K = []
    for (const k of [0, 1])
      for (const [x, y] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ]) {
        P.push(x, y, 0)
        K.push(k)
      }
    g.setAttribute('position', new T.Float32BufferAttribute(P, 3))
    g.setAttribute('kind', new T.Float32BufferAttribute(K, 1))
    g.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7])
    this.u = {
      at: { value: new T.Vector3() },
      left: { value: 9 },
      sun: { value: new T.Vector3(...SUN) },
      calm: { value: 0 },
    }
    this.mesh = new T.Mesh(
      g,
      new T.ShaderMaterial({
        uniforms: this.u,
        transparent: true,
        depthWrite: false,
        premultipliedAlpha: true,
        blending: T.CustomBlending,
        blendSrc: T.OneFactor,
        blendDst: T.OneMinusSrcAlphaFactor,
        vertexShader: `uniform vec3 at,sun;uniform float left;attribute float kind;varying vec4 h;varying vec3 beam;
      void main(){
        vec4 v=viewMatrix*vec4(at,1.);float far=max(1.,-v.z),R=max(${COME.size.toFixed(1)},far*.0021),big=kind<.5?R*9.:29.;
        // the flash burns before its own crater, or the rim would cut it off
        if(kind>.5)v.xyz*=max(.2,1.-22./far);
        v.xy+=position.xy*big;h=vec4(position.xy,kind,R/far);beam=normalize(mat3(viewMatrix)*sun);
        gl_Position=v.z>-2.||(kind<.5?left<=0.:left>0.||left<-.09)?vec4(2.,2.,2.,1.):projectionMatrix*v;
      }`,
        fragmentShader: `uniform float left,calm;varying vec4 h;varying vec3 beam;
      float dice(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
      float two(vec2 p){vec2 i=floor(p),f=p-i;f*=f*(3.-2.*f);return mix(mix(dice(i),dice(i+vec2(1.,0.)),f.x),mix(dice(i+vec2(0.,1.)),dice(i+1.),f.x),f.y);}
      void main(){
        float r=length(h.xy);if(r>1.)discard;
        if(h.z>.5){                                                           // the flash
          float b=-left,k=(1.-smoothstep(.034,.085,b))*(1.-.7*calm),a=k*min(1.,1.5*exp(-r*r*5.))*(1.-smoothstep(.7,1.,r));
          gl_FragColor=vec4(vec3(1.35,1.27,1.12)*a,a);return;
        }
        // The lump: turned slowly, never round, with hollows
        float turn=left*1.3,s=sin(turn),c=cos(turn),q=r*9.,px=fwidth(q),th=atan(h.y,h.x);vec2 p=h.xy*9.,d=mat2(c,s,-s,c)*p;float to=atan(d.y,d.x);
        float edge=.90+.12*sin(to*2.+.7)+.07*sin(to*3.+2.)+.04*sin(to*7.),in_=1.-smoothstep(edge-px,edge+px,q);
        vec3 n=normalize(vec3(p/edge,sqrt(max(.02,1.-q*q/edge/edge))));float dent=two(d*2.1+4.)+.5*two(d*4.7);n=normalize(n+vec3(dFdx(dent),dFdy(dent),0.)/max(px,1e-4)*-.32);
        // Clean ice lets the light through: bright all over, brightest at its rim, and dull only in its hollows
        vec3 lump=mix(vec3(.62,.70,.80),vec3(1.25,1.2,1.1),smoothstep(.35,1.05,dent))+vec3(1.9,1.6,1.2)*pow(q/edge,4.)*(.6+.4*max(0.,dot(n,beam)));
        // Around it what it sheds: dense close by, brighter on the side of the sun
        float side=.72+.28*dot(h.xy/max(r,1e-3),normalize(beam.xy+1e-4)),star=1.-smoothstep(.002,.02,h.w),near=1.-smoothstep(.15,1.6,left);
        float out_=max(0.,q-edge),veil=(.95*exp(-out_*1.5)+(.26+.34*near)*exp(-out_*.50)*side)*(1.-smoothstep(.45,1.,r));
        vec3 glow=mix(vec3(1.,.97,.92),vec3(1.12,.92,.66),smoothstep(0.,4.,out_))*veil*(1.+.7*near);
        vec3 col=mix(glow,mix(lump,vec3(1.35),max(star,.18)),in_);float a=max(in_,min(1.,veil*.8));
        gl_FragColor=vec4(col,a);
        #include <colorspace_fragment>
      }`,
      })
    )
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 12
    this.mesh.name = 'great fall'
    scene.add(this.mesh)
    this.warm = 3
  }
  at(left, o = this.o) {
    const d = max(0, left) * COME.fast
    o.x = GREAT.x + COME.x * d
    o.y = this.y + COME.y * d
    o.z = GREAT.z + COME.z * d
    return o
  }
  light(left) {
    return left <= 0 || left > 2.4 ? 0 : 2.3 * exp(-left * 2.5) * (1 - exp((left - 2.4) * 4))
  }
  draw(left, calm) {
    const on = left > -0.09,
      m = this.mesh
    m.visible = on || this.warm > 0
    if (this.warm > 0) this.warm--
    if (!on) return
    const p = this.at(left)
    this.u.at.value.set(p.x, p.y + (left <= 0 ? 4 : 0), p.z)
    this.u.left.value = left
    this.u.calm.value = calm
  }
  dispose() {
    this.scene.remove(this.mesh)
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
  }
}
