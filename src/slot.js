// The power-up in the race: the slot with its porthole, the plate that warns of what comes from behind, and the words for moves and power-ups
import { angle } from './course.js'
import { draw, ready, warm, shut, LOOPS } from './bench.js'
import { KIT, RULES } from './kit.js'
import { clamp } from './mesh.js'
const el = (id) => document.getElementById(id)
const PITCH = 1.55,
  HOLE = 0.72 // distance of two pictures on the reel; half the picture of one
// ---- The art, drawn once. Each power-up is a strip of frames that loops, so that the race itself only copies small pictures.
const FRAMES = [0, 24, 26, 26, 30, 28, 18, 16],
  BLEND = new Set([2, 5]) // what has no loop of its own fades from its end into its start
let art = null
const sheet = (w, h) => {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}
function prepare(face, lens, touch) {
  if (art?.face === face && art.lens === lens) return art
  const zoom = face / 2.06,
    cell = Math.ceil(2 * HOLE * zoom),
    high = Math.round(face * 1.2),
    todo = [],
    pics = {}
  const layer = (name, view) => {
    const c = (pics[name] = sheet(face, high))
    todo.push(['slot', () => draw(c, 'slot', { ...view, zoom, mid: [0, -0.2], time: 0 })])
  }
  layer('plate', { layer: 0, hot: 0 })
  layer('glass', { layer: 1, hot: 0 })
  layer('cool', { layer: 2, hot: 0 })
  layer('hot', { layer: 2, hot: 1 })
  layer('flash', { layer: 3, hot: 0 })
  for (const k of [1, 4, 7])
    for (const heat of [0, 1]) {
      const c = (pics['alarm' + k + heat] = sheet(lens, lens))
      todo.push([
        'item',
        () =>
          draw(c, 'item', {
            kind: k,
            plate: 1,
            heat: heat * 1.15,
            time: 0.3,
            zoom: lens / 2.1,
            mid: [0, 0.06],
          }),
      ])
    }
  const strips = []
  for (let k = 1; k < 8; k++) strips[k] = { c: sheet(cell * FRAMES[k], cell), done: 0 }
  // First one picture of each, for the reel, then the rest of the loops
  const frame = (k, i) =>
    todo.push([
      'item',
      () => {
        const n = FRAMES[k],
          T = LOOPS[k],
          g = strips[k].c.getContext('2d'),
          at = { g, x: i * cell, y: 0, w: cell, h: cell },
          view = { kind: k, plate: 0, heat: 0, zoom, mid: [0, 0], time: T + (i / n) * T }
        let ok = draw(null, 'item', view, at)
        const tail = (i / n - 0.75) * 4
        if (ok && tail > 0 && BLEND.has(k))
          ok = draw(null, 'item', { ...view, time: (i / n) * T }, { ...at, alpha: tail })
        if (ok && strips[k].done === i) strips[k].done = i + 1
        return ok
      },
    ])
  for (let k = 1; k < 8; k++) frame(k, 0)
  for (let k = 1; k < 8; k++) for (let i = 1; i < FRAMES[k]; i++) frame(k, i)
  warm('slot', 'item')
  return (art = { face, lens, zoom, cell, high, todo, pics, strips, touch })
}
// A little of it per frame, while the lights are still red
function work() {
  if (!art?.todo.length || !ready(art.todo[0][0])) return
  const t = performance.now()
  do art.todo.shift()[1]()
  while (art.todo.length && performance.now() - t < 0.5 && art.todo[0][0] === 'slot')
  if (!art.todo.length && art.touch) shut()
}
// What the HUD says when an event brings no words of its own. The second entry is the colour: '' praise, 'bad' a hit
const MOVES = {
  snap: ['Snap'],
  link: ['Link'],
  slipshot: ['Slipshot'],
  roll: ['Barrel roll'],
  spin: ['Full spin'],
  clean: ['Clean landing'],
  heavy: ['Heavy landing', 'bad'],
}
const NEWS = {
  parry: 'Sent back',
  ride: 'Riding the vent',
  castoff: 'Cast off',
  cut: 'Cable cut',
  sling: 'Slung out',
  dodge: 'Dodged',
}
const LASTS = { field: 5, burn: 1.7 }
const BLANK = []
// The words for an event and their colour, or nothing. kart: undefined for the player, else 1 to 5
export function words(race, name, label, kart) {
  if (!kart) {
    if (MOVES[name]) return [label || MOVES[name][0], MOVES[name][1] || 'move']
    if (name === 'struck') return [label ? 'Hit by ' + label : 'Hit', 'bad']
    if (name === 'block') return ['Field held', 'move']
    return NEWS[name] ? [NEWS[name], 'move'] : BLANK
  }
  if (race.kit?.by !== 0) return BLANK
  const them = race.cars[kart - 1]?.name
  return name === 'struck'
    ? [label + ' hit ' + them, 'move']
    : name === 'block'
      ? [them + ' blocked it', 'bad']
      : name === 'parry'
        ? ['Coming back', 'bad']
        : BLANK
}
// Where a slug from behind crosses the player: its way step by step along the bending road, with its bounces, and he may be on his way too.
// Metres between the two then, 0 when they meet. Measured on 1739 slugs (lab/next/whole/slug.mjs): with this look in the last .6 s the badge
// warns of 328 that pass by instead of 848, and one hit in 255 comes without a proper warning
export function crossing(l, r) {
  const c = r.course,
    p = r.player,
    L = c.len,
    h = 0.05,
    A = r.cpu.A,
    node = (s) => Math.floor((((s % L) + L) % L) / c.size) % c.count,
    rules = RULES.slug,
    v = Math.max(0, p.speed)
  let t = 0,
    s = l.s,
    x = l.side,
    a = l.a,
    n = l.phase,
    P = p.s - L * Math.round((p.s - l.s) / L)
  for (let i = 0; i < 30 && s < P; i++) {
    const w = A[node(s)],
      off = angle(a - w)
    x += l.q * Math.sin(off) * h
    s += l.q * Math.cos(off) * h
    P += v * h
    t += h
    const q = x < 0 ? -1 : 1,
      over = Math.abs(x) - c.road.limit(s, q) + 0.3
    if (over > 0 && off * q > 0) {
      if (++n > rules.bounce) return 99
      a = w - off * rules.keep
      x -= q * over * (1 + rules.keep)
    }
  }
  const go = v * Math.sin(angle(p.travel - A[node(p.s)])) * Math.min(t, 0.9),
    lo = Math.min(p.side, p.side + go),
    hi = Math.max(p.side, p.side + go)
  return x < lo ? lo - x : x > hi ? x - hi : 0
}
export class Slot {
  constructor(race, touch) {
    this.race = race
    this.on = !!race.kit
    this.root = el('slot')
    this.root.hidden = !this.on
    this.alarm = el('alarm')
    this.alarm.hidden = true
    this.root.classList.toggle('touch', touch)
    this.root.classList.remove('ready', 'spin')
    this.face = el('slotFace')
    this.name = el('slotName')
    this.cap = el('slotKey')
    this.lens = el('alarmFace')
    this.secs = el('alarmTime')
    this.name.textContent = this.secs.textContent = ''
    this.cap.hidden = true
    this.item = this.wait = this.flash = this.tick = 0
    this.wait0 = 1
    this.drawn = this.warned = this.words = this.shown = this.capped = ''
    this.full = {}
    this.time = performance.now() / 1000
    this.beat = this.heat = 0
    this.touch = touch
    if (this.on) this.fit()
  }
  // Sharp at any size, but never finer than the eye can use at speed
  fit() {
    const s = Math.min(this.touch ? 1.5 : 2, window.devicePixelRatio || 1),
      style = getComputedStyle(this.root),
      wide = parseFloat(style.width)
    const face = Math.round((wide || 0) * s),
      lens = Math.round((parseFloat(getComputedStyle(this.alarm).width) || 0) * s)
    if (!face || !lens || (this.face.width === face && this.lens.width === lens && art?.face === face)) return
    this.face.width = face
    this.face.height = Math.round(face * 1.2)
    this.lens.width = this.lens.height = lens
    prepare(face, lens, this.touch)
    this.drawn = this.warned = ''
  }
  // The slot from its layers. reel: how far it still has to turn, in pictures
  paint(kind, frame, reel, ring, hot) {
    const g = this.face.getContext('2d'),
      { pics, strips, zoom, cell, face, high } = art,
      x = face / 2,
      y = high / 2 - 0.2 * zoom
    g.clearRect(0, 0, face, high)
    g.drawImage(pics.plate, 0, 0)
    if (kind) {
      g.save()
      g.beginPath()
      g.arc(x, y, 0.7 * zoom, 0, 7)
      g.clip()
      const put = (k, i, dy, a, stretch = 1) => {
        g.globalAlpha = a
        const h = cell * stretch
        g.drawImage(strips[k].c, i * cell, 0, cell, cell, x - cell / 2, y - h / 2 - dy * zoom, cell, h)
      }
      if (!reel) put(kind, frame, 0, 1)
      else {
        const near = Math.floor(reel + 0.5),
          fast = Math.min(1, reel / 5)
        for (let j = near - 1; j <= near + 1; j++) {
          const k = 1 + ((((kind - 1 + j) % 7) + 7) % 7),
            dy = (j - reel) * PITCH
          put(k, 0, dy, 1 - 0.45 * fast, 1 + 0.35 * fast)
          if (fast > 0.15) {
            put(k, 0, dy + 0.16 * fast, 0.3 * fast, 1.3)
            put(k, 0, dy - 0.16 * fast, 0.3 * fast, 1.3)
          }
        }
      }
      g.restore()
    }
    g.drawImage(pics.glass, 0, 0)
    g.globalCompositeOperation = 'lighter'
    if (ring > 0) {
      g.save()
      g.beginPath()
      g.moveTo(x, y)
      g.arc(x, y, 1.1 * zoom, -Math.PI / 2, -Math.PI / 2 + ring * 2 * Math.PI)
      g.closePath()
      g.clip()
      g.drawImage(hot ? pics.hot : pics.cool, 0, 0)
      g.restore()
    }
    if (this.flash > 0) {
      g.globalAlpha = this.flash ** 1.5
      g.drawImage(pics.flash, 0, 0)
      g.globalAlpha = 1
    }
    g.globalCompositeOperation = 'source-over'
  }
  update(hint) {
    if (!this.on) return
    const now = performance.now() / 1000,
      dt = clamp(now - this.time, 0, 0.1),
      p = this.race.player
    this.time = now
    if ((this.tick++ & 63) === 0) this.fit()
    work()
    const item = p.item || 0,
      wait = item ? p.itemWait || 0 : 0
    if (wait > this.wait + 0.01) this.wait0 = wait
    if (item && this.wait > 0 && !wait) this.flash = 1 // the reel has stopped: ready
    this.item = item
    this.wait = wait
    this.flash = item ? Math.max(0, this.flash - dt * 2.4) : 0 // nothing left to announce once it is fired
    // What is running shows on the ring, and in the porthole as long as nothing new is there
    let ring = 0,
      active = 0
    for (const k in LASTS) {
      const left = p[k] || 0
      this.full[k] = left > 0 ? Math.max(this.full[k] || LASTS[k], left) : 0
      if (left > 0 && !active) {
        ring = left / this.full[k]
        active = k === 'field' ? 3 : 6
      }
    }
    const cable = p.tow >= 0 ? this.race.kit.live[p.tow] : null
    if (cable?.on && cable.owner === 0) {
      ring = clamp(1 - cable.age / (cable.life || 2.5), 0.01, 1)
      active = 4
    }
    const kind = item || active
    const armed = !!item && !wait
    if (this.was !== armed + 2 * (wait > 0)) {
      this.was = armed + 2 * (wait > 0)
      this.root.classList.toggle('ready', armed)
      this.root.classList.toggle('spin', wait > 0)
    }
    const words = wait > 0 || !kind ? '' : active === 4 && !item ? 'Cast off' : KIT[kind - 1].name
    if (words !== this.words) this.name.textContent = this.words = words
    const cap = armed || active === 4 ? hint : ''
    if (cap !== this.capped) {
      this.capped = cap
      this.cap.innerHTML = cap
      this.cap.hidden = !cap
    }
    // Painted only when something in it has changed: a frame of the loop, a lamp of the ring, the reel, the flash
    const strip = kind && art?.strips[kind],
      frame =
        strip && strip.done === FRAMES[kind]
          ? Math.floor(((now % LOOPS[kind]) / LOOPS[kind]) * FRAMES[kind])
          : 0
    const lamps = Math.ceil(ring * 36),
      reel = wait > 0 ? 14 * (wait / this.wait0) ** 2 : 0
    const drawn = art && art.todo[0]?.[0] !== 'slot',
      look = wait > 0 || this.flash ? '' : kind + '/' + frame + '/' + lamps + '/' + (strip?.done > 0)
    if (drawn && (!look || look !== this.drawn)) {
      this.paint(kind, frame, reel, lamps / 36, active === 6)
      this.drawn = look || 'moving'
    }
    this.watch(now, dt)
  }
  // The nearest trouble: a slug closing in from behind, a storm ring on us, a cable at our back
  watch(now, dt) {
    const r = this.race,
      p = r.player,
      len = r.course.len,
      gone = clamp(r.time - (this.clock ?? r.time), 0, 0.1) // race time, not the clock on the wall
    this.clock = r.time
    let best = 9,
      kind = 0,
      side = 0,
      sure = false,
      words = ''
    for (const l of r.kit.live) {
      if (!l.on) continue
      if (l.type === 1) {
        const d = p.s - l.s - len * Math.round((p.s - l.s) / len),
          close = (l.q || 0) - Math.max(0, p.speed),
          t = d / close
        if (l.age < 0.1) l.far = 0
        l.far = t < 0.6 && d >= 1 && crossing(l, r) > 4 ? (l.far || 0) + gone : 0
        l.miss = d < 1 || l.far > 0.15 // it will pass by: no badge, and no sound either
        if (l.miss || close < 3 || t > 3.2 || t > best) continue
        best = t
        kind = 1
        sure = l.target === 0
        words = ''
        side = l.side - p.side // across the road: far behind in a bend a slug lies on the inside whatever lane it is in
      } else if (l.type === 7 && l.target === 0 && l.phase < 2 && best > 0.9) {
        best = 0.9
        kind = 7
        side = 0
        sure = l.phase === 1
        words = sure ? 'Get out' : 'Storm'
      } else if (l.type === 4 && l.target === 0 && best > 1.6) {
        best = 1.6
        kind = 4
        side = 0
        sure = false
        words = 'Drift to cut'
      }
    }
    if (this.alarm.hidden === !!kind) this.alarm.hidden = !kind
    this.threat = kind
    if (!kind) {
      this.at = undefined
      return
    }
    const x = clamp(side / 6, -1, 1)
    this.at = this.at === undefined ? x : this.at + (x - this.at) * Math.min(1, dt * 14)
    this.alarm.style.setProperty('--at', this.at.toFixed(3))
    if (this.sure !== sure) {
      this.sure = sure
      this.alarm.classList.toggle('sure', sure)
    }
    const text = words || best.toFixed(1)
    if (text !== this.shown) {
      this.shown = text
      this.secs.textContent = text
      this.alarm.classList.toggle('word', !!words)
    }
    this.beat = (this.beat + dt * (kind === 1 ? 1.5 + 3 / Math.max(0.35, best) : sure ? 6 : 2.5)) % 1
    const heat =
        Math.round(((sure ? 0.5 : 0.22) + (sure ? 0.5 : 0.4) * Math.max(0, 1 - this.beat * 1.6)) * 24) / 24,
      look = kind + '/' + heat
    if (look === this.warned || !art) return
    this.warned = look
    this.alarm.style.setProperty('--heat', heat.toFixed(2))
    const g = this.lens.getContext('2d')
    g.clearRect(0, 0, art.lens, art.lens)
    g.drawImage(art.pics['alarm' + kind + 0], 0, 0)
    g.globalAlpha = heat
    g.drawImage(art.pics['alarm' + kind + 1], 0, 0)
    g.globalAlpha = 1
  }
}
