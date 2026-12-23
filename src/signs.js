// Io's tide, the signs beside the road, built from the parts in props.js. +Z faces the driver
//   laneSign(b)   housing of the lane signals. Their lamps are in fault.js
import {
  kitProp as prop,
  kitCrate as crate,
  kitSlab as slab,
  kitRect as rect,
  kitPut as put,
  kitHazard as hazard,
  kitRod as rod,
  kitScuff as scuff,
  kitLit as lit,
  kitLamp as lamp,
  kitPipe as pipe,
} from './props.js'
const steel = 0x62676d,
  dark = 0x393d43,
  gun = 0x24272c,
  yellow = 0xa8760f,
  warm = 0xffd9a0,
  sides = [-1, 1],
  none = [0, 0, 0]
// Lane signal at the start of a stretch: housing only, the lamps are in fault.js
export function laneSign(b) {
  prop(b, { seed: 137, dust: 2.2, k: 0.5 }, () => {
    crate(b, gun, [0, 4.1, 0], [3.3, 3.3, 0.34], none, 0.05)
    put(b, [rect(0, 4.1, 0.176, 3.02, 3.02, 0x0b0c0f, 1)])
    hazard(b, yellow, 0, 2.24, 0.12, 3.2, 0.34, 7)
    slab(b, gun, [0, 5.86, 0.34], [3.5, 0.1, 0.95], [0.16, 0, 0]) // hood
    for (const s of sides) {
      slab(b, gun, [s * 1.72, 4.1, 0.3], [0.1, 3.3, 0.62])
      rod(b, steel, [s * 1.05, -9, -0.2], [s * 1.05, 5.7, -0.2], 0.1, 6, 0.8, 1.1)
      rod(b, steel, [s * 1.05, 3.1, -0.22], [s * 1.05, -0.8, -1.8], 0.06, 4, 0.7)
      for (const y of [2.6, 4.1, 5.5]) slab(b, steel, [s * 1.05, y, -0.18], [0.4, 0.12, 0.1])
    }
    pipe(
      b,
      dark,
      [
        [0.3, 2.5, -0.2],
        [0.3, 1.2, -0.35],
        [0.62, -0.3, -0.35],
      ],
      0.04,
      4
    )
    scuff(b, 0, 4.1, 0.18, 3.1, 3.1, 9)
  })
}
