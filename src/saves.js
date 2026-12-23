// Saves from the time of the 119 courses, brought over once: bringOver(prefs), before anything reads them.
// Then, since the bonus runs are part of the big maps, a second step: five(prefs).
// Records, medals and ghosts keep their numbers and need no help; those of the runs stay in the file, unseen. What the small moons had stays where it lies, nothing reads it.
//   the career    its old stops become new ones, so that whoever was half way goes on half way
//   the garage    paint and helmets earned by the old rules are written into prefs.seen, where liveries.js finds them
//   the runs      were open to everybody, so they stay open: prefs.open
const STOPS = [
    'pasiphae',
    'carme',
    'under',
    'ananke',
    'himalia',
    'tube',
    'wanderer',
    'galilean',
    'ring',
    'inner',
    'final',
  ],
  DUELS = ['under', 'tube', 'ring', 'final']
const TO = [
  ['callisto', 1],
  ['ganymede', 2],
  ['europa', 3],
  ['io', 5],
] // a new stop, and how many old ones it stands for
export function bringOver(prefs) {
  if (prefs.maps === 5) return
  if (prefs.maps !== 8) eight(prefs)
  five(prefs)
}
function eight(prefs) {
  const won = new Set(prefs.career?.won),
    any = (x) => Object.keys(x || {}).length > 0
  if (!won.size && ![prefs.records, prefs.medals, prefs.cups, prefs.moonCups].some(any)) return // nobody has raced yet
  prefs.open = [4, 5, 6]
  const best = (cup) =>
    Math.min(9, ...Object.values((cup === 'galilean' ? prefs.cups : prefs.moonCups?.[cup]) || {}))
  const n = STOPS.findIndex((id) => (DUELS.includes(id) ? !won.has(id) : best(id) > 3))
  for (const [id, k] of TO) if (n < 0 || n >= k) won.add(id)
  if (won.size) prefs.career = { ...prefs.career, won: [...won] }
  const medals = (r) => Object.values(prefs.medals || {}).filter((x) => x >= r).length,
    seen = new Set(prefs.seen)
  const give = (what, rules) => rules.forEach((ok, kart) => ok && seen.add(kart + '-' + what)),
    first = (cup) => best(cup) === 1
  give('heritage', [STOPS.some(first), ...['himalia', 'wanderer', 'ananke', 'carme', 'pasiphae'].map(first)])
  give(
    'endurance',
    [5, 10, 20, 35, 50, 75].map((k) => medals(3) >= k)
  )
  give('special', [
    medals(1) >= 5,
    medals(1) >= 15,
    medals(1) >= 30,
    medals(1) >= 60,
    medals(4) >= 3,
    medals(4) >= 10,
  ])
  prefs.seen = [...seen]
}
// Everything the old rules had given is written into prefs.seen: count of medals over eight courses, works ghosts on six of them, a cup of four races, helmets for the runs of the career
function five(prefs) {
  prefs.maps = 5
  const won = new Set(prefs.career?.won),
    medal = (id) => prefs.medals?.[id] || 0,
    eight = [0, 1, 2, 3, 4, 5, 6, 118],
    count = (r) => eight.filter((id) => medal(id) >= r).length
  const places = Object.values(prefs.cups || {}),
    place = Math.min(9, ...places),
    cup = place < 4,
    seen = new Set(prefs.seen)
  const give = (what, rules) => rules.forEach((ok, kart) => ok && seen.add(kart + '-' + what)),
    all = (what, ok) => give(what, Array(6).fill(ok))
  give('heritage', [
    place === 1,
    won.has('callisto'),
    won.has('ganymede'),
    won.has('europa'),
    won.has('io'),
    cup,
  ])
  give(
    'endurance',
    [1, 2, 3, 4, 6, 8].map((n) => count(3) >= n)
  )
  give(
    'works',
    [0, 1, 2, 3, 5, 6].map((id) => medal(id) >= 4)
  )
  give('special', [count(1) >= 2, count(1) >= 4, count(1) >= 6, count(1) >= 8, count(4) >= 3, count(4) >= 6])
  for (const id of ['under', 'tube', 'ring', 'final']) all(id, won.has(id))
  all(
    'orbit',
    cup &&
      prefs.cups[3] === 1 &&
      count(3) === 8 &&
      ['callisto', 'ganymede', 'europa', 'io', 'under', 'tube', 'ring', 'final'].every((id) => won.has(id))
  )
  if (won.has('final') && !won.has('juniper')) prefs.career.won.push('juniper') // the last stop was the race in Juniper Heights
  if (seen.size || prefs.seen) prefs.seen = [...seen]
}
