import { teams } from './kart.js'
import { KARTS, player, kartOf } from './karts.js'
import { moons } from './course.js'
import { clamp } from './mesh.js'
import { chart, R } from './juniper.js'
import { Slot } from './slot.js'
const paths = {
  flag: 'M4 22V3M4 4c5-5 11 5 17 0v11c-6 5-12-5-17 0M10 3v11m5-9v11M4 9c5-5 11 5 17 0',
  cup: 'M7 3h10v7a5 5 0 1 1-10 0ZM7 5H3c0 5 1 7 5 7m9-7h4c0 5-1 7-5 7m-4 3v5m-5 1h10',
  clock: 'M20 14a8 8 0 1 1-16 0 8 8 0 0 1 16 0M9 2h6m-3 0v4m0 8 3-4m2-2 3-3m-1-1 2 2',
  sound: 'M3 9h4l5-4v14l-5-4H3Zm13-1q4 4 0 8m3-11q7 7 0 14',
  mute: 'M3 9h4l5-4v14l-5-4H3Zm13 0 6 6m0-6-6 6',
  screen: 'M3 9V4h6m6 0h6v5m0 6v5h-6m-6 0H3v-5',
  pad: 'M5 7C1 9 1 19 3 20s5-4 6-4h6c1 0 4 5 6 4s2-11-2-13Q16 6 12 7T5 7ZM6 12h4m-2-2v4m7-2h.1m2-2h.1',
  restart: 'M4 8V2m0 6h6M4 8a9 9 0 1 1 0 9',
  play: 'M6 3v18l14-9Z',
  pause: 'M8 4v16m8-16v16',
  back: 'M20 12H4m7-7-7 7 7 7',
  left: 'M15 5l-7 7 7 7',
  right: 'M9 5l7 7-7 7',
  up: 'M5 15l7-7 7 7',
  down: 'M5 9l7 7 7-7',
  home: 'M3 11l9-8 9 8v10h-7v-7h-4v7H3Z',
  map: 'M3 5l6-2 6 3 6-2v15l-6 2-6-3-6 2zm6-2v15m6-12v15',
  check: 'M3 12l6 6L21 6',
  lock: 'M6 11h12v9H6ZM8.500 11V8a3.500 3.500 0 0 1 7 0v3',
  orbit:
    'M12 8.5a3.5 3.5 0 1 1 0 7a3.5 3.5 0 0 1 0-7M4.5 17.5C1 15 4 9 10.500 6S22 4.500 20.800 8.500S15 17 9 18.600M18.200 14.500h.1',
}
export const icon = (k) =>
  '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="' +
  paths[k] +
  '"/></svg>'
export const el = (id) => document.getElementById(id)
export const key = (s) => '<kbd>' + s + '</kbd>'
export const format = (t) => {
  const num = (n) => String(Math.floor(n)).padStart(2, '0')
  const ms = Math.round(t * 1000)
  return num(ms / 60000) + ':' + num((ms / 1000) % 60) + '.' + String(ms % 1000).padStart(3, '0')
}
export const place = (n) => n + (['th', 'st', 'nd', 'rd'][n] || 'th')
const coords = (c) => {
  const flat = c.turn ? chart : (n) => n,
    nodes = c.nodes.map(flat),
    xx = nodes.map((n) => n.x),
    zz = nodes.map((n) => n.z)
  const a = Math.min(...xx),
    b = Math.min(...zz),
    w = Math.max(...xx) - a,
    h = Math.max(...zz) - b
  const scale = 292 / Math.max(w, h)
  return c.turn
    ? (n) => {
        n = chart(n)
        return [180 + (n.x - a - w / 2) * scale, 180 + (n.z - b - h / 2) * scale]
      }
    : (n) => [180 + (n.x - a - w / 2) * scale, 180 + (n.z - b - h / 2) * scale]
}
const cut = (c, xy, color) =>
  c.road.path
    ? '<polyline points="' +
      c.road.path
        .filter((_, i) => i % 8 === 0)
        .map((n) => xy(n).map(Math.round).join())
        .join(' ') +
      '" fill="none" stroke="' +
      color +
      '" stroke-width="7"/>'
    : ''
export function diagram(c, color = '#fff') {
  const xy = coords(c),
    pts = c.nodes
      .filter((_, i) => i % 5 === 0)
      .map((n) => xy(n).map(Math.round).join())
      .join(' ')
  return (
    '<svg viewBox="0 0 360 360" aria-hidden="true">' +
    cut(c, xy, color) +
    '<polygon points="' +
    pts +
    '" fill="none" stroke="' +
    color +
    '" stroke-width="18" stroke-linejoin="round"/><circle cx="' +
    xy(c.nodes[0])[0] +
    '" cy="' +
    xy(c.nodes[0])[1] +
    '" r="21" fill="#ffb313" stroke="#111b31" stroke-width="7"/></svg>'
  )
}
// Travel can be negative during a deliberate reverse manoeuvre.
export function wrongWay(r) {
  const p = r.player
  return r.cpu.wrongWay && p.speed > 1 && Math.cos(p.heading - r.course.at(p.s).a) < 0
}

export class Hud {
  constructor(race, touch, controls, learn) {
    this.race = race
    this.touch = touch
    this.controls = controls
    this.learn = learn
    this.slot = new Slot(race, touch)
    const c = race.course
    this.xy = coords(c)
    this.route = new Path2D()
    c.nodes.forEach((n) => this.route.lineTo(...this.xy(n)))
    this.route.closePath()
    c.road.path?.forEach((n, i) => this.route[i ? 'lineTo' : 'moveTo'](...this.xy(n)))
    const html = (n) => '<i></i>'.repeat(n)
    el('rev').innerHTML = html(15)
    el('cells').innerHTML = html(5)
    el('touch').innerHTML = touch
      ? [
          ['ArrowLeft', 'left'],
          ['ArrowRight', 'right'],
          ['Space', 'Hop'],
          ['ShiftLeft', 'Drift'],
          ['ArrowDown', 'Brake'],
          ['ArrowUp', 'Gas'],
          ['KeyE', 'Boost'],
        ]
          .map(
            ([code, k]) =>
              '<button data-hold="' +
              code +
              '" aria-label="' +
              k +
              '">' +
              (paths[k] ? icon(k) : k) +
              '</button>'
          )
          .join('')
      : ''
    this.strip = this.plate = null
    this.notes = {}
    this.sore = 0
    this.say('')
    this.passUntil = 0
    this.lastGap = -1
    this.mapDots = []
    this.prior = []
    for (const k of ['ahead', 'behind']) {
      const row = el(k)
      row.innerHTML = '<i></i><span></span><b></b>'
      row.hidden = true
    }
    el('slide').hidden = el('pass').hidden = true
  }
  // kind is the game event behind the words: lap, crash, diversion or boost. move and bad: skill moves and power-ups
  note(text, kind = 'lap') {
    const now = this.race.time
    this.notes[kind] = { text, until: now + 1.04, last: now + 3 }
  }
  say(text, kind = '') {
    const msg = el('msg')
    if (msg.textContent !== text) msg.textContent = text
    if (msg.className !== kind) msg.className = kind
  }
  // One line at a time: the first that applies. What needs an answer comes before news, and news before praise.
  message(trick, tier, tip) {
    const r = this.race,
      p = r.player,
      now = r.time,
      note = (k) => (this.notes[k]?.until >= now ? this.notes[k].text : '')
    // A draft is worth a word at speed only, and not while a hit is still being sorted out
    if (p.rail || p.hit || p.grind || p.scrape > 0.2) this.sore = now + 1.6
    const lap = this.notes.lap,
      urgent = wrongWay(r) ? 'Wrong way' : note('diversion')
    if ((urgent || trick || tip) && note('lap')) lap.until = Math.min(lap.last, now + 1.04) // the lap waits its turn
    if (urgent) {
      this.learn.hush()
      return [urgent, 'bad loud']
    }
    if (tip) return [''] // a hint stands on the plate: nothing else speaks
    if (trick) return [trick, 'cue']
    if (note('lap')) return [note('lap'), 'big']
    if (note('crash')) return [note('crash'), 'bad']
    // Moves and power-ups share a line: the later one speaks
    const move = note('move'),
      bad = note('bad')
    if (bad && !(move && this.notes.move.until > this.notes.bad.until)) return [bad, 'bad']
    if (move) return [move, 'move']
    if (tier >= 0) return [['Drift', 'Release', 'Super drift'][tier], 'tier' + tier]
    if (p.air < 0.5 && !p.leap && r.course.road.rub(p.s, p.side) > 0.5) return ['Off track', 'bad']
    if (note('boost')) return [note('boost'), 'big']
    if (p.action > 0 && p.label !== 'Super drift') return [p.label]
    if (p.boost) return ['Boost']
    const on = el('msg').textContent === 'Drafting'
    return [p.speed > 28 && p.draft > (on ? 0.3 : 0.55) && now > this.sore ? 'Drafting' : '']
  }
  gap(id, car) {
    const row = el(id)
    row.hidden = !car
    if (!car) return
    if (this[id] !== car) {
      row.children[0].style.color = '#' + teams[kartOf(car.id)].toString(16).padStart(6, '0')
      row.children[1].textContent = car.name
      this[id] = car
    }
    const r = this.race,
      dist = Math.round(Math.abs(car.s - r.cpu.me.s))
    const laps = Math.floor(dist / r.course.len)
    const text = car.finished ? 'FIN' : laps > 1 ? laps + ' LAPS' : laps ? '1 LAP' : dist + ' m'
    if (row.children[2].textContent !== text) row.children[2].textContent = text
  }
  traffic() {
    const r = this.race
    if (!r.cars.length) return
    if (r.time >= this.lastGap + 0.09 || this.position !== r.place) {
      const order = r.cpu.order(),
        me = order.indexOf(r.cpu.me)
      this.gap('ahead', me > 0 ? order[me - 1] : null)
      this.gap('behind', me >= 0 ? order[me + 1] : null)
      this.lastGap = r.time
    }
    // Update rank immediately, but require a clean pass before flashing
    // the gain. Side-by-side karts can swap order on consecutive ticks.
    if (this.position !== r.place) this.changeTime = r.time
    if (this.settled === undefined || r.time <= 0.55) this.settled = r.place
    const stable = r.time - this.changeTime >= 0.15
    if (stable && this.settled > r.place) {
      const pass = el('pass')
      this.passed = (this.passUntil > r.time ? this.passed : 0) + this.settled - r.place
      this.passUntil = r.time + 1.08
      pass.innerHTML = icon('up') + '+' + this.passed
      pass.hidden = false
    }
    if ((stable && r.place > this.settled) || r.time >= this.passUntil) {
      this.passUntil = 0
      if (!el('pass').hidden) el('pass').hidden = true
    }
    if (stable) this.settled = r.place
  }
  // Offset only the markers in a tight pack. Keep the arrow exactly on
  // the player's position and favour the direction of travel for ties.
  rivalDot(g, o, px, py) {
    const [x, y] = this.xy(o),
      spots = this.mapDots
    const free = (u, v) =>
      u >= 15 &&
      v >= 15 &&
      u <= 345 &&
      v <= 345 &&
      (u - px) ** 2 + (v - py) ** 2 >= 30 ** 2 &&
      spots.every((q) => (u - q[0]) ** 2 + (v - q[1]) ** 2 >= 20 ** 2)
    // Ease each displaced marker back to its true position. Searching
    // from its last location avoids swapping sides at every little bump.
    const previous = this.prior[o.id]
    let u = x,
      v = y
    if (previous) {
      const step = clamp((this.race.time - previous[2]) * 11, 0.04, 1)
      u = previous[0] + step * (x - previous[0])
      v = previous[1] + step * (y - previous[1])
    }
    if (!free(u, v)) {
      const a = Math.atan2(u - px, py - v)
      outer: for (let d = 2; d < 120; d += d < 10 ? 2 : 5)
        for (let k = 0; k < 16; k++) {
          const t = a + (Math.ceil(k / 2) * (k % 2 ? 1 : -1) * Math.PI) / 8
          const dx = u + d * Math.sin(t),
            dy = v - d * Math.cos(t)
          if (free(dx, dy)) {
            u = dx
            v = dy
            break outer
          }
        }
    }
    const dot = previous || []
    dot[0] = u
    dot[1] = v
    dot[2] = this.race.time
    this.prior[o.id] = dot
    spots.push(dot)
  }
  drawMarker(g, o) {
    const [u, v] = this.prior[o.id]
    g.beginPath()
    g.arc(u, v, 8.75, 0, 7)
    g.fillStyle = '#' + teams[kartOf(o.id)].toString(16).padStart(6, '0')
    g.strokeStyle = '#060c1a'
    g.lineWidth = 4.25
    g.stroke()
    g.fill()
  }
  update(count, pad = false) {
    const r = this.race,
      p = r.player
    // Most of the HUD stays the same on consecutive ticks. Keep its
    // nodes in place while the WebGL scene and timer advance.
    this.traffic()
    const ordinal = place(r.place)
    if (this.position !== r.place) {
      this.position = r.place
      el('rank').innerHTML = r.cars.length ? r.place + '<sup>' + ordinal.slice(1) + '</sup>' : '<sup>TT</sup>'
    }
    el('clock').textContent = format(r.time)
    const delta = r.tape?.delta(p, r.time)
    el('delta').textContent = delta === undefined ? '' : (delta < 0 ? '−' : '+') + Math.abs(delta).toFixed(2)
    el('delta').style.color = delta < 0 ? '#64ffbd' : '#ffbc60'
    if (this.lap !== p.lap) {
      this.lap = p.lap
      el('lap').innerHTML = '<small>LAP</small>' + p.lap + ' / ' + r.laps
    }
    const speed = Math.round(Math.abs(p.speed) * 3.6),
      segments = Math.floor(Math.abs(p.speed) * 0.316)
    if (this.speed !== speed) {
      this.speed = speed
      el('speed').innerHTML = speed + '<small>KM/H</small>'
    }
    if (this.segments !== segments) {
      this.segments = segments
      for (let i = 0; i < 15; i++)
        el('rev').children[i].className = i < segments ? (i < 12 ? 'lit' : 'hot') : ''
    }
    const ready = p.cells === 5
    if (this.cells !== p.cells || this.pad !== pad) {
      this.pad = pad
      el('reserve').hidden = !ready || this.touch
      el('reserve').innerHTML = this.controls.hint('boost') + ' · BOOST'
      el('cells').classList.toggle('full', ready)
      if (this.touch) el('touch').querySelector('[data-hold=KeyE]').classList.toggle('ready', ready)
      this.cells = p.cells
      for (let i = 0; i < 5; i++) el('cells').children[i].className = p.cells > i ? 'lit' : ''
    }
    el('count').textContent = count > 0 ? Math.ceil(count - 1e-6) : r.time < 0.79 ? 'GO!' : ''
    el('count').classList.toggle('armed', !!r.armed)
    if (!count) this.rookieTip = false
    el('rookieTip').hidden = !this.rookieTip
    const strip = this.learn.strip()
    if (this.strip !== strip) el('hints').innerHTML = this.strip = strip
    el('hints').hidden = !strip || r.time > 4.6 || (r.time > 1.2 && p.steer !== 0)
    const burn = el('burn')
    burn.hidden = !p.boost
    if (p.boost) {
      const seconds = (Math.ceil(p.boost * 10) / 10).toFixed(1) + 's'
      if (burn.lastChild.textContent !== seconds) burn.lastChild.textContent = seconds
      burn.firstChild.style.transform = 'scaleX(' + clamp(p.boost / (p.burnTime || 1.68)) + ')'
      burn.classList.toggle('covered', p.action > 0 && p.label === 'Boost active')
    }
    const gauge = el('slide')
    const trick = p.trick
      ? (this.learn.speaks('roll') && ['', '', 'Barrel roll', 'Full spin'][p.stunt || 0]) || 'Trick locked'
      : ''
    // Nothing charges in the air, so the bar leaves the line below it to the trick
    const tier = !p.drift || p.rampFlight || p.air > 0.5 ? -1 : p.charge > 0.94 ? 2 : p.charge >= 0.56 ? 1 : 0
    gauge.hidden = tier < 0
    if (tier >= 0) {
      gauge.firstChild.firstChild.style.transform = 'scaleX(' + clamp(p.charge / 0.94) + ')'
      if (this.driftTier !== tier) {
        this.driftTier = tier
        gauge.dataset.tier = tier
      }
    }
    this.say(...(count > 0 ? [''] : this.message(trick, tier, this.learn.line)))
    const plate = this.learn.plate(count, r.armed, this.rookieTip)
    if (this.plate !== plate) {
      el('launch').innerHTML = this.plate = plate
      el('hud').classList.toggle('tip', !!plate && !count)
    }
    this.slot.update(this.touch ? '' : this.controls.hint('fire'))
    if (el('msg').textContent || plate) el('hints').hidden = true
    const g = el('map').getContext('2d')
    g.clearRect(0, 0, 360, 360)
    g.lineJoin = 'round'
    g.lineWidth = 20
    g.strokeStyle = '#060d22bf'
    g.stroke(this.route)
    g.lineWidth = 10
    g.strokeStyle = '#eff6ffcd'
    g.stroke(this.route)
    const [x, y] = this.xy(r.course.nodes[0])
    g.fillStyle = 'white'
    g.fillRect(x - 12, y - 4, 24, 8)
    this.mapDots.length = 0
    const [px, py] = this.xy(p)
    for (const o of r.cars) this.rivalDot(g, o, px, py)
    // Thin stems anchor a displaced dot to the actual kart location.
    g.beginPath()
    for (const o of r.cars) {
      const [u, v] = this.prior[o.id],
        [x, y] = this.xy(o)
      if ((u - x) ** 2 + (v - y) ** 2 < 12 ** 2) continue
      g.moveTo(x, y)
      g.lineTo(u, v)
    }
    g.lineWidth = 3
    g.strokeStyle = '#d8e3f3b3'
    g.stroke()
    for (const o of r.cars) this.drawMarker(g, o)
    const ghost = r.tape?.sample(r.time)
    if (ghost) {
      g.beginPath()
      g.arc(...this.xy(ghost), 13, 0, 7)
      g.fillStyle = '#44dcff'
      g.fill()
    }
    g.save()
    g.translate(px, py)
    g.rotate(p.heading + (r.course.turn ? p.x / R : 0))
    g.beginPath()
    g.moveTo(0, -22)
    g.lineTo(17, 18)
    g.lineTo(0, 10)
    g.lineTo(-17, 18)
    g.closePath()
    g.lineWidth = 11
    g.strokeStyle = '#050919'
    g.stroke()
    g.lineWidth = 5
    g.strokeStyle = 'white'
    g.stroke()
    g.fillStyle = KARTS[player()].color
    g.fill()
    g.restore()
  }
}
