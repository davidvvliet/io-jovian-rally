// Seven cups. The small moons race in their real families: moons that share an orbit because they are pieces of one body.
//   CUPS[k]                       {id, name, note, courses:[four course ids]}
//   cupPlace(prefs,cup,level)     best finish so far, or undefined. recordCup(prefs,cup,level,place) keeps the better one
//   cupScreen(prefs,k,{level,difficulty,action,back})   the menu page
// Galilean places stay where old saves have them, in prefs.cups[level]. The rest live in prefs.moonCups[id][level].
import { Course, moons } from './course.js'
import { icon, diagram, place } from './ui.js'
import { coin, won, medalStyle } from './medals.js'
const cup = (id, name, note, ...names) => ({
  id,
  name,
  note,
  get courses() {
    return (this.ids ??= names.map((n) =>
      typeof n === 'number' ? n : moons.findIndex((m, i) => i > 6 && m.name === n)
    ))
  },
})
export const CUPS = [
  cup('galilean', 'Galilean Cup', 'The four great moons, three laps each.', 0, 1, 2, 3),
  cup(
    'inner',
    'Inner Cup',
    'Inside the orbit of Io, where Jupiter fills the sky.',
    'Metis',
    'Adrastea',
    'Amalthea',
    'Thebe'
  ),
  cup(
    'himalia',
    'Himalia Cup',
    'One asteroid, broken up long ago. These are the pieces.',
    'Leda',
    'Ersa',
    'Dia',
    'Himalia'
  ),
  cup(
    'wanderer',
    'Wanderer Cup',
    'Four loners, each on an orbit of its own.',
    'Themisto',
    'S/2018 J 4',
    'Carpo',
    'Valetudo'
  ),
  cup(
    'ananke',
    'Ananke Cup',
    'They circle Jupiter backwards, 21 million km out.',
    'Harpalyke',
    'Thyone',
    'Iocaste',
    'Ananke'
  ),
  cup(
    'carme',
    'Carme Cup',
    'A tight family of dark, red, captured rock.',
    'Kalyke',
    'Isonoe',
    'Arche',
    'Carme'
  ),
  cup(
    'pasiphae',
    'Pasiphae Cup',
    'The outer edge. Nothing past here but the dark.',
    'Autonoe',
    'Megaclite',
    'Sinope',
    'Pasiphae'
  ),
]
export const cupPlace = (prefs, c, level) =>
  c.id === 'galilean' ? prefs.cups?.[level] : prefs.moonCups?.[c.id]?.[level]
export function recordCup(prefs, c, level, at) {
  const best = Math.min(at, cupPlace(prefs, c, level) || 6)
  if (c.id === 'galilean') (prefs.cups ??= {})[level] = best
  else ((prefs.moonCups ??= {})[c.id] ??= {})[level] = best
  return best
}
// The best place at any difficulty, for the trophy on the shelf: 3 gold, 2 silver, 1 bronze
export const trophy = (prefs, c) =>
  Math.max(0, 4 - Math.min(...[0, 1, 2, 3].map((l) => cupPlace(prefs, c, l) || 9)))
let styled
const drawn = new Map(),
  sketch = (id) => drawn.get(id) ?? drawn.set(id, diagram(new Course(id))).get(id)
export function cupScreen(prefs, k, { level, difficulty, action, back }) {
  medalStyle()
  if (!styled) {
    styled = document.head.appendChild(document.createElement('style'))
    styled.textContent = `
.cups{top:46.5%}.shelf{display:grid;gap:.42rem;margin:1.2rem 0 .5rem}
.shelf button{display:flex;align-items:center;gap:1.3rem;padding:.5rem 1.4rem;min-height:3.9rem;font:1.75rem Rally;letter-spacing:.03em;text-transform:uppercase;text-align:left;transform:skewX(-9deg);border:.14rem solid #96aadd45;border-radius:.41rem;background:linear-gradient(90deg,#2b3a5bcc,#16203ad0);color:#dfe8f7}
.shelf button.on{color:#171629;border-color:#fff3a6;background:linear-gradient(#fff38b,#ffce36 49%,#ffb115 50%,#ff9b08)}
.shelf em{margin-left:auto;font-style:normal;font-size:1.35rem;opacity:.85}
.pot{width:2.7rem;height:2.7rem;flex:none;color:#51607f;display:grid}.pot svg{width:100%;height:100%}
.pot.p3{color:#ffc52e;filter:drop-shadow(0 0 .5rem #ffb31399)}.pot.p2{color:#dfe8f2}.pot.p1{color:#e39860}
.shelf .on .pot{filter:none;color:#1716295c}.shelf .on .pot.p1,.shelf .on .pot.p2,.shelf .on .pot.p3{color:#171629}
.legs{position:absolute;right:5%;bottom:6%;display:grid;grid-template-columns:repeat(4,auto);gap:2.6rem;text-align:center;text-shadow:0 .2rem .5rem #000}
.legs div{font:1.4rem Rally;text-transform:uppercase}.legs svg{display:block;width:9.4rem;height:9.4rem;margin:0 auto .8rem;filter:drop-shadow(0 .4rem .42rem #040414aa)}
.legs .coin{width:1.9rem;height:1.9rem;margin-left:.6rem}
.cupNote{color:#c6d3ea;font-size:1.5rem;margin:.2rem 0 .4rem;min-height:2.1rem}
@media(max-aspect-ratio:1.15){.legs{display:none}}
@media(max-height:520px) and (orientation:landscape){.shelf{gap:.3rem;margin:.6rem 0 .3rem}.shelf button{min-height:3.7rem;padding:.35rem 1.4rem}.cupNote{display:none}.legs svg{width:8rem;height:8rem}}`
  }
  const c = CUPS[k],
    full = CUPS.filter((q) => trophy(prefs, q) === 3).length
  return (
    '<section class="courses cups"><div class="head">Grand Prix' +
    (full ? ' • ' + full + ' / ' + CUPS.length + ' won' : '') +
    '</div><h1>' +
    c.name +
    '</h1><p class="cupNote">' +
    c.note +
    '</p><div class="shelf">' +
    CUPS.map((q, i) => {
      const b = cupPlace(prefs, q, level)
      return (
        '<button data-cmd="cup' +
        i +
        '" class="' +
        (i === k ? 'on' : '') +
        '"><span class="pot p' +
        trophy(prefs, q) +
        '">' +
        icon('cup') +
        '</span>' +
        q.name.replace(' Cup', '') +
        '<em>' +
        (b ? place(b) : '') +
        '</em></button>'
      )
    }).join('') +
    '</div>' +
    difficulty +
    '<div class="menuList">' +
    action +
    '</div></section>' +
    '<div class="legs">' +
    c.courses
      .map(
        (id) =>
          '<div>' + sketch(id) + moons[id].name + (won(prefs, id) ? coin(won(prefs, id)) : '') + '</div>'
      )
      .join('') +
    '</div><div class="footer">' +
    back +
    '</div>'
  )
}
