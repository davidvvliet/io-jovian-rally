// What wheels throw up where the ground is not the dust of a moon: numbers only, for effects.js. Which of them flies when is said in tread.js
//   treads({KINDS,layer,cloud,wisp,crown,STREAK,GRAIN})   adds the wheels' own kinds to KINDS and answers what else a hit, a landing or a jet throws up on each ground: {ground:{kinds,inks}}
//   blades(art,size,grid)                                paints two more shapes into a copy of the atlas: a blade of grass and a drop
// `air` in a layer: how fast the air of the ring slows it, 1/s. Nothing of that is ever used out in space
export const BLADE = 4,
  DROP = 5
// Linear. Smoke of rubber is nearly white and a little blue. Water has no colour of its own, it has what stands round it
const SMOKE = [
    [0.74, 0.75, 0.78],
    [0.9, 0.91, 0.93],
    [0.62, 0.63, 0.67],
  ],
  WATER = [
    [1.05, 1.15, 1.2],
    [1.55, 1.62, 1.65],
    [0.75, 0.86, 0.92],
  ],
  HOT = [
    [3, 2.1, 0.85],
    [3, 1.35, 0.3],
    [2.8, 2.5, 1.7],
  ],
  GREEN = [
    [0.13, 0.26, 0.035],
    [0.24, 0.42, 0.07],
    [0.36, 0.47, 0.12],
  ],
  FOAM = [
    [0.8, 0.87, 0.9],
    [0.95, 1, 1],
    [0.62, 0.72, 0.76],
  ],
  CLAY = [
    [0.135, 0.07, 0.034],
    [0.19, 0.105, 0.055],
    [0.085, 0.046, 0.025],
  ],
  EARTH = [
    [0.05, 0.032, 0.017],
    [0.09, 0.057, 0.03],
    [0.135, 0.092, 0.052],
  ]
// The town itself: crumbs of the road, pale dust of the street. Then the ball field and the garden, brown as they were, and white gravel
export const STREET = {
  gravity: 1.24,
  shade: [0.44, 0.44, 0.52],
  grit: [0x4a4a4c, 0x35353a, 0x67676a, 0x8b8a88],
  sheet: [0xa6a7ab, 0xbcbdc0, 0x909297],
  skid: 0x131110,
  rut: 0x433c37,
  ember: [
    [0.7, 0.85, 1],
    [1, 0.95, 0.8],
  ],
}
const LIME = [
    [0.8, 0.79, 0.75],
    [0.92, 0.91, 0.87],
    [0.66, 0.65, 0.62],
  ],
  RIME = [
    [1.5, 1.8, 2.1],
    [2.3, 2.5, 2.7],
    [0.7, 0.95, 1.2],
  ]
const BROWN = { grit: [0x7b6552, 0x5d4c43, 0x9a8068, 0xb29a7c], sheet: [0xc4a684, 0xd9c1a0, 0xa58868] },
  STONES = { grit: [0xd8d2c4, 0xa59d8f, 0xece7da, 0x857d71], sheet: [0xcdc5b5, 0xdcd5c6, 0xb7ae9d] },
  RED = { grit: [0x7a4f35, 0x5d3a28, 0x94684a, 0xa97b5c], sheet: [0xb98a68, 0xcba283, 0x9d7152] } // the red earth of the ball field
// Drops take their light from the lamps over the road (lens in wonders-juniper.js), so they are nearly white here and no brighter: the charge has to stay the brightest thing. While the jets burn they have the light of the jets
const GLINT = [
    [0.84, 0.91, 0.95],
    [1.22, 1.27, 1.27],
    [0.58, 0.66, 0.72],
  ],
  JET = [
    [0.95, 1.35, 1.75],
    [1.35, 1.75, 2.1],
    [0.65, 0.95, 1.35],
  ]
export function treads({ KINDS, layer, cloud, wisp, CROWN, STREAK, GRAIN }) {
  // Every groove of the tyre throws its own arc: a thin torn sheet that comes apart into drops. Those that leave it first fly through the sparks and shine as the charge does. The others show only a little behind the tyre: at the tyre the sparks have the word
  const fan = (drops, sheet) => [
    wisp({
      jet: 1,
      rate: 0.65,
      life: [0.16, 0.4],
      size: [0.18, 0.95],
      pull: [0.8, 0.93],
      apex: [0.1, 0.95],
      back: [4, 11],
      side: 0.5,
      jit: 0.05,
      shut: 0.06,
      grav: 1.5,
      alpha: 0.38,
      color: sheet,
    }),
    {
      cell: DROP,
      jet: 1,
      rate: 1.0,
      fadeIn: 0.2,
      life: [0.26, 0.5],
      size: [0.03, 0.022],
      pull: [0.78, 0.94],
      apex: [0.15, 1.2],
      back: [4, 13],
      side: 0.7,
      jit: 0.05,
      shut: 0.055,
      grav: 1.5,
      color: drops,
      trail: 1,
    },
    {
      cell: DROP,
      jet: 1,
      rate: 0.5,
      fadeIn: 0.2,
      life: [0.28, 0.5],
      size: [0.047, 0.034],
      pull: [0.8, 0.94],
      apex: [0.25, 1.5],
      back: [4, 12],
      side: 0.9,
      jit: 0.06,
      shut: 0.026,
      grav: 1.5,
      color: drops,
      trail: 1,
    },
    {
      cell: STREAK,
      add: 1,
      jet: 1,
      rate: 0.85,
      life: [0.14, 0.36],
      size: [0.062, 0.03],
      pull: [0.78, 0.93],
      apex: [0.12, 1.05],
      back: [4, 12],
      side: 0.6,
      jit: 0.05,
      shut: 0.05,
      grav: 1.5,
      color: 'charge',
      trail: 1,
    },
  ]
  Object.assign(KINDS, {
    // A tyre that slides on dry road: thin, low, and the air has stopped it a kart's length behind
    smoke: [
      cloud({
        rate: 0.85,
        life: [0.32, 0.85],
        size: [0.34, 1.55],
        pull: [0.42, 0.8],
        rise: [0.15, 1.0],
        side: 1,
        jit: 0.12,
        grav: 0,
        air: 1.6,
        alpha: 0.42,
        fadeIn: 0.08,
        fade: 1.3,
        color: SMOKE,
      }),
      wisp({
        rate: 1.0,
        life: [0.13, 0.34],
        size: [0.3, 1.25],
        pull: [0.62, 0.88],
        rise: [0.05, 0.55],
        side: 0.6,
        jit: 0.08,
        grav: 0,
        air: 1,
        alpha: 0.58,
        color: SMOKE,
      }),
    ],
    // The wet road: the tread throws the film up behind it, in fine drops that draw lines
    spray: [
      {
        cell: DROP,
        rate: 2.1,
        life: [0.15, 0.4],
        size: [0.026, 0.02],
        pull: [0.55, 0.9],
        apex: [0.05, 1.1],
        back: [1, 8],
        side: 2.8,
        jit: 0.1,
        shut: 0.055,
        color: WATER,
        trail: 1,
      },
      {
        cell: DROP,
        rate: 0.45,
        life: [0.2, 0.5],
        size: [0.046, 0.034],
        pull: [0.62, 0.92],
        apex: [0.1, 1.5],
        back: [1, 8],
        side: 1.8,
        jit: 0.08,
        shut: 0.022,
        color: WATER,
        trail: 1,
      },
    ],
    // The outer rear wheel in a drift on the wet road. Low, and gone in half a second
    fan: fan(GLINT, FOAM),
    fanlit: fan(JET, JET),
    // Rims and studs on plate: short, white-gold, gone before they are past the kart
    scrape: [
      {
        cell: STREAK,
        add: 1,
        rate: 2.0,
        life: [0.08, 0.26],
        size: [0.055, 0.022],
        pull: [0.55, 0.96],
        rise: [0.2, 2.5],
        cone: 1.9,
        jit: 0.06,
        shut: 0.045,
        bounce: 0.45,
        color: HOT,
        cool: [0.9, 0.42, 0.2],
        trail: 1,
      },
    ],
    // Short lawn: crumbs of dark earth, a few blades that sail
    turf: [
      {
        cell: GRAIN,
        cells: 2,
        rate: 0.62,
        life: [0.35, 0.85],
        size: [0.072, 0.058],
        pull: [0.6, 0.9],
        apex: [0.1, 1.4],
        back: [2, 9],
        side: 1.3,
        jit: 0.1,
        shut: 0.01,
        color: EARTH,
        spin: 9,
        trail: 1,
      },
      {
        cell: BLADE,
        rate: 0.55,
        life: [0.45, 1.05],
        size: [0.17, 0.15],
        pull: [0.48, 0.84],
        apex: [0.2, 1.7],
        back: [1, 7],
        side: 2,
        jit: 0.14,
        grav: 0.7,
        air: 1.2,
        color: GREEN,
        spin: 11,
        trail: 1,
      },
    ],
    // Loose stones: many small ones, one in four a big one. No more road hidden than by fewer that are all big
    stones: [
      {
        cell: GRAIN,
        cells: 2,
        rate: 0.75,
        life: [0.4, 0.95],
        size: [0.062, 0.051],
        pull: [0.55, 0.88],
        apex: [0.08, 1.3],
        back: [2, 9],
        side: 1.8,
        jit: 0.12,
        shut: 0.008,
        bounce: 0.3,
        color: 'grit',
        spin: 10,
        trail: 1,
      },
      {
        cell: GRAIN,
        cells: 2,
        rate: 0.25,
        life: [0.4, 0.95],
        size: [0.104, 0.086],
        pull: [0.55, 0.88],
        apex: [0.08, 1.1],
        back: [2, 9],
        side: 1.6,
        jit: 0.12,
        shut: 0.008,
        bounce: 0.3,
        color: 'grit',
        spin: 9,
        trail: 1,
      },
    ],
    // and what is as fine as flour between them
    powder: [
      wisp({
        rate: 0.15,
        life: [0.16, 0.4],
        size: [0.28, 1.1],
        pull: [0.52, 0.8],
        rise: [0.05, 0.5],
        side: 1.1,
        jit: 0.1,
        grav: 0,
        air: 1.2,
        alpha: 0.36,
      }),
    ],
    // A white line that is run over: a little puff, white and dry, and it hangs for a moment
    chalk: [
      cloud({
        rate: 0.36,
        life: [0.3, 0.62],
        size: [0.2, 0.66],
        pull: [0.4, 0.74],
        rise: [0.15, 0.8],
        side: 0.9,
        jit: 0.12,
        grav: 0.02,
        air: 1.8,
        alpha: 0.52,
        fadeIn: 0.05,
        color: LIME,
      }),
      {
        cell: GRAIN,
        cells: 2,
        rate: 1.1,
        life: [0.25, 0.6],
        size: [0.045, 0.032],
        pull: [0.55, 0.88],
        apex: [0.08, 0.9],
        back: [1, 7],
        side: 1.4,
        jit: 0.08,
        shut: 0.01,
        color: LIME,
        spin: 8,
        trail: 1,
      },
    ],
    // The floor under a roof: what others have carried in, a few dry crumbs no higher than a hub
    floor: [
      {
        cell: GRAIN,
        cells: 2,
        rate: 1.0,
        life: [0.14, 0.32],
        size: [0.04, 0.032],
        pull: [0.6, 0.88],
        apex: [0.03, 0.3],
        back: [1, 5],
        side: 1.2,
        jit: 0.1,
        shut: 0.01,
        color: EARTH,
        spin: 9,
        trail: 1,
      },
    ],
    // What a wet tyre still sheds where it is dry. It is gone before it comes to the lens: a drop that flies through there is a whole picture to paint
    shed: [
      {
        cell: DROP,
        rate: 2.4,
        life: [0.12, 0.28],
        size: [0.032, 0.024],
        pull: [0.65, 0.92],
        apex: [0.05, 0.6],
        back: [1, 5],
        side: 2.2,
        jit: 0.1,
        shut: 0.034,
        color: WATER,
        trail: 1,
      },
    ],
    // Drops that froze on the way: splinters that turn and flash, and no air that holds them
    frost: [
      {
        cell: GRAIN,
        cells: 2,
        rate: 1.3,
        life: [0.28, 0.62],
        size: [0.034, 0.028],
        pull: [0.8, 0.97],
        apex: [0.06, 1.3],
        back: [1, 7],
        side: 1.7,
        jit: 0.08,
        shut: 0.012,
        color: RIME,
        spin: 14,
        trail: 1,
      },
    ],
    // The creek: a sheet of water to either side that comes apart into drops
    splash: [
      wisp({
        rate: 0.65,
        jet: 1,
        life: [0.2, 0.46],
        size: [0.34, 1.7],
        pull: [0.84, 0.95],
        apex: [0.2, 2.0],
        back: [3, 10],
        side: 1.6,
        jit: 0.1,
        shut: 0.04,
        alpha: 0.5,
        color: FOAM,
      }),
      {
        cell: DROP,
        rate: 1.3,
        life: [0.35, 0.85],
        size: [0.05, 0.036],
        pull: [0.78, 0.95],
        apex: [0.25, 2.8],
        back: [2, 12],
        side: 2.6,
        jit: 0.14,
        shut: 0.026,
        color: WATER,
        trail: 1,
      },
      {
        cell: DROP,
        rate: 0.5,
        life: [0.3, 0.75],
        size: [0.088, 0.06],
        pull: [0.78, 0.94],
        apex: [0.25, 1.9],
        back: [2, 9],
        side: 2.4,
        jit: 0.12,
        shut: 0.012,
        color: WATER,
        trail: 1,
      },
    ],
    // Earth after the rain: it no longer flies as dust, it comes off the tyre in clods
    clods: [
      {
        cell: GRAIN,
        cells: 2,
        rate: 1.1,
        life: [0.35, 0.85],
        size: [0.085, 0.07],
        pull: [0.62, 0.9],
        apex: [0.1, 1.5],
        back: [2, 9],
        side: 1.4,
        jit: 0.1,
        shut: 0.01,
        color: CLAY,
        spin: 8,
        trail: 1,
      },
    ],
  })
  // The same blow, the same jet, on another ground: every layer of dust becomes what lies there. As many as before, or fewer
  const plain = { fade: 0, fadeIn: 0, cells: 1, spin: 0, alpha: 1, cut: [0.1, 0.35] },
    soft = (l) => l.color === 'sheet',
    ringed = (l) => l.cell === CROWN
  const over = (f) =>
    Object.fromEntries(
      ['dust', 'chips', 'boost', 'ignite', 'shock', 'burn', 'ring'].map((k) => [
        k,
        KINDS[k].map(layer).flatMap((l) => f(l, k)),
      ])
    )
  const drops = (size, k, bed) => (l) =>
    !soft(l)
      ? [bed && l.color === 'grit' ? { ...l, ...plain, cell: DROP, size, shut: 0.02, color: WATER } : l]
      : ringed(l)
        ? [{ ...l, color: WATER, alpha: l.alpha * k }]
        : [{ ...l, ...plain, cell: DROP, size, shut: 0.018, color: WATER }]
  return {
    street: { kinds: {} },
    soaked: { kinds: over(drops([0.034, 0.026], 0.4)) },
    water: { kinds: over(drops([0.07, 0.05], 0.7, true)) },
    // Nothing lies on steel. A blow strikes sparks out of it, a jet finds nothing to carry off
    steel: {
      kinds: over((l, k) =>
        !soft(l)
          ? l.color === 'grit'
            ? []
            : [l]
          : ringed(l) || k === 'boost' || k === 'ignite' || k === 'burn'
            ? []
            : [
                {
                  ...l,
                  ...plain,
                  cell: STREAK,
                  add: 1,
                  rate: l.rate * 0.55,
                  life: [0.1, 0.34],
                  size: [0.065, 0.026],
                  cut: [0.06, 0.8],
                  shut: 0.04,
                  bounce: 0.4,
                  color: HOT,
                  cool: [0.9, 0.42, 0.2],
                },
              ]
      ),
    },
    lawn: {
      kinds: over((l) =>
        !soft(l)
          ? [l.color === 'grit' ? { ...l, color: EARTH } : l]
          : ringed(l)
            ? []
            : [
                {
                  ...l,
                  ...plain,
                  cells: 2,
                  cell: GRAIN,
                  rate: l.rate * 0.6,
                  size: [0.085, 0.065],
                  spin: 9,
                  shut: 0.008,
                  color: EARTH,
                },
                {
                  ...l,
                  ...plain,
                  cell: BLADE,
                  rate: l.rate * 0.35,
                  size: [0.18, 0.15],
                  spin: 11,
                  shut: 0,
                  air: 1.2,
                  color: GREEN,
                },
              ]
      ),
    },
    dirt: { kinds: {}, inks: BROWN },
    clay: { kinds: {}, inks: RED },
    gravel: { kinds: {}, inks: STONES },
  }
}
// As the rest of the atlas: red and green say which way it faces, blue how light it is, alpha how deep inside the shape a point lies
export function blades(art, size, grid) {
  const cell = (i, f) => {
    const X = (i % grid) * size,
      Y = ((i / grid) | 0) * size
    for (let y = 1; y < size - 1; y++)
      for (let x = 1; x < size - 1; x++) {
        const q = f(((x + 0.5) / size) * 2 - 1, 1 - ((y + 0.5) / size) * 2)
        if (q)
          art.set(
            [q[0] * 127.5 + 127.5, q[1] * 127.5 + 127.5, Math.min(1, q[2]) * 255, q[3] * 255],
            ((Y + y) * size * grid + X + x) * 4
          )
      }
  }
  // A blade: long, bent, light on one side of its rib
  cell(BLADE, (x, y) => {
    const t = (y + 0.92) / 1.84,
      m = 0.3 * (t - 0.5) * (t - 0.5) * 4 - 0.15,
      w = 0.17 * Math.pow(Math.max(0, 1 - t), 0.55) * Math.min(1, t * 9),
      d = x - m
    return (
      t > 0 &&
      t < 1 &&
      w > Math.abs(d) && [d > 0 ? 0.7 : -0.5, 0.35, d > 0 ? 0.85 : 0.35, 1 - Math.abs(d) / w]
    )
  })
  // A drop: dark at its rim, a bright spot where the light goes in and a softer one where it comes out
  cell(DROP, (x, y) => {
    const d = Math.hypot(x, y) / 0.86,
      g = Math.hypot(x + 0.28, y - 0.34),
      e = Math.hypot(x - 0.22, y + 0.38)
    return d < 1 && [-x * 0.5, y * 0.5 + 0.3, Math.max(1 - d * 0.75, g < 0.24 ? 1 : 0, 1 - e * 1.6), 1 - d]
  })
  return art
}
