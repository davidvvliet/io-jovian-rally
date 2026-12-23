// The engines. Every kart has a voice of its own, built the way an engine makes it: gas shots in a firing order, and the pipe they go through.
//   cast(put,add)                       puts two loops per kart into the bank: e0Low .. e5High, and the bangs of the gearbox and the pipes
//   const m=new Motor(rush,to)          the engine of the player
//   m.seat(kart)                        another kart
//   m.update(t,p,race,{pace,flow,go})   every picture
//   revs(speed)                         gear and revs that belong to a speed, also for the others
const SR = 44100,
  PI = Math.PI,
  { sin, cos, exp, abs, min, max, tanh, round, sqrt } = Math,
  clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x)
// f: gas shots a second at full revs. order: when the cylinders fire, as part of one round, and how hard. pipe: [Hz, strength, sharpness] of what rings, low and high voice.
// rough: how unequal the shots are. air: how much one hears it breathe. tail: length of the pipe in ms. lag: how lazily it turns
export const VOICES = [
  {
    f: 228,
    order: [
      [0, 1],
      [0.25, 0.86],
      [0.5, 0.95],
      [0.75, 0.82],
    ],
    low: [
      [118, 1, 3],
      [390, 0.8, 3],
      [980, 0.35, 3],
    ],
    high: [
      [300, 0.7, 2.2],
      [760, 0.9, 3],
      [1480, 0.55, 3.2],
    ],
    rough: 0.16,
    air: 0.2,
    tail: 4.2,
    lag: 0.05,
    drive: 1.5,
  }, // Kestrel: a four, honest
  {
    f: 262,
    order: [
      [0, 1],
      [0.167, 0.9],
      [0.333, 0.96],
      [0.5, 0.88],
      [0.667, 0.97],
      [0.833, 0.9],
    ],
    low: [
      [140, 1, 3],
      [470, 0.9, 3.4],
      [1220, 0.4, 3],
    ],
    high: [
      [420, 0.8, 2.6],
      [1010, 1, 3.6],
      [1850, 0.42, 3.4],
    ],
    rough: 0.07,
    air: 0.24,
    tail: 3.1,
    lag: 0.044,
    drive: 1.3,
  }, // Vantage: a flat six that howls
  {
    f: 156,
    order: [
      [0, 1],
      [0.19, 0.7],
      [0.25, 0.95],
      [0.44, 0.8],
      [0.5, 1],
      [0.62, 0.72],
      [0.81, 0.92],
      [0.94, 0.66],
    ],
    low: [
      [74, 1.1, 3.4],
      [205, 1.1, 3],
      [620, 0.8, 2.6],
    ],
    high: [
      [160, 0.7, 2.4],
      [430, 1.2, 2.8],
      [1050, 0.9, 2.8],
    ],
    rough: 0.24,
    air: 0.14,
    tail: 6.8,
    lag: 0.08,
    drive: 2.0,
  }, // Drayman: an eight that walks
  {
    f: 318,
    order: [
      [0, 1],
      [0.38, 0.84],
      [0.69, 0.93],
    ],
    low: [
      [190, 0.9, 3],
      [680, 1, 3],
      [1500, 0.5, 3],
    ],
    high: [
      [560, 0.8, 2.6],
      [1240, 1, 3.2],
      [2150, 0.34, 2.8],
    ],
    rough: 0.13,
    air: 0.22,
    tail: 2.3,
    lag: 0.03,
    drive: 1.8,
  }, // Mantis: a small three, all nerves
  {
    f: 206,
    order: [
      [0, 1],
      [0.46, 0.62],
    ],
    low: [
      [96, 1.1, 3],
      [300, 1, 3.6],
      [820, 0.7, 3],
    ],
    high: [
      [260, 0.9, 2.4],
      [620, 1.1, 3.4],
      [1580, 0.6, 3],
    ],
    rough: 0.36,
    air: 0.26,
    tail: 5.0,
    lag: 0.046,
    drive: 2.4,
  }, // Corsair: two rotors, brap
  {
    f: 290,
    order: [
      [0, 1],
      [0.083, 0.6],
      [0.25, 0.95],
      [0.333, 0.62],
      [0.5, 0.98],
      [0.583, 0.6],
      [0.75, 0.94],
      [0.833, 0.62],
    ],
    low: [
      [128, 1, 3],
      [440, 0.7, 3],
      [1100, 0.4, 3],
    ],
    high: [
      [480, 0.8, 2.4],
      [1160, 1, 3],
      [1720, 0.5, 2.6],
    ],
    rough: 0.05,
    air: 0.4,
    tail: 3.6,
    lag: 0.1,
    drive: 1.2,
  }, // Halcyon: twelve pipes and a fan
]
export function cast(put, add) {
  let seed = 1903
  const noise = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 2147483648 - 1
  }
  const loop = (name, k, part, revs) => {
    const v = VOICES[k],
      P = v.order.length,
      f = v.f * revs,
      N = max(3, round((0.62 * f) / P)),
      n = round(((N * P) / f) * SR),
      x = new Float32Array(n),
      y = new Float32Array(n),
      w = n / N
    let at = 0
    add(() => {
      // the shots
      const fall = (part === 'low' ? f * 2.6 + 500 : f * 2.4 + 1700) / SR,
        len = min(n, round(5 / fall))
      for (let c = 0; c < N; c++)
        for (const [o, a] of v.order) {
          const g = a * (1 + v.rough * noise()),
            s = (c + o) * w,
            i0 = Math.ceil(s)
          for (let i = 0; i < len; i++) {
            const u = i + i0 - s,
              e = exp(-fall * u) * (1 - exp(-u * 0.09))
            x[(i0 + i) % n] += g * e * (1 + (part === 'low' ? 0.45 : 0.7) * noise())
          }
        }
      let m = 0
      for (const q of x) m += q / n
      let sum = 0
      for (let i = 0; i < n; i++) {
        x[i] += -m + v.air * 0.35 * noise() * x[i] + v.air * 0.05 * noise()
        sum += x[i] ** 2
      }
      const k = 1 / sqrt(sum / n)
      for (let i = 0; i < n; i++) x[i] *= k
    })
    const res = v[part].map(([f, g, q]) => {
        const r = exp((-PI * f) / q / SR)
        return { a: 2 * r * cos((2 * PI * f) / SR), b: r * r, g: g * (1 - r) * 1.6, p: 0, q: 0 }
      }),
      D = round((v.tail / 1000) * SR),
      line = new Float32Array(D)
    let d = 0,
      damp = 0,
      dc = 0,
      old = 0
    const run = (from, to, keep) => {
      for (let i = from; i < to; i++) {
        let s = (part === 'low' ? 0.12 : 0.3) * x[i]
        for (const r of res) {
          const o = x[i] + r.a * r.p - r.b * r.q
          r.q = r.p
          r.p = o
          s += r.g * o
        }
        damp += (line[d] - damp) * 0.45
        s -= 0.46 * damp
        line[d] = s
        d = (d + 1) % D
        const t = tanh(v.drive * s)
        dc += (t - dc) * 0.002
        if (keep) y[i] = t - dc
      }
    }
    // Twice round: the first time only so that the pipe is already ringing when the loop begins
    for (const keep of [0, 1]) for (let a = 0; a < n; a += 8192) add(() => run(a, min(n, a + 8192), keep))
    add(() => {
      let s = 0
      for (const q of y) s += q * q
      const k = 0.3 / sqrt(s / n)
      for (let i = 0; i < n; i++) y[i] = tanh(y[i] * k * 1.05) / 1.05
      put(name, [y])
    })
  }
  for (let k = 0; k < VOICES.length; k++) {
    loop('e' + k + 'Low', k, 'low', LOW)
    loop('e' + k + 'High', k, 'high', HIGH)
  }
}
export const LOW = 0.4,
  HIGH = 0.84
// Five gears. What a gear reaches, m/s. Each pulls a little higher than the one before. Faster than the last one only a boost gets, and there it screams on, a quarter above everything else
const GEARS = [8.6, 16, 23.6, 31.4, 40.5],
  TURN = [0.84, 0.88, 0.92, 0.96, 1],
  wheel = (v, g) => (v > GEARS[4] ? 1 + (v - GEARS[4]) / 40 : clamp(v / GEARS[g], 0.2, 1.06) * TURN[g])
export const revs = (v) =>
  wheel(
    v,
    max(
      0,
      GEARS.findIndex((q) => v < q * 0.985)
    )
  )

export class Motor {
  constructor(rush, to) {
    this.r = rush
    const c = (this.ctx = rush.ctx),
      s = rush.s
    this.out = c.createGain()
    this.out.connect(to)
    this.cut = c.createGain()
    this.cut.connect(this.out)
    this.lid = c.createBiquadFilter()
    this.lid.type = 'lowpass'
    this.lid.Q.value = 0.5
    this.lid.frequency.value = 700
    this.lid.connect(this.cut)
    this.gear = 0
    this.turn = 0.2
    this.load = 0
    this.calm = 0
    this.v = 0
    this.last = 0
    this.kart = -1
  }
  seat(k) {
    if (k === this.kart) return
    this.kart = k
    this.k = VOICES[k] || VOICES[0]
    this.low?.retire()
    this.high?.retire()
    const n = 'e' + (VOICES[k] ? k : 0)
    this.low = this.r.s.loop(n + 'Low', this.lid, 1, 3)
    this.high = this.r.s.loop(n + 'High', this.lid, 1, 3)
  }
  hush(t) {
    this.low?.volume.setTargetAtTime(0, t, 0.05)
    this.high?.volume.setTargetAtTime(0, t, 0.05)
    this.last = 0
  }
  shift(t, up, hard) {
    // The spark is cut for a moment, the box bangs, and the next gear takes hold
    const g = this.cut.gain
    g.setTargetAtTime(up ? 0.22 : 0.55, t, 0.007)
    g.setTargetAtTime(1.12, t + 0.045, 0.012)
    g.setTargetAtTime(1, t + 0.12, 0.05)
    this.r.shot('rGear', (up ? 0.2 : 0.12) * (0.6 + 0.4 * hard), {
      rate: up ? 1 : 1.2,
      bus: this.out,
      rank: 1,
    })
    if (up && this.gear > 2 && hard > 0.5)
      this.r.shot('rPop', 0.16, { at: 0.03, rate: 0.9 + 0.25 * this.r.dice(), bus: this.out, rank: 0 })
  }
  update(t, p, race, { pace, flow, go, air, deep }) {
    const dt = this.last ? clamp(t - this.last, 0.001, 0.1) : 0.016
    this.last = t
    const v = abs(p.speed) / (this.r.top || 1),
      a = (p.speed - this.v) / dt
    this.v = p.speed
    // Is the foot on it? The race may say so (p.gas). Otherwise: without gas a kart loses at least 5 m/s every second
    const foot = p.gas ?? (p.boost > 0 || a > -3.8 || p.drift || p.rail > 0 ? 1 : 0),
      dead = p.stun > 0 || p.fried > 0
    this.load +=
      ((dead ? 0 : air ? 0.25 : go ? foot : race.armed ? 1 : 0.12) - this.load) *
      (1 - exp(-dt / (foot ? 0.035 : 0.06)))
    // Gears. Up at the top, down a good deal lower, so that it does not hunt. Never two within .16 s
    let g = this.gear
    if (go && !air && t > (this.held || 0)) {
      if (g < 4 && v > GEARS[g] * 0.985) g++
      else if (g > 0 && v < GEARS[g - 1] * (p.boost > 0 ? 0.93 : 0.8)) g--
      if (g !== this.gear) {
        this.shift(t, g > this.gear, this.load)
        this.gear = g
        this.held = t + 0.16
      }
    }
    if (!go && v < 3) this.gear = 0
    // Revs: what the wheels ask for. In the air they run free, sideways they slip, uphill they sink, behind another kart they come easier, a boost pushes them over the line
    let want = wheel(v, this.gear)
    if (!go)
      want = race.armed
        ? 0.74 + 0.1 * max(0, sin(t * 31)) * (sin(t * 31) > 0.2 ? 1 : 0)
        : 0.17 + 0.012 * sin(t * 9) // on the grid it hangs in the limiter
    else if (dead) want = 0.1
    else {
      if (air) want = min(1.24, want + 0.16)
      if (p.drift) want += 0.045 + 0.03 * abs(p.steer || 0)
      want +=
        0.05 * (p.draft || 0) +
        (p.boost > 0 ? 0.05 : 0) +
        0.012 * sin(t * 7.3) * this.load -
        (foot ? 0 : 0.02)
    }
    const lag = this.k.lag * (want > this.turn ? 1 : 1.25) * (air ? 1.6 : 1)
    this.turn += (want - this.turn) * (1 - exp(-dt / lag))
    // When nothing changes for two seconds it steps back a little. The ear knows by then
    this.calm = clamp(
      this.calm + (abs(want - this.turn) < 0.03 && !p.boost && !p.drift && !air ? dt / 2.5 : -dt / 0.25)
    )
    const n = this.turn,
      L = this.load,
      x = clamp((n - 0.42) / 0.3),
      level =
        (0.62 + 0.38 * n) *
        (0.5 + 0.5 * L) *
        (1 - 0.2 * this.calm) *
        (go || race.armed ? 1 : 0.8) *
        (p.fried > 0 ? 0.45 : 1),
      f = flow * (1 + 0.1 * (pace - 1))
    this.low.rate.setTargetAtTime((n / LOW) * f, t, 0.018)
    this.high.rate.setTargetAtTime((n / HIGH) * f, t, 0.018)
    this.low.volume.setTargetAtTime(LEVEL * level * (x < 1 ? cos((x * PI) / 2) : 0) * 1.12, t, 0.03)
    this.high.volume.setTargetAtTime(
      LEVEL * level * (x > 0 ? sin((x * PI) / 2) : 0) * (0.55 + 0.45 * L),
      t,
      0.03
    )
    this.lid.frequency.setTargetAtTime(
      deep
        ? 300 + 700 * n
        : clamp(420 + 900 * n + L * (900 + 6500 * n * n) - 1500 * this.calm * n, 300, 12000),
      t,
      0.04
    )
    // The foot comes off at high revs: what is still in the pipes goes off
    if (this.was > 0.5 && foot < 0.5 && n > 0.55 && go) this.crackle = t + 0.5
    if (t < (this.crackle || 0) && foot < 0.5 && t > (this.pop || 0)) {
      this.r.shot('rPop', 0.1 + 0.16 * this.r.dice(), {
        rate: 0.75 + 0.6 * this.r.dice(),
        bus: this.out,
        rank: 0,
      })
      this.pop = t + 0.05 + 0.11 * this.r.dice()
    }
    this.was = foot
  }
}
const LEVEL = 0.3
