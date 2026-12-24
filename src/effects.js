// Pooled particles and skid ribbons. Three draw calls: ribbons, grit, glow. And one more for the flames of a boost.
//
// Dust, smoke and fire are clouds that were worked out once, with their light, and baked into a picture (puffs.js): each is lit from the side of the sun,
// has a coloured shade and grows old in four steps. Everything small, sparks, stones, drops, is a crisp shape of its own.
// These moons have no air, so nothing billows or hangs: a gout of dust flies a drag-free parabola, breaks into clumps on the way
// and is gone when it lands, and exhaust opens into a wide cone within a few metres.
// The one exception is course 4, under Europa's ice: water adds drag, so wheels
// lift silt that slows and hangs, and the jets blow bubbles.
//
// SETUP
//   const fx=new Effects(scene)
//   fx.moon=course.id           // 0 to 6, or a name; Juniper Heights looks like Callisto (3)
//   fx.gravity=course.gravity   // real m/s2. Setting moon already picks the right one
//   fx.gravityScale=5           // particles only, separate from the karts' own scale
//   fx.sun=[-.78,.62]          // x and z of the direction to the sun, unit length
//   fx.terrain=(x,z)=>course.ground(x,z)+.32   // optional: rings and landings follow slopes
//   fx.moon={dust:0x80695a,gravity:.9}         // instead of an id: any dust colour
//
// EVERY 60 Hz TICK: move the karts, then fx.step(STEP), then emit. For each kart
//   const s=Math.sin(k.a),c=Math.cos(k.a),vx=s*k.speed,vz=-c*k.speed  // true velocity if it slides
//   const near=player?1:clamp(1.2-distanceToCamera/70)*.5             // detail; skip the kart at 0
//   const put=(kind,side,up,fwd,n,level,a=k.a)=>fx.emit(kind,
//     k.x+c*side+s*fwd,k.y+up,k.z+s*side-c*fwd,vx,k.vy,vz,n*near,level,roadY,a)
//   for(const i of [-1,1]){
//     // Level 1 is light grit, 2 the tall fan. The turned heading throws each fan outward, clear of the kart.
//     if(grounded)put('dust',1.08*i,.05,-1.1,.5+k.speed/22,drifting||offRoad?2:1,k.a-.6*i)
//     if(drifting)put('drift',1.08*i,.06,-1.25,1+level,level) // level 1, 2, 3
//     if(boosting)put('boost',.6*i,.89,-2.05,2,boostAge<.13?2:1)
//     fx.skid(id*2+(i>0),k.x+c*1.08*i-s,roadY,k.z+s*1.08*i+c,k.a,grounded&&drifting)
//   }
//   if(boostStarted)put('ignite',0,.89,-2.1,34)               // once, with the first boost tick
//   if(landed){put('shock',0,.05,0,26);put('chips',0,.05,0,34)}  // scale both n by impact speed
//   if(scraping)put('sparks',1.4*wallSide,.5,-.9,3)           // each tick of contact
//   if(pickup)put('burst',0,1.2,-.9,20,1)                     // 1 gold, 2 cyan, 3 red
// For ambience near lava, every few ticks: fx.emit('ember',x,lavaY,z,0,0,0,1)
//
// EVERY FRAME, once the camera has moved: fx.draw(camera), then render the scene.
// ON RESTART: fx.clear(). ON COURSE CHANGE: also set moon, gravity and terrain.
import * as T from 'three'
import { TAU, clamp, random } from './mesh.js'
import { puffs, octagon, PUFFS, CUT } from './puffs.js'
import { treads, blades, STREET } from './tread-dust.js'
import { regolith } from './regolith.js'

const DT = 1 / 60,
  CELL = 128,
  GRID = 4
// Atlas cells
const GRAIN = 0,
  SHARD = 2,
  BUBBLE = 3,
  STREAK = 6,
  GLOW = 7,
  EMBER = 11,
  ARC = 12
// From 16 on: the clouds of puffs.js. Five round ones, two torn along their way, a ring seen from above
const CLOUD = 16,
  WISP = 21,
  CROWN = 23

// A full palette from one dust colour.
function tones(hex) {
  const c = new T.Color(),
    f = (k) => c.set(hex).multiplyScalar(k).getHex()
  return { grit: [0.5, 0.75, 1, 1.5].map(f), sheet: [1.15, 1.35, 1.6].map(f) }
}
// The colours are those of the lit side. thick: how much a cloud covers. shade: what is left of each colour on the dark side, never grey.
// Weighted palettes: repeats make a colour more common. Grit is sunlit, so it
// is lighter than the ground it came from.
const FIRE = [
    [3.2, 1.05, 0.18],
    [2.6, 0.55, 0.08],
    [3.4, 1.7, 0.4],
  ],
  ICE = [
    [0.7, 0.85, 1],
    [1, 0.95, 0.8],
  ]
const MOONS = {
  Io: {
    gravity: 1.8,
    shade: [0.34, 0.21, 0.36],
    grit: [0x9a7440, 0x6e4a36, 0xb98f45, 0xd8b866, 0x8a4a2a],
    sheet: [0xcfa866, 0xd8b678, 0xc39a5a],
    skid: 0x15120e,
    rut: 0x3a3026,
    ember: FIRE,
  },
  Europa: {
    gravity: 1.31,
    thick: 1.35,
    glare: 0.4,
    shade: [0.3, 0.56, 0.86],
    grit: [0xffffff, 0xe4f3ff, 0xb9dcf2, 0xf4fbff, 0xc08a62],
    sheet: [0xf4fbff, 0xe6f4ff, 0xffffff],
    skid: 0xe6f5ff,
    rut: 0x3b7aa6,
    ember: [
      [0.5, 0.8, 1.1],
      [0.9, 1, 1.1],
    ],
  },
  Ganymede: {
    gravity: 1.43,
    shade: [0.26, 0.27, 0.46],
    grit: [0x9c9184, 0xb8a891, 0x7d746a, 0xe6f4fa, 0xc9bca6],
    sheet: [0xd8c9b2, 0xeadfcd, 0xbfae98],
    skid: 0x161514,
    rut: 0x4c4a46,
    ember: ICE,
  },
  Callisto: {
    gravity: 1.24,
    shade: [0.27, 0.23, 0.38],
    grit: [0x7b6552, 0x5d4c43, 0x9a8068, 0xeef6fb, 0xd3e2ea],
    sheet: [0xc4a684, 0xd9c1a0, 0xa58868],
    skid: 0x131110,
    rut: 0x433c37,
    ember: ICE,
  },
  Ocean: {
    gravity: 1.31,
    water: 1,
    shade: [0.22, 0.52, 0.62],
    grit: [0x9fb4ae, 0x6f8a86, 0xc9d8cc, 0x4f6766],
    sheet: [0xa3b8ab, 0xb9c6b4, 0x86a09a],
    skid: 0x0b1c22,
    rut: 0x2c5a60,
    ember: [
      [0.15, 0.9, 0.75],
      [0.2, 0.6, 1],
    ],
  },
  Tube: {
    gravity: 1.8,
    embers: 2.5,
    shade: [0.42, 0.16, 0.14],
    grit: [0x4a3a38, 0x2f2729, 0x6d5c50, 0x8a5a40],
    sheet: [0xa07c68, 0xb8907a, 0x85604e],
    skid: 0x090608,
    rut: 0x4a2620,
    ember: FIRE,
  },
  // Ring dust is micron-size and rusty. The stand-in gravity keeps landings on screen.
  Ring: {
    gravity: 0.6,
    shade: [0.36, 0.22, 0.36],
    grit: [0xa8694c, 0xc98a66, 0x7c4b39, 0xe0b295],
    sheet: [0xd9925f, 0xeab48c, 0xb97450],
    skid: 0x16100e,
    rut: 0x4e382e,
    ember: [[1.2, 0.7, 0.45]],
  },
}
const IDS = Object.keys(MOONS)
MOONS.Juniper = STREET // Juniper Heights
MOONS.Swept = {
  arcs: 1,
  ...MOONS.Callisto,
  sheet: [0x8d7f70, 0xa99b8a, 0x6f6255],
  skid: 0x8c9ea6,
  rut: 0xe6eeef,
}
// Pieces of the road itself. On Europa they are ice
const ROCK = [
    [0.055, 0.042, 0.04],
    [0.1, 0.075, 0.065],
    [0.16, 0.115, 0.085],
    [0.075, 0.06, 0.062],
  ],
  FLOE = [
    [0.55, 0.78, 0.92],
    [0.85, 0.95, 1],
    [0.3, 0.56, 0.78],
    [0.16, 0.2, 0.24],
  ]
// Drift charge runs up the black-body scale: red-orange, white-gold, then a
// blue-white arc. These are the rims; the heart of a glowing shape is close to white.
const CHARGE = [
  [1.7, 0.3, 0.05],
  [2, 1.05, 0.14],
  [0.3, 0.85, 2.6],
]
const GROWTH = [0.72, 1, 1.35]
const PICKUP = [
  [2.2, 1.3, 0.2],
  [0.3, 1.7, 2.3],
  [2.4, 0.5, 0.2],
]

// Each kind is a list of layers. `rate` is particles per requested n; `once`
// layers spawn one per call. Units are metres and seconds.
//   pull   share of the emitter's velocity kept      back   speed out of the tail
//   apex   ballistic height reached (sets launch speed from gravity, so a fan
//          keeps its height when gravity is tuned and only its timing changes)
//   rise   upward speed   side  lateral spread   cone  spread on every axis
//   out    horizontal speed away from the centre, starting `ring` metres from it
//   jit    random spawn offset
//   shut   shutter time: streak length per unit of speed seen by the camera
//   bounce restitution, or 0 to finish on landing    flat lies on the ground
//   cut    how much of the shape is cut away from its rim, at birth and at the end. Below 0: soft, not cut. A cloud: its age, 0 to 3
//   cool   colour multiplier reached at end of life  fade fade-out exponent, 0 stays solid
//   level  lowest emit level that spawns it, `top` the highest
//   jet    launch speed varies but its angle doesn't, which draws back and apex together
//   rush   how much a fast kart draws out the tail speed
//   drag   per second, felt only where there is a medium (course 4)      air  the same, always felt: for what flies in a town with air in it
//   trail  spread along the tick's path, so fast karts leave no gaps
const layer = (o) => ({
  cell: 0,
  cells: 1,
  add: 0,
  rate: 1,
  once: 0,
  life: [0.5, 1],
  size: [0.1, 0.1],
  pull: [1, 1],
  back: [0, 0],
  apex: null,
  rise: [0, 0],
  side: 0,
  cone: 0,
  out: null,
  jit: 0,
  shut: 0,
  grav: 1,
  bounce: 0,
  flat: 0,
  alpha: 1,
  fadeIn: 0,
  fade: o.add && o.cell === GLOW ? 1 : 0,
  spin: 0,
  cool: null,
  trail: 0,
  color: null,
  level: 0,
  top: 9,
  jet: 0,
  rush: 0,
  near: 0,
  ease: 0,
  lift: 0,
  ring: 0,
  drag: 2,
  air: 0,
  cut: o.cell >= CLOUD ? [0, 3] : o.cell === GLOW ? [-1, -1] : o.add ? [0.06, 0.8] : [0.1, 0.35],
  ...o,
})
// A cloud grows, turns and thins out. A wisp is drawn long by its speed
const cloud = (o) =>
  layer({
    cell: CLOUD,
    cells: 5,
    fade: 1.15,
    fadeIn: 0.07,
    spin: 0.8,
    shut: 0.012,
    color: 'sheet',
    trail: 1,
    ...o,
  })
const wisp = (o) =>
  layer({ cell: WISP, cells: 2, fade: 0.9, fadeIn: 0.05, shut: 0.05, color: 'sheet', trail: 1, ...o })
// The same clouds, burning. They need no light: `color` is a tint on the heat
const fire = (o) =>
  layer({
    cell: CLOUD,
    cells: 5,
    add: 1,
    fadeIn: 0.03,
    spin: 1.1,
    shut: 0.012,
    color: [[1, 1, 1]],
    trail: 1,
    ...o,
  })
const crown = (o) =>
  layer({ cell: CROWN, once: 1, flat: 1, ease: 1, fade: 1.2, spin: 0.25, color: 'sheet', ...o })
// Not from the ground: what an iron meteorite leaves behind, and water. Linear
const SOOT = [
    [0.105, 0.082, 0.076],
    [0.135, 0.105, 0.095],
    [0.075, 0.06, 0.06],
  ],
  IRON = [
    [0.05, 0.045, 0.045],
    [0.09, 0.075, 0.065],
    [0.16, 0.12, 0.09],
  ],
  DROPS = [
    [0.72, 0.9, 1],
    [0.95, 1, 1],
    [0.45, 0.74, 0.95],
  ]
const KINDS = {
  // Tread carries dust part-way round, so it leaves with some forward speed.
  dust: [
    // on the road: a thin veil at the wheels
    wisp({
      top: 1,
      rate: 0.9,
      life: [0.16, 0.36],
      size: [0.3, 1.1],
      pull: [0.5, 0.8],
      apex: [0.05, 0.4],
      back: [0, 4],
      side: 2,
      jit: 0.1,
      alpha: 0.34,
    }),
    cloud({
      top: 1,
      rate: 0.42,
      life: [0.35, 0.8],
      size: [0.35, 1.7],
      pull: [0.4, 0.75],
      apex: [0.1, 0.7],
      back: [0, 4],
      side: 2.2,
      jit: 0.1,
      alpha: 0.3,
    }),
    {
      cell: GRAIN,
      cells: 2,
      top: 1,
      rate: 0.25,
      life: [0.5, 0.9],
      size: [0.06, 0.05],
      pull: [0.4, 0.82],
      apex: [0.2, 1.5],
      back: [0, 5],
      side: 3,
      jit: 0.1,
      shut: 0.01,
      color: 'grit',
      spin: 9,
      trail: 1,
    },
    // level 2, drifting or off the road: a fan, higher than the kart. Torn streaks at the wheel, behind them the cloud they open into.
    // All of it leaves at one angle (jet), so slow and fast dust lines up into a wall.
    cloud({
      level: 2,
      jet: 1,
      rate: 1.15,
      life: [0.45, 1.05],
      size: [0.5, 2.7],
      pull: [0.8, 0.89],
      apex: [0.3, 3.2],
      back: [3, 12],
      side: 0.9,
      jit: 0.1,
      alpha: 0.62,
    }),
    wisp({
      level: 2,
      jet: 1,
      rate: 1.35,
      life: [0.16, 0.42],
      size: [0.42, 1.7],
      pull: [0.83, 0.9],
      apex: [0.25, 2.6],
      back: [4, 15],
      side: 0.7,
      jit: 0.08,
      alpha: 0.85,
    }),
    {
      cell: GRAIN,
      cells: 2,
      level: 2,
      jet: 1,
      rate: 0.6,
      life: [0.6, 1.1],
      size: [0.07, 0.055],
      pull: [0.8, 0.92],
      apex: [0.4, 5.4],
      back: [4, 15],
      side: 1.3,
      jit: 0.1,
      shut: 0.01,
      color: 'grit',
      spin: 9,
      trail: 1,
    },
  ],
  chips: [
    {
      cell: SHARD,
      rate: 0.6,
      life: [0.8, 1.6],
      size: [0.24, 0.2],
      pull: [0.65, 0.98],
      apex: [0.3, 2.2],
      out: [2, 7],
      ring: 1.3,
      jit: 0.2,
      shut: 0.004,
      bounce: 0.36,
      color: 'grit',
      spin: 14,
    },
    {
      cell: GRAIN,
      cells: 2,
      rate: 0.8,
      life: [0.6, 1.3],
      size: [0.1, 0.08],
      pull: [0.6, 0.95],
      apex: [0.2, 2.4],
      out: [3, 10],
      ring: 1.3,
      jit: 0.3,
      shut: 0.006,
      bounce: 0.2,
      color: 'grit',
      spin: 9,
    },
    cloud({
      rate: 0.8,
      life: [0.4, 0.9],
      size: [0.6, 2.6],
      pull: [0.7, 0.95],
      apex: [0.1, 0.9],
      out: [3, 8],
      ring: 1.2,
      jit: 0.3,
      alpha: 0.55,
      trail: 0,
    }),
  ],
  sparks: [
    {
      cell: STREAK,
      add: 1,
      rate: 0.9,
      life: [0.16, 0.5],
      size: [0.1, 0.045],
      pull: [0.55, 0.97],
      rise: [0.5, 6],
      cone: 5.5,
      shut: 0.045,
      bounce: 0.5,
      color: [
        [3, 1.15, 0.16],
        [2.8, 0.75, 0.1],
        [3, 1.5, 0.4],
      ],
      cool: [0.8, 0.4, 0.3],
      trail: 1,
    },
    {
      cell: GLOW,
      add: 1,
      once: 1,
      life: [0.05, 0.07],
      size: [1.6, 1.1],
      alpha: 0.6,
      color: [[2.6, 1.1, 0.25]],
    },
  ],
  // The wheels of a slide. Colour, size and number tell the charge
  drift: [
    {
      cell: GLOW,
      add: 1,
      once: 1,
      flat: 1,
      life: [0.05, 0.06],
      size: [3.2, 3.2],
      alpha: 0.05,
      color: 'charge',
    },
    {
      cell: GLOW,
      add: 1,
      once: 1,
      life: [0.045, 0.06],
      size: [1.1, 0.9],
      alpha: 0.24,
      lift: 0.14,
      color: 'charge',
    },
    {
      cell: STREAK,
      add: 1,
      rate: 1,
      life: [0.16, 0.4],
      size: [0.075, 0.035],
      pull: [0.6, 0.9],
      rise: [0.8, 4.4],
      cone: 2.6,
      jit: 0.1,
      shut: 0.05,
      bounce: 0.4,
      color: 'charge',
      cool: [0.8, 0.5, 0.5],
      trail: 1,
    },
    {
      cell: ARC,
      cells: 2,
      add: 1,
      rate: 0.2,
      life: [0.05, 0.08],
      size: [1, 1.4],
      pull: [0.95, 1],
      jit: 0.3,
      lift: 0.3,
      cut: [0.1, 0.4],
      color: 'charge',
      level: 3,
      spin: 0.01,
    },
  ],
  // What belongs to a boost besides the flame itself (Flames)
  boost: [
    {
      cell: GLOW,
      add: 1,
      once: 1,
      flat: 1,
      life: [0.045, 0.06],
      size: [5, 5],
      alpha: 0.03,
      back: [14, 14],
      color: [[0.12, 0.6, 2.4]],
      near: 1.6,
    },
    {
      cell: STREAK,
      add: 1,
      rate: 0.35,
      life: [0.1, 0.24],
      size: [0.07, 0.03],
      back: [18, 34],
      rush: 1,
      cone: 7.5,
      shut: 0.035,
      color: [[0.25, 0.8, 2.6]],
      cool: [0.9, 0.4, 0.8],
      trail: 1,
    },
    // The jet scours the ground under it, as a lander's does.
    wisp({
      rate: 0.75,
      life: [0.18, 0.42],
      size: [0.35, 1.5],
      pull: [0.5, 0.8],
      apex: [0.03, 0.4],
      side: 7,
      alpha: 0.42,
      near: 1.4,
    }),
    cloud({
      rate: 0.35,
      life: [0.3, 0.7],
      size: [0.4, 1.9],
      pull: [0.45, 0.75],
      apex: [0.05, 0.5],
      side: 7,
      alpha: 0.3,
      near: 1.4,
    }),
  ],
  // One call as a boost starts, at the middle of the tail: the flash, and a ring of dust that rolls outwards over the road
  ignite: [
    {
      cell: GLOW,
      add: 1,
      once: 1,
      life: [0.05, 0.05],
      size: [2.6, 2.6],
      alpha: 0.4,
      color: [[1.1, 1.8, 2.8]],
    }, // three pictures of white
    {
      cell: GLOW,
      add: 1,
      once: 1,
      life: [0.17, 0.17],
      size: [7.5, 3],
      alpha: 0.18,
      fade: 1.6,
      color: [[0.35, 1.1, 2.8]],
    },
    {
      cell: GLOW,
      add: 1,
      once: 1,
      flat: 1,
      life: [0.24, 0.24],
      size: [11, 11],
      alpha: 0.11,
      fade: 1.4,
      color: [[0.2, 0.8, 2.4]],
    }, // the road lights up
    {
      cell: STREAK,
      add: 1,
      rate: 0.85,
      life: [0.14, 0.42],
      size: [0.12, 0.04],
      back: [12, 46],
      cone: 16,
      rise: [0, 5],
      shut: 0.03,
      bounce: 0.4,
      color: [
        [0.6, 1.4, 2.8],
        [1.8, 2.2, 2.8],
      ],
      cool: [0.4, 0.4, 1],
    },
    crown({ life: [0.5, 0.5], size: [2.2, 14], pull: [0.9, 0.9], alpha: 0.9 }),
    cloud({
      rate: 0.5,
      life: [0.35, 0.8],
      size: [0.6, 2.8],
      pull: [0.86, 0.92],
      apex: [0.1, 0.8],
      out: [9, 17],
      ring: 1.2,
      jit: 0.15,
      shut: 0.02,
      alpha: 0.55,
      near: 1.8,
      trail: 0,
    }),
    {
      cell: GRAIN,
      cells: 2,
      rate: 0.5,
      life: [0.4, 0.9],
      size: [0.08, 0.06],
      pull: [0.8, 0.9],
      apex: [0.3, 2.6],
      out: [9, 20],
      ring: 1.2,
      jit: 0.2,
      shut: 0.012,
      color: 'grit',
      near: 1.8,
      spin: 9,
    },
  ],
  // Fountain spatter. At this fraction of the scaled gravity it seems to drift.
  ember: [
    {
      cell: EMBER,
      add: 1,
      rate: 0.7,
      life: [2.4, 4.6],
      size: [0.24, 0.13],
      rise: [1.2, 5],
      cone: 1.1,
      jit: 3,
      shut: 0.01,
      grav: 0.15,
      fadeIn: 0.05,
      cut: [0.08, 0.55],
      color: 'ember',
      cool: [0.6, 0.3, 0.2],
      spin: 1.5,
    },
  ],
  // A small Jupiter breaks open: the white heart, its gas in the colours of the bands, sparks that follow the kart
  core: [
    {
      cell: GLOW,
      add: 1,
      once: 1,
      life: [0.16, 0.16],
      size: [4.6, 2],
      pull: [0.8, 0.8],
      alpha: 0.8,
      fade: 1.4,
      color: [[2.6, 1.7, 0.8]],
    },
    {
      cell: GLOW,
      add: 1,
      once: 1,
      flat: 1,
      life: [0.26, 0.26],
      size: [8, 8],
      pull: [0.8, 0.8],
      alpha: 0.3,
      fade: 1.3,
      color: [[0.5, 2, 0.7]],
    },
    cloud({
      rate: 0.34,
      life: [0.35, 0.75],
      size: [0.6, 2.3],
      pull: [0.72, 0.95],
      cone: 4.5,
      rise: [0, 2],
      jit: 0.2,
      grav: 0,
      alpha: 0.62,
      color: [
        [0.86, 0.62, 0.36],
        [0.45, 0.13, 0.035],
        [0.8, 0.42, 0.15],
      ],
    }),
    {
      cell: STREAK,
      add: 1,
      rate: 0.6,
      life: [0.2, 0.55],
      size: [0.13, 0.05],
      pull: [0.8, 1.0],
      cone: 12,
      rise: [1, 6],
      shut: 0.03,
      bounce: 0.4,
      color: [
        [2.8, 1.4, 0.4],
        [0.3, 2.4, 0.8],
        [3, 1, 0.2],
      ],
      cool: [0.6, 0.5, 0.4],
      trail: 1,
    },
  ],
  // A meteor low over the road: fire that it drags behind, the smoke that fire turns into, and drops of iron
  meteor: [
    fire({
      rate: 1.1,
      life: [0.18, 0.44],
      size: [1.3, 2.3],
      pull: [0.12, 0.5],
      rise: [0.2, 2.2],
      cone: 1.3,
      jit: 0.2,
      shut: 0.03,
      grav: -0.12,
    }),
    fire({
      cell: WISP,
      cells: 2,
      rate: 1.1,
      life: [0.12, 0.32],
      size: [0.9, 2.1],
      pull: [0.25, 0.7],
      cone: 2,
      jit: 0.3,
      shut: 0.05,
      grav: 0,
    }),
    cloud({
      rate: 0.8,
      life: [1, 2.1],
      size: [1.2, 4.2],
      pull: [0.02, 0.12],
      rise: [0.9, 2.4],
      cone: 0.8,
      jit: 0.25,
      grav: -0.04,
      alpha: 0.8,
      fadeIn: 0.16,
      color: SOOT,
    }),
    {
      cell: STREAK,
      add: 1,
      rate: 1.1,
      life: [0.2, 0.6],
      size: [0.1, 0.04],
      pull: [0.1, 0.7],
      cone: 4,
      rise: [0.5, 3.5],
      shut: 0.035,
      bounce: 0.45,
      color: [
        [3, 1.2, 0.2],
        [2.8, 0.8, 0.12],
        [3, 1.9, 0.7],
      ],
      cool: [0.7, 0.4, 0.3],
      trail: 1,
    },
  ],
  // The same, while it is close to the camera: a third shorter
  short: [],
  // It catches fire as it leaves
  muzzle: [
    {
      cell: GLOW,
      add: 1,
      once: 1,
      life: [0.14, 0.14],
      size: [7, 3],
      alpha: 0.7,
      fade: 1.3,
      color: [[2.8, 1.2, 0.3]],
    },
    fire({
      rate: 0.6,
      life: [0.14, 0.34],
      size: [0.8, 2.3],
      pull: [1, 1],
      back: [-30, -4],
      cone: 3.5,
      jit: 0.2,
      grav: 0,
    }),
    {
      cell: STREAK,
      add: 1,
      rate: 0.9,
      life: [0.08, 0.28],
      size: [0.1, 0.04],
      back: [-44, -8],
      cone: 7,
      shut: 0.03,
      color: [
        [3, 1.3, 0.3],
        [2.8, 0.8, 0.12],
      ],
      cool: [0.6, 0.4, 0.3],
    },
    cloud({
      rate: 0.35,
      life: [0.35, 0.8],
      size: [0.6, 2.4],
      pull: [0.7, 1],
      back: [-9, 2],
      cone: 3,
      alpha: 0.5,
      color: SOOT,
      trail: 0,
    }),
  ],
  // Off a rail: splinters of glowing iron, thrown out along the way it now flies
  splinter: [
    {
      cell: GLOW,
      add: 1,
      once: 1,
      life: [0.1, 0.1],
      size: [4.5, 2.5],
      alpha: 0.7,
      fade: 1.3,
      color: [[2.8, 1.2, 0.3]],
    },
    {
      cell: STREAK,
      add: 1,
      rate: 1,
      life: [0.25, 0.8],
      size: [0.13, 0.05],
      pull: [0.2, 1],
      cone: 9,
      rise: [1, 7],
      shut: 0.04,
      bounce: 0.45,
      color: [
        [3, 1.2, 0.2],
        [2.8, 0.8, 0.12],
        [3, 1.9, 0.7],
      ],
      cool: [0.7, 0.35, 0.25],
    },
    {
      cell: SHARD,
      rate: 0.3,
      life: [0.7, 1.5],
      size: [0.3, 0.24],
      pull: [0.2, 0.8],
      cone: 6,
      rise: [2, 7],
      shut: 0.004,
      bounce: 0.4,
      color: IRON,
      spin: 14,
    },
    fire({ rate: 0.22, life: [0.16, 0.36], size: [0.9, 2.4], pull: [0.1, 0.5], cone: 3, rise: [0.5, 2] }),
    cloud({
      rate: 0.16,
      life: [0.5, 1],
      size: [0.8, 2.8],
      pull: [0.05, 0.3],
      cone: 2.5,
      rise: [0.6, 2],
      grav: 0,
      alpha: 0.55,
      color: SOOT,
      trail: 0,
    }),
  ],
  // It bursts. The fireball rolls up and turns to smoke, iron flies in every direction, dust runs out over the road
  fireball: [
    {
      cell: GLOW,
      add: 1,
      once: 1,
      life: [0.09, 0.09],
      size: [9, 5],
      alpha: 0.6,
      fade: 1.3,
      color: [[2.8, 1.3, 0.4]],
    },
    {
      cell: GLOW,
      add: 1,
      once: 1,
      flat: 1,
      life: [0.3, 0.3],
      size: [11, 11],
      alpha: 0.13,
      fade: 1.4,
      color: [[2.6, 0.9, 0.15]],
    },
    fire({
      rate: 0.45,
      life: [0.1, 0.25],
      size: [1.1, 3.3],
      pull: [0.4, 0.9],
      cone: 9,
      rise: [0.5, 6],
      jit: 0.5,
      grav: -0.12,
      trail: 0,
    }),
    cloud({
      rate: 0.34,
      life: [0.4, 0.9],
      size: [0.9, 3.2],
      apex: [0.3, 1.8],
      out: [5, 11],
      ring: 1.2,
      jit: 0.4,
      shut: 0.02,
      alpha: 0.5,
      color: SOOT,
      trail: 0,
      fadeIn: 0.08,
    }), // low and to the sides: the kart must be seen again at once
    {
      cell: STREAK,
      add: 1,
      rate: 1.2,
      life: [0.3, 1],
      size: [0.14, 0.05],
      pull: [0.1, 0.8],
      cone: 17,
      rise: [1, 9],
      shut: 0.035,
      bounce: 0.45,
      color: [
        [3, 1.2, 0.2],
        [2.8, 0.8, 0.12],
        [3, 1.9, 0.7],
      ],
      cool: [0.7, 0.35, 0.25],
    },
    {
      cell: SHARD,
      rate: 0.35,
      life: [0.9, 1.8],
      size: [0.42, 0.34],
      pull: [0.1, 0.6],
      cone: 9,
      rise: [2, 9],
      shut: 0.004,
      bounce: 0.38,
      color: IRON,
      spin: 13,
    },
    crown({ life: [0.8, 0.8], size: [3, 15], alpha: 0.9 }),
    cloud({
      rate: 0.45,
      life: [0.5, 1.1],
      size: [0.8, 3.4],
      apex: [0.2, 1.6],
      out: [9, 16],
      ring: 1.4,
      jit: 0.2,
      shut: 0.02,
      alpha: 0.6,
      trail: 0,
    }),
  ],
  // What a geyser throws, tick by tick. Io: lava in clots, black crust, drops of sulphur
  lava: [
    {
      cell: EMBER,
      add: 1,
      rate: 0.62,
      life: [0.8, 1.5],
      size: [0.46, 0.3],
      apex: [4, 12],
      out: [0.4, 3.4],
      ring: 0.35,
      jit: 0.2,
      shut: 0.03,
      bounce: 0.18,
      color: [
        [1.5, 0.2, 0.012],
        [1.2, 0.1, 0.006],
        [1.9, 0.42, 0.03],
      ],
      cool: [0.35, 0.12, 0.1],
      spin: 7,
      cut: [0.05, 0.45],
    },
    {
      cell: STREAK,
      add: 1,
      rate: 1,
      life: [0.4, 1],
      size: [0.15, 0.06],
      apex: [3, 12],
      out: [0.4, 4.6],
      ring: 0.4,
      jit: 0.3,
      shut: 0.04,
      bounce: 0.3,
      color: [
        [3, 1, 0.12],
        [3, 1.5, 0.35],
      ],
      cool: [0.6, 0.25, 0.2],
    },
    {
      cell: SHARD,
      rate: 0.3,
      life: [0.8, 1.5],
      size: [0.34, 0.28],
      apex: [2, 9],
      out: [0.8, 3.8],
      ring: 0.5,
      jit: 0.3,
      shut: 0.004,
      bounce: 0.3,
      color: IRON,
      spin: 11,
    },
    fire({
      rate: 0.22,
      life: [0.25, 0.5],
      size: [1, 2],
      apex: [0.8, 3],
      out: [0.2, 1.8],
      ring: 0.4,
      jit: 0.3,
      color: [[0.9, 0.62, 0.6]],
    }),
  ],
  // Europa: water that comes apart into drops, blades of ice, and a mist that hangs over the road
  water: [
    {
      cell: GRAIN,
      cells: 2,
      rate: 2.1,
      life: [0.9, 1.6],
      size: [0.12, 0.1],
      apex: [5, 13],
      out: [0.3, 4.2],
      ring: 0.35,
      jit: 0.25,
      shut: 0.012,
      bounce: 0.12,
      color: DROPS,
    },
    {
      cell: SHARD,
      rate: 0.42,
      life: [0.9, 1.7],
      size: [0.36, 0.3],
      apex: [3, 11],
      out: [0.6, 4.2],
      ring: 0.45,
      jit: 0.3,
      shut: 0.004,
      bounce: 0.34,
      color: DROPS,
      spin: 10,
    },
    cloud({
      rate: 0.08,
      life: [0.5, 1],
      size: [0.6, 2.2],
      apex: [0.2, 0.9],
      out: [1.6, 4],
      ring: 0.9,
      jit: 0.3,
      alpha: 0.3,
      trail: 0,
    }),
    {
      cell: GRAIN,
      cells: 2,
      add: 1,
      rate: 1.5,
      life: [1.2, 2.4],
      size: [0.05, 0.03],
      apex: [8, 14],
      out: [0.8, 4.6],
      ring: 0.3,
      jit: 0.3,
      shut: 0.004,
      grav: 0.45,
      color: [
        [1.9, 2.1, 2.3],
        [1.2, 1.7, 2.2],
      ],
      spin: 9,
    },
  ], // what freezes on the way glitters
  // Callisto and the rings: dark grit and flakes of frost, all of it on flat, exact arcs, because no air holds anything up
  frost: [
    {
      cell: GRAIN,
      cells: 2,
      rate: 2.2,
      life: [0.8, 1.6],
      size: [0.13, 0.11],
      apex: [3, 9],
      out: [0.4, 4.8],
      ring: 0.4,
      jit: 0.3,
      shut: 0.012,
      bounce: 0.15,
      color: 'grit',
      spin: 9,
    },
    {
      cell: GRAIN,
      cells: 2,
      add: 1,
      rate: 1.0,
      life: [1, 2],
      size: [0.055, 0.035],
      apex: [5, 11],
      out: [0.6, 5],
      ring: 0.4,
      jit: 0.3,
      shut: 0.003,
      color: [
        [1.1, 1.3, 1.5],
        [0.8, 1.0, 1.25],
      ],
      spin: 9,
    },
    {
      cell: SHARD,
      rate: 0.4,
      life: [0.9, 1.7],
      size: [0.36, 0.3],
      apex: [2, 8],
      out: [0.8, 4.6],
      ring: 0.5,
      jit: 0.3,
      shut: 0.004,
      bounce: 0.3,
      color: 'rock',
      spin: 10,
    },
  ],
  // Under the ice: bubbles, and embers out of the mouth
  smoker: [
    {
      cell: BUBBLE,
      add: 1,
      rate: 1.3,
      life: [0.8, 1.7],
      size: [0.1, 0.2],
      rise: [4, 10],
      side: 1.4,
      ring: 0.4,
      out: [0.2, 1.4],
      jit: 0.5,
      grav: -0.25,
      color: [
        [0.35, 0.55, 0.55],
        [0.5, 0.75, 0.7],
      ],
    },
    {
      cell: EMBER,
      add: 1,
      rate: 0.35,
      life: [0.5, 1],
      size: [0.3, 0.14],
      rise: [5, 11],
      out: [0.2, 1.6],
      ring: 0.3,
      jit: 0.2,
      grav: 0.3,
      color: [
        [1.5, 0.24, 0.02],
        [1.9, 0.5, 0.05],
      ],
      cool: [0.3, 0.1, 0.1],
      spin: 6,
      cut: [0.05, 0.5],
    },
    {
      cell: SHARD,
      rate: 0.25,
      life: [0.9, 1.7],
      size: [0.34, 0.28],
      rise: [3, 8],
      out: [0.8, 3],
      ring: 0.5,
      jit: 0.3,
      bounce: 0.1,
      color: IRON,
      spin: 6,
    },
  ],
  // Juniper Heights: leaves and paper, and the grit of the street
  air: [
    {
      cell: SHARD,
      rate: 0.55,
      life: [0.9, 1.9],
      size: [0.24, 0.2],
      apex: [4, 12],
      out: [0.8, 5.5],
      ring: 0.4,
      jit: 0.4,
      shut: 0.003,
      grav: 0.55,
      color: [
        [0.2, 0.34, 0.07],
        [0.42, 0.46, 0.1],
        [0.55, 0.3, 0.07],
        [0.8, 0.78, 0.7],
      ],
      spin: 15,
    },
    {
      cell: GRAIN,
      cells: 2,
      rate: 1.1,
      life: [0.7, 1.4],
      size: [0.1, 0.08],
      apex: [3, 10],
      out: [0.6, 4.5],
      ring: 0.4,
      jit: 0.3,
      shut: 0.012,
      bounce: 0.2,
      color: 'grit',
      spin: 9,
    },
    cloud({
      rate: 0.16,
      life: [0.4, 0.8],
      size: [0.8, 2.8],
      apex: [0.3, 1.4],
      out: [3, 7],
      ring: 0.8,
      jit: 0.3,
      alpha: 0.35,
      trail: 0,
    }),
  ],
  // The moment it blows: pieces of the road go up, and a ring of dust runs outwards
  slabs: [
    {
      cell: SHARD,
      rate: 0.9,
      life: [0.9, 1.8],
      size: [0.62, 0.55],
      apex: [1.2, 7],
      out: [1.5, 7],
      ring: 0.9,
      jit: 0.3,
      shut: 0.003,
      bounce: 0.3,
      color: 'rock',
      spin: 8,
    },
  ],
  ring: [
    crown({ life: [0.7, 0.7], size: [2.4, 16], alpha: 1 }),
    cloud({
      rate: 0.9,
      life: [0.45, 1],
      size: [0.7, 3.2],
      apex: [0.2, 1.6],
      out: [11, 18],
      ring: 1.4,
      jit: 0.2,
      shut: 0.02,
      alpha: 0.7,
      trail: 0,
    }),
  ],
  // A short arc. Its colour runs with the level like the drift's
  arc: [
    {
      cell: ARC,
      cells: 2,
      add: 1,
      rate: 1,
      life: [0.05, 0.1],
      size: [0.8, 1.25],
      jit: 0.15,
      lift: 0.25,
      cut: [0.1, 0.5],
      alpha: 0.55,
      color: 'charge',
      spin: 0.01,
    },
    {
      cell: GLOW,
      add: 1,
      once: 1,
      flat: 1,
      life: [0.05, 0.08],
      size: [2.6, 2.6],
      alpha: 0.12,
      color: 'charge',
    },
  ],
  // Solar flare: matter of a star that is torn along behind it. The jets, the loop and the light on the road are drawn in kitfx.js. Level 2 is the first moment
  burn: [
    {
      cell: GLOW,
      add: 1,
      once: 1,
      life: [0.045, 0.06],
      size: [1.3, 1.0],
      alpha: 0.22,
      color: [[2.8, 1.9, 0.8]],
    },
    {
      cell: STREAK,
      add: 1,
      rate: 0.3,
      life: [0.12, 0.42],
      size: [0.085, 0.035],
      back: [14, 40],
      rush: 1,
      cone: 8,
      rise: [0, 4],
      shut: 0.022,
      bounce: 0.4,
      color: [
        [3, 2.2, 1.1],
        [2.8, 1.0, 0.16],
      ],
      cool: [1.6, 0.42, 0.05],
      trail: 1,
    },
    wisp({
      rate: 0.35,
      life: [0.2, 0.5],
      size: [0.4, 2],
      pull: [0.5, 0.85],
      apex: [0.05, 0.9],
      side: 10,
      alpha: 0.4,
      near: 1.6,
    }),
  ],
  burst: [
    {
      cell: GLOW,
      add: 1,
      once: 1,
      life: [0.15, 0.15],
      size: [2.8, 1.5],
      alpha: 0.75,
      fade: 1.5,
      color: 'pickup',
    },
    {
      cell: GLOW,
      add: 1,
      once: 1,
      flat: 1,
      life: [0.2, 0.2],
      size: [5, 5],
      alpha: 0.2,
      fade: 1.4,
      color: 'pickup',
    },
    {
      cell: STREAK,
      add: 1,
      rate: 0.7,
      life: [0.2, 0.5],
      size: [0.11, 0.04],
      cone: 12,
      rise: [0, 3],
      shut: 0.03,
      color: 'pickup',
      cool: [0.8, 0.6, 0.5],
    },
  ],
  // No air means no blast wave: this ring is the dust a landing throws outward, with stones arcing off its edge.
  shock: [
    crown({ life: [0.72, 0.72], size: [3, 12], pull: [0.87, 0.87] }),
    cloud({
      rate: 1.1,
      life: [0.4, 0.85],
      size: [0.6, 2.5],
      pull: [0.84, 0.88],
      apex: [0.15, 1.2],
      out: [6, 12],
      ring: 1.5,
      jit: 0.15,
      shut: 0.02,
      alpha: 0.62,
      trail: 0,
    }),
    {
      cell: GRAIN,
      cells: 2,
      rate: 1,
      life: [0.6, 1.2],
      size: [0.09, 0.07],
      pull: [0.84, 0.88],
      apex: [0.2, 2.4],
      out: [7, 15],
      ring: 1.5,
      jit: 0.2,
      shut: 0.01,
      color: 'grit',
      spin: 9,
    },
  ],
}
// On ice a landing throws up less, and flatter: a thin sheet of powder, and splinters that glitter
const GROUNDS = treads({ KINDS, layer, cloud, wisp, CROWN, STREAK, GRAIN })
const FROZEN = {
  ...KINDS,
  shock: [
    crown({ life: [0.55, 0.55], size: [3, 10.5], pull: [0.87, 0.87], alpha: 0.5 }),
    wisp({
      rate: 0.8,
      life: [0.22, 0.5],
      size: [0.35, 1.6],
      pull: [0.84, 0.88],
      apex: [0.04, 0.45],
      out: [8, 15],
      ring: 1.5,
      jit: 0.12,
      shut: 0.04,
      alpha: 0.55,
      trail: 0,
    }),
    {
      cell: SHARD,
      rate: 0.55,
      life: [0.6, 1.2],
      size: [0.22, 0.17],
      pull: [0.84, 0.9],
      apex: [0.25, 1.9],
      out: [6, 13],
      ring: 1.5,
      jit: 0.2,
      shut: 0.006,
      bounce: 0.35,
      color: DROPS,
      spin: 13,
    },
    {
      cell: GRAIN,
      cells: 2,
      rate: 1.1,
      life: [0.5, 1.1],
      size: [0.075, 0.06],
      pull: [0.84, 0.88],
      apex: [0.2, 2],
      out: [7, 15],
      ring: 1.5,
      jit: 0.2,
      shut: 0.012,
      color: DROPS,
      spin: 9,
    },
  ],
}
KINDS.short = FROZEN.short = KINDS.meteor.map((l) => ({ ...l, life: l.life.map((x) => x * 0.62) }))
// Under water everything is slowed and carried.
const FOAM = [
  [0.75, 0.93, 1],
  [0.5, 0.76, 0.86],
  [0.9, 1, 1],
]
const bubbles = (o) => ({
  cell: BUBBLE,
  life: [0.25, 0.9],
  size: [0.04, 0.1],
  cone: 3,
  grav: -0.5,
  drag: 5,
  cut: [0.1, 0.1],
  color: FOAM,
  trail: 1,
  ...o,
})
const WET = {
  ...KINDS,
  dust: [
    cloud({
      rate: 0.55,
      life: [0.8, 1.6],
      size: [0.9, 3.6],
      pull: [0.5, 0.8],
      apex: null,
      rise: [0.3, 1.6],
      cone: 1.6,
      jit: 0.25,
      shut: 0.02,
      grav: 0.03,
      drag: 1.6,
      alpha: 0.34,
      fadeIn: 0.18,
    }),
    {
      cell: GRAIN,
      cells: 2,
      rate: 0.3,
      life: [0.6, 1.3],
      size: [0.08, 0.06],
      pull: [0.4, 0.75],
      rise: [0.3, 2],
      cone: 1.4,
      jit: 0.2,
      shut: 0.006,
      grav: 0.1,
      drag: 2,
      color: 'grit',
      trail: 1,
    },
  ],
  chips: [
    { ...KINDS.chips[0], drag: 1.2, grav: 0.5 },
    { ...KINDS.chips[2], life: [0.7, 1.4], size: [0.6, 3], out: [2, 7], grav: 0.03 },
    bubbles({ rate: 0.6, out: [1, 5], rise: [1, 3] }),
  ],
  sparks: [
    { ...KINDS.sparks[0], life: [0.05, 0.14], drag: 9 },
    KINDS.sparks[1],
    bubbles({ rate: 0.4, pull: [0.6, 0.9] }),
  ],
  drift: [
    ...KINDS.drift.slice(0, 2),
    { ...KINDS.drift[2], life: [0.08, 0.18], drag: 6 },
    KINDS.drift[3],
    bubbles({ rate: 0.5, pull: [0.6, 0.9], rise: [0.5, 2] }),
  ],
  boost: [
    { ...KINDS.boost[0], alpha: 0.05 },
    cloud({
      rate: 0.6,
      life: [0.2, 0.5],
      size: [0.35, 1.6],
      back: [12, 22],
      cone: 2.2,
      shut: 0.02,
      grav: -0.1,
      drag: 3,
      alpha: 0.45,
      color: FOAM,
    }),
    bubbles({ rate: 1.8, back: [10, 26], cone: 4.5, drag: 3 }),
  ],
  ignite: [...KINDS.ignite.slice(0, 2), bubbles({ rate: 1.6, back: [4, 20], cone: 12 })],
  shock: [
    { ...KINDS.shock[0], life: [0.9, 0.9], size: [1.5, 7], alpha: 0.7 },
    {
      ...KINDS.shock[1],
      rate: 0.8,
      life: [0.7, 1.4],
      size: [0.6, 2.8],
      apex: null,
      rise: [0.2, 1.6],
      grav: 0.03,
      alpha: 0.5,
    },
    bubbles({ rate: 0.6, out: [3, 8], rise: [0.5, 2] }),
  ],
}
const LAYERS = []
const compile = (set) =>
  Object.fromEntries(
    Object.entries(set).map(([k, list]) => [
      k,
      list.map((o) => {
        const l = layer(o)
        l.id = LAYERS.push(l) - 1
        return l
      }),
    ])
  )
const DRY = compile(KINDS),
  ICY = compile(FROZEN),
  WATER = compile(WET)
for (const k in GROUNDS) GROUNDS[k].kinds = compile(GROUNDS[k].kinds)
const BARREN = { ...DRY, ...compile(regolith({ wisp, GRAIN })) } // no air: arcs instead of clouds

// Emission draws a fixed number of values per particle, and at that stride a plain
// LCG may show up as lumps in the fans. The typed array keeps the state unboxed.
const state = new Uint32Array([19])
function rnd() {
  let t = (state[0] += 0x6d2b79f5)
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const pick = (b) => b[0] + (b[1] - b[0]) * rnd()

// Stones, sparks, arcs and the soft light, worked out once, point by point (dust and smoke are in puffs.js). A stone: which way the facet faces
// (red right, green up), how light it is (blue). What is hot: blue is how hot. Alpha is how deep inside the shape a point lies: the shader cuts the
// shape out of it, so that a stone or a spark has a clean edge at any size.
let art // painted once, every race uploads its own copy
function paintAtlas(own) {
  const W = CELL * GRID
  if (!art) {
    art = new Uint8Array(W * W * 4)
    brush(art, W)
  }
  const tex = new T.DataTexture(own ? blades(art.slice(), CELL, GRID) : art, W, W)
  tex.minFilter = T.LinearMipmapLinearFilter
  tex.magFilter = T.LinearFilter
  tex.generateMipmaps = true
  tex.anisotropy = 2
  tex.needsUpdate = true
  return tex
}
function brush(out, W) {
  const rnd = random(77) // seeded: always the same art
  let P = 0,
    Q = 0,
    L = 0 // what strokes() found last: the middle of a patch and its lightness
  const o4 = [0, 0, 0, 0],
    put = (a, b, c, d) => {
      o4[0] = a
      o4[1] = b
      o4[2] = c
      o4[3] = d
      return o4
    },
    none = () => put(0, 0, 0, 0)
  const cell = (i, fn) => {
    const X = (i % GRID) * CELL,
      Y = ((i / GRID) | 0) * CELL
    for (let y = 0; y < CELL; y++)
      for (let x = 0; x < CELL; x++) {
        const q = fn(((x + 0.5) / CELL) * 2 - 1, 1 - ((y + 0.5) / CELL) * 2),
          o = ((Y + y) * W + X + x) * 4,
          rim = x < 1 || y < 1 || x > CELL - 2 || y > CELL - 2
        out[o] = clamp(q[0] * 0.5 + 0.5) * 255
        out[o + 1] = clamp(q[1] * 0.5 + 0.5) * 255
        out[o + 2] = clamp(q[2]) * 255
        out[o + 3] = rim ? 0 : clamp(q[3]) * 255
      }
  }
  // Strokes meet in a soft step two points wide, which the shader draws as a clean line however near it comes
  const soften = (i) => {
    for (let n = 0; n < 2; n++) {
      const X = (i % GRID) * CELL,
        Y = ((i / GRID) | 0) * CELL,
        was = out.slice(Y * W * 4, (Y + CELL) * W * 4)
      for (let y = 1; y < CELL - 1; y++)
        for (let x = 1; x < CELL - 1; x++)
          for (let c = 0; c < 3; c++) {
            const o = (y * W + X + x) * 4 + c,
              w = W * 4
            out[Y * w + o] =
              (was[o] * 2 +
                was[o - 4] +
                was[o + 4] +
                was[o - w] +
                was[o + w] +
                (was[o - w - 4] + was[o - w + 4] + was[o + w - 4] + was[o + w + 4]) * 0.5) /
              8
          }
    }
  }
  // Brush strokes: the plane in patches, a little longer than wide and slightly turned. at(x,y) -> the middle of the patch, and its lightness
  const strokes = (n, long = 1.7, turn = 0.5) => {
    const c = Math.cos(turn),
      s = Math.sin(turn),
      jit = Float32Array.from({ length: 3072 }, () => rnd())
    return (x, y) => {
      const u = (x * c + y * s) * n,
        v = ((y * c - x * s) * n) / long,
        i = Math.floor(u),
        j = Math.floor(v)
      let best = 9,
        U = 0,
        V = 0
      for (let a = -1; a < 2; a++)
        for (let b = -1; b < 2; b++) {
          const k = (((i + a + 32) & 31) * 32 + ((j + b + 32) & 31)) * 3,
            dx = i + a + 0.15 + 0.7 * jit[k] - u,
            dy = j + b + 0.15 + 0.7 * jit[k + 1] - v,
            d = dx * dx + dy * dy
          if (d < best) {
            best = d
            U = u + dx
            V = v + dy
            L = jit[k + 2]
          }
        }
      U /= n
      V *= long / n
      P = U * c - V * s
      Q = U * s + V * c
    }
  }
  // A heap of lumps [x,y,r,sx=1]: the highest one is seen
  // rough: how far its outline is torn
  // whole: how much the cloud is lit as one body, against each lump for itself
  const heap = (lumps, at, rough = 0.02, own = 0.6, whole = 0.62) => {
    const D = Float32Array.from(
      lumps.flatMap(([a, b, r, w = 1, l = 1]) => [
        a,
        b,
        1 / r / w,
        1 / r / l,
        Math.min(1, 0.35 + r * 1.3),
        r * 0.9 + 1.15,
      ])
    )
    return (x0, y0) => {
      const x = x0 + rough * (Math.sin(y0 * 9 + x0 * 3) + 0.7 * Math.sin(y0 * 27 - x0 * 17)),
        y = y0 + rough * (Math.sin(x0 * 10 - y0 * 4) + 0.7 * Math.sin(x0 * 31 + y0 * 13))
      let k = 1
      for (let i = 0; i < D.length; i += 6) {
        const dx = (x - D[i]) * D[i + 2],
          dy = (y - D[i + 1]) * D[i + 3],
          d = dx * dx + dy * dy
        if (d < 1) k *= 1 - (1 - Math.sqrt(d)) * D[i + 4]
      } // where lumps overlap the cloud is thicker and lasts longer
      if (k === 1) return none()
      at(x0, y0)
      const X = x0 + (P - x0) * own,
        Y = y0 + (Q - y0) * own
      let t = -9,
        nx = 0,
        ny = 0
      for (let i = 0; i < D.length; i += 6) {
        const ex = (X - D[i]) * D[i + 2],
          ey = (Y - D[i + 1]) * D[i + 3],
          e = D[i + 5] - ex * ex - ey * ey
        if (e > t) {
          t = e
          nx = ex
          ny = ey
        }
      }
      nx = nx * (1 - whole) + X * whole * 1.25
      ny = ny * (1 - whole) + Y * whole * 1.25
      const l = Math.max(1, Math.hypot(nx, ny))
      return put(nx / l, ny / l, L, 1 - k)
    }
  }
  // Broken rock or ice: flat facets, each one stroke of its own lightness, and a light line where two meet
  const rock = (k, wide, off) => {
    const pts = Array.from({ length: k }, (_, j) => {
      const a = ((j + 0.35 * rnd()) * TAU) / k,
        r = 0.7 + 0.26 * rnd()
      return [Math.cos(a) * r * wide, Math.sin(a) * r]
    })
    const c = [(rnd() - 0.5) * off, (rnd() - 0.5) * off],
      tone = pts.map(() => rnd())
    return (x, y) => {
      let h = 9,
        face = 0,
        ridge = 9
      for (let j = 0; j < k; j++) {
        const p = pts[j],
          q = pts[(j + 1) % k],
          ex = q[0] - p[0],
          ey = q[1] - p[1],
          l = Math.hypot(ex, ey)
        h = Math.min(h, ((x - p[0]) * -ey + (y - p[1]) * ex) / l)
        const s = (x - c[0]) * (p[1] - c[1]) - (y - c[1]) * (p[0] - c[0]),
          t = (x - c[0]) * (q[1] - c[1]) - (y - c[1]) * (q[0] - c[0])
        if (s <= 0 && t > 0) face = j
        ridge = Math.min(
          ridge,
          Math.abs(s) / Math.hypot(p[0] - c[0], p[1] - c[1]) +
            ((x - c[0]) * (p[0] - c[0]) + (y - c[1]) * (p[1] - c[1]) < 0 ? 9 : 0)
        )
      }
      if (h <= 0) return none()
      const p = pts[face],
        q = pts[(face + 1) % k],
        l = Math.hypot(q[0] - p[0], q[1] - p[1])
      return put(
        ((q[1] - p[1]) / l) * 0.9,
        (-(q[0] - p[0]) / l) * 0.9,
        ridge < 0.035 || h < 0.05 ? 1 : tone[face] * 0.8,
        h * 2.4 + 0.1
      )
    }
  }
  cell(GRAIN, rock(6, 0.9, 0.2))
  cell(GRAIN + 1, rock(5, 0.75, 0.3))
  cell(SHARD, rock(6, 0.8, 0.35))
  cell(SHARD + 1, rock(4, 0.55, 0.3))
  for (const i of [GRAIN, GRAIN + 1, SHARD]) soften(i)
  // ---- From here on light: blue is how hot, alpha the shape ----
  const hot = (h, t = h) => put(0, 0, t, h)
  // A spark is a dart: white-hot head, a body that keeps its width, a pointed tail
  cell(STREAK, (x, y) => {
    const t = clamp((0.95 - y) / 1.9),
      w = 0.8 * Math.pow(1 - t, 0.62) * Math.min(1, Math.sqrt(t * 5)),
      h = w > 0 ? 1 - Math.abs(x) / w : 0
    return hot(clamp(h), clamp(h * 1.5 - t * 0.75))
  })
  const round = (k) => (x, y) => {
    const r = Math.min(1, Math.hypot(x, y))
    return hot(Math.pow(1 - r, k), Math.pow(1 - r, k))
  }
  cell(GLOW, round(1.6)) // the soft one: light on the road and round a flame
  for (let i = ARC; i < ARC + 2; i++) {
    const seg = [],
      bolt = (x, y, a, len, w) => {
        while (len > 0 && w > 0.02) {
          const s = 0.1 + 0.13 * rnd(),
            b = a + (rnd() - 0.5) * 2,
            u = x + Math.cos(b) * s,
            v = y + Math.sin(b) * s
          seg.push([x, y, u, v, w])
          if (rnd() < 0.24) bolt(u, v, b + (rnd() < 0.5 ? 1 : -1), len * 0.45, w * 0.6)
          x = u
          y = v
          len -= s
          w *= 0.95
        }
      }
    bolt(0, -0.86, TAU / 4, 1.55, 0.075)
    cell(i, (x, y) => {
      let h = 0
      for (const [a, b, u, v, w] of seg) {
        const ex = u - a,
          ey = v - b,
          t = clamp(((x - a) * ex + (y - b) * ey) / (ex * ex + ey * ey))
        h = Math.max(h, 1 - Math.hypot(x - a - ex * t, y - b - ey * t) / w)
      }
      return hot(clamp(h), clamp(h * 1.4))
    })
  }
  // A clot of lava: bright, with a dark skin tearing open
  {
    const h = heap(
      [
        [0, 0.1, 0.58],
        [0.24, -0.24, 0.42],
        [-0.26, -0.2, 0.38],
        [0.05, -0.56, 0.28],
      ],
      strokes(5, 1.4, 0.6),
      0.03,
      0.7,
      0.3
    )
    cell(EMBER, (x, y) => {
      const a = h(x, y)[3]
      return hot(a, clamp(a * 1.5 - 0.25 + (L - 0.5) * 0.7))
    })
  }
  cell(BUBBLE, (x, y) => {
    const d = Math.hypot(x, y),
      g = Math.hypot(x + 0.3, y - 0.32)
    return hot(d < 0.9 ? (d > 0.68 || g < 0.2 ? 1 : 0.16) : 0, g < 0.2 ? 1 : 0.35)
  })
}

let shared
const paints = () => (shared ??= paintAtlas())
let lawn // the town's own sheet: with a blade of grass and a drop on it. The moons keep theirs
const VERT = `
attribute vec4 A,B,C,D;   // xyz size | stretch rotation | rgba | cell flat ground cut
uniform vec3 sun;
varying vec4 tint;varying vec2 uv0;varying float high;flat varying vec4 way;       // way: to the light, seen by the sprite; cut or age; cloud, or -1
#include <fog_pars_vertex>
${CUT}
void main(){
  vec2 q=cut(position,D.x>15.5?floor(D.x)-16.:-1.);float size=A.w,fade=1.;
  vec4 mvPosition=viewMatrix*vec4(A.xyz,1.);
  float depth=-mvPosition.z;
  // Never smaller than about 1.3 px at 720p. Dim instead, so grains don't twinkle.
  float px=depth*2.6/(720.*projectionMatrix[1][1]);
  if(size<px){fade=size/px;size=px;}
  vec2 r=vec2(sin(B.w),cos(B.w)),light;
  high=1.;
  if(D.y>.5){
    vec2 p=(r*q.y+vec2(r.y,-r.x)*q.x)*size;light=normalize(sun.xz);
    mvPosition=viewMatrix*vec4(A.xyz+vec3(p.x,p.x*B.x+p.y*B.y+.05,p.y),1.);
  }else{
    vec3 e=normalize(mvPosition.xyz),d=mat3(viewMatrix)*B.xyz;
    d-=e*dot(d,e);
    float l=length(d.xy);
    if(l>1e-4)r=d.xy/l;
    float thin=abs(D.x-6.)<.5?mix(.40,1.,smoothstep(5.,18.,depth)):1.;               // a spark in front of the lens is a line, not a cigar
    vec3 o=vec3(r*q.y*(size+l)+vec2(r.y,-r.x)*q.x*size*thin-d.xy*.5,0.);
    high=(A.y+dot(o,viewMatrix[1].xyz)-D.z)/size;
    mvPosition.xyz+=o;
    light=normalize((mat3(viewMatrix)*sun).xy+vec2(0.,.9));          // the light side is always on top, and leans toward the sun
  }
  way=vec4(dot(light,vec2(r.y,-r.x)),dot(light,r),D.w,D.x>10.5&&D.x<11.5?-2.:-1.);
  uv0=(vec2(mod(D.x,4.),floor(D.x/4.))+vec2(.5+q.x,.5-q.y)*.984+.008)*.25;
  if(D.x>15.5){way.w=floor(D.x)-16.;uv0=q;if(fract(D.x)>.25){uv0.x=-q.x;way.x=-way.x;}}                  // every second cloud is mirrored
  // Gone before it can cover the lens.
  fade*=smoothstep(NEAR,depth);
  #ifdef GLOW
  if(D.x>15.5)fade*=smoothstep(2.4,8.2,depth);                       // fire between the lens and the kart is nearly clear: one has to see what he is doing
  #endif
  tint=vec4(C.rgb,C.a*fade);
  gl_Position=projectionMatrix*mvPosition;
  // Depth-test from nearer the eye, so sprites aren't sliced by what they touch.
  vec4 b=projectionMatrix*vec4(mvPosition.xyz*(1.-min(.4,(D.y>.5?.6:A.w*.4)/depth)),1.);
  gl_Position.z=b.z/b.w*gl_Position.w;
  #include <fog_vertex>
}`
const FOG = `
  #ifdef USE_FOG
  #ifdef FOG_EXP2
  float fog=1.-exp(-fogDensity*fogDensity*vFogDepth*vFogDepth);
  #else
  float fog=smoothstep(fogNear,fogFar,vFogDepth);
  #endif
  #else
  float fog=0.;
  #endif`
const FRAG = `
uniform sampler2D map,puffs;uniform vec3 shade;uniform float thick,glare;
varying vec4 tint;varying vec2 uv0;varying float high;flat varying vec4 way;
#include <fog_pars_fragment>
${PUFFS}
float shape(vec4 s,float cut){float w=clamp(fwidth(s.a)*.8,.012,.5);return smoothstep(cut-w,cut+w,s.a);}
void main(){
  ${FOG}
  #ifdef GLOW
  if(way.w>-.5){                                                                                // a cloud that burns: hot where it is thick, torn from the rim inward as it burns out
    // Density lit from inside, like the dust: white-yellow where it is thick, orange where one can already look through it, and soot once it has burnt
    vec4 p=puff(puffs,way.w,way.z,uv0);float b=way.z/3.,h=p.a*(.34+1.0*p.b)*1.22-b*.80,e=smoothstep(-.02,.62,h)*tint.a*(1.-fog),soot=p.a*p.a*smoothstep(.12,.7,b)*.42*tint.a*(1.-fog)*(1.-e);
    if(e+soot<.004)discard;
    gl_FragColor=vec4(mix(mix(vec3(.86,.115,.006),vec3(1.05,.34,.030),smoothstep(.10,.45,h)),vec3(1.12,.80,.42),smoothstep(.42,1.05,h))*tint.rgb,1.);
    #include <colorspace_fragment>
    gl_FragColor=vec4(gl_FragColor.rgb*e+vec3(.115,.095,.088)*soot,e*.86+soot);return;
  }
  vec4 t=texture2D(map,uv0);bool soft=way.z<0.;
  float a=(soft?t.a*t.a:shape(t,way.z))*tint.a*(1.-fog);
  if(a<.002)discard;
  gl_FragColor=vec4((soft?tint.rgb*glare:mix(tint.rgb,(way.w<-1.5?pow(tint.rgb/max(tint.r,.01),vec3(.42)):vec3(.8))+tint.rgb*.25,t.b*t.b*t.b))*a,1.);      // the rim has the colour, the heart is nearly white
  #include <colorspace_fragment>
  gl_FragColor.a=min(1.,a)*(soft?.45:.9);                                                       // some cover, so that a spark holds over white ice too
  #else
  vec3 c;float a;
  if(way.w<-.5){
    vec4 t=texture2D(map,uv0);a=shape(t,way.z)*tint.a*clamp(high*4.+.8,0.,1.);if(a<.01)discard;
    float l=dot(t.xy*2.-1.,way.xy)+(t.b-.5)*.5;c=tint.rgb*(mix(shade,vec3(1.),smoothstep(-.4,.4,l))*(.75+.3*l));
  }else{
    vec4 t=puff(puffs,way.w,way.z,uv0);a=min(1.,t.a*tint.a*thick)*clamp(high*3.2+.55,0.,1.);if(a<.004)discard;
    c=smoke(t,way.xy,tint.rgb,shade);
  }
  #ifdef USE_FOG
  c=mix(c,fogColor,fog);
  #endif
  gl_FragColor=vec4(c,1.);
  #include <colorspace_fragment>
  gl_FragColor=vec4(gl_FragColor.rgb*a,a);
  #endif
}`
// Premultiplied output: dst*(1-a)+src covers both batches.
const blend = {
  transparent: true,
  depthWrite: false,
  fog: true,
  side: T.DoubleSide,
  blending: T.CustomBlending,
  blendSrc: T.OneFactor,
  blendDst: T.OneMinusSrcAlphaFactor,
  blendEquation: T.AddEquation,
}
const uniforms = (o) => ({ ...T.UniformsUtils.clone(T.UniformsLib.fog), ...o })

// Live particles stay packed at the front of one array: x y z | vx vy vz |
// age life size rotation | r g b | ground slopeX slopeZ | layer
const N = 17,
  OUT = 16
class Pool {
  constructor(scene, max, map, add, light) {
    this.max = max
    this.n = 0
    this.next = 0
    this.cold = true
    if ((this.sorted = !add)) {
      this.order = new Uint16Array(max)
      this.far = new Float32Array(max)
    }
    this.p = new Float32Array(max * N)
    this.out = new Float32Array(max * OUT)
    const buf = (this.buf = new T.InstancedInterleavedBuffer(this.out, OUT).setUsage(T.DynamicDrawUsage))
    const g = (this.geo = new T.InstancedBufferGeometry())
    octagon(g)
    for (const [k, s, o] of [
      ['A', 4, 0],
      ['B', 4, 4],
      ['C', 4, 8],
      ['D', 4, 12],
    ])
      g.setAttribute(k, new T.InterleavedBufferAttribute(buf, s, o))
    this.range = { start: 0, count: 0 }
    this.mat = new T.ShaderMaterial({
      ...blend,
      uniforms: uniforms({
        map: { value: map },
        puffs: { value: puffs() },
        sun: light.sun,
        shade: light.shade,
        thick: light.thick,
        glare: GLARE,
      }),
      defines: { NEAR: add ? '1.6,5.' : '2.2,5.6', ...(add && { GLOW: 1 }) },
      vertexShader: VERT,
      fragmentShader: FRAG,
    })
    this.mesh = new T.Mesh(g, this.mat)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = add ? 12 : 11
    this.mesh.visible = false
    scene.add(this.mesh)
  }
  // When full, reuse slots in turn: usually an old particle, always cheap.
  slot() {
    if (this.n < this.max) return this.n++ * N
    this.next = (this.next + 1) % this.max
    return this.next * N
  }
  step(dt, gravity, drag) {
    const p = this.p
    for (let i = 0; i < this.n; i++) {
      const o = i * N
      if ((p[o + 6] += dt) >= p[o + 7]) {
        const last = --this.n * N
        if (last !== o) p.copyWithin(o, last, last + N)
        i--
        continue
      }
      const l = LAYERS[p[o + 16]],
        g = gravity * l.grav * dt
      p[o] += p[o + 3] * dt
      p[o + 2] += p[o + 5] * dt
      p[o + 14] += (p[o + 3] * p[o + 15] + p[o + 5] * p[o + 13]) * dt // slope carries the ground along
      if (l.flat) {
        p[o + 1] = p[o + 14]
        continue
      }
      p[o + 1] += (p[o + 4] - g * 0.5) * dt
      p[o + 4] -= g
      const slow = drag ? l.drag : l.air
      if (slow) {
        const f = 1 / (1 + slow * dt)
        p[o + 3] *= f
        p[o + 4] *= f
        p[o + 5] *= f
      }
      if (p[o + 1] < p[o + 14] && p[o + 4] < 0) {
        p[o + 1] = p[o + 14]
        if (l.bounce && p[o + 4] < -0.6) {
          p[o + 4] *= -l.bounce
          p[o + 3] *= 0.72
          p[o + 5] *= 0.72
        } else {
          // landed: lie still for a moment and go
          p[o + 3] = p[o + 4] = p[o + 5] = 0
          p[o + 7] = Math.min(p[o + 7], p[o + 6] + 0.09)
        }
      }
    }
  }
  draw(e, cx, cy, cz, lag) {
    const p = this.p,
      q = this.out
    let k = 0
    if (this.sorted) this.sort(e)
    for (let i = 0; i < this.n; i++) {
      const o = (this.sorted ? this.order[i] : i) * N
      const l = LAYERS[p[o + 16]]
      const x = p[o] - p[o + 3] * lag,
        y = p[o + 1] - p[o + 4] * lag,
        z = p[o + 2] - p[o + 5] * lag
      // Column 2 of a camera matrix points backwards.
      if ((x - e[12]) * e[8] + (y - e[13]) * e[9] + (z - e[14]) * e[10] > -1.6) continue
      const t = p[o + 6] / p[o + 7],
        u = l.ease ? 1 - (1 - t) * (1 - t) * (1 - t) : t
      const s = l.size
      q[k] = x
      q[k + 1] = y
      q[k + 2] = z
      q[k + 3] = p[o + 8] * (s[0] + (s[1] - s[0]) * u)
      if (l.flat) {
        q[k + 4] = p[o + 15]
        q[k + 5] = p[o + 13]
        q[k + 6] = 0
      } else {
        // Streaks follow motion across the lens, not motion over the ground.
        q[k + 4] = (p[o + 3] - cx) * l.shut
        q[k + 5] = (p[o + 4] - cy) * l.shut
        q[k + 6] = (p[o + 5] - cz) * l.shut
      }
      const odd = ((p[o + 9] * 7) | 0) & 1
      q[k + 7] = p[o + 9] + (odd ? -l.spin : l.spin) * p[o + 6]
      const c = l.cool
      q[k + 8] = p[o + 10] * (c ? 1 + (c[0] - 1) * t : 1)
      q[k + 9] = p[o + 11] * (c ? 1 + (c[1] - 1) * t : 1)
      q[k + 10] = p[o + 12] * (c ? 1 + (c[2] - 1) * t : 1)
      q[k + 11] = l.alpha * (l.fade ? Math.pow(1 - t, l.fade) : 1) * (t < l.fadeIn ? t / l.fadeIn : 1)
      q[k + 12] = l.cell + (((p[o + 9] * 9) | 0) % l.cells) + (odd && l.cell >= CLOUD ? 0.5 : 0)
      q[k + 13] = l.flat
      q[k + 14] = p[o + 14]
      q[k + 15] = l.cut[0] + (l.cut[1] - l.cut[0]) * (l.cell >= CLOUD ? t : t * t)
      k += OUT
    }
    this.geo.instanceCount = k / OUT
    // Submit an empty batch on the grid. This prepares the particle
    // programs and atlas before the first boost without emitting anything.
    this.mesh.visible = k > 0 || this.cold
    this.cold = false
    if (k > 0) {
      this.range.start = 0
      this.range.count = k
      this.buf.updateRanges[0] = this.range
      this.buf.needsUpdate = true
    }
  }
  sort(e) {
    const { p, far, order } = this,
      x = e[8],
      y = e[9],
      z = e[10]
    for (let i = 0, o = 0; i < this.n; i++, o += N) {
      order[i] = i
      far[i] = p[o] * x + p[o + 1] * y + p[o + 2] * z
    }
    order.subarray(0, this.n).sort((a, b) => far[a] - far[b])
  }
  dispose() {
    this.mesh.removeFromParent()
    this.geo.dispose()
    this.mat.dispose()
  }
}

// ---- The flame of a boost: one per bell, and it belongs to the bell ----
// It is not made of particles. The race says every tick which bells burn (Effects.flame); a flame that is no longer named dies in a tenth of a second.
// Each is one strip from inside the bell backwards that always faces the camera. The gas leaves the bell under too much pressure: it swells, falls in on
// itself and swells again, which gives the chain of bright diamonds; its edge is deep blue and tears into tongues toward the end.
// HEAT: middle x, y of the hot air behind the player on the picture, its size there and its strength, for the last pass of the picture (post.js)
// PRESS: the ring of pressed air that runs outwards when the player's bells light. Middle x, y on the picture, how wide it is there (1: the height of the picture), how strong
const GLARE = { value: 1 }
export const HEAT = { value: new T.Vector4(0, 0, 1, 0) },
  BEAT = { value: 0 },
  PRESS = { value: new T.Vector4(0, 0, 1, 0) }
const RING = 0.42,
  still = globalThis.matchMedia?.('(prefers-reduced-motion:reduce)') // s the ring lives
const FLAMES = 24,
  F = 12
let grainMap
// Soft noise that repeats every 128 points: r as it is, g drawn out four times along y
function noise() {
  if (grainMap) return grainMap
  const n = 128,
    m = n - 1,
    o = new Uint8Array(n * n * 2),
    r = random(515),
    lat = Float32Array.from({ length: 4096 }, () => r()),
    s = (t) => t * t * (3 - 2 * t)
  const layer = (x, y, cx, cy, k) => {
    const u = (x * cx) / n,
      v = (y * cy) / n,
      i = u | 0,
      j = v | 0,
      a = s(u - i),
      b = s(v - j),
      at = (i, j) => lat[((i % cx) + (j % cy) * cx + k * 613) & 4095]
    return (
      (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b
    )
  }
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      let a = 0,
        b = 0
      for (let k = 0, w = 0.5, c = 4; k < 4; k++, w *= 0.55, c *= 2) {
        a += w * layer(x, y, c, c, k)
        b += w * layer(x, y, c * 2, Math.max(1, c / 2), k + 4)
      }
      o[(y * n + x) * 2] = 255 * clamp((a / 1.01 - 0.5) * 1.7 + 0.5)
      o[(y * n + x) * 2 + 1] = 255 * clamp((b / 1.01 - 0.5) * 1.7 + 0.5)
    }
  grainMap = new T.DataTexture(o, n, n, T.RGFormat)
  grainMap.wrapS = grainMap.wrapT = T.RepeatWrapping
  grainMap.minFilter = T.LinearMipmapLinearFilter
  grainMap.magFilter = T.LinearFilter
  grainMap.unpackAlignment = 1
  grainMap.generateMipmaps = true
  grainMap.needsUpdate = true
  return grainMap
}
export { noise }
class Flames {
  constructor(scene) {
    this.list = new Map()
    this.press = { x: 0, y: 0, z: 0, vx: 0, vz: 0, age: 9, power: 0 }
    this.out = new Float32Array(FLAMES * F)
    this.time = 0
    this.cold = true
    const buf = (this.buf = new T.InstancedInterleavedBuffer(this.out, F).setUsage(T.DynamicDrawUsage)),
      g = (this.geo = new T.InstancedBufferGeometry())
    g.setAttribute(
      'position',
      new T.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, -1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0]), 3)
    )
    g.setIndex([0, 1, 3, 0, 3, 2, 2, 3, 5, 2, 5, 4])
    for (const [k, o] of [
      ['A', 0],
      ['B', 4],
      ['C', 8],
    ])
      g.setAttribute(k, new T.InterleavedBufferAttribute(buf, 4, o))
    this.mat = new T.ShaderMaterial({
      ...blend,
      uniforms: uniforms({ noise: { value: noise() }, time: { value: 0 }, glare: GLARE }),
      vertexShader: `
      attribute vec4 A,B,C;                                          // xyz of the bell, its radius | the way to the tip, how much of it burns | age, seed, first moment
      varying vec4 at;varying vec4 say;
      #include <fog_pars_vertex>
      void main(){
        float v=max(position.y,0.),cap=min(position.y,0.)*1.3,L=length(B.xyz);vec3 a=(viewMatrix*vec4(A.xyz,1.)).xyz,d=mat3(viewMatrix)*B.xyz,p=a+d*v,s=cross(normalize(d),p);
        float l=length(s);s=l>1e-4?s/l:vec3(1.,0.,0.);
        // Seen from straight behind the strip has no length: it is then at least as long on the picture as it is wide
        float wide=A.w*1.9;vec3 up=cross(s,normalize(p));float seen=abs(dot(d,up));p+=up*sign(dot(d,up)+1e-5)*(max(0.,wide*1.1-seen)*v+cap*A.w);     // cap: half a disc over the mouth of the bell
        at=vec4(position.x*1.9,v,L/A.w,cap);say=vec4(B.w,C.xyz);
        vec4 mvPosition=vec4(p+s*position.x*wide,1.);gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
      fragmentShader: `
      uniform sampler2D noise;uniform float time,glare;varying vec4 at;varying vec4 say;
      #include <fog_pars_fragment>
      void main(){
        ${FOG}
        float v=at.y,z=v*at.z,on=say.x,seed=say.z,first=say.w;
        float n=texture2D(noise,vec2(at.x*.11+seed,z*.060-time*4.6)).g,m=texture2D(noise,vec2(at.x*.23-seed,z*.13-time*7.3)).r;
        float x=length(vec2(at.x+(n-.5)*v*1.1,at.w)),end=v+(m-.5)*.30,far=smoothstep(.0,.06,v);         // the tail sways and tears
        float R=(.86+.30*smoothstep(0.,.12,v))*mix(1.,.24,smoothstep(.08,1.,v)),e=x/R;            // a long cone
        float body=exp(-e*e*3.4)*(1.-smoothstep(.45,1.,end))*(.40+.85*n);                        // the sheath
        float rim=exp(-(e-.90)*(e-.90)*270.)*(1.-smoothstep(.30,.9,end))*far;                    // its thin edge, deep blue
        float cell=z/3.-.20,q=abs(fract(cell)-.5)*2.,fall=exp(-max(0.,cell)*.42)*(1.-smoothstep(.45,.8,v));         // from one diamond to the next: q is 1 where the gas falls in, 0 where it is widest
        float lens=R*(.06+.46*(1.-q)),w=.08+v*.12,core=(1.-smoothstep(lens-w,lens+w,x))*(1.-smoothstep(.45,.88,end))*far; // pointed at both ends
        float knot=exp(-(1.-q)*(1.-q)*13.-x*x*24.)*fall*step(.0,cell);                           // the bright point between two of them
        float throat=exp(-z*z*1.1-x*x*2.6)*(1.-smoothstep(.82,1.05,x));
        vec3 c=vec3(.018,.30,1.45)*body+vec3(.035,.20,1.30)*rim*(.15+.85*n)*.60+vec3(.34,.95,2.2)*core*(.35+.75*fall)*(.7+.6*n)+vec3(2.5,2.9,3.2)*knot*1.5+vec3(1.0,1.8,2.7)*throat;
        c=mix(c,c.gbr*vec3(.9,.8,1.)+vec3(1.1,.5,.2)*body,first*.04);
        c*=on*(1.-fog);if(c.b<.004)discard;
        c=mix(c,1.-exp(-c*1.25),.75);
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
        gl_FragColor.a=min(mix(.97,.80,glare),dot(c,vec3(.20,.22,.46))*mix(1.7,1.,glare));                                       // it hides the red of the road, or its blue would turn violet
      }`,
    })
    this.mesh = new T.Mesh(g, this.mat)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 13
    this.mesh.visible = false
    scene.add(this.mesh)
  }
  // key: any number, the same for one bell. dir: where the flame goes, length 1
  burn(key, x, y, z, vx, vz, dx, dy, dz, r, first, power) {
    let f = this.list.get(key)
    if (!f) this.list.set(key, (f = { on: 0, age: 0, seed: (key * 0.618) % 1 }))
    if (f.on < 0.03) {
      f.age = 0
      f.on = 0.6 * power
    } // it is there at once
    f.x = x
    f.y = y
    f.z = z
    f.vx = vx
    f.vz = vz
    f.dx = dx
    f.dy = dy
    f.dz = dz
    f.r = r
    f.first = first
    f.power = power
    f.named = true
  }
  // The player's bells light, or light again while they burn
  hit(x, y, z, vx, vz, power) {
    this.press = { x, y, z, vx, vz, age: 0, power }
    for (const [key, f] of this.list) if (key < 8) f.age = 0
  }
  step(dt) {
    this.time += dt
    const p = this.press
    p.age += dt
    p.x += p.vx * dt * 0.93
    p.z += p.vz * dt * 0.93
    for (const f of this.list.values()) {
      f.age += dt
      f.on = f.named ? f.on + clamp(f.power - f.on, -dt * 9, dt * 16) : Math.max(0, f.on - dt * 9)
      if (f.named) f.named = false
      else {
        f.x += f.vx * dt
        f.z += f.vz * dt
      }
    }
  }
  draw(cam, lag) {
    let k = 0
    const q = this.out,
      t = this.time,
      p = this.press
    HEAT.value.w = PRESS.value.w = 0
    if (p.age < RING && !still?.matches) {
      hot.set(p.x - p.vx * lag, p.y, p.z - p.vz * lag).applyMatrix4(cam.matrixWorldInverse)
      const d = -hot.z,
        u = p.age / RING,
        wide = 0.9 + 6.4 * (1 - (1 - u) ** 1.7),
        out = Math.min(1, Math.max(0, (wide - 1.7) / 1.9)) // seen only once it has left the kart: before that it would be a soap bubble round it
      if (d > 1) {
        hot.applyMatrix4(cam.projectionMatrix)
        PRESS.value.set(
          hot.x * 0.5 + 0.5,
          hot.y * 0.5 + 0.5,
          ((wide * cam.projectionMatrix.elements[5]) / d) * 0.5,
          p.power * out * Math.min(1, 1.25 - 1.25 * u)
        )
      }
    }
    for (const [key, f] of this.list) {
      if (f.on <= 0.01 || k >= FLAMES) continue
      const o = k++ * F,
        hard = f.age < 0.15 ? 1 : Math.exp(-(f.age - 0.15) * 9),
        kick = 0.72 + 0.3 * hard,
        L = f.r * 13 * kick * (0.25 + 0.75 * f.on) * (0.95 + 0.05 * Math.sin(t * 83 + key * 2)),
        x = f.x - f.vx * lag,
        z = f.z - f.vz * lag
      q[o] = x - f.dx * 0.22
      q[o + 1] = f.y - f.dy * 0.22
      q[o + 2] = z - f.dz * 0.22
      q[o + 3] = f.r * (1 - 0.1 * hard)
      q[o + 4] = f.dx * L
      q[o + 5] = f.dy * L
      q[o + 6] = f.dz * L
      q[o + 7] = f.on
      q[o + 8] = f.age
      q[o + 9] = f.seed
      q[o + 10] = f.first * Math.exp(-f.age * 9)
      q[o + 11] = 0
      if (key < 8) {
        // the player's
        hot.set(x + f.dx * 1.9, f.y + 0.35, z + f.dz * 1.9).applyMatrix4(cam.matrixWorldInverse)
        const d = -hot.z
        if (d > 1) {
          hot.applyMatrix4(cam.projectionMatrix)
          const s = ((1.5 * cam.projectionMatrix.elements[5]) / d) * 0.5
          HEAT.value.set(
            HEAT.value.w ? (HEAT.value.x + hot.x * 0.5 + 0.5) / 2 : hot.x * 0.5 + 0.5,
            hot.y * 0.5 + 0.5,
            s,
            f.on
          )
        }
      }
    }
    this.geo.instanceCount = k
    this.mesh.visible = k > 0 || this.cold
    this.cold = false
    this.mat.uniforms.time.value = BEAT.value = t % 64
    if (k) {
      this.buf.clearUpdateRanges()
      this.buf.addUpdateRange(0, k * F)
      this.buf.needsUpdate = true
    }
  }
  dispose() {
    this.mesh.removeFromParent()
    this.geo.dispose()
    this.mat.dispose()
  }
}
const hot = new T.Vector3()

// One shared ring of quads. A segment is written while its wheel rolls over it
// and never again; the shader ages it, so old marks cost no CPU.
const SEG = 0.9,
  SKID_LIFE = 7,
  V = 8
class Skids {
  constructor(scene, max) {
    this.max = max
    this.next = 0
    this.used = 0
    this.lo = Infinity
    this.hi = -1
    this.wheels = new Map()
    this.data = new Float32Array(max * 4 * V)
    const index = new Uint16Array(max * 6)
    for (let i = 0; i < max; i++) for (let j = 0; j < 6; j++) index[i * 6 + j] = i * 4 + [0, 1, 2, 2, 1, 3][j]
    const g = (this.geo = new T.BufferGeometry())
    this.buf = new T.InterleavedBuffer(this.data, V).setUsage(T.DynamicDrawUsage)
    this.buf.onUpload(() => {
      this.lo = Infinity
      this.hi = -1
    }) // not before: a frame may be skipped
    g.setAttribute('position', new T.InterleavedBufferAttribute(this.buf, 3, 0))
    g.setAttribute('B', new T.InterleavedBufferAttribute(this.buf, 4, 3)) // across, distance, birth, strength
    g.setAttribute('aLift', new T.InterleavedBufferAttribute(this.buf, 1, 7)) // how strongly the ground below follows a tide
    g.setIndex(new T.BufferAttribute(index, 1))
    g.setDrawRange(0, 0)
    this.range = { start: 0, count: 0 }
    this.mat = new T.ShaderMaterial({
      ...blend,
      uniforms: uniforms({
        time: { value: 0 },
        lift: { value: new T.Vector2() },
        color: { value: new T.Color() },
        edge: { value: new T.Color() },
      }),
      vertexShader: `attribute vec4 B;attribute float aLift;uniform vec2 lift;uniform float time;varying vec4 v;
        #include <fog_pars_vertex>
        void main(){
          v=vec4(B.xy,B.w,clamp(1.-(time-B.z)/${SKID_LIFE.toFixed(1)},0.,1.));if(aLift<0.)v.z*=1.-lift.y;
          vec4 mvPosition=viewMatrix*vec4(position.x,position.y+aLift*lift.x,position.z,1.);
          gl_Position=v.w>0.?projectionMatrix*mvPosition:vec4(2.,2.,2.,1.);
          vec4 b=projectionMatrix*vec4(mvPosition.xyz*(1.-min(.05,.3/max(.1,-mvPosition.z))),1.);
          if(v.w>0.)gl_Position.z=b.z/b.w*gl_Position.w;
          #include <fog_vertex>
        }`,
      fragmentShader: `uniform vec3 color,edge;varying vec4 v;
        #include <fog_pars_fragment>
        void main(){
          ${FOG}
          float e=1.-smoothstep(.72,1.,abs(v.x));
          float g=.84+.16*sin(v.x*17.);                          // tread grooves
          float n=.86+.14*sin(v.y*3.1+sin(v.y*1.3)*2.);          // uneven grip
          float a=e*g*n*(v.z<0.?-.6*v.z:v.z)*min(1.,v.w*1.7)*.97*(1.-fog);
          if(a<.01)discard;
          gl_FragColor=vec4(v.z<0.?vec3(.014,.011,.009):mix(color,edge,smoothstep(.4,.7,abs(v.x))),1.);
          #include <colorspace_fragment>
          gl_FragColor=vec4(gl_FragColor.rgb*a,a);
        }`,
    })
    this.mesh = new T.Mesh(g, this.mat)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 10
    scene.add(this.mesh)
  }
  put(i, j, x, y, z, side, dist, time, power) {
    const o = (i * 4 + j) * V,
      d = this.data
    const k = this.follow ? this.follow(x, z, y) : 0
    d[o + 7] = k
    d[o] = x
    d[o + 1] = y - k * this.mat.uniforms.lift.value.x
    d[o + 2] = z
    d[o + 3] = side
    d[o + 4] = dist
    d[o + 5] = time
    d[o + 6] = power
  }
  mark(id, x, y, z, a, on, time) {
    let w = this.wheels.get(id)
    if (!w)
      this.wheels.set(
        id,
        (w = {
          on: false,
          seg: 0,
          x: 0,
          y: 0,
          z: 0,
          d: 0,
          lx: 0,
          ly: 0,
          lz: 0,
          rx: 0,
          ry: 0,
          rz: 0,
          p: 0,
          t: 0,
        })
      )
    const power = clamp(+on) * (this.dry ? -1 : 1)
    if (!power) {
      if (w.on && w.seg >= 0) {
        // taper the last segment to nothing
        this.data[(w.seg * 4 + 2) * V + 6] = this.data[(w.seg * 4 + 3) * V + 6] = 0
        this.touch(w.seg)
      }
      w.on = false
      return
    }
    const dx = x - w.x,
      dz = z - w.z,
      l = Math.hypot(dx, dz)
    if (!w.on || l > 8) {
      // first contact, or a respawn
      w.on = true
      w.x = x
      w.y = y
      w.z = z
      w.p = 0
      w.t = time
      w.seg = -1
      return
    }
    if (l < 0.05) return
    // A tyre sliding at an angle drags a wider mark: .5 m tread, .8 m contact.
    const ux = dx / l,
      uz = dz / l,
      c = Math.abs(ux * Math.sin(a) - uz * Math.cos(a)),
      h = 0.25 * c + 0.3 * Math.sqrt(1 - Math.min(1, c * c))
    const slope = this.slope?.(x, z, -uz, ux, y) ?? 0
    const lx = x - uz * h,
      lz = z + ux * h,
      rx = x + uz * h,
      rz = z - ux * h,
      ly = y + 0.03 + slope * h,
      ry = y + 0.03 - slope * h
    if (w.seg < 0) {
      w.lx = w.x - uz * h
      w.lz = w.z + ux * h
      w.rx = w.x + uz * h
      w.rz = w.z - ux * h
      w.ly = w.y + 0.03
      w.ry = w.y + 0.03
      w.seg = this.take()
    }
    const i = w.seg
    this.put(i, 0, w.lx, w.ly, w.lz, -1, w.d, w.t, w.p)
    this.put(i, 1, w.rx, w.ry, w.rz, 1, w.d, w.t, w.p)
    this.put(i, 2, lx, ly, lz, -1, w.d + l, time, power)
    this.put(i, 3, rx, ry, rz, 1, w.d + l, time, power)
    this.touch(i)
    if (l > SEG) {
      w.lx = lx
      w.ly = ly
      w.lz = lz
      w.rx = rx
      w.ry = ry
      w.rz = rz
      w.x = x
      w.y = y
      w.z = z
      w.d += l
      w.p = power
      w.t = time
      w.seg = this.take()
      // Collapsed until the wheel moves on.
      for (let j = 0; j < 4; j++) this.put(w.seg, j, x, y, z, 0, 0, time, 0)
      this.touch(w.seg)
    }
  }
  take() {
    const i = this.next
    this.next = (i + 1) % this.max
    this.used = Math.max(this.used, i + 1)
    return i
  }
  touch(i) {
    this.lo = Math.min(this.lo, i)
    this.hi = Math.max(this.hi, i)
  }
  draw(time) {
    this.mat.uniforms.time.value = time
    this.geo.setDrawRange(0, this.used * 6)
    this.mesh.visible = this.used > 0
    if (this.hi < 0 || !this.used) return
    this.range.start = this.lo * 4 * V
    this.range.count = (this.hi - this.lo + 1) * 4 * V
    this.buf.updateRanges[0] = this.range
    this.buf.needsUpdate = true
  }
  clear() {
    this.next = this.used = 0
    this.lo = Infinity
    this.hi = -1
    this.wheels.clear()
  }
  dispose() {
    this.mesh.removeFromParent()
    this.geo.dispose()
    this.mat.dispose()
  }
}

const col = new T.Color()
const linear = (list) =>
  list.map((c) => {
    col.set(c)
    return [col.r, col.g, col.b]
  })
const even = (d) => (d > 2.6 || d < -2.6 ? 0 : d) // the edge of a bridge is no slope
export class Effects {
  constructor(scene) {
    this.map = paints()
    this.skids = new Skids(scene, 1536)
    this.light = {
      sun: { value: new T.Vector3(-0.78, 0.9, 0.62) },
      shade: { value: new T.Vector3() },
      thick: { value: 1 },
    }
    this.grit = new Pool(scene, 1536, this.map, false, this.light)
    this.glow = new Pool(scene, 768, this.map, true, this.light)
    this.flames = new Flames(scene)
    this.terrain = null
    this.gravityScale = 5
    this.sun = [-0.78, 0.62]
    this.skids.slope = (x, z, ux, uz, y) =>
      this.terrain ? even(this.terrain(x + ux, z + uz, y) - this.terrain(x - ux, z - uz, y)) / 2 : 0
    this.eye = new T.Vector3()
    this.pan = new T.Vector3()
    this.move = new T.Vector3()
    this.moon = 0
    this.clear()
  }
  // A course id, a name, or {dust,gravity,...} with any palette field.
  get moon() {
    return this._moon
  }
  set moon(m) {
    this._moon = m
    const e =
      typeof m === 'object'
        ? { ...MOONS.Callisto, ...m, ...(m.dust !== undefined && tones(m.dust)) }
        : (MOONS[typeof m === 'number' ? IDS[m] : m] ?? MOONS.Callisto)
    this.colors = {
      grit: linear(e.grit),
      sheet: linear(e.sheet),
      ember: e.ember,
      rock: e.thick > 1 ? FLOE : ROCK,
    }
    this.soil = this.colors
    this.shaved = {
      ...this.soil,
      sheet: linear([0xdfeaf0, 0xf4f8fa, 0xb9cdd8]),
      grit: linear([0xf2f8fb, 0xc9dbe6]),
    }
    this.umber = {
      ...this.soil,
      sheet: linear([0x5a4431, 0x7a5f48, 0x3e2f23]),
      grit: linear([0xc7aa8a, 0x9a8067, 0x5a4737]),
    }
    this.stony = {
      ...this.soil,
      sheet: linear([0x8a8782, 0xa5a29c, 0x696662]),
      grit: linear([0x99958f, 0xb5b1aa, 0x6b6864]),
    } // Callisto: its dust as the wheels throw it up, and gravel
    this.gravity = e.gravity
    this.drag = e.water ?? 0
    this.embers = e.embers ?? 1
    this.kinds = e.water ? WATER : e.thick > 1 ? ICY : e.arcs ? BARREN : DRY
    this.light.shade.value.set(...(e.shade ?? MOONS.Callisto.shade))
    this.light.thick.value = e.thick ?? 1
    GLARE.value = e.glare ?? 1
    const u = this.skids.mat.uniforms
    u.color.value.set(e.skid)
    u.edge.value.set(e.rut ?? e.skid)
    this.base = this.kinds
    this.inks = null
    this.grounds = {}
    for (const k in GROUNDS) {
      const q = GROUNDS[k]
      this.grounds[k] = {
        kinds: { ...this.base, ...q.kinds },
        inks: q.inks ? { ...this.colors, grit: linear(q.inks.grit), sheet: linear(q.inks.sheet) } : null,
      }
    }
  }
  // The ground everything stands on from now on: a name in tread-dust.js, or null for that of the moon
  on(k) {
    const q = this.grounds[k]
    this.kinds = q ? q.kinds : this.base
    this.inks = q ? q.inks : null
  }
  // The town: its light and haze (lens in wonders-juniper.js) reach a cloud before its colour is thinned out, or clear air would shine. Sparks have their own light. One more sheet of shapes. Before the first picture
  town() {
    const { mat } = this.grit
    mat.fragmentShader = mat.fragmentShader.replace(
      '  gl_FragColor=vec4(gl_FragColor.rgb*a,a);',
      (t) => '  #include <fog_fragment>\n' + t
    )
    mat.uniforms.map.value = lawn ??= paintAtlas(true)
    this.glow.mesh.userData.raw = true
  }
  get count() {
    return this.grit.n + this.glow.n
  }
  // (x,y,z) source, (vx,vy,vz) the kart's world velocity for every kind.
  // n may be fractional: 1.5 gives one or two. level 1 to 3 is the drift charge
  // (or burst colour). ground is the height under the source. a is the heading,
  // nose at (sin a,-cos a) as in Course; by default the direction of travel.
  emit(kind, x, y, z, vx, vy, vz, n = 1, level = 1, ground = y, a = Math.atan2(vx, -vz)) {
    if (this.density < 1 && kind !== 'drift') n *= this.density
    const r = rnd,
      f = this.terrain,
      g = this.gravity * this.gravityScale,
      nx = Math.sin(a),
      nz = -Math.cos(a)
    const gx = f ? even(f(x + 1, z, ground) - f(x - 1, z, ground)) / 2 : 0,
      gz = f ? even(f(x, z + 1, ground) - f(x, z - 1, ground)) / 2 : 0
    const step = clamp(Math.round(level), 1, 3) - 1
    const fast = Math.hypot(vx, vz) / 38 - 1
    if (kind === 'ember') n *= this.embers
    if (kind === 'ignite') this.flames.hit(x, y, z, vx, vz, Math.min(1, 0.35 + n / 50))
    const away = Math.hypot(x - this.eye.x, z - this.eye.z),
      few = away < 1e6 ? clamp(1.36 - away / 62, 0.22, 1) : 1,
      large = 1 / Math.sqrt(few)
    for (const l of this.kinds[kind]) {
      if (l.level > level || l.top < level || (l.near && y - ground > l.near)) continue
      const pool = l.add ? this.glow : this.grit,
        p = pool.p
      const charge = l.color === 'charge',
        grow = charge ? GROWTH[step] : 1
      const table = charge
        ? CHARGE
        : l.color === 'pickup'
          ? PICKUP
          : Array.isArray(l.color)
            ? l.color
            : (this.inks || this.colors)[l.color]
      const cloudy = l.cell >= CLOUD && !l.once
      for (
        let k = l.once || Math.floor(n * (cloudy ? few : Math.min(1, few * 1.6)) * l.rate + r());
        k > 0;
        k--
      ) {
        const o = pool.slot()
        const q = r(),
          pull = pick(l.pull),
          back = (l.back[0] + (l.back[1] - l.back[0]) * q) * (1 + l.rush * Math.max(0, fast)),
          side = l.side * (r() + r() - 1),
          t = l.trail * r() * DT
        let ux = vx * pull - nx * back - nz * side,
          uz = vz * pull - nz * back + nx * side
        let uy = l.apex
          ? Math.sqrt(2 * g * l.grav * (l.jet ? l.apex[0] + (l.apex[1] - l.apex[0]) * q * q : pick(l.apex)))
          : vy * pull + pick(l.rise)
        if (l.apex) uy += gx * ux + gz * uz
        let ox = 0,
          oz = 0
        if (l.out) {
          const b = r() * TAU,
            s = pick(l.out),
            i = Math.cos(b),
            j = Math.sin(b)
          ux += i * s
          uz += j * s
          ox = i * l.ring
          oz = j * l.ring
        }
        if (l.cone) {
          // even over a ball, so there is no visible box
          let i, j, k
          do {
            i = r() * 2 - 1
            j = r() * 2 - 1
            k = r() * 2 - 1
          } while (i * i + j * j + k * k > 1)
          ux += i * l.cone
          uy += j * l.cone
          uz += k * l.cone
        }
        // Grains thrown toward the sun show their bright side.
        const du = ux - vx * pull,
          dv = uz - vz * pull,
          lit = (du * this.sun[0] + dv * this.sun[1]) / (Math.hypot(du, dv) + 1)
        const base = l.near || l.flat ? ground : y + l.lift
        p[o] = x + ox + (ux - vx) * t + (r() - 0.5) * 2 * l.jit
        p[o + 1] = base + (uy - vy) * t * (l.apex ? 0 : 1) + r() * l.jit * 0.5
        p[o + 2] = z + oz + (uz - vz) * t + (r() - 0.5) * 2 * l.jit
        p[o + 3] = ux
        p[o + 4] = uy
        p[o + 5] = uz
        p[o + 6] = 0
        p[o + 7] = pick(l.life)
        p[o + 8] = grow * (l.once ? 0.92 + 0.16 * r() : 0.7 + 0.6 * r()) * (cloudy ? large : 1)
        p[o + 9] = r() * TAU
        const c = table[charge || l.color === 'pickup' ? step : (r() * table.length) | 0],
          b = l.add ? 1 : (0.86 + 0.2 * r()) * (1 + 0.2 * lit)
        p[o + 10] = c[0] * b
        p[o + 11] = c[1] * b
        p[o + 12] = c[2] * b
        p[o + 13] = gz
        p[o + 14] = ground
        p[o + 15] = gx
        p[o + 16] = l.id
      }
    }
  }
  // Call every tick for each bell that burns. key: kart*8+bell. (x,y,z) its mouth, r its radius, a the heading, rise how the road climbs ahead, first 1 in the first moment, power 0 to 1
  flame(key, x, y, z, vx, vz, a, r = 0.335, rise = 0, first = 0, power = 1) {
    const s = Math.sin(a),
      c = Math.cos(a),
      l = Math.hypot(1, rise)
    this.flames.burn(key, x, y, z, vx, vz, -s / l, -rise / l, c / l, r, first, power)
  }
  // Call every tick for each wheel. on is false, or a strength from 0 to 1.
  skid(id, x, y, z, a, on) {
    this.skids.mark(id, x, y, z, a, on, this.time)
  }
  step(dt) {
    const g = this.gravity * this.gravityScale
    this.time += dt
    this.since += dt
    this.grit.step(dt, g, this.drag)
    this.glow.step(dt, g, this.drag)
    this.flames.step(dt)
  }
  // lag is how far, in seconds, the drawn karts trail the last step (0 when
  // the game does not interpolate between steps).
  draw(camera, lag = 0) {
    camera.updateWorldMatrix(true, false)
    const e = camera.matrixWorld.elements
    if (this.since > 0) {
      this.move.set(e[12], e[13], e[14]).sub(this.eye).divideScalar(this.since)
      if (this.move.lengthSq() < 120 * 120) this.pan.lerp(this.move, 0.4) // ignore cuts
      this.eye.set(e[12], e[13], e[14])
      this.since = 0
    }
    const v = this.pan
    this.grit.draw(e, v.x, v.y, v.z, lag)
    this.glow.draw(e, v.x, v.y, v.z, lag)
    this.skids.draw(this.time)
    this.flames.draw(camera, lag)
  }
  clear() {
    this.grit.n = this.glow.n = 0
    this.skids.clear()
    this.flames.list.clear()
    this.time = 0
    this.since = 0
    this.pan.set(0, 0, 0)
    this.eye.set(1e9, 0, 0)
  }
  dispose() {
    this.flames.dispose()
    this.grit.dispose()
    this.glow.dispose()
    this.skids.dispose()
  }
}
