import { survey } from './survey.js'
import { Landmarks } from './landmarks.js'
import * as T from 'three'
import { angle, STEP } from './course.js'
import { lerp, PI, clamp } from './mesh.js'
import { Sky } from './sky.js'
import { makeKart } from './kart.js'
import { player, kartOf } from './karts.js'
import { ice } from './ice.js'
import { volcanoes, buildVolcanoes } from './io.js'
import { buildTrack, layTrack, glow, titleTrack } from './road.js'
import { launcher } from './launch.js'
import { Effects } from './effects.js'
import { surfaceMaterial, scroll, release, variant, family } from './surface.js'
import { bonusWorld } from './bonus.js'
import { wonder, warm } from './wonders.js'

import { Post } from './post.js'
import { Aurora } from './aurora.js'
import { Shower } from './shower.js'
import { Fracture } from './fracture.js'
import { Blast } from './blast.js'
import { Graphics } from './graphics.js'
import { KitView, JETS } from './kitview.js'
const motion = matchMedia('(prefers-reduced-motion: reduce)')

function drop(scene) {
  // At most one scene is resident. Cached canvases survive a GPU disposal
  // and Three will reupload them the next time that material is used.
  const owned = new Set()
  scene?.traverse((o) => {
    if (o.geometry && !o.isSprite) owned.add(o.geometry)
    if (o.material) {
      owned.add(o.material)
      if (o.material.map) owned.add(o.material.map)
      if (o.material.lightMap) owned.add(o.material.lightMap)
      for (const uniform of Object.values(o.material.uniforms ?? {}))
        if (uniform.value?.isTexture) owned.add(uniform.value)
    }
  })
  for (const v of owned) v.dispose()
}
// Geometry only. The title keeps the GPU until the player leaves it.
function* prepareIo(job) {
  const { scene, course } = job
  job.scenery = yield* buildVolcanoes(scene, course)
  yield
  surfaceMaterial(0, 'deck')
  yield
  surfaceMaterial(0, 'shoulder')
  yield
  job.track = yield* layTrack(scene, course)
  yield
  job.landmarks = new Landmarks(scene, course, true)
  yield* job.landmarks.build()
}
const sin = Math.sin,
  cos = Math.cos
const smooth = (x) => x * x * (3 - 2 * x),
  SHOT = 0.13 // heading the leap is filmed at: volcano and lake left, Jupiter right
export class View {
  constructor(canvas) {
    const gl = (this.gl = new T.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    }))
    gl.autoClear = false
    gl.info.autoReset = false
    this.sky = new Sky(gl)
    this.post = new Post(gl)
    this.pixelCap = 3200000
    this.graphics = new Graphics(this)
    this.cam = new T.PerspectiveCamera(54, 1, 0.126, 690)
    this.cam.rotation.order = 'YXZ'
    this.resize()
  }
  sample(dt) {
    this.graphics.sample(dt)
  }
  resize() {
    const w = innerWidth,
      h = innerHeight
    this.w = w
    this.h = h
    this.cam.aspect = w / h
    this.gl.setDrawingBufferSize(w, h, this.graphics.ratio(w, h, devicePixelRatio))
    this.cam.updateProjectionMatrix()
  }
  advanceIo(ms) {
    const job = this.readyIo
    if (!job) return
    if (job.work && ms > 0) {
      const end = performance.now() + ms
      do {
        if (job.work.next().done) {
          job.work = null
          break
        }
      } while (performance.now() < end)
    }
    if (this.scene === job.scene && !job.work) {
      this.scenery = job.scenery
      this.track = job.track
      this.landmarks = job.landmarks
      this.readyIo = null
    }
  }
  load(c, race, preview = false, stage) {
    // Release race-specific effects and ghost references before changing scenes.
    this.summon = null
    this.aurora?.dispose()
    this.aurora = null
    this.shower?.dispose()
    this.shower = null
    this.fracture?.dispose?.()
    this.fracture = null
    this.blast?.dispose()
    this.launch?.dispose()
    this.blast = this.launch = null
    this.kit?.dispose()
    this.kit = null
    // The garage detaches its stage before starting. Keep the warm track.
    if (race && this.preview && c === this.c && !this.shot) {
      this.advanceIo(Infinity)
      this.preview = false
      this.cam.clearViewOffset()
      this.cars = [makeKart(this.scene, player())]
      return this.grid(c, race)
    }
    this.scenery?.dispose?.()
    this.shot = null
    this.preview = preview
    this.panTime = 0
    this.effects?.dispose()
    this.effects = null
    this.landmarks?.dispose()
    this.landmarks = null
    drop(this.scene)
    if (this.c?.id > 6 && this.c.id !== c.id) release(this.c.id)
    if (c.id > 6 && this.c?.id !== c.id) variant(c.id, { seed: c.data.seed, ...c.data.look })
    const job = preview && this.readyIo?.course === c ? this.readyIo : null
    this.readyIo = null
    const scene = (this.scene = job?.scene ?? new T.Scene()),
      title = !race && !preview
    this.ghost = null
    this.c = c
    this.race = race
    this.cam.clearViewOffset()
    const id = c.id,
      s = c.surface
    const fog = [0x813e30, 0x567e9f, 0x346676, 0x574355, 0x503f47, 0x655767, 0x3c4353, 0x744848]
    const theme = [0x71372f, 0x628abe, 0x356778, 0x725066, 0x052034, 0x582113, 0x2e2338][s]
    scene.fog = new T.Fog(
      c.id > 6 ? fog[(c.data.seed >>> 18) % 8] : theme,
      s === 4 ? 19 : 94,
      s === 4 ? 167 : 474
    )
    if (id > 6) scene.fog.color.lerp(new T.Color(family(id).base), 0.44)
    this.noSky = !!stage?.scenery || id === 4 || c.data.sky === 'own'
    if (this.noSky) scene.background = scene.fog.color
    this.sky.planet.position.set(title ? 0.211 : 0.344, title ? 0.147 : 0.136, -1)
    if (id >= 7 && id <= 10) {
      // Keep the bright limb and storm clear of the start arch and station.
      const a = c.at(-20).a + [0.36, 0.28, 0.26, 0.22][id - 7]
      this.sky.planet.position.set(sin(a), [0.256, 0.249, 0.209, 0.197][id - 7], -cos(a))
    }
    if (c.data.aim && !title) this.sky.planet.position.set(...c.data.aim)
    this.sky.setMoon([0, 1, 2, 3, 1, 0, 0][s], c.data.sat?.km ?? 0, title ? undefined : c.data.mood)
    if (job) {
      this.cars = []
      scene.userData.course = c
      this.readyIo = job
      this.advanceIo(0)
      return
    }
    this.scenery =
      stage?.scenery ??
      (id === 0 || (title && id === 5)
        ? volcanoes(scene, c, title)
        : id === 5 || id === 6
          ? bonusWorld(scene, c)
          : c.data.place
            ? wonder(scene, c)
            : ice(scene, c, title))
    if (stage) {
      this.cars = []
      stage(scene)
      return
    }
    // Karts take their light from the course. The title and the podium keep the studio light.
    if (!title) scene.userData.course = c
    this.cars = preview ? [] : [makeKart(scene, title && !this.won ? 0 : player())] // won: the career is won, your own kart stands on the title
    if (title) {
      const car = this.cars[0]
      car.shade.position.y = 0.011
      titleTrack(scene, s)
      if (id === 0) {
        const job = (this.readyIo = { course: c, scene: new T.Scene() })
        job.scene.fog = scene.fog.clone() // ejecta bake the view distance into their material
        job.scene.userData.course = c
        job.work = prepareIo(job)
        const batch = () => {
          if (this.readyIo !== job || this.preview || !job.work) return
          this.advanceIo(6)
          if (job.work) requestAnimationFrame(batch)
        }
        requestAnimationFrame(batch)
      }
      if (!this.won) for (const i of [-1, 1]) glow(car.body, 0x67ceff, i * 0.338, 0.557, 2.39, 0.821, 0.69)

      return
    }
    this.track = buildTrack(scene, c)
    if (id < 4) this.landmarks = new Landmarks(scene, c)
    if (preview) {
      if (c.data.place) warm(this.gl, scene, this.cam, this.scenery)
      return
    }
    this.grid(c, race)
  }
  grid(c, race) {
    const scene = this.scene,
      s = c.surface
    this.launch = race.eruption ? launcher(scene, c, race.eruption) : null // the deck and barrier of the last lap on Io
    this.race = race
    for (let i = 0; i < race.cars.length; i++) this.cars.push(makeKart(scene, kartOf(i)))
    // Each tape gets one hologram. Removing a kart from the scene alone
    // would leave its model in the drivers' pack and skip disposal on exit.
    const ghosts = new Map()
    this.summon = () => {
      if (this.ghost) this.ghost.root.visible = false
      this.ghost = null
      if (!race.tape?.show || !race.tape.best) return
      const mode = race.tape.mode
      if (ghosts.has(mode)) {
        this.ghost = ghosts.get(mode)
        return
      }
      const m = (this.ghost = makeKart(scene, race.tape.kart ?? 1))
      ghosts.set(mode, m)
      m.shade.visible = false
      // Use the same skinning shader so the projection steers and leans
      // exactly like the kart. Only the solid mesh gets a holographic finish.
      for (const obj of m.body.children) {
        if (!obj.geometry?.attributes.rgb || !obj.material.colorWrite) {
          obj.visible = false
          continue
        }
        const mat = obj.material
        mat.uniforms.phase = { value: 0 }
        mat.uniforms.fade = { value: 1 }
        mat.depthWrite = false
        mat.transparent = true
        mat.fragmentShader = `
          varying vec4 vRgb; varying vec3 vW;uniform float phase,fade;
          void main(){
            float band=step(.89,fract(vW.y*11.-phase));
            vec3 c=vec3(${race.tape.ink || '.07,.58,.8'})+vRgb.rgb*.4+band*.3;
            gl_FragColor=vec4(c,fade*(.23+.18*band));
          }`
        m.uniforms = mat.uniforms
      }
    }
    this.ghost = null
    this.summon()
    const p = race.player
    this.look = p.a
    this.slope = 0
    this.fov = 54
    this.roll = 0
    this.shock = 0
    this.height = p.y
    this.boost = this.wide = 0
    this.jolt = this.kick = this.hold = this.heldUntil = 0
    this.effects = new Effects(scene)
    this.effects.moon = s
    this.effects.gravityScale = 3.5
    this.effects.gravity = c.gravity
    this.effects.terrain = (x, z) => c.ground(x, z) + 0.32
    // Lights everything it finds in the scene, so it comes last
    if (race.field) this.aurora = new Aurora(scene, c, race.field)
    if (race.meteor) this.shower = new Shower(scene, c, race.meteor)
    if (race.shelf) this.fracture = new Fracture(scene, c, race.shelf)
    if (race.eruption) this.blast = new Blast(scene, c, race.eruption)
    this.scenery.grid?.(race)
    if (race.kit) this.kit = new KitView(this)
    this.graphics.reset()
    this.graphics.detail()
  }
  // kart: whose it is, 0 or nothing the player
  event(type, strength = 1, kart = 0) {
    this.kit?.event(type, strength, kart)
    if (kart) return
    const p = this.race.player,
      fx = this.effects
    const burst = (kind, n, h = 0) => fx.emit(kind, p.x, p.y + h, p.z, p.vx, 0, p.vz, n, 1, p.y, p.a)
    if (type === 'crash') {
      const side = p.wallSide * 1.58
      fx.emit(
        'sparks',
        p.x + side * cos(p.a),
        p.y + 0.54,
        p.z + side * sin(p.a),
        p.vx,
        0,
        p.vz,
        6 + Math.round(46 * strength),
        1,
        p.y,
        p.a
      )
      this.jolt = p.wallSide * strength
      this.struck = this.race.time
      if (!motion.matches) {
        this.shock = 0.035 + 0.36 * strength
        if (strength > 0.36) this.hold = strength > 0.75 ? 3 : 2
      }
    }
    if (type === 'bump') {
      burst('sparks', Math.ceil(7 * strength), 0.42)
      this.shock = Math.max(this.shock, 0.063 * strength)
    }
    if (type === 'tone') this.wheels(16, strength + 1)
    if (type === 'snap') {
      this.ignition = 0.2
      this.push = 0.55 + 0.45 * strength
      fx.emit(
        'ignite',
        p.x - 2.1 * sin(p.a),
        p.y + 0.89,
        p.z + 2.1 * cos(p.a),
        p.vx,
        p.vy,
        p.vz,
        30 * strength,
        1,
        p.y,
        p.a
      )
    }
    if (type === 'slipshot') {
      this.ignition = 0.2
      this.push = 1
      burst('dust', 14)
    }
    if (type === 'link') this.wheels(8, 3)
    if (type === 'clean') {
      this.push = 0.7
      burst('shock', 12, 0.05)
      this.wheels(5, 2)
    }
    if (type === 'heavy') {
      burst('shock', 44, 0.05)
      burst('chips', 70, 0.05)
      this.shock = 0.2
    }
    if (type === 'side') {
      this.lean = strength
      this.leant = this.race.time
      burst('dust', 10)
      fx.emit(
        'boost',
        p.x - strength * 1.1 * cos(p.a),
        p.y + 0.5,
        p.z - strength * 1.1 * sin(p.a),
        p.vx,
        0,
        p.vz,
        12,
        1,
        p.y,
        p.a + (strength * PI) / 2
      )
    }
    if (type === 'trick' || type === 'roll' || type === 'spin') this.whipSide = p.steer < 0 ? -1 : 1
    if (type === 'boost') {
      this.ignition = 0.13
      fx.emit(
        'ignite',
        p.x - 2.1 * sin(p.a),
        p.y + 0.89,
        p.z + 2.1 * cos(p.a),
        p.vx,
        p.vy,
        p.vz,
        34,
        1,
        p.y,
        p.a
      )
    }
    if (type === 'star' || type === 'ring') burst('burst', 11, 1)
    if (type === 'land') {
      burst('shock', 26, 0.05)
      burst('chips', 34, 0.05)
      this.shock = 0.084
    }
    if (type === 'reset') {
      this.look = p.a
      this.height = p.y
      fx.clear()
      this.jolt = this.kick = this.shock = this.hold = this.heldUntil = 0
    }
  }
  // A flash of sparks at both rear wheels, in the colour of a drift level
  wheels(n, level) {
    const p = this.race.player
    for (const i of [-1, 1]) {
      const x = p.x + 1.29 * i * cos(p.a) - 1.33 * sin(p.a),
        z = p.z + 1.29 * i * sin(p.a) + 1.33 * cos(p.a),
        h = this.effects.terrain(x, z) + 0.047
      this.effects.emit('drift', x, h + 0.11, z, p.vx, 0, p.vz, n, level, h, p.a)
    }
  }
  step() {
    const fx = this.effects,
      race = this.race,
      p = race.player
    this.push = Math.max(0, (this.push || 0) - 1.6 * STEP)
    fx.step(STEP)
    this.ignition = Math.max(0, (this.ignition || 0) - STEP)
    const c = this.c
    if (this.jolt) {
      const age = race.time - this.struck
      this.kick = this.jolt * Math.exp(-10 * age) * cos(25 * age)
      if (age > 0.46) this.jolt = this.kick = 0
    }
    if (p.grind > 0.05) {
      const side = p.wallSide * 1.56
      fx.emit(
        'sparks',
        p.x + side * cos(p.a),
        p.y + 0.42,
        p.z + side * sin(p.a),
        p.vx,
        0,
        p.vz,
        4 * p.grind,
        1,
        p.y,
        p.a
      )
    }
    for (let n = 0; n < this.cars.length; n++) {
      const car = n === 0 ? p : race.cars[n - 1]
      if (n && this.cars[n].uniforms.fade.value < 0.45) continue
      if (n && c.dx(car.x - p.x) ** 2 + (car.z - p.z) ** 2 > 83 ** 2) continue
      const { a, x, y, z, vx, vz, speed } = car
      const ground = car.air < 0.1
      const dust =
        ground && Math.abs(car.side) > c.road.half(car.s) - 0.3 && c.road.kind(car.s, car.side) !== 'apron'
      const skid = ground && speed > 8 && !!car.drift
      for (const i of [-1, 1]) {
        const wheelX = x + 1.29 * i * cos(a) - 1.33 * sin(a),
          wheelZ = z + 1.29 * i * sin(a) + 1.33 * cos(a)
        const h = this.effects.terrain(wheelX, wheelZ) + 0.047
        fx.skid(n * 2 + (i + 1) / 2, wheelX, h, wheelZ, a, skid)
        if (skid)
          fx.emit(
            'drift',
            wheelX,
            h + 0.11,
            wheelZ,
            vx,
            0,
            vz,
            n ? 0.31 : 1.4,
            car.charge > 0.94 ? 3 : car.charge > 0.56 ? 2 : 1,
            h,
            a
          )
        if (!n && skid && car.due < 0.35)
          fx.emit(
            'drift',
            wheelX,
            h + 0.11,
            wheelZ,
            vx,
            0,
            vz,
            6 * (1 - car.due / 0.35),
            car.charge >= 0.56 ? 2 : 1,
            h,
            a
          )
        if (!n && car.surge > 0.08 && !(car.boost > 0))
          fx.emit(
            'boost',
            x - 2.4 * sin(a) + i * 0.57 * cos(a),
            y + 0.81,
            z + 2.4 * cos(a) + i * 0.57 * sin(a),
            vx,
            0,
            vz,
            2 * Math.min(1, car.surge),
            1,
            y,
            a
          )
        if (ground && speed > 12)
          fx.emit(
            'dust',
            wheelX,
            h + 0.09,
            wheelZ,
            vx,
            0,
            vz,
            (dust ? 1.73 : skid ? 1.08 : 0.21) * (n ? 0.35 : 1),
            dust || skid ? 2 : 1,
            h,
            a - 0.6 * i
          )
      }
      if (car.boost > 0) {
        const q = this.cars[n].exits || JETS
        for (const [u, h, w] of q)
          fx.emit(
            car.burn > 0 ? 'burn' : 'boost',
            x + w * sin(a) + u * cos(a),
            y + h,
            z - w * cos(a) + u * sin(a),
            vx,
            0,
            vz,
            (n ? 0.96 : 4) / q.length,
            car.burn > 1.35 || (!n && this.ignition > 0) ? 2 : 1,
            y,
            a
          )
      }
    }
    this.kit?.step()
    this.shock *= 0.838
    const road = c.at(p.s + 5),
      ahead = c.at(p.s + 17)
    const l = p.leap,
      on = l && race.eruption,
      w = smooth(this.wide)
    const heading = l
      ? p.heading + 0.37 * angle(on.at(l.t + 9).a - p.heading) + w * 0.95 * angle(SHOT - p.heading)
      : p.heading + 0.21 * angle(road.a - p.heading) + 0.164 * angle(ahead.a - p.heading)
    this.look += angle(heading - this.look) * 0.178
    this.roll = lerp(this.roll, -p.steer * 0.027 - p.drift * 0.024, 0.081)
    this.boost = lerp(this.boost, p.burn > 0 ? 1.7 : p.boost ? 1 : 0, 0.12)
    const near = c.ground(p.x - 4 * sin(this.look), p.z + 4 * cos(this.look))
    const far = c.ground(p.x + 13 * sin(this.look), p.z - 13 * cos(this.look))
    this.slope = lerp(this.slope, clamp((far - near) / 17, -0.22, 0.22), 0.102)
    this.height = lerp(
      this.height,
      p.y - (this.c.data.place ? Math.min(p.air, 4) : p.air) * 0.18 * (1 - this.wide),
      0.27
    )
    this.fov = lerp(
      this.fov,
      54 + clamp(p.speed / 38) * 6 + this.boost * 5 + (motion.matches ? 0 : 4 * this.push),
      0.107 + 0.1 * this.push
    )
    // The leap on Io's last lap: swing round until Jupiter stands behind the kart, step back and zoom in, so that the
    // planet grows and the kart does not. Back in time to see the landing.
    const fly = p.leap?.fly,
      u = fly ? (p.leap.t - race.eruption.lip) / fly.run : 1
    this.wide = clamp(
      this.wide + (!motion.matches && fly && ((1 - u) * fly.run) / p.speed > 1.4 ? 0.024 : -0.036)
    )
  }
  position(t, model, p, isPlayer) {
    const { root, shade } = model,
      { x, y, z, a } = p,
      c = this.c
    // At the launcher lip a wheel probe can land on the lake bed.
    // Continue the last metre of steel through takeoff instead. Ghosts
    // carry world coordinates but no deck coordinates on their tape.
    const er = c.deck && c.leap
    const deck = er && (p.leap || (!isPlayer && er.find(x, z, er.lip - 4, er.lip + 4)))
    let gradX, gradZ
    if (deck && Math.abs(deck.q) < er.half + 1 && Math.abs(deck.t - er.lip) < 3) {
      const angle = er.P[er.lip].a,
        slope = er.deck(er.lip) - er.deck(er.lip - 1)
      gradX = sin(angle) * slope
      gradZ = -cos(angle) * slope
    } else {
      gradX = (c.ground(x + 1, z) - c.ground(x - 1, z)) * 0.5
      gradZ = (c.ground(x, z + 1) - c.ground(x, z - 1)) * 0.5
    }
    const grade = sin(a) * gradX - cos(a) * gradZ,
      bank = -cos(a) * gradX - sin(a) * gradZ
    const air = clamp(p.air * 2)
    const tilt = isPlayer ? p.tilt : grade
    root.position.set(x, y + 0.016, z)
    // A brief cross-up around the chassis centre. Fade out before
    // touchdown, keeping the chase camera aligned with the trajectory.
    const whip = p.whip ? sin((PI * p.whip) / 0.52) ** 2 * air : 0
    const kick = whip * (this.whipSide || 1)
    const strike = isPlayer ? this.kick : 0
    root.rotation.set(
      -tilt + 0.1 * whip,
      PI - a + 0.75 * kick + 0.23 * strike,
      bank * (1 - air) - 0.34 * kick - 0.125 * strike,
      'YXZ'
    )
    const turn = p.stunt > 1 ? p.stuntAt ** 2 * (3 - 2 * p.stuntAt) : 0,
      over = turn ? (turn - (turn > 0.5)) * 2 * PI : isPlayer ? (this.over || 0) * 0.7 : 0
    if (isPlayer) {
      this.over = over
      if (turn) this.flat = p.stunt > 2
    }
    const lean = isPlayer && this.lean ? (this.race.time - this.leant) / 0.5 : 1
    if (lean >= 0 && lean < 1) root.rotation.z -= 0.34 * this.lean * sin(PI * lean)
    if (Math.abs(over) > 0.01) {
      const q = over * (this.whipSide || 1)
      if (isPlayer ? this.flat : p.stunt > 2) root.rotation.y += q
      else {
        root.rotation.z -= q
        root.position.x += 0.55 * sin(q) * cos(a)
        root.position.z += 0.55 * sin(q) * sin(a)
        root.position.y += 0.55 * (1 - cos(q))
      }
    }
    shade.position.set(x, c.ground(x, z) + 0.414, z)
    shade.rotation.set(-PI / 2 - gradZ, 0, gradX, 'ZXY')
    shade.material.color.setHex(0x090811)
    shade.material.opacity = 0.97 / (1 + p.air * 0.32)
    model.animate(
      t,
      -p.steer,
      isPlayer ? p.roll : p.s / 0.55,
      p.speed / 40,
      p.boost > 0,
      air,
      false,
      p.spring || 0,
      strike
    )
  }
  draw(t, dt, reverse = false) {
    const { w, h, gl, cam, scene, race } = this
    // Hold the first image of a hard strike for a few 60 Hz ticks. Physics,
    // controls and race timing continue normally, including on slow displays.
    if (race && !this.shot && dt > 0) {
      if (this.hold) {
        this.heldUntil = race.time + this.hold * STEP
        this.hold = 0
      } else if (race.time < this.heldUntil - 1e-6) return
    }
    // An early Enter still opens the menu immediately. Retain the last
    // frame until its complete replacement is ready to draw.
    if (this.preview && this.readyIo) {
      this.advanceIo(14)
      if (this.readyIo) return
    }
    if (this.scenery.busy?.()) return // shaders still compiling: the menu keeps its last picture
    gl.info.reset()
    gl.clear()
    scroll(dt)
    this.scenery(t)
    this.kit?.reflect()
    if (this.preview && this.shot) {
      this.shot.aim(cam, w, h, t)
      cam.updateProjectionMatrix()
      if (this.c.turn) this.scenery.before(this, t)
      if (!this.noSky) this.sky.draw(cam, t)
      this.track(t, null)
      this.landmarks?.update(t, cam)
    } else if (this.preview) {
      // A slow trackside dolly. The selected route is the menu backdrop.
      const c = this.c
      this.panTime += dt
      const s =
        (c.data.view ?? [43, 129, 262, 92, 319, 13, 35][c.id] ?? 0.17 * c.len) + 17 * sin(this.panTime * 0.17)
      const p = c.at(s, -3),
        target = c.at(s + 26, 1.5)
      cam.position.set(p.x, p.y + 4.86, p.z)
      cam.fov = 58
      cam.lookAt(target.x, target.y + 1.3, target.z)
      cam.clearViewOffset()
      if (c.id > 6 && !c.data.place) {
        // The preview dolly stays on the road just before the station.
        const q = survey(c),
          eye = c.at(q.s - 29 + 5 * sin(this.panTime * 0.21), -q.side * 3)
        cam.position.set(eye.x, Math.max(eye.y + 4.9, q.eyeFloor), eye.z)
        cam.lookAt(q.x, q.y + 4.35, q.z)
        cam.fov = 42
        cam.setViewOffset(w, h, -0.17 * w, 0, w, h)
      }
      cam.updateProjectionMatrix()
      this.scenery.before?.(this, t)
      if (!this.noSky) this.sky.draw(cam, t)
      if (c.id < 7 || c.data.place) cam.setViewOffset(w, h, -0.145 * w, 0, w, h)
      this.track(t, null)
      this.landmarks?.update(t, cam)
    } else if (!race && this.shot) {
      this.shot.aim(cam, w, h, t)
      cam.updateProjectionMatrix()
      if (!this.noSky) this.sky.draw(cam, t)
    } else if (!race) {
      const thin = w / h < 1.15,
        car = this.cars[0]
      cam.position.set(0, thin ? 2.44 : 1.97, 8.8 + 0.12 * cos(t * 0.426))
      cam.rotation.set(-0.052, 0, 0)
      cam.fov = thin ? clamp((39 * h) / w, 49, 74) : 38 + Math.max(0, 1.67 - w / h) * 16
      cam.clearViewOffset()
      cam.updateProjectionMatrix()
      this.sky.planet.position.x = thin ? 0.105 : 0.211
      this.sky.draw(cam, t)
      cam.setViewOffset(w, h, thin ? 0 : -0.178 * w, thin ? 0.066 * h : 0, w, h)
      car.root.rotation.y = (thin ? -0.57 : -0.783) + 0.079 * sin(t * 0.384)
      car.shade.rotation.set(-PI / 2, 0, car.root.rotation.y)
      car.animate(t, 0.081, 0, 0, 0, 0, this.won ? 2 : true)
    } else {
      const c = this.c,
        p = race.player
      this.position(t, this.cars[0], p, true)
      const look = this.look + (reverse ? PI : 0)
      const wide = smooth(this.wide),
        range = 10.48 + this.boost * 0.44 + 7 * wide
      const x = p.x - range * sin(look),
        z = p.z + range * cos(look)
      const y = Math.max(
        this.height + 4.64 - 1.5 * wide - this.slope * (reverse ? -7 : 7) * (1 - wide),
        c.ground(x, z) + 2.85
      )
      for (let i = 1; i < this.cars.length; i++) {
        const r = race.cars[i - 1],
          m = this.cars[i]
        const dx = c.dx(r.x - p.x),
          dz = r.z - p.z
        // A passed kart is still in the shot until it clears the camera.
        // Frustum clipping handles both directions, including on a jump.
        m.root.visible = m.shade.visible = dx * dx + dz * dz < (c.turn ? 700 : 168) ** 2
        if (m.root.visible) {
          // Fade the body, jets and shadows together. A kart beside us
          // stays solid. The same sight line works when looking back.
          const ahead = -dx * sin(look) + dz * cos(look),
            cross = dx * cos(look) + dz * sin(look)
          const height = r.y - p.y - ((y - p.y - 1.15) * ahead) / range
          const near = clamp((ahead - range + 8.7 + 7 * wide) / 1.5) // the camera steps back in the leap, the fade does not
          const overlap = clamp((4.4 - Math.abs(cross)) / 2.6) * clamp((4.5 - Math.abs(height)) / 2.4)
          const eye = clamp((5 - Math.hypot(cross, ahead - range)) / 2)
          const fade = (m.uniforms.fade.value = this.shot
            ? 1
            : 1 - near * Math.max(clamp(overlap * 1.15), eye))
          this.position(t, m, r, false)
          if (fade < 0.02) m.root.visible = m.shade.visible = false // right in the way: not drawn at all
        }
      }
      if (this.ghost && !this.shot) {
        const m = this.ghost,
          g = race.tape.sample(race.time)
        const gap = g ? Math.abs(p.s - g.s) : Infinity
        m.root.visible = !!g && gap < 141
        if (m.root.visible) {
          this.position(t, m, g, false)
          m.uniforms.phase.value = t * 0.71
          m.uniforms.fade.value = clamp((Math.hypot(g.x - p.x, g.z - p.z) - 1.5) / 5)
        }
      }
      this.track(t, race, reverse)
      this.launch?.(t, race.eruption)
      const kick = motion.matches ? 0 : this.kick,
        shake = motion.matches ? 0 : this.shock
      cam.position.set(x, y + shake * sin(t * 94), z)
      cam.rotation.set(
        lerp(
          -0.209 +
            0.079 * clamp(1 - race.time * 0.88) +
            (reverse ? -0.71 : 0.71) * this.slope -
            (c.data.place ? Math.min(p.air, 4) : p.air) * 0.006,
          -0.082,
          wide
        ) + (c.turn ? 0.05 + 0.08 * sin(look) ** 2 : 0),
        -look + 0.044 * kick,
        this.roll + 0.079 * kick + shake * 0.1 * sin(68 * t)
      )
      cam.fov = lerp(this.fov, 41, wide) + Math.max(0, 1.24 - w / h) * 9
      this.blast?.camera(cam, p, !!this.shot)
      this.shot?.aim(cam, w, h, t)
      cam.updateProjectionMatrix()
      this.scenery.before?.(this, t)
      if (!this.noSky) this.sky.draw(cam, t)
      this.landmarks?.update(t, cam)
      this.effects.draw(cam)
      this.kit?.draw(t)
      this.aurora?.draw(cam, p)
      this.shower?.draw(gl.domElement.height)
      this.fracture?.draw(gl.domElement.height)
      this.blast?.draw(cam, this.cars, [p, ...race.cars])
    }
    gl.render(scene, cam)
    this.post.draw({
      glow: race || this.preview ? ([0.75, 0.4, 1, 0.6, 1.1, 1.1, 1][this.c.id] ?? 0.8) : 1,
      rush: race && !motion.matches ? this.boost : 0,
    })
    this.kit?.seven.over()
  }
}
