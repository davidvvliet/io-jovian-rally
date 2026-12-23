// TOOLS for everything under Europa's shelf: the hole in the surface, broken blocks, painted textures, the light of the water.
// Blocks are convex pieces cut by planes. Every face carries its light and its painted edges in its corners, and its texture lies flat on
// its own plane, in metres. So nothing is ever stretched, and the edges stay sharp at any distance.
import * as T from 'three'
import { clamp, lerp, random, makeCanvas, PI, TAU } from './mesh.js'
import { FROM, LIP, END, TIP, SEA, COVE, axis } from './shelf.js'
export const ease = (x) => {
  x = clamp(x)
  return x * x * (3 - 2 * x)
}
export const CLOSE = 964 // s where the shaft closes and the roof of the ocean begins
export const wave = (s, k) =>
  Math.sin(s * 0.31 + k) * 0.55 + Math.sin(s * 0.77 + k * 2.3) * 0.35 + Math.sin(s * 1.7 + k * 5.1) * 0.2
export const wall = (s, q) => lerp(13.2, 17.5, ease((s - 742) / 70)) + 1.1 * wave(s, q * 2 + 3) // metres from the middle of the road to the wall

// ------------------------------------------------------------ the edge of the hole, as a line of points: down the left wall, round the cove, across, back on the right
export function rim(c) {
  const A = axis(c),
    P = [],
    put = (p, s) => P.push({ x: p.x, z: p.z, s })
  for (let s = FROM + 2; s <= COVE.from; s += 2) put(c.at(s, -wall(s, -1)), s)
  COVE.edge.forEach(([t, w], i) =>
    put(A.at(t, w), lerp(COVE.from, COVE.to, (i + 1) / (COVE.edge.length + 1)))
  )
  for (let s = COVE.to; s <= CLOSE; s += 2) put(c.at(s, -wall(s, -1)), s)
  for (let k = 1; k < 8; k++) put(c.at(CLOSE, lerp(-wall(CLOSE, -1), wall(CLOSE, 1), k / 8)), CLOSE)
  for (let s = CLOSE; s >= FROM + 2; s -= 2) put(c.at(s, wall(s, 1)), s)
  return P
}
// Every metre of a line of points: {x,z,s, nx,nz pointing out of the hole, tx,tz along it}
export function walk(P, step) {
  const out = []
  let left = 0
  for (let i = 1; i < P.length; i++) {
    const a = P[i - 1],
      b = P[i],
      l = Math.hypot(b.x - a.x, b.z - a.z)
    if (l < 1e-3) continue
    const tx = (b.x - a.x) / l,
      tz = (b.z - a.z) / l
    for (; left < l; left += step)
      out.push({
        x: a.x + tx * left,
        z: a.z + tz * left,
        s: lerp(a.s, b.s, left / l),
        tx,
        tz,
        nx: tz,
        nz: -tx,
      })
    left -= l
  }
  return out
}
const inside = (P, x, z) => {
  let n = false
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const a = P[i],
      b = P[j]
    if (a.z > z !== b.z > z && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) n = !n
  }
  return n
}
const gap = (P, x, z) => {
  let m = 1e9
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const a = P[j],
      b = P[i],
      dx = b.x - a.x,
      dz = b.z - a.z,
      u = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)),
      e = Math.hypot(x - a.x - u * dx, z - a.z - u * dz)
    if (e < m) m = e
  }
  return m
}

// ------------------------------------------------------------ the hole, for the materials of the surface
// The last lap: r how much the road tips (of TIP), g where it is gone (.5 is the edge). holeT: seconds since it went
// Lap 2: b where the crevasse is open, a its cave down at the water. holeO: 1 while it is open and one is near
export const HOLE = {
  holeMap: { value: null },
  holeBox: { value: new T.Vector4(0, 0, 1, 1) },
  holeT: { value: -1 },
  holeO: { value: 0 },
}
export const HOLEV = `uniform sampler2D holeMap;uniform vec4 holeBox;uniform float holeT,holeO;
vec4 hole(vec2 p){vec2 u=(p-holeBox.xy)/holeBox.zw;return u.x<0.||u.y<0.||u.x>1.||u.y>1.?vec4(0.):texture2D(holeMap,u);}`
// crater: [{x,z,r}] along the last metres of the geyser's way, where it breaks through the surface. cleft: {rim,cave} the outlines of the crevasse
export function holeMap(c, shelf, crater, cleft) {
  const { n, m, x0, z0 } = c.under,
    D = new Uint8Array(n * m * 4)
  const put = (i, j, k, v) => {
    if (i < 0 || j < 0 || i >= n || j >= m) return
    const q = (j * n + i) * 4 + k
    D[q] = Math.max(D[q], v)
  }
  for (let s = FROM; s <= LIP + 4; s += 0.7)
    for (let x = -26; x <= 26; x += 0.7) {
      const p = c.at(s, x),
        e = wall(s, Math.sign(x)) - Math.abs(x)
      put(
        Math.round((p.x - x0) / 2),
        Math.round((p.z - z0) / 2),
        0,
        255 * clamp(shelf.fall(Math.min(s, LIP - 0.01)) / TIP) * ease((e + 4.2) / 2.2)
      )
      // Right behind the wall the coarse land is cut out: it would stand in front of the ice
      if (shelf.fall(Math.min(s, LIP - 0.01)) > 1.2)
        put(
          Math.round((p.x - x0) / 2),
          Math.round((p.z - z0) / 2),
          1,
          255 * clamp(0.5 + Math.min(e + 3.3, 0.7 - e) / 2.4)
        )
    }
  // the open part begins at the lip
  const P = rim(c).filter((p) => p.s >= LIP - 1),
    box = [1e9, -1e9, 1e9, -1e9]
  for (const p of P) {
    box[0] = Math.min(box[0], p.x)
    box[1] = Math.max(box[1], p.x)
    box[2] = Math.min(box[2], p.z)
    box[3] = Math.max(box[3], p.z)
  }
  const cut = c.at(LIP),
    ux = Math.sin(cut.a),
    uz = -Math.cos(cut.a),
    A = axis(c)
  for (let j = Math.floor((box[2] - 6 - z0) / 2); j <= (box[3] + 6 - z0) / 2; j++)
    for (let i = Math.floor((box[0] - 6 - x0) / 2); i <= (box[1] + 6 - x0) / 2; i++) {
      const x = x0 + i * 2,
        z = z0 + j * 2,
        d = gap(P, x, z),
        lip = (x - cut.x) * ux + (z - cut.z) * uz,
        far = Math.abs((x - cut.x) * uz - (z - cut.z) * ux)
      put(
        i,
        j,
        1,
        255 * clamp(0.5 + (inside(P, x, z) ? Math.min(d, far < 15 ? Math.max(lip, 0.0) : d) : -d) / 6)
      )
    }
  for (const o of crater)
    for (let j = Math.floor((o.z - o.r - 4 - z0) / 2); j <= (o.z + o.r + 4 - z0) / 2; j++)
      for (let i = Math.floor((o.x - o.r - 4 - x0) / 2); i <= (o.x + o.r + 4 - x0) / 2; i++)
        for (const k of [1, 2])
          put(i, j, k, 255 * clamp(0.5 + (o.r - Math.hypot(x0 + i * 2 - o.x, z0 + j * 2 - o.z)) / 6))
  if (cleft)
    for (const [k, Q] of [
      [2, cleft.rim],
      [3, cleft.cave],
    ]) {
      const b = [1e9, -1e9, 1e9, -1e9]
      for (const p of Q) {
        b[0] = Math.min(b[0], p.x)
        b[1] = Math.max(b[1], p.x)
        b[2] = Math.min(b[2], p.z)
        b[3] = Math.max(b[3], p.z)
      }
      for (let j = Math.floor((b[2] - 6 - z0) / 2); j <= (b[3] + 6 - z0) / 2; j++)
        for (let i = Math.floor((b[0] - 6 - x0) / 2); i <= (b[1] + 6 - x0) / 2; i++) {
          const x = x0 + i * 2,
            z = z0 + j * 2
          put(i, j, k, 255 * clamp(0.5 + ((inside(Q, x, z) ? 1 : -1) * gap(Q, x, z)) / 6))
        }
    }
  // The same for somebody who is still on the stretch, further on, when it breaks (ocean.js, look): there the road goes under him all the way to where the geyser rises
  const E = D.slice()
  for (let s = CLOSE - 6; s <= END; s++)
    for (let x = -24; x <= 24; x += 1.5) {
      const p = c.at(s, x),
        q = (Math.round((p.z - z0) / 2) * n + Math.round((p.x - x0) / 2)) * 4 + 1
      E[q] = Math.max(E[q], 255 * clamp(0.5 + Math.min(21 - Math.abs(x), END - s) / 6))
    }
  const [t, far] = [D, E].map((d) => {
    const t = new T.DataTexture(d, n, m)
    t.magFilter = t.minFilter = T.LinearFilter
    t.needsUpdate = true
    return t
  })
  HOLE.holeMap.value = t
  HOLE.holeBox.value.set(x0 - 1, z0 - 1, n * 2, m * 2)
  return [t, far]
}

// ------------------------------------------------------------ blocks
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = (a) => {
  const l = Math.hypot(...a) || 1
  return a.map((v) => v / l)
}
function clip(F, n, d) {
  const out = [],
    cut = []
  for (const P of F) {
    const Q = []
    for (let i = 0; i < P.length; i++) {
      const a = P[i],
        b = P[(i + 1) % P.length],
        u = dot(a, n) - d,
        v = dot(b, n) - d
      if (u <= 0) Q.push(a)
      if (u <= 0 !== v <= 0) {
        const f = u / (u - v),
          p = a.map((q, k) => lerp(q, b[k], f))
        Q.push(p)
        cut.push(p)
      }
    }
    if (Q.length > 2) out.push(Q)
  }
  if (cut.length > 2) {
    const c = [0, 1, 2].map((k) => cut.reduce((s, p) => s + p[k], 0) / cut.length),
      x = unit(Math.abs(n[1]) > 0.8 ? cross([1, 0, 0], n) : cross([0, 1, 0], n)),
      y = cross(n, x),
      L = []
    cut
      .map((p) => {
        const v = p.map((q, k) => q - c[k])
        return [Math.atan2(dot(v, y), dot(v, x)), p]
      })
      .sort((a, b) => a[0] - b[0])
      .forEach(([, p]) => {
        if (!L.length || Math.hypot(...p.map((q, k) => q - L.at(-1)[k])) > 0.02) L.push(p)
      })
    if (L.length > 2) out.push(L)
  }
  return out
}
// A broken piece about [w,h,d] metres large: six leaning sides and some corners knocked off
export function shard(r, [w, h, d], cuts = 4, lean = 0.13) {
  const B = 20,
    q = [-B, B],
    v = (x, y, z) => [q[x], q[y], q[z]]
  let F = [
    [v(0, 0, 1), v(1, 0, 1), v(1, 1, 1), v(0, 1, 1)],
    [v(1, 0, 0), v(0, 0, 0), v(0, 1, 0), v(1, 1, 0)],
    [v(1, 0, 1), v(1, 0, 0), v(1, 1, 0), v(1, 1, 1)],
    [v(0, 0, 0), v(0, 0, 1), v(0, 1, 1), v(0, 1, 0)],
    [v(0, 1, 1), v(1, 1, 1), v(1, 1, 0), v(0, 1, 0)],
    [v(0, 0, 0), v(1, 0, 0), v(1, 0, 1), v(0, 0, 1)],
  ]
  const j = () => (r() - 0.5) * 2 * lean,
    H = [w / 2, h / 2, d / 2],
    reach = (n) => Math.abs(n[0]) * H[0] + Math.abs(n[1]) * H[1] + Math.abs(n[2]) * H[2]
  for (const [x, y, z] of [
    [1, 0, 0],
    [-1, 0, 0],
    [0, 1, 0],
    [0, -1, 0],
    [0, 0, 1],
    [0, 0, -1],
  ]) {
    const n = unit([x + (x ? 0 : j()), y + (y ? 0 : j()), z + (z ? 0 : j())])
    F = clip(F, n, (x ? H[0] : y ? H[1] : H[2]) * (0.94 + 0.06 * r()))
  }
  for (let i = 0; i < cuts; i++) {
    const e = r() < 0.55,
      n = unit([
        ((r() < 0.5 ? -1 : 1) * (0.35 + r())) / w,
        ((r() < 0.5 ? -1 : 1) * (e && r() < 0.4 ? 0 : 0.35 + r())) / h,
        ((r() < 0.5 ? -1 : 1) * (0.35 + r())) / d,
      ])
    F = clip(F, n, reach(n) * (0.62 + 0.24 * r()))
  }
  return F
}
const SKY = unit([-0.45, 0.62, 0.42]) // where the painted light comes from
// A wall of ice at point q of walk(), as a stack of blocks from height top down to foot, in steps that come forward as one goes down: at most 3.6 m * step. sky: height of the surface, for the light
export function tower(ice, r, q, w, top, foot, step, sky = top) {
  let y = top - 0.2 - r() * 0.9
  const X = [q.tx, 0, q.tz],
    O = [q.nx, 0, q.nz]
  while (y > foot) {
    const v = clamp((top - y) / 46),
      small = top - foot < 12,
      h = small
        ? Math.max(1.6, (top - foot) * (0.45 + 0.4 * r()))
        : Math.max(3, Math.min(10 + 9 * r(), y - foot + 1.5)),
      d = small ? 4 : 8 + 3 * r(),
      a = (r() - 0.5) * (small ? 0.25 : 0.2),
      b = (r() - 0.5) * 0.07,
      wide = w * (1.1 + 0.3 * r())
    const Z = O.map((n, j) => n * Math.cos(a) + X[j] * Math.sin(a)),
      x = X.map((n, j) => n * Math.cos(a) - O[j] * Math.sin(a)),
      Y = [O[0] * b, 1, O[2] * b],
      back = step * (0.7 - 3.0 * ease(v * 1.3) + (r() - 0.5) * 1.5)
    const off = back + d / 2
    ice.add(
      shard(r, [wide, h * 1.12, d], small ? 4 : 2 + Math.floor(r() * 2), small ? 0.13 : 0.07),
      x,
      Y,
      Z,
      [q.x + q.nx * off, y - h / 2, q.z + q.nz * off],
      sky,
      r() * 40
    )
    y -= h * (0.88 + 0.1 * r())
  }
}
// Collects blocks into one mesh. a: light, edge (1 light, -1 dark), seed, height of the ground above.   b: whatever the mesh needs, the same for a whole block
export class Pile {
  constructor(edge = 0.22) {
    this.edge = edge
    this.p = []
    this.n = []
    this.a = []
    this.b = []
  }
  // F from shard(); X,Y,Z its axes in the world, o its middle
  add(F, X, Y, Z, o, top, seed, b) {
    const at = (p) => [0, 1, 2].map((k) => o[k] + X[k] * p[0] + Y[k] * p[1] + Z[k] * p[2]),
      { p, n, a } = this
    for (const f of F) {
      const P = f.map(at),
        m = [0, 1, 2].map((k) => P.reduce((s, q) => s + q[k], 0) / P.length)
      let N = [0, 0, 0]
      for (let i = 0; i < P.length; i++) {
        const u = P[i],
          v = P[(i + 1) % P.length]
        N = N.map(
          (q, k) =>
            q +
            (u[(k + 1) % 3] - m[(k + 1) % 3]) * (v[(k + 2) % 3] - m[(k + 2) % 3]) -
            (u[(k + 2) % 3] - m[(k + 2) % 3]) * (v[(k + 1) % 3] - m[(k + 1) % 3])
        )
      }
      const area = Math.hypot(...N) / 2
      if (area < 0.05) continue
      N = unit(N)
      if (
        dot(
          N,
          m.map((q, k) => q - o[k])
        ) < 0
      ) {
        P.reverse()
        N = N.map((q) => -q)
      }
      const flat = Math.abs(N[1]) > 0.72,
        base = 0.5 + 0.42 * Math.max(0, dot(N, SKY)) + 0.26 * N[1],
        span = Math.max(...P.map((q) => Math.abs(q[1] - m[1])), 0.5)
      const light = (q) => base * (1 + (flat ? 0 : (0.2 * (q[1] - m[1])) / span)),
        I = P.map((q) => {
          const l = Math.hypot(...q.map((v, k) => v - m[k])),
            k = Math.min(0.5, (this.edge * 1.35) / l)
          return q.map((v, i) => lerp(v, m[i], k))
        })
      const v = (q, e) => {
        p.push(...q)
        n.push(...N)
        a.push(light(q), e, seed, top)
        if (b) this.b.push(...b)
      }
      for (let i = 0; i < P.length; i++) {
        const j = (i + 1) % P.length,
          M = [0, 1, 2].map((k) => (P[i][k] + P[j][k]) / 2 - m[k]),
          t = M[1] / (Math.hypot(...M) || 1),
          e = flat ? (N[1] > 0 ? 0.75 : -0.6) : t > 0 ? lerp(0.5, 1, t) : lerp(0.5, -0.8, clamp(-t * 1.4))
        v(P[i], e)
        v(P[j], e)
        v(I[j], 0)
        v(P[i], e)
        v(I[j], 0)
        v(I[i], 0)
        if (i > 1) {
          v(I[0], 0)
          v(I[i - 1], 0)
          v(I[i], 0)
        }
      }
    }
  }
  mesh() {
    const g = new T.BufferGeometry(),
      f = (k, v, n) => g.setAttribute(k, new T.Float32BufferAttribute(v, n))
    f('position', this.p, 3)
    f('normal', this.n, 3)
    f('a', this.a, 4)
    if (this.b.length) f('b', this.b, this.b.length / (this.p.length / 3))
    return g
  }
}
// rows by cols of points: f(i,j) -> [x,y,z, a,b,c,d]
export function sheet(rows, cols, f, keep) {
  const p = [],
    a = [],
    ix = []
  for (let i = 0; i < rows; i++)
    for (let j = 0; j < cols; j++) {
      const v = f(i, j)
      p.push(v[0], v[1], v[2])
      a.push(v[3] || 0, v[4] || 0, v[5] || 0, v[6] || 0)
      if (i && j && (!keep || keep(i, j))) {
        const k = i * cols + j
        ix.push(k - cols - 1, k - cols, k - 1, k - 1, k - cols, k)
      }
    }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  g.setAttribute('a', new T.Float32BufferAttribute(a, 4))
  g.setIndex(ix)
  return g
}

// Sorts the triangles of a mesh so that those with hit(number of one of their corners) come last, and says where they begin: a drawRange up to there leaves them out, at no cost while they are drawn
export function behind(g, hit) {
  const ix = g.index,
    n = (ix ?? g.getAttribute('position')).count / 3,
    keep = [],
    last = []
  for (let t = 0; t < n; t++) (hit(ix ? ix.getX(t * 3 + 2) : t * 3) ? last : keep).push(t)
  const L = [...keep, ...last],
    sort = (A) => {
      const w = A.itemSize * 3,
        from = A.array,
        to = new from.constructor(from.length)
      L.forEach((t, i) => to.set(from.subarray(t * w, t * w + w), i * w))
      A.array.set(to)
    }
  if (ix) sort(ix)
  else for (const k in g.attributes) sort(g.attributes[k])
  return keep.length * 3
}

// ------------------------------------------------------------ painted textures, once per session
const KEEP = {},
  once = (k, f) => (KEEP[k] ??= f())
function channels(N, layers) {
  const D = new Uint8Array(N * N * 4)
  layers.forEach((paint, k) => {
    const g = makeCanvas(N, N)
    g.fillStyle = '#000'
    g.fillRect(0, 0, N, N)
    g.lineCap = g.lineJoin = 'round'
    const tile = (x, y, R, f) => {
      for (const i of [-N, 0, N])
        for (const j of [-N, 0, N])
          if (x + i > -R && x + i < N + R && y + j > -R && y + j < N + R) {
            g.save()
            g.translate(x + i, y + j)
            f(g)
            g.restore()
          }
    }
    paint(g, tile)
    const s = g.getImageData(0, 0, N, N).data
    for (let i = 0; i < N * N; i++) D[i * 4 + k] = s[i * 4]
  })
  const t = new T.DataTexture(D, N, N)
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.magFilter = T.LinearFilter
  t.minFilter = T.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.anisotropy = 8
  t.needsUpdate = true
  return t
}
const W = (v, a) => `rgba(${v},${v},${v},${a})`
// Clear ice. r: broad strokes of tone. g: cracks, with the bright sheets of broken ice beside them. b: trapped air, in strings that rose while the water froze. a: foam
export const clearIce = () =>
  once('ice', () => {
    const r = random(4021),
      N = 512
    return channels(N, [
      (g, tile) => {
        g.fillStyle = '#787878'
        g.fillRect(0, 0, N, N)
        for (let i = 0; i < 70; i++) {
          const w = 20 + 90 * r(),
            h = 60 + 190 * r(),
            up = r() < 0.5,
            a = 0.05 + 0.12 * r()
          tile(r() * N, r() * N, 260, (g) => {
            g.rotate((r() - 0.5) * 0.5)
            const q = g.createLinearGradient(-w / 2, 0, w / 2, 0)
            q.addColorStop(0, W(up ? 255 : 0, 0))
            q.addColorStop(0.35, W(up ? 255 : 0, a))
            q.addColorStop(1, W(up ? 255 : 0, 0))
            g.fillStyle = q
            g.beginPath()
            g.moveTo(-w / 2, -h * 0.4)
            g.lineTo(w * 0.3, -h / 2)
            g.lineTo(w / 2, h * 0.4)
            g.lineTo(-w * 0.4, h / 2)
            g.fill()
          })
        }
        // shell-shaped breaks: rings that run out from where the ice was struck
        for (let i = 0; i < 7; i++) {
          const a = r() * TAU,
            l = 0.7 + r()
          tile(r() * N, r() * N, 130, (g) => {
            for (let k = 0; k < 9; k++) {
              g.strokeStyle = W(k % 2 ? 255 : 20, 0.16)
              g.lineWidth = 2.5
              g.beginPath()
              g.arc(0, 0, 18 + k * k * 1.1 + k * 5, a, a + l)
              g.stroke()
            }
          })
        }
      },
      (g, tile) => {
        for (let i = 0; i < 9; i++) {
          let x = 0,
            y = 0,
            a = (i % 3 ? PI / 2 : 0) + (r() - 0.5) * 1.1
          const L = [[0, 0]]
          for (let k = 0; k < 9; k++) {
            a += (r() - 0.5) * 0.8
            const l = 16 + 34 * r()
            x += Math.cos(a) * l
            y += Math.sin(a) * l
            L.push([x, y])
          }
          const side = r() < 0.5 ? -1 : 1,
            wide = 16 + 46 * r(),
            bold = 1.2 + 2 * r(),
            off = L.map(() => 0.3 + 0.7 * r())
          tile(r() * N, r() * N, 460, (g) => {
            for (let k = 1; k < L.length; k++) {
              const [ax, ay] = L[k - 1],
                [bx, by] = L[k],
                l = Math.hypot(bx - ax, by - ay),
                nx = (-(by - ay) / l) * side,
                ny = ((bx - ax) / l) * side,
                q = g.createLinearGradient(ax, ay, ax + nx * wide, ay + ny * wide)
              q.addColorStop(0, W(255, 0.42))
              q.addColorStop(0.25, W(255, 0.16))
              q.addColorStop(1, W(255, 0))
              g.fillStyle = q
              g.beginPath()
              g.moveTo(ax, ay)
              g.lineTo(bx, by)
              g.lineTo(bx + nx * wide * off[k], by + ny * wide * off[k])
              g.lineTo(ax + nx * wide * off[k - 1], ay + ny * wide * off[k - 1])
              g.fill()
            }
            g.strokeStyle = W(255, 0.95)
            g.lineWidth = bold
            g.beginPath()
            L.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y)))
            g.stroke()
            g.lineWidth = 0.8
            g.strokeStyle = W(255, 0.6)
            for (let k = 1; k < L.length; k += 2) {
              g.beginPath()
              g.moveTo(...L[k])
              g.lineTo(L[k][0] + (off[k] - 0.6) * 70, L[k][1] + (off[k - 1] - 0.5) * 80)
              g.stroke()
            }
          })
        }
      },
      (g, tile) => {
        for (let i = 0; i < 34; i++) {
          const n = 8 + 18 * r(),
            B = []
          let x = 0,
            y = 0
          for (let k = 0; k < n; k++) {
            x += (r() - 0.5) * 5
            y += 5 + 13 * r()
            B.push([x, y, 0.9 + 2.6 * r() ** 2])
          }
          tile(r() * N, r() * N, 330, (g) => {
            for (const [x, y, s] of B) {
              g.fillStyle = W(255, 0.3)
              g.beginPath()
              g.ellipse(x, y, s * 1.1, s * 1.5, 0, 0, TAU)
              g.fill()
              g.fillStyle = W(255, 0.9)
              g.beginPath()
              g.arc(x - s * 0.3, y - s * 0.5, s * 0.42, 0, TAU)
              g.fill()
            }
          })
        }
        for (let i = 0; i < 9; i++) {
          const B = Array.from({ length: 16 }, () => [(r() - 0.5) * 70, (r() - 0.5) * 50, 2 + 6 * r() ** 2])
          tile(r() * N, r() * N, 60, (g) => {
            for (const [x, y, s] of B) {
              g.strokeStyle = W(255, 0.55)
              g.lineWidth = 1.2
              g.beginPath()
              g.arc(x, y, s, 0, TAU)
              g.stroke()
              g.fillStyle = W(255, 0.16)
              g.fill()
              g.fillStyle = W(255, 0.95)
              g.beginPath()
              g.arc(x - s * 0.35, y - s * 0.4, s * 0.26, 0, TAU)
              g.fill()
            }
          })
        }
      },
      (g, tile) => {
        g.fillStyle = '#fff'
        g.fillRect(0, 0, N, N)
        const O = []
        for (let i = 0; i < 5200 && O.length < 900; i++) {
          const s = i < 260 ? 14 + 22 * r() : i < 1500 ? 6 + 9 * r() : 1.6 + 4 * r(),
            x = r() * N,
            y = r() * N
          if (
            O.some(([a, b, c]) => {
              let dx = Math.abs(a - x),
                dy = Math.abs(b - y)
              dx = Math.min(dx, N - dx)
              dy = Math.min(dy, N - dy)
              return dx * dx + dy * dy < (c + s) ** 2 * 0.8
            })
          )
            continue
          O.push([x, y, s])
          const n = 7 + Math.floor(r() * 4),
            w = Array.from({ length: n }, () => 0.78 + 0.34 * r()),
            q = r() * TAU
          tile(x, y, 44, (g) => {
            const f = g.createRadialGradient(0, 0, s * 0.55, 0, 0, s * 1.1)
            f.addColorStop(0, W(10, 0.95))
            f.addColorStop(0.75, W(60, 0.8))
            f.addColorStop(1, W(150, 0.0))
            g.fillStyle = f
            g.beginPath()
            for (let k = 0; k <= n; k++) {
              const a = q + (k / n) * TAU,
                l = s * w[k % n]
              k ? g.lineTo(Math.cos(a) * l, Math.sin(a) * l) : g.moveTo(Math.cos(a) * l, Math.sin(a) * l)
            }
            g.fill()
          })
        }
      },
    ])
  })
// The floor of the ocean. r: pillows of lava, light above and dark in the joints. g: rust and salts. b: fine grit. a: ripples in the mud
export const basalt = () =>
  once('rock', () => {
    const r = random(909),
      N = 512
    return channels(N, [
      (g, tile) => {
        g.fillStyle = '#303030'
        g.fillRect(0, 0, N, N)
        for (let i = 0; i < 170; i++) {
          const s = i < 26 ? 70 + 50 * r() : i < 80 ? 26 + 34 * r() : 8 + 20 * r(),
            e = 0.45 + 0.5 * r(),
            a = r() * PI,
            b = 64 + 76 * r()
          tile(r() * N, r() * N, 130, (g) => {
            const L = [-Math.sin(a) * 0.4, -Math.cos(a) * 0.4]
            g.rotate(a)
            g.scale(1, e)
            const q = g.createRadialGradient(L[0] * s, L[1] * s, s * 0.1, 0, 0, s)
            q.addColorStop(0, W((b + 62) | 0, 0.95))
            q.addColorStop(0.5, W(b | 0, 0.9))
            q.addColorStop(0.84, W((b * 0.45) | 0, 0.8))
            q.addColorStop(1, W(20, 0))
            g.fillStyle = q
            g.beginPath()
            g.arc(0, 0, s, 0, TAU)
            g.fill()
            if (i % 3 === 0) {
              g.strokeStyle = W(210, 0.16)
              g.lineWidth = 2.5
              for (let k = 0; k < 3; k++) {
                g.beginPath()
                g.arc(0, 0, s * (0.45 + 0.15 * k), PI * (1.1 + 0.1 * k) - a, PI * (1.6 + 0.05 * k) - a)
                g.stroke()
              }
            }
          })
        }
      },
      (g, tile) => {
        for (let i = 0; i < 60; i++) {
          const s = 16 + 60 * r()
          tile(r() * N, r() * N, 90, (g) => {
            const q = g.createRadialGradient(0, 0, 0, 0, 0, s)
            q.addColorStop(0, W(255, 0.4 * r() + 0.1))
            q.addColorStop(1, W(255, 0))
            g.fillStyle = q
            g.scale(1, 0.5 + 0.5 * r())
            g.fillRect(-s, -s, 2 * s, 2 * s)
          })
        }
      },
      (g, tile) => {
        g.fillStyle = '#808080'
        g.fillRect(0, 0, N, N)
        for (let i = 0; i < 5200; i++) {
          const s = 0.6 + 1.7 * r() ** 3
          g.fillStyle = W(r() < 0.5 ? 20 : 240, 0.25 + 0.5 * r())
          g.fillRect(r() * N, r() * N, s, s)
        }
      },
      (g, tile) => {
        for (let i = 0; i < 30; i++) {
          const y = ((i + 0.5) * N) / 30,
            h = N / 30,
            f = Array.from({ length: 4 }, () => r() * TAU)
          for (let k = -1; k < 2; k++) {
            g.lineWidth = h * (0.34 - 0.12 * k)
            g.strokeStyle = W(k < 0 ? 255 : k ? 30 : 150, k < 0 ? 0.5 : 0.4)
            g.beginPath()
            for (let x = 0; x <= N; x += 8) {
              const v =
                y +
                k * h * 0.28 +
                3.5 * Math.sin((TAU * x) / N + f[0]) +
                2.5 * Math.sin((TAU * 3 * x) / N + f[1]) +
                1.6 * Math.sin((TAU * 7 * x) / N + f[2])
              x ? g.lineTo(x, v) : g.moveTo(x, v)
            }
            g.stroke()
          }
        }
      },
    ])
  })
// The salt on the road, 7 m to a side. A crust in plates, as salt dries: r tone, g crystals (over .5 light, under .5 dark), b one value for a whole plate, a the joints
export const crust = () =>
  once('crust', () => {
    const r = random(313),
      N = 512,
      M = 11,
      D = channels(N, [
        (g, tile) => {
          g.fillStyle = '#6a6a6a'
          g.fillRect(0, 0, N, N)
          for (let i = 0; i < 240; i++) {
            const s = 8 + 60 * r() ** 1.8,
              b = r() < 0.5 ? 20 : 215
            tile(r() * N, r() * N, 80, (g) => {
              g.rotate(r() * PI)
              g.scale(1, 0.35 + 0.5 * r())
              const q = g.createRadialGradient(0, 0, 0, 0, 0, s)
              q.addColorStop(0, W(b, 0.34))
              q.addColorStop(0.6, W(b, 0.18))
              q.addColorStop(1, W(b, 0))
              g.fillStyle = q
              g.fillRect(-s, -s, 2 * s, 2 * s)
            })
          }
          for (let i = 0; i < 2600; i++) {
            g.fillStyle = W(r() < 0.6 ? 25 : 230, 0.12 + 0.25 * r())
            const s = 1 + 2.6 * r() ** 2
            g.fillRect(r() * N, r() * N, s, s)
          }
        },
        (g, tile) => {
          g.fillStyle = '#808080'
          g.fillRect(0, 0, N, N)
          for (let i = 0; i < 620; i++) {
            const s = 2 + 8.5 * r() ** 2.6,
              e = 0.5 + 0.5 * r(),
              a = r() * PI
            tile(r() * N, r() * N, 16, (g) => {
              g.fillStyle = W(8, 0.55)
              g.beginPath()
              g.ellipse(s * 0.25, s * 0.55, s * 0.95, s * 0.5, 0, 0, TAU)
              g.fill()
              const P = [
                [0, -1],
                [0.8 * e, -0.35],
                [0.7 * e, 0.55],
                [0, 1],
                [-0.8 * e, 0.45],
                [-0.7 * e, -0.4],
              ].map(([x, y]) => [
                s * (x * Math.cos(a) * 0.9 - y * Math.sin(a) * 0.5),
                s * (x * Math.sin(a) * 0.5 + y * Math.cos(a) * 0.9),
              ])
              P.forEach((p, k) => {
                const q = P[(k + 1) % 6]
                g.fillStyle = W([255, 225, 150, 95, 120, 205][k], 1)
                g.beginPath()
                g.moveTo(0, -s * 0.15)
                g.lineTo(...p)
                g.lineTo(...q)
                g.fill()
              })
            })
          }
        },
      ]),
      px = D.image.data,
      G = Array.from({ length: M * M }, () => [r(), r(), r()]),
      k = M / N
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const X =
            x * k +
            0.16 * Math.sin(TAU * ((y * 7) / N + Math.sin((TAU * x * 3) / N) * 0.2)) +
            0.07 * Math.sin((TAU * y * 23) / N + (x * TAU * 5) / N),
          Y =
            y * k +
            0.16 * Math.sin(TAU * ((x * 6) / N + Math.sin((TAU * y * 4) / N) * 0.2)) +
            0.07 * Math.sin((TAU * x * 19) / N - (y * TAU * 7) / N),
          I = Math.floor(X),
          J = Math.floor(Y)
        let a = 9,
          b = 9,
          v = 0
        for (let j = -1; j < 2; j++)
          for (let i = -1; i < 2; i++) {
            const c = G[((((J + j) % M) + M) % M) * M + ((((I + i) % M) + M) % M)],
              e = Math.hypot(I + i + c[0] - X, J + j + c[1] - Y)
            if (e < a) {
              b = a
              a = e
              v = c[2]
            } else if (e < b) b = e
          }
        const o = (y * N + x) * 4
        px[o + 2] = v * 255
        px[o + 3] = 255 * (1 - ease((b - a - 0.02) / 0.15))
      }
    D.needsUpdate = true
    return D
  })
// Puffs with volume. r: light on them, a: how thick. Four different ones in a square: smoke, smoke, spray, spray
export const puffs = () =>
  once('puffs', () => {
    const r = random(61),
      N = 512,
      H = N / 2,
      g = makeCanvas(N, N),
      s = makeCanvas(N, N)
    for (let q = 0; q < 4; q++) {
      const X = (q % 2) * H + H / 2,
        Y = (q >> 1) * H + H / 2,
        wet = q > 1
      for (let i = 0; i < (wet ? 240 : 64); i++) {
        const a = r() * TAU,
          d = Math.sqrt(r()) * (wet ? 74 : 60),
          x = X + Math.cos(a) * d,
          y = Y + Math.sin(a) * d * (wet ? 1.1 : 1),
          R = wet ? 3 + 22 * r() ** 2.4 : 22 + 26 * r(),
          k = wet ? 0.1 + 0.5 * r() ** 2 : 0.1
        let f = g.createRadialGradient(x, y, 0, x, y, R)
        f.addColorStop(0, W(255, k))
        f.addColorStop(wet ? 0.55 : 0.4, W(255, k * 0.62))
        f.addColorStop(1, W(255, 0))
        g.fillStyle = f
        g.fillRect(x - R, y - R, 2 * R, 2 * R)
        const up = clamp(0.5 + ((Y - y) * 0.8 + (X - x) * 0.5) / 95 + (r() - 0.5) * 0.35),
          lx = x - R * 0.25,
          ly = y - R * 0.3
        f = s.createRadialGradient(lx, ly, 0, x, y, R)
        f.addColorStop(0, W((255 * up) | 0, 0.75))
        f.addColorStop(1, W((255 * up * 0.55) | 0, 0))
        s.fillStyle = f
        s.fillRect(x - R, y - R, 2 * R, 2 * R)
      }
    }
    const A = g.getImageData(0, 0, N, N).data,
      L = s.getImageData(0, 0, N, N).data,
      D = new Uint8Array(N * N * 4)
    for (let i = 0; i < N * N; i++) {
      const x = (i % H) - H / 2,
        y = (((i / N) | 0) % H) - H / 2,
        k = 1 - ease((Math.hypot(x, y) - H * 0.36) / (H * 0.13))
      D[i * 4] = L[i * 4] * (L[i * 4 + 3] ? 255 / Math.max(90, L[i * 4 + 3]) : 0)
      D[i * 4 + 3] = A[i * 4 + 3] * k
    }
    const t = new T.DataTexture(D, N, N)
    t.magFilter = T.LinearFilter
    t.minFilter = T.LinearMipmapLinearFilter
    t.generateMipmaps = true
    t.flipY = true
    t.needsUpdate = true
    return t
  })
export const cloud = () =>
  once('cloud', () => {
    const rnd = random(77),
      N = 128,
      D = new Uint8Array(N * N * 4),
      w = [0, 1, 2].map(() =>
        Array.from({ length: 14 }, () => [1 + Math.floor(rnd() * 7), Math.floor(rnd() * 7) - 3, rnd() * TAU])
      )
    for (let i = 0; i < N * N; i++)
      for (let k = 0; k < 3; k++) {
        let v = 0
        w[k].forEach(
          ([x, y, p], j) =>
            (v +=
              Math.sin(
                (TAU * ((i % N) * x + Math.floor(i / N) * y)) / N +
                  p +
                  (j > 6 ? 2.2 * Math.sin(((TAU * (i % N)) / N) * 2 + p) : 0)
              ) /
              (1 + x * 0.35))
        )
        D[i * 4 + k] = clamp(0.5 + v / 11) * 255
        D[i * 4 + 3] = 255
      }
    const t = new T.DataTexture(D, N, N)
    t.wrapS = t.wrapT = T.RepeatWrapping
    t.magFilter = T.LinearFilter
    t.minFilter = T.LinearMipmapLinearFilter
    t.generateMipmaps = true
    t.needsUpdate = true
    return t
  })

// ------------------------------------------------------------ shaders
// The water: black below, a last blue at the height of the eye, the glow of the ice above. under: 0 air, 1 water
// dusk: 1 when one has just come in and sees nothing yet, 0 when the eye is used to the dark
export const FOG = `uniform float under,dusk;vec3 sea(vec3 v){float u=v.y;return (1.-.30*dusk*under)*mix(mix(vec3(.006,.034,.060),vec3(.0004,.004,.010),smoothstep(.02,-.42,u)),vec3(.030,.215,.310),smoothstep(-.05,.42,u));}
uniform vec4 pale,fire;   // two lights that lie behind ice or far off in the water: place and strength. One sees where they are, not a beam: as wide as they are, m, at their distance
float lamp_(vec4 L,vec3 v,vec2 wide){if(L.w<=0.)return 0.;vec3 w=L.xyz-cameraPosition;float D=length(w);w/=D;vec3 x=normalize(vec3(-w.z,0.,w.x));vec2 e=vec2(dot(v,x),dot(v,cross(x,w)))*D/wide;return step(.2,dot(v,w))*L.w*exp(-.5*dot(e,e));}
vec3 murk(vec3 c,vec3 at){vec3 v=at-cameraPosition;float d=length(v);v/=d;c=mix(c*(1.-.22*dusk*under*smoothstep(12.,40.,d)),sea(v),(1.-exp(-d*d*.000052-d*.0030))*under);
  if(pale.w+fire.w>0.)c+=vec3(.10,.44,.47)*lamp_(pale,v,mix(vec2(22.,13.),vec2(11.,15.),under))*smoothstep(mix(2.,10.,under),mix(20.,48.,under),d)+(vec3(.24,.080,.012)*lamp_(fire,v,vec2(56.,19.))+vec3(.16,.050,.008)*lamp_(fire,v,vec2(12.,6.)))*smoothstep(14.,70.,d);return c;}`
export const VERT =
  'attribute vec4 a;varying vec4 q;varying vec3 at;void main(){q=a;at=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);}'
export const HEAD = 'uniform sampler2D ice,rock,noise;uniform float t;varying vec4 q;varying vec3 at;' + FOG
// Blocks: l the place on the block in metres, N its face, fu the place on the face
export const BLOCKV = `attribute vec4 a;varying vec4 q;varying vec3 at,N,V;varying vec2 fu,vu;
void plane(vec3 l,vec3 n,vec3 v){vec3 X=abs(n.y)>.8?vec3(1.,0.,0.):normalize(cross(vec3(0.,1.,0.),n)),Y=cross(n,X);fu=vec2(dot(l,X),dot(l,Y))+a.z*vec2(3.71,5.37);vu=vec2(dot(v,X),dot(v,Y))/max(.35,dot(v,n));}`
export const BLOCK =
  BLOCKV +
  'void main(){q=a;at=position;N=normal;V=normalize(cameraPosition-at);plane(position,normal,V);gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);}'
// Clear blue ice: tone in broad strokes, cracks on the face, sheets of broken ice and strings of air further in, light edges above and dark ones below.
// h: 0 at the snow, 1 deep down. k: how much light
export const ICE =
  `uniform sampler2D ice,noise;uniform float t;varying vec4 q;varying vec3 at,N,V;varying vec2 fu,vu;` +
  FOG +
  `
vec3 clear(float h,float k){
  vec4 A=texture2D(ice,fu/8.5),B=texture2D(ice,(fu-vu*.5)/8.5+.37),C=texture2D(ice,(fu.yx-vu.yx*1.7)/13.+.71);
  vec3 c=mix(mix(vec3(.70,.93,.99),vec3(.17,.62,.84),smoothstep(0.,.24,h)),mix(vec3(.032,.29,.53),vec3(.004,.050,.120),smoothstep(.40,.95,h)),smoothstep(.12,.55,h));
  float far=1.-.80*h;
  c*=(.42+1.10*A.r)*(.86+.28*C.r)*q.x*1.25*k;c=mix(c,c*vec3(.45,.95,1.25)+vec3(0.,.035,.06)*far*k,smoothstep(.85,.35,q.x));
  c+=(vec3(.24,.60,.72)*(C.g*.34+B.g*.20)+vec3(.55,.86,.95)*(B.b*.36+C.b*.20))*far*far*k*(.45+.6*q.x);
  c=mix(c,vec3(.86,.97,1.)*far*k,A.g*A.g*.36);
  c+=vec3(.50,.76,.86)*pow(max(q.y,0.),1.5)*far*k*(.55+.6*A.r);c*=1.-.55*max(-q.y,0.);
  c=mix(c,mix(vec3(.86,.95,1.),vec3(.20,.66,.92),smoothstep(.10,.42,h))*far*k*(.62+.5*A.r),smoothstep(.55,.85,N.y)*.82);return c;}`
