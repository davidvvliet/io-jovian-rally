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
  const b = road(
    {
      base: 0x74716e,
      hi: 0x918c84,
      lo: 0x5a5960,
      joint: 0x2c2a30,
      lip: 0xb0a898,
      patch: 0x4e4d55,
      scuffs: 16,
      seams: 6,
      repairs: [
        [2.2, 4.8, 3.1, 6.4],
        [11.2, 13.6, 3.6, 2.8],
        [6.4, 21.5, 2.1, 8.2],
        [12.6, 27, 2.4, 3.4],
      ],
    },
    5
  )
  for (const [x, y] of [
    [5.4, 12.2],
    [11.6, 30.6],
  ]) {
    // iron lids, waffled, in a collar of tar
    b.mist(x, y, 1.1, 0x2c2a30, 0.5, 0.7)
    b.poly(disc(x, y, 0.66), 0x38363a).poly(disc(x - 0.02, y + 0.04, 0.55), 0x6a625a)
    for (let i = -3; i <= 3; i++)
      for (let j = -3; j <= 3; j++)
        if (i * i + j * j < 11)
          b.poly(
            [
              [x + i * 0.14 - 0.05, y + j * 0.14 - 0.05],
              [x + i * 0.14 + 0.05, y + j * 0.14 - 0.05],
              [x + i * 0.14 + 0.05, y + j * 0.14 + 0.05],
              [x + i * 0.14 - 0.05, y + j * 0.14 + 0.05],
            ],
            (i + j) & 1 ? 0x3e3a3a : 0x4a4543
          )
    b.stroke(x, y + 0.52, 0.8, 0.07, 0, 0xa89c88, 0.7)
  }
  return b.finish(0.128, streaks(), null, 0.06)
}
// Pavement: squares of 1.7 m, cast one by one, a few replaced, corners broken, moss in the joints
function walk() {
  const b = new Brush(6.8, 6.8, 512, 512, 0x8a8272, 31),
    hi = 0xc9bca4,
    lo = 0x5d5554,
    dark = 0x3a3436
  for (let j = 0; j < 4; j++)
    for (let i = 0; i < 4; i++) {
      const x = i * 1.7,
        y = j * 1.7,
        t = b.r(),
        q = [
          [x + 0.04, y + 0.04],
          [x + 1.66, y + 0.04],
          [x + 1.66, y + 1.66],
          [x + 0.04, y + 1.66],
        ],
        tone = t > 0.86 ? 0xa39076 : blend(0x9a8f7e, t > 0.45 ? 0xb4a790 : 0x7d7370, abs(t - 0.45) * 1.1)
      b.poly(b.rough(q, 0.025, 0.4), tone)
      for (let k = 0; k < 4; k++)
        b.mist(x + b.r() * 1.7, y + b.r() * 1.7, b.span(0.3, 0.7), k & 1 ? hi : lo, 0.22, 0.6)
      for (let k = 0; k < 5; k++)
        b.stroke(
          x + 0.3 + b.r() * 1.1,
          y + 0.3 + b.r() * 1.1,
          b.span(0.3, 0.9),
          b.span(0.04, 0.12),
          b.r() * 3,
          k & 1 ? hi : lo,
          b.span(0.12, 0.26)
        )
    }
  b.soften(2, 0.7)
  for (let j = 0; j < 4; j++)
    for (let i = 0; i < 4; i++) {
      const x = i * 1.7,
        y = j * 1.7
      b.poly(
        [
          [x - 0.03, y - 0.03],
          [x + 1.7, y - 0.03],
          [x + 1.7, y + 0.03],
          [x + 0.03, y + 0.03],
          [x + 0.03, y + 1.7],
          [x - 0.03, y + 1.7],
        ],
        dark,
        0.8
      ).bevel(
        [
          [x + 0.03, y + 0.03],
          [x + 1.67, y + 0.03],
          [x + 1.67, y + 1.67],
          [x + 0.03, y + 1.67],
        ],
        hi,
        lo,
        0.06,
        0.5
      )
    }
  for (const [x, y] of [
    [1.7, 3.4],
    [5.1, 5.1],
    [3.4, 1.7],
  ]) {
    b.poly(
      b.rough(
        [
          [x - 0.02, y],
          [x + 0.38, y + 0.03],
          [x + 0.05, y + 0.34],
        ],
        0.05,
        0.12
      ),
      dark,
      0.75
    )
    b.mist(x, y, 0.5, 0x55603a, 0.45, 0.6)
  }
  for (let k = 0; k < 3; k++)
    b.line(b.walk(b.r() * 6.8, b.r() * 6.8, b.r() * 6, 0.3, 7, 0.9), 0.05, dark, 0.8, hi, 0.35)
  b.each(14, (x, y) => b.mist(Math.round(x / 1.7) * 1.7, y, 0.22, 0x55603a, 0.4, 0.5, PI / 2))
  return b.finish(0.3, null, null, 0.06)
}
// Lawn: broad mown bands, tufts laid over each other from the back, clover and a few dry places
function lawn() {
  const b = new Brush(13, 13, 512, 512, 0x5f7a30, 47),
    d = b.drift(5),
    e = b.drift(9, 2, 2)
  for (let i = 0; i < 4; i++)
    b.poly(
      [
        [i * 3.25, 0],
        [i * 3.25 + 1.62, 0],
        [i * 3.25 + 1.62, 13],
        [i * 3.25, 13],
      ],
      0x7c9438,
      0.3
    )
  for (let i = 0; i < 12; i++)
    b.mist(
      b.r() * 13,
      b.r() * 13,
      b.span(1.2, 2.8),
      b.pick([0x3f5c2a, 0x8a9a3c, 0x4c6a2c]),
      0.42,
      0.5,
      b.r() * 3
    )
  b.soften(4, 0.8)
  b.each(1500, (x, y) => {
    const v = d(x, y) + (b.r() - 0.5) * 0.8,
      c = v > 0.3 ? 0x9aa844 : v < -0.25 ? 0x3a5628 : b.r() > 0.5 ? 0x748c36 : 0x567230
    b.stroke(
      x,
      y,
      b.span(0.22, 0.55),
      b.span(0.05, 0.13),
      PI / 2 + (b.r() - 0.5) * 1.5,
      c,
      b.span(0.3, 0.7),
      (b.r() - 0.5) * 0.15
    )
  })
  b.soften(2, 0.45)
  b.each(130, (x, y) => {
    if (e(x, y) < 0) return
    for (let k = 0; k < 4; k++) {
      const a = PI / 2 + (k - 1.5) * 0.42 + (b.r() - 0.5) * 0.2,
        l = b.span(0.2, 0.36)
      b.stroke(x + cos(a) * l * 0.5, y + sin(a) * l * 0.5, l, 0.06, a, k & 1 ? 0xb4bc58 : 0x8ea03e, 0.75)
    }
    b.stroke(x, y - 0.05, 0.34, 0.09, 0, 0x2e4722, 0.6)
  })
  b.each(26, (x, y) => {
    if (d(x, y) > 0.15)
      for (let k = 0; k < 4; k++)
        b.mist(
          x + (b.r() - 0.5) * 0.9,
          y + (b.r() - 0.5) * 0.9,
          b.span(0.03, 0.055),
          k & 1 ? 0xe4d06a : 0xe9e4cc,
          0.95,
          0.9
        )
  })
  return b.finish(0.135, null, null, 0.08)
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
