// How the routes look. The picture is made from course.road.routes alone (routes.js, "WHAT RENDERERS READ"), so a new number there needs no work here.
//   mouths(c)              c.road, but kind() says 'mouth' where a route leaves or joins: no rail, kerb, rock or prop stands there. For renderers only
//   lowered(c)             (x,z) -> metres the coarse ground has to go down there. Its mesh has 7 m between two points and would come up through a lane
//   crossed(c)             ({x,z},r) -> true if a loose rock of radius r would lie on a route
//   routesLook(scene,c)    works in bites (yield*): the strips, their edges, cuttings, banks, floors and legs
//
// A strip is a row of cross sections, 2 m apart. From its middle outwards: the surface, its edge, then the ground: down a bank where the lane lies higher than the
// land, up a cut where it lies lower, until it meets the land. What stands on legs or runs through a tunnel has no ground beside it.
import * as T from 'three'
import { clamp, lerp, Batch } from './mesh.js'
import { boostPad } from './props.js'
import { surfaceMaterial, METRES } from './surface.js'
import { Road } from './roads.js'
import { caves } from './cave.js'
import { iceways } from './iceways.js'
const TOP = 0.32 // the picture of the road lies that much above course.ground
const REACH = 13,
  STEP = 2 // metres of fine ground beside a lane; metres between two cross sections
// Metres from its middle to where its ground ends on side q: wider than half() in a mouth, where the ground goes on to the tarmac, narrower where another route takes its room
// On Io the picture reaches further than the limit, see margin.js
const broad = (r, u, q) => (r.drawn ? r.drawn(u, q) : r.wide(u, q)),
  wide = broad
const wrap = (n, m) => ((n % m) + m) % m,
  list = (c) => c.road.routes?.list ?? [],
  long = (r) => (r.d.deep ? r.d.lip : r.d.under ? -1 : r.long)
// Legs or a body down to the ground: an author may say so, otherwise what stands higher than 3 m has legs
const ROCK = ['tube', 'rafts', 'lakebed'],
  stands = (r) => r.d.body ?? (r.kind === 'master' || ROCK.includes(r.id) ? 'rock' : 'legs')

// Where a lane runs so close beside the main road that a rail (it stands 1.5 m outside the limit) would reach into it: per side one flag for every metre of the lap
const SETS = new WeakMap()
function gates(c) {
  if (SETS.has(c)) return SETS.get(c)
  const L = Math.ceil(c.len),
    G = [new Uint8Array(L), new Uint8Array(L)],
    o = {}
  G.free = [new Float32Array(L).fill(99), new Float32Array(L).fill(99)]
  const mark = (s, q) => {
    for (let d = -2; d <= 2; d++) G[q < 0 ? 0 : 1][wrap(Math.round(s) + d, L)] = 1
  }
  for (const r of list(c)) {
    if (r.d.own) continue // rail and kerb stand there until the strike
    for (const m of r.mouths) for (let s = m.s0; s <= m.s1; s++) mark(s, m.side)
    for (let u = 0; u <= long(r); u += 1) {
      const p = r.point(u, 0, o),
        m = c.project(p.x, p.z, r.s(u)),
        q = m.side < 0 ? -1 : 1,
        F = G.free[q < 0 ? 0 : 1],
        to = wide(r, u, -q),
        off = wide(r, u, q)
      for (let d = -2; d <= 2; d++) {
        const i = wrap(Math.round(m.s) + d, L)
        F[i] = Math.min(F[i], Math.abs(m.side) - to)
      }
      if (
        p.y - c.ground(p.x, p.z) < 3 &&
        Math.abs(m.side) - to < c.road.routes.rim(m.s, q) + 2.5 &&
        Math.abs(m.side) + off > c.road.half(m.s)
      )
        mark(m.s, q)
      if (c.id === 3 && r.apron(u, -q) > 0.3 && !r.hole(u))
        for (let x = r.half(u); ; x += 1.5) {
          const y = Math.min(x, to),
            e = r.point(u, -q * y, {}),
            n = c.project(e.x, e.z, r.s(u))
          if (
            Math.abs(r.top(u, -q * y) - c.ground(e.x, e.z)) < 1.5 &&
            n.side * q > 0 &&
            Math.abs(n.side) < c.road.routes.rim(n.s, q) + 2.2 &&
            Math.abs(n.side) > c.road.half(n.s)
          )
            mark(n.s, q)
          if (y === to) break
        }
    }
  }
  SETS.set(c, G)
  return G
}
export const atMouth = (c, s, q) => !!gates(c)[q < 0 ? 0 : 1][wrap(Math.floor(s), Math.ceil(c.len))]
// Where the main road's limit has moved out for those who fall from a route: no rail either, he stands on open ground
const moved = (c, s, q) =>
  c.road.limit(s, q) > c.road.routes.rim(s, q) + 0.4 || (c.id === 0 && !!c.road.routes.loam?.(s, q))
// Shapes that only the picture knows: [metre of the lane, metres that the two banks beside it rise above its walls]. By them one sees the ridge on Europa over the top of the bend, and the trough is a run between banks behind its gate
const CREST = {
  ridge: [
    [2, 0],
    [22, 7],
    [130, 6],
    [154, 0],
  ],
  trough: [
    [78, 0],
    [100, 3.4],
    [140, 3.4],
    [165, 1.4],
    [262, 1.4],
    [285, 0],
  ],
}
// The main road without any routes: the engine calls every edge 'open' that it moves out
const PLAIN = new WeakMap(),
  plain = (c) => {
    let r = PLAIN.get(c)
    if (!r) PLAIN.set(c, (r = new Road(c)))
    return r
  }
const scrap = (c, s, q) => {
  const m = (d) => atMouth(c, s + d, q) || moved(c, s + d, q)
  let a = 0,
    b = 0
  while (a < 18 && !m(-a - 1)) a++
  while (b < 18 && !m(b + 1)) b++
  return a + b < 18
}
export const mouths = (c) =>
  c.road.routes
    ? Object.create(c.road, {
        kind: {
          value: (s, q) => {
            const k = plain(c).kind(s, q)
            return k === 'bridge'
              ? k
              : atMouth(c, s, q) || moved(c, s, q) || (c.id === 3 && scrap(c, s, q))
                ? 'mouth'
                : k
          },
        },
        near: { value: (s, q) => Math.min(c.road.limit(s, q), c.road.routes.rim(s, q)) },
        // How far the gravel beside the tarmac reaches: up to the lane that runs there
        gravel: {
          value: (s, q) =>
            Math.min(
              c.road.routes.rim(s, q) + 3.55,
              Math.max(
                c.road.half(s) + 0.4,
                gates(c).free[q < 0 ? 0 : 1][wrap(Math.floor(s), Math.ceil(c.len))] - 0.3
              )
            ),
        },
        // An arrow board of a bend must not stand before the mouth of a lane
        hides: {
          value: (s, q) => {
            for (let d = 0; d < 34; d += 2) if (atMouth(c, s + d, q)) return true
            return false
          },
        },
      })
    : c.road

// Every strip near (x,z): f(strip,u,q)
const around = (c, x, z, m, f) => {
  for (const r of list(c)) {
    if (r.d.under) continue
    const b = r.box
    if (!c.turn && (x < b[0] - m || x > b[1] + m || z < b[2] - m || z > b[3] + m)) continue
    r.find(x, z)
    const { u, q } = r
    if (u > -m && u < r.long + m) f(r, u, q)
  }
}
export function lowered(c, own = false) {
  if (!c.road.routes) return () => 0
  return (x, z) => {
    let k = 0
    const y = c.ground(x, z)
    around(c, x, z, 12, (r, u, q) => {
      if (r.d.wild || !r.d.own === own) return
      const e = Math.abs(q) - wide(r, clamp(u, 0, r.long), q || 1)
      if (
        (c.id === 3 && (u > r.long || e > 7 - 4.8 * clamp((u - r.long + 10) / 8))) ||
        e > 7 ||
        u < -4 ||
        u > r.long + 4 ||
        r.roofed(u) ||
        r.hole(u)
      )
        return
      const h = r.top(clamp(u, 0, r.long), 0) - y
      if (h > 2.5) return
      k = Math.max(k, 1.3 - Math.min(0, h) * 1.15)
    })
    return k
  }
}
export function crossed(c) {
  if (!c.road.routes) return null
  // Its own distances: r.find knows only what lies near a lane, and the foot of a crater reaches 70 m
  const dots = []
  for (const r of list(c))
    for (let u = 0; u <= long(r) * (r.d.deep ? 1.8 : 1); u += 3) {
      const m = r.point(u, 0, {})
      if (r.roofed(u) && c.ground(m.x, m.z) - m.y > 10) continue
      dots.push([m.x, m.z, Math.max(wide(r, u, 1), wide(r, u, -1))])
    }
  for (const {
    d: { hall: h },
  } of caves(c))
    if (h) dots.push([h.x, h.z, h.r + 2]) // no rock may hang through the roof of a hall
  return (p, w) =>
    dots.some(([x, z, h]) => {
      const a = p.x - x,
        b = p.z - z,
        d = h + w + 1.6
      return a * a + b * b < d * d
    })
}

// ---- What the lanes are made of. Textures are the game's own (surface.js): [course whose paint it is, kind, brightness r g b]
// floor, rut: how dark the two wheel tracks are, rim: the rocks along a wall, dust: what lies loose on it and gets carried onto the tarmac
const DRESS = {
  0: {
    any: { floor: [0, 'ground', [0.95, 0.92, 0.9]], rut: 0.5, rim: [0, 'cliff'], dust: [0, 'ground'] },
    gully: { floor: [0, 'ground', [1, 0.97, 0.92]], rut: 0.42 },
    low: { floor: [5, 'shoulder', [3.0, 2.5, 2.0]], rut: 0.62 },
    slag: { floor: [5, 'ground', [2.9, 2.45, 2.3]], rut: 0.6, snap: true },
    slagfloor: { floor: [5, 'shoulder', [1.9, 1.6, 1.4]], rut: 0.8, from: 3.5 },
    ash: { floor: [0, 'shoulder', [0.85, 0.85, 0.85]], rut: 0.8 },
    terrace: { floor: [5, 'ground', [4.0, 3.65, 3.3]], rut: 0.72 },
    tube: {
      floor: [5, 'ground', [3.0, 2.9, 2.95]],
      rut: 0.66,
      rim: [5, 'cliff', [2.6, 2.4, 2.4]],
      dust: [5, 'ground'],
      out: 0.8,
    },
    rafts: {
      floor: [5, 'ground', [3.0, 2.9, 2.95]],
      rut: 0.72,
      rim: [5, 'cliff', [2.6, 2.4, 2.4]],
      dust: [5, 'ground'],
    },
    lakebed: {
      floor: [5, 'ground', [2.7, 2.55, 2.6]],
      rut: 0.9,
      rim: [5, 'cliff', [2.6, 2.4, 2.4]],
      from: 137,
    },
  },
} // snap: its edges before a leap are broken off, and molten slag shines on them from below. out: from this share of it on the ground beside it is the map's own. from: only from this metre on. Before it there is the lake, and that is drawn already
const dress = (c, r) => {
  const m = DRESS[c.id],
    id = Math.min(c.id, 6)
  return {
    floor: [id, 'shoulder', [1, 1, 1]],
    rut: 0.7,
    rim: [id, 'cliff'],
    dust: [id, 'ground'],
    scree: [id, 'shoulder', [1, 1, 1]],
    ...m?.any,
    ...m?.[r.id],
  }
}
const LOW = new T.Vector3(-0.85, 0.48, 0.21).normalize() // the sun, as on the stones beside the road
const sunny = (n) => 0.13 + 0.95 * clamp(n[0] * LOW.x + n[1] * LOW.y + n[2] * LOW.z) + 0.17 * clamp(n[1])
const rocky = (n, o = []) => {
  const l = 0.87 * clamp(n[0] * LOW.x + n[1] * LOW.y + n[2] * LOW.z) + 0.19 * clamp(n[1]),
    w = 0.34 * clamp((n[1] - 0.6) * 3)
  o[0] = 0.14 + l * 1.1 + w * (l + 0.1) * 2.75
  o[1] = 0.16 + l + w * (l + 0.1) * 1.32
  o[2] = 0.27 + 0.82 * l - w * (l + 0.1) * 0.37
  return o
}
const hash = (i, j = 0) => {
  let h = Math.imul(Math.floor(i), 374761393) ^ Math.imul(Math.floor(j), 668265263)
  h = Math.imul(h ^ (h >>> 13), 1103515245)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
const wave = (x, k = 0) => {
  const i = Math.floor(x),
    t = x - i
  return lerp(hash(i, k), hash(i + 1, k), t * t * (3 - 2 * t))
}
// One mesh for each picture, whatever lane it belongs to
class Paint {
  constructor(rock = []) {
    this.sets = new Map()
    this.rock = rock
  }
  set(id, kind, soft = false) {
    const k = kind + id + (soft ? '~' : '')
    if (!this.sets.has(k)) this.sets.set(k, { id, kind, soft, p: [], u: [], c: [], i: [] })
    return this.sets.get(k)
  }
  // P: corners [x,y,z] in turn, U: their uv in metres, C: their colours
  quad([id, kind], P, U, C, soft) {
    // the land's own sulphur does not hang into the hall of a cave, not even by a corner
    if (id === 0 && kind === 'ground')
      for (const k of this.rock) {
        const m = [0, 1, 2].map((e) => P.reduce((a, p) => a + p[e], 0) / P.length)
        for (const [x, y, z] of [m, ...P])
          if (k.hollow(x, y, z) > (y === m[1] ? -1 : 0) && Math.abs(y - k.column(x, z).floor) > 2.5) return
      }
    const s = this.set(id, kind, soft),
      n = s.p.length / 3,
      m = 1 / METRES[kind]
    P.forEach((p, k) => {
      s.p.push(p[0], p[1], p[2])
      s.u.push(U[k][0] * m, U[k][1] * m)
      s.c.push(...C[k])
    })
    s.i.push(n, n + 1, n + 2)
    if (P.length > 3) s.i.push(n, n + 2, n + 3)
  }
  // A sheet of loose ground: G[i][j] = [x,y,z], or null where there is none. Its corners share one normal, so it is round and not made of slabs. shade(normal,corner) -> light
  sheet(skin, G, shade) {
    const at = (i, j) => G[i]?.[j],
      N = G.map((L, i) =>
        L?.map((p, j) => {
          const a = at(i - 1, j) ?? p,
            b = at(i + 1, j) ?? p,
            c = at(i, j - 1) ?? p,
            d = at(i, j + 1) ?? p,
            u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
            v = [d[0] - c[0], d[1] - c[1], d[2] - c[2]]
          let x = u[1] * v[2] - u[2] * v[1],
            y = u[2] * v[0] - u[0] * v[2],
            z = u[0] * v[1] - u[1] * v[0]
          const l = (Math.hypot(x, y, z) || 1) * (y < 0 ? -1 : 1)
          return shade([x / l, y / l, z / l], p)
        })
      )
    for (let i = 1; i < G.length; i++)
      if (G[i] && G[i - 1])
        for (let j = 1; j < G[i].length; j++) {
          const P = [G[i - 1][j - 1], G[i][j - 1], G[i][j], G[i - 1][j]]
          this.quad(
            skin,
            P,
            P.map((p) => [p[0], p[2]]),
            [N[i - 1][j - 1], N[i][j - 1], N[i][j], N[i - 1][j]].map((l) => [l, l, l])
          )
        }
  }
  finish(scene) {
    const out = []
    for (const s of this.sets.values()) {
      const g = new T.BufferGeometry()
      g.setAttribute('position', new T.Float32BufferAttribute(s.p, 3))
      g.setAttribute('uv', new T.Float32BufferAttribute(s.u, 2))
      g.setAttribute('color', new T.Float32BufferAttribute(s.c, s.soft ? 4 : 3))
      g.setIndex(s.i)
      let m = surfaceMaterial(s.id, s.kind)
      if (s.soft)
        m = new T.MeshBasicMaterial({
          map: m.map,
          vertexColors: true,
          transparent: true,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -2,
          side: T.DoubleSide,
          forceSinglePass: true,
        })
      else m.side = T.DoubleSide
      const o = new T.Mesh(g, m)
      o.name = 'lane ' + s.kind + s.id + (s.soft ? ' dust' : '')
      if (s.soft) o.renderOrder = 1
      else scene.userData.iceLight?.apply(o)
      scene.add(o)
      out.push(o)
    }
    return out
  }
}
const normal = (a, b, c) => {
  const ux = b[0] - a[0],
    uy = b[1] - a[1],
    uz = b[2] - a[2],
    vx = c[0] - a[0],
    vy = c[1] - a[1],
    vz = c[2] - a[2]
  let x = uy * vz - uz * vy,
    y = uz * vx - ux * vz,
    z = ux * vy - uy * vx
  const l = Math.hypot(x, y, z) || 1
  if (y < 0) {
    x = -x
    y = -y
    z = -z
  }
  return [x / l, y / l, z / l]
}
const loose = (v, p) => (0.08 + sunny(v) * 0.86) * (0.94 + 0.1 * Math.sin(p[0] * 0.7 + p[2] * 0.4))
export function* routesLook(scene, c, batch) {
  const R = list(c).filter((r) => !r.d.under)
  if (!R.length || scene.userData.ownRoutes) return null // ownRoutes: this map draws its routes itself (Juniper Heights)
  if (c.id === 1) return iceways(scene, c, R) // Europa too
  const g = new Paint(caves(c)),
    road = c.road,
    o = {}
  // Floor of the main road or of another lane at (x,z), where the ground beside lane r may not come up through it. 1e9 where there is none
  const floor = (x, z, r, s) => {
    let y = 1e9
    const p = c.project(x, z, s)
    if (Math.abs(p.side) < road.routes.rim(p.s, p.side) + 3.5) y = c.ground(x, z) - 0.25
    around(c, x, z, 2, (t, u, q) => {
      if (
        t !== r &&
        u >= 0 &&
        u <= t.long &&
        !t.hole(u) &&
        !t.roofed(u) &&
        Math.abs(q) < wide(t, u, q || 1) + 1.2
      )
        y = Math.min(y, t.top(u, q) - 0.3)
    })
    return y
  }
  for (const r of R) {
    // A floor for the fallen that lies higher than a lane it overlaps ends where that lane's ground begins (the ash hung over the right half of the gully, .8 m high)
    const wide = (t, u, q) => {
      let w = broad(t, u, q)
      if (t !== r || r.kind !== 'catch' || r.begins) return w
      for (; w > 0.6; w -= 0.25) {
        const a = r.point(u, Math.sign(q || 1) * w, o),
          x = a.x,
          y = a.y,
          z = a.z
        if (
          !R.some((t) => {
            if (t.kind === 'catch' || t.begins) return false
            t.find(x, z)
            if (!(t.u > 0 && t.u < t.long) || t.hole(t.u) || Math.abs(t.q) > broad(t, t.u, t.q || 1) + 0.15)
              return false
            const h = t.top(t.u, t.q)
            return h < y - 0.12 && h > y - 2.5
          })
        )
          break
      }
      return w
    }
    const cave = caves(c).find((k) => k.ways.includes(r)),
      guest = !!(r.begins || r.ends),
      D = dress(c, r),
      n = Math.max(4, Math.round(r.long / STEP)),
      h = r.long / n,
      rows = [],
      J = 10,
      seed = r.k * 17
    // Colour at a place on the floor or a rim, with the light of the cave if there is one
    const lit = (p, m, k) => {
      const t = cave?.tint(p[0], p[1], p[2], m)
      return t ? k.map((v, i) => v * lerp(1, t.rgb[i] / 2.2, t.m)) : k
    }
    for (let i = 0; i <= n; i++) {
      if (i % 6 === 0) yield
      const u = i * h,
        L = wide(r, u, -1),
        W = wide(r, u, 1),
        row = { u, w: { [-1]: L, 1: W }, s: r.s(u), a: -L, b: W }
      const m = r.point(u, 0, o)
      row.y = m.y
      row.x = m.x
      row.z = m.z
      row.land = guest && cave ? cave.d.lake - 0.3 : c.ground(m.x, m.z)
      row.main = c.project(m.x, m.z, row.s)
      // Where it lies on the main road or its floor runs into it at the same height, its own surface begins at the edge of the tarmac
      const off = (q) => {
          const a = r.point(u, q, o),
            m = c.project(a.x, a.z, row.s)
          return Math.abs(a.y - c.ground(a.x, a.z)) > 0.9 ? 9 : Math.abs(m.side) - road.half(m.s) + 0.12
        },
        l = off(-L),
        w = off(W)
      // A lane that leaves another one: its own surface begins where the other one's ends
      if (guest) {
        const t = u < r.long / 2 ? r.begins : r.ends,
          q0 = u < r.long / 2 ? 0 : r.long,
          near = (q) => {
            const a = r.point(u, q, o)
            if (!t) return 9
            t.find(a.x, a.z)
            return t.u < 0 || t.u > t.long || Math.abs(a.y - t.top(t.u, t.q)) > 0.9
              ? 9
              : Math.abs(t.q) - wide(t, t.u, t.q || 1) + 0.04
          },
          l = near(-L),
          w = near(W)
        void q0
        if (l < 0 && w < 0) row.a = row.b = l > w ? -L : W
        else
          for (const e of [-1, 1])
            if ((e < 0 ? l : w) < 0) {
              let lo = e < 0 ? -L : W,
                hi = e < 0 ? W : -L
              for (let k = 0; k < 14; k++) {
                const m = (lo + hi) / 2
                if (near(m) < 0) lo = m
                else hi = m
              }
              if (e < 0) row.a = hi
              else row.b = hi
            }
      } else if (r.roofed(u)) {
      } else if (l < 0 && w < 0) row.a = row.b = l > w ? -L : W
      else
        for (const e of [-1, 1])
          if ((e < 0 ? l : w) < 0) {
            let lo = e < 0 ? -L : W,
              hi = e < 0 ? W : -L
            for (let k = 0; k < 14; k++) {
              const m = (lo + hi) / 2
              if (off(m) < 0) lo = m
              else hi = m
            }
            if (e < 0) row.a = hi
            else row.b = hi
          }
      row.on = [row.a > -L + 0.01, row.b < W - 0.01]
      row.p = []
      row.q = []
      for (let j = 0; j <= J; j++) {
        const q = lerp(row.a, row.b, j / J),
          a = r.point(u, q, o)
        row.q.push(q)
        row.p.push([a.x, a.y + TOP + (r.kind === 'catch' ? -0.09 : 0.05), a.z])
      }
      rows.push(row)
    }
    // How light the floor is at (u,q): two wheel tracks, loose stuff at its edges, patches
    const tone = (u, q, w) => {
      const e = Math.abs(q) / w,
        t = Math.min(
          Math.abs(q + 1.05 + 0.3 * Math.sin(u * 0.05 + seed)),
          Math.abs(q - 1.05 - 0.25 * Math.sin(u * 0.043 + seed + 2))
        )
      return (
        lerp(D.rut, 1, clamp((t - 0.28) / 0.75)) *
        (1.02 - 0.34 * clamp((e - 0.72) / 0.3) ** 2) *
        (0.88 + 0.24 * wave(u * 0.11 + q * 0.07, seed))
      )
    }
    const joins = (u, q) => {
      const a = r.point(u, q * (wide(r, u, q) + 0.5), o),
        y = a.y
      return R.some((t) => {
        if (t === r || (t.kind === 'catch' && !r.begins)) return false
        t.find(a.x, a.z)
        return (
          t.u > 0 &&
          t.u < t.long &&
          !t.hole(t.u) &&
          Math.abs(t.q) < wide(t, t.u, t.q || 1) + 0.3 &&
          Math.abs(t.top(t.u, t.q) - y) < 0.9
        )
      })
    }
    const tarmac = (p) => {
      const m = c.project(p[0], p[2])
      return Math.abs(m.side) < road.half(m.s) - 0.4
    }
    // What stands at the edge of piece i on side q: nothing (null), or loose blocks, or where somebody may stand beside it because he fell a low swell of dust he drives over (free)
    const rims = {},
      rim = (i, q) => {
        const key = i + '/' + q
        if (key in rims) return rims[key]
        const A = rows[i],
          B = rows[i + 1],
          mid = A && B ? (A.u + B.u) / 2 : 0
        if (!A || !B || r.hole(mid) || mid < (D.from ?? 0)) return (rims[key] = null)
        const k = q < 0 ? 0 : J,
          a = A.p[k],
          b = B.p[k]
        if (
          !r.wall(mid, q) ||
          r.free.some((f) => f.q === q && mid >= f.u0 - 1 && mid <= f.u1 + 1) ||
          (guest && joins(mid, q)) ||
          (tarmac(a) && tarmac(b)) ||
          A.on[k ? 1 : 0] ||
          B.on[k ? 1 : 0]
        )
          return (rims[key] = null)
        const under = r.roofed(mid),
          f = r.point(mid, q * (wide(r, mid, q) + 4), o),
          m = c.project(f.x, f.z, A.s),
          e1 = r.point(mid, q * (wide(r, mid, q) + 1.6), o),
          free =
            !cave &&
            Math.abs(m.side) < road.limit(m.s, m.side) - 0.5 &&
            A.p[k][1] - c.ground(e1.x, e1.z) < 1.1
        // Where karts drive on its other side too, on the main road or on another lane, it is no higher than a kerb: it stood between them and their lens
        const at = r.point(mid, q * (wide(r, mid, q) + 0.7), o),
          X = at.x,
          Y = at.y,
          Z = at.z,
          by = c.project(X, Z, A.s),
          crowd =
            !free &&
            ((!under &&
              Math.abs(by.side) < road.limit(by.s, by.side) + 1.9 &&
              Math.abs(Y - c.ground(X, Z)) < 1.3) ||
              R.some((t) => {
                if (t === r) return false
                t.find(X, Z)
                return (
                  t.u > 0 &&
                  t.u < t.long &&
                  !t.hole(t.u) &&
                  Math.abs(t.q) < broad(t, t.u, t.q || 1) + 0.6 &&
                  Math.abs(t.top(t.u, t.q) - Y) < 1.3
                )
              }))
        return (rims[key] = { free, crowd })
      }
    // Two or three blocks alone in the sand look like splinters: a run of less than ten metres in the open, with a swell at one of its ends, is a swell as well
    const lone = (i, q) => {
      if (cave) return false
      let a = i,
        b = i
      while (rim(a - 1, q) && !rim(a - 1, q).free) a--
      while (rim(b + 1, q) && !rim(b + 1, q).free) b++
      return b - a < 5 && !!(rim(a - 1, q)?.free || rim(b + 1, q)?.free)
    }
    const swell = { [-1]: Array(n + 1).fill(null), 1: Array(n + 1).fill(null) }
    for (let i = 0; i < n; i++) {
      if (i % 6 === 0) yield
      const A = rows[i],
        B = rows[i + 1],
        mid = (A.u + B.u) / 2
      if (r.hole(mid) || mid < (D.from ?? 0)) continue
      if (A.b - A.a > 0.02 || B.b - B.a > 0.02)
        for (let j = 0; j < J; j++) {
          const P = [A.p[j], B.p[j], B.p[j + 1], A.p[j + 1]],
            m = normal(P[0], P[1], P[2]),
            l = sunny(m)
          g.quad(
            D.floor,
            P,
            [
              [A.q[j], A.u],
              [B.q[j], B.u],
              [B.q[j + 1], B.u],
              [A.q[j + 1], A.u],
            ],
            [
              [A, j],
              [B, j],
              [B, j + 1],
              [A, j + 1],
            ].map(([R, k]) => {
              const t = l * tone(R.u, R.q[k], Math.max(R.w[-1], R.w[1]))
              return lit(
                R.p[k],
                m,
                D.floor[2].map((v) => v * t)
              )
            })
          )
        }
      const high = Math.min(A.y - A.land, B.y - B.land),
        legs = stands(r) === 'legs' && high > 2.2,
        under = r.roofed(mid)
      for (const q of [-1, 1]) {
        const k = q < 0 ? 0 : J,
          a = A.p[k],
          b = B.p[k],
          out = (R, d, y) => {
            const a = r.point(R.u, q * (R.w[q] + d), o)
            return [a.x, y, a.z]
          }
        // Its edge: a rim of broken rock. Where somebody may stand beside it because he fell, it is a low swell of dust he drives over
        const edge = rim(i, q)
        if (edge) {
          const free = edge.free || lone(i, q),
            crowd = !free && edge.crowd
          // Loose blocks, each with its own height, lean and light; in the swell of dust they are only bumps
          if (free) {
            const ridge = (R, k) => {
              const y = R.p[q < 0 ? 0 : J][1],
                H = 0.13 + 0.17 * wave(k * 0.31, seed + q),
                w = 0.75 + 0.5 * wave(k * 0.23, seed + q + 4)
              return [
                [-0.25, -0.05],
                [0.2 * w, 0.55 * H],
                [0.6 * w, H],
                [1.05 * w, 0.7 * H],
                [1.7 * w, -0.12],
                [2.6 * w, -0.6],
              ].map(([d, h]) => out(R, d, y + h))
            }
            swell[q][i] = ridge(A, i)
            swell[q][i + 1] = ridge(B, i + 1)
            continue
          }
          const e = i,
            v = hash(e + seed * 31, q),
            w = hash(e * 3 + seed, q + 5),
            t0 = hash(e * 7 + seed, q + 9),
            f1 = under ? 0.7 : 1,
            high1 = free
              ? 0.2
              : crowd
                ? 0.17 + 0.1 * v
                : r.soft
                  ? 0.5
                  : cave && under
                    ? 0.34 + 0.3 * v * v
                    : 0.5 + 0.42 * v + (w > 0.84 ? 0.6 : 0),
            turn = free ? 0 : 0.16 * (t0 - 0.5),
            low = (R) =>
              r.room
                ? lerp(0.15, 1, r.room(R.u, q) ** 2) * (r.begins ? lerp(0.55, 1, clamp((R.u - 5) / 6)) : 1)
                : 1
          const sec = (R, k, z) => {
              const y = R.p[k2][1],
                d = turn * z,
                H = high1 * low(R)
              return [
                out(R, -0.06 + d * 0.4, y - 0.05),
                out(R, 0.08 + 0.26 * w + d, y + H * (0.62 + 0.2 * t0)),
                out(R, 0.4 + 0.3 * v + d, y + H * (1 + 0.12 * z * (t0 - 0.5))),
                out(R, (1.0 + 0.4 * w) * f1 + d, y + H * (0.4 + 0.3 * v)),
                out(R, 1.5 * f1, y - 0.55),
              ]
            },
            k2 = q < 0 ? 0 : J
          const S = sec(A, i, -1),
            Q = sec(B, i + 1, 1),
            inn = r.point(mid, q * (wide(r, mid, q) - 1), o),
            tint = free ? [1, 1, 1] : (D.rim[2] ?? [1, 1.06, 0.93]),
            own = 0.84 + 0.36 * t0,
            d = free ? D.dust : D.rim,
            sh = (e * 3.7) % 16
          for (let j = 0; j < 4; j++) {
            const P = [S[j], Q[j], Q[j + 1], S[j + 1]]
            let n = normal(P[0], P[1], P[2])
            if (j === 0) {
              const x = inn.x - P[0][0],
                z = inn.z - P[0][2]
              if (n[0] * x + n[2] * z < 0) n = [-n[0], Math.abs(n[1]), -n[2]]
            }
            const C = free
              ? [1, 1, 1].map(() => sunny(n))
              : rocky(n).map((x, m) => x * own * (j === 0 ? 0.9 : j === 3 ? 0.75 : 1.08) * tint[m])
            g.quad(
              d,
              P,
              [
                [j * 0.8 + sh, sh],
                [j * 0.8 + sh, sh + STEP * 1.2],
                [j * 0.8 + 0.8 + sh, sh + STEP * 1.2],
                [j * 0.8 + 0.8 + sh, sh],
              ],
              P.map((p) => lit(p, n, C))
            )
          }
          if (!free) {
            const n = [-(Q[1][0] - S[1][0]) / STEP, 0.1, -(Q[1][2] - S[1][2]) / STEP],
              C = rocky(n).map((x, m) => x * own * 0.8 * tint[m])
            for (const T of [
              [S[0], S[1], S[2]],
              [S[0], S[2], S[3]],
              [S[0], S[3], S[4]],
            ])
              g.quad(
                d,
                T,
                T.map((p) => [p[0] + p[2], p[1]]),
                T.map((p) => lit(p, n, C))
              )
          }
        }
        // An open edge with a drop behind it: a light lip where the dust stops, and the broken face below
        if (!r.wall(mid, q) && high > 0.6 && !joins(mid, q)) {
          const e = (R, k) => 0.05 + 0.22 * hash(k, q),
            a1 = out(A, -1.1, a[1] + 0.03),
            b1 = out(B, -1.1, b[1] + 0.03),
            a2 = out(A, e(A, i), a[1] + 0.06),
            b2 = out(B, e(B, i + 1), b[1] + 0.06),
            a3 = out(A, 0.45 * hash(i, 3) - 0.1, a[1] - 1.2),
            b3 = out(B, 0.45 * hash(i + 1, 3) - 0.1, b[1] - 1.2),
            U = [
              [a1[0], a1[2]],
              [b1[0], b1[2]],
              [b2[0], b2[2]],
              [a2[0], a2[2]],
            ],
            V = [
              [0, A.u],
              [0, B.u],
              [1.2, B.u],
              [1.2, A.u],
            ]
          g.quad(
            D.dust,
            [a1, b1, b2, a2],
            U,
            [0, 0, 0.9, 0.9].map((k) => [1.02, 1, 0.95, k]),
            true
          )
          g.quad(
            D.rim,
            [a2, b2, b3, a3],
            V,
            Array(4).fill(rocky([q * 0.7, 0.2, 0.3]).map((x) => x * (0.8 + 0.4 * hash(i, seed))))
          )
        }
        if (legs) {
          const d = (y) => y - 0.7,
            a4 = out(A, 0.1, d(a[1])),
            b4 = out(B, 0.1, d(b[1])),
            K = [0.5, 0.5, 0.55]
          g.quad(
            D.rim,
            [a, b, b4, a4],
            [
              [0, A.u],
              [0, B.u],
              [1, B.u],
              [1, A.u],
            ],
            Array(4).fill(K)
          )
          if (q > 0) {
            const e = r.point(A.u, -A.w[-1], o),
              e1 = [e.x, d(e.y + TOP), e.z],
              f = r.point(B.u, -B.w[-1], o),
              f1 = [f.x, d(f.y + TOP), f.z]
            g.quad(
              D.rim,
              [a4, b4, f1, e1],
              [
                [0, A.u],
                [0, B.u],
                [9, B.u],
                [9, A.u],
              ],
              Array(4).fill([0.25, 0.25, 0.3])
            )
          }
          if (i % 6 === 3) {
            const x = out(A, -0.7, 0),
              y0 = c.ground(x[0], x[2]) - 1,
              y1 = a[1] - 0.7,
              z = 0.6
            for (const [X, Z, X1, Z1] of [
              [-z, -z, z, -z],
              [z, -z, z, z],
              [z, z, -z, z],
              [-z, z, -z, -z],
            ])
              g.quad(
                D.rim,
                [
                  [x[0] + X * 1.5, y0, x[2] + Z * 1.5],
                  [x[0] + X1 * 1.5, y0, x[2] + Z1 * 1.5],
                  [x[0] + X1, y1, x[2] + Z1],
                  [x[0] + X, y1, x[2] + Z],
                ],
                [
                  [0, y0],
                  [1, y0],
                  [1, y1],
                  [0, y1],
                ],
                Array(4).fill(rocky([X, 0, Z]))
              )
          }
        }
      }
      // Where the ground ends across the lane: a broken face, and the light lip before it
      for (const [R, to] of [
        [A, A.u - h / 2],
        [B, B.u + h / 2],
      ])
        if (
          r.hole(to) ||
          ((stands(r) !== 'rock' || cave) &&
            ((R === A && i === 0 && !r.begins) || (R === B && i === n - 1 && !r.ends)) &&
            R.y - R.land > 0.6)
        )
          for (let j = 0; j < J; j++) {
            const a = R.p[j],
              b = R.p[j + 1],
              y = guest ? Math.max(R.land - 1, a[1] - 1.5) : R.land - 1,
              U = [
                [j, a[1]],
                [j + 1, b[1]],
                [j + 1, y],
                [j, y],
              ]
            const e = r.heading(R.u),
              f = R === B ? 1 : -1,
              m = [f * Math.sin(e), -0.25, -f * Math.cos(e)],
              Q = [a, b, [b[0], y, b[2]], [a[0], y, a[2]]]
            g.quad(
              D.rim,
              Q,
              U,
              [0.8, 0.8, 0.35, 0.35].map((k, i) =>
                cave
                  ? lit(Q[i], m, [k * 0.7, k * 0.7, k * 0.7])
                  : D.snap && i > 1
                    ? [1.5, 0.42, 0.1]
                    : rocky([0, 0.3, 1]).map((v) => v * k)
              )
            )
            if (D.snap && r.hole(to)) {
              const F = [Math.sin(e) * f, -Math.cos(e) * f],
                H = (k) => hash(j * 5 + k, seed + f + 4),
                at = (p, d, h) => [p[0] + F[0] * d, p[1] - h, p[2] + F[1] * d],
                l = 0.12 + 1.0 * H(1),
                w = 0.12 + 1.0 * H(2),
                d = 0.02 + 0.1 * H(3),
                t = 0.34 + 0.3 * H(4),
                S = [at(a, l, d), at(b, w, d)],
                T = [at(a, l * 0.8, d + t), at(b, w * 0.8, d + t)],
                v = D.floor[2].map((x) => x * (0.42 + 0.22 * H(5))),
                glow = [
                  [0.62, 0.5, 0.46],
                  [0.62, 0.5, 0.46],
                  [1.25, 0.38, 0.1],
                  [1.25, 0.38, 0.1],
                ]
              g.quad(
                D.floor,
                [a, b, S[1], S[0]],
                [
                  [R.q[j], R.u],
                  [R.q[j + 1], R.u],
                  [R.q[j + 1], R.u + w],
                  [R.q[j], R.u + l],
                ],
                [v, v, v, v]
              )
              g.quad(
                D.rim,
                [S[0], S[1], T[1], T[0]],
                [
                  [j, 0],
                  [j + 1, 0],
                  [j + 1, 0.6],
                  [j, 0.6],
                ],
                glow
              )
              for (const [p, s, z] of [
                [a, S[0], T[0]],
                [b, S[1], T[1]],
              ])
                g.quad(
                  D.rim,
                  [p, s, z, at(p, 0, d + t)],
                  [
                    [0, 0],
                    [1, 0],
                    [1, 0.6],
                    [0, 0.6],
                  ],
                  glow
                )
              continue
            }
            if ((r.hole(to) && R === B) || (R === B && i === n - 1 && r.d.leave !== 'drop')) {
              const f = (q) => {
                const e = r.point(R.u - 1.5 - 0.9 * hash(j + q, seed), lerp(-R.w[-1], R.w[1], (j + q) / J), o)
                return [e.x, e.y + TOP + 0.07, e.z]
              }
              g.quad(
                D.dust,
                [f(0), f(1), [b[0], b[1] + 0.07, b[2]], [a[0], a[1] + 0.07, a[2]]],
                [
                  [j, 0],
                  [j + 1, 0],
                  [j + 1, 1.6],
                  [j, 1.6],
                ],
                [0, 0, 0.95, 0.95].map((k) => [1.02, 1, 0.95, k]),
                true
              )
            }
          }
    }
    for (const q of [-1, 1]) g.sheet(D.dust, swell[q], loose)
    if (CREST[r.id])
      for (const q of [-1, 1]) {
        const at = (R) => {
          const L = CREST[r.id],
            i = Math.max(
              1,
              L.findIndex((l) => l[0] >= R.u)
            ),
            A = L[i - 1],
            B = L[i],
            e = clamp((R.u - A[0]) / (B[0] - A[0])),
            h = R.u > L.at(-1)[0] ? 0 : lerp(A[1], B[1], e * e * (3 - 2 * e)),
            p = (d, y) => {
              const a = r.point(R.u, q * (R.w[q] + d), o)
              return [a.x, y(a), a.z]
            },
            peak = r.point(R.u, q * (R.w[q] + 3.4), o),
            m = c.project(peak.x, peak.z, R.s)
          const k =
            h *
            clamp((Math.abs(m.side) - road.limit(m.s, m.side) - 1.5) / 4) *
            (0.86 + 0.14 * Math.sin(R.u * 0.31 + q))
          return [
            k,
            p(0.4, (a) => a.y + TOP + 0.5),
            p(1.9, (a) => a.y + TOP + 0.5 + k * 0.7),
            p(3.4, (a) => a.y + TOP + 0.5 + k),
            p(3.4 + k * 1.5, (a) => Math.min(a.y + TOP + 0.5, c.ground(a.x, a.z) - 0.4)),
          ]
        }
        for (let i = 0; i < n; i++) {
          const A = at(rows[i]),
            B = at(rows[i + 1])
          if (A[0] < 0.15 && B[0] < 0.15) continue
          for (let j = 1; j < 4; j++) {
            const P = [A[j], B[j], B[j + 1], A[j + 1]],
              k = sunny(normal(P[0], P[1], P[2]))
            g.quad(
              D.dust,
              P,
              P.map((p) => [p[0], p[2]]),
              Array(4).fill([k, k, k])
            )
          }
        }
      }
    // The seam with the tarmac: what the karts drag along lies over it, thick at the edge and thinning out both ways, ragged, with the two wheel tracks through it
    for (let i = 0; i < n; i++) {
      const A = rows[i],
        B = rows[i + 1]
      if (guest || (!A.on[0] && !A.on[1] && !B.on[0] && !B.on[1]) || A.main.d > 30) continue
      const side = A.main.side < 0 ? -1 : 1,
        K = [
          [-5.5, 0],
          [-3.4, 0.34],
          [-1.6, 0.8],
          [-0.3, 1],
          [1.2, 0.62],
          [3, 0],
        ]
      const P = (R, [d, k]) => {
        const e = side < 0 ? (R.on[1] ? R.b : R.w[1]) : R.on[0] ? R.a : -R.w[-1],
          q = e + side * d,
          end = clamp(Math.min(R.u, r.long - R.u) / 11)
        let a = r.point(R.u, q, o),
          m = c.project(a.x, a.z, R.s)
        if (d < 0 && m.side * side < 0.7) a = c.at(m.s, side * 0.7)
        const low = c.ground(a.x, a.z) + 0.045,
          y =
            d < 0 || Math.abs(m.side) < road.half(m.s)
              ? Math.max(
                  low,
                  Math.min(
                    low + 0.6,
                    Math.abs(q) < R.w[side < 0 ? 1 : -1] + 0.6 ? r.point(R.u, q, o).y + 0.09 : low
                  )
                )
              : a.y + 0.09,
          t = Math.min(Math.abs(q + 1.05), Math.abs(q - 1.05))
        return {
          p: [a.x, y + TOP, a.z],
          u: [a.x, a.z],
          c: [
            1,
            0.97,
            0.92,
            clamp(k * end * (0.45 + 1.1 * wave(R.u * 0.42 + d, seed + 3)) - (d < 0 ? 0.18 : 0)) *
              lerp(0.55, 1, clamp((t - 0.3) / 0.6)),
          ],
        }
      }
      for (let j = 0; j < K.length - 1; j++) {
        const Q = [P(A, K[j]), P(B, K[j]), P(B, K[j + 1]), P(A, K[j + 1])]
        g.quad(
          D.dust,
          Q.map((q) => q.p),
          Q.map((q) => q.u),
          Q.map((q) => [...q.c.slice(0, 3).map((v) => v * 0.78), q.c[3]]),
          true
        )
      }
    }
    // Launch strips: the ones of the main road
    // One that goes out under lava (dark: in the book) is drawn twice, lit and dark: cave.js shows one of the two
    if (batch)
      for (const p of r.pads ?? []) {
        const put = (b) =>
          boostPad(b, (x, z, h = 0) => {
            const a = r.point(p.u + z - 2.6, p.q + x, o)
            return [a.x, a.y + TOP + 0.05 + 0.07 + h, a.z]
          })
        if (!r.d.dark) {
          put(batch)
          continue
        }
        const [on, off] = [0, 1].map((k) => {
          const b = new Batch()
          put(b)
          if (k)
            for (let i = 0; i < b.rgb.length; i += 3) {
              const [x, y, z] = b.rgb.slice(i, i + 3)
              if (x - z > 0.22) {
                const l = 0.05 + 0.05 * Math.min(1.4, y)
                b.rgb[i] = l * 1.12
                b.rgb[i + 1] = l * 0.93
                b.rgb[i + 2] = l * 0.86
              }
            }
          const m = b.finish(scene)
          m.name = k ? 'pad out' : 'pad'
          m.visible = !k
          return m
        })
        ;(scene.userData.strips ??= []).push({ r, u: p.u, on, off })
      }
    // ---- the ground beside it: down to the land or up to it. Loose where it is low or flat; where the lane stands on rock, a broken face with scree at its foot
    const ANY = dress(c, { id: '' }),
      skin = (u) => (D.out && u > D.out * r.long ? { rim: ANY.rim, dust: ANY.dust, scree: ANY.scree } : D)
    const under = (x, z, s, d) => {
      const m = c.project(x, z, s),
        e = Math.abs(m.side) - road.routes.rim(m.s, m.side) - 3.4
      return c.ground(x, z) + lerp(0.24, -0.42, Math.min(d / REACH, clamp(e / 7)))
    }
    // One profile from the edge p outwards along (dx,dz): [x,y,z] for every row. e: numbers of its own, blk: how far this block of the wall stands out, 0..1
    const O = [0, 0.35, 1, 2.2, 4, 6.5, 9.5, REACH],
      rows8 = O.length,
      cliff = (p, dx, dz, s, e, blk, H) => {
        const n1 = hash(e * 3 + 1, seed),
          n2 = hash(e * 3 + 2, seed + 7),
          P = [
            [0, 0],
            [0.22 + 0.4 * n1, 0.03 + 0.07 * n2],
            [0.55 + 1.0 * blk + 0.25 * n1, 0.4 + 0.18 * n2],
            [0.95 + 1.25 * blk + 0.3 * n2, 0.7 + 0.12 * n1],
            [1.5 + 1.25 * blk + (0.34 + 0.22 * n2) * H, 1],
          ]
        let room = 3.4,
          foot = 1e9
        for (let d = 0.3; d < 3.4; d += 0.3) {
          const y = floor(p[0] + dx * d, p[2] + dz * d, r, s)
          if (y < p[1] - 0.9) {
            room = d
            foot = y + 0.1
            break
          }
        }
        const k0 = Math.min(1, Math.max(0.12, room / P[4][0]))
        return O.map((d, j) => {
          const k = P[j] ?? [Math.max(d, P[4][0] + (j - 4) * 2.2), 1],
            w = j < 5 ? k0 : 1,
            x = p[0] + dx * k[0] * w,
            z = p[2] + dz * k[0] * w,
            g = under(x, z, s, k[0])
          return [
            x,
            j < 5
              ? lerp(p[1], Math.min(g, p[1], Math.max(foot, g - 9)), k[1])
              : Math.min(g, p[1], floor(x, z, r, s) + TOP),
            z,
          ]
        })
      }
    const face = (P, j, U, to, e, H = 9) => {
      let v = normal(P[0], P[1], P[2])
      if (v[0] * (P[3][0] + P[2][0] - P[0][0] - P[1][0]) + v[2] * (P[3][2] + P[2][2] - P[0][2] - P[1][2]) < 0)
        v = [-v[0], Math.abs(v[1]), -v[2]]
      const S = skin(to)
      if (j < 3) {
        const t = (0.8 + 0.34 * hash(e * 5 + j, seed + 3)) * [1.12, 0.98, 0.8][j]
        g.quad(S.rim, P, U, Array(4).fill(rocky(v).map((x) => x * t)))
      } else {
        const l = 0.1 + sunny(v) * 0.86
        if (j === 3 && H > 2.2)
          g.quad(
            S.scree,
            P,
            P.map((p) => [p[0], p[2]]),
            Array(4).fill([l, l, l])
          )
        else
          g.quad(
            S.dust,
            P,
            P.map((p) => [p[0], p[2]]),
            Array(4).fill([l, l, l])
          )
      }
    }
    // brim: height of the edge itself. The lane's own floor may begin far from it, where the tarmac ends, and on a banked road that is metres higher: it stood on Io's main road as a wall
    const ends = {}
    for (const q of [-1, 1]) {
      yield
      const m = rows8,
        brim = (R) => {
          const a = r.point(R.u, q * R.w[q], o)
          return a.y + TOP + (r.kind === 'catch' ? -0.15 : -0.01)
        },
        edge = (i) => {
          const R = rows[i],
            y0 = brim(R),
            a = r.point(R.u, q * R.w[q], o)
          return [a.x, y0, a.z]
        },
        high = rows.map((R, i) => {
          const a = r.point(R.u, q * (R.w[q] + 2.5), o)
          return edge(i)[1] - c.ground(a.x, a.z) - TOP
        }),
        mean = high.map((_, i) => {
          let a = 0,
            n = 0
          for (let k = -3; k <= 3; k++)
            if (high[i + k] !== undefined) {
              a += high[i + k]
              n++
            }
          return a / n
        })
      const wall = rows.map((R, i) => stands(r) === 'rock' && mean[i] > 1.05),
        at = (i) => {
          const R = rows[i]
          if (wall[i]) {
            const p = edge(i),
              b = r.point(R.u, q * (R.w[q] + 1), o)
            return cliff(p, b.x - p[0], b.z - p[2], R.s, i, hash(i >> 1, seed + q * 5), mean[i])
          }
          return O.map((d, j) => {
            const a = r.point(R.u, q * (R.w[q] + d), o),
              x = a.x,
              z = a.z,
              land = under(x, z, R.s, d),
              y0 = brim(R),
              low = Math.abs(mean[i]) < 1.3,
              down = 0.85,
              up = low ? 0.7 : 1.5,
              rough =
                !low && y0 < land - 1 && j > 1 && j < m - 1
                  ? 0.5 * (hash(i * 7 + j, seed + q) - 0.5) * Math.min(2, Math.abs(land - y0))
                  : 0
            let y = clamp(land, y0 - d * down, y0 + d * up)
            const loose = clamp(Math.abs(y - land) * 1.5)
            if (stands(r) === 'legs' && R.y - R.land > 2.2) y = land - 0.3
            return [x, Math.min(y + rough * loose, floor(x, z, r, R.s) + TOP), z]
          })
        }
      const all = rows.map((_, i) => at(i)),
        soft = (i, j) => {
          const a = all[i - 1]?.[j] ?? all[i][j],
            b = all[i + 1]?.[j] ?? all[i][j],
            c = all[i][j - 1] ?? all[i][j],
            d = all[i][j + 1] ?? all[i][j]
          return loose(
            normal(
              [0, 0, 0],
              [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
              [d[0] - c[0], d[1] - c[1], d[2] - c[2]]
            ),
            all[i][j]
          )
        }
      let last = null
      for (let i = 0; i <= n; i++) {
        const now = all[i],
          u = i ? (rows[i].u + rows[i - 1].u) / 2 : 0
        if (i === 0) ends[q] = now
        if (i === n) ends[q + 3] = now
        if (last && !r.roofed(u) && !r.hole(u))
          for (let j = 0; j < m - 1; j++) {
            const P = [last[j], now[j], now[j + 1], last[j + 1]],
              S = skin(u)
            if (wall[i] && wall[i - 1]) {
              face(
                P,
                j,
                P.map((p, k) => [k % 3 ? rows[i].u : rows[i - 1].u, p[1] * 1.1]),
                u,
                i,
                Math.min(mean[i], mean[i - 1])
              )
              continue
            }
            const v = normal(
              [0, 0, 0],
              [0, 1, 2].map((k) => P[2][k] - P[0][k]),
              [0, 1, 2].map((k) => P[1][k] - P[3][k])
            )
            if (v[1] < 0) for (let k = 0; k < 3; k++) v[k] *= -1
            // Broken rock only where the whole piece is a step, at both its ends. One corner that sticks out is sand, and so is the bank behind a swell of dust: they lay in the sand as dark splinters
            if (
              v[1] < 0.72 &&
              Math.min(Math.abs(P[0][1] - P[3][1]), Math.abs(P[1][1] - P[2][1])) > 0.5 &&
              Math.abs(mean[i]) > 1.9 &&
              !(rim(i - 1, q)?.free || (rim(i - 1, q) && lone(i - 1, q)))
            ) {
              const L = rocky(v),
                t = 0.9 + 0.3 * hash(i * 9 + j, seed + q + 3)
              g.quad(
                S.rim,
                P,
                P.map((p, k) => [k % 3 ? rows[i].u : rows[i - 1].u, p[1] * 1.05 + O[j + (k > 1)] * 0.4]),
                Array(4).fill(L.map((x) => x * t))
              )
            } else
              g.quad(
                S.dust,
                P,
                P.map((p) => [p[0], p[2]]),
                [
                  [i - 1, j],
                  [i, j],
                  [i, j + 1],
                  [i - 1, j + 1],
                ].map(([a, b]) => {
                  const k = soft(a, b)
                  return [k, k, k]
                })
              )
          }
        last = now
      }
    }
    // Where a lane on rock begins or ends in the air: the same broken face runs around its end, from one side to the other
    if (stands(r) === 'rock' && !guest && !cave)
      for (const [R, i, f] of [
        [rows[0], 0, -1],
        [rows[n], n, 1],
      ]) {
        if (
          R.y - R.land < 1.05 ||
          (f > 0 && r.d.leave !== 'drop' && r.d.leave !== 'leap' && R.on.some((v) => v))
        )
          continue
        const p0 = r.point(R.u, 0, o),
          F = [Math.sin(p0.a) * f, -Math.cos(p0.a) * f],
          X = [Math.cos(p0.a), Math.sin(p0.a)],
          cols = [ends[f < 0 ? -1 : 2]],
          M = 9,
          H = R.y - R.land
        for (let k = -2; k <= M + 2; k++) {
          const e = clamp(k / M) * 2 - 1,
            q = e < 0 ? e * R.w[-1] : e * R.w[1],
            a = r.point(R.u, q, o),
            t = k < 0 ? (k - 1) * -0.42 : k > M ? (k - M + 1) * 0.42 : 0,
            w = t ? t : 0.35 * Math.abs(e) ** 3,
            g0 = Math.sign(e) || 1
          cols.push(
            cliff(
              [a.x, R.p[0][1] - 0.06, a.z],
              F[0] * Math.cos(w) + X[0] * Math.sin(w) * g0,
              F[1] * Math.cos(w) + X[1] * Math.sin(w) * g0,
              R.s,
              40 + k + i,
              hash((k + 4) >> 1, seed + f),
              H
            )
          )
        }
        cols.push(ends[f < 0 ? 1 : 4])
        let along = 0
        for (let k = 1; k < cols.length; k++) {
          const A = cols[k - 1],
            B = cols[k],
            step = Math.max(0.7, Math.hypot(A[2][0] - B[2][0], A[2][2] - B[2][2]))
          for (let j = 0; j < rows8 - 1; j++) {
            const P = f < 0 ? [B[j], A[j], A[j + 1], B[j + 1]] : [A[j], B[j], B[j + 1], A[j + 1]]
            if (
              P[2][1] > P[1][1] - 0.001 &&
              j < 3 &&
              Math.hypot(P[0][0] - P[1][0], P[0][2] - P[1][2]) < 0.01 &&
              Math.hypot(P[3][0] - P[2][0], P[3][2] - P[2][2]) < 0.01
            )
              continue
            const a0 = f < 0 ? along + step : along,
              a1 = f < 0 ? along : along + step
            face(
              P,
              j,
              [
                [a0, P[0][1] * 1.1],
                [a1, P[1][1] * 1.1],
                [a1, P[2][1] * 1.1],
                [a0, P[3][1] * 1.1],
              ],
              R.u,
              k + 60
            )
          }
          along += step
        }
      }
  }
  // The slant before a front that begins with a leap: a low bank of loose ground beside the main road, that turns a kart past the rock into the lane beside it
  if (road.routes.cap) {
    const H = c.size,
      N = c.count,
      E = dress(c, { id: '' }),
      over = (s, x) => {
        const p = c.at(s, x)
        return R.some((r) => {
          if (!r.inbox(p.x, p.z)) return false
          r.find(p.x, p.z)
          return (
            r.u > -1 &&
            r.u < r.long + 1 &&
            Math.abs(r.q) < wide(r, clamp(r.u, 0, r.long), r.q || 1) + 3 &&
            r.top(clamp(r.u, 0, r.long), 0) - c.ground(p.x, p.z) > 1
          )
        })
      }
    const P = (s, x, y) => {
        const p = c.at(s, x)
        return [p.x, c.ground(p.x, p.z) + TOP + y, p.z]
      },
      j0 = (s, q) => {
        let k = 0
        while (k < 60 && road.routes.cap(s - k, q) < 1e8) k += H
        return s - k
      }
    const rise = (t) => Math.min(1, Math.max(0, 0.2 + 0.12 * t))
    for (const q of [-1, 1]) {
      let G = [],
        up = []
      const flush = () => {
        const n = G.length
        if (n > 1) {
          G.forEach((L, i) => {
            const t = Math.min(1, (n - 1 - i) / 5)
            L.forEach((p, j) => {
              p[1] -= (1 - t) * Math.max(0, up[i][j])
            })
          })
          g.sheet(E.dust, G, loose)
        }
        G = []
        up = []
      }
      for (let j = 0; j <= N; j++) {
        const s = j * H,
          a = road.routes.cap(s, q)
        if (a > 1e8 || over(s, q * (a + 0.5))) {
          flush()
          continue
        }
        const h = rise(s - j0(s, q)) * (0.72 + 0.5 * wave(s * 0.17, q + 3)),
          w = 0.8 + 0.5 * wave(s * 0.11, q + 8),
          e = 0.6 * wave(s * 0.29, q + 5)
        const L = [
          [-0.3, -0.12],
          [0.5, 0.34],
          [1.15, 0.8],
          [1.9, 1],
          [2.8, 0.86],
          [4, 0.42],
          [5.6, -0.05],
          [7, -0.4],
        ]
        G.push(L.map(([d, k]) => P(s, q * (a + d * w + (d > 0 ? e : 0)), k * h - 0.04)))
        up.push(L.map(([, k]) => k * h))
      }
      flush()
    }
  }
  yield
  const lanes = g.finish(scene)
  yield
  for (const k of caves(c)) yield* k.build(scene)
  return { lanes, ground: null }
}
