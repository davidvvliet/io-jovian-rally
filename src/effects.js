// Pooled particles and skid ribbons. Three draw calls: ribbons, grit, glow.
//
// These moons have no air, so nothing billows or hangs. Every grain flies a
// drag-free parabola and is gone when it lands, and exhaust opens into a wide
// cone that thins out within a few metres.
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
import { TAU, clamp, makeCanvas, random } from './mesh.js'

const DT = 1 / 60,
  CELL = 128,
  GRID = 4
// Atlas cells
const GRAIN = 0,
  SHARD = 2,
  SHEET = 4,
  STREAK = 6,
  GLOW = 7,
  FLARE = 8,
  PLUME = 9,
  RING = 10,
  ARC = 12,
  EMBER = 14,
  BUBBLE = 15

// A full palette from one dust colour.
function tones(hex) {
  const c = new T.Color(),
    f = (k) => c.set(hex).multiplyScalar(k).getHex()
  return { grit: [0.3, 0.5, 0.75, 1, 1.5].map(f), sheet: [0.8, 1, 1.2].map(f) }
}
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
    grit: [0x4a3d31, 0x6e5a40, 0x2e2722, 0x8f7748, 0xc9ab5e, 0xe6d9a8, 0x80492b],
    sheet: [0xe8d096, 0xfff2cf, 0xcdaf74],
    skid: 0x120d0d,
    ember: FIRE,
  },
  Europa: {
    gravity: 1.31,
    grit: [0xffffff, 0xe4f3ff, 0xb9dcf2, 0x8dbede, 0xf4fbff, 0xa87a58],
    sheet: [0xe9f5ff, 0xcfe6f6, 0xffffff],
    skid: 0xe6f5ff,
    rut: 0x3d6078,
    ember: [
      [0.5, 0.8, 1.1],
      [0.9, 1, 1.1],
    ],
  },
  Ganymede: {
    gravity: 1.43,
    grit: [0x7d746a, 0x9c9184, 0x5b534b, 0x6c645c, 0xe6f4fa, 0xb8ad9e],
    sheet: [0xc4b9aa, 0xe2dacd, 0xa1968a],
    skid: 0x17151a,
    ember: ICE,
  },
  Callisto: {
    gravity: 1.24,
    grit: [0x4b423b, 0x63574c, 0x3a332f, 0x786a5b, 0xeef6fb, 0xd3e2ea],
    sheet: [0xa89785, 0xc9bba8, 0x857565],
    skid: 0x0f0d0e,
    ember: ICE,
  },
  Ocean: {
    gravity: 1.31,
    water: 1,
    grit: [0x9fb4ae, 0x6f8a86, 0xc9d8cc, 0x4f6766],
    sheet: [0xa3b3b8, 0xb9c4c8, 0x869aa2],
    skid: 0x0b1c22,
    ember: [
      [0.15, 0.9, 0.75],
      [0.2, 0.6, 1],
    ],
  },
  Tube: {
    gravity: 1.8,
    embers: 2.5,
    grit: [0x2b2628, 0x3d3536, 0x1f1b1e, 0x574a45, 0x6d5c50],
    sheet: [0x857268, 0xa08b7e, 0x685850],
    skid: 0x070506,
    ember: FIRE,
  },
  // Ring dust is micron-size and rusty. The stand-in gravity keeps landings on screen.
  Ring: {
    gravity: 0.6,
    grit: [0xa8694c, 0xc98a66, 0x7c4b39, 0xe0b295],
    sheet: [0xcc8f6d, 0xe3b090, 0xa86c53],
    skid: 0x1a0e0c,
    ember: [[1.2, 0.7, 0.45]],
  },
}
const IDS = Object.keys(MOONS)
// Drift charge runs up the black-body scale: red-orange, white-gold, then a
// blue-white arc. Glow values above 1 clip to white at the sprite's core.
const CHARGE = [
  [2.3, 0.52, 0.09],
  [2.9, 1.75, 0.5],
  [1, 1.55, 3.6],
]
const GROWTH = [0.72, 1, 1.35]
const PICKUP = [
  [2.8, 1.9, 0.5],
  [0.5, 2.1, 2.7],
  [2.9, 0.8, 0.35],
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
//   cool   colour multiplier reached at end of life  fade fade-out exponent
//   level  lowest emit level that spawns it, `top` the highest
//   jet    launch speed varies but its angle doesn't, which draws back and apex together
//   rush   how much a fast kart draws out the tail speed
//   drag   per second, felt only where there is a medium (course 4)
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
  fadeIn: 0.04,
  fade: 1,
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
  ...o,
})
const KINDS = {
  // Tread carries grains part-way round, so they leave with some forward speed.
  dust: [
    // on the road: low, light grit
    {
      cell: SHEET,
      cells: 2,
      top: 1,
      rate: 0.6,
      life: [0.3, 0.7],
      size: [0.2, 0.9],
      pull: [0.45, 0.8],
      apex: [0.2, 1.2],
      back: [0, 4],
      side: 2.6,
      jit: 0.1,
      shut: 0.05,
      alpha: 0.65,
      fadeIn: 0.05,
      fade: 1.2,
      color: 'sheet',
      trail: 1,
    },
    {
      cell: GRAIN,
      cells: 2,
      top: 1,
      rate: 1.7,
      life: [0.5, 1.1],
      size: [0.034, 0.034],
      pull: [0.4, 0.82],
      apex: [0.2, 1.8],
      back: [0, 5],
      side: 3,
      jit: 0.1,
      shut: 0.02,
      fade: 0.6,
      color: 'grit',
      trail: 1,
    },
    // level 2, drifting or off the road: a tall fan, higher than the kart. All of
    // it leaves at one angle (jet), so slow and fast grains line up into a sheet.
    {
      cell: SHEET,
      cells: 2,
      level: 2,
      jet: 1,
      rate: 2.4,
      life: [0.45, 0.95],
      size: [0.16, 0.85],
      pull: [0.83, 0.89],
      apex: [0.35, 5.4],
      back: [4, 14],
      side: 0.7,
      jit: 0.08,
      shut: 0.06,
      alpha: 0.95,
      fadeIn: 0.03,
      fade: 1,
      color: 'sheet',
      trail: 1,
    },
    {
      cell: GRAIN,
      cells: 2,
      level: 2,
      jet: 1,
      rate: 2.2,
      life: [0.6, 1.15],
      size: [0.032, 0.032],
      pull: [0.8, 0.92],
      apex: [0.4, 6.4],
      back: [4, 15],
      side: 1.3,
      jit: 0.1,
      shut: 0.022,
      fade: 0.6,
      color: 'grit',
      trail: 1,
    },
  ],
  chips: [
    {
      cell: SHARD,
      cells: 2,
      rate: 0.6,
      life: [0.8, 1.6],
      size: [0.2, 0.2],
      pull: [0.65, 0.98],
      apex: [0.3, 2.2],
      out: [2, 7],
      ring: 1.3,
      jit: 0.2,
      shut: 0.004,
      bounce: 0.36,
      fade: 0.4,
      color: 'grit',
      spin: 14,
    },
    {
      cell: GRAIN,
      cells: 2,
      rate: 1.6,
      life: [0.6, 1.3],
      size: [0.075, 0.075],
      pull: [0.6, 0.95],
      apex: [0.2, 2.4],
      out: [3, 10],
      ring: 1.3,
      jit: 0.3,
      shut: 0.012,
      bounce: 0.2,
      fade: 0.5,
      color: 'grit',
      spin: 9,
    },
    {
      cell: SHEET,
      cells: 2,
      rate: 1.1,
      life: [0.35, 0.8],
      size: [0.4, 1.7],
      pull: [0.7, 0.95],
      apex: [0.1, 0.8],
      out: [3, 9],
      ring: 1.2,
      jit: 0.3,
      shut: 0.02,
      alpha: 0.7,
      fade: 1.4,
      color: 'sheet',
    },
  ],
  sparks: [
    {
      cell: STREAK,
      add: 1,
      rate: 1.7,
      life: [0.16, 0.55],
      size: [0.058, 0.03],
      pull: [0.55, 0.97],
      rise: [0.5, 6],
      cone: 5.5,
      shut: 0.04,
      bounce: 0.5,
      fade: 0.7,
      color: [
        [3.8, 2.3, 0.9],
        [3.6, 1.6, 0.4],
        [3.8, 2.9, 1.7],
      ],
      cool: [0.8, 0.3, 0.12],
      trail: 1,
    },
    {
      cell: FLARE,
      add: 1,
      once: 1,
      life: [0.04, 0.06],
      size: [1.5, 0.8],
      alpha: 0.9,
      color: [[2.6, 1.7, 0.8]],
    },
  ],
  drift: [
    { cell: GLOW, add: 1, once: 1, flat: 1, life: [0.05, 0.06], size: [3, 3], alpha: 0.2, color: 'charge' },
    {
      cell: FLARE,
      add: 1,
      once: 1,
      life: [0.045, 0.06],
      size: [1.15, 0.9],
      alpha: 0.8,
      lift: 0.18,
      color: 'charge',
    },
    {
      cell: STREAK,
      add: 1,
      rate: 1,
      life: [0.14, 0.38],
      size: [0.06, 0.035],
      pull: [0.6, 0.9],
      rise: [0.8, 4],
      cone: 2.6,
      jit: 0.1,
      shut: 0.034,
      bounce: 0.4,
      fade: 0.8,
      color: 'charge',
      cool: [0.75, 0.4, 0.3],
      trail: 1,
    },
    {
      cell: ARC,
      cells: 2,
      add: 1,
      rate: 0.35,
      life: [0.035, 0.07],
      size: [0.7, 1.1],
      pull: [0.95, 1],
      jit: 0.3,
      lift: 0.3,
      alpha: 0.9,
      color: 'charge',
      level: 3,
      spin: 0.01,
    },
  ],
  boost: [
    {
      cell: GLOW,
      add: 1,
      once: 1,
      flat: 1,
      life: [0.045, 0.06],
      size: [3.6, 3.6],
      alpha: 0.1,
      back: [14, 14],
      color: [[0.15, 0.8, 2.4]],
      near: 1.6,
    },
    {
      cell: FLARE,
      add: 1,
      once: 1,
      life: [0.045, 0.06],
      size: [1.25, 1],
      alpha: 0.55,
      color: [[0.35, 1.5, 2.6]],
    },
    {
      cell: PLUME,
      add: 1,
      rate: 1,
      life: [0.05, 0.12],
      size: [0.25, 0.31],
      back: [16, 30],
      rush: 1.5,
      cone: 0.8,
      shut: 0.045,
      alpha: 0.32,
      color: [[0.5, 1.8, 3]],
      cool: [0.1, 0.35, 1],
      trail: 1,
    },
    {
      cell: PLUME,
      add: 1,
      rate: 1,
      life: [0.1, 0.24],
      size: [0.3, 2.4],
      back: [14, 26],
      rush: 1,
      cone: 6.5,
      shut: 0.03,
      alpha: 0.075,
      fade: 1.6,
      color: [[0.12, 0.7, 2.6]],
      cool: [3, 0.25, 0.7],
      trail: 1,
    },
    {
      cell: STREAK,
      add: 1,
      rate: 1.4,
      life: [0.09, 0.24],
      size: [0.04, 0.025],
      back: [18, 34],
      rush: 1,
      cone: 7.5,
      shut: 0.035,
      alpha: 0.8,
      color: [[0.7, 1.8, 3]],
      cool: [0.8, 0.3, 1],
      trail: 1,
    },
    // The jet scours the ground under it, as a lander's does.
    {
      cell: GRAIN,
      cells: 2,
      rate: 1.2,
      life: [0.25, 0.6],
      size: [0.036, 0.036],
      pull: [0.55, 0.85],
      apex: [0.05, 0.6],
      side: 8,
      shut: 0.02,
      fade: 0.7,
      color: 'grit',
      near: 1.4,
      trail: 1,
    },
    // level 2, the first tenth of a second: over-rich, long and white
    {
      cell: FLARE,
      add: 1,
      once: 1,
      level: 2,
      life: [0.04, 0.05],
      size: [1.9, 1.5],
      alpha: 0.45,
      color: [[0.7, 1.8, 2.8]],
    },
    {
      cell: PLUME,
      add: 1,
      level: 2,
      rate: 1.6,
      life: [0.12, 0.24],
      size: [0.34, 0.6],
      back: [18, 38],
      cone: 1.3,
      shut: 0.06,
      alpha: 0.22,
      color: [[0.8, 2, 3]],
      cool: [0.15, 0.4, 1],
      trail: 1,
    },
  ],
  // One call as a boost starts, at the middle of the tail.
  ignite: [
    {
      cell: FLARE,
      add: 1,
      once: 1,
      life: [0.13, 0.13],
      size: [5, 1.6],
      alpha: 0.6,
      fade: 1.4,
      fadeIn: 0,
      color: [[1.2, 2.1, 3]],
    },
    {
      cell: RING,
      add: 1,
      once: 1,
      flat: 1,
      life: [0.3, 0.3],
      size: [1.5, 12],
      pull: [0.93, 0.93],
      ease: 1,
      alpha: 0.2,
      fade: 1.2,
      fadeIn: 0,
      color: [[0.5, 1.5, 3]],
    },
    {
      cell: GLOW,
      add: 1,
      once: 1,
      flat: 1,
      life: [0.18, 0.18],
      size: [8, 8],
      alpha: 0.22,
      fade: 1.4,
      fadeIn: 0,
      color: [[0.3, 1, 2.6]],
    },
    {
      cell: STREAK,
      add: 1,
      life: [0.12, 0.32],
      size: [0.06, 0.025],
      back: [6, 26],
      cone: 15,
      shut: 0.035,
      fade: 0.9,
      color: [[1.4, 2.2, 3]],
      cool: [0.4, 0.3, 1],
    },
  ],
  // Fountain spatter. At this fraction of the scaled gravity it seems to drift.
  ember: [
    {
      cell: EMBER,
      add: 1,
      life: [2.4, 4.6],
      size: [0.2, 0.1],
      rise: [1.2, 5],
      cone: 1.1,
      jit: 3,
      shut: 0.01,
      grav: 0.15,
      fadeIn: 0.12,
      fade: 0.8,
      color: 'ember',
      cool: [0.6, 0.22, 0.1],
    },
  ],
  // A power-up core bursts: a flash, light on the road, and hot grains that follow the kart
  core: [
    {
      cell: FLARE,
      add: 1,
      once: 1,
      life: [0.15, 0.15],
      size: [4.4, 1.2],
      pull: [0.8, 0.8],
      alpha: 0.8,
      fade: 1.4,
      fadeIn: 0,
      color: [[0.9, 3, 1.5]],
    },
    {
      cell: GLOW,
      add: 1,
      once: 1,
      flat: 1,
      life: [0.24, 0.24],
      size: [8, 8],
      pull: [0.8, 0.8],
      alpha: 0.3,
      fade: 1.3,
      fadeIn: 0,
      color: [[0.15, 2.4, 0.7]],
    },
    {
      cell: STREAK,
      add: 1,
      rate: 1,
      life: [0.2, 0.62],
      size: [0.085, 0.03],
      pull: [0.8, 1.0],
      cone: 13,
      rise: [1, 6],
      shut: 0.03,
      bounce: 0.4,
      fade: 0.9,
      color: [
        [1.2, 3.4, 1.9],
        [0.35, 2.8, 1],
      ],
      cool: [0.25, 0.6, 0.3],
      trail: 1,
    },
  ],
  // What the slug loses on its way, and the flash as it leaves
  dart: [
    {
      cell: STREAK,
      add: 1,
      rate: 1,
      life: [0.14, 0.42],
      size: [0.045, 0.02],
      pull: [0.08, 0.5],
      cone: 2.2,
      rise: [0, 2.2],
      shut: 0.03,
      bounce: 0.4,
      fade: 0.8,
      color: [
        [3.6, 2.3, 1],
        [3.4, 1.4, 0.4],
      ],
      cool: [0.7, 0.3, 0.12],
      trail: 1,
    },
  ],
  muzzle: [
    {
      cell: FLARE,
      add: 1,
      once: 1,
      life: [0.12, 0.12],
      size: [7, 1.6],
      alpha: 1,
      fade: 1.3,
      fadeIn: 0,
      color: [[3, 2, 1]],
    },
    {
      cell: STREAK,
      add: 1,
      rate: 1.4,
      life: [0.08, 0.26],
      size: [0.06, 0.02],
      back: [-44, -8],
      cone: 5,
      shut: 0.03,
      fade: 0.9,
      color: [
        [3.4, 2.2, 1],
        [3, 1.2, 0.3],
      ],
      cool: [0.6, 0.3, 0.15],
    },
  ],
  // Grit and embers torn out of a vent
  vent: [
    {
      cell: GRAIN,
      cells: 2,
      rate: 0.9,
      life: [0.7, 1.3],
      size: [0.095, 0.095],
      apex: [2, 9],
      cone: 1.5,
      jit: 0.55,
      shut: 0.016,
      bounce: 0.25,
      fade: 0.5,
      color: 'grit',
      spin: 9,
    },
    {
      cell: SHARD,
      cells: 2,
      rate: 0.3,
      life: [0.7, 1.3],
      size: [0.2, 0.2],
      apex: [1, 7],
      cone: 1.8,
      jit: 0.5,
      shut: 0.004,
      bounce: 0.3,
      fade: 0.4,
      color: 'grit',
      spin: 12,
    },
    {
      cell: SHEET,
      cells: 2,
      rate: 0.4,
      life: [0.35, 0.7],
      size: [0.7, 3],
      apex: [4, 9],
      cone: 1,
      jit: 0.5,
      shut: 0.03,
      alpha: 0.5,
      fadeIn: 0.08,
      fade: 1.3,
      color: 'sheet',
    },
    {
      cell: STREAK,
      add: 1,
      rate: 0.6,
      life: [0.3, 0.75],
      size: [0.06, 0.02],
      apex: [2, 9],
      cone: 2,
      jit: 0.5,
      shut: 0.03,
      fade: 0.9,
      color: [
        [3.2, 1.3, 0.25],
        [3.4, 2, 0.7],
      ],
      cool: [0.6, 0.2, 0.08],
    },
  ],
  // The moment it blows: pieces of the road go up, and a ring of dust runs outwards
  slabs: [
    {
      cell: SHARD,
      cells: 2,
      rate: 1,
      life: [0.9, 1.8],
      size: [0.62, 0.62],
      apex: [1.2, 7],
      out: [1.5, 7],
      ring: 0.9,
      jit: 0.3,
      shut: 0.003,
      bounce: 0.3,
      fade: 0.35,
      color: 'grit',
      spin: 8,
    },
    {
      cell: STREAK,
      add: 1,
      rate: 1.4,
      life: [0.25, 0.7],
      size: [0.09, 0.03],
      apex: [1, 7],
      out: [2, 9],
      ring: 0.5,
      shut: 0.03,
      bounce: 0.4,
      fade: 0.9,
      color: [
        [3.4, 1.5, 0.35],
        [3.2, 2, 0.8],
      ],
      cool: [0.6, 0.2, 0.08],
    },
  ],
  ring: [
    {
      cell: RING,
      once: 1,
      flat: 1,
      life: [0.55, 0.55],
      size: [2.4, 17],
      ease: 1,
      alpha: 1,
      fade: 1.1,
      fadeIn: 0,
      color: 'sheet',
    },
    {
      cell: SHEET,
      cells: 2,
      rate: 1,
      life: [0.4, 0.95],
      size: [0.6, 2.6],
      apex: [0.2, 1.6],
      out: [11, 19],
      ring: 1.4,
      jit: 0.2,
      shut: 0.035,
      alpha: 0.9,
      fadeIn: 0.03,
      fade: 1.2,
      color: 'sheet',
    },
  ],
  // A short arc. Its colour runs with the level like the drift's
  arc: [
    {
      cell: ARC,
      cells: 2,
      add: 1,
      rate: 1,
      life: [0.05, 0.12],
      size: [0.9, 1.5],
      jit: 0.15,
      lift: 0.25,
      alpha: 0.95,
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
  // Overburn: the boost with everything open. Level 2 is the first moment, still orange and full of soot
  burn: [
    {
      cell: GLOW,
      add: 1,
      once: 1,
      flat: 1,
      life: [0.045, 0.06],
      size: [6.4, 6.4],
      alpha: 0.045,
      back: [14, 14],
      color: [[0.3, 0.8, 2.6]],
      near: 1.8,
      top: 1,
    },
    {
      cell: GLOW,
      add: 1,
      once: 1,
      flat: 1,
      level: 2,
      life: [0.045, 0.06],
      size: [6.4, 6.4],
      alpha: 0.06,
      back: [14, 14],
      color: [[2, 0.62, 0.12]],
      near: 1.8,
    },
    {
      cell: FLARE,
      add: 1,
      once: 1,
      top: 1,
      life: [0.045, 0.06],
      size: [1.5, 1.2],
      alpha: 0.3,
      color: [[1.1, 1.8, 3]],
    },
    {
      cell: FLARE,
      add: 1,
      once: 1,
      level: 2,
      life: [0.045, 0.06],
      size: [1.5, 1.2],
      alpha: 0.25,
      color: [[2.4, 1, 0.3]],
    },
    {
      cell: PLUME,
      add: 1,
      rate: 1.4,
      top: 1,
      life: [0.08, 0.2],
      size: [0.34, 1.7],
      back: [20, 38],
      rush: 1.2,
      cone: 3,
      shut: 0.045,
      alpha: 0.05,
      color: [[0.4, 1.1, 3]],
      cool: [0.3, 0.3, 0.9],
      trail: 1,
    },
    {
      cell: PLUME,
      add: 1,
      rate: 2,
      level: 2,
      life: [0.1, 0.26],
      size: [0.34, 1.5],
      back: [16, 34],
      rush: 1.2,
      cone: 3,
      shut: 0.04,
      alpha: 0.06,
      color: [[2.2, 0.7, 0.12]],
      cool: [0.7, 0.25, 0.1],
      trail: 1,
    },
    {
      cell: STREAK,
      add: 1,
      rate: 2,
      life: [0.1, 0.34],
      size: [0.05, 0.025],
      back: [14, 40],
      rush: 1,
      cone: 8,
      rise: [0, 3],
      shut: 0.035,
      bounce: 0.4,
      alpha: 0.9,
      color: [
        [1.5, 2.3, 3],
        [3.2, 1.8, 0.7],
      ],
      cool: [0.8, 0.35, 0.6],
      trail: 1,
    },
    {
      cell: GRAIN,
      cells: 2,
      rate: 2.4,
      life: [0.25, 0.7],
      size: [0.045, 0.045],
      pull: [0.5, 0.85],
      apex: [0.1, 1.3],
      side: 11,
      shut: 0.02,
      fade: 0.7,
      color: 'grit',
      near: 1.6,
      trail: 1,
    },
  ],
  burst: [
    {
      cell: FLARE,
      add: 1,
      once: 1,
      life: [0.16, 0.16],
      size: [3, 1.4],
      alpha: 0.8,
      fade: 1.5,
      color: 'pickup',
    },
    {
      cell: RING,
      add: 1,
      once: 1,
      flat: 1,
      life: [0.34, 0.34],
      size: [1.6, 8],
      ease: 1,
      fade: 1.4,
      alpha: 0.3,
      color: 'pickup',
    },
    {
      cell: STREAK,
      add: 1,
      rate: 1.3,
      life: [0.2, 0.5],
      size: [0.055, 0.02],
      cone: 12,
      rise: [0, 3],
      shut: 0.03,
      fade: 0.9,
      color: 'pickup',
      cool: [0.8, 0.5, 0.35],
    },
  ],
  // No air means no blast wave: this ring is the sheet of ejecta a landing
  // throws outward, with grains arcing off its edge.
  shock: [
    {
      cell: RING,
      once: 1,
      flat: 1,
      life: [0.5, 0.5],
      size: [2.8, 13],
      pull: [0.86, 0.86],
      ease: 1,
      alpha: 1,
      fade: 1,
      fadeIn: 0,
      color: 'sheet',
    },
    {
      cell: SHEET,
      cells: 2,
      rate: 2.6,
      life: [0.4, 0.8],
      size: [0.4, 1.7],
      pull: [0.84, 0.88],
      apex: [0.15, 1.5],
      out: [7, 13],
      ring: 1.5,
      jit: 0.15,
      shut: 0.04,
      alpha: 0.95,
      fadeIn: 0.03,
      fade: 1.2,
      color: 'sheet',
    },
    {
      cell: GRAIN,
      cells: 2,
      rate: 3,
      life: [0.6, 1.2],
      size: [0.05, 0.05],
      pull: [0.84, 0.88],
      apex: [0.2, 2.4],
      out: [7, 15],
      ring: 1.5,
      jit: 0.2,
      shut: 0.018,
      fade: 0.5,
      color: 'grit',
    },
  ],
}
// Under water everything is slowed and carried.
const FOAM = [
  [0.75, 0.93, 1],
  [0.5, 0.76, 0.86],
  [0.9, 1, 1],
]
const bubbles = (o) => ({
  cell: BUBBLE,
  life: [0.2, 0.8],
  size: [0.02, 0.055],
  cone: 3,
  grav: -0.5,
  drag: 5,
  alpha: 0.8,
  fade: 0.6,
  color: FOAM,
  trail: 1,
  ...o,
})
const WET = {
  ...KINDS,
  dust: [
    {
      cell: SHEET,
      cells: 2,
      rate: 0.7,
      life: [0.6, 1.4],
      size: [0.35, 2],
      pull: [0.5, 0.8],
      rise: [0.4, 2.2],
      cone: 1.3,
      jit: 0.15,
      shut: 0.008,
      grav: 0.03,
      drag: 1.6,
      alpha: 0.5,
      fadeIn: 0.1,
      fade: 1.4,
      color: 'sheet',
      trail: 1,
    },
    {
      cell: GRAIN,
      cells: 2,
      rate: 0.8,
      life: [0.6, 1.3],
      size: [0.045, 0.045],
      pull: [0.4, 0.75],
      rise: [0.3, 2],
      cone: 1.4,
      jit: 0.2,
      shut: 0.01,
      grav: 0.1,
      drag: 2,
      fade: 0.8,
      color: 'grit',
      trail: 1,
    },
  ],
  chips: [
    { ...KINDS.chips[0], drag: 1.2, grav: 0.5 },
    { ...KINDS.dust[0], rate: 0.5, life: [0.7, 1.4], size: [0.4, 2.6], out: [2, 7], grav: 0.03 },
    bubbles({ rate: 0.8, out: [1, 5], rise: [1, 3] }),
  ],
  sparks: [
    { ...KINDS.sparks[0], life: [0.05, 0.14], drag: 9 },
    KINDS.sparks[1],
    bubbles({ rate: 0.6, pull: [0.6, 0.9] }),
  ],
  drift: [
    ...KINDS.drift.slice(0, 2),
    { ...KINDS.drift[2], life: [0.08, 0.18], drag: 6 },
    KINDS.drift[3],
    bubbles({ rate: 0.8, pull: [0.6, 0.9], rise: [0.5, 2] }),
  ],
  boost: [
    { ...KINDS.boost[0], alpha: 0.05 },
    KINDS.boost[1],
    { ...KINDS.boost[2], life: [0.05, 0.13], drag: 4 },
    {
      cell: SHEET,
      cells: 2,
      rate: 1.2,
      life: [0.15, 0.45],
      size: [0.28, 1.3],
      back: [12, 22],
      cone: 2.2,
      shut: 0.03,
      grav: -0.1,
      drag: 3,
      alpha: 0.55,
      fade: 1.5,
      color: FOAM,
      trail: 1,
    },
    bubbles({ rate: 4, back: [10, 26], cone: 4.5, drag: 3 }),
    ...KINDS.boost.slice(6),
  ],
  ignite: [...KINDS.ignite.slice(0, 3), bubbles({ rate: 3, back: [4, 20], cone: 12 })],
  shock: [
    { ...KINDS.shock[0], life: [0.7, 0.7], size: [1.5, 7], alpha: 0.55 },
    {
      ...KINDS.shock[1],
      rate: 1.2,
      life: [0.6, 1.2],
      size: [0.4, 2.2],
      apex: null,
      rise: [0.2, 1.6],
      grav: 0.03,
      alpha: 0.5,
    },
    bubbles({ rate: 0.8, out: [3, 8], rise: [0.5, 2] }),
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
  WATER = compile(WET)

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

// Straight alpha in, premultiplied by the browser on upload.
function paintAtlas() {
  const g = makeCanvas(CELL * GRID, CELL * GRID),
    rnd = random(77),
    R = CELL / 2 // seeded: always the same art
  const cell = (i, fn) => {
    g.save()
    g.beginPath()
    g.rect((i % GRID) * CELL + 1, ((i / GRID) | 0) * CELL + 1, CELL - 2, CELL - 2)
    g.clip()
    g.translate(((i % GRID) + 0.5) * CELL, (((i / GRID) | 0) + 0.5) * CELL)
    fn(i)
    g.restore()
  }
  const poly = (pts, c) => {
    g.fillStyle = c
    g.beginPath()
    for (const [x, y] of pts) g.lineTo(x, y)
    g.fill()
  }
  const radial = (r, stops) => {
    const f = g.createRadialGradient(0, 0, 0, 0, 0, r)
    for (const [t, a] of stops) f.addColorStop(t, `rgba(255,255,255,${a})`)
    g.fillStyle = f
    g.fillRect(-R, -R, CELL, CELL)
  }
  // Angular flakes with one sunlit facet and one in shade.
  for (let i = 0; i < 4; i++)
    cell(i, () => {
      const long = i < 2 ? 1 : 0.62,
        k = i < 2 ? 7 : 5,
        pts = []
      for (let j = 0; j < k; j++) {
        const a = (j * TAU) / k + rnd() * 0.5,
          r = R * (0.68 + 0.28 * rnd())
        pts.push([Math.cos(a) * r * long, Math.sin(a) * r])
      }
      poly(pts, '#8d8d8d')
      const c = [-R * 0.1, -R * 0.12]
      for (let j = 0; j < k; j++) {
        const p = pts[j],
          q = pts[(j + 1) % k],
          d = -(p[0] + q[0]) * 0.5 - (p[1] + q[1]) * 0.9
        const s = Math.round(clamp(150 + (d / R) * 75, 62, 255))
        poly([c, p, q], `rgb(${s},${s},${s})`)
      }
    })
  // A thin sheet of separate grains, drawn out along the line of flight. Dense in
  // the middle, open at the rim.
  for (let i = SHEET; i < SHEET + 2; i++)
    cell(i, () => {
      radial(R * 0.85, [
        [0, 0.36],
        [0.35, 0.2],
        [0.7, 0.05],
        [1, 0],
      ])
      for (let j = 0; j < 760; j++) {
        const a = rnd() * TAU,
          r = R * 0.9 * Math.pow(rnd(), 0.6),
          s = 0.6 + 1.1 * rnd() * rnd()
        const v = ((rnd() < 0.3 ? 70 : 165) + 90 * rnd()) | 0
        g.fillStyle = `rgba(${v},${v},${v},${(0.35 + 0.65 * rnd()) * (1 - (0.55 * r) / R)})`
        g.fillRect(Math.cos(a) * r, Math.sin(a) * r, s, s * (2 + 5 * rnd()))
      }
    })
  // From here on, glow cells. The shader squares their alpha, then the sRGB curve
  // widens them again, so falloffs are steeper than they should look.
  cell(STREAK, () => {
    for (let y = -R; y < R; y++) {
      const t = (y + R) / CELL,
        w = R * 0.62 * Math.pow(1 - t, 0.7) * Math.min(1, t * 9)
      const f = g.createLinearGradient(-w - 0.01, 0, w + 0.01, 0),
        a = Math.pow(1 - t, 1.3)
      f.addColorStop(0, '#fff0')
      f.addColorStop(0.5, `rgba(255,255,255,${a})`)
      f.addColorStop(1, '#fff0')
      g.fillStyle = f
      g.fillRect(-w, y, w * 2, 1)
    }
  })
  const steep = (k) => Array.from({ length: 12 }, (_, i) => [i / 11, Math.pow(1 - i / 11, k)])
  cell(GLOW, () => radial(R, steep(2)))
  cell(FLARE, () => {
    radial(R, steep(3))
    g.globalCompositeOperation = 'lighter'
    for (const [sx, sy, a] of [
      [1, 0.035, 0.55],
      [0.035, 0.5, 0.25],
    ]) {
      g.save()
      g.scale(sx, sy)
      g.globalAlpha = a
      radial(R, steep(2))
      g.restore()
    }
  })
  cell(PLUME, () => {
    radial(R, steep(1.5))
    g.globalCompositeOperation = 'destination-out'
    for (let j = 0; j < 26; j++) {
      g.fillStyle = `rgba(0,0,0,${0.05 + 0.13 * rnd()})`
      g.beginPath()
      g.ellipse((rnd() - 0.5) * CELL, (rnd() - 0.5) * CELL, 2 + 4 * rnd(), R * (0.4 + 0.5 * rnd()), 0, 0, TAU)
      g.fill()
    }
  })
  cell(RING, () => {
    // Rays of uneven length behind a thin, hard leading edge.
    for (let j = 0; j < 420; j++) {
      const a = (j * TAU) / 420 + rnd() * 0.02,
        q = 0.55 + 0.45 * Math.sin(j * 0.9) * Math.sin(j * 0.37)
      const r1 = R * (0.86 + 0.12 * rnd()),
        r0 = R * (0.78 - 0.34 * rnd() * q),
        f = g.createLinearGradient(r0, 0, r1, 0)
      const v = ((rnd() < 0.35 ? 70 : 175) + 80 * rnd()) | 0
      f.addColorStop(0, `rgba(${v},${v},${v},0)`)
      f.addColorStop(0.85, `rgba(${v},${v},${v},${0.25 + 0.6 * rnd()})`)
      f.addColorStop(1, `rgba(${v},${v},${v},0)`)
      g.save()
      g.rotate(a)
      g.fillStyle = f
      g.fillRect(r0, -0.9, r1 - r0, 1.8)
      g.restore()
    }
  })
  for (let i = ARC; i < ARC + 2; i++)
    cell(i, () => {
      const bolt = (x, y, a, len, w) => {
        while (len > 0 && w > 0.5) {
          const s = 6 + 7 * rnd(),
            b = a + (rnd() - 0.5) * 1.9,
            u = x + Math.cos(b) * s,
            v = y + Math.sin(b) * s
          for (const [k, o] of [
            [3.6, 0.1],
            [1, 1],
          ]) {
            g.strokeStyle = `rgba(255,255,255,${o})`
            g.lineWidth = w * k
            g.beginPath()
            g.moveTo(x, y)
            g.lineTo(u, v)
            g.stroke()
          }
          if (rnd() < 0.2) bolt(u, v, b + (rnd() < 0.5 ? 1 : -1), len * 0.45, w * 0.6)
          x = u
          y = v
          len -= s
          w *= 0.94
        }
      }
      bolt(0, R * 0.86, -TAU / 4, R * 1.5, 3)
    })
  cell(EMBER, () =>
    radial(R * 0.9, [
      [0, 1],
      [0.22, 1],
      [0.36, 0.25],
      [0.7, 0.04],
      [1, 0],
    ])
  )
  // Small and glassy: faint body, lit rim, one glint.
  cell(BUBBLE, () => {
    radial(R * 0.8, [
      [0, 0.1],
      [0.7, 0.2],
      [0.88, 0.8],
      [1, 0],
    ])
    g.translate(-R * 0.25, -R * 0.28)
    radial(R * 0.3, [
      [0, 1],
      [0.4, 0.8],
      [1, 0],
    ])
  })
  const tex = new T.CanvasTexture(g.canvas)
  tex.premultiplyAlpha = true
  tex.flipY = false
  tex.anisotropy = 2
  return tex
}

const VERT = `
attribute vec4 A,B,C;attribute vec3 D;   // xyz size | stretch rotation | rgba | cell flat ground
varying vec4 tint;varying vec2 uv0;varying float high;
#include <fog_pars_vertex>
void main(){
  vec2 q=position.xy;float size=A.w,fade=1.;
  vec4 mvPosition=viewMatrix*vec4(A.xyz,1.);
  float depth=-mvPosition.z;
  // Never smaller than about 1.3 px at 720p. Dim instead, so grains don't twinkle.
  float px=depth*2.6/(720.*projectionMatrix[1][1]);
  if(size<px){fade=size/px;size=px;}
  vec2 r=vec2(sin(B.w),cos(B.w));
  high=1.;
  if(D.y>.5){
    vec2 p=(r*q.y+vec2(r.y,-r.x)*q.x)*size;
    mvPosition=viewMatrix*vec4(A.xyz+vec3(p.x,p.x*B.x+p.y*B.y+.05,p.y),1.);
  }else{
    vec3 e=normalize(mvPosition.xyz),d=mat3(viewMatrix)*B.xyz;
    d-=e*dot(d,e);
    float l=length(d.xy);
    if(l>1e-4)r=d.xy/l;
    vec3 o=vec3(r*q.y*(size+l)+vec2(r.y,-r.x)*q.x*size-d.xy*.5,0.);
    high=(A.y+dot(o,viewMatrix[1].xyz)-D.z)/size;
    mvPosition.xyz+=o;
    fade*=mix(1.,sqrt(size/(size+l)),SMEAR);
  }
  // Gone before it can cover the lens.
  fade*=smoothstep(NEAR,depth);
  tint=vec4(C.rgb,C.a*fade);
  uv0=(vec2(mod(D.x,4.),floor(D.x/4.))+vec2(.5+q.x,.5-q.y)*.984+.008)*.25;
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
uniform sampler2D map;
varying vec4 tint;varying vec2 uv0;varying float high;
#include <fog_pars_fragment>
void main(){
  vec4 t=texture2D(map,uv0);
  ${FOG}
  float a=t.a*tint.a;
  #ifdef GLOW
  a*=t.a*(1.-fog);          // the atlas holds square roots, so faint rims don't band
  if(a<.0004)discard;
  gl_FragColor=vec4(tint.rgb*a,1.);
  #include <colorspace_fragment>
  // A little cover keeps a glow's colour over Europa's white ice.
  gl_FragColor.a=min(1.,a)*.45;
  #else
  a*=clamp(high*3.+.6,0.,1.);
  if(a<.01)discard;
  vec3 c=t.rgb/max(t.a,.01)*tint.rgb;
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
const quad = new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0])

// Live particles stay packed at the front of one array: x y z | vx vy vz |
// age life size rotation | r g b | ground slopeX slopeZ | layer
const N = 17,
  OUT = 15
class Pool {
  constructor(scene, max, map, add) {
    this.max = max
    this.n = 0
    this.next = 0
    this.cold = true
    this.p = new Float32Array(max * N)
    this.out = new Float32Array(max * OUT)
    const buf = (this.buf = new T.InstancedInterleavedBuffer(this.out, OUT).setUsage(T.DynamicDrawUsage))
    const g = (this.geo = new T.InstancedBufferGeometry())
    g.setAttribute('position', new T.BufferAttribute(quad, 3))
    g.setIndex([0, 1, 2, 0, 2, 3])
    for (const [k, s, o] of [
      ['A', 4, 0],
      ['B', 4, 4],
      ['C', 4, 8],
      ['D', 3, 12],
    ])
      g.setAttribute(k, new T.InterleavedBufferAttribute(buf, s, o))
    this.range = { start: 0, count: 0 }
    this.mat = new T.ShaderMaterial({
      ...blend,
      uniforms: uniforms({ map: { value: map } }),
      defines: { SMEAR: add ? '.0' : '.5', NEAR: add ? '1.6,5.' : '1.8,4.6', ...(add && { GLOW: 1 }) },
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
      if (drag && l.drag) {
        const f = 1 / (1 + l.drag * dt)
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
    for (let i = 0, o = 0; i < this.n; i++, o += N) {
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
      q[k + 7] = p[o + 9] + l.spin * p[o + 6]
      const c = l.cool
      q[k + 8] = p[o + 10] * (c ? 1 + (c[0] - 1) * t : 1)
      q[k + 9] = p[o + 11] * (c ? 1 + (c[1] - 1) * t : 1)
      q[k + 10] = p[o + 12] * (c ? 1 + (c[2] - 1) * t : 1)
      q[k + 11] = l.alpha * Math.pow(1 - t, l.fade) * (t < l.fadeIn ? t / l.fadeIn : 1)
      q[k + 12] = l.cell + (((p[o + 9] * 9) | 0) % l.cells)
      q[k + 13] = l.flat
      q[k + 14] = p[o + 14]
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
  dispose() {
    this.mesh.removeFromParent()
    this.geo.dispose()
    this.mat.dispose()
  }
}

// One shared ring of quads. A segment is written while its wheel rolls over it
// and never again; the shader ages it, so old marks cost no CPU.
const SEG = 0.9,
  SKID_LIFE = 5,
  V = 7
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
    g.setIndex(new T.BufferAttribute(index, 1))
    g.setDrawRange(0, 0)
    this.range = { start: 0, count: 0 }
    this.mat = new T.ShaderMaterial({
      ...blend,
      uniforms: uniforms({
        time: { value: 0 },
        color: { value: new T.Color() },
        edge: { value: new T.Color() },
      }),
      vertexShader: `attribute vec4 B;uniform float time;varying vec4 v;
        #include <fog_pars_vertex>
        void main(){
          v=vec4(B.xy,B.w,clamp(1.-(time-B.z)/${SKID_LIFE.toFixed(1)},0.,1.));
          vec4 mvPosition=viewMatrix*vec4(position,1.);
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
          float a=e*g*n*v.z*min(1.,v.w*1.6)*.85*(1.-fog);
          if(a<.01)discard;
          gl_FragColor=vec4(mix(color,edge,smoothstep(.4,.7,abs(v.x))),1.);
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
    d[o] = x
    d[o + 1] = y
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
    const power = clamp(+on)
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
    const slope = this.slope?.(x, z, -uz, ux) ?? 0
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
export class Effects {
  constructor(scene) {
    this.map = paintAtlas()
    this.skids = new Skids(scene, 1536)
    this.grit = new Pool(scene, 4096, this.map, false)
    this.glow = new Pool(scene, 1024, this.map, true)
    this.terrain = null
    this.gravityScale = 5
    this.sun = [-0.78, 0.62]
    this.skids.slope = (x, z, ux, uz) =>
      this.terrain ? (this.terrain(x + ux, z + uz) - this.terrain(x - ux, z - uz)) / 2 : 0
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
    this.colors = { grit: linear(e.grit), sheet: linear(e.sheet), ember: e.ember }
    this.gravity = e.gravity
    this.drag = e.water ?? 0
    this.embers = e.embers ?? 1
    this.kinds = e.water ? WATER : DRY
    const u = this.skids.mat.uniforms
    u.color.value.set(e.skid)
    u.edge.value.set(e.rut ?? e.skid)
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
    const gx = f ? (f(x + 1, z) - f(x - 1, z)) / 2 : 0,
      gz = f ? (f(x, z + 1) - f(x, z - 1)) / 2 : 0
    const step = clamp(Math.round(level), 1, 3) - 1
    const fast = Math.hypot(vx, vz) / 38 - 1
    if (kind === 'ember') n *= this.embers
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
            : this.colors[l.color]
      for (let k = l.once || Math.floor(n * l.rate + r()); k > 0; k--) {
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
        p[o + 8] = grow * (l.once ? 0.92 + 0.16 * r() : 0.7 + 0.6 * r())
        p[o + 9] = l.cell === FLARE ? 0 : r() * TAU
        const c = table[charge || l.color === 'pickup' ? step : (r() * table.length) | 0],
          b = l.add ? 1 : (0.8 + 0.3 * r()) * (1 + 0.3 * lit)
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
  }
  clear() {
    this.grit.n = this.glow.n = 0
    this.skids.clear()
    this.time = 0
    this.since = 0
    this.pan.set(0, 0, 0)
    this.eye.set(1e9, 0, 0)
  }
  dispose() {
    this.grit.dispose()
    this.glow.dispose()
    this.skids.dispose()
    this.map.dispose()
  }
}
