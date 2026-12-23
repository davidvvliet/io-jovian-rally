// What four tyres can hold. One law for the player and the rivals, on every road. Pure numbers, nothing allocated per tick.
//
// Each axle has a circle of grip: what braking or drive takes is not there for cornering. Weight moves between them:
//   brake           the front bites and turns in, the rear gets light and wants to come round
//   gas             the front gets light and pushes wide, the driven rear has to do two jobs
//   in too fast     the front goes: the kart runs wide and scrubs. More steering makes it worse, less brings it back
//   gas too early   the rear goes: it swings out. Steer against it, or lift
//   in a slide      the kart is braced on all four and holds more, at the price of speed
//
//   share(...)      what each axle has left for cornering
//   corner(k,...)   the player's kart: what comes of the side force he asks for
// Fields of a kart, for sound, smoke and the body:  ax  m/s² along, as far as the weight has followed (+ forward)   ay  m/s² sideways, + right
//                 force m/s² of drive at the wheels
//                 dug   0..1 how long the slide has lasted, for ice
//                 wash  0..1 the front slides    loose  0..1 the rear slides    bend  1 for a kart that is driven for him, see COAST
import { clamp } from './mesh.js'

export const GRIP = {
  mu: 26,
  aero: 0.005, // m/s² of grip at a standstill, and what the wings add per (m/s)²
  shift: 0.0062,
  most: 0.17, // share of the weight that moves per m/s² of braking or thrust, and its limit
  lag: 0.13, // s it takes to move. Whoever lets go of the brake and turns still has the nose loaded
  brake: 30,
  bias: 0.54, // m/s² of braking, and the front's share. The rest of the balance follows the weight
  slide: 0.4, // more side force in a full slide
  carve: 1.1,
  dig: [1.7, 2.6], // on ice a long slide digs its edges in: how much more it holds then, 1/s to get there and to lose it
  wash: 0.42,
  build: [0.4, 1.5], // what the front loses once it slides (a share), and how fast it gets there: 1/s, and per share asked for in vain
  rack: 1.05, // full lock asks for this many times what a dry road gives
  brace: [0.1, 0.6], // in a slide: how much more may be asked for before the front goes, and how fast it goes
  back: 4, // 1/s, how fast it grips again when he asks for less than it has
  scrub: [0.05, 0.095], // speed lost per side force, gripped and sliding
  plow: 8, // m/s² of drag from front wheels that stand across and slide
  loose: 0.95,
  wag: 0.38, // how fast a rear that is over its limit comes round, and rad where that ends: he feels it and eases off
  guide: 0.5, // how much of the help that turns a kart along the road is left above Rookie
  split: 0.2,
  rev: 0.08,
  tc: 0.85, // the front's share of the drive, s the engine takes to answer, and most of an axle's grip that drive may use
  crest: 0.32,
  shoulder: 0.28, // share of grip that hangs on the load, and that the shoulder takes
  calm: 1.04, // a beginner has this much more, and nothing comes round on him
  soft: { wash: 0.25, plow: 0.8, push: 0.8 }, // and of what full gas does to the front he feels this share: grip it loses, drag, weight and drive on it
}
// Rookie's help. from, at: it lifts above this speed, m/s, for a bend that needs this share of the grip
// And it lets go of the brake for whoever brakes too early or too long. see: s it looks ahead. stop: m/s² it counts on. fit: from this share of the speed
// the bend allows the brake bites, and fully at 1. least: what is always left of it. held: after so many s it does what he wants. slow: no help below, m/s
export const COAST = { from: 24, at: 0.95, see: 1.4, stop: 18, fit: 0.9, least: 0.4, held: 1.2, slow: 12 }
// The flywheel: braking winds it up, the next gas lets it go. It gives back less than the brake took, so braking for nothing always costs.
// keep: share of the energy that comes back, on Rookie and above (measured: good drivers gain nothing from it). most: m²/s² it holds. push: m/s², less with the wheel turned. leak: 1/s
export const WIND = { keep: [0.75, 0], most: 420, push: 15, turn: 0.85, leak: 0.12 }
// The engine: thrust falls off towards the top speed, late, so that a kart comes out of a bend with force. boost: m/s² more while a boost burns
export const ENGINE = { curve: 3, boost: 17 }
export const fade = (v, top) => 1 - Math.abs(v / top) ** ENGINE.curve
// Ground that moves along with the karts: m/s on top, m/s² more thrust, and how much of that it takes when it runs against them
export const CARRY = { cap: 9, thrust: 10, back: 0.35 }
// Total grip in m/s² at speed v. load: 1 on level ground, less over a crest. hold: kart and ground
export const grip = (v, load = 1, hold = 1) =>
  (GRIP.mu + GRIP.aero * v * v) * (1 - GRIP.crest + GRIP.crest * load) * hold
// The most side force in a bend that is driven well, for plans. ice: 0..1 how much of it is ice, in which a slide has dug in
export const holds = (v, load = 1, hold = 1, slide = 0, ice = 0) =>
  grip(v, load, hold) * (0.95 + (GRIP.slide + 0.05 + GRIP.carve * ice) * slide)

// Side force each axle allows, as if it carried the whole kart. m: total grip, hf hr: ground under front and rear, ax: weight moved, brake and drive in m/s²
export const axles = { front: 0, rear: 0 }
export function share(m, hf, hr, ax, brake, drive) {
  const G = GRIP,
    w = clamp(-ax * G.shift, -G.most, G.most),
    f = (0.5 + w) * m * hf,
    r = (0.5 - w) * m * hr
  const bf = Math.min(brake * (G.bias + w) + Math.min(drive * G.split, G.tc * f), 0.92 * f),
    br = Math.min(brake * (1 - G.bias - w) + Math.min(drive * (1 - G.split), G.tc * r), 0.88 * r)
  axles.front = 2 * Math.sqrt(f * f - bf * bf)
  axles.rear = 2 * Math.sqrt(r * r - br * br)
  return axles
}
// ask: the side force he is after, m/s², + right. own: what of it his hands ask for. slide: 0..1 how far he is braced in a drift. ice: 0..1, tyres keep their force while they slip
// The result: side, what he gets of it, and scrub, m/s² of speed it costs. A rear that lets go turns the kart: k.swing, see contact.js
const S = { side: 0, scrub: 0 }
export function corner(k, dt, ask, own, m, hf, hr, brake, drive, slide, ice) {
  const G = GRIP,
    q = Math.sign(ask),
    want = Math.abs(ask),
    more = 1 + (G.slide + G.carve * ice * k.dug) * slide
  const all = ((k.calm ? m * G.calm : m) * (hf + hr)) / 2
  share(
    k.calm ? m * G.calm : m,
    hf,
    hr,
    k.ax * (k.calm ? G.soft.push : 1),
    brake,
    drive * (k.calm ? G.soft.push : 1)
  )
  const brace = (a) => a + (Math.max(a, all * (brake > 8 ? 0.8 : 1)) - a) * slide // sideways the kart stands on all four, whatever the pedals do
  const full = brace(axles.front) * more,
    front = full * (1 - (k.calm ? G.soft.wash : 1) * G.wash * (1 - ice) * k.wash),
    rear = brace(axles.rear) * more
  const vain = Math.max(0, Math.min(want, Math.abs(own)) - front),
    over = (Math.abs(own) - full * (1 + G.brace[0] * slide)) / full
  const nose = Math.min(want, front)
  const free = k.calm ? 0 : Math.max(0, nose - rear),
    side = Math.min(nose, k.calm ? nose : rear)
  if (free > 0 && k.twist * q < G.wag) k.swing += q * G.loose * free * (1 - clamp((k.twist * q) / G.wag)) * dt
  k.dug = clamp(k.dug + dt * (slide > 0.5 ? G.dig[0] : -G.dig[1]))
  k.wash = clamp(
    k.wash + dt * (over > 0.02 ? (G.build[0] + G.build[1] * over) * (1 + (G.brace[1] - 1) * slide) : -G.back)
  )
  k.loose += (clamp(free / 8) - k.loose) * 0.25
  S.side = q * side
  S.scrub =
    side * (G.scrub[0] + (G.scrub[1] - G.scrub[0]) * slide) * (1 - 0.45 * ice * slide) +
    G.plow * k.wash * clamp(vain / 3) * (k.calm ? G.soft.plow : 1)
  return S
}
// Engine and weight take a moment. drive, brake: m/s² at the wheels, not what becomes of it: at top speed the wheels still push against the wind
export function settle(k, drive, brake, dt) {
  k.force += (drive - k.force) * Math.min(1, dt / GRIP.rev)
  k.ax += (clamp(k.force - brake, -32, 28) - k.ax) * Math.min(1, dt / GRIP.lag)
}
