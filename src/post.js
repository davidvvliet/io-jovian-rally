// Finishing pass over the drawn frame: glow around lava, jets and lamps, speed blur
// at the screen edges while boosting, and a light grade. The scene still draws straight
// to the canvas, with its own antialiasing. We copy that, so no material has to change.
//   const post=new Post(gl)                        once
//   post.draw({glow:1,rush:0})                     after gl.render(scene,cam)
//   post.on=false                                  skips everything
import * as T from 'three'
import { HEAT, PRESS, BEAT, noise } from './effects.js'
// What the last step makes of colour c and light b around it: glow on top, and colour a little fuller. No dark corners, no brown veil
export const GRADE =
  'vec3 grade(vec3 c,vec3 b){c=1.-(1.-c)*(1.-min(b,vec3(.9)));float l=dot(c,vec3(.3,.59,.11));return clamp(mix(vec3(l),c,1.14),0.,1.);}vec3 haze(sampler2D near,sampler2D wide,vec2 v,float glow){return (texture2D(near,v).rgb*.95+texture2D(wide,v).rgb*1.1)*glow;}'
const VERT = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}'
const pass = (uniforms, body) =>
  new T.ShaderMaterial({
    uniforms,
    depthTest: false,
    depthWrite: false,
    vertexShader: VERT,
    fragmentShader: 'varying vec2 v;uniform sampler2D map;uniform vec2 px;' + body,
  })
const target = () => new T.WebGLRenderTarget(1, 1, { depthBuffer: false, generateMipmaps: false })
export class Post {
  constructor(gl) {
    this.gl = gl
    this.on = true
    this.w = this.h = 0
    this.fine = this.was = 1
    this.scene = new T.Scene()
    this.cam = new T.Camera()
    this.quad = new T.Mesh(new T.PlaneGeometry(2, 2))
    this.quad.frustumCulled = false
    this.scene.add(this.quad)
    const u = () => ({ map: { value: null }, px: { value: new T.Vector2() } })
    // Only light sources reach a full channel and still have colour: lava, jets, lamps.
    // Sand, ice, white and orange paint stop short of one or the other.
    this.pick = pass(
      u(),
      `
      vec3 bright(vec2 o){vec3 c=texture2D(map,v+o*px).rgb;
        float hi=max(c.r,max(c.g,c.b)),lo=min(c.r,min(c.g,c.b)),l=dot(c,vec3(.3,.59,.11));
        return c*smoothstep(.93,1.,hi)*smoothstep(.36,.6,l)*mix(.03,1.,smoothstep(.15,.5,(hi-lo)/hi));}
      void main(){gl_FragColor=vec4((bright(vec2(-1.,-1.))+bright(vec2(1.,-1.))+bright(vec2(-1.,1.))+bright(vec2(1.,1.)))*.25,1.);}`
    )
    this.soft = pass(
      u(),
      `
      void main(){vec3 c=texture2D(map,v).rgb*.227;
        c+=(texture2D(map,v+px*1.385).rgb+texture2D(map,v-px*1.385).rgb)*.316;
        c+=(texture2D(map,v+px*3.231).rgb+texture2D(map,v-px*3.231).rgb)*.0703;
        gl_FragColor=vec4(c,1.);}`
    )
    this.mix = pass(
      {
        ...u(),
        near: { value: null },
        wide: { value: null },
        glow: { value: 1 },
        rush: { value: 0 },
        heat: HEAT,
        press: PRESS,
        boil: { value: noise() },
        time: BEAT,
      },
      `
      uniform sampler2D near,wide;uniform float glow,rush;${GRADE}
      uniform sampler2D boil;uniform vec4 heat,press;uniform float time;
      void main(){
        vec2 at=v;float ring=0.;
        if(press.w>.01){                                                                     // pressed air: it bends what lies behind it, and its edge catches the light
          vec2 s=vec2(textureSize(map,0)),h=(v-press.xy)*vec2(s.x/s.y,1.);float l=length(h),e=(l-press.z)/(.010+press.z*.085);
          if(abs(e)<2.6){ring=exp(-e*e)*press.w*(.40+1.15*texture2D(boil,h/max(l,.001)*.31+press.z*.4).r);at+=h/max(l,.001)*vec2(s.y/s.x,1.)*e*ring*.055;ring*=e>0.?1.:1.+1.5*e;}                       // light on the edge in front, a shade behind it, and nowhere quite the same
        }
        if(heat.w*rush>.01){                                                                 // hot air behind the player's flames
          vec2 s=vec2(textureSize(map,0)),h=(v-heat.xy)*vec2(s.x/s.y,1.)/heat.z;float k=exp(-dot(h,h)*1.1)*heat.w;
          if(k>.03)at+=(texture2D(boil,h*vec2(.55,.28)-vec2(0.,time*1.9)).rg-.5)*vec2(s.y/s.x,1.)*heat.z*k*.075;
        }
        #define v at
        vec2 d=v-vec2(.5,.6);float r=length(d*vec2(1.,.8));
        vec3 c=texture2D(map,v).rgb;
        float k=0.;                    // the road ahead stays sharp
        if(k>.004){float j=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))));vec3 s=c;
          for(int i=0;i<6;i++)s+=texture2D(map,v-d*k*.085*(float(i)+j)/6.).rgb;c=s/7.;}
        c=grade(c,haze(near,wide,v,glow));c=c*(1.+.38*ring)+vec3(.62,.80,1.)*max(ring,0.)*.07;
        gl_FragColor=vec4(c,1.);}`
    )
    this.rt = [0, 1, 2, 3, 4].map(target)
  }
  size() {
    const { width: w, height: h } = this.gl.domElement
    if (w === this.w && h === this.h && this.fine === this.was) return
    this.was = this.fine
    this.w = w
    this.h = h
    this.copy?.dispose()
    this.copy = new T.FramebufferTexture(w, h)
    this.copy.minFilter = this.copy.magFilter = T.LinearFilter
    this.rt.forEach((t, i) => {
      const n = [4, 8, 8, 24, 24][i] * this.fine
      t.setSize(Math.max(1, (w / n) | 0), Math.max(1, (h / n) | 0))
    })
  }
  run(mat, map, to, x = 0, y = 0) {
    mat.uniforms.map.value = map
    mat.uniforms.px.value.set(x, y)
    this.quad.material = mat
    this.gl.setRenderTarget(to)
    this.gl.render(this.scene, this.cam)
  }
  draw({ glow = 1, rush = 0 } = {}, to = null) {
    if (!this.on) return
    this.size()
    const [a, b, c, d, e] = this.rt,
      { gl, copy, w, h } = this
    gl.copyFramebufferToTexture(copy)
    this.run(this.pick, copy, a, this.fine / w, this.fine / h)
    this.run(this.soft, a.texture, b, 1 / a.width, 0)
    this.run(this.soft, b.texture, c, 0, 1 / b.height)
    this.run(this.soft, c.texture, d, 1.6 / c.width, 0)
    this.run(this.soft, d.texture, e, 0, 1 / d.height)
    this.run(this.soft, e.texture, d, 1 / d.width, 0)
    this.run(this.soft, d.texture, e, 0, 1 / d.height)
    const m = this.mix.uniforms
    m.near.value = c.texture
    m.wide.value = e.texture
    m.glow.value = glow
    m.rush.value = rush
    this.run(this.mix, copy, to)
  }
  dispose() {
    this.copy?.dispose()
    this.rt.forEach((t) => t.dispose())
    for (const m of [this.pick, this.soft, this.mix]) m.dispose()
    this.quad.geometry.dispose()
  }
}
