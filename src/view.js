import { Landmarks } from './landmarks.js'
import { Chase } from './chase.js'
import { Wind } from './wind.js'
import { streak, run } from './streak.js'
import * as T from 'three'
import { angle, STEP } from './course.js'
import { lerp, PI, clamp } from './mesh.js'
import { Sky } from './sky.js'
import { makeKart } from './kart.js'
import { player, kartOf } from './karts.js'
import { WHEELS } from './ride.js'
import { ice } from './ice.js'
import { volcanoes, SURGE } from './io.js'
import { buildTrack, glow, titleTrack } from './road.js'
import { launcher } from './launch.js'
import { Effects } from './effects.js'
import { Tread } from './tread.js'
import { iced, ink, tail } from './callisto-floor.js'
import { ground_juniper_v1_is_here } from './tread.js'
import { tiles } from './tiles.js'
import { scroll, dusty } from './surface.js'
import { bonusWorld } from './bonus.js'
import { wonder, warm } from './wonders.js'

import { Post } from './post.js'
import { Aurora } from './aurora.js'
import { Shower } from './shower.js'
import { Fracture } from './fracture.js'
import { Ocean } from './ocean.js'
import { Nightfall } from './nightfall.js'
import { caves } from './cave.js'
import { Graphics } from './graphics.js'
import { Looks } from './looks.js'
import { KitView, JETS } from './kitview.js'
import { TideView } from './tide-view.js'
import { Course } from './course.js'
import { finishBuild } from './mesh.js'
import { sliced, newJob, go, ready, last, tidy, REST } from './ahead.js'
import { remember, stand, hold } from './again.js'
const GRADE = [0, 0]
const motion = matchMedia('(prefers-reduced-motion: reduce)')

function drop(scene, stays) {
  // a scene, or a list of things of it. stays: what is still in use
  // At most one scene is resident. Cached canvases survive a GPU disposal
  // and Three will reupload them the next time that material is used.
  const owned = new Set()
  for (const root of Array.isArray(scene) ? scene : scene ? [scene] : [])
    root.traverse((o) => {
      if (o.isInstancedMesh) o.dispose()
      if (o.geometry && !o.isSprite) owned.add(o.geometry)
      if (o.material) {
        owned.add(o.material)
        if (o.material.map) owned.add(o.material.map)
        if (o.material.lightMap) owned.add(o.material.lightMap)
        for (const uniform of Object.values(o.material.uniforms ?? {}))
          if (uniform.value?.isTexture) owned.add(uniform.value)
      }
    })
  for (const v of owned) if (!stays?.has(v)) v.dispose()
}
// A map that was begun and that nobody drives on after all
function forget(job) {
  if (!job) return
  job.work = job.more = job.spare = null
  job.scenery?.dispose?.()
  job.landmarks?.dispose()
  drop(job.scene)
}
// The haze and how far one sees
function haze(scene, c) {
  scene.fog = new T.Fog(
    [0x71372f, 0x628abe, 0x356778, 0x725066, 0x052034, 0x582113, 0x2e2338][c.id] ?? 0x6f4c4e,
    c.surface === 4 ? 19 : 94,
    c.surface === 4 ? 167 : 474
  )
  if (c.id === 3) {
    scene.fog.color.set(0x0c0a09)
    scene.fog.near = 420
    scene.fog.far = 2600
  } // no air: you see to the horizon
}
const sin = Math.sin,
  cos = Math.cos
// How far the player's kart reaches back from its middle, wing and pipes included
const tailOf = (car) => {
  const b = new T.Box3(),
    q = new T.Matrix4(),
    e = new T.Box3()
  car.root.updateMatrixWorld(true)
  q.copy(car.root.matrixWorld).invert()
  car.body.traverse((o) => {
    if (!o.isMesh || !o.visible || !o.geometry?.attributes.rgb) return
    o.geometry.computeBoundingBox()
    b.union(e.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld).applyMatrix4(q))
  })
  return b.isEmpty() ? 2.6 : clamp(-b.min.z, 2, 3.6)
}
// A cell picked up: sparks that fly off backwards and are gone in a fifth of a second. The old ring of rays lay round the wheels like straw. RING: its place in the atlas of the old effects
const RING = 10,
  quick = (fx) => {
    for (const l of fx.kinds.burst ?? []) {
      if (l.cell === RING && l.flat) l.once = l.rate = 0
      else if (l.cone > 9) {
        l.life = [0.08, 0.2]
        l.back = [12, 30]
        l.cone = 6
        l.rate = 2
      }
    }
  }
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
    this.chase = new Chase()
    this.pixelCap = 3200000
    this.looks = new Looks(this)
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
      if (ms === Infinity) job.hurry = true
      do {
        const step = job.work.next()
        if (step.done) {
          job.work = null
          break
        }
        if (step.value === REST) break
      } while (performance.now() < end)
    }
    if (this.scene === job.scene && !job.work) {
      this.scenery = job.scenery
      this.track = job.track
      this.landmarks = job.landmarks ?? null
      this.readyIo = null
      if (this.preview && job.course.data.place) warm(this.gl, job.scene, this.cam, this.scenery)
    }
  }
  // While a menu is on show: what comes next is made in bites, see ahead.js. readyIo is the map that is being built, of whichever moon; job is the same, and stays until the race has it
  idle(ms = 9) {
    if (this.preview && this.readyIo) return // draw() builds that one
    if (this.wish !== undefined && !this.readyIo) {
      const c = new Course(this.wish)
      this.wish = undefined
      if (sliced(c)) {
        const job = (this.readyIo = this.job = newJob(c, this, true))
        haze(job.scene, c)
        job.scene.userData.course = c
      }
      return
    }
    if (this.preview && this.scenery.busy) return
    const job = this.job
    if (!job) return
    if (job.work) {
      if (job.away) this.advanceIo(ms)
    } else go(this, job, ms)
  }
  // The race on this course is likely to be next (again, or the next one of a cup)
  prepare(id) {
    if (!this.stays(id) && this.readyIo?.course.id !== id) {
      forget(this.readyIo)
      this.wish = id
      this.readyIo = null
    }
  }
  // Its course, if it has been begun
  begun(id) {
    return this.readyIo?.course.id === id ? this.readyIo.course : null
  }
  // Its map stands there from the race before, see again.js
  stays(id) {
    const k = this.kept
    return !!k && k.scene === this.scene && !this.preview && k.course.id === id
  }
  // The course of the next race, as it was before any race
  course(id) {
    if (this.stays(id)) {
      this.kept.rules()
      return this.kept.course
    }
    const on = this.preview && this.c.id === id,
      c = on ? this.c : this.begun(id) || new Course(id)
    // The map is built before the race is made: a race changes the rules it is built by
    if (!(on && !this.shot) && this.readyIo?.course !== c && sliced(c)) {
      forget(this.readyIo)
      const job = (this.readyIo = this.job = newJob(c, this))
      haze(job.scene, c)
      job.scene.userData.course = c
    }
    this.advanceIo(Infinity)
    if (this.job?.course === c) ready(this.job)
    this.rules = [c, remember(c)]
    return c
  }
  // On Europa and Ganymede the karts of the garage take their light from the ice, so that has to stand first
  lit() {
    if (this.preview && this.readyIo && [1, 2].includes(this.c.id)) this.advanceIo(Infinity)
  }
  load(c, race, preview = false, stage) {
    c.clock = null
    SURGE.value = 1
    const again = race && this.stays(c.id) && this.kept.course === c
    if (this.kept) hold(this.gl, this.scene) // the shaders of a race stay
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
    this.wish = undefined
    if (again) {
      forget(this.readyIo)
      this.readyIo = this.job = null
      this.effects?.dispose()
      this.effects = null
      drop(this.kept.back(), this.kept.own)
      this.cam.clearViewOffset()
      this.shot = null
      this.race = race
      this.cars = [makeKart(this.scene, player())]
      return this.grid(c, race)
    }
    this.kept = null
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
    const job =
      (preview || race) && this.readyIo?.course === c
        ? this.readyIo
        : (preview || race) && !stage && sliced(c)
          ? newJob(c, this)
          : null
    if (this.readyIo !== job) forget(this.readyIo)
    this.readyIo = null
    this.job = job
    const scene = (this.scene = job?.scene ?? new T.Scene()),
      title = !race && !preview
    this.ghost = null
    this.c = c
    this.race = race
    this.cam.clearViewOffset()
    const id = c.id,
      s = c.surface
    if (!scene.fog) haze(scene, c) // built ahead it has its own already, and some materials hold on to that
    this.cam.far = id === 3 ? 2000 : 690
    this.noSky = !!stage?.scenery || id === 4 || c.data.sky === 'own'
    if (this.noSky) scene.background = scene.fog.color
    this.sky.planet.position.set(title ? 0.211 : 0.344, title ? 0.147 : 0.136, -1)
    this.sky.setMoon([0, 1, 2, 3, 1, 0, 0][s])
    if (job) {
      this.cars = []
      scene.userData.course = c
      this.readyIo = job
      this.advanceIo(race ? Infinity : 0)
      if (race) {
        this.cars = [makeKart(scene, player())]
        this.grid(c, race)
      }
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
        const job = (this.readyIo = this.job = newJob(c, this))
        haze(job.scene, c) // ejecta bake the view distance into their material
        job.scene.userData.course = c
        const batch = () => {
          if (this.readyIo !== job || this.preview || !job.work) return
          this.advanceIo(9)
          if (job.work) requestAnimationFrame(batch)
        }
        requestAnimationFrame(batch)
      }
      if (!this.won) for (const i of [-1, 1]) glow(car.body, 0x67ceff, i * 0.36, 0.66, 2.31, 0.821, 0.69)

      return
    }
    this.track = buildTrack(scene, c)
    if (id < 4) this.landmarks = new Landmarks(scene, c)
    if (id === 3) tiles(scene, (o, g, i) => (g.attributes.bone?.getX(i) > 0.5 ? Infinity : 0.5))
    if (preview) {
      if (c.data.place) warm(this.gl, scene, this.cam, this.scenery)
      return
    }
    this.grid(c, race)
  }
  grid(c, race) {
    if (this.job) {
      ready(this.job)
      this.job = null
      this.scene.traverse((o) => {
        if (o.name === 'start lamp') o.material.color.set(0xffffff)
      })
      if (this.rules?.[0] === c)
        this.kept = { ...stand(this.scene, this.cars), course: c, rules: this.rules[1] }
    }
    finishBuild(this.lineUp(c, race))
    streak(this.scene)
    this.rest = last(this)
  }
  // While the lights are on: a few milliseconds before each picture for what has never been drawn yet
  lights(ms) {
    const end = performance.now() + ms
    while (this.rest) {
      const r = this.rest.next()
      if (r.done) this.rest = null
      if (r.value === REST || performance.now() > end) return
    }
  }
  tidy(on) {
    tidy(on && !this.rest ? this.race : null)
  }
  // The same in bites: ahead.js goes through it once on a scene of its own, for the shaders
  *lineUp(c, race) {
    const scene = this.scene,
      s = c.surface
    this.surface = scene.children.filter((o) => !this.cars.some((k) => k.root === o || k.shade === o))
    c.clock = null
    this.tide = c.tide ? (scene.userData.tide ??= new TideView(scene, c)) : null
    c.clock = c.tide ? race.time : null
    this.launch = race.eruption ? launcher(scene, c, race.eruption) : null // the deck and barrier of the last lap on Io
    this.race = race
    yield
    race.player.ride.round = WHEELS[player()] ?? WHEELS[0]
    for (let i = 0; i < race.cars.length; i++) {
      this.cars.push(makeKart(scene, kartOf(i)))
      race.cars[i].ride.round = WHEELS[kartOf(i)] ?? WHEELS[0]
    }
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
    this.shock = 0
    this.jolt = this.kick = this.hold = this.heldUntil = 0
    yield
    this.effects = new Effects(scene)
    yield
    this.effects.moon = c.id === 3 ? 'Swept' : s
    this.effects.gravityScale = 3.5
    this.effects.gravity = c.gravity
    this.tread = new Tread(this, c, race)
    this.effects.terrain = (x, z, y) => c.ground(x, z, y) + 0.32 // y: how high the asker is, for bridges and tunnels
    this.effects.skids.follow = c.tide
      ? (x, z, y) =>
          c.road.routes && Math.abs(c.ground(x, z, y) - c.ground(x, z)) > 0.1 ? 0 : c.tide.factorAt(x, z)
      : null
    this.effects.skids.mat.uniforms.lift.value.set(0, 0)
    // Lights everything it finds in the scene, so it comes last
    if (race.field) this.aurora = new Aurora(scene, c, race.field)
    if (race.meteor) this.shower = new Shower(scene, c, race.meteor)
    yield
    if (race.shelf) this.fracture = new Fracture(scene, c, race.shelf)
    yield
    if (race.shelf) {
      this.ocean = new Ocean(this, race.shelf, true)
      yield* this.ocean.build(this, race.shelf)
    }
    yield
    if (race.eruption) this.blast = new Nightfall(scene, c, race.eruption)
    this.scenery.grid?.(race)
    yield
    if (race.kit) this.kit = new KitView(this)
    yield
    this.wind = new Wind(scene, c)
    this.chase.reset(race)
    this.chase.tail = tailOf(this.cars[0])
    quick(this.effects)
    this.graphics.reset()
    this.graphics.detail()
  }
  // kart: whose it is, 0 or nothing the player
  event(type, strength = 1, kart = 0) {
    this.kit?.event(type, strength, kart)
    if (kart) return
    this.chase.event(type, strength)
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
      const hit = strength > 0.3 && this.race.cpu.hits.last(0)
      if (hit) {
        this.jolt = -Math.sign(hit.nx * cos(p.a) + hit.nz * sin(p.a)) * 0.8 * strength
        this.struck = this.race.time
        if (!motion.matches) {
          this.shock = Math.max(this.shock, 0.2 * strength)
          if (strength > 0.5) this.hold = 3
        }
      }
    }
    if (type === 'heave') {
      const on = this.c.tide?.share(this.c.tide.split(p.s) ?? 0, p.s, true) ?? 0
      this.shock = Math.max(this.shock, 0.08 + 0.12 * on)
    }
    if (type === 'quake') this.shock = Math.max(this.shock, motion.matches ? 0.05 : 0.3)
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
      this.ignition = 0.24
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
    if (type === 'gasp' && !motion.matches) this.shock = 0.2
    if (type === 'column') {
      burst('shock', 44, 0.05)
      burst('chips', 80, 0.05)
      this.ocean?.slam()
      if (!motion.matches) this.shock = 0.34
    }
    if (type === 'land') {
      if (!p.wet) {
        burst('shock', 26, 0.05)
        burst('chips', 34, 0.05)
      }
      this.shock = 0.084
    } // no snow under water
    if (type === 'reset') {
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
        h = this.effects.terrain(x, z, p.y) + 0.047
      this.effects.emit('drift', x, h + 0.11, z, p.vx, 0, p.vz, n, level, h, p.a)
    }
  }
  step() {
    const fx = this.effects,
      race = this.race,
      p = race.player
    this.push = Math.max(0, (this.push || 0) - 1.6 * STEP)
    fx.step(STEP)
    if (this.c.id === 3) this.landmarks?.watch(p, race.cars)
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
      const { a, x, y, z, vx, vz, speed } = car,
        chip = car.wet
          ? 0.12
          : c.road.slick && car.side < 500
            ? 0.5 - 0.36 * c.road.slick(car.s, car.side)
            : 1
      const ground = car.air < 0.1
      const dust = ground && c.road.edge(car.s, car.side) > -0.3 && c.road.kind(car.s, car.side) !== 'apron'
      const skid = ground && speed > 8 && !!car.drift,
        deep =
          c.id === 3 && ground && speed > 8 && car.side > 500
            ? Math.min(1, (speed * c.road.feel(car.s, car.side, race.time, speed).drag) / 12)
            : 0
      const front = Math.max(deep * 0.9, ground && speed > 8 && car.wash > 0.2 ? car.wash : 0),
        back = ground && speed > 8 && !skid ? Math.max(Math.abs(car.twist), car.loose) : 0
      const tread = this.tread.under(car)
      if (front && race.dust) fx.colors = ink(fx, c, car.side, !iced(c, car.s, car.side))
      for (const i of front ? [-1, 1] : []) {
        const wx = x + 1.16 * i * cos(a) + 1.25 * sin(a),
          wz = z + 1.16 * i * sin(a) - 1.25 * cos(a),
          h = this.effects.terrain(wx, wz, y) + 0.047
        if (tread) tread.front(n, wx, h, wz, vx * 0.9, vz * 0.9, a + (car.steer || 0) * 0.5, front)
        else
          fx.emit(
            'dust',
            wx,
            h + 0.09,
            wz,
            vx * 0.9,
            0,
            vz * 0.9,
            (n ? 0.5 : 2.6) * front * chip,
            2,
            h,
            a + (car.steer || 0) * 0.5
          )
      }
      for (const i of [-1, 1]) {
        const wheelX = x + 1.29 * i * cos(a) - 1.33 * sin(a),
          wheelZ = z + 1.29 * i * sin(a) + 1.33 * cos(a)
        const h = this.effects.terrain(wheelX, wheelZ, y) + 0.047
        fx.skids.dry =
          !!race.dust &&
          (deep > 0 ||
            (car.side > 500 ? !iced(c, car.s, car.side) : race.dust.under(car.s, car.side + 1.29 * i) > 0.57))
        fx.colors = race.dust ? ink(fx, c, car.side, fx.skids.dry) : fx.soil
        fx.skid(
          n * 2 + (i + 1) / 2,
          wheelX,
          h,
          wheelZ,
          a,
          tread ? tread.mark(skid || back > 0.2) : skid || back > 0.2 || deep > 0.12
        )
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
        if (tread) tread.rear(car, n, i, wheelX, h, wheelZ, a, skid, back)
        else if (race.dust && skid && speed > 12 && deep <= 0.1)
          tail(fx, car, n, i, wheelX, h, wheelZ, a, chip)
        else if (ground && speed > 12)
          fx.emit(
            'dust',
            wheelX,
            h + 0.09,
            wheelZ,
            vx,
            0,
            vz,
            ((dust ? 1.73 : skid ? 1.08 : back > 0.2 ? 1.6 : 0.21) + 4.5 * deep) * (n ? 0.35 : 1) * chip,
            dust || skid || back > 0.2 || deep > 0.1 ? 2 : 1,
            h,
            a - 0.6 * i
          )
        fx.colors = fx.soil
      }
      const push = car.boost > 0 ? 1 : !n && car.surge > 0.08 ? Math.min(1, car.surge) : 0
      if (push && !(car.burn > 0)) {
        // a flame for every bell. It leans with the road
        const rise = ground
          ? (car.side > 500
              ? c.floor(car.side, x + 3 * sin(a), z - 3 * cos(a)) -
                c.floor(car.side, x - 3 * sin(a), z + 3 * cos(a))
              : this.effects.terrain(x + 3 * sin(a), z - 3 * cos(a)) -
                this.effects.terrain(x - 3 * sin(a), z + 3 * cos(a))) / 6
          : 0
        let j = n * 8
        for (const e of this.cars[n].exits || JETS) {
          const o = this.cars[n].spot(e, car, (this.exit ??= new T.Vector3()))
          fx.flame(j++, o.x, o.y, o.z, vx, vz, a, e[3], rise, !n && this.ignition > 0 ? 1 : 0, push)
        }
      }
      if (car.boost > 0) {
        const q = this.cars[n].exits || JETS
        for (const e of q) {
          const o = this.cars[n].spot(e, car, (this.exit ??= new T.Vector3()))
          fx.emit(
            car.burn > 0 ? 'burn' : 'boost',
            o.x,
            o.y,
            o.z,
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
    }
    this.tread.rest()
    this.kit?.step()
    this.shock *= 0.838
    this.chase.step(race, c)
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
      ;[gradX, gradZ] = c.grade(x, z, GRADE)
    }
    if (p.side > 500) [gradX, gradZ] = c.lean(p.side, x, z, (this.tipped ??= [0, 0]))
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
    const squat = isPlayer ? 1.6 * this.chase.at.squat : 0
    root.position.y += 1.33 * Math.abs(squat)
    root.rotation.set(
      -tilt - squat + 0.1 * whip,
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
    shade.position.set(x, c.ground(x, z, y) + 0.414, z)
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
      strike,
      p.ride,
      p.twist || 0
    )
  }
  // The same race at any clock: what drives stands between its last tick and this one while it is drawn. a: 0..1
  show(t, dt, reverse, a = 1) {
    if (this.streaked !== this.scene) {
      this.streaked = this.scene
      streak(this.scene)
    }
    this.chase.put(this.race && !this.shot ? a : 1)
    this.draw(t, dt, reverse)
    this.chase.back()
  }
  draw(t, dt, reverse = false) {
    const { w, h, gl, cam, scene, race } = this
    // An early Enter still opens the menu immediately. Retain the last
    // frame until its complete replacement is ready to draw.
    if (this.preview && this.readyIo) {
      this.advanceIo(24) // nothing moves meanwhile
      if (this.readyIo) return
    }
    if (this.scenery.busy?.()) return // shaders still compiling: the menu keeps its last picture
    gl.info.reset()
    this.looks.begin()
    gl.clear()
    scroll(dt)
    if (this.c?.id === 3) dusty(this.preview ? null : this.race?.dust)
    this.tide?.tick(race && this.c.clock !== null ? race.time : null, this.sky, this.effects?.skids)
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
      const s = (c.data.view ?? [43, 129, 262, 92, 319, 13, 35][c.id]) + 17 * sin(this.panTime * 0.17)
      const p = c.at(s, -3),
        target = c.at(s + 26, 1.5)
      cam.position.set(p.x, p.y + 4.86, p.z)
      cam.fov = 58
      cam.lookAt(target.x, target.y + 1.3, target.z)
      cam.clearViewOffset()
      cam.updateProjectionMatrix()
      this.scenery.before?.(this, t)
      if (!this.noSky) this.sky.draw(cam, t)
      cam.setViewOffset(w, h, -0.145 * w, 0, w, h)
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
      const { x, y, look, range } = this.chase.spot(p, c, reverse, player() === 2 ? 0.3 : 0) // Drayman's roof is high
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
          const near = clamp((ahead - 1.78) / 1.5) // the camera steps back in the leap, the fade does not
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
      this.chase.place(cam, p, c, race, reverse, Math.max(0, 1.24 - w / h) * 9)
      for (const k of caves(c)) k.keep(cam.position, p, cam, dt)
      this.blast?.camera(cam, p, !!this.shot)
      if (!this.shot) this.ocean?.camera(cam, p)
      this.shot?.aim(cam, w, h, t)
      cam.updateProjectionMatrix()
      this.scenery.before?.(this, t)
      if (!this.noSky) this.sky.draw(this.ocean && !this.shot ? this.ocean.sight(cam) : cam, t)
      this.landmarks?.update(t, cam)
      this.effects.draw(cam, this.chase.lag)
      this.kit?.draw(t)
      run(p, this.shot || motion.matches ? 0 : this.chase.at.flow)
      this.wind.draw(
        cam,
        p,
        this.shot || motion.matches ? 0 : this.chase.at.flow * (scene.userData.lean ? 0.6 : 1),
        c,
        gl.domElement.height
      )
      this.aurora?.draw(cam, p)
      this.shower?.draw(gl.domElement.height, race?.count || 0)
      this.fracture?.draw(gl.domElement.height)
      this.ocean?.draw(t)
      this.blast?.draw(cam, this.cars, [p, ...race.cars])
    }
    gl.render(scene, cam)
    this.post.draw(
      {
        glow: race || this.preview ? ([0.75, 0.4, 1, 0.6, 1.1, 1.1, 1][this.c.id] ?? 0.8) : 1,
        rush: race && !this.shot && !motion.matches ? this.chase.at.rush : 0,
      },
      this.looks.flat
    )
    this.kit?.seven.over()
    this.looks.end()
  }
}
