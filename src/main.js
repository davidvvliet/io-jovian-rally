import { modes as graphicsModes } from './graphics.js'
import { Course, moons, registerRuns, STEP, wrap, COURSES, title, sub, called } from './course.js'
import { bonusData } from './bonus.js'
import { View } from './view.js'
import { Motion, board } from './motion.js'
import { fact, browse, after as aside } from './arrive.js'
import { PACE, TRIAL } from './chase.js'
import { Race } from './physics.js'
import { Sound } from './audio.js'
import { Tape, recordVersion } from './ghost.js'
import { warmSmoke } from './blast.js'
import { Hud, icon, key, el, place, format, diagram } from './ui.js'
import { clamp } from './mesh.js'
import { suburbWarm } from './suburb.js'
import { Finale, podium, preparePodium } from './finale.js'
import { Garage, KARTS, choose, player } from './garage.js'
import { CUP, cupScreen, recordCup } from './cups.js'
import { globe, paintGlobes } from './globes.js'
import { bringOver } from './saves.js'
import { haunt, warm } from './works.js'
import { news, wear } from './liveries.js'
import { earn, medalRow, medalLine, medalCount, present, coin, won as medal, paced } from './medals.js'
import { Controls, cap } from './controls.js'
import { Options } from './options.js'
import { trim, shut } from './bench.js'
import { Learn } from './learn.js'
import { Career, slide, tally } from './career.js'
registerRuns(bonusData)
const LAPS = 3
const menu = el('menu'),
  utility = el('utility'),
  hud = el('hud')
const sound = new Sound()
const touch = matchMedia('(pointer:coarse)').matches
let prefs = { music: 80, effects: 100, muted: false, level: 1, records: {}, cups: {} }
try {
  Object.assign(prefs, JSON.parse(localStorage.getItem('io-v1') || '{}'))
} catch {}
bringOver(prefs)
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
  if (options.slide(e)) return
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
view.looks.set(prefs.look)
view.chase.set = prefs.camera ?? 1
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
  shown = -1,
  jump = false,
  item = false,
  itemBack = false,
  stage = null,
  previous,
  acc = 0,
  worldTime = 0,
  count = 0,
  after
let round = 0,
  garage
const levels = ['Rookie', 'Sport', 'Pro', 'Expert']
const pace = () => PACE[mode === 'trial' ? TRIAL : prefs.level] ?? 1 // how fast the clock of the whole race runs. Rules, rivals and ghosts know nothing of it
const sounds = (k) => {
  sound.unlock()
  sound.fx(k)
}
// Every key, button and finger comes in here. While driving, an action; in the menus, the code of a key
const controls = new Controls({
  prefs,
  save,
  touch,
  driving: () => state === 'drive',
  press,
  act,
  wake: () => sound.unlock(),
  tabs: () => ['pick', 'garage', 'help', 'career'].includes(state),
})
const learn = new Learn({ prefs, save, controls, touch })
const motion = new Motion({ view, touch, sound })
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
  if (s !== 'drive') controls.lift()
  state = s
  sel = selected
  menu.innerHTML = html
  const list = menu.querySelectorAll('.action')
  if (list.length) list[sel]?.classList.add('on')
  hud.hidden = s !== 'drive'
  motion.screen(s)
  tools()
}
// late: somebody leafs through the maps. The one before stays on show until he has rested on this one for so many ms, only then it is built
let rest = 0
function background(idx = 0, preview = false, late = 0) {
  sound.expect?.(idx) // rush.js: the sounds of the map on show
  clearTimeout(rest)
  rest = 0
  if (shown === idx && view.preview === preview) return
  if (late && view.preview) {
    rest = setTimeout(() => {
      if (state !== 'pick' || id !== idx) return
      if (view.begun(idx) || drawn?.id === idx) return settle()
      drawn = new Course(idx)
      rest = setTimeout(settle, 30)
    }, late)
    return
  } // the course and the change of scenes in two pictures
  shown = idx
  course = (preview && view.begun(idx)) || (drawn?.id === idx ? drawn : new Course(idx))
  drawn = null
  view.load(course, null, preview)
  view.draw(worldTime, 0)
}
const settle = () => {
  if (rest) background(id, true)
}
// How a map looks from above, beside its name: drawn once. The course it was drawn from is handed on to background()
const plans = new Map()
let drawn = null
const plan = (i) => {
  let p = plans.get(i)
  if (!p) {
    const c = !view.race && course?.id === i ? course : (drawn = new Course(i))
    plans.set(i, (p = { svg: diagram(c), len: c.len }))
  }
  return p
}
// The others are drawn ahead, one at a time with a pause between, as soon as Io can be shown
let calm = 0
const sketch = () => {
  if (rest || view.readyIo?.work || (state !== 'home' && state !== 'pick') || ++calm < 15) return false
  const i = COURSES.find((k) => !plans.has(k))
  if (i === undefined) return false
  calm = 0
  plan(i)
  return true
}
// Rows of the title screen. The first one leads straight to the five circuits
const ROWS = ['race', 'career', 'prix', 'trial']
function home(from = 'race') {
  grand = stage = null
  race = null
  if (shown > -2) background(0)
  sound.mode('title')
  sound.warm()
  motion.warm()
  warmSmoke(() => state === 'home' || (state === 'pick' && id === 0))
  paintGlobes(view.gl, () => state !== 'drive' && state !== 'finish' && state !== 'ending')
  screen(
    'home',
    '<div class="home"><div class="logo">' +
      el('brand').innerHTML +
      '</div><div class="menuList">' +
      action('race', 'flag', 'Single race') +
      action('career', 'orbit', 'Career<small>' + career.line() + '</small>') +
      action('prix', 'cup', 'Grand Prix') +
      action('trial', 'clock', 'Time trial') +
      '</div></div><div class="footer">' +
      button('advance', key(icon('up')) + key(icon('down')) + ' Navigate', 'class="keys"') +
      button('accept', key('Enter') + ' Select', 'class="keys"') +
      button('howto', icon('flag') + ' How to drive') +
      button('help', icon('pad') + ' Controls') +
      button('audio', icon('sound') + ' Settings') +
      '</div>',
    ROWS.indexOf(from)
  )
  career.home(menu.querySelector('.home'))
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
  settle(),
  mode === 'trial' && warm(prefs, id),
  view.lit(),
  garage.open({ head, go: state === 'pick' && mode === 'trial' ? 'Start trial' : 'Race', back, start: go })
)
// What the career may use of the game. play({id,laps} or {cup}, need, done(result), leave()) runs one stop
const career = new Career({
  view,
  touch,
  screen,
  prefs,
  save,
  sound: (k) => sounds(k),
  music: (n) => sound.mode(n),
  learn: (name, song) => sound.learn?.(name, song),
  panel,
  action,
  button,
  back: backBtn,
  audio: sound,
  home: (row, keep) => {
    shown = keep ? -2 : -1
    home(row)
  }, // keep: the picture on screen stays behind the title until another one is loaded
  garage(head, back, go, k) {
    background(k, true)
    openGarage(head, back, go)
  },
  difficulty: () => difficulty(),
  play(spec) {
    stage = spec
    mode = 'race'
    score = []
    round = 0
    grand = spec.cup || null
    id = grand ? grand.courses[0] : spec.id
    start()
  },
})
let returnTo
const options = new Options({ screen, touch, controls, learn, sound: (k) => sounds(k), back })
function instructions(page) {
  returnTo = { s: state, pos: sel }
  options.open(page)
}
const difficulty = () =>
  '<div class="choice"><span>Difficulty</span>' +
  button('easier', icon('left'), 'aria-label="Lower difficulty"') +
  '<b>' +
  levels[prefs.level] +
  '</b>' +
  button('harder', icon('right'), 'aria-label="Raise difficulty"') +
  '</div>'
// Difficulty and power-ups share a line
const kitSwitch = (on) =>
  '<button class="switch' +
  (on ? ' lit' : '') +
  '" data-cmd="kit" role="switch" aria-checked="' +
  on +
  '">Power-ups <b>' +
  (on ? 'On' : 'Off') +
  '</b></button>'
const kitKey = () => button('kit', key(controls.pad ? 'X' : 'U') + ' Power-ups', 'class="keys"')
const settings = () => '<div class="choices">' + difficulty() + kitSwitch(learn.kit()) + '</div>'
function championship() {
  background(CUP.courses[0], true)
  screen(
    'prix',
    cupScreen(prefs, {
      levels,
      kit: kitSwitch(learn.kit()),
      action: action('startCup', 'flag', 'Choose kart'),
      back: backBtn() + kitKey(),
    })
  )
}
// Course select: the five maps, all of them open from the first day
let told = {} // the facts of this visit: looking through the courses must not use them up
function pick(next = id, wait = 300) {
  if (state !== 'pick') told = {}
  id = next
  suburbWarm() // the houses of Juniper Heights are built in idle moments, before anybody goes there
  const time = prefs.records[recordKey()] / (mode === 'trial' ? pace() : 1)
  paced(pace())
  background(id, true, state === 'pick' ? wait : 0)
  const items = COURSES.map((k) =>
    button(
      'pick' + k,
      globe(k) + '<span>' + title(k) + '<small>' + sub(k) + '</small></span>' + coin(medal(prefs, k)),
      'class="selectable' + (k === id ? ' on' : '') + '"'
    )
  ).join('')
  screen(
    'pick',
    '<section class="courses pick"><div class="head">' +
      (mode === 'race' ? 'Single race' : 'Time trial') +
      '<span>' +
      medalCount(prefs) +
      ' / ' +
      COURSES.length +
      ' medals</span></div>' +
      '<div class="tabItems">' +
      items +
      '</div>' +
      (mode === 'trial'
        ? '<p class="trialtip">Race your own ghost. Gold unlocks the works ghost. Press ' +
          cap(controls.keys.ghost[0]) +
          ' to switch.</p>'
        : settings()) +
      '<div class="menuList">' +
      action('start', 'play', 'Choose kart') +
      '</div></section>' +
      '<div class="route">' +
      plan(id).svg +
      '<h2>' +
      moons[id].track +
      '</h2><p>' +
      (plan(id).len / 1000).toFixed(2) +
      ' km<i></i>' +
      LAPS +
      ' laps' +
      '<i></i>Best ' +
      (time ? format(time) : '—') +
      '</p>' +
      (kitBest(id) ? '<p>With power-ups ' + kitBest(id) + '</p>' : '') +
      medalRow(prefs, id) +
      ((told[id] ??= browse(prefs, id, save)) && '<p class="fact">' + told[id] + '</p>') +
      '</div>' +
      '<div class="footer">' +
      backBtn() +
      (mode === 'trial' ? '' : kitKey()) +
      '</div>'
  )
}
function recordKey(i = id, kit = false) {
  return (kit ? 'kit' : mode) + '-' + i + '-r' + recordVersion(i)
}
const kitBest = (i) => {
  const t = mode === 'race' && prefs.records[recordKey(i, true)]
  return t ? format(t) : ''
}
// kart: whose it is, undefined for the player, else 1 to 5
function gameEvent(k, label, strength, kart) {
  if (k === 'lap' && race.laps > 1 && race.player.lap === race.laps) sound.finalLap()
  if (k === 'diversion') overlay.bend()
  const cue =
    k === 'crash' && label === 'Lava bomb' ? 'bomb' : k === 'land' && strength === 2 ? 'touchdown' : k
  motion.event(k, label, strength, kart)
  if (!kart) controls.pulse(cue, strength)
  view.event(k, strength, kart)
  sound.fx(cue, strength, kart, label)
}
function start() {
  shown = -1
  course = view.course(id)
  race = new Race(
    course,
    mode,
    prefs.level,
    gameEvent,
    __TEST__ ? 932 : Math.floor(Math.random() * 999999),
    KARTS[player()].tune,
    { kit: mode === 'race' && learn.kit(), laps: stage?.laps }
  )
  race.pace = pace()
  race.slow = 1
  paced(race.pace)
  if (__TEST__) window.fakeKit?.(race)
  if (mode === 'trial') {
    race.tape = new Tape(course)
    race.tape.kart = prefs.tapes?.[id]
    haunt(race.tape, prefs, id)
    race.tape.record(race.player)
  }
  view.load(course, race)
  touch ? shut() : trim() // the workshop of the small pictures: a phone has few contexts to spare
  overlay = new Hud(race, touch, controls)
  motion.begin(race)
  count = race.count = 3
  jump = boost = launch = wasGas = item = itemBack = false
  sound.grid(player())
  sound.mode('drive', id)
  screen('drive', '')
  if (motion.fresh(id) && (!__TEST__ || window.arrive))
    motion.arrive({
      id,
      card: learn.card(),
      fact: fact(prefs, id, save),
      detail: grand
        ? 'Race ' + (round + 1) + ' of ' + grand.courses.length + '  •  ' + levels[prefs.level]
        : race.laps +
          (race.laps > 1 ? ' laps' : ' lap') +
          '  •  ' +
          (mode === 'trial' ? 'Time trial' : levels[prefs.level]),
    })
  overlay.update(count)
  view.draw(worldTime, 0)
  acc = 0
  previous = performance.now()
}
const picture = () =>
  action('look', 'screen', 'Look <b>' + view.looks.name + '</b>') +
  action('graphics', 'screen', 'Graphics <b>' + view.graphics.mode + '</b>')
function pause() {
  if (state !== 'drive') return
  controls.held.clear()
  jump = boost = launch = wasGas = item = itemBack = false
  sound.mode('pause')
  view.prepare(id)
  screen(
    'pause',
    panel(
      called(id),
      'Paused',
      '<div class="menuList">' +
        action('resume', 'play', 'Resume') +
        action('start', 'restart', 'Restart race') +
        action('help', 'pad', 'Controls') +
        action('quit', 'home', grand ? 'Leave cup' : stage ? 'Leave' : 'Select course') +
        '</div>' +
        picture() +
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
  sound.mode('drive', id)
  screen('drive', '')
}
function finish() {
  const r = race,
    trial = mode === 'trial',
    kit = !!race.kit,
    mine = recordKey(id, kit)
  // A trial is always driven in the same class and keeps the time of its ghost. A race keeps real seconds
  const own = r.laps === LAPS,
    clock = r.time / r.pace,
    kept = own ? prefs.records[mine] : 0,
    pb = trial ? kept / r.pace : kept,
    best = own && (!kept || pb > clock)
  if (best) {
    prefs.records[mine] = trial ? r.time : clock
    if (race.tape) {
      race.tape.save()
      ;(prefs.tapes ??= {})[id] = player()
    }
  }
  tally(prefs, r, player())
  learn.end()
  const first = !medalCount(prefs),
    got = own ? earn(prefs, id, r.time, r.rookie, kit) : 0
  save()
  new Finale(view, r)
  screen('finish', view.shot.card)
  motion.finish(r, { time: r.time / (r.pace || 1), trial })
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
        s.pt += s.got = points[i]
        s.time +=
          (driver.time || r.time + (r.laps * r.course.len - driver.s) / Math.max(1, driver.s / r.time)) /
          r.pace
      })
      score.sort((a, b) => b.pt - a.pt || a.time - b.time)
      cupPlace = score.findIndex((q) => q.name === 'You') + 1
      if (round === grand.courses.length - 1) recordCup(prefs, prefs.level, cupPlace)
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
      rows = r.times
        .map((v, i) => '<div><span>Lap ' + (i + 1) + '</span>' + format(v / r.pace) + '</div>')
        .join('')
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
            (v === r.cpu.me ? format(clock) : v.finished ? format(v.time / r.pace) : 'Racing') +
            '</div>'
        )
        .join('')
    save()
    const last = !grand || round === grand.courses.length - 1,
      won = (grand ? cupPlace : r.place) <= (stage?.need || 1)
    if (stage && last)
      stage.result = {
        place: grand ? cupPlace : r.place,
        time: grand ? score.find((s) => s.name === 'You').time : clock,
        won,
        points: grand ? score.find((s) => s.name === 'You').pt : 0,
        race: r,
        level: prefs.level,
      }
    const on = action('continue', 'play', 'Continue'),
      retry = action('retry', 'restart', 'Try again')
    const again =
      stage && last
        ? won
          ? on
          : retry +
            (prefs.level ? action('retryEasier', 'restart', 'Try again on ' + levels[prefs.level - 1]) : '') +
            on
        : grand
          ? round < grand.courses.length - 1
            ? action('next', 'flag', 'Next circuit')
            : action('prix', 'cup', 'New cup')
          : action('start', 'restart', 'Race again')
    const up =
      r.rookie && last && (grand ? cupPlace : r.place) === 1
        ? action('sport', 'flag', (stage ? 'Continue' : grand ? 'New cup' : 'Race again') + ' on Sport')
        : '' // won on Rookie: time for the next level
    const overall = grand && round === grand.courses.length - 1 ? score.find((s) => s.name === 'You') : null
    const time = overall ? overall.time : clock
    const caption = overall
      ? 'Cup time'
      : trial
        ? best
          ? 'New best'
          : 'PB ' + format(pb)
        : !pb
          ? 'Race time'
          : kit
            ? best
              ? 'New PB with power-ups'
              : 'PB with power-ups ' + format(pb)
            : best
              ? 'New race PB'
              : 'Race PB ' + format(pb)
    const unlocked = news(prefs)
    save()
    motion.next = board(r, {
      grand,
      round,
      score,
      id,
      level: levels[prefs.level],
      time,
      caption,
      best: /^New/.test(caption),
    })
    const [lead, words] = aside(prefs, id, save, kit),
      told = words && '<p class="fact">' + (lead && '<b>' + lead + '</b>') + words + '</p>'
    const show = () =>
      (view.prepare(grand && !last ? grand.courses[round + 1] : id), screen)(
        'results',
        panel(
          grand
            ? grand.name + ' • ' + (round + 1) + ' / ' + grand.courses.length + ' • ' + title(id)
            : called(id),
          grand && round === grand.courses.length - 1
            ? place(cupPlace) + ' overall'
            : trial
              ? 'Trial complete'
              : place(r.place) + ' place',
          '<div class="result"><h2>' +
            format(time) +
            '</h2><span class="head">' +
            caption +
            '</span></div>' +
            (overall || !own ? '' : medalLine(prefs, id, r.time, got, r.rookie, kit)) +
            unlocked +
            told +
            total +
            '<div class="table">' +
            rows +
            '</div>' +
            '<div class="menuList">' +
            again +
            up +
            (stage && last
              ? ''
              : action(
                  'quit',
                  grand ? 'home' : 'map',
                  grand && !stage ? 'Main menu' : stage ? 'Leave' : 'Select course'
                )) +
            '</div>'
        )
      )
    const rest = () => {
      if (!grand || round < grand.courses.length - 1) return show()
      podium(view, score, grand.name)
      sound.fx('cup')
      screen('finish', view.shot.card)
      after = show
    }
    if (!got) return rest()
    const award = (view.shot = present(view, course, got, first, clock, (k) => sound.fx(k)))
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
  else if (state === 'pick' || state === 'prix') home(state === 'prix' ? 'prix' : mode)
  else if (state === 'results') command('quit')
}
function advance(dir) {
  if (state === 'pick') {
    pick(COURSES[wrap(COURSES.indexOf(id) + dir, COURSES.length)])
    return
  }
  if (state === 'prix') return command('level' + wrap(prefs.level + dir, levels.length))
  const rows = menu.querySelectorAll('.action'),
    slider = document.activeElement
  if (!rows.length) return
  if (slider?.type === 'range') slider.blur() // on a row left and right belong to the row
  rows[sel]?.classList.remove('on')
  sel = wrap(sel + dir, rows.length)
  rows[sel].classList.add('on')
}
function command(k) {
  if (!k || career.command(k) || options.command(k) || garage.command(k)) return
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
  if (k === 'sport') {
    prefs.level = 1
    save()
    k = stage ? 'continue' : grand ? 'prix' : 'start'
  }
  sounds(k === 'start' || k === 'startCup' ? 'start' : 'select')
  if (k === 'back') back()
  if (k === 'advance') advance(1)
  if (k === 'career') {
    shown = -1
    career.open()
  }
  if (k === 'race' || k === 'trial') {
    mode = k
    grand = null
    pick()
  }
  if (k === 'prix') {
    grand = null
    championship()
  }
  if (k === 'startCup')
    openGarage(CUP.name, championship, () => {
      grand = CUP
      round = 0
      id = CUP.courses[0]
      mode = 'race'
      score = []
      start()
    })
  if (/^level\d/.test(k)) {
    prefs.level = +k.slice(5)
    save()
    championship()
  }
  if (k === 'kit') {
    prefs.kit = !learn.kit()
    save()
    if (state === 'prix') championship()
    else if (state === 'pick') pick()
  }
  if (k.startsWith('pick')) pick(+k.slice(4), 30) // clicked, not leafed to with the keys: that is a choice
  if (k === 'harder' || k === 'easier') {
    prefs.level = wrap(prefs.level + (k === 'harder' ? 1 : -1), levels.length)
    save()
    if (state === 'prix') championship()
    else if (state === 'pick') pick()
  }
  if (k === 'help') instructions()
  if (k === 'howto') instructions(2)
  if (k === 'audio') {
    returnTo = { s: state, pos: sel }
    screen(
      'audio',
      panel(
        'Jovian Rally',
        'Settings',
        sliders() + '<div class="menuList">' + picture() + action('back', 'back', 'Back') + '</div>'
      ),
      2
    )
    if (!touch) menu.querySelector('[data-volume]').focus()
  }
  if (k === 'start') {
    if (state === 'pick') openGarage(called(id), () => pick(), start)
    else start()
  }
  if ((k === 'look' || k === 'lookBack') && (state === 'pause' || state === 'audio')) {
    const control = menu.querySelector('[data-cmd=look]'),
      rows = menu.querySelectorAll('.action')
    rows[sel]?.classList.remove('on')
    sel = [...rows].indexOf(control)
    control.classList.add('on')
    prefs.look = control.querySelector('b').textContent = view.looks.next(k === 'look' ? 1 : -1)
    save()
    view.draw(worldTime, 0)
  }
  if ((k === 'graphics' || k === 'graphicsBack') && (state === 'pause' || state === 'audio')) {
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
  if (k === 'continue' && stage) {
    const s = stage
    grand = stage = null
    shown = -1
    s.done(s.result)
    return
  }
  if (k === 'retryEasier' && stage) {
    prefs.level--
    save()
    k = 'retry'
  }
  if (k === 'retry' && stage) {
    score = []
    round = 0
    if (grand) id = grand.courses[0]
    start()
    return
  }
  if (
    k === 'quit' &&
    grand &&
    (state === 'pause' || (state === 'results' && round < grand.courses.length - 1))
  )
    return confirmExit()
  if ((k === 'quit' || k === 'abandon') && stage) {
    const s = stage
    restoreCup = null
    grand = stage = null
    shown = -1
    sound.mode('title')
    s.leave()
    return
  }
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

// One press of an action while driving, from a key, a button or a thumb
function act(name) {
  if (name === 'ghost' && race.tape?.best) {
    race.tape.turn()
    save()
    view.summon()
  }
  if (name === 'reset' && count <= 0) race.reset()
  motion.hurry()
  if (count) return
  if (name === 'hop') jump = true
  if (name === 'boost') boost = true
  if (name === 'fire') item = true
}
function press(code) {
  if (code === 'KeyM') return command('mute')
  if (code === 'KeyF' && state !== 'drive') return command('full')
  if (state === 'ending') return career.press?.(code)
  if (state === 'finish') return view.shot.skip()
  if (career.press(code) || options.press(code) || garage.press(code)) return
  if (code === 'Escape' || code === 'KeyP') return command('back')
  if (code === 'KeyC' && state === 'drive') {
    view.chase.next()
    prefs.camera = view.chase.set
    return save()
  }
  if (state === 'drive') return motion.hurry()
  if (code === 'Enter' || code === 'Space') command('accept')
  if (code === 'KeyH' && state === 'home') command('help')
  if (code === 'KeyU' && (state === 'prix' || (state === 'pick' && mode !== 'trial'))) command('kit')
  if (code === 'KeyV' && state === 'home') command('audio')
  if (['ArrowDown', 'KeyS', 'ArrowUp', 'KeyW'].includes(code)) {
    sounds('select')
    advance(code === 'ArrowDown' || code === 'KeyS' ? 1 : -1)
  }
  if (['ArrowRight', 'KeyD', 'ArrowLeft', 'KeyA'].includes(code)) {
    const right = code === 'ArrowRight' || code === 'KeyD'
    const row =
      (state === 'pause' || state === 'audio') &&
      menu.querySelector('[data-cmd=graphics].on,[data-cmd=look].on')?.dataset.cmd
    if (row) command(right ? row : row + 'Back')
    else if (state === 'prix' || (state === 'pick' && mode !== 'trial')) command(right ? 'harder' : 'easier')
    else if (state === 'pick') {
      sounds('select')
      advance(right ? 1 : -1)
    }
  }
}
// The slot under a thumb: a tap fires, sliding away from it fires behind
let shot = null
function fire(back) {
  if (!count && state === 'drive') {
    item = true
    itemBack = back
  }
}
document.addEventListener('pointerdown', (e) => {
  sound.unlock()
  if (state !== 'drive') return
  motion.hurry()
  if (e.target.closest('#slot')) {
    e.preventDefault()
    shot = { id: e.pointerId, x: e.clientX, y: e.clientY }
    return
  }
  const btn = e.target.closest('[data-hold]')
  if (!btn) return
  e.preventDefault()
  btn.setPointerCapture(e.pointerId)
  controls.finger(e.pointerId, btn)
})
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  document.addEventListener(type, (e) => {
    if (shot?.id === e.pointerId) {
      if (type === 'pointerup') fire(false)
      shot = null
    }
    controls.finger(e.pointerId)
  })
}
document.addEventListener('pointermove', (e) => {
  if (shot?.id === e.pointerId) {
    if (Math.hypot(e.clientX - shot.x, e.clientY - shot.y) > 26) {
      shot = null
      fire(true)
    }
    return
  }
  if (controls.fingers.has(e.pointerId)) {
    const btn = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-hold]')
    if (btn) controls.finger(e.pointerId, btn)
    return
  }
  if (e.pointerType !== 'mouse' || state === 'pick') return
  const target = e.target.closest('.action')
  if (!target || target.classList.contains('on')) return
  const list = [...menu.querySelectorAll('.action')]
  sel = list.indexOf(target)
  for (const b of list) b.classList.toggle('on', b === target)
})
document.addEventListener('click', (e) => {
  if (state === 'finish') return view.shot.skip()
  if (state === 'ending') return career.press?.('Pointer')
  options.clicked = +(e.target.closest('[data-slot]')?.dataset.slot || 0)
  command(e.target.closest('[data-cmd]')?.dataset.cmd)
})
window.addEventListener('resize', () => {
  view.resize()
  view.draw(worldTime, 0)
})
window.addEventListener('blur', () => {
  controls.held.clear()
  pause()
})
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause()
  previous = performance.now()
})
function step() {
  const hands = controls.read(),
    gas = !!hands.gas
  if (motion.lead) {
    if (gas && motion.stood > (wasGas ? 2.5 : 0.3)) motion.hurry()
    wasGas = gas
    jump = boost = launch = item = itemBack = false
    return motion.approach(STEP)
  }
  if (count > 0) {
    if (!gas) launch = false
    else if (!wasGas && count <= 1 + 1e-6 && race.time === 0) launch = true
    race.armed = launch
    wasGas = gas
    const t = count
    count = Math.max(0, count - STEP)
    if (count < 0.00001) count = 0
    race.count = count
    if (Math.ceil(count) !== Math.ceil(t)) motion.beat(Math.ceil(count))
    if (Math.ceil(count) !== Math.ceil(t)) sound.fx(count ? 'count' : 'go', Math.ceil(count))
    jump = item = false
    return
  }
  race.armed = false
  race.step({
    gas: hands.gas || hands.assist,
    brake: hands.brake,
    boost,
    burn: controls.is('boost') || controls.button('boost'),
    launch,
    steer: hands.steer,
    drift: hands.drift,
    jump,
    item,
    back: hands.back || itemBack,
  })
  slide(race)
  race.tape?.record(race.player)
  view.step()
  jump = boost = launch = item = itemBack = false
  if (race.done) finish()
}
function coast(dt) {
  view.shot?.update(motion.held ? 0 : dt)
  if (state === 'finish' && view.shot.done) {
    const run = after
    after = null
    run()
  }
}
function render(dt) {
  const live = state === 'drive',
    wall = dt
  if (motion.held) dt = 0
  // Reserve the last half-second before launch for the race itself.
  if (
    grand &&
    ((live && count < 2.85 && count > 0.55) || (state === 'results' && round < grand.courses.length - 1))
  )
    preparePodium(view)
  if (live || view.shot || !view.race) {
    worldTime += dt
    view.show(
      worldTime,
      dt,
      live && (controls.is('back') || controls.button('back')),
      live && !frozen ? acc / STEP : 1
    )
  }
  if (live) overlay.update(count, !!controls.pad)
  motion.frame(wall, live, count > 0 ? Math.max(0, count - acc) : 0, live ? overlay.arrow : 0)
  if (live && !count) {
    const p = race.player,
      b = view.chase.buzz
    controls.hum(
      0.55 * b + (p.boost > 0 ? 0.16 : 0),
      0.45 * b +
        (p.drift ? 0.1 + 0.22 * clamp(p.charge) : 0) +
        (p.boost > 0 ? 0.3 : 0) +
        0.05 * view.chase.at.flow
    )
  }
  if (live || state === 'finish') {
    const p = race.player
    const rumble =
      live && !count
        ? Math.max(view.blast?.rumble || 0, view.fracture?.rumble || 0, view.tide?.rumble || 0)
        : 0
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
  controls.poll(now)
  options.frame(now)
  if (state === 'career' || state === 'ending') career.frame?.(dt)
  if (state === 'drive') {
    if (count > 0) view.lights(count > 0.7 ? 5 : 12)
    if (count < 2.85 && !(count && view.rest)) view.sample(dt) // the graphics are measured by pictures without that work
    const run = dt * (count > 0 ? 1 : race.pace * view.chase.breathe())
    acc += run
    if (!count) acc += view.chase.creep(run, acc % STEP)
    while (acc >= STEP && state === 'drive') {
      step()
      acc -= STEP
    }
  } else acc = 0
  view.tidy(state === 'drive')
  coast(dt)
  if (MENUS.has(state) && !sketch()) view.idle()
  render(dt)
}
const MENUS = new Set(['home', 'pick', 'garage', 'prix', 'career', 'help', 'audio', 'pause', 'results']) // here the next race is made ready between two pictures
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
    get hud() {
      return overlay?.slot
    },
    motion,
    controls,
    options,
    learn,
    get sound() {
      return sound
    },
  }
}
