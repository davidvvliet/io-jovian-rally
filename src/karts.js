// The six karts, who drives them, and which one is yours. Data only: safe to import in node
//   KARTS[k]       name, number, colour, usual driver, a line of character, and tune: multipliers near 1 for physics.js
//   player()       the kart you drive. choose(k) sets it, main.js keeps it in prefs.kart
//   kartOf(i)      the kart rival i drives: their own, except that whoever owns the one you took drives Kestrel
//   meet(k)        a duel: from now on rival 0 is DRIVERS[k]. meet(-1) is the usual field
import { DRIVERS } from './rivals.js'

// top: speed. accel: thrust. grip: how much of it the tyres keep in a bend. turn: how quickly the nose comes round.
// weight: who gives way in a shove, and how a crest or the rail feels. drift: how fast a slide charges.
// link, trick, land: how much a linked slide, a big trick and a clean landing give, see moves.js
// slip: how far the body hangs out in a slide, for the look only. boost: how long a boost lasts, and the longer the gentler. shove: weight in a contact
// Balanced by lab/garage/b10/balance.mjs: one percent of top speed is worth about .8 percent of a lap, five times more than anything else here
export const KARTS = [
  {
    name: 'Kestrel',
    num: '07',
    color: '#ff4a14',
    kind: 'All-rounder',
    line: 'Honest in every corner. No bad days, no excuses.',
    tune: {
      top: 1,
      accel: 1,
      grip: 1,
      turn: 1,
      weight: 1,
      drift: 1,
      slip: 1,
      boost: 1,
      shove: 1,
      link: 1,
      trick: 1,
      land: 1,
    },
  },
  {
    name: 'Vantage',
    num: '22',
    color: '#1c96ff',
    kind: 'Grip',
    line: 'Two wings and all the grip on Jupiter. It earns its time in the bends.',
    tune: {
      top: 1.0085,
      accel: 1.01,
      grip: 1.12,
      turn: 1.03,
      weight: 0.96,
      drift: 0.92,
      slip: 0.7,
      boost: 0.9,
      shove: 0.92,
      link: 1,
      trick: 1,
      land: 1,
    },
  },
  {
    name: 'Drayman',
    num: '41',
    color: '#ffc01c',
    kind: 'Heavyweight',
    line: 'Built to haul ore. Slow to wake, impossible to move aside.',
    tune: {
      top: 1.017,
      accel: 0.9,
      grip: 1.05,
      turn: 0.9,
      weight: 1.12,
      drift: 1.02,
      slip: 0.85,
      boost: 1.45,
      shove: 1.4,
      link: 1,
      trick: 1,
      land: 1.1,
    },
  },
  {
    name: 'Mantis',
    num: '88',
    color: '#14d394',
    kind: 'Sprinter',
    line: 'Light as a wrench and twice as nervous. Gone before the lights are.',
    tune: {
      top: 0.988,
      accel: 1.12,
      grip: 0.97,
      turn: 1.1,
      weight: 0.88,
      drift: 0.98,
      slip: 1.1,
      boost: 0.65,
      shove: 0.7,
      link: 1,
      trick: 1.3,
      land: 1,
    },
  },
  {
    name: 'Corsair',
    num: '13',
    color: '#f0294f',
    kind: 'Drifter',
    line: 'Only happy sideways. Hold the slide and it pays you back.',
    tune: {
      top: 1.0028,
      accel: 0.97,
      grip: 0.91,
      turn: 1.06,
      weight: 0.98,
      drift: 1.12,
      slip: 1.45,
      boost: 1,
      shove: 1,
      link: 1.4,
      trick: 1,
      land: 1,
    },
  },
  {
    name: 'Halcyon',
    num: '56',
    color: '#a35cff',
    kind: 'Top speed',
    line: 'A bullet with a seat in it. Find it a straight.',
    tune: {
      top: 1.0248,
      accel: 0.88,
      grip: 0.94,
      turn: 0.93,
      weight: 0.94,
      drift: 0.94,
      slip: 0.8,
      boost: 1.25,
      shove: 0.85,
      link: 1,
      trick: 1,
      land: 1,
    },
  },
]
KARTS.forEach((k, i) => {
  k.driver = i ? DRIVERS[i - 1].name : null
})
let mine = 0
export const player = () => mine
export const choose = (k) => (mine = KARTS[k] ? +k : 0)
let guest = -1
export const meet = (k) => (guest = k)
export const kartOf = (i, pick = mine) => {
  if (guest >= 0) i = guest
  return i + 1 === pick ? 0 : i + 1
}
