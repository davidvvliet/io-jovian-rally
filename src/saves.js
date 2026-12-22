// Saves from the time of the 119 courses, brought over once: bringOver(prefs), before anything reads them.
// Records, medals and ghosts of the eight courses keep their numbers and need no help. What the small moons had stays where it lies, nothing reads it.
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
  if (prefs.maps === 8) return
  prefs.maps = 8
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
