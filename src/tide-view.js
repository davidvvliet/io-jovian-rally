// Io's tide, the picture: everything that stands on the ground moves with it, by the same numbers as the physics (tide.js).
//   const v=new TideView(scene,course)   once, when the whole course stands. Adds the faces of the faults and the lava, then marks every vertex
//   v.tick(t,sky)                        each frame, t race time or null for no tide
// A vertex carries how strongly it follows (aTide: with the blocks, with the hills, with the lava), the frame brings three numbers (uTide).
import * as T from 'three'
import { CLOCK, SPLITS, stand, swell, lava, deep, bed, brim, level, surge, rumble } from './tide.js'
import { SURGE } from './io.js'
import { tilesOf } from './tiles.js'
import { groundSheet } from './road.js'
import { Fault, molten } from './fault.js'
import { clamp, finishBuild, lerp, makeCanvas, random, TAU } from './mesh.js'
import { caves } from './cave.js'
const uTide = { value: new T.Vector3(0, 0, -1) },
  ease = (u) => {
    u = clamp(u)
    return u * u * (3 - 2 * u)
  }
const HILL = 46 // metres the hills rise at the big squeeze
const LINE = 'gl_Position+=projectionMatrix*viewMatrix*vec4(0.,dot(aTide,uTide),0.,0.);'
const patch = (s) => 'attribute vec3 aTide;uniform vec3 uTide;\n' + s.replace(/}\s*$/, LINE + '}')
export function teach(m) {
  if (!m || m.userData.tide || m.isSpriteMaterial || m.isRawShaderMaterial) return
  m.userData.tide = true
  if (m.isShaderMaterial) {
    m.vertexShader = patch(m.vertexShader)
    m.uniforms.uTide = uTide
    m.needsUpdate = true
    return
  }
  const old = m.onBeforeCompile,
    key = m.customProgramCacheKey.bind(m)()
  m.onBeforeCompile = function (s, gl) {
    old.call(m, s, gl)
    s.uniforms.uTide = uTide
    s.vertexShader = patch(s.vertexShader)
  }
  m.customProgramCacheKey = () => key + '|tide'
  m.needsUpdate = true
}
// Europa's disc, lit from the left like Jupiter: pale ice with brown cracks
function moon() {
  const n = 128,
    g = makeCanvas(n, n),
    r = random(41),
    R = 58
  g.save()
  g.beginPath()
  g.arc(64, 64, R, 0, TAU)
  g.clip()
  g.fillStyle = '#d8cdb8'
  g.fillRect(0, 0, n, n)
  for (let i = 0; i < 34; i++) {
    g.strokeStyle = i % 3 ? '#a5805c66' : '#8c5f4477'
    g.lineWidth = 0.6 + r() * 1.7
    g.beginPath()
    const x = r() * n,
      y = r() * n,
      a = r() * TAU,
      l = 30 + r() * 60
    g.arc(x - l * Math.cos(a), y - l * Math.sin(a), l, a - 0.8 * r() - 0.2, a + 0.8 * r() + 0.2)
    g.stroke()
  }
  const s = g.createLinearGradient(20, 46, 108, 78)
  s.addColorStop(0, '#fff0')
  s.addColorStop(0.48, '#0b0d1a55')
  s.addColorStop(0.7, '#05060df2')
  g.fillStyle = s
  g.fillRect(0, 0, n, n)
  g.restore()
  const map = new T.CanvasTexture(g.canvas)
  map.colorSpace = T.SRGBColorSpace
  const m = new T.Sprite(
    new T.SpriteMaterial({ map, depthTest: false, depthWrite: false, toneMapped: false })
  )
  m.frustumCulled = false
  return m
}
const rough = (x, s) =>
  0.05 * Math.sin(x * 1.7 + 2 * Math.sin(s * 0.31)) * Math.sin(s * 0.53 + x * 0.4) - 0.01 // the lava comes in patches, not as one flat sheet
// Seven columns from a to b, the last two close together: the rounded lip at the edge
const lip = (i, a, b, s) =>
  i < 6 ? lerp(a, b - 0.5 - 0.22 * Math.sin(s * 1.9) - 0.16 * Math.sin(s * 0.83), i / 6) : b
export class TideView {
  static three = T // for the lab
  // later: nothing is built yet, build() does it in bites while the course is already on show (ahead.js). Its materials learn to move only with wake()
  constructor(scene, c, later = false) {
    this.c = c
    this.scene = scene
    this.movers = []
    this.pupils = later ? [] : null
    if (!later) finishBuild(this.build())
  }
  *build() {
    const { scene, c } = this
    this.hills(c)
    yield
    this.fault = new Fault(scene, c, true)
    yield* this.fault.build(scene)
    yield
    this.lava(scene)
    yield
    yield* this.mark(scene)
    yield
    this.tongue(scene)
    this.tick(null)
    yield
    for (const k of caves(c)) k.clear(scene)
    yield
    yield* tilesOf(scene, (o, { attributes: { aTide: A, bone: B } }, i) =>
      B?.getX(i) > 0.5
        ? Infinity
        : 0.5 + (A ? Math.abs(A.getX(i)) * CLOCK.amp + A.getY(i) * HILL + A.getZ(i) : 0)
    )
  }
  teach(m) {
    this.pupils && m ? this.pupils.push(m) : teach(m)
  }
  wake() {
    for (const m of this.pupils ?? []) teach(m)
    this.pupils = null
  }
  // How strongly the hills rise: nothing within 62 m of the road and around the lake of the last lap, all of it beyond 150 m, in broad blocks
  hills(c) {
    const { x, z } = c.center,
      n = (this.n = 97),
      H = (this.H = new Float32Array(n * n))
    this.x = x - 480
    this.z = z - 480
    for (let k = 0; k < n; k++)
      for (let i = 0; i < n; i++) {
        const X = this.x + i * 10,
          Z = this.z + k * 10
        let d = 1e9
        for (let j = 0; j < c.count; j += 3)
          d = Math.min(d, (c.nodes[j].x - X) ** 2 + (c.nodes[j].z - Z) ** 2)
        const lake = Math.max(-240 - X, X - 10, -10 - Z, Z - 170),
          hall = caves(c).reduce(
            (m, { box: b }) => Math.min(m, Math.max(b[0] - X, X - b[1], b[2] - Z, Z - b[3])),
            1e9
          )
        H[i + k * n] =
          ease((Math.sqrt(d) - 62) / 88) *
          ease((lake - 10) / 60) *
          ease(hall / 60) *
          (0.8 + 0.2 * Math.sin(X * 0.021 + 1.3 * Math.sin(Z * 0.017)) * Math.cos(Z * 0.024))
      }
  }
  hill(x, z) {
    const u = clamp((x - this.x) / 10, 0, this.n - 1.001),
      v = clamp((z - this.z) / 10, 0, this.n - 1.001),
      i = u | 0,
      k = v | 0,
      q = i + k * this.n,
      H = this.H
    return lerp(lerp(H[q], H[q + 1], u - i), lerp(H[q + this.n], H[q + this.n + 1], u - i), v - k)
  }
  own(k) {
    const m = molten(this.scene)
    m.vertexShader = patch(m.vertexShader)
    m.uniforms.uTide = this[k] = { value: new T.Vector3(0, 0, -1) }
    m.userData.tide = true
    return m
  }
  lava(scene) {
    const c = this.c,
      h = c.size,
      skin = molten(scene),
      sheet = (w, len, m, n, fn, mat = skin) => {
        const o = groundSheet(scene, 0, w, len, m, n, fn, 'hot')
        o.material = mat
        o.userData.lava = true
      }
    for (const q of SPLITS) {
      const a = Math.floor((q.from + 6) / h),
        rows = Math.floor((q.to - 8) / h) - a
      sheet(1, rows, 7, rows, (u, r) => {
        const s = (a + r) * h,
          x = -q.up * lip(u * 7, 0.08, c.road.half(s) - 1.16, s),
          p = c.at(s, x)
        return [p.x, p.y + (u > 0.99 ? -0.45 : u > 0.85 ? -0.05 : rough(x, s)), p.z, x / 9, s / 9, 0.9]
      })
    }
    const f = c.road.fork,
      a = Math.ceil((f.from + 14) / h),
      rows = Math.floor((f.to - 10) / h) - a
    sheet(
      1,
      rows,
      4,
      rows,
      (u, r) => {
        const s = (a + r) * h,
          m = c.road.mix(c.road.C, s),
          x = lerp(Math.max(m - 5.2, c.road.half(s) + 0.12), m + 5.6, u),
          p = c.at(s, x)
        return [p.x, p.y + rough(x, s), p.z, x / 9, s / 9, 0.9]
      },
      this.own('pool')
    )
  }
  // Over the entry of the crust lane the lava comes first, and thicker: a front one sees over the crest of the road. It runs back along the shoulder, towards the driver, and has a clock of its own
  tongue(scene) {
    const c = this.c,
      h = c.size,
      a = Math.round(1056 / h),
      rows = Math.round(1134 / h) - a,
      wide = (s) =>
        lerp(1.1, 1.75, ease((s - 1056) / 20)) +
        (c.road.limit(s, 1) + 1.1 - c.road.half(s) - 1.75) * ease((s - 1088) / 26)
    const m = this.own('spill'),
      W = [],
      o = groundSheet(
        scene,
        0,
        1,
        rows,
        8,
        rows,
        (u, r) => {
          const s = (a + r) * h,
            y = u * 2 - 1,
            x = c.road.half(s) + 0.14 + (wide(s) + 0.25 * Math.sin(s * 0.9) * Math.sin(s * 0.37)) * u,
            p = c.at(s, x),
            k =
              (1 - y * y * y * y) *
              ease((s - 1056) / 9) *
              ease((1136 - s) / 10) *
              (0.75 + 0.25 * Math.sin(s * 0.55 + x))
          W.push(0, 0, 1 + k)
          return [p.x, p.y - 0.35 + 0.35 * (1 + k) - 0.06 * (1 - k), p.z, x / 9, s / 9, 0.9]
        },
        'hot'
      )
    o.geometry.setAttribute('aTide', new T.Float32BufferAttribute(W, 3))
    o.material = m
    o.userData.own = true
    o.frustumCulled = false
    this.front = o
  }
  *mark(scene) {
    const { tide } = this.c,
      v = new T.Vector3(),
      uses = new Map(),
      all = []
    let some = 0
    scene.updateMatrixWorld(true)
    scene.traverse((o) => {
      all.push(o)
      if (o.isMesh) uses.set(o.geometry, (uses.get(o.geometry) || 0) + 1)
    })
    const one = (o) => {
      if (o.isSprite || (o.isMesh && uses.get(o.geometry) > 1) || o.isLight) {
        o.getWorldPosition(v)
        const k = tide.factorAt(v.x, v.z) * CLOCK.amp,
          w = this.hill(v.x, v.z) * HILL
        if (k || w) this.movers.push([o, o.position.y, k, w])
        return
      }
      if (!o.isMesh || !o.geometry.attributes.position || o.isInstancedMesh) return
      if (o.userData.own) {
        for (const m of [o.material].flat()) m.uniforms?.uTide ? (m.uniforms.uTide = uTide) : this.teach(m)
        return
      }
      const P = o.geometry.attributes.position,
        n = P.count,
        A = new Float32Array(n * 3),
        ground = [o.material].flat()[0]?.name?.startsWith?.('ground')
      let any = !!o.userData.lava
      for (let i = 0; i < n; i++) {
        v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld)
        const k = tide.factorAt(v.x, v.z, ground),
          w = this.hill(v.x, v.z)
        A[i * 3] = k
        A[i * 3 + 1] = w
        A[i * 3 + 2] = o.userData.lava ? 1 : 0
        if (k || w) any = true
      }
      if (!any) return
      o.geometry.setAttribute('aTide', new T.BufferAttribute(A, 3))
      if (o.frustumCulled) {
        let m = 0
        for (let i = 0; i < n; i++)
          m = Math.max(m, Math.abs(A[i * 3]) * CLOCK.amp + A[i * 3 + 1] * HILL + A[i * 3 + 2])
        o.geometry.computeBoundingSphere()
        o.geometry.boundingSphere.radius += m + 0.5
      }
      some += n
      for (const m of [o.material].flat()) this.teach(m)
    }
    for (const o of all) {
      one(o)
      if (some > 6000) {
        some = 0
        yield
      }
    }
  }
  // Jupiter is largest at high tide (in truth by .4 percent, here by 5). Europa runs round the sky once in two orbits, as seen from Io: small and
  // behind Jupiter at one high tide, near and opposite Jupiter at the next, the big one. Its size is exaggerated, its path lifted over the horizon.
  orbit(sky, t) {
    if (!sky) return
    sky.planet.scale.setScalar(sky.size * (1 + (t === null ? 0 : 0.025 * level(t))))
    const m = (sky.europa ??= sky.scene.add(moon()).children.at(-1)),
      J = sky.planet.position
    m.visible = t !== null
    if (t === null) return
    const w = (Math.PI * (t - CLOCK.start - CLOCK.period)) / CLOCK.period,
      x = 1.591 * Math.cos(w) - 1,
      y = 1.591 * Math.sin(w),
      d = Math.hypot(x, y),
      a = Math.atan2(J.x, -J.z) + Math.PI + Math.atan2(y, x)
    m.position.set(Math.sin(a), 0.2 + 0.12 * (1 - d / 2.6), -Math.cos(a)).multiplyScalar(2)
    m.scale.setScalar(2 * Math.min(0.075, 0.045 / d))
    m.renderOrder = -1
  }
  tick(t, sky, marks) {
    this.orbit(sky, t)
    this.fault.tick(t)
    SURGE.value = t === null ? 1 : surge(t)
    this.rumble = t === null ? 0 : rumble(t)
    const a = t === null ? 0 : stand(t) * CLOCK.amp,
      b = t === null ? 0 : swell(t) * HILL,
      u = uTide.value
    u.set(a, b, t === null ? -1 : lava(t))
    marks?.mat.uniforms.lift.value.set(a, t === null ? 0 : deep(t))
    this.pool.value.z = t === null ? -1 : bed(t)
    if (this.front) {
      const f = t === null ? -1 : brim(t)
      this.spill.value.z = f
      this.front.visible = f > -0.3 && !this.c.leap?.up
    }
    for (const [o, y, k, w] of this.movers) o.position.y = y + (k * a) / CLOCK.amp + (w * b) / HILL
  }
}
