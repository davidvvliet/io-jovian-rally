// Juniper Heights, the ground as painted pictures: the town's old concrete street, its pavements, its lawns. Same brush as every
// other course (brush.js, painters.js): what is worn, patched or grown over is in the picture, the shader only lights it.
//   pictures()   generator, one picture a bite -> {uTar, uWalk, uLawn} textures. Kept for the next visit
//   TILE         metres one picture covers: across, along
import * as T from 'three'
import { Brush, blend } from './brush.js'
import { road, streaks } from './painters.js'
const { sin, cos, abs, PI } = Math
export const TILE = { tar: [17.4, 34.8], walk: [6.8, 6.8], lawn: [13, 13] }
const disc = (x, y, r, n = 20) =>
  Array.from({ length: n }, (_, i) => [x + cos((i / n) * 2 * PI) * r, y + sin((i / n) * 2 * PI) * r])
function street() {
  // laid this spring: fine stone in a blue grey bed, a joint across every 17 m and one along the middle
  const b = new Brush(17.4, 34.8, 1024, 1024, 0x5d5f64, 5)
  for (let i = 0; i < 14; i++)
    b.mist(
      b.r() * 17.4,
      b.r() * 34.8,
      b.span(2.5, 5),
      [0x6f6a66, 0x4d5058, 0x5a5560, 0x74706a][i & 3],
      0.55,
      0.5,
      PI / 2
    )
  b.each(700, (x, y) =>
    b.stroke(
      x,
      y,
      b.span(1.6, 4.8),
      b.span(0.05, 0.18),
      PI / 2 + (b.r() - 0.5) * 0.06,
      b.r() > 0.55 ? 0x7a7876 : b.r() > 0.5 ? 0x4b4d55 : 0x55565e,
      b.span(0.16, 0.38)
    )
  )
  b.soften(4, 0.85)
  b.each(2600, (x, y) =>
    b.stroke(
      x,
      y,
      b.span(0.05, 0.12),
      b.span(0.03, 0.05),
      b.r() * 3,
      b.r() > 0.5 ? 0x85868a : 0x45474e,
      b.span(0.2, 0.5)
    )
  )
  for (const y of [0, 17.4])
    b.line(
      [
        [0, y],
        [17.4, y],
      ],
      0.1,
      0x3c3e44,
      0.85,
      0x7d7f82,
      0.35
    )
  for (let i = 0; i < 7; i++) {
    let x = b.r() * 17.4,
      y = b.r() * 34.8,
      a = b.r() * 6.3
    const l = [[x, y]]
    for (let k = 0; k < 7; k++) {
      a += (b.r() - 0.5) * 1.1
      x += Math.cos(a) * 0.8
      y += Math.sin(a) * 1.1
      l.push([x, y])
    }
    b.line(l, 0.06, 0x34363c, 0.8, 0x77797c, 0.25)
  }
  return b.finish(0.076, streaks(), null, 0.04)
}
// Pavement: terrazzo, poured in slabs of 3.4 m with a line of brass between them, chips of four stones in a warm white bed
function walk() {
  const b = new Brush(6.8, 6.8, 512, 512, 0xb6ab96, 31),
    C = [0x6f8583, 0x8b6a4c, 0xe9e3d6, 0xb0905a, 0x5c5a58, 0xd8cbb2]
  for (let k = 0; k < 26; k++)
    b.mist(b.r() * 6.8, b.r() * 6.8, b.span(0.5, 1.2), k & 1 ? 0xc8bca4 : 0xa1957d, 0.3, 0.6)
  b.each(5200, (x, y) => {
    const a = b.r() * 3.1,
      l = b.span(0.01, 0.03),
      w = l * b.span(0.5, 0.8),
      c = Math.cos(a),
      s = Math.sin(a)
    b.poly(
      [
        [x + c * l, y + s * l],
        [x - s * w, y + c * w],
        [x - c * l * 0.8, y - s * l * 0.8],
        [x + s * w, y - c * w],
      ],
      b.pick(C),
      0.62
    )
  })
  for (const v of [0, 3.4]) {
    b.poly(
      [
        [v - 0.022, 0],
        [v + 0.022, 0],
        [v + 0.022, 6.8],
        [v - 0.022, 6.8],
      ],
      0x9a7a42
    )
    b.poly(
      [
        [0, v - 0.022],
        [6.8, v - 0.022],
        [6.8, v + 0.022],
        [0, v + 0.022],
      ],
      0x9a7a42
    )
  }
  b.poly(
    [
      [6.778, 0],
      [6.8, 0],
      [6.8, 6.8],
      [6.778, 6.8],
    ],
    0x9a7a42
  )
  b.poly(
    [
      [0, 6.778],
      [6.8, 6.778],
      [6.8, 6.8],
      [0, 6.8],
    ],
    0x9a7a42
  )
  return b.finish(0.235, null, null, 0.03)
}
// Lawn: broad mown bands, tufts laid over each other from the back, clover and a few dry places
function lawn() {
  const b = new Brush(13, 13, 512, 512, 0x5a7d33, 47),
    d = b.drift(5)
  for (let i = 0; i < 9; i++)
    b.mist(
      b.r() * 13,
      b.r() * 13,
      b.span(1.2, 2.8),
      b.pick([0x4c702c, 0x6b8a3b, 0x55772f]),
      0.35,
      0.5,
      b.r() * 3
    )
  b.soften(4, 0.8)
  b.each(1500, (x, y) => {
    const v = d(x, y) + (b.r() - 0.5) * 0.8,
      c = v > 0.3 ? 0x74933f : v < -0.25 ? 0x436428 : b.r() > 0.5 ? 0x65863a : 0x527530
    b.stroke(
      x,
      y,
      b.span(0.18, 0.4),
      b.span(0.05, 0.11),
      PI / 2 + (b.r() - 0.5) * 1.2,
      c,
      b.span(0.3, 0.6),
      (b.r() - 0.5) * 0.1
    )
  })
  b.soften(2, 0.45)
  return b.finish(0.108, null, null, 0.06)
}
let kept
export function* pictures() {
  if (!kept) {
    const k = {}
    streaks()
    yield
    for (const [n, fn] of [
      ['uTar', street],
      ['uWalk', walk],
      ['uLawn', lawn],
    ]) {
      const p = fn(),
        t = (k[n] = new T.DataTexture(p.data, p.width, p.height))
      Object.assign(t, {
        wrapS: T.RepeatWrapping,
        wrapT: T.RepeatWrapping,
        magFilter: T.LinearFilter,
        minFilter: T.LinearMipmapLinearFilter,
        generateMipmaps: true,
        anisotropy: 4,
        colorSpace: T.SRGBColorSpace,
        needsUpdate: true,
      })
      yield
    }
    kept = k
  }
  return kept
}
