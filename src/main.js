import { modes as graphicsModes } from './graphics.js'
import { Course, moons, registerRuns, STEP, wrap } from './course.js'
import { bonusData } from './bonus.js'
import { View } from './view.js'
import { Race } from './physics.js'
import { Sound } from './audio.js'
import { Tape, recordVersion } from './ghost.js'
import { warmSmoke } from './blast.js'
import { Hud, icon, key, el, place, format, diagram } from './ui.js'
import { clamp } from './mesh.js'
import { Finale, podium, preparePodium } from './finale.js'
import { Garage, KARTS, choose, player } from './garage.js'
import { CUPS, cupScreen, recordCup } from './cups.js'
import { MoonMap } from './moonmap.js'
import { haunt, warm } from './works.js'
import { news, wear } from './liveries.js'
import { earn, medalRow, medalLine, medalCount, present } from './medals.js'
registerRuns(bonusData)
const menu = el('menu'),
  utility = el('utility'),
  hud = el('hud')
const sound = new Sound(),
  held = new Set()
const touch = matchMedia('(pointer:coarse)').matches
const fingers = new Map(),
  pressed = new Set()
let prefs = { music: 80, effects: 100, muted: false, level: 1, records: {}, cups: {} }
try {
  Object.assign(prefs, JSON.parse(localStorage.getItem('io-v1') || '{}'))
} catch {}
const save = () => {
  try {
    localStorage.setItem('io-v1', JSON.stringify(prefs))
  } catch {}
}
sound.mute(prefs.muted)
choose(prefs.kart)
wear(prefs)
function applyMix() {
  sound.balance(prefs.music / 100, prefs.effects / 100)
}
applyMix()
function sliders() {
  return (
    '<div class="mix">' +
    ['music', 'effects']
      .map(
        (name) =>
          '<label>' +
          name +
          '<input type="range" data-volume="' +
          name +
          '" min="0" max="100" step="5" value="' +
          prefs[name] +
          '"><output>' +
          prefs[name] +
          '%</output></label>'
      )
      .join('') +
    '</div>'
  )
}
menu.addEventListener('input', (e) => {
  const name = e.target.dataset.volume
  if (!name) return
  prefs[name] = e.target.valueAsNumber
  e.target.nextElementSibling.value = prefs[name] + '%'
  applyMix()
  save()
})
let view
try {
  view = new View(el('display'))
} catch (error) {
  menu.innerHTML =
    '<div class="screen"><div class="panel"><h2>WebGL 2 unavailable</h2><p class="help">Open Io in a browser with hardware acceleration enabled.</p></div></div>'
  throw error
}

view.graphics.set(prefs.graphics)
let state = 'home',
  mode = 'race',
  id = 0,
  course,
  grand = null,
  score = [],
  race,
  overlay
let boost = false,
  launch = false,
  wasGas = false
let sel = 0,
  tab = 0,
  shown = -1,
  jump = false,
  previous,
  acc = 0,
  worldTime = 0,
  count = 0,
  after
let round = 0,
  cupAt = 0,
  garage
const levels = ['Rookie', 'Sport', 'Pro', 'Expert']
const sounds = (k) => {
  sound.unlock()
  sound.fx(k)
}
const button = (task, text, attr = '') => '<button data-cmd="' + task + '" ' + attr + '>' + text + '</button>'
const action = (cmd, svg, text, on = false) =>
  button(cmd, '<span>' + icon(svg) + text + '</span>', 'class="action' + (on ? ' on' : '') + '"')
const tool = (cmd, svg, label) =>
  button(cmd, icon(svg), 'class="tool" title="' + label + '" aria-label="' + label + '"')
const backBtn = () => button('back', (touch ? icon('back') : key('Esc')) + ' Back')
function tools() {
  utility.innerHTML =
    (touch && state === 'drive' ? tool('pause', 'pause', 'Pause') : '') +
    (state !== 'drive'
      ? tool('mute', prefs.muted ? 'mute' : 'sound', prefs.muted ? 'Enable sound (M)' : 'Mute (M)') +
        (document.fullscreenEnabled ? tool('full', 'screen', 'Fullscreen (F)') : '')
      : '')
}
function screen(s, html, selected = 0) {
  if (s !== 'drive' && fingers.size) {
    for (const btn of fingers.values()) btn.classList.remove('held')
    fingers.clear()
    pressed.clear()
  }
  state = s
  sel = selected
  menu.innerHTML = html
  const list = menu.querySelectorAll('.action')
  if (list.length) list[sel]?.classList.add('on')
  hud.hidden = s !== 'drive'
  if (s === 'pick') view.sky.warm(() => state === 'pick' || state === 'home' || state === 'map')
  tools()
}
function background(idx = 0, preview = false) {
  if (shown === idx && view.preview === preview) return
  shown = idx
  course = preview && idx === 0 && view.readyIo ? view.readyIo.course : new Course(idx)
  view.load(course, null, preview)
  view.draw(worldTime, 0)
}
function home(target = 0) {
  grand = null
  race = null
  background(0)
  sound.mode('title')
  sound.warm()
  warmSmoke(() => state === 'home' || (state === 'pick' && id === 0))
  screen(
    'home',
    '<div class="home"><div class="logo">' +
      el('brand').innerHTML +
      '</div><div class="menuList">' +
      action('race', 'flag', 'Single race') +
      action('prix', 'cup', 'Grand Prix') +
      action('trial', 'clock', 'Time trial') +
      '</div></div><div class="footer">' +
      button('advance', key(icon('up')) + key(icon('down')) + ' Navigate', 'class="keys"') +
      button('accept', key('Enter') + ' Select', 'class="keys"') +
      button('help', icon('pad') + ' Controls') +
      button('audio', icon('sound') + ' Audio') +
      '</div>',
    target
  )
}
function panel(label, title, body, wide = false) {
  return (
    '<div class="screen"><div class="panel' +
    (wide ? ' wide' : '') +
    '"><div class="head">' +
    label +
    '</div><h1>' +
    title +
    '</h1>' +
    body +
    '</div></div>'
  )
}
garage = new Garage({
  view,
  touch,
  screen,
  prefs,
  sound: (k) => sounds(k),
  save(k) {
    prefs.kart = k
    save()
  },
})
const openGarage = (head, back, go) => (
  mode === 'trial' && warm(prefs, id),
  garage.open({ head, go: state === 'pick' && mode === 'trial' ? 'Start trial' : 'Race', back, start: go })
)
const map = new MoonMap({ screen, touch, sound: (k) => sounds(k) })
const openMap = () =>
  map.open({
    id,
    prefs,
    head:
      (mode === 'race' ? 'Single race' : 'Time trial') +
      ' • ' +
      medalCount(prefs) +
      ' / ' +
      moons.length +
      ' medals',
    best: (i) => {
      const t = prefs.records[recordKey(i)]
      return t && format(t)
    },
    back: () => pick(0),
    level:
      mode === 'race' &&
      ((d) => {
        if (d) {
          prefs.level = wrap(prefs.level + d, levels.length)
          save()
        }
        return levels[prefs.level]
      }),
    go(k) {
      id = k
      tab = 2
      background(k, true)
      openGarage(moons[k].name, () => pick(k), start)
    },
  })
let returnTo
function instructions() {
  returnTo = { s: state, pos: sel }
  screen(
    'help',
    panel(
      KARTS[player()].name + ' ' + KARTS[player()].num,
      'Controls',
      '<div class="help">' +
        (touch
          ? '<p><strong>Left thumb</strong> · Slide between the arrows to steer. Lift to straighten.</p>' +
            '<p><strong>Right thumb</strong> · Hold Gas. Slide up to Drift and back to Gas to release. Drift and Hop keep the throttle open.</p>' +
            '<p>Hold Brake to slow down and reverse. Tap the pause button to stop the race.</p>'
          : [
              ['Accelerate / brake & reverse', 'W / S', '↑ / ↓'],
              ['Steer', 'A / D', '← / →'],
              ['Hold to drift through a turn', 'Shift'],
              ['Thruster hop', 'Space'],
              ['Look back / time trial ghost', 'Q / G'],
              ['Reset to track', 'R'],
              ['Pause / mute / fullscreen', 'Esc / M / F'],
            ]
              .map(
                ([k, ...v]) => '<div><span>' + k + '</span><span>' + v.map(key).join(' ') + '</span></div>'
              )
              .join('')) +
        '<p>Press gas on <strong>1</strong> for a fast start. Brake or drift at the <strong>amber bars</strong>. Rookie eases off for you. Release a drift on gold sparks for a boost or blue for a longer burst.</p>' +
        '<p>Bank <strong>5 yellow cells</strong> and ' +
        (touch ? 'tap Boost' : 'press ' + key('E')) +
        ' to spend them. After a blue ramp, ' +
        (touch ? 'tap Hop' : 'press Space') +
        ' in the air to earn a landing boost.</p>' +
        (touch
          ? ''
          : '<p class="dim">Gamepad · Left stick to steer, RT to drive, LT to brake, X to drift, A to hop or trick, B to boost, Start to pause.</p>') +
        '</div>' +
        action('back', 'back', 'Back'),
      true
    )
  )
}
const difficulty = () =>
  '<div class="choice"><span>Difficulty</span>' +
  button('easier', icon('left'), 'aria-label="Lower difficulty"') +
  '<b>' +
  levels[prefs.level] +
  '</b>' +
  button('harder', icon('right'), 'aria-label="Raise difficulty"') +
  '</div>'
function championship() {
  background(CUPS[cupAt].courses[0], true)
  screen(
    'prix',
    cupScreen(prefs, cupAt, {
      level: prefs.level,
      difficulty: difficulty(),
      action: action('startCup', 'flag', 'Choose kart'),
      back: backBtn(),
    })
  )
}
function pick(next = id) {
  id = next
  tab = id < 4 ? 0 : id < 7 ? 1 : 2
  if (tab === 2) return openMap()
  const m = moons[id]
  background(id, true)
  const n = tab === 0 ? 0 : 4,
    end = tab === 0 ? 4 : 7
  const items = moons
    .slice(n, end)
    .map((q, i) =>
      button(
        'pick' + (n + i),
        diagram(n + i === id ? course : new Course(n + i), n + i === id ? '#141e2a' : '#99b2da') +
          '<span><small>' +
          q.name +
          '</small>' +
          q.track +
          '</span><em>0' +
          (i + 1) +
          '</em>',
        'class="selectable' + (n + i === id ? ' on' : '') + '"'
      )
    )
    .join('')
  screen(
    'pick',
    '<section class="courses"><div class="head">' +
      (mode === 'race' ? 'Single race' : 'Time trial') +
      ' • ' +
      medalCount(prefs) +
      ' / ' +
      moons.length +
      ' medals</div><h1>Select course</h1>' +
      '<div class="tabs">' +
      ['Circuits', 'Bonus runs', 'Small moons']
        .map((label, i) => button('tab' + i, label, i === tab ? 'class="active"' : ''))
        .join('') +
      '</div>' +
      '<div class="tabItems">' +
      items +
      '</div>' +
      '<div class="details"><span>' +
      (course.len / 1000).toFixed(2) +
      ' KM &nbsp; / &nbsp; ' +
      (id <= 3 ? '3 LAPS' : '1 LAP') +
      '</span><span>Best &nbsp;' +
      (prefs.records[recordKey()] ? format(prefs.records[recordKey()]) : '—') +
      '</span></div>' +
      medalRow(prefs, id) +
      (mode === 'trial'
        ? '<p class="trialtip">Race your own ghost. Gold unlocks the works ghost. Press G to switch.</p>'
        : difficulty()) +
      '<div class="menuList">' +
      action('start', 'play', 'Choose kart') +
      '</div></section>' +
      '<div class="route">' +
      diagram(course) +
      '<div class="head">' +
      (m.sat ? m.sat.km.toLocaleString('en-US') + ' km from Jupiter' : m.name) +
      '</div><h2>' +
      (m.sat ? m.name : m.track) +
      '</h2></div>' +
      '<div class="footer">' +
      backBtn() +
      button('nextTab', key('Tab') + ' Series', 'class="keys"') +
      '</div>'
  )
}
function recordKey(i = id) {
  return mode + '-' + i + '-r' + recordVersion(i)
}
const courseName = () => (course.data.sat ? course.data.name : course.data.track)
// Short pulses for the final lap expire
// on their own, even when a pad disconnects or the tab loses focus.
const pulses = {
  erupt: [320, 0.54, 0.16],
  leap: [115, 0.19, 0.42],
  bomb: [175, 0.44, 0.67],
  touchdown: [190, 0.71, 0.28],
  fracture: [185, 0.28, 0.47],
  calve: [290, 0.36, 0.11],
  storm: [185, 0.15, 0.42],
  induction: [320, 0.08, 0.53],
  impact: [330, 0.65, 0.3],
}
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
function pulse(cue) {
  const motor = pad?.vibrationActuator
  if (!motor?.playEffect || reducedMotion.matches) return
  const [duration, strongMagnitude, weakMagnitude] = pulses[cue]
  try {
    motor.playEffect('dual-rumble', { duration, strongMagnitude, weakMagnitude })?.catch(() => {})
  } catch {} // Some browsers expose the actuator without dual-rumble support.
}
function gameEvent(k, label, strength) {
  if (k === 'lap' && race.laps > 1 && race.player.lap === race.laps) sound.finalLap()
  if (k === 'lap' || k === 'crash' || k === 'diversion' || label === 'Super drift') overlay.note(label, k)
  const cue =
    k === 'crash' && label === 'Lava bomb' ? 'bomb' : k === 'land' && strength === 2 ? 'touchdown' : k
  if (pulses[cue]) pulse(cue)
  view.event(k, strength)
  sound.fx(cue, strength)
}
function start() {
  shown = -1
  course = view.preview && view.c.id === id ? view.c : new Course(id)
  race = new Race(
    course,
    mode,
    prefs.level,
    gameEvent,
    __TEST__ ? 932 : Math.floor(Math.random() * 999999),
    KARTS[player()].tune
  )
  if (mode === 'trial') {
    race.tape = new Tape(course)
    race.tape.kart = prefs.tapes?.[id]
    haunt(race.tape, prefs, id)
    race.tape.record(race.player)
  }
  view.load(course, race)
  overlay = new Hud(race, touch)
  if (race.rookie && course.road.data?.turns && !prefs.rookieTip) {
    overlay.rookieTip = true
    prefs.rookieTip = true
    save()
  }
  count = race.count = 3
  jump = boost = launch = wasGas = false
  sound.grid(player())
  sound.mode('drive', [0, 1, 2, 2, 1, 0, 2][id] ?? id % 3, id)
  screen('drive', '')
  overlay.update(count)
  view.draw(worldTime, 0)
  acc = 0
  previous = performance.now()
}
function pause() {
  if (state !== 'drive') return
  held.clear()
  jump = boost = launch = wasGas = false
  sound.mode('pause')
  screen(
    'pause',
    panel(
      courseName(),
      'Paused',
      '<div class="menuList">' +
        action('resume', 'play', 'Resume') +
        action('start', 'restart', 'Restart race') +
        action('help', 'pad', 'Controls') +
        action('quit', 'home', grand ? 'Leave cup' : 'Select course') +
        '</div>' +
        action('graphics', 'screen', 'Graphics <b>' + view.graphics.mode + '</b>') +
        sliders()
    )
  )
}
function resume() {
  count = race.count = 3
  race.armed = false
  acc = 0
  overlay.update(count)
  previous = performance.now()
  sound.mode('drive', [0, 1, 2, 2, 1, 0, 2][id] ?? id % 3, id)
  screen('drive', '')
}
function finish() {
  const r = race,
    trial = mode === 'trial',
    pb = prefs.records[recordKey()]
  const best = !pb || pb > r.time
  if (best) {
    prefs.records[recordKey()] = r.time
    if (race.tape) {
      race.tape.save()
      ;(prefs.tapes ??= {})[id] = player()
    }
  }
  const first = !medalCount(prefs),
    got = earn(prefs, id, r.time, r.rookie)
  save()
  new Finale(view, r)
  screen('finish', view.shot.card)
  after = () => {
    sound.mode('pause')
    // Run the remaining competitors to the flag without rendering. That makes
    // cup ties and per-driver times depend on the entire race.
    for (let k = 0; k < 24000 && r.cars.some((d) => !d.finished); k++) r.cpu.step(STEP)
    let rows = '',
      total = '',
      cupPlace = 0
    if (grand) {
      const points = [10, 7, 5, 3, 2, 1]
      r.cpu.order().forEach((driver, i) => {
        const name = driver === r.cpu.me ? 'You' : driver.name
        let s = score.find((v) => v.name === name)
        if (!s) {
          s = { name, pt: 0, time: 0 }
          score.push(s)
        }
        s.pt += points[i]
        s.time += driver.time || r.time + (r.laps * r.course.len - driver.s) / Math.max(1, driver.s / r.time)
      })
      score.sort((a, b) => b.pt - a.pt || a.time - b.time)
      cupPlace = score.findIndex((q) => q.name === 'You') + 1
      if (round === 3) recordCup(prefs, grand, prefs.level, cupPlace)
      rows = score
        .map(
          (s, i) =>
            '<div class="' +
            (s.name === 'You' ? 'player' : '') +
            '"><span>' +
            place(i + 1) +
            ' &nbsp; ' +
            s.name +
            '</span>' +
            s.pt +
            ' pts</div>'
        )
        .join('')
      total = '<div class="head">Cup standings</div>'
    } else if (trial)
      rows = r.times.map((v, i) => '<div><span>Lap ' + (i + 1) + '</span>' + format(v) + '</div>').join('')
    else
      rows = r.cpu
        .order()
        .map(
          (v, i) =>
            '<div class="' +
            (v === r.cpu.me ? 'player' : '') +
            '"><span>' +
            place(i + 1) +
            ' &nbsp; ' +
            (v === r.cpu.me ? 'You' : v.name) +
            '</span>' +
            (v === r.cpu.me ? format(r.time) : v.finished ? format(v.time) : 'Racing') +
            '</div>'
        )
        .join('')
    save()
    const again = grand
      ? round < 3
        ? action('next', 'flag', 'Next circuit')
        : action('prix', 'cup', 'New cup')
      : action('start', 'restart', 'Race again')
    const overall = grand && round === 3 ? score.find((s) => s.name === 'You') : null
    const time = overall ? overall.time : r.time
    const caption = overall
      ? 'Cup time'
      : trial
        ? best
          ? 'New best'
          : 'PB ' + format(pb)
        : !pb
          ? 'Race time'
          : best
            ? 'New race PB'
            : 'Race PB ' + format(pb)
    const unlocked = news(prefs)
    save()
    const show = () =>
      screen(
        'results',
        panel(
          grand ? grand.name + ' • ' + (round + 1) + ' / 4' : courseName(),
          grand && round === 3
            ? place(cupPlace) + ' overall'
            : trial
              ? 'Trial complete'
              : place(r.place) + ' place',
          '<div class="result"><h2>' +
            format(time) +
            '</h2><span class="head">' +
            caption +
            '</span></div>' +
            (overall ? '' : medalLine(prefs, id, r.time, got, r.rookie)) +
            unlocked +
            total +
            '<div class="table">' +
            rows +
            '</div>' +
            '<div class="menuList">' +
            again +
            action('quit', grand ? 'home' : 'map', grand ? 'Main menu' : 'Select course') +
            '</div>'
        )
      )
    const rest = () => {
      if (!grand || round < 3) return show()
      podium(view, score, grand.name)
      sound.fx('cup')
      screen('finish', view.shot.card)
      after = show
    }
    if (!got) return rest()
    const award = (view.shot = present(view, course, got, first, r.time, (k) => sound.fx(k)))
    screen('finish', award.card)
    after = () => {
      award.end()
      rest()
    }
  }
}
// Keep the exact standings panel. Re-running finish() would award points twice.
let restoreCup
function confirmExit() {
  const saved = menu.innerHTML,
    previousState = state
  restoreCup = () => {
    screen(previousState, saved)
    menu.querySelectorAll('.action').forEach((b, i) => b.classList.toggle('on', i === 0))
    for (const input of menu.querySelectorAll('[data-volume]')) {
      input.value = prefs[input.dataset.volume]
      input.nextElementSibling.value = input.value + '%'
    }
    restoreCup = null
  }
  screen(
    'leave',
    panel(
      'Grand Prix',
      'Leave cup?',
      '<p class="help">Leaving now discards your points in this cup.</p><div class="menuList">' +
        action('back', 'back', 'Stay in cup') +
        action('abandon', 'home', 'Leave cup') +
        '</div>'
    )
  )
}
function back() {
  if (state === 'leave') return restoreCup()
  if (state === 'help' || state === 'audio') {
    if (returnTo.s === 'pause') {
      state = 'drive'
      pause()
    } else home(returnTo.pos)
  } else if (state === 'drive') pause()
  else if (state === 'pause') resume()
  else if (state === 'pick' || state === 'prix') home(state === 'prix' ? 1 : mode === 'trial' ? 2 : 0)
  else if (state === 'results') command('quit')
}
function advance(dir) {
  if (state === 'pick') {
    const n = [0, 4, 7][tab],
      len = [4, 3, moons.length - 7][tab]
    pick(n + wrap(id - n + dir, len))
    return
  }
  if (state === 'prix') {
    cupAt = wrap(cupAt + dir, CUPS.length)
    return championship()
  }
  const rows = menu.querySelectorAll('.action')
  if (!rows.length) return
  rows[sel]?.classList.remove('on')
  sel = wrap(sel + dir, rows.length)
  rows[sel].classList.add('on')
}
function command(k) {
  if (!k || garage.command(k) || map.command(k)) return
  if (k === 'mute') {
    prefs.muted = !prefs.muted
    sound.mute(prefs.muted)
    tools()
    save()
    return
  }
  if (k === 'full') {
    if (document.fullscreenElement) document.exitFullscreen()
    else document.documentElement.requestFullscreen?.().catch(() => {})
    return
  }
  if (k === 'accept') return command(menu.querySelectorAll('.action')[sel]?.dataset.cmd)
  sounds(k === 'start' || k === 'startCup' ? 'start' : 'select')
  if (k === 'back') back()
  if (k === 'advance') advance(1)
  if (k === 'race' || k === 'trial') {
    mode = k
    grand = null
    pick()
  }
  if (k === 'prix') {
    grand = null
    championship()
  }
  if (k === 'startCup') {
    const cup = CUPS[cupAt]
    openGarage(cup.name, championship, () => {
      grand = cup
      round = 0
      id = cup.courses[0]
      mode = 'race'
      score = []
      start()
    })
  }
  if (/^cup\d/.test(k)) {
    cupAt = +k.slice(3)
    championship()
  }
  if (k.startsWith('tab')) pick([0, 4, 7][+k.slice(3)])
  if (k === 'nextTab' && state === 'pick') pick([4, 7, 0][tab])
  if (k.startsWith('pick')) pick(+k.slice(4))
  if (k === 'harder' || k === 'easier') {
    prefs.level = wrap(prefs.level + (k === 'harder' ? 1 : -1), levels.length)
    save()
    if (state === 'prix') championship()
    else if (state === 'pick') pick()
  }
  if (k === 'help') instructions()
  if (k === 'audio') {
    returnTo = { s: state, pos: sel }
    screen('audio', panel('Jovian Rally', 'Audio', sliders() + action('back', 'back', 'Back')))
    if (!touch) menu.querySelector('[data-volume]').focus()
  }
  if (k === 'start') {
    if (state === 'pick') openGarage(course.data.track + ' • ' + course.data.name, () => pick(), start)
    else start()
  }
  if ((k === 'graphics' || k === 'graphicsBack') && state === 'pause') {
    const control = menu.querySelector('[data-cmd=graphics]')
    const rows = menu.querySelectorAll('.action')
    rows[sel]?.classList.remove('on')
    sel = [...rows].indexOf(control)
    control.classList.add('on')
    const i = graphicsModes.indexOf(view.graphics.mode)
    prefs.graphics = graphicsModes[wrap(i + (k === 'graphics' ? 1 : -1), graphicsModes.length)]
    view.graphics.set(prefs.graphics)
    save()
    control.querySelector('b').textContent = prefs.graphics
    view.draw(worldTime, 0)
  }
  if (k === 'pause') pause()
  if (k === 'resume') resume()
  if (k === 'quit' && grand && (state === 'pause' || (state === 'results' && round < 3))) return confirmExit()
  if (k === 'quit' || k === 'abandon') {
    restoreCup = null
    if (grand) {
      id = 0
      home()
    } else {
      sound.mode('title')
      pick()
    }
  }
  if (k === 'next') {
    id = grand.courses[++round]
    start()
  }
}

function press(code) {
  if (code === 'KeyM') return command('mute')
  if (code === 'KeyF') return command('full')
  if (state === 'finish') return view.shot.skip()
  if (garage.press(code) || map.press(code)) return
  if (code === 'Escape' || code === 'KeyP') return command('back')
  if (state === 'drive') {
    if (code === 'KeyG' && race.tape?.best) {
      overlay.note(race.tape.turn())
      save()
      view.summon()
    }
    if (code === 'KeyR' && count <= 0) race.reset()
    if (!count && code === 'Space') jump = true
    if (!count && code === 'KeyE') boost = true
    return
  }
  if (code === 'Enter' || code === 'Space') command('accept')
  if (code === 'Tab' && state === 'pick') command('nextTab')
  if (code === 'KeyH' && state === 'home') command('help')
  if (code === 'KeyV' && state === 'home') command('audio')
  if (['ArrowDown', 'KeyS', 'ArrowUp', 'KeyW'].includes(code)) {
    sounds('select')
    advance(code === 'ArrowDown' || code === 'KeyS' ? 1 : -1)
  }
  if (['ArrowRight', 'KeyD', 'ArrowLeft', 'KeyA'].includes(code)) {
    const right = code === 'ArrowRight' || code === 'KeyD'
    if (state === 'pause' && menu.querySelector('[data-cmd=graphics].on'))
      command(right ? 'graphics' : 'graphicsBack')
    else if (state === 'prix' || (state === 'pick' && mode !== 'trial')) command(right ? 'harder' : 'easier')
    else if (state === 'pick') {
      sounds('select')
      advance(right ? 1 : -1)
    }
  }
}
document.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return
  if (e.target.type === 'range' && e.code !== 'Escape' && e.code !== 'Enter') return
  if (
    ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Enter'].includes(e.code) ||
    (e.code === 'Tab' && (state === 'pick' || state === 'garage' || state === 'map'))
  )
    e.preventDefault()
  if (e.repeat || held.has(e.code)) return
  sound.unlock()
  held.add(e.code)
  press(e.code)
})
document.addEventListener('keyup', (e) => held.delete(e.code))
// Capture the finger, but let it roll onto another control without lifting.
// Keep touch separate so releasing a key can't cancel a second input.
function hold(id, btn) {
  const prev = fingers.get(id)
  if (prev === btn) return
  if (btn) fingers.set(id, btn)
  else fingers.delete(id)
  if (prev) {
    let active = false
    for (const other of fingers.values()) if (other === prev) active = true
    if (!active) {
      pressed.delete(prev.dataset.hold)
      prev.classList.remove('held')
    }
  }
  if (btn) {
    btn.classList.add('held')
    const code = btn.dataset.hold
    if (!pressed.has(code)) press(code)
    pressed.add(code)
  }
}
document.addEventListener('pointerdown', (e) => {
  sound.unlock()
  const btn = e.target.closest('[data-hold]')
  if (!btn || state !== 'drive') return
  e.preventDefault()
  btn.setPointerCapture(e.pointerId)
  hold(e.pointerId, btn)
})
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  document.addEventListener(type, (e) => hold(e.pointerId))
}
document.addEventListener('pointermove', (e) => {
  if (fingers.has(e.pointerId)) {
    const btn = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-hold]')
    if (btn) hold(e.pointerId, btn)
    return
  }
  if (e.pointerType !== 'mouse' || state === 'pick') return
  const target = e.target.closest('.action')
  if (!target || target.classList.contains('on')) return
  const list = [...menu.querySelectorAll('.action')]
  sel = list.indexOf(target)
  for (const b of list) b.classList.toggle('on', b === target)
})
document.addEventListener('click', (e) =>
  state === 'finish' ? view.shot.skip() : command(e.target.closest('[data-cmd]')?.dataset.cmd)
)
window.addEventListener('resize', () => {
  view.resize()
  view.draw(worldTime, 0)
})
window.addEventListener('blur', () => {
  held.clear()
  pause()
})
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause()
  previous = performance.now()
})
let buttons = [],
  pad = null
function gamepad() {
  try {
    pad = navigator.getGamepads?.()[0]
  } catch {
    pad = null
  }
  if (!pad) {
    buttons = []
    return
  }
  const down = pad.buttons.map((b) => b.pressed)
  for (const [i, k] of [
    [0, state === 'drive' ? 'Space' : 'Enter'],
    [1, state === 'drive' ? 'KeyE' : 'Escape'],
    [9, 'Escape'],
    [12, 'ArrowUp'],
    [13, 'ArrowDown'],
    [14, 'ArrowLeft'],
    [15, 'ArrowRight'],
    [5, 'Tab'],
    ...(state === 'map'
      ? [
          [6, 'BracketLeft'],
          [7, 'BracketRight'],
        ]
      : []),
  ])
    if (down[i] && !buttons[i]) press(k)
  buttons = down
}
const hit = (a, b) => held.has(a) || held.has(b) || pressed.has(a) || pressed.has(b)
function step() {
  const gas = hit('KeyW', 'ArrowUp') || !!pad?.buttons[7]?.pressed
  if (count > 0) {
    if (!gas) launch = false
    else if (!wasGas && count <= 1 + 1e-6 && race.time === 0) launch = true
    race.armed = launch
    wasGas = gas
    const t = count
    count = Math.max(0, count - STEP)
    if (count < 0.00001) count = 0
    race.count = count
    if (Math.ceil(count) !== Math.ceil(t)) sound.fx(count ? 'select' : 'start')
    jump = false
    return
  }
  race.armed = false
  const axis = pad?.axes[0] || 0
  const steer = (hit('KeyD', 'ArrowRight') ? 1 : 0) - (hit('KeyA', 'ArrowLeft') ? 1 : 0)
  const brake = hit('KeyS', 'ArrowDown') || pad?.buttons[6]?.pressed
  const assist = !brake && (pressed.has('ShiftLeft') || pressed.has('Space') || pressed.has('KeyE'))
  race.step({
    gas: gas || assist,
    brake,
    boost,
    launch,
    steer: steer || (Math.abs(axis) > 0.15 ? axis : 0),
    drift: hit('ShiftLeft', 'ShiftRight') || pad?.buttons[2]?.pressed,
    jump,
  })
  race.tape?.record(race.player)
  view.step()
  jump = boost = launch = false
  if (race.done) finish()
}
function coast(dt) {
  view.shot?.update(dt)
  if (state === 'finish' && view.shot.done) {
    const run = after
    after = null
    run()
  }
}
function render(dt) {
  const live = state === 'drive'
  // Reserve the last half-second before launch for the race itself.
  if (grand && ((live && count < 2.85 && count > 0.55) || (state === 'results' && round < 3)))
    preparePodium(view)
  if (state !== 'map' && (live || view.shot || !view.race)) {
    worldTime += dt
    view.draw(worldTime, dt, held.has('KeyQ') || pad?.buttons[4]?.pressed)
  }
  if (live) overlay.update(count, !!pad)
  if (live || state === 'finish') {
    const p = race.player
    const rumble = live && !count ? (view.blast?.rumble ?? view.fracture?.rumble) : 0
    sound.update(
      Math.abs(p.speed) / 50,
      !count && !!p.drift,
      !count && p.boost > 0,
      p.air > 0.1,
      race,
      rumble
    )
  }
}
function frame(now) {
  requestAnimationFrame(frame)
  if (frozen || document.hidden) return
  const dt = clamp((now - (previous ?? now)) / 1000, 0, 0.13)
  previous = now
  gamepad()
  if (state === 'drive') {
    if (count < 2.85) view.sample(dt)
    acc += dt
    while (acc >= STEP && state === 'drive') {
      step()
      acc -= STEP
    }
  } else acc = 0
  coast(dt)
  render(dt)
}
let frozen = false
home()
requestAnimationFrame(frame)
if (__TEST__) {
  window.io = {
    get race() {
      return race
    },
    get state() {
      return state
    },
    view,
    start,
    pick,
    home,
    command,
    freeze(v = true) {
      frozen = v
      previous = performance.now()
    },
    drive(n, paint = true) {
      const dt = n * STEP
      while (n-- > 0 && (state === 'drive' || state === 'finish')) state === 'drive' ? step() : coast(STEP)
      if (paint) render(Math.min(dt, 0.05))
    },
    get count() {
      return count
    },
    get sound() {
      return sound
    },
  }
}
