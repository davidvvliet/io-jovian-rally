// The pictures on the page "How to drive": the road from above, the kart as a wedge, what one does in gold. Drawn as signs, a few lines each
const W = 88,
  H = 56
const road = (d, w = 26) =>
  [
    [w + 5, '#e9e4da'],
    [w + 5, '#c8401c', '5 5'],
    [w, '#3a3d44'],
  ]
    .map(
      ([k, c, dash]) =>
        `<path d="${d}" fill="none" stroke="${c}" stroke-width="${k}"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`
    )
    .join('')
const kart = (x, y, a = 0, c = '#ff5a1c') =>
  `<g transform="translate(${x} ${y}) rotate(${a})"><path d="M-4.6-4h2v3h-2zM2.600-4h2v3h-2zM-5.200 2.500h2.600v4h-2.600zM2.600 2.500h2.600v4h-2.600z" fill="#0b0d12"/><path d="M0-8.500 2.600-1 3.200 6h-6.400L-2.600-1Z" fill="${c}" stroke="#0b0d12" stroke-width=".9"/><circle r="1.700" cy="1" fill="#fff"/></g>`
const way = (d, dash = '') =>
  `<path d="${d}" fill="none" stroke="#ffc34d" stroke-width="2.600" stroke-linecap="round"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`
const tip = (x, y, a) =>
  `<path transform="translate(${x} ${y}) rotate(${a})" d="M0-5 4.600 2.500h-9.200Z" fill="#ffc34d"/>`
const spark = (x, y, c, r = 3.4) =>
  `<path transform="translate(${x} ${y}) scale(${r / 4})" d="M0-5 1.300-1.300 5 0 1.300 1.300 0 5-1.300 1.300-5 0-1.300-1.300Z" fill="${c}"/>`
const flame = (x, y, a = 0, s = 1) =>
  `<g transform="translate(${x} ${y}) rotate(${a}) scale(${s})"><path d="M-2.600 0h5.200L0 13Z" fill="#4fb4ff"/><path d="M-1.300 0h2.600L0 7Z" fill="#eaf7ff"/></g>`
const side = (x, y, a = 0) =>
  `<g transform="translate(${x} ${y}) rotate(${a})"><path d="M-10-1-3-4.500 1-4.500 10 0 10 1.500h-20Z" fill="#ff5a1c" stroke="#0b0d12" stroke-width=".9"/><circle cx="-2" cy="-6" r="2.300" fill="#fff" stroke="#0b0d12" stroke-width=".7"/><circle cx="-6.500" cy="2.200" r="3.400" fill="#0b0d12"/><circle cx="6.500" cy="2.200" r="3" fill="#0b0d12"/></g>`
const land =
    '<rect y="44" width="88" height="12" fill="#3a3d44"/><rect y="43" width="88" height="2" fill="#e9e4da"/>',
  bend = 'M20 62V44Q20 20 48 20H96'
const sheet = (inner) => `<svg class="how" viewBox="0 0 ${W} ${H}" aria-hidden="true">${inner}</svg>`
export const HOW = [
  // fast start: the last lamp
  sheet(
    '<rect x="13" y="5" width="62" height="20" rx="4" fill="#0b0d12" stroke="#7f8893"/>' +
      [
        [25, '#5a1208'],
        [44, '#5a1208'],
        [63, '#ff3a1c'],
      ]
        .map(([x, c]) => `<circle cx="${x}" cy="15" r="6.500" fill="${c}"/>`)
        .join('') +
      kart(44, 38) +
      flame(41.5, 44) +
      flame(46.5, 44)
  ),
  // drift
  sheet(
    road(bend) +
      way('M20 56V45Q20 22 44 20', '3 4') +
      kart(31, 27, 72) +
      spark(23, 31, '#fff') +
      spark(20, 37, '#ffc228') +
      spark(25, 38, '#57ebff')
  ),
  // snap: white, gold, and now
  sheet(
    way('M10 40H62') +
      spark(14, 24, '#f8fafb', 7) +
      spark(38, 24, '#ffc228', 9) +
      '<circle cx="38" cy="40" r="4.500" fill="#fff"/>' +
      tip(70, 40, 90) +
      spark(68, 22, '#57ebff', 11)
  ),
  // link
  sheet(
    road('M-6 44H16Q36 44 42 28T70 12H96', 22) +
      way('M4 44H16Q36 44 42 28', '3 4') +
      tip(63, 14, 72) +
      way('M42 28Q48 14 60 14') +
      kart(33, 38, 30) +
      spark(24, 46, '#57ebff', 4)
  ),
  // boost
  sheet(
    road('M44 62V-6', 34) +
      kart(44, 20) +
      flame(41.5, 27, 0, 1.5) +
      flame(46.5, 27, 0, 1.5) +
      way('M30 30V12') +
      tip(30, 9, 0) +
      way('M58 30V12') +
      tip(58, 9, 0)
  ),
  // slipshot
  sheet(
    road('M44 62V-6', 44) +
      kart(36, 12, 0, '#1c96ff') +
      '<path d="M32 24v8m8-8v8" stroke="#cfe6f2" stroke-width="1.600" stroke-dasharray="3 2"/>' +
      kart(36, 42) +
      way('M43 38Q54 32 54 18') +
      tip(54, 14, 0)
  ),
  // tricks
  sheet(
    land +
      '<path d="M2 44 30 32V44Z" fill="#d9a021" stroke="#0b0d12"/>' +
      side(54, 20, -16) +
      way('M40 12A17 14 0 0 1 69 14') +
      tip(70.5, 17, 155)
  ),
  // clean landing
  sheet(
    land +
      way('M6 12Q34 8 50 30', '3 4') +
      side(58, 35, 0) +
      way('M74 36H78') +
      tip(82, 36, 90) +
      '<path d="M50 41l-5 0M68 41l5 0" stroke="#fff" stroke-width="1.500"/>'
  ),
  // side hop
  sheet(
    road('M44 62V-6', 44) +
      '<path d="M29 9 38 7 42 13 39 20 30 20 27 14Z" fill="#8a4a2a" stroke="#0b0d12"/>' +
      kart(35, 42, 8) +
      way('M42 40H52') +
      tip(56, 40, 90)
  ),
  // racing line
  sheet(
    road(bend, 30) +
      way('M10 60V48Q24 24 48 22Q66 18 86 11') +
      '<path d="M7 50h26M7 45h26" stroke="#ffb515" stroke-width="2"/>' +
      kart(17.5, 39, 24)
  ),
]
