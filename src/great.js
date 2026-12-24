// The great one of the first lap (GREAT in callisto-book.js). Until it strikes the land is whole and there is no way into it. From then on its crater is there,
// long because it came in low, from ahead (fall.js): its rim stands high on both sides and at the far end, and is broken down where the road is. From the second lap its bowl is one too.
//   rim(c,x,z)            metres of thrown-up ground there, beside the lane through the bowl
//   split(scene,land,own) takes the triangles over the crater out of the land: the whole ones until the strike, sunk ones after it. own(x,z): metres they go down
//   breach(scene,c)       what stands on the lane's ground at the edge of the main road, only until the strike
//   flank(scene,c)        the outer slope before the lip, where the lane ends in the air
//   show(scene,t)         what is there at race time t. scene.userData.strike={before:[...],after:[...]}
import * as T from 'three'
import { clamp, lerp } from './mesh.js'
import { GREAT } from './callisto-book.js'
import { groundSheet } from './road.js'
import { rays } from './surface.js'
const ease = (a, b, x) => {
    x = clamp((x - a) / (b - a))
    return x * x * (3 - 2 * x)
  },
  G = GREAT,
  sa = Math.sin(G.a),
  ca = Math.cos(G.a)
export const FAR = 13 // metres from the edge of the lane to the foot of the rim
export const way = (c) => c.road.routes?.list.find((r) => r.id === 'crater')
export const sets = (scene) => (scene.userData.strike ??= { before: [], after: [] })
// d: metres along the way it flew, from the middle of the bowl
const along = (x, z) => (x - G.x) * sa - (z - G.z) * ca
const wave = (d, q) => 0.86 + 0.1 * Math.sin(d * 0.37 + q * 2) + 0.07 * Math.sin(d * 0.83 + q * 5)
export function rim(c, x, z) {
  const r = way(c)
  r.find(x, z)
  const u = r.u,
    q = r.q
  if (u < 0 || u > r.gaps[0][0] + 1) return 0
  const e = Math.abs(q) - r.wide(u, q || 1),
    d = along(x, z)
  if (e <= 0 || e >= FAR) return 0
  // steep inside, where it broke off, and out from its crest ever flatter
  return (
    3.9 *
    ease(-27, 2, d) *
    wave(d, Math.sign(q)) *
    (e < 3.4 ? ease(0, 3.4, e) : ((FAR - e) / (FAR - 3.4)) ** 2)
  )
}
export function split(scene, land, own) {
  const g = land.geometry,
    P = g.attributes.position,
    I = g.index.array,
    n = P.count,
    down = new Float32Array(n),
    r = [],
    cut = []
  for (let i = 0; i < n; i++) down[i] = own(P.getX(i), P.getZ(i))
  for (let i = 0; i < I.length; i += 3)
    (down[I[i]] || down[I[i + 1]] || down[I[i + 2]] ? cut : r).push(I[i], I[i + 1], I[i + 2])
  if (!cut.length) return
  const part = (sink) => {
    // only the points it needs, or the graphics card would read the whole land again
    const at = new Map(),
      L = [],
      ix = cut.map((i) => {
        if (!at.has(i)) {
          at.set(i, L.length)
          L.push(i)
        }
        return at.get(i)
      }),
      G = new T.BufferGeometry()
    for (const [name, a] of Object.entries(g.attributes)) {
      const b = new Float32Array(L.length * a.itemSize)
      L.forEach((i, k) => {
        for (let q = 0; q < a.itemSize; q++)
          b[k * a.itemSize + q] =
            a.array[i * a.itemSize + q] - (sink && name === 'position' && q === 1 ? down[i] : 0)
      })
      G.setAttribute(name, new T.BufferAttribute(b, a.itemSize))
    }
    G.setIndex(ix)
    const m = new T.Mesh(G, land.material)
    m.name = 'land'
    m.renderOrder = 1
    scene.add(m)
    return m
  }
  const s = sets(scene)
  s.before.push(part(false))
  s.after.push(part(true))
  g.setIndex(r)
}
// The edge of the main road before the way in and the way out: rail, kerb and gravel stand there as everywhere until the strike tears them away
export function breach(scene, c) {
  const R = c.road.routes.list.filter((r) => r.d.own),
    B = [1e9, -1e9, 1e9, -1e9],
    s = sets(scene),
    mine = new Set([...s.before, ...s.after]),
    jobs = []
  for (const r of R) {
    B[0] = Math.min(B[0], r.box[0])
    B[1] = Math.max(B[1], r.box[1])
    B[2] = Math.min(B[2], r.box[2])
    B[3] = Math.max(B[3], r.box[3])
  }
  let bare = 0.1,
    flatly = false
  const hit = (x, y, z) => {
    if (x < B[0] || x > B[1] || z < B[2] || z > B[3]) return false
    for (const r of R) {
      r.find(x, z)
      const u = r.u,
        q = r.q
      if (u < 0 || u > r.long || r.hole(u) || Math.abs(q) > r.wide(u, q || 1) + (flatly ? 0.25 : 1.8))
        continue
      const top = r.top(u, q)
      if (Math.abs(q) > r.wide(u, q || 1) + 0.25 && y < top + 0.55) continue // what stands up goes as far out as the body of a kart reaches, the ground only under the way itself
      if (y > top - 1.5 && y < top + 3) {
        const m = c.project(x, z, r.s(u))
        return Math.abs(m.side) > c.road.half(m.s) - bare
      }
    }
    return false
  }
  scene.traverse((o) => {
    if (o.isMesh && !o.isInstancedMesh && !mine.has(o) && o.name !== 'land' && o.geometry.attributes.position)
      jobs.push(o)
  })
  for (const o of jobs) {
    flatly = /^(road|shoulder)/.test(o.material.name)
    bare = flatly ? 0.1 : 1.25 // the kerb lies on the tarmac: it goes as well, all of it
    const g = o.geometry,
      E = Object.entries(g.attributes),
      n = g.attributes.position.count,
      I = g.index?.array,
      N = I ? I.length : n,
      keep = [],
      out = [],
      more = E.map(() => []),
      half = new Map(),
      line = new Map()
    let count = n
    const val = (k, i, q) => {
        const z = E[k][1].itemSize
        return i < n ? E[k][1].array[i * z + q] : more[k][(i - n) * z + q]
      },
      pos = E.findIndex((e) => e[0] === 'position'),
      v = (i, q) => val(pos, i, q)
    const add = (a, b, f) => {
        for (let k = 0; k < E.length; k++)
          for (let q = 0; q < E[k][1].itemSize; q++) more[k].push(val(k, a, q) * (1 - f) + val(k, b, q) * f)
        return count++
      },
      once = (m, a, b, f) => {
        if (a > b) [a, b] = [b, a]
        const key = a * 4194304 + b
        if (!m.has(key)) m.set(key, add(a, b, f(a, b)))
        return m.get(key)
      }
    const inside = (i) => hit(v(i, 0), v(i, 1), v(i, 2)),
      mid = (a, b) => once(half, a, b, () => 0.5)
    const edge = (a, b) =>
      once(line, a, b, (a, b) => {
        const from = inside(a)
        let l = 0,
          h = 1
        for (let k = 0; k < 9; k++) {
          const f = (l + h) / 2
          hit(lerp(v(a, 0), v(b, 0), f), lerp(v(a, 1), v(b, 1), f), lerp(v(a, 2), v(b, 2), f)) === from
            ? (l = f)
            : (h = f)
        }
        return (l + h) / 2
      })
    // The ground is cut along the edge of the way and not along its own triangles, or teeth of 2 m would stand there
    const tear = (a, b, d, fine) => {
      const s = [inside(a), inside(b), inside(d)]
      if (s[0] === s[1] && s[1] === s[2]) return whole(a, b, d)
      if (fine) {
        const e = mid(a, b),
          f = mid(b, d),
          h = mid(d, a)
        tear(a, e, h, fine - 1)
        tear(e, b, f, fine - 1)
        tear(h, f, d, fine - 1)
        tear(e, f, h, fine - 1)
        return
      }
      while (s[1] !== s[2]) {
        ;[a, b, d] = [b, d, a]
        s.push(s.shift())
      } // a: the one on the other side
      const x = edge(a, b),
        y = edge(a, d)
      ;(s[0] ? out : keep).push(a, x, y)
      ;(s[0] ? keep : out).push(x, b, d, x, d, y)
    }
    const whole = (a, b, d) => {
      ;(hit(
        (v(a, 0) + v(b, 0) + v(d, 0)) / 3,
        (v(a, 1) + v(b, 1) + v(d, 1)) / 3,
        (v(a, 2) + v(b, 2) + v(d, 2)) / 3
      )
        ? out
        : keep
      ).push(a, b, d)
    }
    const flat = (a, b, d) => {
      const x = v(b, 0) - v(a, 0),
        y = v(b, 1) - v(a, 1),
        z = v(b, 2) - v(a, 2),
        X = v(d, 0) - v(a, 0),
        Y = v(d, 1) - v(a, 1),
        Z = v(d, 2) - v(a, 2),
        ny = z * X - x * Z
      return Math.abs(ny) > 0.8 * Math.hypot(y * Z - z * Y, ny, x * Y - y * X)
    }
    for (let i = 0; i < N; i += 3) {
      const a = I ? I[i] : i,
        b = I ? I[i + 1] : i + 1,
        d = I ? I[i + 2] : i + 2,
        x = v(a, 0),
        z = v(a, 2)
      if (x < B[0] - 4 || x > B[1] + 4 || z < B[2] - 4 || z > B[3] + 4) keep.push(a, b, d)
      else flat(a, b, d) ? tear(a, b, d, 1) : whole(a, b, d)
    }
    if (!out.length) continue
    if (count > n)
      E.forEach(([name, a], k) => {
        const b = new a.array.constructor(count * a.itemSize)
        b.set(a.array)
        b.set(more[k], n * a.itemSize)
        const c = new T.BufferAttribute(b, a.itemSize, a.normalized)
        c.gpuType = a.gpuType
        g.setAttribute(name, c)
      })
    const G = new T.BufferGeometry(),
      at = new Map(),
      L = [],
      ix = out.map((i) => {
        if (!at.has(i)) {
          at.set(i, L.length)
          L.push(i)
        }
        return at.get(i)
      })
    for (const [name, a] of Object.entries(g.attributes)) {
      const b = new a.array.constructor(L.length * a.itemSize)
      L.forEach((i, k) => {
        for (let q = 0; q < a.itemSize; q++) b[k * a.itemSize + q] = a.array[i * a.itemSize + q]
      })
      G.setAttribute(name, new T.BufferAttribute(b, a.itemSize, a.normalized))
    }
    G.setIndex(ix)
    const m = new T.Mesh(G, o.material)
    m.name = o.name
    m.renderOrder = o.renderOrder
    o.parent.add(m)
    s.before.push(m)
    g.setIndex(keep)
  }
}
export function flank(scene, c) {
  const r = way(c),
    u = r.gaps[0][0],
    L = r.wide(u, -1) + FAR,
    W = r.wide(u, 1) + FAR,
    N = 30,
    M = 8,
    far = 15,
    o = {},
    a0 = r.point(u - 0.05, 0, {}).a
  const m = groundSheet(
    scene,
    c.id,
    1,
    far,
    N,
    M,
    (t, f) => {
      const q = lerp(-L, W, t),
        a = r.point(u - 0.05, q, o),
        x0 = a.x,
        z0 = a.z,
        land0 = c.ground(x0, z0),
        top = Math.abs(q) <= r.wide(u, q || 1) ? a.y - land0 + 0.3 : rim(c, x0, z0) + 0.1,
        x = x0 + Math.sin(a0) * f,
        z = z0 - Math.cos(a0) * f,
        k = 1 - f / far
      // Beside the main road it only rises where the body of a kart along the rail does not reach
      const p = c.project(x, z, r.s(u)),
        past = Math.abs(p.side) - c.road.routes.rim(p.s, p.side) - 1.8
      return [
        x,
        c.ground(x, z) +
          Math.min(
            Math.max(0, top) * k * k * wave(f, q) + lerp(-0.02, -0.3, 1 - k),
            Math.max(-0.3, past * 0.9)
          ),
        z,
        x / 14,
        z / 14,
        0.7,
      ]
    },
    'ground'
  )
  sets(scene).after.push(m)
}
export function show(scene, t) {
  const s = scene.userData.strike
  if (!s) return
  const now = t >= G.t + 0.14 // behind the curtain, before it parts
  if (s.now === now) return
  s.now = now
  now ? rays.value.set(G.x, G.z, -sa, -ca) : rays.value.set(1e6, 1e6, 0, 1)
  for (const m of s.before) m.visible = !now
  for (const m of s.after) m.visible = now
}
