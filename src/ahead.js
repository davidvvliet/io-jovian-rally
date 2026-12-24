// WHAT A RACE NEEDS IS MADE WHILE THE PLAYER STILL CHOOSES, a few milliseconds before each picture of a menu (view.idle). Pressing Start only finishes what is left.
//   job={course,scene,...}   a map that is being built. Its bites, in this order:
//     work    the map itself. Then it can be shown
//     more    what only the race needs of it: Io's tide. It may go on while the map is on show, so what is new stays hidden and no material changes before ready()
//     spare   what goes faster when it has been done once: karts, the line of the rivals, every shader of the race. Start does not wait for it
//   sliced(c)             is there a job for this course
//   newJob(c,view,away)   away: another scene is on show meanwhile, or none. job.hurry: somebody waits for it, so no rest and nothing that the first picture does as well
//   go(view,job,ms)       more, then spare
//   ready(job)            finishes `more`, and a town, and shows it
// The shaders: the whole of view.grid() is built once on a scene of its own, with a copy of every material of the map. All its materials are compiled there in the background, drawn once into one
// pixel on three points, and never disposed of. The renderer then keeps the program when a scene goes, so every later race on that map finds it as well
import * as T from 'three'
import { Course } from './course.js'
import { Race, GRAVITY_SCALE } from './physics.js'
import { lineFor } from './rivals.js'
import { Landmarks } from './landmarks.js'
import { buildVolcanoes } from './io.js'
import { icing } from './ice.js'
import { wonder } from './wonders.js'
import { layTrack } from './road.js'
import { surfaceMaterial, paintSurface, raceLine } from './surface.js'
import { crust } from './deep.js'
import { melting } from './fault.js'
import { finishBuild } from './mesh.js'
import { tilesOf } from './tiles.js'
import { TideView, teach } from './tide-view.js'
import { makeKart, models } from './kart.js'
import { player, kartOf } from './karts.js'
import { streak } from './streak.js'
const PAINT = {
  0: ['shoulder0', 'cliff5'],
  1: ['ground1', 'cliff1', 'road1', 'shoulder1', 'hot1'],
  2: ['ground2', 'cliff2', 'road2', 'shoulder2'],
  3: ['ground3', 'cliff3', 'road3', 'shoulder3'],
} // the textures of a map: 50 to 120 ms each
export const REST = true
const done = new Set() // REST: nothing to do in this picture any more, the driver is still at it
export const sliced = (c) => c.id < 4 || !!c.data.place
export function newJob(course, view, away = false) {
  const job = { course, view, scene: new T.Scene(), hidden: new Map(), away, hurry: false }
  job.work = world(job)
  job.more = course.tide ? tide(job) : null
  return job
}
function* world(job) {
  const { scene, course: c } = job
  job.scenery =
    c.id === 0 ? yield* buildVolcanoes(scene, c) : c.data.place ? wonder(scene, c) : yield* icing(scene, c)
  yield
  if (c.id === 0) {
    surfaceMaterial(0, 'deck')
    yield
    yield* melting()
  }
  for (const k of PAINT[c.id] ?? []) {
    yield* paintSurface(+k.at(-1), k.slice(0, -1))
    yield
  }
  job.track = yield* layTrack(scene, c)
  yield
  if (c.id < 4) {
    job.landmarks = new Landmarks(scene, c, true)
    yield* job.landmarks.build()
  }
  if (c.id === 3) yield* tilesOf(scene, (o, g, i) => (g.attributes.bone?.getX(i) > 0.5 ? Infinity : 0.5)) // as in view.load()
  if (job.away) while (job.scenery.build?.(6, job.view.gl)) yield // a town of its own; on show it goes up under the last picture, see warm() in wonders.js
  streak(scene) // show() teaches a scene before its first picture, and then this one was still empty
  if (c.id > 3) return
  raceLine(c.id)
  yield
  if (c.id === 1) crust()
  if (c.id === 3) yield* paintSurface(3, 'bare')
  yield // what the shaders of a road ask for: 40 to 110 ms
  yield* first(job)
}
// One thing drawn into a few dots nobody sees, of the same kind as the canvas. After that its shader, points and pictures are with the graphics card
let spot
const nothing = () => {}
function glance(view, bench, o) {
  const { gl, cam } = view,
    { visible, frustumCulled } = o,
    mask = o.layers.mask,
    own = Object.hasOwn(o, 'onBeforeRender'),
    before = o.onBeforeRender
  view.looks.begin()
  if (!gl.getRenderTarget()) {
    spot ??= Object.assign(
      new T.WebGLRenderTarget(4, 4, {
        samples: 4,
        generateMipmaps: false,
        colorSpace: T.SRGBColorSpace,
        internalFormat: 'RGBA8',
      }),
      { isXRRenderTarget: true }
    )
    gl.setRenderTarget(spot)
  } // see looks.js
  o.visible = true
  o.frustumCulled = false
  o.layers.enableAll()
  o.onBeforeRender = nothing
  bench.children = [o]
  gl.render(bench, cam)
  bench.children = []
  o.visible = visible
  o.frustumCulled = frustumCulled
  o.layers.mask = mask
  if (own) o.onBeforeRender = before
  else delete o.onBeforeRender
  gl.setRenderTarget(null)
}
// Before the map is shown for the first time: 100 to 250 ms in one picture otherwise. What only appears in a later lap is in it too
function* first(job) {
  yield* once(job.view, job.scene, () => job.hurry)
}
// And while the lights are on (view.lights): karts, effects, and all of the map for him who did not wait in the menu. What has been drawn once and is still the same is left out
export const last = (view) => once(view, view.scene, () => false)
const drawn = new WeakSet()
function* once(view, scene, hurry) {
  const { gl, cam } = view,
    list = [],
    had = new Set(),
    pictures = new Set(),
    bench = new T.Scene(),
    until = performance.now() + 3000,
    known = (m) => {
      const p = gl.properties.get(m)
      return p.currentProgram && p.__version === m.version
    }
  bench.fog = scene.fog
  bench.matrixWorldAutoUpdate = false
  scene.traverse((o) => {
    if (o.material && o.layers.mask && !(drawn.has(o) && [o.material].flat().every(known))) list.push(o)
  })
  yield
  for (const o of list)
    for (const m of [o.material].flat())
      if (!had.has(m)) {
        if (hurry()) return
        had.add(m)
        if (!known(m)) {
          gl.compile(o, cam, bench)
          yield
        }
        for (const v of [m.map, m.lightMap, ...Object.values(m.uniforms ?? {}).map((u) => u.value)])
          if (v?.isTexture && !v.isRenderTargetTexture && !v.isDepthTexture) pictures.add(v)
      }
  if (scene === view.scene) for (const v of view.ocean?.maps ?? []) pictures.add(v) // Europa's second map of holes comes into the shader only when the shelf breaks under somebody
  for (const v of pictures)
    if (gl.properties.get(v).__version !== v.version) {
      if (hurry()) return
      gl.initTexture(v)
      yield
    }
  while (
    !hurry() &&
    performance.now() < until &&
    ![...had].every((m) => gl.properties.get(m).currentProgram?.isReady() ?? true)
  )
    yield REST
  for (const o of list) {
    if (hurry()) return
    glance(view, bench, o)
    drawn.add(o)
    yield
  }
}
// THE BROWSER CLEARS ITS MEMORY BEFORE IT TAKES LONG. When there has been no full collection for 100 s, Chrome does a thorough one that stands for 40 to 60 ms: in every race that is longer than that.
// An ordinary one takes 5 to 12 ms. A page cannot ask for it, but it comes when enough memory has been handed out. So, 30 s after the last one, the race takes an empty array every 2 s until it has been: never written to,
// they take no room. Slowly, because the browser allows the more until the next one the faster it was asked. It took 2 to 14 of them.
// PIECES: then it has not worked, and nothing more is tried in this race. Only on computers with a mouse and 8 GB or more, and only where the browser says that something was collected
const PIECE = 2 ** 25,
  PIECES = 25,
  EVERY = 2000
let old = {},
  since = 0,
  held = [],
  given = 0,
  next = 0
const vain = new WeakSet() // the races in which it has not worked
const clears =
  navigator.deviceMemory >= 8 &&
  navigator.userAgentData?.mobile === false &&
  !navigator.maxTouchPoints &&
  typeof FinalizationRegistry === 'function'
const collected = clears
  ? new FinalizationRegistry(() => {
      since = performance.now()
      old = {}
      collected.register(old)
      held = []
      given = 0
    })
  : null
if (clears) {
  collected.register(old)
  addEventListener('visibilitychange', () => {
    held = []
  })
}
// race: the one that is being driven, once nothing is being made ready any more. In every picture, also of a menu: then without one, and nothing is held
export function tidy(race) {
  if (!clears) return
  if (!race) {
    if (held.length) held = []
    return
  }
  const now = performance.now()
  if (now - since > 20000) old = null // by now it is with the old things, which only a full collection takes away: when it goes, there was one
  if (now - since < 30000 || now < next || vain.has(race)) return
  next = now + EVERY
  try {
    held.push(new ArrayBuffer(PIECE))
    if (++given === PIECES) throw 0
    if (held.length > 5) held.shift()
  } catch {
    vain.add(race)
    held = []
    given = 0
  } // every second one brings about a small collection, and what has outlived two of them counts as old: only that brings on the full one
}
function* tide({ scene, course }) {
  const v = new TideView(scene, course, true)
  yield* v.build()
  scene.userData.tide = v
}
// One bite. The garage stands in the scene of the map while a kart is chosen: it is none of the map
function bite(job, work) {
  const { scene, hidden } = job,
    guest = scene.children.filter((o) => o.name === 'garage')
  for (const o of guest) scene.remove(o)
  const was = new Set(scene.children),
    r = work.next()
  for (const o of scene.children) if (!was.has(o)) hidden.set(o, o.visible)
  for (const o of hidden.keys()) o.visible = false
  for (const o of guest) scene.add(o)
  return r
}
export function go(view, job, ms) {
  const end = performance.now() + ms
  do {
    if (job.more) {
      if (bite(job, job.more).done) job.more = null
      continue
    }
    job.spare ??= spare(view, job)
    const r = job.spare.next()
    if (r.done || r.value === REST) return
  } while (performance.now() < end)
}
export function ready(job) {
  while (job.more) if (bite(job, job.more).done) job.more = null
  job.scenery?.build?.(1e9, job.view.gl) // the rest of a town. again.js notes next what belongs to the map: what came later would be gone after Restart
  for (const [o, v] of job.hidden) o.visible = v
  job.hidden.clear()
  job.scene.userData.tide?.wake()
}
function* spare(view, job) {
  const { course: c } = job
  yield* models([0, 1, 2, 3, 4].map((i) => kartOf(i)))
  lineFor(c, { gravityScale: GRAVITY_SCALE })
  yield
  if (c.id < 4 && !done.has(c.id)) {
    yield* rehearse(view, job)
    done.add(c.id)
  }
}
// Three points with the same attributes, so that the driver builds the same thing for them
function mini(g) {
  const q = g.isInstancedBufferGeometry ? new T.InstancedBufferGeometry() : new T.BufferGeometry()
  for (const [k, a] of Object.entries(g.attributes)) {
    const each = a.isInstancedBufferAttribute || a.data?.isInstancedInterleavedBuffer,
      data = new a.array.constructor(3 * a.itemSize)
    const b = each
      ? new T.InstancedBufferAttribute(data, a.itemSize, a.normalized)
      : new T.BufferAttribute(data, a.itemSize, a.normalized)
    if (a.gpuType) b.gpuType = a.gpuType
    q.setAttribute(k, b)
  }
  if (q.isInstancedBufferGeometry) q.instanceCount = 1
  q.boundingSphere = new T.Sphere(new T.Vector3(), 1)
  return q
}
// Another mesh on the very same points
function same(g) {
  const q = g.isInstancedBufferGeometry ? new T.InstancedBufferGeometry() : new T.BufferGeometry()
  q.attributes = { ...g.attributes }
  q.index = g.index
  q.groups = g.groups
  q.drawRange = g.drawRange
  q.boundingSphere = g.boundingSphere
  return q
}
function twin(o, m, shape = mini) {
  const g = o.isSprite ? null : shape(o.geometry),
    q = o.isSprite
      ? new T.Sprite(m)
      : o.isInstancedMesh
        ? new T.InstancedMesh(g, m, 1)
        : o.isPoints
          ? new T.Points(g, m)
          : o.isLineSegments
            ? new T.LineSegments(g, m)
            : o.isLine
              ? new T.Line(g, m)
              : new T.Mesh(g, m)
  if (o.instanceColor) q.instanceColor = new T.InstancedBufferAttribute(new Float32Array(3), 3)
  q.name = o.name
  q.userData = { ...o.userData }
  q.frustumCulled = false
  return q
}
// The same material once more, with the very same uniforms: only what is changed in it is changed for itself
let ids = -1
function copy(m) {
  const q = Object.assign(Object.create(Object.getPrototypeOf(m)), m, {
    uuid: T.MathUtils.generateUUID(),
    userData: { ...m.userData },
    _listeners: undefined,
  })
  if (m.uniforms) q.uniforms = { ...m.uniforms }
  Object.defineProperty(q, 'id', { value: ids-- })
  return q
}
function* rehearse(view, job) {
  const { gl, cam } = view,
    { id } = job.course,
    c = new Course(id)
  yield
  lineFor(c, { gravityScale: GRAVITY_SCALE })
  yield
  const race = new Race(c, 'race', 1, () => {}, 932, {}, { kit: true })
  yield
  const set = new T.Scene(),
    { pupils } = job.scene.userData.tide ?? {},
    learn = new Set(pupils ?? []),
    copies = new Map()
  set.fog = job.scene.fog.clone()
  set.background = job.scene.background
  set.userData = { ...job.scene.userData, course: c, pack: undefined, tide: { tick() {}, wake() {} } }
  // A few things of the last lap are measured on the meshes of the map, and kept: so they are all here, with their own points. Nothing of this scene is ever drawn
  for (const root of job.scene.children)
    if (root.name !== 'garage') {
      root.updateMatrixWorld(true)
      root.traverse((o) => {
        const m = o.material
        if (!m || Array.isArray(m) || o.userData.piece) return
        let a = copies.get(m)
        if (!a) {
          copies.set(m, (a = copy(m)))
          if (learn.has(m)) teach(a)
        }
        const q = twin(o, a, same)
        o.matrixWorld.decompose(q.position, q.quaternion, q.scale)
        set.add(q)
      })
    }
  yield
  const v = Object.assign(Object.create(view), {
    scene: set,
    c,
    race,
    preview: false,
    shot: null,
    ghost: null,
    scenery: () => {},
    track: null,
    landmarks: null,
    job: null,
    chase: { reset() {} },
    graphics: { reset() {}, detail() {} },
  })
  yield* models([player()], true)
  v.cars = [makeKart(set, player())]
  yield
  yield* v.lineUp(c, race)
  streak(set)
  yield
  // Everything that has a material now, one each
  const all = [],
    had = new Set(),
    bench = new T.Scene()
  bench.fog = set.fog
  set.traverse((o) => {
    for (const m of [o.material].flat())
      if (m && !had.has(m)) {
        had.add(m)
        const q = twin(o, m)
        q.layers.enableAll()
        all.push(q)
      }
  })
  for (const q of all) {
    gl.compile(q, cam, bench)
    yield
  }
  const up = (q) => gl.properties.get(q.material).currentProgram?.isReady() ?? true,
    until = performance.now() + 5000
  while (performance.now() < until && !all.every(up)) yield REST
  // Compiled is not ready: the driver finishes a shader when something is first drawn with it
  for (const q of all) {
    glance(view, bench, q)
    if (!q.isSprite) q.geometry.dispose()
    if (q.isInstancedMesh) q.dispose()
    yield
  }
}
