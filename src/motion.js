// The motion graphics of a race: countdown, place, speed, flag and results in chrome, on a canvas of their own over the HUD.
// From the first red light to the flag no words: numbers, 1ST to 6TH, KM/H and pictures. What one has to know there shows itself in the world.
//   const m=new Motion({view,touch,sound})     m.warm() cuts the letters while the title is on screen
//   m.begin(race)                              a race starts            m.beat(n) the light changes: 2, 1, 0
//   m.arrive({id,detail,fact,card})            the name of the place before the lights, m.lead s long. card: the keys, before the very first race, then it waits for a key. m.approach(dt) after every tick of it, m.hurry() for the key that skips
//   m.event(name,label,strength,kart)          what the race tells everybody
//   m.finish(race,{time,trial})                the flag. m.held is true while the picture stands still
//   m.table({title,sub,time,caption,best,rows,points})  the results. rows [{name,text,colour,you}], with points {name,colour,you,was,from,to}
//   m.screen(state)                            another screen: what belongs to the old one goes
//   m.frame(dt,live,count,arrow)               once a picture, dt in seconds on the wall. arrow: -1 or 1 turn round this way, 2 the road goes right here, 0 none
// m.on is false until everything is ready, and stays false where the browser cannot do it. Then the plain HUD does the talking.
// Few pieces, and each moves by its own law: numbers fall onto the glass, the place is a drum, results shoot in.
// Big only while nobody has to steer: on the grid and after the flag. In between small, at the edge, and gone at once.
// Reduced motion: the same slabs in the same places, nothing flies and nothing flashes.
import { belt } from './dose.js'
import { Metal } from './metal.js'
import { place, format, el } from './ui.js'
import { clamp } from './mesh.js'
import { moons, title } from './course.js'
import { Arrive, STAND } from './arrive.js'
import { kartOf, player } from './karts.js'
const { sin, cos, exp, abs, max, min, floor, ceil, round } = Math
const still = matchMedia('(prefers-reduced-motion: reduce)')
const GOLD = [1, 0.68, 0.13],
  STEEL = [1, 1, 1],
  WHITE = [0.95, 0.97, 1],
  ICE = [0.42, 0.72, 1.05],
  RED = [0.55, 0.035, 0.015],
  INK = [0.05, 0.065, 0.1],
  RUST = [0.5, 0.11, 0.02],
  GREY = [0.16, 0.2, 0.28],
  DIM = [0.62, 0.68, 0.78],
  MINT = [0.22, 1.05, 0.5],
  AMBER = [1, 0.6, 0.07],
  YOU = [1, 0.86, 0.45],
  YOURS = [0.36, 0.19, 0.015]
const HIGH = 0.3,
  WAIT = 14 // where the countdown stands, in halves of the picture above the middle; s the card with the keys waits for a key
const LEAN = 0.2,
  SMALL = 0.7 // everything leans the way we drive; the size of things while driving
// What the chrome mirrors: the sky and the ground of the place
const SKY = {
  io: {
    top: [0.1, 0.16, 0.34],
    high: [0.55, 0.72, 1.0],
    horizon: [1.5, 1.35, 1.1],
    low: [0.1, 0.035, 0.02],
    floor: [1.0, 0.46, 0.12],
  },
  ice: {
    top: [0.05, 0.12, 0.3],
    high: [0.42, 0.66, 1.05],
    horizon: [1.5, 1.52, 1.55],
    low: [0.02, 0.05, 0.09],
    floor: [0.45, 0.72, 0.95],
  },
  steel: {
    top: [0.1, 0.17, 0.32],
    high: [0.5, 0.68, 0.95],
    horizon: [1.5, 1.52, 1.5],
    low: [0.03, 0.04, 0.06],
    floor: [0.62, 0.6, 0.56],
  },
}
const sky = (id) => (id === 0 || id === 5 ? SKY.io : id === 1 || id === 3 || id === 4 ? SKY.ice : SKY.steel)
// ---- Curves. t in seconds
const ring = (t, f, k) => (t < 0 ? 1 : exp(-k * t) * cos(f * t)) // let go at 1, swings into 0
const knock = (t, f, k) => (t < 0 ? 0 : exp(-k * t) * sin(f * t)) // hit at 0
const run = (t, d) => clamp(t / d),
  rush = (u) => u * u * u // out: slow for a moment, then gone
const FALL = 0.075 // a number is five pictures in the air
const AXES = [
  ['x', 'vx', 420, 17],
  ['y', 'vy', 520, 16],
]
const DIGITS = Array.from({ length: 13 }, (_, i) => String(i)),
  SUFFIX = DIGITS.map((n) => place(+n).slice(n.length).toUpperCase()),
  NUMBERS = Array.from({ length: 460 }, (_, i) => String(i))
const NUM = { size: 11, slant: LEAN, ink: 0.5 } // 3, 2, 1: small, above the road
// What the results show. Karts in the order of karts.js
const HUES = [
  [1, 0.17, 0.03],
  [0.05, 0.36, 1],
  [1, 0.55, 0.03],
  [0.04, 0.6, 0.36],
  [0.86, 0.03, 0.11],
  [0.36, 0.12, 0.82],
].map((c) => c.map((v) => v * 0.7))
export function board(r, { grand, round, score, id, level, time, caption, best }) {
  const track = moons[id].track.toUpperCase(),
    pace = r.pace || 1,
    hue = (name) => HUES[name === 'You' ? player() : kartOf(r.cars.find((c) => c.name === name)?.id)] ?? GREY,
    base = { time, caption: /^(Race|Cup) time$/.test(caption) ? '' : caption.toUpperCase(), best } // TIME stands there already
  if (grand) {
    const before = [...score].sort(
      (a, b) => b.pt - b.got - (a.pt - a.got) || score.indexOf(a) - score.indexOf(b)
    )
    return {
      ...base,
      title: grand.name.toUpperCase(),
      sub: 'RACE ' + (round + 1) + ' OF ' + grand.courses.length + '  •  ' + track,
      head: round === grand.courses.length - 1 ? 'CUP TIME' : 'TIME',
      points: true,
      rows: score.map((s) => ({
        name: s.name.toUpperCase(),
        colour: hue(s.name),
        you: s.name === 'You',
        was: before.indexOf(s),
        from: s.pt - s.got,
        to: s.pt,
      })),
    }
  }
  if (!r.cars.length) {
    const top = min(...r.times)
    return {
      ...base,
      title: track,
      sub: 'TIME TRIAL',
      rows: r.times.map((v, i) => ({
        name: 'LAP ' + (i + 1),
        text: format(v / pace).replace(/^0/, ''),
        colour: GREY,
        you: v === top,
      })),
    }
  }
  const order = r.cpu.order(),
    clock = (v) => (v === r.cpu.me ? r.time : v.time),
    first = clock(order[0])
  return {
    ...base,
    title: track,
    sub: level.toUpperCase() + '  •  ' + r.laps + (r.laps > 1 ? ' LAPS' : ' LAP'),
    rows: order.map((v, i) => {
      const me = v === r.cpu.me,
        t = clock(v)
      return {
        name: me ? 'YOU' : v.name.toUpperCase(),
        you: me,
        colour: hue(me ? 'You' : v.name),
        text:
          !me && !v.finished
            ? ''
            : i
              ? '+' + ((t - first) / pace).toFixed(3)
              : format(t / pace).replace(/^0/, ''),
      }
    }),
  }
}
export class Motion {
  constructor({ view, touch, sound }) {
    this.view = view
    this.touch = touch
    this.sound = sound
    this.on = this.held = false
    this.race = this.flag = this.list = this.first = null
    this.state = ''
    this.lead = 0
    this.known = -1
    this.swing = { x: 0, y: 0, vx: 0, vy: 0, lean: 0 }
    this.reset()
  }
  reset() {
    this.drum = { v: 0, w: 0 }
    this.pour = this.head = this.under = 0
    this.fuel = this.glow = this.hot = this.burn = this.age = this.board = this.since = this.had = 0
    this.tank = false
    this.omen = { v: 0, at: 0, k: 0, t: 0 }
    this.short = { left: 0, all: 1, t: 0 }
    this.pos = this.settled = 0
    this.three = false
    this.way = { v: 0, t: 0, to: 0 }
  }
  // ---- Getting ready
  warm() {
    if (this.busy || this.on || this.dead) return
    this.busy = true
    const step = () => {
      if (this.on || this.dead) return
      if (this.state !== 'drive') this.cut(5)
      if (!this.on) setTimeout(step, 24)
    }
    document.fonts
      .load('64px Rally')
      .then(() => setTimeout(step, 400))
      .catch(() => {})
  }
  cut(ms) {
    try {
      if (!this.metal) {
        const c = (this.canvas = document.createElement('canvas'))
        c.id = 'metal'
        c.hidden = true
        el('utility').before(c)
        const gl = (this.gl = c.getContext('webgl2', {
          premultipliedAlpha: true,
          antialias: false,
          alpha: true,
          powerPreference: 'high-performance',
        }))
        if (!gl) throw Error('no webgl2')
        c.addEventListener('webglcontextlost', () => this.off())
        this.metal = new Metal(gl)
        return
      }
      if (this.metal.cut(ms)) {
        this.on = true
        document.body.classList.add('metal')
      }
    } catch (e) {
      this.off()
      console.info('plain HUD: ' + e.message)
    }
  }
  off() {
    this.on = this.held = false
    this.dead = true
    this.canvas?.remove()
    document.body.classList.remove('metal')
    el('display').classList.remove('flag')
  }
  // ---- The race
  begin(race) {
    if (!this.on && !this.dead && document.fonts.check('64px Rally')) {
      this.cut(1e4)
      this.cut(1e4)
    } // whoever was quicker than the title waits here, once
    this.race = race
    this.flag = this.list = null
    this.held = false
    this.reset()
    this.drum.v = this.pos = this.settled = race.place
    this.sky = sky(race.course.id)
    el('display').classList.remove('flag')
    this.fit()
  }
  // Once per visit: whoever starts the same course again wants to drive. What it returns is false then
  fresh(id) {
    return this.on && this.known !== id
  }
  arrive({ id, detail, fact, card = '' }) {
    this.known = id
    this.lead = this.whole = card ? WAIT : STAND
    this.eye = new Arrive(this.view, this.race, still.matches, this.lead)
    this.first = {
      t: 0,
      name: title(id).toUpperCase(),
      track: (title(id) === moons[id].track ? moons[id].name : moons[id].track).toUpperCase(),
      detail: detail.toUpperCase(),
      card: !!card,
    }
    const f = (this.note ??= Object.assign(document.createElement('p'), { id: 'fact' }))
    this.canvas.after(f)
    f.textContent = fact
    f.hidden = !fact
    f.className = ''
    const q = (this.keys ??= Object.assign(document.createElement('div'), { id: 'keys' }))
    this.canvas.after(q)
    q.innerHTML = card
    q.hidden = !card
    q.className = ''
    el('hud').classList.add('arrive')
  }
  approach(dt) {
    this.lead = max(0, this.lead - dt)
    if (this.lead < 1e-6) this.lead = 0
    this.eye.left = this.lead
    if (this.lead < 0.4) this.note.className = this.keys.className = 'gone'
    if (!this.lead) this.landed()
  }
  get stood() {
    return this.whole - this.lead
  } // s since it came
  hurry() {
    if (this.lead > 0.3 && !(this.first?.card && this.stood < 0.8)) {
      // the key that started the race does not take the card away
      this.eye.hurry()
      this.lead = 0.3
    }
  }
  landed() {
    if (!this.first) return
    this.lead = 0
    this.eye.dispose()
    this.first = this.eye = null
    this.note.hidden = this.keys.hidden = true
    el('hud').classList.remove('arrive')
  }
  screen(state) {
    this.state = state
    if (['home', 'pick', 'prix', 'career', 'ending'].includes(state)) this.known = -1
    if (this.note) {
      const off = state !== 'drive' || !this.first
      this.note.hidden = off || !this.note.textContent
      this.keys.hidden = off || !this.first.card
    }
    if (this.first && !['drive', 'pause', 'leave', 'help'].includes(state)) this.landed()
    if (state !== 'finish') this.release()
    if (state === 'results' && this.next) {
      this.table(this.next)
      this.next = null
    }
    if (!['drive', 'finish', 'results', 'leave'].includes(state)) this.list = null
  }
  release() {
    if (this.flag) {
      this.held = false
      this.flag = null
      el('display').classList.remove('flag')
    }
  }
  beat(n) {
    this.jolt(0, n ? 0.4 : 0.8)
  }
  // The instruments hang on springs. x to the right, y down, about so many rem
  jolt(x, y) {
    if (still.matches) return
    const s = this.swing
    s.vx += x * 22
    s.vy -= y * 22
  }
  say(name, k) {
    this.sound.fx(name, k)
  }
  event(name, label, strength = 1, kart) {
    if (kart || !this.on) return
    const p = this.race.player
    if (name === 'lap') this.jolt(0, 0.5)
    if (name === 'crash')
      this.jolt((p.side > 500 ? -(p.wallSide || 1) : p.side < 0 ? 1 : -1) * 0.8 * strength, 0.7 * strength)
    if (name === 'fry') this.jolt(0.5, 1.1)
    if (name === 'boot') this.jolt(0, 0.8)
    if (name === 'land') this.jolt(0, 0.4 + 0.2 * min(2, strength))
  }
  finish(race, { time, trial }) {
    if (!this.on) return
    const shot = this.view.shot,
      aim = shot.aim
    this.flag = { t: 0, time, trial, place: race.place, shot, froze: false, hit: false, free: false, beep: 0 }
    // The kart stands left in the picture, the right belongs to the number
    if (this.X / this.Y > 1.3)
      shot.aim = function (cam, w, h, t) {
        aim.call(this, cam, w, h, t)
        if (this.age < 1.75 && !this.done) {
          cam.setViewOffset(w, h, 0.17 * w, 0, w, h)
          if (!still.matches) cam.rotateZ(-0.055)
        }
      }
  }
  table(data) {
    if (!this.on || innerWidth / innerHeight < 1.5) return
    this.list = { ...data, t: 0, stamped: false, turned: false, beep: 0 }
    const s = document.querySelector('.screen'),
      f = s?.querySelector('.fact')
    s?.classList.add('chrome')
    if (f) s.append(f)
  }
  // ---- Once a picture
  fit() {
    const c = this.canvas
    if (!c) return
    const k = min(this.touch ? 1.75 : 2, devicePixelRatio || 1),
      w = round(innerWidth * k),
      h = round(innerHeight * k),
      r = parseFloat(getComputedStyle(document.documentElement).fontSize)
    if (c.width !== w || c.height !== h) {
      c.width = w
      c.height = h
    }
    this.px = r
    this.X = innerWidth / r / 2
    this.Y = innerHeight / r / 2
    const spot = (q, right, low) => {
      const b = document.querySelector(q).getBoundingClientRect()
      return b.width
        ? {
            x: (right ? b.right : b.left) / r - this.X,
            y: this.Y - (low ? b.bottom : b.top) / r,
            w: b.width / r,
          }
        : null
    }
    this.rank = spot('#rank') ?? this.rank
    this.dash = spot('.dash', 1, 1) ?? this.dash
    this.big = parseFloat(getComputedStyle(el('rank')).fontSize) / r / 7.76
  }
  frame(dt, live, count = 0, arrow = 0) {
    if (!this.on) return
    const show = (live && this.race) || this.flag || (this.list && this.state === 'results'),
      c = this.canvas,
      gl = this.gl
    if (c.hidden === !!show) c.hidden = !show
    if (!show) return
    if ((this.tick = (this.tick || 0) + 1) % 48 === 1 || this.w !== innerWidth || this.h !== innerHeight) {
      this.w = innerWidth
      this.h = innerHeight
      this.fit()
    }
    dt = min(dt, 0.05)
    this.calm = still.matches
    const m = this.metal
    gl.viewport(0, 0, c.width, c.height)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    m.begin(c.width, c.height, (c.width / innerWidth) * this.px, this.sky, c.width / innerWidth)
    if (live && this.first) this.name(m, dt)
    else if (live) {
      this.age += dt
      this.springs(dt)
      if (this.rank) this.placing(m, dt)
      if (this.dash) this.dial(m, dt)
      if (count > 0) this.lights(m, count)
      this.turning(m, dt, count > 0 ? 0 : arrow)
    } else if (this.flag) this.freeze(m, dt)
    else this.results(m, dt)
    m.end()
  }
  springs(dt) {
    const s = this.swing,
      p = this.race.player,
      n = ceil(dt / 0.0085),
      h = dt / n
    if (this.calm) {
      s.x = s.y = s.lean = 0
      return
    }
    for (let i = 0; i < n; i++)
      for (const [k, v, f, d] of AXES) {
        s[v] += (-s[k] * f - s[v] * d) * h
        s[k] += s[v] * h
      }
    const v = clamp(abs(p.speed) / 38)
    s.lean += (-(p.steer || 0) * 0.35 * v - (p.drift || 0) * 0.35 * v - s.lean) * min(1, dt * 6)
  }
  line(t, x, y, size, tint, anchor = 0, z = 0.9, fill) {
    this.metal.text(t, {
      x,
      y,
      z,
      size,
      tint,
      slant: LEAN,
      anchor,
      ink: size * 0.075,
      depth: size * 0.12,
      fill,
    })
  }
  // A light that runs over the metal now and then
  shine(at) {
    const t = (this.age + at) % 9.3
    return t < 0.9 ? t * 1.5 - 0.2 : -1
  }
  // ---- Where we are: the name and under it the track, small, in the corner. They slide in and out, nothing falls
  name(m, dt) {
    const f = this.first,
      calm = this.calm
    f.t += this.state === 'drive' ? dt : 0
    const tall = this.X / this.Y < 1.3,
      out = calm ? (this.lead < 0.3 ? 1 : 0) : rush(run(0.42 - this.lead, 0.3)),
      u = calm ? 1 : run(f.t - 0.12, 0.34),
      k = 1 - (1 - u) ** 3
    if (u <= 0 || out >= 1) return
    const wide = m.width(f.name, 7.6),
      room = this.X * 2 - 14,
      s = min(1, room / wide),
      x = -this.X + (tall ? 5.8 : 6) - (1 - k) * 16 - out * 60,
      y = -this.Y + (tall ? 26 : 20.4),
      a = k * (1 - out)
    m.push({ x, y, ry: 0.1, alpha: a })
    m.text(f.name, {
      x: 0,
      y: 0,
      z: 1,
      size: 7.6 * s,
      anchor: 0,
      tint: STEEL,
      slant: LEAN,
      depth: 1.5 * s,
      ink: 0.4,
    })
    const w = max(m.width(f.track, 2.9), m.width(f.detail, 1.8)) + 6.4
    m.slab({ x: w / 2 - 1.6, y: -4.7, z: -1, w, h: 6.6, tint: INK, slant: LEAN, bevel: 0.2 })
    m.text(f.track, {
      x: 1.2,
      y: -4.5,
      z: 0.6,
      size: 2.9 * min(1, room / w),
      anchor: 0,
      tint: GOLD,
      slant: LEAN,
      depth: 0.5,
      ink: 0.24,
    })
    this.line(f.detail, 0.8, -7.1, 1.8, DIM)
    m.pop()
  }
  // ---- Place: a drum that rolls
  placing(m, dt) {
    const r = this.race,
      d = this.drum,
      s = this.swing,
      at = this.rank,
      k = this.big * SMALL,
      calm = this.calm
    if (r.place !== this.pos) {
      this.pos = r.place
      this.since = 0
    }
    this.since += dt
    if (this.since > 0.15 && this.settled !== this.pos) {
      const up = this.pos < this.settled
      this.settled = this.pos
      if (r.time >= 1.2 && r.cars.length) {
        this.say('place', up ? 1 : -1)
        this.jolt(up ? 0.12 : -0.12, 0)
      }
    }
    if (calm) {
      d.v = r.place
      d.w = 0
    } else
      for (let i = 0, n = ceil(dt / 0.0085), h = dt / n; i < n; i++) {
        d.w += ((r.place - d.v) * 980 - d.w * 26) * h
        d.v += d.w * h
      }
    const drop = calm ? 0 : this.age < 0.3 ? 1 : ring(this.age - 0.3, 17, 9),
      move = abs(r.place - d.v) + abs(d.w) * 0.02
    this.board = max(move > 0.04 ? 1 : 0, this.board - dt * 3.4)
    m.push({
      x: at.x + s.x * 0.6 + s.lean * 0.4,
      y: at.y + s.y * 0.8 + drop * 14,
      ry: 0.2 + s.lean * 0.03,
      rz: s.lean * 0.008,
      s: k,
    })
    if (r.cars.length) {
      if (this.board > 0 && !calm)
        m.slab({
          x: 8.4,
          y: -5.4,
          z: -6,
          w: 22,
          h: 12.6 * min(1, this.board * 2.2),
          tint: INK,
          slant: LEAN,
          glint: 1.2 - this.board,
          bevel: 0.22,
        })
      const n = floor(d.v + 0.5),
        off = d.v - n
      let wide = 0
      for (let i = n - 1; i <= n + 1; i++) {
        if (i < 1 || i > r.cars.length + 1 || (i !== n && move < 0.03)) continue
        const a = (i - d.v) * -1.05,
          face = max(0, cos(a)) ** 2
        if (i === n) wide = m.width(DIGITS[i], 8.4)
        m.text(DIGITS[i], {
          x: 0,
          y: -5.2 + sin(a) * 9 - 4.2 * cos(a),
          z: (cos(a) - 1) * 9 + 2,
          rx: -a,
          size: 8.4,
          anchor: 0,
          tint: i === n ? GOLD : [face, 0.68 * face, 0.13 * face],
          slant: LEAN,
          depth: 2,
          ink: 0.45,
          glint: i === n ? this.shine(3.1) : -1,
        })
      }
      m.text(SUFFIX[n] ?? 'TH', {
        x: wide + 1.1,
        y: -4.6 + abs(off) * 1.2,
        z: 2,
        size: 3.7,
        sy: max(0.15, 1 - abs(off) * 1.9),
        anchor: 0,
        tint: GOLD,
        slant: LEAN,
        depth: 0.9,
        fill: 1,
      })
    }
    m.pop()
  }
  // ---- Speed, and the one bar below it: full of light up to where it is filled, a notch where it can be used, and past full the red
  // Under a roof the red runs out over the seam and is gold by the time it gets there
  dial(m, dt) {
    const r = this.race,
      p = r.player,
      s = this.swing,
      at = this.dash,
      calm = this.calm,
      k = clamp(at.w / 19.6, 0.8, 1.1) * SMALL,
      L = 26,
      H = 2.5
    if (p.cells < this.had) this.tank = p.boost > 0
    this.had = p.cells
    if (!(p.boost > 0)) this.tank = false // the old rule spends all five at once: what is left of the boost is what is left in the bar
    const have = p.store ?? (this.tank ? p.boost / (p.burnTime || 1.68) : p.cells / 5),
      lit = p.lit ?? p.boost > 0,
      red = p.red || 0,
      zone = p.red !== undefined && (belt(r.course) || r.course.hot?.length) ? 5 : 0
    const was = this.fuel
    this.fuel += (have - was) * min(1, dt * 18)
    this.glow = max(0, min(1, this.glow + (this.fuel - was) * 14) - dt * 2.6)
    this.hot += (red - this.hot) * min(1, dt * 18)
    this.burn += ((p.boost > 0 ? 1 : 0) - this.burn) * min(1, dt * (p.boost > 0 ? 22 : 7))
    const lee = p.lee || 0,
      roof = p.roof > 0 ? 1 : 0
    this.pour = max(0, this.pour + (lee - this.pour) * min(1, dt * (lee > this.pour ? 26 : 8)))
    if (this.pour < 0.02) this.pour = this.head = 0
    else this.head = calm ? 1 : min(1, this.head + dt * 9)
    this.under += (roof - this.under) * min(1, dt * 9)
    const slide = calm ? 0 : this.age < 0.42 ? 1 : ring(this.age - 0.42, 15, 10),
      b = this.burn,
      W = L - zone - (zone ? 0.7 : 0),
      left = -L - 1.1,
      fill = this.fuel * W,
      ready = have >= (p.store === undefined ? 0.999 : 0.12)
    m.push({
      x: at.x + slide * 30 + s.x * 0.7 + s.lean * 0.6 - 2.2,
      y: at.y + s.y,
      ry: -0.2 + s.lean * 0.03,
      rz: s.lean * 0.008,
      s: k,
    })
    if (this.dark(m, p, dt, L)) {
      m.pop()
      return
    }
    if (b > 0.02) m.flash({ x: -10, y: 4.6, z: -4, w: 48, h: 22, tint: [1, 0.3, 0.03], alpha: 0.24 * b })
    m.slab({ x: -L / 2 - 1.1, y: 1.7, z: -1, w: L + 1.7, h: 4, tint: INK, slant: LEAN })
    m.lamp({ x: left + W / 2, y: 1.7, z: 0.2, w: W, h: H, tint: AMBER, lit: 0 })
    const amber = ready ? [1.05, 0.68, 0.12] : [0.62, 0.3, 0.04],
      light = 1 + 0.35 * this.glow + (lit && !calm ? 0.12 * sin(this.age * 41) : 0),
      end = left + fill,
      seam = -0.8 - zone,
      run = zone ? min(1, this.pour * 6) : 0,
      over = max(9, seam - end) * this.head,
      flow = calm ? 0 : (this.age * 13) % 512
    if (run && end < seam) {
      const w = (seam - end + 0.5) * (end < seam - 1.2 ? this.head : 1)
      m.lamp({
        x: seam - w / 2,
        y: 1.7 - H * 0.17,
        z: 0.4,
        w,
        h: H * 0.66,
        tint: amber,
        lit: light * run,
        from: seam - over,
        over,
        red: run,
        flow,
      })
    }
    if (fill > 0.3)
      m.lamp({
        x: left + fill / 2,
        y: 1.7,
        z: 0.5,
        w: fill,
        h: H,
        tint: amber,
        lit: light,
        from: seam - over,
        over,
        red: run,
        flow,
      })
    if (this.glow > 0.03 || lit)
      m.flash({
        x: left + fill,
        y: 1.7,
        z: 1,
        w: 6,
        h: 7,
        tint: [1, 0.8, 0.4],
        alpha: 0.55 * max(this.glow, lit ? 0.6 : 0),
      })
    if (p.store !== undefined)
      m.slab({
        x: left + W * 0.12,
        y: 1.7,
        z: 0.9,
        w: 0.34,
        h: H + 1,
        tint: STEEL,
        slant: LEAN,
        bevel: 0.06,
        depth: 0.2,
        ink: 0.08,
      })
    if (zone) {
      m.lamp({ x: -1.1 - zone / 2, y: 1.7, z: 0.2, w: zone, h: H + 0.5, tint: [1.4, 0.03, 0.004], lit: 0.1 })
      const w = zone * this.hot
      if (w > 0.3) {
        m.lamp({
          x: -1.1 - zone + w / 2,
          y: 1.7,
          z: 0.6,
          w,
          h: H + 0.5,
          tint: [1.5, 0.05, 0.004],
          lit:
            (1 + (calm ? 0 : 0.35 * (1 - this.under) * sin(this.age * (18 + 30 * this.hot)))) *
            (1 - 0.5 * this.under * (1 - run)),
        })
        m.flash({
          x: -1.1 - zone / 2,
          y: 1.7,
          z: 1,
          w: zone * 4,
          h: 14,
          tint: [1, 0.06, 0.01],
          alpha: 0.5 * this.hot * (1 - 0.6 * this.under),
        })
      }
    }
    m.text(NUMBERS[round(abs(p.speed) * 3.6 * (r.pace || 1))] ?? '460', {
      x: -8.6,
      y: 5,
      z: b * 2,
      size: 6.8,
      anchor: 1,
      tint: STEEL,
      slant: LEAN + 0.07 * b,
      depth: 1.4,
      glint: this.shine(0),
      ink: 0.38,
      heat: 0.14 * b,
      fill: 0.08,
    })
    this.line('KM/H', -7.4, 5.2, 2.1, DIM)
    this.sign(m, r.wave, dt, L)
    m.pop()
  }
  // A wave is on its way: one small sign beside the bar. The light in it runs full until the front is here, then it burns as long as it lasts
  sign(m, w, dt, L) {
    const o = this.omen,
      on = w && (w.in > -0.2 || w.k > 0.05)
    o.v = clamp(o.v + (on ? dt * 7 : -dt * 5))
    if (w) ((o.at = w.in > 0 ? 1 - clamp(w.in / 4) : 1), (o.k = w.k))
    if (!o.v) return
    o.t += dt
    const near = o.at >= 1,
      beat = this.calm
        ? 1
        : near
          ? 0.75 + 0.25 * sin(o.t * 24)
          : 0.55 + 0.45 * max(0, 1 - ((o.t * (1.6 + 2.4 * o.at)) % 1) * 1.7),
      x = -L - 9.4 + (this.calm ? 0 : (1 - o.v) ** 2 * 26),
      h = 6.4
    m.slab({
      x,
      y: 2.9,
      z: -0.6,
      w: 7.6,
      h,
      tint: near ? [0.2, 0.02, 0.008] : INK,
      slant: LEAN,
      bevel: 0.2,
      alpha: o.v,
    })
    if (o.at > 0.02)
      m.lamp({
        x: x - (7 - 7 * o.at) / 2,
        y: -0.35,
        z: 0.4,
        w: 7 * o.at,
        h: 1.1,
        tint: [1.5, 0.1, 0.004],
        lit: 1,
        alpha: o.v,
      })
    if (near) m.flash({ x, y: 2.9, z: 1, w: 20, h: 18, tint: [1, 0.1, 0.01], alpha: 0.5 * beat * o.v })
    m.text('\u2622', {
      x,
      y: 0.9,
      z: 1,
      size: 4,
      tint: near ? [1.5, 0.28, 0.04] : [1.35, 0.92, 0.18],
      fill: 1,
      depth: 0.4,
      alpha: o.v * (0.72 + 0.28 * beat),
    })
  }
  // Shorted out: the instruments are dead, then they start again like an old machine. Small, where the speed was
  dark(m, p, dt, L) {
    const o = this.short,
      left = p.fried || 0
    if (left > o.left + 0.02) ((o.all = left), (o.t = 0))
    o.left = left
    if (!left) return false
    o.t += dt
    const u = 1 - left / (o.all || 1),
      w = L - 2,
      flick = !this.calm && o.t < 0.16 && floor(o.t * 60) % 4 < 2
    if (flick) m.flash({ x: -L / 2, y: 3, z: 2, w: 50, h: 26, tint: [0.7, 0.85, 1], alpha: 0.7 })
    m.slab({
      x: -L / 2 - 1.1,
      y: 3.6,
      z: -1,
      w: L + 1.7,
      h: 8,
      tint: [0.045, 0.022, 0.01],
      slant: LEAN,
      bevel: 0.2,
    })
    if (o.t < 0.22) return true
    const n = floor(clamp((u - 0.15) / 0.75) * 12)
    for (let i = 0; i < 12; i++)
      m.lamp({
        x: -L - 0.1 + w / 24 + (i * w) / 12,
        y: 3.4,
        z: 0.3,
        w: w / 12 - 0.45,
        h: 2.2,
        tint: [1.05, 0.5, 0.06],
        lit: i < n ? 1 : 0.06,
      })
    return true
  }
  // ---- 3, 2, 1: small, above the road. Each falls onto the glass and knocks the one before off it. It lands in the picture in which the light changes
  lights(m, count) {
    if (!this.three && count <= 2.92) {
      this.three = true
      this.jolt(0, 0.9)
      this.say('count', 3)
    }
    const armed = this.race.armed,
      calm = this.calm
    for (let n = 1; n < 4; n++) {
      const land = n === 3 ? 2.92 : n,
        t = land - count
      if (t < -FALL || t > land - n + 1.13) continue
      if (t >= 0)
        m.flash({
          x: 0,
          y: HIGH * this.Y + 5,
          w: 46,
          h: 26,
          tint: armed ? [0.12, 0.5, 1] : [1, 0.42, 0.08],
          alpha: calm ? 0.12 : 0.08 + 0.16 * exp(-8 * t),
        })
      if (calm) {
        if (t >= 0 && count > n - 1) {
          NUM.x = NUM.rz = 0
          NUM.y = HIGH * this.Y
          NUM.z = 3
          NUM.rx = -0.12
          NUM.ry = -0.2
          NUM.alpha = 1
          NUM.depth = 2.4
          NUM.glint = -1
          NUM.tint = armed ? ICE : GOLD
          m.text(DIGITS[n], NUM)
        }
        continue
      }
      for (let i = t < 0.05 ? 3 : 0; i >= 0; i--)
        this.number(m, n, t - i * 0.011, count, i ? 0.2 - 0.045 * i : 1, i, armed)
    }
  }
  number(m, n, t, count, alpha, ghost, armed) {
    if (t < -FALL) return
    const side = n === 2 ? -1 : 1,
      o = NUM,
      u = t < 0 ? -t / FALL : 0
    let z = 4 + 50 * u,
      y = HIGH * this.Y + 5 * u,
      rx = -0.12 - 0.8 * u,
      rz = side * 0.55 * u,
      a = 1 - 0.35 * u
    if (t >= 0) {
      z += -4 * knock(t, 36, 14) + 0.8 * t
      rz += side * 0.06 * knock(t, 27, 9)
      const out = (n - 1 - count) / 0.13
      if (out > 1) return
      if (out > 0) {
        z -= out * 170
        y -= out * 9
        rx += out * 1.5
        rz -= side * out * 0.6
        a *= 1 - out
      }
    }
    o.x = side * 9 * u
    o.y = y
    o.z = z
    o.rx = rx
    o.ry = -0.22 * side
    o.rz = rz
    o.tint = armed ? ICE : GOLD
    o.alpha = a * alpha
    o.depth = ghost ? 0.01 : 2.6
    o.glint = ghost || t < 0 ? -1 : t * 1.5 - 0.25
    m.text(DIGITS[n], o)
  }
  // ---- An arrow instead of words: turn round, this way, or the road goes right here. It swings about its own axis, a plate behind it
  turning(m, dt, arrow) {
    const w = this.way
    w.v = clamp(w.v + (arrow ? dt * 7 : -dt * 6))
    if (arrow) {
      if (w.to !== arrow && w.v < 0.2) w.t = 0
      w.to = arrow
    }
    if (!w.v) return
    w.t += dt
    const calm = this.calm,
      k = 1 - (1 - w.v) ** 2,
      y = this.Y * 0.36,
      back = w.to !== 2,
      side = w.to < 0 ? -1 : 1,
      sway = calm ? 0 : sin(w.t * 5.2)
    m.push({
      x: calm ? 0 : back ? 0 : sway * 1.2,
      y,
      z: 2,
      ry: back ? 0.42 * sway : 0.12 * sway,
      s: calm ? 1 : 0.7 + 0.3 * k,
      alpha: k,
    })
    m.flash({ x: 0, y: 0, z: -3, w: 44, h: 34, tint: [1, 0.3, 0.03], alpha: 0.22 + 0.1 * sway })
    m.slab({ x: 0, y: 0, z: -1, w: 15, h: 14.4, tint: RED, slant: 0, bevel: 0.3 })
    m.slab({ x: 0, y: 0, z: -0.4, w: 13.4, h: 12.8, tint: INK, slant: 0, bevel: 0.2 })
    m.text(back ? (side < 0 ? '\u21b6' : '\u21b7') : '\u21b1', {
      x: 0,
      y: -4.6,
      z: 1,
      size: 9.2,
      tint: GOLD,
      depth: 1.5,
      ink: 0.4,
      fill: 0.35,
    })
    m.pop()
  }
  // ---- The flag: the picture stops and loses its colour, the number does not
  freeze(m, dt) {
    const f = this.flag,
      calm = this.calm,
      T = 0.34,
      tall = this.X / this.Y < 1.3
    f.t += dt
    const t = f.t - T
    if (f.free && t > f.end + 0.2) {
      this.release()
      return
    }
    if (t >= 0 && !f.froze) {
      f.froze = this.held = true
      el('display').classList.add('flag')
      this.say('freeze', 1)
    }
    if (f.froze && !f.free && (t > 1.32 || f.shot.over || f.shot.done)) {
      f.free = true
      f.end = t
      this.held = false
      el('display').classList.remove('flag')
      f.shot.age = max(f.shot.age, 1.2)
    }
    if (t < 0) return
    if (!calm && t < 0.1)
      m.flash({
        x: 0,
        y: 0,
        z: 20,
        w: this.X * 5,
        h: this.Y * 6,
        tint: [1, 1, 1],
        alpha: 0.6 * (1 - t / 0.1),
      })
    const out = f.free && !calm ? rush(run(t - f.end, 0.17)) : 0,
      X = tall ? this.X * 0.3 : this.X * 0.6,
      a = calm ? 0 : ring(t - 0.05, 19, 12),
      b = calm ? 0 : ring(t - 0.09, 16, 11),
      h = this.Y * 2.7
    // Two plates shut like a blade
    m.slab({
      x: X + 3 + (a > 0 ? a * 90 : a * 22) + out * 120,
      y: 0,
      z: -7,
      w: 58,
      h,
      tint: RUST,
      slant: 0.34,
      ry: -0.14,
      glint: t * 1.1,
      bevel: 0.34,
    })
    m.slab({
      x: X + 9 + (b > 0 ? b * 90 : b * 16) + out * 130,
      y: 0,
      z: -6,
      w: 58,
      h,
      tint: INK,
      slant: 0.34,
      ry: -0.14,
      glint: t * 1.1 - 0.3,
      bevel: 0.28,
    })
    const u = t - 0.2
    if (u < -0.06 || out >= 1) return
    if (u >= 0 && !f.hit) {
      f.hit = true
      this.say('slam', 0.9)
    }
    const v = u - 0.16,
      q = calm ? 1 : run(v - 0.04, 0.42),
      time = format(f.time * (1 - (1 - q) ** 3)).replace(/^0/, ''),
      count = v >= 0 && q < 1 && (f.beep += dt) > 0.045
    if (count) {
      f.beep = 0
      this.say('tick', q)
    }
    const tint = f.trial || f.place < 4 ? GOLD : STEEL,
      fall = calm || u >= 0 ? 0 : -u / 0.06,
      n = DIGITS[f.place],
      size = f.trial ? 7.4 : 30
    const wn = m.width(f.trial ? '0:00.000' : n, size),
      all = f.trial ? wn : wn + 1.4 + m.width(SUFFIX[f.place] ?? 'TH', 9),
      room = tall ? this.X * 1.3 : (this.X - X) * 2 - 4,
      fit = min(1, room / all / 1.36)
    m.push({
      x: X - (tall ? 0 : 0.6) + out * 140,
      y: 4,
      z: calm ? 0 : 58 * fall - 10 * knock(u, 33, 12) + (u > 0 ? u * 1.4 : 0),
      ry: -0.3,
      rx: -0.5 * fall,
      alpha: 1 - 0.4 * fall,
      s: fit,
    })
    if (u >= 0 && !calm)
      m.flash({ x: -6, y: 4, z: 2, w: 90, h: 60, tint: [1, 0.7, 0.3], alpha: 0.5 * exp(-9 * u) })
    if (f.trial)
      m.text(time, {
        x: -all / 2,
        y: -2,
        z: 8,
        size,
        anchor: 0,
        tint,
        slant: LEAN,
        depth: 2.4,
        ink: 0.5,
        glint: u * 1.2 - 0.2,
      })
    else {
      m.text(n, {
        x: -all / 2,
        y: -12,
        z: 10,
        size,
        anchor: 0,
        tint,
        slant: LEAN,
        depth: 7,
        glint: u * 1.1 - 0.25,
        ink: 1.1,
      })
      m.text(SUFFIX[f.place] ?? 'TH', {
        x: -all / 2 + wn + 1.4,
        y: 8,
        z: 7 + (calm ? 0 : 20 * max(0, 1 - u / 0.09)),
        size: 9,
        anchor: 0,
        tint,
        slant: LEAN,
        depth: 3,
        glint: u * 1.1 - 0.5,
        ink: 0.6,
        alpha: calm ? 1 : run(u - 0.03, 0.05),
      })
    }
    m.pop()
    if (v < 0 || f.trial) return
    const c = calm ? 0 : ring(v, 23, 13)
    m.push({ x: X - 0.6 + c * 46 + out * 150, y: -17, z: 2, ry: -0.3 })
    m.slab({ x: 0, y: 0, w: 43, h: 8, tint: RUST, slant: LEAN, glint: q >= 1 ? (v - 0.46) * 2.4 : -1 })
    m.text(time, { x: 0, y: -2.4, z: 2, size: 5.2, tint: STEEL, slant: LEAN })
    m.pop()
  }
  // ---- Results: rows shoot in, the clock counts, points are paid out and the table turns
  results(m, dt) {
    const l = this.list,
      calm = this.calm
    l.t += dt
    const t = l.t,
      rows = l.rows,
      n = rows.length,
      k = min(1, this.Y / 33.5, this.X / 60) * 0.93,
      W = 60,
      step = 0.05,
      top = min(29, this.Y / k - 6),
      lean = 0.8
    m.push({ x: -this.X + (W / 2 + 11) * k, y: 0, ry: 0.17, s: k })
    const a = calm ? 0 : ring(t - 0.03, 20, 11),
      big = min(4.4, (4.4 * 52) / m.width(l.title, 4.4)) * (l.sub ? 0.82 : 1)
    m.slab({
      x: -a * 80,
      y: top,
      w: W + 3,
      h: 7.6,
      tint: RUST,
      slant: LEAN,
      glint: t * 1.2 - 0.2,
      bevel: 0.22,
    })
    m.text(l.title, {
      x: -W / 2 + 2.5 - a * 92,
      y: top - (l.sub ? 0.5 : 2.1),
      z: 1.4,
      size: big,
      anchor: 0,
      tint: STEEL,
      slant: LEAN,
      glint: t * 1.2 - 0.35,
    })
    if (l.sub) this.line(l.sub, -W / 2 + 2 - a * 92, top - 3.25, 1.7, GOLD)
    const pay = 0.42 + n * step,
      turn = pay + 0.62,
      moved = l.points && (calm || t >= turn)
    for (let i = n - 1; i >= 0; i--) {
      const r = rows[i],
        u = t - 0.12 - i * step
      if (u < 0 && !calm) continue
      const x = calm ? 0 : u < 0.05 ? (1 - u / 0.05) * 70 : -5 * knock(u - 0.05, 31, 14),
        from = l.points ? r.was : i,
        v = t - turn - 0.035 * i,
        go = calm ? 1 : clamp(v / 0.13),
        slot = moved
          ? from + (i - from) * (go * go * (3 - 2 * go) + (calm ? 0 : knock(v - 0.13, 28, 13) * 0.1))
          : from,
        y = top - 7.7 - slot * 5.5,
        X = x - slot * lean
      this.row(m, r, X, y, moved && go > 0.5 ? i : from, calm || !l.points ? 1 : clamp((t - pay) / 0.5), u)
      if (u < 0.09 && !calm)
        for (let j = 1; j < 4; j++)
          m.slab({
            x: X + j * 7,
            y,
            w: W - 2,
            h: 4.6,
            tint: r.you ? YOURS : INK,
            slant: LEAN,
            alpha: 0.24 * (1 - j / 4),
            depth: 0.01,
          })
    }
    if (l.points && !calm && t > pay && t < pay + 0.5 && (l.beep += dt) > 0.05) {
      l.beep = 0
      this.say('tick', (t - pay) / 0.5)
    }
    if (moved && !l.turned) {
      l.turned = true
      if (rows.some((r, i) => r.was !== i)) this.say('slam', 0.6)
    }
    // The time, and what it is worth
    const y = top - 7.7 - n * 5.5 - 1.6,
      v = t - 0.2 - n * step
    if (v > 0 || calm) {
      const c = calm ? 0 : ring(v, 22, 12),
        q = calm ? 1 : run(v - 0.05, 0.55)
      if (q < 1 && !l.points && (l.beep += dt) > 0.05) {
        l.beep = 0
        this.say('tick', q)
      }
      m.push({ x: -n * lean - c * 80, y })
      m.slab({ x: 0, y: 0, w: W - 2, h: 6.6, tint: INK, slant: LEAN })
      this.line(l.head || 'TIME', -W / 2 + 2.6, -1.4, 2.6, DIM)
      m.text(format(l.time * (1 - (1 - q) ** 3)).replace(/^0/, ''), {
        x: W / 2 - 3,
        y: -2.3,
        z: 2,
        size: 4.8,
        anchor: 1,
        tint: STEEL,
        slant: LEAN,
        depth: 1.3,
        glint: q >= 1 ? (v - 0.6) * 1.8 : -1,
      })
      m.pop()
      const st = v - 0.66
      if (l.caption && (st > 0 || calm)) {
        if (!l.stamped) {
          l.stamped = true
          if (l.best) this.say('stamp', 1)
        }
        const z = calm ? 0 : st < 0.05 ? (1 - st / 0.05) * 50 : -5 * knock(st - 0.05, 36, 15),
          w = m.width(l.caption, 2.1)
        m.push({
          x: -n * lean + W / 2 - w / 2 - 6,
          y: y - 5.4,
          z: 3 + z,
          rz: l.best ? 0.045 : 0,
          alpha: calm ? 1 : run(st, 0.05),
        })
        m.slab({ x: 0, y: 0, w: w + 6, h: 4, tint: l.best ? RED : GREY, slant: LEAN, glint: st * 2 - 0.2 })
        this.line(l.caption, 0, -1, 2.1, l.best ? YOU : WHITE, 0.5)
        m.pop()
      }
    }
    m.pop()
  }
  row(m, r, x, y, rank, paid, u) {
    const W = 58,
      you = r.you,
      hue = you ? YOU : WHITE
    m.slab({ x, y, w: W, h: 4.8, tint: you ? YOURS : INK, slant: LEAN, glint: you ? u * 1.3 - 0.3 : -1 })
    m.slab({ x: x - W / 2 + 2.6, y, z: 0.4, w: 5.6, h: 4.8, tint: r.colour, slant: LEAN })
    this.line(DIGITS[rank + 1], x - W / 2 + 2.6, y - 1.6, 3.1, WHITE, 0.5, 1.2, 0.1)
    this.line(r.name, x - W / 2 + 8, y - 1.35, 2.7, hue)
    if (r.to === undefined) return this.line(r.text, x + W / 2 - 2.6, y - 1.35, 2.7, you ? hue : DIM, 1)
    this.line(NUMBERS[round(r.from + (r.to - r.from) * paid)], x + W / 2 - 7, y - 1.35, 2.7, hue, 1)
    this.line('PTS', x + W / 2 - 6, y - 1.2, 1.7, DIM)
    if (r.to > r.from && paid < 1) this.line('+' + (r.to - r.from), x + W / 2 - 15, y - 1.3, 2.5, MINT, 1)
  }
}
