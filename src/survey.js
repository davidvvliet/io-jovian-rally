// One instrument site per sprint. Course seeds also select the payload.
// Terrain, track dressing and the preview camera use the same surveyed site.
import * as T from 'three'
import { buildSight, midpoint } from './sight.js'
export const sight = (c) => midpoint(c, survey(c))
import { Batch, group, makeCanvas, shadow, TAU } from './mesh.js'
import { dish, rocket, depot, robot } from './props.js'
const payloads = [robot, depot, rocket, dish],
  size = [3.33, 1.25, 1.11, 1.66]
const sites = new WeakMap()
export function survey(course) {
  if (sites.has(course)) return sites.get(course)
  const seed = course.data.seed >>> 0,
    kind = (seed >>> 4) & 3
  const preferred = course.id < 11 ? -1 : seed & 1 ? 1 : -1
  const grid = course.at(-25, 2.7),
    ideal = 38 + ((seed >>> 13) % 17)
  let site,
    cost = Infinity
  // Try both shoulders and prefer a level patch easy to see from the grid.
  for (const side of [preferred, -preferred])
    for (let s = 31; s <= 67; s += 4) {
      const p = course.at(s, side * 27)
      if (course.project(p.x, p.z).d < 25) continue
      let lo = Infinity,
        hi = -Infinity
      for (let i = 0; i < 12; i++) {
        const a = (TAU * i) / 12
        const y = course.ground(p.x + 9 * Math.sin(a), p.z + 9 * Math.cos(a))
        lo = Math.min(lo, y)
        hi = Math.max(hi, y)
      }
      const yaw = Math.atan2(grid.x - p.x, grid.z - p.z)
      const bearing = Math.abs(Math.sin(yaw + grid.a))
      const score =
        (side === preferred ? 0 : 4) +
        0.092 * Math.abs(s - ideal) +
        0.4 * (hi - lo) +
        0.35 * Math.abs(hi - grid.y) +
        23 * Math.abs(bearing - 0.38)
      if (score >= cost) continue
      site = { ...p, y: Math.max(hi + 0.56, p.y + 1), s, yaw, r: 13.6, kind, side, eyeFloor: -Infinity }
      cost = score
    }
  if (!site) throw Error('No clear survey site for ' + course.data.name)
  sites.set(course, site)
  return site
}

function panel(c) {
  const ink = makeCanvas(512, 80)
  ink.fillStyle = '#101722'
  ink.fillRect(0, 0, 512, 80)
  ink.fillStyle = '#ff9b28'
  ink.fillRect(0, 0, 92, 80)
  ink.font = '46px Rally, sans-serif'
  ink.textAlign = 'center'
  ink.textBaseline = 'middle'
  ink.fillStyle = '#141b24'
  ink.fillText(String(c.id - 6).padStart(2, '0'), 46, 42, 79)
  ink.fillStyle = '#e9f3ff'
  ink.fillText(c.data.name.toUpperCase(), 300, 42, 386)
  const map = new T.CanvasTexture(ink.canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return new T.Mesh(new T.PlaneGeometry(10.24, 1.6), new T.MeshBasicMaterial({ map }))
}
export function outpost(scene, c, accent) {
  const { x, y, z, yaw, kind, side } = survey(c),
    base = group(scene, x, y, z)
  base.rotation.y = yaw
  const b = new Batch(),
    dark = 0x272938,
    metal = 0xb3b7b6,
    deck = 0x646678
  // Sunk octagonal foundation, seams and a ring of warning lamps.
  b.tube(dark, [0, -9, 0], 9.1, 9.7, 17.4, undefined, 12)
  b.tube(deck, [0, -0.36, 0], 9.28, 9.6, 0.72, undefined, 12)
  for (let i = 0; i < 12; i++)
    b.at([0, 0, 0], [0, ((i + 0.5) * TAU) / 12, 0], () => {
      b.box(dark, [0, -0.41, 9.16], [4.72, 0.39, 0.22])
      b.box(accent, [0, -0.35, 9.3], [3.26, 0.14, 0.03])
      b.box(metal, [2.1, -1.37, 9.08], [0.24, 2.6, 0.36])
      b.box(0xffcc57, [-1.83, 0.023, 8.23], [0.42, 0.07, 0.2], undefined, 0, -1)
      b.box(0xd3d2c5, [0, 0.017, 7.5], [3.77, 0.035, 0.15])
    })
  const k = size[kind]
  b.at([0, 0.01, -0.45], [0, -side * [0.62, 0.31, 0.25, 0.53][kind], 0], () => payloads[kind](b), [k, k, k])
  const mast = side * 6.72,
    h = 9 + ((c.data.seed >>> 7) % 6)
  b.tube(dark, [mast, h / 2, -2.3], 0.12, 0.32, h, undefined, 8)
  for (let j = 0; j < 4; j++)
    b.tube(j % 2 ? accent : metal, [mast, 1.1 + j * 1.25, -2.3], 0.38, 0.42, 1.23, undefined, 8)
  b.box(dark, [mast, h - 0.85, -2.3], [1.7, 0.52, 0.58])
  b.box(0xff5732, [mast, h, -2.3], [0.46, 0.47, 0.46], undefined, 0, -1)
  // The facility identifier sits above the low end of the apron.
  for (const sign of [-1, 1]) b.box(dark, [4.92 * sign, 0.39, 6.58], [0.28, 1.1, 0.38])
  b.box(dark, [0, 1.39, 6.58], [10.52, 1.9, 0.37])
  b.box(accent, [0, 2.33, 6.59], [10.58, 0.12, 0.43])
  const plaque = panel(c)
  plaque.position.set(0, 1.39, 6.78)
  base.add(plaque)
  const model = b.finish(base)
  model.name = 'Survey station'
  const shade = shadow(base, 14, 11.5, 0.84)
  shade.position.set(0.58, 0.055, -0.78)
  buildSight(scene, c, accent, sight(c))
  return base
}
