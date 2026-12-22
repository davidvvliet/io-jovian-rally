// The orbital map: every small moon on an orbit of its own family, around the Jupiter from the sky.
//   new MoonMap({screen,sound})
//     .open({id,prefs,head,best(id),level(step),back(),go(id)})   go is called with the chosen course. level returns the difficulty's name, or leave it out
//     .press(code), .command(name)                                true when the map used them
// Order, inclination and eccentricity are real, the scale is not. Orbits lie much further apart than there is room for, and within a
// family they share one node here, so that a family reads as a family.
import { moons, Course } from './course.js'
import { family } from './surface.js'
import { FAMILIES, orbit, featured } from './families.js'
import { won, medalRow, coin } from './medals.js'
import { clamp, lerp, TAU, PI, random } from './mesh.js'
import { icon, key, el, diagram } from './ui.js'
import { jupiterCanvas } from './sky.js'

const INK = ['#7f90b3', '#e39860', '#eef4fb', '#ffcf3a', '#8fd8ff'],
  calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const FILTERS = ['All', 'No medal', 'No gold', 'Featured']
// Name of each terrain, and what it looks like from space
const GROUND = {
  dust: ['Red dust', 178, 92, 60],
  charcoal: ['Charcoal', 104, 108, 116],
  brimstone: ['Brimstone', 196, 166, 70],
  slate: ['Slate', 128, 136, 152],
  iron: ['Iron', 154, 102, 82],
  tan: ['Sandstone', 200, 166, 122],
  olivine: ['Olivine', 140, 146, 98],
  'pack ice': ['Pack ice', 206, 226, 238],
}
// The featured moons have ground of their own. Name and globe follow what the race shows; they are our invention, not measurements
const LAND = {
  Metis: ['Umber dust', 138, 92, 66],
  Adrastea: ['Ivory dust', 198, 180, 154],
  Amalthea: ['Red rock', 164, 74, 48],
  Thebe: ['Rust dust', 172, 94, 64],
  Himalia: ['Banded sandstone', 204, 138, 78],
  Themisto: ['Bronze and pale stone', 150, 120, 74],
  Leda: ['Dusky slate', 128, 114, 134],
  Ersa: ['Silver dust', 158, 152, 138],
  Dia: ['Blue slate', 106, 122, 152],
  Valetudo: ['Golden rubble', 172, 130, 84],
  'S/2018 J 4': ['Banded stone', 196, 180, 148],
  Carpo: ['Grey gravel', 150, 148, 144],
  Harpalyke: ['Ochre sand', 198, 154, 88],
  Thyone: ['Coal dust', 96, 94, 98],
  Iocaste: ['Blue ice', 166, 198, 224],
  Ananke: ['White frost', 226, 232, 238],
  Isonoe: ['Mineral crust', 94, 118, 142],
  Arche: ['Pale sandstone', 204, 182, 148],
  Kalyke: ['Crimson dust', 166, 54, 46],
  Carme: ['Mine spoil', 118, 128, 116],
  Autonoe: ['Jade ice', 98, 136, 122],
  Megaclite: ['Black glass', 84, 86, 94],
  Pasiphae: ['Brown rubble', 156, 116, 82],
  Sinope: ['Pale frost', 200, 204, 202],
}
const CSS = `
#menu:has(.map){background:#02040b}
.map{position:absolute;inset:0;overflow:hidden;touch-action:none;user-select:none;-webkit-user-select:none}
.map canvas{position:absolute;inset:0;width:100%;height:100%;cursor:grab}
.mTop{position:absolute;left:max(5rem,4.6vw);top:3.4rem}
.mTop h1{font-size:3.2rem;margin:0}
.mBar{display:flex;gap:.6rem;margin-top:1.2rem}
.mBar button,.mFam button{font:1.3rem Rally;letter-spacing:.04em;text-transform:uppercase;transform:skewX(-9deg);background:#16203ad0;border:.12rem solid #96aadd45;border-radius:.38rem;color:#c4cde1}
.mBar button{padding:.75rem 1.3rem}
.mBar .on{background:var(--gold);color:#171629;border-color:#fff3a6}
.mCard{position:absolute;left:max(5rem,4.6vw);bottom:9rem;width:37rem;--fam:#ffbd23}
.mCard h1{font-size:4.9rem;line-height:1.04;margin:.1rem 0 .7rem;text-shadow:0 .2rem 1rem #02040b}
.mCard .head{color:var(--fam)}.mCard h2{font-size:2.3rem;margin:-.3rem 0 .9rem;color:#ffcf3a}
.mFacts{display:flex;gap:2.4rem;margin-bottom:1.1rem;font-size:1.4rem;color:#a9b9d6}.mFacts b{display:block;color:#fff;font:400 1.55rem Rally}
.mCard .choice{margin:.5rem 0}
.mFam{position:absolute;right:4rem;top:11rem;display:grid;gap:.45rem;width:19rem}
.mFam button{display:flex;align-items:center;gap:.9rem;padding:.62rem 1.1rem;border-left:.45rem solid var(--fam)}
.mFam button{background:#0c1428f0}
.mFam em{margin-left:auto;font-style:normal;color:#8e9dbb}
.mFam .on{background:linear-gradient(90deg,#33456c,#1b2845);color:#fff;border-color:#c9d8f6 #c9d8f6 #c9d8f6 var(--fam)}.mFam .on em{color:#fff}
.mPlan{position:absolute;right:5rem;bottom:6.2rem;width:14.5rem}.mPlan svg{width:100%;filter:drop-shadow(0 .4rem .42rem #040414aa)}
.mNote{position:absolute;pointer-events:none;right:4rem;bottom:2.6rem;font-size:1.25rem;color:#8d9dbd}
@media(max-aspect-ratio:1.15){
 .mTop{left:7vw;right:7vw;top:2.6rem}.mTop h1{font-size:2.7rem}
 .mBar{gap:.4rem}.mBar button{flex:1;padding:.9rem .2rem;font-size:1.2rem}
 .mFam{left:7vw;right:7vw;width:auto;top:auto;bottom:42.2rem;grid-template-columns:repeat(3,1fr)}.mFam button{padding:.7rem .8rem;font-size:1.12rem;gap:.4rem}
 .mCard{left:7vw;right:7vw;width:auto;bottom:8.6rem}.mCard h1{font-size:4.2rem}.mCard .action{width:100%}
 .mPlan{right:7vw;bottom:25.5rem;width:9rem}.mNote{right:7vw;bottom:auto;top:12.6rem;font-size:1.15rem}
 .map .footer{left:7vw;bottom:2.2rem}
}
@media(max-height:520px) and (min-aspect-ratio:1.151){
 .mCard h1{font-size:4.2rem;margin-bottom:.4rem}.mCard h2{font-size:2rem;margin-bottom:.5rem}.mCard{bottom:7.4rem}.mPlan{width:11rem}.mFam{top:9.4rem;gap:.3rem}.mFam button{font-size:1.5rem;padding:.45rem 1.1rem}.mFam{width:22rem}.mBar button{font-size:1.5rem}.mFacts{font-size:1.6rem;margin-bottom:.6rem}
}
@media(max-aspect-ratio:1.15){.map .lvl{display:none}}
@media(pointer:coarse) and (max-aspect-ratio:1.15){.mNote{bottom:4rem;top:auto}}
@media(pointer:coarse){.mBar button,.mFam button,.map .footer button{min-height:44px}}
@media(pointer:coarse) and (max-height:520px){.mFam button{min-height:37px}}
@media(pointer:coarse){
 .map .footer{left:max(5rem,4.6vw)}.map .footer button{padding:0 1.6em 0 1.2em;background:#0c1428f0;border:.12rem solid #96aadd70;border-radius:.38rem;transform:skewX(-9deg)}
 .mCard .action{min-height:max(40px,5.55rem)}.mCard .choice{padding:.5rem 0;gap:.5rem}.mCard .choice button{min-width:40px;min-height:36px}
}
@media(pointer:coarse) and (min-aspect-ratio:1.151){.mCard{bottom:calc(2.7rem + 44px + 12px)}}
@media(pointer:coarse) and (max-aspect-ratio:1.15){.map .footer{left:7vw}.mCard{bottom:calc(2.2rem + 44px + 12px)}.mPlan{bottom:calc(25.5rem + 21px)}.mFam{bottom:calc(42.2rem + 21px)}}`

// A small world, lit from the left like Jupiter. Smooth lumps bend the light, craters cut into it
function world(size, [, r, g, b], seed, lumpy = 0.16) {
  const c = document.createElement('canvas')
  c.width = c.height = size
  const ctx = c.getContext('2d'),
    img = ctx.createImageData(size, size),
    rnd = random(seed * 7919 + 3),
    waves = [],
    pits = []
  for (let i = 0; i < 14; i++) {
    const f = 1.2 + i * 0.62,
      a = rnd() * TAU,
      z = rnd() * 2 - 1,
      q = Math.sqrt(1 - z * z)
    waves.push([f * q * Math.cos(a), f * q * Math.sin(a), f * z, rnd() * TAU, 0.9 / (1 + i * 0.62)])
  }
  for (let i = 0; i < 16; i++) {
    const a = rnd() * TAU,
      z = rnd(),
      q = Math.sqrt(1 - z * z)
    pits.push([q * Math.cos(a), q * Math.sin(a), z, 0.09 + 0.3 * rnd() ** 2.6])
  }
  const height = (x, y, z) => {
    let h = 0
    for (const w of waves) h += w[4] * Math.sin(w[0] * x * 2 + w[1] * y * 2 + w[2] * z * 2 + w[3])
    h *= 0.05
    for (const p of pits) {
      const d = Math.hypot(x - p[0], y - p[1], z - p[2]) / p[3]
      if (d < 1.35)
        h +=
          p[3] * (d < 1 ? -0.34 * (1 - d * d) : 0.0) + p[3] * 0.12 * Math.max(0, 1 - Math.abs(d - 1) / 0.35)
    }
    return h
  }
  const edge = (a) =>
    0.86 +
    lumpy *
      (0.45 * Math.sin(2 * a + waves[0][3]) +
        0.28 * Math.sin(3 * a + waves[1][3]) +
        0.16 * Math.sin(5 * a + waves[2][3])) *
      0.6
  for (let j = 0, k = 0; j < size; j++)
    for (let i = 0; i < size; i++, k += 4) {
      const u = ((i + 0.5) / size) * 2 - 1,
        v = ((j + 0.5) / size) * 2 - 1,
        d = Math.hypot(u, v),
        R = edge(Math.atan2(v, u)),
        m = d / R
      const alpha = clamp((1 - m) * size * 0.5 * R + 0.5)
      if (!alpha) continue
      const x = u / R,
        y = v / R,
        z = Math.sqrt(Math.max(0, 1 - Math.min(1, x * x + y * y))),
        e = 0.03,
        h = height(x, y, z)
      let nx = x - ((height(x + e, y, z) - h) / e) * 0.75,
        ny = y - ((height(x, y + e, z) - h) / e) * 0.75,
        nz = z + 0.02
      const l = Math.hypot(nx, ny, nz),
        lit = clamp((-0.8 * nx - 0.34 * ny + 0.5 * nz) / l),
        tone = 0.82 + 3.2 * h
      const s = (0.035 + 1.25 * lit ** 0.8) * clamp(tone, 0.45, 1.35)
      img.data[k] = Math.min(255, r * s + 5)
      img.data[k + 1] = Math.min(255, g * s + 6)
      img.data[k + 2] = Math.min(255, b * s + 10)
      img.data[k + 3] = 255 * alpha
    }
  ctx.putImageData(img, 0, 0)
  return c
}
const small = new Map(),
  large = new Map()
const own = (id) => LAND[moons[id].name],
  ground = (id) => own(id) ?? GROUND[family(id).name] ?? GROUND.slate
let rest = 0 // a new globe takes 2 ms: one per frame, and the family's stands in until then
function sprite(id) {
  const mine = own(id),
    k = family(id).name + (id % 3)
  if (mine) {
    if (small.has(id)) return small.get(id)
    if (performance.now() > rest) {
      const m = world(48, mine, id)
      small.set(id, m)
      rest = performance.now() + 9
      return m
    }
  }
  return (
    small.get(k) ??
    small
      .set(k, world(48, GROUND[family(id).name] ?? GROUND.slate, (id % 3) + family(id).name.length * 5))
      .get(k)
  )
}
function portrait(id) {
  return large.get(id) ?? large.set(id, world(144, ground(id), id)).get(id)
}

let list, groups, jove
function survey() {
  list = moons.map((m, id) => id).filter((id) => id > 6 && moons[id].place !== 'juniper') // Juniper Heights stands with the bonus runs
  groups = FAMILIES.map((f, k) =>
    list.filter((id) => orbit(id).f === k).sort((a, b) => moons[a].sat.km - moons[b].sat.km)
  )
}
const padded = () => {
  try {
    return !!navigator.getGamepads?.()[0]
  } catch {
    return false
  }
}
const EYE = 0.52,
  CE = Math.cos(EYE),
  SE = Math.sin(EYE) // the camera stands this far above the equator
export class MoonMap {
  constructor(host) {
    this.host = host
    this.on = false
    this.filter = 0
    this.plans = new Map()
  }
  open(o) {
    if (!list) survey()
    if (!this.styled) {
      this.styled = document.head.appendChild(document.createElement('style'))
      this.styled.textContent = CSS
    }
    const { touch } = this.host
    this.o = o
    this.on = true
    this.id = Math.max(7, o.id)
    this.zoom = this.pan = undefined
    this.turn = 0
    this.last = performance.now()
    this.age = 0
    this.hold = null
    this.host.screen(
      'map',
      '<section class="map"><canvas></canvas><div class="mTop"><div class="head">' +
        o.head +
        '</div><h1>Moons of Jupiter</h1><div class="mBar">' +
        FILTERS.map((n, i) => '<button data-cmd="map-f' + i + '">' + n + '</button>').join('') +
        '</div></div>' +
        '<div class="mFam">' +
        FAMILIES.map(
          (f, k) =>
            '<button data-cmd="map-g' +
            k +
            '" style="--fam:' +
            f.color +
            '">' +
            f.short +
            '<em>' +
            groups[k].filter((id) => won(o.prefs, id)).length +
            ' / ' +
            groups[k].length +
            '</em></button>'
        ).join('') +
        '</div>' +
        '<div class="mCard"></div><div class="mPlan"></div><div class="mNote">Orbits not to scale</div>' +
        '<div class="footer"><button data-cmd="map-back">' +
        (touch ? icon('back') : key('Esc')) +
        ' Back</button>' +
        (touch
          ? ''
          : '<button class="keys" data-cmd="map-next">' +
            key(icon('left')) +
            key(icon('right')) +
            ' Moon</button><button class="keys" data-cmd="map-out">' +
            key(icon('up')) +
            key(icon('down')) +
            ' Family</button><button class="keys" data-cmd="map-tab">' +
            key('Tab') +
            ' Filter</button>' +
            (o.level
              ? '<button class="keys lvl" data-cmd="map-harder">' +
                key(padded() ? 'LT' : '[') +
                key(padded() ? 'RT' : ']') +
                ' Difficulty</button>'
              : '')) +
        '</div></section>'
    )
    this.canvas = el('menu').querySelector('.map canvas')
    this.g = this.canvas.getContext('2d')
    this.sky = null
    const c = this.canvas
    c.addEventListener('pointerdown', (e) => {
      this.hold = { x: e.clientX, turn: this.turn, far: 0 }
      c.setPointerCapture?.(e.pointerId)
    })
    c.addEventListener('pointermove', (e) => {
      if (!this.hold) {
        if (e.pointerType === 'mouse') c.style.cursor = this.near(e, 16) === undefined ? '' : 'pointer'
        return
      }
      const d = e.clientX - this.hold.x
      this.hold.far = Math.max(this.hold.far, Math.abs(d))
      if (this.hold.far > 9) this.turn = this.hold.turn - d * 0.0042
    })
    c.addEventListener('pointerup', (e) => {
      const h = this.hold
      this.hold = null
      if (h && h.far <= 9) this.tap(e)
    })
    c.addEventListener('pointercancel', () => {
      this.hold = null
    })
    this.spots = []
    this.show()
    this.loop()
  }
  get live() {
    return this.on && this.canvas.isConnected
  } // false as soon as another screen takes its place
  close() {
    this.on = false
    cancelAnimationFrame(this.raf)
  }
  passes(id) {
    const w = won(this.o.prefs, id)
    return this.filter === 0 || (this.filter === 1 ? !w : this.filter === 2 ? w < 3 : featured(id))
  }
  show() {
    const { o, id } = this,
      m = moons[id],
      name = m.track !== 'Orbital sprint' && m.track,
      k = orbit(id).f,
      f = FAMILIES[k],
      root = el('menu').querySelector('.map'),
      card = root.querySelector('.mCard'),
      km = m.sat.km
    card.style.setProperty('--fam', f.color)
    card.innerHTML =
      '<div class="head">' +
      f.name +
      (featured(id) ? ' • Featured' : ' • Expedition') +
      '</div><h1>' +
      m.name +
      '</h1>' +
      (name ? '<h2>' + name + '</h2>' : '') +
      '<div class="mFacts"><span><b>' +
      (km < 1e6 ? Math.round(km / 1e3) + ' 000' : (km / 1e6).toFixed(1) + ' million') +
      ' km</b>from Jupiter</span><span><b>' +
      ground(id)[0] +
      '</b>terrain</span><span><b>' +
      (o.best(id) || '—') +
      '</b>best</span>' +
      (o.fast?.(id) ? '<span><b>' + o.fast(id) + '</b>power-ups</span>' : '') +
      '</div>' +
      medalRow(o.prefs, id) +
      (o.level
        ? '<div class="choices"><div class="choice"><span>Difficulty</span><button data-cmd="map-easier" aria-label="Lower difficulty">' +
          icon('left') +
          '</button><b>' +
          o.level(0) +
          '</b><button data-cmd="map-harder" aria-label="Raise difficulty">' +
          icon('right') +
          '</button></div>' +
          (o.kit
            ? '<button data-cmd="map-kit" class="switch' +
              (o.kit() ? ' lit' : '') +
              '">Power-ups <b>' +
              (o.kit() ? 'On' : 'Off') +
              '</b></button>'
            : '') +
          '</div>'
        : '') +
      '<div class="menuList"><button data-cmd="map-go" class="action on"><span>' +
      icon('play') +
      'Choose kart</span></button></div>'
    if (!this.plans.has(id)) this.plans.set(id, diagram(new Course(id)))
    root.querySelector('.mPlan').innerHTML = this.plans.get(id)
    this.walls = null
    root.querySelectorAll('.mBar button').forEach((b, i) => b.classList.toggle('on', i === this.filter))
    root.querySelectorAll('.mFam button').forEach((b, i) => b.classList.toggle('on', i === k))
  }
  pick(id) {
    if (id === this.id || id === undefined) return
    this.id = id
    this.age = 0
    this.host.sound('select')
    this.show()
  }
  // Left and right follow the family's orbit
  step(d) {
    const a = groups[orbit(this.id).f].filter((id) => this.passes(id) || id === this.id)
    this.pick(a[(a.indexOf(this.id) + d + a.length) % a.length])
  }
  // Up and down go to the nearest moon of the next family out or in
  jump(d) {
    let k = orbit(this.id).f
    for (let n = 1; n < FAMILIES.length; n++) {
      k = (k + d + FAMILIES.length) % FAMILIES.length
      if (this.enter(k)) return
    }
  }
  enter(k) {
    const here = this.spots.find((s) => s.id === this.id) ?? { x: 0, y: 0 },
      far = (s) => Math.hypot(s.x - here.x, s.y - here.y)
    const a = this.spots.filter((s) => s.f === k && this.passes(s.id)).sort((p, q) => far(p) - far(q))
    if (a.length) this.pick(a[0].id)
    return a.length > 0
  }
  command(n) {
    if (!this.live || !n?.startsWith('map-')) return false
    const k = n.slice(4)
    if (k === 'go') {
      this.close()
      this.host.sound('select')
      this.o.go(this.id)
    } else if (k === 'back') {
      this.close()
      this.host.sound('select')
      this.o.back()
    } else if (k === 'next') this.step(1)
    else if (k === 'out') this.jump(1)
    else if (k === 'tab') return this.command('map-f' + ((this.filter + 1) % FILTERS.length))
    else if (k === 'harder' || k === 'easier') {
      if (this.o.level) {
        this.o.level(k === 'harder' ? 1 : -1)
        this.host.sound('select')
        this.show()
      }
    } else if (k === 'kit') {
      if (this.o.kit) {
        this.o.kit(1)
        this.host.sound('select')
        this.show()
      }
    } else if (k[0] === 'g') {
      if (orbit(this.id).f !== +k[1]) this.enter(+k[1])
    } else if (k[0] === 'f') {
      this.filter = +k[1]
      this.host.sound('select')
      if (!this.passes(this.id)) {
        const f = orbit(this.id).f,
          s = groups[f].find((id) => this.passes(id)) ?? list.find((id) => this.passes(id))
        if (s) {
          this.id = s
          this.age = 0
        }
      }
      this.show()
    }
    return true
  }
  press(c) {
    if (!this.live) return false
    if (c === 'Escape' || c === 'KeyP') return this.command('map-back')
    if (c === 'Enter' || c === 'Space') return this.command('map-go')
    if (c === 'Tab') return this.command('map-tab')
    if (c === 'KeyU') return this.command('map-kit')
    if (c === 'Minus' || c === 'BracketLeft') return this.command('map-easier')
    if (c === 'Equal' || c === 'BracketRight') return this.command('map-harder')
    if (c === 'ArrowRight' || c === 'KeyD') this.step(1)
    if (c === 'ArrowLeft' || c === 'KeyA') this.step(-1)
    if (c === 'ArrowUp' || c === 'KeyW') this.jump(1)
    if (c === 'ArrowDown' || c === 'KeyS') this.jump(-1)
    return true
  }
  near(e, reach) {
    const r = this.canvas.getBoundingClientRect(),
      x = e.clientX - r.left,
      y = e.clientY - r.top
    let best = reach,
      id
    for (const s of this.spots)
      if (this.passes(s.id)) {
        const d = Math.hypot(s.x - x, s.y - y) - (s.id === this.id ? 10 : 0)
        if (d < best) {
          best = d
          id = s.id
        }
      }
    return id
  }
  tap(e) {
    const id = this.near(e, e.pointerType === 'mouse' ? 18 : 30)
    if (id === this.id) return this.command('map-go')
    this.pick(id)
  }
  loop() {
    this.raf = requestAnimationFrame(() => this.live && this.loop())
    this.draw()
  }
  radius(id, f) {
    const a = groups[f],
      lo = moons[a[0]].sat.km,
      hi = moons[a.at(-1)].sat.km
    return lerp(FAMILIES[f].from, FAMILIES[f].to, (moons[id].sat.km - lo) / (hi - lo || 1))
  }
  angle(id, f) {
    return (groups[f].indexOf(id) / groups[f].length) * TAU + this.turn + FAMILIES[f].node * 9
  }
  // Where a moon is: angle along its orbit in, screen position and depth out
  at(id, th, r) {
    const o = orbit(id),
      f = FAMILIES[o.f],
      i = (o.tilt * PI) / 180,
      n = f.node * TAU,
      R = r * (1 - 0.35 * o.ecc * Math.cos(th - 1.1))
    const c = Math.cos(th),
      s = Math.sin(th),
      x = R * (c * Math.cos(n) - s * Math.cos(i) * Math.sin(n)),
      z = R * (c * Math.sin(n) + s * Math.cos(i) * Math.cos(n)),
      y = R * s * Math.sin(i)
    const P = this.p
    P[0] = this.X + x * this.S
    P[1] = this.Y + (z * SE - y * CE) * this.S
    P[2] = z * CE + y * SE
    return P
  }
  draw() {
    const c = this.canvas,
      w = c.clientWidth,
      h = c.clientHeight,
      k = Math.min(2, devicePixelRatio || 1),
      g = this.g,
      still = calm()
    if (!w) return
    if (!this.sky || c.width !== Math.round(w * k) || c.height !== Math.round(h * k)) {
      c.width = Math.round(w * k)
      c.height = Math.round(h * k)
      this.free = this.walls = null
      this.sky = this.paintSky(c.width, c.height, w, h, k)
    }
    const now = performance.now(),
      dt = Math.min(0.1, (now - this.last) / 1000)
    this.last = now
    this.age += dt
    if (!this.hold && !still) this.turn += dt * 0.01
    this.p ??= [0, 0, 0]
    const thin = w / h < 1.15,
      mine = orbit(this.id).f,
      goal = FAMILIES[mine].zoom
    this.zoom = this.zoom === undefined || still ? goal : lerp(this.zoom, goal, 1 - Math.exp(-dt * 6))
    // Upright screens: the map fits between the filters and the family list
    if (thin && !this.free) {
      const q = (s) => el('menu').querySelector(s).getBoundingClientRect(),
        t = c.getBoundingClientRect().top
      this.free = [q('.mBar').bottom - t + 14, q('.mFam').top - t - 10]
    }
    const [lo, hi] = thin ? this.free : [0, h]
    this.X = thin ? w * 0.5 : w * 0.6
    this.Y = thin ? (lo + hi) / 2 : h * 0.47
    this.S = (thin ? Math.min(w * 0.46, (hi - lo) * 0.56) : Math.min(w * 0.335, h * 0.6)) * this.zoom
    // Pan just enough to keep the chosen moon clear of the text and the lists
    {
      const k = orbit(this.id).f,
        [x, y] = this.at(this.id, this.angle(this.id, k), this.radius(this.id, k)),
        t = 1 - Math.exp(-dt * 6),
        fit = (v, a, b) => clamp(v, a, b) - v
      const gx = thin ? fit(x, w * 0.12, w * 0.88) : fit(x, w * 0.38, w * 0.75),
        gy = thin ? fit(y, lo + 46, hi - 44) : fit(y, h * 0.1, h * 0.87)
      if (!this.pan || still) this.pan = [gx, gy]
      else {
        this.pan[0] = lerp(this.pan[0], gx, t)
        this.pan[1] = lerp(this.pan[1], gy, t)
      }
      this.X += this.pan[0]
      this.Y += this.pan[1]
    }
    const { X, Y, S } = this,
      R = S * 0.2,
      size = thin ? clamp(S / this.zoom / 190, 0.65, 1.3) : clamp(h / 720, 0.85, 1.5)
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.globalAlpha = 1
    g.drawImage(this.sky, 0, 0)
    g.setTransform(k, 0, 0, k, 0, 0)
    const spots = (this.spots = [])
    FAMILIES.forEach((f, q) =>
      groups[q].forEach((id) => {
        const r = this.radius(id, q),
          [x, y, z] = this.at(id, this.angle(id, q), r)
        spots.push({ id, f: q, x, y, z, r })
      })
    )
    const rings = (front) => {
      for (const s of spots) {
        const on = s.f === mine,
          me = s.id === this.id
        if (!me && !on && groups[s.f].indexOf(s.id) % 4) continue
        g.beginPath()
        let pen = false
        for (let j = 0; j <= 80; j++) {
          const [x, y, z] = this.at(s.id, (j / 80) * TAU, s.r)
          if (z >= 0 === front) {
            g[pen ? 'lineTo' : 'moveTo'](x, y)
            pen = true
          } else pen = false
        }
        g.strokeStyle = FAMILIES[s.f].color
        g.lineWidth = me ? 1.8 : 1
        g.globalAlpha = (me ? 0.95 : on ? 0.16 : 0.09) * (front ? 1 : 0.6)
        g.stroke()
      }
      g.globalAlpha = 1
    }
    const bodies = (front) => {
      for (const s of spots.filter((s) => s.z >= 0 === front).sort((a, b) => a.z - b.z)) {
        if (s.id === this.id) continue
        const have = won(this.o.prefs, s.id),
          on = s.f === mine,
          q = (on ? 8.5 : 6) * size * (1 + 0.22 * s.z) * Math.sqrt(this.zoom)
        g.globalAlpha = this.passes(s.id) ? (front ? 1 : 0.8) : 0.13
        g.drawImage(sprite(s.id), s.x - q, s.y - q, q * 2, q * 2)
        if (have) {
          g.strokeStyle = INK[have]
          g.lineWidth = 1.5
          g.beginPath()
          g.arc(s.x, s.y, q + 2.2, 0, TAU)
          g.stroke()
        }
        if (featured(s.id)) this.mark(s.x, s.y - q - 7, 3.4)
      }
      g.globalAlpha = 1
    }
    rings(false)
    bodies(false)
    const glow = g.createRadialGradient(X, Y, R * 0.95, X, Y, R * 2.1)
    glow.addColorStop(0, '#e0a46a2e')
    glow.addColorStop(1, '#e0a46a00')
    g.fillStyle = glow
    g.fillRect(X - R * 2.2, Y - R * 2.2, R * 4.4, R * 4.4)
    jove ??= jupiterCanvas()
    const J = R * 2.5
    g.drawImage(jove, X - J / 2, Y - J / 2, J, J)
    rings(true)
    bodies(true)
    // Keep text readable over the map
    const veil = thin
      ? g.createLinearGradient(0, hi - 26, 0, hi + 4)
      : g.createLinearGradient(0, 0, w * 0.42, 0)
    veil.addColorStop(0, thin ? '#02040b00' : '#02040bf8')
    veil.addColorStop(thin ? 1 : 0.66, thin ? '#02040bf8' : '#02040bc8')
    if (!thin) veil.addColorStop(1, '#02040b00')
    g.fillStyle = veil
    thin ? g.fillRect(0, hi - 26, w, h) : g.fillRect(0, 0, w * 0.42, h)
    // The chosen moon, close up, and the names around it
    const me = spots.find((s) => s.id === this.id),
      have = won(this.o.prefs, this.id),
      grow = still ? 1 : 1 - (1 - clamp(this.age / 0.22)) ** 3,
      q = lerp(9, 27, grow) * size
    if (!this.walls) {
      const o = c.getBoundingClientRect()
      this.walls = [
        ...el('menu').querySelectorAll(
          '.mTop h1,.mTop .head,.mBar button,.mFam,.mCard,.mPlan,.mNote,.map .footer button'
        ),
      ].map((e) => {
        const r = e.getBoundingClientRect()
        return [r.left - o.left - 5, r.top - o.top - 3, r.right - o.left + 5, r.bottom - o.top + 3]
      })
    }
    const boxes = [...this.walls],
      text = (s, off, font, ink, strong) => {
        g.font = font + 'px Rally'
        const t = moons[s.id].name.toUpperCase(),
          tw = g.measureText(t).width,
          spot = [
            [s.x + off, s.y],
            [s.x - off - tw, s.y],
          ]
        if (strong) spot.push([s.x - tw / 2, s.y + off + font], [s.x - tw / 2, s.y - off - font * 0.6])
        const box = ([x, y]) => [x - 3, y - font, x + tw + 3, y + font * 0.6],
          clear = (b) =>
            b[0] > 4 &&
            b[2] < w - 4 &&
            b[1] > 0 &&
            b[3] < (thin ? hi : h) &&
            !boxes.some((o) => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1])
        const at = spot.find((q) => clear(box(q))) ?? (strong ? spot[0] : null)
        if (!at) return
        boxes.push(box(at))
        g.fillStyle = ink
        g.shadowColor = '#02040b'
        g.shadowBlur = 7
        g.fillText(t, at[0], at[1] + font * 0.36)
        g.shadowBlur = 0
      }
    g.textAlign = 'left'
    boxes.push([me.x - q - 6, me.y - q - 6, me.x + q + 6, me.y + q + 6])
    const back = g.createRadialGradient(me.x, me.y, q * 0.7, me.x, me.y, q * 1.7)
    back.addColorStop(0, '#02040be0')
    back.addColorStop(1, '#02040b00')
    g.fillStyle = back
    g.fillRect(me.x - q * 2, me.y - q * 2, q * 4, q * 4)
    g.drawImage(portrait(this.id), me.x - q, me.y - q, q * 2, q * 2)
    g.strokeStyle = have ? INK[have] : '#ffffffb0'
    g.lineWidth = 2.4
    for (let j = 0; j < 4; j++) {
      g.beginPath()
      g.arc(
        me.x,
        me.y,
        q + 4 + (still ? 0 : Math.sin(now * 0.004)),
        (j * PI) / 2 + 0.3,
        (j * PI) / 2 + PI / 2 - 0.3
      )
      g.stroke()
    }
    if (featured(this.id)) this.mark(me.x, me.y - q - 11, 5)
    text(me, q + 11, 14 * size, '#fff', true)
    const ring = groups[mine].filter((id) => this.passes(id) || id === this.id),
      i = ring.indexOf(this.id)
    const said = new Set([this.id])
    for (const d of [1, -1, 2, -2, 3, -3]) {
      const id = ring[(i + d + ring.length * 3) % ring.length],
        s = spots.find((s) => s.id === id)
      if (!said.has(id) && said.add(id) && s && (s.z >= 0 || Math.hypot(s.x - X, s.y - Y) > R))
        text(s, 14 * size, 10.5 * size, FAMILIES[mine].color)
    }
  }
  mark(x, y, r) {
    const g = this.g
    g.fillStyle = '#ffbd23'
    g.beginPath()
    g.moveTo(x, y - r)
    g.lineTo(x + r, y)
    g.lineTo(x, y + r)
    g.lineTo(x - r, y)
    g.fill()
  }
  paintSky(W, H, w, h, k) {
    const c = document.createElement('canvas')
    c.width = W
    c.height = H
    const g = c.getContext('2d'),
      r = random(41)
    g.scale(k, k)
    g.fillStyle = '#02040b'
    g.fillRect(0, 0, w, h)
    // A faint band of the galaxy, built from soft clouds and fine stars
    const along = (u, v) => [w * (1.05 - u * 1.15) + v * h * 0.42, h * (u * 1.1 - 0.05) + v * h * 0.34]
    for (let i = 0; i < 70; i++) {
      const [x, y] = along(r(), (r() + r() - 1) * 0.6),
        q = h * (0.08 + 0.2 * r()),
        a = g.createRadialGradient(x, y, 0, x, y, q)
      a.addColorStop(0, r() < 0.3 ? '#5a44400f' : '#33406a12')
      a.addColorStop(1, '#33406a00')
      g.fillStyle = a
      g.fillRect(x - q, y - q, q * 2, q * 2)
    }
    const star = (x, y, b) => {
      g.globalAlpha = 0.14 + 0.8 * b
      g.fillStyle = r() < 0.2 ? '#ffd9b0' : r() < 0.3 ? '#b9d2ff' : '#fff'
      const s = 0.55 + 1.15 * b
      g.fillRect(x, y, s, s)
    }
    for (let i = 0; i < 900; i++) star(...along(r(), (r() + r() + r() - 1.5) * 0.7), r() ** 6)
    for (let i = 0; i < 500; i++) star(r() * w, r() * h, r() ** 5)
    return c
  }
}
