// Io builds like a foundry: cast tusks that sweep in from a wide stance, bowed box beams, heavy orange heads, fat bent necks
// and chimneys, soot at the foot. Orange marks what turns, lifts or hangs over the road; the rest is black iron, bare rust or sulfur. Every building has one shape nobody else has: the wheel, the still, the hood, the hook.
//
// Same frame as in landmarks.js: origin on the ground, +x away from the road, y up. k is its Kit, L its texture layers.
import { lerp, PI, TAU } from './mesh.js'

const { sin, cos, min, max } = Math
const DEEP = 12
const shuttle = (t, period, ph = 0) => {
  const s = (a, b, x) => {
      x = min(1, max(0, (x - a) / (b - a)))
      return x * x * (3 - 2 * x)
    },
    u = (((t / period + ph) % 1) + 1) % 1
  return s(0.06, 0.46, u) - s(0.56, 0.96, u)
}
// Mouth of a chimney: a sooty collar at the end of a pipe that arrives in direction d
const mouth = (k, p, d, r, L) =>
  k.beam(
    [p[0] - d[0] * r * 0.8, p[1] - d[1] * r * 0.8, p[2] - d[2] * r * 0.8],
    [p[0] + d[0] * r * 0.3, p[1] + d[1] * r * 0.3, p[2] + d[2] * r * 0.3],
    r * 2.3,
    0x201c1c,
    { layer: L.PLATE, k: 8 }
  )

// Derrick over an open vent, with the winding wheel out on one side like a pit head. A crucible dips into the melt and comes up glowing.
export function tap(k, o, P, L) {
  const { PLATE, WINDOW, STONE, HAZARD, TILE, MACHINE, STEEL, GLOW, GRATE } = L,
    H = 33,
    Y = 8.6
  for (const s of [-1, 1])
    for (const q of [-1, 1]) {
      const g = k.foot(s * 8, q * 8, 3.4, 0.5),
        at = (y) => 2.1 + 5.9 * (1 - min(1, (y - g) / (H - g))) ** 1.6,
        row = (y, w, ...c) => [y, w, w, c[0], c[1], s * at(y), q * at(y)]
      k.stack(
        [0, 0, 0],
        [
          row(g - 0.1, 3.1),
          row(g + 2, 2.8, P.cast),
          row(g + 2, 2.3),
          row(Y, 2.05, P.iron),
          row(14, 1.8),
          row(20, 1.6),
          row(26, 1.45),
          row(H, 1.4),
        ]
      )
    }
  // Bowl between the tusks: scorched skirt, dark belt, a deck with a hole for the crucible
  k.at([0, 0, 0], [0, PI / 8, 0], () => {
    k.lathe(
      [0, 0, 0],
      [
        [Y - 3.6, 3.1, P.dark, TILE],
        [Y - 3.9, 6],
        [Y - 1.1, 8.2, P.main, TILE],
        [Y - 1.1, 8.8, P.dark, PLATE],
        [Y + 0.1, 8.8, 0xffffff, HAZARD],
        [Y + 0.1, 3.1, 0x6d6a66, GRATE],
        [Y - 3.6, 3.1, P.dark, PLATE],
      ],
      8
    )
    k.lathe(
      [0, 0, 0],
      [
        [18.6, 4, P.dark, PLATE],
        [18.9, 5.7],
        [20.9, 5.5, P.bare],
        [21.2, 3.8, P.bare],
      ],
      8
    )
    for (let i = 0; i < 8; i++) {
      const a = (i * PI) / 4,
        b = a + PI / 4
      k.beam([sin(a) * 8.6, Y + 1.2, cos(a) * 8.6], [sin(b) * 8.6, Y + 1.2, cos(b) * 8.6], 0.13, 0xc9952c, {
        k: 3,
      })
    }
  })
  // Crown and wheel. The rope runs over the rim, so the wheel sits off centre and a long strut holds against its pull
  k.stack(
    [0, 0, 0],
    [
      [H - 1.4, 5.2, 5.2],
      [H, 6.2, 5.8, P.dark],
      [H, 6.8, 6.4],
      [H + 2.6, 7.6, 6.6, P.head, PLATE, 0.5],
      [H + 3.6, 5.6, 5, P.head, PLATE, 0.6],
    ]
  )
  const W = 3.9,
    wy = H + 5.4
  for (const z of [-1.25, 1.25])
    k.at([0, 0, z], [0, PI / 2, 0], () =>
      k.cut(
        [
          [-1.6, H + 2.4],
          [6.6, H + 2.4],
          [6.4, wy - 0.5],
          [5.1, wy + 1.3],
          [2.8, wy + 1.3],
          [1, wy - 0.4],
        ],
        -0.24,
        0.24,
        P.iron
      )
    )
  k.move(
    [W, wy, 0],
    (t, m) => m.makeRotationZ((-(H - 6.4) * (1 - shuttle(t, 26, o.seed * 0.31))) / W),
    () => k.wheel([0, 0, 0], W + 0.3, 1.5, P.iron, { spokes: 5, rim: P.main, k: 14 })
  )
  {
    const g = k.foot(15, 0, 3, 0.5)
    k.tusk([15, g - 0.1, 0], [6.2, H + 1.6, 0], 2, 1.3, P.iron, { n: 3, bow: [-1.3, 0], shoe: P.cast })
  }
  k.beam([0, H + 3.4, 0], [0, H + 13, 0], 0.34, P.steel)
  k.lamp([0, H + 13.4, 0], P.beacon, 3.4, [0.45, o.seed * 0.3])
  for (const y of [17.6, 27]) k.lamp([2.4, y, 4.4 - y * 0.05], P.lamp, 1.7)
  // Winch cabin that hangs out over the edge of the deck
  k.stack(
    [-6.2, 0, -0.6],
    [
      [Y - 1.5, 2.8, 4.6],
      [Y + 0.4, 4.4, 6.6, P.dark],
      [Y + 1.2, 4.6, 6.8, P.iron],
      [Y + 3.8, 4.9, 7, P.main, WINDOW],
      [Y + 3.8, 6, 8.2],
      [Y + 4.6, 5.8, 8, P.bare, PLATE],
      [Y + 5.6, 3.4, 5.4, P.iron, PLATE],
    ]
  )
  k.lamp([-8.6, Y + 3.4, -0.6], P.lamp, 1.5)
  k.stack(
    [5.6, 0, 2.4],
    [
      [Y, 3.8, 4.8],
      [Y + 2.8, 3.4, 4.4, P.main, MACHINE],
      [Y + 3.6, 2.4, 3.2, P.cast, PLATE],
    ]
  )
  // The vent and the crucible
  k.lathe(
    [0, 0, 0],
    [
      [-DEEP, 8, P.dark, STONE],
      [0.9, 7.6],
      [0.9, 6.4],
      [0.2, 6.3],
    ],
    16
  )
  k.hot(0, 0, 6.5, 0.55)
  k.light([0, 3, 0], P.hot, 24, 2.4, 0.35, 20)
  k.lamp([0, 2.2, 0], P.hot, 12)
  k.move(
    [0, H - 1, 0],
    (t, m) => m.makeTranslation(0, -(H - 6.4) * (1 - shuttle(t, 26, o.seed * 0.31)), 0),
    () => {
      k.box([0, 1.6, 0], [1.9, 1.9, 1.3], 0xffffff, HAZARD)
      k.lathe(
        [0, -1.4, 0],
        [
          [-2.9, 1.2, P.dark, TILE],
          [-2.1, 2],
          [0.6, 2.4],
          [0.9, 2.4, P.steel],
          [0.9, 2],
          [0.3, 1.9, 0xff8a20, GLOW],
          [0.3, 0],
        ],
        12
      )
      for (const x of [-1, 1]) k.beam([x * 0.5, 1.4, 0], [x * 2.2, -0.8, 0], 0.24, P.steel)
      k.lamp([0, -1.2, 0], P.hot, 5)
    }
  )
  k.beam([0, Y - 3, 0], [0, wy, 0], 0.13, 0x19191b, { k: 3 })
  // Runner that carries melt to the settling pan, on two squat piers
  const z = o.f * -16
  k.stack(
    [2, 0, z],
    [
      [2.7, 3, 15.6],
      [3.4, 3.6, 16.4, P.dark, TILE],
      [4.5, 3.8, 16.6, P.main, TILE],
    ],
    { open: true }
  )
  k.box([2, 4.1, z], [2.6, 0.5, 16], 0xff6a12, GLOW)
  for (const s of [-1, 1])
    k.quad(
      [2 + s * 1.9, 4.5, z + s * 8.3],
      [2 + s * 1.9, 4.5, z - s * 8.3],
      [2 + s * 1.3, 4.4, z - s * 8.3],
      [2 + s * 1.3, 4.4, z + s * 8.3],
      P.main,
      PLATE,
      undefined,
      undefined,
      1.6,
      1.2
    )
  for (const j of [-6, 6]) {
    k.plinth(2, 2.9, z + j, 2.8, 1.8)
    k.stub(2, z + j, 1.5)
  }
  k.lathe(
    [2, 0, z * 1.5],
    [
      [-DEEP, 3.2, P.main, TILE],
      [2.4, 4],
      [2.4, 4.4],
      [3.4, 4.4, P.bare, PLATE],
      [3.4, 3.5],
      [2.8, 3.4, 0xff7a18, GLOW],
      [2.8, 0],
    ],
    14
  )
  k.stub(2, z * 1.5, 4)
  k.lamp([2, 3.8, z * 1.5], P.hot, 6)
}

// Sulfur works. A still as big as a house bends its neck over into the condenser, and four fins get rid of the heat.
export function refinery(k, o, P, L) {
  const { PLATE, RIB, WINDOW, STONE, TILE, MACHINE, STEEL, GLOW } = L,
    X = 16,
    Z = -14,
    C = [15, 11]
  k.lathe(
    [X, 0, Z],
    [
      [-DEEP, 10.4, 0x857c72, STONE],
      [1, 10.2],
      [1, 9.2, P.dark, PLATE],
      [7.6, 9.7, P.iron],
      [7.6, 10.5, P.dark],
      [9.2, 10.4, P.sulfur],
      [9.2, 9.5, P.dark],
      [10.2, 9.5],
      [14.4, 10.6, P.copper],
      [18.6, 9.8],
      [22.4, 7.6],
      [25.4, 5],
      [27.4, 3.9],
      [27.4, 4.9, P.dark],
      [29, 4.8, P.sulfur],
      [29, 3, P.dark],
    ],
    18
  )
  for (let i = 0; i < 7; i++) {
    // fire doors under hoods, tusks between them
    const a = PI + ((i - 1) * TAU) / 7
    k.at([X, 0, Z], [0, a, 0], () => {
      k.box([0, 4.1, 9.3], [2.5, 3, 0.5], 0xff7a22, GLOW)
      k.box([0, 4.1, 9.6], [0.3, 3.2, 0.3], 0x201c1c, STEEL)
      k.box([0, 6.2, 9.9], [3.6, 0.7, 1.9], P.iron, PLATE)
    })
    const b = a + PI / 7,
      q = [X + sin(b) * 11.6, Z + cos(b) * 11.6]
    k.stack(
      [0, 0, 0],
      [
        [-4, 2.6, 2.6, 0x857c72, STONE, ...q],
        [1.8, 2.4, 2.4, P.cast, PLATE, ...q],
        [1.8, 1.8, 1.8, P.iron, PLATE, ...q],
        [9, 1.4, 1.4, P.iron, PLATE, X + sin(b) * 10.2, Z + cos(b) * 10.2],
      ]
    )
  }
  k.light([X - 13, 4, Z], P.hot, 18, 1.3, 0.3, 14)
  k.light([X, 4, Z + 13], P.hot, 16, 1, 0.3, 10)
  k.stub(X, Z, 11.6)
  // The neck
  k.pipe(
    [
      [X, 28.4, Z],
      [X, 43, Z],
      [C[0], 43, C[1]],
      [C[0], 24, C[1]],
    ],
    3.3,
    P.copper,
    { k: 10, r1: 1.9, bend: 8.5, layer: PLATE, flange: 7 }
  )
  k.stack(
    [X - 0.4, 0, -3.4],
    [
      [0, 3, 3],
      [2, 2.8, 2.8, P.cast],
      [2, 2, 2],
      [22, 1.4, 1.4, P.iron],
      [37.6, 1.6, 1.6],
      [37.6, 3, 3],
      [39.2, 3.6, 3.6, P.cast],
    ]
  )
  k.stub(X - 0.4, -3.4, 2)
  // Condenser: three fat cooling belts, a cone below
  const [cx, cz] = C
  k.lathe(
    [cx, 0, cz],
    [
      [3.4, 1, P.dark, PLATE],
      [4.4, 1.6],
      [7.4, 5, P.iron],
      [11, 5.3, P.main],
      [11, 6.3, P.dark],
      [12.6, 6.2, P.sulfur],
      [12.6, 5.3, P.dark],
      [15.4, 5.3, P.main],
      [15.4, 6.3, P.dark],
      [17, 6.2, P.sulfur],
      [17, 5.3, P.dark],
      [19.8, 5.2, P.main],
      [19.8, 6.1, P.dark],
      [21.2, 6, P.sulfur],
      [21.2, 5, P.dark],
      [23.6, 3, P.iron],
      [24.4, 2.6, P.dark],
    ],
    16
  )
  for (let i = 0; i < 4; i++) {
    const a = ((i + 0.5) * PI) / 2,
      s = sin(a),
      c = cos(a),
      g = k.foot(cx + s * 6.6, cz + c * 6.6, 2.6)
    k.tusk([cx + s * 6.6, g - 0.1, cz + c * 6.6], [cx + s * 5.3, 11, cz + c * 5.3], 1.8, 1.3, P.iron, {
      n: 2,
      shoe: P.cast,
    })
  }
  k.lamp([cx - 6.4, 18.4, cz], P.lamp, 1.8)
  k.stub(cx, cz, 7)
  k.pipe(
    [
      [cx, 3.8, cz],
      [cx, 2.2, cz],
      [cx - 7, 2.2, cz],
      [cx - 7, 2.2, cz + 13],
    ],
    0.8,
    P.main,
    { flange: 4 }
  )
  // Name board between two tusks
  for (const z of [-3.4, 7.4]) {
    const g = k.foot(4.6, z, 2.4)
    k.tusk([4.6, g - 0.1, z], [4.2, 15.8, z], 1.5, 1.1, P.iron, { n: 2, shoe: P.cast })
  }
  k.stack(
    [4.3, 0, 2],
    [
      [10.6, 1, 14.6],
      [11.2, 1.5, 15.8, P.dark],
      [15.2, 1.5, 15.8, P.iron],
      [16.4, 1, 13, P.head],
    ]
  )
  k.sign([3.35, 13.2, 2], 15, 0, -PI / 2)
  for (const z of [-2, 2, 6]) k.lamp([2.9, 15.9, z], P.lamp, 1.4)
  // Heat fins, swept back like sails. They run dull red at the root: in a vacuum waste heat has nowhere else to go
  for (let i = 0; i < 4; i++)
    k.at([29, 0, -4 + i * 8], [0, 0.32, 0], () => {
      k.stack(
        [0, 0, 0],
        [
          [-6, 3.4, 5, 0x857c72, STONE],
          [1, 3.2, 4.8],
          [1, 2.6, 4],
          [5.6, 1.8, 8, P.iron, PLATE],
          [5.6, 2.3, 9],
          [6.6, 2.1, 8.6, P.bare],
        ]
      )
      const e = (j) => [-3.9 + (j / 5) ** 1.5 * 4.2, 4 - (j / 5) ** 2 * 0.6],
        y = (j) => 6.6 + j * 3.5
      for (let j = 0; j < 5; j++) {
        const [a, b] = e(j),
          [c, d] = e(j + 1)
        k.sheet(
          [0, y(j), b],
          [0, y(j), a],
          [0, y(j + 1) - 0.25, c],
          [0, y(j + 1) - 0.25, d],
          [0xc93c0c, 0x7a1f07, 0x3a0f07, 0x5a443e, 0x463c3c][j],
          j < 3 ? GLOW : RIB,
          8,
          3.4
        )
        k.beam([0, y(j), a], [0, y(j + 1), c], 0.5, P.iron)
        if (j & 1) k.beam([0, y(j) - 0.1, a], [0, y(j) - 0.1, b], 0.36, P.iron)
      }
    })
  // Chimney with a bent head
  k.lathe(
    [29, 0, -21],
    [
      [-DEEP, 4.4, 0x857c72, STONE],
      [1.4, 4.2],
      [1.4, 3.4, P.dark, PLATE],
      [4, 3, P.bare],
      [4, 2.6, P.dark],
      [5, 2.6],
    ],
    12
  )
  k.pipe(
    [
      [29, 4.8, -21],
      [29, 33, -21],
      [27, 39.5, -14.5],
    ],
    2.5,
    P.iron,
    { k: 9, r1: 1.7, bend: 7, layer: PLATE, flange: 8 }
  )
  mouth(k, [27, 39.5, -14.5], [-0.21, 0.68, 0.7], 1.8, L)
  k.stub(29, -21, 4.4)
  for (let i = 0; i < 5; i++) k.steam([26.7, 40.4, -13.6], [-0.4, 1.2, 1.1], 3.4)
  // Control house, pipes to it along the front, drums of sulfur
  k.block([14.2, 0, 31], [14, 9, 12], P.main, WINDOW, { trim: P.bare, roof: 1.2 })
  k.stub(10, 31, 7)
  k.pipe(
    [
      [6, 3.2, -19],
      [3.6, 3.2, -19],
      [3.6, 3.2, 27],
      [8, 3.2, 27],
    ],
    0.62,
    P.main,
    { flange: 7 }
  )
  k.pipe(
    [
      [7.5, 5, -9],
      [4.4, 5, -9],
      [4.4, 5, -5],
      [4.4, -DEEP, -5],
    ],
    0.42,
    P.copper,
    { flange: 6 }
  )
  for (const [x, z] of [
    [7.4, -1],
    [8.6, 2.2],
    [6.9, 4.6],
  ])
    k.lathe(
      [x, k.low(x, z, 2) - 0.1, z],
      [
        [0, 1.3, P.dark, STEEL],
        [0.3, 1.5, 0xb58a2c, RIB],
        [2.6, 1.5],
        [2.9, 1.3, P.dark, STEEL],
        [2.9, 0],
      ],
      10
    )
  k.lamp([X, 45.8, Z + 3], P.beacon, 3, [0.6, 0.4])
  k.beam([X, 42, Z + 3], [X, 45.6, Z + 3], 0.3, P.steel)
  k.light([8, 9, 16], P.lamp, 26, 0.9, 0, 20)
  k.light([27, 8, 6], 0xff4a14, 26, 1.3, 0.12, 18)
}

// Crusher house at the end of the slag conveyor, x metres along it: narrow waist, heavy head, a hood that swallows the belt.
export function crusher(k, X, P, L) {
  const { PLATE, RIB, WINDOW, STONE, HAZARD, MACHINE, STEEL, GLOW } = L
  k.stack(
    [X, 0, 0],
    [
      [-DEEP, 17, 17, 0x857c72, STONE],
      [1.2, 16.6, 16.6],
      [1.2, 15.2, 15.2],
      [3.6, 14.8, 14.8, P.cast, PLATE],
      [3.6, 13.8, 13.8],
      [9, 11.6, 11.8, P.iron, RIB],
      [13.4, 10.6, 11],
      [13.4, 11.8, 12.2],
      [15, 11.8, 12.2, P.dark, PLATE],
      [15, 10.8, 11.2],
      [20.2, 14.2, 15, P.main, RIB],
      [20.2, 15.6, 16.4],
      [22, 15.6, 16.4, P.head, PLATE],
      [22, 14.8, 15.6],
      [25.6, 14.8, 15.6, P.main, WINDOW],
      [30, 14.6, 15.4, P.main, PLATE],
      [30, 16.6, 17.4],
      [31.6, 16.6, 17.4, P.bare, PLATE],
      [35.6, 10.4, 11.4, P.iron, RIB, -1.6],
      [35.6, 6.4, 8, P.iron, RIB, -1.6],
      [38.2, 5.6, 7.2, P.dark, MACHINE, -1.6],
    ]
  )
  for (const s of [-1, 1])
    for (const q of [-1, 1])
      k.tusk([X + s * 8.3, 0.6, q * 8.3], [X + s * 6.7, 20.4, q * 7.1], 2.5, 1.7, P.iron, {
        bow: [-s * 2.1, -q * 2],
        n: 4,
        shoe: P.cast,
      })
  // The hood, with the heat of the slag behind it
  k.stack(
    [X - 9.4, 0, 0],
    [
      [22.8, 3, 6],
      [24.2, 5.2, 8, P.dark],
      [30.6, 5.6, 8.4, P.iron],
      [30.6, 6.4, 9.2],
      [31.8, 6, 8.8, P.cast],
      [33.6, 3, 6.4, P.iron],
    ]
  )
  k.quad(
    [X - 12.32, 25.6, -2.7],
    [X - 12.32, 25.6, 2.7],
    [X - 12.3, 30, 2.4],
    [X - 12.3, 30, -2.4],
    0xff7a24,
    GLOW
  )
  k.box([X - 12.4, 25, 0], [0.4, 1.1, 7.4], 0xffffff, HAZARD)
  k.lamp([X - 12.8, 28, 0], P.hot, 7)
  // Two bent chimneys
  for (const [x, z, h, r] of [
    [3.6, 3.9, 8.6, 2.3],
    [3.9, -3.8, 5, 1.7],
  ]) {
    const e = [X + x + 3.6, 33 + h + 3.4, z]
    k.pipe([[X + x, 31, z], [X + x, 33 + h, z], e], r, P.iron, {
      k: 8,
      r1: r * 0.8,
      bend: 4,
      layer: PLATE,
      flange: 5,
    })
    mouth(k, e, [0.727, 0.687, 0], r * 0.9, L)
    for (let i = 0; i < 3; i++) k.steam([e[0] + 1, e[1] + 0.8, z], [1.3, 1, 0.2], r * 1.7)
  }
  for (const s of [-1, 1]) k.sign([X, 28, s * 7.95], 11, 3, s > 0 ? 0 : PI)
  // Door at the foot, a lit gallery round the waist
  {
    const g = -k.low(X + 9.4, 2, 1, 5, -1)
    k.stack(
      [X + 7.8, 0, 2],
      [
        [g - 2, 3, 8],
        [g + 4.6, 2.6, 7.6, P.iron],
        [g + 4.6, 3.6, 8.6],
        [g + 5.8, 3, 8, P.bare],
      ]
    )
    k.box([X + 9.2, g + 2, 2], [0.4, 4, 5], 0xffb870, GLOW)
    k.box([X + 9.4, g + 2, 2], [0.2, 4.2, 0.4], P.dark, STEEL)
    k.lamp([X + 10, g + 5, 2], P.lamp, 2)
    k.light([X + 11, g + 4, 2], P.lamp, 15, 1.1, 0, 8)
  }
  k.walk([X + 7, 15.2, -7.2], [X + 7, 15.2, 7.2], 1.8, P.steel, 2)
  k.walk([X - 7, 15.2, 7.2], [X + 7, 15.2, 7.2], 1.8, P.steel, 2)
  k.ladder([X + 7.6, 1.2, -5], 14, PI / 2)
  for (const [x, z] of [
    [7.8, -4],
    [7.8, 5],
    [-4, 8],
  ])
    k.lamp([X + x, 17.8, z], P.lamp, 1.6)
  k.lamp([X - 1.6, 41.4, 0], P.beacon, 3, [0.6, 0.4])
  k.beam([X - 1.6, 38, 0], [X - 1.6, 41, 0], 0.3, P.steel)
  // Chute into the slag bin
  k.pipe(
    [
      [X + 2, 24, -7],
      [X + 2, 24, -10.6],
      [X, 12.6, -14],
    ],
    1.3,
    P.copper,
    { k: 8, layer: PLATE, flange: 6, bend: 3 }
  )
  k.lathe(
    [X, -1, -14],
    [
      [-11, 5.2, 0x857c72, STONE],
      [1, 5],
      [1, 4.4, P.dark, PLATE],
      [6, 5.3, P.main, RIB],
      [6, 5.9, P.dark, PLATE],
      [7.2, 5.9, P.sulfur],
      [7.2, 5.3, P.dark],
      [10, 5, P.main, RIB],
      [13, 2, P.iron, PLATE],
      [13, 2.4, P.dark],
      [14, 2.3, P.cast],
      [14, 0],
    ],
    14
  )
  k.lamp([X, 14.6, -14], P.lamp, 1.6)
  k.stub(X, 0, 10)
}

// Slag crosses the road in buckets, in a trough that arches from trestle to trestle, up into the crusher house.
export function conveyor(k, o, P, L) {
  const { PLATE, RIB, TILE, MACHINE, GLOW, HAZARD } = L,
    A = [-45, 6.5, 0],
    B = [40, 26.5, 0],
    m = (B[1] - A[1]) / (B[0] - A[0]),
    Y = (x) => A[1] + (x - A[0]) * m,
    l = Math.hypot(1, m),
    d = [1 / l, m / l],
    gap = Math.hypot(85, 20) / 10,
    tilt = Math.atan(m)
  const T = [-33, -19.4, 19.4, 31],
    xs = [-45, -39, -33, -26, -19.4, -14, -8, 0, 8, 14, 19.4, 25, 31, 40],
    near = (x) => min(...T.map((t) => Math.abs(x - t)))
  const low = (x) => Y(x) - lerp(3.4, 1.1, min(1, near(x) / 13) ** 0.8),
    Z = 2.6,
    top = (x) => Y(x) + 1.25
  for (let i = 1; i < xs.length; i++) {
    const x = xs[i - 1],
      w = xs[i],
      t = i & 1 ? 1 : 0.86
    for (const s of [-1, 1]) {
      const f = (a, b, c, e, ...q) => (s > 0 ? k.quad(a, b, c, e, ...q) : k.quad(b, a, e, c, ...q)),
        z = s * Z,
        n = s * (Z - 0.45)
      f(
        [x, low(x), z],
        [w, low(w), z],
        [w, top(w) - 0.5, z],
        [x, top(x) - 0.5, z],
        P.iron,
        RIB,
        undefined,
        undefined,
        0.62 * t,
        1.2 * t
      )
      f(
        [x, top(x) - 0.5, z + s * 0.3],
        [w, top(w) - 0.5, z + s * 0.3],
        [w, top(w), z + s * 0.3],
        [x, top(x), z + s * 0.3],
        P.bare,
        PLATE,
        undefined,
        undefined,
        1,
        1.3
      )
      f(
        [x, top(x), z + s * 0.3],
        [w, top(w), z + s * 0.3],
        [w, top(w), n],
        [x, top(x), n],
        P.bare,
        PLATE,
        undefined,
        undefined,
        1.6,
        1.4
      )
      f([w, Y(w) - 0.2, n], [x, Y(x) - 0.2, n], [x, top(x), n], [w, top(w), n], P.dark, PLATE)
    }
    k.quad([x, low(x), -Z], [w, low(w), -Z], [w, low(w), Z], [x, low(x), Z], P.dark, PLATE)
    k.quad([x, Y(x) - 0.1, Z], [w, Y(w) - 0.1, Z], [w, Y(w) - 0.1, -Z], [x, Y(x) - 0.1, -Z], P.dark, TILE)
  }
  // The belt repeats every bucket, so moving one pitch and jumping back is seamless.
  k.move(
    A,
    (t, q) => {
      const s = (t * 2.2) % gap
      q.makeTranslation(d[0] * s, d[1] * s, 0)
    },
    () => {
      for (let i = 0; i < 9; i++)
        k.at([d[0] * gap * (i + 0.02), d[1] * gap * (i + 0.02), 0], [0, 0, tilt], () => {
          k.box([0, 1.3, 0], [4.2, 2.2, 3.3], P.dark, TILE, { cap: GLOW, top: 0xff7414, taper: 1.2 })
          k.lamp([0, 2.6, 0], P.hot, 3.6)
        })
    }
  )
  for (const x of T) {
    const y = low(x)
    for (const z of [-1, 1]) {
      const g = k.foot(x, z * 4.6, 2.8)
      k.tusk([x, g - 0.1, z * 4.6], [x, y + 0.6, z * 2.1], 2.1, 1.5, P.iron, {
        bow: [0, -z * 0.8],
        n: 3,
        shoe: P.cast,
      })
    }
    k.stack(
      [x, 0, 0],
      [
        [y - 1.2, 2.6, 4.6],
        [y + 0.2, 3.4, 6.6, P.dark],
        [y + 2.6, 3.8, 7, P.head],
        [y + 3.4, 2.8, 6.2, P.head],
      ]
    )
    k.lamp([x, y + 0.4, 3.8], P.lamp, 1.6)
    if (y > 9)
      k.stack(
        [x, 0, 0],
        [
          [y * 0.46, 1.3, 4.6],
          [y * 0.46 + 1.5, 1.2, 4.4, P.dark],
        ]
      )
  }
  crusher(k, B[0] + 6, P, L)
  // Loading hopper: a big funnel on four tusks
  k.at([A[0] - 3, 0, 0], [0, 0, 0], () => {
    for (const x of [-4.4, 3.4])
      for (const z of [-4.6, 4.6]) {
        const g = k.foot(x, z, 2.4)
        k.tusk([x, g - 0.1, z], [x * 0.8, 9.2, z * 0.86], 1.9, 1.4, P.iron, { n: 2, shoe: P.cast })
      }
    k.stack(
      [-0.5, 0, 0],
      [
        [4.8, 3.4, 3.4],
        [6.6, 5.4, 5.4, P.dark, MACHINE],
        [8.4, 8.4, 8.6, P.iron, PLATE],
        [12, 12.6, 13, P.main, TILE],
        [12, 13.6, 14],
        [13.4, 13.6, 14, P.sulfur, PLATE],
      ]
    )
    k.light([2, 8, 0], P.hot, 16, 1.4, 0.3, 12)
  })
  k.stub(A[0] - 3, 0, 6)
}

// Pipe bridge over the road: the start gate's cousin. Two heads on four tusks, a bowed box between them, three fat pipes on its back.
export function rack(k, o, P, L) {
  const { PLATE, HAZARD, MACHINE } = L,
    y = 12.2,
    X = 20.4
  for (const s of [-1, 1]) {
    for (const z of [-1, 1]) {
      const g = k.foot(s * (X + 0.7), z * 4, 3)
      k.tusk([s * (X + 0.7), g - 0.1, z * 4], [s * (X - 0.7), y + 0.6, z * 2.6], 2.2, 1.5, P.iron, {
        bow: [-s * 0.2, -z * 0.7],
        shoe: P.cast,
      })
    }
    k.stack(
      [s * (X - 0.6), 0, 0],
      [
        [y - 1.3, 3.2, 6],
        [y, 4.8, 8.4, P.dark],
        [y + 4.2, 5.2, 8.8, P.head],
        [y + 5.4, 3.8, 7.2, P.head],
      ]
    )
    k.box([s * (X - 0.6), y + 0.8, 4.36], [4, 1.1, 0.2], 0xffffff, HAZARD)
    k.lamp([s * (X - 3.4), y - 0.2, 3.5], P.lamp, 1.7)
    k.light([s * (X - 6), y - 1, 4], P.lamp, 17, 0.8, 0, 11)
    k.lamp([s * (X - 0.6), y + 6.1, 0], P.beacon, 2.6, [0.7, s * 0.25])
    const g = k.foot(s * (X + 0.6), -7.8, 3.6, 0.5)
    k.stack(
      [s * (X + 0.6), 0, -7.8],
      [
        [g, 3.2, 3.2],
        [g + 3.6, 2.8, 2.9, P.main, MACHINE],
        [g + 3.6, 3.8, 3.9],
        [g + 4.6, 3.2, 3.3, P.bare, PLATE],
      ]
    )
    k.lamp([s * (X - 1.2), g + 3.2, -7.8], P.lamp, 1.2)
  }
  k.girder([-X + 2.6, y + 3.3, 0], [X - 2.6, y + 3.3, 0], 5.6, 2.9, 2.9, 1.7, P.iron, {
    n: 8,
    foot: P.bare,
    joint: P.dark,
  })
  for (const [i, [z, r, c]] of [
    [-1.7, 0.72, P.main],
    [-0.1, 0.5, P.copper],
    [1.55, 0.8, P.main],
  ].entries()) {
    const h = y + 3.5 + r,
      e = X + 4.4 + i * 1.1,
      b = (x) => h + 1.7 * (1 - (x / (X - 2.6)) ** 2)
    k.pipe(
      [
        [-e, -DEEP, z],
        [-e, h, z],
        [-X + 3, h, z],
        [-11, b(11), z],
        [-5, b(5), z],
        [5, b(5), z],
        [11, b(11), z],
        [X - 3, h, z],
        [e, h, z],
        [e, -DEEP, z],
      ],
      r,
      c,
      { flange: 9, bend: 1.6 }
    )
  }
  for (const x of [-11, 0, 11])
    k.box([x, y + 4.1 + 1.7 * (1 - (x / (X - 2.6)) ** 2), 0], [0.9, 1.3, 5], P.dark, PLATE)
  k.sign([0, y + 3.2, 2.95], 11, o.sign ?? 1)
  for (const x of [-9, 0, 9]) k.lamp([x, y + 0.9 + 1.7 * (1 - (x / 18) ** 2), 2.6], P.lamp, 1.5)
  k.light([0, y - 0.6, 2], P.lamp, 18, 0.7, 0, 13)
}

// Gantry crane over the road. Two bowed girders; the crab climbs over the middle and never lets its load below head room.
export function crane(k, o, P, L) {
  const { PLATE, RIB, WINDOW, HAZARD, MACHINE, STEEL } = L,
    H = 21,
    X = 18.6,
    B = X - 1.8,
    bow = 2.6,
    rise = (x) => bow * (1 - (x / B) ** 2)
  for (const s of [-1, 1]) {
    for (const z of [-1, 1]) {
      const g = k.foot(s * (X + 1), z * 7, 3.2)
      k.tusk([s * (X + 1), g - 0.1, z * 7], [s * X, H - 1.4, z * 2.6], 2.4, 1.6, P.iron, {
        bow: [0, -z * 1.3],
        n: 5,
        shoe: P.cast,
      })
    }
    k.stack(
      [s * X, 0, 0],
      [
        [7, 1.3, 7.4],
        [8.6, 1.2, 7, P.dark],
      ]
    )
    k.box([s * X, 7.8, 3.8], [1.6, 1.5, 0.3], 0xffffff, HAZARD)
    k.stack(
      [s * X, 0, 0],
      [
        [H - 3, 3.4, 6],
        [H - 1.4, 5, 8.8, P.dark],
        [H + 2.6, 5.6, 9.4, P.head],
        [H + 4, 4, 7.6, P.head],
      ]
    )
    k.beam([s * X, H + 3.8, 0], [s * X, H + 7, 0], 0.3, P.steel)
    k.lamp([s * X, H + 7.4, 0], P.beacon, 2.6, [0.55, s * 0.2 + 0.3])
  }
  k.ladder([X + 1.6, 2.4, 0], H - 3, PI / 2)
  for (const z of [-2.6, 2.6])
    k.girder([-B, H + 1.2, z], [B, H + 1.2, z], 1.5, 2.7, 2.7, bow, P.iron, {
      n: 8,
      foot: P.cast,
      joint: P.dark,
    })
  k.sign([0, H + 1.2 + bow - 1.4, 3.5], 10, 6)
  k.move(
    [0, H + 1.3, 0],
    (t, m) => {
      const x = lerp(-11.5, 11.5, shuttle(t, 34))
      m.makeTranslation(x, rise(x), 0)
    },
    () => {
      k.stack(
        [0, 0, 0],
        [
          [0.1, 3.6, 6.8],
          [0.7, 5, 7.6, P.dark, MACHINE],
          [2.2, 4.6, 7.2, P.sulfur, PLATE],
          [3.2, 2.6, 4.6, P.sulfur, PLATE],
        ]
      )
      k.wheel([0, 2.6, -2.8], 1.7, 1, P.iron, { k: 12, spokes: 4 })
      k.stack(
        [3, 0, 4.6],
        [
          [-3.6, 1.8, 1.8],
          [-3, 2.6, 2.4, P.dark],
          [-1, 2.8, 2.6, P.main, WINDOW],
          [-0.4, 2.2, 2, P.sulfur, PLATE],
        ]
      )
      k.box([3, 0.1, 4.4], [1, 1.4, 1], P.dark, STEEL)
      k.move(
        [0, -1, 0],
        (t, m) => m.makeRotationZ(0.045 * sin(t * 0.62)),
        () => {
          for (const x of [-1.5, 1.5]) k.beam([x * 0.5, 1, 0], [x * 1.4, -4.4, 0], 0.13, 0x1b1b1d, { k: 3 })
          k.box([0, -4.8, 0], [5, 0.9, 2.9], 0xffffff, HAZARD)
          k.stack(
            [0, 0, 0],
            [
              [-7.6, 5.6, 2.6],
              [-7.2, 6.4, 3.2, P.dark],
              [-5.6, 6.4, 3.2, P.main, RIB],
              [-5.2, 5.8, 2.8, P.cast],
            ]
          )
        }
      )
    }
  )
  k.light([0, H - 1, 0], P.lamp, 24, 0.8, 0, 15)
  for (const x of [-8, 8]) k.lamp([x, H - 0.4 + rise(x) * 0.6, 3.4], P.lamp, 1.9)
}

// Mast with dishes: one tapered column with collars, held by three thick stays.
export function antenna(k, o, P, L) {
  const { PLATE } = L,
    H = o.h ?? 46,
    at = (y) => 0.55 * sin((y / H) * PI),
    row = (y, w, ...c) => [y, w, w, c[0], PLATE, at(max(0, y)), 0]
  const g = k.foot(0, 0, 5, 0.6)
  k.stack(
    [0, 0, 0],
    [
      row(g - 0.1, 4.8),
      row(g + 2.6, 4, P.cast),
      row(g + 2.6, 3),
      row(H * 0.42, 2.1, P.iron),
      row(H * 0.42, 3),
      row(H * 0.45, 2.9, P.cast),
      row(H * 0.45, 1.95),
      row(H * 0.76, 1.5, P.iron),
      row(H * 0.76, 2.3),
      row(H * 0.785, 2.2, P.head),
      row(H * 0.785, 1.4),
      row(H, 1.1, P.iron),
      row(H, 2.4),
      row(H + 1.4, 2, P.head),
    ]
  )
  for (let i = 0; i < 3; i++) {
    const a = (i * TAU) / 3 + PI / 2,
      x = max(-2, sin(a) * 13),
      z = cos(a) * 13,
      q = k.foot(x, z, 2, 0.6)
    k.beam([x, q, z], [at(H * 0.77), H * 0.77, 0], 0.14, 0x4a4a4c, { k: 3 })
  }
  for (const [y, a, R] of [
    [0.57, -0.5, 2.6],
    [0.68, 2, 2],
    [0.88, 4, 1.7],
  ])
    k.at([at(H * y), H * y, 0], [0, a, 0], () =>
      k.at([0, 0, 1.1], [PI / 2 - 0.12, 0, 0], () =>
        k.lathe(
          [0, 0, 0],
          [
            [0, 0, P.dark],
            [0, R * 0.4],
            [0.5, R * 0.75, P.iron],
            [1.3, R, P.main],
            [1.1, R * 0.9, P.dark],
            [0.5, R * 0.4],
            [0.5, 0.2, P.steel],
            [1.7, 0.14],
            [1.7, 0],
          ],
          12
        )
      )
    )
  k.beam([at(H), H + 1, 0], [at(H), H + 8, 0], 0.3, P.steel)
  k.lamp([0, H + 8.4, 0], P.beacon, 3.4, [0.5, 0.1])
  k.lamp([0.4, H * 0.55, 1.3], P.beacon, 1.8, [0.5, 0.6])
}

// Storage spheres: fat belts, a cap like a pressure cooker, six tusks that hold each one at the waist.
export function spheres(k, o, P, L) {
  const { PLATE, STONE, STEEL } = L,
    R = 6.4,
    n = o.n ?? 3,
    Z = (i) => (i - (n - 1) / 2) * 17,
    X = (i) => 8 + (i % 2) * 3,
    y = R + 2.9
  for (let i = 0; i < n; i++) {
    const belt = [P.sulfur, P.head, P.bare][i % 3]
    k.at([X(i), 0, Z(i)], [0, 0.2 * i, 0], () => {
      const rows = []
      for (let j = 0; j <= 9; j++) {
        const a = -PI / 2 + (j / 9) * PI * 0.86
        rows.push([y + sin(a) * R, max(0.01, cos(a) * R), j < 4 ? P.iron : P.main, PLATE])
      }
      k.lathe([0, 0, 0], rows, 18)
      k.lathe(
        [0, 0, 0],
        [
          [y - 1.1, R * 0.985, P.dark, PLATE],
          [y - 0.9, R * 1.07],
          [y + 0.9, R * 1.07, belt],
          [y + 1.1, R * 0.985, P.dark],
        ],
        18
      )
      const c = y + R * 0.87
      k.lathe(
        [0, 0, 0],
        [
          [c - 0.5, R * 0.56, P.dark, PLATE],
          [c - 0.2, R * 0.62],
          [c + 1, R * 0.6, P.cast],
          [c + 1, R * 0.42, P.dark],
          [c + 2, R * 0.36, P.iron],
          [c + 2.3, 0],
        ],
        12
      )
      for (let j = 0; j < 6; j++) {
        const a = ((j + 0.25) * TAU) / 6,
          s = sin(a),
          q = cos(a),
          g = -k.low(s * R * 1.05, q * R * 1.05, 1.4, 1.4, -1)
        k.tusk(
          [s * R * 1.06, min(g, 1.6) - 0.6, q * R * 1.06],
          [s * R * 1.03, y - 0.3, q * R * 1.03],
          1.25,
          1,
          P.iron,
          { n: 2, shoe: P.cast }
        )
      }
      k.lathe(
        [0, 0, 0],
        [
          [-DEEP, R * 0.8, 0x857c72, STONE],
          [0.6, R * 0.8],
          [0.6, 0],
        ],
        12
      )
      k.pipe(
        [
          [0, y - R + 0.4, 0],
          [0, 1.4, 0],
          [R * 0.9, 1.4, 0],
        ],
        0.7,
        P.copper
      )
      k.pipe(
        [
          [0, c + 1.9, 0],
          [0, c + 3.6, 0],
          [R + 1.7, c + 3.6, 0],
          [R + 1.7, -DEEP, 0],
        ],
        0.42,
        P.copper,
        { flange: 7 }
      )
      k.lamp([0, c + 4.4, 0], P.lamp, 1.6)
    })
    k.stub(X(i), Z(i), R + 0.6)
    if (i < n - 1) k.walk([X(i), y + R * 1.02, Z(i) + 4], [X(i + 1), y + R * 1.02, Z(i) + 13], 1.6, P.steel)
  }
}
