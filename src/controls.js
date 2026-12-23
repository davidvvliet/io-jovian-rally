// Everything a hand can do to the game: keys that can be reassigned, a gamepad with the standard mapping, fingers, and the
// answer in the other direction, vibration. The race asks read() once per tick; menus still get key codes through press().
// Keys and fingers give exactly 0 and 1 (steering -1, 0, 1). Only a pad gives anything between.
import { icon } from './ui.js'
import { clamp } from './mesh.js'
// action: words, its keys, its pad button. The order is the order of the Controls screen
export const ACTIONS = {
  gas: ['Accelerate', ['KeyW', 'ArrowUp'], 7],
  brake: ['Brake, reverse', ['KeyS', 'ArrowDown'], 6],
  left: ['Steer left', ['KeyA', 'ArrowLeft']],
  right: ['Steer right', ['KeyD', 'ArrowRight']],
  drift: ['Drift', ['ShiftLeft', 'ShiftRight'], 2],
  hop: ['Hop, tricks', ['Space'], 0],
  boost: ['Boost', ['KeyE'], 1],
  fire: ['Power-up', ['KeyF'], 5],
  back: ['Look back', ['KeyQ'], 4],
  reset: ['Back on the road', ['KeyR'], 8],
  ghost: ['Switch ghost', ['KeyG'], 3],
}
// Keys that keep their meaning everywhere
export const FIXED = { Escape: 'Pause', KeyP: 'Pause', KeyM: 'Mute' }
export const names = Object.keys(ACTIONS)
// The buttons under the thumbs keep these names, whatever the keyboard does
const FINGERS = {
  ArrowUp: 'gas',
  ArrowDown: 'brake',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ShiftLeft: 'drift',
  Space: 'hop',
  KeyE: 'boost',
}
export const PAD = [
  'A',
  'B',
  'X',
  'Y',
  'LB',
  'RB',
  'LT',
  'RT',
  'View',
  'Start',
  'L3',
  'R3',
  'Up',
  'Down',
  'Left',
  'Right',
]
const WORDS = {
  Space: 'Space',
  ShiftLeft: 'Shift',
  ShiftRight: 'R Shift',
  Enter: 'Enter',
  Tab: 'Tab',
  Backspace: 'Bksp',
  Escape: 'Esc',
  Delete: 'Del',
  Insert: 'Ins',
  PageUp: 'PgUp',
  PageDown: 'PgDn',
}
const SIGNS = {
  Backquote: '`',
  Minus: '-',
  Equal: '=',
  BracketLeft: '[',
  BracketRight: ']',
  Backslash: '\\',
  Semicolon: ';',
  Quote: "'",
  Comma: ',',
  Period: '.',
  Slash: '/',
  IntlBackslash: '<',
}
const ARROWS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' }
let layout = null
try {
  navigator.keyboard
    ?.getLayoutMap?.()
    .then((m) => {
      layout = m
    })
    .catch(() => {})
} catch {}
// What is printed on that key on this keyboard: a Z where a German keyboard has its Z
export function word(code = '') {
  if (WORDS[code]) return WORDS[code]
  const own = layout?.get(code)?.trim()
  return own ? own.toUpperCase() : SIGNS[code] || code.replace(/^(Key|Digit)/, '').replace(/^Numpad/, 'Num ')
}
export const cap = (code) =>
  ARROWS[code] ? icon(ARROWS[code]) : word(code).replace(/[&<>]/g, (c) => '&#' + c.charCodeAt(0) + ';')
// Short pulses. They expire on their own, even when a pad disconnects or the tab loses focus
const pulses = {
  boost: [260, 0.85, 0.75],
  tone: [60, 0.12, 0.42],
  launch: [320, 0.9, 0.6],
  crash: [210, 1, 0.7],
  bump: [90, 0.55, 0.45],
  land: [120, 0.6, 0.25],
  link: [70, 0.2, 0.5],
  lap: [140, 0.2, 0.3],
  erupt: [320, 0.54, 0.16],
  leap: [115, 0.19, 0.42],
  bomb: [175, 0.44, 0.67],
  touchdown: [190, 0.71, 0.28],
  fracture: [185, 0.28, 0.47],
  calve: [290, 0.36, 0.11],
  storm: [185, 0.15, 0.42],
  induction: [320, 0.08, 0.53],
  impact: [330, 0.65, 0.3],
  snap: [70, 0.1, 0.6],
  slipshot: [110, 0.12, 0.4],
  heavy: [230, 0.75, 0.2],
  clean: [60, 0.05, 0.45],
  strain: [260, 0.22, 0.05],
  horn: [420, 0.3, 0.04],
  drop: [200, 0.1, 0.5],
  splash: [300, 0.95, 0.7],
  upwell: [240, 0.45, 0.55],
  gasp: [520, 0.75, 0.9],
  column: [460, 1, 1],
  item: [60, 0.05, 0.5],
  slug: [90, 0.6, 0.3],
  parry: [150, 0.5, 0.7],
  block: [170, 0.6, 0.5],
  ride: [220, 0.5, 0.4],
  tow: [120, 0.4, 0.2],
  cut: [90, 0.1, 0.6],
  vent: [190, 0.6, 0.15],
  field: [280, 0.1, 0.45],
  well: [420, 0.5, 0.1],
  sling: [200, 0.25, 0.5],
  burn: [420, 0.6, 0.35],
  mark: [130, 0.05, 0.55],
  struck: [330, 0.9, 0.5],
  dodge: [80, 0.1, 0.5],
}
const reducedMotion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)') ?? { matches: false } // tests load this without a browser

export class Controls {
  // driving(): is the race on. press(code): a key for the menus and the fixed keys. act(name): one press of an action while driving.
  // wake(): any sign of life, for the sound. tabs(): does the Tab key belong to the game now
  constructor(host) {
    Object.assign(this, host)
    this.held = new Set()
    this.fingers = new Map()
    this.pressed = new Set()
    this.pad = null
    this.buttons = []
    this.catchKey = this.catchPad = null
    this.tilt = ''
    this.again = 0
    this.input = { gas: false, brake: false, steer: 0, drift: false, back: false, assist: false }
    this.load()
    document.addEventListener('keydown', (e) => this.down(e))
    document.addEventListener('keyup', (e) => this.held.delete(e.code))
  }
  get set() {
    return (this.prefs.controls ??= {})
  }
  load() {
    const own = this.prefs.controls?.keys || {},
      pad = this.prefs.controls?.pad || {}
    this.keys = {}
    this.padKeys = {}
    for (const a of names) {
      const k = own[a]
      this.keys[a] =
        Array.isArray(k) && k.length && k.every((c) => typeof c === 'string')
          ? k.slice(0, 2)
          : [...ACTIONS[a][1]]
      this.padKeys[a] = Number.isInteger(pad[a]) ? pad[a] : ACTIONS[a][2]
    }
    this.index()
  }
  index() {
    this.byKey = new Map()
    for (const a of names) for (const c of this.keys[a]) this.byKey.set(c, a)
  }
  action(code) {
    return this.byKey.get(code) || ''
  }
  // Only what differs from the standard is kept
  store() {
    const s = this.set,
      keys = {},
      pad = {}
    for (const a of names) {
      if (this.keys[a].join() !== ACTIONS[a][1].join()) keys[a] = this.keys[a]
      if (this.padKeys[a] !== ACTIONS[a][2]) pad[a] = this.padKeys[a]
    }
    s.keys = keys
    s.pad = pad
    this.index()
    this.save()
  }
  get changed() {
    const s = this.set
    return !!(
      Object.keys(s.keys || {}).length ||
      Object.keys(s.pad || {}).length ||
      (s.steer ?? 50) !== 50 ||
      s.rumble === false
    )
  }
  defaults() {
    delete this.prefs.controls
    this.load()
    this.save()
  }
  // Give a key to an action. A key that is taken changes places, so that no action is ever left without one. Returns what went wrong, or ''
  assign(name, slot, code) {
    if (!code || /^(Control|Meta|Alt|OS|F\d|Caps|Fn|Context|Unidentified)/.test(code))
      return 'The browser needs that key. Try another.'
    if (FIXED[code]) return word(code) + ' stays ' + FIXED[code] + '. Try another.'
    const mine = this.keys[name],
      old = mine[slot],
      other = this.action(code)
    if (old === code) return ''
    if (other === name) mine.reverse()
    else {
      if (other) {
        const theirs = this.keys[other],
          at = theirs.indexOf(code)
        if (old) theirs[at] = old
        else if (theirs.length > 1) theirs.splice(at, 1)
        else return word(code) + ' is the only key for ' + ACTIONS[other][0] + '.'
      }
      mine[Math.min(slot, mine.length)] = code
    }
    this.store()
    return ''
  }
  assignPad(name, button) {
    if (button === 9) return 'Start always pauses.'
    if (button > 11) return 'The d-pad always steers.'
    if (this.padKeys[name] === undefined) return ''
    const other = names.find((a) => this.padKeys[a] === button)
    if (other && other !== name) this.padKeys[other] = this.padKeys[name]
    this.padKeys[name] = button
    this.store()
    return ''
  }
  // What to press for an action, as the inside of a key cap: the pad's button once a pad is in use
  hint(name) {
    return this.pad && this.padKeys[name] !== undefined ? PAD[this.padKeys[name]] : cap(this.keys[name][0])
  }

  down(e) {
    if (this.catchKey) {
      e.preventDefault()
      if (!e.repeat) this.catchKey(e.code)
      return
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return
    if (e.target.type === 'range' && !['Escape', 'Enter', 'Tab', 'ArrowUp', 'ArrowDown'].includes(e.code))
      return
    const name = this.driving() ? this.action(e.code) : ''
    if (
      name ||
      ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Enter'].includes(e.code) ||
      (e.code === 'Tab' && this.tabs())
    )
      e.preventDefault()
    if (e.repeat || this.held.has(e.code)) return
    this.wake()
    this.held.add(e.code)
    if (name) this.act(name)
    else this.press(e.code)
  }
  // Capture the finger, but let it roll onto another control without lifting.
  // Keep touch separate so releasing a key can't cancel a second input.
  finger(id, btn) {
    const prev = this.fingers.get(id)
    if (prev === btn) return
    if (btn) this.fingers.set(id, btn)
    else this.fingers.delete(id)
    if (prev) {
      let active = false
      for (const other of this.fingers.values()) if (other === prev) active = true
      if (!active) {
        this.pressed.delete(FINGERS[prev.dataset.hold])
        prev.classList.remove('held')
      }
    }
    if (btn) {
      btn.classList.add('held')
      const name = FINGERS[btn.dataset.hold]
      if (!this.pressed.has(name)) this.act(name)
      this.pressed.add(name)
    }
  }
  lift() {
    for (const btn of this.fingers.values()) btn.classList.remove('held')
    this.fingers.clear()
    this.pressed.clear()
  }
  is(name) {
    for (const c of this.keys[name]) if (this.held.has(c)) return true
    return this.pressed.has(name)
  }
  button(name) {
    return !!this.pad?.buttons[this.padKeys[name]]?.pressed
  }
  // How far a trigger is pulled, 0 to 1, with a little play at both ends. A plain button gives 1
  pull(name) {
    const b = this.pad?.buttons[this.padKeys[name]]
    return b ? clamp(((b.value || (b.pressed ? 1 : 0)) - 0.06) / 0.86) : 0
  }
  // Full lock is always at the end of the stick. The setting, 0 to 100, decides how early it comes
  stick() {
    const x = this.pad?.axes[0] || 0,
      a = clamp((Math.abs(x) - 0.13) / 0.83)
    if (!a) return (this.pad?.buttons[15]?.pressed ? 1 : 0) - (this.pad?.buttons[14]?.pressed ? 1 : 0)
    return Math.sign(x) * a ** (1.9 - 0.012 * (this.prefs.controls?.steer ?? 50))
  }
  // The state of the hands for this tick. One object, always the same
  read() {
    const i = this.input
    i.gas = this.is('gas') || this.pull('gas')
    i.brake = this.is('brake') || this.pull('brake')
    i.steer = (this.is('right') ? 1 : 0) - (this.is('left') ? 1 : 0) || this.stick()
    i.drift = this.is('drift') || this.button('drift')
    i.back = this.is('back') || this.button('back')
    // A thumb on Drift, Hop or Boost has left the gas: keep it open
    i.assist = !i.brake && (this.pressed.has('drift') || this.pressed.has('hop') || this.pressed.has('boost'))
    return i
  }
  poll(now) {
    let pad = null
    try {
      for (const p of navigator.getGamepads?.() || [])
        if (p && (!pad || (p.mapping === 'standard' && pad.mapping !== 'standard'))) pad = p
    } catch {}
    this.pad = pad
    if (!pad) {
      this.buttons = []
      this.tilt = ''
      return
    }
    const down = pad.buttons.map((b) => b.pressed),
      was = this.buttons,
      fresh = (i) => down[i] && !was[i]
    this.buttons = down
    if (this.catchPad) {
      const i = down.findIndex((_, k) => fresh(k))
      if (i >= 0) this.catchPad(i)
      return
    }
    if (this.driving()) {
      this.tilt = ''
      if (fresh(9)) return this.press('Escape')
      for (const a of names) if (fresh(this.padKeys[a])) this.act(a)
      return
    }
    for (const [i, k] of [
      [0, 'Enter'],
      [1, 'Escape'],
      [9, 'Escape'],
      [12, 'ArrowUp'],
      [13, 'ArrowDown'],
      [14, 'ArrowLeft'],
      [15, 'ArrowRight'],
      [5, 'Tab'],
      [2, 'KeyU'],
      [6, 'BracketLeft'],
      [7, 'BracketRight'],
    ])
      if (fresh(i)) return this.press(k)
    // The left stick walks through a menu, and goes on walking while it is held
    const [x = 0, y = 0] = pad.axes,
      tilt =
        Math.max(Math.abs(x), Math.abs(y)) < 0.55
          ? ''
          : Math.abs(x) > Math.abs(y)
            ? x > 0
              ? 'ArrowRight'
              : 'ArrowLeft'
            : y > 0
              ? 'ArrowDown'
              : 'ArrowUp'
    const first = tilt !== this.tilt
    if (tilt && (first || now > this.again)) {
      this.again = now + (first ? 420 : 130)
      this.press(tilt)
    }
    this.tilt = tilt
  }
  // What goes on under the wheels, a little at a time and only while nothing bigger speaks. Two motors, 0..1
  hum(strong, weak) {
    const now = performance.now(),
      motor = this.pad?.vibrationActuator
    if (
      strong + weak < 0.03 ||
      now < (this.quiet || 0) ||
      !motor?.playEffect ||
      this.prefs.controls?.rumble === false ||
      reducedMotion.matches
    )
      return
    this.quiet = now + 75
    try {
      motor
        .playEffect('dual-rumble', {
          duration: 110,
          strongMagnitude: clamp(strong),
          weakMagnitude: clamp(weak),
        })
        ?.catch(() => {})
    } catch {}
  }
  pulse(cue, strength = 1) {
    const p = pulses[cue],
      motor = this.pad?.vibrationActuator
    if (!p || this.prefs.controls?.rumble === false || reducedMotion.matches) return
    const k =
      cue === 'crash' || cue === 'bump'
        ? 0.35 + 0.65 * clamp(strength)
        : cue === 'tone' && strength > 1
          ? 1.8
          : 1
    const duration = p[0],
      strongMagnitude = clamp(p[1] * k),
      weakMagnitude = clamp(p[2] * k)
    this.quiet = performance.now() + duration
    try {
      if (motor?.playEffect)
        motor.playEffect('dual-rumble', { duration, strongMagnitude, weakMagnitude })?.catch(() => {})
      else if (!this.pad && this.touch)
        navigator.vibrate?.(Math.round(duration * 0.35 * Math.max(strongMagnitude, weakMagnitude)))
    } catch {} // Some browsers expose the actuator without dual-rumble support.
  }
}
