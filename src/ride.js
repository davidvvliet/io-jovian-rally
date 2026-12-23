// How the body of a kart moves on its springs, for the picture only: nothing in the rules reads it. Same race, same movement.
//   kart.ride   pitch  rad, + nose down     lean  rad, + down on the right     heave  m, + up
//               spin   rad each wheel has turned: front left, front right, rear left, rear right. round: m, radius front and rear, see WHEELS
// Where each wheel stands in the body follows from the first three and the ground, and kart.js works that out itself
import { clamp } from './mesh.js'
export const RIDE = {
  pitch: [0.0033, 13, 0.42],
  lean: [0.0026, 12, 0.45],
  heave: [0.1, 17, 0.32], // rad per m/s² (heave: m per share of weight), 1/s, damping
  most: [0.12, 0.12, 0.15],
  land: 0.17, // limits; share of the falling speed that goes into the springs
}
// Wheels by kart, as karts.js counts them: Kestrel, Vantage, Drayman, Mantis, Corsair, Halcyon
export const WHEELS = [
  [0.54, 0.59],
  [0.51, 0.53],
  [0.56, 0.6],
  [0.54, 0.59],
  [0.43, 0.67],
  [0.54, 0.59],
]
export class Ride {
  constructor() {
    this.pitch = this.lean = this.heave = 0
    this.p = this.l = this.h = this.fell = this.v = 0
    this.air = false
    this.spin = [0, 0, 0, 0]
    this.round = WHEELS[0]
  }
  step(k, dt, air, brake) {
    const R = RIDE,
      v = k.speed,
      s = this.spin
    if (air) {
      this.fell = k.vy
    } else if (this.air) this.h -= R.land * clamp(-this.fell, 0, 13)
    this.air = air
    const a = 0.35 * k.ax + 0.65 * clamp((v - this.v) / dt, -32, 28)
    this.v = v // at top speed the wheels still push, but the nose comes down
    const go = (x, u, to, [, f, z]) => u + (f * f * (to - x) - 2 * z * f * u) * dt
    this.p = go(this.pitch, this.p, air ? 0 : -a * R.pitch[0], R.pitch)
    this.pitch = clamp(this.pitch + this.p * dt, -R.most[0], R.most[0])
    this.l = go(this.lean, this.l, air ? 0 : -k.ay * R.lean[0], R.lean)
    this.lean = clamp(this.lean + this.l * dt, -R.most[1], R.most[1])
    this.h = go(this.heave, this.h, air ? 0 : (1 - k.load) * R.heave[0], R.heave)
    this.heave = clamp(this.heave + this.h * dt, -R.most[2], R.most[2])
    // Wheels under a brake that asks for too much stand still, driven ones that let go race ahead
    const go1 = (v * dt) / this.round[0],
      go2 = (v * dt) / this.round[1],
      front = !air && brake > 0.5 && k.wash > 0.3 ? go1 * (1 - 0.75 * k.wash) : go1
    const rear =
      go2 +
      (air ? 0 : k.loose * 7 * dt) +
      (k.force > 0 && v >= 0 ? Math.max(0, 1 - v / 11) * k.force * 0.9 * dt : 0)
    for (let i = 0; i < 4; i++) s[i] = (s[i] + (i < 2 ? front : rear)) % (Math.PI * 2)
  }
}
