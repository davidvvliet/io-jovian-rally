// What stands still while one flies past it: a little grit over the road, a few lines of dust beside it, and studs along both edges. Felt, not seen.
// Lines and grit are one draw call, their place is a hash in a box that wraps round the camera, so nothing is moved on the processor.
//   const wind=new Wind(scene,course)     wind.draw(cam,p,power,course,lines of the picture)     power 0..1, 0 hides it
import * as T from 'three'
import { clamp, random } from './mesh.js'
const { sin, cos, hypot, max } = Math
const DUST = [0xf0dca6, 0xe9f6ff, 0xd9cfc0, 0xcfc4b4, 0x9fe6df, 0xffb27a, 0xcfd8e6]
const LAMP = [0xff9d2a, 0x58c8ff, 0xb48cff, 0xffd05a, 0x49ffd0, 0xff7a2a, 0x5fe4ff]
const BOX = [52, 7, 52],
  LINES = 30,
  GRIT = 90
export class Wind {
  constructor(scene, c) {
    const r = random(77 + c.id),
      n = LINES + GRIT,
      seed = new Float32Array(n * 4),
      kind = new Float32Array(n)
    for (let i = 0; i < n; i++) {
      seed.set([r(), r(), r(), r()], i * 4)
      kind[i] = i < LINES ? 1 : 0
    }
    const g = (this.geo = new T.InstancedBufferGeometry())
    g.setAttribute(
      'position',
      new T.BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 0, 1, 0, 1, 1, 0]), 3)
    )
    g.setIndex([0, 1, 2, 2, 1, 3])
    g.setAttribute('seed', new T.InstancedBufferAttribute(seed, 4))
    g.setAttribute('kind', new T.InstancedBufferAttribute(kind, 1))
    g.instanceCount = n
    const dust = new T.Color(DUST[c.id] ?? 0xd8d2c4)
    this.u = {
      mid: { value: new T.Vector3() },
      vel: { value: new T.Vector3() },
      plane: { value: new T.Vector3() },
      home: { value: new T.Vector4() },
      power: { value: 0 },
      pixel: { value: 0.001 },
      dust: { value: dust.convertLinearToSRGB() },
    }
    this.mat = new T.ShaderMaterial({
      uniforms: this.u,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      vertexShader: `attribute vec4 seed;attribute float kind;uniform vec3 mid,vel,plane;uniform vec4 home;uniform float power,pixel;varying float vA;varying float vK;
        void main(){
          vec3 box=vec3(${BOX.map((x) => x.toFixed(1)).join()});
          vec3 p=(seed.xyz-.5)*box;
          p.xz=mod(p.xz-mid.xz+box.xz*.5,box.xz)-box.xz*.5+mid.xz;
          float high=mix(.06+1.1*seed.y*seed.y,.9+5.2*seed.y,kind);
          p.y=plane.x+dot(p.xz-mid.xz,plane.yz)+high;
          vec2 off=p.xz-home.xy;float side=abs(dot(off,vec2(-home.w,home.z)));          // metres beside the way the kart takes
          vec3 way=vel*mix(.017,.068,kind)*(.6+.8*seed.w);
          vec3 q=p+way*(position.x-.5);
          vec4 mvPosition=viewMatrix*vec4(q,1.);
          vec3 d=mat3(viewMatrix)*vel;float far=-mvPosition.z;
          vec2 run=d.xy*far+mvPosition.xy*d.z,across=normalize(vec2(-run.y,run.x)+1e-5);   // at right angles to the way it runs over the picture
          float thick=max(mix(.013+.02*seed.w,.012,kind),pixel*far*mix(.9,.75,kind));
          mvPosition.xy+=across*position.y*thick;
          vK=position.x;
          vA=power*smoothstep(1.2,3.4,far)*(1.-smoothstep(17.,25.,length(p.xz-mid.xz)))*mix(.45*smoothstep(1.3,2.4,side),.20*smoothstep(4.2,7.5,side+max(0.,high-3.)*1.4)*step(.3,power+.3*seed.w),kind);
          gl_Position=projectionMatrix*mvPosition;
          if(vA<.004)gl_Position=vec4(2.,2.,2.,1.);
        }`,
      fragmentShader: `uniform vec3 dust;varying float vA,vK;void main(){gl_FragColor=vec4(dust,vA*smoothstep(0.,.35,vK)*smoothstep(1.,.55,vK));}`,
    })
    this.mesh = new T.Mesh(g, this.mat)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 13
    this.mesh.visible = false
    this.mesh.userData.raw = true
    scene.add(this.mesh)
    this.studs(scene, c)
  }
  // Low studs with a reflector on both faces, every twelve metres inside the edge line. They give the road its beat
  studs(scene, c) {
    const V = [],
      C = [],
      lamp = new T.Color(LAMP[c.id] ?? 0xffe7b0).multiplyScalar(0.62),
      body = new T.Color(0x2a2c31),
      top = new T.Color(0x8b8e94)
    const face = (col, ...p) => {
      for (const i of [0, 1, 2, 0, 2, 3]) {
        V.push(...p[i])
        C.push(col.r, col.g, col.b)
      }
    }
    const w = 0.09,
      l = 0.15,
      a = 0.055,
      b = 0.085,
      h = 0.055,
      F = [
        [-w, 0, l],
        [w, 0, l],
        [a, h, b],
        [-a, h, b],
      ],
      B = [
        [w, 0, -l],
        [-w, 0, -l],
        [-a, h, -b],
        [a, h, -b],
      ]
    face(lamp, ...F)
    face(lamp, ...B)
    face(top, [-a, h, b], [a, h, b], [a, h, -b], [-a, h, -b])
    face(body, [w, 0, l], [w, 0, -l], [a, h, -b], [a, h, b])
    face(body, [-w, 0, -l], [-w, 0, l], [-a, h, b], [-a, h, -b])
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(V, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(C, 3))
    g.computeVertexNormals()
    const spots = []
    for (let s = 3; s < c.len - 2; s += 12)
      for (const q of [-1, 1]) {
        if (c.jumps.some((j) => s > j.s - 12 && s < j.s + 7)) continue
        spots.push(c.at(s, q * (c.road.half(s) - 0.32)))
      }
    const m = new T.InstancedMesh(g, new T.MeshBasicMaterial({ vertexColors: true }), spots.length),
      M = new T.Matrix4(),
      e = new T.Euler(0, 0, 0, 'YXZ')
    spots.forEach((p, i) => {
      e.y = -p.a
      M.makeRotationFromEuler(e).setPosition(p.x, p.y + 0.035, p.z)
      m.setMatrixAt(i, M)
    })
    m.frustumCulled = false
    scene.add(m)
  }
  draw(cam, p, power, c, lines) {
    const on = power > 0.02
    this.mesh.visible = on
    if (!on) return
    const u = this.u,
      y = -cam.rotation.y,
      fx = sin(y),
      fz = -cos(y),
      x = cam.position.x + 17 * fx,
      z = cam.position.z + 17 * fz
    const lane = p.side || 0,
      g = c.floor(lane, x, z) + 0.32,
      a = c.floor(lane, x + 12 * fx, z + 12 * fz) + 0.32,
      b = c.floor(lane, x - 12 * fx, z - 12 * fz) + 0.32,
      k = (a - b) / 24
    u.mid.value.set(x, 0, z)
    u.plane.value.set((g * 2 + a + b) / 4, k * fx, k * fz)
    u.vel.value.set(p.vx, p.vy * 0.3 || 0, p.vz)
    const v = max(1, hypot(p.vx, p.vz))
    u.home.value.set(p.x, p.z, p.vx / v, p.vz / v)
    u.power.value = clamp(power)
    u.pixel.value = (2 * Math.tan((cam.fov * Math.PI) / 360)) / lines
  }
}
