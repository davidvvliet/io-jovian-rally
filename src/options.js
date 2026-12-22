// The Controls screen: the keyboard and the pad as metal on the bench, keys to reassign, the moves and the power-ups in one line each
import { icon, key } from './ui.js'
import { ACTIONS, PAD, names, word, cap, FIXED } from './controls.js'
import { KIT } from './kit.js'
import { draw } from './bench.js'
import { forge, pad } from './forge.js'
import { wrap } from './course.js'
const el = (id) => document.getElementById(id)
// The keyboard: code and width in keys. A number alone is a gap
const ROWS = [
  [
    'Escape',
    'Digit1',
    'Digit2',
    'Digit3',
    'Digit4',
    'Digit5',
    'Digit6',
    'Digit7',
    'Digit8',
    'Digit9',
    'Digit0',
    'Minus',
    'Equal',
    ['Backspace', 2],
  ],
  [
    ['Tab', 1.5],
    'KeyQ',
    'KeyW',
    'KeyE',
    'KeyR',
    'KeyT',
    'KeyY',
    'KeyU',
    'KeyI',
    'KeyO',
    'KeyP',
    'BracketLeft',
    'BracketRight',
    ['Backslash', 1.5],
  ],
  [
    ['CapsLock', 1.75],
    'KeyA',
    'KeyS',
    'KeyD',
    'KeyF',
    'KeyG',
    'KeyH',
    'KeyJ',
    'KeyK',
    'KeyL',
    'Semicolon',
    'Quote',
    ['Enter', 2.25],
  ],
  [
    ['ShiftLeft', 2.25],
    'KeyZ',
    'KeyX',
    'KeyC',
    'KeyV',
    'KeyB',
    'KeyN',
    'KeyM',
    'Comma',
    'Period',
    'Slash',
    ['ShiftRight', 2.75],
    0.4,
    1,
    'ArrowUp',
  ],
  [
    ['', 1.25],
    ['', 1.25],
    ['', 1.25],
    ['Space', 6.25],
    ['', 1.25],
    ['', 1.25],
    ['', 1.25],
    ['', 1.25],
    0.4,
    'ArrowLeft',
    'ArrowDown',
    'ArrowRight',
  ],
]
const WIDE = 18.4
// The pad: button or stick, the point on the metal it belongs to, the side its label stands on, how far down, and where the line bends
const SPOTS = [
  [6, [-0.74, 0.8, -0.1], 'l', 5],
  [4, [-0.8, 0.58, 0.08], 'l', 17],
  [8, [-0.2, 0.27, 0.24], 'l', 29, -0.42],
  ['stick', [-0.86, 0.235, 0.42], 'l', 45],
  [14, [-0.45, -0.1, 0.24], 'l', 75, -0.5],
  [7, [0.74, 0.8, -0.1], 'r', 5],
  [5, [0.8, 0.58, 0.08], 'r', 17],
  [9, [0.2, 0.27, 0.24], 'r', 29, 0.42],
  [3, [0.78, 0.42, 0.27], 'r', 41],
  [1, [0.93, 0.235, 0.27], 'r', 53],
  [0, [0.77, 0.04, 0.27], 'r', 65],
  [2, [0.575, 0.18, 0.27], 'r', 80, 0.6],
]
const EYE = 7.2,
  LEAN = 0.3,
  MID = 0.17
// Where a point of the pad lands in the drawing, in the same view as the shader
const project = ([x, y, z], w, h, zoom) => {
  const c = Math.cos(LEAN),
    s = Math.sin(LEAN),
    k = EYE / (EYE + y * s - z * c)
  return [w / 2 + x * k * zoom, h / 2 - ((y * c + z * s) * k - MID) * zoom]
}
const MOVES = [
  ['Fast start', ['gas'], 'Press the gas on 1, not before.'],
  ['Drift', ['drift'], 'Hold it through a bend. Let go on gold for a boost, on blue for a longer one.'],
  ['Snap', ['drift'], 'Let go in the very moment the sparks change colour: the boost hits harder.'],
  [
    'Link',
    ['drift', 'left', 'right'],
    'Flick straight into a drift the other way. It starts part charged, up to three in a row.',
  ],
  ['Boost', ['boost'], 'Five yellow cells fill the tank. Spend it on a straight.'],
  ['Slipshot', ['left', 'right'], 'Draft behind a kart for a second, then pull out: a short surge.'],
  [
    'Tricks',
    ['hop'],
    'Hop after a ramp. On long flights twice for a roll, three times for a spin. Land straight.',
  ],
  ['Clean landing', ['hop'], 'Hop just before the wheels touch, nose along the road, and no speed is lost.'],
  [
    'Side hop',
    ['hop', 'left', 'right'],
    'Hop while steering hard: one kart to the side, past a slug or a vent.',
  ],
  ['Racing line', ['brake'], 'Brake or drift at the amber bars. On Rookie the kart eases off for you.'],
]
export class Options {
  // host: {screen,sound(k),controls,touch,back(),title()}
  constructor(host) {
    this.host = host
    this.page = 0
    this.sel = 0
    this.slot = 0
    this.lit = new Float32Array(16)
    this.open_ = false
    this.pages = [...(host.touch ? ['Touch'] : ['Keyboard']), 'Gamepad', 'Moves', 'Power-ups']
    document.addEventListener('pointermove', (e) => {
      if (!this.open_ || this.busy || e.pointerType !== 'mouse') return
      const row = e.target.closest?.('.cx [data-row]')
      if (row && +row.dataset.row !== this.sel) {
        this.sel = +row.dataset.row
        this.slot = 0
        this.mark()
      }
    })
    addEventListener('resize', () => {
      if (this.open_) requestAnimationFrame(() => this.open_ && this.metal())
    })
  }
  open(page = this.page) {
    this.page = page
    this.sel = 0
    this.slot = 0
    this.busy = false
    this.note = ''
    const { controls, touch } = this.host
    if (!this.host.touch && page === 0 && controls.pad && !this.seen) {
      this.seen = true
      this.page = 1
    }
    const name = this.pages[this.page],
      body = {
        Keyboard: () => this.keyboard(),
        Touch: () => this.fingers(),
        Gamepad: () => this.gamepad(),
        Moves: () => this.moves(),
        'Power-ups': () => this.kit(),
      }[name]()
    this.host.screen(
      'help',
      '<div class="screen cxScreen"><section class="cx ' +
        name.toLowerCase() +
        '" data-metal="plate"><canvas class="cxMetal"></canvas>' +
        '<div class="cxTop"><h1>Controls</h1><div class="cxTabs">' +
        this.pages
          .map(
            (p, i) =>
              '<button data-cmd="cx-page' +
              i +
              '" data-metal="button" data-lit="' +
              (i === this.page ? 0.5 : 0) +
              '"' +
              (i === this.page ? ' class="on"' : '') +
              '>' +
              p +
              '</button>'
          )
          .join('') +
        '</div></div>' +
        body +
        '<div class="cxFoot"><button data-cmd="back">' +
        (controls.pad ? key('B') : touch ? icon('back') : key('Esc')) +
        ' Back</button><span id="cxNote"></span>' +
        (this.page < 2 && name !== 'Touch'
          ? '<button data-cmd="cx-reset" id="cxReset">Standard settings</button>'
          : name === 'Moves'
            ? '<button data-cmd="cx-hints" id="cxHints" role="switch">Hints in the race <b></b></button>'
            : '') +
        '</div></section></div>'
    )
    this.hadPad = !!controls.pad
    this.open_ = true
    this.root = document.querySelector('.cx')
    this.canvas = this.root.querySelector('.cxMetal')
    this.last = ''
    this.root.dataset.n = this.turns = (this.turns || 0) + 1
    this.mark()
    document.fonts?.ready.then(() => this.open_ && this.metal())
    for (const c of this.root.querySelectorAll('canvas[data-kind]')) this.picture(c, 0)
  }
  close() {
    this.open_ = false
    this.busy = false
    this.host.controls.catchKey = this.host.controls.catchPad = null
    this.host.back()
  }
  metal() {
    forge(this.canvas, this.root)
  }
  tell(text = '', bad = false) {
    const n = el('cxNote')
    if (n) {
      n.innerHTML = text
      n.classList.toggle('bad', bad)
    }
  }

  // ---- pages
  keyboard() {
    const c = this.host.controls
    let html = ''
    ROWS.forEach((row, j) => {
      let x = 0
      for (const k of row) {
        const [code, w] = Array.isArray(k) ? k : [k, 1],
          name = c.action(code)
        if (typeof k === 'number') {
          x += k
          continue
        }
        const show = name || !/^(|Tab|CapsLock|Backspace)$/.test(code)
        html +=
          '<b data-metal="key" style="left:' +
          ((x / WIDE) * 100).toFixed(2) +
          '%;top:' +
          j * 20 +
          '%;width:calc(' +
          ((w / WIDE) * 100).toFixed(2) +
          '% - .42rem)"' +
          (code ? ' data-code="' + code + '"' : '') +
          (name ? ' data-cmd="cx-key-' + code + '"' : '') +
          '>' +
          (show ? cap(code) : '') +
          '</b>'
        x += w
      }
    })
    return '<div class="cxBoard" data-metal="bay"><div>' + html + '</div></div>' + this.rows(false)
  }
  gamepad() {
    const c = this.host.controls,
      s = c.set
    const who = (b) =>
      b === 'stick'
        ? 'Steer'
        : b === 14
          ? 'Steer'
          : b === 9
            ? 'Pause'
            : ACTIONS[names.find((a) => c.padKeys[a] === b)]?.[0] || ''
    return (
      '<div class="cxPad"><canvas id="cxPad"></canvas><svg>' +
      SPOTS.map((q) => '<path data-line="' + q[0] + '"/><circle data-line="' + q[0] + '" r="2.6"/>').join(
        ''
      ) +
      '</svg>' +
      SPOTS.map(
        ([b, , side, at]) =>
          '<span class="' +
          side +
          '" data-spot="' +
          b +
          '" data-cmd="cx-spot' +
          b +
          '" style="top:' +
          at +
          '%"><em>' +
          (b === 'stick' ? 'Left stick' : b === 14 ? 'D-pad' : PAD[b]) +
          '</em>' +
          who(b) +
          '</span>'
      ).join('') +
      '</div>' +
      '<div class="cxSide">' +
      this.rows(true) +
      '<label class="cxSlide" data-metal="lens">Steering<input type="range" data-cx="steer" min="0" max="100" step="5" value="' +
      (s.steer ?? 50) +
      '"><output></output></label>' +
      '<button class="cxSwitch" data-cmd="cx-rumble" data-metal="button">Vibration<b></b></button></div>'
    )
  }
  rows(onPad) {
    const c = this.host.controls,
      list = onPad ? names.filter((a) => ACTIONS[a][2] !== undefined) : names
    this.list = list
    return (
      '<div class="cxRows">' +
      list
        .map(
          (a, i) =>
            '<button data-row="' +
            i +
            '" data-cmd="cx-row' +
            i +
            '" data-metal="button"><span>' +
            ACTIONS[a][0] +
            '</span>' +
            (onPad
              ? '<kbd>' + PAD[c.padKeys[a]] + '</kbd>'
              : [0, 1]
                  .map((k) =>
                    c.keys[a][k] || k === 0
                      ? '<kbd data-slot="' + k + '">' + cap(c.keys[a][k]) + '</kbd>'
                      : '<kbd data-slot="1" class="none">+</kbd>'
                  )
                  .join('')) +
            '</button>'
        )
        .join('') +
      (onPad
        ? ''
        : '<div class="cxFixed" data-metal="lens"><span>Pause</span>' +
          key('Esc') +
          '<span>Mute</span>' +
          key('M') +
          '</div>') +
      '</div>'
    )
  }
  fingers() {
    const s = this.host.controls.set
    return (
      '<div class="cxHands"><div data-metal="lens"><h3>Left thumb</h3><p>Slide between the arrows to steer. Lift to go straight.</p></div>' +
      '<div data-metal="lens"><h3>Right thumb</h3><p>Hold Gas. Slide up to Drift and back down to let go. Drift and Hop keep the gas open.</p></div>' +
      '<div data-metal="lens"><h3>Power-up</h3><p>Tap the slot to fire. Hold it and slide away to fire behind you.</p></div>' +
      '<div data-metal="lens"><h3>Brake</h3><p>Hold it to slow down, then to reverse. The button at the top stops the race.</p></div></div>' +
      '<button class="cxSwitch" data-cmd="cx-rumble" data-metal="button">Vibration<b></b></button>'
    )
  }
  cards(list) {
    return (
      '<div class="cxCards">' +
      list
        .map(
          ([title, how, text, kind]) =>
            '<div data-metal="lens"' +
            (kind ? ' class="pic"' : '') +
            '>' +
            (kind ? '<canvas data-kind="' + kind + '"></canvas>' : '') +
            '<h3>' +
            title +
            (this.host.touch ? '' : '<span>' + how + '</span>') +
            '</h3><p>' +
            text +
            '</p></div>'
        )
        .join('') +
      '</div>'
    )
  }
  moves() {
    const c = this.host.controls
    return this.cards(
      MOVES.map(([t, a, x]) => [
        t,
        (c.pad ? a.filter((n) => n !== 'right') : a)
          .map((n) => key(c.pad && n === 'left' ? 'Stick' : c.hint(n)))
          .join(''),
        x,
      ])
    )
  }
  kit() {
    const h = (n) => key(this.host.controls.hint(n))
    return this.cards([
      ...KIT.map((k) => [k.name, '', k.line, k.id]),
      [
        'How to use them',
        this.host.touch ? '' : h('fire') + h('back'),
        this.host.touch
          ? 'Drive through a core to fill the slot. Tap it to fire, slide away from it to fire behind you.'
          : 'Drive through a core, then fire. Look back as you fire and it goes behind you.',
        '',
      ],
    ])
  }
  picture(c, time) {
    const s = Math.min(2, window.devicePixelRatio || 1),
      w = Math.round(c.clientWidth * s)
    if (!w) return
    if (c.width !== w) c.width = c.height = w
    draw(c, 'item', { kind: +c.dataset.kind, plate: 0, heat: 0, time, zoom: w / 1.56, mid: [0, 0] })
  }

  // ---- marks: which row is chosen, which keys belong to it
  mark() {
    const c = this.host.controls,
      name = this.pages[this.page],
      row = this.list?.[this.sel]
    if (name === 'Keyboard' || name === 'Gamepad') {
      this.root.querySelectorAll('[data-row]').forEach((b, i) => {
        const on = i === this.sel
        b.classList.toggle('on', on)
        b.dataset.lit = on ? (this.busy ? 1 : 0.5) : 0
        b.querySelectorAll('kbd').forEach((k, j) =>
          k.classList.toggle('wait', on && this.busy && (name === 'Gamepad' || j === this.slot))
        )
        b.querySelectorAll('kbd').forEach((k, j) =>
          k.classList.toggle('pick', on && !this.busy && name === 'Keyboard' && j === this.slot)
        )
      })
      for (const k of this.root.querySelectorAll('[data-code]')) {
        const a = c.action(k.dataset.code)
        k.dataset.lit = !a ? (FIXED[k.dataset.code] ? 0.12 : 0) : a === row ? 1 : 0.42
        k.classList.toggle('used', !!a)
      }
      for (const s of this.root.querySelectorAll('[data-spot],[data-line]')) {
        const b = s.dataset.spot ?? s.dataset.line
        s.classList.toggle('on', +b === c.padKeys[row])
      }
      if (!this.busy)
        this.tell(
          name === 'Keyboard'
            ? this.host.touch
              ? ''
              : key(c.pad ? 'A' : 'Enter') + ' Change &nbsp; ' + key(c.pad ? 'RB' : 'Tab') + ' Next page'
            : this.host.controls.pad
              ? 'Press ' + key('A') + ', then the new button'
              : 'No gamepad yet. Press a button on it to wake it.'
        )
      const reset = el('cxReset')
      if (reset) reset.hidden = !c.changed
    } else
      this.tell(
        this.host.touch
          ? ''
          : (name === 'Moves' ? key(c.pad ? 'A' : 'Enter') + ' Hints &nbsp; ' : '') +
              key(c.pad ? 'RB' : 'Tab') +
              ' Next page'
      )
    const h = el('cxHints')
    if (h) {
      h.lastChild.textContent = this.host.learn.on ? 'On' : 'Off'
      h.setAttribute('aria-checked', this.host.learn.on)
    }
    const v = this.root.querySelector('.cxSwitch b')
    if (v) v.textContent = c.set.rumble === false ? 'Off' : 'On'
    const o = this.root.querySelector('.cxSlide output')
    if (o) {
      const s = c.set.steer ?? 50
      o.textContent = s < 30 ? 'Calm' : s > 70 ? 'Sharp' : 'Medium'
    }
    this.metal()
  }
  catch() {
    const c = this.host.controls,
      name = this.pages[this.page],
      a = this.list[this.sel]
    if (name === 'Gamepad' && !c.pad) return this.tell('Press a button on the gamepad first.', true)
    this.busy = true
    this.mark()
    this.tell(
      'Press the new ' +
        (name === 'Gamepad' ? 'button' : 'key') +
        ' for <strong>' +
        ACTIONS[a][0] +
        '</strong>. &nbsp;' +
        key('Esc') +
        ' Cancel'
    )
    const end = (problem) => {
      this.busy = false
      c.catchKey = c.catchPad = null
      if (problem) {
        this.mark()
        this.tell(problem, true)
        this.host.sound('select')
        return
      }
      this.host.sound('start')
      const [page, sel, slot] = [this.page, this.sel, this.slot]
      this.open(page)
      this.sel = sel
      this.slot = slot
      this.mark()
    }
    c.catchKey = (code) =>
      code === 'Escape' ? end('Nothing changed.') : name === 'Gamepad' ? 0 : end(c.assign(a, this.slot, code))
    if (name === 'Gamepad') c.catchPad = (b) => end(c.assignPad(a, b))
  }
  command(k) {
    if (!this.open_) return false
    if (k === 'back') {
      this.close()
      return true
    }
    if (k === 'accept' && el('cxHints')) k = 'cx-hints'
    if (k === 'accept') {
      if (this.page < 2 && !(this.host.touch && !this.page)) this.catch()
      return true
    }
    if (!k.startsWith('cx-')) return false
    if (this.busy) return true
    this.host.sound('select')
    const what = k.slice(3),
      c = this.host.controls
    if (what.startsWith('page')) this.open(+what.slice(4))
    else if (what.startsWith('row')) {
      this.sel = +what.slice(3)
      this.slot = this.clicked ?? 0
      this.catch()
    } else if (what.startsWith('key-')) {
      this.sel = this.list.indexOf(c.action(what.slice(4)))
      this.slot = 0
      this.mark()
    } else if (what.startsWith('spot')) {
      const i = this.list.findIndex((a) => c.padKeys[a] === +what.slice(4))
      if (i >= 0) {
        this.sel = i
        this.catch()
      }
    } else if (what === 'rumble') {
      c.set.rumble = c.set.rumble === false
      c.save()
      this.mark()
      c.pulse('burn')
    } else if (what === 'hints') {
      this.host.learn.turn()
      this.mark()
    } else if (what === 'reset') {
      c.defaults()
      this.open()
    }
    return true
  }
  press(code) {
    if (!this.open_) return false
    const n = this.pages.length,
      grid = this.pages[this.page] === 'Keyboard' ? 3 : 1
    if (code === 'Escape') this.close()
    else if (code === 'Tab') {
      this.host.sound('select')
      this.open(wrap(this.page + 1, n))
    } else if (code === 'Enter' || code === 'Space') this.command('accept')
    else if (this.page < 2 && this.list && code.startsWith('Arrow')) {
      const step = { ArrowDown: grid, ArrowUp: -grid, ArrowRight: 1, ArrowLeft: -1 }[code],
        to = this.sel + step
      if (grid > 1 && Math.abs(step) === 1) {
        // Right goes through both keys of an action before it goes on to the next
        if (step > 0 && !this.slot) this.slot = 1
        else if (step < 0 && this.slot) this.slot = 0
        else {
          this.sel = wrap(to, this.list.length)
          this.slot = step > 0 ? 0 : 1
        }
      } else {
        this.sel = to < 0 || to >= this.list.length ? wrap(to, this.list.length) : to
      }
      this.host.sound('select')
      this.mark()
    } else if (code.startsWith('Arrow') && !code.endsWith('Up') && !code.endsWith('Down')) {
      this.host.sound('select')
      this.open(wrap(this.page + (code === 'ArrowRight' ? 1 : -1), n))
    }
    return true
  }
  slide(e) {
    if (e.target.dataset.cx !== 'steer') return false
    this.host.controls.set.steer = e.target.valueAsNumber
    this.host.controls.save()
    this.mark()
    return true
  }
  // A line from each label to its button
  lines(w, h, zoom) {
    for (const [b, p, side, at, bend] of SPOTS) {
      const [x, y] = project(p, w, h, zoom),
        out = side === 'l' ? -1 : 1,
        ly = Math.round((at / 100) * h + this.root.querySelector('.cxPad span').offsetHeight * 0.46) + 0.5
      const ex =
          bend === undefined
            ? x + out * Math.min(Math.abs(ly - y), zoom * 0.5)
            : project([bend, 0, 0], w, h, zoom)[0],
        edge = side === 'l' ? 0 : w
      const [path, dot] = this.root.querySelectorAll('[data-line="' + b + '"]')
      path.setAttribute(
        'd',
        'M' + x.toFixed(1) + ' ' + y.toFixed(1) + 'L' + ex.toFixed(1) + ' ' + ly + 'H' + edge
      )
      dot.setAttribute('cx', x)
      dot.setAttribute('cy', y)
    }
  }
  // Once a frame while it is open: the drawing answers the real pad, the power-ups turn
  frame(now) {
    if (!this.open_) return
    this.count = (this.count || 0) + 1
    const name = this.pages[this.page],
      has = !!this.host.controls.pad
    if (has !== this.hadPad) {
      this.hadPad = has
      if (!this.busy && name !== 'Gamepad') {
        const [sel, slot] = [this.sel, this.slot]
        this.open()
        this.sel = sel
        this.slot = slot
        this.mark()
      } else if (!this.busy) this.mark()
    }
    if (name === 'Power-ups') {
      const all = this.root.querySelectorAll('canvas[data-kind]')
      if (all.length) this.picture(all[this.count % all.length], (now / 1000) % 1000)
      return
    }
    if (name === 'Keyboard') {
      const held = [...this.host.controls.held].join()
      if (held !== this.last) {
        this.last = held
        for (const k of this.root.querySelectorAll('[data-code]'))
          k.classList.toggle('down', this.host.controls.held.has(k.dataset.code))
        this.metal()
      }
      return
    }
    if (name !== 'Gamepad') return
    const c = this.host.controls,
      p = c.pad,
      canvas = el('cxPad'),
      s = Math.min(2, window.devicePixelRatio || 1),
      w = Math.round(canvas.clientWidth * s),
      h = Math.round(canvas.clientHeight * s)
    const row = c.padKeys[this.list[this.sel]],
      ax = (i) => (p ? Math.round((p.axes[i] || 0) * 20) / 20 : 0)
    for (let i = 0; i < 16; i++) this.lit[i] = p?.buttons[i]?.pressed ? 1 : i === row ? 0.8 : 0
    const pull = [6, 7].map((i) => (p ? p.buttons[i]?.value || +!!p.buttons[i]?.pressed : 0))
    const sticks = [ax(0), -ax(1), ax(2), -ax(3)],
      state = [...this.lit, ...sticks, ...pull.map((v) => v.toFixed(1)), w, h].join()
    if (state === this.last || !w) return
    this.last = state
    const zoom = Math.min(w / 4.15, h / 2.72)
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w
      canvas.height = h
    }
    if (this.fitted !== w + ',' + h + this.root.dataset.n) {
      this.fitted = w + ',' + h + this.root.dataset.n
      this.lines(w / s, h / s, zoom / s)
    }
    pad(canvas, { lit: this.lit, sticks: new Float32Array(sticks), pull, zoom, mid: [0, MID], time: 0 })
  }
}
