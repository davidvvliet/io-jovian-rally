import { landmarkSites } from './landmarks.js'
// The textured strips share a station table with the simulation. Dense seams
// are confined to the playable ribbon. The hinterland uses a coarse grid.
import * as T from 'three'
import { finishBuild, Batch, PI, TAU, random, clamp, lerp, part, makeCanvas, shadow, group } from './mesh.js'
import { angle, HALF } from './course.js'
import { surfaceMaterial } from './surface.js'
import { land } from './callisto.js'
import { trails } from './trails.js'
import { flank, sets, breach } from './great.js'
import { lanesOn } from './lanes.js'
import { trackside } from './edges.js'
import { stripes } from './iceways.js'
import { mouths, lowered, crossed, routesLook } from './routes-look.js'
import { carve } from './cave.js'
import { dip, drifts, taken } from './launchpad.js'
import {
  arch,
  dish,
  rocket,
  robot,
  depot,
  slipGate,
  jumpRamp,
  boostPad,
  markerPost,
  turnSign,
  forkGate,
  lit,
  dye,
} from './props.js'
const ink = 0x141822,
  steel = 0x42495b,
  trim = 0xb8bfd1,
  white = 0xfffbea,
  orange = 0xff5106,
  amber = 0xffb313,
  aqua = 0x56faff
const accents = [0xff5406, 0x044db6, 0x5f4590, 0xffbd13, 0x15cdcd, 0xff6209, 0x44fff3]
export function groundSheet(scene, id, w, h, divX, divZ, fn, type) {
  const xyz = [],
    uv = [],
    rgb = [],
    ix = []
  for (let j = 0; j <= divZ; j++)
    for (let i = 0; i <= divX; i++) {
      const [x, y, z, u, v, r, g = r, b = r] = fn((w * i) / divX, (h * j) / divZ, i, j)
      xyz.push(x, y, z)
      uv.push(u, v)
      rgb.push(r, g, b)
      if (j < divZ && i < divX) {
        const k = j * (divX + 1) + i,
          l = k + divX + 1
        ix.push(k, l, k + 1, l, l + 1, k + 1)
      }
    }
  const geo = new T.BufferGeometry()
  for (const [name, data, stride] of [
    ['position', xyz, 3],
    ['color', rgb, 3],
    ['uv', uv, 2],
  ])
    geo.setAttribute(name, new T.Float32BufferAttribute(data, stride))
  geo.setIndex(ix)
  const m = new T.Mesh(geo, surfaceMaterial(id, type))
  // Average the bright chips of Ganymede's gravel a little sooner at
  // grazing angles. The white lane markings stay at full resolution.
  if (id === 2 && type === 'shoulder') m.material.map.anisotropy = 2
  if (type !== 'hot') scene.userData.iceLight?.apply(m)
  m.material.side = T.DoubleSide
  scene.add(m)
  return m
}
export function glow(scene, hex, x, y, z, r, opacity = 0.65) {
  if (!glow.texture) {
    const ctx = makeCanvas(64, 64)
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
    for (const [p, v] of [
      [0, 1],
      [0.09, 0.73],
      [0.28, 0.25],
      [0.51, 0.08],
      [1, 0],
    ])
      g.addColorStop(p, 'rgba(255,255,255,' + v + ')')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 64, 64)
    glow.texture = new T.CanvasTexture(ctx.canvas)
  }
  const o = new T.Sprite(
    new T.SpriteMaterial({
      map: glow.texture,
      color: hex,
      depthWrite: false,
      transparent: true,
      opacity,
      blending: T.AdditiveBlending,
    })
  )
  o.position.set(x, y, z)
  o.scale.setScalar(r)
  scene.add(o)
  return o
}
function curb(b, point, s, t, a, d, h, color) {
  b.face(color, point(s, a, h), point(t, a, h), point(t, d, h), point(s, d, h))
}
// Sulphur dust on Io, frost on the ice moons, pale dust elsewhere
const CAPS = [
  [2.7, 2.4, 1.15],
  [1.3, 1.3, 1.3],
  [1.3, 1.35, 1.45],
  [1.7, 1.55, 1.3],
  [1.5, 1.45, 1.3],
]
// Dominant-axis UVs keep steep basalt faces from stretching into streaks.
// The underside picks up orange bounce near the lava fissure.
function stones(scene, b, id, style = id) {
  if (!b.xyz.length) return
  const tile = style === 0 || style === 5,
    uv = []
  const a = new T.Vector3(),
    d = new T.Vector3(),
    n = new T.Vector3()
  for (let j = 0; j < b.xyz.length; j += 9) {
    a.fromArray(b.xyz, j)
    d.fromArray(b.xyz, j + 3)
    n.fromArray(b.xyz, j + 6)
    n.sub(a).cross(d.sub(a)).normalize()
    const vertical = Math.abs(n.y) > 0.63,
      side = Math.abs(n.x) > 0.65
    const glow = clamp(0.34 + n.y) * 0.7
    const dust = CAPS[id] ?? CAPS[4],
      lie = clamp((-n.y - 0.42) * 2.6) // what falls from the sky lies on the tops
    for (let k = j; k < j + 9; k += 3) {
      const [x, y, z] = [b.xyz[k], b.xyz[k + 1], b.xyz[k + 2]]
      uv.push((!vertical && side ? z : x) / 11, (vertical ? z : y) / 11)
      for (let i = 0; i < 3; i++) b.rgb[k + i] *= 1 + (dust[i] - 1) * lie
      if (id === 1) {
        b.rgb[k] *= 0.57
        b.rgb[k + 1] *= 0.94
        b.rgb[k + 2] *= 1.48
      }
      if (id === 2) {
        // Cool bounce from the ice, strongest on upward-facing facets.
        const frost = clamp(0.22 - n.y) * 0.74
        b.rgb[k] *= 0.78 + frost * 0.47
        b.rgb[k + 1] *= 1.1 + frost * 0.89
        b.rgb[k + 2] *= 1.53 + frost * 1.1
      }
      if (tile) {
        b.rgb[k] = b.rgb[k] * 0.66 + glow * 0.76
        b.rgb[k + 1] = b.rgb[k + 1] * 0.6 + glow * 0.186
        b.rgb[k + 2] = b.rgb[k + 2] * 0.66 + glow * 0.064
      }
    }
  }
  const m = b.finish(scene, surfaceMaterial(id, 'cliff'))
  m.geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  scene.userData.iceLight?.apply(m)
}
function roadObjects(scene, c, b) {
  const at = (s, x, h = 0) => {
    const q = c.at(s, x)
    return [q.x, q.y + h, q.z]
  }
  // Lift stencils a few centimetres over the mesh. Subdivide across the
  // grade to keep them from vanishing on convex crests.
  for (const j of [...c.pads, ...c.jumps]) {
    const ramp = c.jumps.includes(j)
    const pt = (x, z, h = 0) => at(j.s + z + (ramp ? -7 : -2.6), j.x + x, 0.07 + h + (ramp ? z * 0.15 : 0))
    if (ramp) b.mark(c.id === 0 && j === c.jumps.at(-1), () => jumpRamp(b, pt))
    else boostPad(b, pt)
  }
  if (c.turn)
    for (const r of c.road.routes?.list ?? [])
      for (const p of r.pads)
        boostPad(b, (x, z, h = 0) => {
          const q = r.point(p.u + z - 2.6, p.q + x, {})
          return [q.x, q.y + 0.4 + h, q.z]
        })
  const start = c.at(0)
  if (!c.turn)
    b.at([start.x, start.y - 0.5, start.z], [0, -start.a, 0], () =>
      arch(b, c.id === 6 ? 'Jupiter ring' : c.data.name)
    )
  const lights = group(scene, start.x, start.y - 0.5, start.z)
  lights.rotation.y = -start.a
  const lamps = []
  for (const side of [-1, 1])
    for (let i = 0; i < 3; i++) {
      const x = side * (4.85 + i * 1.22)
      const light = glow(lights, 0xff3201, x, 10.5, 1.49, 2.36, 1)
      const lamp = new T.Mesh(new T.BoxGeometry(0.9, 0.4, 0.083), new T.MeshBasicMaterial())
      lamp.name = 'start lamp'
      lights.add(lamp)
      lamp.position.set(x, 10.5, 1.47)
      lamps.push({ lamp, light, step: i + 1 })
    }
  for (let k = 0; k < 3; k++)
    for (let i = -9; i < 9; i++)
      curb(b, at, k * 0.92, (k + 1) * 0.92, i * 0.944, (i + 1) * 0.944, 0.051, (i + k) % 2 ? ink : white)
  for (const s of [-6, -13, -20])
    for (const i of [-1, 1]) {
      const x = i * 2.7
      curb(b, at, s + 2.5, s + 2.68, x - 1.96, x + 1.96, 0.045, white)
      for (const side of [-1, 1])
        curb(b, at, s + 1.5, s + 2.58, x + 1.96 * side, x + 1.81 * side, 0.045, white)
    }
  // The gate sits between the kart and its chase camera for several frames
  // after a jump. Share one mesh, with independent fades for each gate.
  const gate = part(null, slipGate)
  const pickups = c.items.map((o) => {
    const p = c.at(o.s, o.x)
    const m = gate.clone()
    m.material = gate.material.clone()
    m.material.transparent = true
    m.material.forceSinglePass = true
    m.position.set(p.x, p.y + 3.57, p.z)
    m.rotation.y = -p.a
    scene.add(m)
    return m
  })
  return (t, race, reverse = false) => {
    const yard = scene.userData.yard
    if (yard && race)
      yard.visible =
        !scene.userData.lean ||
        (yard.position.x - race.player.x) ** 2 + (yard.position.z - race.player.z) ** 2 < 300 ** 2
    const n = Math.ceil(race?.count || 0)
    for (const { lamp, light, step } of lamps) {
      const col = n > step ? 0x32161a : n ? 0xff1001 : 0x16ff72
      lamp.material.color.setHex(col)
      light.material.color.setHex(col)
      light.visible = n <= step
    }
    lights.visible = !race || Math.abs(race.player.s - Math.round(race.player.s / c.len) * c.len) < 115
    const shut = race?.eruption?.up ? race.eruption.closed : null // nothing to collect where nobody drives
    pickups.forEach((m, i) => {
      if (shut && c.items[i].s > shut[0] && c.items[i].s < shut[1]) {
        m.visible = false
        return
      }
      const d = race ? race.player.s - c.items[i].s : 0
      const passed = (d - Math.round(d / c.len) * c.len) * (reverse ? -1 : 1)
      m.material.opacity = passed > 0 && passed < 18 ? clamp(1 - passed / 5) : 1
      m.visible = m.material.opacity > 0
    })
  }
}
// Place one board at the sharpest part of each bend. A long hairpin
// can earn a second board. Compare across the start seam as well.
export function corners(c) {
  const bends = []
  for (let j = 0; j < c.count; j += 8) {
    const s = j * c.size,
      turn = angle(c.at(s + 10).a - c.at(s - 10).a)
    if (Math.abs(turn) > (c.id < 4 ? 0.42 : 0.38))
      bends.push({ s, j, side: -Math.sign(turn), weight: Math.abs(turn) })
  }
  const keep = new Map()
  for (const b of bends.sort((a, b) => b.weight - a.weight)) {
    if (
      bends.some(
        (q) =>
          keep.has(q.j) &&
          q.side === b.side &&
          Math.min(Math.abs(q.s - b.s), c.len - Math.abs(q.s - b.s)) < 45
      )
    )
      continue
    keep.set(b.j, b.side)
  }
  return keep
}
// One advance sign, about 1.5 seconds before the last ramp at race speed.
// Match the blue deck arrows and amber paint at the entrance to the cut.
function forkSign(b, c) {
  const p = c.at(c.jumps.at(-1).s - 60)
  b.at([p.x, p.y, p.z], [0, -p.a, 0], () => forkGate(b))
}

// The rail is one heavy beam on a sloping foot. What wears it down is painted into the corners: the foot is dark
// under the beam, the beam goes from deep to full colour, and its upper edge is rubbed bare.
// foot, beam, second beam colour and on how many of ten segments it stands, edge, top, and what is painted on those segments
const RAIL = [
  [0x3a2e2c, 0x97431c, 0x241d20, 3, 0xc79a58, 0x6b5d4e, 0xffae1a],
  [0x2b4468, 0x5f8aac, 0x1c3866, 2, 0xe2f4ff, 0xa9c8dc, 0x89f4ff],
  [0x2a2540, 0x544a86, 0x2a2347, 2, 0xb6aad8, 0x5a5178, 0xcfc0f0],
  [0x4e3a2b, 0xb89a68, 0x5a4130, 3, 0xf0dcb4, 0x86735c, 0xffac22],
  [0x24252c, 0x4b5260, null, 2, 0xb9bfca, 0x666a72, 0xe9e6da],
]
function rail(b, id, s, t, j, side, point, accent) {
  const [foot, beam, other, n, edge, top, mark] = RAIL[Math.min(id, 4)],
    marked = j % 10 < n,
    c = marked ? (other ?? accent) : beam
  const strip = (x, y, X, Y, lo, hi) =>
    lit(
      b,
      [point(s, x * side, y), point(t, x * side, y), point(t, X * side, Y), point(s, X * side, Y)],
      lo,
      lo,
      hi,
      hi
    )
  strip(0, -0.29, 0.1, 0.31, dye(foot, 1), dye(foot, 0.35))
  strip(0, 0.3, 0, 0.64, dye(c, 0.5), dye(c, 1.12))
  strip(0, 0.64, 0.11, 0.77, dye(edge, 0.8), dye(edge, 1.05))
  strip(0.11, 0.77, 0.45, 0.74, dye(top, 1.05), dye(top, 0.6))
  if (marked) {
    // one broad slanting bar a segment, leaning the way you drive
    const a = s + 0.45,
      k = 1.05,
      l = 0.62,
      lo = dye(mark, 0.62),
      hi = dye(mark, 1)
    lit(
      b,
      [
        point(a, -side * 0.025, 0.31),
        point(a + k, -side * 0.025, 0.31),
        point(a + k + l, -side * 0.025, 0.635),
        point(a + l, -side * 0.025, 0.635),
      ],
      lo,
      lo,
      hi,
      hi
    )
  }
}
import { laneSign } from './signs.js'
export function buildTrack(scene, c) {
  return finishBuild(layTrack(scene, c))
}
export function* layTrack(scene, c) {
  const boards = corners(c)
  const id = c.surface,
    rand = random(638 + c.id),
    b = new Batch(),
    N = c.count,
    L = c.len,
    h = c.size
  const accent = c.data.accent ?? accents[id],
    center = c.center,
    rocks = new Batch(),
    sites = [
      ...landmarkSites(c).filter((q) => !q.late),
      ...(c.id < 4 ? [{ ...c.at(-12, 22), r: 17 }] : []),
      ...(c.id === 3 ? [{ x: -39, z: 88, r: 28 }] : []),
    ]
  const point = (s, x, y = 0) => {
    const p = c.at(s, x)
    return [p.x, p.y + y, p.z]
  }
  const low = lowered(c),
    taken2 = crossed(c),
    road = mouths(c),
    edge = trackside(scene, c, {
      rocks,
      b,
      accent,
      sheet: (w, h, m, n, fn, type) => groundSheet(scene, c.id, w, h, m, n, fn, type),
    })
  yield
  if (c.id === 1 && road.routes) stripes(c, b)
  if (road.fork && !c.id) forkSign(b, c)
  const hole = c.id === 0 ? dip(c) : null // room for the launch site
  if (c.id === 3)
    (yield* land(
      scene,
      c,
      { sink: (x, z) => Math.max(edge.sink(x, z), low(x, z)), own: lowered(c, true) },
      landmarkSites(c),
      surfaceMaterial
    ),
      trails(scene, c, landmarkSites(c)))
  if (c.id !== 3 && c.data.floor !== false)
    yield* carve(
      groundSheet(
        scene,
        c.id,
        900,
        900,
        130,
        130,
        (a, d) => {
          const x = a - 450 + center.x,
            z = d - 450 + center.z
          const l =
            0.63 +
            0.17 * Math.sin(x * 0.108 + Math.sin(z * 0.075)) +
            0.14 * Math.sin(z * 0.093) +
            rand() * 0.15
          const y = c.ground(x, z) - Math.max(edge.sink(x, z), low(x, z))
          if (c.id === 3) {
            // Cold bounce in hollows, low sunlight skimming the lips of the craters.
            const rim = clamp(0.32 + (y - c.ground(x - 2, z - 6)) * 0.64)
            return [
              x,
              y - 0.21,
              z,
              x / 14,
              z / 14,
              l * (0.72 + 1.97 * rim),
              l * (1.06 + 0.71 * rim),
              l * (1.95 - 0.74 * rim),
            ]
          }
          if (c.id === 2) {
            const band = 0.5 + 0.5 * Math.sin(x * 0.046 + z * 0.024)
            return [
              x,
              y - 0.21,
              z,
              x / 14,
              z / 14,
              l * (1.12 - 0.59 * band),
              l * (1.1 + 1.05 * band),
              l * 2.26,
            ]
          }
          return [x, y - 0.21 - (hole?.(x, z, y - 0.21) ?? 0), z, x / 14, z / 14, l]
        },
        'ground'
      ),
      c
    )
  if (hole) drifts(scene, c, groundSheet, edge)
  yield
  const open = (s) => c.data.open?.some(([a, b]) => s > a && s < b) // stretches where the tarmac is missing
  function strip(l, r, n, type, offset = 0) {
    // l and r: offsets as functions of s
    if (c.turn) return // the town lays its own street
    const m = groundSheet(
      scene,
      c.id,
      1,
      L,
      n,
      N,
      (a, s, i, j) => {
        const x =
            c.tide && type === 'road'
              ? i > 3 && i < 6
                ? (i - 4.5) * 0.04
                : r(s) * (i < 4 ? i / 4 - 1 : (i - 5) / 4)
              : lerp(l(s), r(s), a),
          p = c.at(s, x),
          u = type === 'road' ? HALF : 5
        if (type !== 'road' && edge.dip) p.y -= edge.dip(s, x)
        const sh = 1 - 0.39 * (Math.min(14, Math.abs(x)) / 11) ** 2
        const light =
          (0.99 + 0.1 * Math.sin(s * 0.11) + 0.085 * Math.cos(s * 0.037) + 0.035 * Math.cos(i * 11)) * sh
        if (c.id === 2) {
          const band = 0.5 + 0.5 * Math.sin(p.x * 0.046 + p.z * 0.024),
            [r, g, d] = edge.shade?.(s, x) ?? [1, 1, 1]
          const frost = type === 'road' ? 0.58 : 0.95
          return [
            p.x,
            p.y + offset,
            p.z,
            x / u,
            (j / N) * Math.round(L / u),
            light * (1 - 0.41 * frost * band) * r,
            light * (1 + frost * (0.44 * band - 0.07)) * g,
            light * (1 + 0.66 * frost) * d,
          ]
        }
        return [p.x, p.y + offset, p.z, x / u, (j / N) * Math.round(L / u), light, light, light * 1.07]
      },
      type
    )
    if (c.data.open)
      m.geometry.setIndex(
        [...m.geometry.index.array].filter((_, i) => !open((Math.floor(i / 6 / n) + 0.5) * h))
      )
  }
  strip((s) => -road.half(s), road.half.bind(road), c.tide ? 9 : 8, 'road')
  for (const side of [-1, 1]) {
    strip(
      (s) => (side < 0 ? -edge.outer(s, -1) : road.half(s)),
      (s) => (side < 0 ? -road.half(s) : edge.outer(s, 1)),
      3,
      id === 6 ? 'road' : 'shoulder'
    )
    yield
    // Paint follows the edge of the tarmac, the rail follows the limit
    const rim = (s, x, y) => point(s, side * road.half(s) + x, y),
      fence = (s, x, y) => point(s, side * edge.post(s, side) + x, y)
    // Three pairs of amber brake marks converge toward the turn-in point.
    for (const apex of road.data?.turns ?? [])
      for (const d of [59, 50, 42]) {
        const s = apex - d
        const stripe = (start, end, a, x, h, color) =>
          b.face(
            color,
            rim(s + start, -a * side, h),
            rim(s + end, -a * side, h),
            rim(s + end - 0.84, -x * side, h),
            rim(s + start - 0.84, -x * side, h)
          )
        stripe(0, 1.56, 1.15, 3.9, 0.059, ink)
        stripe(0.19, 1.37, 1.3, 3.75, 0.071, 0xff9510)
        stripe(0.19, 1.37, 1.3, 1.74, 0.08, white)
      }
    for (let j = 0; j < N; j++) {
      const s = j * h,
        t = s + h
      if (open(s + h / 2)) continue
      if (road.kind(s + h / 2, side) === 'mouth') {
        // Across the mouth of the slag the edge of the road goes on as a low kerb: whoever steers for the slag rolls over it, whoever slides is led along it (kerb in the book)
        const K = c.kerb
        if (K && side === K[2] && s > K[0] - h && t < K[1] + h)
          for (const [a, y, d, z] of [
            [0.2, 0.08, 0.36, 0.2],
            [0.36, 0.2, 0.96, 0.2],
            [0.96, 0.2, 1.14, 0.08],
          ])
            b.face(
              j % 4 < 2 ? accent : white,
              rim(s, a * side, y),
              rim(t, a * side, y),
              rim(t, d * side, z),
              rim(s, d * side, z)
            )
        continue
      }
      curb(b, rim, s, t, -0.79 * side, -0.15 * side, 0.043, j % 4 < 2 ? accent : white)
      curb(b, rim, s, t, -1.12 * side, -0.97 * side, 0.037, white)
      if (j % 4 === 0) curb(b, rim, s, t, -2.89 * side, -2.74 * side, 0.046, 0xa8aeaf)
      const own = edge.post(s, side),
        x = side * (own ?? road.limit(s, side) + 1.3)
      if (own && edge.post(t, side)) rail(b, c.id, s, t, j, side, fence, accent)
      if (own && j % 7 === 1) {
        const p = c.at(s, x + side * 0.23) // astride the rail, leaning out a little
        b.at([p.x, p.y, p.z], [0, -p.a, -side * 0.05], () => markerPost(b, accent, 1.68, false))
      }
      if (boards.get(j) === side && !road.hides?.(s, side)) {
        // Beside an apron that still widens, the slanted board must stand clear of the rail along its whole length
        const far =
          own && road.kind(s, side) === 'apron'
            ? Math.max(...[-8, -4, 0, 4, 8].map((d) => edge.post(s + d, side) ?? 0))
            : x * side
        const q = c.at(s, side * (far + (c.id === 1 || c.id === 2 ? 1.3 : 1.02)))
        b.at([q.x, q.y, q.z], [0, -q.a - side * 0.889, 0], () => turnSign(b, -side, c.id))
      }
    }
    yield
    // Hot rifts outside the safety fence, limited to isolated runs.
    if (id === 0 || id === 1)
      for (let k = 0; k < 7; k++) {
        const start = ((k + 0.21 * rand()) * L) / 7
        if (
          road.data &&
          [0, 9, 18, 27, 36, 45, 54, 63, 72].some(
            (d) => edge.outer(start + d, side) > 14.3 || road.kind(start + d, side) !== 'rail'
          )
        )
          continue
        groundSheet(
          scene,
          c.id,
          1,
          69,
          4,
          27,
          (f, d) => {
            const p = c.at(
              start + d,
              (13.64 + f * (5 + 2 * Math.sin(d * 0.28)) * Math.sin((PI * d) / 69)) * side
            )
            return [p.x, p.y - 0.123, p.z, f, d / 9, 1]
          },
          'hot'
        )
      }
    if (c.data.floor !== false)
      for (let j = 0; j < L / 4; j++) {
        const size = 0.264 + rand() ** 3 * 3.9,
          s = rand() * L
        const q = c.at(s, side * (14 + size * 2 + rand() * 15))
        if (
          sites.some((p) => Math.hypot(q.x - p.x, q.z - p.z) < p.r + size) ||
          edge.busy(q, size) ||
          taken2?.(q, size)
        )
          continue
        const turn = [rand() * 0.605, rand() * 3, rand() * 0.727]
        if (hole && taken(c, q.x, q.z, size)) continue
        rocks.rock(
          id === 1 ? 0xc7edff : id === 2 ? 0x9eb6ce : 0xeae5e3,
          [q.x, q.y - Math.min(0.49, 0.2 + 0.24 * size), q.z],
          [size * 1.44, size * 0.78, size],
          turn
        )
      }
  }
  yield
  stones(scene, rocks, c.id, id)
  yield
  if (c.id > 0 && c.id < 4) yard(scene, c)
  yield
  if (c.tide)
    for (const [s, x, a] of c.tide.signals()) {
      const p = c.at(s, x)
      b.at([p.x, p.y, p.z], [0, -p.a + a, 0], () => laneSign(b))
    }
  scene.userData.routes = c.turn
    ? null
    : c.id === 3
      ? yield* lanesOn(scene, c)
      : yield* routesLook(scene, c, b)
  if (c.id === 3) {
    sets(scene).after.push((yield* lanesOn(scene, c, true)).ground)
    yield
    flank(scene, c)
  }
  yield
  const tick = roadObjects(scene, c, b)
  scene.userData.rail = b.finish(scene)
  if (c.id === 3) breach(scene, c)
  scene.userData.rail.userData.marked = b.marked
  return tick
}
export function titleTrack(scene, id) {
  const b = new Batch(),
    rand = random(537)
  groundSheet(scene, id, 360, 240, 1, 1, (x, z) => [x - 180, -0.175, z - 220, x / 14, z / 14, 0.55], 'ground')
  groundSheet(scene, id, 78, 31, 1, 1, (x, z) => [x - 39, -0.109, z - 40, x / 9, z / 9, 0.91], 'hot')
  const point = (s, u, h = 0) => [s * 0.707 + u * 0.707, h, -s * 0.707 + u * 0.707]
  groundSheet(
    scene,
    id,
    14,
    70,
    10,
    28,
    (x, z) => {
      const p = point(z - 30, x - 9)
      const lit = 0.93 + 0.22 * Math.cos(x * 1.08) - (0.5 * Math.abs(x - 7)) / 7
      return [...p, x / 8.7, z / 8.7, lit * (1 + 0.28 * (id === 0)), lit, lit]
    },
    'road'
  )
  for (let i = -16; i < 19; i++) {
    for (const x of [-8.49, 4.49]) {
      curb(b, point, i * 1.8, i * 1.8 + 1.8, x - 0.399, x + 0.399, 0.006, i % 2 ? accents[id] : white)
      curb(b, point, i * 1.8, i * 1.8 + 1.8, x - 0.691, x - 0.609, 0.006, white)
    }
    if (i % 3 === 0) curb(b, point, i * 1.8, i * 1.8 + 2.8, 2.81, 2.965, 0.004, 0xd8d6c3)
    const x = -9.19
    b.at(point(i * 1.8, x), [0, -PI / 4, 0], () => {
      b.box(steel, [0, 0.11, 0], [0.309, 0.496, 1.82])
      b.box(i % 3 ? ink : accents[id], [0, 0.36, 0], [0.342, 0.146, 1.82])
      b.box(trim, [0, 0.46, 0], [0.365, 0.077, 1.82])
      if (i % 3 === 0) markerPost(b, amber, 1.07)
    })
    if (i % 3 === 0) glow(scene, 0xff7820, ...point(i * 1.8, x, 0.938), 1.28)
  }
  const rocks = new Batch()
  for (let i = 0; i < 117; i++) {
    const r = 0.209 + rand() * 1.22
    rocks.rock(
      0xf3decb,
      [-35 + rand() * 70, 0, -13 - rand() * 24],
      [r * 1.78, r * 0.62, r],
      [rand() * 0.48, rand() * 5, rand() * 0.71],
      r > 0.97 ? 1 : 0
    )
  }
  stones(scene, rocks, id)
  b.at([10.4, 0.05, -32], [0, -1, 0], () => dish(b), [0.658, 0.658, 0.658])
  b.finish(scene)
}

// A single batch per outpost. Each yard is set back from the energy rail,
// oriented to the tangent and sits on its own raised concrete foundation.
function yard(scene, c) {
  const s = -12,
    side = 1
  const ctr = c.at(s, side * 22),
    h = ctr.y + 0.45
  const base = group(scene, ctr.x, h, ctr.z)
  scene.userData.yard = base
  base.rotation.y = -ctr.a - (side * PI) / 2
  const b = new Batch()
  b.box(0x535360, [0, -12.02, 0], [31, 24, 15])
  b.box(0x8c8b86, [0, -0.05, 0], [31.1, 0.11, 15.1])
  for (const [x, z, size, model, r] of [
    [-9, -1, 1, rocket, 10],
    [3, -1, 1, depot, 13],
    [12, 2, 0.86, robot, 3],
    [0, 6, 0.65, robot, 3],
  ]) {
    b.at([x, 0, z], [0, 0.068 * x, 0], () => model(b), [size, size, size])
    const sh = shadow(base, r, r * 0.78, 0.81)
    sh.position.set(x, 0.04, z)
  }
  b.finish(base)
}
