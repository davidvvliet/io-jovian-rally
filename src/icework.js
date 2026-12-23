// THE BROKEN BLOCKS ALONG THE WAYS ON THE ICE, AND THE SNOW OF THE LANDING
//   new Icework(ocean)        .draw(time,p,d) before every picture      .slam(p,time) the geyser has set one down
import * as T from 'three'
import { random, TAU } from './mesh.js'
import { Pile, ICE, BLOCK, shard } from './deep.js'
import { crests } from './iceways.js'
export class Icework {
  constructor(o) {
    const { c, view } = (this.o = o),
      r = random(311),
      group = (this.group = new T.Group())
    // ---- the broken blocks along the ways on the ice
    // Those of the ledge go with the shelf, and none is drawn that is far away
    const face = o.mat(
      ICE + 'void main(){vec3 c=clear(.10,1.08);gl_FragColor=vec4(murk(c,at),1.);}',
      { side: T.FrontSide },
      BLOCK
    )
    this.rocks = c.road.routes.list
      .filter((w) => !w.d.under && w.kind !== 'catch')
      .map((w) => {
        const P = new Pile(0.2)
        crests(c, w, P)
        const m = new T.Mesh(P.mesh(), face)
        m.frustumCulled = false
        m.layers.set(1)
        group.add(m)
        return { m, from: w.from - 330, to: w.to + 30, shelf: w.id === 'ledge' }
      })
    // ---- the wall on the right where the ledge comes back to the road, as far as the pipe: a row of low blocks. There was only snow to see, and everybody leaned on it (reach.mjs: how far out a kart comes)
    {
      const P = new Pile(0.2),
        q = random(1466),
        K = [
          [1445, 20.8],
          [1448, 19.2],
          [1452, 18.6],
          [1458, 18.6],
          [1462, 18.4],
          [1467, 17.8],
          [1470, 17.4],
          [1473, 16.8],
          [1476, 16.1],
          [1479, 16.2],
          [1483, 17.5],
        ],
        x = (s) => {
          let i = 1
          while (i < K.length - 1 && K[i][0] < s) i++
          const [a, b] = K[i - 1],
            [d, e] = K[i]
          return b + ((e - b) * (s - a)) / (d - a)
        }
      for (let s = 1445; s < 1482.5;) {
        const l = 1.5 + 1.1 * q(),
          a = c.at(s, x(s)),
          b = c.at(s + l, x(s + l)),
          m = Math.hypot(b.x - a.x, b.z - a.z) || 1,
          t = (q() - 0.5) * 0.16,
          dx = (b.x - a.x) / m,
          dz = (b.z - a.z) / m,
          X = [-dz * Math.cos(t) + dx * Math.sin(t), 0, dx * Math.cos(t) + dz * Math.sin(t)],
          o = [(a.x + b.x) / 2, 0, (a.z + b.z) / 2],
          h = 1.5 + 0.5 * q()
        o[1] = c.ground(o[0], o[2]) + 0.32 - 0.45 + h / 2
        P.add(
          shard(q, [0.85 + 0.3 * q(), h, m * 1.06], 3, 0.1),
          X,
          [0, 1, 0],
          [X[2], 0, -X[0]],
          o,
          o[1] + 11,
          q() * 40
        )
        s += l
      }
      const m = new T.Mesh(P.mesh(), face)
      m.frustumCulled = false
      m.layers.set(1)
      group.add(m)
      this.rocks.push({ m, from: 1445 - 330, to: 1483 + 30 })
    }
    // ---- the landing after the flight: a wall of snow that runs out in a ring, and a crown that stands up behind the kart
    {
      const N = 84,
        k = new Float32Array(N * 4)
      for (let i = 0; i < N; i++) {
        const crown = i >= 52
        k.set(
          [
            crown ? r() * TAU : Math.PI + (((i + r() * 0.8) / 52) * 2 - 1) * 1.75,
            crown ? -1 - r() : r(),
            r(),
            r(),
          ],
          i * 4
        )
      }
      const f = new T.InstancedBufferGeometry()
      f.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
      f.setIndex([0, 1, 2, 0, 2, 3])
      f.setAttribute('k', new T.InstancedBufferAttribute(k, 4))
      f.instanceCount = N
      this.blow = { at: { value: new T.Vector4() }, go: { value: new T.Vector2() }, g: { value: 9 } }
      this.snow = new T.Mesh(
        f,
        new T.ShaderMaterial({
          uniforms: Object.assign(this.blow, { puff: o.u.puff }),
          transparent: true,
          depthWrite: false,
          vertexShader: `attribute vec4 k;uniform vec4 at;uniform vec2 go;uniform float g;varying vec2 uv_;varying float a,l;
        void main(){float crown=step(k.y,-.5),u=1.-exp(-g*(2.4+1.6*k.z)),R=(9.+9.*k.z)*u;vec3 o=at.xyz;
          o+=mix(vec3((go.x*cos(k.x)-go.y*sin(k.x))*R,.4+1.3*u*k.w,(go.y*cos(k.x)+go.x*sin(k.x))*R),vec3(cos(k.x)*2.6*u-go.x*3.*k.z,(3.+8.*k.z)*u-1.6*g*g,sin(k.x)*2.6*u-go.y*3.*k.z),crown);o.xz+=go*(crown>.5?-1.5:1.)*u;
          float w=(1.+2.6*u)*(.7+.7*k.w),r=k.x*3.+g*(k.w-.5)*1.5;vec3 v=normalize(cameraPosition-o),X=normalize(cross(vec3(0.,1.,0.),v)),Y=cross(v,X);vec2 p=mat2(cos(r),sin(r),-sin(r),cos(r))*position.xy*w;
          uv_=(position.xy*.5+.5+vec2(step(.5,fract(k.w*7.)),step(.5,fract(k.z*5.))))*.5;l=.80+.28*position.y;a=smoothstep(0.,.05,g)*(1.-smoothstep(.5,1.7,g+.5*k.w))*smoothstep(2.5,7.,distance(o,cameraPosition));
          gl_Position=projectionMatrix*viewMatrix*vec4(o+X*p.x+Y*p.y,1.);}`,
          fragmentShader:
            'uniform sampler2D puff;varying vec2 uv_;varying float a,l;void main(){vec4 P=texture2D(puff,uv_);float k=P.a*a;if(k<.01)discard;gl_FragColor=vec4(mix(vec3(.52,.68,.84),vec3(1.,.99,.96),clamp(P.r*l,0.,1.)),k*.92);}',
        })
      )
      this.snow.frustumCulled = false
      this.snow.renderOrder = 12
      this.snow.layers.set(1)
      this.snow.visible = false
      view.scene.add(this.snow)
    }
    view.scene.add(group)
  }
  slam(p, time) {
    this.blow.at.value.set(p.x, p.y - 0.3, p.z, 0)
    this.blow.go.value.set(Math.sin(p.a), -Math.cos(p.a))
    this.since = time
  }
  // Called before every picture, whether the shelf is there or not
  draw(time, p, d) {
    const b = time - (this.since ?? -9)
    this.blow.g.value = b
    this.snow.visible = (b >= 0 && b < 2.2) || this.o.warm > 0
    const L = this.o.c.len
    for (const R of this.rocks)
      R.m.visible =
        this.o.warm > 0 || (!(R.shelf && this.o.shelf.sunk) && (((d - R.from) % L) + L) % L < R.to - R.from)
  }
}
