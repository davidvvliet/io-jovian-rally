// Before the lights: where we are, and one true thing about the place.
//   new Arrive(view,race)      takes the camera: behind the grid and above it, creeping forward. .left s until it has to be behind the kart
//   fact(prefs,id,save)        the next line about this place, '' when there is none. browse(…) the one in the course select, after(…) the one with the results
import { Quaternion, Vector3 } from 'three'
import { clamp, lerp } from './mesh.js'
import { FACTS, JUPITER, HONEST } from './facts.js'
export const STAND = 3.7,
  SINK = 0.75 // s the name stands, s of it in which the camera sinks into its place
const smooth = (x) => {
  x = clamp(x)
  return x * x * x * (x * (6 * x - 15) + 10)
}
const from = new Vector3(),
  turn = new Quaternion(),
  eye = new Vector3(),
  aim = new Vector3()
// One after the other: all of a list come once before one comes back, and never the same twice in a row
const next = (prefs, key, list) => {
  if (!list?.length) return ''
  const book = (prefs.facts ??= {}),
    n = (book[key] ?? 0) % list.length
  book[key] = (n + 1) % list.length
  return list[n]
}
const every = (prefs, key, n) => {
  const book = (prefs.facts ??= {}),
    k = ((book[key] ?? 0) + 1) % n
  book[key] = k
  return !k
}
export function fact(prefs, id, save) {
  const l = next(prefs, id, FACTS[id])
  save?.()
  return l
}
// Looking through the courses: every fourth time a line about Jupiter instead
export function browse(prefs, id, save) {
  return every(prefs, 'look', 4)
    ? ((l) => (save?.(), l))(next(prefs, 'jupiter', JUPITER))
    : fact(prefs, id, save)
}
// After a race: every fourth time what we have bent for the game. [heading,line]
export function after(prefs, id, save, kit) {
  if (!every(prefs, 'race', 4)) return ['', fact(prefs, id, save)]
  const l = HONEST.filter((h) => h.on.includes(id) && (!h.kit || kit)).map((h) => h.line),
    n = next(prefs, 'honest' + id, l)
  save?.()
  return n ? ['Truth be told', n] : ['', fact(prefs, id, save)]
}
export class Arrive {
  constructor(view, race, calm, stand = STAND) {
    this.view = view
    this.calm = calm
    this.done = false
    this.left = this.stand = stand
    this.sink = SINK
    const c = race.course,
      p = race.player,
      low = c.data.place ? 0.62 : 1,
      at = (s, side, up) => {
        const q = c.at(p.s + s, side)
        return new Vector3(q.x, q.y + up, q.z)
      }
    this.a = at(-17, 5.4, 6 * low)
    this.b = at(-13, 4.8, 5.2 * low)
    this.to = at(24, -1.5, 3.2 * low)
    view.shot = this
  }
  // The key that skips: straight down, no waiting
  hurry() {
    if (this.left > 0.3) {
      this.left = this.sink = 0.3
    }
  }
  update() {}
  skip() {
    this.hurry()
  }
  dispose() {
    if (this.view.shot === this) this.view.shot = null
    this.cam?.clearViewOffset()
  }
  aim(cam, w, h) {
    this.cam = cam
    const k = 1 - smooth(this.left / this.sink)
    if (k >= 1) return cam.clearViewOffset()
    from.copy(cam.position)
    turn.copy(cam.quaternion)
    const lens = cam.fov
    eye.lerpVectors(
      this.a,
      this.b,
      this.calm ? 0.5 : clamp(1 - (this.left - this.sink) / (this.stand - SINK))
    )
    cam.position.copy(eye)
    cam.up.set(0, 1, 0)
    cam.lookAt(aim.copy(this.to))
    cam.position.lerp(from, k)
    cam.quaternion.slerp(turn, k)
    cam.fov = lerp(46, lens, k)
    if (w / h > 1.3) cam.setViewOffset(w, h, -0.13 * w * (1 - k), 0, w, h) // the name stands on the left, the grid beside it
  }
}
