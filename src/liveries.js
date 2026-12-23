// Extra paint for every kart and a helmet for every driver, each with one clear way to earn it. Data and rules; kart.js paints them.
//   LIVERIES[kart], HELMETS[kart]   [{id,name,mode,a,b,c,how,part(prefs),done(prefs)}]  the first is the team's own, always yours
//   coat(prefs,kart)                what that kart wears now: {mode,a,b,c, lid,la,lb,lc}, for paint() in kart.js
//   wear(prefs)                     dresses the player's kart for the next scene. Rivals keep their team paint
//   news(prefs)                     what was earned since the last call, as a line for the results
// mode: 1 heritage (twin stripes), 2 endurance (slashed split), 3 works (bare carbon, trim that has seen heat)
import { CUP, trophy } from './cups.js'
import { KARTS, player } from './karts.js'
import { dress } from './kart.js'
import { title, JUNIPER } from './course.js'
import { count } from './medals.js'
import { LIDS, PAINTS, STOPS, passed } from './career.js'
const step = (how, n, have) => ({
  how,
  done: (p) => have(p) >= n,
  part: (p) => (n > 1 ? Math.min(n, have(p)) + ' / ' + n : ''),
})
const prix = step('Win the ' + CUP.name, 1, (p) => +(trophy(p) === 3))
const stop = (id) => {
  const i = STOPS.findIndex((s) => s.id === id)
  return step('Career: top three on ' + STOPS[i].name, 1, (p) => +passed(p, i))
}
const medals = (n) => step('Earn ' + n + ' medals of any kind', n, (p) => count(p, 1))
const silvers = (n) => step('Earn ' + n + ' silver medals or better', n, (p) => count(p, 2))
const golds = (n) => step('Earn ' + (n > 1 ? n + ' gold medals' : 'a gold medal'), n, (p) => count(p, 3))
const iridium = (n) => step('Earn ' + n + ' iridium medals', n, (p) => count(p, 4))
const beat = (id) => ({
  how: 'Beat the works ghost on ' + title(id),
  done: (p) => (p.medals?.[id] || 0) >= 4,
  part: (p) => ((p.medals?.[id] || 0) >= 3 ? 'Ghost unlocked' : 'Win gold first'),
})
const ghosts = (n) => step('Beat ' + n + ' works ghosts', n, (p) => count(p, 4))
const TEAM = { id: 'team', name: 'Team', mode: 0, how: '', done: () => true, part: () => '' }
const BARE = { a: 0x0d0f11, b: 0x0d0f11 }
let made
function build() {
  const set = (h, e, c, id) => [
    { ...TEAM, name: 'Team paint' },
    { id: 'heritage', name: 'Heritage', mode: 1, ...h },
    { id: 'endurance', name: 'Endurance', mode: 2, ...e },
    { id: 'works', name: 'Works carbon', mode: 3, ...BARE, c, ...(id < 0 ? ghosts(3) : beat(id)) },
  ]
  const lid = (name, mode, a, b, c, rule) => [
    { ...TEAM, name: 'Team helmet' },
    { id: 'special', name, mode, a, b, c, ...rule },
  ]
  made = {
    LIVERIES: [
      set(
        { a: 0xe9e2d0, b: 0x9c1f14, c: 0x1c2a44, ...prix },
        { a: 0x23272d, b: 0xf5460c, c: 0xe8e4da, ...silvers(3) },
        0xff6a2a,
        0
      ),
      set(
        { a: 0x12315c, b: 0xe6e1d2, c: 0xc23b22, ...stop('callisto') },
        { a: 0xe4e7ea, b: 0x0c70c8, c: 0x0f1418, ...golds(1) },
        0x4aa8ff,
        1
      ),
      set(
        { a: 0x24402f, b: 0xd9b23c, c: 0xefe8d6, ...stop('ganymede') },
        { a: 0xd9dadb, b: 0xe2a010, c: 0x17191b, ...golds(2) },
        0xffc53a,
        2
      ),
      set(
        { a: 0xbcc4c6, b: 0x0d4a37, c: 0xd8892a, ...stop('europa') },
        { a: 0x17211e, b: 0x0a7450, c: 0xe6ebe8, ...golds(3) },
        0x35e0a4,
        3
      ),
      set(
        { a: 0x4a0d18, b: 0xd7b25c, c: 0xefe6d2, ...stop('io') },
        { a: 0xe8e5df, b: 0xb01230, c: 0x121315, ...golds(4) },
        0xff4a63,
        JUNIPER
      ),
      set(
        { a: 0xd8d4c8, b: 0x3a2a63, c: 0xb7552a, ...stop('juniper') },
        { a: 0x1f1b2c, b: 0x45208e, c: 0xe9e7ef, ...golds(5) },
        0xb388ff,
        -1
      ),
    ],
    HELMETS: [
      lid('Talon', 1, 0x16181c, 0xf5460c, 0xf6f0e2, medals(2)),
      lid('Meridian', 2, 0xe9ecee, 0x0c4f9c, 0xd8432a, medals(3)),
      lid('Orebreaker', 3, 0x1b1c1e, 0xe2a010, 0xefe8d6, medals(4)),
      lid('Compound', 4, 0x0c1613, 0x12c98d, 0xe9f2ee, medals(5)),
      lid('Broadside', 5, 0xece7dc, 0x16171a, 0xc4142f, iridium(2)),
      lid('Contrail', 6, 0x1d1436, 0xbfa2ff, 0xff8a3c, iridium(4)),
    ],
  }
  // The prizes of the career go on every shelf. And what has been earned stays earned: prefs.seen remembers it
  for (let k = 0; k < KARTS.length; k++) {
    const keep = (x) => ({ ...x, done: (p) => x.done(p) || !!p.seen?.includes(k + '-' + x.id) })
    made.LIVERIES[k] = [...made.LIVERIES[k], ...PAINTS].map(keep)
    made.HELMETS[k] = [...made.HELMETS[k], ...LIDS()].map(keep)
  }
}
// Built on first use: Juniper Heights has to be there first
const all = (k) => {
  if (!made) build()
  return made[k]
}
export const liveries = (k) => all('LIVERIES')[k],
  helmets = (k) => all('HELMETS')[k]
const own = (prefs, list, id) => {
  const i = list.findIndex((x) => x.id === id)
  return i > 0 && list[i].done(prefs) ? i : 0
}
export const worn = (prefs, k) => [
  own(prefs, liveries(k), prefs.paint?.[k]),
  own(prefs, helmets(k), prefs.lids?.[k]),
]
export function mix(k, i, j) {
  const p = liveries(k)[i],
    q = helmets(k)[j]
  return { mode: p.mode, a: p.a, b: p.b, c: p.c, lid: q.mode, la: q.a, lb: q.b, lc: q.c }
}
export const coat = (prefs, k) => mix(k, ...worn(prefs, k))
export function wear(prefs) {
  dress.length = 0
  dress[player()] = coat(prefs, player())
}
export function news(prefs) {
  const seen = new Set((prefs.seen ??= [])),
    got = []
  KARTS.forEach((q, k) =>
    [liveries(k), helmets(k)].forEach((list, lid) =>
      list.forEach((x) => {
        const key = k + '-' + x.id
        if (x.id !== 'team' && !seen.has(key) && x.done(prefs)) {
          prefs.seen.push(key)
          got.push(q.name + ' ' + x.name + (lid ? ' helmet' : ''))
        }
      })
    )
  )
  if (!got.length) return ''
  return (
    '<div class="medalLine reward"><b>Unlocked</b>' +
    (got.length > 2 ? got.length + ' new looks in the garage' : got.join('<br>')) +
    '</div>'
  )
}
