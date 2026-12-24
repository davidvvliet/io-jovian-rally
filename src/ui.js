import { teams } from './kart.js'
import { KARTS, player, kartOf } from './karts.js'
import { moons, angle } from './course.js'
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
  gas: 'M12 21V5m-7 7 7-8 7 8',
  brake: 'M12 3v11m-6-6 6 7 6-7M5 20h14',
  hop: 'M3 16C5 6 15 5 18 12m-4.500-1.500L18 13l2.500-4.500M3 21h18',
  drift: 'M6 21c0-7 11-6 11-14m-4 3.500 4-5 4 5M2.500 21c0-4 1.500-6 4-8',
  boost:
    'M12 2.500c.5 4.500 5.500 7 5.500 12a5.500 5.500 0 0 1-11 0c0-2.500 1.500-4 2-6.500 1.700 1 2.500 2 2.700 3.500C12.400 9 12.500 6 12 2.500Z',
  back180: 'M6 21V9a5.500 5.500 0 0 1 11 0v8m-4.500-4 4.500 5 4.500-5',
  bend: 'M5 21v-8a4 4 0 0 1 4-4h11m-5-5.500L20.500 9 15 14.500',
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
const waysOn = (c) =>
  (c.road.routes?.list ?? [])
    .filter((r) => r.kind !== 'catch')
    .map((r) => ({
      r,
      at: Array.from({ length: Math.ceil(r.long / 6) + 1 }, (_, i) =>
        r.point(Math.min(r.long, i * 6), 0, {})
      ),
    }))
const coords = (c) => {
  const flat = c.turn ? chart : (n) => n,
    nodes = [...c.nodes, ...(c.turn ? waysOn(c).flatMap((w) => w.at) : [])].map(flat),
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
// The ways of a map as lines: [{r, runs:[[under rock?, [points]]]}]. Where one lands who falls is no way
export const lanes = (c) =>
  (c.road.routes?.list ?? [])
    .filter((r) => r.kind !== 'catch')
    .map((r) => {
      const runs = []
      for (let u = 0; ; u = Math.min(r.long, u + 4)) {
        const p = r.point(u, 0, {}),
          under = r.roofed(u),
          n = { x: p.x, z: p.z }
        if (runs.at(-1)?.[0] !== under) {
          runs.at(-1)?.[1].push(n)
          runs.push([under, []])
        }
        runs.at(-1)[1].push(n)
        if (u >= r.long) break
      }
      return { r, runs }
    })
export function diagram(c, color = '#fff') {
  const xy = coords(c),
    pts = c.nodes
      .filter((_, i) => i % 5 === 0)
      .map((n) => xy(n).map(Math.round).join())
      .join(' ')
  const thin = lanes(c)
    .map(({ runs }) =>
      runs
        .map(
          ([under, L]) =>
            '<polyline points="' +
            L.map((n) => xy(n).map(Math.round).join()).join(' ') +
            '" fill="none" stroke="' +
            color +
            '" stroke-opacity=".62" stroke-width="8"' +
            (under ? ' stroke-dasharray="10 8"' : '') +
            '/>'
        )
        .join('')
    )
    .join('')
  return (
    '<svg viewBox="0 0 360 360" aria-hidden="true">' +
    cut(c, xy, color) +
    thin +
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
  constructor(race, touch, controls) {
    this.race = race
    this.touch = touch
    this.controls = controls
    this.slot = new Slot(race, touch)
    const c = race.course
    this.xy = coords(c)
    this.route = new Path2D()
    c.nodes.forEach((n) => this.route.lineTo(...this.xy(n)))
    this.route.closePath()
    c.road.path?.forEach((n, i) => this.route[i ? 'lineTo' : 'moveTo'](...this.xy(n)))
    this.ways = lanes(c).map(({ r, runs }) => ({
      r,
      lines: runs.map(([under, L]) => {
        const q = new Path2D()
        for (const n of L) q.lineTo(...this.xy(n))
        return [under, q]
      }),
    }))
    const html = (n) => '<i></i>'.repeat(n)
    el('rev').innerHTML = html(15)
    el('cells').innerHTML = html(5)
    el('touch').innerHTML = touch
      ? [
          ['ArrowLeft', 'left'],
          ['ArrowRight', 'right'],
          ['Space', 'hop'],
          ['ShiftLeft', 'drift'],
          ['ArrowDown', 'brake'],
          ['ArrowUp', 'gas'],
          ['KeyE', 'boost'],
        ]
          .map(
            ([code, k]) => '<button data-hold="' + code + '" aria-label="' + k + '">' + icon(k) + '</button>'
          )
          .join('')
      : ''
    this.split = -1
    this.until = this.bent = -1
    this.arrow = 0
    el('turn').hidden = true
    this.mapDots = []
    this.prior = []
  }
  // The road ahead is shut and there is another way round: an arrow for three seconds
  bend() {
    this.bent = this.race.time + 3 * (this.race.pace || 1)
  }
  // Which arrow stands there: -1 or 1 turn round this way, 2 the road goes right, 0 none
  point(count) {
    const r = this.race,
      p = r.player
    if (count > 0) return 0
    if (wrongWay(r)) {
      const e = angle(r.course.at(p.s).a - p.heading)
      return Math.abs(this.arrow) === 1 && Math.abs(e) > 2.6 ? this.arrow : e < 0 ? -1 : 1
    } // straight the wrong way both sides are as good: no flicker
    return r.time < this.bent ? 2 : 0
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
    const ordinal = place(r.place)
    if (this.position !== r.place) {
      this.position = r.place
      el('rank').innerHTML = r.cars.length ? r.place + '<sup>' + ordinal.slice(1) + '</sup>' : ''
    }
    const t = r.times,
      n = t.length
    if (this.split !== n) {
      this.split = n
      this.until = r.time + 2 * (r.pace || 1)
      el('clock').classList.toggle('best', n > 1 && t[n - 1] <= Math.min(...t))
    }
    const split = n > 0 && r.time < this.until
    el('clock').classList.toggle('split', split)
    el('clock').textContent = format((split ? t[n - 1] : r.time) / (r.pace || 1))
    const delta = r.tape?.delta(p, r.time)
    el('delta').textContent =
      delta === undefined ? '' : (delta < 0 ? '−' : '+') + Math.abs(delta / (r.pace || 1)).toFixed(2)
    el('delta').style.color = delta < 0 ? '#64ffbd' : '#ffbc60'
    if (this.lap !== p.lap) {
      this.lap = p.lap
      el('lap').innerHTML = '<small>LAP</small><b>' + p.lap + ' / ' + r.laps + '</b>'
      el('lap').classList.toggle('last', r.laps > 1 && p.lap === r.laps)
    }
    const speed = Math.round(Math.abs(p.speed) * 3.6 * (r.pace || 1)),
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
    // The store is one bar now, p.store 0..1. The old rule counted five cells
    const cells = p.store === undefined ? p.cells : Math.floor(p.store * 5 + 1e-6),
      ready = p.store === undefined ? p.cells === 5 : p.store >= 0.12
    if (this.cells !== cells || this.pad !== pad || this.ready !== ready) {
      this.pad = pad
      el('cells').classList.toggle('full', ready)
      if (this.touch) el('touch').querySelector('[data-hold=KeyE]').classList.toggle('ready', ready)
      this.cells = cells
      this.ready = ready
      for (let i = 0; i < 5; i++) el('cells').children[i].className = cells > i ? 'lit' : ''
    }
    el('count').textContent = count > 0 ? Math.ceil(count - 1e-6) : ''
    el('count').classList.toggle('armed', !!r.armed)
    const arrow = this.point(count)
    if (this.arrow !== arrow) {
      this.arrow = arrow
      const q = el('turn')
      q.hidden = !arrow
      q.className = arrow < 0 ? 'left' : ''
      q.innerHTML = arrow ? icon(arrow === 2 ? 'bend' : 'back180') : ''
    }
    this.slot.update(this.touch ? '' : this.controls.hint('fire'))
    const g = el('map').getContext('2d')
    g.clearRect(0, 0, 360, 360)
    g.lineJoin = 'round'
    for (const dark of [1, 0]) {
      g.lineWidth = dark ? 12 : 5
      for (const { r, lines } of this.ways) {
        g.strokeStyle = dark
          ? '#060d228c'
          : !r.all.open(r) || (r.begins && !r.all.open(r.begins))
            ? '#eff6ff40'
            : '#eff6ffa8'
        for (const [under, q] of lines) {
          g.setLineDash(under && !dark ? [7, 6] : [])
          g.stroke(q)
        }
      }
    }
    g.setLineDash([])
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
