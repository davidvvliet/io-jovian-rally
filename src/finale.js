// What happens after the flag. Two scenes share one small interface, held by the view:
//
//   new Finale(view,race)     the finish: a trackside pass in slow motion, an orbit while
//                             the kart slides to a stop beside the track, then a quiet
//                             scene that stays alive behind the results panel
//   podium(view,score)        the cup: top three karts on Io. score is [{name,pt}], best first
//
//   view.shot                 the one in charge of the camera. View.load clears it
//   .card                     HTML for the title that runs over it
//   .update(dt)               once a frame, real seconds
//   .done                     true when it is time for the results. Keep updating after that
//   .skip()                   any key. The first .6 s ignore it: thumbs are still steering
//   .aim(cam,w,h,t)           called by View.draw
//   .dispose()                lets go of the camera. Everything built for the podium lives in
//                             view.scene, so the next View.load frees it
//
// Rivals are stepped exactly as main.js steps them to the flag, without the player, so
// every finishing time comes out the same as if nobody had watched.
import * as T from 'three'
import { Course, STEP, angle } from './course.js'
import { Batch, PI, TAU, clamp, lerp, random, shadow, makeCanvas } from './mesh.js'
import { makeKart } from './kart.js'
import { DRIVERS } from './rivals.js'
import { player, kartOf } from './karts.js'
import { groundSheet } from './road.js'
import { volcanoes } from './io.js'
import { arch, robot } from './props.js'
import { format, place } from './ui.js'

const sin = Math.sin,
  cos = Math.cos
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const smooth = (x, a = 0, b = 1) => {
  x = clamp((x - a) / (b - a))
  return x * x * (3 - 2 * x)
}
const near = (d, l) => d - l * Math.round(d / l)
const card = (head, title, sub, cup = '') =>
  '<div class="finale' +
  cup +
  '"><div class="head">' +
  head +
  '</div><h1>' +
  title +
  '</h1><h2>' +
  sub +
  '</h2><p>Any key to continue</p></div>'
const ordinal = (n) => n + '<sup>' + place(n).slice(1) + '</sup>'
// The panel takes the left of a wide screen, or the bottom of a tall one. Slide the picture clear of it.
const shift = (cam, w, h, k) =>
  w / h < 1.15
    ? cam.setViewOffset(w, h, 0, 0.2 * h * k, w, h)
    : cam.setViewOffset(w, h, -0.21 * w * k, 0, w, h)

const EDGE = 8.9,
  CUT = 1.75,
  END = 4 // metres from the centre, then seconds
export class Finale {
  constructor(view, race) {
    view.shot = this
    const c = (this.c = race.course),
      p = (this.p = race.player),
      trial = !race.cars.length
    this.view = view
    this.race = race
    this.calm = calm()
    this.age = this.clock = this.drift = 0
    this.done = this.over = false
    // Stop on the flattest stretch of the first straight, with no marker post right before the lens
    let flat = 9
    for (let s = 44; s < 70; s += 2) {
      const a = c.at(s, -EDGE).y,
        post = (((c.size - s + 8.5) % (7 * c.size)) + 7 * c.size) % (7 * c.size)
      const k =
        Math.hypot(c.at(s, EDGE).y - a, 2 * (c.at(s + 4, -EDGE).y - c.at(s - 4, -EDGE).y)) +
        s * 0.004 +
        (post > 0.8 && post < 6) * 2
      if (k < flat) {
        flat = k
        this.home = s
      }
    }
    this.stop = race.laps * c.len + this.home
    this.brake = Math.max(17, p.speed ** 2 / 2 / (this.home - 6))
    if (view.ghost) view.ghost.root.visible = false
    // Stop where the last picture has Jupiter in it, with the road and the traffic on the other side.
    const road = c.at(this.stop).a,
      jupiter = Math.atan2(0.344, 1)
    this.yaw = road + clamp(angle(jupiter - road), -0.3, 0.3)
    this.side = angle(this.yaw - road) < 0 ? 1 : -1
    this.spin = -this.side * (PI - 0.8)
    const q = c.at(p.s, p.side)
    this.gap = [p.x - q.x, p.z - q.z, angle(p.a - q.a)]
    this.card = card(
      c.data.name + ' • ' + c.data.track,
      trial ? format(race.time / (race.pace || 1)) : ordinal(race.place),
      trial ? '' : format(race.time / (race.pace || 1))
    )
  }
  skip() {
    if (this.age > 0.6) this.over = true
  }
  dispose() {
    if (this.view.shot === this) this.view.shot = null
  }
  update(dt) {
    this.age += dt
    const slow = this.done ? 1 : lerp(0.36, 1, smooth(this.age, 0.75, 1.35))
    for (this.clock += dt * slow; this.clock >= STEP; this.clock -= STEP) this.tick()
    if (!this.done && (this.over || this.age > END)) {
      this.done = true
      this.cut = this.age
      Object.assign(this.p, { s: this.stop, side: this.side * EDGE, speed: 0, boost: 0, air: 0 })
      this.gap = [0, 0, 0]
      this.drive()
    }
  }
  tick() {
    this.race.cpu.step(STEP)
    this.drive()
    this.view.step()
  }
  // Brake, pull over and spin the kart round to face the way it came.
  drive() {
    const { p, c, gap } = this,
      left = Math.max(0, this.stop - p.s),
      lastX = p.x,
      lastZ = p.z
    p.speed += clamp(Math.min(53, Math.sqrt(2 * this.brake * left)) - p.speed, -55 * STEP, 17 * STEP)
    if (left < 0.02) p.speed = 0
    p.s += Math.min(left, Math.max(p.speed, 0.5) * STEP)
    // Wait for a gap in the traffic: the rivals cannot see this kart any more.
    const want = this.side * EDGE - p.side
    const blocked = this.race.cars.some(
      (r) =>
        Math.abs(near(r.s - p.s, c.len)) < 6 &&
        (r.side - p.side) * want > 0 &&
        Math.abs(r.side - p.side) < 3.3
    )
    this.drift = lerp(
      this.drift,
      blocked ? 0 : clamp(want * 2.4, -10, 10) * clamp(p.speed / 14) * smooth(this.home - left, 8, 20),
      0.11
    )
    p.side += this.drift * STEP
    const q = c.at(p.s, p.side),
      turn = smooth(1 - left / 27),
      sliding = turn > 0.02 && p.speed > 5
    for (let i = 0; i < 3; i++) gap[i] *= 0.94
    p.x = q.x + gap[0]
    p.z = q.z + gap[1]
    p.vx = (p.x - lastX) / STEP
    p.vz = (p.z - lastZ) / STEP
    p.heading = q.a
    p.a = q.a + gap[2] + Math.atan2(this.drift, Math.max(9, p.speed)) * (1 - turn) + this.spin * turn
    p.drift = sliding ? Math.sign(this.spin) : 0
    p.charge = sliding ? 0.7 : 0
    p.steer = lerp(p.steer, sliding ? -0.8 * p.drift : this.done ? -0.45 * p.drift : this.drift * 0.03, 0.12)
    p.boost = Math.max(0, p.boost - STEP)
    p.roll += ((p.speed * STEP) / 0.55) * (1 - turn)
    p.damping += (-196 * p.spring - 18 * p.damping) * STEP
    p.spring += p.damping * STEP
    // A finish in mid-air, or over a ramp, still has to come down.
    let floor = q.y
    for (const j of c.jumps) {
      const d = near(p.s - j.s, c.len)
      if (Math.abs(p.side - j.x) < 3 && d > -7 && d <= 0) floor += (7 + d) * 0.15
    }
    if (p.y - floor < (p.air ? 0.02 : 0.3)) {
      p.vy = clamp((floor - p.y) / STEP, -8, 8)
      p.y = floor
    } else {
      p.vy -= c.gravity * 3.5 * STEP
      p.y = Math.max(floor, p.y + p.vy * STEP)
    }
    p.air = Math.max(0, p.y - floor)
    p.tilt = lerp(
      p.tilt,
      (c.ground(p.x + sin(p.a), p.z - cos(p.a)) - c.ground(p.x - sin(p.a), p.z + cos(p.a))) / 2,
      this.done ? 1 : 0.2
    )
  }
  aim(cam, w, h) {
    const { c, p, age } = this,
      thin = Math.max(0, 1.5 - w / h) * 22
    const look = (x, y, z, tx, ty, tz) => {
      cam.position.set(x, Math.max(y, c.ground(x, z) + 0.7), z)
      cam.lookAt(tx, ty, tz)
    }
    cam.clearViewOffset()
    if (this.done || (this.calm && age > CUT)) {
      // Last picture: low on the shoulder, looking up the road
      const k = this.calm ? 0 : this.age - this.cut,
        q = c.at(this.stop, this.side * EDGE)
      const a = this.yaw + 0.085 * sin(k * 0.16),
        r = 8.9 - 0.7 * smooth(k, 0, 9)
      look(q.x - r * sin(a), q.y + 1.18 + 0.2 * sin(k * 0.11), q.z + r * cos(a), q.x, q.y + 1.5, q.z)
      cam.fov = 40 + thin
      shift(cam, w, h, 1)
    } else if (age < CUT) {
      // Trackside, a hand above the shoulder. Reduced motion gets a fixed camera facing the gantry.
      const q = c.at(this.calm ? 30 : 14, -10.6)
      if (this.calm) {
        const f = c.at(2, -3)
        look(q.x, q.y + 1.1, q.z, f.x, f.y + 2.2, f.z)
        cam.fov = 46 + thin
        return
      }
      look(q.x, q.y + 0.75, q.z, p.x, p.y + 1.05, p.z)
      const d = Math.hypot(p.x - q.x, p.z - q.z)
      cam.fov = clamp((2 * Math.atan(3.3 / d) * 180) / PI, 20, 50) + thin
    } else {
      // Rise from the nose round to the road side
      const k = smooth(age, CUT - 0.5, END + 0.3),
        a = p.heading - this.side * lerp(0.12, 1.05, k),
        r = lerp(8.6, 7.1, k)
      look(p.x + r * sin(a), p.y + lerp(0.85, 2.75, k), p.z - r * cos(a), p.x, p.y + 1, p.z)
      cam.fov = 44 + thin
    }
  }
}

// ---- The podium ------------------------------------------------------------------------------------
// Steel deck, three plinths with name boards, the start gantry behind. The top three stand in front of their
// empty karts, the winner with the trophy. Seven draw calls and the floor: structure, boards, contact shadow, people,
// their shadows, foil, and one additive mesh for everything that shines.
const SUN = new T.Vector3(-0.7, 0.62, 0.42).normalize()
const deck = 0.42,
  steps = [
    { x: 0, h: 2 },
    { x: -5.05, h: 1.52 },
    { x: 5.05, h: 1.16 },
  ],
  W = 4.95,
  D = 6.4
const steel = 0x5c6167,
  dark = 0x2a2d32,
  black = 0x0c0e11,
  pale = 0xb9b6ab,
  orange = 0xc9480f,
  warm = 0xffd9a0
const ink = new T.Color(),
  dust = new T.Color(0x8a6a3a),
  n = new T.Vector3(),
  e1 = new T.Vector3(),
  e2 = new T.Vector3()

// A plated panel: o is a corner, u and v its edges. Every plate gets its own tone, with the seam
// dark behind it. Sunlight is baked; shade(x,y,z) multiplies it, dirt creeps up from the bottom edge.
function plates(b, o, u, v, nx, ny, c, { gap = 0.03, dirt = 0, vary = 0.16, shade, glow = 0 } = {}) {
  e1.fromArray(u)
  e2.fromArray(v)
  const a = e1.length(),
    d = e2.length()
  n.crossVectors(e1, e2).normalize()
  const lit = glow || 0.2 + 0.13 * Math.max(0, n.z) + 0.95 * Math.max(0, n.dot(SUN)),
    lift = n.clone().multiplyScalar(0.012).toArray()
  const at = (s, t, k) => o.map((q, i) => q + u[i] * s + v[i] * t + lift[i] * k)
  if (gap) b.face(ink.set(black).multiplyScalar(lit), at(0, 0, 0), at(1, 0, 0), at(1, 1, 0), at(0, 1, 0))
  const gx = gap / a / 2,
    gy = gap / d / 2
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < ny; j++) {
      const tone = lit * (1 - vary * rnd()),
        s = [i / nx + gx, (i + 1) / nx - gx],
        t = [j / ny + gy, (j + 1) / ny - gy]
      const pts = [
        [s[0], t[0]],
        [s[1], t[0]],
        [s[1], t[1]],
        [s[0], t[1]],
      ].map((q) => at(...q, 1))
      b.face(0, ...pts)
      pts.forEach((p, k) => {
        const low = dirt * (1 - (k > 1 ? j + 1 : j) / ny),
          q = tone * (shade?.(...p) ?? 1)
        ink
          .set(c)
          .lerp(dust, clamp(low * (0.7 + 0.5 * rnd())))
          .multiplyScalar(q)
        ink.toArray(b.rgb, b.rgb.length - 12 + k * 3)
      })
    }
}
let rnd = random(5)
function structure(b) {
  rnd = random(5)
  const X = 10,
    Z = 5
  // Taller neighbours throw a hard shadow to the right and back. The lamps fill it a little.
  const cast = (x, y, z) => {
    for (const s of steps) {
      const k = (s.h - y) / SUN.y
      if (k <= 0.02) continue
      const u = x + SUN.x * k,
        w = z + SUN.z * k
      if (Math.abs(u - s.x) < W / 2 && Math.abs(w) < D / 2) return 0.34
    }
    return 1
  }
  plates(b, [-X, deck, Z], [2 * X, 0, 0], [0, 0, -2 * Z], 24, 11, steel, {
    gap: 0.05,
    shade: cast,
    vary: 0.26,
  })
  plates(b, [-X, -0.1, Z], [2 * X, 0, 0], [0, deck, 0], 16, 1, dark, { dirt: 0.8 })
  for (const s of [-1, 1])
    plates(b, s < 0 ? [-X, -0.1, -Z] : [X, -0.1, Z], [0, 0, -2 * Z * s], [0, deck, 0], 8, 1, dark, {
      dirt: 0.8,
    })
  // Hazard lip along the front of the deck
  for (let i = 0; i < 48; i++) {
    const x = -X + (i * X) / 24,
      w = X / 24,
      q = (d, y) => [d, y, Z + 0.02]
    b.face(
      ink.set(i % 2 ? 0xc98a12 : black).multiplyScalar(0.55 + 0.2 * rnd()),
      q(x, deck - 0.13),
      q(x + w, deck - 0.13),
      q(x + w + 0.1, deck),
      q(x + 0.1, deck)
    )
  }
  steps.forEach(({ x, h }, i) => {
    const l = x - W / 2,
      r = x + W / 2,
      z = D / 2,
      tint = [0xd99a1c, 0xaab2ba, 0x9a5a2c][i]
    plates(b, [l, h, z], [W, 0, 0], [0, 0, -D], 6, 7, 0x6b7076, { gap: 0.045, shade: cast, vary: 0.24 })
    plates(b, [l, deck, z], [W, 0, 0], [0, h - deck, 0], 5, 2, steel, {
      gap: 0.05,
      dirt: 0.3,
      shade: (q, y) => lerp(0.42, 1.15, smooth(y, h - 0.9, h)),
    })
    plates(b, [l, deck, -z], [0, 0, D], [0, h - deck, 0], 5, 1, steel, { gap: 0.05, dirt: 0.35, shade: cast })
    plates(b, [r, deck, z], [0, 0, -D], [0, h - deck, 0], 5, 1, steel, { gap: 0.05, dirt: 0.35 })
    // Painted edge in the metal's own colour, then a lit strip under the lip
    b.box(tint, [x, h + 0.02, z - 0.06], [W + 0.12, 0.1, 0.2])
    b.box(tint, [x, h + 0.02, 0.06 - z], [W + 0.12, 0.1, 0.2])
    for (const s of [-1, 1]) b.box(tint, [x + s * (W / 2 - 0.04), h + 0.02, 0], [0.2, 0.1, D])
    b.box(warm, [x, h - 0.075, z + 0.03], [W - 0.1, 0.045, 0.05], undefined, 0, -1)
    // Corner posts and tie-downs
    for (const s of [-1, 1]) {
      b.box(steel, [x + s * (W / 2 - 0.02), (h + deck) / 2, z + 0.05], [0.2, h - deck, 0.14])
      for (const q of [-1, 1])
        b.ring(steel, [x + s * 2.28, h + 0.05, q * 2.7], 0.11, 0.025, [PI / 2, 0, 0], 8)
    }
  })
  // Floodlights slung under the gantry beam, aimed down at the karts
  for (const [x, y, z] of lampSpots)
    b.at([x, y, z], [0.32, -x * 0.05, 0], () => {
      b.box(steel, [0, 0.5, 0], [0.08, 0.6, 0.08])
      b.box(steel, [0, 0.3, 0], [1.02, 0.07, 0.1])
      b.box(dark, [0, 0, -0.04], [0.9, 0.62, 0.34])
      b.box(0x90959b, [0, 0, 0.13], [0.98, 0.7, 0.05])
      b.box(0xf4f8ff, [0, 0, 0.165], [0.74, 0.44, 0.02], undefined, 0, -1)
      for (let i = -2; i < 3; i++) b.box(steel, [i * 0.17, 0, -0.24], [0.05, 0.5, 0.1])
    })
  // Power feeds across the deck and a flight case, so it looks rigged and not delivered
  for (const s of [-1, 1]) {
    for (let k = 0; k < 7; k++)
      b.tube(
        black,
        [s * (8.4 + k * 0.42), deck + 0.05, 3.7 + 0.2 * sin(k * 1.4)],
        0.045,
        0.045,
        0.5,
        [0, sin(k) * 0.5, PI / 2],
        5
      )
    b.box(0x3a3d44, [s * 9.3, deck + 0.4, -1.7], [1.3, 0.8, 0.9])
    b.box(pale, [s * 9.3, deck + 0.62, -1.24], [1.32, 0.05, 0.03])
    b.box(steel, [s * 9.3, deck + 0.4, -1.24], [0.3, 0.12, 0.05])
  }
}
const lampSpots = [-7.6, -6.4, -2.1, -0.9, 0.9, 2.1, 6.4, 7.6].map((x) => [x, 7.55, -6.3])

// Names on lit boards across the plinths. One canvas, one mesh.
function boards(scene, names) {
  const g = makeCanvas(1024, 512),
    pos = [],
    uv = [],
    ix = []
  g.fillStyle = '#05070b'
  g.fillRect(0, 0, 1024, 384)
  g.textBaseline = 'middle'
  names.forEach((name, i) => {
    const y = i * 128
    g.fillStyle = ['#ffbd23', '#d5dde6', '#d98a4c'][i]
    g.fillRect(14, y + 14, 120, 100)
    g.fillStyle = '#090c14'
    g.font = '100px Rally'
    g.textAlign = 'center'
    g.fillText(i + 1, 74, y + 68)
    g.fillStyle = '#fff3dc'
    g.textAlign = 'left'
    g.font = '92px Rally'
    g.fillText(name.toUpperCase(), 170, y + 69, 836)
    const { x, h } = steps[i],
      w = 4.42,
      t = 0.58,
      z = D / 2 + 0.05,
      Y = h - 0.14,
      k = pos.length / 3
    pos.push(x - w / 2, Y - t, z, x + w / 2, Y - t, z, x + w / 2, Y, z, x - w / 2, Y, z)
    uv.push(0, 1 - (y + 128) / 512, 1, 1 - (y + 128) / 512, 1, 1 - y / 512, 0, 1 - y / 512)
    ix.push(k, k + 1, k + 2, k, k + 2, k + 3)
  })
  // Rows of dots, as on a real matrix board
  g.fillStyle = '#0004'
  for (let y = 0; y < 384; y += 4) g.fillRect(0, y, 1024, 1.3)
  for (let x = 0; x < 1024; x += 4) g.fillRect(x, 0, 1.3, 384)
  // Race numbers for the suits, white on black, in the last row
  g.fillStyle = '#000'
  g.fillRect(0, 384, 1024, 128)
  g.fillStyle = '#fff'
  g.textAlign = 'center'
  g.font = 'italic 900 104px "Arial Black",Impact,Arial'
  people.forEach((q, i) => g.fillText(q.num, ((i + 0.5) * 1024) / 6 - 4, 452, 150))
  const map = new T.CanvasTexture(g.canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(ix)
  scene.add(new T.Mesh(geo, new T.MeshBasicMaterial({ map })))
  return map
}

// ---- Pilots on foot --------------------------------------------------------------------------------
// The same suits, helmets and numbers as in the karts, standing 2.3 m tall and facing +z. Each is a set of
// rigid parts on 15 bones, plus bone 15 for the trophy; elbows, knees and waist blend between two. A pose
// says where hips, head and hands are, and two-link IK does the limbs. All of them share one draw call.
const people = [
  // a, b: livery. man: shoulder width, height
  { num: '07', a: 0xf5460c, b: 0xf6f0e2, suit: 0xb7b1a4, visor: 0xffa63c, lid: 'swift', man: [1, 1] },
  { num: '22', a: 0x0c70c8, b: 0xd3d9dd, suit: 0x1d3f78, visor: 0x9fc4ff, lid: 'crest', man: [0.95, 1.03] },
  { num: '41', a: 0xe2a010, b: 0x222326, suit: 0x3a3a3b, visor: 0xffc060, lid: 'brim', man: [1.14, 1.02] },
  { num: '88', a: 0x0b9c6b, b: 0x2b3035, suit: 0xa9b0a6, visor: 0x58ffb0, lid: 'tail', man: [0.94, 0.96] },
  { num: '13', a: 0xb01230, b: 0x1d1e21, suit: 0x26262b, visor: 0xff5a3c, lid: 'stripe', man: [1.05, 0.98] },
  { num: '56', a: 0x6d36bd, b: 0xc4c6cc, suit: 0xc9c6d6, visor: 0xb58cff, lid: 'bubble', man: [0.91, 0.95] },
]
const V = (x, y, z) => new T.Vector3(x, y, z),
  sides = [1, -1] // left is +x
const HIPS = 0,
  CHEST = 1,
  HEAD = 2,
  CUP = 15,
  arm = (s) => (s > 0 ? 3 : 6),
  leg = (s) => (s > 0 ? 9 : 12)
const rest = [
  [0, 1.1, 0],
  [0, 1.22, 0],
  [0, 1.78, -0.01],
]
for (const s of sides) rest.push([s * 0.33, 1.63, -0.02], [s * 0.33, 1.22, -0.02], [s * 0.33, 0.83, -0.02])
for (const s of sides) rest.push([s * 0.135, 1.06, 0], [s * 0.135, 0.59, 0], [s * 0.135, 0.12, 0])
rest.push([0, 0, 0])

// A sheet of points f(i,j), closed in i, faces outward when i runs from +z to +x and j runs up.
function grid(nu, nv, f, loop = true) {
  const p = [],
    ix = [],
    w = nu + !loop
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i < w; i++) {
      p.push(...f(i, j))
      if (j && (loop || i < nu)) {
        const q = (i + 1) % w,
          a = (j - 1) * w,
          b = j * w
        ix.push(a + i, a + q, b + q, a + i, b + q, b + i)
      }
    }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  g.setIndex(ix)
  g.computeVertexNormals()
  g.quads = true
  return g
}
// Rows from the bottom up: [y, half width, half depth, z]
const loft = (rows, k = 14, e = 2.3) =>
  grid(k, rows.length - 1, (i, j) => {
    const [y, w, d = w, z = 0] = rows[j],
      a = (i / k) * TAU,
      f = (q) => Math.sign(q) * Math.abs(q) ** (2 / e)
    return [f(sin(a)) * w, y, z + f(cos(a)) * d]
  })
const box = (...s) => new T.BoxGeometry(...s),
  ball = (r, k = 12) => new T.SphereGeometry(r, k, Math.ceil(k * 0.7))
const turned = (pts, k = 28) =>
  new T.LatheGeometry(
    pts.map((p) => new T.Vector2(...p)),
    k
  )
const at = V()
class Figure {
  constructor() {
    this.xyz = []
    this.norm = []
    this.rgb = []
    this.look = []
    this.rig = []
    this.uv = []
  }
  // c: colour, or a function of a triangle's centre. bone: index, or a function of the point -> [bone, bone, share of the second]
  // look: gloss, metal, kind (1 prints from the number sheet)
  put(geo, c, bone, { p = [0, 0, 0], r = [0, 0, 0], s = 1, gloss = 0.12, metal = 0, kind = 0, uv } = {}) {
    const step = geo.quads ? 6 : 3 // a quad takes one colour, so seams run straight
    if (geo.index) geo = geo.toNonIndexed()
    const m = new T.Matrix4().compose(
      V(...p),
      new T.Quaternion().setFromEuler(new T.Euler(...r)),
      typeof s === 'number' ? V(s, s, s) : V(...s)
    )
    const nm = new T.Matrix3().getNormalMatrix(m),
      { position: P, normal: N, uv: U } = geo.attributes,
      q = V()
    for (let i = 0; i < P.count; i++) {
      if (typeof c !== 'function') {
        if (!i) ink.set(c)
      } else if (i % step === 0) {
        q.set(0, 0, 0)
        for (let k = 0; k < step; k++) q.add(at.fromBufferAttribute(P, i + k))
        q.divideScalar(step)
        ink.set(c(q.x, q.y, q.z))
      }
      q.fromBufferAttribute(P, i).applyMatrix4(m)
      this.xyz.push(q.x, q.y, q.z)
      const [a, b, w] = typeof bone === 'function' ? bone(q) : [bone, bone, 0]
      this.rig.push(a, b, w * 255, 0)
      q.fromBufferAttribute(N, i).applyNormalMatrix(nm)
      this.norm.push(q.x * 127, q.y * 127, q.z * 127, 0)
      this.rgb.push(Math.sqrt(ink.r) * 255, Math.sqrt(ink.g) * 255, Math.sqrt(ink.b) * 255, 0)
      this.look.push(gloss * 255, metal * 255, kind * 255, 0)
      this.uv.push(...(uv ? [lerp(uv[0], uv[2], U.getX(i)), lerp(uv[1], uv[3], U.getY(i))] : [0, 0]))
    }
  }
}
const bend = (a, b, lo, hi) => (q) => [a, b, 1 - smooth(q.y, lo, hi)] // b takes over below lo
const cell = (k) => [k / 6, 0, (k + 1) / 6, 0.25] // row 4 of the sheet boards() draws
function* pilot(id) {
  const {
      a: A,
      b: B,
      suit,
      visor,
      lid,
      man: [wide],
    } = people[id],
    f = new Figure(),
    dark = 0x2b2c31,
    seam = 0x3c3d40,
    iron = 0x8d9298
  const metal = { gloss: 0.75, metal: 1 }
  // Trunk: seat, waist bellows, chest with the coloured yoke, pressure collar
  f.put(
    loft(
      [
        [0.95, 0.13, 0.12],
        [1.0, 0.2, 0.155],
        [1.08, 0.225, 0.165],
        [1.16, 0.222, 0.155],
        [1.19, 0.232, 0.166],
        [1.22, 0.222, 0.155],
        [1.25, 0.234, 0.168],
        [1.29, 0.232, 0.16],
        [1.4, 0.275 * wide, 0.178, 0.004],
        [1.52, 0.322 * wide, 0.188, 0.0],
        [1.63, 0.335 * wide, 0.178, -0.012],
        [1.7, 0.275 * wide, 0.158, -0.016],
        [1.76, 0.17, 0.14, -0.012],
        [1.8, 0.16, 0.135, -0.01],
      ],
      20,
      2.4
    ),
    (x, y, z) =>
      y > 1.55 ? A : y > 1.15 && y < 1.27 ? seam : Math.abs(x) > 0.19 * wide && y > 1.26 ? seam : suit,
    (q) => [HIPS, CHEST, smooth(q.y, 1.12, 1.3)]
  )
  f.put(new T.TorusGeometry(0.19, 0.027, 6, 20), iron, CHEST, {
    p: [0, 1.785, -0.01],
    r: [PI / 2, 0, 0],
    ...metal,
  })
  f.put(
    loft(
      [
        [1.74, 0.165, 0.15],
        [1.8, 0.15, 0.14],
        [1.85, 0.165, 0.15],
        [1.9, 0.15, 0.14],
        [1.95, 0.165, 0.15],
      ],
      16
    ),
    0x1b1a1a,
    (q) => [CHEST, HEAD, smooth(q.y, 1.78, 1.9)],
    { p: [0, 0, -0.01] }
  )
  f.put(
    loft(
      [
        [1.095, 0.236, 0.176],
        [1.145, 0.236, 0.172],
      ],
      20,
      2.4
    ),
    dark,
    HIPS,
    { gloss: 0.4 }
  )
  f.put(box(0.09, 0.055, 0.03), iron, HIPS, { p: [0, 1.12, 0.178], ...metal })
  // Chest pack, number on the breast, life support with the number behind
  f.put(box(0.2, 0.13, 0.07), dark, CHEST, { p: [-0.085, 1.38, 0.19], r: [-0.06, 0, 0], gloss: 0.5 })
  f.put(box(0.05, 0.022, 0.01), 0xffb43c, CHEST, { p: [-0.13, 1.415, 0.228], kind: 0.5 })
  f.put(box(0.05, 0.022, 0.01), 0xbfeaff, CHEST, { p: [-0.05, 1.415, 0.228], kind: 0.5 })
  f.put(box(0.21, 0.15, 0.012), B, CHEST, { p: [0.115, 1.475, 0.198], r: [-0.1, 0.12, 0] })
  f.put(new T.PlaneGeometry(0.2, 0.14), B, CHEST, {
    p: [0.1158, 1.476, 0.2055],
    r: [-0.1, 0.12, 0],
    kind: 1,
    uv: cell(id),
  })
  f.put(
    loft(
      [
        [1.19, 0.18, 0.09],
        [1.22, 0.225, 0.115],
        [1.6, 0.235, 0.12],
        [1.68, 0.2, 0.095],
      ],
      12,
      5
    ),
    B,
    CHEST,
    { p: [0, 0, -0.27], gloss: 0.5 }
  )
  f.put(box(0.36, 0.2, 0.02), A, CHEST, { p: [0, 1.5, -0.39], gloss: 0.5 })
  f.put(new T.PlaneGeometry(0.34, 0.19), A, CHEST, {
    p: [0, 1.5, -0.4015],
    r: [0, PI, 0],
    kind: 1,
    uv: cell(id),
  })
  for (let k = 0; k < 4; k++)
    f.put(box(0.3, 0.024, 0.03), seam, CHEST, { p: [0, 1.25 + k * 0.042, -0.385], ...metal })
  for (const s of sides) {
    yield
    f.put(
      new T.TubeGeometry(
        new T.CatmullRomCurve3([
          V(s * 0.15, 1.62, -0.33),
          V(s * 0.25, 1.76, -0.32),
          V(s * 0.27, 1.88, -0.17),
          V(s * 0.2, 1.93, 0.02),
        ]),
        12,
        0.026,
        6
      ),
      seam,
      (q) => [CHEST, HEAD, smooth(q.y, 1.72, 1.88)],
      { gloss: 0.3 }
    )
    // Arm: shoulder cap, sleeve with a band, bellows at the elbow, gauntlet
    const u = arm(s),
      x = s * 0.33,
      at = { p: [x, 0, -0.02] }
    f.put(ball(0.142, 14), A, u, { p: [x, 1.63, -0.02], s: [1, 1.02, 1] })
    f.put(
      loft(
        [
          [0.86, 0.07],
          [0.9, 0.082],
          [0.95, 0.084],
          [1.05, 0.093],
          [1.13, 0.1],
          [1.17, 0.092],
          [1.195, 0.105],
          [1.22, 0.092],
          [1.245, 0.107],
          [1.27, 0.095],
          [1.31, 0.108],
          [1.4, 0.112],
          [1.44, 0.114],
          [1.52, 0.121],
          [1.62, 0.12],
        ],
        12
      ),
      (x, y) => (y > 1.14 && y < 1.29 ? seam : y > 1.41 && y < 1.5 ? B : y > 1.5 ? A : suit),
      bend(u, u + 1, 1.15, 1.29),
      at
    )
    f.put(
      loft(
        [
          [0.8, 0.062, 0.058],
          [0.835, 0.074],
          [0.9, 0.094],
          [0.915, 0.09],
        ],
        12
      ),
      dark,
      u + 1,
      { ...at, gloss: 0.4 }
    )
    f.put(new T.TorusGeometry(0.088, 0.012, 5, 14), iron, u + 1, {
      p: [x, 0.905, -0.02],
      r: [PI / 2, 0, 0],
      ...metal,
    })
    yield
    // Hand, palm toward the body, fingers half curled
    f.put(
      loft(
        [
          [0.7, 0.026, 0.05],
          [0.74, 0.031, 0.054],
          [0.79, 0.032, 0.05],
          [0.83, 0.045, 0.05],
        ],
        10,
        3
      ),
      dark,
      u + 2,
      at
    )
    for (let k = 0; k < 4; k++) {
      const z = -0.058 + k * 0.027
      f.put(new T.CapsuleGeometry(0.0145, 0.035, 2, 6), dark, u + 2, {
        p: [x - s * 0.006, 0.685, z],
        r: [0, 0, -s * 0.3],
      })
      f.put(new T.CapsuleGeometry(0.0135, 0.03, 2, 6), dark, u + 2, {
        p: [x - s * 0.031, 0.648, z],
        r: [0, 0, -s * 1.0],
      })
    }
    f.put(new T.CapsuleGeometry(0.017, 0.05, 2, 6), dark, u + 2, {
      p: [x - s * 0.022, 0.755, 0.046],
      r: [-0.55, 0, -s * 0.5],
    })
    f.put(box(0.012, 0.05, 0.075), A, u + 2, { p: [x + s * 0.036, 0.775, -0.02], gloss: 0.4 })
    // Leg: side stripe, pocket, bellows and a pad at the knee, then a heavy boot
    yield
    const h = leg(s),
      lx = s * 0.135
    f.put(
      loft(
        [
          [0.16, 0.088],
          [0.3, 0.098],
          [0.42, 0.108],
          [0.5, 0.104],
          [0.535, 0.112],
          [0.565, 0.1],
          [0.595, 0.114],
          [0.625, 0.102],
          [0.66, 0.115],
          [0.8, 0.128],
          [0.95, 0.14],
          [1.06, 0.135],
        ],
        14
      ),
      (x, y) => (y > 0.51 && y < 0.64 ? seam : x * s > 0.085 && y > 0.2 ? A : suit),
      bend(h, h + 1, 0.5, 0.66),
      { p: [lx, 0, 0] }
    )
    f.put(box(0.09, 0.13, 0.03), seam, h, { p: [lx + s * 0.03, 0.82, 0.122], r: [0.06, s * 0.3, 0] })
    f.put(
      loft(
        [
          [0.475, 0.05, 0.02],
          [0.49, 0.07, 0.045],
          [0.555, 0.082, 0.06],
          [0.62, 0.07, 0.045],
          [0.635, 0.05, 0.02],
        ],
        12,
        3.2
      ),
      A,
      h + 1,
      { p: [lx, 0, 0.088], gloss: 0.6 }
    )
    f.put(
      loft(
        [
          [0.13, 0.09, 0.098],
          [0.19, 0.098, 0.106],
          [0.27, 0.106],
          [0.3, 0.1],
        ],
        12
      ),
      dark,
      h + 1,
      { p: [lx, 0, 0], gloss: 0.4 }
    )
    f.put(
      loft(
        [
          [0.0, 0.082, 0.165, 0.055],
          [0.045, 0.086, 0.17, 0.055],
          [0.05, 0.074, 0.158, 0.052],
          [0.1, 0.074, 0.14, 0.04],
          [0.15, 0.07, 0.095, 0.0],
          [0.2, 0.066, 0.075, -0.01],
        ],
        14,
        2.8
      ),
      (x, y) => (y < 0.046 ? 0x77797c : dark),
      h + 2,
      { p: [lx, 0, 0], r: [0, s * 0.16, 0], gloss: 0.35 }
    )
    f.put(box(0.15, 0.03, 0.05), A, h + 2, {
      p: [lx + s * 0.012, 0.115, 0.1],
      r: [0.5, s * 0.16, 0],
      gloss: 0.5,
    })
  }
  yield
  // Helmet: one shell in the driver's own livery, a smoked visor, and what sets the lid apart
  const bulb = lid === 'bubble' ? 1.08 : 1,
    shell = (a, q, g = 0) => {
      // a: longitude, 0 at the face. q: latitude
      const z = cos(a),
        c = cos(q) ** 0.86,
        y = sin(q)
      const chin = z > 0 && y < 0 ? 0.05 * z * c * Math.min(1, y * y * 4) : 0,
        tail = z < -0.3 && lid === 'tail' ? 0.17 * (-z - 0.3) * clamp(1 - Math.abs(y - 0.1) * 1.7) : 0
      let h = y * (0.3 * bulb + g)
      if (lid === 'brim' && y > 0.5) h = 0.15 + (h - 0.15) * 0.72
      return [sin(a) * c * (0.272 * bulb + g), h, z * c * ((z > 0 ? 0.335 : 0.355) + g) + chin - tail]
    }
  const on = { p: [0, 2.035, -0.015], s: 0.9 },
    lat = (j) => lerp(-0.83, PI / 2 - 0.01, j / 14),
    gloss = 0.8
  f.put(
    grid(28, 14, (i, j) => shell((i / 28) * TAU, lat(j))),
    (x, y, z) => {
      const a = 1 - Math.abs(Math.atan2(x, z)) / PI,
        q = Math.asin(clamp(y / 0.3 / bulb, -1, 1))
      return q < -0.5
        ? 0x23262b
        : lid === 'swift'
          ? (q > 0.1 && q < 0.42 && a < 0.74) || q < -0.42
            ? B
            : A
          : lid === 'crest'
            ? q > 0.75 || q < -0.3
              ? B
              : A
            : lid === 'brim'
              ? q > 0.2 && q < 0.42
                ? B
                : A
              : lid === 'tail'
                ? a < 0.3 && q < 0.6
                  ? B
                  : A
                : lid === 'stripe'
                  ? a < 0.09 || a > 0.91 || (q > 0.7 && a < 0.1)
                    ? 0xd79a3a
                    : A
                  : q < -0.2
                    ? B
                    : A
    },
    HEAD,
    { ...on, gloss }
  )
  yield
  const pane = (x, lo, hi, g) =>
    grid(
      20,
      8,
      (i, j) => {
        const a = lerp(-x, x, i / 20),
          e = Math.sqrt(Math.max(0, 1 - (a / x) ** 4)),
          v = j / 4 - 1
        return shell(a, lerp((lo + hi) / 2, v < 0 ? lo : hi, Math.abs(v) * (0.35 + 0.65 * e)), g)
      },
      false
    )
  const big = lid === 'bubble'
  f.put(big ? pane(1.62, -0.34, 0.78, 0.008) : pane(1.42, -0.3, 0.5, 0.008), 0x1b1a1a, HEAD, on)
  f.put(
    big ? pane(1.55, -0.27, 0.7, 0.02) : pane(1.34, -0.235, 0.42, 0.02),
    ink.set(visor).multiplyScalar(0.42).getHex(),
    HEAD,
    { ...on, gloss: 1, metal: 1 }
  )
  const top = (x, y, z) => [x * 0.9, 2.035 + y * 0.9, z * 0.9 - 0.015]
  for (const s of sides) {
    f.put(new T.CylinderGeometry(0.045, 0.045, 0.028, 10), iron, HEAD, {
      p: top(s * 0.278 * bulb, 0.05, 0.03),
      r: [0, 0, PI / 2],
      ...metal,
    })
    f.put(new T.CylinderGeometry(0.045, 0.045, 0.05, 8), 0x23262b, HEAD, {
      p: top(s * 0.2, -0.17, 0.17),
      r: [PI / 2, 0, -s * 0.5],
      gloss: 0.5,
    })
    if (lid === 'stripe')
      f.put(box(0.016, 0.15, 0.22), B, HEAD, { p: top(s * 0.03, 0.27, -0.2), r: [0.5, 0, 0], gloss })
  }
  if (lid === 'crest')
    for (const [y, z, r] of [
      [0.31, 0.02, -0.12],
      [0.27, -0.22, 0.5],
      [0.12, -0.36, 1.15],
    ])
      f.put(box(0.045, 0.1, 0.24), B, HEAD, { p: top(0, y, z), r: [-r, 0, 0], gloss })
  if (lid === 'brim')
    f.put(new T.TorusGeometry(0.29, 0.022, 5, 24), B, HEAD, {
      p: top(0, 0.135, 0),
      r: [PI / 2, 0, 0],
      s: [0.95, 1.15, 0.6],
      gloss,
    })
  f.put(new T.PlaneGeometry(0.18, 0.12), lid === 'tail' ? B : A, HEAD, {
    p: top(0, -0.05, lid === 'tail' ? -0.485 : -0.366),
    r: [-0.1, PI, 0],
    kind: 1,
    uv: cell(id),
  })
  return f
}
// The Galilean Cup: polished gold and silver on black stone, a banded Jupiter in the bowl, four moons on a ring
const CUPS = 1.2,
  ringTilt = [0.36, 0, 0.3]
function* trophy() {
  const f = new Figure(),
    gold = 0xffc65a,
    silver = 0xe9edf2,
    put = (g, c, o = {}) =>
      f.put(g, c, CUP, { gloss: 0.97, metal: 1, ...o, s: CUPS, p: (o.p || [0, 0, 0]).map((q) => q * CUPS) })
  const tier = (c, y, h, r, o) =>
      put(new T.CylinderGeometry(r * 0.96, r, h, 28), c, { p: [0, y + h / 2, 0], ...o }),
    stone = { gloss: 0.95, metal: 0 }
  tier(0x0b0c10, 0, 0.06, 0.122, stone)
  tier(gold, 0.06, 0.012, 0.121)
  tier(0x0b0c10, 0.072, 0.045, 0.1, stone)
  tier(silver, 0.117, 0.012, 0.096)
  put(box(0.09, 0.034, 0.006), gold, { p: [0, 0.03, 0.12] })
  put(
    turned([
      [0.075, 0.128],
      [0.05, 0.14],
      [0.032, 0.165],
      [0.023, 0.2],
      [0.022, 0.235],
      [0.03, 0.26],
    ]),
    silver
  )
  put(ball(0.036, 16), gold, { p: [0, 0.262, 0] })
  // The bowl is fluted below, plain at the rim
  const bowl = [
    [0.024, 0.28],
    [0.06, 0.29],
    [0.092, 0.31],
    [0.118, 0.338],
    [0.137, 0.372],
    [0.148, 0.405],
    [0.153, 0.418],
    [0.157, 0.44],
    [0.166, 0.475],
  ]
  put(
    grid(72, 8, (i, j) => {
      const a = (i / 72) * TAU,
        q = bowl[j][0] * (1 + (j > 0 && j < 6 ? 0.05 * Math.abs(sin(a * 9)) : 0))
      return [sin(a) * q, bowl[j][1], cos(a) * q]
    }),
    gold
  )
  put(
    turned([
      [0.158, 0.475],
      [0.146, 0.43],
      [0.13, 0.38],
      [0.09, 0.34],
      [0, 0.33],
    ]),
    gold
  )
  yield
  put(new T.TorusGeometry(0.163, 0.0075, 8, 32), silver, { p: [0, 0.476, 0], r: [PI / 2, 0, 0] })
  const bands = [
    0x9a7a5c, 0xd9c3a0, 0xf2dfbd, 0xb06a3c, 0xe8cfa4, 0xfff0d2, 0xa85a30, 0xd8a878, 0xf4e4c4, 0x9c6a48,
    0xcbb08c, 0x8a6e56,
  ]
  put(
    grid(28, 24, (i, j) => {
      const a = (i / 28) * TAU,
        q = (j / 24 - 0.5) * PI * 0.999
      return [sin(a) * cos(q) * 0.128, sin(q) * 0.128, cos(a) * cos(q) * 0.128]
    }),
    (x, y, z) => {
      const spot = Math.hypot((Math.atan2(x, z) - 0.45) * 1.1, (y + 0.045) * 16)
      return spot < 0.42
        ? 0xc2401c
        : bands[Math.min(11, Math.floor((Math.asin(clamp(y / 0.127, -1, 1)) / PI + 0.5) * 12))]
    },
    { p: [0, 0.5, 0], r: [0, 0, 0.05], metal: 0.85, gloss: 0.9 }
  )
  yield
  put(new T.TorusGeometry(0.215, 0.0048, 5, 40), silver, {
    p: [0, 0.5, 0],
    r: [PI / 2 + ringTilt[0], ringTilt[2], 0],
  })
  const tilt = new T.Euler(PI / 2 + ringTilt[0], ringTilt[2], 0)
  for (const [a, r, c] of [
    [0.5, 0.027, 0xffd23c],
    [1.95, 0.025, 0xf4f8ff],
    [3.7, 0.035, 0xb9a58c],
    [5.2, 0.032, 0x6d6660],
  ]) {
    const q = V(cos(a) * 0.215, sin(a) * 0.215, 0).applyEuler(tilt)
    put(ball(r, 12), c, { p: [q.x, 0.5 + q.y, q.z], metal: 0.8, gloss: 0.85 })
  }
  return f
}

// ---- Posing ----
// A pose is a flat list, so blending two is a loop: hips, lean, chest, head (xyz each), left and right
// hand (wrist, where the fingers point, where the palm faces), the trophy (place, turn) and how far the left hand has it
const stand = {
  hips: [0, 0, 0],
  lean: [0, 0, 0],
  chest: [0, 0, 0],
  head: [0, 0, 0],
  l: [0.4, 0.87, 0.1],
  lf: [0, -1, 0.12],
  lp: [-1, 0, -0.15],
  r: [-0.4, 0.87, 0.1],
  rf: [0, -1, 0.12],
  rp: [1, 0, -0.15],
  cup: [0, 1.2, 0.42],
  turn: [0, 0, 0],
  hold: [0],
}
const keys = Object.keys(stand),
  pose = (o = {}) => keys.flatMap((k) => o[k] ?? stand[k])
const mixed = (a, b, k) => a.map((x, i) => lerp(x, b[i], k))
// Between keys: [seconds, pose]
function played(track, t) {
  let i = 0
  while (i < track.length - 2 && track[i + 1][0] <= t) i++
  const [t0, a] = track[i],
    [t1, b] = track[i + 1]
  return mixed(a, b, smooth(t, t0, t1))
}
const LIFT = 2.45,
  m4 = () => new T.Matrix4(),
  eul = new T.Euler()
const up = (y, x = 0, o = {}) =>
  pose({ chest: [-0.12, 0, 0], head: [-0.06, 0, 0], cup: [x, y, 0.12], turn: [-0.04, 0, 0], hold: [1], ...o })
const chestHigh = { cup: [0, 0.98, 0.4], turn: [0.1, 0, 0], hold: [1] }
const side = {
  cup: [-0.33, 1.5, 0.3],
  turn: [0.05, 0, 0.12],
  hold: [0],
  hips: [0.03, 0, 0],
  chest: [0, 0.1, -0.02],
}
const fist = { lf: [-0.1, 1, 0.1], lp: [-0.5, 0, -1] }
const champion = [
  [0, pose({ ...chestHigh, head: [0.42, 0, 0], chest: [0.06, 0, 0] })],
  [1.1, pose({ ...chestHigh, head: [0.38, 0.06, 0.04], chest: [0.05, 0, 0] })],
  [1.65, pose({ ...chestHigh, head: [-0.02, 0, 0] })],
  [
    2.05,
    pose({
      ...chestHigh,
      hips: [0, -0.1, -0.02],
      lean: [0.08, 0, 0],
      chest: [0.17, 0, 0],
      head: [0.05, 0, 0],
      cup: [0, 0.88, 0.4],
    }),
  ],
  [LIFT, up(2.36, 0, { hips: [0, 0.012, 0], chest: [-0.17, 0, 0] })],
  [2.8, up(2.28, 0)],
  [3.2, up(2.35, 0.03, { head: [-0.12, 0.05, 0] })],
  [3.65, up(2.26, 0.0)],
  [4.1, up(2.34, -0.04, { head: [-0.08, -0.12, 0] })],
  [4.7, up(2.29, -0.02, { head: [-0.02, -0.2, 0] })],
  [5.5, up(2.3, 0.02, { head: [-0.12, 0.2, 0] })],
  [6.4, pose({ ...side, head: [0, 0.18, 0] })],
]
// Then for as long as the standings are up: a raised fist, a look around, the cup again
const after = [
  [0, champion.at(-1)[1]],
  [1.1, pose({ ...side, head: [-0.05, 0.15, 0] })],
  [1.7, pose({ ...side, head: [-0.14, 0.1, 0], l: [0.46, 2.18, 0.2], ...fist, chest: [-0.06, 0.16, 0.05] })],
  [2.05, pose({ ...side, l: [0.5, 1.9, 0.3], ...fist, chest: [0, 0.14, 0.03] })],
  [2.4, pose({ ...side, head: [-0.14, 0.1, 0], l: [0.46, 2.2, 0.2], ...fist, chest: [-0.06, 0.16, 0.05] })],
  [3.4, pose({ ...side, head: [-0.1, -0.25, 0], l: [0.46, 2.16, 0.2], ...fist, chest: [-0.05, 0.1, 0.04] })],
  [4.5, pose({ ...side, head: [0.05, -0.3, 0] })],
  [7, pose({ ...side, head: [0.22, -0.2, 0], cup: [-0.3, 1.46, 0.34] })],
  [8.6, pose({ ...side, head: [0, 0.25, 0] })],
  [9.7, up(2.26, 0)],
  [10.2, up(2.33, 0)],
  [12.4, up(2.29, 0, { head: [-0.12, 0.2, 0] })],
  [14, champion.at(-1)[1]],
]
const hips = pose({
    l: [0.3, 1.13, 0.09],
    lf: [-0.65, -0.35, 0.7],
    lp: [-1, 0, -0.4],
    r: [-0.3, 1.13, 0.09],
    rf: [0.65, -0.35, 0.7],
    rp: [1, 0, -0.4],
  }),
  easy = pose()
// Applause: bouts of clapping with a nod between them. who shifts tempo and habit, start is the first clap.
function applaud(t, who, start, yaw) {
  const T0 = t - start,
    bout = T0 < 0 ? 0 : T0 < 6 ? smooth(T0, 0, 0.55) : smooth(sin((T0 - 6) * 0.62 + 1.4 + who), -0.35, 0.1),
    beat = (t * (2.05 - 0.19 * who) + who * 0.3) % 1
  const gap = 0.036 + (0.15 - 0.03 * who) * sin(PI * beat) ** 1.2,
    y = 1.36 + 0.05 * who,
    z = 0.44
  const p = mixed(
    who === 2 ? hips : easy,
    pose({
      l: [gap * 0.7 + 0.012, y, z],
      lf: [-0.12, 0.74, 0.66],
      lp: [-1, 0.1, 0.05],
      r: [-gap - 0.012, y + gap * 0.25, z],
      rf: [0.12, 0.8, 0.6],
      rp: [1, -0.05, 0.05],
      chest: [0.05, 0, 0],
    }),
    bout
  )
  const nod = smooth(sin(t * 0.7 + who * 1.9), 0.55, 0.8) * 0.13 * (0.5 + 0.5 * sin(t * 5.2))
  p[9] += -0.1 + nod - 0.012 * sin(PI * beat) * bout
  p[10] += yaw
  p[7] += yaw * 0.35
  p[1] -= 0.006 * bout * sin(PI * beat)
  return p
}
const X = V(),
  Y = V(),
  Z = V(),
  S = V(),
  E = V(),
  G = V(),
  F = V(),
  Q = V()
const axes = (m, o, down, front) => {
  // the bone hangs along down, front is roughly its +z
  Y.copy(down).normalize().negate()
  X.crossVectors(Y, front).normalize()
  Z.crossVectors(X, Y)
  return m.makeBasis(X, Y, Z).setPosition(o)
}
// Two links of length a and b from S to G, with the joint toward pole. Leaves the joint in E and corrects G if out of reach.
function reach(a, b, pole) {
  F.copy(G).sub(S)
  const d = clamp(F.length(), 0.25, (a + b) * 0.995)
  F.normalize()
  G.copy(S).addScaledVector(F, d)
  const x = (a * a - b * b + d * d) / 2 / d
  Q.copy(pole).addScaledVector(F, -pole.dot(F)).normalize()
  E.copy(S)
    .addScaledVector(F, x)
    .addScaledVector(Q, Math.sqrt(Math.max(0, a * a - x * x)))
}
const bones = Array.from({ length: 16 }, m4),
  turn = (m, r) => m.multiply(tmp.makeRotationFromEuler(eul.set(r[0], r[1], r[2], 'YXZ'))),
  tmp = m4(),
  pole = V(),
  front = V()
const rel = (m, i, j) =>
  m.multiply(tmp.makeTranslation(rest[i][0] - rest[j][0], rest[i][1] - rest[j][1], rest[i][2] - rest[j][2]))
// Writes rows [k*48 ...] of the bone table for one figure standing at `place`
function settle(out, k, p, place, gripped) {
  const q = (i) => p.slice(i, i + 3),
    b = bones
  const [hx, hy, hz] = q(0)
  turn(b[0].makeTranslation(hx, rest[0][1] + hy, hz), q(3))
  turn(rel(b[1].copy(b[0]), 1, 0), q(6))
  turn(rel(b[2].copy(b[1]), 2, 1), q(9))
  if (gripped) turn(b[CUP].makeTranslation(...q(30)), q(33))
  sides.forEach((s, i) => {
    const u = arm(s),
      o = 12 + i * 9,
      have = gripped ? (s > 0 ? p[36] : 1) : 0
    G.set(...q(o))
    const finger = V(...q(o + 3)),
      palm = V(...q(o + 6))
    if (have) {
      // both hands on the base; when the left lets go, the right slides up to the stem
      const stem = s > 0 ? 0 : 1 - p[36],
        g = V(s * lerp(0.2, 0.088, stem), lerp(0.085, 0.26, stem), -0.1).applyMatrix4(b[CUP])
      G.lerp(g, have)
      F.setFromMatrixColumn(b[CUP], 2)
      finger.lerp(F, have)
      F.setFromMatrixColumn(b[CUP], 0).multiplyScalar(-s)
      palm.lerp(F, have)
    }
    const high = smooth(G.y, 1.55, 2.2)
    S.set(...rest[u])
      .sub(Q.set(...rest[1]))
      .applyMatrix4(b[1])
    S.y += 0.07 * high
    S.x -= s * 0.03 * high
    pole.set(s * lerp(0.55, 1, high), lerp(-1, -0.1, high), lerp(-0.45, 0.25, high))
    reach(0.41, 0.39, pole)
    front.copy(Q)
    axes(b[u], S, F.copy(E).sub(S), front)
    axes(b[u + 1], E, F.copy(G).sub(E), front)
    Y.copy(finger).normalize().negate()
    X.copy(palm)
      .multiplyScalar(-s)
      .addScaledVector(Y, -Y.dot(palm) * -s)
      .normalize()
    Z.crossVectors(X, Y)
    b[u + 2].makeBasis(X, Y, Z).setPosition(G)
    const h = leg(s)
    S.set(...rest[h])
      .sub(Q.set(...rest[0]))
      .applyMatrix4(b[0])
    G.set(s * 0.2, 0.12, s * 0.035)
    reach(0.47, 0.47, pole.set(s * 0.22, 0, 1))
    front.set(s * 0.2, 0, 1)
    axes(b[h], S, F.copy(E).sub(S), front)
    axes(b[h + 1], E, F.copy(G).sub(E), front)
    b[h + 2].makeRotationY(s * 0.12).setPosition(G)
  })
  for (let i = 0; i < 16; i++) {
    const r = rest[i],
      e = tmp.copy(place).multiply(b[i]).elements
    for (let y = 0; y < 3; y++) {
      const at = (k * 16 + i) * 12 + y * 4
      for (let x = 0; x < 3; x++) out[at + x] = e[x * 4 + y]
      out[at + 3] = e[12 + y] - e[y] * r[0] - e[4 + y] * r[1] - e[8 + y] * r[2]
    }
  }
}
const personShader = {
  vertexShader: `
    attribute vec4 rgb,look,rig;
    uniform vec4 bones[192];uniform float flat_;uniform vec4 floors;uniform vec3 beam;
    varying vec3 vN,vW;varying vec4 vC,vL;varying vec2 vU;varying float vWho;
    vec3 turn(float i,vec4 p){int k=int(i+.5)*3;return vec3(dot(bones[k],p),dot(bones[k+1],p),dot(bones[k+2],p));}
    void main(){
      float base=rig.w*16.;vec4 p=vec4(position,1.),n=vec4(normal,0.);float w=rig.z/255.;
      vec3 q=mix(turn(base+rig.x,p),turn(base+rig.y,p),w);
      vN=mix(turn(base+rig.x,n),turn(base+rig.y,n),w);vW=q;vC=rgb;vL=look;vU=uv;vWho=rig.w;
      if(flat_>.5){ // the same people, slid down the sunbeam onto what they stand on
        float y=rig.w<.5?floors.x:rig.w<1.5?floors.y:rig.w<2.5?floors.z:floors.w;
        q-=beam*(max(0.,q.y-y)/beam.y);q.y=y+.006;
      }
      vec4 mvPosition=viewMatrix*vec4(q,1.);gl_Position=projectionMatrix*mvPosition;
    }`,
  fragmentShader: `
    uniform sampler2D map;uniform float flat_,flash,lamp;uniform vec3 sun;
    varying vec3 vN,vW;varying vec4 vC,vL;varying vec2 vU;varying float vWho;
    #define sat(x) clamp(x,0.,1.)
    // What polished metal sees here: dark basalt, a line of lava, black sky, Jupiter, and the row of floodlights
    vec3 around(vec3 R,float r){
      float s=.015+.35*r;
      vec3 low=mix(vec3(.62,.58,.52),vec3(.035,.03,.03),smoothstep(-.95+s,-.25-s,R.y));   // the lit deck underfoot, then dark basalt
      low+=vec3(1.3,1.2,1.05)*smoothstep(.10+s,.03,abs(R.x+.52))*smoothstep(.1,.5,R.z)*smoothstep(-.9,-.3,R.y);
      vec3 sky=vec3(.035,.045,.075)+vec3(.95,.36,.12)*exp(-max(0.,R.y)*(11.-7.*r))*(.45+.55*sat(-R.z));
      sky+=vec3(1.05,.82,.6)*smoothstep(.965-.3*r,.98+.02*r,dot(R,vec3(.217,.152,-.964)));
      float row=smoothstep(.06+s,.0,abs(R.y-.42))*smoothstep(.25,-.1,R.z)*mix(smoothstep(.15,.5,abs(sin(R.x*8.))),.6,r);
      sky+=vec3(1.5,1.6,1.8)*row*lamp+vec3(.5,.55,.65)*smoothstep(.35,.95,R.y)*smoothstep(-.2,.6,R.z)*(.7+flash);
      sky+=vec3(1.3,1.2,1.05)*smoothstep(.10+s,.03,abs(R.x+.52))*smoothstep(.1,.5,R.z)*smoothstep(.8,.4,R.y);
      return mix(low,sky,smoothstep(-s,s,R.y));
    }
    void main(){
      if(flat_>.5){gl_FragColor=vec4(.010,.010,.013,1.);
        #include <colorspace_fragment>
        return;}
      vec3 N=normalize(vN),E=normalize(cameraPosition-vW),base=vC.rgb*vC.rgb;
      float gloss=vL.x,metal=vL.y,kind=vL.z;
      if(kind>.9){float t=texture2D(map,vU).g,l=dot(base,vec3(.3,.6,.1));base=mix(base,l>.3?vec3(.015):vec3(.82,.8,.74),t);}
      float s=max(0.,dot(N,sun)),NE=max(0.,dot(N,E)),edge=pow(1.-NE,4.);
      vec3 back=vec3(0.,.5,-.866);
      vec3 light=vec3(1.75,1.62,1.46)*s+mix(vec3(.25,.17,.11),vec3(.17,.19,.24),N.y*.5+.5)
        +vec3(.85,.92,1.05)*pow(max(0.,dot(N,back)),1.5)*lamp+vec3(.20,.19,.18)*NE
        +(vWho<.5?vec3(.75,.72,.66)*flash*max(0.,dot(N,vec3(-.1,.45,.89))):vec3(0.));
      vec3 R=reflect(-E,N),f0=mix(vec3(.035+.05*step(.7,gloss)),base,metal),F=f0+(1.-f0)*edge*gloss*gloss*.7;
      vec3 env=around(R,sat(1.-gloss));
      float RS=max(0.,dot(R,sun))*step(0.,dot(N,sun));
      vec3 color=base*(1.-metal)*light;
      color=min(color,.78-.18*exp(-max(color-.6,0.)/.18));               // cloth never blooms
      color+=F*env*mix(gloss,2.,metal)+mix(f0,F,.5)*vec3(1.75,1.62,1.46)*(pow(RS,mix(12.,260.,gloss*gloss))*mix(.25,2.6,gloss*gloss));
      color+=base*vec3(1.,.97,.92)*edge*sat(N.y+.4)*.8*(1.-metal);
      if(kind>.3&&kind<.7)color=base*1.3;
      gl_FragColor=vec4(color,1.);
      #include <colorspace_fragment>
    }`,
}
const personMaterial = (uniforms) => new T.ShaderMaterial({ ...personShader, side: T.DoubleSide, uniforms })
// Finished figures, by driver, and the trophy as number 6. Plain arrays, kept for the next cup.
const cast = [],
  packed = {
    xyz: [Float32Array, 3, 'position'],
    norm: [Int8Array, 4, 'normal'],
    rgb: [Uint8Array, 4, 'rgb'],
    look: [Uint8Array, 4, 'look'],
    rig: [Uint8Array, 4, 'rig'],
    uv: [Float32Array, 2, 'uv'],
  }
function* made(id) {
  if (cast[id]) return
  const f = yield* id < 6 ? pilot(id) : trophy()
  cast[id] = Object.fromEntries(Object.entries(packed).map(([k, [A]]) => [k, A.from(f[k])]))
}
// who: [{id, x, y, z, yaw}], winner first. All in one mesh, drawn twice: as they are, and flat as their shadows.
function crowd(scene, who, map) {
  const geo = new T.BufferGeometry(),
    parts = [...who.map((w, i) => [w.id, i]), [6, 0]]
  for (const [id] of parts) for (const _ of made(id));
  for (const [k, [A, size, name]] of Object.entries(packed)) {
    const a = new A(parts.reduce((n, [id]) => n + cast[id][k].length, 0))
    let o = 0
    for (const [id, i] of parts) {
      const q = cast[id][k]
      a.set(q, o)
      if (k === 'rig') for (let j = o + 3; j < o + q.length; j += 4) a[j] = i
      o += q.length
    }
    geo.setAttribute(name, new T.BufferAttribute(a, size, !(A === Float32Array || k === 'rig')))
  }
  const table = new Float32Array(4 * 16 * 12),
    floors = new T.Vector4(...who.map((w) => w.y), ...(who.length < 4 ? [0] : []))
  const shared = {
    bones: { value: table },
    map: { value: map },
    flash: { value: 0 },
    lamp: { value: 1 },
    floors: { value: floors },
    beam: { value: V(-0.42, 0.9, 0.25) },
    sun: { value: SUN },
  }
  for (const flat of [0, 1]) {
    const m = new T.Mesh(geo, personMaterial({ ...shared, flat_: { value: flat } }))
    m.frustumCulled = false
    scene.add(m)
  }
  const place = who.map((w) =>
    m4().makeRotationY(w.yaw).setPosition(w.x, w.y, w.z).scale(at.setScalar(people[w.id].man[1]))
  )
  return {
    shared,
    pose(i, p) {
      settle(table, i, p, place[i], !i)
    },
  }
}
// Everything that shines. Kinds: 0 lamp halo, 1 spark, 2 gas, 3 floodlight beam, 4 volcanic bomb, 5 crater glow.
// All of it is worked out from the clock in the shader: straight ballistics, no air, so sparks fall in clean arcs.
const craters = [
  [-27, 14.2, -92, 15],
  [35, 9.4, -102, 11],
] // the two on the title set, in io.js
const heads = [-7, -4.2, -1.4, 1.4, 4.2, 7] // moving lights on the gantry beam
const lightShader = {
  vertexShader: `
    attribute vec2 corner;attribute vec3 velocity;attribute vec4 info;
    uniform float clock,power,gas,lamp,surge,beam,since;uniform vec3 aims[6];varying vec2 at;varying vec3 light;varying float kind;
    void main(){
      at=corner;kind=info.x;vec4 mv;
      if(kind<.5||kind>4.5){
        float k=kind<.5?lamp:surge;
        mv=modelViewMatrix*vec4(position,1.);mv.xy+=corner*info.y*(.75+.25*k);light=velocity*(kind<.5?.5*k:k);
      }else if(kind>2.5&&kind<3.5){
        vec4 a=modelViewMatrix*vec4(position,1.),b=modelViewMatrix*vec4(aims[int(info.y+.5)],1.);
        vec3 d=b.xyz-a.xyz,n=normalize(cross(d,a.xyz));float v=corner.y*.5+.5;
        mv=vec4(a.xyz+d*v+n*corner.x*(.16+1.15*v),1.);light=vec3(.80,.88,1.05)*beam;
      }else if(kind>3.5){
        float t=since-info.z*1.6,on=step(0.,t);
        vec3 p=position+velocity*t+vec3(0.,-3.6,0.)*t*t,v=velocity+vec3(0.,-7.2,0.)*t;
        mv=modelViewMatrix*vec4(p,1.);vec2 dir=(modelViewMatrix*vec4(v,0.)).xy;float l=length(dir);dir/=max(l,.001);
        mv.xy+=(vec2(dir.y,-dir.x)*corner.x*info.y+dir*corner.y*(info.y+l*.04))*on;
        light=mix(vec3(2.4,1.3,.4),vec3(1.1,.16,.02),smoothstep(.2,3.4,t))*(1.-smoothstep(2.2,4.6,t));
      }else{
        float t=clock*info.w+info.z,age=fract(t),life=age/info.w;
        float open=step(fract(info.z*17.3),kind<1.5?power:gas);
        vec3 pull=vec3(0.,-3.1,0.),p=position+velocity*life+pull*life*life*(kind<1.5?1.:.3);
        mv=modelViewMatrix*vec4(p,1.);
        if(kind<1.5){
          vec2 dir=(modelViewMatrix*vec4(velocity+2.*pull*life,0.)).xy;float l=length(dir);dir/=max(l,.001);
          mv.xy+=(vec2(dir.y,-dir.x)*corner.x*info.y+dir*corner.y*(info.y+l*.028))*open;
          light=mix(vec3(2.6,1.9,.95),vec3(1.5,.32,.05),smoothstep(.1,.8,age))*(1.-age*age);
        }else{
          mv.xy+=corner*info.y*(.25+2.2*age)*open;
          light=vec3(.40,.385,.37)*(kind>2.1?.22:1.)*(1.-age)*(1.-age)*smoothstep(0.,.08,age);
        }
      }
      gl_Position=projectionMatrix*mv;
    }`,
  fragmentShader: `
    varying vec2 at;varying vec3 light;varying float kind;
    void main(){
      float r=dot(at,at),f=max(0.,1.-r);
      float a=kind<.5?f*f*f*.42+.6*exp(-r*30.)+.22*f*exp(-abs(at.y)*30.):kind<1.5?f:f*f;
      if(kind>2.5&&kind<3.5){float v=at.y*.5+.5,u=1.-at.x*at.x;a=u*u*u*pow(1.-v,1.3)*smoothstep(0.,.03,v)*.34;}
      if(kind>4.5)a=f*f*f*.5;
      gl_FragColor=vec4(light*a,1.);
    }`,
}
const foilShader = {
  vertexShader: `
    attribute vec4 strip;attribute vec3 velocity,tone;uniform float since;varying vec3 vN,vW,vC;
    void main(){
      float t=since-strip.w,s=strip.z*6.283,k=1.25+.5*fract(strip.z*91.7),sink=.42+.3*fract(strip.z*53.1),e=(1.-exp(-k*t))/k;
      vec3 p=position+vec3(velocity.x*e,(velocity.y+sink)*e-sink*t,velocity.z*e);
      p.xz+=vec2(sin(t*1.3+s*7.),cos(t*1.1+s*5.))*.28*smoothstep(.5,2.5,t);
      float floor_=abs(p.x)<10.&&abs(p.z)<5.?.45:-.04,down=step(p.y,floor_);p.y=max(p.y,floor_+.01);
      float a=mix(t*(2.2+3.*fract(strip.z*37.))+s*9.,0.,down),b=s*11.+t*.9*(1.-down);
      vec3 u=vec3(cos(b),0.,sin(b)),v=vec3(-sin(b)*cos(a),sin(a),cos(b)*cos(a));
      vN=cross(u,v);vC=tone;p+=(u*strip.x+v*strip.y)*step(0.,t);vW=p;
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    }`,
  fragmentShader: `
    varying vec3 vN,vW,vC;
    void main(){
      vec3 N=normalize(vN),E=normalize(cameraPosition-vW);N*=sign(dot(N,E));
      vec3 R=reflect(-E,N);float up=R.y;
      float shine=pow(max(0.,dot(R,vec3(-.683,.605,.41))),18.)*2.6+smoothstep(.25,.5,up)*smoothstep(.1,-.5,R.z)*.9;
      gl_FragColor=vec4(vC*(.16+.55*max(0.,dot(N,vec3(-.683,.605,.41)))+.25*smoothstep(-.1,.8,up)+shine),1.);
      #include <colorspace_fragment>
    }`,
}
const lightMaterial = (uniforms) =>
  new T.ShaderMaterial({
    ...lightShader,
    uniforms,
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
  })
const foilMaterial = (uniforms) => new T.ShaderMaterial({ ...foilShader, uniforms, side: T.DoubleSide })
function lights(scene, show) {
  const r = random(41),
    pos = [],
    quad = [],
    vel = [],
    info = [],
    ix = []
  const add = (p, v, kind, size, seed, rate) => {
    const k = pos.length / 3
    for (const q of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      pos.push(...p)
      quad.push(...q)
      vel.push(...v)
      info.push(kind, size, seed, rate)
    }
    ix.push(k, k + 1, k + 2, k, k + 2, k + 3)
  }
  for (const [x, y, z, w] of craters) {
    add([x, y, z], [1.5, 0.34, 0.06], 5, w, 0, 0)
    for (let i = 0; i < 70; i++) {
      const a = r() * TAU,
        o = r() ** 0.6 * w * 0.42
      add([x, y, z], [cos(a) * o, w * (0.75 + 0.75 * r()), sin(a) * o], 4, 0.05 + 0.11 * r(), r(), 0)
    }
  }
  heads.forEach((x, i) => add([x, 7.3, -6.1], [1, 1, 1], 3, i, 0, 0))
  for (const [x, y, z] of lampSpots) add([x, y - 0.05, z + 0.45], [1.15, 1.2, 1.3], 0, 2.1, 0, 0)
  for (const s of sides) {
    // Sparks at the gantry legs, and a taller pair right behind the winner's step
    for (const [x, n, lift, fat] of [
      [9.1, 170, 5.6, 1],
      [4.35, 190, 7.6, 0.72],
    ])
      for (let i = 0; i < n; i++) {
        const a = r() * TAU,
          o = r() ** 0.7 * 0.95,
          up = lift + 3.9 * r()
        add(
          [s * x, deck + 0.3, -3.6],
          [cos(a) * o + s * 0.25, up, sin(a) * o - 0.2],
          1,
          (0.014 + 0.018 * r()) * fat,
          r(),
          ((0.42 + 0.3 * r()) * 5.6) / lift
        )
      }
    // Tall jets of gas behind the plinths, and the vents at the ends of the deck
    for (const x of [2.55, 7.95])
      for (let i = 0; i < 26; i++)
        add(
          [s * x, deck, -3.9],
          [(r() - 0.5) * 0.9, 7.5 + 3 * r(), (r() - 0.5) * 0.8],
          2,
          0.3 + 0.42 * r(),
          r(),
          1.2 + 0.5 * r()
        )
    for (let i = 0; i < 24; i++)
      add(
        [s * 10.2, deck - 0.1, 3.4],
        [s * (4.5 + 3 * r()), 0.5 + 1.5 * r(), 1.6 * (r() - 0.5)],
        2.25,
        0.5 + 0.7 * r(),
        r(),
        1.1 + 0.5 * r()
      )
  }
  const geo = new T.BufferGeometry()
  for (const [k, a, size] of [
    ['position', pos, 3],
    ['corner', quad, 2],
    ['velocity', vel, 3],
    ['info', info, 4],
  ])
    geo.setAttribute(k, new T.Float32BufferAttribute(a, size))
  geo.setIndex(ix)
  const mesh = new T.Mesh(geo, lightMaterial(show))
  mesh.frustumCulled = false
  mesh.renderOrder = 2
  scene.add(mesh)
}

// Use the countdowns and results panels to get the podium ready a step per frame. Shaders compile
// in the background, figures are built in small parts, and an invisible draw wakes the new pipelines. It picks up where
// it left off if the player moves on, and a podium that comes too early simply does the rest itself. The materials kept
// here also hold on to the programs of the kart, the volcano and the lava, which every change of course used to drop.
let rehearsal
export function preparePodium(view) {
  ;(rehearsal ??= rehearse(view)).next()
}
function* rehearse(view) {
  const all = new T.Scene(),
    idle = new T.Group(),
    geo = new T.BufferGeometry()
  all.fog = new T.Fog(0)
  idle.visible = false
  all.add(idle)
  for (const [k, n] of Object.entries({
    position: 3,
    normal: 3,
    rgb: 4,
    look: 4,
    rig: 4,
    uv: 2,
    corner: 2,
    velocity: 3,
    info: 4,
    strip: 4,
    tone: 3,
  }))
    geo.setAttribute(k, new T.Float32BufferAttribute(new Float32Array(n * 3), n))
  for (const make of [personMaterial, lightMaterial, foilMaterial]) {
    const m = new T.Mesh(geo, make({}))
    m.frustumCulled = false
    all.add(m)
  }
  makeKart(idle)
  yield
  volcanoes(idle, null, true)
  yield
  groundSheet(idle, 0, 1, 1, 1, 1, () => [0, 0, 0, 0, 0, 1], 'hot')
  boards(idle, ['', '', ''])
  idle.traverse((o) => {
    if (o.geometry && !o.isSprite) o.geometry = geo
  })
  let ready = false
  view.gl.compileAsync(all, view.cam).then(() => {
    ready = true
  })
  yield
  for (let id = 0; id < 7; id++) {
    yield* made(id)
    yield
  }
  while (!ready) yield
  view.gl.render(all, view.cam)
}

// Strips of gold and silver foil from four cannons, two behind the winner and two at the front corners. What little gas hangs here stops
// them quickly; then they sink at half a metre a second, tumbling, and stay where they land.
function foil(scene, show, tint) {
  const r = random(83),
    pos = [],
    quad = [],
    vel = [],
    col = [],
    c = new T.Color(),
    ix = [],
    count = 560
  for (let i = 0; i < count; i++) {
    const s = i % 2 ? 1 : -1,
      back = i % 4 < 2,
      late = i % 5 === 0 ? 1.25 : 0.18 * r(),
      k = i * 4
    const v = back
        ? [s * (4 - 9 * r()), 6 + 9 * r(), 9 * r()]
        : [-s * (1 + 13 * r()), 9 + 5.5 * r(), -9 + 10 * r()],
      w = 0.032 + 0.034 * r()
    c.set(r() < 0.62 ? 0xffc552 : r() < 0.8 ? 0xdfe6ee : tint)
    for (const q of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      pos.push(...(back ? [s * 3.9, 1.6, -3.3] : [s * 9.2, 0.7, 4.4]))
      quad.push(q[0] * w, q[1] * w * 2.1, i / count, late)
      vel.push(...v)
      col.push(c.r, c.g, c.b)
    }
    ix.push(k, k + 1, k + 2, k, k + 2, k + 3)
  }
  const geo = new T.BufferGeometry()
  for (const [k, a, size] of [
    ['position', pos, 3],
    ['strip', quad, 4],
    ['velocity', vel, 3],
    ['tone', col, 3],
  ])
    geo.setAttribute(k, new T.Float32BufferAttribute(a, size))
  geo.setIndex(ix)
  const mesh = new T.Mesh(geo, foilMaterial(show))
  mesh.frustumCulled = false
  scene.add(mesh)
}

// The cup alone, for a kart's nose: returns place(world, own), two matrices
export function prize(scene) {
  const geo = new T.BufferGeometry(),
    table = new Float32Array(16 * 12),
    at = m4()
  for (const _ of made(6));
  for (const [k, [A, size, name]] of Object.entries(packed))
    geo.setAttribute(
      name,
      new T.BufferAttribute(
        k === 'rig' ? cast[6][k].map((v, i) => (i % 4 === 3 ? 0 : v)) : cast[6][k],
        size,
        !(A === Float32Array || k === 'rig')
      )
    )
  const m = new T.Mesh(
    geo,
    personMaterial({
      bones: { value: table },
      map: { value: null },
      flash: { value: 0 },
      lamp: { value: 0.55 },
      floors: { value: new T.Vector4() },
      beam: { value: V(0, 1, 0) },
      sun: { value: V(0.5, 0.7, 0.5).normalize() },
      flat_: { value: 0 },
    })
  )
  // On a lit street gold mirrors the lamps all round, most of all the nearest one
  m.material.fragmentShader = m.material.fragmentShader.replace(
    'sat(1.-gloss));',
    'sat(1.-gloss))+vec3(1.5,1.08,.62)*(.30+lamp*.34*smoothstep(-.25,.75,dot(R,sun)));'
  )
  m.frustumCulled = false
  m.name = 'cup'
  scene.add(m)
  return (world, own) =>
    settle(table, 0, pose({ cup: [0, 0, 0], hold: [1] }), at.multiplyMatrices(world, own), true)
}
// A still for the menus, as a data URL: a driver by kart number, head and shoulders, or the trophy in 'gold', 'silver' or 'bronze'
export function portrait(gl, what) {
  const id = typeof what === 'number' ? what : 6,
    scene = new T.Scene(),
    geo = new T.BufferGeometry(),
    n = 320,
    rt = new T.WebGLRenderTarget(n, n, { samples: 4 }),
    table = new Float32Array(16 * 12)
  for (const _ of made(id));
  for (const [k, [A, size, name]] of Object.entries(packed))
    geo.setAttribute(
      name,
      new T.BufferAttribute(
        k === 'rig' ? cast[id][k].map((v, i) => (i % 4 === 3 ? 0 : v)) : cast[id][k],
        size,
        !(A === Float32Array || k === 'rig')
      )
    )
  const map = boards(new T.Scene(), ['', '', '']),
    mat = personMaterial({
      bones: { value: table },
      map: { value: map },
      flash: { value: 1 },
      lamp: { value: 1.2 },
      floors: { value: new T.Vector4() },
      beam: { value: V(-0.42, 0.9, 0.25) },
      sun: { value: SUN },
      flat_: { value: 0 },
    })
  const m = new T.Mesh(geo, mat),
    cam = new T.PerspectiveCamera(id < 6 ? 15.5 : 13.5, 1, 0.1, 30)
  m.frustumCulled = false
  scene.add(m)
  settle(
    table,
    0,
    id < 6 ? mixed(hips, pose({ head: [-0.04, 0.12, 0] }), 0.35) : pose({ cup: [0, 0, 0], hold: [1] }),
    m4().makeRotationY(id < 6 ? -0.5 : -0.3),
    id === 6
  )
  if (id < 6) {
    cam.position.set(-0.35, 1.95, 3.9)
    cam.lookAt(0, 1.86, 0)
  } else {
    cam.position.set(0, 0.98, 3.1)
    cam.lookAt(0, 0.375, 0)
  }
  const was = gl.getRenderTarget(),
    alpha = gl.getClearAlpha(),
    px = new Uint8Array(n * n * 4)
  gl.setRenderTarget(rt)
  gl.setClearAlpha(0)
  gl.clear()
  gl.render(scene, cam)
  gl.readRenderTargetPixels(rt, 0, 0, n, n, px)
  gl.setRenderTarget(was)
  gl.setClearAlpha(alpha)
  const g = makeCanvas(n, n),
    img = g.createImageData(n, n)
  for (let y = 0; y < n; y++) img.data.set(px.subarray((n - 1 - y) * n * 4, (n - y) * n * 4), y * n * 4)
  if (what === 'silver' || what === 'bronze')
    for (let i = 0, d = img.data; i < d.length; i += 4) {
      const l = d[i] * 0.4 + d[i + 1] * 0.45 + d[i + 2] * 0.15,
        k = what === 'silver' ? [0.98, 1.03, 1.1] : [1.12, 0.76, 0.52]
      for (let j = 0; j < 3; j++) d[i + j] = Math.min(255, l * k[j])
    }
  g.putImageData(img, 0, 0)
  for (const x of [rt, geo, mat, map]) x.dispose()
  return g.canvas.toDataURL()
}

const HOLD = 6.7 // seconds before the standings come up
export function podium(view, score, title = 'Galilean Cup') {
  const top = score.slice(0, 3),
    mine = score.findIndex((s) => s.name === 'You') + 1,
    still = calm(),
    off = mine > 3
  const id = (s) => (s.name === 'You' ? player() : kartOf(DRIVERS.findIndex((d) => d.name === s.name))),
    label = (s) => (s.name === 'You' ? 'You' : s.name),
    karts = []
  const aims = heads.map(() => V()),
    show = {
      clock: { value: 0 },
      power: { value: 0 },
      gas: { value: 0 },
      lamp: { value: 1 },
      surge: { value: 0 },
      beam: { value: 0 },
      since: { value: -1 },
      aims: { value: aims },
    }
  // Each stands just before the nose of the kart. A player off the podium watches from beside the third step
  const who = top.map((s, i) => ({
    id: id(s),
    x: steps[i].x + [-0.55, 0.62, -0.62][i],
    y: steps[i].h + 0.03,
    z: 2.28,
    yaw: [0, 0.42, -0.42][i],
  }))
  if (off) who.push({ id: player(), x: 8.2, y: -0.06, z: 6.3, yaw: -2.25 })
  let people_
  view.load(new Course(0), null, false, (scene) => {
    groundSheet(
      scene,
      0,
      420,
      260,
      30,
      20,
      (x, z) => [
        x - 210,
        -0.12,
        z - 230,
        x / 14,
        z / 14,
        0.5 + 0.1 * sin(x * 0.13 + z * 0.05) + 0.07 * sin(z * 0.21),
      ],
      'ground'
    )
    groundSheet(scene, 0, 96, 26, 1, 1, (x, z) => [x - 48, -0.09, z - 46, x / 9, z / 9, 0.91], 'hot')
    groundSheet(
      scene,
      0,
      64,
      72,
      32,
      36,
      (x, z) => {
        // Two pools of lamp light on dark basalt
        const pool = (q) => Math.exp(-(((x - 32 - q) / 6.5) ** 2) - ((z - 22) / 4.5) ** 2),
          lamp = pool(-7) + pool(7)
        const k = 0.8 - 0.45 * smooth(Math.hypot((x - 32) / 32, (z - 17) / 17), 0.4, 1.05) + 0.75 * lamp
        // Bays 8 m wide in the clear middle of the road texture; past the last one its dusty verge takes over
        const d = x - 32,
          bay = Math.round(d / 8),
          u = Math.abs(d) > 20 ? Math.sign(d) * (Math.abs(d) - 16) : (bay % 2 ? -1 : 1) * (d - 8 * bay)
        return [d, -0.06, z - 14, u / 8.7, z / 8.7, k * 1.1, k, k * 0.94]
      },
      'road'
    )
    const b = new Batch()
    structure(b)
    b.at([0, -0.92, -7.6], [0, 0, 0], () => arch(b), [0.84, 0.84, 0.84])
    b.at([-8.85, deck, 0.4], [0, 1.1, 0], () => robot(b), [0.9, 0.9, 0.9])
    b.finish(scene)
    const under = shadow(scene, 30, 17, 0.85)
    under.position.set(1.4, -0.03, -0.6)
    people_ = crowd(scene, who, boards(scene, top.map(label)))
    if (!still) foil(scene, show, people[who[0].id].a)
    lights(scene, show)
    top.forEach((s, i) => {
      const m = makeKart(scene, id(s), { empty: true }),
        { x, h } = steps[i],
        yaw = [0.5, -0.42, 0.42][i],
        z = -0.72
      m.root.position.set(x, h + 0.03, z)
      m.root.rotation.set(0, yaw, 0, 'YXZ')
      m.shade.position.set(x, h + 0.05, z)
      m.shade.rotation.set(-PI / 2, 0, yaw)
      karts.push(m)
    })
  })
  view.sky.planet.position.set(0.225, 0.158, -1)
  // The first shot belongs to the player: the winner from below, or the winner past the player's shoulder
  const wx = who[0].x,
    shots = [
      [[-3.1, 2.15, 10.4], [wx + 0.1, 3.3, 2.3], [-1.75, 2.35, 8.5], [wx + 0.1, 3.95, 2.3], 30],
      [[-8.6, 2.0, 9.4], [-2.4, 2.9, 2.2], [-7.4, 2.15, 8.6], [-2.2, 3.35, 2.2], 36],
      [[8.6, 1.8, 9.6], [-0.4, 3.2, 2.2], [8.1, 1.95, 9.4], [-0.55, 3.7, 2.2], 38],
      [[11.2, 2.1, 10.9], [-0.4, 3.4, 2.3], [10.6, 2.35, 10.4], [-0.9, 3.8, 2.3], 37],
    ]
  const [p0, q0, p1, q1, lens] = shots[off ? 3 : mine - 1],
    eye = V(),
    look = V()
  const shot = (view.shot = {
    age: 0,
    done: false,
    over: false,
    card: card(
      title,
      mine === 1 ? 'Champion' : mine < 4 ? ordinal(mine) : label(top[0]),
      mine === 1
        ? top[0].pt + ' points'
        : mine < 4
          ? 'overall • ' + label(top[0]) + ' takes the cup'
          : 'takes the cup • You finished ' + place(mine),
      ' cup'
    ),
    skip() {
      if (this.age > 0.6) this.over = true
    },
    update(dt) {
      this.age += dt
      // Skipping cuts to where the scene would have ended up, so the panel never lands on a close-up
      if (!this.done && (this.over || this.age > HOLD)) {
        this.done = true
        this.age = Math.max(this.age, HOLD)
      }
      const t = this.age,
        s = t - LIFT,
        burst = smooth(s, -0.05, 0.12)
      show.clock.value = t + 3
      show.since.value = still ? -1 : s
      show.power.value = still ? 0 : s < 0 ? 0.07 : lerp(1, 0.05, smooth(s, 1.4, 4.2))
      show.gas.value = still ? 0 : s < 0 ? 0 : 1 - smooth(s, 0.9, 1.5)
      show.surge.value = still
        ? 0.35
        : 0.35 + 0.25 * sin(t * 0.9) * 0.3 + burst * 1.1 * Math.exp(-Math.max(0, s) * 0.42)
      show.lamp.value = people_.shared.lamp.value = still
        ? 1
        : lerp(0.62, 1, burst) + 0.5 * burst * Math.exp(-Math.max(0, s) * 2.2)
      people_.shared.flash.value = still ? 0.6 : burst * (0.55 + 0.6 * Math.exp(-Math.max(0, s) * 1.1))
      show.beam.value = still ? 0 : lerp(1, 0.55, smooth(s, 2, 5))
      // Six beams search the deck, snap to the winner as the cup goes up, then fan out and drift
      const meet = smooth(s, -0.75, -0.05) * (1 - smooth(s, 1.5, 3.4))
      aims.forEach((a, i) => {
        const u = t * (0.8 + 0.07 * i) + i * 1.9
        a.set(
          lerp(heads[i] * 1.25 + 3.4 * sin(u), wx + heads[i] * 0.09, meet),
          lerp(1.2, 3.1, meet),
          lerp(5.5 + 2.6 * cos(u * 0.8), 2.3, meet)
        )
      })
      const f = still ? LIFT + 1.6 : t,
        yaw = [0, 0.6, -0.6]
      who.forEach((w, i) => {
        let p
        if (!i) {
          p =
            f < champion.at(-1)[0]
              ? played(champion, f)
              : played(after, (f - champion.at(-1)[0]) % after.at(-1)[0])
          p[6] += 0.008 * sin(f * 1.9) // breathing
        } else if (still)
          p = pose({
            l: [0.3, 1.13, 0.09],
            lf: [-0.65, -0.35, 0.7],
            lp: [-1, 0, -0.4],
            r: [-0.3, 1.13, 0.09],
            rf: [0.65, -0.35, 0.7],
            rp: [1, 0, -0.4],
            head: [-0.12, yaw[i] ?? 0, 0],
          })
        else p = applaud(f, i, [0, LIFT - 0.1, LIFT + 0.45, LIFT + 0.2][i], yaw[i] ?? 0)
        people_.pose(i, p)
      })
    },
    aim(cam, w, h, t) {
      const f = this.age,
        near = still ? 1 : smooth(f, 0, LIFT + 1.3),
        k = still || (this.done && f <= HOLD) ? 1 : smooth(f, LIFT + 1.35, HOLD - 0.1),
        tall = w / h < 1.15
      // Far enough back for all three name boards, 15 m across, to fit beside the panel (44rem, see style.css).
      // With the player down on the right the picture is a little wider.
      const free = tall ? 0.94 * w : 0.93 * w - 44 * Math.min(0.0147 * h, 0.01 * w),
        far = 3.3 + Math.max(20.6, ((off ? 18.6 : 15.6) * 1.374 * h) / free),
        x = off ? 1.3 : 0
      cam.clearViewOffset()
      eye.set(...p0).lerp(look.set(...p1), near)
      if (tall)
        eye
          .sub(look.set(...q1))
          .multiplyScalar(1.25)
          .add(look)
      eye.lerp(look.set(x - 1, 2.4, far), k)
      cam.position.copy(eye)
      cam.position.x += still ? 0 : 0.35 * sin(Math.max(0, f - HOLD) * 0.13)
      look
        .set(...q0)
        .lerp(eye.set(...q1), near)
        .lerp(eye.set(x, 3.15, 0), k)
      cam.lookAt(look)
      cam.fov = lerp(lens, 40, k)
      shift(cam, w, h, lerp(tall ? 0.2 : mine === 1 ? 0.3 : 0.12, 0.98 + Math.max(0, 1.6 - w / h) * 0.25, k))
      karts.forEach((m, i) => m.animate(t + i * 2.1, 0.05 * (i - 1), 0, 0, 0, 0, true))
    },
    dispose() {
      if (view.shot === shot) view.shot = null
    },
  })
  shot.update(0)
  return shot
}
