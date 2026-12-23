// Juniper Heights, the suburb kit: houses, cars, street furniture and landmarks of a 1950s town, as models that are built once
// at the origin and drawn many times.
//   const kit=suburb(names)                    {ranch:{near,mid,far,size:[w,h,d],box,lamps,path}, ...}: numbers only, no three.js, no scene
//                                              names: build only these; without it, all of them
//   suburbWarm(names)                          makes models and textures ahead of time while the browser is idle
//   const kit=yield* suburbSlices(names)       the same in bites of a few milliseconds
//   mirrored(kit.ranch)                        the same house the other way round, signs still readable
//   solidLetters('JUNIPER HEIGHTS',{high:9})   letters that stand on a hillside, in the form of a model
//   const tex=yield* suburbTextures()          two texture arrays and a picture of the street for reflections
//   const m=suburbMaterial(tex,{sun,key,sky,ground,night,wet},WORLD)   one material for everything
//   new Crowd(scene,name,kit.ranch,list,m,R)   all copies of a model on the inside of a ring: near, middle and far, changing over softly
//   new SunMap({...})                          the shadows of the whole town, redrawn a sixth at a time while the sun moves
// By hand: new T.InstancedMesh(suburbGeometry(kit.ranch.near),m,n) plus instanced tintA, tintB, tintC (linear colours) and seed (0..1).
// Metres, y=0 the ground, the front looks to -z, foundations reach -0.6. lamps: [x,y,z,r,g,b,size,hour], hour 0..255 through the dusk.
import * as T from 'three'

// ---- Small maths ----
const { sin, cos, abs, min, max, hypot, floor, ceil, round, sqrt, PI } = Math,
  acos = Math.acos,
  TAU = PI * 2
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x),
  mix = (a, b, t) => a + (b - a) * t,
  smooth = (a, b, x) => {
    x = clamp((x - a) / (b - a))
    return x * x * (3 - 2 * x)
  }
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k],
  sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const unit = (a) => {
  const l = hypot(...a) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}
const dice = (seed) => () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296

// ---- Surfaces ----
// Layers of the texture array, and metres per tile. From ROOM on there is no texture of its own: the shader works these out.
const PLAIN = 0,
  BOARD = 1,
  BRICK = 2,
  SHINGLE = 3,
  GRAVEL = 4,
  STUCCO = 5,
  PLANK = 6,
  RIB = 7,
  STONE = 8,
  TILE = 9,
  HEDGE = 10,
  SIGN = 11,
  LEAF = 12,
  CARD = 13,
  SIGN2 = 14,
  CARD2 = 15,
  STRAW = 16,
  RUBBLE = 17,
  ALL = 18
const ROOM = 18,
  STEEL = 19,
  ENAMEL = 20,
  GLASS = 21,
  TUBE = 22,
  METRES = [2.4, 2.56, 1.8, 2.56, 3, 3, 1.6, 0.64, 3.2, 1.6, 1.2, 1, 1, 1, 1, 1, 1, 2.4, 1, 1, 1, 1, 1]
// c paint, sRGB. t tint of the copy (1 walls or car body, 2 roof or car top, 3 trim) that multiplies the paint. g gloss 0..1.
// e what it shines with at night, h when that comes on: 0 never, otherwise 0..1 through the dusk
const hex = (c) => [(c >> 16) & 255, (c >> 8) & 255, c & 255]
const mat = (k, c = 0xffffff, o = {}) => ({ k, c: hex(c), t: 0, g: 0.2, e: [0, 0, 0], h: 0, ...o })
const lamp = (c, h = 0.4, k = PLAIN, paint = 0xe8e2d2) => mat(k, paint, { e: hex(c), h }),
  haze = (c, h, paint) => mat(PLAIN, paint, { e: hex(c).map((v) => v * 0.6), h }) // haze: glowing letters from afar, a third as bright as the tubes
const M = {
  wall: mat(BOARD, 0xffffff, { t: 1, g: 0.25 }),
  wallTop: mat(PLANK, 0xffffff, { t: 1, g: 0.25 }),
  smooth: mat(PLAIN, 0xffffff, { t: 1, g: 0.3 }),
  accent: mat(PLAIN, 0xffffff, { t: 3, g: 0.35 }),
  white: mat(PLAIN, 0xe9e4d8, { g: 0.35 }),
  cream: mat(PLAIN, 0xd9ceb4, { g: 0.3 }),
  roof: mat(SHINGLE, 0xffffff, { t: 2, g: 0.1 }),
  brick: mat(BRICK, 0x8b5043, { g: 0.1 }),
  pale: mat(BRICK, 0xb39a80, { g: 0.1 }),
  stone: mat(STONE, 0xa29a8c, { g: 0.1 }),
  concrete: mat(STUCCO, 0xaaa498, { g: 0.12 }),
  slab: mat(STONE, 0xb4ada0, { g: 0.12 }),
  plank: mat(PLANK, 0xffffff, { t: 3, g: 0.3 }),
  wood: mat(PLANK, 0x8a6846, { g: 0.2 }),
  grey: mat(PLANK, 0x9b9285, { g: 0.12 }),
  dark: mat(PLAIN, 0x2b2926, { g: 0.3 }),
  black: mat(PLAIN, 0x141414, { g: 0.2 }),
  iron: mat(PLAIN, 0x3a3a38, { g: 0.45 }),
  zinc: mat(PLAIN, 0x9a9c9a, { g: 0.55 }),
  rubber: mat(PLAIN, 0x1c1b1a, { g: 0.15 }),
  rust: mat(PLAIN, 0x7b4a30, { g: 0.15 }),
  chrome: mat(STEEL, 0xf2f2f0, { g: 0.96 }),
  steel: mat(STEEL, 0xd8dad8, { g: 0.72 }),
  rib: mat(RIB, 0xe4e6e4, { g: 0.7 }),
  leaf: mat(LEAF, 0x5f6e40, { g: 0.1 }),
  hedge: mat(HEDGE, 0x4d5c36, { g: 0.1 }),
  rubble: mat(RUBBLE, 0xa39a86, { g: 0.1 }),
  glass: mat(GLASS, 0x303a38, { g: 0.95 }),
  bark: mat(PLANK, 0x5d5046, { g: 0.05 }),
}
const paint = (m, c, o) => ({ ...m, c: hex(c), ...o })

// ---- Builder ----
// Models are drawn as the neighbours see them from the street: x to the right, y up, z towards the street, metres, the front wall at z=0.
// pack() turns them round once, so that the finished model faces -z and the street is ahead of it.
// Polygons are wound anticlockwise seen from outside. Texture coordinates follow from position and normal, in metres,
// so boards run on around a corner: u level to the right, v up the wall or up the roof.
const LETTER = { l: 0, r: 1, d: 2, u: 3, b: 4, f: 5 }
// Where a thing of radius r (metres, as large as it is drawn) changes to its middle and to its far model
const changeAt = (r) => [min(45, 16 + r * 7), min(140, 40 + r * 20)]
class Kit {
  // level 0: near by, 1: from about 45 m, 2: from about 140 m. far: only the plain form is wanted.
  // slack: how many metres a curve may lie beside its true line. least: parts thinner than this are left out, unless they shine
  // q: small things change over sooner, so they are allowed less of both (changeAt below)
  constructor(level = 0, q = 1) {
    this.level = +level
    this.far = this.level === 2
    this.slack = [0, 0.025, 0.12][this.level] * q
    this.least = [0, 0.07, 0.5][this.level] * q
    this.thin = this.least && max(0.02, 0.07 * q)
    this.inside = false
    this.faces = []
    this.lamps = []
    this.paths = []
    this.lights = []
    this.soft = 0
    this.group = 0
    this.eave = null
    this.o = [0, 0, 0]
    this.X = [1, 0, 0]
    this.Y = [0, 1, 0]
    this.Z = [0, 0, 1]
  }
  // Everything fn draws stands in a frame of its own: origin, and the directions of its x and y axis
  at(o, X, Y, fn) {
    const s = [this.o, this.X, this.Y, this.Z]
    X = unit(X)
    Y = unit(Y)
    const d = (v) => [0, 1, 2].map((i) => s[1][i] * v[0] + s[2][i] * v[1] + s[3][i] * v[2])
    this.o = this.to(o)
    this.X = d(X)
    this.Y = d(Y)
    this.Z = cross(this.X, this.Y)
    fn(this)
    ;[this.o, this.X, this.Y, this.Z] = s
  }
  turn(x, y, z, a, fn) {
    this.at([x, y, z], [cos(a), 0, -sin(a)], [0, 1, 0], fn)
  }
  to(p) {
    const { o, X, Y, Z } = this
    return [
      o[0] + X[0] * p[0] + Y[0] * p[1] + Z[0] * p[2],
      o[1] + X[1] * p[0] + Y[1] * p[1] + Z[1] * p[2],
      o[2] + X[2] * p[0] + Y[2] * p[1] + Z[2] * p[2],
    ]
  }
  // Shading runs smoothly over edges inside fn that turn by less than `a` radians
  round(a, fn) {
    const s = [this.soft, this.group]
    this.soft = cos(this.level ? min(a * 1.7, 2.2) : a)
    this.group = ++Kit.groups
    fn(this)
    ;[this.soft, this.group] = s
  }
  near(fn) {
    if (!this.far) fn(this)
  }
  // Everything fn draws is one part: seen from further off it goes if it is too thin to make a line on the screen
  part(fn, least = this.least) {
    // a single face is often a piece of something larger, so it only goes when it is very thin
    if (!this.least || this.inside) return fn()
    const n = this.faces.length
    this.inside = true
    fn()
    this.inside = false
    const F = this.faces
    if (F.length === n) return
    let a = 1e9,
      b = 1e9,
      c = 1e9,
      A = -1e9,
      B = -1e9,
      C = -1e9
    for (let i = n; i < F.length; i++) {
      if (F[i].m.h) return
      for (const p of F[i].p) {
        a = min(a, p[0])
        b = min(b, p[1])
        c = min(c, p[2])
        A = max(A, p[0])
        B = max(B, p[1])
        C = max(C, p[2])
      }
    }
    const x = A - a,
      y = B - b,
      z = C - c,
      long = max(x, y, z)
    if (this.level === 1 && long > 5) return // wires and gutters still draw a line
    if (x + y + z - long - min(x, y, z) < least) F.length = n
  }
  // Thin, but it draws the shape: stays in all levels
  keep(fn) {
    const s = this.inside
    this.inside = true
    fn(this)
    this.inside = s
  }
  // Rows or columns of a skin that can be spared: what lies within `slack` of the straight line between its neighbours
  sparse(n, at, edge) {
    const keep = new Uint8Array(n)
    keep[0] = keep[n - 1] = 1
    for (let i = 1; i < n - 1; i++) if (edge(i)) keep[i] = 1
    const s = this.slack * this.slack,
      cut = (a, b) => {
        if (b - a < 2) return
        let far = s,
          who = -1
        for (let i = a + 1; i < b; i++) {
          const P = at(i),
            Q = at(a),
            R = at(b)
          for (let c = 0; c < P.length; c++) {
            const p = P[c],
              q = Q[c],
              r = R[c],
              x = r[0] - q[0],
              y = r[1] - q[1],
              z = r[2] - q[2],
              l = x * x + y * y + z * z,
              t = l > 1e-12 ? clamp(((p[0] - q[0]) * x + (p[1] - q[1]) * y + (p[2] - q[2]) * z) / l) : 0,
              d = (p[0] - q[0] - x * t) ** 2 + (p[1] - q[1] - y * t) ** 2 + (p[2] - q[2] - z * t) ** 2
            if (d > far) {
              far = d
              who = i
            }
          }
        }
        if (who >= 0) {
          keep[who] = 1
          cut(a, who)
          cut(who, b)
        }
      }
    for (let i = 0, j = 1; j < n; j++)
      if (keep[j]) {
        cut(i, j)
        i = j
      }
    return Array.from(keep.keys()).filter((i) => keep[i])
  }
  poly(m, pts, uv, own, rim) {
    this.least && !this.inside
      ? this.part(() => this.face(m, pts, uv, own, rim), this.thin)
      : this.face(m, pts, uv, own, rim)
  }
  face(m, pts, uv, own, rim) {
    const p = pts.map((q) => this.to(q))
    let n = [0, 0, 0]
    for (let i = 1; i < p.length - 1; i++) n = add(n, cross(sub(p[i], p[0]), sub(p[i + 1], p[0])))
    const l = hypot(...n)
    if (l < 1e-9) return
    n = n.map((v) => v / l)
    const e = rim ?? (this.eave ? p.map((q) => this.eave(q)) : null)
    this.faces.push({ m, p, n, uv, e, own, soft: this.soft, group: this.group, area: l })
  }
  // A quad cut into nu by nv pieces, for baked shade and for the bend of the town
  quad(m, a, b, c, d, nu = 1, nv = 1) {
    if (this.level) {
      nu = ceil(nu / (this.far ? 6 : 3))
      nv = ceil(nv / 3)
    }
    if (nu * nv === 1) return this.poly(m, [a, b, c, d])
    const q = (i, j) => {
      const u = i / nu,
        v = j / nv
      return [0, 1, 2].map((k) => mix(mix(a[k], b[k], u), mix(d[k], c[k], u), v))
    }
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) this.poly(m, [q(i, j), q(i + 1, j), q(i + 1, j + 1), q(i, j + 1)])
  }
  // Box between two corners. skip: letters of the faces nobody sees (left right down up back front)
  box(m, x, y, z, X, Y, Z, skip = '', cut = 0) {
    if (x > X) [x, X] = [X, x]
    if (y > Y) [y, Y] = [Y, y]
    if (z > Z) [z, Z] = [Z, z]
    if (this.least && !this.inside) return this.part(() => this.box(m, x, y, z, X, Y, Z, skip, cut))
    const n = cut && !this.far ? (v) => max(1, ceil(v / cut)) : () => 1,
      a = n(X - x),
      b = n(Y - y),
      c = n(Z - z),
      s = (k) => !skip.includes(k)
    if (s('f')) this.quad(m, [x, y, Z], [X, y, Z], [X, Y, Z], [x, Y, Z], a, b)
    if (s('b')) this.quad(m, [X, y, z], [x, y, z], [x, Y, z], [X, Y, z], a, b)
    if (s('r')) this.quad(m, [X, y, Z], [X, y, z], [X, Y, z], [X, Y, Z], c, b)
    if (s('l')) this.quad(m, [x, y, z], [x, y, Z], [x, Y, Z], [x, Y, z], c, b)
    if (s('u')) this.quad(m, [x, Y, Z], [X, Y, Z], [X, Y, z], [x, Y, z], a, c)
    if (s('d')) this.quad(m, [x, y, z], [X, y, z], [X, y, Z], [x, y, Z], a, c)
  }
  // Square bar from a to b
  bar(m, a, b, w, h = w, skip = 'du') {
    const d = sub(b, a),
      l = hypot(...d),
      y = unit(d),
      x = unit(abs(y[1]) > 0.95 ? [1, 0, 0] : cross(y, [0, 1, 0])),
      X = unit(
        sub(
          x,
          y.map((v) => v * dot(x, y))
        )
      )
    this.at(a, X, y, () => this.box(m, -w / 2, 0, -h / 2, w / 2, l, h / 2, skip))
  }
  // Round bar or tapered pole from a to b, n sides
  rod(m, a, b, r, n = 5, R = r, cap = false) {
    if (this.level) {
      if (!this.inside) return this.part(() => this.rod(m, a, b, r, n, R, cap))
      n = this.sides(n, max(r, R))
    }
    const y = unit(sub(b, a)),
      x = unit(cross(y, abs(y[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])),
      z = cross(x, y)
    const q = (o, r, i) => {
      const f = (i / n) * TAU
      return [0, 1, 2].map((k) => o[k] + (x[k] * sin(f) + z[k] * cos(f)) * r)
    }
    this.round(1.4, () => {
      for (let i = 0; i < n; i++) this.poly(m, [q(a, r, i), q(a, r, i + 1), q(b, R, i + 1), q(b, R, i)])
    })
    if (cap)
      this.poly(
        m,
        Array.from({ length: n }, (_, i) => q(b, R, i))
      )
  }
  // A bent tube through points: neon, handlebars, wires. shut joins its ends
  tube(m, pts, r, n = 4, shut = false) {
    if (this.level) n = 3
    const k = pts.length,
      rows = []
    let x = null
    for (let i = 0; i < k; i++) {
      const a = pts[shut ? (i + k - 1) % k : max(0, i - 1)],
        b = pts[shut ? (i + 1) % k : min(k - 1, i + 1)],
        y = unit(sub(b, a))
      x = unit(
        x
          ? sub(
              x,
              y.map((v) => v * dot(x, y))
            )
          : cross(y, abs(y[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])
      )
      const z = cross(x, y)
      rows.push(
        Array.from({ length: n + 1 }, (_, j) => {
          const f = (j / n) * TAU
          return [0, 1, 2].map((q) => pts[i][q] + (x[q] * sin(f) + z[q] * cos(f)) * r)
        })
      )
    }
    if (shut) rows.push(rows[0])
    this.round(1.7, () => this.loft(m, rows))
  }
  // Skin over rows of points. Row to row runs up, along a row runs right, seen from outside. m may be a function (row, column)
  loft(m, rows, uv) {
    if (this.slack && rows.length > 1) {
      if (this.least && !this.inside) return this.part(() => this.loft(m, rows, uv))
      const f = typeof m === 'function' ? m : null,
        J = rows.length,
        I = rows[0].length,
        same = (a, b) =>
          a === b ||
          (a &&
            b &&
            a.k === b.k &&
            a.t === b.t &&
            a.h === b.h &&
            a.c[0] === b.c[0] &&
            a.c[1] === b.c[1] &&
            a.c[2] === b.c[2])
      const M =
          f && Array.from({ length: J - 1 }, (_, j) => Array.from({ length: I - 1 }, (_, i) => f(j, i))),
        cols = Array.from({ length: I }, (_, i) => rows.map((r) => r[i]))
      const js = this.sparse(
          J,
          (j) => rows[j],
          (j) => M && M[j].some((a, i) => !same(a, M[j - 1][i]))
        ),
        is = this.sparse(
          I,
          (i) => cols[i],
          (i) => M && M.some((r) => !same(r[i], r[i - 1]))
        )
      if (
        is.length < 4 &&
        I > 3 &&
        rows.every((r) => hypot(r[0][0] - r[I - 1][0], r[0][1] - r[I - 1][1], r[0][2] - r[I - 1][2]) < 1e-5)
      ) {
        const a = round((I - 1) / 3),
          b = round(((I - 1) * 2) / 3)
        is.splice(0, 9, 0, a, b, I - 1)
      } // a thin tube stays a tube
      if (js.length < J || is.length < I) {
        rows = js.map((j) => is.map((i) => rows[j][i]))
        if (f) m = (j, i) => M[js[j]][is[i]]
        if (uv) {
          const u = uv
          uv = (j, i) => u(js[j], is[i])
        }
      }
    }
    for (let j = 0; j < rows.length - 1; j++)
      for (let i = 0; i < rows[j].length - 1; i++) {
        const a = rows[j][i],
          b = rows[j][i + 1],
          c = rows[j + 1][i + 1],
          d = rows[j + 1][i],
          k = typeof m === 'function' ? m(j, i) : m
        if (!k) continue
        const same = (p, q) => abs(p[0] - q[0]) + abs(p[1] - q[1]) + abs(p[2] - q[2]) < 1e-5
        const p = [a, b, c, d],
          w = uv ? [uv(j, i), uv(j, i + 1), uv(j + 1, i + 1), uv(j + 1, i)] : null,
          keep = p.map((q, i) => !same(q, p[(i + 3) % 4]))
        const f = p.filter((_, i) => keep[i])
        if (f.length < 3) continue
        if (f.length === 4 && abs(dot(unit(cross(sub(b, a), sub(c, a))), sub(d, a))) > 0.004) {
          // a twisted quad is two triangles
          this.poly(k, [a, b, c], w && [w[0], w[1], w[2]])
          this.poly(k, [a, c, d], w && [w[0], w[2], w[3]])
        } else this.poly(k, f, w && w.filter((_, i) => keep[i]))
      }
  }
  // Turned shape about the y axis: list of [radius, height], from the bottom up on the outside. flat: angle that stays an edge
  lathe(m, list, n = 12, edge = 0.7) {
    if (this.level && !this.inside) return this.part(() => this.lathe(m, list, n, edge))
    n = this.sides(n, Math.max(...list.map((p) => p[0])))
    const rows = list.map(([r, y]) =>
      Array.from({ length: n + 1 }, (_, i) => {
        const a = (i / n) * TAU
        return [sin(a) * r, y, cos(a) * r]
      })
    )
    this.round(edge, () => this.loft(typeof m === 'function' ? (j) => m(j) : m, rows))
  }
  // Curves inside fn may lie that many metres beside their true line, near by too
  loose(s, fn) {
    const old = this.slack
    this.slack = max(old, s)
    fn(this)
    this.slack = old
  }
  // As many sides as it takes for a circle of radius r to look round from there
  sides(n, r) {
    return this.slack ? min(n, max(3, ceil(PI / acos(max(-0.5, 1 - (1.5 * this.slack) / r))))) : n
  }
  // A light that belongs to the model: a halo and a pool for the road (lamps), and baked light on the model itself
  light(p, c, o = {}) {
    const q = this.to(p),
      k = hex(c)
    if (o.halo !== 0) this.lamps.push([...q, ...k, o.halo ?? 1, round(255 * (o.h ?? 0.4))])
    if (o.reach)
      this.lights.push({
        p: q,
        c: k.map((v) => (v / 255) ** 2.2),
        reach: o.reach,
        power: o.power ?? 1,
        h: o.h ?? 0.4,
        dir: o.dir && unit(o.dir),
      })
  }
}
Kit.groups = 0

// ---- From polygons to vertex arrays, with the open sky and the lamp light baked in ----
const CELL = 0.22
// Places as whole numbers, so that points that meet find each other fast: 1/500 m, up to 130 m from the middle
const spot = (p) =>
  (round(p[0] * 500) + 65536) * 17179869184 + (round(p[1] * 500) + 65536) * 131072 + round(p[2] * 500) + 65536
// from: the near model's own pack, whose shade the simpler ones take over, so that the light on them does not change with the distance
function pack(kit, from) {
  const { faces } = kit
  // Smooth groups: average the normals that meet at a point and differ by less than the group allows
  const groups = new Map()
  for (const f of faces)
    if (f.soft) {
      let g = groups.get(f.group)
      if (!g) groups.set(f.group, (g = new Map()))
      f.at = f.p.map(spot)
      for (const k of f.at) {
        const l = g.get(k)
        l ? l.push(f) : g.set(k, [f])
      }
    }
  const P = [],
    N = [],
    U = [],
    C = [],
    K = [],
    E = [],
    I = [],
    S = [],
    seen = new Map(),
    ix = [],
    q = [0, 0, 0]
  for (const f of faces) {
    const { m, n } = f,
      flat = abs(n[1]) > 0.98,
      t = flat ? [1, 0, 0] : unit([n[2], 0, -n[0]]),
      b = flat ? [0, 0, n[1] > 0 ? -1 : 1] : cross(n, t),
      scale = 1 / METRES[m.k],
      g = f.soft && groups.get(f.group),
      count = f.p.length
    ix.length = 0
    for (let i = 0; i < count; i++) {
      const p = f.p[i]
      q[0] = n[0]
      q[1] = n[1]
      q[2] = n[2]
      if (f.own) {
        q[0] = f.own[i][0]
        q[1] = f.own[i][1]
        q[2] = f.own[i][2]
      } else if (g) {
        q[0] = q[1] = q[2] = 0
        for (const e of g.get(f.at[i])) {
          const o = e.n
          if (o[0] * n[0] + o[1] * n[1] + o[2] * n[2] >= f.soft) {
            q[0] += o[0] * e.area
            q[1] += o[1] * e.area
            q[2] += o[2] * e.area
          }
        }
        const l = hypot(q[0], q[1], q[2]) || 1
        q[0] /= l
        q[1] /= l
        q[2] /= l
      }
      const u = f.uv ? f.uv[i][0] : (p[0] * t[0] + p[1] * t[1] + p[2] * t[2]) * scale,
        v = f.uv ? f.uv[i][1] : (p[0] * b[0] + p[1] * b[1] + p[2] * b[2]) * scale
      let list = null
      if (g || f.own) {
        // the same corner again: share it
        const k = g ? f.at[i] : spot(p)
        list = seen.get(k)
        let hit = -1
        if (list) {
          for (const j of list)
            if (
              K[j * 4] === m.k &&
              C[j * 4] === m.c[0] &&
              C[j * 4 + 1] === m.c[1] &&
              C[j * 4 + 2] === m.c[2] &&
              K[j * 4 + 1] === m.t &&
              E[j * 4 + 3] === (m.h ? max(1, round(m.h * 255)) : 0) &&
              E[j * 4] === m.e[0] &&
              abs(N[j * 3] - q[0]) + abs(N[j * 3 + 1] - q[1]) + abs(N[j * 3 + 2] - q[2]) < 0.006 &&
              abs(U[j * 2] - u) + abs(U[j * 2 + 1] - v) < 0.004
            ) {
              hit = j
              break
            }
        } else seen.set(k, (list = []))
        if (hit >= 0) {
          ix.push(hit)
          continue
        }
      }
      const at = P.length / 3,
        e = f.e ? f.e[i] : null
      ix.push(at)
      if (list) list.push(at)
      P.push(p[0], p[1], p[2])
      N.push(q[0], q[1], q[2])
      U.push(u, v)
      C.push(m.c[0], m.c[1], m.c[2], 255)
      K.push(m.k, m.t, round(clamp(m.g) * 255), m.w ?? 0)
      E.push(m.e[0], m.e[1], m.e[2], m.h ? max(1, round(m.h * 255)) : 0)
      S.push(e ? round(clamp(e[0] * 50, 0, 255)) : 0, e ? round(clamp(e[1] * 50, 0, 255)) : 0)
    }
    for (let i = 1; i < ix.length - 1; i++) I.push(ix[0], ix[i], ix[i + 1])
  }
  const v = P.length / 3,
    L = new Uint8Array(v * 4),
    box = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]
  for (let i = 0; i < v * 3; i++) {
    box[i % 3] = min(box[i % 3], P[i])
    box[(i % 3) + 3] = max(box[(i % 3) + 3], P[i])
  }
  const shade = kit.bare ? null : bake(P, N, K, I, C, L, box, kit.lights, from?.shade)
  // Turn round to face -z
  const n = new Int8Array(v * 4)
  for (let i = 0; i < v; i++) {
    P[i * 3] *= -1
    P[i * 3 + 2] *= -1
    n[i * 4] = round(-N[i * 3] * 127)
    n[i * 4 + 1] = round(N[i * 3 + 1] * 127)
    n[i * 4 + 2] = round(-N[i * 3 + 2] * 127)
  }
  return {
    p: new Float32Array(P),
    n,
    u: new Float32Array(U),
    c: new Uint8Array(C),
    k: new Uint8Array(K),
    e: new Uint8Array(E),
    l: L,
    s: new Uint8Array(S),
    i: v > 65535 ? new Uint32Array(I) : new Uint16Array(I),
    shade,
    box: [-box[3], box[1], -box[5], -box[0], box[4], -box[2]],
    lamps: kit.lamps.map(([x, y, z, ...r]) => [-x, y, -z, ...r]),
  }
}
// Even directions over the whole sphere, and how far along them to look
const RAYS = Float64Array.from({ length: 36 * 3 }, (_, j) => {
    const i = (j / 3) | 0,
      y = 1 - (i + 0.5) / 18,
      r = sqrt(1 - y * y),
      a = i * 2.39996
    return j % 3 === 0 ? cos(a) * r : j % 3 === 1 ? y : sin(a) * r
  }),
  STEPS = []
for (let t = 0.12; t < 6; t += 0.17 + t * 0.18) STEPS.push(t)
function bake(P, N, K, I, C, L, box, lights, from) {
  if (from) return from.lay(P, N, C, L)
  const pad = 0.6,
    x0 = box[0] - pad,
    y0 = max(box[1], -0.3),
    z0 = box[2] - pad,
    nx = ceil((box[3] - box[0] + 2 * pad) / CELL),
    ny = ceil((box[4] - y0 + pad) / CELL),
    nz = ceil((box[5] - box[2] + 2 * pad) / CELL),
    by = 1 / CELL
  const vox = new Uint8Array(nx * ny * nz),
    roof = new Uint8Array(nx * nz),
    v = P.length / 3,
    steps = STEPS.length
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t] * 3,
      b = I[t + 1] * 3,
      c = I[t + 2] * 3
    if (K[I[t] * 4] === LEAF && t % 2) continue
    const ax = (P[a] - x0) * by,
      ay = (P[a + 1] - y0) * by,
      az = (P[a + 2] - z0) * by,
      ux = (P[b] - P[a]) * by,
      uy = (P[b + 1] - P[a + 1]) * by,
      uz = (P[b + 2] - P[a + 2]) * by,
      wx = (P[c] - P[a]) * by,
      wy = (P[c + 1] - P[a + 1]) * by,
      wz = (P[c + 2] - P[a + 2]) * by
    const n =
        ceil(
          sqrt(
            max(
              ux * ux + uy * uy + uz * uz,
              wx * wx + wy * wy + wz * wz,
              (ux - wx) ** 2 + (uy - wy) ** 2 + (uz - wz) ** 2
            )
          ) * 1.25
        ) || 1,
      high = (0.5 - y0) * by
    for (let i = 0; i <= n; i++)
      for (let j = 0; j <= n - i; j++) {
        const u = i / n,
          w = j / n,
          y = ay + uy * u + wy * w
        if (y < 0 || y >= ny) continue
        const o = ((az + uz * u + wz * w) | 0) * nx + ((ax + ux * u + wx * w) | 0)
        vox[(y | 0) * nx * nz + o] = 1
        if (y > high) roof[o] = 1
      }
  }
  const full = (x, y, z) => {
    const i = (x - x0) * by,
      j = (y - y0) * by,
      k = (z - z0) * by
    return i < 0 || k < 0 || i >= nx || k >= nz || j >= ny || j < 0
      ? 0
      : vox[((j | 0) * nz + (k | 0)) * nx + (i | 0)]
  }
  const seen = new Map(),
    plane = nx * nz,
    lay = (P, N, C, L) => {
      for (let i = 0, v = P.length / 3; i < v; i++) {
        const px = P[i * 3],
          py = P[i * 3 + 1],
          pz = P[i * 3 + 2],
          a = N[i * 3],
          b = N[i * 3 + 1],
          c = N[i * 3 + 2],
          id =
            ((((round(px * 20) + 2048) * 4096 + round(py * 20) + 2048) * 4096 + round(pz * 20) + 2048) * 16 +
              round(a * 4) +
              8) *
              256 +
            (round(b * 4) + 8) * 16 +
            round(c * 4) +
            8
        let s = seen.get(id)
        if (!s) {
          const sx = px + a * 0.3,
            sy = max(py, 0.02) + b * 0.3,
            sz = pz + c * 0.3,
            gx = (sx - x0) * by,
            gy = (sy - y0) * by,
            gz = (sz - z0) * by,
            ground = -y0 * by
          let open = 0,
            all = 0
          for (let r = 0; r < 108; r += 3) {
            const dx = RAYS[r],
              dy = RAYS[r + 1],
              dz = RAYS[r + 2],
              w = dx * a + dy * b + dz * c
            if (w <= 0.05) continue
            all += w
            let hit = 0
            for (let q = 0; q < steps; q++) {
              const t = STEPS[q] * by,
                x = gx + dx * t,
                y = gy + dy * t,
                z = gz + dz * t,
                off = x < 0 || z < 0 || x >= nx || z >= nz
              if (y < ground) {
                hit = !off && roof[(z | 0) * nx + (x | 0)] ? 0.75 : 0.12
                break
              }
              if (off) {
                if (dy >= 0) break
                continue
              } // out of the model and upwards: open sky
              if (y >= ny) {
                if (dy >= 0) break
                continue
              }
              if (y >= 0 && vox[(y | 0) * plane + (z | 0) * nx + (x | 0)]) {
                hit = 1 - 0.35 * smooth(1.5, 6, STEPS[q])
                break
              }
            }
            open += w * (1 - hit)
          }
          s = [open / all, 0, 0, 0, 0]
          let top = 0
          for (const g of lights) {
            const dx = g.p[0] - sx,
              dy = g.p[1] - sy,
              dz = g.p[2] - sz,
              r = sqrt(dx * dx + dy * dy + dz * dz)
            if (r > g.reach) continue
            let k = max(0, (dx * a + dy * b + dz * c) / max(r, 0.1)) * 0.85 + 0.15
            k *= (g.power * (1 - r / g.reach) ** 2) / (1 + r * r * 0.35)
            if (g.dir) k *= smooth(0.1, 0.7, -(dx * g.dir[0] + dy * g.dir[1] + dz * g.dir[2]) / r)
            for (let t = 0.3; t < r - 0.35 && k > 0.002; t += 0.2)
              if (full(sx + (dx / r) * t, sy + (dy / r) * t, sz + (dz / r) * t)) k *= 0.25
            s[1] += g.c[0] * k
            s[2] += g.c[1] * k
            s[3] += g.c[2] * k
            if (k > top) {
              top = k
              s[4] = g.h
            }
          }
          seen.set(id, s)
        }
        C[i * 4 + 3] = round(255 * clamp(s[0] * 1.12))
        for (let q = 0; q < 3; q++) L[i * 4 + q] = round(255 * sqrt(clamp(s[q + 1] / 4)))
        L[i * 4 + 3] = s[4] ? max(1, round(s[4] * 255)) : 0
      }
    }
  lay(P, N, C, L)
  return { lay }
}

// ---- Lettering ----
// Our own signwriter's alphabet. A stroke is a run of points on a grid 8 wide and 12 high, two hex digits each; ( rounds its corners.
const ABC = {
  A: '004c80 2565',
  B: '0c00 (0c5c8c865606 (065686805000',
  C: '(8a8c0c008082',
  D: '0c00 (0c5c8c805000',
  E: '8c0c0080 0666',
  F: '8c0c00 0666',
  G: '(8a8c0c008083 838646',
  H: '0c00 8c80 0686',
  I: '4c40',
  J: '(8c800003',
  K: '0c00 8c05 3880',
  L: '0c0080',
  M: '000c448c80',
  N: '000c808c',
  O: '(4c0c00808c4c',
  P: '0c00 (0c5c8c865606',
  Q: '(4c0c00808c4c 5380',
  R: '0c00 (0c5c8c865606 4680',
  S: '(8a8c0c0686800002',
  T: '0c8c 4c40',
  U: '(0c00808c',
  V: '0c408c',
  W: '0c2049608c',
  X: '0c80 8c00',
  Y: '0c468c 4640',
  Z: '0c8c0080',
  0: '(4c0c00808c4c',
  1: '2a4c40',
  2: '(0a0c8c8600 0080',
  3: '(0a0c8c8646 (4686800002',
  4: '6c0484 6c60',
  5: '8c0c0747 (4787800002',
  6: '(8a8c0c00808707',
  7: '0c8c30',
  8: '(46060c8c8646 (460600808646',
  9: '(0200808c0c0585',
  '&': '(80292c6c6905004083',
  "'": '4c49',
  '.': '4041',
  ':': '4243 4849',
  '-': '2666',
  '!': '4c44 4140',
  '¢': '(8878080282 4a40',
}
// Handwriting for neon: every small letter starts and ends on the line, so a word is one bent tube
const PEN = {
  J: [-0.5, 9, 2.5, 11.6, 4.6, 11, 3.7, 2, 2.6, -4, 0, -4.6, -0.6, -2.4, 4.8, 0.6],
  P: [0.2, 0, 1.4, 11, 4.8, 11.8, 6.2, 9, 4.8, 6, 1, 5.4],
  G: [6, 9.6, 5, 11.6, 2, 11, 0.4, 6, 2, 0.4, 4.6, 0.6, 5.4, 5, 5.2, -3, 3, -4.6, 1.6, -2.6, 6, 0.6],
  u: [0, 0, 1.5, 5, 1.2, 0.2, 3, 0, 4.3, 5, 4, 0, 5.2, 0],
  n: [0, 0, 1, 5, 1, 0, 1.5, 3.5, 3, 5, 3.9, 4, 3.6, 0, 5, 0],
  i: [0, 0, 1.5, 5, 1.3, 0, 3.6, 0],
  p: [0, 0, 1.3, 5, 0.2, -5, 1.3, 4, 3, 5.2, 4.1, 3, 3, 0, 1.5, 0.3, 4.8, 0],
  e: [0, 0, 3, 3, 2.6, 5.2, 1, 5, 0.5, 1.5, 1.8, 0, 4.2, 0.6],
  r: [0, 0, 1, 5.4, 1.7, 4.3, 3.1, 4.7, 2.8, 1, 3.4, 0, 4.4, 0],
  o: [0, 0, 1.5, 4.9, 0.3, 2.5, 1.6, -0.1, 3.3, 2, 2.6, 4.9, 1.5, 4.6, 4.6, 4.2],
  v: [0, 4, 1.4, -0.2, 3, 4.9, 4.6, 4.1],
  j: [0, 0, 1.8, 5, 1.1, -4, -0.3, -5, -1.0, -3.4, 3.2, 0.2],
  a: [3.2, 4.6, 1.4, 5.2, 0.3, 2.5, 1.4, -0.1, 3, 2, 3.5, 4.9, 3.2, 0.4, 4.6, 0],
  l: [0, 0, 2.2, 8, 1.6, 11.4, 0.7, 9, 0.9, 1, 2, -0.1, 3.2, 0.3],
  t: [0, 0, 1.5, 9, 1, 1, 2, -0.1, 3.2, 0.2],
  s: [0, 0, 1.8, 5.2, 2.7, 2, 1.6, -0.1, 0.3, 0.8, 3.8, 0],
  m: [0, 0, 1, 5, 1, 0, 1.4, 3.6, 2.6, 5, 3.2, 3.8, 3, 0, 3.5, 3.6, 4.8, 5, 5.5, 3.8, 5.2, 0, 6.6, 0],
  y: [0, 0, 1.2, 5, 1.2, 0.4, 3, 0.2, 4.2, 5, 3.6, -4, 2.2, -5, 1.6, -3.2, 5.2, 0.4],
}
const rounder = (p, n = 2) => {
  for (; n--;) {
    const q = [p[0]]
    for (let i = 0; i < p.length - 1; i++) {
      const a = p[i],
        b = p[i + 1]
      q.push([mix(a[0], b[0], 0.25), mix(a[1], b[1], 0.25)], [mix(a[0], b[0], 0.75), mix(a[1], b[1], 0.75)])
    }
    q.push(p.at(-1))
    p = q
  }
  return p
}
// Strokes of a line of text, cap height 1, starting at x=0: {lines:[[[x,y],...],...],w}
function letters(text, { wide = 1, gap = 0.22, lean = 0, fine = 2 } = {}) {
  const lines = []
  let x = 0
  for (const g of text) {
    if (ABC[g]) {
      const thin = "I'.:!".includes(g) ? 0.18 : g === '1' ? 0.6 : 'MW'.includes(g) ? 1.25 : 1,
        k = 0.62 * wide * thin
      for (const s of ABC[g].split(' ')) {
        const r = s[0] === '(',
          p = []
        for (let i = +r; i < s.length; i += 2)
          p.push([
            (parseInt(s[i], 16) / 8 - (thin < 0.3 ? 0.5 - 0.05 : 0)) * k * (thin < 0.3 ? 0 : 1) + x,
            parseInt(s[i + 1], 16) / 12,
          ])
        lines.push(r ? rounder(p, fine) : p)
      }
      x += k * (thin < 0.3 ? 0 : 1) + (gap * (wide + 1)) / 2
    } else x += 0.42 * wide
  }
  for (const l of lines) for (const p of l) p[0] += p[1] * lean
  return { lines, w: x - (gap * (wide + 1)) / 2 }
}
// Script: capital apart, the rest in one stroke, and the dots. x height .42, leaning
function script(text, { lean = 0.22, fine = 2 } = {}) {
  const lines = []
  let x = 0,
    run = []
  for (const g of text) {
    const s = PEN[g],
      p = []
    if (!s) {
      x += 0.4
      continue
    }
    for (let i = 0; i < s.length; i += 2) p.push([x + s[i] / 11.5, s[i + 1] / 11.5])
    x = p.at(-1)[0]
    if (g === g.toUpperCase()) {
      lines.push(rounder(p, fine))
      x = max(...p.map((q) => q[0])) + (g === 'P' ? -0.2 : -0.03)
    } else {
      run.push(...p.slice(run.length ? 1 : 0))
      if (g === 'i' || g === 'j')
        lines.push([
          [x - (g === 'i' ? 0.19 : 0.12), 0.63],
          [x - (g === 'i' ? 0.16 : 0.09), 0.69],
        ])
    }
  }
  if (run.length) lines.push(rounder(run, fine))
  for (const l of lines) for (const p of l) p[0] += p[1] * lean
  return { lines, w: x }
}
// Painted signs. Eight sheets of lettering on two layers, a channel each, stored as distance to the letter's edge.
// name: [text, channel, row from the top, height in rows, stroke, options]
const SIGNS = {
  diner: ['PERIJOVE DINER', 0, 0, 1, 0.13, { wide: 1.1 }],
  eat: ['GOOD COFFEE', 0, 1, 1, 0.1, { wide: 1.2 }],
  open: ['OPEN ALL NIGHT', 0, 2, 1, 0.1, {}],
  pie: ['PIE 25¢', 0, 3, 1, 0.15, {}],
  gas: ['METIS OIL', 0, 4, 1, 0.17, { wide: 1.2 }],
  service: ['SERVICE', 0, 5, 1, 0.16, { wide: 1.3 }],
  tires: ['TIRES  BATTERIES', 0, 6, 1, 0.11, {}],
  price: ['23 9', 0, 7, 1, 0.14, {}],
  school: ['JUNIPER HEIGHTS SCHOOL', 1, 0, 1, 0.12, { wide: 1.1 }],
  bus: ['SCHOOL BUS', 1, 1, 1, 0.15, { wide: 1.2 }],
  stop: ['STOP', 1, 2, 1, 0.16, {}],
  milk: ['CALLISTO DAIRY', 1, 3, 1, 0.13, { lean: 0.2 }],
  lanes: ['GANYMEDE LANES', 1, 4, 1, 0.13, { wide: 1.1 }],
  bowl: ['BOWL', 1, 5, 1, 0.2, { wide: 1.2 }],
  drive: ['GALILEAN DRIVE-IN', 1, 6, 1, 0.12, {}],
  tonight: ['TONIGHT  THE LONG WAY HOME', 1, 7, 1, 0.09, {}],
  town: ['JUNIPER HEIGHTS', 2, 0, 1, 0.15, { wide: 1.15 }],
  barber: ['BARBER', 2, 1, 1, 0.14, { wide: 1.2 }],
  drugs: ['DRUGS  SODA', 2, 2, 1, 0.13, {}],
  hardware: ['HARDWARE', 2, 3, 1, 0.13, { wide: 1.2 }],
  shoes: ['SHOES', 2, 4, 1, 0.15, { wide: 1.3 }],
  home: ['HOME', 2, 5, 1, 0.15, {}],
  prix2: ['GRAND PRIX', 2, 6, 1, 0.17, { wide: 1.3 }],
  rain: ['RAIN TONIGHT', 2, 7, 1, 0.15, { wide: 1.1 }],
  num1: ['1742', 3, 0, 1, 0.14, {}],
  num2: ['208', 3, 1, 1, 0.14, {}],
  num3: ['66', 3, 2, 1, 0.14, {}],
  num4: ['915', 3, 3, 1, 0.14, {}],
  plate: ['JUP 4 17', 3, 4, 1, 0.13, {}],
  ice: ['ICE', 3, 5, 1, 0.17, {}],
  air: ['AIR', 3, 6, 1, 0.16, {}],
  phone: ['PHONE', 3, 7, 1, 0.14, {}],
  start: ['START', 4, 0, 1, 0.19, { wide: 1.2 }],
  finish: ['FINISH', 4, 1, 1, 0.19, { wide: 1.2 }],
  prix: ['JUNIPER HEIGHTS GRAND PRIX', 4, 2, 1, 0.09, {}],
  tickets: ['TICKETS', 4, 3, 1, 0.13, { wide: 1.1 }],
  film: ['THE LONG WAY HOME', 4, 4, 1, 0.12, {}],
  stars: ['WITH SOUND AND COLOR', 4, 5, 1, 0.1, {}],
  feature: ['TONIGHT', 4, 6, 1, 0.13, { wide: 1.2 }],
  popcorn: ['POPCORN  ICE COLD SODA', 4, 7, 1, 0.1, {}],
  cuts: ['HAIRCUT 50¢', 5, 0, 1, 0.12, {}],
  oil: ['OIL  LUBE  WASH', 5, 1, 1, 0.12, {}],
  lane: ['16 LANES  SNACK BAR', 5, 2, 1, 0.14, {}],
  open24: ['OPEN TILL LATE', 5, 3, 1, 0.15, {}],
  fresh: ['FRESH EVERY DAY', 5, 4, 1, 0.11, { lean: 0.15 }],
  home2: ['HERONS  VISITORS', 5, 5, 1, 0.12, {}],
  field: ['HERON FIELD', 5, 6, 1, 0.14, { wide: 1.1 }],
  hall: ['TOWN HALL', 5, 7, 1, 0.18, { wide: 1.2 }],
  entrance: ['ENTRANCE', 6, 0, 1, 0.13, { wide: 1.1 }],
  exit: ['EXIT ONLY', 6, 1, 1, 0.13, {}],
  speed: ['SPEED LIMIT 25', 6, 2, 1, 0.18, {}],
  lucky: ['PAINT  TOOLS  SEED', 6, 3, 1, 0.11, {}],
  soda: ['SODA FOUNTAIN', 6, 4, 1, 0.12, { lean: 0.12 }],
  at740: ['7:40', 6, 5, 1, 0.17, { wide: 1.2 }],
  elm: ['ELM STREET', 6, 6, 1, 0.13, {}],
  main: ['MAIN STREET', 6, 7, 1, 0.13, {}],
  race: ['RACE DAY', 7, 0, 1, 0.18, { wide: 1.1, lean: 0.15 }],
  closed: ['ROAD CLOSED', 7, 1, 1, 0.18, {}],
  slow: ['SCHOOL ZONE', 7, 2, 1, 0.18, {}],
  welcome: ['WELCOME TO', 7, 3, 1, 0.11, { lean: 0.15 }],
  jupiter: ["JUPITER'S FIRST SUBURB", 7, 4, 1, 0.1, {}],
  sked: ['BY ORDER OF THE WATER OFFICE', 7, 5, 1, 0.09, {}],
  go: ['GO HERONS', 7, 6, 1, 0.18, { wide: 1.1 }],
  coal: ['LAUNDRY', 7, 7, 1, 0.13, { wide: 1.2 }],
}
const ROW = 64,
  PAD = 9 // pixels: height of a row, margin round the letters
for (const s of Object.values(SIGNS)) {
  const g = letters(s[0], s[5]),
    h = ROW * s[3] - 2 * PAD,
    k = min(h, (512 - 2 * PAD) / g.w)
  s.at = {
    u0: 0,
    u1: min(1, (g.w * k + 2 * PAD) / 512),
    v0: 1 - (s[2] * ROW + PAD + h + PAD) / 512,
    v1: 1 - (s[2] * ROW) / 512,
    w: g.w,
    sx: min(k, h),
    sy: h,
    g,
    full: g.w + (2 * PAD) / k,
    tall: 1 + (2 * PAD) / h,
  }
  s.k = k
}

// ---- Textures ----
// rgb: 128 leaves the paint as it is, more or less makes it lighter or darker. a: 1 painted, 0 shows rgb as it is (mortar, bare wood).
// relief: slope along u and v around 128, gloss around 128, and height. Leaves and room cards use a as cut-out.
const SIZE = 512
let made
export function* layers() {
  if (made) return made
  const N = SIZE,
    skin = new Uint8Array(N * N * 4 * ALL),
    relief = new Uint8Array(N * N * 4 * ALL).fill(128),
    rand = dice(1958)
  const grain = Float32Array.from({ length: 65536 }, () => rand() * 2 - 1)
  const noise = (x, y, f, g = f) => {
    x = (x * f) / N
    y = (y * g) / N
    const i = floor(x),
      j = floor(y)
    let a = x - i,
      b = y - j
    a = a * a * (3 - 2 * a)
    b = b * b * (3 - 2 * b)
    const p = (j % g) * 211,
      q = ((j + 1) % g) * 211,
      k = i % f,
      l = (i + 1) % f,
      t = grain[(p + k) & 65535] + (grain[(p + l) & 65535] - grain[(p + k) & 65535]) * a
    return t + (grain[(q + k) & 65535] + (grain[(q + l) & 65535] - grain[(q + k) & 65535]) * a - t) * b
  }
  const D = new Float32Array(N * N),
    R = new Float32Array(N * N),
    F = new Float32Array(N * N),
    h = new Float32Array(N * N),
    o = [128, 128, 128, 255]
  for (let y = 0, i = 0; y < N; y++) {
    if (y % 192 === 191) yield
    for (let x = 0; x < N; x++, i++) {
      D[i] = noise(x, y, 5) * 0.5 + noise(x, y, 13) * 0.3 + noise(x, y, 41) * 0.2
      R[i] = noise(x, y, 60, 3) * 0.6 + noise(x, y, 131, 6) * 0.4
      F[i] = noise(x, y, 170) * 0.6 + grain[(i * 7) & 65535] * 0.4
    }
  }
  yield
  const wrap = (v, n) => ((v % n) + n) % n,
    edge = (v, n) => {
      v = wrap(v, n)
      return min(v, n - v)
    }
  // height in millimetres, colour into o, gloss returned (0..1, .5 leaves the paint's own)
  function* layer(k, height, color, deep = 1) {
    const mm = (METRES[k] * 1000) / N,
      at = k * N * N * 4
    if (height) {
      for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i++) h[i] = height(x, y, i)
      yield
    }
    for (let y = 0, i = 0; y < N; y++) {
      if (y === N / 2) yield
      for (let x = 0; x < N; x++, i++) {
        o[3] = 1
        const g = color(x, y, i) ?? 0.5,
          q = at + i * 4
        skin[q] = clamp(o[0]) * 255
        skin[q + 1] = clamp(o[1]) * 255
        skin[q + 2] = clamp(o[2]) * 255
        skin[q + 3] = clamp(o[3]) * 255
        if (height) {
          const dx = ((h[y * N + ((x + 1) % N)] - h[y * N + ((x + N - 1) % N)]) / (2 * mm)) * deep,
            dy = ((h[((y + 1) % N) * N + x] - h[((y + N - 1) % N) * N + x]) / (2 * mm)) * deep
          relief[q] = clamp(0.5 - dx * 0.5) * 255
          relief[q + 1] = clamp(0.5 - dy * 0.5) * 255
        }
        relief[q + 2] = clamp(g) * 255
      }
    }
  }
  const grey = (v, w = v, b = v) => {
      o[0] = v
      o[1] = w
      o[2] = b
    },
    stain = (r, g, b, t) => {
      t = clamp(t)
      o[0] += (r - o[0]) * t
      o[1] += (g - o[1]) * t
      o[2] += (b - o[2]) * t
    },
    bare = (t) => {
      o[3] = min(o[3], 1 - clamp(t))
    }
  // Old paint: chalky patches, faint runs, brush marks
  const old = (i) => 0.5 + D[i] * 0.045 + R[i] * 0.018 + F[i] * 0.012
  yield* layer(
    PLAIN,
    (x, y, i) => F[i] * 0.1 + D[i] * 0.3,
    (x, y, i) => {
      grey(old(i))
      const c = smooth(0.5, 0.6, D[i] * 0.55 + noise(x, y, 23) * 0.35 + F[i] * 0.12)
      if (c) {
        bare(c * 0.3)
        stain(0.42, 0.38, 0.33, c * 0.7)
      }
      return 0.5 + D[i] * 0.3
    }
  )
  yield
  // Weatherboards 160 mm to the weather, 11 mm thick at the lower edge. Paint goes first along that edge.
  yield* layer(
    BOARD,
    (x, y, i) => {
      const v = y % 32,
        b = y >> 5,
        s = edge(x - (grain[b * 91 + 5] * 0.5 + 0.5) * N, N)
      return (
        11 * (1 - v / 32) - (v > 30.6 ? 6 : 0) - (s < 1.2 ? 3 : 0) + F[i] * 0.22 + noise(x, y, 9, 128) * 0.25
      )
    },
    (x, y, i) => {
      const v = y % 32,
        b = y >> 5,
        s = edge(x - (grain[b * 91 + 5] * 0.5 + 0.5) * N, N),
        t = old(i) + grain[b * 53 + 9] * 0.018
      grey(t)
      const under = smooth(26.5, 31.5, v)
      o[0] *= 1 - 0.46 * under
      o[1] *= 1 - 0.44 * under
      o[2] *= 1 - 0.4 * under
      const c = smooth(
        0.42,
        0.56,
        D[i] * 0.5 + noise(x, y, 37, 61) * 0.24 + F[i] * 0.14 + smooth(4, 0, v) * 0.3 + smooth(5, 0, s) * 0.18
      )
      if (c) {
        bare(c)
        stain(0.43 + F[i] * 0.05, 0.39 + F[i] * 0.05, 0.34 + F[i] * 0.05, c)
      }
      if (s < 1.1) {
        grey(0.25)
        bare(0.5)
      }
      return 0.5 + D[i] * 0.25 - c * 0.4
    },
    1.5
  )
  yield
  yield* layer(
    BRICK,
    (x, y, i) => {
      const r = y >> 4,
        v = (y & 15) / 16 + 0.03,
        u = wrap((x * 8) / N + (r & 1) * 0.5, 8),
        a = min(edge(u, 1) * 225, min(v, 1 - v) * 56)
      return smooth(2.5, 6.5, a) * 5 + F[i] * 0.6
    },
    (x, y, i) => {
      const r = y >> 4,
        v = (y & 15) / 16 + 0.03,
        u = wrap((x * 8) / N + (r & 1) * 0.5, 8),
        id = grain[(floor(u) + r * 8) * 17 + 3],
        hue = grain[(floor(u) + r * 8) * 29 + 11],
        a = min(edge(u, 1) * 225, min(v, 1 - v) * 56),
        m = 1 - smooth(3, 5.5, a + F[i] * 0.5)
      const t = 0.5 + id * 0.085 + F[i] * 0.05 + D[i] * 0.06
      grey(t * (1 + hue * 0.06), t, t * (1 - hue * 0.05))
      if (id < -0.72) stain(0.26, 0.25, 0.27, 0.5)
      if (m) {
        const w = 0.6 + F[i] * 0.05 + D[i] * 0.07
        stain(w, w * 0.95, w * 0.87, m)
        bare(m)
      }
      const s = smooth(0.35, 0.7, D[i] + R[i] * 0.3)
      if (s && !m) stain(0.66, 0.63, 0.6, s * 0.3)
      return 0.45
    }
  )
  yield
  // Asphalt shingles, tabs 320 mm wide, each a little different
  yield* layer(
    SHINGLE,
    (x, y, i) => {
      const r = y >> 5,
        v = y % 32,
        s = edge(x + (r & 1) * 32 + grain[r * 7] * 5, 64)
      return 5 * (1 - v / 32) - (s < 1.4 && v < 26 ? 4 : 0) + F[i] * 1.1
    },
    (x, y, i) => {
      const r = y >> 5,
        v = y % 32,
        X = wrap(x + (r & 1) * 32 + grain[r * 7] * 5, N),
        s = edge(X, 64),
        id = grain[((X >> 6) + r * 8) * 13 + 70]
      const t = 0.5 + id * 0.07 + F[i] * 0.085 + D[i] * 0.07
      grey(t * 1.01, t, t * 0.98)
      const under = smooth(27, 31, v)
      if (under) stain(0.17, 0.17, 0.18, under * 0.75)
      if (s < 1.6 && v < 26) stain(0.18, 0.18, 0.18, 0.75)
      stain(0.36, 0.37, 0.33, smooth(0.12, 0.7, R[i]) * 0.3)
      const l = smooth(0.4, 0.6, D[i] + F[i] * 0.1)
      if (l) stain(0.42, 0.44, 0.34, l * 0.45)
      return 0.4 + F[i] * 0.2
    },
    1.6
  )
  yield
  yield* layer(
    GRAVEL,
    (x, y, i) => F[i] * 3 + noise(x, y, 90) * 3,
    (x, y, i) => {
      const t = 0.5 + F[i] * 0.12 + D[i] * 0.12
      grey(t)
      const s = min(edge(x, 256), edge(y + 60, 512))
      if (s < 2.5) stain(0.2, 0.2, 0.2, 0.6)
      const p = smooth(0.2, 0.45, noise(x, y, 4) + F[i] * 0.08)
      stain(0.3, 0.3, 0.31, p * 0.35)
      return 0.4 + p * 0.25
    }
  )
  yield
  yield* layer(
    STUCCO,
    (x, y, i) => F[i] * 1.6 + noise(x, y, 64) * 1.2,
    (x, y, i) => {
      const t = 0.5 + D[i] * 0.06 + F[i] * 0.035
      grey(t)
      stain(0.35, 0.33, 0.3, smooth(0.1, 0.75, R[i]) * 0.28)
      const c = abs(noise(x, y, 7) + noise(x, y, 31) * 0.25)
      if (c < 0.012) stain(0.25, 0.24, 0.23, 0.5)
      return 0.45
    }
  )
  yield
  yield* layer(
    PLANK,
    (x, y, i) => {
      const e = edge(x, 64),
        g = noise(x, y, 128, 5)
      return min(e, 2.5) * 1.6 + g * 0.5 + F[i] * 0.15
    },
    (x, y, i) => {
      const p = x >> 6,
        e = edge(x, 64),
        g = noise(x, y, 170, 4) * 0.6 + noise(x + p * 37, y, 90, 9) * 0.4,
        t = 0.5 + g * 0.045 + grain[p * 31 + 400] * 0.03 + D[i] * 0.04
      grey(t)
      if (e < 2) stain(0.12, 0.11, 0.1, 0.7 * (1 - e / 3))
      const c = smooth(0.4, 0.54, D[i] * 0.45 + noise(x, y, 29, 11) * 0.25 + g * 0.25 + F[i] * 0.1)
      if (c) {
        bare(c)
        const w = 0.42 + g * 0.08
        stain(w, w * 0.92, w * 0.8, c)
      }
      return 0.5 + D[i] * 0.2 - c * 0.4
    }
  )
  yield
  yield* layer(
    RIB,
    (x, y, i) => {
      const v = (y % 32) / 32
      return 7 * sqrt(max(0, 1 - (v * 2 - 1) ** 2))
    },
    (x, y, i) => {
      const v = (y % 32) / 32,
        d = min(v, 1 - v)
      grey(0.5 + R[i] * 0.02)
      stain(0.12, 0.12, 0.12, smooth(0.09, 0, d) * 0.8)
      return 0.5 + D[i] * 0.25
    },
    0.8
  )
  yield
  // Pavement and drive: slabs 0.8 m by 0.8 m with grass-dark joints and hairline cracks
  yield* layer(
    STONE,
    (x, y, i) => min(edge(x, 128), edge(y, 128), 3) * 1.6 + F[i] * 0.7,
    (x, y, i) => {
      const d = min(edge(x, 128), edge(y, 128)),
        id = grain[(x >> 7) + (y >> 7) * 4 + 600],
        t = 0.5 + id * 0.035 + D[i] * 0.07 + F[i] * 0.05
      grey(t, t, t * 0.99)
      stain(0.27, 0.26, 0.21, smooth(2.4, 0.8, d) * 0.7)
      const c = abs(noise(x, y, 5) + noise(x, y, 33) * 0.22)
      if (c < 0.006 && D[i] > -0.05) stain(0.27, 0.26, 0.24, 0.4)
      stain(0.38, 0.36, 0.33, smooth(0.2, 0.6, D[i]) * 0.35)
      return 0.45
    }
  )
  yield
  yield* layer(
    TILE,
    (x, y, i) => min(edge(x, 128), 2) * 0.9 + min(edge(y, 256), 2) * 0.9 + D[i] * 0.25,
    (x, y, i) => {
      const d = min(edge(x, 128), edge(y, 256))
      grey(0.5 + D[i] * 0.02)
      stain(0.14, 0.13, 0.12, smooth(2.2, 0.8, d) * 0.75)
      const c = smooth(0.42, 0.5, D[i] + smooth(9, 0, d) * 0.12 + F[i] * 0.05)
      if (c) {
        stain(0.44, 0.41, 0.36, c * 0.3)
        bare(c * 0.25)
      }
      stain(0.4, 0.36, 0.3, smooth(0.35, 0.8, R[i]) * 0.2)
      return 0.55 - c * 0.3
    }
  )
  yield
  yield* layer(
    HEDGE,
    (x, y, i) => noise(x, y, 40) * 14 + noise(x, y, 19) * 16 + F[i] * 3,
    (x, y, i) => {
      const a = noise(x, y, 40),
        b = noise(x, y, 97),
        t = 0.44 + a * 0.16 + b * 0.13 + F[i] * 0.05
      grey(t * 1.02, t, t * 0.9)
      return 0.45
    },
    0.55
  )
  yield
  // Rubble: field stones of every size in a bed of mortar, each with its own colour and a rounded face
  {
    const cx = 9,
      cy = 13,
      at = (i, j, k) =>
        grain[(((i + cx) % cx) * 131 + ((j + cy) % cy) * 977 + k * 53 + 7) & 65535] * 0.5 + 0.5,
      E = new Float32Array(N * N),
      I = new Uint8Array(N * N)
    for (let y = 0, i = 0; y < N; y++) {
      if (y % 96 === 95) yield
      for (let x = 0; x < N; x++, i++) {
        const u = (x / N) * cx + D[i] * 0.1,
          v = (y / N) * cy + D[N * N - 1 - i] * 0.12,
          a = floor(u),
          b = floor(v)
        let f = 9,
          g = 9,
          id = 0
        for (let q = -1; q < 2; q++)
          for (let p = -1; p < 2; p++) {
            const X = a + p,
              Y = b + q,
              s = 0.72 + at(X, Y, 2) * 0.5,
              l =
                max(abs(X + 0.18 + at(X, Y, 0) * 0.64 - u), abs(Y + 0.2 + at(X, Y, 1) * 0.6 - v) * 0.92) *
                  0.55 +
                hypot(X + 0.18 + at(X, Y, 0) * 0.64 - u, Y + 0.2 + at(X, Y, 1) * 0.6 - v) * 0.45,
              d = l * s
            if (d < f) {
              g = f
              f = d
              id = ((X + cx) % cx) * 16 + ((Y + cy) % cy)
            } else if (d < g) g = d
          }
        E[i] = g - f
        I[i] = id
      }
    }
    yield* layer(
      RUBBLE,
      (x, y, i) =>
        smooth(0.02, 0.2, E[i]) * 16 + smooth(0.1, 0.5, E[i]) * 7 + F[i] * 1.6 + noise(x, y, 31) * 3,
      (x, y, i) => {
        const c = grain[I[i] * 37 + 11],
          w = grain[I[i] * 61 + 5],
          m = 1 - smooth(0.035, 0.085, E[i] + F[i] * 0.012),
          t = 0.5 + c * 0.11 + F[i] * 0.05 + D[i] * 0.05 + noise(x, y, 31) * 0.04
        grey(t * (1 + w * 0.1), t, t * (1 - w * 0.12))
        if (m) {
          stain(0.4, 0.375, 0.33, m * 0.9)
          bare(m * 0.8)
        }
        const s = smooth(0.35, 0.75, noise(x, y, 17) * 0.6 + D[i])
        if (s && !m) stain(0.44, 0.45, 0.33, s * 0.35)
        return 0.42
      },
      0.8
    )
  }
  yield
  // Straw: short stalks, most of them level, dark gaps between
  yield* layer(
    STRAW,
    (x, y, i) => noise(x + noise(x, y, 9) * 30 + N, y, 14, 150) * 9 + noise(x, y + N, 40, 97) * 5 + F[i] * 2,
    (x, y, i) => {
      const a = noise(x + noise(x, y, 9) * 30 + N, y, 14, 150),
        b = noise(x, y, 31, 190),
        t = 0.47 + a * 0.17 + b * 0.1 + D[i] * 0.08
      grey(t * 1.03, t, t * 0.9)
      stain(0.2, 0.15, 0.08, smooth(-0.28, -0.6, a + b * 0.4) * 0.8)
      return 0.4
    },
    0.7
  )
  yield
  // ---- Leaves: three clusters and a spray of needles, 2 x 2 on the layer ----
  const put = (k, x, y, r, g, b, a) => {
    const q = (k * N * N + y * N + x) * 4
    skin[q] = r
    skin[q + 1] = g
    skin[q + 2] = b
    skin[q + 3] = a
  }
  for (let i = 0, q = LEAF * N * N * 4; i < N * N; i++, q += 4) {
    skin[q] = skin[q + 1] = 104
    skin[q + 2] = 92
    skin[q + 3] = 0
  }
  const H = N / 2
  for (let c = 0; c < 4; c++) {
    const X = (c % 2) * H,
      Y = (c >> 1) * H,
      n = c === 3 ? 230 : 460
    for (let l = 0; l < n; l++) {
      const f = l / n,
        a = rand() * TAU,
        d = sqrt(rand()) * (H * 0.4) * (0.55 + 0.45 * (1 - f) + 0.12 * sin(a * 3 + c)),
        cx = X + H / 2 + cos(a) * d,
        cy = Y + H / 2 + sin(a) * d * 0.92
      const turn = c === 3 ? a + (rand() - 0.5) * 0.8 : rand() * TAU,
        len = c === 3 ? 22 + rand() * 12 : 6.5 + rand() * 4,
        wide = c === 3 ? 1.9 : len * (0.42 + rand() * 0.16),
        tone = 0.27 + f * 0.24 + rand() * 0.13,
        warm = rand() * 0.05
      const ca = cos(turn),
        sa = sin(turn)
      for (let y = max(Y + 1, floor(cy - len)); y < min(Y + H - 1, cy + len); y++)
        for (let x = max(X + 1, floor(cx - len)); x < min(X + H - 1, cx + len); x++) {
          const u = ((x - cx) * ca + (y - cy) * sa) / len,
            v = (-(x - cx) * sa + (y - cy) * ca) / wide
          if (abs(u) > 1 || abs(v) > 1) continue
          const w = c === 3 ? 1 : (1 - u * u) * (1 + 0.35 * u)
          if (abs(v) > w) continue
          const t = (tone + (v > 0 ? 0.05 : -0.04) - (abs(v) < 0.12 ? -0.05 : 0) + u * 0.04) * 255
          put(LEAF, x, y, t * (1 + warm), t, t * (0.86 - warm), 255)
        }
    }
  }
  yield
  // ---- Rooms: eight pieces of life at the back of a room, 2 x 4 on the layer, 4.4 m by 2.2 m each ----
  // a: 0 nothing there, half: painted, full: shines by itself
  const px = N / 2 / 4.4
  let sheet = CARD
  const shape = (card, x, y, w, hh, c, a = 0.6, r = 0.03) => {
    // a rounded box, metres from the middle of the floor
    const X = (card % 2) * H,
      Y = ((card >> 1) * N) / 4,
      k = hex(c)
    x = X + H / 2 + x * px
    y = Y + y * px
    w *= px / 2
    hh *= px
    r *= px
    for (let j = max(Y, floor(y - 1)); j < min(Y + N / 4, y + hh + 1); j++)
      for (let i = max(X, floor(x - w - 1)); i < min(X + H, x + w + 1); i++) {
        const dx = max(0, abs(i + 0.5 - x) - w + r),
          dy = max(0, abs(j + 0.5 - y - hh / 2) - hh / 2 + r)
        if (hypot(dx, dy) > r + 0.3) continue
        const t = a > 0.9 ? 1 : 0.86 + (0.22 * (j - y)) / hh + F[(j * N + i) % (N * N)] * 0.04
        put(sheet, i, j, min(255, k[0] * t), min(255, k[1] * t), min(255, k[2] * t), a * 255)
      }
  }
  const floorLamp = (c, x, col = 0xffe2a8) => {
      shape(c, x, 0.0, 0.04, 1.35, 0x4a3a28)
      shape(c, x, 0, 0.3, 0.04, 0x4a3a28)
      shape(c, x, 1.3, 0.46, 0.34, col, 1, 0.08)
    },
    frame = (c, x, y, w, hh, col) => {
      shape(c, x, y, w, hh, 0x5a4128)
      shape(c, x, y + 0.04, w - 0.1, hh - 0.08, col)
      shape(c, x + 0.05, y + 0.08, w * 0.4, hh * 0.3, 0x7d8a74)
    }
  // 0 sofa, picture, floor lamp
  shape(0, -0.5, 0.12, 2.1, 0.42, 0x6d7f74, 0.6, 0.1)
  shape(0, -0.5, 0.4, 2.0, 0.48, 0x7d8f82, 0.6, 0.12)
  shape(0, -1.5, 0.2, 0.3, 0.5, 0x66776c, 0.6, 0.1)
  shape(0, 0.5, 0.2, 0.3, 0.5, 0x66776c, 0.6, 0.1)
  frame(0, -0.5, 1.25, 1.0, 0.62, 0xb3a27c)
  floorLamp(0, 1.2)
  // 1 kitchen: cupboards, refrigerator, clock
  shape(1, -0.4, 0, 2.6, 0.86, 0xd8d2be)
  for (let i = 0; i < 4; i++) shape(1, -1.35 + i * 0.63, 0.12, 0.55, 0.62, 0xe6e1d0)
  shape(1, -0.4, 0.86, 2.7, 0.06, 0x9c4a3a)
  shape(1, -0.6, 1.45, 2.2, 0.62, 0xdcd6c2)
  for (let i = 0; i < 3; i++) shape(1, -1.3 + i * 0.7, 1.5, 0.62, 0.52, 0xeae5d6)
  shape(1, 1.45, 0, 0.78, 1.66, 0xe8ebe6, 0.6, 0.12)
  shape(1, 1.2, 0.9, 0.04, 0.3, 0x9a9a98)
  shape(1, -0.4, 0.92, 0.4, 0.24, 0xb8bab8, 0.6, 0.05)
  // 2 dining: table, chairs, hanging lamp
  shape(2, 0, 0.68, 1.7, 0.07, 0x6e4a2c)
  shape(2, -0.6, 0, 0.08, 0.7, 0x5c3d24)
  shape(2, 0.6, 0, 0.08, 0.7, 0x5c3d24)
  for (const x of [-1.15, 1.15]) {
    shape(2, x, 0, 0.06, 0.95, 0x51361f)
    shape(2, x * 0.86, 0.42, 0.4, 0.06, 0x9a4a38)
  }
  shape(2, 0, 1.45, 0.02, 0.75, 0x2c2620)
  shape(2, 0, 1.3, 0.62, 0.24, 0xffd48a, 1, 0.1)
  shape(2, 1.6, 0, 0.7, 1.7, 0x6a4a30)
  // 3 television, armchair
  shape(3, -1, 0, 1.0, 0.45, 0x5e4128)
  shape(3, -1, 0.45, 0.9, 0.7, 0x4c3522, 0.6, 0.06)
  shape(3, -1.05, 0.53, 0.66, 0.52, 0x9fc4e8, 1, 0.1)
  shape(3, 0.7, 0.1, 1.0, 0.45, 0x8c5a3c, 0.6, 0.1)
  shape(3, 0.7, 0.4, 0.86, 0.62, 0x9b6846, 0.6, 0.14)
  frame(3, 0.6, 1.35, 0.7, 0.5, 0x8d9ca0)
  // 4 bookshelf and lamp
  shape(4, -0.7, 0, 1.9, 2.0, 0x5d422a)
  for (let r = 0; r < 4; r++) {
    shape(4, -0.7, 0.12 + r * 0.47, 1.76, 0.38, 0x2f2217)
    for (let i = 0; i < 14; i++)
      shape(
        4,
        -1.5 + i * 0.122,
        0.12 + r * 0.47,
        0.1,
        0.22 + rand() * 0.13,
        [0x8a3f32, 0x3f5866, 0xa08a58, 0x56603f, 0xc2b594, 0x6b4a3a][floor(rand() * 6)]
      )
  }
  floorLamp(4, 1.15, 0xffd9a0)
  // 5 bedroom: headboard, two lamps
  shape(5, 0, 0.35, 1.7, 0.75, 0x6a4c34, 0.6, 0.1)
  shape(5, 0, 0.4, 1.55, 0.32, 0xe2dccb, 0.6, 0.1)
  shape(5, 0, 0.1, 1.7, 0.36, 0x8fa0a4, 0.6, 0.05)
  for (const x of [-1.25, 1.25]) {
    shape(5, x, 0, 0.44, 0.55, 0x5e4430)
    shape(5, x, 0.55, 0.08, 0.2, 0xb9a98a)
    shape(5, x, 0.74, 0.32, 0.24, 0xffdca4, 1, 0.06)
  }
  frame(5, 0, 1.35, 0.8, 0.45, 0xa99a80)
  // 6 hall: stairs, coat, mirror
  for (let i = 0; i < 9; i++) shape(6, -1.9 + i * 0.28, 0, 0.3, 0.2 + i * 0.22, 0x7b5a3c)
  for (let i = 0; i < 9; i++) shape(6, -1.9 + i * 0.28, 0.2 + i * 0.22, 0.04, 0.8, 0xe4decf)
  shape(6, 1.2, 0.9, 0.5, 0.9, 0x5a4128, 0.6, 0.2)
  shape(6, 1.2, 0.95, 0.4, 0.8, 0xa9b2b0, 0.6, 0.2)
  shape(6, 1.9, 0.9, 0.34, 0.85, 0x4a4f58, 0.6, 0.1)
  // 7 behind a counter: shelves, urns, pies, a serving hatch
  shape(7, 0, 0.0, 4.4, 1.05, 0xb8bcba)
  shape(7, -1.2, 1.05, 1.5, 0.9, 0xf2e2b4, 1, 0.03)
  shape(7, -1.2, 1.05, 1.6, 0.06, 0x8c908e)
  for (let i = 0; i < 2; i++) shape(7, 0.25 + i * 0.5, 1.05, 0.34, 0.62, 0xcfd3d1, 0.6, 0.1)
  for (let r = 0; r < 2; r++) {
    shape(7, 1.55, 1.15 + r * 0.45, 1.1, 0.05, 0x9da19f)
    for (let i = 0; i < 5; i++)
      shape(
        7,
        1.12 + i * 0.21,
        1.2 + r * 0.45,
        0.15,
        0.22,
        [0xc8a050, 0x9a4030, 0xe8e2d0, 0x4c6a5a][(i + r) % 4]
      )
  }
  yield
  // Shops, rooms 128 and up
  sheet = CARD2
  // 0 barber: mirrors under strip lights, a shelf of bottles, two chairs
  for (const x of [-1.1, 1.1]) {
    shape(0, x, 0.95, 1.5, 1.0, 0x4a3a2c)
    shape(0, x, 1.0, 1.4, 0.9, 0x9fb0b0)
    shape(0, x, 1.98, 1.4, 0.07, 0xfff0d0, 1)
    shape(0, x, 0.86, 1.7, 0.07, 0xd9d3c4)
    for (let i = 0; i < 7; i++)
      shape(
        0,
        x - 0.6 + i * 0.2,
        0.93,
        0.07,
        0.16 + rand() * 0.1,
        [0x7d3b2e, 0x3f6d66, 0xd8c080, 0x46607a][i % 4]
      )
    shape(0, x, 0.45, 0.58, 0.13, 0x5a2420, 0.6, 0.04)
    shape(0, x - 0.02, 0.58, 0.42, 0.5, 0x66302a, 0.6, 0.06)
    for (const q of [-0.29, 0.29]) shape(0, x + q, 0.62, 0.07, 0.09, 0xb8bab8, 0.6, 0.02)
    shape(0, x, 0.05, 0.12, 0.4, 0xb8bab8)
    shape(0, x, 0, 0.5, 0.07, 0xb8bab8)
    shape(0, x, 1.12, 0.24, 0.12, 0xd8d2c2, 0.6, 0.04)
  }
  // 1 hardware: a board hung with tools, drawers, tins
  shape(1, 0, 0.95, 4.4, 1.2, 0xb99b68)
  shape(1, 0, 0, 4.4, 0.92, 0x5c4630)
  for (let r = 0; r < 3; r++)
    for (let i = 0; i < 11; i++) {
      shape(1, -2 + i * 0.4, 0.06 + r * 0.28, 0.34, 0.23, 0x8d6f49)
      shape(1, -2 + i * 0.4, 0.15 + r * 0.28, 0.07, 0.04, 0xd2c49a)
    }
  for (let i = 0; i < 13; i++) {
    const x = -1.95 + i * 0.325,
      c = [0x4a4c4c, 0x7a3a2c, 0x3f5a66, 0x8c8e8c][i % 4]
    if (i % 3 === 0) {
      shape(1, x, 1.2, 0.05, 0.7, 0x7a5a38)
      shape(1, x, 1.75, 0.28, 0.14, c)
    } else if (i % 3 === 1) {
      shape(1, x, 1.3, 0.04, 0.6, 0x7a5a38)
      shape(1, x, 1.12, 0.2, 0.3, c, 0.6, 0.06)
    } else {
      shape(1, x, 1.5, 0.24, 0.24, c, 0.6, 0.12)
      shape(1, x, 1.55, 0.14, 0.14, 0xb99b68, 0.6, 0.07)
    }
  }
  // 2 shoes: boxes to the ceiling, pairs on a stepped stand
  shape(2, 0, 0, 4.4, 2.15, 0x6d5a44)
  for (let r = 0; r < 9; r++)
    for (let i = 0; i < 11; i++)
      shape(
        2,
        -2 + i * 0.4,
        0.72 + r * 0.155,
        0.36,
        0.13,
        [0xd8cdb0, 0xb8a888, 0x7f8f8c, 0xa0563f, 0xcabf9f][floor(rand() * 5)],
        0.6,
        0.01
      )
  for (let r = 0; r < 2; r++) {
    shape(2, 0, r * 0.3, 3.6 - r * 0.8, 0.28, 0xe2d9c4)
    for (let i = 0; i < 7 - r * 2; i++) {
      const x = (i - (6 - r * 2) / 2) * 0.46
      shape(2, x, 0.28 + r * 0.3, 0.26, 0.07, [0x3a2418, 0x141210, 0x8a2f26][i % 3], 0.6, 0.03)
      shape(2, x - 0.07, 0.3 + r * 0.3, 0.12, 0.12, [0x3a2418, 0x141210, 0x8a2f26][i % 3], 0.6, 0.03)
    }
  }
  // 3 garage: a car on the hoist, tools, a tyre rack, tube lights
  shape(3, 0, 1.98, 3.6, 0.06, 0xf4f6ea, 1)
  shape(3, 0.1, 0, 0.16, 1.05, 0x8a8c8a)
  shape(3, 0.1, 1.02, 2.4, 0.1, 0x6a6c6a)
  shape(3, 0.1, 1.14, 3.0, 0.34, 0x7f9aa0, 0.6, 0.12)
  shape(3, 0.05, 1.42, 1.6, 0.34, 0xc8d0cc, 0.6, 0.14)
  shape(3, 0.05, 1.47, 1.3, 0.22, 0x2a3030, 0.6, 0.08)
  for (const x of [-0.85, 1.05]) shape(3, x, 0.98, 0.5, 0.5, 0x1c1b1a, 0.6, 0.25)
  shape(3, -1.9, 0, 0.6, 1.0, 0x9c3b2c)
  for (let i = 0; i < 4; i++) shape(3, -1.9, 0.08 + i * 0.23, 0.5, 0.17, 0xb04a38)
  for (let i = 0; i < 4; i++) shape(3, 1.95, 0.02 + i * 0.24, 0.5, 0.22, 0x24221f, 0.6, 0.08)
  // 4 lobby: counter with popcorn, posters in frames, a stair rope
  shape(4, 0, 0, 2.6, 0.95, 0x7c2f26)
  shape(4, 0, 0.9, 2.7, 0.08, 0xd8c089)
  shape(4, -0.7, 0.98, 0.8, 0.9, 0xffe6a8, 1, 0.04)
  shape(4, -0.7, 0.98, 0.86, 0.1, 0x9c3b2c)
  shape(4, -0.7, 1.72, 0.86, 0.16, 0x9c3b2c)
  shape(4, 0.5, 0.98, 1.1, 0.5, 0xf0dcae, 1, 0.03)
  for (const x of [-1.85, 1.85]) {
    shape(4, x, 0.7, 0.6, 1.1, 0xb89a58)
    shape(4, x, 0.76, 0.5, 0.98, x < 0 ? 0x35505a : 0x8a4a30)
    shape(4, x, 1.1, 0.22, 0.44, 0xe0c890, 0.6, 0.1)
  }
  // 5 office: desk, calendar, map of the town ring, filing cabinet
  shape(5, -0.4, 0, 1.9, 0.76, 0x7a5a3a)
  shape(5, -0.4, 0.74, 2.0, 0.06, 0x54402a)
  shape(5, -0.8, 0.8, 0.5, 0.34, 0x3a3c3a, 0.6, 0.05)
  shape(5, 0.1, 0.8, 0.3, 0.1, 0x141414)
  shape(5, 1.45, 0, 0.6, 1.32, 0x6f7f74)
  for (let i = 0; i < 4; i++) shape(5, 1.45, 0.05 + i * 0.32, 0.52, 0.26, 0x82938a)
  shape(5, -0.9, 1.2, 0.9, 0.7, 0xd8cfae)
  shape(5, -0.9, 1.28, 0.55, 0.54, 0x7f9a7a, 0.6, 0.27)
  shape(5, -0.9, 1.4, 0.3, 0.3, 0xd8cfae, 0.6, 0.15)
  shape(5, 0.35, 1.3, 0.36, 0.5, 0xe8e0cc)
  shape(5, 0.35, 1.55, 0.36, 0.25, 0x9c3b2c)
  shape(5, 0.9, 1.9, 0.6, 0.1, 0xffe8c0, 1)
  // 6 classroom: blackboard, desk, flag-less wall with the alphabet, lamp globes
  shape(6, 0, 0.85, 3.4, 1.05, 0x7a5a3a)
  shape(6, 0, 0.9, 3.26, 0.95, 0x2c4038)
  for (let i = 0; i < 5; i++) shape(6, -1.1 + i * 0.5, 1.45 + 0.1 * (i % 2), 0.36, 0.03, 0xc8ccc0)
  for (let i = 0; i < 4; i++) shape(6, -1.1 + i * 0.55, 1.2, 0.4, 0.03, 0xc8ccc0)
  for (let i = 0; i < 13; i++) shape(6, -1.9 + i * 0.32, 1.98, 0.2, 0.16, 0xe8dfc4)
  shape(6, 0.9, 0, 1.3, 0.76, 0x8a6844)
  for (let i = 0; i < 4; i++) {
    shape(6, -1.8 + i * 0.62, 0.42, 0.48, 0.06, 0xa07a4c)
    shape(6, -1.8 + i * 0.62, 0, 0.05, 0.42, 0x55605c)
  }
  // 7 lanes: the pins at the far end under a lit panel, ball rack
  shape(7, 0, 1.05, 4.4, 0.62, 0xe8c88c, 1)
  for (let i = 0; i < 4; i++) {
    shape(7, -1.65 + i * 1.1, 1.12, 0.9, 0.44, [0xc0503a, 0x3f7d76][i % 2], 1, 0.02)
    shape(7, -1.65 + i * 1.1, 0.45, 0.94, 0.6, 0x1c1a18)
    for (let j = 0; j < 5; j++) shape(7, -1.95 + i * 1.1 + j * 0.15, 0.5, 0.08, 0.34, 0xf2ead8, 1, 0.04)
  }
  shape(7, 0, 0, 4.4, 0.45, 0xc09258)
  for (let i = 0; i < 4; i++) shape(7, -1.1 + i * 1.1, 0, 0.08, 0.5, 0x5c4630)
  yield
  // ---- Lettering ----
  for (const s of Object.values(SIGNS)) {
    const { g, sx, sy } = s.at,
      w = (s[4] * sy) / 2,
      top = s[2] * ROW,
      seg = []
    for (const l of g.lines)
      for (let i = 0; i < l.length - 1; i++)
        seg.push([PAD + l[i][0] * sx, PAD + l[i][1] * sy, PAD + l[i + 1][0] * sx, PAD + l[i + 1][1] * sy])
    const W = min(N, ceil(g.w * sx + 2 * PAD)),
      near = new Float32Array(W * ROW * s[3]).fill(99)
    for (const [a, b, c, d] of seg) {
      const ux = c - a,
        uy = d - b,
        q = ux * ux + uy * uy || 1,
        m = w + 8
      for (let y = max(0, floor(min(b, d) - m)); y < min(ROW * s[3], max(b, d) + m); y++)
        for (let x = max(0, floor(min(a, c) - m)); x < min(W, max(a, c) + m); x++) {
          const t = clamp(((x + 0.5 - a) * ux + (y + 0.5 - b) * uy) / q),
            e = hypot(x + 0.5 - a - ux * t, y + 0.5 - b - uy * t)
          if (e < near[y * W + x]) near[y * W + x] = e
        }
    }
    for (let y = 0; y < ROW * s[3]; y++)
      for (let x = 0; x < W; x++)
        skin[((s[1] > 3 ? SIGN2 : SIGN) * N * N + (N - top - ROW * s[3] + y) * N + x) * 4 + (s[1] % 4)] =
          clamp(0.5 + (w - near[y * W + x]) / 12) * 255
    yield
  }
  return (made = { size: N, count: ALL, metres: METRES, skin, relief })
}

// ---- The street as polished things see it ----
// Painted once: ground, a line of houses and trees, the land that climbs on both sides, the bright windows between. By day and by night.
function* street() {
  const W = 512,
    H = 256,
    data = new Uint8Array(W * H * 8),
    rand = dice(77),
    roof = Float32Array.from({ length: 128 }, () => rand()),
    c = [0, 0, 0]
  const put = (r, g, b) => {
    c[0] = r
    c[1] = g
    c[2] = b
  }
  for (let n = 0; n < 2; n++) {
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const e = ((y + 0.5) / H - 0.5) * PI,
          a = ((x + 0.5) / W - 0.5) * TAU,
          dy = sin(e),
          dx = sin(a) * cos(e),
          up = atan(abs(dx) < 1e-4 ? 1e4 : dy / abs(dx)) // elevation across the valley
        const i = floor((a / TAU + 0.5) * 40),
          q = (a / TAU + 0.5) * 40 - i,
          ridge =
            0.045 +
            0.085 * roof[i] * (1 - 0.55 * abs(q - 0.5) * 2) +
            0.05 * (roof[(i * 7 + 3) & 127] > 0.55 ? 1 - abs(q - 0.5) * 1.4 : 0)
        if (e < 0) {
          // road underneath, kerb, lawn further out
          const far = (-1 / min(-0.02, dy)) * abs(dx),
            k = smooth(5.5, 6.2, far * 3)
          if (!n) put(mix(0.15, 0.12, k), mix(0.145, 0.16, k), mix(0.14, 0.07, k))
          else put(0.02, 0.021, 0.026)
          if (n) {
            const l = max(0, sin(a * 9)) ** 8 * smooth(-0.9, -0.15, e) * 0.1
            c[0] += l
            c[1] += l * 0.8
            c[2] += l * 0.5
          }
        } else if (e < ridge) {
          const wall = roof[(i * 3 + 1) & 127]
          if (n) put(0.012, 0.013, 0.018)
          else if (wall > 0.62) put(0.18 + 0.34 * wall, 0.17 + 0.31 * wall, 0.13 + 0.26 * wall)
          else put(0.035, 0.05, 0.025)
          if (e > ridge * 0.62) n ? put(0.01, 0.011, 0.016) : put(0.1, 0.085, 0.075)
          if (n && roof[(i * 5 + 2) & 127] > 0.35 && abs(q - 0.5) < 0.16 && e > 0.018 && e < 0.05)
            put(1, 0.66, 0.3)
        } else {
          const w = up < 0.25 ? 0 : up < 0.8 ? 1 : up < 1.32 ? 2 : 3,
            haze = smooth(0, 0.25, e) // land near the horizon, window, land overhead, window
          if (!n) {
            if (w === 1 || w === 3) {
              const bar = abs(((((a * 14) % 1) + 1) % 1) - 0.5) < 0.035 ? 0.6 : 1
              put(0.7 * bar, 0.88 * bar, 1.1 * bar)
            } else if (w === 2) put(0.27, 0.33, 0.33)
            else put(mix(1.12, 0.46, haze), mix(1.04, 0.55, haze), mix(0.9, 0.6, haze))
          } else {
            put(0.012, 0.017, 0.034)
            if (w === 2 || w === 0) {
              const s = roof[(floor(a * 40) * 7 + floor(e * 50) * 13) & 127]
              if (s > 0.8) put(0.42, 0.28, 0.13)
            } else {
              const s = roof[(x * 7 + y * 31) & 127] * roof[(x * 3 + y * 17) & 127]
              if (s > 0.93) put(0.5, 0.52, 0.6)
            }
          }
        }
        const q4 = (n * H * W + y * W + x) * 4
        for (let k = 0; k < 3; k++) data[q4 + k] = 255 * sqrt(clamp(c[k] / 1.25))
        data[q4 + 3] = 255
      }
    yield
  }
  return { w: W, h: H, data }
}
const atan = Math.atan

// ---- Material ----
// Replace this block to put the town somewhere: how a place on the flat map is drawn, what light it gets, what stands in its light.
export const FLAT = `
void townRoll(inout vec3 p,out mat3 turn){turn=mat3(1.);}                                  // flat place -> drawn place, and the turn that goes with it
void townLight(vec3 flat_,out vec3 key_,out vec3 sky_,out vec3 ground_,out float night_){key_=key;sky_=sky;ground_=ground;night_=night;}
float townSun(vec3 flat_){return 1.;}                                                      // 0 where something else stands in the sun
vec3 townBeams(vec3 flat_,vec3 n){return vec3(0.);}                                        // headlamps and the like
vec3 townAir(vec3 c,vec3 flat_,float far){return c;}                                       // haze, linear light
`
const VERT = `
attribute vec4 paint,kind,shine,own;attribute vec2 eave;
attribute vec3 tintA,tintB,tintC;attribute vec2 seed;                  // seed.y: 0 whole, 0..1 going, -1..0 coming, dot by dot. One number per copy is enough: then y is 0
uniform float metres[${METRES.length}];
flat varying vec4 vKind;flat varying float vSeed,vHour,vOwnHour,vFade;flat varying vec3 vInk;
varying vec3 vFlat,vN,vEye,vPaint,vOwn,vModel;varying vec4 vUv;varying float vOpen;
#include <common>
WORLD
void main(){
  vec4 w=modelMatrix*instanceMatrix*vec4(position,1.);mat3 q=mat3(modelMatrix)*mat3(instanceMatrix),turn;
  vFlat=w.xyz;vN=normalize(q*normal);vModel=position;
  vec3 p=w.xyz;townRoll(p,turn);
  vEye=(cameraPosition-p)*turn;                      // the way to the eye, seen from the flat map
  float t=kind.y*255.;vec3 c=pow(paint.rgb,vec3(2.2));
  vPaint=c*(t<.5?vec3(1.):t<1.5?tintA:t<2.5?tintB:tintC);
  vKind=floor(kind*255.+.5);vKind.z/=255.;vOpen=paint.a;vUv=vec4(uv,eave);if(kind.x*255.<${ROOM}.-.5)vUv.zw*=5.1;
  vInk=pow(shine.rgb,vec3(2.2));vHour=shine.a;vOwn=own.rgb*own.rgb*4.;vOwnHour=own.a;vSeed=seed.x;vFade=seed.y;
  vec4 mvPosition=viewMatrix*vec4(p,1.);
  gl_Position=projectionMatrix*mvPosition;
}`
const FRAG = `
uniform sampler2DArray skin,relief,street;
flat varying vec4 vKind;flat varying float vSeed,vHour,vOwnHour,vFade;flat varying vec3 vInk;
varying vec3 vFlat,vN,vEye,vPaint,vOwn,vModel;varying vec4 vUv;varying float vOpen;
#include <common>
WORLD
float hash(float n){return fract(sin(n*91.345)*47453.5453);}
// On from its hour in the dusk, a little earlier or later in each copy. Neon stutters first.
float lit(float hour,float night,float neon){
  if(hour<.002)return 0.;
  float t=night-hour*.94-(vSeed-.5)*.10;
  return t<0.?0.:neon>.5&&t<.035?step(.42,hash(floor(t*900.)+vSeed*40.)):1.;
}
vec3 around(vec3 r,float blur,float night){
  vec2 uv=vec2(atan(r.x,-r.z)*.1591549+.5,asin(clamp(r.y,-1.,1.))*.3183099+.5);
  vec3 a=textureLod(street,vec3(uv,0.),blur).rgb,b=textureLod(street,vec3(uv,1.),blur).rgb;
  return mix(a*a,b*b,smoothstep(.15,.85,night))*1.25;
}
void main(){
  if(vFade!=0.){float D=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));if(vFade>0.?D<vFade:D>=-vFade)discard;}   // two models share the dots between them
  int K=int(vKind.x+.5);
  vec3 N0=normalize(vN),V=normalize(vEye),N=N0,key_,sky_,ground_;float night_,far=length(vEye);
  townLight(vFlat,key_,sky_,ground_,night_);
  bool level=abs(N0.y)>.98;float scene_=sky_.g*.95+key_.g*.30+.03;              // how bright the street is that polished things show
  vec3 U=level?vec3(1.,0.,0.):normalize(vec3(N0.z,0.,-N0.x)),B=cross(N0,U);
  vec3 c=vPaint,glow=vec3(0.);float gloss=vKind.z,metal=0.,coat=0.,open=vOpen*vOpen,on=lit(vHour,night_,K==${TUBE}?1.:0.);
  float dirt=texture(skin,vec3(vModel.xz*.11+vModel.y*vec2(.07,.13)+vSeed*7.,0.)).r*2.;
  if(K<${ALL}){
    vec4 t=texture(skin,vec3(vUv.xy,vKind.x)),r=texture(relief,vec3(vUv.xy,vKind.x));
    if(K==${SIGN}){
      float s_=vKind.w,wall_=floor((s_+.5)/8.);s_=mod(s_,8.);if(s_>3.5){t=texture(skin,vec3(vUv.xy,${SIGN2}.));s_-=4.;}
      float d=s_<.5?t.r:s_<1.5?t.g:s_<2.5?t.b:t.a,w=max(fwidth(d)*.7,.01);
      c=mix(c,vInk,smoothstep(.5-w,.5+w,d));glow=c*on*1.5;gloss*=1.-.5*on;
      if(wall_>3.5){if(d<.5)discard;c=vInk*(.92+.16*dirt*.5);glow=vec3(0.);}                // only the letters, on whatever is behind
      else if(wall_>.5){                                     // painted on a brick wall long ago: the joints show, the paint has gone thin and in places it is gone
        vec2 b_=vec2(vModel.x+vModel.z,vModel.y)/(wall_<2.5?${METRES[BRICK].toFixed(2)}:${METRES[STUCCO].toFixed(2)});float k_=wall_<2.5?${BRICK}.:${STUCCO}.;vec4 m_=texture(skin,vec3(b_,k_)),q_=texture(relief,vec3(b_,k_));
        vec3 bare=wall_<1.5?vec3(.263,.078,.053):wall_<2.5?vec3(.451,.323,.216):vec3(.584,.521,.371);bare=mix(m_.rgb*m_.rgb,bare*m_.rgb*m_.rgb*4.,m_.a);
        float thin=texture(skin,vec3(vModel.zy*.07+vModel.x*.07+vSeed*3.,0.)).g+texture(skin,vec3(vModel.zy*.31+vModel.x*.31,0.)).r-1.,l_=dot(m_.rgb,vec3(.6667));
        c=mix(bare,mix(vec3(dot(c,vec3(.3,.55,.15))),c,.88)*l_*l_*.9,clamp(.80-thin*3.2-(1.-m_.a)*.16-max(0.,l_-1.)*.8,.10,.92));
        vec2 s=q_.xy*2.-1.;N=normalize(N0+U*s.x+B*s.y);gloss=.12;
      }
    }else if(K==${LEAF}){
      // a card seen on edge goes, or it would hang there like a blade
      float edge_=abs(dot(normalize(cross(dFdx(vEye),dFdy(vEye))),V));vec2 px_=fwidth(vUv.xy)*float(textureSize(skin,0).x);float hold=.42-.055*clamp(log2(max(max(px_.x,px_.y),1.)),0.,4.5);   // small copies of the picture grow thin: a lower bar keeps the crown full
      if(t.a<mix(1.1,hold,smoothstep(.06,.30,edge_)))discard;c*=t.rgb*t.rgb*3.6;
    }else{
      c=mix(t.rgb*t.rgb,c*t.rgb*t.rgb*4.,t.a);
      vec2 s=(r.xy*2.-1.)*1.15;N=normalize(N0+U*s.x+B*s.y);gloss*=r.z*2.;
      if(K==${RIB})metal=1.;
      glow=vInk*on;
    }
  }else if(K==${STEEL}){metal=1.;c*=.86+.14*dirt;gloss*=.9+.1*dirt;}
  else if(K==${ENAMEL}){coat=1.;c*=.9+.1*dirt;}
  if(K==${BRICK})c*=1.+(dirt-1.)*1.6;                                    // big walls: loads of brick from different days
  // Weather: rain streaks on walls, dust and splashed earth near the ground, everything a little bleached from above
  if((K<${SIGN}||K==${STRAW}||K==${RUBBLE})&&metal<.5){
    float run=texture(skin,vec3(dot(vModel.xz,vec2(U.x,U.z))*.23+vSeed,vModel.y*.05,0.)).g*2.;
    c*=mix(1.,.72+.28*smoothstep(.86,1.,run),level?0.:.55);
    float foot=smoothstep(.75,.0,vModel.y)*(level?0.:1.)*smoothstep(-.2,.2,vModel.y+.3);c=mix(c,vec3(.17,.135,.095),foot*.42*dirt*step(-.05,vModel.y));
    c=mix(c,vec3(dot(c,vec3(.34,.5,.16)))*1.1,.12);
  }
  if(wet>0.&&K<${ROOM}&&K!=${LEAF}){float up_=smoothstep(.3,.9,N0.y);c*=1.-wet*mix(.15,.35,up_);gloss=mix(gloss,max(gloss,mix(.30,.80,up_)),wet);}
  // Sun. Below an eave the edge of the shade is worked out, not baked: it creeps down the wall as the sun sinks
  float n=dot(N,sun),shade=1.;
  if(vUv.z>.01&&K<${ROOM}){
    vec2 h=normalize(N0.xz+1e-5);float drop=vUv.z*sun.y/max(dot(sun.xz,h),.03),w=.02+fwidth(vUv.w);
    shade=smoothstep(drop-w,drop+w,vUv.w);
  }
  if(shade>.0)shade*=townSun(vFlat+N0*.12);
  vec3 own_=vOwn*lit(vOwnHour,night_,0.)*1.6+townBeams(vFlat,N);
  vec3 light=key_*max(0.,n)*shade+mix(ground_,sky_,N.y*.5+.5)*open+key_*vec3(.080,.068,.046)*(.75-.25*N.y)*sqrt(vOpen)*(1.-vOpen)+own_;   // the last part: sun thrown back up under porches and eaves
  if(K==${LEAF}||K==${HEDGE}){                      // leaves let light through
    light=key_*(max(0.,n*.75+.25)*.8+pow(max(0.,-dot(V,sun)),4.)*.35)*shade*mix(.35,1.,open)+mix(ground_,sky_,N.y*.5+.5)*open*open*1.1+own_;
  }
  vec3 o=c*light;
  // Strong colours in full sun stay colours: only lamps, neon and chrome may bloom
  {float hi=max(o.r,max(o.g,o.b)),lo=min(o.r,min(o.g,o.b)),top=mix(1.3,.70,smoothstep(.22,.55,(hi-lo)/max(hi,.001))),a=top*.6;if(hi>a)o*=(a+(top-a)*(1.-exp(-(hi-a)/(top-a))))/hi;}
  vec3 R=reflect(-V,N);float face=max(0.,dot(N,V)),rim=pow(1.-face,5.),blur=max((1.-gloss)*7.,log2(max(length(fwidth(R))*90.,.5)));
  float glint=pow(max(0.,dot(R,sun)),mix(12.,420.,gloss*gloss))*shade*step(0.,n);
  if(K==${ROOM}){
    // Behind the pane is a room: floor, ceiling, walls, something at the back, a lamp. The eye looks in through the glass.
    vec3 d=vec3(-dot(V,U),-V.y,dot(V,N0));                  // right, up, into the room
    bool wide=vKind.w>.5&&vKind.w<3.5,bar_=vKind.w>.5&&vKind.w<1.5;float id=vKind.z*255.,h=hash(id*3.7+floor(vSeed*997.)),g=hash(h*57.+id),card=mod(id,8.);
    float W=wide?60.:2.3,H=vKind.w>2.5&&wide?4.5:2.5,D=wide?2.6:3.7+g*.8;vec3 p=vec3(vUv.xy,0.);
    vec3 t=vec3((sign(d.x)*W-p.x)/(abs(d.x)<1e-4?1e-4:d.x),(d.y>0.?H-p.y:-p.y)/(abs(d.y)<1e-4?1e-4:d.y),D/max(d.z,.02));
    float s=min(t.x,min(t.y,t.z));vec3 q=p+d*s,wall=h<.25?vec3(.62,.55,.40):h<.5?vec3(.46,.54,.46):h<.75?vec3(.60,.47,.36):vec3(.50,.55,.58);
    if(wide)wall=bar_?vec3(.62,.58,.48):vec3(.56,.55,.50);
    vec3 in_=s==t.y?(d.y>0.?vec3(.72,.70,.64):vec3(.22,.14,.09)):wall*(s==t.z?1.:.86);
    if(s!=t.y)in_*=.93+.07*step(.5,fract((s==t.z?q.x:q.z)*3.2));
    // What stands at the back
    float z=(D-.35)/max(d.z,.02);vec2 f=(p+d*z).xy;vec4 thing=vec4(0.);bool tv=!wide&&card>2.5&&card<3.5&&h>.3;
    if(wide)f.x=mod(f.x+2.2,4.4)-2.2;
    if(z<s+.6&&f.y>0.&&f.y<2.2&&abs(f.x)<2.19)thing=textureLod(skin,vec3((vec2(mod(card,2.),floor(card*.5))+vec2(f.x/4.4+.5,f.y/2.2))*vec2(.5,.25),id>127.5?${CARD2}.:${CARD}.),clamp(log2(far*.05),0.,4.));
    if(bar_&&thing.a<.9){                               // stools along the counter, lamps hanging over it
      vec2 a=(p+d*(1.25/max(d.z,.02))).xy;a.x=mod(a.x,.85)-.425;if(max(abs(a.x)-.19,abs(a.y-.74)-.05)<0.)thing=vec4(.80,.24,.18,.6);else if(abs(a.x)<.03&&a.y<.72&&a.y>0.)thing=vec4(.72,.74,.74,.6);
      a=(p+d*(1.55/max(d.z,.02))).xy;a.x=mod(a.x+.6,1.7)-.85;float c_=(2.02-a.y)*1.1;if(abs(a.x)<.05+c_*.9&&a.y>1.80&&a.y<2.02)thing=vec4(1.,.90,.66,1.);else if(abs(a.x)<.012&&a.y>=2.02)thing=vec4(.2,.2,.2,.6);
    }
    vec3 bulb=wide?vec3(q.x,2.2,1.2):tv?vec3(-1.,.9,D-.7):vec3(card<4.5?1.0:-.2,1.75,D-1.3);
    vec3 b=q-bulb;float near=1./(.55+dot(b,b)*.55);
    vec3 warm=tv?mix(vec3(.36,.52,1.),vec3(.6,.72,1.),hash(floor(night_*2100.))):vInk,room=in_*(near*1.35+.16);
    if(thing.a>.2)room=thing.a>.8?thing.rgb*thing.rgb*(tv?vec3(1.6,2.,2.6):vec3(3.2)):thing.rgb*thing.rgb*(near*1.2+.2);
    room*=warm;
    float dayIn=(wide?.10:.05)+.10*exp(-s*.5);vec3 dim=(thing.a>.2?thing.rgb*thing.rgb:in_)*dayIn*(sky_+ground_)*open;
    float up=wide?1.:step(hash(h*31.+id*1.7),.72),lamp_=up*max(lit(vHour,night_,0.),wide?.40:0.);       // shops keep their lights on by day
    vec3 inside=room*lamp_*1.25+dim;
    // Curtains, half drawn, or a blind part of the way down
    vec2 e=vUv.zw;float m=hash(h*13.+id*.31),shut=m<.16?.52:.15+.13*hash(m*91.),fold=0.,cover=0.;vec3 cloth=g<.33?vec3(.74,.69,.56):g<.66?vec3(.52,.57,.52):vec3(.66,.50,.38);
    if(!wide){
      float side=min(e.x,1.-e.x)+.02*sin(e.y*3.);cover=smoothstep(shut+.012,shut-.012,side);fold=.80+.20*sin(side*(90.+40.*h)*(.6+shut)+sin(e.y*4.+h*9.)*.7)-.12*e.y;
      if(m>.62){float blind=step(1.-(.18+.4*fract(m*37.)),e.y);if(blind>.5){cover=1.;fold=.9;cloth=vec3(.72,.66,.50);}}
      cloth*=fold;inside=mix(inside,cloth*(warm*lamp_*.62+(sky_*.30+key_*shade*max(0.,n)*.22)*open),cover);
    }
    float F=.05+.95*rim;vec3 mirror=around(R,.6,night_)*scene_*.95*mix(.45,1.,open);
    o=inside*(1.-F)*.92+mirror*F*1.15+mirror*.22+key_*glint*2.;
    if(vKind.w>3.5){float k_=vKind.w-4.+.01;bool shut_=k_>31.5;if(shut_){k_-=32.;e.x=(e.x-.2)/.6;}vec2 many=vec2(mod(k_,8.),floor(k_/8.))+vec2(1.,1.),q_=min(e,1.-e),b_=abs(fract(e*floor(many)+.5)-.5)/floor(many),px_=fwidth(vUv.zw)*(shut_?1.7:1.)+1e-4;if(q_.x<0.)o=vPaint*(.8+.2*step(.12,fract(e.y*9.)))*light;else{   // bars thinner than a dot of the screen: as much of their colour as they cover
      vec2 r_=clamp((vec2(.05,.045)+px_*.5-q_)/px_,0.,1.),l_=clamp((vec2(.011,.012)+px_*.5-b_)/px_,0.,1.)*min(vec2(1.),vec2(.022,.024)/px_);
      o=mix(o,vec3(.44,.42,.36)*light,max(l_.x,l_.y));o=mix(o,vec3(.62,.59,.52)*light,max(r_.x,r_.y));}}      // from afar the frame is painted on
  }else if(K==${GLASS}){
    // Motor car glass: you see the far window through it when the way is clear, seats and dark otherwise
    vec3 d=-V;float clear=smoothstep(-.10,.06,d.y+.10)*.5+.12;vec3 through=around(d,2.,night_)*(scene_-.03)*.5*clear;
    float F=.07+.93*rim;o=(through+vec3(.012,.013,.012)*light)*(1.-F)+around(R,.4,night_)*scene_*mix(.4,1.,open)*(F+.05)+key_*glint*3.;
  }else if(K==${TUBE}){
    o=mix(c*light*.8,vInk*2.6+.35,on)+rim*.1*sky_;
  }else{
    vec3 see=around(R,blur,night_)*scene_*mix(.22,1.,open);
    if(metal>.5){
      // Steel shows the street, not its own colour. Lamps of the model itself lie in it as a soft sheen
      see*=mix(vec3(1.),vec3(.52,.50,.46),smoothstep(.1,-.6,R.y)*.35);
      o=c*(see*(K==7?1.7:1.3)+light*(K==7?.22:.10)*(1.6-gloss))+c*key_*glint*(.6+gloss*2.)+own_*c*.55;
    }else if(coat>.5){
      float F=.055+.55*rim;vec3 hue=c/max(max(c.r,max(c.g,c.b)),.02);o=o*(1.-F)+see*mix(vec3(1.),hue,.35)*F*1.3+key_*glint*1.4;
    }else o+=see*gloss*(.035+.45*rim)+key_*glint*gloss*.20;
    o+=glow*(K==${SIGN}?1.:2.2);
  }
  o=townAir(o,vFlat,far);
  gl_FragColor=vec4(townTone(o),1.);
}`
// The picture's own curve: straight up to .6, then a soft shoulder. Use it for lawn and road too, so that everything meets.
export const TONE = `vec3 townTone(vec3 c){c=max(c,0.);vec3 h=.6+.4*(1.-exp(-(c-.6)/.4));return pow(mix(c,h,step(.6,c)),vec3(.4545));}
`
export const UNIFORMS = 'uniform vec3 sun,key,sky,ground;uniform float night,wet;\n'
let shared
// Textures, painted once and kept. A generator: run it in slices.
let painting = null
export function* suburbTextures() {
  // whoever steps it, the work is done once
  painting ??= paintTown()
  while (!shared && !painting.next().done) yield
  return shared
}
function* paintTown() {
  const a = yield* layers(),
    s = yield* street()
  const array = (data, w, h, d) => {
    const t = new T.DataArrayTexture(data, w, h, d)
    t.format = T.RGBAFormat
    t.wrapS = T.RepeatWrapping
    t.wrapT = d === 2 ? T.ClampToEdgeWrapping : T.RepeatWrapping
    t.minFilter = T.LinearMipmapLinearFilter
    t.magFilter = T.LinearFilter
    t.generateMipmaps = true
    t.anisotropy = 8
    t.needsUpdate = true
    return t
  }
  return (shared = {
    skin: array(a.skin, a.size, a.size, a.count),
    relief: array(a.relief, a.size, a.size, a.count),
    street: array(s.data, s.w, s.h, 2),
  })
}
// uniforms: {sun,key,sky,ground,night} as {value}, plus whatever your `world` needs. world: GLSL in place of FLAT
export function suburbMaterial(textures, uniforms, world = FLAT) {
  const u = { ...uniforms, metres: { value: METRES } }
  for (const k in textures) u[k] = { value: textures[k] }
  const put = (s) => s.replace('WORLD', () => UNIFORMS + TONE + world)
  return new T.ShaderMaterial({
    name: 'suburb',
    uniforms: u,
    vertexShader: put(VERT),
    fragmentShader: put(FRAG),
  })
}
export function suburbGeometry(d) {
  const g = new T.BufferGeometry(),
    set = (k, a, n, norm) => g.setAttribute(k, new T.BufferAttribute(a, n, norm))
  set('position', d.p, 3)
  set('normal', d.n, 4, true)
  set('uv', d.u, 2)
  set('paint', d.c, 4, true)
  set('kind', d.k, 4, true)
  set('shine', d.e, 4, true)
  set('own', d.l, 4, true)
  set('eave', d.s, 2, true)
  g.setIndex(new T.BufferAttribute(d.i, 1))
  return g
}

// ---- Real shadows: one map of the whole town, drawn from the sun ----
// The map lies on the flat ground. Every point is moved along the sunlight down to y=0 and leaves its height there; whoever lies lower
// at the same spot stands in its shade. It wraps in x with the town's period.
//   const cast=new SunMap({x0,z0,w,d,wide:4096,deep:2048,wrap:true})        hand cast.uniforms to materials, SUN_GLSL to their shaders
//   cast.draw(gl,[[geometry,instanceMatrix,count],...],sun,skin)            all of it at once: for the first picture
//   cast.follow(gl,list,sun,skin,steps=6)                                   call it every frame: when the sun has moved it draws a second map, a sixth
//                                                                           of the town a frame, and changes over when that one is complete
export const SUN_GLSL = `
uniform highp sampler2DShadow shades;uniform vec4 castAt;uniform vec3 castSun;uniform vec2 castStep;
float townSun(vec3 p){
  vec2 g=(p.xz-castSun.xz/castSun.y*p.y-castAt.xy)*castAt.zw;float d=1.-(p.y+4.)/80.-.0035;
  return .25*(texture(shades,vec3(g+castStep*vec2(-.7,-.3),d))+texture(shades,vec3(g+castStep*vec2(.3,-.7),d))+texture(shades,vec3(g+castStep*vec2(.7,.3),d))+texture(shades,vec3(g+castStep*vec2(-.3,.7),d)));
}
`
export class SunMap {
  constructor({ x0, z0, w, d, wide = 4096, deep = 2048, wrap = true }) {
    this.wide = wide
    this.deep = deep
    this.wrap = wrap
    this.x0 = x0
    this.w = w
    this.maps = [this.sheet()]
    this.front = 0
    this.job = null
    this.list = null
    this.uniforms = {
      shades: { value: this.maps[0].depthTexture },
      castAt: { value: new T.Vector4(x0, z0, 1 / w, 1 / d) },
      castSun: { value: new T.Vector3(0, 1, 0) },
      castStep: { value: new T.Vector2(1 / wide, 1 / deep) },
    }
    this.scene = new T.Scene()
    this.cam = new T.Camera()
    this.sun = { value: new T.Vector3(0, 1, 0) }
    this.leaf = { value: null }
    this.material = new T.ShaderMaterial({
      name: 'cast',
      side: T.DoubleSide,
      colorWrite: false,
      uniforms: { castAt: this.uniforms.castAt, castSun: this.sun, skin: this.leaf },
      vertexShader: `attribute vec4 kind;uniform vec4 castAt;uniform vec3 castSun;varying vec3 u;void main(){vec3 p=(instanceMatrix*vec4(position,1.)).xyz;
        vec2 g=(p.xz-castSun.xz/castSun.y*p.y-castAt.xy)*castAt.zw;u=vec3(uv,floor(kind.x*255.+.5));gl_Position=vec4(g*2.-1.,1.-(p.y+4.)/40.,1.);}`,
      fragmentShader: `uniform sampler2DArray skin;varying vec3 u;void main(){if(abs(u.z-${LEAF}.)<.1&&texture(skin,u).a<.42)discard;gl_FragColor=vec4(1.);}`,
    })
  }
  sheet() {
    const { wide, deep } = this,
      depth = new T.DepthTexture(wide, deep, T.UnsignedShortType)
    depth.compareFunction = T.LessEqualCompare
    depth.minFilter = depth.magFilter = T.LinearFilter
    depth.wrapS = this.wrap ? T.RepeatWrapping : T.ClampToEdgeWrapping
    return new T.WebGLRenderTarget(wide, deep, {
      depthTexture: depth,
      format: T.RedFormat,
      type: T.UnsignedByteType,
      generateMipmaps: false,
      minFilter: T.NearestFilter,
      magFilter: T.NearestFilter,
    })
  }
  // The town in batches of a few thousand triangles. Only what stands near the seam of the map is in it a second time, on its other side
  sort(list, sun) {
    const way = sun.x < 0 ? -1 : 1
    if (this.list === list && this.way === way) return
    this.way = way
    this.done = false
    for (const b of this.batches ?? []) {
      b.m.dispose()
      this.scene.remove(b.m)
    }
    this.list = list
    this.batches = []
    this.weight = 0
    for (const [g, at, count] of list) {
      const M = at.array,
        tris = (g.index?.count ?? g.attributes.position.count) / 3,
        each = max(1, floor(12000 / tris)),
        all = []
      g.boundingBox ?? g.computeBoundingBox()
      const high = g.boundingBox.max.y
      for (let i = 0; i < count; i++) {
        const at = M[i * 16 + 12] - this.x0,
          o = this.wrap ? -floor(at / this.w) * this.w : 0,
          x = at + o
        all.push([i, o])
        const far = high * M[i * 16 + 5] * 15 + 12
        if (this.wrap && (way > 0 ? x < far : x > this.w - far)) all.push([i, o + way * this.w])
      } // shadows fall away from the sun, 15 times as long as the thing is high at most
      for (let i = 0; i < all.length; i += each) {
        const ids = all.slice(i, i + each),
          a = new Float32Array(ids.length * 16)
        ids.forEach(([n, shift], k) => {
          a.set(M.subarray(n * 16, n * 16 + 16), k * 16)
          a[k * 16 + 12] += shift
        })
        const m = new T.InstancedMesh(g, this.material, 1)
        m.instanceMatrix = new T.InstancedBufferAttribute(a, 16)
        m.count = ids.length
        m.frustumCulled = false
        m.matrixAutoUpdate = false
        m.visible = false
        this.scene.add(m)
        this.batches.push({ m, n: tris * ids.length })
        this.weight += tris * ids.length
      }
    }
  }
  // Batches from a to b of the list onto that sheet
  some(gl, sheet, a, b, clean) {
    const old = gl.getRenderTarget(),
      auto = gl.autoClear
    gl.autoClear = false
    gl.setRenderTarget(sheet)
    if (clean) gl.clear(true, true, false)
    for (let i = a; i < b; i++) this.batches[i].m.visible = true
    gl.render(this.scene, this.cam)
    for (let i = a; i < b; i++) this.batches[i].m.visible = false
    gl.setRenderTarget(old)
    gl.autoClear = auto
  }
  draw(gl, list, sun, skin) {
    this.sort(list, sun)
    this.leaf.value = skin
    this.job = null
    this.sun.value.copy(sun)
    this.sun.value.y = max(0.08, sun.y)
    this.uniforms.castSun.value.copy(this.sun.value)
    this.some(gl, this.maps[this.front], 0, this.batches.length, true)
    this.done = true
  }
  follow(gl, list, sun, skin, steps = 6) {
    this.sort(list, sun)
    if (!this.done) return this.draw(gl, list, sun, skin)
    if (!this.job) {
      const s = this.uniforms.castSun.value,
        y = max(0.08, sun.y)
      if (hypot(sun.x - s.x, y - s.y, sun.z - s.z) < 0.0015) return
      this.maps[1] ??= this.sheet()
      this.sun.value.set(sun.x, y, sun.z)
      this.job = { at: 0 }
    }
    const j = this.job,
      back = this.maps[1 - this.front],
      B = this.batches
    let n = 0,
      i = j.at
    while (i < B.length && n < this.weight / steps) n += B[i++].n
    this.some(gl, back, j.at, i, j.at === 0)
    j.at = i
    if (i >= B.length) {
      this.front = 1 - this.front
      this.uniforms.shades.value = back.depthTexture
      this.uniforms.castSun.value.copy(this.sun.value)
      this.job = null
    }
  }
  dispose() {
    for (const m of this.maps) {
      m.depthTexture.dispose()
      m.dispose()
    }
    for (const b of this.batches ?? []) {
      b.m.dispose()
      b.m.geometry.dispose()
    }
    this.material.dispose()
  }
}
// ---- Many copies of one model on the inside of a ring: the full one near by, a simpler one further off, a plain one across the town ----
// Where two of them change places both are drawn for a few metres and share the dots of the screen between them, so nothing jumps.
//   const c=new Crowd(scene,name,model,list,material,R)     list: [{x,y,z,a,size,wide,A,B,C,seed,up}], a turns clockwise, up: which way it stands on a slope, R: radius of the ring
//   c.pick(eye,e,tx,ty)                                     every frame. e: the camera's inverse matrix, tx, ty: tangents of half the view
//   c.cast(t=>t.z<230)                                      [geometry,matrices,count] for the SunMap, or null if none of them stands there
export class Crowd {
  constructor(scene, name, model, list, material, R) {
    this.name = name
    this.list = list
    this.R = R
    const n = list.length,
      b = model.box ?? [-3, 0, -3, 3, 6, 3]
    this.r = hypot(b[3] - b[0], b[4] - b[1], b[5] - b[2]) / 2
    this.h = (b[1] + b[4]) / 2
    this.model = model
    const S = list.reduce((s, t) => max(s, t.size), 0) || 1,
      r = this.r * S,
      two = model.mid === model.near || !model.mid
    // Small things change sooner, because they are small on the screen sooner; the smallest vanish altogether far away
    const [A, last] = changeAt(r),
      first = two ? last : A
    this.ends = [first, n < 3 && r > 7 ? min(320, r * 30) : last, 20 + r * 150] // a landmark that stands alone keeps its middle model longer
    const tiny = r < 1.6 && !two
    if (tiny) this.ends[1] = this.ends[2] // bins and hydrants keep their middle model until they vanish: one draw less
    this.levels = [model.near, two ? null : model.mid, tiny ? null : model.far].map((d, k) => {
      if (!d?.i.length) return null
      const g = suburbGeometry(d),
        m = new T.InstancedMesh(g, material, n)
      m.instanceMatrix.setUsage(T.DynamicDrawUsage)
      const a = {}
      for (const [key, w] of [
        ['tintA', 3],
        ['tintB', 3],
        ['tintC', 3],
        ['seed', 2],
      ]) {
        a[key] = new T.InstancedBufferAttribute(new Float32Array(n * w), w)
        a[key].setUsage(T.DynamicDrawUsage)
        g.setAttribute(key, a[key])
      }
      m.frustumCulled = false
      m.userData.far = true
      m.name = name + ['', ' mid', ' far'][k]
      m.count = 0
      scene.add(m)
      return { m, a, n: 0, all: [m.instanceMatrix, ...Object.values(a)] }
    })
    const M = new T.Matrix4(),
      q = new T.Quaternion(),
      up = new T.Vector3(0, 1, 0),
      P = new T.Vector3(),
      Z = new T.Vector3(),
      C = new T.Color(),
      tilt = new T.Quaternion(),
      U = new T.Vector3()
    this.M = new Float32Array(n * 16)
    this.C = new Float32Array(n * 10)
    list.forEach((t, i) => {
      M.compose(
        P.set(t.x, t.y, t.z),
        t.up
          ? q.setFromUnitVectors(up, U.set(...t.up)).multiply(tilt.setFromAxisAngle(up, -t.a))
          : q.setFromAxisAngle(up, -t.a),
        Z.set(t.size * (t.wide ?? 1), t.size, t.size)
      )
      M.toArray(this.M, i * 16)
      ;[t.A, t.B, t.C].forEach((c, k) => C.set(c ?? 0xffffff).toArray(this.C, i * 10 + k * 3))
      this.C[i * 10 + 9] = t.seed ?? 0
    })
  }
  // Shadows want the middle model; crowns and small things look the same from the far one, one dot of the map is 28 cm wide.
  // Panes, signs, undersides and everything smaller than such a dot stay out of it
  cast(stands) {
    const { near, mid, far } = this.model
    let leaf = 0
    for (let i = 0; i < near.k.length; i += 4) if (near.k[i] === LEAF) leaf++
    const d =
      far.i.length &&
      (this.r < 2.5 ||
        leaf * 8 > near.k.length ||
        (this.r < 4 && (mid ?? near).i.length * this.list.length > 9e4))
        ? far
        : (mid ?? near)
    if (!this.shade) {
      const ix = [],
        P = d.p,
        S = this.list[0]?.size ?? 1,
        e = (a, b) => hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]) * S
      for (let i = 0; i < d.i.length; i += 3) {
        const a = d.i[i],
          b = d.i[i + 1],
          c = d.i[i + 2],
          k = d.k[a * 4]
        if (k >= ROOM || k === SIGN || d.n[a * 4 + 1] < -110 || max(e(a, b), e(b, c), e(c, a)) < 0.32)
          continue
        ix.push(a, b, c)
      }
      this.shade = suburbGeometry({
        ...d,
        i: new (d.p.length > 196600 ? Uint32Array : Uint16Array)(ix.length ? ix : d.i.slice(0, 3)),
      })
    }
    const ids = this.list.map((_, i) => i).filter((i) => !stands || stands(this.list[i])),
      out = new Float32Array(ids.length * 16)
    ids.forEach((i, k) => out.set(this.M.subarray(i * 16, i * 16 + 16), k * 16))
    return ids.length ? [this.shade, new T.InstancedBufferAttribute(out, 16), ids.length] : null
  }
  put(l, i, fade) {
    if (!l) return
    const k = l.n++,
      c = i * 10,
      a = l.a
    l.m.instanceMatrix.array.set(this.M.subarray(i * 16, i * 16 + 16), k * 16)
    const A = a.tintA.array,
      B = a.tintB.array,
      D = a.tintC.array,
      C = this.C,
      o = k * 3
    for (let j = 0; j < 3; j++) {
      A[o + j] = C[c + j]
      B[o + j] = C[c + 3 + j]
      D[o + j] = C[c + 6 + j]
    }
    a.seed.array[k * 2] = C[c + 9]
    a.seed.array[k * 2 + 1] = fade
  }
  pick(eye, e, tx, ty) {
    const R = this.R,
      L = this.levels,
      E = this.ends
    for (const l of L) if (l) l.n = 0
    for (let i = 0; i < this.list.length; i++) {
      const t = this.list[i],
        a = (t.x - eye.x) / R,
        r = R - t.y - this.h * t.size,
        x = eye.x + r * sin(a),
        y = R - r * cos(a),
        z = t.z,
        s = this.r * t.size
      const d = -(e[2] * x + e[6] * y + e[10] * z + e[14])
      if (d < -s) continue
      const u = abs(e[0] * x + e[4] * y + e[8] * z + e[12]),
        v = abs(e[1] * x + e[5] * y + e[9] * z + e[13])
      if (u > d * tx + s * 1.5 || v > d * ty + s * 1.5) continue
      const g = hypot(x - eye.x, y - eye.y, z - eye.z) - s * 0.7
      let k = 0
      while (k < 3 && g >= E[k]) k++
      if (k > 2) continue
      const n = E[k],
        w = n * 0.12,
        f = g > n - w ? (g - n + w) / w : 0
      this.put(L[k], i, f)
      if (f > 0) {
        let q = k + 1
        while (q < 3 && E[q] <= E[k]) q++
        if (q < 3) this.put(L[q], i, -f)
      }
    }
    for (const l of L)
      if (l) {
        l.m.count = l.n
        l.m.visible = l.n > 0
        if (l.n)
          for (const b of l.all) {
            b.clearUpdateRanges()
            b.addUpdateRange(0, l.n * b.itemSize)
            b.needsUpdate = true
          }
      }
  }
}

// ---- What houses are made of ----
const WARM = 0xffc978,
  LAMP = 0xffb35c,
  TV = 0x86b4ff
// A wall from a to b ([x,z], left to right seen from outside). o: m, top (height along the wall), peaks (where it bends),
// base {y,m} for a brick skirt, floors [y], over + line: the eave above it, open: windows and doors, each with a `draw`
function wall(k, a, b, y0, y1, o = {}) {
  const L = hypot(b[0] - a[0], b[1] - a[1]),
    top = o.top ?? (() => y1),
    open = o.open ?? [],
    keep = k.eave
  k.at([a[0], 0, a[1]], [(b[0] - a[0]) / L, 0, (b[1] - a[1]) / L], [0, 1, 0], () => {
    if (o.over) {
      const { o: O, X, Z } = k,
        line = o.line ?? top
      k.eave = (p) => {
        const r = sub(p, O),
          h = line(dot(r, X)) - r[1]
        return h < 0 ? [0, 0] : [clamp(o.over - dot(r, Z), 0, 5), min(5, h)]
      }
    }
    const cuts = [0, L, ...(o.peaks ?? [])]
    const holes = k.far ? [] : open.filter((w) => !k.level || !w.flat)
    for (const w of holes) cuts.push(w.s0, w.s1) // from the middle model on, flat windows sit on the wall and need no hole
    cuts.sort((p, q) => p - q)
    const S = [0]
    for (const c of cuts) {
      const p = S.at(-1)
      if (c - p < 0.01) continue
      const n = ceil((c - p) / [2.7, 3, open.some((w) => w.lit) ? 5 : 14][k.level])
      for (let i = 1; i <= n; i++) S.push(mix(p, c, i / n))
    }
    for (let i = 0; i < S.length - 1; i++) {
      const s = S[i],
        t = S[i + 1],
        h = min(top(s), top(t)),
        here = holes.filter((w) => w.s0 < t - 0.001 && w.s1 > s + 0.001),
        Y = [y0, h]
      if (o.base && o.base.y < h) Y.push(o.base.y)
      if (o.upper && o.upper.y < h && o.upper.y > y0) Y.push(o.upper.y)
      if (!k.far) for (const f of o.floors ?? []) if (f < h) Y.push(f)
      for (const w of here) Y.push(w.y0, w.y1)
      Y.sort((p, q) => p - q)
      const m = (y) =>
        o.base && y < o.base.y ? o.base.m : o.upper && y > o.upper.y ? o.upper.m : (o.m ?? M.wall)
      for (let j = 0; j < Y.length - 1; j++) {
        const p = Y[j],
          q = Y[j + 1]
        if (q - p < 0.004 || here.some((w) => w.y0 < q - 0.002 && w.y1 > p + 0.002)) continue
        k.poly(m((p + q) / 2), [
          [s, p, 0],
          [t, p, 0],
          [t, q, 0],
          [s, q, 0],
        ])
      }
      if (abs(top(s) - top(t)) > 0.004) {
        const l = top(s) > top(t)
        k.poly(
          m(h + 0.01),
          l
            ? [
                [s, h, 0],
                [t, h, 0],
                [s, top(s), 0],
              ]
            : [
                [s, h, 0],
                [t, h, 0],
                [t, top(t), 0],
              ]
        )
      }
    }
    for (const w of open) w.draw(k)
  })
  k.eave = keep
}
// Frame round an opening: proud of the wall, running back into it
function casing(k, m, s0, s1, y0, y1, w = 0.09, out = 0.035, back = -0.07, foot = true) {
  const a = [s0, y0],
    b = [s1, y0],
    c = [s1, y1],
    d = [s0, y1],
    A = [s0 - w, y0 - (foot ? w : 0)],
    B = [s1 + w, y0 - (foot ? w : 0)],
    C = [s1 + w, y1 + w],
    D = [s0 - w, y1 + w],
    P = (p, z) => [...p, z]
  for (const [p, q, Q, R] of [
    [a, b, B, A],
    [b, c, C, B],
    [c, d, D, C],
    [d, a, A, D],
  ]) {
    if (!foot && p === a) continue
    k.poly(m, [P(R, out), P(Q, out), P(q, out), P(p, out)])
    k.poly(m, [P(Q, out), P(R, out), P(R, 0), P(Q, 0)])
    k.poly(m, [P(p, out), P(q, out), P(q, back), P(p, back)])
  }
}
// The pane: a look into room `id` whose middle lies at x=mid, floor at `floor`
function pane(k, s0, s1, y0, y1, z, r) {
  const uv = (s, y) => [s - r.mid, y - r.floor],
    m = mat(ROOM, 0xffffff, {
      t: 3,
      g: r.id / 255,
      w: r.wide ? 1 : (r.frame ?? 0),
      e: hex(r.c ?? WARM),
      h: r.h ?? 0.5,
    })
  k.poly(
    m,
    [
      [s0, y0, z],
      [s1, y0, z],
      [s1, y1, z],
      [s0, y1, z],
    ],
    [uv(s0, y0), uv(s1, y0), uv(s1, y1), uv(s0, y1)],
    null,
    [
      [0, 0],
      [5.1, 0],
      [5.1, 5.1],
      [0, 5.1],
    ]
  )
}
// Sash or fixed window. nx, ny panes; sash: a meeting rail; shut: shutters; box: flowers; awn: awning
function window_(s0, s1, y0, y1, r, o = {}) {
  return {
    flat: true,
    s0,
    s1,
    y0,
    y1,
    draw(k) {
      const w = s1 - s0,
        h = y1 - y0,
        m = o.m ?? M.white,
        room = { mid: (s0 + s1) / 2, ...r }
      if (k.level) {
        // a pane proud of the wall, its frame painted on in the shader
        const keep = k.eave,
          g = k.far && o.shut ? (w + 0.16) / 3 : 0
        if (k.far) k.eave = null
        pane(k, s0 - 0.08 - g, s1 + 0.08 + g, y0 - 0.12, y1 + 0.08, 0.05, {
          ...room,
          frame: 3 + min(o.nx ?? 2, 6) + 8 * (min(o.ny ?? 2, 4) - 1) + (g ? 32 : 0),
        })
        if (k.far) return
        if (o.shut)
          for (const e of [-1, 1]) {
            const x = e < 0 ? s0 - 0.13 - o.shut : s1 + 0.13
            k.poly(paint({ ...M.accent, k: PLANK }, 0xffffff), [
              [x, y0 - 0.05, 0.045],
              [x + o.shut, y0 - 0.05, 0.045],
              [x + o.shut, y1 + 0.05, 0.045],
              [x, y1 + 0.05, 0.045],
            ])
          }
        if (o.box) k.box(M.hedge, s0 - 0.1, y0 - 0.4, 0.02, s1 + 0.1, y0 + 0.02, 0.3, 'bd')
        if (o.awn) awning(k, s0 - 0.2, s1 + 0.2, y1 + 0.22, o.awn, 0.75, 0.55)
        k.eave = keep
        return
      }
      casing(k, m, s0, s1, y0, y1, o.casing ?? 0.09)
      k.box(m, s0 - 0.13, y0 - 0.15, 0, s1 + 0.13, y0 - 0.09, 0.1, 'b')
      pane(k, s0, s1, y0, y1, -0.06, room)
      const nx = o.nx ?? 2,
        ny = o.ny ?? 2,
        b = o.bar ?? 0.022
      for (let i = 1; i < nx; i++) {
        const x = s0 + (w * i) / nx
        k.poly(m, [
          [x - b, y0, -0.035],
          [x + b, y0, -0.035],
          [x + b, y1, -0.035],
          [x - b, y1, -0.035],
        ])
      }
      for (let i = 1; i < ny; i++) {
        const y = y0 + (h * i) / ny,
          B = o.sash && i === ny / 2 ? b * 1.9 : b,
          z = B > b ? -0.015 : -0.034
        k.poly(m, [
          [s0, y - B, z],
          [s1, y - B, z],
          [s1, y + B, z],
          [s0, y + B, z],
        ])
        if (B > b)
          k.poly(m, [
            [s0, y - B, -0.06],
            [s1, y - B, -0.06],
            [s1, y - B, z],
            [s0, y - B, z],
          ])
      }
      if (o.shut)
        for (const e of [-1, 1]) {
          const x = e < 0 ? s0 - 0.13 - o.shut : s1 + 0.13
          k.box(
            paint({ ...M.accent, k: PLANK }, 0xffffff),
            x,
            y0 - 0.05,
            0,
            x + o.shut,
            y1 + 0.05,
            0.045,
            'b'
          )
          for (const y of [y0 + 0.02, y0 + h * 0.5 - 0.03, y1 - 0.08])
            k.box(M.accent, x + 0.03, y, 0.045, x + o.shut - 0.03, y + 0.06, 0.06, 'bdlr')
        }
      if (o.box) {
        k.box(M.wood, s0 - 0.1, y0 - 0.42, 0.02, s1 + 0.1, y0 - 0.16, 0.3, 'b')
        for (let x = s0; x < s1; x += 0.34) clump(k, x + 0.17, y0 - 0.12, 0.17, 0.24, 0.2, 3, x * 7)
      }
      if (o.awn) awning(k, s0 - 0.2, s1 + 0.2, y1 + 0.22, o.awn, 0.75, 0.55)
    },
  }
}
// Striped canvas on a light frame
function awning(k, s0, s1, y, c, out = 1, drop = 0.6) {
  const n = max(4, round((s1 - s0) / 0.3)),
    A = mat(PLAIN, c, { g: 0.08 }),
    B = mat(PLAIN, 0xe6dfcd, { g: 0.08 }),
    keep = k.eave
  k.eave = null
  for (let i = 0; i < n; i++) {
    const a = mix(s0, s1, i / n),
      b = mix(s0, s1, (i + 1) / n),
      m = i % 2 ? A : B
    k.poly(m, [
      [a, y - drop, out],
      [b, y - drop, out],
      [b, y, 0.03],
      [a, y, 0.03],
    ])
    k.poly(m, [
      [b, y - drop - 0.01, out],
      [a, y - drop - 0.01, out],
      [a, y - 0.01, 0.03],
      [b, y - 0.01, 0.03],
    ])
    k.poly(m, [
      [a, y - drop - 0.18, out],
      [b, y - drop - 0.18, out],
      [b, y - drop, out],
      [a, y - drop, out],
    ])
  }
  for (const [s, f] of [
    [s0, 1],
    [s1, 0],
  ])
    k.poly(
      A,
      f
        ? [
            [s, y - drop, 0.03],
            [s, y - drop, out],
            [s, y, 0.03],
          ]
        : [
            [s, y - drop, out],
            [s, y - drop, 0.03],
            [s, y, 0.03],
          ]
    )
  k.eave = keep
}
// Panelled front door with a light in it, hall behind
function door(s0, s1, y0, y1, r, o = {}) {
  return {
    flat: true,
    lit: !!o.lamp,
    s0,
    s1,
    y0,
    y1,
    draw(k) {
      const m = o.m ?? M.accent,
        w = s1 - s0,
        h = y1 - y0
      if (k.level) {
        if (k.far) k.eave = null
        k.poly(m, [
          [s0, y0, 0.04],
          [s1, y0, 0.04],
          [s1, y1, 0.04],
          [s0, y1, 0.04],
        ])
        return
      }
      casing(k, M.white, s0, s1, y0, y1, 0.11, 0.04, -0.09, false)
      const z = -0.08
      const lite = o.lite ?? [0.18, 0.62, 0.82, 0.9],
        X = (u) => s0 + w * u,
        Y = (v) => y0 + h * v,
        q = (a, b, c, d) =>
          k.poly(m, [
            [X(a), Y(b), z],
            [X(c), Y(b), z],
            [X(c), Y(d), z],
            [X(a), Y(d), z],
          ])
      q(0, 0, 1, lite[1])
      q(0, lite[3], 1, 1)
      q(0, lite[1], lite[0], lite[3])
      q(lite[2], lite[1], 1, lite[3])
      pane(k, X(lite[0]), X(lite[2]), Y(lite[1]), Y(lite[3]), z - 0.02, {
        mid: (s0 + s1) / 2 + 0.6,
        ...r,
        id: (r.id & ~7) + 6,
      })
      for (const [a, b, c, d] of [
        [0.16, 0.08, 0.46, 0.52],
        [0.54, 0.08, 0.84, 0.52],
      ])
        k.box(m, X(a), Y(b), z, X(c), Y(d), z + 0.018, 'b')
      k.box(M.chrome, X(0.88), Y(0.43), z, X(0.95), Y(0.49), z + 0.06, 'b')
      k.box(M.zinc, s0, y0 - 0.03, -0.09, s1, y0, 0.08, 'b')
      if (o.lamp) {
        const x = s1 + 0.32,
          y = y0 + h * 0.86
        k.box(M.black, x - 0.05, y - 0.04, 0, x + 0.05, y + 0.12, 0.05, 'b')
        k.box(lamp(LAMP, o.lamp, PLAIN, 0xe9d9ae), x - 0.055, y - 0.08, 0.05, x + 0.055, y + 0.08, 0.16, 'b')
        k.box(M.black, x - 0.075, y + 0.08, 0.03, x + 0.075, y + 0.12, 0.18, 'b')
        k.light([x, y, 0.3], LAMP, { h: o.lamp, reach: 5.5, power: 3.2, halo: 0.7 })
      }
    },
  }
}
// Overhead garage door in four leaves, small panes in the third
function garage(s0, s1, y0, y1, r, o = {}) {
  return {
    flat: true,
    s0,
    s1,
    y0,
    y1,
    draw(k) {
      const m = o.m ?? M.white
      if (k.level) {
        if (k.far) k.eave = null
        k.poly(m, [
          [s0, y0, 0.04],
          [s1, y0, 0.04],
          [s1, y1, 0.04],
          [s0, y1, 0.04],
        ])
        const h = (y1 - y0) / 4
        pane(k, s0 + 0.07, s1 - 0.07, y0 + h * 2 + 0.1, y0 + h * 3 - 0.1, 0.05, {
          mid: (s0 + s1) / 2,
          floor: y0,
          ...r,
          frame: 3 + min(6, round((s1 - s0) / 0.62)),
        })
        return
      }
      casing(k, M.white, s0, s1, y0, y1, 0.12, 0.04, -0.12, false)
      const n = round((s1 - s0) / 0.62),
        h = (y1 - y0) / 4
      for (let j = 0; j < 4; j++) {
        const a = y0 + h * j
        k.box(m, s0, a + 0.012, -0.14, s1, a + h - 0.012, -0.1, 'blr')
        k.poly(M.black, [
          [s0, a - 0.012, -0.13],
          [s1, a - 0.012, -0.13],
          [s1, a + 0.012, -0.13],
          [s0, a + 0.012, -0.13],
        ])
        for (let i = 0; i < n; i++) {
          const x = mix(s0, s1, i / n) + 0.07,
            X = mix(s0, s1, (i + 1) / n) - 0.07
          if (j === 2) pane(k, x, X, a + 0.1, a + h - 0.1, -0.095, { mid: (s0 + s1) / 2, floor: y0, ...r })
          else k.box(m, x, a + 0.09, -0.1, X, a + h - 0.09, -0.085, 'b')
        }
      }
    },
  }
}
// Roof slope between four corners, low edge first, with the bend of the town in mind
function slope(k, m, a, b, c, d) {
  const n = ceil(hypot(...sub(b, a)) / [3.2, 9, 18][k.level])
  k.level
    ? Array.from({ length: n }, (_, i) => {
        const q = (p, r, f) => [0, 1, 2].map((j) => mix(p[j], r[j], f))
        k.poly(m, [q(a, b, i / n), q(a, b, (i + 1) / n), q(d, c, (i + 1) / n), q(d, c, i / n)])
      })
    : k.quad(m, a, b, c, d, n, 2)
}
// Gable roof, ridge along x. Walls end at height y; `rise` metres up per metre in. Boards, soffits, gutters and downpipes come with it
function gable(
  k,
  {
    x0,
    x1,
    z0,
    z1,
    y,
    rise,
    over = 0.6,
    rake = 0.4,
    m = M.roof,
    th = 0.16,
    trim = M.white,
    gutter = true,
    ends = 'lr',
    front = true,
    back = true,
    pipes = [1, 1],
  }
) {
  const zc = (z0 + z1) / 2,
    half = (z1 - z0) / 2,
    yr = y + half * rise,
    yl = y - over * rise,
    X0 = x0 - (ends.includes('l') ? rake : 0),
    X1 = x1 + (ends.includes('r') ? rake : 0)
  for (const f of [1, -1]) {
    if (f > 0 ? !front : !back) continue
    const ze = zc + f * (half + over),
      zw = zc + f * half,
      q = (x, y, z) => (f > 0 ? [x, y, z] : [X0 + X1 - x, y, z]) // mirrored front to back, winding kept
    slope(k, m, q(X0, yl + th, ze), q(X1, yl + th, ze), q(X1, yr + th, zc), q(X0, yr + th, zc))
    if (k.far) {
      // the white edges of the roof carry far
      k.keep(() => {
        k.poly(trim, [q(X0, yl, ze), q(X1, yl, ze), q(X1, yl + th, ze), q(X0, yl + th, ze)])
        for (const e of 'lr')
          if (ends.includes(e)) {
            const s = e === 'r' ? 1 : -1,
              X = s > 0 ? X1 : X0,
              p = [
                [X, yl - 0.05, ze],
                [X, yr - 0.05, zc],
                [X, yr + th, zc],
                [X, yl + th, ze],
              ]
            k.poly(trim, s * f > 0 ? p : p.reverse())
          }
      })
      continue
    }
    const n = ceil((X1 - X0) / 3)
    k.quad(trim, q(X0, yl, ze), q(X1, yl, ze), q(X1, yl + th, ze), q(X0, yl + th, ze), n) // fascia
    k.quad(trim, q(X1, yl, ze), q(X0, yl, ze), q(X0, yl, zw), q(X1, yl, zw), n) // soffit
    if (gutter) {
      const g = 0.11,
        o = ze + f * 0.01,
        p = o + f * g,
        t = yl + th - 0.02,
        b = t - 0.1
      k.quad(trim, q(X0, b, p), q(X1, b, p), q(X1, t, p), q(X0, t, p), n)
      k.quad(trim, q(X1, b, o), q(X0, b, o), q(X0, b, p), q(X1, b, p), n)
      k.quad(M.dark, q(X0, t - 0.03, p), q(X1, t - 0.03, p), q(X1, t - 0.03, o), q(X0, t - 0.03, o), n)
      for (const s of [0, 1])
        if (pipes[s] && ends.includes(s ? 'r' : 'l')) {
          const x = s ? x1 - 0.12 : x0 + 0.12,
            Z = zw + f * 0.07
          k.bar(trim, [x, b, o + f * 0.05], [x, b - 0.22, Z], 0.07, 0.07)
          k.bar(trim, [x, b - 0.2, Z], [x, 0.18, Z], 0.07, 0.07)
          k.bar(trim, [x, 0.2, Z], [x, 0.06, Z + f * 0.22], 0.07, 0.07)
        }
    }
    for (const e of 'lr')
      if (ends.includes(e)) {
        // barge boards and what is under them
        const s = e === 'r' ? 1 : -1,
          X = s > 0 ? X1 : X0,
          W = s > 0 ? x1 : x0,
          lo = 0.05,
          r = (...p) => k.poly(trim, s * f > 0 ? p : p.reverse())
        r([X, yl - lo, ze], [X, yr - lo, zc], [X, yr + th, zc], [X, yl + th, ze])
        r([W, yl, ze], [W, yr, zc], [X, yr, zc], [X, yl, ze])
        r([X - s * 0.04, yr - lo, zc], [X - s * 0.04, yl - lo, ze], [X, yl - lo, ze], [X, yr - lo, zc])
      }
  }
  if (!k.far)
    for (let i = 0, n = ceil((X1 - X0) / 3); i < n; i++) {
      const a = mix(X0, X1, i / n),
        b = mix(X0, X1, (i + 1) / n),
        t = yr + th + 0.035,
        w = 0.16
      k.poly(m, [
        [a, t - w * rise - 0.01, zc + w],
        [b, t - w * rise - 0.01, zc + w],
        [b, t, zc],
        [a, t, zc],
      ])
      k.poly(m, [
        [b, t - w * rise - 0.01, zc - w],
        [a, t - w * rise - 0.01, zc - w],
        [a, t, zc],
        [b, t, zc],
      ])
    }
  return { yr, yl, line: (z) => yr - abs(z - zc) * rise, over, rake }
}
function chimney(k, x, z, w, d, y0, y1, m = M.brick) {
  k.box(m, x - w / 2, y0, z - d / 2, x + w / 2, y1, z + d / 2, 'du', 1.6)
  if (k.far) {
    k.box(M.dark, x - w / 2, y1, z - d / 2, x + w / 2, y1, z + d / 2, 'dlrfb')
    return
  }
  k.box(m, x - w / 2 - 0.05, y1 - 0.26, z - d / 2 - 0.05, x + w / 2 + 0.05, y1 - 0.1, z + d / 2 + 0.05)
  k.box(M.concrete, x - w / 2 - 0.09, y1 - 0.1, z - d / 2 - 0.09, x + w / 2 + 0.09, y1, z + d / 2 + 0.09)
  const n = w > 1 ? 2 : 1
  for (let i = 0; i < n; i++) {
    const X = x + (n > 1 ? (i - 0.5) * w * 0.5 : 0)
    k.at([X, y1, z], [1, 0, 0], [0, 1, 0], () =>
      k.lathe(
        (j) => (j > 2 ? M.black : paint(M.concrete, 0xa8674c)),
        [
          [0.15, 0],
          [0.14, 0.28],
          [0.17, 0.3],
          [0.17, 0.36],
          [0.1, 0.34],
        ],
        7
      )
    )
  }
}
// Television aerial on the ridge
function aerial(k, x, y, z, h = 2.2, a = 0.5) {
  if (k.far) return
  const c = cos(a),
    s = sin(a),
    m = M.zinc,
    p = (u, v, w) => [x + c * u + s * v, y + h - 0.15 + w, z - s * u + c * v]
  if (k.level)
    return k.keep(() => {
      k.rod(m, [x, y - 0.3, z], [x, y + h, z], 0.024, 3)
      k.rod(m, p(-0.95, 0, 0), p(0.85, 0, 0), 0.016, 3)
      for (const [u, l] of [
        [-0.8, 0.75],
        [-0.25, 0.62],
        [0.3, 0.5],
        [0.75, 0.38],
      ])
        k.poly(m, [p(u - 0.012, -l, 0), p(u + 0.012, -l, 0), p(u + 0.012, l, 0), p(u - 0.012, l, 0)])
    })
  k.rod(M.zinc, [x, y - 0.3, z], [x, y + h, z], 0.022, 4)
  k.rod(m, p(-0.95, 0, 0), p(0.85, 0, 0), 0.014, 3)
  for (let i = 0; i < 6; i++) {
    const u = -0.9 + i * 0.34,
      l = 0.78 - i * 0.085
    k.rod(m, p(u, -l, 0), p(u, l, 0), 0.009, 3)
  }
  k.rod(m, p(-0.4, -0.5, -0.42), p(-0.4, 0.5, -0.42), 0.009, 3)
  k.rod(m, p(0.1, -0.42, -0.42), p(0.1, 0.42, -0.42), 0.009, 3)
  k.rod(m, p(-0.5, 0, -0.42), p(0.2, 0, -0.42), 0.012, 3)
}
// A bush, or one lobe of a tree crown: a dark heart with cards of leaves standing off it. Light falls on it as on one round body
function clump(k, x, y, z, r, h, n = 9, seed = 1, m = M.leaf, size = 1, mid = null, pick = 3, core = true) {
  const R = dice((seed * 7919 + 13) | 0),
    o = k.to([x, y, z]),
    M_ = mid && k.to(mid)
  if (k.far) n = 0
  else if (k.level === 1) {
    size *= n > 12 ? 1.24 : 1.3
    n = ceil(n * (n > 12 ? 0.55 : 0.5))
  } // fewer and larger sprays
  if (core && !(k.far && r < 1.2))
    k.at([x, y, z], [1, 0, 0], [0, 1, 0], () =>
      k.lathe(
        { ...m, k: HEDGE, c: m.c.map((v) => v * 0.62) },
        k.level
          ? [
              [0.02, -h * 0.62],
              [r * 0.74, -h * 0.05],
              [0.02, h * 0.72],
            ]
          : [
              [0.02, -h * 0.62],
              [r * 0.66, -h * 0.3],
              [r * 0.74, h * 0.12],
              [r * 0.42, h * 0.56],
              [0.02, h * 0.7],
            ],
        k.level ? 5 : 6,
        3
      )
    )
  for (let i = 0; i < n; i++) {
    const f = (i + 0.5) / n,
      e = 1 - 1.55 * f,
      a = i * 2.4 + R() * 0.7,
      q = sqrt(max(0, 1 - e * e)),
      d = [cos(a) * q, e, sin(a) * q],
      far = mid ? 0.7 + R() * 0.42 : 0.74,
      c = [x + d[0] * r * far, y + d[1] * h * far * 0.96, z + d[2] * r * far]
    const u = unit(cross([0, 1, 0.01], d)),
      v = cross(d, u),
      t = (R() - 0.5) * 1.6,
      s = r * size * (0.8 + R() * 0.32),
      ct = cos(t) * s,
      st = sin(t) * s,
      w = pick > 2 ? floor(R() * 3) : pick,
      U = (w % 2) * 0.5,
      V = (w >> 1) * 0.5
    const p = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([a, b]) => [0, 1, 2].map((i) => c[i] + u[i] * (a * ct - b * st) + v[i] * (a * st + b * ct)))
    const own = p.map((q) => {
      const w = sub(k.to(q), o)
      const n = unit([w[0] / r, w[1] / h + 0.25, w[2] / r])
      return M_ ? unit(add(n, unit(sub(k.to(q), M_)), 1.3)) : n
    })
    k.poly(
      m,
      p,
      [
        [U + 0.004, V + 0.004],
        [U + 0.496, V + 0.004],
        [U + 0.496, V + 0.496],
        [U + 0.004, V + 0.496],
      ],
      own
    )
  }
}
// Where a garden path or a drive should meet the house: middle x, front z, width
const path = (k, x, z, w, what = 'path') => k.paths.push([-x, -z, w, what])

// ---- Houses ----
// Ranch house: low and long, a wing towards the street, brick below, picture window, carport on thin steel posts
function ranch(k) {
  const F = 0.32,
    T = 2.86,
    r = 0.31,
    base = { y: 1.02, m: M.brick },
    zb = -8.4,
    id = (n) => ({ floor: F, id: n })
  // roofs first: their lines give the walls their shade
  const main = gable(k, {
    x0: -7,
    x1: 3.6,
    z0: zb,
    z1: 0,
    y: T,
    rise: r,
    over: 0.72,
    rake: 0.5,
    pipes: [0, 1],
  })
  let bay
  k.at([-4.95, 0, 0], [0, 0, -1], [0, 1, 0], () => {
    bay = gable(k, {
      x0: -1.5,
      x1: 2.0,
      z0: -2.05,
      z1: 2.05,
      y: T,
      rise: r,
      over: 0.72,
      rake: 0.55,
      ends: 'l',
      pipes: [1, 0],
    })
  })
  const over = 0.72,
    line = () => main.yl,
    skirt = M.brick
  wall(k, [-7, 1.5], [-2.9, 1.5], -0.6, T, {
    base,
    over: 0.55,
    top: (s) => T + (2.05 - abs(s - 2.05)) * r,
    peaks: [2.05],
    upper: { y: T - 0.12, m: M.wallTop },
    open: [window_(1.0, 3.1, 1.12, 2.42, { ...id(5), h: 0.52 }, { nx: 3, ny: 2, shut: 0.42 })],
  })
  wall(k, [-2.9, 1.5], [-2.9, 0], -0.6, T, { base, over, line })
  wall(k, [-2.9, 0], [3.6, 0], -0.6, T, {
    base: { y: 1.02, m: skirt },
    over,
    line,
    open: [
      door(0.62, 1.56, F, 2.42, id(14), { lamp: 0.4 }),
      window_(2.35, 5.75, 1.12, 2.5, { ...id(8), mid: 3.6, h: 0.46 }, { nx: 4, ny: 1, bar: 0.03 }),
    ],
  })
  wall(k, [3.6, 0], [3.6, zb], -0.6, T, {
    over: 0.5,
    line: (s) => main.line(-s),
    top: (s) => main.line(-s),
    peaks: [4.2],
    upper: { y: T - 0.05, m: M.wallTop },
    open: [
      door(1.2, 2.05, F, 2.36, id(22), { m: M.white }),
      window_(3.0, 4.5, 1.45, 2.42, { ...id(17), h: 0.44 }, { nx: 2, ny: 1, sash: 0 }),
    ],
  })
  wall(k, [3.6, zb], [-7, zb], -0.6, T, {
    over,
    line,
    open: [
      window_(1.2, 2.8, 1.45, 2.42, { ...id(33), h: 0.6 }),
      door(3.6, 4.5, F, 2.36, id(38), { m: M.white }),
      window_(5.6, 7.0, 1.3, 2.42, { ...id(37), h: 0.66 }),
      window_(8.4, 9.8, 1.3, 2.42, { ...id(45), h: 0.7 }),
    ],
  })
  wall(k, [-7, zb], [-7, 1.5], -0.6, T, {
    over: 0.5,
    line: (s) => (s < 8.4 ? main.line(zb + s) : T - 0.22),
    top: (s) => (s < 8.4 ? max(T, main.line(zb + s)) : T),
    peaks: [4.2, 8.39],
    upper: { y: T - 0.05, m: M.wallTop },
    open: [
      window_(1.6, 2.9, 1.3, 2.42, { ...id(37), h: 0.66 }),
      window_(5.0, 5.8, 1.55, 2.42, { ...id(30), h: 0.58 }, { nx: 1 }),
      window_(7.2, 8.6, 1.3, 2.42, { ...id(5), h: 0.52 }),
    ],
  })
  chimney(k, -0.9, -3.2, 1.5, 0.62, 3, 5.05)
  aerial(k, 1.9, main.yr + 0.1, -4.2, 2.3, 0.4)
  // Porch step, brick planter under the picture window
  k.box(M.slab, -2.86, -0.4, 0, -0.9, F - 0.16, 1.35, 'db', 1.2)
  path(k, -1.9, 1.35, 1.1)
  k.box(M.brick, -0.62, -0.4, 0.0, 3.0, 0.52, 0.62, 'db', 1.3)
  k.box(M.concrete, -0.66, 0.52, 0, 3.04, 0.58, 0.66, 'db')
  k.near(() => {
    for (let i = 0; i < 6; i++)
      clump(
        k,
        -0.3 + i * 0.6,
        0.72,
        0.34,
        0.36,
        0.3,
        5,
        i + 3,
        paint(M.leaf, [0x5f6c3e, 0x6d7444, 0x536339][i % 3])
      )
  })
  clump(k, -6.5, 0.45, 2.3, 0.62, 0.62, k.far ? 3 : 9, 21)
  clump(k, -3.5, 0.36, 2.2, 0.5, 0.5, k.far ? 0 : 8, 22, paint(M.leaf, 0x6b7042))
  // Carport
  const Y = 2.62,
    x1 = 7.5,
    z0 = -6.2,
    z1 = 0.5
  k.box(M.white, 3.6, Y, z0, x1, Y + 0.2, z1, 'lu', 2.4)
  k.quad(
    paint(M.concrete, 0x8f8b84, { k: GRAVEL }),
    [3.6, Y + 0.2, z1],
    [x1, Y + 0.2, z1],
    [x1, Y + 0.2, z0],
    [3.6, Y + 0.2, z0],
    2,
    2
  )
  k.box(M.slab, 3.6, -0.4, z0, x1, 0.06, z1 + 0.3, 'dl', 2.4)
  path(k, (3.6 + x1) / 2, z1 + 0.3, x1 - 3.6, 'drive')
  k.near(() => {
    for (const z of [0.25, -2.9]) {
      k.rod(M.white, [x1 - 0.2, 0.04, z], [x1 - 0.2, Y, z], 0.045, 6)
      k.box(M.white, x1 - 0.3, 0.04, z - 0.1, x1 - 0.1, 0.08, z + 0.1, 'd')
    }
    // screen of pierced blocks
    if (k.level)
      for (let i = 0; i < 7; i++)
        for (let j = 0; j < 6; j++) {
          if ((i + j) % 2)
            k.box(
              M.concrete,
              x1 - 0.24,
              0.06 + j * 0.4,
              -6 + i * 0.4,
              x1 - 0.16,
              0.46 + j * 0.4,
              -5.6 + i * 0.4,
              'dufb'
            )
        }
    else
      for (let i = 0; i < 7; i++)
        for (let j = 0; j < 6; j++) {
          const z = -6.0 + i * 0.4,
            y = 0.06 + j * 0.4
          if ((i + j) % 2) k.box(M.concrete, x1 - 0.28, y, z, x1 - 0.12, y + 0.4, z + 0.4, 'du')
          else {
            k.box(M.concrete, x1 - 0.28, y, z, x1 - 0.12, y + 0.06, z + 0.4, 'd')
            k.box(M.concrete, x1 - 0.28, y + 0.34, z, x1 - 0.12, y + 0.4, z + 0.4, 'u')
            k.box(M.concrete, x1 - 0.28, y + 0.06, z, x1 - 0.12, y + 0.34, z + 0.06, 'du')
            k.box(M.concrete, x1 - 0.28, y + 0.06, z + 0.34, x1 - 0.12, y + 0.34, z + 0.4, 'du')
          }
        }
    k.light([5.5, Y - 0.1, -2], LAMP, { h: 0.5, reach: 7, power: 2.4, halo: 0.5 })
    k.box(lamp(LAMP, 0.5), 5.35, Y - 0.07, -2.15, 5.65, Y, -1.85, 'u')
  })
  wall(k, [3.6, -5.0], [x1 - 0.3, -5.0], 0, Y, {
    m: M.wallTop,
    open: k.far ? [] : [door(1.6, 2.5, 0.08, 2.1, id(46), { m: M.white, lite: [0.3, 0.7, 0.7, 0.85] })],
  })
  k.near(() => {
    k.box(M.black, -0.62, 1.52, 0.0, -0.42, 1.6, 0.03, 'b')
    k.box(M.white, -0.86, 1.35, 0.0, -0.66, 1.7, 0.12, 'b')
  }) // letter box by the door
}

// A dormer: its front stands at z, `yb` where it leaves the roof, walls up to yt, a small gable of its own
function dormer(k, x, z, w, yb, yt, rise, back, r, o = {}) {
  let g
  k.at([x, 0, z], [0, 0, -1], [0, 1, 0], () => {
    g = gable(k, {
      x0: 0,
      x1: back,
      z0: -w / 2,
      z1: w / 2,
      y: yt,
      rise,
      over: 0.16,
      rake: 0.16,
      ends: 'l',
      gutter: false,
      th: 0.1,
    })
  })
  wall(k, [x - w / 2, z], [x + w / 2, z], yb, yt, {
    over: 0.14,
    top: (s) => yt + (w / 2 - abs(s - w / 2)) * rise,
    peaks: [w / 2],
    open: [window_(w / 2 - 0.45, w / 2 + 0.45, yb + 0.32, yt - 0.12, r, { ny: 2, sash: 1, casing: 0.08 })],
  })
  const deep = o.deep ?? 2
  for (const s of [-1, 1]) {
    const X = x + (s * w) / 2,
      p = [
        [X, yb, z],
        [X, yt, z - deep],
        [X, yt, z],
      ]
    k.poly(M.wall, s > 0 ? p : p.reverse())
  }
}
// Two storeys, brick below and boards above, five windows wide, a portico on columns, a garage wing
function colonial(k) {
  const F = 0.48,
    T = 6.0,
    U = 3.35,
    r = 0.6,
    w = 5.3,
    zb = -7.6,
    id = (n, h) => ({ floor: F, id: n, h }),
    up = (n, h) => ({ floor: U, id: n, h }),
    over = 0.42,
    win = { ny: 4, sash: 1, shut: 0.3 }
  const main = gable(k, { x0: -w, x1: w, z0: zb, z1: 0, y: T, rise: r, over, rake: 0.28, pipes: [1, 1] }),
    line = () => main.yl,
    upper = { y: U - 0.12, m: M.wall },
    brick = { m: M.brick, upper }
  wall(k, [-w, 0], [w, 0], -0.6, T, {
    ...brick,
    over,
    line,
    floors: [U - 0.12],
    open: [
      window_(1.0, 2.0, F + 0.75, F + 2.35, id(8, 0.42), win),
      window_(2.95, 3.95, F + 0.75, F + 2.35, id(8, 0.42), win),
      door(4.8, 5.8, F, F + 2.15, id(14, 0.36), {}),
      window_(6.65, 7.65, F + 0.75, F + 2.35, id(10, 0.5), win),
      window_(8.6, 9.6, F + 0.75, F + 2.35, id(10, 0.5), win),
      window_(1.0, 2.0, U + 0.75, U + 2.2, up(21, 0.62), win),
      window_(2.95, 3.95, U + 0.75, U + 2.2, up(21, 0.62), win),
      window_(4.85, 5.75, U + 0.85, U + 2.2, up(30, 0.55), { ...win, shut: 0 }),
      window_(6.65, 7.65, U + 0.75, U + 2.2, up(45, 0.72), win),
      window_(8.6, 9.6, U + 0.75, U + 2.2, up(45, 0.72), win),
    ],
  })
  const side = (s) => main.line(zb + s),
    sideR = (s) => main.line(-s)
  wall(k, [w, 0], [w, zb], -0.6, T, {
    ...brick,
    over: 0.26,
    line: sideR,
    top: sideR,
    peaks: [3.8],
    floors: [U - 0.12],
    open: [
      window_(1.4, 2.3, U + 0.75, U + 2.2, up(45, 0.72), { ny: 4, sash: 1 }),
      window_(5.3, 6.2, U + 0.75, U + 2.2, up(37, 0.6), { ny: 4, sash: 1 }),
    ],
  })
  wall(k, [w, zb], [-w, zb], -0.6, T, {
    ...brick,
    over,
    line,
    floors: [U - 0.12],
    open: [
      window_(1.2, 2.2, F + 0.75, F + 2.35, id(17, 0.46), { ny: 4, sash: 1 }),
      door(3.6, 4.5, F, F + 2.1, id(22, 0.4), { m: M.white }),
      window_(5.6, 7.6, F + 0.75, F + 2.35, id(33, 0.5), { nx: 4, ny: 4 }),
      window_(1.2, 2.2, U + 0.75, U + 2.2, up(37, 0.6), { ny: 4, sash: 1 }),
      window_(4.0, 4.8, U + 1.0, U + 2.1, up(54, 0.66), { nx: 1 }),
      window_(7.6, 8.6, U + 0.75, U + 2.2, up(21, 0.62), { ny: 4, sash: 1 }),
    ],
  })
  wall(k, [-w, zb], [-w, 0], -0.6, T, {
    ...brick,
    over: 0.26,
    line: side,
    top: side,
    peaks: [3.8],
    floors: [U - 0.12],
    open: [
      window_(1.2, 2.1, F + 0.75, F + 2.35, id(33, 0.5), { ny: 4, sash: 1 }),
      window_(5.6, 6.5, F + 0.75, F + 2.35, id(8, 0.42), { ny: 4, sash: 1 }),
      window_(1.2, 2.1, U + 0.75, U + 2.2, up(21, 0.62), { ny: 4, sash: 1 }),
      window_(5.6, 6.5, U + 0.75, U + 2.2, up(21, 0.62), { ny: 4, sash: 1 }),
    ],
  })
  k.box(M.white, -w - 0.03, U - 0.2, 0, w + 0.03, U - 0.04, 0.05, 'b', 3)
  k.near(() => {
    for (const s of [-1, 1])
      k.box(M.white, s * w - 0.09 * (s > 0), U - 0.04, 0, s * w + 0.09 * (s < 0), main.yl, 0.03, 'bdu')
  })
  // Outside chimney on the left gable, narrower from the first floor up
  k.box(M.brick, -w - 0.62, -0.6, -4.9, -w, 3.6, -2.7, 'rd', 1.6)
  k.poly(M.brick, [
    [-w - 0.62, 3.6, -2.7],
    [-w, 3.6, -2.7],
    [-w, 4.2, -3.2],
    [-w - 0.5, 4.2, -3.2],
  ])
  k.poly(M.concrete, [
    [-w - 0.62, 3.6, -4.9],
    [-w - 0.62, 3.6, -2.7],
    [-w - 0.5, 4.2, -3.2],
    [-w - 0.5, 4.2, -4.4],
  ])
  k.poly(M.brick, [
    [-w, 3.6, -4.9],
    [-w - 0.62, 3.6, -4.9],
    [-w - 0.5, 4.2, -4.4],
    [-w, 4.2, -4.4],
  ])
  k.box(M.brick, -w - 0.5, 4.2, -4.4, -w, main.yr - 0.1, -3.2, 'rd', 1.6)
  chimney(k, -w - 0.02, -3.8, 0.96, 1.2, main.yr - 0.12, main.yr + 1.15)
  aerial(k, 2.4, main.yr + 0.1, -3.8, 2.6, -0.5)
  // Portico
  const P = 1.55,
    H = F + 2.62
  k.box(M.brick, -1.45, -0.5, 0, 1.45, F - 0.06, P, 'dub', 1.5)
  k.box(M.slab, -1.52, F - 0.08, 0, 1.52, F - 0.01, P + 0.07, 'b')
  for (let i = 0; i < 2; i++)
    k.box(M.slab, -1.1, -0.4, P, 1.1, F - 0.18 - i * 0.17, P + 0.34 + i * 0.32, 'db')
  k.at([0, 0, P + 0.12], [0, 0, -1], [0, 1, 0], () =>
    gable(k, {
      x0: 0,
      x1: P + 0.12,
      z0: -1.45,
      z1: 1.45,
      y: H + 0.22,
      rise: 0.52,
      over: 0.16,
      rake: 0.14,
      ends: 'l',
      gutter: false,
      th: 0.12,
    })
  )
  k.box(M.white, -1.42, H, 0, 1.42, H + 0.24, P, 'b', 1.5)
  k.poly(M.white, [
    [-1.42, H + 0.24, P - 0.02],
    [1.42, H + 0.24, P - 0.02],
    [0, H + 0.24 + 1.42 * 0.52, P - 0.02],
  ])
  k.near(() => {
    for (const s of [-1, 1])
      k.at([s * 1.18, F, P - 0.22], [1, 0, 0], [0, 1, 0], () => {
        k.lathe(
          M.white,
          [
            [0.17, 0],
            [0.17, 0.07],
            [0.125, 0.12],
            [0.13, 0.9],
            [0.105, 2.36],
            [0.105, 2.42],
            [0.17, 2.5],
            [0.17, 2.62],
          ],
          10,
          0.8
        )
      })
    k.box(lamp(LAMP, 0.36, PLAIN, 0xe9d9ae), -0.1, H - 0.42, P * 0.5 - 0.1, 0.1, H - 0.14, P * 0.5 + 0.1)
    k.bar(M.black, [0, H - 0.14, P * 0.5], [0, H, P * 0.5], 0.02, 0.02)
    k.light([0, H - 0.3, P * 0.5], LAMP, { h: 0.36, reach: 5.5, power: 4.2, halo: 0.8 })
  })
  path(k, 0, P + 0.7, 1.3)
  // Garage wing, set back
  const g0 = w,
    g1 = w + 3.9,
    gz = -1.6,
    gb = -7.0,
    gT = 2.75,
    gg = gable(k, {
      x0: g0,
      x1: g1,
      z0: gb,
      z1: gz,
      y: gT,
      rise: 0.5,
      over: 0.35,
      rake: 0.25,
      ends: 'r',
      pipes: [0, 1],
    })
  wall(k, [g0, gz], [g1, gz], -0.6, gT, {
    m: M.brick,
    over: 0.35,
    line: () => gg.yl,
    open: [garage(0.55, 3.35, 0.02, 2.22, { id: 46, h: 0.7 })],
  })
  wall(k, [g1, gz], [g1, gb], -0.6, gT, {
    m: M.brick,
    over: 0.23,
    line: (s) => gg.line(gz - s),
    top: (s) => gg.line(gz - s),
    peaks: [(gz - gb) / 2],
    upper: { y: gT - 0.05, m: M.wall },
    open: [window_(2.2, 3.2, 1.1, 2.1, { floor: 0, id: 46, h: 0.7 }, {})],
  })
  wall(k, [g1, gb], [g0, gb], -0.6, gT, { m: M.brick, over: 0.35, line: () => gg.yl })
  k.near(() => {
    k.box(M.black, (g0 + g1) / 2 - 0.06, gT - 0.34, gz, (g0 + g1) / 2 + 0.06, gT - 0.16, gz + 0.05, 'b')
    k.box(
      lamp(LAMP, 0.44, PLAIN, 0xe9d9ae),
      (g0 + g1) / 2 - 0.07,
      gT - 0.36,
      gz + 0.05,
      (g0 + g1) / 2 + 0.07,
      gT - 0.2,
      gz + 0.17,
      'b'
    )
    k.light([(g0 + g1) / 2, gT - 0.32, gz + 0.3], LAMP, { h: 0.44, reach: 5, power: 3, halo: 0.6 })
  })
  path(k, (g0 + g1) / 2, gz, 3.2, 'drive')
  // Foundation planting
  for (const [x, s] of [
    [-4.6, 1],
    [-3.6, 0.8],
    [-2.5, 0.95],
    [2.5, 0.95],
    [3.6, 0.8],
    [4.7, 1.05],
  ])
    clump(
      k,
      x,
      0.42 * s,
      0.62,
      0.58 * s,
      0.6 * s,
      k.far ? 0 : 11,
      round(x * 7) + 60,
      paint(M.leaf, x % 2 ? 0x566437 : 0x4c5a34),
      0.9
    )
}
// Cape Cod: a steep roof with two dormers, a door in the middle, shutters, a chimney through the ridge
function cape(k) {
  const F = 0.42,
    T = 2.95,
    r = 0.98,
    w = 4.9,
    zb = -7.2,
    id = (n, h) => ({ floor: F, id: n, h }),
    over = 0.3,
    win = { ny: 4, sash: 1, shut: 0.34 },
    main = gable(k, { x0: -w, x1: w, z0: zb, z1: 0, y: T, rise: r, over, rake: 0.22, pipes: [1, 1] }),
    line = () => main.yl,
    L = (s) => main.line(zb + s),
    R = (s) => main.line(-s)
  wall(k, [-w, 0], [w, 0], -0.6, T, {
    base: { y: 0.22, m: M.concrete },
    over,
    line,
    open: [
      window_(0.95, 1.85, F + 0.72, F + 2.12, id(16, 0.44), win),
      window_(2.85, 3.75, F + 0.72, F + 2.12, id(16, 0.44), win),
      door(4.42, 5.38, F, F + 2.08, id(14, 0.38), { lamp: 0.38 }),
      window_(6.05, 6.95, F + 0.72, F + 2.12, id(27, 0.52), win),
      window_(7.95, 8.85, F + 0.72, F + 2.12, id(27, 0.52), win),
    ],
  })
  wall(k, [w, 0], [w, zb], -0.6, T, {
    base: { y: 0.22, m: M.concrete },
    over: 0.2,
    line: R,
    top: R,
    peaks: [3.6],
    open: [
      window_(1.2, 2.1, F + 0.72, F + 2.12, id(27, 0.52), { ny: 4, sash: 1 }),
      window_(5.0, 5.9, F + 0.72, F + 2.12, id(9, 0.6), { ny: 4, sash: 1 }),
      window_(3.1, 4.1, 3.9, 5.2, { floor: 3.2, id: 37, h: 0.68 }, { ny: 4, sash: 1 }),
    ],
  })
  wall(k, [w, zb], [-w, zb], -0.6, T, {
    base: { y: 0.22, m: M.concrete },
    over,
    line,
    open: [
      window_(1.0, 2.0, F + 0.72, F + 2.12, id(9, 0.6), { ny: 4, sash: 1 }),
      door(3.4, 4.3, F, F + 2.06, id(22, 0.4), { m: M.white }),
      window_(5.6, 7.4, F + 0.9, F + 2.12, id(33, 0.5), { nx: 4 }),
    ],
  })
  wall(k, [-w, zb], [-w, 0], -0.6, T, {
    base: { y: 0.22, m: M.concrete },
    over: 0.2,
    line: L,
    top: L,
    peaks: [3.6],
    open: [
      window_(1.2, 2.1, F + 0.72, F + 2.12, id(33, 0.5), { ny: 4, sash: 1 }),
      window_(5.1, 6.0, F + 0.72, F + 2.12, id(16, 0.44), { ny: 4, sash: 1 }),
      window_(3.1, 4.1, 3.9, 5.2, { floor: 3.2, id: 45, h: 0.74 }, { ny: 4, sash: 1 }),
    ],
  })
  for (const [x, n, h] of [
    [-2.6, 45, 0.74],
    [2.6, 37, 0.68],
  ])
    dormer(k, x, -0.75, 1.6, T + 0.62, T + 2.05, 0.85, 2.4, { floor: 3.2, id: n, h })
  chimney(k, 0.5, -4.1, 1.25, 0.75, T + 2, main.yr + 1.05)
  aerial(k, -1.8, main.yr + 0.1, -3.6, 2.3, 0.9)
  k.near(() => {
    for (let i = 0; i < 2; i++)
      k.box(
        M.brick,
        -0.95 - i * 0.12,
        -0.4,
        0,
        0.95 + i * 0.12,
        F - 0.04 - i * 0.19,
        1.05 + i * 0.32,
        'db',
        1.2
      )
  })
  path(k, 0, 1.4, 1.1)
  path(k, w + 2.2, 0, 2.9, 'drive')
  for (const [x, s] of [
    [-4.3, 0.9],
    [-3.2, 0.7],
    [-2.0, 0.85],
    [2.0, 0.85],
    [3.2, 0.7],
    [4.4, 0.95],
  ])
    clump(
      k,
      x,
      0.38 * s,
      0.58,
      0.55 * s,
      0.52 * s,
      k.far ? 0 : 10,
      round(x * 9) + 80,
      paint(M.leaf, [0x5b6838, 0x66703f][round(abs(x)) % 2]),
      0.9
    )
}

// ---- Motor cars ----
// A body is a skin over cross-sections along its length. Each half section runs from the sill over the flank and the wing to the middle
// of the bonnet. `line` tables: position along the car (nose +) against a measure, joined by a smooth curve.
const curve = (t) => {
  // monotone cubic through [z,v] pairs, falling z
  const n = t.length,
    d = [],
    m = []
  for (let i = 0; i < n - 1; i++) d.push((t[i + 1][1] - t[i][1]) / (t[i + 1][0] - t[i][0]))
  for (let i = 0; i < n; i++)
    m.push(
      i === 0
        ? d[0]
        : i === n - 1
          ? d[n - 2]
          : d[i - 1] * d[i] <= 0
            ? 0
            : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i])
    )
  return (z) => {
    if (z >= t[0][0]) return t[0][1]
    if (z <= t[n - 1][0]) return t[n - 1][1]
    let i = 0
    while (z < t[i + 1][0]) i++
    const h = t[i + 1][0] - t[i][0],
      s = (z - t[i][0]) / h,
      u = 1 - s
    return (
      t[i][1] * (1 + 2 * s) * u * u +
      m[i] * h * s * u * u +
      t[i + 1][1] * s * s * (3 - 2 * s) -
      m[i + 1] * h * s * s * u
    )
  }
}
const BODY = mat(ENAMEL, 0xffffff, { t: 1, g: 0.86 }),
  TOP = mat(ENAMEL, 0xffffff, { t: 2, g: 0.86 }),
  IVORY = mat(ENAMEL, 0xe8e0cc, { g: 0.8 }),
  RED = mat(ENAMEL, 0x8c1610, { g: 0.9, e: hex(0xff2a14) }),
  AMBER = mat(ENAMEL, 0xc47a22, { g: 0.9 }),
  SEAL = mat(PLAIN, 0x0d0d0d, { g: 0.3 }),
  DULL = mat(PLAIN, 0x9a9a95, { g: 0.3 })
function wheel(k, x, y, z, r = 0.36, o = {}) {
  const s = x > 0 ? 1 : -1,
    w = o.w ?? 0.1,
    wall = o.plain ? M.rubber : mat(PLAIN, 0xd8d2c2, { g: 0.25 })
  k.at([x, y, z], [0, 0, -s], [s, 0, 0], () => {
    if (k.far)
      return k.poly(
        M.rubber,
        Array.from({ length: 7 }, (_, i) => [sin((i / 7) * TAU) * r, w * 0.6, cos((i / 7) * TAU) * r])
      )
    k.lathe(
      (j) => [M.rubber, M.rubber, wall, o.rim ?? BODY, M.chrome, M.chrome][j],
      [
        [r, -w * 0.6],
        [r, w * 0.5],
        [r * 0.86, w * 0.86],
        [r * 0.64, w * 0.84],
        [r * 0.58, w * 0.5],
        [r * 0.4, w * 0.8],
        [0.001, w * 1.05],
      ],
      o.n ?? 15,
      0.75
    )
  })
}
// Bent bar of a bumper round the front or back. half: list of [x,z] from the middle outwards
function bumper(k, half, y, h, d, m = M.chrome) {
  const p = [
      ...half
        .slice(1)
        .reverse()
        .map(([x, z]) => [-x, z]),
      ...half,
    ],
    n = p.length,
    way = half[0][1] > 0 ? 1 : -1
  const out = (i) => {
    const a = p[max(0, i - 1)],
      b = p[min(n - 1, i + 1)],
      l = hypot(b[0] - a[0], b[1] - a[1])
    return [(-(b[1] - a[1]) / l) * way, ((b[0] - a[0]) / l) * way]
  }
  const prof = [
    [0, -0.5],
    [0.7, -0.42],
    [1, -0.1],
    [0.86, 0.22],
    [0.3, 0.48],
    [0, 0.5],
  ]
  const rows = prof.map(([u, v]) =>
    p.map(([x, z], i) => {
      const o = out(i)
      return [x + o[0] * u * d, y + v * h, z + o[1] * u * d]
    })
  )
  if (way < 0) for (const r of rows) r.reverse()
  k.round(0.8, () => k.loft(m, rows))
}
function motorcar(k, c) {
  k.loose([0.009, 0.042, 0.13][k.level], () => body(k, c))
}
function body(k, c) {
  const L = Object.fromEntries(
      Object.entries(c.line).map(([n, t]) => [n, typeof t === 'number' ? () => t : curve(t)])
    ),
    [z1, z0] = [c.nose, c.tail],
    axles = c.axles,
    R = c.wheel ?? 0.36,
    arch = R + 0.075,
    n = k.far ? 5 : 13
  // Stations: even ones, and round each wheel arch one for every 15 degrees, upright below the axle
  let Z = []
  if (!k.far)
    for (const a of axles)
      for (const f of [
        1.0002, 0.9995, 0.94, 0.78, 0.55, 0.28, 0, -0.28, -0.55, -0.78, -0.94, -0.9995, -1.0002,
      ])
        Z.push(a + arch * f)
  for (let i = 0; i <= n; i++) {
    const z = mix(z1, z0, i / n)
    if (i === 0 || i === n || Z.every((q) => abs(q - z) > 0.11)) Z.push(z)
  }
  Z.sort((a, b) => b - a)
  const lift = (z) => {
    let y = 0
    if (k.far) return 0
    axles.forEach((a, i) => {
      const d = abs(z - a)
      if (d < arch) y = max(y, min(R + sqrt(arch * arch - d * d), (i && c.skirt) || 9))
    })
    return y
  }
  const corner = (q, i, f) => {
    const [a, p, b] = [q[i - 1], q[i], q[i + 1]],
      u = [mix(p[0], a[0], f), mix(p[1], a[1], f)],
      v = [mix(p[0], b[0], f), mix(p[1], b[1], f)]
    return [u, [(u[0] + 2 * p[0] + v[0]) / 4, (u[1] + 2 * p[1] + v[1]) / 4], v]
  }
  const section = (z) => {
    const w = L.w(z),
      s = c.sill ?? 0.25,
      b = L.belt(z),
      f = L.wing(z),
      d = L.deck(z),
      a = lift(z),
      low = max(s, a),
      y2 = max(0.46, a + 0.012),
      y3 = max(mix(0.46, b, 0.52), a + 0.03),
      in_ = c.shelf ?? 0.24,
      r = c.crown ?? 0.035
    const q = [
      [w - 0.16, low],
      [w - 0.05, low],
      [w, y2],
      [w + 0.004, y3],
      [w - 0.03, b],
      [w - 0.085, max(f, b + 0.012)],
      [w - 0.15, max(d, f - 0.05 * (f - d > 0.06))],
      [w - in_ - 0.05, d],
      [w * 0.36, d + r],
      [0, d + r + 0.012],
    ]
    if (k.far) return q
    const g = corner(q, 5, 0.42),
      i = corner(q, 6, 0.42),
      j = corner(q, 4, 0.35),
      l = corner(q, 7, 0.38)
    return [q[0], q[1], q[2], q[3], j[0], j[2], ...g, i[0], i[2], l[0], l[2], q[8], q[9]]
  }
  // Both ends curve in, so that no edge is a knife
  if (c.open) {
    for (const z of c.open) Z.push(z + 1e-4, z - 1e-4)
    Z.sort((a, b) => b - a)
    Z = Z.filter((z, i) => c.open.some((q) => abs(q - z) < 0.001) || c.open.every((q) => abs(q - z) > 0.05))
  }
  const secs = Z.map(section),
    W = secs[0].length,
    bow = c.bow ?? 0.09,
    tuck = (z, d, f) => {
      const q = section(z),
        m = (q[1][1] + q[W - 1][1]) / 2
      return [z + d, q.map(([x, y]) => [x * f, m + (y - m) * (f - 0.01)])]
    }
  k.near(() => {
    const ends = [
      [0.5, 0.985],
      [0.87, 0.95],
      [1, 0.905],
    ]
    for (const [u, f] of c.prow ?? ends) {
      const a = tuck(z1, c.prow ? u : bow * u, f)
      Z.unshift(a[0])
      secs.unshift(a[1])
    }
    for (const [u, f] of ends) {
      const b = tuck(z0, -bow * u, f)
      Z.push(b[0])
      secs.push(b[1])
    }
  })
  const two = c.two ?? 0,
    skin =
      c.skin ??
      ((row, z) =>
        row === 0
          ? SEAL
          : (k.far ? row > 1 && row < 4 : row > 2 && row < two) &&
              two &&
              z < (c.flash ?? 0.5) &&
              z > z0 + 0.12
            ? TOP
            : BODY)
  for (const s of [1, -1])
    k.round(0.75, () => {
      const rows = Array.from({ length: W }, (_, j) => Z.map((z, i) => [secs[i][j][0] * s, secs[i][j][1], z]))
      if (s < 0) for (const r of rows) r.reverse()
      const paint_ = (j, i) => {
        const q = s < 0 ? Z.length - 2 - i : i,
          z = (Z[q] + Z[q + 1]) / 2
        return c.open && j >= (k.far ? 7 : 12) && z < c.open[0] && z > c.open[1] ? null : skin(j, z)
      }
      if (k.far) k.loft(paint_, rows)
      else {
        k.loft(paint_, rows.slice(0, 5))
        k.loft((j, i) => paint_(j + 4, i), rows.slice(4))
      } // only the flank needs the many columns round the wheels
    })
  // Nose and tail panels, floor
  const cap = (sec, z, s, m) => {
    const e = sec.slice(1)
    for (let i = 0; i < e.length - 1; i++) {
      const p = [
        [-e[i][0], e[i][1], z],
        [e[i][0], e[i][1], z],
        [e[i + 1][0], e[i + 1][1], z],
        [-e[i + 1][0], e[i + 1][1], z],
      ]
      if (e[i + 1][1] - e[i][1] > 0.001)
        k.poly(k.far && (e[i + 1][1] + e[i][1]) / 2 < 0.56 ? DULL : m, s > 0 ? p : p.reverse())
    }
  } // from afar the bumper is a pale band
  cap(secs[0], Z[0], 1, c.face ?? BODY)
  cap(secs.at(-1), Z.at(-1), -1, c.rear ?? BODY)
  k.near(() =>
    k.poly(M.black, [
      [-0.8, 0.24, z0 + 0.1],
      [0.8, 0.24, z0 + 0.1],
      [0.8, 0.24, z1 - 0.1],
      [-0.8, 0.24, z1 - 0.1],
    ])
  )
  for (const a of axles)
    for (const s of [1, -1])
      wheel(k, s * (L.w(a) - (c.skirt && a === axles[1] ? 0.17 : 0.1)), R, a, R, c.tyre)
  if (!k.far)
    for (const a of axles) k.box(M.black, -L.w(a) + 0.2, 0.3, a - arch, L.w(a) - 0.2, 0.75, a + arch, 'ud')
  // Height of the skin at x, z, for whatever sits on it
  const on = (x, z) => {
    const q = section(z)
    x = abs(x)
    for (let i = W - 1; i > 4; i--)
      if (q[i - 1][0] >= x)
        return mix(q[i][1], q[i - 1][1], clamp((x - q[i][0]) / (q[i - 1][0] - q[i][0] || 1)))
    return q[4][1]
  }
  c.trim?.(k, { L, z0, z1, section, on })
}
// A bright bead lying on the skin from za to zb at x, slim at both ends
function bead(k, on, c, za, zb, w = 0.016, h = 0.02, n = 6, m = M.chrome) {
  const rows = Array.from({ length: n + 1 }, (_, i) => {
    const z = mix(za, zb, i / n),
      f = 0.35 + 0.65 * sin(PI * clamp((i / n) * 0.9 + 0.08))
    return [-1, -0.55, 0.55, 1].map((u) => {
      const x = c + u * w * f
      return [x, on(x, z) + (abs(u) < 1 ? h * f : -0.004), z]
    })
  })
  k.round(0.9, () => k.loft(m, rows))
}
// Cabin: a ring at the belt, a ring under the roof, glass and posts between. Half rings run from the middle of the windscreen round to
// the middle of the rear window, [x,z]. what: one letter a span, g glass, p post in roof colour, c chrome, b body
function cabin(k, { low, high, y, Y, what, roof = TOP, crown = 0.075 }) {
  const at = (y, z) => (typeof y === 'function' ? y(z) : y),
    ring = (h, y) => [
      ...h.map(([x, z]) => [x, at(y, z), z]),
      ...h
        .slice(0, -1)
        .reverse()
        .map(([x, z]) => [-x, at(y, z), z]),
    ]
  const n = low.length - 1,
    N = 2 * n,
    a = ring(low, y),
    b = ring(high, Y),
    kind = (i) => what[i < n ? i : N - 1 - i],
    m = { g: M.glass, p: roof, c: M.chrome, b: BODY }
  k.round(0.5, () => k.loft((j, i) => m[kind(i)], [a, b]))
  const cx = high.reduce((s, p) => s + p[1], 0) / high.length,
    shrink = (f, h) =>
      ring(
        high.map(([x, z]) => [x * f, cx + (z - cx) * f]),
        h
      ),
    lip = (y) =>
      ring(
        high.map(([x, z]) => [x + 0.012, z + (z > cx ? 0.015 : -0.015)]),
        y
      )
  k.round(0.9, () =>
    k.loft(roof, [
      lip(Y - 0.012),
      lip(Y + 0.02),
      shrink(0.86, Y + crown * 0.75),
      shrink(0.45, Y + crown),
      shrink(0.0, Y + crown + 0.008),
    ])
  )
  k.near(() => {
    // bright strips round the glass
    k.tube(
      M.chrome,
      a.slice(0, -1).map((p) => [p[0] * 1.006, p[1] + 0.008, p[2] * 1.004]),
      0.013,
      3,
      true
    )
    for (let i = 1; i < N; i++)
      if ((kind(i) === 'g') !== (kind(i - 1) === 'g')) k.bar(M.chrome, a[i], b[i], 0.02, 0.02, 'du')
  })
}
const plate = (k, x, y, z, s) =>
  k.at([x, y, z], [s, 0, 0], [0, 1, 0], () => board(k, 'plate', 0, 0, 0.34, 0.16, 0.012, 0xd8c98e, 0x22303c))
// A painted board with lettering in the current frame, its face to +z: middle x, y, size w, h. h in o: it glows from that hour
function board(k, name, x, y, w, h, z, c = 0xe8e0cc, ink = 0x7a2a20, o = {}) {
  const s = SIGNS[name].at,
    asp = (s.full / s.tall) * (o.wide ?? 1),
    fit = min(w / asp, h),
    tw = fit * asp,
    m = mat(SIGN, c, {
      w: SIGNS[name][1] + (o.cut ? 32 : (o.wall ?? 0)),
      e: hex(ink),
      h: o.h ?? 0,
      g: o.g ?? 0.35,
      t: o.t ?? 0,
    })
  const u = (v) => mix(s.u0, s.u1, (v + tw / 2) / tw),
    v = (q) => mix(s.v0, s.v1, (q + fit / 2) / fit)
  const q = mat(PLAIN, c, {
      h: o.h ?? 0,
      e: o.h ? hex(c).map((v) => v * 0.62) : [0, 0, 0],
      g: 0.35,
      t: o.t ?? 0,
    }),
    f = (a, b, A, B) =>
      A - a > 0.004 &&
      B - b > 0.004 &&
      (o.wall
        ? daub(
            k,
            c,
            [
              [a, b, z],
              [A, b, z],
              [A, B, z],
              [a, B, z],
            ],
            o.wall
          )
        : k.poly(q, [
            [a, b, z],
            [A, b, z],
            [A, B, z],
            [a, B, z],
          ]))
  if (k.far && !o.far) return o.cut || f(x - w / 2, y - h / 2, x + w / 2, y + h / 2)
  k.poly(
    m,
    [
      [x - tw / 2, y - fit / 2, z],
      [x + tw / 2, y - fit / 2, z],
      [x + tw / 2, y + fit / 2, z],
      [x - tw / 2, y + fit / 2, z],
    ],
    [
      [u(-tw / 2), v(-fit / 2)],
      [u(tw / 2), v(-fit / 2)],
      [u(tw / 2), v(fit / 2)],
      [u(-tw / 2), v(fit / 2)],
    ]
  )
  if (o.cut) return
  f(x - w / 2, y - h / 2, x - tw / 2, y + h / 2)
  f(x + tw / 2, y - h / 2, x + w / 2, y + h / 2)
  f(x - tw / 2, y - h / 2, x + tw / 2, y - fit / 2)
  f(x - tw / 2, y + fit / 2, x + tw / 2, y + h / 2)
}
// A patch of old paint on brick. wall: 8 on red brick, 16 on pale
const daub = (k, c, p, wall = 8) =>
  k.poly(
    mat(SIGN, c, { w: wall }),
    p,
    p.map(() => [0.97, 0.0625])
  )
// Painted advertising on a side wall: a field with a rim, lines of [sign, middle x, middle y, width, height, ink]
function mural(k, x, y, w, h, c, rim, lines, wall = 8, extra) {
  const z = 0.012,
    r = (c, a, b, A, B, z) => {
      const n = k.far ? 2 : max(1, ceil((A - a) / 3))
      for (let i = 0; i < n; i++)
        daub(
          k,
          c,
          [
            [mix(a, A, i / n), b, z],
            [mix(a, A, (i + 1) / n), b, z],
            [mix(a, A, (i + 1) / n), B, z],
            [mix(a, A, i / n), B, z],
          ],
          wall
        )
    },
    X = x - w / 2,
    Y = y - h / 2
  r(rim, X - 0.16, Y - 0.16, X + w + 0.16, Y + h + 0.16, z)
  r(c, X, Y, X + w, Y + h, z + 0.012)
  for (const [n, a, b, W, H, ink] of lines)
    board(k, n, x + a, y + b, W, H, z + 0.024, c, ink, { wall, far: 1 })
  extra?.((c, p) =>
    daub(
      k,
      c,
      p.map(([a, b]) => [x + a, y + b, z + 0.036]),
      wall
    )
  )
}
// Round lamps in bright rims, looking along z (s=1 forward, -1 back)
function eyes(k, list, z, r, m, s = 1, deep = 0.05) {
  for (const [x, y] of list)
    k.at([x, y, z], [s, 0, 0], [0, 0, s], () =>
      k.lathe(
        (j) => (j < 2 ? M.chrome : m),
        [
          [r * 1.22, -0.04],
          [r * 1.18, deep * 0.8],
          [r, deep * 0.5],
          [0.001, deep * 1.15],
        ],
        k.far ? 5 : 9,
        1.1
      )
    )
}

const LENS = mat(ENAMEL, 0xd9dcd2, { g: 0.95 }),
  LENS_ON = mat(ENAMEL, 0xf4eed8, { g: 0.95, e: hex(0xffe6b8), h: 0.3 }),
  RED_ON = { ...RED, h: 0.3 }
// A strip that follows the flank: height Y(z), from za back to zb
function strip(k, L, s, Y, za, zb, h, m, out = 0.012, n = 12) {
  const p = Array.from({ length: n + 1 }, (_, i) => {
      const z = mix(za, zb, i / n)
      return [s * (L.w(z) + out), Y(z), z]
    }),
    r = [
      p,
      p.map((q) => [q[0], q[1] + h, q[2]]),
      p.map((q) => [q[0] - s * (out + 0.02), q[1] + h + 0.006, q[2]]),
    ]
  if (s < 0) r.forEach((q) => q.reverse())
  k.loft(m, r)
}
const slit = (k, L, s, z, y, Y) => {
  const x = s * (L.w(z) + 0.007),
    q = [
      [x, y, z + 0.005],
      [x, y, z - 0.005],
      [x - s * 0.03, Y, z - 0.005],
      [x - s * 0.03, Y, z + 0.005],
    ]
  k.poly(SEAL, s > 0 ? q : q.reverse())
}
// Saloon with fins: two-tone flank, bright spear, wraparound windscreen
function saloon(k, lit = false) {
  const E = lit ? LENS_ON : LENS,
    T = lit ? RED_ON : RED
  motorcar(k, {
    nose: 2.6,
    tail: -2.62,
    axles: [1.62, -1.5],
    two: 7,
    flash: 0.55,
    face: SEAL,
    skirt: 0.43,
    line: {
      w: [
        [2.6, 0.87],
        [2.3, 0.945],
        [1.4, 0.975],
        [0, 0.985],
        [-1.5, 0.975],
        [-2.3, 0.93],
        [-2.62, 0.89],
      ],
      belt: [
        [2.6, 0.79],
        [2.0, 0.86],
        [0.8, 0.9],
        [-0.6, 0.9],
        [-1.6, 0.93],
        [-2.62, 0.95],
      ],
      wing: [
        [2.6, 0.865],
        [2.35, 0.93],
        [1.6, 0.94],
        [0.6, 0.93],
        [-0.5, 0.93],
        [-1.2, 0.99],
        [-2.0, 1.14],
        [-2.45, 1.245],
        [-2.62, 1.26],
      ],
      deck: [
        [2.6, 0.8],
        [2.35, 0.88],
        [1.7, 0.94],
        [0.9, 0.975],
        [-1.0, 0.965],
        [-1.9, 0.935],
        [-2.4, 0.87],
        [-2.62, 0.8],
      ],
    },
    trim(k, { L, on }) {
      cabin(k, {
        y: 0.965,
        Y: 1.42,
        crown: 0.095,
        what: 'gpggpg',
        low: [
          [0, 1.1],
          [0.7, 0.9],
          [0.8, 0.66],
          [0.815, -0.34],
          [0.8, -0.92],
          [0.7, -1.22],
          [0, -1.4],
        ],
        high: [
          [0, 0.4],
          [0.55, 0.33],
          [0.615, 0.16],
          [0.625, -0.36],
          [0.61, -0.8],
          [0.55, -0.95],
          [0, -1.03],
        ],
      })
      if (k.far) {
        for (const s of [1, -1]) k.box(T, s * 0.8 - 0.08, 0.86, -2.66, s * 0.8 + 0.08, 1.14, -2.62, 'flrud')
        return
      }
      // Grille: a dark mouth with bright bars, between twin lamps under brows
      for (let i = 0; i < 4; i++)
        k.box(M.chrome, -0.5, 0.44 + i * 0.075, 2.68, 0.5, 0.462 + i * 0.075, 2.745, 'b')
      for (let i = 0; i < 9; i++)
        k.box(M.chrome, -0.44 + i * 0.11 - 0.006, 0.44, 2.68, -0.44 + i * 0.11 + 0.006, 0.7, 2.725, 'bdu')
      bumper(
        k,
        [
          [0, 2.705],
          [0.46, 2.7],
          [0.77, 2.655],
          [0.905, 2.52],
          [0.94, 2.32],
        ],
        0.742,
        0.026,
        0.085
      )
      k.box(M.chrome, -0.54, 0.4, 2.66, -0.5, 0.75, 2.75, 'b')
      k.box(M.chrome, 0.5, 0.4, 2.66, 0.54, 0.75, 2.75, 'b')
      eyes(
        k,
        [
          [-0.745, 0.61],
          [-0.59, 0.61],
          [0.59, 0.61],
          [0.745, 0.61],
        ],
        2.69,
        0.066,
        E
      )
      eyes(
        k,
        [
          [-0.67, 0.455],
          [0.67, 0.455],
        ],
        2.69,
        0.04,
        AMBER
      )
      bumper(
        k,
        [
          [0, 2.7],
          [0.46, 2.695],
          [0.76, 2.65],
          [0.9, 2.52],
          [0.935, 2.3],
        ],
        0.8,
        0.115,
        0.075,
        BODY
      )
      if (lit) for (const s of [-0.68, 0.68]) k.light([s, 0.61, 2.72], 0xffe2b0, { h: 0.3, halo: 0.9 })
      if (lit) for (const s of [-0.8, 0.8]) k.light([s, 1.0, -2.72], 0xff2a14, { h: 0.3, halo: 0.4 })
      bumper(
        k,
        [
          [0, 2.82],
          [0.45, 2.81],
          [0.8, 2.73],
          [0.95, 2.56],
          [1.0, 2.12],
        ],
        0.36,
        0.15,
        0.09
      )
      for (const s of [-1, 1])
        k.at([s * 0.3, 0.4, 2.86], [1, 0, 0], [0, 0, 1], () =>
          k.lathe(
            M.chrome,
            [
              [0.085, 0],
              [0.075, 0.05],
              [0.04, 0.1],
              [0.001, 0.125],
            ],
            8,
            2
          )
        )
      bumper(
        k,
        [
          [0, -2.77],
          [0.45, -2.77],
          [0.8, -2.71],
          [0.95, -2.55],
          [1.0, -2.15],
        ],
        0.4,
        0.17,
        0.09
      )
      // Tail: tall lamps in the fins, bright band with the number plate
      eyes(
        k,
        [
          [-0.755, 1.05],
          [0.755, 1.05],
          [-0.755, 0.88],
          [0.755, 0.88],
        ],
        -2.7,
        0.062,
        T,
        -1,
        0.09
      )
      k.box(M.chrome, -0.76, 0.6, -2.745, 0.76, 0.625, -2.68, 'f')
      k.box(M.chrome, -0.76, 0.745, -2.745, 0.76, 0.77, -2.68, 'f')
      k.box(M.rib, -0.76, 0.625, -2.725, 0.76, 0.745, -2.68, 'fdulr')
      plate(k, 0, 0.685, -2.74, -1)
      // Spear, doors, handles, mirrors, wipers, mascot
      for (const s of [1, -1]) {
        strip(k, L, s, (z) => mix(0.46, L.belt(z), 0.52) - 0.005, 2.35, -2.45, 0.024, M.chrome)
        strip(k, L, s, () => 0.452, 0.55, -2.4, 0.018, M.chrome)
        strip(k, L, s, () => 0.262, 1.1, -0.98, 0.05, M.chrome, -0.035)
        slit(k, L, s, 0.74, 0.29, 0.9)
        slit(k, L, s, -0.36, 0.29, 0.9)
        slit(k, L, s, -1.02, 0.8, 0.92)
        for (const z of [-0.2, -0.88])
          k.rod(
            M.chrome,
            [s * (L.w(z) + 0.026), 0.785, z + 0.075],
            [s * (L.w(z) + 0.026), 0.785, z - 0.075],
            0.014,
            5
          )
        k.at([s * 0.93, 1.03, 0.74], [1, 0, 0], [0, 0, 1], () =>
          k.lathe(
            M.chrome,
            [
              [0.001, -0.012],
              [0.052, -0.006],
              [0.058, 0.012],
              [0.03, 0.045],
              [0.001, 0.055],
            ],
            8,
            1
          )
        )
        k.rod(M.chrome, [s * 0.88, 0.93, 0.72], [s * 0.93, 0.985, 0.74], 0.009, 3)
        k.bar(M.black, [s * 0.14, 1.005, 1.075], [s * 0.44, 1.115, 0.93], 0.012, 0.012)
        0
      }
      bead(k, on, 0, 2.48, 1.35, 0.02, 0.018, 8)
      k.rod(M.zinc, [0.86, 0.95, 1.25], [0.9, 1.75, 1.05], 0.006, 3)
    },
  })
}

// ---- Street furniture and gardens ----
// Street trees: a trunk that forks, a crown of several leafy lobes
function broadleaf(k, shape) {
  const H = shape ? 7.6 : 8.8,
    m = paint(M.leaf, shape ? 0x66713d : 0x586a3b)
  k.bare = k.far
  k.keep(() => k.rod(M.bark, [0, -0.5, 0], [0.06, k.far ? 4 : 2.3, 0.04], 0.21, k.far ? 3 : 7, 0.15))
  const lobes = shape
    ? [
        [0, 4.9, 0, 2.3, 1.7],
        [1.6, 4.5, 0.5, 1.7, 1.1],
        [-1.7, 4.7, -0.4, 1.7, 1.2],
        [0.3, 4.4, 1.6, 1.7, 1.1],
        [-0.3, 4.5, -1.6, 1.7, 1.1],
        [0.4, 6.0, 0.2, 1.7, 1.3],
      ]
    : [
        [0, 5.9, 0, 2.3, 1.9],
        [1.6, 4.9, 0.6, 1.8, 1.5],
        [-1.6, 5.2, 0.5, 1.8, 1.5],
        [0.3, 5.0, -1.7, 1.8, 1.4],
        [-0.5, 4.6, 1.6, 1.7, 1.3],
        [0.7, 7.1, -0.3, 1.6, 1.3],
        [-0.8, 6.9, 0.3, 1.5, 1.3],
      ]
  if (k.far) {
    // from afar three solid lobes make the same outline
    const far = shape
      ? [
          [-0.6, 4.9, 0.3, 3.4, 2.0],
          [1.6, 4.8, -0.4, 2.6, 1.8],
          [0.4, 6.2, 0.1, 2.5, 1.7],
        ]
      : [
          [-0.8, 5.1, 0.3, 3.2, 2.3],
          [1.4, 5.1, -0.3, 2.8, 2.1],
          [0.1, 7.1, 0, 2.6, 2.1],
        ]
    far.forEach(([x, y, z, r, h], i) =>
      k.at([x, y, z], [cos(i * 2), 0, sin(i * 2)], [0, 1, 0], () =>
        k.round(1.5, () =>
          k.loft(
            {
              ...m,
              k: HEDGE,
              c: m.c.map((v, a) => v * (shape ? [0.9, 0.97, 0.88] : [1.0, 1.0, 0.92])[a] * [1, 0.9, 1.08][i]),
            },
            [
              [0, -h],
              [r, -h * 0.22],
              [r * 0.8, h * 0.55],
              [0, h],
            ].map(([a, b]) =>
              Array.from({ length: 6 }, (_, j) => [sin((j / 5) * TAU) * a, b, cos((j / 5) * TAU) * a])
            )
          )
        )
      )
    )
    return
  }
  for (const [x, y, z] of lobes)
    k.rod(M.bark, [0.05, 2.1, 0.03], [x * 0.72, y - 0.3, z * 0.72], 0.1, 4, 0.035)
  lobes.forEach(([x, y, z, r, h], i) =>
    clump(
      k,
      x,
      y,
      z,
      r,
      h,
      26,
      shape * 40 + i,
      paint(m, [0x59673a, 0x626f3f, 0x525f37][(i + shape) % 3]),
      0.8,
      [0, H * 0.52, 0]
    )
  )
}
const maple = (k) => broadleaf(k, 0),
  elm = (k) => broadleaf(k, 1)
function fir(k) {
  const m = paint(M.leaf, 0x3f5238)
  k.bare = k.far
  k.keep(() => k.rod(M.bark, [0, -0.5, 0], [0, 1.4, 0], 0.17, k.far ? 3 : 6, 0.13))
  if (k.far) {
    for (const [y, r, t] of [
      [1.0, 2.05, 4.2],
      [3.0, 1.55, 6.0],
      [4.9, 1.05, 7.9],
    ])
      k.round(1.5, () =>
        k.loft(
          { ...m, k: HEDGE, c: m.c.map((v, a) => v * [0.8, 0.76, 0.62][a]) },
          [
            [0.35, y + 0.35],
            [r * 1.06, y],
            [0, t],
          ].map(([a, b]) =>
            Array.from({ length: 7 }, (_, j) => [sin((j / 6) * TAU + y) * a, b, cos((j / 6) * TAU + y) * a])
          )
        )
      )
    return
  }
  k.lathe(
    { ...m, k: HEDGE, c: m.c.map((v) => v * 0.6) },
    [
      [0.6, 0.9],
      [1.1, 1.3],
      [0.75, 4],
      [0.05, 7.9],
    ],
    7,
    3
  )
  const J = 9
  for (let j = 0; j < J; j++) {
    const f = j / J,
      y = 1.2 + f * 6.6,
      r = 1.95 * (1 - f) ** 0.85 + 0.22,
      n = j < 3 ? 8 : j < 6 ? 6 : 4,
      o = k.to([0, y - 0.6, 0])
    for (let i = 0; i < n; i++) {
      const a = ((i + (j & 1) * 0.5) / n) * TAU + j,
        d = [sin(a), 0, cos(a)],
        u = [d[2], 0, -d[0]],
        w = r * 0.62,
        p = [
          [-w, r * 0.22, 0.34],
          [w, r * 0.22, 0.34],
          [w * 0.8, r * 1.02, -0.1 - r * 0.42],
          [-w * 0.8, r * 1.02, -0.1 - r * 0.42],
        ]
          .map(([s, o, v]) => [d[0] * o + u[0] * s, y + v, d[2] * o + u[2] * s])
          .reverse()
      k.poly(
        m,
        p,
        [
          [0.504, 0.996],
          [0.996, 0.996],
          [0.996, 0.504],
          [0.504, 0.504],
        ],
        p.map((q) => unit(add(sub(k.to(q), o), [0, 0.4, 0])))
      )
    }
  }
}
// Clipped hedge, 2.4 m of it along x
function hedge(k) {
  const h = 1.05,
    d = 0.32
  k.box(M.hedge, -1.2, -0.3, -d, 1.2, h, d, k.far ? 'd' : 'du', 0.8)
  if (!k.far) k.quad(M.hedge, [-1.2, h, d], [1.2, h, d], [1.2, h, -d], [-1.2, h, -d], 3, 1)
  k.near(() => {
    const R = dice(9),
      O = k.to([0, 0, 0])
    for (let i = 0; i < 11; i++)
      for (const s of [1, -1]) {
        const x = (-1.1 + i * 0.22) * s,
          w = floor(R() * 3),
          U = (w % 2) * 0.5 + 0.004,
          V = (w >> 1) * 0.5 + 0.004,
          y = h - 0.02,
          t = (R() - 0.5) * 0.06,
          p = [
            [x - 0.3 * s, y - 0.16, s * (d + 0.02)],
            [x + 0.3 * s, y - 0.16 + t, s * (d + 0.02)],
            [x + 0.3 * s, y + 0.18, s * (d - 0.12)],
            [x - 0.3 * s, y + 0.18, s * (d - 0.12)],
          ]
        k.poly(
          paint(M.leaf, 0x4d5c36),
          p,
          [
            [U, V],
            [U + 0.49, V],
            [U + 0.49, V + 0.49],
            [U, V + 0.49],
          ],
          [
            [0, 0.8, 0.6],
            [0, 0.8, 0.6],
            [0, 1, 0.2],
            [0, 1, 0.2],
          ].map((n) => sub(k.to(unit([0, n[1], n[2] * s])), O))
        )
      }
  })
}
// Picket fence, 2.4 m along x, its good side to the street
function picket(k) {
  const both = (m, p, z, Z) => {
    k.poly(
      m,
      p.map(([a, b]) => [a, b, Z])
    )
    k.poly(
      m,
      [...p].reverse().map(([a, b]) => [a, b, z])
    )
  }
  if (k.far)
    return both(
      paint(M.white, 0x9ea08a),
      [
        [-1.2, 0.1],
        [1.2, 0.1],
        [1.2, 0.95],
        [-1.2, 0.95],
      ],
      0,
      0.02
    ) // grass shines through between the pales
  for (const y of [0.28, 0.74]) k.box(M.white, -1.2, y, -0.045, 1.2, y + 0.07, -0.005, 'lr')
  k.box(M.white, -1.25, -0.4, -0.1, -1.15, 1.06, 0, '')
  for (let i = 0; i < 14; i++) {
    const x = -1.06 + i * 0.166,
      w = 0.045
    both(
      M.white,
      [
        [x - w, 0.1],
        [x + w, 0.1],
        [x + w, 0.88],
        [x, 0.98],
        [x - w, 0.88],
      ],
      -0.004,
      0.018
    )
    k.poly(M.white, [
      [x + w, 0.1, 0.018],
      [x + w, 0.1, -0.004],
      [x + w, 0.88, -0.004],
      [x + w, 0.88, 0.018],
    ])
    k.poly(M.white, [
      [x - w, 0.1, -0.004],
      [x - w, 0.1, 0.018],
      [x - w, 0.88, 0.018],
      [x - w, 0.88, -0.004],
    ])
  }
}
// Street lamp: fluted post, a bracket that swings out over the road, a glass bowl under a steel hood
function streetlamp(k) {
  const g = mat(PLAIN, 0x6d7a72, { g: 0.4 }),
    H = 6.1,
    O = 1.75,
    glass = lamp(0xffd9a0, 0.3, PLAIN, 0xe8e4d6)
  if (k.far) {
    k.keep(() => {
      k.bar(g, [0, 0, 0], [0, H, 0], 0.13, 0.13)
      k.bar(g, [0, H, 0], [0, H + 0.3, O], 0.08, 0.08)
    })
    k.box(glass, -0.2, H - 0.1, O - 0.2, 0.2, H + 0.15, O + 0.2)
    k.light([0, H - 0.1, O], 0xffd29a, { h: 0.3, halo: 2.2 })
    return
  }
  k.lathe(
    g,
    [
      [0.21, -0.3],
      [0.21, 0.1],
      [0.17, 0.16],
      [0.15, 0.62],
      [0.1, 0.75],
      [0.075, 3],
      [0.055, H],
    ],
    8,
    0.6
  )
  k.lathe(
    g,
    [
      [0.055, H - 0.02],
      [0.09, H + 0.04],
      [0.05, H + 0.16],
      [0.001, H + 0.26],
    ],
    7,
    0.6
  )
  const arc = []
  for (let i = 0; i <= 8; i++) {
    const f = i / 8
    arc.push([0, H - 0.75 + 1.05 * sin(f * PI * 0.56), f * O])
  }
  k.tube(g, arc, 0.032, 5)
  k.tube(
    g,
    [
      [0, H - 0.1, 0],
      [0, H - 0.02, 0.35],
      [0, H + 0.02, 0.72],
    ],
    0.016,
    3
  )
  const y = arc.at(-1)[1]
  k.at([0, y, O], [1, 0, 0], [0, 1, 0], () => {
    k.lathe(
      g,
      [
        [0.27, -0.16],
        [0.25, -0.1],
        [0.12, 0.0],
        [0.07, 0.1],
        [0.001, 0.14],
      ],
      10,
      0.6
    )
    k.lathe(
      glass,
      [
        [0.001, -0.44],
        [0.1, -0.42],
        [0.17, -0.34],
        [0.2, -0.22],
        [0.215, -0.15],
      ],
      10,
      3
    )
  })
  k.light([0, y - 0.35, O], 0xffd29a, { h: 0.3, reach: 9, power: 14, halo: 2.2, dir: [0, -1, 0] })
}

// ---- Neon ----
const CORAL = 0xff5a34,
  GOLD = 0xffb030,
  MINT = 0x5fe8b8,
  ICE = 0x8fd0ff,
  RUBY = 0xff2e1c
const neon = (c, h = 0.32) => mat(TUBE, 0xcfc6b6, { e: hex(c), h })
// Lettering in bent glass, in the current frame, middle x, base line y, cap height `high`. Lights the wall behind it
function tubes(k, g, x, y, high, z, m, r = 0.022) {
  const o = x - (g.w * high) / 2,
    P = (p) => [o + p[0] * high, y + p[1] * high, z]
  if (k.far) return g.w * high
  for (const l of g.lines) k.tube(m, l.map(P), r, 4)
  return g.w * high
}
// Letters cut from sheet: a front, and sides, with a stroke of width w. Thin bars with mitred looks are enough at this size
function cutout(k, g, x, y, high, z, deep, w, m, side = m) {
  const o = x - (g.w * high) / 2
  w *= high / 2
  for (const l of g.lines) {
    const p = l.map((q) => [o + q[0] * high, y + q[1] * high]),
      n = p.length,
      L = [],
      R = [],
      shut = n > 2 && hypot(p[0][0] - p[n - 1][0], p[0][1] - p[n - 1][1]) < 0.001
    for (let i = 0; i < n; i++) {
      const a = p[i - 1] ?? (shut ? p[n - 2] : null),
        b = p[i + 1] ?? (shut ? p[1] : null),
        c = p[i],
        d1 = a && unit([c[0] - a[0], c[1] - a[1], 0]),
        d2 = b && unit([b[0] - c[0], b[1] - c[1], 0]),
        d = unit(add(d1 ?? d2, d2 ?? d1)),
        q = d1 && d2 ? min(1.8, 1 / max(0.3, dot(d, d1))) : 1
      const e = [c[0] - (d2 ? 0 : 0), c[1]],
        cap = shut ? 0 : !a ? -w : !b ? w : 0,
        E = [e[0] + d[0] * cap, e[1] + d[1] * cap]
      L.push([E[0] - d[1] * w * q, E[1] + d[0] * w * q])
      R.push([E[0] + d[1] * w * q, E[1] - d[0] * w * q])
    }
    for (let i = 0; i < n - 1; i++) {
      const A = L[i],
        B = R[i],
        C = R[i + 1],
        D = L[i + 1]
      k.poly(m, [
        [...B, z],
        [...C, z],
        [...D, z],
        [...A, z],
      ])
      if (!k.far && deep) {
        k.poly(side, [
          [...B, z - deep],
          [...C, z - deep],
          [...C, z],
          [...B, z],
        ])
        k.poly(side, [
          [...D, z - deep],
          [...A, z - deep],
          [...A, z],
          [...D, z],
        ])
      }
    }
    if (!shut && !k.far && deep)
      for (const [i, s] of [
        [0, 1],
        [n - 1, -1],
      ]) {
        const A = s > 0 ? L[i] : R[i],
          B = s > 0 ? R[i] : L[i]
        k.poly(side, [
          [...A, z - deep],
          [...B, z - deep],
          [...B, z],
          [...A, z],
        ])
      }
  }
}
// Outline of a long body with round corners, anticlockwise from above starting at the back left: [x,z,nx,nz,length so far]
function rounded(x0, x1, z0, z1, r, n = 5) {
  const p = [],
    arc = (cx, cz, a) => {
      for (let i = 0; i <= n; i++) {
        const f = a + ((i / n) * PI) / 2
        p.push([cx + sin(f) * r, cz + cos(f) * r, sin(f), cos(f)])
      }
    }
  arc(x1 - r, z1 - r, 0)
  arc(x1 - r, z0 + r, PI / 2)
  arc(x0 + r, z0 + r, PI)
  arc(x0 + r, z1 - r, -PI / 2)
  p.push([...p[0]])
  return p
}
// Skin along an outline between two heights, offset outwards; seen from outside. cut: longest piece on straight runs
function band(k, m, ring, y0, y1, out = 0, out1 = out, cut = 2.6) {
  const R = [ring[0]]
  for (let i = 1; i < ring.length; i++) {
    const a = ring[i - 1],
      b = ring[i],
      l = hypot(b[0] - a[0], b[1] - a[1]),
      n = k.far ? 1 : ceil(l / cut)
    for (let j = 1; j <= n; j++) R.push(j === n ? b : a.map((v, q) => mix(v, b[q], j / n)))
  }
  // outlines run clockwise seen from above when read as right to left; turn them so that a row reads left to right from outside
  const row = (o, y) => R.map((p) => [p[0] + p[2] * o, y, p[1] + p[3] * o])
  k.round(0.7, () => k.loft(m, [row(out, y0), row(out1, y1)]))
}
// ---- The Perijove: a dining car in polished steel that came by rail and stayed ----
function diner(k) {
  const W = 15,
    D = 5.6,
    x0 = -W / 2,
    x1 = W / 2,
    z0 = -D,
    z1 = 0,
    ring = rounded(x0, x1, z0, z1, k.far ? 0.9 : 1.15, k.far ? 1 : 5),
    F = 0.75
  const red = mat(TILE, 0xa8372a, { g: 0.7 }),
    cream = mat(TILE, 0xe6dcc0, { g: 0.7 }),
    head = 2.72,
    sill = 1.62
  // Brick footing, fluted steel skirt, red enamel band between bright beads, the long window, steel again, and a glowing cornice
  band(k, M.brick, ring, -0.6, F - 0.12, -0.1)
  k.near(() => band(k, M.steel, ring, F - 0.12, F - 0.04, 0.03, 0.03))
  band(k, k.far ? M.steel : M.rib, ring, F - 0.04, 1.18)
  band(k, red, ring, 1.18, sill - 0.06, 0.0)
  k.near(() => {
    band(k, M.chrome, ring, 1.16, 1.21, 0.03, 0.03)
    band(k, M.chrome, ring, sill - 0.08, sill, 0.05, 0.02)
  })
  // The window band: panes between steel posts, all looking into one long room
  const room = (s, o = {}) => mat(ROOM, 0xffffff, { g: 7 / 255, w: 1, e: hex(0xffdf9e), h: 0.34, ...o })
  const glassy = (a, b) => {
    for (let i = 0; i < b.length - 1; i++)
      k.poly(
        room(),
        [a[i], a[i + 1], b[i + 1], b[i]],
        [0, 1, 1, 0]
          .map((q, j) => [-(a[i + q][0] + a[i + q][2] * 0.7), (j < 2 ? sill : head) - F - 0.1])
          .map((v) => v),
        null,
        [
          [0, 0],
          [5.1, 0],
          [5.1, 5.1],
          [0, 5.1],
        ]
      )
  }
  {
    const R = []
    for (let i = 0; i < ring.length; i++) {
      const b = ring[i]
      if (i) {
        const a = ring[i - 1],
          l = hypot(b[0] - a[0], b[1] - a[1]),
          n = ceil(l / 1.35)
        for (let j = 1; j < n; j++) R.push(a.map((v, q) => mix(v, b[q], j / n)))
      }
      R.push(b)
    }
    const run = []
    let u = 0
    R.forEach((p, i) => {
      if (i) u += hypot(p[0] - R[i - 1][0], p[1] - R[i - 1][1])
      run.push(u)
    })
    for (let i = 0; i < R.length - 1; i++) {
      const a = R[i],
        b = R[i + 1],
        back = a[3] < -0.9 && b[3] < -0.9,
        P = (p, y, o) => [p[0] + p[2] * o, y, p[1] + p[3] * o]
      if (back && !k.far) k.poly(M.steel, [P(a, sill, 0), P(b, sill, 0), P(b, head, 0), P(a, head, 0)])
      else
        k.poly(
          room(),
          [P(a, sill, -0.06), P(b, sill, -0.06), P(b, head, -0.06), P(a, head, -0.06)],
          [
            [run[i], sill - F],
            [run[i + 1], sill - F],
            [run[i + 1], head - F],
            [run[i], head - F],
          ],
          null,
          [
            [0, 0],
            [5.1, 0],
            [5.1, 5.1],
            [0, 5.1],
          ]
        )
      if (!k.far && !back) {
        const s = [b[0] - a[0], b[1] - a[1]],
          l = hypot(...s)
        if (l > 0.5 || i % 2) k.bar(M.steel, P(a, sill, -0.02), P(a, head, -0.02), 0.07, 0.07)
        if (l > 0.5) {
          const h = mix(sill, head, 0.74)
          k.bar(M.steel, P(a, h, -0.03), P(b, h, -0.03), 0.035, 0.03)
        }
      }
    }
  }
  band(k, M.steel, ring, head, head + 0.1, 0.05, 0.05)
  band(k, cream, ring, head + 0.1, head + 0.42, 0.0, 0.05)
  // Roof: a barrel with rounded ends in two steps, and a vented clerestory on top
  band(k, M.steel, ring, head + 0.42, head + 0.52, 0.2, 0.22)
  k.near(() => band(k, M.steel, ring, head + 0.42, head + 0.42, 0.02, 0.2))
  const rise = [
      [0.22, 0.52],
      [-0.35, 0.74],
      [-1.1, 0.93],
      [-1.85, 1.02],
    ],
    R = (o, y) =>
      ring.map((p) => {
        const f = max(-1, o)
        return [p[0] + p[2] * f, head + y, p[1] + p[3] * f]
      })
  const roofRows = rise.map(([o, y]) =>
    ring.map((p) => {
      const cx = clamp(p[0], x0 + 2.0, x1 - 2.0),
        cz = (z0 + z1) / 2,
        t = (o + 2.8) / 3.0,
        X = mix(cx, p[0] + p[2] * 0.22, clamp(t * 1.0, 0, 1)),
        Z = mix(cz, p[1] + p[3] * 0.22, clamp(t, 0, 1))
      return [X, head + y, Z]
    })
  )
  const silver = mat(PLAIN, 0xb9bab4, { g: 0.5 })
  k.round(0.9, () => k.loft(silver, roofRows))
  {
    const top = roofRows.at(-1)
    k.round(0.9, () =>
      k.loft(silver, [top, top.map((p) => [clamp(p[0], x0 + 2.2, x1 - 2.2), head + 1.06, (z0 + z1) / 2])])
    )
  }
  // Neon: three bands under the cornice, tubes in a ring
  k.near(() => {
    const loop = (y, o, m) => {
      const p = []
      ring.slice(0, -1).forEach((a, i) => {
        p.push([a[0] + a[2] * o, y, a[1] + a[3] * o])
        const b = ring[i + 1],
          l = hypot(b[0] - a[0], b[1] - a[1])
        if (l > 3)
          for (let j = 1; j < 3; j++)
            p.push([mix(a[0], b[0], j / 3) + a[2] * o, y, mix(a[1], b[1], j / 3) + a[3] * o])
      })
      k.tube(m, p, 0.022, 4, true)
    }
    loop(head + 0.18, 0.09, neon(CORAL, 0.3))
    loop(head + 0.34, 0.12, neon(CORAL, 0.3))
    for (let i = 0; i < 9; i++) {
      const x = mix(x0 + 1, x1 - 1, i / 8)
      k.light([x, head + 0.26, 0.35], CORAL, { h: 0.3, reach: 3.6, power: 3.4, halo: 0 })
    }
    for (const x of [x0 - 0.35, x1 + 0.35])
      k.light([x, head + 0.26, -2.6], CORAL, { h: 0.3, reach: 3.6, power: 3, halo: 0 })
    for (let i = 0; i < 5; i++)
      k.box(M.zinc, -4.6 + i * 2.3, head + 1.0, -3.0, -4.1 + i * 2.3, head + 1.22, -2.5, 'd')
    k.box(M.zinc, 3.2, head + 0.9, -4.4, 4.6, head + 1.6, -3.4, 'd')
    k.box(M.dark, 3.3, head + 1.05, -3.4, 4.5, head + 1.45, -3.38, 'bd')
  })
  // Entrance: a steel porch with rounded canopy and double doors, two steps up
  const e = 1.7
  k.box(M.steel, -e, F, 0, -e + 0.12, head + 0.05, 1.6, 'd')
  k.box(M.steel, e - 0.12, F, 0, e, head + 0.05, 1.6, 'd')
  k.box(red, -e, F, 1.48, -0.85, sill - 0.4, 1.6, 'd')
  k.box(red, 0.85, F, 1.48, e, sill - 0.4, 1.6, 'd')
  for (const s of [-1, 1]) {
    const a = s < 0 ? -e + 0.12 : 0.85,
      b = s < 0 ? -0.85 : e - 0.12
    k.poly(
      room(),
      [
        [a, sill - 0.4, 1.55],
        [b, sill - 0.4, 1.55],
        [b, head, 1.55],
        [a, head, 1.55],
      ],
      [
        [a, sill - 0.4 - F],
        [b, sill - 0.4 - F],
        [b, head - F],
        [a, head - F],
      ],
      null,
      [
        [0, 0],
        [5.1, 0],
        [5.1, 5.1],
        [0, 5.1],
      ]
    )
    const c = s < 0 ? -0.8 : 0.02,
      d = s < 0 ? -0.02 : 0.8
    k.poly(
      room(),
      [
        [c, F + 0.25, 1.5],
        [d, F + 0.25, 1.5],
        [d, head - 0.12, 1.5],
        [c, head - 0.12, 1.5],
      ],
      [
        [c, 0.25],
        [d, 0.25],
        [d, head - F - 0.12],
        [c, head - F - 0.12],
      ],
      null,
      [
        [0, 0],
        [5.1, 0],
        [5.1, 5.1],
        [0, 5.1],
      ]
    )
    k.near(() => {
      k.box(M.chrome, c - 0.02, F, 1.47, d + 0.02, F + 0.25, 1.53, 'b')
      k.box(M.chrome, c - 0.03, F, 1.48, c + 0.05, head - 0.05, 1.54, 'b')
      k.box(M.chrome, d - 0.05, F, 1.48, d + 0.03, head - 0.05, 1.54, 'b')
      k.box(
        M.chrome,
        s < 0 ? d - 0.16 : c + 0.1,
        F + 0.75,
        1.54,
        s < 0 ? d - 0.1 : c + 0.16,
        F + 1.35,
        1.6,
        'b'
      )
      const x = s * 1.72,
        q = (z) =>
          k.poly(
            room(),
            [
              [x, sill - 0.3, s > 0 ? 1.45 : 0.1],
              [x, sill - 0.3, s > 0 ? 0.1 : 1.45],
              [x, head, s > 0 ? 0.1 : 1.45],
              [x, head, s > 0 ? 1.45 : 0.1],
            ],
            [
              [0, 0.6],
              [1.3, 0.6],
              [1.3, head - F],
              [0, head - F],
            ],
            null,
            [
              [0, 0],
              [5.1, 0],
              [5.1, 5.1],
              [0, 5.1],
            ]
          )
      q()
    })
  }
  k.box(M.chrome, -0.85, F, 1.46, 0.85, F + 0.02, 1.62, 'db')
  k.box(M.steel, -0.9, head - 0.1, 1.46, 0.9, head + 0.05, 1.6, 'db')
  const can = rounded(-e - 0.35, e + 0.35, -0.6, 2.15, 0.55, k.far ? 1 : 4)
  band(k, M.steel, can, head + 0.05, head + 0.13, 0.02, 0.02)
  band(k, red, can, head + 0.13, head + 0.42)
  band(k, M.steel, can, head + 0.42, head + 0.5, 0.03, 0.03)
  k.poly(
    M.steel,
    can.slice(0, -1).map((p) => [p[0], head + 0.5, p[1]])
  )
  k.near(() => {
    k.poly(
      M.white,
      can
        .slice(0, -1)
        .map((p) => [p[0], head + 0.05, p[1]])
        .reverse()
    )
    k.tube(
      neon(GOLD, 0.31),
      can.slice(0, -1).map((p) => [p[0] + p[2] * 0.05, head + 0.275, p[1] + p[3] * 0.05]),
      0.022,
      4,
      true
    )
    for (const x of [-0.9, 0, 0.9]) {
      k.box(lamp(0xffe2ae, 0.31), x - 0.12, head + 0.02, 0.7, x + 0.12, head + 0.05, 0.94, 'u')
    }
    k.light([0, head - 0.1, 0.9], 0xffd79a, { h: 0.31, reach: 5, power: 4, halo: 0.8 })
  })
  for (let i = 0; i < 3; i++)
    k.box(M.slab, -1.5 - i * 0.1, -0.4, 0, 1.5 + i * 0.1, F - 0.02 - i * 0.245, 1.75 + i * 0.32, 'db', 2)
  k.near(() => {
    for (const s of [-1, 1])
      k.tube(
        M.chrome,
        [
          [s * 1.42, F - 0.05, 1.72],
          [s * 1.42, F + 0.85, 1.72],
          [s * 1.55, 0.95, 2.5],
          [s * 1.55, 0.05, 2.52],
        ],
        0.022,
        5
      )
  })
  path(k, 0, 2.45, 3.0)
  // Roof sign: script over block letters, on a steel frame
  k.at([0, head + 0.98, -1.05], [1, 0, 0], [0, 1, 0], () => {
    const g = letters('DINER', { wide: 1.25, gap: 0.3, fine: 1 }),
      s = script('Perijove', { fine: 1 })
    if (k.far) {
      k.box(haze(RUBY, 0.3, 0xb8402e), -3.2, 0.25, -0.05, 3.2, 1.45, 0.05, 'd')
      k.box(haze(GOLD, 0.3, 0xd8b060), -2.4, 1.6, -0.05, 2.4, 2.5, 0.05, 'd')
      return
    }
    cutout(k, g, 0, 0.3, 1.12, 0.1, 0.2, 0.26, mat(ENAMEL, 0xa83426, { g: 0.75 }), M.steel)
    tubes(k, g, 0, 0.3, 1.12, 0.14, neon(CORAL, 0.33), 0.026)
    cutout(k, s, 0.1, 1.78, 1.15, 0.1, 0.1, 0.15, mat(ENAMEL, 0xe9dfc4, { g: 0.75 }), M.steel)
    tubes(k, s, 0.1, 1.78, 1.15, 0.14, neon(GOLD, 0.36), 0.026)
    for (const x of [-2.6, -1.3, 0, 1.3, 2.6]) {
      k.bar(M.iron, [x, -0.35, -0.1], [x, 1.72, -0.1], 0.06, 0.06)
      k.bar(M.iron, [x, 1.4, -0.12], [x, -0.2, -1.1], 0.045, 0.045)
    }
    for (const y of [0.28, 1.44, 1.7]) k.box(M.iron, -3.1, y, -0.13, 3.1, y + 0.05, -0.07)
    for (const x of [-2.4, -1.2, 0, 1.2, 2.4])
      k.light([x, 0.85, 0.6], CORAL, { h: 0.33, reach: 4.2, power: 3.4, halo: x % 2.4 === 0 ? 1.0 : 0 })
    k.light([0.4, 2.2, 0.5], GOLD, { h: 0.36, reach: 3, power: 2, halo: 1.1 })
  })
  // Pole sign at the kerb side: an arrow of bulbs, coffee, hours
  k.at([x1 + 2.1, 0, 2.2], [1, 0, 0], [0, 1, 0], () => {
    k.box(M.steel, -0.14, -0.5, -0.14, 0.14, 6.4, 0.14, 'd')
    if (k.far) {
      k.box(haze(CORAL, 0.3, 0xa8372a), -1.4, 3.3, -0.12, 1.4, 5.9, 0.12, 'd')
      return
    }
    for (const s of [1, -1])
      k.at([0, 0, 0], [s, 0, 0], [0, 1, 0], () => {
        const z = 0.2
        board(k, 'eat', 0, 5.35, 2.9, 0.78, z, 0xa8372a, 0xf0e6cc, { h: 0.31 })
        board(k, 'open', 0, 4.55, 2.9, 0.62, z, 0xe6dcc0, 0x2f5a55, { h: 0.32 })
        board(k, 'pie', 0, 3.92, 2.0, 0.5, z, 0x2f5a55, 0xf0e6cc, { h: 0.32 })
        k.tube(
          neon(GOLD, 0.31),
          [
            [-1.4, 4.9, z + 0.05],
            [1.4, 4.9, z + 0.05],
            [1.4, 5.8, z + 0.05],
            [-1.4, 5.8, z + 0.05],
          ],
          0.022,
          4,
          true
        )
      })
    k.box(M.steel, -1.5, 4.2, -0.19, 1.5, 5.8, 0.19, 'fb')
    k.box(M.steel, -1.05, 3.62, -0.19, 1.05, 4.2, 0.19, 'fb')
    // the arrow bends over the top and points at the door
    const arc = Array.from({ length: 9 }, (_, i) => {
      const f = i / 8
      return [mix(1.75, -2.5, f), 6.35 + 0.75 * sin(f * PI * 0.95) - (f > 0.7 ? (f - 0.7) * 3.4 : 0), 0]
    })
    k.tube(mat(ENAMEL, 0xe0a93a, { g: 0.7 }), arc, 0.15, 5)
    const t = arc.at(-1)
    k.at([t[0] - 0.1, t[1] - 0.05, 0], [1, 0, 0], [0, 1, 0], () => {
      for (const s of [1, -1]) {
        const p = [
          [-0.75, -0.55, s * 0.09],
          [0.32, -0.12, s * 0.09],
          [-0.22, 0.48, s * 0.09],
        ]
        k.poly(mat(ENAMEL, 0xe0a93a, { g: 0.7 }), s > 0 ? p : p.reverse())
      }
    })
    for (let i = 0; i < 9; i++)
      for (const s of [1, -1]) {
        const a = arc[i]
        k.at([a[0], a[1], s * 0.15], [1, 0, 0], [0, 0, s], () =>
          k.lathe(
            lamp(0xffe0a0, 0.3 + i * 0.004, PLAIN, 0xf2e6c8),
            [
              [0.055, 0],
              [0.045, 0.05],
              [0.001, 0.08],
            ],
            5,
            2
          )
        )
      }
    k.light([0, 5.3, 0.8], CORAL, { h: 0.31, reach: 4, power: 2, halo: 1.2 })
    k.light([0, 4.4, 0.7], 0xffe0b0, { h: 0.32, reach: 4, power: 2, halo: 0.9 })
    k.light([-0.6, 6.9, 0.3], 0xffd080, { h: 0.3, reach: 3, power: 1.5, halo: 1.4 })
  })
  // Kitchen annexe behind, with its flue
  k.box(M.wallTop, -4.2, -0.6, -9.2, 4.6, 3.0, z0 + 0.2, 'df', 2.6)
  k.box(paint(M.concrete, 0x8d8a84, { k: GRAVEL }), -4.4, 3.0, -9.4, 4.8, 3.16, z0 + 0.1, 'df')
  k.near(() => {
    k.rod(M.zinc, [2.6, 3.1, -7.5], [2.6, 4.9, -7.5], 0.17, 8)
    k.lathe(M.zinc, [], 4)
    k.box(M.white, 4.6, F - 0.6, -8.4, 4.68, 2.3, -7.4, 'l')
  })
}

// ---- Main Street ----
// A long pane into a shop. w: 1 a bar with stools, 2 shelves without end; the card at the back comes from id
const FULL = [
  [0, 0],
  [5.1, 0],
  [5.1, 5.1],
  [0, 5.1],
]
const shopPane = (k, s0, s1, y0, y1, z, r) => {
  const m = mat(ROOM, 0xffffff, { g: r.id / 255, w: r.w ?? 2, e: hex(r.c ?? 0xffe0a6), h: r.h ?? 0.34 }),
    f = r.floor ?? 0.15
  k.poly(
    m,
    [
      [s0, y0, z],
      [s1, y0, z],
      [s1, y1, z],
      [s0, y1, z],
    ],
    [
      [s0, y0 - f],
      [s1, y0 - f],
      [s1, y1 - f],
      [s0, y1 - f],
    ],
    null,
    FULL
  )
}
const FLATROOF = mat(GRAVEL, 0x7b7871, { g: 0.12 })
// One house of a row, w wide, party walls plain. m wall, h height, floors, sign and its colours, awn, id of the inside, top: step | flat | arch, door -1 left 1 right
function shopfront(k, o) {
  const w = o.w,
    H = o.h,
    D = o.d ?? 11,
    x = w / 2,
    m = o.m,
    trim = o.trim ?? M.cream,
    G = 3.05,
    F = 0.15,
    S = o.sides ?? M.pale,
    nu = k.far ? 1 : 3,
    nv = k.far ? 1 : 2
  k.quad(S, [x, -0.6, 0], [x, -0.6, -D], [x, H - 0.35, -D], [x, H - 0.35, 0], nu, nv)
  k.quad(S, [-x, -0.6, -D], [-x, -0.6, 0], [-x, H - 0.35, 0], [-x, H - 0.35, -D], nu, nv)
  k.quad(S, [x, -0.6, -D], [-x, -0.6, -D], [-x, H - 0.6, -D], [x, H - 0.6, -D], 2, nv)
  k.quad(FLATROOF, [-x, H - 0.7, 0], [x, H - 0.7, 0], [x, H - 0.7, -D], [-x, H - 0.7, -D], 2, nu)
  if (o.ads)
    for (const s of [-1, 1]) {
      const { c, rim, lines, extra, high = 0.46 } = o.ads[s < 0 ? 0 : 1]
      k.at([s * x, 0, 0], [0, 0, -s], [0, 1, 0], () =>
        mural(k, s * D * 0.48, H * 0.48 + 0.15, D * 0.7, H * high, c, rim, lines, 16, extra)
      )
    }
  // Wall above the shop, with windows of the flats upstairs
  const ups = o.floors > 1 ? (o.ups ?? 3) : 0,
    open = []
  for (let i = 0; i < ups; i++) {
    const c = (w * (i + 0.5)) / ups
    open.push(
      window_(
        c - 0.5,
        c + 0.5,
        G + 1.35,
        G + 2.95,
        { floor: G + 0.55, id: [45, 24, 37, 17][((i + o.id + w * 10) | 0) % 4], h: 0.5 + i * 0.09 },
        { ny: 2, sash: 1, m: trim }
      )
    )
  }
  if (o.top === 'arch') {
    const cuts = [0.08, 0.14, 0.22, 0.32, 0.42, 0.5, 0.58, 0.68, 0.78, 0.86, 0.92]
    wall(k, [-x, 0], [x, 0], G + 0.55, H, {
      m,
      open,
      peaks: cuts.map((v) => v * w),
      top: (s) => H + 0.9 * sqrt(max(0, 1 - ((s / w - 0.5) / 0.42) ** 2)),
    })
  } else {
    wall(k, [-x, 0], [x, 0], G + 0.55, H, { m, open })
    if (o.top === 'step')
      for (const [a, b] of [
        [0.4, 0.32],
        [0.28, 0.55],
      ])
        k.box(m, -w * (0.5 - a) - 0.8, H, -0.3, w * (0.5 - a) + 0.8, H + b, 0, 'd')
  }
  k.near(() => {
    k.box(trim, -x - 0.03, H - 0.02, -0.32, x + 0.03, H + 0.1, 0.08, '', 3)
    if (H > 4.6) {
      k.box(trim, -x, H - 0.62, 0, x, H - 0.46, 0.1, 'b', 3)
      for (let i = 0; i < w / 0.5; i++)
        k.box(trim, -x + 0.12 + i * 0.5, H - 0.46, 0, -x + 0.3 + i * 0.5, H - 0.3, 0.12, 'b')
    }
    k.quad(m, [x, H - 0.7, -0.3], [-x, H - 0.7, -0.3], [-x, H, -0.3], [x, H, -0.3])
  })
  // Shop window: low plinth, big panes on both sides of a set-back door, a row of small lights above
  const c = (o.door ?? 1) * w * 0.18,
    d0 = c - 0.62,
    d1 = c + 0.62,
    r = { id: o.id, h: o.hour ?? 0.34, floor: F, w: o.inside ?? 2 },
    tile = o.tile ?? mat(TILE, 0x2f4a46, { g: 0.6 }),
    leaf = o.accent ?? M.accent
  const glass = (a, b) => {
    k.box(tile, a, -0.4, -0.14, b, 0.62, -0.02, 'bd', 2)
    shopPane(k, a, b, 0.62, G - 0.62, -0.1, r)
    if (k.far) return
    k.box(M.steel, a, 0.6, -0.1, b, 0.66, 0.0, 'b')
    k.box(M.steel, a, G - 0.64, -0.1, b, G - 0.56, 0.0, 'b')
    const n = max(1, round((b - a) / 1.6))
    for (let i = 0; i <= n; i++) {
      const X = mix(a, b, i / n)
      k.box(M.steel, X - 0.03, 0.62, -0.1, X + 0.03, G - 0.6, -0.02, 'bdu')
    }
    shopPane(k, a, b, G - 0.56, G + 0.05, -0.1, { ...r, id: (r.id & ~7) + 2 })
  }
  k.box(m, -x, -0.6, -0.3, -x + 0.32, G + 0.55, 0, 'bu')
  k.box(m, x - 0.32, -0.6, -0.3, x, G + 0.55, 0, 'bu')
  glass(-x + 0.32, k.far ? x - 0.32 : d0 - 0.35)
  if (!k.far) glass(d1 + 0.35, x - 0.32)
  k.near(() => {
    const z = -1.05,
      a = d0 - 0.35,
      b = d1 + 0.35 // the recess: splayed panes, tiled floor, door
    k.poly(M.slab, [
      [a, 0.13, 0],
      [b, 0.13, 0],
      [d1, 0.13, z],
      [d0, 0.13, z],
    ])
    k.poly(M.white, [
      [d0, G + 0.05, z],
      [d1, G + 0.05, z],
      [b, G + 0.05, 0],
      [a, G + 0.05, 0],
    ])
    const q = (p, P) => {
      k.poly(tile, [
        [p[0], 0.13, p[1]],
        [P[0], 0.13, P[1]],
        [P[0], 0.62, P[1]],
        [p[0], 0.62, p[1]],
      ])
      k.poly(
        mat(ROOM, 0xffffff, { g: r.id / 255, w: r.w, e: hex(0xffe0a6), h: r.h }),
        [
          [p[0], 0.62, p[1]],
          [P[0], 0.62, P[1]],
          [P[0], G + 0.05, P[1]],
          [p[0], G + 0.05, p[1]],
        ],
        [
          [0, 0.5],
          [1, 0.5],
          [1, 2.9],
          [0, 2.9],
        ],
        null,
        FULL
      )
    }
    q([a, 0], [d0, z])
    q([d1, z], [b, 0])
    shopPane(k, d0, d1, 0.13, G + 0.05, z, r)
    k.box(leaf, d0, 0.13, z, d0 + 0.12, G - 0.3, z + 0.06, 'b')
    k.box(leaf, d1 - 0.12, 0.13, z, d1, G - 0.3, z + 0.06, 'b')
    k.box(leaf, d0, G - 0.42, z, d1, G - 0.28, z + 0.06, 'b')
    k.box(leaf, d0, 0.13, z, d1, 0.42, z + 0.06, 'b')
    k.box(M.chrome, d0 + 0.1, 1.0, z + 0.06, d1 - 0.1, 1.05, z + 0.1, 'b')
    k.light([c, G - 0.25, -0.5], 0xffd9a0, { h: r.h, reach: 4, power: 2.2, halo: 0.5 })
  })
  // Board with the name, lamps on goosenecks over it
  k.box(mat(PLAIN, o.back, { g: 0.4 }), -x + 0.1, G + 0.02, 0, x - 0.1, G + 0.66, 0.1, 'bf')
  board(k, o.sign, 0, G + 0.34, w - 0.2, 0.64, 0.1, o.back, o.ink, { far: 1 })
  k.near(() => {
    k.box(trim, -x + 0.08, G + 0.64, 0, x - 0.08, G + 0.72, 0.16, 'b')
    for (const u of [-0.32, 0, 0.32]) {
      const X = u * w
      k.tube(
        M.black,
        [
          [X, G + 0.86, 0],
          [X, G + 1.1, 0.16],
          [X, G + 1.14, 0.42],
          [X, G + 1.02, 0.58],
        ],
        0.018,
        4
      )
      k.at([X, G + 0.98, 0.6], [1, 0, 0], [0, 1, 0.35], () => {
        k.lathe(
          M.accent,
          [
            [0.15, -0.06],
            [0.05, 0.05],
            [0.001, 0.07],
          ],
          8,
          1
        )
        k.lathe(
          lamp(0xffdfa8, 0.35),
          [
            [0.001, -0.07],
            [0.09, -0.05],
          ],
          6,
          1
        )
      })
      k.light([X, G + 0.86, 0.62], 0xffd9a0, { h: 0.35, reach: 2.6, power: 2.6, halo: 0.35 })
    }
  })
  if (o.awn) awning(k, -x + 0.2, x - 0.2, G, o.awn, 1.25, 0.72)
  path(k, c, 0, 1.6)
}
function barber(k) {
  shopfront(k, {
    w: 6.4,
    h: 6.9,
    floors: 2,
    m: M.brick,
    id: 128,
    sign: 'barber',
    back: 0x23423f,
    ink: 0xeadfc0,
    top: 'flat',
    door: 1,
    ups: 2,
    ads: [
      {
        c: 0x2f4458,
        rim: 0xcfc4a8,
        lines: [
          ['coal', 0, 0.35, 6.6, 1.4, 0xe0d6ba],
          ['fresh', 0, -1.0, 5.4, 0.65, 0xc9a45c],
        ],
      },
      { c: 0x8a3a2a, rim: 0xd8c9a0, lines: [['soda', 0, 0.1, 6.8, 1.5, 0xe6dabc]] },
    ],
  })
  // Striped pole: a glass cylinder with a wound ribbon, lit from inside
  k.at([-2.98, 1.05, 0.2], [1, 0, 0], [0, 1, 0], () => {
    const R = [0xb8322a, 0xeee6d6, 0x2f4f7a, 0xeee6d6]
    k.box(M.chrome, -0.05, 0.35, -0.2, 0.05, 0.45, 0, 'fb')
    if (k.far)
      return k.lathe(
        lamp(0xffe8d0, 0.34, PLAIN, 0xc88a80),
        [
          [0.12, 0],
          [0.12, 1],
        ],
        10
      )
    k.round(1, () =>
      k.loft(
        (j, i) => mat(ENAMEL, R[(i + j) % 4], { g: 0.7, e: hex(R[(i + j) % 4]), h: 0.34 }),
        Array.from({ length: 6 }, (_, j) =>
          Array.from({ length: 9 }, (_, i) => {
            const a = (i / 8) * TAU
            return [sin(a) * 0.11, j * 0.17, cos(a) * 0.11]
          })
        )
      )
    )
    k.lathe(
      M.chrome,
      [
        [0.001, -0.16],
        [0.1, -0.1],
        [0.14, -0.02],
        [0.13, 0.02],
      ],
      10,
      0.8
    )
    k.lathe(
      M.chrome,
      [
        [0.13, 0.84],
        [0.14, 0.88],
        [0.1, 0.96],
        [0.05, 1.02],
        [0.001, 1.04],
      ],
      10,
      0.8
    )
    k.light([0, 0.45, 0.25], 0xffd8c8, { h: 0.34, reach: 2, power: 1.2, halo: 0.45 })
  })
}
function drugstore(k) {
  shopfront(k, {
    w: 9.2,
    h: 5.3,
    floors: 1,
    m: mat(TILE, 0xd9d3bd, { g: 0.55 }),
    trim: mat(TILE, 0x3f6d66, { g: 0.6 }),
    id: 23,
    inside: 1,
    sign: 'drugs',
    back: 0x9c3b2c,
    ink: 0xf0e6cc,
    top: 'step',
    door: -1,
    tile: mat(TILE, 0x3f6d66, { g: 0.6 }),
    awn: 0x7d3b2e,
  })
  // Blade sign with a glass of soda in neon
  k.at([3.9, 4.1, 0.05], [0, 0, 1], [0, 1, 0], () => {
    k.box(mat(PLAIN, 0x2b3f3e, { g: 0.5 }), 0.1, -0.9, -0.1, 1.35, 1.5, 0.1, '')
    k.near(() => {
      for (const s of [1, -1])
        k.at([0.72, 0, 0], [s, 0, 0], [0, 1, 0], () => {
          const z = 0.13
          k.tube(
            neon(MINT, 0.33),
            [
              [-0.26, 0.95, z],
              [-0.17, 0.0, z],
              [0.17, 0.0, z],
              [0.26, 0.95, z],
            ],
            0.02,
            4
          )
          k.tube(
            neon(0xfff0d8, 0.33),
            [
              [-0.28, 0.95, z],
              [-0.18, 1.12, z],
              [0, 1.05, z],
              [0.16, 1.16, z],
              [0.28, 0.95, z],
            ],
            0.02,
            4
          )
          k.tube(
            neon(CORAL, 0.35),
            [
              [0.05, 1.1, z],
              [0.22, 1.42, z],
            ],
            0.018,
            4
          )
          k.tube(
            neon(MINT, 0.33),
            [
              [-0.14, -0.08, z],
              [0.14, -0.08, z],
            ],
            0.02,
            4
          )
          k.tube(
            neon(GOLD, 0.34),
            [
              [-0.52, -0.78, z],
              [0.52, -0.78, z],
              [0.52, 1.4, z],
              [-0.52, 1.4, z],
            ],
            0.018,
            4,
            true
          )
          board(k, 'ice', 0, -0.42, 0.85, 0.42, 0.11, 0x2b3f3e, 0xf0e6cc, { h: 0.34 })
        })
      k.light([0.7, 0.4, 0.5], MINT, { h: 0.33, reach: 3.4, power: 1.6, halo: 1.0 })
      k.light([0.7, 0.4, -0.5], GOLD, { h: 0.34, reach: 3.4, power: 1.2, halo: 0 })
    })
  })
}
const hardware = (k) =>
  shopfront(k, {
    w: 8.0,
    h: 7.4,
    floors: 2,
    m: M.pale,
    id: 129,
    sign: 'hardware',
    back: 0xc7a24a,
    ink: 0x2a2723,
    top: 'arch',
    door: 1,
    tile: mat(PLANK, 0x3f5a45, { g: 0.3 }),
    awn: 0x4a6350,
    ups: 3,
    ads: [
      { c: 0x3a5240, rim: 0xcdbf95, lines: [['lucky', 0, 0, 6.8, 1.3, 0xdccf9f]] },
      { c: 0xc4b184, rim: 0x5a3a2a, lines: [['lucky', 0, 0, 6.8, 1.3, 0x7c2f26]] },
    ],
  })
// Race poster as big as a wall: the name, a low car at speed, a chequered band
const RACEWALL = {
  c: 0xcdbb90,
  rim: 0x7c2f26,
  high: 0.66,
  lines: [
    ['town', 0, 1.12, 6.6, 0.62, 0x2f4a4c],
    ['prix2', 0, 0.35, 6.9, 1.0, 0x8c2f22],
  ],
  extra: (q) => {
    for (let i = 0; i < 24; i++)
      q(0x2a2824, [
        [-3.84 + i * 0.32, -1.6 + 0.18 * (i % 2)],
        [-3.52 + i * 0.32, -1.6 + 0.18 * (i % 2)],
        [-3.52 + i * 0.32, -1.42 + 0.18 * (i % 2)],
        [-3.84 + i * 0.32, -1.42 + 0.18 * (i % 2)],
      ])
    q(0x8c2f22, [
      [-1.5, -0.92],
      [1.35, -0.92],
      [1.62, -0.74],
      [1.2, -0.6],
      [0.35, -0.5],
      [-0.1, -0.42],
      [-0.95, -0.44],
      [-1.5, -0.62],
    ])
    for (const x of [-1.0, 0.95])
      for (const [r, c] of [
        [0.3, 0x2a2824],
        [0.14, 0xcdbb90],
      ])
        q(
          c,
          Array.from({ length: 10 }, (_, i) => [x + cos((i / 10) * TAU) * r, -0.86 + sin((i / 10) * TAU) * r])
        )
    q(0xe4dac0, [
      [-0.42, -0.42],
      [-0.16, -0.42],
      [-0.14, -0.26],
      [-0.22, -0.18],
      [-0.36, -0.18],
      [-0.44, -0.28],
    ])
    for (const [y, a] of [
      [-0.5, -3.2],
      [-0.7, -2.7],
      [-0.9, -3.4],
    ])
      q(0x2f4a4c, [
        [a, y],
        [-1.75, y],
        [-1.75, y + 0.05],
        [a, y + 0.05],
      ])
  },
}
const shoes = (k) =>
  shopfront(k, {
    w: 6.8,
    h: 4.9,
    floors: 1,
    m: mat(STUCCO, 0xb8a98c, { g: 0.12 }),
    id: 130,
    sign: 'shoes',
    back: 0x2f4660,
    ink: 0xe9dfc8,
    top: 'step',
    door: -1,
    tile: mat(TILE, 0x8c3f30, { g: 0.6 }),
    ads: [RACEWALL, { c: 0x2c4a50, rim: 0xcfc4a4, lines: [['popcorn', 0, 0, 6.8, 1.1, 0xe2d6b6]] }],
  })

// ---- Ganymede Lanes: a long low hall, a folded roof over the door, and a pin three men high beside it ----
function bowling(k) {
  const w = 11,
    D = 17,
    H = 5.2,
    m = mat(STUCCO, 0xc9bfa4, { g: 0.12 }),
    teal = mat(TILE, 0x2f6964, { g: 0.6 })
  wall(k, [-w, 0], [w, 0], -0.6, H, { m, base: { y: 1.0, m: M.stone } })
  wall(k, [w, 0], [w, -D], -0.6, H, { m })
  wall(k, [w, -D], [-w, -D], -0.6, H, { m })
  wall(k, [-w, -D], [-w, 0], -0.6, H, { m })
  k.quad(
    FLATROOF,
    [-w, H - 0.35, 0],
    [w, H - 0.35, 0],
    [w, H - 0.35, -D],
    [-w, H - 0.35, -D],
    k.far ? 2 : 4,
    k.far ? 1 : 3
  )
  k.box(M.white, -w - 0.05, H, -0.4, w + 0.05, H + 0.14, 0.1, '', 3)
  k.near(() => {
    k.box(M.white, -w - 0.05, H, -D - 0.05, -w + 0.3, H + 0.14, -0.4, 'fb', 3)
    k.box(M.white, w - 0.3, H, -D - 0.05, w + 0.05, H + 0.14, -0.4, 'fb', 3)
  })
  // Painted across both side walls: a ball, three pins, the name
  const pin = (x, y, s, a) =>
    [
      [-0.2, 0],
      [0.2, 0],
      [0.36, 0.55],
      [0.33, 0.95],
      [0.13, 1.45],
      [0.19, 1.72],
      [0.09, 1.92],
      [-0.09, 1.92],
      [-0.19, 1.72],
      [-0.13, 1.45],
      [-0.33, 0.95],
      [-0.36, 0.55],
    ].map(([u, v]) => [x + (u * cos(a) + v * sin(a)) * s, y + (v * cos(a) - u * sin(a)) * s])
  for (const s of [-1, 1])
    k.at([s * w, 0, 0], [0, 0, -s], [0, 1, 0], () =>
      mural(
        k,
        s * D * 0.49,
        2.75,
        14.4,
        3.7,
        0x2f5a55,
        0xd8ccac,
        [
          ['lanes', 2.3, 0.55, 9.0, 1.35, 0xe4dac0],
          ['lane', 2.3, -0.95, 8.2, 0.8, 0xd0a552],
        ],
        24,
        (q) => {
          for (const [x, y, z, a] of [
            [-3.0, -1.1, 1.15, 0.3],
            [-3.9, -1.45, 1.25, -0.12],
            [-2.5, -1.55, 1.05, 0.62],
          ]) {
            const p = pin(x, y, z, a)
            q(0xe4dac0, p)
            const c = pin(x, y, z, a)
            q(0xa8402c, [c[9], c[4], c[5], c[8]])
          }
          q(
            0xa8402c,
            Array.from({ length: 18 }, (_, i) => [
              -5.5 + cos((i / 18) * TAU) * 1.15,
              -0.45 + sin((i / 18) * TAU) * 1.15,
            ])
          )
          for (const [x, y] of [
            [-5.2, 0.05],
            [-4.95, -0.2],
            [-5.3, -0.32],
          ])
            q(
              0x2a2422,
              Array.from({ length: 7 }, (_, i) => [
                x + cos((i / 7) * TAU) * 0.1,
                y + sin((i / 7) * TAU) * 0.1,
              ])
            )
        }
      )
    )
  // Glass entrance under a roof folded in five
  const a = -5.2,
    b = 5.2,
    Y = 3.0,
    z = 2.9,
    n = 5
  shopPane(k, a + 1.0, b - 1.0, 0.2, Y - 0.05, 0.06, { id: 135, w: 2, h: 0.33, floor: 0.1 })
  k.box(M.slab, a + 0.4, -0.4, 0, b - 0.4, 0.16, z + 0.3, 'db', 2.5)
  for (let i = 0; i < n * 2; i++) {
    const x = mix(a, b, i / (n * 2)),
      X = mix(a, b, (i + 1) / (n * 2)),
      l = i % 2 ? Y + 0.95 : Y + 0.1,
      r = i % 2 ? Y + 0.1 : Y + 0.95
    k.poly(M.white, [
      [x, l, z],
      [X, r, z],
      [X, r, -0.1],
      [x, l, -0.1],
    ])
    k.poly(M.white, [
      [X, r - 0.16, z],
      [x, l - 0.16, z],
      [x, l - 0.16, 0],
      [X, r - 0.16, 0],
    ])
    k.poly(teal, [
      [x, l - 0.16, z],
      [X, r - 0.16, z],
      [X, r, z],
      [x, l, z],
    ])
    if (!k.far)
      k.tube(
        neon(MINT, 0.32),
        [
          [x, l - 0.05, z + 0.04],
          [X, r - 0.05, z + 0.04],
        ],
        0.024,
        4
      )
  }
  k.near(() => {
    for (let i = 0; i <= 8; i++) {
      const x = mix(a + 1, b - 1, i / 8)
      k.box(M.steel, x - 0.035, 0.16, 0.02, x + 0.035, Y, 0.12, 'bdu')
    }
    k.box(M.steel, a + 1, 2.25, 0.02, b - 1, 2.33, 0.12, 'b')
    for (const s of [-1, 1]) {
      k.box(M.chrome, s * 0.08 - 0.02, 0.9, 0.1, s * 0.08 + 0.02, 1.5, 0.18, 'b')
      k.rod(M.white, [s * 4.7, 0.1, 2.6], [s * 4.9, Y + 0.2, 2.6], 0.07, 6)
    }
    for (let i = 0; i < 5; i++)
      k.light([mix(a, b, (i + 0.5) / 5), Y - 0.25, 1.4], 0xffdca8, {
        h: 0.33,
        reach: 4.4,
        power: 3,
        halo: 0.4,
      })
    for (let i = 0; i < 4; i++)
      k.light([mix(a, b, (i + 0.5) / 4), Y + 0.6, z + 0.6], MINT, {
        h: 0.32,
        reach: 3.2,
        power: 1.4,
        halo: 0,
      })
  })
  // Name along the wall in cut letters, boards, planting
  k.at([0, H - 1.02, 0], [1, 0, 0], [0, 1, 0], () => {
    const g = letters('GANYMEDE LANES', { wide: 1.15, gap: 0.26, fine: 1 })
    if (k.far) return k.box(haze(CORAL, 0.31, 0xa8382a), -5.4, 0, 0, 5.4, 0.72, 0.08, 'b')
    cutout(k, g, 0, 0, 0.78, 0.16, 0.1, 0.24, mat(ENAMEL, 0xa8382a, { g: 0.7 }), M.steel)
    tubes(k, g, 0, 0, 0.78, 0.19, neon(CORAL, 0.31), 0.018)
    for (let i = 0; i < 8; i++)
      k.light([-4.9 + i * 1.4, 0.4, 0.55], CORAL, {
        h: 0.31,
        reach: 2.6,
        power: 2.2,
        halo: i % 3 === 1 ? 0.8 : 0,
      })
  })
  for (const s of [-1, 1])
    board(k, s < 0 ? 'lane' : 'open24', s * 8.0, 2.9, 3.6, 0.62, 0.02, 0xe6dcc0, 0x2f5a55, { cut: 1 })
  k.near(() => {
    for (let i = 0; i < 10; i++)
      clump(
        k,
        (i < 5 ? -10.3 : 6.4) + (i % 5) * 0.95,
        0.42,
        0.62,
        0.56,
        0.52,
        8,
        i + 130,
        paint(M.leaf, 0x55633a),
        0.95
      )
  })
  // The sign: a mast with four discs, B O W L, a leaning pin and a burst of rods
  k.at([-w - 2.0, 0, 1.6], [1, 0, 0], [0, 1, 0], () => {
    k.box(teal, -0.28, -0.5, -0.22, 0.28, 9.6, 0.22, 'd', 3.2)
    const L = ['B', 'O', 'W', 'L'],
      col = [0xb8402e, 0xd19a34, 0x2f6964, 0xb8402e],
      shine = [CORAL, GOLD, MINT, CORAL],
      round_ = Array.from({ length: 19 }, (_, j) => (j / 18) * TAU)
    L.forEach((t, i) => {
      const y = 8.6 - i * 1.72,
        h = 0.3 + i * 0.012
      if (k.far) {
        k.box(haze(shine[i], h, col[i]), -0.8, y - 0.75, -0.18, 0.8, y + 0.75, 0.18, '')
        return
      }
      for (const s of [1, -1])
        k.at([0, y, 0], [s, 0, 0], [0, 1, 0], () => {
          const ring = (r, z) => round_.slice(0, 18).map((a) => [-sin(a) * r, cos(a) * r, z])
          k.poly(mat(ENAMEL, col[i], { g: 0.7 }), ring(0.82, 0.3))
          k.tube(neon(shine[i], h), ring(0.74, 0.34), 0.022, 4, true)
          const g = letters(t, { wide: 1.15 })
          cutout(k, g, 0, -0.42, 0.86, 0.36, 0.05, 0.26, IVORY)
          tubes(k, g, 0, -0.42, 0.86, 0.39, neon(0xfff0d0, h + 0.01), 0.02)
        })
      k.at([0, y, -0.3], [1, 0, 0], [0, 0, 1], () =>
        k.round(1, () =>
          k.loft(
            M.steel,
            [0, 0.6].map((v) => round_.map((a) => [sin(a) * 0.82, v, cos(a) * 0.82]))
          )
        )
      )
      k.light([0, y, 0.9], shine[i], { h, reach: 3.6, power: 2, halo: 1.3 })
    })
    k.at([1.95, 4.0, 0], [1, 0.2, 0], [-0.2, 1, 0], () => {
      const p = [
          [0.2, 0],
          [0.34, 0.1],
          [0.62, 0.75],
          [0.7, 1.25],
          [0.58, 1.85],
          [0.32, 2.45],
          [0.235, 2.85],
          [0.27, 3.15],
          [0.36, 3.45],
          [0.34, 3.75],
          [0.2, 3.95],
          [0.001, 4.02],
        ],
        pin = mat(ENAMEL, 0xeee7d6, { g: 0.8, e: [90, 84, 70], h: 0.3 }),
        band_ = mat(ENAMEL, 0xb23326, { g: 0.8, e: [120, 26, 16], h: 0.3 })
      k.lathe((j) => (j === 5 || j === 7 ? band_ : pin), p, 14, 1)
    })
    k.bar(M.steel, [0.2, 4.6, 0], [1.8, 4.3, 0], 0.1, 0.1)
    k.bar(M.steel, [0.2, 6.4, 0], [1.5, 6.6, 0], 0.08, 0.08)
    k.light([2.0, 5.6, 1.4], 0xffe6c0, { h: 0.3, reach: 4, power: 2.5, halo: 0.6 })
    k.near(() => {
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * TAU + 0.1,
          l = i % 2 ? 0.75 : 1.15,
          q = [sin(a) * l, 10.2 + cos(a) * l, 0]
        k.rod(M.steel, [0, 10.2, 0], q, 0.02, 3)
        k.at(q, [1, 0, 0], [0, 1, 0], () =>
          k.lathe(
            lamp(0xffe2a0, 0.3 + i * 0.003, PLAIN, 0xf0e4c4),
            [
              [0.001, -0.06],
              [0.06, 0],
              [0.001, 0.06],
            ],
            5,
            2
          )
        )
      }
      k.light([0, 10.2, 0.4], 0xffd890, { h: 0.3, reach: 3, power: 1.4, halo: 2.0 })
    })
  })
  path(k, 0, 3.2, 5)
}

// ---- Metis Oil: white enamel, two bays, an office with a glass corner, a thin roof over the pumps ----
function pump(k, x, z) {
  k.at([x, 0.16, z], [1, 0, 0], [0, 1, 0], () => {
    const teal = mat(ENAMEL, 0x2f6f69, { g: 0.8 }),
      w = 0.29
    if (k.far) return k.box(teal, -w, 0, -0.22, w, 1.5, 0.22, 'd')
    k.box(teal, -w, 0, -0.22, w, 0.92, 0.22, 'd')
    k.box(IVORY, -w, 0.92, -0.22, w, 1.52, 0.22, 'd')
    k.box(M.chrome, -w - 0.02, 0.9, -0.24, w + 0.02, 0.94, 0.24)
    k.box(M.chrome, -w - 0.02, 1.5, -0.24, w + 0.02, 1.55, 0.24, 'd')
    for (const s of [1, -1])
      k.at([0, 0, 0], [s, 0, 0], [0, 1, 0], () => {
        const q = (m, x, y, X, Y, z) =>
          k.poly(m, [
            [x, y, z],
            [X, y, z],
            [X, Y, z],
            [x, Y, z],
          ])
        q(mat(PLAIN, 0x1c2426, { g: 0.7 }), -0.2, 1.06, 0.2, 1.42, 0.225)
        const dial = lamp(0xffe8b8, 0.33, PLAIN, 0xe8e2d0)
        q(dial, -0.15, 1.26, 0.15, 1.36, 0.23)
        q(dial, -0.15, 1.12, 0.15, 1.2, 0.23)
        board(k, 'gas', 0, 0.55, 0.48, 0.16, 0.225, 0x2f6f69, 0xefe6d0)
      })
    k.box(M.dark, w, 0.62, -0.05, w + 0.09, 0.98, 0.05, 'l')
    k.tube(
      M.black,
      [
        [w + 0.06, 0.62, 0.0],
        [w + 0.14, 0.28, 0.05],
        [w + 0.06, 0.1, 0.12],
        [0.1, 0.12, 0.26],
        [-0.05, 0.4, 0.26],
      ],
      0.022,
      4
    )
    k.at([0, 1.8, 0], [1, 0, 0], [0, 0, 1], () => {
      const r = 0.235,
        g = lamp(0xfff0cc, 0.31, PLAIN, 0xf0ead8)
      k.lathe(
        g,
        [
          [0.001, -0.1],
          [r * 0.9, -0.08],
          [r, 0],
          [r * 0.9, 0.08],
          [0.001, 0.1],
        ],
        12,
        0.8
      )
      k.lathe(
        neon(GOLD, 0.31),
        [
          [r + 0.02, -0.03],
          [r + 0.05, 0],
          [r + 0.02, 0.03],
        ],
        12,
        2
      )
    })
    k.light([0, 1.8, 0], 0xffe2b0, { h: 0.31, reach: 1.8, power: 1.2, halo: 0.5 })
  })
}
function station(k) {
  const white = mat(TILE, 0xe9e5d8, { g: 0.75 }),
    teal = mat(TILE, 0x2f6f69, { g: 0.75 }),
    scarlet = mat(ENAMEL, 0xa8382a, { g: 0.7 }),
    H = 4.1,
    x0 = -7.2,
    x1 = 7.2,
    D = 7.6,
    F = 0.14,
    office = { id: 133, h: 0.33 },
    Z = k.far ? 0.04 : -0.08
  const bay = (s, t) => ({
    s0: s,
    s1: t,
    y0: F,
    y1: 3.0,
    draw(k) {
      if (k.far) return shopPane(k, s, t, F, 3.0, 0.04, { id: 131, h: 0.36 })
      casing(k, teal, s, t, F, 3.0, 0.14, 0.05, -0.16, false)
      const h = (3.0 - F) / 5
      k.poly(M.white, [
        [s, F, -0.12],
        [t, F, -0.12],
        [t, F + h, -0.12],
        [s, F + h, -0.12],
      ])
      shopPane(k, s, t, F + h, 3.0, -0.12, { id: 131, h: 0.36, floor: F })
      for (let j = 1; j < 5; j++)
        k.box(M.white, s, F + h * j - 0.04, -0.12, t, F + h * j + 0.04, -0.07, 'blr')
      for (let i = 1; i < 4; i++)
        k.box(M.white, mix(s, t, i / 4) - 0.03, F, -0.12, mix(s, t, i / 4) + 0.03, 3.0, -0.08, 'bdu')
    },
  })
  const show = (s0, s1, y0, bars) => ({
    s0,
    s1,
    y0,
    y1: 2.95,
    draw(k) {
      shopPane(k, s0, s1, y0, 2.95, Z, office)
      if (k.far) return
      casing(k, M.steel, s0, s1, y0, 2.95, 0.07, 0.04, -0.08, y0 > 0.5)
      for (const u of bars) k.box(M.steel, u - 0.03, y0, -0.08, u + 0.03, 2.95, -0.02, 'bdu')
      if (y0 < 0.5) {
        k.box(M.chrome, s0 + 0.1, 1.05, -0.08, s1 - 0.1, 1.1, -0.02, 'b')
        k.box(M.steel, s0, 2.2, -0.08, s1, 2.28, -0.03, 'b')
      }
    },
  })
  wall(k, [x0, 0], [x1, 0], -0.5, H, {
    m: white,
    open: [show(0.5, 3.9, 0.75, [1.63, 2.77]), show(4.25, 5.35, F, []), bay(6.0, 9.6), bay(10.2, 13.8)],
  })
  wall(k, [x1, 0], [x1, -D], -0.5, H, {
    m: white,
    open: [window_(1.5, 2.7, 1.6, 2.6, { floor: F, id: 46, h: 0.5 }, { nx: 3, m: M.steel })],
  })
  wall(k, [x1, -D], [x0, -D], -0.5, H, { m: white })
  wall(k, [x0, -D], [x0, 0], -0.5, H, {
    m: white,
    open: [show(4.4, 7.1, 0.75, [5.75]), door(1.0, 1.9, F, 2.2, { floor: F, id: 46, h: 0.6 }, { m: teal })],
  })
  k.quad(FLATROOF, [x0, H - 0.3, 0], [x1, H - 0.3, 0], [x1, H - 0.3, -D], [x0, H - 0.3, -D], 2, 2)
  k.near(() => {
    for (const y of [3.35, 3.55, 3.75]) {
      k.box(teal, x0 - 0.03, y, -0.02, x1 + 0.03, y + 0.09, 0.05, 'b', 3.5)
      k.box(teal, x0 - 0.05, y, -D, x0, y + 0.09, 0.03, 'r', 3.5)
      k.box(teal, x1, y, -D, x1 + 0.05, y + 0.09, 0.03, 'l', 3.5)
    }
    k.box(M.steel, x0 - 0.06, H, -D - 0.05, x1 + 0.06, H + 0.08, 0.08, 'd', 3.5)
    board(k, 'service', 0.6, 3.17, 1.5, 0.26, 0.03, 0xe9e5d8, 0x9c3b2c)
    board(k, 'oil', 4.8, 3.17, 2.6, 0.26, 0.03, 0xe9e5d8, 0x9c3b2c)
  })
  k.at([-4.2, H + 0.1, 0], [1, 0, 0], [0, 1, 0], () => {
    const g = letters('METIS OIL', { wide: 1.2, gap: 0.28, fine: 1 })
    if (k.far) return k.box(haze(CORAL, 0.32, 0xa8382a), -2.4, 0.1, -0.05, 2.4, 0.9, 0.05, 'd')
    cutout(k, g, 0, 0.12, 0.8, 0.05, 0.1, 0.25, scarlet, M.steel)
    tubes(k, g, 0, 0.12, 0.8, 0.09, neon(CORAL, 0.32), 0.02)
    for (let i = 0; i < 4; i++)
      k.light([-1.9 + i * 1.27, 0.5, 0.5], CORAL, { h: 0.32, reach: 2.0, power: 1.2, halo: i % 2 ? 0.9 : 0 })
  })
  // Canopy: a thin slab on two raked legs, lights set into it
  const c0 = -6.2,
    c1 = 4.2,
    z0 = 1.0,
    z1 = 7.4,
    Y = 4.05
  k.quad(M.white, [c0, Y, z0], [c1, Y, z0], [c1, Y, z1], [c0, Y, z1], k.far ? 1 : 5, k.far ? 1 : 3)
  k.quad(FLATROOF, [c0, Y + 0.34, z1], [c1, Y + 0.34, z1], [c1, Y + 0.34, z0], [c0, Y + 0.34, z0], 2, 2)
  for (const [y, h, m, o] of [
    [Y, 0.12, teal, 0],
    [Y + 0.12, 0.14, white, 0.03],
    [Y + 0.26, 0.1, teal, 0],
  ])
    k.box(m, c0 - o, y, z0 - o, c1 + o, y + h, z1 + o, 'ud', 3.6)
  k.near(() => {
    k.tube(
      neon(GOLD, 0.31),
      [
        [c0 - 0.05, Y + 0.19, z0],
        [c0 - 0.05, Y + 0.19, z1 + 0.05],
        [(c0 + c1) / 2, Y + 0.19, z1 + 0.05],
        [c1 + 0.05, Y + 0.19, z1 + 0.05],
        [c1 + 0.05, Y + 0.19, z0],
      ],
      0.022,
      4
    )
    for (const x of [-4.7, -1, 2.7])
      for (const z of [2.4, 6.0]) {
        k.box(lamp(0xfff0cf, 0.31), x - 0.55, Y - 0.03, z - 0.14, x + 0.55, Y, z + 0.14, 'u')
        k.light([x, Y - 0.2, z], 0xffeac6, { h: 0.31, reach: 7, power: 4.2, halo: 0.9 })
      }
  })
  for (const x of [-4.4, 2.4]) {
    const a = 0.17,
      b = Y - 0.02,
      n = k.far ? 1 : 5,
      L = (p, q, r, t) => k.quad(M.white, p, q, r, t, 1, n)
    L([x - 0.12, a, 4.55], [x + 0.12, a, 4.55], [x + 0.12, b, 4.9], [x - 0.12, b, 4.9])
    L([x + 0.12, a, 3.95], [x - 0.12, a, 3.95], [x - 0.12, b, 3.4], [x + 0.12, b, 3.4])
    L([x + 0.12, a, 4.55], [x + 0.12, a, 3.95], [x + 0.12, b, 3.4], [x + 0.12, b, 4.9])
    L([x - 0.12, a, 3.95], [x - 0.12, a, 4.55], [x - 0.12, b, 4.9], [x - 0.12, b, 3.4])
    k.near(() => k.box(teal, x - 0.13, a, 3.9, x + 0.13, 0.95, 4.6, 'ud'))
    k.box(M.concrete, x - 1.9, -0.3, 3.75, x + 1.9, 0.16, 4.75, 'd', 2)
    pump(k, x - 1.05, 4.25)
    pump(k, x + 1.05, 4.25)
    k.near(() => {
      for (const s of [-1, 1])
        k.rod(M.white, [x + s * 1.75, 0.16, 4.25], [x + s * 1.75, 0.91, 4.25], 0.05, 6, 0.05, true)
      k.box(scarlet, x + 0.18, 0.16, 4.02, x + 0.5, 0.85, 4.48, 'd')
    })
  }
  // Forecourt slab, tyres, oil cans, air hose
  k.box(M.slab, x0 - 0.4, -0.4, 0, x1 + 0.4, 0.1, 8.2, 'db', k.far ? 8 : 3.4)
  k.near(() => {
    const tyre = (x, y, z) =>
      k.at([x, y, z], [1, 0, 0], [0, 1, 0], () =>
        k.lathe(
          M.rubber,
          [
            [0.22, 0],
            [0.36, 0.02],
            [0.38, 0.12],
            [0.36, 0.21],
            [0.22, 0.23],
          ],
          10,
          0.7
        )
      )
    for (let i = 0; i < 3; i++) tyre(-6.4, 0.12 + i * 0.24, 0.62)
    tyre(-5.5, 0.12, 0.6)
    k.box(scarlet, -1.38, 0.12, 0.1, -1.12, 1.5, 0.35, 'd')
    board(k, 'air', -1.25, 1.7, 0.5, 0.24, 0.2, 0xe9e5d8, 0x9c3b2c)
    for (let r = 0; r < 3; r++)
      for (let i = 0; i < 5; i++)
        k.box(
          mat(ENAMEL, [0x2f6f69, 0xc79a35, 0x9c3b2c][r], { g: 0.7 }),
          2.44 + i * 0.14,
          0.45 + r * 0.34,
          0.12,
          2.54 + i * 0.14,
          0.7 + r * 0.34,
          0.24,
          'bd'
        )
    for (const y of [0.42, 0.76, 1.1]) k.box(M.steel, 2.36, y, 0.08, 3.2, y + 0.03, 0.28)
  })
  // Sign on a pole: a disc in a ring of light
  k.at([x0 - 1.4, 0, 8.4], [1, 0, 0], [0, 1, 0], () => {
    k.keep(() => k.rod(M.white, [0, -0.5, 0], [0, 5.4, 0], 0.11, k.far ? 4 : 8, 0.09))
    k.at([0, 6.3, 0], [1, 0, 0], [0, 0, 1], () => {
      const r = 1.05
      k.lathe(
        (j) => (j < 1 || j > 2 ? IVORY : M.steel),
        [
          [0.001, -0.14],
          [r, -0.14],
          [r + 0.04, 0],
          [r, 0.14],
          [0.001, 0.14],
        ],
        20,
        0.5
      )
      k.near(() => {
        for (const s of [-0.16, 0.16])
          k.tube(
            neon(GOLD, 0.3),
            Array.from({ length: 20 }, (_, i) => [sin((i / 20) * TAU) * 0.92, s, cos((i / 20) * TAU) * 0.92]),
            0.026,
            4,
            true
          )
      })
    })
    k.near(() => {
      for (const s of [1, -1])
        k.at([0, 6.3, 0], [s, 0, 0], [0, 1, 0], () => {
          board(k, 'gas', 0, 0.02, 1.5, 0.5, 0.16, 0xe8e0cc, 0x9c3b2c, { h: 0.31 })
          board(k, 'price', 0, -1.75, 1.0, 0.52, 0.06, 0xe8e0cc, 0x22302e, { h: 0.33 })
        })
      k.box(M.steel, -0.54, 4.27, -0.05, 0.54, 4.83, 0.05, 'fb')
    })
    k.light([0, 6.3, 0.8], 0xffe0a0, { h: 0.3, reach: 4, power: 2, halo: 2.0 })
  })
  path(k, -1, 8.2, 12, 'drive')
}

// ---- The Amalthea: a picture house with a wedge of light over the pavement and its name up a fin ----
function cinema(k) {
  const w = 6.4,
    H = 10.4,
    D = 20,
    buff = mat(STUCCO, 0xc8b48c, { g: 0.12 }),
    wine = mat(TILE, 0x7c2f26, { g: 0.6 }),
    teal = mat(TILE, 0x2f5a58, { g: 0.6 }),
    Y = 3.75,
    y1 = Y + 1.55
  wall(k, [-w, 0], [w, 0], Y, H, { m: buff })
  for (const [a, b] of [
    [
      [w, 0],
      [w, -D],
    ],
    [
      [w, -D],
      [-w, -D],
    ],
    [
      [-w, -D],
      [-w, 0],
    ],
  ])
    wall(k, a, b, -0.6, H - 0.6, { m: M.brick, floors: [2.7, 6.2] })
  k.quad(FLATROOF, [-w, H - 0.8, 0], [w, H - 0.8, 0], [w, H - 0.8, -D], [-w, H - 0.8, -D], 2, 3)
  // Side walls: old advertising, coping, a way out with an iron stair, windows bricked up long ago
  for (const s of [-1, 1])
    k.at([s * w, 0, 0], [0, 0, -s], [0, 1, 0], () => {
      const f = (x) => (s > 0 ? x : -x) // x: metres back from the front
      if (s > 0)
        mural(
          k,
          8.4,
          5.0,
          13.0,
          5.6,
          0x2c4c4e,
          0xd8cfb4,
          [
            ['milk', -1.4, 0.95, 9.6, 1.8, 0xe4dac0],
            ['fresh', -1.4, -1.35, 8.4, 1.0, 0xc9a45c],
          ],
          8,
          (q) => {
            q(0xe4dac0, [
              [4.1, -2.3],
              [5.7, -2.3],
              [5.7, 0.35],
              [5.3, 1.05],
              [5.3, 1.7],
              [4.5, 1.7],
              [4.5, 1.05],
              [4.1, 0.35],
            ])
            q(0xa8402c, [
              [4.4, 1.7],
              [5.4, 1.7],
              [5.4, 2.05],
              [4.4, 2.05],
            ])
          }
        )
      else
        mural(k, -8.4, 5.0, 13.0, 5.4, 0xc6b48a, 0x7c2f26, [
          ['gas', 0, 0.8, 10.4, 2.1, 0x8c2f22],
          ['tires', 0, -1.5, 10.4, 1.0, 0x2c3f44],
        ])
      k.box(M.stone, f(0.4), H - 0.62, -0.3, f(D), H - 0.44, 0.1, 'd', 4)
      k.near(() => {
        k.rod(M.cream, [f(15.5), -0.3, 0.12], [f(15.5), H - 0.6, 0.12], 0.07, 6)
        k.box(M.zinc, f(15.5) - 0.16, H - 1.0, 0, f(15.5) + 0.16, H - 0.68, 0.24)
        for (const x of [16.6, 18.6]) {
          k.box(paint(M.pale, 0xa88c74), f(x) - 0.5, 5.6, -0.05, f(x) + 0.5, 7.4, 0.004, 'bdlru')
          k.box(M.stone, f(x) - 0.62, 5.48, 0, f(x) + 0.62, 5.6, 0.1, 'b')
        }
        const d = f(17.4)
        k.box(mat(PLAIN, 0x54605a, { g: 0.35 }), d - 0.55, 1.2, 0, d + 0.55, 3.4, 0.05, 'b')
        k.box(M.iron, d - 0.9, 1.1, 0.02, d + 0.9, 1.18, 1.3, '')
        for (const [a, z] of [
          [-0.88, 1.28],
          [0.88, 1.28],
          [0.88, 0.05],
        ])
          k.bar(M.iron, [d + a, -0.3, z], [d + a, 2.2, z], 0.05)
        k.bar(M.iron, [d - 0.88, 2.16, 1.28], [d + 0.88, 2.16, 1.28], 0.05)
        k.bar(M.iron, [d - 0.88, 1.68, 1.28], [d + 0.88, 1.68, 1.28], 0.03)
        for (let i = 0; i < 5; i++)
          k.box(
            M.iron,
            d - 0.95 - i * 0.27,
            0.92 - i * 0.2,
            0.1,
            d - 0.68 - i * 0.27,
            0.96 - i * 0.2,
            1.2,
            ''
          )
        k.bar(M.iron, [d - 0.9, 2.1, 1.28], [d - 2.1, 1.0, 1.28], 0.04)
        board(k, 'exit', d, 3.7, 1.3, 0.3, 0.06, 0xe8e0cc, 0x8c2f22, { h: 0.33 })
        k.light([d, 3.6, 0.7], LAMP, { h: 0.33, reach: 5, power: 3, halo: 0.6 })
      })
    })
  // Stepped top, ribs in relief, a tiled band
  k.box(buff, -3.6, H, -0.6, 3.6, H + 0.9, 0, 'd', 2.4)
  k.box(buff, -1.9, H + 0.9, -0.6, 1.9, H + 1.7, 0, 'd')
  k.box(teal, -w - 0.03, H - 0.02, -0.4, w + 0.03, H + 0.12, 0.06, 'd', 3)
  k.near(() => {
    k.box(teal, -3.64, H + 0.88, -0.4, 3.64, H + 1.0, 0.06, 'd', 3)
    k.box(teal, -1.94, H + 1.68, -0.4, 1.94, H + 1.8, 0.06, 'd')
    for (let i = 0; i < 9; i++) {
      const x = (i - 4) * 0.62
      k.box(
        i % 2 ? teal : buff,
        x - 0.14,
        Y + 1.9,
        0,
        x + 0.14,
        H + 0.75 - abs(i - 4) * 0.22,
        0.18 - abs(i - 4) * 0.02,
        'b',
        2.4
      )
    }
    for (const s of [-1, 1])
      for (let i = 0; i < 3; i++) {
        const x = s * (4.0 + i * 0.75)
        k.box(wine, x - 0.12, Y + 2.2, 0, x + 0.12, H - 0.5 - i * 0.3, 0.1, 'b', 2.4)
      }
    for (const x of [-1.6, 1.6])
      k.light([x, Y + 2.0, 1.2], 0xffd090, { h: 0.33, reach: 7, power: 5, halo: 0 })
  })
  // Marquee: a blunt wedge, white light boxes with the film, rows of bulbs along both edges
  const P = [
      [-w + 0.2, 0],
      [-w + 0.2, 1.2],
      [-1.6, 3.6],
      [1.6, 3.6],
      [w - 0.2, 1.2],
      [w - 0.2, 0],
    ],
    box_ = lamp(0xfff2d4, 0.32, PLAIN, 0xf0ead8)
  k.poly(M.white, P.map(([x, z]) => [x, Y, z]).reverse())
  k.poly(
    paint(M.concrete, 0x8d8a82),
    P.map(([x, z]) => [x, y1, z])
  )
  for (let i = 0; i < P.length - 1; i++) {
    const a = P[i],
      b = P[i + 1],
      l = hypot(b[0] - a[0], b[1] - a[1])
    k.at([a[0], 0, a[1]], [(b[0] - a[0]) / l, 0, (b[1] - a[1]) / l], [0, 1, 0], () => {
      if (k.far)
        return k.poly(box_, [
          [0, Y, 0],
          [l, Y, 0],
          [l, y1, 0],
          [0, y1, 0],
        ])
      k.box(wine, 0, Y, -0.12, l, Y + 0.24, 0.05, 'b', 2.5)
      k.box(wine, 0, y1 - 0.22, -0.12, l, y1, 0.05, 'b', 2.5)
      if (i === 0 || i === 4)
        k.poly(box_, [
          [0, Y + 0.24, 0],
          [l, Y + 0.24, 0],
          [l, y1 - 0.22, 0],
          [0, y1 - 0.22, 0],
        ])
      else {
        board(k, i === 2 ? 'feature' : 'tonight', l / 2, y1 - 0.5, l, 0.54, 0, 0xf0ead8, 0x7c2f26, {
          h: 0.32,
        })
        board(k, i === 2 ? 'film' : 'stars', l / 2, Y + 0.51, l, 0.56, 0, 0xf0ead8, 0x1f1d1a, { h: 0.32 })
      }
      for (const y of [Y + 0.24, y1 - 0.22])
        k.tube(
          neon(CORAL, 0.31),
          [
            [0.02, y, 0.07],
            [l - 0.02, y, 0.07],
          ],
          0.022,
          4
        )
      for (let j = 0; 0.2 + j * 0.42 < l - 0.1; j++)
        for (const y of [Y + 0.1, y1 - 0.09])
          k.at([0.2 + j * 0.42, y, 0.05], [1, 0, 0], [0, 0, 1], () =>
            k.lathe(
              lamp(0xffe0a0, 0.3 + (j % 3) * 0.006, PLAIN, 0xf4e8cc),
              [
                [0.045, 0],
                [0.036, 0.04],
                [0.001, 0.06],
              ],
              4,
              2
            )
          )
    })
  }
  k.near(() => {
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 7; j++) {
        const z = 0.6 + i * 1.1,
          x = (j - 3) * (1.6 - i * 0.42)
        k.box(lamp(0xffe2ac, 0.31, PLAIN, 0xf4e8cc), x - 0.06, Y - 0.05, z - 0.06, x + 0.06, Y, z + 0.06, 'u')
      }
    for (const [x, z] of [
      [-4, 1],
      [-1.4, 1.8],
      [1.4, 1.8],
      [4, 1],
    ])
      k.light([x, Y - 0.25, z], 0xffdca0, { h: 0.31, reach: 6, power: 5, halo: 0.4 })
    for (const [x, z] of [
      [-4, 3.0],
      [0, 4.2],
      [4, 3.0],
    ])
      k.light([x, Y + 0.8, z], 0xfff0d0, { h: 0.32, reach: 5, power: 2, halo: x ? 0 : 1.4 })
  })
  // Lobby: tiled piers, poster cases, a row of glass doors, a round ticket booth
  k.box(wine, -w, -0.6, -0.4, -4.9, Y, 0, 'bu', 2.2)
  k.box(wine, 4.9, -0.6, -0.4, w, Y, 0, 'bu', 2.2)
  k.box(M.slab, -4.9, -0.5, -2.6, 4.9, 0.12, 0.9, 'db', 2.4)
  shopPane(k, -4.9, 4.9, 0.12, Y, -2.4, { id: 132, w: 2, h: 0.31, floor: 0.12, c: 0xffcf90 })
  k.near(() => {
    k.quad(
      M.white,
      [-4.9, Y - 0.02, -2.4],
      [4.9, Y - 0.02, -2.4],
      [4.9, Y - 0.02, 0],
      [-4.9, Y - 0.02, 0],
      3,
      1
    )
    k.poly(wine, [
      [-4.9, 0.12, 0],
      [-4.9, 0.12, -2.4],
      [-4.9, Y, -2.4],
      [-4.9, Y, 0],
    ])
    k.poly(wine, [
      [4.9, 0.12, -2.4],
      [4.9, 0.12, 0],
      [4.9, Y, 0],
      [4.9, Y, -2.4],
    ])
    for (let i = 0; i <= 8; i++) {
      const x = -4.9 + i * 1.225
      k.box(M.steel, x - 0.05, 0.12, -2.4, x + 0.05, Y, -2.32, 'bdu')
      if (i % 2) k.box(M.chrome, x - 0.16, 0.9, -2.33, x + 0.16, 1.5, -2.27, 'b')
    }
    k.box(M.steel, -4.9, 2.35, -2.4, 4.9, 2.47, -2.32, 'b')
    for (const x of [-2.5, 2.5])
      k.light([x, Y - 0.4, -1.2], 0xffd090, { h: 0.31, reach: 5, power: 4, halo: 0 })
    for (const s of [-1, 1]) {
      const c = s < 0 ? 0x35505a : 0x8a4a30,
        X = s * 5.65,
        q = (m, x, y, X, Y, z) =>
          k.poly(m, [
            [x, y, z],
            [X, y, z],
            [X, Y, z],
            [x, Y, z],
          ])
      k.box(M.chrome, X - 0.52, 0.85, 0, X + 0.52, 2.55, 0.08, 'b')
      q(mat(PLAIN, c, { g: 0.5, e: hex(c), h: 0.33 }), X - 0.44, 0.93, X + 0.44, 2.47, 0.085)
      board(k, 'film', X, 1.2, 0.84, 0.2, 0.09, c, 0xeee0c0)
      k.poly(mat(PLAIN, s < 0 ? 0xd9b26a : 0x24364a), [
        [X - 0.25, 1.5, 0.09],
        [X + 0.25, 1.5, 0.09],
        [X + 0.05, 2.25, 0.09],
        [X - 0.1, 2.2, 0.09],
      ])
    }
    k.at([0, 0.12, -0.75], [1, 0, 0], [0, 1, 0], () => {
      k.lathe(
        wine,
        [
          [0.72, 0],
          [0.72, 1.0],
        ],
        12,
        1
      )
      k.lathe(
        M.chrome,
        [
          [0.74, 1.0],
          [0.78, 1.03],
          [0.74, 1.06],
        ],
        12,
        1
      )
      k.lathe(
        mat(GLASS, 0x505a50, { g: 0.9 }),
        [
          [0.7, 1.06],
          [0.7, 2.2],
        ],
        12,
        1
      )
      k.lathe(
        IVORY,
        [
          [0.76, 2.2],
          [0.8, 2.3],
          [0.76, 2.42],
          [0.001, 2.55],
        ],
        12,
        0.8
      )
      board(k, 'tickets', 0, 2.31, 0.8, 0.18, 0.82, 0xe8e0cc, 0x7c2f26)
    })
  })
  // Fin with the name, letter under letter, and a crescent on top
  k.at([w - 0.9, 0, 0], [1, 0, 0], [0, 1, 0], () => {
    const a = Y + 1.75,
      b = H + 3.0,
      z = 1.9,
      t = 'AMALTHEA',
      h = (b - a - 0.5) / 8
    k.box(teal, -0.2, a, 0.1, 0.2, b, z, '', 3)
    k.near(() => k.box(M.steel, -0.22, a, z, 0.22, b + 0.02, z + 0.06, 'b', 3))
    for (const s of [1, -1])
      k.at([s * 0.2, 0, 1.0], [0, 0, -s], [0, 1, 0], () => {
        if (k.far)
          return k.poly(haze(GOLD, 0.3, 0xcaa050), [
            [-0.5, a + 0.2, 0.02],
            [0.5, a + 0.2, 0.02],
            [0.5, b - 0.3, 0.02],
            [-0.5, b - 0.3, 0.02],
          ])
        for (let i = 0; i < 8; i++) {
          const g = letters(t[i], { wide: 1.25 }),
            y = b - 0.25 - h * (i + 1) + 0.12
          cutout(k, g, 0, y, h * 0.76, 0.06, 0, 0.24, IVORY)
          tubes(k, g, 0, y, h * 0.76, 0.1, neon(GOLD, 0.3 + i * 0.008), 0.02)
        }
        for (const x of [-0.82, 0.82])
          k.tube(
            neon(CORAL, 0.3),
            [
              [x, a + 0.12, 0.05],
              [x, b - 0.12, 0.05],
            ],
            0.022,
            4
          )
      })
    k.near(() => {
      for (let i = 0; i < 5; i++)
        for (const s of [-1, 1])
          k.light([s * 0.9, mix(a + 0.6, b - 0.6, i / 4), 1.0], i % 2 ? GOLD : CORAL, {
            h: 0.3,
            reach: 3.6,
            power: 2.4,
            halo: i % 2 ? 1.1 : 0.8,
          })
      k.tube(
        neon(0xffe0a0, 0.31),
        Array.from({ length: 9 }, (_, i) => {
          const f = -0.4 + (i / 8) * 3.9
          return [0, b + 0.62 + cos(f) * 0.5, 1.0 + sin(f) * 0.5]
        }),
        0.05,
        5
      )
    })
  })
  path(k, 0, 0.9, 8)
}

// ---- Barriers and race day ----
const TWINE = mat(PLAIN, 0x6d4a26, { g: 0.05 }),
  STRAWS = mat(STRAW, 0xc9a24e, { g: 0.04 }),
  RED_ = mat(PLAIN, 0xa23a2c, { g: 0.25 }),
  CHALK = mat(PLAIN, 0xdcd5c4, { g: 0.25 }),
  SKY_ = mat(PLAIN, 0x4d7384, { g: 0.2 }),
  OCHRE = mat(PLAIN, 0xc2922f, { g: 0.2 })
const both = (k, m, p, M_ = m) => {
  k.poly(m, p)
  k.poly(M_, [...p].reverse())
}
// Bale of hay: 1.2 long, .5 high, .6 deep, sides pressed out between the strings
function bale(k, x, y, z, a = 0, seed = 1) {
  k.turn(x, y, z, a, () => {
    if (k.far) return k.box(STRAWS, -0.6, 0, -0.3, 0.6, 0.5, 0.3, 'd')
    if (k.level) {
      const R = [-0.6, -0.56, -0.31, -0.29, 0.29, 0.31, 0.56, 0.6].map((x, i) => {
        const f = [0.88, 1, 1, 0.96, 0.96, 1, 1, 0.88][i]
        return [
          [-0.28, 0.01],
          [-0.28, 0.49],
          [0.28, 0.49],
          [0.28, 0.01],
        ].map(([z, y]) => [x, 0.25 + (y - 0.25) * f, z * f])
      })
      k.loft(
        STRAWS,
        [0, 1, 6, 7].map((i) => R[i])
      )
      k.poly(STRAWS, R[7])
      k.poly(STRAWS, [...R[0]].reverse())
      return
    }
    const r = dice(seed * 7 + 3),
      X = [-0.6, -0.57, -0.34, -0.3, -0.26, 0, 0.26, 0.3, 0.34, 0.57, 0.6],
      f = [0.86, 0.97, 1.01, 0.94, 1.01, 1.03, 1.01, 0.94, 1.01, 0.97, 0.86],
      jit = () => (r() - 0.5) * 0.02
    const ring = X.map((x, i) =>
      [
        [-0.25, -0.24],
        [0.25, -0.24],
        [0.29, -0.2],
        [0.29, 0.2],
        [0.25, 0.24],
        [-0.25, 0.24],
        [-0.29, 0.2],
        [-0.29, -0.2],
        [-0.25, -0.24],
      ].map(([z, y]) => [x + jit(), 0.25 + y * f[i] + (abs(y) > 0.21 ? jit() : 0), z * f[i]])
    )
    for (const q of ring) q[8] = q[0]
    k.round(0.9, () =>
      k.loft(
        STRAWS,
        ring.map((q) => [...q].reverse())
      )
    )
    k.poly(STRAWS, ring.at(-1).slice(0, 8).reverse())
    k.poly(STRAWS, ring[0].slice(0, 8))
    for (const s of [-0.3, 0.3]) {
      k.box(TWINE, s - 0.008, 0.012, -0.283, s + 0.008, 0.482, 0.283, 'lrd')
    }
  })
}
const haybale = (k) => bale(k, 0, 0, 0, 0, 1)
function haystack(k) {
  bale(k, -0.63, 0, 0, 0.03, 2)
  bale(k, 0.63, 0, 0.02, -0.04, 3)
  bale(k, 0.05, 0.5, 0.02, 0.07, 4)
}
// Tyres in four stacks, 2.4 m along x, painted in turn. The paint has seen summers
function tyrewall(k) {
  for (let i = 0; i < 4; i++) {
    const x = -0.9 + i * 0.6,
      m = i % 2 ? mat(PLAIN, 0xcdc6b4, { g: 0.12 }) : mat(PLAIN, 0x96382b, { g: 0.12 })
    k.at([x, 0, ((i % 2) - 0.5) * 0.05], [1, 0, 0], [0, 1, 0], () => {
      if (k.far) return k.box(paint(m, i % 2 ? 0x8f8a7e : 0x6c2c22), -0.27, 0, -0.27, 0.27, 0.95, 0.27, 'd')
      if (k.level) {
        const l = []
        for (let j = 0; j < 5; j++) l.push([0.262, j * 0.19], [0.3, j * 0.19 + 0.06], [0.3, j * 0.19 + 0.13])
        l.push([0.255, 0.94], [0.08, 0.9])
        return k.loose(0.03, () =>
          k.lathe(
            (j) => (j % 3 === 2 || j > 14 ? M.rubber : (j * 7 + i * 3) % 11 === 0 ? paint(m, 0x5c4a3e) : m),
            l,
            6,
            1.2
          )
        )
      }
      const l = []
      for (let j = 0; j < 5; j++)
        l.push(
          [0.255, j * 0.19 + 0.012],
          [0.3, j * 0.19 + 0.045],
          [0.3, j * 0.19 + 0.145],
          [0.255, j * 0.19 + 0.178]
        )
      l.push([0.17, 0.94], [0.16, 0.8], [0.001, 0.79])
      k.lathe(
        (j) =>
          j > 20 ? M.rubber : j % 4 === 3 ? M.rubber : (j * 7 + i * 3) % 11 === 0 ? paint(m, 0x5c4a3e) : m,
        l,
        10,
        0.8
      )
    })
  }
  k.near(() => k.box(M.rubber, -1.18, 0.86, 0.24, 1.18, 0.93, 0.31, ''))
}
// Trestle of the police: striped plank on two pairs of legs
function sawhorse(k, sign) {
  const w = 1.2,
    stripe = (y0, y1, z, s) => {
      const n = 8,
        h = y1 - y0
      k.at([0, 0, z], [s, 0, 0], [0, 1, 0], () => {
        for (let i = -1; i < n; i++) {
          const a = -w + (i * 2 * w) / n,
            b = a + (2 * w) / n,
            e = h * 0.9,
            c = (v) => clamp(v, -w, w),
            p = [
              [c(a), y0, 0],
              [c(b), y0, 0],
              [c(b + e), y1, 0],
              [c(a + e), y1, 0],
            ]
          if (p[1][0] - p[0][0] + p[2][0] - p[3][0] > 0.01) k.poly(i & 1 ? RED_ : CHALK, p)
        }
      })
    }
  if (k.far) {
    both(k, CHALK, [
      [-w, 0.72, 0],
      [w, 0.72, 0],
      [w, 0.98, 0],
      [-w, 0.98, 0],
    ])
    for (const x of [-0.9, 0.9])
      both(k, M.wood, [
        [x - 0.05, 0, 0],
        [x + 0.05, 0, 0],
        [x + 0.05, 0.72, 0],
        [x - 0.05, 0.72, 0],
      ])
    return
  }
  stripe(0.74, 0.98, 0.022, 1)
  stripe(0.74, 0.98, -0.022, -1)
  k.box(CHALK, -w, 0.74, -0.022, w, 0.98, 0.022, 'fb')
  stripe(0.42, 0.56, 0.022, 1)
  k.box(CHALK, -w, 0.42, -0.022, w, 0.56, 0.022, 'f')
  for (const x of [-0.88, 0.88])
    for (const s of [-1, 1]) k.bar(M.wood, [x, 0, s * 0.3], [x, 0.92, s * 0.045], 0.09, 0.04, 'd')
  for (const x of [-0.88, 0.88]) k.box(M.wood, x - 0.03, 0.22, -0.24, x + 0.03, 0.28, 0.24, 'fb')
  if (sign) {
    k.box(CHALK, -0.5, 0.98, -0.015, 0.5, 1.42, 0.015, 'd')
    board(k, 'closed', 0, 1.2, 0.96, 0.34, 0.018, 0xdcd5c4, 0x8c2f24)
  } else {
    k.at([0.6, 0.98, 0], [1, 0, 0], [0, 1, 0], () =>
      k.lathe(
        mat(ENAMEL, 0xc07a22, { g: 0.8, e: hex(0xff9a38), h: 0.28 }),
        [
          [0.03, 0],
          [0.075, 0.04],
          [0.08, 0.14],
          [0.05, 0.2],
          [0.001, 0.22],
        ],
        7,
        0.9
      )
    )
    k.light([0.6, 1.1, 0], 0xff9a38, { h: 0.28, halo: 0.5 })
  }
}
// A curved cloth: P(x,y) places a point of it, n columns. name of a sign or null, ink over c, back: what the far side shows
function cloth(k, P, x0, x1, y0, y1, c, name, ink, n = 12, cut = false) {
  const f = (m, a, b, A, B, uv) => k.poly(m, [P(a, b), P(A, b), P(A, B), P(a, B)], uv),
    plain = mat(PLAIN, c, { g: 0.05 }),
    cols = (a, b, N, fn) => {
      for (let i = 0; i < N; i++) fn(mix(a, b, i / N), mix(a, b, (i + 1) / N))
    }
  if (!name) return cols(x0, x1, n, (a, b) => f(plain, a, y0, b, y1))
  const s = SIGNS[name].at,
    asp = s.full / s.tall,
    h = min(y1 - y0, (x1 - x0) / asp),
    w = h * asp,
    a0 = (x0 + x1 - w) / 2,
    b0 = (y0 + y1 - h) / 2,
    m = mat(SIGN, c, { w: SIGNS[name][1] + (cut ? 32 : 0), e: hex(ink), g: 0.05 }),
    u = (x) => mix(s.u0, s.u1, (x - a0) / w)
  cols(a0, a0 + w, max(2, round((n * w) / (x1 - x0))), (a, b) =>
    f(m, a, b0, b, b0 + h, [
      [u(a), s.v0],
      [u(b), s.v0],
      [u(b), s.v1],
      [u(a), s.v1],
    ])
  )
  if (a0 - x0 > 0.01) {
    cols(x0, a0, 2, (a, b) => f(plain, a, y0, b, y1))
    cols(a0 + w, x1, 2, (a, b) => f(plain, a, y0, b, y1))
  }
  if (b0 - y0 > 0.01)
    for (const [a, b] of [
      [y0, b0],
      [b0 + h, y1],
    ])
      cols(a0, a0 + w, max(2, n >> 1), (p, q) => f(plain, p, a, q, b))
}
const mast = (k, x, h, r = 0.075) => {
  k.keep(() => k.rod(M.white, [x, -0.5, 0], [x, h, 0], r, k.far ? 3 : 8, r * 0.7))
  k.near(() => {
    k.at([x, h, 0], [1, 0, 0], [0, 1, 0], () =>
      k.lathe(
        mat(ENAMEL, 0xc09a3c, { g: 0.8 }),
        [
          [0.001, -0.02],
          [0.09, 0.05],
          [0.09, 0.12],
          [0.001, 0.19],
        ],
        8,
        2
      )
    )
    k.at([x, 0, 0], [1, 0, 0], [0, 1, 0], () =>
      k.lathe(
        M.concrete,
        [
          [0.32, -0.3],
          [0.32, 0.1],
          [0.26, 0.16],
          [0.001, 0.16],
        ],
        8,
        0.6
      )
    )
  })
}
const SPAN = 8 // half the way from pole to pole
// Pennants on a string from kerb to kerb
function bunting(k) {
  const y = (x) => 4.55 + 1.55 * (x / SPAN) ** 2,
    wave = (x) => 0.1 * sin(x * 1.7) + 0.05 * sin(x * 4.1)
  for (const x of [-SPAN, SPAN]) mast(k, x, 6.2)
  const n = k.far ? 8 : 26
  k.near(() =>
    k.tube(
      M.black,
      Array.from({ length: 17 }, (_, i) => {
        const x = mix(-SPAN, SPAN, i / 16)
        return [x, y(x), 0]
      }),
      0.009,
      3
    )
  )
  const C = [RED_, CHALK, SKY_, OCHRE, CHALK, mat(PLAIN, 0x5f7350, { g: 0.2 })]
  for (let i = 0; i < n; i++) {
    const l = (2 * SPAN) / n,
      x = -SPAN + (i + 0.5) * l,
      w = l * 0.4,
      d = k.far ? 0.35 : 0.4,
      z = wave(x)
    both(k, C[(i * 5 + (i >> 2)) % 6], [
      [x - w, y(x - w) - 0.01, 0],
      [x, y(x) - d, z],
      [x + w, y(x + w) - 0.01, 0],
    ])
  }
}
// The cloth over the line. START to those who come, FINISH to those who look back
function banner(k) {
  for (const x of [-SPAN, SPAN]) mast(k, x, 6.4, 0.095)
  const x1 = 6.1,
    y0 = 4.15,
    h = 1.62,
    sag = (x) => -0.22 * (1 - (x / SPAN) ** 2)
  for (const s of [1, -1]) {
    const Q = (x, y) => [
      s * x,
      y + sag(x),
      s * 0.012 + 0.1 * sin(s * x * 1.3) * (1 - (y - y0) / h) + 0.03 * sin(s * x * 3.7),
    ]
    cloth(k, Q, -4.9, 4.9, y0 + 0.62, y0 + h, 0xded7c5, s > 0 ? 'start' : 'finish', 0x8c2f24, 14)
    cloth(k, Q, -4.9, 4.9, y0 + 0.06, y0 + 0.62, 0x8c2f24, 'prix', 0xe8dfc8, 14)
    for (const e of [-1, 1])
      for (let i = 0; i < 3; i++)
        for (let j = 0; j < 4; j++) {
          const a = e * (4.9 + i * 0.4),
            b = e * (5.3 + i * 0.4),
            c = y0 + 0.06 + (j * (h - 0.06)) / 4,
            d = c + (h - 0.06) / 4,
            q = [Q(min(a, b), c), Q(max(a, b), c), Q(max(a, b), d), Q(min(a, b), d)]
          k.poly((i + j) % 2 ? CHALK : mat(PLAIN, 0x1d1c1a, { g: 0.05 }), q)
        }
  }
  k.near(() => {
    for (const s of [-1, 1])
      for (const y of [y0 + 0.1, y0 + h])
        k.tube(
          M.black,
          [
            [s * SPAN, y + 0.18, 0],
            [s * 7, y + sag(7) + 0.06, 0],
            [s * x1, y + sag(x1), 0],
          ],
          0.012,
          3
        )
    k.tube(
      M.black,
      Array.from({ length: 9 }, (_, i) => {
        const x = mix(-x1, x1, i / 8)
        return [x, y0 + h + sag(x), 0]
      }),
      0.014,
      3
    )
  })
}
// Tall pole with the flag of the town: a ring of land round a sun, on faded green and cream
function flagpole(k) {
  mast(k, 0, 8.6, 0.085)
  const P = (x, y) => [
      0.08 + x,
      y - 0.1 * x * x * 0.35,
      0.16 * sin(x * 3.1 + 0.4) * x * 0.55 + 0.05 * sin(x * 6 + y),
    ],
    B = (s) => (x, y) => {
      const q = P(s > 0 ? x : 2.3 - x, y)
      q[2] += s * 0.006
      return q
    },
    n = k.far ? 3 : 9
  for (const s of [1, -1]) {
    const Q = B(s)
    cloth(k, Q, 0, 2.3, 8.05, 8.45, 0x3f6a5c, null, 0, n)
    cloth(k, Q, 0, 2.3, 7.45, 8.05, 0xdcd3bc, null, 0, n)
    cloth(k, Q, 0, 2.3, 7.05, 7.45, 0x3f6a5c, null, 0, n)
    k.near(() => {
      const c = [1.15, 7.75],
        r = (R, a) => {
          const q = Q(c[0] + sin(a) * R, c[1] + cos(a) * R)
          q[2] += s * 0.012
          return q
        }
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * TAU,
          b = ((i + 1) / 16) * TAU
        k.poly(RED_, [r(0.2, a), r(0.2, b), r(0.27, b), r(0.27, a)].reverse())
        if (i < 8) k.poly(OCHRE, [r(0, 0), r(0.1, a * 2), r(0.1, b * 2)].reverse())
      }
    })
  }
  k.near(() =>
    k.tube(
      M.black,
      [
        [0.09, 1.1, 0.05],
        [0.085, 8.5, 0.02],
      ],
      0.006,
      3
    )
  )
}

// ---- Small things along the kerb ----
function hydrant(k) {
  const m = mat(ENAMEL, 0x9c3427, { g: 0.55 }),
    c = mat(ENAMEL, 0xc9c2b0, { g: 0.5 })
  if (k.far) return k.box(m, -0.13, 0, -0.13, 0.13, 0.78, 0.13, 'd')
  k.lathe(
    (j) => (j > 6 ? c : m),
    [
      [0.17, -0.05],
      [0.17, 0.05],
      [0.12, 0.07],
      [0.115, 0.44],
      [0.15, 0.46],
      [0.15, 0.52],
      [0.13, 0.54],
      [0.125, 0.62],
      [0.08, 0.7],
      [0.035, 0.73],
      [0.035, 0.79],
      [0.001, 0.79],
    ],
    10,
    0.7
  )
  for (const [x, z, r] of [
    [1, 0, 0.055],
    [-1, 0, 0.055],
    [0, 1, 0.075],
  ])
    k.at([x * 0.11, 0.36, z * 0.11], [z || 0, 0, -x || 0], [x, 0, z], () =>
      k.lathe(
        c,
        [
          [r, -0.02],
          [r, 0.05],
          [r * 1.25, 0.05],
          [r * 1.25, 0.1],
          [0.02, 0.11],
          [0.02, 0.14],
          [0.001, 0.14],
        ],
        7,
        0.6
      )
    )
}
// Letter box of the post office: a round-topped steel bin
function postbox(k) {
  const m = mat(ENAMEL, 0x33513f, { g: 0.5 }),
    w = 0.27,
    d = 0.25,
    R = []
  for (let i = 0; i <= 6; i++) {
    const a = (i / 6) * PI
    R.push([cos(a) * d, 1.0 + sin(a) * 0.25])
  }
  const out = [[d, 0.16], ...R, [-d, 0.16]]
  k.round(0.7, () =>
    k.loft(
      m,
      out.map(([z, y]) => [
        [-w, y, z],
        [w, y, z],
      ])
    )
  )
  for (const s of [1, -1]) {
    const p = out.map(([z, y]) => [s * w, y, z])
    k.poly(m, s > 0 ? p : p.reverse())
  }
  if (k.far) return
  for (const x of [-0.22, 0.22])
    for (const z of [-0.2, 0.2]) k.box(m, x - 0.03, 0, z - 0.03, x + 0.03, 0.17, z + 0.03, 'ud')
  k.poly(M.black, [
    [-0.17, 1.02, 0.262],
    [0.17, 1.02, 0.262],
    [0.17, 1.05, 0.258],
    [-0.17, 1.05, 0.258],
  ])
  k.box(m, -0.2, 1.055, 0.22, 0.2, 1.08, 0.3, 'b')
  k.poly(CHALK, [
    [-0.1, 0.62, 0.252],
    [0.1, 0.62, 0.252],
    [0.1, 0.84, 0.252],
    [-0.1, 0.84, 0.252],
  ])
}
// Tin box on a post at the end of the drive, its flag up
function mailbox(k) {
  k.box(M.grey, -0.05, -0.3, -0.05, 0.05, 1.0, 0.05, 'd')
  if (k.far) return k.box(M.steel, -0.1, 1.0, -0.25, 0.1, 1.24, 0.25, 'd')
  k.bar(M.grey, [0, 0.62, -0.04], [0, 0.98, -0.22], 0.05, 0.05)
  const R = [[0.1, 0]]
  for (let i = 0; i <= 6; i++) {
    const a = (i / 6) * PI
    R.push([cos(a) * 0.1, 0.13 + sin(a) * 0.1])
  }
  R.push([-0.1, 0], [0.1, 0])
  k.at([0, 1.0, 0], [1, 0, 0], [0, 1, 0], () => {
    k.round(0.7, () => k.loft(M.steel, [-0.25, 0.25].map((z) => R.map(([x, y]) => [x, y, z])).reverse()))
    k.poly(
      M.steel,
      R.slice(0, -1).map(([x, y]) => [x, y, 0.25])
    )
    k.poly(
      M.steel,
      R.slice(0, -1)
        .map(([x, y]) => [x, y, -0.25])
        .reverse()
    )
    k.box(M.chrome, -0.02, 0.19, 0.25, 0.02, 0.22, 0.28, 'b')
    k.box(RED_, 0.1, 0.05, 0.02, 0.115, 0.3, 0.05)
    k.box(RED_, 0.1, 0.24, 0.05, 0.115, 0.3, 0.14)
  })
}
function bench(k) {
  if (k.far) {
    k.box(M.plank, -0.85, 0.4, -0.05, 0.85, 0.46, 0.35, 'd')
    return k.box(M.plank, -0.85, 0.5, -0.12, 0.85, 0.86, -0.06, 'd')
  }
  for (let i = 0; i < 4; i++) k.box(M.plank, -0.85, 0.42, -0.02 + i * 0.115, 0.85, 0.46, 0.075 + i * 0.115)
  for (let i = 0; i < 3; i++)
    k.at([0, 0.54 + i * 0.13, -0.07 - i * 0.03], [1, 0, 0], [0, 1, -0.22], () =>
      k.box(M.plank, -0.85, 0, 0, 0.85, 0.1, 0.03)
    )
  for (const x of [-0.68, 0.68]) {
    k.tube(
      M.iron,
      [
        [x, 0, 0.38],
        [x, 0.4, 0.36],
        [x, 0.41, -0.04],
        [x, 0.9, -0.17],
      ],
      0.022,
      4
    )
    k.tube(
      M.iron,
      [
        [x, 0, -0.16],
        [x, 0.4, -0.05],
      ],
      0.022,
      4
    )
    k.tube(
      M.iron,
      [
        [x, 0.41, 0.36],
        [x, 0.64, 0.33],
        [x, 0.66, -0.1],
      ],
      0.016,
      4
    )
  }
}
function phonebox(k) {
  const m = mat(ENAMEL, 0x7d3427, { g: 0.6 }),
    w = 0.44,
    H = 2.25,
    g = mat(GLASS, 0x3c4644, { g: 0.9 }),
    inside = lamp(0xfff0cc, 0.33, PLAIN, 0xb8b2a0)
  if (k.far) {
    k.box(m, -w, 0, -w, w, H, w, 'd')
    return k.light([0, 2.0, 0], 0xfff0cc, { h: 0.33, halo: 0.9 })
  }
  for (const x of [-w, w])
    for (const z of [-w, w]) k.box(m, x - 0.035, -0.1, z - 0.035, x + 0.035, H, z + 0.035, 'ud')
  k.box(m, -w - 0.05, H, -w - 0.05, w + 0.05, H + 0.16, w + 0.05)
  k.box(m, -w, -0.1, -w, w, 0.1, w, 'd')
  for (const a of [0, PI / 2, -PI / 2])
    k.turn(0, 0, 0, a, () => {
      k.box(m, -w, 0.72, w - 0.02, w, 0.78, w + 0.02, 'lr')
      k.box(m, -w, 0.1, w - 0.015, w, 0.14, w + 0.015, 'lr')
      k.at([0, H + 0.08, w + 0.055], [1, 0, 0], [0, 1, 0], () =>
        board(k, 'phone', 0, 0, 0.76, 0.13, 0.002, 0xe8e0cc, 0x7d3427, { h: 0.33 })
      )
    })
  k.quad(
    mat(PLAIN, 0x8f8a7c, { g: 0.3 }),
    [-w, 0.1, -w + 0.03],
    [w, 0.1, -w + 0.03],
    [w, H, -w + 0.03],
    [-w, H, -w + 0.03],
    2,
    3
  )
  k.box(m, -w, 0.1, -w - 0.02, w, H, -w + 0.02, 'f')
  k.box(M.black, -0.13, 1.15, -w + 0.03, 0.13, 1.62, -w + 0.17, 'b')
  k.box(M.steel, -0.09, 1.36, -w + 0.17, 0.02, 1.47, -w + 0.18, 'b')
  k.tube(
    M.black,
    [
      [-0.1, 1.56, -w + 0.2],
      [-0.1, 1.38, -w + 0.24],
      [-0.06, 1.0, -w + 0.2],
      [-0.02, 1.2, -w + 0.16],
    ],
    0.012,
    3
  )
  k.box(mat(PLANK, 0x6f5136), -0.3, 0.98, -w + 0.03, 0.3, 1.02, -w + 0.25)
  k.box(inside, -0.16, H - 0.05, -0.16, 0.16, H - 0.01, 0.16, 'u')
  k.light([0, H - 0.25, 0], 0xfff0cc, { h: 0.33, reach: 3, power: 3.4, halo: 0.9 })
}
function meter(k) {
  k.keep(() => k.rod(M.zinc, [0, -0.1, 0], [0, 1.05, 0], 0.028, k.far ? 3 : 6))
  if (k.far) return k.box(M.zinc, -0.07, 1.05, -0.05, 0.07, 1.36, 0.05)
  const R = []
  for (let i = 0; i <= 8; i++) {
    const a = (i / 8) * PI
    R.push([cos(a) * 0.085, 1.22 + sin(a) * 0.12])
  }
  const o = [[0.03, 1.04], [0.085, 1.1], ...R, [-0.085, 1.1], [-0.03, 1.04]]
  k.round(0.7, () =>
    k.loft(M.zinc, [-0.045, 0.045].map((z) => [...o, o[0]].map(([x, y]) => [x, y, z])).reverse())
  )
  k.poly(
    M.zinc,
    o.map(([x, y]) => [x, y, 0.045])
  )
  k.poly(M.zinc, o.map(([x, y]) => [x, y, -0.045]).reverse())
  k.poly(M.glass, [
    [-0.05, 1.24, 0.047],
    [0.05, 1.24, 0.047],
    [0.045, 1.3, 0.047],
    [-0.045, 1.3, 0.047],
  ])
  k.poly(RED_, [
    [-0.045, 1.13, 0.047],
    [0.045, 1.13, 0.047],
    [0.045, 1.17, 0.047],
    [-0.045, 1.17, 0.047],
  ])
}
const rattan = mat(RIB, 0xb0b2ac, { g: 0.5 })
function bin(k) {
  k.lathe(
    rattan,
    [
      [0.21, 0],
      [0.23, 0.55],
      [0.245, 0.56],
      [0.245, 0.6],
      [0.225, 0.6],
    ],
    k.far ? 6 : 12,
    0.7
  )
  if (!k.far)
    k.lathe(
      M.zinc,
      [
        [0.25, 0.6],
        [0.25, 0.64],
        [0.16, 0.71],
        [0.03, 0.73],
        [0.03, 0.77],
        [0.001, 0.77],
      ],
      12,
      0.7
    )
  else k.box(M.zinc, -0.17, 0.6, -0.17, 0.17, 0.66, 0.17, 'd')
}
// Telephone pole, 9 m, two arms, a transformer on some; wires leave along x
const ARMS = [
  [8.3, 1.05, 4],
  [7.5, 0.85, 4],
]
function pole(k) {
  const w = mat(PLANK, 0x6b5a4a, { g: 0.05 })
  k.rod(w, [0, -0.6, 0], [0, 9, 0], 0.15, k.far ? 4 : 8, 0.1, true)
  for (const [y, h, n] of ARMS) {
    k.box(w, -0.05, y, -h, 0.05, y + 0.1, h)
    if (!k.far)
      for (let i = 0; i < n; i++) {
        const z = mix(-h + 0.1, h - 0.1, i / (n - 1))
        k.at([0, y + 0.1, z], [1, 0, 0], [0, 1, 0], () =>
          k.lathe(
            mat(ENAMEL, 0x4f7a72, { g: 0.9 }),
            [
              [0.012, 0],
              [0.045, 0.04],
              [0.03, 0.08],
              [0.045, 0.1],
              [0.03, 0.15],
              [0.001, 0.16],
            ],
            6,
            1
          )
        )
      }
  }
  if (k.far) return
  for (const s of [-1, 1]) k.bar(M.zinc, [0, 7.8, 0], [0, 8.3, s * 0.6], 0.02, 0.02)
  k.at([0.24, 6.1, 0], [1, 0, 0], [0, 1, 0], () => {
    k.lathe(
      M.zinc,
      [
        [0.001, 0],
        [0.17, 0.02],
        [0.18, 0.08],
        [0.18, 0.66],
        [0.19, 0.67],
        [0.15, 0.74],
        [0.001, 0.76],
      ],
      10,
      0.7
    )
  })
  for (let i = 0; i < 7; i++)
    k.box(M.iron, -0.02, 2.2 + i * 0.55, i % 2 ? 0.13 : -0.27, 0.02, 2.24 + i * 0.55, i % 2 ? 0.27 : -0.13)
}
// The wires from one pole to the next: 20 m along x, begin at the pole. Stretch them in x if the next one stands nearer
function wires(k) {
  const n = k.far ? 4 : 8,
    w = mat(PLAIN, 0x1b1b1b, { g: 0.2 })
  for (const [y, h, c] of ARMS)
    for (let i = 0; i < c; i += k.far ? 3 : 1) {
      const z = mix(-h + 0.1, h - 0.1, i / (c - 1)),
        p = Array.from({ length: n + 1 }, (_, j) => {
          const f = j / n
          return [f * 20, y + 0.25 - (k.far ? 0.8 : 0.75 + 0.05 * i) * 4 * f * (1 - f) * 0.8, z]
        })
      k.tube(w, p, 0.011, 3)
    }
}
// Traffic signs on a post
function signpost(k, draw, h = 2.1) {
  k.keep(() => k.rod(M.zinc, [0, -0.3, -0.03], [0, h + 0.35, -0.03], 0.028, k.far ? 3 : 6))
  k.at([0, h, 0], [1, 0, 0], [0, 1, 0], () => draw(k))
}
const oct = (k, m, r, z, s = 1) => {
  const p = Array.from({ length: 8 }, (_, i) => {
    const a = ((i + 0.5) / 8) * TAU
    return [-sin(a) * r * s, cos(a) * r, z]
  })
  k.poly(m, p)
}
const stopsign = (k) =>
  signpost(k, (k) => {
    oct(k, CHALK, 0.38, 0.01)
    oct(k, RED_, 0.355, 0.014)
    oct(k, M.zinc, 0.38, -0.004, -1)
    k.near(() => board(k, 'stop', 0, 0, 0.62, 0.24, 0.018, 0xa23a2c, 0xe8dfc8))
  })
const speedsign = (k) =>
  signpost(k, (k) => {
    k.box(CHALK, -0.36, -0.16, -0.004, 0.36, 0.16, 0.01, '')
    k.near(() => board(k, 'speed', 0, 0, 0.66, 0.22, 0.013, 0xdcd5c4, 0x1d1c1a))
  })
const schoolsign = (k) =>
  signpost(k, (k) => {
    const p = [
      [-0.42, -0.1, 0.01],
      [0.42, -0.1, 0.01],
      [0.42, 0.16, 0.01],
      [0, 0.45, 0.01],
      [-0.42, 0.16, 0.01],
    ]
    k.poly(OCHRE, p)
    k.poly(M.zinc, p.map(([x, y]) => [x, y, -0.004]).reverse())
    k.near(() => board(k, 'slow', 0, 0.04, 0.76, 0.2, 0.014, 0xc2922f, 0x1d1c1a))
  })
function streetsign(k) {
  // two names, crosswise, at the corner of Elm and Main
  k.keep(() => k.rod(M.zinc, [0, -0.3, 0], [0, 2.62, 0], 0.03, k.far ? 3 : 6))
  for (const [y, a, n] of [
    [2.42, 0, 'elm'],
    [2.66, PI / 2, 'main'],
  ])
    k.turn(0, y, 0, a, () => {
      k.box(mat(PLAIN, 0x2f4a46, { g: 0.4 }), -0.5, -0.09, -0.012, 0.5, 0.09, 0.012, '')
      k.near(() => {
        for (const s of [1, -1])
          k.at([0, 0, 0], [s, 0, 0], [0, 1, 0], () => board(k, n, 0, 0, 0.9, 0.14, 0.015, 0x2f4a46, 0xe8e0cc))
      })
    })
}

// ---- More motor cars ----
const HIDE = (c) => mat(PLAIN, c, { g: 0.35 }),
  LEATHER = HIDE(0x7a3a2c),
  BUFF = HIDE(0xc9b48c)
// Inside of an open body: walls that look inwards, a floor. x half width, y floor, h rim, z range
function tub(k, x, y, h, za, zb, m = M.dark, f = M.dark) {
  k.poly(f, [
    [-x, y, za],
    [x, y, za],
    [x, y, zb],
    [-x, y, zb],
  ])
  for (const s of [1, -1]) {
    const p = [
      [s * x, y, za],
      [s * x, y, zb],
      [s * x, h, zb],
      [s * x, h, za],
    ]
    k.poly(m, s > 0 ? p.reverse() : p)
  }
  k.poly(m, [
    [x, y, za],
    [-x, y, za],
    [-x, h, za],
    [x, h, za],
  ])
  k.poly(m, [
    [-x, y, zb],
    [x, y, zb],
    [x, h, zb],
    [-x, h, zb],
  ])
}
function couch(k, x0, x1, y, z, m) {
  const c = (x0 + x1) / 2,
    w = (x1 - x0) / 2
  k.at([c, y, z], [1, 0, 0], [0, 1, 0], () => {
    k.box(m, -w, 0, -0.28, w, 0.24, 0.28, 'd')
    k.at([0, 0.18, -0.26], [1, 0, 0], [0, 1, -0.22], () => {
      k.box(m, -w, 0, -0.09, w, 0.46, 0.07, 'd')
      k.near(() => {
        const n = round(w / 0.09)
        for (let i = 1; i < n; i++) {
          const X = -w + (2 * w * i) / n
          k.box(
            paint(m, ((m.c[0] * 0.6) << 16) | ((m.c[1] * 0.6) << 8) | (m.c[2] * 0.6)),
            X - 0.006,
            0.03,
            0.068,
            X + 0.006,
            0.44,
            0.074,
            'bdu'
          )
        }
      })
    })
  })
}
const wheelring = (k, x, y, z, r = 0.19) =>
  k.at([x, y, z], [1, 0, 0], [0, 0.45, 1], () => {
    k.tube(
      IVORY,
      Array.from({ length: 12 }, (_, i) => [sin((i / 12) * TAU) * r, 0, cos((i / 12) * TAU) * r]),
      0.013,
      4,
      true
    )
    k.box(M.chrome, -r, -0.006, -0.012, r, 0.006, 0.012)
    k.rod(M.chrome, [0, -0.3, 0], [0, 0, 0], 0.02, 4)
  })
// Everything a front needs: grille of n bars between x, y..Y, lamps, bumper
function nose(k, o) {
  const z = o.z
  for (let i = 0; i < o.bars; i++) {
    const y = mix(o.y, o.Y, (i + 0.5) / o.bars)
    k.box(M.chrome, -o.x, y - 0.012, z, o.x, y + 0.012, z + 0.055, 'b')
  }
  for (let i = 0; i < (o.posts ?? 0); i++) {
    const x = mix(-o.x, o.x, (i + 0.5) / o.posts)
    k.box(M.chrome, x - 0.007, o.y, z, x + 0.007, o.Y, z + 0.04, 'bdu')
  }
  k.tube(
    M.chrome,
    [
      [-o.x, o.y, z + 0.02],
      [o.x, o.y, z + 0.02],
      [o.x + 0.05, (o.y + o.Y) / 2, z + 0.02],
      [o.x, o.Y, z + 0.02],
      [-o.x, o.Y, z + 0.02],
      [-o.x - 0.05, (o.y + o.Y) / 2, z + 0.02],
    ],
    0.018,
    4,
    true
  )
  eyes(k, o.eyes, z, o.r ?? 0.085, LENS)
  if (o.amber) eyes(k, o.amber, z, 0.04, AMBER)
}
const flank = (k, L, s, o) => {
  for (const z of o.doors) slit(k, L, s, z, 0.3, 0.9)
  for (const z of o.grips)
    k.rod(
      M.chrome,
      [s * (L.w(z) + 0.026), 0.785, z + 0.075],
      [s * (L.w(z) + 0.026), 0.785, z - 0.075],
      0.014,
      5
    )
  if (o.spear) strip(k, L, s, o.spear, o.from, o.to, 0.024, M.chrome)
  strip(k, L, s, () => 0.262, o.sill[0], o.sill[1], 0.05, M.chrome, -0.035, 6)
}
const mirrors = (k) => {
  for (const s of [1, -1]) {
    k.at([s * 0.92, 1.02, 0.7], [1, 0, 0], [0, 0, 1], () =>
      k.lathe(
        M.chrome,
        [
          [0.001, -0.012],
          [0.052, -0.006],
          [0.058, 0.012],
          [0.03, 0.045],
          [0.001, 0.055],
        ],
        7,
        1
      )
    )
    k.rod(M.chrome, [s * 0.87, 0.92, 0.68], [s * 0.92, 0.98, 0.7], 0.009, 3)
  }
}
// Estate with a flank of wood, rack on the roof
function wagon(k) {
  const WOOD = mat(PLANK, 0x8a5a34, { g: 0.45 }),
    ASH = mat(PLAIN, 0xc39a62, { g: 0.4 })
  motorcar(k, {
    nose: 2.52,
    tail: -2.6,
    axles: [1.58, -1.52],
    face: SEAL,
    two: 7,
    flash: 0.52,
    skin: (r, z) =>
      r === 0 ? SEAL : (k.far ? r > 1 && r < 4 : r > 1 && r < 5) && z < 0.52 && z > -2.45 ? WOOD : BODY,
    line: {
      w: [
        [2.52, 0.86],
        [2.2, 0.935],
        [1.4, 0.965],
        [0, 0.975],
        [-1.5, 0.965],
        [-2.3, 0.93],
        [-2.6, 0.9],
      ],
      belt: [
        [2.52, 0.78],
        [2.0, 0.85],
        [0.8, 0.89],
        [-2.6, 0.9],
      ],
      wing: [
        [2.52, 0.86],
        [2.25, 0.92],
        [1.4, 0.93],
        [0.2, 0.92],
        [-1.6, 0.93],
        [-2.3, 0.98],
        [-2.6, 1.0],
      ],
      deck: [
        [2.52, 0.79],
        [2.3, 0.87],
        [1.7, 0.93],
        [0.9, 0.965],
        [-2.6, 0.95],
      ],
    },
    trim(k, { L, on }) {
      cabin(k, {
        y: 0.95,
        Y: 1.44,
        crown: 0.08,
        what: 'gpggpg',
        low: [
          [0, 1.08],
          [0.7, 0.88],
          [0.8, 0.64],
          [0.815, -0.52],
          [0.81, -1.78],
          [0.76, -2.3],
          [0, -2.42],
        ],
        high: [
          [0, 0.42],
          [0.56, 0.34],
          [0.635, 0.16],
          [0.65, -0.52],
          [0.645, -1.74],
          [0.59, -2.1],
          [0, -2.18],
        ],
      })
      k.near(() => {
        for (const s of [1, -1])
          for (const z of [-0.34, -0.98]) k.bar(TOP, [s * 0.822, 0.95, z], [s * 0.652, 1.44, z], 0.06, 0.03)
        for (const s of [1, -1]) {
          k.tube(
            M.chrome,
            [
              [s * 0.5, 1.5, 0.0],
              [s * 0.5, 1.6, -0.05],
              [s * 0.5, 1.6, -1.75],
              [s * 0.5, 1.5, -1.8],
            ],
            0.014,
            4
          )
        }
        for (let i = 0; i < 5; i++)
          k.tube(
            M.chrome,
            [
              [-0.5, 1.6, -0.2 - i * 0.36],
              [0.5, 1.6, -0.2 - i * 0.36],
            ],
            0.01,
            3
          )
        for (const s of [1, -1]) {
          for (const y of [(z) => 0.455, (z) => mix(0.46, L.belt(z), 0.85)])
            strip(k, L, s, y, 0.52, -2.45, 0.045, ASH)
          for (const z of [0.5, -0.36, -1.02, -2.42]) {
            if ((z < -0.9 && z > -1.3) || z === 0.5 || z < -2 || 1)
              k.bar(ASH, [s * (L.w(z) + 0.006), 0.47, z], [s * (L.w(z) - 0.012), 0.86, z], 0.05, 0.02)
          }
          flank(k, L, s, { doors: [0.62, -0.32, -1.06], grips: [-0.18, -0.9], sill: [1.05, -1.0] })
          bead(k, on, s * 0.8, 2.36, 1.7, 0.014, 0.024)
        }
        nose(k, {
          z: 2.6,
          x: 0.46,
          y: 0.42,
          Y: 0.7,
          bars: 3,
          posts: 0,
          eyes: [
            [-0.68, 0.6],
            [0.68, 0.6],
          ],
          r: 0.092,
          amber: [
            [-0.68, 0.44],
            [0.68, 0.44],
          ],
        })
        bumper(
          k,
          [
            [0, 2.73],
            [0.45, 2.72],
            [0.8, 2.65],
            [0.94, 2.48],
            [0.99, 2.05],
          ],
          0.36,
          0.14,
          0.085
        )
        bumper(
          k,
          [
            [0, -2.76],
            [0.45, -2.76],
            [0.8, -2.7],
            [0.94, -2.55],
            [0.99, -2.15],
          ],
          0.38,
          0.15,
          0.085
        )
        eyes(
          k,
          [
            [-0.8, 0.8],
            [0.8, 0.8],
          ],
          -2.67,
          0.055,
          RED,
          -1,
          0.07
        )
        plate(k, 0, 0.62, -2.7, -1)
        k.box(ASH, -0.7, 0.5, -2.7, 0.7, 0.54, -2.66, 'f')
        k.box(ASH, -0.7, 0.84, -2.7, 0.7, 0.88, -2.66, 'f')
        bead(k, on, 0, 2.36, 1.3, 0.018, 0.016)
        mirrors(k)
      })
    },
  })
}
// Older coupe: tall round bonnet between separate wings, roof falling to the tail
function coupe(k) {
  motorcar(k, {
    nose: 2.28,
    tail: -2.34,
    axles: [1.42, -1.36],
    face: BODY,
    skirt: 0.46,
    bow: 0.16,
    prow: [
      [0.07, 0.985],
      [0.135, 0.945],
      [0.185, 0.87],
      [0.215, 0.77],
      [0.23, 0.64],
    ],
    crown: 0.05,
    shelf: 0.3,
    wheel: 0.37,
    line: {
      w: [
        [2.28, 0.76],
        [2.0, 0.88],
        [1.4, 0.925],
        [0.3, 0.9],
        [-0.8, 0.915],
        [-1.5, 0.92],
        [-2.0, 0.86],
        [-2.34, 0.72],
      ],
      belt: [
        [2.28, 0.7],
        [1.9, 0.8],
        [1.2, 0.82],
        [0.2, 0.82],
        [-1.4, 0.84],
        [-2.0, 0.8],
        [-2.34, 0.68],
      ],
      wing: [
        [2.28, 0.76],
        [2.0, 0.88],
        [1.4, 0.91],
        [0.4, 0.86],
        [-0.6, 0.87],
        [-1.4, 0.92],
        [-2.0, 0.86],
        [-2.34, 0.74],
      ],
      deck: [
        [2.28, 0.74],
        [2.05, 0.9],
        [1.6, 1.0],
        [0.8, 1.05],
        [-0.8, 1.03],
        [-1.6, 1.0],
        [-2.1, 0.86],
        [-2.34, 0.72],
      ],
    },
    trim(k, { L, on }) {
      cabin(k, {
        y: (z) => on(0.55, z) - 0.02,
        Y: 1.5,
        crown: 0.1,
        roof: BODY,
        what: 'gpgpgp',
        low: [
          [0, 0.92],
          [0.56, 0.78],
          [0.7, 0.56],
          [0.72, -0.5],
          [0.66, -1.0],
          [0.4, -1.62],
          [0, -1.75],
        ],
        high: [
          [0, 0.34],
          [0.46, 0.28],
          [0.535, 0.1],
          [0.545, -0.52],
          [0.5, -0.8],
          [0.34, -0.98],
          [0, -1.02],
        ],
      })
      k.near(() => {
        nose(k, { z: 2.505, x: 0.3, y: 0.43, Y: 0.63, bars: 4, eyes: [], r: 0.1 })
        for (const s of [1, -1])
          k.at([s * 0.63, 0.7, 2.24], [1, 0, 0], [0, 0.05, 1], () =>
            k.lathe(
              (j) => (j < 3 ? M.chrome : LENS),
              [
                [0.1, -0.12],
                [0.125, 0.0],
                [0.122, 0.06],
                [0.1, 0.06],
                [0.06, 0.1],
                [0.001, 0.115],
              ],
              12,
              0.8
            )
          )
        bumper(
          k,
          [
            [0, 2.64],
            [0.4, 2.61],
            [0.7, 2.47],
            [0.86, 2.23],
            [0.92, 1.95],
          ],
          0.34,
          0.12,
          0.07
        )
        bumper(
          k,
          [
            [0, -2.64],
            [0.4, -2.62],
            [0.7, -2.5],
            [0.86, -2.28],
            [0.92, -2.0],
          ],
          0.38,
          0.12,
          0.07
        )
        eyes(
          k,
          [
            [-0.6, 0.62],
            [0.6, 0.62],
          ],
          -2.46,
          0.055,
          RED,
          -1,
          0.07
        )
        plate(k, 0, 0.56, -2.55, -1)
        bead(k, on, 0, 2.12, 0.95, 0.022, 0.022, 8)
        for (const s of [1, -1])
          flank(k, L, s, {
            doors: [0.62, -0.62],
            grips: [-0.5],
            sill: [0.92, -0.86],
            spear: (z) => 0.6,
            from: 1.9,
            to: -1.9,
          })
        mirrors(k)
      })
    },
  })
}
// Convertible, the roof folded away behind the seats
function convertible(k) {
  motorcar(k, {
    nose: 2.55,
    tail: -2.6,
    axles: [1.6, -1.48],
    face: SEAL,
    skirt: 0.44,
    two: 7,
    flash: -0.45,
    open: [0.72, -1.18],
    line: {
      w: [
        [2.55, 0.86],
        [2.25, 0.94],
        [1.4, 0.965],
        [0, 0.975],
        [-1.5, 0.965],
        [-2.3, 0.92],
        [-2.6, 0.87],
      ],
      belt: [
        [2.55, 0.77],
        [2.0, 0.84],
        [0.8, 0.87],
        [-0.6, 0.865],
        [-1.6, 0.91],
        [-2.6, 0.93],
      ],
      wing: [
        [2.55, 0.85],
        [2.3, 0.915],
        [1.5, 0.92],
        [0.5, 0.9],
        [-0.6, 0.895],
        [-1.3, 0.97],
        [-2.1, 1.08],
        [-2.45, 1.12],
        [-2.6, 1.12],
      ],
      deck: [
        [2.55, 0.78],
        [2.3, 0.86],
        [1.7, 0.92],
        [0.9, 0.95],
        [-1.2, 0.93],
        [-1.9, 0.9],
        [-2.4, 0.84],
        [-2.6, 0.78],
      ],
    },
    trim(k, { L, on }) {
      tub(k, 0.715, 0.42, 0.915, 0.72, -1.18, LEATHER, M.dark)
      couch(k, -0.66, 0.66, 0.44, -0.18, BUFF)
      couch(k, -0.6, 0.6, 0.46, -0.9, BUFF)
      const y = 0.945,
        w = [
          [-0.8, 0.62],
          [-0.7, 0.92],
          [0, 1.1],
          [0.7, 0.92],
          [0.8, 0.62],
        ],
        top = w.map(([x, z]) => [x * 0.84, 1.32, z - 0.42]),
        low = w.map(([x, z]) => [x, y, z])
      k.loft(M.glass, [low, top])
      k.loft(M.glass, [[...low].reverse(), [...top].reverse()])
      k.tube(M.chrome, top, 0.018, 4)
      k.tube(M.chrome, [low[0], top[0]], 0.018, 4)
      k.tube(M.chrome, [low[4], top[4]], 0.018, 4)
      k.round(1, () =>
        k.loft(
          TOP,
          [
            [-0.02, -1.1],
            [0.1, -1.06],
            [0.16, -1.2],
            [0.12, -1.42],
            [0, -1.5],
          ].map(([v, z]) =>
            [-0.74, -0.4, 0, 0.4, 0.74].map((x, i) => [
              x,
              0.93 + v * (i % 4 ? 1 : 0.8),
              z + 0.05 * (i % 4 ? 0 : 1),
            ])
          )
        )
      )
      k.near(() => {
        k.box(BODY, -0.71, 0.8, 0.56, 0.71, 0.935, 0.74, 'd')
        wheelring(k, -0.36, 0.96, 0.3)
        nose(k, {
          z: 2.63,
          x: 0.5,
          y: 0.44,
          Y: 0.68,
          bars: 2,
          posts: 11,
          eyes: [
            [-0.74, 0.6],
            [-0.6, 0.6],
            [0.6, 0.6],
            [0.74, 0.6],
          ],
          r: 0.062,
          amber: [
            [-0.67, 0.44],
            [0.67, 0.44],
          ],
        })
        bumper(
          k,
          [
            [0, 2.76],
            [0.45, 2.75],
            [0.8, 2.68],
            [0.94, 2.52],
            [0.99, 2.1],
          ],
          0.36,
          0.14,
          0.085
        )
        bumper(
          k,
          [
            [0, -2.75],
            [0.45, -2.75],
            [0.8, -2.69],
            [0.94, -2.53],
            [0.99, -2.12],
          ],
          0.38,
          0.15,
          0.085
        )
        eyes(
          k,
          [
            [-0.76, 0.93],
            [0.76, 0.93],
          ],
          -2.68,
          0.075,
          RED,
          -1,
          0.12
        )
        plate(k, 0, 0.62, -2.7, -1)
        for (const s of [1, -1])
          flank(k, L, s, {
            doors: [0.68, -0.56],
            grips: [-0.42],
            sill: [1.06, -0.95],
            spear: (z) => mix(0.46, L.belt(z), 0.52) - 0.005,
            from: 2.3,
            to: -2.42,
          })
        bead(k, on, 0, 2.4, 1.2, 0.018, 0.016)
        mirrors(k)
      })
    },
  })
}
function pickup(k) {
  motorcar(k, {
    nose: 2.42,
    tail: -2.55,
    axles: [1.55, -1.45],
    face: SEAL,
    wheel: 0.38,
    open: [-0.62, -2.46],
    crown: 0.05,
    shelf: 0.22,
    line: {
      w: [
        [2.42, 0.82],
        [2.1, 0.9],
        [1.3, 0.93],
        [0, 0.93],
        [-2.55, 0.92],
      ],
      belt: [
        [2.42, 0.82],
        [2.0, 0.9],
        [0.8, 0.94],
        [-2.55, 0.94],
      ],
      wing: [
        [2.42, 0.9],
        [2.1, 0.97],
        [0.6, 0.98],
        [-0.5, 0.98],
        [-2.55, 0.99],
      ],
      deck: [
        [2.42, 0.88],
        [2.1, 1.0],
        [1.4, 1.06],
        [0.7, 1.09],
        [-0.5, 1.06],
        [-0.64, 0.97],
        [-2.55, 0.97],
      ],
    },
    trim(k, { L, on }) {
      tub(k, 0.655, 0.55, 0.965, -0.62, -2.46, BODY, mat(PLANK, 0x8a6c48, { g: 0.1 }))
      cabin(k, {
        y: 1.04,
        Y: 1.62,
        crown: 0.07,
        roof: TOP,
        what: 'gpgpg',
        low: [
          [0, 0.92],
          [0.62, 0.78],
          [0.76, 0.56],
          [0.78, -0.34],
          [0.7, -0.54],
          [0, -0.58],
        ],
        high: [
          [0, 0.42],
          [0.54, 0.36],
          [0.63, 0.2],
          [0.64, -0.32],
          [0.58, -0.46],
          [0, -0.49],
        ],
      })
      k.near(() => {
        nose(k, {
          z: 2.5,
          x: 0.44,
          y: 0.48,
          Y: 0.8,
          bars: 4,
          eyes: [
            [-0.66, 0.7],
            [0.66, 0.7],
          ],
          r: 0.095,
          amber: [
            [-0.66, 0.52],
            [0.66, 0.52],
          ],
        })
        bumper(
          k,
          [
            [0, 2.64],
            [0.45, 2.63],
            [0.8, 2.56],
            [0.92, 2.42],
          ],
          0.38,
          0.14,
          0.07,
          CHALK
        )
        bumper(
          k,
          [
            [0, -2.72],
            [0.45, -2.72],
            [0.86, -2.68],
          ],
          0.42,
          0.13,
          0.07,
          CHALK
        )
        eyes(
          k,
          [
            [-0.82, 0.72],
            [0.82, 0.72],
          ],
          -2.62,
          0.05,
          RED,
          -1,
          0.06
        )
        for (const s of [1, -1]) {
          flank(k, L, s, { doors: [0.6, -0.46], grips: [-0.32], sill: [1.05, -0.92] })
        }
        mirrors(k)
        bale(k, -0.22, 0.55, -1.05, 0.1, 8)
        bale(k, 0.18, 0.55, -1.75, 1.45, 9)
        k.box(M.wood, 0.35, 0.55, -0.98, 0.62, 0.86, -0.72, 'd')
      })
    },
  })
}
// Electric milk van of the dairy: a cab without doors, a deck of crates under a flat roof
function milkfloat(k) {
  k.loose([0.014, 0.04, 0.26][k.level], float_)
}
function float_(k) {
  const w = 0.86,
    cream = mat(ENAMEL, 0xe6dfca, { g: 0.7 }),
    H = 2.12
  // cab: a rounded front, big split windscreen
  const half = [
      [0, 1.92],
      [0.45, 1.9],
      [0.72, 1.78],
      [0.84, 1.56],
      [w, 1.3],
    ],
    ring = (y, f = 1, d = 0) => [
      ...half
        .slice(1)
        .reverse()
        .map(([x, z]) => [-x * f, y, z - d]),
      ...half.map(([x, z]) => [x * f, y, z - d]),
    ]
  k.round(0.6, () => {
    k.loft(
      (j) => (j === 0 ? BODY : j === 1 ? BODY : cream),
      [ring(0.34, 0.985, 0.02), ring(0.72), ring(1.02), ring(1.1, 0.998)]
    )
    k.loft((j, i) => (i > 0 && i < 7 ? M.glass : cream), [ring(1.1, 0.998), ring(1.84, 0.94, 0.16)])
    k.loft(cream, [ring(1.84, 0.94, 0.16), ring(1.98, 0.95, 0.14), ring(2.08, 0.9, 0.2)])
  })
  k.box(cream, -w * 0.95, 2.0, -1.72, w * 0.95, 2.09, 1.42, '', 1.2)
  k.box(BODY, -w, 0.36, -1.72, w, 0.6, 0.62, 'd', 1.4)
  k.box(cream, -w, 0.6, -0.02, w, H - 0.12, 0.05, 'd')
  for (const s of [1, -1]) {
    k.box(cream, s * w - 0.05 * (s > 0), 0.6, 0.52, s * w + 0.05 * (s < 0), 1.9, 0.62, 'du')
    k.box(BODY, s * w - 0.04 * (s > 0), 0.36, 1.16, s * w + 0.04 * (s < 0), 1.05, 1.34, 'd')
    k.box(cream, s * 0.8 - 0.03, 0.6, -1.7, s * 0.8 + 0.03, 2.0, -1.62, 'du')
  }
  for (const z of [1.18, -1.12]) for (const s of [1, -1]) wheel(k, s * 0.74, 0.29, z, 0.29, { rim: cream })
  if (k.far) return k.box(M.steel, -0.74, 0.6, -1.6, 0.74, 1.45, -0.1, 'd')
  k.box(M.black, -0.7, 0.3, -1.7, 0.7, 0.36, 1.6, 'u')
  k.box(M.dark, -w, 0.36, 0.62, w, 0.4, 1.5, 'd')
  couch(k, -0.4, 0.2, 0.42, 0.42, LEATHER)
  wheelring(k, -0.15, 1.1, 1.16, 0.2)
  k.near(() => k.box(M.black, -0.02, 1.1, 1.83, 0.02, 1.82, 1.9, 'bdu'))
  for (let r = 0; r < 2; r++)
    for (let i = 0; i < 2; i++)
      for (let j = 0; j < 3; j++) {
        const x = -0.4 + i * 0.8,
          z = -0.36 - j * 0.5,
          y = 0.6 + r * 0.42
        k.box(M.wood, x - 0.36, y, z - 0.22, x + 0.36, y + 0.2, z + 0.22, 'd')
        if (r === 1 || j === 2)
          for (let a = 0; a < 4; a++)
            for (let b = 0; b < 3; b++)
              k.at([x - 0.26 + a * 0.175, y + 0.12, z - 0.14 + b * 0.14], [1, 0, 0], [0, 1, 0], () =>
                k.lathe(
                  (c) => (c > 1 ? M.steel : cream),
                  [
                    [0.05, 0],
                    [0.05, 0.13],
                    [0.028, 0.2],
                    [0.001, 0.21],
                  ],
                  5,
                  1
                )
              )
      }
  eyes(
    k,
    [
      [-0.62, 0.6],
      [0.62, 0.6],
    ],
    1.8,
    0.075,
    LENS
  )
  eyes(
    k,
    [
      [-0.72, 0.5],
      [0.72, 0.5],
    ],
    -1.73,
    0.045,
    RED,
    -1,
    0.05
  )
  k.box(M.chrome, -0.8, 0.3, 1.72, 0.8, 0.38, 1.96, '')
  for (const s of [1, -1])
    k.at([s * w * 0.952, 1.98, -0.2], [0, 0, -s], [0, 1, 0], () => {
      k.box(BODY, -1.3, 0.12, -0.03, 1.3, 0.5, 0.0, 'd')
      board(k, 'milk', 0, 0.31, 2.5, 0.32, 0.004, 0xe6dfca, 0x2f5a6a)
    })
  board(k, 'milk', 0, 0.88, 1.1, 0.16, 1.925, 0xe6dfca, 0x2f5a6a)
}
// School bus, 9.6 m: snout, rows of windows, black rub rails
function schoolbus(k) {
  const y = mat(ENAMEL, 0xcf9226, { g: 0.6 }),
    blk = mat(PLAIN, 0x1a1a18, { g: 0.35 }),
    w = 1.18,
    z0 = -5.0,
    z1 = 2.55,
    H = 2.95,
    n = 8,
    F = 0.62
  const top = []
  for (let i = 0; i <= 6; i++) {
    const a = ((i / 6) * PI) / 2
    top.push([w - 0.3 + cos(a) * 0.3, H - 0.3 + sin(a) * 0.3])
  }
  for (const s of [1, -1]) {
    const q = (m, a, b, A, B) => {
      const p = [
        [s * w, a, A],
        [s * w, a, B],
        [s * w, b, B],
        [s * w, b, A],
      ]
      k.poly(m, s > 0 ? p : p.reverse())
    }
    const cut = k.far
      ? [z1, z0]
      : [z1, ...Array.from({ length: n }, (_, i) => mix(z1 - 0.75, z0 + 0.12, i / n)), z0 + 0.12, z0]
    for (let i = 0; i < cut.length - 1; i++) {
      q(y, F, 1.0, cut[i], cut[i + 1])
      q(y, 1.0, 1.62, cut[i], cut[i + 1])
    }
    k.near(() => {
      for (const b of [0.8, 1.12, 1.52])
        k.box(blk, s * w, b, z0, s * (w + 0.02), b + 0.05, z1, s > 0 ? 'l' : 'r', 2.4)
    })
    k.at([s * w, 0, 0], [0, 0, -s], [0, 1, 0], () => {
      for (let i = 0; i <= n; i++) {
        const a = i ? mix(z1 - 0.75, z0 + 0.12, (i - 1) / n) : z1,
          b = mix(z1 - 0.75, z0 + 0.12, i / n),
          X = s > 0 ? [-a, -b] : [b, a],
          x0 = min(...X) + 0.05,
          x1 = max(...X) - 0.05
        k.poly(M.glass, [
          [x0, 1.66, -0.02],
          [x1, 1.66, -0.02],
          [x1, 2.36, -0.02],
          [x0, 2.36, -0.02],
        ])
        if (!k.far) {
          k.box(y, x0 - 0.05, 1.62, -0.03, x0, 2.42, 0.0, 'blrud')
          k.box(y, x1, 1.62, -0.03, x1 + 0.05, 2.42, 0, 'bud')
          k.box(blk, x0, 2.0, -0.02, x1, 2.03, 0, 'blr')
        } else
          k.poly(y, [
            [x1, 1.62, 0],
            [x1 + 0.1, 1.62, 0],
            [x1 + 0.1, 2.42, 0],
            [x1, 2.42, 0],
          ])
      }
      k.keep(() =>
        k.box(y, s > 0 ? -z1 : z0, 2.36, -0.03, s > 0 ? -z0 : z1, 2.66, 0, k.far ? 'blrud' : 'blru', 2.5)
      )
      if (!k.far) board(k, 'bus', s > 0 ? 1.4 : -1.4, 1.32, 3.4, 0.3, 0.004, 0xcf9226, 0x1a1a18)
    })
    k.round(0.7, () => {
      const r = top.map(([x, h]) => [z1, mix(z1, z0, 0.33), mix(z1, z0, 0.66), z0].map((z) => [s * x, h, z]))
      if (s < 0) for (const e of r) e.reverse()
      k.keep(() => k.loft(y, r))
    })
  }
  k.quad(
    mat(ENAMEL, 0xd8d0bc, { g: 0.5 }),
    [-w + 0.3, H, z1],
    [w - 0.3, H, z1],
    [w - 0.3, H, z0],
    [-w + 0.3, H, z0],
    1,
    4
  )
  const face = (z, s) => {
    const p = [
      [w, F],
      [w, 1.62],
      ...top.map((q) => q),
      ...[...top].reverse().map(([a, b]) => [-a, b]),
      [-w, 1.62],
      [-w, F],
    ]
    k.at([0, 0, z], [s, 0, 0], [0, 1, 0], () =>
      k.poly(
        y,
        p.map(([a, b]) => [a, b, 0])
      )
    )
  }
  face(z1, 1)
  face(z0, -1)
  k.poly(M.glass, [
    [-1.02, 1.62, z1 + 0.01],
    [1.02, 1.62, z1 + 0.01],
    [0.98, 2.4, z1 + 0.01],
    [-0.98, 2.4, z1 + 0.01],
  ])
  k.at([0, 0, z0 - 0.01], [-1, 0, 0], [0, 1, 0], () => {
    k.poly(M.glass, [
      [-0.95, 1.66, 0],
      [-0.42, 1.66, 0],
      [-0.42, 2.36, 0],
      [-0.95, 2.36, 0],
    ])
    k.poly(M.glass, [
      [0.42, 1.66, 0],
      [0.95, 1.66, 0],
      [0.95, 2.36, 0],
      [0.42, 2.36, 0],
    ])
    k.poly(M.glass, [
      [-0.32, 1.5, 0],
      [0.32, 1.5, 0],
      [0.32, 2.36, 0],
      [-0.32, 2.36, 0],
    ])
  })
  // snout and wings
  const S = [
      [0.6, 0.62],
      [0.66, 1.0],
      [0.6, 1.38],
      [0.4, 1.52],
      [0, 1.56],
    ],
    sn = (z) => (f) =>
      [
        ...S.map(([x, h]) => [x * f, mix(1.0, h, f)]),
        ...S.slice(0, -1)
          .reverse()
          .map(([x, h]) => [-x * f, mix(1.0, h, f)]),
      ].map(([x, h]) => [x, h, z])
  k.round(0.9, () => {
    const r = [sn(3.98)(0.88), sn(3.92)(0.97), sn(3.7)(1), sn(2.55)(1.12)],
      g = r[0].map((_, i) => r.map((e) => e[i]))
    k.loft(
      y,
      g
        .reverse()
        .map((e) => [...e].reverse())
        .reverse()
    )
  })
  k.poly(SEAL, sn(3.98)(0.88))
  for (const s of [1, -1])
    k.round(1, () => {
      const a = Array.from({ length: 7 }, (_, i) => {
          const f = (i / 6) * PI
          return [3.32 + cos(f) * 0.66, 0.62 + sin(f) * 0.5]
        }),
        r = [s * 1.12, s * 0.6].map((x) => a.map(([z, h]) => [x, h, z]))
      k.loft(blk, s > 0 ? r : r.map((e) => [...e].reverse()))
    })
  for (const [z, d] of [
    [3.3, 0.98],
    [-3.0, 1.0],
  ])
    for (const s of [1, -1]) wheel(k, s * d, 0.48, z, 0.48, { rim: y, plain: true, w: 0.13 })
  if (k.far) return
  for (let i = 0; i < 5; i++) k.box(M.chrome, -0.46, 0.74 + i * 0.13, 3.98, 0.46, 0.77 + i * 0.13, 4.04, 'b')
  eyes(
    k,
    [
      [-0.8, 1.06],
      [0.8, 1.06],
    ],
    3.86,
    0.1,
    LENS
  )
  eyes(
    k,
    [
      [-0.72, 2.72],
      [-0.5, 2.72],
      [0.5, 2.72],
      [0.72, 2.72],
    ],
    2.56,
    0.07,
    RED,
    1,
    0.06
  )
  eyes(
    k,
    [
      [-0.9, 1.3],
      [0.9, 1.3],
    ],
    z0 - 0.01,
    0.07,
    RED,
    -1,
    0.05
  )
  k.box(blk, -1.15, 0.48, 3.98, 1.15, 0.72, 4.12, '')
  k.box(blk, -1.15, 0.48, z0 - 0.12, 1.15, 0.7, z0, '')
  board(k, 'school', 0, 2.72, 0.78, 0.16, z1 + 0.01, 0xcf9226, 0x1a1a18)
  k.at([0, 2.72, z0 - 0.01], [-1, 0, 0], [0, 1, 0], () =>
    board(k, 'bus', 0, 0, 1.7, 0.2, 0, 0xcf9226, 0x1a1a18)
  )
  k.box(M.black, -1.1, 0.44, z0 + 0.2, 1.1, 0.62, z1, 'u')
  for (const s of [1, -1]) {
    k.box(M.black, s * w - 0.02, 0.62, 1.75, s * w + 0.004, 0.63, 2.4)
    k.rod(M.zinc, [s * 1.1, 2.2, 2.6], [s * 1.36, 2.3, 2.78], 0.012, 3)
    k.box(blk, s * 1.36 - 0.09, 2.02, 2.77, s * 1.36 + 0.09, 2.34, 2.79)
  }
}

// Split level: garage and bedrooms stacked on the left, half a storey down to the living room on the right
function split(k) {
  const F = 1.05,
    U = 2.72,
    T = 5.18,
    t = 3.55,
    r = 0.34,
    zb = -7.6,
    id = (n, h, f = F) => ({ floor: f, id: n, h }),
    win = { ny: 2, sash: 1, shut: 0.32 },
    base = { y: 0.95, m: M.brick }
  const hi = gable(k, {
      x0: -6.6,
      x1: -0.4,
      z0: zb,
      z1: 0.9,
      y: T,
      rise: r,
      over: 0.55,
      rake: 0.35,
      pipes: [1, 0],
    }),
    lo = gable(k, {
      x0: -0.4,
      x1: 6.4,
      z0: zb + 0.5,
      z1: 0,
      y: t,
      rise: r,
      over: 0.65,
      rake: 0.45,
      ends: 'r',
      pipes: [0, 1],
    })
  // Upstairs leans out over the garage
  wall(k, [-6.6, 0.45], [-0.4, 0.45], -0.6, U - 0.18, {
    m: M.brick,
    over: 0.5,
    line: () => U - 0.18,
    open: [
      garage(0.6, 3.9, 0.02, 2.2, { id: 46, h: 0.7 }),
      window_(4.65, 5.55, 1.0, 2.05, { floor: 0.0, id: 54, h: 0.6 }, { ny: 2, sash: 1 }),
    ],
  })
  k.box(M.white, -6.6, U - 0.2, 0.45, -0.4, U - 0.12, 0.9, 'bu', 2.4)
  wall(k, [-6.6, 0.9], [-0.4, 0.9], U - 0.18, T, {
    m: M.wallTop,
    over: 0.55,
    line: () => hi.yl,
    open: [
      window_(0.8, 2.5, U + 0.95, U + 2.15, id(45, 0.7, U), { nx: 4, ...win }),
      window_(3.75, 5.45, U + 0.95, U + 2.15, id(37, 0.62, U), { nx: 4, ...win }),
    ],
  })
  const sl = (s) => hi.line(zb + s)
  wall(k, [-6.6, zb], [-6.6, 0.9], -0.6, T, {
    m: M.wall,
    base: { y: U - 0.18, m: M.brick },
    over: 0.28,
    line: sl,
    top: sl,
    peaks: [4.25],
    open: [
      window_(1.4, 2.4, U + 0.95, U + 2.15, id(21, 0.6, U), win),
      window_(5.6, 6.6, U + 0.95, U + 2.15, id(45, 0.7, U), win),
      window_(2.0, 3.0, 1.0, 2.0, { floor: 0, id: 33, h: 0.5 }, { ny: 2 }),
    ],
  })
  wall(k, [-0.4, 0.9], [-0.4, 0], U - 0.18, T, { m: M.wall })
  wall(k, [-0.4, 0.45], [-0.4, 0], -0.6, U - 0.18, { m: M.brick })
  const sr = (s) => hi.line(-s)
  wall(k, [-0.4, 0], [-0.4, zb], t, T, { m: M.wall, top: sr, peaks: [3.35] })
  wall(k, [-0.4, 0], [6.4, 0], -0.6, t, {
    base,
    over: 0.65,
    line: () => lo.yl,
    open: [
      door(0.55, 1.5, F, F + 2.1, id(14, 0.38), { lamp: 0.38 }),
      window_(2.5, 5.6, F + 0.55, F + 2.05, { ...id(8, 0.46), mid: 4 }, { nx: 4, ny: 1, bar: 0.03 }),
    ],
  })
  const s1 = (s) => lo.line(-s)
  wall(k, [6.4, 0], [6.4, zb + 0.5], -0.6, t, {
    base,
    over: 0.4,
    line: s1,
    top: s1,
    peaks: [3.55],
    open: [
      window_(1.2, 2.2, F + 0.8, F + 2.0, id(8, 0.46), win),
      window_(4.6, 5.8, F + 1.0, F + 2.0, id(17, 0.44), { nx: 2, ny: 1 }),
    ],
  })
  wall(k, [6.4, zb + 0.5], [-0.4, zb + 0.5], -0.6, t, {
    base,
    over: 0.6,
    line: () => lo.yl,
    open: [
      window_(1.0, 2.2, F + 0.9, F + 2.0, id(17, 0.44)),
      door(3.2, 4.1, F, F + 2.1, id(22, 0.4), { m: M.white }),
    ],
  })
  wall(k, [-0.4, zb], [-6.6, zb], -0.6, T, {
    base: { y: U - 0.18, m: M.brick },
    over: 0.5,
    line: () => hi.yl,
    open: [
      window_(1.2, 2.4, U + 0.95, U + 2.15, id(54, 0.66, U), win),
      window_(4.0, 5.2, U + 0.95, U + 2.15, id(21, 0.6, U), win),
    ],
  })
  chimney(k, 4.2, -4.6, 1.5, 0.7, 3.6, lo.yr + 1.05)
  aerial(k, -3.4, hi.yr + 0.1, -3.4, 2.3, 0.2)
  // Steps up to the door, iron rail, planter of stone
  for (let i = 0; i < 5; i++)
    k.box(M.slab, 0.0, -0.5, 0, 1.35, F - 0.12 - i * 0.19, 1.25 + i * 0.3, 'db', 1.5)
  k.near(() => {
    for (const x of [0.05, 1.3]) {
      k.tube(
        M.iron,
        [
          [x, F + 0.75, 0.1],
          [x, F + 0.78, 1.2],
          [x, 0.98, 2.4],
          [x, 0.1, 2.42],
        ],
        0.018,
        4
      )
      for (let i = 0; i < 5; i++)
        k.rod(
          M.iron,
          [x, max(0.1, F - 0.1 - i * 0.17), 1.2 + i * 0.28],
          [x, F + 0.75 - i * 0.17, 1.2 + i * 0.28],
          0.009,
          3
        )
    }
  })
  k.box(M.rubble, 1.75, -0.4, 0, 6.0, 0.62, 0.75, 'db', 1.6)
  k.near(() => {
    for (let i = 0; i < 7; i++)
      clump(
        k,
        2.1 + i * 0.59,
        0.76,
        0.4,
        0.4,
        0.34,
        6,
        i + 31,
        paint(M.leaf, [0x5f6c3e, 0x6d7444, 0x536339][i % 3])
      )
  })
  clump(k, -0.05, 0.5, 1.15, 0.5, 0.6, k.far ? 0 : 9, 61)
  clump(k, -6.2, 0.5, 1.4, 0.5, 0.62, k.far ? 3 : 9, 62, paint(M.leaf, 0x4c5a34))
  k.near(() => k.light([-4.3, 2.4, 1.15], LAMP, { h: 0.46, reach: 5, power: 2.6, halo: 0.6 }))
  path(k, 0.67, 2.5, 1.1)
  path(k, -4.35, 0.45, 3.3, 'drive')
}
// Bungalow with its gable to the street and a deep porch on stout piers: the one that stands at corners
function bungalow(k) {
  const F = 0.55,
    T = 3.05,
    r = 0.46,
    w = 4.7,
    zb = -11,
    P = 2.7,
    id = (n, h) => ({ floor: F, id: n, h }),
    base = { y: 0.42, m: M.brick },
    win = { ny: 2, sash: 1 },
    turned = (z, fn) => k.at([0, 0, z], [0, 0, -1], [0, 1, 0], fn)
  let a, b
  turned(0, () => {
    a = gable(k, { x0: 0, x1: -zb, z0: -w, z1: w, y: T, rise: r, over: 0.7, rake: 0.65, pipes: [1, 1] })
  })
  turned(P, () => {
    b = gable(k, {
      x0: 0,
      x1: P + 0.3,
      z0: -w - 0.1,
      z1: 1.9,
      y: T - 0.22,
      rise: r,
      over: 0.6,
      rake: 0.65,
      ends: 'l',
      pipes: [0, 0],
    })
  })
  const top = (s) => T + (w - abs(s - w)) * r
  wall(k, [-w, 0], [w, 0], -0.6, T, {
    base,
    over: P,
    line: (s) => (s < 6.6 ? T - 0.3 : top(s)),
    top,
    peaks: [w],
    upper: { y: T - 0.05, m: M.wallTop },
    open: [
      window_(0.7, 2.7, F + 0.7, F + 2.1, { ...id(8, 0.42), mid: 1.7 }, { nx: 3, ny: 1 }),
      door(3.7, 4.65, F, F + 2.12, id(14, 0.38), { lamp: 0.37 }),
      window_(7.2, 8.4, F + 0.75, F + 2.1, id(37, 0.56), win),
    ],
  })
  wall(k, [w, 0], [w, zb], -0.6, T, {
    base,
    over: 0.7,
    line: () => a.yl,
    open: [
      window_(1.2, 2.2, F + 0.75, F + 2.1, id(37, 0.56), win),
      window_(4.4, 5.2, F + 1.1, F + 2.1, id(30, 0.6), { nx: 1 }),
      window_(7.6, 8.6, F + 0.75, F + 2.1, id(45, 0.7), win),
    ],
  })
  wall(k, [-w, zb], [-w, 0], -0.6, T, {
    base,
    over: 0.7,
    line: () => a.yl,
    open: [
      window_(1.2, 2.4, F + 0.9, F + 2.1, id(17, 0.44)),
      window_(4.6, 5.8, F + 0.75, F + 2.1, id(10, 0.48), win),
      window_(8.6, 9.8, F + 0.75, F + 2.1, id(8, 0.42), win),
    ],
  })
  wall(k, [w, zb], [-w, zb], -0.6, T, {
    base,
    over: 0.6,
    line: top,
    top,
    peaks: [w],
    open: [
      door(2.0, 2.9, F, F + 2.1, id(22, 0.4), { m: M.white }),
      window_(5.0, 6.4, F + 0.9, F + 2.1, id(17, 0.44)),
    ],
  })
  // Porch: floor, piers, tapered posts, beam, rail, a seat on chains
  const y = T - 0.42,
    c = -1.4,
    h = 3.3
  k.box(M.brick, -w - 0.1, -0.5, 0, 1.9, F - 0.12, P, 'dub', 1.6)
  k.box(M.grey, -w - 0.16, F - 0.12, 0, 1.96, F - 0.03, P + 0.06, 'b', 1.8)
  wall(k, [-w - 0.1, P], [1.9, P], y + 0.24, T - 0.22, {
    m: M.wallTop,
    top: (s) => T - 0.22 + (h - abs(s - h)) * r,
    peaks: [h],
    over: 0.5,
    line: (s) => T - 0.22 + (h - abs(s - h)) * r,
    open: k.far
      ? []
      : [
          window_(
            2.95,
            3.65,
            T + 0.25,
            T + 0.8,
            { floor: T - 1.5, id: 62, h: 0 },
            { nx: 3, ny: 1, m: M.white }
          ),
        ],
  })
  k.box(M.white, -w - 0.1, y, P - 0.24, 1.9, y + 0.24, P, '', 1.8)
  for (const x of [-w + 0.1, 1.7]) k.box(M.white, x - 0.1, y, 0, x + 0.1, y + 0.22, P - 0.24, 'fb')
  k.quad(
    M.cream,
    [-w - 0.1, y + 0.23, 0],
    [1.9, y + 0.23, 0],
    [1.9, y + 0.23, P],
    [-w - 0.1, y + 0.23, P],
    k.far ? 1 : 4,
    k.far ? 1 : 2
  )
  for (const x of [-w + 0.18, -1.55, 1.62]) {
    k.box(M.brick, x - 0.3, -0.5, P - 0.6, x + 0.3, F + 0.72, P + 0.02, 'du')
    k.box(M.concrete, x - 0.35, F + 0.72, P - 0.65, x + 0.35, F + 0.8, P + 0.07, '')
    const q = (s, y) =>
      [
        [-s, y, s],
        [s, y, s],
        [s, y, -s],
        [-s, y, -s],
        [-s, y, s],
      ].map(([a, b, d]) => [x + a, b, P - 0.29 + d])
    k.keep(() => k.loft(M.white, [q(0.21, F + 0.8), q(0.14, y)]))
  }
  k.near(() => {
    const rail = (A, B) => {
      k.bar(M.white, [A, F + 0.66, P - 0.29], [B, F + 0.66, P - 0.29], 0.05, 0.09, 'du')
      k.bar(M.white, [A, F + 0.1, P - 0.29], [B, F + 0.1, P - 0.29], 0.05, 0.05)
      for (let x = A + 0.09; x < B - 0.04; x += 0.13)
        k.box(M.white, x - 0.016, F + 0.1, P - 0.31, x + 0.016, F + 0.66, P - 0.27, 'du')
    }
    rail(-w + 0.48, -1.85)
    k.at([-3.35, F + 0.5, 1.25], [1, 0, 0], [0, 1, 0], () => {
      for (let i = 0; i < 4; i++) k.box(M.plank, -0.7, 0, -0.24 + i * 0.12, 0.7, 0.03, -0.14 + i * 0.12)
      for (let i = 0; i < 4; i++) k.box(M.plank, -0.7, 0.1 + i * 0.12, -0.28, 0.7, 0.19 + i * 0.12, -0.25)
      for (const s of [-0.66, 0.66]) {
        k.box(M.plank, s - 0.03, 0.02, -0.26, s + 0.03, 0.3, 0.24)
        for (const z of [-0.24, 0.22]) k.rod(M.iron, [s, 0.3, z], [s, y - F - 0.5 + 0.2, z], 0.008, 3)
      }
    })
    k.box(lamp(LAMP, 0.37, PLAIN, 0xe9d9ae), -0.55, y + 0.05, 1.1, -0.35, y + 0.22, 1.3, 'u')
    k.light([-0.45, y - 0.1, 1.2], LAMP, { h: 0.37, reach: 6, power: 4, halo: 0.8 })
    for (let i = 0; i < 4; i++)
      k.box(M.slab, -1.2, -0.4, P, 1.3, F - 0.16 - i * 0.15, P + 0.3 + i * 0.3, 'db')
  })
  chimney(k, w + 0.02, -3.4, 1.0, 1.5, -0.6, a.yr + 0.75)
  aerial(k, -0.4, a.yr + 0.1, -7.5, 2.3, 1.2)
  path(k, 0.05, P + 1.2, 1.3)
  path(k, w + 2.6, -0.5, 2.8, 'drive')
  for (const [x, z, s] of [
    [-4.3, P + 0.5, 0.85],
    [-3.2, P + 0.5, 0.7],
    [-2.2, P + 0.5, 0.8],
    [2.6, 0.55, 0.9],
    [3.6, 0.55, 0.75],
    [4.5, 0.55, 0.95],
  ])
    clump(
      k,
      x,
      0.38 * s,
      z,
      0.55 * s,
      0.5 * s,
      k.far ? 0 : 9,
      round(x * 9) + 90,
      paint(M.leaf, [0x5b6838, 0x4c5a34][round(abs(x)) % 2]),
      0.9
    )
}
// Brick cottage: a steep cross gable, a round-headed door beside a chimney that climbs the front
function brickhouse(k) {
  const F = 0.45,
    T = 3.0,
    r = 1.0,
    zb = -7.4,
    w = 5.2,
    id = (n, h) => ({ floor: F, id: n, h }),
    win = { nx: 3, ny: 3, m: M.cream },
    m = M.brick,
    stone = paint(M.stone, 0xb3a68e)
  const main = gable(k, {
    x0: -w,
    x1: w,
    z0: zb,
    z1: 0,
    y: T,
    rise: r,
    over: 0.28,
    rake: 0.2,
    trim: M.cream,
    pipes: [1, 1],
  })
  let g
  k.at([-2.5, 0, 1.1], [0, 0, -1], [0, 1, 0], () => {
    g = gable(k, {
      x0: 0,
      x1: 4.4,
      z0: -2.0,
      z1: 2.0,
      y: T - 0.25,
      rise: 1.45,
      over: 0.22,
      rake: 0.16,
      ends: 'l',
      trim: M.cream,
      gutter: false,
    })
  })
  const ft = (s) => T - 0.25 + (2 - abs(s - 2)) * 1.45
  wall(k, [-4.5, 1.1], [-0.5, 1.1], -0.6, T, {
    m,
    top: ft,
    peaks: [2],
    over: 0.16,
    line: ft,
    open: [
      window_(0.85, 3.15, F + 0.65, F + 2.05, { ...id(8, 0.44), mid: 2 }, { ...win, nx: 5 }),
      window_(1.5, 2.5, 3.7, 4.85, { floor: 3.1, id: 45, h: 0.7 }, win),
    ],
  })
  for (const s of [-1, 1])
    k.box(m, -2.5 + s * 2, -0.6, 0, -2.5 + s * 2, T - 0.25, 1.1, s < 0 ? 'rfbud' : 'lfbud')
  wall(k, [-w, 0], [-4.5, 0], -0.6, T, { m, over: 0.28, line: () => main.yl })
  wall(k, [-0.5, 0], [w, 0], -0.6, T, {
    m,
    over: 0.28,
    line: () => main.yl,
    open: [
      door(0.45, 1.45, F, F + 2.15, id(14, 0.38), { lamp: 0, lite: [0.3, 0.62, 0.7, 0.86] }),
      window_(3.55, 5.05, F + 0.75, F + 2.1, id(10, 0.5), win),
    ],
  })
  const L = (s) => main.line(zb + s),
    R = (s) => main.line(-s)
  wall(k, [w, 0], [w, zb], -0.6, T, {
    m,
    over: 0.16,
    line: R,
    top: R,
    peaks: [3.7],
    open: [
      window_(1.0, 2.2, F + 0.75, F + 2.1, id(10, 0.5), win),
      window_(4.9, 6.0, F + 0.9, F + 2.1, id(17, 0.44), win),
      window_(3.1, 4.3, 3.7, 5.0, { floor: 3.2, id: 37, h: 0.66 }, win),
    ],
  })
  wall(k, [-w, zb], [-w, 0], -0.6, T, {
    m,
    over: 0.16,
    line: L,
    top: L,
    peaks: [3.7],
    open: [
      window_(1.2, 2.4, F + 0.75, F + 2.1, id(33, 0.5), win),
      window_(4.9, 6.0, F + 0.75, F + 2.1, id(8, 0.44), win),
      window_(3.1, 4.3, 3.7, 5.0, { floor: 3.2, id: 21, h: 0.74 }, win),
    ],
  })
  wall(k, [w, zb], [-w, zb], -0.6, T, {
    m,
    over: 0.28,
    line: () => main.yl,
    open: [
      window_(1.0, 2.2, F + 0.9, F + 2.1, id(17, 0.44), win),
      door(3.6, 4.5, F, F + 2.1, id(22, 0.4), { m: M.cream }),
      window_(6.4, 8.0, F + 0.75, F + 2.1, id(33, 0.5), win),
    ],
  })
  // Stone arch round the door, a hood lamp, the chimney with its shoulders
  k.near(() => {
    const c = 0.45,
      n = 9,
      R0 = 0.62,
      R1 = 0.86,
      y = F + 1.62
    for (let i = 0; i < n; i++) {
      const a = (PI * i) / n + 0.02,
        b = (PI * (i + 1)) / n - 0.02,
        p = (r, a, z) => [c + cos(a) * r, y + sin(a) * r * 1.0, z],
        o = i % 2 ? 0.07 : 0.05
      k.poly(paint(stone, i % 2 ? 0xb3a68e : 0xa59880), [p(R0, a, o), p(R1, a, o), p(R1, b, o), p(R0, b, o)])
      k.poly(stone, [p(R1, a, o), p(R1, a, 0), p(R1, b, 0), p(R1, b, o)])
    }
    for (const s of [-1, 1])
      for (let i = 0; i < 4; i++)
        k.box(
          paint(stone, i % 2 ? 0xb3a68e : 0xa59880),
          c + s * R0,
          F + i * 0.405,
          0,
          c + s * (R1 + (i % 2 ? 0.0 : 0.08)),
          F + i * 0.405 + 0.39,
          0.06,
          'b'
        )
    k.box(M.black, c - 0.05, y + 1.0, 0, c + 0.05, y + 1.12, 0.18, 'b')
    k.box(lamp(LAMP, 0.38, PLAIN, 0xe9d9ae), c - 0.07, y + 0.84, 0.1, c + 0.07, y + 1.02, 0.24)
    k.light([c, y + 0.88, 0.4], LAMP, { h: 0.38, reach: 5.5, power: 3.4, halo: 0.8 })
  })
  k.box(m, 1.45, -0.6, 0, 2.85, 2.9, 0.62, 'dub', 1.6)
  const q0 = [
      [1.45, 2.9, 0.62],
      [2.85, 2.9, 0.62],
      [2.85, 2.9, 0],
      [1.45, 2.9, 0],
    ],
    q1 = [
      [1.65, 3.5, 0.55],
      [2.55, 3.5, 0.55],
      [2.55, 3.5, 0],
      [1.65, 3.5, 0],
    ]
  for (let i = 0; i < 4; i++)
    k.poly(i === 0 ? m : M.concrete, [q0[i], q0[(i + 1) % 4], q1[(i + 1) % 4], q1[i]])
  chimney(k, 2.1, 0.2, 0.9, 0.72, 3.5, main.yr + 0.7, m)
  k.near(() => {
    for (const [x, y] of [
      [1.7, 1.2],
      [2.5, 2.1],
      [1.9, 2.5],
      [2.3, 0.7],
      [2.0, 4.2],
      [2.4, 5.0],
    ])
      k.box(stone, x - 0.12, y, 0.0, x + 0.14, y + 0.13, y < 2.9 ? 0.63 : 0.57, 'b')
  })
  k.box(M.slab, -0.35, -0.4, 0, 1.35, F - 0.04, 1.1, 'db')
  k.box(M.slab, -0.15, -0.4, 1.1, 1.15, F - 0.22, 1.5, 'db')
  aerial(k, 3.4, main.yr + 0.1, -3.7, 2.2, 0.5)
  path(k, 0.5, 1.5, 1.1)
  path(k, w + 2.2, 0, 2.7, 'drive')
  for (const [x, z, s] of [
    [-4.2, 1.6, 0.8],
    [-3.2, 1.65, 0.62],
    [-1.8, 1.65, 0.62],
    [-0.9, 1.6, 0.8],
    [3.5, 0.5, 0.8],
    [4.6, 0.5, 0.95],
  ])
    clump(
      k,
      x,
      0.42 * s,
      z,
      0.55 * s,
      0.55 * s,
      k.far ? 0 : 9,
      round(x * 11) + 70,
      paint(M.leaf, [0x46552f, 0x5b6838][round(abs(x)) % 2]),
      0.9
    )
}
// House of the day after tomorrow: two roofs that meet in a valley, glass up to them, a wall of stone, a carport
function modern(k) {
  const F = 0.22,
    zb = -8.2,
    xl = -6.8,
    xv = -1.6,
    xr = 6.2,
    yl = 4.35,
    yv = 2.78,
    yr = 4.0,
    ov = 1.25,
    th = 0.24,
    H = (x) => (x < xv ? mix(yl, yv, (x - xl) / (xv - xl)) : mix(yv, yr, (x - xv) / (xr - xv))),
    id = (n, h) => ({ floor: F, id: n, h }),
    dark = mat(PLANK, 0x5a4632, { g: 0.25 }),
    soffit = mat(PLANK, 0xa87c4e, { g: 0.25 }),
    post = paint(M.iron, 0x2f3230)
  const edge = (x, X) => {
    const a = H(x),
      b = H(X),
      z0 = zb - 0.7,
      z1 = ov,
      n = k.far ? 1 : 3
    k.quad(FLATROOF, [x, a + th, z1], [X, b + th, z1], [X, b + th, z0], [x, a + th, z0], n, n)
    k.quad(soffit, [x, a, z0], [X, b, z0], [X, b, z1], [x, a, z1], n, n)
    k.quad(M.white, [x, a, z1], [X, b, z1], [X, b + th, z1], [x, a + th, z1], n)
    k.quad(M.white, [X, b, z0], [x, a, z0], [x, a + th, z0], [X, b + th, z0], n)
  }
  const xL = xl - 0.8,
    xR = xr + 0.8
  edge(xL, xv)
  edge(xv, xR)
  k.poly(M.white, [
    [xL, H(xL), zb - 0.7],
    [xL, H(xL), ov],
    [xL, H(xL) + th, ov],
    [xL, H(xL) + th, zb - 0.7],
  ])
  k.poly(M.white, [
    [xR, H(xR), ov],
    [xR, H(xR), zb - 0.7],
    [xR, H(xR) + th, zb - 0.7],
    [xR, H(xR) + th, ov],
  ])
  // Left half: living room behind glass from floor to roof. Right half: boards with a strip of windows under the roof
  const cuts = [xl, -5.1, -3.4, xv]
  for (let i = 0; i < 3; i++) {
    const a = cuts[i],
      b = cuts[i + 1],
      m = mat(ROOM, 0xffffff, { g: [5, 4, 0][i] / 255, e: hex(WARM), h: 0.42, w: 3 }),
      h = 2.45,
      rim = [
        [0, 0],
        [5.1, 0],
        [5.1, 5.1],
        [0, 5.1],
      ]
    k.poly(
      m,
      [
        [a, F, 0],
        [b, F, 0],
        [b, h, 0],
        [a, h, 0],
      ],
      [
        [a + 4, 0],
        [b + 4, 0],
        [b + 4, h - F],
        [a + 4, h - F],
      ],
      null,
      rim
    )
    k.poly(
      m,
      [
        [a, h, 0],
        [b, h, 0],
        [b, H(b), 0],
        [a, H(a), 0],
      ],
      [
        [a + 4, h - F],
        [b + 4, h - F],
        [b + 4, H(b) - F],
        [a + 4, H(a) - F],
      ],
      null,
      rim
    )
    k.near(() => {
      k.box(post, a - 0.04, F, -0.02, a + 0.04, H(a), 0.07, 'bdu')
      k.box(post, a, h - 0.04, 0, b, h + 0.04, 0.06, 'blr')
    })
  }
  k.box(M.concrete, xl, -0.6, -0.2, xv, F, 0.1, 'db', 2)
  k.near(() => k.box(post, xv - 0.04, F, -0.02, xv + 0.04, yv, 0.07, 'bdu'))
  wall(k, [xv, 0], [xr, 0], -0.6, 2.62, {
    m: dark,
    base: { y: F, m: M.concrete },
    open: [
      door(0.9, 1.95, F, 2.35, id(14, 0.38), { lite: [0.35, 0.12, 0.65, 0.92] }),
      window_(3.5, 6.6, 1.55, 2.35, { ...id(45, 0.62), mid: 5 }, { nx: 3, ny: 1, m: M.white }),
    ],
  })
  {
    const m = mat(ROOM, 0xffffff, { g: 45 / 255, e: hex(WARM), h: 0.42 }),
      n = 3
    for (let i = 0; i < n; i++) {
      const a = mix(xv, xr, i / n),
        b = mix(xv, xr, (i + 1) / n)
      k.poly(
        m,
        [
          [a, 2.62, 0],
          [b, 2.62, 0],
          [b, H(b), 0],
          [a, H(a), 0],
        ],
        [
          [-0.5, 1.6],
          [0.8, 1.6],
          [0.8, 2.3],
          [-0.5, 2.3],
        ],
        null,
        [
          [0, 3],
          [5.1, 3],
          [5.1, 5.1],
          [0, 5.1],
        ]
      )
      k.near(() => k.box(post, b - 0.03, 2.62, 0, b + 0.03, H(b), 0.05, 'bdu'))
    }
    k.box(M.white, xv, 2.56, 0, xr, 2.68, 0.06, 'b')
  }
  const side = (X, s) => {
    const y = H(X)
    wall(k, s > 0 ? [X, 0] : [X, zb], s > 0 ? [X, zb] : [X, 0], -0.6, y, {
      m: dark,
      base: { y: F, m: M.concrete },
      over: 0.8,
      line: () => y,
      open: [
        window_(1.6, 2.8, 1.2, 2.4, id(s > 0 ? 37 : 5, 0.6), { nx: 2, ny: 1 }),
        window_(5.0, 6.2, 1.2, 2.4, id(s > 0 ? 54 : 33, 0.5), { nx: 2, ny: 1 }),
      ],
    })
  }
  side(xr, 1)
  side(xl, -1)
  wall(k, [xr, zb], [xl, zb], -0.6, 2.7, {
    m: dark,
    top: (s) => H(xr - s),
    peaks: [xr - xv],
    open: [
      window_(1.0, 3.2, 0.9, 2.3, id(17, 0.44), { nx: 3, ny: 1 }),
      window_(8.6, 12, F + 0.1, 2.4, { ...id(8, 0.42), mid: 10 }, { nx: 4, ny: 1 }),
    ],
  })
  // Wall of fieldstone that runs out through the glass, chimney of the same stone
  k.box(M.rubble, xv - 0.25, -0.6, -2.4, xv + 0.25, yv - 0.02, 2.6, 'du', 1.8)
  k.box(M.rubble, -3.0, 2.9, -4.9, -1.7, 5.3, -3.9, 'du', 1.6)
  k.box(M.concrete, -3.08, 5.3, -4.98, -1.62, 5.4, -3.82, '')
  k.near(() =>
    k.at([xv + 0.27, 1.5, 1.7], [0, 0, -1], [0, 1, 0], () => {
      k.box(M.black, -0.42, -0.17, -0.01, 0.42, 0.17, 0.02, 'b')
      board(k, 'num1', 0, 0, 0.78, 0.28, 0.022, 0x141414, 0xe4dcc8)
    })
  )
  // Carport on the right: a flat slab on slim posts, pierced screen
  const cx = xr + 4.2,
    Y = 2.5
  k.box(M.white, xr, Y, -6.2, cx, Y + 0.18, 0.8, 'lu', 2.4)
  k.quad(FLATROOF, [xr, Y + 0.18, 0.8], [cx, Y + 0.18, 0.8], [cx, Y + 0.18, -6.2], [xr, Y + 0.18, -6.2], 2, 2)
  k.box(M.slab, xr, -0.4, -6.2, cx, 0.06, 1.1, 'dl', 2.4)
  k.near(() => {
    for (const z of [0.45, -2.8, -5.9]) k.box(post, cx - 0.22, 0.06, z - 0.04, cx - 0.14, Y, z + 0.04, 'du')
    const o = mat(PLAIN, 0xc07a3a, { g: 0.3 })
    for (let i = 0; i < 9; i++)
      for (let j = 0; j < 4; j++)
        if ((i * 3 + j) % 4)
          k.box(
            (i + j) % 3 ? M.white : o,
            cx - 0.2,
            0.25 + j * 0.55,
            -5.7 + i * 0.32,
            cx - 0.16,
            0.72 + j * 0.55,
            -5.44 + i * 0.32,
            ''
          )
    k.box(lamp(LAMP, 0.48), 8.2, Y - 0.05, -2.3, 8.6, Y, -1.9, 'u')
    k.light([8.4, Y - 0.2, -2.1], LAMP, { h: 0.48, reach: 7, power: 2.6, halo: 0.5 })
    k.light([-0.2, 2.4, 0.9], LAMP, { h: 0.38, reach: 5, power: 3, halo: 0.6 })
    k.box(lamp(LAMP, 0.38), -0.3, H(-0.2) - 0.06, 0.5, -0.1, H(-0.2), 0.7, 'u')
    for (let i = 0; i < 4; i++)
      k.box(M.slab, -1.1, -0.3, 0.4 + i * 0.75, 0.5, 0.1 - i * 0.015, 1.0 + i * 0.75, 'db')
  })
  path(k, -0.3, 3.2, 1.6)
  path(k, (xr + cx) / 2, 1.1, cx - xr, 'drive')
  clump(k, -5.8, 0.36, 0.95, 0.6, 0.45, k.far ? 0 : 9, 33, paint(M.leaf, 0x6b7042))
  clump(k, -3.0, 0.3, 1.05, 0.45, 0.36, k.far ? 0 : 7, 34)
  for (let i = 0; i < 4; i++)
    clump(
      k,
      2.6 + i * 0.9,
      0.34,
      0.6,
      0.5,
      0.42,
      k.far ? 0 : 8,
      40 + i,
      paint(M.leaf, i % 2 ? 0x46552f : 0x5b6838)
    )
}

// ---- Landmarks ----
// Water tower on six legs: a round tank with the name of the town, a gallery, a riser, a red lamp for the pilots
function watertower(k) {
  const R = 4.6,
    y0 = 19.5,
    y1 = 25.2,
    n = k.far ? 12 : 28,
    pale = mat(PLAIN, 0xc4cbc4, { g: 0.35 }),
    leg = mat(PLAIN, 0xaeb6b0, { g: 0.35 }),
    rust = paint(pale, 0x9a8672),
    ring = (r, y, N = n) =>
      Array.from({ length: N + 1 }, (_, i) => {
        const a = (i / N) * TAU
        return [sin(a) * r, y, cos(a) * r]
      })
  // Tank: bowl below, plates, a cone with a ball on top. Every plate takes the weather its own way
  const prof = [
    [1.0, 16.7],
    [2.6, 17.35],
    [3.9, 18.4],
    [R, y0],
    [R, 21.4],
    [R, 23.3],
    [R, y1],
    [R + 0.12, y1 + 0.08],
    [2.4, 27.0],
    [0.35, 28.2],
    [0.3, 28.6],
    [0.001, 28.7],
  ]
  k.round(0.5, () =>
    k.loft(
      (j, i) => paint(pale, [0xc4cbc4, 0xbcc4bd, 0xc9cfc7, 0xb6beb6][((i * 7 + j * 5) % 11) % 4]),
      prof.map(([r, y]) => ring(r, y))
    )
  )
  const P = (x, y) => {
    const a = x / (R + 0.03)
    return [sin(a) * (R + 0.03), y, cos(a) * (R + 0.03)]
  }
  for (const s of [0, PI])
    k.turn(0, 0, 0, s, () =>
      cloth(k, P, -4.7, 4.7, 21.6, 22.95, 0xc4cbc4, 'town', 0x2f4a46, k.far ? 6 : 14, true)
    )
  k.near(() => {
    for (const y of [y0 + 0.02, y1 - 0.02])
      k.round(0.5, () =>
        k.loft(rust, [ring(R + 0.03, y - 0.05), ring(R + 0.05, y), ring(R + 0.03, y + 0.05)])
      )
    k.round(0.5, () => {
      k.loft(leg, [ring(R + 0.95, y0 - 0.12), ring(R + 0.95, y0 + 0.0)])
      k.loft(leg, [ring(R + 0.95, y0), ring(R, y0)])
      k.loft(leg, [ring(R, y0 - 0.12), ring(R + 0.95, y0 - 0.12)])
    })
    for (const h of [0.5, 1.0]) k.tube(leg, ring(R + 0.92, y0 + h).slice(0, -1), 0.025, 3, true)
    for (let i = 0; i < n; i += 1) {
      const a = (i / n) * TAU
      k.rod(
        leg,
        [sin(a) * (R + 0.92), y0, cos(a) * (R + 0.92)],
        [sin(a) * (R + 0.92), y0 + 1, cos(a) * (R + 0.92)],
        0.018,
        3
      )
    }
  })
  const foot = (i, y) => {
    const a = ((i + 0.5) / 6) * TAU,
      r = mix(6.1, R - 0.15, clamp(y / y0))
    return [sin(a) * r, y, cos(a) * r]
  }
  for (let i = 0; i < 6; i++) {
    k.rod(leg, foot(i, -0.6), foot(i, y0), 0.24, k.far ? 3 : 8, 0.2)
    k.near(() => {
      const [x, , z] = foot(i, 0)
      k.box(M.concrete, x - 0.6, -0.6, z - 0.6, x + 0.6, 0.35, z + 0.6, 'd')
      for (const y of [6.4, 12.8]) k.rod(leg, foot(i, y), foot((i + 1) % 6, y), 0.07, 4)
      for (const [a, b] of [
        [0.4, 6.4],
        [6.4, 12.8],
        [12.8, 19],
      ]) {
        k.rod(M.zinc, foot(i, a), foot((i + 1) % 6, b), 0.025, 3)
        k.rod(M.zinc, foot((i + 1) % 6, a), foot(i, b), 0.025, 3)
      }
    })
  }
  k.rod(leg, [0, -0.5, 0], [0, 17, 0], 0.55, k.far ? 4 : 12, 0.55)
  k.near(() => {
    for (const s of [-0.18, 0.18])
      k.rod(leg, add(foot(0, 0.4), [s, 0, 0.35]), add(foot(0, y0), [s, 0, 0.55]), 0.022, 3)
    for (let i = 0; i < 46; i++) {
      const p = add(foot(0, 0.7 + i * 0.41), [0, 0, 0.35 + (0.2 * i) / 46])
      k.bar(leg, add(p, [-0.18, 0, 0]), add(p, [0.18, 0, 0]), 0.02, 0.02)
    }
    for (let i = 0; i < 4; i++) {
      const a = ((i + 0.5) / 4) * TAU,
        p = [sin(a) * (R + 1.0), y0 + 0.12, cos(a) * (R + 1.0)]
      k.box(M.iron, p[0] - 0.12, p[1], p[2] - 0.12, p[0] + 0.12, p[1] + 0.22, p[2] + 0.12)
      k.light([sin(a) * (R + 1.7), y0 + 0.4, cos(a) * (R + 1.7)], 0xffe8c4, {
        h: 0.34,
        reach: 9,
        power: 16,
        halo: 0.6,
      })
    }
    k.at([0, 28.7, 0], [1, 0, 0], [0, 1, 0], () =>
      k.lathe(
        mat(ENAMEL, 0x9c2418, { g: 0.8, e: hex(0xff2a14), h: 0.27 }),
        [
          [0.1, 0],
          [0.17, 0.08],
          [0.15, 0.24],
          [0.001, 0.32],
        ],
        8,
        1
      )
    )
    k.light([0, 28.95, 0], 0xff2a14, { h: 0.27, halo: 2.2 })
  })
  if (k.far) k.light([0, 28.95, 0], 0xff2a14, { h: 0.27, halo: 2.2 })
}
// School: brick, long bands of windows, a stone doorway with a clock over it, a gym at one end
function school(k) {
  const F = 0.6,
    U = 4.0,
    T = 7.3,
    w = 17,
    D = 11,
    stone = paint(M.stone, 0xb9ad96),
    id = (n, h, f = F) => ({ floor: f, id: n, h }),
    strip_ = (a, b, y, f, n, h) => ({
      s0: a,
      s1: b,
      y0: y,
      y1: y + 1.75,
      draw(k) {
        const g = [134, 134, 133, 134][n % 4]
        shopPane(k, a, b, y, y + 1.75, k.far ? 0.05 : -0.08, { id: g, h, floor: f })
        if (k.far) return
        casing(k, M.cream, a, b, y, y + 1.75, 0.1, 0.05, -0.08)
        const c = round((b - a) / 1.05)
        for (let i = 1; i < c; i++)
          k.box(M.cream, mix(a, b, i / c) - 0.03, y, -0.08, mix(a, b, i / c) + 0.03, y + 1.75, -0.03, 'bdu')
        k.box(M.cream, a, y + 1.15, -0.08, b, y + 1.21, -0.03, 'blr')
      },
    })
  const bays = [
      [1.2, 6.6],
      [7.6, 13.0],
      [21.0, 26.4],
      [27.4, 32.8],
    ],
    front = []
  bays.forEach(([a, b], i) =>
    front.push(
      strip_(a, b, F + 0.95, F, i, 0.34 + i * 0.05),
      strip_(a, b, U + 0.95, U, i + 1, 0.42 + i * 0.04)
    )
  )
  wall(k, [-w, 0], [w, 0], -0.6, T, { m: M.brick, open: front, floors: [U] })
  wall(k, [w, 0], [w, -D], -0.6, T, {
    m: M.brick,
    open: [strip_(2, 9, F + 0.95, F, 2, 0.4), strip_(2, 9, U + 0.95, U, 3, 0.5)],
  })
  wall(k, [w, -D], [-w, -D], -0.6, T, {
    m: M.brick,
    open: bays.flatMap(([a, b], i) => [
      strip_(a, b, F + 0.95, F, i + 2, 0.4),
      strip_(a, b, U + 0.95, U, i, 0.48),
    ]),
  })
  wall(k, [-w, -D], [-w, 0], -0.6, T, { m: M.brick })
  k.quad(
    FLATROOF,
    [-w, T - 0.3, 0],
    [w, T - 0.3, 0],
    [w, T - 0.3, -D],
    [-w, T - 0.3, -D],
    k.far ? 3 : 6,
    k.far ? 1 : 3
  )
  k.box(stone, -w - 0.08, T - 0.02, -0.35, w + 0.08, T + 0.22, 0.1, '', 3)
  k.near(() => {
    k.box(stone, -w - 0.08, T - 0.02, -D - 0.08, -w + 0.3, T + 0.22, -0.35, 'fb', 3)
    k.box(stone, w - 0.3, T - 0.02, -D - 0.08, w + 0.08, T + 0.22, -0.35, 'fb', 3)
    k.box(stone, -w, U - 0.12, 0, w, U + 0.1, 0.07, 'b', 3)
    k.box(stone, -w - 0.02, F - 0.1, 0, w + 0.02, F + 0.06, 0.08, 'b', 3)
    for (let i = 0; i < 3; i++) k.box(M.zinc, -11 + i * 9, T - 0.3, -5, -9.6 + i * 9, T + 0.5, -3.6, 'd')
  })
  // Doorway: a stone front a little proud of the brick, three doors, the name, a clock
  k.box(stone, -3.0, -0.6, 0, -1.9, T + 1.2, 0.45, 'bd', 2.4)
  k.box(stone, 1.9, -0.6, 0, 3.0, T + 1.2, 0.45, 'bd', 2.4)
  k.box(stone, -1.9, 3.4, 0, 1.9, T + 1.2, 0.45, 'blr', 2.4)
  k.box(stone, -3.0, T - 0.3, -0.6, 3.0, T + 1.2, 0, 'd', 2.4)
  shopPane(k, -1.9, 1.9, F, 3.4, 0.02, { id: 6, w: 0, h: 0.33, floor: F })
  k.near(() => {
    const m = mat(PLAIN, 0x6e3428, { g: 0.4 })
    for (let i = 0; i <= 3; i++)
      k.box(m, -1.9 + i * 1.267 - 0.06, F, 0.02, -1.9 + i * 1.267 + 0.06, 3.4, 0.12, 'bd')
    for (let i = 0; i < 3; i++) {
      const a = -1.84 + i * 1.267
      k.box(m, a, F, 0.03, a + 1.15, F + 0.9, 0.09, 'bd')
      k.box(m, a, 2.6, 0.02, a + 1.15, 2.74, 0.1, 'b')
      k.box(M.chrome, a + 0.5, F + 1.0, 0.09, a + 0.65, F + 1.35, 0.13, 'b')
    }
    k.at([0, 5.75, 0.46], [1, 0, 0], [0, 0, 1], () => {
      k.lathe(
        (j) => (j < 2 ? M.iron : lamp(0xfff2d4, 0.31, PLAIN, 0xe8e4d6)),
        [
          [0.74, 0],
          [0.72, 0.06],
          [0.64, 0.05],
          [0.001, 0.052],
        ],
        20,
        0.4
      )
    })
    k.box(M.black, -0.02, 5.75, 0.52, 0.02, 6.22, 0.53, 'b')
    k.at([0, 5.75, 0.52], [1, 0, 0], [0, 1, 0], () =>
      k.bar(M.black, [0, 0, 0.01], [0.27, -0.18, 0.01], 0.05, 0.01)
    )
    k.light([0, 5.75, 1.0], 0xfff2d4, { h: 0.31, reach: 2.4, power: 1.2, halo: 0.8 })
    k.light([0, 3.2, 1.6], LAMP, { h: 0.32, reach: 6.5, power: 4.5, halo: 0.7 })
    for (const s of [-1, 1]) {
      k.box(M.black, s * 2.45 - 0.1, 2.7, 0.45, s * 2.45 + 0.1, 2.8, 0.7)
      k.at([s * 2.45, 2.95, 0.62], [1, 0, 0], [0, 1, 0], () =>
        k.lathe(
          lamp(LAMP, 0.32),
          [
            [0.001, -0.17],
            [0.17, 0],
            [0.001, 0.17],
          ],
          8,
          2
        )
      )
      k.light([s * 2.45, 2.95, 0.8], LAMP, { h: 0.32, reach: 4, power: 2, halo: 0.6 })
    }
  })
  board(k, 'school', 0, 4.35, 3.7, 0.55, 0.46, 0xb9ad96, 0x2b2926, { far: 1, cut: 1 })
  for (let i = 0; i < 4; i++)
    k.box(M.slab, -2.6 - i * 0.1, -0.5, 0, 2.6 + i * 0.1, F - 0.02 - i * 0.15, 1.6 + i * 0.35, 'db', 2.4)
  // Gym
  const g0 = w,
    g1 = w + 13,
    gz = -1.5,
    gb = -15,
    gT = 6.2
  wall(k, [g0, gz], [g1, gz], -0.6, gT, {
    m: M.brick,
    open: [0, 1, 2].map((i) => ({
      s0: 1.4 + i * 4,
      s1: 3.8 + i * 4,
      y0: 3.6,
      y1: 5.4,
      draw(k) {
        shopPane(k, 1.4 + i * 4, 3.8 + i * 4, 3.6, 5.4, k.far ? 0.05 : -0.08, { id: 131, h: 0.5, floor: 2.6 })
        k.near(() => {
          casing(k, M.cream, 1.4 + i * 4, 3.8 + i * 4, 3.6, 5.4, 0.1, 0.05, -0.08)
          for (let j = 1; j < 4; j++)
            k.box(
              M.cream,
              1.4 + i * 4 + j * 0.6 - 0.025,
              3.6,
              -0.08,
              1.4 + i * 4 + j * 0.6 + 0.025,
              5.4,
              -0.04,
              'bdu'
            )
          k.box(M.cream, 1.4 + i * 4, 4.47, -0.08, 3.8 + i * 4, 4.53, -0.04, 'blr')
        })
      },
    })),
  })
  wall(k, [g1, gz], [g1, gb], -0.6, gT, { m: M.brick })
  wall(k, [g1, gb], [g0, gb], -0.6, gT, { m: M.brick })
  wall(k, [g0, gb], [g0, -D], -0.6, gT, { m: M.brick })
  k.round(0.5, () =>
    k.loft(
      paint(M.concrete, 0x8c8a82, { k: GRAVEL }),
      Array.from({ length: 7 }, (_, i) => {
        const f = i / 6,
          z = mix(gz + 0.3, gb - 0.3, f),
          y = gT + 1.5 * sin(f * PI) * 1.0
        return Array.from({ length: k.far ? 2 : 5 }, (_, j) => [mix(g0, g1 + 0.2, j / (k.far ? 1 : 4)), y, z])
      })
    )
  )
  k.at([g1, 0, (gz + gb) / 2], [0, 0, -1], [0, 1, 0], () =>
    mural(k, 0, 3.6, 9.6, 2.6, 0x2f5a48, 0xd8cfb4, [['go', 0, 0, 8.6, 1.9, 0xe2d8ba]])
  )
  k.box(M.cream, g0, gT - 0.05, gz, g1 + 0.2, gT + 0.12, gz + 0.34, 'b', 3)
  const arch = Array.from({ length: 7 }, (_, i) => [g1, gT + 1.5 * sin((i / 6) * PI), mix(gz, gb, i / 6)])
  k.poly(M.brick, [...arch].reverse().reverse())
  path(k, 0, 2.6, 3.2)
  path(k, (g0 + g1) / 2, gz, 8, 'drive')
}
// Drive-in: the screen on its frame looks at the lot, its back carries the name in neon for the road
function driveinscreen(k) {
  const w = 9.5,
    y0 = 4.2,
    y1 = 14.2,
    b = mat(PLANK, 0x46615c, { g: 0.15 }),
    t = mat(PLANK, 0x6b5a4a, { g: 0.1 }),
    g = (v) => hex(v * 0x010101)
  k.quad(
    mat(STUCCO, 0xd6d3c8, { g: 0.12 }),
    [-w, y0, 0.02],
    [w, y0, 0.02],
    [w, y1, 0.02],
    [-w, y1, 0.02],
    k.far ? 3 : 6,
    k.far ? 1 : 4
  )
  // Tonight: a long road, a low hill, a planet coming up. Black and white, a little scratched
  const q = (c, p) =>
      k.poly(
        mat(STUCCO, 0xd6d3c8, { g: 0.12, e: [(c * 0.94) | 0, (c * 0.98) | 0, c], h: 0.35 }),
        p.map(([x, y, z = 0.04]) => [x, y, z])
      ),
    X0 = -w + 0.5,
    X1 = w - 0.5,
    Y0 = y0 + 0.5,
    Y1 = y1 - 0.5,
    H = y0 + 3.9
  for (let i = 0; i < 4; i++)
    q([150, 120, 92, 70][i], [
      [X0, mix(H, Y1, i / 4)],
      [X1, mix(H, Y1, i / 4)],
      [X1, mix(H, Y1, (i + 1) / 4)],
      [X0, mix(H, Y1, (i + 1) / 4)],
    ])
  q(46, [
    [X0, Y0],
    [X1, Y0],
    [X1, H],
    [X0, H],
  ])
  if (!k.far) {
    const c = [3.0, y0 + 6.2],
      r = 2.3,
      at = (R, a, z) => [c[0] + cos(a) * R, c[1] + sin(a) * R * 0.99, z],
      N = 22
    for (let i = 0; i < N; i++)
      q(230 - abs(i - N / 2) * 4, [
        [...c, 0.05],
        at(r, (i / N) * TAU, 0.05),
        at(r, ((i + 1) / N) * TAU, 0.05),
      ])
    for (let j = 0; j < 4; j++) {
      const v = -1.4 + j * 0.85,
        l = sqrt(r * r - v * v) * 0.98
      q([180, 205, 172, 196][j], [
        [c[0] - l, c[1] + v, 0.06],
        [c[0] + l, c[1] + v, 0.06],
        [c[0] + sqrt(r * r - (v + 0.3) ** 2) * 0.98, c[1] + v + 0.3, 0.06],
        [c[0] - sqrt(r * r - (v + 0.3) ** 2) * 0.98, c[1] + v + 0.3, 0.06],
      ])
    }
    q(30, [
      [X0, H - 0.3, 0.07],
      [-5, H - 0.3, 0.07],
      [-6.2, H + 1.0, 0.07],
      [-7.6, H + 1.5, 0.07],
      [X0, H + 0.9, 0.07],
    ])
    q(24, [
      [-5.6, H - 0.3, 0.07],
      [X1, H - 0.3, 0.07],
      [X1, H + 0.35, 0.07],
      [6, H + 0.65, 0.07],
      [2, H + 0.2, 0.07],
      [-2, H + 0.4, 0.07],
    ])
    q(120, [
      [-3.4, Y0, 0.08],
      [1.8, Y0, 0.08],
      [-0.35, H - 0.3, 0.08],
      [-0.65, H - 0.3, 0.08],
    ])
    for (let i = 0; i < 4; i++) {
      const f = i / 4,
        e = f + 0.13,
        X = (v) => mix(-0.8, -0.5, v),
        Y = (v) => mix(Y0, H - 0.3, 1 - (1 - v) ** 1.8),
        W = (v) => 0.14 * (1 - v)
      q(210, [
        [X(f) - W(f), Y(f), 0.09],
        [X(f) + W(f), Y(f), 0.09],
        [X(e) + W(e), Y(e), 0.09],
        [X(e) - W(e), Y(e), 0.09],
      ])
    }
    q(14, [
      [-0.95, Y0 + 1.5, 0.1],
      [0.05, Y0 + 1.5, 0.1],
      [0.05, Y0 + 1.95, 0.1],
      [-0.12, Y0 + 2.0, 0.1],
      [-0.22, Y0 + 2.35, 0.1],
      [-0.72, Y0 + 2.35, 0.1],
      [-0.82, Y0 + 2.0, 0.1],
      [-0.95, Y0 + 1.95, 0.1],
    ])
    for (const x of [-0.82, -0.08])
      q(255, [
        [x - 0.07, Y0 + 1.72, 0.11],
        [x + 0.07, Y0 + 1.72, 0.11],
        [x + 0.07, Y0 + 1.86, 0.11],
        [x - 0.07, Y0 + 1.86, 0.11],
      ])
  }
  k.light([0, 9, 6], 0xb8c8e0, { h: 0.35, reach: 14, power: 6, halo: 0 })
  k.lamps.push([...k.to([0, 9.2, 1.2]), 150, 165, 190, 5.5, round(255 * 0.35)])
  k.box(M.white, -w - 0.35, y0 - 0.35, -0.3, w + 0.35, y0, 0.22, '', 3)
  k.box(M.white, -w - 0.35, y1, -0.3, w + 0.35, y1 + 0.35, 0.22, '', 3)
  for (const s of [-1, 1])
    k.box(M.white, s * w - (s < 0 ? 0.35 : 0), y0, -0.3, s * w + (s > 0 ? 0.35 : 0), y1, 0.22, 'du', 3)
  // Back: painted boards, the name, a frame of raked timbers
  k.quad(b, [w, y0, -0.28], [-w, y0, -0.28], [-w, y1, -0.28], [w, y1, -0.28], k.far ? 3 : 6, k.far ? 1 : 3)
  const wing = [-7.6, -2.6, 2.6, 7.6]
  for (const x of wing) {
    k.bar(t, [x, -0.6, -0.5], [x, 5.7, -0.5], 0.34, 0.34, 'd')
    k.bar(t, [x, -0.6, -4.6], [x, 5.6, -0.6], 0.3, 0.3)
    k.near(() => {
      k.bar(t, [x, 2.2, -0.6], [x, 2.2, -2.8], 0.2, 0.2)
      k.bar(t, [x, 0.2, -0.6], [x, 2.2, -2.7], 0.12, 0.12)
    })
  }
  k.near(() => {
    for (const y of [1.6, 3.4]) k.bar(t, [-7.6, y, -0.8], [7.6, y, -0.8], 0.2, 0.2)
    k.bar(t, [-7.6, 0.2, -0.8], [-2.6, 3.4, -0.8], 0.12, 0.12)
    k.bar(t, [7.6, 0.2, -0.8], [2.6, 3.4, -0.8], 0.12, 0.12)
  })
  k.at([0, 0, -0.3], [-1, 0, 0], [0, 1, 0], () => {
    const big = letters('GALILEAN', { wide: 1.15, gap: 0.3, fine: 1 })
    if (k.far)
      return k.poly(lamp(CORAL, 0.31, PLAIN, 0xd9cfae), [
        [-6.6, 9.3, 0.03],
        [6.6, 9.3, 0.03],
        [6.6, 11.4, 0.03],
        [-6.6, 11.4, 0.03],
      ])
    const high = 13.2 / big.w
    cutout(k, big, 0, 9.3, high, 0.16, 0.12, 0.22, IVORY)
    tubes(k, big, 0, 9.3, high, 0.22, neon(CORAL, 0.31), 0.045)
    const s = letters('DRIVE IN', { wide: 1.3, gap: 0.4, fine: 1 }),
      h2 = 1.25
    cutout(k, s, 0, 7.45, h2, 0.12, 0.08, 0.22, IVORY)
    tubes(k, s, 0, 7.45, h2, 0.18, neon(MINT, 0.32), 0.035)
    for (let i = 0; i < 5; i++)
      k.light([-5.6 + i * 2.8, 10.1, 1.4], CORAL, { h: 0.31, reach: 6, power: 5, halo: i % 2 ? 1.6 : 0 })
    for (const x of [-1.6, 1.6]) k.light([x, 8.0, 1.2], MINT, { h: 0.32, reach: 4.5, power: 3.4, halo: 1.1 })
    for (const [a, b] of [
      [2.25, 0.9],
      [1.75, 0.62],
      [1.25, 0.36],
    ])
      k.tube(
        neon(GOLD, 0.33),
        Array.from({ length: 14 }, (_, i) => {
          const f = 0.15 + (i / 13) * (PI - 0.3)
          return [cos(f) * a * 2.2, 11.9 + sin(f) * b, 0.06]
        }),
        0.035,
        4
      )
    board(k, 'tonight', 0, 6.45, 9.4, 0.85, 0.05, 0xe8e0cc, 0x1f1d1a, { h: 0.33 })
  })
}
function speakerpost(k) {
  k.rod(M.zinc, [0, -0.2, 0], [0, 1.15, 0], 0.035, k.far ? 3 : 6)
  if (k.far) return
  k.at([0, 0, 0], [1, 0, 0], [0, 1, 0], () =>
    k.lathe(
      M.concrete,
      [
        [0.18, -0.1],
        [0.18, 0.06],
        [0.001, 0.06],
      ],
      8,
      0.6
    )
  )
  for (const s of [-1, 1]) {
    k.box(M.steel, s * 0.04, 1.0, -0.04, s * 0.16, 1.2, 0.05, '')
    k.box(M.rib, s * 0.05, 1.02, 0.05, s * 0.15, 1.16, 0.055, 'blrud')
  }
  k.at([0, 1.15, 0], [1, 0, 0], [0, 1, 0], () =>
    k.lathe(
      lamp(0xffb060, 0.33),
      [
        [0.05, 0],
        [0.05, 0.05],
        [0.001, 0.08],
      ],
      6,
      1
    )
  )
}
// Town hall: brick and white columns, a clock in a small tower with a copper cap
function townhall(k) {
  const F = 1.1,
    w = 9,
    T = 6.6,
    D = 11,
    id = (n, h, f = F) => ({ floor: f, id: n, h }),
    win = { nx: 3, ny: 4, sash: 1, m: M.white },
    rows = (l, q = []) =>
      l.flatMap((s, i) => [
        window_(s, s + 1.3, F + 0.7, F + 2.7, id([4, 20, 12, 28][i % 4], 0.4 + i * 0.05), win),
        window_(s, s + 1.3, F + 3.5, F + 5.0, id([12, 4, 28, 20][i % 4], 0.52 + i * 0.04, F + 2.8), win),
        ...q,
      ])
  const roof = gable(k, { x0: -w, x1: w, z0: -D, z1: 0, y: T, rise: 0.42, over: 0.5, rake: 0.35 }),
    L = (s) => roof.line(-D + s),
    R = (s) => roof.line(-s)
  wall(k, [-w, 0], [w, 0], -0.6, T, {
    m: M.brick,
    over: 0.5,
    line: () => roof.yl,
    open: [
      ...rows([1.0, 3.4, 13.3, 15.7]),
      door(8.2, 9.8, F, F + 2.7, id(14, 0.35), { m: M.white }),
      window_(8.35, 9.65, F + 3.5, F + 5.0, id(12, 0.5, F + 2.8), win),
    ],
  })
  wall(k, [w, 0], [w, -D], -0.6, T, {
    m: M.brick,
    over: 0.3,
    line: R,
    top: R,
    peaks: [D / 2],
    open: rows([1.4, 4.6, 7.8]),
  })
  wall(k, [w, -D], [-w, -D], -0.6, T, {
    m: M.brick,
    over: 0.5,
    line: () => roof.yl,
    open: rows([1.5, 5, 11.5, 15]),
  })
  wall(k, [-w, -D], [-w, 0], -0.6, T, {
    m: M.brick,
    over: 0.3,
    line: L,
    top: L,
    peaks: [D / 2],
    open: rows([1.4, 4.6, 7.8]),
  })
  const P = 3.0,
    h = T - 0.35
  k.box(M.stone, -4.0, -0.6, 0, 4.0, F - 0.02, P, 'db', 2.4)
  for (let i = 0; i < 5; i++)
    k.box(M.slab, -3.4, -0.5, P, 3.4, F - 0.18 - i * 0.2, P + 0.35 * (i + 1), 'db', 2.4)
  k.at([0, 0, P + 0.2], [0, 0, -1], [0, 1, 0], () =>
    gable(k, {
      x0: 0,
      x1: P + 0.2 + 2.4,
      z0: -4.2,
      z1: 4.2,
      y: h + 0.7,
      rise: 0.42,
      over: 0.25,
      rake: 0.2,
      ends: 'l',
      gutter: false,
    })
  )
  k.box(M.white, -4.15, h, 0, 4.15, h + 0.7, P + 0.1, 'b', 2.4)
  k.poly(M.white, [
    [-4.15, h + 0.7, P + 0.08],
    [4.15, h + 0.7, P + 0.08],
    [0, h + 0.7 + 4.15 * 0.42, P + 0.08],
  ])
  for (const x of [-3.5, -1.3, 1.3, 3.5])
    k.at([x, F, P - 0.45], [1, 0, 0], [0, 1, 0], () =>
      k.lathe(
        M.white,
        [
          [0.36, 0],
          [0.36, 0.14],
          [0.27, 0.22],
          [0.28, 2.0],
          [0.23, h - F - 0.32],
          [0.23, h - F - 0.22],
          [0.36, h - F - 0.1],
          [0.36, h - F],
        ],
        12,
        0.7
      )
    )
  board(k, 'hall', 0, h + 0.34, 5.6, 0.52, P + 0.11, 0xe9e4d8, 0x2b2926, { far: 1, cut: 1 })
  k.near(() => {
    k.rod(M.black, [0, h - 0.9, 1.5], [0, h, 1.5], 0.015, 3)
    k.at([0, h - 1.25, 1.5], [1, 0, 0], [0, 1, 0], () =>
      k.lathe(
        lamp(LAMP, 0.34, PLAIN, 0xe9d9ae),
        [
          [0.001, -0.05],
          [0.16, 0.02],
          [0.2, 0.32],
          [0.001, 0.42],
        ],
        6,
        0.5
      )
    )
    k.light([0, h - 1.1, 1.5], LAMP, { h: 0.34, reach: 8, power: 8, halo: 1.0 })
    for (const s of [-1, 1])
      k.light([s * 3, 0.9, P + 2.2], 0xffe4b8, { h: 0.36, reach: 9, power: 6, halo: 0 })
  })
  // Tower: a square base through the roof, the clock, an open belfry, the cap
  const c = -2.6,
    q = 1.55,
    t0 = roof.yr - 1.2,
    t1 = roof.yr + 2.6
  k.at([0, 0, c], [1, 0, 0], [0, 1, 0], () => {
    k.box(M.wallTop, -q, t0, -q, q, t1, q, 'du', 2)
    k.box(M.white, -q - 0.18, t1, -q - 0.18, q + 0.18, t1 + 0.22, q + 0.18, '')
    for (const a of [0, PI / 2, PI, -PI / 2])
      k.turn(0, 0, 0, a, () => {
        k.near(() => {
          k.at([0, t1 - 1.25, q + 0.02], [1, 0, 0], [0, 0, 1], () =>
            k.lathe(
              (j) => (j < 2 ? M.iron : lamp(0xfff2d4, 0.3, PLAIN, 0xf0ecde)),
              [
                [0.95, 0],
                [0.93, 0.1],
                [0.8, 0.06],
                [0.001, 0.062],
              ],
              18,
              0.4
            )
          )
          k.bar(M.black, [0, t1 - 1.25, q + 0.1], [0, t1 - 0.62, q + 0.1], 0.06, 0.01)
          k.bar(M.black, [0, t1 - 1.25, q + 0.1], [-0.34, t1 - 1.05, q + 0.1], 0.07, 0.01)
          k.light([0, t1 - 1.25, q + 0.8], 0xfff2d4, { h: 0.3, reach: 2.6, power: 1.2, halo: 0.7 })
        })
        if (k.far)
          k.poly(
            lamp(0xfff2d4, 0.3, PLAIN, 0xd8d4c6),
            Array.from({ length: 6 }, (_, i) => [
              -sin((i / 6) * TAU) * 0.85,
              t1 - 1.25 + cos((i / 6) * TAU) * 0.85,
              q + 0.03,
            ])
          )
        k.keep(() => {
          for (const s of [-1, 1])
            k.box(
              M.white,
              s * (q - 0.35) - 0.13,
              t1 + 0.22,
              q - 0.48,
              s * (q - 0.35) + 0.13,
              t1 + 2.1,
              q - 0.22,
              'du'
            )
        })
      })
    k.box(M.white, -q + 0.02, t1 + 2.1, -q + 0.02, q - 0.02, t1 + 2.35, q - 0.02, '')
    const C = mat(PLAIN, 0x6f9484, { g: 0.3 }),
      sq = (s, y) => [
        [-s, y, s],
        [s, y, s],
        [s, y, -s],
        [-s, y, -s],
        [-s, y, s],
      ]
    k.loft(C, [sq(q + 0.05, t1 + 2.35), sq(q * 0.72, t1 + 3.0), sq(q * 0.28, t1 + 4.2), sq(0.05, t1 + 5.6)])
    k.near(() => {
      k.at([0, t1 + 1.0, 0], [1, 0, 0], [0, 1, 0], () =>
        k.lathe(
          mat(ENAMEL, 0x8a6a2c, { g: 0.8 }),
          [
            [0.55, -0.3],
            [0.5, -0.2],
            [0.32, 0.25],
            [0.22, 0.5],
            [0.001, 0.6],
          ],
          10,
          0.8
        )
      )
      k.rod(M.black, [0, t1 + 5.5, 0], [0, t1 + 6.8, 0], 0.025, 3)
      k.bar(M.black, [-0.45, t1 + 6.2, 0], [0.5, t1 + 6.2, 0], 0.03, 0.03)
      k.light([0, t1 + 0.7, 0], LAMP, { h: 0.36, reach: 3, power: 3, halo: 0.5 })
    })
  })
  path(k, 0, P + 1.9, 4)
  for (const [x, s] of [
    [-7.8, 1],
    [-6.4, 0.85],
    [-5, 0.95],
    [5, 0.95],
    [6.4, 0.85],
    [7.8, 1],
  ])
    clump(
      k,
      x,
      0.5 * s,
      0.8,
      0.7 * s,
      0.7 * s,
      k.far ? 0 : 11,
      round(x * 3) + 50,
      paint(M.leaf, 0x46552f),
      0.95
    )
}
// ---- The ball field ----
function backstop(k) {
  const m = M.zinc,
    p = [
      [-6.5, 4.5],
      [-4.2, 0],
      [4.2, 0],
      [6.5, 4.5],
    ],
    h = 4.2
  for (let i = 0; i < 3; i++) {
    const [a, b] = [p[i], p[i + 1]],
      n = i === 1 ? 3 : 2
    for (let j = 0; j <= n; j++) {
      const x = mix(a[0], b[0], j / n),
        z = mix(a[1], b[1], j / n)
      k.rod(m, [x, -0.3, z], [x, h, z], 0.045, k.far ? 3 : 5)
    }
    for (const y of [0.1, h * 0.5, h]) k.rod(m, [a[0], y, a[1]], [b[0], y, b[1]], 0.03, 3)
    k.near(() => {
      const l = hypot(b[0] - a[0], b[1] - a[1]),
        N = round(l / 0.55),
        M_ = round(h / 0.55),
        w = (u, y) => [mix(a[0], b[0], u), y, mix(a[1], b[1], u)]
      for (let j = -M_; j < N; j++)
        for (const s of [0, 1]) {
          const u0 = max(0, j) / N,
            v0 = ((max(0, j) - j) / M_) * h,
            e = min(N, j + M_),
            u1 = e / N,
            v1 = ((e - j) / M_) * h
          const A = s ? 1 - u0 : u0,
            B = s ? 1 - u1 : u1
          k.bar(m, w(A, v0), w(B, v1), 0.012, 0.012)
        }
    })
  }
  for (const s of [-1, 1])
    k.at([s * 4.6, 0, -1.0], [1, 0, 0], [0, 1, 0], () => {
      k.box(M.grey, -1.8, 0.42, -0.16, 1.8, 0.47, 0.16, '')
      for (const x of [-1.5, 0, 1.5]) k.box(M.grey, x - 0.05, -0.2, -0.13, x + 0.05, 0.42, 0.13, 'du')
    })
}
function bleachers(k) {
  if (k.far) {
    const p = [
      [-5, 0.35, 0.1],
      [5, 0.35, 0.1],
      [5, 1.95, -2.6],
      [-5, 1.95, -2.6],
    ]
    k.poly(M.grey, p)
    return k.poly(M.grey, [...p].reverse())
  }
  for (let i = 0; i < 5; i++) {
    k.box(M.grey, -5, 0.42 + i * 0.36, -i * 0.62 - 0.14, 5, 0.47 + i * 0.36, -i * 0.62 + 0.14, '', 2.5)
    k.box(M.grey, -5, 0.1 + i * 0.36, -i * 0.62 - 0.42, 5, 0.14 + i * 0.36, -i * 0.62 - 0.12, '', 2.5)
  }
  for (let i = 0; i < 6; i++) {
    const x = -4.8 + i * 1.92
    k.bar(M.zinc, [x, 0, 0.2], [x, 1.9, -2.6], 0.06, 0.06)
    k.bar(M.zinc, [x, -0.2, -2.6], [x, 2.7, -2.6], 0.06, 0.06)
    k.near(() => k.bar(M.zinc, [x, 0, -1.2], [x, 1.05, -1.2], 0.05, 0.05))
  }
  k.near(() => {
    for (const y of [2.2, 2.7]) k.rod(M.zinc, [-4.8, y, -2.65], [4.8, y, -2.65], 0.025, 4)
  })
}
function floodlight(k) {
  k.keep(() => k.rod(M.zinc, [0, -0.6, 0], [0, 16, 0], 0.22, k.far ? 3 : 8, 0.12))
  const g = lamp(0xf4f6ff, 0.29, PLAIN, 0xdfe2dc)
  k.at([0, 15.6, 0.2], [1, 0, 0], [0, 1, -0.32], () => {
    k.box(M.iron, -1.7, -0.9, -0.1, 1.7, 1.0, 0, k.far ? '' : '')
    if (k.far)
      return k.poly(g, [
        [-1.6, -0.8, 0.05],
        [1.6, -0.8, 0.05],
        [1.6, 0.9, 0.05],
        [-1.6, 0.9, 0.05],
      ])
    for (let r = 0; r < 2; r++)
      for (let i = 0; i < 5; i++)
        k.at([-1.28 + i * 0.64, -0.42 + r * 0.9, 0], [1, 0, 0], [0, 0, 1], () =>
          k.lathe(
            (j) => (j < 2 ? M.steel : g),
            [
              [0.12, 0],
              [0.27, 0.16],
              [0.27, 0.18],
              [0.001, 0.14],
            ],
            8,
            0.6
          )
        )
  })
  k.lamps.push([...k.to([0, 15.6, 0.6]), 238, 242, 255, 4.6, round(255 * 0.29)])
}
function scoreboard(k) {
  const c = 0x2f4a3c,
    m = mat(PLANK, c, { g: 0.1 })
  k.keep(() => {
    for (const x of [-2.6, 2.6]) k.bar(M.grey, [x, -0.5, -0.15], [x, 4.6, -0.15], 0.2, 0.2)
  })
  k.box(m, -3.4, 1.9, -0.06, 3.4, 4.5, 0.06, '', 2.4)
  k.at([0, 4.95, 0.0], [1, 0, 0], [0, 1, 0], () => {
    k.box(m, -1.9, -0.42, -0.06, 1.9, 0.36, 0.06, 'd')
    board(k, 'field', 0, -0.03, 3.6, 0.6, 0.065, c, 0xe8e0cc, { far: 1 })
  })
  board(k, 'home2', 0, 3.85, 6.4, 0.62, 0.065, c, 0xe8e0cc, { far: 1 })
  k.near(() => {
    for (let i = 0; i < 9; i++)
      for (let r = 0; r < 2; r++)
        k.box(M.black, -2.9 + i * 0.66, 2.15 + r * 0.62, 0.06, -2.4 + i * 0.66, 2.65 + r * 0.62, 0.075, 'b')
    for (const [i, r, n] of [
      [0, 0, 'num1'],
      [1, 1, 'num2'],
      [2, 0, 'num3'],
      [4, 1, 'num1'],
      [5, 0, 'num4'],
    ])
      if (SIGNS[n]) board(k, n, -2.65 + i * 0.66, 2.4 + r * 0.62, 0.42, 0.42, 0.08, 0x141414, 0xe8e0cc)
    k.box(M.white, -3.5, 4.5, -0.1, 3.5, 4.6, 0.1, '')
  })
}
// Bill board on the way in: the town greets, with itself in the picture
function billboard(k) {
  const w = 4.6,
    y0 = 2.2,
    y1 = 5.6
  k.keep(() => {
    for (const x of [-3.2, 0, 3.2]) k.bar(M.grey, [x, -0.5, -0.25], [x, y1 - 0.1, -0.25], 0.24, 0.24)
  })
  k.box(M.grey, -w, y0, -0.12, w, y1, -0.02, 'f', 2.6)
  const q = (c, p, z = 0.0) =>
      k.poly(
        mat(PLAIN, c, { g: 0.12, e: hex(c).map((v) => v * 0.5), h: 0.33 }),
        p.map(([x, y]) => [x, y, z])
      ),
    r = (c, a, b, A, B, z) =>
      q(
        c,
        [
          [a, b],
          [A, b],
          [A, B],
          [a, B],
        ],
        z
      )
  r(0x8fb0b4, -w, y0, w, y1, 0)
  if (!k.far) {
    r(0xd9d2b4, -w, y0, w, y0 + 1.5, 0.004)
    const c = [2.7, y0 + 1.45]
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * PI,
        b = ((i + 1) / 14) * PI
      q(
        i % 2 ? 0xd9a441 : 0xe6bb62,
        [c, [c[0] + cos(a) * 1.45, c[1] + sin(a) * 1.45], [c[0] + cos(b) * 1.45, c[1] + sin(b) * 1.45]],
        0.006
      )
    }
    q(
      0x5f7350,
      [
        [-w, y0 + 0.9],
        [w, y0 + 0.9],
        [w, y0 + 1.35],
        [2.5, y0 + 1.75],
        [0.6, y0 + 1.4],
        [-1.8, y0 + 1.7],
        [-w, y0 + 1.3],
      ],
      0.01
    )
    for (const [x, s, h] of [
      [1.5, 0.62, 0xa23a2c],
      [2.7, 0.72, 0x4d7384],
      [3.85, 0.6, 0xc2922f],
    ]) {
      r(0xe8e0cc, x - s * 0.8, y0 + 1.0, x + s * 0.8, y0 + 1.0 + s * 0.8, 0.014)
      q(
        h,
        [
          [x - s, y0 + 1.0 + s * 0.8],
          [x + s, y0 + 1.0 + s * 0.8],
          [x, y0 + 1.0 + s * 1.5],
        ],
        0.016
      )
      r(0x3a3c3a, x - 0.09, y0 + 1.0, x + 0.09, y0 + 1.0 + s * 0.5, 0.018)
    }
    r(0x6c6a66, -w, y0, w, y0 + 0.55, 0.012)
    for (let i = 0; i < 7; i++)
      r(0xd9d2b4, -w + 0.4 + i * 1.35, y0 + 0.24, -w + 1.1 + i * 1.35, y0 + 0.31, 0.016)
    k.box(M.white, -w - 0.12, y0 - 0.12, -0.14, w + 0.12, y0, 0.06, '')
    k.box(M.white, -w - 0.12, y1, -0.14, w + 0.12, y1 + 0.12, 0.06, '')
    for (const s of [-1, 1])
      k.box(M.white, s * w - (s < 0 ? 0.12 : 0), y0, -0.14, s * w + (s > 0 ? 0.12 : 0), y1, 0.06, 'du')
    for (const x of [-3, 0, 3]) {
      k.tube(
        M.black,
        [
          [x, y0 - 0.1, 0],
          [x, y0 - 0.35, 0.5],
          [x, y0 - 0.25, 0.95],
        ],
        0.02,
        4
      )
      k.box(M.iron, x - 0.3, y0 - 0.28, 0.9, x + 0.3, y0 - 0.14, 1.05, '')
      k.light([x, y0 + 0.0, 1.0], 0xffe4b8, { h: 0.33, reach: 5, power: 5, halo: 0.3 })
    }
  }
  board(k, 'welcome', -1.4, y1 - 0.42, 4.0, 0.42, 0.02, 0x8fb0b4, 0x23423f, { far: 1, cut: 1 })
  board(k, 'town', -1.0, y1 - 1.08, 6.6, 0.8, 0.02, 0x8fb0b4, 0x7c2f26, { far: 1, cut: 1 })
  board(k, 'jupiter', -1.4, y1 - 1.66, 4.6, 0.36, 0.02, 0x8fb0b4, 0x23423f, { far: 1, cut: 1 })
}
// ---- Stone parapet for the creek bridge: 2.4 m of wall, and the pier that ends it ----
const FIELD = paint(M.stone, 0xa09884),
  CAP = paint(M.stone, 0xb8b0a0)
function parapet(k) {
  k.box(M.rubble, -1.2, -1.2, -0.22, 1.2, 0.8, 0.22, 'du', 0.9)
  k.box(CAP, -1.2, 0.8, -0.3, 1.2, 0.94, 0.3, 'lr', 1.2)
  k.near(() => {
    for (const x of [-0.4, 0.4])
      for (const s of [-1, 1])
        k.box(M.black, x - 0.006, 0.8, s > 0 ? 0.292 : -0.302, x + 0.006, 0.944, s > 0 ? 0.302 : -0.292, '')
  })
}
function pier(k) {
  k.box(M.rubble, -0.38, -1.4, -0.38, 0.38, 1.15, 0.38, 'du', 0.9)
  k.box(CAP, -0.46, 1.15, -0.46, 0.46, 1.29, 0.46, '')
  k.at([0, 1.29, 0], [1, 0, 0], [0, 1, 0], () =>
    k.lathe(
      lamp(LAMP, 0.31, PLAIN, 0xe9e0c4),
      k.far
        ? [
            [0.08, 0],
            [0.21, 0.2],
            [0.001, 0.46],
          ]
        : [
            [0.08, 0],
            [0.09, 0.05],
            [0.17, 0.1],
            [0.215, 0.2],
            [0.205, 0.31],
            [0.13, 0.41],
            [0.001, 0.45],
          ],
      k.far ? 6 : 12,
      1.2
    )
  )
  k.light([0, 1.55, 0], LAMP, { h: 0.31, reach: 4, power: 2.4, halo: 1.0 })
}

// ---- Behind the houses ----
// Washing on two lines between iron tees
function laundry(k) {
  for (const x of [-2.6, 2.6]) {
    k.rod(M.iron, [x, -0.3, 0], [x, 1.95, 0], 0.035, k.far ? 3 : 6)
    k.bar(M.iron, [x, 1.93, -0.55], [x, 1.93, 0.55], 0.05, 0.05, '')
  }
  const sag = (x) => 1.92 - 0.16 * (1 - (x / 2.6) ** 2),
    C = [0xe6e0d0, 0x8fa7a2, 0xe6e0d0, 0xb06a4c, 0xd8c79a, 0xe6e0d0, 0x6f8796]
  k.near(() => {
    for (const z of [-0.45, 0, 0.45])
      k.tube(
        M.black,
        Array.from({ length: 7 }, (_, i) => {
          const x = mix(-2.6, 2.6, i / 6)
          return [x, sag(x), z]
        }),
        0.006,
        3
      )
  })
  const hang = (x, w, h, z, c, n = 6) => {
    const P = (a, b) => {
      const f = (sag(a) - b) / h
      return [
        a + 0.03 * f * sin(a * 9),
        b + 0.02 * f * cos(a * 6),
        z + 0.13 * f * sin(a * 6 + z * 7) + 0.03 * sin(a * 17) * f + 0.14 * f,
      ]
    }
    k.round(1, () => {
      for (let i = 0; i < n; i++)
        for (let j = 0; j < 2; j++) {
          const a = mix(x, x + w, i / n),
            b = mix(x, x + w, (i + 1) / n),
            y = (v) => (u) => sag(u) - h * (1 - v),
            q = [
              [a, j / 2],
              [b, j / 2],
              [b, (j + 1) / 2],
              [a, (j + 1) / 2],
            ].map(([u, v]) => P(u, sag(u) - h * (1 - v)))
          both(k, mat(PLAIN, c, { g: 0.05 }), q)
        }
    })
  }
  hang(-2.3, 1.7, 1.35, 0.45, C[0])
  hang(-0.35, 1.3, 0.75, 0.45, C[3])
  if (k.far) return hang(1.1, 1.2, 1.1, 0, C[1], 1)
  hang(1.15, 1.15, 1.05, 0.45, C[4])
  hang(-2.1, 0.8, 0.72, 0, C[1], 2)
  hang(1.2, 0.6, 0.9, 0, C[6], 2)
  for (const [x, c] of [
    [-0.9, 0xd8cfb8],
    [-0.1, 0xa23a2c],
  ]) {
    const y = sag(x) - 0.02,
      m = mat(PLAIN, c, { g: 0.05 }),
      z = (t) => 0.03 + 0.06 * t
    both(k, m, [
      [x - 0.25, y - 0.62, z(1)],
      [x + 0.25, y - 0.62, z(1)],
      [x + 0.22, y, 0],
      [x - 0.22, y, 0],
    ])
    for (const s of [-1, 1]) {
      const p = [
        [x + s * 0.22, y, 0],
        [x + s * 0.42, y - 0.3, z(0.6)],
        [x + s * 0.3, y - 0.38, z(0.7)],
        [x + s * 0.22, y - 0.2, z(0.3)],
      ]
      both(k, m, p)
    }
  }
  k.at([0.4, 0, 0.9], [1, 0, 0], [0, 1, 0], () =>
    k.lathe(
      mat(PLANK, 0xa8804c),
      [
        [0.22, 0],
        [0.3, 0.3],
        [0.27, 0.3],
        [0.2, 0.08],
        [0.001, 0.08],
      ],
      9,
      0.7
    )
  )
}
function swing(k) {
  const m = mat(PLAIN, 0x8f3a2c, { g: 0.35 }),
    c = mat(PLAIN, 0xc9b98a, { g: 0.35 }),
    H = 2.2
  for (const x of [-1.6, 1.6])
    for (const s of [-1, 1]) k.rod(s > 0 ? m : c, [x, 0, s * 0.85], [x, H, 0], 0.035, k.far ? 3 : 6)
  k.rod(m, [-1.75, H, 0], [1.75, H, 0], 0.04, k.far ? 3 : 6)
  for (const [x, a] of [
    [-0.75, 0.12],
    [0.55, -0.05],
  ]) {
    const z = sin(a) * 1.7,
      y = H - cos(a) * 1.7
    k.box(M.wood, x - 0.23, y, z - 0.09, x + 0.23, y + 0.03, z + 0.09)
    k.near(() => {
      for (const s of [-0.21, 0.21]) k.rod(M.zinc, [x + s, H, 0], [x + s, y, z], 0.008, 3)
    })
  }
}
function pool(k) {
  // paddling pool, half full
  const n = k.far ? 8 : 16,
    b = mat(PLAIN, 0x4d7f92, { g: 0.5 }),
    w = mat(PLAIN, 0xdcd5c4, { g: 0.5 })
  k.lathe(
    (j) => (j === 1 ? w : b),
    [
      [1.15, 0],
      [1.24, 0.07],
      [1.24, 0.17],
      [1.22, 0.24],
      [1.15, 0.27],
      [1.06, 0.24],
      [1.04, 0.13],
    ],
    n,
    1
  )
  k.at([0, 0.14, 0], [1, 0, 0], [0, 1, 0], () =>
    k.lathe(
      mat(ENAMEL, 0x4f8792, { g: 0.97 }),
      [
        [1.06, 0],
        [0.001, 0.001],
      ],
      n,
      1
    )
  )
  k.near(() => {
    k.at([0.35, 0.13, 0.3], [1, 0, 0], [0, 1, 0], () =>
      k.round(1.4, () =>
        k.loft(
          (j, i) => mat(ENAMEL, i % 2 ? 0xa23a2c : 0xe6dfca, { g: 0.6 }),
          Array.from({ length: 6 }, (_, j) =>
            Array.from({ length: 9 }, (_, i) => {
              const f = (j / 5) * PI - PI / 2,
                a = (i / 8) * TAU
              return [sin(a) * cos(f) * 0.17, 0.1 + sin(f) * 0.17, cos(a) * cos(f) * 0.17]
            })
          )
        )
      )
    )
  })
}
// Shell-backed garden chair of pressed steel
function chair(k) {
  const m = mat(ENAMEL, 0xffffff, { t: 3, g: 0.5 }),
    B = []
  for (let j = 0; j <= 4; j++) {
    const f = j / 4,
      y = 0.42 + f * 0.52,
      z = -0.2 - f * 0.2,
      w = 0.27 * sqrt(max(0.05, 1 - (f * 1.0) ** 4)) + 0.02
    B.push([-1, -0.5, 0, 0.5, 1].map((u) => [u * w, y + (1 - u * u) * 0.03, z + 0.05 * u * u]))
  }
  const S = [
    [0.26, 0.44, -0.18],
    [0.29, 0.4, 0.05],
    [0.27, 0.41, 0.26],
  ].map(([w, y, z]) => [-1, -0.5, 0, 0.5, 1].map((u) => [u * w, y + 0.03 * u * u, z]))
  k.round(1, () => {
    k.loft(m, B)
    k.loft(
      m,
      B.map((r) => [...r].reverse())
    )
    k.loft(m, [...S].reverse())
    k.loft(m, S)
  })
  if (k.far) return
  for (const s of [-1, 1])
    k.tube(
      M.white,
      [
        [s * 0.26, 0.42, -0.2],
        [s * 0.33, 0.62, -0.22],
        [s * 0.34, 0.64, 0.2],
        [s * 0.32, 0.4, 0.3],
        [s * 0.3, 0.02, 0.32],
        [s * 0.3, 0.02, -0.3],
      ],
      0.014,
      4
    )
}
function bike(k, up) {
  // left lying on the lawn, or upright for bikeup
  k.at(up ? [0, 0, 0] : [0, 0.1, 0], [1, 0, 0], up ? [0, 1, 0] : [0, 0.12, 1], () => {
    const m = mat(ENAMEL, 0xffffff, { t: 1, g: 0.7 }),
      ring = (x, r) => {
        k.tube(
          M.rubber,
          Array.from({ length: k.far ? 8 : 16 }, (_, i) => [
            x + sin((i / (k.far ? 8 : 16)) * TAU) * r,
            0.33 + cos((i / (k.far ? 8 : 16)) * TAU) * r,
            0,
          ]),
          0.022,
          k.far ? 3 : 5,
          true
        )
        k.near(() => {
          for (let i = 0; i < 8; i++) {
            const a = (i / 8) * PI
            k.bar(
              M.zinc,
              [x - cos(a) * r, 0.33 - sin(a) * r, 0],
              [x + cos(a) * r, 0.33 + sin(a) * r, 0],
              0.005,
              0.005
            )
          }
        })
      }
    ring(-0.52, 0.32)
    ring(0.52, 0.32)
    const t = (a, b, r = 0.018) => k.rod(m, [...a, 0], [...b, 0], r, k.far ? 3 : 5)
    t([-0.52, 0.33], [-0.05, 0.3])
    t([-0.05, 0.3], [-0.18, 0.8])
    t([-0.18, 0.76], [0.34, 0.78])
    t([-0.05, 0.3], [0.36, 0.7])
    t([-0.52, 0.33], [-0.18, 0.72], 0.012)
    t([0.52, 0.33], [0.33, 0.86], 0.016)
    if (k.far) return
    k.tube(
      M.chrome,
      [
        [0.38, 0.98, -0.26],
        [0.3, 0.96, -0.12],
        [0.32, 0.92, 0],
        [0.3, 0.96, 0.12],
        [0.38, 0.98, 0.26],
      ],
      0.012,
      4
    )
    k.box(M.black, -0.32, 0.84, -0.07, -0.08, 0.89, 0.07)
    k.at([-0.05, 0.3, 0.03], [1, 0, 0], [0, 0, 1], () =>
      k.lathe(
        M.chrome,
        [
          [0.1, 0],
          [0.1, 0.01],
          [0.001, 0.012],
        ],
        10,
        0.6
      )
    )
  })
}
function grill(k) {
  const m = mat(ENAMEL, 0x26282a, { g: 0.6 })
  k.at([0, 0.62, 0], [1, 0, 0], [0, 1, 0], () =>
    k.lathe(
      m,
      [
        [0.001, 0],
        [0.17, 0.03],
        [0.27, 0.14],
        [0.29, 0.24],
        [0.27, 0.36],
        [0.15, 0.46],
        [0.001, 0.48],
      ],
      k.far ? 6 : 12,
      1
    )
  )
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU
    k.rod(M.zinc, [sin(a) * 0.32, 0, cos(a) * 0.32], [sin(a) * 0.14, 0.68, cos(a) * 0.14], 0.014, 3)
  }
  k.near(() => {
    k.box(M.wood, -0.07, 1.12, -0.02, 0.07, 1.15, 0.02)
    k.box(M.zinc, -0.75, 0.8, -0.2, -0.32, 0.83, 0.2)
  })
}
function doghouse(k) {
  const a = 0.48,
    T = 0.62
  k.at([0, 0, 0.55], [0, 0, -1], [0, 1, 0], () =>
    gable(k, {
      x0: 0,
      x1: 1.1,
      z0: -a,
      z1: a,
      y: T,
      rise: 0.8,
      over: 0.1,
      rake: 0.1,
      gutter: false,
      th: 0.05,
    })
  )
  const top = (s) => T + (a - abs(s - a)) * 0.8
  wall(k, [-a, 0.55], [a, 0.55], -0.1, T, { top, peaks: [a] })
  wall(k, [a, -0.55], [-a, -0.55], -0.1, T, { top, peaks: [a] })
  for (const s of [-1, 1])
    k.box(M.wall, s * a - (s > 0 ? 0.02 : 0), -0.1, -0.55, s * a + (s < 0 ? 0.02 : 0), T, 0.55, 'dufb')
  const p = [
    [-0.17, 0.02],
    [0.17, 0.02],
    [0.17, 0.4],
    [0.12, 0.5],
    [0, 0.55],
    [-0.12, 0.5],
    [-0.17, 0.4],
  ]
  k.poly(
    M.black,
    p.map(([x, y]) => [x, y, 0.555])
  )
  k.near(() =>
    k.at([0.75, 0, 0.7], [1, 0, 0], [0, 1, 0], () =>
      k.lathe(
        M.steel,
        [
          [0.13, 0],
          [0.11, 0.06],
          [0.09, 0.06],
          [0.08, 0.02],
          [0.001, 0.02],
        ],
        9,
        0.7
      )
    )
  )
}
function birdbath(k) {
  k.lathe(
    M.concrete,
    [
      [0.22, -0.1],
      [0.22, 0.05],
      [0.12, 0.12],
      [0.09, 0.5],
      [0.12, 0.66],
      [0.36, 0.74],
      [0.38, 0.8],
      [0.33, 0.8],
      [0.12, 0.75],
      [0.001, 0.75],
    ],
    k.far ? 6 : 12,
    0.7
  )
  k.near(() =>
    k.at([0, 0.785, 0], [1, 0, 0], [0, 1, 0], () =>
      k.lathe(
        mat(ENAMEL, 0x4f7a86, { g: 0.97 }),
        [
          [0.32, 0],
          [0.001, 0.001],
        ],
        12,
        1
      )
    )
  )
}
// Lawn sprinkler with the last of its water in the air
function sprinkler(k) {
  k.box(M.chrome, -0.18, 0, -0.03, 0.18, 0.04, 0.03, 'd')
  k.box(M.chrome, -0.03, 0, -0.18, 0.03, 0.04, 0.18, 'd')
  k.rod(M.chrome, [0, 0, 0], [0, 0.16, 0], 0.02, k.far ? 3 : 6)
  k.near(() => {
    k.bar(RED_, [-0.16, 0.16, 0], [0.16, 0.17, 0], 0.025, 0.025)
    k.tube(
      paint(M.rubber, 0x3f5a45),
      Array.from({ length: 12 }, (_, i) => [0.05 + i * 0.32, 0.02, 0.2 * sin(i * 1.1)]),
      0.014,
      4
    )
  })
}
// A bed of flowers under stones, 1.6 m
function flowers(k) {
  k.near(() => {
    const r = dice(77)
    for (let i = 0; i < 9; i++)
      k.at([-0.8 + i * 0.2, 0, 0.28 + 0.03 * sin(i * 2)], [cos(i), 0, sin(i)], [0, 1, 0], () =>
        k.box(
          paint(FIELD, [0xa29a8c, 0x8f8878, 0xb4ada0][i % 3]),
          -0.1,
          -0.05,
          -0.07,
          0.1,
          0.09 + r() * 0.04,
          0.07,
          'd'
        )
      )
    for (let i = 0; i < 20; i++) {
      const x = (r() - 0.5) * 1.5,
        z = (r() - 0.5) * 0.42,
        h = 0.22 + r() * 0.2,
        c = [0xa8382a, 0xd9a441, 0xe0d8c4, 0x8a5a78][i % 4]
      k.at([x, h, z], [cos(i * 2), 0, sin(i * 2)], [0.2 * sin(i), 1, 0.2 * cos(i)], () => {
        k.lathe(
          mat(PLAIN, c, { g: 0.1 }),
          [
            [0.001, -0.02],
            [0.045, 0.02],
            [0.05, 0.06],
            [0.02, 0.045],
            [0.001, 0.03],
          ],
          5,
          2
        )
      })
      k.rod(paint(M.accent, 0x4a5a30, { t: 0 }), [x, 0, z], [x, h, z], 0.006, 3)
    }
  })
  clump(k, 0, 0.14, 0, 0.8, 0.2, k.far ? 3 : 12, 55, paint(M.leaf, 0x556b38), 0.42, null, 3, false)
}
function woodpile(k) {
  const r = dice(5)
  k.near(() => {
    for (let j = 0; j < 4; j++)
      for (let i = 0; i < 8 - (j > 2); i++) {
        const x = -0.75 + i * 0.21 + (j & 1) * 0.1,
          y = 0.1 + j * 0.18,
          R = 0.085 + r() * 0.02
        k.at([x, y, -0.25], [1, 0, 0], [0, 0, 1], () =>
          k.lathe(
            (c) => (c ? mat(PLAIN, 0xb8935f) : M.bark),
            [
              [R, 0],
              [R, 0.5],
              [0.001, 0.505],
            ],
            6,
            0.5
          )
        )
      }
  })
  if (k.far) k.box(M.bark, -0.85, 0, -0.25, 0.85, 0.75, 0.25, 'd')
}
// ---- The same house the other way round: a finished model in mirror writing, but with its signs still readable ----
export function mirrored(model) {
  const one = (d) => {
    const o = {
        ...d,
        p: d.p.slice(),
        n: d.n.slice(),
        u: d.u.slice(),
        i: d.i.slice(),
        box: [-d.box[3], d.box[1], d.box[2], -d.box[0], d.box[4], d.box[5]],
        lamps: d.lamps.map(([x, ...r]) => [-x, ...r]),
      },
      v = d.p.length / 3
    for (let i = 0; i < v; i++) {
      o.p[i * 3] *= -1
      o.n[i * 4] *= -1
      if (d.k[i * 4] !== LEAF && d.k[i * 4] !== SIGN) o.u[i * 2] *= -1
    }
    for (let t = 0; t < o.i.length; t += 3) {
      const a = o.i[t + 1]
      o.i[t + 1] = o.i[t + 2]
      o.i[t + 2] = a
    }
    // A sign is a face of four corners in a row: left and right change places
    for (let t = 0; t + 5 < d.i.length; t += 3) {
      const a = d.i[t]
      if (d.k[a * 4] === SIGN && d.i[t + 1] === a + 1 && d.i[t + 5] === a + 3 && d.i[t + 3] === a) {
        for (const [p, q] of [
          [a, a + 1],
          [a + 3, a + 2],
        ]) {
          o.u[p * 2] = d.u[q * 2]
          o.u[q * 2] = d.u[p * 2]
        }
      }
    }
    return o
  }
  const near = one(model.near),
    mid = model.mid === model.near ? near : one(model.mid),
    far = one(model.far)
  return {
    near,
    mid,
    far,
    size: model.size,
    box: near.box,
    lamps: near.lamps,
    path: model.path.map(([x, ...r]) => [-x, ...r]),
  }
}
// ---- Letters that stand by themselves, on a hillside for instance. high: metres of a capital, deep: thickness, wide: like letters()
// Answer in the form of a model of the kit: {near,far,size,box,lamps,path}, front to -z, base line at y=0, middle at x=0.
export function solidLetters(
  text,
  {
    high = 9,
    deep = 0.8,
    wide = 1.1,
    gap = 0.34,
    weight = 0.26,
    color = 0xe6e0d0,
    props = true,
    lean = [],
  } = {}
) {
  const make = (far) => {
    const k = new Kit(),
      m = mat(PLANK, color, { g: 0.1 }),
      g = [...text].map((c) => (c === ' ' ? null : letters(c, { wide, fine: !far }))),
      w = g.map((l) => (l ? l.w : 0.55))
    let x = -w.reduce((a, b) => a + b + gap, -gap) / 2
    g.forEach((l, i) => {
      if (l) {
        const [a, dy] = lean[i] ?? [0.05 * sin(i * 12.9), 0.035 * high * sin(i * 7.3)],
          W = w[i] * high
        k.at([(x + w[i] / 2) * high, dy, 0], [cos(a), sin(a), 0], [-sin(a), cos(a), 0], () => {
          cutout(k, l, 0, 0, high, deep / 2, deep, weight, m)
          k.at([0, 0, 0], [-1, 0, 0], [0, 1, 0], () =>
            cutout(
              k,
              { w: l.w, lines: l.lines.map((e) => e.map(([a, b]) => [l.w - a, b])) },
              0,
              0,
              high,
              deep / 2,
              0,
              weight,
              m
            )
          )
          if (props && !far)
            for (const s of [-0.28, 0.28]) {
              k.bar(
                M.grey,
                [s * W, -high * 0.35, -deep * 0.7],
                [s * W, high * 0.8, -deep * 0.7],
                high * 0.025
              )
              k.bar(
                M.grey,
                [s * W, -high * 0.3, -deep * 0.7 - high * 0.45],
                [s * W, high * 0.62, -deep * 0.7],
                high * 0.02
              )
            }
        })
      }
      x += w[i] + gap
    })
    k.far = far
    return pack(k)
  }
  const near = make(false),
    far = make(true),
    s = near.box
  delete near.shade
  delete far.shade
  return { near, mid: near, far, size: [s[3] - s[0], s[4], s[5] - s[2]], box: s, lamps: [], path: [] }
}

// ---- Race day: what people have left standing while they went for an ice cream ----
// Folding chair: aluminium tube, two webs of woven plastic. A colours the web
function foldchair(k) {
  const t = M.steel,
    r = 0.013,
    n = k.far ? 3 : 5,
    web = mat(PLAIN, 0xffffff, { t: 1, g: 0.25 }),
    pale = mat(PLAIN, 0xe4dcc8, { g: 0.25 })
  for (const s of [-0.27, 0.27]) {
    k.rod(t, [s, 0, 0.28], [s, 0.86, -0.3], r, n)
    k.rod(t, [s, 0, -0.26], [s, 0.44, 0.2], r, n)
    k.rod(t, [s, 0.62, -0.14], [s, 0.62, 0.24], r * 1.5, n)
    k.near(() => k.rod(t, [s, 0.62, 0.24], [s, 0.4, 0.16], r, 4))
  }
  k.rod(t, [-0.27, 0.86, -0.3], [0.27, 0.86, -0.3], r, n)
  k.rod(t, [-0.27, 0.44, 0.2], [0.27, 0.44, 0.2], r, n)
  k.near(() => {
    k.rod(t, [-0.27, 0.02, 0.27], [0.27, 0.02, 0.27], r, 4)
    k.rod(t, [-0.27, 0.02, -0.25], [0.27, 0.02, -0.25], r, 4)
  })
  const strip = (a, b, m, w, x) =>
    both(k, m, [
      [x - w, ...a],
      [x + w, ...a],
      [x + w, ...b],
      [x - w, ...b],
    ])
  if (k.far) {
    strip([0.43, 0.19], [0.4, -0.02], web, 0.25, 0)
    strip([0.45, -0.02], [0.84, -0.285], web, 0.25, 0)
    return
  }
  for (let i = 0; i < 5; i++) {
    const x = -0.2 + i * 0.1,
      m = i & 1 ? pale : web
    strip([0.445, 0.205], [0.41, 0.02], m, 0.042, x)
    strip([0.41, 0.02], [0.43, -0.06], m, 0.042, x)
    strip([0.43, -0.06], [0.86, -0.292], m, 0.042, x)
  }
  for (let i = 0; i < 4; i++) {
    const f = i / 3,
      y = mix(0.5, 0.8, f),
      z = mix(-0.098, -0.26, f)
    both(k, i & 1 ? pale : web, [
      [-0.26, y - 0.035, z + 0.022],
      [0.26, y - 0.035, z + 0.022],
      [0.26, y + 0.035, z - 0.016],
      [-0.26, y + 0.035, z - 0.016],
    ])
  }
}
// Steel cool box with a bottle opener and two bottles on the lid. A: the enamel
function coolbox(k) {
  const a = mat(ENAMEL, 0xffffff, { t: 1, g: 0.7 }),
    w = mat(ENAMEL, 0xe8e2d2, { g: 0.7 })
  k.box(a, -0.3, 0.03, -0.19, 0.3, 0.34, 0.19, 'd')
  k.box(w, -0.31, 0.34, -0.2, 0.31, 0.42, 0.2, 'd')
  if (k.far) return
  k.box(M.chrome, -0.305, 0.325, -0.195, 0.305, 0.345, 0.195, 'ud')
  k.box(M.chrome, -0.05, 0.3, 0.19, 0.05, 0.4, 0.215, 'b')
  for (const s of [-1, 1])
    k.tube(
      M.chrome,
      [
        [s * 0.305, 0.26, -0.1],
        [s * 0.345, 0.22, -0.09],
        [s * 0.345, 0.22, 0.09],
        [s * 0.305, 0.26, 0.1],
      ],
      0.009,
      4
    )
  board(k, 'ice', 0, 0.18, 0.34, 0.16, 0.192, 0xe8e2d2, 0x2f5a6a)
  for (const [x, z] of [
    [-0.17, 0.04],
    [-0.08, -0.05],
  ])
    k.at([x, 0.42, z], [1, 0, 0], [0, 1, 0], () =>
      k.lathe(
        mat(ENAMEL, 0x4c6a48, { g: 0.9 }),
        [
          [0.03, 0],
          [0.03, 0.11],
          [0.012, 0.17],
          [0.012, 0.21],
          [0.001, 0.215],
        ],
        7,
        0.8
      )
    )
}
// Blanket with a check of its own, basket, plates, a bottle, a cushion. 2.2 by 1.7 m
function blanket(k) {
  const C = [0xa8402c, 0xd8cbb0, 0xc07a62],
    n = k.far ? 1 : 11,
    m = k.far ? 1 : 9,
    X = (i) => -1.1 + i * 0.2,
    Z = (j) => -0.85 + j * 0.189,
    y = (i, j) => 0.02 + 0.016 * sin(i * 2.1 + j * 1.3) * sin(j * 1.7 + 0.6)
  if (k.far)
    k.poly(mat(PLAIN, 0xb8604a, { g: 0.05 }), [
      [-1.1, 0.03, 0.85],
      [1.1, 0.03, 0.85],
      [1.1, 0.03, -0.85],
      [-1.1, 0.03, -0.85],
    ])
  else
    for (let j = 0; j < m; j++)
      for (let i = 0; i < n; i++)
        k.poly(mat(PLAIN, C[i & 1 && j & 1 ? 0 : i & 1 || j & 1 ? 2 : 1], { g: 0.05 }), [
          [X(i), y(i, j + 1), Z(j + 1)],
          [X(i + 1), y(i + 1, j + 1), Z(j + 1)],
          [X(i + 1), y(i + 1, j), Z(j)],
          [X(i), y(i, j), Z(j)],
        ])
  k.box(mat(PLANK, 0x9a7040), -0.72, 0.03, -0.6, -0.18, 0.3, -0.24, 'd')
  if (k.far) return
  const w = mat(PLANK, 0xa87c48)
  k.box(w, -0.75, 0.3, -0.63, -0.15, 0.34, -0.21, '')
  k.tube(
    w,
    Array.from({ length: 7 }, (_, i) => {
      const a = (i / 6) * PI
      return [-0.45 - cos(a) * 0.26, 0.34 + sin(a) * 0.2, -0.42]
    }),
    0.014,
    4
  )
  for (const [x, z] of [
    [0.3, 0.1],
    [0.74, -0.28],
    [-0.4, 0.36],
  ]) {
    k.at([x, 0.035, z], [1, 0, 0], [0, 1, 0], () =>
      k.lathe(
        mat(ENAMEL, 0xe6e0d0, { g: 0.8 }),
        [
          [0.13, 0.012],
          [0.1, 0.004],
          [0.001, 0.004],
        ],
        10,
        0.9
      )
    )
    k.box(mat(PLAIN, 0xc89a58, { g: 0.1 }), x - 0.05, 0.045, z - 0.04, x + 0.05, 0.08, z + 0.05, 'd')
  }
  k.at([0.12, 0.03, -0.36], [1, 0, 0], [0, 1, 0], () =>
    k.lathe(
      mat(GLASS, 0xb0b8a8, { g: 0.95 }),
      [
        [0.09, 0],
        [0.1, 0.12],
        [0.07, 0.2],
        [0.08, 0.26],
      ],
      9,
      0.9
    )
  )
  k.at([0.86, 0.04, 0.42], [cos(0.5), 0, sin(0.5)], [0, 1, 0], () =>
    k.box(mat(PLAIN, 0x3f6d6a, { g: 0.05 }), -0.24, 0, -0.18, 0.24, 0.13, 0.18, 'd')
  )
}
// The bicycle of the garden on its stand, wheels up: for walls, trees and lamps. leans 9 degrees to the left
function bikeup(k) {
  k.at([0, 0.0, 0], [1, 0, 0], [0, 1, -0.16], () =>
    k.at([0, 0, 0.1], [1, 0, 0], [0, 1, -0.12], () => bike(k, true))
  )
  if (!k.far) k.rod(M.zinc, [-0.1, 0.28, 0.03], [-0.22, 0, 0.2], 0.01, 4)
}
// Refractor on a wooden tripod, pointed up at the planet
function telescope(k) {
  const h = 1.32,
    w = M.wood
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + 0.3
    k.rod(
      w,
      [sin(a) * 0.42, 0, cos(a) * 0.42],
      [sin(a) * 0.05, h - 0.04, cos(a) * 0.05],
      0.02,
      k.far ? 3 : 5,
      0.016
    )
  }
  k.at([0, h + 0.08, 0], [1, 0, 0], [0, 0.72, -0.69], () => {
    k.at([0, -0.42, 0], [1, 0, 0], [0, 1, 0], () => {
      k.lathe(
        (j) =>
          j === 0 || j > 5
            ? M.black
            : j === 1 || j === 5
              ? mat(ENAMEL, 0x9a7434, { g: 0.9 })
              : mat(ENAMEL, 0xe2dccb, { g: 0.8 }),
        k.far
          ? [
              [0.02, -0.1],
              [0.055, 0],
              [0.055, 0.1],
              [0.055, 0.5],
              [0.055, 0.88],
              [0.07, 0.9],
              [0.07, 1.04],
            ]
          : [
              [0.018, -0.14],
              [0.028, -0.02],
              [0.055, 0],
              [0.055, 0.12],
              [0.056, 0.13],
              [0.056, 0.86],
              [0.07, 0.87],
              [0.07, 1.06],
              [0.06, 1.06],
              [0.055, 0.95],
              [0.001, 0.94],
            ],
        k.far ? 5 : 12,
        0.6
      )
    })
    k.near(() => k.rod(M.black, [0.075, -0.25, 0], [0.075, 0.02, 0], 0.012, 5))
  })
  k.near(() => {
    k.box(mat(ENAMEL, 0x9a7434, { g: 0.9 }), -0.06, h - 0.06, -0.05, 0.06, h + 0.04, 0.05, '')
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU + 0.3,
        b = a + TAU / 3
      k.rod(M.steel, [sin(a) * 0.23, 0.6, cos(a) * 0.23], [sin(b) * 0.23, 0.6, cos(b) * 0.23], 0.006, 3)
    }
    k.box(M.wood, -0.34, 0, 0.5, 0.1, 0.22, 0.76, 'd')
  })
}
// Seven balloons on strings. The knot is the origin: tie it to a chair or a meter at hand height and lean the whole model round it
function balloons(k) {
  const C = [0xa8382a, 0xe0d4b8, 0x3f7d76, 0xc79a35, 0xa8382a, 0x46607a, 0xe0d4b8],
    P = [
      [0, 2.15, 0],
      [0.34, 1.92, 0.1],
      [-0.32, 1.98, 0.12],
      [0.1, 1.72, 0.34],
      [-0.12, 1.82, -0.32],
      [0.36, 2.3, -0.2],
      [-0.3, 2.42, -0.1],
    ]
  P.forEach((p, i) => {
    const m = mat(ENAMEL, C[i], { g: 0.72 }),
      n = k.far ? 6 : 9,
      N = k.far ? 3 : 7
    k.at(p, [cos(i), 0, sin(i)], [p[0] * 0.35, 1, p[2] * 0.35], () => {
      k.round(1.6, () =>
        k.loft(
          m,
          Array.from({ length: N + 1 }, (_, j) => {
            const f = (j / N) * PI,
              r = 0.165 * sin(f) * (1 + 0.1 * cos(f) * -1),
              y = -cos(f) * 0.205 - (f < 0.9 ? (0.9 - f) * 0.045 : 0)
            return Array.from({ length: n + 1 }, (_, q) => {
              const a = (q / n) * TAU
              return [sin(a) * max(r, 0.002), y, cos(a) * max(r, 0.002)]
            })
          })
        )
      )
      k.near(() =>
        k.lathe(
          m,
          [
            [0.022, -0.275],
            [0.004, -0.243],
          ],
          5,
          1
        )
      )
    })
    k.near(() =>
      k.tube(
        M.white,
        [
          [0, 0, 0],
          [p[0] * 0.25, p[1] * 0.45, p[2] * 0.25],
          [p[0] * 0.93, p[1] - 0.26, p[2] * 0.93],
        ],
        0.004,
        3
      )
    )
  })
}
// Kite 14 m up, tail with bows. The end of the string is the origin; the string runs back and up (+z, +y)
function kite(k) {
  const E = [0, 14, 5.2],
    s = 0.011
  k.tube(
    M.white,
    Array.from({ length: k.far ? 4 : 11 }, (_, i) => {
      const f = i / (k.far ? 3 : 10)
      return [0, E[1] * f ** 1.12, E[2] * f]
    }),
    k.far ? 0.018 : s,
    3
  )
  k.at(E, [1, 0, 0], [0, 0.8, 0.6], () => {
    const p = [
        [0, -0.95, 0],
        [0.58, 0.28, 0],
        [0, 0.8, 0],
        [-0.58, 0.28, 0],
      ],
      o = [0, 0.28, 0.12],
      c = [0xa8382a, 0xe0d0a8, 0xa8382a, 0xe0d0a8]
    for (let i = 0; i < 4; i++) both(k, mat(PLAIN, c[i], { g: 0.1 }), [o, p[i], p[(i + 1) % 4]])
    const t = (i) => [0.22 * sin(i * 0.75) * min(1, i * 0.4), -0.95 - i * 0.27, -0.05 * i]
    k.tube(
      M.white,
      Array.from({ length: k.far ? 4 : 10 }, (_, i) => t(i * (k.far ? 3 : 1))),
      0.008,
      3
    )
    k.near(() => {
      for (let i = 1; i < 9; i++) {
        const [x, y, z] = t(i),
          m = mat(PLAIN, [0xc79a35, 0x3f7d76, 0xe0d0a8][i % 3], { g: 0.1 })
        for (const q of [-1, 1])
          both(k, m, [
            [x, y, z],
            [x + q * 0.13, y - 0.05, z],
            [x + q * 0.13, y + 0.05, z],
          ])
      }
    })
  })
}
// "Rain tonight 7:40": a board on the pavement, and a plate that hangs under a lamp. Both read from both sides
const RAINBG = 0xe4dcc6,
  RAININK = 0x24454c
function rainface(k, w, h, lit = 0) {
  // middle at 0,0: a cloud with drops, two lines
  const m = mat(PLAIN, RAININK, { g: 0.35 }),
    q = (m, p, z = 0.012) =>
      k.poly(
        m,
        p.map(([x, y]) => [x, y, z])
      ),
    s = h / 1.5,
    o = lit ? { h: lit } : {},
    disc = (x, y, r) =>
      q(
        m,
        Array.from({ length: 12 }, (_, i) => [x + cos((i / 12) * TAU) * r, y + sin((i / 12) * TAU) * r])
      )
  board(k, 'rain', 0, -0.1 * h, w * 0.86, h * 0.24, 0.012, RAINBG, 0x8c2f22, { ...o, far: 1 })
  board(k, 'at740', 0, -0.345 * h, w * 0.86, h * 0.26, 0.012, RAINBG, RAININK, { ...o, far: 1 })
  if (k.far) return
  for (const [x, y, r] of [
    [-0.24, 0.42, 0.13],
    [-0.03, 0.5, 0.19],
    [0.2, 0.43, 0.14],
  ])
    disc(x * s, y * s, r * s)
  q(m, [
    [-0.24 * s, 0.29 * s],
    [0.2 * s, 0.29 * s],
    [0.2 * s, 0.43 * s],
    [-0.24 * s, 0.43 * s],
  ])
  for (let i = 0; i < 4; i++)
    q(mat(PLAIN, 0x4f7f8c, { g: 0.35 }), [
      [(-0.24 + i * 0.14) * s, 0.1 * s],
      [(-0.21 + i * 0.14) * s, 0.1 * s],
      [(-0.17 + i * 0.14) * s, 0.23 * s],
      [(-0.2 + i * 0.14) * s, 0.23 * s],
    ])
}
function rainsign(k) {
  const w = 0.4,
    h = 1.22,
    t = mat(PLANK, 0x8c6a44)
  for (const s of [1, -1])
    k.turn(0, 0, 0, s > 0 ? 0 : PI, () =>
      k.at([0, 0.08, 0.3], [1, 0, 0], [0, 1, -0.22], () => {
        k.box(mat(PLANK, RAINBG, { g: 0.25 }), -w, 0.06, -0.012, w, h, 0.0, '')
        k.at([0, (h + 0.06) / 2, 0], [1, 0, 0], [0, 1, 0], () => rainface(k, w * 2, h - 0.1))
        k.near(() => {
          for (const x of [-w, w - 0.05]) k.box(t, x, -0.1, -0.02, x + 0.05, h + 0.02, 0.024, 'd')
          for (const y of [0.05, h - 0.03]) k.box(t, -w, y, -0.02, w, y + 0.05, 0.024, '')
        })
      })
    )
  k.near(() => k.rod(M.zinc, [0.36, 0.35, -0.23], [0.36, 0.35, 0.23], 0.006, 3))
}
function rainplate(k) {
  // hooks at y=0, plate below it
  const w = 0.62,
    h = 1.1
  k.near(() => {
    for (const x of [-0.45, 0.45]) k.rod(M.iron, [x, -0.16, 0], [x, 0, 0], 0.008, 4)
    k.box(M.iron, -w - 0.03, -0.19, -0.02, w + 0.03, -0.15, 0.02, '')
    k.box(M.iron, -w - 0.03, -h - 0.23, -0.02, w + 0.03, -h - 0.19, 0.02, '')
  })
  k.box(mat(ENAMEL, RAINBG, { g: 0.6 }), -w, -h - 0.19, -0.008, w, -0.19, 0.008, '')
  for (const s of [0, PI]) k.turn(0, -h / 2 - 0.19, 0, s, () => rainface(k, w * 2, h))
}

// ---- The kit ----
const MODELS = {
  ranch,
  colonial,
  cape,
  split,
  bungalow,
  brick: brickhouse,
  modern,
  saloon,
  saloonLit: (k) => saloon(k, true),
  wagon,
  coupe,
  convertible,
  pickup,
  milkfloat,
  schoolbus,
  maple,
  elm,
  fir,
  hedge,
  picket,
  streetlamp,
  diner,
  barber,
  drugstore,
  hardware,
  shoes,
  bowling,
  station,
  cinema,
  haybale,
  haystack,
  tyrewall,
  sawhorse,
  roadclosed: (k) => sawhorse(k, true),
  bunting,
  banner,
  flagpole,
  hydrant,
  postbox,
  mailbox,
  bench,
  phonebox,
  meter,
  bin,
  pole,
  wires,
  stopsign,
  speedsign,
  schoolsign,
  streetsign,
  watertower,
  school,
  driveinscreen,
  speakerpost,
  townhall,
  backstop,
  bleachers,
  floodlight,
  scoreboard,
  billboard,
  parapet,
  pier,
  laundry,
  swing,
  pool,
  chair,
  bike,
  grill,
  doghouse,
  birdbath,
  sprinkler,
  flowers,
  woodpile,
  foldchair,
  coolbox,
  blanket,
  bikeup,
  telescope,
  balloons,
  kite,
  rainsign,
  rainplate,
}
const kept = {}
// {name:{near,mid,far,size:[w,h,d],box,lamps,path}}. Pure numbers, built once. only: a list of names, for a course that needs no more.
// `suburbSlices` is the same in bites of a few milliseconds: step it like suburbTextures(), its last value is the kit
export function* suburbSlices(only) {
  const kit = {}
  for (const name of only ?? Object.keys(MODELS)) {
    if (!kept[name]) {
      const draw = (l, q) => {
          const k = new Kit(l, q)
          MODELS[name](k)
          return k
        },
        a = draw(0),
        big = a.faces.length > 500
      if (big) yield
      const near = pack(a),
        s = near.box,
        at = changeAt(hypot(s[3] - s[0], s[4] - s[1], s[5] - s[2]) * 0.75)
      if (big) yield
      const b = draw(1, at[0] / 45)
      if (big) yield
      const mid = pack(b, near)
      if (big) yield
      const far = pack(draw(2, at[1] / 140), near)
      for (const d of [near, mid, far]) delete d.shade
      kept[name] = {
        near,
        mid: mid.i.length > 0.85 * near.i.length ? near : mid,
        far,
        size: [s[3] - s[0], s[4], s[5] - s[2]],
        box: s,
        lamps: near.lamps,
        path: a.paths,
      }
      yield
    }
    kit[name] = kept[name]
  }
  return kit
}
// Everything that takes time, before anybody needs it. After suburbWarm() the textures and models are made while the browser is idle,
// a few milliseconds at a time; whoever calls suburb(names) or suburbTextures() earlier only has to wait for the rest
export function* suburbAhead(only) {
  yield* suburbTextures()
  return yield* suburbSlices(only)
}
let warming = null
export function suburbWarm(only) {
  if (warming || typeof document === 'undefined') return
  warming = suburbAhead(only)
  const idle = globalThis.requestIdleCallback ?? ((f) => setTimeout(f, 16)),
    bite = () => {
      const end = performance.now() + 4
      do {
        if (warming.next().done) return
      } while (performance.now() < end)
      idle(bite)
    }
  idle(bite)
}
export function suburb(only) {
  const it = suburbSlices(only)
  let r
  do r = it.next()
  while (!r.done)
  return r.value
}
export { letters, script, SIGNS, METRES }
